#!/bin/sh
# Installs a daily launchd job (22:45 local, IST) that saves the download counts to the private
# ks-suite-private/ repository (next to KS-Suite/) with `node scripts/downloads.mjs --snapshot`:
# downloads/YYYY-MM-DD.json, committed and pushed by `architecture.mjs save`. It uses your normal
# gh sign-in. See specs/download-counts.md. Remove it with:
#   launchctl bootout gui/$(id -u)/com.ks-suite.downloads && rm ~/Library/LaunchAgents/com.ks-suite.downloads.plist
set -e
root="$(cd "$(dirname "$0")/.." && pwd)"
node="$(command -v node)"
gh="$(command -v gh)"
label=com.ks-suite.downloads
plist="$HOME/Library/LaunchAgents/$label.plist"
log="$HOME/KS-Suite-backups/ks-private/downloads.log"
mkdir -p "$HOME/KS-Suite-backups/ks-private" "$HOME/Library/LaunchAgents"
cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key><array><string>$node</string><string>$root/scripts/downloads.mjs</string><string>--snapshot</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$gh"):$(dirname "$node"):/usr/bin:/bin</string></dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>22</integer><key>Minute</key><integer>45</integer></dict>
  <key>StandardOutPath</key><string>$log</string>
  <key>StandardErrorPath</key><string>$log</string>
  <key>LowPriorityIO</key><true/><key>Nice</key><integer>10</integer>
</dict></plist>
PLIST
launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$plist"
echo "Installed $plist (daily at 22:45; a missed run happens at the next wake)."
