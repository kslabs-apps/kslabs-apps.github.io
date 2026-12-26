---
type: Policy
title: Release cycle
description: The one release cycle every KS-Suite app follows: test on dev, merge to main, push the tag, and the release workflow publishes the release.
tags: [release, ci, versioning, policy]
---

# Release cycle

Every KS-Suite app releases the same way. Version numbers and signing are in [Versioning and signing](versioning-signing.md); this page is the cycle around them.

## DEV, test, approval, production

Owner's rule (2026-11-27, replacing "build, test, release, no waiting"), for every app and every platform it ships on:

```
spec, plan and acceptance criteria ─▶ OWNER APPROVAL ─▶ dependency check ─▶ plan ─▶ work on dev (all approved features)
─▶ unit, integration and regression tests
─▶ security and performance checks ─▶ code review ─▶ release PR and CI ─▶ DEV builds of all affected platforms ─▶ acceptance check
─▶ all checks pass? (no: diagnose, fix, retry) ─▶ architecture change detection ─▶ repo docs ─▶ central handoff
─▶ final DEV candidate ─▶ one consolidated test report ─▶ AUTOMATED DEVICE SUITE ─▶ OWNER APPROVAL ─▶ merge and release
─▶ automated PROD verification ─▶ final architecture status update
```

- **Two owner gates** (owner's decision, 2026-11-29): approval of the spec, plan and acceptance criteria, then final DEV acceptance. The owner normally acts three times: approves the spec, tests the final DEV candidate, and approves that exact tested commit for production. In between, the owning session works [autonomously](working-method.md#autonomous-execution).
- **One cycle per approved specification**, never one for each feature or optimization in it: the whole scope and nothing unrelated, in logical commits, with one release pull request per repository where practical and one final DEV candidate. Intermediate DEV builds are only for automated validation.
- **Architecture** (owner, 2026-11-29): before the final DEV candidate, the app session checks whether its approved change affects architecture, stack, shared dependencies, cross-repository interfaces, platforms, storage, security, authentication, networking, playback engines or build and release; if so it updates its own docs and sends a short [architecture handoff](working-method.md#architecture-handoffs). After the PROD release, the KS-Suite session updates the suite architecture (private and local, in `ks-suite-private/architecture.md` next to `KS-Suite/`; never committed here) to released, with the release as evidence, per release.
- **Quality gates** before the owner is asked to test: every approved feature done; each acceptance criterion met or marked blocked; tests, regression and security checks pass; dependency versions right; measurable performance checked against the previous stable build; every affected platform's build available; install and upgrade checks run where automatable; DEV and PROD install side by side; docs updated; no critical or high blocker. A successful compile proves nothing by itself. Automated, emulator and physical-device results are reported separately.

- **Baseline.** `main` holds each app's latest production release (it only fast-forwards at a release, [Branches](#branches)), so `dev` always starts from it. A change for one platform starts from that platform's latest production tag; platforms that share code share `dev`. There are no per-platform branches. "Create a DEV branch" means working on the existing `dev`; only `dev` and `main` exist.
- **Development.** Every feature, improvement and fix is made and committed on `dev`, never on `main`. Nothing untested reaches `main`.
- **DEV builds** are made by the release workflow on `dev` for every platform a change touches (APK, Google TV APK, DMG, MSI, extension or server, whichever apply); unaffected apps are not rebuilt. They are the DEV variant ([DEV and PROD side by side](#dev-and-prod-side-by-side)), clearly versioned, named with app, platform, version and commit (`ks-beam-dev-1.8.0-dev+3f2a1c9-android.apk`) so every file traces to its exact commit, and published as downloadable workflow artifacts that are never overwritten, never as a GitHub release or prerelease, so the landing page and the apps' updaters never see them. The owner gets the download links of the final DEV candidate.
- **Testing.** The final DEV candidate passes the [automated device suite](#automated-acceptance-instead-of-the-owners-hand-test) on every device. The owner does no hand test (owner, 2026-12-06). What the suite or the owner finds is fixed autonomously on `dev`, and each fix adds its test to the suite.
- **Approval.** A production release needs, all together: every approved feature done, every reported release-blocking bug fixed, automated tests and the automated device suite green, and the owner's **explicit approval of the exact tested commit, for each app and platform**. Approval for one app or platform never covers another.
- **Release.** Only after approval, with no further routine question: check that `dev` is still the approved commit, fast-forward `main` to it (the only meaning of "merge" here), final checks and CI green on `main`, push the platform tag, the release workflow builds, signs, checksums and attests into a [draft, verifies and publishes](#draft-verify-publish), PROD is verified automatically (`SHA256SUMS`, Android signing, the app reports the tag's version with no `-dev`, a plain tag's release is Latest and a platform tag's is not), dependency references and progress docs are updated, `main` is the new baseline, and the owner gets a short release report.
- **Never** a production release from unapproved `dev` work, and no automatic production release from an ordinary `dev` commit.
- **Stale approval:** a new commit or a material change cancels approval: the session stops and asks again. The change is tested again; the retest asked of the owner stays as narrow as the evidence supports.
- **DEV build report:** one concise report with the final candidate: app and DEV version, commit and pull request, features done, result of each acceptance criterion, tests, bugs fixed, security results, performance against the previous stable build, build links per platform, dependency versions, known limits, remaining manual tests, readiness and a short manual checklist. No CI logs or long histories.
- **No DEV build, no device suite. No green device suite, no approval. No approval, no merge. No merge, no production release.** The one exception is a low-risk fix in the [fast lane](#fast-lane-for-low-risk-fixes), which skips the manual test but never the DEV build or the approval.

### DEV and PROD side by side

Owner's rule (2026-11-27): a DEV build installs next to the production (PROD) app on the same device and never touches it.

| Platform | DEV identity | Kept apart |
|---|---|---|
| Android, Google TV | application ID with `.dev` (`com.ks.beam` → `com.ks.beam.dev`), name with " DEV", a DEV-marked icon and TV banner | data, preferences, databases and caches (Android keeps them per application ID); a DEV APK can never update or remove PROD |
| macOS | bundle identifier with `.dev`, app name "<App> DEV" | Application Support, preferences, caches and databases under the DEV identifier; both apps sit in Applications |
| Windows | its own MSI `UpgradeCode` (and product code), name "<App> DEV", install folder and shortcuts | `%APPDATA%` / `%LOCALAPPDATA%` folder under the DEV name; installing or removing DEV leaves PROD alone |
| Chrome extension | a separate unpacked DEV extension with " DEV" in its name | its own extension ID and storage |

- **PROD stays clean** (owner's rule, 2026-11-27): DEV never opens or changes the live PROD database, and DEV and PROD share no storage: no `sharedUserId`, no shared files, folders, databases, encryption keys, keychain items, credentials, backups, attachments, caches or content providers; Android backups of one never restore into the other. The only crossing is by the user's own explicit backup file: a PROD backup may be imported into DEV for testing, and a DEV backup into PROD only with a compatible schema, explicit confirmation and a backup of PROD first. Automated tests use synthetic data; personal production data never goes into a workflow artifact, repository or log.
- **Each user has their own data:** every install keeps its data per OS user, never machine-wide. Android keeps it per user profile; macOS under the user's `~/Library` (Application Support, Preferences, Caches); Windows under the user's `%APPDATA%` / `%LOCALAPPDATA%`, never `ProgramData` or the install folder. Two people on one computer or one TV never see each other's data, in DEV or PROD.
- **PROD identities never change:** production application IDs, bundle identifiers, MSI upgrade codes and signing stay exactly as they are.
- **Signing (owner's choice, 2026-11-27):** DEV Android files are signed with a separate, stable DEV keystore, so each new DEV build installs as an update over the last one, (`DEV_KEYSTORE_BASE64`, `DEV_KEYSTORE_PASSWORD`, `DEV_KEY_ALIAS`, `DEV_KEY_PASSWORD` secrets), never with the production `ks-release` key; macOS and Windows DEV builds are unsigned.
- **Updates:** a DEV build checks only for DEV builds or not at all; it never offers a production file.
- **Checks:** side-by-side install is checked on the emulators and the Mac where possible; on a real phone, TV or Windows PC it is reported as pending the owner's check, never claimed.

### macOS: Apple Silicon only

Owner's decision (2026-11-29, "remove intel from dev as well as in prod", as relayed by the orchestrator session), in force now for every app: **macOS builds are Apple Silicon (arm64) only**, DEV and production. No Intel or universal Mac build is made.

- Past releases stay as they are, Intel files included.
- An existing Intel install keeps its last version, and its updater must never offer it an arm64 build. ks-utility's updater skips a file named for arm64 on an Intel Mac, so every Mac file keeps `arm64` in its name (a `.dmg` naming no architecture would be offered to Intel).
- What still builds Intel is listed in [Progress](progress.md#macos-intel-builds-to-remove).

### Fast DEV builds

Owner's rule (2026-11-29), in force now.

- **Target (owner, 2026-12-14):** with warm caches, a DEV build takes **5 minutes or less from push to the first installable artifact on each affected platform**, and **7 minutes or less until every automated check has passed** (an initial target, to be tightened). A first run that only fills the caches is exempt. A DEV build over either target is a bug for the repository's session to fix: generic causes in ks-utility's shared workflows, app causes in the app. Priorities: verification runs in parallel per platform (the emulator check starts as soon as the Android build is ready), one bounded retry for a classified dependency-download failure, and faster desktop packaging.
- **Production caching (owner, 2026-12-14):** production builds may restore dependency caches only with strict Gradle SHA-256 dependency verification and reviewed `gradle/verification-metadata.xml`; missing or mismatched metadata fails the build. The cache is trusted and read-only (restored from `main` or `dev`, never saved by a production run), compiled-output caching stays off in production, and signing and every release check are unchanged.
- **Local first:** a fix is tried locally: build on the machine, install on the Mac and over adb on the Pixel and TV, and run the affected tests. Pushes are batched, one per test round, not one per fix. Each round has one CI DEV build, and the owner accepts that CI build of the exact commit, never a local one.
- **How:** superseded `dev` runs are cancelled (`concurrency` with `cancel-in-progress`); Gradle build and configuration caches; native pieces built from pinned sources are cached **in DEV builds only** (production builds compile them from source); no test suite runs twice for the same commit (CI and the DEV build); jobs run in parallel; path filters, so a change builds only what it touches.
- **Never at the cost of checks:** no weakened test, signing or verification. Production builds keep every gate and build from clean sources.
- **Measured:** each DEV build report gives its wall-clock time and its slowest job, and the progress files record the latest time per app ([suite](progress.md#dev-build-times)).
- **Who:** the ks-utility session does the shared part, each app session its own.
- The step-by-step loop and its targets: [Fast DEV loop](dev-loop.md) (approved by the owner, 2026-11-29; in force).

### The release pull request

The session keeps one pull request from `dev` to `main`, never a replacement one, up to date with the description, acceptance-criteria tracking, test results, CI and review fixes, docs and DEV artifact links, and leaves it open and unmerged while the owner tests. The owner's approval of that pull request, or explicit approval in the conversation, naming the exact tested commit, is the approval for the platforms it names. A session never merges a release pull request without that approval: it checks that `dev` is still exactly what was approved, then fast-forwards `main` to it (GitHub marks the pull request merged), and tags. `main` still only fast-forwards ([Branches](#branches)). Never use GitHub's Merge button on a release pull request: it adds a merge commit to `main` that `dev` lacks (this delayed JaiPlayer 1.12.1).

### Fast lane for low-risk fixes

Owner's rule (2026-12-04), to speed up rollout: a low-risk fix is released once its automated checks pass, without the owner's manual test; what the owner or users find in the release is collected and fixed in the next build.

- **Qualifies** only when all of these hold:
  - it is a fix, released as a PATCH, not a feature (a MINOR always takes the full lane);
  - it changes none of: the updater, install or update code (in the app or ks-utility); stored data, its format or migrations; security, signing, permissions, pairing, encryption or network exposure; the build and release workflows; a platform's first build or a Beta platform's move out of Beta;
  - every automated test passes, including the app's regression tests;
  - the DEV build is made for every affected platform and its automated install-and-start checks pass (emulators, the Mac runner, the Windows runner), with DEV and PROD side by side as usual.
- **What it skips:** the owner's manual test of the DEV candidate. Nothing else: the release pull request, the consolidated report (marked "fast lane", with the reason it qualifies), [draft, verify, publish](#draft-verify-publish) and the owner's approval of the exact commit and platform, given with the `production` environment click on the tag run, all stay.
- **Who decides:** the owning session proposes the fast lane in the release pull request, saying which conditions hold; the owner's approval accepts it. In doubt, the full lane. The owner can always ask for a manual test.
- **After the release:** issues the owner or users report are collected in the app's `specs/progress.md` and fixed together in the next build, with a regression test for each. A pushed tag is never moved or deleted, so a bad release is fixed by the next PATCH; that only works while the updater is reliable, which is why updater changes never take the fast lane.
- **Release-blocking issue:** if a fast-lane release breaks something users depend on, the next PATCH fixes it at once, and the next release of that app takes the full lane.

### First release of an app on a platform

The first production release of an app on a platform (a new app, or an existing app adding a platform) needs no manual test beforehand: a stable implementation, green automated tests and build checks, and the required signing are enough, and it needs no separate approval. Every later release of that app on that platform follows the full rule above.

### Beta for platforms not tested on a real machine

Owner's rule (2026-11-30), widening the Windows rule of 2026-11-29: **a platform build that has not been tested on an actual machine of that platform, by hand or by automated tests running on real hardware, is released as Beta.** Today that means Windows (until the owner's hands-on test), and any future platform in the same position. (Samsung Tizen and LG webOS were withdrawn on 2026-11-30: the suite has no versions for them.) A platform leaves Beta when its real-machine test passes, recorded in the app's `specs/progress.md`; from then on it follows the normal manual test. Beta builds still pass all automated tests and their platform's basic test (Windows: the CI evidence below), are labelled "Beta" in the release notes and on the landing page, and each release still needs the owner's approval of that commit and platform.

**Status (owner, 2026-12-06: "Yes, drop Beta"):** KS JaiPlayer and KS Download Manager leave Windows Beta with their next releases (1.16.1 and 0.6.2): their DEV builds passed automated tests on the owner's real Windows 11 laptop, driven by the Claude desktop app there (`testing-windows` skill). KS StreamFlix stays Beta on Windows until its next release, which drops the label (owner, 2026-12-08: tested on the real Windows laptop; "keep it until its next release"). Every other app stays Beta on Windows until its own real-machine test.

### Windows releases as beta

Owner's rule (2026-11-29), for every app with a Windows version; the general rule above applies.

- Until the owner has tested an app's Windows build by hand on a real Windows machine, its Windows release is a **beta**, accepted on CI evidence instead of the owner's manual test.
- **CI evidence:** the automated tests pass on the Windows runner; the installer (`.msi` or `.exe`) is built, installs, starts and uninstalls cleanly there; and the app's own start checks pass (for Streamflix: TLS on the network port with no plain HTTP, start at login, the bundled FFmpeg).
- **Labelled "Beta"** for Windows in the release notes and on the landing page. Otherwise it is a normal release: not a GitHub pre-release, with the same signing rules, `SHA256SUMS`, draft-verify-publish, and the updater offering it as usual.
- **The owner still approves** the release of that exact commit and platform.
- **Open item:** each app's `specs/progress.md` lists "Windows: the owner's hands-on test on a real Windows machine" as open. Windows stays beta until that test passes, and then follows the normal manual test.
- macOS, Android and Google TV are accepted by the owner's manual test as usual.
- For Windows, this replaces the requirement of hands-on Windows validation before a production release in the Streamflix architecture review.

### One approval sitting

Owner's rule (2026-12-05). When a ks-utility change was made for one app's feature, the owner approves ks-utility's release pull request and the app's in one sitting, after the one hand test of the app's DEV build. ks-utility is then tagged on the exact `dev` commit the app tested. If ks-utility's `dev` has moved past that commit, the tag still goes on the tested commit. The app's move from that commit to the tag (and its callers back to `@release`) needs only the automated tests and the DEV build's automated checks, not a second hand test, because the code is the same. The approval still names the exact app commit and platforms, and the `production` click on the tag run stays.

### Approval windows

Owner's rule (2026-12-05). The orchestrator gathers everything waiting on the owner (hand tests, release pull requests, `production` clicks, decisions) into one message with direct links, at two fixed times a day: about 09:00 and 20:00, the owner's time, or other times the owner picks. Sessions finish their rounds before a window, so the owner can approve everything in one sitting. An urgent security fix is sent at once.

### A new ks-utility version

A new ks-utility tag moves each app's pin on `dev` the same day ([Cross-repository relationships](cross-repo.md#moving-to-a-new-ks-utility-tag)), with the compatibility and regression tests, and a DEV build where the app changes. It never starts a production release by itself: that waits for the owner's manual test and approval like any other change. Every release records the exact ks-utility version it was built on (in the release notes). The one exception was the initial rollout of 2026-11-27, when every app released on ks-utility v0.18.4 without a separate approval.

ks-utility changes go through the same DEV, test and approval steps before they are tagged (owner's rule, 2026-11-28): they land on ks-utility's `dev` untagged, the active app pins that `dev` commit and tries it in its DEV build (callers at `@dev`), the owner tests it, approves ks-utility's release pull request, ks-utility is tagged, and the app moves to the tag and back to `@release` before its own production release. A DEV pin never reaches production: a release needs the newest tag. Details: [Trying ks-utility changes in a DEV build](cross-repo.md#trying-ks-utility-changes-in-a-dev-build).

### Draft, verify, publish

Owner's rule (2026-11-29), after JaiPlayer 1.12.0 was published reporting a DEV version; where this page says otherwise, this wins. A production release is built as a **draft**, and its exact files are verified automatically (version equals the tag, production identity and signing, checksums, attestation, updater behaviour). It is published, without a rebuild, only after the checks pass and the owner approves. The owner's click on the GitHub `production` environment of that tag run is the approval of that exact commit: it stays, sessions never click it or change the setting, and they ask for no second approval in chat. A failed check discards the draft. The pre-release mark is not part of the normal flow. Enforced by code in ks-utility `v0.20.0` and later ([Draft, verify, publish](https://github.com/kslabs-apps/ks-utility/blob/main/specs/release-workflow.md#draft-verify-publish)); an app on an older pin follows it by process until it moves.

### Signing and checksums

- **No AAB for now (owner, 2026-11-30, "Stop AAB, keep a switch"):** apps are side-loaded, not on Google Play, so DEV builds and releases build no AAB. ks-utility's release workflow has `build-aab` (default off); each app keeps its Gradle bundle setup, so a future Play listing turns it on with one switch.
- **Android and Google TV:** signing with the suite key is mandatory and the release workflow verifies each APK signature (and each AAB's, when `build-aab` is on) before publishing; a release whose signing or verification fails is blocked. The keystore and its secrets are never replaced or regenerated ([Versioning and signing](versioning-signing.md)).
- **macOS and Windows:** unsigned `.dmg`, `.app`, `.msi` and `.exe` files are allowed; no Apple Developer ID, notarisation, Authenticode or other paid signing is required or added without the owner's approval. The workflow checks that each installer is built and complete.
- **Chrome extension and other platforms:** their existing packaging and distribution.
- **Every production release** carries a SHA-256 checksum of each file (`SHA256SUMS`), each file's GitHub build-provenance attestation, and its signing status per platform in the release notes. No key, password or secret is ever printed in a log.

### How the gate is enforced

- **By the workflow:** a release runs only from a tag on `main`; a rehearsal never publishes; `ks-suite-check` and the Android signature check stop a release that breaks a rule; pushed tags and published files are never changed.
- **By GitHub (applied 2026-11-27 with the owner's approval):** every app repository has a `production` environment with the owner (`kumasumit`) as required reviewer, deployable only from `main` and the release tags (set by the owner with `scripts/sync-prod-secrets.sh`, [Versioning and signing](versioning-signing.md#production-secrets); `v*`, `android-v*`, `google-tv-v*`, `mac-v*`, `windows-v*`, `chrome-v*`); every app repository, ks-utility and ks-suite have the rulesets "Protect main" (no deletion, no force-push) and "Protect release tags" (no deletion, no moving). Since 2026-12-26 most apps are in solo mode: no reviewer, and `main` requires the check `ci-pass`. Which app has which settings is in ks-core's `shared/app-settings.json`.
- **Limit:** the environment pauses a release only where the app's release runs a ks-utility workflow whose publish job declares `environment: production` (`v0.19.0` and later). Otherwise the gate is a process rule: sessions push a production tag only after the owner's explicit approval.


## Automated acceptance instead of the owner's hand test

Owner's rule (2026-12-06): "I don't want to do any hand test of the final dev builds… I want all tests to be automated so that you do not wait for hand testing on me."
- **The device suite** is every automated test an app has on real devices: install over the previous DEV build, start, pairing through the DEV pairing file, the screen crawl in English and Hindi, every input field with every case (blank, invalid, valid, each with Enter and with the button), Check for updates, theme, window sizes and scales, and each ledger issue's regression check. It runs on the Pixel, the Google TV, the Mac and the Windows laptop, as each app's platforms need.
- **It only grows.** Every issue found, by a session, a device run or the owner, adds its test to the suite in the same commit as the fix ([Issue tracking](issue-tracking.md)), and every later DEV build runs all of them. A check that needs a person today is a defect in the suite: the owning session turns it into automated code (a DEV-only option, a test hook or a script), never into a hand step.
- **Release gate:** the final candidate's device suite is green on every platform it ships to; the consolidated report lists the results per device instead of a manual checklist. The owner's explicit approval per app and platform, the release pull request and the `production` click all stay.
- Where this page still says "manual test" or "hand test", read "the automated device suite"; the owner may still try a build when they choose, and what they find is fixed like any other issue.

## Mac machines at release time (owner, 2026-11-30)

On 2026-11-30 the releases waited over an hour: about 12 macOS jobs queued against about 2 runners, most of them our own duplicate test runs on the tag and `main` pushes. From phase 2:

- Tests don't run again on tag pushes or the `main` fast-forward; that commit already passed on `dev`. A newer push cancels the older run on the same branch.
- "CI phase 2" (flags on) runs on `dev` only. The engine's macOS check runs on `dev` and pull requests only.
- One macOS build per release, in the release run.
- Order: ks-utility is tagged first; StreamFlix's release starts right after; JaiPlayer's starts once StreamFlix's macOS build has finished, not after it publishes.
- If a macOS build still waits more than about 20 minutes, split by platform: Android, Google TV and Windows release on their tags, and Mac follows on the same approved commit (`mac-v…`).

## Branches

Every KS-Suite repository (the apps, `ks-utility` and this workspace repository) has exactly two branches, `dev` and `main`, both on GitHub. No other branch is kept, locally or on GitHub.

- **All work is committed on `dev`:** features, fixes, tests, docs. There are no feature or fix branches; the only pull request is the [release pull request](#the-release-pull-request) from `dev` to `main`, which records the owner's approval.
- **`main` only moves by fast-forward to `dev`**, as step 2 of the cycle. Nothing is ever committed straight to `main`.
- **Starting new work:** bring `dev` up to date with `main` first (`git checkout dev && git pull --ff-only && git merge --ff-only origin/main`). Because `main` only fast-forwards to `dev`, this is normally already true; the merge only catches a `main` that moved some other way.
- **A branch made by mistake or by a tool** is fast-forwarded into `dev` (or rebased onto it) and deleted from the computer and from GitHub as soon as its work is on `dev`. A branch whose work is not on `dev` is never deleted without the owner's say, since that loses the work.
- **One writer per repository at a time:** two sessions do not commit to the same repository's `dev` at once; the second waits or works in another repository.

## The root repository's promotion lane (AST-016, 2026-12-14)

> **D53 (2026-12-16):** the root is now `kslabs-apps/kslabs-apps.github.io` and, like the other new repositories, has `main` only: branch `feat/<topic>` or `fix/<topic>`, pull request to `main`, no `dev`. Where this section says `dev`, read the pull request branch; the approval and the `Scripts test` check still apply.

This repository (formerly `kumasumit/ks-suite`) has no app releases, but `main` is what GitHub Pages deploys (`site/**`) and what other sessions read, so moving it is a promotion with its own rules. The ruleset on `main` only forbids deleting it and non-fast-forward pushes; the rest below is process, not enforced by GitHub.

1. **Fast-forward only.** `main` moves only to a commit already on `dev` and already pushed (`git push origin <dev-sha>:main`, which GitHub refuses unless it is a fast-forward). Never commit to `main`, never merge or squash into it (the pull-request buttons stay unused), never force.
2. **The owner's named approval, every time.** The owner approves in chat, naming what moves: the old and new `main` SHAs and the paths that change (`git diff --name-only origin/main origin/dev`). "Promote" without that is not an approval, and an earlier approval does not cover later commits on `dev`: the promoted SHA is exactly the approved one.
3. **Extra named approval for `scripts/**` and `site/**`.** A promotion that changes `scripts/**` (tools that run on the owner's machines: the Windows wrapper, the Mac installer, the private-repository save, the daily jobs) or `site/**` or `.github/**` (the public landing page and its deploy) says so in the approval: "this includes scripts" or "this includes the site". A promotion of documentation only (`specs/**`, `README.md`, `CLAUDE.md`, `AGENTS.md`) still needs the named approval of rule 2 but no extra one.
4. **Checked first.** The `Scripts test` workflow is green on the `dev` commit being promoted (`gh run list -w "Scripts test"`), and `node scripts/suite-status.mjs` shows nothing uncommitted. The promoting session does not push anything else to `dev` between the approval and the promotion.
5. **Recorded.** Right after the push, a line in [Log](log.md) (or the session's checkpoint) gives the date and time, `<old>..<new>`, who approved, and whether scripts or the site were included.

What GitHub does not enforce today (a required `Scripts test` check, linear history, the merge and squash buttons off) is a ruleset change; it needs a test in a sandbox repository and the owner's separate approval, and has not been made.

## The release workflow

`.github/workflows/release.yml` in each app repository, with this shape:

- **Two ways in.** A tag push makes a release. A manual run (`workflow_dispatch`) is the rehearsal: it builds and checks everything exactly as a tag would and **never publishes**. A rehearsal takes the version to build as an input.
- **Build and verify jobs are read-only** (`contents: read`). They build every release file, check it (signatures, contents, versions, licence files), and pass the files on as workflow artifacts.
- **One publish job** is the only job with write access. It runs only for a tag push, only if every job before it succeeded, checks it received exactly the expected files, and publishes them.
- **Checks before anything is built:** the tag is exactly `vMAJOR.MINOR.PATCH` or `<platform>-vMAJOR.MINOR.PATCH` (no suffix), the tagged commit is on `main`, and the version's changelog section is dated (apps with a `CHANGELOG.md`).
- **Exactly the release files** are attached, chosen by name; nothing else from the run is ever attached.
- **Build provenance:** each release file gets a GitHub build-provenance attestation on a tag run (`gh attestation verify <file> -R <owner>/<repo>`). A rehearsal makes none: an attestation is a permanent public record, and rehearsal files are never released.
- **Pinned and named:** runner images are named versions (`ubuntu-24.04`, `macos-15`, `windows-2025`), never `-latest`; every action is pinned to a full commit SHA with its version in a comment. The one exception is ks-utility's own shared workflows, called at `@release` ([Cross-repository relationships](cross-repo.md#moving-to-a-new-ks-utility-tag)). GitHub's own actions only, and the preinstalled `gh` CLI for publishing; a third-party action needs the owner's exception (see [Dependencies](dependencies.md)).
- **A failure publishes nothing.** A failed upload leaves no public release (publish through a hidden draft that becomes public only when every file is up, as `gh release create` with files does).

## Rules

- Never force-push. Never move or delete a pushed tag. Never change the files of a published release.
- Never tag while anything is red (CI on `dev` or `main`, or the rehearsal).
- A tag whose run fails stays as it is; the fix goes to `dev` and the release gets the **next PATCH** version. The changelog says which tags were never released.
- **Paid signing never blocks a release.** Apple Developer ID signing and notarisation, Windows Authenticode, and any other certificate that costs money are skipped for now and kept as a to-do in each app's specs. Free signing is always done: the suite's Android keystore and the build-provenance attestation. An unsigned dmg or msi shows a Gatekeeper or SmartScreen warning; each app's release notes or README say how to open it.
- **The automated device suite comes before a release.** Every DEV build runs it on every device before the owner approves a production release; no hand test is needed ([Automated acceptance](#automated-acceptance-instead-of-the-owners-hand-test)).
- Each app records its own decisions and its exact file list in its repository (for example ks-download-manager's [release steps](https://github.com/kslabs-apps/garuda-downloader/blob/main/docs/release.md)).
