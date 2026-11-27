#!/usr/bin/env bash
set -euo pipefail

BINARY_SOURCE="${1:-}"
if [[ -z "$BINARY_SOURCE" || ! -f "$BINARY_SOURCE" ]]; then
  echo "Usage: $0 /path/to/lid-close-alarm-daemon" >&2
  exit 1
fi

INSTALL_DIR="$HOME/.local/bin"
SERVICE_DIR="$HOME/.config/systemd/user"
mkdir -p "$INSTALL_DIR" "$SERVICE_DIR"

cp "$BINARY_SOURCE" "$INSTALL_DIR/lid-close-alarm-daemon"
chmod +x "$INSTALL_DIR/lid-close-alarm-daemon"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cp "$SCRIPT_DIR/lid-close-alarm.service" "$SERVICE_DIR/lid-close-alarm.service"
sed -i "s|%h/.local/bin/lid-close-alarm-daemon|$INSTALL_DIR/lid-close-alarm-daemon|g" "$SERVICE_DIR/lid-close-alarm.service"

systemctl --user daemon-reload
systemctl --user enable lid-close-alarm.service

# Prefer an already-running daemon (e.g. from the settings app) over starting a second instance.
if systemctl --user is-active --quiet lid-close-alarm.service; then
  echo "Installed and enabled lid-close-alarm user service (already running)"
elif [[ -f "${XDG_CONFIG_HOME:-$HOME/.config}/lid-close-alarm/daemon.pid" ]] \
  && kill -0 "$(cat "${XDG_CONFIG_HOME:-$HOME/.config}/lid-close-alarm/daemon.pid")" 2>/dev/null; then
  echo "Installed and enabled lid-close-alarm user service (daemon already running)"
else
  systemctl --user start lid-close-alarm.service
  echo "Installed and started lid-close-alarm user service"
fi
