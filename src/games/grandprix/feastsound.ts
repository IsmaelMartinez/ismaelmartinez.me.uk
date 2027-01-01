/**
 * What is heard at the podium from close by: feet on the steps, cups set down, corks, foam, shutters, the paper going up. When is the ceremony's to say
 * (`cues`), so that ear and eye have the one plan; the crowd and the music are not in here. Nothing in it has been heard by whoever wrote it, only measured.
 */
import type { Cue } from './ceremony';
import { bake, levelOf, RATE, struck, type Desk, type Noise } from './pitsound';
import { clamp } from '../engine/math';

type What = Cue['what'];
const OWN: Partial<Record<What, { last: number; level: number; make: (d: Desk) => void }>> = {
  // A pop with a hollow behind it.
  cork: { last: 0.3, level: 0.95, make: d => {
    d.ring(0, 410, 0.02, 1.6, 0.6);
    d.ring(0.001, 190, 0.04, 1.2, 0.75);
    d.puff(0, 1500, 0.7, 0.012, 1.8, 0.0006);
    d.puff(0.012, 5200, 0.5, 0.07, 0.35, 0.004);
  } },
  // The rush of it, and what is left spitting.
  fizz: { last: 2.6, level: 0.34, make: d => {
    d.rush(0, 1.5, 3900, 0.5, 0.8);
    d.rush(0.1, 2.3, 6400, 0.6, 0.45);
    for (let t = 0.2; t < 2.3; t += d.some(0.02, 0.07)) d.puff(t, d.some(3000, 7000), 1.4, 0.008, d.some(0.1, 0.45), 0.003);
  } },
  pour: { last: 1.5, level: 0.24, make: d => {
    for (let t = 0; t < 1.2; t += d.some(0.05, 0.12)) d.ring(t, d.some(380, 720), 0.025, d.some(0.4, 1), 1.25);
    d.rush(0, 1.3, 1800, 0.6, 0.25);
  } },
  clink: { last: 0.5, level: 0.4, make: d => {
    for (const [hz, l] of [[2140, 1], [3410, 0.6], [5270, 0.4]]) d.ring(0, hz, 0.09, l);
    d.puff(0, 4200, 0.8, 0.004, 0.8, 0.0005);
  } },
  // A hollow silver thing on a wooden step.
  set: { last: 0.6, level: 0.5, make: d => {
    d.ring(0, 142, 0.05, 1.1, 0.8);
    d.puff(0, 620, 0.7, 0.02, 1, 0.001);
    for (const [hz, l] of [[905, 0.5], [1490, 0.35], [2380, 0.22]]) d.ring(0.002, hz, 0.12, l);
    d.ring(0.07, 150, 0.03, 0.4);
  } },
  land: { last: 0.4, level: 0.6, make: d => {
    d.ring(0, 92, 0.07, 1.6, 0.7);
    d.puff(0, 420, 0.6, 0.04, 1.6, 0.002);
    d.ring(0.03, 128, 0.04, 0.7);
  } },
  // Two tubes of paper: a thump of air and then the rustle of it.
  pop: { last: 1.6, level: 0.8, make: d => {
    d.ring(0, 74, 0.1, 1.7, 0.6);
    d.puff(0, 520, 0.5, 0.05, 2.2, 0.001);
    d.puff(0.02, 2600, 0.5, 0.25, 0.8, 0.02);
    for (let t = 0.15; t < 1.4; t += d.some(0.01, 0.04)) d.puff(t, d.some(3500, 8000), 1.2, 0.01, d.some(0.03, 0.16) * (1.5 - t), 0.004);
  } },
  photo: { last: 0.2, level: 0.16, make: d => {
    d.puff(0, 3100, 1, 0.006, 1, 0.0006);
    d.puff(0.052, 2300, 1, 0.009, 0.8, 0.0008);
    d.whine(0.07, 0.1, t => 1900 + 3000 * t, 0.06);
  } }
};
/** These it has in common with the pits. */
const COMMON: Partial<Record<What, Noise>> = { step: 'step', clap: 'clap', shout: 'shout' };
export const HEARD = [...Object.keys(OWN), ...Object.keys(COMMON)] as What[];
/** One of them as it is played, as loud as it can be. Pure. */
export function noiseOf(what: What): Float32Array<ArrayBuffer> {
  const own = OWN[what];
  return own ? struck(own.last, own.make, 700 + HEARD.indexOf(what)) : bake(COMMON[what]!);
}
/** What begins after `from` and no later than `to`: each of them once, however long a frame was. */
export const between = (cues: readonly Cue[], from: number, to: number): readonly Cue[] => cues.filter(q => q.at > from && q.at <= to);

export interface FeastSound {
  /** Every frame of a podium, with how long it has been on. Nothing is owed for what was missed while the page was away. */
  update(cues: readonly Cue[], time: number, level: number): void;
  cut(): void;
}
export function createFeastSound(ctx: BaseAudioContext, out: AudioNode): FeastSound {
  const shelf = new Map<What, AudioBuffer>();
  const desk = ctx.createGain();
  desk.connect(out);
  let was = 0;
  const get = (what: What): AudioBuffer => {
    let b = shelf.get(what);
    if (!b) {
      const data = noiseOf(what);
      b = ctx.createBuffer(1, data.length, RATE);
      b.copyToChannel(data, 0);
      shelf.set(what, b);
    }
    return b;
  };
  return {
    update(cues, time, level) {
      desk.gain.setTargetAtTime(1, ctx.currentTime, 0.02);
      if (time < was) was = 0;
      // Made one a frame while they are still on the stairs.
      const next = HEARD.find(q => !shelf.has(q));
      if (next) get(next);
      if (time - was < 0.5) for (const q of between(cues, was, time)) {
        const source = ctx.createBufferSource();
        source.buffer = get(q.what);
        // No two of a kind alike, and each as it was if the same scene is seen again.
        const luck = Math.abs(Math.sin(q.at * 91.7)) % 1;
        source.playbackRate.value = 0.94 + 0.12 * luck;
        const gain = ctx.createGain();
        gain.gain.value = level * 1.5 * (OWN[q.what]?.level ?? 0.5 * levelOf(COMMON[q.what]!)) * (0.85 + 0.3 * luck);
        const place = ctx.createStereoPanner();
        place.pan.value = clamp(q.x / 5, -0.8, 0.8);
        source.connect(gain).connect(place).connect(desk);
        source.start();
      }
      was = time;
    },
    cut() {
      was = 0;
      desk.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    }
  };
}
