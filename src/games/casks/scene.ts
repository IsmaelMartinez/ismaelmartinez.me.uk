/**
 * The two places as they stand still: the sky, the land and what is built on
 * it, baked once for each weather. House style: flat shapes with a light side
 * and a dark side, and texture as a few marks put there on purpose.
 */
import { hash01 } from '../engine';
import { H, W, type Place } from './places';
import type { Weather } from './story';

export type Ctx = CanvasRenderingContext2D;

export function poly(ctx: Ctx, color: string, ...pts: number[]): void {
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

interface Light {
  sky: [string, string];
  sea: [string, string];
  far: string;
  hill: [string, string];
  sand: [string, string, string];
  stone: [string, string, string];
  cloud: [string, string] | null;
}

const LIGHT: Record<Weather, Light> = {
  sun: { sky: ['#3f9fdc', '#c9ecf5'], sea: ['#2a86b8', '#5fc0c9'], far: '#7fa9b8', hill: ['#79b356', '#4c8a47'], sand: ['#f3dca2', '#dcbd7c', '#b8955a'], stone: ['#d6c8ae', '#b6a78c', '#857a68'], cloud: null },
  rain: { sky: ['#55677a', '#97a8b1'], sea: ['#3e5d70', '#5f8290'], far: '#6b7f8a', hill: ['#5c8559', '#3d6349'], sand: ['#b9a67f', '#9c8a68', '#776a52'], stone: ['#9b9a94', '#7d7c79', '#5a5a5c'], cloud: ['#74848f', '#4d5c69'] },
  wind: { sky: ['#6b93b8', '#dfe3d6'], sea: ['#2f6f93', '#6aa6b1'], far: '#7b98a6', hill: ['#7aa356', '#4f7c48'], sand: ['#dcc691', '#c2a971', '#977f55'], stone: ['#c0b6a2', '#a09684', '#726a5e'], cloud: ['#f1efe4', '#b9c4c9'] },
  fog: { sky: ['#b9c5c8', '#d8dfdd'], sea: ['#8ea6ab', '#a9bcbd'], far: '#aebcbe', hill: ['#92a88f', '#7b957f'], sand: ['#cfc3a3', '#b7aa8a', '#94896f'], stone: ['#b3b1a8', '#96948d', '#6f6e6b'], cloud: null }
};

const HORIZON = 172;

function heavens(ctx: Ctx, l: Light, weather: Weather): void {
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON);
  g.addColorStop(0, l.sky[0]);
  g.addColorStop(1, l.sky[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, HORIZON + 40);
  if (weather === 'sun') {
    oval(ctx, 'rgba(255,244,190,0.35)', 248, 46, 42);
    oval(ctx, '#fff3b8', 248, 46, 24);
  }
  if (!l.cloud) return;
  const [light, dark] = l.cloud;
  for (let i = 0; i < 7; i++) {
    const x = i * 105 - 20 + hash01(i, 3) * 50;
    const y = 18 + hash01(i, 5) * 48;
    const w = 46 + hash01(i, 7) * 34;
    if (weather === 'wind') {
      oval(ctx, dark, x + 5, y + 5, w, 8, -0.06);
      oval(ctx, light, x, y, w, 7, -0.06);
    } else {
      oval(ctx, dark, x, y + 8, w * 1.2, 21);
      oval(ctx, light, x - 8, y - 2, w * 0.95, 15);
    }
  }
}

function sea(ctx: Ctx, l: Light, bottom: number): void {
  const g = ctx.createLinearGradient(0, HORIZON, 0, bottom);
  g.addColorStop(0, l.sea[0]);
  g.addColorStop(1, l.sea[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, HORIZON, W, bottom - HORIZON);
}

/** Can MacPuig, small and crooked on its hill: chapter one is on its way there. */
function house(ctx: Ctx, x: number, y: number): void {
  poly(ctx, '#4b4456', x - 26, y, x - 26, y - 34, x + 20, y - 34, x + 20, y);
  poly(ctx, '#665c70', x - 26, y, x - 26, y - 34, x - 4, y - 34, x - 4, y);
  poly(ctx, '#2f2b3a', x - 31, y - 32, x - 15, y - 54, x + 2, y - 32);
  poly(ctx, '#3a3546', x - 2, y - 32, x + 10, y - 46, x + 25, y - 32);
  poly(ctx, '#5a5165', x + 14, y, x + 12, y - 58, x + 26, y - 60, x + 28, y);
  poly(ctx, '#2f2b3a', x + 8, y - 57, x + 18, y - 80, x + 31, y - 60);
  for (const [wx, wy] of [[-20, -25], [-10, -25], [-20, -12], [4, -24], [18, -46]]) slab(ctx, '#ffd76e', x + wx, y + wy, 5, 7, 1);
}

function thistle(ctx: Ctx, x: number, y: number): void {
  stroke(ctx, '#3f7046', 3, x, y, x - 2, y - 44);
  stroke(ctx, '#3f7046', 2.5, x - 1, y - 22, x + 13, y - 38);
  for (const [dy, s] of [[-4, 1], [-16, 0.8]]) {
    poly(ctx, '#4f8a52', x, y + dy, x - 18 * s, y + dy - 9, x - 11 * s, y + dy - 10, x - 14 * s, y + dy - 17, x - 5, y + dy - 10);
    poly(ctx, '#3a6a42', x, y + dy, x + 18 * s, y + dy - 8, x + 11 * s, y + dy - 10, x + 15 * s, y + dy - 17, x + 5, y + dy - 10);
  }
  for (const [fx, fy, r] of [[x - 2, y - 50, 7], [x + 14, y - 42, 5]]) {
    for (let i = -2; i <= 2; i++) stroke(ctx, i < 0 ? '#c77be0' : '#9a4fc0', 2.2, fx, fy, fx + i * r * 0.5, fy - r * 1.7);
    oval(ctx, '#4f8a52', fx, fy + 2, r, r * 0.85);
    oval(ctx, '#6aa663', fx - r * 0.3, fy + 1, r * 0.5, r * 0.55);
  }
}

function beach(ctx: Ctx, l: Light): void {
  poly(ctx, l.far, 0, HORIZON, 30, 160, 74, 156, 110, 164, 150, HORIZON);
  sea(ctx, l, 236);
  // The hill, with its dark side away from the light.
  poly(ctx, l.hill[1], 318, 236, 372, 190, 430, 160, 480, 122, 540, 96, 640, 82, 640, 300, 330, 262);
  poly(ctx, l.hill[0], 318, 236, 372, 190, 430, 160, 480, 122, 512, 108, 498, 160, 470, 208, 480, 262, 330, 262);
  house(ctx, 590, 90);
  for (let i = 0; i < 15; i++) {
    const x = 385 + hash01(i, 11) * 240;
    const y = 180 + hash01(i, 13) * 62;
    stroke(ctx, i % 2 ? l.hill[1] : l.hill[0], 2, x - 4, y, x - 2, y - 6, x, y, x + 3, y - 5);
  }
  // The path, and up it goes.
  poly(ctx, l.sand[1], 500, 272, 560, 226, 606, 200, 582, 178, 546, 160, 566, 136, 596, 108, 602, 108, 578, 138, 566, 158, 606, 174, 634, 202, 598, 232, 580, 274);
  poly(ctx, l.sand[2], 580, 274, 598, 232, 634, 202, 606, 174, 602, 176, 624, 202, 588, 230, 566, 274);
  // Sand, wet where the sea has just been.
  poly(ctx, l.sand[2], 0, 224, 130, 229, 250, 227, 340, 236, 420, 250, 640, 258, 640, H, 0, H);
  poly(ctx, l.sand[1], 0, 236, 130, 240, 250, 238, 340, 246, 420, 254, 640, 262, 640, H, 0, H);
  poly(ctx, l.sand[0], 0, 254, 150, 256, 300, 254, 430, 262, 640, 272, 640, H, 0, H);
  for (let i = 0; i < 34; i++) {
    const x = hash01(i, 17) * W;
    const y = 278 + hash01(i, 19) * 78;
    stroke(ctx, l.sand[1], 2, x, y, x + 5 + hash01(i, 23) * 9, y + 1);
  }
  // What the sea has given back: a branch, a shell, a star.
  stroke(ctx, l.sand[2], 7, 24, 300, 78, 292, 104, 296);
  stroke(ctx, '#8b7a63', 5, 24, 298, 78, 290, 104, 294);
  stroke(ctx, '#8b7a63', 3, 66, 291, 76, 278);
  oval(ctx, '#f7ece0', 404, 334, 6, 5);
  for (const dx of [-3, 0, 3]) stroke(ctx, '#cbaea0', 1, 404, 338, 404 + dx, 330);
  thistle(ctx, 468, 258);
}

function windowPane(ctx: Ctx, x: number, y: number, w: number, h: number, lit: boolean): void {
  slab(ctx, '#5b4636', x - 3, y - 3, w + 6, h + 6, 2);
  slab(ctx, lit ? '#ffcf6b' : '#8fb4c0', x, y, w, h);
  poly(ctx, lit ? '#ffe29b' : '#b4d2d8', x, y, x + w * 0.7, y, x, y + h * 0.7);
  stroke(ctx, '#5b4636', 2.5, x + w / 2, y, x + w / 2, y + h);
  stroke(ctx, '#5b4636', 2.5, x, y + h / 2, x + w, y + h / 2);
}

/** The Drookit Donkey: a Scottish gable, a Catalan door and a very wet sign. */
function pubFront(ctx: Ctx): void {
  const wall = '#efe3cc';
  const shade = '#cdbd9f';
  poly(ctx, shade, 0, 300, 0, 60, 214, 60, 214, 300);
  poly(ctx, wall, 0, 300, 0, 60, 192, 60, 192, 300);
  // Crow steps up the gable.
  for (let i = 0; i < 4; i++) {
    slab(ctx, shade, 0, 60 - i * 15, 214 - i * 36, 16);
    slab(ctx, wall, 0, 60 - i * 15, 192 - i * 36, 16);
    slab(ctx, '#8d7f6c', 0, 58 - i * 15, 217 - i * 36, 4);
  }
  for (let i = 0; i < 12; i++) slab(ctx, '#dccdb0', 6 + hash01(i, 29) * 170, 76 + hash01(i, 31) * 206, 10 + hash01(i, 37) * 9, 5, 2);
  for (let i = 0; i < 8; i++) slab(ctx, i % 2 ? '#a99880' : '#94846e', 198, 62 + i * 30, 17, 28, 2);
  windowPane(ctx, 78, 92, 42, 44, true);
  windowPane(ctx, 152, 186, 34, 42, true);
  slab(ctx, '#a94f3d', 146, 236, 46, 9, 2);
  for (let i = 0; i < 5; i++) oval(ctx, i % 2 ? '#e0524a' : '#f2a03c', 152 + i * 9, 233, 5, 4);
  // The door, round-headed, with a stone arch about it.
  ctx.fillStyle = '#a08f77';
  ctx.beginPath();
  ctx.roundRect(58, 164, 88, 136, [42, 42, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#1f5a4c';
  ctx.beginPath();
  ctx.roundRect(67, 174, 70, 126, [34, 34, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#2d7763';
  ctx.beginPath();
  ctx.roundRect(67, 174, 33, 126, [34, 0, 0, 0]);
  ctx.fill();
  for (const x of [84, 101, 119]) stroke(ctx, '#17463b', 1.5, x, 180, x, 298);
  slab(ctx, '#f6efd9', 84, 206, 36, 28, 2);
  for (const y of [212, 218, 224]) stroke(ctx, '#7a5a4a', 1.6, 89, y, 115 - (y - 212), y);
  oval(ctx, '#f0c04c', 128, 246, 3.5);
  slab(ctx, '#8d7f6c', 54, 298, 98, 7, 2);
  // The sign hangs out over the quay, and drips.
  stroke(ctx, '#38322d', 4, 192, 98, 250, 98);
  stroke(ctx, '#38322d', 2, 192, 118, 222, 98);
  stroke(ctx, '#38322d', 2, 214, 98, 214, 106);
  stroke(ctx, '#38322d', 2, 244, 98, 244, 106);
  slab(ctx, '#38322d', 204, 105, 50, 48, 4);
  slab(ctx, '#3f7fa0', 207, 108, 44, 42, 2);
  const donkey = '#e6e0d4';
  slab(ctx, donkey, 214, 126, 23, 11, 4);
  poly(ctx, donkey, 230, 130, 238, 116, 246, 121, 246, 126, 238, 126, 236, 134);
  poly(ctx, donkey, 238, 119, 234, 109, 240, 117);
  poly(ctx, donkey, 240, 118, 241, 108, 243, 118);
  for (const x of [216, 221, 230, 234]) stroke(ctx, donkey, 2.5, x, 135, x, 145);
  for (const [x, y] of [[212, 113], [223, 117], [229, 111], [212, 142], [242, 138], [226, 146]]) stroke(ctx, '#a9d8ea', 1.6, x, y, x - 1, y + 4);
}

function crate(ctx: Ctx): void {
  poly(ctx, '#8a6238', 146, 272, 208, 272, 204, 300, 150, 300);
  poly(ctx, '#ab7d49', 146, 272, 180, 272, 180, 300, 150, 300);
  for (let i = 0; i < 9; i++) {
    const x = 153 + (i % 5) * 12 + (i > 4 ? 6 : 0);
    const y = i > 4 ? 261 : 270;
    oval(ctx, '#c4362c', x, y, 7.5, 7);
    oval(ctx, '#ea5f49', x - 2, y - 2, 4, 3.4);
    stroke(ctx, '#3f7f3f', 1.8, x - 2, y - 6, x + 3, y - 7);
  }
  stroke(ctx, '#6d4b29', 2, 148, 283, 207, 283);
}

function ferry(ctx: Ctx): void {
  poly(ctx, '#8d2f34', 404, 172, 640, 166, 640, 210, 424, 210);
  poly(ctx, '#b8433f', 404, 172, 640, 166, 640, 178, 410, 184);
  poly(ctx, '#e9e4d6', 438, 170, 446, 132, 640, 128, 640, 167);
  poly(ctx, '#c5c1b5', 438, 170, 440, 161, 640, 157, 640, 167);
  poly(ctx, '#f6f2e6', 486, 130, 492, 104, 580, 102, 584, 128);
  for (let i = 0; i < 6; i++) oval(ctx, '#37566a', 464 + i * 30, 146, 6.5);
  for (let i = 0; i < 6; i++) oval(ctx, '#6d93a6', 462 + i * 30, 144, 3);
  for (let i = 0; i < 4; i++) slab(ctx, '#4d7488', 498 + i * 20, 108, 14, 11, 2);
  poly(ctx, '#e8b23f', 600, 128, 604, 88, 626, 88, 630, 128);
  poly(ctx, '#c08a28', 616, 128, 616, 88, 626, 88, 630, 128);
  slab(ctx, '#33302f', 602, 84, 26, 9, 2);
  // Mended, and mended again.
  slab(ctx, '#a5703f', 452, 186, 24, 14, 1);
  for (const [x, y] of [[455, 189], [473, 189], [455, 197], [473, 197]]) oval(ctx, '#4e3620', x, y, 1.2);
  stroke(ctx, '#e9e4d6', 3, 420, 192, 444, 191);
}

function harbour(ctx: Ctx, l: Light, weather: Weather): void {
  poly(ctx, l.hill[1], 190, HORIZON + 4, 250, 134, 320, 110, 392, 128, 470, 96, 560, 118, 640, 92, 640, HORIZON + 8);
  poly(ctx, l.hill[0], 190, HORIZON + 4, 250, 134, 320, 110, 344, 116, 306, 150, 300, HORIZON + 4);
  // The village, one colour to a house.
  const paint = ['#f0d9a4', '#e79a86', '#a9cbd0', '#f4efe2', '#d8b06f', '#b9cf9c'];
  for (let i = 0; i < 7; i++) {
    const x = 262 + i * 24;
    const y = 166 - hash01(i, 41) * 9;
    slab(ctx, paint[i % paint.length], x, y - 18, 21, 26);
    slab(ctx, 'rgba(40,40,60,0.2)', x + 14, y - 18, 7, 26);
    poly(ctx, '#6d5a55', x - 2, y - 17, x + 10, y - 29, x + 23, y - 17);
    slab(ctx, '#4a4a55', x + 5, y - 11, 5, 6);
  }
  sea(ctx, l, 236);
  ferry(ctx);
  // The quay, in big stones.
  slab(ctx, l.stone[2], 200, 222, 440, 24);
  for (let i = 0; i < 12; i++) stroke(ctx, l.stone[1], 2, 214 + i * 38, 228, 214 + i * 38, 244);
  poly(ctx, l.stone[1], 0, 240, W, 236, W, H, 0, H);
  poly(ctx, l.stone[0], 0, 262, W, 256, W, H, 0, H);
  for (let r = 0; r < 4; r++) {
    const y = 276 + r * r * 5 + r * 14;
    stroke(ctx, l.stone[1], 2, 0, y + 2, W, y);
    for (let i = 0; i < 9; i++) stroke(ctx, l.stone[1], 2, i * 80 + (r % 2) * 40 - (i - 4) * 4, y, i * 80 + (r % 2) * 40 + (i - 4) * 5, y + 14 + r * 10);
  }
  if (weather === 'rain') {
    for (const [x, y, w] of [[250, 338, 46], [470, 328, 34], [90, 344, 30], [600, 346, 28]]) {
      oval(ctx, l.sea[0], x, y, w, 6);
      oval(ctx, l.sky[1], x - 6, y - 1, w * 0.6, 2);
    }
  }
  pubFront(ctx);
  crate(ctx);
  // The way back to the beach.
  stroke(ctx, '#6d4b29', 5, 26, 346, 26, 288);
  poly(ctx, '#9b6f3e', 46, 282, 12, 282, 2, 292, 12, 302, 46, 302);
  poly(ctx, '#bd8b52', 46, 282, 12, 282, 2, 292, 46, 292);
  oval(ctx, '#ffd76e', 20, 292, 3.5);
  stroke(ctx, '#ffffff', 1.8, 28, 295, 32, 292, 36, 295, 40, 292);
  // The sign with the fares, and the booth.
  stroke(ctx, '#5a4430', 5, 425, 262, 425, 222);
  slab(ctx, '#3a2d22', 396, 190, 58, 40, 3);
  slab(ctx, '#f6efd9', 399, 193, 52, 34, 2);
  ctx.fillStyle = '#7a2f2f';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('£10', 425, 209);
  stroke(ctx, '#7a5a4a', 1.5, 406, 216, 444, 216);
  stroke(ctx, '#7a5a4a', 1.5, 411, 221, 439, 221);
  slab(ctx, '#27617a', 544, 176, 86, 122, 2);
  slab(ctx, '#35809c', 544, 176, 42, 122, 2);
  for (const x of [558, 572, 601, 615]) stroke(ctx, '#1f5067', 1.5, x, 250, x, 296);
  slab(ctx, '#1b4152', 553, 196, 68, 44, 2);
  slab(ctx, weather === 'rain' ? '#ffd98a' : '#5c7f8b', 556, 199, 62, 38);
  slab(ctx, '#e8dfc9', 548, 240, 78, 7, 2);
  poly(ctx, '#c9453d', 538, 178, 548, 158, 626, 158, 636, 178);
  for (let i = 0; i < 4; i++) poly(ctx, '#f6efd9', 550 + i * 25, 178, 555 + i * 23, 158, 566 + i * 21, 158, 562 + i * 25, 178);
}

export function paintPlace(ctx: Ctx, place: Place, weather: Weather): void {
  const l = LIGHT[weather];
  heavens(ctx, l, weather);
  if (place === 'beach') beach(ctx, l);
  else harbour(ctx, l, weather);
}
