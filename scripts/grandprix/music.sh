#!/usr/bin/env bash
# The soundtrack: Kevin MacLeod's tracks from incompetech.com, CC BY 4.0 (credited in the game and in CREDITS.md),
# cut to where each gets going, brought to one loudness and faded out. Needs curl and ffmpeg.
#   scripts/grandprix/music.sh [cache folder]
set -euo pipefail
cache=${1:-$(mktemp -d)}
out="$(cd "$(dirname "$0")/../.." && pwd)/src/games/grandprix/assets/music"
mkdir -p "$out" "$cache"
# A bare wait forgets how the jobs ended; this fails if any of them did.
jobs=()
finish() {
  local failed=0 pid
  for pid in "${jobs[@]}"; do wait "$pid" || failed=1; done
  jobs=()
  return "$failed"
}
cut() { # name, title, from, seconds
  local file="$cache/$1.mp3"
  if [ ! -s "$file" ]; then
    curl -fsS -m 120 -o "$file.part" "https://incompetech.com/music/royalty-free/mp3-royaltyfree/${2// /%20}.mp3"
    mv "$file.part" "$file"
  fi
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$file" -map_metadata -1 -af "loudnorm=I=-15:TP=-1.5:LRA=11,afade=t=in:d=0.05,afade=t=out:st=$(($4 - 3)):d=3" \
    -metadata title="$2" -metadata artist="Kevin MacLeod (incompetech.com)" -metadata copyright="CC BY 4.0" -ar 44100 -ac 2 -b:a 112k "$out/$1.mp3" </dev/null
}
cut eighties-action 'Eighties Action' 28 140 & jobs+=($!)
cut exhilarate 'Exhilarate' 0 142 & jobs+=($!)
cut blown-away 'Blown Away' 0 150 & jobs+=($!)
cut ready-aim-fire 'Ready Aim Fire' 0 150 & jobs+=($!)
finish
cut furious-freak 'Furious Freak' 40 64 & jobs+=($!)
cut shiny-tech 'Shiny Tech' 6 130 & jobs+=($!)
cut pump 'Pump' 0 42 & jobs+=($!)
finish
ls -la "$out"
