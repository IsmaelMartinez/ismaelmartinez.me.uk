/** Two more things looked at from closer to: a very small glass, with two people waiting behind it, and a very small slice, with Hamish behind it. */
import { hash01 } from '../engine';
import { oval, poly, slab, stroke, type Ctx } from './brush';
import { mouthAt, stepped } from './figure';
import { inked } from './pixels';
import { H, W } from './places';
import type { Frame } from './render';
import { mix } from './tones';

const INK = '#2a1626';
type Tones = readonly [light: string, mid: string, dark: string, deep: string];
const HIS: Tones = ['#ffd6b4', '#ecae88', '#c07a62', '#85504c'];
const HERS: Tones = ['#ffe6d6', '#eec2ae', '#bd8a90', '#80586c'];
const TAN: Tones = ['#f8c49a', '#e0a076', '#b87658', '#80504c'];
const RUDDY: Tones = ['#ffd0a8', '#f0ac84', '#c67a5e', '#8a4a40'];

const STEPPED = new Map<number, readonly number[]>();
/** A painting that is finished, with every colour of it put on the ladder that the rest of the cast is painted from. */
export const banded = (draw: (c: Ctx) => void) => (c: Ctx): void => {
  draw(c);
  const all = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
  const { data } = all;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    let to = STEPPED.get(key);
    if (!to) STEPPED.set(key, (to = stepped([data[i], data[i + 1], data[i + 2]])));
    data.set(to, i);
  }
  c.putImageData(all, 0, 0);
};
/** A round thing as it is painted here: straight sides with the corners off, `rx` by `ry` about `x`, `y`. */
export function block(c: Ctx, color: string, x: number, y: number, rx: number, ry = rx): void {
  const [a, b] = [Math.round(rx * 0.5), Math.round(ry * 0.5)];
  poly(c, color, x - a, y - ry, x + a, y - ry, x + rx, y - b, x + rx, y + b, x + a, y + ry, x - a, y + ry, x - rx, y + b, x - rx, y - b);
}

/** An eye with somebody behind it, looking `to` one side and `down`, with a lid so far over it. */
function eye(c: Ctx, [, s, d, D]: Tones, x: number, y: number, w: number, h: number, to: number, down: number, lid: number, iris: string): void {
  slab(c, D, x - 2, y - 2, w + 4, h + 3, 2);
  slab(c, '#fffaf2', x, y, w, h);
  slab(c, iris, x + w / 2 - 5 + to, y + down, 10, h - down);
  slab(c, '#1c1220', x + w / 2 - 3 + to, y + down + 2, 6, Math.max(4, h - down - 4));
  slab(c, '#ffffff', x + w / 2 - 4 + to, y + down + 1, 3, 3);
  if (lid) slab(c, d, x - 2, y - 2, w + 4, lid + 2);
  if (lid) slab(c, D, x - 2, y + lid - 1, w + 4, 2);
  slab(c, s, x, y + h, w, 2);
}

/** Gordon, who has never seen anybody look at one for this long. `up` is what his brows do. */
function gordon(c: Ctx, up: number, shut: boolean, follow: number): void {
  const [S, s, d, D] = HIS;
  poly(c, D, -34, 40, 30, 40, 40, 78, -46, 78);
  poly(c, d, -30, 50, 26, 50, 34, 80, -40, 80);
  // His shoulders, and what he calls a vest.
  poly(c, D, -104, 190, -98, 104, -70, 80, -30, 70, 34, 70, 76, 82, 100, 106, 106, 190);
  poly(c, s, -102, 190, -96, 106, -68, 82, -30, 72, 34, 72, 74, 84, 98, 108, 104, 190);
  poly(c, S, -101, 190, -94, 107, -67, 84, -36, 76, -52, 104, -70, 190);
  poly(c, d, 74, 84, 98, 108, 104, 190, 86, 190, 82, 118, 66, 84);
  poly(c, d, -78, 128, -72, 126, -76, 156, -82, 170);
  poly(c, '#fffaf0', -58, 78, -40, 74, -34, 98, 40, 98, 48, 76, 64, 80, 74, 190, -76, 190);
  for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) {
    const [x, y] = [-60 + i * 14 + (j % 2) * 7, 106 + j * 12];
    if (Math.abs(x) < 62 + j) poly(c, i > 5 ? d : s, x, y - 5, x + 5, y, x, y + 5, x - 5, y);
  }
  // Ears, and what is left round them.
  for (const x of [-52, 52]) {
    block(c, D, x, 10, 12, 16);
    block(c, x < 0 ? S : s, x, 10, 9, 13);
    block(c, d, x + (x < 0 ? 2 : -2), 11, 4, 7);
  }
  poly(c, D, -52, -14, -50, -46, -36, -64, 32, -64, 48, -48, 50, -20, 50, 40, 32, 66, -32, 66, -50, 46, -52, 22);
  poly(c, s, -50, -14, -48, -45, -35, -62, 31, -62, 46, -47, 48, -20, 48, 39, 31, 64, -31, 64, -48, 45, -50, 22);
  poly(c, S, -50, -14, -48, -45, -35, -62, 22, -62, 32, -50, 34, -20, 34, 16, 20, 52, -30, 56, -48, 42, -50, 20);
  // Where a halo was for a very long time.
  poly(c, '#fff0dc', -49, -22, -44, -38, -8, -30, 34, -38, 46, -28, 48, -20, 0, -18);
  poly(c, '#fff8ea', -24, -54, 2, -58, 6, -52, -20, -47);
  for (const [x, k] of [[-56, 1], [46, 0]] as const) {
    block(c, '#74402c', x + 6, -8, 8, 13);
    block(c, k ? '#d98a56' : '#b0663c', x + 5, -9, 6, 11);
  }
  // Thursday's beard. Which Thursday, he does not say.
  poly(c, '#b98a7a', -48, 18, -36, 30, -10, 32, 18, 32, 40, 26, 48, 14, 48, 40, 31, 64, -31, 64, -48, 45, -50, 22);
  poly(c, '#d0a48e', -48, 20, -36, 31, -10, 33, 12, 33, 22, 44, 4, 60, -14, 60, -36, 47, -47, 26);
  // Under his eyes, since 1823.
  for (const x of [-34, 8]) {
    poly(c, '#b98a94', x, 10, x + 26, 10, x + 20, 20, x + 6, 20);
    poly(c, s, x + 4, 12, x + 22, 12, x + 18, 16, x + 8, 16);
  }
  for (const x of [-32, 10]) {
    if (shut) stroke(c, D, 3, x, 4, x + 11, 8, x + 22, 4);
    else eye(c, HIS, x, -5, 22, 14, follow, 4, 4, '#5e86a8');
  }
  for (const [x, y] of [[-38, -16 - up], [8, -16 - up * 1.8]]) {
    poly(c, '#6a3422', x, y + 4, x + 14, y - 3, x + 30, y + 3, x + 28, y + 8, x + 14, y + 3, x + 2, y + 9);
    poly(c, '#b0663c', x + 2, y + 4, x + 14, y - 1, x + 26, y + 3, x + 14, y + 2);
  }
  // A nose with some history to it.
  poly(c, D, -8, 4, 6, 4, 14, 24, 8, 32, -12, 32, -17, 24);
  poly(c, '#f0907c', -6, 4, 5, 4, 12, 24, 6, 30, -11, 30, -15, 24);
  poly(c, '#ffc0a8', -6, 6, 1, 6, 0, 18, -10, 23, -13, 20);
  slab(c, '#ec8a74', -44, 24, 14, 6);
  slab(c, '#ec8a74', 26, 24, 14, 6);
  // Holding his breath.
  stroke(c, '#7c4040', 4, -14, 46, -2, 43, 14, 46);
  slab(c, '#e8b4a0', -6, 50, 14, 3);
}

/** Remei, with her halo up out of the way and an egg in her hair, who made him have it. */
function remei(c: Ctx, shut: boolean, follow: number, biting: boolean): void {
  const [S, s, d, D] = HERS;
  // Hair with weather in it.
  const nest: readonly (readonly [number, number, number])[] = [[-46, -30, 22], [-52, 0, 18], [-46, 28, 14], [46, -30, 22], [54, -2, 18], [48, 28, 14], [-26, -58, 22], [4, -66, 22], [32, -56, 20], [0, -40, 26]];
  for (const [x, y, r] of nest) block(c, '#5a4858', x + 2, y + 2, r + 2);
  for (const [x, y, r] of nest) block(c, '#8c7680', x, y, r);
  for (const [x, y, r] of nest) {
    stroke(c, '#c8b6b8', 3, x - r * 0.7, y, x - r * 0.4, y - r * 0.6, x + r * 0.2, y - r * 0.7);
    stroke(c, '#5a4858', 2, x - r * 0.1, y + r * 0.4, x + r * 0.5, y + r * 0.2, x + r * 0.6, y - r * 0.4);
  }
  for (const [x0, y0, x1, y1] of [[-60, -44, -78, -58], [-12, -84, -20, -100], [24, -80, 34, -96], [66, -24, 82, -32]]) stroke(c, '#8c7680', 3, x0, y0, (x0 + x1) / 2 + 3, y0 - 4, x1, y1);
  // Laid by somebody who has not come back for it.
  oval(c, '#5e7c90', 32, -72, 13, 16);
  oval(c, '#93b4c4', 31, -73, 11, 14);
  oval(c, '#d6ecf2', 28, -77, 6, 8);
  poly(c, D, -26, 40, 24, 40, 30, 76, -34, 76);
  poly(c, s, -22, 48, 20, 48, 26, 78, -30, 78);
  // A nightdress with a collar.
  poly(c, '#5a6e92', -92, 190, -88, 104, -62, 80, -26, 72, 26, 72, 62, 82, 86, 106, 92, 190);
  poly(c, '#a9c0d6', -90, 190, -86, 106, -60, 82, -26, 74, 26, 74, 60, 84, 84, 108, 90, 190);
  poly(c, '#dceaf2', -88, 170, -84, 107, -59, 84, -36, 78, -46, 104, -58, 170);
  poly(c, '#7f98ba', 60, 84, 84, 108, 90, 190, 58, 190, 62, 130, 44, 86);
  for (const [x, y, w] of [[-30, 112, 10], [6, 118, 9], [34, 108, 8]]) {
    poly(c, '#7f98ba', x, y, x + 4, y - 4, x + w, 190, x, 190);
    poly(c, '#dceaf2', x - 3, y + 6, x, y, x, 190, x - 6, 190);
  }
  poly(c, '#fffaf0', -36, 72, -4, 90, 28, 72, 40, 82, 22, 102, -4, 94, -30, 102, -46, 82);
  poly(c, '#d3cbdc', 4, 90, 28, 72, 40, 82, 22, 102);
  poly(c, D, -42, -22, -34, -36, 32, -36, 42, -22, 43, 34, 24, 58, -26, 58, -43, 36);
  poly(c, s, -40, -22, -33, -34, 31, -34, 40, -22, 41, 33, 23, 56, -25, 56, -41, 35);
  poly(c, S, -40, -20, -33, -30, 18, -30, 28, -16, 28, 30, 14, 50, -22, 50, -40, 32);
  for (const x of [-30, 8]) {
    poly(c, '#b49ab8', x, 12, x + 24, 12, x + 18, 21, x + 6, 21);
    if (shut) stroke(c, D, 3, x, 4, x + 11, 8, x + 22, 4);
    else eye(c, HERS, x, -5, 22, 14, follow, 4, 5, '#6a7c5c');
  }
  // Brows that have been told about it before.
  poly(c, '#6a5260', -34, -14, -10, -18, -9, -14, -32, -10);
  poly(c, '#6a5260', 10, -18, 33, -14, 31, -10, 9, -14);
  poly(c, d, -4, 6, 6, 6, 11, 22, 4, 28, -9, 27, -10, 22);
  poly(c, '#ffc0ae', -4, 6, 3, 6, 5, 20, 0, 25, -8, 24, -8, 21);
  slab(c, '#f2b0a6', -36, 24, 13, 5);
  slab(c, '#f2b0a6', 24, 24, 12, 5);
  if (biting) {
    stroke(c, '#96505a', 3, -12, 40, 0, 38, 14, 40);
    slab(c, '#fffaf0', -4, 40, 8, 4);
  } else stroke(c, '#96505a', 3, -10, 41, 2, 39, 14, 42);
  // Her halo, which works.
  poly(c, '#8a5426', -52, -40, -40, -50, 0, -56, 40, -50, 52, -40, 40, -30, 0, -24, -40, -30);
  poly(c, '#f0b83c', -50, -40, -38, -48, 0, -54, 38, -48, 50, -40, 38, -32, 0, -26, -38, -32);
  poly(c, '#fff3b0', -48, -40, -38, -46, 0, -52, 38, -46, 40, -43, 0, -46, -36, -41);
  poly(c, '#6e5a68', -36, -40, 0, -44, 36, -40, 0, -34);
}

/** The loft, from as near as this, and as dark as they like it. */
function loft(ctx: Ctx, t: number, still: boolean): void {
  slab(ctx, '#2e1a22', 0, 0, W, H);
  for (let i = 0; i < 6; i++) {
    const [x, y] = [i * 132 - 6 + (i % 2) * 8, 118];
    oval(ctx, '#1e1018', x, y, 66, 74);
    oval(ctx, '#5a3a34', x, y, 60, 68);
    oval(ctx, '#3e2426', x + 2, y + 2, 52, 60);
    for (const dx of [-34, -12, 12, 34]) slab(ctx, '#2e1a20', x + dx, y - 50 + Math.abs(dx) * 0.5, 2, 100 - Math.abs(dx));
    slab(ctx, '#523028', x - 32, y - 44, 18, 84);
  }
  for (let i = 0; i < 9; i++) poly(ctx, i % 2 ? '#3c2420' : '#4a2c26', i * 76 - 20, 0, i * 76 + 50, 0, i * 76 + 46, 22, i * 76 - 18, 22);
  slab(ctx, '#1e1018', 0, 22, W, 4);
  // As much as there is room for of a wing each.
  for (const [x, way] of [[0, 1], [W, -1]]) for (let i = 0; i < 6; i++) {
    const p = (color: string, ...pts: number[]) => poly(ctx, color, ...pts.map((v, j) => (j % 2 ? v : x + v * way)));
    const [x1, y1] = [78 - i * 13, 236 + i * 26];
    p('#5e4c70', -6, 118 + i * 12, 14, 112 + i * 14, x1 + 3, y1 - 12, x1 + 2, y1 + 4, x1 - 8, y1 + 10, -6, 186 + i * 26);
    p(i % 2 ? '#d6ccdf' : '#efe8f2', -6, 120 + i * 12, 13, 115 + i * 14, x1, y1 - 11, x1 - 1, y1 + 2, x1 - 8, y1 + 7, -6, 180 + i * 26);
    // Three planes to each: the side that the light comes along, the vane, and what the next one keeps the light off.
    p('#ffffff', -6, 122 + i * 12, 12, 117 + i * 14, x1 - 2, y1 - 11, x1 - 5, y1 - 6, 10, 128 + i * 15, -6, 136 + i * 14);
    p('#a797ba', -6, 160 + i * 22, x1 - 22, y1 - 22, x1 - 1, y1 - 4, x1 - 1, y1 + 2, x1 - 8, y1 + 7, -6, 180 + i * 26);
    p('#8a7a9e', -6, 146 + i * 18, 12, 140 + i * 18, x1 - 6, y1 - 5, x1 - 7, y1 - 2, 10, 144 + i * 18, -6, 150 + i * 18);
    if (i % 2) p('#5e4c70', x1 - 20, y1 - 2, x1 - 10, y1 - 9, x1 - 16, y1 + 6);
  }
  // What light there is comes in low and has been through a good deal of whisky.
  poly(ctx, 'rgba(255,206,120,0.16)', 0, 40, 0, 250, W, H, W, 210);
  poly(ctx, 'rgba(255,226,150,0.14)', 0, 90, 0, 190, W, 330, W, 250);
  for (let i = 0; i < 16; i++) {
    const k = still ? hash01(i, 5) : (hash01(i, 5) + t * 0.02) % 1;
    slab(ctx, '#ffe2a0', hash01(i, 7) * W, 60 + k * 260, 2, 2);
  }
}

/** The whole of it: seen from the side, from over the top, and going round. */
function thimble(c: Ctx, age: number): void {
  if (age > 1.3 && age < 2.8) {
    // From up here it is a ring, with a small round disappointment in it.
    const ring = (color: string, w: number, h: number, y = -12) => poly(c, color, -w, y - h * 0.4, -w * 0.5, y - h, w * 0.5, y - h, w, y - h * 0.4, w, y + h * 0.4, w * 0.5, y + h, -w * 0.5, y + h, -w, y + h * 0.4);
    ring(INK, 25, 21);
    ring('#b4ccd6', 22, 18);
    poly(c, '#f4fcff', -22, -19, -11, -30, 11, -30, 4, -24, -12, -22, -16, -8, -22, -5);
    ring('#8a5426', 16, 12, -9);
    ring('#e89a34', 14, 10, -8);
    poly(c, '#ffc45a', -14, -12, -7, -18, 7, -18, 10, -12, -2, 0, -10, 0);
    // It looks back.
    slab(c, '#7a4424', -5, -11, 2, 3);
    slab(c, '#7a4424', 2, -11, 2, 3);
    stroke(c, '#7a4424', 2, -4, -5, -1, -6, 3, -5);
    slab(c, '#ffffff', -14, -22, 9, 3);
    return;
  }
  const n = age >= 2.8 ? Math.floor(age * 5) % 4 : 0;
  poly(c, INK, -19, -46, 19, -46, 13, 6, -13, 6);
  poly(c, '#b4ccd6', -17, -44, 17, -44, 11, 4, -11, 4);
  poly(c, '#e8f4f6', -17, -44, 4, -44, 2, 4, -11, 4);
  poly(c, '#a8602c', -14, -24, 14, -24, 9, 0, -9, 0);
  poly(c, '#e89a34', -13, -23, 6, -23, 3, -1, -9, -1);
  poly(c, '#ffd47a', -13, -23, 13, -23, 12, -19, -12, -19);
  slab(c, '#ffffff', [-12, -5, 4, 10][n], -40, 3, 36);
  slab(c, '#ffffff', -17, -46, 34, 2);
  if (n === 2) {
    // A thumb mark. Not his.
    slab(c, '#f6fcff', -7, -38, 6, 8, 2);
    slab(c, '#b4ccd6', -5, -36, 2, 4);
  }
}

/** Whether it is the glass that is being looked at. */
export const peers = (f: Pick<Frame, 'story' | 'line'>): boolean => f.story.place === 'still' && f.line?.key === 'drink.pause';
/** Held up to what light there is, by two fingers out of ten, with the other eight ready. */
export function glass(ctx: Ctx, f: Frame, t: number): void {
  const age = f.still ? 0 : (f.line?.age ?? 0);
  loft(ctx, t, f.still);
  const over = age > 1.3 && age < 2.8;
  const lean = f.still ? 0 : over ? 3 : 0;
  const breath = f.still ? 0 : Math.round(Math.sin(t * 1.7));
  const blink = (n: number) => !f.still && Math.sin(t * 1.3 + n) > 0.985;
  inked(ctx, 'glass gordon', (blink(0) ? 1 : 0) + (over ? 2 : 0), 150 + lean * 2, 176 + breath, [110, 74, 112, 186], banded(c => gordon(c, over ? 4 : 0, blink(0), over ? 6 : 5)));
  inked(ctx, 'glass remei', (blink(2) ? 1 : 0) + (over ? 2 : 0), 490 - lean * 2, 180 - breath, [96, 106, 96, 190], banded(c => remei(c, blink(2), over ? -6 : -5, over)));
  // It gives a good deal more light than it has whisky in it, and all of it on two noses.
  for (const [x, y, way] of [[154 + lean * 2, 192 + breath, 1], [488 - lean * 2, 196 - breath, -1]] as const) {
    const p = (color: string, ...q: number[]) => poly(ctx, color, ...q.map((v, i) => (i % 2 ? y + v : x + v * way)));
    p('rgba(255,178,62,0.62)', -8, -6, 4, -8, 12, 4, 10, 14, 0, 16, -6, 8);
    p('rgba(255,232,150,0.8)', 2, -4, 8, 2, 8, 8, 2, 8);
    p('rgba(255,178,62,0.3)', 16, -2, 36, -8, 42, 8, 34, 24, 16, 22);
  }
  const up = f.still ? 0 : over ? 8 : Math.round(Math.sin(t * 2.1)) * 2;
  const shape = over ? 1 : age >= 2.8 ? 2 + (Math.floor(age * 5) % 4) : 0;
  inked(ctx, 'glass hand', shape, 320, 214 + up, [60, 52, 112, 150], banded(c => {
    const [S, s, d, D] = TAN;
    // His sleeve with a crease in it, a cuff, and the back of his hand, which has corners.
    poly(c, '#7a3f26', 4, 150, 14, 104, 80, 84, 112, 150);
    poly(c, '#d9863a', 7, 150, 17, 106, 78, 87, 109, 150);
    poly(c, '#ffb868', 7, 150, 17, 106, 42, 99, 30, 150);
    poly(c, '#a85c2c', 78, 87, 109, 150, 84, 150, 64, 91);
    poly(c, '#a85c2c', 40, 122, 66, 108, 60, 122, 46, 132);
    poly(c, '#8c7c86', 8, 92, 72, 70, 81, 86, 14, 107);
    poly(c, '#fff6e2', 11, 93, 71, 73, 77, 84, 16, 103);
    poly(c, '#cfc3c6', 50, 80, 71, 73, 77, 84, 56, 90);
    poly(c, D, -18, 22, 6, 8, 40, 4, 66, 18, 78, 42, 76, 72, 60, 80, 18, 94, -4, 72, -14, 50);
    poly(c, s, -15, 23, 7, 11, 39, 7, 63, 20, 75, 43, 73, 70, 58, 77, 19, 91, -1, 70, -11, 49);
    poly(c, S, -15, 23, 7, 11, 39, 7, 56, 16, 34, 22, 24, 44, 14, 66, -2, 66, -11, 49);
    poly(c, d, 75, 43, 73, 70, 58, 77, 19, 91, 12, 84, 44, 74, 62, 60, 66, 34);
    poly(c, d, 6, 40, 14, 36, 12, 58, 4, 66);
    // Three with nothing to do, folded over twice, a knuckle and a nail to each.
    for (const [y, l] of [[16, 46], [37, 44], [57, 37]] as const) {
      poly(c, D, 24, y + 4, 34, y - 3, 24 + l, y - 1, 31 + l, y + 7, 28 + l, y + 18, 34, y + 21, 25, y + 14);
      poly(c, s, 27, y + 5, 35, y, 23 + l, y + 2, 28 + l, y + 8, 26 + l, y + 15, 35, y + 18, 28, y + 13);
      poly(c, S, 27, y + 5, 35, y, 23 + l, y + 2, 21 + l, y + 6, 38, y + 7, 30, y + 11);
      poly(c, d, 35, y + 18, 26 + l, y + 15, 28 + l, y + 10, 40, y + 13);
      poly(c, d, 24 + l * 0.52, y + 4, 27 + l * 0.52, y + 4, 28 + l * 0.52, y + 12, 25 + l * 0.52, y + 12);
      slab(c, '#ffe9d4', 17 + l, y + 1, 7, 3);
      poly(c, '#ffe0d0', 27, y + 7, 33, y + 5, 33, y + 12, 28, y + 12);
    }
    if (!over) thimble(c, age);
    // A thumb on the one side of it and a finger on the other, joint by joint.
    poly(c, D, -30, 52, -36, 30, -28, 6, -20, -14, -12, -21, -3, -18, -3, -6, -12, 12, -10, 28, -4, 44, -12, 60);
    poly(c, s, -28, 50, -33, 30, -25, 7, -18, -12, -11, -18, -6, -16, -6, -7, -15, 11, -13, 29, -8, 44, -14, 55);
    poly(c, S, -28, 50, -33, 30, -25, 7, -18, -12, -11, -18, -10, -10, -21, 10, -24, 30, -20, 48);
    poly(c, d, -25, 8, -16, 12, -17, 16, -26, 12);
    poly(c, '#ffe9d4', -17, -11, -11, -17, -8, -15, -9, -8, -14, -3);
    poly(c, D, 34, 30, 27, 4, 19, -14, 11, -21, 4, -18, 4, -6, 12, 10, 14, 28);
    poly(c, s, 31, 28, 24, 5, 17, -12, 10, -18, 7, -16, 7, -7, 15, 9, 17, 28);
    poly(c, S, 17, 28, 15, 9, 7, -7, 7, -16, 10, -18, 14, -8, 20, 8, 23, 28);
    poly(c, d, 16, 9, 23, 6, 24, 10, 17, 13);
    if (over) thimble(c, age);
  }));
}

// ------------------------------------------------------------------ Hamish

/** A mouth in a beard, going down at the ends, however it has to. */
function lip(c: Ctx, open: 0 | 1 | 2, gone: boolean, wobble: number): void {
  if (open) {
    poly(c, INK, -30, 44, -22, 34, 24, 34, 32, 44, 24, 52 + open * 6, -22, 52 + open * 6);
    poly(c, '#6a1c30', -26, 44, -20, 36, 22, 36, 28, 44, 20, 50 + open * 6, -18, 50 + open * 6);
    slab(c, '#fff6ea', -18, 36, 38, 6);
    slab(c, '#e2706a', -10, 47 + open * 4, 24, 6);
    return;
  }
  if (!gone) {
    stroke(c, '#7a2c28', 4, -20, 46, 2, 44, 22, 46);
    return;
  }
  // It has got as far as his chin.
  stroke(c, '#7a2c28', 4, -26, 52, -14, 43, 4, 40, 20, 43, 30, 52);
  poly(c, '#8a3a3c', -19 + wobble, 50, -8, 46, 16, 46, 25 + wobble, 50, 18 + wobble, 60, -10 + wobble, 60);
  poly(c, '#f08c86', -16 + wobble, 50, -7, 47, 15, 47, 22 + wobble, 50, 16 + wobble, 57, -9 + wobble, 57);
  slab(c, '#ffc4b8', -8 + wobble, 49, 12, 3);
}

/** A great deal of Hamish. */
function hamish(c: Ctx, open: 0 | 1 | 2, shut: boolean, moved: number, chew: number, wobble: number, down: number): void {
  const [S, s, d, D] = RUDDY;
  // A shirt that a marquee would be proud of.
  poly(c, '#6d496d', -190, 200, -178, 124, -140, 88, -64, 64, 68, 64, 142, 90, 180, 126, 190, 200);
  poly(c, '#dbdbdb', -188, 200, -176, 126, -138, 90, -62, 66, 66, 66, 140, 92, 178, 128, 188, 200);
  // Light down the near shoulder, and none at all down the other.
  poly(c, '#fffaf0', -186, 186, -174, 127, -137, 92, -84, 74, -100, 96, -132, 108, -146, 140, -150, 190);
  poly(c, '#b6b6b6', 188, 200, 178, 128, 140, 92, 100, 78, 112, 104, 104, 140, 118, 164, 112, 200);
  poly(c, '#926d92', 188, 200, 178, 128, 156, 106, 150, 132, 158, 160, 150, 200);
  // Where the sleeves have been let in, and what the cloth does about it.
  for (const [tone, ...at] of [
    ['#926d92', -134, 104, -128, 106, -122, 146, -128, 200, -134, 200, -130, 148],
    ['#b6b6b6', -122, 118, -92, 132, -78, 154, -98, 142, -122, 130],
    ['#b6b6b6', -124, 156, -96, 166, -84, 188, -104, 178, -126, 172],
    ['#fffaf0', -90, 126, -72, 146, -66, 166, -78, 156, -92, 136],
    ['#6d496d', 122, 108, 128, 106, 128, 150, 134, 200, 128, 200, 121, 150],
    ['#926d92', 118, 120, 92, 136, 80, 160, 98, 146, 120, 134],
    ['#b6b6b6', -170, 144, -152, 156, -146, 172, -160, 162, -172, 156]
  ] as const) poly(c, tone, ...at);
  // Open at the neck in all weathers, as anybody can see who can see past the beard.
  poly(c, '#6d496d', -52, 70, -20, 150, 2, 176, 24, 150, 56, 70);
  poly(c, d, -46, 70, -16, 146, 2, 168, 20, 146, 50, 70);
  poly(c, '#a5543c', -20, 124, -6, 134, 2, 156, 10, 136, 24, 124, 12, 146, 2, 164, -10, 146);
  poly(c, '#6d496d', -74, 66, -50, 66, -16, 140, -34, 156, -84, 92);
  poly(c, '#fffaf0', -72, 68, -54, 68, -20, 140, -34, 150, -80, 92);
  poly(c, '#dbdbdb', -54, 68, -20, 140, -34, 150, -44, 118);
  poly(c, '#6d496d', 54, 66, 78, 66, 88, 94, 38, 156, 20, 140);
  poly(c, '#b6b6b6', 58, 68, 76, 68, 84, 93, 38, 150, 24, 140);
  // Ears, and the wool over them.
  // He is turned to it, so there is one of them, showing whole, and what there is of the other is behind his cheek.
  poly(c, D, -72, -8, -58, -14, -46, -8, -44, 10, -50, 24, -62, 26, -70, 16);
  poly(c, S, -69, -6, -58, -11, -49, -6, -47, 9, -52, 20, -62, 22, -67, 14);
  poly(c, d, -61, -4, -52, -4, -51, 8, -56, 14, -58, 6);
  poly(c, D, -50, -30, 68, -30, 70, -12, 66, 4, 72, 16, 68, 32, 50, 60, -50, 60, -50, 30);
  poly(c, s, -47, -30, 65, -30, 67, -12, 63, 4, 69, 16, 65, 30, 48, 58, -48, 58, -47, 26);
  poly(c, S, -47, -30, 24, -30, 28, 10, 20, 40, -40, 44, -47, 26);
  poly(c, d, -47, -30, 65, -30, 65, -22, -47, -20);
  // The side of it that the hair comes down, the far side, and two hollows for his eyes to be sad in.
  poly(c, s, -47, -24, -38, -22, -34, -2, -38, 20, -47, 24);
  poly(c, d, 65, -24, 66, -12, 62, 4, 68, 16, 62, 26, 54, 16, 52, 2, 58, -14);
  for (const [x, tone] of [[-32, s], [26, d]] as const) poly(c, tone, x, -13, x + (x < 0 ? 36 : 28), -13, x + (x < 0 ? 38 : 30), 6, x + 26, 13, x + 6, 13, x - 2, 4);
  // The beard goes all the way round and has never been asked to stop. It is made of locks, and each of them comes to a point.
  const beard = [-72, 4, -60, 16, -42, 26, -20, 28, 0, 22, 20, 28, 42, 26, 60, 16, 72, 4, 80, 34, 74, 48, 76, 66, 64, 78, 64, 94, 48, 100, 44, 116, 28, 116, 18, 132, 4, 122, -10, 136, -20, 120, -36, 122, -42, 104, -58, 102, -60, 84, -74, 74, -70, 54, -80, 36];
  poly(c, '#7a3222', ...beard.map((v, i) => v + (i % 2 ? 2 : Math.sign(v) * 2)));
  poly(c, '#c9642c', ...beard);
  poly(c, '#8f3a24', 72, 4, 80, 34, 74, 48, 76, 66, 64, 78, 64, 94, 48, 100, 44, 116, 28, 116, 40, 92, 48, 64, 58, 40, 62, 16);
  poly(c, '#e8854a', -72, 8, -60, 19, -42, 29, -30, 30, -38, 54, -36, 84, -44, 100, -58, 100, -60, 82, -73, 73, -69, 54, -78, 36);
  // A dark side to each and a lit one, all of them hanging from the chin.
  for (const [x, y, w, l, far] of [[-66, 34, 14, 34, 0], [-54, 60, 14, 34, 0], [-38, 46, 14, 40, 0], [-38, 84, 16, 34, 0], [-18, 62, 16, 38, 0], [-16, 96, 16, 36, 0], [4, 72, 16, 36, 1], [8, 98, 14, 30, 1], [24, 56, 14, 38, 1], [30, 88, 14, 26, 1], [46, 40, 13, 34, 1], [50, 70, 12, 24, 1]] as const) {
    poly(c, far ? '#8f3a24' : '#b0502a', x, y, x + w, y + l * 0.2, x + w * 0.9, y + l * 0.6, x + w * 0.4, y + l, x + w * 0.5, y + l * 0.5);
    poly(c, far ? '#e07c3e' : '#ffae6a', x, y, x + w * 0.44, y + l * 0.44, x + w * 0.36, y + l * 0.92, x - w * 0.14, y + l * 0.5);
  }
  // Cheeks: as much of them as shows, and one of them has a slice in it.
  c.save();
  c.translate(13, 0);
  const [far, low] = [-55 - chew * 3, 28 + chew * 2];
  poly(c, '#f0907c', far, 18, -50, 11, -36, 12, -29, 19, -34, low, -50, low);
  poly(c, '#ffb49c', far + 2, 18, -49, 13, -40, 13, -44, 20, -54, 21);
  poly(c, '#dc7c68', 30, 18, 36, 12, 46, 11, 51, 18, 45, 28, 34, 28);
  lip(c, open, moved > 0.5, wobble);
  // What is over the mouth goes with the mouth.
  const tash = chew ? 2 : 0;
  poly(c, '#7a3222', -46, 40 + tash, -30, 26, -4, 24, 4, 24, 28, 26, 40, 38 + tash, 24, 40, 6, 35, -26, 40);
  poly(c, '#ef9450', -43, 38 + tash, -29, 28, -4, 26, 0, 33, -26, 37);
  poly(c, '#c9642c', 4, 26, 27, 28, 37, 36 + tash, 24, 37, 4, 33);
  c.restore();
  // Eyes that have been to a great many weddings.
  for (const [x, w] of [[-28, 28], [32, 21]]) {
    if (shut) stroke(c, D, 4, x, 2, x + w / 2, 7, x + w, 2);
    else eye(c, RUDDY, x, -8, w, 17, down ? 4 : 0, down ? 6 : 3, 0, '#4a86b8');
    // Filling up.
    if (moved > 0.4) {
      slab(c, '#bfe6f6', x + 1, 5, w - 2, 5);
      slab(c, '#ffffff', x + 3, 5, 6, 2);
    }
  }
  for (const [x, way] of [[-15, 1], [42, -1]]) {
    // They meet in the middle, once it is sad, and go up there.
    const lift = moved * 9;
    const p = (color: string, inset: number) => poly(c, color, x - 20 * way, -14 + lift * 0.4 + inset, x, -22 - lift * 0.3 + inset, x + 20 * way, -18 - lift + inset, x + 20 * way, -11 - lift - inset, x, -13 - lift * 0.3 - inset, x - 18 * way, -7 + lift * 0.4 - inset);
    p('#7a3222', 0);
    p('#d9743a', 1.5);
  }
  poly(c, D, 10, -4, 25, -4, 42, 20, 38, 30, 28, 34, 6, 33, -3, 24, 4, 14);
  poly(c, '#ee8c74', 12, -2, 24, -2, 39, 20, 36, 28, 27, 31, 7, 30, 0, 23, 7, 14);
  poly(c, '#ffc2a4', 12, -2, 21, -2, 30, 16, 27, 22, 16, 20, 9, 16);
  poly(c, '#ffe6d2', 20, 8, 25, 10, 28, 16, 22, 17);
  poly(c, '#c25c50', 27, 31, 36, 28, 39, 20, 31, 24, 18, 27, 20, 31);
  // The bonnet, the check round it, and the feather it has been in a wind with.
  poly(c, '#24405f', -90, -44, -90, -70, -66, -92, 66, -92, 96, -68, 96, -44, 66, -32, -62, -32);
  poly(c, '#35607f', -88, -45, -88, -69, -65, -90, 44, -90, 62, -64, 60, -42, -60, -36);
  poly(c, '#5c86a6', -84, -48, -84, -68, -63, -87, 4, -87, -14, -74, -50, -64, -66, -46);
  slab(c, INK, -68, -40, 136, 15);
  for (let i = 0; i < 17; i++) {
    slab(c, i % 2 ? '#fffaf0' : '#d9443f', -66 + i * 8, -38, 8, 6);
    slab(c, i % 2 ? '#a83036' : '#d8cfd0', -66 + i * 8, -32, 8, 5);
  }
  // Wool, cut by somebody with other things to do.
  poly(c, INK, -11, -94, -12, -101, -6, -108, 3, -110, 13, -107, 18, -99, 16, -90, 8, -85, -4, -86);
  poly(c, '#8a2430', -9, -95, -10, -100, -5, -106, 3, -108, 12, -105, 16, -99, 14, -91, 8, -87, -3, -88);
  poly(c, '#d9443f', -9, -95, -10, -100, -5, -106, 3, -108, 9, -105, 11, -98, 6, -91, -2, -91);
  poly(c, '#ff9a84', -8, -98, -4, -105, 3, -106, 4, -102, -2, -97);
  for (const [x, y] of [[4, -98], [-3, -93], [9, -101], [7, -93]]) slab(c, '#8a2430', x, y, 4, 2);
  // The daylight is all on the one side of him: the bonnet, the bridge of his nose and the beard have the other half in shade, with corners.
  c.save();
  c.globalCompositeOperation = 'source-atop';
  poly(c, 'rgba(66,22,66,0.3)', 34, -92, 100, -66, 100, -40, 78, 0, 90, 60, 196, 120, 196, 204, 96, 204, 44, 150, 6, 140, 16, 92, 4, 60, 22, 34, 41, 22, 32, 8, 44, -14, 30, -26, 42, -40);
  c.restore();
}

/** As thin as it comes, the size of a stamp, between a finger and a thumb that open gates. */
function pinch(c: Ctx, full: boolean): void {
  const [S, s, d, D] = RUDDY;
  // The arm it is on, and a sleeve rolled as far as it would go.
  poly(c, '#6d496d', 60, 156, 66, 104, 126, 78, 168, 92, 188, 176, 190, 260, 96, 260);
  poly(c, '#dbdbdb', 63, 154, 69, 106, 126, 81, 166, 95, 185, 176, 187, 260, 99, 260);
  poly(c, '#fffaf0', 69, 106, 126, 81, 138, 85, 78, 114, 76, 138, 112, 260, 99, 260, 63, 154);
  poly(c, '#926d92', 78, 120, 142, 90, 146, 94, 82, 126);
  poly(c, '#b6b6b6', 152, 96, 166, 95, 185, 176, 187, 260, 148, 260, 156, 190, 142, 126);
  poly(c, '#926d92', 92, 160, 126, 148, 144, 160, 122, 158, 98, 172);
  poly(c, '#926d92', 104, 206, 134, 192, 150, 200, 128, 202, 108, 216);
  // The back of the hand has corners, and each of them has a knuckle on it.
  poly(c, D, -8, 34, 20, 10, 66, 2, 104, 18, 124, 44, 126, 78, 74, 110, 26, 98, -4, 62);
  poly(c, s, -5, 35, 21, 13, 66, 5, 102, 21, 121, 45, 122, 76, 74, 106, 28, 95, -1, 61);
  poly(c, S, -5, 35, 21, 13, 66, 5, 88, 14, 74, 28, 40, 36, 30, 56, 6, 58);
  poly(c, d, 121, 45, 122, 76, 74, 106, 54, 101, 92, 82, 104, 54);
  // A tendon or two, for the gates.
  poly(c, d, 84, 22, 102, 34, 108, 44, 92, 34);
  poly(c, S, 78, 20, 92, 30, 98, 42, 84, 30);
  // The little one, straight out, as it was shown how at a wedding.
  poly(c, D, 44, 102, 34, 84, 6, 84, -20, 92, -44, 88, -50, 94, -44, 102, -18, 106, 8, 102, 30, 110);
  poly(c, s, 42, 99, 33, 87, 6, 87, -20, 95, -43, 91, -46, 95, -42, 99, -18, 103, 8, 99, 30, 107);
  poly(c, S, 33, 87, 6, 87, -20, 95, -43, 91, -45, 94, -20, 98, 6, 91, 30, 92);
  poly(c, d, 4, 88, 8, 88, 9, 100, 5, 101);
  poly(c, '#ffe6d2', -44, 92, -34, 94, -36, 97, -43, 97);
  for (const [y, l] of [[32, 66], [56, 62]]) {
    // Folded over twice: a joint, the length of it, and the end.
    poly(c, D, 38, y, 34 + l - 8, y, 34 + l, y + 7, 34 + l - 4, y + 23, 40, y + 24, 30, y + 14);
    poly(c, s, 40, y + 3, 34 + l - 10, y + 3, 34 + l - 3, y + 8, 34 + l - 7, y + 20, 41, y + 21, 34, y + 13);
    poly(c, S, 40, y + 3, 34 + l - 10, y + 3, 34 + l - 14, y + 11, 44, y + 12, 34, y + 13);
    poly(c, d, 41, y + 21, 34 + l - 7, y + 20, 34 + l - 5, y + 14, 50, y + 17);
    slab(c, D, 34 + Math.round(l * 0.5), y + 8, 3, 12);
    slab(c, '#ffe6d2', 34 + l - 22, y + 4, 8, 3);
  }
  if (full) {
    // One can see through it, and there is a lamp of it on his thumb.
    poly(c, INK, -48, -42, -30, -50, -6, -46, 6, -22, 0, 4, -20, 10, -40, 0, -52, -20);
    poly(c, '#ffe2c8', -46, -40, -30, -47, -8, -43, 3, -22, -2, 2, -20, 7, -38, -2, -49, -20);
    poly(c, '#e2584c', -41, -36, -28, -41, -12, -37, -3, -21, -8, -3, -20, 1, -34, -7, -43, -20);
    poly(c, '#ff9a80', -41, -36, -28, -41, -20, -39, -26, -20, -36, -10, -43, -20);
    poly(c, '#ffc8a8', -38, -33, -30, -37, -25, -35, -32, -24, -39, -22);
    stroke(c, '#ffe2c8', 2, -34, -14, -24, -20, -16, -14, -8, -20);
    stroke(c, '#ffe2c8', 2, -24, -20, -20, -34);
  }
  poly(c, D, -26, 6, -14, -8, 4, -8, 32, 8, 44, 24, 30, 40, 2, 26, -22, 18);
  poly(c, S, -23, 6, -13, -5, 3, -5, 30, 10, 38, 22, 28, 34, 2, 21, -20, 14);
  slab(c, '#ffe6d2', -20, 0, 11, 8, 2);
  poly(c, D, -20, 46, -30, 26, -24, 14, -12, 16, 16, 44, 20, 62, -2, 62);
  poly(c, s, -17, 45, -27, 26, -23, 17, -13, 19, 13, 45, 16, 58, -2, 58);
}

/** A ham at the back of a picture, as pale as `far` makes it. */
export function hung(ctx: Ctx, x: number, y: number, c: string, far = 0): void {
  const soft = (tone: string) => (far ? mix(tone, '#d8c8a8', far) : tone);
  // Hung by the thin end, with the light on one side of it and the best of it cut open.
  slab(ctx, soft('#8a7c6c'), x - 1, 0, 3, Math.max(0, y + 30));
  poly(ctx, soft('#8a5038'), x - 6, y + 26, x + 8, y + 26, x + 9, y + 58, x + 22, y + 82, x + 34, y + 116, x + 32, y + 144, x + 16, y + 162, x - 10, y + 164, x - 30, y + 146, x - 34, y + 118, x - 24, y + 86, x - 9, y + 58);
  poly(ctx, soft(c), x - 6, y + 26, x + 6, y + 26, x + 6, y + 60, x + 18, y + 84, x + 28, y + 116, x + 24, y + 142, x + 10, y + 158, x - 10, y + 160, x - 28, y + 144, x - 32, y + 118, x - 22, y + 86, x - 8, y + 60);
  poly(ctx, soft('#e6b888'), x - 4, y + 40, x + 1, y + 40, x, y + 64, x - 4, y + 92, x - 10, y + 120, x - 26, y + 128, x - 29, y + 116, x - 19, y + 88, x - 6, y + 62);
  poly(ctx, soft('#f0dcb4'), x - 7, y + 24, x + 8, y + 24, x + 8, y + 38, x - 7, y + 38);
  poly(ctx, soft('#f0dcb4'), x - 16, y + 128, x + 8, y + 122, x + 20, y + 134, x + 12, y + 152, x - 10, y + 154, x - 20, y + 142);
  poly(ctx, soft('#d8705e'), x - 11, y + 132, x + 6, y + 127, x + 14, y + 136, x + 8, y + 147, x - 8, y + 149, x - 14, y + 141);
}

const EATS = 1.5;
const GOES = 2.7;
/** A tear with corners to it: narrow above, and the light in it. */
function tear(ctx: Ctx, x: number, y: number, big: number): void {
  const at = (...p: number[]) => p.map((v, i) => (i % 2 ? y : x) + v * big);
  poly(ctx, '#3f7fae', ...at(0, -9, 7, 3, 5, 9, -5, 9, -7, 3));
  poly(ctx, '#8fd2ee', ...at(-1, -6, 4, 3, 3, 7, -4, 7, -5, 3));
  slab(ctx, '#ffffff', x - 3, y + 1, 3, 4);
}

/** It is awful wee, and then it is not. */
export function huge(ctx: Ctx, f: Frame, t: number, talking: boolean): void {
  const age = f.still ? 9 : (f.line?.age ?? 9);
  // The shop, by its own daylight, some way behind him.
  slab(ctx, '#d8c8a8', 0, 0, W, H);
  slab(ctx, '#c4b698', 0, 0, W, 34);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) slab(ctx, (i + j) % 2 ? '#e2d4b6' : '#d0bf9e', i * 76 - 30 + (j % 2) * 38, 152 + j * 30, 72, 27);
  for (const [x, c] of [[36, '#c98a58'], [118, '#bd7e50'], [540, '#c98a58'], [612, '#b87a4c']] as const) {
    hung(ctx, x, 0, c);
  }
  poly(ctx, 'rgba(255,244,196,0.34)', 40, 0, 300, 0, 470, H, 150, H);
  poly(ctx, 'rgba(255,250,220,0.3)', 130, 0, 240, 0, 390, H, 230, H);
  const moved = age < GOES ? 0 : Math.min(1, (age - GOES) / 0.5);
  const open = talking && (age < 1 || age > GOES + 0.7) ? mouthAt({ clock: f.clock, talking: true }) : age > EATS - 0.35 && age < EATS ? 2 : 0;
  const chew = !f.still && age > EATS && age < GOES ? Math.floor(age * 6) % 2 : 0;
  const wobble = f.still || moved < 1 ? 0 : (Math.floor(t * 9) % 2) * 2 - 1;
  const step = Math.round(moved * 4) / 4;
  const shut = age > EATS && age < GOES - 0.4;
  const breath = f.still ? 0 : Math.round(Math.sin(t * 1.9));
  inked(ctx, 'huge hamish', open + chew * 3 + (wobble + 1) * 6 + step * 100 + (shut ? 1000 : 0) + (age < EATS ? 2000 : 0), 320, 196 + breath, [194, 112, 194, 204], banded(c => hamish(c, open, shut, step, chew, wobble, age < EATS ? 1 : 0)));
  // It goes down the one cheek, and is not the last of them.
  if (moved > 0.9) {
    const k = f.still ? 0.4 : (t * 0.45) % 1;
    const y = Math.round((206 + Math.min(1, k * 1.6) * 36) / 2) * 2;
    tear(ctx, 300 - Math.round(k * 4) * 2, y, 1);
    // One has got as far as the beard, where it is not alone, and thinks about it.
    const hang = f.still ? 0.6 : (t * 0.45 + 0.5) % 1;
    for (const [x, at] of [[282, 262], [298, 280], [274, 290]]) slab(ctx, '#e8fbff', x, at, 4, 4);
    tear(ctx, 304, 322 + (hang > 0.8 ? Math.round((hang - 0.8) * 90) * 2 : 0), hang > 0.35 ? 1.3 : 0.8);
  }
  // Up to look at, in, and away again.
  const k = age < 0.95 ? 0 : age < EATS ? (age - 0.95) / (EATS - 0.95) : 1;
  // First to the eye, since it is as thin as that.
  const up = Math.min(1, age / 0.3);
  const away = Math.min(1, Math.max(0, (age - EATS) / 0.5));
  if (away < 1) inked(ctx, 'huge hand', away > 0 ? 1 : 0, Math.round((422 - up * 30 - k * 46 + away * 90) / 2) * 2, Math.round((226 - up * 8 + k * 26 + away * 150) / 2) * 2, [54, 54, 190, 262], banded(c => pinch(c, away === 0)));
}
