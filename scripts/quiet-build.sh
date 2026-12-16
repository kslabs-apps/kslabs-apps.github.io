#!/usr/bin/env bash
# Serialized build wrapper for 16 GB RAM Mac:
# - Acquires /tmp/ks-build.lock via scripts/ks-lock.sh
# - Auto-stops running Gradle daemons before Cargo/Tauri builds (reclaims 3-5 GB RAM)
# - Suppresses passing build chatter; keeps full failure log path + filtered error lines
set -euo pipefail

[[ $# -gt 0 ]] || { echo "Usage: scripts/quiet-build.sh <command...>" >&2; exit 2; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOCK_SCRIPT="$SCRIPT_DIR/ks-lock.sh"
LOG_DIR="${KS_BUILD_LOG_DIR:-/tmp/ks-build-logs}"
mkdir -p "$LOG_DIR"

if [[ "${KS_IN_BUILD_LOCK:-0}" != "1" ]]; then
  export KS_IN_BUILD_LOCK=1
  exec "$LOCK_SCRIPT" --build --timeout "${KS_LOCK_TIMEOUT:-900}" -- "$0" "$@"
fi

# Reclaim Gradle daemon memory before launching Rust / Tauri compilation
CMD_BASE="$(basename "${1:-}")"
CMD_LINE="$*"
if [[ "$CMD_BASE" == "cargo" || "$CMD_LINE" == *"tauri build"* || "$CMD_LINE" == *"cargo "* ]]; then
  if pgrep -f "GradleDaemon" >/dev/null 2>&1; then
    if [[ -x "./gradlew" ]]; then
      ./gradlew --stop >/dev/null 2>&1 || true
    elif command -v gradle >/dev/null 2>&1; then
      gradle --stop >/dev/null 2>&1 || true
    fi
  fi
fi

LOG_FILE=$(mktemp "$LOG_DIR/ks-build.XXXXXX")
START_TS=$(date +%s)
RUN_DONE=0

cleanup() {
  if [[ "$RUN_DONE" -eq 0 && -f "$LOG_FILE" ]]; then
    rm -f "$LOG_FILE"
  fi
}
trap cleanup EXIT INT TERM

set +e
"$@" >"$LOG_FILE" 2>&1
EXIT_CODE=$?
set -e
RUN_DONE=1

DURATION=$(( $(date +%s) - START_TS ))

if [[ $EXIT_CODE -eq 0 ]]; then
  echo "BUILD OK (${DURATION}s): $*"
  rm -f "$LOG_FILE"
  exit 0
else
  echo "BUILD FAILED (exit $EXIT_CODE, ${DURATION}s): $*" >&2
  echo "--- Matching error context ---" >&2
  grep -n -E -i -C 2 "(^error(\[|:)|exception|failure:|failed|panicked|unresolved|cannot find|compilation failed)" "$LOG_FILE" | head -n 60 >&2 || true
  echo "--- Tail of output (full log: $LOG_FILE) ---" >&2
  tail -n 20 "$LOG_FILE" >&2 || true
  exit $EXIT_CODE
fi
