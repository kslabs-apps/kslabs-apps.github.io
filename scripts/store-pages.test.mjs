// node --test scripts/store-pages.test.mjs
// The KS Labs Store's pages, written by .github/scripts/render-static.mjs from site/apps.json, site/updates.json and the texts in
// .github/scripts/store-data.mjs. What only a browser shows (clicks, sizes, contrast): scripts/site-browser-check.mjs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { compareVersions, formatBytes, PAGE, renderSite, storeApps } from "../.github/scripts/render-static.mjs";
import { APPS, DEV, HELP, UI } from "../.github/scripts/store-data.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), SITE = join(ROOT, "site");
const read = (f) => readFileSync(join(ROOT, f), "utf8"), json = (f) => JSON.parse(read(f));
const registry = json("site/apps.json"), updates = json("site/updates.json");
const { files, shown } = renderSite(registry, updates, SITE);
const pages = Object.entries(files).filter(([p, t]) => p.endsWith(".html") && !t.includes("http-equiv=\"refresh\""));
const ld = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])["@graph"];
const clone = (o) => JSON.parse(JSON.stringify(o));
const text = (html) => html.replace(/<(script|svg|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");

test("every list, app and help page exists in English and Hindi, each below 200 KB, and the old addresses lead on", () => {
  for (const base of ["", "hi/"]) for (const p of ["", "tv/", "windows/", "mac/", "help/", ...shown.map((a) => `${a.slug}/`)]) {
    const html = files[`${base}${p}index.html`];
    assert.ok(html, base + p);
    assert.ok(Buffer.byteLength(html) < 200_000, `${base}${p} is ${Buffer.byteLength(html)} bytes`);
    assert.match(html, base ? /<html lang="hi"/ : /<html lang="en"/);
    assert.ok(html.includes(`<link rel="canonical" href="${PAGE}${base}${p}">`), `canonical ${base}${p}`);
    for (const [l, b] of [["en", ""], ["hi", "hi/"], ["x-default", ""]]) assert.ok(html.includes(`hreflang="${l}" href="${PAGE}${b}${p}"`), `${l} address on ${base}${p}`);
    assert.equal(html.match(/<h1/g)?.length, 1, `one main heading on ${base}${p}`);
  }
  assert.ok(files["404.html"]);
  for (const [from, to] of [["ludo", "pachisi-ludo"], ["griha", "griha-hub"], ["jai-player", "jaiplayer"]]) assert.match(files[`${from}/index.html`], new RegExp(`/${to}/`));
  const sitemap = files["sitemap.xml"];
  assert.doesNotMatch(sitemap, /\/(ludo|griha|jai-player)\/</, "redirects are not in the sitemap");
  assert.equal(sitemap.match(/<loc>/g).length, 2 * (5 + shown.length));
});

// issue: KS-004
test("each device lists all of its apps; an app without a release says Coming soon and has no download", () => {
  const ids = (p) => [...files[p].matchAll(/<(?:div|article|li)[^>]* data-a="([\w-]+)"/g)].map((m) => m[1]);
  for (const [d, , , , platform] of DEV) {
    const want = registry.apps.filter((a) => a.platforms.includes(platform) && shown.some((s) => s.slug === a.id)).map((a) => shown.find((s) => s.slug === a.id).id).sort();
    for (const base of ["", "hi/"]) assert.deepEqual(ids(`${base}${d === "android" ? "" : `${d}/`}index.html`).sort(), want, `${base}${d}`);
  }
  assert.ok(ids("tv/index.html").includes("sushma"));
  for (const a of shown.filter((y) => y.soon)) {
    for (const base of ["", "hi/"]) assert.doesNotMatch(files[`${base}${a.slug}/index.html`], /releases\/download|SHA-256/, a.slug);
    assert.ok(text(files[`${a.slug}/index.html`]).includes(UI.soon[0]));
  }
});

test("no drift: every version, link, size and hash on the pages is the one in updates.json, and apps.json is never ahead of it", () => {
  for (const app of registry.apps) {
    const entry = updates.apps[app.id];
    assert.equal(!!entry, !!app.builds, `${app.id}: released in both files or in none`);
    if (!entry) continue;
    const program = entry.app ?? entry.client;
    for (const [platform, b] of Object.entries(app.builds)) {
      const u = platform === "chrome" ? entry.extension : program[platform];
      assert.ok(u, `${app.id} ${platform} is missing in updates.json`);
      // the deploy commits updates.json only, so it may be newer than the committed apps.json, never older
      assert.ok(compareVersions(u.version, b.version) >= 0, `${app.id} ${platform}: updates.json ${u.version}, apps.json ${b.version}`);
      assert.ok(u.size > 0 && /^[0-9a-f]{64}$/.test(u.sha256), `${app.id} ${platform} size and hash`);
    }
    const page = files[`${app.id}/index.html`];
    if (!shown.some((s) => s.slug === app.id)) continue;
    for (const u of [...Object.values(program), ...Object.values(entry.server ?? {})]) {
      for (const base of ["", "hi/"]) assert.ok(files[`${base}${app.id}/index.html`].includes(`https://github.com/${app.repo}/releases/download/${u.tag}/${u.asset}`), `${app.id} links ${u.asset}`);
      assert.ok(page.includes(u.sha256), `${app.id} shows the hash of ${u.asset}`);
      assert.ok(page.includes(formatBytes(u.size)), `${app.id} shows ${formatBytes(u.size)}`);
    }
    const files2 = [...page.matchAll(/releases\/download\/([^"]+)"/g)].map((m) => m[1]), known = [...Object.values(program), ...Object.values(entry.server ?? {}), entry.extension].filter(Boolean).map((u) => `${u.tag}/${u.asset}`);
    for (const f of files2) assert.ok(known.includes(decodeURIComponent(f)), `${app.id} links ${f}`);
  }
});

test("a new release changes the pages without any edit: version, download, and the old news goes", () => {
  const u = clone(updates);
  Object.assign(u.apps["pachisi-ludo"].app.android, { version: "9.1.0", tag: "v9.1.0", asset: "ludo-9.1.0.apk", size: 12_345_678, sha256: "c".repeat(64) });
  const page = renderSite(registry, u, SITE).files["pachisi-ludo/index.html"];
  assert.match(page, /releases\/download\/v9\.1\.0\/ludo-9\.1\.0\.apk/);
  assert.match(text(page), /9\.1\.0/);
  assert.match(text(page), /12 MB/);
  assert.ok(!page.includes(updates.apps["pachisi-ludo"].app.android.version));
  assert.ok(text(files["pachisi-ludo/index.html"]).includes(UI.news[0]) && !text(page).includes(UI.news[0]), "news of another version is not shown");
});

test("Kosh Explorer waits for its 0.1.2 release and then appears by itself", () => {
  const at = (version) => { const u = clone(updates), r = clone(registry); for (const p of Object.values(u.apps["kosh-explorer"].app)) p.version = version; return storeApps(r, u); };
  assert.ok(at("0.1.1").held.some((a) => a.slug === "kosh-explorer"));
  assert.ok(at("0.1.2").shown.some((a) => a.slug === "kosh-explorer"));
});

test("sizes are decimal megabytes, versions are compared by number", () => {
  assert.equal(formatBytes(7_900_000), "7.9 MB");
  assert.equal(formatBytes(94_200_000), "94 MB");
  assert.ok(compareVersions("1.10.0", "1.9.9") > 0 && compareVersions("1.2.0", "1.2.0") === 0);
});

test("every text is there in both languages, and the pages hold no placeholder", () => {
  const pairs = [], walk = (o, at) => {
    if (Array.isArray(o) && o.length === 2 && o.every((y) => typeof y === "string") && /[A-Za-z]{3}/.test(o[0])) pairs.push([at, o]);
    else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (k !== "pics") walk(v, `${at}.${k}`);
  };
  walk(UI, "UI"); walk(HELP, "HELP");
  for (const a of APPS) for (const k of ["name", "pitch", "short", "title"]) assert.ok(a[k][0].trim() && /[\u0900-\u097F]/.test(a[k][1]), `${a.slug} ${k}`);
  for (const [at, [, hi]] of pairs) assert.ok(hi.trim(), `${at} has no Hindi`);
  for (const [p, html] of pages) assert.doesNotMatch(html, /\bundefined\b|\[object Object\]|\bNaN\b|\{\w+\}</, p);
});

test("the pages load only their own files, allow no inline script or style, and link only GitHub and LinkedIn", () => {
  for (const [p, html] of pages) {
    const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)?.[1] ?? "";
    assert.match(csp, /default-src 'self'/, p);
    assert.doesNotMatch(csp, /unsafe|https?:|\*/, p);
    assert.doesNotMatch(html, / style="| on\w+="|<style/, p);
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)) assert.match(m[1], /type="application\/(ld\+)?json"/, `${p}: inline script`);
    assert.doesNotMatch(html, /<(?:script|img)\b[^>]*\bsrc="(?!\/)/, `${p}: a picture or script from elsewhere`);
    const hosts = new Set([...html.replace(/<script type="application\/ld\+json">.*?<\/script>/s, "").matchAll(/https?:\/\/([\w.-]+)/g)].map((m) => m[1]));
    for (const h of hosts) assert.ok(["kslabs-apps.github.io", "github.com", "www.linkedin.com"].includes(h), `${p}: ${h}`);
    for (const m of html.matchAll(/<a [^>]*target="_blank"[^>]*>/g)) assert.match(m[0], /rel="noopener"/, p);
  }
  // D60: no X/Twitter; the owner's rules for the store: its own name, no side-loading shops
  for (const f of ["site/app.js", "site/init.js", "site/scene.js", "site/style.css", "site/apps.json", ".github/scripts/render-static.mjs", ".github/scripts/store-data.mjs"]) {
    assert.doesNotMatch(read(f), /(?:\/\/|www\.)(?:x|twitter)\.com|twitter:(?:site|creator)|obtainium|f-droid|KS Labs Play Store|प्ले स्टोर/i, f);
  }
  for (const [p, html] of pages) assert.ok(text(html).includes(p.startsWith("hi/") ? UI.own[1] : "This is our own store. It isn't part of Google Play."), p);
});

test("every file a page names exists: pictures with their real size, below 150 KB, scripts with the deploy's stamp", () => {
  const seen = new Set();
  for (const [p, html] of pages) {
    for (const m of html.matchAll(/<img [^>]*>/g)) {
      const src = m[0].match(/src="([^"?]+)/)?.[1];
      if (!src) { assert.equal(m[0], '<img alt="">', `${p}: only the big-picture window starts empty`); continue; }
      assert.match(m[0], / width="\d+"/, `${p} ${src}`);
      assert.match(m[0], / height="\d+"/, `${p} ${src}`);
      assert.match(m[0], / alt="/, `${p} ${src}`);
    }
    for (const m of html.matchAll(/(?:src|href)="(\/[\w/-]+\.\w+)(\?[^"]*)?"/g)) {
      seen.add(m[1]);
      if (/\.(js|css)$/.test(m[1])) assert.equal(m[2], "?v=__VERSION__", `${p} ${m[1]}`);
    }
    const og = html.match(/og:image" content="https:\/\/kslabs-apps\.github\.io(\/[^"]+\.jpg)"/);
    if (p !== "404.html") { assert.ok(og, `${p} has a picture for shared links`); seen.add(og[1]); }
  }
  for (const f of seen) assert.ok(existsSync(join(SITE, f)), `${f} is missing`);
  for (const dir of ["shots", "icons/apps", "icons/og"]) for (const f of readdirSync(join(SITE, dir))) assert.ok(statSync(join(SITE, dir, f)).size < 150_000, `${dir}/${f} is above 150 KB`);
});

test("search engines read who made it and what each app is", () => {
  for (const a of shown) for (const base of ["", "hi/"]) {
    const graph = ld(files[`${base}${a.slug}/index.html`]), org = graph.find((n) => n["@type"] === "Organization"), app = graph.find((n) => /SoftwareApplication|VideoGame/.test(n["@type"]));
    assert.deepEqual(org.sameAs, ["https://github.com/kslabs-apps", "https://www.linkedin.com/in/ks-kumarsumit/"]);
    assert.equal(org.founder.url, "https://github.com/kumasumit");
    assert.equal(app.offers?.price, a.soon ? undefined : "0", a.slug);
    assert.equal(!!app.downloadUrl, !a.soon, `${a.slug} download`);
  }
  assert.ok(ld(files["pachisi-ludo/index.html"]).some((n) => String(n["@type"]).includes("VideoGame")));
  for (const a of shown) assert.ok(files["llms.txt"].includes(`/${a.slug}/`) || files["llms.txt"].includes(a.repo), `llms.txt ${a.slug}`);
  assert.match(files["robots.txt"], /^User-agent: \*\nAllow: \/\n\nSitemap: https:\/\/kslabs-apps\.github\.io\/sitemap\.xml\n$/);
});

test("the search finds apps by other names, spellings, Hindi and the apps people come from", () => {
  const js = read("site/app.js"), ctx = {};
  vm.runInNewContext(`${js.slice(js.indexOf("// ---- search"), js.indexOf("// ---- end of search ----"))}\nthis.match = ksMatch;`, ctx);
  const data = JSON.parse(files["index.html"].match(/<script type="application\/json" id="ks-data">(.*?)<\/script>/s)[1]), list = Array.isArray(data) ? data : data.apps;
  for (const [q, slug] of [["jabler", "jaiplayer"], ["jai player", "jaiplayer"], ["vlc", "jaiplayer"], ["iina", "jaiplayer"], ["griha", "griha-hub"], ["jellyfin", "griha-hub"], ["plex", "griha-hub"],
    ["ks ludo", "pachisi-ludo"], ["लूडो", "pachisi-ludo"], ["easy hisab", "dhan-khata"], ["gist money", "dhan-khata"], ["किरण", "kiran-beam"], ["terminal", "agni-forge"]]) {
    assert.ok(ctx.match(list.find((a) => a.slug === slug).words, q), `"${q}" finds ${slug}`);
  }
  assert.equal(list.filter((a) => ctx.match(a.words, "zzz")).length, 0);
});

test("the menus are the browser's own: language and theme, each with System default", () => {
  for (const p of ["index.html", "hi/index.html"]) {
    const L = p.startsWith("hi") ? 1 : 0, options = (id) => [...files[p].match(new RegExp(`<select[^>]*id="${id}"[^>]*>(.*?)</select>`, "s"))[1].matchAll(/<option value="(\w+)"/g)].map((m) => m[1]);
    assert.deepEqual(options("lang"), ["system", "en", "hi"]);
    assert.deepEqual(options("theme"), ["system", "light", "dark"]);
    assert.ok(files[p].includes(UI.language[L]) && files[p].includes(UI.theme[L]));
  }
});

test("the command the workflow runs writes the same pages; the manifest names an existing icon", () => {
  const dir = mkdtempSync(join(tmpdir(), "ks-store-pages-"));
  try {
    for (const f of ["apps.json", "updates.json", "icons", "shots"]) cpSync(join(SITE, f), join(dir, f), { recursive: true });
    const res = spawnSync(process.execPath, [join(ROOT, ".github/scripts/render-static.mjs"), dir], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    for (const [p, html] of Object.entries(files)) assert.equal(readFileSync(join(dir, p), "utf8"), html, p);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const manifest = json("site/manifest.webmanifest");
  assert.equal(manifest.name, "KS Labs Apps");
  assert.ok(existsSync(join(SITE, manifest.icons[0].src)));
  assert.ok(files["index.html"].includes('rel="manifest"'));
});

test("an app that gets its Google Play address leads there, and keeps the APK as the second way", () => {
  const ludo = APPS.find((a) => a.slug === "pachisi-ludo"), before = ludo.playUrl, url = "https://play.google.com/store/apps/details?id=com.ks.ludo";
  ludo.playUrl = url;
  try {
    const page = renderSite(registry, updates, SITE).files["pachisi-ludo/index.html"];
    assert.ok(page.indexOf(url) > 0 && page.indexOf(url) < page.indexOf(`href="https://github.com/kslabs-apps/pachisi-ludo/releases/download/`));
  } finally { if (before) ludo.playUrl = before; else delete ludo.playUrl; }
});
