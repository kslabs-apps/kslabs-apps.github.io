#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const ALLOWED_EMAILS = new Set(["coding.kumarsumit@gmail.com"]);

const GIT_MUTATION_RE =
  /(?:^|[;&|()\n])\s*(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S+)\s+)*git(?:\s+(?:-[A-Za-z]|--[a-z-]+(?:=(?:"[^"]*"|'[^']*'|\S+))?|-C\s+(?:"[^"]+"|'[^']+'|\S+)|-c\s+(?:"[^"]+"|'[^']+'|\S+)))*\s+(commit|merge|cherry-pick|revert)\b/;

// The attribution patterns of scripts/install-hooks.sh's commit-msg hook (and templates/workflows/pr-check.yml), the same
// three tests on the same lower-cased text (D60). scripts/git-identity-guard.test.mjs runs one message list through the
// hook, the workflow step and this function, so the three never drift apart.
const CLAUDE_FILES = /claude\.md|\.claude|claude-status/g; // prose naming these files is not attribution
const AI_NAMES = "claude|anthropic|codex|openai|chatgpt|copilot|gemini|cursor|aider";
const ATTRIBUTION = [
  // trailer, anthropic address, claude.ai/code link: any line
  { re: new RegExp("^[\\s>*-]*co-authored-by\\s*:|anthropic\\.com|noreply@anthropic|(claude\\.ai|claude\\.com)/(claude-)?code", "m"), skipFirstLine: false, clean: false },
  // "Claude-Session:" style trailers: every line but the subject
  { re: new RegExp(`^[\\s>*-]*(${AI_NAMES})-(session|code|model|agent|run|author|co-author|generated|assisted)[a-z-]*\\s*:`, "m"), skipFirstLine: true, clean: false },
  // "Generated with Claude" lines, after the file names above are taken out
  { re: new RegExp(`^[^a-z0-9]*(generated|created|written|authored|assisted|made)\\s+(with|by|using)[^a-z0-9]*(${AI_NAMES})`, "m"), skipFirstLine: false, clean: true },
];

/**
 * True when a commit message (or a `git commit` command line that carries one) holds AI attribution.
 * A command line is first turned into message-like lines: literal \n becomes a line break, and every -m / --message
 * value starts a new line, so "git commit -m 'x' -m 'Co-Authored-By: B'" is read the way the hook reads the message.
 */
export function hasAttribution(text) {
  const lines = String(text)
    .replace(/\\n/g, "\n")
    .replace(/(?:^|\s)(?:-[a-zA-Z]*m|--message)(?:=|\s+)["']?/g, "\n")
    .split(/\r?\n/)
    .filter((l) => !l.startsWith("#"))
    .join("\n")
    .toLowerCase();
  const withoutSubject = lines.split("\n").slice(1).join("\n");
  return ATTRIBUTION.some((p) => {
    let body = p.skipFirstLine ? withoutSubject : lines;
    if (p.clean) body = body.replace(CLAUDE_FILES, "");
    return p.re.test(body);
  });
}

function unquote(val) {
  if (!val) return "";
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    return val.slice(1, -1);
  }
  return val;
}

function normalizeEmail(raw) {
  return (raw || "").trim().toLowerCase();
}

function extractExplicitEmails(commandLine) {
  const found = [];
  let hasConfigEmail = false;
  let hasAuthorEnv = false;
  let hasCommitterEnv = false;

  for (const m of commandLine.matchAll(
    /\bGIT_AUTHOR_EMAIL\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s;|&]+))/g
  )) {
    hasAuthorEnv = true;
    found.push(m[1] ?? m[2] ?? m[3] ?? "");
  }

  for (const m of commandLine.matchAll(
    /\bGIT_COMMITTER_EMAIL\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s;|&]+))/g
  )) {
    hasCommitterEnv = true;
    found.push(m[1] ?? m[2] ?? m[3] ?? "");
  }

  for (const m of commandLine.matchAll(
    /(?:^|\s)-c\s+(?:"user\.email=([^"]*)"|'user\.email=([^']*)'|user\.email=([^\s;|&]+))/g
  )) {
    hasConfigEmail = true;
    found.push(m[1] ?? m[2] ?? m[3] ?? "");
  }

  for (const m of commandLine.matchAll(
    /--author(?:=|\s+)(?:"([^"]*)"|'([^']*)'|([^\s;|&]+))/g
  )) {
    const raw = m[1] ?? m[2] ?? m[3] ?? "";
    const angle = raw.match(/<([^>]+)>/);
    found.push(angle ? angle[1] : raw);
  }

  return {
    emails: found.map(normalizeEmail).filter(Boolean),
    fullyOverridden: hasConfigEmail || (hasAuthorEnv && hasCommitterEnv),
  };
}

function resolveTargetDir(commandLine, cwd) {
  const baseCwd = cwd || process.cwd();

  // Check `git -C <dir>` right before a commit/merge/cherry-pick/revert command
  const gitCMatch = commandLine.match(
    /(?:^|[;&|()\n])\s*(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S+)\s+)*git\b([^;&|\n]*?)\s+(?:commit|merge|cherry-pick|revert)\b/
  );
  if (gitCMatch) {
    const flagsPart = gitCMatch[1];
    let dir = baseCwd;
    for (const m of flagsPart.matchAll(/(?:^|\s)-C\s+(?:"([^"]+)"|'([^']+)'|(\S+))/g)) {
      const arg = m[1] ?? m[2] ?? m[3];
      if (arg) dir = resolve(dir, arg);
    }
    if (dir !== baseCwd) return dir;
  }

  // Fallback: check leading `cd <dir> &&` / `;` before git commit
  const cdMatch = commandLine.match(
    /(?:^|[;&|()\n])\s*cd\s+(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))\s*(?:&&|;)\s*[^;&|\n]*\bgit\b/
  );
  if (cdMatch) {
    const arg = cdMatch[1] ?? cdMatch[2] ?? cdMatch[3];
    if (arg) return resolve(baseCwd, arg);
  }

  return baseCwd;
}

export function evaluateGitCommand(commandLine, cwd = process.cwd()) {
  if (!commandLine || typeof commandLine !== "string") {
    return { decision: "allow" };
  }

  if (!GIT_MUTATION_RE.test(commandLine)) {
    return { decision: "allow" };
  }

  if (/Co-Authored-By:|noreply@anthropic|anthropic\.com/i.test(commandLine) || hasAttribution(commandLine)) {
    return {
      decision: "deny",
      reason:
        "Blocked git commit: AI attribution / Co-Authored-By trailers are forbidden.",
    };
  }

  const { emails: explicitEmails, fullyOverridden } = extractExplicitEmails(commandLine);
  for (const email of explicitEmails) {
    if (!ALLOWED_EMAILS.has(email)) {
      return {
        decision: "deny",
        reason: `Blocked git commit: explicit email '${email}' is not allowed (must be coding.kumarsumit@gmail.com).`,
      };
    }
  }

  if (!fullyOverridden) {
    const targetDir = resolveTargetDir(commandLine, cwd);
    const res = spawnSync("git", ["config", "user.email"], {
      cwd: targetDir,
      encoding: "utf8",
    });
    const effectiveEmail = normalizeEmail(res.status === 0 ? res.stdout : "");

    if (!ALLOWED_EMAILS.has(effectiveEmail)) {
      return {
        decision: "deny",
        reason: `Blocked git commit: effective user.email is '${effectiveEmail || "<unset>"}' (must be coding.kumarsumit@gmail.com). Run \`sh scripts/install-hooks.sh --all\` or set \`git config --local user.email coding.kumarsumit@gmail.com\` without changing global git config.`,
      };
    }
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
  const result = evaluateGitCommand(commandLine, cwd);

  if (result.decision === "deny") {
    process.stdout.write(
      JSON.stringify({ decision: "deny", reason: result.reason }) + "\n"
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
