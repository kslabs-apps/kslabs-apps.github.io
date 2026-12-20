---
type: Plan
title: Progress
description: The suite's checkpoint: the active group, open handoffs and decisions, where each app stands, owner steps pending, and shared changes waiting to be adopted.
tags: [plan, progress, tracker]
---

# Progress

Updated 2026-12-20. How it is kept: [Working method](working-method.md).

## Checkpoint, 2026-12-20: the updater (D67) is released in every app

- All on `ks-utility v0.33.1`: Karya Code 1.0.5, Agni Forge 0.7.0, Garuda Downloader 0.8.0, Potli Zip 1.3.0, Dhan Khata 0.7.0, Kavach Vault 1.6.0, Pachisi Ludo 1.2.0. The site's `updates.json` offers them.
- Next: Karya Code 1.1 (four draft pull requests), then its optional helpers for the computer and the browser (designs first).
- Known: the last check of a release calls an app that has Android releases only "marked latest" (Kavach Vault); the release itself is right. On Windows, Karya Code does not open again by itself after its update. `collect-apps.mjs` needs `GITHUB_TOKEN` when run by hand: without it the hourly limit ends it half way and cards lose their status.

## Checkpoint, 2026-12-14 (13:10 IST): `KS JaiPlayer 1.16.2` and `KS Download Manager 0.6.5` released and verified

- JaiPlayer `v1.16.2` (all four platforms) and Download Manager `mac-v0.6.5` / `windows-v0.6.5` (0.6.4 tags never published: changelog check) are live, hashes and Android signing verified, ks-utility `v0.28.0`. Installed: test TV and Pixel JaiPlayer 1.16.2; Windows laptop JaiPlayer 1.16.2 and Download Manager 0.6.5. Mac apps stay on 1.16.1 / 0.6.3 until their own "Check for updates" (no safe prod install script).

## ZipExtractor on Windows, 2026-12-14 18:38 IST
- Full test of production 1.0.0 on the Windows test laptop: ZIP, ZIP64, TAR, TAR.GZ/BZ2/XZ, GZ, RAR4/RAR5 extract with identical files; path traversal blocked; illegal names sanitised; update check works. Not covered: AES ZIP and 7z, creating archives, encrypted and multi-volume RAR, the bomb guard, DEV MSI install/uninstall. **Windows stays Beta.** Gap: 1.0.0 has no Theme setting and no Language choice (suite rules); due in its next version. Its `ks-suite.json` card lacks `platformStatus: {windows: beta}`.

## Checkpoint, 2026-12-14 (09:27 IST): `ks-utility v0.28.0`, `KS Forge v0.4.1`, and `KS ZipExtractor v1.0.0` released & installed on Mac + Windows (the Windows test laptop)

- **`ks-utility v0.28.0` (`19f6de1`) released & live:**
  - Published [Release v0.28.0](https://github.com/kumasumit/ks-utility/releases/tag/v0.28.0) containing `kotlin/archive-engine` Phase 1+2 (clean-room ZIP/ZIP64/ZipCrypto/WinZip-AES, `.7z`/`.tar*`/`.gz`/`.bz2`/`.xz`, official RARLAB UnRAR `7.3.2` JNI with `UCM_PROCESSDATA` callback streaming), 8 Forge Hindi glossary terms + 4 owner-approved archive Hindi terms (`आर्काइव`, `एक्सट्रैक्ट करें`, `कम्प्रेस करें`, `ओवरराइट करें`), `affected-apps.mjs` `ks-zipextractor` routing, and `release-verify.mjs` Windows process-tree wait + `msiexec /x /l*v` log capture.
- **`KS ZipExtractor v1.0.0` (`c28c86b`, pinned to `ks-utility v0.28.0`, `@main`) released & installed on Mac + Windows:**
  - Created [`kumasumit/ks-zipextractor`](https://github.com/kumasumit/ks-zipextractor) with `dev` + `main` (`Protect main` + `Protect release tags`), `production` environment (`KS_UPDATE_KEY` set), verified DEV build (`49203345972`) on macOS + Windows 11 (the Windows test laptop: silent MSI install, same-version DEV MSI upgrade, Home Dark EN / Browser Dark EN / Browser Light HI screenshots archived in `ks-suite-private` `fd68c16`, clean MSI uninstall), dropped Windows Beta (`Windows hands-on pass: 2026-12-14`), and published signed [`v1.0.0`](https://github.com/kumasumit/ks-zipextractor/releases/tag/v1.0.0) (run [49206723004](https://github.com/kumasumit/ks-zipextractor/actions/runs/49206723004), `SHA256SUMS.sig` attached).
  - Installed PROD cleanly (SHA-256 verified) on macOS (`/Applications/KS ZipExtractor.app`, `1.0.0`) and the Windows test laptop (`C:\Program Files\KS ZipExtractor\KS ZipExtractor.exe`, Uninstall `KS ZipExtractor (1.0.0)`).
- **`KS Forge v0.4.1` (`880ac14`, pinned to `ks-utility v0.28.0`) released & installed on Mac + Windows:**
  - Verified DEV build (`49203250486`) on macOS (`selftest`: `startup-to-prompt=659ms`, `million-lines=2920ms`) and the Windows test laptop (Dark EN + Light HI screenshots archived in `ks-suite-private` `fd68c16`); bumped `ks-utility` pin to `v0.28.0` after `v0.4.0` checked against newly published `v0.28.0`, passed all checks, and published signed [`v0.4.1`](https://github.com/kumasumit/ks-forge/releases/tag/v0.4.1) (run [49206936870](https://github.com/kumasumit/ks-forge/actions/runs/49206936870)).
  - Installed PROD cleanly (SHA-256 verified) on macOS (`/Applications/KS Forge.app`, `0.4.1`) and the Windows test laptop (`%LOCALAPPDATA%\KS Forge\ks-forge.exe`, Explorer `KSForge\command`, Uninstall `KS Forge (0.4.1)`). `KS StreamFlix Server` untouched (`Running`); all temporary DEV/PROD installers cleaned on both machines.
- **On hold for future Claude Opus execution:** Tier 1 Linux Desktop & Server rollout plan (`KS StreamFlix Server` headless `.deb`/systemd, `KS Forge`, `KS ZipExtractor` tested via `ubuntu-24.04` + `xvfb-run`).
- **Next queued focus:** `KS Utility` / suite speed & load-time optimizations + `KS JaiPlayer` (`JP-028`, startup/playback speed & stability) + `KS StreamFlix` (HomeHub, Windows MSI firewall deduplication + start-at-login default, `SF-057`/`SF-068`, drop `windows: beta`).

## Checkpoint, 2026-12-13 (20:15 IST): Parallel sprint complete — `ks-utility` 0.28.0 prep, `ks-zipextractor` scaffolded, `ks-forge` 0.4.0 `dev` ready

- **`ks-utility` (`dev` `02f29df`, untagged, local):**
  - Added 4 archive-domain Hindi glossary terms (`Archive` → `आर्काइव`, `Extract` → `एक्सट्रैक्ट करें`, `Compress` → `कम्प्रेस करें`, `Overwrite` → `ओवरराइट करें`) marked for owner review; wired `ARCHIVE_APPS = ["ks-zipextractor"]` and `archive-engine` routing in `typescript/tools/affected-apps.mjs` + tests; hardened `typescript/tools/release-verify.mjs` Windows uninstall (`stopProcessTree` wait + `msiexec /x /l*v` log capture); added `CHANGELOG.md` `0.28.0 (Unreleased)`.
  - Verified: `156/156` TS tests, `check:lang` OK, `ks-suite-check: OK`, and `(cd kotlin/archive-engine && ./gradlew apiCheck test)` `BUILD SUCCESSFUL`.
- **`ks-zipextractor` (`dev` `19b60f4`, local new repo, `ZE` prefix registered):**
  - Scaffolded full Kotlin/Compose Multiplatform Desktop app (5 platform folders, Gradle `9.9.1`, JDK 17, `ks-utility` submodule pinned at `933577e` with `includeBuild("ks-utility/kotlin")` + `includeBuild("ks-utility/kotlin/archive-engine")`, custom PROD/DEV `.icns`/`.ico`/PNG icons, Class C `java.util.prefs`, Dropzone + multi-tab Archive Browser + Progress/Password/Conflict/Bomb/Create sheets, live `utility-theme` DWM + `utility-lang` EN/HI + custom Windows `AppMenuBar`, `utility-app-update`, macOS `document-types.plist` `LSHandlerRank = Alternate` + `setOpenFileHandler`, Windows DEV/PROD `upgradeUuid` + `msi-dev-upgrade.ps1` + `SingleInstance`, CI/release workflows, `README.md` + `README.hi.md`).
  - Verified: `./scripts/prepush.sh --all` OK (`ks-suite-check: OK`, `Language files: OK`), `36/36` desktop unit & Compose responsive tests PASS (`libks_unrar.dylib` built), and `:desktop:mac:createReleaseDistributable` built ProGuard `KS ZipExtractor.app` cleanly.
- **`ks-forge` (`dev` `5ffec6d`, ahead of `v0.3.0`):**
  - Completed remaining `v0.4.0` Phase 2–5 items: `BlockBar` Copy Command + Block Fold/Collapse (`commandBlockFoldThreshold`) + error-anchor `prevError`/`nextError` jump + same-file `FilePreview` jump; `#[cfg(windows)]` `WM_NCHITTEST` Windows 11 Snap Layouts in `desktop/windows/src/platform.rs`; WSL/UNC (`\\wsl.localhost\...`) hardening in `fs_tree.rs` / `fs_search.rs` / `git_status.rs` / `text.ts`; `session.json` `v2` monitor-clamped window bounds & sidebar state restore; WebGL pooling visibility gating; `CHANGELOG.md` `0.4.0 (Unreleased)`.
  - Verified: `38/38` Rust tests + `cargo clippy -- -D warnings` (0 warnings), `48/48` TS tests + `vite build`, `npm run test:lang` OK, `8/8` script tests, `ks-suite-check: OK`, and macOS release `selftest.mjs` PASS (`startup-to-prompt=465ms`, `million-lines=2904ms`, `10+ tab WebGL pooling ok`).
- **Pending on owner:**
  1. Create GitHub repository `kumasumit/ks-zipextractor` (`dev` + `main`), add `production` environment (owner reviewer) + `KS_UPDATE_KEY` (and confirm whether Android keystore secrets are deferred).
  2. Review the 4 new archive Hindi terms in `ks-utility/lang/hindi-terms.json`.
  3. Approve pushing `dev` across `ks-utility` (`02f29df`), `ks-forge` (`5ffec6d`), and `ks-zipextractor` (`19b60f4`) to trigger CI / DEV builds and Windows verification (the Windows test laptop).

## Checkpoint, 2026-12-13 (19:40 IST): `KS Forge v0.3.0` released and installed on Mac & Windows (the Windows test laptop)

- **`KS Forge v0.3.0` (`d1c842d`, pinned to `ks-utility v0.27.0`) published & installed on both desktop machines:**
  - Fixed Windows/Desktop issues `FG-001` (NSIS DEV Explorer context menu), `FG-002` (PowerShell 5.1 `Get-PSReadLineKeyHandler` startup error), and `FG-003` (docked folder sidebar at 601–840 px DPI-scaled widths) in `f250f23` / `aca21ce`; verified DEV run `49117059435` on macOS (`selftest` PASS, `renderer=webgl`, `startup-to-prompt=452ms`, `million-lines=2851ms`) and Windows 11 (the Windows test laptop, interactive Session 1 screenshots `win-dark-en.png` + `win-light-hi.png` archived in `ks-suite-private` `d923a3b`).
  - Release workflow [49118096516](https://github.com/kumasumit/ks-forge/actions/runs/49118096516) passed all build/verify jobs, received owner `production` approval, and published [`v0.3.0`](https://github.com/kumasumit/ks-forge/releases/tag/v0.3.0) (`ks-forge-v0.3.0-macos-arm64.dmg`, `ks-forge-v0.3.0-windows-x64-setup.exe`, signed `SHA256SUMS`).
  - Downloaded & SHA-256 verified both PROD installers and installed `KS Forge v0.3.0` cleanly on macOS (`/Applications/KS Forge.app`, `CFBundleShortVersionString = 0.3.0`) and Windows 11 (the Windows test laptop, `%LOCALAPPDATA%\KS Forge\ks-forge.exe`, Explorer `KSForge\command`, Uninstall `KS Forge (0.3.0)`, `KS StreamFlix Server` untouched). Removed temporary DEV/PROD installer bundles on Mac and the Windows test laptop.
- **Next queued:** `ks-utility:archive-engine` Phase 3 (`ks-zipextractor`) and `KS Forge` Phase 2–4 (`v0.4.0` Command Blocks + Error Jump, etc.).

## Checkpoint, 2026-12-13 (15:25 IST): `ks-utility v0.27.0` live; `archive-engine` Phase 1 & `ks-forge` Phase 0–1 built and verified on `dev`

- **`ks-utility v0.27.0` (`f895c58`) released & live on `@main`:** GitHub release published with `SHA256SUMS`; live `@dev` rehearsal on `ks-jaiplayer` (`49088102950`, 9m 31s) and path-aware `notify-apps.yml` (`49089383448`) passed.
- **`ks-utility:archive-engine` Phase 1 & Phase 2 (`dev` `d7d25f8` + `2383883`, untagged):** standalone Kotlin/JVM module (`com.ks:archive-engine`, `com.ks.utility.archive`, Gradle 9.9.1, JDK 17, `apiCheck`, `commons-compress:1.28.0`, `tukaani:xz:1.12`) + **Phase 2 official RARLAB UnRAR `7.3.2` JNI bridge** (vendored C++ source + `license.txt`, `RAR_TEST` + `UCM_PROCESSDATA` streaming into Kotlin `SecurityGuards`, zero direct C++ disk writes, `libks_unrar.dylib` = 319 KB on Apple Silicon, `ARCHIVE_ENGINE_NATIVE_CACHE`, `.github/workflows/archive-engine.yml` run `49115167922` running across Ubuntu/macOS/Windows) + 8 owner-approved Hindi glossary terms (`वर्कफ़्लो`, `ऑटोकम्प्लीट`, `कमांड ब्लॉक`, `वर्कस्पेस`, `ब्रॉडकास्ट`, `प्रीव्यू`, `कंपोज़र`, `ब्रांच`; "Recipe" folded under Workflow). Verified: `29/29` JVM tests (incl. 10 real RAR4/RAR5 tests) + `apiCheck` + `assemble` PASS, `154/154` TS tests PASS, `check:lang` OK, `ks-suite-check` OK. Next: Phase 3 (`ks-zipextractor` repo + Compose Desktop UI) after multi-OS `archive-engine.yml` CI goes green.
- **`ks-forge` Phase 0 + Phase 1 (`dev` `342c611`, pinned to `ks-utility v0.27.0`):** reconciled pre-existing DEV-variant + Phase 2–4 foundations onto `origin/dev`, added suite files (`specs/issues.md` prefix `FG`, `specs/budgets.json`, `specs/progress.md`, `README.md` + `README.hi.md`), folded "Recipe" under Workflow (`4bb47c7`), added `CHANGELOG.md` 0.3.0 (`d6087cc`), upgraded `release.yml` to `ks-utility v0.27.0` Tauri DEV caches & permissions (`342c611`), LRU WebGL Context Pooling + PTY micro-batching + `React.lazy`, and Phase 1 Project Folder Tree View & Quick Preview (`notify 8.2.2`, `ignore 0.4.35`, `fs_watch.rs`, `fs_search.rs`, `fs_tree.rs`, `git_status.rs`, `virtualTree.ts`, `syntaxTint.ts`, `FileSidebar`/`FileTree`/`FilePreview`, EN+HI strings). Verified: CI `49096218165` passed on `macos-15` + `windows-2025`; `v0.3.0` DEV build (`49114067044`) passed `version` (10s) and `mac` (6m 46s) while `windows` failed at `Install, self-test, uninstall`. Next: fix Windows DEV installer check, re-run `v0.3.0` DEV build, and test on Mac + Windows (the Windows test laptop).
- **Orchestrator policy locked in (D40):** pinned `KS Suite Orchestrator Session` + repo-scoped subagents (`ks-utility`, one per app), terminated after checkpointing; finished standalone sidebar threads deleted cleanly.

## Checkpoint, 2026-12-13 (afternoon): Release & CI speedups built on `dev`; private timestamped registry added

**Implemented on `dev` (awaiting push, `@dev` rehearsal, and next `ks-utility` tag):**
- **`ks-utility` (`f895c58`, 154/154 tests + `check:lang` + `suite-check` pass):**
  - Merged Windows verification into the single Kotlin `windows` job (mirroring `mac`; removes `verify-windows` runner cold start).
  - Packaged `ks-tools` (`typescript/` + `lang/`) once in `version` (Kotlin) / `draft` (Tauri) and reused it across downstream jobs instead of repeated `git clone`s.
  - Added read-only PROD Maven/Gradle dependency cache (`~/.gradle/wrapper` + `~/.gradle/caches/modules-2`, written by `dev`) paired with `--no-build-cache` on all 4 PROD Gradle build commands so PROD compiles clean without re-downloading Maven Central.
  - Cached the Android API 34 emulator system image in `verify-release`.
  - Split tiny `release-meta` artifact and folded `verify baseline` into `publish` (removing the separate `baseline` job and avoiding 200+ MB installer downloads in `publish`), plus `compression-level: 0` on Tauri `release-files`.
  - Replaced blind 8-app `notify-apps.yml` dispatch with path-aware `typescript/tools/affected-apps.mjs` (`docs` → none, `playback-*` → JaiPlayer & StreamFlix, Kotlin-only → Kotlin apps, Rust/TS/Tauri → Tauri apps, shared → all).
- **Connected active apps (clean repos only; paused dirty repos inherit shared workflow gains automatically via `@main`):**
  - `ks-streamflix` (`d92ec6c`): `paths-ignore` + `compression-level: 0` in `ci.yml`; `production-commit`, `ci-workflow: ci.yml`, `ci-tested: android windows`, and `STREAMFLIX_FFMPEG_CACHE` (`gradle/bundled-ffmpeg.gradle.kts`) in `release.yml`.
  - `ks-download-manager` (`b498160`): scoped `ci.yml` `push` to `branches: [dev]` (stops duplicate macOS/Windows CI on tags & `main`), `ci-workflow: ci.yml`, and `compression-level: 0` on all pre-compressed uploads.
  - `ks-jaiplayer` (`ccff4bd`): declared `production-commit` input in `release.yml`.
- **Private architecture record (`ks-suite-private`, `ab315f4`):** recorded `D34`–`D39` with IST timestamps, created central timestamped `registry.md` indexing finalized architecture decisions, approved UI mockups, and verified screenshots, refreshed `architecture.md` and `apps/ks-utility/README.md`, pushed to private remote and verified git-bundle snapshot.
- **In planning:** `KS ZipExtractor` (`ks-zipextractor` + `ks-utility:archive-engine`, awaiting owner approval); separate **KS Forge** Warp-inspired terminal `/plan` session started.

## Checkpoint, 2026-12-13: KS StreamFlix 1.9.0 and 1.10.0 released; Windows SSH harness active; all 4 devices clean on production

**Released and verified (owner's approval and production click each):**
- **KS StreamFlix `v1.9.0`** (`f212615`, run [49000576715](https://github.com/kumasumit/ks-streamflix/actions/runs/49000576715), ks-utility v0.26.0): SF-069 (`NameParser` series grouping for spaced/dashed `EP`/`Finale` and flat multi-season folders), SF-070 (TMDB host `api.tmdb.org` with fallback for ISP resets + non-404 errors not cached + episode `<stem>-thumb` kept as `BACKDROP`), SF-071 (2:3 posters, 16:9 episode stills, 1:1 squares), **My Media** Home row, expanded library kinds (`Movies`, `Series`, `Photos`, `Songs`, `Music Videos`, `Documents & Files`), **Grid | List** layout mode, and per-season tabs (`Season 1 (5)`, `Season 2 (5)`, `Season 3 (5)`) on `SeriesScreen`.
- **KS StreamFlix `v1.10.0`** (`3992694`, run [49060421829](https://github.com/kumasumit/ks-streamflix/actions/runs/49060421829), ks-utility v0.26.0, published 2026-12-13 04:12 UTC): profile pictures/avatars (JPEG/PNG/WebP up to 5 MB, EXIF-oriented, 256×256 metadata-free JPEG + 8 color presets + backup/restore + `createdAt`-bound isolation + `DEVICE_AUTH`/`openToRemote` with `ETag`/`304`), optimized `/plugins/users` dashboard (compact collapsible `<details>` profile & device cards, status pills, delete confirmation, `"All libraries"` checkbox sync JS, `?saved=...` banners, `localStorage.theme` sync, hardened CSP, English & Hindi), upgraded client profile picker with circular avatar cards & active profile avatars on Home/PIN/Settings, and **Photo timeline** dashboard link gated on having a Photos library (`c68c0cc`).

**Devices now (2026-12-13, verified clean — production only, zero DEV builds):**
- **Owner device role decision (StreamFlix, 2026-12-13):** desktop servers only on Windows & Mac (desktop clients uninstalled); clients on test TV & Google Pixel.
- **Device details** (addresses, host names, installed versions as of 2026-12-13): `ks-suite-private/devices.md` (private).

**Tooling & lessons added (2026-12-13):**
- **Passwordless SSH to the Windows test laptop:** configured `~/.ssh/config` (the host alias and entry are in `ks-suite-private/devices.md`) and updated skill `testing-windows/SKILL.md` to push/verify MSIs over `scp`/`ssh`, run non-interactive `msiexec /qn`, and launch GUI apps / capture DPI-aware Session 1 screenshots via temporary interactive Scheduled Tasks.
- **Battery gotcha on Windows Task Scheduler:** always pass `New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries` or interactive scheduled tasks silently skip when the laptop is unplugged.

**Pending next:**
1. **KS StreamFlix:** drop `windows: beta` from `ks-suite.json` and release notes (owner decision 2026-12-08); SF-057, SF-062 to SF-066, SF-068; Windows MSI firewall rule deduplication on upgrade & Start-at-login default check; remaining KS HomeHub scope (protected offline downloads, rename — `ks-streamflix/specs/plan-homehub.md`).
2. **ks-utility / JaiPlayer / Download Manager:** carried over from 2026-12-07 below (`release-verify` MSI log, KU-037 wiring, JP-028, DM-024 flaky test, untracked root drafts cleanup).

## Checkpoint, 2026-12-12: KS Download Manager 0.6.3 (DM-025) released on macOS and Windows

**Released and verified (owner's approval and production click each):** KS Download Manager macOS 0.6.3 (`mac-v0.6.3`, [PR #8](https://github.com/kumasumit/ks-download-manager/pull/8), 2026-12-11) and Windows 0.6.3 (`windows-v0.6.3`, [PR #9](https://github.com/kumasumit/ks-download-manager/pull/9), 2026-12-12 06:03 IST), the app's first platform tags. DM-025: a long file name without spaces made the Delete dialog overflow its box; alert and other dialogs now get a shrinkable grid column and `overflow-wrap:anywhere`. Fast lane (PATCH, no updater, data, security or signing change). Tested on the Mac DEV build (default, smallest and full-screen windows) and on the owner's real Windows laptop (default, smallest window, 150 % scale; checks a–g, d with Windows dark only). No Chrome release: the extension is unchanged since v0.6.2. Built on ks-utility v0.26.0.

**Devices now:** Download Manager is production 0.6.3 only on the Mac and the Windows laptop; DEV apps, 0.6.2, DEV data folders (`com.ks.downloadmanager.dev`), DM test files in `~/aiDevTest` and old DM installers on both are deleted (owner, 2026-12-12). The laptop's `C:\ks-windows-test\dev\` is gone (it also held an old JaiPlayer DEV 1.16.1 MSI); `C:\ks-windows-test\prod\` keeps the 0.6.3 installer. The uninstaller left 0.6.2's `%LOCALAPPDATA%\KS Download Manager` folder (files the app adds itself: `yt-dlp`, `deno`, its settings file); 0.6.3 installed over it.

**Lessons:** GitHub's macOS arm64 runners were short of capacity twice ("not acquired by Runner"): re-run only the failed jobs; a run that never got a runner is not a failing test. The release workflow's input check needs a platform changelog heading (`## [macOS 0.6.3]`, `## [Windows 0.6.3]`) for a platform tag. A background `gh run watch` in a child session missed its wake-up once; the orchestrator watches release runs too. Approvals relayed between sessions are not acted on: each session asks the owner itself.

**Pending from this round:** none for Download Manager. The 2026-12-07 list below still applies (DM-024 flaky test included).

## Checkpoint, 2026-12-07: joint release done

**Released and verified (owner's approval and production click each):** ks-utility v0.26.0; KS JaiPlayer 1.16.1 (all platforms, Windows out of Beta); KS Download Manager 0.6.2 (Windows out of Beta); KS StreamFlix 1.8.2 (`0e10681`, Windows Beta; v1.8.0 and v1.8.1 were tagged but never published: SF-060 flaky poster test, then SF-061, the server MSI could not be uninstalled because its firewall Del actions ran before InstallInitialize). All accepted by the automated device suite (Pixel, Google TV, Mac, Windows laptop), no hand test.

**Devices now (owner, 2026-12-07):** only production apps, no DEV apps anywhere. Mac `/Applications`: JaiPlayer 1.16.1, Download Manager 0.6.2, StreamFlix 1.8.2 and StreamFlix Server 1.8.2. test phone and test Google TV: JaiPlayer 1.16.1, StreamFlix 1.8.2. Windows laptop: all four production apps. Left on purpose: DEV data folders (Mac `~/Library`, laptop), `C:\ks-windows-test`, `aiDevTest` test files on every device, an empty `C:\Program Files\KS StreamFlix` (from 1.7.0).

**Pending, in order:**
1. **StreamFlix next round** (each a ledger row with a regression test):
   - Firewall rules pile up: the server MSI's Add actions run on every upgrade while Del is skipped (`NOT UPGRADINGPRODUCTCODE`); 12 DEV rules were left on the laptop, and 4 old "KS StreamFlix, a home media server" rules from 1.7.0 remain. Check the production MSI.
   - Start at login is Off on the laptop after the 1.7.0 to 1.8.2 upgrade and a restart (production should default to on): find out whether the upgrade or the tests turned it off.
   - SF-068 flaky `PinEntryTest.anAddressSentTwiceInARowConnectsOnce` (macOS CI); SF-057 Help > Check for updates does not run the check; laptop findings A to D (`--dev-pair` applied to any server, Change server then Back, stale saved address, Connect button needs a scroll at 125/150 %); the Mac server's `dev-test-server.json` still lists 192.168.1.3.
   - Then the KS HomeHub plan (rename, Documents library, protected offline downloads; ks-streamflix `specs/plan-homehub.md`).
2. **ks-utility:** `release-verify` waits for the process tree to exit after `taskkill`, runs `msiexec /x` with `/l*v` and uploads the log on failure; KU-037 wiring in the apps (JP-017, DM-007 patches held).
3. **JaiPlayer:** JP-028 state reporting checked by `scripts/mac-checks.sh`. **Download Manager:** make DM-024 (`progress_reports_every_connection`) deterministic.
4. **Laptop scripts:** re-run the fixed `jp-checks.ps1` and `dm-checks.ps1`; StreamFlix `scripts/windows` one-command checks.
5. **Clean-up, owner to confirm:** the `aiDevTest` test files on every device (both apps are now stable in production), the DEV data folders, the untracked drafts in the KS-Suite root, and `windows-dev-builds/` (holds a DEV seed file with test PINs, mode 600; never commit).

**Lessons from today** (also in ks-suite-private `skills/testing-windows`): the laptop's Claude runs inside a packaged app, so per-user installers it starts (NSIS) are virtualized: the owner runs them, and installs are confirmed in Windows Settings. The Mac's address can change (DHCP); `serve.sh` binds at start, so restart it. In PowerShell write `"${var}:"`, never `"$var:"`, and end CI scripts with `exit 0`. A release PR is closed as merged when `main` is fast-forwarded, so a new head needs a new PR. A failing release run deletes its draft, so a fix needs a new tag (a pushed tag is never moved).

## Checkpoint, 2026-12-05 night: theme released; next is one batch and automated device tests

- **Released today (owner's approval):** ks-utility v0.25.0 (`3318c4f`, the first GitHub release; second tag that day, by the owner's one-day exception); KS JaiPlayer 1.16.0 on all four platforms (`d09bde9`, theme, JP-009 plugin names in Hindi); KS StreamFlix 1.7.0 on Android, Google TV, Mac and Windows (Beta) (on v0.24.0); KS Download Manager 0.6.0 (Rust in-place Mac updater and theme) and 0.6.1 (`3c12cd0`, v0.25.0). The 0.6.0 → 0.6.1 in-place update passed on the owner's Mac.
- **Device tests tonight:** JaiPlayer 1.16.0 passed theme, live follow, persistence and Hindi on the test TV, the test phone and the Mac. StreamFlix was blocked everywhere by pairing, sign-in or the Nearby-devices prompt. No media on the TV or Pixel, so playback was untested.
- **Tomorrow's batch (start at 05:00–06:00 when the owner wakes):**
  1. ks-utility tag, in the 09:00 approval window: KU-037 (remove installed update downloads, Kotlin `fd338d0` and Rust `a3cba0e`) and KU-038 (never install a quarantined app in place, `35bb707`).
  2. Each app moves to it. JaiPlayer: KU-037 call, `Why.QUARANTINE_REMAINS` text, JP-010 (Pixel landscape clipping), the TV Settings safe area. StreamFlix: KU-037, QUARANTINE_REMAINS, SF-023 (ask for Nearby devices only when discovery starts), SF-024 (DEV test server with a seeded test account, owner's `~/Downloads/Media` as the read-only source). Download Manager: swap DM-007 for ks-utility's Rust clean-up, QuarantineRemains text, plus `141fce6`/`f016742`/`d1248be` already on `dev`.
  3. One DEV build per app, then automated tests on the Pixel, Mac and test TV of every app, then the owner's approval.
- **Testing skills (owner approved, not built yet):** `testing-pixel`, `testing-mac`, `testing-tv`, later `testing-windows`. One set of Agent Skills folders (`SKILL.md` plus scripts) in `ks-suite-private/skills/`, linked into `~/.claude/skills/` and Antigravity's `~/.gemini/config/skills/`, so Claude and Google Antigravity use the same skills. The per-app checklists live in each repo's `specs/device-tests.md`. Build them first thing tomorrow.
- **Test files:** only in `aiDevTest` folders ([dev-loop](dev-loop.md#test-files-the-aidevtest-folder-owner-2026-12-05)). `~/Downloads/Media/Images/aiDevTest/` holds 12 test images. Delete them once the tested build is stable in production.
- **Windows (first test on real hardware, 2026-12-05 night):** the Claude desktop app on the owner's Windows 11 Home laptop (10.0.26300) ran [windows-test-brief.md](../windows-test-brief.md) (local file). All three checksums matched and all three installed. JaiPlayer 1.16.0 and Download Manager 0.6.1 passed every check: theme, live follow of Windows dark, Hindi, persistence, update check, playback and download. StreamFlix 1.7.0 opened but stopped at sign-in (SF-024 unblocks it). The report is in `C:\ks-windows-test\report\` on the laptop. App sessions log these in their ledgers tomorrow:
  - **JaiPlayer (Windows):** the menu bar (File/Playback/View/Help) changes language only after a restart, and stays light in Dark, both in-app and with Windows dark. The title bar stays light when the app is Dark and Windows is Light (the known Windows gap).
  - **Download Manager (Windows):** the download details show the folder as `\\?\C:\Users\…\Downloads` (the extended-path prefix leaks into the interface). A tiny download sat at 0% for about 10 s although the file was complete. The installer started the app after installing; check that's intended.
  - **Windows Beta label:** JaiPlayer and Download Manager have now passed automated tests on a real Windows machine. Dropping their Beta label at the next release is the owner's decision. StreamFlix keeps Beta until its next release, which drops it (owner, 2026-12-08): remove `windows: beta` from its `ks-suite.json` and the Beta wording from its release notes in that release.
  - **Note:** because it was installed from the Claude app's shell, Download Manager landed in Claude's virtualised AppData. A normal reinstall puts it in `%LOCALAPPDATA%\KS Download Manager`.
  - **Fix on the Mac, test on Windows (owner, 2026-12-05 night):** the "Windows Fix" session (Sonnet · medium) fixes JP-012, JP-013, DM-008 and DM-009 on the Mac and makes DEV builds. The orchestrator serves the Windows installers to the laptop over the home network, and the laptop only downloads, installs and tests them, with no developer tools installed. A full build setup on the Windows laptop (JDK, Git, WiX first; Rust, Node and the Build Tools later) is set up only if new Windows issues keep coming.
  - **Result (2026-12-06, 00:xx IST):** JaiPlayer DEV 1.16.1 (`658d4c1`) and Download Manager DEV 0.6.2 (`0f5490c`) passed on the laptop. JP-012 and JP-013: Windows now draws its own menu bar, which changes language at once and follows Dark and Light (shortcuts and full screen work). DM-008: the folder shows without `\\?\`. DM-009: the tiny download completes in 0.21–0.26 s (released 0.6.1: about 16 s). Checks a–g pass on both. The DM installer start is a default-ticked "Run" box on the finish page (Tauri's default), kept. These four fixes ship with the next release of each app.
  - **Release plan (owner, 2026-12-06):** JaiPlayer 1.16.1 and Download Manager 0.6.2 release today, after Windows round 4 passes, with Windows Beta dropped. Order: ks-utility release pull request (KU-037, KU-038, and the player volume-slider overlap at compact width if ready), the owner's approval, the tag, the pin moves (KU-037 call and the quarantine text in each app), one final DEV build each, short automated checks on the Mac, Pixel, TV and Windows, then the owner's production approval per app and platform. StreamFlix (SF-025 Connect fix, then device tests against the seeded DEV server) runs alongside.
  - **Changed (owner, 2026-12-06, later):** no release until all three apps pass on every device. ks-utility v0.26.0 ([PR #5](https://github.com/kumasumit/ks-utility/pull/5), head `ed7c2cd`: KU-037, KU-038, KU-039 compact player controls) stays open and untagged. Each app's DEV builds pin `ed7c2cd` with callers at `@dev`, so tests cover the code to be tagged. Fixes ks-utility needs join PR #5. Then: the owner approves PR #5, it is tagged, the apps move to the tag (same code), get a short smoke check, and JaiPlayer, StreamFlix and Download Manager release together on every platform. Devices: Mac, Pixel, TV and Windows. One driver per device: Windows Fix first (JaiPlayer, DM), then StreamFlix.
  - **StreamFlix scope (owner, 2026-12-06):** servers on Mac and Windows; clients on phone, Google TV, Mac and Windows; any client can pick either server. The owner added train 2B now ("Add 2B now"), so 1.8.0 ships trains A and B (desktop clients and the Server/Client split, plus profiles, QR pairing, several servers, keychain credentials and home-network admin), both already built behind flags. Tested against both servers, with a seeded Windows DEV server on the laptop from an `aiDevTest` library.
  - **StreamFlix test matrix (owner, 2026-12-06, "Yes, run it"):** 2 servers (Mac DEV, Windows laptop) × 4 clients (Pixel, Google TV, Mac client, Windows client), each discovering both servers, playing from the one picked and switching without pairing again. Core checks per combination; full checks (photos, theme, Hindi, sizes, 2B security) once per client. A different library on each server; a server-offline check. A Windows Firewall Allow prompt, if one appears, is the owner's to click.
  - **KS HomeHub (owner approved 2026-12-06):** after 1.8.0, StreamFlix becomes KS HomeHub (display name only) in 1.9.0 behind flag H, with a Documents library (PDF, TXT, MD, CSV, XLSX, DOCX; old DOC/XLS download-only) and encrypted offline downloads, at most 5 per category on the phone, Mac and Windows (not TV), re-checked with the server every 30 days. Encrypted playback and file helpers go to ks-utility first. Plan: ks-streamflix `specs/plan-homehub.md`.
  - **JaiPlayer and Download Manager: passed on every device (2026-12-06):** final DEV builds JaiPlayer `efab8e3` and DM `53b18ef` (ks-utility `ed7c2cd` pinned) pass on the Mac, Pixel, TV and Windows, including KU-039's compact player controls. User guides in English and Hindi are on `dev` (Hindi not yet read by a native speaker). They wait for StreamFlix's 8-combination matrix, then the one ks-utility tag and the joint release.
  - **Windows rounds so far:** round 2 found JP-014 at 125% and DM-009 intermittent; round 3 found JP-016 (a crash leaving full screen) and the minimum size in px; DM-009's cause was a 7.5 s connect timeout per address on GitHub's download host (fixed in `7358437`). Round 4 is on the laptop.
- **Devices:** The TV is reached over adb on Wi-Fi (address in `ks-suite-private/devices.md`). The test phone is paired by QR with wireless debugging, and its port changes, so find it with `adb mdns services`.

## Checkpoint, 2026-12-04 morning: phase 2 released

- **Released (owner's approval per app and platform):** ks-utility v0.23.0 (`d4a6b00`) and v0.23.1 (`954810d`, same-day exception, owner: "tag it once it passes on TV and pixel"); [JaiPlayer 1.15.0](https://github.com/kumasumit/ks-jaiplayer/releases/tag/v1.15.0) on all four platforms (`e5da91d`, plain tag); StreamFlix 1.6.0 on Android, Google TV, Mac and Windows (Beta) (`2e0e22c`, platform tags). Both apps on ks-utility v0.23.1 with callers at `@main`.
- **Black picture after Home on the test TV:** fixed in v0.23.1 by the owner's design: a loading spinner over the player until the first frame is drawn, then gone at once; never shown over a playing picture. The silent-play attempts `cfd285d`/`caf6e84` were reverted. The owner passed both apps on the TV and the Pixel.
- **Lessons:** push release tags one at a time (GitHub starts no workflow when more than three tags arrive in one push); the "Protect release tags" ruleset blocks deleting them, so JaiPlayer's four `*-v1.15.0` platform tags stay unreleased on `e5da91d`. One device, one tester at a time: sessions and the owner collided on the TV and the Pixel.
- **Open:** ks-beam's automatic move to v0.23.0 failed (paused app; noted in ks-utility's progress). Hand checks not done this round: Mac by eye, a real phone call and Bluetooth on the Pixel, Windows on real hardware (Beta).
- **Owner, when testing is over:** remove the DEV apps and test files from the TV and the Pixel (only what sessions added; the list is in the local `phase2-next-build.md`, "Cleanup after release"); put back the Pixel's screen timeout and stay-awake; `sudo pmset -a disablesleep 0` on the Mac.

## Checkpoint, 2026-11-30 night: phase 1 released

- **Released:** ks-utility v0.22.0 (`d937932`, shared player screen and engine); StreamFlix 1.5.1 on Android, Google TV and Mac, and 1.5.2 on Windows (Beta, packaging fix `dfdc71f`); JaiPlayer 1.14.0 on all four platforms (`f484a1c`). Released per platform because GitHub had no Mac machines for hours.
- **Phase 2 starts 2026-12-01 with clean sessions** (owner): ks-utility first (the Mac-runner and Windows version-check fixes on `dev` `5b01922`, the Mac in-app update with our signature, the MKV seek fix, U21 audio and video songs, the items in [playback-ui plan](plan-playback-ui.md#after-tonights-release-phase-2-owner-2026-11-30)), then StreamFlix and JaiPlayer in parallel; StreamFlix tested first. StreamFlix starts with its CI trigger change, then Songs (patch saved in ks-suite-private `apps/ks-streamflix/songs-patches/`), the Love match and the phase 2 list. Goal: live on 2026-12-01. Release order and Mac-runner rules: [release cycle](release-cycle.md#mac-machines-at-release-time-owner-2026-11-30).
- **Owner, when testing is over:** undo `sudo pmset -a disablesleep 1` with `sudo pmset -a disablesleep 0`, and the Pixel's and TV's stay-awake settings.

## Active work, 2026-12-04 (owner approved both plans)

- **ks-utility:** Rust signed updates and theme helpers on `dev`, untagged.
- **ks-download-manager:** next MINOR: the in-place Mac updater plus the theme, full lane. Open: the video button on Vimeo and Dailymotion is not yet checked on the released commit. Release-notes nits (an empty bullet, a duplicate Windows Beta line), DEV file names without `-dev+<commit>` and no `production-commit` input in `release.yml` go into ks-utility's and Download Manager's `specs/issues.md`.

## Active group

`ks-utility`, `ks-jaiplayer` and `ks-streamflix` (owner's decision, 2026-11-28; [One development group at a time](working-method.md#one-development-group-at-a-time)).

Execution order (owner's decision, 2026-11-28):

1. `ks-utility`: only what JaiPlayer needs.
2. `ks-jaiplayer`: until the completion criteria in its [playback plan](https://github.com/kumasumit/ks-jaiplayer/blob/dev/specs/plan-playback.md) are met and its stable release is verified.
3. `ks-streamflix`: **active again** (owner, 2026-11-29), in two phases, with the [standard workflow](working-method.md#autonomous-execution). **Phase 1, now:** server security, pairing, storage and transcoding fixes; its release is on ks-utility's `playback-engine` ([switch order](plan-playback-library.md#switch-order), owner, 2026-11-29). **Phase 2:** client playback on `playback-engine` and the macOS and Windows client players; the module tag it waited for (`playback-v1.0.0`) exists since 2026-11-29, and ks-streamflix has been told to move its pin from `be62c80` to it. JaiPlayer stays the priority. **Phase 2 plan approved** by the owner ("Approve plan", 2026-11-29): it starts once phase 1, Photos included, is released; five trains in order, built without stopping: 2A secure playback and the desktop client, 2B profiles, pairing and several servers, 2C backup and storage, 2D remote access, 2E validation and benchmarks. Later work sits behind switched-off build flags; one release per train, each with the owner's approval. Spec: ks-streamflix `specs/plan-phase2.md`, to be committed by its session. **Skip intro, Skip recap and Next episode** (owner approved, "In phase 2", 2026-11-29): Netflix-style, in phase 2's train 2A. The server finds intros and credits from chapters or by comparing a season's episodes; the owner's marks override; no online service. Spec: ks-streamflix `specs/plan-skip-intro-next.md`. Pull request [kumasumit/ks-streamflix#1](https://github.com/kumasumit/ks-streamflix/pull/1) stays open. **Songs and Photos** (owner approved "as recommended", 2026-11-29): libraries alongside Movies and Series. **Photos is part of phase 1** (phone, Google TV and the server's browser; owner, "Add to phase 1", 2026-11-29, replacing "after phase 2"); the desktop client's Photos screens come with phase 2; Songs stays after phase 2. With them: no new third-party library; photo GPS hidden unless turned on; no online music metadata in v1; RAW shown as its embedded preview only; "download original" per device, off by default. Spec: ks-streamflix `specs/plan-songs-photos.md`, to be committed by its session.

**Playback engine** ([plan](plan-playback-library.md), draft): **ks-utility owns the engine** (owner, 2026-11-29), as one module, `playback-engine`, with [rule exceptions](plan-playback-library.md#rule-exceptions-in-ks-utility); fixes are made there and ks-jaiplayer's copy is frozen. **Order** (owner, 2026-11-29): Streamflix finishes the non-playback phase 1 tests on the current DEV build; switches to the engine (ks-utility `dev` pin) in its next DEV build, where the owner tests playback once; ks-utility is tagged after its release pull request is approved; Streamflix moves to the tag and releases phase 1 with the owner's approval. JaiPlayer switches in its next DEV cycle. No new repository or session.

**Priority (owner, 2026-11-29):** the [standard workflow](working-method.md#autonomous-execution) applies to the current JaiPlayer cycle first: all remaining approved features, performance work and the secure reusable playback contract in one consolidated DEV candidate where practical. Done work is not restarted, no release is made per optimization, and ks-utility changes only where needed.

Claude Code sessions, one per repository ([Sessions and ownership](working-method.md#sessions-and-ownership)); checked 2026-11-28, no others open. Session ids change, so they are named by title.

| Repository | Session | Phase |
|---|---|---|
| `ks-suite` | KS-Suite main | Central governance only; idle unless needed. |
| `ks-utility` | ks-utility | v0.20.0 released 2026-11-29 (verified draft releases, production rehearsals). |
| `ks-jaiplayer` | KS JaiPlayer | [v1.13.0](https://github.com/kumasumit/ks-jaiplayer/releases/tag/v1.13.0) released 2026-11-29 with the owner's approval for all four platforms; the playback module is tagged `playback-v1.0.0`. |
| `ks-streamflix` | KS StreamFlix | v1.3.1 in production; `v1.4.0` not released (see [Apps](#apps)). Active: phase 1 (server security, pairing, storage, transcoding) built on `dev`, unreleased; phase 2's module tag now exists. |

**`ks-jaiplayer`** (active since 2026-11-27). [1.13.0](https://github.com/kumasumit/ks-jaiplayer/releases/tag/v1.13.0) and `playback-v1.0.0` are both on commit `1f2fb25`; the [playback contract](https://github.com/kumasumit/ks-jaiplayer/blob/playback-v1.0.0/specs/playback-contract.md) covers pinned https (desktop through a loopback proxy), error codes, the capability report and versioning. Not verified: Windows by hand, pinned playback on a real Android device or behind a system proxy. Details: its [progress](https://github.com/kumasumit/ks-jaiplayer/blob/dev/specs/progress.md).

HDR handling in `ks-jaiplayer`, the owner's note for its next session (2026-11-28; details: [macOS playback](https://github.com/kumasumit/ks-jaiplayer/blob/dev/specs/plan-macos-playback.md), [playback plan](https://github.com/kumasumit/ks-jaiplayer/blob/dev/specs/plan-playback.md)):

1. Release 1.12.0 ships HDR tone-mapped to SDR by the app's shader. HDR is not changed before that release.
2. Completion criterion 1 (HDR colour correct) stays open. To close it: a real HDR film; an HDR check with real content on the test phone and a real Google TV (installed over adb), confirming the device actually outputs HDR (emulators are not valid for this); true HDR on macOS checked on the owner's HDR TV over HDMI with HDR on, because the Mac's built-in screen is not an XDR display; Windows later.
3. (This engine work moved to ks-utility on 2026-11-29.) After 1.12.0: macOS route A from the trial (`AVSampleBufferDisplayLayer`), approved by the owner in principle. First a DEV-only "Experimental video output" switch for the owner to judge on the HDR TV, then the full build from the orchestrator's specification. The current shader path stays as the fallback and for Windows.
4. Routine work on Sonnet Medium.

## Open handoffs

Fields: [Handoffs](working-method.md#handoffs).

| Source → target | Responsible session | Requirement | Acceptance | Blockers | Next action |
|---|---|---|---|---|---|
| `ks-suite` → `ks-utility` (2026-11-29, owner approved) | Claude Code, ks-utility | Take over the playback engine ([plan, migration steps 1–3](plan-playback-library.md#migration)): bring it with history onto `dev`, untagged, as `playback-engine`; rename packages in their own commit; make engine fixes and JaiPlayer's open engine work there.<br>**Reason:** the owner's ownership decision. | History kept, the module builds and its tests pass on `dev`, an app without it builds unchanged; no tag until that is proven. | none | Start now. A release may carry the engine while no app uses it, once an app without it is proven to build unchanged ([D6](plan-playback-library.md#decisions)). |
| `ks-suite` → `ks-jaiplayer` (2026-11-29, owner approved) | Claude Code, KS JaiPlayer | Freeze the playback module and decoder; hand open engine work (such as the macOS HDR output) to ks-utility with its notes; hand later engine bugs over ([rule](plan-playback-library.md#where-a-fix-goes)).<br>**Reason:** the owner's ownership decision. | No further engine commits in ks-jaiplayer; the open work is listed in a handoff. | none | Send the open work to ks-utility. |
| `ks-suite` → `ks-utility` (2026-11-29, macOS Intel dropped) | Claude Code, ks-utility | Remove Intel macOS builds ([rule](release-cycle.md#macos-apple-silicon-only)): the `mac-intel` input and Intel runners in `kotlin-app-release.yml`, the x64 macOS verify job in `tauri-app-release-publish.yml`, the engine's Intel libVLC download; `ks-suite-check` fails an app that builds Intel macOS. Keep the updater's Intel detection, so an Intel install is never offered an arm64 file (add a test).<br>**Reason:** the owner's decision.<br>**Order:** a caller that still passes `mac-intel` must keep working at `@main` until every app has dropped it (ignore the input before removing it, and let paused apps' releases pass until they are next worked on). | No shared workflow starts an Intel macOS runner; an Intel updater gets no arm64 asset (tested); an app that still passes the old input is not broken. | none | Plan with the speed work: it removes JaiPlayer's slowest DEV job. |
| `ks-suite` → `ks-utility` (2026-11-29, Windows beta) | Claude Code, ks-utility | The shared release workflows label Windows "Beta" in the release notes and carry the CI evidence the [rule](release-cycle.md#windows-releases-as-beta) asks for (tests on the Windows runner; installer built, installs, starts and uninstalls; app start checks), without marking the release a pre-release.<br>**Reason:** the owner's rule; rules code can carry live in ks-utility. | A Windows release's notes say Beta; it is a normal release with `SHA256SUMS`; a failed install or start check stops it. The landing-page label needs no change today. | none | Plan before the next Windows release. |
| `ks-suite` → `ks-utility` (2026-11-29; replaces the app-module handoff) | Claude Code, ks-utility | For the [playback engine plan](plan-playback-library.md) (draft): (1) `ks-suite-check` fails an app that depends on another app's repository (`.gitmodules`, Gradle `includeBuild`); no new submodule is accepted; (2) ks-utility's CI runs the playback build and tests only when `kotlin/playback-engine` or the catalog and build files they use change; (3) an app not using `playback-engine` builds unchanged.<br>**Reason:** rules code can carry live in ks-utility ([Rule architecture](rule-architecture.md)).<br>**Transition:** until both apps are on `playback-engine`, an app using ks-jaiplayer at a `playback-v*` tag (a commit only in a DEV build) still passes. | After the transition a dependency on another app fails, and before it a `playback-v*` pin passes; a change outside playback runs no playback jobs; an app without it builds unchanged. Tests cover each case. | The plan's approval | The ks-utility session plans it once the plan is approved. |
| owner → `ks-download-manager` (2026-11-28) | Claude Code, ks-download-manager (paused; starts only on the owner's authorization) | On a YouTube video page in Chrome the extension shows a visible download button, as Internet Download Manager does.<br>**Reason and evidence:** the app's approved plan already includes a one-click best-quality YouTube download through the extension; the owner sees no button today.<br>**Expected:** a small floating "Download" button anchored to the video player (not in YouTube's button row, so layout changes do not hide it); on watch pages, also after moving between videos without a reload, in theatre and full-window modes; dismissible. One click sends the video to the desktop app at the best available quality; if the app is not running, the button says so. The same button on other sites with a video player; the image hover download on X stays as it is. English and Hindi text through ks-utility.<br>**Dependency:** the current ks-utility tag at the time of work. | First find and record why the button does not show (extension not loaded, outdated build, or page detection). Then it shows within 2 seconds on 5 different YouTube videos in a row without reloading, a click starts the download in the app, and a test covers page detection. | The app is paused. | Wait for the owner to make `ks-download-manager` active. |

## Open decisions for the owner

1. **The scope of StreamFlix's approved plan** (phases 1 and 2 above set the order).

## Apps

| App | Latest production | ks-utility | State |
|---|---|---|---|
| `ks-jaiplayer` | v1.16.1 (2026-12-07; all platforms, Windows out of Beta) | v0.26.0 | **active group** |
| `ks-beam` | v1.7.2 | v0.18.4 | paused |
| `ks-tv-launcher` | `google-tv-v0.12.4` | v0.18.4 | paused |
| `ks-vault` | `android-v1.4.6` | v0.18.4 | paused |
| `ks-expense-manager` | `android-v0.5.4` | v0.18.4 | paused |
| `ks-download-manager` | v0.6.3 (2026-12-12, macOS & Windows out of Beta; Chrome v0.6.2) | v0.26.0 | **active** |
| `ks-forge` | v0.4.1 (2026-12-14; macOS & Windows) | v0.28.0 | **active** |
| `ks-zipextractor` | v1.0.0 (2026-12-14; macOS & Windows out of Beta) | v0.28.0 | **active** |
| `ks-streamflix` | v1.10.0 (2026-12-13; Android, Google TV, Mac, Windows) | v0.26.0 | **active group** |

The initial rollout on ks-utility v0.18.4 (no approval needed) finished for seven apps; paused apps stay on their pins until next worked on (ks-beam's automatic move to v0.23.0 failed).

Paused apps' own to-dos (the DEV variant, clean PROD data, the approval wording in their docs) are in each app's notes and are picked up when the app becomes active.

## Speed and size

Approved by the owner, 2026-11-29:

- [Fast DEV loop](dev-loop.md): **in force** for every app and ks-utility.
- [Size, start-up and CPU budgets](performance-budgets.md): **measuring may start now** (JaiPlayer and Streamflix); the rest starts after Streamflix phase 1's release and the playback-engine switch; budgets are confirmed after the first measurement.
- ks-utility's modules plan (its `plan-modules.md`): starts after Streamflix phase 1's release.

## Windows beta

[Windows releases as beta](release-cycle.md#windows-releases-as-beta) (owner, 2026-11-29). Open for each app with a Windows version, until it passes:

| App | Windows: the owner's hands-on test on a real Windows machine |
|---|---|
| `ks-jaiplayer` | open |
| `ks-streamflix` | open |
| `ks-beam` (paused) | open |
| `ks-download-manager` (paused) | open |
| `ks-forge` (paused) | open |

Each app's session adds the item to its own `specs/progress.md`. The landing page already shows Windows as beta for all five (each app's card and `site/apps.json`, checked 2026-11-29). The release-notes label is in the [ks-utility handoff](#open-handoffs).

## Private reference files

Each app's `references.md` is private and lives only in the private architecture repository; it is git-ignored here. Each app session adds `references.md` to its repository's `.gitignore` when next worked on; the ks-download-manager session is doing its own now (as reported by the orchestrator session, 2026-11-29).

## DEV build times

Latest wall-clock time of a DEV build; target 5 minutes with warm caches ([Fast DEV builds](release-cycle.md#fast-dev-builds)). Baseline measured 2026-11-29, as reported by the orchestrator session.

| App | Latest DEV build | Notes |
|---|---|---|
| `ks-streamflix` | about 13 min | macOS 12, Windows 13, Android 11; CI 18 min on Windows |
| `ks-jaiplayer` | 2–24 min | local Mac loop (tests, build, install) 20 s with warm caches |

## macOS Intel builds to remove

[Apple Silicon only](release-cycle.md#macos-apple-silicon-only) (owner, 2026-11-29). Checked on each repository's `dev` and latest release the same day.

| Repository | Has Intel | What to do, and when |
|---|---|---|
| `ks-jaiplayer` | `mac-intel: true` in its release caller; v1.13.0 has a `-macos-x64.dmg`; the Intel libVLC download | Its session is removing it now (as reported by the orchestrator session). |
| `ks-download-manager` (paused) | `x86_64-apple-darwin` job and sidecars; release scripts, tests, README and docs expect both dmgs; v0.4.1 has an x64 dmg | Remove when next worked on. |
| `ks-streamflix` | No Intel dmg, but `Mac/x86_64` natives (`build.gradle.kts`) and a `macos-x64` FFmpeg mapping | Its session removes the unused Intel parts. |
| `ks-utility` | `mac-intel` input and Intel runners in `kotlin-app-release.yml`; an x64 macOS verify job in `tauri-app-release-publish.yml`; the engine's Intel libVLC download | [Handoff](#open-handoffs). |
| `ks-beam`, `ks-forge` | No Intel build (arm64 dmg only) | Nothing; `ks-forge`'s plan drops its "Intel Mac" option when next worked on. |
| `ks-tv-launcher`, `ks-vault`, `ks-expense-manager` | No Mac build | Nothing. |

## Owner steps pending

- None for Download Manager: it passed automated tests on the owner's real Windows laptop (2026-12-06 and 2026-12-12).

## Shared changes waiting to be adopted

| Change | Where | Adopted by |
|---|---|---|
| `SHA256SUMS`, ks-utility version and signing status in release notes, `environment: production` on publish, DEV build mode and DEV signing, `isDevBuild` | ks-utility v0.19.0 (tagged 2026-11-27 with the owner's approval; DEV mode not yet run in an app) | none yet; each app when active. To adopt: pass the four `DEV_*` secrets in its release caller, read `ksVariant`/`ksDevVersion` for the DEV IDs (Kotlin) or the `variant` output and `tauri.dev.conf.json` (Tauri), add the Tauri publish inputs `ks-utility` and `signing`, and have its `ks-utility-bump.yml` caller on `main` |

## Done (suite)

- ks-utility v0.19.0 released with the owner's approval.
- GitHub protection applied: `production` environment (owner as reviewer, release tags only) on every app; "Protect main" and "Protect release tags" rulesets on every app, ks-utility and ks-suite.
- Rules written: [Release cycle](release-cycle.md), [Architecture standards](architecture-standards.md), [Working method](working-method.md), [Rule architecture](rule-architecture.md).
- Landing page readable by search engines; all repositories under `kumasumit`, with descriptions and topics.

- **Batch, then test (owner, 2026-12-06):** no more feature-by-feature builds. Each active app collects all open fixes and features into one batch, one DEV build, then the full automated matrix (every device, both StreamFlix servers, crawl, input cases, PIN tests as code, auto-pair). The owner tests everything together next week; the joint release follows that. HomeHub (1.9.0) stays in planning.
