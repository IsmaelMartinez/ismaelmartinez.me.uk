/**
 * What the island is drawn with. House style: flat shapes with a light side and
 * a dark side, and texture as a few marks put there on purpose. Everything is
 * painted in the colours it has in the sun, and the weather is laid over it.
 */
import { hash01 } from '../engine';

export type Ctx = CanvasRenderingContext2D;

export function poly(ctx: Ctx, color: string | CanvasGradient, ...pts: number[]): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fill();
}

export function oval(ctx: Ctx, color: string, x: number, y: number, rx: number, ry = rx, tilt = 0): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
  ctx.fill();
}

export function slab(ctx: Ctx, color: string, x: number, y: number, w: number, h: number, r = 0): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function stroke(ctx: Ctx, color: string, width: number, ...pts: number[]): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
}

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

/** A fade from one colour to another, down a box. */
export function fade(ctx: Ctx, x: number, y: number, w: number, h: number, ...stops: string[]): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

/** Light round a lamp, a fire or a window. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},0.55)`);
  g.addColorStop(0.4, `rgba(${color},0.2)`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function words(ctx: Ctx, text: string, x: number, y: number, size: number, color: string): void {
  ctx.fillStyle = color;
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
}

/** Blades of grass, leaning as they please. */
export function tuft(ctx: Ctx, x: number, y: number, size: number, seed: number, light = '#8fc365', dark = '#4c8a47'): void {
  for (let i = 0; i < 6; i++) {
    const lean = (hash01(seed + i, 91) - 0.5) * size;
    stroke(ctx, i % 2 ? light : dark, Math.max(1, size * 0.13), x + (i - 2.5) * size * 0.16, y, x + (i - 2.5) * size * 0.2 + lean, y - size * (0.6 + hash01(seed + i, 93) * 0.6));
  }
}

export function rock(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, light = '#a9a59a', dark = '#77756f'): void {
  const k = (i: number) => 0.8 + hash01(seed, i) * 0.4;
  poly(ctx, dark, x - w / 2, y, x - w * 0.42, y - h * 0.6 * k(1), x - w * 0.1, y - h * k(2), x + w * 0.28, y - h * 0.8 * k(3), x + w / 2, y);
  poly(ctx, light, x - w / 2, y, x - w * 0.42, y - h * 0.6 * k(1), x - w * 0.1, y - h * k(2), x + w * 0.02, y - h * 0.45, x - w * 0.12, y);
  poly(ctx, 'rgba(255,255,255,0.25)', x - w * 0.42, y - h * 0.6 * k(1), x - w * 0.1, y - h * k(2), x - w * 0.16, y - h * 0.7);
}

export interface Front {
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

export function pane(ctx: Ctx, x: number, y: number, w: number, h: number, lit: boolean, shutters?: string): void {
  if (shutters) {
    for (const sx of [x - w * 0.55 - 1.5, x + w + 1.5]) {
      slab(ctx, shutters, sx, y - 1, w * 0.55, h + 2, 1);
      for (let i = 1; i < 5; i++) stroke(ctx, 'rgba(0,0,0,0.22)', 0.8, sx + 1, y + (h * i) / 5, sx + w * 0.55 - 1, y + (h * i) / 5);
    }
  }
  slab(ctx, '#5b4636', x - 1.5, y - 1.5, w + 3, h + 3, 1);
  slab(ctx, lit ? '#ffcf6b' : '#5f8796', x, y, w, h);
  poly(ctx, lit ? '#ffe7a8' : '#9cc3cc', x, y, x + w * 0.7, y, x, y + h * 0.7);
  if (lit) poly(ctx, '#e9a94e', x + w, y, x + w, y + h * 0.7, x + w * 0.62, y);
  stroke(ctx, '#5b4636', 1.2, x + w / 2, y, x + w / 2, y + h);
  stroke(ctx, '#5b4636', 1.2, x, y + h * 0.42, x + w, y + h * 0.42);
  slab(ctx, 'rgba(255,255,255,0.55)', x - 3, y + h + 1.5, w + 6, 2, 0.5);
  slab(ctx, 'rgba(0,0,0,0.18)', x - 3, y + h + 3.5, w + 6, 1.5, 0.5);
}

/** A box of geraniums, or what the wind has left of one. */
export function flowers(ctx: Ctx, x: number, y: number, w: number, seed: number): void {
  slab(ctx, '#a4573c', x, y, w, 4, 1);
  for (let i = 0; i < w / 3; i++) {
    oval(ctx, i % 3 ? '#4f8a45' : '#6aa957', x + 1.5 + i * 3, y - 1 - hash01(seed + i, 7) * 2, 2.2, 1.8);
    if (i % 2) oval(ctx, ['#e0524a', '#f5a3b5', '#f7d154'][(seed + i) % 3], x + 1.5 + i * 3, y - 3 - hash01(seed + i, 9) * 2, 1.4);
  }
}

/** A house front with its feet at `y`. */
export function front(ctx: Ctx, x: number, y: number, w: number, h: number, f: Front): void {
  const top = y - h;
  if (f.chimney) {
    slab(ctx, '#8b7564', x + w * 0.68, top - 24, 11, 22);
    slab(ctx, '#a68e79', x + w * 0.68, top - 24, 5, 22);
    slab(ctx, '#6d5a4d', x + w * 0.68 - 1.5, top - 25, 14, 3);
    slab(ctx, '#b8644a', x + w * 0.68 + 2, top - 30, 3, 5);
    slab(ctx, '#b8644a', x + w * 0.68 + 6.5, top - 30, 3, 5);
  }
  if (f.steps) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const inset = ((i + 1) * w) / (n * 2 + 1.5);
      slab(ctx, f.wall, x + inset, top - (i + 1) * 7, w - inset * 2, 8);
      slab(ctx, '#8d7f6c', x + inset - 1.5, top - (i + 1) * 7 - 1.5, 7, 2.5);
      slab(ctx, '#8d7f6c', x + w - inset - 5.5, top - (i + 1) * 7 - 1.5, 7, 2.5);
      poly(ctx, 'rgba(60,40,70,0.16)', x + w * 0.62, top - (i + 1) * 7, x + w - inset, top - (i + 1) * 7, x + w - inset, top - i * 7, x + w * 0.62, top - i * 7);
    }
    oval(ctx, '#5b4636', x + w / 2, top - 11, 4.5);
    oval(ctx, '#7fa9b3', x + w / 2, top - 11, 3);
  }
  slab(ctx, f.wall, x, top, w, h);
  // Stones showing through, the side away from the light, and damp at the feet.
  for (let i = 0; i < (w * h) / 420; i++) {
    slab(ctx, i % 3 ? 'rgba(90,60,40,0.10)' : 'rgba(255,255,255,0.28)', x + 3 + hash01(f.seed + i, 21) * (w - 14), top + 4 + hash01(f.seed + i, 23) * (h - 10), 5 + hash01(f.seed + i, 25) * 6, 3, 1);
  }
  poly(ctx, 'rgba(60,40,70,0.16)', x + w, top, x + w, y, x + w * 0.8, y, x + w * 0.86, top);
  poly(ctx, 'rgba(70,80,60,0.18)', x, y, x, y - 7, x + w * 0.3, y - 4, x + w * 0.6, y - 9, x + w, y - 5, x + w, y);
  if (!f.steps) {
    const eave = 4;
    poly(ctx, f.roof, x - eave, top + 2, x + w * 0.1, top - h * 0.2 - 8, x + w * 0.9, top - h * 0.2 - 8, x + w + eave, top + 2);
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      const ry = top + 1 - (r * (h * 0.2 + 8)) / rows;
      const pull = ((r / rows) * (w * 0.1 + eave));
      for (let i = 0; i < w / 6; i++) {
        const tx = x - eave + pull + i * 6 + (r % 2) * 3;
        if (tx < x + w + eave - pull - 4) stroke(ctx, (i + r) % 3 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.2)', 1.3, tx, ry, tx + 2, ry + 1, tx + 4, ry);
      }
    }
    slab(ctx, 'rgba(0,0,0,0.22)', x, top + 2, w, 3);
  }
  const rows = f.rows ?? 2;
  const cols = f.cols ?? 2;
  const ww = Math.min(13, w / (cols * 2.6));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = x + (w * (c + 1)) / (cols + 1) - ww / 2;
      const wy = top + 12 + r * ((h - 14) / (rows + (f.door ? 0.5 : 0)));
      if (f.door && r === rows - 1 && c === 0) continue;
      pane(ctx, wx, wy, ww, ww * 1.35, hash01(f.seed + r * 5 + c, 31) > 0.5, f.shutters);
      if (hash01(f.seed + r * 5 + c, 33) > 0.45) flowers(ctx, wx - 2, wy + ww * 1.35 + 3, ww + 4, f.seed + r + c);
    }
  }
  if (f.door) {
    const dx = x + w / (cols + 1) - 9;
    slab(ctx, '#8d7f6c', dx - 3, y - 35, 24, 35, 2);
    slab(ctx, f.door, dx, y - 32, 18, 32, 1);
    slab(ctx, 'rgba(255,255,255,0.18)', dx, y - 32, 8, 32, 1);
    slab(ctx, 'rgba(0,0,0,0.2)', dx + 2.5, y - 28, 5, 10);
    slab(ctx, 'rgba(0,0,0,0.2)', dx + 10.5, y - 28, 5, 10);
    oval(ctx, '#f0c04c', dx + 15, y - 14, 1.3);
    slab(ctx, '#b5a78f', dx - 5, y - 2, 28, 3, 1);
  }
}

/** Washing on a line, which hangs still or does not. */
export function washing(ctx: Ctx, x: number, y: number, w: number, swing: number, seed: number): void {
  stroke(ctx, 'rgba(50,40,50,0.7)', 0.9, x, y, x + w / 2, y + 4, x + w, y);
  const paint = ['#f6f2e6', '#d9534a', '#4f86a8', '#f0c04c', '#8a6aa8', '#7fae6a'];
  const n = Math.floor(w / 13);
  for (let i = 0; i < n; i++) {
    const cx = x + 7 + i * 13;
    const cy = y + 4 - Math.abs((cx - x) / w - 0.5) * 7;
    const s = swing * (0.7 + hash01(seed + i, 5) * 0.6);
    const c = paint[(seed + i * 2) % paint.length];
    if ((seed + i) % 3 === 0) poly(ctx, c, cx - 4, cy, cx + 4, cy, cx + 4 + s, cy + 13, cx + 0.8 + s, cy + 13, cx, cy + 5, cx - 0.8 + s, cy + 13, cx - 4 + s, cy + 13);
    else poly(ctx, c, cx - 5, cy, cx + 5, cy, cx + 4.5 + s, cy + 10, cx - 4.5 + s, cy + 10);
    poly(ctx, 'rgba(0,0,0,0.13)', cx + 1.5, cy, cx + 5, cy, cx + 4.5 + s, cy + 10, cx + 1.5 + s, cy + 10);
  }
}

/** Little flags across a street. */
export function bunting(ctx: Ctx, x: number, y: number, w: number, drop: number, swing: number): void {
  const n = Math.floor(w / 14);
  const paint = ['#d9443f', '#f0c04c', '#3f7fb0', '#f6f2e6', '#4f9a5a'];
  const dip = (k: number) => y + Math.sin(k * Math.PI) * drop;
  const line: number[] = [];
  for (let i = 0; i <= n; i++) line.push(x + (w * i) / n, dip(i / n));
  stroke(ctx, 'rgba(60,50,60,0.75)', 0.9, ...line);
  for (let i = 0; i < n; i++) {
    const fx = x + (w * (i + 0.5)) / n;
    const fy = dip((i + 0.5) / n);
    poly(ctx, paint[i % paint.length], fx - 4, fy, fx + 4, fy, fx + swing * (1 + (i % 3) * 0.4), fy + 9);
  }
}

export function lamp(ctx: Ctx, x: number, y: number): void {
  under(ctx, x, y, 7);
  slab(ctx, '#2d3338', x - 1.6, y - 78, 3.2, 78);
  slab(ctx, '#4c555c', x - 1.6, y - 78, 1.2, 78);
  slab(ctx, '#2d3338', x - 4, y - 5, 8, 5, 1);
  stroke(ctx, '#2d3338', 1.6, x - 6, y - 70, x + 6, y - 70);
  poly(ctx, '#ffe7a8', x - 4, y - 80, x + 4, y - 80, x + 5.5, y - 92, x - 5.5, y - 92);
  poly(ctx, '#2d3338', x - 7, y - 92, x + 7, y - 92, x, y - 98);
}
