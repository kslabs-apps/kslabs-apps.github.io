---
type: Plan
title: Size, start-up and CPU budgets
description: "Approved plan: make every app smaller, faster to start and load, and lighter on CPU on Android, Google TV, macOS and Windows, with measured budgets that CI keeps."
tags: [plan, performance, size, startup, cpu, budgets]
---

# Size, start-up and CPU budgets

**Status:** approved by the owner, 2026-11-29 (gate 1). Measuring ([order](#order), step 1) may start now; steps 2 to 5 start after Streamflix phase 1's release and the playback-engine switch; the budgets are confirmed after the first measurement. Made by Claude Opus 5.5 · medium effort, 2026-11-29, in the KS-Suite orchestrator session.

Goal: on every platform, each app is as small as it can be, opens and shows content quickly, and uses little CPU, and stays that way because the numbers are measured on every DEV build.

## Where we are

Production files today:

| App | Android / Google TV APK | macOS dmg (arm64) | Windows msi |
|---|---|---|---|
| JaiPlayer v1.13.0 | 3.1 MB | 81.8 MB | 78.5 MB |
| Streamflix v1.3.1 | 1.8 MB (3.17 MB on `dev`, with the FFmpeg decoder) | 75.7 MB | 65.8 MB |

The desktop files are about 25× the Android ones. Most of that is the bundled Java runtime, Compose's Skia library and libVLC (about 50 MB on disk). On Android the system provides the runtime, so the APKs are already small.

## Decisions

| # | Decision |
|---|---|
| P1 | Every app has **budgets per platform**: file size, cold start, time to first frame, idle CPU and playback CPU. They are measured the same way on every DEV build and recorded. |
| P2 | **CI keeps the size budget:** a DEV build fails if a file grows more than 5% over the recorded figure, unless the commit says why and the figure is updated. The time and CPU budgets are reported in each DEV build report; a miss is a bug for that app's session. |
| P3 | **Shared fixes live in ks-utility,** so every app gets them once: the libVLC plugin list, the desktop runtime (`jlink` and the class-sharing archive), the shrinking settings, the measuring scripts and the size check. Each app adds only its own start-up profile and lazy loading. |
| P4 | **The DEV build is built like production** (same shrinking, same runtime, same plugins), so what the owner tests is what ships. Speed for development comes from caching ([Fast DEV loop](dev-loop.md)), never from different build settings. |
| P5 | **Nothing that costs money,** no new third-party libraries without the owner's approval, and no analytics. Measuring runs on our own devices and GitHub's free runners. |

## Size

| Platform | Change | Expected |
|---|---|---|
| macOS, Windows | **libVLC plugin list:** bundle only the demuxers and decoders for the formats we play, one video output and one audio output per OS, the subtitle renderer and the network access we use. Drop streaming outputs, visualisers, interfaces, Lua and unused codecs. | libVLC from about 50 MB to about 15–20 MB |
| macOS, Windows | **Smaller Java runtime:** `jlink` with only the modules the app uses (found with `jdeps`), no debug symbols, no man pages, compressed. | tens of MB less |
| macOS, Windows | **Shrink the code:** Compose Desktop's ProGuard release step, with rules kept in ks-utility. | fewer and smaller jars, faster start |
| Streamflix server | **Small FFmpeg:** build it with only the decoders, encoders, muxers and filters Streamflix uses, plus the hardware encoders. | often 60–80% smaller than a full build |
| Android, Google TV | **R8 full mode and resource shrinking;** only the Media3 modules used; FFmpeg with only the AC-3 and E-AC-3 decoders (as now). | stays small as features grow |
| Android, Google TV | **One APK per chip type** for direct installs (arm64 for phones; 32- and 64-bit ARM for TVs), and the AAB only when a store listing turns `build-aab` on (off for now). No x86. | each APK carries one set of native libraries |
| All | Pictures as vector or WebP, no unused fonts, no bundled sample media. | small, steady savings |
| macOS, Windows installers | Strongest dmg (`ULFO`) and MSI compression; strip native symbols. | smaller downloads |

## Start and load quickly

| Platform | Change |
|---|---|
| Android, Google TV | **Baseline and Startup Profiles** (`androidx.profileinstaller`), so the start-up code is compiled ahead of time; usually 20–40% faster cold start. |
| Android, Google TV | **No heavy work at start:** the database, image loader, media engine and network discovery start when first needed, not in `Application.onCreate`. The first screen comes from what is stored, then refreshes. |
| macOS, Windows | **A class-sharing archive (AppCDS)** made at build time for the bundled runtime; usually 20–40% faster JVM start. The smaller runtime and shrunk code add to it. |
| macOS, Windows | **libVLC starts on the first play,** not when the app opens. |
| All | **Lists and posters:** lists load page by page; posters load at the size they are shown, from a disk cache, never full size; nothing rescans a library at start. |
| Streamflix server | Answers at once and checks libraries in the background. A native build with GraalVM (no Java runtime) would start faster and use less memory; it is a later, separate decision. |

## Lower CPU

| Area | Change |
|---|---|
| Playback | **Hardware decoding first** on every platform (MediaCodec, VideoToolbox, D3D11VA), direct play before transcoding, and Dolby passed to the receiver where the device allows. In the playback engine, owned by ks-utility. |
| Interface | The playback position updates about 4 times a second, not every frame; nothing redraws or runs timers while a window is hidden or minimised; no animation runs when nothing changes. |
| Streamflix server | **Folder watching** (FSEvents on macOS, ReadDirectoryChangesW on Windows) instead of scheduled rescans; poster making and transcoding at low priority, hardware encoders first; the tray app near 0% when idle. |
| All | No polling loops; work that can wait is batched and runs when the device is idle or charging (Android WorkManager constraints). |

## Proposed budgets (to confirm after the first measurement)

| Measure | Android / Google TV | macOS / Windows |
|---|---|---|
| File size | not above today's figure as features are added | JaiPlayer and Streamflix 40% below today's figures |
| Cold start to first screen | 1.5 s or less on the test TV and the Pixel | 2 s or less on the owner's Mac |
| Time to first frame | 1 s for a local file, 2 s over the network | the same |
| Idle CPU, app open | under 1% | under 1% (Streamflix server idle under 0.5%) |
| 1080p playback CPU | hardware decoded, under 15% of one core | the same |

The first measurement may move these. The owner confirms the final numbers with the plan.

## How it is measured

- **Size:** the release workflow records each file's size in the DEV build report and compares it with `specs/budgets.json` in the app.
- **Start-up and first frame:** on Android, `adb shell am start -W` for cold start and the engine's first-frame time, on the Pixel and the TV, run by the app's session. On the desktop, a launch script that times the first window and first frame on the Mac. JaiPlayer's existing benchmarks are reused ([ks-jaiplayer benchmarks](https://github.com/kslabs-apps/jaiplayer/blob/main/specs/benchmarks.md)).
- **CPU:** `top` or `dumpsys cpuinfo` sampled during 60 s idle and 60 s of 1080p playback with a fixed test file.
- Results go in each app's `specs/budgets.json` and its progress file.

## Order

1. **Measure first:** JaiPlayer and Streamflix record today's numbers on all four platforms.
2. **ks-utility's shared part:** libVLC plugin list, `jlink` runtime and class sharing, shrinking rules, measuring scripts, size check. These come through ks-utility's DEV process and a release the owner approves.
3. **Each app:** start-up profiles, lazy start, list and poster loading, the interface's update rate; Streamflix's small FFmpeg and folder watching.
4. **Budgets confirmed** and the CI size check turned on.
5. **The paused apps** take the same steps when they are next worked on.

**Timing:** measuring (step 1) may start now, as it changes nothing; steps 2 to 5 start after Streamflix phase 1's release and the playback-engine switch.

## Costs and risks

| Cost or risk | Mitigation |
|---|---|
| A pruned libVLC can't play a file it used to | The plugin list is tested against the benchmark files and the owner's own library; a missing format is added back |
| ProGuard removes code used by reflection | Rules kept in ks-utility; the DEV build is shrunk like production, so the owner's test catches it |
| Start-up profiles go stale | They are regenerated by a script when the start-up path changes |
| Budgets slow work down | Only size is enforced by CI; time and CPU misses are reported, and fixed in normal work |

## Approved

Decisions P1 to P5, the size, start-up and CPU changes, the proposed budgets (confirmed after the first measurement), and the order.

## Version history

- 2026-11-29, Claude Opus 5.5 · medium: first draft.
- 2026-11-29: approved by the owner (recorded by ks-suite).
