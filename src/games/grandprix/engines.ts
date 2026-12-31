/**
 * The engines are recordings of real Formula 1 cars, cut into loops by
 * `scripts/grandprix/engines.py`: each at several revs, on power and off it,
 * and one of an idle. All of a car's loops turn together and fade into one
 * another as the revs and the throttle move. The V12 is not a V12: no free
 * recording of one was found, and it is made from a V10's (see the script).
 */
import { clamp } from '../engine/math';
import barks from './assets/engines/barks.mp3?url';
import v10 from './assets/engines/v10.mp3?url';
import v12 from './assets/engines/v12.mp3?url';
import v8 from './assets/engines/v8.mp3?url';
import { BARKS, LOOPS, RATE } from './engines.data';

export type Cylinders = 8 | 10 | 12;
export interface Loop {
  kind: 'on' | 'off' | 'idle';
  /** What it was made to sound at. */
  rpm: number;
  start: number;
  length: number;
  /** Turns of a four-stroke's cycle, two of the crank each. */
  cycles: number;
}
export interface Bark {
  start: number;
  length: number;
}
type File = Cylinders | 'barks';
export const FILES: Record<File, string> = { 8: v8, 10: v10, 12: v12, barks };
/** What the licence asks to be said, wherever the engines are heard. */
export const ENGINE_CREDIT = {
  text: 'rfhache', free: 'Heigh-hoo, Chris Weaver', source: 'https://freesound.org/people/rfhache/sounds/101338/',
  licence: 'https://creativecommons.org/licenses/by/4.0/'
} as const;

/**
 * The revs a loop really turns at. Its length is a whole number of samples and
 * its label is not that exact; by the label the loops would drift apart over a
 * race and cancel where they cross.
 */
export const trueRpm = (q: Loop): number => (q.cycles * 120 * RATE) / q.length;

/** How much a band at `c` sounds at `x` with neighbours at `lo` and `hi`, all of them logarithms of revs; one without a neighbour on that side is all there is there. */
const weight = (x: number, lo: number, c: number, hi: number): number => (x < c ? (lo === -Infinity ? 1 : clamp((x - lo) / (c - lo), 0, 1)) : hi === Infinity ? 1 : clamp((hi - x) / (hi - c), 0, 1));
/** How much of each band sounds at these revs: two neighbours at most, adding up to one. */
export const share = (bands: readonly number[], rpm: number): number[] =>
  bands.map((c, k) => weight(Math.log(rpm), k ? Math.log(bands[k - 1]) : -Infinity, Math.log(c), k < bands.length - 1 ? Math.log(bands[k + 1]) : Infinity));

/** Where each of a car's loops lies between those of its own kind: three numbers a loop, worked out once. */
export function placed(loops: readonly Loop[]): Float64Array {
  const out = new Float64Array(loops.length * 3);
  loops.forEach((q, k) => {
    const kin = loops.filter(o => o.kind === q.kind);
    const at = kin.indexOf(q);
    out.set([at ? Math.log(kin[at - 1].rpm) : -Infinity, Math.log(q.rpm), at < kin.length - 1 ? Math.log(kin[at + 1].rpm) : Infinity], k * 3);
  });
  return out;
}

/** The level of each of a car's loops, at these revs and with this much of the throttle. It is asked for every engine there is in every frame, so it fills a list it is given. */
export function mix(loops: readonly Loop[], rpm: number, load: number, at = placed(loops), out = new Float64Array(loops.length)): Float64Array {
  const level = (rpm / 13800) ** 0.45;
  // Between idling and running.
  const run = (clamp((rpm - 4500) / 1500, 0, 1) * Math.PI) / 2;
  const on = Math.sqrt(load);
  const off = 0.42 * (1 - load) * Math.sin(run);
  const idle = 0.62 * (1 - load) * Math.cos(run);
  const x = Math.log(rpm);
  for (let k = 0; k < loops.length; k++) {
    const kind = loops[k].kind;
    out[k] = level * (kind === 'on' ? on : kind === 'off' ? off : idle) * weight(x, at[k * 3], at[k * 3 + 1], at[k * 3 + 2]);
  }
  return out;
}

/** Decoders put different amounts of nothing in front of an MP3; the tick at its start says how much. Seconds. */
export function findTick(b: { sampleRate: number; getChannelData(c: number): Float32Array }): number {
  const d = b.getChannelData(0);
  // The first thing in the file: what follows it is louder by the time a loop is under way.
  const first = Math.max(0, d.findIndex(v => Math.abs(v) > 0.4));
  let at = first;
  for (let k = first; k < Math.min(d.length, first + b.sampleRate * 0.002); k++) if (Math.abs(d[k]) > Math.abs(d[at])) at = k;
  return at / b.sampleRate;
}

export interface Recording {
  buffer: AudioBuffer;
  tick: number;
}
export interface Engines {
  /** The recording, or null while it is on its way. Asking sends for it, and again in a while if it failed. */
  get(file: File): Recording | null;
}
export function createEngines(ctx: BaseAudioContext, load: (url: string) => Promise<ArrayBuffer>): Engines {
  const held = new Map<File, Recording>();
  /** When a file may next be asked for; it is asked about every frame, and each failure doubles the wait. */
  const next = new Map<File, number>();
  let wait = 10;
  const send = async (file: File): Promise<void> => {
    next.set(file, Infinity);
    try {
      const buffer = await ctx.decodeAudioData(await load(FILES[file]));
      held.set(file, { buffer, tick: findTick(buffer) });
    } catch {
      // The synthesised engine goes on meanwhile.
      next.set(file, ctx.currentTime + wait);
      wait = Math.min(300, wait * 2);
    }
  };
  return {
    get(file) {
      if (!held.has(file) && ctx.currentTime >= (next.get(file) ?? 0)) void send(file);
      return held.get(file) ?? null;
    }
  };
}

export interface Turning {
  /** Turns the engine at these revs; `time` is how quickly it gets there. */
  set(rpm: number, load: number, time: number): void;
  stop(at: number): void;
}
/** A car's engine playing into `out`. A car that is not the player's makes do with three loops. */
export function turn(ctx: BaseAudioContext, { buffer, tick }: Recording, cylinders: Cylinders, rpm: number, out: AudioNode, full: boolean): Turning {
  const loops = full ? LOOPS[cylinders] : LOOPS[cylinders].filter(q => q.kind === 'idle' || q.rpm === (q.kind === 'on' ? 11000 : 9400));
  // A moment ahead, so that all of them begin on the same sample and not on whichever block comes next.
  const at = ctx.currentTime + 0.03;
  const parts = loops.map(q => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = tick + q.start / RATE;
    source.loopEnd = source.loopStart + q.length / RATE;
    source.playbackRate.value = rpm / trueRpm(q);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(out);
    source.start(at, source.loopStart);
    return { source, gain, base: trueRpm(q) };
  });
  const lies = placed(loops);
  const levels = new Float64Array(loops.length);
  return {
    set(revs, load, time) {
      const now = ctx.currentTime;
      mix(loops, revs, load, lies, levels);
      for (let k = 0; k < parts.length; k++) {
        const p = parts[k];
        // One time for all of them, or they part company.
        p.source.playbackRate.setTargetAtTime(revs / p.base, now, time);
        p.gain.gain.setTargetAtTime(levels[k], now, 0.02);
      }
    },
    stop(when) {
      for (const p of parts) p.source.stop(when);
    }
  };
}

/** One bark from the exhausts, a different one each time, and through somebody else's pipes if told so. */
export function createBarks(ctx: BaseAudioContext, out: AudioNode): (r: Recording, level: number, rate: number, after?: number, to?: AudioNode) => void {
  let last = -1;
  return ({ buffer, tick }, level, rate, after = 0, to = out) => {
    let k = Math.floor(Math.random() * (BARKS.length - 1));
    if (k >= last && last >= 0) k++;
    last = k;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = level;
    source.connect(gain).connect(to);
    source.start(ctx.currentTime + after, tick + BARKS[k].start / RATE, BARKS[k].length / RATE);
  };
}
