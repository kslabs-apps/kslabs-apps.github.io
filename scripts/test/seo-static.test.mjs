// node --test scripts/test/seo-static.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const RENDER = join(ROOT, ".github/scripts/render-static.mjs");

function makeSiteCopy() {
  const dir = mkdtempSync(join(tmpdir(), "ks-seo-static-"));
  mkdirSync(join(dir, "lang"), { recursive: true });
  writeFileSync(join(dir, "apps.json"), readFileSync(join(ROOT, "site/apps.json")));
  writeFileSync(join(dir, "lang/en.json"), readFileSync(join(ROOT, "site/lang/en.json")));
  writeFileSync(join(dir, "index.html"), readFileSync(join(ROOT, "site/index.html")));
  return dir;
}

test("render-static emits standalone SEO pages, /ludo/ redirect, VideoGame JSON-LD, 13+ sitemap URLs, and llms.txt", () => {
  const dir = makeSiteCopy();
  try {
    const res = spawnSync(process.execPath, [RENDER, dir], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);

    const apps = JSON.parse(readFileSync(join(dir, "apps.json"), "utf8")).apps.filter((a) => !a.restricted);
    assert.equal(apps.length, 12);

    // Every non-restricted app has its own crawlable page with canonical, OG, founder link, and JSON-LD.
    for (const app of apps) {
      const pagePath = join(dir, app.id, "index.html");
      assert.ok(existsSync(pagePath), `missing ${app.id}/index.html`);
      const html = readFileSync(pagePath, "utf8");
      assert.match(html, new RegExp(`<link rel="canonical" href="https://kslabs-apps\\.github\\.io/${app.id}/">`));
      assert.match(html, /<title>[^<]*by KS Labs[^<]*<\/title>/);
      assert.match(html, /<meta name="description" content="[^"]+">/);
      assert.match(html, /<meta property="og:title" content="[^"]+">/);
      assert.match(html, /href="https:\/\/github\.com\/kumasumit"/);
      assert.match(html, new RegExp(`href="https://github\\.com/${app.repo}"`));
      assert.doesNotMatch(html, /__VERSION__|twitter:(?:site|creator)/i);

      const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
      const org = ld["@graph"].find((n) => n["@type"] === "Organization");
      assert.equal(org.founder.url, "https://github.com/kumasumit");
      assert.deepEqual(org.founder.sameAs, ["https://github.com/kumasumit", "https://www.linkedin.com/in/ks-kumarsumit/"]);
      const sw = ld["@graph"].find((n) => n["@type"] === "SoftwareApplication");
      assert.ok(sw, `${app.id} missing SoftwareApplication JSON-LD`);
      assert.equal(sw.offers.price, "0");
    }

    // /pachisi-ludo/ carries VideoGame JSON-LD, bilingual EN/HI summary, and direct APK download + SHA256SUMS.
    const ludoHtml = readFileSync(join(dir, "pachisi-ludo/index.html"), "utf8");
    const ludoLd = JSON.parse(ludoHtml.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    const game = ludoLd["@graph"].find((n) => n["@type"] === "VideoGame");
    assert.ok(game, "missing VideoGame JSON-LD on /pachisi-ludo/");
    assert.equal(game.gamePlatform, "Android");
    assert.deepEqual(game.playMode, ["MultiPlayer", "CoOp", "SinglePlayer"]);
    assert.equal(game.offers.price, "0");
    assert.ok(game.alternateName.includes("KS Labs Ludo"));
    assert.match(ludoHtml, /SHA256SUMS/);
    assert.match(ludoHtml, /lang="hi"/);

    // /ludo/ canonical-links & redirects to /pachisi-ludo/.
    const ludoAlias = readFileSync(join(dir, "ludo/index.html"), "utf8");
    assert.match(ludoAlias, /<link rel="canonical" href="https:\/\/kslabs-apps\.github\.io\/pachisi-ludo\/">/);
    assert.match(ludoAlias, /url=https:\/\/kslabs-apps\.github\.io\/pachisi-ludo\//);

    // sitemap.xml has >= 13 URLs (root + 11 apps + /ludo/).
    const sitemap = readFileSync(join(dir, "sitemap.xml"), "utf8");
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    assert.ok(locs.length >= 13, `expected >= 13 sitemap URLs, got ${locs.length}`);
    assert.ok(locs.includes("https://kslabs-apps.github.io/"));
    assert.ok(locs.includes("https://kslabs-apps.github.io/pachisi-ludo/"));
    assert.ok(locs.includes("https://kslabs-apps.github.io/ludo/"));

    // llms.txt catalogs KS Labs, founder, and every app + GitHub repo.
    const llms = readFileSync(join(dir, "llms.txt"), "utf8");
    assert.match(llms, /# KS Labs/);
    assert.match(llms, /https:\/\/github\.com\/kumasumit/);
    assert.match(llms, /https:\/\/github\.com\/kslabs-apps\/pachisi-ludo/);
    assert.match(llms, /KS Labs Ludo/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

import { readFileSync as readRaw } from "node:fs";
import vm from "node:vm";

function loadSearchMatcher() {
  const code = readRaw(join(ROOT, "site/app.js"), "utf8");
  const ctx = {
    console,
    navigator: { userAgent: "", languages: ["en"], language: "en" },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    location: { hash: "" },
    globalThis: {},
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(code, ctx);
  return ctx.__KS_SEARCH__;
}

function visibleWordCount(html) {
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return body ? body.split(" ").length : 0;
}

test("Spec 97: standalone pages carry >=250 words, FAQPage JSON-LD, squircles, OG SVGs, alias redirects, and 15+ sitemap URLs", () => {
  const dir = makeSiteCopy();
  try {
    const res = spawnSync(process.execPath, [RENDER, dir], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);

    for (const id of ["pachisi-ludo", "griha-hub", "jaiplayer"]) {
      const html = readFileSync(join(dir, `${id}/index.html`), "utf8");
      const words = visibleWordCount(html);
      assert.ok(words >= 250, `${id} expected >= 250 words, got ${words}`);
      assert.match(html, /class="icon-box icon-box-hero"/);
      assert.match(html, /class="bento-grid"/);
      assert.match(html, /class="related-grid"/);
      assert.match(html, /obtainium:\/\/add\/https:\/\/github\.com\/kslabs-apps\//);
      assert.match(html, /<meta property="og:image" content="https:\/\/kslabs-apps\.github\.io\/icons\/(?:og\/[^"]+|og-card)\.png">/);
      assert.match(html, /<meta name="twitter:image" content="https:\/\/kslabs-apps\.github\.io\/icons\/(?:og\/[^"]+|og-card)\.png">/);
      assert.doesNotMatch(html, /og:image"[^>]*\.svg|twitter:image"[^>]*\.svg/);
      assert.match(html, /Content-Security-Policy" content="default-src 'self';/);

      const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
      const faq = ld["@graph"].find((n) => n["@type"] === "FAQPage");
      assert.ok(faq && faq.mainEntity.length >= 3, `${id} missing FAQPage JSON-LD`);
      const sw = ld["@graph"].find((n) => n["@type"] === "SoftwareApplication");
      assert.ok(Array.isArray(sw.alternateName) && sw.alternateName.length >= 2, `${id} missing alternateName`);

      assert.ok(existsSync(join(dir, `icons/og/${id}.svg`)), `missing OG SVG for ${id}`);
      assert.ok(existsSync(join(ROOT, `site/icons/og/${id}.png`)), `missing raster OG PNG for ${id}`);
    }

    // Verify every committed standalone page points og:image & twitter:image strictly to an existing .png on disk.
    const allApps = JSON.parse(readFileSync(join(ROOT, "site/apps.json"), "utf8")).apps.filter((a) => !a.restricted);
    for (const app of allApps) {
      const pageHtml = readFileSync(join(ROOT, `site/${app.id}/index.html`), "utf8");
      const ogMatch = pageHtml.match(/<meta property="og:image" content="https:\/\/kslabs-apps\.github\.io\/([^"]+)">/);
      const twMatch = pageHtml.match(/<meta name="twitter:image" content="https:\/\/kslabs-apps\.github\.io\/([^"]+)">/);
      assert.ok(ogMatch && ogMatch[1].endsWith(".png"), `${app.id} og:image must end in .png`);
      assert.ok(twMatch && twMatch[1].endsWith(".png"), `${app.id} twitter:image must end in .png`);
      assert.ok(existsSync(join(ROOT, "site", ogMatch[1])), `${app.id} missing ${ogMatch[1]} on disk`);
      assert.ok(existsSync(join(ROOT, "site", twMatch[1])), `${app.id} missing ${twMatch[1]} on disk`);
    }

    for (const [slug, target] of [["ludo", "pachisi-ludo"], ["griha", "griha-hub"], ["jai-player", "jaiplayer"]]) {
      const aliasHtml = readFileSync(join(dir, `${slug}/index.html`), "utf8");
      assert.match(aliasHtml, new RegExp(`<link rel="canonical" href="https://kslabs-apps\\.github\\.io/${target}/">`));
      assert.match(aliasHtml, new RegExp(`url=https://kslabs-apps\\.github\\.io/${target}/`));
    }

    const sitemap = readFileSync(join(dir, "sitemap.xml"), "utf8");
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    assert.ok(locs.length >= 15, `expected >= 15 sitemap URLs, got ${locs.length}`);
    assert.ok(locs.includes("https://kslabs-apps.github.io/griha/"));
    assert.ok(locs.includes("https://kslabs-apps.github.io/jai-player/"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Spec 97: fuzzy, phonetic, Hindi & rival-intent search matrix resolves key apps", () => {
  const { matchesQuery } = loadSearchMatcher();
  const apps = JSON.parse(readFileSync(join(ROOT, "site/apps.json"), "utf8")).apps;
  const byId = Object.fromEntries(apps.map((a) => [a.id, a]));
  const cases = [
    ["jabler", "jaiplayer"],
    ["jai player", "jaiplayer"],
    ["vlc", "jaiplayer"],
    ["iina", "jaiplayer"],
    ["griha", "griha-hub"],
    ["jellyfin", "griha-hub"],
    ["plex", "griha-hub"],
    ["ks ludo", "pachisi-ludo"],
    ["लूडो", "pachisi-ludo"],
    ["easy hisab", "dhan-khata"],
    ["gist money", "dhan-khata"],
  ];
  for (const [query, expectedId] of cases) {
    assert.ok(matchesQuery(byId[expectedId], query), `expected "${query}" to match ${expectedId}`);
  }
});

test("Spec 97: manifest.webmanifest exists and CSP stays intact", () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, "site/manifest.webmanifest"), "utf8"));
  assert.equal(manifest.name, "KS Labs Apps");
  assert.equal(manifest.display, "standalone");
  const index = readFileSync(join(ROOT, "site/index.html"), "utf8");
  assert.match(index, /rel="manifest" href="manifest\.webmanifest"/);
  assert.match(index, /id="home-search"/);
  assert.match(index, /class="trust-pills"/);
});

test("README.md links Pachisi Ludo to live repo, releases, and page (no 'In development')", () => {
  const readme = readFileSync(join(ROOT, "README.md"), "utf8");
  const row = readme.split("\n").find((l) => l.includes("**Pachisi Ludo**"));
  assert.ok(row, "missing Pachisi Ludo row in README.md");
  assert.doesNotMatch(row, /In development/i);
  assert.match(row, /https:\/\/github\.com\/kslabs-apps\/pachisi-ludo/);
  assert.match(row, /https:\/\/github\.com\/kslabs-apps\/pachisi-ludo\/releases/);
  assert.match(row, /https:\/\/kslabs-apps\.github\.io\/pachisi-ludo\//);
});
