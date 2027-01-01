/**
 * The places as they stand still, in three layers that the camera moves past at
 * three speeds: what is far away, the place itself, and what is nearer than he
 * is. Each is baked once for a weather.
 */
import { hash01 } from '../engine';
import { beach, beachNear } from './beach';
import { oval, poly, slab, type Ctx } from './brush';
import { harbour, harbourNear } from './harbour';
import { pubRoom, pubNear } from './inside';
import { PIXEL } from './pixels';
import { H, INDOORS, W, WIDTH, type Place } from './places';
import { shopNear, shopRoom } from './shop';
import { square, squareNear } from './square';
import type { Weather } from './story';
import { fill, mix, rough, shades, streak } from './tones';
import { butcherNear, butcherRoom, deck, deckNear, hill, hillNear, lastBeach, lastBeachNear, manor, manorNear, still, stillNear, wreckNear, wreckRoom } from './later';

export type Stage = Place;
export type Outdoors = Exclude<Place, 'pub' | 'shop' | 'still' | 'house' | 'butcher' | 'night' | 'wreck'>;
export const outdoors = (stage: Stage): stage is Outdoors => !INDOORS.includes(stage);

/** How fast each layer goes by, for one of the place itself. */
export const FAR = 0.35;
export const NEAR = 1.3;
export const stageWidth = (stage: Stage): number => WIDTH[stage];
export const farWidth = (stage: Stage): number => W + (stageWidth(stage) - W) * FAR;
export const nearWidth = (stage: Stage): number => W + (stageWidth(stage) - W) * NEAR;

interface Light {
  sky: string[];
  far: [string, string];
  /** Laid over everything that stands in it. */
  tint: string;
}

export const LIGHT: Record<Weather, Light> = {
  sun: { sky: ['#2f86cf', '#6fbce6', '#d3eff0', '#ffeec2'], far: ['#8fb4c4', '#6f9ab0'], tint: 'rgba(255,214,130,0.07)' },
  rain: { sky: ['#39475a', '#566779', '#8496a0', '#a9b5b6'], far: ['#72838d', '#5d6f7b'], tint: 'rgba(38,54,88,0.36)' },
  wind: { sky: ['#4d79a6', '#84a9c4', '#d3dcd2', '#f3e2bd'], far: ['#87a3b1', '#6c8c9d'], tint: 'rgba(70,90,120,0.13)' },
  fog: { sky: ['#b3c0c4', '#c3cfd0', '#d3dcda', '#dfe5e2'], far: ['#b7c5c8', '#adbcc0'], tint: 'rgba(196,208,208,0.42)' }
};

export const HORIZON = 168;

/** Where the sun is, as a share of the way along. */
export const SUN_AT = 0.42;
const SUN_Y = 22;
const LINE = HORIZON / PIXEL;

/** The colours of a heap of cloud, from where the sun is on it to where it never was. */
const HEAP: Record<Weather, readonly string[]> = {
  sun: ['#fffdf0', '#f3f6f2', '#d9e8ee', '#b7d1e4', '#9dbbd8'],
  rain: ['#93a0a6', '#75848e', '#5d6c7a', '#4a5668', '#3b4458'],
  wind: ['#fffaea', '#ece9e0', '#c9d1d6', '#a3b3c2', '#8799b0'],
  fog: ['#dfe5e2', '#d6dedc', '#ccd6d6', '#c3cfd0', '#bac7ca']
};

type Lobe = readonly [x: number, y: number, r: number];

/** A heap of round heads, each in front of the last, with the light on their shoulders and a flat dark floor. */
function heap(ctx: Ctx, lobes: readonly Lobe[], floor: number, c: readonly string[], salt: number): void {
  const left = Math.floor(Math.min(...lobes.map(l => l[0] - l[2])));
  const right = Math.ceil(Math.max(...lobes.map(l => l[0] + l[2])));
  const top = Math.floor(Math.min(...lobes.map(l => l[1] - l[2])));
  fill(ctx, left, Math.max(0, top), right - left, floor + 1 - Math.max(0, top), (x, y) => {
    for (let i = lobes.length - 1; i >= 0; i--) {
      const [cx, cy, r] = lobes[i];
      const [u, v] = [(x + 0.5 - cx) / r, (y + 0.5 - cy) / (r * 0.86)];
      if (u * u + v * v > 1) continue;
      const down = (y - top) / (floor - top);
      const across = (x - left) / (right - left);
      if (y > floor - 1 - 2.4 * rough(x, 9, salt)) return hash01(Math.floor(x / 11), salt) > 0.3 ? c[4] : null;
      // Mostly where it is on the whole heap, and a little where it is on this one head.
      const lit = 1.36 - down * 1.12 - across * 0.42 - Math.hypot(u + 0.42, v + 0.6) * 0.42;
      return c[lit > 0.36 ? 0 : lit > 0.02 ? 1 : lit > -0.26 ? 2 : lit > -0.5 ? 3 : 4];
    }
    return null;
  });
}

/** Fair-weather clouds, head by head, those behind first, and the floor they stand on. */
const CLOUDS: Record<'tall' | 'broad' | 'small', { floor: number; lobes: readonly Lobe[] }> = {
  tall: {
    floor: 43,
    lobes: [
      [52, 8, 7], [61, 7, 8], [44, 14, 6], [70, 13, 7], [55, 17, 11], [80, 19, 6], [72, 24, 10], [36, 23, 7], [46, 28, 11], [88, 29, 6], [62, 32, 13], [24, 32, 6], [30, 36, 8], [82, 36, 10],
      [98, 38, 5], [14, 39, 5], [45, 41, 9], [69, 42, 9], [24, 42, 7], [91, 42, 7], [108, 42, 4], [8, 42, 5], [56, 44, 6], [36, 44, 5], [80, 44, 5]
    ]
  },
  broad: {
    floor: 27,
    lobes: [
      [26, 7, 6], [34, 8, 7], [18, 13, 5], [43, 14, 6], [60, 13, 5], [66, 15, 6], [30, 17, 10], [54, 20, 9], [11, 21, 5], [75, 21, 5], [42, 24, 9], [20, 25, 7], [64, 26, 8], [4, 26, 4], [82, 26, 4],
      [32, 28, 5], [52, 28, 5], [73, 28, 5], [12, 28, 4]
    ]
  },
  small: { floor: 11, lobes: [[17, 5, 4], [24, 4, 5], [11, 8, 4], [32, 7, 4], [21, 9, 6], [4, 11, 3], [40, 10, 3], [30, 11, 5], [13, 11, 4]] }
};

/** One of them at a size, with its left end at `x`, looking the other way if the size is less than nothing. */
function cloud(ctx: Ctx, kind: keyof typeof CLOUDS, x: number, floor: number, size: number, c: readonly string[]): void {
  const { lobes, floor: foot } = CLOUDS[kind];
  const wide = Math.max(...lobes.map(l => l[0]));
  const s = Math.abs(size);
  heap(ctx, lobes.map(([u, v, r]) => [x + (size < 0 ? wide - u : u) * s, floor + (v - foot) * s, r * s]), floor, c, Math.round(x));
}

/** Cloud with the wind in it: a round head to windward, and everything behind it coming to bits. */
function torn(ctx: Ctx, x: number, y: number, w: number, h: number, c: readonly string[], salt: number): void {
  fill(ctx, x, y, w, h, (i, j) => {
    const [u, v] = [(i - x) / w, (j - y) / h];
    const head = 0.1 * (2 * v - 0.9) ** 2;
    const back = Math.sin(u * Math.PI * 0.94) ** 0.7;
    const top = 0.62 - back * 0.6 * (0.75 + rough(i, 9, salt) * 0.5);
    const tail = 1 - 0.5 * hash01(j, salt + 3) * (0.4 + Math.abs(v - 0.5));
    if (u < head || u > tail || v < top || v > 0.78 + 0.22 * hash01(Math.floor(i / 11) + j * 7, salt)) return null;
    // Gaps along the grain, wider towards the tail.
    if (u > 0.55 && hash01(Math.floor(i / 8) + j * 31, salt + 5) < (u - 0.55) * 1.1) return null;
    const down = (v - top) / (1 - top) + streak(i, j, salt, 12) * 0.1;
    return c[down < 0.16 ? 0 : down < 0.42 ? 1 : down < 0.66 ? 2 : down < 0.86 ? 3 : 4];
  });
}

/** A ceiling of storm: sheets of it, each nearer one over the next, flat below and torn there, with what light there is coming in between two of them. */
function ceiling(ctx: Ctx, wide: number, low: number, sag: number, r: number, c: readonly string[], salt: number, from = 0): void {
  const sheets = Math.ceil((low + sag - from) / r) + 1;
  // How far down the lowest of them comes at each place, and then the one in front of that, and so on up.
  const under = Array.from({ length: sheets }, (_, n) => {
    const seed = salt + n * 13;
    const foot = new Int16Array(wide + 1);
    // Level for a stretch, and then a step of two to six.
    for (let x = 0, i = 0, y = 0; x <= wide; i++) {
      const long = 9 + Math.floor(hash01(i, seed) * 30);
      const step = (2 + Math.floor(hash01(i, seed + 1) * 3) * 2) * (hash01(i, seed + 2) > 0.5 + y / 18 ? 1 : -1);
      y = Math.max(-8, Math.min(8, y + step));
      const base = low - n * r + (rough(x, 90, salt) - 0.4) * sag + y;
      for (let q = 0; q < long && x <= wide; q++, x++) foot[x] = base + (hash01(x >> 1, seed + 3) > 0.72 ? 1 : 0);
    }
    // And here and there a rag of it, blown over to one side and frayed at the end.
    for (let i = 0; i < wide / 88; i++) {
      const at = Math.floor((i + hash01(i, seed + 4) * 0.8) * 88);
      const [w, deep] = [16 + hash01(i, seed + 5) * 24, 4 + hash01(i, seed + 6) * 5];
      for (let q = 0; q < w; q++) if (at + q <= wide) foot[at + q] += Math.round((q / w < 0.8 ? q / w / 0.8 : (1 - q / w) / 0.2) * deep * (0.5 + hash01((at + q) >> 1, seed + 7) * 0.6));
    }
    return foot;
  });
  fill(ctx, 0, from, wide, Math.ceil(low + sag + r + 16) - from, (x, y) => {
    let n = sheets - 1;
    while (n >= 0 && y >= under[n][x]) n--;
    if (n < 0) return null;
    const top = n + 1 < sheets ? Math.max(from, under[n + 1][x]) : from;
    const [over, left] = [y - top, under[n][x] - y];
    // Here it is thin enough to shine, and there it is not.
    const thin = rough(x, 46, salt + n * 7);
    if (over < 1 + thin * 3 && thin > 0.55 && n + 1 < sheets) return c[1];
    if (over < 2 + thin * 5 + streak(x, y, salt + n, 14) * 1.5 && n + 1 < sheets) return c[2];
    return c[left < 2 + (1 - thin) * 6 + streak(x, y, salt + n + 5, 18) * 1.6 ? 4 : 3];
  });
}

function sky(ctx: Ctx, wide: number, weather: Weather): void {
  const tone = shades(weather === 'fog' ? 8 : 15, ...LIGHT[weather].sky);
  const sun = Math.round(wide * SUN_AT);
  const bright = weather === 'sun' ? 1 : weather === 'wind' ? 0.5 : weather === 'fog' ? 0.45 : 0;
  fill(ctx, 0, 0, wide, LINE + 1, (x, y) => {
    const far = Math.hypot((x - sun) * 0.86, y - SUN_Y);
    const k = (y / LINE) ** 0.9 + bright * Math.max(0, 1 - far / 74) ** 1.8 * (1.05 - y / LINE);
    return tone(k + streak(x, y, 7) * 0.018);
  });
  if (weather === 'sun') {
    oval(ctx, '#fff3b8', sun * PIXEL, SUN_Y * PIXEL, 23);
    oval(ctx, '#fffbe2', sun * PIXEL - 1, SUN_Y * PIXEL - 1, 18);
  } else if (weather === 'fog') oval(ctx, '#eef1ec', sun * PIXEL, SUN_Y * PIXEL + 10, 17);
}

function clouds(ctx: Ctx, wide: number, weather: Weather): void {
  const c = HEAP[weather];
  if (weather === 'sun') {
    // A long way off, over the edge of the sea.
    const pale = c.map(q => mix(q, '#d3eff0', 0.45));
    for (const [kind, x, floor, size] of [['broad', 0, 75, 0.7], ['small', 0.17, 77, 0.8], ['tall', 0.6, 76, 0.55], ['small', 0.83, 78, -1], ['broad', 0.95, 75, -0.8]] as const) cloud(ctx, kind, x * wide, floor, size, pale);
    cloud(ctx, 'tall', wide * 0.03, 47, 1, c);
    cloud(ctx, 'small', wide * 0.26, 20, 1.1, c);
    cloud(ctx, 'broad', wide * 0.56, 37, 1.1, c);
    cloud(ctx, 'tall', wide * 0.83, 44, -0.92, c);
  } else if (weather === 'rain') {
    // Rain that is still somebody else's.
    for (const [x, w] of [[0.2, 46], [0.55, 30], [0.8, 62]]) {
      const at = x * wide * 2;
      for (const [k, much] of [[1, 0.2], [0.66, 0.2], [0.3, 0.16]]) poly(ctx, `rgba(66,80,98,${much})`, at + (1 - k) * w, 80, at + w * 2 - (1 - k) * w * 0.4, 80, at + w * 2 - 26 - (1 - k) * w, HORIZON, at - 26 + (1 - k) * w * 1.4, HORIZON);
    }
    ceiling(ctx, wide, 47, 20, 11, c.map(q => mix(q, '#8496a0', 0.42)), 21);
    ceiling(ctx, wide, 24, 26, 14, c, 45);
  } else if (weather === 'wind') {
    for (const [x, y, w, h] of [[0.02, 62, 96, 7], [0.36, 66, 120, 6], [0.72, 60, 90, 8]]) torn(ctx, Math.round(x * wide), y, w, h, c.map(q => mix(q, '#d3dcd2', 0.4)), x * 50 + 5);
    for (const [x, y, w, h] of [[-0.06, 7, 150, 19], [0.2, 34, 110, 13], [0.33, 3, 84, 11], [0.5, 18, 170, 24], [0.86, 40, 120, 15], [0.88, 4, 90, 14]]) torn(ctx, Math.round(x * wide), y, w, h, c, Math.round(x * 100) + 40);
  } else {
    // Banks of it, lying about.
    for (const [x, y, w, h] of [[-0.05, 40, 190, 7], [0.3, 58, 240, 6], [0.62, 30, 170, 8], [0.7, 66, 190, 7]]) torn(ctx, Math.round(x * wide), y, w, h, c, Math.round(x * 100) + 60);
  }
}

/** An island, a mountain at a time: a side in the light, a side out of it, and spurs coming down between. */
function island(ctx: Ctx, peaks: readonly (readonly [x: number, h: number, left: number, right: number])[], c: readonly [string, string, string, string], salt: number): void {
  const from = Math.floor(Math.min(...peaks.map(p => p[0] - p[1] / p[2])));
  const to = Math.ceil(Math.max(...peaks.map(p => p[0] + p[1] / p[3])));
  const high = Math.ceil(Math.max(...peaks.map(p => p[1])));
  fill(ctx, from, LINE - high, to - from, high + 1, (x, y) => {
    const up = LINE + 1 - y;
    let best = -1;
    let which = 0;
    peaks.forEach(([px, h, left, right], i) => {
      const s = h - (x < px ? (px - x) * left : (x - px) * right) - rough(x, 5, salt + i) * 2.4;
      if (s > best) [best, which] = [s, i];
    });
    if (up > best) return null;
    const [px, h] = peaks[which];
    const down = h - up;
    if (up <= 1) return c[3];
    const ridge = px + (rough(down, 4, salt + which * 3) - 0.3) * (2 + down * 0.6);
    // One spur down each side, and the hollow behind it.
    const near = px - 3 - h * 0.28 - down * 0.5 + (rough(down, 3, salt + which) - 0.5) * 3;
    const away = px + 2 + h * 0.3 + down * 0.7 + (rough(down, 3, salt + which + 5) - 0.5) * 3;
    if (x < ridge) return c[down > h * 0.3 && x > near && x < near + down * 0.42 ? 1 : 0];
    return c[down > h * 0.34 && x < away && x > away - down * 0.36 ? 1 : 2];
  });
}

/** Its colours, near the foot of the sky and near the water. */
const WATER: Record<Weather, readonly string[]> = {
  sun: ['#9ad9dc', '#4fb0c9', '#2b8dba', '#2a86b0', '#3c9fb4', '#63bfbf', '#8dd4c6'],
  rain: ['#879a9f', '#5d7680', '#48626f', '#425b69', '#4b6671', '#5d7a80', '#6c878a'],
  wind: ['#a9c9cc', '#5f97ae', '#3d7898', '#3a7391', '#46849a', '#62a0a8', '#7fb6b4'],
  fog: ['#c3cfcf', '#b4c4c6', '#a6b9bd', '#a0b4b8', '#a5b8ba', '#afc1c1', '#b9c9c7']
};

function sea(ctx: Ctx, wide: number, weather: Weather): void {
  const tone = shades(11, ...WATER[weather]);
  fill(ctx, 0, LINE, wide, 52, (x, y) => {
    const down = y - LINE;
    return tone((down / 34) ** 0.72 + streak(x, y, 9, 10 + down * 1.6) * (0.05 + (down < 3 ? 0 : 0.03)));
  });
  // The swell: a lit back, and the hollow in front of it.
  const [crest, hollow] = weather === 'sun' ? ['#a5e2dc', '#247aa6'] : weather === 'wind' ? ['#dfeceb', '#336a88'] : weather === 'rain' ? ['#8fa5ab', '#3a5261'] : ['#ccd7d6', '#98adb2'];
  for (let y = 2, r = 0; y < 50; y += 1.6 + y * 0.13, r++) {
    const long = 5 + y * 0.95;
    for (let i = 0; i < wide / (long * 2.4) + 1; i++) {
      if (hash01(i + r * 57, 13) < 0.3) continue;
      const x = Math.round((i + hash01(i + r * 57, 15) * 0.8 + (r % 2) / 2) * long * 2.4);
      const w = Math.round(long * (0.5 + hash01(i + r * 57, 17) * 0.8));
      const at = LINE + Math.round(y);
      slab(ctx, crest, x * 2, at * 2, w * 2, 2);
      slab(ctx, hollow, (x + Math.round(w * 0.2)) * 2, at * 2 + 2, Math.round(w * 1.1) * 2, 2);
      if (y > 8) slab(ctx, hollow, (x + Math.round(w * 0.45)) * 2, at * 2 + 4, Math.round(w * 0.5) * 2, 2);
      if (weather === 'wind' && y > 5 && i % 2) slab(ctx, '#ffffff', (x + 1) * 2, at * 2 - 2, Math.round(w * 0.45) * 2, 2);
    }
  }
  if (weather === 'rain') return;
  // The road the sun lays on the water, narrow far off.
  const sun = Math.round(wide * SUN_AT);
  const gold = weather === 'sun' ? ['#fffbe2', '#e3f6e6'] : weather === 'wind' ? ['#f2f4e6', '#c2dadb'] : ['#d6dfdc', '#cbd7d5'];
  for (let y = 0; y < 44; y++) {
    const half = 7 + y * 0.62;
    for (let i = 0; i < 3 + y / 14; i++) {
      const k = hash01(i + y * 11, 19) + hash01(i + y * 11, 21) - 1;
      const w = 2 + Math.round(hash01(i + y * 11, 23) * (3 + y * 0.16));
      if (y > 3 && hash01(i + y * 11, 25) < 0.3) continue;
      slab(ctx, gold[Math.abs(k) < 0.34 ? 0 : 1], Math.round(sun + k * half - w / 2) * 2, (LINE + y) * 2, w * 2, 2);
    }
  }
}

/** Sky, weather, and the islands nobody here has a good word for. */
function distance(ctx: Ctx, stage: Stage, weather: Weather): void {
  // Nothing of it is seen from indoors.
  if (!outdoors(stage)) return;
  const wide = Math.ceil(farWidth(stage) / PIXEL);
  sky(ctx, wide, weather);
  clouds(ctx, wide, weather);
  const [pale, deep] = LIGHT[weather].far;
  const air = LIGHT[weather].sky[2];
  const hills = (c: string, k: number): [string, string, string, string] => [mix(mix(c, '#fff0cc', 0.3), air, k), mix(c, air, k), mix(mix(c, '#4a4a86', 0.24), air, k), mix(c, '#ffffff', 0.45)];
  island(ctx, [[wide * 0.1, 19, 0.7, 0.5], [wide * 0.19, 25, 0.55, 0.62], [wide * 0.27, 15, 0.4, 0.42]], hills(pale, 0.35), 3);
  island(ctx, [[wide * 0.27, 9, 0.25, 0.3], [wide * 0.36, 13, 0.34, 0.22]], hills(deep, 0), 8);
  island(ctx, [[wide * 0.7, 13, 0.4, 0.3], [wide * 0.79, 19, 0.5, 0.45], [wide * 0.88, 11, 0.3, 0.24]], hills(pale, 0.15), 15);
  sea(ctx, wide, weather);
}

/** How many pixels of it there are above the top of the picture, for a frame that is as much taller than it as a phone allows. */
export const LOFT = 132;
/** Over a picture of outdoors in a frame taller than the picture: the same sky going on up, from the row it leaves off at. */
export function paintLoft(ctx: Ctx, stage: Stage, weather: Weather): void {
  const wide = Math.ceil(farWidth(stage) / PIXEL);
  const { sky: stops } = LIGHT[weather];
  const c = HEAP[weather];
  ctx.save();
  ctx.translate(0, LOFT * PIXEL);
  if (weather === 'rain') {
    // The same bags of it, and then the ones that are straight overhead, which are nearer and darker.
    for (const [low, sag, r, dark, salt] of [[24, 26, 14, 0, 45], [-12, 24, 17, 0.12, 77], [-50, 24, 20, 0.24, 63], [-92, 22, 24, 0.36, 91]] as const) ceiling(ctx, wide, low, sag, r, c.map(q => mix(q, '#262b40', dark)), salt, -LOFT);
  } else {
    const tone = shades(weather === 'fog' ? 8 : 15, ...stops);
    const up = shades(weather === 'fog' ? 5 : 11, stops[0], weather === 'sun' ? '#1f5fae' : weather === 'wind' ? '#34588a' : '#9dadb4');
    const sun = Math.round(wide * SUN_AT);
    const bright = weather === 'sun' ? 1 : weather === 'wind' ? 0.5 : 0.45;
    fill(ctx, 0, -LOFT, wide, LOFT, (x, y) => {
      const k = y / LINE + bright * Math.max(0, 1 - Math.hypot((x - sun) * 0.86, y - SUN_Y) / 74) ** 1.8 * 1.05 + streak(x, y, 7) * 0.018;
      return k >= 0 ? tone(k) : up((-k * LINE) / LOFT);
    });
    if (weather === 'sun') {
      for (const [kind, x, floor, size] of [['small', 0.1, -18, 1.1], ['broad', 0.3, -52, -1], ['tall', 0.62, -22, -0.8], ['small', 0.88, -34, -1.2], ['broad', 0.02, -96, 0.9], ['small', 0.52, -92, 1], ['broad', 0.8, -84, -0.8]] as const) {
        const { lobes, floor: foot } = CLOUDS[kind];
        const s = Math.abs(size);
        const across = Math.max(...lobes.map(l => l[0]));
        ctx.save();
        ctx.translate(0, -LOFT * PIXEL);
        heap(ctx, lobes.map(([u, v, r]) => [x * wide + (size < 0 ? across - u : u) * s, LOFT + floor + (v - foot) * s, r * s]), LOFT + floor, c, Math.round(x * 90) + 3);
        ctx.restore();
      }
    } else {
      const banks = weather === 'wind' ? ([[0.06, -26, 140, 17], [0.55, -22, 120, 12], [0.3, -58, 170, 20], [0.76, -70, 150, 16], [-0.04, -88, 130, 15], [0.5, -112, 160, 18]] as const) : ([[0.1, -20, 200, 7], [0.55, -38, 220, 6], [-0.05, -62, 210, 8], [0.5, -92, 240, 7]] as const);
      for (const [x, y, w, h] of banks) torn(ctx, Math.round(x * wide), y, w, h, c, Math.round(x * 100) + 90 - y);
    }
  }
  ctx.restore();
}

export function paintFar(ctx: Ctx, stage: Stage, weather: Weather): void {
  distance(ctx, stage, weather);
}

/** The weather over what has just been painted on a layer of its own, and nothing else. */
export function weathered(ctx: Ctx, weather: Weather, wide: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = LIGHT[weather].tint;
  ctx.fillRect(0, 0, wide, H);
  ctx.restore();
}

export function paintPlace(ctx: Ctx, stage: Stage, weather: Weather): void {
  if (stage === 'house') return manor(ctx);
  if (stage === 'pub') return pubRoom(ctx);
  if (stage === 'shop') return shopRoom(ctx);
  if (stage === 'still') return still(ctx, weather);
  if (stage === 'butcher') return butcherRoom(ctx);
  if (stage === 'wreck') return wreckRoom(ctx);
  if (stage === 'night') return lastBeach(ctx);
  ({ beach, harbour, square, hill, deck })[stage](ctx);
  weathered(ctx, weather, stageWidth(stage));
  if (weather === 'rain' && (stage === 'harbour' || stage === 'square')) {
    // Wet stone gives the sky back: puddles with a crooked edge, a dark far side, and the light in streaks.
    for (let i = 0; i < stageWidth(stage) / 74; i++) {
      const x = Math.round(18 + i * 37 + hash01(i, 43) * 20);
      const y = Math.round(153 + hash01(i, 45) * 23);
      const [w, h] = [9 + hash01(i, 47) * 13, 1.8 + hash01(i, 49) * 1.4];
      const lies = (u: number, v: number) => Math.hypot((u - x) / w, (v + 0.5 - y) / h) + (rough(u, 5, 51 + i) - 0.5) * 0.5 < 1;
      fill(ctx, Math.floor(x - w * 1.3), y - 4, Math.ceil(w * 2.6), 8, (u, v) => {
        if (!lies(u, v)) return lies(u, v - 1) ? '#b4bdc0' : null;
        if (!lies(u, v - 1)) return '#3f4d5e';
        return streak(u, v, 53 + i, 7) > 0.15 ? '#a3b3bb' : '#6b808d';
      });
    }
  }
}

export function paintNear(ctx: Ctx, stage: Stage, weather: Weather): void {
  if (stage === 'pub') return pubNear(ctx);
  if (stage === 'shop') return shopNear(ctx);
  if (stage === 'still') return stillNear(ctx, nearWidth(stage));
  if (stage === 'house') return manorNear(ctx);
  if (stage === 'butcher') return butcherNear(ctx);
  if (stage === 'wreck') return wreckNear(ctx);
  if (stage === 'night') return lastBeachNear(ctx, nearWidth(stage));
  ({ beach: beachNear, harbour: harbourNear, square: squareNear, hill: hillNear, deck: deckNear })[stage](ctx, nearWidth(stage));
  weathered(ctx, weather, nearWidth(stage));
}

