---
type: Specification
title: Vendor-neutral build, 16 GB RAM, zero-disruption QA, and hands-free PR-to-Prod architecture
description: Universal workspace specification for tool-agnostic AI orchestration, 16 GB M5 Air memory guardrails, zero-disruption device testing, fresh-device portability, hands-free PR-to-Prod CI/CD, and extensible app onboarding (including ks-code and ks-ludo).
tags: [architecture, build, memory, ci, release, portability, subagents, ks-code, ks-ludo]
---

# Vendor-Neutral Build, Memory, QA & Release Architecture

Status: **approved by owner (2026-12-15, Decisions D53–D59)**; root `KS-Suite/` layer active, child repositories migrate after `ks-utility v0.31.0`.

## 1. Audit Summary & Gaps Closed

| Gap Identified | Resolution in This Specification |
|---|---|
| Rules split & Claude-coupled (`.claude/` only) | Tool-agnostic core (`AGENTS.md`, `suite-registry.json`, `agents/`, `skills/`, `.aiignore`) with thin `<40`-line `CLAUDE.md` & `.claude/` shims; any AI (`Neon`, `Claude`, `Codex`, `dsh`, `Cline`, `KS Code`) reads one source. |
| App lists hardcoded across 6+ scripts | Consolidated into `suite-registry.json` + `scripts/new-app.mjs` scaffolder (`kotlin`, `tauri`, `rust-native`) + `pages.yml` `app-released` dispatch. |
| Proposed `sync-agent-configs.sh` used `../<repo>` and overwrote child `CLAUDE.md` | Targets `$SUITE_ROOT/$repo`, updates only a bounded `<!-- ks-suite:managed -->` header block, supports `--dry-run` / `--only`. |
| Proposed `test-android-bg.sh` used `overlay_display_devices` on live test phone | Replaced with headless AVD (`ks-phone-36`, `ks-tv-36`) + `/data/local/tmp/ui.xml` dump; physical Pixel/TV gated by `ks-lock.sh --device` and `*.dev` package IDs. |
| Proposed `test-macos-bg.sh` pointed at `src-tauri/` & stole focus | Auto-detects `shared/src-tauri/`, `src-tauri/`, or root `Cargo.toml`; runs `quiet-build.sh`, `--selftest` / `--headless` without foreground launch. |
| Proposed `quiet-build.sh` used `rm -rf` lock dir (TOCTOU) & deleted error logs | Replaced with macOS kernel-safe `python3` `fcntl.flock` (`scripts/ks-lock.sh`), auto-stopping Gradle daemons before `cargo`, saving failure logs under `/tmp/ks-build-logs/`. |
| `.claudeignore` excluded `*.lock` | Keeps `Cargo.lock` and `package-lock.json` visible for `ks-utility` pin audits. |
| Missing host binaries (`sccache`, `lld`, `flock`) & 49 GB duplicate AVDs | Installed `sccache`; pruned stale AVDs down to the 4 canonical AVDs (`ks-phone-36`, `ks-tv-36`, `ludo-android17`, `lumio-9-55in-tv14`); capped `~/.gradle/gradle.properties` and `~/.cargo/config.toml`. |
| `graphify` hooks spawned subprocesses with 0 `graph.json` files | Hooks in `.claude/settings.json` short-circuit with zero overhead unless `graphify-out/graph.json` exists. |
| Fresh-device clones required manual multi-step setup | Added `scripts/bootstrap.sh` (`--configure-host`) and portable `KS Project/` layout with zero hardcoded machine paths. |

## 2. Zero-Machine-State Portability (`KS Project/`)

Cloning `KS-Suite` + `ks-suite-private` on any fresh computer reproduces the entire workspace without relying on local chat memory:
1. Clone `kslabs-apps/kslabs-apps.github.io` (as `KS-Suite/`) and `kumasumit/ks-suite-private` (`ks-suite-private/`) side by side under `KS Project/`.
2. Run `./scripts/bootstrap.sh --configure-host` inside `KS-Suite/` (clones `ks-utility` + all non-`planned` apps from `suite-registry.json`, links skills/hooks, installs script packages, and writes RAM-appropriate `~/.gradle/gradle.properties` + `~/.cargo/config.toml`).
3. Every AI session reads `AGENTS.md` -> `specs/handoff.md` + `specs/progress.md` -> `../ks-suite-private/{architecture.md,registry.md,decisions.md}` and runs `node scripts/suite-status.mjs --devices`.
4. No repository file may hardcode host home directories (`<home>/<user>/...`).

## 3. Target-Aware Workers & Token Economy

- Orchestrators read `suite-registry.json` (and `.claude/targets.json`) and spawn **only** workers matching affected platforms (narrowed to 1 when a task touches 1 platform, unless `ks-utility` changed):
  - `android` -> `agents/android-phone.md` / `skills/android-phone-dev/SKILL.md`
  - `google-tv` -> `agents/google-tv.md` / `skills/google-tv-dev/SKILL.md`
  - `macos` -> `agents/macos-desktop.md` / `skills/macos-desktop-dev/SKILL.md`
  - `windows` -> `agents/windows-desktop.md` / `skills/windows-desktop-dev/SKILL.md`
  - `chrome` -> `agents/chrome-ext.md` / `skills/chrome-ext-dev/SKILL.md`
- Workers cannot recursively spawn subagents, verify UI via XML (`uiautomator`) / ARIA / `--selftest` (PNG screenshots on failure or pre-release pixel gates only), and return terse structured reports.

## 4. 16 GB RAM, Compiler Profiles & Testing Pyramid

- **Host caps:** `org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=768m -XX:+UseParallelGC`, `kotlin.daemon.jvmargs=-Xmx2g`, `org.gradle.caching=true`, `org.gradle.configuration-cache=true`, `ksp.incremental=true`; `~/.cargo/config.toml` sets `rustc-wrapper = "sccache"`, `jobs = 4`; Rust `[profile.release]` uses `opt-level = 3`, `lto = "thin"`, `codegen-units = 4`, `strip = "symbols"`, `panic = "abort"` (never in `[profile.dev]`/`[profile.test]`).
- **Build & device locks:** `scripts/ks-lock.sh` (`fcntl.flock`) serializes `/tmp/ks-build.lock` and `$HOME/aiDevTest/locks/device-<name>.lock`. `quiet-build.sh` automatically stops `GradleDaemon` processes before `cargo` / `tauri` builds.
- **Canonical AVDs (Single Emulator Rule):** `ks-phone-36`, `ks-tv-36` (1080p Google TV 16), `ludo-android17` (Android 17 phone), `lumio-9-55in-tv14` (Lumio Vision 9 55" Google TV 14, 3 GB RAM). `scripts/emulators.sh start` kills any other running KS AVD first unless `--allow-multi`.
- **Quality Pyramid:**
  - **Tier 1 (Host):** `testDebugUnitTest` (incl. `runComposeUiTest`), `cargo test --workspace`, `cargo clippy --all-targets -- -D warnings`, `ps-parse.mjs`.
  - **Tier 2 (Zero-Disruption BG):** Headless AVDs (`scripts/test-android-bg.sh`), app-native macOS self-tests/headless (`scripts/test-macos-bg.sh`), `windows-2025` CI.
  - **Tier 3 (Physical Hardware):** Locked test phone, test TV, Mac GUI, and the Windows test laptop (`win-test.mjs`) for codec/HDR/casting/TCC/release gates.

## 5. Hands-Free PR -> Prod Pipeline (After `ks-utility v0.31.0`)

1. Tag `ks-utility v0.31.0` cleanly on the existing `dev`/`main` pipeline first.
2. Migrate apps from `dev`/`main` to short-lived feature branches PR'd into `main`:
   - `pr-check.yml` blocks merge unless `ks-suite-check` + Tier 1 unit/lint/Clippy pass.
   - `merge-to-prod.yml` runs on `push` to `main`, skips docs/bot/`ks-utility-bump`-only commits, deduplicates existing tags at `HEAD`, computes monotonic SemVer (`max(platform-v*, plain v*)` over `before..after`), and pushes either one plain `vX.Y.Z` tag (when all targets or `shared/` changed) or `<platform>-vX.Y.Z` tag(s).
   - Tag pushes invoke `ks-utility` shared release workflows (`@main`, pinned `ubuntu-24.04`/`macos-15`/`windows-2025`, 40-char SHA actions, `ks-release`, `KS_UPDATE_KEY`, D52 Mac self-signing) and publish **100% hands-free** (no manual GitHub `production` click), and the shared publish job's last step dispatches `app-released` to the root's `.github/workflows/pages.yml` (the site's 4-hour schedule is the fallback).

## 6. Extensible App Onboarding (`ks-code` & `ks-ludo`)

`node scripts/new-app.mjs` supports three stacks: `kotlin`, `tauri`, and `rust-native`:
- **`ks-code` (`rust-native`, Class A, `macos` + `windows`, prefix `CD`):** Pure Rust + standalone `gpui` crate (Apache-2.0 GPU UI — zero Electron, zero WebView, preserving MIT license cleanly without Zed's GPL-3.0 editor code) + headless `ks-code-core` crate (SQLite Canonical Thread Ledger for zero-loss mid-thread switching across Claude, Codex, Gemini, DeepSeek, GLM, Qwen, Ollama via BYOS CLIs + direct APIs; Main Agent spawning `max_depth=1` subagents into isolated `git worktree`s; MCP + LSP + DEV `--selftest` RPC). Trigger a 1-day Devanagari shaping verification spike on `gpui` before committing past v0.1.
- **`ks-ludo` (`kotlin`, Class C, `android`, prefix `LD`, group `games`):** 100% offline Jetpack Compose Canvas 15x15 Ludo game (`INTERNET` permission forbidden), pure Kotlin deterministic engine supporting 2P/3P/4P/2v2 Team (partner carry-over + non-capture), `1 Token Out` default + Classic/Fast/Rush presets, safe stars, 3x6 forfeit, kill-to-enter, offline heuristic bots, EN/HI + Light/Dark/System themes.
