// node --test scripts/architecture.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { blocks, bySemver, devRef, isoWeek, recorded, sha, stamp, stamped } from "./architecture.mjs";

test("the main diagram is the block right after the png marker", () => {
  const md = "# T\n\n```mermaid\ngraph TD\nA-->B\n```\n\n<!-- png: architecture.png -->\n```mermaid\ngraph LR\nX-->Y\n```\n";
  const list = blocks(md);
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((b) => b.main), [false, true]);
  assert.equal(list[1].src, "graph LR\nX-->Y\n");
  assert.equal(list[1].line, 8); // the marker line
});

test("the recorded-state table rows are read", () => {
  const md = "## Recorded state\n\n| `ks-app` | v1.2.3 | v0.29.0 | `abc1234` | x |\n| `ks-utility` | v0.29.0 | — | — | y |\n\n## Next\n| `other` | v1 | v1 | `abc1234` |\n";
  assert.deepEqual(recorded(md).map((r) => [r.app, r.release, r.pin, r.commit]), [
    ["ks-app", "v1.2.3", "v0.29.0", "abc1234"],
    ["ks-utility", "v0.29.0", "—", "—"],
  ]);
});

test("ISO weeks and version ordering", () => {
  assert.equal(isoWeek("20261214"), "2026-W51");
  assert.equal(isoWeek("20210103"), "2020-W53");
  assert.deepEqual(["v0.9.0", "v0.29.1", "v0.29.0"].sort(bySemver), ["v0.29.1", "v0.29.0", "v0.9.0"]);
});

test("the PNG carries the SHA-256 of its source in a tEXt chunk", () => {
  const dir = mkdtempSync(join(tmpdir(), "ks-arch-test-"));
  try {
    // signature, an empty IHDR-less chunk list is enough for stamp(): it only inserts before IEND
    const iend = Buffer.from("0000000049454e44ae426082", "hex");
    const file = join(dir, "a.png");
    writeFileSync(file, Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), iend]));
    assert.equal(stamped(file), null);
    stamp(file, sha("graph TD\n"));
    assert.equal(stamped(file), sha("graph TD\n"));
    assert.equal(stamped(join(dir, "missing.png")), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---- save: commit only approved paths (AST-010) ----
import { execFileSync } from "node:child_process";
import { existsSync as exists, mkdirSync, readFileSync } from "node:fs";
import { DEFAULT_SAVE_PATHS, commitApproved, normalizePaths, parseSaveArgs, saveFlow } from "./architecture.mjs";

const GIT_ENV = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
// saveFlow runs git itself, so the test identity is set for this whole process (CI runners have none).
Object.assign(process.env, { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" });
const g = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", env: GIT_ENV, stdio: ["ignore", "pipe", "pipe"] }).trim();
const put = (dir, file, text) => { mkdirSync(join(dir, file, ".."), { recursive: true }); writeFileSync(join(dir, file), text); };

/** A bare origin plus a working clone on main, with one commit holding the architecture files and a decisions page. */
function privateRepo() {
  const base = mkdtempSync(join(tmpdir(), "ks-save-test-"));
  const origin = join(base, "origin.git"), dir = join(base, "private");
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", origin], { env: GIT_ENV });
  execFileSync("git", ["init", "-q", "-b", "main", dir], { env: GIT_ENV });
  g(dir, "remote", "add", "origin", origin);
  put(dir, "architecture.md", "v1\n"); put(dir, "architecture.png", "png1\n"); put(dir, "decisions.md", "d1\n"); put(dir, "downloads/own.json", "[]\n");
  g(dir, "add", "-A"); g(dir, "commit", "-q", "-m", "init"); g(dir, "push", "-q", "origin", "main");
  const calls = [];
  const transport = {
    fetch() { calls.push("fetch"); g(dir, "fetch", "-q", "origin", "main"); },
    push() { calls.push("push"); g(dir, "push", "-q", "origin", "main"); },
    pushed: "Pushed.",
  };
  const logs = [];
  const steps = { render() { calls.push("render"); }, check() { calls.push("check"); }, snapshot() { calls.push("snapshot"); }, transport, log: (m) => logs.push(m) };
  const other = join(base, "other"); // a second clone, to move origin
  return { base, dir, origin, calls, logs, steps, other, clean: () => rmSync(base, { recursive: true, force: true }),
    originHead: () => execFileSync("git", ["--git-dir", origin, "rev-parse", "main"], { encoding: "utf8" }).trim() };
}
const files = (dir, rev = "HEAD") => g(dir, "show", "--name-only", "--format=", rev).split("\n").filter(Boolean).sort();

// issue: AST-010
test("save commits only the default paths and leaves other sessions' work alone", () => {
  const r = privateRepo();
  try {
    put(r.dir, "architecture.md", "v2\n"); put(r.dir, "architecture.png", "png2\n");
    put(r.dir, "decisions.md", "d1 edited by another session\n"); // tracked, unstaged
    put(r.dir, "draft-unapproved.md", "draft\n"); // untracked
    put(r.dir, "evidence/raw.log", "log\n"); // untracked folder
    const before = r.originHead();
    saveFlow(r.dir, parseSaveArgs(["arch update"]), r.steps);
    assert.deepEqual(files(r.dir), ["architecture.md", "architecture.png"]);
    assert.equal(g(r.dir, "log", "-1", "--format=%s"), "arch update");
    assert.equal(readFileSync(join(r.dir, "decisions.md"), "utf8"), "d1 edited by another session\n");
    assert.ok(exists(join(r.dir, "draft-unapproved.md")) && exists(join(r.dir, "evidence/raw.log")));
    assert.notEqual(r.originHead(), before);
    assert.equal(r.originHead(), g(r.dir, "rev-parse", "HEAD"));
    assert.ok(r.logs.some((l) => /Left alone[^]*3 other uncommitted/.test(l)), r.logs.join("\n"));
    assert.deepEqual(r.calls, ["fetch", "render", "check", "push", "snapshot"]);
  } finally { r.clean(); }
});

// issue: AST-010
test("save refuses when something outside the paths is staged, and leaves the index as it was", () => {
  const r = privateRepo();
  try {
    put(r.dir, "architecture.md", "v2\n");
    put(r.dir, "decisions.md", "staged by another session\n"); g(r.dir, "add", "decisions.md");
    put(r.dir, "apps/ks-x/new.md", "new\n"); g(r.dir, "add", "apps/ks-x/new.md");
    const index = g(r.dir, "diff", "--cached", "--name-only");
    const head = g(r.dir, "rev-parse", "HEAD");
    assert.throws(() => saveFlow(r.dir, parseSaveArgs(["x"]), r.steps), /other staged changes[^]*decisions\.md/);
    assert.equal(g(r.dir, "diff", "--cached", "--name-only"), index);
    assert.equal(g(r.dir, "rev-parse", "HEAD"), head);
    assert.equal(r.originHead(), head);
    assert.deepEqual(r.calls, []); // refused before fetch, render or anything else
    assert.throws(() => commitApproved(r.dir, "x", ["architecture.md"]), /other staged changes/);
    // naming only apps/ still refuses: decisions.md is staged and outside it
    assert.throws(() => saveFlow(r.dir, parseSaveArgs(["apps", "--", "apps/"]), r.steps), /other staged changes[^]*decisions\.md/);
    assert.equal(g(r.dir, "diff", "--cached", "--name-only"), index);
  } finally { r.clean(); }
});

// issue: AST-010
test("save -- <paths> commits those paths, including other files staged inside them", () => {
  const r = privateRepo(), dl = privateRepo();
  try {
    put(r.dir, "apps/ks-x/README.md", "a\n"); put(r.dir, "apps/ks-x/mockups/m.md", "m\n"); g(r.dir, "add", "apps/ks-x/mockups/m.md");
    put(r.dir, "architecture.md", "v2 not mine\n");
    saveFlow(r.dir, parseSaveArgs(["app files", "--", "apps/ks-x/"]), r.steps);
    assert.deepEqual(files(r.dir), ["apps/ks-x/README.md", "apps/ks-x/mockups/m.md"]);
    assert.match(g(r.dir, "status", "--porcelain"), /architecture\.md/);
    put(dl.dir, "downloads/2026-12-14.json", "{}\n"); put(dl.dir, "downloads/own.json", "[{}]\n"); put(dl.dir, "decisions.md", "d2\n");
    saveFlow(dl.dir, parseSaveArgs(["downloads: snapshot", "--", "downloads/"]), dl.steps);
    assert.deepEqual(files(dl.dir), ["downloads/2026-12-14.json", "downloads/own.json"]);
  } finally { r.clean(); dl.clean(); }
});

// issue: AST-010
test("save with nothing to commit pushes nothing, even when local main is ahead with someone else's commit", () => {
  const r = privateRepo();
  try {
    put(r.dir, "decisions.md", "d2\n"); g(r.dir, "commit", "-q", "-am", "another session's local commit");
    const remote = r.originHead();
    saveFlow(r.dir, parseSaveArgs(["x"]), r.steps);
    assert.equal(r.originHead(), remote);
    assert.ok(!r.calls.includes("push"));
    assert.ok(r.logs.some((l) => /No changes in architecture\.md architecture\.png/.test(l)));
  } finally { r.clean(); }
});

// issue: AST-010
test("save does not push other commits: local main must be origin/main plus exactly this run's commit", () => {
  const r = privateRepo();
  try {
    put(r.dir, "decisions.md", "d2\n"); g(r.dir, "commit", "-q", "-am", "another session's local commit");
    put(r.dir, "architecture.md", "v2\n");
    const remote = r.originHead();
    saveFlow(r.dir, parseSaveArgs(["mine"]), r.steps);
    assert.equal(g(r.dir, "log", "-1", "--format=%s"), "mine");
    assert.equal(r.originHead(), remote, "origin must not move");
    assert.ok(!r.calls.includes("push"));
    assert.ok(r.logs.some((l) => /Not pushed: local main holds more than this run's commit[^]*push origin main/.test(l)), r.logs.join("\n"));
  } finally { r.clean(); }
});

// issue: AST-010
test("with a remote, save refuses unless HEAD is main; without one a branch is fine", () => {
  const r = privateRepo();
  try {
    g(r.dir, "checkout", "-q", "-b", "work");
    put(r.dir, "architecture.md", "v2\n");
    const head = g(r.dir, "rev-parse", "HEAD");
    assert.throws(() => saveFlow(r.dir, parseSaveArgs(["x"]), r.steps), /HEAD is work, not main/);
    assert.equal(g(r.dir, "rev-parse", "HEAD"), head); // nothing committed
    assert.deepEqual(r.calls, []);
    g(r.dir, "checkout", "-q", "--detach");
    assert.throws(() => saveFlow(r.dir, parseSaveArgs(["x"]), r.steps), /HEAD is detached, not main/);
    saveFlow(r.dir, parseSaveArgs(["x"]), { ...r.steps, transport: null }); // no remote: a local commit is harmless
    assert.deepEqual(files(r.dir), ["architecture.md"]);
  } finally { r.clean(); }
});

// issue: AST-010
test("render and check run only when the architecture files are being saved", () => {
  const r = privateRepo();
  try {
    put(r.dir, "downloads/2026-12-14.json", "{}\n");
    put(r.dir, "architecture.md", "someone else's draft\n");
    saveFlow(r.dir, parseSaveArgs(["dl", "--", "downloads/"]), r.steps);
    assert.deepEqual(r.calls, ["fetch", "push", "snapshot"]); // no render, no check
    assert.deepEqual(files(r.dir), ["downloads/2026-12-14.json"]);
    assert.match(g(r.dir, "status", "--porcelain"), /architecture\.md/); // the draft is untouched
    r.calls.length = 0;
    put(r.dir, "architecture.png", "png2\n");
    saveFlow(r.dir, parseSaveArgs(["a", "--", "architecture.png"]), r.steps);
    assert.deepEqual(r.calls, ["fetch", "render", "check", "push", "snapshot"]);
  } finally { r.clean(); }
});

// issue: AST-010
test("save pushes only when HEAD is exactly this run's commit", () => {
  const r = privateRepo();
  try {
    put(r.dir, "architecture.md", "v2\n");
    // a session that commits right after ours (before the push) must not be pushed with it
    const steps = { ...r.steps, snapshot() { r.calls.push("snapshot"); } };
    const real = steps.transport.push;
    const racing = { ...steps.transport, fetch: steps.transport.fetch };
    let done = false;
    steps.check = () => { r.calls.push("check"); if (!done) { done = true; put(r.dir, "decisions.md", "d2\n"); g(r.dir, "commit", "-q", "-am", "racing commit"); } };
    saveFlow(r.dir, parseSaveArgs(["x"]), { ...steps, transport: racing });
    assert.ok(!r.calls.includes("push"), "HEAD was another commit: no push");
    assert.notEqual(r.originHead(), g(r.dir, "rev-parse", "HEAD"));
    assert.equal(typeof real, "function");
  } finally { r.clean(); }
});

// issue: AST-010
test("a failing git command is one clear message", () => {
  const base = mkdtempSync(join(tmpdir(), "ks-save-test-"));
  try {
    mkdirSync(join(base, ".git")); // looks like a repository, is not one
    assert.throws(() => saveFlow(base, parseSaveArgs(["x"]), { transport: null, render() {}, check() {}, snapshot() {}, log() {} }), (e) => /^git \S+ \S* ?failed in .+: \S/.test(e.message) && !/Command failed/.test(e.message));
  } finally { rmSync(base, { recursive: true, force: true }); }
});

// issue: AST-010
test("save fast-forwards a main that is behind, and refuses a diverged one", () => {
  const r = privateRepo();
  try {
    execFileSync("git", ["clone", "-q", r.origin, r.other], { env: GIT_ENV });
    put(r.other, "decisions.md", "d2 from elsewhere\n"); g(r.other, "commit", "-q", "-am", "elsewhere"); g(r.other, "push", "-q", "origin", "main");
    put(r.dir, "architecture.md", "v2\n");
    saveFlow(r.dir, parseSaveArgs(["x"]), r.steps);
    assert.equal(readFileSync(join(r.dir, "decisions.md"), "utf8"), "d2 from elsewhere\n");
    assert.equal(r.originHead(), g(r.dir, "rev-parse", "HEAD"));
    assert.equal(g(r.dir, "rev-list", "--count", "HEAD"), "3");
    // now diverge: origin moves, local commits something else
    g(r.other, "pull", "-q", "--ff-only", "origin", "main"); put(r.other, "decisions.md", "d3\n"); g(r.other, "commit", "-q", "-am", "elsewhere 2"); g(r.other, "push", "-q", "origin", "main");
    put(r.dir, "apps/a.md", "a\n"); g(r.dir, "add", "-A"); g(r.dir, "commit", "-q", "-m", "local only");
    put(r.dir, "architecture.md", "v3\n");
    const head = g(r.dir, "rev-parse", "HEAD");
    assert.throws(() => saveFlow(r.dir, parseSaveArgs(["y"]), r.steps), /diverged/);
    assert.equal(g(r.dir, "rev-parse", "HEAD"), head);
    assert.equal(readFileSync(join(r.dir, "architecture.md"), "utf8"), "v3\n");
  } finally { r.clean(); }
});

// issue: AST-010
test("save without a remote commits and says it did not push", () => {
  const r = privateRepo();
  try {
    put(r.dir, "architecture.png", "png2\n");
    saveFlow(r.dir, parseSaveArgs(["x"]), { ...r.steps, transport: null });
    assert.deepEqual(files(r.dir), ["architecture.png"]);
    assert.ok(r.logs.some((l) => /No remote; not pushed/.test(l)));
  } finally { r.clean(); }
});

// issue: AST-010
test("save's arguments: default paths, explicit paths, and paths that could escape", () => {
  assert.deepEqual(parseSaveArgs([]), { message: "Architecture update", paths: DEFAULT_SAVE_PATHS });
  assert.deepEqual(parseSaveArgs(["m"]), { message: "m", paths: ["architecture.md", "architecture.png"] });
  assert.deepEqual(parseSaveArgs(["m", "--", "apps/ks-x/", "./downloads//own.json"]), { message: "m", paths: ["apps/ks-x/", "downloads/own.json"] });
  assert.deepEqual(parseSaveArgs(["--", "a.md"]), { message: "Architecture update", paths: ["a.md"] });
  assert.throws(() => parseSaveArgs(["m", "--"]), /at least one path/);
  assert.throws(() => parseSaveArgs(["m", "extra"]), /Usage/);
  for (const bad of ["/etc/passwd", "../x", "a/../../x", ".git/config", "a/.git/x", ":(top)x", "a*", "", ".", "/", "a\\b"]) {
    assert.throws(() => normalizePaths([bad]), /not a repository-relative path/, JSON.stringify(bad));
  }
});

// D53: the new repositories have `main` only; a repository that still has `dev` is read from `dev`.
test("the drift check reads origin/dev while a repository has one, else origin/main", () => {
  const dir = mkdtempSync(join(tmpdir(), "ks-devref-"));
  try {
    const git = (...a) => spawnSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8" });
    git("init", "-q", "-b", "main");
    git("commit", "-q", "--allow-empty", "-m", "first");
    assert.equal(devRef(dir), "origin/main", "no remote branches at all: main");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    assert.equal(devRef(dir), "origin/main");
    git("update-ref", "refs/remotes/origin/dev", "HEAD");
    assert.equal(devRef(dir), "origin/dev");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
