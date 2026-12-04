#!/usr/bin/env bash
# Builds the project icon assets from the Blender frames (scripts/blender/build_icon.py).
#   ~/.venvs/bpy/bin/python scripts/blender/build_icon.py --out /tmp/icon-frames
#   scripts/make-icon.sh /tmp/icon-frames
# Writes: apps/web/src/app/{icon.png,apple-icon.png,favicon.ico} (Next.js adds the <link rel="icon"> tags itself),
#         apps/web/public/brand/{icon-animated.gif,icon-512.png}.
set -euo pipefail
frames="${1:?frames directory}"
root="$(cd "$(dirname "$0")/.." && pwd)"
app="$root/apps/web/src/app"
brand="$root/apps/web/public/brand"
still="$frames/frame-00.png"
mkdir -p "$brand"

# Animated GIF, 256 px, 24 fps, 1-bit transparency, seamless loop.
ffmpeg -y -loglevel error -framerate 24 -i "$frames/frame-%02d.png" \
  -vf "scale=256:256:flags=lanczos,split[a][b];[a]palettegen=reserve_transparent=1:max_colors=255[p];[b][p]paletteuse=alpha_threshold=100" \
  -loop 0 "$brand/icon-animated.gif"

cp "$still" "$brand/icon-512.png"
convert "$still" -resize 256x256 "$app/icon.png"
convert "$still" -background '#0a0620' -alpha remove -alpha off -resize 180x180 "$app/apple-icon.png"
convert "$still" -define icon:auto-resize=48,32,16 "$app/favicon.ico"
ls -la "$brand" "$app/icon.png" "$app/apple-icon.png" "$app/favicon.ico"
