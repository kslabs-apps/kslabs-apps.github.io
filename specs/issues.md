---
type: Reference
title: Issues
description: KS-Suite's issue ledger: process and suite-wide issues, each with its ID, when it was found, its status and the check or test that keeps it fixed.
tags: [issues, regression, process]
---

# Issues

The rules are in [Issue tracking and regression tests](issue-tracking.md). IDs use the prefix `KS`. Newest first.

| ID | Found | Platform | Issue | Status | Fixed in | Test |
|---|---|---|---|---|---|---|
| KS-004 | 2027-01-02 --:-- | site | Sushma TV was missing from the store's Google TV list: an app without a release was left out instead of shown as "Coming soon" | fixed | the store pages (`render-static.mjs`) | `scripts/store-pages.test.mjs` "each device lists all of its apps" and `scripts/site-browser-check.mjs` |
| KS-003 | 2026-12-04 --:-- | process | Two sessions and the owner tested on the same TV and Pixel at once and collided | manual | process lesson, [progress](progress.md) (63e3957) | manual: one device, one tester at a time; no code can see who holds a device |
| KS-002 | 2026-12-04 --:-- | process | The "Protect release tags" ruleset blocked deleting the four JaiPlayer `*-v1.15.0` platform tags, so they stay unreleased on `e5da91d` | open | | manual: the ruleset is deliberate (tags are never moved or deleted); a mistaken tag gets a new tag |
| KS-001 | 2026-12-04 --:-- | process | Release tags pushed more than three at once started no workflow (JaiPlayer 1.15.0 platform tags) | manual | process lesson, [progress](progress.md) (63e3957) | manual: push release tags one at a time; GitHub's limit is outside our code |
