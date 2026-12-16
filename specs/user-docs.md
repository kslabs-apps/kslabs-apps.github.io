---
type: Policy
title: User documentation in English and Hindi
description: "Every KS-Suite app keeps a user guide in English and Hindi on its main branch, saying what the app does, how to install and set it up on each platform, and how to use it."
tags: [policy, documentation, readme, hindi, languages]
---

# User documentation in English and Hindi

**Status:** in force (owner, 2026-12-06: "All the apps have proper documentation in both English as well as Hindi, so that it is easy to know what the app does, how to set it up, and all those things."). Made by Claude Opus 5.5 · medium, 2026-12-06, in the KS-Suite orchestrator session.

## The rule

Every app repository has, on `main`, a user guide in two files: `README.md` (English) and `README.hi.md` (Hindi). Each starts with a link to the other. The developer details move below the user guide or into `docs/`.

## What the guide covers

1. **What the app does,** in two or three sentences, with one screenshot.
2. **Platforms,** with the version and any Beta label.
3. **Download and install,** per platform, from the GitHub release:
   - checking `SHA256SUMS`
   - what macOS and Windows say for an unsigned app (Gatekeeper, SmartScreen) and the safe steps through it
   - the Android and Google TV install
4. **First-time setup,** for example: StreamFlix's server and pairing, or Download Manager's browser extension.
5. **Using it:** the main features, one short section each.
6. **Settings:** language, theme, updates, and anything app-specific.
7. **Privacy:** local-first, no analytics, ads or crash reporting. Say what data stays where.
8. **Troubleshooting:** the known issues and their fixes.
9. **Uninstall,** per platform, and where its data lives.

## How

- **Hindi:** the Hindi guide follows ks-utility's Hindi style guide and the shared terms catalogue (`specs/languages.md` in ks-utility). It's a real guide, not a machine dump.
- **Kept current:** a release that changes what a user sees updates both files in the same release pull request. The release checklist has the step, and the owner's approval covers it.
- **Short:** plain words; no internal IDs, ledger numbers or developer jargon in the user part.
- **Check:** proposed for ks-utility's `ks-suite-check`. Both files must exist on `main`, link to each other, and have the nine headings.

## When

The active apps (KS JaiPlayer, KS StreamFlix (to become KS HomeHub), KS Download Manager) add the guides in their next release, the joint release now being tested. Paused apps add them when they are next active.
