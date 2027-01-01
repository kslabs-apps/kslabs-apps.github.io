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

import { loadRegistry, repoOf } from "./registry.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const GH_KS = join(HERE, "gh-ks.sh");
const REG = loadRegistry(resolve(HERE, ".."));
const ORG = REG.github.org;
const USER_LOGIN = REG.github.login;
const HUB_REPO = REG.hub.repo;
const SITE_URL = REG.site.url;

/** Resolves a suite id (or "hub") to its canonical owner/repo from suite-registry.json. */
const regRepo = (id) => {
  const repo = id === "hub" ? HUB_REPO : repoOf(REG, id);
  if (!repo) throw new Error(`Unknown registry id in sync-github-seo.mjs: ${id}`);
  return repo;
};
const repoUrl = (id) => `https://github.com/${regRepo(id)}`;
const pageUrl = (id) => `${SITE_URL}${regRepo(id).split("/")[1]}/`;

export const PERSONAL_PROFILE = {
  login: USER_LOGIN,
  company: `@${ORG}`,
  blog: SITE_URL,
  bio: `Founder of KS Labs (@${ORG}) — building fast, offline-first, ad-free native apps in Rust & Kotlin (Karya Code, Griha Hub, Pachisi Ludo, Dhan Khata).`,
  pinnedRepos: ["hub", "ks-code", "ks-ludo", "ks-streamflix", "ks-jaiplayer", "kosh-explorer"].map(regRepo),
};

export const ORG_PROFILE = {
  org: ORG,
  name: "KS Labs",
  blog: SITE_URL,
  pinnedRepos: ["hub", "ks-ludo", "ks-code", "ks-streamflix", "ks-jaiplayer", "ks-download-manager"].map(regRepo),
};

export const REPO_SEO_CONFIG = [
  {
    repo: regRepo("ks-ludo"),
    description:
      "Pachisi Ludo by KS Labs — Free, ad-free 100% offline Ludo board game for Android (2–4 players, 2v2 teams & computer AI, English & Hindi, zero internet permission).",
    homepage: pageUrl("ks-ludo"),
    topics: [
      "ks-labs", "kslabs", "ludo", "ludo-game", "pachisi", "board-game",
      "offline-game", "android-game", "android", "kotlin", "jetpack-compose",
      "no-ads", "no-tracking", "hindi", "open-source", "privacy",
    ],
  },
  {
    repo: regRepo("ks-code"),
    description:
      "Karya Code by KS Labs — Fast, lightweight native AI code editor in Rust & GPUI for macOS and Windows (Claude, Gemini & local models in one thread). No Electron, no tracking.",
    homepage: pageUrl("ks-code"),
    topics: [
      "ks-labs", "kslabs", "ai-code-editor", "code-editor", "rust", "gpui",
      "macos", "windows", "local-ai", "claude", "gemini", "offline-first",
      "no-ads", "no-tracking", "open-source", "privacy",
    ],
  },
  {
    repo: regRepo("ks-zipextractor"),
    description:
      "Potli Zip by KS Labs — Fast, multicore local-first archive extractor & creator (ZIP, TAR, 7z, GZ, XZ) for macOS and Windows. Free, open source, no tracking.",
    homepage: pageUrl("ks-zipextractor"),
    topics: [
      "ks-labs", "kslabs", "archive-extractor", "zip", "7z", "tar",
      "kotlin-multiplatform", "compose-desktop", "macos", "windows",
      "offline-first", "no-ads", "no-tracking", "open-source", "privacy",
    ],
  },
  {
    repo: regRepo("hub"),
    description:
      "KS Labs — Official storefront & workspace hub for free, open-source, offline-first, ad-free apps across Android, Google TV, macOS, and Windows.",
    homepage: SITE_URL,
    topics: [
      "ks-labs", "kslabs", "github-pages", "open-source", "privacy-first",
      "offline-first", "no-ads", "no-tracking", "android", "google-tv",
      "macos", "windows", "rust", "kotlin", "hindi",
    ],
  },
  {
    repo: regRepo("ks-utility"),
    description:
      "KS Core by KS Labs — Shared Rust & Kotlin utilities, updater, cryptographic verification, file indexing, media probing, and bilingual tooling for KS Labs apps.",
    homepage: SITE_URL,
    topics: [
      "ks-labs", "kslabs", "rust", "kotlin", "kotlin-multiplatform",
      "shared-library", "file-index", "signed-updates", "media-probe",
      "i18n", "hindi", "open-source", "no-tracking", "privacy",
    ],
  },
  {
    repo: regRepo("kosh-explorer"),
    description:
      "Kosh Explorer by KS Labs — Calm, fast native dual-pane file manager in Rust & GPUI with instant indexing and offline receipt search for macOS and Windows.",
    homepage: SITE_URL,
    topics: [
      "ks-labs", "kslabs", "file-manager", "file-explorer", "dual-pane",
      "rust", "gpui", "macos", "windows", "offline-first", "ocr",
      "no-ads", "no-tracking", "hindi", "open-source",
    ],
  },
  {
    repo: regRepo("ks-forge"),
    description:
      "Agni Forge by KS Labs — Fast, private native terminal for macOS and Windows with tabs, split panes, themes, and profiles. Zero ads, zero tracking.",
    homepage: pageUrl("ks-forge"),
    topics: [
      "ks-labs", "kslabs", "terminal", "terminal-emulator", "rust", "tauri",
      "typescript", "macos", "windows", "split-panes", "offline-first",
      "no-ads", "no-tracking", "open-source", "privacy",
    ],
  },
  {
    repo: regRepo("ks-download-manager"),
    description:
      "Garuda Downloader by KS Labs — Free, fast download manager for images, audio, and video across macOS, Windows, and Chrome. Up to 20x faster, no tracking.",
    homepage: pageUrl("ks-download-manager"),
    topics: [
      "ks-labs", "kslabs", "download-manager", "rust", "tauri", "chrome-extension",
      "macos", "windows", "video-downloader", "offline-first", "no-ads",
      "no-tracking", "hindi", "open-source", "privacy",
    ],
  },
  {
    repo: regRepo("ks-jaiplayer"),
    description:
      "JaiPlayer by KS Labs — Native media player for Android, Google TV, Windows, and macOS with dedicated playback engines on each platform. Zero ads.",
    homepage: pageUrl("ks-jaiplayer"),
    topics: [
      "ks-labs", "kslabs", "media-player", "video-player", "android",
      "google-tv", "android-tv", "windows", "macos", "kotlin-multiplatform",
      "no-ads", "no-tracking", "hindi", "open-source", "privacy",
    ],
  },
  {
    repo: regRepo("ks-streamflix"),
    description:
      "Griha Hub by KS Labs — Free, open-source home media server for macOS and Windows with native Android and Google TV streaming clients.",
    homepage: pageUrl("ks-streamflix"),
    topics: [
      "ks-labs", "kslabs", "media-server", "home-media", "self-hosted",
      "streaming", "android", "google-tv", "macos", "windows",
      "kotlin-multiplatform", "no-ads", "no-tracking", "open-source", "privacy",
    ],
  },
  {
    repo: regRepo("ks-beam"),
    description:
      "Kiran Beam by KS Labs — Cast videos, music, and photos from your phone or computer to a TV or projector. Free, open source, local network only.",
    homepage: pageUrl("ks-beam"),
    topics: [
      "ks-labs", "kslabs", "casting", "screen-casting", "lan-streaming",
      "android", "google-tv", "windows", "macos", "kotlin-multiplatform",
      "no-ads", "no-tracking", "offline-first", "open-source", "privacy",
    ],
  },
  {
    repo: regRepo("ks-tv-launcher"),
    description:
      "Sushma TV by KS Labs — Ad-free Google TV launcher with a glass look, live weather, and streaming subscription renewal tracker.",
    homepage: pageUrl("ks-tv-launcher"),
    topics: [
      "ks-labs", "kslabs", "google-tv", "android-tv", "tv-launcher",
      "kotlin", "jetpack-compose", "compose-for-tv", "no-ads", "no-tracking",
      "weather", "hindi", "open-source", "privacy",
    ],
  },
  {
    repo: regRepo("ks-vault"),
    description:
      "Kavach Vault by KS Labs — 100% offline encrypted vault for notes, IDs, and tickets on Android behind a pattern or password. Zero cloud, zero tracking.",
    homepage: pageUrl("ks-vault"),
    topics: [
      "ks-labs", "kslabs", "vault", "offline-vault", "privacy", "security",
      "android", "kotlin", "jetpack-compose", "encryption", "offline-first",
      "no-ads", "no-tracking", "hindi", "open-source",
    ],
  },
  {
    repo: regRepo("ks-expense-manager"),
    description:
      "Dhan Khata by KS Labs — Minimal, private offline expense tracker for Android. Integer-paise accuracy, zero ads, zero bank scraping.",
    homepage: pageUrl("ks-expense-manager"),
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
  const siteHost = SITE_URL.replace(/^https?:\/\/|\/$/g, "");
  return `# Kumar Sumit

Founder of **[KS Labs](https://github.com/${ORG})** — building fast, offline-first, ad-free native apps in Rust and Kotlin.

- **Storefront:** [${siteHost}](${SITE_URL})
- **GitHub Organization:** [github.com/${ORG}](https://github.com/${ORG})
- **LinkedIn:** [linkedin.com/in/ks-kumarsumit](https://www.linkedin.com/in/ks-kumarsumit/)

## KS Labs App Showcase

| Pillar | App | Platforms | Links |
|---|---|---|---|
| **Offline Games** | **Pachisi Ludo** — KS Labs Offline Ludo (Zero Ads) | Android | [Page](${pageUrl("ks-ludo")}) · [Repo](${repoUrl("ks-ludo")}) · [Releases](${repoUrl("ks-ludo")}/releases) |
| **DevTools** | **Karya Code** — Native Rust/GPUI AI Code Editor | macOS · Windows | [Page](${pageUrl("ks-code")}) · [Repo](${repoUrl("ks-code")}) |
| **DevTools** | **Kosh Explorer** — Fast Native File Manager | macOS · Windows | [Repo](${repoUrl("kosh-explorer")}) |
| **DevTools** | **Garuda Downloader** — Up to 20× Faster Download Manager | macOS · Windows · Chrome | [Page](${pageUrl("ks-download-manager")}) · [Repo](${repoUrl("ks-download-manager")}) |
| **DevTools** | **Agni Forge** — Fast Private Terminal | macOS · Windows | [Page](${pageUrl("ks-forge")}) · [Repo](${repoUrl("ks-forge")}) |
| **DevTools** | **Potli Zip** — Local-First Archive Extractor & Creator | macOS · Windows | [Page](${pageUrl("ks-zipextractor")}) · [Repo](${repoUrl("ks-zipextractor")}) |
| **Media & Home** | **Griha Hub** — Home Media Server & Streaming | macOS · Windows · Android · TV | [Page](${pageUrl("ks-streamflix")}) · [Repo](${repoUrl("ks-streamflix")}) |
| **Media & Home** | **JaiPlayer** — Native Media Player | Android · TV · Windows · macOS | [Page](${pageUrl("ks-jaiplayer")}) · [Repo](${repoUrl("ks-jaiplayer")}) |
| **Media & Home** | **Kiran Beam** — Cast Media to TV or Projector | Android · Windows · macOS · TV | [Page](${pageUrl("ks-beam")}) · [Repo](${repoUrl("ks-beam")}) |
| **Media & Home** | **Sushma TV** — Ad-Free Google TV Launcher | Google TV | [Page](${pageUrl("ks-tv-launcher")}) · [Repo](${repoUrl("ks-tv-launcher")}) |
| **Personal & Privacy** | **Kavach Vault** — Offline Vault for Notes, IDs & Tickets | Android | [Page](${pageUrl("ks-vault")}) · [Repo](${repoUrl("ks-vault")}) |
| **Personal & Privacy** | **Dhan Khata** — Private Offline Expense Tracker | Android | [Page](${pageUrl("ks-expense-manager")}) · [Repo](${repoUrl("ks-expense-manager")}) |

Every release is MIT-licensed, ad-free, tracker-free, bilingual (English & Hindi), and published with SHA-256 checksums.
`;
}

export function buildOrgReadme() {
  const siteHost = SITE_URL.replace(/^https?:\/\/|\/$/g, "");
  return `# KS Labs — by Kumar Sumit

Fast, private, offline-first, open-source apps for **Android**, **Google TV**, **macOS**, and **Windows**. Zero ads, zero tracking, English and Hindi.

> **[Browse all apps on ${siteHost}](${SITE_URL})** · Founded by **[Kumar Sumit](https://github.com/${USER_LOGIN})**

## Trust & Release Model

- **MIT Licensed:** Full source code for every app in this organization.
- **Zero Ads / Zero Tracking:** No ad networks, analytics SDKs, or hidden telemetry.
- **Signed & Checksummed:** Every release publishes \`SHA256SUMS\` directly on GitHub Releases.

## Four Product Pillars

### DevTools
- **[Karya Code](${pageUrl("ks-code")})** — Lightweight native AI code editor in Rust & GPUI ([Repo](${repoUrl("ks-code")}))
- **[Kosh Explorer](${repoUrl("kosh-explorer")})** — Calm, fast dual-pane file manager in Rust & GPUI
- **[Garuda Downloader](${pageUrl("ks-download-manager")})** — Fast download manager for macOS, Windows & Chrome ([Repo](${repoUrl("ks-download-manager")}))
- **[Agni Forge](${pageUrl("ks-forge")})** — Fast private terminal ([Repo](${repoUrl("ks-forge")}))
- **[Potli Zip](${pageUrl("ks-zipextractor")})** — Multicore local-first archive tool ([Repo](${repoUrl("ks-zipextractor")}))

### Media & Home
- **[Griha Hub](${pageUrl("ks-streamflix")})** — Free open-source home media server ([Repo](${repoUrl("ks-streamflix")}))
- **[JaiPlayer](${pageUrl("ks-jaiplayer")})** — Native media player for phone, TV & desktop ([Repo](${repoUrl("ks-jaiplayer")}))
- **[Kiran Beam](${pageUrl("ks-beam")})** — Cast videos, music & photos to TV ([Repo](${repoUrl("ks-beam")}))
- **[Sushma TV](${pageUrl("ks-tv-launcher")})** — Ad-free Google TV launcher ([Repo](${repoUrl("ks-tv-launcher")}))

### Personal & Privacy
- **[Kavach Vault](${pageUrl("ks-vault")})** — 100% offline vault for notes, IDs & tickets ([Repo](${repoUrl("ks-vault")}))
- **[Dhan Khata](${pageUrl("ks-expense-manager")})** — Private offline expense tracker ([Repo](${repoUrl("ks-expense-manager")}))

### Offline Games
- **[Pachisi Ludo (KS Labs Ludo)](${pageUrl("ks-ludo")})** — 100% offline Ludo board game for Android, 2–4 players, 2v2 teams & AI, zero ads, zero internet permission ([Repo](${repoUrl("ks-ludo")}))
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

  if (allow("user") || allow(USER_LOGIN)) {
    actions.push({
      id: "user",
      summary: "PATCH /user (company, blog, bio)",
      targetRepo: `${USER_LOGIN}/${USER_LOGIN}`,
      args: [
        "api", "-X", "PATCH", "user",
        "-f", `company=${PERSONAL_PROFILE.company}`,
        "-f", `blog=${PERSONAL_PROFILE.blog}`,
        "-f", `bio=${PERSONAL_PROFILE.bio}`,
      ],
    });
  }

  if (allow("org") || allow(ORG)) {
    actions.push({
      id: "org",
      summary: `PATCH /orgs/${ORG} (name, blog)`,
      targetRepo: HUB_REPO,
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
      `Update ${USER_LOGIN}/${USER_LOGIN}/README.md from generated template (no dead ${USER_LOGIN}/ks-suite links).`,
      `Pin repos on github.com/${USER_LOGIN}: ${PERSONAL_PROFILE.pinnedRepos.join(", ")}`,
      `Create ${ORG}/.github with profile/README.md from generated template.`,
      `Pin repos on github.com/${ORG}: ${ORG_PROFILE.pinnedRepos.join(", ")}`,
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
