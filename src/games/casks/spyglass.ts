/**
 * Everybody who has come down to the quay to shout something, one at a time,
 * through the telescope at the stern: the ship is too far off by now for faces.
 */
import { hash01 } from '../engine';
import { angelLook, drawHalo, SEATED } from './angels';
import { oval, poly, slab, stroke, tone, words, type Ctx } from './brush';
import { fisher } from './crew';
import { drawTower } from './fiesta';
import type { Look, Moment } from './figure';
import { GERALD } from './gerald';
import type { LineKey } from './lines/en';
import { CAST, drawDonkey, drawSheep, HAMISH, passer, person } from './people';
import { PIXEL, within } from './pixels';
import { rowsOf } from './puppet';
import type { Frame } from './render';
import type { Speaker } from './story';
import { picture } from './tones';
import { ramonAs } from './trolls';

/** The goodbyes, in the order they are shouted in. */
export const SHOUTS: readonly LineKey[] = ['bye.nuria', 'bye.fisher', 'bye.dolors', 'bye.dolors2', 'bye.gerald', 'bye.piper', 'bye.troll', 'bye.angels', 'bye.hamish', 'bye.crowd', 'sail.fernando'];

/** The middle of what can be seen through it, and how wide that is. */
export const VIEW = { x: 114, y: 152, r: 86 } as const;
const R = VIEW.r;
/** Where their feet are, from the middle. */
const FEET = 56;

const JAUME: Look = { own: (m: Moment) => fisher(m, { straight: true, combed: true, hurrah: true }), tall: 0.62, wide: 1.15 };

interface Scene {
  t: number;
  /** Seconds since they began, or enough of them for it to be over when nothing is to move. */
  age: number;
  talking: boolean;
}

function sky(c: Ctx, t: number, high: boolean): void {
  slab(c, '#8fd2e6', -R, -R, R * 2, R * 2);
  slab(c, '#a9e0ec', -R, -40, R * 2, R);
  slab(c, '#c8ecec', -R, 0, R * 2, R);
  for (const [x, y, s] of [[-60, -44, 1], [30, -62, 1.3], [66, -20, 0.8]] as const) {
    const at = ((x + t * 1.5 + 130) % 260) - 130;
    oval(c, '#e2f4f4', at + 6, y + 3, 26 * s, 6 * s);
    oval(c, '#ffffff', at, y, 22 * s, 6 * s);
    oval(c, '#ffffff', at + 6, y - 5, 12 * s, 6 * s);
  }
  if (high) for (const [x, w, wall] of [[-90, 40, '#e8b4a0'], [-46, 34, '#f0dcc0'], [38, 30, '#d8c4dc'], [66, 40, '#f2d8a0']] as const) {
    slab(c, wall, x, 52, w, 40);
    slab(c, tone(wall, -0.22), x, 52, 8, 40);
    poly(c, '#b8583f', x - 4, 52, x + 6, 40, x + w - 6, 40, x + w + 4, 52);
    poly(c, '#d97a58', x + w * 0.5, 40, x + w - 6, 40, x + w + 4, 52, x + w * 0.6, 52);
    slab(c, '#46607a', x + w * 0.5, 60, 8, 10);
  }
}

/** The street behind them, the quay under them, and the edge of it. */
function quay(c: Ctx, t: number, street = true): void {
  sky(c, t, false);
  if (street) for (const [x, w, top, wall] of [[-104, 46, -30, '#e8b4a0'], [-56, 40, -16, '#f0dcc0'], [-14, 46, -36, '#c8d2c0'], [34, 38, -20, '#f2d8a0'], [74, 40, -34, '#d8c4dc']] as const) {
    slab(c, wall, x, top, w, 80);
    slab(c, tone(wall, -0.2), x, top, 8, 80);
    poly(c, '#b8583f', x - 4, top, x + 8, top - 14, x + w - 8, top - 14, x + w + 4, top);
    poly(c, '#d97a58', x + w * 0.5, top - 14, x + w - 8, top - 14, x + w + 4, top, x + w * 0.64, top);
    for (const wx of [14, 27]) {
      slab(c, '#fff6e4', x + wx - 2, top + 10, 11, 15);
      slab(c, '#54708c', x + wx, top + 12, 7, 11);
      slab(c, '#8fb4c8', x + wx, top + 12, 3, 11);
    }
  }
  slab(c, '#d8c6a4', -R, 34, R * 2, 40);
  slab(c, '#efe0bc', -R, 34, R * 2, 3);
  for (let y = 44, r = 0; y < 72; y += 10, r++) {
    slab(c, '#bda98c', -R, y, R * 2, 2);
    for (let x = -R + (r % 2) * 16; x < R; x += 32) slab(c, '#bda98c', x, y - 8, 2, 8);
  }
  slab(c, '#f4e8c8', -R, 68, R * 2, 3);
  slab(c, '#8c7a78', -R, 71, R * 2, 20);
}

const NOTE = ['♪', '♪'];
const GLOVE = rowsOf(`
  .y.y.y..
  .y.y.yy.
  .yyyyyy.
  yyyyyyo.
  oyyyyyo.
  .oyyyo..
  ..yyyo..
  .YYYYY..
  ..yyo...
  ..yyo...`);
const GLOVES = { y: '#ffd94f', o: '#d99a35', Y: '#fff2a8' };
const WELLY = rowsOf(`
  .ggggG...
  .GGGGG...
  .eggGG...
  .eggGG...
  .eggGG...
  .eggGGg..
  .egggGGG.
  .egggggGG
  .kkkkkkkk`);

function scene(c: Ctx, key: LineKey, { t, age, talking }: Scene): void {
  if (key === 'bye.nuria') {
    // As high as it goes, so that he can see who it is from.
    sky(c, t, true);
    drawTower(c, -8, 214, true, false, t, talking ? 'speaks' : 'reaches');
    const [bx, by] = [38, -34 + Math.round(Math.sin(t * 5)) * 2];
    stroke(c, '#6a3f30', 5, 6, 10, 26, by + 14);
    stroke(c, '#eec4a0', 3, 6, 10, 26, by + 14);
    slab(c, '#6a3f30', bx - 22, by - 22, 48, 38, 2);
    slab(c, '#fdf3d6', bx - 20, by - 20, 44, 34, 2);
    slab(c, '#d9c8a8', bx - 20, by + 10, 44, 4);
    words(c, '9.5', bx + 2, by + 6, 24, '#a83a4c');
    return;
  }
  if (key === 'bye.angels') {
    // Straight enough for the two of them.
    sky(c, t, false);
    const y = 26 + Math.round(Math.sin(t * 1.2) * 1.5) * 2;
    const cloud = (color: string, by: number, dy: number) => {
      for (const [x, q, w, h] of [[-52, 13, 26, 12], [-24, 6, 30, 17], [8, 0, 32, 19], [40, -9, 30, 16], [62, -13, 18, 10]]) oval(c, color, x, y + q + 10 + dy, w - by, h - by * 0.7);
    };
    cloud('#a9c4dc', 0, 5);
    cloud('#e6f1f6', 2, 1);
    for (const [who, x, q, face] of [['remei', 42, -14, -1], ['gordon', -36, 8, 1]] as const) {
      person(c, x, y + q + SEATED, angelLook(who, who === 'gordon' ? (talking ? 'shout' : 'bless') : 'palm', 2), { face, sitting: true, talking: talking && who === 'gordon', clock: t });
      if (who === 'gordon') drawHalo(c, x - face * 4, y + q - 82, t, face);
    }
    cloud('#ffffff', 5, 6);
    return;
  }
  if (key === 'sail.fernando') return faraway(c, t);
  quay(c, t);
  if (key === 'bye.fisher') {
    slab(c, '#5a4a56', -66, 44, 14, 16, 3);
    slab(c, '#8a7a84', -64, 44, 4, 14, 2);
    oval(c, '#5a4a56', -59, 43, 10, 4);
    person(c, 4, FEET, JAUME, { face: 1, clock: t, talking });
    // The other one of a pair. There is always another one.
    picture(c, WELLY, { g: '#4fa65e', G: '#2f7040', e: '#8fd08a', k: '#1d3a2a' }, -30, -50 - Math.round(Math.sin(t * 6)), j => (Math.sin(t * 6) > 0 ? 0 : j < 4 ? 1 : 0));
  } else if (key === 'bye.dolors' || key === 'bye.dolors2') {
    const cries = key === 'bye.dolors2';
    drawDonkey(c, cries ? 64 : 76, FEET - 4, false, t, cries ? 'down' : 'easy');
    person(c, -14, FEET, CAST.dolors, { face: 1, clock: t, talking, arms: cries ? 'fold' : 'up' });
    if (cries) {
      // Two fountains, and the town has only the one.
      for (const side of [-1, 1]) for (let i = 0; i < 12; i++) {
        const k = (t * 1.1 + i / 12) % 1;
        slab(c, i % 3 ? '#5fb8e0' : '#e2f8ff', -10 + side * (8 + k * 44), -34 - Math.sin(k * 2.6) * 34 + k * 90, k < 0.2 ? 4 : 6, k < 0.2 ? 4 : 6);
      }
      for (const [x, w] of [[-52, 16], [28, 18]]) {
        oval(c, '#5fb0d0', x, FEET + 6, w + Math.sin(t * 5) * 2, 4);
        oval(c, '#a8e0f0', x - 2, FEET + 5, w * 0.6, 2);
      }
    }
    const lean = Math.round(Math.sin(t * 8) * 2);
    picture(c, GLOVE, GLOVES, cries ? -10 : -54, cries ? -2 : -54, cries ? undefined : j => Math.round((lean * (9 - j)) / 9));
  } else if (key === 'bye.gerald') {
    // As far as there is quay.
    const run = Math.min(1, age / 1.3);
    const x = -104 + run * 118;
    const skid = run === 1;
    if (!skid) person(c, x, FEET, GERALD.shop, { face: 1, clock: t, stride: age * 15, talking });
    else person(c, x, FEET, GERALD.shop, { face: 1, clock: t, talking });
    for (let i = 0; i < 4; i++) {
      const k = skid && age < 2 ? (age - 1.3) / 0.7 : skid ? 1 : (t * 2 + i / 4) % 1;
      if (k < 1) oval(c, '#f6ecd4', x - 22 - i * 9 - k * 10, FEET - 2 - k * 8, 7 * (1 - k * 0.7), 5 * (1 - k * 0.7));
    }
    // A spare. He has had it with him since the morning.
    const [bx, by] = [x + 36, 4 + Math.round(Math.sin(t * 7)) * 2];
    oval(c, '#5c1a28', bx, by, 17);
    oval(c, '#b8323a', bx, by, 15);
    oval(c, '#e8564a', bx - 1, by - 2, 13);
    oval(c, '#c43c40', bx, by, 9);
    for (const [dx, dy] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) slab(c, '#4a1420', bx + dx - 1.5, by + dy - 1.5, 4, 4);
    slab(c, '#ffc0a8', bx - 8, by - 12, 8, 2);
  } else if (key === 'bye.piper') {
    const beat = t * 9;
    person(c, 48, FEET - 6, CAST.horn, { face: -1, clock: t, arms: Math.sin(beat) > 0 ? 'hold' : 'down' });
    person(c, -50, FEET - 4, CAST.drummer, { face: 1, clock: t, arms: Math.sin(beat) > 0 ? 'up' : 'hold' });
    person(c, 0, FEET + 4, CAST.piper, { face: 1, clock: t, talking, stride: talking ? undefined : t * 4 });
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.45 + i / 5) % 1;
      words(c, NOTE[i % 2], -60 + i * 28 + Math.sin(k * 7 + i) * 7, -26 - k * 46, 15, ['#a83a4c', '#2f5f8a', '#6a3f8a'][i % 3]);
    }
  } else if (key === 'bye.troll') {
    // As much of him as there is room for, in what somebody knitted.
    person(c, 0, 74, ramonAs({ mood: talking ? 'mild' : 'shy', hurt: 0, combed: true, scarf: true }), { face: 1, clock: t, talking });
  } else if (key === 'bye.hamish') {
    // To show that it can be done.
    const turn = t % 3.2;
    const up = Math.max(0, turn - 1);
    person(c, -26, FEET, turn < 0.7 ? HAMISH.winds : turn < 1 ? HAMISH.heaves : CAST.hamish, { face: 1, clock: t, talking, arms: 'up' });
    if (turn < 1) drawSheep(c, 14, turn < 0.7 ? 22 : 6, Math.sin(turn * 14) * 0.2);
    else drawSheep(c, 12 + up * 58, -4 - up * 96 + up * up * 30, up * 6);
    drawSheep(c, 60, FEET - 8, 0);
  } else {
    // Everybody else, and what they have agreed that he is called.
    for (let row = 1; row >= 0; row--) for (let i = 0; i < 6; i++) {
      const j = i + row * 4;
      const hop = Math.max(0, Math.sin(t * 7 + j * 1.9)) * 6;
      person(c, (i - 2.5) * 32 + row * 14, FEET + 6 - row * 14 - Math.round(hop / 2) * 2, passer(j), { face: i < 3 ? 1 : -1, clock: t + j, talking, arms: 'up' });
    }
    banner(c, t, -40, 0.84);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.55 + i / 3) % 1;
      const [hx, hy] = [-50 + i * 46 + k * 14, -8 - Math.sin(k * Math.PI) * 66];
      slab(c, '#3a3040', hx - 8, hy + 4, 16, 3, 1);
      slab(c, ['#4f6a86', '#7a5a44', '#a8433c'][i], hx - 5, hy - 2, 10, 7, 2);
    }
  }
}

function banner(c: Ctx, t: number, y: number, s: number): void {
  const b = Math.round(Math.sin(t * 3) * 1.5 * s) * 2;
  for (const side of [-1, 1]) stroke(c, '#7a4a30', 3, 62 * s * side, y + 66 * s, 64 * s * side, y - side * b);
  poly(c, '#5a3440', -68 * s, y - 16 * s + b, 68 * s, y - 16 * s - b, 68 * s, y + 16 * s - b, -68 * s, y + 16 * s + b);
  poly(c, '#fff4d8', -68 * s + 2, y - 16 * s + 2 + b, 68 * s - 2, y - 16 * s + 2 - b, 68 * s - 2, y + 16 * s - 2 - b, -68 * s + 2, y + 16 * s - 2 + b);
  words(c, 'FERNANDO', 0, y + 6 * s, s > 0.6 ? 15 : 8, '#c23a3c');
}

/** The same again from twice as far off, when they are a noise and some colours. */
function faraway(c: Ctx, t: number): void {
  sky(c, t, false);
  slab(c, '#74a852', -R, 6, R * 2, 40);
  oval(c, '#74a852', -30, 8, 60, 22);
  oval(c, '#8fbe60', -18, 4, 40, 14);
  for (let i = 0; i < 9; i++) {
    const [x, h, wall] = [-88 + i * 20, 14 + Math.round(hash01(i, 5) * 5) * 2, ['#e8b4a0', '#f0dcc0', '#c8d2c0', '#f2d8a0', '#d8c4dc'][i % 5]];
    slab(c, wall, x, 34 - h, 18, h);
    slab(c, tone(wall, -0.2), x, 34 - h, 4, h);
    poly(c, i % 2 ? '#b8583f' : '#c46a48', x - 2, 34 - h, x + 4, 26 - h, x + 14, 26 - h, x + 20, 34 - h);
    slab(c, '#54708c', x + 8, 42 - h, 4, 6);
  }
  slab(c, '#efe0bc', -R, 34, R * 2, 4);
  slab(c, '#8c7a78', -R, 38, R * 2, 12);
  slab(c, '#3f9ab4', -R, 50, R * 2, 40);
  for (let i = 0; i < 14; i++) slab(c, i % 3 ? '#7cc8d4' : '#e2f6f2', -80 + hash01(i, 7) * 150 + Math.sin(t * 2 + i) * 3, 52 + Math.floor(hash01(i, 9) * 14) * 2, 10 + hash01(i, 11) * 12, 2);
  banner(c, t, -4, 0.5);
  const paint = ['#4f86a8', '#d9695c', '#f0ead8', '#5f9f7c', '#e6b445', '#7d62a0', '#c9453d'];
  for (let i = 0; i < 17; i++) {
    const x = -76 + i * 9;
    const hop = Math.max(0, Math.round(Math.sin(t * 7 + i * 1.9) * 2)) * 2;
    slab(c, '#3a3040', x, 30, 6, 6 - hop / 2);
    slab(c, paint[i % 7], x, 20 - hop, 6, 10);
    slab(c, '#eec4a0', x, 14 - hop, 6, 6);
    slab(c, ['#4a332b', '#dcae58', '#cf6a30', '#33262c'][i % 4], x, 12 - hop, 6, 3);
    slab(c, '#eec4a0', x - 2, (hop ? 10 : 14) - hop, 2, 8);
    slab(c, '#eec4a0', x + 6, (hop ? 10 : 14) - hop, 2, 8);
  }
}

let glass: HTMLCanvasElement | null = null;
let hole: HTMLCanvasElement | null = null;

/** The view through it while one of them is shouting, and nothing the rest of the time. */
export function drawSpyglass(ctx: Ctx, f: Frame, says: (who: Speaker) => boolean): void {
  const key = f.line?.key;
  if (!key || !SHOUTS.includes(key)) return;
  const age = f.still ? 9 : f.line!.age;
  const t = f.still ? 0.4 : f.clock;
  const wide = f.still ? 1 : Math.min(1, 0.3 + age * 4);
  const { x, y } = VIEW;
  const side = R + 2;
  if (!glass) {
    glass = document.createElement('canvas');
    glass.width = glass.height = side;
    hole = document.createElement('canvas');
    hole.width = hole.height = side;
  }
  // Round, which takes a picture of its own: a shape is laid a row at a time.
  const h = hole!.getContext('2d')!;
  h.setTransform(1, 0, 0, 1, 0, 0);
  h.clearRect(0, 0, side, side);
  h.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, side / 2, side / 2);
  oval(h, '#000000', 0, 0, R * wide);
  const c = glass.getContext('2d')!;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, side, side);
  c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, side / 2, side / 2);
  // Held by nobody, on a ship.
  c.translate(0, Math.round(Math.sin(t * 1.3) * 1.2) * 2);
  const talks = (['nuria', 'fisher', 'dolors', 'gerald', 'piper', 'troll', 'gordon', 'hamish', 'crowd'] as const).some(says);
  scene(c, key, { t, age, talking: talks });
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(hole!, 0, 0);
  c.restore();
  const ring = R * wide;
  oval(ctx, '#3a2430', x, y, ring + 9);
  oval(ctx, '#a5742c', x, y, ring + 7);
  oval(ctx, '#e8b44c', x - 1, y - 1, ring + 5);
  within(ctx, x - R - 10, y - R - 10, R, R + 4, () => oval(ctx, '#ffe9a0', x - 1, y - 1, ring + 5));
  oval(ctx, '#c08a34', x, y, ring + 3);
  oval(ctx, '#3a2430', x, y, ring + 2);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(glass, x / PIXEL - side / 2, y / PIXEL - side / 2);
  ctx.restore();
  // It has been cleaned with a sleeve.
  if (wide === 1) for (const [a, b, long] of [[-62, -36, 16], [-54, -46, 12]]) stroke(ctx, 'rgba(255,255,255,0.5)', 2, x + a, y + b, x + a + long, y + b - long);
}
