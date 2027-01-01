// Writes the app list into index.html as plain HTML, generates rich standalone Bento SEO pages
// at site/<app-id>/index.html (with squircle icons, feature cards, FAQPage JSON-LD, cross-app
// links, Obtainium links on Android, and branded 1200x630 OG SVG cards), canonical redirect pages
// (/ludo/, /griha/, /jai-player/), expanded sitemap.xml (15+ URLs), robots.txt, and llms.txt.
//
// Search engines and AI assistants that do not run JavaScript see every app in full; app.js
// replaces the static list on index.html when it runs. An app without a release gets its source
// link and "No release yet", never a download link.
//
//   node .github/scripts/render-static.mjs [site dir]   (default: site)
//
// No dependencies; needs Node 20+.

import { existsSync, realpathSync } from "node:fs";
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

const APP_COLORS = {
  "pachisi-ludo": { fg: "#ea580c", bg: "#ffedd5", dark: "#3b1806" },
  "griha-hub": { fg: "#6d28d9", bg: "#ede9fe", dark: "#271556" },
  "jaiplayer": { fg: "#0284c7", bg: "#e0f2fe", dark: "#082f49" },
  "karya-code": { fg: "#1d4ed8", bg: "#dbeafe", dark: "#13265c" },
  "dhan-khata": { fg: "#047857", bg: "#d1fae5", dark: "#063224" },
  "kavach-vault": { fg: "#0f766e", bg: "#ccfbf1", dark: "#083330" },
  "garuda-downloader": { fg: "#0369a1", bg: "#e0f2fe", dark: "#0a2d48" },
  "agni-forge": { fg: "#c2410c", bg: "#ffedd5", dark: "#3a1608" },
  "potli-zip": { fg: "#b45309", bg: "#fef3c7", dark: "#382005" },
  "kiran-beam": { fg: "#be185d", bg: "#fce7f3", dark: "#450d29" },
  "sushma-tv": { fg: "#7e22ce", bg: "#f3e8ff", dark: "#2f1152" },
  "kosh-explorer": { fg: "#4338ca", bg: "#e0e7ff", dark: "#1e1b4b" },
};

const LUCIDE_SVG = {
  terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
  hardDriveDownload: '<path d="M12 2v8"/><path d="m16 6-4 4-4-4"/><rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6 18h.01"/><path d="M10 18h.01"/>',
  archive: '<path d="M10 12v-1"/><path d="M10 18v-2"/><path d="M10 7V6"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M15.5 22H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v16a2 2 0 0 0 .274 1.01"/><circle cx="10" cy="20" r="2"/>',
  code2: '<path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/>',
  playCircle: '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>',
  clapperboard: '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  cast: '<path d="M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><path d="M2 12a9 9 0 0 1 8 8"/><path d="M2 16a5 5 0 0 1 4 4"/><line x1="2" x2="2.01" y1="20" y2="20"/>',
  tv: '<rect width="20" height="15" x="2" y="7" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/>',
  shieldCheck: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  gamepad2: '<line x1="6" x2="10" y1="11" y2="11"/><line x1="8" x2="8" y1="9" y2="13"/><line x1="15" x2="15.01" y1="12" y2="12"/><line x1="18" x2="18.01" y1="10" y2="10"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/>',
  folderSearch: '<path d="M10.7 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v4.1"/><path d="m21 21-1.9-1.9"/><circle cx="17" cy="17" r="3"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
};

export const ALIAS_REDIRECTS = [
  { slug: "ludo", targetId: "pachisi-ludo", title: "Pachisi Ludo by KS Labs — Redirecting", desc: "KS Labs Ludo is Pachisi Ludo — free, ad-free, 100% offline Ludo board game for Android." },
  { slug: "griha", targetId: "griha-hub", title: "Griha Hub by KS Labs — Redirecting", desc: "Griha Hub is the free, open-source home media server for Mac, Windows, Android, and Google TV." },
  { slug: "jai-player", targetId: "jaiplayer", title: "JaiPlayer by KS Labs — Redirecting", desc: "JaiPlayer is the native ad-free media player for Android, Google TV, Windows, and macOS." },
];

const APP_KEYWORD_TAGLINES = {
  "pachisi-ludo": "Free Offline Ludo Board Game for Android (No Ads)",
  "griha-hub": "Free Open-Source Home Media Server for Mac, Windows, Android & TV",
  "jaiplayer": "Native Media Player for Android, Google TV, Windows & macOS",
  "karya-code": "Fast Native AI Code Editor in Rust for macOS & Windows",
  "garuda-downloader": "Fast Free Download Manager for macOS, Windows & Chrome",
  "agni-forge": "Fast Private Terminal for macOS & Windows",
  "potli-zip": "Fast Local-First Archive Extractor & Creator for macOS & Windows",
  "kiran-beam": "Cast Videos, Music & Photos to TV or Projector",
  "sushma-tv": "Ad-Free Google TV Launcher with Weather & Subscription Tracker",
  "kavach-vault": "Offline Vault for Notes, IDs & Tickets on Android",
  "dhan-khata": "Private Offline Expense Tracker for Android",
  "kosh-explorer": "Fast Native Dual-Pane File Manager for macOS & Windows",
};

export const APP_SEO_PROFILES = {
  "pachisi-ludo": {
    alternateName: ["KS Labs Ludo", "Pachisi Ludo by KS Labs", "KS Ludo"],
    keywords: ["KS Labs Ludo", "offline Ludo without ads Android", "Ludo APK no internet permission", "2v2 team Ludo offline", "open source Pachisi Ludo", "लूडो"],
    overview: "Pachisi Ludo by KS Labs brings classic Indian Ludo back to Android phones and tablets without banner ads, forced video timers, coins, or account sign-ins. Built natively with Kotlin and Jetpack Compose, the entire offline Ludo game fits in a tiny ~1.7 MB APK that launches instantly and works on flights, trains, or areas with no mobile signal. Choose classic 2-player, 3-player, or 4-player pass-and-play matches, team up in 2v2 cooperative mode, try 1-Token-Out fast games, or challenge smart offline computer AI opponents. Every rule and board label switches cleanly between English and natural Hindi.",
    features: [
      { title: "Zero Ads & Zero Internet Permission", body: "Core gameplay runs 100% offline with zero ad SDKs, zero analytics, and zero pop-up wait timers." },
      { title: "2–4 Players, 2v2 Teams & Smart AI", body: "Play solo against computer bots, pass-and-play with family, or form 2v2 teams with fast 1-Token-Out mode." },
      { title: "Tiny 1.7 MB Bilingual APK", body: "Instant cold launch in English and natural Hindi, verified with published SHA-256 checksums." },
    ],
    faqs: [
      { q: "Does Pachisi Ludo have ads or pop-ups?", a: "No. Pachisi Ludo has zero ads, zero tracking SDKs, zero coins or energy meters, and zero pop-up video timers." },
      { q: "Can I play Pachisi Ludo completely offline?", a: "Yes. Gameplay is 100% offline for 2–4 players, 2v2 teams, 1-Token-Out fast mode, and smart computer AI in a ~1.7 MB Android APK." },
      { q: "Does Pachisi Ludo support Hindi and English?", a: "Yes. Full English and everyday Hindi interfaces are built in and switchable at any time without restarting." },
    ],
    related: ["kavach-vault", "dhan-khata", "jaiplayer"],
  },
  "griha-hub": {
    alternateName: ["Griha Hub by KS Labs", "KS Griha Hub", "Griha Home Media Server"],
    keywords: ["Griha Hub", "Griha media server", "free open source home media server Mac Windows", "lightweight Jellyfin Plex alternative Google TV Android", "local LAN movie streaming no cloud login"],
    overview: "Griha Hub by KS Labs is a free, open-source home media server designed for families who want Plex or Jellyfin convenience without cloud accounts, subscription walls, or complex Docker configuration. Install the lightweight native tray server on your Mac or Windows PC, point it at your movie, show, and music folders, and pair your Android phones and Google TV living-room screens in seconds using a one-time QR code with pinned server keys. Everything streams directly across your home Wi-Fi and local network with zero telemetry, zero ads, and full English and Hindi controls verified by published SHA-256 checksums.",
    features: [
      { title: "Mac & Windows Tray Server", body: "Simple native desktop app replaces complex containers, reverse proxies, and mandatory cloud sign-ins." },
      { title: "One-Time QR Pairing & Key Pinning", body: "Pair Android phones and Google TVs in seconds by scanning a single QR code with pinned server keys." },
      { title: "Private Home LAN Streaming", body: "Your media library stays on your drives with zero ads, zero tracking, and direct local playback." },
    ],
    faqs: [
      { q: "How is Griha Hub different from Plex or Jellyfin?", a: "Griha Hub ships as a native desktop tray server for macOS and Windows with instant one-time QR code pairing for Android and Google TV — no cloud account, no telemetry, and no complex Docker setup." },
      { q: "Which devices can stream from Griha Hub?", a: "Native clients run on Android, Google TV, macOS, and Windows over your local home Wi-Fi or LAN." },
      { q: "Does Griha Hub require an internet connection or subscription?", a: "No. Griha Hub is MIT-licensed, free forever, and streams locally on your network with zero ads." },
    ],
    related: ["jaiplayer", "kiran-beam", "sushma-tv"],
  },
  "jaiplayer": {
    alternateName: ["JaiPlayer by KS Labs", "Jai Player", "KS JaiPlayer"],
    keywords: ["JaiPlayer", "Jai Player", "lightweight video player Google TV Android no ads", "native media player macOS Windows Android TV", "open source VLC IINA MX Player alternative"],
    overview: "JaiPlayer by KS Labs is a fast, ad-free, open-source media player built for Android phones, Google TV living rooms, Windows PCs, and Apple Silicon Macs. Instead of wrapping a heavy web runtime or stuffing the interface with ad banners, JaiPlayer pairs one calm, bilingual English and Hindi UI with a native hardware-accelerated playback engine on every platform. The Android and Google TV builds fit in a tiny ~3.4 MB APK with responsive D-pad remote controls, instant seeking, and zero background trackers — making it a clean, open-source alternative to VLC, IINA, and MX Player for everyday local video and music playback.",
    features: [
      { title: "Native Playback Engine on 4 OSes", body: "Hardware-accelerated engines on Android, Google TV, Windows, and macOS share one consistent interface." },
      { title: "Tiny ~3.4 MB Android & TV APK", body: "Fast startup with full D-pad remote navigation on Google TV and zero banner ads or tracking SDKs." },
      { title: "Open Source & Checksummed", body: "MIT-licensed source code on GitHub with bilingual English and Hindi UI plus SHA-256 release verification." },
    ],
    faqs: [
      { q: "Why is JaiPlayer so fast on Android and Google TV?", a: "JaiPlayer ships as a tiny ~3.4 MB native APK with hardware-accelerated playback, D-pad remote controls built for Google TV, and zero ad banners or background trackers." },
      { q: "Does JaiPlayer work on macOS and Windows too?", a: "Yes. One unified English and Hindi interface pairs with native playback engines across Android, Google TV, Windows, and macOS." },
      { q: "Is JaiPlayer free and open source?", a: "Yes. Every release is MIT-licensed, completely ad-free, and published with SHA-256 checksums on GitHub Releases." },
    ],
    related: ["griha-hub", "kiran-beam", "garuda-downloader"],
  },
  "karya-code": {
    alternateName: ["Karya Code by KS Labs", "KS Code"],
    keywords: ["Karya Code", "Rust AI code editor", "GPUI code editor", "Claude Gemini local AI editor", "no Electron IDE"],
    overview: "Karya Code by KS Labs is a lightweight native AI code editor written in Rust and GPUI for macOS and Windows — zero Electron, zero telemetry, and instant startup. Collaborate with Claude, Gemini, and local open-weight models in one unified conversation thread while keeping full control of your repository and privacy. Every release is MIT-licensed and verified with SHA-256 checksums.",
    features: [
      { title: "Pure Rust & GPUI Speed", body: "No Electron bloat: tiny desktop footprint with crisp GPU-accelerated native rendering." },
      { title: "Unified Cloud & Local AI", body: "Switch seamlessly between Claude, Gemini, and local models inside a single conversation thread." },
      { title: "Private & Open Source", body: "MIT-licensed code with zero hidden tracking, zero ads, and bilingual English and Hindi support." },
    ],
    faqs: [
      { q: "Does Karya Code use Electron?", a: "No. Karya Code is built natively in Rust and GPUI for fast startup and low RAM use on macOS and Windows." },
      { q: "Can I use local AI models with Karya Code?", a: "Yes. Cloud providers (Claude, Gemini) and local open models share the same thread." },
      { q: "Is Karya Code free and open source?", a: "Yes. MIT-licensed on GitHub with SHA-256 checksums published for every release." },
    ],
    related: ["agni-forge", "potli-zip", "garuda-downloader"],
  },
  "dhan-khata": {
    alternateName: ["Dhan Khata by KS Labs", "KS Expense Manager", "Easy Hisab"],
    keywords: ["Dhan Khata", "offline expense tracker Android", "private money manager India", "no ads budget app"],
    overview: "Dhan Khata by KS Labs is a minimal, private, 100% offline expense tracker for Android built around exact integer-paise math. Track daily spending, categories, and personal cash flow without SMS scraping, bank credential requests, cloud uploads, or advertising banners. Full English and Hindi interfaces keep personal finance clear, calm, and completely under your control on your own device.",
    features: [
      { title: "Exact Integer-Paise Privacy", body: "No floating-point rounding bugs and zero bank/SMS scraping — all records stay strictly on your phone." },
      { title: "Offline & Ad-Free Forever", body: "Works without mobile data or accounts, with zero ads, zero trackers, and zero upsells." },
      { title: "Bilingual EN & Hindi UI", body: "Clean Material/Compose design in English and natural Hindi, MIT-licensed with SHA-256 checksums." },
    ],
    faqs: [
      { q: "Does Dhan Khata read my SMS messages or bank logins?", a: "No. Dhan Khata is 100% offline and never scrapes SMS messages or asks for bank credentials." },
      { q: "Is my expense data stored in the cloud?", a: "No. All financial records remain on your Android device." },
      { q: "Does Dhan Khata support Hindi?", a: "Yes. Both English and everyday Hindi are built in and switchable anytime." },
    ],
    related: ["kavach-vault", "pachisi-ludo", "jaiplayer"],
  },
  "kavach-vault": {
    alternateName: ["Kavach Vault by KS Labs", "KS Vault"],
    keywords: ["Kavach Vault", "offline encrypted vault Android", "private ID notes tickets app"],
    overview: "Kavach Vault by KS Labs keeps your personal notes, ID scans, and travel tickets protected strictly offline on your Android device behind a pattern or password lock. Built with zero cloud sync, zero analytics, and zero advertising SDKs, Kavach Vault ensures sensitive documents never leave your phone without your explicit action. Open source under the MIT licence with published SHA-256 checksums.",
    features: [
      { title: "100% Offline Protection", body: "Notes, IDs, and tickets remain strictly local behind your chosen pattern or password lock." },
      { title: "Zero Cloud, Zero Tracking", body: "No servers, no accounts, no ads, and no telemetry SDKs anywhere inside the APK." },
      { title: "English & Hindi Interface", body: "Clean bilingual UI built with Kotlin and Jetpack Compose for fast everyday access." },
    ],
    faqs: [
      { q: "Does Kavach Vault upload my IDs or notes anywhere?", a: "No. Everything is stored locally on your Android device with zero cloud sync." },
      { q: "How is Kavach Vault locked?", a: "Access is protected behind a pattern or password lock right on the device." },
      { q: "Is Kavach Vault free and open source?", a: "Yes. MIT-licensed with SHA-256 checksums published on GitHub Releases." },
    ],
    related: ["dhan-khata", "pachisi-ludo", "garuda-downloader"],
  },
};

function getSeoProfile(app, groupTitle) {
  if (APP_SEO_PROFILES[app.id]) return APP_SEO_PROFILES[app.id];
  const platforms = platformList(app);
  const stack = app.stack ? ` Built with ${app.stack}.` : "";
  return {
    alternateName: [`${app.name} by KS Labs`, `KS ${app.name}`],
    keywords: [app.name, `${app.name} by KS Labs`, "KS Labs", ...app.platforms.map((p) => PLATFORM[p] || p)],
    overview: `${app.name} by KS Labs is a free, open-source, privacy-first app crafted for ${platforms}. ${app.tagline.en}${stack} Unlike ad-supported alternatives, ${app.name} runs locally without hidden trackers, mandatory accounts, or advertising SDKs, while offering a clean interface in both English and everyday Hindi. Every published build comes straight from GitHub Releases with verifiable SHA-256 checksums under the MIT licence so you always know exactly what runs on your device.`,
    features: [
      { title: "Private & Offline-First", body: `Designed so your data stays on your device across ${platforms} with zero tracking.` },
      { title: "Free, MIT & Checksummed", body: "Open source on GitHub with zero ads, zero subscriptions, and SHA-256 verification on every release." },
      { title: "Bilingual EN & Hindi", body: "Clear, accessible interface supporting both English and natural Hindi out of the box." },
    ],
    faqs: [
      { q: `Is ${app.name} free and ad-free?`, a: `Yes. ${app.name} is free, MIT-licensed, and contains zero ads or tracking SDKs.` },
      { q: `Which platforms does ${app.name} support?`, a: `${app.name} supports ${platforms}.` },
      { q: `How can I verify my ${app.name} download?`, a: `Every release publishes a SHA256SUMS file on GitHub Releases so you can verify file integrity before installing.` },
    ],
    related: app.group === "devtools"
      ? ["karya-code", "agni-forge", "garuda-downloader", "potli-zip"].filter((id) => id !== app.id).slice(0, 3)
      : ["griha-hub", "jaiplayer", "kiran-beam", "sushma-tv"].filter((id) => id !== app.id).slice(0, 3),
    groupTitle,
  };
}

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

export function newestVersion(app) {
  const versions = Object.values(app.builds || {}).map((b) => String(b.version || "")).filter(Boolean);
  const key = (v) => v.split(".").map((n) => n.padStart(6, "0")).join(".");
  return versions.sort((a, b) => key(b).localeCompare(key(a)))[0] || "";
}

export function appPageUrl(app) {
  return `${PAGE}${app.id}/`;
}

export function appSeoTitle(app) {
  const kw = APP_KEYWORD_TAGLINES[app.id];
  if (kw) return `${app.name} by KS Labs — ${kw}`;
  return `${app.name} by KS Labs — Free Open-Source App for ${platformList(app)}`;
}

export function appSeoDescription(app) {
  const base = app.tagline?.en || "";
  const extra = app.id === "pachisi-ludo"
    ? " Also known as KS Labs Ludo. 2–4 players, 2v2 teams & computer AI, English & Hindi, zero ads."
    : app.id === "griha-hub"
      ? " Lightweight Jellyfin & Plex alternative with one-time QR pairing, local LAN streaming, zero cloud login."
      : app.id === "jaiplayer"
        ? " Open-source VLC, IINA & MX Player alternative with tiny ~3.4 MB APK and hardware-accelerated playback."
        : ` Free, open-source, no ads, no tracking. Built for ${platformList(app)}.`;
  return `${base}${extra}`.trim();
}

export function buildFounderLd() {
  return {
    "@type": "Person",
    name: "Kumar Sumit",
    url: FOUNDER_GITHUB,
    sameAs: [FOUNDER_GITHUB, LINKEDIN],
  };
}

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
  const profile = getSeoProfile(app);
  const downloadUrl = app.planned || app.status === "coming-soon"
    ? undefined
    : builds.length ? builds.map(([, b]) => b.url) : `https://github.com/${app.repo}/releases`;
  const totalSizes = builds.map(([, b]) => formatBytes(b.size)).filter(Boolean);
  return {
    "@type": "SoftwareApplication",
    "@id": `${appPageUrl(app)}#app`,
    name: app.name,
    alternateName: profile.alternateName,
    description: app.tagline.en,
    applicationCategory: appCategory(app),
    operatingSystem: [...new Set(app.platforms.map((p) => OS[p] || p))].join(", "),
    featureList: profile.features.map((f) => f.title),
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

/** Builds Schema.org JSON-LD graph for a standalone app page (adds FAQPage + VideoGame for pachisi-ludo). */
export function buildAppJsonLd(app, groupTitle) {
  const url = appPageUrl(app);
  const software = buildSoftwareAppItem(app);
  const profile = getSeoProfile(app, groupTitle);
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
    {
      "@type": "FAQPage",
      mainEntity: profile.faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];
  if (app.id === "pachisi-ludo") {
    graph.push({
      "@type": "VideoGame",
      "@id": `${url}#game`,
      name: app.name,
      alternateName: profile.alternateName,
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

function wrapSvgLines(text, maxChars = 58, maxLines = 2) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (let idx = 0; idx < words.length; idx++) {
    const w = words[idx];
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxChars) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      if (lines.length === maxLines - 1) {
        const rest = words.slice(idx).join(" ");
        cur = rest.length > maxChars ? `${rest.slice(0, maxChars - 1).trimEnd()}…` : rest;
        break;
      }
      cur = w;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

/** Generates a crisp branded 1200x630 SVG OpenGraph share card per app (source for .png rasterization). */
export function renderAppOgSvg(app) {
  const colors = APP_COLORS[app.id] || { fg: "#0f766e", bg: "#ccfbf1", dark: "#083330" };
  const iconBody = LUCIDE_SVG[app.icon] || LUCIDE_SVG.box;
  const platforms = platformList(app);
  const version = newestVersion(app);
  const badgeText = version ? `v${version} · ${platforms}` : platforms;
  const lines = wrapSvgLines(app.tagline.en || "", 58, 2);
  const taglineText = lines
    .map((line, i) => `<text x="112" y="${336 + i * 40}" font-family="system-ui, -apple-system, sans-serif" font-size="30" fill="#334155">${esc(line)}</text>`)
    .join("\n  ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${esc(app.name)} by KS Labs">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f4f7fb"/>
      <stop offset="100%" stop-color="${colors.bg}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="64" y="64" width="1072" height="502" rx="36" fill="#ffffff" stroke="${colors.fg}" stroke-opacity="0.22" stroke-width="3"/>
  <rect x="112" y="128" width="128" height="128" rx="32" fill="${colors.bg}"/>
  <g transform="translate(144 160) scale(2.67)" fill="none" stroke="${colors.fg}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${iconBody}</g>
  <text x="280" y="182" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="700" fill="${colors.fg}">KS LABS</text>
  <text x="280" y="246" font-family="system-ui, -apple-system, sans-serif" font-size="64" font-weight="800" fill="#0f172a">${esc(app.name)}</text>
  ${taglineText}
  <rect x="112" y="432" width="460" height="62" rx="31" fill="${colors.fg}"/>
  <text x="148" y="472" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="700" fill="#ffffff">Free · Open Source · Zero Ads</text>
  <text x="608" y="472" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="600" fill="#475569">${esc(badgeText)}</text>
</svg>
`;
}

/** Resolves the social share card URL strictly as a raster PNG (never SVG). */
export function appOgImageUrl(app, siteDir = SITE) {
  const rel = `icons/og/${app.id}.png`;
  return existsSync(join(siteDir, rel)) ? `${PAGE}${rel}` : `${PAGE}icons/og-card.png`;
}

/** Renders the rich, bright rounded Bento HTML page for a single non-restricted app. */
export function renderAppPage(app, groupTitle, allApps = [], siteDir = SITE) {
  const url = appPageUrl(app);
  const title = appSeoTitle(app);
  const desc = appSeoDescription(app);
  const profile = getSeoProfile(app, groupTitle);
  const repo = app.planned ? ORG : `https://github.com/${app.repo}`;
  const version = newestVersion(app);
  const builds = validBuilds(app);
  const notesUrls = [...new Set(builds.map(([, b]) => b.notes).filter(Boolean))];
  const sumsUrls = [...new Set(builds.map(([, b]) => b.sums).filter(Boolean))];
  const ld = JSON.stringify(buildAppJsonLd(app, groupTitle)).replace(/</g, "\\u003c");
  const iconBody = LUCIDE_SVG[app.icon] || LUCIDE_SVG.box;
  const ogImg = appOgImageUrl(app, siteDir);
  const keywords = [
    app.name,
    ...profile.alternateName,
    ...profile.keywords,
    "KS Labs",
    "Kumar Sumit",
    "open source",
    "free",
    "no ads",
    "no tracking",
    "offline-first",
  ].join(", ");

  const hasAndroid = app.platforms.includes("android") || app.platforms.includes("google-tv");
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
    const obtainium = hasAndroid && !app.planned
      ? `<a class="btn btn-outline" href="obtainium://add/${esc(repo)}">Track releases in Obtainium</a>`
      : "";
    const extras = [
      ...notesUrls.map((u) => `<a href="${esc(u)}">Release notes</a>`),
      ...sumsUrls.map((u) => `<a href="${esc(u)}">SHA256SUMS</a>`),
      `<a href="${esc(repo)}">Source code (${esc(app.repo)})</a>`,
    ].join(" · ");
    downloadSection = `
        <div class="intro-actions">
          ${buttons}
          ${obtainium}
        </div>
        <p class="hero-meta">${extras}</p>`;
  }

  const featureCards = profile.features.map((f) => `
          <article class="bento-card">
            <h3>${esc(f.title)}</h3>
            <p>${esc(f.body)}</p>
          </article>`).join("");

  const faqHtml = profile.faqs.map((f) => `
          <details class="faq-item" open>
            <summary>${esc(f.q)}</summary>
            <p>${esc(f.a)}</p>
          </details>`).join("");

  const relatedApps = (profile.related || [])
    .map((id) => allApps.find((a) => a.id === id))
    .filter(Boolean);
  const relatedHtml = relatedApps.length
    ? `\n      <section class="notes wrap">\n        <div class="panel">\n          <h2>Works great with</h2>\n          <div class="related-grid">${relatedApps.map((rel) => {
        const relIcon = LUCIDE_SVG[rel.icon] || LUCIDE_SVG.box;
        return `\n            <a class="related-card" data-app="${esc(rel.id)}" href="${esc(appPageUrl(rel))}">\n              <span class="icon-box"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${relIcon}</svg></span>\n              <span><strong>${esc(rel.name)}</strong><br><span class="muted">${esc(platformList(rel))}</span></span>\n            </a>`;
      }).join("")}\n          </div>\n        </div>\n      </section>`
    : "";

  const hiSummary = app.tagline?.hi
    ? `\n        <section class="panel" lang="hi">\n          <h2>हिंदी में जानकारी</h2>\n          <p>${esc(app.tagline.hi)}</p>\n          <p>मुफ़्त, ओपन-सोर्स (MIT लाइसेंस), बिना विज्ञापन और बिना ट्रैकिंग के। हर रिलीज़ के साथ SHA-256 चेकसम GitHub Releases पर उपलब्ध है।</p>\n        </section>`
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
  <meta property="og:image" content="${esc(ogImg)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(app.name)} by KS Labs">
  <meta property="og:locale" content="en_US">
  <meta property="og:locale:alternate" content="hi_IN">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${esc(ogImg)}">
  <meta name="theme-color" media="(prefers-color-scheme: light)" content="#f4f7fb">
  <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0b0f17">
  <link rel="icon" href="../icons/kslabs.svg" type="image/svg+xml">
  <link rel="manifest" href="../manifest.webmanifest">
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

  <main data-app="${esc(app.id)}">
    <div class="view view-home">
      <div class="wrap">
        <section class="app-page-hero">
          <a class="back" href="${PAGE}">← Back to KS Labs</a>
          <div class="intro-main">
            <span class="icon-box icon-box-hero" aria-hidden="true">
              <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${iconBody}</svg>
            </span>
            <div class="intro-text">
              <h1>${esc(app.name)}</h1>
              <p class="byline">by KS Labs · created by <a href="${FOUNDER_GITHUB}">Kumar Sumit</a></p>
              <p class="lead">${esc(app.tagline.en)}</p>
              <ul class="trust-pills" aria-label="Highlights">
                <li class="trust-pill trust-green">${esc(STATUS[app.status] || app.status)}${version ? ` · v${esc(version)}` : ""}</li>
                <li class="trust-pill trust-blue">${esc(platformList(app))}</li>
                <li class="trust-pill trust-violet">MIT Open Source</li>
                <li class="trust-pill trust-amber">Zero Ads · SHA-256</li>
              </ul>
            </div>
          </div>
          ${downloadSection}
        </section>

        <section class="bento-grid" aria-label="Key features">${featureCards}
        </section>
      </div>

      <section class="notes wrap">
        <div class="panel">
          <h2>About ${esc(app.name)}</h2>
          <p>${esc(profile.overview)}</p>
          <p>Also searched as: ${esc(profile.alternateName.join(" · "))}. Built for ${esc(platformList(app))}${groupTitle ? ` in ${esc(groupTitle)}` : ""}${app.stack ? ` using ${esc(app.stack)}` : ""}. Every KS Labs release ships directly from GitHub Releases with zero advertising networks, zero hidden telemetry, and reproducible SHA-256 checksums.</p>
          <p><a href="${esc(repo)}">GitHub repository</a> · <a href="${ORG}">KS Labs on GitHub</a> · <a href="${FOUNDER_GITHUB}">Kumar Sumit on GitHub</a> · <a href="${LINKEDIN}">LinkedIn</a></p>
        </div>${hiSummary}
      </section>

      <section class="notes wrap">
        <div class="panel">
          <h2>Frequently asked questions</h2>
          <div class="faq-list">${faqHtml}
          </div>
        </div>
      </section>${relatedHtml}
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

/** Renders a canonical redirect page (e.g. /ludo/ -> /pachisi-ludo/, /griha/ -> /griha-hub/, /jai-player/ -> /jaiplayer/). */
export function renderAliasRedirectPage(alias) {
  const target = `${PAGE}${alias.targetId}/`;
  const repo = `${ORG}/${alias.targetId}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="referrer" content="no-referrer">
  <title>${esc(alias.title)}</title>
  <meta name="description" content="${esc(alias.desc)}">
  <link rel="canonical" href="${target}">
  <meta http-equiv="refresh" content="0; url=${target}">
  <meta name="robots" content="index, follow">
  <link rel="icon" href="../icons/kslabs.svg" type="image/svg+xml">
  <link rel="stylesheet" href="../theme.css">
  <link rel="stylesheet" href="../style.css">
</head>
<body>
  <main class="wrap">
    <h1>${esc(alias.title.replace(" — Redirecting", ""))}</h1>
    <p>Redirecting to <a href="${target}">${target}</a>.</p>
    <p><a href="${repo}">Source code on GitHub</a> · <a href="${FOUNDER_GITHUB}">Kumar Sumit</a></p>
  </main>
</body>
</html>
`;
}

export function renderLudoRedirectPage() {
  return renderAliasRedirectPage(ALIAS_REDIRECTS[0]);
}

/** Builds sitemap.xml with root + every non-restricted app page + active alias redirects. */
export function buildSitemapXml(apps, today) {
  const entries = [
    { loc: PAGE, changefreq: "daily", priority: "1.0" },
    ...apps.map((a) => ({
      loc: appPageUrl(a),
      changefreq: a.status === "coming-soon" ? "monthly" : "weekly",
      priority: ["pachisi-ludo", "griha-hub", "jaiplayer"].includes(a.id) || a.status !== "coming-soon" ? "0.9" : "0.7",
    })),
  ];
  for (const alias of ALIAS_REDIRECTS) {
    if (apps.some((a) => a.id === alias.targetId)) {
      entries.push({ loc: `${PAGE}${alias.slug}/`, changefreq: "monthly", priority: "0.6" });
    }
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

/** Builds machine-readable site/llms.txt cataloging KS Labs, aliases, founder, pillars, and every app. */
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
    `Aliases: "KS Labs Ludo" → Pachisi Ludo (${PAGE}pachisi-ludo/), "Griha" / "Jellyfin alternative" → Griha Hub (${PAGE}griha-hub/), "Jai Player" / "jabler" → JaiPlayer (${PAGE}jaiplayer/).`,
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
      const profile = getSeoProfile(a, g.title.en);
      lines.push(`- [${a.name}](${appPageUrl(a)}): ${a.tagline.en}`);
      lines.push(`  - Also known as: ${profile.alternateName.join(", ")}`);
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
    '  <meta name="keywords" content="KS Labs, free apps, open-source, privacy-first, no ads, no tracking, Android, Google TV, macOS, Windows, Pachisi Ludo, Griha Hub, JaiPlayer">',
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

  // Emit standalone per-app Bento SEO pages + branded 1200x630 SVG OpenGraph sources (HTML uses .png only).
  const ogDir = join(SITE, "icons", "og");
  await mkdir(ogDir, { recursive: true });
  for (const app of apps) {
    const dir = join(SITE, app.id);
    await mkdir(dir, { recursive: true });
    await writeFile(join(ogDir, `${app.id}.svg`), renderAppOgSvg(app));
    await writeFile(join(dir, "index.html"), renderAppPage(app, pillar[app.group], apps, SITE));
  }

  // Emit canonical redirect alias pages (/ludo/, /griha/, /jai-player/).
  let aliasCount = 0;
  for (const alias of ALIAS_REDIRECTS) {
    if (!apps.some((a) => a.id === alias.targetId)) continue;
    const aliasDir = join(SITE, alias.slug);
    await mkdir(aliasDir, { recursive: true });
    await writeFile(join(aliasDir, "index.html"), renderAliasRedirectPage(alias));
    aliasCount++;
  }

  const today = new Date().toISOString().slice(0, 10);
  await writeFile(join(SITE, "sitemap.xml"), buildSitemapXml(apps, today));
  await writeFile(
    join(SITE, "robots.txt"),
    `User-agent: *\nAllow: /\n\nSitemap: ${PAGE}sitemap.xml\n`,
  );
  await writeFile(join(SITE, "llms.txt"), buildLlmsTxt(data, apps));

  const totalPages = apps.length + aliasCount;
  console.log(
    `Rendered ${apps.length} apps into ${SITE}/index.html, ${totalPages} standalone/alias pages, ${apps.length} OG SVGs, sitemap.xml (${1 + totalPages} URLs), robots.txt, and llms.txt.`,
  );
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
