---
name: android-phone-dev
description: Build, unit-test, and run zero-disruption headless AVD or locked Pixel DEV checks for KS-Suite Android phone apps.
---

# Android Phone Development Playbook

1. **Tier 1 (Host JVM first):**
   ```bash
   ../scripts/quiet-build.sh ./gradlew :mobile:android:testDebugUnitTest :mobile:android:lintDebug
   ```
2. **Fast local APK smoke build (arm64 only):**
   ```bash
   ../scripts/quiet-build.sh ./gradlew :mobile:android:assembleDebug -Pandroid.injected.build.abi=arm64-v8a
   ```
3. **Tier 2 (Headless AVD `ks-phone-36` — never disrupts the test phone):**
   ```bash
   ../scripts/test-android-bg.sh mobile/android/build/outputs/apk/debug/<app>.apk com.ks.<app>.dev .MainActivity --avd phone
   ```
4. **Tier 3 (Physical test phone — release/media/hardware checks only):**
   ```bash
   ../scripts/ks-lock.sh --device pixel -- ../scripts/test-android-bg.sh <apk> com.ks.<app>.dev .MainActivity --physical <serial>
   ```
5. **Cleanup:** Keep `aiDevTest/` test files only during active cycle; never use `overlay_display_devices`.
