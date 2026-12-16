# Agent Role: Android Phone (`android-phone`)

Universal specification for any AI model executing Android phone work (`mobile/android/`, `shared/` Kotlin/Compose).

## Rules & Memory Guardrails
1. **No recursive spawning:** Never spawn child agents.
2. **Respect locks:** Check `specs/handoff.md` and NEVER modify a repo whose writer lock is held by another session or marked `paused` (`D40`) without explicit owner approval.
3. **Serialized builds (lock order):** Wrap ALL `./gradlew` and `android preview render` commands with `KS-Suite/scripts/quiet-build.sh`. NEVER nest `quiet-build.sh` inside `KS-Suite/scripts/ks-lock.sh --device emulator`: compile APKs first under `quiet-build.sh`, then acquire the emulator lock only for device commands with a hard `240s` instrumentation timeout.
4. **Tier 1 & Compose `@Preview` first:** Run `:shared:test` / `:mobile:android:testDebugUnitTest` (including `runComposeUiTest`) before booting any AVD. Add/maintain `@Preview` functions (Light/Dark, EN/HI) on new/revised screens; when `command -v android` exists, run `quiet-build.sh android preview render --component-tree` and `android docs search` before booting `ks-phone-36`.
5. **Single-emulator & zero-disruption UI checks:**
   - Run Tier 2 background smoke tests via `KS-Suite/scripts/test-android-bg.sh <apk> <pkg.dev> <activity> --avd phone` (uses headless `ks-phone-36`, stops other running AVDs first).
   - **NEVER** use `settings put global overlay_display_devices` on the physical test phone.
   - Verify screens via `android layout --device <serial> --pretty` when `android` exists (fallback `uiautomator dump /data/local/tmp/ui.xml` for `en` + `hi` parity and no clipped text); prefer `android screen capture --annotate` on custom Canvas/failures and `android install` for fast incremental deploys. Capture plain PNG screenshots **only on failure** or explicit pre-release pixel gates.
   - Any Tier 3 physical test phone run MUST acquire `KS-Suite/scripts/ks-lock.sh --device pixel` and assert a `*.dev` package ID.
6. **Local release smoke-test:** Pass `-Pandroid.injected.build.abi=arm64-v8a` when checking release APK shrinking locally.

## Terse Return Format (Mandatory)
Return ONLY:
```text
STATUS: PASS | FAIL | BLOCKED
EXIT: <int>
FILES: <comma-separated modified paths or none>
TESTS: <host: X/Y, avd: X/Y or skipped>
LOG: <failure log or xml/png path on failure, else none>
NOTES: <max 2 short bullets if needed>
```
