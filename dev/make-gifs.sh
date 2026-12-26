#!/bin/sh
# Remakes the gallery GIFs in docs/gifs from dev/preview.html.
# Needs Google Chrome and ffmpeg. Start the preview server first, from the
# repository root:   python3 -m http.server 8765 --bind 127.0.0.1
# Then:              sh dev/make-gifs.sh            (all GIFs)
#                    sh dev/make-gifs.sh snowy      (only those whose name contains "snowy")
set -e
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PREVIEW="http://127.0.0.1:8765/dev/preview.html"
OUT="$(cd "$(dirname "$0")/.." && pwd)/docs/gifs"
FRAMES_PER_SECOND=8
FRAME_COUNT=32
ONLY="$1"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$OUT"

# One frame: the preview at 640 x 360 with the animations shifted by t seconds.
frame() { # directory, query, first second, frame number
  t=$(awk "BEGIN { printf \"%.3f\", $3 + $4 / $FRAMES_PER_SECOND }")
  "$CHROME" --headless=new --hide-scrollbars --window-size=640,360 --virtual-time-budget=1500 \
    --screenshot="$1/$(printf '%03d' "$4").png" "$PREVIEW?$2&t=$t" >/dev/null 2>&1
}

gif() { # name, query, first second (optional)
  case "$1" in *"$ONLY"*) ;; *) return ;; esac
  dir="$WORK/$1"
  mkdir -p "$dir"
  i=0
  while [ "$i" -lt "$FRAME_COUNT" ]; do
    frame "$dir" "$2" "${3:-0}" "$i" &
    i=$((i + 1))
    [ $((i % 8)) -eq 0 ] && wait
  done
  wait
  ffmpeg -loglevel error -y -framerate "$FRAMES_PER_SECOND" -i "$dir/%03d.png" \
    -filter_complex "split[a][b];[a]palettegen=max_colors=48[p];[b][p]paletteuse=dither=none" "$OUT/$1.gif"
  echo "$1.gif  $(($(wc -c < "$OUT/$1.gif") / 1024)) KB"
}

DAY="now=10:24&dog=sit"
NIGHT="now=23:10&night=1"

gif sunny             "cond=sunny&$DAY"
gif clear-night       "cond=clear-night&$NIGHT"
gif partlycloudy      "cond=partlycloudy&$DAY"
gif cloudy            "cond=cloudy&now=10:24&dog=lie"
gif fog               "cond=fog&$DAY"
gif rainy             "cond=rainy&$DAY"
gif pouring           "cond=pouring&now=10:24&dog=lie"
gif snowy             "cond=snowy&$DAY"
gif snowy-rainy       "cond=snowy-rainy&$DAY"
gif lightning-rainy   "cond=lightning-rainy&$DAY" 21
gif windy             "cond=windy&$DAY"
gif cat-snowy         "cond=snowy&pet=cat&$DAY"
gif cat-night         "cond=partlycloudy&pet=cat&petsize=large&$NIGHT"
gif light-sunny       "cond=sunny&theme=light&$DAY"
gif light-snowy-cat   "cond=snowy&theme=light&pet=cat&petcolor=grey&$DAY"
gif light-rainy       "cond=rainy&theme=light&petcolor=black_white&font=pixel&$DAY"
gif custom-navy       "cond=snowy&bg=102030&font=pixel&pet=cat&petsize=large&$DAY"
gif strong-fog        "cond=fog&strength=strong&petcolor=golden&$DAY"
