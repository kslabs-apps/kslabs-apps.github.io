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
import { mergeCard, platformOfAsset, summarizeReleases, tagPlatform } from "../.github/scripts/collect-apps.mjs";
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
  "kosh-explorer": "Kosh Explorer",
};

test("apps.json: the four KS Labs sections, the twelve KS Labs apps with their repositories, English and Hindi text", () => {
  const data = json("site/apps.json");
  assert.deepEqual(data.groups.map((g) => g.id), PILLARS);
  assert.deepEqual(data.groups.map((g) => g.title.en), ["Developer & desktop tools", "Google TV and media", "Personal and local tools", "Offline games"]);
  for (const g of data.groups) for (const l of ["en", "hi"]) assert.ok(g.title[l] && g.note[l], `${g.id} ${l}`);
  assert.deepEqual(Object.fromEntries(data.apps.map((a) => [a.id, a.name])), APPS);
  for (const a of data.apps) {
    assert.equal(a.repo, `kslabs-apps/${a.id}`, `${a.id}: the repository slug is the id`);
    assert.ok(PILLARS.includes(a.group), `${a.id} group`);
    for (const l of ["en", "hi"]) assert.ok(a.tagline[l], `${a.id} tagline ${l}`);
    assert.match(a.status, /^(released|beta|coming-soon)$/);
    assert.doesNotMatch(JSON.stringify(a), /\bKS (Forge|Vault|Beam|Code|Ludo|Download|Expense|Zip|Jai|Stream|TV)|kumasumit/i, `${a.id}: no old name or repository`);
  }
  assert.deepEqual(data.apps.filter((a) => a.planned).map((a) => a.id), [], "every app has had its first release");
  assert.equal(data.apps.find((a) => a.id === "kiran-beam").name, "Kiran Beam");
  assert.equal(data.apps.find((a) => a.id === "sushma-tv").name, "Sushma TV");
});

test("apps.json (collected from GitHub): the released apps with each platform's version and exact download", () => {
  const apps = Object.fromEntries(json("site/apps.json").apps.map((a) => [a.id, a]));
  const versions = (id) => Object.fromEntries(Object.entries(apps[id].builds || {}).map(([p, b]) => [p, b.version]));
  // At least these versions (a later collection may only raise them).
  const atLeast = { "pachisi-ludo": { android: "1.0.0" }, "dhan-khata": { android: "0.6.0" }, "potli-zip": { macos: "1.2.1", windows: "1.2.1" },
    jaiplayer: { android: "1.17.1", "google-tv": "1.17.1", macos: "1.17.1", windows: "1.17.1" }, "kavach-vault": { android: "1.5.0" } };
  const num = (v) => v.split(".").map(Number).reduce((n, x) => n * 1000 + x, 0);
  for (const [id, want] of Object.entries(atLeast)) {
    assert.equal(apps[id].status, "released", id);
    assert.deepEqual(Object.keys(versions(id)).sort(), Object.keys(want).sort(), `${id} platforms`);
    for (const [p, v] of Object.entries(want)) assert.ok(num(versions(id)[p]) >= num(v), `${id} ${p} ${versions(id)[p]} >= ${v}`);
    for (const b of Object.values(apps[id].builds)) {
      assert.match(b.url, new RegExp(`^https://github\\.com/kslabs-apps/${id}/releases/download/`));
      assert.match(b.sums, /\/SHA256SUMS$/);
      assert.match(b.notes, new RegExp(`^https://github\\.com/kslabs-apps/${id}/releases/tag/`));
    }
    assert.ok(apps[id].history.length >= 1, `${id} history`);
  }
  for (const a of Object.values(apps)) if (a.status === "coming-soon") assert.equal(a.builds, undefined, `${a.id}: no download before a release`);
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
  const pageNoLd = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "");
  const hosts = new Set([...(pageNoLd + read("site/app.js")).matchAll(/https?:\/\/([\w.-]+)/g)].map((m) => m[1]));
  for (const h of hosts) assert.ok(["kslabs-apps.github.io", "github.com", "api.github.com", "www.linkedin.com"].includes(h), `unexpected host ${h}`);
  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  const ldHosts = new Set([...ldBlocks.matchAll(/https?:\/\/([\w.-]+)/g)].map((m) => m[1]));
  for (const h of ldHosts) assert.ok(["kslabs-apps.github.io", "github.com", "www.linkedin.com", "schema.org", "opensource.org"].includes(h), `unexpected JSON-LD host ${h}`);
});

test("the workflow publishes on a push to main (site paths), on app-released, and by hand, never on a timer", () => {
  const y = read(".github/workflows/pages.yml").split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
  const on = y.slice(y.indexOf("\non:") + 4, y.indexOf("\npermissions:"));
  assert.match(on, /\n  push:\n    branches: \[main\]\n    paths: \["site\/\*\*", "\.github\/workflows\/pages\.yml", "\.github\/scripts\/collect-apps\.mjs", "\.github\/scripts\/render-static\.mjs"\]/);
  assert.doesNotMatch(on, /schedule|cron/, "a release tells the page; there are no timed runs");
  assert.match(on, /\n  repository_dispatch:\n    types: \[app-released\]/);
  assert.match(on, /\n  workflow_dispatch:/);
  assert.doesNotMatch(on, /pull_request/);
});

test("the top bar has two labelled dropdowns: Theme (System, Light, Dark) and Language (real languages only)", () => {
  const html = read("site/index.html"), js = read("site/app.js");
  const options = (id) => [...html.slice(html.indexOf(`<select id="${id}">`), html.indexOf("</select>", html.indexOf(`<select id="${id}">`))).matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(options("lang-select"), ["en", "hi"], "no 'same as system' language");
  assert.deepEqual(options("theme-select"), ["system", "light", "dark"]);
  assert.match(html, /<label for="lang-select" class="lang-label" data-t="nav.language">Language<\/label>/);
  assert.match(html, /<label for="theme-select" class="lang-label" data-t="theme.label">Theme<\/label>/);
  assert.doesNotMatch(html, /data-theme-choice|lang\.system/);
  const en = json("site/lang/en.json"), hi = json("site/lang/hi.json");
  assert.equal(hi["nav.language"], "भाषा");
  assert.equal(hi["theme.label"], "थीम");
  assert.deepEqual(["theme.system", "theme.light", "theme.dark"].map((k) => hi[k]), ["सिस्टम", "लाइट", "डार्क"]);
  assert.deepEqual(["theme.system", "theme.light", "theme.dark"].map((k) => en[k]), ["System", "Light", "Dark"]);
  assert.ok(!("lang.system" in en) && !("lang.system" in hi));
  // First visit: the browser's language decides once, then the choice is remembered.
  assert.match(js, /function savedLanguage\(\)[^]*?saveLanguage\(chosen\)/);
});

test("the store: Browse apps opens it, deep links work, search and filters exist, the app sheet is a dialog", () => {
  const html = read("site/index.html"), js = read("site/app.js");
  assert.match(html, /<a class="btn" href="#store"><span data-icon="store"><\/span><span data-t="hero.cta">Browse apps<\/span><\/a>/);
  assert.match(html, /<input id="store-search" type="search"/);
  assert.match(html, /id="pillar-filter"/);
  assert.match(html, /id="platform-filter"/);
  assert.match(html, /<dialog id="app-dialog"/);
  assert.match(html, /id="home-apps"/, "the landing page shows the apps");
  for (const route of ['id === "store"', 'id.startsWith("pillar-")', "openSheet(app)"]) assert.ok(js.includes(route), route);
  assert.match(read("site/theme-init.js"), /classList\.add\("at-store"\)/, "a store link shows the store from the first paint");
});

test("KS Labs Play Store revamp: Browse toggle, direct section hashes, Available now filter, ownPlatform first, and fallback hero", () => {
  const html = read("site/index.html"), js = read("site/app.js"), css = read("site/style.css");
  const en = json("site/lang/en.json"), hi = json("site/lang/hi.json");

  // Browse Apps toggle in sticky header + KS Labs Play Store branding
  assert.match(html, /<a class="browse-toggle" id="browse-toggle" href="#store" role="switch" aria-checked="false">/);
  assert.match(js, /getElementById\("browse-toggle"\)/);
  assert.equal(en["store.title"], "KS Labs Play Store");
  assert.equal(hi["store.title"], "KS Labs प्ले स्टोर");

  // Hero fallback text and status/trust strip present before hydration
  assert.match(html, /<p class="lead" data-t="hero\.lead">KS Labs makes fast, private, offline-first apps/);
  assert.match(html, /<p class="hero-meta" id="hero-meta">5 released · 11 apps · Zero ads · Offline-first · MIT · SHA-256<\/p>/);
  assert.match(js, /function drawHeroMeta\(\)/);

  // Direct section hashes (#devtools, #media-home, #personal-privacy, #offline-games) and #pillar- alias + prevHash history restore
  for (const id of PILLARS) assert.ok(read("site/apps.json").includes(`"id": "${id}"`), id);
  assert.match(js, /state\.groups\.some\(\(g\) => g\.id === id\)/);
  assert.match(js, /id\.startsWith\("pillar-"\)/);
  assert.match(js, /location\.hash = targetHash/);
  assert.match(js, /state\.prevHash/);
  assert.match(js, /openedInSession/);
  assert.match(js, /history\.back\(\)/);

  // Available now toggle filter (state.filter.released)
  assert.match(html, /id="available-filter"[^>]*data-filter="released"/);
  assert.match(js, /released:\s*false/);
  assert.match(js, /if \(released && statusOf\(app\) === "coming-soon"\) return false;/);
  assert.match(js, /group === "released"/);

  // ownPlatform() sorted first in versionPills + orderedPlatforms
  assert.match(js, /function orderedPlatforms\(app\)/);
  assert.match(js, /orderedPlatforms\(app\)\.map/);

  // New EN/HI keys present and non-empty
  for (const key of ["hero.meta", "pillars.summary", "store.groupAvailable", "store.title", "fresh.all"]) {
    assert.ok(typeof en[key] === "string" && en[key].trim().length > 0, `en: ${key}`);
    assert.ok(typeof hi[key] === "string" && hi[key].trim().length > 0, `hi: ${key}`);
  }

  // Visual CSS fixes: select double-arrow suppression, balanced home grid, card grid align-items, sheet bottom padding
  assert.match(css, /\.lang-select select::-ms-expand\s*\{\s*display:\s*none;\s*\}/);
  assert.match(css, /::picker-icon\s*\{\s*display:\s*none;\s*\}/);
  assert.match(css, /\.home-grid\s*\{[^}]*minmax\(min\(100%, 17\.5rem\), 1fr\)/);
  assert.match(css, /\.grid\s*\{[^}]*align-items:\s*start;/);
  assert.match(css, /\.sheet-body\s*\{[^}]*padding:\s*var\(--space-5\)\s+var\(--space-5\)\s+var\(--space-7\)/);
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
    assert.match(html, /<h4><a href="https:\/\/kslabs-apps\.github\.io\/agni-forge\/">Agni Forge<\/a><\/h4>[^]*?Platforms: macOS, Windows \(Beta\)\. Released\./);
    assert.match(html, /<a href="https:\/\/github\.com\/kslabs-apps\/agni-forge\/releases">Download Agni Forge<\/a>/);
    assert.match(html, /<h4><a href="https:\/\/kslabs-apps\.github\.io\/potli-zip\/">Potli Zip<\/a><\/h4>[^]*?Coming soon\.[^]*?No release yet/);
    assert.doesNotMatch(html, /potli-zip\/releases|Download Potli Zip|karya-code\/releases/);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    const org = ld["@graph"].find((n) => n["@type"] === "Organization");
    assert.deepEqual(org.sameAs, ["https://github.com/kslabs-apps", "https://www.linkedin.com/in/ks-kumarsumit/"]);
    assert.equal(org.founder.url, "https://github.com/kumasumit");
    assert.deepEqual(org.founder.sameAs, ["https://github.com/kumasumit", "https://www.linkedin.com/in/ks-kumarsumit/"]);
    const sw = ld["@graph"].find((n) => n["@type"] === "ItemList").itemListElement.map((i) => i.item);
    assert.ok(sw.find((a) => a.name === "Agni Forge").downloadUrl);
    assert.equal(sw.find((a) => a.name === "Potli Zip").downloadUrl, undefined);
    assert.equal(sw.find((a) => a.name === "Karya Code").downloadUrl, undefined);
    assert.match(html, /<link rel="canonical" href="https:\/\/kslabs-apps\.github\.io\/">/);
    assert.match(html, /<meta property="og:image" content="https:\/\/kslabs-apps\.github\.io\/icons\/og-card\.png">/);
    assert.doesNotMatch(html, /twitter:(?:site|creator)/i);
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

const runCollect = (file, api, env = {}) => new Promise((resolve) => {
  const child = spawn(process.execPath, [COLLECT, file], { env: { ...process.env, KS_GITHUB_API: api, ...env }, stdio: ["ignore", "pipe", "pipe"] });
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

// ---- the store's data: per-platform builds from plain and platform tags -------------------------------------------------------
const asset = (repo, tag, name, size = 1000) => ({ name, size, browser_download_url: `https://github.com/kslabs-apps/${repo}/releases/download/${tag}/${name}` });
const release = (repo, tag, names, extra = {}) => ({ tag_name: tag, draft: false, prerelease: false, published_at: extra.date || "2026-12-18T00:00:00Z",
  html_url: `https://github.com/kslabs-apps/${repo}/releases/tag/${tag}`, assets: [...names.map((n) => asset(repo, tag, n)), asset(repo, tag, "SHA256SUMS", 10)], ...extra });

test("platform tags and asset names map to the right platform", () => {
  assert.equal(tagPlatform("android-v1.5.0"), "android");
  assert.equal(tagPlatform("google-tv-v1.2.0"), "google-tv");
  assert.equal(tagPlatform("mac-v1.6.0"), "macos");
  assert.equal(tagPlatform("windows-v1.6.0"), "windows");
  assert.equal(tagPlatform("chrome-v0.1.0"), "chrome");
  assert.equal(tagPlatform("v1.17.1"), null);
  assert.equal(platformOfAsset("ks-jaiplayer-v1.17.1-google-tv.apk", "jaiplayer"), "google-tv");
  assert.equal(platformOfAsset("ks-jaiplayer-v1.17.1.apk", "jaiplayer"), "android");
  assert.equal(platformOfAsset("app.apk", "sushma-tv", ["google-tv"]), "google-tv", "a TV-only app's APK is its TV build");
  assert.equal(platformOfAsset("x-macos-arm64.dmg", "x"), "macos");
  assert.equal(platformOfAsset("x-macos-x64.dmg", "x"), null, "Apple silicon only");
  assert.equal(platformOfAsset("x-windows-x64.msi", "x"), "windows");
  assert.equal(platformOfAsset("SHA256SUMS", "x"), null);
  assert.equal(platformOfAsset("download-baseline.json", "x"), null);
});

test("each platform gets its newest build: a platform tag updates only its platform, a plain tag every platform it holds", () => {
  const app = { repo: "kslabs-apps/jaiplayer", platforms: ["android", "google-tv", "windows", "macos"] };
  const { builds, history } = summarizeReleases([
    release("jaiplayer", "v1.17.1", ["j-v1.17.1.apk", "j-v1.17.1-google-tv.apk", "j-v1.17.1-macos-arm64.dmg", "j-v1.17.1-windows-x64.msi"], { date: "2026-12-17T00:00:00Z" }),
    release("jaiplayer", "android-v1.18.0", ["j-v1.18.0.apk", "j-v1.18.0-macos-arm64.dmg"], { date: "2026-12-18T00:00:00Z" }), // the .dmg is not Android's: ignored
    { ...release("jaiplayer", "v2.0.0", ["j-v2.0.0.apk"]), draft: true },
  ], app);
  assert.deepEqual(Object.fromEntries(Object.entries(builds).map(([p, b]) => [p, b.tag])),
    { android: "android-v1.18.0", "google-tv": "v1.17.1", windows: "v1.17.1", macos: "v1.17.1" });
  assert.equal(builds.android.version, "1.18.0");
  assert.equal(builds.android.url, "https://github.com/kslabs-apps/jaiplayer/releases/download/android-v1.18.0/j-v1.18.0.apk");
  assert.equal(builds.android.sums, "https://github.com/kslabs-apps/jaiplayer/releases/download/android-v1.18.0/SHA256SUMS");
  assert.equal(builds.macos.notes, "https://github.com/kslabs-apps/jaiplayer/releases/tag/v1.17.1");
  assert.deepEqual(history.map((h) => h.tag), ["android-v1.18.0", "v1.17.1"]);
  assert.deepEqual(history[0].platforms, ["android"]);
});

test("collect-apps: a new repository with a card joins the store with its builds; registry names and pillars win over old cards", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kslabs-collect-store-"));
  const card = (name, extra = {}) => ({ name, group: "devtools", icon: "x", platforms: ["android"], tagline: { en: "t", hi: "t" }, ...extra });
  const api = await stubApi([
    { name: "kiran-beam", card: card("KS Beam", { group: "media" }), releases: [] },
    { name: "sushma-tv", card: card("KS TV Launcher", { group: "media", platforms: ["google-tv"] }), releases: [] },
    { name: "kavach-vault", card: card("Kavach Vault", { group: "personal" }), releases: [release("kavach-vault", "android-v1.5.0", ["ks-vault-v1.5.0.apk"])] },
    { name: "karya-code", card: card("Karya Code", { tagline: { en: "Karya Code (offline, privacy-first).", hi: "Karya Code (ऑफ़लाइन और प्राइवेसी-प्रथम)।" } }), releases: [] },
    { name: "naya-app", card: card("Naya App", { group: "games" }), releases: [release("naya-app", "v0.1.0", ["naya-v0.1.0.apk"])] },
    { name: "ks-utility", releases: [release("ks-utility", "v9.9.9", ["x.apk"])] }, // no card: not an app
  ]);
  try {
    const file = join(dir, "apps.json");
    const registry = join(dir, "suite-registry.json");
    writeFileSync(registry, JSON.stringify({ apps: [
      { repo: "kslabs-apps/kiran-beam", name: "Kiran Beam" }, { repo: "kslabs-apps/sushma-tv", name: "Sushma TV" },
      { repo: "kslabs-apps/karya-code", name: "Karya Code", state: "planned" }, { repo: "kslabs-apps/naya-app", name: "Naya App", state: "planned" } ] }));
    writeFileSync(file, JSON.stringify({
      groups: ["devtools", "media-home", "personal-privacy", "offline-games"].map((id) => ({ id, title: { en: id, hi: id } })),
      apps: [entry("kiran-beam", { name: "Kiran Beam", group: "media-home", status: "coming-soon" }),
        entry("karya-code", { name: "Karya Code", status: "coming-soon", planned: true, tagline: { en: "Real tagline", hi: "असली" } })],
    }));
    const { code, out } = await runCollect(file, api.url, { KS_REGISTRY: registry });
    assert.equal(code, 0, out);
    const data = JSON.parse(readFileSync(file, "utf8"));
    const apps = Object.fromEntries(data.apps.map((a) => [a.id, a]));
    assert.deepEqual(Object.keys(apps), ["kiran-beam", "karya-code", "sushma-tv", "kavach-vault", "naya-app"], "new apps join after the known ones; ks-utility has no card");
    assert.equal(apps["kiran-beam"].name, "Kiran Beam");
    assert.equal(apps["sushma-tv"].name, "Sushma TV");
    assert.doesNotMatch(JSON.stringify(data), /KS Beam|KS TV Launcher/);
    assert.equal(apps["kiran-beam"].group, "media-home");
    assert.equal(apps["kavach-vault"].group, "personal-privacy");
    assert.equal(apps["naya-app"].group, "offline-games");
    assert.equal(apps["karya-code"].tagline.en, "Real tagline", "a placeholder card tagline keeps the entry's");
    assert.equal(apps["karya-code"].planned, true, "planned in the registry, no release: in development");
    assert.equal(apps["naya-app"].planned, undefined, "planned in the registry, but released: no longer in development");
    assert.equal(apps["naya-app"].status, "released");
    assert.equal(apps["naya-app"].builds.android.version, "0.1.0");
    assert.equal(apps["kavach-vault"].builds.android.tag, "android-v1.5.0");
    assert.match(apps["kavach-vault"].builds.android.url, /\/android-v1\.5\.0\/ks-vault-v1\.5\.0\.apk$/);
    assert.equal(apps["kiran-beam"].builds, undefined);
    assert.ok(data.updated, "a changed list carries the time it changed");
  } finally { api.close(); rmSync(dir, { recursive: true, force: true }); }
});

test("render-static lists released apps first, with each platform's exact download, release notes and SHA256SUMS", () => {
  const dir = mkdtempSync(join(tmpdir(), "kslabs-render-store-"));
  try {
    mkdirSync(join(dir, "lang"));
    const builds = { android: { version: "1.17.1", tag: "v1.17.1", url: "https://github.com/kslabs-apps/jaiplayer/releases/download/v1.17.1/j.apk",
      notes: "https://github.com/kslabs-apps/jaiplayer/releases/tag/v1.17.1", sums: "https://github.com/kslabs-apps/jaiplayer/releases/download/v1.17.1/SHA256SUMS" } };
    writeFileSync(join(dir, "apps.json"), JSON.stringify({
      groups: [{ id: "media-home", title: { en: "Google TV and media", hi: "m" } }],
      apps: [entry("kiran-beam", { name: "Kiran Beam", group: "media-home", status: "coming-soon" }), entry("jaiplayer", { name: "JaiPlayer", group: "media-home", platforms: ["android"], builds })],
    }));
    writeFileSync(join(dir, "lang/en.json"), "{}");
    writeFileSync(join(dir, "index.html"), read("site/index.html"));
    const res = spawnSync(process.execPath, [RENDER, dir], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    const html = readFileSync(join(dir, "index.html"), "utf8");
    assert.ok(html.indexOf(">JaiPlayer</a></h4>") < html.indexOf(">Kiran Beam</a></h4>"), "released first");
    assert.match(html, /<a href="https:\/\/github\.com\/kslabs-apps\/jaiplayer\/releases\/download\/v1\.17\.1\/j\.apk">Download JaiPlayer 1\.17\.1 for Android<\/a>/);
    assert.match(html, />Release notes<\/a>[^]*?>SHA256SUMS<\/a>/);
    assert.match(html, /Version 1\.17\.1\. Google TV and media\./);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    const jai = ld["@graph"].find((n) => n["@type"] === "ItemList").itemListElement.map((i) => i.item).find((a) => a.name === "JaiPlayer");
    assert.equal(jai.softwareVersion, "1.17.1");
    assert.deepEqual(jai.downloadUrl, [builds.android.url]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("summarizeReleases skips withdrawn releases for builds while keeping them marked in history", () => {
  const app = { repo: "kslabs-apps/kiran-beam", platforms: ["macos", "windows"] };
  const { builds, history } = summarizeReleases([
    release("kiran-beam", "mac-v1.9.0", ["b-v1.9.0-macos-arm64.dmg"], { body: "Broken\n\n<!-- ks-withdrawn -->" }),
    release("kiran-beam", "v1.8.1", ["b-v1.8.1-macos-arm64.dmg", "b-v1.8.1-windows-x64.msi"]),
  ], app);
  assert.equal(builds.macos.tag, "v1.8.1");
  assert.equal(builds.windows.tag, "v1.8.1");
  assert.equal(history[0].tag, "mac-v1.9.0");
  assert.equal(history[0].withdrawn, true);
  assert.equal(history[1].withdrawn, undefined);
});
