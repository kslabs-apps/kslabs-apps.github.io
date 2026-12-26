---
type: Policy
title: Versioning and signing
description: Tag-driven SemVer, the version fields derived from the tag, CI signing from the production environment's secrets, and the release pipeline stages.
tags: [versioning, signing, release, ci]
---

# CI/CD: semantic versioning and automated signing

Every Kotlin app repository ships the same GitHub Actions pipeline in `.github/workflows/release.yml`. `ks-download-manager` (Rust/Tauri) has its own release workflow with the same cycle ([release steps](https://github.com/kslabs-apps/garuda-downloader/blob/main/docs/release.md)).

The cycle around a release (test on `dev`, merge to `main`, push the tag, the workflow publishes) is in [Release cycle](release-cycle.md).

## 1. Versioning (SemVer 2.0)

- Versions follow `MAJOR.MINOR.PATCH`:
  - **MAJOR** for breaking changes or data migrations that can't be reversed
  - **MINOR** for backward-compatible features
  - **PATCH** for bug fixes
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `feat!:`, `chore:`…), so the next version and the release notes can be derived from history.
- A release is triggered by pushing an annotated tag:

  ```bash
  git tag -a v1.4.2 -m "v1.4.2"
  git push origin v1.4.2
  ```

- The workflow derives both Android version fields from the tag:

  | Field | Formula | `v1.4.2` → |
  |---|---|---|
  | `versionName` | tag without the `v` | `1.4.2` |
  | `versionCode` | `MAJOR × 10000 + MINOR × 100 + PATCH` | `10402` |

  They are passed to Gradle as `-PversionName` / `-PversionCode`. MINOR and PATCH must stay below 100.
- An app with a separate Google TV app ([Platform folders](platform-folders.md#phone-and-google-tv-builds)) gives the TV build `versionCode + 1,000,000,000` (`v1.4.2` → `1000010402`), set in its Gradle build. Google Play needs a different `versionCode` for every bundle of one package, and the lower phone code also keeps the phone build from being installed over the TV build.

### Platform tags (own version per platform)
Owner's rule (2026-11-25, replacing the one-version rule of the same day), for every app: each release is tagged with the platform in front, `android-vX.Y.Z`, `google-tv-vX.Y.Z`, `mac-vX.Y.Z`, `windows-vX.Y.Z` or `chrome-vX.Y.Z` (a Chrome extension, ks-utility `v0.11.0`), and the formulas above apply to the part after the prefix. Such a tag builds and releases only that platform, so each platform build has its own version.
- **One-platform apps use their prefix too** (`ks-vault`, `ks-expense-manager`: `android-v…`; `ks-tv-launcher`: `google-tv-v…`), so every app's tags read the same way.
- **A plain `vX.Y.Z` still releases every platform at once.** A platform's version is the higher of its own latest tag and the latest plain tag, and each platform's next tag is higher than both.
- **A platform release is not marked latest.** Each app's updater reads the release list and takes the newest release that has its platform's file. This needs ks-utility `v0.10.0` or later: the release workflow's `platform` input, `AppUpdate.evaluateReleases` (Kotlin), `parse_releases` and `tag_prefix` (Rust).
- **Bridge release:** before its first platform tag, an app that checks for updates ships one plain `vX.Y.Z` release whose builds already read the release list, because builds installed earlier only read `releases/latest`. Each platform's first own version is higher than that release. An app with no update checker needs no bridge release.
- **The `ks-download-manager` Chrome extension** tags `chrome-vX.Y.Z` (ks-utility `v0.11.0`, which also gives the Rust and TypeScript helpers `google-tv-`).

## 2. Automated Signing

Keystores **never** enter source control. `*.jks`, `*.keystore`, and `keystore.properties` are git-ignored in every repo.

Production signing uses these secrets of the GitHub environment `production` ([Production secrets](#production-secrets)), never repository secrets:

| Secret | Contents |
|---|---|
| `KEYSTORE_BASE64` | `base64 -i release.jks` output |
| `KEYSTORE_PASSWORD` | Keystore password |
| `KEY_ALIAS` | Signing key alias |
| `KEY_PASSWORD` | Signing key password |

At build time the workflow decodes the keystore into `$RUNNER_TEMP` and exposes it through `SIGNING_*` environment variables. It deletes the keystore when the job finishes, even if the job fails. Gradle reads the variables like this:

```kotlin
signingConfigs {
    create("release") {
        storeFile = System.getenv("SIGNING_STORE_FILE")?.let(::file)
        storePassword = System.getenv("SIGNING_STORE_PASSWORD")
        keyAlias = System.getenv("SIGNING_KEY_ALIAS")
        keyPassword = System.getenv("SIGNING_KEY_PASSWORD")
    }
}
```

For local release builds, keep the same four values in an untracked `keystore.properties`.

### A new repository: signing first

Every app is signed with the one suite key (alias `ks-release`, certificate SHA-256 starting `2A:A2:5F:08`), so updates install over each other's releases and the apps can trust one another. **Each repository has its own copy of the secrets**, in its environment `production`.

When a new app repository is created, its signing secrets are set and checked **first**, before any code, CI or release work, so the first tag cannot fail on signing (ks-beam's `v1.0.0` was never released because they were missing):

1. Create the repository on GitHub and add it to `suite-registry.json`.
2. The owner runs `scripts/sync-prod-secrets.sh` for it ([Production secrets](#production-secrets)). Claude never types or handles the passwords.
3. Check: the script's closing table says `set` for each secret. Once the repository has its release workflow, a rehearsal (manual run) must pass the **Decode and check keystore** step and verify the APK's signing certificate before the first tag.
4. Never change a secret while a release or rehearsal run is in progress: each job reads the secrets when it starts.
5. **The ks-utility dispatch token covers the new repository** (AST-018, 2026-12-14): `KS_APPS_DISPATCH_TOKEN` must be able to write to it, or ks-utility's tag notice gets a 403 for the new app and its pin does not move the same day (this happened to ks-zipextractor for v0.29.0). The token covers all repositories of `kslabs-apps`, a new one too; if the owner ever limits it to chosen ones, add the new repository first. Check: the next ks-utility tag's notification run (Actions, ks-utility) has a green job for the new repository, and the new app has its own `ks-utility-bump.yml` ([Cross-repository relationships](cross-repo.md#moving-to-a-new-ks-utility-tag)).

### Production secrets

`scripts/sync-prod-secrets.sh` puts each repository's production secrets into its GitHub environment `production` and limits that environment to the branch `main` and the release tags (`v*`, `android-v*`, `google-tv-v*`, `mac-v*`, `windows-v*`, `chrome-v*`). A workflow on any other branch then cannot read them. The limit comes first: while an environment allows another pattern (a leftover `dev`), that repository gets no secret and the script says `NOT SET`; `--prune` removes the pattern.

- **Which secret goes where:** `ks-utility/shared/release-secrets.json`, narrowed by each app's platforms. The Android keystore goes only to Kotlin apps with an Android or Google TV build, the update key only to apps with a Mac or Windows build.
- **Only the owner runs `--apply`**, by hand, in their own Terminal. The script refuses it without a terminal, in CI and in an AI session. Sessions never run the script against GitHub and never open the folder of values.
- **Reviewer:** an existing required reviewer stays. An environment without one gets the owner, except in solo mode (the repository variable `KS_RELEASE_MODE` is `solo`): there the owner's yes is the merge, and the script adds nobody. If the variable cannot be read, nothing is changed.
- **`KS_APPS_DISPATCH_TOKEN`** (optional) is a fine-grained token limited to the `kslabs-apps` repositories with "Contents: read and write" and nothing else. It tells the apps about a new ks-utility tag, tells the site about a release (the last step of ks-utility's publish job; without the token the site's 4-hour schedule is the fallback) and pushes the tags of hands-free releases.
- A value goes to `gh` through its standard input only, never into an argument, a file, the screen or a log.

The owner's steps, once before the first release:

1. Make a closed folder outside every repository, with one file per secret. Each password is typed hidden:
   ```bash
   umask 077; mkdir ~/ks-prod-secrets; cd ~/ks-prod-secrets
   base64 -i ~/keys/ks-release.jks -o KEYSTORE_BASE64.b64
   printf ks-release > KEY_ALIAS
   for n in KEYSTORE_PASSWORD KEY_PASSWORD; do printf '%s: ' $n; read -rs V; echo; printf '%s' "$V" > $n; done; unset V
   keytool -list -keystore ~/keys/ks-release.jks -storepass:file KEYSTORE_PASSWORD -alias ks-release > /dev/null && echo "The password is right"
   ```
   Add `KS_UPDATE_KEY` (the update key as PEM) the same way, and the optional ones you use: `KS_MAC_CERT_P12_BASE64.b64` and `KS_MAC_CERT_PASSWORD`, the six `APPLE_*`, `KS_APPS_DISPATCH_TOKEN`. A required secret without a file is asked for, hidden; an optional one is left out.
2. Look at the plan from the `KS-Suite` folder. It changes nothing and shows names only:
   ```bash
   scripts/sync-prod-secrets.sh --from ~/ks-prod-secrets
   ```
3. Do it. The script shows the plan again and asks you to type `apply` and the number of repositories:
   ```bash
   scripts/sync-prod-secrets.sh --apply --from ~/ks-prod-secrets
   ```
   To start with one app, add its id: `… --from ~/ks-prod-secrets ks-forge`.
4. Read the closing table, read back from GitHub: `set`, `MISSING`, `NOT SET`, `UNEXPECTED` or `PROBLEM`. A `PROBLEM` is a production secret that is also a repository or organization secret, where any branch can read it: delete that copy on GitHub by hand.
5. Delete the folder: `rm -r ~/ks-prod-secrets`.

A second run changes nothing that is right already. `--overwrite` sets a changed secret again (only those with a file), `--prune` removes branch and tag patterns that do not belong. The `DEV_*` secrets and `TMDB_API_KEY` (ks-streamflix only) are repository secrets, because DEV builds read them; the script only names the missing ones.

## Mac in-app updates (owner, 2026-11-30; built in phase 2)

- Every Mac app installs its own updates from within the app and reopens: Gatekeeper's check stays for the first, manual install only (owner: "the check should only be there for first time... remove the check when it updates from within the app, build this in ks-utility"). Built once in ks-utility's `DesktopInstaller` for the Kotlin apps, and in Rust for Download Manager and Forge when they are next active.
- Because Gatekeeper no longer checks updates, the app also checks **our own update signature** (owner: "Yes, add our signature"): each release's `SHA256SUMS` is signed with a suite update key (Ed25519), and the app refuses an update whose signature, checksum, bundle ID or version doesn't match. Free; no Apple Developer ID.
- The flow the user sees (owner): a notification of the new version → one click → the app installs it and reopens; nothing to drag. The checksum and signature checks are silent. The update key is used by the release workflow (a GitHub secret behind the production approval), so releases need no extra step (owner: "Checksum + signature in CI"); it protects against corrupted or swapped files and leaked tokens, not against a takeover of the owner's GitHub account. Same notification-and-click flow on Windows and the TV apps where the OS allows.
- Falls back to today's open-and-drag flow when Applications isn't writable, the app runs from the disk image or translocated, or it's a DEV build. Tested on a real Mac before release.

## 3. Pipeline Stages

```
tag push v*.*.*
   │
   ├─▶ checkout → JDK 17 → Gradle cache
   ├─▶ derive versionName / versionCode from tag
   ├─▶ decode keystore from the environment's secrets
   ├─▶ build signed APK + AAB          (jaiplayer also builds Windows .msi/.exe and macOS .dmg)
   ├─▶ publish the GitHub Release (full release, latest) once every build and check passed
   └─▶ wipe keystore
```
