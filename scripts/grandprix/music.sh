#!/usr/bin/env bash
# The soundtrack: tracks by seven artists, CC BY or CC0 (credited in the game, CREDITS.md and NOTICES.txt), cut to where each
# gets going, brought to one loudness and faded out. Needs curl, ffmpeg and awk. What is there already is left as it is: to make
# one again, delete it first.
#   scripts/grandprix/music.sh [cache folder]
# 112 kbit/s, since at 96 the noise of the coding comes up by a decibel; so all of it is kept under 34 MB by the lengths,
# which are whole phrases.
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
km=https://incompetech.com/music/royalty-free/mp3-royaltyfree
oga=https://opengameart.org/sites/default/files
by4='CC BY 4.0'
kevin='Kevin MacLeod (incompetech.com)'

fetch() { # name, address; says where it is
  local file="$cache/$1.${2##*.}"
  if [ ! -s "$file" ]; then
    curl -fsSL -m 180 -o "$file.part" "${2// /%20}"
    mv "$file.part" "$file"
  fi
  echo "$file"
}
press() { # file, name, title, artist, licence, from, seconds, how it is levelled, seconds of fade
  ffmpeg -v error -y -ss "$6" -t "$7" -i "$1" -map 0:a -map_metadata -1 -af "$8,afade=t=in:d=0.05,afade=t=out:st=$(awk "BEGIN { print $7 - $9 }"):d=$9" \
    -metadata title="$3" -metadata artist="$4" -metadata copyright="$5" -ar 44100 -ac 2 -b:a 112k "$out/$2.mp3" </dev/null
}
# The first seven, levelled as they go along.
cut() { # name, title, from, seconds
  local file
  [ -s "$out/$1.mp3" ] && return
  file=$(fetch "$1" "$km/$2.mp3")
  press "$file" "$1" "$2" "$kevin" "$by4" "$3" "$4" loudnorm=I=-15:TP=-1.5:LRA=11 3
}
# The others are measured first and turned up or down as a whole, so that what is quiet in them stays quiet.
take() { # name, title, artist, licence, address, from, seconds, seconds of fade
  local file loud
  [ -s "$out/$1.mp3" ] && return
  file=$(fetch "$1" "$5")
  loud=$(ffmpeg -hide_banner -nostats -ss "$6" -t "$7" -i "$file" -map 0:a -af ebur128 -f null - </dev/null 2>&1 | awk '$1 == "I:" { v = $2 } END { print v }')
  press "$file" "$1" "$2" "$3" "$4" "$6" "$7" "volume=$(awk "BEGIN { print -15 - ($loud) }")dB,alimiter=limit=0.8:level=false" "$8"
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
# For the race.
take rock-theme 'Rock_Theme' 'Alexandr Zhelanov' "$by4" "$oga/Rock_Theme.ogg" 0 101.6 3 & jobs+=($!)
take black-rock 'Black Rock' 'Marcelo Fernandez' "$by4" "$oga/Black Rock.mp3" 0 116.7 3 & jobs+=($!)
finish
take hotrock 'Hotrock' "$kevin" "$by4" "$km/Hotrock.mp3" 16.27 105 3 & jobs+=($!)
take district-four 'District Four' "$kevin" "$by4" "$km/District Four.mp3" 10.95 109.1 3 & jobs+=($!)
finish
take hot-roadway 'Hot Roadway' 'MintoDog' 'CC0' "$oga/hot_roadway_bpm160_0.ogg" 0 96 3 & jobs+=($!)
take retroracing-nightlife 'Retroracing Nightlife' 'Bogart VGM' "$by4" "$oga/Retroracing Nightlife_0.mp3" 7.09 112.9 3 & jobs+=($!)
finish
take surf-riot 'Surf Riot' 'Joe Baxter-Webb' "$by4" "$oga/Surf Riot_0.mp3" 0 101.7 3 & jobs+=($!)
take rhinoceros 'Rhinoceros' "$kevin" "$by4" "$km/Rhinoceros.mp3" 15.27 106.7 3 & jobs+=($!)
finish
take raving-energy 'Raving Energy (faster)' "$kevin" "$by4" "$km/Raving Energy (faster).mp3" 7.2 100.3 3 & jobs+=($!)
take metalmania 'Metalmania' "$kevin" "$by4" "$km/Metalmania.mp3" 0 102.4 3 & jobs+=($!)
finish
# For the menus.
take disco-con-tutti 'Disco con Tutti' "$kevin" "$by4" "$km/Disco con Tutti.mp3" 0 100.2 3 & jobs+=($!)
take newer-wave 'Newer Wave' "$kevin" "$by4" "$km/Newer Wave.mp3" 8.77 104.7 3 & jobs+=($!)
finish
take protofunk 'Protofunk' "$kevin" "$by4" "$km/Protofunk.mp3" 8.52 101.8 3 & jobs+=($!)
take rocket-power 'Rocket Power' "$kevin" "$by4" "$km/Rocket Power.mp3" 0.55 112 3 & jobs+=($!)
finish
# For the podium. The first two end by themselves.
take dark-star 'Dark Star' "$kevin" "$by4" "$km/Dark Star.mp3" 5.65 48 0.4 & jobs+=($!)
take there-it-is 'There It Is' "$kevin" "$by4" "$km/There It Is.mp3" 0.45 34 0.4 & jobs+=($!)
take steppin-up 'Steppin Up!' 'Dan Knoflicek' 'CC BY 3.0' "$oga/384. Steppin Up_1.mp3" 0 49.5 3 & jobs+=($!)
finish
ls -la "$out"
