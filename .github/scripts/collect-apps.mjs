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
// A failed GitHub call never empties the page: what cannot be read keeps its fallback.
// No dependencies; needs Node 20+. GITHUB_TOKEN (optional) raises the API rate limit.

import { readFile, writeFile } from "node:fs/promises";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FILE = process.argv[2] || "site/apps.json";
const OWNER = process.env.KS_OWNER || "kslabs-apps";
const CARD = "ks-suite.json";
const API = process.env.KS_GITHUB_API || "https://api.github.com"; // the tests point it at a local stub
const REGISTRY = process.env.KS_REGISTRY || fileURLToPath(new URL("../../suite-registry.json", import.meta.url));
const HISTORY = 8; // releases kept per app for the store's version history

const headers = { Accept: "application/vnd.github+json", "User-Agent": "kslabs-pages" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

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

/**
 * From a repository's releases: the newest build of each platform the app lists, the newest release, and recent
 * history. Drafts are skipped; releases are taken highest version first (GitHub's list order is not version order).
 */
export function summarizeReleases(list, app) {
  const releases = (Array.isArray(list) ? list : []).filter((r) => r && !r.draft).sort(newerFirst);
  const repoName = app.repo.split("/")[1].toLowerCase();
  const releasesUrl = `https://github.com/${app.repo}/releases`;
  const builds = {};
  const history = [];
  for (const r of releases) {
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
    for (const p of platforms) {
      builds[p] = { version: plainVersion(tag), tag, date, ...here[p], notes, sums, ...(r.prerelease ? { prerelease: true } : {}) };
    }
    if (history.length < HISTORY) {
      history.push({ version: plainVersion(tag), tag, date, notes, ...(sums ? { sums } : {}), platforms: only ? [only] : platforms, ...(r.prerelease ? { prerelease: true } : {}) });
    }
  }
  const order = (app.platforms || []).concat(Object.keys(builds));
  const sortedBuilds = Object.fromEntries(Object.entries(builds).sort(([a], [b]) => order.indexOf(a) - order.indexOf(b)));
  return { published: releases, builds: sortedBuilds, history };
}

function statusOf(app, published) {
  if (!published.length) return "coming-soon";
  if (app.status === "beta") return "beta";
  return published.some((r) => !r.prerelease) ? "released" : "beta";
}

async function main() {
  const data = JSON.parse(await readFile(FILE, "utf8"));
  const apps = Array.isArray(data.apps) ? data.apps : [];
  const groups = new Set((data.groups || []).map((g) => g.id));
  const { names, planned } = readRegistry();
  const carded = new Set();
  const before = JSON.stringify(apps);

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
    try {
      const { published, builds, history } = summarizeReleases(await get(`/repos/${app.repo}/releases?per_page=30`), app);
      app.status = statusOf(app, published);
      if (published.length) delete app.planned; // released: no longer "in development"
      if (Object.keys(builds).length) app.builds = builds; else delete app.builds;
      if (history.length) app.history = history; else delete app.history;
    } catch (err) {
      warn(`Could not read ${app.repo}'s releases, keeping status "${app.status}" and its builds: ${err.message}`);
    }
    const versions = Object.entries(app.builds || {}).map(([p, b]) => `${p} ${b.version}`).join(", ");
    console.log(`${String(app.status).padEnd(12)} ${app.repo}${versions ? `  (${versions})` : ""}`);
  }

  data.apps = apps;
  // When the list changed, the time it changed; the Pages workflow compares the list without this field.
  if (JSON.stringify(apps) !== before) data.updated = new Date().toISOString();
  await writeFile(FILE, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Wrote ${apps.length} apps to ${FILE}.`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
