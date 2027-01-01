// node --test scripts/site.test.mjs
// The landing page's app list: collect-apps.mjs (against a local stub of the GitHub API) and render-static.mjs.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mergeCard } from "../.github/scripts/collect-apps.mjs";
import { platformLabel, platformList } from "../.github/scripts/render-static.mjs";

const COLLECT = fileURLToPath(new URL("../.github/scripts/collect-apps.mjs", import.meta.url));
const RENDER = fileURLToPath(new URL("../.github/scripts/render-static.mjs", import.meta.url));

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

// issue: AST-006
test("the static list names each platform's own Beta label", () => {
  const app = entry("a", { platformStatus: { windows: "beta" } });
  assert.equal(platformList(app), "macOS, Windows (Beta)");
  assert.equal(platformLabel(app, "macos"), "macOS");
  assert.equal(platformList(entry("b", { platformStatus: { windows: "released" } })), "macOS, Windows");
  assert.equal(platformList(entry("c")), "macOS, Windows");
  assert.equal(platformList(entry("d", { status: "beta", platformStatus: { windows: "beta" } })), "macOS, Windows"); // the app itself is Beta
  assert.equal(platformList(entry("e", { platforms: ["google-tv", "chrome"] })), "Google TV, Chrome extension");
});

// issue: AST-006
test("render-static writes the per-platform labels into the page", () => {
  const dir = mkdtempSync(join(tmpdir(), "ks-site-test-"));
  try {
    mkdirSync(join(dir, "lang"));
    writeFileSync(join(dir, "apps.json"), JSON.stringify({
      groups: [{ id: "desktop", title: { en: "Desktop", hi: "d" } }],
      apps: [entry("ks-zip", { name: "KS Zip", platformStatus: { windows: "beta" } }), entry("ks-done", { name: "KS Done" })],
    }));
    writeFileSync(join(dir, "lang/en.json"), "{}");
    writeFileSync(join(dir, "index.html"), "<html><head></head><body><!-- static-apps:start --><!-- static-apps:end --><!-- json-ld:start --><!-- json-ld:end --></body></html>");
    const res = spawnSync(process.execPath, [RENDER, dir], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    const html = readFileSync(join(dir, "index.html"), "utf8");
    assert.match(html, /<h4><a href="https:\/\/kslabs-apps\.github\.io\/ks-zip\/">KS Zip<\/a><\/h4>[^]*?Platforms: macOS, Windows \(Beta\)\. Released\./);
    assert.match(html, /<h4><a href="https:\/\/kslabs-apps\.github\.io\/ks-done\/">KS Done<\/a><\/h4>[^]*?Platforms: macOS, Windows\. Released\./);
  } finally { rmSync(dir, { recursive: true, force: true }); }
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

// D60: the page links GitHub and LinkedIn only, never an X/Twitter profile or handle.
test("the page links the LinkedIn profile with a translated label and no X/Twitter profile", () => {
  const site = (file) => readFileSync(new URL(`../site/${file}`, import.meta.url), "utf8");
  const html = site("index.html");
  const link = html.match(/<a [^>]*linkedin\.com[^>]*>/)?.[0] ?? "";
  assert.match(link, /href="https:\/\/www\.linkedin\.com\/in\/ks-kumarsumit\/"/);
  assert.match(link, /data-icon="linkedin"/);
  const key = link.match(/data-t-label="([^"]+)"/)?.[1];
  for (const lang of ["en", "hi"]) assert.ok(JSON.parse(site(`lang/${lang}.json`))[key], `${lang}: ${key}`);
  for (const file of ["index.html", "app.js", "apps.json"]) {
    assert.doesNotMatch(site(file), /(?:\/\/|www\.)(?:x|twitter)\.com|twitter:(?:site|creator)/i, file);
  }
});
