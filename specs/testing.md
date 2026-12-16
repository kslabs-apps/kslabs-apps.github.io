---
type: Playbook
title: Testing on every platform
description: How each KS-Suite app is built, run and tested on each platform it targets from the owner's Apple-silicon Mac, with emulators for Android and Google TV, CI for Windows, and Chrome for the extension.
tags: [testing, emulator, ci, windows, chrome-extension, playbook]
---

# Testing on every platform

The owner's machine is an Apple-silicon Mac. Android phones and Google TV are tested on emulators on the Mac, macOS natively, Windows on GitHub Actions (plus an optional Windows virtual machine), and the Chrome extension in Chrome on the Mac. Which app targets which platform is in [Platform folders](platform-folders.md); releases follow the [Release cycle](release-cycle.md).

## Matrix

| App | Platform | Build and test | Run it | Where |
|---|---|---|---|---|
| `ks-tv-launcher` | Google TV | `./gradlew assembleDebug testDebugUnitTest lintDebug`, `connectedDebugAndroidTest` on the TV emulator | `installDebug`, then `adb shell am start -n com.ks.tvlauncher.dev/com.ks.tvlauncher.MainActivity` (KS TV Dev only) | Mac (TV emulator) |
| `ks-streamflix` | Android phone and Google TV (separate apps from v1.1.0), the server on macOS and Windows | `./gradlew check` (tests, lint and language files; needs Node 23.6+; the FFmpeg tests skip without FFmpeg); `-Pcompose.desktop.packaging.checkJdkVendor=false :desktop:mac:packageReleaseDmg installerSizeReport` for the .dmg and its size report (it does not fail the build: no automated size or speed budgets, owner's decision 2026-11-28); optional `STREAMFLIX_TMDB_KEY=… ./gradlew :shared:plugins:tmdb:test` | `:mobile:android:installDebug` on the phone emulator, `:tv:google-tv:installDebug` on the TV emulators; both reach the Mac's server at `10.0.2.2:8742`, started with `./gradlew :desktop:mac:run --args="--headless"` | Mac (both emulators, macOS); Windows on CI (the `.msi` installed, started and uninstalled) |
| `ks-vault` | Android phone | `./gradlew :mobile:android:assembleDebug :mobile:android:testDebugUnitTest :mobile:android:lintDebug`, `:mobile:android:connectedDebugAndroidTest` (Keystore needs a device), `:mobile:android:check` (adds the language files and a no-network manifest check) | `:mobile:android:installDebug`, then `adb shell monkey -p com.ks.vault -c android.intent.category.LAUNCHER 1` (the debug build has the same package); `FLAG_SECURE` makes screenshots black, so read the screen with `adb shell uiautomator dump` | Mac (phone emulator) |
| `ks-expense-manager` | Android phone | `./gradlew assembleDebug testDebugUnitTest lintDebug`, `connectedDebugAndroidTest` (Room migrations) | `installDebug`, then `adb shell monkey -p com.ks.expense 1` | Mac (phone emulator); no Gradle build yet |
| `ks-jaiplayer` | Android phone and Google TV (separate apps from v1.2.0) | `./gradlew :shared:allTests`, the Android module's unit tests and lint | `:mobile:android:installDebug` on the phone emulator and `:tv:google-tv:installDebug` on the TV emulator; `ACTION_VIEW` hand-off with `adb shell am start -a android.intent.action.VIEW -d <file or URL> -t video/*` | Mac (both emulators) |
| `ks-jaiplayer` | macOS | `./gradlew :shared:allTests`, `:desktop:mac:run`, `:desktop:mac:packageReleaseDistributionForCurrentOS` (.dmg) | needs VLC 3.x installed | Mac |
| `ks-jaiplayer` | Windows | `:shared:desktopTest`, `:desktop:windows:packageReleaseMsi`, silent install and uninstall | the CI run's unsigned .msi, on a Windows machine or VM | **CI only** (`windows-2025`) |
| `ks-download-manager` | macOS | `npm run build`, `test:lang`, `test:ui`, `cargo test`, `cargo clippy` | `npm run tauri dev`; `npm run tauri build` for the .dmg | Mac |
| `ks-download-manager` | Windows | the same checks on Windows; the NSIS installer is built, installed silently, checked and uninstalled | the CI run's `windows-installer-unsigned` artifact | **CI only** (`windows-2025`) |
| `ks-download-manager` | Chrome extension | `npm run test:extension`, `build:extension`, `test:lang`; `scripts/extension-id.mjs` checks the fixed ID | load `extension/dist` unpacked (below) | Mac (Chrome); also built on CI |
| `ks-beam` | Android phone | `./gradlew :shared:desktopTest check`, `:mobile:android:assembleDebug` | `installDebug` on the phone emulator, `adb shell monkey -p com.ks.beam 1`; the emulator's private network never sees TVs, so casting is tested on a real phone | Mac (phone emulator) and a real phone |
| `ks-beam` | Google TV (receiver) | `./gradlew check`, `:mobile:android:assembleDebug` | `installDebug` on the TV emulator, then cast from the Mac: `adb forward tcp:49152 tcp:<port from logcat>` and `EmulatorCastTest` with `KS_BEAM_RENDERER=http://127.0.0.1:49152/desc.xml` (ks-beam `CLAUDE.md`) | Mac (TV emulator) |
| `ks-beam` | macOS | `./gradlew check`; `:desktop:mac:packageReleaseDmg` needs a non-Homebrew JDK | `./gradlew :desktop:mac:run`; casting needs a DLNA TV or projector on the same network | Mac |
| `ks-beam` | Windows | `:shared:desktopTest`, `:desktop:windows:packageReleaseMsi`, silent install and uninstall | the CI run's `windows-msi-unsigned` artifact | **CI only** (`windows-2025`) |
| `ks-forge` | macOS | `cd shared && npm run build && npm test && npm run test:lang`, `cargo test`, `cargo clippy`, `npm run tauri build -- --bundles app` | `node scripts/selftest.mjs "<app>/Contents/MacOS/ks-forge"` (the self-test drives the real window) | Mac |
| `ks-forge` | Windows | the NSIS installer is built, installed silently, self-tested as installed and uninstalled | the CI run's `windows-installer-unsigned` artifact | **CI only** (`windows-2025`) |

An app with "no Gradle build yet" has its commands in its `CLAUDE.md`; they apply once its build exists.

## Android and Google TV emulators

`scripts/emulators.sh` in this repository creates and starts two Android Virtual Devices, shared by every app:

| AVD | System image | Device | adb serial |
|---|---|---|---|
| `ks-phone-36` | `system-images;android-36;google_apis;arm64-v8a` (Android 16) | `pixel_8` | `emulator-5554` |
| `ks-tv-36` | `system-images;android-36;android-tv;arm64-v8a` (Android TV 16) | `tv_1080p` | `emulator-5556` |

```bash
scripts/emulators.sh create              # once
scripts/emulators.sh start tv            # or phone; add --headless for no window
export ANDROID_SERIAL=$(scripts/emulators.sh serial tv)
cd <app> && ./gradlew installDebug connectedDebugAndroidTest
scripts/emulators.sh stop tv
```

- SDK: `/opt/homebrew/share/android-commandlinetools` (Homebrew `android-commandlinetools`), with `emulator`, `platform-tools` and the two system images. The script uses `ANDROID_HOME` if set.
- Both AVDs have a hardware keyboard: the Mac's arrow keys, Enter and Esc are the D-pad, OK and Back, so TV screens can be checked for D-pad navigation by hand. `adb shell input keyevent DPAD_DOWN` (or `DPAD_CENTER`, `BACK`) does the same from a script.
- Both can run at once; their fixed ports keep the serials stable.
- Another app's own AVD can hold one of these ports. `serial`, `start` and `stop` check which AVD is on the port (`adb -s <serial> emu avd name`) and refuse when it is not theirs, so the script never reports or stops another session's emulator.
- Always set `ANDROID_SERIAL` before an `adb` or Gradle device task: without it, `installDebug` installs on every running emulator, including one another session is using.
- The AVDs are API 36. An app spec that names another API level (for example API 34 for TV) can add an AVD from `system-images;android-34;android-tv;arm64-v8a`.
- An emulator does not replace the hand check on a real TV or phone after a release ([Release cycle](release-cycle.md), step 5): remote, HDMI, performance and real-account behaviour differ.

### TV screen sizes

Every Google TV app change (`ks-tv-launcher`, `ks-streamflix`, `ks-jaiplayer` on TV) is tested on one emulator per common TV size, not only on `ks-tv-36`. The owner's TV is 55 inch.

| Size | AVD | Resolution | Density | adb serial |
|---|---|---|---|---|
| 32 inch | `ks-tv-32in` | 1280 x 720 | 213 (tvdpi) | `emulator-5560` |
| 43 inch | `ks-tv-43in` | 1920 x 1080 | 320 (xhdpi) | `emulator-5562` |
| 50 inch | `ks-tv-50in` | 3840 x 2160 | 640 (xxxhdpi) | `emulator-5564` |
| 55 inch | `ks-tv-55in` | 3840 x 2160 | 640 | `emulator-5566` |
| 65 inch | `ks-tv-65in` | 3840 x 2160 | 640 | `emulator-5568` |
| 75 inch | `ks-tv-75in` | 3840 x 2160 | 640 | `emulator-5570` |
| 85 inch | `ks-tv-85in` | 3840 x 2160 | 640 | `emulator-5572` |
| 100 inch | `ks-tv-100in` | 3840 x 2160 | 640 | `emulator-5574` |

```bash
scripts/emulators.sh create-sizes        # once: device definitions ks_tv_<inch> in ~/.android/devices.xml, and the AVDs
scripts/emulators.sh sizes               # tv-32 tv-43 ... tv-100
scripts/emulators.sh start tv-55 --headless
export ANDROID_SERIAL=$(scripts/emulators.sh serial tv-55)
```

- Each size is its own device definition with its true diagonal, and the resolution TVs of that size usually have. The density is the one Android TV uses for the resolution (720p 213, 1080p 320, 4K 640), never one computed from the inches, as on a real TV. So every size lays out the same 960 x 540 dp, and what differs between them is resolution and density (text and image sharpness, bitmap sizes, 4K memory use), not the layout.
- The emulator reports `xdpi`/`ydpi` equal to the density, not the panel's physical pixels per inch, so code that reads physical size gets the same values on every size. Physical size (how big text looks from the sofa) is checked by hand on a real TV.
- Run the sizes one at a time (each 4K TV emulator uses about 2 GB of memory). `connectedDebugAndroidTest` uninstalls the app when it finishes: install it again before checking screens by hand.
- More sizes are added to `TV_SIZES` in `scripts/emulators.sh` and to this table, then `create-sizes` again (existing AVDs are kept).

## Windows

An Apple-silicon Mac cannot build Windows installers (Compose's `jpackage` and Tauri's NSIS build each build only on their own OS) or run them. So:

- **CI is the Windows test.** Each desktop app's CI workflow runs on `windows-2025` on every push and pull request and on a manual run (Actions > CI > Run workflow). It runs the tests on Windows, builds the installer, installs and uninstalls it silently, and keeps the unsigned installer as a workflow artifact for 14 days.
  - `ks-download-manager`: `.github/workflows/ci.yml`, jobs `check-windows` and `installer-windows`, artifact `windows-installer-unsigned`.
  - `ks-jaiplayer`: a CI workflow of the same shape is added with its first desktop build (job `windows`, artifact `windows-msi-unsigned`).
- **Release rehearsals** (`workflow_dispatch` on `release.yml`) build the real release files without publishing ([Release cycle](release-cycle.md)).
- **Hands-on testing (optional):** a Windows 11 ARM virtual machine on the Mac, in UTM (free) or Parallels Desktop, with a Windows 11 licence the owner provides. Windows 11 ARM runs the x64 installers through its built-in x64 emulation, so the CI artifacts install as they are. Download the artifact with `gh run download <run-id> -n <artifact> -R kumasumit/<repo>` and copy it into the VM. The installers are unsigned test builds, so SmartScreen warns before they run. This is closer to a real PC than CI but is still not an x64 machine; the hand check on a real Windows PC after a release stays.

## Windows UI tasks: the status contract (AST-008, 2026-12-14)

`node scripts/win-test.mjs run-ui-task <script.ps1> <status-path> [timeout-sec] [highest] [-- <script args>...]` runs a PowerShell script in the laptop's interactive session (a temporary scheduled task) and decides pass or fail from the status file the script writes. A status file that merely exists is never a pass: the 2026-12-14 test (AST-T-001) showed the old wrapper exiting 0 for a reported failure, a truncated file and a previous run's PASS.

- **Run ID.** The wrapper makes a run ID (a UUID) and starts the script as `powershell -NoProfile -NonInteractive -File <script> -RunId <id> -StatusFile "<status-path>" [<script args>]`. The script must accept both parameters (a script without a `param` block ignores them and is treated as legacy, below) and write its status file to `-StatusFile`. `-NonInteractive` makes a missing mandatory parameter fail at once (exit 6) instead of waiting for input nobody can give.
- **Status path.** Absolute, with a drive letter (`C:\ks-windows-test\...`); a relative or UNC path is refused. Paths and script arguments with a quote, a line break or NUL are refused before anything is sent.
- **Script arguments** go after `--` and follow `-RunId` and `-StatusFile` (those two cannot be given). Examples for the two producers:
  - JaiPlayer (a per-machine MSI, so `highest`: without it msiexec fails with 1603 / Error 1925, found 2026-12-14 23:40): `node scripts/win-test.mjs run-ui-task ks-jaiplayer/scripts/windows/jp-checks.ps1 'C:\ks-windows-test\jp\status.txt' 900 highest -- -Msi 'C:\ks-windows-test\dev\<new>.msi' -PreviousMsi 'C:\ks-windows-test\dev\<older>.msi'`
  - Download Manager: `node scripts/win-test.mjs run-ui-task ks-download-manager/scripts/windows/dm-checks.ps1 'C:\ks-windows-test\dm\status.txt' 900 -- -Setup 'C:\ks-windows-test\dev\<new>-setup.exe'`
- **Status file.** The script writes the file to a temporary name and renames it into place as its last status action. **UTF-8 only** (a BOM is tolerated; PowerShell 5.1's `>` and `Out-File` write UTF-16, which is refused as `UNVERIFIED`). Its last non-empty line is JSON: `{"runId":"<id>","result":"PASS"}` or `{"runId":"<id>","result":"FAIL"}`. Log lines above it are allowed; CRLF is tolerated; only the last line decides.
- **The wrapper** waits until the task is no longer running (at most `timeout-sec`), requires the task's `LastTaskResult` to be 0, stops a task that did not end normally before removing it, prints the raw file between `KSWT_BEGIN:<id>` and `KSWT_END:<id>` with every line prefixed `RAW: `, then `VERDICT=<name> EXIT=<n>`. **Callers rely on the exit code (or `VERDICT=`), never on the raw text:** there is no `STATUS=` line any more, and a raw line cannot look like a verdict.
- **Exit codes.** 0 PASS (current run, task result 0) · 1 usage error or transport error (a failing `scp` or `ssh` always exits 1, whatever code it returned) · 2 the run reported FAIL · 3 the status is empty or malformed · 4 the run ID differs (stale or foreign) · 5 timeout, or the task ended without a status file · 6 the task failed (`LastTaskResult` not 0) · 7 `UNVERIFIED`: an unmarked legacy status (plain text, or JSON without `runId`) or a UTF-16 file is never accepted, whatever it says. There is no flag that turns 7 into 0; update the script to the contract.
- Producers in the apps: `ks-jaiplayer` `scripts/windows/jp-checks.ps1` and `ks-download-manager` `scripts/windows/dm-checks.ps1` (each accepts `-RunId` and `-StatusFile`, default `<Work>\status.txt`). `ks-forge` has no producer script yet.
- Tests: `scripts/win-test.test.mjs` (the verdict table and the wrapper's exit codes against fake `ssh` and `scp` programs on `PATH`; no laptop needed) `scripts/ps-parse.mjs` parses the scripts the wrapper generates (plain, elevated, with script arguments) with PowerShell's own parser, in CI on PowerShell 7 (ubuntu) and Windows PowerShell 5.1 (`windows-2025`); on the owner's Mac, `node scripts/ps-parse.mjs ks-jaiplayer/scripts/windows/jp-checks.ps1 ks-download-manager/scripts/windows/dm-checks.ps1` checks the producers too (they live in the app repositories, so CI here cannot see them). Parsing is not running: the scheduled task needs the laptop's interactive session. Rerunning AST-T-001 on the laptop against the new wrapper needs its own approval.

## Root scripts (AST-014)

The helper scripts in `scripts/` have regression tests next to them (`scripts/*.test.mjs`, `node --test scripts/*.test.mjs`, Node 20.15 or newer, no dependencies). Each script runs its command line only when started directly, so a test can import it. They use temporary folders, temporary git repositories and `PATH` shims, never a device, a credential or the network. The workflow `.github/workflows/scripts-test.yml` runs all of them on `ubuntu-24.04` for every push or pull request that touches `scripts/**` or `.github/scripts/**` (the landing page's collector and static renderer: `scripts/site.test.mjs`, against a local stub of the GitHub API), plus a `macos-15` job for the installer (`install-dev-mac.test.mjs`: temporary HOME, DMGs built from synthetic apps with `hdiutil`, `PATH` shims for failing `ditto` and `mv`; the tests skip themselves off macOS) that starts only by a manual run (`workflow_dispatch`; D62: routine pushes and pull requests use no Mac runner). A `windows-2025` job runs `scripts/win-selftest-guard.test.mjs` with Windows PowerShell 5.1 (the shared DEV-identity and production-data guard of D61). A fix to any of these scripts ships its regression test in the same commit.

## Chrome extension

Only `ks-download-manager` has one (`extension/`, Manifest V3).

```bash
npm install
npm run test:extension        # unit tests
npm run build:extension       # extension/dist/
npm run test:lang             # includes extension/_locales
node scripts/extension-id.mjs extension/dist/manifest.json ikplfdbdfikcokpegkapjdedlgifmkbe
```

To test it by hand: open the desktop app once (it registers its native-messaging host with Chrome), then `chrome://extensions` > **Developer mode** > **Load unpacked** > `extension/dist`. After a rebuild, press the extension's reload button. CI keeps the same folder as the `extension-unpacked` artifact, and the release workflow zips it with checks on the zip.

Google Chrome 137 and later ignore the `--load-extension` switch, so a script cannot load the extension into the installed Chrome; automated loading would need Chrome for Testing or Chromium, which is not set up. Loading it is a hand step.

## Real Android phones (wireless debugging)

When a session tests on the owner's Android phone over wireless debugging (adb):
- At the start: screen timeout as long as Android allows, and stay awake while charging, so the phone never locks in the middle of a test (a session never types the PIN):
  `adb shell settings put system screen_off_timeout 2147483647` and `adb shell svc power stayon true`.
- When testing ends, or wireless debugging is turned off: back to **5 minutes**, and stay-awake off:
  `adb shell settings put system screen_off_timeout 300000` and `adb shell svc power stayon false`.
- Test files stay on the Mac, phones and TVs while development of the active apps goes on (owner, 2026-11-29). Each session lists the files it puts on each device (path, device, date) in its repository's `specs/progress.md`. Only after the owner says development is complete for those apps does the session remove the files on its list, and the test apps and builds it installed. Anything that was on a device before is never removed; if unsure, a file stays.
- Set `ANDROID_SERIAL` to the phone's serial, and only one session uses the phone at a time; the others wait until it says it is done.

## Automated screen crawl (owner, 2026-12-06)

Owner: "Add this all to the list of automated tests that you can run without my any prompt and fix them in the next builds."

Every DEV build of every app, on every device it targets (Pixel portrait and landscape, Google TV, Mac, the Windows laptop), gets a screen crawl that the session runs and reviews itself, without asking the owner:

- **Open every main screen,** take a screenshot and dump its UI tree (`uiautomator dump` on Android and Google TV, accessibility tree on desktop).
- **Flag automatically:**
  - visible error text ("Something went wrong", "Can't reach", and the Hindi versions)
  - text squeezed to under about 3 characters wide, or one letter per line
  - anything clipped or off-screen ([responsive UI](responsive-ui.md))
  - English text while the app is set to Hindi
- **Read the logs:** scan the app's log (logcat on Android) and any server log for exceptions during the crawl.
- **Each finding** becomes a ledger issue with a regression test ([issue tracking](issue-tracking.md)) and is fixed in the next build. The owner sees only the final DEV build.
- **Fully automated, no typing (owner, 2026-12-06: "I want the testing to be fully automated."):** neither the owner nor Claude types a PIN, password or address during a test. A DEV build pairs with the seeded DEV test server through a DEV-only pairing file or launch argument that PROD builds don't contain, with a test proving PROD ignores it.
- **PIN and password screens are tested by test code** (owner, 2026-12-06): instrumented and Compose UI tests enter the seeded test PIN and wrong PINs (wrong, empty, too short, repeated until lockout) and check each message in English and Hindi, in every DEV build.
- **Every input field, every case** (owner, 2026-12-06): each text field (addresses, links, PINs, names, search) is tested blank, spaces only, padded, wrong format, valid but wrong, too long, Hindi digits, pasted with a newline, right, wrong then right, and double Enter, submitted with Enter and with the button. It runs as UI test code in every DEV build and as a real-machine pass on the Mac and the Windows laptop. Claude types the non-secret cases; right PINs and pairing links come from test code or DEV auto-pair.
- **How:** the `device-screen-crawl` skill in `ks-suite-private/skills/` ([reusable skills](reusable-skills.md)), first written by the StreamFlix session.

## What cannot be tested from the Mac

- Windows installers: built and installed only on CI (or in the optional VM).
- Real devices: a Google TV with a remote, an Android phone, an x64 Windows PC. These are the hand checks after each release.
- Code-signing prompts (SmartScreen with a signed installer, macOS Gatekeeper with the notarised build) appear only on release files.
