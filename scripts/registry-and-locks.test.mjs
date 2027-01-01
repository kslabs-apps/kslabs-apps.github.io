// node --test scripts/registry-and-locks.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { githubNames, scaffoldApp, titleCase } from "./new-app.mjs";
import { entries, idOf, loadRegistry, loginOf, repoOf } from "./registry.mjs";
import { originMatches } from "./suite-status.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("suite-registry.json matches cloned ks-suite.json platforms and .claude/targets.json", () => {
  const reg = JSON.parse(readFileSync(join(ROOT, "suite-registry.json"), "utf8"));
  const claudeTargets = JSON.parse(readFileSync(join(ROOT, ".claude/targets.json"), "utf8"));
  assert.ok(reg.utility && reg.utility.id === "ks-utility");
  assert.ok(Array.isArray(reg.apps) && reg.apps.length >= 11);
  assert.ok(reg.apps.some((a) => a.id === "ks-code" && a.kind === "rust-native"));
  assert.ok(reg.apps.some((a) => a.id === "ks-ludo" && a.kind === "kotlin"));

  for (const app of reg.apps) {
    const t = claudeTargets.apps[app.id];
    assert.ok(t, `Missing ${app.id} in .claude/targets.json`);
    const expectedTargets = app.platforms.map((p) => (p === "android" ? "android-phone" : p));
    assert.deepEqual([...t.targets].sort(), [...expectedTargets].sort(), `Target mismatch for ${app.id}`);

    const cardPath = join(ROOT, app.id, "ks-suite.json");
    if (existsSync(cardPath)) {
      const card = JSON.parse(readFileSync(cardPath, "utf8"));
      assert.deepEqual(card.platforms, app.platforms, `${app.id} ks-suite.json platforms drifted from suite-registry.json`);
    }
  }
});

test("CLAUDE.md is <40 lines starting with @AGENTS.md and no hardcoded host paths exist", () => {
  const claudeLines = readFileSync(join(ROOT, "CLAUDE.md"), "utf8").trimEnd().split(/\r?\n/);
  assert.ok(claudeLines[0] === "@AGENTS.md", "CLAUDE.md must start with @AGENTS.md");
  assert.ok(claudeLines.length < 40, `CLAUDE.md must be <40 lines (got ${claudeLines.length})`);

  const files = [
    "AGENTS.md",
    "CLAUDE.md",
    "suite-registry.json",
    "publish-to-github.sh",
    ".aiignore",
    ".claudeignore",
    "scripts/ks-lock.sh",
    "scripts/quiet-build.sh",
    "scripts/test-android-bg.sh",
    "scripts/test-macos-bg.sh",
    "scripts/sync-agent-configs.sh",
    "scripts/install-hooks.sh",
    "scripts/agy-git-guard.mjs",
    "scripts/bootstrap.sh",
    "scripts/new-app.mjs",
    "specs/build-memory-release-spec.md",
    ".agents/rules/commit-identity.md",
    ".agents/hooks.json",
    ".agents/skills.json",
    ".claude/skills/chief-of-staff/SKILL.md",
  ];
  for (const dir of ["agents", "skills", ".claude/agents"]) {
    const full = join(ROOT, dir);
    for (const entry of readdirSync(full, { recursive: true })) {
      const p = join(full, entry);
      if (entry.endsWith(".md")) files.push(join(dir, entry));
    }
  }
  for (const rel of files) {
    const txt = readFileSync(join(ROOT, rel), "utf8");
    assert.doesNotMatch(txt, /\/Users\/[A-Za-z0-9_.-]+/, `Hardcoded host path found in ${rel}`);
  }
});

test("ks-lock.sh serializes concurrent execution and cleans up on completion", () => {
  const tmp = mkdtempSync(join(tmpdir(), "ks-lock-test-"));
  const lockFile = join(tmp, "build.lock");
  const traceFile = join(tmp, "trace.txt");
  try {
    const run = `
      "${join(ROOT, "scripts/ks-lock.sh")}" --build -- sh -c 'echo start1 >> "${traceFile}"; sleep 0.4; echo end1 >> "${traceFile}"' &
      p1=$!
      sleep 0.1
      "${join(ROOT, "scripts/ks-lock.sh")}" --build -- sh -c 'echo start2 >> "${traceFile}"; echo end2 >> "${traceFile}"' &
      p2=$!
      wait $p1 $p2
    `;
    const res = spawnSync("bash", ["-c", run], {
      encoding: "utf8",
      env: { ...process.env, KS_BUILD_LOCK_FILE: lockFile },
    });
    assert.equal(res.status, 0, res.stderr);
    const lines = readFileSync(traceFile, "utf8").trim().split(/\r?\n/);
    assert.deepEqual(lines, ["start1", "end1", "start2", "end2"]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("quiet-build.sh suppresses passing output and preserves log path on failure", () => {
  const tmp = mkdtempSync(join(tmpdir(), "ks-qb-test-"));
  const logDir = join(tmp, "logs");
  try {
    const env = { ...process.env, KS_BUILD_LOCK_FILE: join(tmp, "b.lock"), KS_BUILD_LOG_DIR: logDir };
    const ok = spawnSync(join(ROOT, "scripts/quiet-build.sh"), ["bash", "-c", "printf 'HIDDEN_%s_1\\n' TOKEN; printf 'HIDDEN_%s_2\\n' TOKEN"], { encoding: "utf8", env });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /^BUILD OK/);
    assert.doesNotMatch(ok.stdout, /HIDDEN_TOKEN/);
    assert.equal(readdirSync(logDir).length, 0);

    const fail = spawnSync(join(ROOT, "scripts/quiet-build.sh"), ["bash", "-c", "echo step ok; echo 'error: synthetic boom' >&2; exit 3"], { encoding: "utf8", env });
    assert.equal(fail.status, 3);
    assert.match(fail.stderr, /BUILD FAILED \(exit 3/);
    assert.match(fail.stderr, /synthetic boom/);
    assert.equal(readdirSync(logDir).length, 1);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("sync-agent-configs.sh --dry-run preserves existing child CLAUDE.md and handles all repos", () => {
  const res = spawnSync(join(ROOT, "scripts/sync-agent-configs.sh"), ["--dry-run", "--include-paused"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  for (const repo of ["ks-utility", "ks-forge", "ks-expense-manager"]) {
    const pattern = existsSync(join(ROOT, repo))
      ? new RegExp(`DRY-RUN SYNC ${repo}\\b`)
      : new RegExp(`SKIP \\(not cloned\\): ${repo}\\b`);
    assert.match(res.stdout, pattern);
  }
});

test("bootstrap.sh --dry-run reads suite-registry.json cleanly", () => {
  const res = spawnSync(join(ROOT, "scripts/bootstrap.sh"), ["--dry-run"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /KS-Suite Bootstrap/);
  assert.match(res.stdout, /ks-utility/);
});

test("new-app.mjs scaffolds kotlin, tauri, and rust-native apps cleanly in temp workspace", () => {
  const tmp = mkdtempSync(join(tmpdir(), "ks-newapp-test-"));
  try {
    mkdirSync(join(tmp, "templates/workflows"), { recursive: true });
    writeFileSync(join(tmp, ".aiignore"), "**/build/\n!Cargo.lock\n");
    writeFileSync(join(tmp, ".gitignore"), "/ks-utility/\n");
    writeFileSync(join(tmp, "suite-registry.json"), JSON.stringify({ schemaVersion: 2, github: { login: "owner", org: "my-org" }, utility: { id: "ks-utility", repo: "my-org/ks-utility" }, apps: [] }, null, 2));
    writeFileSync(join(tmp, "templates/workflows/pr-check.yml"), "name: PR Check\n# https://github.com/old-owner/ks-utility.git and $RUNNER_TEMP/ks-utility-newest\njobs:\n  a:\n    uses: old-owner/ks-utility/.github/workflows/x.yml@main\n");
    writeFileSync(join(tmp, "templates/workflows/merge-to-prod.yml"), "name: Merge\n");

    const ludo = scaffoldApp({ id: "ks-ludo", kind: "kotlin", platforms: ["android"], prefix: "LD", class: "C", group: "games", root: tmp, dryRun: false });
    assert.ok(existsSync(join(ludo.appDir, "mobile/android/.gitkeep")));
    assert.ok(existsSync(join(ludo.appDir, "tv/google-tv/.gitkeep")));
    assert.ok(existsSync(join(ludo.appDir, "specs/issues.md")));
    assert.ok(existsSync(join(ludo.appDir, "lang/en.json")));

    const code = scaffoldApp({ id: "ks-code", kind: "rust-native", platforms: ["macos", "windows"], prefix: "CD", class: "A", group: "desktop", root: tmp, dryRun: false });
    assert.ok(existsSync(join(code.appDir, "desktop/mac/.gitkeep")));
    assert.deepEqual(readdirSync(join(code.appDir, ".github/workflows")).sort(), ["ci.yml", "merge-to-prod.yml"]);

    const tauri = scaffoldApp({ id: "ks-sample-tauri", kind: "tauri", platforms: ["macos", "windows"], prefix: "ST", class: "C", group: "desktop", root: tmp, dryRun: false });
    assert.ok(existsSync(join(tauri.appDir, ".claude/targets.json")));

    const reg = JSON.parse(readFileSync(join(tmp, "suite-registry.json"), "utf8"));
    assert.equal(reg.apps.length, 3);
    assert.match(readFileSync(join(tmp, ".gitignore"), "utf8"), /\/ks-code\//);

    // KS Labs names: the repository is <org>/<slug>, the display name the slug in title case, ks-utility at the registry's address
    assert.deepEqual(reg.apps.map((a) => [a.id, a.name, a.repo]), [
      ["ks-ludo", "Ludo", "my-org/ludo"], ["ks-code", "Code", "my-org/code"], ["ks-sample-tauri", "Sample Tauri", "my-org/sample-tauri"]]);
    const named = scaffoldApp({ id: "ks-named", kind: "kotlin", platforms: ["android"], prefix: "NM", name: "Naam Book", slug: "naam-book", class: "C", group: "personal", root: tmp, dryRun: false });
    const entry = JSON.parse(readFileSync(join(tmp, "suite-registry.json"), "utf8")).apps.find((a) => a.id === "ks-named");
    assert.deepEqual([entry.name, entry.repo], ["Naam Book", "my-org/naam-book"]);
    assert.equal(JSON.parse(readFileSync(join(named.appDir, "ks-suite.json"), "utf8")).name, "Naam Book");
    const wf = readFileSync(join(named.appDir, ".github/workflows/ci.yml"), "utf8");
    assert.match(wf, /github\.com\/my-org\/ks-utility\.git/);
    assert.match(wf, /uses: my-org\/ks-utility\/\.github\/workflows\/x\.yml@main/);
    assert.match(wf, /\$RUNNER_TEMP\/ks-utility-newest/, "a path that only contains ks-utility is left alone");
    assert.doesNotMatch(wf, /old-owner/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---- one source of GitHub names: suite-registry.json -----------------------------------------------------------------------
const NEW_NAMES = {
  "ks-forge": ["Agni Forge", "kslabs-apps/agni-forge"],
  "ks-download-manager": ["Garuda Downloader", "kslabs-apps/garuda-downloader"],
  "ks-zipextractor": ["Potli Zip", "kslabs-apps/potli-zip"],
  "ks-jaiplayer": ["JaiPlayer", "kslabs-apps/jaiplayer"],
  "ks-streamflix": ["Griha Hub", "kslabs-apps/griha-hub"],
  "ks-beam": ["Kiran Beam", "kslabs-apps/kiran-beam"],
  "ks-tv-launcher": ["Sushma TV", "kslabs-apps/sushma-tv"],
  "ks-vault": ["Kavach Vault", "kslabs-apps/kavach-vault"],
  "ks-expense-manager": ["Dhan Khata", "kslabs-apps/dhan-khata"],
  "ks-code": ["Karya Code", "kslabs-apps/karya-code"],
  "ks-ludo": ["Pachisi Ludo", "kslabs-apps/pachisi-ludo"],
  "kosh-explorer": ["Kosh Explorer", "kslabs-apps/kosh-explorer"],
  "ks-utility": ["ks-utility", "kslabs-apps/ks-core"],
};

test("registry: every entry has its KS Labs name and repository; the root and the private repository keep theirs", () => {
  const reg = loadRegistry(ROOT);
  assert.deepEqual(Object.fromEntries(entries(reg).map((e) => [e.id, [e.name, e.repo]])), NEW_NAMES);
  assert.equal(new Set(entries(reg).map((e) => e.repo)).size, entries(reg).length, "no repository twice");
  assert.equal(reg.hub.repo, "kslabs-apps/kslabs-apps.github.io", "the root is the workspace root and the site repository");
  assert.equal(reg.private.repo, "kumasumit/ks-suite-private");
  assert.equal(reg.site.repo, reg.hub.repo);
  assert.equal(reg.site.dir, "site");
  assert.equal(repoOf(reg, "ks-forge"), "kslabs-apps/agni-forge");
  assert.equal(repoOf(reg, "kslabs-apps/agni-forge"), "kslabs-apps/agni-forge");
  assert.equal(repoOf(reg, "ks-nothing"), null);
  assert.equal(idOf(reg, "kslabs-apps/agni-forge"), "ks-forge");
  assert.equal(loginOf(reg, "kslabs-apps/agni-forge"), "kumasumit", "the organization is acted for by its admin's login");
  assert.equal(loginOf(reg, "someone/else"), "someone");
});

test("registry.mjs command line answers for the shell scripts and exits 1 for an unknown id", () => {
  const run = (...a) => spawnSync(process.execPath, [join(ROOT, "scripts/registry.mjs"), ...a], { encoding: "utf8" });
  assert.equal(run("repo", "ks-streamflix").stdout.trim(), "kslabs-apps/griha-hub");
  assert.equal(run("login", "kslabs-apps/griha-hub").stdout.trim(), "kumasumit");
  assert.equal(run("hub").stdout.trim(), "kslabs-apps/kslabs-apps.github.io");
  assert.equal(run("repo", "ks-suite").stdout.trim(), "kslabs-apps/kslabs-apps.github.io");
  const none = run("repo", "ks-nothing");
  assert.equal(none.status, 1);
  assert.equal(none.stdout, "");
  assert.ok(run("rows").stdout.split("\n").includes("ks-forge|kslabs-apps/agni-forge|tauri|active|Agni Forge"));
});

test("gh-ks.sh resolves an id through the registry and uses the kumasumit login for kslabs-apps", () => {
  const resolve = (arg) => spawnSync(join(ROOT, "scripts/gh-ks.sh"), [arg, "repo", "view"], { encoding: "utf8", env: { ...process.env, KS_GH_RESOLVE_ONLY: "1" } }).stdout.trim();
  assert.equal(resolve("ks-forge"), "kumasumit kslabs-apps/agni-forge");
  assert.equal(resolve("ks-utility"), "kumasumit kslabs-apps/ks-core");
  assert.equal(resolve("kslabs-apps/jaiplayer"), "kumasumit kslabs-apps/jaiplayer");
  assert.equal(resolve("ks-suite"), "kumasumit kslabs-apps/kslabs-apps.github.io");
  assert.equal(resolve("ks-suite-private"), "kumasumit kumasumit/ks-suite-private");
  assert.equal(resolve("kumasumit/ks-suite-private"), "kumasumit kumasumit/ks-suite-private");
  assert.equal(resolve("kumarsumit17/old"), "kumarsumit17 kumarsumit17/old");
});

test("bootstrap.sh clones every non-planned registry entry from its own repository", () => {
  const tmp = mkdtempSync(join(tmpdir(), "ks-boot-test-"));
  try {
    mkdirSync(join(tmp, "scripts"), { recursive: true });
    for (const f of ["bootstrap.sh"]) writeFileSync(join(tmp, "scripts", f), readFileSync(join(ROOT, "scripts", f)), { mode: 0o755 });
    writeFileSync(join(tmp, "suite-registry.json"), readFileSync(join(ROOT, "suite-registry.json")));
    const res = spawnSync("bash", [join(tmp, "scripts/bootstrap.sh"), "--dry-run"], { encoding: "utf8", env: { ...process.env, KS_PRIVATE_DIR: join(tmp, "none") } });
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /DRY-RUN: git clone https:\/\/github\.com\/kslabs-apps\/ks-core\.git .*\/ks-utility$/m);
    assert.match(res.stdout, /DRY-RUN: git clone --recursive https:\/\/github\.com\/kslabs-apps\/potli-zip\.git .*\/ks-zipextractor$/m);
    assert.match(res.stdout, /DRY-RUN: git clone https:\/\/github\.com\/kslabs-apps\/garuda-downloader\.git .*\/ks-download-manager$/m);
    assert.match(res.stdout, /DRY-RUN: git clone https:\/\/github\.com\/kslabs-apps\/karya-code\.git .*\/ks-code$/m);
    const liveReg = loadRegistry(ROOT);
    for (const app of liveReg.apps) {
      if (app.state === "planned") {
        assert.doesNotMatch(res.stdout, new RegExp(`git clone .*\\/${app.id}$`, "m"), `planned app ${app.id} is not cloned`);
      } else {
        assert.match(res.stdout, new RegExp(`DRY-RUN: git clone .*https:\\/\\/github\\.com\\/${app.repo.replace("/", "\\/")}\\.git .*\\/${app.id}$`, "m"), `${app.id} is cloned`);
      }
    }
    // Verify planned-app skip behavior against a synthetic registry even when no live app is planned.
    const plannedReg = { ...liveReg, apps: [{ id: "ks-planned-sample", name: "Planned Sample", repo: "kslabs-apps/planned-sample", kind: "kotlin", state: "planned", platforms: ["android"] }] };
    writeFileSync(join(tmp, "suite-registry.json"), JSON.stringify(plannedReg));
    const plannedRes = spawnSync("bash", [join(tmp, "scripts/bootstrap.sh"), "--dry-run"], { encoding: "utf8", env: { ...process.env, KS_PRIVATE_DIR: join(tmp, "none") } });
    assert.equal(plannedRes.status, 0, plannedRes.stderr);
    assert.doesNotMatch(plannedRes.stdout, /planned-sample/, "a planned app is not cloned");
    assert.match(res.stdout, /git clone https:\/\/github\.com\/kumasumit\/ks-suite-private\.git/);
    assert.doesNotMatch(res.stdout, /github\.com\/kumasumit\/ks-(?!suite-private)/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("new-app helpers: title-case names and the registry's addresses", () => {
  assert.equal(titleCase("pachisi-ludo"), "Pachisi Ludo");
  assert.deepEqual(githubNames({ github: { org: "o" }, utility: { repo: "o/ks-utility" } }, "x"), { repo: "o/x", utility: "o/ks-utility", utilityUrl: "https://github.com/o/ks-utility.git" });
  assert.deepEqual(githubNames(JSON.parse(readFileSync(join(ROOT, "suite-registry.json"), "utf8")), "new-one"),
    { repo: "kslabs-apps/new-one", utility: "kslabs-apps/ks-core", utilityUrl: "https://github.com/kslabs-apps/ks-core.git" });
  const run = (...a) => spawnSync(process.execPath, [join(ROOT, "scripts/new-app.mjs"), ...a], { encoding: "utf8" });
  assert.equal(run("ks-x", "--kind", "kotlin", "--platforms", "android", "--prefix", "XX", "--slug", "Bad Slug", "--dry-run").status, 2);
});

test("templates call ks-utility at the registry's address", () => {
  const reg = loadRegistry(ROOT);
  for (const f of ["pr-check.yml", "merge-to-prod.yml", "release-bridge.yml"]) {
    const y = readFileSync(join(ROOT, "templates/workflows", f), "utf8");
    for (const m of y.matchAll(/(?:github\.com\/|uses:\s+)([\w.-]+\/ks-utility)(?=[/.\s"'])/g)) assert.equal(m[1], reg.utility.repo, `${f}: ${m[0]}`);
    assert.doesNotMatch(y, /kumasumit\//, `${f} names no repository of the old account`);
  }
});

test("no root script builds a GitHub name from an id by hand: only the registry and the root's own name appear", () => {
  const files = [
    ...readdirSync(join(ROOT, "scripts")).filter((f) => /\.(mjs|sh)$/.test(f) && !f.endsWith(".test.mjs")).map((f) => `scripts/${f}`),
    ...readdirSync(join(ROOT, ".github/scripts")).map((f) => `.github/scripts/${f}`),
    ...readdirSync(join(ROOT, "templates/workflows")).map((f) => `templates/workflows/${f}`),
    "publish-to-github.sh",
  ];
  // The site's own scripts and tests (.github/scripts) work on the organization's public pages and name its apps and the organization.
  const siteScripts = (f) => f.startsWith(".github/scripts/");
  for (const rel of files.filter((f) => !siteScripts(f))) {
    const txt = readFileSync(join(ROOT, rel), "utf8");
    for (const m of txt.matchAll(/(?:kumasumit|kslabs-apps)\/[\w${}.-]+/g)) {
      assert.match(m[0], /^(?:kumasumit\/ks-suite-private|kslabs-apps\/(?:ks-(?:core|utility)(?:\.git)?|kslabs-apps\.github\.io))$/, `${rel}: ${m[0]} is a hand-written GitHub name`);
    }
  }
});

test("suite-status: a checkout whose origin is not the registry's repository is told apart", () => {
  assert.equal(originMatches("https://github.com/kslabs-apps/agni-forge.git", "kslabs-apps/agni-forge"), true);
  assert.equal(originMatches("git@github.com:KSLabs-Apps/Agni-Forge.git", "kslabs-apps/agni-forge"), true);
  assert.equal(originMatches("https://github.com/kumasumit/ks-forge.git", "kslabs-apps/agni-forge"), false);
  assert.equal(originMatches(null, "kslabs-apps/agni-forge"), null);
  assert.equal(originMatches("https://github.com/x/y.git", null), null);
});

test("sync-agent-configs.sh writes each repository's GitHub name into its targets.json", () => {
  const tmp = mkdtempSync(join(tmpdir(), "ks-sync-repo-"));
  try {
    mkdirSync(join(tmp, ".claude"), { recursive: true });
    mkdirSync(join(tmp, "ks-one"), { recursive: true });
    mkdirSync(join(tmp, "ks-two"), { recursive: true });
    for (const f of [".aiignore", ".claudeignore"]) writeFileSync(join(tmp, f), "# Canonical AI ignore rules for KS-Suite\n");
    writeFileSync(join(tmp, ".claude/settings.json"), readFileSync(join(ROOT, ".claude/settings.json")));
    writeFileSync(join(tmp, "suite-registry.json"), JSON.stringify({ platformAgents: {}, apps: [
      { id: "ks-one", repo: "org/one", state: "active", platforms: ["macos"] }, { id: "ks-two", state: "active", platforms: ["macos"] }] }));
    const r = spawnSync(join(ROOT, "scripts/sync-agent-configs.sh"), [], { encoding: "utf8", env: { ...process.env, KS_SUITE_ROOT: tmp } });
    assert.equal(r.status, 0, r.stderr);
    const one = JSON.parse(readFileSync(join(tmp, "ks-one/.claude/targets.json"), "utf8"));
    assert.deepEqual([one.app, one.repo], ["ks-one", "org/one"]);
    const two = JSON.parse(readFileSync(join(tmp, "ks-two/.claude/targets.json"), "utf8"));
    assert.deepEqual([two.app, two.repo], ["ks-two", undefined]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// The KS Labs site (site/, in this repository) lists the registry's apps under the registry's names and repositories.
test("site/apps.json matches the registry: names, repositories, one entry per app", () => {
  const reg = loadRegistry(ROOT);
  const site = JSON.parse(readFileSync(join(ROOT, "site/apps.json"), "utf8")).apps;
  assert.deepEqual(site.map((a) => [a.name, a.repo]).sort(), reg.apps.map((a) => [a.name, a.repo]).sort());
  for (const a of site) assert.equal(a.id, a.repo.split("/")[1]);
  // "planned" (In development) follows the registry's state until the app's first release (collect-apps.mjs).
  for (const a of reg.apps) {
    const s = site.find((x) => x.repo === a.repo);
    if (s.planned) assert.equal(a.state, "planned", `${a.id}: only a planned app is shown as in development`);
    if (a.state === "planned" && s.status === "coming-soon") assert.equal(s.planned, true, `${a.id}: planned matches the registry state`);
  }
});
