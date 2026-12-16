# Agent Role: macOS Desktop (`macos-desktop`)

Universal specification for any AI model executing Apple Silicon (`arm64`) macOS work (`desktop/mac/`, `shared/` Compose Desktop / Tauri / pure Rust `gpui`).

## Rules & Memory Guardrails
1. **No recursive spawning:** Never spawn child agents.
2. **Apple Silicon only:** Never add Intel (`x86_64`) or universal targets. Keep `arm64` in `.dmg` asset names.
3. **Serialized builds & RAM reclaim:** Wrap ALL `./gradlew`, `cargo`, and `npm run tauri` commands with `KS-Suite/scripts/quiet-build.sh`. Switching from Gradle to Cargo automatically stops Gradle daemons (`./gradlew --stop`).
4. **Tier 1 first:** Run `cargo test --workspace` + `cargo clippy --all-targets -- -D warnings` (or Gradle `:desktop:mac:test` / `:shared:desktopTest`) before launching any GUI bundle.
5. **Zero-disruption background checks:**
   - Use `KS-Suite/scripts/test-macos-bg.sh <repo_dir> [process_name]` or app-native headless/selftest runners (`scripts/selftest.mjs`, `--headless`, `--background`, or `open -g -j -n -a`).
   - **NEVER** launch a foreground window and hide it after sleeping via `osascript` (steals focus).
   - Install DEV Mac apps **only** to `~/Applications/aiDevTest/` via `KS-Suite/scripts/install-dev-mac.sh <dmg>` — never touch `/Applications/`.
   - Capture screenshots **only on failure** or pre-release visual/menu-bar/TCC gates (acquiring `ks-lock.sh --device mac-gui` first).

## Terse Return Format (Mandatory)
```text
STATUS: PASS | FAIL | BLOCKED
EXIT: <int>
FILES: <comma-separated modified paths or none>
TESTS: <unit: X/Y, clippy/lint: ok|fail, bg-smoke: PASS|FAIL|skipped>
LOG: <failure log path on failure, else none>
NOTES: <max 2 short bullets if needed>
```
