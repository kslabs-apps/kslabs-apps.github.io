---
name: windows-desktop-dev
description: Validate PowerShell scripts, run host shared tests, trigger windows-2025 CI, and run serialized tests on the Windows test laptop via win-test.mjs.
---

# Windows Desktop Development Playbook

1. **Tier 1 (Shared host tests + PowerShell parser on macOS):**
   ```bash
   node ../scripts/ps-parse.mjs scripts/windows/*.ps1
   ```
   Run Rust workspace / `:shared:desktopTest` through `../scripts/quiet-build.sh`.
2. **Tier 2 (CI `windows-2025`):**
   - Rely on `pr-check.yml` / `ci.yml` (`windows-2025`) to build `.msi` / NSIS `.exe` and run silent install/start/uninstall.
3. **Tier 3 (Physical Windows 11 test laptop):**
   ```bash
   ../scripts/ks-lock.sh --device win-test -- node ../scripts/win-test.mjs doctor
   ../scripts/ks-lock.sh --device win-test -- node ../scripts/win-test.mjs run-ui-task <script.ps1> 'C:\ks-windows-test\<app>\status.txt' 900 -- ...
   ```
   - Check `win-test.mjs` exit code (`0` = `PASS`) and `VERDICT=`, never `RAW:` lines.
