#!/usr/bin/env bash
# Zero-disruption Android / Google TV background smoke test:
# - Default (Tier 2): headless AVD via scripts/emulators.sh (never touches user's Pixel/TV)
# - NEVER uses `overlay_display_devices` (which creates a floating overlay on the test phone)
# - Tier 3 physical device requires `--physical <serial>` + per-device lock + `*.dev` package ID
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/homebrew/share/android-commandlinetools}}"
ADB="${ADB:-$(command -v adb 2>/dev/null || echo "$SDK/platform-tools/adb")}"

APK_PATH=""
PKG_NAME=""
ACTIVITY_NAME=".MainActivity"
MODE="avd"
AVD_TARGET="phone"
SERIAL=""
ALLOW_STOP=1

usage() {
  cat >&2 <<EOF
Usage: scripts/test-android-bg.sh <apk_path> <package.dev> [activity] [--avd phone|phone-17|tv|lumio | --physical <serial>] [--keep-running]
EOF
  exit 2
}

POSITIONAL=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --avd)
      MODE="avd"
      AVD_TARGET="${2:?AVD target required (phone|phone-17|tv|lumio)}"
      case "$AVD_TARGET" in
        phone|phone-17|tv|lumio) ;;
        *) echo "ERROR: Invalid AVD target '$AVD_TARGET' (expected phone|phone-17|tv|lumio)" >&2; exit 2 ;;
      esac
      shift 2
      ;;
    --physical)
      MODE="physical"
      SERIAL="${2:?Physical adb serial required}"
      shift 2
      ;;
    --keep-running)
      ALLOW_STOP=0
      shift
      ;;
    -h|--help)
      usage
      ;;
    *)
      POSITIONAL+=("$1")
      shift
      ;;
  esac
done

[[ ${#POSITIONAL[@]} -ge 2 ]] || usage
APK_PATH="${POSITIONAL[0]}"
PKG_NAME="${POSITIONAL[1]}"
if [[ ${#POSITIONAL[@]} -ge 3 ]]; then
  ACTIVITY_NAME="${POSITIONAL[2]}"
fi

[[ -f "$APK_PATH" ]] || { echo "ERROR: APK not found: $APK_PATH" >&2; exit 1; }
[[ "$PKG_NAME" == *.dev || "$PKG_NAME" == *.debug ]] || {
  echo "ERROR: Refusing non-DEV package '$PKG_NAME' (must end in .dev or .debug)" >&2
  exit 1
}

if [[ "$MODE" == "physical" ]]; then
  if [[ "${KS_DEVICE_LOCKED:-0}" != "1" ]]; then
    LOCK_NAME="pixel"
    [[ "$AVD_TARGET" == tv* || "$AVD_TARGET" == "lumio" ]] && LOCK_NAME="tv"
    export KS_DEVICE_LOCKED=1
    exec "$SCRIPT_DIR/ks-lock.sh" --device "$LOCK_NAME" -- "$0" "$APK_PATH" "$PKG_NAME" "$ACTIVITY_NAME" --physical "$SERIAL"
  fi
else
  "$SCRIPT_DIR/emulators.sh" start "$AVD_TARGET" --headless >/dev/null
  SERIAL=$("$SCRIPT_DIR/emulators.sh" serial "$AVD_TARGET")
  cleanup_avd() {
    if [[ $ALLOW_STOP -eq 1 ]]; then
      "$SCRIPT_DIR/emulators.sh" stop "$AVD_TARGET" >/dev/null 2>&1 || true
    fi
  }
  trap cleanup_avd EXIT INT TERM
fi

[[ -n "$SERIAL" ]] || { echo "ERROR: Failed to resolve ADB serial" >&2; exit 1; }

"$ADB" -s "$SERIAL" install -r -t "$APK_PATH" >/dev/null
"$ADB" -s "$SERIAL" shell am start -W -n "${PKG_NAME}/${ACTIVITY_NAME}" >/dev/null
sleep 2

XML_REMOTE="/data/local/tmp/ks-ui-dump.xml"
XML_LOCAL=$(mktemp /tmp/ks-ui-dump.XXXXXX.xml)
"$ADB" -s "$SERIAL" shell uiautomator dump "$XML_REMOTE" >/dev/null 2>&1 || true
"$ADB" -s "$SERIAL" pull "$XML_REMOTE" "$XML_LOCAL" >/dev/null 2>&1 || true

if grep -q "$PKG_NAME" "$XML_LOCAL" 2>/dev/null; then
  echo "ANDROID BG SMOKE PASS ($MODE $SERIAL): $PKG_NAME hierarchy verified ($XML_LOCAL)"
  rm -f "$XML_LOCAL"
  exit 0
else
  FAIL_PNG="${TMPDIR:-/tmp}/ks-android-fail-$(date +%Y%m%d-%H%M%S).png"
  "$ADB" -s "$SERIAL" exec-out screencap -p > "$FAIL_PNG" 2>/dev/null || true
  echo "ANDROID BG SMOKE FAIL ($MODE $SERIAL): $PKG_NAME not found in $XML_LOCAL (screenshot: $FAIL_PNG)" >&2
  exit 1
fi
