---
type: Plan
title: Live Handoff State
description: Live relay state: one writer per repository (provider and session label), who holds each device, the rules for an explicit transfer, and the queue.
tags: [handoff, relay, lock, state]
---

# Live Handoff State

> Overwrite this file on every sprint boundary, subagent launch/completion, `/compact`, or quota stop. Always run `node scripts/suite-status.mjs --devices` first to verify ground truth in <2 s; its ahead/behind counts are only as fresh as the last fetch (add `--fetch` for a current reading).

The record of who may write is the table below, nothing else. It is per repository, names the provider **and** the session, and changes only by an explicit transfer (next section). A session that is not the writer of a repository is read-only there. The private review record (`ks-suite-private/astra-architect-review.md`) is kept by the single writer of `ks-suite-private`; the independent reviewer may write only that record, under its standing permission, and nothing else.

## Sprint 30 December 2026 to 3 January 2027 (newest, read this first)

The owner named Claude Code as builder and coordinator, Neon as architect and reviewer. Live state with worktrees, branches and commits: `../ks-suite-private/neon-specs/status-board.md`; rules: `../ks-suite-private/neon-specs/sprint-2026-12-30-rules.md`. The tables below are of 18 December. When Claude's quota ends, Neon takes over from the commits on that board. Merges, tags, releases and new repositories need the owner's own yes.

## Writer locks (per repository)

Times are IST from `date`. A row is `none` when nobody holds the repository; the checkpoint link says where its last holder stopped. "Head" is `origin/dev` (`origin/main` for `ks-suite-private`) when the row was written, not necessarily where the writer started: a writer records its own base SHA in its row when it takes the repository. Unknown is written as `unknown`, never guessed.

| Repository | Writer: provider and session | Since (IST) | Base / head SHA | Checkpoint |
|---|---|---|---|---|
| root (`kslabs-apps/kslabs-apps.github.io`) | claude (Claude Code): workspace root; `site/` is Neon's (Hydrogen worker, `c242e42` pushed with the owner's approval) until the D67 manifest hook | 2026-12-18 07:55 | `c242e42` / `origin/main` | this file |
| `ks-suite-private` | claude (Claude Code): decisions D64–D67, handover | 2026-12-18 07:55 | see `origin/main` | `handover/evening-20261218.md` |
| `ks-utility` | claude (Claude Code): `v0.32.2`; next: D67 shared in-app updater (after Griha Hub and Karya Code) | 2026-12-18 07:55 | `713bf0e` / `origin/main` | `CHANGELOG.md` |
| `ks-zipextractor` | claude (Claude Code): Potli Zip 1.2.1 released | 2026-12-18 07:55 | `4b7ddb6` / `origin/main` | `specs/progress.md` |
| `ks-jaiplayer` | claude (Claude Code): JaiPlayer 1.17.1 released (all four platforms) | 2026-12-18 07:55 | `f6d99e5` / `origin/main` | `specs/progress.md` |
| `ks-forge` | claude (Claude Code): Agni Forge 0.6.1 released (FG-038 settings echo fixed) | 2026-12-18 07:55 | `6897531` / `origin/main` | `specs/progress.md` |
| `ks-download-manager` | claude (Claude Code): Garuda Downloader 0.7.0 released (DM-031 self-test retry) | 2026-12-18 07:55 | `0c451ab` / `origin/main` | `specs/progress.md` |
| `ks-streamflix` | claude (Claude Code): Griha Hub 1.12.0 NOT released: Windows server self-test froze 4/32 at `u3.window` (Direct3DRedrawer exception); Pixel/TV rounds under the new names open. Fix tonight, target Saturday morning | 2026-12-18 07:55 | `c114ae5` / `origin/main` | `specs/progress.md` |
| `ks-expense-manager` | claude (Claude Code): Dhan Khata 0.6.0 released | 2026-12-18 07:55 | `26990de` / `origin/main` | `specs/progress.md` |
| `ks-ludo` | claude (Claude Code): Pachisi Ludo 1.1.0 released (sounds, hiss, celebrations); 1.2.0 gets the D67 updater | 2026-12-18 07:55 | `fe7e915` / `origin/main` | `specs/progress.md` |
| `ks-code` | claude (Claude Code): Karya Code, top weekend priority (plan-v1 Phase 1 from tonight); `feat/encrypted-ledger` local only | 2026-12-18 07:55 | `59a29ba` / `origin/main` | `specs/progress.md` |
| `ks-vault` | claude (Claude Code): Kavach Vault 1.5.0 released (`android-v1.5.0`) | 2026-12-18 07:55 | `978571b` / `origin/main` | `specs/progress.md` |
| `ks-beam`, `ks-tv-launcher` | none: paused (D40); snapshots are `kslabs-apps/kiran-beam` and `kslabs-apps/sushma-tv` | 2026-12-16 | first snapshot commit | D60 |

**2026-12-18 morning:** seven of the eight active apps are public (Pachisi Ludo 1.1.0, Dhan Khata 0.6.0, Potli Zip 1.2.1, JaiPlayer 1.17.1, Kavach Vault 1.5.0, Agni Forge 0.6.1, Garuda Downloader 0.7.0) and installed as production apps on the Mac, Windows laptop, Pixel and Google TV; Griha Hub 1.12.0 is the eighth. Every later release goes to the devices through the app's own in-app update.

Local clones moved by the owner at 07:24 on 2026-12-15 to `Projects/KS Project/` (KS-Suite with the apps and ks-utility inside, ks-suite-private beside it); recloned from GitHub at 07:30.

**Cutover, 2026-12-16 (D60):** the folders `ks-*/` here are clones of one-commit snapshots in `kslabs-apps`; `dev` goes away as each app's Phase 2 work is merged to `main` (D53). This root moved too: its old `.git` is `../KS-Suite-old/ks-suite.git`. The old clones are in `../KS-Suite-old/` (read-only, keep). Never push to the old `kumasumit/ks-*` app repositories. Actions is off in each new app repository until its Mac jobs on push are gone.

**Takeover (owner, 2026-12-16):** when the Claude session reaches its usage limit, Neon High continues from its last commits. The owner named Neon for this in chat, so it is the explicit transfer the rules below ask for; no row needs to change first. Start with `ks-suite-private/handover-ks-labs.md`. While the Claude session works, it stays the only writer.

## Devices (exclusive use)

A device used by a test round has one holder at a time. A session takes a device only when its row says `free` or the holder hands it over, and records what it leaves on it (its `aiDevTest` files, installed DEV apps) when it gives it back. Addresses, host names and installed versions are private: `ks-suite-private/devices.md`.

| Device | Holder: provider and session | Since (IST) | Until (IST) | Left on it |
|---|---|---|---|---|
| Windows laptop | free | 2026-12-18 07:55 | n/a | Production: JaiPlayer 1.17.1, Potli Zip 1.2.1, Agni Forge 0.6.1, Garuda Downloader 0.7.0. Old KS apps uninstalled (their shared data kept); `%APPDATA%\KS StreamFlix` kept until Griha Hub migrates. Scripts/logs in `C:\ks-windows-test\` |
| Google TV | free | 2026-12-18 07:55 | n/a | Production: JaiPlayer 1.17.1. Old `com.ks.streamflix` 1.10.0 and `com.ks.tvlauncher` 0.8.1 kept (owner) until Griha Hub / Sushma TV replace them. `/sdcard/aiDevTest` removed |
| Pixel | free | 2026-12-18 07:55 | n/a | Production: JaiPlayer 1.17.1, Pachisi Ludo 1.1.0, Dhan Khata 0.6.0, Kavach Vault 1.5.0. No DEV apps; `/sdcard/aiDevTest` removed |
| Mac | shared; DEV apps only in `~/Applications/aiDevTest` | n/a | n/a | Production in `/Applications`: JaiPlayer 1.17.1, Potli Zip 1.2.1, Agni Forge 0.6.1, Garuda Downloader 0.7.0. Old StreamFlix login item and old caches in the Bin (`ks-old-leftovers-20261218`); `KS StreamFlix` data kept until Griha Hub migrates |

## Transfer of the writer role (owner, 2026-12-14)

The writer table is the only signal. A role moves **only by an explicit transfer**. Inactivity, a silent session and quota exhaustion are never a transfer.

1. **Handing over:** the writer finishes or stops in-flight work, commits and pushes what passes its checks, writes a checkpoint (last completed step, exact revision, uncommitted work and where it is, next command or decision, evidence, devices held) in this file or the repository's `specs/progress.md`, then sets its row to `none` with the checkpoint link and the time (a row that is `none` has a checkpoint and nobody holds it; a quota stop is not that, see step 3).
2. **Taking over:** only from a row that reads `none` with a checkpoint (never from `awaiting owner`), or when the owner names the new writer in chat. The new writer reads this file and the latest commits, runs `node scripts/suite-status.mjs --devices`, checks the checkpoint against the checkout, then sets the row to its own provider and session label, the time from `date` and its base SHA, and continues the queue. If the checkpoint and the checkout disagree it stops and tells the owner. Until then it is read-only.
3. **Quota exhaustion (owner, 2026-12-14, D43):** a session that runs out of quota stops, writes its checkpoint here, and notifies the owner. Its row **keeps the session as holder** and its Since cell reads `awaiting owner (quota stop <time>)`: the row is never set to `none`, because that is an invitation for step 2. There is no automatic takeover: the owner names the next writer (then step 2 applies), or says to release the row.
4. Never two writers in one repository. A subagent works only in the one repository it was given, and its row names it.

## Active Queue

The queue of 2026-12-14 is finished or moved (its text is in this file's git history). Current work, in order: `ks-suite-private/handover-ks-labs.md` (state, what waits for whom, open app work), then the directives in `ks-suite-private/architect-queue.md`. On hold: `ks-suite-private/plan-tier1-linux.md`.

## Standardized Wrappers (never re-invent commands)
- Suite ground truth: `node scripts/suite-status.mjs [--devices] [--json] [--fetch] [--strict]` (`--fetch` makes ahead/behind current, otherwise they show their fetch age; `--strict` fails on a pin that is not ok or dev-pin: `specs/cross-repo.md`, "Reading an app's pin")
- GitHub CLI (always the owner's `kumasumit` login, also for `kslabs-apps`): `scripts/gh-ks.sh <repo> <args...>`
- Windows 11 (the test laptop): `node scripts/win-test.mjs <doctor|push|install-msi|uninstall-msi|run-ui-task> ...` (`run-ui-task` exits 0 only for the current run's PASS; contract in `specs/testing.md`)
- Mac DEV `.dmg` install (`~/Applications/aiDevTest/`): `scripts/install-dev-mac.sh <dmg>` (stages and verifies first, restores the old app on failure, refuses a running app and symlinks)
- ADB TV + mDNS Pixel connect: `scripts/adb-devices.sh`
- Private registry/diagrams commit+backup: `node scripts/architecture.mjs save "<msg>" [-- <paths>]` (run from `KS-Suite/`; commits only the paths named, default `architecture.md` and `architecture.png`; `specs/working-method.md`, "Saving to the private repository")

## Devices & Pending Owner Gates
- Device details (addresses, host names, what is installed where): `ks-suite-private/devices.md` (private). Who holds a device now: the Devices table above.
- **Owner gates pending:** the `ks-utility` sprint tag; org secrets on `kslabs-apps` (before Phase 1 releases). D61 is approved.
