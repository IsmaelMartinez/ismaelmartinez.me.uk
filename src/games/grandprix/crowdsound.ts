/**
 * What the people in the stands sound like. They are made of voices, each a throat with vowels in it, a hundred and more to a
 * recording: a murmur, shouting and clapping that go round for as long as anybody is near, none as long as another or as a tune, so
 * that they never come round together; and what a stand does all at once, a gasp, a roar, a groan, a laugh. Over it, seldom and
 * never twice after the same time, a horn, a whistle, drums or a song that is nobody's. All of it is worked out while the first circuit loads.
 * What is heard of it, how loud and from which side comes from `uproarOf` in `gl/mood.ts`.
 */
import { clamp, seededRng } from '../engine/math';
import type { Uproar } from './gl/mood';

/** Middle, second and third of what a mouth lets through, Hz, for the vowels a crowd has. */
const VOWELS = { a: [760, 1240, 2550], o: [470, 860, 2450], e: [520, 1750, 2500], u: [340, 760, 2300] } as const;
type Vowel = keyof typeof VOWELS;

interface Room {
  rng: () => number;
  some(from: number, to: number): number;
  /** Somebody: `hz` from the beginning to the end of it, how loud, how hard it is pressed, and how quickly it comes and goes. */
  voice(at: number, last: number, hz: (f: number) => number, vowel: Vowel, level: number, up?: number, away?: number): void;
  /** Air through a band, falling away by `decay`. */
  clap(at: number, hz: number, decay: number, level: number, q?: number): void;
  /** A reed through a horn: two of them, a little apart. */
  reed(at: number, last: number, hz: number, level: number, up: number, sag: number, open: number): void;
  /** Something struck that has a skin on it. */
  drum(at: number, hz: number, level: number): void;
  whistle(at: number, last: number, hz: (f: number) => number, level: number): void;
}

/** Writes into `out` as if it were a ring: what begins near the end of it goes on at the beginning, so that no seam is heard. */
function roomOf(out: Float32Array, rate: number, seed: number): Room {
  const rng = seededRng(seed);
  const N = out.length;
  const each = (at: number, last: number, f: (t: number) => number): void => {
    let i = Math.round(at * rate) % N;
    for (let k = 0, n = Math.ceil(last * rate); k < n; k++) {
      out[i] += f(k / rate);
      if (++i === N) i = 0;
    }
  };
  const band = (hz: number, q: number): ((x: number) => number) => {
    const w = (2 * Math.PI * Math.min(hz, rate * 0.44)) / rate;
    const a = Math.sin(w) / (2 * q);
    const [b, c, g] = [(-2 * Math.cos(w)) / (1 + a), (1 - a) / (1 + a), a / (1 + a)];
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return x => {
      const y = g * (x - x2) - b * y1 - c * y2;
      x2 = x1; x1 = x;
      y2 = y1; y1 = y;
      return y;
    };
  };
  const some = (from: number, to: number): number => from + (to - from) * rng();
  const held = (t: number, last: number, up: number, away: number): number => {
    const e = clamp(t / up, 0, 1) * clamp((last - t) / away, 0, 1);
    return e * e * (3 - 2 * e);
  };
  return {
    rng, some,
    voice(at, last, hz, vowel, level, up = 0.06, away = 0.16) {
      // No two mouths are of a size, and nobody holds a note like a machine.
      const size = some(0.9, 1.16);
      const [one, two, three] = VOWELS[vowel].map((f, k) => band(f * size, [5, 8, 9][k]));
      const [shakes, off, breath] = [some(4.5, 6.5), rng() * 6, some(0.1, 0.35)];
      let turn = rng();
      let soft = 0;
      each(at, last, t => {
        turn += (hz(t / last) * (1 + 0.006 * Math.sin(t * shakes * 6.283 + off) + 0.01 * (rng() - 0.5))) / rate;
        if (turn >= 1) turn -= 1;
        // Air let go of quickly and stopped at once, with the corners off it.
        soft += ((turn < 0.6 ? turn / 0.6 : 1 - (turn - 0.6) / 0.4) - 0.5 + (rng() - 0.5) * breath - soft) * 0.6;
        const x = soft + (turn < 0.06 ? -0.5 : 0);
        return (one(x) + 0.55 * two(x) + 0.28 * three(x)) * held(t, last, up, away) * level;
      });
    },
    clap(at, hz, decay, level, q = 1.3) {
      const through = band(hz, q);
      each(at, decay * 6, t => through(rng() * 2 - 1) * Math.min(1, t / 0.0008) * Math.exp(-t / decay) * level * 3);
    },
    reed(at, last, hz, level, up, sag, open) {
      const [b, c] = [band(open, 0.7), band(open * 2.3, 1.5)];
      let [p, q] = [rng(), rng()];
      each(at, last, t => {
        const f = hz * (1 - sag * clamp((t - last * 0.6) / (last * 0.4), 0, 1) - 0.05 * Math.exp(-t / 0.03));
        p = (p + f / rate) % 1;
        q = (q + (f * 1.007) / rate) % 1;
        const x = Math.tanh(3 * Math.sin(p * 6.283) + 1.2) + Math.tanh(3 * Math.sin(q * 6.283) + 1.2);
        return (b(x) + 0.5 * c(x)) * held(t, last, up, 0.12) * level;
      });
    },
    drum(at, hz, level) {
      const skin = band(hz * 6, 0.8);
      let turn = 0;
      each(at, 0.4, t => {
        turn += (hz * (1 + 0.5 * Math.exp(-t / 0.02))) / rate;
        return (Math.sin(turn * 6.283) * Math.exp(-t / 0.09) + skin(rng() * 2 - 1) * 1.4 * Math.exp(-t / 0.025)) * Math.min(1, t / 0.001) * level;
      });
    },
    whistle(at, last, hz, level) {
      const breath = band(2600, 2);
      let turn = 0;
      each(at, last, t => {
        turn += hz(t / last) / rate;
        return (Math.sin(turn * 6.283) + 0.25 * breath(rng() * 2 - 1)) * held(t, last, 0.02, 0.05) * level;
      });
    }
  };
}

const pickOf = <T>(of: readonly T[], f: number): T => of[Math.min(of.length - 1, Math.floor(f * of.length))];
/** A song that goes up and comes home again, eight steps a bar; nobody's in particular, and without a word in it. Half steps from the lowest note, and beats. */
const SONG: readonly (readonly [number, number])[] = [[0, 1], [0, 1], [5, 1.5], [4, 0.5], [2, 1], [0, 1], [2, 2], [2, 1], [2, 1], [7, 1.5], [5, 0.5], [4, 1], [2, 1], [0, 2]];
const TEMPO = 0.46;

/** `make` stops for breath after everybody, so that whoever makes it can as well. */
interface Made { last: number; rate: number; make(r: Room): Generator<undefined, void> }
export const TAKES = {
  // Hundreds who talk: short, low, and one after another.
  murmur: { last: 7.3, rate: 8000, *make(r) {
    for (let k = 0; k < 360; k++) {
      const [hz, last] = [r.some(95, 235), r.some(0.12, 0.42)];
      r.voice(r.some(0, 7.3), last, f => hz * (1.06 - 0.14 * f), pickOf(['a', 'o', 'e', 'u'] as const, r.rng()), r.some(0.4, 1), 0.04, 0.08);
      yield;
    }
  } },
  // And those who shout, each once for as long as the breath lasts.
  shouts: { last: 11.9, rate: 12000, *make(r) {
    for (let k = 0; k < 170; k++) {
      const [hz, last, rise] = [110 * 2 ** (r.rng() * 1.95), r.some(0.35, 1.5), r.some(0.04, 0.22)];
      r.voice(r.some(0, 11.9), last, f => hz * (1 + rise * Math.sin(Math.min(1, f * 1.3) * 2.2)), pickOf(['a', 'a', 'e', 'o'] as const, r.rng()), r.some(0.45, 1), r.some(0.05, 0.14), Math.min(0.4, last / 2));
      yield;
    }
  } },
  // Pairs of hands, every pair at a pace of its own and with a sound of its own.
  claps: { last: 9.1, rate: 12000, *make(r) {
    for (let k = 0; k < 34; k++) {
      const [gap, hz, level] = [r.some(0.19, 0.36), r.some(850, 2300), r.some(0.12, 1) ** 1.7];
      const from = r.rng() * 9.1;
      for (let t = 0; t < r.some(4, 9); t += gap * r.some(0.93, 1.08)) r.clap(from + t, hz * r.some(0.95, 1.05), r.some(0.006, 0.013), level * r.some(0.7, 1));
      yield;
    }
  } },
  // Breath in, and out again as an "ooh" that falls.
  ooh: { last: 2.1, rate: 12000, *make(r) {
    for (let k = 0; k < 14; k++) r.clap(r.some(0.02, 0.2), r.some(1500, 3200), 0.09, 0.05, 0.7);
    for (let k = 0; k < 52; k++) {
      const [hz, last, low] = [(r.rng() < 0.45 ? 205 : 345) * r.some(0.84, 1.2), r.some(0.8, 1.35), r.some(0.54, 0.66)];
      r.voice(0.22 + r.some(0, 0.22) + 0.15 * r.rng() ** 3, last, f => hz * (1 - (1 - low) * f ** 0.8), r.rng() < 0.7 ? 'u' : 'o', r.some(0.3, 1), 0.09, last * 0.4);
      yield;
    }
  } },
  laugh: { last: 1.9, rate: 12000, *make(r) {
    for (let k = 0; k < 30; k++) {
      const [hz, gap, from] = [r.some(150, 330), r.some(0.15, 0.22), r.some(0, 0.45)];
      for (let n = 0; n < 5; n++) r.voice(from + n * gap, 0.12, f => hz * (1.1 - 0.06 * n - 0.15 * f), 'a', 0.85 ** n * r.some(0.3, 1), 0.02, 0.06);
      yield;
    }
  } },
  song: { last: 17 * TEMPO, rate: 8000, *make(r) {
    for (let k = 0; k < 18; k++) {
      const [low, late, tune, level] = [r.rng() < 0.7 ? 131 : 262, r.some(0, 0.11), r.some(0.985, 1.015), r.some(0.3, 1)];
      let at = 0.05;
      for (const [step, beats] of SONG) {
        const hz = low * 2 ** (step / 12) * tune;
        r.voice(at * TEMPO + late + r.some(0, 0.03), beats * TEMPO * 0.93, f => hz * (0.97 + 0.03 * Math.min(1, f * 6)), k % 3 ? 'o' : 'a', level, 0.05, 0.09);
        at += beats;
        yield;
      }
    }
  } },
  drums: { last: 16 * TEMPO * 0.5, rate: 12000, *make(r) {
    // Two low ones and a high one, none of them quite with the others.
    [0, 3, 6, 8, 11, 12, 14].forEach(n => r.drum(n * TEMPO * 0.5 + r.some(0, 0.015) + 0.01, 88, n % 8 ? 0.7 : 1));
    [2, 4, 7, 10, 12, 13, 15].forEach(n => r.drum(n * TEMPO * 0.5 + r.some(0, 0.02) + 0.01, 131, 0.55));
    for (let n = 0; n < 16; n++) if (n % 4 !== 1) r.clap(n * TEMPO * 0.5 + r.some(0, 0.015) + 0.01, 2100, 0.03, n % 4 ? 0.1 : 0.22, 0.8);
    yield;
  } },
  // A can with a reed on it, and what is left in the can by the end.
  horn: { last: 1.05, rate: 12000, *make(r) {
    r.reed(0, 1, 415, 0.6, 0.012, 0.09, 1500);
    r.reed(0.004, 0.97, 523, 0.5, 0.012, 0.11, 1700);
    yield;
  } },
  boat: { last: 2.3, rate: 8000, *make(r) {
    r.reed(0, 1.5, 146, 0.8, 0.15, 0.02, 520);
    r.reed(0.02, 1.48, 185, 0.5, 0.17, 0.02, 600);
    // Off the houses above the harbour.
    r.reed(0.6, 1.6, 146, 0.18, 0.2, 0.02, 380);
    yield;
  } },
  whistle: { last: 0.95, rate: 16000, *make(r) {
    r.whistle(0, 0.32, f => 1900 + 1200 * Math.sin(f * 1.7), 0.7);
    r.whistle(0.4, 0.5, f => 2900 - 900 * f * f + 250 * Math.sin(f * 3.1), 0.8);
    yield;
  } }
} as const satisfies Record<string, Made>;
export type Take = keyof typeof TAKES;
const ALL = Object.keys(TAKES) as Take[];
/** Those that go round for as long as there is anybody. */
const ROUND = ['murmur', 'shouts', 'claps'] as const;

/** One of the recordings, as loud all told as the others that go round, or as loud at its top as it can be: a little more of it each time it is asked. Pure. */
export function* recording(take: Take): Generator<undefined, Float32Array<ArrayBuffer>> {
  const { last, rate, make } = TAKES[take];
  const out = new Float32Array(Math.round(last * rate));
  yield* make(roomOf(out, rate, 500 + ALL.indexOf(take) * 7919));
  let sum = 0;
  let peak = 0;
  for (const v of out) {
    sum += v * v;
    peak = Math.max(peak, Math.abs(v));
  }
  const round = (ROUND as readonly Take[]).includes(take);
  const gain = round ? 0.14 / Math.sqrt(sum / out.length) : 1.3 / peak;
  const away = rate * 0.03;
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * gain) * (round ? 1 : Math.min(1, i / 20, (out.length - 1 - i) / away));
  return out;
}

const kept = new Map<Take, Float32Array<ArrayBuffer>>();
/** What they are played from, which any sound of any visit can do; the page keeps nothing of what is in here. */
const buffers = new Map<Take, AudioBuffer>();
let making: Promise<void> | null = null;
/** How long it works at a stretch, ms. */
const STRETCH = 6;
/** Made by somebody else than the page, which then has nothing to do but to take them. Fails where there is nobody, or somebody who may not. */
const byOthers = (): Promise<void> => new Promise((done, fail) => {
  const worker = new Worker(new URL('./crowdworker.ts', import.meta.url), { type: 'module' });
  const over = (then: () => void): void => {
    worker.terminate();
    then();
  };
  worker.onmessage = ({ data: [take, sound] }: MessageEvent<[Take, Float32Array<ArrayBuffer>]>) => {
    kept.set(take, sound);
    if (take === ALL.at(-1)) over(done);
  };
  worker.onerror = () => over(fail);
});
/** Makes them all beside whatever else is going on, once a visit. Nobody has to wait for it: what is not there yet is not heard yet. */
export const recordAll = (): Promise<void> => (making ??= (async () => {
  try {
    return await byOthers();
  } catch { /* Then here, a little at a time. */ }
  let since = performance.now();
  for (const take of ALL) {
    if (kept.has(take) || buffers.has(take)) continue;
    const work = recording(take);
    for (let q = work.next(); ; q = work.next()) {
      if (q.done) {
        kept.set(take, q.value);
        break;
      }
      if (performance.now() - since < STRETCH) continue;
      await new Promise(r => setTimeout(r));
      since = performance.now();
    }
  }
})());

/** The bed of the crowd's noise for how loud they are: hardly there out in the country, and nine decibels between a quiet stand and one on its feet. Pure. */
export const crowdAt = (uproar: number): number => 0.03 + 0.17 * Math.min(uproar, 3) ** 1.15;
/** What part each of the three has in it, for how loud and how near: they talk, and shout as it gets going, and clap for a feast. All three together are always one. Pure. */
export function partsOf(level: number, feast: number): { murmur: number; shouts: number; claps: number } {
  const up = clamp((level - 0.35) / 1.2, 0, 1);
  const [m, s, c] = [1 - 0.72 * up, 0.25 + 0.85 * up, 0.08 + 0.3 * up + 0.45 * feast];
  const all = Math.hypot(m, s, c);
  return { murmur: m / all, shouts: s / all, claps: c / all };
}
/** What of them reaches the ear past the air between, Hz: a dull roar from far off and every voice from beside. Pure. */
export const openAt = (near: number): number => 900 + 4600 * clamp(near, 0, 1) ** 0.8;

/** What people have with them by country: how likely a horn, a whistle, drums and a song. */
const HAVE: Record<string, readonly [number, number, number, number]> = {
  ITA: [0.4, 0.25, 0.1, 0.25], SMR: [0.4, 0.25, 0.1, 0.25], BRA: [0.15, 0.1, 0.55, 0.2], MEX: [0.2, 0.2, 0.35, 0.25], ESP: [0.2, 0.25, 0.25, 0.3], GBR: [0.35, 0.25, 0.05, 0.35], JPN: [0.25, 0.1, 0.35, 0.3], FRA: [0.4, 0.3, 0.05, 0.25], GER: [0.45, 0.25, 0.05, 0.25]
};
const PLAIN = [0.35, 0.25, 0.15, 0.25] as const;
/**
 * All of them against the effects, set by measurement and not by ear: with the engine flat out beside it a stand in a race is some fifteen
 * decibels below that, which is heard as it goes by and drowns nothing, and one that has just seen who won is five below it or less.
 */
const LOUD = 1.25;
/** No more than this many of what is over at a time, besides the three that go round. */
export const AT_ONCE = 6;
/** Seconds in which it follows them, in the way of `setTargetAtTime`. */
const ROUSED = 0.35;

export interface CrowdSound {
  /** Every frame: how they are, how loud the effects are, what is left of them beside something else, and whether somebody is to be understood just now. */
  update(u: Uproar, level: number, left?: number, busy?: boolean, country?: string): void;
  /** Everybody at once, for something that nobody in the stands could have seen by themselves. */
  cheer(much: number, level: number, wait?: number): void;
  stop(): void;
}

export function createCrowdSound(ctx: BaseAudioContext, out: AudioNode, luck: () => number = Math.random): CrowdSound {
  const bufferOf = (take: Take): AudioBuffer | undefined => {
    let b = buffers.get(take);
    const data = kept.get(take);
    if (!b && data) {
      b = ctx.createBuffer(1, data.length, TAKES[take].rate);
      b.copyToChannel(data, 0);
      buffers.set(take, b);
      kept.delete(take);
    }
    return b;
  };
  // A place for all of them, and one that is not dulled for what is over the top of it.
  const all = ctx.createGain();
  all.gain.value = 0;
  const air = ctx.createBiquadFilter();
  air.type = 'lowpass';
  air.frequency.value = 1500;
  air.Q.value = 0.4;
  const pan = ctx.createStereoPanner();
  air.connect(all).connect(pan).connect(out);
  // What is over the top of it may be half way through a song when everybody is to be quiet, so it has a gain that follows at once.
  const top = ctx.createGain();
  top.connect(out);
  /** Where that is: whoever shows a scene after the race has no circuit to name. */
  let home = '';
  let round: Record<(typeof ROUND)[number], GainNode> | null = null;
  let [starts, clock, next, last, roared, blown, hoots] = [-1, 0, 0, 0, -9, 0, 0];
  const live: { gain: GainNode; source: AudioBufferSourceNode; until: number }[] = [];
  const to = (p: AudioParam, v: number, time = ROUSED): void => {
    p.setTargetAtTime(v, ctx.currentTime, time);
  };
  const begin = (): void => {
    if (!ROUND.every(bufferOf)) return;
    const make = (take: (typeof ROUND)[number]): GainNode => {
      const s = ctx.createBufferSource();
      s.buffer = bufferOf(take)!;
      s.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0;
      s.connect(g).connect(air);
      s.start(0, luck() * TAKES[take].last);
      return g;
    };
    round = { murmur: make('murmur'), shouts: make('shouts'), claps: make('claps') };
  };
  /** One of them once: how loud, how high, and for how long if it is not to be heard out, with a breath taken before it. */
  const once = (take: Take, much: number, rate: number, where: AudioNode, o: { rises?: number; lasts?: number; side?: number; late?: number } = {}): void => {
    const now = ctx.currentTime;
    while (live.length && live[0].until < now) live.shift();
    const buffer = bufferOf(take);
    if (!buffer || live.length >= AT_ONCE || much <= 0.001) return;
    const { rises = 0.004, lasts, side, late = 0 } = o;
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    const g = ctx.createGain();
    const at = now + late;
    const long = lasts ?? TAKES[take].last / rate;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(much, at + rises);
    if (lasts) {
      g.gain.setValueAtTime(much, at + rises + 0.3 * lasts);
      g.gain.exponentialRampToValueAtTime(Math.max(1e-4, much * 0.004), at + lasts);
      s.loop = true;
    }
    s.connect(g);
    if (side !== undefined) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(side, -0.7, 0.7);
      g.connect(p).connect(where);
    } else g.connect(where);
    s.start(at, lasts ? luck() * TAKES[take].last * 0.8 : 0);
    s.stop(at + long + 0.02);
    live.push({ gain: g, source: s, until: at + long });
    live.sort((a, b) => a.until - b.until);
  };
  /** A whole stand getting up: some of the shouting, as many seconds of it as they have breath, and hands in it before it is over. */
  const roar = (much: number): void => {
    const long = 2.8 + 2.4 * luck() + 1.2 * much;
    once('shouts', much, 0.94 + 0.2 * luck(), air, { rises: 0.25 + 0.12 * luck(), lasts: long });
    if (much > 0.3) once('claps', much * 0.5, 0.95 + 0.1 * luck(), air, { rises: 0.9, lasts: long + 1, late: 0.3 });
    roared = clock;
  };

  return {
    update(u, level, left = 1, busy = false, country = '') {
      if (!round) begin();
      if (country) home = country;
      to(top.gain, busy ? 0.3 * left : left, 0.15);
      const now = ctx.currentTime;
      clock += clamp(now - last, 0, 0.1);
      last = now;
      // Two slow swells that are never at the same place together again: nobody shouts as loud all afternoon.
      const swell = 1 + 0.16 * Math.sin(clock * 0.53 + 1) + 0.12 * Math.sin(clock * 0.197);
      const time = left < 1 ? 0.05 : ROUSED;
      to(all.gain, level * LOUD * crowdAt(u.level) * left * swell, time);
      to(air.frequency, openAt(u.near));
      to(pan.pan, clamp(u.side, -1, 1) * 0.7 * clamp(0.35 + u.near, 0, 1), 0.12);
      const parts = partsOf(u.level, u.feast);
      if (round) for (const k of ROUND) to(round[k].gain, parts[k], 0.5);

      // What they start at. As loud as the stands are there, and heard as late as it is far.
      if (starts < 0 || u.starts < starts) starts = u.starts;
      if (u.starts !== starts) {
        starts = u.starts;
        const m = 0.55 + 0.9 * u.much;
        const late = 0.05 + 0.35 * (1 - clamp(u.near, 0, 1));
        if (u.what === 'gasp') once('ooh', 2.2 * m, 0.93 + 0.16 * luck(), air, { late });
        else if (u.what === 'groan') once('ooh', 1.7 * m, 0.72 + 0.1 * luck(), air, { late });
        else if (u.what === 'laugh') once('laugh', 1.4 * m, 0.95 + 0.12 * luck(), air, { late });
        else if (u.what === 'applause') once('claps', 2 * m, 0.96 + 0.1 * luck(), air, { rises: 0.6, lasts: 3 + 2.5 * luck(), late });
        else {
          if (clock - roared > 1.2) roar(1.5 * m);
          // And every boat in the harbour that has a horn, for a quarter of a minute.
          if (u.boats && u.much > 0.75) [blown, hoots] = [clock + 15, clock + 0.4];
        }
      }
      // The boats: some at once and then one here and one there, each with its own note.
      if (u.boats && !busy && clock > hoots) {
        if (hoots) once('boat', level * 0.55 * u.boats * (0.4 + 0.6 * luck()), pickOf([0.75, 0.84, 1, 1.12, 1.26], luck()), top, { side: u.boatSide * 0.7 + (luck() - 0.5) * 0.8 });
        hoots = clock + (clock < blown ? 0.3 + 1.5 * luck() : 20 + 45 * luck());
      }

      // Somebody with a horn; not when there is something else to listen to.
      if (clock > next) {
        const feast = u.feast > 0.4;
        if (next && u.near > 0.2 && !busy && left === 1) {
          const have = HAVE[home] ?? PLAIN;
          let [which, f] = [0, luck()];
          while (which < 3 && f > have[which]) f -= have[which++];
          const side = clamp(u.side + (luck() - 0.5) * 0.9, -1, 1) * 0.7;
          const L = level * u.near * (feast ? 0.34 : 0.23) * (0.6 + 0.4 * luck());
          if (which === 0) for (let k = 0, n = 1 + Math.floor(luck() * 3); k < n; k++) once('horn', L, 0.94 + 0.14 * luck(), top, { side, late: k * (0.25 + 0.5 * luck()) });
          else if (which === 1) once('whistle', L * 0.6, 0.86 + 0.34 * luck(), top, { side });
          else if (which === 2) once('drums', L * 1.5, 0.94 + 0.12 * luck(), top, { side });
          else once('song', L * 1.5, pickOf([0.89, 0.94, 1, 1.06], luck()), top, { side, rises: 1.2 });
        }
        next = clock + (feast ? 3 + 6 * luck() : 8 + 32 * luck() ** 1.5);
      }
    },
    cheer(much, level, wait = 0) {
      if (clock - roared < 1.2 && roared > 0) return;
      // The stands may be far off, or there may be none: whoever says so has seen them.
      const long = 2.6 + 0.9 * much;
      once('shouts', level * much * 0.55, 0.95 + 0.14 * luck(), out, { rises: 0.3, lasts: long, late: wait });
      once('claps', level * much * 0.25, 0.96 + 0.1 * luck(), out, { rises: 0.22, lasts: long + 0.6, late: wait });
      roared = clock;
    },
    stop() {
      to(all.gain, 0, 0.1);
      const now = ctx.currentTime;
      for (const v of live.splice(0)) {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0, now, 0.05);
        v.source.stop(now + 0.3);
      }
      starts = -1;
      blown = 0;
    }
  };
}
