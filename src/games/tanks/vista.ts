/**
 * What Tank Duel's distances are built of: peaks, buttes, long evening clouds
 * and trees, each a handful of flat planes under one light. Nothing here is
 * textured. A painted horizon has to belong with the tanks in front of it, and
 * they are drawn with clean edges and three tones. backdrops.ts composes them.
 */
import { drawPuff, hash01, shadeColor, type PuffLobe } from '../engine';

type Ctx = CanvasRenderingContext2D;
type Point = readonly [number, number];

const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function fill(ctx: Ctx, tone: string | CanvasGradient, points: readonly Point[]): void {
  ctx.fillStyle = tone;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

/** Smooth one-dimensional value noise in 0..1. */
export function noise(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return hash01(i, seed) * (1 - s) + hash01(i + 1, seed) * s;
}

/** The lobes of a fair-weather cloud `w` wide standing on `y`: heaped in the middle, uneven underneath. */
export function heap(x: number, y: number, w: number, seed: number): PuffLobe[] {
  const lobes: PuffLobe[] = [];
  const n = 7;
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n;
    const swell = Math.sin(u * Math.PI);
    const r = w * (0.062 + swell * 0.05 + hash01(k, seed) * 0.022);
    lobes.push({ x: x + (u - 0.5) * w * 0.86, y: y - r * (0.86 + hash01(k, seed + 1) * 0.16), r });
  }
  const lean = (hash01(seed, 5) - 0.5) * 0.24;
  for (let k = 0; k < 4; k++) {
    const u = (k + 0.5) / 4 - 0.5;
    const r = w * (0.105 + hash01(k, seed + 2) * 0.05) * (1 - Math.abs(u) * 0.7);
    lobes.push({ x: x + (u * 0.58 + lean) * w, y: y - w * (0.13 + (0.5 - Math.abs(u)) * 0.17 * (0.7 + hash01(k, seed + 3) * 0.5)), r });
  }
  return lobes;
}

export interface Face {
  lit: string;
  shade: string;
  /** Planes turned halfway: darker ones on the lit side, lighter ones on the other. */
  litFold: string;
  shadeFold: string;
}

export interface Peak {
  x: number;
  top: number;
  /** How far the foot reaches each side. */
  left: number;
  right: number;
  seed: number;
}

const FOLDS = 7;

/** One mountain in facets: a crooked spine, a lit flank, a shaded one, and snow down to a ragged line. */
export function drawPeak(ctx: Ctx, peak: Peak, foot: number, snow: Face, rock: Face, snowline: number): void {
  const { x, top, left, right, seed } = peak;
  const tall = foot - top;
  const spine: Point[] = [];
  const west: Point[] = [];
  const east: Point[] = [];
  const lean = (hash01(seed, 1) - 0.5) * 0.5;
  for (let i = 0; i <= FOLDS; i++) {
    const t = i / FOLDS;
    const wob = (hash01(i, seed + 2) - 0.5) * 0.2 * Math.min(1, t * 1.8);
    const drop = top + tall * t;
    const out = t ** (0.92 + hash01(seed, 10) * 0.12);
    spine.push([x + right * (lean * t + (i % 2 ? 0.13 : -0.05) * (i ? 0.6 + t * 0.6 : 0)), drop]);
    west.push([x - left * (out + wob * (i < FOLDS ? 1 : 0)), drop + (i ? (hash01(i, seed + 3) - 0.5) * tall * 0.05 : 0)]);
    east.push([x + right * (out + wob * 0.9 * (i < FOLDS ? 1 : 0)), drop + (i ? (hash01(i, seed + 4) - 0.5) * tall * 0.05 : 0)]);
  }
  const flanks = (f: Face) => {
    fill(ctx, f.lit, [...west, ...[...spine].reverse()]);
    fill(ctx, f.shade, [...east, ...[...spine].reverse()]);
    for (let i = 1; i < FOLDS; i++) {
      const w = 0.42 + hash01(i, seed + 5) * 0.36;
      const e = 0.42 + hash01(i, seed + 6) * 0.36;
      // Spurs leave the spine and run down each flank, one plane turned from the sun and one to it.
      fill(ctx, f.litFold, [spine[i], mix(spine[i + 1], west[i + 1], w), mix(spine[i + 1], west[i + 1], w * 0.3)]);
      fill(ctx, f.shadeFold, [spine[i], mix(spine[i + 1], east[i + 1], e), mix(spine[i + 1], east[i + 1], e * 0.4)]);
      if (hash01(i, seed + 7) < 0.7) fill(ctx, f.litFold, [west[i], mix(west[i + 1], spine[i + 1], 0.34), mix(west[i + 1], spine[i + 1], 0.08)]);
      if (hash01(i, seed + 8) < 0.7) fill(ctx, f.shadeFold, [mix(east[i], spine[i], 0.05), mix(east[i + 1], spine[i + 1], 0.42), mix(east[i + 1], spine[i + 1], 0.2)]);
    }
  };
  flanks(rock);
  // Snow above the line, in tongues that hang down the gullies.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - left * 1.3, top - 10);
  const n = 13;
  for (let i = 0; i <= n; i++) {
    const px = x - left * 1.2 + ((left + right) * 1.2 * i) / n;
    const hang = tall * snowline;
    ctx.lineTo(px, top + hang * (i % 2 ? 1.02 + hash01(i, seed + 9) * 0.34 : 0.62 + hash01(i, seed + 9) * 0.16));
  }
  ctx.lineTo(x + right * 1.3, top - 10);
  ctx.closePath();
  ctx.clip();
  flanks(snow);
  ctx.restore();
}

export interface Butte {
  x: number;
  w: number;
  top: number;
  seed: number;
}

export interface Strata {
  /** Beds from the top down, repeating, by height above the foot so that neighbours agree. */
  beds: readonly string[];
  bed: number;
  shade: string;
  scree: string;
  screeShade: string;
  /** How high the fallen stone stands against the wall. */
  talus: number;
}

/** A rock tower: two planes, level beds, clefts down its face, standing in its own scree. */
export function drawButte(ctx: Ctx, b: Butte, foot: number, look: Strata, arch?: { x: number; half: number; top: number }): void {
  const { x, w, top, seed } = b;
  const tall = foot - top;
  const l = x - w / 2;
  const r = x + w / 2;
  const stepL = w * (0.05 + hash01(seed, 21) * 0.1);
  const stepR = w * (0.05 + hash01(seed, 22) * 0.12);
  const shoulder = top + tall * (0.12 + hash01(seed, 23) * 0.12);
  const notch = l + w * (0.35 + hash01(seed, 24) * 0.3);
  const outline: Point[] = [
    [l - 3, foot], [l - 1, shoulder + tall * 0.3], [l, shoulder + 1], [l + stepL * 0.8, shoulder], [l + stepL, top + 2],
    [notch - 3, top], [notch, top + tall * 0.03], [notch + w * 0.12, top + tall * 0.025], [notch + w * 0.14, top - 1], [r - stepR, top + 1],
    [r - stepR * 0.85, shoulder + tall * 0.07], [r, shoulder + tall * 0.09], [r + 1, shoulder + tall * 0.4], [r + 3, foot]
  ];
  const turn = l + w * (0.6 + hash01(seed, 25) * 0.12);
  ctx.save();
  ctx.beginPath();
  for (const [px, py] of outline) ctx.lineTo(px, py);
  ctx.closePath();
  if (arch) {
    // An opening clean through, wound the other way so that it stays open.
    ctx.moveTo(arch.x + arch.half, foot + 1);
    ctx.lineTo(arch.x + arch.half * 0.96, arch.top + arch.half * 0.9);
    ctx.arc(arch.x, arch.top + arch.half * 0.9, arch.half * 0.96, 0, Math.PI, true);
    ctx.lineTo(arch.x - arch.half, foot + 1);
    ctx.closePath();
    ctx.clip('evenodd');
  } else ctx.clip();
  // Beds lie level right across the desert, so they are counted up from the foot.
  let up = 0;
  for (let k = 0; up < tall + look.bed; k++) {
    const thick = look.bed * (0.55 + hash01(k, 27) * 0.9);
    const y = foot - up - thick;
    const tone = look.beds[k % look.beds.length];
    fill(ctx, tone, [[l - 6, y], [l + w * 0.3, y + 1.2], [l + w * 0.7, y - 0.8], [r + 6, y + 0.6], [r + 6, foot - up + 1], [l - 6, foot - up + 1]]);
    // Hard beds stand out: a lit lip, and their own thin shadow under it.
    if (k % 2) {
      ctx.fillStyle = shadeColor(tone, 1.16);
      ctx.fillRect(l - 6, y, w + 12, 1);
      ctx.fillStyle = shadeColor(tone, 0.8);
      ctx.fillRect(l - 6, y + thick - 1.2, w + 12, 1.2);
    }
    up += thick;
  }
  // Clefts: each a tall sliver of shade that opens at the rim or at the foot and dies on the face.
  const clefts = Math.max(3, Math.round(w / 11));
  for (let k = 0; k < clefts; k++) {
    const a = l + (w * (k + 0.2 + hash01(k, seed + 31) * 0.6)) / clefts;
    const wide = 2 + hash01(k, seed + 32) * 5;
    const long = tall * (0.32 + hash01(k, seed + 33) * 0.46);
    const lean = (hash01(k, seed + 34) - 0.5) * 5;
    if (hash01(k, seed + 35) < 0.6) fill(ctx, 'rgba(84, 20, 40, 0.3)', [[a - wide / 2, top - 4], [a + wide / 2, top - 4], [a + wide * 0.3 + lean * 0.5, top + long * 0.6], [a + lean, top + long]]);
    else fill(ctx, 'rgba(84, 20, 40, 0.26)', [[a - wide, foot], [a + wide * 0.8, foot], [a + wide * 0.2 + lean * 0.4, foot - long * 0.5], [a + lean, foot - long]]);
  }
  fill(ctx, look.shade, [[turn, top - 6], [r + 8, top - 6], [r + 8, foot], [turn + w * 0.05, foot]]);
  ctx.fillStyle = 'rgba(255, 236, 206, 0.5)';
  ctx.fillRect(l, top - 3, turn - l, 4.6);
  ctx.restore();
  if (arch) {
    // The thickness of the wall, seen on the far side of the opening.
    const hole = (dx: number) => {
      ctx.moveTo(arch.x + arch.half + dx, foot + 1);
      ctx.lineTo(arch.x + arch.half * 0.96 + dx, arch.top + arch.half * 0.9);
      ctx.arc(arch.x + dx, arch.top + arch.half * 0.9, arch.half * 0.96, 0, Math.PI, true);
      ctx.lineTo(arch.x - arch.half + dx, foot + 1);
      ctx.closePath();
    };
    ctx.save();
    ctx.beginPath();
    hole(0);
    ctx.clip();
    ctx.beginPath();
    ctx.rect(arch.x - arch.half * 2, arch.top - 20, arch.half * 4, foot - arch.top + 30);
    hole(-arch.half * 0.24);
    ctx.fillStyle = shadeColor(look.scree, 0.56);
    ctx.fill('evenodd');
    ctx.restore();
  }
  for (const [sx, reach, dir] of arch ? ([[l, 1, -1], [r, 1, 1]] as const) : ([[x, 0, 0]] as const)) {
    const h = look.talus * (arch ? 0.8 : 1);
    if (dir) {
      fill(ctx, dir < 0 ? look.scree : look.screeShade, [[sx - h * 1.1, foot + 1], [sx - 2, foot - h * 0.6], [sx + 5, foot - h * 0.5], [sx + h * 1.1, foot + 1]]);
      continue;
    }
    const a = l - h * 1.25 - reach;
    const z = r + h * 1.25;
    fill(ctx, look.scree, [[a, foot + 1], [l - h * 0.35, foot - h * 0.5], [l + w * 0.12, foot - h * 0.92], [l + w * 0.4, foot - h * 0.66], [turn, foot - h * 0.95], [r - w * 0.05, foot - h * 0.8], [r + h * 0.4, foot - h * 0.42], [z, foot + 1]]);
    fill(ctx, look.screeShade, [[turn, foot - h * 0.95], [r - w * 0.05, foot - h * 0.8], [r + h * 0.4, foot - h * 0.42], [z, foot + 1], [turn - w * 0.05, foot + 1]]);
    for (let k = 0; k < 4; k++) {
      const gx = l + w * (0.05 + k * 0.16);
      fill(ctx, look.screeShade, [[gx, foot - h * (0.52 + hash01(k, seed + 36) * 0.16)], [gx + 3, foot + 1], [gx - w * 0.05 - 3, foot + 1]]);
    }
  }
}

/**
 * A long level cloud lit from beneath: billowed along the top, smooth below,
 * with `rim` showing where the low sun gets under it.
 */
export function drawBank(ctx: Ctx, x: number, y: number, half: number, h: number, body: string | CanvasGradient, rim: string, seed: number, lip = 2.2): void {
  const n = Math.max(12, Math.round(half / 5));
  const shape = (dy: number, tone: string | CanvasGradient, inset: number) => {
    ctx.fillStyle = tone;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const env = Math.sin(u * Math.PI) ** 0.7;
      const lump = 0.35 + noise(u * half * 0.05, seed) * 0.5 + noise(u * half * 0.14, seed + 1) * 0.25;
      ctx.lineTo(x - half * inset + u * half * 2 * inset, y - h * env * lump + dy);
    }
    for (let i = n; i >= 0; i--) {
      const u = i / n;
      ctx.lineTo(x - half * inset + u * half * 2 * inset, y + h * 0.3 * Math.sin(u * Math.PI) * (0.4 + noise(u * half * 0.03, seed + 2) * 0.9) + dy);
    }
    ctx.closePath();
    ctx.fill();
  };
  shape(0, rim, 1);
  shape(-lip, body, 0.975);
}

/** A round-headed tree, `s` tall: a forked trunk under a lit crown. `kind` picks its habit. */
export function drawTree(ctx: Ctx, x: number, y: number, s: number, kind: number, tones: readonly string[], light: readonly [number, number]): void {
  const k = kind * 7;
  ctx.fillStyle = shadeColor(tones[0], 0.62);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.06, y);
  ctx.lineTo(x - s * 0.025, y - s * 0.42);
  ctx.lineTo(x + s * 0.025, y - s * 0.42);
  ctx.lineTo(x + s * 0.07, y);
  ctx.fill();
  const lobes = Array.from({ length: 6 }, (_, i) => {
    const a = i * 1.05 + hash01(k, 41) * 3;
    const out = i === 5 ? 0 : 0.2 + hash01(i + k, 42) * 0.05;
    return { x: x + Math.cos(a) * s * out, y: y - s * (0.62 + Math.sin(a) * out * 0.75), r: s * (i === 5 ? 0.25 : 0.15 + hash01(i + k, 43) * 0.06) };
  });
  drawPuff(ctx, lobes, tones, light);
}
