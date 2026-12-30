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
tune() { # name, title, from, seconds, what brings the soft of it nearer the loud, and his name for the file if it is not the title
  local file=${6:-$2}
  fetch "$cache/$1.mp3" "https://incompetech.com/music/royalty-free/mp3-royaltyfree/${file// /%20}.mp3"
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$cache/$1.mp3" -map_metadata -1 -af "${5:+$5,}loudnorm=I=-17:TP=-1.5:LRA=11,afade=t=in:d=0.05,afade=t=out:st=$(($4 - 4)):d=4" \
    -metadata title="$2" -metadata artist="Kevin MacLeod (incompetech.com)" -metadata copyright="CC BY 4.0" -ar 44100 -ac 2 -b:a 96k "$out/music/$1.mp3" </dev/null
}
raw() { # name, freesound's number and its owner's
  local number=${2%%_*}
  fetch "$cache/fs-$1.mp3" "https://cdn.freesound.org/previews/$((number / 1000))/$2-hq.mp3" 1800000
}
# Something that goes on and on: the page lays the end of it over its beginning.
bed() { # name, id, from, seconds, and what is done to it first
  raw "$1" "$2"
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$cache/fs-$1.mp3" -map_metadata -1 -af "${5:+$5,}highpass=f=50,loudnorm=I=-24:TP=-3:LRA=7" -ar 44100 -ac 1 -b:a 64k "$out/sound/$1.mp3" </dev/null
}
# Something that happens once, as loud as it can be, and turned down where it is played.
shot() { # name, id, from, seconds, and what is done to it first
  raw "$1" "$2"
  local wav="$cache/cut-$1.wav" peak
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$cache/fs-$1.mp3" -map_metadata -1 -af "${5:+$5,}afade=t=in:d=0.004,afade=t=out:st=$(awk "BEGIN{print $4-0.12}"):d=0.12,volume=-8dB" -ar 44100 -ac 1 "$wav" </dev/null
  peak=$(ffmpeg -hide_banner -i "$wav" -af volumedetect -f null - 2>&1 </dev/null | sed -n 's/.*max_volume: \(.*\) dB/\1/p')
  ffmpeg -v error -y -i "$wav" -af "volume=$(awk "BEGIN{print -2-($peak)}")dB" -b:a 80k "$out/sound/$1.mp3" </dev/null
}
# One crowd holding one F, slowed and quickened into three slow chords in a minor key: home, away, and home.
choir() { # name, id, from, seconds
  raw "$1" "$2"
  # What makes it minor is sung by two lots of them, or it is lost among the rest.
  local home=0.5:0.7492:1:0.5946:0.5946:1.1892 k=0 graph='' names='' chord at rate
  for chord in 0:$home 2300:0.5:0.7937:1:0.6674:1.3348 4600:$home; do
    at=${chord%%:*}
    for rate in $(tr : ' ' <<<"${chord#*:}"); do
      graph+="[v$k]asetrate=$(awk "BEGIN{print int(44100*$rate)}"),aresample=44100,atrim=0:3,afade=t=in:d=0.4,afade=t=out:st=2.2:d=0.8,adelay=$at[c$k];"
      names+="[c$k]"
      k=$((k + 1))
    done
  done
  ffmpeg -v error -y -ss "$3" -t "$4" -i "$cache/fs-$1.mp3" -map_metadata -1 -filter_complex \
    "[0]aresample=44100,pan=mono|c0=c0,asplit=$k$(for ((i = 0; i < k; i++)); do printf '[v%d]' "$i"; done);$graph${names}amix=inputs=$k:normalize=0,aecho=0.8:0.6:70|150|260:0.35|0.25|0.18,loudnorm=I=-18:TP=-2" \
    -ar 44100 -ac 1 -b:a 80k "$out/sound/$1.mp3" </dev/null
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
# Up the hill and home again.
also tune march-of-the-spoons 'March of the Spoons' 0 140
also tune scheming-weasel 'Scheming Weasel (faster version)' 0 85 '' 'Scheming Weasel faster'
# Two bars before the pipes, and not eight.
also tune cold-sober 'Cold Sober' 17.98 130
done_all
# Four of its eight bars of tiptoe before the tune.
also tune tango-de-manzana 'Tango de Manzana' 7.55 120
also tune skye-cuillin 'Skye Cuillin' 0 150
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
also bed stream 559518_11335579 1 24 'highpass=f=180,highpass=f=180'
also bed engine 253606_1756543 0.5 22
also shot wood 198962_3138963 0 5.4
also shot gravel 530589_9250976 0 4.9
done_all
also shot dunk 536740_1415754 0.08 2.5
also shot bleat 581240_2247456 0.38 0.86
also shot chain 832096_15729518 2.2 1.5 'highpass=f=150'
also shot hatch 672069_12458758 1.95 2.6
done_all
also shot wings 596541_9801597 0.2 3.5 'highpass=f=60,highpass=f=60'
also shot feathers 651753_10633223 0.6 3.4 'highpass=f=100'
also shot snap 398730_5923045 0 0.45
also shot gulp 450624_9159316 0.05 1.05
done_all
also shot wash 402166_6623543 10.1 3.6
also shot horn 261846_4507644 0.2 3.6
also shot drip 174718_1850811 0 0.47
also shot tada 878609_19512113 0 2.6
done_all
also shot sigh 334061_4226759 0.05 1.95
# The same telephone, from the top of a hill.
also shot faraway 38229_305574 0.3 3.4 'highpass=f=500,lowpass=f=1700,aecho=0.7:0.7:180|390|610:0.4|0.3|0.2'
also choir choir 764330_11744683 2 4.7
done_all
du -ch "$out"/*/*.mp3 | tail -1
