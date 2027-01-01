// KS Labs site: the landing page and the KS Labs Store. Draws the product pillars, the latest releases and the
// store (search, pillar and platform filters, app cards with per-platform version pills, an app detail sheet)
// from apps.json, which the Pages workflow rebuilds from GitHub (.github/scripts/collect-apps.mjs): every app,
// each platform's newest build, its release notes, SHA256SUMS and version history. An app without a release
// shows a calm "coming soon", never a download link. Plain JavaScript, no build step, no libraries, no requests
// to any other site.
"use strict";

(() => {
  const STORAGE_LANGUAGE = "kslabs.language";
  const STORAGE_THEME = "kslabs.theme"; // also read by theme-init.js
  const THEMES = ["light", "dark"];
  const LANGUAGES = ["en", "hi"];
  const STATUSES = ["released", "beta", "coming-soon"];

  // Lucide icons (ISC licence), inlined so nothing is loaded from another site.
  const LUCIDE = {
    github: '<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
    code2: '<path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/>',
    gamepad2: '<line x1="6" x2="10" y1="11" y2="11"/><line x1="8" x2="8" y1="9" y2="13"/><line x1="15" x2="15.01" y1="12" y2="12"/><line x1="18" x2="18.01" y1="10" y2="10"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/>',
    linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/>',
    tv: '<rect width="20" height="15" x="2" y="7" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/>',
    monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
    laptop: '<path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"/>',
    smartphone: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
    plug: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
    layers: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>',
    arrowUpRight: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    arrowDown: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    playCircle: '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>',
    clapperboard: '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    cast: '<path d="M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><path d="M2 12a9 9 0 0 1 8 8"/><path d="M2 16a5 5 0 0 1 4 4"/><line x1="2" x2="2.01" y1="20" y2="20"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    shieldCheck: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    hardDriveDownload: '<path d="M12 2v8"/><path d="m16 6-4 4-4-4"/><rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6 18h.01"/><path d="M10 18h.01"/>',
    archive: '<path d="M10 12v-1"/><path d="M10 18v-2"/><path d="M10 7V6"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M15.5 22H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v16a2 2 0 0 0 .274 1.01"/><circle cx="10" cy="20" r="2"/>',
    terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
    folderGit: '<path d="M9 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v5"/><circle cx="13" cy="12" r="2"/><path d="M18 19c-2.8 0-5-2.2-5-5v8"/><circle cx="20" cy="19" r="2"/>',
    folderSearch: '<path d="M10.7 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v4.1"/><path d="m21 21-1.9-1.9"/><circle cx="17" cy="17" r="3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
    fileCheck: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m9 15 2 2 4-4"/>',
    fileText: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  };

  // Platform ids allowed in apps.json, in the store's order: their language key and icon.
  const PLATFORMS = {
    android: { key: "platform.android", icon: "smartphone" },
    "google-tv": { key: "platform.googleTv", icon: "tv" },
    macos: { key: "platform.macos", icon: "laptop" },
    windows: { key: "platform.windows", icon: "monitor" },
    chrome: { key: "platform.chrome", icon: "plug" },
    ios: { key: "platform.ios", icon: "smartphone" },
  };
  // The platform chips of the store (iOS has no app yet, so no chip).
  const FILTER_PLATFORMS = ["android", "google-tv", "macos", "windows", "chrome"];

  // Statuses one platform of a released or beta app can have (apps.json "platformStatus").
  const PLATFORM_STATUSES = ["released", "beta"];

  const state = {
    groups: [], apps: [], text: {}, language: "en", updated: "",
    filter: { q: "", pillar: "all", platform: "all", released: false },
    view: "home", openApp: null, cardSeq: 0,
    prevHash: "#store", lastNonAppHash: "#", openedInSession: false, hasRouted: false,
    pendingFocusPillar: null,
  };

  // ---------- Language (ks-utility's language rule) ----------

  // Only real languages are offered (English, Hindi; new ones are appended). On the very first visit the browser's
  // language picks one silently (Hindi when the browser prefers it, else English), and that choice is remembered.
  function firstLanguage(preferred) {
    for (const tag of preferred || []) {
      const primary = String(tag).toLowerCase().split("-")[0];
      if (LANGUAGES.includes(primary)) return primary;
    }
    return "en";
  }

  function savedLanguage() {
    let saved = null;
    try { saved = localStorage.getItem(STORAGE_LANGUAGE); } catch { /* storage blocked */ }
    if (LANGUAGES.includes(saved)) return saved;
    const chosen = firstLanguage(navigator.languages || [navigator.language]);
    saveLanguage(chosen);
    return chosen;
  }

  function saveLanguage(language) {
    try { localStorage.setItem(STORAGE_LANGUAGE, language); } catch { /* storage blocked: the choice lasts for this visit only */ }
  }

  // ---------- Theme (same shape as the language rule: system, or a remembered choice) ----------

  function savedTheme() {
    try { const v = localStorage.getItem(STORAGE_THEME); return THEMES.includes(v) ? v : "system"; } catch { return "system"; }
  }

  function applyTheme(choice) {
    try {
      if (choice === "system") localStorage.removeItem(STORAGE_THEME);
      else localStorage.setItem(STORAGE_THEME, choice);
    } catch { /* storage blocked: the choice lasts for this visit only */ }
    if (choice === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = choice;
  }

  function locale() {
    return state.language === "hi" ? "hi-IN-u-nu-latn" : "en-GB-u-nu-latn";
  }

  function t(key, params) {
    const table = state.text[state.language] || {};
    let text = table[key] ?? state.text.en?.[key] ?? key;
    if (params) text = text.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (m, name) => (name in params ? String(params[name]) : m));
    return text;
  }

  function count(prefix, n) {
    return t(n === 1 ? `${prefix}.one` : `${prefix}.other`, { n });
  }

  function formatDate(iso) {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", year: "numeric" }).format(d);
  }

  function formatSize(bytes) {
    if (!(bytes > 0)) return "";
    const mb = bytes / (1024 * 1024);
    const nf = (digits) => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits });
    if (mb >= 1) return `${nf(mb >= 100 ? 0 : 1).format(mb)} MB`;
    return `${nf(0).format(Math.max(1, Math.round(bytes / 1024)))} KB`;
  }

  // ---------- Small DOM helpers (text is always set with textContent) ----------

  // A text whose **parts** are bold, as nodes: a language file never becomes HTML.
  function rich(key) {
    return t(key).split("**").map((part, i) => (i % 2 ? el("strong", null, part) : part)).filter(Boolean);
  }

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") node.className = v;
      else node.setAttribute(k, v);
    }
    for (const c of children.flat()) if (c != null && c !== false) node.append(c);
    return node;
  }

  function icon(name) {
    const span = document.createElement("span");
    span.innerHTML = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${LUCIDE[name in LUCIDE ? name : "layers"]}</svg>`;
    return span.firstChild;
  }

  const isGitHub = (url) => typeof url === "string" && url.startsWith("https://github.com/");

  // ---------- apps.json ----------

  function validGroup(g) {
    return g && typeof g.id === "string" && /^[a-z0-9-]+$/.test(g.id) && (g.icon == null || typeof g.icon === "string") &&
      LANGUAGES.every((l) => typeof g.title?.[l] === "string" && g.title[l] && (g.note == null || typeof g.note[l] === "string"));
  }

  // A build the page will link: a GitHub address and a version. Anything else is dropped, never linked.
  function validBuild(b) {
    return b && typeof b === "object" && isGitHub(b.url) && typeof b.version === "string" &&
      (b.notes == null || isGitHub(b.notes)) && (b.sums == null || isGitHub(b.sums));
  }

  function validApp(a) {
    const problems = [];
    if (!a || typeof a !== "object") return ["not an object"];
    if (typeof a.id !== "string" || !/^[a-z0-9-]+$/.test(a.id)) problems.push("id");
    if (typeof a.name !== "string" || !a.name) problems.push("name");
    if (typeof a.repo !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(a.repo)) problems.push("repo");
    if (typeof a.icon !== "string") problems.push("icon");
    else if (!(a.icon in LUCIDE)) {
      // A new app's card may name an icon this page does not have yet: draw a generic one.
      console.warn(`apps.json entry ${a.id}: unknown icon "${a.icon}", using "box".`);
      a.icon = "box";
    }
    if (a.restricted != null && typeof a.restricted !== "boolean") problems.push("restricted");
    if (a.planned != null && typeof a.planned !== "boolean") problems.push("planned");
    if (!STATUSES.includes(a.status)) problems.push("status");
    if (!Array.isArray(a.platforms) || !a.platforms.length || !a.platforms.every((p) => p in PLATFORMS)) problems.push("platforms");
    if (a.platformStatus != null && (typeof a.platformStatus !== "object" ||
      !Object.entries(a.platformStatus).every(([p, s]) => a.platforms?.includes(p) && PLATFORM_STATUSES.includes(s)))) problems.push("platformStatus");
    if (a.stack != null && typeof a.stack !== "string") problems.push("stack");
    if (!state.groups.some((g) => g.id === a.group)) problems.push("group");
    if (!a.tagline || !LANGUAGES.every((l) => typeof a.tagline[l] === "string" && a.tagline[l])) problems.push("tagline");
    if (!problems.length) {
      a.builds = Object.fromEntries(Object.entries(a.builds && typeof a.builds === "object" ? a.builds : {})
        .filter(([p, b]) => p in PLATFORMS && validBuild(b)));
      a.history = (Array.isArray(a.history) ? a.history : []).filter((h) => h && typeof h.tag === "string" && (h.notes == null || isGitHub(h.notes)));
    }
    return problems;
  }

  // ---------- App facts ----------

  const groupOf = (app) => state.groups.find((g) => g.id === app.group);
  const hueOf = (app) => `hue-${state.apps.indexOf(app) % 6}`;
  const repoUrl = (app) => `https://github.com/${app.repo}`;
  const releasesUrl = (app) => `${repoUrl(app)}/releases`;
  const platformName = (p) => t(PLATFORMS[p].key);

  // A released app is "released" only once a build is known; a fresh release before the collector's next run
  // still reads as released in apps.json.
  function statusOf(app) {
    return app.restricted ? "coming-soon" : app.status;
  }

  function newestBuild(app) {
    return Object.values(app.builds).sort((a, b) => cmpVersion(b.version, a.version) || String(b.date).localeCompare(String(a.date)))[0] || null;
  }

  function cmpVersion(a, b) {
    const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    return 0;
  }

  function newestDate(app) {
    return Object.values(app.builds).reduce((d, b) => (String(b.date) > d ? String(b.date) : d), "");
  }

  // A platform's label, with "(Beta)" when that platform is in beta but the app is not.
  function withPlatformStatus(app, platform) {
    const label = platformName(platform);
    return app.platformStatus?.[platform] === "beta" && app.status !== "beta"
      ? t("platform.withStatus", { platform: label, status: t("status.beta") }) : label;
  }

  // The platform this page is open on gets the accent on its pill; anything unknown gets none.
  function ownPlatform() {
    const ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return /\b(TV|AFT|BRAVIA|GoogleTV)\b/i.test(ua) ? "google-tv" : "android";
    if (/iPhone|iPad|iPod/i.test(ua)) return null;
    if (/Macintosh|Mac OS X/i.test(ua)) return "macos";
    if (/Windows/i.test(ua)) return "windows";
    return null;
  }

  function orderedPlatforms(app) {
    const own = ownPlatform();
    if (!own || !app.platforms.includes(own)) return app.platforms;
    return [own, ...app.platforms.filter((p) => p !== own)];
  }

  function statusKey(status) {
    return { released: "status.released", beta: "status.beta", "coming-soon": "status.comingSoon" }[status];
  }

  function statusBadge(app) {
    const status = statusOf(app);
    return el("span", { class: "badges" }, el("span", { class: `badge badge-${status}` }, t(statusKey(status))));
  }

  // ---------- Search and filters (fuzzy, phonetic, Hindi & rival-intent aliases) ----------

  const APP_SEARCH_INDEX = {
    "pachisi-ludo": ["ludo", "ks ludo", "ks labs ludo", "pachisi", "board game", "dice", "2v2", "offline game", "no ads game", "ludo king alternative", "लूडो", "पचीसी", "गेम"],
    "griha-hub": ["griha", "griha hub", "ghub", "streamflix", "media server", "home server", "jellyfin", "plex", "emby", "kodi", "lan stream", "movies", "tv server", "गृह", "मीडिया सर्वर"],
    "jaiplayer": ["jaiplayer", "jai player", "japlayer", "jabler", "jplayer", "video player", "media player", "mpv", "vlc", "iina", "mx player", "4k player", "mkv", "iptv", "जय प्लेयर", "वीडियो"],
    "dhan-khata": ["dhan", "khata", "hisab", "easy hisab", "gist money", "expense", "split bill", "budget", "money", "udhar", "धन खाता", "हिसाब", "खर्च"],
    "karya-code": ["karya", "karya code", "code editor", "ai editor", "rust editor", "gpui", "vscode", "cursor", "windsurf", "zed", "ide", "claude", "gemini", "कोड एडिटर"],
    "kosh-explorer": ["kosh", "kosh explorer", "kagaz", "file manager", "file explorer", "dual pane", "finder", "explorer", "receipt", "ocr", "pdf search", "फ़ाइल मैनेजर"],
    "garuda-downloader": ["garuda", "download manager", "idm", "ytdlp", "video downloader", "audio downloader", "fast download", "chrome extension", "डाउनलोड मैनेजर"],
    "agni-forge": ["agni", "forge", "terminal", "shell", "iterm", "warp", "ghostty", "alacritty", "split panes", "टर्मिनल"],
    "potli-zip": ["potli", "zip", "unzip", "7z", "tar", "rar", "archive", "extractor", "winrar", "keka", "आर्काइव"],
    "kavach-vault": ["kavach", "vault", "notes", "ids", "tickets", "password", "encrypted", "offline vault", "safe", "वॉल्ट"],
    "kiran-beam": ["kiran", "beam", "cast", "chromecast", "dlna", "mirror", "projector", "tv cast", "कास्ट"],
    "sushma-tv": ["sushma", "tv launcher", "google tv", "android tv", "launcher", "weather", "subscriptions", "no ads tv", "टीवी लॉन्चर"],
  };

  function editDistanceAtMostOne(a, b) {
    if (a === b) return true;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < la && j < lb) {
      if (a[i] === b[j]) { i++; j++; continue; }
      edits++;
      if (edits > 1) return false;
      if (la > lb) i++;
      else if (lb > la) j++;
      else { i++; j++; }
    }
    return edits + (la - i) + (lb - j) <= 1;
  }

  function phoneticFold(s) {
    return String(s).toLowerCase()
      .replace(/ph/g, "f").replace(/bh/g, "b").replace(/jh/g, "j").replace(/gh/g, "g")
      .replace(/kh/g, "k").replace(/th/g, "t").replace(/dh/g, "d")
      .replace(/[aeiou]+/g, "a").replace(/(.)\1+/g, "$1");
  }

  function haystackTokens(app, rawText) {
    const aliases = APP_SEARCH_INDEX[app.id] || [];
    const base = [rawText, ...aliases].join(" ").toLowerCase();
    const tokens = base.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return { base, aliases, tokens };
  }

  function tokenMatchesApp(tok, info) {
    if (info.base.includes(tok)) return true;
    if (tok.length < 4) return false;
    const pf = phoneticFold(tok);
    for (const candidate of info.tokens) {
      if (candidate.length < 4) continue;
      if (editDistanceAtMostOne(tok, candidate)) return true;
      if (pf.length >= 3 && phoneticFold(candidate).startsWith(pf)) return true;
    }
    return false;
  }

  function haystack(app) {
    const g = groupOf(app);
    const words = [
      app.name, app.id, app.stack || "",
      ...(APP_SEARCH_INDEX[app.id] || []),
      ...LANGUAGES.map((l) => app.tagline[l]),
      ...LANGUAGES.map((l) => g?.title[l] || ""),
    ];
    for (const p of app.platforms) {
      words.push(p, state.text.en?.[PLATFORMS[p].key] || "", state.text.hi?.[PLATFORMS[p].key] || "");
    }
    for (const b of Object.values(app.builds)) words.push(b.version);
    return words.join(" ").toLowerCase();
  }

  function matchesQuery(app, rawQuery, rawText) {
    const q = String(rawQuery || "").trim().toLowerCase();
    if (!q) return true;
    const info = haystackTokens(app, rawText);
    if (info.aliases.some((a) => a.toLowerCase() === q || q.includes(a.toLowerCase()))) {
      return true;
    }
    const parts = q.split(/\s+/).filter(Boolean);
    return parts.every((w) => tokenMatchesApp(w, info));
  }

  function matches(app) {
    const { q, pillar, platform, released } = state.filter;
    if (released && statusOf(app) === "coming-soon") return false;
    if (pillar !== "all" && app.group !== pillar) return false;
    if (platform !== "all" && !app.platforms.includes(platform)) return false;
    if (!q.trim()) return true;
    return matchesQuery(app, q, haystack(app));
  }

  // ---------- Drawing: the landing page ----------

  function drawStatic() {
    const root = document.documentElement;
    root.lang = state.language;
    document.title = state.view === "store" ? `${t("store.title")} · KS Labs` : t("page.title");
    document.querySelector('meta[name="description"]')?.setAttribute("content", t("page.description"));
    for (const node of document.querySelectorAll("[data-t]")) node.textContent = t(node.dataset.t);
    for (const node of document.querySelectorAll("[data-t-rich]")) node.replaceChildren(...rich(node.dataset.tRich));
    for (const node of document.querySelectorAll("[data-t-alt]")) node.setAttribute("alt", t(node.dataset.tAlt));
    for (const node of document.querySelectorAll("[data-t-label]")) node.setAttribute("aria-label", t(node.dataset.tLabel));
    for (const node of document.querySelectorAll("[data-t-placeholder]")) node.setAttribute("placeholder", t(node.dataset.tPlaceholder));
    const langSelect = document.getElementById("lang-select");
    if (langSelect) langSelect.value = state.language;
    const themeSelect = document.getElementById("theme-select");
    if (themeSelect) themeSelect.value = savedTheme();
    const updated = document.getElementById("updated");
    if (updated) updated.textContent = state.updated && formatDate(state.updated) ? t("footer.updated", { date: formatDate(state.updated) }) : "";
  }

  function drawHeroMeta() {
    const node = document.getElementById("hero-meta");
    if (!node || !state.apps.length) return;
    const released = state.apps.filter((a) => statusOf(a) !== "coming-soon").length;
    node.textContent = t("hero.meta", { released, apps: count("store.count", state.apps.length) });
  }

  // The four product pillars: each opens the store with that pillar chosen.
  function drawPillars() {
    const items = state.groups.map((g) => {
      const groupApps = state.apps.filter((a) => a.group === g.id);
      const n = groupApps.length;
      if (!n) return null;
      const live = groupApps.filter((a) => statusOf(a) !== "coming-soon").length;
      const link = el("a", { class: "pillar", href: `#${g.id}`, "data-pillar": g.id },
        el("span", { class: "pillar-icon" }, icon(g.icon in LUCIDE ? g.icon : "layers")),
        el("span", { class: "pillar-text" },
          el("span", { class: "pillar-title" }, g.title[state.language]),
          el("span", { class: "pillar-count" }, t("pillars.summary", { live, total: count("pillars.count", n) }))),
        el("span", { class: "pillar-go" }, icon("chevronRight")));
      return el("li", null, link);
    }).filter(Boolean);
    document.getElementById("pillars")?.replaceChildren(...items);
  }

  function compactPlatformName(p) {
    return p === "google-tv" ? "TV" : platformName(p);
  }

  function homeCard(app) {
    const titleId = `home-app-${app.id}-${state.cardSeq++}`;
    const newest = newestBuild(app);
    const own = ownPlatform();
    const ordered = orderedPlatforms(app);
    const summaryParts = [];
    if (newest) summaryParts.push(`v${newest.version}`);
    for (const p of ordered) summaryParts.push(compactPlatformName(p));

    const primaryPlatform = (own && app.builds[own]) ? own : ordered.find((p) => app.builds[p]);
    const primaryBuild = primaryPlatform ? app.builds[primaryPlatform] : null;
    const primaryLabel = primaryPlatform ? withPlatformStatus(app, primaryPlatform) : "";
    const primarySize = primaryBuild ? formatSize(primaryBuild.size) : "";
    const primaryPill = primaryBuild
      ? el("a", {
          class: primaryPlatform === own ? "vpill is-own" : "vpill",
          href: primaryBuild.url,
          download: "",
          "aria-label": t("pill.download", {
            app: app.name,
            platform: primaryLabel,
            version: primaryBuild.version,
            size: primarySize,
          }),
        }, icon("download"), el("span", { class: "vpill-name" }, primaryLabel), el("span", { class: "vpill-version" }, primarySize ? `v${primaryBuild.version} · ${primarySize}` : `v${primaryBuild.version}`))
      : null;

    return el("li", { "data-app": app.id, class: hueOf(app) },
      el("article", { class: "home-card", "aria-labelledby": titleId },
        el("div", { class: "home-card-head" },
          el("span", { class: "icon-box" }, icon(app.icon)),
          el("div", { class: "home-card-title" },
            el("div", { class: "name-row" },
              el("h3", { id: titleId }, el("a", { href: `#${app.id}`, class: "app-link" }, app.name)),
              statusBadge(app)),
            el("p", { class: "home-card-summary" }, summaryParts.join(" · ")))),
        el("p", { class: "home-card-tagline", lang: state.language }, app.tagline[state.language]),
        el("div", { class: "home-card-foot" },
          primaryPill,
          el("a", { class: "card-details", href: `#${app.id}`, "aria-label": t("card.detailsFor", { app: app.name }) },
            el("span", null, t("card.details")), icon("chevronRight")))));
  }

  // The landing page shows the apps that can be downloaded now in a balanced multi-column showcase grid.
  function drawHomeApps() {
    const box = document.getElementById("home-apps");
    if (!box) return;
    const ready = state.apps.filter((a) => statusOf(a) !== "coming-soon");
    box.closest("section")?.toggleAttribute("hidden", !ready.length);
    if (!ready.length) {
      box.replaceChildren();
      return;
    }
    box.replaceChildren(el("ul", { class: "home-grid" }, ...ready.map(homeCard)));
  }

  // ---------- Drawing: the store ----------

  function chip(group, value, label, pressed, iconName, badgeCount) {
    return el("button", { type: "button", class: "chip", "data-filter": group, "data-value": value, "aria-pressed": String(pressed) },
      iconName ? icon(iconName) : null,
      el("span", null, label),
      badgeCount != null ? el("span", { class: "chip-count" }, String(badgeCount)) : null);
  }

  function drawFilters() {
    const { pillar, platform, released } = state.filter;
    const availableBtn = document.getElementById("available-filter");
    if (availableBtn) availableBtn.setAttribute("aria-pressed", String(released));
    document.getElementById("pillar-filter")?.replaceChildren(
      chip("pillar", "all", t("store.allPillars"), pillar === "all", null, state.apps.length),
      ...state.groups
        .map((g) => ({ g, n: state.apps.filter((a) => a.group === g.id).length }))
        .filter(({ n }) => n > 0)
        .map(({ g, n }) => chip("pillar", g.id, g.title[state.language], pillar === g.id, g.icon, n)));
    document.getElementById("platform-filter")?.replaceChildren(
      chip("platform", "all", t("store.allPlatforms"), platform === "all"),
      ...FILTER_PLATFORMS.filter((p) => state.apps.some((a) => a.platforms.includes(p)))
        .map((p) => chip("platform", p, platformName(p), platform === p, PLATFORMS[p].icon)));
    const search = document.getElementById("store-search");
    const homeSearch = document.getElementById("home-search");
    if (search && search.value !== state.filter.q) search.value = state.filter.q;
    if (homeSearch && homeSearch.value !== state.filter.q) homeSearch.value = state.filter.q;
  }

  // One pill per platform: a released build downloads its exact file; a platform without one is a quiet label.
  function versionPills(app) {
    const own = ownPlatform();
    const items = orderedPlatforms(app).map((p) => {
      const b = app.builds[p];
      const label = withPlatformStatus(app, p);
      if (!b) {
        return el("li", null, el("span", { class: "vpill is-soon", title: t("pill.soon", { platform: label }) },
          icon(PLATFORMS[p].icon), el("span", { class: "vpill-name" }, label),
          el("span", { class: "visually-hidden" }, `: ${t("sheet.notYet")}`)));
      }
      const size = formatSize(b.size);
      return el("li", null, el("a", {
        class: p === own ? "vpill is-own" : "vpill", href: b.url, download: "",
        "aria-label": t("pill.download", { app: app.name, platform: label, version: b.version, size }),
      }, icon("download"), el("span", { class: "vpill-name" }, label), el("span", { class: "vpill-version" }, `v${b.version}`)));
    });
    return el("ul", { class: "vpills", "aria-label": t("platforms.label") }, ...items);
  }

  // The KS Labs card: icon, name, status, repository, release meta, tagline; below, the stack, the
  // per-platform version pills (each downloads that platform's file), release notes, SHA256SUMS and details.
  function card(app) {
    const titleId = `app-${app.id}-${state.cardSeq++}`;
    const newest = newestBuild(app);
    const date = newest ? formatDate(newestDate(app)) : "";
    const headMeta = newest
      ? el("span", { class: "card-version-meta" }, date ? `v${newest.version} · ${date}` : `v${newest.version}`)
      : el("span", { class: "platform-pill" },
          el("span", { class: "visually-hidden" }, `${t("platforms.label")}: `),
          app.platforms.map((p) => withPlatformStatus(app, p)).join(" · "));

    const head = el("div", { class: "card-head" },
      el("div", { class: "card-title" },
        el("span", { class: "icon-box" }, icon(app.icon)),
        el("div", null,
          el("div", { class: "name-row" }, el("h4", { id: titleId }, el("a", { href: `#${app.id}`, class: "app-link" }, app.name)), statusBadge(app)),
          app.planned ? el("span", { class: "repo-id" }, app.id) : el("a", { class: "repo-id", href: repoUrl(app) }, app.id))),
      headMeta);

    const meta = el("p", { class: "card-meta" });
    if (app.stack) meta.append(el("span", null, app.stack));

    const actions = el("div", { class: "actions" });
    if (newest) {
      actions.append(versionPills(app));
      const links = el("div", { class: "card-links" });
      if (newest.notes) links.append(el("a", { href: newest.notes }, icon("fileText"), el("span", null, t("card.notes"))));
      if (newest.sums) links.append(el("a", { href: newest.sums }, icon("fileCheck"), el("span", null, t("card.sums"))));
      links.append(el("a", { class: "card-details", href: `#${app.id}`, "aria-label": t("card.detailsFor", { app: app.name }) },
        el("span", null, t("card.details")), icon("chevronRight")));
      actions.append(links);
    } else {
      actions.append(el("span", { class: "muted soon-note" }, t(app.planned ? "status.plannedNote" : "status.comingSoonNote")));
      const links = el("div", { class: "card-links" });
      if (!app.planned) links.append(el("a", { href: repoUrl(app) }, icon("code"), el("span", null, t("sheet.source"))));
      links.append(el("a", { class: "card-details", href: `#${app.id}`, "aria-label": t("card.detailsFor", { app: app.name }) },
        el("span", null, t("card.details")), icon("chevronRight")));
      actions.append(links);
    }

    return el("li", { "data-app": app.id, class: hueOf(app) },
      el("article", { class: "card", "aria-labelledby": titleId },
        head,
        el("p", { class: "tagline", lang: state.language }, app.tagline[state.language]),
        el("div", { class: "card-foot" }, meta.children.length ? meta : null, actions)));
  }

  const STATUS_ORDER = { released: 0, beta: 1, "coming-soon": 2 };

  // One section per pillar, in the order of "groups" in apps.json (the KS Labs sections); released apps first.
  function groupSections(apps, prefix) {
    return state.groups.map((g) => {
      const list = apps.filter((a) => a.group === g.id)
        .sort((a, b) => STATUS_ORDER[statusOf(a)] - STATUS_ORDER[statusOf(b)] || state.apps.indexOf(a) - state.apps.indexOf(b));
      if (!list.length) return null;
      const live = list.filter((a) => statusOf(a) !== "coming-soon").length;
      const total = state.filter.released && !state.filter.q.trim() && state.filter.platform === "all"
        ? state.apps.filter((a) => a.group === g.id).length
        : list.length;
      const headingId = `${prefix}-group-${g.id}`;
      return el("section", { class: "group", "data-group": g.id, "aria-labelledby": headingId },
        el("div", { class: "group-head" },
          el("span", { class: "group-icon" }, icon(g.icon in LUCIDE ? g.icon : "layers")),
          el("div", { class: "group-head-text" },
            el("h3", { id: headingId }, el("span", null, g.title[state.language])),
            g.note ? el("p", null, g.note[state.language]) : null),
          el("span", { class: "group-count" }, t("store.groupAvailable", { live, total }))),
        el("ul", { class: "grid" }, ...list.map(card)));
    }).filter(Boolean);
  }

  function drawStore() {
    drawFilters();
    const shown = state.apps.filter(matches);
    const parts = groupSections(shown, "store");
    if (!shown.length) {
      parts.push(el("div", { class: "empty" },
        el("p", null, t("store.empty")),
        el("button", { type: "button", class: "btn btn-outline", "data-clear": "" }, t("store.clear"))));
    }
    document.getElementById("groups").replaceChildren(...parts);
    const status = document.getElementById("result-count");
    if (status) status.textContent = count("store.count", shown.length);
  }

  // ---------- The app sheet (a native <dialog>: focus stays inside, Esc closes) ----------

  function sheetSection(titleKey, iconName, ...children) {
    return el("section", { class: "sheet-section" }, el("h3", null, icon(iconName), el("span", null, t(titleKey))), ...children);
  }

  function sheet(app) {
    const g = groupOf(app);
    const head = el("header", { class: `sheet-head ${hueOf(app)}` },
      el("span", { class: "icon-box icon-box-large" }, icon(app.icon)),
      el("div", { class: "sheet-title" },
        el("h2", { id: "sheet-title" }, app.name),
        el("p", { class: "card-sub" }, el("span", null, g.title[state.language]), statusBadge(app))),
      el("button", { type: "button", class: "btn btn-outline btn-icon sheet-close", "data-close": "", "aria-label": t("sheet.close") }, icon("x")));

    const rows = app.platforms.map((p) => {
      const b = app.builds[p];
      const name = el("span", { class: "build-name" }, icon(PLATFORMS[p].icon), el("span", null, withPlatformStatus(app, p)));
      if (!b) return el("li", { class: "build is-soon" }, name, el("span", { class: "build-meta" }, t("sheet.notYet")));
      const size = formatSize(b.size);
      return el("li", { class: "build" }, name,
        el("span", { class: "build-meta" }, [`v${b.version}`, formatDate(b.date), size].filter(Boolean).join(" · ")),
        el("a", { class: p === ownPlatform() ? "btn btn-small" : "btn btn-outline btn-small", href: b.url, download: "",
          "aria-label": t("pill.download", { app: app.name, platform: platformName(p), version: b.version, size }) },
          icon("download"), el("span", null, t("sheet.download"))));
    });

    const sums = [...new Map(Object.values(app.builds).filter((b) => b.sums).map((b) => [b.sums, b.tag])).entries()];
    const verify = sums.length ? sheetSection("sheet.verify", "fileCheck",
      el("p", { class: "muted" }, t("sheet.verifyText")),
      el("ul", { class: "link-list" }, ...sums.map(([url, tag]) => el("li", null, el("a", { href: url }, t("sheet.sumsFor", { tag })))))) : null;

    const history = app.history.length ? sheetSection("sheet.history", "history",
      el("ol", { class: "history" }, ...app.history.map((h) => el("li", null,
        el("span", { class: "history-tag" }, h.tag),
        el("span", { class: "history-meta" }, [formatDate(h.date), (h.platforms || []).filter((p) => p in PLATFORMS).map(platformName).join(", ")].filter(Boolean).join(" · ")),
        h.notes ? el("a", { href: h.notes }, t("card.notes")) : null)))) : null;

    const androidLike = app.platforms.some((p) => p === "android" || p === "google-tv");
    const install = Object.keys(app.builds).length ? sheetSection("install.heading", "download",
      androidLike ? el("p", { class: "muted" }, t("install.androidText")) : null,
      app.builds.windows ? el("p", { class: "muted" }, t("install.windowsText")) : null,
      app.builds.macos ? el("div", { class: "mac-note muted" },
        el("h4", null, t("install.macTitle")),
        el("p", null, t("install.macText")),
        el("ol", null, ...["install.macStep1", "install.macStep2", "install.macStep3"].map((key) => el("li", null, ...rich(key)))),
        el("p", null, ...rich("install.macWhy")),
        el("p", null, ...rich("install.macUpdates"))) : null) : null;

    return el("div", { class: "sheet-body" }, head,
      el("p", { class: "sheet-tagline", lang: state.language }, app.tagline[state.language]),
      app.stack ? el("p", { class: "sheet-stack" }, t("sheet.stack", { stack: app.stack })) : null,
      sheetSection("sheet.downloads", "download",
        Object.keys(app.builds).length ? null : el("p", { class: "muted" }, t(app.planned ? "status.plannedNote" : "status.comingSoonNote")),
        el("ul", { class: "builds" }, ...rows)),
      verify, history, install,
      el("div", { class: "sheet-links" },
        app.planned ? null : el("a", { class: "btn btn-outline", href: repoUrl(app) }, icon("github"), el("span", null, t("sheet.source"))),
        app.history.length ? el("a", { class: "btn btn-outline", href: releasesUrl(app) }, el("span", null, t("release.all")), icon("arrowUpRight")) : null));
  }

  function openSheet(app) {
    const dialog = document.getElementById("app-dialog");
    if (!dialog) return;
    state.openApp = app.id;
    dialog.replaceChildren(sheet(app));
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
    }
    dialog.querySelector("[data-close]")?.focus();
  }

  function closeSheet() {
    const dialog = document.getElementById("app-dialog");
    state.openApp = null;
    if (dialog?.open) dialog.close();
  }

  // ---------- Views and links ----------
  //   "", #, #home, #top              the landing page
  //   #store, #apps, #play-store      the store (all apps)
  //   #<group-id>, #pillar-<id>       the store, with that pillar chosen
  //   #<app id>                       the store, with that app's sheet open

  function syncHeaderHeight() {
    const h = document.querySelector(".site-header")?.offsetHeight;
    if (h > 0) document.documentElement.style.setProperty("--header-height", `${h}px`);
  }

  function showView(view) {
    state.view = view;
    // theme-init.js sets the same class before the first paint, so a #store link never flashes the landing page.
    document.documentElement.classList.toggle("at-store", view === "store");
    document.title = view === "store" ? `${t("store.title")} · KS Labs` : t("page.title");
    const toggle = document.getElementById("browse-toggle");
    if (toggle) {
      const isStore = view === "store";
      toggle.setAttribute("aria-checked", String(isStore));
      toggle.setAttribute("href", isStore ? "#home" : "#store");
    }
    syncHeaderHeight();
  }

  function route(fromNavigation) {
    const id = decodeURIComponent(location.hash.slice(1));
    const before = state.view;
    const inSession = state.hasRouted;
    state.hasRouted = true;

    if (!id || id === "home" || id === "top") {
      closeSheet();
      state.lastNonAppHash = location.hash || "#";
      showView("home");
      if (fromNavigation && before !== "home") window.scrollTo(0, 0);
      return;
    }
    if (id === "store" || id === "apps" || id === "play-store") {
      closeSheet();
      state.lastNonAppHash = location.hash;
      state.filter.pillar = "all";
      showView("store");
      drawStore();
    } else if (
      (id.startsWith("pillar-") && state.groups.some((g) => g.id === id.slice(7))) ||
      state.groups.some((g) => g.id === id)
    ) {
      closeSheet();
      state.lastNonAppHash = location.hash;
      state.filter.pillar = id.startsWith("pillar-") ? id.slice(7) : id;
      showView("store");
      drawStore();
    } else {
      const app = state.apps.find((a) => a.id === id);
      if (!app) {
        closeSheet();
        state.lastNonAppHash = "#";
        showView("home");
        return;
      }
      state.prevHash = inSession ? (state.lastNonAppHash || "#store") : "#store";
      state.openedInSession = inSession;
      showView("store");
      openSheet(app);
      return;
    }
    if (state.pendingFocusPillar) {
      const focusValue = state.pendingFocusPillar;
      state.pendingFocusPillar = null;
      document.querySelector(`[data-filter="pillar"][data-value="${focusValue}"]`)?.focus();
    }
    if (fromNavigation && before !== "store") {
      window.scrollTo(0, 0);
      document.getElementById("store-heading")?.focus({ preventScroll: true });
    }
  }

  function draw() {
    drawStatic();
    drawHeroMeta();
    drawPillars();
    drawHomeApps();
    drawStore();
    if (state.openApp) {
      const app = state.apps.find((a) => a.id === state.openApp);
      if (app) document.getElementById("app-dialog")?.replaceChildren(sheet(app));
    }
    syncHeaderHeight();
  }

  // ---------- Start ----------

  // The Pages workflow replaces __VERSION__ with the commit id. A page cached from an
  // earlier deploy then asks for that deploy's data files, never newer ones it cannot read.
  const DATA_VERSION = "__VERSION__";

  async function loadJson(path) {
    const res = await fetch(`${path}?v=${DATA_VERSION}`);
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.json();
  }

  function wire() {
    window.addEventListener("hashchange", () => route(true));
    window.addEventListener("resize", syncHeaderHeight);

    document.getElementById("browse-toggle")?.addEventListener("keydown", (e) => {
      if (e.key === " ") {
        e.preventDefault();
        e.currentTarget.click();
      }
    });

    document.getElementById("lang-select")?.addEventListener("change", (e) => {
      if (!LANGUAGES.includes(e.target.value)) return;
      state.language = e.target.value;
      saveLanguage(state.language);
      draw();
    });

    // Theme: System (follows the OS, the default), Light or Dark; the choice is remembered (theme-init.js applies it
    // before the first paint).
    document.getElementById("theme-select")?.addEventListener("change", (e) => {
      applyTheme(THEMES.includes(e.target.value) ? e.target.value : "system");
      drawStatic();
    });

    const search = document.getElementById("store-search");
    search?.addEventListener("input", () => { state.filter.q = search.value; drawStore(); });

    const homeSearch = document.getElementById("home-search");
    const openSearchInStore = (q) => {
      state.filter.q = q;
      state.filter.pillar = "all";
      if (state.view !== "store") {
        location.hash = "#store";
        drawStore();
      } else {
        drawStore();
      }
      if (search && document.activeElement !== search) {
        search.value = q;
        search.focus({ preventScroll: true });
      }
    };
    homeSearch?.addEventListener("input", () => {
      const q = homeSearch.value;
      state.filter.q = q;
      if (q.trim()) openSearchInStore(q);
      else drawStore();
    });
    homeSearch?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        openSearchInStore(homeSearch.value);
      }
    });

    // "/" (or Ctrl/Cmd+K) jumps to the active view's search box.
    document.addEventListener("keydown", (e) => {
      const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || "");
      if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) {
        if (document.getElementById("app-dialog")?.open) return;
        e.preventDefault();
        (state.view === "store" ? search : homeSearch)?.focus();
      }
    });

    document.addEventListener("click", (e) => {
      const quick = e.target.closest?.("[data-quick-query]");
      if (quick) {
        openSearchInStore(quick.dataset.quickQuery || "");
        return;
      }
      const filter = e.target.closest?.("[data-filter]");
      if (filter) {
        const group = filter.dataset.filter;
        const value = filter.dataset.value;
        if (group === "released") {
          state.filter.released = !state.filter.released;
          drawStore();
          document.querySelector('[data-filter="released"]')?.focus();
          return;
        }
        if (group === "pillar") {
          const targetHash = value === "all" ? "#store" : `#${value}`;
          if (location.hash !== targetHash) {
            state.pendingFocusPillar = value;
            location.hash = targetHash;
          } else {
            state.filter.pillar = value;
            drawStore();
            document.querySelector(`[data-filter="pillar"][data-value="${value}"]`)?.focus();
          }
          return;
        }
        state.filter[group] = value;
        drawStore();
        document.querySelector(`[data-filter="${group}"][data-value="${value}"]`)?.focus();
        return;
      }
      if (e.target.closest?.("[data-clear]")) {
        state.filter = { q: "", pillar: "all", platform: "all", released: false };
        if (state.view === "store" && location.hash !== "#store") {
          location.hash = "#store";
        } else {
          drawStore();
        }
        search?.focus();
      }
    });

    const dialog = document.getElementById("app-dialog");
    dialog?.addEventListener("click", (e) => {
      // A click on the backdrop (the dialog itself, outside its body) or the close button closes it.
      if (e.target === dialog || e.target.closest("[data-close]")) dialog.close();
    });
    dialog?.addEventListener("close", () => {
      const id = state.openApp;
      const returnToStore = state.openedInSession;
      const prevHash = state.prevHash || "#store";
      state.openApp = null;
      state.openedInSession = false;
      if (location.hash === `#${id}`) {
        if (returnToStore) history.back();
        else history.replaceState(null, "", prevHash);
      }
      const view = state.view === "store" ? "#store-view" : "#home-view";
      if (id) document.querySelector(`${view} [data-app="${id}"] .app-link`)?.focus({ preventScroll: true });
    });
  }

  async function start() {
    state.language = savedLanguage();

    // Static icons in the HTML: <span data-icon="name"> gets the Lucide icon of that name.
    for (const node of document.querySelectorAll("[data-icon]")) {
      if (LUCIDE[node.dataset.icon]) node.replaceChildren(icon(node.dataset.icon));
    }
    wire();

    let data;
    try {
      const [apps, en, hi] = await Promise.all([loadJson("apps.json"), loadJson("lang/en.json"), loadJson("lang/hi.json")]);
      data = apps;
      state.text = { en, hi };
    } catch (err) {
      console.error("KS Labs page: could not load its data files.", err);
      return; // the static list written by render-static.mjs stays on the page
    }

    state.groups = (Array.isArray(data?.groups) ? data.groups : []).filter((g, i) => {
      if (!validGroup(g)) console.warn(`apps.json group ${i} (${g?.id ?? "?"}) left out: it needs an id and a title in English and Hindi.`);
      return validGroup(g);
    });
    state.apps = (Array.isArray(data?.apps) ? data.apps : []).filter((a, i) => {
      const problems = validApp(a);
      if (problems.length) console.warn(`apps.json entry ${i} (${a?.id ?? "?"}) left out, check: ${problems.join(", ")}`);
      return !problems.length;
    });
    state.updated = typeof data?.updated === "string" ? data.updated : "";
    document.documentElement.classList.add("store-ready");
    draw();
    route(Boolean(location.hash));
  }

  // Expose pure search matcher for automated Node unit testing (no network or DOM side effects).
  if (typeof globalThis !== "undefined") {
    globalThis.__KS_SEARCH__ = {
      APP_SEARCH_INDEX,
      editDistanceAtMostOne,
      phoneticFold,
      matchesQuery: (app, q) => matchesQuery(app, q, [app.name || "", app.id || "", app.stack || "", app.tagline?.en || "", app.tagline?.hi || ""].join(" ")),
    };
  }

  if (typeof document !== "undefined") start();
})();
