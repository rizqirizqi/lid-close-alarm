#!/bin/sh
# Runs as root after .deb package removal. Cleans per-user autostart leftovers.
set -eu

cleanup_home() {
  home="$1"
  [ -d "$home" ] || return 0

  unit_dir="$home/.config/systemd/user"
  rm -f "$unit_dir/lid-close-alarm.service"
  rm -f "$unit_dir/default.target.wants/lid-close-alarm.service"
  rm -f "$home/.local/bin/lid-close-alarm-daemon"

  uid="$(stat -c '%u' "$home" 2>/dev/null || true)"
  if [ -n "${uid:-}" ] && [ -d "/run/user/${uid}" ] && command -v systemctl >/dev/null 2>&1; then
    username="$(id -nu "$uid" 2>/dev/null || true)"
    if [ -n "${username:-}" ]; then
      su - "$username" -c "XDG_RUNTIME_DIR=/run/user/${uid} systemctl --user disable --now lid-close-alarm.service" 2>/dev/null || true
      su - "$username" -c "XDG_RUNTIME_DIR=/run/user/${uid} systemctl --user daemon-reload" 2>/dev/null || true
    fi
  fi
}

if [ -n "${SUDO_USER:-}" ]; then
  sudo_home="$(getent passwd "$SUDO_USER" 2>/dev/null | cut -d: -f6 || true)"
  if [ -n "${sudo_home:-}" ]; then
    cleanup_home "$sudo_home"
  fi
fi

for home in /home/*; do
  cleanup_home "$home"
done

exit 0
