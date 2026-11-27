#!/usr/bin/env bash
set -euo pipefail

SERVICE_NAME="lid-close-alarm.service"
USER_SYSTEMD="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
SERVICE_PATH="${USER_SYSTEMD}/${SERVICE_NAME}"
BINARY_PATH="${HOME}/.local/bin/lid-close-alarm-daemon"

if command -v systemctl >/dev/null 2>&1; then
  systemctl --user disable --now "${SERVICE_NAME}" 2>/dev/null || true
fi

rm -f "${SERVICE_PATH}"
rm -f "${USER_SYSTEMD}/default.target.wants/${SERVICE_NAME}"
rm -f "${BINARY_PATH}"

if command -v systemctl >/dev/null 2>&1; then
  systemctl --user daemon-reload 2>/dev/null || true
fi

echo "Removed lid-close-alarm autostart service"
