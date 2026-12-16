---
type: Reference
title: Cross-repository relationships
description: How the KS-Suite apps link to each other through user-started Android intents, and the contract on each edge.
tags: [cross-repo, intents, contracts]
---

# Cross-repository relationships

The apps share **no runtime services**. Each one builds, ships, and works alone. Shared code is the generic utilities in [`ks-utility`](https://github.com/kslabs-apps/ks-utility), which every app takes as a dependency pinned to a version tag, and, as the one exception, another app's published reusable module ([App modules](#app-modules)).
Every link between them is an explicit Android intent that the user starts. Each link is listed below so that a change to one side can be checked against the other.

```mermaid
graph LR
    subgraph TV["📺 Android TV / Google TV"]
        L[ks-tv-launcher]
        S[ks-streamflix]
    end
    subgraph MP["🖥 Multi-platform"]
        J[ks-jaiplayer]
    end
    subgraph PH["📱 Android (offline)"]
        E[ks-expense-manager]
        V[ks-vault]
    end

    L -- "launches (package intent)" --> S
    L -- "launches (package intent)" --> J
    S -- "ACTION_VIEW video/* (optional handoff)" --> J
    L -. "subscriptions export (share intent, user-started)" .-> E
    V:::isolated

    classDef isolated stroke-dasharray: 4 4
```

## Edge contracts

| From → To | Mechanism | Contract | Fallback if target missing |
|---|---|---|---|
| `ks-tv-launcher` → `ks-streamflix`, `ks-jaiplayer` | `PackageManager.getLeanbackLaunchIntentForPackage` | Target package IDs `com.ks.streamflix`, `com.ks.jaiplayer` | Tile hidden |
| `ks-streamflix` → `ks-jaiplayer` playback module | Git submodule `ks-jaiplayer/`, `includeBuild`, `com.ks.jaiplayer:playback` | [App modules](#app-modules); version tag only (DEV builds may pin a `dev` commit) | — |
| `ks-streamflix` → `ks-jaiplayer` (app) | `ACTION_VIEW`, MIME `video/*`, explicit package, `EXTRA_TITLE` | JaiPlayer must keep its `ACTION_VIEW` intent filter, which accepts `http`/`https` stream links (JaiPlayer v1.0.4+): StreamFlix sends signed links that need no header, and plain http is allowed for the home server. StreamFlix shows the button only when the intent resolves | Built-in ExoPlayer |
| `ks-tv-launcher` ⇢ `ks-expense-manager` | `ACTION_SEND`, `text/csv` | Columns `name,amount_minor,currency,cycle,next_due` | Standard share sheet |
| `ks-vault` | none | **Isolated by design**: no outbound links and no network | — |
| `ks-download-manager` | none | Standalone: no links to other apps | — |
| `ks-utility` → Kotlin apps | Git submodule at `ks-utility/`, `includeBuild("ks-utility/kotlin")`, dependency `com.ks:utility` | Generic utilities only, standard library only, plain Kotlin/JVM; the app pins a version tag. The Gradle wiring is added when an app's Gradle build is created; `ks-tv-launcher` has not committed the submodule yet | — |
| `ks-utility` → `ks-download-manager` | Git dependencies in `package.json` and `src-tauri/Cargo.toml` | Root `package.json` exports `typescript/src/index.ts`; crate `ks-utility` in `rust/`; the app pins a version tag | — |

> When an edge contract changes, update this table and the `CLAUDE.md` files on **both** sides in the same release cycle.

## App modules

**Planned ([draft plan](plan-playback-library.md), awaiting the owner's approval); in force once ks-utility ships `playback-engine` and both apps are on it, this section becomes:** no app depends on another app's code; playback comes from ks-utility's `playback-engine` module, through the app's ordinary ks-utility pin. Until then the rule below applies to dependencies, but the engine itself is [owned by ks-utility](plan-playback-library.md#ownership-from-2026-11-29) since 2026-11-29: ks-jaiplayer's copy is frozen.

Owner's rule (2026-11-29): an app may depend on another app's **published reusable module**, never on the whole app. Today the only such module is `ks-jaiplayer`'s playback module (`com.ks.jaiplayer:playback`, with its FFmpeg decoder), used by `ks-streamflix`'s clients; its first tag is `playback-v1.0.0` (2026-11-29).

- **Pinned to a version tag only** (the module's own tag, for example `playback-vX.Y.Z`). A `dev` commit pin is allowed only in a DEV build, exactly as for ks-utility ([Trying ks-utility changes](#trying-ks-utility-changes-in-a-dev-build)); a branch pin never.
- **How it is added:** the module's repository as a git submodule, included with `includeBuild`, which offers only the module's projects. The submodule copy is never edited: the module's owner changes it, then the host moves its pin.
- **The contract** is the module's written API ([JaiPlayer playback contract](https://github.com/kslabs-apps/jaiplayer/blob/playback-v1.0.0/specs/playback-contract.md)); a breaking change is a new major version. The host owns its own screens and logic; the module knows nothing of the host.
- **Enforcement** belongs in ks-utility's `ks-suite-check` ([Progress](progress.md#open-handoffs)); until it ships, sessions follow this by process.

## The landing-page card
Every app repository keeps a `ks-suite.json` at its root: its card on the KS-Suite landing page (name, group, icon, platforms, stack, English and Hindi tagline). The Pages workflow here reads it from the default branch every 4 hours; adding the file to a new repository is all it takes to list the app. Format and rules: [Landing page](landing-page.md#the-app-card-ks-suitejson). When an app changes its platforms or description, it updates its own card.

## Changes across repositories

A change that spans repositories goes as coordinated, separate release pull requests, one per repository, each made by its owning session from a short [handoff](working-method.md#handoffs) contract that states the order and the versions. An investigation done by one session is not repeated by another.

## Shared code

`ks-utility` is a build-time dependency only: it adds no runtime link between apps. An app gets a change to it only when the app moves its pinned version tag (a pushed tag never moves), or, in a DEV build only, when it tries a ks-utility `dev` commit ([below](#trying-ks-utility-changes-in-a-dev-build)). Every app moves to each new tag the same day it is released (below), so `ks-utility` never changes the meaning or signature of a function that is in use. The mechanism is described in [ks-utility's usage spec](https://github.com/kslabs-apps/ks-utility/blob/main/specs/usage.md).

## Moving to a new ks-utility tag

Owner's rule (2026-11-27, replacing "before each release"): when ks-utility pushes a `vX.Y.Z` tag, every app moves to it the same day.

- **ks-utility tags when needed** (owner, 2026-12-14; the once-a-day limit of 2026-11-27 is removed). Each tag needs the owner's approval. `ks-suite-check` stays strict (the pin must be the newest tag), and an app release takes about 1.5 hours, so a tag during a running app release restarts it: avoid that, and collect related changes into one tag where it costs no waiting.

- **What moves:** the Kotlin apps' `ks-utility/` submodule; the Tauri apps' git tag in `package.json` and `src-tauri/Cargo.toml` and their lock files.
- **Shared workflows are called at `@release`** (2026-12-16, from ks-utility v0.32.0; `@main` before): every `uses: kslabs-apps/ks-utility/…` that reaches an app's `main` says `@release`. ks-utility develops on `main`, and its `release` branch moves only with a tag, so `@release` is always the newest ks-utility release; there are no workflow refs to move and no token that can change workflow files. `ks-suite-check` requires it; only a temporary pilot branch may call `@main` or a full commit SHA, so a shared-workflow change can be tried from one app before ks-utility tags it.
- **How:** its own commit, `chore: move ks-utility to vX.Y.Z`, tested as usual and pushed to `dev`. The move never starts a production release by itself: a new ks-utility version reaches users with the app's next approved release ([Release cycle](release-cycle.md#a-new-ks-utility-version)).
- **Automated:** each app has a small `.github/workflows/ks-utility-bump.yml` that calls ks-utility's bump workflow. It runs when ks-utility's tag push dispatches it (`repository_dispatch`) and once a day as a safety net. GitHub runs `repository_dispatch` and schedules only from the default branch, so an app's bump starts working once its caller is on `main`, after its next release. The bump pushes to `dev` only when the app's tests pass; when they fail it opens an issue and the owner is notified, and nothing is released while a test fails.
- **Checked:** `ks-suite-check` in the shared release workflows (ks-utility v0.15.0 and later) refuses to release an app whose pin is not the newest ks-utility tag.
- **Started by** ks-utility's `notify-apps.yml` on every tag push, using the `KS_APPS_DISPATCH_TOKEN` secret; each app's `ks-utility-bump.yml` follows the example in ks-utility's [release workflow spec](https://github.com/kslabs-apps/ks-utility/blob/main/specs/release-workflow.md).
- **Owner step:** one fine-grained GitHub token limited to the `kslabs-apps` repositories with "Contents: read and write" and nothing else (90 days; renew before it expires), stored as `KS_APPS_DISPATCH_TOKEN` in the environment `production` ([Versioning and signing](versioning-signing.md#production-secrets)), so ks-utility's tag push can dispatch the app bumps. Without it, the daily schedule still moves every app within a day.
- **All repositories (owner, 2026-12-14):** the token's repository access is "All repositories", so a new app repository receives tag notices from its first day. Before, it listed the repositories of 2026-11-27 only, and ks-zipextractor (created 2026-12-14) got a 403 for v0.29.0 (review finding AST-018). A new app still needs its own `ks-utility-bump.yml`.
- **No workflow token:** apps have no `KS_WORKFLOWS_TOKEN`; the bump moves only the code pin, with GitHub's own token.
- Rules carried by the new tag reach the app through this move ([Rule architecture](rule-architecture.md)).

## Trying ks-utility changes in a DEV build

Owner's rule (2026-11-28): every app follows the DEV process for ks-utility, so a ks-utility change is tested in a real app before it is tagged. KS JaiPlayer is the first app to use it. Built on ks-utility `dev` (`e43563e`, release pull request [kslabs-apps/ks-utility#1](https://github.com/kslabs-apps/ks-utility/pull/1)).

1. **ks-utility first, untagged.** A ks-utility change lands on ks-utility's `dev` without a tag.
2. **The active app tries it in its DEV build.** In its own commit on the app's `dev`, the app pins ks-utility at a commit on ks-utility's `dev` that is ahead of the newest tag. Kotlin apps: the `ks-utility/` submodule. Tauri apps: `ks-utility.git#<commit>` in `package.json` and `rev = "<commit>"` in `src-tauri/Cargo.toml`, with their lock files. The DEV build then runs with its shared-workflow callers at `@dev`.
3. **Checked.** `ks-suite-check` accepts that pin only in a DEV build (a manual run), and only for a commit on ks-utility's `dev` that is ahead of the newest tag; it then runs from ks-utility's `dev`. A production release still needs the newest ks-utility tag and `@release`: a commit pin fails a release, and a branch pin always fails.
4. **Approval, tag, move back.** After the owner has tested the DEV build, the owner approves ks-utility's release pull request (`dev` to `main`), ks-utility is tagged, and the app moves to the new tag and its callers back to `@release` before its own production release ([Release cycle](release-cycle.md#a-new-ks-utility-version)).
5. **Never backwards.** The automatic move ([above](#moving-to-a-new-ks-utility-tag)) never moves a pin backwards: a pin ahead of the newest tag stays (ks-utility v0.19.1 and later). Until v0.19.1 is tagged, an app's daily move still runs v0.19.0 and can move a DEV pin back to that tag; re-pin before the next DEV build if it does.

## Reading an app's pin: `suite-status` (AST-012, 2026-12-14)

`node scripts/suite-status.mjs` reads each Kotlin and Tauri app's ks-utility pin in layers and gives a status; `--json` carries the layers (`pin.declared`, `pin.locked`, `pin.gitlink`, `pin.checkout`, `pin.tag`, `pin.notes`) `--strict` exits 2 when any pin is not `ok` or `dev-pin` (a DEV round), and `--release` exits 2 when any pin is not `ok`: a `dev-pin` fails it, so run `--release` before a production release (the workflow must be back at `@main` on a release tag).

- **Kotlin:** the commit the repository records for the `ks-utility/` submodule against the commit checked out there. A submodule folder that is not checked out is `UNINITIALIZED` and reports no checkout (it never shows the app repository's own HEAD); a checkout at another commit is `DRIFT`.
- **Tauri:** every declaration (`package.json`, every `Cargo.toml` including `shared/src-tauri/engine/`) and every lockfile (`package-lock.json`, `Cargo.lock`) must name one release, and the lockfiles' commit must be that tag's commit; otherwise `CONFLICT`.
- **Then:** `ok` (a release tag); `dev-pin` (the release workflow calls ks-utility at `@dev`: an approved DEV exception, back to a tag and `@release` before a production release); `UNTAGGED` (a commit that is no release tag, with the workflow not at `@dev`); `MISSING`; `unverified` (no ks-utility clone to compare with its tags).

