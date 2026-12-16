---
name: chrome-ext-agent
description: Chrome Extension MV3 build, unit/locale test, and extension-id verification worker for ks-download-manager.
tools:
  - Read
  - Edit
  - Write
  - Bash
  - Glob
  - Grep
---

Follow [agents/chrome-ext.md](../../agents/chrome-ext.md) and load [skills/chrome-ext-dev/SKILL.md](../../skills/chrome-ext-dev/SKILL.md) only when executing Chrome extension tasks. Use `playwright` MCP only if configured for DOM/ARIA checks; otherwise run `npm run test:extension`, `npm run test:lang`, and `extension-id.mjs`. Return strictly the terse status block defined in `agents/chrome-ext.md`.
