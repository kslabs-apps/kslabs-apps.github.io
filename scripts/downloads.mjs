// Downloads by others (approximate) per release, platform and app, from GitHub's own release
// counters. See specs/download-counts.md. Nothing runs in any app.
//
//   node scripts/downloads.mjs             the tables
//   node scripts/downloads.mjs --json      the same data as JSON
//   node scripts/downloads.mjs --snapshot  today's data into ks-suite-private/downloads/YYYY-MM-DD.json,
//                                          saved with `architecture.mjs save` (the daily job)
//
// Reads the apps (id, GitHub repository, platforms) from suite-registry.json, planned apps left out, and their published
// releases through `gh api` (read only).
// Our own downloads are subtracted: each release's download-baseline.json (its counts right after
// publishing, {"files": {"<file name>": <count>}}, plus "earlier": the files of earlier releases the
// release run downloaded, [{"release": "<tag>", "file": "<file name>", "count": 1}]) and the private
// ledger downloads/own.json ([{"app": "ks-app", "release": "<tag>", "file": "<file name>", "count": 1}]).
// No dependencies. A failed call or an unreadable baseline or ledger stops the run: partial totals
// are never printed or saved.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry } from "./registry.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PRIVATE = process.env.KS_PRIVATE_DIR || join(ROOT, "..", "ks-suite-private");

export const TITLE = "Downloads by others (approximate)";
const BASELINE = "download-baseline.json";
export const PLATFORMS = ["mac", "windows", "android", "google-tv", "chrome"];
const LABELS = { mac: "Mac", windows: "Windows", android: "Android", "google-tv": "Google TV", chrome: "Chrome" };

// Checksums, signatures, attestations, Play bundles and source archives are never counted.
const NOT_COUNTED = /^sha256sums(\.txt)?$|\.(sha256|sig|asc|minisig|intoto\.jsonl|sigstore(\.json)?|aab|blockmap)$|^latest\.json$|\.(tar\.(xz|gz|bz2|zst)|tgz)$/i;

/**
 * The platform a release file counts for; "skip" for a file that is not counted; null if unknown.
 * `who` is the app's suite id (`ks-tv-launcher`) or its repository ("owner/name") ending in the id.
 */
export function platformOf(name, who) {
  if (name === BASELINE || NOT_COUNTED.test(name)) return "skip";
  const n = name.toLowerCase();
  if (n.endsWith(".dmg")) return "mac";
  if (n.endsWith(".msi") || n.endsWith(".exe")) return "windows";
  if (n.endsWith(".apk")) return /(^|\/)ks-tv-launcher$/.test(who) || n.includes("google-tv") ? "google-tv" : "android";
  if (n.endsWith(".zip") && n.includes("extension")) return "chrome";
  return null;
}

const zero = () => Object.fromEntries(PLATFORMS.map((p) => [p, 0]));
const total = (counts) => PLATFORMS.reduce((n, p) => n + counts[p], 0);

const isCount = (n) => Number.isInteger(n) && n >= 0;

// One of our own downloads: the named strings, and how many.
const isDownload = (e, names) => e && names.every((n) => typeof e[n] === "string" && e[n]) && isCount(e.count);

/**
 * A release's download-baseline.json: `files` holds its own counts by file name; `earlier` the
 * downloads of earlier releases' files made by that release run (empty if the file has none).
 */
export function parseBaseline(text) {
  const { files, earlier = [] } = JSON.parse(text) ?? {};
  if (!files || typeof files !== "object" || Array.isArray(files) || !Object.values(files).every(isCount) ||
    !Array.isArray(earlier) || !earlier.every((e) => isDownload(e, ["release", "file"]))) {
    throw new Error(`${BASELINE} must be {"files": {"<file name>": <count>}, "earlier": [{"release", "file", "count"}]}.`);
  }
  return { files, earlier };
}

/** The ledger of our own downloads, checked; entries for the same file add up. */
export function parseLedger(text) {
  const entries = JSON.parse(text);
  if (!Array.isArray(entries) || !entries.every((e) => isDownload(e, ["app", "release", "file"]))) {
    throw new Error('downloads/own.json must be a list of {"app", "release", "file", "count"}.');
  }
  return entries;
}

/**
 * One app's numbers from the GitHub releases of its repository. Drafts are left out. The latest
 * release is found per platform (apps tag platforms separately): the newest published release,
 * not a pre-release, that has a file for that platform. `baselines` holds each tag's parsed
 * download-baseline.json; `ledger` our own downloads. A release's own baseline counts, the
 * `earlier` downloads any baseline names for its files, and the ledger are subtracted, never below 0.
 */
export function summarize(repo, raw, { baselines = {}, ledger = [], id = repo.split("/")[1] } = {}) {
  const unknown = [], used = new Set();
  const upgradeChecks = Object.values(baselines).flatMap((b) => b.earlier);
  const releases = raw
    .filter((r) => !r.draft)
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .map((r) => {
      const counts = zero(), platforms = new Set(), baseline = baselines[r.tag_name];
      for (const asset of r.assets) {
        const platform = platformOf(asset.name, id);
        if (platform === "skip") continue;
        const own = ledger.filter((e) => e.app === id && e.release === r.tag_name && e.file === asset.name);
        own.forEach((e) => used.add(e));
        const checked = upgradeChecks.filter((e) => e.release === r.tag_name && e.file === asset.name);
        const ours = (baseline?.files[asset.name] ?? 0) + [...own, ...checked].reduce((n, e) => n + e.count, 0);
        const downloads = Math.max(0, asset.download_count - ours);
        if (!platform) { unknown.push({ repo, tag: r.tag_name, asset: asset.name, downloads }); continue; }
        counts[platform] += downloads;
        platforms.add(platform);
      }
      return { tag: r.tag_name, published: r.published_at, prerelease: r.prerelease, includesOwnDownloads: !baseline, platforms: [...platforms], counts, total: total(counts) };
    });
  const latest = {}, latestCounts = zero(), all = zero();
  for (const p of PLATFORMS) {
    const found = releases.find((r) => !r.prerelease && r.platforms.includes(p));
    if (found) { latest[p] = { tag: found.tag, published: found.published, downloads: found.counts[p], includesOwnDownloads: found.includesOwnDownloads }; latestCounts[p] = found.counts[p]; }
    all[p] = releases.reduce((n, r) => n + r.counts[p], 0);
  }
  return {
    repo, id,
    unmatched: ledger.filter((e) => e.app === id && !used.has(e)),
    latest: { platforms: latest, counts: latestCounts, total: total(latestCounts) },
    all: { counts: all, total: total(all) },
    releases, unknown,
  };
}

export function report(apps, { date = new Date(), ledger = [], ledgerFound = true } = {}) {
  const suite = zero(), latestSuite = zero();
  for (const a of apps) for (const p of PLATFORMS) { suite[p] += a.all.counts[p]; latestSuite[p] += a.latest.counts[p]; }
  return {
    title: TITLE,
    generated: date.toISOString(),
    ledgerFound,
    unmatchedOwn: ledger.filter((e) => !apps.some((a) => a.id === e.app) || apps.some((a) => a.unmatched.includes(e))),
    apps: apps.map(({ unknown, unmatched, ...app }) => app),
    suite: { latest: { counts: latestSuite, total: total(latestSuite) }, all: { counts: suite, total: total(suite) } },
    unclassified: apps.flatMap((a) => a.unknown),
  };
}

export function tables(data) {
  const row = (cells) => `| ${cells.join(" | ")} |`;
  const head = (...extra) => [row(["App", ...PLATFORMS.map((p) => LABELS[p]), "Total", ...extra]),
    row(["---", ...PLATFORMS.map(() => "--:"), "--:", ...extra.map(() => "---")])];
  const cells = (counts, has) => PLATFORMS.map((p) => (has(p) ? counts[p] : "-"));
  const published = (a, p) => a.releases.some((r) => r.platforms.includes(p));
  const tags = (a) => {
    const found = Object.entries(a.latest.platforms);
    const unique = [...new Set(found.map(([, v]) => v.tag))];
    const mark = (t) => (found.some(([, v]) => v.tag === t && v.includesOwnDownloads) ? `${t} *` : t);
    if (unique.length < 2) return unique[0] ? mark(unique[0]) : "-";
    return unique.map((t) => `${mark(t)} (${found.filter(([, v]) => v.tag === t).map(([p]) => LABELS[p]).join(", ")})`).join("; ");
  };
  const mixed = (a) => a.releases.filter((r) => r.includesOwnDownloads).length;
  const out = [`${data.title}, ${data.generated.slice(0, 10)}`, "",
    "Counts of release files, with release baselines and our logged downloads taken off. Still in: updater downloads (one per user's update) and bots and scanners (unknown, usually small).",
    "* includes our own downloads: the release has no download-baseline.json.",
    ...(data.ledgerFound ? [] : ["The ledger downloads/own.json was not found: logged downloads are not taken off."]),
    "", "## Latest release of each app", "", ...head("Release")];
  for (const a of data.apps) out.push(row([a.id, ...cells(a.latest.counts, (p) => a.latest.platforms[p]), a.latest.total, tags(a)]));
  out.push(row(["Total", ...PLATFORMS.map((p) => data.suite.latest.counts[p]), data.suite.latest.total, ""]));
  out.push("", "## Each app, all releases", "", ...head("Releases", "Including our own *"));
  for (const a of data.apps) out.push(row([a.id, ...cells(a.all.counts, (p) => published(a, p)), a.all.total, a.releases.length, mixed(a)]));
  out.push("", "## Whole suite, all releases", "", row(["Platform", "Downloads"]), row(["---", "--:"]));
  for (const p of PLATFORMS) out.push(row([LABELS[p], data.suite.all.counts[p]]));
  out.push(row(["Total", data.suite.all.total]));
  out.push("", `Unclassified files (not counted): ${data.unclassified.length || "none"}`);
  for (const u of data.unclassified) out.push(`- ${u.repo} ${u.tag} ${u.asset}: ${u.downloads}`);
  if (data.unmatchedOwn.length) {
    out.push("", "Ledger entries matching no release file (check own.json):");
    for (const e of data.unmatchedOwn) out.push(`- ${e.app} ${e.release} ${e.file}: ${e.count}`);
  }
  return out.join("\n");
}

const run = (cmd, args, options = {}) => execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...options }).trim();

const api = (...args) => run("gh", ["api", ...args]);

function collect() {
  // The registry names each repository; a planned app has none yet.
  const apps = (loadRegistry(ROOT).apps || []).filter((a) => a.state !== "planned" && a.repo);
  const file = join(PRIVATE, "downloads", "own.json");
  const ledgerFound = existsSync(file);
  const ledger = ledgerFound ? parseLedger(readFileSync(file, "utf8")) : [];
  return report(apps.map(({ id, repo }) => {
    const releases = JSON.parse(api("--paginate", "--slurp", `repos/${repo}/releases?per_page=100`)).flat();
    const baselines = {};
    for (const r of releases) {
      const asset = !r.draft && r.assets.find((a) => a.name === BASELINE);
      if (asset) baselines[r.tag_name] = parseBaseline(api("-H", "Accept: application/octet-stream", `repos/${repo}/releases/assets/${asset.id}`));
    }
    return summarize(repo, releases, { baselines, ledger, id });
  }), { ledger, ledgerFound });
}

// The commit is `architecture.mjs save ... -- downloads/`: only files under downloads/ (the snapshots and
// the own.json ledger) are committed, so other work in the private repository is left alone.
function snapshot() {
  if (!existsSync(join(PRIVATE, ".git"))) throw new Error(`${PRIVATE} is not a git repository.`);
  const data = collect();
  const now = new Date(), two = (n) => String(n).padStart(2, "0");
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  mkdirSync(join(PRIVATE, "downloads"), { recursive: true });
  writeFileSync(join(PRIVATE, "downloads", `${day}.json`), `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Wrote downloads/${day}.json: ${data.suite.all.total} downloads by others (approximate), all releases.`);
  console.log(run(process.execPath, [join(ROOT, "scripts", "architecture.mjs"), "save", `downloads: snapshot ${day}`, "--", "downloads/"]));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes("--snapshot")) snapshot();
    else {
      const data = collect();
      console.log(process.argv.includes("--json") ? JSON.stringify(data, null, 2) : tables(data));
    }
  } catch (e) {
    console.error(`${new Date().toISOString()} ${e.message}`);
    process.exit(1);
  }
}
