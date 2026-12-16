#!/usr/bin/env bash
# Non-destructive, idempotent sync of KS-Suite universal agent configs into child repos.
# - Bash 3.2-safe (no declare -A)
# - Reads suite-registry.json dynamically (includes all apps + ks-utility; each repo's GitHub name goes into its targets.json)
# - Resolves child repos inside SUITE_ROOT/$repo (NOT parent dir)
# - Updates ONLY a bounded <!-- ks-suite:managed --> header block in child CLAUDE.md
#   so each repo's stack/build instructions are never overwritten.
# - Merges ONLY the zero-AI-contributor keys (includeCoAuthoredBy, attribution; D60) from the root
#   .claude/settings.json into each child's .claude/settings.json; every other key is left as is.
set -euo pipefail

SUITE_ROOT="${KS_SUITE_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
REGISTRY="$SUITE_ROOT/suite-registry.json"
DRY_RUN=0
ONLY_REPO=""
INCLUDE_PAUSED=0

usage() {
  echo "Usage: scripts/sync-agent-configs.sh [--dry-run] [--only <repo>] [--include-paused]" >&2
  exit 2
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    --only) ONLY_REPO="${2:?Repo name required}"; shift 2 ;;
    --include-paused) INCLUDE_PAUSED=1; shift ;;
    -h|--help) usage ;;
    *) echo "Unknown flag: $1" >&2; usage ;;
  esac
done

command -v node >/dev/null 2>&1 || { echo "ERROR: node is required" >&2; exit 1; }
[[ -f "$REGISTRY" ]] || { echo "ERROR: Missing $REGISTRY" >&2; exit 1; }

ROWS=$(node -e '
  const fs = require("fs");
  const r = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  const map = r.platformAgents || {};
  const entries = [];
  if (r.utility) entries.push(r.utility);
  for (const a of (r.apps || [])) entries.push(a);
  for (const e of entries) {
    if (e.state === "planned") continue;
    const targets = (e.platforms || []).map(p => map[p] || p).map(x => x.replace(/-desktop$/, "").replace(/-ext$/, ""));
    const agents = (e.platforms || []).map(p => (map[p] || p) + "-agent");
    // Normalize target labels: android-phone, google-tv, macos, windows, chrome
    const cleanTargets = (e.platforms || []).map(p => p === "android" ? "android-phone" : p);
    console.log([e.id, e.state, JSON.stringify([...new Set(cleanTargets)]), JSON.stringify([...new Set(agents)]), e.repo || ""].join("|"));
  }
' "$REGISTRY")

while IFS='|' read -r repo state targetsJson agentsJson ghRepo; do
  [[ -z "$repo" ]] && continue
  if [[ -n "$ONLY_REPO" && "$repo" != "$ONLY_REPO" ]]; then
    continue
  fi
  if [[ "$state" == "paused" && $INCLUDE_PAUSED -eq 0 && -z "$ONLY_REPO" ]]; then
    echo "SKIP (paused; pass --include-paused or --only $repo): $repo"
    continue
  fi
  REPO_PATH="$SUITE_ROOT/$repo"
  if [[ ! -d "$REPO_PATH" ]]; then
    echo "SKIP (not cloned): $repo"
    continue
  fi

  if [[ $DRY_RUN -eq 1 ]]; then
    echo "DRY-RUN SYNC $repo -> .claude/targets.json, .claude/settings.json (attribution keys), .aiignore, .claudeignore, managed CLAUDE.md header"
    continue
  fi

  mkdir -p "$REPO_PATH/.claude"
  # "repo" is the GitHub name from suite-registry.json (the folder and "app" stay the suite id); omitted without one.
  repoLine=""
  [[ -z "$ghRepo" ]] || repoLine="  \"repo\": \"$ghRepo\","
  cat > "$REPO_PATH/.claude/targets.json" <<EOF
{
  "app": "$repo",${repoLine:+
$repoLine}
  "targets": $targetsJson,
  "agents": $agentsJson
}
EOF

  # Zero-AI-contributor guardrail (D60): merge the attribution keys, touch nothing else. A child file that is
  # not valid JSON is left alone and reported (never overwritten).
  node -e '
    const fs = require("fs");
    const [rootPath, childPath] = process.argv.slice(1);
    const root = JSON.parse(fs.readFileSync(rootPath, "utf8"));
    let child = {};
    if (fs.existsSync(childPath)) {
      try { child = JSON.parse(fs.readFileSync(childPath, "utf8")); } catch (e) {
        console.error("KEEP (settings.json is not valid JSON, attribution keys not merged): " + childPath);
        process.exit(0);
      }
    }
    const before = JSON.stringify(child);
    for (const k of ["includeCoAuthoredBy", "attribution"]) {
      const v = root[k];
      if (v === undefined) continue;
      child[k] = (v && typeof v === "object" && child[k] && typeof child[k] === "object") ? { ...child[k], ...v } : v;
    }
    if (JSON.stringify(child) !== before || !fs.existsSync(childPath)) fs.writeFileSync(childPath, JSON.stringify(child, null, 2) + "\n");
  ' "$SUITE_ROOT/.claude/settings.json" "$REPO_PATH/.claude/settings.json"

  # Never overwrite a repo-specific ignore file: copy only when absent or still the canonical copy.
  for f in .aiignore .claudeignore; do
    if [[ -e "$REPO_PATH/$f" ]] && ! head -n1 "$REPO_PATH/$f" | grep -Eq '^# (Canonical AI ignore rules for KS-Suite|Auto-synced from .aiignore)'; then
      echo "KEEP (repo-specific $f, not overwritten): $repo"
    else
      cp "$SUITE_ROOT/$f" "$REPO_PATH/$f"
    fi
  done

  # Prepend/update bounded managed header block in <repo>/CLAUDE.md without wiping repo rules
  node -e '
    const fs = require("fs");
    const claudePath = process.argv[1], repo = process.argv[2];
    const start = "<!-- ks-suite:managed:start -->";
    const end = "<!-- ks-suite:managed:end -->";
    const block = [
      start,
      `<!-- Auto-synced from KS-Suite. Read ../AGENTS.md (suite root) for universal rules and .claude/targets.json (this repo) for the target workers of ${repo}. -->`,
      `<!-- Wrap builds with ../scripts/quiet-build.sh (16 GB RAM build lock) and keep tests XML/ARIA-first. -->`,
      end,
    ].join("\n");
    const cur = fs.existsSync(claudePath) ? fs.readFileSync(claudePath, "utf8") : `# ${repo}\n`;
    const re = /<!-- ks-suite:managed:start -->[\s\S]*?<!-- ks-suite:managed:end -->\r?\n?/;
    const next = re.test(cur) ? cur.replace(re, block + "\n") : block + "\n\n" + cur;
    fs.writeFileSync(claudePath, next);
  ' "$REPO_PATH/CLAUDE.md" "$repo"

  echo "SYNCED: $repo"
done <<< "$ROWS"
