---
type: Policy
title: Reusable skills for commands, interface patterns and backend logic
description: "Anything a session builds or runs that another KS-Suite app can reuse is kept as an Agent Skill shared by Claude and Google Antigravity, so the same loop is not repeated in every app."
tags: [policy, skills, reuse, claude, antigravity, ks-utility]
---

# Reusable skills

**Status:** in force (owner, 2026-12-06: "convert the reusable commands or reusable UI design mockups in a skill whenever you think it is something that can be reused across other KS Suite apps… Do the same for backend logic as well… so that they can be reused again, and we don't do the loop cycle again and again."). Made by Claude Opus 5.5 · medium, 2026-12-06, in the KS-Suite orchestrator session.

## Two kinds of reuse

| What is reused | Where it goes |
|---|---|
| **Code**: logic used by more than one app (helpers, components, backend functions) | `ks-utility`, as today ([cross-repo](cross-repo.md)) |
| **Know-how**: how to do something, such as a command sequence, a device test, a release step, an interface pattern with its mockup, or how to wire a backend feature or a `ks-utility` helper into an app | a **skill** |

A skill never holds a copy of code that belongs in `ks-utility`. When a session finds generic logic, it marks it "candidate for ks-utility" in the skill and tells the orchestrator; the skill then explains how to use the helper.

## When to write one

Whenever a session does something a second app will need, it writes or updates the skill in the same piece of work. Examples: a themed, translated desktop menu bar; responsive window handling; serving a DEV build to the Windows laptop; a seeded test server; the signed in-place update check.

If a skill fails or is out of date when used, the session that used it fixes it.

## Format and place

- **Format:** Agent Skills, so Claude and Google Antigravity use the same skills. Each skill is a folder `skills/<name>/` with `SKILL.md`: frontmatter `name` and `description` (when to use it), then short steps, the exact commands, the checks, and a "Made from" line (repository and commit). Optional `scripts/` and `assets/` (mockups, templates).
- **Place:** `ks-suite-private/skills/`, which is private because skills may name devices and addresses. They are linked into `~/.claude/skills/` and Antigravity's `~/.gemini/config/skills/`. `skills/README.md` lists every skill with its description.
- **Never:** secrets, keys, tokens, passwords or signing material.

## Who writes

The session that did the work writes the skill draft in `ks-suite-private/skills/<name>/` (the one exception to "only the KS-Suite session edits" that repository), and lists it in its report. The orchestrator reviews, adds it to the README and commits. One writer per skill folder at a time.

## Planned first skills

- **Testing:** `testing-mac`, `testing-pixel`, `testing-tv`, `testing-windows` (already approved).
- **From the Windows fixes of 2026-12-05:** `compose-desktop-menubar`, `responsive-compose-desktop`.
