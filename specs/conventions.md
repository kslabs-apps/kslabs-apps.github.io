---
type: Policy
title: Shared conventions
description: The conventions every KS-Suite repository follows, and where shared code is allowed.
tags: [conventions, policy]
---

# Shared conventions


| Concern | Convention | Defined in |
|---|---|---|
| Language / build | Kotlin, Gradle KTS, version catalog, JDK 17. Exception: `ks-download-manager` and `ks-forge` (desktop only) use Rust, Tauri and TypeScript | root `CLAUDE.md` |
| Package root | `com.ks.<app>` | root `CLAUDE.md` |
| Repository layout | Every app repo has `tv/google-tv`, `desktop/mac`, `desktop/windows`, `mobile/android` and `mobile/ios`; `ks-utility` keeps its own layout | [Platform folders](platform-folders.md) |
| TV UX | D-pad first, 48dp/27dp overscan margins | `ks-tv-launcher`, `ks-streamflix`, `ks-jaiplayer` `CLAUDE.md` |
| Privacy | No analytics/ads SDKs; vault and expense apps have no `INTERNET` permission | each `CLAUDE.md` |
| Shared code | Only generic utilities, kept in `ks-utility`; every app takes it as a dependency pinned to a commit; application-specific logic stays in the app | [Cross-repository relationships](cross-repo.md), `ks-utility` `CLAUDE.md` |
| AI-assisted work | graphify setup committed in every repo (`.claude/`), `graphify-out/` git-ignored; `ks-tv-launcher` uses its own `scripts/kb.py` graph | each `CLAUDE.md` |
| Release | Tag-driven SemVer and CI signing | [Versioning and signing](versioning-signing.md) |
| App icons | Every build on every platform shows the app's own icon, never a framework default (Kotlin, Compose, Android, Tauri) | [App icons](#app-icons) below |
| Settings choices | Every setting with a choice of values is a drop-down showing its current value; actions stay buttons | [Settings choices](#settings-choices) below |

The rules themselves are listed in the root `CLAUDE.md`.

## App icons

Owner's rule (2026-11-27), for every app: no build on any platform shows a default framework icon (the Kotlin or Compose Multiplatform logo, Android's default green robot `ic_launcher`, Tauri's default logo). Each one uses the app's own icon, made for that platform:

- **Android phone:** an adaptive launcher icon (foreground, background and monochrome layers), also set as `android:roundIcon`; a legacy bitmap icon only when `minSdk` is below 26. No icon from a library or template may remain in the built APK (check with `aapt2 dump badging`).
- **Google TV:** the launcher icon and the 320×180 `android:banner` that the TV home screen shows.
- **macOS:** an `.icns` set in `nativeDistributions { macOS { iconFile } }` (Compose) or `bundle.icon` (Tauri), so the `.app`, the Dock, Finder and the `.dmg` all show it; the window, menu bar or tray icon too where the app has one.
- **Windows:** an `.ico` with every size from 16 to 256 px in `nativeDistributions { windows { iconFile } }` or `bundle.icon`, so the installer, Start menu, taskbar and Explorer show it; the window icon (`Window(icon = …)` in Compose) as well, since a Compose window otherwise shows the Kotlin logo in its title bar and taskbar.
- **Chrome extension:** its own 16, 32, 48 and 128 px icons in `manifest.json`.

`ks-suite-check` (ks-utility v0.15.0 and later) stops a release that still has a default it can recognise: Android Studio's robot, a Compose Desktop build without `iconFile`, Tauri's template icons. A resized or older copy of a framework logo is caught only by looking at the built app. Each app keeps its icon sources in its repository and checks before a release that no default icon is left in any build. A build that still shows one is a bug, fixed in the next release.

## Settings choices

Owner's rule (2026-12-14), for the Settings page of every app on every platform: every setting with a choice of values (Language, Theme, Layout, On/Off settings and any other) is a drop-down that shows its current value, never a row of pills or radio buttons. Actions (Check for updates, Sign out, Manage servers) stay buttons.

- **Look:** the label on the left, the drop-down on the right; settings grouped under section headings. The open list marks the chosen value with a check; "System language" and "System default" show what they currently resolve to.
- **Input:** mouse, touch and keyboard everywhere; on Google TV, OK opens, Up and Down move, OK picks and closes, Back closes without a change, and focus returns to the drop-down. A long list scrolls inside the drop-down.
- **Behaviour:** a choice applies at once and is remembered, as before; English and Hindi; responsive at every size ([Responsive UI](responsive-ui.md)).
- **Order:** KS StreamFlix (approved mockup, from 1.12.0) and KS ZipExtractor (1.1.0) first, then every other app when it is next active. A shared drop-down goes to `ks-utility` once a second app needs the same code.

## Published artifacts

Owner's rule (2026-11-29): every artifact a session publishes (page, report, benchmark sheet, review) shows a visible line naming the model and effort that made it, for example "Made by Claude Sonnet 5.5 · medium effort", and each later update adds its own model and effort to a short version-history line. The values come from the session's own session info, never guessed.
