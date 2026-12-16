#!/usr/bin/env bash
# Self-hosts Tine & Gall's type into tine-and-gall/assets/fonts/ (latin subset, from Fontsource 5.3.1):
#   playfair-latin-standard-normal.woff2   Playfair 2, roman, opsz 5-1200 x wdth 87.5-112.5 x wght 300-900  (OFL-Playfair.txt)
#   playfair-latin-standard-italic.woff2   Playfair 2, italic, the same axes
#   fragment-mono-latin-400-normal.woff2   Fragment Mono 400                                               (OFL-Fragment-Mono.txt)
#
#   bash tine-and-gall/tools/fonts.sh
#   SCRATCH=/some/dir bash tine-and-gall/tools/fonts.sh
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SITE="$(cd "$HERE/.." && pwd)"
OUT="$SITE/assets/fonts"
SCRATCH="${SCRATCH:-$(mktemp -d "${TMPDIR:-/tmp}/tg-fonts-XXXXXX")}"
VERSION=5.3.1
mkdir -p "$SCRATCH" "$OUT"

pack() { # pack <npm name> → the extracted package folder
  local dir="$SCRATCH/$(echo "$1" | tr '/@' '--')-$VERSION"
  if [ ! -d "$dir/package" ]; then
    mkdir -p "$dir"
    (cd "$dir" && npm pack "$1@$VERSION" --silent >/dev/null && tar -xzf ./*.tgz)
  fi
  echo "$dir/package"
}

P="$(pack @fontsource-variable/playfair)"
F="$(pack @fontsource/fragment-mono)"

cp "$P/files/playfair-latin-standard-normal.woff2" "$P/files/playfair-latin-standard-italic.woff2" "$OUT/"
cp "$F/files/fragment-mono-latin-400-normal.woff2" "$OUT/"
cp "$P/LICENSE" "$OUT/OFL-Playfair.txt"
cp "$F/LICENSE" "$OUT/OFL-Fragment-Mono.txt"
ls -l "$OUT"
