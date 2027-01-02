// Writes the KS Labs home page and store: one real HTML page per address, in English and in Hindi, complete without JavaScript.
//
//   /  /tv/  /windows/  /mac/  /help/  /<app>/      and the same under /hi/
//
// plus the redirects of old addresses, 404.html, sitemap.xml, robots.txt and llms.txt. All of it is git-ignored: the sources are
// site/apps.json (names, repositories, platforms), site/updates.json (versions, files, sizes, hashes; the one source, also read by
// the apps' updaters), store-data.mjs (all texts) and the files next to them in site/. site/app.js only adds comfort on top.
//
//   node .github/scripts/render-static.mjs [site dir]   (default: site)
//
// No dependencies; needs Node 20+.

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { APPS, CAT, DEV, HELP, QR, UI } from "./store-data.mjs";

export const PAGE = "https://kslabs-apps.github.io/";
export const ORG = "https://github.com/kslabs-apps";
export const FOUNDER_GITHUB = "https://github.com/kumasumit";
export const LINKEDIN = "https://www.linkedin.com/in/ks-kumarsumit/";
/** Old addresses and where they lead. */
export const ALIAS_REDIRECTS = { ludo: "pachisi-ludo", griha: "griha-hub", "jai-player": "jaiplayer" };
const CSP = "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ld = (o) => JSON.stringify(o).replace(/</g, "\\u003c");
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);

/** Decimal megabytes, as download pages and phones show them: 1.8 MB, 94 MB. */
export function formatBytes(n) {
  const mb = n / 1e6;
  return mb < 0.1 ? `${Math.max(1, Math.round(n / 1e3))} KB` : mb < 9.95 ? `${mb.toFixed(1)} MB` : `${Math.round(mb)} MB`;
}

/** < 0, 0 or > 0 for the versions a and b ("1.10.0" is newer than "1.9.9"). */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => String(v).split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

/** Width and height of a WebP file. */
export function webpSize(b) {
  const kind = b.toString("latin1", 12, 16);
  if (b.toString("latin1", 8, 12) !== "WEBP") throw new Error("not a WebP file");
  if (kind === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === "VP8L") { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

/** The store's apps with what updates.json and apps.json say about them; apps that still wait are in `held`. */
export function storeApps(registry, updates) {
  const shown = [], held = [];
  for (const app of APPS) {
    const entry = registry.apps.find((a) => a.id === app.slug);
    if (!entry) continue; // not in this workspace's list (or a test's small one)
    const files = updates.apps?.[app.slug] ?? {};
    const program = files.app ?? files.client ?? {};
    const link = (f) => f && { version: f.version, size: formatBytes(f.size), bytes: f.size, sha256: f.sha256, file: f.asset, url: `https://github.com/${entry.repo}/releases/download/${encodeURIComponent(f.tag)}/${encodeURIComponent(f.asset)}` };
    const get = {}, server = {}, devs = [];
    for (const [d, , , , platform] of DEV) {
      if (program[platform]) get[d] = link(program[platform]);
      if (files.server?.[platform]) server[d] = link(files.server[platform]);
      if (get[d] || (!Object.keys(program).length && entry.platforms.includes(platform))) devs.push(d);
    }
    const version = Object.values(get).map((f) => f.version).sort(compareVersions).at(-1) ?? null;
    const out = { ...app, repo: entry.repo, get, server, devs, version, soon: !version, extension: link(files.extension) };
    if (app.from && (!version || compareVersions(version, app.from) < 0)) held.push(out);
    else if (devs.length) shown.push(out);
  }
  return { shown, held };
}

// ---- small pieces ------------------------------------------------------------------------------------------------------------
const ic = (d, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const P = {
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18",
  auto: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M12 8h7.5M12 13h8.9M12 18h6.5",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z",
  down: "M7 10l5 5 5-5",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  back: "M19 12H5M11 6l-6 6 6 6",
  next: "M5 12h14M13 6l6 6-6 6",
  share: "M12 15V4M8 8l4-4 4 4M5 12v7h14v-7",
  dice: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 8.5v.01M15.5 15.5v.01M12 12v.01",
};
const LOGO = '<svg width="36" height="36" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="11" fill="#08352f"/><g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 13v22M15 24l10-11M18 21l9 14"/><path d="M38 15c-1.5-2-4-3-6-2.500S29 15 30 18s6 4 7 7-1 5.500-4 5.500-4.500-1-5.500-2.500" stroke="#ffc145"/></g></svg>';
const GH = '<svg width="21" height="21" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.580 0 0 3.580 0 8c0 3.540 2.290 6.530 5.470 7.590.4.070.55-.17.55-.38 0-.19-.01-.82-.01-1.490-2.010.37-2.530-.49-2.690-.94-.09-.23-.48-.94-.82-1.130-.28-.15-.68-.52-.01-.53.63-.01 1.080.58 1.230.82.72 1.210 1.870.87 2.330.66.07-.52.28-.87.51-1.070-1.780-.2-3.640-.89-3.640-3.950 0-.87.31-1.590.82-2.150-.08-.2-.36-1.020.08-2.120 0 0 .67-.21 2.200.82.64-.18 1.320-.27 2-.27s1.360.09 2 .27c1.530-1.040 2.200-.82 2.200-.82.44 1.100.16 1.920.08 2.120.51.56.82 1.270.82 2.150 0 3.070-1.870 3.750-3.650 3.950.29.25.54.73.54 1.480 0 1.070-.01 1.930-.01 2.200 0 .21.15.46.55.38A8.010 8.010 0 0 0 16 8c0-4.420-3.580-8-8-8z"/></svg>';
const LI = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 3.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM3.300 9h3.400v11.500H3.300zM9 9h3.300v1.600c.6-1 1.800-1.900 3.600-1.900 3.400 0 4.600 2 4.600 5.300v6.500H17v-6c0-1.700-.5-2.800-2-2.800-1.700 0-2.500 1.200-2.500 2.900v5.900H9z"/></svg>';
const out = (url, cls, text, extra = "") => `<a class="${cls}" href="${url}" target="_blank" rel="noopener"${extra}>${text}</a>`;

/** Everything that depends on the language (L: 0 English, 1 Hindi) and on the files in `dir`. */
function pagesIn(L, apps, dir) {
  const t = (k, v) => esc(v ? fill(UI[k][L], v) : UI[k][L]), x = (a) => esc(a[L]), b = L ? "/hi" : "";
  const dev = (d) => DEV.find((y) => y[0] === d), name = (d) => x(dev(d)[1]);
  const listUrl = (d) => (d === "android" ? `${b}/` : `${b}/${d}/`);
  const url = (a, d) => `${b}/${a.slug}/${a.devs.length > 1 && d ? `#${d}` : ""}`;
  const forDev = (d) => apps.filter((a) => a.devs.includes(d));
  const icon = (a, cls = "", size = 256) => `<img${cls && ` class="${cls}"`} src="/icons/apps/${a.slug}.webp" width="${size}" height="${size}" alt="">`;
  const fact = (a, d) => (a.soon ? t("soon") : `${t("free")}, ${a.get[d].size}`);

  const sizes = new Map();
  const shot = (file) => {
    if (!sizes.has(file)) sizes.set(file, webpSize(readFileSync(join(dir, "shots", `${file}.webp`))));
    return sizes.get(file);
  };
  /** The pictures of an app on a device: { file, text, w, h, sw, sh, kind }. */
  const pictures = (a, d) => {
    const from = typeof a.pics[d] === "string" ? a.pics[d] : d;
    return (a.pics[from] ?? []).filter((p) => !p[2] || p[2] === (L ? "hi" : "en")).map(([file, text]) => {
      const [w, h] = shot(file), [sw, sh] = shot(`${file}-s`);
      return { file, w, h, sw, sh, kind: w > h ? "w" : h / w < 1.5 ? "m" : "", text: from === d ? x(text) : t("shownOn", { p: text[L], d: dev(from)[1][L] }) };
    });
  };
  const small = (p, cls = "", alt = "", lazy = true) => `<img${cls && ` class="${cls}"`} src="/shots/${p.file}-s.webp" width="${p.sw}" height="${p.sh}" alt="${alt}"${lazy ? ' loading="lazy"' : ""}>`;

  const tabs = (cur, help) => `<nav class="tabs in" aria-label="${t("device")}">${DEV.map((y) => `<a href="${help ? `${b}/help/#${y[0]}` : listUrl(y[0])}" data-tab="${y[0]}"${y[0] === cur ? ' aria-current="page"' : ""}>${ic(y[3])}${y[0] === "android" ? `<span class="long">${x(y[1])}</span><span class="short">${t("phone")}</span>` : x(y[1])}</a>`).join("")}<i></i></nav>`;

  // ---- a device's list
  const button = (a, d) => a.soon ? `<a class="pill quiet" href="${url(a, d)}">${t("see")}</a>`
    : a.server[d] ? `<a class="pill" href="${url(a, d)}" aria-label="${t("install")}: ${x(a.name)}">${t("install")}</a>`
      : `<a class="pill" href="${esc(a.playUrl && d === "android" ? a.playUrl : a.get[d].url)}"${a.playUrl && d === "android" ? "" : ` data-get="${url(a, d)}"`} aria-label="${t("install")}: ${x(a.name)}">${t("install")}</a>`;
  const card = (a, d) => {
    const s = pictures(a, d);
    const cover = !s.length ? icon(a, "solo1") : s[0].kind ? small(s[0], s[0].kind) : s.slice(0, 2).map((p) => small(p)).join("");
    return `<article class="card rv c-${a.id}" data-a="${a.id}" data-c="${a.cat}"><div class="cov">${cover}</div><div class="row">${icon(a)}<div><h3><a href="${url(a, d)}">${x(a.name)}</a></h3><p>${x((d === "tv" && a.tvShort) || a.short)}</p><p>${fact(a, d)}</p></div>${button(a, d)}</div></article>`;
  };
  const BIG = { android: ["ludo", "vault"], tv: ["griha"], windows: ["karya", "griha"], mac: ["karya", "griha"] };
  const big = (a, d) => {
    const p = pictures(a, d)[0] ?? (d === "tv" ? null : pictures(a, "tv")[0]);
    return `<a class="big rv c-${a.id}" href="${url(a, d)}"><div class="tx">${icon(a, "ic")}<h3>${x(a.name)}</h3><p>${x(a.pitch)}</p><span class="pill">${t("see")}</span></div>${p ? small(p, `ph ${p.kind}`.trim(), "", false) : ""}</a>`;
  };
  const list = (d) => {
    const all = forDev(d), cats = Object.keys(CAT).filter((c) => all.some((a) => a.cat === c));
    const feat = BIG[d].map((id) => all.find((a) => a.id === id)).filter(Boolean);
    return `${tabs(d)}<div class="in">${d === "tv" ? `<div class="only"><div><h3>${t("tvOnly")}</h3><p>${t("tvWhy")}</p></div><a class="pill quiet" href="${listUrl("android")}">${t("toPhone")}</a></div>` : ""}
<div id="feat" class="feat">${feat.map((a) => big(a, d)).join("")}</div>
<div class="hd"><h2>${x(dev(d)[2])}</h2><span>${t("count", { n: all.length })}</span></div>
${cats.length > 1 ? `<div class="chips js">${["all", ...cats].map((c) => `<button data-cat="${c}" aria-pressed="${c === "all"}">${c === "all" ? t("all") : x(CAT[c])}</button>`).join("")}</div>` : ""}
<div id="grid" class="grid">${all.map((a) => card(a, d)).join("\n")}</div>
<div id="none" class="none" role="status" hidden><p>${t("none")}</p><p id="else" hidden>${t("elsewhere")} <span></span></p><button class="pill" data-clear>${t("clear")}</button></div>
${d === "android" ? `<div class="strip rv">${ic(dev("tv")[3], "i tvset")}<div><h3>${t("haveTv")}</h3><p>${t("haveTvWhy")}</p></div><a class="pill sun" href="${listUrl("tv")}">${t("tvAppsGo")}</a></div>` : ""}</div>`;
  };

  // ---- an app's page: one block per device; app.js shows the chosen one, without JavaScript all of them are there
  const ul = (l) => `<ul>${l.map((c) => `<li>${x(c)}</li>`).join("")}</ul>`;
  const steps = (d) => HELP[d].steps.map((s) => `<li>${x(s)}</li>`).join("");
  const get = (f, cls, text) => `<a class="${cls}" href="${esc(f.url)}" data-get>${text}</a>`;
  const block = (a, d) => {
    const f = a.get[d], sv = a.server[d], s = pictures(a, d), also = a.devs.filter((y) => y !== d), play = a.playUrl && d === "android";
    const main = a.soon ? `<b class="soon">${t("soon")}</b><small>${t("soonWhy")}</small>`
      : play ? `<a class="pill main" href="${esc(a.playUrl)}">${t("getPlay")}</a>${get(f, "link", `${t("orApk")} (${f.size})`)}` : get(f, "pill main", t("install"));
    const qr = !a.soon && d === "android" && QR[a.slug];
    return `<section class="dev" data-d="${d}">${a.devs.length > 1 ? `<h2 class="nojs">${name(d)}</h2>` : ""}
${sv ? `<div class="two"><div><h3>${t("serverName")}</h3><p>${t("serverWhy")} ${sv.size}</p>${get(sv, "pill", t("serverGet"))}</div><div><h3>${t("playerName")}</h3><p>${t("playerWhy")} ${f.size}</p>${get(f, "pill", t("playerGet"))}</div></div>` : ""}
<div class="buy">${sv ? "" : main}${also.length ? `<small class="js">${t("also")}</small>${also.map((y) => `<a class="pill quiet js" href="${url(a, y)}">${ic(dev(y)[3])}${name(y)}</a>`).join("")}` : `<small>${t("onlyFor", { d: L || d !== "android" ? dev(d)[1][L] : dev(d)[1][0].toLowerCase() })}</small>`}
<button class="pill quiet js" data-share>${ic(P.share)}${t("share")}</button>${a.play && !a.playUrl ? `<small>${t("play")}</small>` : ""}
${qr ? `<div class="qr"><svg viewBox="0 0 ${qr[0]} ${qr[0]}" role="img" aria-label="QR"><path fill="#000" d="${qr[1]}"/></svg><span>${t("camera")}</span></div>` : ""}</div>
${a.soon ? "" : `<div class="did" role="status" hidden><b>${t("started")}</b><ol>${steps(d)}</ol><a class="link" href="${b}/help/#${d}">${t("help")}</a></div>
<div class="facts">${[[t("free"), t("noads")], [f.size, t("size")], [f.version, t("ver")], [name(d), t("made")]].map((y) => `<div><b>${y[0]}</b><span>${y[1]}</span></div>`).join("")}</div>`}
${s.length ? `<div class="shots">${s.map((p) => `<a${p.kind && ` class="${p.kind}"`} href="/shots/${p.file}.webp" data-shot><img src="/shots/${p.file}-s.webp"${p.kind === "w" ? ` srcset="/shots/${p.file}-s.webp ${p.sw}w, /shots/${p.file}.webp ${p.w}w" sizes="(max-width: 820px) 86vw, 720px"` : ""} width="${p.w}" height="${p.h}" alt="${p.text}"></a>`).join("")}</div>` : ""}</section>`;
  };
  const files = (a, d) => [a.server[d], a.get[d]].filter(Boolean).map((f) => `SHA-256<code>${f.sha256}</code><span>${esc(f.file)}</span>`).join("");
  const app = (a) => {
    const only = a.devs.length === 1 ? a.devs[0] : null, tv = a.tvShort && a.devs.includes("tv");
    const rest = a.devs.filter((d) => d !== "tv").join(" "), at = (d) => (only ? "" : ` data-d="${d}"`);
    const news = a.version && a.news.length && compareVersions(a.version, a.newsFor) <= 0;
    return `${tabs(only)}<div class="in">${a.devs.map((d, i) => `<a class="back${i ? " js" : ""}"${at(d)} href="${listUrl(d)}">${ic(P.back)}${t("back")}: ${name(d)}</a>`).join("")}
<div class="head">${icon(a)}<div><h1>${x(a.name)}</h1><p><a href="${b}/">KS Labs</a>, ${x(a.kind)}</p>${tv ? `<p class="say" data-d="${rest}">${x(a.short)}</p><p class="say js" data-d="tv">${x(a.tvShort)}</p>` : `<p class="say">${x(a.short)}</p>`}</div></div>
${a.devs.map((d) => block(a, d)).join("\n")}
<div class="cols"><div><h3>${t("about")}</h3><p>${x(a.about)}</p>${ul(a.can)}${news ? `<h3>${t("news")}</h3>${ul(a.news)}` : ""}${a.extension ? `<a class="link" href="${esc(a.extension.url)}">${t("extension")}</a>` : ""}</div>
<div><div class="box"><h3>${t("data")}</h3><p>${x(a.data)}</p>${a.soon ? "" : a.devs.map((d) => `<details${at(d)}><summary>${t("check")}${only ? "" : `<span class="nojs">: ${name(d)}</span>`}</summary>${a.perm && d === "android" ? `<p>${x(a.perm)}</p>` : ""}${files(a, d)}</details>`).join("")}</div>
<h3>${t("more")}</h3>${a.devs.map((d, i) => `<div class="minis${i ? " js" : ""}"${at(d)}>${forDev(d).filter((y) => y !== a).slice(0, 4).map((y) => `<a class="mini" href="${url(y, d)}">${icon(y)}<span><b>${x(y.name)}</b>${fact(y, d)}</span></a>`).join("")}</div>`).join("")}
${out(`https://github.com/${a.repo}`, "link", t("code"))}</div></div></div>`;
  };

  const help = () => `${tabs(null, true)}<div class="in"><h1 class="sr">${t("help")}</h1>${DEV.map(([d, , go]) => `<section class="dev" data-d="${d}" id="${d}"><a class="back" href="${listUrl(d)}">${ic(P.back)}${t("back")}: ${name(d)}</a><div class="hd first"><h2>${x(HELP[d].title)}</h2></div><p class="why">${x(HELP[d].why)}</p>
<ol class="steps">${HELP[d].steps.map((s, n) => `<li class="rv"><b>${n + 1}</b>${x(s)}</li>`).join("")}</ol>${HELP[d].also ? `<p class="why plain">${x(HELP[d].also)}</p>` : ""}
<div class="buy"><b>${t("stuck")}</b>${out("https://github.com/orgs/kslabs-apps/repositories", "pill quiet", t("ask"))}<a class="pill" href="${listUrl(d)}">${x(go)}</a></div></section>`).join("\n")}</div>`;

  const gone = () => `<div class="in none"><h1>${t("gone")}</h1><p>${t("goneWhy")}</p><a class="pill" href="${b}/">${t("store")}</a></div>`;

  // ---- the frame around them
  const drop = (id, icons, label, options) => `<label class="drop js" id="d-${id}">${icons}<span>${label}</span>${ic(P.down, "i go")}<select id="${id}" aria-label="${label}" title="${label}">${options.map((o) => `<option value="${o[0]}">${o[1]}</option>`).join("")}</select></label>`;
  const top = () => `<a class="logo" href="${b}/" aria-label="KS Labs">${LOGO}<span>KS Labs</span></a>${drop("lang", ic(P.globe), t("language"), [["system", t("system")], ["en", "English"], ["hi", "हिंदी"]])}${drop("theme", ic(P.auto, "i t-auto") + ic(P.sun, "i t-light") + ic(P.moon, "i t-dark"), t("theme"), [["system", t("system")], ["light", t("light")], ["dark", t("dark")]])}${out(ORG, "ic gh", GH, ' aria-label="GitHub"')}${out(LINKEDIN, "ic li", LI, ' aria-label="LinkedIn"')}`;
  const hero = () => `<section class="hero"><div class="wrap"><div id="say"><h1>${t("h1")}</h1><p class="lead">${t("lead")}</p><div class="acts"><a class="pill sun" href="#store" id="browse">${t("browse")}</a><button class="pill ghost js" id="roll">${ic(P.dice)}${t("roll")}</button></div><div class="won js" id="won" aria-live="polite">${t("rollHint")}</div></div><div class="stage pre js" id="stage"></div></div></section>`;
  const bar = (d) => `<h2><a href="${listUrl(d)}" id="storeHome">${t("store")}</a></h2><label class="find js">${ic(P.search)}<input id="q" type="search" placeholder="${t("search")}" aria-label="${t("search")}" autocomplete="off"></label><a class="link" id="hlp" href="${b}/help/#${d}">${t("help")}</a>`;

  /** One whole page. `path` is the address without the language ("tv/"), `kind` list, app, help or gone. */
  const page = ({ path, kind, d = "android", title, text, image, view, graph }) => {
    const here = `${PAGE}${L ? "hi/" : ""}${path}`, other = `${L ? "/" : "/hi/"}${path}`, og = `${PAGE}icons/og/${image}${L ? "-hi" : ""}.jpg`;
    return `<!doctype html>
<html lang="${L ? "hi" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="referrer" content="same-origin">
<title>${esc(title)}</title>
<meta name="description" content="${esc(text)}">
${kind === "gone" ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${here}">
<link rel="alternate" hreflang="en" href="${PAGE}${path}">
<link rel="alternate" hreflang="hi" href="${PAGE}hi/${path}">
<link rel="alternate" hreflang="x-default" href="${PAGE}${path}">
<meta property="og:type" content="website"><meta property="og:site_name" content="KS Labs">
<meta property="og:title" content="${esc(title.replace(/ \| KS Labs$/, ""))}">
<meta property="og:description" content="${esc(text)}">
<meta property="og:url" content="${here}">
<meta property="og:image" content="${og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(title.replace(/ \| KS Labs$/, ""))}">
<meta property="og:locale" content="${L ? "hi_IN" : "en_IN"}"><meta property="og:locale:alternate" content="${L ? "en_IN" : "hi_IN"}">
<meta name="twitter:card" content="summary_large_image">`}
<meta name="theme-color" content="#0b5a53">
<link rel="icon" href="/icons/kslabs.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="/style.css?v=__VERSION__">
<script src="/init.js?v=__VERSION__"></script>
<script src="/app.js?v=__VERSION__" defer></script>
${graph ? `<script type="application/ld+json">${ld({ "@context": "https://schema.org", "@graph": graph })}</script>` : ""}
<script type="application/json" id="ks-data">${ld(search)}</script>
</head><body${kind === "list" ? "" : ' class="solo"'} data-k="${kind}" data-d0="${d}">
<a class="skip" href="#store">${t("store")}</a><header class="top"><div class="wrap" id="top">${top()}</div></header>
${kind === "list" ? hero() : ""}
<main class="wrap"><div class="store${kind === "list" && d === "tv" ? " tv" : ""}" id="store"><div class="bar in" id="bar">${bar(d)}</div><div id="view">${view}</div></div></main>
<footer class="wrap foot" id="foot"><p>${t("foot")}<br>${t("own")}</p><a href="${b}/help/">${t("help")}</a><a href="${kind === "gone" ? (L ? "/" : "/hi/") : other}" id="other" hreflang="${L ? "en" : "hi"}" lang="${L ? "en" : "hi"}">${t("otherLang")}</a>${out(ORG, "", t("code"))}${out(LINKEDIN, "", "LinkedIn")}</footer>
<dialog id="shot" aria-label="${t("picture")}"><div class="mid"><img alt=""><p></p><div class="ctl"><button data-sh="-1" aria-label="${t("prev")}">${ic(P.back)}</button><button data-sx>${t("close")}</button><button data-sh="1" aria-label="${t("next")}">${ic(P.next)}</button></div></div></dialog>
<div id="words" hidden data-rolled="${t("rolled")}" data-see="${t("see")}" data-copied="${t("copied")}"></div>
</body></html>
`;
  };
  // what the search field, the dice and the 3D board need: names in both languages, devices, search words
  const search = apps.map((a) => ({ id: a.id, slug: a.slug, name: a.name, devs: a.devs, soon: a.soon || undefined, words: [a.slug, ...a.name, ...a.kind, ...a.short, ...(a.tvShort ?? []), ...a.title, a.words].join(" ").toLowerCase() }));
  return { page, list, app, help, gone, t, x, url, listUrl, forDev };
}

// ---- for search engines --------------------------------------------------------------------------------------------------------
export const buildFounderLd = () => ({ "@type": "Person", name: "Kumar Sumit", url: FOUNDER_GITHUB, sameAs: [FOUNDER_GITHUB, LINKEDIN] });
export const buildOrgLd = () => ({ "@type": "Organization", "@id": `${PAGE}#org`, name: "KS Labs", url: PAGE, logo: `${PAGE}icons/kslabs.svg`, founder: buildFounderLd(), sameAs: [ORG, LINKEDIN] });
const SYSTEM = { android: "Android", tv: "Google TV", windows: "Windows", mac: "macOS" };
const CATEGORY = { games: "GameApplication", media: "MultimediaApplication", personal: "FinanceApplication", work: "DeveloperApplication" };

export function buildAppJsonLd(a, L = 0) {
  const url = `${PAGE}${L ? "hi/" : ""}${a.slug}/`, files = Object.values(a.get);
  return {
    "@type": a.cat === "games" ? ["VideoGame", "SoftwareApplication"] : "SoftwareApplication", "@id": `${url}#app`, url, name: a.name[L], alternateName: [a.name[1 - L]],
    description: a.about[L], inLanguage: ["en", "hi"], applicationCategory: a.id === "vault" || a.id === "garuda" || a.id === "potli" || a.id === "kosh" ? "UtilitiesApplication" : CATEGORY[a.cat],
    operatingSystem: a.devs.map((d) => SYSTEM[d]).join(", "), image: `${PAGE}icons/apps/${a.slug}.webp`, isAccessibleForFree: true, publisher: { "@id": `${PAGE}#org` },
    ...(a.soon ? {} : { softwareVersion: a.version, downloadUrl: files.map((f) => f.url), fileSize: files[0].size, offers: { "@type": "Offer", price: "0", priceCurrency: "INR", availability: "https://schema.org/InStock" } }),
  };
}

export function buildSitemapXml(paths) {
  const one = (path) => ["", "hi/"].map((l) => `  <url><loc>${PAGE}${l}${path}</loc>${[["en", ""], ["hi", "hi/"], ["x-default", ""]].map(([h, p]) => `<xhtml:link rel="alternate" hreflang="${h}" href="${PAGE}${p}${path}"/>`).join("")}</url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${paths.map(one).join("\n")}\n</urlset>\n`;
}

export function buildLlmsTxt(apps) {
  return `# KS Labs\n\n> Free, open-source apps for Android, Google TV, Windows and Mac, in English and Hindi. No ads, no tracking, no account with us. Made in India by Kumar Sumit (${FOUNDER_GITHUB}).\n\nKS Labs Store: ${PAGE} (Hindi: ${PAGE}hi/). It is KS Labs' own store, not part of Google Play.\n\n## Apps\n\n${apps.map((a) => `- [${a.name[0]}](${PAGE}${a.slug}/) (${a.name[1]}): ${a.short[0]} ${a.soon ? "Coming soon" : `Version ${a.version}`}, for ${a.devs.map((d) => SYSTEM[d]).join(", ")}. Code: https://github.com/${a.repo}`).join("\n")}\n\n## More\n\n- [How to install](${PAGE}help/)\n- [Newest versions, files, sizes and SHA-256](${PAGE}updates.json)\n- [GitHub organisation](${ORG})\n`;
}

/** An old address: sends people and search engines on. */
export const renderRedirect = (to, title) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${esc(title)}</title>
<link rel="canonical" href="${PAGE}${to}">
<meta http-equiv="refresh" content="0; url=${PAGE}${to}">
<link rel="stylesheet" href="/style.css?v=__VERSION__">
</head><body><main class="wrap in none"><p><a class="link" href="/${to}">${esc(title)}</a></p></main></body></html>
`;

/** All files of the site as { path: text }. */
export function renderSite(registry, updates, dir) {
  const { shown, held } = storeApps(registry, updates), files = {};
  const unknown = registry.apps.filter((a) => !APPS.some((y) => y.slug === a.id)).map((a) => a.id);
  if (unknown.length) console.warn(`No texts in store-data.mjs, so not in the store: ${unknown.join(", ")}`);
  const paths = ["", "tv/", "windows/", "mac/", "help/", ...shown.map((a) => `${a.slug}/`)];
  for (const L of [0, 1]) {
    const p = pagesIn(L, shown, dir), base = L ? "hi/" : "", put = (o) => { files[`${base}${o.path}index.html`] = p.page(o); };
    const site = { "@type": "WebSite", "@id": `${PAGE}#site`, name: "KS Labs", alternateName: "KS Labs Store", url: PAGE, inLanguage: ["en", "hi"], publisher: { "@id": `${PAGE}#org` } };
    for (const [d] of DEV) {
      const path = d === "android" ? "" : `${d}/`, all = p.forDev(d);
      if (!all.length) console.warn(`No app for ${d}`);
      put({ path, kind: "list", d, image: "home", title: UI[`title_${d}`][L], text: UI[`text_${d}`][L], view: p.list(d),
        graph: [buildOrgLd(), site, { "@type": "ItemList", name: DEV.find((y) => y[0] === d)[2][L], itemListElement: all.map((a, i) => ({ "@type": "ListItem", position: i + 1, url: `${PAGE}${base}${a.slug}/`, name: a.name[L] })) }] });
    }
    put({ path: "help/", kind: "help", image: "home", title: UI.title_help[L], text: UI.text_help[L], view: p.help(), graph: [buildOrgLd(), site] });
    for (const a of shown) {
      const on = a.devs.map((d) => DEV.find((y) => y[0] === d)[1][L]).join(", ");
      put({ path: `${a.slug}/`, kind: "app", d: a.devs[0], image: a.slug, title: a.title[L], text: `${a.short[L]} ${fill(UI[a.soon ? "textSoon" : "textApp"][L], { d: on })}`, view: p.app(a),
        graph: [buildOrgLd(), buildAppJsonLd(a, L), { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: UI.store[L], item: `${PAGE}${base}` }, { "@type": "ListItem", position: 2, name: a.name[L], item: `${PAGE}${base}${a.slug}/` }] }] });
    }
    if (!L) files["404.html"] = p.page({ path: "", kind: "gone", title: `${UI.gone[0]} | KS Labs`, text: UI.goneWhy[0], view: p.gone() });
  }
  for (const [from, to] of Object.entries(ALIAS_REDIRECTS)) {
    const a = shown.find((y) => y.slug === to);
    if (a) files[`${from}/index.html`] = renderRedirect(`${to}/`, a.name[0]);
  }
  for (const a of held) files[`${a.slug}/index.html`] = renderRedirect(a.devs[0] === "android" ? "" : `${a.devs[0]}/`, UI.store[0]);
  files["sitemap.xml"] = buildSitemapXml(paths);
  files["robots.txt"] = `User-agent: *\nAllow: /\n\nSitemap: ${PAGE}sitemap.xml\n`;
  files["llms.txt"] = buildLlmsTxt(shown);
  return { files, shown, held };
}

async function main() {
  const dir = process.argv[2] || "site", json = async (f) => JSON.parse(await readFile(join(dir, f), "utf8"));
  const { files, shown, held } = renderSite(await json("apps.json"), await json("updates.json"), dir);
  for (const a of [...shown, ...held]) if (!existsSync(join(dir, `icons/apps/${a.slug}.webp`))) throw new Error(`site/icons/apps/${a.slug}.webp is missing`);
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), text);
  }
  console.log(`${Object.keys(files).length} files: ${shown.length} apps${held.length ? `, waiting: ${held.map((a) => `${a.name[0]} for ${a.from}`).join(", ")}` : ""}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
