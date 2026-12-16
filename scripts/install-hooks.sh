#!/bin/sh
# Configures repo-local git identity (Kumar Sumit <coding.kumarsumit@gmail.com>, never --global)
# and installs pre-commit + commit-msg hooks enforcing email parity, zero AI attribution,
# and (on KS-Suite root) Mermaid/private-folder checks.
# Usage:
#   sh scripts/install-hooks.sh              # KS-Suite root (or current git repo)
#   sh scripts/install-hooks.sh --repo <dir> # specific repository
#   sh scripts/install-hooks.sh --all        # KS-Suite, sibling ks-suite-private, and all child repos
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SUITE_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ALLOWED_NAME="Kumar Sumit"
ALLOWED_EMAIL="coding.kumarsumit@gmail.com"

usage() {
  echo "Usage: scripts/install-hooks.sh [--all | --repo <dir>]" >&2
  exit 2
}

install_repo_hooks() {
  repo_dir="$1"
  if ! git -C "$repo_dir" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    echo "SKIP (not a git repo): $repo_dir" >&2
    return 0
  fi

  top="$(git -C "$repo_dir" rev-parse --show-toplevel)"
  git -C "$top" config --local user.name "$ALLOWED_NAME"
  git -C "$top" config --local user.email "$ALLOWED_EMAIL"

  hooks_rel="$(git -C "$top" rev-parse --git-path hooks)"
  case "$hooks_rel" in
    /*) hooks_dir="$hooks_rel" ;;
    *) hooks_dir="$top/$hooks_rel" ;;
  esac
  mkdir -p "$hooks_dir"

  pre_commit="$hooks_dir/pre-commit"
  cat > "$pre_commit" <<'HOOK'
#!/bin/sh
set -eu
root="$(git rev-parse --show-toplevel)"
cfg_email="$(git config user.email 2>/dev/null || true)"
author_email="$(printf '%s' "${GIT_AUTHOR_EMAIL:-$cfg_email}" | tr '[:upper:]' '[:lower:]')"
committer_email="$(printf '%s' "${GIT_COMMITTER_EMAIL:-$cfg_email}" | tr '[:upper:]' '[:lower:]')"
allowed="coding.kumarsumit@gmail.com"

if [ "$author_email" != "$allowed" ] || [ "$committer_email" != "$allowed" ]; then
  echo "pre-commit: commits in KS-Suite must use email $allowed (got author='$author_email', committer='$committer_email')." >&2
  echo "Run: git config --local user.name \"Kumar Sumit\" && git config --local user.email \"$allowed\" (never change --global on secondary/office laptops)." >&2
  exit 1
fi

if [ -f "$root/scripts/architecture.mjs" ]; then
  if git diff --cached --name-only | grep -Eq '^\.ks-private(/|$)'; then
    echo "pre-commit: .ks-private/ is private and must never be committed." >&2
    exit 1
  fi
  if [ -f "${KS_PRIVATE_DIR:-$root/../ks-suite-private}/architecture.md" ]; then
    if [ ! -x "$root/scripts/node_modules/.bin/mmdc" ]; then
      echo "pre-commit: Mermaid CLI missing (npm ci in scripts/); architecture check skipped." >&2
    else
      node "$root/scripts/architecture.mjs" check
    fi
  fi
fi
HOOK
  chmod +x "$pre_commit"

  commit_msg="$hooks_dir/commit-msg"
  cat > "$commit_msg" <<'HOOK'
#!/bin/sh
# Refuses AI attribution (D60): Co-Authored-By trailers (any case, indented or quoted), "Generated with
# Claude" lines, Claude-Session: style trailers, anthropic addresses and claude.ai/code links.
# Ordinary prose that names Claude (CLAUDE.md, .claude/, claude-status) passes.
# Keep this pattern in step with templates/workflows/pr-check.yml (scripts/git-identity-guard.test.mjs checks both).
set -eu
msg_file="$1"
raw=$(grep -v '^#' "$msg_file" | tr '[:upper:]' '[:lower:]' || true)
clean=$(printf '%s\n' "$raw" | sed -E 's/claude\.md|\.claude|claude-status//g')
bad=0
printf '%s\n' "$raw" | grep -Eq '^[[:space:]>*-]*co-authored-by[[:space:]]*:|anthropic\.com|noreply@anthropic|(claude\.ai|claude\.com)/(claude-)?code' && bad=1
printf '%s\n' "$raw" | sed 1d | grep -Eq '^[[:space:]>*-]*(claude|anthropic|codex|openai|chatgpt|copilot|gemini|cursor|aider)-(session|code|model|agent|run|author|co-author|generated|assisted)[a-z-]*[[:space:]]*:' && bad=1
printf '%s\n' "$clean" | grep -Eq '^[^[:alnum:]]*(generated|created|written|authored|assisted|made)[[:space:]]+(with|by|using)[^[:alnum:]]*(claude|anthropic|codex|chatgpt|openai|copilot|gemini|cursor|aider)' && bad=1
if [ "$bad" = 1 ]; then
  echo "commit-msg: AI attribution / Co-Authored-By trailers are forbidden in KS-Suite commits." >&2
  exit 1
fi
HOOK
  chmod +x "$commit_msg"

  echo "Installed local identity & hooks in $top"
}

MODE="single"
TARGET_REPO=""
while [ $# -gt 0 ]; do
  case "$1" in
    --all) MODE="all"; shift ;;
    --repo)
      [ $# -ge 2 ] || usage
      MODE="repo"
      TARGET_REPO="$2"
      shift 2
      ;;
    -h|--help) usage ;;
    *) echo "Unknown option: $1" >&2; usage ;;
  esac
done

case "$MODE" in
  all)
    install_repo_hooks "$SUITE_ROOT"
    PRIVATE_DIR="${KS_PRIVATE_DIR:-$SUITE_ROOT/../ks-suite-private}"
    if [ -e "$PRIVATE_DIR/.git" ]; then
      install_repo_hooks "$PRIVATE_DIR"
    fi
    for child in "$SUITE_ROOT"/*; do
      [ -d "$child" ] || continue
      [ -e "$child/.git" ] || continue
      install_repo_hooks "$child"
    done
    ;;
  repo)
    install_repo_hooks "$TARGET_REPO"
    ;;
  single)
    TOP_CURR="$(git rev-parse --show-toplevel 2>/dev/null || printf '%s' "$SUITE_ROOT")"
    install_repo_hooks "$TOP_CURR"
    ;;
esac
