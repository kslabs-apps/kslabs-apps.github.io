---
type: Playbook
title: Fast DEV loop
description: "How every app and ks-utility keep the build, test, find a bug, fix, build again loop fast, with a time target for each step."
tags: [playbook, dev, build, test, speed, ci]
---

# Fast DEV loop

**Status:** approved by the owner, 2026-11-29 (gate 1); in force now, alongside [Fast DEV builds](release-cycle.md#fast-dev-builds), which it expands. Made by Claude Opus 5.5 · medium effort, 2026-11-29, in the KS-Suite orchestrator session.

The owner's loop is: build, test, find a bug, fix, build again, test again. This page makes every step of it fast, for every app and for ks-utility, without weakening a check.

## The loop and its targets

| Step | Who | Target |
|---|---|---|
| 1. Fix, and see it on a device | the app's session | **1 minute or less** from saving a file to the change running on the Mac, Pixel or TV |
| 2. Check it | the app's session | the affected tests in **2 minutes or less**, locally |
| 3. Push the round | the app's session | once per round, all of the round's fixes together |
| 4. CI tests and DEV build | GitHub | **5 minutes or less each**, with warm caches, running at the same time |
| 5. Install the DEV build | the app's session | on the Mac, Pixel and TV **within 2 minutes** of the build finishing, by itself |
| 6. The owner's test | the owner | only what a session can't test itself, in one short list |
| 7. Bug reports | the owner | in one message per round; the session reproduces each bug and goes back to step 1 |

So one full round, from the owner's bug report to the next build on the devices, should take about **15 minutes** plus the time to fix the bugs.

## Inner loop: on this Mac, no CI

- **One command per app:** `scripts/dev-loop.sh <platform>` (`mac`, `android`, `tv`, `windows-check`) in every app repository. It builds the DEV variant and installs it on the right device. JaiPlayer has it for the Mac (33 s for a one-file fix); every app gets the same script, from a shared template in ks-utility.
- **Signed like CI:** the local build is signed with the same DEV key as CI's DEV build, so it installs over the CI DEV build on the Pixel and TV without removing it or its data. The owner keeps the DEV key file once, outside every repository, in `~/.ks/` (for example `~/.ks/dev-signing.properties`). Sessions read it and never print, copy or commit it.
- **Warm Gradle:** the Gradle daemon stays running; the build cache and configuration cache are on; `org.gradle.parallel=true`; the local build uses only the modules the platform needs.
- **All devices at once:** installs run in parallel (`adb -s <device>` per device); devices stay on Wi-Fi debugging and awake while testing ([device rule](testing.md#real-android-phones-wireless-debugging)).
- **Only the affected tests:** the session runs the tests of the modules it changed (`--tests`, or the module's `check`), not the whole suite. The whole suite runs in CI.
- **The session tests on the devices itself:** launch, screens, playback start and errors through `adb` (start the app, send keys, take screenshots, read logs) and on the Mac. The owner only gets what needs eyes and ears: picture, sound, feel.

## Trying ks-utility changes without a round trip

- **Locally:** an app tries an unpushed ks-utility change with Gradle's `--include-build` pointing at the local ks-utility checkout, or by checking out the ks-utility `dev` commit in the app's submodule folder without committing the pin. No push, no tag, no pin commit, for trying.
- **In CI:** only a pushed ks-utility `dev` commit, pinned in its own commit, with callers at `@dev`, as [the cross-repo rule](cross-repo.md#trying-ks-utility-changes-in-a-dev-build) says.
- **ks-utility's own loop:** its tests run per language and per module (`kotlin`, `playback-engine`, `rust`, `typescript`) with path filters, so a change to one helper runs only its tests and the apps' compatibility check.

## Outer loop: CI and the DEV build

| Rule | Why |
|---|---|
| **One push per round,** not one per fix | each push costs a full CI and DEV build |
| **A newer push cancels the older run** (`concurrency` with `cancel-in-progress`, per platform) | no time spent on a build nobody will test |
| **CI tests and the DEV build run at the same time,** and the DEV build doesn't rerun tests CI runs for the same commit | today the slowest of the two decides the time, not their sum |
| **Only the platforms a round touches:** path filters, plus a `platforms` choice when started by hand | a TV fix doesn't wait for Windows |
| **Caches:** Gradle (build and configuration), the FFmpeg and libVLC builds keyed on their pinned versions (DEV only), npm, Cargo (`Swatinem/rust-cache`) and WiX for the Tauri apps | nothing is rebuilt that didn't change |
| **The DEV build is built like production** (same shrinking, signing checks, runtime) | the owner tests what ships ([budgets](performance-budgets.md), P4) |
| **macOS is Apple Silicon only** | the Intel job was the slowest (10 min) |
| **GitHub's free runners only** | zero-cost rule; no paid larger runners |
| **One result message:** the build report gives the wall-clock time, the slowest job and each install's state | the owner sees one line per round |

## Installing and handing over

- When the DEV build is ready, the app's session downloads it, installs it on the Mac, Pixel and TV in parallel, opens it once, and only then tells the owner.
- The message to the owner is one short list: what changed this round, and only the tests the owner must do, each with a rough time. The tests the session already ran are ticked in the app's progress file and on its progress page.
- Test files stay on the devices while development goes on ([device test files](testing.md#real-android-phones-wireless-debugging)).

## When a target is missed

A step slower than its target is a bug for its owner to fix in normal work: a slow shared workflow goes to ks-utility, a slow app build or test to the app's session. Each DEV build report names the slowest job, and the app's progress file keeps the latest loop times. The first run after a cache change is exempt.

## Per repository

| Repository | Now | Next steps |
|---|---|---|
| ks-utility | shared workflow cached (`5aa7b62`, `07007cd`), Apple Silicon only (`d6ce30b`), untagged | path-filtered tests per module; `dev-loop.sh` template; a `platforms` input; WiX and Cargo caches for the Tauri workflows |
| ks-jaiplayer | DEV build 8.1 min (slowest job Windows 5.1 min); Mac loop 33 s | Pixel and TV local installs once the DEV key file exists; DEV build to 5 min (Windows packaging, cached WiX) |
| ks-streamflix | DEV build and CI about 13–20 min before the cache changes | try ks-utility's cached workflow; `dev-loop.sh` for the Mac server and the Android apps; CI `concurrency` |
| Paused apps (Kotlin: Beam, TV Launcher, Vault, Expense Manager; Tauri: Download Manager, Forge) | not measured | take the same steps when next worked on; they get the shared part with the next ks-utility tag |

## Closing the waiting gaps (owner, 2026-12-05)

Measured on Download Manager 0.6.0 (2026-12-04): 8 h 40 min from the first push to a green DEV build, for about 25 minutes of CI. The time went to waiting, not building. These rules close those gaps.

1. **One local check before every push.** Every app has `scripts/prepush.sh`, from a shared template in ks-utility. It runs locally what CI runs for the platforms the round touches: build, tests, lint, language files, and for a Tauri app both extension builds (DEV and PROD). A session pushes only when it passes, and says so in the round's report. CI then confirms on clean machines.
2. **One push per round, really.** All of a round's commits go in a single `git push`, never several pushes minutes apart. (On 2026-12-04, four pushes within 4 minutes cancelled two CI runs and failed a release.)
3. **Never wait idle.** Every wait on GitHub is a background watcher with a time limit (`gh run watch <id> --interval 60 --exit-status`, run in the background) that wakes the session. A push or `gh` call that hangs for more than 2 minutes is stopped, checked with `git ls-remote`, and retried once. A session that has been waiting more than 15 minutes for anything tells the orchestrator what it is waiting for.
4. **The Mac keeps working with the lid closed** (owner, 2026-12-05, replacing "awake only while work runs"). During a working period the owner sets `sudo pmset -a disablesleep 1`, so sessions, builds and device tests continue when the lid closes; the app's keep-awake request alone doesn't stop lid-close sleep. The orchestrator checks `SleepDisabled` before unattended work and gives the owner the command when it's 0 (it needs the owner's password). It's switched back with `sudo pmset -a disablesleep 0` when the owner ends the period. Work from power where possible. A session stopped by sleep anyway is restarted by the orchestrator, which re-checks its last run first.
5. **CI and the DEV build start together.** A round's push starts CI, and the session starts the DEV build right after it. It doesn't wait for CI. The DEV build reuses the CI test results for the same commit (`ci-tested`) in the Kotlin and the Tauri workflows.
6. **Tauri builds within 5 minutes.** ks-utility's Tauri workflows get `ci-tested`, Cargo caching (`Swatinem/rust-cache`) and a WiX cache, DEV only, like the Kotlin workflow's shortcuts.
7. **No CI for docs-only pushes.** CI and the DEV build skip a push that changes only `specs/**`, `**/*.md` or `docs/**` (`paths-ignore`). A release run never skips.

The approval steps that go with these, one approval sitting and approval windows, are in the [release cycle](release-cycle.md#one-approval-sitting).

## Test files: the aiDevTest folder (owner, 2026-12-05)

Every test file a session adds, whether media, images or documents, goes only in a folder named `aiDevTest`, on every device and in every app. Examples: `~/Downloads/Media/Images/aiDevTest/` on the Mac (the folder production StreamFlix also uses), and `/sdcard/Movies/aiDevTest/` on the Pixel and TV. Nothing a session adds goes loose next to the owner's own files. The owner's files are only read, never changed.

- Each app session lists the `aiDevTest` folders it uses, with device and path, in its `specs/progress.md`.
- Once the tested build is stable in production, the `aiDevTest` folders are deleted, and only those. That deletion is a written step in each app's release checklist.

## Safe file operations on the owner's machines (2026-12-06)

On 2026-12-06 at 12:56 IST a session's Mac install loop deleted every removable app in `/Applications` (Claude, Chrome, the KS apps and others). `hdiutil attach -quiet` printed nothing, so the mount path came back empty, and `rm -rf "/Applications/$n"` ran as `rm -rf "/Applications/"`. So from now on:

- **No script deletes or replaces anything in `/Applications`,** `~/Library`, the home folder or any system folder. DEV builds on the Mac install to `~/Applications/aiDevTest/` and run from there.
- **Every `rm -rf` of a variable path is guarded:** `set -euo pipefail`, `${var:?}`, and a check that the path is non-empty, ends in the expected name (for example `*.app`) and sits under the expected folder. If a check fails, stop.
- **An install replaces an app only after the new copy is verified** (`scripts/install-dev-mac.sh`, AST-009): staged and checked inside the destination folder (same volume), the old app moved aside, not deleted, until the new one is in place and put back on failure; the destination is resolved with `pwd -P` and must be exactly `~/Applications/aiDevTest`, a symlinked folder or app and a running app are refused. A removed or restored app is never left half-copied.
- **Parse tool output without quiet flags** that hide it (`hdiutil attach -plist`, not `-quiet`), and check the value before using it.
- **Delete with the least destructive tool:** move to the Trash, or delete inside the scratchpad only.
- **A session that deletes something it shouldn't stops at once** and tells the orchestrator and the owner what, when and the exact command. It restores nothing without the owner.

## Never for speed

No weakened or skipped test in CI; no change to signing, verification or production gates; production builds always compile from clean pinned sources; no paid service.

## Approved

The loop targets, the inner and outer loop rules, the DEV key file in `~/.ks/` for local installs, and the per-repository steps.

## Version history

- 2026-11-29, Claude Opus 5.5 · medium: first draft.
- 2026-11-29: approved by the owner (recorded by ks-suite).
- 2026-12-05, Claude Opus 5.5 · medium: "Closing the waiting gaps", approved by the owner ("Yes, all 8").
