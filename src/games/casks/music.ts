/**
 * The island's tune: a slow habanera, the rhythm Catalan sailors brought home
 * and sing on the beach with rum in the glass, played by the wrong band. A
 * concertina has the melody, in the pentatonic turns and the snapped rhythm of
 * a Scottish air, over a plucked bass that keeps the habanera's dotted step
 * and a harp that fills in behind it.
 *
 * D minor with a major fourth, so it is never quite sad. Sixteen bars at 92,
 * 42 seconds, which an adventure's player hears many times over while thinking:
 * so it is quiet, it leaves holes, and it rests two bars after every pass. The
 * pass ends on the dominant with the bass on A, and goes round.
 */
import { p, REST, type GameAudioOptions, type MusicProfile, type Note } from '../engine';

export const MUSIC_PROFILE: MusicProfile = { session: 'standard' };

/** `NOTE:BEATS` tokens, `r` for a rest; the strong beats lead a little. */
function line(spec: string): Note[] {
  let at = 0;
  return spec.trim().split(/\s+/).map(token => {
    const [name, beats] = token.split(':');
    const length = Number(beats);
    const gain = at % 4 === 0 ? 1 : at % 1 === 0 ? 0.85 : 0.7;
    at += length;
    return name === 'r' ? { freq: REST, beats: length } : { freq: p(name), beats: length, gain };
  });
}

/** A bar of the habanera's step on a chord's root and fifth. */
const step = (root: string, fifth: string): string => `${root}:1.5 ${fifth}:0.5 ${fifth}:1 ${root}:1`;
/** A bar of harp, coming in behind the beat. */
const harp = (a: string, b: string, c: string): string => `r:0.5 ${a}:0.5 ${b}:0.5 ${c}:1 ${b}:0.5 ${a}:1`;

const DM = [step('D2', 'A2'), harp('A3', 'D4', 'F4')];
const C = [step('C2', 'G2'), harp('G3', 'C4', 'E4')];
const G = [step('G2', 'D2'), harp('G3', 'B3', 'D4')];
const F = [step('F2', 'C2'), harp('A3', 'C4', 'F4')];
const A = [step('A2', 'E2'), harp('A3', 'C#4', 'E4')];
const under = (bars: string[][]): [Note[], Note[]] => [line(bars.map(b => b[0]).join(' ')), line(bars.map(b => b[1]).join(' '))];

const FIRST = line(`
  D4:1.5 F4:0.5 G4:1 A4:1       C5:0.5 A4:2.5 r:1
  G4:1.5 A4:0.5 G4:1 F4:1       D4:3 r:1
  D4:1.5 F4:0.5 G4:1 A4:1       C5:0.5 D5:2.5 C5:1
  A4:0.5 G4:1.5 F4:1 G4:1       A4:3 r:1`);
const SECOND = line(`
  F5:1.5 E5:0.5 D5:1 C5:1       D5:0.5 A4:2.5 r:1
  C5:1.5 A4:0.5 G4:1 F4:1       G4:0.5 A4:2.5 r:1
  D4:0.5 F4:1.5 G4:1 A4:1       B4:1.5 A4:1.5 G4:1
  F4:0.5 G4:1.5 F4:1 D4:1       E4:3 r:1`);
const REST_UNDER = under([DM, DM, G, DM, DM, F, C, A]);
const TURN_UNDER = under([F, DM, F, C, DM, G, DM, A]);

export const CASKS_MUSIC: GameAudioOptions = {
  tempo: 92,
  volume: 0.1,
  tonic: p('D4'),
  tracks: [
    // The concertina: a reedy pulse behind a soft filter, breathing in.
    { name: 'lead', wave: 'pulse25', adsr: { attack: 0.05, decay: 0.15, sustain: 0.75, release: 0.12 }, filter: { cutoff: 1900, q: 0.6 }, detune: 9, vibrato: 7, volume: 0.42 },
    { name: 'bass', wave: 'triangle', envelope: 'pluck', volume: 0.85 },
    { name: 'harp', wave: 'triangle', adsr: { attack: 0.004, decay: 0.35, sustain: 0.1, release: 0.4 }, volume: 0.4 }
  ],
  echo: { time: 0.33, feedback: 0.25, mix: 0.16 },
  form: {
    // The bass and the harp walk in alone, once.
    intro: [line('r:4 r:3 A4:1'), ...under([DM, A])],
    sections: { a: [FIRST, ...REST_UNDER], b: [SECOND, ...TURN_UNDER] },
    order: ['a', 'b'],
    rest: { after: 1, beats: 8 }
  },
  stingers: {
    // Arriving at a sink: up the chord, and a bump at the bottom.
    end: [line('D4:0.5 F4:0.5 A4:0.5 D5:1.5 r:0.5 D4:1.5'), line('D2:1 A2:1 D2:1.5 D2:1.5'), line('r:1 A3:0.5 D4:0.5 F4:1.5 r:1.5')]
  }
};
