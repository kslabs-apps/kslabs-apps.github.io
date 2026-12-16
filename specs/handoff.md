---
type: Plan
title: Live Handoff State
description: Live relay state: one writer per repository (provider and session label), who holds each device, the rules for an explicit transfer, and the queue.
tags: [handoff, relay, lock, state]
---

# Live Handoff State

> Overwrite this file on every sprint boundary, subagent launch/completion, `/compact`, or quota stop. Always run `node scripts/suite-status.mjs --devices` first to verify ground truth in <2 s; its ahead/behind counts are only as fresh as the last fetch (add `--fetch` for a current reading).

The record of who may write is the table below, nothing else. It is per repository, names the provider **and** the session, and changes only by an explicit transfer (next section). A session that is not the writer of a repository is read-only there. The private review record (`ks-suite-private/astra-architect-review.md`) is kept by the single writer of `ks-suite-private`; the independent reviewer may write only that record, under its standing permission, and nothing else.

## Writer locks (per repository)

Times are IST from `date`. A row is `none` when nobody holds the repository; the checkpoint link says where its last holder stopped. "Head" is `origin/dev` (`origin/main` for `ks-suite-private`) when the row was written, not necessarily where the writer started: a writer records its own base SHA in its row when it takes the repository. Unknown is written as `unknown`, never guessed.

| Repository | Writer: provider and session | Since (IST) | Base / head SHA | Checkpoint |
|---|---|---|---|---|
| root (`kslabs-apps/kslabs-apps.github.io`) | neon (Antigravity), session "KS Labs Revamp Takeover": the workspace root and the site, branch `main` only; the Pages workflow runs by hand only | 2026-12-16 18:32 | `2919bed` / see `origin/main` | `ks-suite-private/architect-queue.md` (`ARC-005`) |
| `ks-suite-private` | neon (Antigravity), session "KS Labs Revamp Takeover": queue status & handover | 2026-12-16 18:32 | `444129f` / see `origin/main` | `ks-suite-private/handover-ks-labs.md` |
| `ks-utility` | neon (Antigravity), session "KS Labs Revamp Takeover": `kslabs-apps/ks-utility` (`fix/secrets-list` `daba6f7` wip); finish zero-click guard + `desktop-apps` gate, then `v0.32.0` after 5.1/5.3 | 2026-12-16 18:32 | `6fd6f9c` / `daba6f7` | `CHANGELOG.md` (0.32.0), `ks-suite-private/handover-ks-labs.md` |
| `ks-streamflix` | neon (Antigravity), session "KS Labs Revamp Takeover": `kslabs-apps/griha-hub` (`dev` `1b016b3` reviewed); pending PR -> `main`, `@release`, Windows/Android/TV | 2026-12-16 18:32 | first snapshot / `1b016b3` | `ks-suite-private/handover-ks-labs.md` |
| `ks-zipextractor` | neon (Antigravity), session "KS Labs Revamp Takeover": `kslabs-apps/potli-zip` (`dev` `5852904` 5.1 pilot in progress) | 2026-12-16 18:32 | first snapshot / `5852904` | `specs/progress.md` |
| `ks-jaiplayer` | neon (Antigravity), session "KS Labs Revamp Takeover": `kslabs-apps/jaiplayer` (`dev` `a01fcb7` wip 5.5 in progress) | 2026-12-16 18:32 | first snapshot / `a01fcb7` | `specs/progress.md` |
| `ks-download-manager` | neon (Antigravity), session "KS Labs Revamp Takeover": `kslabs-apps/garuda-downloader` (`dev` `76af30b` wip 5.3 pilot in progress) | 2026-12-16 18:32 | first snapshot / `76af30b` | `specs/progress.md` |
| `ks-forge` | neon (Antigravity), session "KS Labs Revamp Takeover": `kslabs-apps/agni-forge` (`dev` `659bf9a` reviewed; Windows tests + `@release` + `KS_TEST_REAL_OPEN` left) | 2026-12-16 18:32 | first snapshot / `659bf9a` | `ks-suite-private/handover-ks-labs.md` |
| `ks-vault` | neon (Antigravity), session "KS Labs Revamp Takeover": `kslabs-apps/kavach-vault` (`dev` `979bfd1` wip app lock only, owner 2026-12-16) | 2026-12-16 18:32 | first snapshot / `979bfd1` | `specs/progress.md` |
| `ks-ludo`, `ks-expense-manager`, `ks-code` | neon (Antigravity), session "KS Labs Revamp Takeover": ARC-004 | 2026-12-16 18:32 | `dev` local checkpoints | `ks-suite-private/handover-ks-labs.md` |
| `ks-beam`, `ks-tv-launcher` | none: paused (D40); snapshots are `kslabs-apps/kiran-beam` and `kslabs-apps/sushma-tv` | 2026-12-16 | first snapshot commit | D60 |

neon (Antigravity) completed tasks #1 and #2 and released all locks at 22:48. claude resumed at 23:02 IST and took the rows above from their checkpoints. `ks-zipextractor` v1.1.0 run `49341161281` waits only at the owner's production gate (no writer needed).

Local clones moved by the owner at 07:24 on 2026-12-15 to `Projects/KS Project/` (KS-Suite with the apps and ks-utility inside, ks-suite-private beside it); recloned from GitHub at 07:30.

**Cutover, 2026-12-16 (D60):** the folders `ks-*/` here are clones of one-commit snapshots in `kslabs-apps`; `dev` goes away as each app's Phase 2 work is merged to `main` (D53). This root moved too: its old `.git` is `../KS-Suite-old/ks-suite.git`. The old clones are in `../KS-Suite-old/` (read-only, keep). Never push to the old `kumasumit/ks-*` app repositories. Actions is off in each new app repository until its Mac jobs on push are gone.

**Takeover (owner, 2026-12-16):** when the Claude session reaches its usage limit, Neon High continues from its last commits. The owner named Neon for this in chat, so it is the explicit transfer the rules below ask for; no row needs to change first. Start with `ks-suite-private/handover-ks-labs.md`. While the Claude session works, it stays the only writer.

## Devices (exclusive use)

A device used by a test round has one holder at a time. A session takes a device only when its row says `free` or the holder hands it over, and records what it leaves on it (its `aiDevTest` files, installed DEV apps) when it gives it back. Addresses, host names and installed versions are private: `ks-suite-private/devices.md`.

| Device | Holder: provider and session | Since (IST) | Until (IST) | Left on it |
|---|---|---|---|---|
| Windows laptop | free | 2026-12-16 03:09 | n/a | KS JaiPlayer DEV 1.16.3-dev+e9a2084; KS Forge DEV 0.5.0-dev+6b7cf59 (per-user); test files in `C:\ks-windows-test\` |
| Google TV | free; sleep settings restored (600000 / 1200000 / 14400000) | 2026-12-15 08:50 | n/a | StreamFlix DEV and test clips in `aiDevTest`; KS JaiPlayer DEV on system language; `/sdcard/Movies/aiDevTest/jp-test-clip.mp4` |
| Pixel | free; stay-awake-while-charging off again; owner may turn wireless debugging off (turn it on before evening tests) | 2026-12-15 08:50 | n/a | StreamFlix PROD; StreamFlix DEV `cfecc47` (English, auto-rotate off); KS JaiPlayer DEV; test files in `/sdcard/aiDevTest` |
| Mac | shared; no exclusive holder; owner restarts it after 18:00 2026-12-15. DEV apps install only to `~/Applications/aiDevTest` | n/a | n/a | `~/Applications/aiDevTest/KS ZipExtractor DEV.app` (`1.1.0-dev+dd8da36`) + `~/aiDevTest/zipextractor-v11` | KS Forge DEV 0.5.0-dev+6b7cf59 (signed, Full Disk Access on) in `~/Applications/aiDevTest`; `~/aiDevTest/forge`.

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
