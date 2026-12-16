---
okf_version: "0.2"
---

# Policies

* [Shared conventions](conventions.md) - The conventions every KS-Suite repository follows, and where shared code is allowed.
* [Versioning and signing](versioning-signing.md) - Tag-driven SemVer, the version fields derived from the tag, CI signing from repository secrets, and the release pipeline stages.
* [Release cycle](release-cycle.md) - The one release cycle every KS-Suite app follows: test on dev, merge to main, push the tag, and the release workflow publishes the release.
* [Dependencies](dependencies.md) - Third-party dependencies are kept to the minimum; the order of preference and what must be reported for each new one.
* [Architecture, security and storage standards](architecture-standards.md) - How every KS-Suite app is built: minimal, local-first, zero-cost, with security and storage proportionate to its data, classified per app.
* [Working method](working-method.md) - One development group at a time, one session per repository with handoffs between them, how findings become rules, token-efficient sessions and checkpoints.
* [Vendor-neutral build, memory & release architecture](build-memory-release-spec.md) - Universal tool-agnostic orchestration (`AGENTS.md`, `suite-registry.json`, `agents/`, `skills/`), 16 GB M5 Air guardrails, zero-disruption background QA, fresh-device bootstrap, and hands-free PR-to-Prod CI/CD.
* [Rule architecture](rule-architecture.md) - Where each KS-Suite rule lives: rules code can carry live in ks-utility as code and a conformance check, process rules live only in KS-Suite specs, and each rule has exactly one home.
* [Issue tracking and regression tests](issue-tracking.md) - Every repository keeps a ledger of its issues in specs/issues.md, each fixed issue is tied by its ID to a regression test, and every DEV and release build runs all of them so no fixed issue comes back unnoticed.
* [Platform folders](platform-folders.md) - The platform folders every KS-Suite app repository has, which platforms each app targets, and the shared/ folder for code several platforms use.

# Plans

* [Progress](progress.md) - The suite's checkpoint: the active app, where each app stands, owner steps pending, and shared changes waiting to be adopted.
* [Live Handoff State](handoff.md) - Compact live relay state for seamless takeover between Antigravity (Neon) and Claude Code (Lord Opus).
* [Size, start-up and CPU budgets](performance-budgets.md) - Approved plan: make every app smaller, faster to start and load, and lighter on CPU on Android, Google TV, macOS and Windows, with measured budgets that CI keeps.
* [Per-platform optimization rollout](plan-per-platform.md) - The order in which every KS-Suite app audits, plans and tunes each platform build for its own OS, the gaps to check in each, and where each app stands.
* [Playback engine in ks-utility](plan-playback-library.md) - Draft, awaiting the owner's approval: one playback-engine module in ks-utility, which owns the engine from 2026-11-29, imported by JaiPlayer and Streamflix.
* [Shared player screen in ks-utility](plan-playback-ui.md) - Approved by the owner on 2026-11-30: one playback-ui module in ks-utility, made from JaiPlayer's player screen, with Skip intro, Next episode and Previous episode shared by JaiPlayer and Streamflix.
* [Samsung Tizen and LG webOS TV apps](plan-tizen-webos.md) - Withdrawn by the owner on 2026-11-30: KS-Suite has no Samsung Tizen or LG webOS versions; kept as the record of the feasibility work.

# Playbooks

* [Fast DEV loop](dev-loop.md) - How every app and ks-utility keep the build, test, find a bug, fix, build again loop fast, with a time target for each step.
* [Testing on every platform](testing.md) - How each KS-Suite app is built, run and tested on each platform it targets from the owner's Apple-silicon Mac, with emulators for Android and Google TV, CI for Windows, and Chrome for the extension.
* [Design](../DESIGN.md) - The suite's design tokens and rules: offline fonts, English and Hindi type, light and dark, one toolkit per platform.
* [Responsive interface on every screen](responsive-ui.md) - Every screen of every KS-Suite app lays out correctly at any window or screen size, scale and text size its platform allows, with nothing cut off.
* [Reusable skills](reusable-skills.md) - Anything a session builds or runs that another KS-Suite app can reuse is kept as an Agent Skill shared by Claude and Google Antigravity, so the same loop is not repeated in every app.
* [User documentation in English and Hindi](user-docs.md) - Every KS-Suite app keeps a user guide in English and Hindi on its main branch, saying what the app does, how to install and set it up on each platform, and how to use it.

# Specifications

* [Landing page](landing-page.md) - The KS-Suite landing page in site/, drawn from site/apps.json with downloads from the GitHub releases API, served by GitHub Pages.

# Reference

* [Issues](issues.md) - KS-Suite's issue ledger: process and suite-wide issues, each with its ID, when it was found, its status and the check or test that keeps it fixed.
* [Cross-repository relationships](cross-repo.md) - How the KS-Suite apps link to each other through user-started Android intents, and the contract on each edge.

# Apps

Each app is its own git repository with its own bundle; these links point to each app's repository on GitHub.

* [ks-tv-launcher](https://github.com/kslabs-apps/sushma-tv/blob/main/specs/index.md) - The specs of `ks-tv-launcher`.
* [ks-jaiplayer](https://github.com/kslabs-apps/jaiplayer/blob/main/specs/index.md) - The specs of `ks-jaiplayer`.
* [ks-streamflix](https://github.com/kslabs-apps/griha-hub/blob/main/specs/index.md) - The specs of `ks-streamflix`.
* [ks-vault](https://github.com/kslabs-apps/kavach-vault/blob/main/specs/index.md) - The specs of `ks-vault`.
* [ks-expense-manager](https://github.com/kslabs-apps/dhan-khata/blob/main/specs/index.md) - The specs of `ks-expense-manager`.
* [ks-download-manager](https://github.com/kslabs-apps/garuda-downloader/blob/main/specs/index.md) - The specs of `ks-download-manager`.
* [ks-beam](https://github.com/kslabs-apps/kiran-beam/blob/main/specs/index.md) - The specs of `ks-beam`, which casts from Android, Windows and macOS to TVs and projectors.
* [ks-forge](https://github.com/kslabs-apps/agni-forge/blob/main/specs/index.md) - The specs of `ks-forge`, a fast, private terminal for macOS and Windows.

# Shared code

* [ks-utility](https://github.com/kslabs-apps/ks-utility/blob/main/specs/index.md) - The specs of `ks-utility`, the generic utilities every app depends on.
* [Download counts per release, platform and app](download-counts.md) - Owner's request of 2026-11-30: count how often each release file is downloaded, per platform, per release and per app, from GitHub's own release counters, with no tracking inside any app.
