#!/usr/bin/env bash
# Crops and shrinks the screenshots of `template-thumbs.mjs` into the 512 × 512 WebP thumbnails shipped with the featured
# templates (the API accepts ≤ 128 KB and ≤ 640 px). Needs ImageMagick (`convert`) with WebP support.
#
#   bash apps/web/scripts/template-thumbs-convert.sh <screenshots-dir> [crop]
#
# `crop` is an ImageMagick geometry on the 1000 × 1000 screenshot (default `860x860+90+140`, the disc of the world).
# Per-template crops: set `CROP_<slug with _>`, e.g. `CROP_new_york_skyline=700x700+200+250`.
set -euo pipefail
src="${1:?usage: template-thumbs-convert.sh <screenshots-dir> [crop]}"
default_crop="${2:-860x860+90+140}"
out="$(cd "$(dirname "$0")/../../.." && pwd)/apps/api/music_world/templates/infrastructure/featured/thumbnails"
mkdir -p "$out"
for png in "$src"/*.png; do
  slug="$(basename "$png" .png)"
  var="CROP_${slug//-/_}"
  crop="${!var:-$default_crop}"
  convert "$png" -crop "$crop" +repage -resize 512x512 -quality 82 -define webp:method=6 "$out/$slug.webp"
  size=$(stat -c %s "$out/$slug.webp")
  echo "$slug.webp ${size} bytes (crop $crop)"
  if [ "$size" -gt 131072 ]; then echo "  too large (> 128 KB): lower the quality" >&2; exit 1; fi
done
