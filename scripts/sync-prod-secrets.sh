#!/bin/bash
# The OWNER runs this by hand, in their own Terminal on their own Mac, before the first release:
# it puts each repository's production secrets into its GitHub environment `production` and limits that
# environment to the branch main and the release tags (specs/versioning-signing.md, "Production secrets").
#
#   scripts/sync-prod-secrets.sh                              dry run: shows the plan, changes nothing
#   scripts/sync-prod-secrets.sh --from <folder>              dry run, with one file per secret in <folder>
#   scripts/sync-prod-secrets.sh --apply --from <folder>      does it, after a typed confirmation
#   scripts/sync-prod-secrets.sh --help                       every option
#
# This file only starts sync-prod-secrets.mjs. No secret value ever reaches bash, so `bash -x` has none to show.
set +x
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for tool in node gh git; do
  command -v "$tool" >/dev/null 2>&1 || { echo "sync-prod-secrets: $tool is not installed" >&2; exit 2; }
done
# Debug switches that could make node write what it passes on.
unset NODE_OPTIONS NODE_DEBUG NODE_DEBUG_NATIVE NODE_V8_COVERAGE
exec node "$here/sync-prod-secrets.mjs" "$@"
