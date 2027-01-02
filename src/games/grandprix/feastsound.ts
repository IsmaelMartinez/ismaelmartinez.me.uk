/**
 * What is heard at the podium from close by: the paper going up. When is the ceremony's to say
 * (`cues`), so that ear and eye have the one plan; the crowd and the music are not in here. Nothing in it has been heard by whoever wrote it, only measured.
 */
import type { Cue } from './ceremony';
import { RATE, struck } from './pitsound';
import { clamp } from '../engine/math';

/** Two tubes of paper: a thump of air and then the rustle of it. Pure. */
export const popped = (): Float32Array<ArrayBuffer> => struck(1.6, d => {
  d.ring(0, 74, 0.1, 1.7, 0.6);
  d.puff(0, 520, 0.5, 0.05, 2.2, 0.001);
  d.puff(0.02, 2600, 0.5, 0.25, 0.8, 0.02);
  for (let t = 0.15; t < 1.4; t += d.some(0.01, 0.04)) d.puff(t, d.some(3500, 8000), 1.2, 0.01, d.some(0.03, 0.16) * (1.5 - t), 0.004);
}, 703);
const LEVEL = 0.8;
/** What begins after `from` and no later than `to`: each of them once, however long a frame was. */
export const between = (cues: readonly Cue[], from: number, to: number): readonly Cue[] => cues.filter(q => q.at > from && q.at <= to);

export interface FeastSound {
  /** Every frame of a podium, with how long it has been on. Nothing is owed for what was missed while the page was away. */
  update(cues: readonly Cue[], time: number, level: number): void;
  cut(): void;
}
export function createFeastSound(ctx: BaseAudioContext, out: AudioNode): FeastSound {
  let shelf: AudioBuffer | null = null;
  const desk = ctx.createGain();
  desk.connect(out);
  let was = 0;
  const get = (): AudioBuffer => {
    if (!shelf) {
      const data = popped();
      shelf = ctx.createBuffer(1, data.length, RATE);
      shelf.copyToChannel(data, 0);
    }
    return shelf;
  };
  return {
    update(cues, time, level) {
      desk.gain.setTargetAtTime(1, ctx.currentTime, 0.02);
      if (time < was) was = 0;
      // Made before it is wanted.
      get();
      if (time - was < 0.5) for (const q of between(cues, was, time)) {
        const source = ctx.createBufferSource();
        source.buffer = get();
        // No two of a kind alike, and each as it was if the same scene is seen again.
        const luck = Math.abs(Math.sin(q.at * 91.7)) % 1;
        source.playbackRate.value = 0.94 + 0.12 * luck;
        const gain = ctx.createGain();
        gain.gain.value = level * 1.5 * LEVEL * (0.85 + 0.3 * luck);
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
