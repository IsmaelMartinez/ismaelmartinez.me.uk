/**
 * The five places Tank Duel is fought in, as still paintings: the sky, the sun
 * and everything on the horizon, one per arena, each at its own time of day.
 * They are baked once per arena (see scene.ts), so nothing here is on the
 * frame budget. Scatter comes from `hash01`, never `Math.random`, which the
 * match draws its terrain, wind and CPU aim from.
 */
import { fbm, hash01, noise2, pixelBake, ramp, rangeBake, ridged, shadeColor, surfaceBake, toRgb, type RangeOptions, type Rgb } from '../engine';
import type { ArenaType } from './terrain';
import { WIDTH, HEIGHT } from './match';
import { billow, blend, cliffs, keep, smooth, tones, wisps, type Mesa } from './vista';

export const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;
type Point = readonly [number, number];

export function disc(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export function poly(ctx: Ctx, points: readonly Point[], color: string | CanvasGradient): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

/** A vertical gradient from evenly or explicitly placed stops. */
export function vertical(ctx: Ctx, y0: number, y1: number, stops: readonly (readonly [number, string])[]): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

/** Smooth one-dimensional value noise in 0..1. */
export function noise(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return hash01(i, seed) * (1 - s) + hash01(i + 1, seed) * s;
}

function sun(ctx: Ctx, x: number, y: number, r: number, core: string, glow: string, reach: number): void {
  const halo = ctx.createRadialGradient(x, y, r * 0.6, x, y, reach);
  halo.addColorStop(0, `rgba(${glow}, 0.85)`);
  halo.addColorStop(0.3, `rgba(${glow}, 0.32)`);
  halo.addColorStop(1, `rgba(${glow}, 0)`);
  ctx.fillStyle = halo;
  ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
  disc(ctx, x, y, r, core);
}

/** A round-headed tree: a trunk under a lit, leafy crown. `kind` picks one of
 *  four crowns, so a wood is not one tree repeated. */
function tree(ctx: Ctx, x: number, y: number, s: number, kind: number, colors: readonly Rgb[], name: string): void {
  const k = kind % 4;
  const crown = keep(`${name}${k}`, () =>
    billow(44, 40, 3, Array.from({ length: 7 }, (_, i) => ({
      x: 22 + Math.cos(i * 2.4 + k) * (4 + i * 1.3),
      y: 21 + Math.sin(i * 2.4 + k) * (3 + i * 0.9),
      r: 7.5 + hash01(i + k * 9, 611) * 4
    })), { colors, sx: 0.5, sy: -0.85, grain: 5, rough: 3.4, soft: 1.2, seed: 40 + k }));
  ctx.fillStyle = '#4f3a2a';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.07, y);
  ctx.lineTo(x - s * 0.03, y - s * 0.5);
  ctx.lineTo(x + s * 0.03, y - s * 0.5);
  ctx.lineTo(x + s * 0.08, y);
  ctx.fill();
  ctx.drawImage(crown, x - s * 0.55, y - s * 1.12, s * 1.1, s);
}

/** A fir: boughs in tiers, drooping, each with the snow it holds. */
function pine(ctx: Ctx, x: number, y: number, s: number, dark: string, snow: string): void {
  const salt = Math.floor(x * 7);
  ctx.fillStyle = '#3a2f33';
  ctx.fillRect(x - s * 0.025, y - s * 0.12, s * 0.05, s * 0.14);
  const tiers = 7;
  for (let k = 0; k < tiers; k++) {
    const u = k / tiers;
    const base = y - s * (0.07 + u * 0.84);
    const w = s * 0.29 * (1 - u * 0.86);
    const h = s * 0.2 * (1 - u * 0.3);
    const jag = (side: number, n: number) => w * side * (1 - n * 0.3) * (0.86 + hash01(k * 5 + n + salt, 621) * 0.24);
    ctx.fillStyle = shadeColor(dark, 0.72 + u * 0.34);
    ctx.beginPath();
    ctx.moveTo(x, base - h);
    for (let n = 2; n >= 0; n--) {
      ctx.lineTo(x + jag(1, n), base - n * h * 0.24 + s * 0.02);
      ctx.lineTo(x + jag(1, n) * 0.76, base - n * h * 0.24 - s * 0.012);
    }
    for (let n = 0; n < 3; n++) {
      ctx.lineTo(x + jag(-1, n) * 0.76, base - n * h * 0.24 - s * 0.012);
      ctx.lineTo(x + jag(-1, n), base - n * h * 0.24 + s * 0.02);
    }
    ctx.closePath();
    ctx.fill();
    // Snow lies on the side the light comes from.
    ctx.fillStyle = snow;
    ctx.beginPath();
    ctx.moveTo(x, base - h);
    ctx.lineTo(x + w * 0.25, base - h * 0.42);
    ctx.lineTo(x - w * 0.05, base - h * 0.3);
    ctx.lineTo(x - w * 0.3, base - h * 0.06);
    ctx.lineTo(x - w * 0.84, base - h * 0.02);
    ctx.closePath();
    ctx.fill();
  }
}

/** Country in perspective, laid across the frame from `y` down. */
function country(ctx: Ctx, name: string, y: number, h: number, density: number, options: RangeOptions): void {
  ctx.drawImage(keep(name, () => rangeBake(WIDTH, h, density, options)), 0, y, WIDTH, h);
}

// ── Hills: a summer morning over farmland ────────────────────────────────────

/** The windmill's hub, shared with the live sails in scene.ts. */
export const WINDMILL = { x: 556, y: 214 };

const LEAVES = tones('#1f4a35', '#2f6b3c', '#4c9444', '#86c152', '#cfe680');
const CROPS = tones('#8fc552', '#e3cf62', '#5fa94c', '#cdb863', '#7ebd58', '#b4d568', '#a7793f', '#6cb350');
const HEDGE = toRgb('#2f6b3a');
const DOWNS = { far: 246, near: 420 };

/** The farmland's rise at a depth: broad downs with a valley between. */
const downs = (x: number, z: number) => (10 + fbm(x / 210 + z * 0.9 + 2, z * 2.1, 3, 12) * 74) * (1 - z * 0.55);
const onDowns = (x: number, z: number) => DOWNS.far + (DOWNS.near - DOWNS.far) * z - downs(x, z);

/** Fields as they lie on the land: closing up and flattening into the distance. */
function field(x: number, z: number): { cell: number; edge: number; plough: number } {
  const near = 0.3 + z * 1.25;
  const u = (x - 400) / near / 88 + (noise2(x / 120, z * 5, 14) - 0.5) * 0.7;
  const v = Math.log(z + 0.09) * 3.4 + u * 0.32 + (noise2(x / 150, z * 3, 15) - 0.5) * 0.6;
  const row = Math.floor(v);
  const col = Math.floor(u + row * 0.43);
  const fu = u + row * 0.43 - col;
  const fv = v - row;
  const cell = Math.floor(hash01(col * 13 + row * 57 + 400, 16) * 997);
  return { cell, edge: Math.min(fu, 1 - fu, (1 - fv) * 0.8, fv * 0.8), plough: cell % 2 ? fu * 15 : fv * 9 };
}

function paintHills(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, 300, [[0, '#2f86da'], [0.4, '#74bdf0'], [0.75, '#c4e6f7'], [1, '#f3f6e2']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.drawImage(keep('hills-sky', () => wisps(WIDTH, 230, '#ffffff', 31, 0.6)), 0, 0);
  sun(ctx, 672, 66, 23, '#fffbe4', '255, 246, 200', 210);

  // Uplands, two ridges deep and blue with air.
  const air = toRgb('#a9d2ec');
  const moor = tones('#35607c', '#4f8391', '#7db0a0', '#b9d6ac');
  country(ctx, 'hills-far', 130, 170, 1.4, {
    far: 118, near: 150, rows: 150, stride: 1.3, sun: [0.75, 0.55, 0.2],
    height: (x, z) => 6 + ridged(x / 240 + z * 0.5, z * 1.7 + 3, 4, 21) * (74 - z * 30),
    color: (lit, high, z) => blend(ramp(moor, lit * 1.05 - 0.1), air, 0.7 - z * 0.34 + smooth(26, 0, high) * 0.2)
  });
  const haze = toRgb('#c3e2dc');
  country(ctx, 'hills-farm', 160, 290, 1.8, {
    far: DOWNS.far - 160, near: DOWNS.near - 160, rows: 200, stride: 2.2, sun: [0.7, 0.75, 0.05],
    height: downs,
    color: (lit, _high, z, x) => {
      const f = field(x, z);
      const wood = fbm(x / 60 / (0.4 + z) + 4, z * 7, 3, 17);
      let base = CROPS[f.cell % CROPS.length];
      let shade = 0.5 + lit * 0.62 + (Math.sin(f.plough * Math.PI * 2) * 0.045 + (noise2(x * 1.3, z * 190, 18) - 0.5) * 0.1) * (0.3 + z);
      if (f.edge < 0.045 || wood > 0.66) {
        base = HEDGE;
        shade += (noise2(x / 1.7, z * 130, 19) - 0.5) * 0.5;
      }
      // Cloud shadow drifting nowhere: it is a painting.
      shade *= 1 - smooth(0.52, 0.66, noise2(x / 130 + 3, z * 3.4, 23)) * 0.24;
      return blend([base[0] * shade, base[1] * shade, base[2] * (shade * 0.9 + 0.06)], haze, 0.62 * (1 - z) ** 1.7);
    }
  });

  // Village: a church, three houses, and the mill the wind turns.
  const lane = (x: number) => onDowns(x, 0.07);
  for (const [hx, hw, roof] of [[250, 17, '#c9543c'], [274, 14, '#b8452f'], [204, 15, '#cf6245']] as const) {
    const y = lane(hx + 8) + 3;
    ctx.fillStyle = 'rgba(30, 60, 40, 0.35)';
    ctx.fillRect(hx - 6, y - 1, hw + 5, 2.6);
    ctx.fillStyle = '#fff1d8';
    ctx.fillRect(hx, y - 10, hw, 11);
    ctx.fillStyle = 'rgba(96, 82, 110, 0.42)';
    ctx.fillRect(hx, y - 10, hw * 0.34, 11);
    poly(ctx, [[hx - 2, y - 9.5], [hx + 4, y - 18], [hx + hw - 3, y - 18], [hx + hw + 2, y - 9.5]], roof);
    poly(ctx, [[hx - 2, y - 9.5], [hx + 4, y - 18], [hx + 5.6, y - 18], [hx + hw * 0.36, y - 9.5]], shadeColor(roof, 0.68));
    ctx.fillStyle = shadeColor(roof, 0.8);
    ctx.fillRect(hx + hw * 0.7, y - 21, 2.4, 5);
    ctx.fillStyle = '#4c6a8c';
    ctx.fillRect(hx + hw * 0.5, y - 7, 2.6, 3.6);
    ctx.fillRect(hx + hw * 0.76, y - 7, 2.6, 3.6);
  }
  const cy = lane(232) + 3;
  ctx.fillStyle = '#eadbbf';
  ctx.fillRect(227, cy - 25, 11, 26);
  ctx.fillStyle = 'rgba(80, 76, 110, 0.42)';
  ctx.fillRect(227, cy - 25, 4, 26);
  poly(ctx, [[225.5, cy - 24.5], [232.5, cy - 44], [239.5, cy - 24.5]], '#6d8b9c');
  poly(ctx, [[225.5, cy - 24.5], [232.5, cy - 44], [231, cy - 24.5]], '#45607a');
  disc(ctx, 234.4, cy - 19, 1.7, '#4c6a8c');
  const foot = 258;
  const tower = ctx.createLinearGradient(547, 0, 566, 0);
  for (const [at, tone] of [[0, '#9c8f95'], [0.4, '#e8dcc6'], [0.8, '#fffaf0'], [1, '#efe2ca']] as const) tower.addColorStop(at, tone);
  poly(ctx, [[547.5, foot], [551, 212], [561, 212], [565.5, foot]], tower);
  poly(ctx, [[549, 213], [551.5, 206], [556, 203], [560.5, 206], [563, 213]], '#a8412d');
  poly(ctx, [[549, 213], [551.5, 206], [556, 203], [554.4, 213]], '#74302a');
  ctx.fillStyle = '#5b4030';
  ctx.fillRect(554.5, foot - 9, 4.6, 9);
  ctx.fillRect(557, 226, 2.6, 4);
  ctx.fillRect(555, 239, 2.6, 4);

  // Trees along the hedges, far to near, each with its shadow on the grass.
  const planted = Array.from({ length: 150 }, (_, i) => ({ i, x: hash01(i, 31) * (WIDTH + 40) - 20, z: 0.05 + hash01(i, 32) ** 1.3 * 0.86 }))
    .filter(t => (field(t.x, t.z).edge < 0.12 || t.i % 4 === 0) && !(t.z < 0.2 && Math.abs(t.x - 556) < 26) && !(t.z < 0.2 && t.x > 196 && t.x < 296))
    .sort((a, b) => a.z - b.z);
  for (const { i, x, z } of planted) {
    const y = onDowns(x, z);
    const s = (7 + z * 27) * (0.8 + hash01(i, 33) * 0.45);
    ctx.fillStyle = `rgba(24, 58, 44, ${0.16 + z * 0.22})`;
    ctx.beginPath();
    ctx.ellipse(x - s * 0.26, y, s * 0.5, s * 0.11, 0, 0, TAU);
    ctx.fill();
    tree(ctx, x, y, s, i, LEAVES, 'leaf');
    // Far trees take on the air between.
    if (z < 0.3) {
      ctx.globalAlpha = 0.3 - z;
      ctx.fillStyle = '#c3e2dc';
      ctx.beginPath();
      ctx.ellipse(x, y - s * 0.6, s * 0.42, s * 0.42, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = 60 + hash01(i, 35) * 680;
    const z = 0.52 + hash01(i, 36) * 0.36;
    const y = onDowns(x, z);
    const s = 1.5 + z * 2.4;
    const side = i % 2 ? 1 : -1;
    ctx.fillStyle = 'rgba(24, 58, 44, 0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + s * 0.8, s * 1.2, s * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3d3a40';
    for (const lx of [-0.6, 0.55]) ctx.fillRect(x + lx * s - 0.4, y, 0.8, s * 0.9);
    disc(ctx, x + side * s * 1.05, y - s * 0.3, s * 0.42, '#3d3a40');
    for (const [dx, dy, r, tone] of [[0, 0, 0.78, '#cfd6d2'], [-0.5, -0.1, 0.62, '#f4f3ea'], [0.45, -0.14, 0.64, '#ffffff'], [0, -0.32, 0.62, '#ffffff']] as const) disc(ctx, x + dx * s, y + dy * s, r * s, tone);
  }
}

// ── Canyon: a red desert at high noon ────────────────────────────────────────

const BEDS = tones('#d97b4e', '#c4603c', '#eda06c', '#b9502f', '#e08a58', '#cf6d44');
/** Where the river runs at a depth, and how wide. */
const river = (z: number) => 388 + Math.sin(z * 9.5 + 0.6) * (18 + z * 66) * (0.35 + z);
const riverWidth = (z: number) => 3 + z * 42;

function saguaro(ctx: Ctx, x: number, y: number, s: number, color: string): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [tone, width, dx] of [[shadeColor(color, 0.62), 0.2, 0], [color, 0.13, 0.025], [shadeColor(color, 1.42), 0.035, 0.06]] as const) {
    ctx.strokeStyle = tone;
    ctx.lineWidth = s * width;
    const at = x + s * dx;
    ctx.beginPath();
    ctx.moveTo(at, y);
    ctx.lineTo(at, y - s);
    ctx.moveTo(at, y - s * 0.4);
    ctx.lineTo(at - s * 0.27, y - s * 0.46);
    ctx.lineTo(at - s * 0.3, y - s * 0.76);
    ctx.moveTo(at, y - s * 0.28);
    ctx.lineTo(at + s * 0.25, y - s * 0.35);
    ctx.lineTo(at + s * 0.28, y - s * 0.6);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function paintCanyon(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, 300, [[0, '#1b7fbe'], [0.42, '#5cbcd9'], [0.78, '#bfe4dd'], [1, '#fbe5c2']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.drawImage(keep('canyon-sky', () => wisps(WIDTH, 220, '#fff6e4', 47, 0.5)), 0, 0);
  sun(ctx, 300, 54, 24, '#ffffff', '255, 250, 220', 230);

  const air = toRgb('#e9c6b4');
  const wall = (name: string, foot: number, fog: number, bed: number, talus: number, seed: number, mesas: readonly Mesa[], arch?: readonly [number, number, number]) =>
    ctx.drawImage(
      keep(name, () => cliffs(WIDTH, 220, 1.8, mesas, { beds: BEDS, bed, scree: toRgb('#d8875a'), haze: air, fog, sun: -1, foot, talus, seed, arch })),
      0, 110, WIDTH, 220
    );
  wall('canyon-3', 160, 0.68, 9, 18, 50, [{ x: 60, w: 150, top: 100 }, { x: 330, w: 90, top: 112 }, { x: 470, w: 80, top: 78 }, { x: 640, w: 34, top: 56 }, { x: 700, w: 22, top: 84 }, { x: 780, w: 90, top: 98 }]);
  wall('canyon-2', 184, 0.42, 12, 34, 80, [{ x: 232, w: 74, top: 42 }, { x: 150, w: 30, top: 74 }, { x: 560, w: 112, top: 56 }, { x: 668, w: 28, top: 88 }]);
  wall('canyon-1b', 196, 0.26, 13, 22, 95, [{ x: 390, w: 118, top: 92 }], [392, 34, 124]);
  wall('canyon-1', 214, 0.12, 15, 46, 100, [{ x: 26, w: 112, top: 42 }, { x: 778, w: 104, top: 28 }, { x: 700, w: 26, top: 96 }]);

  // The floor, and the river that cut the place.
  const sand = tones('#b0603c', '#d98a58', '#f2b981', '#ffe2ae');
  const water = tones('#1f7f92', '#38aeb4', '#9fe6dc');
  country(ctx, 'canyon-floor', 290, 160, 1.7, {
    far: 14, near: 176, rows: 150, stride: 2, sun: [-0.4, 0.8, -0.1],
    height: (x, z) => {
      const bank = Math.abs(x - river(z)) / riverWidth(z);
      return (5 + fbm(x / 70 / (0.5 + z), z * 6, 3, 44) * 13) * smooth(0.9, 2.4, bank);
    },
    color: (lit, high, z, x) => {
      const bank = Math.abs(x - river(z)) / riverWidth(z);
      if (bank < 1) return ramp(water, 0.2 + (1 - z) * 0.35 + bank ** 4 * 0.4 + (noise2(x / 9, z * 60, 45) > 0.8 ? 0.4 : 0));
      const wet = smooth(1.5, 1, bank) * 0.3;
      const scrub = smooth(0.6, 0.72, fbm(x / 16 / (0.4 + z), z * 30, 3, 46)) * 0.5;
      const land = blend(ramp(sand, lit * 0.92 - wet + (noise2(x, z * 160, 48) - 0.5) * 0.12 + high * 0.004), [122, 134, 74], Math.max(scrub, smooth(2, 1.1, bank) * 0.7));
      return blend(land, air, 0.4 * (1 - z) ** 2);
    }
  });
  const plants = Array.from({ length: 44 }, (_, i) => ({ i, x: hash01(i, 47) * WIDTH, z: hash01(i, 48) ** 1.4 * 0.8 }))
    .filter(p => Math.abs(p.x - river(p.z)) > riverWidth(p.z) * 1.4)
    .sort((a, b) => a.z - b.z);
  for (const { i, x, z } of plants) {
    const y = 306 + z * 150;
    const s = 8 + z * 26;
    ctx.fillStyle = 'rgba(96, 40, 50, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x + s * 0.2, y, s * 0.42, s * 0.08, 0, 0, TAU);
    ctx.fill();
    if (i % 3 === 0) saguaro(ctx, x, y, s, '#578a4c');
    else tree(ctx, x, y + s * 0.2, s * 0.6, i, tones('#4b5a33', '#6d7f3f', '#9aa656', '#cfcf83'), 'sage');
  }
}

// ── Mesa: sunset over the savannah ───────────────────────────────────────────

function acacia(ctx: Ctx, x: number, y: number, s: number, color: string, kind: number): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (const [w, x0, y0, cx, cy, x1, y1] of [
    [0.075, 0, 0, 0.05, -0.36, -0.06, -0.5], [0.045, -0.04, -0.42, -0.12, -0.6, -0.3, -0.74],
    [0.045, 0, -0.34, 0.12, -0.54, 0.32, -0.7], [0.035, -0.05, -0.48, 0, -0.66, 0.06, -0.8]
  ] as const) {
    ctx.lineWidth = s * w;
    ctx.beginPath();
    ctx.moveTo(x + x0 * s, y + y0 * s);
    ctx.quadraticCurveTo(x + cx * s, y + cy * s, x + x1 * s, y + y1 * s);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  const k = kind % 3;
  const crown = keep(`acacia${k}`, () =>
    billow(80, 30, 3, Array.from({ length: 13 }, (_, i) => ({
      x: 10 + i * 5, y: 15 + (hash01(i + k * 20, 631) - 0.5) * 9, r: 4.4 + hash01(i + k * 20, 632) * 3.4
    })), { colors: tones('#4b1e4c', '#632551', '#8a3558', '#d96a4f', '#ffc06a'), sx: k === 1 ? 0.7 : -0.5, sy: -0.9, grain: 6, rough: 3, soft: 1, seed: 60 + k }));
  ctx.drawImage(crown, x - s * 0.62, y - s * 1.0, s * 1.24, s * 0.46);
}

function giraffe(ctx: Ctx, x: number, y: number, s: number, dir: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.05;
  ctx.beginPath();
  for (const lx of [-0.16, -0.1, 0.1, 0.16]) {
    ctx.moveTo(x + lx * s, y - s * 0.4);
    ctx.lineTo(x + lx * s * 1.1, y);
  }
  ctx.stroke();
  ctx.lineWidth = s * 0.09;
  ctx.beginPath();
  ctx.moveTo(x + dir * s * 0.14, y - s * 0.46);
  ctx.lineTo(x + dir * s * 0.3, y - s * 0.94);
  ctx.lineTo(x + dir * s * 0.42, y - s * 0.9);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.45, s * 0.22, s * 0.11, -dir * 0.18, 0, TAU);
  ctx.fill();
}

function elephant(ctx: Ctx, x: number, y: number, s: number, dir: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.55, s * 0.5, s * 0.33, 0, 0, TAU);
  ctx.ellipse(x + dir * s * 0.52, y - s * 0.66, s * 0.22, s * 0.24, 0, 0, TAU);
  ctx.fill();
  for (const lx of [-0.36, -0.14, 0.12, 0.34]) ctx.fillRect(x + lx * s - s * 0.07, y - s * 0.45, s * 0.14, s * 0.45);
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.1;
  ctx.beginPath();
  ctx.moveTo(x + dir * s * 0.68, y - s * 0.6);
  ctx.quadraticCurveTo(x + dir * s * 0.8, y - s * 0.3, x + dir * s * 0.72, y - s * 0.1);
  ctx.stroke();
}

function paintMesa(ctx: Ctx): void {
  // The whole sky is one painting: cloud thickest at the top, its edges catching
  // fire from a sun that is already under it.
  const high = tones('#3f2f86', '#7a3f9c', '#d0578f', '#ff8a6a', '#ffc46a', '#ffe7a0');
  const core = tones('#43285f', '#6b3278', '#a8447c');
  ctx.drawImage(keep('mesa-sky', () => pixelBake(WIDTH, 290, 1.5, (x, y, plot) => {
    const sky = ramp(high, (y / 262) ** 1.1);
    const flat = 10 + y * 0.03;
    const bend = fbm(x / 160, y / 60, 3, 121) * 60;
    const mass = fbm((x + bend) / 130, y / flat / 2.4 + bend * 0.02, 5, 122) + smooth(190, 0, y) * 0.1 - smooth(150, 250, y) * 0.12;
    const thick = smooth(0.5, 0.7, mass);
    // Lit from below: compare with the cloud a little lower down.
    const under = fbm((x + bend) / 130, (y + 5) / flat / 2.4 + bend * 0.02, 5, 122) + smooth(190, 0, y) * 0.1 - smooth(150, 250, y) * 0.12;
    const rim = Math.max(0, Math.min(1, (mass - under) * 9 + 0.2));
    const near = Math.exp(-(((x - 214) / 330) ** 2));
    const fire = blend([255, 122, 110], [255, 226, 150], near * smooth(20, 190, y));
    plot(blend(sky, blend(ramp(core, y / 220 + near * 0.3), fire, Math.min(1, rim * (0.7 + near * 0.6) + (1 - thick) * 0.5)), thick * 0.9), 1);
  })), 0, 0, WIDTH, 290);
  sun(ctx, 214, 218, 40, '#fff6c8', '255, 220, 130', 270);

  // One old volcano, snow on its shoulders, over a purple range.
  const dusk = tones('#5c2766', '#8a3a74', '#c8607a', '#ffab7c');
  const glow = toRgb('#f58a70');
  country(ctx, 'mesa-far', 150, 130, 1.8, {
    far: 96, near: 122, rows: 170, stride: 1.3, sun: [-0.85, 0.4, -0.05],
    height: (x, z) => {
      const d = Math.hypot((x - 612) / 158, (z - 0.4) * 0.9);
      const cone = Math.max(0, 1 - d) ** 1.7 * 150;
      const cut = Math.min(cone, 82 + (noise2(x / 8, 2, 125) - 0.5) * 4) - ridged((x - 612) / 17 / (0.4 + d), z * 3, 3, 126) * 8 * smooth(0.12, 0.4, d) * smooth(1, 0.7, d);
      return Math.max(cut, 4 + ridged(x / 130 + 1.4, z * 2 + 6, 4, 127) * 34);
    },
    color: (lit, high0, z, x) => {
      const onCone = Math.abs(x - 612) < 110;
      const snow = onCone ? smooth(58, 72, high0 + (noise2(x / 4, z * 30, 128) - 0.5) * 16) : 0;
      return blend(blend(ramp(dusk, lit * 0.95), blend([176, 110, 160], [255, 226, 206], lit), snow), glow, 0.34 - z * 0.14 + smooth(24, 0, high0) * 0.3);
    }
  });

  const plain = (x: number) => 284 - noise(x / 160, 135) * 10;
  const grass = tones('#7c3650', '#b0563f', '#dd8a45', '#ffc868', '#fff0ae');
  country(ctx, 'mesa-plain', 260, 190, 1.7, {
    far: 14, near: 190, rows: 170, stride: 2, sun: [-0.5, 0.7, -0.35],
    height: (x, z) => fbm(x / 90 / (0.5 + z), z * 8, 3, 136) * 12,
    color: (lit, _h, z, x) => {
      const tuft = noise2(x / (1 + z * 2), z * 210, 137) * 0.24;
      const herd = smooth(0.55, 0.72, fbm(x / 40 / (0.4 + z), z * 22, 3, 138)) * 0.2;
      const near = Math.exp(-(((x - 214) / 260) ** 2)) * (1 - z) * 0.35;
      return blend(ramp(grass, lit * 0.62 + tuft + near - herd), glow, 0.45 * (1 - z) ** 3);
    }
  });
  // Waterhole, holding the sun.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(196, 312, 84, 9, 0, 0, TAU);
  ctx.fillStyle = '#8c3f58';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(197, 313, 82, 7.8, 0, 0, TAU);
  ctx.clip();
  ctx.fillStyle = vertical(ctx, 303, 322, [[0, '#ffcf7a'], [0.5, '#f98f6c'], [1, '#a84a7d']]);
  ctx.fillRect(100, 300, 200, 26);
  ctx.fillStyle = 'rgba(255, 248, 208, 0.9)';
  for (let k = 0; k < 7; k++) ctx.fillRect(214 - 15 + k * 1.6 + (hash01(k, 140) - 0.5) * 6, 305 + k * 2.3, 30 - k * 3.2, 1.2);
  ctx.restore();

  const ink = '#4b1e4c';
  const stand = Array.from({ length: 15 }, (_, i) => ({ i, x: 20 + i * 56 + hash01(i, 137) * 34, d: hash01(i, 138) })).sort((p, q) => p.d - q.d);
  for (const { i, x, d } of stand) acacia(ctx, x, plain(x) + 3 + d * 22, 26 + d * 40, d < 0.4 ? '#7a3062' : ink, i);
  giraffe(ctx, 322, 304, 50, -1, ink);
  giraffe(ctx, 350, 306, 40, -1, '#5f2656');
  elephant(ctx, 92, 312, 27, 1, ink);
  elephant(ctx, 124, 313, 16, 1, '#5f2656');
}

// ── Ridges: a bright morning in the high mountains ───────────────────────────

/** The hut's chimney, shared with the live smoke in scene.ts. */
export const CHIMNEY = { x: 417, y: 278 };
/** The cable the gondola rides, from the left station to the right one. */
export const CABLE = { x0: -20, y0: 176, x1: 820, y1: 108 };

function paintRidges(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, 300, [[0, '#1c6cc6'], [0.4, '#5fb0ec'], [0.75, '#bfe0f6'], [1, '#fdf3e6']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.drawImage(keep('ridges-sky', () => wisps(WIDTH, 200, '#ffffff', 58, 0.55)), 0, 0);
  sun(ctx, 118, 74, 21, '#fffdf0', '255, 247, 220', 200);

  const snowfield = tones('#4f78b4', '#86aedd', '#c9e0f5', '#ffffff', '#ffffff');
  const granite = tones('#2c3d5e', '#4b6086', '#7f93b2', '#c0c8d6');
  const air = toRgb('#cfe5f6');
  const range = (name: string, y: number, seed: number, tall: number, wide: number, fog: number, lift: number) =>
    country(ctx, name, y, 210, 2, {
      far: 136, near: 200, rows: 300, stride: 0.95, sun: [-0.78, 0.6, 0.12],
      height: (x, z) => {
        const mass = 0.42 + 0.58 * noise2(x / wide + seed, z * 1.6, seed);
        return lift + ridged(x / wide + seed * 1.7 + z * 0.4, z * 1.5 + 1.1, 5, seed + 3) ** 1.05 * tall * mass * (1 - z * 0.62);
      },
      color: (lit, high, z, x) => {
        // Snow slides off whatever is steep; the steep shows as rock.
        const bare = smooth(0.62, 0.3, lit + (noise2(x / 5, z * 40, seed + 9) - 0.5) * 0.3) * smooth(96, 30, high);
        const face = blend(ramp(snowfield, lit * 1.02), ramp(granite, lit * 1.4), bare * 0.86);
        return blend(face, air, Math.min(0.94, fog * (1 - z * 0.5) + smooth(34, 0, high) * 0.42));
      }
    });
  range('ridges-2', 88, 151, 190, 205, 0.42, 6);
  range('ridges-1', 122, 158, 170, 160, 0.14, 4);
  // Mist lying in the valley between the ranges.
  ctx.fillStyle = vertical(ctx, 244, 312, [[0, 'rgba(255, 255, 255, 0)'], [1, 'rgba(236, 246, 253, 0.95)']]);
  ctx.fillRect(0, 244, WIDTH, 68);

  ctx.strokeStyle = 'rgba(40, 60, 90, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(CABLE.x0, CABLE.y0);
  ctx.lineTo(CABLE.x1, CABLE.y1);
  ctx.stroke();

  const slope = (x: number) => 312 - noise(x / 120, 151) * 34;
  const drifts = tones('#7ea4d8', '#aecbec', '#dcebfa', '#ffffff');
  country(ctx, 'ridges-slope', 270, 180, 1.6, {
    far: 42, near: 178, rows: 120, stride: 2.4, sun: [-0.6, 0.6, 0.2],
    height: (x, z) => (noise(x / 120, 151) * 34) * (1 - z) + fbm(x / 90, z * 4, 3, 161) * 18 * z,
    color: (lit, _h, z, x) => blend(ramp(drifts, lit * 1.04 - 0.08 + (noise2(x * 1.2, z * 150, 162) - 0.5) * 0.06), air, 0.2 * (1 - z))
  });
  const wood = Array.from({ length: 120 }, (_, i) => ({ i, x: hash01(i, 152) * WIDTH, d: hash01(i, 153) ** 1.2 }))
    .filter(t => !(Math.abs(t.x - 410) < 36 && t.d < 0.8) && noise(t.x / 60, 163) > 0.3)
    .sort((p, q) => p.d - q.d);
  for (const { i, x, d } of wood) {
    const y = slope(x) + 4 + d * 42;
    const s = 15 + d * 34 + hash01(i, 154) * 8;
    ctx.fillStyle = 'rgba(62, 104, 168, 0.32)';
    ctx.beginPath();
    ctx.ellipse(x + s * 0.24, y + s * 0.01, s * 0.34, s * 0.06, 0, 0, TAU);
    ctx.fill();
    pine(ctx, x, y, s, d < 0.3 ? '#5b8a94' : d < 0.6 ? '#33706c' : '#22594f', d < 0.3 ? '#eaf4fc' : '#ffffff');
  }
  // The hut.
  const y = CHIMNEY.y + 34;
  ctx.fillStyle = '#a4623a';
  ctx.fillRect(394, y - 15, 30, 16);
  ctx.strokeStyle = 'rgba(70, 35, 20, 0.5)';
  ctx.beginPath();
  for (let k = 1; k < 4; k++) {
    ctx.moveTo(394, y - 15 + k * 4);
    ctx.lineTo(424, y - 15 + k * 4);
  }
  ctx.stroke();
  ctx.fillStyle = '#ffe27a';
  ctx.fillRect(399, y - 11, 6, 6);
  ctx.fillRect(413, y - 11, 6, 6);
  ctx.fillStyle = '#7c4a30';
  ctx.fillRect(CHIMNEY.x - 2.5, CHIMNEY.y, 5, 12);
  poly(ctx, [[389, y - 13], [409, y - 29], [429, y - 13]], '#ffffff');
  poly(ctx, [[389, y - 13], [391, y - 15], [427, y - 15], [429, y - 13]], '#a9c8e6');
}

// ── Bunker: the storm breaking over a northern coast ─────────────────────────

/** Sea horizon and the lighthouse lamp, shared with the live water and beam. */
export const HORIZON = 246;
export const LAMP = { x: 658, y: 154 };

function paintBunker(ctx: Ctx): void {
  // Storm cloud above, breaking low in the west where the sun gets under it.
  const clear = tones('#3f8fb9', '#8fcbd8', '#f3dfae', '#fff3cf');
  const storm = tones('#2f4a63', '#4d6f88', '#7f9fb2', '#bccfd6', '#fff0cf');
  ctx.drawImage(keep('bunker-sky', () => {
    const mass = (x: number, y: number) => {
      const d = 0.35 + (1 - y / HORIZON) * 0.95;
      const u = x / (150 * d);
      const v = 7 / d;
      const roll = fbm(u, v, 3, 181);
      return fbm(u + roll * 1.3, v + roll, 5, 184);
    };
    return surfaceBake(WIDTH, HORIZON, 1.5, mass, (x, y, plot, here, across, down) => {
      const near = Math.exp(-(((x - 196) / 250) ** 2) - ((y - 190) / 90) ** 2);
      const cover = here + smooth(200, 10, y) * 0.34 - 0.06 - near * 0.24;
      const thick = smooth(0.5, 0.66, cover);
      const light = 0.34 + down * 6.4 - across * Math.sign(x - 196) * 2.6 + near * 0.45 + smooth(0.8, 0.5, cover) * 0.3 - smooth(150, 0, y) * 0.16;
      plot(blend(ramp(clear, y / HORIZON), ramp(storm, light), thick), 1);
    });
  }), 0, 0, WIDTH, HORIZON);
  sun(ctx, 196, 176, 17, '#fffdf0', '255, 244, 205', 210);
  // Shafts of light through the gap in the cloud.
  for (let k = 0; k < 6; k++) {
    const x = 40 + k * 66 + hash01(k, 165) * 20;
    const wide = 16 + hash01(k, 166) * 34;
    ctx.fillStyle = vertical(ctx, 90, HORIZON, [[0, 'rgba(255, 246, 206, 0.2)'], [1, 'rgba(255, 246, 206, 0)']]);
    ctx.beginPath();
    ctx.moveTo(192, 70);
    ctx.lineTo(202, 70);
    ctx.lineTo(x + wide, HORIZON);
    ctx.lineTo(x, HORIZON);
    ctx.fill();
  }
  // The bow, brightest at its foot, sky lighter inside it than out.
  const bow = ctx.createRadialGradient(590, 262, 120, 590, 262, 182);
  for (const [at, tone] of [
    [0, 'rgba(255, 255, 255, 0.0)'], [0.5, 'rgba(255, 255, 255, 0.14)'], [0.6, 'rgba(150, 110, 230, 0.34)'], [0.68, 'rgba(90, 140, 245, 0.42)'],
    [0.76, 'rgba(90, 215, 170, 0.46)'], [0.84, 'rgba(250, 230, 100, 0.5)'], [0.9, 'rgba(255, 160, 80, 0.48)'], [0.96, 'rgba(255, 90, 90, 0.4)'], [1, 'rgba(255, 90, 90, 0)']
  ] as const) bow.addColorStop(at, tone);
  ctx.save();
  ctx.beginPath();
  ctx.rect(400, 70, 400, HORIZON - 70);
  ctx.clip();
  ctx.fillStyle = bow;
  ctx.fillRect(400, 70, 400, HORIZON - 70);
  ctx.restore();

  // The sea: swell closing up to the horizon, the sun's road down it.
  const deep = tones('#0f4a66', '#1a6e86', '#2f98a2', '#79c9c2', '#f2f7e4');
  ctx.drawImage(keep('bunker-sea', () => {
    const swell = (x: number, y: number) => {
      const d = 0.05 + y / 120;
      const v = 6 / d;
      return fbm(x / (74 * d) + v * 0.2, v * 1.6, 4, 191);
    };
    return surfaceBake(WIDTH, HEIGHT - HORIZON, 1.5, swell, (x, y, plot, here, across, down) => {
      const d = 0.05 + y / 120;
      const lit = (down * -11 + across * 4) * d;
      const road = Math.exp(-(((x - 196) / (16 + y * 0.7)) ** 2));
      const spark = road * smooth(0.02, 0.22, lit + (here - 0.5) * 0.6 + road * 0.06) * (1 - smooth(60, 150, y));
      const foam = smooth(0.72, 0.8, here) * smooth(8, 60, y) * 0.5;
      const water = ramp(deep, 0.46 - y / 420 + lit * 0.5 + foam);
      const far = blend(water, [196, 222, 214], smooth(16, 0, y) * 0.7);
      plot(blend(far, [255, 248, 212], Math.min(1, spark * 1.1 + road * smooth(24, 0, y) * 0.5)), 1);
    });
  }), 0, HORIZON, WIDTH, HEIGHT - HORIZON);

  // Chalk headland and its lighthouse.
  const top = (x: number) => 232 - smooth(592, 650, x) * 18 - (x - 592) * 0.095 + (noise2(x / 14, 3, 177) - 0.5) * 5;
  const chalk = tones('#7d95a5', '#b9c5c4', '#efe9d6', '#fffdf2');
  const turf = tones('#3f7440', '#6fa84c', '#b5d36a');
  ctx.drawImage(keep('bunker-head', () => {
    const form = (x: number, y: number) => ridged((x + fbm(x / 20, y / 20, 2, 178) * 9) / 19, y / 70, 4, 179) * 12;
    return surfaceBake(220, 100, 2, form, (lx, ly, plot, high, across, down) => {
      const x = lx + 588;
      const y = ly + 180;
      const lip = top(x);
      const shore = 262 + (noise2(x / 9, 6, 174) - 0.5) * 6 + (x - 592) * 0.03;
      if (y < lip || y > shore || x < 594 + (y - 232) * -0.22 + noise2(y / 6, 2, 173) * 6) return;
      const sod = lip + 7 + (noise2(x / 5, 8, 172) - 0.4) * 7 + (x - 592) * 0.05;
      if (y < sod) return plot(ramp(turf, 0.85 - (y - lip) / 16 + (noise2(x, y, 171) - 0.5) * 0.3), Math.min(1, (y - lip) * 1.6));
      const seam = Math.abs(((y - x * 0.05) / 9) % 1 - 0.5) < 0.07 ? 0.12 : 0;
      plot(ramp(chalk, 0.72 - across * 0.34 + down * 0.05 + (high - 5) * 0.03 - seam - smooth(shore - 12, shore, y) * 0.35), Math.min(1, (shore - y) * 0.8));
    });
  }), 588, 180, 220, 100);
  // Surf along its foot.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  for (let k = 0; k < 40; k++) {
    const x = 590 + k * 5.4;
    ctx.beginPath();
    ctx.ellipse(x, 262 + (x - 592) * 0.03 + hash01(k, 176) * 3, 3 + hash01(k, 175) * 4, 0.9 + hash01(k, 170) * 0.9, 0, 0, TAU);
    ctx.fill();
  }
  const round = ctx.createLinearGradient(650, 0, 666, 0);
  for (const [at, tone] of [[0, '#dfe6e6'], [0.25, '#ffffff'], [0.62, '#cdd6dc'], [1, '#8398a8']] as const) round.addColorStop(at, tone);
  const red = ctx.createLinearGradient(650, 0, 666, 0);
  for (const [at, tone] of [[0, '#d9503f'], [0.25, '#f27059'], [0.62, '#b93f36'], [1, '#7a2f35']] as const) red.addColorStop(at, tone);
  poly(ctx, [[650, 222], [653, 166], [663, 166], [666, 222]], round);
  for (const k of [0, 2]) poly(ctx, [[650.6 + k * 0.7, 208 - k * 13], [651.4 + k * 0.7, 195 - k * 13], [664.6 - k * 0.7, 195 - k * 13], [665.4 - k * 0.7, 208 - k * 13]], red);
  ctx.fillStyle = '#2c3a44';
  ctx.fillRect(649.5, 163, 17, 3.2);
  ctx.fillRect(650, 159, 16, 0.8);
  for (let k = 0; k < 6; k++) ctx.fillRect(650 + k * 3.05, 159, 0.7, 4);
  ctx.fillRect(656.6, 214, 3.6, 7);
  ctx.fillRect(656.8, 186, 2, 3.4);
  ctx.fillStyle = '#ffe98a';
  ctx.fillRect(653.5, 150, 9, 13);
  ctx.fillStyle = '#2c3a44';
  for (const x of [653.2, 657.6, 662]) ctx.fillRect(x, 150, 0.8, 13);
  poly(ctx, [[651, 150.5], [653, 145], [658, 142], [663, 145], [665, 150.5]], red);
  // The keeper's cottage.
  ctx.fillStyle = '#fbf6e8';
  ctx.fillRect(676, 207, 20, 10);
  ctx.fillStyle = 'rgba(70, 90, 112, 0.35)';
  ctx.fillRect(690, 207, 6, 10);
  poly(ctx, [[674, 208], [679, 201], [693, 201], [698, 208]], '#55687a');
  ctx.fillStyle = '#3d5162';
  ctx.fillRect(680, 210, 2.6, 3.4);
  ctx.fillRect(686, 210, 2.6, 3.4);

  // A line of old sea defences leading out from the beach.
  for (let k = 0; k < 9; k++) {
    const x = 470 - k * 22;
    const s = 9 - k * 0.6;
    const y = 278 - k * 2.6;
    for (const [tone, w, dy] of [['#2b3f49', 2.8, 0], ['#6f8790', 1, -0.6]] as const) {
      ctx.strokeStyle = tone;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x - s, y + s * 0.7 + dy);
      ctx.lineTo(x + s, y - s + dy);
      ctx.moveTo(x + s, y + s * 0.7 + dy);
      ctx.lineTo(x - s, y - s + dy);
      ctx.moveTo(x, y - s * 1.2 + dy);
      ctx.lineTo(x + s * 0.1, y + s * 0.8 + dy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(240, 255, 250, 0.6)';
    ctx.fillRect(x - s, y + s * 0.7, s * 2, 1);
  }
}

export const BACKDROPS: Record<ArenaType, (ctx: Ctx) => void> = {
  hills: paintHills,
  canyon: paintCanyon,
  mesa: paintMesa,
  ridges: paintRidges,
  bunker: paintBunker
};
