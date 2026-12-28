#!/bin/sh
# Android phone and Google TV emulators for testing the KS-Suite apps on this Mac.
# See specs/testing.md. Development tool only; nothing here is shipped.
#
#   scripts/emulators.sh create                 # create the canonical AVDs (if missing)
#   scripts/emulators.sh start phone|phone-17|tv|lumio  # boot one (add --headless for no window)
#   scripts/emulators.sh stop  phone|phone-17|tv|lumio  # shut it down
#   scripts/emulators.sh list                   # AVDs and running devices
#   scripts/emulators.sh serial phone|phone-17|tv|lumio # adb serial of the running one
#   scripts/emulators.sh prune                  # remove any non-canonical ks-* AVDs
#
# Canonical AVDs (4 total — keep only these):
#   ks-phone-36         (phone,    Android 16 phone,       emulator-5554)
#   ks-tv-36            (tv,       Android 16 Google TV,   emulator-5556)
#   lumio-9-55in-tv14   (lumio,    Lumio Vision 9 TV 14,   emulator-5558)
#   ludo-android17      (phone-17, Android 17 phone,       emulator-5560)
#
# Needs: the SDK packages emulator, platform-tools,
#   system-images;android-36;google_apis;arm64-v8a
#   system-images;android-36;android-tv;arm64-v8a
#   system-images;android-34;google-tv;arm64-v8a
set -eu

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/homebrew/share/android-commandlinetools}}"
AVDMANAGER="$SDK/cmdline-tools/latest/bin/avdmanager"
EMULATOR="$SDK/emulator/emulator"
ADB="$SDK/platform-tools/adb"
export ANDROID_HOME="$SDK" ANDROID_SDK_ROOT="$SDK"

PHONE_AVD=ks-phone-36
TV_AVD=ks-tv-36
LUMIO_AVD=lumio-9-55in-tv14
PHONE17_AVD=ludo-android17

PHONE_PORT=5554    # adb serial emulator-5554
TV_PORT=5556       # adb serial emulator-5556
LUMIO_PORT=5558    # adb serial emulator-5558
PHONE17_PORT=5560  # adb serial emulator-5560

avd_of() {
  case "$1" in
    phone) echo "$PHONE_AVD" ;;
    phone-17) echo "$PHONE17_AVD" ;;
    tv) echo "$TV_AVD" ;;
    lumio) echo "$LUMIO_AVD" ;;
    *) echo "phone, phone-17, tv or lumio, not '$1'" >&2; exit 2 ;;
  esac
}
port_of() {
  case "$1" in
    phone) echo "$PHONE_PORT" ;;
    phone-17) echo "$PHONE17_PORT" ;;
    tv) echo "$TV_PORT" ;;
    lumio) echo "$LUMIO_PORT" ;;
  esac
}

has_avd() { "$EMULATOR" -list-avds 2>/dev/null | grep -qx "$1"; }

# The AVD running on an adb serial, or nothing when no emulator is there. Another app's
# own AVD can hold one of our fixed ports, so every command checks the name before it
# uses a serial: it never reports or stops an emulator that is not the one asked for.
avd_on() { # serial
  "$ADB" devices | grep -q "^$1[[:space:]]" || return 0
  "$ADB" -s "$1" emu avd name 2>/dev/null | head -n 1 | tr -d '\r'
}
check_port() { # serial avd; fails when another AVD holds the port
  on=$(avd_on "$1")
  [ -z "$on" ] || [ "$on" = "$2" ] && return 0
  echo "$1 is AVD '$on', not $2: another emulator holds port ${1#emulator-}. Stop that one first (adb -s $1 emu kill, if it is yours)." >&2
  return 1
}

create_one() { # name image device
  if has_avd "$1"; then echo "$1: exists"; return; fi
  [ -f "$SDK/$(echo "$2" | tr ";" "/")/package.xml" ] || { echo "missing SDK package: $2 (sdkmanager \"$2\")" >&2; return 1; }
  echo no | "$AVDMANAGER" create avd -n "$1" -k "$2" -d "$3" >/dev/null 2>"${TMPDIR:-/tmp}/avdmanager-$1.log" || true
  [ -f "$HOME/.android/avd/$1.avd/config.ini" ] || { echo "$1: avdmanager failed (log: ${TMPDIR:-/tmp}/avdmanager-$1.log)" >&2; return 1; }
  # Hardware keyboard on, so the Mac's arrow keys, Enter and Esc act as the D-pad, OK and Back.
  printf 'hw.keyboard=yes\nhw.dPad=yes\n' >> "$HOME/.android/avd/$1.avd/config.ini"
  echo "$1: created"
}

case "${1:-}" in
  create)
    rc=0
    create_one "$PHONE_AVD" "system-images;android-36;google_apis;arm64-v8a" pixel_8 || rc=1
    create_one "$TV_AVD" "system-images;android-36;android-tv;arm64-v8a" tv_1080p || rc=1
    create_one "$LUMIO_AVD" "system-images;android-34;google-tv;arm64-v8a" tv_4k || rc=1
    if has_avd "$LUMIO_AVD" && [ -f "$HOME/.android/avd/$LUMIO_AVD.avd/config.ini" ]; then
      cfg="$HOME/.android/avd/$LUMIO_AVD.avd/config.ini"
      grep -vE '^hw\.(ramSize|cpu\.ncore)=' "$cfg" > "$cfg.tmp" && mv "$cfg.tmp" "$cfg"
      printf 'hw.ramSize=3072\nhw.cpu.ncore=4\n' >> "$cfg"
    fi
    has_avd "$PHONE17_AVD" && echo "$PHONE17_AVD: exists" || echo "$PHONE17_AVD: missing (create manually with Android 17 image if needed)"
    exit "$rc"
    ;;
  start)
    which="${2:?phone, phone-17, tv or lumio}"; avd=$(avd_of "$which"); port=$(port_of "$which"); serial="emulator-$port"
    extra=""; allow_multi=0
    shift 2
    for arg in "$@"; do
      case "$arg" in
        --headless) extra="$extra -no-window -no-audio" ;;
        --allow-multi) allow_multi=1 ;;
      esac
    done
    # Single-emulator RAM guard (16 GB Mac): stop other running AVDs before starting a different one
    if [ "$allow_multi" -eq 0 ]; then
      for running in $("$ADB" devices | awk '/^emulator-[0-9]+[[:space:]]+device/ {print $1}'); do
        [ "$running" = "$serial" ] && continue
        echo "Single-emulator rule: stopping $running before starting $avd..." >&2
        "$ADB" -s "$running" emu kill >/dev/null 2>&1 || true
        sleep 2
      done
    fi
    check_port "$serial" "$avd" || exit 1
    if [ -z "$(avd_on "$serial")" ]; then
      # shellcheck disable=SC2086
      nohup "$EMULATOR" -avd "$avd" -port "$port" -no-snapshot-save -no-boot-anim $extra >"${TMPDIR:-/tmp}/$avd.log" 2>&1 &
    fi
    "$ADB" -s "$serial" wait-for-device
    check_port "$serial" "$avd" || exit 1
    i=0
    until [ "$("$ADB" -s "$serial" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do
      i=$((i + 1)); [ "$i" -gt 180 ] && { echo "$avd did not boot in 6 minutes (log: ${TMPDIR:-/tmp}/$avd.log)" >&2; exit 1; }
      sleep 2
    done
    "$ADB" -s "$serial" shell input keyevent 82 >/dev/null 2>&1 || true   # dismiss the lock screen
    echo "$avd booted as $serial"
    ;;
  prune)
    # Keep only the 4 canonical AVDs to save SSD space on 512 GB Mac
    if "$ADB" devices | grep -q '^emulator-'; then
      echo "Stop running emulators before pruning AVDs." >&2; exit 1
    fi
    for existing in $("$EMULATOR" -list-avds 2>/dev/null || true); do
      case "$existing" in
        ks-phone-36|ks-tv-36|ludo-android17|lumio-9-55in-tv14) echo "KEEP: $existing" ;;
        ks-*) echo "DELETE: $existing"; "$AVDMANAGER" delete avd -n "$existing" >/dev/null ;;
      esac
    done
    ;;
  stop)
    which="${2:?phone, phone-17, tv or lumio}"; avd=$(avd_of "$which"); serial="emulator-$(port_of "$which")"
    check_port "$serial" "$avd" || exit 1
    if [ -z "$(avd_on "$serial")" ]; then echo "$avd is not running"; exit 0; fi
    "$ADB" -s "$serial" emu kill >/dev/null 2>&1 || true; echo "stopped $avd ($serial)"
    ;;
  serial)
    which="${2:?phone, phone-17, tv or lumio}"; avd=$(avd_of "$which"); serial="emulator-$(port_of "$which")"
    check_port "$serial" "$avd" || exit 1
    echo "$serial"
    ;;
  list)
    "$EMULATOR" -list-avds; "$ADB" devices
    ;;
  *)
    sed -n '2,21p' "$0"; exit 2
    ;;
esac
