#!/bin/bash
# Connects the test Google TV and the test phone over ADB wireless debugging.
# The TV's address is not kept in this repository: set KS_TV_ADDR (host:port; the value is in devices.md of the
# private repository). Without it the TV is skipped and the phone is still looked up through mDNS.
# Usage:
#   scripts/adb-devices.sh
set -euo pipefail

TV_ADDR="${KS_TV_ADDR:-}"

if [[ -n "$TV_ADDR" ]]; then
  echo "Connecting test TV ($TV_ADDR)..."
  adb connect "$TV_ADDR" >/dev/null 2>&1 || true
else
  echo "KS_TV_ADDR is not set: skipping the test TV (its address is in devices.md of the private repository)." >&2
fi

# Discover the test phone's wireless debugging endpoint via mDNS (the port changes after reconnect).
while IFS= read -r line; do
  if [[ "$line" == *"_adb-tls-connect._tcp"* || "$line" == *"_adb._tcp"* ]]; then
    addr="$(printf '%s\n' "$line" | awk '{print $NF}')"
    if [[ -n "$addr" && "$addr" != "$TV_ADDR" ]]; then
      echo "Connecting mDNS ADB device ($addr)..."
      adb connect "$addr" >/dev/null 2>&1 || true
    fi
  fi
done < <(adb mdns services 2>/dev/null || true)

adb devices -l
