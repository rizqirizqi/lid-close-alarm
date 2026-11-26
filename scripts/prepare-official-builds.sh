#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-}"
if [[ -z "$VERSION" ]]; then
  VERSION="$(node -p "require('$ROOT/package.json').version")"
fi

SRC="$ROOT/app/release"
OUT="$ROOT/release-artifacts/$VERSION"
mkdir -p "$OUT"

if [[ ! -d "$SRC" ]]; then
  echo "No app/release/ directory. Run: npm run package" >&2
  exit 1
fi

shopt -s nullglob
copied=0
for f in "$SRC"/*.{AppImage,deb,dmg,exe}; do
  base="$(basename "$f")"
  # Normalize names: Lid-Close-Alarm-0.1.0-linux-x64.AppImage style when possible
  cp -f "$f" "$OUT/$base"
  copied=$((copied + 1))
done

if [[ "$copied" -eq 0 ]]; then
  echo "No installers found in $SRC" >&2
  exit 1
fi

(
  cd "$OUT"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum *.{AppImage,deb,dmg,exe} 2>/dev/null > SHA256SUMS || true
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 *.{AppImage,deb,dmg,exe} 2>/dev/null > SHA256SUMS || true
  fi
)

echo "Official Build artifacts → $OUT"
ls -lh "$OUT"
