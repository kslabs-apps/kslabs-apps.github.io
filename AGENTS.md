# KS-Suite — Universal Workspace Rules (`AGENTS.md`)

This file is the **single tool-agnostic source of truth** for every AI model, harness, and human developer working in `KS-Suite` (Neon High, Claude Code, Codex, DeepSeek Harness `dsh`, Cline, or KS Code). Read this file, then the `<repo>/CLAUDE.md` of the specific repository you are editing.

## 1. Repository Topology & Registry
- **Fresh Device / New AI Cold-Start (3 Steps — Zero Machine State):**
  1. Clone the workspace layout into any `KS Project/` folder:
     ```bash
     mkdir -p "KS Project" && cd "KS Project"
     git clone https://github.com/kslabs-apps/kslabs-apps.github.io.git KS-Suite
     git clone https://github.com/kumasumit/ks-suite-private.git ks-suite-private
     cd KS-Suite && ./scripts/bootstrap.sh --configure-host
     ```
  2. Read in order (takes <1 min, zero chat history needed): `AGENTS.md` -> `specs/handoff.md` + top of `specs/progress.md` -> `../ks-suite-private/architecture.md`, `../ks-suite-private/registry.md`, and `../ks-suite-private/decisions.md`.
  3. Run `node scripts/suite-status.mjs --devices` and `node scripts/architecture.mjs check` before modifying anything.
- **Commit email rule (strict):** Every commit across `KS-Suite`, sibling `ks-suite-private`, `ks-utility`, and all child app repositories MUST use `Kumar Sumit <coding.kumarsumit@gmail.com>` — no commits with any other email are allowed, and no AI attribution / `Co-Authored-By:` lines are permitted. `./scripts/bootstrap.sh` (`sh scripts/install-hooks.sh --all`) sets repo-local `--local` git identity and installs `pre-commit`/`commit-msg` hooks without modifying `--global` git config (safe on secondary/work laptops).
- **Standalone Antigravity on any laptop:** Antigravity automatically discovers `AGENTS.md`, `.agents/rules/`, `.agents/skills.json`, and `.agents/hooks.json` directly from the cloned workspace — no dependency on any other laptop being online. Sign into the same Google account, clone, run `./scripts/bootstrap.sh`, and open `KS-Suite` in Antigravity. Never copy production signing keys/keystores onto secondary or shared machines.
- Root hub: `KS-Suite/` (`kslabs-apps/kslabs-apps.github.io`, which is also the KS Labs site served at https://kslabs-apps.github.io/ from `site/`). Private architecture & decisions: sibling `../ks-suite-private/` (`kumasumit/ks-suite-private`).
- All child repositories (`ks-utility` + app repos) live **inside** `KS-Suite/<repo>/` (each is its own independent git repo listed in `.gitignore`).
- **Single app registry:** [suite-registry.json](suite-registry.json) is the canonical source for every app's KS Labs display `name`, its GitHub `repo` (`owner/name`; read it through `scripts/registry.mjs`, never write a GitHub name by hand), `kind` (`kotlin` | `tauri` | `rust-native`), `state` (`active` | `paused` | `planned`), `class` (`A` | `B` | `C`), `platforms`, `issuePrefix`, and `group`. Never hardcode app lists elsewhere; use `node scripts/new-app.mjs` to scaffold new apps (such as `ks-code` and `ks-ludo`).
- **Writer locks (`D43`):** Check `node scripts/suite-status.mjs --devices` and read `specs/handoff.md` + `specs/progress.md` first. One writer per repository (provider + session); never edit a repo locked by another session or a `paused` app (`D40`) without explicit owner approval. Never leave dirty/unpushed state without updating `specs/handoff.md`.
- **OKF v0.2 specs:** Suite-wide specs live in `specs/` (`specs/index.md`, `specs/log.md`); app specs live in `<repo>/specs/`. Private approved artifacts/mockups/screenshots go only in `../ks-suite-private/` via `node scripts/architecture.mjs save "<msg>" [-- <paths>]`. Never write private device details into public repos.

## 2. Target-Aware Worker Routing (`agents/` & `skills/`)
Orchestrators spawn **only** workers matching the target repo's `platforms` in `suite-registry.json` (and narrow to 1 platform worker when the task touches only 1 platform, unless `ks-utility` changed):
- `android` -> `agents/android-phone.md` + `skills/android-phone-dev/SKILL.md`
- `google-tv` -> `agents/google-tv.md` + `skills/google-tv-dev/SKILL.md`
- `macos` -> `agents/macos-desktop.md` + `skills/macos-desktop-dev/SKILL.md`
- `windows` -> `agents/windows-desktop.md` + `skills/windows-desktop-dev/SKILL.md`
- `chrome` -> `agents/chrome-ext.md` + `skills/chrome-ext-dev/SKILL.md`

Worker constraints:
1. No recursive subagent spawning.
2. **XML / ARIA-first verification:** Verify UI via `uiautomator dump /data/local/tmp/ui.xml` (Android/TV) or app self-tests / accessibility snapshots (Desktop). Capture PNG screenshots **only on failure** or for explicit pre-release pixel gates (HDR/playback/theme/icons).
3. Return terse structured status reports (files changed, test pass/fail counts, exit code, log path; no prose).
4. **Minimalism ladder (reuse first):** Before writing new code, check in order: existing `ks-utility` / repo helper -> Kotlin/Rust stdlib -> already-installed dependency -> smallest clean diff. Never add a new Gradle/Cargo/npm dependency without Architect approval, and never shortcut error handling, input validation, security, or accessibility.
5. **Friction-to-harness & staleness hygiene (orchestrator):** If 2+ workers hit the same build, lint, or API snag, fix the shared helper/`AGENTS.md` rule once instead of paying repeat retry tokens across apps; mark outdated handoff notes `SUPERSEDED (YYYY-MM-DD, <sha>)` so fresh workers never act on stale context.
6. **Design (D54):** read [DESIGN.md](DESIGN.md) before any UI work (offline tokens, English + Hindi, one toolkit per platform); `skills/frontend-design`, `skills/ui-ux-pro-max` and `skills/unslop` (pre-release pass only) are linked into `.claude/skills/`.

## 3. 16 GB M5 Air Memory, Build Serialization & Zero-Disruption Rules
Hardware: Apple M5 MacBook Air (16 GB unified RAM, 512 GB SSD), a separate Windows 11 test laptop, a test phone and a test Google TV. Their addresses, host names and accounts are not in this repository: scripts read them from the environment (`KS_WIN_HOST`, `KS_WIN_ACCOUNT`, `KS_TV_ADDR`) and name the missing one when it is absent; the values are in `../ks-suite-private/devices.md`.
- **Sequential build lock:** Parallel code edits are allowed; **every** `./gradlew`, `cargo`, or `npm run tauri` command MUST run through `./scripts/quiet-build.sh <cmd...>` (which acquires `/tmp/ks-build.lock` via `scripts/ks-lock.sh --build` and trims passing build output).
- **Automatic RAM reclaim:** When switching from Gradle/Kotlin to `cargo` or `npm run tauri`, `quiet-build.sh` automatically stops any running `GradleDaemon` (`./gradlew --stop` / `gradle --stop`) to reclaim 3–5 GB RAM.
- **Single emulator rule:** Never run Phone and Google TV AVDs simultaneously. Standard local AVDs are 3 canonical images only: `ks-phone-36`, `ks-tv-36` (1080p), `ks-tv-55in` (4K). `scripts/emulators.sh start <target> --headless` stops any other active KS AVD first (unless `--allow-multi`).
- **Zero disruption to user devices:**
  - Never use `settings put global overlay_display_devices` on the physical test phone (creates a floating window over the user's screen and `uiautomator` cannot dump secondary displays). Tier 2 Android/TV tests run on headless AVDs (`scripts/test-android-bg.sh`).
  - Never launch desktop windows foreground and hide them with `osascript` (steals focus). Tier 2 macOS tests use app-native `--headless` / `scripts/selftest.mjs` / `open -g -j -n -a` (`scripts/test-macos-bg.sh`).
  - Tier 3 physical device runs (`Pixel`, the test TV, the Windows test laptop) MUST hold per-device locks via `scripts/ks-lock.sh --device <pixel|tv|win-test|mac-gui>`, assert `*.dev` package IDs, keep test files strictly inside `aiDevTest/`, and install Mac DEV apps only to `~/Applications/aiDevTest/` via `scripts/install-dev-mac.sh`.
- **Test projector (owner, 2026-12-24):** it does not allow any outside app or file to be installed, so never plan, build or test an app of ours for it. Kiran Beam plays videos, music and photos on its built-in DLNA receiver with nothing installed there: proven from the Mac and the Pixel on 2026-12-23, not yet tried from Windows. A live phone or laptop screen goes through the projector's own casting app. Device tests of Kiran Beam use the Google TV only; after its first release the owner tries videos from Mac, Windows and phone on the projector.
- **Host compiler limits (local Mac):** `~/.gradle/gradle.properties` caps `org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=768m -XX:+UseParallelGC`, `kotlin.daemon.jvmargs=-Xmx2g`, caching, configuration-cache, and `ksp.incremental=true`. `~/.cargo/config.toml` sets `rustc-wrapper = "sccache"` and `jobs = 4`. Release Rust profiles use `opt-level = 3`, `lto = "thin"`, `codegen-units = 4`, `strip = "symbols"`, `panic = "abort"`. Use `-Pandroid.injected.build.abi=arm64-v8a` for local Android release smoke-tests.

## 4. Testing Pyramid & Quality Floor
Fast builds/tests **never** skip tests, weaken R8/ProGuard or Clippy, or bypass `ks-suite-check`:
- **Tier 1 (Host JVM / Native first):** `./scripts/quiet-build.sh ./gradlew testDebugUnitTest` (incl. `runComposeUiTest`) or `./scripts/quiet-build.sh cargo test --workspace` + `cargo clippy --all-targets -- -D warnings`.
- **Tier 2 (Background AVD / Headless):** `scripts/test-android-bg.sh`, headless `scripts/emulators.sh start tv --headless`, `scripts/test-macos-bg.sh`, and `windows-2025` CI / `node scripts/win-test.mjs`.
- **Tier 3 (Physical Hardware Gate):** Only for release candidates or media/codec/mDNS/OS-TCC changes.
- **Android CLI (`android`, Claude Code + Antigravity compatible):** When `command -v android` exists (`/opt/homebrew/bin/android`), prefer `quiet-build.sh android preview render --component-tree` (with `--no-image` for JSON bounds/a11y checks) on Compose `@Preview` screens before booting an emulator; prefer `android layout --device <serial> --pretty` (fallback `uiautomator dump`), `android screen capture --annotate` on custom Canvas/failures, `android docs search/fetch` for current Android/Compose APIs, and `android install` for incremental deploys. Never use `android create` (use `scripts/new-app.mjs`). Antigravity sidecar panes (`Compose Preview`, `Device Hub`) are optional viewers; all CLI subcommands work identically in Claude Code.
- **Lock order & timeout (no deadlock):** NEVER wrap `scripts/quiet-build.sh` inside `scripts/ks-lock.sh --device emulator`; build APKs first under `quiet-build.sh`, then acquire the emulator lock only for device steps with a hard `240s` instrumentation timeout.
- **Root scripts rule (`AST-014`):** All edits under `scripts/` or `.github/scripts/` require `node --test scripts/*.test.mjs` green.

## 5. Suite App Rules & `ks-utility` Conformance (`specs/rule-architecture.md`)
Machine-checkable rules live in `ks-utility` and are enforced by `ks-utility/typescript/tools/suite-check.mjs`:
- 5 platform folders in every app (`tv/google-tv/`, `desktop/mac/`, `desktop/windows/`, `mobile/android/`, `mobile/ios/`) + `shared/`.
- Versions come strictly from git tags (`-PversionName` / `-PversionCode` on Kotlin; `0.0.0` placeholder in Tauri/Rust manifests).
- **Zero telemetry, analytics, or ad SDKs;** **zero default framework icons;** **Apple Silicon (`arm64`) only** for macOS; **Google TV only** for TV.
- **English + Hindi parity (`en.json`, `hi.json`)** checked via `lang.mjs`, drop-downs for settings choices, responsive UI across sizes/scales, EN + HI `README.md` / `README.hi.md` on `main`.
- **Shared utilities only in `ks-utility`** (`includeBuild("ks-utility/kotlin")` submodule or pinned Cargo/npm git tag) — never edit `ks-utility` inside an app submodule and never depend on another app.
- **Every bug becomes a test that stays (`D80`, owner, 2026-12-24; every agent and every app).** A bug found in real use or in testing: (1) write it in the app's `specs/issues.md` with an ID; (2) add a test that shows it, then fix it; (3) name the test in the issue. An automatic test where the code alone can show the bug. **What only a real device shows (picture, sound, remote control, a locked phone) becomes a device check:** an entry in the app's `scripts/device-round/` or `scripts/device-checks.sh`, or, where no script can judge it, in `specs/device-checks.md`, with ID, device, steps, what must be seen, and seconds. After the fix it is run on that real device, and again in the device round of every later release that touches this part. A bug is closed only when its test has passed. **"Test suite" always means both:** automatic tests without a device and checks on real devices. **Time: the full suite of an app, both together, ends within 30 minutes.** If it takes longer, make the tests smaller, not fewer: find the shortest way that still shows the bug (jump in a film, a short file, a prepared state, parts side by side). Only the device checks of the changed parts are run for a release; write down what was not run. Never on the test projector.
- **Every repo keeps `specs/issues.md`** (`// issue: <ID>` regression test markers) and uses `ks-utility`'s signed updater (or `ks-suite-check.json` `{"no-updater": "<reason>"}`).
- **Never commit/print signing secrets:** `keystore.properties`, `*.jks`, `*.keystore`, `*.p12`, `*.pem`, `SIGNING_*`, `KS_UPDATE_KEY`.
- **Day-1 listing:** New app releases update root `README.md`, `site/apps.json`, `ks-suite-private/apps/<repo>/README.md`, and `architecture.md` the day first release ships (`node scripts/architecture.mjs check`).

## 6. Branch & Release Lifecycle (`feat/*` / `fix/*` -> Pull Request to `main` -> Hands-Free Prod)
- **Trunk-based `main` (`D53`, in force from 2026-12-16):** the KS Labs repositories have `main` only, no `dev`. Branch `feat/<topic>` or `fix/<topic>` from `main`, test on DEV builds (`ks-dev.jks`), pass `pr-check.yml`, and **merging the approved pull request to `main` hands-free triggers `merge-to-prod.yml` -> release -> publish -> `pages.yml` dispatch** (`feat!:` = major, `feat:` = minor, else = `patch`, skipping docs/bot-only commits and deduplicating existing tags). A local clone that still has a `dev` branch is read through `origin/dev` while that exists, else `origin/main` (`scripts/architecture.mjs`). No AAB unless `build-aab` is enabled; CI runners pinned (`ubuntu-24.04`, `macos-15`, `windows-2025`, 40-char SHA actions); `KS_APPS_DISPATCH_TOKEN` covers all repos.
- **Root repo `KS-Suite` promotion lane (`AST-016`):** Fast-forward only with `Scripts test` green and explicit owner approval naming SHAs and paths.
- **Post-release DEV cleanup (mandatory, D62 + D76):** Immediately after a production release is deployed and verified, delete all DEV builds and temporary test files for that app across every tested host/device: macOS (`~/Applications/aiDevTest/<App>*DEV*.app`, `~/Library/Application Support/com.ks.<app>.dev`, `~/Library/Preferences/com.ks.<app>.dev.plist`, `~/Library/Caches/com.ks.<app>.dev`, `~/Library/LaunchAgents/com.ks.<app>.dev.plist`, `~/aiDevTest/<app>*`, `KS-Suite/windows-dev-builds/<app>*`, `<repo>/build/device-round/`, `/tmp/ks-screen.png`, `/tmp/ks-ui.xml`), Windows (`ssh win-test`: DEV uninstall, `%LOCALAPPDATA%\*<app>*DEV*`, `%APPDATA%\com.ks.<app>.dev`, app-scoped `C:\ks-windows-test\dev\<app>*`, `C:\ks-windows-test\build\<app>`, `C:\ks-windows-test\aiDevTest`, `%TEMP%\*<app>*dev*`, DEV firewall rules, temporary `KS-*` tasks), Android/TV (`adb uninstall com.ks.<app>.dev`, `/sdcard/aiDevTest`, `/data/local/tmp/*.apk`, `/sdcard/ui.xml`), prune any GitHub DEV/draft pre-release for that version, and clear `Left on it` in `specs/handoff.md`. Hard safe-keep carve-outs (never delete): `/Applications/`, `KS-Suite/`, `~/Media`, `~/KS-Suite-backups`, `~/keys`, `C:\ks-windows-test\packages\`, production apps/data, and pinned active staging dirs in `decisions.md`. See [.agents/rules/post-prod-cleanup.md](.agents/rules/post-prod-cleanup.md).

## 7. Standardized Wrappers (Never Improvise)
- `node scripts/suite-status.mjs [--devices] [--fetch] [--strict] [--release]`
- `scripts/gh-ks.sh <repo> <gh args...>`
- `scripts/ks-lock.sh --build|--device <name> -- <cmd...>`
- `scripts/quiet-build.sh <cmd...>`
- `node scripts/win-test.mjs <doctor|push|install-msi|uninstall-msi|run-ui-task> ...`
- `scripts/install-dev-mac.sh <file.dmg>`
- `scripts/adb-devices.sh` & `scripts/emulators.sh <start|stop|serial|list|prune>`
- `node scripts/new-app.mjs <id> --kind <kotlin|tauri|rust-native> --platforms <...> --prefix <XX>`
- `node scripts/architecture.mjs <render|check|save|drift|snapshot|restore>`
- `android <preview|layout|screen|docs|install>` (optional CLI; works in Claude Code & Antigravity; wrap preview render with `scripts/quiet-build.sh` and device ops with `scripts/ks-lock.sh`)
- `scripts/sync-prod-secrets.sh [--from <dir>] [app ...]`: **owner only**, by hand (production secrets and the limits of each repository's environment `production`, `specs/versioning-signing.md`). A session never runs it and never opens the folder of values.
