#!/usr/bin/env node
// Keeps the suite architecture pages and PNG in step. They live in the private repository
// ks-suite-private/, a sibling of the KS-Suite folder (owner, 2026-11-29; KS_PRIVATE_DIR
// overrides), and is never committed to ks-suite.
// This script holds no architecture content. Deterministic: it validates, renders and flags; it
// never decides or edits the architecture text.
//
//   node scripts/architecture.mjs render   validate every Mermaid block, render the main one to
//                                          architecture.png (skipped when it is unchanged)
//   node scripts/architecture.mjs check    validate the blocks; the PNG was rendered from the
//                                          current main block; every app in site/apps.json is
//                                          covered; relative links resolve. Exit 1 on a problem
//   node scripts/architecture.mjs save "<message>" [-- <path>...]
//                                          render + check, then commit ONLY the given repository-relative
//                                          paths in the private repository (default: architecture.md and
//                                          architecture.png), push, then snapshot. A session saving its own
//                                          files names them: `save "<msg>" -- apps/<repo>/` (AST-010).
//                                          Before anything changes it refuses if other files are staged
//                                          (another session's work; the index is left as it was), fetches
//                                          and fast-forwards main (refuses when diverged), commits with
//                                          `--only`, and says which other files were left alone. It pushes
//                                          only when GitHub reports the repository PRIVATE, HEAD is main
//                                          and local main is origin/main plus exactly this run's commit;
//                                          otherwise it prints the push command. Never pushes without a
//                                          new commit from this run. The step after every architecture update
//   node scripts/architecture.mjs snapshot a git bundle of the private repo, with a SHA-256 file,
//                                          in ~/KS-Suite-backups/ks-private/ (KS_PRIVATE_BACKUPS
//                                          overrides); skipped when the newest bundle already has
//                                          this commit; verified; keeps the newest per day for 7
//                                          days and per ISO week for 4 weeks, prunes the rest
//   node scripts/architecture.mjs restore <bundle> [target]
//                                          checks the SHA-256 and the bundle, clones it to target
//                                          (default ../ks-suite-private-restored); never overwrites
//   node scripts/architecture.mjs drift    compare the "Recorded state" table with each app's
//                                          newest GitHub release, its ks-utility pin and its
//                                          architecture-relevant files since the recorded commit;
//                                          prints what needs a doc update (exit 2), never edits
//
// The main diagram is the ```mermaid block right after the line <!-- png: architecture.png -->.
// The PNG carries the SHA-256 of that block in a tEXt chunk, so "check" needs no second copy.
// render and check need `npm ci` in scripts/ (Mermaid CLI, pinned in scripts/package.json).
// drift reads app repositories through local clones in the workspace when present, else `gh api`.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";
import { loadRegistry, repoOf } from "./registry.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = resolve(process.env.KS_PRIVATE_DIR || join(ROOT, "..", "ks-suite-private"));
const DOC = join(DIR, "architecture.md");
const PNG = join(DIR, "architecture.png");
const MMDC = join(ROOT, "scripts/node_modules/.bin/mmdc");
const KEY = "ks-source-sha256";
// Files whose change in an app usually changes the architecture (stack, deps, platforms, release).
const WATCHED = [".gitmodules", "settings.gradle.kts", "gradle/libs.versions.toml", "package.json",
  "src-tauri/Cargo.toml", "shared/src-tauri/Cargo.toml", "shared/package.json", ".github/workflows/release.yml", "ks-suite.json",
  "ks-suite-check.json"];

const BACKUPS = process.env.KS_PRIVATE_BACKUPS || join(homedir(), "KS-Suite-backups/ks-private");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts }).trim();

function blocks(md) {
  const out = [];
  const re = /(<!-- png: architecture\.png -->\s*\n)?```mermaid\n([\s\S]*?)```/g;
  for (let m; (m = re.exec(md));) out.push({ main: Boolean(m[1]), src: m[2], line: md.slice(0, m.index).split("\n").length });
  return out;
}

function mmdc(src, out, extra = []) {
  const dir = mkdtempSync(join(tmpdir(), "ks-arch-"));
  try {
    const input = join(dir, "in.mmd");
    writeFileSync(input, src);
    run(MMDC, ["-q", "-i", input, "-o", out, "-b", "white", ...extra]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

function validate(list) {
  if (!existsSync(MMDC)) throw new Error("Mermaid CLI missing: run `npm ci` in scripts/.");
  const problems = [];
  const dir = mkdtempSync(join(tmpdir(), "ks-arch-svg-"));
  list.forEach((b, i) => {
    try { mmdc(b.src, join(dir, `${i}.svg`)); } catch (e) { problems.push(`Mermaid block at line ${b.line} does not render: ${String(e.stderr || e.message).split("\n").find(Boolean)}`); }
  });
  rmSync(dir, { recursive: true, force: true });
  return problems;
}

// PNG tEXt chunk: keyword, NUL, text. Inserted right before IEND.
function stamp(file, value) {
  const png = readFileSync(file);
  const data = Buffer.from(`${KEY}\0${value}`, "latin1");
  const type = Buffer.from("tEXt", "latin1");
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([type, data])) >>> 0);
  const iend = png.length - 12;
  writeFileSync(file, Buffer.concat([png.subarray(0, iend), len, type, data, crc, png.subarray(iend)]));
}

function stamped(file) {
  if (!existsSync(file)) return null;
  const png = readFileSync(file);
  for (let p = 8; p + 8 <= png.length;) {
    const n = png.readUInt32BE(p), type = png.toString("latin1", p + 4, p + 8);
    if (type === "tEXt") {
      const [k, v] = png.toString("latin1", p + 8, p + 8 + n).split("\0");
      if (k === KEY) return v;
    }
    p += 12 + n;
  }
  return null;
}

function mainBlock(list) {
  const mains = list.filter((b) => b.main);
  if (mains.length !== 1) throw new Error(`Expected exactly one Mermaid block after <!-- png: architecture.png -->, found ${mains.length}.`);
  return mains[0];
}

function render() {
  const list = blocks(readFileSync(DOC, "utf8"));
  const problems = validate(list);
  if (problems.length) { problems.forEach((p) => console.error(p)); process.exit(1); }
  const main = mainBlock(list), want = sha(main.src);
  if (stamped(PNG) === want) { console.log("architecture.png is already current; not rendered."); return; }
  mmdc(main.src, PNG, ["-s", "2"]);
  stamp(PNG, want);
  console.log(`Rendered ${PNG.slice(ROOT.length + 1)} from the block at line ${main.line}.`);
}

const pages = () => readdirSync(DIR, { recursive: true }).filter((f) => f.endsWith(".md") && !f.startsWith(".git"));

function check() {
  const md = readFileSync(DOC, "utf8");
  const list = blocks(md);
  const all = pages().flatMap((p) => blocks(readFileSync(join(DIR, p), "utf8")).map((b) => ({ ...b, line: `${b.line} of ${p}` })));
  const problems = validate(all);
  try {
    if (stamped(PNG) !== sha(mainBlock(list).src)) problems.push("architecture.png was not rendered from the current main diagram: run `node scripts/architecture.mjs render`.");
  } catch (e) { problems.push(e.message); }
  // Every registered app (suite-registry.json, by id: the folder names under apps/) plus ks-utility.
  const registry = (loadRegistry(ROOT).apps || []).map((a) => a.id);
  for (const app of [...registry, "ks-utility"]) {
    if (!existsSync(join(DIR, "apps", app, "README.md"))) problems.push(`Missing apps/${app}/README.md.`);
    if (!md.includes(`apps/${app}/README.md`)) problems.push(`architecture.md does not link apps/${app}/README.md.`);
  }
  for (const p of pages()) {
    for (const [, target] of readFileSync(join(DIR, p), "utf8").matchAll(/\]\((?!https?:|#)([^)#\s]+)(?:#[^)]*)?\)/g)) {
      if (!existsSync(resolve(DIR, dirname(p), target))) problems.push(`Broken relative link in ${p}: ${target}`);
    }
  }
  if (problems.length) { problems.forEach((p) => console.error(`::error::${p}`)); process.exit(1); }
  console.log(`architecture: ${all.length} Mermaid blocks valid, PNG current, ${registry.length} registered apps and ks-utility covered.`);
}

// "Recorded state" table rows: | `app` | latest release | ks-utility pin | recorded dev commit | ...
function recorded(md) {
  const sec = md.split(/^## Recorded state/m)[1]?.split(/^## /m)[0] ?? "";
  return [...sec.matchAll(/^\| `([\w-]+)` \| `?([^|`]*?)`? \| `?([^|`]*?)`? \| `?([0-9a-f]{7,40}|—)`? \|/gm)]
    .map(([, app, release, pin, commit]) => ({ app, release: release.trim(), pin: pin.trim(), commit }));
}

/** "owner/name" of an app (or ks-utility) from suite-registry.json; the id itself when the registry does not know it. */
function repoName(app) {
  const repo = repoOf(loadRegistry(ROOT), app);
  if (!repo) throw new Error(`${app} is not in suite-registry.json (no GitHub name to read).`);
  return repo;
}

function gh(path) { return JSON.parse(run("gh", ["api", path])); }

const semver = (t) => t.replace(/^v/, "").split(".").map(Number);
const bySemver = (a, b) => { const x = semver(a), y = semver(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; };

// ks-utility publishes tags, not GitHub releases; the apps publish releases.
function newestRelease(app) {
  if (app === "ks-utility") return gh(`repos/${repoName(app)}/tags?per_page=100`).map((t) => t.name).filter((t) => /^v\d+\.\d+\.\d+$/.test(t)).sort(bySemver)[0] ?? "none";
  const rels = gh(`repos/${repoName(app)}/releases?per_page=30`).filter((r) => !r.draft && !r.prerelease);
  rels.sort((a, b) => b.published_at.localeCompare(a.published_at));
  return rels[0]?.tag_name ?? "none";
}

/** The branch the state is read from (D53): `origin/dev` while a repository still has one, else `origin/main`. */
function devRef(local) {
  for (const ref of ["origin/dev", "origin/main"]) {
    try { run("git", ["-C", local, "rev-parse", "--verify", "--quiet", `${ref}^{commit}`]); return ref; } catch { /* try the next */ }
  }
  return "origin/main";
}

/** The same for a repository that is not cloned: `dev` when GitHub has that branch, else `main`. */
const remoteDevBranch = (app) => { try { gh(`repos/${repoName(app)}/branches/dev`); return "dev"; } catch { return "main"; } };

function pinOf(app) {
  const local = join(ROOT, app);
  const read = (f) => {
    if (existsSync(join(local, ".git"))) { try { return run("git", ["-C", local, "show", `${devRef(local)}:${f}`]); } catch { return null; } }
    try { return run("gh", ["api", `repos/${repoName(app)}/contents/${f}?ref=${remoteDevBranch(app)}`, "-H", "Accept: application/vnd.github.raw+json"]); } catch { return null; }
  };
  for (const f of ["shared/src-tauri/Cargo.toml", "src-tauri/Cargo.toml"]) {
    const tauri = read(f)?.match(/ks-utility[^\n]*(?:tag|rev)\s*=\s*"([^"]+)"/);
    if (tauri) return tauri[1];
  }
  if (existsSync(join(local, ".git"))) {
    try {
      const sub = run("git", ["-C", local, "ls-tree", devRef(local), "ks-utility"]).split(/\s+/)[2];
      return sub ? describeUtility(sub) : "none";
    } catch { return "unknown"; }
  }
  try { return describeUtility(gh(`repos/${repoName(app)}/contents/ks-utility?ref=${remoteDevBranch(app)}`).sha); } catch { return "unknown"; }
}

function describeUtility(commit) {
  const util = join(ROOT, "ks-utility");
  if (existsSync(join(util, ".git"))) {
    try { return run("git", ["-C", util, "describe", "--tags", "--exact-match", commit]); } catch { return commit.slice(0, 7); }
  }
  const tags = gh(`repos/${repoName("ks-utility")}/tags?per_page=100`);
  return tags.find((t) => t.commit.sha === commit)?.name ?? commit.slice(0, 7);
}

function changedSince(app, commit) {
  if (commit === "—") return [];
  const local = join(ROOT, app);
  if (existsSync(join(local, ".git"))) {
    try { return run("git", ["-C", local, "diff", "--name-only", `${commit}..${devRef(local)}`, "--", ...WATCHED]).split("\n").filter(Boolean); } catch { return ["(recorded commit not found)"]; }
  }
  try { return gh(`repos/${repoName(app)}/compare/${commit}...${remoteDevBranch(app)}`).files.map((f) => f.filename).filter((f) => WATCHED.includes(f)); } catch { return ["(compare failed)"]; }
}

function drift() {
  const rows = recorded(readFileSync(DOC, "utf8"));
  if (!rows.length) throw new Error("No rows found under '## Recorded state'.");
  let flagged = 0;
  for (const r of rows) {
    const notes = [];
    const rel = newestRelease(r.app);
    if (rel !== r.release) notes.push(`newest release ${rel}, recorded ${r.release}`);
    if (r.app !== "ks-utility") {
      const pin = pinOf(r.app);
      if (pin !== r.pin) notes.push(`ks-utility pin on the development branch ${pin}, recorded ${r.pin}`);
    }
    const files = changedSince(r.app, r.commit);
    if (files.length) notes.push(`changed since ${r.commit}: ${files.join(", ")}`);
    if (notes.length) { flagged++; console.log(`${r.app}: ${notes.join("; ")}`); }
  }
  if (flagged) { console.log(`${flagged} repositories need a look; update architecture.md if the architecture changed.`); process.exit(2); }
  console.log("No drift from the recorded state.");
}

const git = (...args) => run("git", ["-C", DIR, ...args]);
// A failing git command becomes one clear line (git's own message), not a stack of execFileSync noise.
const gitIn = (dir, ...args) => {
  try { return run("git", ["-C", dir, ...args]); } catch (e) {
    const why = String(e.stderr || e.message || "").split("\n").find((l) => l.trim()) || "no message";
    throw new Error(`git ${args.slice(0, 2).join(" ")} failed in ${dir}: ${why.trim()}`);
  }
};

// What `save` commits when no paths are given: the architecture page and its PNG only (AST-010).
export const DEFAULT_SAVE_PATHS = ["architecture.md", "architecture.png"];

/** `save "<message>" [-- <path>...]` -> { message, paths }. `argv` is what follows the command name. */
export function parseSaveArgs(argv) {
  const dash = argv.indexOf("--");
  const head = dash === -1 ? argv : argv.slice(0, dash);
  if (head.length > 1) throw new Error('Usage: architecture.mjs save "<message>" [-- <path>...]');
  const message = head[0] || "Architecture update";
  if (dash === -1) return { message, paths: [...DEFAULT_SAVE_PATHS] };
  const paths = argv.slice(dash + 1);
  if (!paths.length) throw new Error("save: `--` needs at least one path.");
  return { message, paths: normalizePaths(paths) };
}

/** Repository-relative paths only: no absolute path, no `..`, nothing in .git, no empty or pathspec magic. */
export function normalizePaths(paths) {
  return paths.map((p) => {
    const parts = p.split("/").filter((x) => x !== "" && x !== ".");
    if (!p || p.startsWith("/") || p.startsWith(":") || /[\\*?[\0]/.test(p) || !parts.length || parts.includes("..") || parts.includes(".git")) {
      throw new Error(`save: not a repository-relative path: ${JSON.stringify(p)}`);
    }
    return p.endsWith("/") ? `${parts.join("/")}/` : parts.join("/");
  });
}

const under = (paths, file) => paths.some((p) => (p.endsWith("/") ? file.startsWith(p) : file === p || file.startsWith(`${p}/`)));

/** Staged files outside `paths`. */
function foreignStaged(dir, paths) {
  return gitIn(dir, "diff", "--cached", "--name-only", "--no-renames", "-z").split("\0").filter((f) => f && !under(paths, f));
}

/**
 * Commits only `paths`. Refuses, leaving the index untouched, when anything outside them is staged.
 * Returns the new commit's full SHA, or null when the paths hold no change.
 */
export function commitApproved(dir, message, paths) {
  paths = normalizePaths(paths);
  const foreign = foreignStaged(dir, paths);
  if (foreign.length) throw new Error(`Refusing to commit: other staged changes belong to another session (${foreign.slice(0, 8).join(", ")}${foreign.length > 8 ? ", ..." : ""}). Nothing was changed.`);
  gitIn(dir, "add", "--", ...paths);
  if (!gitIn(dir, "diff", "--cached", "--name-only", "--", ...paths)) return null;
  gitIn(dir, "commit", "-q", "-m", message, "--only", "--", ...paths);
  return gitIn(dir, "rev-parse", "HEAD");
}

/** Counts of local commits not on `upstream` and the reverse, or null when `upstream` is unknown. */
function aheadBehind(dir, upstream) {
  try {
    const [behind, ahead] = gitIn(dir, "rev-list", "--left-right", "--count", `${upstream}...HEAD`).split(/\s+/).map(Number);
    return { ahead, behind };
  } catch { return null; }
}

/**
 * save: fetch and fast-forward, render + check, commit the approved paths, push only when safe, snapshot.
 * `steps` lets a test replace the parts that need Mermaid, GitHub or the home directory.
 */
export function saveFlow(dir, { message, paths }, steps = {}) {
  const log = steps.log || console.log;
  const { render: doRender = render, check: doCheck = check, transport = githubTransport(dir), snapshot: doSnapshot = snapshot } = steps;
  if (!existsSync(join(dir, ".git"))) throw new Error(`${dir} is not a git repository: run git init there first.`);
  paths = normalizePaths(paths);
  const foreign = foreignStaged(dir, paths);
  if (foreign.length) throw new Error(`Refusing to save: other staged changes belong to another session (${foreign.slice(0, 8).join(", ")}${foreign.length > 8 ? ", ..." : ""}). Nothing was changed.`);
  const branch = gitIn(dir, "rev-parse", "--abbrev-ref", "HEAD");
  const onMain = branch === "main";
  // With a remote configured, a save is a save to main: nothing is committed from another branch or a detached HEAD.
  if (transport && !onMain) throw new Error(`Refusing to save: HEAD is ${branch === "HEAD" ? "detached" : branch}, not main. Nothing was changed.`);
  if (transport) {
    transport.fetch();
    if (onMain) {
      const ab = aheadBehind(dir, "origin/main");
      if (ab && ab.behind && ab.ahead) throw new Error(`Refusing to save: local main and origin/main have diverged (${ab.ahead} ahead, ${ab.behind} behind). Reconcile it first; nothing was changed.`);
      if (ab && ab.behind) { gitIn(dir, "merge", "--ff-only", "-q", "origin/main"); log(`Fast-forwarded main by ${ab.behind} commit(s) from origin/main.`); }
    }
  }
  // The diagram render and the architecture checks matter only when the architecture files are being saved: a
  // save of other paths (apps/<repo>/, downloads/) never rewrites the PNG or trips on another session's draft.
  if (paths.some((p) => DEFAULT_SAVE_PATHS.includes(p))) { doRender(); doCheck(); }
  const commit = commitApproved(dir, message, paths);
  if (commit) log(`Committed ${paths.join(" ")} in the private repo: ${gitIn(dir, "log", "--oneline", "-1")}`);
  else log(`No changes in ${paths.join(" ")} to commit.`);
  const rest = gitIn(dir, "status", "--porcelain", "--untracked-files=all").split("\n").filter(Boolean);
  if (rest.length) log(`Left alone (not part of this save): ${rest.length} other uncommitted file(s), e.g. ${rest.slice(0, 5).map((l) => l.slice(3)).join(", ")}.`);
  if (!transport) log("No remote; not pushed.");
  else if (!commit) log("Nothing new to push from this run.");
  else {
    const ab = aheadBehind(dir, "origin/main");
    const head = gitIn(dir, "rev-parse", "HEAD");
    const exact = onMain && head === commit && ab && ab.ahead === 1 && ab.behind === 0 && gitIn(dir, "rev-parse", "HEAD^") === gitIn(dir, "rev-parse", "origin/main");
    if (exact) { transport.push(); log(transport.pushed || "Pushed."); }
    else log(`Not pushed: ${onMain ? "local main holds more than this run's commit" : `HEAD is ${branch}, not main`}. Review \`git -C ${dir} log origin/main..HEAD\`, then run: git -C ${dir} push origin main`);
  }
  doSnapshot();
}

function save() {
  saveFlow(DIR, parseSaveArgs(process.argv.slice(3)));
}

// The real remote: only a repository GitHub reports as PRIVATE, with the owner account's stored token for
// each command (the active gh account is not changed, and the token is never printed or saved).
function githubTransport(dir) {
  let url;
  try { url = gitIn(dir, "remote", "get-url", "origin"); } catch { return null; }
  const m = url.match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?$/);
  if (!m) throw new Error(`Refusing to use the remote: unexpected remote ${url}`);
  const [, owner, repo] = m;
  let env;
  const ready = () => {
    if (env) return env;
    env = { ...process.env, GH_TOKEN: run("gh", ["auth", "token", "-u", owner]) };
    const visibility = run("gh", ["repo", "view", `${owner}/${repo}`, "--json", "visibility", "-q", ".visibility"], { env });
    if (visibility !== "PRIVATE") { env = null; throw new Error(`Refusing to use the remote: ${owner}/${repo} is ${visibility}, not PRIVATE.`); }
    return env;
  };
  const helper = ["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential"];
  return {
    pushed: `Pushed to ${owner}/${repo} (PRIVATE).`,
    fetch() { run("git", ["-C", dir, ...helper, "fetch", "-q", "origin", "main"], { env: ready() }); },
    push() { run("git", ["-C", dir, ...helper, "push", "-q", "origin", "main"], { env: ready() }); },
  };
}

const fileSha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const stamp14 = (d) => d.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
const bundles = () => existsSync(BACKUPS) ? readdirSync(BACKUPS).filter((f) => /^ks-private-\d{8}-\d{6}\.bundle$/.test(f)).sort() : [];

function verify(bundle) {
  const sumFile = `${bundle}.sha256`;
  if (!existsSync(sumFile)) throw new Error(`Missing ${sumFile}.`);
  const want = readFileSync(sumFile, "utf8").split(/\s+/)[0];
  if (fileSha(bundle) !== want) throw new Error(`Checksum mismatch: ${bundle}`);
  run("git", ["-C", ROOT, "bundle", "verify", "-q", bundle]); // needs a repository as its working folder
}

function isoWeek(day) { // day: YYYYMMDD
  const d = new Date(Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8)));
  const n = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - n + 3);
  const y = d.getUTCFullYear(), first = new Date(Date.UTC(y, 0, 4));
  return `${y}-W${String(1 + Math.round(((d - first) / 864e5 - 3 + ((first.getUTCDay() + 6) % 7)) / 7)).padStart(2, "0")}`;
}

function prune() {
  const all = bundles().reverse(); // newest first
  const keep = new Set(), days = new Set(), weeks = new Set();
  for (const b of all) {
    const day = b.slice(11, 19), week = isoWeek(day);
    if (!days.has(day) && days.size < 7) { days.add(day); keep.add(b); }
    if (!weeks.has(week) && weeks.size < 4) { weeks.add(week); keep.add(b); }
  }
  for (const b of all) if (!keep.has(b)) { rmSync(join(BACKUPS, b)); rmSync(join(BACKUPS, `${b}.sha256`), { force: true }); console.log(`Pruned ${b}`); }
}

function snapshot() {
  if (!existsSync(join(DIR, ".git"))) throw new Error(`${DIR} is not a git repository.`);
  mkdirSync(BACKUPS, { recursive: true });
  const head = git("rev-parse", "HEAD");
  const last = bundles().at(-1);
  if (last && run("git", ["bundle", "list-heads", join(BACKUPS, last)]).includes(head)) {
    verify(join(BACKUPS, last));
    console.log(`Newest snapshot ${last} already holds ${head.slice(0, 7)} and verifies; none made.`);
  } else {
    const name = `ks-private-${stamp14(new Date())}.bundle`, file = join(BACKUPS, name);
    git("bundle", "create", "-q", file, "--all");
    writeFileSync(`${file}.sha256`, `${fileSha(file)}  ${name}\n`);
    verify(file);
    console.log(`Snapshot ${file} (${head.slice(0, 7)}), checksum and bundle verified.`);
  }
  prune();
}

function restore() {
  const bundle = process.argv[3] && resolve(process.argv[3]);
  if (!bundle || !existsSync(bundle)) throw new Error("Usage: architecture.mjs restore <bundle> [target]");
  const target = resolve(process.argv[4] || join(ROOT, "..", "ks-suite-private-restored"));
  if (existsSync(target)) throw new Error(`${target} exists; choose another target.`);
  verify(bundle);
  run("git", ["clone", "-q", bundle, target]);
  console.log(`Restored to ${target}. Check it, then move it to ${DIR} yourself.`);
}

export { blocks, recorded, isoWeek, stamp, stamped, sha, bySemver, snapshot, restore, check, render, drift, devRef };

// Runs only as a command, never when a test imports this file.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2];
  try {
    const fn = { render, check, drift, save, snapshot, restore }[cmd];
    if (!fn) { console.error("Usage: architecture.mjs render|check|drift|save|snapshot|restore"); process.exit(64); }
    fn();
  } catch (e) { console.error(e.message); process.exit(1); }
}
