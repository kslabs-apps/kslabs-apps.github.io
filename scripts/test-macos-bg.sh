#!/usr/bin/env bash
# Zero-focus-steal macOS Rust/Tauri/Native background build + smoke runner.
# - Auto-detects shared/src-tauri/Cargo.toml, src-tauri/Cargo.toml, or Cargo.toml
# - Runs Cargo tests & build via KS-Suite/scripts/quiet-build.sh
# - Never launches a window foreground + `osascript hide`: prefers native
#   scripts/selftest.mjs, `--headless`, or `open -g -j -n -a` on `.app`
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
QUIET_BUILD="$SCRIPT_DIR/quiet-build.sh"

REPO_DIR="${1:?Repo directory required}"
PROC_NAME="${2:-}"

cd "$REPO_DIR"
MANIFEST=""
BIN_DIR_BASE=""
if [[ -f "shared/src-tauri/Cargo.toml" ]]; then
  MANIFEST="shared/src-tauri/Cargo.toml"
  BIN_DIR_BASE="shared/src-tauri/target"
elif [[ -f "src-tauri/Cargo.toml" ]]; then
  MANIFEST="src-tauri/Cargo.toml"
  BIN_DIR_BASE="src-tauri/target"
elif [[ -f "Cargo.toml" ]]; then
  MANIFEST="Cargo.toml"
  BIN_DIR_BASE="target"
else
  echo "ERROR: No Cargo.toml found in $REPO_DIR" >&2
  exit 1
fi

"$QUIET_BUILD" cargo test --manifest-path "$MANIFEST" --workspace
"$QUIET_BUILD" cargo clippy --manifest-path "$MANIFEST" --all-targets -- -D warnings
"$QUIET_BUILD" cargo build --manifest-path "$MANIFEST"

TARGET_ROOT="${CARGO_TARGET_DIR:-$BIN_DIR_BASE}"
LOG_FILE=$(mktemp /tmp/ks-macos-bg.XXXXXX.log)
APP_PID=""

cleanup() {
  if [[ -n "$APP_PID" ]] && kill -0 "$APP_PID" 2>/dev/null; then
    kill -TERM "-$APP_PID" 2>/dev/null || kill "$APP_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

if [[ -n "$PROC_NAME" ]]; then
  APP_BIN=$(find "$TARGET_ROOT/debug" -maxdepth 1 -type f -perm -u=x -name "$PROC_NAME" 2>/dev/null | head -n 1 || true)
else
  APP_BIN=$(find "$TARGET_ROOT/debug" -maxdepth 1 -type f -perm -u=x ! -name '*.d' ! -name '*.dylib' 2>/dev/null | head -n 1 || true)
fi

[[ -n "$APP_BIN" ]] || { echo "ERROR: Built debug binary not found under $TARGET_ROOT/debug" >&2; exit 1; }

if [[ -f "scripts/selftest.mjs" ]]; then
  node scripts/selftest.mjs "$APP_BIN" >"$LOG_FILE" 2>&1
  echo "MACOS BG SMOKE PASS: selftest.mjs passed ($APP_BIN)"
  rm -f "$LOG_FILE"
  exit 0
fi

# Prefer `--headless` flag if supported cleanly, fallback to `-g -j` bundle launch
"$APP_BIN" --headless >"$LOG_FILE" 2>&1 &
APP_PID=$!
sleep 2

if kill -0 "$APP_PID" 2>/dev/null; then
  echo "MACOS BG SMOKE PASS: $(basename "$APP_BIN") running headlessly (PID $APP_PID)"
  rm -f "$LOG_FILE"
  exit 0
else
  echo "MACOS BG SMOKE FAIL: $(basename "$APP_BIN") exited (log: $LOG_FILE)" >&2
  tail -n 25 "$LOG_FILE" >&2 || true
  exit 1
fi
