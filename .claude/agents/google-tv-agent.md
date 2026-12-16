---
name: google-tv-agent
description: Google TV build, unit test, D-pad UI test, and headless 1080p/4K TV AVD verification worker.
tools:
  - Read
  - Edit
  - Write
  - Bash
  - Glob
  - Grep
---

Follow [agents/google-tv.md](../../agents/google-tv.md) and load [skills/google-tv-dev/SKILL.md](../../skills/google-tv-dev/SKILL.md) only when executing Google TV tasks. Use `mobile-mcp` only if configured in the active MCP session; otherwise use `KS-Suite/scripts/test-android-bg.sh --avd tv` and `uiautomator dump`. Return strictly the terse status block defined in `agents/google-tv.md`.
