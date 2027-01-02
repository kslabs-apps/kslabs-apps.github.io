// Builds the KS Labs Store's app list (apps.json) from GitHub, so a new app, a new version or a new platform
// build shows up without editing this repository.
//
//   node .github/scripts/collect-apps.mjs [file]   (default: site/apps.json, rewritten in place)
//
// 1. Every public, non-fork, non-archived repository of the organization OWNER (kslabs-apps) that has a
//    ks-suite.json card on its default branch is an app. The card is an apps.json entry without "repo"; the
//    entry's "id" is the repository name.
// 2. The apps already in the file stay, in their order, as the fallback; a card that can be read
//    replaces its app's entry, except that "platformStatus" (a platform's own Beta label) is kept from the
//    entry when the card does not mention it at all. A card ends a platform's Beta by saying so:
//    "platformStatus": {} (or the platform as "released"). Apps found only through a card are added after them.
//    The display name comes from suite-registry.json when the repository is registered there (the registry is
//    the one source of KS Labs names), a card's older pillar id (desktop, media, personal, games) is read as
//    today's one, and a card still carrying new-app.mjs's placeholder tagline keeps the entry's tagline.
// 3. Each app's releases give its status (a published release: "released"; only pre-releases: "beta"; none:
//    "coming-soon"; a card or entry saying "beta" stays beta) and, for the store, the newest build of each
//    platform ("builds": version, tag, date, the exact asset, release notes and SHA256SUMS) and its recent
//    release history ("history"). Plain tags (v1.2.3) and platform tags (android-v1.2.3, google-tv-v…, mac-v…,
//    windows-v…, chrome-v…) both count; a platform tag gives builds for its own platform only.
//    An app marked "planned" with no card has no repository yet: it keeps "coming-soon" and nothing is asked for it.
// 4. updates.json (the in-app updater's manifest, D67 spec section 3) is written next to the file, from the same
//    release data: app (repository name) -> part -> platform -> {version, tag, asset, size, sha256}, plus "summary"
//    and "notesUrl" from the version's CHANGELOG.md section (read at the release's tag). "size" is in bytes. Drafts and
//    pre-releases are left out. A Chrome extension is kept apart, as "extension", so no updater takes it for a platform. A repository whose releases cannot be read keeps its entry from the previous copy
//    (the file itself, or KS_PREVIOUS_UPDATES, the live copy); without one the app is left out.
// A failed GitHub call never empties the page: what cannot be read keeps its fallback.
// No dependencies; needs Node 20+. Needs GITHUB_TOKEN or GH_TOKEN (D73): without one it stops before any request,
// unless KS_GITHUB_API is a local stub.

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MissingGithubToken, requireGithubToken } from "./github-token.mjs";

const FILE = process.argv[2] || "site/apps.json";
const OWNER = process.env.KS_OWNER || "kslabs-apps";
const CARD = "ks-suite.json";
const API = process.env.KS_GITHUB_API || "https://api.github.com"; // the tests point it at a local stub
const REGISTRY = process.env.KS_REGISTRY || fileURLToPath(new URL("../../suite-registry.json", import.meta.url));
const HISTORY = 8; // releases kept per app for the store's version history

const headers = { Accept: "application/vnd.github+json", "User-Agent": "kslabs-pages" };
// Only when run as a program: the tests import functions from this file.
const RUN = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (RUN) {
  try {
    const token = requireGithubToken(".github/scripts/collect-apps.mjs", API);
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch (e) {
    if (!(e instanceof MissingGithubToken)) throw e;
    console.error(e.message);
    process.exit(2);
  }
}

const warn = (msg) => console.log(`::warning::${msg}`);

async function get(path, accept) {
  const res = await fetch(`${API}${path}`, { headers: accept ? { ...headers, Accept: accept } : headers });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return accept ? res.text() : res.json();
}

// The organization's own repositories for the site and its profile are never apps.
const NOT_APPS = new Set([`${OWNER}.github.io`, ".github"]);

// Pillar ids older cards still use, read as today's ones.
export const LEGACY_GROUPS = { desktop: "devtools", media: "media-home", personal: "personal-privacy", mobile: "personal-privacy", games: "offline-games" };

async function listRepos() {
  const repos = [];
  // An organization first; a plain user account answers the second address (a trial run of this script).
  for (const base of [`/orgs/${OWNER}/repos?type=public`, `/users/${OWNER}/repos?type=owner`]) {
    for (let page = 1; page <= 10; page++) {
      const batch = await get(`${base}&per_page=100&page=${page}`);
      if (!batch?.length) break;
      repos.push(...batch);
      if (batch.length < 100) break;
    }
    if (repos.length) break;
  }
  return repos.filter((r) => !r.fork && !r.archived && !r.private && !NOT_APPS.has(r.name));
}

async function readCard(repo) {
  const text = await get(`/repos/${repo.full_name}/contents/${CARD}`, "application/vnd.github.raw+json");
  if (text == null) return null;
  let card;
  try { card = JSON.parse(text); } catch (err) { warn(`${repo.full_name}/${CARD} is not valid JSON: ${err.message}`); return null; }
  if (!card || typeof card !== "object" || Array.isArray(card)) { warn(`${repo.full_name}/${CARD} is not an object`); return null; }
  const { repo: _ignored, ...fields } = card;
  return { id: repo.name, ...fields, repo: repo.full_name };
}

/** Display names by repository (owner/name) from suite-registry.json, and the repositories it marks "planned". */
export function readRegistry(file = REGISTRY) {
  try {
    if (!existsSync(file)) return { names: new Map(), planned: new Set() };
    const apps = (JSON.parse(readFileSync(file, "utf8")).apps || []).filter((a) => a?.repo);
    return {
      names: new Map(apps.filter((a) => a.name).map((a) => [a.repo, a.name])),
      planned: new Set(apps.filter((a) => a.state === "planned").map((a) => a.repo)),
    };
  } catch (err) {
    warn(`Could not read ${file}: ${err.message}`);
    return { names: new Map(), planned: new Set() };
  }
}

const isPlaceholderTagline = (card) => typeof card?.tagline?.en === "string" && typeof card.name === "string" &&
  card.tagline.en.startsWith(`${card.name} (offline, privacy-first)`);

/**
 * The card is the entry, with these exceptions: "platformStatus" stays as the entry has it when the card does not
 * mention it, so a card that forgot the field does not silently drop a platform's Beta label (a card that says
 * "platformStatus": {} or "released" for a platform ends that Beta); the registry's display name wins over the
 * card's; an older pillar id is mapped, and an unknown one keeps the entry's pillar; a placeholder tagline keeps
 * the entry's tagline. "planned" (shown as "In development") follows the registry's state; a release ends it.
 */
export function mergeCard(entry, card, { names = new Map(), planned = new Set(), groups } = {}) {
  const merged = { ...card };
  if (entry?.platformStatus && !("platformStatus" in card)) merged.platformStatus = { ...entry.platformStatus };
  const name = names.get(card.repo);
  if (name) merged.name = name;
  if (merged.group in LEGACY_GROUPS && !(groups?.has(merged.group))) merged.group = LEGACY_GROUPS[merged.group];
  if (groups && !groups.has(merged.group) && entry?.group && groups.has(entry.group)) merged.group = entry.group;
  if (entry?.tagline && isPlaceholderTagline(card)) merged.tagline = entry.tagline;
  for (const key of ["builds", "history", "release"]) if (entry?.[key] && !(key in merged)) merged[key] = entry[key];
  if (planned.has(card.repo)) merged.planned = true; else delete merged.planned;
  return merged;
}

// ---------- Releases: per-platform builds ----------

// A platform-prefixed tag (android-v1.5.0) names its platform; a plain one (v1.17.1) may hold every platform.
const TAG_PLATFORM = { android: "android", "google-tv": "google-tv", tv: "google-tv", mac: "macos", macos: "macos", windows: "windows", win: "windows", chrome: "chrome" };

/** [major, minor, patch] of a tag, after any platform prefix; [-1,-1,-1] when it is no version. */
export function versionOf(tag) {
  const m = /^(?:[a-z-]+-)?v?(\d+)\.(\d+)\.(\d+)$/i.exec(String(tag || ""));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [-1, -1, -1];
}

/** The platform a tag is for (android-v1.5.0 -> android), or null for a plain tag. */
export function tagPlatform(tag) {
  const m = /^([a-z-]+?)-v?\d+\.\d+\.\d+$/i.exec(String(tag || ""));
  return m ? TAG_PLATFORM[m[1].toLowerCase()] ?? null : null;
}

function newerFirst(a, b) {
  const x = versionOf(a.tag_name), y = versionOf(b.tag_name);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i];
  return String(b.published_at || b.created_at || "").localeCompare(String(a.published_at || a.created_at || ""));
}

/**
 * The platform a release file installs on, or null (checksums, signatures, metadata, Intel Mac builds, bundled tools).
 * A TV build names itself (app-google-tv.apk); any other APK is the phone build, or the TV build of a TV-only app.
 */
export function platformOfAsset(fileName, repoName, appPlatforms = []) {
  const n = fileName.toLowerCase();
  if (/\.(sig|asc|sha256|sha512|blockmap|txt|json|yml)$/.test(n) || /sha256sums|checksums/.test(n)) return null;
  if (/\.dmg$|\.app\.tar\.gz$/.test(n)) return /x86_64|x64|intel/.test(n) && !/aarch64|arm64/.test(n) ? null : "macos";
  if (/\.msi$/.test(n)) return "windows";
  if (/\.exe$/.test(n)) return /setup|install/.test(n) || n.startsWith(repoName) ? "windows" : null;
  if (/\.(zip|crx)$/.test(n) && /chrome|extension/.test(n)) return "chrome";
  if (/\.apk$/.test(n)) {
    if (/google-?tv|android-?tv|[-_.]tv[-_.]/.test(n)) return "google-tv";
    return appPlatforms.includes("google-tv") && !appPlatforms.includes("android") ? "google-tv" : "android";
  }
  return null;
}

const plainVersion = (tag) => { const v = versionOf(tag); return v[0] < 0 ? String(tag || "") : v.join("."); };

export const WITHDRAWN_PATTERN = /<!--\s*ks-withdrawn\b[^>]*-->/i;

/** Whether a release has been withdrawn (so updates.json and site builds must not offer it). */
export function isWithdrawn(release) {
  return Boolean(release && (release.withdrawn === true || WITHDRAWN_PATTERN.test(String(release.body || ""))));
}

/** Fetches all releases of a repository across pages (so rarely-released platforms never drop out). */
export async function listReleases(repo, fetcher = get, { perPage = 100, maxPages = 10 } = {}) {
  const all = [];
  for (let page = 1; page <= maxPages; page++) {
    const batch = await fetcher(`/repos/${repo}/releases?per_page=${perPage}&page=${page}`);
    if (!Array.isArray(batch) || !batch.length) break;
    all.push(...batch);
    if (batch.length < perPage) break;
  }
  return all;
}

/**
 * From a repository's releases: the newest build of each platform the app lists, the newest release, and recent
 * history. Drafts are skipped; withdrawn releases are skipped for `builds` (kept in `history` with `withdrawn: true`);
 * releases are taken highest version first (GitHub's list order is not version order).
 */
export function summarizeReleases(list, app) {
  const releases = (Array.isArray(list) ? list : []).filter((r) => r && !r.draft).sort(newerFirst);
  const repoName = app.repo.split("/")[1].toLowerCase();
  const releasesUrl = `https://github.com/${app.repo}/releases`;
  const builds = {};
  const history = [];
  for (const r of releases) {
    const withdrawn = isWithdrawn(r);
    const tag = String(r.tag_name || r.name || "");
    const only = tagPlatform(tag);
    const date = r.published_at || r.created_at || "";
    const notes = typeof r.html_url === "string" && r.html_url.startsWith("https://github.com/") ? r.html_url : `${releasesUrl}/tag/${encodeURIComponent(tag)}`;
    const sumsAsset = (r.assets || []).find((a) => a?.name === "SHA256SUMS" && typeof a.browser_download_url === "string" && a.browser_download_url.startsWith("https://github.com/"));
    const sums = sumsAsset?.browser_download_url ?? null;
    const here = {};
    for (const a of r.assets || []) {
      if (typeof a?.name !== "string" || typeof a.browser_download_url !== "string") continue;
      if (!a.browser_download_url.startsWith("https://github.com/") || !(a.size > 0)) continue;
      const platform = platformOfAsset(a.name, repoName, app.platforms || []);
      if (!platform || (only && platform !== only) || builds[platform]) continue;
      if (app.platforms?.length && !app.platforms.includes(platform)) continue;
      if (!here[platform] || a.size > here[platform].size) here[platform] = { file: a.name, url: a.browser_download_url, size: a.size };
    }
    const platforms = Object.keys(here);
    if (!withdrawn) {
      for (const p of platforms) {
        builds[p] = { version: plainVersion(tag), tag, date, ...here[p], notes, sums, ...(r.prerelease ? { prerelease: true } : {}) };
      }
    }
    if (history.length < HISTORY) {
      history.push({ version: plainVersion(tag), tag, date, notes, ...(sums ? { sums } : {}), platforms: only ? [only] : platforms, ...(r.prerelease ? { prerelease: true } : {}), ...(withdrawn ? { withdrawn: true } : {}) });
    }
  }
  const order = (app.platforms || []).concat(Object.keys(builds));
  const sortedBuilds = Object.fromEntries(Object.entries(builds).sort(([a], [b]) => order.indexOf(a) - order.indexOf(b)));
  return { published: releases, builds: sortedBuilds, history };
}


// ---------- updates.json: the in-app updater's manifest ----------

const UPDATE_PLATFORMS = ["android", "google-tv", "macos", "windows"]; // no chrome: that extension has no in-app updater
const PART_ORDER = ["app", "client", "server"];
// The programs of an app with more than one, by an explicit table (repository name -> part of a file name);
// every other app has the one part "app". Griha Hub: a file whose version is followed by "-server-" is the server.
const PART_OF_FILE = {
  "griha-hub": (name) => (/\d+\.\d+\.\d+-server-/.test(name) ? "server" : "client"),
};
const SUMMARY_ITEMS = 5;
const SUMMARY_CHARS = 400;
const SUMMARY_ITEM_CHARS = 100;

/** One safe path segment (D67 spec 4.4): 1-200 characters, none of / \ .. ? # % or a control character, no space at an end. */
export function isSafeSegment(s) {
  return typeof s === "string" && s.length > 0 && s.length <= 200 && !/[\\/?#%]|\.\.|[\u0000-\u001f\u007f]/.test(s) && s === s.trim();
}

const sha256Of = (digest) => { const m = /^sha256:([0-9a-f]{64})$/i.exec(String(digest || "")); return m ? m[1].toLowerCase() : null; };

/** The file to prefer for one part and platform: a Windows .exe before an .msi, otherwise the larger file. */
const assetRank = (a) => (/\.exe$/i.test(a.name) ? 2 : /\.msi$/i.test(a.name) ? 1 : 0) * 1e15 + a.size;

/**
 * The newest build of every part and platform, each independently, from published releases (no drafts, no pre-releases).
 * Returns { parts: {part: {platform: {version, tag, asset, sha256?, notesUrl}}}, skipped: [text] }.
 */
export function buildUpdates(list, app) {
  const releases = (Array.isArray(list) ? list : []).filter((r) => r && !r.draft && !r.prerelease && !isWithdrawn(r)).sort(newerFirst);
  const repoName = app.repo.split("/")[1];
  const partOf = PART_OF_FILE[repoName.toLowerCase()] || (() => "app");
  const parts = {};
  const skipped = [];
  let extension = null; // the newest Chrome extension: for the site only, it has no in-app updater
  for (const r of releases) {
    const tag = String(r.tag_name || "");
    const only = tagPlatform(tag);
    const here = {};
    for (const a of r.assets || []) {
      if (typeof a?.name !== "string" || typeof a.browser_download_url !== "string") continue;
      if (!a.browser_download_url.startsWith("https://github.com/") || !(a.size > 0)) continue;
      const platform = platformOfAsset(a.name, repoName.toLowerCase(), app.platforms || []);
      if (platform === "chrome" && !extension && (!only || only === "chrome") && versionOf(tag)[0] >= 0 && isSafeSegment(tag) && isSafeSegment(a.name)) {
        const sha256 = sha256Of(a.digest);
        extension = { version: plainVersion(tag), tag, asset: a.name, size: a.size, ...(sha256 ? { sha256 } : {}) };
      }
      if (!platform || platform === "chrome" || !UPDATE_PLATFORMS.includes(platform) || (only && platform !== only)) continue;
      if (app.platforms?.length && !app.platforms.includes(platform)) continue;
      const key = `${partOf(a.name)}\0${platform}`;
      if (!here[key] || assetRank(a) > assetRank(here[key])) here[key] = a;
    }
    for (const [key, a] of Object.entries(here)) {
      const [part, platform] = key.split("\0");
      if (parts[part]?.[platform]) continue; // a newer release already has it
      if (versionOf(tag)[0] < 0) { skipped.push(`${repoName}: tag "${tag}" is no version`); continue; }
      if (!isSafeSegment(tag) || !isSafeSegment(a.name)) { skipped.push(`${repoName}: tag "${tag}" or file "${a.name}" is not one safe path segment`); continue; }
      const notesUrl = typeof r.html_url === "string" && r.html_url.startsWith("https://github.com/") ? r.html_url : `https://github.com/${app.repo}/releases/tag/${encodeURIComponent(tag)}`;
      const sha256 = sha256Of(a.digest);
      (parts[part] ||= {})[platform] = { version: plainVersion(tag), tag, asset: a.name, size: a.size, ...(sha256 ? { sha256 } : {}), notesUrl };
    }
  }
  return { parts, skipped, extension };
}

const PLATFORM_WORD = { android: /android/i, "google-tv": /google-?tv|\btv\b/i, macos: /\bmac(?:os)?\b/i, windows: /\bwindows\b/i };

/** The text of a version's CHANGELOG.md section, or null (also when the notes are still under "[Unreleased]"). */
export function changelogSection(text, version, platform) {
  const lines = String(text || "").split(/\r?\n/);
  const re = new RegExp(`(?<![\\d.])v?${version.replace(/\./g, "\\.")}(?!\\d|\\.\\d)`);
  const found = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^##(?!#)/.test(lines[i]) && re.test(lines[i])) found.push(i);
  }
  if (!found.length) return null;
  const labelled = (i) => Object.values(PLATFORM_WORD).some((w) => w.test(lines[i]));
  const start = found.find((i) => platform && PLATFORM_WORD[platform]?.test(lines[i])) ?? found.find((i) => !labelled(i)) ?? found[0];
  let end = start + 1;
  while (end < lines.length && !/^#{1,2}(?!#)\s/.test(lines[end])) end++;
  return lines.slice(start + 1, end).join("\n");
}

const plain = (s) => String(s)
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/`+/g, "").replace(/(\*\*|__)/g, "")
  // issue ids and spec numbers, (JP-031), (JP-034, JP-035), (Spec 51, J1) or (J5): nothing to a reader
  .replace(/\s*\((?:(?:Spec \d+|[A-Z]{2,4}-\d+|[A-Z]\d{1,2})(?:,\s*)?)+\)/g, "")
  .replace(/\s+/g, " ").trim().replace(/[:.\s]+$/, "");

/** The top-level bullets of a section, each with its wrapped lines (a nested list is left out). */
function bulletsOf(section) {
  const bullets = [];
  let open = false;
  for (const line of section.split(/\r?\n/)) {
    const m = /^[-*+]\s+(\S.*)$/.exec(line);
    if (m) { bullets.push(m[1]); open = true; }
    else if (open && /^\s+\S/.test(line) && !/^\s+(?:[-*+]|\d+\.)\s/.test(line)) bullets[bullets.length - 1] += ` ${line.trim()}`;
    else open = false;
  }
  return bullets;
}

/** Up to the first ".", "!" or "?" that ends a sentence: not one in "1.14.2", "e.g." or before a small letter. */
function firstSentence(s) {
  const end = /[.!?]["'”’)]*(?=\s+[^a-z\s]|\s*$)/g;
  for (let m; (m = end.exec(s)); ) {
    const stop = m.index + m[0].length;
    if (!/\b(?:e\.g|i\.e|vs|approx|incl|Mr|Mrs|Dr|St)\.$/i.test(s.slice(0, stop))) return s.slice(0, stop);
  }
  return s;
}

const PLATFORM_LABEL = /^(?:mac(?:os)?|windows|android|google tv)$/i;
const VERSION_BUMP = /^(?:moved|updated|bumped|pinned|upgraded)\s+`?ks[- ](?:utility|core)\b/i; // for developers only

/** One changelog line as plain text: its bold lead and the first sentence after it; "" for nothing to tell. */
function highlightOf(bullet) {
  const m = /^\*\*(.+?)\*\*(.*)$/.exec(bullet);
  if (!m) return VERSION_BUMP.test(bullet) ? "" : plain(firstSentence(bullet));
  const [, bold, after] = m;
  const colon = /[:：]\s*$/.test(bold) || /^\s*[:.—–]/.test(after);
  const rest = after.replace(/^[\s:.—–-]+/, "");
  const lead = plain(bold);
  if (!lead || PLATFORM_LABEL.test(lead)) return plain(firstSentence(rest));
  const sentence = plain(firstSentence(rest));
  if (!sentence) return lead;
  // A lead that is a sentence of its own keeps its mark; "**The computer stays awake** while …" is one sentence.
  const mark = /[.!?]\s*$/.exec(bold)?.[0].trim();
  if (mark) return `${mark === "." ? `${lead}.` : lead} ${sentence}`;
  return `${lead}${colon ? ":" : ""} ${sentence}`;
}

/** At most max characters, cut between words: at a comma or the like when one is near the end, marked with "…". */
function cutWords(s, max) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max); // one character is kept for the "…"
  const clause = Math.max(...[/[,;:](?=\s)/g, /\s(?=\()/g].flatMap((re) => [...cut.matchAll(re)].map((m) => m.index)), -1);
  const space = cut.lastIndexOf(" ");
  const i = clause >= max * 0.7 ? clause : space > 0 ? space : max - 1;
  return `${cut.slice(0, i).replace(/(?:\s+(?:a|an|the|and|or|but|to|of|in|on|at|for|with|by))+$/i, "").replace(/[:.,;(\s]+$/, "")}…`;
}

/**
 * Plain-text highlights of a changelog section (D67 spec section 3), one for each of its first five lines. The apps
 * take at most 5 items and 400 characters in all (SUMMARY_MAX_* in KS Core), so long items are cut: each to
 * about 100 characters, and to less when that keeps all of them.
 */
export function summaryOf(section) {
  if (section == null) return [];
  const items = bulletsOf(section).map(highlightOf).filter(Boolean).slice(0, SUMMARY_ITEMS);
  let cap = SUMMARY_ITEM_CHARS;
  while (items.reduce((n, s) => n + Math.min(s.length, cap), 0) > SUMMARY_CHARS) cap--;
  return items.map((s) => cutWords(s, cap));
}

/** Shapes parts into the manifest's app entry: summary and notesUrl at app level when every entry shares one tag, else per entry. */
export function shapeUpdateEntry(parts, summaryOfTag) {
  const entries = Object.values(parts).flatMap((p) => Object.values(p));
  if (!entries.length) return null;
  const tags = new Set(entries.map((e) => e.tag));
  const out = {};
  for (const part of PART_ORDER.filter((p) => parts[p])) {
    out[part] = {};
    for (const platform of UPDATE_PLATFORMS.filter((p) => parts[part][p])) {
      const { notesUrl, ...e } = parts[part][platform];
      out[part][platform] = tags.size === 1 ? e : { ...e, summary: summaryOfTag(e), notesUrl };
    }
  }
  if (tags.size === 1) { out.summary = summaryOfTag(entries[0]); out.notesUrl = entries[0].notesUrl; }
  return out;
}

async function readPrevious(file) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch { return null; }
}

/** The manifest's text; "generated" keeps the previous value when nothing else changed, so the page's ETag stays put. */
export function manifestText(apps, previous, now = new Date().toISOString()) {
  const same = previous && JSON.stringify(previous.apps) === JSON.stringify(apps) && typeof previous.generated === "string";
  return `${JSON.stringify({ schema: 1, generated: same ? previous.generated : now, apps }, null, 2)}\n`;
}

function statusOf(app, published) {
  const active = published.filter((r) => !isWithdrawn(r));
  if (!active.length) return "coming-soon";
  if (app.status === "beta") return "beta";
  return active.some((r) => !r.prerelease) ? "released" : "beta";
}

async function main() {
  const data = JSON.parse(await readFile(FILE, "utf8"));
  const apps = Array.isArray(data.apps) ? data.apps : [];
  const groups = new Set((data.groups || []).map((g) => g.id));
  const { names, planned } = readRegistry();
  const carded = new Set();
  const before = JSON.stringify(apps);
  const updatesFile = join(dirname(FILE), "updates.json");
  const previous = await readPrevious(process.env.KS_PREVIOUS_UPDATES || updatesFile);
  const updates = {};
  const changelogs = new Map();
  const changelogOf = async (app, tag) => {
    const key = `${app.repo}@${tag}`;
    if (!changelogs.has(key)) {
      changelogs.set(key, get(`/repos/${app.repo}/contents/CHANGELOG.md?ref=${encodeURIComponent(tag)}`, "application/vnd.github.raw+json").then((t) => {
        if (t == null) warn(`${app.repo}: no CHANGELOG.md at ${tag}; its summary is empty.`);
        return t;
      }, (err) => { warn(`Could not read ${app.repo}'s CHANGELOG.md at ${tag}; its summary is empty: ${err.message}`); return null; }));
    }
    return changelogs.get(key);
  };

  let repos = [];
  try {
    repos = await listRepos();
  } catch (err) {
    warn(`Could not list ${OWNER}'s repositories, keeping the app list as it is: ${err.message}`);
  }

  for (const repo of repos) {
    let card;
    try { card = await readCard(repo); } catch (err) { warn(`Could not read ${repo.full_name}/${CARD}: ${err.message}`); continue; }
    if (!card) continue;
    const i = apps.findIndex((a) => a.id === card.id || a.repo === card.repo);
    const merged = mergeCard(i >= 0 ? apps[i] : undefined, card, { names, planned, groups });
    carded.add(merged.repo);
    if (!groups.has(merged.group)) warn(`${repo.full_name}/${CARD}: group "${card.group}" is not in ${FILE}; the page will leave it out.`);
    if (i >= 0) {
      apps[i] = merged;
      console.log(`card   ${card.repo}`);
    } else {
      apps.push(merged);
      console.log(`new    ${card.repo}`);
    }
  }

  for (const app of apps) {
    // A planned app without a card has no repository yet: nothing is asked for it.
    if (app.restricted || typeof app.repo !== "string" || (app.planned && !carded.has(app.repo))) continue;
    const repoName = app.repo.split("/")[1];
    try {
      const list = await listReleases(app.repo);
      const { published, builds, history } = summarizeReleases(list, app);
      try {
        const { parts, skipped, extension } = buildUpdates(list, app);
        for (const msg of skipped) warn(`updates.json: left out ${msg}`);
        const texts = new Map();
        for (const e of Object.values(parts).flatMap((p) => Object.values(p))) if (!texts.has(e.tag)) texts.set(e.tag, await changelogOf(app, e.tag));
        const entry = shapeUpdateEntry(parts, (e) => summaryOf(changelogSection(texts.get(e.tag), e.version, tagPlatform(e.tag))));
        if (entry) updates[repoName] = extension ? { ...entry, extension } : entry;
      } catch (err) {
        warn(`updates.json: could not build ${repoName}'s entry: ${err.message}`);
        if (previous?.apps?.[repoName]) updates[repoName] = previous.apps[repoName];
      }
      app.status = statusOf(app, published);
      if (published.length) delete app.planned; // released: no longer "in development"
      if (Object.keys(builds).length) app.builds = builds; else delete app.builds;
      if (history.length) app.history = history; else delete app.history;
    } catch (err) {
      warn(`Could not read ${app.repo}'s releases, keeping status "${app.status}" and its builds: ${err.message}`);
      if (previous?.apps?.[repoName]) updates[repoName] = previous.apps[repoName];
      else warn(`updates.json: no earlier entry for ${repoName}; it is left out.`);
    }
    const versions = Object.entries(app.builds || {}).map(([p, b]) => `${p} ${b.version}`).join(", ");
    console.log(`${String(app.status).padEnd(12)} ${app.repo}${versions ? `  (${versions})` : ""}`);
  }

  data.apps = apps;
  // When the list changed, the time it changed; the Pages workflow compares the list without this field.
  if (JSON.stringify(apps) !== before) data.updated = new Date().toISOString();
  await writeFile(FILE, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Wrote ${apps.length} apps to ${FILE}.`);
  await writeFile(updatesFile, manifestText(updates, previous));
  console.log(`Wrote ${Object.keys(updates).length} apps to ${updatesFile}.`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
