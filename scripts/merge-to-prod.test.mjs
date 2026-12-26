// node --test scripts/merge-to-prod.test.mjs
// templates/workflows/merge-to-prod.yml (D53): the inline Node script is cut out of the YAML and run in throwaway git
// repositories with a local bare remote under os.tmpdir(). No network, no GitHub, no secrets.
// MERGE_TO_PROD_TEMPLATE=<file> runs the same tests against another copy of the template (e.g. the pre-fix one).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { test, after } from "node:test";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATES = join(HERE, "..", "templates", "workflows");
const TEMPLATE = process.env.MERGE_TO_PROD_TEMPLATE || join(TEMPLATES, "merge-to-prod.yml");
const ROOT = mkdtempSync(join(tmpdir(), "m2p-test-"));
after(() => { if (ROOT.startsWith(tmpdir() + sep) && ROOT.includes("m2p-test-")) rmSync(ROOT, { recursive: true, force: true }); });

// The heredoc body of the "Compute the release tag(s)" step, dedented like YAML dedents a block scalar.
function extractScript(file) {
  const lines = readFileSync(file, "utf8").split("\n");
  const start = lines.findIndex((l) => /node - <<'NODE'/.test(l));
  assert.ok(start >= 0, "no `node - <<'NODE'` heredoc in the template");
  const indent = lines[start].match(/^ */)[0].length;
  const body = [];
  for (let i = start + 1; i < lines.length && lines[i].trim() !== "NODE"; i++) body.push(lines[i].slice(indent));
  return body.join("\n");
}
const SCRIPT = join(ROOT, "merge-to-prod.cjs");
writeFileSync(SCRIPT, extractScript(TEMPLATE));

// The `run: |` body of the step "Push the release tag(s)" (job push-tags).
function extractPush(file) {
  const lines = readFileSync(file, "utf8").split("\n");
  const step = lines.findIndex((l) => /- name: Push the release tag\(s\)/.test(l));
  const start = lines.findIndex((l, i) => i > step && /^\s+run: \|$/.test(l));
  assert.ok(step >= 0 && start > step, "no step that pushes the tags");
  const indent = lines[start + 1].match(/^ */)[0].length;
  const body = [];
  for (let i = start + 1; i < lines.length && (lines[i].trim() === "" || lines[i].match(/^ */)[0].length >= indent); i++) body.push(lines[i].slice(indent));
  return body.join("\n");
}
const PUSH = join(ROOT, "push-tags.sh");
writeFileSync(PUSH, extractPush(TEMPLATE));
writeFileSync(join(ROOT, "gitconfig"), "");

const ENV = {
  PATH: process.env.PATH, HOME: ROOT, GIT_CONFIG_GLOBAL: join(ROOT, "gitconfig"), GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com",
  GIT_TERMINAL_PROMPT: "0",
};
const sh = (cwd, cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", env: { ...ENV, ...env } });
  if (cmd === "git" && r.status !== 0 && !env.__allowFail) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r;
};
let counter = 0;

const CODE = {
  "mobile/android/src/main/A.kt": "a", "tv/google-tv/src/main/T.kt": "t", "desktop/mac/src/main/M.kt": "m",
  "desktop/windows/src/main/W.kt": "w", "shared/src/commonMain/S.kt": "s",
};

function setup({ targets = ["android-phone"], initMessage = "chore: init", tag = "v1.0.0" } = {}) {
  const dir = join(ROOT, `r${++counter}`);
  mkdirSync(dir);
  const bare = join(dir, "origin.git");
  const work = join(dir, "work");
  sh(dir, "git", ["init", "--bare", "-q", "-b", "main", bare]);
  sh(dir, "git", ["init", "-q", "-b", "main", work]);
  sh(work, "git", ["remote", "add", "origin", bare]);
  const ctx = {
    dir, bare, work,
    write(files) { for (const [f, c] of Object.entries(files)) { mkdirSync(dirname(join(work, f)), { recursive: true }); writeFileSync(join(work, f), c); } },
    commit(message, files = {}, remove = []) {
      ctx.write(files);
      for (const f of remove) rmSync(join(work, f));
      sh(work, "git", ["add", "-A"]);
      if (ctx.link) sh(work, "git", ["update-index", "--add", "--cacheinfo", `160000,${ctx.link},ks-utility`]); // add -A would drop the pointer
      sh(work, "git", ["commit", "-q", "--allow-empty", "-m", message]);
      return sh(work, "git", ["rev-parse", "HEAD"]).stdout.trim();
    },
    tag(name) { sh(work, "git", ["tag", "-a", name, "-m", name]); sh(work, "git", ["push", "-q", "origin", `refs/tags/${name}`]); },
    remoteTags() { return sh(bare, "git", ["tag", "-l"]).stdout.split("\n").filter(Boolean).sort(); },
    gitlink(sha) { ctx.link = sha; }, // the ks-utility submodule pointer, staged by every later commit()
    run(opts = {}) {
      const env = { BEFORE_SHA: opts.before ?? "0".repeat(40), AFTER_SHA: sh(work, "git", ["rev-parse", "HEAD"]).stdout.trim() };
      if (opts.live !== false) env.HANDS_FREE = opts.handsFree ?? "true";
      env.GITHUB_STEP_SUMMARY = join(dir, "summary.md");
      env.GITHUB_OUTPUT = join(dir, "output.txt");
      writeFileSync(env.GITHUB_OUTPUT, "");
      const r = spawnSync("node", [SCRIPT], { cwd: opts.cwd || work, encoding: "utf8", env: { ...ENV, ...env } });
      // The job push-tags starts only when `plan` succeeded and gave tags (its `if:` is checked below).
      const tags = /^tags=(.+)$/m.exec(readFileSync(env.GITHUB_OUTPUT, "utf8"))?.[1];
      let out = r.stdout + r.stderr;
      let status = r.status;
      if (status === 0 && tags) {
        const p = spawnSync("bash", [PUSH], { cwd: opts.cwd || work, encoding: "utf8", env: { ...ENV, GITHUB_STEP_SUMMARY: env.GITHUB_STEP_SUMMARY, TAGS: tags, HAS_TOKEN: String(opts.token !== false) } });
        out += p.stdout + p.stderr;
        status = p.status;
      }
      return { status, pushJob: Boolean(tags), out, tags: ctx.remoteTags(), summary: existsSync(env.GITHUB_STEP_SUMMARY) ? readFileSync(env.GITHUB_STEP_SUMMARY, "utf8") : "", planned: [...r.stdout.matchAll(/^TAG (\S+)$/gm)].map((m) => m[1]) };
    },
  };
  ctx.write({ ".claude/targets.json": JSON.stringify({ app: "x", targets }), "README.md": "x", ...CODE });
  sh(work, "git", ["add", "-A"]);
  sh(work, "git", ["commit", "-q", "-m", initMessage]);
  sh(work, "git", ["push", "-q", "origin", "main"]);
  if (tag) ctx.tag(tag);
  return ctx;
}
const newTags = (r, before = ["v1.0.0"]) => r.tags.filter((t) => !before.includes(t));

// ---- a. what is shippable -------------------------------------------------------------------------------------------
const NOT_SHIPPED = [
  ".github/workflows/merge-to-prod.yml", ".github/scripts/x.mjs", ".claude/settings.json", "specs/log.md", "docs/a.png", "README.md",
  "mobile/android/README.md", "CHANGELOG.md", "PRIVACY.md", ".aiignore", ".claudeignore", ".gitignore", ".gitattributes", ".editorconfig", ".gitmodules",
  "LICENSE", "ks-suite.json", ".vscode/settings.json", "mobile/android/src/test/java/ATest.kt", "mobile/android/src/androidTest/java/B.kt",
  "shared/src/commonTest/kotlin/C.kt", "shared/src/jvmTest/kotlin/D.kt", "tests/e2e.mjs", "tools/x.test.mjs",
];
// issue: AST-D53-A
test("a: files that are not shipped never release on their own", () => {
  for (const f of NOT_SHIPPED) {
    const c = setup();
    c.commit("fix: touch", { [f]: "changed" });
    const r = c.run();
    assert.equal(r.status, 0, `${f}: ${r.out}`);
    assert.deepEqual(newTags(r), [], `${f} must not release`);
  }
});

test("a: a workflow-only merge together with real code releases once", () => {
  const c = setup();
  c.commit("fix: workflow", { ".github/workflows/x.yml": "x" });
  c.commit("fix: code", { "mobile/android/src/main/A.kt": "changed" });
  assert.deepEqual(newTags(c.run()), ["v1.0.1"]);
});

test("a: what still counts", () => {
  for (const f of ["mobile/android/src/main/A.kt", "mobile/android/src/main/res/values/strings.xml", "shared/src/commonMain/S.kt", "gradle/libs.versions.toml", "build.gradle.kts",
    "gradle.properties", "scripts/gen.sh", "mobile/android/src/main/assets/help.md", "mobile/android/src/main/latest/x.kt", "Cargo.toml", "ks-utility"]) {
    const c = setup();
    if (f === "ks-utility") c.gitlink("1".repeat(40)); else c.write({ [f]: "changed" });
    c.commit("fix: real");
    const r = c.run();
    assert.deepEqual(newTags(r), ["v1.0.1"], `${f} must release: ${r.out}`);
  }
});

// ---- b. no fallback to "all platforms" -------------------------------------------------------------------------------
// issue: AST-D53-B
test("b: a change in a platform folder the app does not have releases nothing", () => {
  for (const f of ["desktop/windows/src/main/W.kt", "desktop/mac/src/main/M.kt", "mobile/ios/App.swift"]) {
    const c = setup({ targets: ["android-phone"] });
    c.commit("feat: other platform", { [f]: "changed" });
    const r = c.run();
    assert.equal(r.status, 0, r.out);
    assert.deepEqual(newTags(r), [], `${f}: ${r.out}`);
  }
});

test("b: a change in one platform of several tags only that platform", () => {
  const c = setup({ targets: ["android-phone", "windows"] });
  c.commit("fix: windows", { "desktop/windows/src/main/W.kt": "changed" });
  assert.deepEqual(newTags(c.run()), ["windows-v1.0.1"]);
});

test("b: shared, Gradle or ks-utility changes affect all platforms with one plain tag", () => {
  for (const f of ["shared/src/commonMain/S.kt", "settings.gradle.kts", "ks-utility"]) {
    const c = setup({ targets: ["android-phone", "windows", "macos"] });
    if (f === "ks-utility") c.gitlink("2".repeat(40)); else c.write({ [f]: "changed" });
    c.commit("fix: shared");
    assert.deepEqual(newTags(c.run()), ["v1.0.1"], f);
  }
});

test("b: platform tags use the registry names (android-phone -> android, macos -> mac)", () => {
  const c = setup({ targets: ["android-phone", "macos", "windows"] });
  c.commit("fix: two", { "mobile/android/src/main/A.kt": "x", "desktop/mac/src/main/M.kt": "x" });
  assert.deepEqual(newTags(c.run()), ["android-v1.0.1", "mac-v1.0.1"]);
});

test("b: ks-suite.json platforms are used when there is no targets file", () => {
  const c = setup({ targets: [] });
  c.commit("fix: x", { ".claude/targets.json": "{}", "ks-suite.json": JSON.stringify({ platforms: ["android", "windows"] }), "mobile/android/src/main/A.kt": "x" });
  assert.deepEqual(newTags(c.run()), ["android-v1.0.1"]);
});

test("b: an app with no known platform fails instead of guessing", () => {
  const c = setup({ targets: [] });
  c.commit("fix: x", { "mobile/android/src/main/A.kt": "x" });
  const r = c.run();
  assert.notEqual(r.status, 0);
  assert.deepEqual(newTags(r), []);
});

// ---- c. the token ------------------------------------------------------------------------------------------------------
// issue: AST-D53-C
test("c: live without KS_APPS_DISPATCH_TOKEN fails with a clear error before any tag", () => {
  const c = setup();
  c.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
  const r = c.run({ token: false });
  assert.notEqual(r.status, 0, r.out);
  assert.match(r.out, /KS_APPS_DISPATCH_TOKEN/);
  assert.match(r.out, /::error::/);
  assert.deepEqual(newTags(r), []);
  assert.equal(sh(c.work, "git", ["tag", "-l", "v1.0.1"]).stdout.trim(), "", "no local tag either");
});

test("c: with the token a live run pushes", () => {
  const c = setup();
  c.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
  assert.deepEqual(newTags(c.run()), ["v1.0.1"]);
});

// ---- d. dry run ---------------------------------------------------------------------------------------------------------
// issue: AST-D53-D
test("d: dry run by default: prints and summarises the tags, pushes nothing", () => {
  for (const handsFree of [undefined, "", "false", "TRUE", "True", "1", "yes", " true"]) {
    const c = setup();
    c.commit("feat: real", { "mobile/android/src/main/A.kt": "x" });
    const r = c.run(handsFree === undefined ? { live: false } : { handsFree });
    assert.equal(r.status, 0, r.out);
    assert.deepEqual(newTags(r), [], `HANDS_FREE=${JSON.stringify(handsFree)} must not push`);
    assert.deepEqual(r.planned, ["v1.1.0"]);
    assert.match(r.summary, /DRY RUN: would push tag\(s\): v1\.1\.0/);
    assert.equal(sh(c.work, "git", ["tag", "-l", "v1.1.0"]).stdout.trim(), "");
  }
});

test("d: a dry run needs no token and never starts the job that holds it", () => {
  const c = setup();
  c.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
  const r = c.run({ live: false, token: false });
  assert.equal(r.status, 0, r.out);
  assert.equal(r.pushJob, false);
  assert.deepEqual(r.planned, ["v1.0.1"]);
  assert.deepEqual(newTags(r), []);
});

test("d: exactly `true` is live", () => {
  const c = setup();
  c.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
  const r = c.run({ handsFree: "true" });
  assert.deepEqual(newTags(r), ["v1.0.1"]);
  assert.match(r.summary, /Pushed v1\.0\.1/);
});

// ---- e. several commits and the commit text ---------------------------------------------------------------------------
const PIN = "chore: move ks-utility to v0.31.1";
test("e: a range of pin bumps and docs only does not release; one real commit among them does", () => {
  const c = setup();
  c.gitlink("3".repeat(40)); c.commit(PIN);
  c.commit("docs: more", { "specs/log.md": "x" });
  c.gitlink("4".repeat(40)); c.commit("chore: move ks-utility to v0.31.2");
  assert.deepEqual(newTags(c.run()), [], "only bumps and docs");
  c.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
  assert.deepEqual(newTags(c.run()), ["v1.0.1"]);
});

test("e: a bump commit that also changes app code counts", () => {
  const c = setup();
  c.gitlink("5".repeat(40));
  c.commit(PIN, { "mobile/android/src/main/A.kt": "x" });
  assert.deepEqual(newTags(c.run()), ["v1.0.1"]);
});

test("e: a real change first and a bump last still releases (the bump message of ANY commit does not skip)", () => {
  const c = setup();
  c.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
  c.gitlink("6".repeat(40)); c.commit(PIN);
  assert.deepEqual(newTags(c.run()), ["v1.0.1"]);
});

test("e: only a subject line decides the bump; body lines are not subjects", () => {
  const body = (extra) => `fix: squash (#1)\n\n${extra}`;
  const cases = [
    [body("feat: lookalike\nfeat!: another"), "v1.0.1"],
    [body("* feat: bullet\n* fix!: bullet"), "v1.0.1"],
    [body("BREAKING CHANGE: footer"), "v2.0.0"],
    [body("Some text\n\nBREAKING-CHANGE: footer"), "v2.0.0"],
    [body("it is a BREAKING CHANGE: not at the start"), "v1.0.1"],
    ["feat(ui): subject", "v1.1.0"],
    ["fix(ui)!: subject", "v2.0.0"],
    ["feat!: subject", "v2.0.0"],
    ["refactor: subject", "v1.0.1"],
  ];
  for (const [message, expected] of cases) {
    const c = setup();
    c.commit(message, { "mobile/android/src/main/A.kt": "x" });
    assert.deepEqual(newTags(c.run()), [expected], JSON.stringify(message));
  }
});

test("e: a docs-only feat commit does not raise the bump of a later fix", () => {
  const c = setup();
  c.commit("feat: docs only", { "docs/x.md": "x" });
  c.commit("fix: code", { "mobile/android/src/main/A.kt": "x" });
  assert.deepEqual(newTags(c.run()), ["v1.0.1"]);
});

test("e: the highest bump of several commits wins", () => {
  const c = setup();
  c.commit("fix: a", { "mobile/android/src/main/A.kt": "1" });
  c.commit("feat: b", { "mobile/android/src/main/A.kt": "2" });
  c.commit("fix: c", { "mobile/android/src/main/A.kt": "3" });
  assert.deepEqual(newTags(c.run()), ["v1.1.0"]);
});

// ---- f. other cases -------------------------------------------------------------------------------------------------------
test("f: first release of a repo with no tags", () => {
  assert.deepEqual(setup({ tag: null, initMessage: "feat: first" }).run().tags, ["v0.1.0"]);
  assert.deepEqual(setup({ tag: null, initMessage: "fix: first" }).run().tags, ["v0.0.1"]);
  assert.deepEqual(setup({ tag: null, initMessage: "feat!: first" }).run().tags, ["v1.0.0"]);
});

test("f: the event's before sha is not used: zero, unknown or force-pushed values give the same result", () => {
  for (const before of ["0".repeat(40), "f".repeat(40), "not-a-sha", ""]) {
    const c = setup();
    c.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
    assert.deepEqual(newTags(c.run({ before })), ["v1.0.1"], before);
  }
});

test("f: a shallow checkout is completed", () => {
  const c = setup();
  c.commit("fix: one", { "mobile/android/src/main/A.kt": "1" });
  c.commit("fix: two", { "mobile/android/src/main/A.kt": "2" });
  sh(c.work, "git", ["push", "-q", "origin", "main"]);
  const shallow = join(c.dir, "shallow");
  sh(c.dir, "git", ["clone", "-q", "--depth", "1", `file://${c.bare}`, shallow], { __allowFail: "" });
  sh(shallow, "git", ["config", "user.name", "t"]);
  const r = c.run({ cwd: shallow });
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(newTags(r), ["v1.0.1"]);
});

test("f: prefix tags count for the version; the next tag stays above every tag", () => {
  const c = setup({ tag: "android-v1.4.6" });
  c.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
  assert.deepEqual(newTags(c.run(), ["android-v1.4.6"]), ["v1.4.7"]);

  const m = setup({ targets: ["android-phone", "windows"], tag: "android-v1.4.6" });
  m.tag("windows-v1.2.0");
  m.commit("fix: real", { "desktop/windows/src/main/W.kt": "x" });
  assert.deepEqual(newTags(m.run(), ["android-v1.4.6", "windows-v1.2.0"]), ["windows-v1.4.7"]);
});

test("f: monotonic: a higher tag on another branch or a pre-release tag", () => {
  const c = setup();
  sh(c.work, "git", ["checkout", "-q", "-b", "side"]);
  c.commit("fix: side", { "x.txt": "x" });
  c.tag("v3.0.0");
  c.tag("v9.9.9-rc1");
  sh(c.work, "git", ["checkout", "-q", "main"]);
  c.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
  assert.deepEqual(newTags(c.run(), ["v1.0.0", "v3.0.0", "v9.9.9-rc1"]), ["v3.0.1"]);
});

test("f: MINOR and PATCH roll over at 100 (versionCode)", () => {
  const c = setup({ tag: "v1.4.99" });
  c.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
  assert.deepEqual(newTags(c.run(), ["v1.4.99"]), ["v1.5.0"]);
  const d = setup({ tag: "v1.99.99" });
  d.commit("fix: real", { "mobile/android/src/main/A.kt": "x" });
  assert.deepEqual(newTags(d.run(), ["v1.99.99"]), ["v2.0.0"]);
});

test("f: a re-run on a tagged HEAD does not tag again; a partial run is completed with the same version", () => {
  const c = setup({ targets: ["android-phone", "windows"] });
  c.commit("fix: both", { "shared/src/commonMain/S.kt": "x" });
  assert.deepEqual(newTags(c.run()), ["v1.0.1"]);
  assert.deepEqual(newTags(c.run()), ["v1.0.1"], "second run adds nothing");

  const p = setup({ targets: ["android-phone", "windows"] });
  p.commit("feat: both", { "shared/src/commonMain/S.kt": "x" });
  p.tag("android-v1.1.0"); // an earlier run pushed only this
  const r = p.run();
  assert.deepEqual(newTags(r, ["v1.0.0", "android-v1.1.0"]), ["windows-v1.1.0"]);
});

test("f: runs the queue dropped are not lost (each platform looks back to its own last release)", () => {
  const c = setup({ targets: ["android-phone", "windows"] });
  c.commit("fix: windows", { "desktop/windows/src/main/W.kt": "x" });
  c.commit("fix: android", { "mobile/android/src/main/A.kt": "x" });
  const second = c.run({ before: sh(c.work, "git", ["rev-parse", "HEAD~1"]).stdout.trim() }); // this run's own range is only the last commit
  assert.deepEqual(newTags(second), ["v1.0.1"], "both platforms changed since v1.0.0: one plain tag");

  const d = setup({ targets: ["android-phone", "windows"] });
  d.commit("fix: windows", { "desktop/windows/src/main/W.kt": "x" });
  d.tag("windows-v1.0.1");
  d.commit("fix: android", { "mobile/android/src/main/A.kt": "x" });
  assert.deepEqual(newTags(d.run(), ["v1.0.0", "windows-v1.0.1"]), ["android-v1.0.2"], "windows was already released");
});

test("f: pushes are atomic: a refused tag leaves none behind", () => {
  const c = setup({ targets: ["android-phone", "windows", "macos"] });
  writeFileSync(join(c.bare, "hooks", "pre-receive"), "#!/bin/sh\nwhile read old new ref; do case \"$ref\" in refs/tags/windows-*) exit 1;; esac; done\n");
  chmodSync(join(c.bare, "hooks", "pre-receive"), 0o755);
  c.commit("fix: two", { "mobile/android/src/main/A.kt": "x", "desktop/windows/src/main/W.kt": "x" });
  c.commit("fix: three", { "tv/google-tv/src/main/T.kt": "x" });
  const r = c.run(); // android + windows tags (tv is not a target)
  assert.notEqual(r.status, 0);
  assert.deepEqual(newTags(r), []);
});

// ---- workflow files ---------------------------------------------------------------------------------------------------------
// ks-utility's address comes from the registry (suite-registry.json), the one source of GitHub names.
const UTILITY_REPO = JSON.parse(readFileSync(join(HERE, "..", "suite-registry.json"), "utf8")).utility.repo;
const yamlOf = (name) => readFileSync(join(TEMPLATES, name), "utf8");
const FILES = ["merge-to-prod.yml", "pr-check.yml", "release-bridge.yml"];

test("j: no ${{ }} inside a run: script, every action pinned to a 40-character SHA", () => {
  for (const name of FILES) {
    const lines = yamlOf(name).split("\n");
    lines.forEach((l, i) => {
      const m = l.match(/^(\s*)(?:- )?run:\s*[|>]?[-+]?\s*$/);
      if (m) {
        const indent = m[1].length;
        for (let j = i + 1; j < lines.length && (lines[j].trim() === "" || lines[j].match(/^ */)[0].length > indent); j++) assert.ok(!lines[j].includes("${{"), `${name}:${j + 1} has an expression in run: ${lines[j]}`);
      } else if (/^\s*(?:- )?run:\s*\S/.test(l)) assert.ok(!l.includes("${{"), `${name}:${i + 1} has an expression in a one-line run`);
      const u = l.match(/^\s*(?:- )?uses:\s*(\S+)/);
      if (u && !u[1].startsWith("./") && !(u[1].startsWith(`${UTILITY_REPO}/.github/workflows/`) && u[1].endsWith("@release"))) assert.match(u[1], /@[0-9a-f]{40}$/, `${name}:${i + 1} not SHA-pinned`);
    });
  }
});

test("merge-to-prod.yml keeps its concurrency queue, skip rules and least permissions", () => {
  const y = yamlOf("merge-to-prod.yml");
  assert.match(y, /concurrency:\n  group: merge-to-prod-.*\n  cancel-in-progress: false/);
  assert.match(y, /\[skip ci\]/);
  assert.match(y, /\[skip release\]/);
  assert.match(y, /^permissions:\n  contents: read$/m);
  assert.match(y, /KS_HANDS_FREE_RELEASE/);
  assert.doesNotMatch(y, /secrets\.KS_APPS_DISPATCH_TOKEN \|\| github\.token\s*\n\s*run/);
  const plan = y.slice(y.indexOf("  plan:\n"), y.indexOf("  push-tags:\n"));
  const push = y.slice(y.indexOf("  push-tags:\n"));
  assert.doesNotMatch(plan, /secrets\.|environment:/, "the dry run holds no secret and waits for nobody");
  assert.match(push, /\n    needs: plan\n/);
  assert.match(push, /\n    if: vars\.KS_HANDS_FREE_RELEASE == 'true' && needs\.plan\.outputs\.tags != ''\n/);
  assert.match(push, /\n    environment: production\n/);
});

test("pr-check.yml: no paths-ignore (a required check must always report), the job ci-pass, ks-suite-check for every stack", () => {
  const y = yamlOf("pr-check.yml");
  assert.doesNotMatch(y, /^\s+paths(-ignore)?:/m);
  const pass = y.slice(y.indexOf("\n  ci-pass:\n"));
  assert.match(pass, /^\n  ci-pass:\n    needs: \[detect, kotlin-check, rust-check\]\n    if: \$\{\{ always\(\) \}\}\n/, "GitHub sees the job's own name, and it never is skipped");
  assert.deepEqual([...y.slice(y.indexOf("\njobs:")).matchAll(/^  ([\w-]+):$/gm)].map((m) => m[1]), ["detect", "kotlin-check", "rust-check", "ci-pass"], "it needs every other job");
  assert.match(y, /if: needs\.detect\.outputs\.kind == 'kotlin'/);
  const detect = y.slice(y.indexOf("  detect:"), y.indexOf("  kotlin-check:"));
  assert.match(detect, /suite-check\.mjs/, "ks-suite-check runs in detect, before the stack split");
  assert.match(y, /cache-read-only: \$\{\{ github\.event\.pull_request\.head\.repo\.full_name != github\.repository \}\}/);
});

test("release-bridge.yml: every `with:` name is an input of kotlin-app-release.yml, the required ones are given, the job grants the permissions", () => {
  const y = yamlOf("release-bridge.yml");
  const shared = join(HERE, "..", "ks-utility", ".github", "workflows", "kotlin-app-release.yml");
  if (!existsSync(shared)) return; // ks-utility not cloned here
  const lines = readFileSync(shared, "utf8").split("\n");
  const from = lines.findIndex((l) => l === "  workflow_call:");
  const inputs = {};
  let cur;
  for (const l of lines.slice(from + 2)) {
    if (/^    secrets:/.test(l)) break;
    const n = l.match(/^      ([a-z-]+):\s*$/);
    if (n) { cur = n[1]; inputs[cur] = { required: false }; }
    else if (cur && /^        required: true/.test(l)) inputs[cur].required = true;
  }
  const job = y.slice(y.indexOf("  release:"));
  const given = [...job.slice(job.indexOf("    with:")).matchAll(/^      ([a-z-]+):/gm)].map((m) => m[1]);
  for (const g of given) assert.ok(g in inputs, `${g} is not an input of kotlin-app-release.yml`);
  for (const [n, v] of Object.entries(inputs)) if (v.required) assert.ok(given.includes(n), `required input ${n} is missing`);
  for (const p of ["contents: write", "id-token: write", "attestations: write"]) assert.ok(job.includes(p), p);
  // ks-utility's publish job tells the site: a job of its own here would cost the owner a second approval.
  assert.deepEqual([...y.slice(y.indexOf("\njobs:\n")).matchAll(/^  ([a-z-]+):$/gm)].map((m) => m[1]), ["release"]);
  assert.doesNotMatch(y, /\/dispatches|\$\{\{[^}]*secrets\./);
});
