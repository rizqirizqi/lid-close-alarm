#!/usr/bin/env bash
set -euo pipefail

CONFIG_PATH="${1:-}"

if [[ -z "$CONFIG_PATH" ]]; then
  echo "Usage: $0 /path/to/config.toml" >&2
  exit 1
fi

EXPECTED_DIR_NAME="lid-close-alarm"
EXPECTED_FILE_NAME="config.toml"
CONFIG_BASENAME="$(basename "$CONFIG_PATH")"
CONFIG_PARENT_BASENAME="$(basename "$(dirname "$CONFIG_PATH")")"

if [[ "$CONFIG_BASENAME" != "$EXPECTED_FILE_NAME" || "$CONFIG_PARENT_BASENAME" != "$EXPECTED_DIR_NAME" ]]; then
  echo "Refusing to modify unexpected config path: $CONFIG_PATH" >&2
  exit 1
fi

if [[ ! -f "$CONFIG_PATH" ]]; then
  echo "Config file not found: $CONFIG_PATH" >&2
  exit 1
fi

ORIGINAL_UID="${PKEXEC_UID:-$(stat -c '%u' "$CONFIG_PATH")}"
ORIGINAL_GID="$(stat -c '%g' "$CONFIG_PATH")"

python3 - "$CONFIG_PATH" <<'PY'
from pathlib import Path
import sys

config_path = Path(sys.argv[1])
contents = config_path.read_text(encoding="utf-8")
lines = contents.splitlines()
updated_lines = []
found_password = False
found_enabled = False

for line in lines:
    stripped = line.strip()
    if stripped.startswith("password_hash ="):
        updated_lines.append("password_hash = \"\"")
        found_password = True
        continue
    if stripped.startswith("enabled ="):
        updated_lines.append("enabled = false")
        found_enabled = True
        continue
    updated_lines.append(line)

if not found_password:
    updated_lines.append('password_hash = ""')
if not found_enabled:
    updated_lines.append("enabled = false")

config_path.write_text("\n".join(updated_lines) + "\n", encoding="utf-8")
PY

chown "$ORIGINAL_UID:$ORIGINAL_GID" "$CONFIG_PATH"
chmod 600 "$CONFIG_PATH"

echo "Password reset complete. Protection has been turned off."
