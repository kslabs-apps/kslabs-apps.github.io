// Writes the app list into index.html as plain HTML, generates standalone crawlable landing pages
// at site/<app-id>/index.html (plus site/ludo/index.html redirecting to /pachisi-ludo/), adds rich
// Schema.org JSON-LD, language alternates and share-preview tags for search engines, and writes
// sitemap.xml, robots.txt, and llms.txt.
//
// Search engines and AI assistants that do not run JavaScript then still see every app; app.js
// replaces the static list on index.html when it runs. An app without a release gets its source
// link and "No release yet", never a download link.
//
//   node .github/scripts/render-static.mjs [site dir]   (default: site)
//
// No dependencies; needs Node 20+.

import { realpathSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = process.argv[2] || "site";
export const PAGE = "https://kslabs-apps.github.io/";
export const ORG = "https://github.com/kslabs-apps";
export const FOUNDER_GITHUB = "https://github.com/kumasumit";
export const LINKEDIN = "https://www.linkedin.com/in/ks-kumarsumit/";

const START = "<!-- static-apps:start -->";
const END = "<!-- static-apps:end -->";
const LD_START = "<!-- json-ld:start -->";
const LD_END = "<!-- json-ld:end -->";

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const replaceBetween = (text, a, b, inner) => {
  const i = text.indexOf(a);
  const j = text.indexOf(b);
  if (i < 0 || j < i) throw new Error(`markers ${a} … ${b} not found`);
  return text.slice(0, i + a.length) + inner + text.slice(j);
};

export const PLATFORM = {
  "google-tv": "Google TV",
  android: "Android",
  ios: "iOS",
  windows: "Windows",
  macos: "macOS",
  chrome: "Chrome extension",
};
const STATUS = { released: "Released", beta: "Beta", "coming-soon": "Coming soon" };
const OS = {
  "google-tv": "Android TV",
  android: "Android",
  ios: "iOS",
  windows: "Windows",
  macos: "macOS",
  chrome: "ChromeOS",
};

const APP_KEYWORD_TAGLINES = {
  "pachisi-ludo": "Free Offline Ludo Board Game for Android (No Ads)",
  "karya-code": "Fast Native AI Code Editor in Rust for macOS & Windows",
  "griha-hub": "Free Open-Source Home Media Server for Mac, Windows, Android & TV",
  "jaiplayer": "Native Media Player for Android, Google TV, Windows & macOS",
  "kiran-beam": "Cast Videos, Music & Photos to TV or Projector",
  "sushma-tv": "Ad-Free Google TV Launcher with Weather & Subscription Tracker",
  "garuda-downloader": "Fast Free Download Manager for macOS, Windows & Chrome",
  "agni-forge": "Fast Private Terminal for macOS & Windows",
  "potli-zip": "Fast Local-First Archive Extractor & Creator for macOS & Windows",
  "kavach-vault": "Offline Vault for Notes, IDs & Tickets on Android",
  "dhan-khata": "Private Offline Expense Tracker for Android",
  "kosh-explorer": "Fast Native Dual-Pane File Manager for macOS & Windows",
};

/** Formats a byte count concisely for release cards (e.g. "1.7 MB"). */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** A platform's label for the static list: "Windows (Beta)" when that platform is in Beta but the app is not. */
export function platformLabel(app, p) {
  const name = PLATFORM[p] || p;
  return app.platformStatus?.[p] === "beta" && app.status !== "beta" ? `${name} (Beta)` : name;
}

/** The "Platforms: ..." text of one app, with each platform's own Beta label. */
export function platformList(app) {
  return app.platforms.map((p) => platformLabel(app, p)).join(", ");
}

/** Returns whether an app has at least one published build URL on GitHub. */
function validBuilds(app) {
  if (app.planned || app.status === "coming-soon") return [];
  return Object.entries(app.builds || {}).filter(([, b]) => b?.url?.startsWith("https://github.com/"));
}

/** The links line of one app: a download link only once a release exists; each platform's exact file when known. */
export function appLinks(app) {
  const repo = `https://github.com/${app.repo}`;
  if (app.planned) return `In development · <a href="${ORG}">KS Labs on GitHub</a>`;
  if (app.status === "coming-soon") return `No release yet · <a href="${repo}">Source code</a>`;
  const builds = validBuilds(app);
  if (!builds.length) return `<a href="${repo}/releases">Download ${esc(app.name)}</a> · <a href="${repo}">Source code</a>`;
  const downloads = builds.map(
    ([p, b]) => `<a href="${esc(b.url)}">Download ${esc(app.name)} ${esc(b.version)} for ${esc(PLATFORM[p] || p)}</a>`,
  );
  const notes = [...new Set(builds.map(([, b]) => b.notes).filter(Boolean))].map((u) => `<a href="${esc(u)}">Release notes</a>`);
  const sums = [...new Set(builds.map(([, b]) => b.sums).filter(Boolean))].map((u) => `<a href="${esc(u)}">SHA256SUMS</a>`);
  return [...downloads, ...notes, ...sums, `<a href="${repo}">Source code</a>`].join(" · ");
}

/** The newest version an app has on any platform, or "". */
export function newestVersion(app) {
  const versions = Object.values(app.builds || {}).map((b) => String(b.version || "")).filter(Boolean);
  const key = (v) => v.split(".").map((n) => n.padStart(6, "0")).join(".");
  return versions.sort((a, b) => key(b).localeCompare(key(a)))[0] || "";
}

/** Canonical URL of a standalone app landing page. */
export function appPageUrl(app) {
  return `${PAGE}${app.id}/`;
}

/** Dedicated SEO `<title>` for an app landing page. */
export function appSeoTitle(app) {
  const kw = APP_KEYWORD_TAGLINES[app.id];
  if (kw) return `${app.name} by KS Labs — ${kw}`;
  const platforms = platformList(app);
  return `${app.name} by KS Labs — Free Open-Source App for ${platforms}`;
}

/** Dedicated `<meta name="description">` for an app landing page. */
export function appSeoDescription(app) {
  const base = app.tagline?.en || "";
  const extra = app.id === "pachisi-ludo"
    ? " Also known as KS Labs Ludo. 2–4 players, 2v2 teams & computer AI, English & Hindi, zero ads."
    : ` Free, open-source, no ads, no tracking. Built for ${platformList(app)}.`;
  return `${base}${extra}`.trim();
}

/** Schema.org Person entity for Kumar Sumit, connecting personal GitHub, org, and LinkedIn. */
export function buildFounderLd() {
  return {
    "@type": "Person",
    name: "Kumar Sumit",
    url: FOUNDER_GITHUB,
    sameAs: [FOUNDER_GITHUB, LINKEDIN],
  };
}

/** Schema.org Organization entity for KS Labs. */
export function buildOrgLd() {
  return {
    "@type": "Organization",
    "@id": `${PAGE}#org`,
    url: PAGE,
    name: "KS Labs",
    founder: buildFounderLd(),
    sameAs: [ORG, LINKEDIN],
  };
}

function appCategory(app) {
  if (app.group === "offline-games") return "GameApplication";
  if (app.group === "devtools") return "UtilitiesApplication";
  if (app.group === "media-home") return "MultimediaApplication";
  return "LifestyleApplication";
}

function buildSoftwareAppItem(app) {
  const builds = validBuilds(app);
  const version = newestVersion(app);
  const downloadUrl = app.planned || app.status === "coming-soon"
    ? undefined
    : builds.length ? builds.map(([, b]) => b.url) : `https://github.com/${app.repo}/releases`;
  const totalSizes = builds.map(([, b]) => formatBytes(b.size)).filter(Boolean);
  return {
    "@type": "SoftwareApplication",
    "@id": `${appPageUrl(app)}#app`,
    name: app.name,
    description: app.tagline.en,
    applicationCategory: appCategory(app),
    operatingSystem: [...new Set(app.platforms.map((p) => OS[p] || p))].join(", "),
    url: appPageUrl(app),
    downloadUrl,
    softwareVersion: version || undefined,
    fileSize: totalSizes.length === 1 ? totalSizes[0] : undefined,
    codeRepository: app.planned ? ORG : `https://github.com/${app.repo}`,
    license: "https://opensource.org/licenses/MIT",
    inLanguage: ["en", "hi"],
    isAccessibleForFree: true,
    author: buildFounderLd(),
    publisher: { "@id": `${PAGE}#org` },
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };
}

/** Builds Schema.org JSON-LD graph for a standalone app page (adds VideoGame for pachisi-ludo). */
export function buildAppJsonLd(app) {
  const url = appPageUrl(app);
  const software = buildSoftwareAppItem(app);
  const graph = [
    buildOrgLd(),
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "KS Labs", item: PAGE },
        { "@type": "ListItem", position: 2, name: app.name, item: url },
      ],
    },
    software,
  ];
  if (app.id === "pachisi-ludo") {
    graph.push({
      "@type": "VideoGame",
      "@id": `${url}#game`,
      name: app.name,
      alternateName: ["KS Labs Ludo", "Pachisi Ludo by KS Labs"],
      description: appSeoDescription(app),
      url,
      gamePlatform: "Android",
      operatingSystem: "Android",
      applicationCategory: "GameApplication",
      genre: "Board Game",
      playMode: ["MultiPlayer", "CoOp", "SinglePlayer"],
      inLanguage: ["en", "hi"],
      softwareVersion: software.softwareVersion,
      downloadUrl: software.downloadUrl,
      codeRepository: software.codeRepository,
      license: "https://opensource.org/licenses/MIT",
      isAccessibleForFree: true,
      author: buildFounderLd(),
      publisher: { "@id": `${PAGE}#org` },
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

/** Renders the standalone, crawlable HTML page for a single non-restricted app. */
export function renderAppPage(app, groupTitle) {
  const url = appPageUrl(app);
  const title = appSeoTitle(app);
  const desc = appSeoDescription(app);
  const repo = app.planned ? ORG : `https://github.com/${app.repo}`;
  const version = newestVersion(app);
  const builds = validBuilds(app);
  const notesUrls = [...new Set(builds.map(([, b]) => b.notes).filter(Boolean))];
  const sumsUrls = [...new Set(builds.map(([, b]) => b.sums).filter(Boolean))];
  const ld = JSON.stringify(buildAppJsonLd(app)).replace(/</g, "\\u003c");
  const keywords = [
    app.name,
    `${app.name} by KS Labs`,
    "KS Labs",
    "Kumar Sumit",
    "open source",
    "free",
    "no ads",
    "no tracking",
    "offline-first",
    ...app.platforms.map((p) => PLATFORM[p] || p),
    ...(app.id === "pachisi-ludo" ? ["KS Labs Ludo", "Ludo", "offline Ludo", "Pachisi", "Android board game"] : []),
  ].join(", ");

  let downloadSection;
  if (app.planned) {
    downloadSection = `<p>In development. Follow updates on <a href="${ORG}">KS Labs on GitHub</a>.</p>`;
  } else if (app.status === "coming-soon") {
    downloadSection = `<p>No release yet. Browse the <a href="${esc(repo)}">source code on GitHub</a>.</p>`;
  } else if (!builds.length) {
    downloadSection = `<p class="intro-actions"><a class="btn" href="${esc(repo)}/releases">Download ${esc(app.name)}</a> <a class="btn btn-outline" href="${esc(repo)}">Source code on GitHub</a></p>`;
  } else {
    const buttons = builds.map(([p, b]) => {
      const sz = formatBytes(b.size);
      const label = `Download ${esc(app.name)} ${esc(b.version)} for ${esc(PLATFORM[p] || p)}${sz ? ` (${esc(sz)})` : ""}`;
      return `<a class="btn" href="${esc(b.url)}">${label}</a>`;
    }).join("\n          ");
    const extras = [
      ...notesUrls.map((u) => `<a href="${esc(u)}">Release notes</a>`),
      ...sumsUrls.map((u) => `<a href="${esc(u)}">SHA256SUMS</a>`),
      `<a href="${esc(repo)}">Source code (${esc(app.repo)})</a>`,
    ].join(" · ");
    downloadSection = `
        <div class="intro-actions">
          ${buttons}
        </div>
        <p class="hero-meta">${extras}</p>`;
  }

  const hiSummary = app.tagline?.hi
    ? `\n        <section class="panel" lang="hi">\n          <h2>हिंदी में जानकारी</h2>\n          <p>${esc(app.tagline.hi)}</p>\n        </section>`
    : "";

  const ludoAlias = app.id === "pachisi-ludo"
    ? `\n        <p class="hero-meta">Looking for <strong>KS Labs Ludo</strong>? Pachisi Ludo is the official ad-free offline Ludo game from KS Labs.</p>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self' https://api.github.com; img-src 'self' data:; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="referrer" content="no-referrer">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="author" content="Kumar Sumit">
  <meta name="keywords" content="${esc(keywords)}">
  <link rel="canonical" href="${esc(url)}">
  <link rel="alternate" hreflang="en" href="${esc(url)}">
  <link rel="alternate" hreflang="hi" href="${esc(url)}">
  <link rel="alternate" hreflang="x-default" href="${esc(url)}">
  <meta name="robots" content="index, follow">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="KS Labs">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${esc(url)}">
  <meta property="og:image" content="${PAGE}icons/og-card.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(app.name)} by KS Labs">
  <meta property="og:locale" content="en_US">
  <meta property="og:locale:alternate" content="hi_IN">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${PAGE}icons/og-card.png">
  <meta name="theme-color" media="(prefers-color-scheme: light)" content="#f7f4ee">
  <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#161513">
  <link rel="icon" href="../icons/kslabs.svg" type="image/svg+xml">
  <link rel="stylesheet" href="../theme.css">
  <link rel="stylesheet" href="../style.css">
  <script type="application/ld+json">${ld}</script>
</head>
<body>
  <header class="site-header">
    <div class="wrap">
      <a class="brand" href="${PAGE}"><img src="../icons/kslabs.svg" alt="">KS Labs</a>
      <div class="controls">
        <a class="btn btn-outline" href="${PAGE}#store">All KS Labs apps</a>
      </div>
    </div>
  </header>

  <main>
    <div class="view view-home">
      <section class="intro wrap">
        <a class="back" href="${PAGE}">← Back to KS Labs</a>
        <div class="intro-main">
          <div class="intro-text">
            <h1>${esc(app.name)}</h1>
            <p class="byline">by KS Labs · created by <a href="${FOUNDER_GITHUB}">Kumar Sumit</a></p>
            <p class="lead">${esc(app.tagline.en)}</p>
            <p class="hero-meta">Platforms: ${esc(platformList(app))} · ${esc(STATUS[app.status] || app.status)}${version ? ` · Version ${esc(version)}` : ""}${groupTitle ? ` · ${esc(groupTitle)}` : ""}${app.stack ? ` · ${esc(app.stack)}` : ""}</p>${ludoAlias}
          </div>
        </div>
        ${downloadSection}
      </section>

      <section class="notes wrap">
        <div class="panel">
          <h2>About ${esc(app.name)}</h2>
          <p>${esc(desc)}</p>
          <p>Free and open-source under the MIT licence. Zero ads, zero tracking, SHA-256 checksums published with every release.</p>
          <p><a href="${esc(repo)}">GitHub repository</a> · <a href="${ORG}">KS Labs on GitHub</a> · <a href="${FOUNDER_GITHUB}">Kumar Sumit on GitHub</a> · <a href="${LINKEDIN}">LinkedIn</a></p>
        </div>${hiSummary}
      </section>
    </div>
  </main>

  <footer class="site-footer">
    <div class="wrap">
      <p>
        <span>Built and released with GitHub Actions</span>
        <a href="${ORG}/kslabs-apps.github.io/blob/main/LICENSE">MIT licence</a>
        <span>No analytics, no cookies.</span>
        <a href="${PAGE}">kslabs-apps.github.io</a>
      </p>
    </div>
  </footer>
</body>
</html>
`;
}

/** Renders the canonical redirect page at site/ludo/index.html -> /pachisi-ludo/. */
export function renderLudoRedirectPage() {
  const target = `${PAGE}pachisi-ludo/`;
  const repo = `${ORG}/pachisi-ludo`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="referrer" content="no-referrer">
  <title>Pachisi Ludo by KS Labs — Redirecting</title>
  <meta name="description" content="KS Labs Ludo is Pachisi Ludo — free, ad-free, 100% offline Ludo board game for Android.">
  <link rel="canonical" href="${target}">
  <meta http-equiv="refresh" content="0; url=${target}">
  <meta name="robots" content="index, follow">
  <link rel="icon" href="../icons/kslabs.svg" type="image/svg+xml">
  <link rel="stylesheet" href="../theme.css">
  <link rel="stylesheet" href="../style.css">
</head>
<body>
  <main class="wrap">
    <h1>Pachisi Ludo by KS Labs</h1>
    <p>Redirecting to <a href="${target}">${target}</a>.</p>
    <p><a href="${repo}">Source code on GitHub</a> · <a href="${FOUNDER_GITHUB}">Kumar Sumit</a></p>
  </main>
</body>
</html>
`;
}

/** Builds sitemap.xml with root + every non-restricted app page + /ludo/ alias when pachisi-ludo exists. */
export function buildSitemapXml(apps, today) {
  const entries = [
    { loc: PAGE, changefreq: "daily", priority: "1.0" },
    ...apps.map((a) => ({
      loc: appPageUrl(a),
      changefreq: a.status === "coming-soon" ? "monthly" : "weekly",
      priority: a.id === "pachisi-ludo" || a.status !== "coming-soon" ? "0.9" : "0.7",
    })),
  ];
  if (apps.some((a) => a.id === "pachisi-ludo")) {
    entries.push({ loc: `${PAGE}ludo/`, changefreq: "monthly", priority: "0.6" });
  }
  const urlBlocks = entries.map((e) => `  <url>
    <loc>${esc(e.loc)}</loc>
    <lastmod>${esc(today)}</lastmod>
    <changefreq>${esc(e.changefreq)}</changefreq>
    <priority>${esc(e.priority)}</priority>
    <xhtml:link rel="alternate" hreflang="en" href="${esc(e.loc)}" />
    <xhtml:link rel="alternate" hreflang="hi" href="${esc(e.loc)}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${esc(e.loc)}" />
  </url>`).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlBlocks}
</urlset>
`;
}

/** Builds machine-readable site/llms.txt cataloging KS Labs, founder, pillars, and every app. */
export function buildLlmsTxt(data, apps) {
  const lines = [
    "# KS Labs",
    "",
    "> Free, open-source (MIT), offline-first apps for Android, Google TV, macOS, and Windows. Zero ads, zero tracking, English and Hindi.",
    "",
    `- Storefront: ${PAGE}`,
    `- GitHub Organization: ${ORG}`,
    `- Founder: Kumar Sumit (${FOUNDER_GITHUB})`,
    `- LinkedIn: ${LINKEDIN}`,
    `- Sitemap: ${PAGE}sitemap.xml`,
    `- Shared Core Library: ${ORG}/ks-core`,
    `- Storefront Repository: ${ORG}/kslabs-apps.github.io`,
    "",
    "Note: Queries for \"KS Labs Ludo\" refer to Pachisi Ludo (" + `${PAGE}pachisi-ludo/` + ").",
    "",
  ];

  for (const g of data.groups) {
    const groupApps = apps.filter((a) => a.group === g.id);
    if (!groupApps.length) continue;
    lines.push(`## ${g.title.en}`, "");
    for (const a of groupApps) {
      const version = newestVersion(a);
      const status = STATUS[a.status] || a.status;
      const repo = a.planned ? ORG : `https://github.com/${a.repo}`;
      lines.push(`- [${a.name}](${appPageUrl(a)}): ${a.tagline.en}`);
      lines.push(`  - Platforms: ${platformList(a)} | Status: ${status}${version ? ` | Version: ${version}` : ""}`);
      lines.push(`  - Repo: ${repo}`);
      if (a.tagline?.hi) lines.push(`  - Hindi: ${a.tagline.hi}`);
      const builds = validBuilds(a);
      if (builds.length) {
        const sums = [...new Set(builds.map(([, b]) => b.sums).filter(Boolean))];
        if (sums.length) lines.push(`  - Checksums: ${sums.join(", ")}`);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}

async function main() {
  const data = JSON.parse(await readFile(`${SITE}/apps.json`, "utf8"));
  const en = JSON.parse(await readFile(`${SITE}/lang/en.json`, "utf8"));
  const apps = data.apps.filter((a) => !a.restricted);

  // 1. The static list, as the store shows it: released apps first, then the ones coming soon, each with its pillar.
  const pillar = Object.fromEntries(data.groups.map((g) => [g.id, g.title.en]));
  const shelf = (title, list) =>
    !list.length
      ? ""
      : `
          <section class="static-group">
            <h3>${esc(title)}</h3>${list
              .map((a) => {
                const version = newestVersion(a);
                return `
            <article class="static-app" id="${esc(a.id)}">
              <h4><a href="${esc(appPageUrl(a))}">${esc(a.name)}</a></h4>
              <p>${esc(a.tagline.en)}</p>
              <p>Platforms: ${esc(platformList(a))}. ${esc(STATUS[a.status] || a.status)}.${version ? ` Version ${esc(version)}.` : ""}${pillar[a.group] ? ` ${esc(pillar[a.group])}.` : ""}${a.stack ? ` Built with ${esc(a.stack)}.` : ""}</p>
              <p>${appLinks(a)}</p>
            </article>`;
              })
              .join("")}
          </section>`;
  const order = (list) => data.groups.flatMap((g) => list.filter((a) => a.group === g.id));
  const staticHtml = `${shelf("Available now", order(apps.filter((a) => a.status !== "coming-soon")))}${shelf("Coming soon", order(apps.filter((a) => a.status === "coming-soon")))}
          `;

  // 2. Structured data: the organization (with founder entity url + sameAs), the site, and one SoftwareApplication per app.
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      buildOrgLd(),
      {
        "@type": "WebSite",
        "@id": `${PAGE}#site`,
        url: PAGE,
        name: "KS Labs",
        description: en["hero.lead"] || "Free, privacy-focused apps with no ads and no tracking.",
        inLanguage: ["en", "hi"],
        publisher: { "@id": `${PAGE}#org` },
      },
      {
        "@type": "ItemList",
        name: "KS Labs apps",
        itemListElement: apps.map((a, i) => ({
          "@type": "ListItem",
          position: i + 1,
          item: buildSoftwareAppItem(a),
        })),
      },
    ],
  };
  const ldHtml = `\n  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n  `;

  let page = await readFile(`${SITE}/index.html`, "utf8");
  page = replaceBetween(page, START, END, staticHtml);
  page = replaceBetween(page, LD_START, LD_END, ldHtml);
  const seoTags = [
    `  <link rel="alternate" hreflang="en" href="${PAGE}">`,
    `  <link rel="alternate" hreflang="hi" href="${PAGE}">`,
    `  <link rel="alternate" hreflang="x-default" href="${PAGE}">`,
    '  <meta name="author" content="Kumar Sumit">',
    '  <meta name="keywords" content="KS Labs, free apps, open-source, privacy-first, no ads, no tracking, Android, Google TV, macOS, Windows">',
    `  <meta property="og:image" content="${PAGE}icons/og-card.png">`,
    '  <meta property="og:image:width" content="1200">',
    '  <meta property="og:image:height" content="630">',
    '  <meta property="og:image:alt" content="KS Labs: free, private open-source apps">',
    '  <meta name="twitter:card" content="summary_large_image">',
    `  <meta name="twitter:image" content="${PAGE}icons/og-card.png">`,
  ];
  for (const tag of seoTags) {
    const key = tag.match(/(?:hreflang="([^"]+)"|name="([^"]+)"|property="([^"]+)")/);
    const value = key?.[1] || key?.[2] || key?.[3];
    const attr = tag.includes("hreflang") ? "hreflang" : tag.includes("property=") ? "property" : "name";
    const pattern = new RegExp(`<link\\b(?=[^>]*\\b${attr}="${value}")[^>]*>|<meta\\b(?=[^>]*\\b${attr}="${value}")[^>]*>`, "i");
    if (pattern.test(page)) page = page.replace(pattern, tag.trim());
    else page = page.replace("</head>", `${tag}\n</head>`);
  }
  await writeFile(`${SITE}/index.html`, page);

  // 3. Emit standalone per-app SEO pages (+ /ludo/ canonical redirect to /pachisi-ludo/).
  for (const app of apps) {
    const dir = join(SITE, app.id);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "index.html"), renderAppPage(app, pillar[app.group]));
  }
  let hasLudoAlias = false;
  if (apps.some((a) => a.id === "pachisi-ludo")) {
    const ludoDir = join(SITE, "ludo");
    await mkdir(ludoDir, { recursive: true });
    await writeFile(join(ludoDir, "index.html"), renderLudoRedirectPage());
    hasLudoAlias = true;
  }

  // 4. Expanded sitemap.xml, robots.txt, and llms.txt.
  const today = new Date().toISOString().slice(0, 10);
  await writeFile(join(SITE, "sitemap.xml"), buildSitemapXml(apps, today));
  await writeFile(
    join(SITE, "robots.txt"),
    `User-agent: *\nAllow: /\n\nSitemap: ${PAGE}sitemap.xml\n`,
  );
  await writeFile(join(SITE, "llms.txt"), buildLlmsTxt(data, apps));

  const pageCount = apps.length + (hasLudoAlias ? 1 : 0);
  console.log(
    `Rendered ${apps.length} apps into ${SITE}/index.html, ${pageCount} standalone pages, sitemap.xml (${1 + pageCount} URLs), robots.txt, and llms.txt.`,
  );
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
