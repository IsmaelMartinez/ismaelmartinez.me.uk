/**
 * Everybody who has come down to the quay to shout something, one at a time,
 * through the telescope at the stern: the ship is too far off by now for faces.
 */
import { hash01 } from '../engine';
import { angelLook, drawHalo, SEATED } from './angels';
import { glow, oval, poly, slab, stroke, tone, words, type Ctx } from './brush';
import { fisher } from './crew';
import { drawTower } from './fiesta';
import type { Look, Moment } from './figure';
import { GERALD } from './gerald';
import { wideOf } from './letters';
import type { LineKey } from './lines/en';
import { CAST, drawDonkey, drawSheep, HAMISH, passer, person } from './people';
import { H, WIDTH } from './places';
import { PIXEL, weave, within } from './pixels';
import { drawVan } from './plumbing';
import { PLUMBER } from './plumber';
import { rowsOf } from './puppet';
import type { Frame } from './render';
import { paintFar, paintPlace } from './scene';
import { signed } from './signs';
import type { Speaker } from './story';
import { picture } from './tones';
import { ramonAs } from './trolls';

/** The goodbyes, in the order they are shouted in. */
export const SHOUTS: readonly LineKey[] = [
  'bye.nuria', 'bye.gap', 'bye.quim', 'bye.fisher', 'bye.fisher2', 'bye.fisher3', 'bye.dolors', 'bye.dolors2', 'bye.donkey', 'bye.plumber', 'bye.gerald', 'bye.gerald2', 'bye.piper', 'bye.best', 'bye.troll', 'bye.angels', 'bye.granny', 'bye.hamish', 'bye.butcher', 'bye.lawyer', 'bye.crowd',
  'sail.fernando'
];
/** What Ramon has kept is said again word for word, and he is still there while he says it. */
export const shouted = (key: LineKey | null | undefined): LineKey | null => (!key ? null : key.startsWith('cv.') ? 'bye.best' : SHOUTS.includes(key) ? key : null);

/** The middle of what can be seen through it, and how wide that is. */
export const VIEW = { x: 114, y: 152, r: 86 } as const;
const R = VIEW.r;
/** Where their feet are, from the middle. */
const FEET = 56;

const SINGLE: Look = { own: (m: Moment) => fisher(m, { straight: true }), tall: 0.62, wide: 1.15 };
const JAUME: Look = { own: (m: Moment) => fisher(m, { straight: true, combed: true, hurrah: true }), tall: 0.62, wide: 1.15 };

interface Scene {
  t: number;
  /** Seconds since they began, or enough of them for it to be over when nothing is to move. */
  age: number;
  talking: boolean;
}

/** The harbour and the square as they really are, painted once each: what is at the other end of a telescope is the place he has just left. */
const towns = new Map<'harbour' | 'square', HTMLCanvasElement>();
function town(c: Ctx, stage: 'harbour' | 'square', x: number, y: number): void {
  let made = towns.get(stage);
  if (!made) {
    // A sheet each, as on the road: whatever is far off is painted sky first, and the light is laid over the place alone.
    const sheet = (paint: typeof paintPlace) => {
      const own = Object.assign(document.createElement('canvas'), { width: WIDTH[stage] / PIXEL, height: H / PIXEL });
      const m = own.getContext('2d', { willReadFrequently: true })!;
      m.imageSmoothingEnabled = false;
      m.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
      paint(m, stage, 'sun');
      return own;
    };
    made = sheet(paintFar);
    made.getContext('2d')!.setTransform(1, 0, 0, 1, 0, 0);
    made.getContext('2d')!.drawImage(sheet(paintPlace), 0, 0);
    towns.set(stage, made);
  }
  c.imageSmoothingEnabled = false;
  c.drawImage(made, (x - R) / PIXEL, (y - R) / PIXEL, R, R, -R, -R, R * 2, R * 2);
}
/** So much sea between here and there makes everything behind them paler than they are. */
const HAZE = 'rgba(214,236,240,0.26)';

/** Over the roofs, for whoever is as high as that; and higher still, where there is only weather. */
function sky(c: Ctx, high: boolean): void {
  if (high) town(c, 'square', 760, 150);
  else town(c, 'harbour', 760, 88);
  slab(c, HAZE, -R, -R, R * 2, R * 2);
}

/** Which stretch of the quay each of them has come down to. */
const STANDS: Partial<Record<LineKey, number>> = {
  'bye.quim': 420, 'bye.fisher': 900, 'bye.fisher2': 932, 'bye.fisher3': 900, 'bye.dolors': 360, 'bye.dolors2': 360, 'bye.donkey': 850, 'bye.plumber': 600, 'bye.gerald': 160, 'bye.gerald2': 180,
  'bye.piper': 330, 'bye.best': 610, 'bye.troll': 610, 'bye.hamish': 690, 'bye.butcher': 240, 'bye.lawyer': 470, 'bye.crowd': 300
};
/** Neighbours a step behind whoever is shouting, since nobody comes down to a quay alone: where, and which. */
const BESIDE: Partial<Record<LineKey, readonly (readonly [x: number, who: number])[]>> = {
  'bye.quim': [[-66, 4]], 'bye.fisher': [[54, 1], [76, 6]], 'bye.fisher2': [[-52, 2], [-76, 7]], 'bye.fisher3': [[54, 1], [76, 6]], 'bye.dolors': [[-60, 5], [32, 3]], 'bye.dolors2': [[-66, 5]], 'bye.plumber': [[-66, 2], [22, 8]],
  'bye.gerald': [[66, 1], [-60, 6]], 'bye.gerald2': [[-64, 6], [58, 1]], 'bye.troll': [[-74, 3], [64, 7]], 'bye.best': [[-74, 3], [64, 7]], 'bye.hamish': [[-70, 0]], 'bye.lawyer': [[-60, 8], [66, 2]], 'bye.donkey': [[62, 4]]
};
function quay(c: Ctx, key: LineKey, t: number): void {
  town(c, 'harbour', STANDS[key] ?? 420, 246);
  (BESIDE[key] ?? []).forEach(([x, who], i) => {
    const waves = Math.sin(t * 5 + i * 2.1 + who) > -0.2;
    person(c, x, FEET - 10, passer(who), { face: x < 0 ? 1 : -1, clock: t + who, arms: waves ? 'up' : 'down' });
  });
  slab(c, HAZE, -R, -R, R * 2, R * 2);
}

/*
 * Whoever is shouting, from twice as near: every corner of the drawing is cut
 * again for the pixels there are now, so that nobody is made of bricks.
 */
let small: HTMLCanvasElement | null = null;
let large: HTMLCanvasElement | null = null;
function nearer(c: Ctx, [x, y]: readonly [x: number, y: number], draw: (c: Ctx) => void): void {
  const n = R;
  if (!small || !large) [small, large] = [n, n * 2].map(side => Object.assign(document.createElement('canvas'), { width: side, height: side }));
  const s = small.getContext('2d', { willReadFrequently: true })!;
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.clearRect(0, 0, n, n);
  s.imageSmoothingEnabled = false;
  s.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, n / 2, n / 2);
  draw(s);
  const from = new Uint32Array(s.getImageData(0, 0, n, n).data.buffer);
  const l = large.getContext('2d')!;
  const image = l.createImageData(n * 2, n * 2);
  const to = new Uint32Array(image.data.buffer);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const at = j * n + i;
    const p = from[at];
    const [up, right, left, down] = [j ? from[at - n] : 0, i < n - 1 ? from[at + 1] : 0, i ? from[at - 1] : 0, j < n - 1 ? from[at + n] : 0];
    const o = j * 4 * n + i * 2;
    const flat = up === down || left === right;
    to[o] = !flat && left === up ? up : p;
    to[o + 1] = !flat && up === right ? right : p;
    to[o + n * 2] = !flat && down === left ? left : p;
    to[o + n * 2 + 1] = !flat && right === down ? down : p;
  }
  l.putImageData(image, 0, 0);
  c.drawImage(large, x - n * 2, y - n * 2, n * 4, n * 4);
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
const TOWEL = rowsOf(`
  .wwwwwwwwwww
  wwwwwwwwwwwW
  rrrrrrrrrrrr
  wwwwwwwwwwwW
  wwwwwwwwwwWW
  rrrrrrrrrrrr
  WwwwwwwwwwWW
  .WWwwwwWWWW.
  ...WWWW.....`);
const BROGUE = rowsOf(`
  .....bBBb...
  ....bb..bb..
  ...bbbbbbbb.
  .bbbbbwbbbd.
  bbbbbbbwbbd.
  bbbbbbbbbbd.
  kkkkkkkk.kk.`);
const PLUM = rowsOf(`
  .rrr...rrr...rrr.
  rRrrrrrRrrrrrRrrr
  rrrrd.rrrrd.rrrrd
  .rdd...rdd...rdd.`);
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
    sky(c, true);
    drawTower(c, -8, 214, true, false, t, talking ? 'speaks' : 'reaches');
    const [bx, by] = [38, -34 + Math.round(Math.sin(t * 5)) * 2];
    stroke(c, '#6a3f30', 5, talking ? 0 : 7, 18, 26, by + 14);
    stroke(c, '#eec4a0', 3, talking ? 0 : 7, 18, 26, by + 14);
    slab(c, '#6a3f30', bx - 22, by - 22, 48, 38, 2);
    slab(c, '#fdf3d6', bx - 20, by - 20, 44, 34, 2);
    slab(c, '#d9c8a8', bx - 20, by + 10, 44, 4);
    words(c, signed('score'), bx + 2, by + 6, 24, '#a83a4c');
    return;
  }
  if (key === 'bye.gap') return thirdRow(c, t, 0.42);
  if (key === 'bye.angels') {
    // Straight enough for the two of them.
    sky(c, false);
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
  if (key === 'bye.granny') {
    // Table four, with the lights out so that he can see it.
    slab(c, '#1c1630', -R, -R, R * 2, R * 2);
    const f = Math.round(Math.sin(t * 9) + Math.sin(t * 5.3)) * 2;
    glow(c, 27, -30, 104 + f, '255,170,96');
    glow(c, 27, -30, 60 + f, '255,196,120');
    glow(c, 27, -36, 30, '255,226,160');
    slab(c, '#1c1630', -R, 58, R * 2, 40);
    person(c, -30, 44, CAST.granny, { face: 1, clock: t, talking, sitting: true, arms: talking ? 'hold' : 'fold' });
    slab(c, '#3a2028', -64, 32, 140, 6);
    slab(c, '#c98a52', -62, 30, 136, 6);
    slab(c, '#ffd090', -10, 30, 70, 2);
    for (const x of [-52, 60]) slab(c, '#5a3430', x, 38, 8, 50);
    // It really is a big one.
    slab(c, '#5a3430', 18, 24, 20, 6, 2);
    slab(c, '#e8dcc4', 21, -22, 14, 48);
    slab(c, '#fffaea', 21, -22, 8, 48);
    for (const [dx, long] of [[-2, 14], [12, 22], [6, 9]]) slab(c, '#fffaea', 21 + dx, -20, 4, long);
    slab(c, '#3a2028', 27, -28, 2, 6);
    poly(c, '#f08a3a', 28, -52 - f, 36, -34, 32, -26, 24, -26, 20, -34);
    poly(c, '#ffe58a', 28, -44 - f, 32, -33, 28, -28, 24, -33);
    // The game so far, and a chair with a pint to it and nobody in it.
    for (const [x, w] of [[-4, 12], [8, 8], [44, 12]]) {
      slab(c, '#3a2028', x - 2, 22, w + 4, 8);
      slab(c, '#fffaea', x, 23, w, 6);
      slab(c, '#3a2028', x + w / 2 - 1, 23, 2, 6);
    }
    return;
  }
  quay(c, key, t);
  if (key === 'bye.quim') {
    // One for the road, and one for whoever is not here to have his.
    nearer(c, [0, 10], n => {
      person(n, 0, FEET, CAST.quim, { face: 1, clock: t, talking, arms: 'up' });
      for (const side of [-1, 1]) {
        const [x, y] = [side * 24 - 6, -34];
        slab(n, '#4a3050', x - 2, y - 2, 16, 22);
        slab(n, '#e09a34', x, y + 4, 12, 14);
        slab(n, '#ffc862', x, y + 4, 4, 14);
        slab(n, '#a8622c', x + 10, y + 4, 2, 14);
        slab(n, '#fff6e4', x, y, 12, 4);
        // Four fingers round it.
        slab(n, '#4a3050', x - 2, y + 11, 16, 9);
        slab(n, '#eab08c', x, y + 12, 12, 7);
        slab(n, '#ffd2b0', x, y + 12, 12, 2);
        slab(n, '#b87458', x + 2, y + 15, 10, 1);
      }
    });
  } else if (key === 'bye.donkey') {
    // Three steps, and a turn, with as much of a partner as there is.
    const beat = Math.floor(t * 2.4) % 6;
    const x = [-22, -8, 6, 10, -4, -18][beat];
    drawDonkey(c, x, FEET - (beat % 3 === 0 ? 0 : 4), talking, t, 'easy');
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.35 + i / 4) % 1;
      words(c, NOTE[i % 2], -56 + i * 34 + Math.sin(k * 7 + i) * 6, -20 - k * 50, 15, i % 2 ? '#a83a4c' : '#2f5f8a');
    }
    // A daisy, for whoever asks him.
    const y = FEET - (beat % 3 === 0 ? 0 : 4) - 46;
    slab(c, '#4a8a4a', x - 58, y, 14, 2);
    for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) slab(c, '#ffffff', x - 64 + dx, y - 2 + dy, 6, 5);
    slab(c, '#ffd35c', x - 63, y - 1, 4, 4);
  } else if (key === 'bye.gerald2') {
    nearer(c, [-16, 36], c => {
      person(c, -20, FEET, GERALD.shop, { face: 1, clock: t, talking, arms: 'up' });
      slab(c, '#5a2036', -4, -46, 56, 34, 2);
      slab(c, '#c04a50', -2, -44, 52, 30);
      slab(c, '#e8836c', -2, -44, 52, 4);
      picture(c, BROGUE, { b: '#9a5a30', B: '#c9854a', d: '#5c341d', w: '#f6e6c8', k: '#33202c' }, 11, -36 - Math.max(0, Math.round(Math.sin(t * 5))) * 2);
    });
  } else if (key === 'bye.lawyer') {
    // Upright, which takes some getting used to for everybody.
    const up = Math.min(1, age / 0.9);
    nearer(c, [-36, 14], c => {
      person(c, -8, FEET + Math.round((1 - up) * 30) * 2, CAST.lawyer, { face: 1, clock: t, talking, arms: up < 1 ? 'down' : talking ? 'wide' : 'up' });
      // What it comes to so far.
      const long = 26 + Math.round(Math.min(1, age / 3) * 24) * 2;
      slab(c, '#5a4a56', 27, -44, 30, long + 4);
      slab(c, '#fffaea', 29, -42, 26, long);
      for (let y = -36; y < -46 + long; y += 6) slab(c, y > -48 + long ? '#b23f3c' : '#8a7f96', 32, y, 12 + ((y * 7) % 9 + 9) % 9, 2);
      slab(c, '#b23f3c', 32, -50 + long, 20, 4);
    });
  } else if (key === 'bye.butcher') {
    // Nobody has ever seen any of them before.
    nearer(c, [0, -4], c => {
      for (let i = 0; i < 5; i++) person(c, (i - 2) * 34, FEET + (i % 2) * 6, passer(i + 3), { face: i < 2 ? 1 : -1, clock: t + i, talking, arms: i % 2 ? 'fold' : 'hold' });
      for (let i = 0; i < 4; i++) {
        const y = 16 + Math.round(Math.sin(i * 1.9 + t * 2) * 1.5) * 2;
        picture(c, PLUM, { r: '#b0443c', R: '#f09a7c', d: '#6e2230' }, -70 + i * 34, y);
        slab(c, '#5a2a34', -70 + i * 34 - 2, y + 3, 4, 2);
      }
    });
  } else if (key === 'bye.fisher2') {
    drawBoat(c, 56, 40 + Math.round(Math.sin(t * 2)) * 2);
    nearer(c, [-10, 22], c => {
      person(c, 0, FEET, SINGLE, { face: 1, clock: t, talking, arms: 'up' });
      // He has gone the colour of his hat.
      for (let i = 0; i < 2; i++) {
        const k = (t * 0.5 + i / 2) % 1;
        slab(c, k < 0.6 ? '#ffffff' : '#e2f4f4', 22 + i * 10 + k * 8, -52 - k * 22, 4, 4);
      }
    });
  } else if (key === 'bye.fisher' || key === 'bye.fisher3') {
    slab(c, '#5a4a56', -66, 44, 14, 16, 3);
    slab(c, '#8a7a84', -64, 44, 4, 14, 2);
    oval(c, '#5a4a56', -59, 43, 10, 4);
    nearer(c, [8, 34], c => {
      person(c, 4, FEET, JAUME, { face: 1, clock: t, talking });
      // The other one of a pair. There is always another one.
      picture(c, WELLY, { g: '#4fa65e', G: '#2f7040', e: '#8fd08a', k: '#1d3a2a' }, -30, -50 - Math.round(Math.sin(t * 6)), j => (Math.sin(t * 6) > 0 ? 0 : j < 4 ? 1 : 0));
    });
  } else if (key === 'bye.dolors' || key === 'bye.dolors2') {
    const cries = key === 'bye.dolors2';
    drawDonkey(c, cries ? 64 : 76, FEET - 4, false, t, cries ? 'down' : 'easy');
    nearer(c, cries ? [20, 10] : [44, 36], c => {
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
      picture(c, GLOVE, GLOVES, cries ? -10 : -44, cries ? -2 : -50, cries ? undefined : j => Math.round((lean * (9 - j)) / 9));
    });
  } else if (key === 'bye.plumber') {
    // All of him, and the towel.
    drawVan(c, 60, FEET - 8, t);
    nearer(c, [22, 24], c => {
      person(c, -20, FEET + 8, PLUMBER.waves, { face: 1, clock: t, talking });
      const swing = Math.round(Math.sin(t * 7) * 4);
      picture(c, TOWEL, { w: '#fff6e0', W: '#d8c9b8', r: '#d9443f' }, 6, -32 - Math.abs(swing), j => Math.round((swing * j) / 9));
    });
  } else if (key === 'bye.gerald') {
    // As far as there is quay.
    const run = Math.min(1, age / 1.3);
    nearer(c, [-52, 26], c => {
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
    });
  } else if (key === 'bye.piper') {
    const beat = t * 9;
    person(c, 62, FEET - 8, CAST.horn, { face: -1, clock: t, arms: Math.sin(beat) > 0 ? 'hold' : 'down' });
    person(c, -64, FEET - 8, CAST.drummer, { face: 1, clock: t, arms: Math.sin(beat) > 0 ? 'up' : 'hold' });
    nearer(c, [0, 6], c => person(c, 0, FEET + 4, CAST.piper, { face: 1, clock: t, talking, stride: talking ? undefined : t * 4 }));
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.45 + i / 5) % 1;
      words(c, NOTE[i % 2], -60 + i * 28 + Math.sin(k * 7 + i) * 7, -26 - k * 46, 15, ['#a83a4c', '#2f5f8a', '#6a3f8a'][i % 3]);
    }
  } else if (key === 'bye.troll' || key === 'bye.best') {
    // As much of him as there is room for, in what somebody knitted.
    person(c, -10, 80, ramonAs({ mood: key === 'bye.best' ? (talking ? 'roar' : 'verse') : talking ? 'mild' : 'shy', hurt: 0, combed: true, scarf: true }), { face: 1, clock: t, talking });
  } else if (key === 'bye.hamish') {
    // To show that it can be done.
    const turn = t % 3.2;
    const up = Math.max(0, turn - 1);
    nearer(c, [44, 56], c => {
      person(c, -26, FEET, turn < 0.7 ? HAMISH.winds : turn < 1 ? HAMISH.heaves : CAST.hamish, { face: 1, clock: t, talking, arms: 'up' });
      if (turn < 1) drawSheep(c, 14, turn < 0.7 ? 22 : 6, Math.sin(turn * 14) * 0.2);
      else drawSheep(c, 12 + up * 58, -4 - up * 96 + up * up * 30, up * 6);
    });
    drawSheep(c, 60, FEET - 8, 0);
  } else {
    // Everybody else, and what they have agreed that he is called.
    for (let row = 1; row >= 0; row--) for (let i = 0; i < 6; i++) {
      const j = i + row * 4;
      const hop = Math.max(0, Math.sin(t * 7 + j * 1.9)) * 6;
      person(c, (i - 2.5) * 32 + row * 14, FEET + 14 - row * 14 - Math.round(hop / 2) * 2, passer(j), { face: i < 3 ? 1 : -1, clock: t + j, talking, arms: 'up' });
    }
    banner(c, t, -32, 0.84);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.55 + i / 3) % 1;
      const [hx, hy] = [-50 + i * 46 + k * 14, -8 - Math.sin(k * Math.PI) * 66];
      slab(c, '#3a3040', hx - 8, hy + 4, 16, 3, 1);
      slab(c, ['#4f6a86', '#7a5a44', '#a8433c'][i], hx - 5, hy - 2, 10, 7, 2);
    }
  }
}

/** The tower from the second row up, with the one in the middle of it who is not there. */
function thirdRow(c: Ctx, t: number, seen: number): void {
  sky(c, true);
  drawTower(c, 0, 98, true, false, t, 'reaches', undefined, seen);
}

/** The same place in it, from the window of the only house that can see it: over the kitchen, so that whoever is in there is in the picture too. */
export const GAP = { x: 420, y: 98 } as const;
const SPIED: readonly LineKey[] = ['gap.up', 'gap.arms', 'gap.shout', 'gap.back', 'gap.holds'];
export const gapAt = (key: LineKey | null | undefined): boolean => !!key && SPIED.includes(key);
export function drawGap(ctx: Ctx, f: Frame): void {
  const key = f.line?.key;
  if (!gapAt(key)) return;
  const wide = f.still || key !== 'gap.up' ? 1 : Math.min(1, 0.3 + f.line!.age * 4);
  through(ctx, GAP, f.still ? 0.4 : f.clock, wide, (c, t) => thirdRow(c, t, 0));
}

/** The one that he is to say is nice. */
function drawBoat(c: Ctx, x: number, y: number): void {
  slab(c, '#4f9fba', x - 24, y - 6, 56, 14);
  slab(c, '#a8dce4', x - 18, y - 2, 20, 2);
  poly(c, '#5a2430', x - 22, y - 14, x + 24, y - 14, x + 16, y - 2, x - 16, y - 2);
  poly(c, '#d9695c', x - 19, y - 12, x + 20, y - 12, x + 15, y - 4, x - 14, y - 4);
  slab(c, '#5a4a56', x - 10, y - 26, 22, 12);
  slab(c, '#fff6e4', x - 8, y - 24, 18, 10);
  slab(c, '#54708c', x - 4, y - 21, 8, 5);
}

function banner(c: Ctx, t: number, y: number, s: number): void {
  const b = Math.round(Math.sin(t * 3) * 1.5 * s) * 2;
  // It is as long as the name on it, which is the whole of what it is for.
  const near = s > 0.6;
  // With room round the letters for whichever end of it is up.
  const [size, high] = near ? [15, 16] : [8, 12];
  const half = wideOf('FERNANDO') * (near ? 2 : 1) + 8;
  for (const side of [-1, 1]) stroke(c, '#7a4a30', 3, (half - 6) * side, y + 66 * s, (half - 4) * side, y - side * b);
  poly(c, '#5a3440', -half, y - high + b, half, y - high - b, half, y + high - b, -half, y + high + b);
  poly(c, '#fff4d8', 2 - half, y - high + 2 + b, half - 2, y - high + 2 - b, half - 2, y + high - 2 - b, 2 - half, y + high - 2 + b);
  words(c, 'FERNANDO', 0, y + (near ? 10 : 6), size, '#c23a3c');
}

/** The same again from twice as far off, when they are a noise and some colours. */
function faraway(c: Ctx, t: number): void {
  town(c, 'harbour', 500, 96);
  slab(c, HAZE, -R, -R, R * 2, R * 2);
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
let rim: HTMLCanvasElement | null = null;
/** The dark that gathers at the edge of a glass, a dot at a time. */
function gather(side: number): HTMLCanvasElement {
  if (rim) return rim;
  rim = document.createElement('canvas');
  rim.width = rim.height = side;
  const c = rim.getContext('2d')!;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const far = Math.hypot(x + 0.5 - side / 2, y + 0.5 - side / 2) / (R / PIXEL);
    const k = Math.floor(Math.min(3, Math.max(0, (far - 0.72) * 11 + weave(x, y))));
    if (!k) continue;
    c.fillStyle = `rgba(28,18,52,${k * 0.17})`;
    c.fillRect(x, y, 1, 1);
  }
  return rim;
}

/** The view through it while one of them is shouting, and nothing the rest of the time. */
export function drawSpyglass(ctx: Ctx, f: Frame, says: (who: Speaker) => boolean): void {
  const key = shouted(f.line?.key);
  if (!key) return;
  const age = f.still ? 9 : f.line!.age;
  const t = f.still ? 0.4 : f.clock;
  const talks = (['nuria', 'fisher', 'dolors', 'gerald', 'piper', 'troll', 'gordon', 'hamish', 'crowd', 'quim', 'granny', 'lawyer', 'donkey', 'plumber'] as const).some(says);
  through(ctx, VIEW, t, f.still ? 1 : Math.min(1, 0.3 + age * 4), c => scene(c, key, { t, age, talking: talks }));
}

/** Whatever there is at the other end of it, with the brass round it. */
function through(ctx: Ctx, { x, y }: { x: number; y: number }, t: number, wide: number, paint: (c: Ctx, t: number) => void): void {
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
  paint(c, t);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(gather(side), 0, 0);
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
