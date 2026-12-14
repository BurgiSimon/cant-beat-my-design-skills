#!/usr/bin/env bash
# Self-hosts Wend's type into wend/assets/fonts/ (latin subset, variable, from @fontsource-variable 5.3.1):
#   archivo-latin-standard-normal.woff2        Archivo, wght 100-900 x wdth 62-125     (OFL-Archivo.txt)
#   brygada-1918-latin-wght-normal.woff2       Brygada 1918, wght 400-700               (OFL-Brygada-1918.txt)
#   brygada-1918-latin-wght-italic.woff2       Brygada 1918 italic, wght 400-700
#   martian-mono-latin-standard-normal.woff2   Martian Mono, wght 100-800 x wdth 75-112.5 (OFL-Martian-Mono.txt)
#   archivo-x125.woff2                         "Archivo X": Archivo instanced at wdth=125, wght kept (for the
#                                              canvas-drawn type planes: a canvas cannot set wdth)
# and wend/tools/archivo-x125.ttf, the same instance as TTF, for PIL (tools/stills.py draws WEND with it).
#
#   bash wend/tools/fonts.sh
#   SCRATCH=/some/dir bash wend/tools/fonts.sh
#
# Needs npm and python3 with fontTools and brotli.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEND="$(cd "$HERE/.." && pwd)"
OUT="$WEND/assets/fonts"
SCRATCH="${SCRATCH:-$(mktemp -d "${TMPDIR:-/tmp}/wend-fonts-XXXXXX")}"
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

A="$(pack @fontsource-variable/archivo)"
B="$(pack @fontsource-variable/brygada-1918)"
M="$(pack @fontsource-variable/martian-mono)"

cp "$A/files/archivo-latin-standard-normal.woff2" "$OUT/"
cp "$B/files/brygada-1918-latin-wght-normal.woff2" "$OUT/"
cp "$B/files/brygada-1918-latin-wght-italic.woff2" "$OUT/"
cp "$M/files/martian-mono-latin-standard-normal.woff2" "$OUT/"
cp "$A/LICENSE" "$OUT/OFL-Archivo.txt"
cp "$B/LICENSE" "$OUT/OFL-Brygada-1918.txt"
cp "$M/LICENSE" "$OUT/OFL-Martian-Mono.txt"

# Archivo X: pin wdth at 125, keep wght. The TTF (for PIL) is written first, then compressed to WOFF2.
python3 -I -m fontTools.varLib.instancer "$OUT/archivo-latin-standard-normal.woff2" wdth=125 \
  --output "$HERE/archivo-x125.ttf" --quiet
python3 -I - "$HERE/archivo-x125.ttf" "$OUT/archivo-x125.woff2" <<'PY'
import sys
from fontTools.ttLib import TTFont
src, dst = sys.argv[1], sys.argv[2]
f = TTFont(src)
# the TTF is plain (PIL loads it); the web copy is WOFF2 and renamed "Archivo X" so it can never shadow Archivo
for rec in f["name"].names:
    if rec.nameID in (1, 4, 16):
        rec.string = "Archivo X"
    elif rec.nameID == 6:
        rec.string = "ArchivoX-Regular"
f.flavor = None  # the instancer keeps the input's WOFF2 flavour; PIL wants a plain TTF
f.save(src)
f.flavor = "woff2"
f.save(dst)
PY

echo "fonts:"
ls -l "$OUT" | awk 'NF>5 {print "  " $5 "\t" $9}'
ls -l "$HERE/archivo-x125.ttf" | awk '{print "  " $5 "\ttools/archivo-x125.ttf"}'
