---
name: google-tv-dev
description: Build, unit-test, and verify D-pad navigation on headless 1080p/4K Google TV AVDs or locked test TV.
---

# Google TV Development Playbook

1. **Tier 1 (Host JVM first):**
   ```bash
   ../scripts/quiet-build.sh ./gradlew :tv:google-tv:testDebugUnitTest :tv:google-tv:lintDebug
   ```
2. **Tier 2 (Headless 1080p `ks-tv-36` — kills Phone AVD automatically):**
   ```bash
   ../scripts/test-android-bg.sh tv/google-tv/build/outputs/apk/debug/<app>-tv.apk com.ks.<app>.dev .MainActivity --avd tv
   ```
   - For 4K (`3840x2160 @ 640 dpi`) density/bitmap memory check: pass `--avd tv-55`.
   - Drive D-pad focus with `adb -s "$ANDROID_SERIAL" shell input keyevent DPAD_DOWN` / `DPAD_CENTER` / `BACK` and verify via `uiautomator dump /data/local/tmp/ui.xml`.
3. **Tier 3 (Physical test TV — playback/codec/crawl gates only):**
   ```bash
   ../scripts/ks-lock.sh --device tv -- bash -c './scripts/device-round.sh ...'
   ```
4. **Rule:** Never create Tizen or webOS targets or builds.
