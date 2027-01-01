# KS Project — Workspace Rules

Root workspace for KS Labs apps. Keep this file `<= 2.5 KB`; detailed rules live in `KS-Suite/AGENTS.md` and each repo's `AGENTS.md` / `CLAUDE.md`.

## Layout
- `KS-Suite/` — Hub repo (`kslabs-apps/kslabs-apps.github.io`), scripts, root `AGENTS.md`, and child app repos.
- `ks-suite-private/` — Private architecture, decisions (`decisions.md`), devices, and specs (`neon-specs/`). Never leak private device details into public repos.
- `worktrees/<track>` — Isolated git worktrees for parallel branches. Never edit a repo locked by another session or a `paused` app (`D40`).

## Non-Negotiable Rules
- **D60 Commit Identity:** Use repo-local `Kumar Sumit <coding.kumarsumit@gmail.com>` only. Zero AI attribution, zero `Co-Authored-By:` trailers, and never alter `--global` git config or pass inline `-c user.email=...`.
- **D85 Owner Approval Gate:** Never `git push`, `gh pr merge`, `git tag`, `gh release`, or `gh repo create` without explicit owner YES.
- **D74 DEV-First & Zero Disruption:** Test on `*.dev` packages (`aiDevTest/` on macOS/devices) and hold `scripts/ks-lock.sh --device <name>` for physical hardware. Never use `overlay_display_devices` on the phone or install anything on the test projector.
- **Build Serialization (16 GB M5 Air):** Run all `./gradlew`, `cargo`, and `npm run tauri` builds through `KS-Suite/scripts/quiet-build.sh <cmd...>`. Keep only one emulator running at a time.
- **SSD Floor (512 GB):** Keep `>= 25 GiB` free disk space; clean merged worktrees and temporary build caches before starting heavy builds.
- **D80 Regression Tests:** Every bug becomes a lasting test (unit test and/or device check) referenced by issue ID in `specs/issues.md`.
- **Secrets:** Never commit or print `*.jks`, `*.keystore`, `*.p12`, `*.pem`, `keystore.properties`, `SIGNING_*`, or `KS_UPDATE_KEY`.

## Antigravity Swarm Routing
- Stay on `Orchestrator (Neon)` for single-track work, rebases, and release driving.
- When calling `swarm(action="add", ...)` or `invoke_subagent(...)`, **always** pass an explicit `model: "Gemini Helium (Low|Medium|High|XHigh)"` (never omit `model` / inherit `Orchestrator (Neon)`).
- Use `swarm(action="model", ...)` to change a worker's model instead of `kill` + `add`.
