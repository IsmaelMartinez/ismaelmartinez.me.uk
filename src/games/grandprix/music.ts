/**
 * The Grand Prix score: Japanese jazz-fusion of the late eighties, the sound
 * race broadcasts of the period wore.
 *
 * Reference and brief (ADR 003: sound like the reference, never copy a
 * melody). A singing wind-synth lead over IV V iii vi, a slapped bass that
 * never sits down, glassy sixteenth arpeggios and a big gated kit. Every tune
 * here is original; the idiom is evoked by harmony, tempo and timbre only.
 *
 * Voices. The lead is a sawtooth through a low-pass that opens as the note
 * speaks, with a held sustain and vibrato, which is a breath controller; the
 * bass is two-operator FM at ratio 2 with a fast-falling index, a slap; the
 * arpeggio is a narrow pulse kept thin so the engine note has the middle of
 * the spectrum to itself; the drums are the engine's kit.
 *
 * Form. `order` is the menus: sixteen half-time bars in B minor at
 * `MENU_TEMPO`. The `race` scene is 32 bars in D major at `RACE_TEMPO`, a tune
 * (a), a bridge (b), the tune again and a chorus (c) that climbs to E6. Both
 * hand back to their top from the chord of A, never from home.
 */
import { p, REST } from '../engine/pitch';
import type { DrumName, GameAudioOptions, MusicProfile, Note } from '../engine/audio';

export const MENU_TEMPO = 104;
export const RACE_TEMPO = 152;
export const SCENES = { race: 'race' } as const;
export const STINGERS = { podium: 'podium', flag: 'flag' } as const;

const DRUMS: Record<string, [DrumName, number]> = { k: ['kick', 0.95], s: ['snare', 1], h: ['hat', 0.4] };

/** `E5:1.5@.8` a note, `r` a rest, `k` `s` `h` the kit; a length holds until the next one; each `|` must close four beats. */
function line(text: string): Note[] {
  const out: Note[] = [];
  let beats = 0.5;
  let bar = 0;
  let at = 0;
  for (const token of text.match(/\||[^\s|]+/g) ?? []) {
    if (token === '|') {
      if (Math.abs(bar - 4) > 1e-9) throw new Error(`a bar of ${bar} beats in "${text.trim().slice(0, 40)}"`);
      bar = 0;
      continue;
    }
    const [head, level] = token.split('@');
    const [name, length] = head.split(':');
    if (length !== undefined) beats = Number(length);
    const ease = at % 1 ? 0.84 : 1;
    const drum = DRUMS[name];
    if (name === 'r') out.push({ freq: REST, beats });
    else if (drum) out.push({ freq: REST, beats, drum: drum[0], gain: level ? Number(level) : drum[1] * ease });
    else out.push({ freq: p(name), beats, gain: level ? Number(level) : ease });
    bar += beats;
    at += beats;
  }
  return out;
}

const bars = <T extends string[]>(list: string, make: (...parts: T) => string): string => list.trim().split(/\s+/).map(b => `${make(...(b.split('/') as T))} |`).join(' ');

/** Root and fifth written out, `B1/F#2/B2` as root, fifth, octave. */
const slap = (r: string, f: string, o: string): string => `${r}:.5 ${r}:.25 ${r}:.25 ${o}:.5 ${r}:.5 r:.25 ${r}:.25 ${o}:.5 ${f}:.5 ${o}:.5`;
const walk = (r: string, f: string, o: string): string => `${r}:1.5 ${r}:.5 r:.5 ${f}:.5 ${o}:1`;
const glass = (a: string, b: string, c: string): string => `${a}:.25 ${b} ${c} ${b} ${a} ${c} ${b} ${c} ${a} ${b} ${c} ${b} ${a} ${c} ${b} ${c}`;
const slow = (a: string, b: string, c: string): string => `${a}:.5 ${b} ${c} ${b} ${a} ${c} ${b} ${c}`;

const BEAT = 'k:.5 h s h k:.25 k h:.5 s h |';
const PUSH = 'k:.5 h:.25 h s:.5 h:.25 k r:.25 k h:.5 s h:.25 k |';
const FILL = 'k:.5 h s h:.25 s k:.5 s:.25 s s:.25@.7 s@.8 s@.9 s |';
const HALF = 'k:.5 h h h s h h k |';
const TURN = 'k:.5 h h h s h s:.25@.6 s@.75 s:.5 |';
const kit = (n: number, a: string, b: string): string => a.repeat(n - 1) + b;

const G = 'G1/D2/G2';
const A = 'A1/E2/A2';
const Fs = 'F#1/C#2/F#2';
const B = 'B1/F#2/B2';
const E = 'E1/B1/E2';
const D = 'D2/A2/D3';
const g = 'G4/B4/D5';
const a = 'A4/C#5/E5';
const f = 'F#4/A4/C#5';
const b = 'F#4/B4/D5';
const e = 'G4/B4/E5';
const d = 'F#4/A4/D5';
const fMajor = 'F#4/A#4/C#5';

const menuA: Note[][] = [
  line(`r:1 F#5:1.5 E5:.5 D5:1 | B4:2.5 D5:.5 E5:1 | F#5:1.5 A5:.5 F#5:2 | r:.5 E5:1 C#5:.5 E5:2 |
    r:1 F#5:1.5 G5:.5 A5:1 | B5:2 A5:.5 G5:.5 D5:1 | r:.5 E5:1 G5:.5 B5:1 G5:1 | F#5:1.5 E5:.5 C#5:2 |`),
  line(bars(`${B} ${G} ${D} ${A} ${B} ${G} ${E} ${Fs}`, walk)),
  line(bars(`${b} ${g} ${d} ${a} ${b} ${g} ${e} ${fMajor}`, slow)),
  line(kit(8, HALF, TURN))
];
const menuB: Note[][] = [
  line(`B5:1.5 A5:.5 G5:1 D5:1 | r:.5 E5:1 A5:.5 C#6:2 | A5:1.5 F#5:.5 C#5:1 E5:1 | D5:3 r:1 |
    r:.5 G5:1 F#5:.5 E5:1 B4:1 | D5:1.5 G5:.5 B5:2 | A5:1.5 E5:.5 C#5:1 E5:1 | r:.5 A5:1 G5:.5 E5:2 |`),
  line(bars(`${G} ${A} ${Fs} ${B} ${E} ${G} ${A} ${A}`, walk)),
  line(bars(`${g} ${a} ${f} ${b} ${e} ${g} ${a} ${a}`, slow)),
  line(kit(8, HALF, TURN))
];
const raceA: Note[][] = [
  line(`r:.5 D5:1 E5:.5 F#5:1.5 D5:.5 | E5:.5 F#5:.5 A5:1.5 E5:.5 C#5:1 | r:.5 C#5:1 E5:.5 F#5:1 A5:1 | F#5:1.5 E5:.5 D5:1 B4:1 |
    r:.5 D5:1 E5:.5 F#5:1 G5:1 | A5:1.5 G5:.5 F#5:.5 E5:.5 C#5:1 | D5:.5 F#5:.5 B5:2 A5:1 | F#5:1.5 E5:.5 F#5:1 r:1 |`),
  line(bars(`${G} ${A} ${Fs} ${B} ${G} ${A} ${B} ${B}`, slap)),
  line(bars(`${g} ${a} ${f} ${b} ${g} ${a} ${b} ${b}`, glass)),
  line(kit(4, BEAT, PUSH) + kit(4, BEAT, FILL))
];
const raceB: Note[][] = [
  line(`r:.5 G5:1 F#5:.5 E5:.5 G5:.5 B5:1 | A5:1.5 G5:.5 E5:1 C#5:1 | r:.5 F#5:1 E5:.5 D5:.5 F#5:.5 A5:1 | B5:1.5 A5:.5 G5:1 D5:1 |
    r:.5 B5:1 G5:.5 E5:1 G5:1 | C#6:1.5 A#5:.5 F#5:1 A#5:1 | D6:1 C#6:.5 B5:.5 A5:.5 F#5:1 D5:.5 | E5:1 F#5:.5 G5:.5 A5:1 C#6:1 |`),
  line(bars(`${E} ${A} ${D} ${G} ${E} ${Fs} ${B} ${A}`, slap)),
  line(bars(`${e} ${a} ${d} ${g} ${e} ${fMajor} ${b} ${a}`, glass)),
  line(kit(4, PUSH, PUSH) + kit(4, PUSH, FILL))
];
const raceC: Note[][] = [
  line(`D6:1.5 C#6:.5 B5:1 A5:1 | r:.5 A5:.5 C#6:1.5 B5:.5 A5:1 | A5:1 F#5:.5 E5:.5 F#5:2 | r:.5 F#5:.5 B5:.5 C#6:.5 D6:2 |
    E6:1.5 D6:.5 B5:1 G5:1 | r:.5 F#5:.5 A#5:1 C#6:1.5 E6:.5 | D6:2 B5:.5 A5:.5 G5:1 | A5:.5 B5:.5 C#6:1 E5:1 r:1 |`),
  line(bars(`${G} ${A} ${Fs} ${B} ${E} ${Fs} ${G} ${A}`, slap)),
  line(bars(`${g} ${a} ${f} ${b} ${e} ${fMajor} ${g} ${a}`, glass)),
  line(kit(4, PUSH, PUSH) + kit(4, PUSH, FILL))
];

export const GRANDPRIX_MUSIC: GameAudioOptions = {
  tempo: MENU_TEMPO,
  volume: 0.13,
  tonic: p('D4'),
  echo: { time: 0.19, feedback: 0.22, mix: 0.16 },
  tracks: [
    { name: 'lead', wave: 'sawtooth', volume: 0.62, vibrato: 11, adsr: { attack: 0.035, decay: 0.2, sustain: 0.72, release: 0.09 }, filter: { cutoff: 2600, q: 2, envAmount: -1.6, envDecay: 0.07 } },
    { name: 'bass', wave: 'sine', volume: 0.95, fm: { ratio: 2, index: 3.4, indexDecay: 0.07 } },
    { name: 'glass', wave: 'pulse12', volume: 0.2, pan: 0.35 },
    { name: 'drums', volume: 0.8 }
  ],
  form: {
    intro: [line('r:2 F#5:.5 E5 D5 C#5 |'), line(bars(A, walk)), line(bars(a, slow)), line('r:2 s:.5@.6 s@.75 s@.9 s |')],
    sections: { menuA, menuB, raceA, raceB, raceC },
    order: ['menuA', 'menuB'],
    scenes: { race: { order: ['raceA', 'raceB', 'raceA', 'raceC'], tempo: RACE_TEMPO } }
  },
  stingers: {
    podium: [line('D5:.5 F#5 A5 D6:1 C#6:.25 D6 E6:1 | F#6:2 r:2 |'), line(`${bars(G, walk)} D2:3 r:1 |`), line(`${bars(g, slow)} ${bars(d, slow)}`), line('k:.5 s k s:.25 s s:.5 s k k | k:.5 s:1.5 r:2 |')],
    flag: [line('A5:.5 F#5 D5 F#5 E5:2 |'), line(bars(A, walk)), line(bars(a, slow)), line('k:.5 h s h k:2 |')]
  }
};

export const MUSIC_PROFILE: MusicProfile = { session: 'standard', scenes: { race: { session: 'standard', fastestTempo: RACE_TEMPO } } };
