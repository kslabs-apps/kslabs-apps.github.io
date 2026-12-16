---
name: macos-desktop-dev
description: Build and test Apple Silicon (arm64) macOS apps (Compose Desktop, Tauri 2, or pure Rust gpui) without stealing focus or exceeding 16 GB RAM.
---

# macOS Desktop Development Playbook

1. **Tier 1 (Always wrap with `quiet-build.sh` — auto-stops Gradle daemons before Cargo):**
   - Tauri (`shared/src-tauri` layout):
     ```bash
     cd shared && ../..//scripts/quiet-build.sh npm test
     ../../scripts/quiet-build.sh cargo test --manifest-path shared/src-tauri/Cargo.toml --workspace
     ../../scripts/quiet-build.sh cargo clippy --manifest-path shared/src-tauri/Cargo.toml --all-targets -- -D warnings
     ```
   - Pure Rust (`gpui` workspace, e.g. `ks-code`):
     ```bash
     ../scripts/quiet-build.sh cargo test --workspace
     ../scripts/quiet-build.sh cargo clippy --all-targets -- -D warnings
     ```
   - Compose Desktop:
     ```bash
     ../scripts/quiet-build.sh ./gradlew :desktop:mac:test
     ```
2. **Tier 2 (Zero-focus-steal background smoke check):**
   ```bash
   ../scripts/test-macos-bg.sh .
   ```
3. **DEV `.dmg` Install (strictly `~/Applications/aiDevTest/`):**
   ```bash
   ../scripts/install-dev-mac.sh <path/to/app-dev-arm64.dmg>
   ```
4. **Rule:** Apple Silicon `arm64` only. Keep `arm64` in `.dmg` filenames.
