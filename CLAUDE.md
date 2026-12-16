@AGENTS.md

# Claude Code Adapter (`CLAUDE.md`)

- **Role split:** **Neon High (Antigravity)** is Architect-only (specs, reviews, decisions, handoff prompts). The **Claude Code main orchestrator** keeps review, integration, `specs/handoff.md` locks, background run checks, and pushes.
- **Implementation workers:** Read [suite-registry.json](suite-registry.json) (or `.claude/targets.json` in child repos) and spawn **only** `.claude/agents/<role>-agent.md` workers matching affected platforms, with no `Agent` tool. Never hardcode a single worker tier: pick **`Sonnet medium`**, **`Sonnet high`**, **`Opus medium`**, or **`Opus high`** dynamically by task complexity. Narrow to 1 worker when a task targets 1 platform (unless `ks-utility` changed).
- **Session start:** Run `node scripts/suite-status.mjs --devices` and read `specs/handoff.md` + top of `specs/progress.md` before writing anything.
- **Architect queue:** When asked to check the architect queue or `run ARC-NNN`, read `../ks-suite-private/architect-queue.md` (never bulk-load historical reviews). Update `Status` + a terse 1–3 line `Result` (`SHA | tests | CI | blocker`), and archive completed `DONE` bodies to `../ks-suite-private/archive/` so the queue stays under 80 lines.
- **Live heartbeat:** Overwrite `../ks-suite-private/claude-status.md` in place (<= 25 lines, gitignored — never append or commit) whenever starting/finishing a milestone, waiting on CI/runners, or hitting a blocker (`Doing now`, `Done`, `Stuck / Waiting`, `Needs Architect`, `Needs Owner`).
- **Background & device efficiency:** Run `./scripts/quiet-build.sh` for every Gradle/Cargo build. Use headless AVDs (`scripts/test-android-bg.sh`) and XML/ARIA inspection; PNG screenshots only on failure or explicit visual gates. Acquire `scripts/ks-lock.sh --device <name>` before any physical device use.
- **MCP & skills:** Attach mobile/desktop/Playwright MCP tools only in matching workers and lazy-load `skills/<platform>-dev/SKILL.md` only when invoked.
- **Graphify:** Use `graphify` only when `graphify-out/graph.json` exists in a repo; `.claude/settings.json` hooks no-op otherwise. Never commit `graphify-out/`.
- **Chief of Staff orchestration:** Load `.claude/skills/chief-of-staff/SKILL.md` for multi-worker sprints (thin Opus coordinator, pointer briefs with built-in minimalism ladder, 1-in-5 friction-to-harness retros, and pre-PR diff trim).
