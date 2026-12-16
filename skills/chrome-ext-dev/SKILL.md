---
name: chrome-ext-dev
description: Build, unit-test, verify EN/HI _locales, and check fixed extension ID parity for ks-download-manager Chrome Extension MV3.
---

# Chrome Extension Development Playbook

1. **Tier 1 (Host build, unit tests, locale parity, fixed ID check):**
   ```bash
   cd shared
   npm run test:extension
   npm run build:extension
   npm run test:lang
   node ../scripts/extension-id.mjs extension/dist/manifest.json ikplfdbdfikcokpegkapjdedlgifmkbe
   ```
2. **DEV & PROD Parity:** Verify both DEV and PROD manifest builds before pushing (`scripts/prepush.sh`).
3. **Manual browser load:** Chrome 137+ disables `--load-extension`; instruct manual reload from `chrome://extensions` > Developer mode > `extension/dist` when UI inspection in real Chrome is needed.
