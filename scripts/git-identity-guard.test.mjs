// node --test scripts/git-identity-guard.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ALLOWED_EMAILS, evaluateGitCommand, hasAttribution } from "./agy-git-guard.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function makeTempRepo(email = "coding.kumarsumit@gmail.com") {
  const dir = mkdtempSync(join(tmpdir(), "ks-git-guard-"));
  const init = spawnSync("git", ["init", "-q"], { cwd: dir, encoding: "utf8" });
  assert.equal(init.status, 0, init.stderr);
  spawnSync("git", ["config", "--local", "user.name", "Kumar Sumit"], { cwd: dir });
  spawnSync("git", ["config", "--local", "user.email", email], { cwd: dir });
  writeFileSync(join(dir, "file.txt"), "hello\n");
  spawnSync("git", ["add", "file.txt"], { cwd: dir });
  return dir;
}

test("evaluateGitCommand allows non-commit commands", () => {
  assert.deepEqual(evaluateGitCommand("git status", ROOT), { decision: "allow" });
  assert.deepEqual(evaluateGitCommand("npm test", ROOT), { decision: "allow" });
});

test("evaluateGitCommand enforces allowed email and blocks AI trailers", () => {
  assert.ok(ALLOWED_EMAILS.has("coding.kumarsumit@gmail.com"));
  const goodRepo = makeTempRepo("coding.kumarsumit@gmail.com");
  const badRepo = makeTempRepo("other@example.com");
  try {
    assert.deepEqual(
      evaluateGitCommand('git commit -m "feat: ok"', goodRepo),
      { decision: "allow" }
    );

    const denyBadLocal = evaluateGitCommand('git commit -m "feat: bad"', badRepo);
    assert.equal(denyBadLocal.decision, "deny");
    assert.match(denyBadLocal.reason, /coding\.kumarsumit@gmail\.com/);

    const denyDashC = evaluateGitCommand(`git -C "${badRepo}" commit -m "feat: bad"`, goodRepo);
    assert.equal(denyDashC.decision, "deny");

    const denyDashLowerC = evaluateGitCommand(
      'git -c user.email=other@example.com commit -m "feat: bad"',
      goodRepo
    );
    assert.equal(denyDashLowerC.decision, "deny");

    const denyEnv = evaluateGitCommand(
      'GIT_AUTHOR_EMAIL=other@example.com git commit -m "feat: bad"',
      goodRepo
    );
    assert.equal(denyEnv.decision, "deny");

    const denyTrailer = evaluateGitCommand(
      'git commit -m "msg\n\nCo-Authored-By: Claude <noreply@anthropic.com>"',
      goodRepo
    );
    assert.equal(denyTrailer.decision, "deny");
  } finally {
    rmSync(goodRepo, { recursive: true, force: true });
    rmSync(badRepo, { recursive: true, force: true });
  }
});

test("install-hooks.sh --repo sets local identity and enforces pre-commit & commit-msg", () => {
  const repo = makeTempRepo("wrong@example.com");
  try {
    const install = spawnSync("sh", [join(ROOT, "scripts/install-hooks.sh"), "--repo", repo], {
      encoding: "utf8",
    });
    assert.equal(install.status, 0, install.stderr);

    const localEmail = spawnSync("git", ["config", "--local", "user.email"], {
      cwd: repo,
      encoding: "utf8",
    });
    assert.equal(localEmail.stdout.trim(), "coding.kumarsumit@gmail.com");

    const localName = spawnSync("git", ["config", "--local", "user.name"], {
      cwd: repo,
      encoding: "utf8",
    });
    assert.equal(localName.stdout.trim(), "Kumar Sumit");

    const badAuthorCommit = spawnSync("git", ["commit", "-m", "bad email"], {
      cwd: repo,
      encoding: "utf8",
      env: { ...process.env, GIT_AUTHOR_EMAIL: "other@example.com" },
    });
    assert.notEqual(badAuthorCommit.status, 0);
    assert.match(badAuthorCommit.stderr, /coding\.kumarsumit@gmail\.com/);

    const badTrailerCommit = spawnSync(
      "git",
      ["commit", "-m", "ok subject\n\nCo-Authored-By: Bot <bot@example.com>"],
      { cwd: repo, encoding: "utf8" }
    );
    assert.notEqual(badTrailerCommit.status, 0);
    assert.match(badTrailerCommit.stderr, /AI attribution/);

    const okCommit = spawnSync("git", ["commit", "-m", "chore: valid local commit"], {
      cwd: repo,
      encoding: "utf8",
    });
    assert.equal(okCommit.status, 0, okCommit.stderr);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test(".agents/hooks.json and .agents/skills.json are valid and portable", () => {
  const hooksRaw = readFileSync(join(ROOT, ".agents/hooks.json"), "utf8");
  const skillsRaw = readFileSync(join(ROOT, ".agents/skills.json"), "utf8");
  const hooks = JSON.parse(hooksRaw);
  const skills = JSON.parse(skillsRaw);

  assert.ok(hooks["ks-git-identity-guard"]?.PreToolUse?.[0]?.matcher === "run_command");
  assert.ok(Array.isArray(skills.entries) && skills.entries[0]?.path === "skills");
  assert.doesNotMatch(hooksRaw, /\/Users\/[A-Za-z0-9_.-]+/);
  assert.doesNotMatch(skillsRaw, /\/Users\/[A-Za-z0-9_.-]+/);
});

// ---- zero-AI-contributor guardrail (D60) ------------------------------------------------------------------------------------
const OWNER = "coding.kumarsumit@gmail.com";

// Message -> must it be refused? Used against the commit-msg hook and the pr-check.yml step, so both stay in step.
const MESSAGES = [
  ["feat: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>\n", true],
  ["feat: x\n\n   co-authored-by: Bot <b@example.com>\n", true],
  ["feat: x\n\n> CO-AUTHORED-BY: Bot <b@example.com>\n", true],
  ["feat: x\n\n\u{1F916} Generated with [Claude Code](https://claude.com/claude-code)\n", true],
  ["feat: x\n\nGenerated with Claude.\n", true],
  ["feat: x\n\nClaude-Session: abc123\n", true],
  ["feat: x\n\nhttps://claude.ai/code/session_01ABC\n", true],
  ["feat: x\n\nsent by someone@anthropic.com\n", true],
  ["docs: update CLAUDE.md rules\n\nSee .claude/skills and the claude-status heartbeat.\n", false],
  ["docs(claude): wire claude-status\n", false],
  ["fix: Claude Code settings\n\nThe CLI reads CLAUDE.md before a session.\n", false],
  ["feat: x\n\nGenerated by the claude-status script.\n", false],
  ["feat: x\n\nCo-authors are not named in this repository.\n", false],
];

function gitIn(dir, args, env = {}) {
  const r = spawnSync("git", args, { cwd: dir, encoding: "utf8", env: { ...process.env, ...env } });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

test("commit-msg hook refuses AI attribution in every form and passes prose that names Claude", () => {
  const repo = makeTempRepo();
  try {
    assert.equal(spawnSync("sh", [join(ROOT, "scripts/install-hooks.sh"), "--repo", repo]).status, 0);
    for (const [msg, blocked] of MESSAGES) {
      const f = join(repo, "msg.txt");
      writeFileSync(f, msg);
      const r = spawnSync("sh", [join(repo, ".git/hooks/commit-msg"), f], { encoding: "utf8" });
      assert.equal(r.status !== 0, blocked, `hook: ${JSON.stringify(msg)}`);
    }
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("agy-git-guard gives the commit-msg hook's verdict for every message, as a heredoc and as -m values", () => {
  const repo = makeTempRepo();
  try {
    for (const [msg, blocked] of MESSAGES) {
      const heredoc = evaluateGitCommand(`git commit -F - <<'EOF'\n${msg}EOF`, repo);
      assert.equal(heredoc.decision === "deny", blocked, `heredoc: ${JSON.stringify(msg)}`);
      // the same message as -m values: the subject, then each following paragraph
      const [subject, ...paragraphs] = msg.trim().split(/\n\n+/);
      const args = [subject, ...paragraphs].map((p) => `-m '${p.replace(/'/g, "'\\''")}'`).join(" ");
      assert.equal(evaluateGitCommand(`git commit ${args}`, repo).decision === "deny", blocked, `-m: ${JSON.stringify(msg)}`);
      assert.equal(hasAttribution(msg), blocked, `hasAttribution: ${JSON.stringify(msg)}`);
    }
    // literal \n inside one -m value, and combined flags
    assert.equal(evaluateGitCommand('git commit -am "feat: x\\n\\nClaude-Session: abc"', repo).decision, "deny");
    assert.equal(evaluateGitCommand('git commit -am "docs: CLAUDE.md and claude-status"', repo).decision, "allow");
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

// The inline script of the "Identity and attribution (D60)" step of templates/workflows/pr-check.yml.
function prCheckScript() {
  const lines = readFileSync(join(ROOT, "templates/workflows/pr-check.yml"), "utf8").split("\n");
  const at = lines.findIndex((l) => l.includes("- name: Identity and attribution (D60)"));
  assert.ok(at >= 0, "pr-check.yml has no identity step");
  const run = lines.findIndex((l, i) => i > at && /^\s+run: \|\s*$/.test(l));
  const indent = lines[run].match(/^ */)[0].length;
  const out = [];
  for (let i = run + 1; i < lines.length && (lines[i].trim() === "" || lines[i].match(/^ */)[0].length > indent); i++) out.push(lines[i].slice(indent + 2));
  return out.join("\n");
}

function runPrCheck(repo, base, head, extra = {}) {
  return spawnSync("bash", ["-e", "-c", prCheckScript()], {
    cwd: repo,
    encoding: "utf8",
    env: { ...process.env, BASE_SHA: base, HEAD_SHA: head, PR_TITLE: "feat: title", PR_BODY: "Plain body.", ...extra },
  });
}

function commitAs(repo, msg, { author = OWNER, committer = OWNER, committerName = "Kumar Sumit" } = {}) {
  writeFileSync(join(repo, "file.txt"), `${Math.random()}\n`);
  gitIn(repo, ["add", "file.txt"]);
  const env = { GIT_AUTHOR_EMAIL: author, GIT_COMMITTER_EMAIL: committer, GIT_AUTHOR_NAME: "Kumar Sumit", GIT_COMMITTER_NAME: committerName };
  const f = join(repo, ".git", "msg.txt");
  writeFileSync(f, msg);
  gitIn(repo, ["commit", "-q", "--no-verify", "-F", f], env);
  return gitIn(repo, ["rev-parse", "HEAD"]);
}

test("pr-check.yml identity step checks every commit of base..head: both e-mails and the message", () => {
  const repo = makeTempRepo();
  try {
    const base = commitAs(repo, "chore: base");
    const ok1 = commitAs(repo, "feat: one");
    const ok2 = commitAs(repo, "docs: update CLAUDE.md and claude-status");
    const good = runPrCheck(repo, base, ok2);
    assert.equal(good.status, 0, good.stderr + good.stdout);
    assert.match(good.stdout, /Checked 2 commit/);

    // A bad commit in the middle must fail even when the tip is clean.
    const badMid = commitAs(repo, "feat: two\n\nCo-Authored-By: Bot <b@example.com>");
    const tip = commitAs(repo, "feat: three");
    assert.notEqual(runPrCheck(repo, base, tip).status, 0, "message trailer in the middle commit");
    assert.equal(runPrCheck(repo, base, ok1).status, 0, "the range before the bad commit stays green");
    assert.ok(badMid);

    const other = gitIn(repo, ["rev-parse", ok2]);
    gitIn(repo, ["checkout", "-q", "-B", "side", other]);
    const badAuthor = commitAs(repo, "feat: author", { author: "other@example.com" });
    const authorRun = runPrCheck(repo, base, badAuthor);
    assert.notEqual(authorRun.status, 0);
    assert.match(authorRun.stdout, /must be coding\.kumarsumit@gmail\.com/);
    const badCommitter = commitAs(repo, "feat: committer", { committer: "noreply@github.com" });
    assert.notEqual(runPrCheck(repo, base, badCommitter).status, 0, "committer e-mail");
    gitIn(repo, ["checkout", "-q", "-B", "button", other]);
    const button = commitAs(repo, "feat: merged (#1)", { committer: "noreply@github.com", committerName: "GitHub" });
    assert.equal(runPrCheck(repo, base, button).status, 0, "GitHub's merge button, the owner as author");
    const byGitHub = commitAs(repo, "feat: not the owner's", { author: "noreply@github.com", committer: "noreply@github.com", committerName: "GitHub" });
    assert.notEqual(runPrCheck(repo, base, byGitHub).status, 0, "GitHub is never the author");

    // Pull request text.
    assert.notEqual(runPrCheck(repo, base, ok2, { PR_BODY: "Summary\n\nGenerated with Claude Code" }).status, 0, "PR body");
    assert.notEqual(runPrCheck(repo, base, ok2, { PR_TITLE: "feat: x\n\nCo-Authored-By: Bot <b@x.io>" }).status, 0, "PR title");

    // A commit that is not in the checkout, and an empty range, fail instead of passing silently.
    assert.notEqual(runPrCheck(repo, "0".repeat(40), ok2).status, 0, "missing base commit");
    assert.notEqual(runPrCheck(repo, ok2, ok2).status, 0, "empty range");
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("hook and pr-check.yml step give the same verdict for every message", () => {
  const repo = makeTempRepo();
  try {
    const base = commitAs(repo, "chore: base");
    for (const [msg, blocked] of MESSAGES) {
      const head = commitAs(repo, msg);
      const r = runPrCheck(repo, base, head);
      assert.equal(r.status !== 0, blocked, `pr-check: ${JSON.stringify(msg)}\n${r.stdout}${r.stderr}`);
      gitIn(repo, ["reset", "-q", "--hard", base]);
    }
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("pr-check.yml fetches full history for the identity check", () => {
  const y = readFileSync(join(ROOT, "templates/workflows/pr-check.yml"), "utf8");
  const detect = y.slice(y.indexOf("  detect:"), y.indexOf("  kotlin-check:"));
  assert.match(detect, /fetch-depth: 0/);
  assert.match(detect, /github\.event\.pull_request\.head\.sha/, "the real head, not the merge ref");
  assert.ok(detect.indexOf("Identity and attribution (D60)") < detect.indexOf("suite-check.mjs"));
});

test("root and synced child .claude/settings.json carry the zero-attribution keys", () => {
  const root = JSON.parse(readFileSync(join(ROOT, ".claude/settings.json"), "utf8"));
  assert.equal(root.includeCoAuthoredBy, false);
  assert.deepEqual(root.attribution, { commit: "", pr: "" });
  assert.ok(root.hooks, "the existing hooks stay");
});

test("sync-agent-configs.sh merges only the attribution keys into a child settings.json", () => {
  const tmp = mkdtempSync(join(tmpdir(), "ks-sync-attr-"));
  try {
    mkdirSync(join(tmp, ".claude"), { recursive: true });
    mkdirSync(join(tmp, "ks-fake/.claude"), { recursive: true });
    mkdirSync(join(tmp, "ks-bad/.claude"), { recursive: true });
    mkdirSync(join(tmp, "ks-new"), { recursive: true });
    for (const f of [".aiignore", ".claudeignore"]) writeFileSync(join(tmp, f), "# Canonical AI ignore rules for KS-Suite\n");
    writeFileSync(join(tmp, ".claude/settings.json"), readFileSync(join(ROOT, ".claude/settings.json")));
    const apps = ["ks-fake", "ks-bad", "ks-new"].map((id) => ({ id, state: "active", platforms: ["macos"], kind: "tauri" }));
    writeFileSync(join(tmp, "suite-registry.json"), JSON.stringify({ platformAgents: {}, apps }));
    const childPath = join(tmp, "ks-fake/.claude/settings.json");
    writeFileSync(childPath, JSON.stringify({ permissions: { allow: ["Bash(ls)"] }, attribution: { commit: "x", other: 1 }, theme: "dark" }));
    writeFileSync(join(tmp, "ks-bad/.claude/settings.json"), "{ not json");

    const run = () => spawnSync(join(ROOT, "scripts/sync-agent-configs.sh"), [], { encoding: "utf8", env: { ...process.env, KS_SUITE_ROOT: tmp } });
    const r = run();
    assert.equal(r.status, 0, r.stderr);
    const child = JSON.parse(readFileSync(childPath, "utf8"));
    assert.equal(child.includeCoAuthoredBy, false);
    assert.deepEqual(child.attribution, { commit: "", pr: "", other: 1 });
    assert.deepEqual(child.permissions, { allow: ["Bash(ls)"] });
    assert.equal(child.theme, "dark");
    assert.ok(!("hooks" in child), "root hooks are not copied into the child");
    assert.equal(readFileSync(join(tmp, "ks-bad/.claude/settings.json"), "utf8"), "{ not json", "an unreadable file is kept as it is");
    assert.match(r.stderr, /not valid JSON/);
    assert.deepEqual(JSON.parse(readFileSync(join(tmp, "ks-new/.claude/settings.json"), "utf8")), { includeCoAuthoredBy: false, attribution: { commit: "", pr: "" } });

    const first = readFileSync(childPath, "utf8");
    assert.equal(run().status, 0);
    assert.equal(readFileSync(childPath, "utf8"), first, "a second run changes nothing");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
