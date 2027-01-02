// node --test scripts/site.test.mjs
// The store's app list: collect-apps.mjs (against a local stub of the GitHub API).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mergeCard } from "../.github/scripts/collect-apps.mjs";

const COLLECT = fileURLToPath(new URL("../.github/scripts/collect-apps.mjs", import.meta.url));

const entry = (id, extra = {}) => ({ id, name: id, group: "desktop", icon: "x", platforms: ["macos", "windows"], tagline: { en: "t", hi: "t" }, repo: `kumasumit/${id}`, status: "released", ...extra });

// issue: AST-006
test("a card that does not mention platformStatus keeps the entry's Beta label; saying so ends it", () => {
  const old = entry("ks-zipextractor", { platformStatus: { windows: "beta" } });
  const card = { id: "ks-zipextractor", name: "KS ZipExtractor", platforms: ["macos", "windows"], repo: "kumasumit/ks-zipextractor" };
  assert.deepEqual(mergeCard(old, card).platformStatus, { windows: "beta" });
  assert.equal(mergeCard(old, card).name, "KS ZipExtractor"); // every other field comes from the card
  assert.deepEqual(mergeCard(old, { ...card, platformStatus: {} }).platformStatus, {});
  assert.deepEqual(mergeCard(old, { ...card, platformStatus: { windows: "released" } }).platformStatus, { windows: "released" });
  assert.deepEqual(mergeCard(old, { ...card, platformStatus: { windows: "beta", macos: "beta" } }).platformStatus, { windows: "beta", macos: "beta" });
  assert.equal("platformStatus" in mergeCard(entry("a"), card), false); // nothing to keep
  assert.notEqual(mergeCard(old, card).platformStatus, old.platformStatus); // a copy
  assert.equal(mergeCard(undefined, card).name, "KS ZipExtractor");
});

/** A stub of the GitHub API: one owner's repositories, each with an optional card and releases. */
function stubApi(repos) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const json = (o) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); };
    if (url.pathname === "/users/kumasumit/repos") return json(repos.map((r) => ({ name: r.name, full_name: `kumasumit/${r.name}`, fork: false, archived: false, private: false })));
    const card = /^\/repos\/kumasumit\/([\w-]+)\/contents\/ks-suite\.json$/.exec(url.pathname);
    if (card) { const r = repos.find((x) => x.name === card[1]); if (!r?.card) { res.statusCode = 404; return res.end("{}"); } return res.end(JSON.stringify(r.card)); }
    const rel = /^\/repos\/kumasumit\/([\w-]+)\/releases$/.exec(url.pathname);
    if (rel) return json(repos.find((x) => x.name === rel[1])?.releases ?? []);
    res.statusCode = 404; res.end("{}");
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

const runCollect = (file, api) => new Promise((resolve) => {
  const child = spawn(process.execPath, [COLLECT, file], { env: { ...process.env, KS_GITHUB_API: api, KS_OWNER: "kumasumit" }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  child.on("close", (code) => resolve({ code, out }));
});

// issue: AST-006
test("collect-apps keeps a platform's Beta label when the app's card omits it, and drops it when the card says so", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ks-collect-test-"));
  const released = [{ draft: false, prerelease: false }];
  const card = (name, extra = {}) => ({ name, group: "desktop", icon: "x", platforms: ["macos", "windows"], tagline: { en: "t", hi: "t" }, ...extra });
  const api = await stubApi([
    { name: "ks-omits", card: card("KS Omits"), releases: released },
    { name: "ks-graduates", card: card("KS Graduates", { platformStatus: {} }), releases: released },
    { name: "ks-keeps", card: card("KS Keeps", { platformStatus: { windows: "beta" } }), releases: released },
    { name: "ks-new", card: card("KS New", { platformStatus: { windows: "beta" } }), releases: released },
    { name: "ks-nocard", releases: released },
  ]);
  try {
    const file = join(dir, "apps.json");
    writeFileSync(file, JSON.stringify({
      groups: [{ id: "desktop", title: { en: "d", hi: "d" } }],
      apps: [
        entry("ks-omits", { platformStatus: { windows: "beta" } }),
        entry("ks-graduates", { platformStatus: { windows: "beta" } }),
        entry("ks-keeps", { platformStatus: { windows: "beta" } }),
        entry("ks-nocard", { platformStatus: { windows: "beta" } }),
      ],
    }));
    const { code, out } = await runCollect(file, api.url);
    assert.equal(code, 0, out);
    const apps = Object.fromEntries(JSON.parse(readFileSync(file, "utf8")).apps.map((a) => [a.id, a]));
    assert.deepEqual(apps["ks-omits"].platformStatus, { windows: "beta" }); // the AST-006 case
    assert.equal(apps["ks-omits"].name, "KS Omits");
    assert.deepEqual(apps["ks-graduates"].platformStatus, {});
    assert.deepEqual(apps["ks-keeps"].platformStatus, { windows: "beta" });
    assert.deepEqual(apps["ks-new"].platformStatus, { windows: "beta" });
    assert.deepEqual(apps["ks-nocard"].platformStatus, { windows: "beta" }); // no card: the entry stays
    assert.ok(Object.values(apps).every((a) => a.status === "released"));
    assert.deepEqual(Object.keys(apps), ["ks-omits", "ks-graduates", "ks-keeps", "ks-nocard", "ks-new"]);
  } finally { api.close(); rmSync(dir, { recursive: true, force: true }); }
});

