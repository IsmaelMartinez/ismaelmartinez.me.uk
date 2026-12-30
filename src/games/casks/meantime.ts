/** The house on the hill for whoever only looks in: what the words speak of, from as close by as it takes. */
import { dot, glow, oval, poly, slab, stroke, tone, words, type Ctx } from './brush';
import { feast } from './elders';
import { FERRAN, MORAG } from './hosts';
import { board, boards, CANDLELIGHT, clockCase, hands, house, light, near, night, once, pendulum, wallpaper, web } from './inside';
import type { LineKey } from './lines/en';
import { CAST, drawBliss, drawDog, drawHat, drawPaco, person } from './people';
import { H, W } from './places';
import { PIXEL } from './pixels';
import type { Frame } from './render';
import { signed } from './signs';
import type { Speaker } from './story';
import { picture } from './tones';

type Says = (who: Speaker) => boolean;
/** Where the words go over a picture of its own. */
const WORDS: Partial<Record<LineKey, { x: number; y: number; below?: boolean }>> = {
  'mean.back': { x: 548, y: 196 }, 'mean.lay': { x: 404, y: 14, below: true }, 'mean.dream': { x: 156, y: 26, below: true }, 'mean.hall': { x: 462, y: 268, below: true }
};
export const elsewhere = (line: LineKey | null): { x: number; y: number; below?: boolean } | null => (line && WORDS[line]) ?? null;

function shell(c: Ctx): void {
  const wood = '#6a4452';
  wallpaper(c);
  slab(c, '#93758e', 0, 0, W, 8);
  slab(c, '#5a405e', 0, 6, W, 2);
  for (let x = 2; x < W; x += 12) slab(c, '#93758e', x, 8, 6, 4);
  slab(c, wood, 0, 212, W, 48);
  for (let x = -14; x < W; x += 52) {
    slab(c, tone(wood, -0.14), x, 222, 42, 24);
    slab(c, tone(wood, -0.42), x, 222, 42, 2);
    slab(c, tone(wood, 0.2), x + 2, 244, 40, 2);
  }
  board(c, tone(wood, 0.08), 0, 210, W, 6, 25);
  board(c, wood, 0, 250, W, 10, 27);
  boards(c, '#7a4c4e', W, 260, [12, 16, 20, 24, 30], 9);
  slab(c, 'rgba(30,14,44,0.4)', 0, 260, W, 6);
}

const IRON = { k: '#33283f', K: '#6d6484', h: '#a9a0bd', b: '#b9812f', B: '#f0c04c', s: '#8f98a4', S: '#d9e2e6', r: '#c9453d', R: '#ff8a6c', d: '#1a1220' };
/** The front door from as near as the mat, and the hooks beside it. */
function hall(c: Ctx): void {
  shell(c);
  const oak = '#7a3f3c';
  slab(c, 'rgba(30,14,44,0.4)', 256, 34, 10, 226);
  slab(c, '#4a2c3a', 52, 22, 206, 240);
  slab(c, '#9a6a58', 52, 22, 206, 4);
  slab(c, '#9a6a58', 52, 22, 4, 240);
  slab(c, '#2a1826', 68, 38, 174, 224);
  for (let i = 0; i < 6; i++) {
    const x = 72 + i * 28;
    slab(c, tone(oak, i % 2 ? 0.05 : -0.05), x, 42, 26, 218);
    slab(c, tone(oak, 0.2), x, 42, 2, 218);
    slab(c, tone(oak, -0.46), x + 26, 42, 2, 218);
  }
  // The bar, the bolts and everything there has ever been a sale of.
  board(c, '#a5744a', 60, 54, 190, 14, 61);
  for (const x of [82, 212]) {
    slab(c, IRON.k, x, 50, 16, 26, 2);
    slab(c, IRON.K, x + 2, 52, 4, 20);
  }
  for (const [y, from] of [[84, 160], [146, 176], [240, 150]] as const) {
    slab(c, IRON.k, from, y, 92, 12);
    slab(c, IRON.s, from + 2, y + 2, 88, 6);
    slab(c, IRON.S, from + 2, y + 2, 88, 2);
    slab(c, IRON.K, from + 14, y - 4, 6, 18);
    slab(c, IRON.k, 238, y - 4, 12, 20);
  }
  slab(c, IRON.k, 176, 106, 54, 6);
  picture(c, '..SSSSSS.. .Ss....sS. .S......S. .S......S. BBBBBBBBBB BbbbddbbbB BbbbddbbbB BbbbbdbbbB BbbbbdbbbB .bbbbbbbb.', IRON, 194, 104);
  picture(c, 'kkkkkkkkkkkkkkkk khhhhhhhhhhhhhKk khKKKKKKKKKKKKKk khKKddKKKKKKKKKk khKKddKKKBBKKKKk khKKKdKKBbbBKKKk khKKKKKKKBBKKKKk kkkkkkkkkbkkkkkk .........bb..... .........b......', IRON, 196, 168);
  picture(c, '.....KK..... ..K.KhhK.K.. ...KhhhhK... .KhhKddKhhK. KhhKdBBdKhhK KhhKdBBdKhhK .KhhKddKhhK. ...KhhhhK... ..K.KhhK.K.. .....KK.....', IRON, 104, 150);
  for (let i = 0; i < 13; i++) slab(c, i % 2 ? IRON.S : IRON.s, 104 + i * 5, 116 + Math.round(Math.sin((i / 12) * Math.PI) * 7) * 2, 6, i % 2 ? 2 : 6);
  picture(c, 'KKKKKKKKKKKK KhhhKKKKhhhK KKKKKKKKKKKK .....SSSS... .....S..S... ....BBBBBB.. ....BbddbB.. ....BbbdbB.. .....bbbb...', IRON, 120, 196);
  picture(c, 'RRRRRR RrBBrr RrBbrr rrrrrr', IRON, 206, 212);
  picture(c, '.KKKKK. KhKKKKk KKKddKk KKKddKk KKKKdKk .kkkkk.', IRON, 92, 98);
  poly(c, '#3a2436', 58, 292, 254, 292, 276, 338, 36, 338);
  poly(c, '#a5744a', 62, 290, 250, 290, 270, 332, 42, 332);
  poly(c, '#7a5238', 72, 296, 240, 296, 254, 326, 58, 326);
  // Four hooks, and nobody has ever been let out in what hangs on three of them.
  board(c, '#8a5a50', 340, 92, 240, 12, 29);
  for (const x of [372, 448, 502, 556]) {
    slab(c, '#7a4c2c', x, 96, 6, 14);
    slab(c, '#f0c04c', x, 96, 4, 12);
    slab(c, '#f0c04c', x - 4, 108, 10, 4);
  }
  for (const [x, cloth, long] of [[448, '#4f7a68', 116], [502, '#a8503c', 96], [556, '#5a6490', 128]] as const) {
    slab(c, 'rgba(30,14,44,0.4)', x - 14, 116, 40, long);
    poly(c, tone(cloth, -0.3), x - 8, 106, x + 10, 106, x + 22, 122, x + 24, 108 + long, x - 22, 108 + long, x - 20, 122);
    poly(c, cloth, x - 8, 106, x + 4, 106, x + 8, 122, x + 8, 108 + long, x - 22, 108 + long, x - 20, 122);
    slab(c, tone(cloth, 0.24), x - 18, 126, 2, long - 24);
    for (const y of [134, 156, 178]) dot(c, '#f0d8a4', x + 4, y, 2, 2);
  }
  slab(c, '#fff6dc', 432, 170, 16, 11);
  slab(c, '#c9453d', 440, 174, 4, 4);
  light(c, CANDLELIGHT, (x, y) => 1.5 + 3 * near(1.3 - Math.hypot((x - 185) * 0.7, (y - 60) * 0.8) / 90) + 0.9 * near(1.2 - Math.hypot((x - 80) * 0.8, (y - 110)) / 90));
  words(c, signed('sit'), 156, 322, 18, '#f0d8a4');
}

/** The window seat, with the island's half of the sea in it. */
function seat(c: Ctx): void {
  shell(c);
  c.save();
  c.translate(-116, 14);
  night(c);
  c.restore();
  slab(c, '#4a3450', 60, 34, 14, 170);
  slab(c, '#4a3450', 154, 34, 14, 170);
  slab(c, '#4a3450', 60, 30, 108, 14);
  slab(c, '#86688c', 62, 32, 104, 3);
  board(c, '#8a6a86', 50, 194, 128, 10, 23);
  light(c, CANDLELIGHT, (x, y) => 1.4 + 2.6 * near(1.3 - Math.hypot((x - 215) * 0.7, (y - 95) * 0.8) / 90));
  c.save();
  c.translate(-116, 14);
  night(c);
  c.restore();
  for (const [a, b] of [[0, 34], [42, 76]]) poly(c, 'rgba(120,160,230,0.18)', 80 + a, 262, 80 + b, 262, 110 + b * 1.6, H, 110 + a * 1.6, H);
  web(c, 0, 12);
}

/** Under the table, when everybody has gone to bed who is going. */
function floor(c: Ctx): void {
  slab(c, '#4c3356', 0, 0, W, 130);
  slab(c, '#5a3a48', 0, 130, W, 52);
  for (let x = -14; x < W; x += 78) {
    slab(c, '#4c2f3e', x, 138, 64, 32);
    slab(c, '#33202e', x, 138, 64, 2);
  }
  slab(c, '#33202e', 0, 180, W, 6);
  boards(c, '#6a4448', W, 186, [18, 24, 30, 36, 42, 40], 15);
  const rug = '#86344e';
  poly(c, tone(rug, -0.5), 70, 244, 570, 244, 660, 346, -20, 346);
  poly(c, rug, 70, 240, 570, 240, 658, 340, -18, 340);
  poly(c, '#c08a4c', 82, 246, 560, 246, 636, 330, 2, 330);
  poly(c, '#4c2c58', 88, 250, 554, 250, 628, 326, 10, 326);
  poly(c, rug, 104, 256, 540, 256, 600, 316, 38, 316);
  light(c, CANDLELIGHT, (x, y) => 0.9 + 2.2 * near(1.3 - Math.hypot((x - 100) * 0.6, (y - 150) * 1.2) / 74));
  for (const [a, b] of [[0, 60], [72, 132]]) poly(c, 'rgba(120,160,230,0.2)', 60 + a, 200, 60 + b, 200, 100 + b * 1.7, H, 100 + a * 1.7, H);
}

let round: { sheet: HTMLCanvasElement; hole: HTMLCanvasElement } | null = null;
/** What there is at the other end of the telescope. The middle of it is at 0, 0 for whoever paints it. */
function eyepiece(ctx: Ctx, x: number, y: number, r: number, view: (c: Ctx) => void): void {
  const side = r + 2;
  const make = (): HTMLCanvasElement => Object.assign(document.createElement('canvas'), { width: side, height: side });
  if (!round) {
    round = { sheet: make(), hole: make() };
    const h = round.hole.getContext('2d')!;
    h.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, side / 2, side / 2);
    oval(h, '#000000', 0, 0, r);
  }
  const c = round.sheet.getContext('2d')!;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, side, side);
  c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, side / 2, side / 2);
  view(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(round.hole, 0, 0);
  c.restore();
  for (const [q, color] of [[9, '#24141f'], [7, '#a5702c'], [5, '#f0c04c'], [2, '#24141f']] as const) oval(ctx, color, x, y, r + q);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(round.sheet, x / PIXEL - side / 2, y / PIXEL - side / 2);
  ctx.restore();
  stroke(ctx, 'rgba(255,255,255,0.5)', 2, x - r * 0.72, y - r * 0.4, x - r * 0.5, y - r * 0.66);
}

/** Him, from a hill away: on the quay the first time, and the second a great deal nearer. */
function seen(ctx: Ctx, f: Frame, t: number, hill: boolean): void {
  eyepiece(ctx, 74, 96, 58, c => {
    if (hill) {
      slab(c, '#a9d4e0', -60, -60, 120, 120);
      oval(c, '#5d9448', -40, 44, 70, 38);
      oval(c, '#74a852', 26, 56, 80, 40);
      poly(c, '#d8c6a4', -14, 60, 26, 60, 12, 34, 4, 24, -2, 24, 2, 36);
      slab(c, '#8a8494', -58, 18, 44, 6);
      oval(c, '#6d6878', -36, 34, 13, 14);
      oval(c, '#3f7f9c', -36, 37, 10, 13);
    } else {
      slab(c, '#a9c4cc', -60, -60, 120, 120);
      slab(c, '#5a9ab0', -60, 8, 120, 40);
      for (const [x, y] of [[-50, 14], [-20, 20], [24, 14], [36, 24]]) slab(c, '#d6eef0', x + Math.round(Math.sin(t * 2 + x)) * 2, y, 14, 2);
      slab(c, '#d8c6a4', -60, 34, 120, 30);
      slab(c, '#efe0bc', -60, 34, 120, 3);
    }
    drawPaco(c, 4, 48, { ...f.paco, face: hill ? 1 : -1, walking: hill && !f.still, stride: t * 9, talking: false, sitting: false, act: 'rest', was: 'rest', into: 3, held: null, clock: t });
  });
}

/** Turned by `k` from the window to whoever is looking at this. */
function brass(ctx: Ctx, x: number, y: number, k: number, t: number, still: boolean): void {
  for (const [dx, c] of [[-40, '#5a3436'], [40, '#5a3436'], [4, '#8a5648']] as const) {
    stroke(ctx, '#24141f', 12, x, y, x + dx, 322);
    stroke(ctx, c, 6, x, y, x + dx, 319);
  }
  slab(ctx, '#24141f', x - 24, 268, 50, 7);
  slab(ctx, '#b9812f', x - 21, 269, 44, 3);
  oval(ctx, '#24141f', x, y, 15, 12);
  oval(ctx, '#b9812f', x, y - 1, 12, 9);
  const a = k * Math.PI * 0.5;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const at = (d: number): readonly [number, number] => [x - d * cos, y - 16 - d * 0.42 * cos + d * 0.06 * sin];
  // Whatever is nearer is bigger, and at the end there is nothing but glass.
  const wide = (r: number, d: number): number => r * (1 + (d / 100) * sin * 0.8);
  const tube = (from: number, to: number, r: number, [lit, mid, dark]: readonly [string, string, string]) => {
    const [[ax, ay], [bx, by]] = [at(from), at(to)];
    const long = Math.hypot(bx - ax, by - ay);
    if (long > 5) {
      const [u, v] = [(by - ay) / long, -(bx - ax) / long];
      const strip = (c: string, p: number, q: number, more: number) => poly(ctx, c, ax + u * (wide(r, from) * p + more), ay + v * (wide(r, from) * p + more), bx + u * (wide(r, to) * p + more), by + v * (wide(r, to) * p + more), bx + u * wide(r, to) * q, by + v * wide(r, to) * q, ax + u * wide(r, from) * q, ay + v * wide(r, from) * q);
      strip('#24141f', 1, -1.16, 3);
      strip(mid, 1, -1, 0);
      strip(v < 0 ? lit : dark, 1, 0.4, 0);
      strip(v < 0 ? dark : lit, -0.4, -1, 0);
    }
    if (sin > 0.1) for (const [c, more] of [['#24141f', 3], [mid, 0]] as const) oval(ctx, c, bx, by, Math.max(3, wide(r, to) * sin) + more, wide(r, to) + more);
  };
  tube(-78, -60, 8, ['#6d6484', '#40384f', '#24141f']);
  tube(-62, -20, 11, ['#ffe39a', '#e0a83c', '#8a5a2c']);
  tube(-24, 34, 14, ['#c95a4a', '#9a3440', '#5f2036']);
  tube(28, 84, 18, ['#ffe39a', '#e0a83c', '#8a5a2c']);
  tube(82, 96, 22, ['#fff6d0', '#f0c04c', '#a5702c']);
  const [gx, gy] = at(96);
  const [rx, ry] = [wide(22, 96) * sin, wide(22, 96)];
  if (sin < 0.2) return;
  oval(ctx, '#ffe39a', gx - 1, gy - 1, rx - 1, ry - 1);
  oval(ctx, '#8a5a2c', gx, gy, rx - 4 * sin, ry - 4);
  oval(ctx, '#1c1c3c', gx, gy, rx - 7 * sin, ry - 7);
  oval(ctx, '#2f4478', gx, gy + 2, rx - 10 * sin, ry - 11);
  if (k < 0.98) return;
  // It has found what it was looking for.
  slab(ctx, '#5a7fae', gx - 26, gy + 9, 52, 12);
  slab(ctx, '#3a5a8c', gx - 20, gy + 19, 40, 4);
  oval(ctx, '#fffbe2', gx + 13, gy - 14, 5);
  const bob = still ? 0 : Math.round(Math.sin(t * 1.6)) * PIXEL;
  picture(ctx, '....rr..... ....kk..... ..wwwwwww.. ..wkwkwkw.. rrrrrrrrrrr .rrrrrrrrr. ..rrrrrrr..', { r: '#d9443f', k: '#24141f', w: '#fbf7ee' }, gx - 14, gy + bob);
  for (const [px, py, w] of [[-24, 14, 8], [12, 16, 10], [-6, 19, 8]]) slab(ctx, '#d6e2ee', gx + px, gy + py, w, 2);
  stroke(ctx, 'rgba(255,255,255,0.7)', 3, gx - rx * 0.6, gy - ry * 0.2, gx - rx * 0.3, gy - ry * 0.56);
}

/** What he dreams of, which has not changed. */
function dream(ctx: Ctx, t: number): void {
  for (const [x, y, r] of [[300, 262, 5], [326, 244, 8], [356, 222, 13]]) for (const [c, more] of [['#120a24', 3], ['#8f9cd0', 0]] as const) oval(ctx, c, x, y, r + more, (r + more) * 0.8);
  const puffs = [[380, 146, 44], [420, 104, 50], [486, 92, 54], [552, 112, 48], [580, 156, 40], [540, 192, 46], [476, 200, 48], [414, 188, 44]] as const;
  for (const [c, more] of [['#120a24', 4], ['#8f9cd0', 0], ['#2a356a', -6]] as const) puffs.forEach(([x, y, r]) => oval(ctx, c, x, y, r + more, (r + more) * 0.8));
  slab(ctx, '#2a356a', 390, 96, 180, 104);
  for (const [x, y] of [[384, 130], [402, 96], [440, 80], [560, 100], [584, 140], [420, 168], [556, 186], [570, 164]]) slab(ctx, '#dfe6ff', x, y, 2, 2);
  glow(ctx, 484, 140, 74, '255,214,150');
  oval(ctx, '#7a2434', 484, 140, 41);
  oval(ctx, '#b03a48', 484, 140, 38);
  for (let i = 0; i < 130; i++) {
    const a = i * 0.19 + t * 0.12;
    const r = 2 + i * 0.26;
    slab(ctx, i % 9 < 7 ? '#fff0dc' : '#f0a49a', 484 + Math.cos(a) * r - 2, 140 + Math.sin(a) * r - 2, 4, 4);
  }
}

const STACK = 'wwwwwwwwwwwwwwwwww .dddddddddddddddd. ....dddddddddd....';
const CHINA = { w: '#fbf7ee', d: '#a99fb0' };

/** The table, and whatever is being said about it. */
function dining(ctx: Ctx, f: Frame, t: number, says: Says, line: LineKey | null, age: number): void {
  once(ctx, 'close by', 0, 0, 640, 360, house);
  pendulum(ctx, t);
  if (f.story.flags.washed) {
    // It goes again, since somebody did the dishes.
    oval(ctx, '#f6ecd0', 533, 94, 10);
    for (const [x, y] of [[532, 84], [532, 102], [523, 93], [541, 93]]) dot(ctx, '#6a4048', x, y);
    hands(ctx, 447 + Math.floor(t * 0.5));
  }
  if (line === 'mean.thin' || line === 'mean.sent') seen(ctx, f, t, false);
  if (line === 'mean.across') seen(ctx, f, t, true);
  const own = (who: Speaker): number => (f.still && f.speaking !== who ? 0 : f.clock);
  person(ctx, 288, 234, CAST.avia, { face: 1, clock: own('avia'), talking: says('avia'), sitting: true, arms: 'hold' });
  // What is behind him shows through, and he gives a little light of his own.
  const drift = 226 + Math.sin(t * 1.2) * 3;
  glow(ctx, 490, drift - 44, 62, '150,226,240');
  ctx.save();
  ctx.globalAlpha = 0.88;
  person(ctx, 490, drift, CAST.ferran, { face: -1, clock: own('ferran'), talking: says('ferran'), sitting: true, arms: 'hold' });
  ctx.restore();
  feast(ctx, t, !!f.story.flags.hat);

  if (line === 'mean.plate') {
    // Once more, and once more it does.
    const k = f.still ? 0.35 : (age * 0.7) % 1;
    const y = 150 + (k < 0.25 ? 0 : (k - 0.25) ** 2 * 230);
    if (y < 270) {
      const [cx, cy] = [456, y + 6];
      oval(ctx, '#3a2636', cx, cy, 24, 9);
      oval(ctx, '#ffffff', cx, cy, 22, 7);
      oval(ctx, '#b8403c', cx, cy, 16, 5);
      oval(ctx, '#efe7f2', cx, cy, 13, 3);
    }
    if (!f.still && y > 214 && y < 250) for (const [dx, dy] of [[-14, -4], [40, -4], [12, -12]]) slab(ctx, '#d3edf0', 440 + dx, y + dy, 6, 2);
  }
  if (line === 'mean.four') {
    const fallen = f.still ? 4 : age * 2.6;
    for (let i = 0; i < 4; i++) {
      const k = Math.min(1, fallen - i);
      if (k > 0) picture(ctx, STACK, CHINA, 566 + (i % 2) * 2, 236 - i * 6 - (1 - k * k) * 60);
    }
  }
  if (line === 'mean.eat') {
    // His place, as it always looks afterwards.
    oval(ctx, '#a99fb0', 558, 240, 28, 7);
    oval(ctx, '#ffffff', 558, 238, 28, 6);
    oval(ctx, '#dcd5e6', 558, 238, 20, 4);
    for (let i = 0; i < 5; i++) if (f.still || age > 0.5 + i * 0.25) picture(ctx, 'g.g... .gg... kooOk. kooOk. kooOk. .koOk. .koOk. ..kOk. ...k..', { g: '#6cab52', o: '#ff9a3c', O: '#c9662c', k: '#4a2636' }, 532 + i * 11, 222);
  }
  if (line === 'mean.table') {
    // There is a pot that is only for occasions.
    const k = f.still ? 1 : Math.min(1, Math.max(0, age - 0.5) * 3.4);
    if (k > 0) once(ctx, 'big pot', 330, 120, 176, 134, c => {
      for (const s of [-1, 1]) {
        stroke(c, '#24141f', 14, 418 + s * 66, 176, 418 + s * 82, 180, 418 + s * 80, 204, 418 + s * 66, 204);
        stroke(c, '#7d799c', 6, 418 + s * 66, 176, 418 + s * 82, 180, 418 + s * 80, 204, 418 + s * 66, 204);
      }
      poly(c, '#24141f', 342, 150, 494, 150, 498, 200, 484, 234, 456, 250, 380, 250, 352, 234, 338, 200);
      poly(c, '#3a3650', 346, 150, 490, 150, 494, 200, 480, 232, 454, 246, 382, 246, 356, 232, 342, 200);
      poly(c, '#5b5778', 346, 150, 428, 150, 424, 200, 410, 246, 382, 246, 356, 232, 342, 200);
      poly(c, '#8f8cae', 352, 164, 364, 164, 362, 200, 372, 230, 360, 222, 350, 200);
      oval(c, '#24141f', 418, 150, 78, 14);
      oval(c, '#7d799c', 418, 148, 76, 12);
      oval(c, '#24141f', 418, 148, 68, 9);
      oval(c, '#c9742c', 418, 150, 64, 7);
      for (const x of [384, 440]) picture(c, 'wwww wkkw wkkw', { w: '#fff6dc', k: '#33202c' }, x, 143);
    }, 330, 120 - (1 - k * k) * 200);
    if (k === 1 && !f.still && age < 1.4) for (const [x, y, dx, dy] of [[330, 246, -16, -10], [502, 246, 16, -10], [346, 254, -10, 8], [486, 254, 10, 8]]) stroke(ctx, '#fff0c4', 2, x, y, x + dx, y + dy);
  }
  const sniffs = line === 'mean.sniff';
  drawDog(ctx, sniffs ? 204 : 188, 332, says('dog'), own('dog'), 1, sniffs || line === 'mean.pancetta' ? 2 : 1);
  if (sniffs && !f.still) for (let i = 0; i < 3; i++) {
    const k = (t * 1.4 + i / 3) % 1;
    slab(ctx, '#fff0c4', 250 + (1 - k) * 34, 262 + Math.sin(k * 6 + i * 2) * 5, 6, 2);
  }
}

/** Everything there is to see up there from anywhere else. */
export function drawMeantime(ctx: Ctx, f: Frame, t: number, says: Says): void {
  const line = f.line?.key ?? null;
  const age = f.still ? 99 : f.line?.age ?? 0;
  if (line === 'mean.hall') {
    once(ctx, 'hall', 0, 0, W, H, hall);
    drawDog(ctx, 158, 322, false, t, 1, 1);
    // A parting, and as much bow as he would stand for.
    picture(ctx, 'rr...rr rRr.rRr .rRkRr. rRr.rRr rr...rr', { r: '#d9443f', R: '#ff8a6c', k: '#7a2438' }, 176, 242);
    for (const [x, y, k] of [[136, 262, 0], [206, 258, 1.9], [126, 292, 3.6], [192, 306, 5]]) {
      const r = f.still ? 4 : Math.round(Math.max(0, Math.sin(t * 2.4 + k)) * 3) * 2;
      if (r) for (const [w, h] of [[r * 2, 2], [2, r * 2]]) slab(ctx, '#fffbe4', x - w / 2, y - h / 2, w, h);
    }
    return;
  }
  if (line === 'mean.back') {
    once(ctx, 'hall', 0, 0, W, H, hall);
    // The hall lamp does not reach that far. Something does.
    poly(ctx, 'rgba(255,226,150,0.16)', 350, 0, 390, 0, 452, 260, 292, 260);
    poly(ctx, 'rgba(255,226,150,0.16)', 360, 0, 380, 0, 424, 236, 318, 236);
    glow(ctx, 372, 112, 62, '255,226,150');
    drawHat(ctx, 372, 116, null);
    for (let i = 0; i < 7; i++) {
      const k = (t * 0.07 + i / 7) % 1;
      slab(ctx, '#ffe9a8', 330 + ((i * 37) % 84) + Math.sin(k * 9 + i) * 6, 40 + k * 190, 2, 2);
    }
    const y = 306 + Math.round(Math.sin(t * 1.2) * 1.5) * PIXEL;
    glow(ctx, 548, y - 46, 44, '150,226,240');
    ctx.save();
    ctx.globalAlpha = 0.86;
    person(ctx, 548, y, FERRAN.inside, { face: -1, clock: f.clock, talking: says('ferran'), sitting: true });
    ctx.restore();
    return;
  }
  if (line === 'mean.lay') {
    once(ctx, 'seat', 0, 0, W, H, seat);
    ctx.save();
    ctx.translate(-10, 60);
    once(ctx, 'tall clock', 508, 56, 52, 168, c => clockCase(c, false));
    pendulum(ctx, t);
    hands(ctx, 447 + Math.floor(t * 0.5));
    ctx.restore();
    // A bit at a time, as things are turned that have not been turned since 1951.
    const k = Math.min(1, Math.floor(Math.max(0, age - 0.6) * 4) / 14);
    const lag = k < 1 && !f.still ? Math.round(Math.sin(age * 25)) : 0;
    for (const [x, y, w, h, c] of [[372, 270, 60, 8, '#24141f'], [374, 270, 56, 4, '#a5744a'], [378, 278, 8, 42, '#24141f'], [418, 278, 8, 42, '#24141f'], [380, 278, 4, 40, '#7a5238'], [420, 278, 4, 40, '#7a5238'], [386, 296, 32, 5, '#24141f']] as const) slab(ctx, c, x, y, w, h);
    person(ctx, 400, 272, MORAG.washes, { face: -1, clock: k < 1 ? t : 0, talking: says('avia'), sitting: false });
    brass(ctx, 300, 208 + lag, k, t, f.still);
    return;
  }
  if (line === 'mean.dream') {
    once(ctx, 'floor', 0, 0, W, H, floor);
    drawBliss(ctx, 196, 316, f.still ? 0 : f.clock);
    dream(ctx, t);
    return;
  }
  dining(ctx, f, t, says, line, age);
}
