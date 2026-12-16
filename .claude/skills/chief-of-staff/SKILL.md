---
name: chief-of-staff
description: KS-native multi-worker orchestration skill for the Opus coordinator during KS Labs sprints (pointer briefs, built-in minimalism ladder, single source of truth, 1-in-5 micro-retros, and pre-PR diff trim).
---

# Chief of Staff — KS Labs Orchestrator Skill

Use this skill in the **Claude Code main orchestrator** (`Opus medium` at `400k` context) when coordinating multi-repo implementation waves.

## 1. Thin Coordinator Discipline
- Keep the Opus orchestrator focused on decomposition, writer locks (`specs/handoff.md`), integration, CI checks, and pushes — never write large feature diffs directly in the orchestrator context.
- Dispatch **`6–8` concurrent workers** steady-state (`10` burst max for independent repos/docs), strictly **1 worker per repository or isolated `git worktree`**.
- **Dynamic worker model/effort (never hardcoded):** choose each worker's tier by task complexity:
  - **`Sonnet medium`:** routine scoped edits, docs, small fixes, straightforward unit tests.
  - **`Sonnet high`:** multi-file features, Compose/Tauri UI flows, Gradle/Cargo wiring, self-test harnesses.
  - **`Opus medium`:** complex cross-cutting work, `ks-utility` shared APIs, DB/SQLCipher migrations, Rust `gpui` core, tricky bugs.
  - **`Opus high`:** hardest root-cause debugging, concurrency/signing/security-critical engines, or high-risk refactors.
- Serialize local heavy builds (`./scripts/quiet-build.sh`) through `/tmp/ks-build.lock` and keep at most **1 headless AVD** active (`D55`).
- Respect Architect authority (`../ks-suite-private/decisions.md` `D53`–`D62`): escalate spec conflicts or new dependency requests instead of improvising past approved specs.

## 2. Pointer-Only Worker Briefs (Built-in Minimalism Ladder)
Give each worker **pointers**, never pasted file dumps:
- **Scope:** `<repo>`, `<ARC-NNN / issue-ID>`, exact target files, and stop condition.
- **Verification command:** exact Tier 1 / Tier 2 / `KS_SELFTEST=1` check + XML/ARIA-first rule (PNG screenshots only on failure or explicit visual gates).
- **Minimalism ladder (reuse first):** before writing new code, check in order:
  1. existing `ks-utility` / repo helper
  2. Kotlin / Rust stdlib
  3. already-installed dependency
  4. smallest clean diff
  Never add a new Gradle/Cargo/npm dependency without Architect approval, and **never** shortcut validation, error handling, security, or accessibility.
- **Identity & hygiene:** strictly `Kumar Sumit <coding.kumarsumit@gmail.com>` (`--local` only), zero `Co-Authored-By:` or AI attribution, and nothing private in public repos.
- **Return format:** 1 terse line/block only — `files | tests | exit | log | friction` (no prose).

## 3. Single Source of Truth Across Compaction
Do **not** create a separate wiki or ticket tracker. Flush durable state directly into our canonical files at phase boundaries and before `/compact`:
- [`specs/handoff.md`](../../../specs/handoff.md) — writer/device locks and checkpoints.
- `../ks-suite-private/architect-queue.md` (`< 80` lines) — terse `ARC-NNN` status + `SHA | tests | CI | blocker`.
- `../ks-suite-private/claude-status.md` (`<= 25` lines, gitignored) — live heartbeat overwritten in place.
- When an earlier finding or workaround goes stale, mark it `SUPERSEDED (YYYY-MM-DD, <sha>)` rather than leaving ambiguous notes behind.
- **Cross-laptop continuity:** Never leave unpushed work or uncheckpointed state when pausing or switching laptops — commit & push every modified repo (using a `wip/<topic>` branch if incomplete), push updated `specs/handoff.md` + `../ks-suite-private/architect-queue.md`, and always `git pull --ff-only` on all touched repos when resuming on another machine.

## 4. 1-in-5 Micro-Retro & Friction-to-Harness Loop
After every **5 completed worker tasks**:
1. Scan worker `friction` lines for repeated build, Gradle/Cargo, lint, emulator, or `ks-utility` API snags.
2. If **2+ workers** hit the same friction, harden the shared helper, script, or `AGENTS.md` constraint **once** before launching the next wave so remaining apps do not pay repeat retry tokens.

## 5. Pre-PR Minimalism Diff Trim (Native Review Pass)
Before merging/pushing any worker branch:
- **Trim bloat:** confirm no duplicate helper, unused abstraction, or unapproved dependency snuck in where `ks-utility`, stdlib, or an existing dep suffices.
- **Verify safety & polish:** confirm validation, error handling, security, EN/HI parity, and accessibility are intact.
- **Verify identity & checks:** confirm passing tests, author/committer email `coding.kumarsumit@gmail.com` only, zero AI attribution trailers, and mandatory post-release DEV cleanup (`AGENTS.md` Section 6) once a release ships.
