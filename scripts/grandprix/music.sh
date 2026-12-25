#!/usr/bin/env bash
# The soundtrack: Kevin MacLeod's tracks from incompetech.com, CC BY 4.0 (credited in the game and in CREDITS.md),
# cut to where each gets going, brought to one loudness and faded out. Needs curl and ffmpeg.
#   scripts/grandprix/music.sh [cache folder]
set -euo pipefail
cache=${1:-$(mktemp -d)}
out="$(cd "$(dirname "$0")/../.." && pwd)/src/games/grandprix/assets/music"
mkdir -p "$out" "$cache"
cut() { # name, title, from, seconds
  local file="$cache/$1.mp3"
  [ -s "$file" ] || curl -fsS -m 120 -o "$file" "https://incompetech.com/music/royalty-free/mp3-royaltyfree/${2// /%20}.mp3"
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$file" -map_metadata -1 -af "loudnorm=I=-15:TP=-1.5:LRA=11,afade=t=in:d=0.05,afade=t=out:st=$(($4 - 3)):d=3" \
    -metadata title="$2" -metadata artist="Kevin MacLeod (incompetech.com)" -metadata copyright="CC BY 4.0" -ar 44100 -ac 2 -b:a 112k "$out/$1.mp3" </dev/null
}
cut eighties-action 'Eighties Action' 28 140 &
cut exhilarate 'Exhilarate' 0 142 &
cut blown-away 'Blown Away' 0 150 &
cut ready-aim-fire 'Ready Aim Fire' 0 150 &
wait
cut furious-freak 'Furious Freak' 40 64 &
cut shiny-tech 'Shiny Tech' 6 130 &
cut pump 'Pump' 0 42 &
wait
ls -la "$out"
