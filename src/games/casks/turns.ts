/**
 * What a place makes of it when the weather changes: a second or two each, once.
 * `age` is how long ago it changed, and everything here is over by `SHOW`.
 */
import { hash01 } from '../engine';
import { CAST, person, strideOf, type Look } from './people';
import { BOOTH } from './harbour';
import { oval, poly, slab, stroke, within, type Ctx } from './pixels';
import { H } from './places';
import type { Weather } from './story';
import { bird } from './weather';

export const SHOW = 1.8;

/** An umbrella for sixteen: `open` is shut, half way, and up. Blown inside out, it is a bowl. */
function big(ctx: Ctx, x: number, y: number, open: 0 | 1 | 2, inside = false): void {
  const [ink, pole] = ['#43202c', '#8a5a3c'];
  slab(ctx, ink, x - 2, y - 20, 5, 34);
  slab(ctx, pole, x - 1, y - 18, 3, 32);
  if (!open) {
    poly(ctx, ink, x - 7, y - 2, x, y - 44, x + 8, y - 2);
    poly(ctx, '#c9453d', x - 5, y - 4, x, y - 40, x + 6, y - 4);
    poly(ctx, '#f0c04c', x, y - 40, x + 2, y - 4, x - 2, y - 4);
    return;
  }
  const w = open === 1 ? 44 : 82;
  const way = inside ? -1 : 1;
  const top = open === 1 ? 32 : 30;
  // Eight panels, and the light on the left of them.
  const edge = [-1, -0.62, -0.22, 0.22, 0.62, 1];
  const rim = (k: number) => y - way * Math.round((1 - k * k) * 6);
  const crown = y - way * top;
  poly(ctx, ink, x - w - 2, y + 2, x - w * 0.78, y - way * top * 0.62, x - w * 0.4, crown + way * 3, x, crown - way * 2, x + w * 0.4, crown + way * 3, x + w * 0.78, y - way * top * 0.62, x + w + 2, y + 2, x + w * 0.6, y - way * 2, x, y - way * 4, x - w * 0.6, y - way * 2);
  const at = (k: number, h: number): [number, number] => [x + k * w * Math.sqrt(1 - h * h * 0.96), rim(k) - way * (top - 6) * h];
  const red = ['#ff8a70', '#e8685a', '#d9534a', '#b83a3c', '#93303a'];
  const gold = ['#ffe8a0', '#f9d56c', '#f0c04c', '#d29c34', '#a5742c'];
  for (let i = 0; i < 5; i++) {
    const [a, b] = [edge[i], edge[i + 1]];
    const pts = [0, 0.35, 0.7, 1].flatMap(h => at(a, h));
    for (const h of [1, 0.7, 0.35, 0]) pts.push(...at(b, h));
    poly(ctx, (i % 2 ? gold : red)[i], ...pts);
  }
  if (!inside) for (let i = 0; i < 5; i++) slab(ctx, (i % 2 ? gold : red)[Math.min(4, i + 1)], x + ((edge[i] + edge[i + 1]) / 2) * w - 9, y - 4, 18, 4);
  slab(ctx, ink, x - 1, crown - (inside ? 0 : 8), 3, 8);
}

/** One umbrella between them all, for as long as it rains, over whoever is the highest. */
export function shelter(ctx: Ctx, x: number, y: number, age: number): void {
  big(ctx, x, y, age < 0.25 ? 0 : age < 0.45 ? 1 : 2);
}
/** And what becomes of it when the wind gets up. */
export function shelterGone(ctx: Ctx, x: number, y: number, age: number): void {
  if (age > SHOW) return;
  if (age < 0.5) big(ctx, x, y - (age > 0.35 ? 22 : age > 0.2 ? 16 : 0), 2, age > 0.2);
  else {
    const k = age - 0.5;
    big(ctx, x + k * 420, y - 26 - k * 150 + Math.sin(k * 9) * 10, 2, Math.floor(k * 6) % 2 === 0);
  }
}

/** A cloth over the drum, with the corners tucked in. */
export function covered(ctx: Ctx, x: number, y: number, age: number): void {
  if (age < 0.3) return;
  if (age < 0.5) {
    // Thrown, and still in the air.
    poly(ctx, '#2b3654', x - 26, y - 24, x - 4, y - 32, x + 22, y - 22, x + 16, y - 8, x - 18, y - 10);
    poly(ctx, '#6f86b0', x - 24, y - 23, x - 4, y - 30, x + 20, y - 21, x + 14, y - 10, x - 16, y - 12);
    return;
  }
  poly(ctx, '#2b3654', x - 18, y - 2, x + 18, y - 2, x + 22, y + 26, x + 12, y + 20, x + 2, y + 28, x - 8, y + 20, x - 22, y + 26);
  poly(ctx, '#5a709a', x - 16, y, x + 16, y, x + 19, y + 22, x + 12, y + 17, x + 2, y + 24, x - 8, y + 17, x - 19, y + 22);
  poly(ctx, '#8aa0c8', x - 16, y, x + 16, y, x + 12, y + 5, x - 14, y + 5);
  poly(ctx, '#3f527a', x + 8, y + 5, x + 16, y, x + 19, y + 22, x + 12, y + 17);
}

/** Crack: a rope comes taut at each end of the banner, and what was on it leaves. */
export function snapped(ctx: Ctx, x0: number, x1: number, y: number, age: number): void {
  if (age > 1.3) return;
  if (age < 0.3) {
    const k = age < 0.12 ? 0.6 : 1;
    for (const [x, d] of [[x0, -1], [x1, 1]] as const) for (const [dx, dy] of [[18, -14], [24, 0], [18, 14]]) stroke(ctx, '#ffffff', 3, x + d * 8, y + dy * 0.4, x + d * (8 + dx * k), y + dy * (0.4 + k));
  }
  for (let i = 0; i < 16; i++) {
    const long = 60 + hash01(i, 33) * 260;
    const x = x0 + (x1 - x0) * hash01(i, 31) + long * age;
    slab(ctx, ['#f0705e', '#f9d56c', '#6fb0c6', '#ffffff'][i % 4], x, y + 8 + hash01(i, 32) * 24 + age * age * 60 - age * 40, Math.floor(age * 9 + i) % 2 ? 4 : 2, Math.floor(age * 9 + i) % 2 ? 2 : 4);
  }
}

/** Whoever has been sitting on a roof all this time, off it. */
export function startled(ctx: Ctx, weather: Weather, x: number, y: number, age: number): void {
  if (age > SHOW) return;
  for (let i = 0; i < 7; i++) {
    const wait = i * 0.07;
    const k = Math.max(0, age - wait);
    const side = i % 2 ? 1 : -1;
    if (!k) continue;
    bird(ctx, weather, x + (i - 3) * 14 + side * k * (60 + i * 14), y - k * (70 + hash01(i, 35) * 60) + k * k * 8, age * 1.6 + i * 0.2);
  }
}

/** The captain, who does not run, getting into her booth before the rain gets to her hat, and the blind going up. */
export function shut(ctx: Ctx, age: number, talking: boolean, her: Look = CAST.captain): void {
  if (age > 0.9) return;
  const { x, w, top, sill } = BOOTH;
  const blind = age < 0.6 ? 1 : age < 0.75 ? 0.55 : 0.2;
  const high = Math.round(((sill - top) * blind) / 2) * 2;
  slab(ctx, '#c9b48c', x + 8, top, w - 16, high);
  for (let y = top + 4; y < top + high; y += 6) slab(ctx, '#8f7a62', x + 8, y, w - 16, 2);
  slab(ctx, '#5c4238', x + 8, top + high - 2, w - 16, 2);
  if (age < 0.6) within(ctx, 0, 0, x + 2, H, () => person(ctx, 1250 + age * 95, 299, her, { face: 1, clock: age, talking, stride: strideOf(her, age * 95), arms: 'up' }));
}

/** Somebody's shirt, on its way to the mainland. */
export function escaped(ctx: Ctx, x: number, y: number, age: number): void {
  if (age < 0.25 || age > SHOW) return;
  const k = age - 0.25;
  const [px, py] = [x + k * 300, y - k * 90 + Math.sin(k * 7) * 16];
  const flap = Math.floor(age * 9) % 2 ? 6 : -4;
  poly(ctx, '#43202c', px - 10, py - 2, px + 10, py - 2, px + 24, py - 8 + flap, px + 26, py - 2 + flap, px + 12, py + 8, px + 14, py + 26, px - 12, py + 26, px - 11, py + 8, px - 26, py - 4 - flap, px - 24, py - 10 - flap);
  poly(ctx, '#e8685a', px - 9, py, px + 9, py, px + 22, py - 6 + flap, px + 23, py - 3 + flap, px + 10, py + 6, px + 12, py + 24, px - 10, py + 24, px - 9, py + 6, px - 23, py - 5 - flap, px - 22, py - 8 - flap);
  poly(ctx, '#ff9a84', px - 9, py, px - 3, py, px - 4, py + 24, px - 10, py + 24, px - 9, py + 6);
}

/** The ferry's flags, which the wind has told to say something else. */
export function signals(ctx: Ctx, t: number, wind: boolean, age: number): void {
  const colors = [['#d9443f', '#fff6e2'], ['#3f6fa0', '#f0c04c'], ['#f0c04c', '#3a3040'], ['#fff6e2', '#3f6fa0'], ['#3f8a5c', '#fff6e2']];
  for (let i = 0; i < 9; i++) {
    const x = 1346 + i * 23;
    const y = 66 + i * 1.2;
    // One after another they go round the line and come to rest on the other side of it.
    const over = wind && age > i * 0.08 && age < i * 0.08 + 0.3;
    const [a, b] = colors[(i + (wind ? 2 : 0)) % 5];
    const lean = Math.round((wind ? 5 + Math.sin(t * 8 + i) * 2 : Math.sin(t * 1.3 + i)) / 2) * 2;
    if (over) {
      slab(ctx, a, x, y - 8, 10, 8);
      slab(ctx, b, x, y - 4, 10, 2);
      continue;
    }
    poly(ctx, a, x, y, x + 12, y, x + 12 + lean, y + 11, x + lean, y + 11);
    if (i % 2) poly(ctx, b, x + 6, y, x + 12, y, x + 12 + lean, y + 11, x + 6 + lean, y + 11);
    else poly(ctx, b, x + lean * 0.4, y + 4, x + 12 + lean * 0.4, y + 4, x + 12 + lean * 0.7, y + 7, x + lean * 0.7, y + 7);
  }
}

/** Somebody's ball, going to look for them. */
export function ballOff(ctx: Ctx, age: number): void {
  if (age > SHOW) return;
  const [x, y] = [470 + age * 290, 308 - Math.abs(Math.sin(age * 5)) * 44];
  oval(ctx, 'rgba(60,40,60,0.28)', x + 2, 312, 12, 3);
  oval(ctx, '#43202c', x, y - 11, 13, 13);
  oval(ctx, '#fff6e2', x, y - 11, 11, 11);
  // Three slices of it, one after another as it goes round.
  const a = Math.floor(age * 10) * 0.7;
  for (const [i, c] of ['#e8685a', '#4f9ac0', '#f0c04c'].entries()) {
    const at = (q: number): [number, number] => [x + Math.cos(q) * 10, y - 11 + Math.sin(q) * 10];
    const from = a + (i * Math.PI * 2) / 3;
    poly(ctx, c, x, y - 11, ...at(from), ...at(from + 0.35), ...at(from + 0.7), ...at(from + 1.05));
  }
  slab(ctx, '#ffffff', x - 6, y - 18, 4, 4);
}

/** Over the whole picture as it changes, in the picture's own units: three or four frames of whatever is on its way in. */
export function arrives(ctx: Ctx, weather: Weather, age: number): void {
  if (age > 0.7) return;
  const step = Math.floor(age * 12);
  if (weather === 'rain') {
    // The front of it, coming down like a shutter.
    const y = age * 760 - 120;
    for (let i = 0; i < 54; i++) {
      const x = i * 12.4 + hash01(i, 41) * 10;
      const top = y + hash01(i, 42) * 90;
      stroke(ctx, i % 3 ? 'rgba(190,212,228,0.8)' : '#eef6fa', 2, x + 7, top - 46, x, top);
    }
  } else if (weather === 'wind') {
    for (let i = 0; i < 26; i++) {
      const x = age * 1500 - 420 + hash01(i, 43) * 420;
      const y = 30 + hash01(i, 44) * 290;
      stroke(ctx, 'rgba(255,255,255,0.75)', 2, x - 60 - hash01(i, 45) * 60, y + 2, x, y);
      if (i % 2) slab(ctx, ['#e8a94e', '#8fc45a', '#d9702c'][i % 3], x + 14, y + ((i + step) % 2) * 4, (i + step) % 2 ? 8 : 4, (i + step) % 2 ? 4 : 8);
    }
  } else if (weather === 'sun') {
    const k = 1 - age / 0.7;
    for (let i = 0; i < 6; i++) {
      const x = -60 + i * 150 + age * 60;
      const w = Math.round((18 + (i % 3) * 16) * k);
      if (w > 1) poly(ctx, 'rgba(255,240,180,0.34)', x + 120, 0, x + 120 + w, 0, x - 60 + w * 2, H, x - 60, H);
    }
  }
}

