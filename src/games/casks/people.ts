/** Everybody who can move, each standing on the point given. */
import { at, oval, poly, slab, stroke, under, words, type Ctx } from './brush';
import { figure, type Look, type Pose } from './figure';
import { stamp } from './pixels';

export type { Look, Pose };

const INK = '#2b2230';

export interface PacoPose {
  /** 1 to face right, -1 to face left. */
  face: 1 | -1;
  /** Metres of road, in steps; nought when he stands. */
  stride: number;
  walking: boolean;
  talking: boolean;
  /** 0 standing, 1 sitting on the sand. */
  sitting: boolean;
  boot: boolean;
  /** How many casks are down his trousers. */
  casks: number;
  clock: number;
}

/** The mouth of anybody at all, open and shut while they speak. */
function mouth(ctx: Ctx, x: number, y: number, w: number, talking: boolean, clock: number): void {
  const open = talking ? Math.abs(Math.sin(clock * 13)) * 0.7 + Math.abs(Math.sin(clock * 7.3)) * 0.3 : 0;
  if (open > 0.25) oval(ctx, '#6b2430', x, y, w, 1.5 + open * 3.4);
  else stroke(ctx, INK, 1.8, x - w, y, x + w, y - 0.6);
}

/** An unironed shirt, trousers with a great deal in them, and one shoe. */
const PACO: Look = { tall: 0.64, top: ['#e59a48', '#c9803a'], hoops: '#f8e2b4', legs: ['#5d72a0', '#43537a'], hair: '#4a3129', face: 'paco' };

export function drawPaco(ctx: Ctx, x: number, y: number, p: PacoPose, turn = 0, aloft = false): void {
  if (!aloft && !turn) oval(ctx, 'rgba(30,20,40,0.28)', x + (p.sitting ? 18 * p.face : 2), y, p.sitting ? 34 : 17, 4);
  const pose: Pose = { face: p.face, clock: p.clock, talking: p.talking, stride: p.walking ? p.stride : undefined, arms: turn ? 'up' : 'down', paco: { casks: p.casks, boot: p.boot, sand: p.sitting, aloft } };
  const { canvas, ox, oy } = figure(PACO, pose);
  if (turn) stamp(ctx, canvas, x, y - 40, ox, oy - 20, turn);
  else stamp(ctx, canvas, x, y, ox, oy);
}

/** Anybody on the island who is not Paco. */
export function person(ctx: Ctx, x: number, y: number, look: Look, p: Pose): void {
  if (!p.sitting) under(ctx, x, y, 21 * look.tall * (look.wide ?? 1));
  const { canvas, ox, oy } = figure(look, p);
  stamp(ctx, canvas, x, y, ox, oy);
}

/** Captain Montserrat McTavish, built like a harbour wall, with a mug that says nothing but thinks it. */
export function drawCaptain(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  person(ctx, x, y, CAST.captain, { face: -1, talking, clock, arms: 'hold' });
}

/** Auld Jaume, his barrel and his rod. */
export function drawFisher(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, sway: number): void {
  under(ctx, x, y, 24);
  drawCask(ctx, x - 4, y, 0.42, '');
  slab(ctx, '#3a454c', x + 2, y - 32, 14, 8);
  slab(ctx, '#2b343a', x + 9, y - 28, 8, 22);
  slab(ctx, '#4a9c58', x + 8, y - 12, 9, 12, 1);
  slab(ctx, '#2f6b3c', x + 8, y - 4, 16, 5, 1);
  person(ctx, x, y - 28, CAST.fisher, { face: 1, talking, clock, sitting: true, arms: 'hold' });
  const tip = Math.sin(clock * 1.3) * 2 * sway;
  stroke(ctx, '#7a5a34', 2, x + 14, y - 48, x + 32, y - 62, x + 56, y - 72 + tip);
  stroke(ctx, 'rgba(255,255,255,0.7)', 1, x + 56, y - 72 + tip, x + 58, y - 44);
  slab(ctx, '#d8402f', x + 56, y - 46 + tip, 4, 4, 1);
}

/** A pile of left boots. */
export function drawBoots(ctx: Ctx, x: number, y: number): void {
  const colours = ['#3f8a4c', '#7a4a2b', '#33353f', '#a8482f', '#5a6b8a', '#8a7a3f', '#4e2d19'];
  const at = [[-20, 0], [-4, 1], [12, 0], [24, -1], [-12, -13], [5, -14], [17, -12], [-2, -27]];
  oval(ctx, 'rgba(30,20,40,0.25)', x + 2, y, 32, 5);
  at.forEach(([dx, dy], i) => {
    ctx.save();
    ctx.translate(x + dx, y + dy);
    ctx.rotate([-0.3, 0.2, -0.1, 0.5, 0.4, -0.5, 0.2, -0.15][i]);
    slab(ctx, colours[i % colours.length], -5, -18, 10, 17, 2);
    slab(ctx, colours[i % colours.length], -5, -6, 17, 7, 3);
    slab(ctx, 'rgba(255,255,255,0.18)', -5, -18, 4, 15, 2);
    slab(ctx, 'rgba(0,0,0,0.35)', -5, -0.5, 17, 2, 1);
    ctx.restore();
  });
}

export function drawCask(ctx: Ctx, x: number, y: number, size: number, label: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  oval(ctx, 'rgba(30,20,40,0.25)', 2, -1, 34, 6);
  const belly = (y: number) => 1 - 0.16 * ((y + 40) / 38) ** 2;
  const heights = [-78, -66, -53, -40, -27, -14, -2];
  const body = (from: number, to: number, color: string) => poly(ctx, color, ...heights.flatMap(y => [from * belly(y), y]), 0.5 * (from + to), 2, ...[...heights].reverse().flatMap(y => [to * belly(y), y]));
  body(-29, 29, '#8f5b2f');
  body(-29, 12, '#b67a43');
  body(-27, -15, '#d9a266');
  for (const s of [-12, 0, 12]) stroke(ctx, 'rgba(70,38,15,0.5)', 1.4, ...heights.flatMap(y => [s * belly(y), y]));
  for (const hy of [-66, -50, -26, -10]) {
    const hw = 29.5 * belly(hy);
    poly(ctx, '#4d5157', -hw, hy - 3, -hw / 2, hy, hw / 2, hy, hw, hy - 3, hw, hy + 2.4, hw / 2, hy + 5.4, -hw / 2, hy + 5.4, -hw, hy + 2.4);
    poly(ctx, '#9aa0a8', -hw, hy - 3, -hw / 2, hy, -2, hy, -2, hy + 2.6, -hw / 2, hy + 2.6, -hw, hy);
  }
  oval(ctx, '#6e431f', 0, -78, 24.4, 6.5);
  oval(ctx, label ? '#c58d52' : '#2f1c10', 0, -78, 20.5, 4.8);
  if (label) {
    label.split(' ').forEach((row, i) => words(ctx, row, 0, -42 + i * 17, 9, '#fff6dc'));
  }
  ctx.restore();
}

/** The cow, on her towel, in her sunglasses. */
export function drawCow(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  ctx.save();
  ctx.translate(x, y);
  oval(ctx, 'rgba(30,20,40,0.22)', 0, -2, 70, 7);
  const breath = Math.sin(clock * 1.4) * 1.2;
  oval(ctx, '#8f4a1e', 18, -30 - breath, 50, 28);
  oval(ctx, '#b8622b', 14, -34 - breath, 46, 23);
  for (let i = 0; i < 9; i++) stroke(ctx, i % 2 ? '#8f4a1e' : '#cf7a3c', 3.6, -22 + i * 10, -40 - Math.sin(i * 0.4) * 9 - breath, -26 + i * 10, -17);
  stroke(ctx, '#8f4a1e', 5, 64, -34, 76, -22, 72, -10);
  oval(ctx, '#8f4a1e', 71, -7, 5, 7);
  for (const dx of [-8, 34]) {
    stroke(ctx, '#a5561f', 12, dx, -12, dx - 20, -7);
    slab(ctx, '#3a2a22', dx - 31, -12, 11, 10, 3);
  }
  // The head, all fringe, with the horns coming out at the sides of it.
  const hy = -62 - breath;
  stroke(ctx, '#efe3c6', 7, -34, hy - 10, -60, hy - 14, -68, hy - 28);
  stroke(ctx, '#efe3c6', 7, -8, hy - 10, 16, hy - 14, 25, hy - 28);
  stroke(ctx, '#7c6a4c', 4, -67, hy - 24, -68, hy - 28);
  stroke(ctx, '#7c6a4c', 4, 24, hy - 24, 25, hy - 28);
  for (const [dx, t] of [[-46, 0.5], [3, -0.5]]) oval(ctx, '#a5561f', dx, hy, 12, 6, t);
  oval(ctx, '#b8622b', -21, hy + 5, 22, 25);
  oval(ctx, '#f0c7ac', -22, hy + 23, 15, 11);
  oval(ctx, '#8a4b3a', -28, hy + 20, 2.4, 3);
  oval(ctx, '#8a4b3a', -16, hy + 20, 2.4, 3);
  mouth(ctx, -22, hy + 29, 6, talking, clock);
  for (const dx of [-32, -11]) {
    slab(ctx, '#1f1c26', dx - 9, hy + 0, 18, 13, 5);
    stroke(ctx, '#7f8ba0', 2, dx - 5, hy + 4, dx - 1, hy + 3);
  }
  stroke(ctx, '#1f1c26', 3, -25, hy + 4, -18, hy + 4);
  for (let i = 0; i < 9; i++) stroke(ctx, i % 2 ? '#cf7a3c' : '#a5561f', 5, -23 + (i - 4) * 2, hy - 19, -22 + (i - 4) * 5.4, hy + 1 - Math.abs(i - 4));
  ctx.restore();
}

export function drawTowel(ctx: Ctx, x: number, y: number): void {
  at(ctx, x, y, 0.92, () => {
    poly(ctx, '#d9443f', -56, -26, 56, -30, 64, -2, -64, 4);
    for (let i = 0; i < 4; i++) poly(ctx, '#f7ecd2', -40 + i * 27, -26.6 - i, -27 + i * 27, -27 - i, -27 + i * 29, 2.4 - i * 1.4, -42 + i * 29, 3 - i * 1.4);
    poly(ctx, 'rgba(60,20,40,0.2)', -64, 4, 64, -2, 64, 1, -64, 7);
  });
}

export function drawTin(ctx: Ctx, x: number, y: number): void {
  slab(ctx, '#7c8791', x - 17, y - 11, 34, 12, 4);
  slab(ctx, '#f0c04c', x - 17, y - 9, 34, 6);
  oval(ctx, '#c4cdd3', x, y - 12, 17, 4.6);
  poly(ctx, '#3f7fa0', x - 9, y - 12, x + 4, y - 14.5, x + 10, y - 12, x + 4, y - 9.5);
  oval(ctx, '#8d979f', x + 12, y - 13, 3, 1.5);
}

/** The seagull, who saw everything. */
export function drawGull(ctx: Ctx, x: number, y: number, laughing: boolean, clock: number): void {
  ctx.save();
  ctx.translate(x, y + 8);
  const back = laughing ? -0.5 + Math.sin(clock * 18) * 0.12 : 0;
  for (const dx of [-3, 3]) stroke(ctx, '#e8963c', 1.8, dx, -6, dx, -12);
  oval(ctx, '#f6f6f2', 0, -20, 15, 9, -0.15);
  poly(ctx, '#8f9ba6', -6, -26, 12, -22, 22, -15, 2, -15);
  poly(ctx, '#33353f', 14, -20, 24, -14, 13, -15);
  ctx.translate(-10, -27);
  ctx.rotate(back);
  oval(ctx, '#ffffff', 0, -4, 7.5, 7);
  oval(ctx, '#f0c04c', -2, -6, 2.3);
  oval(ctx, INK, -2.4, -6, 1.1);
  stroke(ctx, INK, 1.4, -5, -9, 0, -8.6);
  poly(ctx, '#f0a83c', -6, -5, -18, -3, -6, -1);
  if (laughing) poly(ctx, '#d9832a', -6, -1, -15, 6, -5, 2);
  ctx.restore();
}

/** What Paco sees when he looks at a cow. */
export function drawSteak(ctx: Ctx, x: number, y: number, clock: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(Math.cos(clock * 1.8), 1);
  oval(ctx, '#7a2f22', 0, 2, 47, 32, 0.25);
  oval(ctx, '#f3e2c6', 0, 0, 46, 31, 0.25);
  oval(ctx, '#b5483a', -1, 1, 40, 25, 0.25);
  oval(ctx, '#cf6250', -8, -4, 26, 14, 0.25);
  stroke(ctx, '#f3e2c6', 7, 16, -14, 13, 2, 21, 13);
  for (const dx of [-26, -12, 2]) stroke(ctx, '#6b2a1d', 3, dx, 15, dx + 12, -14);
  ctx.restore();
}

export function drawSheep(ctx: Ctx, x: number, y: number, turn: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  for (const dx of [-9, -3, 5, 10]) stroke(ctx, '#33353f', 3, dx, 6, dx + 1, 16);
  for (const [dx, dy, r] of [[-10, 0, 9], [0, -4, 10], [10, 0, 9], [0, 4, 10]]) oval(ctx, '#f3f0e6', dx, dy, r);
  oval(ctx, '#33353f', 19, -3, 7, 6);
  oval(ctx, '#ffffff', 21, -5, 2);
  ctx.restore();
}

/** Pancetta, seen for the first time in months. */
export function drawPancetta(ctx: Ctx, clock: number): void {
  for (let i = 0; i < 3; i++) {
    at(ctx, (i - 1) * 27, Math.sin(clock * 2 + i) * 4, 1, () => {
      const wave = (k: number) => Math.sin(k * 0.13 + clock * 3 + i) * 4;
      for (let y = -36; y < 36; y += 4) slab(ctx, ['#c9524a', '#f7e4d6', '#e08a7a', '#c9524a', '#f7e4d6'][Math.floor((y + 36) / 15)] ?? '#c9524a', -10 + wave(y), y, 21, 5);
    }, -0.15 + i * 0.15);
  }
}

export const CAST: Record<'dolors' | 'quim' | 'granny' | 'lawyer' | 'hamish' | 'nuria' | 'piper' | 'drummer' | 'horn' | 'avia' | 'ferran' | 'captain' | 'fisher', Look> = {
  dolors: { tall: 0.74, wide: 1.5, top: ['#b8455a', '#8a2f42'], legs: ['#4a3a4a', '#33283a'], apron: '#f6f2e6', hair: '#7a2f22', face: 'dolors', skin: ['#f0bfa0', '#d0937a'] },
  quim: { tall: 0.64, wide: 1.15, top: ['#7a8a5a', '#5a6a42'], legs: ['#5a4a3a', '#43372c'], hair: '#8a8290', face: 'quim', hatColour: '#6a5a4a' },
  granny: { tall: 0.54, wide: 1.1, top: ['#5a4a78', '#42355c'], legs: ['#33283a', '#33283a'], skirt: ['#42355c', '#33283a'], hair: '#e4dfd8', face: 'granny', skin: ['#ecc4a8', '#cf9c80'] },
  lawyer: { tall: 0.56, top: ['#3a3f52', '#2a2e3f'], legs: ['#2a2e3f', '#20232f'], hair: '#33241f', buttons: '#e8e0cc', face: 'lawyer', skin: ['#ecc4a8', '#cf9c80'] },
  hamish: { tall: 0.84, wide: 1.45, top: ['#f1eadb', '#cfc5b0'], legs: ['#e9b48c', '#c98d68'], skirt: ['#3f6f5a', '#2a4f42'], tartan: '#d9a33f', hair: '#c9642c', face: 'hamish', beard: '#c9642c', hatColour: '#2a4f6a' },
  nuria: { tall: 0.5, top: ['#8a2f42', '#661f30'], legs: ['#f1eadb', '#cfc5b0'], sash: '#241d28', hair: '#4a2f22', face: 'nuria', hatColour: '#f0c04c' },
  piper: { tall: 0.62, wide: 1.1, top: ['#3f5a7a', '#2c425c'], legs: ['#f1eadb', '#cfc5b0'], skirt: ['#8a2f42', '#661f30'], tartan: '#f0c04c', hair: '#33241f', face: 'piper', beard: '#33241f', hatColour: '#241d28' },
  drummer: { tall: 0.6, top: ['#d9534a', '#a83a38'], legs: ['#3a3f52', '#2a2e3f'], hair: '#d9b060', face: 'long' },
  horn: { tall: 0.64, wide: 1.25, top: ['#e0b04c', '#b98528'], legs: ['#5a4a3a', '#43372c'], hair: '#8a7060', face: 'horn', beard: '#e4dfd8' },
  avia: { tall: 1.24, wide: 1.2, top: ['#33283a', '#241d28'], legs: ['#241d28', '#241d28'], apron: '#d9cfe0', hair: '#f1ece4', face: 'granny', skin: ['#ecc4a8', '#cf9c80'] },
  ferran: { tall: 1.2, top: ['#c4e0e4', '#9cc3cc'], legs: ['#9cc3cc', '#9cc3cc'], hair: '#e9f6f6', face: 'bearded', beard: '#e9f6f6', skin: ['#d3ecee', '#a9cfd6'] },
  captain: { tall: 0.66, wide: 1.35, top: ['#f2c23c', '#d09a1e'], buttons: '#7c5a10', legs: ['#3a3842', '#2a2832'], shoes: '#241d28', hair: '#d9d3cb', face: 'captain', hatColour: '#2f4c74', band: '#f0c04c', skin: ['#f0b799', '#d08f76'] },
  fisher: { tall: 0.62, wide: 1.15, top: ['#3f7a94', '#2f5d73'], hoops: '#d9e4e4', legs: ['#38444a', '#2a3338'], hair: '#f4f1ea', beard: '#e4dfd6', face: 'fisher', hatColour: '#c9524a', band: '#f0e2c4', skin: ['#d99f7c', '#b57a58'] }
};

const passing = new Map<number, Look>();

/** Whoever happens to be passing. */
export function passer(i: number): Look {
  const known = passing.get(i);
  if (known) return known;
  const tops: [string, string][] = [['#4f86a8', '#386480'], ['#c9625a', '#9c4540'], ['#7fae6a', '#5a8248'], ['#e0b04c', '#b38530'], ['#8a6aa8', '#654c80'], ['#e8e0cc', '#c4baa2']];
  const hair = ['#4a332b', '#8a5a2f', '#d9b060', '#8a8290', '#c9642c'];
  const face = (['man', 'long', 'bun', 'bald', 'bearded'] as const)[i % 5];
  const look: Look = {
    tall: 0.56 + (i % 3) * 0.04, wide: 0.92 + (i % 4) * 0.13, top: tops[i % 6], legs: ([['#4a4a6a', '#33334a'], ['#6a5a4a', '#4d4136']] as [string, string][])[i % 2],
    skirt: face === 'bun' || i % 5 === 1 ? tops[(i + 2) % 6] : undefined, hoops: i % 4 === 3 ? '#f6f2e6' : undefined, hair: hair[(i * 2) % 5], face,
    hat: ([undefined, undefined, undefined, 'cap', 'tammy', 'beret'] as const)[i % 6], hatColour: ['#6a5a4a', '#33405a', '#8a2f42'][i % 3],
    skin: ([['#e9b48c', '#c98d68'], ['#c98a5c', '#9c6440'], ['#f2c8a8', '#d39a7a']] as [string, string][])[i % 3]
  };
  passing.set(i, look);
  return look;
}

/** The donkey: wet through, and at peace with it. */
export function drawDonkey(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  under(ctx, x + 6, y, 42);
  at(ctx, x, y, 0.72, () => {
    oval(ctx, 'rgba(90,150,180,0.55)', 8, 2, 62, 7);
    for (const [dx, c] of [[-14, '#5f5a66'], [38, '#5f5a66'], [-24, '#8a8492'], [30, '#8a8492']] as const) {
      stroke(ctx, c, 10, dx, -34, dx, -4);
      slab(ctx, '#33303a', dx - 6, -6, 12, 7, 2);
    }
    oval(ctx, '#77717f', 8, -48, 42, 23);
    oval(ctx, '#9a94a2', 2, -54, 36, 15);
    stroke(ctx, '#77717f', 4, 46, -56, 58, -38 + Math.sin(clock * 2) * 5);
    oval(ctx, '#33303a', 59, -33 + Math.sin(clock * 2) * 5, 4, 7);
    poly(ctx, '#8a8492', -20, -64, -36, -92, -18, -96, 0, -58);
    const nod = Math.sin(clock * 1.3) * 2;
    for (const [dx, t] of [[-34, -0.35], [-20, 0.12]]) {
      oval(ctx, '#77717f', dx, -120 + nod, 6, 17, t);
      oval(ctx, '#d9b0b0', dx, -118 + nod, 2.8, 11, t);
    }
    oval(ctx, '#8a8492', -30, -96 + nod, 15, 16);
    oval(ctx, '#e4dfe0', -44, -86 + nod, 15, 11, 0.25);
    oval(ctx, '#5a5060', -52, -89 + nod, 2, 2.6);
    mouth(ctx, -48, -80 + nod, 6, talking, clock);
    // One of them winks.
    oval(ctx, '#ffffff', -36, -100 + nod, 4, 4.6);
    oval(ctx, INK, -37, -99 + nod, 2, 2.4);
    if (Math.sin(clock * 0.9) > 0.8) oval(ctx, '#77717f', -36, -100 + nod, 4.4, 5);
    for (let i = 0; i < 6; i++) stroke(ctx, '#4a4452', 4, -18 + i * 4, -106 + i * 8, -12 + i * 4, -100 + i * 8);
    for (let i = 0; i < 7; i++) {
      const t = (clock * 0.8 + i * 0.29) % 1;
      stroke(ctx, `rgba(150,210,232,${1 - t})`, 2, -30 + i * 12, -34 + t * 30, -30 + i * 12, -29 + t * 30);
    }
  });
}

export function drawCrab(ctx: Ctx, x: number, y: number, clock: number, holds: 'bottle' | 'thistle'): void {
  at(ctx, x, y, 1, () => {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) stroke(ctx, '#b8432f', 1.9, s * 7, -3, s * (12 + i * 2), -6 + i * 3, s * (14 + i * 2), 1 + i);
    oval(ctx, '#b8432f', 0, -5, 11, 6.5);
    oval(ctx, '#e8694a', -1.4, -6.4, 9, 4.4);
    for (const dx of [-3.4, 3.4]) {
      stroke(ctx, '#b8432f', 1.4, dx, -10, dx, -14);
      oval(ctx, '#ffffff', dx, -15, 2.4);
      oval(ctx, INK, dx + 0.6, -15, 1.1);
    }
    const lift = Math.sin(clock * 2.4) * 1.6;
    stroke(ctx, '#e8694a', 2.8, 9, -7, 16, -12 + lift);
    stroke(ctx, '#e8694a', 2.8, -9, -7, -15, -10 - lift);
    if (holds === 'bottle') {
      at(ctx, 19, -16 + lift, 1, () => {
        slab(ctx, '#4f9a7a', -4.4, -13, 9, 19, 3);
        slab(ctx, '#4f9a7a', -1.6, -20, 3.4, 8, 1);
        slab(ctx, '#c99a60', -1.6, -22, 3.4, 4, 1);
        slab(ctx, '#fdf3d6', -2.6, -9, 5.4, 12, 1);
        slab(ctx, 'rgba(255,255,255,0.5)', -3.4, -11, 1.2, 14, 0.6);
      }, 0.35);
    } else {
      stroke(ctx, '#3f7046', 1.6, 17, -13 + lift, 20, -28 + lift);
      oval(ctx, '#4f8a52', 20, -28 + lift, 3);
      for (let i = -2; i <= 2; i++) stroke(ctx, '#c77be0', 1.3, 20, -29 + lift, 20 + i * 1.7, -34 + lift);
    }
    oval(ctx, '#e8694a', 17, -13 + lift, 4, 3.2);
    oval(ctx, '#e8694a', -16, -11 - lift, 4, 3.2);
  });
}

/** The human tower: a base of uncles, and floors on it. `floors` is four, or seven and a girl. */
export function drawTower(ctx: Ctx, x: number, y: number, up: boolean, talking: boolean, clock: number): void {
  const sway = Math.sin(clock * 1.7) * (up ? 1.5 : 0.7);
  const man = (mx: number, my: number, i: number, arms: 'up' | 'down') => {
    at(ctx, mx, my, 0.36, () => {
      const shirt = i % 2 ? '#a83a4a' : '#8a2f42';
      for (const dx of [-5, 5]) stroke(ctx, dx < 0 ? '#cfc5b0' : '#f1eadb', 10, dx, -40, dx * 1.3, -2);
      if (arms === 'up') {
        for (const s of [-1, 1]) stroke(ctx, s < 0 ? '#661f30' : shirt, 9, s * 12, -76, s * 24, -86, s * 16, -104);
      }
      slab(ctx, '#661f30', -15, -82, 30, 42, 6);
      slab(ctx, shirt, -15, -82, 18, 42, 6);
      slab(ctx, '#241d28', -16, -48, 32, 12, 2);
      oval(ctx, ['#e9b48c', '#d9a070', '#f0c4a4'][i % 3], 0, -94, 12, 13);
      oval(ctx, ['#33241f', '#6a4a30', '#8a8290', '#a5602c'][i % 4], 0, -101, 13, 8);
      for (const ex of [-4, 4]) oval(ctx, INK, ex, -93, 1.7, 2);
      if (i % 3 === 0) slab(ctx, '#d9443f', -13, -103, 26, 5, 2);
    });
  };
  const step = 27;
  const plan = up ? [4, 4, 3, 3, 2, 2] : [4, 3];
  // Upper floors first, so each stands behind the shoulders that hold it.
  for (let f = plan.length - 1; f >= 0; f--) {
    const n = plan[f];
    const fy = y - 38 - f * step * 0.92;
    const lean = sway * f * 0.8;
    for (let i = 0; i < n; i++) man(x + (i - (n - 1) / 2) * 12.6 + lean, fy, f * 5 + i, 'up');
  }
  if (up) {
    const ny = y - 38 - plan.length * step * 0.92;
    person(ctx, x + sway * 5, ny, { ...CAST.nuria, tall: 0.36 }, { clock, arms: 'up', sitting: false });
  }
  // The base: everybody's uncle, pushing inwards.
  under(ctx, x, y, 52);
  for (let i = 0; i < 7; i++) {
    const lx = x + (i - 3) * 12;
    for (const dx of [-3, 3]) stroke(ctx, dx < 0 ? '#f1eadb' : '#cfc5b0', 4.6, lx + dx, y - 14, lx + dx * 1.2, y - 2);
    slab(ctx, '#33272b', lx - 6, y - 3, 12, 4, 2);
  }
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 8 - r; i++) {
      const mx = x + (i - (7 - r) / 2) * 12.4;
      const my = y - 32 + r * 9;
      const k = r * 8 + i;
      const strain = Math.sin(clock * 3 + k) * 0.8;
      oval(ctx, k % 2 ? '#a83a4a' : '#7a2638', mx, my + 6, 9, 11);
      stroke(ctx, '#e9b48c', 3, mx - 5, my, x + (mx - x) * 0.55, my - 13);
      oval(ctx, ['#e9b48c', '#d9a070', '#f0a890'][k % 3], mx, my - 7 + strain, 5, 5.6);
      oval(ctx, ['#33241f', '#6a4a30', '#8a8290', '#a5602c', '#e4dfd8'][k % 5], mx, my - 10.6 + strain, 5.4, 3.2);
    }
  }
  if (talking) oval(ctx, '#6b2430', x, y - 18, 2.6, 1.6 + Math.abs(Math.sin(clock * 12)) * 2);
}

/** His hat, wherever it is, and the cushions. */
export function drawHat(ctx: Ctx, x: number, y: number, tenant: boolean): void {
  at(ctx, x, y, 1, () => {
    if (tenant) {
      oval(ctx, '#d9534a', -9, -9, 7, 3.6, 0.2);
      oval(ctx, '#4f86a8', 8, -9, 7, 3.6, -0.2);
    }
    oval(ctx, '#4a3322', 0, 0, 17, 4.6);
    oval(ctx, '#6d4b31', -1, -1, 16, 3.6);
    slab(ctx, '#6d4b31', -9, -12, 18, 12, 4);
    slab(ctx, '#8b6545', -9, -12, 8, 12, 4);
    slab(ctx, '#c9453d', -9, -5, 18, 3.4);
  }, 0.08);
}

/** Àvia Morag's dog, who the house belongs to. */
export function drawDog(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  at(ctx, x, y, 1, () => {
    under(ctx, 0, 0, 34);
    oval(ctx, '#6a4a38', 8, -20, 25, 20);
    oval(ctx, '#8b6548', 3, -25, 19, 14);
    stroke(ctx, '#6a4a38', 6, 30, -14, 43, -24 + Math.sin(clock * 9) * 7);
    for (const dx of [-10, 6]) slab(ctx, '#8b6548', dx - 5, -16, 10, 17, 4);
    oval(ctx, '#8b6548', -10, -48, 17, 16);
    oval(ctx, '#e9dcc4', -19, -42, 12, 9);
    for (const [dx, t] of [[-22, 0.5], [6, -0.4]]) oval(ctx, '#4e3527', dx, -50, 6, 13, t);
    const sniff = talking ? Math.sin(clock * 20) * 0.8 : 0;
    oval(ctx, '#33241f', -27, -45 + sniff, 4.4, 3.4);
    for (const dx of [-14, -4]) {
      oval(ctx, '#ffffff', dx, -53, 3.2, 3.6);
      oval(ctx, INK, dx - 1, -52.4, 1.7, 2);
    }
    stroke(ctx, INK, 1.4, -24, -38, -16, -36);
    if (talking) stroke(ctx, '#d98a8a', 4, -20, -36, -20, -30);
    slab(ctx, '#c9453d', -20, -35, 20, 4, 2);
  });
}
