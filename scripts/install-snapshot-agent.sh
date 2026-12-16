#!/bin/sh
# Installs a daily launchd job (23:00 local, IST) that snapshots the private ks-suite-private/ repo (next to KS-Suite/) with
# `node scripts/architecture.mjs snapshot`: a verified git bundle in ~/KS-Suite-backups/ks-private/,
# 7 daily and 4 weekly kept. Local only; nothing leaves the Mac. Remove it with:
#   launchctl bootout gui/$(id -u)/com.ks-suite.private-snapshot && rm ~/Library/LaunchAgents/com.ks-suite.private-snapshot.plist
set -e
root="$(cd "$(dirname "$0")/.." && pwd)"
node="$(command -v node)"
label=com.ks-suite.private-snapshot
plist="$HOME/Library/LaunchAgents/$label.plist"
mkdir -p "$HOME/KS-Suite-backups/ks-private" "$HOME/Library/LaunchAgents"
cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key><array><string>$node</string><string>$root/scripts/architecture.mjs</string><string>snapshot</string></array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>23</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>$HOME/KS-Suite-backups/ks-private/snapshot.log</string>
  <key>StandardErrorPath</key><string>$HOME/KS-Suite-backups/ks-private/snapshot.log</string>
  <key>LowPriorityIO</key><true/><key>Nice</key><integer>10</integer>
</dict></plist>
PLIST
launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$plist"
echo "Installed $plist (daily at 23:00; a missed run happens at the next wake)."
