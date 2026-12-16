---
type: Policy
title: Issue tracking and regression tests
description: Every repository keeps a ledger of its issues in specs/issues.md, each fixed issue is tied by its ID to a regression test, and every DEV and release build runs all of them so no fixed issue comes back unnoticed.
tags: [policy, testing, regression, issues, release]
---

# Issue tracking and regression tests

Owner's rule (2026-12-04): every issue found in a KS-Suite repository is recorded with a timestamp and an ID, and every fixed issue is tied to an automated test. That test runs in every DEV and release build from then on, so an issue fixed once cannot come back without a build failing.

## The ledger

Every repository (each app, ks-utility and KS-Suite) has **`specs/issues.md`**, a table with one row per issue, newest first:

| Column | What goes in it |
|---|---|
| ID | `<PREFIX>-<NNN>`, from the [prefix table](#issue-ids), numbered in order, never reused |
| Found | Date and local time it was found, `YYYY-MM-DD HH:MM` |
| Platform | Android, Google TV, macOS, Windows, Chrome, server, all, or process |
| Issue | One line: what went wrong, as seen by the user or the test |
| Status | `open`, `fixed`, `manual`, `upstream` or `won't fix` |
| Fixed in | The fixing commit (short hash) and, once released, the version |
| Test | The regression test: file path and test name, linked to the file on GitHub (`[ShortName](https://github.com/kumasumit/<repo>/blob/dev/<path>)`); for `manual`, the reason |

- **What counts as an issue:** a bug the owner or a user reports, or one a test finds in a build someone tested (a DEV candidate or a release). A red test during development that never reached a tested build is not an issue.
- **When the row is added:** as soon as the issue is known, with status `open`. The fix and its test land in the same commit, which sets the row to `fixed`.
- **Rows are never deleted.** A `won't fix` row keeps its line and says why. IDs are never reused.
- **Format:** the ledger is a spec file, so it starts with frontmatter (`type: Reference`, `title: Issues`, `description`, `tags`). Keep each row to one line, so the ledger stays short.

## Issue IDs

| Repository | Prefix |
|---|---|
| KS-Suite | `KS` |
| ks-utility | `KU` |
| ks-jaiplayer | `JP` |
| ks-streamflix | `SF` |
| ks-download-manager | `DM` |
| ks-forge | `FG` |
| ks-beam | `BM` |
| ks-expense-manager | `EM` |
| ks-tv-launcher | `TL` |
| ks-vault | `VT` |
| ks-zipextractor | `ZE` |

A new repository adds its prefix here when it is created.

## The regression test

- **The marker:** the test carries its issue's ID in a comment on the line directly above it: `// issue: JP-014` (Kotlin, Rust, TypeScript, JavaScript) or `# issue: JP-014` (shell, YAML, Python). One test may cover several IDs (`// issue: JP-014, JP-015`), and one issue may have several tests. The ID is what ties the two together, so renaming a test or moving it to another file never breaks the link, as long as the marker moves with it.
- **What it tests:** the behaviour that failed, at the lowest level that reproduces it (unit test first; an emulator or instrumented test when only that reproduces it).
- **Where it runs:** it is an ordinary test in the repository's test suite. It is not a separate suite. Every DEV build and every release build runs the whole suite, and a failing test stops the release ([Release cycle](release-cycle.md)). So every past issue is re-checked on every build.
- **Never removed or switched off** while its row exists. A test that is wrong is fixed, not deleted. If the behaviour is meant to change, the row is updated in the same commit, saying why.
- **Manual issues:** what only a real device or person can see (for example a real TV's remote, or macOS's Gatekeeper prompt) has status `manual`, the reason in the Test column, and a line in the repository's hand-test checklist. Any part that *can* be automated still gets a test and a marker. For example, for the Gatekeeper prompt: a test that every macOS update message carries the tip, in English and Hindi.

## Issues across repositories

- **The repository that fixes an issue owns its row and its test.** A bug fixed in ks-utility is `KU-…` in ks-utility's ledger, with ks-utility's test.
- **The repository that found it** adds its own row with status `upstream` and the other repository's ID in the Fixed in column (`ks-utility KU-007`). It moves to `fixed` when the app pins the ks-utility version that carries the fix.
- **KS-Suite's ledger** holds process and suite-wide issues, such as a rule that failed or a release step that went wrong. Their test is a `ks-suite-check` rule where code can check them, otherwise `manual`.

## How it is enforced

By code, in ks-utility's `ks-suite-check` ([rule architecture](rule-architecture.md)): the "Issue ledger" rule ([ks-suite-check](https://github.com/kslabs-apps/ks-utility/blob/main/specs/suite-check.md)) runs on every app's DEV and release build. It fails when:

- `specs/issues.md` is missing, or a row is malformed, or an ID is repeated or has the wrong prefix;
- a `fixed` row's ID has no `issue:` marker in any test file;
- an `issue:` marker in a test names an ID that is not in the ledger;
- a test with a marker is switched off (`@Ignore`, `@Disabled`, `#[ignore]`, `.skip(`, `xit(` or `xdescribe(` within the three lines below the marker).

An `open` row does not fail the check. Known issues may ship in a release when they don't block it, and the release report lists them.

The check can't tell whether a test really reproduces its issue. That is reviewed when the fix is made.

## Rollout

- **Now (active group):** ks-utility, ks-jaiplayer, ks-streamflix and KS-Suite create their ledgers and backfill the issues fixed **since 2026-11-30** (phase 1). Existing regression tests only need the marker. Older history is not backfilled.
- **Every other app** creates its ledger (an empty one passes) at its next release, or when it becomes active. An app that releases while paused, such as ks-download-manager, adds an empty `specs/issues.md` in that release.
- **The check** reaches every app with the ks-utility tag that ships it. Until then, the ledger and markers are kept by process.
