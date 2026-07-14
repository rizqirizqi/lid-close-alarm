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
systemctl --user enable --now lid-close-alarm.service

echo "Installed and started lid-close-alarm user service"
