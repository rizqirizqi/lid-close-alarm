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
mkdir -p "$INSTALL_DIR" "$LAUNCH_AGENTS" "$LOG_DIR"

cp "$BINARY_SOURCE" "$INSTALL_DIR/lid-close-alarm-daemon"
chmod +x "$INSTALL_DIR/lid-close-alarm-daemon"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLIST_DST="$LAUNCH_AGENTS/com.lidclosealarm.daemon.plist"
sed \
  -e "s|DAEMON_PATH|$INSTALL_DIR/lid-close-alarm-daemon|g" \
  -e "s|HOME|$HOME|g" \
  "$SCRIPT_DIR/com.lidclosealarm.daemon.plist" > "$PLIST_DST"

PID_FILE="${HOME}/Library/Application Support/lid-close-alarm/daemon.pid"
if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  # Leave the agent file in place for next login; avoid stopping/restarting the live daemon.
  echo "Installed launchd agent at $PLIST_DST (daemon already running; starts at next login)"
else
  launchctl bootout "gui/$(id -u)" "$PLIST_DST" 2>/dev/null || true
  launchctl unload "$PLIST_DST" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$PLIST_DST" 2>/dev/null || launchctl load "$PLIST_DST"
  echo "Installed and loaded launchd agent at $PLIST_DST"
fi
