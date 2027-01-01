/**
 * What the island is drawn with. House style: flat shapes with a light side and
 * a dark side, and texture as a few marks put there on purpose. Everything is
 * painted in the colours it has in the sun, and the weather is laid over it.
 */
import { hash01 } from '../engine';
import { DUSK, rgb, SUN, towards } from './figure';
import { glow, oval, poly, slab, stroke, within, type Ctx } from './pixels';
import { letters } from './letters';

export { glow, oval, poly, slab, stroke, within, type Ctx };

/** Draws something made round its own feet, at a place and a size. */
export function at(ctx: Ctx, x: number, y: number, size: number, draw: () => void, turn = 0): void {
  ctx.save();
  ctx.translate(x, y);
  if (turn) ctx.rotate(turn);
  ctx.scale(size, size);
  draw();
  ctx.restore();
}

/** What lies on the ground under anything that stands on it. */
export const under = (ctx: Ctx, x: number, y: number, r: number): void => oval(ctx, 'rgba(38,26,52,0.24)', x + r * 0.18, y, r, Math.max(2, r * 0.16));

/** A sign. The biggest are written twice the size. */
export function words(ctx: Ctx, text: string, x: number, y: number, size: number, color: string): void {
  letters(ctx, text, x, y, color, size > 11 ? 2 : 1);
}

const tones = new Map<string, string>();
/** A colour with the sun on it (above nought) or turned away from it (below), warmer or more violet as it goes. */
export function tone(color: string, k: number): string {
  const key = color + k;
  let made = tones.get(key);
  if (!made) {
    const [r, g, b] = towards(rgb(color), k > 0 ? SUN : DUSK, Math.abs(k)).map(Math.round);
    made = `rgb(${r},${g},${b})`;
    tones.set(key, made);
  }
  return made;
}

/** A few pixels in a block, for the marks: the place in units, the size in pixels. */
export const dot = (ctx: Ctx, color: string, x: number, y: number, w = 1, h = 1): void => slab(ctx, color, x, y, w * 2, h * 2);

/** Shade thrown on whatever is behind or below. */
export const SHADE = 'rgba(52,26,70,0.24)';

/** A tuft of grass: a dark clump with a few lit blades standing out of it. */
export function tuft(ctx: Ctx, x: number, y: number, size: number, seed: number, light = '#8fc365', dark = '#4c8a47'): void {
  const wide = Math.max(2, Math.round(size * 0.45));
  slab(ctx, dark, x - wide, y - 2, wide * 2, 2);
  for (let i = 0; i < 5; i++) {
    const lean = (i - 2) * size * 0.12 + (hash01(seed + i, 91) - 0.5) * size * 0.4;
    stroke(ctx, i % 2 ? light : dark, Math.max(1, size * 0.12), x + (i - 2) * size * 0.18, y - 1, x + (i - 2) * size * 0.18 + lean, y - size * (0.55 + hash01(seed + i, 93) * 0.6));
  }
}

/** A stone with a lit top, a face and a foot in the shade. */
export function rock(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, light = '#a9a59a', dark = '#77756f'): void {
  const k = (i: number) => 0.8 + hash01(seed, i) * 0.4;
  const [lx, ly] = [x - w * 0.42, y - h * 0.6 * k(1)];
  const [tx, ty] = [x - w * 0.1, y - h * k(2)];
  const [rx, ry] = [x + w * 0.28, y - h * 0.8 * k(3)];
  poly(ctx, dark, x - w / 2, y, lx, ly, tx, ty, rx, ry, x + w / 2, y);
  poly(ctx, tone(dark, -0.3), x + w * 0.12, y, x + w * 0.2, y - h * 0.4, rx, ry, x + w / 2, y);
  poly(ctx, light, x - w / 2, y, lx, ly, tx, ty, x + w * 0.02, y - h * 0.45, x - w * 0.12, y);
  poly(ctx, tone(light, 0.45), lx, ly, tx, ty, rx, ry, x + w * 0.04, y - h * 0.62, x - w * 0.2, y - h * 0.5);
  if (w > 24) {
    stroke(ctx, tone(dark, -0.45), 1, x + w * 0.02, y - h * 0.42, x + w * 0.08, y - h * 0.26, x + w * 0.05, y - h * 0.12);
    slab(ctx, tone(dark, -0.35), x - w * 0.46, y - 2, w * 0.92, 2);
  }
}

/** Leaves in a heap: dark at the bottom, and the light lying on the top of it. */
export function leaves(ctx: Ctx, x: number, y: number, rx: number, ry: number, seed: number, color = '#5d9448'): void {
  oval(ctx, tone(color, -0.38), x + 1, y + 1, rx, ry);
  oval(ctx, color, x - rx * 0.1, y - ry * 0.18, rx * 0.86, ry * 0.78);
  oval(ctx, tone(color, 0.24), x - rx * 0.28, y - ry * 0.42, rx * 0.5, ry * 0.4);
  for (let i = 0; i < rx / 2.4; i++) {
    const a = hash01(seed + i, 41) * 6.3;
    dot(ctx, i % 2 ? tone(color, 0.42) : tone(color, -0.38), x + Math.cos(a) * rx * 0.62 - 2, y + Math.sin(a) * ry * 0.55 - 1, 2, 1);
  }
}

/** Courses of dressed stone. `soft` keeps it quiet where people stand in front of it. */
export function masonry(ctx: Ctx, stone: string, x: number, y: number, w: number, h: number, seed: number, tall = 8, soft = 1): void {
  slab(ctx, tone(stone, -0.26 * soft), x, y, w, h);
  for (let r = 0; r * tall < h; r++) {
    const top = y + r * tall;
    const high = Math.min(tall - 2, y + h - top);
    for (let left = x - Math.floor(hash01(seed + r, 43) * 6) * 2, i = 0; left < x + w; i++) {
      const wide = (Math.round(tall * 0.7) + Math.floor(hash01(seed + r * 17 + i, 45) * tall * 0.6)) * 2;
      const from = Math.max(x, left);
      const long = Math.min(x + w, left + wide - 2) - from;
      const k = hash01(seed + r * 31 + (i >> 1), 47);
      if (long > 0) {
        slab(ctx, k > 0.78 ? tone(stone, 0.14 * soft) : k < 0.24 ? tone(stone, -0.12 * soft) : stone, from, top, long, high);
        if (k > 0.5) slab(ctx, tone(stone, 0.34 * soft), from, top, long, 2);
      }
      left += wide;
    }
  }
}

/** Where the plaster has come off and the stones look out. */
function bare(ctx: Ctx, wall: string, x: number, y: number, w: number, rows: number, seed: number): void {
  const stone = '#b3a288';
  const ends = Array.from({ length: rows }, (_, r) => {
    const pull = r === 0 || r === rows - 1 ? w * 0.2 : 0;
    return [x + pull + hash01(seed + r, 51) * w * 0.2, x + w - pull - hash01(seed + r, 53) * w * 0.2].map(v => Math.round(v / 2) * 2);
  });
  // The broken edge of the plaster catches the light below and throws a shadow above.
  ends.forEach(([a, b], r) => slab(ctx, tone(wall, 0.5), a - 2, y + r * 6 + 2, b - a + 4, 6));
  ends.forEach(([a, b], r) => slab(ctx, tone(stone, -0.24), a, y + r * 6, b - a, 6));
  ends.forEach(([a, b], r) => {
    for (let q = a - (r % 2) * 6; q < b; q += 12) {
      const left = Math.max(a, q);
      const wide = Math.min(b, q + 10) - left;
      if (wide < 4) continue;
      slab(ctx, stone, left, y + r * 6 + (r ? 0 : 2), wide, r ? 4 : 2);
      if (hash01(seed + r * 5 + q, 49) > 0.4) slab(ctx, tone(stone, 0.32), left, y + r * 6 + (r ? 0 : 2), wide, 2);
    }
  });
}

interface Front {
  wall: string;
  roof: string;
  /** Crow steps up the gable, as the Scottish half builds; otherwise a pitched roof with tiles. */
  steps?: boolean;
  /** Which windows are lit, by a seed. */
  seed: number;
  door?: string;
  rows?: number;
  cols?: number;
  shutters?: string;
  chimney?: boolean;
}

function pane(ctx: Ctx, x: number, y: number, w: number, h: number, lit: boolean, shutters?: string): void {
  if (w < 9) {
    slab(ctx, '#43324a', x - 1.5, y - 1.5, w + 3, h + 3);
    slab(ctx, lit ? '#ffcf6b' : '#5f8796', x, y, w, h);
    slab(ctx, lit ? '#ffe7a8' : '#9cc3cc', x, y, w * 0.5, h * 0.4);
    return;
  }
  if (shutters) {
    const wide = Math.round(w * 0.27) * 2;
    for (const sx of [x - wide - 3, x + w + 3]) {
      slab(ctx, SHADE, sx + 2, y + 1, wide, h + 3);
      slab(ctx, shutters, sx, y - 2, wide, h + 4);
      slab(ctx, tone(shutters, 0.3), sx, y - 2, wide, 2);
      slab(ctx, tone(shutters, 0.2), sx, y - 2, 2, h + 4);
      for (let q = y + 2; q < y + h; q += 4) slab(ctx, tone(shutters, -0.34), sx + 2, q, wide - 2, 2);
    }
  }
  slab(ctx, '#d3c6ad', x - 3, y - 5, w + 6, 3);
  slab(ctx, '#4c3440', x - 2, y - 2, w + 4, h + 4);
  slab(ctx, lit ? '#f2b255' : '#456c84', x, y, w, h);
  poly(ctx, lit ? '#ffdc88' : '#86b6c6', x, y, x + w * 0.95, y, x, y + h * 0.75);
  poly(ctx, lit ? '#d08643' : '#345268', x + w, y + h * 0.5, x + w, y + h, x + w * 0.4, y + h);
  slab(ctx, 'rgba(52,26,70,0.3)', x, y, w, 2);
  // Some have curtains, and somebody behind them.
  if (Math.round(x + y) % 3) for (const sx of [x, x + w - 2]) slab(ctx, lit ? '#fff0c4' : '#cfdad2', sx, y, 2, h * 0.6);
  const bar = lit ? '#8a5638' : '#e2d6bd';
  slab(ctx, bar, x + w / 2 - 1, y, 2, h);
  slab(ctx, bar, x, y + h * 0.42, w, 2);
  slab(ctx, '#f0e6d0', x - 3, y + h + 1, w + 6, 2);
  slab(ctx, '#a3917c', x - 3, y + h + 3, w + 6, 2);
  slab(ctx, SHADE, x - 1, y + h + 5, w + 6, 2);
}

/** A box of geraniums, or what the wind has left of one. */
export function flowers(ctx: Ctx, x: number, y: number, w: number, seed: number): void {
  slab(ctx, SHADE, x + 2, y + 4, w, 3);
  slab(ctx, '#8d4a3c', x, y, w, 5);
  slab(ctx, '#c4724c', x, y, w, 2);
  slab(ctx, '#3c6b45', x - 1, y - 3, w + 2, 4);
  for (let q = 0; q < w; q += 4) {
    const up = Math.floor(hash01(seed + q, 7) * 2) * 2;
    slab(ctx, '#5d9448', x + q, y - 4 - up, 4, 4);
    if (hash01(seed + q, 9) > 0.35) {
      const c = ['#d9443f', '#ee8fa6', '#f0c04c'][seed % 3];
      slab(ctx, c, x + q, y - 6 - up, 4, 3);
      slab(ctx, tone(c, 0.45), x + q, y - 6 - up, 2, 2);
    } else slab(ctx, '#8fc365', x + q, y - 5 - up, 2, 2);
    if (hash01(seed + q, 11) > 0.72) slab(ctx, '#5d9448', x + q, y + 1, 2, 4);
  }
}

/** Overlapping rows of tiles between two edges that lean, `edge(k)` being where a row starts and ends for k from the eaves up. */
function tiles(ctx: Ctx, color: string, top: number, bottom: number, edge: (k: number) => readonly [number, number], seed: number): void {
  const rows = Math.max(2, Math.round((bottom - top) / 6));
  for (let r = 0; r < rows; r++) {
    const y = bottom - ((r + 1) * (bottom - top)) / rows;
    const high = (bottom - top) / rows;
    const [from, to] = edge((r + 0.5) / rows);
    slab(ctx, color, from, y, to - from, high);
    slab(ctx, tone(color, -0.3), from, y + high - 2, to - from, 2);
    for (let i = 0, x = from - (r % 2) * 4; x < to; i++, x += 8) {
      const k = hash01(seed + r * 13 + (i >> 1), 55);
      const left = Math.max(from, x);
      const wide = Math.min(to, x + 6) - left;
      if (wide < 2) continue;
      // A tile hangs a little below its row, which is what makes a row of them.
      slab(ctx, k > 0.7 ? tone(color, 0.16) : k < 0.2 ? tone(color, -0.14) : color, left, y, wide, high - 1);
      if (k > 0.45) slab(ctx, tone(color, 0.3), left, y, Math.min(4, wide), 2);
    }
  }
}

function stack(ctx: Ctx, x: number, top: number): void {
  masonry(ctx, '#a08474', x, top, 12, 24, Math.round(x), 6);
  slab(ctx, SHADE, x + 8, top, 4, 24);
  slab(ctx, '#6d5a55', x - 2, top - 2, 16, 4);
  slab(ctx, '#b9a48e', x - 2, top - 2, 16, 2);
  for (const dx of [1, 7]) {
    slab(ctx, '#c4704f', x + dx, top - 8, 4, 6);
    slab(ctx, '#8d4a3c', x + dx + 2, top - 8, 2, 6);
    slab(ctx, '#4c3440', x + dx, top - 8, 4, 2);
  }
}

/** A house front with its feet at `y`. */
export function front(ctx: Ctx, x: number, y: number, w: number, h: number, f: Front): void {
  const top = y - h;
  const stone = tone('#bfb097', -0.04);
  if (f.chimney) stack(ctx, x + w * 0.68, top - 24);
  if (f.steps) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const inset = ((i + 1) * w) / (n * 2 + 1.5);
      const sy = top - (i + 1) * 7;
      slab(ctx, f.wall, x + inset, sy, w - inset * 2, 8);
      slab(ctx, SHADE, x + w - inset - w * 0.12, sy, w * 0.12, 8);
      for (const sx of [x + inset - 2, x + w - inset - 8]) {
        slab(ctx, stone, sx, sy - 2, 10, 4);
        slab(ctx, tone(stone, 0.45), sx, sy - 2, 10, 2);
        slab(ctx, SHADE, sx + 2, sy + 2, 8, 2);
      }
    }
    const cy = top - 13;
    oval(ctx, stone, x + w / 2, cy, 7);
    oval(ctx, '#4c3440', x + w / 2, cy, 5);
    oval(ctx, '#456c84', x + w / 2, cy, 4);
    slab(ctx, '#86b6c6', x + w / 2 - 3, cy - 2, 3, 2);
  }
  slab(ctx, f.wall, x, top, w, h);
  // Lit from the left: a bright edge there, and the far side turning away.
  slab(ctx, tone(f.wall, 0.45), x, top, 2, h);
  slab(ctx, tone(f.wall, -0.1), x + w * 0.86, top, w * 0.14, h);
  slab(ctx, tone(f.wall, -0.26), x + w - 2, top, 2, h);
  const rows = f.rows ?? 2;
  const cols = f.cols ?? 2;
  const ww = Math.max(8, Math.floor(Math.min(13, w / (cols * 2.6)) / 2) * 2);
  // Plaster off in a corner or two, never far from where the damp gets in.
  const off = [[x + 4, top + h * 0.34], [x + w * 0.66, y - h * 0.3], [x + w * 0.56, top + 8]] as const;
  off.forEach(([bx, by], i) => hash01(f.seed + i, 57) > 0.36 && bare(ctx, f.wall, bx, by, Math.min(38, w * 0.3), 2 + Math.floor(hash01(f.seed + i, 59) * 3), f.seed + i * 7));
  // Cornerstones, long and short, for whoever could pay for them, and a foot of stone to keep the wet out.
  if (f.steps || f.seed % 3 === 1) for (let q = top + (f.steps ? 0 : 4), i = 0; q < y - 12; q += 8, i++) {
    for (const right of [false, true]) {
      const wide = (i + +right) % 2 ? 6 : 10;
      const sx = right ? x + w - wide : x;
      slab(ctx, right ? tone(stone, -0.18) : stone, sx, q, wide, 6);
      slab(ctx, right ? stone : tone(stone, 0.34), sx, q, wide, 2);
    }
  }
  masonry(ctx, stone, x, y - 12, w, 12, f.seed, 6, 0.7);
  slab(ctx, tone(stone, 0.4), x, y - 13, w, 2);
  if (!f.steps) {
    const eave = 4;
    const ridge = top - h * 0.2 - 8;
    const lean = w * 0.1 + eave;
    tiles(ctx, f.roof, ridge, top + 3, k => [x - eave + lean * k, x + w + eave - lean * k], f.seed);
    slab(ctx, tone(f.roof, 0.36), x + w * 0.1 - 2, ridge - 2, w * 0.8 + 4, 2);
    slab(ctx, tone(f.roof, -0.28), x + w * 0.1 - 2, ridge, w * 0.8 + 4, 2);
    for (let q = x + w * 0.1 + 6; q < x + w * 0.9; q += 10) dot(ctx, tone(f.roof, -0.28), q, ridge - 2);
    // Moss, on the side nobody mends.
    const mx = x + w * (0.6 + hash01(f.seed, 61) * 0.2);
    slab(ctx, '#7f9a55', mx, top - 9, 8, 2);
    slab(ctx, '#66804b', mx + 2, top - 7, 8, 2);
    // The gutter, what it throws on the wall, and its pipe.
    slab(ctx, SHADE, x, top + 3, w, 5);
    for (let q = x + 2; q < x + w - 4; q += 8) dot(ctx, SHADE, q, top + 8, 2);
    slab(ctx, tone(f.roof, -0.55), x - eave, top + 3, w + eave * 2, 2);
    if (w > 80) {
      const px = x + w - 14;
      slab(ctx, SHADE, px + 4, top + 5, 2, h - 6);
      slab(ctx, '#7d8a90', px, top + 4, 4, h - 6);
      slab(ctx, '#aebabb', px, top + 4, 2, h - 6);
      for (let q = top + 18; q < y - 8; q += 26) dot(ctx, '#56606a', px - 1, q, 3);
    }
  }
  const step = (h - 14) / (rows + (f.door ? 0.5 : 0));
  const dx = Math.round((x + w / (cols + 1) - 12) / 2) * 2;
  for (let r = 0; r < rows; r++) {
    const low = !!f.door && r === rows - 1;
    for (let c = 0; c < cols; c++) {
      if (low && c === 0) continue;
      const room = x + w - dx - 28;
      const middle = low ? dx + 28 + (room * (c - 0.5)) / (cols - 1) : x + (w * (c + 1)) / (cols + 1);
      const wx = Math.round((middle - ww / 2) / 2) * 2;
      const wy = Math.round((top + 14 + r * step) / 2) * 2;
      const tall = Math.round(ww * 0.7) * 2;
      const seed = f.seed + r * 5 + c;
      const shut = f.shutters && (!low || room / (cols - 1) > ww * 2.4) ? f.shutters : undefined;
      pane(ctx, wx, wy, ww, tall, hash01(seed, 31) > 0.5, shut);
      if (hash01(seed, 33) > 0.45) flowers(ctx, wx - 2, wy + tall + 5, ww + 4, f.seed + r + c);
    }
  }
  if (f.door) door(ctx, dx, y, f.door, f.seed);
}

/** Two panels up, two down, a light over it and a step worn in the middle. */
function door(ctx: Ctx, x: number, y: number, color: string, seed: number): void {
  const stone = '#bfb097';
  slab(ctx, SHADE, x + 28, y - 50, 2, 50);
  slab(ctx, stone, x - 4, y - 54, 32, 54);
  slab(ctx, tone(stone, 0.4), x - 4, y - 54, 32, 2);
  slab(ctx, tone(stone, 0.3), x - 4, y - 54, 2, 54);
  for (let q = y - 44; q < y - 4; q += 10) for (const sx of [x - 4, x + 24]) dot(ctx, tone(stone, -0.3), sx, q, 2);
  slab(ctx, '#38243a', x, y - 50, 24, 50);
  slab(ctx, seed % 2 ? '#f2b255' : '#86b6c6', x + 2, y - 48, 20, 6);
  slab(ctx, '#38243a', x + 11, y - 48, 2, 6);
  slab(ctx, color, x + 2, y - 40, 20, 40);
  slab(ctx, tone(color, 0.3), x + 2, y - 40, 2, 38);
  slab(ctx, tone(color, 0.3), x + 2, y - 40, 20, 2);
  slab(ctx, tone(color, -0.3), x + 20, y - 38, 2, 38);
  for (const [px, py, high] of [[x + 5, y - 35, 12], [x + 13, y - 35, 12], [x + 5, y - 18, 12], [x + 13, y - 18, 12]]) {
    slab(ctx, tone(color, -0.34), px, py, 6, high);
    slab(ctx, tone(color, -0.1), px + 2, py + 2, 4, high - 2);
  }
  slab(ctx, '#f0c04c', x + 17, y - 21, 3, 3);
  slab(ctx, '#8a6238', x + 7, y - 20, 10, 2);
  slab(ctx, tone(stone, 0.4), x - 6, y - 3, 36, 2);
  slab(ctx, tone(stone, -0.3), x - 6, y - 1, 36, 3);
}

/** Washing on a line, which hangs still or does not. */
export function washing(ctx: Ctx, x: number, y: number, w: number, swing: number, seed: number): void {
  stroke(ctx, 'rgba(50,40,50,0.7)', 0.9, x, y, x + w / 2, y + 4, x + w, y);
  const paint = ['#f1ead9', '#cf4a42', '#4f86a8', '#e8b548', '#8a6aa8', '#7fae6a'];
  const n = Math.floor(w / 13);
  for (let i = 0; i < n; i++) {
    const cx = x + 7 + i * 13;
    const cy = y + 4 - Math.abs((cx - x) / w - 0.5) * 7;
    const s = swing * (0.7 + hash01(seed + i, 5) * 0.6);
    const c = paint[(seed + i * 2) % paint.length];
    const kind = (seed + i) % 4;
    const dark = tone(c, -0.26);
    if (kind === 0) {
      // Trousers.
      poly(ctx, c, cx - 4, cy, cx + 4, cy, cx + 5 + s, cy + 16, cx + 1 + s, cy + 16, cx, cy + 6, cx - 1 + s, cy + 16, cx - 5 + s, cy + 16);
      poly(ctx, dark, cx + 2, cy, cx + 4, cy, cx + 5 + s, cy + 16, cx + 3 + s, cy + 16);
      slab(ctx, tone(c, 0.3), cx - 4, cy, 8, 2);
    } else if (kind === 1) {
      // A shirt, hung by its tail, with its arms down.
      poly(ctx, c, cx - 4, cy, cx + 4, cy, cx + 5 + s, cy + 12, cx - 5 + s, cy + 12);
      poly(ctx, dark, cx - 6 + s, cy + 8, cx - 3 + s, cy + 8, cx - 3 + s * 1.3, cy + 16, cx - 6 + s * 1.3, cy + 16);
      poly(ctx, dark, cx + 3 + s, cy + 8, cx + 6 + s, cy + 8, cx + 6 + s * 1.3, cy + 16, cx + 3 + s * 1.3, cy + 16);
      slab(ctx, tone(c, 0.35), cx - 4, cy, 2, 8);
    } else if (kind === 2) {
      // Two socks, not from the same pair.
      poly(ctx, c, cx - 5, cy, cx - 2, cy, cx - 2 + s, cy + 9, cx - 5 + s, cy + 9);
      dot(ctx, dark, cx - 7 + s, cy + 7, 2);
      const other = paint[(seed + i * 2 + 1) % paint.length];
      poly(ctx, other, cx + 2, cy, cx + 5, cy, cx + 5 + s, cy + 11, cx + 2 + s, cy + 11);
      dot(ctx, tone(other, -0.26), cx + s, cy + 9, 2);
    } else {
      poly(ctx, c, cx - 6, cy, cx + 6, cy, cx + 6 + s, cy + 12, cx - 6 + s, cy + 12);
      poly(ctx, dark, cx + 3, cy, cx + 6, cy, cx + 6 + s, cy + 12, cx + 2 + s, cy + 12);
      poly(ctx, tone(c, 0.4), cx - 6, cy + 3, cx + 2, cy + 3, cx + 2 + s * 0.4, cy + 5, cx - 6 + s * 0.4, cy + 5);
    }
    for (const px of [cx - 4, cx + 3]) dot(ctx, '#8a6238', px, cy - 2);
  }
}

/** Little flags across a street. */
export function bunting(ctx: Ctx, x: number, y: number, w: number, drop: number, swing: number): void {
  const n = Math.floor(w / 14);
  const paint = ['#cf4a42', '#e8b548', '#3f7fb0', '#f1ead9', '#4f9a5a'];
  const dip = (k: number) => y + Math.sin(k * Math.PI) * drop;
  const line: number[] = [];
  for (let i = 0; i <= n; i++) line.push(x + (w * i) / n, dip(i / n));
  stroke(ctx, 'rgba(60,50,60,0.75)', 0.9, ...line);
  for (let i = 0; i < n; i++) {
    const fx = x + (w * (i + 0.5)) / n;
    const fy = dip((i + 0.5) / n);
    const c = paint[i % paint.length];
    const tip = fx + swing * (1 + (i % 3) * 0.4);
    poly(ctx, c, fx - 5, fy, fx + 5, fy, tip, fy + 11);
    poly(ctx, tone(c, -0.26), fx + 1, fy, fx + 5, fy, tip, fy + 11);
    slab(ctx, tone(c, 0.35), fx - 5, fy, 10, 2);
  }
}

export function lamp(ctx: Ctx, x: number, y: number): void {
  const iron = '#39404c';
  under(ctx, x, y, 9);
  slab(ctx, iron, x - 2, y - 76, 4, 76);
  slab(ctx, '#66717f', x - 2, y - 76, 2, 76);
  for (const [w, up, h] of [[12, 4, 4], [8, 12, 8], [8, 40, 2], [8, 72, 2]]) {
    slab(ctx, iron, x - w / 2, y - up, w, h);
    slab(ctx, '#66717f', x - w / 2, y - up, w / 2, 2);
  }
  slab(ctx, iron, x - 8, y - 68, 16, 2);
  for (const dx of [-8, 6]) dot(ctx, '#66717f', x + dx, y - 70);
  poly(ctx, '#241d30', x - 5, y - 77, x + 5, y - 77, x + 8, y - 93, x - 8, y - 93);
  poly(ctx, '#f6bf62', x - 3, y - 78, x + 3, y - 78, x + 6, y - 92, x - 6, y - 92);
  poly(ctx, '#ffeab0', x - 3, y - 80, x + 1, y - 80, x + 1, y - 91, x - 5, y - 91);
  slab(ctx, '#241d30', x - 1, y - 92, 1, 14);
  slab(ctx, iron, x - 10, y - 95, 20, 3);
  slab(ctx, '#66717f', x - 10, y - 95, 12, 2);
  poly(ctx, iron, x - 7, y - 95, x + 7, y - 95, x + 2, y - 101, x - 2, y - 101);
  slab(ctx, iron, x - 1, y - 104, 2, 4);
}
