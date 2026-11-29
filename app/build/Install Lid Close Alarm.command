#!/bin/bash
# Double-click from the DMG to install into Applications, clear Gatekeeper
# quarantine, and launch. Still one user action — notarization is the only
# zero-click path — but avoids the manual xattr / Privacy & Security dance.
set -euo pipefail

APP_NAME="Lid Close Alarm.app"
DEST="/Applications/${APP_NAME}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SRC="${SCRIPT_DIR}/${APP_NAME}"

if [[ ! -d "$SRC" ]]; then
  shopt -s nullglob
  for vol in /Volumes/Lid\ Close\ Alarm* /Volumes/LidCloseAlarm*; do
    if [[ -d "${vol}/${APP_NAME}" ]]; then
      SRC="${vol}/${APP_NAME}"
      break
    fi
  done
fi

if [[ ! -d "$SRC" ]]; then
  osascript <<'EOF' >/dev/null
display dialog "Could not find Lid Close Alarm.app next to this installer. Open the DMG and run “Install Lid Close Alarm” again." buttons {"OK"} default button 1 with icon stop with title "Lid Close Alarm"
EOF
  exit 1
fi

xattr -cr "$0" 2>/dev/null || true

echo "Installing to ${DEST}…"
rm -rf "$DEST"
ditto "$SRC" "$DEST"
xattr -cr "$DEST"
codesign --force --deep --sign - "$DEST" 2>/dev/null || true
chmod -R u+w "$DEST" 2>/dev/null || true

open "$DEST"

osascript <<'EOF' >/dev/null
display dialog "Lid Close Alarm was installed to Applications and opened.

If macOS still blocks it: click Done, then System Settings → Privacy & Security → Open Anyway." buttons {"OK"} default button 1 with title "Lid Close Alarm"
EOF
