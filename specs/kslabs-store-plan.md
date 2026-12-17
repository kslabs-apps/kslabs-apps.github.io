---
type: Plan
title: KS Labs Storefront Prompt & Auto-Update Plan (19:00 IST Handover)
description: Paste-ready prompt and technical specification for Claude Code to upgrade kslabs-apps.github.io into an auto-updating, KomiStore-inspired open-source app store.
tags: [site, pages, kslabs-store, komistore, release-automation]
---

# KS Labs Open-Source App Storefront Plan (`kslabs-apps.github.io`)

**Prepared for Claude Code — start at 19:00 IST on 2026-12-17.**

## Prompt for Claude

> Read `KS-Suite/specs/kslabs-store-plan.md` and `AGENTS.md`, then upgrade `kslabs-apps.github.io` (`site/`, `.github/scripts/`, `.github/workflows/pages.yml`, `scripts/kslabs-site.test.mjs`) into an auto-updating, KomiStore-inspired (`https://komistore.app/` layout) Open-Source App Store where every released version, per-platform version/download, and newly added KS Labs repository appears automatically without hand-editing `site/apps.json`. Keep `D63` and zero telemetry/external asset rules intact. Run `node --test scripts/kslabs-site.test.mjs`, `architecture.mjs check`, and privacy scan, then present the PR/commit to the owner for push/publish approval.

---

## 1. Non-Negotiable Architecture Rules

1. **100% Automatic App Discovery & Version Sync (Never Hand-Edit on Releases):**
   - Extend `.github/scripts/collect-apps.mjs` so each build of `kslabs-apps.github.io` fetches from GitHub API (`orgs/kslabs-apps/repos` + `/contents/ks-suite.json` + `/releases?per_page=30`):
     - **New apps:** Any new public, non-fork, non-archived repository under `kslabs-apps` that contains a valid `ks-suite.json` card automatically joins the catalog (using its card metadata + live releases, preserving its pillar group fallback cleanly). Also add `ks-suite.json` fallback resilience so a transient API error never drops existing apps.
     - **Every updated version & platform build:** Collect per-platform latest version + release date + changelog/notes URL + direct installer/APK/extension asset download links (`android`, `google-tv`, `macos`, `windows`, `chrome`, plus recent release history per app) into `site/apps.json` (both latest plain `v*` and platform-prefixed tags `android-v*`, `google-tv-v*`, `mac-v*`, `windows-v*`, `chrome-v*`).
     - **Paused app names fix:** Update the fallback entries & repos/cards for `Kiran Beam` (`kslabs-apps/kiran-beam`) and `Sushma TV` (`kslabs-apps/sushma-tv`) so they never render legacy `KS Beam` / `KS TV Launcher` names.
2. **Instant + Scheduled + Fallback Auto-Publish Triggers:**
   - Enable the commented auto-triggers in `.github/workflows/pages.yml`:
     - `push` to `main` (touching `site/**`, `.github/workflows/pages.yml`, `.github/scripts/collect-apps.mjs`, `.github/scripts/render-static.mjs`),
     - `schedule` (`cron: "17 */4 * * *"`) so newly created repos/tags still land within 4 hours even without a dispatch token,
     - `repository_dispatch` (`types: [app-released]`) sent at the end of `ks-utility` `publish` jobs (instant storefront update once `KS_APPS_DISPATCH_TOKEN` is added at 19:00).
   - Ensure the `compare` step compares normalized `site/apps.json` (including per-platform version/release data!) against live `apps.json` so any new version triggers `deploy-pages`, and skips no-op scheduled runs.
   - Add client-side `apps.json?v=...` fresh-read check or clear "Updated from GitHub" timestamp badge in the footer so users see live catalog freshness cleanly.

## 2. Storefront Design (`https://komistore.app/` Inspiration)

Upgrade `site/index.html`, `site/style.css`, `site/app.js`, and `site/lang/*.json` while preserving **all existing site constraints** (zero external CDN/fonts/analytics/trackers, GitHub + LinkedIn links only, EN + HI full parity, Light/Dark system theme via `theme-init.js` + `theme.css`):

1. **KomiStore-Style Catalog Layout:**
   - Clean compact header: KS Labs brand + search bar (`⌘K` / instant filter across app names, taglines, platforms) + EN/HI toggle + Light/Dark toggle.
   - Sticky filter bar: Category pillar pills (`All`, `DevTools`, `Media & Home`, `Personal & Privacy`, `Offline Games`) + Platform filter chips (`All Platforms`, `macOS`, `Windows`, `Android`, `Google TV`, `Chrome`).
2. **At-a-Glance Version & Download Matrix per App Card:**
   - Every app card shows at once: app icon, display name, pillar badge, status (`vX.Y.Z` / `Beta` / `Coming Soon`), concise EN/HI tagline, and **compact per-platform version pills** (e.g. `Android v1.2.0`, `Google TV v1.2.0`, `macOS v1.1.0`, `Windows v1.1.0`) directly clickable to download the exact release asset or inspect SHA256SUMS + release notes.
   - Clicking an app opens a clean detail drawer/modal (or expandable sheet) listing **all platform builds, release version history, SHA-256 verification link, source repo, and install instructions** — matching an open-source Play Store feel without leaving the page.
3. **Static SEO & No-JS Support:**
   - Update `.github/scripts/render-static.mjs` so no-JS crawlers, search engines, and AI assistants also see every app's current per-platform versions, JSON-LD `SoftwareApplication` metadata, and updated `sitemap.xml`.

## 3. Required Tests & Checks (Run Before Asking Owner to Publish)

1. `node --test scripts/kslabs-site.test.mjs scripts/site.test.mjs` — expand `kslabs-site.test.mjs` with unit/stub tests proving:
   - Adding a mock new repo with `ks-suite.json` auto-adds it without editing `site/apps.json`.
   - Publishing a new mock `android-v*` / `mac-v*` / plain `v*` release updates the exact per-platform versions and download links automatically.
   - `Kiran Beam` and `Sushma TV` names, EN/HI keys, zero external origins, and `render-static.mjs` output all pass.
2. `node --test scripts/*.test.mjs` — full root suite green.
3. `node scripts/architecture.mjs check` — valid.
4. `bash "../ks-suite-private/handover/privacy-scan.sh" .` — `clean: . HEAD` (`0` hits).
5. **Owner approval step (`AST-016`):** Present exact commit SHA + changed files (and preview screenshot if opened locally) to the owner for `main` push approval + `pages.yml` live deploy.
