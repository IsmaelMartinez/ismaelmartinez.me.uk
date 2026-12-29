#!/usr/bin/env bash
# Everything the island sounds like. The tracks are Kevin MacLeod's, from incompetech.com, CC BY 4.0 (credited in the
# game and in CREDITS.md); the recordings are from freesound.org, every one of them CC0. Each is cut, brought to a
# level and written to src/games/casks/assets. Needs curl and ffmpeg.
#   scripts/casks/audio.sh [cache folder]
set -euo pipefail
cache=${1:-$(mktemp -d)}
out="$(cd "$(dirname "$0")/../.." && pwd)/src/games/casks/assets"
mkdir -p "$out/music" "$out/sound" "$cache"

fetch() { # file, url, how many bytes of it
  [ -s "$1" ] && return
  curl -fsS -m 170 --retry 2 -r "0-${3:-60000000}" -o "$1.part" "$2"
  mv "$1.part" "$1"
}
tune() { # name, title, from, seconds, and what brings the soft of it nearer the loud
  fetch "$cache/$1.mp3" "https://incompetech.com/music/royalty-free/mp3-royaltyfree/${2// /%20}.mp3"
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$cache/$1.mp3" -map_metadata -1 -af "${5:+$5,}loudnorm=I=-17:TP=-1.5:LRA=11,afade=t=in:d=0.05,afade=t=out:st=$(($4 - 4)):d=4" \
    -metadata title="$2" -metadata artist="Kevin MacLeod (incompetech.com)" -metadata copyright="CC BY 4.0" -ar 44100 -ac 2 -b:a 96k "$out/music/$1.mp3" </dev/null
}
raw() { # name, freesound's number and its owner's
  local number=${2%%_*}
  fetch "$cache/fs-$1.mp3" "https://cdn.freesound.org/previews/$((number / 1000))/$2-hq.mp3" 1800000
}
# Something that goes on and on: the page lays the end of it over its beginning.
bed() { # name, id, from, seconds
  raw "$1" "$2"
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$cache/fs-$1.mp3" -map_metadata -1 -af "highpass=f=50,loudnorm=I=-24:TP=-3:LRA=7" -ar 44100 -ac 1 -b:a 64k "$out/sound/$1.mp3" </dev/null
}
# Something that happens once, as loud as it can be, and turned down where it is played.
shot() { # name, id, from, seconds
  raw "$1" "$2"
  local wav="$cache/cut-$1.wav" peak
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$cache/fs-$1.mp3" -map_metadata -1 -af "afade=t=in:d=0.004,afade=t=out:st=$(awk "BEGIN{print $4-0.12}"):d=0.12,volume=-8dB" -ar 44100 -ac 1 "$wav" </dev/null
  peak=$(ffmpeg -hide_banner -i "$wav" -af volumedetect -f null - 2>&1 </dev/null | sed -n 's/.*max_volume: \(.*\) dB/\1/p')
  ffmpeg -v error -y -i "$wav" -af "volume=$(awk "BEGIN{print -2-($peak)}")dB" -b:a 80k "$out/sound/$1.mp3" </dev/null
}

jobs=()
also() { "$@" & jobs+=($!); }
# A bare wait forgets how the jobs ended; this fails if any of them did.
done_all() {
  local failed=0 pid
  for pid in "${jobs[@]}"; do wait "$pid" || failed=1; done
  jobs=()
  return "$failed"
}
also tune sancho-panza 'Sancho Panza gets a Latte' 0 150
also tune cattails 'Cattails' 0 150
also tune galway 'Galway' 0 150
done_all
also tune fiddles-mcginty 'Fiddles McGinty' 0 120
also tune club-seamus 'Club Seamus' 0 140
# From where the tune comes in: before that it is twenty seconds of bare bass, which in a short scene is all there was.
also tune one-eyed-maestro 'One-eyed Maestro' 18.35 96
# Two bars of one, two, three before the tune.
also tune court-of-the-queen 'Court of the Queen' 4.42 100
# All of it, last pluck included, and most of that is hardly there as it was recorded.
also tune divertissement 'Divertissement' 0 99 'acompressor=threshold=-40dB:ratio=4:attack=5:release=400:makeup=8'
done_all
also bed waves 352356_2309965 4 24
also bed rain 177479_1038806 5 20
also bed wind 210220_2610425 1 24
also bed harbour 561815_2247456 6 26
done_all
also bed pub 237398_1502374 8 26
also bed fire 813328_11606594 3 18
also shot foghorn 37914_211893 0 4.7
also shot gull 166703_33044 0 4.2
done_all
also shot moo 275154_4745081 0 1.65
also shot bray 763352_13999124 0.2 2.35
also shot ring 38229_305574 0.3 2.6
also shot plates 128285_60825 0 2.1
done_all
also shot door 219492_4056007 0 1.4
also shot paper 710764_15274928 0 3
also shot splash 442773_71257 0 2.2
also shot cheer 400590_3372256 0 5
done_all
also shot gasp 324898_2104797 0.55 3
also shot laugh 138112_1572282 0.1 4
also shot thunder 581124_9395330 0.4 6
also shot harp 610703_7772719 0 3.4
done_all
also shot up 497092_942821 0 1.2
also shot down 497093_942821 0 1.2
also shot take 651515_11611892 0 0.5
done_all
also shot plop 447910_9159316 0 0.28
also shot bell 76405_1020096 0 4.5
also shot sand 384082_6892116 3.2 4.4
also shot stone 521590_9395330 0 3.5
done_all
du -ch "$out"/*/*.mp3 | tail -1
