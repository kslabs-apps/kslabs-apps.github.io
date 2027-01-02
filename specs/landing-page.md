---
type: Specification
title: Landing page
description: The KS Labs home page and store in site/ - plain HTML pages in English and Hindi, written from apps.json, updates.json and one file of texts, served by GitHub Pages.
tags: [site, github-pages, landing-page, plan]
---

# Landing page

Status: **rebuilt as the KS Labs Store** (2027-01-02, owner's approved design): home page, store, a page for every app and an install help, each in English and Hindi. Every page is complete HTML before any script runs; the scripts only add search, menus, the 3D board and quick page changes.

## Adding an app or restyling
- **Add an app:** put a `ks-suite.json` card in the root of the app's repository (see [The app card](#the-app-card-ks-suitejson)) and add the app to `suite-registry.json` and `site/apps.json`. Then give it its texts (English and Hindi) and pictures in `.github/scripts/store-data.mjs`, its icon `site/icons/apps/<app>.webp`, its colour (`.c-<id>`) in `site/style.css` and its two pictures for shared links `site/icons/og/<app>.jpg` and `<app>-hi.jpg` (1200 x 630). An app without texts is left out with a warning.
- **New versions** need nothing: versions, sizes, links and hashes come from `updates.json` at every release. The "What's new" lines belong to one version (`newsFor`) and disappear when a newer one is out, until they are written again.
- **An app without a release** shows "Coming soon" and no download. `from: "0.1.2"` keeps an app off the store until that version is out (Kosh Explorer).
- **On Google Play:** set the app's `playUrl`; the main button on phones then leads there and the APK stays as the second way.
- **Restyle:** colours are at the top of `site/style.css`, each once as `light-dark(light, dark)`. The apps' own design tokens are in `specs/design-tokens.css` ([DESIGN.md](../DESIGN.md)).

## Files
```
site/
  init.js       runs before the first paint: saved theme, Hindi for a Hindi system, this computer's own app list
  app.js        search, tabs and menus, big pictures, steps after Install, page changes without a reload
  scene.js      the 3D board; fetched after the store is there, still when nobody touches it
  style.css     everything about the look
  apps.json     the app list, kept fresh by collect-apps.mjs
  updates.json  the in-app updaters' manifest; also the store's versions, sizes and hashes
  icons/, shots/  app icons, pictures (WebP, below 150 KB, -s is the small one), pictures for shared links
.github/scripts/store-data.mjs     every text in English and Hindi, and which pictures an app shows
.github/scripts/render-static.mjs  writes the pages
.github/workflows/pages.yml        publishes
```
Not in git, written by `node .github/scripts/render-static.mjs site`: every `index.html`, `404.html`, `sitemap.xml`, `robots.txt`, `llms.txt`. To look at the site, run that command and serve `site/` with any static server. No framework, nothing installed, nothing loaded from another site, no analytics, no cookies.

## Addresses
| Address | Page |
|---|---|
| `/`, `/tv/`, `/windows/`, `/mac/` | home page with the store, open at this device's apps |
| `/<app>/` | the app: Install, pictures, about, what's new, data, file hash; `#tv`, `#windows`, `#mac` choose the device |
| `/help/` | three steps for each device (`#android`, `#tv`, `#windows`, `#mac`) |
| `/hi/…` | the same pages in Hindi |
| `/ludo/`, `/griha/`, `/jai-player/`, `/#<app>` | old addresses, they lead on |

A first visit to `/` opens the list of the computer in use (Windows or Mac; phones stay on `/`).

## apps.json
The list of apps with their repositories, platforms and cards; `collect-apps.mjs` rebuilds it at every deploy. `platforms` decides where an app without a release is listed; for a released app its files in `updates.json` decide. Names, texts and pictures on the store come from `store-data.mjs`.

## The app card (`ks-suite.json`)
Each app repository describes its own card in `ks-suite.json` at the repository root, on its default branch (`main`, so it describes the released app). It is an `apps.json` entry without `repo` (taken from the repository) and usually without `status`; `id` defaults to the repository name:
```json
{
  "name": "KS Beam",
  "group": "media",
  "icon": "cast",
  "platforms": ["android", "google-tv", "windows", "macos"],
  "platformStatus": { "windows": "beta" },
  "stack": "Kotlin Multiplatform",
  "tagline": { "en": "…", "hi": "…" }
}
```
The `site/apps.json` entries stay as the fallback: a card replaces the fields it gives, and an app without a card keeps its entry. One field is the exception (AST-006, 2026-12-14): `platformStatus`, a platform's own Beta label, stays as the fallback entry has it when the card does not mention it at all, so a card that forgot the field cannot silently drop a Beta label (KS ZipExtractor's Windows build showed no Beta for a day). **To end a platform's Beta the card says so:** `"platformStatus": {}` or `{ "windows": "released" }`. The static list for search engines shows the same per-platform label ("Windows (Beta)").

## Collecting the apps
`.github/scripts/collect-apps.mjs` (Node, no packages) rebuilds `site/apps.json` inside the Pages run, never committed:
1. Lists the public repositories of the organization `kslabs-apps` (no forks, nothing archived, not the site's own repository `kslabs-apps.github.io`) and reads each one's `ks-suite.json` from its default branch. A repository without the file is not an app.
2. Keeps the entries already in `site/apps.json` in their order and merges each card into its entry (matched by `id` or `repo`; a card's `platformStatus` wins when it has one, otherwise the entry's stays); apps found only through a card come after them.
3. Sets each app's `status` from its releases: a published release gives `released`, only pre-releases give `beta`, none gives `coming-soon`. An entry or card that says `beta` stays `beta`.
A GitHub call that fails leaves that part as it was (a warning in the run), so the page never loses its apps. The run uses the workflow's `GITHUB_TOKEN`, so the API rate limit is not a concern. Run by hand it needs `GITHUB_TOKEN` or `GH_TOKEN` (`GH_TOKEN="$(gh auth token)"`) and stops before any request without one (D73, `.github/scripts/github-token.mjs`): anonymous requests share 60 an hour for the whole network, with the apps' update checks. Only a local test stub (`KS_GITHUB_API` on 127.0.0.1) goes without.

## Downloads
Every Install button is a plain link to the file of the newest release, so it works without JavaScript and without a question to GitHub. A moment after the click the app's page shows the three steps that come next. Griha Hub on Windows and Mac has two files: the app and the home server. The file names that `collect-apps.mjs` understands (`platformOfAsset`): `.dmg` (Apple silicon), `.exe` setup or `.msi`, `.apk` with `google-tv` in its name for TV, any other `.apk` for Android, and the extension's `.zip`, which `updates.json` keeps apart as `extension` so that no in-app updater takes it for a platform.

## Languages
One address for each language. A saved choice wins; otherwise a Hindi system turns an English address into the Hindi one on the first visit, and a Hindi address always stays Hindi. The menu offers System default, English and हिंदी. Latin digits in both. Hindi follows the [Hindi style guide](https://github.com/kslabs-apps/ks-utility/blob/main/specs/hindi-style.md).

## Theme and access
- Theme: System default, Light, Dark, remembered in `localStorage` (`kslabs.theme`). The Google TV list is always dark, like the TV.
- Both menus are the browser's own `<select>`; real links and buttons, a visible focus ring, a skip link, 44 px touch sizes, no sideways scroll at 320 px, text contrast of at least 4.5:1.
- Less motion in the system: no page animation, and the board stays still.

## Search engines
Every page has its own title, description, canonical address, `hreflang` partners, a picture for shared links and structured data (organisation, app list, app, breadcrumb). `sitemap.xml` lists the real pages, not the old addresses; `llms.txt` lists the apps for AI assistants. The owner can register the site in Google Search Console and submit `sitemap.xml`.

## Deploy
`.github/workflows/pages.yml` runs on a `push` to `main` that touches the site or its scripts, by hand, and on `repository_dispatch` (`app-released`): the step "Tell the site" of ks-core's shared release workflows sends it as soon as any app is released, for any platform, with the organisation secret `KS_SITE_DISPATCH_TOKEN` (needs "Contents: Read and write" on this repository; expires 2027-12-24). There are no timed runs (owner, 2026-12-26). When the message is refused, the release shows a warning; run the workflow by hand and repair the token.

## The KS Labs site (D60)
`site/` is the KS Labs home page. This repository, `kslabs-apps/kslabs-apps.github.io`, is both the workspace root and the Pages site, served from the domain root at `https://kslabs-apps.github.io/` (it replaces the old repository `kumasumit/ks-suite`, which becomes private and archived; the old address stops being the home page). The page has the KS Labs name, the four product pillars (DevTools, Media & Home, Personal & Privacy, Offline Games as the `groups` of `site/apps.json`, each with a pillar link in the page), the new app names and repositories (ids are the repository names, for example `agni-forge`), a teal-on-paper logo and no photograph. Every address in it is absolute from the domain root (canonical link, sitemap, `og:image`); the page's own files are relative.

- Links: GitHub and LinkedIn only. No X/Twitter link or handle, no `twitter:site` or `twitter:creator`; `twitter:card` and `og:image` stay (`scripts/store-pages.test.mjs` checks all of it).
- A card in an app repository (`ks-suite.json`) replaces the site's entry for it, so each app repository's card `name` must carry the KS Labs name before the workflow is enabled.
- `site/apps.json` must list exactly the registry's apps under the registry's names and repositories (`scripts/registry-and-locks.test.mjs`).

## Download counts
`node scripts/count-downloads.mjs` (Node 20+, no packages; `--json` for the full per-release data) sums the `download_count` of every installer in every published release of the apps in `site/apps.json`: a table of app × platform totals, with each app's first and latest release (by publish date) and their counts. Run it from the workspace; it needs `GITHUB_TOKEN` or `GH_TOKEN` (`GH_TOKEN="$(gh auth token)"`) and stops before any request without one (D73). Checksums, signatures, updater metadata, `.aab` bundles and bundled FFmpeg source are skipped; an asset whose name matches no release workflow's naming is listed as unclassified, not guessed. "mac all" is arm64 plus x64.

These are downloads, not installs: updater downloads and repeat downloads are included, Google Play and Chrome Web Store installs are not. No analytics is added to any app, and the numbers are not shown on the public page.

## Repository page
The repository's Website field (the About box) points to `https://kslabs-apps.github.io/`, GitHub lists the `github-pages` deployment, and site releases are tagged `vMAJOR.MINOR.PATCH` with a GitHub release (`v1.0.0` is the first). The About box also has a description naming every app and 20 topics (`ks-suite`, `privacy`, `privacy-first`, `open-source`, `free-software`, `no-ads`, `no-tracking`, `android`, `android-tv`, `google-tv`, `macos`, `windows`, `kotlin`, `kotlin-multiplatform`, `compose-multiplatform`, `rust`, `tauri`, `media-player`, `tv-launcher`, `hindi`), so GitHub search and topic pages find the repository; changing them needs the `kumasumit` account. Every app repository likewise has a description ending "Part of KS-Suite.", this page as its Website, and topics for what it is and runs on, always including `ks-suite`, `open-source`, `no-ads`, `no-tracking` and `privacy` (set 2026-11-27).

## README
A short section at the top: what KS Labs is, a link to the page (`https://kslabs-apps.github.io/`) to download the apps, then the existing developer material below. 

## Checks before committing
- `npm --prefix scripts test`: all script tests; the pages are in `scripts/store-pages.test.mjs` (languages, versions against `updates.json`, sizes, hosts, no inline script, files that exist, search).
- `node scripts/site-browser-check.mjs`: about a minute; clicks through the whole store in Chrome at four sizes, in both languages and both themes, and once without JavaScript.

## Decisions
- 2027-01-02, owner: the home page and the store are one design (3D board, lists like a store, dropdown menus); the store has its own name and says "This is our own store. It isn't part of Google Play."; no links to side-loading shops.
- 2026-12-16 (D60): GitHub and LinkedIn are the only outside links.
- 2026-11-22: no build step and no package install.
