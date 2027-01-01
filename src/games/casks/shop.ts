/** Gerald's button shop from within: a very small room with four thousand drawers in it, every one of them labelled. */
import { hash01 } from '../engine';
import { dot, oval, poly, slab, stroke, tone, under, within, words, type Ctx } from './brush';
import { GERALD_HEAD, SHOE, SHOE_COLOURS } from './gerald';
import { board, BRASS, corners, frame, light, near, once, type Tint } from './inside';
import { PIXEL } from './pixels';
import { H, WIDTH } from './places';
import { letters, wideOf } from './letters';
import { boardFor, signed } from './signs';
import type { Weather } from './story';
import { mix, picture } from './tones';

const WIDE = WIDTH.shop;
const GROUND = 286;
const WALNUT = '#7a4a34';
const PAPER = '#5d8f86';
/** What lets the weather in: the window, and the glass in the door. */
const PANES = [[106, 92, 108, 84], [28, 144, 42, 66]] as const;
/** The wall of drawers, the counter in front of it and the way through to the back. */
const WALL = { x: 288, y: 30, w: 278, h: 256 };
const COUNTER = { x: 396, y: 232, w: 172 };
const BACK = { x: 578, y: 112, w: 42 };
const SHELF = { x: 632, y: 164, w: 108 };

/** From red round to rose, which is the order everything in here is in. */
const RAINBOW = ['#cf3f45', '#e0633c', '#ee8f3c', '#f3bb45', '#e6d65a', '#9cc455', '#52a45e', '#3f9c94', '#4f9fcb', '#4673b8', '#6a5cae', '#9a5aa8', '#d2628f'];
const hue = (k: number): string => {
  const at = Math.min(0.999, Math.max(0, k)) * (RAINBOW.length - 1);
  return mix(RAINBOW[Math.floor(at)], RAINBOW[Math.floor(at) + 1], at % 1);
};
const BUTTONS = {
  3: '.l. lkm .md',
  4: '.ll. lkmd mmkd .dd.',
  5: '.lll. lkmkd lmmmd mkmkd .ddd.',
  7: '..lll.. .lmmmd. lmkmkmd lmmmmmd lmkmkmd .mmmmd. ..ddd..',
  9: '..lllll.. .lmmmmmd. lmddddlmd lmdkmkldd lmdmmmldd lmdkmkldd lmmlllmdd .mmmmmdd. ..ddddd..'
} as const;
/** One button, so many pixels across, by its top left corner. */
const button = (ctx: Ctx, size: keyof typeof BUTTONS, color: string, x: number, y: number): void =>
  picture(ctx, BUTTONS[size], { l: tone(color, 0.5), m: color, d: tone(color, -0.34), k: tone(color, -0.68) }, x, y);

/** Striped paper with a button in every stripe, over panels up to a rail. */
function walls(ctx: Ctx): void {
  slab(ctx, PAPER, 0, 0, WIDE, 214);
  for (let x = 4, i = 0; x < WIDE; x += 20, i++) {
    slab(ctx, tone(PAPER, 0.08), x, 0, 10, 214);
    slab(ctx, tone(PAPER, -0.14), x + 14, 0, 2, 214);
    for (let y = 32 + (i % 2) * 12; y < 210; y += 24) {
      dot(ctx, tone(PAPER, 0.34), x + 4, y, 1);
      dot(ctx, tone(PAPER, 0.34), x + 2, y + 2, 3);
      dot(ctx, tone(PAPER, -0.2), x + 4, y + 4, 1);
    }
  }
  slab(ctx, tone(WALNUT, -0.1), 0, 208, WIDE, GROUND - 208);
  for (let x = 0; x < WIDE; x += 34) {
    slab(ctx, tone(WALNUT, -0.24), x + 4, 222, 26, 46);
    slab(ctx, tone(WALNUT, -0.48), x + 4, 222, 26, 2);
    slab(ctx, tone(WALNUT, -0.48), x + 4, 222, 2, 46);
    slab(ctx, tone(WALNUT, 0.12), x + 6, 266, 24, 2);
    slab(ctx, tone(WALNUT, 0.12), x + 28, 224, 2, 44);
  }
  board(ctx, tone(WALNUT, 0.1), 0, 208, WIDE, 8, 3);
  slab(ctx, tone(WALNUT, -0.5), 0, 216, WIDE, 2);
  board(ctx, tone(WALNUT, -0.06), 0, GROUND - 12, WIDE, 12, 5);
  // The ceiling comes down to a moulding that somebody dusts.
  slab(ctx, tone(WALNUT, -0.5), 0, 0, WIDE, 10);
  board(ctx, '#e6d2ac', 0, 10, WIDE, 8, 7);
  for (let x = 4; x < WIDE; x += 12) dot(ctx, '#b99a78', x, 14, 3);
  slab(ctx, 'rgba(46,18,50,0.34)', 0, 18, WIDE, 6);
}

/** Tiles laid by somebody who measured, meeting far off behind the counter. */
function tiles(ctx: Ctx): void {
  let y = GROUND;
  [8, 10, 12, 16, 28].forEach((high, r) => {
    const [a, b] = [y - 100, y + high - 100].map(v => v / 7.2);
    for (let i = -20; i < 20; i++) {
      const dark = (i + r) % 2 === 0;
      const c = dark ? '#96594a' : '#bb8d68';
      poly(ctx, c, 380 + i * a, y, 380 + (i + 1) * a, y, 380 + (i + 1) * b, y + high, 380 + i * b, y + high);
      slab(ctx, tone(c, 0.12), 380 + i * a + 2, y, a * 0.6, 2);
    }
    slab(ctx, 'rgba(60,26,40,0.42)', 0, y + high - 2, WIDE, 2);
    y += high;
  });
  slab(ctx, 'rgba(46,18,50,0.44)', 0, GROUND, WIDE, 4);
  // The mat, which is what one would expect.
  const [x, my] = [338, 324];
  oval(ctx, 'rgba(46,18,50,0.34)', x + 2, my + 3, 76, 15);
  oval(ctx, '#24505c', x, my, 76, 15);
  oval(ctx, '#3f7f88', x, my - 1, 74, 13);
  oval(ctx, '#e6cf98', x, my - 1, 64, 11);
  oval(ctx, '#3f7f88', x, my - 1, 60, 10);
  oval(ctx, '#57989c', x - 4, my - 3, 48, 6);
  oval(ctx, '#3f7f88', x, my - 1, 48, 7);
  for (const [dx, dy] of [[-18, -5], [8, -5], [-20, 2], [10, 2]]) slab(ctx, '#1f4450', x + dx, my + dy, 10, 4, 1);
}

/** The door as it is on this side: the same blue, and the same good news. */
function door(ctx: Ctx): void {
  const blue = '#3f6f96';
  slab(ctx, 'rgba(46,18,50,0.34)', 84, 132, 4, 154);
  slab(ctx, WALNUT, 14, 126, 70, 160);
  slab(ctx, tone(WALNUT, 0.3), 14, 126, 70, 2);
  slab(ctx, tone(WALNUT, 0.22), 14, 126, 2, 160);
  slab(ctx, '#223a56', 18, 130, 62, 156);
  slab(ctx, blue, 20, 134, 56, 150);
  slab(ctx, tone(blue, 0.34), 20, 134, 56, 2);
  slab(ctx, tone(blue, 0.34), 20, 134, 2, 150);
  slab(ctx, tone(blue, -0.34), 74, 136, 2, 148);
  slab(ctx, tone(blue, -0.46), 26, 142, 46, 70);
  slab(ctx, tone(blue, 0.3), 26, 212, 46, 2);
  for (const y of [222, 252]) {
    slab(ctx, tone(blue, -0.4), 28, y, 40, 24);
    slab(ctx, tone(blue, -0.1), 30, y + 2, 38, 22);
    slab(ctx, tone(blue, 0.24), 30, y + 22, 38, 2);
  }
  // The letter box, polished on Fridays; and the handle, on every other day.
  slab(ctx, BRASS.d, 36, 215, 24, 6);
  slab(ctx, BRASS.g, 36, 215, 24, 4);
  slab(ctx, BRASS.h, 36, 215, 20, 2);
  slab(ctx, BRASS.G, 68, 226, 6, 16);
  slab(ctx, BRASS.g, 68, 226, 2, 14);
  picture(ctx, '.gg. hggG gggG .GG.', BRASS, 66, 230);
  slab(ctx, '#b98a5c', 18, 284, 62, 4);
  slab(ctx, '#e6c48a', 18, 284, 62, 2);
  const [px, py, pw, ph] = PANES[1];
  ctx.clearRect(px, py, pw, ph);
}

/** Over the door, on a spring: it has not rung since March, and makes the most of it. */
export function bell(ctx: Ctx, since: number): void {
  const swing = Math.sin(since * 16) * 5 * Math.max(0, 1 - since / 1.4);
  stroke(ctx, BRASS.d, 2, 62, 112, 70, 106, 78, 108);
  stroke(ctx, BRASS.g, 1, 62, 111, 70, 105, 78, 107);
  picture(ctx, '..d.. .hg.. .hgG. hggGG hggGG ddddd ..k..', { ...BRASS, k: '#33293c' }, 73 + Math.round(swing / 2) * 2, 108);
}

/** The shop window, from behind: the awning's hem, the backs of things and a sill for the plant. */
function pane(ctx: Ctx): void {
  const [x, y, w, h] = PANES[0];
  slab(ctx, 'rgba(46,18,50,0.3)', x - 10, y - 8, w + 26, h + 24);
  slab(ctx, WALNUT, x - 8, y - 10, w + 16, h + 20);
  slab(ctx, tone(WALNUT, 0.34), x - 8, y - 10, w + 16, 2);
  slab(ctx, tone(WALNUT, 0.26), x - 8, y - 10, 2, h + 20);
  slab(ctx, tone(WALNUT, -0.46), x - 2, y - 2, w + 4, h + 4);
  ctx.clearRect(x, y, w, h);
  board(ctx, '#a5683f', x - 14, y + h + 6, w + 28, 8, 11);
  slab(ctx, '#d99a5c', x - 14, y + h + 6, w + 28, 2);
  slab(ctx, 'rgba(46,18,50,0.34)', x - 8, y + h + 14, w + 20, 6);
}

const SKIES: Record<Weather, readonly [string, string, string, string]> = {
  sun: ['#4fb0c9', '#2b8dba', '#d8c7a4', '#a98f7c'], rain: ['#5d7680', '#425b69', '#8d8c8c', '#62626e'], wind: ['#5f97ae', '#3a7391', '#c2b69c', '#918476'], fog: ['#b4c4c6', '#a5b8ba', '#b9beb8', '#9fa6a6']
};
/** What there is to see of the harbour through the window and the door: the sea, the light, a mast, and the quay with nobody buying buttons. */
export function outlook(ctx: Ctx, weather: Weather, sky: readonly string[], t: number, passing: (c: Ctx) => void): void {
  const [far, deep, quay, joint] = SKIES[weather];
  for (const [px, py, pw, ph] of PANES) within(ctx, px, py, pw, ph, () => {
    sky.forEach((c, i) => slab(ctx, c, 0, 80 + i * 13, 240, 140));
    if (weather === 'sun') {
      oval(ctx, '#fff6c4', 146, 116, 8);
      for (const [cx, cy, cw] of [[164, 128, 30], [172, 124, 16], [112, 126, 14], [30, 152, 22]]) slab(ctx, '#ffffff', cx, cy, cw, 4);
    } else if (weather !== 'fog') {
      const c = weather === 'rain' ? '#4a596a' : '#f4f0e4';
      for (let i = 0; i < 5; i++) {
        const left = ((i * 57 + t * (weather === 'wind' ? 30 : 4)) % 290) - 50;
        const cy = 104 + (i % 3) * 10;
        slab(ctx, tone(c, -0.2), left, cy + 2, 40, 4);
        slab(ctx, c, left + 4, cy, 30, 4);
        slab(ctx, c, left + 10, cy - 2, 12, 2);
      }
    }
    slab(ctx, far, 0, 142, 240, 6);
    slab(ctx, deep, 0, 146, 240, 20);
    for (let i = 0; i < 12; i++) slab(ctx, tone(far, 0.24), ((i * 37 + Math.floor(t * 2) * 2) % 236), 148 + (i % 4) * 4, 8 + (i % 3) * 4, 2);
    if (weather !== 'fog') {
      // The light on its rock, and a mast with an opinion about the water.
      poly(ctx, '#6a6a72', 108, 144, 114, 138, 128, 138, 134, 144);
      for (let i = 0; i < 4; i++) slab(ctx, i % 2 ? '#cf4a42' : '#f6efdc', 117, 114 + i * 6, 8, 6);
      slab(ctx, '#33293c', 116, 108, 10, 6);
      slab(ctx, weather === 'sun' ? '#cfe6ea' : '#ffe28a', 118, 108, 6, 4);
      slab(ctx, '#cf4a42', 118, 104, 6, 4);
      const bob = Math.round(Math.sin(t * 1.3) * (weather === 'wind' ? 2 : 1)) * 2;
      slab(ctx, '#8a5a40', 186, 130 + bob, 2, 24);
      poly(ctx, '#f6efdc', 190, 131 + bob, 190, 148 + bob, 202, 148 + bob);
      poly(ctx, '#3f7f5a', 172, 150 + bob, 210, 150 + bob, 204, 160 + bob, 178, 160 + bob);
      slab(ctx, '#f1e6cf', 172, 150 + bob, 38, 2);
    }
    slab(ctx, quay, 0, 162, 240, 60);
    slab(ctx, tone(quay, 0.3), 0, 162, 240, 2);
    for (let i = 0; i < 14; i++) slab(ctx, joint, 10 + ((i * 41) % 226), 168 + (i % 6) * 7, 12, 2);
    passing(ctx);
    // The hem of the awning, over the window alone.
    if (px > 100) for (let i = 0; i < 9; i++) {
      const c = i % 2 ? '#f7edd4' : '#cf4a42';
      slab(ctx, tone(c, -0.24), 106 + i * 12, py, 12, 8);
      slab(ctx, tone(c, -0.24), 108 + i * 12, py + 8, 8, 2);
    }
    if (weather === 'rain') {
      for (let i = 0; i < 26; i++) slab(ctx, '#a9bcc8', 20 + hash01(i, 3) * 196, 80 + ((hash01(i, 5) * 140 + t * 90) % 140), 1, 8);
      for (let i = 0; i < 7; i++) {
        const k = (t * 0.13 + i / 7) % 1;
        dot(ctx, '#dfeaf0', 36 + i * 28, py + k * k * ph, 1, 2);
      }
    }
    if (weather === 'wind') for (let i = 0; i < 5; i++) slab(ctx, '#ffffff', ((t * 130 + i * 60) % 260) - 30, 104 + i * 15, 18, 2);
    for (const dx of [0, 60]) poly(ctx, 'rgba(255,255,255,0.18)', px + dx + 16, py, px + dx + 30, py, px + dx - 14, py + ph, px + dx - 28, py + ph);
  });
  displayed(ctx);
  // The sign on the door, which he has turned round and is pleased with.
  once(ctx, 'open here', 18, 152, 62, 24, c => {
    const r = boardFor(15, 1, 'open');
    stroke(c, '#5a3a40', 1, 38, 166, 48, 154, 60, 166);
    slab(c, '#8a2f3a', 47 - r, 160, r * 2 + 4, 15, 1);
    slab(c, '#fdf3d6', 49 - r, 162, r * 2, 11);
    words(c, signed('open'), 49, 172.4, 9, '#b83a3c');
  });
}

/** What stands in the window has its back to us, and the name on the glass reads as it does from in here. */
function displayed(ctx: Ctx): void {
  once(ctx, 'displayed', 104, 90, 112, 94, c => {
    // Backwards, since it is for the street.
    for (const [text, x] of [[signed('glass1'), 188], [signed('glass2'), 132]] as const) if (text) {
      const made = document.createElement('canvas');
      [made.width, made.height] = [wideOf(text), 5];
      letters(made.getContext('2d')!, text, made.width / 2, 5, '#7a4c2c');
      c.save();
      c.scale(-1, 1);
      c.drawImage(made, -x - made.width, 110, made.width * 2, 10);
      c.restore();
    }
    // The backs of the cards, and the pins that hold them.
    for (const [x, thread] of [[110, '#cf4a42'], [136, '#4f9fcb'], [166, '#52a45e'], [192, '#9a5aa8']] as const) {
      poly(c, '#6a4a3a', x + 8, 156, x + 12, 156, x + 18, 176, x + 14, 176);
      slab(c, '#cdb48c', x, 152, 18, 22);
      slab(c, '#efdcb4', x, 152, 18, 2);
      slab(c, '#9c825f', x + 16, 154, 2, 20);
      poly(c, '#8a6244', x + 6, 156, x + 10, 156, x + 12, 176, x + 8, 176);
      for (const [dx, dy] of [[2, 158], [2, 166], [12, 158], [12, 166]]) dot(c, thread, x + dx, dy);
    }
    slab(c, '#c4844c', 106, 174, 108, 2);
    // One clean patch, as high as he can reach.
    for (const [x, y, w, h] of [[136, 126, 12, 2], [132, 128, 18, 14], [136, 142, 12, 2]]) slab(c, 'rgba(255,255,255,0.34)', x, y, w, h);
    slab(c, '#ffffff', 146, 122, 2, 6);
    slab(c, '#ffffff', 144, 124, 6, 2);
    slab(c, WALNUT, 158, 92, 4, 84);
    slab(c, tone(WALNUT, 0.3), 158, 92, 2, 84);
  });
}

/** A jar of buttons of one colour, and of no other, because he has checked. */
function jar(ctx: Ctx, x: number, foot: number, w: number, h: number, color: string, seed: number): void {
  const top = foot - h;
  slab(ctx, 'rgba(46,18,50,0.3)', x + 4, top + 6, w, h - 6, 3);
  slab(ctx, '#a9c4b8', x, top + 4, w, h - 4, 4);
  slab(ctx, tone(color, -0.4), x + 2, top + 10, w - 4, h - 12, 2);
  within(ctx, x + 2, top + 10, w - 4, h - 12, () => {
    for (let r = 0; r * 6 < h - 8; r++) for (let i = -1; i * 8 < w; i++) {
      const k = hash01(seed + r * 13 + i, 71);
      button(ctx, 4, k > 0.7 ? tone(color, 0.2) : k < 0.25 ? tone(color, -0.16) : color, x + 2 + i * 8 + (r % 2) * 4, foot - 10 - r * 6);
    }
  });
  slab(ctx, 'rgba(255,255,255,0.5)', x + 2, top + 8, 2, h - 14);
  slab(ctx, 'rgba(30,50,60,0.24)', x + w - 4, top + 8, 2, h - 12);
  slab(ctx, BRASS.G, x + 1, top, w - 2, 6, 1);
  slab(ctx, BRASS.g, x + 1, top, w - 2, 2, 1);
}

/** How far down the wall a row of them is, and how many there are in one. */
const up = (r: number): number => WALL.y + 14 + r * 12 + (r > 4 ? 6 : 0) + (r > 9 ? 6 : 0);
const cols = 20;
/** One of them, with a label and a button on it. */
function drawer(ctx: Ctx, r: number, i: number): void {
  const [dx, dy] = [WALL.x + i * 14, up(r)];
  const k = hash01(r * 29 + i, 73);
  // Behind his head they keep quiet.
  const wood = tone(k > 0.8 ? tone('#96603f', 0.12) : k < 0.2 ? tone('#96603f', -0.12) : '#96603f', r > 9 ? -0.2 : 0);
  slab(ctx, wood, dx, dy, 12, 10);
  slab(ctx, tone(wood, 0.26), dx, dy, 12, 2);
  slab(ctx, tone(wood, -0.3), dx, dy + 8, 12, 2);
  slab(ctx, tone(wood, 0.5), dx + 4, dy + 2, 4, 2);
  // A sample of what is inside, sewn on; paler towards the top.
  const c = tone(hue((i + 0.5 + (k - 0.5) * 0.7) / cols), 0.16 - r * 0.026);
  slab(ctx, c, dx + 4, dy + 4, 6, 4);
  slab(ctx, tone(c, 0.4), dx + 4, dy + 4, 2, 2);
  slab(ctx, tone(c, -0.4), dx + 8, dy + 6, 2, 2);
}
/** When one of them next slides out by itself, a little at a time, and how far he is with putting it back. It is never the one it was. */
export function sliding(t: number): { r: number; i: number; out: number; turns: boolean; pushes: boolean } | null {
  const s = (t % 26) - 20;
  if (t <= 0 || s < 0 || s > 4) return null;
  const n = Math.floor(t / 26) * 5;
  return { r: 11 + (n % 3), i: 13 + (n % 2), out: s < 1.2 ? Math.ceil(s / 0.4) : s < 3 ? 3 : Math.max(0, 3 - Math.ceil((s - 3) / 0.1)), turns: s >= 1.6, pushes: s >= 2.5 && s < 3.7 };
}
/** That one, over the hole it has come out of. */
export function slid(ctx: Ctx, r: number, i: number, out: number): void {
  if (!out) return;
  const [dx, dy] = [WALL.x + i * 14, up(r)];
  slab(ctx, '#3a2026', dx, dy, 12, out * 2);
  slab(ctx, 'rgba(46,18,50,0.4)', dx + 2, dy + 10 + out * 2, 12, 2);
  once(ctx, `drawer${r},${i}`, dx, dy, 12, 10, c => drawer(c, r, i), dx, dy + out * 2);
}

/** Five hundred of the four thousand, the rest being behind them. Red is on the left. */
function drawers(ctx: Ctx): void {
  const { x, y, w, h } = WALL;
  slab(ctx, 'rgba(46,18,50,0.4)', x + w + 6, y, 6, h);
  slab(ctx, tone(WALNUT, -0.56), x - 6, y - 6, w + 12, h + 6);
  // Three floors of them, with a moulding between, for whoever loses count.
  for (const r of [5, 10]) {
    slab(ctx, '#a5683f', x, up(r) - 7, w, 5);
    slab(ctx, '#d99a5c', x, up(r) - 7, w, 2);
  }
  for (let r = 0; r < 16; r++) for (let i = 0; i < cols; i++) {
    const [dx, dy] = [x + i * 14, up(r)];
    if (dx > 466 && dx < 520 && dy > 104 && dy < 166) continue;
    drawer(ctx, r, i);
  }
  // Deeper ones along the bottom, for coats.
  for (let i = 0; i < 9; i++) {
    const dx = x + i * 31;
    slab(ctx, '#935a3c', dx, y + 222, 28, 24);
    slab(ctx, tone('#935a3c', 0.34), dx, y + 222, 28, 2);
    slab(ctx, tone('#935a3c', 0.24), dx, y + 222, 2, 24);
    slab(ctx, tone('#935a3c', -0.3), dx, y + 244, 28, 2);
    slab(ctx, '#f6e8c6', dx + 6, y + 226, 16, 4);
    slab(ctx, '#a58e74', dx + 8, y + 228, 12, 1);
    button(ctx, 5, hue((i + 0.5) / 9), dx + 9, y + 233);
  }
  slab(ctx, tone(WALNUT, -0.3), x - 6, y + 246, w + 12, 10);
  slab(ctx, tone(WALNUT, 0.1), x - 6, y + 246, w + 12, 2);
  // What it stands between, and what holds it together at the top.
  for (const px of [x - 8, x + w]) {
    slab(ctx, WALNUT, px, y - 4, 8, h + 4);
    slab(ctx, tone(WALNUT, 0.36), px, y - 4, 2, h + 4);
    slab(ctx, tone(WALNUT, -0.4), px + 6, y - 4, 2, h + 4);
    for (const q of [y + 40, y + 120, y + 200]) dot(ctx, BRASS.g, px + 3, q);
  }
  slab(ctx, 'rgba(46,18,50,0.4)', x, y + 6, w, 4);
  board(ctx, '#8f5a3e', x - 14, y - 8, w + 28, 10, 13);
  slab(ctx, '#c98f5c', x - 14, y - 8, w + 28, 2);
  for (let q = x - 6; q < x + w + 6; q += 14) button(ctx, 3, BRASS.g, q, y - 5);
  // One is open, by the width of a thumb, and he knows which.
  const [ox, oy] = [x + 17 * 14 + 1, y + 116];
  slab(ctx, 'rgba(46,18,50,0.5)', ox - 2, oy + 8, 16, 6);
  slab(ctx, '#3a2026', ox, oy, 10, 4);
  stroke(ctx, '#f6e8c6', 1, ox + 2, oy + 2, ox + 4, oy, ox + 6, oy + 2, ox + 8, oy);
  slab(ctx, '#c4855a', ox - 1, oy + 4, 12, 8);
  slab(ctx, '#e6b07c', ox - 1, oy + 4, 12, 2);
  slab(ctx, '#f6e8c6', ox + 2, oy + 6, 6, 2);
}

/** His father, who has the same face and had the same waistcoat, in the one place in the wall that is not a drawer. */
function father(ctx: Ctx): void {
  slab(ctx, '#3a2026', 478, 112, 44, 54);
  slab(ctx, tone(WALNUT, 0.2), 476, 164, 48, 4);
  slab(ctx, '#e6b07c', 476, 164, 48, 2);
  frame(ctx, 479, 116, 42, 48, () => {
    slab(ctx, '#5f4638', 479, 116, 42, 48);
    slab(ctx, '#705442', 485, 122, 30, 24);
    const sepia = { h: '#cfc3ae', H: '#efe6d0', D: '#8f7c68', S: '#d3b088', s: '#b18a66', d: '#825f4c', n: '#e8caa0', p: '#b18a66', b: '#e6dcc4', g: '#4a3034', w: '#fff8e4', k: '#33242c', L: '#fff8e4', m: '#7a5a4a' };
    picture(ctx, GERALD_HEAD, sepia, 485, 121);
    // The moustache was his own. The buttons were the shop's.
    picture(ctx, '..hhhhh. .hHHhHHh hh.hhh.h', { h: '#d3c8b4', H: '#fff6e0' }, 497, 148);
    slab(ctx, '#463634', 486, 156, 28, 10);
    dot(ctx, '#fff0b8', 500, 156);
  });
}

/** On wheels, along a rail, and never left in the same place for two nights together. */
function ladder(ctx: Ctx): void {
  const [top, foot] = [44, 284];
  slab(ctx, 'rgba(46,18,50,0.34)', WALL.x, 50, WALL.w, 2);
  slab(ctx, BRASS.d, WALL.x, 48, WALL.w, 2);
  slab(ctx, BRASS.g, WALL.x, 45, WALL.w, 3);
  for (let x = WALL.x + 10; x < WALL.x + WALL.w; x += 64) slab(ctx, BRASS.h, x, 45, 14, 2);
  const side = (k: number) => [312 - k * 8, 336 + k * 8];
  for (const s of [0, 1]) stroke(ctx, 'rgba(46,18,50,0.36)', 5, side(0)[s] + 6, top + 4, side(1)[s] + 8, foot);
  for (let i = 0; i < 10; i++) {
    const k = (i + 0.7) / 10;
    const [l, r] = side(k);
    const y = top + k * (foot - top);
    slab(ctx, 'rgba(46,18,50,0.36)', l + 4, y + 5, r - l, 3);
    slab(ctx, '#d99a5c', l, y, r - l, 5);
    slab(ctx, '#f6c988', l, y, r - l, 2);
  }
  for (const s of [0, 1]) {
    stroke(ctx, '#85503a', 5, side(0)[s], top, side(1)[s], foot - 6);
    stroke(ctx, '#d99a5c', 2, side(0)[s] - 1, top, side(1)[s] - 1, foot - 6);
    oval(ctx, '#33293c', side(1)[s], foot - 2, 5);
    oval(ctx, BRASS.g, side(1)[s], foot - 2, 2);
    slab(ctx, BRASS.G, side(0)[s] - 3, 40, 6, 12, 2);
    slab(ctx, BRASS.h, side(0)[s] - 3, 40, 2, 8);
  }
}

/** March, up to the day he went for his lunch; and what time it was. */
function calendar(ctx: Ctx): void {
  const x = 232;
  slab(ctx, 'rgba(46,18,50,0.34)', x + 4, 88, 40, 52);
  slab(ctx, '#33293c', x + 18, 78, 2, 6);
  slab(ctx, '#fffaf0', x, 84, 40, 52);
  slab(ctx, '#c9453d', x, 84, 40, 16);
  slab(ctx, '#ee7a62', x, 84, 40, 2);
  words(ctx, signed('march'), x + 20, 97.5, 9, '#fffaf0');
  for (let i = 0; i < 24; i++) {
    const [dx, dy] = [x + 4 + (i % 6) * 6, 104 + Math.floor(i / 6) * 7];
    dot(ctx, i < 11 ? '#c4b6b4' : '#6f5f72', dx, dy, 2);
  }
  // The eleventh has a ring round it. The twelfth is waiting.
  for (const [dx, dy, w, h] of [[26, 116, 10, 2], [26, 122, 10, 2], [24, 118, 2, 4], [36, 118, 2, 4]]) slab(ctx, '#d9443f', x + dx, dy - 7, w, h);
  poly(ctx, '#d9ccb0', x + 40, 128, x + 40, 136, x + 30, 136);
  // Five past one, by a clock with a button for a face.
  oval(ctx, 'rgba(46,18,50,0.34)', x + 24, 172, 20);
  oval(ctx, '#7a4c2c', x + 20, 168, 20);
  oval(ctx, '#e2b04e', x + 19, 167, 18);
  oval(ctx, '#a5742c', x + 20, 168, 16);
  oval(ctx, '#fff6dc', x + 20, 168, 14);
  for (const [dx, dy] of [[0, -12], [11, 0], [0, 11], [-12, 0]]) dot(ctx, '#7a5a50', x + 19 + dx, 167 + dy);
}

/** The minute hand goes on. Nobody has asked it to stop. */
export function clockHands(ctx: Ctx, t: number): void {
  stroke(ctx, '#33293c', 2, 252, 168, 256, 162);
  const a = Math.floor(t) * (Math.PI / 30);
  stroke(ctx, '#33293c', 1, 252, 168, 252, 158);
  stroke(ctx, '#d9443f', 1, 252, 168, 252 + Math.sin(a) * 11, 168 - Math.cos(a) * 11);
}

/** A metre of button, and where somebody sat on it. */
function sofa(ctx: Ctx): void {
  const [x, y] = [170, 250];
  under(ctx, x, 298, 50);
  // What it stands on was made for a globe.
  for (const s of [-1, 1]) {
    poly(ctx, '#5a3428', x + s * 6, 272, x + s * 14, 272, x + s * 34, 298, x + s * 26, 298);
    stroke(ctx, '#a5683f', 2, x + s * 8, 272, x + s * 28, 297);
  }
  slab(ctx, '#7a4a34', x - 6, 266, 12, 30);
  slab(ctx, '#b9784a', x - 6, 266, 4, 30);
  const [edge, dark, red, lit, pale] = ['#4e1626', '#8a2434', '#c93a40', '#e8604f', '#ff9a78'];
  oval(ctx, edge, x, y + 9, 45, 27);
  oval(ctx, dark, x, y + 7, 43, 25);
  oval(ctx, edge, x, y, 45, 27);
  oval(ctx, lit, x, y - 1, 43, 25);
  oval(ctx, pale, x - 4, y - 4, 38, 20);
  oval(ctx, lit, x, y - 1, 38, 21);
  oval(ctx, dark, x, y - 1, 33, 18);
  oval(ctx, red, x + 1, y + 1, 32, 17);
  oval(ctx, lit, x + 6, y + 6, 20, 9);
  oval(ctx, red, x + 2, y + 2, 22, 11);
  for (const [dx, dy] of [[-11, -7], [9, -7], [-12, 6], [10, 6]]) {
    oval(ctx, edge, x + dx + 1, y + dy, 7, 4.4);
    oval(ctx, '#2a1020', x + dx + 1, y + dy + 1, 5, 3);
    slab(ctx, lit, x + dx - 2, y + dy + 3, 8, 2);
  }
  // The dent, which has two halves.
  oval(ctx, dark, x + 22, y - 17, 12, 5);
  oval(ctx, dark, x + 35, y - 11, 8, 5);
  oval(ctx, '#a82f3a', x + 22, y - 15, 9, 3);
  oval(ctx, '#a82f3a', x + 35, y - 9, 6, 3);
  slab(ctx, pale, x - 28, y - 16, 16, 2);
  slab(ctx, pale, x - 34, y - 14, 8, 2);
  // It says so on it.
  slab(ctx, 'rgba(46,18,50,0.34)', x - 13, 279, 32, 16);
  slab(ctx, '#fffaf0', x - 16, 277, 32, 16);
  slab(ctx, '#d9ccb0', x - 16, 291, 32, 2);
  picture(ctx, 'k..k..kkk. kk.k..k.k. k.kk..k.k. k..k..k.k. k..k..kkk.', { k: '#c9453d' }, x - 9, 280);
}

/** For whoever is waiting. Nobody has had to. */
function stool(ctx: Ctx): void {
  const x = 270;
  under(ctx, x, 298, 20);
  for (const s of [-1, 1]) {
    stroke(ctx, '#4a2a24', 5, x + s * 8, 262, x + s * 14, 296);
    stroke(ctx, '#a5683f', 2, x + s * 8 - 1, 262, x + s * 14 - 1, 295);
  }
  slab(ctx, '#85503a', x - 12, 282, 24, 4);
  slab(ctx, '#c4844c', x - 12, 282, 24, 2);
  oval(ctx, '#1f4450', x, 260, 19, 6);
  oval(ctx, '#2f6a74', x, 257, 19, 6);
  oval(ctx, '#57989c', x - 1, 256, 16, 4);
  dot(ctx, '#e6cf98', x - 2, 255, 2);
}

/** The arch to the back, where the kettle is. */
function arch(ctx: Ctx): void {
  const { x, y, w } = BACK;
  slab(ctx, WALNUT, x - 6, y - 8, w + 12, GROUND - y + 8, [20, 20, 0, 0]);
  slab(ctx, tone(WALNUT, 0.34), x - 6, y + 6, 2, GROUND - y - 6);
  slab(ctx, '#2f1c2a', x, y, w, GROUND - y, [18, 18, 0, 0]);
  slab(ctx, '#5a3034', x + 6, y + 26, w - 6, 92);
  slab(ctx, '#8a4a34', x + 14, y + 40, w - 14, 66);
  slab(ctx, '#c4783c', x + 22, y + 54, w - 22, 44);
  slab(ctx, '#7a4c2c', x + 16, y + 98, w - 16, 6);
  picture(ctx, '...kk... ..kkkk.. bbbbbb.b .bbbbbbB .bbbbBB. .bbbbB.. .BBBBB..', { k: '#33293c', b: '#e6d2ac', B: '#a58e74' }, x + 24, y + 84);
}

/** What hangs in it: buttons, on strings, in order. They stir after him. */
export function curtain(ctx: Ctx, t: number, stirred: number): void {
  const { x, y, w } = BACK;
  within(ctx, x, y, w, GROUND - y - 4, () => {
    for (let i = 0; i < 5; i++) {
      const c = hue((i + 0.5) / 5);
      const swing = (q: number) => Math.round(Math.sin(t * 1.5 + i * 0.7 - q * 0.02) * (0.4 + stirred * 2.4) * (q / 130)) * 2;
      const top = y + [6, 0, 0, 0, 6][i];
      for (let q = top - y, n = 0; q < 158; q += 12, n++) {
        const bx = x + 2 + i * 8 + swing(q);
        slab(ctx, '#a58e74', bx + 2, y + q, 2, 12);
        const color = tone(n % 4 === 3 ? '#f0dcb4' : c, -0.12);
        slab(ctx, tone(color, -0.36), bx, y + q + 4, 6, 6, 1);
        slab(ctx, color, bx, y + q + 4, 6, 4);
        slab(ctx, tone(color, 0.36), bx, y + q + 4, 2, 2);
      }
    }
  });
  slab(ctx, BRASS.g, x + 4, y + 1, w - 8, 2);
}

/** What people have left him in place of a pound. */
function deposits(ctx: Ctx): void {
  const { x, y, w } = SHELF;
  slab(ctx, 'rgba(46,18,50,0.36)', x + 6, 112, w + 2, 100);
  slab(ctx, '#5a3630', x - 4, 104, w + 8, 106);
  slab(ctx, '#8f5a3e', x, 124, w, 82);
  slab(ctx, '#c99a64', x, 124, w, 40);
  slab(ctx, '#e6be84', x + 6, 130, 38, 34);
  slab(ctx, '#a87850', x, 170, w, 36);
  slab(ctx, 'rgba(46,18,50,0.34)', x, 124, w, 4);
  slab(ctx, 'rgba(46,18,50,0.34)', x, 170, w, 4);
  slab(ctx, '#24505c', x - 8, 98, w + 16, 22);
  slab(ctx, '#3f7f88', x - 6, 100, w + 12, 18);
  slab(ctx, '#7ab8b4', x - 6, 100, w + 12, 2);
  words(ctx, signed('deposits'), x + w / 2, 114, 9, '#fff0c4');
  for (const q of [x, x + w - 6]) button(ctx, 3, BRASS.g, q, 106);
  for (const q of [y, 206]) {
    slab(ctx, '#d99a5c', x - 6, q, w + 12, 4);
    slab(ctx, '#f6c988', x - 6, q, w + 12, 2);
    slab(ctx, '#6a3c34', x - 6, q + 4, w + 12, 2);
  }
  // Teeth, in a glass, taking the air.
  picture(ctx, `
    .eeeeeeee.
    hg......gG
    hg......gG
    hgaaaaaagG
    hgpppppagG
    hgwpwpwpgG
    hgwwwwwwgG
    hgaakkkagG
    hgwwwwwagG
    hgpwpwppgG
    hgapppaagG
    .GGGGGGGG.`, { e: '#f6fff8', h: '#ffffff', g: '#cfe6e4', G: '#8fb0ba', a: '#a9d0d6', p: '#e8748a', w: '#fffdf4', k: '#4a2434' }, 680, y - 24);
  // A baby, back on Tuesday.
  frame(ctx, 706, y - 32, 30, 32, () => {
    slab(ctx, '#bcd8dc', 706, y - 32, 30, 32);
    picture(ctx, '...hh.... ..SSSS... .SSSSSS.. .SkSSkS.. pSSSSSSp. .SSmmSS.. ..SSSS... wwwwwwww.', { h: '#8a5a40', S: '#ffd9b8', k: '#33242c', p: '#f59a8c', m: '#c4485a', w: '#fffaf0' }, 713, y - 25);
  });
  // An umbrella, dry.
  poly(ctx, '#1c2038', 636, 192, 646, 184, 712, 190, 712, 198, 646, 202);
  poly(ctx, '#3f4a78', 638, 192, 647, 186, 710, 191, 710, 194);
  poly(ctx, '#6f7cae', 640, 191, 647, 187, 708, 191);
  stroke(ctx, '#1c2038', 1, 644, 194, 710, 195);
  slab(ctx, '#d9a33f', 690, 189, 4, 11);
  stroke(ctx, '#7a4c2c', 4, 712, 194, 730, 194, 736, 190, 733, 184);
  stroke(ctx, '#c4844c', 1, 712, 193, 729, 193);
  slab(ctx, '#d3d6da', 632, 191, 6, 2);
  // Every one with its ticket.
  for (const [q, up] of [[690, y + 2], [722, y + 2], [668, 202]]) {
    slab(ctx, '#fffaf0', q, up, 10, 7);
    slab(ctx, '#a58e74', q + 2, up + 3, 6, 1);
  }
  // Underneath, thread: every colour a button has ever been sewn on with.
  slab(ctx, tone(WALNUT, -0.5), x - 4, 212, w + 8, 74);
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 11; i++) {
      const c = tone(hue((i + 0.5) / 11), 0.12 - r * 0.1);
      const [sx, sy] = [x - 1 + i * 10, 215 + r * 16];
      slab(ctx, '#e6c48a', sx, sy, 8, 2);
      slab(ctx, c, sx + 1, sy + 2, 6, 8);
      slab(ctx, tone(c, 0.44), sx + 1, sy + 2, 2, 8);
      slab(ctx, tone(c, -0.34), sx + 5, sy + 2, 2, 8);
      slab(ctx, '#b98a5c', sx, sy + 10, 8, 2);
    }
    slab(ctx, '#a5683f', x - 4, 227 + r * 16, w + 8, 2);
  }
  slab(ctx, '#85503a', x - 6, 278, w + 12, 8);
  slab(ctx, '#c4844c', x - 6, 278, w + 12, 2);
}

/** The shoe with its laces done up, on a cushion; or where a shoe has kept the dust off. */
export function shoeOnShelf(ctx: Ctx, there: boolean, t: number): void {
  const [x, y] = [638, SHELF.y];
  if (!there) {
    once(ctx, 'clean patch', x - 6, y - 24, 44, 30, c => {
      // Five months of dust, less one shoe.
      for (const [dx, w] of [[-4, 6], [32, 5]]) slab(c, '#cdb99a', x + dx, y, w, 2);
      picture(c, SHOE, { L: '#c98f62', l: '#c98f62', d: '#c98f62', s: '#c98f62', i: '#c98f62', e: '#e6b888', h: '#e6b888' }, x + 2, y - 20);
      slab(c, '#fff0c4', x, y, 32, 2);
    });
    return;
  }
  once(ctx, 'deposit', x - 6, y - 32, 44, 44, c => {
    slab(c, '#5a2036', x - 2, y - 6, 36, 6, 2);
    slab(c, '#a83a4c', x - 2, y - 6, 36, 4, 2);
    slab(c, '#d9695c', x, y - 6, 30, 2);
    for (const dx of [-4, 32]) dot(c, '#f0c04c', x + dx, y - 4, 2);
        picture(c, SHOE, SHOE_COLOURS, x + 2, y - 26);
    slab(c, '#fffaf0', x + 10, y + 1, 12, 8);
    slab(c, '#c9453d', x + 12, y + 4, 8, 2);
  });
  // He polishes it.
  const k = t % 3.4;
  if (k > 0.5) return;
  const r = k < 0.12 || k > 0.36 ? 2 : 4;
  slab(ctx, '#ffffff', x + 24 - r, y - 14, r * 2 + 2, 2);
  slab(ctx, '#ffffff', x + 24, y - 14 - r, 2, r * 2 + 2);
}

/** The counter, glass in front, and what is on it. It stands in front of Gerald. */
export function counter(ctx: Ctx): void {
  const { x, y, w } = COUNTER;
  under(ctx, x + w / 2, 300, w / 2 + 4);
  once(ctx, 'counter', x - 8, 180, w + 18, 122, c => {
    slab(c, '#5a3630', x, y + 6, w, 62);
    for (let i = 0; i < 3; i++) {
      const px = x + 4 + i * 56;
      slab(c, '#8f5a3e', px, y + 10, 52, 48);
      slab(c, '#c98f5c', px, y + 10, 52, 2);
      slab(c, '#c98f5c', px, y + 10, 2, 48);
      slab(c, '#33202c', px + 4, y + 14, 44, 40);
      // Velvet, and the best of them on it.
      const cloth = ['#3a4478', '#7a2f4a', '#2f6a5c'][i];
      for (const [q, size] of [[0, 9], [1, 5]] as const) {
        const top = y + 16 + q * 21;
        slab(c, cloth, px + 6, top, 40, 18);
        slab(c, tone(cloth, 0.2), px + 6, top, 40, 2);
        slab(c, '#d99a5c', px + 4, top + 17, 44, 2);
        if (size === 9) for (const n of [0, 1]) button(c, 9, tone(hue((i * 2 + n + 0.6) / 6), 0.08), px + 7 + n * 20, top + 0);
        else for (const n of [0, 1, 2]) button(c, 5, ['#fff0c4', BRASS.g, '#c3ced3', '#f59a8c', '#a9d8c4', '#cfa8e0', '#ffd96a', '#8ec6e8', '#fffaf0'][i * 3 + n], px + 8 + n * 13, top + 5);
      }
      poly(c, 'rgba(214,238,238,0.22)', px + 16, y + 14, px + 26, y + 14, px + 10, y + 54, px + 4, y + 54, px + 4, y + 44);
    }
    slab(c, '#3a2026', x, 290, w, 10);
    slab(c, '#7a4a34', x, 290, w, 2);
    slab(c, BRASS.G, x - 2, 288, w + 4, 2);
    slab(c, BRASS.g, x - 2, 286, w + 4, 2);
    slab(c, '#a5683f', x - 6, y, w + 12, 8, 2);
    slab(c, '#e6b07c', x - 6, y, w + 12, 4, 2);
    for (const [q, long] of [[10, 34], [70, 26], [126, 30]]) slab(c, '#ffd9a0', x + q, y, long, 2);
    slab(c, '#6a3c34', x - 4, y + 6, w + 8, 2);
    // A brass yard along the edge, to settle arguments.
    slab(c, BRASS.G, x + 40, y + 4, 60, 2);
    for (let q = 0; q < 10; q++) dot(c, BRASS.d, x + 42 + q * 6, y + 4);
    jar(c, x, y, 24, 34, '#f3bb45', 3);
    // A bell to ring, and a pot of pencils, all of them the same length.
    picture(c, '...g... ..hgG.. .hgggG. hgggggG ddddddd', BRASS, x + 28, y - 10);
    till(c, x + 116, y);
  });
}

/** It goes up to a pound. */
function till(ctx: Ctx, x: number, foot: number): void {
  picture(ctx, `
    ......kkkkkkkkkkk......
    ......kwwwwrwwwwk......
    ......kwwwrrwwwwk......
    ......kwwwwrwwwwk......
    ......kwwwwrwwwwk......
    ....gghkwwrrrwwkhgg....
    ..hggggkkkkkkkkkggggG..
    .hgGGGGGGGGGGGGGGGGGGd.
    .hgGdgdgdgdgdgdgdgdGGd.
    .hgGGGGGGGGGGGGGGGGGGd.
    .hgwwGwwGwwGwwGwwGwwGdb
    .hgkkGkkGkkGkkGkkGkkGdb
    hggGGGGGGGGGGGGGGGGGGGd
    hgwwGwwGwwGrrGwwGwwGGGd
    hgkkGkkGkkGqqGkkGkkGGGd
    hgGGGGGGGGGGGGGGGGGGGGd
    ooooooooooooooooooooooo
    ommmmmmmmmmgGmmmmmmmmmo
    oOOOOOOOOOOdGOOOOOOOOOo
    ooooooooooooooooooooooo`, { k: '#33293c', w: '#fff6dc', r: '#d9443f', q: '#8a2434', h: BRASS.h, g: BRASS.g, G: '#c08a3a', d: BRASS.d, b: '#33293c', o: '#5a3428', m: '#a5683f', O: '#7a4a34' }, x, foot - 40);
}

/** On the shelf up there, where a hand can only get to them by ladder. */
function high(ctx: Ctx): void {
  for (const [x, w, from] of [[98, 132, 0], [626, 122, 0.52]] as const) {
    board(ctx, '#a5683f', x, 70, w, 6, 15);
    slab(ctx, '#e6b07c', x, 70, w, 2);
    slab(ctx, 'rgba(46,18,50,0.34)', x + 4, 76, w, 4);
    for (const q of [x + 12, x + w - 16]) poly(ctx, '#6a3c34', q, 76, q + 6, 76, q, 86);
    for (let i = 0; i < 4; i++) jar(ctx, x + 4 + i * 31, 70, 26, 32, hue(from + 0.04 + i * 0.13), i * 7 + x);
  }
}

const LIGHT: readonly Tint[] = [[0.42, 0.36, 0.52], [0.56, 0.48, 0.6], [0.7, 0.62, 0.7], [0.85, 0.78, 0.8], [1, 0.96, 0.9], [1.12, 1.07, 0.95], [1.22, 1.16, 0.98]];
const LAMPS = [160, 372, 566] as const;

function globe(ctx: Ctx, x: number): void {
  slab(ctx, '#2a1a26', x - 1, 10, 2, 28);
  picture(ctx, `
    .....gG.....
    ....ggGd....
    ..hhggGGdd..
    .hyyyyyyyyd.
    .yyWWWWyyyo.
    yyWWWWWWyyyo
    yyWWWWWWyyyo
    yyWWWWWyyyoo
    .yyyyyyyyoo.
    ..yyyyyooo..
    ....oooo....`, { ...BRASS, y: '#ffe7a0', W: '#fffdf0', o: '#f0b45c' }, x - 12, 36);
}

export function shopRoom(ctx: Ctx): void {
  walls(ctx);
  tiles(ctx);
  high(ctx);
  door(ctx);
  pane(ctx);
  calendar(ctx);
  drawers(ctx);
  father(ctx);
  ladder(ctx);
  arch(ctx);
  deposits(ctx);
  sofa(ctx);
  stool(ctx);
  const wide = WIDE / PIXEL;
  light(ctx, LIGHT, (x, y) => {
    let k = 2.4;
    for (const at of LAMPS) {
      const [dx, dy] = [Math.abs(x - at / PIXEL), y - 24];
      k = Math.max(k, 2.4 + 4.4 * near(1.3 - Math.hypot(dx * 0.95, dy * 0.62) / 72));
    }
    if (y > 143) for (const at of LAMPS) k = Math.max(k, 2.4 + 3.2 * near(1.2 - Math.hypot(x - at / PIXEL, (y - 156) * 2.6) / 80));
    // The window on the floor, his father's own lamp, and the shelf that everybody is meant to see.
    k = Math.max(k, 2.4 + 3.4 * near(1.2 - Math.hypot(x - 250, (y - 70) * 1.1) / 30));
    k = Math.max(k, 2.4 + 4 * near(1.2 - Math.hypot((x - 342) * 0.8, y - 76) / 44));
    return k - corners(x, y, wide) * 0.8;
  });
  for (const x of LAMPS) globe(ctx, x);
}

export function shopNear(ctx: Ctx): void {
  // Two more jars, for whoever leans on the window.
  for (const [x, w, c] of [[64, 50, '#7a3f5c'], [118, 36, '#3f5a7a'], [724, 48, '#7a5a34']] as const) {
    slab(ctx, '#1f1420', x - 2, H - 30, w + 4, 32, 4);
    slab(ctx, '#3a3444', x, H - 28, w, 30, 4);
    within(ctx, x + 4, H - 20, w - 8, 22, () => {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) button(ctx, 5, i % 3 ? c : tone(c, -0.24), x + 4 + i * 10 - (r % 2) * 5, H - 20 + r * 8);
    });
    slab(ctx, '#6a6478', x + 2, H - 26, 2, 26);
    slab(ctx, '#1f1420', x + 2, H - 32, w - 4, 6, 2);
    slab(ctx, '#7a5a38', x + 4, H - 30, w - 8, 2);
  }
}
