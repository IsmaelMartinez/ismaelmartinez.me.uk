/** The evening he goes home in: the sky, the sea under it and what the light does to everybody, a step at a time. */
import { hash01 } from '../engine';
import { oval, PIXEL, slab, within, type Ctx } from './pixels';
import { H, W } from './places';
import { fill, mix, rough, shades, streak } from './tones';

/** From the afternoon the harbour was in, by way of a sunset, to the first stars. */
export const HOURS = 8;

interface Hour {
  sky: readonly string[];
  /** From the horizon to where the ship is. */
  sea: readonly string[];
  /** Laid over whatever stands on the ship, and over the island, which has more air in front of it. */
  tint: string;
  air: string;
  /** The edge that the sun puts on people. */
  rim: string | null;
  /** The clouds, from the side that is lit to the side that is not. */
  cloud: readonly [string, string, string];
  sun: readonly [x: number, y: number];
  gold: readonly [string, string];
}

const DAY: Hour = { sky: [], sea: [], tint: 'rgba(255,214,130,0.07)', air: 'rgba(190,226,236,0.12)', rim: null, cloud: ['', '', ''], sun: [269, 44], gold: ['#fffbe2', '#e3f6e6'] };
export const LIGHTS: readonly Hour[] = [
  DAY,
  { sky: ['#3f86c2', '#7fbcd6', '#cfe0cc', '#f6e2a6', '#ffd287'], sea: ['#f4dca0', '#8cc6c2', '#4a9fb8', '#3587ac', '#2f7a9e'], tint: 'rgba(255,190,90,0.12)', air: 'rgba(240,206,150,0.2)', rim: '#fff0b8', cloud: ['#fff8dc', '#f6dcb4', '#c4bcc4'], sun: [330, 66], gold: ['#fff6cc', '#ffe39a'] },
  { sky: ['#3c6fb0', '#7fa4cc', '#d6c6b4', '#f8cc8c', '#ffb35e'], sea: ['#ffce86', '#a9b4a8', '#5a92a8', '#3a7698', '#32678c'], tint: 'rgba(255,164,74,0.17)', air: 'rgba(240,180,130,0.26)', rim: '#ffe69c', cloud: ['#fff0c4', '#f8c09a', '#a896b4'], sun: [392, 88], gold: ['#fff0b4', '#ffcf78'] },
  { sky: ['#37559a', '#7f88c0', '#d8a4a8', '#f8a878', '#ff9c48'], sea: ['#ffb868', '#c89a90', '#6d7c9e', '#405f8c', '#30507e'], tint: 'rgba(238,122,82,0.22)', air: 'rgba(214,134,130,0.32)', rim: '#ffd680', cloud: ['#ffe0a0', '#f49a80', '#8a74a4'], sun: [446, 110], gold: ['#ffe89a', '#ffb758'] },
  { sky: ['#2d3f84', '#6c64ac', '#c0749c', '#f4806c', '#ff9446', '#ffc05a'], sea: ['#ffac58', '#d87c78', '#84608e', '#453f78', '#302f66'], tint: 'rgba(150,62,92,0.32)', air: 'rgba(126,66,118,0.5)', rim: '#ffc264', cloud: ['#ffd488', '#f07c74', '#6d5490'], sun: [486, 130], gold: ['#ffe48c', '#ff9f4c'] },
  { sky: ['#242e6c', '#54459a', '#ac5690', '#ec6464', '#ff8440', '#ffb850'], sea: ['#ff9c50', '#c8646c', '#744e88', '#3a3670', '#26275c'], tint: 'rgba(92,40,96,0.44)', air: 'rgba(84,42,104,0.62)', rim: '#ffae54', cloud: ['#ffbf70', '#e06070', '#543f80'], sun: [500, 158], gold: ['#ffd878', '#ff8c48'] },
  { sky: ['#1b2358', '#3f3a86', '#8a4488', '#d85870', '#f8805a', '#ffb060'], sea: ['#f08a5c', '#a0587c', '#54407e', '#2c2c64', '#1c2050'], tint: 'rgba(58,32,92,0.52)', air: 'rgba(56,34,96,0.72)', rim: '#f08a6a', cloud: ['#f8987a', '#a84a78', '#3c3270'], sun: [500, 196], gold: ['#ffb070', '#e87468'] },
  { sky: ['#12183e', '#262a66', '#54367c', '#9a4a80', '#dc6c6c', '#f8a070'], sea: ['#cc7470', '#704a80', '#3a3672', '#1e2454', '#141a42'], tint: 'rgba(34,26,80,0.6)', air: 'rgba(36,28,82,0.8)', rim: '#c46a88', cloud: ['#d8707c', '#6c3c78', '#282858'], sun: [500, 212], gold: ['#f49a7c', '#a85a80'] }
];

export const LINE = 168;
/** How far down the sea can be seen over the side. */
export const SIDE = 276;
const PW = W / PIXEL;
const TOP = LINE / PIXEL;

/** One long cloud with its keel in the light, since the sun is under it by now. */
function bar(ctx: Ctx, x: number, y: number, w: number, h: number, [lit, mid, dark]: Hour['cloud'], salt: number): void {
  fill(ctx, x, y, w, h, (i, j) => {
    const [u, v] = [(i - x) / w, (j + 0.5 - y) / h];
    const thick = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) ** 0.6 * (0.6 + rough(i, 7, salt) * 0.5);
    const [from, to] = [0.62 - thick * 0.62, 0.62 + thick * 0.34];
    if (v < from || v > to) return null;
    const k = (v - from) / (to - from) + streak(i, j, salt, 14) * 0.12;
    return k > 0.78 ? lit : k > 0.4 ? mid : dark;
  });
}
const BARS = [
  [-20, 8, 132, 9], [84, 20, 104, 7], [196, 6, 150, 10], [8, 34, 90, 6], [132, 38, 74, 5], [226, 30, 110, 7], [-14, 52, 84, 5], [104, 54, 96, 4], [212, 50, 60, 4], [268, 58, 66, 5], [50, 66, 74, 3], [160, 68, 70, 3], [250, 72, 56, 2]
] as const;

const near = (hour: number): Hour => LIGHTS[hour];
const kept = new Map<number, HTMLCanvasElement>();
const BAKED = 3;

/** The sky and the sea of an hour, painted once. */
export function evening(hour: number): HTMLCanvasElement {
  const had = kept.get(hour);
  if (had) return had;
  for (const old of kept.keys()) if (kept.size >= BAKED) kept.delete(old);
  const canvas = document.createElement('canvas');
  canvas.width = PW;
  canvas.height = H / PIXEL;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
  const { sky, sea, cloud, sun: [sx, sy], gold } = near(hour);
  const [px, py] = [sx / PIXEL, Math.min(TOP + 6, sy / PIXEL)];
  const above = shades(18, ...sky);
  fill(ctx, 0, 0, PW, TOP, (x, y) => {
    const far = Math.hypot((x - px) * 0.7, (y - py) * 1.15);
    return above((y / TOP) ** 1.05 * 0.86 + Math.max(0, 1 - far / 96) ** 1.7 * 0.5 + streak(x, y, 7) * 0.02);
  });
  if (hour > 5) {
    for (let i = 0; i < (hour - 5) * 26; i++) {
      const [x, y] = [Math.floor(hash01(i, 201) * PW), Math.floor(hash01(i, 203) ** 1.6 * 46)];
      slab(ctx, i % 5 ? '#b9b4dc' : '#fff6dc', x * PIXEL, y * PIXEL, PIXEL, PIXEL);
    }
  }
  if (hour) BARS.forEach(([x, y, w, h], i) => {
    // The nearer the sun, the more of them is alight.
    const close = Math.max(0, 1 - Math.hypot(x + w / 2 - px, (y - py) * 2) / 190);
    bar(ctx, x, y, w, h, [mix(cloud[1], cloud[0], 0.25 + close * 0.75), mix(cloud[2], cloud[1], 0.3 + close * 0.7), cloud[2]], 61 + i);
  });
  const below = shades(16, ...sea);
  fill(ctx, 0, TOP, PW, (SIDE - LINE) / PIXEL, (x, y) => {
    const down = y - TOP;
    const road = Math.max(0, 1 - Math.abs(x - px) / (30 + down * 0.9)) * 0.3 * (1 - down / 70);
    return below((down / 52) ** 0.62 - road + streak(x, y, 9, 9 + down * 1.3) * 0.045);
  });
  // The swell, and the light on the backs of it.
  const [hollow, back] = [mix(sea[4], '#101038', 0.25), mix(sea[2], sea[0], 0.5)];
  for (let y = 2, r = 0; y < 52; y += 1.7 + y * 0.13, r++) {
    const long = 6 + y * 0.9;
    for (let i = 0; i < PW / (long * 2.4) + 1; i++) {
      const n = i + r * 57;
      if (hash01(n, 13) < 0.35) continue;
      const x = Math.round((i + hash01(n, 15) * 0.8 + (r % 2) / 2) * long * 2.4);
      const w = Math.round(long * (0.4 + hash01(n, 17) * 0.8));
      slab(ctx, back, x * 2, LINE + Math.round(y) * 2, w * 2, 2);
      slab(ctx, hollow, (x + Math.round(w * 0.2)) * 2, LINE + Math.round(y) * 2 + 2, Math.round(w * 1.1) * 2, 2);
    }
  }
  if (hour) for (let y = 0; y < 53; y++) {
    const half = 5 + y * 0.5;
    for (let i = 0; i < 3 + y / 12; i++) {
      const n = i + y * 11;
      const k = hash01(n, 19) + hash01(n, 21) - 1;
      const w = 2 + Math.round(hash01(n, 23) * (4 + y * 0.2));
      if (hash01(n, 25) < 0.2 + Math.max(0, hour - 5) * 0.18) continue;
      slab(ctx, gold[Math.abs(k) < 0.3 ? 0 : 1], Math.round(px + k * half - w / 2) * 2, LINE + y * 2, w * 2, 2);
    }
  }
  kept.set(hour, canvas);
  return canvas;
}

/** The sun itself, which is on its way down whoever is talking. */
export function lowSun(ctx: Ctx, x: number, y: number, heat: number): void {
  if (y > LINE + 26) return;
  const c = heat < 2.5 ? ['#fff0b0', '#fffbe0', '#ffffff'] : heat < 4.5 ? ['#ffd878', '#fff0a8', '#fff8d4'] : ['#ffa040', '#ffd860', '#fff0a0'];
  const r = 22 + heat * 0.8;
  within(ctx, 0, 0, W, LINE, () => {
    oval(ctx, 'rgba(255,224,140,0.16)', x, y, r * 2.1);
    oval(ctx, 'rgba(255,224,140,0.22)', x, y, r * 1.5);
    oval(ctx, c[0], x, y, r);
    oval(ctx, c[1], x, y - 1, r - 3);
    oval(ctx, c[2], x - 1, y - 3, r - 9);
  });
}

/** Light that will not lie still on the water. */
export function glints(ctx: Ctx, hour: number, x: number, t: number): void {
  const [light, warm] = near(hour).gold;
  for (let i = 0; i < 22; i++) {
    const step = Math.floor(t * 2.4 + i * 0.41) * 3;
    const y = LINE + 2 + hash01(i + step, 95) * (SIDE - LINE - 8);
    const w = 4 + Math.round(hash01(i + step, 99) * (y - LINE) * 0.14) * 2;
    slab(ctx, i % 3 ? warm : light, x + (hash01(i + step, 97) - 0.5) * (18 + (y - LINE) * 1.3) - w / 2, y, w, 2);
  }
}

/** Lays an hour over what has been painted on a canvas of its own. */
export function lit(c: Ctx, color: string): void {
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = color;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.restore();
}
