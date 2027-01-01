#!/usr/bin/env node
// Spec 93 — Sync KS Labs & Pachisi Ludo SEO metadata across GitHub user profile,
// org profile, README templates, and all KS Labs repositories.
//
// DEFAULTS TO --dry-run (prints plan, makes ZERO live GitHub mutations).
// Pass explicit --apply ONLY after owner approval.
//
// Usage:
//   node scripts/sync-github-seo.mjs [--dry-run] [--apply] [--only <csv>] [--write-templates <dir>]

import { spawnSync } from "node:child_process";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const GH_KS = join(HERE, "gh-ks.sh");

export const PERSONAL_PROFILE = {
  login: "kumasumit",
  company: "@kslabs-apps",
  blog: "https://kslabs-apps.github.io/",
  bio: "Founder of KS Labs (@kslabs-apps) — building fast, offline-first, ad-free native apps in Rust & Kotlin (Karya Code, Griha Hub, Pachisi Ludo, Dhan Khata).",
  pinnedRepos: [
    "kslabs-apps/kslabs-apps.github.io",
    "kslabs-apps/karya-code",
    "kslabs-apps/pachisi-ludo",
    "kslabs-apps/griha-hub",
    "kslabs-apps/jaiplayer",
    "kslabs-apps/kosh-explorer",
  ],
};

export const ORG_PROFILE = {
  org: "kslabs-apps",
  name: "KS Labs",
  blog: "https://kslabs-apps.github.io/",
  pinnedRepos: [
    "kslabs-apps/kslabs-apps.github.io",
    "kslabs-apps/pachisi-ludo",
    "kslabs-apps/karya-code",
    "kslabs-apps/griha-hub",
    "kslabs-apps/jaiplayer",
    "kslabs-apps/garuda-downloader",
  ],
};

export const REPO_SEO_CONFIG = [
  {
    repo: "kslabs-apps/pachisi-ludo",
    description:
      "Pachisi Ludo by KS Labs — Free, ad-free 100% offline Ludo board game for Android (2–4 players, 2v2 teams & computer AI, English & Hindi, zero internet permission).",
    homepage: "https://kslabs-apps.github.io/pachisi-ludo/",
    topics: [
      "ks-labs", "kslabs", "ludo", "ludo-game", "pachisi", "board-game",
      "offline-game", "android-game", "android", "kotlin", "jetpack-compose",
      "no-ads", "no-tracking", "hindi", "open-source", "privacy",
    ],
  },
  {
    repo: "kslabs-apps/karya-code",
    description:
      "Karya Code by KS Labs — Fast, lightweight native AI code editor in Rust & GPUI for macOS and Windows (Claude, Gemini & local models in one thread). No Electron, no tracking.",
    homepage: "https://kslabs-apps.github.io/karya-code/",
    topics: [
      "ks-labs", "kslabs", "ai-code-editor", "code-editor", "rust", "gpui",
      "macos", "windows", "local-ai", "claude", "gemini", "offline-first",
      "no-ads", "no-tracking", "open-source", "privacy",
    ],
  },
  {
    repo: "kslabs-apps/potli-zip",
    description:
      "Potli Zip by KS Labs — Fast, multicore local-first archive extractor & creator (ZIP, TAR, 7z, GZ, XZ) for macOS and Windows. Free, open source, no tracking.",
    homepage: "https://kslabs-apps.github.io/potli-zip/",
    topics: [
      "ks-labs", "kslabs", "archive-extractor", "zip", "7z", "tar",
      "kotlin-multiplatform", "compose-desktop", "macos", "windows",
      "offline-first", "no-ads", "no-tracking", "open-source", "privacy",
    ],
  },
  {
    repo: "kslabs-apps/kslabs-apps.github.io",
    description:
      "KS Labs — Official storefront & workspace hub for free, open-source, offline-first, ad-free apps across Android, Google TV, macOS, and Windows.",
    homepage: "https://kslabs-apps.github.io/",
    topics: [
      "ks-labs", "kslabs", "github-pages", "open-source", "privacy-first",
      "offline-first", "no-ads", "no-tracking", "android", "google-tv",
      "macos", "windows", "rust", "kotlin", "hindi",
    ],
  },
  {
    repo: "kslabs-apps/ks-core",
    description:
      "KS Core by KS Labs — Shared Rust & Kotlin utilities, updater, cryptographic verification, file indexing, media probing, and bilingual tooling for KS Labs apps.",
    homepage: "https://kslabs-apps.github.io/",
    topics: [
      "ks-labs", "kslabs", "rust", "kotlin", "kotlin-multiplatform",
      "shared-library", "file-index", "signed-updates", "media-probe",
      "i18n", "hindi", "open-source", "no-tracking", "privacy",
    ],
  },
  {
    repo: "kslabs-apps/kosh-explorer",
    description:
      "Kosh Explorer by KS Labs — Calm, fast native dual-pane file manager in Rust & GPUI with instant indexing and offline receipt search for macOS and Windows.",
    homepage: "https://kslabs-apps.github.io/",
    topics: [
      "ks-labs", "kslabs", "file-manager", "file-explorer", "dual-pane",
      "rust", "gpui", "macos", "windows", "offline-first", "ocr",
      "no-ads", "no-tracking", "hindi", "open-source",
    ],
  },
  {
    repo: "kslabs-apps/agni-forge",
    description:
      "Agni Forge by KS Labs — Fast, private native terminal for macOS and Windows with tabs, split panes, themes, and profiles. Zero ads, zero tracking.",
    homepage: "https://kslabs-apps.github.io/agni-forge/",
    topics: [
      "ks-labs", "kslabs", "terminal", "terminal-emulator", "rust", "tauri",
      "typescript", "macos", "windows", "split-panes", "offline-first",
      "no-ads", "no-tracking", "open-source", "privacy",
    ],
  },
  {
    repo: "kslabs-apps/garuda-downloader",
    description:
      "Garuda Downloader by KS Labs — Free, fast download manager for images, audio, and video across macOS, Windows, and Chrome. Up to 20x faster, no tracking.",
    homepage: "https://kslabs-apps.github.io/garuda-downloader/",
    topics: [
      "ks-labs", "kslabs", "download-manager", "rust", "tauri", "chrome-extension",
      "macos", "windows", "video-downloader", "offline-first", "no-ads",
      "no-tracking", "hindi", "open-source", "privacy",
    ],
  },
  {
    repo: "kslabs-apps/jaiplayer",
    description:
      "JaiPlayer by KS Labs — Native media player for Android, Google TV, Windows, and macOS with dedicated playback engines on each platform. Zero ads.",
    homepage: "https://kslabs-apps.github.io/jaiplayer/",
    topics: [
      "ks-labs", "kslabs", "media-player", "video-player", "android",
      "google-tv", "android-tv", "windows", "macos", "kotlin-multiplatform",
      "no-ads", "no-tracking", "hindi", "open-source", "privacy",
    ],
  },
  {
    repo: "kslabs-apps/griha-hub",
    description:
      "Griha Hub by KS Labs — Free, open-source home media server for macOS and Windows with native Android and Google TV streaming clients.",
    homepage: "https://kslabs-apps.github.io/griha-hub/",
    topics: [
      "ks-labs", "kslabs", "media-server", "home-media", "self-hosted",
      "streaming", "android", "google-tv", "macos", "windows",
      "kotlin-multiplatform", "no-ads", "no-tracking", "open-source", "privacy",
    ],
  },
  {
    repo: "kslabs-apps/kiran-beam",
    description:
      "Kiran Beam by KS Labs — Cast videos, music, and photos from your phone or computer to a TV or projector. Free, open source, local network only.",
    homepage: "https://kslabs-apps.github.io/kiran-beam/",
    topics: [
      "ks-labs", "kslabs", "casting", "screen-casting", "lan-streaming",
      "android", "google-tv", "windows", "macos", "kotlin-multiplatform",
      "no-ads", "no-tracking", "offline-first", "open-source", "privacy",
    ],
  },
  {
    repo: "kslabs-apps/sushma-tv",
    description:
      "Sushma TV by KS Labs — Ad-free Google TV launcher with a glass look, live weather, and streaming subscription renewal tracker.",
    homepage: "https://kslabs-apps.github.io/sushma-tv/",
    topics: [
      "ks-labs", "kslabs", "google-tv", "android-tv", "tv-launcher",
      "kotlin", "jetpack-compose", "compose-for-tv", "no-ads", "no-tracking",
      "weather", "hindi", "open-source", "privacy",
    ],
  },
  {
    repo: "kslabs-apps/kavach-vault",
    description:
      "Kavach Vault by KS Labs — 100% offline encrypted vault for notes, IDs, and tickets on Android behind a pattern or password. Zero cloud, zero tracking.",
    homepage: "https://kslabs-apps.github.io/kavach-vault/",
    topics: [
      "ks-labs", "kslabs", "vault", "offline-vault", "privacy", "security",
      "android", "kotlin", "jetpack-compose", "encryption", "offline-first",
      "no-ads", "no-tracking", "hindi", "open-source",
    ],
  },
  {
    repo: "kslabs-apps/dhan-khata",
    description:
      "Dhan Khata by KS Labs — Minimal, private offline expense tracker for Android. Integer-paise accuracy, zero ads, zero bank scraping.",
    homepage: "https://kslabs-apps.github.io/dhan-khata/",
    topics: [
      "ks-labs", "kslabs", "expense-tracker", "personal-finance", "budget",
      "offline-first", "android", "kotlin", "jetpack-compose", "india",
      "no-ads", "no-tracking", "hindi", "open-source", "privacy",
    ],
  },
];

export function buildStorefrontBadge(repoCfg) {
  const name = repoCfg.description.split(" by KS Labs")[0];
  return `[![Official Page & Direct Downloads — ${name} by KS Labs](https://img.shields.io/badge/KS%20Labs-Official%20Page%20%26%20Downloads-0f766e?style=for-the-badge)](${repoCfg.homepage})`;
}

export function buildPersonalReadme() {
  return `# Kumar Sumit

Founder of **[KS Labs](https://github.com/kslabs-apps)** — building fast, offline-first, ad-free native apps in Rust and Kotlin.

- **Storefront:** [kslabs-apps.github.io](https://kslabs-apps.github.io/)
- **GitHub Organization:** [github.com/kslabs-apps](https://github.com/kslabs-apps)
- **LinkedIn:** [linkedin.com/in/ks-kumarsumit](https://www.linkedin.com/in/ks-kumarsumit/)

## KS Labs App Showcase

| Pillar | App | Platforms | Links |
|---|---|---|---|
| **Offline Games** | **Pachisi Ludo** — KS Labs Offline Ludo (Zero Ads) | Android | [Page](https://kslabs-apps.github.io/pachisi-ludo/) · [Repo](https://github.com/kslabs-apps/pachisi-ludo) · [Releases](https://github.com/kslabs-apps/pachisi-ludo/releases) |
| **DevTools** | **Karya Code** — Native Rust/GPUI AI Code Editor | macOS · Windows | [Page](https://kslabs-apps.github.io/karya-code/) · [Repo](https://github.com/kslabs-apps/karya-code) |
| **DevTools** | **Kosh Explorer** — Fast Native File Manager | macOS · Windows | [Repo](https://github.com/kslabs-apps/kosh-explorer) |
| **DevTools** | **Garuda Downloader** — Up to 20× Faster Download Manager | macOS · Windows · Chrome | [Page](https://kslabs-apps.github.io/garuda-downloader/) · [Repo](https://github.com/kslabs-apps/garuda-downloader) |
| **DevTools** | **Agni Forge** — Fast Private Terminal | macOS · Windows | [Page](https://kslabs-apps.github.io/agni-forge/) · [Repo](https://github.com/kslabs-apps/agni-forge) |
| **DevTools** | **Potli Zip** — Local-First Archive Extractor & Creator | macOS · Windows | [Page](https://kslabs-apps.github.io/potli-zip/) · [Repo](https://github.com/kslabs-apps/potli-zip) |
| **Media & Home** | **Griha Hub** — Home Media Server & Streaming | macOS · Windows · Android · TV | [Page](https://kslabs-apps.github.io/griha-hub/) · [Repo](https://github.com/kslabs-apps/griha-hub) |
| **Media & Home** | **JaiPlayer** — Native Media Player | Android · TV · Windows · macOS | [Page](https://kslabs-apps.github.io/jaiplayer/) · [Repo](https://github.com/kslabs-apps/jaiplayer) |
| **Media & Home** | **Kiran Beam** — Cast Media to TV or Projector | Android · Windows · macOS · TV | [Page](https://kslabs-apps.github.io/kiran-beam/) · [Repo](https://github.com/kslabs-apps/kiran-beam) |
| **Media & Home** | **Sushma TV** — Ad-Free Google TV Launcher | Google TV | [Page](https://kslabs-apps.github.io/sushma-tv/) · [Repo](https://github.com/kslabs-apps/sushma-tv) |
| **Personal & Privacy** | **Kavach Vault** — Offline Vault for Notes, IDs & Tickets | Android | [Page](https://kslabs-apps.github.io/kavach-vault/) · [Repo](https://github.com/kslabs-apps/kavach-vault) |
| **Personal & Privacy** | **Dhan Khata** — Private Offline Expense Tracker | Android | [Page](https://kslabs-apps.github.io/dhan-khata/) · [Repo](https://github.com/kslabs-apps/dhan-khata) |

Every release is MIT-licensed, ad-free, tracker-free, bilingual (English & Hindi), and published with SHA-256 checksums.
`;
}

export function buildOrgReadme() {
  return `# KS Labs — by Kumar Sumit

Fast, private, offline-first, open-source apps for **Android**, **Google TV**, **macOS**, and **Windows**. Zero ads, zero tracking, English and Hindi.

> **[Browse all apps on kslabs-apps.github.io](https://kslabs-apps.github.io/)** · Founded by **[Kumar Sumit](https://github.com/kumasumit)**

## Trust & Release Model

- **MIT Licensed:** Full source code for every app in this organization.
- **Zero Ads / Zero Tracking:** No ad networks, analytics SDKs, or hidden telemetry.
- **Signed & Checksummed:** Every release publishes \`SHA256SUMS\` directly on GitHub Releases.

## Four Product Pillars

### DevTools
- **[Karya Code](https://kslabs-apps.github.io/karya-code/)** — Lightweight native AI code editor in Rust & GPUI ([Repo](https://github.com/kslabs-apps/karya-code))
- **[Kosh Explorer](https://github.com/kslabs-apps/kosh-explorer)** — Calm, fast dual-pane file manager in Rust & GPUI
- **[Garuda Downloader](https://kslabs-apps.github.io/garuda-downloader/)** — Fast download manager for macOS, Windows & Chrome ([Repo](https://github.com/kslabs-apps/garuda-downloader))
- **[Agni Forge](https://kslabs-apps.github.io/agni-forge/)** — Fast private terminal ([Repo](https://github.com/kslabs-apps/agni-forge))
- **[Potli Zip](https://kslabs-apps.github.io/potli-zip/)** — Multicore local-first archive tool ([Repo](https://github.com/kslabs-apps/potli-zip))

### Media & Home
- **[Griha Hub](https://kslabs-apps.github.io/griha-hub/)** — Free open-source home media server ([Repo](https://github.com/kslabs-apps/griha-hub))
- **[JaiPlayer](https://kslabs-apps.github.io/jaiplayer/)** — Native media player for phone, TV & desktop ([Repo](https://github.com/kslabs-apps/jaiplayer))
- **[Kiran Beam](https://kslabs-apps.github.io/kiran-beam/)** — Cast videos, music & photos to TV ([Repo](https://github.com/kslabs-apps/kiran-beam))
- **[Sushma TV](https://kslabs-apps.github.io/sushma-tv/)** — Ad-free Google TV launcher ([Repo](https://github.com/kslabs-apps/sushma-tv))

### Personal & Privacy
- **[Kavach Vault](https://kslabs-apps.github.io/kavach-vault/)** — 100% offline vault for notes, IDs & tickets ([Repo](https://github.com/kslabs-apps/kavach-vault))
- **[Dhan Khata](https://kslabs-apps.github.io/dhan-khata/)** — Private offline expense tracker ([Repo](https://github.com/kslabs-apps/dhan-khata))

### Offline Games
- **[Pachisi Ludo (KS Labs Ludo)](https://kslabs-apps.github.io/pachisi-ludo/)** — 100% offline Ludo board game for Android, 2–4 players, 2v2 teams & AI, zero ads, zero internet permission ([Repo](https://github.com/kslabs-apps/pachisi-ludo))
`;
}

export function parseArgs(argv) {
  let apply = false;
  let only = null;
  let writeTemplatesDir = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") apply = true;
    else if (a === "--dry-run") apply = false;
    else if (a === "--only" && argv[i + 1]) {
      only = new Set(argv[++i].split(",").map((s) => s.trim()).filter(Boolean));
    } else if (a === "--write-templates" && argv[i + 1]) {
      writeTemplatesDir = resolve(argv[++i]);
    } else if (a === "--help" || a === "-h") {
      return { help: true, apply: false, only: null, writeTemplatesDir: null };
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return { help: false, apply, only, writeTemplatesDir };
}

/** Builds deterministic API command plan covering user profile, org profile, and all KS Labs repos. */
export function buildSeoPlan(only = null) {
  const allow = (key) => !only || only.has(key);
  const actions = [];

  if (allow("user") || allow("kumasumit")) {
    actions.push({
      id: "user",
      summary: "PATCH /user (company, blog, bio)",
      targetRepo: "kumasumit/kumasumit",
      args: [
        "api", "-X", "PATCH", "user",
        "-f", `company=${PERSONAL_PROFILE.company}`,
        "-f", `blog=${PERSONAL_PROFILE.blog}`,
        "-f", `bio=${PERSONAL_PROFILE.bio}`,
      ],
    });
  }

  if (allow("org") || allow("kslabs-apps")) {
    actions.push({
      id: "org",
      summary: "PATCH /orgs/kslabs-apps (name, blog)",
      targetRepo: "kslabs-apps/kslabs-apps.github.io",
      args: [
        "api", "-X", "PATCH", `orgs/${ORG_PROFILE.org}`,
        "-f", `name=${ORG_PROFILE.name}`,
        "-f", `blog=${ORG_PROFILE.blog}`,
      ],
    });
  }

  for (const cfg of REPO_SEO_CONFIG) {
    const shortName = cfg.repo.split("/")[1];
    if (!allow(cfg.repo) && !allow(shortName) && !allow("repos")) continue;
    actions.push({
      id: `repo:${shortName}`,
      summary: `PATCH /repos/${cfg.repo} (description, homepage)`,
      targetRepo: cfg.repo,
      args: [
        "api", "-X", "PATCH", `repos/${cfg.repo}`,
        "-f", `description=${cfg.description}`,
        "-f", `homepage=${cfg.homepage}`,
      ],
    });
    actions.push({
      id: `topics:${shortName}`,
      summary: `PUT /repos/${cfg.repo}/topics (${cfg.topics.length} topics)`,
      targetRepo: cfg.repo,
      args: [
        "api", "-X", "PUT", `repos/${cfg.repo}/topics`,
        "-H", "Accept: application/vnd.github+json",
        "--input", "-",
      ],
      stdin: JSON.stringify({ names: cfg.topics }),
    });
  }

  return actions;
}

const SCOPE_REFRESH_HINT = "gh auth refresh -h github.com -s user,admin:org";

function isMissingScopeError(message) {
  return /\b(?:403|404)\b|not accessible|insufficient|missing.*scope|needs?\s+(?:the\s+)?.*scope|admin:org|read:org/i.test(
    String(message || ""),
  );
}

/** Runs the SEO sync plan; strictly read-only dry-run unless opts.apply === true. */
export function runSync(opts = {}, exec = spawnSync) {
  const apply = opts.apply === true;
  const actions = buildSeoPlan(opts.only || null);
  const templates = {
    "kumasumit-README.md": buildPersonalReadme(),
    "kslabs-apps-org-README.md": buildOrgReadme(),
  };

  if (opts.writeTemplatesDir) {
    mkdirSync(opts.writeTemplatesDir, { recursive: true });
    for (const [name, content] of Object.entries(templates)) {
      writeFileSync(join(opts.writeTemplatesDir, name), content);
    }
  }

  const results = [];
  for (const action of actions) {
    if (!apply) {
      results.push({ id: action.id, status: "dry-run", summary: action.summary });
      continue;
    }
    const res = exec(GH_KS, [action.targetRepo, ...action.args], {
      encoding: "utf8",
      input: action.stdin,
    });
    if (res.status !== 0) {
      const errText = res.stderr || res.stdout || `exit ${res.status}`;
      if ((action.id === "user" || action.id === "org") && isMissingScopeError(errText)) {
        results.push({
          id: action.id,
          status: "skipped-missing-scope",
          summary: action.summary,
          hint: SCOPE_REFRESH_HINT,
        });
        continue;
      }
      throw new Error(`Failed ${action.id}: ${errText}`);
    }
    results.push({ id: action.id, status: "applied", summary: action.summary });
  }

  const counts = {
    applied: results.filter((a) => a.status === "applied").length,
    skippedMissingScope: results.filter((a) => a.status === "skipped-missing-scope").length,
    dryRun: results.filter((a) => a.status === "dry-run").length,
  };

  return {
    mode: apply ? "apply" : "dry-run",
    actions: results,
    counts,
    manualSteps: [
      `Update kumasumit/kumasumit/README.md from generated template (no dead kumasumit/ks-suite links).`,
      `Pin repos on github.com/kumasumit: ${PERSONAL_PROFILE.pinnedRepos.join(", ")}`,
      `Create kslabs-apps/.github with profile/README.md from generated template.`,
      `Pin repos on github.com/kslabs-apps: ${ORG_PROFILE.pinnedRepos.join(", ")}`,
    ],
    templates,
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log("Usage: node scripts/sync-github-seo.mjs [--dry-run] [--apply] [--only <csv>] [--write-templates <dir>]");
    return;
  }
  const out = runSync(opts);
  console.log(`Mode: ${out.mode.toUpperCase()} (${out.actions.length} API action(s))`);
  for (const a of out.actions) {
    console.log(`  [${a.status}] ${a.summary}${a.hint ? ` — run: ${a.hint}` : ""}`);
  }
  if (out.mode === "apply") {
    console.log(
      `\nSummary: ${out.counts.applied} applied, ${out.counts.skippedMissingScope} skipped (missing scope).`,
    );
    if (out.counts.skippedMissingScope > 0) {
      console.log(`Remediation: ${SCOPE_REFRESH_HINT}`);
    }
  }
  console.log("\nManual / Template Steps:");
  for (const step of out.manualSteps) {
    console.log(`  - ${step}`);
  }
  if (out.mode === "dry-run") {
    console.log("\nNo live GitHub mutations were made. Re-run with --apply only after owner approval.");
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
