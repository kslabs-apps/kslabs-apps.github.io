// node --test scripts/suite-status.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { REPOS, detectWorkflowRef, loadRepos, main } from "./suite-status.mjs";

const SCRIPT = fileURLToPath(new URL("./suite-status.mjs", import.meta.url));

test("importing suite-status.mjs runs nothing", () => {
  assert.equal(typeof main, "function");
  assert.ok(REPOS.length >= 10);
});

test("an empty workspace reports every repository as missing", () => {
  const root = mkdtempSync(join(tmpdir(), "ks-status-test-"));
  try {
    const res = spawnSync(process.execPath, [SCRIPT, "--json", "--skip-check"], { encoding: "utf8", env: { ...process.env, KS_SUITE_ROOT: root } });
    assert.equal(res.status, 0, res.stderr);
    const report = JSON.parse(res.stdout);
    // the list of a workspace without a registry; REPOS depends on which planned apps are scaffolded on this disk
    assert.equal(report.repos.length, loadRepos(root).length);
    assert.ok(report.repos.every((r) => r.present === false));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the release workflow's ks-utility ref is read: @release, @main, @dev, anything else", () => {
  const root = mkdtempSync(join(tmpdir(), "ks-status-ref-"));
  try {
    assert.equal(detectWorkflowRef(root), null);
    mkdirSync(join(root, ".github/workflows"), { recursive: true });
    for (const [ref, want] of [["release", "@release"], ["main", "@main"], ["dev", "@dev"], ["0123456", "other"]]) {
      writeFileSync(join(root, ".github/workflows/release.yml"), `    uses: my-org/ks-utility/.github/workflows/kotlin-app-release.yml@${ref}\n`);
      assert.equal(detectWorkflowRef(root), want);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// ---- ahead/behind and their freshness (AST-011) ----
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, utimesSync } from "node:fs";
import { remoteCell, remoteStatus } from "./suite-status.mjs";

const GIT_ENV = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", env: GIT_ENV, stdio: ["ignore", "pipe", "pipe"] }).trim();
const commit = (dir, file, text) => { writeFileSync(join(dir, file), text); git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", text); };

/** origin (bare), a clone `work` tracking it, and `other`, a second clone used to move origin. */
function remotes() {
  const base = mkdtempSync(join(tmpdir(), "ks-remote-test-"));
  const origin = join(base, "origin.git"), work = join(base, "work"), other = join(base, "other");
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", origin], { env: GIT_ENV });
  execFileSync("git", ["clone", "-q", origin, other], { env: GIT_ENV, stdio: "ignore" });
  commit(other, "a.txt", "a"); git(other, "push", "-q", "origin", "HEAD:main");
  execFileSync("git", ["clone", "-q", origin, work], { env: GIT_ENV, stdio: "ignore" });
  return { base, origin, work, other, clean: () => rmSync(base, { recursive: true, force: true }) };
}

// issue: AST-011
test("no upstream and a detached HEAD give null counts, never 0/0", () => {
  const base = mkdtempSync(join(tmpdir(), "ks-remote-test-"));
  try {
    const repo = join(base, "r");
    mkdirSync(repo);
    execFileSync("git", ["init", "-q", "-b", "main", repo], { env: GIT_ENV });
    commit(repo, "a.txt", "a");
    let s = remoteStatus(repo);
    assert.deepEqual([s.ahead, s.behind, s.compare, s.upstream], [null, null, "unknown", null]);
    assert.equal(remoteCell({ ...s }), "unknown (no upstream)");
    git(repo, "checkout", "-q", "--detach");
    s = remoteStatus(repo);
    assert.deepEqual([s.ahead, s.behind, s.compare, s.note], [null, null, "unknown", "detached HEAD"]);
    assert.equal(remoteStatus(join(base, "missing")).ahead, null);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

// issue: AST-011
test("without a fetch the counts are unverified and show the fetch age; with --fetch they are verified", () => {
  const r = remotes();
  try {
    commit(r.other, "b.txt", "b"); git(r.other, "push", "-q", "origin", "HEAD:main");
    let s = remoteStatus(r.work);
    assert.deepEqual([s.ahead, s.behind, s.compare], [0, 0, "unverified"]); // origin moved, the local ref has not
    assert.match(remoteCell(s), /^\+0\/-0 unverified \(/);
    assert.doesNotMatch(remoteCell(s), /verified \+0/);
    s = remoteStatus(r.work, { fetch: true });
    assert.deepEqual([s.ahead, s.behind, s.compare, s.fetchedAgeSec], [0, 1, "verified", 0]);
    assert.equal(remoteCell(s), "verified +0/-1");
    commit(r.work, "c.txt", "c");
    assert.equal(remoteCell(remoteStatus(r.work, { fetch: true })), "verified +1/-1");
    // a fetch that cannot reach the remote says so and keeps the stale numbers marked
    git(r.work, "remote", "set-url", "origin", join(r.base, "gone.git"));
    s = remoteStatus(r.work, { fetch: true });
    assert.equal(s.compare, "fetch-failed");
    assert.match(remoteCell(s), /fetch failed, stale/);
  } finally { r.clean(); }
});

// issue: AST-011
test("the fetch age comes from FETCH_HEAD", () => {
  const r = remotes();
  try {
    git(r.work, "fetch", "-q");
    const fh = join(r.work, ".git", "FETCH_HEAD");
    assert.ok(existsSync(fh));
    const threeHoursAgo = new Date(Date.now() - 3 * 3600 * 1000);
    utimesSync(fh, threeHoursAgo, threeHoursAgo);
    const s = remoteStatus(r.work);
    assert.ok(Math.abs(s.fetchedAgeSec - 3 * 3600) < 120, String(s.fetchedAgeSec));
    assert.match(remoteCell(s), /fetched 3h ago/);
  } finally { r.clean(); }
});

// issue: AST-011
test("the report carries null counts and the comparison state in JSON, and --fetch is opt-in", () => {
  const r = remotes();
  try {
    // the workspace root is a repository with an upstream; the other repositories are missing
    commit(r.other, "b.txt", "b"); git(r.other, "push", "-q", "origin", "HEAD:main");
    const cli = (...flags) => JSON.parse(spawnSync(process.execPath, [SCRIPT, "--json", "--skip-check", ...flags], { encoding: "utf8", env: { ...process.env, KS_SUITE_ROOT: r.work } }).stdout).repos[0];
    let hub = cli();
    assert.deepEqual([hub.ahead, hub.behind, hub.remote], [0, 0, "unverified"]);
    hub = cli("--fetch");
    assert.deepEqual([hub.ahead, hub.behind, hub.remote], [0, 1, "verified"]);
    git(r.work, "branch", "--unset-upstream");
    hub = cli();
    assert.deepEqual([hub.ahead, hub.behind, hub.remote, hub.upstream], [null, null, "unknown", null]);
  } finally { r.clean(); }
});

// ---- ks-utility pin status in layers (AST-012) ----
import { kotlinPin, parseDeclarations, parseLocks, tauriPin, utilityTags } from "./suite-status.mjs";

const tmp = () => mkdtempSync(join(tmpdir(), "ks-pin-test-"));

/** A ks-utility repository with v0.1.0 (c1), v0.2.0 (c2) and an untagged c3. */
function utilityRepo(dir) {
  mkdirSync(dir, { recursive: true });
  execFileSync("git", ["init", "-q", "-b", "main", dir], { env: GIT_ENV });
  const shas = [];
  for (const [i, tag] of [[1, "v0.1.0"], [2, "v0.2.0"], [3, null]]) {
    commit(dir, "f.txt", `c${i}`);
    shas.push(git(dir, "rev-parse", "HEAD"));
    if (tag) git(dir, "tag", "-a", "-m", tag, tag); // annotated, as ks-utility's release tags are
  }
  return shas;
}

/** A Kotlin app repository whose committed tree links ks-utility at `sha` (a submodule entry, no checkout yet). */
function kotlinApp(dir, sha, workflow = "@main") {
  mkdirSync(join(dir, ".github/workflows"), { recursive: true });
  execFileSync("git", ["init", "-q", "-b", "dev", dir], { env: GIT_ENV });
  writeFileSync(join(dir, ".github/workflows/release.yml"), `jobs:\n  r:\n    uses: kumasumit/ks-utility/.github/workflows/release.yml${workflow}\n`);
  writeFileSync(join(dir, "app.txt"), "app\n");
  git(dir, "add", "-A");
  if (sha) git(dir, "update-index", "--add", "--cacheinfo", `160000,${sha},ks-utility`);
  git(dir, "commit", "-q", "-m", "app");
}
const checkoutAt = (util, dest, sha) => { execFileSync("git", ["clone", "-q", util, dest], { env: GIT_ENV, stdio: "ignore" }); git(dest, "checkout", "-q", sha); };

// issue: AST-012
test("Kotlin: the committed link, the checkout, and the tag layers", () => {
  const root = tmp();
  try {
    const util = join(root, "ks-utility");
    const [c1, c2, c3] = utilityRepo(util);
    const tags = utilityTags(util);
    assert.equal(tags.bySha.get(c1)[0], "v0.1.0"); // annotated tag resolved to its commit
    const pinOf = (name, sha, { workflow = "@main", setup } = {}) => {
      const app = join(root, name);
      kotlinApp(app, sha, workflow);
      if (setup) setup(app);
      return kotlinPin(app, { tags, workflowRef: workflow });
    };
    let p = pinOf("ok", c1, { setup: (a) => checkoutAt(util, join(a, "ks-utility"), c1) });
    assert.deepEqual([p.status, p.ref, p.tag, p.gitlink, p.checkout], ["ok", "v0.1.0", "v0.1.0", c1, c1]);
    p = pinOf("drift", c1, { setup: (a) => checkoutAt(util, join(a, "ks-utility"), c2) });
    assert.deepEqual([p.status, p.gitlink, p.checkout], ["DRIFT", c1, c2]);
    assert.match(p.notes.join(), /checkout is .*records/);
    p = pinOf("untagged", c3, { setup: (a) => checkoutAt(util, join(a, "ks-utility"), c3) });
    assert.deepEqual([p.status, p.tag], ["UNTAGGED", null]);
    p = pinOf("devpin", c3, { workflow: "@dev", setup: (a) => checkoutAt(util, join(a, "ks-utility"), c3) });
    assert.equal(p.status, "dev-pin");
    p = pinOf("nolink", null);
    assert.equal(p.status, "MISSING");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// issue: AST-012
test("Kotlin: an uninitialised submodule never reports the parent repository's HEAD", () => {
  const root = tmp();
  try {
    const util = join(root, "ks-utility");
    const [c1] = utilityRepo(util);
    const tags = utilityTags(util);
    for (const [name, make] of [["empty", (a) => mkdirSync(join(a, "ks-utility"))], ["absent", () => {}], ["plain files", (a) => { mkdirSync(join(a, "ks-utility")); writeFileSync(join(a, "ks-utility", "x.txt"), "x"); }]]) {
      const app = join(root, name);
      kotlinApp(app, c1);
      make(app);
      const parentHead = git(app, "rev-parse", "HEAD");
      const p = kotlinPin(app, { tags, workflowRef: "@main" });
      assert.equal(p.status, "UNINITIALIZED", name);
      assert.equal(p.checkout, null, name);
      assert.notEqual(p.checkout, parentHead, name);
      assert.equal(p.gitlink, c1, name);
      assert.ok(!JSON.stringify(p).includes(parentHead), `${name}: the parent's HEAD must not appear`);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

const TAG_SHA = {
  v1: "1111111111111111111111111111111111111111",
  v2: "2222222222222222222222222222222222222222",
  dev: "3333333333333333333333333333333333333333",
};
const fakeTags = { byTag: new Map([["v0.1.0", TAG_SHA.v1], ["v0.2.0", TAG_SHA.v2]]), bySha: new Map([[TAG_SHA.v1, ["v0.1.0"]], [TAG_SHA.v2, ["v0.2.0"]]]) };
const pkgJson = (ref) => `{\n  "dependencies": {\n    "ks-utility": "git+https://github.com/kumasumit/ks-utility.git#${ref}"\n  }\n}\n`;
const cargoToml = (ref, kind = "tag") => `[dependencies]\nks-utility = { git = "https://github.com/kumasumit/ks-utility", ${kind} = "${ref}", features = ["x"] }\nserde = "1"\n`;
const pkgLock = (ref, sha) => `{\n  "packages": {\n    "": {\n      "dependencies": {\n        "ks-utility": "git+https://github.com/kumasumit/ks-utility.git#${ref}"\n      }\n    },\n    "node_modules/ks-utility": {\n      "resolved": "git+ssh://git@github.com/kumasumit/ks-utility.git#${sha}"\n    }\n  }\n}\n`;
const cargoLock = (ref, sha, kind = "tag") => `[[package]]\nname = "ks-utility"\nversion = "0.1.0"\nsource = "git+https://github.com/kumasumit/ks-utility?${kind}=${ref}#${sha}"\n`;

/** A Tauri app tree. `over` replaces or adds files by relative path; a null value removes one. */
function tauriApp(dir, over = {}, ref = "v0.1.0", sha = TAG_SHA.v1) {
  const files = {
    "shared/package.json": pkgJson(ref),
    "shared/package-lock.json": pkgLock(ref, sha),
    "shared/src-tauri/Cargo.toml": cargoToml(ref),
    "shared/src-tauri/engine/Cargo.toml": cargoToml(ref),
    "shared/src-tauri/Cargo.lock": cargoLock(ref, sha),
    ...over,
  };
  for (const [f, text] of Object.entries(files)) {
    if (text === null) continue;
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  return dir;
}

// issue: AST-012
test("Tauri: declarations and lockfiles that agree are ok; the engine crate and lockfiles are read too", () => {
  const root = tmp();
  try {
    const p = tauriPin(tauriApp(join(root, "ok")), { tags: fakeTags, workflowRef: "@main" });
    assert.deepEqual([p.status, p.ref, p.tag, p.sha], ["ok", "v0.1.0", "v0.1.0", TAG_SHA.v1]);
    assert.deepEqual(p.declared.map((d) => d.file).sort(), ["shared/package.json", "shared/src-tauri/Cargo.toml", "shared/src-tauri/engine/Cargo.toml"]);
    assert.ok(p.locked.some((l) => l.file === "shared/src-tauri/Cargo.lock") && p.locked.some((l) => l.file === "shared/package-lock.json"));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// issue: AST-012
test("Tauri: any disagreement between the layers is a CONFLICT, even when the first match looks fine", () => {
  const root = tmp();
  try {
    const conflict = (name, over, ref, sha) => {
      const p = tauriPin(tauriApp(join(root, name), over, ref, sha), { tags: fakeTags, workflowRef: "@main" });
      assert.equal(p.status, "CONFLICT", `${name}: ${p.notes.join()}`);
      return p;
    };
    // the old reader returned the first match (package.json) and never saw these
    conflict("engine", { "shared/src-tauri/engine/Cargo.toml": cargoToml("v0.2.0") });
    conflict("cargo", { "shared/src-tauri/Cargo.toml": cargoToml("v0.2.0") });
    conflict("cargo-rev", { "shared/src-tauri/Cargo.toml": cargoToml("abcdef1", "rev") });
    conflict("pkg", { "shared/package.json": pkgJson("v0.2.0") });
    conflict("cargo-lock-tag", { "shared/src-tauri/Cargo.lock": cargoLock("v0.2.0", TAG_SHA.v1) });
    conflict("cargo-lock-sha", { "shared/src-tauri/Cargo.lock": cargoLock("v0.1.0", TAG_SHA.v2) });
    conflict("pkg-lock-sha", { "shared/package-lock.json": pkgLock("v0.1.0", TAG_SHA.v2) });
    conflict("pkg-lock-ref", { "shared/package-lock.json": pkgLock("v0.2.0", TAG_SHA.v1) });
    conflict("locks-agree-but-not-the-tag", {}, "v0.1.0", TAG_SHA.v2);
    const p = conflict("note", { "shared/src-tauri/engine/Cargo.toml": cargoToml("v0.2.0") });
    assert.match(p.notes.join(), /declarations disagree: .*engine\/Cargo\.toml v0\.2\.0/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// issue: AST-012
test("Tauri: @dev is a dev-pin, an untagged commit with @main is UNTAGGED, a commit that is a release tag is ok", () => {
  const root = tmp();
  try {
    const dev = (dir) => tauriApp(dir, { "shared/package.json": pkgJson(TAG_SHA.dev.slice(0, 7)), "shared/src-tauri/Cargo.toml": cargoToml(TAG_SHA.dev.slice(0, 7), "rev"), "shared/src-tauri/engine/Cargo.toml": cargoToml(TAG_SHA.dev.slice(0, 7), "rev"), "shared/package-lock.json": pkgLock(TAG_SHA.dev.slice(0, 7), TAG_SHA.dev), "shared/src-tauri/Cargo.lock": cargoLock(TAG_SHA.dev.slice(0, 7), TAG_SHA.dev, "rev") });
    assert.equal(tauriPin(dev(join(root, "a")), { tags: fakeTags, workflowRef: "@dev" }).status, "dev-pin");
    const untagged = tauriPin(dev(join(root, "b")), { tags: fakeTags, workflowRef: "@main" });
    assert.equal(untagged.status, "UNTAGGED");
    assert.match(untagged.notes.join(), /not a ks-utility release tag/);
    assert.equal(tauriPin(tauriApp(join(root, "c")), { tags: fakeTags, workflowRef: "@dev" }).status, "dev-pin"); // tagged but still @dev
    // a commit pin that IS a release's commit resolves to that tag
    const byRev = tauriApp(join(root, "d"), { "shared/package.json": pkgJson("1111111"), "shared/src-tauri/Cargo.toml": cargoToml("1111111", "rev"), "shared/src-tauri/engine/Cargo.toml": cargoToml("1111111", "rev"), "shared/package-lock.json": pkgLock("1111111", TAG_SHA.v1), "shared/src-tauri/Cargo.lock": cargoLock("1111111", TAG_SHA.v1, "rev") });
    const p = tauriPin(byRev, { tags: fakeTags, workflowRef: "@main" });
    assert.deepEqual([p.status, p.tag], ["ok", "v0.1.0"]);
    // nothing declared; and no clone to compare with
    assert.equal(tauriPin(join(root, "empty-never-made"), { tags: fakeTags, workflowRef: "@main" }).status, "MISSING");
    assert.equal(tauriPin(tauriApp(join(root, "e")), { tags: null, workflowRef: "@main" }).status, "unverified");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the manifest and lockfile readers", () => {
  assert.deepEqual(parseDeclarations(cargoToml("v1.2.3"), "x/Cargo.toml"), [{ file: "x/Cargo.toml", ref: "v1.2.3" }]);
  assert.deepEqual(parseDeclarations('[dependencies.ks-utility]\ngit = "https://github.com/kumasumit/ks-utility"\ntag = "v1.0.0"\n[dependencies.other]\ntag = "v9"\n', "Cargo.toml").map((d) => d.ref), ["v1.0.0"]);
  assert.deepEqual(parseDeclarations('ks-utility = { path = "../ks-utility" }\n', "Cargo.toml"), []);
  assert.deepEqual(parseDeclarations(pkgJson("v1.2.3"), "package.json").map((d) => d.ref), ["v1.2.3"]);
  assert.deepEqual(parseLocks(cargoLock("v1.2.3", TAG_SHA.v1), "Cargo.lock"), [{ file: "Cargo.lock", ref: "v1.2.3", sha: TAG_SHA.v1 }]);
  assert.deepEqual(parseLocks(pkgLock("v1.2.3", TAG_SHA.v1), "package-lock.json").map((l) => [l.ref, l.sha]), [["v1.2.3", null], [null, TAG_SHA.v1]]);
});

// issue: AST-012
test("the report carries the pin layers in JSON, and --strict fails on anything but ok or dev-pin", () => {
  const root = tmp();
  try {
    const util = join(root, "ks-utility");
    const [c1, , c3] = utilityRepo(util);
    kotlinApp(join(root, "ks-jaiplayer"), c1);
    checkoutAt(util, join(root, "ks-jaiplayer", "ks-utility"), c1);
    kotlinApp(join(root, "ks-streamflix"), c3, "@dev");
    checkoutAt(util, join(root, "ks-streamflix", "ks-utility"), c3);
    const cli = (...flags) => spawnSync(process.execPath, [SCRIPT, "--json", "--skip-check", ...flags], { encoding: "utf8", env: { ...process.env, KS_SUITE_ROOT: root } });
    let res = cli("--strict");
    assert.equal(res.status, 0, res.stderr);
    const repos = Object.fromEntries(JSON.parse(res.stdout).repos.filter((r) => r.present).map((r) => [r.name, r]));
    assert.deepEqual([repos["ks-jaiplayer"].pin.status, repos["ks-jaiplayer"].utilityPin], ["ok", "v0.1.0"]);
    assert.equal(repos["ks-streamflix"].pin.status, "dev-pin");
    assert.equal(repos["ks-streamflix"].workflowRef, "@dev");
    // --release is --strict without the dev-pin exception: ks-streamflix at @dev fails it
    res = cli("--release");
    assert.equal(res.status, 2);
    assert.match(res.stderr, /--release/);
    assert.match(JSON.parse(res.stdout).pinProblems.join(), /ks-streamflix: dev-pin/);
    // break one: an uninitialised submodule fails --strict, plain output still exits 0
    rmSync(join(root, "ks-jaiplayer", "ks-utility"), { recursive: true, force: true });
    mkdirSync(join(root, "ks-jaiplayer", "ks-utility"));
    res = cli("--strict");
    assert.equal(res.status, 2);
    assert.match(res.stderr, /--strict/);
    const broken = JSON.parse(res.stdout);
    assert.equal(broken.repos.find((r) => r.name === "ks-jaiplayer").pin.status, "UNINITIALIZED");
    assert.match(broken.pinProblems.join(), /ks-jaiplayer: UNINITIALIZED/);
    assert.equal(cli().status, 0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
