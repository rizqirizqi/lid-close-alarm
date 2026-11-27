#!/usr/bin/env bash
set -euo pipefail

BINARY_SOURCE="${1:-}"
if [[ -z "$BINARY_SOURCE" || ! -f "$BINARY_SOURCE" ]]; then
  echo "Usage: $0 /path/to/lid-close-alarm-daemon" >&2
  exit 1
fi

INSTALL_DIR="$HOME/.local/bin"
SERVICE_DIR="$HOME/.config/systemd/user"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/lid-close-alarm"
PID_FILE="$CONFIG_DIR/daemon.pid"
mkdir -p "$INSTALL_DIR" "$SERVICE_DIR"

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

cp "$SCRIPT_DIR/lid-close-alarm.service" "$SERVICE_DIR/lid-close-alarm.service"
sed -i "s|%h/.local/bin/lid-close-alarm-daemon|$INSTALL_DIR/lid-close-alarm-daemon|g" "$SERVICE_DIR/lid-close-alarm.service"

systemctl --user daemon-reload
systemctl --user enable lid-close-alarm.service

stop_foreign_daemon() {
  if [[ ! -f "$PID_FILE" ]]; then
    return 0
  fi

  local pid
  pid="$(tr -d '[:space:]' < "$PID_FILE" || true)"
  if [[ -z "$pid" ]] || ! [[ "$pid" =~ ^[0-9]+$ ]]; then
    return 0
  fi

  # Leave the process alone if systemd already owns this unit.
  if systemctl --user is-active --quiet lid-close-alarm.service; then
    local main_pid
    main_pid="$(systemctl --user show -p MainPID --value lid-close-alarm.service 2>/dev/null || true)"
    if [[ "$main_pid" == "$pid" ]]; then
      return 0
    fi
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
systemctl --user restart lid-close-alarm.service
echo "Installed and started lid-close-alarm user service"
