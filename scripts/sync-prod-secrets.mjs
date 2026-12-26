// The work of scripts/sync-prod-secrets.sh (start that one; its header and --help say how).
//
// Rules this file keeps:
// - A secret value lives in a Buffer here and goes to `gh secret set` through stdin, nowhere else: not in an argument,
//   an environment variable, a file, the screen or an error. What `gh secret set` prints is never shown, only its HTTP status.
// - Without --apply nothing but reads (GET) is sent. --apply needs a terminal and a typed confirmation.
// - A repository in solo mode (its variable KS_RELEASE_MODE is "solo", Spec 12) has no reviewer on purpose, and gets none:
//   the owner's yes is the merge, and a reviewer would hold every release until a click.
// - The environment is limited to main and the release tags BEFORE a secret goes in: the patterns are read again right before
//   a repository's first secret, and unless they are exactly the policy that repository gets none.
//
// What goes where: ks-utility/shared/release-secrets.json (`kinds` holds a registry kind such as "kotlin", a kind with a
// platform such as "kotlin-android", or a suite id such as "ks-utility"), narrowed by LIMITS below.

import { spawnSync } from "node:child_process";
import { closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { entries, loadRegistry, loginOf } from "./registry.mjs";

const ENVIRONMENT = "production";
const MANIFEST = "ks-utility/shared/release-secrets.json";
const KINDS = ["kotlin", "tauri", "rust-native"]; // known also while the registry has no app of that kind
const POLICY = { branches: ["main"], tags: ["v*", "android-v*", "google-tv-v*", "mac-v*", "windows-v*", "chrome-v*"] };

// Narrower than the manifest's kinds: a secret goes only to an app that can use it.
const LIMITS = [
  { names: /^(KEYSTORE_|KEY_)/, platforms: ["android", "google-tv"] },
  { names: /^(KS_MAC_CERT_|APPLE_)/, platforms: ["macos"] },
  { names: /^KS_UPDATE_KEY$/, platforms: ["macos", "windows"], required: true }, // a desktop release without it fails
  { names: /^TMDB_API_KEY$/, apps: ["ks-streamflix"] },
];

// Set by CI systems and by AI coding tools: --apply is for a person at their own keyboard.
const AUTOMATION = ["CI", "GITHUB_ACTIONS", "CONTINUOUS_INTEGRATION", "BUILD_NUMBER", "GITLAB_CI", "BUILDKITE", "CIRCLECI", "JENKINS_URL", "TF_BUILD", "TEAMCITY_VERSION",
  "CLAUDECODE", "CODEX_SANDBOX", "CODEX_THREAD_ID", "GEMINI_CLI", "CURSOR_AGENT", "ANTIGRAVITY_AGENT", "AI_AGENT"];

const HELP = `usage: scripts/sync-prod-secrets.sh [options] [app ...]

Puts each repository's production secrets into its GitHub environment "${ENVIRONMENT}" and limits that environment
to the branch main and the release tags. Without --apply it only shows the plan.

  app ...         a suite id (ks-forge) or a repository (owner/name or name); none: every repository of the registry
  --from <dir>    one file per secret, named like the secret (KEY_ALIAS, or KEYSTORE_BASE64.b64). The folder and
                  its files must be yours alone (chmod 700 and 600) and outside every git work tree.
                  A required secret without a file is asked for, hidden. Without --from every secret is asked for.
  --apply         make the changes, after the plan and a typed confirmation
  --overwrite     also set secrets that exist already (with --from: only those that have a file)
  --prune         also remove branch and tag patterns that do not belong to the policy
  --help          this text

Exit code: 0 all in order, 1 something is missing, unexpected or failed, 2 wrong use.`;

/** A message for the person, without a stack trace. `code` is the exit code. */
class Stop extends Error {
  constructor(message, code = 1) { super(message); this.code = code; }
}

// ---- what goes where ------------------------------------------------------------------------------------------------

/** The words of a manifest entry's `kinds` that mean this repository. */
export function kindsOf(app) {
  const words = new Set([app.kind, app.id]);
  for (const p of app.platforms || []) words.add(`${app.kind}-${p === "google-tv" ? "android" : p}`); // a TV app is an APK too
  return words;
}

/** The parsed and checked manifest: { policy, secrets }. */
export function readManifest(root, reg) {
  const file = join(root, MANIFEST);
  if (!existsSync(file)) throw new Stop(`${MANIFEST} is missing: it says which repository needs which secret. Update ks-utility (git -C ks-utility pull), then run this again.`, 2);
  let m;
  try { m = JSON.parse(readFileSync(file, "utf8")); } catch { throw new Stop(`${MANIFEST} is not valid JSON.`, 2); }
  const bad = (why) => { throw new Stop(`${MANIFEST}: ${why}`, 2); };
  if (!Array.isArray(m.secrets) || !m.secrets.length) bad('no "secrets" list');
  const known = new Set([...KINDS, ...entries(reg).flatMap((a) => [...kindsOf(a)])]);
  const seen = new Set();
  for (const s of m.secrets) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(s?.name ?? "")) bad(`"${s?.name}" is not a secret name`);
    if (seen.has(s.name)) bad(`${s.name} is listed twice`);
    seen.add(s.name);
    if (!Array.isArray(s.kinds) || !s.kinds.length) bad(`${s.name} has no "kinds"`);
    for (const k of s.kinds) if (!known.has(k)) bad(`${s.name}: no app in suite-registry.json is of the kind "${k}"`);
    if (typeof s.required !== "boolean") bad(`${s.name}: "required" is not true or false`);
  }
  if (m.environment && m.environment.name !== ENVIRONMENT) bad(`the environment is "${m.environment.name}", not "${ENVIRONMENT}"`);
  const { branches, tags } = m.environment ?? POLICY;
  if (![branches, tags].every((l) => Array.isArray(l) && l.length && l.every((p) => typeof p === "string" && p))) bad('"environment" needs "branches" and "tags"');
  return { secrets: m.secrets, policy: [...branches.map((name) => ({ type: "branch", name })), ...tags.map((name) => ({ type: "tag", name }))] };
}

/** The manifest entries one repository needs, each with its own `required`. */
export function secretsFor(app, secrets) {
  const words = kindsOf(app);
  return secrets.filter((s) => s.kinds.some((k) => words.has(k))).flatMap((s) => {
    const limit = LIMITS.find((l) => l.names.test(s.name));
    if (limit?.apps && !limit.apps.includes(app.id)) return [];
    if (limit?.platforms && !limit.platforms.some((p) => app.platforms?.includes(p))) return [];
    return [{ ...s, required: s.required || Boolean(limit?.required) }];
  });
}

// ---- the folder of values -------------------------------------------------------------------------------------------

const withoutGit = (env) => Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith("GIT_")));

/** The real path of --from, or a Stop: it must be the person's own, closed to others and outside every git work tree. */
export function checkFolder(dir, env) {
  let real;
  try { real = realpathSync(dir); } catch { throw new Stop(`--from: ${dir} does not exist.`, 2); }
  const st = statSync(real);
  if (!st.isDirectory()) throw new Stop(`--from: ${dir} is not a folder.`, 2);
  if (st.uid !== process.getuid()) throw new Stop(`--from: ${dir} belongs to another user.`, 2);
  if (st.mode & 0o077) throw new Stop(`--from: others can open ${dir}. Run: chmod 700 "${dir}"`, 2);
  for (let d = real; ; d = dirname(d)) {
    if (existsSync(join(d, ".git"))) throw new Stop(`--from: ${dir} lies in the git work tree ${d}. Keep secrets outside every repository.`, 2);
    if (d === dirname(d)) break;
  }
  // safe.directory: a repository of another user would otherwise look like no repository.
  const g = spawnSync("git", ["-c", "safe.directory=*", "-C", real, "rev-parse", "--git-dir"], { env: withoutGit(env), stdio: "ignore" });
  if (g.error) throw new Stop("git could not be started.", 2);
  if (g.status === 0) throw new Stop(`--from: ${dir} lies in a git repository. Keep secrets outside every repository.`, 2);
  return real;
}

function checkFile(st, name) {
  if (!st.isFile()) throw new Stop(`--from: ${name} is not a plain file.`, 2);
  if (st.uid !== process.getuid()) throw new Stop(`--from: ${name} belongs to another user.`, 2);
  if (st.mode & 0o077) throw new Stop(`--from: others can read ${name}. Run: chmod 600 on it.`, 2);
}

/** The file name that holds this secret, or null. The file is not opened. */
export function fileFor(folder, name) {
  const found = [name, `${name}.b64`].filter((f) => lstatSync(join(folder, f), { throwIfNoEntry: false }));
  if (found.length > 1) throw new Stop(`--from: both ${found.join(" and ")} exist. Keep one.`, 2);
  if (found.length) checkFile(lstatSync(join(folder, found[0])), found[0]);
  return found[0] ?? null;
}

function readSecretFile(folder, file) {
  let fd;
  try { fd = openSync(join(folder, file), constants.O_RDONLY | constants.O_NOFOLLOW); } catch { throw new Stop(`--from: ${file} could not be opened.`, 2); }
  try {
    checkFile(fstatSync(fd), file);
    return readFileSync(fd);
  } finally { closeSync(fd); }
}

/** The value without its last line end, or null when it is empty. Never says anything about the value itself. */
export function cleanValue(name, raw) {
  let end = raw.length;
  while (end && (raw[end - 1] === 10 || raw[end - 1] === 13)) end--;
  if (!end) return null;
  const value = raw.subarray(0, end);
  if (/_BASE64$/.test(name) && !/^[A-Za-z0-9+/=\s]+$/.test(value.toString("latin1"))) {
    throw new Stop(`${name} is not base64 text. Make the file with: base64 -i <keystore> > ${name}.b64`, 2);
  }
  return value;
}

// ---- GitHub ---------------------------------------------------------------------------------------------------------

/** gh under the account rule of scripts/gh-ks.sh (registry.mjs loginOf), without switching the active account. */
function github(reg, env, secretNames, spawnSync) {
  const clean = { ...env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1", NO_COLOR: "1" };
  // Another host or token, gh's own debug output, an exported `set -x`, or a secret the person has in their shell.
  for (const k of ["GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN", "GH_HOST", "GH_REPO", "GH_DEBUG", "DEBUG", "GH_FORCE_TTY",
    "SHELLOPTS", "BASHOPTS", "BASH_ENV", "PS4", ...secretNames]) delete clean[k];
  const spawn = (args, input, token) => {
    const r = spawnSync("gh", args, {
      env: token ? { ...clean, GH_TOKEN: token } : clean, input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
    return { ok: r.status === 0 && !r.error, stdout: r.stdout ?? "", stderr: r.stderr ?? "", http: Number(/\bHTTP ([1-5]\d\d)\b/.exec(r.stderr ?? "")?.[1]) || null };
  };
  const tokens = new Map();
  const tokenFor = (login) => {
    if (!tokens.has(login)) {
      const r = spawn(["auth", "token", "--user", login]);
      const token = r.ok ? r.stdout.trim() : "";
      if (!token) throw new Stop(`gh has no login for the GitHub account ${login}. Run: gh auth login`, 2);
      tokens.set(login, token);
    }
    return tokens.get(login);
  };

  const api = (login, path, { method = "GET", body } = {}) => {
    const r = spawn(["api", "-X", method, path, ...(body ? ["--input", "-"] : [])], body ? JSON.stringify(body) : undefined, tokenFor(login));
    let data = null;
    if (r.ok && r.stdout.trim()) { try { data = JSON.parse(r.stdout); } catch { return { ok: false, http: null, data: null }; } }
    return { ok: r.ok, http: r.http, data };
  };
  const must = (r, what) => { if (!r.ok) throw new Stop(`${what} failed${r.http ? ` (HTTP ${r.http})` : ""}`); return r.data; };
  const list = (login, path, key, what, { none = [] } = {}) => {
    const all = [];
    for (let page = 1; ; page++) {
      const r = api(login, `${path}?per_page=100&page=${page}`);
      if (!r.ok && none.includes(r.http)) return all;
      const d = must(r, what);
      all.push(...(d?.[key] ?? []));
      if (!d?.[key]?.length || all.length >= (d.total_count ?? 0)) return all;
    }
  };

  const soloMode = (login, base) => {
    const v = api(login, `${base}/actions/variables/KS_RELEASE_MODE`);
    return v.http === 404 ? false : must(v, "reading the variable KS_RELEASE_MODE")?.value === "solo";
  };
  const readPolicy = (login, base) => {
    const e = api(login, `${base}/environments/${ENVIRONMENT}`);
    const env = e.http === 404 ? null : must(e, `reading the environment ${ENVIRONMENT}`);
    const custom = env?.deployment_branch_policy?.custom_branch_policies === true;
    const patterns = custom ? list(login, `${base}/environments/${ENVIRONMENT}/deployment-branch-policies`, "branch_policies", "reading the branch and tag patterns")
      .map((p) => ({ id: p.id, name: p.name, type: p.type ?? "branch" })) : [];
    return { env, custom, patterns };
  };

  return {
    user: (login) => {
      const u = must(api(login, "user"), `reading the account ${login}`);
      if (u.login?.toLowerCase() !== login.toLowerCase()) throw new Stop(`gh answers as ${u.login}, not as ${login}.`);
      return u;
    },
    /** The present state of one repository: names and policy only. null: the repository does not exist (or is hidden). */
    inspect: (repo) => {
      const login = loginOf(reg, repo);
      const base = `repos/${repo}`;
      const got = api(login, base);
      if (got.http === 404) return null;
      const r = must(got, "reading the repository");
      if (r.full_name?.toLowerCase() !== repo.toLowerCase()) throw new Stop(`GitHub answers as ${r.full_name}: suite-registry.json is out of date`);
      if (r.permissions?.admin !== true) throw new Stop(`the account ${login} has no admin rights on it`);
      const { env, custom, patterns } = readPolicy(login, base);
      const rule = (type) => env?.protection_rules?.find((x) => x.type === type);
      const names = (l) => l.map((x) => x.name);
      return {
        exists: Boolean(env), custom, patterns,
        reviewers: (rule("required_reviewers")?.reviewers ?? []).map((x) => ({ type: x.type, id: x.reviewer.id, name: x.reviewer.login ?? x.reviewer.slug ?? String(x.reviewer.id) })),
        preventSelfReview: rule("required_reviewers")?.prevent_self_review === true,
        // 404: the variable is not set. Any other failure stops: a guess could add or leave out the owner's click.
        solo: soloMode(login, base),
        waitTimer: rule("wait_timer")?.wait_timer ?? 0,
        secrets: env ? names(list(login, `${base}/environments/${ENVIRONMENT}/secrets`, "secrets", "reading the names of the environment's secrets")) : [],
        repoSecrets: names(list(login, `${base}/actions/secrets`, "secrets", "reading the names of the repository's secrets")),
        // 404 or 422: the repository belongs to a person, who has no organization secrets.
        orgSecrets: names(list(login, `${base}/actions/organization-secrets`, "secrets", "reading the names of the organization's secrets", { none: [404, 422] })),
      };
    },
    /** Stops unless the environment's patterns are, at this moment, exactly the policy. */
    requirePolicy: (repo, policy) => {
      const { custom, patterns } = readPolicy(loginOf(reg, repo), `repos/${repo}`);
      const extra = patterns.filter((p) => !policy.some((w) => samePattern(p, w)));
      const missing = policy.filter((w) => !patterns.some((p) => samePattern(p, w)));
      if (custom && !extra.length && !missing.length) return;
      throw new Stop(`no secret was set: read again, the environment ${ENVIRONMENT} is not limited to exactly the policy (${[
        ...(custom ? [] : ["not limited to chosen branches and tags"]), ...(extra.length ? [`unexpected: ${patternNames(extra)}`] : []), ...(missing.length ? [`missing: ${patternNames(missing)}`] : []),
      ].join("; ")})`);
    },
    putEnvironment: (repo, { reviewers, preventSelfReview, waitTimer }) => must(api(loginOf(reg, repo), `repos/${repo}/environments/${ENVIRONMENT}`, {
      method: "PUT",
      body: {
        wait_timer: waitTimer, prevent_self_review: preventSelfReview, reviewers: reviewers.map(({ type, id }) => ({ type, id })),
        deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
      },
    }), `limiting the environment ${ENVIRONMENT}`),
    addPattern: (repo, { type, name }) => must(api(loginOf(reg, repo), `repos/${repo}/environments/${ENVIRONMENT}/deployment-branch-policies`, { method: "POST", body: { name, type } }), `adding the ${type} pattern ${name}`),
    removePattern: (repo, { id, type, name }) => must(api(loginOf(reg, repo), `repos/${repo}/environments/${ENVIRONMENT}/deployment-branch-policies/${id}`, { method: "DELETE" }), `removing the ${type} pattern ${name}`),
    /** The value goes in through stdin. What gh prints is dropped: it must not reach the screen. */
    setSecret: (repo, name, value) => {
      const r = spawn(["secret", "set", name, "--env", ENVIRONMENT, "--repo", repo], value, tokenFor(loginOf(reg, repo)));
      if (!r.ok) throw new Stop(`setting ${name} failed${r.http ? ` (HTTP ${r.http})` : ""}`);
    },
  };
}

// ---- plan and result ------------------------------------------------------------------------------------------------

const samePattern = (a, b) => a.type === b.type && a.name === b.name;
const patternNames = (l) => l.map((p) => `${p.type} ${p.name}`).join(", ");
const pruneFirst = (patterns) => `--prune removes ${patternNames(patterns)} first`;
const misplaced = (state, productionNames) => [
  ...state.repoSecrets.filter((n) => productionNames.has(n)).map((name) => ({ name, level: "repository" })),
  ...state.orgSecrets.filter((n) => productionNames.has(n)).map((name) => ({ name, level: "organization" })),
];

export function makePlan({ app, state, wanted, policy, productionNames, sourceOf, hasFolder, overwrite, prune, account }) {
  const extra = state.patterns.filter((p) => !policy.some((w) => samePattern(p, w)));
  // A pattern outside the policy that stays would open the secrets to it: none is set.
  const staying = prune ? [] : extra;
  return {
    app, state, wanted, staying,
    reviewers: state.reviewers.length || state.solo ? state.reviewers : [{ type: "User", id: account.id, name: account.login }],
    putEnvironment: !state.exists || !state.custom || (!state.reviewers.length && !state.solo),
    add: policy.filter((w) => !state.patterns.some((p) => samePattern(p, w))),
    extra, remove: prune ? extra : [],
    secrets: wanted.map((s) => {
      const there = state.secrets.includes(s.name);
      const file = sourceOf(s.name);
      if (there && (!overwrite || (hasFolder && !file))) return { ...s, action: "keep" };
      if (!file && hasFolder && !s.required) return { ...s, action: "skip" };
      if (staying.length) return { ...s, action: "held" };
      if (file) return { ...s, action: "set", there, file };
      return { ...s, action: "ask", there };
    }),
    unexpectedSecrets: state.secrets.filter((n) => !wanted.some((s) => s.name === n)),
    misplaced: misplaced(state, productionNames),
  };
}

const table = (rows) => {
  const width = rows.reduce((w, r) => r.map((c, i) => Math.max(w[i] ?? 0, c.length)), []);
  return rows.map((r) => `  ${r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(width[i]))).join("  ")}`);
};
const title = (app) => `${app.name} (${app.id}, ${app.repo}${app.state && app.state !== "active" ? `, ${app.state}` : ""})`;
const byHand = (m) => `also a secret of the ${m.level}, where any branch can read it: remove it there by hand (GitHub, Settings, Secrets and variables, Actions)`;

function showPlan(p, out, verb) {
  const { state } = p;
  const names = (l) => l.map((r) => r.name).join(", ");
  const rows = [];
  rows.push(["environment", ENVIRONMENT, !state.exists ? `${verb} create` : state.custom ? "limited to chosen branches and tags" : `${verb} limit to chosen branches and tags`]);
  rows.push(["reviewer", names(p.reviewers) || "-", state.solo ? (state.reviewers.length ? "keep, but in solo mode each release now waits for a click" : "none: solo mode")
    : state.reviewers.length ? "keep" : `${verb} add: the environment has none`]);
  for (const w of p.add) rows.push([w.type, w.name, `${verb} allow`]);
  for (const x of p.extra) rows.push([x.type, x.name, p.remove.includes(x) ? `${verb} REMOVE: not in the policy` : "UNEXPECTED: not in the policy, removed only with --prune"]);
  if (state.exists && state.custom && !p.add.length && !p.extra.length) rows.push(["patterns", "main and the release tags", "right already"]);
  const when = (s) => (s.required ? "" : ` (optional${s.when ? `: ${s.when}` : ""})`);
  for (const s of p.secrets) {
    rows.push(["secret", s.name, {
      keep: "there already, left as it is",
      set: `${verb} ${s.there ? "set again" : "set"} from the file ${s.file}`,
      ask: `${verb} ${s.there ? "set again" : "set"} from a hidden prompt${when(s)}`,
      held: `NOT SET: ${pruneFirst(p.staying)}`,
      skip: `no file, left out${when(s)}`,
    }[s.action]]);
  }
  if (!p.secrets.length) rows.push(["secret", "-", "this repository needs none"]);
  for (const n of p.unexpectedSecrets) rows.push(["secret", n, "UNEXPECTED: this repository does not need it"]);
  for (const m of p.misplaced) rows.push(["PROBLEM", m.name, byHand(m)]);
  out(`\n${title(p.app)}`);
  table(rows).forEach(out);
}

/** The rows of the closing table for one repository, read back from GitHub, and whether all is in order. */
export function resultRows({ app, state, wanted, policy, productionNames, before, held = [], staying = [] }) {
  const rows = [];
  const add = (item, name, result, bad = false) => rows.push({ cells: [app.id, item, name, result], bad });
  if (!state.exists) add("environment", ENVIRONMENT, "MISSING", true);
  else if (!state.custom) add("environment", ENVIRONMENT, "MISSING: open to more than the chosen branches and tags", true);
  if (!state.reviewers.length) add("reviewer", "-", state.solo ? "none: solo mode" : "MISSING", !state.solo);
  for (const r of before?.reviewers ?? []) if (!state.reviewers.some((x) => x.type === r.type && x.id === r.id)) add("reviewer", r.name, "MISSING: was there before", true);
  for (const w of policy) { const there = state.patterns.some((p) => samePattern(p, w)); add(w.type, w.name, there ? "set" : "MISSING", !there); }
  for (const p of state.patterns.filter((x) => !policy.some((w) => samePattern(x, w)))) add(p.type, p.name, "UNEXPECTED", true);
  for (const s of wanted) {
    const there = state.secrets.includes(s.name);
    add("secret", s.name, there ? "set" : s.required ? "MISSING" : "missing (optional)", !there && s.required);
  }
  if (held.length) add("secrets", held.map((s) => s.name).join(", "), `NOT SET: ${pruneFirst(staying)}`, true);
  for (const n of state.secrets.filter((x) => !wanted.some((s) => s.name === x))) add("secret", n, "UNEXPECTED", true);
  for (const m of misplaced(state, productionNames)) add("secret", m.name, `PROBLEM: ${byHand(m)}`, true);
  return rows;
}

// ---- the run --------------------------------------------------------------------------------------------------------

function parse(argv) {
  const o = { apply: false, overwrite: false, prune: false, from: null, apps: [], help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") o.apply = true;
    else if (a === "--overwrite") o.overwrite = true;
    else if (a === "--prune") o.prune = true;
    else if (a === "--help" || a === "-h") o.help = true;
    else if (a === "--from") { o.from = argv[++i]; if (!o.from || o.from.startsWith("--")) throw new Stop("--from needs a folder.", 2); }
    // An unknown option is not repeated: someone may have typed a value there.
    else if (a.startsWith("-")) throw new Stop("Unknown option. See --help. Never give a secret as an argument.", 2);
    else o.apps.push(a);
  }
  return o;
}

function selectApps(reg, wanted) {
  const all = entries(reg);
  if (!wanted.length) return all;
  const picked = wanted.map((w) => all.find((a) => a.id === w || a.repo === w || a.repo?.split("/")[1] === w)
    ?? (() => { throw new Stop(`An app given on the command line is not in suite-registry.json. Known: ${all.map((a) => a.id).join(", ")}`, 2); })());
  return all.filter((a) => picked.includes(a));
}

/** io: { env, root, isTTY, out(line), ask(question), askHidden(question) -> Buffer, spawn (the tests' stand-in for spawnSync) }. Answers the exit code. */
export async function run(argv, io) {
  const { env, root, out } = io;
  const values = new Map();
  try {
    const opts = parse(argv);
    if (opts.help) { out(HELP); return 0; }
    if (opts.apply) {
      const auto = AUTOMATION.filter((k) => env[k]);
      if (auto.length) throw new Stop(`--apply is refused in an automated session (${auto.join(", ")} is set). The owner runs it by hand in their own Terminal.`, 2);
      if (!io.isTTY) throw new Stop("--apply is refused: the input is no terminal. The owner runs it by hand in their own Terminal.", 2);
    }
    const reg = loadRegistry(root);
    const manifest = readManifest(root, reg);
    const production = manifest.secrets.filter((s) => s.environment === ENVIRONMENT);
    const productionNames = new Set(production.map((s) => s.name));
    const elsewhere = manifest.secrets.filter((s) => s.environment !== ENVIRONMENT);
    const apps = selectApps(reg, opts.apps);
    const folder = opts.from ? checkFolder(resolve(opts.from), env) : null;
    const files = new Map();
    const sourceOf = (name) => {
      if (!folder) return null;
      if (!files.has(name)) files.set(name, fileFor(folder, name));
      return files.get(name);
    };

    const gh = github(reg, env, manifest.secrets.map((s) => s.name), io.spawn ?? spawnSync);
    const accounts = new Map();
    const accountOf = (repo) => {
      const login = loginOf(reg, repo);
      if (!accounts.has(login)) { accounts.set(login, gh.user(login)); out(`GitHub account: ${login}`); }
      return accounts.get(login);
    };

    out(opts.apply ? "PLAN. Nothing is changed before you confirm." : "DRY RUN. Nothing is changed.");
    const plans = [];
    const errors = [];
    for (const app of apps) {
      if (!app.repo) { out(`\nSkipped: ${app.name} (${app.id}, ${app.state}) has no repository yet.`); continue; }
      const account = accountOf(app.repo);
      try {
        const state = gh.inspect(app.repo);
        if (!state) {
          if (app.state === "planned") { out(`\nSkipped: ${title(app)} has no repository yet.`); continue; }
          throw new Stop("the repository was not found");
        }
        const plan = makePlan({
          app, state, account, sourceOf, productionNames, wanted: secretsFor(app, production), policy: manifest.policy,
          hasFolder: Boolean(folder), overwrite: opts.overwrite, prune: opts.prune,
        });
        plans.push(plan);
        showPlan(plan, out, opts.apply ? "will" : "would");
        const byRepo = secretsFor(app, elsewhere).filter((s) => !state.repoSecrets.includes(s.name) && !state.orgSecrets.includes(s.name));
        if (byRepo.length) out(`  Not in the repository's own secrets, and not set by this script: ${byRepo.map((s) => s.name + (s.required ? "" : " (optional)")).join(", ")}`);
      } catch (e) {
        if (!(e instanceof Stop) || e.code === 2) throw e;
        errors.push(app.id);
        out(`\n${title(app)}\n  ERROR: ${e.message}`);
      }
    }
    if (!opts.apply) {
      out(errors.length ? `\nCould not be read: ${errors.join(", ")}.` : "\nNothing was changed. Add --apply to do this.");
      return errors.length ? 1 : 0;
    }
    if (errors.length) throw new Stop(`Nothing was changed: ${errors.join(", ")} could not be read. Solve that, or name the other apps on the command line.`);
    if (!plans.length) { out("\nNothing to do."); return 0; }

    // Only when there is something to write: a second run ends with the table alone.
    const work = plans.filter((p) => p.putEnvironment || p.add.length || p.remove.length || p.secrets.some((s) => s.action === "set" || s.action === "ask"));
    const failed = [];
    if (work.length) {
      const phrase = `apply ${work.length}`;
      const answer = await io.ask(`\nThis changes ${work.length} ${work.length === 1 ? "repository" : "repositories"} on GitHub. Type "${phrase}" to go on: `);
      if (answer.trim() !== phrase) throw new Stop("Not confirmed. Nothing was changed.");

      // Every value is read and checked before the first change.
      const needed = new Map();
      for (const s of work.flatMap((p) => p.secrets)) {
        if (s.action !== "set" && s.action !== "ask") continue;
        const n = needed.get(s.name);
        needed.set(s.name, { ...s, required: s.required || Boolean(n?.required) });
      }
      for (const s of needed.values()) {
        const raw = s.file ? readSecretFile(folder, s.file)
          : await io.askHidden(`${s.name}: ${s.description ?? ""} ${s.required ? "" : "(optional, Enter leaves it out) "}Hidden: `);
        const value = cleanValue(s.name, raw);
        if (!value && (s.required || s.file)) throw new Stop(`${s.name} is empty. Nothing was changed.`);
        if (value) values.set(s.name, value);
      }

      for (const p of work) {
        out(`\n${title(p.app)}`);
        try {
          if (p.putEnvironment) { gh.putEnvironment(p.app.repo, { ...p.state, reviewers: p.reviewers }); out(`  environment ${ENVIRONMENT}: limited`); }
          for (const w of p.add) { gh.addPattern(p.app.repo, w); out(`  ${w.type} ${w.name}: allowed`); }
          for (const x of p.remove) { gh.removePattern(p.app.repo, x); out(`  ${x.type} ${x.name}: removed`); }
          const toSet = p.secrets.filter((s) => (s.action === "set" || s.action === "ask") && values.has(s.name));
          if (toSet.length) gh.requirePolicy(p.app.repo, manifest.policy);
          for (const s of toSet) {
            gh.setSecret(p.app.repo, s.name, values.get(s.name));
            out(`  secret ${s.name}: set`);
          }
        } catch (e) {
          if (!(e instanceof Stop)) throw e;
          failed.push(p.app.id);
          out(`  FAILED: ${e.message}. The rest of this repository was left as it is.`);
        }
      }
    } else out(plans.some((p) => p.secrets.some((s) => s.action === "held")) ? "\nNothing was changed: see NOT SET in the plan." : "\nEverything is in place already: nothing to change.");

    // Read back: the table shows what GitHub holds now, not what was sent.
    const rows = [];
    for (const p of plans) {
      try {
        const state = gh.inspect(p.app.repo) ?? (() => { throw new Stop("the repository was not found"); })();
        rows.push(...resultRows({ app: p.app, state, wanted: p.wanted, policy: manifest.policy, productionNames, before: p.state, staying: p.staying, held: p.secrets.filter((s) => s.action === "held") }));
      } catch (e) {
        if (!(e instanceof Stop)) throw e;
        rows.push({ cells: [p.app.id, "-", "-", `COULD NOT BE READ BACK: ${e.message}`], bad: true });
      }
    }
    out("\nOn GitHub now:");
    table([["app", "item", "name", "result"], ...rows.map((r) => r.cells)]).forEach(out);
    const bad = rows.filter((r) => r.bad).length;
    out(bad || failed.length ? `\nNot finished: ${bad} line(s) in capitals above${failed.length ? `, failed: ${failed.join(", ")}` : ""}. The script can be run again.` : "\nAll in order.");
    return bad || failed.length ? 1 : 0;
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    out(`sync-prod-secrets: ${e.message}`);
    return e.code;
  } finally {
    for (const v of values.values()) v.fill(0);
  }
}

// ---- the terminal ---------------------------------------------------------------------------------------------------

function ask(question) {
  return new Promise((done, fail) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    let answered = false;
    rl.on("close", () => { if (!answered) fail(new Stop("Stopped. Nothing was changed.")); });
    rl.on("SIGINT", () => rl.close());
    rl.question(question, (a) => { answered = true; rl.close(); done(a); });
  });
}

/** Reads one value with the echo off. A pasted key has several lines: Enter ends the value only when nothing follows it at once. */
export function askHidden(question, { stdin = process.stdin, stdout = process.stdout, quietMs = 200 } = {}) {
  return new Promise((done, fail) => {
    stdin.setRawMode(true); // before the question: what is typed early is hidden too
    stdout.write(question);
    const bytes = [];
    let timer = null;
    const finish = (error) => {
      clearTimeout(timer);
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      const value = Buffer.from(bytes);
      bytes.fill(0);
      if (error) { value.fill(0); fail(error); } else done(value);
    };
    const onData = (chunk) => {
      clearTimeout(timer);
      for (const b of chunk) {
        if (b === 3 || b === 4) { finish(new Stop("Stopped. Nothing was changed.")); return; } // Ctrl-C, Ctrl-D
        if (b === 127 || b === 8) { while (bytes.length && (bytes.pop() & 0xc0) === 0x80); } // one character, also of several bytes
        else bytes.push(b === 13 ? 10 : b);
      }
      if (bytes.at(-1) === 10) timer = setTimeout(finish, quietMs);
    };
    stdin.on("data", onData);
    stdin.resume();
  });
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(process.env.KS_SUITE_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), ".."));
  process.exitCode = await run(process.argv.slice(2), {
    env: process.env, root, isTTY: process.stdin.isTTY === true, out: (line) => console.log(line), ask, askHidden: (q) => askHidden(q),
  });
}
