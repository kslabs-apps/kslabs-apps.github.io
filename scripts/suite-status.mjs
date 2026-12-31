#!/usr/bin/env node
/**
 * Zero-dependency ecosystem health & handoff scanner for KS-Suite + child repos.
 * Used by both Antigravity (Neon) and Claude Code (Opus) at session resume.
 *
 * Usage:
 *   node scripts/suite-status.mjs [--json] [--devices] [--skip-check] [--fetch] [--strict] [--release]
 *
 * --strict exits 2 when a Kotlin or Tauri app's ks-utility pin is anything but ok or dev-pin (AST-012); the
 * pin is read in layers (committed submodule link vs checkout, or every manifest and lockfile), see below.
 * --release is the check before a PRODUCTION release: like --strict, but dev-pin fails too (the release workflow must be back at
 * @release on a release tag).
 *
 * Ahead/behind counts are only as fresh as the last `git fetch`. They are `null` when there is nothing to
 * compare with (no upstream, detached HEAD, failed comparison), and the "Remote" column says "verified" only
 * when this run fetched successfully (`--fetch`, opt-in: it needs the network); otherwise "unverified" with
 * the age of the last fetch. A zero is never shown as confirmed equality without a fetch (AST-011).
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// KS_SUITE_ROOT points the scan at another workspace root (used by the tests).
const ROOT = resolve(process.env.KS_SUITE_ROOT || resolve(import.meta.dirname, '..'));
const WORK_PARENT = resolve(ROOT, '..');
const PRIVATE_DIR = join(WORK_PARENT, 'ks-suite-private');
const UTIL_DIR = join(ROOT, 'ks-utility');

const FALLBACK_REPOS = [
  { name: '.', path: ROOT, kind: 'hub', state: 'active' },
  { name: 'ks-utility', path: UTIL_DIR, kind: 'utility', state: 'active' },
  { name: 'ks-jaiplayer', path: join(ROOT, 'ks-jaiplayer'), kind: 'kotlin', state: 'active' },
  { name: 'ks-streamflix', path: join(ROOT, 'ks-streamflix'), kind: 'kotlin', state: 'active' },
  { name: 'ks-download-manager', path: join(ROOT, 'ks-download-manager'), kind: 'tauri', state: 'active' },
  { name: 'ks-forge', path: join(ROOT, 'ks-forge'), kind: 'tauri', state: 'active' },
  { name: 'ks-zipextractor', path: join(ROOT, 'ks-zipextractor'), kind: 'kotlin', state: 'active' },
  { name: 'ks-beam', path: join(ROOT, 'ks-beam'), kind: 'kotlin', state: 'paused' },
  { name: 'ks-tv-launcher', path: join(ROOT, 'ks-tv-launcher'), kind: 'kotlin', state: 'paused' },
  { name: 'ks-vault', path: join(ROOT, 'ks-vault'), kind: 'kotlin', state: 'paused' },
  { name: 'ks-expense-manager', path: join(ROOT, 'ks-expense-manager'), kind: 'kotlin', state: 'paused' },
  { name: '../ks-suite-private', path: PRIVATE_DIR, kind: 'private', state: 'active' },
];

export function loadRepos(rootDir = ROOT) {
  const regFile = join(rootDir, 'suite-registry.json');
  if (!existsSync(regFile)) return FALLBACK_REPOS;
  try {
    const reg = JSON.parse(readFileSync(regFile, 'utf8'));
    const list = [{ name: '.', path: rootDir, kind: 'hub', state: 'active', repo: reg.hub?.repo || null }];
    if (reg.utility) {
      list.push({ name: reg.utility.id, path: join(rootDir, reg.utility.id), kind: 'utility', state: reg.utility.state || 'active', repo: reg.utility.repo || null });
    }
    for (const a of (reg.apps || [])) {
      const p = join(rootDir, a.id);
      // Planned apps appear once scaffolded on disk so existing checkout health isn't noisy beforehand.
      if (a.state === 'planned' && !existsSync(p)) continue;
      list.push({ name: a.id, path: p, kind: a.kind || 'kotlin', state: a.state || 'active', repo: a.repo || null });
    }
    list.push({ name: '../ks-suite-private', path: resolve(rootDir, '..', 'ks-suite-private'), kind: 'private', state: 'active', repo: reg.private?.repo || null });
    return list;
  } catch {
    return FALLBACK_REPOS;
  }
}

const REPOS = loadRepos(ROOT);

function run(cmd, cmdArgs, cwd = ROOT, timeout = 8000) {
  const res = spawnSync(cmd, cmdArgs, { cwd, encoding: 'utf8', timeout });
  return {
    ok: res.status === 0,
    status: res.status,
    stdout: (res.stdout || '').trim(),
    stderr: (res.stderr || '').trim(),
  };
}

function newestUtilityTag() {
  const res = run('git', ['tag', '-l', 'v[0-9]*.[0-9]*.[0-9]*', '--sort=-v:refname'], UTIL_DIR);
  if (!res.ok || !res.stdout) return null;
  const tag = res.stdout.split('\n')[0].trim();
  const sha = run('git', ['rev-list', '-n', '1', tag], UTIL_DIR).stdout || null;
  return { tag, sha };
}

// ---- ks-utility pin status, in layers (AST-012) ----
//
// A repository's pin is read from every place it is declared and every place it is resolved, and the layers
// must agree. Status values:
//   ok             every declaration and lock agrees and the pin is a ks-utility release tag
//   dev-pin        like ok, but the repository's release workflow calls ks-utility at @dev: an approved DEV
//                  exception that must go back to a tag and @release before a production release
//   CONFLICT       declarations or lockfiles disagree (Tauri apps: package.json, Cargo.toml, engine crates,
//                  package-lock.json, Cargo.lock)
//   DRIFT          (Kotlin apps) the checked-out submodule is not the commit the repository records
//   UNINITIALIZED  (Kotlin apps) the ks-utility submodule is not checked out; nothing is reported for it,
//                  never the parent repository's own HEAD
//   UNTAGGED       the pin is a commit that is no ks-utility release tag, and the workflow is not @dev
//   MISSING        no ks-utility pin is declared
//   unverified     the pin could not be compared with ks-utility's tags (no ks-utility clone, or the tag is not in it)

/** ks-utility's release tags and their commits, from the suite's own clone; null without a clone. */
export function utilityTags(utilDir = UTIL_DIR) {
  if (!existsSync(join(utilDir, '.git'))) return null;
  const res = run('git', ['for-each-ref', '--format=%(refname:short) %(objectname) %(*objectname)', 'refs/tags'], utilDir);
  if (!res.ok) return null;
  const byTag = new Map();
  const bySha = new Map();
  for (const line of res.stdout.split('\n')) {
    const [tag, obj, peeled] = line.trim().split(/\s+/);
    if (!/^v\d+\.\d+\.\d+$/.test(tag || '')) continue;
    const sha = peeled || obj;
    byTag.set(tag, sha);
    bySha.set(sha, [...(bySha.get(sha) || []), tag]);
  }
  return { byTag, bySha };
}

const SHA_LIKE = /^[0-9a-f]{7,40}$/;
const refKind = (ref) => (/^v\d+\.\d+\.\d+/.test(ref) ? 'tag' : SHA_LIKE.test(ref) ? 'rev' : 'branch');

/** ks-utility declarations in a manifest: package.json or Cargo.toml text. */
export function parseDeclarations(text, file) {
  const out = [];
  if (file.endsWith('package.json')) {
    for (const m of text.matchAll(/"ks-utility"\s*:\s*"[^"]*ks-utility(?:\.git)?#([^"\s]+)"/g)) out.push({ file, ref: m[1] });
  } else if (file.endsWith('Cargo.toml')) {
    let inTable = false;
    for (const line of text.split(/\r?\n/)) {
      if (/^\s*\[/.test(line)) inTable = /^\s*\[[\w.-]*dependencies\.ks-(?:core|utility)\]/.test(line);
      if (!inTable && !/^\s*ks-(?:core|utility)\s*=/.test(line)) continue;
      if (!inTable && !/git\s*=/.test(line)) continue;
      const m = /\b(?:tag|rev|branch)\s*=\s*"([^"]+)"/.exec(line);
      if (m) out.push({ file, ref: m[1] });
    }
  }
  return out;
}

/** ks-core/ks-utility resolutions in a lockfile: package-lock.json or Cargo.lock text. */
export function parseLocks(text, file) {
  const out = [];
  if (file.endsWith('package-lock.json')) {
    for (const m of text.matchAll(/"ks-(?:core|utility)"\s*:\s*"[^"]*ks-(?:core|utility)(?:\.git)?#([^"\s]+)"/g)) out.push({ file, ref: m[1], sha: null });
    for (const m of text.matchAll(/"resolved"\s*:\s*"[^"]*ks-(?:core|utility)(?:\.git)?#([0-9a-f]{40})"/g)) out.push({ file, ref: null, sha: m[1] });
  } else if (file.endsWith('Cargo.lock')) {
    for (const m of text.matchAll(/source\s*=\s*"git\+https:\/\/github\.com\/[\w.-]+\/ks-(?:core|utility)(?:\.git)?(?:\?(?:tag|rev|branch)=([^"#]+))?#([0-9a-f]{40})"/g)) out.push({ file, ref: m[1] || null, sha: m[2] });
  }
  return out;
}

const SKIP_DIRS = new Set(['node_modules', 'target', '.git', 'build', 'dist', 'ks-utility', '.gradle']);

/** Tauri app files named `names`, within a few folders of the repository root (shared/, shared/src-tauri/engine/, desktop/...). */
function findFiles(root, names, depth = 4, rel = '') {
  const out = [];
  let entries = [];
  try { entries = readdirSync(join(root, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.isFile() && names.includes(e.name)) out.push(rel ? `${rel}/${e.name}` : e.name);
    else if (e.isDirectory() && !SKIP_DIRS.has(e.name) && depth > 0) out.push(...findFiles(root, names, depth - 1, rel ? `${rel}/${e.name}` : e.name));
  }
  return out;
}

const shortSha = (sha) => (sha ? sha.slice(0, 7) : null);

/** The final status once the layers agree on one ref. */
function judge({ ref, sha, tagName, tags, workflowRef, notes }) {
  if (workflowRef === '@dev') {
    notes.push('the release workflow calls ks-utility at @dev');
    return 'dev-pin';
  }
  if (tagName) return 'ok';
  if (!tags) { notes.push('no ks-utility clone to compare with its tags'); return 'unverified'; }
  if (refKind(ref || '') === 'tag') { notes.push(`tag ${ref} is not in the ks-utility clone`); return 'unverified'; }
  notes.push(`${ref || shortSha(sha)} is not a ks-utility release tag`);
  return 'UNTAGGED';
}

/** Pin status of a Kotlin app: its committed submodule link against the checkout. */
export function kotlinPin(repoPath, { tags, workflowRef }) {
  const notes = [];
  const pin = { status: 'MISSING', ref: null, sha: null, tag: null, gitlink: null, checkout: null, declared: [], locked: [], notes };
  const tree = run('git', ['ls-tree', 'HEAD', 'ks-utility'], repoPath).stdout;
  const m = /^(\d+) (\w+) ([0-9a-f]{40})\t/.exec(tree);
  if (!m) { notes.push('no ks-utility entry in the committed tree'); return pin; }
  if (m[1] !== '160000') { notes.push('ks-utility is a folder in the tree, not a submodule'); return pin; }
  pin.gitlink = m[3];
  pin.sha = m[3];
  const sub = join(repoPath, 'ks-utility');
  // An uninitialised submodule is an empty folder inside the parent repository: git would answer with the
  // PARENT's HEAD. Only a folder with its own .git is read.
  if (!existsSync(join(sub, '.git'))) {
    notes.push('the ks-utility submodule is not checked out');
    return { ...pin, status: 'UNINITIALIZED', ref: shortSha(pin.gitlink) };
  }
  const top = run('git', ['rev-parse', '--show-toplevel'], sub).stdout;
  if (!top || realpathSync(top) !== realpathSync(sub)) {
    notes.push('the ks-utility folder is not its own repository');
    return { ...pin, status: 'UNINITIALIZED', ref: shortSha(pin.gitlink) };
  }
  pin.checkout = run('git', ['rev-parse', 'HEAD'], sub).stdout || null;
  const tagName = tags?.bySha.get(pin.gitlink)?.[0] || null;
  pin.tag = tagName;
  pin.ref = tagName || shortSha(pin.gitlink);
  if (pin.checkout !== pin.gitlink) {
    notes.push(`checkout is ${shortSha(pin.checkout)}, the repository records ${shortSha(pin.gitlink)}`);
    return { ...pin, status: 'DRIFT' };
  }
  return { ...pin, status: judge({ ref: pin.ref, sha: pin.gitlink, tagName, tags, workflowRef, notes }) };
}

/** Pin status of a Tauri app: every declaration and lockfile entry must name the same release. */
export function tauriPin(repoPath, { tags, workflowRef }) {
  const notes = [];
  const read = (f) => readFileSync(join(repoPath, f), 'utf8');
  const declared = findFiles(repoPath, ['package.json', 'Cargo.toml']).flatMap((f) => parseDeclarations(read(f), f));
  const locked = findFiles(repoPath, ['package-lock.json', 'Cargo.lock']).flatMap((f) => parseLocks(read(f), f));
  const pin = { status: 'MISSING', ref: null, sha: null, tag: null, gitlink: null, checkout: null, declared, locked, notes };
  if (!declared.length && !locked.length) { notes.push('no ks-utility declaration found'); return pin; }
  const refs = [...new Set(declared.map((d) => d.ref))];
  if (refs.length > 1) {
    notes.push(`declarations disagree: ${declared.map((d) => `${d.file} ${d.ref}`).join('; ')}`);
    return { ...pin, status: 'CONFLICT', ref: refs.join(' vs ') };
  }
  const ref = refs[0] || null;
  const lockRefs = [...new Set(locked.filter((l) => l.ref).map((l) => l.ref))];
  if (ref && lockRefs.some((r) => r !== ref)) {
    notes.push(`a lockfile names ${lockRefs.filter((r) => r !== ref).join(', ')}, the manifests name ${ref}`);
    return { ...pin, status: 'CONFLICT', ref };
  }
  const shas = [...new Set(locked.filter((l) => l.sha).map((l) => l.sha))];
  if (shas.length > 1) {
    notes.push(`lockfiles resolve different commits: ${locked.filter((l) => l.sha).map((l) => `${l.file} ${shortSha(l.sha)}`).join('; ')}`);
    return { ...pin, status: 'CONFLICT', ref };
  }
  const sha = shas[0] || null;
  let tagName = null;
  if (ref && refKind(ref) === 'tag') {
    tagName = tags?.byTag.has(ref) ? ref : null;
    const tagSha = tags?.byTag.get(ref);
    if (sha && tagSha && sha !== tagSha) {
      notes.push(`the lockfiles resolve ${shortSha(sha)}, tag ${ref} is ${shortSha(tagSha)}`);
      return { ...pin, status: 'CONFLICT', ref, sha };
    }
  } else if (ref) {
    if (sha && !sha.startsWith(ref) && refKind(ref) === 'rev') {
      notes.push(`the lockfiles resolve ${shortSha(sha)}, the manifests pin ${ref}`);
      return { ...pin, status: 'CONFLICT', ref, sha };
    }
    tagName = (sha ? tags?.bySha.get(sha)?.[0] : null) || null;
  }
  const out = { ...pin, ref: tagName || ref || shortSha(sha), sha, tag: tagName };
  return { ...out, status: judge({ ref: ref || sha, sha, tagName, tags, workflowRef, notes }) };
}

/** The pin report for one repository (kinds without a pin get null). */
export function inspectPin(repo, { tags, workflowRef }) {
  if (repo.kind === 'kotlin') return kotlinPin(repo.path, { tags, workflowRef });
  if (repo.kind === 'tauri') return tauriPin(repo.path, { tags, workflowRef });
  return null;
}

function detectWorkflowRef(repoPath) {
  const relPath = join(repoPath, '.github/workflows/release.yml');
  if (!existsSync(relPath)) return null;
  const text = readFileSync(relPath, 'utf8');
  if (/ks-utility\/\.github\/workflows\/[^@\s]+@dev/.test(text)) return '@dev';
  if (/ks-utility\/\.github\/workflows\/[^@\s]+@main/.test(text)) return '@main';
  if (/ks-utility\/\.github\/workflows\/[^@\s]+@release\b/.test(text)) return '@release';
  return 'other';
}

/** Seconds since the last fetch that updated this repository's remote refs, or null when unknown. */
function fetchAgeSec(repoPath, upstream) {
  const candidates = [];
  const fh = run('git', ['rev-parse', '--git-path', 'FETCH_HEAD'], repoPath).stdout;
  if (fh) candidates.push(resolve(repoPath, fh));
  if (upstream) {
    const ref = run('git', ['rev-parse', '--git-path', `refs/remotes/${upstream}`], repoPath).stdout;
    if (ref) candidates.push(resolve(repoPath, ref));
  }
  const times = candidates.filter((f) => existsSync(f)).map((f) => statSync(f).mtimeMs);
  return times.length ? Math.max(0, Math.round((Date.now() - Math.max(...times)) / 1000)) : null;
}

const ageText = (sec) => (sec === null ? 'fetch time unknown' : sec < 90 ? `fetched ${sec}s ago` : sec < 5400 ? `fetched ${Math.round(sec / 60)}m ago` : sec < 172800 ? `fetched ${Math.round(sec / 3600)}h ago` : `fetched ${Math.round(sec / 86400)}d ago`);

/**
 * How a checkout stands against its upstream.
 *   compare: 'verified'    this run fetched successfully; counts are current
 *            'unverified'  counts come from the local remote-tracking ref, as old as the last fetch
 *            'unknown'     nothing to compare with: ahead and behind are null
 *            'fetch-failed' --fetch was asked for and failed: counts, if any, are stale
 */
export function remoteStatus(repoPath, { fetch = false } = {}) {
  const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], repoPath).stdout;
  const out = { upstream: null, ahead: null, behind: null, compare: 'unknown', note: 'no upstream', fetchedAgeSec: null };
  if (!branch || branch === 'HEAD') return { ...out, note: 'detached HEAD' };
  const up = run('git', ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], repoPath);
  if (!up.ok || !up.stdout) return out;
  out.upstream = up.stdout;
  let fetched = false;
  if (fetch) {
    const remoteName = up.stdout.split('/')[0];
    fetched = run('git', ['fetch', '--quiet', remoteName], repoPath, 30000).ok;
  }
  out.fetchedAgeSec = fetched ? 0 : fetchAgeSec(repoPath, up.stdout);
  const ab = run('git', ['rev-list', '--left-right', '--count', '@{u}...HEAD'], repoPath);
  if (!ab.ok || !ab.stdout) return { ...out, compare: 'unknown', note: 'comparison failed' };
  const [behind, ahead] = ab.stdout.split(/\s+/).map(Number);
  out.ahead = ahead;
  out.behind = behind;
  if (fetched) return { ...out, compare: 'verified', note: 'verified' };
  if (fetch) return { ...out, compare: 'fetch-failed', note: `fetch failed, stale (${ageText(out.fetchedAgeSec)})` };
  return { ...out, compare: 'unverified', note: `unverified (${ageText(out.fetchedAgeSec)})` };
}

/** The Remote column: counts only with their freshness; never a bare 0/0. */
export function remoteCell(r) {
  const note = r.remoteNote ?? r.note, compare = r.remote ?? r.compare;
  if (r.ahead === null || r.behind === null) return `unknown (${note})`;
  const counts = `+${r.ahead}/-${r.behind}`;
  return compare === 'verified' ? `verified ${counts}` : `${counts} ${note}`;
}

/**
 * Whether a checkout's `origin` is the repository the registry names for it ("owner/name").
 * null when there is nothing to compare (no registry name, or no origin); a rename is only reported, never fixed.
 */
export function originMatches(origin, repo) {
  if (!repo || !origin) return null;
  const m = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(origin.trim());
  return m ? m[1].toLowerCase() === repo.toLowerCase() : false;
}

function inspectRepo(repo, newestTag, { skipCheck = false, fetch = false, tags = utilityTags() } = {}) {
  if (!existsSync(join(repo.path, '.git'))) {
    return { name: repo.name, kind: repo.kind, state: repo.state, present: false };
  }
  const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], repo.path).stdout || 'DETACHED';
  const headLine = run('git', ['log', '-1', '--format=%h %s'], repo.path).stdout || '';
  const headSha = run('git', ['rev-parse', 'HEAD'], repo.path).stdout || '';
  const porcelain = run('git', ['status', '--porcelain'], repo.path).stdout;
  const lines = porcelain ? porcelain.split('\n') : [];
  let modified = 0;
  let untracked = 0;
  for (const l of lines) {
    if (l.startsWith('??')) untracked++;
    else if (l.trim()) modified++;
  }
  const remote = remoteStatus(repo.path, { fetch });
  const origin = run('git', ['remote', 'get-url', 'origin'], repo.path).stdout || null;
  const originOk = originMatches(origin, repo.repo);

  const workflowRef = detectWorkflowRef(repo.path);
  const pin = inspectPin(repo, { tags, workflowRef });

  let suiteCheck = 'n/a';
  if (!skipCheck && (repo.kind === 'kotlin' || repo.kind === 'tauri' || repo.kind === 'utility')) {
    const tool = join(UTIL_DIR, 'typescript/tools/suite-check.mjs');
    const scArgs = [tool, '.'];
    if (newestTag?.tag && repo.kind !== 'utility') {
      scArgs.push('--newest', newestTag.tag);
      if (newestTag.sha) scArgs.push('--newest-commit', newestTag.sha);
    }
    const sc = run('node', scArgs, repo.path, 15000);
    suiteCheck = sc.ok ? 'OK' : `FAIL (${sc.stdout.split('\n').pop() || sc.stderr.split('\n')[0] || 'err'})`;
  }

  return {
    name: repo.name,
    kind: repo.kind,
    state: repo.state,
    present: true,
    branch,
    head: headLine,
    headSha: headSha.slice(0, 7),
    repo: repo.repo || null,
    origin,
    originOk,
    upstream: remote.upstream,
    ahead: remote.ahead,
    behind: remote.behind,
    remote: remote.compare,
    remoteNote: remote.note,
    fetchedAgeSec: remote.fetchedAgeSec,
    modified,
    untracked,
    utilityPin: pin ? pin.ref : null,
    pin,
    workflowRef,
    suiteCheck,
  };
}

function activeGhUser() {
  const res = run('gh', ['api', 'user', '--jq', '.login'], ROOT, 4000);
  if (res.ok && res.stdout) return res.stdout;
  const st = run('gh', ['auth', 'status'], ROOT, 4000);
  const m = (st.stdout + '\n' + st.stderr).match(/account\s+(\S+)\s+[^\n]*\n[^\n]*Active account:\s*true/);
  return m?.[1] || 'unknown';
}

function scanDevices() {
  const adbRes = run('adb', ['devices', '-l'], ROOT, 4000);
  const winRes = run('ssh', ['-o', 'ConnectTimeout=3', '-o', 'BatchMode=yes', process.env.KS_WIN_HOST || 'win-test', 'hostname'], ROOT, 5000);
  return {
    adb: adbRes.ok ? adbRes.stdout.split('\n').slice(1).filter(Boolean) : ['adb unavailable'],
    winTest: winRes.ok ? `online (${winRes.stdout})` : 'offline/unreachable',
  };
}

export function main(argv) {
  const args = new Set(argv);
  const asJson = args.has('--json');
  const checkDevices = args.has('--devices');
  const skipCheck = args.has('--skip-check');
  const fetch = args.has('--fetch');
  const release = args.has('--release');
  const strict = args.has('--strict') || release;
  const okStatuses = release ? ['ok'] : ['ok', 'dev-pin'];
  const utilTag = newestUtilityTag();
  const tags = utilityTags();
  const repos = REPOS.map((r) => inspectRepo(r, utilTag, { skipCheck, fetch, tags }));
  const pinProblems = repos.filter((r) => r.pin && !okStatuses.includes(r.pin.status)).map((r) => `${r.name}: ${r.pin.status}${r.pin.notes.length ? ` (${r.pin.notes.join('; ')})` : ''}`);
  const originProblems = repos.filter((r) => r.present && r.originOk === false).map((r) => `${r.name}: origin is ${r.origin}, suite-registry.json says ${r.repo}`);
  const rootDevBuilds = existsSync(join(ROOT, 'windows-dev-builds'))
    ? readdirSync(join(ROOT, 'windows-dev-builds'))
    : [];

  const report = {
    timestampIst: new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }) + ' IST',
    newestUtilityTag: utilTag?.tag || null,
    ghActiveUser: checkDevices ? activeGhUser() : undefined,
    devices: checkDevices ? scanDevices() : undefined,
    windowsDevBuildsCount: rootDevBuilds.length,
    repos,
    pinProblems,
    originProblems,
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`KS-Suite Status @ ${report.timestampIst} | ks-utility newest tag: ${report.newestUtilityTag || 'none'}`);
    if (checkDevices) {
      console.log(`gh active user: ${report.ghActiveUser} | win-test: ${report.devices.winTest}`);
      console.log(`adb devices: ${report.devices.adb.length ? report.devices.adb.join(' ; ') : 'none'}`);
    }
    console.log('');
    console.log('Repo                   State   Branch  Remote vs upstream                         Dirty/Untr  Pin         Pin status     WF        suite-check');
    console.log('---------------------  ------  ------  -----------------------------------------  ----------  ----------  -------------  --------  -----------');
    for (const r of repos) {
      if (!r.present) {
        console.log(`${r.name.padEnd(21)}  ${r.state.padEnd(6)}  (missing)`);
        continue;
      }
      const ab = remoteCell(r).padEnd(41);
      const du = `${r.modified}/${r.untracked}`.padEnd(10);
      const pin = (r.utilityPin || '-').padEnd(10);
      const pinStatus = (r.pin ? r.pin.status : '-').padEnd(13);
      const wf = (r.workflowRef || '-').padEnd(8);
      console.log(
        `${r.name.padEnd(21)}  ${r.state.padEnd(6)}  ${r.branch.slice(0, 6).padEnd(6)}  ${ab}  ${du}  ${pin}  ${pinStatus}  ${wf}  ${r.suiteCheck}`,
      );
    }
    if (rootDevBuilds.length) {
      console.log(`\nKS-Suite/windows-dev-builds/ entries (${rootDevBuilds.length}): ${rootDevBuilds.slice(0, 8).join(', ')}${rootDevBuilds.length > 8 ? ' ...' : ''}`);
    }
    if (originProblems.length) console.log(`\norigin differs from the registry:\n${originProblems.map((p) => `  ${p}`).join('\n')}`);
    if (pinProblems.length) console.log(`\nks-utility pin problems:\n${pinProblems.map((p) => `  ${p}`).join('\n')}`);
  }
  // --strict: a pin that is not ok (or an approved DEV pin) fails the run, for a check before a release
  if (strict && pinProblems.length) {
    console.error(`suite-status ${release ? '--release' : '--strict'}: ${pinProblems.length} repository pin(s) are not ${release ? 'ok (a dev-pin is not accepted for a release)' : 'ok'}`);
    return 2;
  }
  return 0;
}

export { inspectRepo, detectWorkflowRef, newestUtilityTag, REPOS, ROOT };

// Runs only as a command, never when a test imports this file.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
