/** The whole island from the sea: everywhere he has been all day, small enough to put in a pocket. */
import { hash01 } from '../engine';
import { at, glow, oval, poly, slab, stroke, tone, type Ctx } from './brush';
import { LIGHTS, LINE, lit } from './dusk';
import { PIXEL } from './pixels';

/** Where its lights are, from the middle of its waterline. The first is the one that has been on since 1951. */
const HOUSE = [-52, -99] as const;
const PUB = [-25, -14] as const;
const LAMP = [139, -46] as const;
const LIT: readonly (readonly [x: number, y: number, w: number, h: number])[] = [
  [-56, -98, 4, 4], [-32, -15, 4, 6], [-24, -15, 4, 6], [-16, -15, 4, 6], [-66, -14, 4, 4], [2, -24, 2, 4], [36, -14, 4, 4], [58, -18, 4, 4], [-46, -26, 2, 4], [76, -12, 4, 4], [47, -60, 4, 4], [20, -30, 2, 4]
];

function house(ctx: Ctx, x: number, y: number, w: number, h: number, wall: string, roof: string): void {
  slab(ctx, wall, x, y - h, w, h);
  slab(ctx, tone(wall, -0.24), x, y - h, w * 0.3, h);
  poly(ctx, roof, x - 2, y - h, x + w * 0.2, y - h - 6, x + w * 0.8, y - h - 6, x + w + 2, y - h);
  poly(ctx, tone(roof, 0.26), x + w * 0.5, y - h - 6, x + w * 0.8, y - h - 6, x + w + 2, y - h, x + w * 0.6, y - h);
  slab(ctx, '#46607a', x + w * 0.45, y - h + 3, 3, 4);
}

const WALLS = ['#f0dcc0', '#e8b4a0', '#c8d2c0', '#d8c4dc', '#f2d8a0', '#e4e0d4'];
const ROOFS = ['#b8583f', '#a34c3a', '#7a7494', '#c46a48'];

/** Round the middle of its waterline, in the colours it has at noon. */
function isle(ctx: Ctx): void {
  const [green, deep, pale] = ['#74a852', '#4f8a4a', '#a0c868'];
  // The back of it, and the hill that everything is up.
  poly(ctx, '#7fa88a', -112, 0, -86, -40, -20, -76, 36, -70, 92, -44, 136, -18, 156, 0);
  poly(ctx, deep, -166, 0, -152, -14, -132, -22, -112, -48, -92, -62, -76, -82, -58, -90, -38, -88, -18, -74, 6, -60, 28, -52, 58, -50, 84, -40, 108, -24, 138, -14, 158, 0);
  poly(ctx, green, -140, 0, -120, -20, -96, -42, -76, -60, -64, -80, -54, -90, -38, -88, -18, -74, 6, -60, 28, -52, 58, -50, 84, -40, 108, -24, 138, -14, 158, 0);
  // The side that has the evening.
  poly(ctx, pale, -54, -90, -38, -88, -18, -74, 6, -60, 28, -52, 58, -50, 84, -40, 100, -29, 76, -34, 52, -42, 22, -42, -4, -50, -26, -64, -40, -80);
  poly(ctx, '#b58ab4', -106, -38, -86, -54, -70, -52, -84, -36);
  poly(ctx, '#e2c874', -26, -52, -2, -44, 8, -34, -20, -40);
  for (const [x, y] of [[-20, -48], [-12, -45], [-4, -42]]) stroke(ctx, '#b89a4c', 1, x, y, x + 6, y + 7);
  for (const [x, y] of [[-112, -28], [-96, -30], [-36, -60], [14, -48], [92, -30], [70, -40], [-124, -14], [-8, -58]]) {
    oval(ctx, '#356a44', x, y, 6, 4);
    oval(ctx, '#5a9450', x + 1, y - 1, 4, 2.4);
  }
  // The road up, with every turn he took of it.
  stroke(ctx, '#ecd9a8', 1.8, 8, -26, -14, -34, -2, -44, -34, -52, -20, -62, -48, -72, -40, -82, -50, -90);
  // The flock, which is a cloud with opinions.
  for (let i = 0; i < 7; i++) slab(ctx, '#fffdf0', -84 + i * 5 + hash01(i, 5) * 4, -70 + i * 2.6 + hash01(i, 7) * 5, 3, 2);
  // Where the angels get up in the afternoon.
  slab(ctx, '#f6f0e0', 40, -64, 26, 14);
  slab(ctx, '#d3c8c4', 40, -64, 6, 14);
  poly(ctx, '#5c5672', 38, -64, 44, -70, 62, -70, 68, -64);
  poly(ctx, '#5c5672', 54, -70, 56, -76, 60, -76, 62, -70);
  poly(ctx, '#7a7494', 52, -76, 58, -83, 64, -76);
  slab(ctx, '#46607a', 47, -60, 4, 4);
  // Can MacPuig: nothing in it is straight, and one thing in it is lit.
  poly(ctx, '#3e3654', -68, -89, -70, -106, -62, -113, -54, -106, -44, -108, -42, -88);
  poly(ctx, '#55496e', -58, -89, -59, -105, -54, -106, -44, -108, -42, -88);
  poly(ctx, '#2c2440', -73, -105, -62, -116, -53, -105);
  poly(ctx, '#55496e', -46, -88, -45, -120, -37, -120, -37, -87);
  poly(ctx, '#3e3654', -46, -88, -45, -120, -42, -120, -42, -88);
  poly(ctx, '#2c2440', -48, -119, -40, -136, -34, -119);
  stroke(ctx, '#2c2440', 1, -78, -88, -79, -100, -84, -105);
  stroke(ctx, '#2c2440', 1, -79, -98, -75, -104);
  slab(ctx, '#ffd268', -56, -98, 4, 4);
  // The town, on top of itself.
  for (let row = 2; row >= 0; row--) {
    for (let i = 0; i < 11 - row * 3; i++) {
      const n = i + row * 20;
      const x = -86 + row * 24 + i * 15 + hash01(n, 31) * 3;
      house(ctx, x, -8 - row * 9, 12 + Math.floor(hash01(n, 33) * 2) * 2, 9 + Math.floor(hash01(n, 35) * 3) * 2, WALLS[(i * 5 + row) % 6], ROOFS[(i * 3 + row) % 4]);
    }
  }
  // The pub, which is wider than it is sorry.
  slab(ctx, '#efdfc0', -40, -26, 34, 18);
  for (const [i, w] of [28, 20, 12].entries()) slab(ctx, '#efdfc0', -23 - w / 2, -30 - i * 3, w, 5);
  slab(ctx, '#2f7a58', -40, -18, 34, 10);
  for (const x of [-32, -24, -16]) slab(ctx, '#f2b255', x, -15, 4, 6);
  // The church, and what lives on it now.
  slab(ctx, '#d8c8a4', 11, -46, 12, 34);
  slab(ctx, '#a8987c', 11, -46, 4, 34);
  slab(ctx, '#fff6dc', 15, -38, 6, 6);
  poly(ctx, '#7a7494', 9, -46, 17, -68, 25, -46);
  poly(ctx, '#9a94b0', 17, -68, 25, -46, 18, -46);
  slab(ctx, '#e8dcc0', 23, -26, 20, 16);
  poly(ctx, '#c46a48', 21, -26, 28, -34, 40, -34, 45, -26);
  slab(ctx, '#7c5a3a', 11, -71, 12, 3);
  slab(ctx, '#4a3440', 15, -76, 1, 5);
  slab(ctx, '#ffffff', 13, -82, 8, 6);
  slab(ctx, '#ffffff', 11, -86, 4, 5);
  slab(ctx, '#f0a040', 8, -84, 3, 2);
  slab(ctx, '#8a94a8', 18, -81, 5, 3);
  // The quay.
  slab(ctx, '#c8b89c', -96, -9, 196, 4);
  slab(ctx, '#8c7f78', -96, -5, 196, 6);
  for (let x = -92; x < 98; x += 14) slab(ctx, '#6d6468', x, -5, 2, 6);
  // His beach, and his chair.
  poly(ctx, '#f0dcae', -160, 1, -148, -6, -110, -8, -96, -5, -96, 1);
  slab(ctx, '#d9534a', -128, -11, 4, 5);
  // The light, on its rock.
  poly(ctx, '#6d6872', 118, 1, 124, -8, 134, -13, 146, -12, 156, -5, 164, 1);
  poly(ctx, '#948e94', 134, -13, 146, -12, 156, -5, 164, 1, 146, 1);
  poly(ctx, '#f6f0e4', 133, -12, 135, -42, 143, -42, 145, -12);
  poly(ctx, '#d8483f', 133.6, -20, 134.4, -29, 143.6, -29, 144.4, -20);
  poly(ctx, '#d8483f', 134.6, -34, 135, -42, 143, -42, 143.4, -34);
  slab(ctx, '#3a3448', 132, -44, 14, 2);
  slab(ctx, '#ffe9a0', 136, -50, 6, 6);
  poly(ctx, '#3a3448', 134, -50, 139, -56, 144, -50);
}

/** Whoever has come to see him off, from too far away to say who. */
function crowd(ctx: Ctx, t: number, size: number): void {
  const dot = (color: string, x: number, y: number, w: number, h: number) => slab(ctx, color, x, y, w, h);
  // Everybody's uncle, four high.
  for (const [n, y] of [[5, -15], [4, -20], [3, -25], [1, -30]]) for (let i = 0; i < n; i++) dot(i % 2 ? '#a83a4c' : '#7c2c3c', 58 + (i - n / 2) * 5, y, 4, 5);
  dot('#f0c04c', 56, -33, 3, 3);
  const paint = ['#4f86a8', '#d9695c', '#f0ead8', '#5f9f7c', '#e6b445', '#7d62a0', '#c9453d'];
  for (let i = 0; i < 15; i++) {
    const x = -90 + i * 9 + hash01(i, 61) * 4;
    if (x > 40) continue;
    dot(paint[i % 7], x, -15, 4, 6);
    dot('#eec4a0', x, -18, 4, 3);
    if (size > 0.6 && i % 2) dot('#ffffff', x + (Math.floor(t * 4 + i * 1.3) % 2 ? 4 : -2), -24, 3, 3);
  }
}

let canvas: HTMLCanvasElement | null = null;
let painted = '';
/** Room for it at the largest it is drawn at, in pixels. */
const ROOM = [380, 150] as const;

/** All of it with the middle of its waterline at `x`, in the light of an hour, and with whoever is on the quay. */
export function drawIsle(ctx: Ctx, x: number, size: number, hour: number, t: number, seen: boolean): void {
  const s = Math.round(size * 25) / 25;
  const [w, h] = ROOM;
  if (!canvas) {
    canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = ROOM;
  }
  if (painted !== `${s},${hour}`) {
    painted = `${s},${hour}`;
    const c = canvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, w / 2, h - 4);
    at(c, 0, 0, s, () => isle(c));
    lit(c, LIGHTS[hour].air);
  }
  const left = Math.round(x / PIXEL) - w / 2;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(canvas, left, LINE / PIXEL - h + 4);
  ctx.restore();
  at(ctx, x, LINE, s, () => {
    if (seen) crowd(ctx, t, s);
    if (hour < 3) return;
    const dark = hour > 4;
    LIT.slice(0, 1 + (hour - 2) * 3).forEach(([lx, ly, lw, lh], i) => {
      slab(ctx, i && Math.sin(t * 0.7 + i * 2.4) > 0.97 ? '#c8843c' : '#ffd268', lx, ly, lw, lh);
    });
    if (dark) {
      glow(ctx, HOUSE[0], HOUSE[1], 20, '255,210,104');
      glow(ctx, PUB[0], PUB[1], 30, '255,200,100');
      glow(ctx, LAMP[0], LAMP[1], 22, '255,240,180');
      slab(ctx, '#fffbe0', 136, -50, 6, 6);
    }
  });
  // What of it lies on the water.
  const under = hour ? LIGHTS[hour].sea[hour > 4 ? 3 : 2] : '#3f8f9c';
  for (let j = 0; j < 9; j++) {
    const half = (150 - j * 13) * s;
    const slip = Math.round(Math.sin(t * 1.1 + j * 1.7) * 2) * 2;
    slab(ctx, under, x - half + slip, LINE + 2 + j * 4, half * 2, 2);
  }
  if (hour > 3) for (const [i, [lx, long]] of ([[-54, 4], [-30, 7], [-22, 9], [-14, 7], [38, 4], [60, 5], [78, 4], [139, 10]] as const).entries()) {
    for (let j = 0; j < long; j++) slab(ctx, i === 7 ? '#fff0b8' : '#ffb95c', x + lx * s + Math.round(Math.sin(t * 2 + j * 1.9 + i) * 1.4) * 2, LINE + 4 + j * 5, j % 3 ? 4 : 6, 2);
  }
}
