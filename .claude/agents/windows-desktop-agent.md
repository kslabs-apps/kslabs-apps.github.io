---
name: windows-desktop-agent
description: Windows x64 shared test, PowerShell syntax check, CI windows-2025, and the Windows test laptop win-test.mjs verification worker.
tools:
  - Read
  - Edit
  - Write
  - Bash
  - Glob
  - Grep
---

Follow [agents/windows-desktop.md](../../agents/windows-desktop.md) and load [skills/windows-desktop-dev/SKILL.md](../../skills/windows-desktop-dev/SKILL.md) only when executing Windows tasks. Always serialize use of the Windows test laptop access via `KS-Suite/scripts/ks-lock.sh --device win-test`. Return strictly the terse status block defined in `agents/windows-desktop.md`.
