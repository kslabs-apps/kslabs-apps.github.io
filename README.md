# KS Labs

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Kotlin](https://img.shields.io/badge/Kotlin-Android%20%26%20TV%20apps-7F52FF?logo=kotlin&logoColor=white)](https://kotlinlang.org/) [![Rust](https://img.shields.io/badge/Rust%20%2B%20Tauri-desktop-DEA584?logo=rust&logoColor=white)](https://www.rust-lang.org/) ![No tracking](https://img.shields.io/badge/Ads%20%26%20tracking-none-success)

**KS Labs** makes free, open-source, privacy-first apps for Android, Google TV, macOS, and Windows, in four groups: **DevTools**, **Media & Home**, **Personal & Privacy** and **Offline Games**. No ads, no tracking, English and Hindi.

> **[Browse all KS Labs apps](https://kslabs-apps.github.io/)**: the home page, with the latest releases of each app.

This repository is the KS Labs workspace root and the source of that home page (`site/`): the scripts, templates, specs and the site. The apps and `ks-utility` are separate repositories in the [kslabs-apps](https://github.com/kslabs-apps) organization.

## Apps

The new repositories have no release yet; the home page says "Coming soon" for an app until its first release.

### DevTools

| App | Description | Platforms | Links |
|---|---|---|---|
| **Agni Forge** | Fast, private terminal for macOS and Windows, with tabs, split panes, themes and profiles. | macOS · Windows | [Repository](https://github.com/kslabs-apps/agni-forge) · [Releases](https://github.com/kslabs-apps/agni-forge/releases) |
| **Garuda Downloader** | Free download manager for images, audio and video, with up to 20× faster downloads. | macOS · Windows · Chrome | [Repository](https://github.com/kslabs-apps/garuda-downloader) · [Releases](https://github.com/kslabs-apps/garuda-downloader/releases) |
| **Potli Zip** | Fast, local-first archive extractor and creator for macOS and Windows. | macOS · Windows | [Repository](https://github.com/kslabs-apps/potli-zip) · [Releases](https://github.com/kslabs-apps/potli-zip/releases) |
| **Karya Code** | Lightweight native AI code editor in Rust (zero Electron) where Claude, Gemini and open models, in the cloud or on your computer, share one thread. | macOS · Windows | [Repository](https://github.com/kslabs-apps/karya-code) · [Releases](https://github.com/kslabs-apps/karya-code/releases) |

### Media & Home

| App | Description | Platforms | Links |
|---|---|---|---|
| **JaiPlayer** | Media player for phone, TV and desktop, with a native playback engine on each. | Android · Google TV · Windows · macOS | [Repository](https://github.com/kslabs-apps/jaiplayer) · [Releases](https://github.com/kslabs-apps/jaiplayer/releases) |
| **Griha Hub** | Free, open-source home media server: run it on your Mac or Windows PC, then browse and stream your library on phone and TV. | macOS · Windows · Android · Google TV | [Repository](https://github.com/kslabs-apps/griha-hub) · [Releases](https://github.com/kslabs-apps/griha-hub/releases) |
| **Kiran Beam** | Cast videos, music and photos from your phone or computer to a TV or projector. | Android · Windows (Beta) · macOS · Google TV | [Repository](https://github.com/kslabs-apps/kiran-beam) · [Releases](https://github.com/kslabs-apps/kiran-beam/releases) |
| **Sushma TV** | Ad-free TV launcher with a glass look, live weather, and a tracker for your streaming subscriptions with renewal reminders. | Google TV | [Repository](https://github.com/kslabs-apps/sushma-tv) · [Releases](https://github.com/kslabs-apps/sushma-tv/releases) |

### Personal & Privacy

| App | Description | Platforms | Links |
|---|---|---|---|
| **Kavach Vault** | Fully offline vault for notes, IDs and tickets, behind a pattern or password. | Android | [Repository](https://github.com/kslabs-apps/kavach-vault) · [Releases](https://github.com/kslabs-apps/kavach-vault/releases) |
| **Dhan Khata** | Minimal, private tracker for your personal expenses. | Android | [Repository](https://github.com/kslabs-apps/dhan-khata) · [Releases](https://github.com/kslabs-apps/dhan-khata/releases) |

### Offline Games

| App | Description | Platforms | Links |
|---|---|---|---|
| **Pachisi Ludo** | Offline Ludo for 2–4 players and 2v2 teams with 1-Token-Out mode. Zero ads, zero internet permission. | Android | [Repository](https://github.com/kslabs-apps/pachisi-ludo) · [Releases](https://github.com/kslabs-apps/pachisi-ludo/releases) · [Page](https://kslabs-apps.github.io/pachisi-ludo/) |

Every app is maintained in its own repository. The home page links directly to the latest platform downloads and each app's full release history once a release exists.

## Privacy and project principles

- **Private by default:** your data stays on your device unless you choose otherwise.
- **No ads or tracking:** the apps avoid advertising and tracking SDKs.
- **Open source:** all KS Labs projects are released under the [MIT License](LICENSE).
- **Independent apps:** apps build, ship, and work independently; shared generic utilities live in [`ks-utility`](https://github.com/kslabs-apps/ks-utility).

## Getting the code

Clone this repository and whichever individual app repositories you want to explore:

```bash
git clone https://github.com/kslabs-apps/kslabs-apps.github.io.git KS-Suite
cd KS-Suite
git clone https://github.com/kslabs-apps/sushma-tv.git ks-tv-launcher
```

The local folder of an app keeps its suite id (`ks-tv-launcher` for Sushma TV); `suite-registry.json` maps each folder to its repository and KS Labs name, and `scripts/bootstrap.sh` clones them all. The app projects are separate repositories and are not tracked as files in this repository. Kotlin apps generally require JDK 17; consult each app's README for its prerequisites, build steps, supported platforms, and release details.

Changes go through a branch (`feat/<topic>` or `fix/<topic>`) and a pull request to `main`.

## More information

- [KS Labs home page](https://kslabs-apps.github.io/)
- [KS Labs on GitHub](https://github.com/kslabs-apps)
- [Shared utilities](https://github.com/kslabs-apps/ks-utility)
- [MIT License](LICENSE)

Copyright © 2026 Kumar Sumit
