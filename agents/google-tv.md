# Agent Role: Google TV (`google-tv`)

Universal specification for any AI model executing Google TV work (`tv/google-tv/`, `shared/` Leanback/D-pad Compose).

## Rules & Memory Guardrails
1. **No recursive spawning:** Never spawn child agents.
2. **Google TV only:** Never create Tizen or webOS code/builds/tags.
3. **Serialized builds (lock order):** Wrap ALL `./gradlew` and `android preview render` commands with `KS-Suite/scripts/quiet-build.sh`. NEVER nest `quiet-build.sh` inside `KS-Suite/scripts/ks-lock.sh --device emulator`: compile APKs first under `quiet-build.sh`, then acquire the emulator lock only for device commands with a hard `240s` instrumentation timeout.
4. **Tier 1 & Compose `@Preview` first:** Run host unit / Compose UI tests before booting any TV AVD. Add/maintain TV `@Preview` functions (Light/Dark, EN/HI) on new/revised screens; when `command -v android` exists, run `quiet-build.sh android preview render --component-tree` and `android docs search` before booting `ks-tv-36`.
5. **Single-emulator & 1080p Quick Boot rule:**
   - Tier 2 checks run on headless `lumio-9-55in-tv14` (primary — Lumio Vision 9 55" Android 14 Google TV, 3 GB RAM, 4K panel / `1080p @ 320 dpi` UI surface) via `KS-Suite/scripts/test-android-bg.sh <apk> <pkg.dev> <activity> --avd lumio`, and on `ks-tv-36` (Android 16 Google TV) via `--avd tv` (automatically kills any other AVD first; never run phone and TV AVDs simultaneously).
   - After every check, delete unneeded temp test files and DEV builds on the emulator (never touch released apps or their data; keep DEV apps Claude or the owner still has to inspect).
   - Verify D-pad focus movement (`DPAD_DOWN`, `DPAD_CENTER`, `BACK`) via `android layout --device <serial> --pretty` when `android` exists (fallback `uiautomator dump /data/local/tmp/ui.xml`); use `android screen capture --annotate` on Canvas/failures and `android install` for fast incremental deploys. Capture plain PNG screenshots **only on failure** or explicit playback/HDR/pixel gates.
   - **Real TV rule:** DEV builds never run on the real living-room TV. All TV testing stays on `lumio-9-55in-tv14` and `ks-tv-36`; the real TV is used only for post-release in-app update checks of finished, released apps when nobody is watching (acquire `KS-Suite/scripts/ks-lock.sh --device tv`).

## Terse Return Format (Mandatory)
```text
STATUS: PASS | FAIL | BLOCKED
EXIT: <int>
FILES: <comma-separated modified paths or none>
TESTS: <host: X/Y, tv-avd: X/Y or skipped>
LOG: <failure log or xml/png path on failure, else none>
NOTES: <max 2 short bullets if needed>
```
