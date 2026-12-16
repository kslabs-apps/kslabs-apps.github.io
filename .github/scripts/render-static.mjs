// Writes the app list into index.html as plain HTML, adds structured data (JSON-LD), language
// alternates and share-preview tags for search engines, and writes sitemap.xml and robots.txt.
// Search engines and AI assistants that do not run JavaScript then still see every app; app.js
// replaces the static list when it runs. An app without a release gets its source link and
// "No release yet", never a download link.
//
//   node .github/scripts/render-static.mjs [site dir]   (default: site)
//
// No dependencies; needs Node 20+.

import { realpathSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const SITE = process.argv[2] || "site";
const PAGE = "https://kslabs-apps.github.io/";
const ORG = "https://github.com/kslabs-apps";
const LINKEDIN = "https://www.linkedin.com/in/ks-kumarsumit/";
const START = "<!-- static-apps:start -->";
const END = "<!-- static-apps:end -->";
const LD_START = "<!-- json-ld:start -->";
const LD_END = "<!-- json-ld:end -->";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const replaceBetween = (text, a, b, inner) => {
  const i = text.indexOf(a), j = text.indexOf(b);
  if (i < 0 || j < i) throw new Error(`markers ${a} … ${b} not found`);
  return text.slice(0, i + a.length) + inner + text.slice(j);
};

const PLATFORM = { "google-tv": "Google TV", android: "Android", ios: "iOS", windows: "Windows", macos: "macOS", chrome: "Chrome extension" };
const STATUS = { released: "Released", beta: "Beta", "coming-soon": "Coming soon" };
const OS = { "google-tv": "Android TV", android: "Android", ios: "iOS", windows: "Windows", macos: "macOS", chrome: "ChromeOS" };

/** A platform's label for the static list: "Windows (Beta)" when that platform is in Beta but the app is not. */
export function platformLabel(app, p) {
  const name = PLATFORM[p] || p;
  return app.platformStatus?.[p] === "beta" && app.status !== "beta" ? `${name} (Beta)` : name;
}

/** The "Platforms: ..." text of one app, with each platform's own Beta label. */
export function platformList(app) {
  return app.platforms.map((p) => platformLabel(app, p)).join(", ");
}

/** The links line of one app: a download link only once a release exists. */
export function appLinks(app) {
  const repo = `https://github.com/${app.repo}`;
  if (app.planned) return `In development · <a href="${ORG}">KS Labs on GitHub</a>`;
  if (app.status === "coming-soon") return `No release yet · <a href="${repo}">Source code</a>`;
  return `<a href="${repo}/releases">Download ${esc(app.name)}</a> · <a href="${repo}">Source code</a>`;
}

async function main() {
  const data = JSON.parse(await readFile(`${SITE}/apps.json`, "utf8"));
  const en = JSON.parse(await readFile(`${SITE}/lang/en.json`, "utf8"));
  const apps = data.apps.filter((a) => !a.restricted);

  // 1. The static list, grouped like the page (one section per product pillar).
  const groups = data.groups.map((g) => {
    const list = apps.filter((a) => a.group === g.id);
    if (!list.length) return "";
    const items = list.map((a) => {
      const platforms = platformList(a);
      return `
            <article class="static-app">
              <h4>${esc(a.name)}</h4>
              <p>${esc(a.tagline.en)}</p>
              <p>Platforms: ${esc(platforms)}. ${esc(STATUS[a.status] || a.status)}.${a.stack ? ` Built with ${esc(a.stack)}.` : ""}</p>
              <p>${appLinks(a)}</p>
            </article>`;
    }).join("");
    return `
          <section class="static-group">
            <h3>${esc(g.title.en)}</h3>${items}
          </section>`;
  }).join("");
  const staticHtml = `${groups}
          `;

  // 2. Structured data: the organization, the site, and one SoftwareApplication per app.
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${PAGE}#org`,
        url: PAGE,
        name: "KS Labs",
        founder: { "@type": "Person", name: "Kumar Sumit" },
        sameAs: [ORG, LINKEDIN],
      },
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
          item: {
            "@type": "SoftwareApplication",
            name: a.name,
            description: a.tagline.en,
            applicationCategory: a.group === "offline-games" ? "GameApplication" : a.group === "devtools" ? "UtilitiesApplication" : a.group === "media-home" ? "MultimediaApplication" : "LifestyleApplication",
            operatingSystem: [...new Set(a.platforms.map((p) => OS[p] || p))].join(", "),
            url: a.planned ? `${PAGE}#${a.id}` : `https://github.com/${a.repo}`,
            // no download address until a release exists
            downloadUrl: a.planned || a.status === "coming-soon" ? undefined : `https://github.com/${a.repo}/releases`,
            codeRepository: a.planned ? ORG : `https://github.com/${a.repo}`,
            license: "https://opensource.org/licenses/MIT",
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          },
        })),
      },
    ],
  };
  const ldHtml = `\n  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n  `;

  let page = await readFile(`${SITE}/index.html`, "utf8");
  page = replaceBetween(page, START, END, staticHtml);
  page = replaceBetween(page, LD_START, LD_END, ldHtml);
  // Keep language alternates and share-preview metadata in the deployed HTML even when the source template is
  // edited. This page presents both languages at one canonical URL. The share card carries no account tag.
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

  // 3. Sitemap with language alternates and robots.txt for the GitHub Pages site (served at the organization's root).
  const today = new Date().toISOString().slice(0, 10);
  await writeFile(`${SITE}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>${PAGE}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
    <xhtml:link rel="alternate" hreflang="en" href="${PAGE}" />
    <xhtml:link rel="alternate" hreflang="hi" href="${PAGE}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${PAGE}" />
  </url>
</urlset>
`);
  await writeFile(`${SITE}/robots.txt`, `User-agent: *
Allow: /

Sitemap: ${PAGE}sitemap.xml
`);
  console.log(`Rendered ${apps.length} apps into ${SITE}/index.html; wrote ${SITE}/sitemap.xml and ${SITE}/robots.txt.`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
