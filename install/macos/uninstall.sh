#!/usr/bin/env bash
set -euo pipefail

PLIST_PATH="${HOME}/Library/LaunchAgents/com.lidclosealarm.daemon.plist"
BINARY_PATH="${HOME}/.local/bin/lid-close-alarm-daemon"

if [[ -f "${PLIST_PATH}" ]]; then
  launchctl bootout "gui/$(id -u)" "${PLIST_PATH}" 2>/dev/null || true
  launchctl unload "${PLIST_PATH}" 2>/dev/null || true
  rm -f "${PLIST_PATH}"
fi

rm -f "${BINARY_PATH}"

echo "Removed lid-close-alarm launchd agent"
