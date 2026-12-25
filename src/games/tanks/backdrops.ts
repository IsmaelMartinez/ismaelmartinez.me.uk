/**
 * The five places Tank Duel is fought in, as still paintings: the sky, the sun
 * and everything on the horizon, one per arena, each at its own time of day.
 * They are baked once per arena (see scene.ts), so nothing here is on the
 * frame budget. Scatter comes from `hash01`, never `Math.random`, which the
 * match draws its terrain, wind and CPU aim from.
 */
import { hash01, shadeColor } from '../engine';
import type { ArenaType } from './terrain';
import { WIDTH, HEIGHT } from './match';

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

/** Fills everything below the line `yAt` draws across the field. */
function land(ctx: Ctx, yAt: (x: number) => number, fill: string | CanvasGradient, step = 4): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT);
  for (let x = 0; x <= WIDTH; x += step) ctx.lineTo(x, yAt(x));
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.closePath();
  ctx.fill();
}

function clipLand(ctx: Ctx, yAt: (x: number) => number): void {
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT);
  for (let x = 0; x <= WIDTH; x += 4) ctx.lineTo(x, yAt(x));
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.closePath();
  ctx.clip();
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

/** A round-headed tree: shadowed foot, body, and a lit crown towards the sun. */
function tree(ctx: Ctx, x: number, y: number, s: number, leaf: string): void {
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(x - s * 0.09, y - s * 0.4, s * 0.18, s * 0.42);
  disc(ctx, x - s * 0.24, y - s * 0.52, s * 0.28, shadeColor(leaf, 0.76));
  disc(ctx, x + s * 0.24, y - s * 0.55, s * 0.28, shadeColor(leaf, 0.86));
  disc(ctx, x, y - s * 0.76, s * 0.34, leaf);
  disc(ctx, x + s * 0.1, y - s * 0.86, s * 0.19, shadeColor(leaf, 1.22));
}

function pine(ctx: Ctx, x: number, y: number, s: number, dark: string, snow: string): void {
  for (let k = 0; k < 3; k++) {
    const w = s * (0.36 - k * 0.09);
    const base = y - s * (0.06 + k * 0.27);
    poly(ctx, [[x - w, base], [x, base - s * 0.42], [x + w, base]], dark);
    poly(ctx, [[x - w * 0.55, base - s * 0.2], [x, base - s * 0.43], [x + w * 0.6, base - s * 0.16], [x + w * 0.1, base - s * 0.24]], snow);
  }
}

// ── Hills: a summer morning over farmland ────────────────────────────────────

/** The windmill's hub, shared with the live sails in scene.ts. */
export const WINDMILL = { x: 556, y: 214 };

function paintHills(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, HEIGHT, [[0, '#2f9bea'], [0.35, '#7fcbf8'], [0.62, '#dff5ff'], [1, '#f4fbe9']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  sun(ctx, 672, 66, 25, '#fff8d2', '255, 246, 190', 190);

  land(ctx, x => 236 - noise(x / 120, 3) * 44 - noise(x / 37, 4) * 8, '#a9cfe6');
  land(ctx, x => 254 - noise(x / 95, 8) * 38, '#8fc4bd');

  const downs = (x: number) => 280 - noise(x / 150, 12) * 46;
  land(ctx, downs, '#86c96a');
  ctx.save();
  clipLand(ctx, downs);
  // Fields laid over the slope, each with its own crop and direction of plough.
  const crops = ['#a8d95e', '#f1dc62', '#6fbd5c', '#d9c777', '#93d06b', '#c1e27a'];
  for (let i = 0; i < 17; i++) {
    const x = i * 50 - 24 + hash01(i, 21) * 14;
    const y = 238 + hash01(i, 22) * 34;
    const w = 62 + hash01(i, 23) * 26;
    const lean = (hash01(i, 24) - 0.5) * 36;
    const h = 40;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y - 6);
    ctx.lineTo(x + w + lean, y + h);
    ctx.lineTo(x + lean, y + h + 6);
    ctx.closePath();
    ctx.fillStyle = crops[i % crops.length];
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = 'rgba(70, 110, 40, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = -8; k < w; k += 5) {
      ctx.moveTo(x + k, y - 8);
      ctx.lineTo(x + k + lean, y + h + 8);
    }
    ctx.stroke();
    ctx.restore();
    // Hedge down the field's edge
    for (let k = 0; k < 7; k++) {
      disc(ctx, x + (lean * k) / 7, y + (h * k) / 7, 2.2 + hash01(i * 9 + k, 25) * 1.4, '#4b9148');
    }
  }
  ctx.restore();

  // Village: a church, three houses, and the mill the wind turns.
  for (const [hx, hw, roof] of [[250, 18, '#d9573f'], [274, 15, '#c4472f'], [206, 16, '#e0684b']] as const) {
    const y = downs(hx) + 3;
    ctx.fillStyle = '#fff4dd';
    ctx.fillRect(hx, y - 10, hw, 11);
    ctx.fillStyle = 'rgba(120, 90, 70, 0.25)';
    ctx.fillRect(hx, y - 10, hw * 0.35, 11);
    poly(ctx, [[hx - 2, y - 10], [hx + 4, y - 18], [hx + hw - 4, y - 18], [hx + hw + 2, y - 10]], roof);
    ctx.fillStyle = '#5d7fa3';
    ctx.fillRect(hx + hw * 0.5, y - 7, 3, 4);
  }
  const cy = downs(232) + 3;
  ctx.fillStyle = '#efe1c6';
  ctx.fillRect(228, cy - 24, 9, 25);
  poly(ctx, [[226, cy - 24], [232.5, cy - 40], [239, cy - 24]], '#5f7f92');
  disc(ctx, 232.5, cy - 18, 1.8, '#5d7fa3');
  poly(ctx, [[548, 256], [551, 212], [561, 212], [565, 256]], '#fff3d8');
  poly(ctx, [[548, 256], [551, 212], [554, 212], [553, 256]], 'rgba(130, 95, 70, 0.3)');
  poly(ctx, [[549, 213], [556, 203], [563, 213]], '#b5442e');
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(554.5, 247, 5, 9);

  const meadow = (x: number) => 330 - noise(x / 130, 17) * 40;
  land(ctx, meadow, vertical(ctx, 290, HEIGHT, [[0, '#a2dd84'], [1, '#78c088']]));
  for (let i = 0; i < 46; i++) {
    const x = hash01(i, 31) * WIDTH;
    tree(ctx, x, meadow(x) + 3 + hash01(i, 32) * 6, 15 + hash01(i, 33) * 12, i % 4 === 0 ? '#a5d070' : '#6bb468');
  }
  for (let i = 0; i < 12; i++) {
    const x = 60 + hash01(i, 35) * 680;
    const y = meadow(x) + 24 + hash01(i, 36) * 40;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(x, y, 4, 2.7, 0, 0, TAU);
    ctx.fill();
    disc(ctx, x + (i % 2 ? 4 : -4), y - 1, 1.4, '#3d3a3a');
  }
}

// ── Canyon: a red desert at high noon ────────────────────────────────────────

/** A flat-topped rock tower on its skirt of fallen stone, banded and side-lit. */
function butte(ctx: Ctx, x: number, w: number, top: number, foot: number, rock: string, seed: number): void {
  const h = foot - top;
  const left: Point[] = [];
  const right: Point[] = [];
  const rows = 9;
  for (let k = 0; k <= rows; k++) {
    const t = k / rows;
    // Sheer for the upper part, then spreading into the scree.
    const spread = t < 0.55 ? 0 : ((t - 0.55) / 0.45) ** 1.6 * w * 0.45;
    left.push([x - w / 2 - spread - hash01(k, seed) * w * 0.05, top + h * t]);
    right.push([x + w / 2 + spread + hash01(k, seed + 1) * w * 0.05, top + h * t]);
  }
  const outline = [...left, ...right.reverse()];
  ctx.save();
  poly(ctx, outline, rock);
  ctx.beginPath();
  outline.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.clip();
  for (let k = 0; k < 8; k++) {
    ctx.fillStyle = k % 2 ? shadeColor(rock, 1.07) : shadeColor(rock, 0.92);
    ctx.fillRect(x - w * 1.2, top + h * (0.08 + k * 0.115), w * 2.4, h * (0.025 + hash01(k, seed + 2) * 0.05));
  }
  ctx.fillStyle = 'rgba(140, 50, 80, 0.2)';
  ctx.fillRect(x - w * 1.2, top, w * (0.92 + hash01(1, seed + 4) * 0.2), h);
  ctx.strokeStyle = 'rgba(120, 45, 45, 0.2)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let k = 0; k < w / 9; k++) {
    const cx = x - w / 2 + (k + hash01(k, seed + 5)) * 9;
    ctx.moveTo(cx, top + 2);
    ctx.lineTo(cx + (hash01(k, seed + 6) - 0.5) * 4, top + h * (0.2 + hash01(k, seed + 7) * 0.45));
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 236, 190, 0.6)';
  ctx.fillRect(x - w, top, w * 2, 2);
  ctx.restore();
}

function saguaro(ctx: Ctx, x: number, y: number, s: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - s);
  ctx.moveTo(x, y - s * 0.4);
  ctx.lineTo(x - s * 0.3, y - s * 0.45);
  ctx.lineTo(x - s * 0.3, y - s * 0.72);
  ctx.moveTo(x, y - s * 0.3);
  ctx.lineTo(x + s * 0.28, y - s * 0.35);
  ctx.lineTo(x + s * 0.28, y - s * 0.6);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

function paintCanyon(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, HEIGHT, [[0, '#0f93c9'], [0.3, '#57c6df'], [0.55, '#c9eddf'], [0.68, '#ffe9c0'], [1, '#f7c88c']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  sun(ctx, 300, 54, 28, '#ffffff', '255, 250, 215', 210);

  land(ctx, x => 238 - (noise(x / 70, 41) > 0.5 ? 22 : 0) - noise(x / 40, 42) * 10, '#eab59a', 3);
  butte(ctx, 120, 64, 168, 268, '#eebba0', 50);
  butte(ctx, 470, 90, 176, 270, '#eebb9d', 60);
  butte(ctx, 640, 40, 152, 268, '#eebba0', 70);
  butte(ctx, 700, 26, 176, 268, '#ebb497', 75);
  butte(ctx, 232, 74, 150, 292, '#e6a27f', 80);
  butte(ctx, 560, 104, 164, 296, '#e8a783', 90);

  // A natural arch, with the sky showing through it.
  ctx.fillStyle = '#e29a74';
  ctx.beginPath();
  ctx.moveTo(326, 306);
  ctx.quadraticCurveTo(334, 206, 390, 204);
  ctx.quadraticCurveTo(446, 206, 452, 306);
  ctx.lineTo(424, 306);
  ctx.quadraticCurveTo(422, 232, 388, 230);
  ctx.quadraticCurveTo(356, 232, 356, 306);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 160, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(346, 236);
  ctx.quadraticCurveTo(360, 206, 392, 205);
  ctx.quadraticCurveTo(430, 206, 444, 250);
  ctx.stroke();

  butte(ctx, 34, 96, 158, 326, '#df9270', 100);
  butte(ctx, 772, 90, 146, 326, '#df9270', 110);

  const floor = (x: number) => 306 - noise(x / 120, 44) * 18;
  land(ctx, floor, vertical(ctx, 290, HEIGHT, [[0, '#fbd6a4'], [0.5, '#f3bd8b'], [1, '#e2a07c']]));
  // The river that cut the place.
  ctx.fillStyle = '#4cc6cb';
  ctx.beginPath();
  ctx.moveTo(384, 304);
  ctx.quadraticCurveTo(470, 318, 402, 336);
  ctx.quadraticCurveTo(320, 358, 420, 392);
  ctx.quadraticCurveTo(470, 420, 440, 450);
  ctx.lineTo(300, 450);
  ctx.quadraticCurveTo(360, 410, 316, 384);
  ctx.quadraticCurveTo(256, 350, 360, 330);
  ctx.quadraticCurveTo(424, 318, 376, 304);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(235, 255, 250, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let k = 0; k < 9; k++) {
    const y = 326 + k * 13;
    ctx.moveTo(350 + hash01(k, 45) * 20, y);
    ctx.lineTo(372 + hash01(k, 46) * 24, y);
  }
  ctx.stroke();
  for (let i = 0; i < 26; i++) {
    const x = hash01(i, 47) * WIDTH;
    const y = floor(x) + 6 + hash01(i, 48) * 44;
    if (i % 3) disc(ctx, x, y, 2 + hash01(i, 49) * 2.5, i % 2 ? '#8fa253' : '#b0713f');
    else saguaro(ctx, x, y, 15 + hash01(i, 49) * 12, '#5a8a4e');
  }
}

// ── Mesa: sunset over the savannah ───────────────────────────────────────────

function acacia(ctx: Ctx, x: number, y: number, s: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + s * 0.05, y - s * 0.4, x - s * 0.24, y - s * 0.74);
  ctx.moveTo(x, y - s * 0.3);
  ctx.quadraticCurveTo(x + s * 0.12, y - s * 0.5, x + s * 0.3, y - s * 0.74);
  ctx.stroke();
  ctx.fillStyle = color;
  for (const [dx, dy, w, h] of [[-0.24, -0.78, 0.44, 0.1], [0.28, -0.76, 0.4, 0.09], [0.02, -0.88, 0.42, 0.09]] as const) {
    ctx.beginPath();
    ctx.ellipse(x + dx * s, y + dy * s, w * s, h * s, 0, 0, TAU);
    ctx.fill();
  }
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
  ctx.fillStyle = vertical(ctx, 0, HEIGHT, [
    [0, '#5a3aa8'], [0.18, '#a647a6'], [0.34, '#f0637c'], [0.48, '#ff9a55'], [0.6, '#ffd674'], [1, '#ffe9a8']
  ]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  sun(ctx, 214, 214, 46, '#fff3b8', '255, 226, 130', 250);
  // Bars of cloud lit from underneath.
  for (let i = 0; i < 22; i++) {
    const x = hash01(i, 121) * 860 - 30;
    const y = 40 + hash01(i, 122) * 165;
    const w = 50 + hash01(i, 123) * 110;
    ctx.fillStyle = y < 95 ? 'rgba(255, 140, 150, 0.4)' : 'rgba(255, 224, 150, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y, w, 2.4 + hash01(i, 124) * 3.4, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(122, 52, 140, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x + 8, y - 3, w * 0.8, 2.4, 0, 0, TAU);
    ctx.fill();
  }

  land(ctx, x => 246 - noise(x / 110, 131) * 40, '#e2707a');
  // One old volcano, snow on its shoulders.
  poly(ctx, [[470, 262], [590, 172], [634, 172], [770, 262]], '#c65a83');
  poly(ctx, [[566, 190], [590, 172], [634, 172], [664, 192], [640, 187], [622, 196], [604, 186], [586, 194]], '#ffd9cf');
  poly(ctx, [[590, 172], [612, 176], [634, 172], [628, 178], [600, 178]], '#8f3c74');
  land(ctx, x => 270 - noise(x / 80, 133) * 20, '#b34a78');

  const plain = (x: number) => 288 - noise(x / 160, 135) * 14;
  land(ctx, plain, vertical(ctx, 274, HEIGHT, [[0, '#ffd685'], [0.4, '#ffbb85'], [1, '#ef8f8c']]));
  // Waterhole, holding the sun.
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.ellipse(196, 312, 84, 9, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fff6d0';
  for (let k = 0; k < 5; k++) ctx.fillRect(200 - 16 + k * 3, 305.5 + k * 3, 30 - k * 5, 1.4);

  const ink = '#6d2a5e';
  for (let i = 0; i < 13; i++) {
    const x = 20 + i * 63 + hash01(i, 137) * 34;
    acacia(ctx, x, plain(x) + 4 + hash01(i, 138) * 16, 32 + hash01(i, 139) * 30, i % 3 ? ink : '#8a3668');
  }
  giraffe(ctx, 322, 304, 50, -1, ink);
  giraffe(ctx, 350, 306, 40, -1, '#7a3062');
  elephant(ctx, 92, 312, 27, 1, ink);
  elephant(ctx, 124, 313, 16, 1, '#7a3062');
  ctx.strokeStyle = 'rgba(214, 110, 90, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 170; i++) {
    const x = hash01(i, 141) * WIDTH;
    const y = 318 + hash01(i, 142) * 110;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (hash01(i, 143) - 0.4) * 5, y - 5 - hash01(i, 144) * 5);
  }
  ctx.stroke();
}

// ── Ridges: a bright morning in the high mountains ───────────────────────────

/** The hut's chimney, shared with the live smoke in scene.ts. */
export const CHIMNEY = { x: 417, y: 278 };
/** The cable the gondola rides, from the left station to the right one. */
export const CABLE = { x0: -20, y0: 176, x1: 820, y1: 108 };

/** A peak whose lit and shaded faces meet on one ridge, capped with snow. */
function peak(ctx: Ctx, x: number, top: number, foot: number, w: number, rock: string, seed: number): void {
  const h = foot - top;
  const spine = x + (hash01(1, seed) - 0.5) * w * 0.12;
  poly(ctx, [[x - w / 2, foot], [x, top], [x + w / 2, foot]], shadeColor(rock, 1.14));
  poly(ctx, [[x, top], [x + w / 2, foot], [spine, foot]], shadeColor(rock, 0.84));
  const teeth: Point[] = [[x, top]];
  const reach = 0.52;
  const n = 7;
  for (let k = 0; k <= n; k++) {
    const u = k / n;
    const depth = h * reach * (k % 2 ? 0.62 : 1) * (0.8 + hash01(k, seed + 3) * 0.3);
    const half = (w / 2) * (depth / h);
    teeth.push([x + half - u * half * 2, top + depth]);
  }
  poly(ctx, teeth, '#ffffff');
  const shade: Point[] = [[x, top]];
  for (let k = 0; k <= 3; k++) {
    const [tx, ty] = teeth[k + 1];
    shade.push([Math.max(tx, x), ty]);
  }
  shade.push([x + 2, top + h * 0.34]);
  poly(ctx, shade, '#b9d4f0');
}

function paintRidges(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, HEIGHT, [[0, '#1f7fdc'], [0.3, '#6dbdf5'], [0.55, '#cdeafd'], [0.68, '#fff3e3'], [1, '#e8f4fd']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  sun(ctx, 118, 74, 22, '#fffdf0', '255, 247, 214', 180);

  for (const [x, top, w] of [[70, 176, 230], [250, 158, 240], [420, 178, 210], [560, 150, 260], [742, 168, 250]] as const) {
    peak(ctx, x, top, 290, w, '#a9c3df', x);
  }
  for (const [x, top, w] of [[-6, 172, 240], [168, 186, 220], [352, 140, 250], [664, 156, 250], [822, 178, 210]] as const) {
    peak(ctx, x, top, 312, w, '#7f9fc4', x + 7);
  }
  // Mist lying in the valley between the ranges.
  ctx.fillStyle = vertical(ctx, 238, 304, [[0, 'rgba(255, 255, 255, 0)'], [1, 'rgba(240, 249, 255, 0.95)']]);
  ctx.fillRect(0, 238, WIDTH, 66);

  ctx.strokeStyle = 'rgba(40, 60, 90, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(CABLE.x0, CABLE.y0);
  ctx.lineTo(CABLE.x1, CABLE.y1);
  ctx.stroke();

  const slope = (x: number) => 312 - noise(x / 120, 151) * 34;
  land(ctx, slope, vertical(ctx, 278, HEIGHT, [[0, '#e6f2fd'], [0.4, '#bcd8f1'], [1, '#93bbe2']]));
  for (let i = 0; i < 74; i++) {
    const x = hash01(i, 152) * WIDTH;
    if (Math.abs(x - 410) < 34) continue;
    pine(ctx, x, slope(x) + 6 + hash01(i, 153) * 30, 20 + hash01(i, 154) * 20, i % 3 ? '#2f7468' : '#3c8a72', '#f7fcff');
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
  ctx.fillStyle = vertical(ctx, 0, HORIZON, [[0, '#3a94c4'], [0.42, '#8fd4e0'], [0.8, '#ffeaae'], [1, '#fff7da']]);
  ctx.fillRect(0, 0, WIDTH, HORIZON);
  sun(ctx, 196, 176, 24, '#fffbe0', '255, 240, 180', 230);
  // Shafts of light through the gap in the cloud.
  for (let k = 0; k < 6; k++) {
    const x = 60 + k * 58;
    poly(ctx, [[196, 60], [204, 60], [x + 40, HORIZON], [x, HORIZON]], 'rgba(255, 246, 200, 0.12)');
  }
  // Seven bands, faint at the foot where the sea haze takes them.
  const bow = ['#ff6b6b', '#ffa34d', '#ffe066', '#7fdc7a', '#58c7ec', '#6f8bf0', '#b07be8'];
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 4.2;
  bow.forEach((tone, k) => {
    ctx.strokeStyle = tone;
    ctx.beginPath();
    ctx.arc(590, 262, 176 - k * 4, Math.PI, TAU);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
  // The storm itself, still along the top of the sky.
  for (const [tone, drop, size, seed] of [['#a9c9d8', 48, 28, 1], ['#7faabf', 30, 28, 2], ['#5f8fa9', 10, 28, 3]] as const) {
    for (let i = 0; i < 26; i++) {
      disc(ctx, i * 33 + hash01(i, 160 + seed) * 20 - 10, drop - 12 + hash01(i, 164 + seed) * 16, size * (0.6 + hash01(i, 168 + seed) * 0.5), tone);
    }
  }

  ctx.fillStyle = vertical(ctx, HORIZON, HEIGHT, [[0, '#7fd3cf'], [0.12, '#2fa9b4'], [0.5, '#1b8399'], [1, '#13647f']]);
  ctx.fillRect(0, HORIZON, WIDTH, HEIGHT - HORIZON);
  // The sun's road across the water.
  ctx.fillStyle = 'rgba(255, 250, 205, 0.75)';
  for (let k = 0; k < 26; k++) {
    const y = HORIZON + 1 + k * 3.4;
    const w = 6 + hash01(k, 171) * (10 + k * 2.4);
    ctx.fillRect(196 - w / 2 + (hash01(k, 172) - 0.5) * k * 2, y, w, 1.3);
  }

  // Chalk headland and its lighthouse.
  const cliff: Point[] = [[596, 262], [604, 232], [622, 222], [650, 214], [700, 208], [760, 200], [800, 196], [800, 268], [700, 272]];
  poly(ctx, cliff, '#f4efdc');
  ctx.save();
  ctx.beginPath();
  cliff.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = 'rgba(94, 128, 140, 0.4)';
  for (let k = 0; k < 14; k++) ctx.fillRect(600 + k * 15 + hash01(k, 175) * 8, 200, 4 + hash01(k, 176) * 5, 80);
  ctx.fillStyle = '#7fbf5c';
  ctx.beginPath();
  ctx.moveTo(596, 226);
  for (let x = 596; x <= 804; x += 6) ctx.lineTo(x, 236 - (x - 596) * 0.17 + noise(x / 12, 177) * 5);
  ctx.lineTo(804, 180);
  ctx.lineTo(596, 180);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  poly(ctx, [[650, 218], [653, 166], [663, 166], [666, 218]], '#ffffff');
  for (const k of [0, 2]) poly(ctx, [[650.6 + k * 0.7, 208 - k * 13], [651.4 + k * 0.7, 195 - k * 13], [664.6 - k * 0.7, 195 - k * 13], [665.4 - k * 0.7, 208 - k * 13]], '#e0503f');
  poly(ctx, [[650, 218], [653, 166], [656, 166], [655, 218]], 'rgba(60, 80, 100, 0.25)');
  ctx.fillStyle = '#37474f';
  ctx.fillRect(650, 163, 16, 3.5);
  ctx.fillStyle = '#ffe98a';
  ctx.fillRect(653.5, 150, 9, 13);
  poly(ctx, [[651, 150], [658, 142], [665, 150]], '#c33d30');

  // A line of old sea defences leading out from the beach.
  for (let k = 0; k < 9; k++) {
    const x = 470 - k * 22;
    const s = 9 - k * 0.6;
    ctx.strokeStyle = '#4d6670';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - s, 278 - k * 2.6 + s * 0.7);
    ctx.lineTo(x + s, 278 - k * 2.6 - s);
    ctx.moveTo(x + s, 278 - k * 2.6 + s * 0.7);
    ctx.lineTo(x - s, 278 - k * 2.6 - s);
    ctx.stroke();
  }
}

export const BACKDROPS: Record<ArenaType, (ctx: Ctx) => void> = {
  hills: paintHills,
  canyon: paintCanyon,
  mesa: paintMesa,
  ridges: paintRidges,
  bunker: paintBunker
};
