#!/usr/bin/env node
// Safe 3-OS Gradle verification-metadata.xml seeding helper (Spec 103 B12 / D40 / D45 / D85).
// Node's standard library only. Never generates metadata locally on a single OS (Skiko/AAPT2/
// dual-portal markers differ across Linux, macOS, and Windows). Instead, wraps the shared
// kotlin-app-release.yml 3-OS DEV `write-verification-metadata=true` dispatch, downloads the
// merged `dev-verification-metadata` artifact, validates it via `verification-metadata.mjs check`
// with 0 problems, and stages `gradle/verification-metadata.xml` for owner review and commit.
//
// Usage:
//   node scripts/seed-verification-metadata.mjs [--dry-run] [--app <id>] [--version <X.Y.Z>] [--ref <branch>]
//   node scripts/seed-verification-metadata.mjs --apply <app-id> --confirm [--version <X.Y.Z>] [--ref <branch>] [--run-id <id>]
//
// Defaults to --dry-run. Paused apps (e.g. ks-tv-launcher, D40) are always refused.

import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ROOT, loadRegistry } from "./registry.mjs";

export const VERIFICATION_FILE = "gradle/verification-metadata.xml";
export const ARTIFACT_NAME = "dev-verification-metadata";
export const DEFAULT_WORKFLOW = "release.yml";
export const DEFAULT_REF = "main";

export function parseArgs(argv) {
  const opts = {
    mode: "dry-run",
    appId: null,
    confirm: false,
    force: false,
    version: null,
    ref: DEFAULT_REF,
    workflow: DEFAULT_WORKFLOW,
    runId: null,
    suiteRoot: ROOT,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      opts.mode = "dry-run";
    } else if (arg === "--apply") {
      opts.mode = "apply";
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("--apply requires an <app-id>");
      }
      opts.appId = next;
      i += 1;
    } else if (arg === "--app") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("--app requires an <app-id>");
      }
      opts.appId = next;
      i += 1;
    } else if (arg === "--confirm" || arg === "--yes") {
      opts.confirm = true;
    } else if (arg === "--force") {
      opts.force = true;
    } else if (arg === "--version") {
      const next = argv[i + 1];
      if (!next || !/^\d+\.\d+\.\d+$/.test(next)) {
        throw new Error("--version must be X.Y.Z");
      }
      opts.version = next;
      i += 1;
    } else if (arg === "--ref") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("--ref requires a branch or ref name");
      }
      opts.ref = next;
      i += 1;
    } else if (arg === "--workflow") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("--workflow requires a filename");
      }
      opts.workflow = next;
      i += 1;
    } else if (arg === "--run-id") {
      const next = argv[i + 1];
      if (!next || !/^\d+$/.test(next)) {
        throw new Error("--run-id must be a numeric workflow run id");
      }
      opts.runId = next;
      i += 1;
    } else if (arg === "--suite-root") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("--suite-root requires a path");
      }
      opts.suiteRoot = resolve(next);
      i += 1;
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }

  return opts;
}

export function verificationToolPath(suiteRoot) {
  return join(suiteRoot, "ks-utility", "typescript", "tools", "verification-metadata.mjs");
}

export function findKotlinApps(reg) {
  return (reg.apps || []).filter((app) => app.kind === "kotlin");
}

export function resolveTargetApp(reg, appId) {
  const app = (reg.apps || []).find((entry) => entry.id === appId);
  if (!app) {
    throw new Error(`unknown app id '${appId}' in suite-registry.json`);
  }
  if (app.state === "paused") {
    throw new Error(`refusing paused app '${app.id}' (${app.name}) per D40`);
  }
  if (app.kind !== "kotlin") {
    throw new Error(`app '${app.id}' is kind '${app.kind}', not 'kotlin' (Gradle verification does not apply)`);
  }
  return app;
}

export function workflowSupportsWriteMetadata(appRoot, workflow = DEFAULT_WORKFLOW) {
  const workflowPath = join(appRoot, ".github", "workflows", workflow);
  if (!existsSync(workflowPath)) {
    return { exists: false, wired: false, path: workflowPath };
  }
  const text = readFileSync(workflowPath, "utf8");
  const hasInput = /^\s*write-verification-metadata\s*:/m.test(text);
  const forwardsInput = /write-verification-metadata\s*:\s*\$\{\{\s*inputs\.write-verification-metadata/.test(text);
  return { exists: true, wired: hasInput && forwardsInput, path: workflowPath };
}

export function defaultExec(bin, args, opts = {}) {
  return execFileSync(bin, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...opts,
  });
}

export function runVerificationCheck(appRoot, toolPath, execFn = defaultExec) {
  if (!existsSync(toolPath)) {
    throw new Error(`verification tool not found: ${toolPath}`);
  }
  let stdout = "";
  let exitCode = 0;
  try {
    stdout = execFn(process.execPath, [toolPath, "check", appRoot]);
  } catch (err) {
    exitCode = typeof err.status === "number" ? err.status : 1;
    stdout = String(err.stdout || "") + String(err.stderr || "");
  }
  const problems = stdout
    .split(/\r?\n/)
    .filter((line) => line.startsWith("::error::"))
    .map((line) => line.replace(/^::error::(?:dependency verification:\s*)?/, "").trim());
  if (exitCode !== 0 && problems.length === 0) {
    problems.push(stdout.trim() || `verification-metadata.mjs exited with code ${exitCode}`);
  }
  return { ok: exitCode === 0 && problems.length === 0, exitCode, problems, raw: stdout.trim() };
}

export function buildDispatchArgs(app, { workflow = DEFAULT_WORKFLOW, ref = DEFAULT_REF, version = "0.0.0" } = {}) {
  return [
    "workflow",
    "run",
    workflow,
    "-R",
    app.repo,
    "--ref",
    ref,
    "-f",
    `version=${version}`,
    "-f",
    "platform=all",
    "-f",
    "write-verification-metadata=true",
  ];
}

function findXmlRecursively(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = findXmlRecursively(full);
      if (nested) return nested;
    } else if (entry.name === "verification-metadata.xml") {
      return full;
    }
  }
  return null;
}

function writeAtomic(targetPath, content) {
  const dir = dirname(targetPath);
  mkdirSync(dir, { recursive: true });
  const tempPath = join(dir, `.verification-metadata.tmp-${process.pid}-${Date.now()}`);
  try {
    writeFileSync(tempPath, content, "utf8");
    renameSync(tempPath, targetPath);
  } catch (err) {
    rmSync(tempPath, { force: true });
    throw err;
  }
}

export function seedPlan(opts, { execFn = defaultExec } = {}) {
  const reg = loadRegistry(opts.suiteRoot);
  const toolPath = verificationToolPath(opts.suiteRoot);
  const targets = opts.appId ? [resolveTargetApp(reg, opts.appId)] : findKotlinApps(reg);
  const results = [];

  for (const app of targets) {
    const appRoot = join(opts.suiteRoot, app.id);
    if (app.state === "paused") {
      results.push({
        id: app.id,
        name: app.name,
        repo: app.repo,
        action: "reject-paused",
        reason: "paused app (D40) — never touch",
      });
      continue;
    }
    if (!existsSync(appRoot)) {
      results.push({
        id: app.id,
        name: app.name,
        repo: app.repo,
        action: "skip-missing-checkout",
        reason: `local checkout not found at ${appRoot}`,
      });
      continue;
    }

    const check = runVerificationCheck(appRoot, toolPath, execFn);
    if (check.ok && !opts.force) {
      results.push({
        id: app.id,
        name: app.name,
        repo: app.repo,
        action: "skip-already-valid",
        reason: `${VERIFICATION_FILE} already passes verification-metadata.mjs check`,
      });
      continue;
    }

    const wf = workflowSupportsWriteMetadata(appRoot, opts.workflow);
    const dispatchArgs = buildDispatchArgs(app, {
      workflow: opts.workflow,
      ref: opts.ref,
      version: opts.version || "0.0.0",
    });

    results.push({
      id: app.id,
      name: app.name,
      repo: app.repo,
      action: wf.wired ? "dispatch-ready" : "needs-workflow-input",
      workflowWired: wf.wired,
      workflowPath: wf.path,
      problems: check.problems,
      dispatchCommand: `gh ${dispatchArgs.join(" ")}`,
      dispatchArgs,
    });
  }

  return results;
}

export function applySeed(opts, { execFn = defaultExec, ghBin = "gh" } = {}) {
  if (!opts.appId) {
    throw new Error("--apply requires an <app-id>");
  }
  if (!opts.confirm) {
    throw new Error("--apply requires explicit --confirm (D85 owner confirmation gate)");
  }

  const reg = loadRegistry(opts.suiteRoot);
  const app = resolveTargetApp(reg, opts.appId);
  const appRoot = join(opts.suiteRoot, app.id);
  if (!existsSync(appRoot)) {
    throw new Error(`local checkout not found for '${app.id}': ${appRoot}`);
  }

  const toolPath = verificationToolPath(opts.suiteRoot);
  const current = runVerificationCheck(appRoot, toolPath, execFn);
  if (current.ok && !opts.force) {
    return {
      id: app.id,
      repo: app.repo,
      status: "skipped",
      reason: `${VERIFICATION_FILE} already passes verification-metadata.mjs check`,
    };
  }

  const wf = workflowSupportsWriteMetadata(appRoot, opts.workflow);
  if (!opts.runId && !wf.wired) {
    throw new Error(
      `${app.id}: .github/workflows/${opts.workflow} does not expose and forward write-verification-metadata input; wire it first or pass --run-id <id>`,
    );
  }

  let runId = opts.runId;
  if (!runId) {
    const dispatchArgs = buildDispatchArgs(app, {
      workflow: opts.workflow,
      ref: opts.ref,
      version: opts.version || "0.0.0",
    });
    execFn(ghBin, dispatchArgs);
    const listOut = execFn(ghBin, [
      "run",
      "list",
      "-R",
      app.repo,
      "--workflow",
      opts.workflow,
      "--branch",
      opts.ref,
      "--limit",
      "1",
      "--json",
      "databaseId",
    ]);
    const runs = JSON.parse(listOut || "[]");
    runId = runs[0]?.databaseId ? String(runs[0].databaseId) : null;
    if (!runId) {
      throw new Error(`dispatched workflow for ${app.id}, but could not discover run id`);
    }
    execFn(ghBin, ["run", "watch", runId, "-R", app.repo, "--exit-status"]);
  }

  const stageRoot = mkdtempSync(join(tmpdir(), `ks-seed-verify-${app.id}-`));
  try {
    const downloadDir = join(stageRoot, "artifact");
    mkdirSync(downloadDir, { recursive: true });
    execFn(ghBin, ["run", "download", runId, "-R", app.repo, "-n", ARTIFACT_NAME, "-D", downloadDir]);

    const downloadedXml = findXmlRecursively(downloadDir);
    if (!downloadedXml) {
      throw new Error(`artifact '${ARTIFACT_NAME}' from run ${runId} did not contain verification-metadata.xml`);
    }

    const xmlContent = readFileSync(downloadedXml, "utf8");
    const validateRoot = join(stageRoot, "validate");
    mkdirSync(join(validateRoot, "gradle"), { recursive: true });
    writeFileSync(join(validateRoot, VERIFICATION_FILE), xmlContent, "utf8");

    const validation = runVerificationCheck(validateRoot, toolPath, execFn);
    if (!validation.ok) {
      throw new Error(
        `downloaded verification-metadata.xml failed check (${validation.problems.join("; ")}); nothing was staged`,
      );
    }

    const targetPath = join(appRoot, VERIFICATION_FILE);
    writeAtomic(targetPath, xmlContent);
    return {
      id: app.id,
      repo: app.repo,
      runId,
      status: "staged",
      targetPath,
      summary: validation.raw,
    };
  } finally {
    rmSync(stageRoot, { recursive: true, force: true });
  }
}

function printUsage() {
  console.log(
    [
      "usage:",
      "  node scripts/seed-verification-metadata.mjs [--dry-run] [--app <id>] [--version <X.Y.Z>] [--ref <branch>] [--json]",
      "  node scripts/seed-verification-metadata.mjs --apply <app-id> --confirm [--version <X.Y.Z>] [--ref <branch>] [--run-id <id>] [--force]",
      "",
      "Safely seeds gradle/verification-metadata.xml from the 3-OS DEV workflow run (D45).",
      "Defaults to --dry-run. Paused apps (D40) are always rejected.",
    ].join("\n"),
  );
}

function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    console.error(`seed-verification-metadata: ${err.message}`);
    return 2;
  }
  if (opts.help) {
    printUsage();
    return 0;
  }

  try {
    if (opts.mode === "apply") {
      const result = applySeed(opts);
      if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
      } else if (result.status === "skipped") {
        console.log(`${result.id}: skipped (${result.reason})`);
      } else {
        console.log(`${result.id}: staged ${result.targetPath} from run ${result.runId}`);
        console.log(`review diff and commit manually (D85): git -C ${join(opts.suiteRoot, result.id)} diff ${VERIFICATION_FILE}`);
      }
      return 0;
    }

    const plan = seedPlan(opts);
    if (opts.json) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      for (const item of plan) {
        if (item.action === "reject-paused") {
          console.log(`[SKIP/PAUSED] ${item.id} (${item.name}): ${item.reason}`);
        } else if (item.action === "skip-already-valid") {
          console.log(`[OK] ${item.id} (${item.name}): ${item.reason}`);
        } else if (item.action === "skip-missing-checkout") {
          console.log(`[SKIP/MISSING] ${item.id} (${item.name}): ${item.reason}`);
        } else if (item.action === "needs-workflow-input") {
          console.log(`[NEEDS-WIRE] ${item.id} (${item.name}): ${item.workflowPath} does not forward write-verification-metadata`);
          console.log(`  problems: ${item.problems.join("; ")}`);
          console.log(`  would run (once wired): ${item.dispatchCommand}`);
        } else {
          console.log(`[DRY-RUN] ${item.id} (${item.name}): would run: ${item.dispatchCommand}`);
          if (item.problems?.length) {
            console.log(`  problems: ${item.problems.join("; ")}`);
          }
        }
      }
    }
    return 0;
  } catch (err) {
    console.error(`seed-verification-metadata: ${err.message}`);
    return 1;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exit(main(process.argv.slice(2)));
}
