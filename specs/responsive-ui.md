---
type: Policy
title: Responsive interface on every screen
description: "Every screen of every KS-Suite app lays out correctly at any window or screen size, scale and text size its platform allows, with nothing cut off."
tags: [policy, ui, responsive, layout, desktop, mobile, tv]
---

# Responsive interface on every screen

**Status:** in force (owner, 2026-12-06: "Make it so that it works on every screen. The design, the UI design has to be responsive in nature."). Made by Claude Opus 5.5 · medium, 2026-12-06, in the KS-Suite orchestrator session. It came from JaiPlayer's Windows window coming back cropped after full screen (JP-014).

## The rule

Every screen of every app works at every size its platform allows. Nothing is cut off or pushed off-screen: content reflows, wraps, collapses or scrolls, and every control stays reachable.

| Platform | Sizes it must handle |
|---|---|
| Desktop (Mac, Windows) | from the app's minimum window size to maximised, full screen and 4K; scaling 100–200%; moving between monitors |
| Android | phone portrait and landscape, foldables, tablets, split screen; font scale up to 200% |
| Google TV | 32 to 100 inch, safe area kept ([TV screen sizes](testing.md#tv-screen-sizes)) |
| Chrome extension | the popup and options page at their smallest and largest sizes |

## How

- **Width classes:** compact under 600 dp, medium 600–840 dp, expanded over 840 dp. Compose uses window size classes; the Tauri apps use matching CSS breakpoints and relative units.
- **Desktop windows:** every app sets a minimum window size. It restores the window's size and position exactly after full screen, maximise and restart, clamped to the visible screen when a monitor is gone.
- **Text:** layouts allow for longer Hindi labels and large font scales, so text wraps or ellipsises instead of clipping.
- **Tests:** each app's interface tests lay out its main screens at one compact, one medium and one expanded size, and at 200% scale, and check that nothing is cut off. Device tests ([testing](testing.md)) include a resize or rotate step.
- **Shared helpers:** generic pieces, such as width classes, window-state restore and size-test helpers, move to `ks-utility` once a second app needs them. How to use them is kept as a skill ([reusable skills](reusable-skills.md)).

## When

New screens follow this rule from now on. A screen a session changes is made responsive in the same work. All other existing screens are fixed as each app is next active, starting with KS JaiPlayer (JP-014).
