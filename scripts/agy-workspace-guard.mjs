#!/usr/bin/env node
/**
 * Antigravity PreToolUse workspace guard for KS Project (`KS Project/.agents/hooks.json`).
 *
 * Enforces four deterministic local checks (< 30 ms, zero network):
 *   1. D60 git identity & zero AI attribution (`deny`, delegates to agy-git-guard.mjs)
 *   2. 512 GB SSD free-space floor < 25 GiB on build/worktree commands (`deny`)
 *   3. 16 GB M5 Air build serialization via quiet-build.sh (`deny` with actionable command)
 *   4. D85 irreversible remote/release actions (`force_ask`)
 *
 * To bypass Guard 3 intentionally for a single command: prefix `KS_ALLOW_UNLOCKED_BUILD=1`.
 */
import { readFileSync, statfsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { evaluateGitCommand } from "./agy-git-guard.mjs";

export const MIN_FREE_DISK_BYTES = 25 * 1024 * 1024 * 1024; // 25 GiB
const QUIET_BUILD_HINT = "KS-Suite/scripts/quiet-build.sh";

const ENV_PREFIX = `(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\\S+)\\s+)*`;
const CMD_START = `(?:^|[;&|()\\n])\\s*${ENV_PREFIX}`;

// D85: remote / irreversible / release actions requiring explicit owner confirmation.
const GIT_FLAGS = `(?:\\s+(?:-[A-Za-z]|--[a-z-]+(?:=(?:"[^"]*"|'[^']*'|\\S+))?|-C\\s+(?:"[^"]+"|'[^']+'|\\S+)|-c\\s+(?:"[^"]+"|'[^']+'|\\S+)))*`;
const GIT_PUSH_RE = new RegExp(`${CMD_START}git${GIT_FLAGS}\\s+push\\b`);
const GIT_TAG_RE = new RegExp(`${CMD_START}git${GIT_FLAGS}\\s+tag\\b([^;&|\\n]*)`);
const GH_FLAGS = `(?:\\s+(?:-[A-Za-z]|--[a-z-]+(?:=(?:"[^"]*"|'[^']*'|\\S+))?|(?:-R|--repo)\\s+\\S+))*`;
const GH_PR_MERGE_RE = new RegExp(`${CMD_START}gh${GH_FLAGS}\\s+pr\\s+merge\\b`);
const GH_RELEASE_RE = new RegExp(`${CMD_START}gh${GH_FLAGS}\\s+release\\b\\s*([^;&|\\n]*)`);
const GH_REPO_CREATE_RE = new RegExp(`${CMD_START}gh${GH_FLAGS}\\s+repo\\s+create\\b`);

// Commands that consume significant CPU/RAM/disk and should run through quiet-build.sh
// and respect the 25 GiB SSD floor.
const GRADLE_CMD_RE = /^(?:(?:sh|bash)\s+)?(?:\S*\/)?gradlew(?:\.bat)?\b(.*)$/;
const GRADLE_BIN_RE = /^gradle\b(.*)$/;
const CARGO_CMD_RE = /^cargo(?:\s+\+\S+)?\s+(build|test|clippy|check|bench|doc|run|install)\b/;
const TAURI_CMD_RE = /^(?:npm\s+run\s+tauri|npx\s+tauri|pnpm\s+(?:run\s+)?tauri|yarn\s+tauri)\b/;
const WORKTREE_ADD_RE = new RegExp(`${CMD_START}git${GIT_FLAGS}\\s+worktree\\s+add\\b`);

// Non-build gradle housekeeping commands allowed without quiet-build.sh.
const GRADLE_SAFE_FLAGS_RE = /^\s*(?:--stop|--version|-v|--status|--help|-h)\s*$/;
// Read-only git tag invocations allowed without force_ask.
const GIT_TAG_READONLY_RE =
  /^\s*(?:(?:-l|--list|-v|--verify|--contains|--no-contains|--points-at|--merged|--no-merged|--sort=\S+|--format=(?:"[^"]*"|'[^']*'|\S+)|-n\d*|--column(?:=\S+)?|--ignore-case|-i)(?:\s+(?:"[^"]*"|'[^']*'|\S+))?)*\s*$/;
// Read-only gh release subcommands allowed without force_ask.
const GH_RELEASE_READONLY_RE = /^(?:list|view|download)\b/;

function stripLeadingEnv(segment) {
  let s = segment.trim();
  const envRe = /^(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S+)\s+)+/;
  const m = s.match(envRe);
  if (m) s = s.slice(m[0].length).trim();
  return s;
}

function splitShellSegments(commandLine) {
  const segments = [];
  let cur = "";
  let quote = null;
  let escape = false;

  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i];
    if (escape) {
      cur += ch;
      escape = false;
      continue;
    }
    if (ch === "\\" && quote !== "'") {
      cur += ch;
      escape = true;
      continue;
    }
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === ";" || ch === "\n" || ch === "|" || ch === "&") {
      if (cur.trim()) segments.push(cur.trim());
      cur = "";
      // Consume doubled || or &&
      if ((ch === "|" || ch === "&") && commandLine[i + 1] === ch) i++;
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) segments.push(cur.trim());
  return segments;
}

function isQuietBuildBypassed(commandLine, env) {
  const envVal = String(env?.KS_ALLOW_UNLOCKED_BUILD ?? "").trim().toLowerCase();
  if (envVal && envVal !== "0" && envVal !== "false") return true;
  const inlineMatch = commandLine.match(/\bKS_ALLOW_UNLOCKED_BUILD\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s;|&]+))/);
  if (inlineMatch) {
    const val = (inlineMatch[1] ?? inlineMatch[2] ?? inlineMatch[3] ?? "").trim().toLowerCase();
    if (val && val !== "0" && val !== "false") return true;
  }
  return false;
}

function isKsWorkspace(cwd, commandLine) {
  const haystack = `${cwd}\n${commandLine}`;
  return /\bKS-Suite\b|\bKS Project\b|[\\/]worktrees[\\/]/i.test(haystack);
}

function isWrappedWithQuietBuild(segment) {
  return /(?:^|\s)(?:(?:sh|bash)\s+)?(?:\S*\/)?quiet-build\.sh\b/.test(segment);
}

function detectRawBuildCommand(segment) {
  const stripped = stripLeadingEnv(segment);
  if (!stripped || isWrappedWithQuietBuild(stripped)) return null;

  const gradlewMatch = stripped.match(GRADLE_CMD_RE) || stripped.match(GRADLE_BIN_RE);
  if (gradlewMatch) {
    const args = gradlewMatch[1] || "";
    if (GRADLE_SAFE_FLAGS_RE.test(args)) return null;
    return stripped;
  }
  if (CARGO_CMD_RE.test(stripped)) return stripped;
  if (TAURI_CMD_RE.test(stripped)) return stripped;
  return null;
}

function isDiskSensitiveCommand(commandLine) {
  if (WORKTREE_ADD_RE.test(commandLine)) return true;
  for (const rawSeg of splitShellSegments(commandLine)) {
    const stripped = stripLeadingEnv(rawSeg);
    if (isWrappedWithQuietBuild(stripped)) return true;
    if (detectRawBuildCommand(rawSeg)) return true;
  }
  return false;
}

function defaultGetFreeBytes(targetDir) {
  try {
    const stats = statfsSync(targetDir);
    return Number(stats.bavail) * Number(stats.bsize);
  } catch {
    return null; // Fail open if path does not exist or statfs unavailable
  }
}

function detectD85Action(commandLine) {
  if (GIT_PUSH_RE.test(commandLine)) {
    return "git push";
  }
  if (GH_PR_MERGE_RE.test(commandLine)) {
    return "gh pr merge";
  }
  if (GH_REPO_CREATE_RE.test(commandLine)) {
    return "gh repo create";
  }

  for (const m of commandLine.matchAll(new RegExp(GIT_TAG_RE.source, "g"))) {
    const args = (m[1] || "").trim();
    if (!args || GIT_TAG_READONLY_RE.test(args)) continue;
    return "git tag";
  }

  for (const m of commandLine.matchAll(new RegExp(GH_RELEASE_RE.source, "g"))) {
    const args = (m[1] || "").trim();
    if (GH_RELEASE_READONLY_RE.test(args)) continue;
    return "gh release";
  }

  return null;
}

function formatGiB(bytes) {
  return (bytes / (1024 * 1024 * 1024)).toFixed(1);
}

/**
 * Evaluate a `run_command` tool call against KS-Suite workspace rules.
 *
 * @param {string} commandLine
 * @param {string} [cwd]
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   getFreeBytes?: (dir: string) => number | null,
 *   minFreeBytes?: number,
 *   enforceQuietBuild?: boolean,
 * }} [options]
 * @returns {{ decision: "allow" | "deny" | "force_ask", reason?: string }}
 */
export function evaluateWorkspaceCommand(
  commandLine,
  cwd = process.cwd(),
  options = {}
) {
  if (!commandLine || typeof commandLine !== "string") {
    return { decision: "allow" };
  }

  const env = options.env ?? process.env;
  const getFreeBytes = options.getFreeBytes ?? defaultGetFreeBytes;
  const minFreeBytes = options.minFreeBytes ?? MIN_FREE_DISK_BYTES;

  // Guard 1: D60 git identity & zero AI attribution (hard deny).
  const gitRes = evaluateGitCommand(commandLine, cwd);
  if (gitRes.decision === "deny") {
    return gitRes;
  }

  // Guard 4: SSD free-space floor (< 25 GiB) on build/worktree commands (hard deny).
  if (isDiskSensitiveCommand(commandLine)) {
    const freeBytes = getFreeBytes(cwd);
    if (typeof freeBytes === "number" && Number.isFinite(freeBytes) && freeBytes < minFreeBytes) {
      return {
        decision: "deny",
        reason: `Blocked command: free SSD space is ${formatGiB(freeBytes)} GiB, below the ${formatGiB(minFreeBytes)} GiB safety floor. Clean stale worktrees or build caches before retrying.`,
      };
    }
  }

  // Guard 3: 16 GB M5 Air build serialization (deny raw builds with actionable command).
  const checkQuietBuild =
    options.enforceQuietBuild ?? isKsWorkspace(cwd, commandLine);
  if (checkQuietBuild && !isQuietBuildBypassed(commandLine, env)) {
    for (const seg of splitShellSegments(commandLine)) {
      const rawBuild = detectRawBuildCommand(seg);
      if (rawBuild) {
        return {
          decision: "deny",
          reason: `Blocked unwrapped build command (\`${rawBuild}\`). On the 16 GB M5 Air, serialize builds via \`${QUIET_BUILD_HINT} ${rawBuild}\` (or set \`KS_ALLOW_UNLOCKED_BUILD=1\` to bypass once).`,
        };
      }
    }
  }

  // Guard 2: D85 irreversible remote/release actions (force_ask).
  const d85Action = detectD85Action(commandLine);
  if (d85Action) {
    return {
      decision: "force_ask",
      reason: `KS Labs D85 Gate: \`${d85Action}\` requires explicit owner approval.`,
    };
  }

  return { decision: "allow" };
}

function main() {
  let raw = "";
  try {
    raw = readFileSync(0, "utf8");
  } catch {
    process.stdout.write("{}\n");
    return;
  }

  if (!raw.trim()) {
    process.stdout.write("{}\n");
    return;
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    process.stdout.write("{}\n");
    return;
  }

  const commandLine =
    payload?.toolCall?.args?.CommandLine ??
    payload?.toolCall?.args?.commandLine ??
    "";
  const cwd = payload?.cwd || process.cwd();
  const result = evaluateWorkspaceCommand(commandLine, cwd);

  if (result.decision === "deny" || result.decision === "force_ask") {
    process.stdout.write(
      JSON.stringify({ decision: result.decision, reason: result.reason }) + "\n"
    );
  } else {
    process.stdout.write("{}\n");
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main();
}
