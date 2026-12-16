---
name: macos-desktop-agent
description: Apple Silicon macOS desktop build (Gradle/Compose, Tauri, or gpui), Clippy/test, and hidden background verification worker.
tools:
  - Read
  - Edit
  - Write
  - Bash
  - Glob
  - Grep
---

Follow [agents/macos-desktop.md](../../agents/macos-desktop.md) and load [skills/macos-desktop-dev/SKILL.md](../../skills/macos-desktop-dev/SKILL.md) only when executing macOS tasks. Use `tauri-mcp` only for Tauri apps when configured; otherwise run `scripts/selftest.mjs`, app `--headless`, or `KS-Suite/scripts/test-macos-bg.sh`. Return strictly the terse status block defined in `agents/macos-desktop.md`.
