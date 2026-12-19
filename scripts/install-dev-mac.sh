#!/bin/bash
# Installs ANY verified KS-Suite DEV macOS app (.dmg) strictly into ~/Applications/aiDevTest/ (never /Applications).
# Usage: scripts/install-dev-mac.sh <file.dmg>
#
# The new copy is staged and verified inside the destination folder (same volume, so the swap is two renames)
# before the installed one is touched; the old copy is moved aside, not deleted, until the new one is in place,
# and is put back if anything fails (AST-009). Refuses a running app, a symlinked destination or target, a
# non-DEV bundle, and anything outside ~/Applications/aiDevTest.
set -euo pipefail

dmg="${1:?usage: scripts/install-dev-mac.sh <file.dmg>}"
[[ -f "$dmg" ]] || { echo "not a file: $dmg" >&2; exit 1; }

# The destination, resolved with symlinks followed, must be exactly <real $HOME>/Applications/aiDevTest.
home_real="$(cd "$HOME" && pwd -P)"
expected_dest="$home_real/Applications/aiDevTest"
[[ -L "$HOME/Applications" ]] && { echo "refusing symlinked $HOME/Applications" >&2; exit 1; }
[[ -L "$HOME/Applications/aiDevTest" ]] && { echo "refusing symlinked $HOME/Applications/aiDevTest" >&2; exit 1; }
mkdir -p "$HOME/Applications/aiDevTest"
dest_dir="$(cd "$HOME/Applications/aiDevTest" && pwd -P)"
[[ "$dest_dir" == "$expected_dest" ]] || { echo "unsafe destination: $dest_dir (expected $expected_dest)" >&2; exit 1; }

mount=""
stage=""
keep_stage=0
cleanup() {
  if [[ -n "$stage" && "$stage" == "$dest_dir"/.install.* && -d "$stage" && ! -L "$stage" ]]; then
    if [[ "$keep_stage" -eq 1 ]]; then
      echo "kept $stage (it holds the previous copy): restore it by hand" >&2
    else
      rm -rf -- "${stage:?}"
    fi
  fi
  if [[ -n "$mount" && -d "$mount" ]]; then hdiutil detach -quiet "$mount" || true; fi
}
trap cleanup EXIT

plist="$(hdiutil attach -nobrowse -readonly -plist "$dmg")"
mount="$(printf '%s' "$plist" | /usr/bin/python3 -c '
import plistlib, sys
for e in plistlib.loads(sys.stdin.buffer.read())["system-entities"]:
    if e.get("mount-point"): print(e["mount-point"]); break
')"
[[ -n "$mount" && -d "$mount" && "$mount" == /Volumes/* ]] || { echo "bad mount point: '$mount'" >&2; mount=""; exit 1; }

shopt -s nullglob
apps=("$mount"/*.app)
[[ ${#apps[@]} -eq 1 ]] || { echo "expected exactly one .app in $mount, found ${#apps[@]}" >&2; exit 1; }
src="${apps[0]}"
name="$(basename "$src")"
# "KS Forge DEV.app" and, since the new names, "Karya Code DEV.app": plain letters, digits and spaces only.
name_rule='^[A-Za-z][A-Za-z0-9 ]* DEV\.app$'
[[ "$name" =~ $name_rule ]] || { echo "refusing non-DEV app bundle name: '$name'" >&2; exit 1; }

plist_get() { /usr/libexec/PlistBuddy -c "Print :$2" "$1/Contents/Info.plist" 2>/dev/null || true; }
bundle_id="$(plist_get "$src" CFBundleIdentifier)"
if ! [[ "$bundle_id" =~ ^com\.ks\.[a-z0-9.-]+\.dev$ ]]; then
  echo "refusing bundle ID '$bundle_id': expected com.ks.<app>.dev" >&2
  exit 1
fi

target="$dest_dir/$name"
[[ "$target" == "$expected_dest/$name" && "$target" == *" DEV.app" ]] || { echo "unexpected target: $target" >&2; exit 1; }
[[ -L "$target" ]] && { echo "refusing symlink target: $target" >&2; exit 1; }
if [[ -e "$target" ]] && ps -axo command= | grep -F -- "$target/Contents/MacOS/" | grep -qv 'grep -F'; then
  echo "refusing: $name is running; quit it first" >&2
  exit 1
fi

# Stage inside the destination (same volume) and verify the copy before the installed app is touched.
stage="$(mktemp -d "$dest_dir/.install.XXXXXX")"
ditto "$src" "$stage/$name"
xattr -dr com.apple.quarantine "$stage/$name" 2>/dev/null || true
[[ "$(plist_get "$stage/$name" CFBundleIdentifier)" == "$bundle_id" ]] || { echo "staged copy failed verification: bundle ID differs" >&2; exit 1; }
exe="$(plist_get "$stage/$name" CFBundleExecutable)"
[[ -n "$exe" && -x "$stage/$name/Contents/MacOS/$exe" ]] || { echo "staged copy failed verification: no executable" >&2; exit 1; }

# Swap: keep the old copy beside the new one until the new one is in place. From the first move until the swap is
# known to be complete, the stage is kept on any exit (a signal or an error in between must not delete previous.app).
keep_stage=1
if [[ -e "$target" ]]; then
  mv -- "$target" "$stage/previous.app" || { keep_stage=0; echo "could not move the installed copy aside; nothing changed" >&2; exit 1; }
fi
if ! mv -- "$stage/$name" "$target"; then
  if [[ -e "$stage/previous.app" ]]; then
    if mv -- "$stage/previous.app" "$target"; then
      keep_stage=0
      echo "install failed; previous copy restored" >&2
    else
      echo "install failed and the previous copy could not be restored; it is kept in $stage/previous.app" >&2
    fi
  else
    keep_stage=0
    echo "install failed" >&2
  fi
  exit 1
fi
keep_stage=0
echo "installed: $target ($bundle_id)"
