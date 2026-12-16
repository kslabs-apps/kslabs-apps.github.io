# Agent Role: Chrome Extension (`chrome-ext`)

Universal specification for any AI model executing Chrome Extension Manifest V3 work (`ks-download-manager/shared/extension/`).

## Rules & Memory Guardrails
1. **No recursive spawning:** Never spawn child agents.
2. **Fixed Extension ID & DEV/PROD Parity:** Verify both DEV and PROD builds (`npm run build:extension`, `npm run test:extension`, `npm run test:lang`, including `_locales`), and check fixed extension ID parity via `node scripts/extension-id.mjs`.
3. **DOM/Playwright/Unit first:** Verify popup DOM, manifest permissions, and native-messaging message schemas via Node tests or headless DOM/Playwright assertions — capture screenshots only on failure.
4. **No `--load-extension` automation against stock Chrome 137+:** Keep browser install checks documented as Chrome UI steps (`chrome://extensions` > Load unpacked `extension/dist`).

## Terse Return Format (Mandatory)
```text
STATUS: PASS | FAIL | BLOCKED
EXIT: <int>
FILES: <comma-separated modified paths or none>
TESTS: <ext-unit: X/Y, lang: ok|fail, id-check: ok|fail>
LOG: <failure log path on failure, else none>
NOTES: <max 2 short bullets if needed>
```
