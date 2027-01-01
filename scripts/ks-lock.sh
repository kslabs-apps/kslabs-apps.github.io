#!/usr/bin/env bash
# Kernel-enforced advisory file lock for KS-Suite builds and physical devices.
# Uses Python fcntl.flock so OS kernel auto-releases on process exit or SIGKILL
# (no stale lock directories, no TOCTOU races, no rm -rf).
#
# Usage:
#   scripts/ks-lock.sh --build -- <command...>
#   scripts/ks-lock.sh --device <pixel|tv|win-test|mac-gui|emulator> -- <command...>
set -euo pipefail

LOCK_KIND=""
LOCK_NAME=""
TIMEOUT="${KS_LOCK_TIMEOUT:-900}"

usage() {
  echo "Usage: scripts/ks-lock.sh (--build | --device <name>) [--timeout <sec> | --nonblock] -- <cmd...>" >&2
  exit 2
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --build)
      LOCK_KIND="build"
      shift
      ;;
    --device)
      LOCK_KIND="device"
      LOCK_NAME="${2:?Device name required}"
      shift 2
      ;;
    --timeout)
      TIMEOUT="${2:?Timeout seconds required}"
      shift 2
      ;;
    --nonblock)
      TIMEOUT=0
      shift
      ;;
    --)
      shift
      break
      ;;
    -h|--help)
      usage
      ;;
    *)
      echo "ERROR: Unexpected argument '$1' (expected '--' before command)" >&2
      usage
      ;;
  esac
done

[[ -n "$LOCK_KIND" ]] || usage
[[ $# -gt 0 ]] || usage

if [[ "$LOCK_KIND" == "build" ]]; then
  LOCK_FILE="${KS_BUILD_LOCK_FILE:-/tmp/ks-build.lock}"
else
  SAFE_NAME=$(printf '%s' "$LOCK_NAME" | tr -c 'A-Za-z0-9_.-' '_')
  LOCK_DIR="${KS_DEVICE_LOCK_DIR:-$HOME/aiDevTest/locks}"
  mkdir -p "$LOCK_DIR"
  LOCK_FILE="$LOCK_DIR/device-${SAFE_NAME}.lock"
fi

command -v python3 >/dev/null 2>&1 || { echo "ERROR: python3 is required for fcntl.flock" >&2; exit 1; }

exec python3 - "$LOCK_FILE" "$TIMEOUT" "$@" <<'PY'
import fcntl, os, sys, time, subprocess

lock_path = sys.argv[1]
timeout = int(sys.argv[2])
cmd = sys.argv[3:]

os.makedirs(os.path.dirname(os.path.abspath(lock_path)), exist_ok=True)
fd = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o644)
deadline = time.monotonic() + timeout
acquired = False
while True:
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        acquired = True
        break
    except BlockingIOError:
        if time.monotonic() >= deadline:
            break
        time.sleep(0.5)

if not acquired:
    holder = ""
    try:
        os.lseek(fd, 0, os.SEEK_SET)
        holder = os.read(fd, 256).decode("utf-8", errors="replace").strip()
    except OSError:
        pass
    os.close(fd)
    sys.stderr.write(f"LOCK TIMEOUT after {timeout}s on {lock_path} (holder: {holder or 'unknown'})\n")
    sys.exit(75)

os.ftruncate(fd, 0)
os.lseek(fd, 0, os.SEEK_SET)
os.write(fd, f"pid={os.getpid()} started={int(time.time())} cmd={' '.join(cmd[:4])}\n".encode("utf-8"))
os.fsync(fd)

try:
    proc = subprocess.run(cmd)
    rc = proc.returncode
except KeyboardInterrupt:
    rc = 130
finally:
    try:
        fcntl.flock(fd, fcntl.LOCK_UN)
    finally:
        os.close(fd)

sys.exit(rc)
PY
