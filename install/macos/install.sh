#!/usr/bin/env bash
set -euo pipefail

BINARY_SOURCE="${1:-}"
if [[ -z "$BINARY_SOURCE" || ! -f "$BINARY_SOURCE" ]]; then
  echo "Usage: $0 /path/to/lid-close-alarm-daemon" >&2
  exit 1
fi

INSTALL_DIR="$HOME/.local/bin"
LAUNCH_AGENTS="$HOME/Library/LaunchAgents"
LOG_DIR="$HOME/Library/Logs/lid-close-alarm"
PID_FILE="${HOME}/Library/Application Support/lid-close-alarm/daemon.pid"
mkdir -p "$INSTALL_DIR" "$LAUNCH_AGENTS" "$LOG_DIR"

cp "$BINARY_SOURCE" "$INSTALL_DIR/lid-close-alarm-daemon"
chmod +x "$INSTALL_DIR/lid-close-alarm-daemon"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BINARY_DIR="$(cd "$(dirname "$BINARY_SOURCE")" && pwd)"
ALARM_INSTALLED=0
for candidate in \
  "$BINARY_DIR/default-alarm.wav" \
  "$BINARY_DIR/../default-alarm.wav" \
  "$BINARY_DIR/../../assets/default-alarm.wav" \
  "$SCRIPT_DIR/../../assets/default-alarm.wav"
do
  if [[ -f "$candidate" ]]; then
    cp "$candidate" "$INSTALL_DIR/default-alarm.wav"
    ALARM_INSTALLED=1
    break
  fi
done
if [[ "$ALARM_INSTALLED" -ne 1 ]]; then
  echo "warning: default-alarm.wav not found next to daemon; alarm may be silent" >&2
fi

PLIST_DST="$LAUNCH_AGENTS/com.lidclosealarm.daemon.plist"
sed \
  -e "s|DAEMON_PATH|$INSTALL_DIR/lid-close-alarm-daemon|g" \
  -e "s|HOME|$HOME|g" \
  "$SCRIPT_DIR/com.lidclosealarm.daemon.plist" > "$PLIST_DST"

stop_foreign_daemon() {
  if [[ ! -f "$PID_FILE" ]]; then
    return 0
  fi

  local pid
  pid="$(tr -d '[:space:]' < "$PID_FILE" || true)"
  if [[ -z "$pid" ]] || ! [[ "$pid" =~ ^[0-9]+$ ]]; then
    return 0
  fi

  kill "$pid" 2>/dev/null || true
  for _ in $(seq 1 30); do
    if ! kill -0 "$pid" 2>/dev/null; then
      break
    fi
    sleep 0.1
  done
  kill -9 "$pid" 2>/dev/null || true
}

stop_foreign_daemon
launchctl bootout "gui/$(id -u)" "$PLIST_DST" 2>/dev/null || true
launchctl unload "$PLIST_DST" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST_DST" 2>/dev/null || launchctl load "$PLIST_DST"
echo "Installed and started launchd agent at $PLIST_DST"
