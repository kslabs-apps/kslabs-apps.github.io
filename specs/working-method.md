---
type: Policy
title: Working method
description: One development group at a time, one session per repository with handoffs between them, how findings become rules, token-efficient sessions and checkpoints.
tags: [policy, process, sessions, knowledge, graphify]
---

# Working method

Owner's rules (2026-11-27, group and sessions 2026-11-28), for every Claude session in the suite.

## One development group at a time

- Only the **active group** (in [Progress](progress.md)) is developed, tested or released: `ks-utility`, `ks-jaiplayer` and `ks-streamflix`. Every other app is paused: not started, inspected, refactored, built or released without the owner's explicit instruction. No suite-wide audits.
- Group members may work independently when their tasks do not conflict, duplicate functionality or waste usage, unless [Progress](progress.md#active-group) sets an execution order, as it does for now (JaiPlayer first; StreamFlix in two phases, the second waiting for JaiPlayer's playback module tag). No duplicate playback engines or shared utilities.
- A ks-utility change made for the group is recorded in [Progress](progress.md) for the apps that adopt it later, when each becomes active. Paused apps are not developed, rebuilt or released meanwhile. The one exception is ks-utility's automatic move (owner's decision, 2026-11-27): its bump workflow may still push a tested `chore: move ks-utility` commit to a paused app's `dev`; it never releases anything, and the app adopts the rest when it becomes active.
- **Completion gate:** no next app or group starts until the ks-utility work the group needs is released; JaiPlayer's and StreamFlix's approved plans are tested, approved and released; the shared playback integration is validated; the docs are updated; reusable findings are evaluated ([Findings to rules](#findings-to-rules)); and no release blocker remains. Then the sessions give one consolidated report and wait for the owner, who picks what comes next.

## Sessions and ownership

- **The orchestrator session** (owner, 2026-11-29: the only session on Opus 5.5 · medium; it replaces Claude Chat): drafts every spec, plan and architecture decision, and does reviews and rule proposals. It commits to no repository: it sends the files to the owning session.
- **Repository sessions** (Sonnet 5.5 · medium) implement, test, fix and commit. They commit the orchestrator's spec files unchanged, except for link fixes, and send spec or architecture questions to the orchestrator instead of drafting them. Progress checkpoints, test results and other records of their own work remain theirs to write.
- **One Claude Code session per repository:** `ks-suite` (the parent: central architecture, governance, standards, dependency coordination and cross-repository decisions; idle unless needed), `ks-utility` (shared utilities), `ks-jaiplayer`, `ks-streamflix`. An app session owns its repository's code, tests, docs, builds, pull requests and releases. Only the owning session changes, builds, tests, commits or releases its repository, with no bypass through subagents, scripts, MCP tools or the GitHub API.
- Reading another repository is allowed only when needed, targeted and read-only; prefer its specs and contracts.
- **Models (owner, 2026-11-29):** Sonnet Medium for repository sessions; Opus Medium for the orchestrator's specs and architecture, and for security and hard investigations. The owner selects model and effort; a session may recommend escalation, never switch.

### Antigravity orchestrator & repo-scoped subagents (owner, 2026-12-13)

- **Pinned main orchestrator (`KS Suite Orchestrator Session`):** serves as the single permanent hub for coordinating all active and future work across the suite, relaying cross-repository changes, driving real-device verification (Mac, Pixel, test Google TV, and the Windows test laptop via the Windows SSH harness / Session 1 screenshots / Remote Desktop), and writing suite checkpoints.
- **Repo-scoped subagents (default for implementation & relay):** the orchestrator spawns dedicated repo-scoped subagents — one for `ks-utility` and one per active app — so they report back automatically and receive direct relay messages without cluttering the sidebar. Strict **one-writer-per-repo** lock: never run two writers against the same repository simultaneously.
- **Standalone sidebar sessions (rare):** used only when the owner explicitly wants to chat directly inside a feature's planning thread.
- **Session cleanup & checkpoint rule:**
  - **Orchestrator subagents:** terminated once their work is complete, reported back, and checkpointed (logs remain preserved automatically).
  - **Standalone sidebar sessions:** archived (hidden from sidebar, transcript preserved) once their work is finished and checkpointed; permanently deleted only if aborted/throwaway or after the release is stable in production.
  - **Main `KS Suite Orchestrator Session`:** never deleted; before compacting (`/compact`), every completed change, decision, and screenshot checkpoint must be recorded in `KS-Suite` (`specs/progress.md`, `specs/log.md`) and `ks-suite-private` (`decisions.md`, `registry.md`, `architecture.md` via `architecture.mjs save`).
- **"neon" (owner, 2026-12-14):** "neon" is the owner's name for this orchestration session (`KS Suite Orchestrator Session` in Antigravity). Other sessions take their instructions from it and read the latest commits before working.
- **Claude as fallback (owner, 2026-12-14):** when Antigravity has reached its limit or its tokens are used up, the owner starts Claude to finish the tasks neon assigned. Claude first reads the latest commits (`KS-Suite`, `ks-utility`, the app's repository, `ks-suite-private`) and the progress checkpoints, confirms that neon and its subagents are no longer writing to the repository (one writer per repository), and records a checkpoint so neon can resume from it. Running out of quota never moves the writer role by itself: the session that ran out stops, checkpoints and notifies, and the owner names the next writer ([Live handoff state](handoff.md)). The [release cycle](release-cycle.md) and its approvals are unchanged.

## Autonomous execution

Owner's standard (2026-11-29). Approve once, implement everything approved, test and fix automatically, deliver one complete DEV candidate, accept it by hand, release by approved automation ([Release cycle](release-cycle.md#dev-test-approval-production)).

- Once the spec, plan and acceptance criteria are approved, the owning session does the whole scope without asking again about features, routine decisions, required refactoring, bug fixes, tests, in-scope performance work, DEV builds, pull request updates or CI fixes. It adds nothing unrelated.
- **Test-fix loop:** find the root cause, fix it, add a regression test, validate, update the pull request, retry. An identical failed attempt is not repeated: change the approach or recommend a stronger model. Errors are never suppressed, tests removed or criteria weakened to pass.
- **Genuine blockers only** go to the owner: an ambiguous spec; an architecture change; a security, privacy or licence decision; a paid service; a destructive data change; missing credentials, permissions or hardware; an unresolved cross-repository conflict; an important performance trade-off; a criterion that cannot be met. Report the blocker, evidence, options, recommendation and impact, and carry on with unrelated approved work.

## Build and test in rounds (owner, 2026-12-01 and 2026-12-02)

- Every fix and feature of a round goes into **one** build: ks-utility sends one commit with all its changes, each app pins it once, adds its own changes, and makes one DEV build. Nothing is built one by one.
- Each round is tested in full on the Android phone emulator, the Google TV emulators (55 inch in full, then the other sizes in [Testing](testing.md)) and the real Mac. Every bug found is collected in one list; all are fixed together in the next round's build.
- Rounds repeat until the emulators and the Mac show no bugs. Only then is the owner told the builds are ready for the real Pixel, TV and Mac; findings there start another round the same way.
- The orchestrator keeps the round's list (which fix, which repository, status) and gives each app the emulators in turn.

## Handoffs

A need in another repository is written as a handoff, and the requesting session waits for the owning session. A handoff states: source, target, responsible session, requirement, reason and evidence, expected interface or behaviour, acceptance criteria, dependency or version, blockers, and next action. Open handoffs are listed in [Progress](progress.md#open-handoffs).

## Architecture handoffs

The suite architecture lives in the private repository `kumasumit/ks-suite-private` (owner, 2026-11-29), cloned as `ks-suite-private/` next to `KS-Suite/`: `architecture.md`, its generated `architecture.png`, `decisions.md` and one folder per repository in `apps/`. It is never committed to ks-suite or copied into a public repository, pull request, CI log or artifact, and holds no credentials or keys. Only the KS-Suite session edits it, except that each app session saves its own approved design files in `apps/<its repo>/` (below); app sessions send handoffs for everything else and may read it. It is owned by the KS-Suite session; each app session owns its detailed docs. A handoff for it states: repository, change, status (one of the page's labels), evidence (commit, pull request or release) and the docs updated. The orchestrator drafts the page, diagram and decision changes; the KS-Suite session commits those files (decision history: entries are added, never rewritten), renders the PNG and runs `node scripts/architecture.mjs save "<what changed>"` (commits only `architecture.md` and `architecture.png`; any other file is named after `--`, see "Saving to the private repository" below): render, check, a commit pushed to the private repository (only while GitHub reports it private) and a verified snapshot in `~/KS-Suite-backups/ks-private/` (a local pre-commit hook from `scripts/install-hooks.sh` also runs `check` and blocks committing the folder). Only public process docs are committed. Routine syncing within an approved spec needs no owner approval; a material architecture change outside one does.

**Approved design files go to the private repository too** (owner, 2026-12-04: "only approved ones go to the ks-suite-private repo"). A Claude artifact (an architecture review, progress review, benchmark or status page), an architecture or review image, or a mockup is saved in `ks-suite-private` **only once the owner approves it**, and never in a public repository. Drafts, superseded versions and anything not approved stay only on claude.ai or in a session's scratchpad, and are not saved.

- **Where:** `apps/<repo>/` for one repository's files (mockups in `apps/<repo>/mockups/<topic>/`, reviews in `apps/<repo>/reviews/`), and `suite/` for suite-wide ones (status pages, suite reviews).
- **What is saved:** the files themselves, complete in the folder, plus a `README.md` giving the title, the date, who approved it and when, and the decision it belongs to (`D…` in `decisions.md`). **No claude.ai links** (owner, 2026-12-04): the saved files are the record, so they must show everything on their own. An artifact is saved as its HTML (and data files). A Design artifact is saved as its files and a PNG of each screen.
- **When:** as soon as the owner approves it, in words naming it. A later approved version adds files next to the earlier ones, which stay.
- **Who:** each app's session saves its own approved mockups and architecture (reviews, diagrams) in `apps/<its repo>/`, and touches no other folder (owner, 2026-12-04: "each app saves its own architecture and mockups"). The KS-Suite session saves the suite-wide ones (`suite/`, `architecture.md` and its image, `decisions.md`), runs `node scripts/architecture.mjs save "<what changed>"` for those files after an app session's commit, and keeps the private repository's checks green. App repositories keep only a pointer (`see ks-suite-private: apps/<repo>/mockups/<topic>`), never the images.
- **Saving to the private repository: `save` commits only the paths it is given** (AST-010, 2026-12-14). `node scripts/architecture.mjs save "<message>" [-- <path>...]` stages and commits exactly those repository-relative paths (default `architecture.md` and `architecture.png`) with `git commit --only`, so another session's drafts, evidence and half-finished edits are never swept in. Each session names its own paths: the KS-Suite session `-- decisions.md registry.md suite/`, an app session `-- apps/<its repo>/`, the downloads snapshot `-- downloads/` (the daily `downloads.mjs --snapshot` job). Before it changes anything it refuses if any other file is already staged (another session's work; the index is left as it was), fetches and fast-forwards `main` (it refuses when local and remote `main` have diverged), and afterwards lists the other uncommitted files it left alone. It pushes only when the repository is PRIVATE on GitHub, HEAD is `main` and local `main` is `origin/main` plus exactly this run's one commit, and never when the run committed nothing; otherwise it prints the exact `git push` command to review and run. Regression tests: `scripts/architecture.test.mjs`.
- Mockups already in a public app repository (ks-tv-launcher's `docs/mockups/`) move to the private repository when that app is next active, and are then removed from the public repository.

## Findings to rules

The owning session documents a finding, with evidence and measurements, in its own repository. The orchestrator classifies it (app, platform, shared module or suite) and proposes a rule only for a verified benefit. After the owner's approval the ks-suite session records it. Other apps adopt it when they become active, never by an automatic rebuild.

## Significant features

The orchestrator writes the spec and plan; the owning session commits them, implements, tests and documents the work; the orchestrator reviews deviations; then the [release cycle](release-cycle.md) applies unchanged. A documented investigation is not repeated without new evidence.

## Knowledge and context

Knowledge management exists to cut effort and tokens; it is never a project of its own (owner, 2026-11-27). Markdown in `specs/` first; nothing else is added unless it measurably saves work.


- **Where knowledge lives:** suite rules in KS-Suite `specs/` (start at its [index](index.md)); each app's architecture, storage, platforms, tests, decisions, known issues and progress in that app's own `specs/` (its `index.md`, and a `progress.md`). No second documentation tree; facts are written once and linked.
- **Code navigation:** targeted search (`grep`, file names) by default. Graphify is optional: used only in a repository where it has been checked to work and to actually save tokens there; otherwise it is not maintained or required. No full-repository scans, no paid or cloud graph services.
- **Source of truth:** the code, configuration and test results. A spec or graph that may be stale is checked against them.

## A session's start

1. Read the root `CLAUDE.md` and this repository's `specs/index.md`.
2. Read [Progress](progress.md): the active group, its last checkpoint and open handoffs.
3. Read this repository's `specs/index.md` and `progress.md`.
4. Find the files for the task with a targeted search (or graphify where it is proven useful), and read only those.
5. Continue from the recorded next action.

## Checkpoints

Before a session ends, and at every approval gate, its repository's `progress.md` (and its row in [Progress](progress.md)) records: phase, work done, pending tasks, decisions, files changed, commit, test results, DEV build links, pull request, blockers and the exact next action.

Every session commits and pushes to `dev` after each finished step whose tests pass, not only at the end of a session, so completed work is never lost. Work that is unfinished when a session must stop is recorded in `progress.md` as unfinished. Never commit while a test fails.

## Economy

Parallel tasks, builds and tests where safe; incremental builds and caches; reused fixtures and scripts; automated results, release notes and test summaries; deterministic scripts before model work; bottlenecks measured before they are optimized; Actions quotas checked before automation is added; local emulators and devices; nothing paid. Incremental changes over rewrites; no re-reading unchanged files; short reports; targeted builds and tests while developing, full validation before a DEV build or release; few GitHub Actions runs (watch with `gh run watch --interval 60`, the account's API limit is shared). Local scripts for repetitive work; logs filtered locally; no large logs, binaries or generated files in context; no unneeded web searches, MCP calls or polling; no new paid API, subscription or service without the owner's approval. Never skip security, migration, regression or release checks to save tokens.
