---
type: Plan
title: Samsung Tizen and LG webOS TV apps
description: "Withdrawn by the owner on 2026-11-30: KS-Suite has no Samsung Tizen or LG webOS versions; kept as the record of the feasibility work."
tags: [plan, tv, tizen, webos, samsung, lg, beta]
---

# Samsung Tizen and LG webOS TV apps

**Status:** **withdrawn by the owner, 2026-11-30** ("lets remove samsung and lg builds from the ks suite we dont need them"; "add this as a rule in ks suite"). Suite rule: no Samsung Tizen or LG webOS versions of any app; no builds, folders, tags or release files for them. Everything below is the record of what was planned and found, not work to do.

## Short answer

Yes, it looks possible, with real limits that a short feasibility check must confirm before building:

- Both TVs run **web apps** (HTML and JavaScript, packaged as `.wgt` for Samsung and `.ipk` for LG). Android code doesn't run on them, so each app needs a separate TV web app. **Kotlin stays the only language:** Kotlin/JS compiles to plain JavaScript, built with Gradle Kotlin DSL.
- **StreamFlix fits best:** it streams from the server, and both TVs play HLS and common codecs in hardware. The open question is the **pinned TLS connection**. A TV's browser engine refuses the server's own certificate and can't pin a key. LG allows a background JavaScript service on the TV that could hold the pinned connection. Samsung web apps have no such service, so StreamFlix on Samsung may need a small native part, or a weaker connection. That is a security decision for the owner.
- **JaiPlayer is harder:** it plays local files. Samsung web apps can read USB drives with a public permission. LG web apps have little or no general file access, so JaiPlayer on LG may be limited to network sources.
- **Beta distribution is the other hard part.** Installing on your own TV is easy in developer mode. Reaching other people means each company's store, its review, and a developer account and signing certificates from each company. A store's beta or test track, where it exists, is the "beta release" for other people.

## Distribution: side-loaded only (owner, 2026-11-30)

"For Samsung and LG, the beta versions will be side-loaded apps. They will not be store versions… For Google TVs also, we are not adding them to the Play Store. We are keeping our .aab file to add them in the future Google Play Stores. They are all going to be side-loaded apps."

- **Samsung and LG:** side-loaded `.wgt` and `.ipk` from the GitHub release, installed in Developer Mode; no store submission, review or store account. Where Samsung's retail TVs need a Samsung certificate to side-load (as Jellyfin's notes say for some TVs), that certificate is the owner's to create; the feasibility check says whether a plain Tizen certificate is enough on the emulator.
- **Google TV and Android:** side-loaded APKs from the GitHub release, as today; the AAB was later switched off (see the release cycle, "No AAB for now").
- Steps that mention a store (the store's beta track, store submissions, review times) are dropped from this plan.

## Testing and signing without TV emulators on the Mac (owner, 2026-11-30)

Found by the JaiPlayer session: Samsung's TV emulator has no Apple Silicon build (Windows, Ubuntu and Intel macOS only), and LG's full emulator is Intel-only and stops before webOS 22; only LG's webOS Simulator (webOS 25 and 26) runs on the owner's Mac. The owner chose:

- **LG (webOS):** T8's basic test runs on the **webOS Simulator** on the Mac, plus the automated tests.
- **Samsung (Tizen):** the TV emulator is tried headless on GitHub's Ubuntu x86 runners (with KVM) for **at most 2 hours** of work. If it runs, T8 runs there in CI. If not, the Samsung beta is tested in a browser engine of the same version as the target TVs' (Chromium), plus the automated tests; the release notes say so.
- Both remain **Beta** under the [real-machine rule](release-cycle.md#beta-for-platforms-not-tested-on-a-real-machine).
- **Samsung signing:** a side-loaded `.wgt` installs only on TVs listed in the signer's Samsung certificate, so the release publishes the `.wgt` with a **step-by-step guide** to re-sign it with the user's own free Samsung certificate in Tizen Studio and install it in Developer Mode (as Jellyfin documents for its Samsung app). The project's own signing secret is used for CI and for the owner's TV only; no user's certificate or TV ID is ever collected.
- **LG:** the `.ipk` installs in Developer Mode with LG's own tools; the release carries the steps.
- SDK downloads (Tizen Studio's CLI, about 280 MB, and a TV image, about 1.1 GB; LG's Simulator) need the owner's approval of each file before a session downloads it.

## Install guides for side-loading (owner's notes, 2026-11-30; to be checked)

Each beta release carries an install guide per TV. From notes the owner shared, still to be confirmed by the feasibility check before a guide is published:

- **Samsung:** Developer Mode is turned on from the Apps screen by entering 1-2-3-4-5 on the remote, then setting the computer's address; packages are `.wgt` (web) or `.tpk` (native); a signing certificate is needed (the re-sign guide above).
- **LG:** install LG's Developer Mode app and sign in with a free LG developer account; packages are `.ipk`. The Developer Mode session expires unless extended in that app, and side-loaded apps are removed when it does; the guide states the current limit (the owner's notes say 1,000 hours; older LG documents gave a much shorter session, so the check confirms it) and how to extend it.
- **Neither runs Android `.apk` files.**
- Our guides use the official tools (Tizen Studio or its CLI; LG's webOS CLI or Studio). Community installers (such as Apps2Samsung or webOS Dev Manager) may be mentioned as alternatives the user chooses, never bundled or required.

## Feasibility outcome and the owner's decisions (2026-11-30)

From the JaiPlayer session's desk research (nothing yet run on a TV or emulator). Engines: Samsung Chromium 69 (2020) to 130 (2026); LG 68 to 132; Kotlin/JS ES5 output suits both. Samsung reads USB through `tizen.filesystem` and plays with AVPlay (whole-number speeds only); LG web apps can't open USB or TV files. A plain Tizen author certificate no longer installs even on the emulator: a Samsung certificate with the device ID is needed. Neither TV's web app accepts a self-signed server certificate.

| App | Samsung Tizen | LG webOS |
|---|---|---|
| JaiPlayer | **Beta today** (USB files, AVPlay), tested in a matching Chromium plus automated tests; speeds limited to what AVPlay plays | **Skipped for now** (owner: no file access, so a file player would disappoint) |
| StreamFlix | **Waits** (no pinned connection possible in a web app; a later, separate security decision) | **Waits** (owner: "Both wait") |

The owner approved the six Mac test downloads (LG Simulators 26, 22 and 6.0; `@webos-tools/cli` 3.2.6; Chrome for Testing 130; Chromium 69 snapshot). The Samsung emulator in CI is not tried today (it needs the owner's Samsung certificate and licence acceptance).

## Reference: Jellyfin (owner, 2026-11-30)

Jellyfin's downloads page and its open-source TV repositories (checked 2026-11-30) show that this is done and accepted by both stores. As everywhere in StreamFlix, Jellyfin is a feature reference only: its code (GPL-2.0), assets and text are never copied.

- **Both are in the official stores,** marked "Official", not beta: the LG Content Store and Samsung's Smart TV App Store.
- **Both are web apps:** LG's is a small wrapper around the web pages the server provides; Samsung's packages the same web client as a `.wgt` with Tizen Studio's tools. Neither mentions native code.
- **Samsung side-loading,** as Jellyfin documents it: Tizen Studio 4.6 or newer, a Tizen or Samsung certificate, Developer Mode on the TV, `sdb connect`, then `tizen install`. LG side-loading uses Developer Mode; a side-loaded copy must be removed before the store version installs.
- **Not covered by Jellyfin:** HTTPS with a server's own certificate (Jellyfin connects to whatever address and scheme the user enters, so a pinned key isn't its model), and the minimum TV versions. These stay questions for the feasibility check.

So store distribution is realistic for StreamFlix. The pinned-connection question (point 2 below) is ours alone, because of StreamFlix's stricter security.

## Decisions

| # | Decision |
|---|---|
| T1 | **Suite rule (once approved):** every app with a Google TV version also gets a **Samsung Tizen** and an **LG webOS** version, released as **Beta** until the owner tests it on a real TV of that brand (like Windows). Development now is only for **JaiPlayer** and **StreamFlix**; Beam and others get theirs when they wake up. **Exception:** `ks-tv-launcher`, because neither Samsung nor LG lets an app replace the TV's home screen. |
| T2 | **Technology:** Kotlin/JS (IR) to plain JavaScript; UI written in Kotlin against the browser DOM, with no React, Enact or other UI framework (fewest dependencies). Compose for Web (Wasm) is not used unless the check shows the TVs' browser engines support WebAssembly GC, which most current TVs are not expected to. |
| T3 | **Folders:** two new platform folders in every app repo, `tv/samsung-tizen/` and `tv/lg-webos/`, empty with `.gitkeep` where unused. Code both TV web apps share goes in the repo's `shared/`. This changes the suite's platform-folder rule (seven folders) and `ks-suite-check` (ks-utility). |
| T4 | **Shared code in ks-utility:** `playback-engine` gets a web target, with a Samsung backend (the TV's own AVPlay player) and an LG backend (the TV's media player through HTML5 video). `playback-ui` gets a TV-web version with the same API and the [approved mockups](plan-playback-ui.md) (D-pad, 10-foot, Skip intro, Next and Previous episode, resume, subtitles, speeds, Sound where the TV allows). Languages from ks-utility's catalogue (English and Hindi), and the updater (T7). |
| T5 | **Versions and IDs:** release tags `tizen-vX.Y.Z` and `webos-vX.Y.Z` (plain `v…` releases them too); DEV builds have their own app IDs with `.dev` and " DEV" names, installed next to PROD; separate signing for DEV. `ks-suite-check` learns the new prefixes. |
| T6 | **Signing:** Samsung's author and distributor certificates and LG's signing, kept only as GitHub secrets, never committed or printed (suite rule). The owner creates the Samsung and LG developer accounts and certificates; sessions never create accounts. |
| T7 | **Updates:** apps from a store update through the store; the updater's web target only tells the user that a newer version exists. A side-loaded beta shows the same notice. |
| T8 | **Always Beta, tested first (owner, 2026-11-30):** "Both Tizen and WebOS will be beta builds because we cannot test them on actual machines. But before releasing them as beta builds, let's do some basic testing as well." No Samsung or LG TV is available, so these versions stay **Beta** (labelled in the release notes and on the landing page) until one is. Before any beta release, every build passes this **basic test**, automated where the tools allow and recorded in the DEV build report: (1) builds, signs and installs on Samsung's TV emulator (Tizen Studio) and LG's webOS TV emulator, for the oldest and newest supported TV versions the emulators offer; (2) starts within the [performance budgets](performance-budgets.md) and shows its first screen in English and Hindi; (3) every screen reachable and usable with the remote's arrows, OK and Back only, focus visible, Back from the player returns to the right item; (4) plays a direct file, a converted (HLS) stream and a file with subtitles and two audio tracks (StreamFlix: from a DEV server; JaiPlayer: from the emulator's storage or a USB image), with seek, pause, ±10 s and track switching; (5) StreamFlix: pairs by PIN and refuses a server with another key (whichever connection the feasibility check settles on); (6) the updater's notice appears for a newer test release; (7) uninstalls cleanly, and reinstalling keeps no old data where the TV allows; (8) the language-file check, `ks-suite-check` and the app's unit tests pass. The owner approves each beta release on that evidence, as for Windows. |
| T9 | **No analytics, ads or online lookups** added by these versions; network only for what the app already does (suite rule). |

## First: a feasibility check (about two days, no app code)

The ks-utility session, with a small Kotlin/JS test app, on both emulators, answers in one report:

1. Each TV's browser engine version on the oldest supported models (target: 2020 models onward), and whether Kotlin/JS output runs there.
2. **StreamFlix's connection:** whether the pinned TLS key can be checked on each TV (LG: a JavaScript service; Samsung: what is possible without a native part) and, if not, the options with their security cost.
3. Playback: HLS, HEVC, Dolby (AC-3, E-AC-3), HDR10, subtitles and audio track switching, through AVPlay and LG's player.
4. **JaiPlayer's files:** USB access on Samsung and LG.
5. Packaging, signing, side-loading, the emulators in CI, and each store's beta or test track: what an account needs and what review takes.
6. App sizes and start-up against the [performance budgets](performance-budgets.md).

The report goes to the owner with a go or no-go per app and TV, and any decision they must make (for example, StreamFlix on Samsung).

## Then, if go

| Step | Work |
|---|---|
| 1 | ks-utility: `ks-suite-check` (folders, tags), the engine's web target and the TV-web `playback-ui`, the updater's notice |
| 2 | **StreamFlix TV web client** (pairing by PIN, home, details, player, Photos), LG first if Samsung's connection needs a decision |
| 3 | **JaiPlayer TV web app**, Samsung first (USB files) |
| 4 | One DEV build each, the owner's emulator or TV check, store beta submissions |

StreamFlix's phase 1 and phase 2 releases don't wait for this; the TV web client is its own track. The shared player screen ([plan](plan-playback-ui.md)) comes first, so the TV web screen follows the same design.

## Not in scope

Other TV systems (Roku, Fire TV's own OS, Vidaa, Apple TV), a Samsung or LG home-screen launcher, DRM-protected content.

## Version history

- 2026-11-30, Claude Opus 5.5 · medium: first draft, from the owner's request.
- 2026-11-30, Claude Opus 5.5 · medium: Jellyfin as a reference for distribution and packaging (owner).
- 2026-11-30, Claude Opus 5.5 · medium: T8, always Beta (no real TVs) with a basic test before each beta release (owner).
- 2026-11-30: approved by the owner; today: side-loadable betas, stores later.
- 2026-11-30, Claude Opus 5.5 · medium: side-loaded only, no stores; Google TV APKs side-loaded, AAB kept for later (owner).
- 2026-11-30, Claude Opus 5.5 · medium: testing on LG's Simulator and Samsung in CI or a matching browser engine; Samsung re-sign guide (owner).
- 2026-11-30, Claude Opus 5.5 · medium: install guides from the owner's notes, to be confirmed.
- 2026-11-30, Claude Opus 5.5 · medium: feasibility outcome; JaiPlayer Samsung beta today, JaiPlayer LG skipped, StreamFlix TV versions wait (owner).
- 2026-11-30: withdrawn by the owner; the suite rule is now "no Samsung Tizen or LG webOS versions".
