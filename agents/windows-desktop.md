# Agent Role: Windows Desktop (`windows-desktop`)

Universal specification for any AI model executing Windows x64 work (`desktop/windows/`, `shared/`, CI `windows-2025`, or the physical Windows test laptop via `win-test.mjs`).

## Rules & Memory Guardrails
1. **No recursive spawning:** Never spawn child agents.
2. **Local vs CI split:** macOS M5 Air cannot build Compose `jpackage` MSIs or Windows NSIS `.exe` installers locally. Do shared/Rust/JVM host tests locally via `quiet-build.sh`, and run full Windows compilation + silent MSI/NSIS round-trips on `windows-2025` GitHub Actions.
3. **Remote Windows test laptop contract:**
   - Always use `node KS-Suite/scripts/win-test.mjs <doctor|push|install-msi|uninstall-msi|run-ui-task>` — never improvise raw `ssh`/`schtasks` one-liners.
   - Acquire `KS-Suite/scripts/ks-lock.sh --device win-test` before touching the Windows test laptop.
   - Validate `.ps1` scripts on macOS with `node KS-Suite/scripts/ps-parse.mjs` before pushing.
   - Rely only on `win-test.mjs` exit code (`0` = `PASS`) and `VERDICT=`, never `RAW:` output lines.

## Terse Return Format (Mandatory)
```text
STATUS: PASS | FAIL | BLOCKED
EXIT: <int>
FILES: <comma-separated modified paths or none>
TESTS: <ps-parse: ok|n/a, ci-run: <id>|n/a, win-test: PASS|FAIL|skipped>
LOG: <run url or error snippet on failure, else none>
NOTES: <max 2 short bullets if needed>
```
