---
name: google-tv-dev
description: Build, unit-test, and verify D-pad navigation on headless 1080p/4K Google TV AVDs or locked test TV.
---

# Google TV Development Playbook

1. **Tier 1 (Host JVM first):**
   ```bash
   ../scripts/quiet-build.sh ./gradlew :tv:google-tv:testDebugUnitTest :tv:google-tv:lintDebug
   ```
2. **Tier 2 (Headless Google TV AVDs — stops any other AVD automatically):**
   ```bash
   ../scripts/test-android-bg.sh tv/google-tv/build/outputs/apk/debug/<app>-tv.apk com.ks.<app>.dev .MainActivity --avd lumio
   ```
   - `--avd lumio` starts `lumio-9-55in-tv14` (primary target — Lumio Vision 9 55" Android 14 Google TV, 3 GB RAM, `3840x2160` panel / `1080p @ 320 dpi` UI).
   - `--avd tv` starts `ks-tv-36` (Android 16 Google TV, `1080p`).
   - Drive D-pad focus with `adb -s "$ANDROID_SERIAL" shell input keyevent DPAD_DOWN` / `DPAD_CENTER` / `BACK` and verify via `uiautomator dump /data/local/tmp/ui.xml`.
3. **Real TV rule:** DEV builds never run on the real living-room TV. All TV testing stays on `lumio-9-55in-tv14` and `ks-tv-36`; the real TV is used only for post-release in-app update checks of finished, released apps when nobody is watching (`../scripts/ks-lock.sh --device tv`).
4. **Rule:** Never create Tizen or webOS targets or builds.
