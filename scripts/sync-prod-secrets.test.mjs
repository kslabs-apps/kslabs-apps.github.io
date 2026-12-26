// node --test scripts/sync-prod-secrets.test.mjs
// scripts/sync-prod-secrets.sh against a fake `gh` on PATH and made-up values, in throwaway folders under os.tmpdir().
// The fake records every call (arguments and the whole environment) and, when told to fail, prints the value it was given:
// nothing of that may reach the output. No network, no real key, no real workspace root.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path, { delimiter, dirname, join, resolve, sep } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { entries, loadRegistry } from "./registry.mjs";
import { cleanValue, readManifest, run, secretsFor } from "./sync-prod-secrets.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "sync-prod-secrets.sh");
const TMP = mkdtempSync(join(tmpdir(), "ks-prod-secrets-"));
after(() => { if (TMP.startsWith(tmpdir() + sep)) rmSync(TMP, { recursive: true, force: true }); });
let counter = 0;

const REG = {
  github: { login: "owner1", org: "my-org" },
  utility: { id: "ks-utility", name: "ks-utility", repo: "my-org/ks-utility", kind: "utility", state: "active", platforms: ["android", "macos"] },
  apps: [
    { id: "ks-phone", name: "Phone", repo: "my-org/phone", kind: "kotlin", state: "active", platforms: ["android"] },
    { id: "ks-tv", name: "TV", repo: "my-org/tv", kind: "kotlin", state: "paused", platforms: ["google-tv"] },
    { id: "ks-zip", name: "Zip", repo: "my-org/zip", kind: "kotlin", state: "active", platforms: ["macos", "windows"] },
    { id: "ks-win", name: "Win", repo: "my-org/win", kind: "tauri", state: "active", platforms: ["windows"] },
    { id: "ks-streamflix", name: "Hub", repo: "my-org/hub", kind: "kotlin", state: "active", platforms: ["macos", "android"] },
    { id: "ks-later", name: "Later", repo: "my-org/later", kind: "rust-native", state: "planned", platforms: ["macos"] },
  ],
};
const s = (name, kinds, required, environment = "production") => ({ name, kinds, required, environment, description: `the ${name}` });
const MANIFEST = {
  secrets: [
    s("KEYSTORE_BASE64", ["kotlin"], true), s("KEYSTORE_PASSWORD", ["kotlin"], true), s("KEY_ALIAS", ["kotlin"], true), s("KEY_PASSWORD", ["kotlin"], true),
    s("KS_UPDATE_KEY", ["kotlin", "tauri"], false), s("KS_MAC_CERT_PASSWORD", ["tauri"], false), s("TMDB_API_KEY", ["kotlin"], false),
    s("KS_APPS_DISPATCH_TOKEN", ["ks-utility"], false), s("DEV_KEYSTORE_BASE64", ["kotlin"], true, ""),
  ],
};
// Made up, and easy to find in any output. The update key has several lines, like a PEM file.
const VALUES = {
  KEYSTORE_BASE64: "bWFkZS11cC1rZXlzdG9yZS12YWx1ZQ==", KEYSTORE_PASSWORD: "madeup-store-pw $(x) 'q'", KEY_ALIAS: "madeup-alias", KEY_PASSWORD: "madeup-key-pw",
  KS_UPDATE_KEY: "madeup-pem-first\nmadeup-pem-second\nmadeup-pem-last", TMDB_API_KEY: "madeup-tmdb", KS_APPS_DISPATCH_TOKEN: "madeup-dispatch", KS_MAC_CERT_PASSWORD: "madeup-mac-pw",
};
const SECRET_PARTS = Object.values(VALUES).flatMap((v) => v.split("\n"));
const TAGS = ["v*", "android-v*", "google-tv-v*", "mac-v*", "windows-v*", "chrome-v*"];
const OWNER = { type: "User", reviewer: { id: 7, login: "owner1" } };
const FULL_POLICY = () => [{ id: 1, name: "main", type: "branch" }, ...TAGS.map((name, i) => ({ id: i + 2, name, type: "tag" }))];
const readyEnv = (secrets = []) => ({ custom: true, reviewers: [OWNER], wait: 0, patterns: FULL_POLICY(), secrets });

/** The fake gh, one call: { status, stdout, stderr }. Used in this process (fast) and, as text, by the executable `gh` of the end-to-end tests. */
function fakeGh({ fs, path, args, env: procEnv, input }) {
  const dir = procEnv.FAKE_GH_DIR, file = path.join(dir, "state.json"), st = JSON.parse(fs.readFileSync(file, "utf8"));
  const save = () => fs.writeFileSync(file, JSON.stringify(st));
  const log = (o) => fs.appendFileSync(path.join(dir, "calls.jsonl"), JSON.stringify({ args, env: procEnv, ...o }) + "\n");
  const json = (o) => ({ status: 0, stdout: JSON.stringify(o), stderr: "" });
  const http = (n) => ({ status: 1, stdout: "", stderr: "gh: refused (HTTP " + n + ")" });
  if (args[0] === "auth") { log({}); return { status: 0, stdout: "tok-" + args[3] + "\n", stderr: "" }; }
  if (args[0] === "secret") {
    const value = input(), repo = args[args.indexOf("--repo") + 1], env = st.repos[repo].env;
    log({});
    if (st.failSecrets) return { status: 1, stdout: "value: " + value, stderr: "cannot store " + value + " (HTTP 403)" };
    fs.appendFileSync(path.join(dir, "received.jsonl"), JSON.stringify({ repo, name: args[2], value, policyFirst: env.patterns.length }) + "\n");
    if (!env.secrets.includes(args[2])) env.secrets.push(args[2]);
    save();
    return { status: 0, stdout: "", stderr: "" };
  }
  const method = args[args.indexOf("-X") + 1], url = args[3];
  const body = args.includes("--input") ? JSON.parse(input()) : null;
  log({ method, url, body });
  if (url === "user") return json({ login: "owner1", id: 7 });
  const [, slug, rest = ""] = /^repos\/([^/]+\/[^/?]+)\/?([^?]*)/.exec(url);
  const page = Number(/[?&]page=(\d+)/.exec(url)?.[1] || 1), r = st.repos[slug];
  const listed = (key, all) => json({ total_count: all.length, [key]: all.slice((page - 1) * 6, page * 6) }); // six a page: the policy needs two
  const names = (l) => l.map((name) => ({ name }));
  if (!r) return http(404);
  if (rest === "") return json({ full_name: slug, permissions: { admin: r.admin !== false } });
  if (rest === "actions/variables/KS_RELEASE_MODE") return r.failMode ? http(500) : r.mode ? json({ name: "KS_RELEASE_MODE", value: r.mode }) : http(404);
  if (rest === "actions/secrets") return listed("secrets", names(r.repoSecrets || []));
  if (rest === "actions/organization-secrets") return listed("secrets", names(r.orgSecrets || []));
  const env = "environments/production";
  if (rest === env && method === "PUT") {
    if (st.failPolicy) return http(422);
    r.env = { patterns: [], secrets: [], ...r.env, custom: body.deployment_branch_policy.custom_branch_policies, wait: body.wait_timer,
      reviewers: body.reviewers.map((x) => ({ type: x.type, reviewer: { id: x.id, login: "u" + x.id } })) };
    save();
    return json({});
  }
  if (!r.env) return http(404);
  if (rest === env) return json({ deployment_branch_policy: r.env.custom ? { protected_branches: false, custom_branch_policies: true } : null,
    protection_rules: [...(r.env.reviewers.length ? [{ type: "required_reviewers", prevent_self_review: !!r.env.noSelf, reviewers: r.env.reviewers }] : []), ...(r.env.wait ? [{ type: "wait_timer", wait_timer: r.env.wait }] : [])] });
  if (rest === env + "/secrets") return listed("secrets", names(r.env.secrets));
  if (rest === env + "/deployment-branch-policies" && method === "GET") return listed("branch_policies", r.env.patterns);
  if (rest === env + "/deployment-branch-policies" && method === "POST") {
    if (body.name !== r.losesPattern) r.env.patterns.push({ id: 100 + r.env.patterns.length, ...body }); // accepted, but not kept
    if (r.gainsPattern) { r.env.patterns.push({ id: 900, name: r.gainsPattern, type: "branch" }); delete r.gainsPattern; } // someone else adds one meanwhile
    save();
    return json({});
  }
  if (method === "DELETE") { const id = Number(rest.split("/").pop()); r.env.patterns = r.env.patterns.filter((p) => p.id !== id); save(); return { status: 0, stdout: "", stderr: "" }; }
  return http(500);
}
const FAKE_GH = `#!${process.execPath}
const fs = require("node:fs"), path = require("node:path");
${fakeGh}
const r = fakeGh({ fs, path, args: process.argv.slice(2), env: process.env, input: () => fs.readFileSync(0, "utf8") });
fs.writeSync(1, r.stdout); fs.writeSync(2, r.stderr); process.exitCode = r.status;
`;
/** Stands in for spawnSync("gh", ...): sees exactly the arguments, environment and stdin the real process would. */
const spawnFake = (cmd, args, { env, input }) => {
  assert.equal(cmd, "gh");
  return fakeGh({ fs, path, args, env, input: () => Buffer.from(input).toString("utf8") });
};
const BIN = join(TMP, "bin");
mkdirSync(BIN);
writeFileSync(join(BIN, "gh"), FAKE_GH, { mode: 0o755 });

/** A workspace root with a registry and a manifest, a fake gh, and a folder of values. */
function setup({ repos, values = VALUES, manifest = MANIFEST, ...state } = {}) {
  const dir = join(TMP, `t${++counter}`);
  const root = join(dir, "root");
  const from = join(dir, "values");
  mkdirSync(join(root, "ks-utility/shared"), { recursive: true });
  mkdirSync(from, { mode: 0o700 });
  writeFileSync(join(root, "suite-registry.json"), JSON.stringify(REG));
  if (manifest) writeFileSync(join(root, "ks-utility/shared/release-secrets.json"), JSON.stringify(manifest));
  const all = Object.fromEntries(entries(REG).filter((a) => a.state !== "planned").map((a) => [a.repo, {}]));
  writeFileSync(join(dir, "state.json"), JSON.stringify({ repos: { ...all, ...repos }, ...state }));
  for (const [n, v] of Object.entries(values)) writeFileSync(join(from, n === "KEYSTORE_BASE64" ? `${n}.b64` : n), `${v}\n`, { mode: 0o600 });
  const env = { PATH: `${BIN}${delimiter}${process.env.PATH}`, HOME: dir, FAKE_GH_DIR: dir, KS_SUITE_ROOT: root };
  const lines = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
  const ctx = {
    dir, root, from, env,
    calls: () => lines("calls.jsonl"),
    received: () => lines("received.jsonl"),
    state: () => JSON.parse(readFileSync(join(dir, "state.json"), "utf8")),
    writes: () => ctx.calls().filter((c) => c.args[0] === "secret" || (c.method && c.method !== "GET")),
    clear: () => { for (const f of ["calls.jsonl", "received.jsonl"]) rmSync(join(dir, f), { force: true }); },
    /** In this process, with a stand-in for the person at the terminal. */
    async go(argv, { answer, hidden = {}, isTTY = true, env: more = {} } = {}) {
      const out = [];
      const asked = [];
      const code = await run(argv, {
        env: { ...env, ...more }, root, isTTY, spawn: spawnFake, out: (l) => out.push(l),
        ask: async (q) => { out.push(q); return answer ?? /Type "([^"]+)"/.exec(q)[1]; },
        askHidden: async (q) => { out.push(q); const n = q.split(":")[0]; asked.push(n); return Buffer.from(hidden[n] ?? ""); },
      });
      return { code, out: out.join("\n"), asked };
    },
  };
  return ctx;
}
const noValueIn = (text, what) => { for (const v of SECRET_PARTS) assert.ok(!text.includes(v), `a secret value is in ${what}`); };
const noLeak = (c, out) => { noValueIn(out, "the output"); noValueIn(JSON.stringify(c.calls()), "an argument, a request or the environment of gh"); };

// ---- dry run ----------------------------------------------------------------------------------------------------------

test("dry run: only reads, names the sources, shows no value", async () => {
  const c = setup();
  const r = await c.go(["--from", c.from], { isTTY: false });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /DRY RUN\. Nothing is changed/);
  assert.match(r.out, /GitHub account: owner1/);
  assert.match(r.out, /KEYSTORE_BASE64\s+would set from the file KEYSTORE_BASE64\.b64/);
  assert.match(r.out, /tag\s+android-v\*\s+would allow/);
  assert.ok(c.calls().length > 10);
  assert.deepEqual(c.writes(), []);
  noLeak(c, r.out);
});

test("a planned app without a repository is skipped and named; any other missing one is an error", async () => {
  const c = setup();
  assert.match((await c.go(["ks-later"])).out, /Skipped: Later \(ks-later, my-org\/later, planned\) has no repository yet/);
  const d = setup({ repos: { "my-org/zip": undefined } });
  const r = await d.go(["ks-zip", "ks-win"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /Zip.*\n  ERROR: the repository was not found/);
  const a = await d.go(["--apply", "--from", d.from, "ks-zip", "ks-win"]);
  assert.equal(a.code, 1);
  assert.deepEqual(d.writes(), [], "one unreadable repository stops --apply before the first change");
});

test("a missing or wrong manifest stops with a clear message before GitHub is asked anything", async () => {
  const cases = [
    [null, /release-secrets\.json is missing/],
    [{ secrets: [s("KEY_ALIAS", ["kotlinn"], true)] }, /of the kind "kotlinn"/],
    [{ secrets: [{ ...s("KEY_ALIAS", ["kotlin"], true), required: "yes" }] }, /"required" is not true or false/],
    [{ secrets: [s("KEY_ALIAS", ["kotlin"], true), s("KEY_ALIAS", ["kotlin"], true)] }, /listed twice/],
    [{ environment: { name: "prod" }, secrets: MANIFEST.secrets }, /the environment is "prod"/],
  ];
  for (const [manifest, message] of cases) {
    const c = setup({ manifest });
    const r = await c.go([]);
    assert.equal(r.code, 2);
    assert.match(r.out, message);
    assert.deepEqual(c.calls(), []);
  }
});

// ---- who may apply ----------------------------------------------------------------------------------------------------

test("--apply is refused without a terminal and in CI or an AI session, before any call", async () => {
  const c = setup();
  const noTty = await c.go(["--apply", "--from", c.from], { isTTY: false });
  assert.equal(noTty.code, 2);
  assert.match(noTty.out, /no terminal/);
  for (const k of ["CI", "GITHUB_ACTIONS", "CLAUDECODE"]) {
    const r = await c.go(["--apply", "--from", c.from], { env: { [k]: "1" } });
    assert.equal(r.code, 2);
    assert.match(r.out, new RegExp(`${k} is set`));
  }
  // The real script, its input a pipe (the gh on PATH is the executable fake).
  const real = spawnSync("bash", [SCRIPT, "--apply", "--from", c.from], { env: c.env, input: "apply 5\n", encoding: "utf8" });
  assert.equal(real.status, 2, real.stdout + real.stderr);
  assert.match(real.stdout, /no terminal/);
  assert.deepEqual(c.calls(), []);
});

test("another answer than the phrase changes nothing; so does an account without admin rights", async () => {
  const c = setup();
  for (const answer of ["", "yes", "apply"]) {
    const r = await c.go(["--apply", "--from", c.from, "ks-win"], { answer });
    assert.equal(r.code, 1);
    assert.match(r.out, /Not confirmed/);
  }
  assert.deepEqual(c.writes(), []);
  const d = setup({ repos: { "my-org/phone": { admin: false } } });
  const r = await d.go(["--apply", "--from", d.from, "ks-phone"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /owner1 has no admin rights/);
  assert.deepEqual(d.writes(), []);
});

// ---- the folder -------------------------------------------------------------------------------------------------------

test("the folder and its files must be closed to others, real files, and outside every git work tree", async () => {
  const c = setup();
  const refused = async (dir, message) => {
    const r = await c.go(["--from", dir, "ks-phone"]);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, message);
    noLeak(c, r.out);
  };
  for (const mode of [0o750, 0o705, 0o701]) { chmodSync(c.from, mode); await refused(c.from, /others can open/); }
  chmodSync(c.from, 0o700);
  chmodSync(join(c.from, "KEY_ALIAS"), 0o640);
  await refused(c.from, /others can read KEY_ALIAS/);
  chmodSync(join(c.from, "KEY_ALIAS"), 0o600);
  writeFileSync(join(c.from, "KEY_ALIAS.b64"), "x", { mode: 0o600 });
  await refused(c.from, /both KEY_ALIAS and KEY_ALIAS\.b64/);
  rmSync(join(c.from, "KEY_ALIAS.b64"));
  rmSync(join(c.from, "KEY_ALIAS"));
  symlinkSync(join(c.from, "KEY_PASSWORD"), join(c.from, "KEY_ALIAS"));
  await refused(c.from, /KEY_ALIAS is not a plain file/);
  await refused(join(c.dir, "nowhere"), /does not exist/);

  const repo = join(c.dir, "repo");
  mkdirSync(join(repo, "in/side"), { recursive: true, mode: 0o700 });
  spawnSync("git", ["init", "-q", repo], { env: c.env });
  await refused(join(repo, "in/side"), /git work tree/);
  symlinkSync(join(repo, "in/side"), join(c.dir, "link"));
  await refused(join(c.dir, "link"), /git work tree/);
  const bare = join(c.dir, "bare.git");
  spawnSync("git", ["init", "-q", "--bare", bare], { env: c.env });
  chmodSync(bare, 0o700);
  await refused(bare, /git repository/);
});

test("values: one last line end goes, an empty one and a raw keystore are refused without showing them", () => {
  assert.equal(cleanValue("KEY_ALIAS", Buffer.from("a b \r\n")).toString(), "a b ");
  assert.equal(cleanValue("KEY_ALIAS", Buffer.from("\n")), null);
  assert.throws(() => cleanValue("KEYSTORE_BASE64", Buffer.from([0xfe, 0xed, 0x00, 0x41])), /not base64 text/);
});

test("an empty required file stops before the first change", async () => {
  const c = setup({ values: { ...VALUES, KEY_PASSWORD: "" } });
  const r = await c.go(["--apply", "--from", c.from, "ks-phone"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /KEY_PASSWORD is empty\. Nothing was changed/);
  assert.deepEqual(c.writes(), []);
});

// ---- who gets what ----------------------------------------------------------------------------------------------------

test("--apply: every repository gets exactly its own secrets, after its environment was limited", async () => {
  const c = setup();
  const r = await c.go(["--apply", "--from", c.from]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /All in order/);
  noLeak(c, r.out);
  const got = {};
  for (const x of c.received()) {
    (got[x.repo] ??= []).push(x.name);
    assert.equal(x.value, VALUES[x.name], `${x.name} arrives unchanged`);
    assert.equal(x.policyFirst, 7, "main and six tag patterns stand before the first secret");
  }
  const android = ["KEYSTORE_BASE64", "KEYSTORE_PASSWORD", "KEY_ALIAS", "KEY_PASSWORD"];
  assert.deepEqual(got, {
    "my-org/ks-utility": ["KS_APPS_DISPATCH_TOKEN"],
    "my-org/phone": android, "my-org/tv": android,
    "my-org/zip": ["KS_UPDATE_KEY"], "my-org/win": ["KS_UPDATE_KEY"],
    "my-org/hub": [...android, "KS_UPDATE_KEY", "TMDB_API_KEY"],
  });
  for (const call of c.calls().filter((x) => x.args[0] === "secret")) assert.deepEqual(call.args, ["secret", "set", call.args[2], "--env", "production", "--repo", call.args[6]]);
  const env = c.state().repos["my-org/phone"].env;
  assert.deepEqual(env.reviewers.map((x) => x.reviewer.id), [7], "a new environment gets the owner as its reviewer");
  assert.deepEqual(env.patterns.map((p) => `${p.type} ${p.name}`), ["branch main", ...TAGS.map((t) => `tag ${t}`)]);
});

test("apps can be named by id, repository or short name; nothing else is even read", async () => {
  const c = setup();
  const r = await c.go(["--apply", "--from", c.from, "ks-zip", "my-org/win", "phone"]);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual([...new Set(c.received().map((x) => x.repo))].sort(), ["my-org/phone", "my-org/win", "my-org/zip"]);
  assert.ok(!c.calls().some((x) => /my-org\/(hub|tv|ks-utility)/.test(x.url ?? "")));
  const bad = await c.go(["madeup-typed-value"]);
  assert.equal(bad.code, 2);
  assert.ok(!bad.out.includes("madeup-typed-value"), "a wrong argument is not repeated: it could be a secret");
});

test("the real registry: the Android key goes only to Android and TV apps, the TMDB key only to ks-streamflix", () => {
  const root = resolve(HERE, "..");
  const reg = loadRegistry(root);
  const real = existsSync(join(root, "ks-utility/shared/release-secrets.json")) ? readManifest(root, reg).secrets : MANIFEST.secrets;
  for (const secrets of [MANIFEST.secrets, real]) {
    for (const app of entries(reg)) {
      const names = secretsFor(app, secrets).map((x) => x.name);
      const apk = app.kind === "kotlin" && app.platforms.some((p) => p === "android" || p === "google-tv");
      for (const n of ["KEYSTORE_BASE64", "KEYSTORE_PASSWORD", "KEY_ALIAS", "KEY_PASSWORD"]) assert.equal(names.includes(n), apk, `${app.id} ${n}`);
      assert.equal(names.includes("TMDB_API_KEY"), app.id === "ks-streamflix", app.id);
    }
  }
});

// ---- the policy -------------------------------------------------------------------------------------------------------

test("the reviewer, the wait time and 'no self review' survive; a missing pattern is added", async () => {
  const other = { type: "User", reviewer: { id: 42, login: "somebody" } };
  const team = { type: "Team", reviewer: { id: 5, slug: "leads" } };
  const c = setup({ repos: { "my-org/win": { env: { custom: false, reviewers: [other, team], wait: 10, noSelf: true, patterns: [], secrets: ["KS_UPDATE_KEY"] } } } });
  const r = await c.go(["--apply", "--from", c.from, "ks-win"]);
  assert.equal(r.code, 0, r.out);
  const put = c.writes().find((x) => x.method === "PUT");
  assert.deepEqual(put.body, {
    wait_timer: 10, prevent_self_review: true, reviewers: [{ type: "User", id: 42 }, { type: "Team", id: 5 }],
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
  });
  const d = setup({ repos: { "my-org/win": { env: { ...readyEnv(["KS_UPDATE_KEY"]), patterns: FULL_POLICY().slice(1) } } } });
  await d.go(["--apply", "--from", d.from, "ks-win"]);
  assert.deepEqual(d.writes().filter((x) => x.method).map((x) => [x.method, x.body]), [["POST", { name: "main", type: "branch" }]], "no PUT when the environment is right");
});

test("solo mode: no reviewer is added, neither to an environment that has none nor to a new one", async () => {
  const none = { ...readyEnv(["KS_UPDATE_KEY"]), reviewers: [] };
  const c = setup({ repos: { "my-org/win": { mode: "solo", env: none } } });
  const r = await c.go(["--apply", "--from", c.from, "ks-win"]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /reviewer\s+-\s+none: solo mode/);
  assert.match(r.out, /All in order/);
  assert.deepEqual(c.writes(), [], "the environment is right as it is");

  const d = setup({ repos: { "my-org/win": { mode: "solo" } } });
  const s = await d.go(["--apply", "--from", d.from, "ks-win"]);
  assert.equal(s.code, 0, s.out);
  assert.deepEqual(d.writes().find((x) => x.method === "PUT").body.reviewers, []);

  // Another value is not solo mode, a reviewer that is there stays, and an answer that is no answer stops.
  const e = setup({ repos: { "my-org/win": { mode: "other", env: none } } });
  await e.go(["--apply", "--from", e.from, "ks-win"]);
  assert.deepEqual(e.state().repos["my-org/win"].env.reviewers.map((x) => x.reviewer.id), [7]);
  const f = setup({ repos: { "my-org/win": { mode: "solo", env: readyEnv(["KS_UPDATE_KEY"]) } } });
  assert.match((await f.go(["--from", f.from, "ks-win"])).out, /keep, but in solo mode each release now waits for a click/);
  const g = setup({ repos: { "my-org/win": { failMode: true, env: none } } });
  assert.equal((await g.go(["--apply", "--from", g.from, "ks-win"])).code, 1);
  assert.deepEqual(g.writes(), []);
});

test("another pattern is reported and stays; --prune removes only that one", async () => {
  const wide = { id: 77, name: "feat/*", type: "branch" };
  const tagNamedMain = { id: 78, name: "main", type: "tag" };
  const repos = () => ({ "my-org/win": { env: { ...readyEnv(["KS_UPDATE_KEY", "KS_MAC_CERT_PASSWORD"]), patterns: [...FULL_POLICY(), wide, tagNamedMain] } } });
  const c = setup({ repos: repos() });
  const r = await c.go(["--apply", "--from", c.from, "ks-win"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /branch\s+feat\/\*\s+UNEXPECTED: not in the policy, removed only with --prune/);
  assert.match(r.out, /ks-win\s+tag\s+main\s+UNEXPECTED/);
  assert.match(r.out, /secret\s+KS_MAC_CERT_PASSWORD\s+UNEXPECTED/, "a Windows app holds no Mac certificate");
  assert.deepEqual(c.writes(), []);
  const dry = await c.go(["--prune", "ks-win"]);
  assert.match(dry.out, /feat\/\*\s+would REMOVE/);
  assert.deepEqual(c.writes(), []);
  await c.go(["--apply", "--prune", "ks-win"]);
  assert.deepEqual(c.writes().map((x) => [x.method, x.url.split("/").pop()]), [["DELETE", "77"], ["DELETE", "78"]]);
  assert.deepEqual(c.state().repos["my-org/win"].env.patterns, FULL_POLICY());
});

test("a production secret of the repository or the organization is a problem to solve by hand; a DEV one is not", async () => {
  const c = setup({ repos: { "my-org/win": { env: readyEnv(["KS_UPDATE_KEY"]), repoSecrets: ["DEV_KEYSTORE_BASE64", "X1", "X2", "KEY_PASSWORD"], orgSecrets: ["KS_UPDATE_KEY"] } } });
  const r = await c.go(["--apply", "--from", c.from, "ks-win"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /KEY_PASSWORD\s+also a secret of the repository/);
  assert.match(r.out, /KS_UPDATE_KEY\s+also a secret of the organization/);
  assert.ok(!/DEV_KEYSTORE_BASE64\s+also/.test(r.out));
  assert.deepEqual(c.writes(), [], "nothing is deleted");
});

test("a pattern that would stay keeps every secret out of that repository; the others go on; --prune lets them in", async () => {
  const leftover = { id: 77, name: "dev", type: "branch" };
  const c = setup({ repos: { "my-org/phone": { env: { ...readyEnv(["KEY_ALIAS"]), patterns: [...FULL_POLICY().slice(1), leftover] } } } });
  const dry = await c.go(["--from", c.from, "ks-phone"]);
  assert.match(dry.out, /KEYSTORE_BASE64\s+NOT SET: --prune removes branch dev first/);
  assert.match(dry.out, /KEY_ALIAS\s+there already/);
  for (const more of [[], ["--overwrite"]]) {
    c.clear();
    const r = await c.go(["--apply", ...more, "--from", c.from, "ks-phone", "ks-win"]);
    assert.equal(r.code, 1);
    assert.match(r.out, /ks-phone\s+secrets\s+KEYSTORE_BASE64, .*NOT SET: --prune removes branch dev first/);
    assert.match(r.out, /Not finished/);
    assert.deepEqual(c.received().filter((x) => x.repo === "my-org/phone"), []);
    if (!more.length) assert.deepEqual(c.received().map((x) => x.repo), ["my-org/win"], "the other repository is finished");
  }
  assert.ok(c.state().repos["my-org/phone"].env.patterns.some((p) => p.name === "main"), "the missing pattern was added all the same");
  const alone = await c.go(["--apply", "ks-phone"], { answer: "must not be asked" });
  assert.deepEqual([alone.code, alone.asked], [1, []]);
  assert.match(alone.out, /Nothing was changed: see NOT SET/);
  c.clear();
  const pruned = await c.go(["--apply", "--prune", "--from", c.from, "ks-phone"]);
  assert.equal(pruned.code, 0, pruned.out);
  assert.deepEqual(c.received().map((x) => [x.name, x.policyFirst]), [["KEYSTORE_BASE64", 7], ["KEYSTORE_PASSWORD", 7], ["KEY_PASSWORD", 7]]);
});

test("the patterns are read again right before the first secret: one too many or too few stops that repository only", async () => {
  for (const [change, message] of [[{ gainsPattern: "dev" }, /unexpected: branch dev/], [{ losesPattern: "mac-v*" }, /missing: tag mac-v\*/]]) {
    const c = setup({ repos: { "my-org/phone": change } });
    const r = await c.go(["--apply", "--from", c.from, "ks-phone", "ks-win"]);
    assert.equal(r.code, 1);
    assert.match(r.out, /FAILED: no secret was set: read again/);
    assert.match(r.out, message);
    assert.match(r.out, /failed: ks-phone/);
    assert.deepEqual(c.received().map((x) => x.repo), ["my-org/win"]);
    const calls = c.calls().filter((x) => x.args.some((y) => y.includes("my-org/win")));
    const first = calls.findIndex((x) => x.args[0] === "secret");
    assert.match(calls[first - 1].url, /deployment-branch-policies\?.*page=2/, "nothing lies between the reading and the first secret");
  }
});

test("the kinds kotlin, tauri and rust-native are known, also without an app of that kind", () => {
  const c = setup({ manifest: { secrets: [s("KS_UPDATE_KEY", ["kotlin", "tauri", "rust-native"], false), s("KS_APPS_DISPATCH_TOKEN", ["ks-utility", "kotlin", "tauri", "rust-native"], false)] } });
  const { secrets } = readManifest(c.root, { ...REG, apps: [] });
  const of = (kind, platforms) => secretsFor({ id: "ks-x", kind, platforms }, secrets).map((x) => [x.name, x.required]);
  for (const kind of ["kotlin", "tauri", "rust-native"]) {
    assert.deepEqual(of(kind, ["macos"]), [["KS_UPDATE_KEY", true], ["KS_APPS_DISPATCH_TOKEN", false]]);
    assert.deepEqual(of(kind, ["android"]), [["KS_APPS_DISPATCH_TOKEN", false]]);
  }
});

// ---- again, and failures ----------------------------------------------------------------------------------------------

test("a second run changes nothing and asks nothing; --overwrite sets only the secrets that have a file", async () => {
  const c = setup({ repos: { "my-org/win": { env: readyEnv(["KS_UPDATE_KEY"]) } } });
  const apps = ["ks-phone", "ks-win"];
  assert.equal((await c.go(["--apply", "--from", c.from, ...apps])).code, 0);
  c.clear();
  const again = await c.go(["--apply", "--from", c.from, ...apps], { answer: "must not be asked" });
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /nothing to change/);
  assert.deepEqual(c.writes(), []);
  const prompts = await c.go(["--apply", ...apps]);
  assert.deepEqual([prompts.code, prompts.asked], [0, []], "without a folder nothing is asked either");

  for (const n of Object.keys(VALUES)) if (n !== "KEY_ALIAS") rmSync(join(c.from, n === "KEYSTORE_BASE64" ? `${n}.b64` : n));
  const over = await c.go(["--apply", "--overwrite", "--from", c.from, ...apps]);
  assert.equal(over.code, 0, over.out);
  assert.deepEqual(over.asked, []);
  assert.deepEqual(c.writes().map((x) => x.args[2]), ["KEY_ALIAS"]);
});

test("hidden prompt: each value is asked once; an optional one may stay empty, a required one not", async () => {
  const c = setup();
  const r = await c.go(["--apply", "ks-phone", "ks-tv", "ks-win"], { hidden: VALUES });
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(r.asked, ["KEYSTORE_BASE64", "KEYSTORE_PASSWORD", "KEY_ALIAS", "KEY_PASSWORD", "KS_UPDATE_KEY"]);
  assert.equal(c.received().length, 9);
  noLeak(c, r.out);
  const d = setup();
  const empty = await d.go(["--apply", "ks-phone"], { hidden: { ...VALUES, KEY_ALIAS: "" } });
  assert.equal(empty.code, 1);
  assert.deepEqual(d.writes(), []);
  const u = setup();
  const optional = await u.go(["--apply", "ks-utility"]);
  assert.equal(optional.code, 0, optional.out);
  assert.match(optional.out, /KS_APPS_DISPATCH_TOKEN\s+missing \(optional\)/);
});

test("gh fails: only its HTTP status is shown, never what it printed; a failed policy sends no secret", async () => {
  const c = setup({ failSecrets: true });
  const r = await c.go(["--apply", "--from", c.from, "ks-phone"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /FAILED: setting KEYSTORE_BASE64 failed \(HTTP 403\)/);
  assert.match(r.out, /KEY_ALIAS\s+MISSING/);
  noLeak(c, r.out);
  const d = setup({ failPolicy: true });
  assert.equal((await d.go(["--apply", "--from", d.from, "ks-phone"])).code, 1);
  assert.deepEqual(d.received(), []);
});

test("gh runs with the account's own token and without debug switches or a value from the person's shell", async () => {
  const c = setup();
  await c.go(["ks-phone"], { env: { GH_TOKEN: "other", GH_DEBUG: "api", GH_HOST: "example.com", SHELLOPTS: "xtrace", KEY_PASSWORD: VALUES.KEY_PASSWORD } });
  const calls = c.calls();
  assert.deepEqual(calls[0].args, ["auth", "token", "--user", "owner1"], "the admin's login acts for the organization, as in gh-ks.sh");
  for (const x of calls) {
    assert.equal(x.env.GH_TOKEN, x.args[0] === "auth" ? undefined : "tok-owner1");
    for (const k of ["GH_DEBUG", "GH_HOST", "SHELLOPTS", "KEY_PASSWORD"]) assert.equal(x.env[k], undefined, k);
  }
});

// ---- the real script in a real terminal -------------------------------------------------------------------------------

// Starts a command on a pseudo-terminal, types each answer when its question shows, prints all the terminal showed.
const PTY = `
import json, os, pty, select, sys, time
steps, cmd = json.loads(sys.argv[1]), sys.argv[2:]
pid, fd = pty.fork()
if pid == 0: os.execvp(cmd[0], cmd)
seen, at, end = b"", 0, time.time() + 60
while time.time() < end:
    if select.select([fd], [], [], 0.2)[0]:
        try: data = os.read(fd, 65536)
        except OSError: break
        if not data: break
        seen += data
    if steps and steps[0][0].encode() in seen[at:]:
        at = len(seen); os.write(fd, steps.pop(0)[1].encode())
sys.stdout.buffer.write(seen)
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]))
`;
const hasPty = spawnSync("python3", ["-c", "import pty, os; os.waitstatus_to_exitcode"], { stdio: "ignore" }).status === 0;

test("the real script under `bash -x` with an exported xtrace: no value on the terminal, also when gh fails", { skip: !hasPty && "no python3 with pty" }, () => {
  for (const failSecrets of [false, true]) {
    const c = setup({ failSecrets });
    const r = spawnSync("python3", ["-c", PTY, JSON.stringify([["go on: ", "apply 1\n"]]), "bash", "-c", `export SHELLOPTS; set -x; bash -x "$0" "$@"`, SCRIPT, "--apply", "--from", c.from, "ks-streamflix"], { env: c.env, encoding: "utf8" });
    assert.equal(r.status, failSecrets ? 1 : 0, r.stdout + r.stderr);
    assert.match(r.stdout, /\+ /, "xtrace was on");
    noLeak(c, r.stdout + r.stderr);
    assert.equal(c.received().length, failSecrets ? 0 : 6);
  }
});

test("the real hidden prompt: nothing typed shows, a pasted key of several lines arrives whole, Ctrl-C changes nothing", { skip: !hasPty && "no python3 with pty" }, () => {
  const c = setup();
  const type = (steps, ...args) => spawnSync("python3", ["-c", PTY, JSON.stringify(steps), "bash", SCRIPT, "--apply", ...args], { env: c.env, encoding: "utf8" });
  const pasted = type([["go on: ", "apply 1\n"], ["KS_UPDATE_KEY:", `${VALUES.KS_UPDATE_KEY}\n`]], "ks-win");
  assert.equal(pasted.status, 0, pasted.stdout + pasted.stderr);
  assert.deepEqual(c.received().map((x) => [x.name, x.value]), [["KS_UPDATE_KEY", VALUES.KS_UPDATE_KEY]]);
  noLeak(c, pasted.stdout + pasted.stderr);
  c.clear();
  const typed = type([["go on: ", "apply 1\n"], ["KS_UPDATE_KEY:", "madeup-pem-firstx\u007f\u0003"]], "ks-zip");
  assert.equal(typed.status, 1, typed.stdout);
  assert.match(typed.stdout, /Stopped\. Nothing was changed/);
  noLeak(c, typed.stdout);
  assert.deepEqual(c.writes(), []);
});
