# 2027-01-02

* **Update**: [Landing page](landing-page.md): the KS Labs home page is rebuilt with the store inside: plain HTML pages in English and Hindi for every device, app and the install help, written at each deploy by `render-static.mjs` from `updates.json` and `store-data.mjs`; `updates.json` has each file's size and the Chrome extension apart; the apps' design tokens moved from `site/theme.css` to `specs/design-tokens.css`; new checks `scripts/store-pages.test.mjs` and `scripts/site-browser-check.mjs`.

# 2026-12-27

* **Update**: the KS Labs page: "Installing" has separate notes for Windows and for the first start on a Mac (three steps, why macOS asks, updates from inside the app), in English and Hindi, also in each app's details.

# 2026-12-26

* **Update**: [Versioning and signing](versioning-signing.md#production-secrets), [Release cycle](release-cycle.md): `sync-prod-secrets.sh` adds no reviewer to an app in solo mode, and `new-app.mjs` gives a new app a `ci.yml` with the job `ci-pass`.
* **Update**: [Landing page](landing-page.md): no timed runs of the Pages workflow any more; each release tells the page to update itself (owner's decision).

# 2026-12-22

* **Update**: [Landing page](landing-page.md) (D73): `collect-apps.mjs` and `count-downloads.mjs` take `GITHUB_TOKEN` or `GH_TOKEN` and stop before any request without one; `suite-pulse.mjs` skips its GitHub radar instead of asking anonymously.

# 2026-12-20

* **Update**: [Progress](progress.md): the checkpoint of the releases with the updater (D67); `site/apps.json`, the fallback list, has today's versions.

# 2026-12-16

* **Update**: [Versioning and signing](versioning-signing.md#production-secrets), [Release cycle](release-cycle.md), [Cross-repository relationships](cross-repo.md), [Rule architecture](rule-architecture.md): `scripts/sync-prod-secrets.sh` (owner only) puts production secrets into each repository's environment `production`, limited to `main` and the release tags; the workflow templates use a production secret only in a job of that environment and call ks-utility at `@release`; `suite-status` reads `@release`. The template's `notify-site` job is gone: ks-utility's publish job tells the site ([Landing page](landing-page.md)).

* **Update**: [Landing page](landing-page.md#the-ks-labs-site-d60), [Release cycle](release-cycle.md) and the root (D60, D53): the root is `kslabs-apps/kslabs-apps.github.io` (workspace root and Pages site, `site/`, `main` only, cold-start clone in `AGENTS.md`); `suite-registry.json` holds each repository's KS Labs `name` and `repo` and `scripts/registry.mjs` is the one place scripts turn an id into a GitHub name; `agy-git-guard.mjs` uses the commit-msg hook's attribution patterns; the Windows laptop, TV and phone are no longer named in tracked files (`KS_WIN_HOST`, `KS_WIN_ACCOUNT`, `KS_TV_ADDR`)

* **Update**: [Testing](testing.md) and the root: AI attribution is refused by settings, the commit hook and the pull request check (D60); no Mac runner on routine pushes or pull requests (D62); `scripts/win-selftest-guard.ps1` (D61, not yet run on the real Windows laptop); [DESIGN.md](../DESIGN.md) with three design skills and a pinned `agent-browser` option (D54).

# 2026-12-15
- Vendor-neutral architecture & Phase 1 root upgrade (Decisions D53–D59): added `suite-registry.json`, universal `AGENTS.md`, `<40`-line `CLAUDE.md`, `.aiignore` / `.claudeignore`, `agents/*.md`, `skills/*/SKILL.md`, thin `.claude/agents/*-agent.md` (`model: sonnet`, no recursive spawn), hardened `scripts/{ks-lock,quiet-build,test-android-bg,test-macos-bg,sync-agent-configs,bootstrap}.sh`, `scripts/new-app.mjs`, `templates/workflows/{pr-check,merge-to-prod,release-bridge}.yml`, `pages.yml` `app-released` dispatch, and [build-memory-release-spec.md](build-memory-release-spec.md) covering `ks-code` (`rust-native` + `gpui`) and `ks-ludo` (`kotlin` offline Android) plus fresh-device portability.
- Phase 0 local hygiene: installed `sccache 0.21.0`, configured host `~/.gradle/gradle.properties` (`-Xmx3g` / `-Xmx2g`) and `~/.cargo/config.toml`, and pruned 11 duplicate/stale AVDs (`~/.android/avd` `49G -> 11G`, keeping `ks-phone-36`, `ks-tv-36`, `ks-tv-55in`).

# 2026-12-14
- `testing.md`: the JaiPlayer run-ui-task example passes `highest`; its per-machine MSI fails with 1603 / Error 1925 without elevation.

- [Release cycle](release-cycle.md#the-root-repositorys-promotion-lane-ast-016-2026-12-14): root `main` fast-forwarded `51b27e2..1a8e039` at 2026-12-14 22:29 IST (owner approved, including `scripts/**`, `site/**`, and `.github/**`; `Scripts test` `49317219139` green).
- [Release cycle](release-cycle.md#fast-dev-builds): DEV targets are 5 minutes to the first installable artifact per affected platform and 7 minutes for all automated checks; production builds may reuse only SHA-256-verified, read-only dependency caches, with compiled-output caching off (owner).
- [Testing](testing.md#windows-ui-tasks-the-status-contract-ast-008-2026-12-14): the scripts the Windows wrapper generates are parsed by PowerShell 7 (ubuntu) and Windows PowerShell 5.1 (windows-2025) in the `Scripts test` workflow; `scripts/ps-parse.mjs` also checks the producer scripts when given their paths (AST-014 review).
- [Cross-repo](cross-repo.md#reading-an-apps-pin-suite-status-ast-012-2026-12-14): `suite-status --release` fails a `dev-pin` too, for the check before a production release; `--strict` stays the DEV-round check (AST-012 review).
- [Live handoff state](handoff.md#transfer-of-the-writer-role-owner-2026-12-14): a quota-stopped writer keeps its row (`awaiting owner`), never `none`, and nobody takes over from it without the owner naming the next writer (AST-013 review).
- [Release cycle](release-cycle.md): `install-dev-mac.sh` keeps its staging folder, with the previous app in it, on any exit from the first move until the swap is complete, including a signal (AST-009 review).
- [Working method](working-method.md): `architecture.mjs save` review fixes: with a remote it refuses unless HEAD is `main`; render and check run only when `architecture.md` or `architecture.png` are being saved (so `save -- downloads/` never rewrites the PNG or trips on another session's draft); it pushes only when HEAD is this run's commit; git errors are one clear line (AST-010).
- [Testing](testing.md#windows-ui-tasks-the-status-contract-ast-008-2026-12-14): `run-ui-task` review fixes: `-NonInteractive`, script arguments after `--` (examples for both producers), a task that did not end normally is stopped in `finally`, an absolute drive-letter status path, scp/ssh failures always exit 1, raw status lines printed with `RAW: `, UTF-16 status is `UNVERIFIED` (Opus High review, AST-008).
- [Landing page](landing-page.md#downloads): the nine release lookups start when the apps are first shown, not on every visit to the home view (AST-017). Checked in the browser: home view 0 requests to api.github.com; `#apps` 9; a direct load of `#apps` 9.
- [Release cycle](release-cycle.md#the-root-repositorys-promotion-lane-ast-016-2026-12-14): the root repository's promotion lane is written down: `dev` to `main` fast-forward only, the owner's named approval naming SHAs and paths, an extra named approval when `scripts/**`, `site/**` or `.github/**` change, checked and recorded; no ruleset change (AST-016).
- [Live handoff state](handoff.md), [Progress](progress.md): device addresses, host names and installed-version inventories moved out of the public specs to `ks-suite-private/devices.md`; the public text keeps a pointer and the device-holder table (AST-015; no history rewrite).
- [Landing page](landing-page.md#the-app-card-ks-suitejson): a card that omits `platformStatus` no longer drops the entry's per-platform Beta label (a card ends a Beta with `{}` or `released`), and the static list for search engines shows "Windows (Beta)" per platform; `collect-apps.mjs` and `render-static.mjs` are importable and tested in CI (AST-006). StreamFlix's card must now say `"platformStatus": {}` to leave Windows Beta.
- [Versioning and signing](versioning-signing.md#a-new-repository-signing-first), [Landing page](landing-page.md), `CLAUDE.md`: the new-repository checklist gains "the ks-utility dispatch token covers the new repository" (AST-018).
- [Cross-repository relationships](cross-repo.md#reading-an-apps-pin-suite-status-ast-012-2026-12-14): `suite-status` reads a ks-utility pin in layers (Kotlin: committed submodule link vs checkout, `UNINITIALIZED` never shows the parent's HEAD; Tauri: every manifest, engine crate and lockfile, `CONFLICT` on disagreement), marks `@dev` as `dev-pin` and untagged commits as `UNTAGGED`, and `--strict` fails on anything else (AST-012).
- [Live handoff state](handoff.md), `CLAUDE.md`, `AGENTS.md`, [Working method](working-method.md): the writer lock is a per-repository table (provider and session, since, base SHA, checkpoint) with a device-holder table; a role moves only by explicit transfer; quota exhaustion means stop, checkpoint and notify, with no automatic takeover (owner, D43, withdraws the old step 3). `scripts/suite-status.mjs`: ahead/behind are `null` when there is no upstream or comparison, show the fetch age as `unverified`, and are `verified` only after the opt-in `--fetch` (AST-011, AST-013).
- [Fast DEV loop](dev-loop.md#safe-file-operations-on-the-owners-machines-2026-12-06): `scripts/install-dev-mac.sh` stages and verifies the new DEV app inside `~/Applications/aiDevTest`, keeps the old one until the new one is in place (restored on failure), resolves the destination with `pwd -P`, and refuses symlinks and a running app; tested in CI on macOS (AST-009; the owner rated it P2).
- conventions: every setting with a choice of values on every Settings page is a drop-down; actions stay buttons (owner).
- [Working method](working-method.md#architecture-handoffs): `architecture.mjs save "<msg>" [-- <paths>]` commits only the paths it is given (default `architecture.md`, `architecture.png`), refuses foreign staged changes, fast-forwards first, and pushes only origin/main plus this run's one commit; `downloads.mjs --snapshot` saves `-- downloads/` (AST-010).
- [Testing](testing.md#windows-ui-tasks-the-status-contract-ast-008-2026-12-14): `win-test.mjs run-ui-task` binds the status to a run ID (`-RunId`, `-StatusFile`), waits for the task to end, requires `LastTaskResult` 0 and exits 0 only for the current run's PASS; exit codes 2 to 7 for the other outcomes (AST-008).
- [Testing](testing.md#root-scripts-ast-014): the root scripts (`win-test`, `architecture`, `suite-status`) run their command only when started directly, and `.github/workflows/scripts-test.yml` runs `scripts/*.test.mjs` on every push that touches `scripts/**` (REV-20261214-01, AST-014; owner approved items 1-6, 19:51 IST).
- [Cross-repository relationships](cross-repo.md): `KS_APPS_DISPATCH_TOKEN` now covers all repositories (owner, 2026-12-14; AST-018).
- `CLAUDE.md`, [Cross-repository relationships](cross-repo.md), [Playback library plan](plan-playback-library.md): the once-a-day ks-utility tag limit is removed (owner, 2026-12-14); tag when needed, with the owner's approval, avoiding a running app release.
- `README.md`, `site/apps.json`: KS ZipExtractor listed (missed at its 1.0.0 release). `CLAUDE.md`, [Landing page](landing-page.md): rule that a new app is listed in the README, the landing page and ks-suite-private the day its first release ships; `AGENTS.md` points every agent to `CLAUDE.md`.
- `handoff.md`: claude handed back to neon at 13:50 IST (writer lock `none`), with the queue and device state.
- `handoff.md`: rules for switching between neon and Claude (writer lock, hand-back at 13:50, Claude watches from 14:00); `scripts/win-test.mjs run-ui-task` takes `highest` for per-machine MSIs.

* **Added**: [Live Handoff State](handoff.md) and standardized suite scripts (`scripts/suite-status.mjs`, `scripts/gh-ks.sh`, `scripts/win-test.mjs`, `scripts/adb-devices.sh`, `scripts/install-dev-mac.sh`), plus updated `CLAUDE.md` and `.gitignore` (`/ks-zipextractor/`, `/windows-dev-builds/`) for seamless Neon ↔ Claude Opus handoffs and safe multi-device verification.
* **Update**: [Progress](progress.md): checkpoint: released and installed `ks-utility v0.28.0` (`19f6de1`), `KS Forge v0.4.1` (`880ac14`, run `49206936870`), and `KS ZipExtractor v1.0.0` (`c28c86b`, run `49206723004`, Windows out of Beta) on Mac (`/Applications/`) and Windows 11 (the Windows test laptop); archived verified DEV screenshots and deferred Tier 1 Linux plan in `ks-suite-private`; cleaned all temporary installers (`KS StreamFlix Server` untouched).
* **Update**: [Working method](working-method.md#antigravity-orchestrator--repo-scoped-subagents-owner-2026-12-13): "neon" is the Antigravity orchestration session; Claude finishes neon's assigned tasks when Antigravity is out of quota (owner).

# 2026-12-13

* **Update**: [Progress](progress.md) and [Issue tracking](issue-tracking.md): registered `ZE` issue prefix for `ks-zipextractor`; recorded 3-repo parallel sprint checkpoint (`ks-utility` `02f29df` `v0.28.0` prep, `ks-zipextractor` `19b60f4` local Compose Desktop scaffold + 36/36 tests + macOS app distributable, `ks-forge` `5ffec6d` `v0.4.0` dev ready + 38 Rust / 48 TS / macOS selftest pass) and terminated all three repo-scoped subagents cleanly per `D40`.
* **Update**: [Progress](progress.md): checkpoint: `KS Forge v0.3.0` (`d1c842d`, pinned to `ks-utility v0.27.0`) released and installed cleanly on Mac (`/Applications/KS Forge.app`) and Windows 11 (the Windows test laptop, `%LOCALAPPDATA%\KS Forge\ks-forge.exe`) after `FG-001`–`FG-003` fixes, DEV `49117059435` Mac `selftest` + the Windows test laptop screenshot pass (`ks-suite-private`), and release run `49118096516`; temporary DEV/PROD installers cleaned and final `built ✔` checkpoints saved in `ks-suite-private`.
* **Update**: [Progress](progress.md): checkpoint: `ks-utility:archive-engine` Phase 2 (official UnRAR `7.3.2` JNI bridge, `libks_unrar.dylib` 319 KB, 29/29 JVM + 154/154 TS tests pass, `.github/workflows/archive-engine.yml` run `49115167922`) and 8 owner-approved Hindi glossary terms (folding "Recipe" under Workflow) pushed on `ks-utility` `dev` (`d7d25f8`, `2383883`); `ks-forge` folded "Recipe" under Workflow (`4bb47c7`), added 0.3.0 changelog (`d6087cc`), upgraded `release.yml` (`342c611`), passed CI (`49096218165`), and ran `v0.3.0` DEV build (`49114067044`: `mac` passed 6m 46s, `windows` failed at `Install, self-test, uninstall`); `ks-utility` subagent terminated cleanly.
* **Update**: [Progress](progress.md): checkpoint: `ks-utility:archive-engine` Phase 1 committed on `ks-utility` `dev` (`6fcc506`, 19/19 JVM + 154/154 TS tests + `apiCheck` + `suite-check` pass); `ks-forge` Phase 0 + Phase 1 committed on `ks-forge` `dev` (`57b509f`, pinned to `ks-utility v0.27.0`, 42/42 TS + 33/33 Rust + 7/7 script tests + 0 clippy warnings + `suite-check` pass); `ks-forge` subagent terminated cleanly and finished standalone sidebar threads removed.
* **Update**: [Working method](working-method.md#antigravity-orchestrator--repo-scoped-subagents-owner-2026-12-13): locked in the `KS Suite Orchestrator Session` model (pinned main orchestrator + repo-scoped subagents for `ks-utility` and each app, one-writer-per-repo lock, checkpoint-before-cleanup, terminate subagents after checkpointing, archive finished standalone planning sessions, `/compact` main orchestrator only after `KS-Suite` + `ks-suite-private` checkpoints; owner approved). Also tagged and published `ks-utility v0.27.0` (`f895c58`) activating the optimized release pipeline across `@main` and kicked off `KS ZipExtractor` Phase 1.
* **Update**: [Progress](progress.md): checkpoint: suite-wide release & CI speed optimizations committed on `dev` in `ks-utility` (`f895c58`, 154/154 tests pass), `ks-streamflix` (`d92ec6c`), `ks-download-manager` (`b498160`), and `ks-jaiplayer` (`ccff4bd`); private architecture decisions (`D34`–`D39`) and timestamped registry (`registry.md`) recorded and synced in `ks-suite-private` (`ab315f4`); planned `ks-zipextractor` + `ks-utility:archive-engine` awaiting approval; separate `KS Forge` planning session opened.
* **Update**: [Progress](progress.md): checkpoint: KS StreamFlix 1.9.0 (`f212615`) and 1.10.0 (`3992694`) released on all four platforms and installed cleanly across Windows Server, Mac Server, test TV and Google Pixel (zero DEV builds, desktop servers only on Windows & Mac); refreshed Apps table; recorded the Windows SSH testing harness and battery-mode scheduled task lesson.

# 2026-12-12

* **Update**: [Progress](progress.md): checkpoint: KS Download Manager 0.6.3 (DM-025, Delete dialog overflow) released on macOS and Windows after Mac and real-laptop tests; DEV builds, 0.6.2 and test files removed from both machines; lessons on runner capacity, platform changelog headings and relayed approvals.

# 2026-12-08

* **Update**: [Release cycle](release-cycle.md): KS StreamFlix leaves Windows Beta with its next release (owner).
* **Update**: [Progress](progress.md): StreamFlix's next release drops `windows: beta` from its card; the landing page restyled with the unslop skill (warm neutrals, one teal accent, no gradients) and its app-list collector fixed (a field an app's card drops no longer lingers, which kept JaiPlayer and Download Manager on Windows Beta).

# 2026-12-07

* **Update**: [Progress](progress.md): one checkpoint for the joint release, device state and the pending list for the next session.
* **Update**: [Progress](progress.md): KS StreamFlix 1.8.2 released and verified (SF-061 server MSI uninstall fix); all four of the joint release are out.
* **Update**: [Progress](progress.md): checkpoint: ks-utility v0.26.0, KS JaiPlayer 1.16.1 and KS Download Manager 0.6.2 released and verified; KS StreamFlix 1.8.0 and 1.8.1 not published (production Windows server MSI fails to uninstall, 1603); next steps.

# 2026-12-06

* **Update**: [Release cycle](release-cycle.md#automated-acceptance-instead-of-the-owners-hand-test) and `CLAUDE.md`: the owner's hand test of DEV builds is replaced by the automated device suite on every device, which grows with every fix; the owner's release approval stays (owner).

* **Added**: [Fast DEV loop](dev-loop.md#safe-file-operations-on-the-owners-machines-2026-12-06): after a session wiped the Mac's /Applications with an unguarded `rm -rf`, scripts never delete in /Applications or system folders, DEV Mac apps install to ~/Applications/aiDevTest/, and every variable `rm -rf` is guarded.
* **Update**: `CLAUDE.md`: every app offers a visible "Check for updates" action on every platform, in Settings and the desktop app menu (owner).
* **Update**: [Testing](testing.md#automated-screen-crawl-owner-2026-12-06): device tests are fully automated; DEV builds pair with the seeded test server through a DEV-only pairing file, so nobody types a PIN (owner).
* **Added**: [Testing](testing.md#automated-screen-crawl-owner-2026-12-06): every DEV build gets an automated crawl of every screen on every device; error text, squeezed or clipped text, untranslated text and logged exceptions become ledger issues with regression tests, fixed in the next build, without prompting the owner (owner).
* **Update**: [Progress](progress.md): KS HomeHub plan approved (rename of KS StreamFlix, Documents library, protected offline downloads), built after StreamFlix 1.8.0; the plan lives in ks-streamflix `specs/plan-homehub.md` (owner).
* **Added**: [User documentation in English and Hindi](user-docs.md): every app keeps `README.md` and `README.hi.md` on `main` (what it does, install, setup, use, settings, privacy, troubleshooting, uninstall); the active apps add them in the joint release (owner).
* **Update**: [Release cycle](release-cycle.md#beta-for-platforms-not-tested-on-a-real-machine) and `CLAUDE.md`: KS JaiPlayer and KS Download Manager leave Windows Beta with their next releases, after automated tests on the owner's real Windows laptop; StreamFlix stays Beta (owner).
* **Added**: [Responsive interface on every screen](responsive-ui.md): every screen works at every size, scale and text size its platform allows; width classes, desktop minimum size and window-state restore, size tests (owner).
* **Added**: [Reusable skills](reusable-skills.md): reusable commands, interface patterns and backend wiring become Agent Skills in `ks-suite-private/skills/`, shared by Claude and Antigravity; generic code still goes to `ks-utility` (owner).

# 2026-12-05

* **Update**: [Fast DEV loop](dev-loop.md#test-files-the-aidevtest-folder-owner-2026-12-05): every test file a session adds goes only in an `aiDevTest` folder, on every device and in every app, and is deleted once the tested build is stable in production (owner).
* **Exception**: [Release cycle](release-cycle.md): ks-utility tags twice on 2026-12-05 (v0.24.0 pushed about 08:30 IST, v0.25.0 later), a one-day exception to "at most once a day" so the theme, KU-036 and the Hindi terms ship with that day's releases of KS JaiPlayer, KS StreamFlix and KS Download Manager (owner, 2026-12-05). The rule is unchanged.
* **Update**: [Fast DEV loop](dev-loop.md#closing-the-waiting-gaps-owner-2026-12-05): rule 4, the Mac keeps working with the lid closed during a working period (`pmset disablesleep 1`, set by the owner), instead of keep-awake only during rounds (owner).
* **Update**: [Progress](progress.md): `KS_UPDATE_KEY` is set in the `production` environment of all eight app repositories (owner, 2026-12-05); removed from the owner steps. Only a new Mac app repository needs it set the same way. `ks-suite-private/scripts/make-update-keys.sh` lists every app repo.
* **Update**: [Fast DEV loop](dev-loop.md#closing-the-waiting-gaps-owner-2026-12-05) and [Release cycle](release-cycle.md#one-approval-sitting): closing the waiting gaps measured on Download Manager 0.6.0 (8 h 40 min for 25 min of CI): a local check before every push, one push per round, no idle waiting, keep-awake only during rounds, CI and DEV build together, Tauri builds within 5 minutes, no CI for docs-only pushes, one approval sitting for ks-utility and the app, and two approval windows a day (owner).

# 2026-12-04

* **Update**: `CLAUDE.md`: the theme choice sits in Settings, then Appearance, then Theme in every app; ks-utility gives the logic and labels, each app builds the control (owner).
* **Update**: [Progress](progress.md): refreshed apps table (Download Manager v0.5.1, JaiPlayer 1.15.0, StreamFlix 1.6.0, ks-utility v0.23.1), active work (ks-utility Rust signed updates and themes; Download Manager next MINOR) and owner steps (`KS_UPDATE_KEY`, Windows test).
* **Update**: `CLAUDE.md`: every app offers System default, Light and Dark themes through ks-utility (ks-utility's `specs/plan-theme.md`); first JaiPlayer, StreamFlix and Download Manager, then the rest (owner).
* **Update**: [Working method](working-method.md#architecture-handoffs), `CLAUDE.md`: only owner-approved Claude artifacts, architecture or review images and mockups are saved, in `ks-suite-private` each app's session saving its own in `apps/<repo>/`, with a README (date, approval, decision) and no claude.ai links, never in a public repository (owner).
* **Update**: [Issues](issues.md): backfilled KS-Suite's ledger with the three process issues recorded since 2026-11-30 (tag-push limit, release-tag ruleset, shared test devices); their times were not recorded, so they show `--:--`.
* **New**: [Issue tracking and regression tests](issue-tracking.md) and KS-Suite's own [Issues](issues.md) ledger: every repository records its issues in `specs/issues.md` with an ID and timestamp, ties each fixed issue to a test by an `issue:` marker, and ks-suite-check enforces it (owner).
* **Update**: [Release cycle](release-cycle.md): fast lane for low-risk fixes: a PATCH fix outside the updater, stored data, security, signing and release workflows is released once automated tests and the DEV build's install-and-start checks pass, without the owner's manual test; the owner still approves; issues found later go into the next build (owner).
* **Update**: [Progress](progress.md): phase 2 released (ks-utility v0.23.0 and v0.23.1 with the TV loading spinner, JaiPlayer 1.15.0, StreamFlix 1.6.0); lessons on pushing release tags one at a time and one tester per device.

# 2026-12-02

* **Update**: [Working method](working-method.md): build and test in rounds: one build per round, full emulator and Mac tests, all bugs fixed together, real devices only when the emulators are clean (owner).

# 2026-12-01

* **Update**: [Playback UI plan](plan-playback-ui.md): the Fit/Fill button moves into the shared player for both apps, music videos included (owner).

* **Update**: [Playback UI plan](plan-playback-ui.md): with one audio track, no language on the Audio button or in its list, for every file (owner).

# 2026-11-30

* **Update**: [Progress](progress.md): phase 1 released (ks-utility v0.22.0, StreamFlix 1.5.1 and Windows 1.5.2, JaiPlayer 1.14.0); phase 2 starts 2026-12-01 with clean sessions.

* **Update**: [Versioning and signing](versioning-signing.md): update key used by the release workflow, no extra step; the user sees notification → click → installed and reopened (owner).

* **Update**: [Versioning and signing](versioning-signing.md): Mac in-app updates for every Mac app, Gatekeeper only on the first install, our own Ed25519 update signature checked by the app (owner); built in phase 2.

* **Update**: [Release cycle](release-cycle.md#mac-machines-at-release-time-owner-2026-11-30): no duplicate tests on tag and main pushes, phase 2 CI on dev only, release order ks-utility → StreamFlix → JaiPlayer after StreamFlix's Mac build, split by platform after about 20 minutes of waiting (owner).

* **Update**: [playback-ui plan](plan-playback-ui.md): U21, Songs include both audio and video songs; video songs play as video with the song controls (owner).

* **Update**: [playback-ui plan](plan-playback-ui.md): how phase 2 runs (owner): clean sessions after phase 1, ks-utility first, then StreamFlix and JaiPlayer in parallel, StreamFlix tested first, the owner's hand tests last; goal live 2026-12-01.

* **Update**: [playback-ui plan](plan-playback-ui.md): the Audio button always shown ("1 track" dimmed) moves into tonight's v0.22.0 with the slider fix; the last change today. Phase 1 deadline 21:00 (owner).

* **Update**: [playback-ui plan](plan-playback-ui.md): phase 2, the Audio button is labelled on the phone and shown dimmed as "1 track" with one track (owner).

* **Update**: [playback-ui plan](plan-playback-ui.md): U2i, phone brightness and volume slider, visible while dragging and 5 s after (owner), in tonight's v0.22.0.

* **Update**: [playback-ui plan](plan-playback-ui.md): U2h, the Sound panel keeps playing after all (owner); v0.22.0 candidate is 6663e7e.

* **Update**: [playback-ui plan](plan-playback-ui.md): U2h, "Sound panel keeps playing" withdrawn by the owner before release; v0.22.0 is the tested 04ea054 code (ks-utility reverts 6663e7e).

* **Update**: [playback-ui plan](plan-playback-ui.md): "After tonight's release: phase 2": the MKV seek fix in playback-engine and U21 (audio-only view for Songs) are built after tonight, all at once with StreamFlix's phase 2 (owner). Tonight's deadline for StreamFlix, JaiPlayer and ks-utility moved to 21:30 IST.

* **Update**: Known issue for tonight's StreamFlix and JaiPlayer releases (owner: "Release, fix next"): on Android and Google TV, MKV files whose Cues are listed only in a chained second SeekHead can't be sought (Media3 1.11.1); ks-utility fixes playback-engine after v0.22.0.

* **Update**: [playback-ui plan](plan-playback-ui.md): U2g with Picture-in-Picture: Home moves a playing video into PiP and it keeps playing; Home pauses only without PiP.

* **Update**: [playback-ui plan](plan-playback-ui.md): U2h, playback pauses while a player panel is open and plays on when it closes, in both apps, in tonight's v0.22.0 candidate (owner).

* **Update**: StreamFlix [Songs & Photos plan](https://github.com/kumasumit/ks-streamflix/blob/dev/specs/plan-songs-photos.md): Songs moves from after phase 2 into the DEV build right after tonight's release (owner: "add it in next build which i am going to test", then "Fixes only tonight" once StreamFlix estimated many hours).

* **Update**: [playback-ui plan](plan-playback-ui.md): U2g, leaving the player on Android: Home and the app switcher pause at once, volume never pauses, the notification shade pauses and resumes by itself (owner).

* **Update**: [Release cycle](release-cycle.md): no AAB for now; ks-utility's release workflow gets `build-aab` (default off), apps keep their bundle setup for a future Play listing (owner). Budgets, download counts and the withdrawn TV plan follow.

* **Update**: [Cross-repo](cross-repo.md): one-off exception to ks-utility's one-tag-a-day rule: v0.22.0 may be tagged on 2026-11-30, after v0.21.0, so StreamFlix and JaiPlayer can release by 21:00 IST (owner: "Allow it today"). The tag still needs the owner's approval of the exact commit.

* **Added**: [Download counts](download-counts.md): per release, platform and app, from GitHub's release download counters; no tracking in apps (owner's request).

* **Update**: [Samsung Tizen and LG webOS TV apps](plan-tizen-webos.md): withdrawn by the owner; new suite rule in `CLAUDE.md`: no Samsung Tizen or LG webOS versions of any app. [Release cycle](release-cycle.md#beta-for-platforms-not-tested-on-a-real-machine): Beta applies to Windows today.

* **Update**: [Samsung Tizen and LG webOS TV apps](plan-tizen-webos.md): feasibility outcome; today only JaiPlayer's Samsung beta; JaiPlayer on LG skipped and StreamFlix's TV versions wait (owner).

* **Update**: [Samsung Tizen and LG webOS TV apps](plan-tizen-webos.md): no TV emulator runs on Apple Silicon; LG tested on the webOS Simulator, Samsung on a CI emulator (2-hour try) or a matching browser engine; the Samsung `.wgt` ships with a re-sign guide (owner).

* **Update**: [Samsung Tizen and LG webOS TV apps](plan-tizen-webos.md#distribution-side-loaded-only-owner-2026-11-30): every TV app is side-loaded, no stores; Google TV APKs side-loaded and the AAB kept for a future Play listing (owner).

* **Update**: [Release cycle](release-cycle.md#beta-for-platforms-not-tested-on-a-real-machine): owner's rule, any platform build not tested on an actual machine (by hand or automated on real hardware) is released as Beta: Windows, Tizen and webOS today. `CLAUDE.md` follows, with the Tizen and webOS rule and folders.

* **Added**: [Samsung Tizen and LG webOS TV apps](plan-tizen-webos.md): approved by the owner. A suite rule for every app with a Google TV version (TV launcher excepted), Kotlin/JS TV web apps, two new platform folders, `tizen-v` and `webos-v` tags, always Beta with a basic emulator test; today side-loadable betas for JaiPlayer and StreamFlix, stores later. Jellyfin's TV clients as reference.

* **Update**: [Progress](progress.md#active-group): the owner chose to finish Streamflix fast once ks-utility's work is done: phase 1 → 2A on the shared player screen → 2B, 2C and 2D released together → 2E.

* **Update**: [Shared player screen](plan-playback-ui.md): the owner approved the mockups.

* **Update**: [Shared player screen](plan-playback-ui.md): sound modes grouped for movies and for music with descriptions, Auto and a new Vocals mode (U2c); loudness matching, hold-to-compare, tuning per output, measured tests and the owner's listening check (U2d).

* **Update**: [Shared player screen](plan-playback-ui.md): U2c, the Sound menu (Cinema, Clear dialogue, Loud and clear, Bass boost, Music, Night mode, Bass and Dialogue, equalizer) is part of the shared screen in both apps (owner).

* **Update**: [Shared player screen](plan-playback-ui.md): U2b, the screen asks Resume from the saved time or Start over, as VLC and IINA do; each app stores the position (owner).

* **Update**: [Shared player screen](plan-playback-ui.md): U2a, subtitles and speeds as the owner decided in Streamflix (0.25×, 0.5×, 1× to 4× in 0.25 steps; tracks named language first; Off; outside subtitles added by the app).

* **Added**: [Shared player screen in ks-utility](plan-playback-ui.md): approved by the owner. One `playback-ui` module, made from JaiPlayer's screen, with Skip intro, Next episode and Previous episode shared by both apps, each app's extras in its own repo, and U10 to U20 for stability and separation. [Playback engine plan](plan-playback-library.md#where-a-fix-goes): the player screen moves to ks-utility in the fix table.

# 2026-11-29

* **Update**: [Progress](progress.md#active-group): the owner approved Skip intro, Skip recap and Next episode for Streamflix's phase 2, train 2A.

* **Update**: [Progress](progress.md#active-group): the owner approved Streamflix's phase 2 plan: five release trains after phase 1.

* **Update**: [Progress](progress.md#active-group): Streamflix's Photos library is part of phase 1 (owner's decision); desktop Photos screens with phase 2, Songs after phase 2.

* **Update**: [Progress](progress.md#private-reference-files), `.gitignore`: `references.md` files are private and ignored by public repositories.

* **Update**: [Progress](progress.md#active-group): the owner approved Streamflix's Songs and Photos libraries, after phase 2's desktop clients, Photos first.

* **Update**: [Release cycle](release-cycle.md#windows-releases-as-beta), `CLAUDE.md`, [Progress](progress.md#windows-beta): owner's rule that Windows releases are beta, accepted on CI evidence, until tested on a real machine.
* **Update**: [Testing](testing.md#real-android-phones-wireless-debugging), [Fast DEV loop](dev-loop.md): test files stay on the devices until the owner says development is complete.

* **Update**: [Size, start-up and CPU budgets](performance-budgets.md), [Fast DEV loop](dev-loop.md), [Release cycle](release-cycle.md#fast-dev-builds), [Progress](progress.md#speed-and-size): the owner approved both; the DEV loop is in force, budget measuring may start now, the rest and ks-utility's modules plan after Streamflix phase 1.

* **Creation**: [Size, start-up and CPU budgets](performance-budgets.md) and [Fast DEV loop](dev-loop.md): drafts from the orchestrator session, awaiting the owner's approval; [Release cycle](release-cycle.md#fast-dev-builds) points to the loop.

* **Update**: [Working method](working-method.md#sessions-and-ownership), `CLAUDE.md`: owner's rule that all spec, plan and architecture drafting happens in the orchestrator session, replacing Claude Chat's role; repository sessions implement and commit.

* **Update**: [Release cycle](release-cycle.md#macos-apple-silicon-only), [Platform folders](platform-folders.md), [Progress](progress.md#macos-intel-builds-to-remove): macOS builds are Apple Silicon only (owner's decision); what still builds Intel, and the ks-utility handoff.

* **Update**: [Playback engine in ks-utility](plan-playback-library.md#switch-order), [Progress](progress.md): Streamflix switches to the engine before its phase 1 release, JaiPlayer in its next DEV cycle (replaces "after phase 1, before phase 2"); ks-utility's rule exceptions for the engine recorded.

* **Update**: [Release cycle](release-cycle.md#fast-dev-builds), [Progress](progress.md#dev-build-times), `CLAUDE.md`: owner's rule for fast DEV builds (5 minutes with warm caches), in force now.

* **Update**: [Playback engine in ks-utility](plan-playback-library.md), [Progress](progress.md): owner decided a ks-utility release may carry the engine while no app uses it; apps use it in production only after the retest and approval. The open point is closed.

* **Update**: [Playback engine in ks-utility](plan-playback-library.md), `CLAUDE.md`, [Cross-repository relationships](cross-repo.md#app-modules), [Progress](progress.md): owner approved one module, `playback-engine`, and ks-utility's ownership from today (JaiPlayer's copy frozen); fix boundary and hand-over rule added; the whole plan stays a draft with one open point.

* **Update**: [Playback modules in ks-utility](plan-playback-library.md), `CLAUDE.md`, [Cross-repository relationships](cross-repo.md#app-modules), [Progress](progress.md): the plan is a draft again, with the engine as ks-utility modules instead of a ks-media-utility repository; that repository's rules are withdrawn and the ks-utility handoff rewritten.

* **Update**: [ks-media-utility, the shared playback library](plan-playback-library.md): approved by the owner (gate 1); Streamflix's server FFmpeg out of v1, benchmarks move to the library, a fourth session for the migration only, a new `PlayerError` value stays MAJOR.

* **Update**: [ks-media-utility, the shared playback library](plan-playback-library.md): replaced with the reviewed draft the owner chose; still awaiting approval, three open questions unanswered.

* **Creation**: [ks-media-utility, the shared playback engine](plan-playback-library.md): draft plan, awaiting the owner's approval; no rule, repository or pin changes.

* **Update**: [Working method](working-method.md#architecture-handoffs): the private architecture repository has one folder per repository.

* **Update**: [Working method](working-method.md#architecture-handoffs), [Progress](progress.md): the private architecture docs are in the private repository `ks-suite-private` (off-device copy; the backup risk is closed).

* **Update**: [Progress](progress.md), [Cross-repository relationships](cross-repo.md): ks-jaiplayer 1.13.0 released and its playback module tagged `playback-v1.0.0`.

* **Update**: [Shared conventions](conventions.md), "Published artifacts": every published artifact names the model and effort that made and updated it.

* **Update**: [Landing page](landing-page.md), [Cross-repository relationships](cross-repo.md): the Pages workflow collects the app list every 4 hours, not hourly (owner's decision).

* **Update**: [Working method](working-method.md#architecture-handoffs), [Release cycle](release-cycle.md), [Progress](progress.md), `CLAUDE.md`: the private architecture docs moved to `ks-suite-private/`, a local repository next to `KS-Suite/` (owner's request).

* **Update**: [Working method](working-method.md#architecture-handoffs), [Progress](progress.md): the private architecture folder is a local git repo with verified snapshots outside the working folder (`architecture.mjs save`, `snapshot`, `restore`); no off-device backup is a known risk.

* **Remove**: the public `specs/architecture.md`, its PNG and the `architecture.yml` workflow (owner's decision): the suite architecture is private in `.ks-private/`; earlier commits stay in history.

* **Update**: [Release cycle](release-cycle.md), [Working method](working-method.md#architecture-handoffs): the suite architecture is private and local in `.ks-private/` (git-ignored); `scripts/architecture.mjs` reads it there, and `scripts/install-hooks.sh` adds a local check.

* **Update**: [Progress](progress.md): ks-streamflix active again in two phases (phase 1 server security, pairing, storage, transcoding now; phase 2 playback on JaiPlayer's module after its tag); handoff to ks-utility for `ks-suite-check`. [Cross-repository relationships](cross-repo.md), "App modules": an app may depend on another app's published module (today JaiPlayer's playback module), by version tag only.

* **Update**: Suite architecture, [Release cycle](release-cycle.md), [Rule architecture](rule-architecture.md), [Progress](progress.md): ks-utility v0.20.0 is tagged; JaiPlayer's release caller is back at `@main` (found by the first `drift` run).

* **Update**: Suite architecture is the living architecture reference: all eight apps, status labels, focused Mermaid diagrams, current and target Streamflix, decision history D1–D11, recorded state; the PNG is rendered from Mermaid (`scripts/architecture.mjs`, CI `architecture.yml`). [Release cycle](release-cycle.md) and [Working method](working-method.md#architecture-handoffs): architecture handoffs and the final architecture status update.

* **Add**: Suite architecture, with `architecture.png` rendered from `architecture.svg`.

* **Update**: the suite's development, testing and release standard in [Release cycle](release-cycle.md), [Working method](working-method.md#autonomous-execution) and [Cross-repository relationships](cross-repo.md); [Progress](progress.md): JaiPlayer first, Streamflix paused, with a conflict to resolve.

* **Update**: [Release cycle](release-cycle.md), "Draft, verify, publish": the final DEV acceptance also covers publishing the verified draft.

* **Update**: [Release cycle](release-cycle.md): one development and approval cycle per approved specification; the owner normally receives only the final DEV candidate.

* **Update**: [Release cycle](release-cycle.md): the owner's two-gate development flow, automated PROD verification, and no Merge button on release pull requests.

* **Update**: [Release cycle](release-cycle.md), "Draft, verify, publish", and [Rule architecture](rule-architecture.md): a production release is a verified draft, published without a rebuild after the owner's approval.

# 2026-11-28

* **Update**: [Progress](progress.md), ks-jaiplayer: the owner's note on HDR handling for its next session.

* **Update**: [Progress](progress.md), "Open handoffs": ks-download-manager's YouTube download button (waits until the app is active).

* **Update**: [Architecture standards](architecture-standards.md), "Performance": optimizations are correct first, measured in comparable builds, and compared on the whole system.

* **Update**: [Progress](progress.md) and [Working method](working-method.md): execution order in the active group (ks-utility for JaiPlayer's needs, then ks-jaiplayer, then ks-streamflix once authorized); open decision on StreamFlix integrating JaiPlayer's playback module.

* **Update**: [Testing](testing.md), ks-streamflix: `checkInstallerSize` is now `installerSizeReport`, which fails no build; no automated size or speed budgets (owner's decision).

* **Update**: [Landing page](landing-page.md) "Download counts": `scripts/count-downloads.mjs` counts release downloads per app and platform.

* **Update**: [Working method](working-method.md), "Checkpoints": sessions commit and push to `dev` after each finished, passing step; unfinished work is recorded in `progress.md`.

* **Update**: [Progress](progress.md): the four Claude Code sessions, one per repository of the active group and ks-suite.

* **Update**: [Working method](working-method.md): one development group at a time (ks-utility, ks-jaiplayer, ks-streamflix) with a completion gate; sessions and ownership; handoffs; findings to rules; significant features; economy additions. [Progress](progress.md): active group, open handoffs, open decisions. [Rule architecture](rule-architecture.md), [index](index.md) and `CLAUDE.md` point to it. [Cross-repository relationships](cross-repo.md): ks-utility is pinned to a version tag.

* **Update**: [Testing](testing.md): rule for real Android phones over wireless debugging: longest screen timeout while testing, back to 5 minutes after, clean up, one session at a time.

* **Update**: [Cross-repository relationships](cross-repo.md), [Release cycle](release-cycle.md) and `CLAUDE.md`: every app follows the DEV process for ks-utility (try a ks-utility `dev` commit in a DEV build, release only on the newest tag).

* **Update**: [Progress](progress.md): ks-jaiplayer's newer, smaller DEV builds for release pull request #6.

# 2026-11-27

* **Update**: [Progress](progress.md): ks-jaiplayer release pull request #6 open, waiting for the owner.
* **Update**: [Working method](working-method.md) and `CLAUDE.md`: knowledge management stays minimal (Markdown first); graphify only where checked to save tokens.
* **Update**: [Progress](progress.md): ks-jaiplayer audit, plan and DEV variant done; waiting for the DEV signing secrets.
* **Update**: [Working method](working-method.md): ks-utility's automatic moves stay on for paused apps (`dev` only, never a release).
* **Update**: [Progress](progress.md): ks-utility v0.19.0 released.
* **Update**: [Progress](progress.md): what each app adopts from ks-utility's next tag.
* **New**: [Architecture, security and storage standards](architecture-standards.md) (zero cost, classes A/B/C with every app classified, storage, encryption, authentication, backups, `.ksbackup`, import/export, migrations, performance baselines, tests), [Working method](working-method.md) (one app at a time, token-efficient sessions, checkpoints) and [Progress](progress.md) (active app: `ks-jaiplayer`).
* **Update**: [Release cycle](release-cycle.md) and `CLAUDE.md`: stale approval, DEV build report, the release pull request stays open and is never merged by a session, explicit backup-file crossing between PROD and DEV.
* **Update**: [Release cycle](release-cycle.md) and `CLAUDE.md`: PROD stays clean (no shared storage, no import from DEV); each OS user has their own data; the stable DEV keystore is the owner's choice.
* **Update**: [Release cycle](release-cycle.md) and `CLAUDE.md`: DEV and PROD side by side (separate IDs, names, icons, data, DEV signing key; DEV builds as workflow artifacts, never releases); the release pull request; GitHub enforcement applied (production environment with the owner as reviewer, rulesets on `main` and release tags).
* **Update**: [Release cycle](release-cycle.md), `CLAUDE.md`, [Cross-repository relationships](cross-repo.md), [Rule architecture](rule-architecture.md): owner's rule replacing "build, test, release, no waiting": DEV from the latest production release, DEV builds (rehearsals), automated and manual testing, the owner's explicit approval per app and platform before a production release; first-release and initial-rollout exceptions; ks-utility versions never trigger a release; Android signing mandatory, macOS and Windows may be unsigned; `SHA256SUMS` and the ks-utility version in every release; the proposed GitHub enforcement.
* **Update**: [Landing page](landing-page.md) "Repository page": every app repository has a description, this page as its Website, and topics.
* **Update**: [Landing page](landing-page.md) "Repository page": the repository's description and 20 topics.
* **Update**: [Landing page](landing-page.md) "Search engines": the app list is written into the page as plain HTML with structured data and a sitemap at every deploy, for crawlers that do not run JavaScript; canonical and social tags. README's app table lists all eight apps.
* **Update**: [Cross-repository relationships](cross-repo.md) and `CLAUDE.md`: ks-utility tags at most once a day (urgent security fixes excepted); the newest-tag check stays strict (owner's decision).
* **Update**: [Cross-repository relationships](cross-repo.md): ks-utility v0.18.0 requires `@main` (a rehearsal may use `@dev`); the bump runs only once its caller is on `main`.
* **Update**: [Cross-repository relationships](cross-repo.md), [Release cycle](release-cycle.md), [Rule architecture](rule-architecture.md) and `CLAUDE.md`: apps call ks-utility's shared workflows at `@main` (always its newest release); no `KS_WORKFLOWS_TOKEN`; only the code pin moves (owner's decision). `KS_APPS_DISPATCH_TOKEN` is set.
* **Update**: [Cross-repository relationships](cross-repo.md), [Rule architecture](rule-architecture.md): from ks-utility v0.16.0 the shared-workflow refs move with the pin; the optional `KS_WORKFLOWS_TOKEN` lets the bump rewrite them.
* **Update**: [Rule architecture](rule-architecture.md): per-platform optimization and icons beyond the known default files stay process rules.
* **Update**: `CLAUDE.md`, [Rule architecture](rule-architecture.md), [Cross-repository relationships](cross-repo.md), [Shared conventions](conventions.md): the rules `ks-suite-check` enforces from ks-utility v0.15.0 (platform folders, tag versions, no tracking SDKs, default icons, language files, ks-utility's updater, the newest pin) now point to it; every app uses ks-utility's updater.
* **New**: [Rule architecture](rule-architecture.md): rules code can carry live in ks-utility (with `ks-suite-check`), process rules in KS-Suite, one home per rule (owner's decision).
* **Update**: [Cross-repository relationships](cross-repo.md), [Release cycle](release-cycle.md) and `CLAUDE.md`: apps move to a new ks-utility tag the same day it is released, through ks-utility's bump workflow; the release workflow refuses a pin that is not the newest tag (replaces "before each release").
* **Update**: [Shared conventions](conventions.md) "App icons": legacy Android icons only below `minSdk` 26; check the built APK.
* **Update**: [Shared conventions](conventions.md) and `CLAUDE.md`: owner's rule: no default framework icon in any build on any platform; each platform's icon places listed. The language row names `ks-forge` as the second Tauri app.
* **Update**: [Per-platform optimization rollout](plan-per-platform.md): `ks-tv-launcher` on ks-utility v0.14.0 and step 5, released as `google-tv-v0.11.1`.
* **Update**: [Per-platform optimization rollout](plan-per-platform.md): every app's status refreshed (built steps, latest releases, ks-utility versions).

# 2026-11-26

* **Update**: every link and the landing page: the repository is now `kumasumit/ks-suite` (lower case, like the app repositories), and the landing page is `https://kumasumit.github.io/ks-suite/`.
* **Update**: [Release cycle](release-cycle.md), [Cross-repository relationships](cross-repo.md) and `CLAUDE.md`: owner's rule: every app moves to the newest ks-utility tag before each release.
* **Update**: [Landing page](landing-page.md): releases are ordered by version, not GitHub's list order, and a card names only the versions of the downloads it shows.
* **Update**: [Release cycle](release-cycle.md) and `CLAUDE.md`: owner's rule for every repository: build, test, release without waiting; no approval before a tag; hand checks never block a release.
* **Update**: [Per-platform optimization rollout](plan-per-platform.md): every app's status refreshed from its own plan and releases.
* **Update**: [Versioning and signing](versioning-signing.md) and `CLAUDE.md`: a Chrome extension tags `chrome-vX.Y.Z` (ks-utility `v0.11.0`).
* **Update**: every spec and the landing page: `ks-beam` and `ks-forge` moved to the GitHub account `kumasumit` too; no suite link names `kumarsumit17` any more.
* **Update**: [Testing](testing.md): the `ks-streamflix` row has the separate TV app's install command, the headless server and the .dmg build.
* **Update**: [Platform folders](platform-folders.md), [Testing](testing.md): `ks-streamflix` ships a separate Google TV app from v1.1.0.
* **Update**: every spec, `README.md`, the landing page and its collector: the repositories moved from the GitHub account `kumarsumit17` to `kumasumit` (the landing page is now `https://kumasumit.github.io/KS-Suite/`); `ks-beam` and `ks-forge` keep their old links until they move.

# 2026-11-25

* **Update**: [Per-platform optimization rollout](plan-per-platform.md): `ks-beam` releases with platform tags.
* **Update**: [Per-platform optimization rollout](plan-per-platform.md): `ks-vault` tags `android-vX.Y.Z`.
* **Update**: [Per-platform optimization rollout](plan-per-platform.md): `ks-streamflix` bridge release is v1.2.0, after the plain v1.1.0.
* **Update**: [Landing page](landing-page.md): each platform's download comes from the newest release that has its file (platform tags), and the card links to all releases.
* **Update**: [Versioning and signing](versioning-signing.md), [Release cycle](release-cycle.md), [Per-platform optimization rollout](plan-per-platform.md) and `CLAUDE.md`: owner's rule, replacing the one-version rule: platform tags (`android-`, `google-tv-`, `mac-`, `windows-vX.Y.Z`) for every app, one-platform apps included; a plain tag still releases every platform; a bridge release first for apps that check for updates.
* **Update**: workspace `CLAUDE.md`: eight apps; `ks-forge` is the second desktop-only Rust/Tauri app, so the Kotlin, Gradle and package-root rules do not apply to it, and it takes `ks-utility` as git dependencies like `ks-download-manager`.
* **Update**: [Per-platform optimization rollout](plan-per-platform.md): `ks-forge` plan approved, one version, building.
* **Update**: [Per-platform optimization rollout](plan-per-platform.md): `ks-beam` steps 2 and 3 on dev; `ks-jaiplayer` back to one version.
* **Update**: [Testing](testing.md): `scripts/emulators.sh` checks the AVD on a port before `serial`, `start` or `stop`, and refuses when another AVD holds it.
* **Update**: [Versioning and signing](versioning-signing.md), [Release cycle](release-cycle.md), [Per-platform optimization rollout](plan-per-platform.md) and `CLAUDE.md`: owner's rule for every app: one `vX.Y.Z` tag releases all platform builds with one version; platform tags and bridge releases are not used for now; the per-platform plans cover only the optimizations.
* **Update**: [Per-platform optimization rollout](plan-per-platform.md): `ks-forge` plan drafted, waiting for approval.
* **Update**: [Per-platform optimization rollout](plan-per-platform.md): `ks-expense-manager` done (v0.1.0); `ks-vault` step 1 on dev; `ks-streamflix` plan waiting for approval.
* **New**: [Per-platform optimization rollout](plan-per-platform.md): the order the apps follow, how each audits and plans, the gaps to check, and each app's status (handed over from the per-platform session).
* **Update**: [Versioning and signing](versioning-signing.md): before its first platform tag, an app that updates itself ships one plain bridge release that reads the release list.
* **Update**: [Testing](testing.md): the `ks-vault` row has its Gradle build (`:mobile:android`), the no-network check and `FLAG_SECURE` screen reading; always set `ANDROID_SERIAL`; `ks-forge` rows for macOS and Windows (CI).
* **Update**: [Platform folders](platform-folders.md), [index](index.md): `ks-forge` (desktop terminal, macOS and Windows) added; the landing page lists KS Forge.
* **Update**: [Versioning and signing](versioning-signing.md), [Release cycle](release-cycle.md): platform tags (`android-`, `google-tv-`, `mac-`, `windows-vX.Y.Z`) give each platform its own version (ks-utility v0.10.0); ks-jaiplayer first.
* **Update**: [Platform folders](platform-folders.md): every app optimizes each platform build for its own OS, with as few dependencies as possible, and keeps a per-platform plan in its `specs/` (owner's rule).
* **Update**: [Platform folders](platform-folders.md): `ks-beam` ships a separate Google TV app from v1.1.0 (the phone app sends, the TV app receives).

# 2026-11-24

* **Update**: [Platform folders](platform-folders.md): the one-APK bridge release before a TV split is only for apps that update themselves; `ks-beam` has no in-app updater and skips it.
* **Update**: [Release cycle](release-cycle.md): step 1 now includes trying the release build on the emulators before every release (phone, the Google TV sizes for TV apps, the Mac, Windows through CI); the owner's hand checks on real devices stay step 5. [Testing on every platform](testing.md): the `ks-streamflix` row (phone and TV emulators, the server on macOS and Windows, `./gradlew check`).
* **Update**: [Release cycle](release-cycle.md): paid signing (Apple Developer ID and notarisation, Windows Authenticode) and hand checks never block a release; they are kept as to-dos, and free signing (Android keystore, provenance attestation) is always done.
* **Update**: [Platform folders](platform-folders.md) (new section "Phone and Google TV builds"), [Versioning and signing](versioning-signing.md) and [Testing on every platform](testing.md): an app with a `tv/google-tv` application module ships a separate TV APK and AAB (`…-google-tv`, TV `versionCode` + 1,000,000,000 for Google Play); phone-only apps ship no TV build, TV-only apps no phone build. `ks-jaiplayer` first (v1.2.0), then `ks-streamflix` and `ks-beam`.
* **Update**: [Landing page](landing-page.md): a download button appears only for an APK the release has: `…-google-tv.apk` is the Google TV build, any other APK the phone build (the TV build in a TV-only app); a phone APK no longer doubles as a Google TV button, and the platform list hides Android or Google TV when its APK is missing.
* **Update**: [Platform folders](platform-folders.md): `ks-streamflix` targets `desktop/mac` and `desktop/windows` (the media server with its window), `mobile/android` and `tv/google-tv` (one APK), with a `shared/` folder; only `mobile/ios` stays empty (released as v1.0.0).
* **Update**: [Landing page](landing-page.md) and [Cross-repository relationships](cross-repo.md): the page updates itself. Each app repository keeps its card in `ks-suite.json`; an hourly Pages run (`.github/scripts/collect-apps.mjs`) finds new apps and sets each status from its releases, and the page shows a first release straight away. Android and Google TV get separate download buttons on every card.
* **Update**: [Cross-repository relationships](cross-repo.md): `ks-streamflix` → `ks-jaiplayer`: JaiPlayer's `ACTION_VIEW` accepts `http`/`https` stream links (signed, no header, plain http allowed) from v1.0.4, with `EXTRA_TITLE` as the name.

# 2026-11-23

* **Update**: [Versioning and signing](versioning-signing.md): new section "A new repository: signing first": every new app repository gets its four signing secrets from the suite keystore (alias `ks-release`) set and checked before any code, CI or release work, with a password line that saves only what `keytool` accepts; never change secrets during a run.
* **Update**: [Platform folders](platform-folders.md) and [Testing on every platform](testing.md): `ks-beam` targets Google TV too (its one APK is a receiver on TVs), tested by casting from the Mac to the TV emulator; its Windows build is tested on CI.
* **Update**: new app `ks-beam` (casting to TVs and projectors over DLNA from Android, Windows and macOS; Google TV receiver planned): [Platform folders](platform-folders.md) targets, [Testing on every platform](testing.md) matrix, the Apps list in the index, `.gitignore` and `CLAUDE.md`.
* **Update**: [Testing on every platform](testing.md): TV screen sizes: one Google TV emulator per size (32, 43, 50, 55, 65, 75, 85 and 100 inch) from `scripts/emulators.sh create-sizes`; every Google TV app change is tested on all of them.
* **Update**: [Release cycle](release-cycle.md): new Branches section: every repository has only `dev` and `main`; all work is committed on `dev`, `main` only fast-forwards to `dev`, new work starts from `dev` brought up to date with `main`, and any other branch is deleted once its work is on `dev`.
* **Creation**: [Testing on every platform](testing.md) added: app × platform matrix; shared phone and Android TV emulators (`ks-phone-36`, `ks-tv-36`, API 36) through `scripts/emulators.sh`; Windows tested on CI (`windows-2025`) with the unsigned installer kept as an artifact, plus an optional Windows 11 ARM VM; the Chrome extension loaded unpacked by hand.
* **Update**: [Landing page](landing-page.md): ks-download-manager marked released (v0.1.2), with macOS and the Chrome extension released and Windows in beta; new optional `platformStatus` field in `apps.json`.

# 2026-11-22

* **Update**: [Landing page](landing-page.md): released as `v1.0.0` (GitHub release "Landing page v1.0.0" on `504ab8f`); the repository's Website field now points to the page.
* **Update**: [Landing page](landing-page.md): "Show apps" is a pill-shaped on/off switch with a round knob instead of a Show/Hide button.
* **Update**: [Landing page](landing-page.md): bright palette instead of zinc: violet-to-pink gradient buttons and title, a colour per app for the icon box, coloured group headings and badges, soft glows behind the intro, deep-indigo dark mode. All text pairs pass WCAG AA.
* **Added**: [Release cycle](release-cycle.md): one cycle for every app (dev with CI and a rehearsal green, fast-forward main, push the tag, the workflow publishes a full release marked latest; hand checks after the release go into the next version).
* **Update**: [Versioning and signing](versioning-signing.md): links to the release cycle; ks-download-manager's release workflow exists.
* **Update**: [Landing page](landing-page.md): the apps button is a Show apps / Hide apps toggle.
* **Update**: [Landing page](landing-page.md): `app.js` requests its data files with the deploy's version too, so a page cached from an earlier deploy never reads newer data.
* **Update**: [Landing page](landing-page.md): closer to the owner's shadcn-style design: "KS-Suite" title with a release-hub label, "Applications" heading, monochrome Lucide icons in bordered boxes (`icon` is now a Lucide name; the app SVGs are removed), one platform pill per card, and a footer row with the tech line and release on the left and download / "Latest release" (`/releases/latest`) buttons on the right. New optional `restricted` field.
* **Update**: [Landing page](landing-page.md): back to the plain zinc cards (owner's choice); the `accent`, `featured` and `highlights` fields are removed. Groups and the `#apps` view stay.
* **Update**: [Landing page](landing-page.md): CSS and JavaScript links carry `?v=__VERSION__`, stamped with the commit id by the Pages workflow, after a cached old `app.js` left the apps empty for a visitor.
* **Update**: [Landing page](landing-page.md): the Pages workflow is split into `build` and `deploy` jobs, after single-job deploys failed to find the just-uploaded artifact.
* **Update**: [Landing page](landing-page.md): apps grouped into sections (`groups` in `apps.json`); cards take an optional `accent` colour, `featured` flag and `highlights`; the apps and install notes show only at `#apps`, opened by a new "See the apps" button.
* **Update**: [Landing page](landing-page.md): flat monochrome zinc look; intro with a small circular profile picture beside the title, a lead line and a repository button; cards show the repository id and an optional `stack` line from `apps.json`; new Quick install notes section; footer credits GitHub Actions and Lucide.
* **Update**: [Landing page](landing-page.md): the hero is centred, with the owner's GitHub profile picture as a circular image above the title (served from `site/icons/avatar.jpg`, not from GitHub).
* **Update**: [Landing page](landing-page.md): the language choice is a dropdown (Same as system, English, हिंदी) instead of a button group.
* **Update**: [Landing page](landing-page.md): new look (hero with glows, feature tiles, lifting cards, sticky header) and a System/Light/Dark theme switch that is remembered; colours now use `light-dark()`.
* **Update**: [Landing page](landing-page.md) built in `site/` with the Pages workflow; now a Specification. The language switch has a System option (the language rule), and the Windows file rule skips bundled tools such as `ffmpeg.exe`. README points to the page.
* **Creation**: [Landing page](landing-page.md) plan added (draft, waiting for owner approval).

# 2026-11-21

* **Update**: workspace `CLAUDE.md`: every app supports English and Hindi through `ks-utility` (format, shared catalogue, language rule, Hindi style guide, language-file check; ks-utility `v0.2.0`).
* **Update**: [Platform folders](platform-folders.md): code used by two or more platforms of one app goes in `shared/` (fixed name); the three layers (platform folder, `shared/`, `ks-utility`) are spelled out.
* **Creation**: [Platform folders](platform-folders.md) added: every app repository has `tv/google-tv`, `desktop/mac`, `desktop/windows`, `mobile/android` and `mobile/ios`; `ks-utility` keeps its own layout. Listed in [Shared conventions](conventions.md).
* **Update**: [Cross-repository relationships](cross-repo.md): apps pin `ks-utility` by version tag instead of a raw commit; versioning rules in ks-utility's `specs/usage.md` and the workspace `CLAUDE.md`.
* **Update**: [Index](index.md), [Cross-repository relationships](cross-repo.md) and [Versioning and signing](versioning-signing.md): links into the app repositories and `ks-utility` now use full GitHub URLs (`dev` for `ks-tv-launcher` and `ks-download-manager`, `main` for the others) instead of workspace-relative paths.
* **Update**: [Cross-repository relationships](cross-repo.md): the `ks-utility` → Kotlin apps row now says the Gradle wiring comes with each app's Gradle build, and that `ks-tv-launcher` has not committed the submodule yet.
* **Update**: [Cross-repository relationships](cross-repo.md) and [Shared conventions](conventions.md): apps take `ks-utility` as a pinned dependency (git submodule and Gradle for the Kotlin apps, npm and Cargo git dependencies for `ks-download-manager`) instead of copying files; graphify setup added to the conventions.
* **Update**: [Cross-repository relationships](cross-repo.md) and [Shared conventions](conventions.md) now allow shared code in one place: generic utilities in the new `ks-utility` repository, copied into apps.
* **Update**: [Versioning and signing](versioning-signing.md) now says the shared release workflow is in the Kotlin app repositories; `ks-download-manager` adds its own in Stage 9.
* **Initialization**: `specs/` created as an Open Knowledge Format (OKF) v0.2 bundle with this log and `index.md`.
* **Creation**: [Cross-repository relationships](cross-repo.md), [Shared conventions](conventions.md) and [Versioning and signing](versioning-signing.md) moved here from `README.md`, which keeps a short summary and a link.
* **Creation**: [Dependencies](dependencies.md) added: third-party dependencies are kept to the minimum.
