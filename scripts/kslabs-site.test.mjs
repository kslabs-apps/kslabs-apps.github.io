// node --test scripts/kslabs-site.test.mjs
// The site's app list: collect-apps.mjs (against a local stub of the GitHub API), render-static.mjs, and the page's own files.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mergeCard } from "../.github/scripts/collect-apps.mjs";
import { appLinks, platformLabel, platformList } from "../.github/scripts/render-static.mjs";

const COLLECT = fileURLToPath(new URL("../.github/scripts/collect-apps.mjs", import.meta.url));
const RENDER = fileURLToPath(new URL("../.github/scripts/render-static.mjs", import.meta.url));
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const json = (file) => JSON.parse(read(file));

const entry = (id, extra = {}) => ({ id, name: id, group: "devtools", icon: "x", platforms: ["macos", "windows"], tagline: { en: "t", hi: "t" }, repo: `kslabs-apps/${id}`, status: "released", ...extra });

// ---- the data files --------------------------------------------------------------------------------------------------------
const PILLARS = ["devtools", "media-home", "personal-privacy", "offline-games"];
const APPS = {
  "agni-forge": "Agni Forge", "garuda-downloader": "Garuda Downloader", "potli-zip": "Potli Zip", "karya-code": "Karya Code",
  jaiplayer: "JaiPlayer", "griha-hub": "Griha Hub", "kiran-beam": "Kiran Beam", "sushma-tv": "Sushma TV",
  "kavach-vault": "Kavach Vault", "dhan-khata": "Dhan Khata", "pachisi-ludo": "Pachisi Ludo",
};

test("apps.json: four pillars, the eleven KS Labs apps with their repositories, English and Hindi text", () => {
  const data = json("site/apps.json");
  assert.deepEqual(data.groups.map((g) => g.id), PILLARS);
  assert.deepEqual(data.groups.map((g) => g.title.en), ["DevTools", "Media & Home", "Personal & Privacy", "Offline Games"]);
  for (const g of data.groups) for (const l of ["en", "hi"]) assert.ok(g.title[l] && g.note[l], `${g.id} ${l}`);
  assert.deepEqual(Object.fromEntries(data.apps.map((a) => [a.id, a.name])), APPS);
  for (const a of data.apps) {
    assert.equal(a.repo, `kslabs-apps/${a.id}`, `${a.id}: the repository slug is the id`);
    assert.ok(PILLARS.includes(a.group), `${a.id} group`);
    for (const l of ["en", "hi"]) assert.ok(a.tagline[l], `${a.id} tagline ${l}`);
    assert.match(a.status, /^(released|beta|coming-soon)$/);
    assert.doesNotMatch(JSON.stringify(a), /\bKS (Forge|Vault|Beam|Code|Ludo|Download|Expense|Zip|Jai|Stream|TV)|kumasumit/i, `${a.id}: no old name or repository`);
  }
  assert.deepEqual(data.apps.filter((a) => a.planned).map((a) => a.id), ["karya-code", "pachisi-ludo"], "no repository yet");
});

test("the language files have the same keys, and every key the page uses exists", () => {
  const en = json("site/lang/en.json"), hi = json("site/lang/hi.json");
  assert.deepEqual(Object.keys(hi).sort(), Object.keys(en).sort());
  const html = read("site/index.html"), js = read("site/app.js");
  const used = [...html.matchAll(/data-t(?:-label|-alt)?="([\w.]+)"/g)].map((m) => m[1])
    .concat([...js.matchAll(/\bt\("([\w.]+)"/g)].map((m) => m[1]))
    .concat(["pillars.count.one", "pillars.count.other"]);
  for (const key of used) assert.ok(key in en && key in hi, `missing text: ${key}`);
  for (const key of Object.keys(en)) assert.ok(hi[key].trim(), `empty Hindi: ${key}`);
});

// D60: the page links GitHub and LinkedIn only, never an X/Twitter profile or handle.
test("the page links GitHub and LinkedIn only: no X/Twitter profile, handle, site or creator tag", () => {
  const html = read("site/index.html");
  assert.match(html, /<a [^>]*href="https:\/\/github\.com\/kslabs-apps"/);
  const link = html.match(/<a [^>]*linkedin\.com[^>]*>/)?.[0] ?? "";
  assert.match(link, /href="https:\/\/www\.linkedin\.com\/in\/ks-kumarsumit\/"/);
  assert.match(link, /data-icon="linkedin"/);
  const key = link.match(/data-t-label="([^"]+)"/)?.[1];
  for (const lang of ["en", "hi"]) assert.ok(json(`site/lang/${lang}.json`)[key], `${lang}: ${key}`);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, "the share card type stays");
  for (const file of ["site/index.html", "site/app.js", "site/apps.json", ".github/scripts/render-static.mjs", "site/lang/en.json", "site/lang/hi.json"]) {
    assert.doesNotMatch(read(file), /(?:\/\/|www\.)(?:x|twitter)\.com|twitter:(?:site|creator)|@\w*(?:twitter)/i, file);
  }
});

test("the page loads nothing from another site, and every address in it is the organization's, GitHub, or LinkedIn", () => {
  const html = read("site/index.html");
  assert.match(html, /Content-Security-Policy" content="default-src 'self'; connect-src 'self' https:\/\/api\.github\.com;/);
  assert.doesNotMatch(html, /<(?:script|img|link)\b[^>]*\b(?:src|href)="https?:\/\/(?!kslabs-apps\.github\.io\/)/, "no remote script, image or stylesheet");
  const hosts = new Set([...(html + read("site/app.js")).matchAll(/https?:\/\/([\w.-]+)/g)].map((m) => m[1]));
  for (const h of hosts) assert.ok(["kslabs-apps.github.io", "github.com", "api.github.com", "www.linkedin.com"].includes(h), `unexpected host ${h}`);
});

test("the workflow publishes only when started by hand", () => {
  const y = read(".github/workflows/pages.yml").split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
  const on = y.slice(y.indexOf("\non:") + 4, y.indexOf("\npermissions:")).trim().split("\n").map((l) => l.trim()).filter(Boolean);
  assert.deepEqual(on, ["workflow_dispatch:"]);
  assert.doesNotMatch(y, /\b(push|schedule|repository_dispatch|pull_request):/);
});

// ---- collect-apps.mjs and render-static.mjs ----------------------------------------------------------------------------------
test("a card that does not mention platformStatus keeps the entry's Beta label; saying so ends it", () => {
  const old = entry("agni-forge", { platformStatus: { windows: "beta" } });
  const card = { id: "agni-forge", name: "Agni Forge", platforms: ["macos", "windows"], repo: "kslabs-apps/agni-forge" };
  assert.deepEqual(mergeCard(old, card).platformStatus, { windows: "beta" });
  assert.equal(mergeCard(old, card).name, "Agni Forge");
  assert.deepEqual(mergeCard(old, { ...card, platformStatus: {} }).platformStatus, {});
  assert.deepEqual(mergeCard(old, { ...card, platformStatus: { windows: "released" } }).platformStatus, { windows: "released" });
  assert.equal("platformStatus" in mergeCard(entry("a"), card), false);
  assert.equal(mergeCard(undefined, card).name, "Agni Forge");
});

test("the static list names each platform's own Beta label", () => {
  const app = entry("a", { platformStatus: { windows: "beta" } });
  assert.equal(platformList(app), "macOS, Windows (Beta)");
  assert.equal(platformLabel(app, "macos"), "macOS");
  assert.equal(platformList(entry("d", { status: "beta", platformStatus: { windows: "beta" } })), "macOS, Windows");
  assert.equal(platformList(entry("e", { platforms: ["google-tv", "chrome"] })), "Google TV, Chrome extension");
});

test("no release means no download link: coming soon and planned apps link their source or the organization only", () => {
  const soon = appLinks(entry("a", { status: "coming-soon" }));
  assert.match(soon, /No release yet/);
  assert.match(soon, /href="https:\/\/github\.com\/kslabs-apps\/a"/);
  assert.doesNotMatch(soon, /releases|Download/);
  const planned = appLinks(entry("b", { status: "coming-soon", planned: true }));
  assert.doesNotMatch(planned, /releases|Download|kslabs-apps\/b/);
  assert.match(planned, /In development/);
  assert.match(appLinks(entry("c")), /href="https:\/\/github\.com\/kslabs-apps\/c\/releases">Download c</);
});

test("render-static writes labels, no dead download link, JSON-LD with GitHub and LinkedIn only, and no twitter:site or twitter:creator", () => {
  const dir = mkdtempSync(join(tmpdir(), "kslabs-site-test-"));
  try {
    mkdirSync(join(dir, "lang"));
    writeFileSync(join(dir, "apps.json"), JSON.stringify({
      groups: [{ id: "devtools", title: { en: "DevTools", hi: "d" } }],
      apps: [entry("agni-forge", { name: "Agni Forge", platformStatus: { windows: "beta" } }), entry("potli-zip", { name: "Potli Zip", status: "coming-soon" }),
        entry("karya-code", { name: "Karya Code", status: "coming-soon", planned: true })],
    }));
    writeFileSync(join(dir, "lang/en.json"), "{}");
    writeFileSync(join(dir, "index.html"), readFileSync(new URL("../site/index.html", import.meta.url), "utf8"));
    const res = spawnSync(process.execPath, [RENDER, dir], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    const html = readFileSync(join(dir, "index.html"), "utf8");
    assert.match(html, /<h4>Agni Forge<\/h4>[^]*?Platforms: macOS, Windows \(Beta\)\. Released\./);
    assert.match(html, /<a href="https:\/\/github\.com\/kslabs-apps\/agni-forge\/releases">Download Agni Forge<\/a>/);
    assert.match(html, /<h4>Potli Zip<\/h4>[^]*?Coming soon\.[^]*?No release yet/);
    assert.doesNotMatch(html, /potli-zip\/releases|Download Potli Zip|karya-code\/releases/);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    const org = ld["@graph"].find((n) => n["@type"] === "Organization");
    assert.deepEqual(org.sameAs, ["https://github.com/kslabs-apps", "https://www.linkedin.com/in/ks-kumarsumit/"]);
    const sw = ld["@graph"].find((n) => n["@type"] === "ItemList").itemListElement.map((i) => i.item);
    assert.ok(sw.find((a) => a.name === "Agni Forge").downloadUrl);
    assert.equal(sw.find((a) => a.name === "Potli Zip").downloadUrl, undefined);
    assert.equal(sw.find((a) => a.name === "Karya Code").downloadUrl, undefined);
    assert.match(html, /<link rel="canonical" href="https:\/\/kslabs-apps\.github\.io\/">/);
    assert.match(html, /<meta property="og:image" content="https:\/\/kslabs-apps\.github\.io\/icons\/og-card\.png">/);
    assert.doesNotMatch(html, /twitter:(?:site|creator)|kumasumit/i);
    assert.match(readFileSync(join(dir, "robots.txt"), "utf8"), /^User-agent: \*\nAllow: \/\n\nSitemap: https:\/\/kslabs-apps\.github\.io\/sitemap\.xml\n$/);
    assert.match(readFileSync(join(dir, "sitemap.xml"), "utf8"), /<loc>https:\/\/kslabs-apps\.github\.io\/<\/loc>/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

/** A stub of the GitHub API: one organization's repositories, each with an optional card and releases. */
function stubApi(repos, org = "kslabs-apps") {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const out = (o) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); };
    if (url.pathname === `/orgs/${org}/repos`) return out(repos.map((r) => ({ name: r.name, full_name: `${org}/${r.name}`, fork: false, archived: false, private: false })));
    const card = new RegExp(`^/repos/${org}/([\\w.-]+)/contents/ks-suite\\.json$`).exec(url.pathname);
    if (card) { const r = repos.find((x) => x.name === card[1]); if (!r?.card) { res.statusCode = 404; return res.end("{}"); } return res.end(JSON.stringify(r.card)); }
    const rel = new RegExp(`^/repos/${org}/([\\w.-]+)/releases$`).exec(url.pathname);
    if (rel) { const r = repos.find((x) => x.name === rel[1]); if (!r) { res.statusCode = 404; return res.end("{}"); } return out(r.releases ?? []); }
    res.statusCode = 404; res.end("{}");
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

const runCollect = (file, api) => new Promise((resolve) => {
  const child = spawn(process.execPath, [COLLECT, file], { env: { ...process.env, KS_GITHUB_API: api }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  child.on("close", (code) => resolve({ code, out }));
});

test("collect-apps: an app with no release stays coming soon, its first release makes it released, a planned app is never asked for", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kslabs-collect-test-"));
  const card = (name, extra = {}) => ({ name, group: "devtools", icon: "x", platforms: ["macos", "windows"], tagline: { en: "t", hi: "t" }, ...extra });
  const published = [{ draft: false, prerelease: false }];
  const api = await stubApi([
    { name: "agni-forge", card: card("Agni Forge"), releases: [] },
    { name: "potli-zip", card: card("Potli Zip"), releases: [{ draft: true, prerelease: false }] }, // a draft is no release
    { name: "garuda-downloader", card: card("Garuda Downloader"), releases: published },
    { name: "kiran-beam", card: card("Kiran Beam"), releases: [{ draft: false, prerelease: true }] },
    { name: "kslabs-apps.github.io", card: card("The site"), releases: published },
  ]);
  try {
    const file = join(dir, "apps.json");
    writeFileSync(file, JSON.stringify({
      groups: [{ id: "devtools", title: { en: "d", hi: "d" } }],
      apps: ["agni-forge", "potli-zip", "garuda-downloader", "kiran-beam"].map((id) => entry(id, { status: "coming-soon" })).concat(entry("karya-code", { status: "coming-soon", planned: true })),
    }));
    const { code, out } = await runCollect(file, api.url);
    assert.equal(code, 0, out);
    const apps = Object.fromEntries(JSON.parse(readFileSync(file, "utf8")).apps.map((a) => [a.id, a]));
    assert.equal(apps["agni-forge"].status, "coming-soon");
    assert.equal(apps["potli-zip"].status, "coming-soon");
    assert.equal(apps["garuda-downloader"].status, "released", "the first release is picked up");
    assert.equal(apps["kiran-beam"].status, "beta");
    assert.equal(apps["karya-code"].status, "coming-soon");
    assert.equal(apps["karya-code"].planned, true);
    assert.ok(!("kslabs-apps.github.io" in apps), "the site's own repository is not an app");
    assert.deepEqual(Object.keys(apps), ["agni-forge", "potli-zip", "garuda-downloader", "kiran-beam", "karya-code"]);
    assert.doesNotMatch(out, /karya-code.*releases/, "no call for a planned app");
  } finally { api.close(); rmSync(dir, { recursive: true, force: true }); }
});

test("collect-apps: a failing GitHub call never empties the list", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kslabs-collect-fail-"));
  const server = createServer((req, res) => { res.statusCode = 500; res.end("{}"); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const file = join(dir, "apps.json");
    const before = { groups: [{ id: "devtools", title: { en: "d", hi: "d" } }], apps: [entry("agni-forge", { status: "coming-soon" })] };
    writeFileSync(file, JSON.stringify(before));
    const { code, out } = await runCollect(file, `http://127.0.0.1:${server.address().port}`);
    assert.equal(code, 0, out);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), before);
  } finally { server.close(); rmSync(dir, { recursive: true, force: true }); }
});
