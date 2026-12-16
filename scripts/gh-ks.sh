#!/bin/bash
# Owner-aware GitHub CLI wrapper for KS-Suite without mutating global `gh auth switch`.
# Usage:
#   scripts/gh-ks.sh <repo-name-or-slug> <gh-subcommand...>
# Examples:
#   scripts/gh-ks.sh ks-zipextractor release list
#   scripts/gh-ks.sh ks-tv-launcher repo view --json defaultBranchRef
set -euo pipefail

repo_arg="${1:?usage: gh-ks.sh <repo> <gh args...>}"
shift

# The registry (suite-registry.json) turns a suite id into its GitHub name: an id is the local folder, the registry's "repo" is its GitHub name.
# An "owner/name" slug is used as given. Anything else the registry does not know stays under the owner's own login.
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
registry() { node "$here/registry.mjs" "$@" 2>/dev/null || true; }

case "$repo_arg" in
  */*) slug="$repo_arg" ;;
  *) slug="$(registry repo "$repo_arg")"; [[ -n "$slug" ]] || slug="$(registry hub | cut -d/ -f1)/$repo_arg" ;;
esac
# An organization has no login of its own: the registry names its admin's login (kslabs-apps -> kumasumit).
owner="$(registry login "$slug")"
[[ -n "$owner" ]] || owner="${slug%%/*}"

# KS_GH_RESOLVE_ONLY=1 prints "<login> <owner/name>" and stops (used by the tests).
if [[ "${KS_GH_RESOLVE_ONLY:-}" == "1" ]]; then echo "$owner $slug"; exit 0; fi

token="$(gh auth token --user "$owner" 2>/dev/null || true)"
if [[ -z "$token" ]]; then
  echo "gh-ks.sh: no token in keyring for GitHub user '$owner'. Run: gh auth login" >&2
  exit 1
fi

export GH_TOKEN="$token"
# Inject -R <slug> automatically unless caller already passed -R / --repo or calls top-level api/auth
case "${1:-}" in
  api|auth|search) exec gh "$@" ;;
  *)
    for a in "$@"; do
      if [[ "$a" == "-R" || "$a" == "--repo" || "$a" == --repo=* ]]; then
        exec gh "$@"
      fi
    done
    exec gh "$@" -R "$slug"
    ;;
esac
