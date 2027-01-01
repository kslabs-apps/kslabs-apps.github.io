import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  MIN_FREE_DISK_BYTES,
  evaluateWorkspaceCommand,
} from "./agy-workspace-guard.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRIPT_PATH = resolve(__dirname, "agy-workspace-guard.mjs");
const KS_CWD = "/tmp/KS Project/worktrees/demo-track";
const HEALTHY_DISK = () => 80 * 1024 * 1024 * 1024;
const LOW_DISK = () => 20 * 1024 * 1024 * 1024;

function withTempGitRepo(email, fn) {
  const dir = mkdtempSync(join(tmpdir(), "ks-guard-test-"));
  try {
    spawnSync("git", ["init", "-q"], { cwd: dir });
    if (email) {
      spawnSync("git", ["config", "--local", "user.email", email], { cwd: dir });
    }
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("allow: empty, non-string, and benign commands", () => {
  assert.deepEqual(evaluateWorkspaceCommand("", KS_CWD, { getFreeBytes: HEALTHY_DISK }), {
    decision: "allow",
  });
  assert.deepEqual(evaluateWorkspaceCommand(null, KS_CWD, { getFreeBytes: HEALTHY_DISK }), {
    decision: "allow",
  });
  assert.deepEqual(evaluateWorkspaceCommand("ls -la", KS_CWD, { getFreeBytes: HEALTHY_DISK }), {
    decision: "allow",
  });
  assert.deepEqual(
    evaluateWorkspaceCommand("git status --short", KS_CWD, { getFreeBytes: HEALTHY_DISK }),
    { decision: "allow" }
  );
  assert.deepEqual(
    evaluateWorkspaceCommand("echo \"git push --force\"", KS_CWD, { getFreeBytes: HEALTHY_DISK }),
    { decision: "allow" }
  );
});

test("D60 deny: disallowed commit email and AI attribution", () => {
  withTempGitRepo("wrong@example.com", (dir) => {
    const res = evaluateWorkspaceCommand('git commit -m "chore: test"', dir, {
      getFreeBytes: HEALTHY_DISK,
    });
    assert.equal(res.decision, "deny");
    assert.match(res.reason, /wrong@example\.com/);
  });

  withTempGitRepo("coding.kumarsumit@gmail.com", (dir) => {
    const ok = evaluateWorkspaceCommand('git commit -m "feat: add guard"', dir, {
      getFreeBytes: HEALTHY_DISK,
    });
    assert.equal(ok.decision, "allow");

    const coAuthor = evaluateWorkspaceCommand(
      'git commit -m "feat: x" -m "Co-Authored-By: Bot <bot@example.com>"',
      dir,
      { getFreeBytes: HEALTHY_DISK }
    );
    assert.equal(coAuthor.decision, "deny");
    assert.match(coAuthor.reason, /AI attribution/i);

    const genWith = evaluateWorkspaceCommand(
      'git commit -m "Generated with Claude"',
      dir,
      { getFreeBytes: HEALTHY_DISK }
    );
    assert.equal(genWith.decision, "deny");

    const explicitBadEmail = evaluateWorkspaceCommand(
      'git -c user.email="other@example.com" commit -m "feat: bad"',
      dir,
      { getFreeBytes: HEALTHY_DISK }
    );
    assert.equal(explicitBadEmail.decision, "deny");
    assert.match(explicitBadEmail.reason, /other@example\.com/);
  });
});

test("D60 deny takes priority over D85 force_ask in compound commands", () => {
  withTempGitRepo("coding.kumarsumit@gmail.com", (dir) => {
    const res = evaluateWorkspaceCommand(
      'git commit -m "Co-Authored-By: X <x@y.com>" && git push origin main',
      dir,
      { getFreeBytes: HEALTHY_DISK }
    );
    assert.equal(res.decision, "deny");
  });
});

test("D85 force_ask: git push, gh pr merge, git tag mutations, gh release mutations, gh repo create", () => {
  const mustAsk = [
    "git push",
    "git push origin feat/x",
    "git -C ../repo push --tags",
    "gh pr merge 42 --squash",
    "gh -R kslabs-apps/demo pr merge 7",
    "git tag v1.0.0",
    'git tag -a v1.0.0 -m "release"',
    "git tag -d v0.9.0",
    "gh release create v1.0.0",
    "gh release delete v0.9.0 --yes",
    "gh release edit v1.0.0 --draft=false",
    "gh release upload v1.0.0 app.dmg",
    "gh repo create kslabs-apps/new-app --public",
    "ls && git push origin main",
  ];
  for (const cmd of mustAsk) {
    const res = evaluateWorkspaceCommand(cmd, KS_CWD, { getFreeBytes: HEALTHY_DISK });
    assert.equal(res.decision, "force_ask", `Expected force_ask for: ${cmd}`);
    assert.match(res.reason, /D85/);
  }
});

test("D85 allow: read-only git tag and gh release commands", () => {
  const mustAllow = [
    "git tag",
    "git tag -l",
    "git tag --list 'v*'",
    "git tag -v v1.0.0",
    "git tag --contains HEAD",
    "git tag --points-at HEAD",
    "git tag --merged main",
    "gh release list",
    "gh release view v1.0.0",
    "gh release download v1.0.0",
    "gh pr view 42",
  ];
  for (const cmd of mustAllow) {
    const res = evaluateWorkspaceCommand(cmd, KS_CWD, { getFreeBytes: HEALTHY_DISK });
    assert.equal(res.decision, "allow", `Expected allow for: ${cmd}`);
  }
});

test("quiet-build.sh guard: blocks raw gradlew, cargo, and npm run tauri inside KS workspace", () => {
  const mustBlock = [
    "./gradlew testDebugUnitTest",
    "gradlew assembleDebug",
    "gradle test",
    "cargo test --workspace",
    "cargo +nightly clippy --all-targets",
    "cargo build --release",
    "cargo check",
    "npm run tauri build",
    "npx tauri dev",
    "pnpm tauri build",
    "yarn tauri build",
    "cd app && cargo test",
    "KS-Suite/scripts/quiet-build.sh cargo test && cargo build",
  ];
  for (const cmd of mustBlock) {
    const res = evaluateWorkspaceCommand(cmd, KS_CWD, { getFreeBytes: HEALTHY_DISK });
    assert.equal(res.decision, "deny", `Expected deny for raw build: ${cmd}`);
    assert.match(res.reason, /quiet-build\.sh/);
  }
});

test("quiet-build.sh guard: allows wrapped, housekeeping, bypassed, and non-KS commands", () => {
  const mustAllow = [
    "./scripts/quiet-build.sh ./gradlew testDebugUnitTest",
    "KS-Suite/scripts/quiet-build.sh cargo test --workspace",
    "bash ../KS-Suite/scripts/quiet-build.sh npm run tauri build",
    "./gradlew --stop",
    "./gradlew --version",
    "gradle --status",
    "cargo --version",
    "cargo fmt --check",
    "KS_ALLOW_UNLOCKED_BUILD=1 cargo test",
    "KS_ALLOW_UNLOCKED_BUILD=true ./gradlew assembleDebug",
  ];
  for (const cmd of mustAllow) {
    const res = evaluateWorkspaceCommand(cmd, KS_CWD, { getFreeBytes: HEALTHY_DISK });
    assert.equal(res.decision, "allow", `Expected allow for: ${cmd}`);
  }

  // Env var bypass via options.env
  assert.equal(
    evaluateWorkspaceCommand("cargo test", KS_CWD, {
      getFreeBytes: HEALTHY_DISK,
      env: { KS_ALLOW_UNLOCKED_BUILD: "1" },
    }).decision,
    "allow"
  );

  // KS_ALLOW_UNLOCKED_BUILD=0 should NOT bypass
  assert.equal(
    evaluateWorkspaceCommand("KS_ALLOW_UNLOCKED_BUILD=0 cargo test", KS_CWD, {
      getFreeBytes: HEALTHY_DISK,
    }).decision,
    "deny"
  );

  // Outside KS workspace: raw build is not blocked by quiet-build guard
  assert.equal(
    evaluateWorkspaceCommand("cargo test", "/tmp/unrelated-project", {
      getFreeBytes: HEALTHY_DISK,
    }).decision,
    "allow"
  );
});

test("SSD floor guard: blocks build and worktree add below 25 GiB", () => {
  assert.equal(MIN_FREE_DISK_BYTES, 25 * 1024 * 1024 * 1024);

  const diskSensitive = [
    "./scripts/quiet-build.sh cargo test",
    "cargo build",
    "./gradlew testDebugUnitTest",
    "npm run tauri build",
    "git worktree add -b feat/x ../worktrees/x main",
  ];
  for (const cmd of diskSensitive) {
    const res = evaluateWorkspaceCommand(cmd, KS_CWD, { getFreeBytes: LOW_DISK });
    assert.equal(res.decision, "deny", `Expected disk floor deny for: ${cmd}`);
    assert.match(res.reason, /25\.0 GiB/);
  }

  // Exact boundary: 25 GiB free is allowed (wrapped build)
  assert.equal(
    evaluateWorkspaceCommand("./scripts/quiet-build.sh cargo test", KS_CWD, {
      getFreeBytes: () => MIN_FREE_DISK_BYTES,
    }).decision,
    "allow"
  );

  // Non-build commands are allowed even under low disk so cleanup is possible
  assert.equal(
    evaluateWorkspaceCommand("git worktree remove ../worktrees/old", KS_CWD, {
      getFreeBytes: LOW_DISK,
    }).decision,
    "allow"
  );
  assert.equal(
    evaluateWorkspaceCommand("rm -rf target", KS_CWD, {
      getFreeBytes: LOW_DISK,
    }).decision,
    "allow"
  );

  // Statfs error (null) fails open
  assert.equal(
    evaluateWorkspaceCommand("./scripts/quiet-build.sh cargo test", KS_CWD, {
      getFreeBytes: () => null,
    }).decision,
    "allow"
  );
});

test("CLI stdin/stdout JSON contract matches Antigravity PreToolUse", () => {
  const runCli = (input) =>
    spawnSync(process.execPath, [SCRIPT_PATH], {
      input: typeof input === "string" ? input : JSON.stringify(input),
      encoding: "utf8",
    });

  // Malformed / empty input fails open with {}
  const emptyRes = runCli("");
  assert.equal(emptyRes.status, 0);
  assert.deepEqual(JSON.parse(emptyRes.stdout), {});

  const badJsonRes = runCli("{not-json");
  assert.equal(badJsonRes.status, 0);
  assert.deepEqual(JSON.parse(badJsonRes.stdout), {});

  // Allow emits {}
  const allowRes = runCli({
    cwd: KS_CWD,
    toolCall: { name: "run_command", args: { CommandLine: "git status" } },
  });
  assert.equal(allowRes.status, 0);
  assert.deepEqual(JSON.parse(allowRes.stdout), {});

  // Force ask emits {decision: "force_ask", reason}
  const askRes = runCli({
    cwd: KS_CWD,
    toolCall: { name: "run_command", args: { CommandLine: "git push origin main" } },
  });
  assert.equal(askRes.status, 0);
  const askJson = JSON.parse(askRes.stdout);
  assert.equal(askJson.decision, "force_ask");
  assert.ok(askJson.reason);

  // Deny emits {decision: "deny", reason}
  const denyRes = runCli({
    cwd: KS_CWD,
    toolCall: {
      name: "run_command",
      args: { CommandLine: "git commit -m 'Co-Authored-By: Bot <b@e.com>'" },
    },
  });
  assert.equal(denyRes.status, 0);
  const denyJson = JSON.parse(denyRes.stdout);
  assert.equal(denyJson.decision, "deny");
  assert.ok(denyJson.reason);
});
