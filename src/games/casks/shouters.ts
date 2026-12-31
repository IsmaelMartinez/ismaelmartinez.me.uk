/**
 * Whoever is near enough to the other end of the telescope for it to be all
 * hands and faces: each is drawn here for that, in planes, round the middle of
 * the glass, whose rim is some 86 units off.
 */
import { once } from './inside';
import { letters } from './letters';
import { inked, poly, slab, stroke, type Ctx } from './pixels';
import { signed } from './signs';

type Skin = readonly [light: string, own: string, dark: string, deep: string];
const FAIR: Skin = ['#ffdcc0', '#eeb692', '#c07a64', '#824a4c'];
const TAN: Skin = ['#f8c49a', '#dc9a72', '#ae6c54', '#74424a'];
const INK = '#2a1a30';
/** As far as any of them reaches from the middle. */
const ALL = [92, 92, 92, 92] as const;

/** An eye, wide open. */
function eye(c: Ctx, dark: string, x: number, y: number, w: number, to = 0): void {
  slab(c, dark, x - 2, y - 2, w + 4, 12);
  slab(c, '#fffaf2', x, y, w, 8);
  slab(c, INK, x + w / 2 - 2 + to, y + 2, 4, 6);
}

/** One finger of a hand that is shut round something: its first joint and its second, with the light along the top of it. */
function finger(c: Ctx, [S, s, d, D]: Skin, x: number, y: number, w: number, h: number): void {
  poly(c, D, x, y, x + w - 2, y - 2, x + w + 2, y + 2, x + w + 2, y + h, x + w - 2, y + h + 2, x, y + h + 2);
  poly(c, s, x, y + 2, x + w - 2, y, x + w, y + 2, x + w, y + h, x, y + h);
  slab(c, S, x + 2, y + 2, w - 6, 2);
  slab(c, d, x, y + h - 2, w, 2);
  slab(c, d, x + w * 0.45, y + 2, 2, h - 2);
}

// ------------------------------------------------------------------ the bishop

const STONE = ['#f4e2b8', '#d8c098', '#a88c7c', '#6c5264'] as const;
/** The top of the steeple, from in front: an arch, half a bell in it, and what was sitting on the sill till somebody shouted. */
function steeple(c: Ctx): void {
  slab(c, '#8fcbe6', -90, -90, 180, 180);
  slab(c, '#c6e6ee', -90, -10, 180, 100);
  // Straight through, and out at the other side.
  poly(c, '#4b3a5e', -64, 90, -64, -36, -48, -66, -20, -82, 20, -82, 48, -66, 64, -36, 64, 90);
  poly(c, '#7fbede', -52, 90, -52, -22, -40, -44, -26, -52, -26, 90);
  // Half of a bell.
  slab(c, '#33263e', 20, -84, 6, 20);
  poly(c, '#5c3a30', 12, -66, 34, -66, 42, -50, 46, -20, 58, -6, 58, 2, -10, 2, -10, -6, 0, -20, 4, -50);
  poly(c, '#c98a3a', 14, -64, 32, -64, 38, -50, 42, -20, 54, -6, -6, -6, 4, -20, 8, -50);
  poly(c, '#f2c868', 14, -62, 20, -62, 16, -48, 12, -20, 4, -8, -4, -8, 6, -20, 10, -50);
  slab(c, '#8a5428', -8, -6, 64, 6);
  const [lit, own, dark, deep] = STONE;
  for (const side of [-1, 1]) {
    const x = side < 0 ? -90 : 58;
    slab(c, deep, side < 0 ? -60 : 56, -36, 4, 130);
    for (let j = 0; j < 7; j++) {
      slab(c, side < 0 ? own : dark, x, -36 + j * 18, 32, 16);
      slab(c, side < 0 ? lit : own, x + (j % 2) * 8, -36 + j * 18, 22, 4);
      slab(c, deep, x, -20 + j * 18, 32, 2);
    }
  }
  // Seven stones over it, each a little out of true.
  const ring = (i: number, r: number): [number, number] => [Math.cos((i / 7) * Math.PI) * r * -1, -36 - Math.sin((i / 7) * Math.PI) * r * 0.74];
  for (let i = 0; i < 7; i++) {
    const [a, b, d, e] = [ring(i, 62), ring(i + 1, 62), ring(i + 1, 98), ring(i, 98)];
    poly(c, deep, ...a, ...b, ...d, ...e);
    const [f, g, h, k] = [ring(i + 0.08, 64), ring(i + 0.92, 64), ring(i + 0.92, 98), ring(i + 0.08, 98)];
    poly(c, i > 4 ? dark : i % 2 ? own : lit, ...f, ...g, ...h, ...k);
  }
}
function belfry(c: Ctx, t: number): void {
  once(c, 'shout steeple', -90, -90, 180, 180, steeple);
  // Two who had been there since Easter.
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.3 + i * 0.45) % 1;
    const [x, y] = [-38 - k * 50, -4 - i * 16 - k * 40];
    const up = Math.sin(t * 16 + i * 2) > 0 ? -1 : 1;
    poly(c, '#5a5570', x - 8, y, x + 4, y - 4, x + 10, y, x + 2, y + 4);
    poly(c, '#e6e2ea', x - 2, y - 2, x + 6, y - 2, x + 2, y + 10 * up, x - 6, y + 12 * up);
    slab(c, '#5a5570', x - 12, y - 4, 6, 4);
  }
}

function bishop(c: Ctx, wide: boolean): void {
  const [S, s, d, D] = FAIR;
  // A cape, and a chain with nothing on the end of it.
  poly(c, '#4a2a62', -76, 90, -70, 58, -46, 40, 26, 40, 52, 58, 62, 90);
  poly(c, '#7d4a98', -72, 90, -66, 60, -44, 44, 24, 44, 46, 60, 54, 90);
  poly(c, '#a874c0', -72, 90, -66, 60, -44, 44, -28, 44, -46, 64, -50, 90);
  poly(c, '#5c3476', 24, 44, 46, 60, 54, 90, 30, 90, 30, 62);
  slab(c, '#d9486a', -12, 56, 4, 34);
  for (const y of [62, 74, 86]) slab(c, '#ffc8c0', -12, y, 4, 4);
  stroke(c, '#ffd766', 2, -36, 48, -26, 68, -10, 76, 6, 68, 16, 48);
  poly(c, D, -34, 34, 14, 34, 18, 50, -10, 58, -38, 50);
  poly(c, '#fffaf0', -34, 44, -10, 50, 14, 44, 16, 50, -10, 58, -36, 50);
  // Ears, and what is left over them.
  for (const [x, tone] of [[-48, S], [28, d]] as const) {
    poly(c, D, x - 2, -14, x + 6, -18, x + 14, -12, x + 14, 6, x + 4, 10, x - 2, 2);
    poly(c, tone, x, -12, x + 6, -16, x + 12, -10, x + 12, 4, x + 4, 8, x, 0);
  }
  // It has gone long: there is a great deal of mouth in it.
  const jaw = wide ? 44 : 38;
  poly(c, D, -42, -30, -30, -44, 12, -44, 26, -28, 28, 8, 20, jaw - 8, 4, jaw + 4, -20, jaw + 4, -36, jaw - 8, -44, 8);
  poly(c, s, -40, -28, -30, -42, 12, -42, 24, -28, 26, 8, 18, jaw - 8, 4, jaw + 2, -20, jaw + 2, -34, jaw - 8, -42, 8);
  poly(c, S, -40, -28, -30, -42, 4, -42, 8, -20, 6, 4, -36, 16, -42, 8);
  poly(c, d, 24, -28, 26, 8, 18, jaw - 8, 4, jaw + 2, 0, jaw - 4, 14, 24, 16, 0, 12, -26);
  for (const [x, w] of [[-46, 12], [18, 14]] as const) {
    poly(c, '#a9a2b4', x - 2, -24, x + 6, -40, x + w, -36, x + w - 2, -14, x + 4, -10);
    poly(c, '#fffaf0', x, -24, x + 6, -38, x + w - 4, -34, x + w - 6, -18, x + 4, -14);
  }
  // As small as they are allowed to be, and on the back foot.
  poly(c, '#4a2a62', -38, -40, -34, -58, -18, -68, 6, -68, 18, -58, 22, -40, 4, -46, -20, -46);
  poly(c, '#7d4a98', -34, -44, -30, -57, -16, -66, 6, -66, 14, -58, 18, -44, 4, -48, -20, -48);
  poly(c, '#b888cc', -30, -48, -28, -56, -16, -64, -4, -64, -14, -56, -18, -50);
  slab(c, '#4a2a62', -10, -72, 6, 6);
  // Brows up, where they go when one shouts.
  for (const x of [-32, 0]) {
    poly(c, '#a9a2b4', x, -24, x + 10, -34, x + 20, -28, x + 18, -22, x + 10, -26, x + 2, -20);
    poly(c, '#fffaf0', x + 2, -26, x + 10, -32, x + 18, -28, x + 10, -28);
    eye(c, D, x + 4, -16, 12, 2);
    slab(c, d, x + 4, -4, 14, 2);
  }
  poly(c, D, -8, -10, 0, -10, 8, 6, 2, 10, -12, 10, -14, 4);
  poly(c, '#f0a08c', -6, -10, -2, -10, 4, 6, 0, 8, -10, 8, -12, 4);
  slab(c, '#ffe4d0', -8, 0, 4, 4);
  slab(c, '#f0947c', -36, 4, 12, 6);
  // All gums, above and below, as pink as a ham.
  poly(c, '#6e2234', -30, 18, -20, 12, 8, 12, 18, 18, 14, jaw - 6, 4, jaw - 2, -18, jaw - 2, -26, jaw - 6);
  poly(c, '#38101e', -26, 22, 14, 22, 10, jaw - 10, -20, jaw - 10);
  poly(c, '#f08c94', -28, 18, -18, 14, 8, 14, 16, 18, 14, 22, 4, 20, -16, 20, -26, 22);
  slab(c, '#ffc4c2', -16, 14, 16, 2);
  poly(c, '#f08c94', -24, jaw - 8, -14, jaw - 12, 4, jaw - 12, 12, jaw - 8, 4, jaw - 4, -16, jaw - 4);
  poly(c, '#d9566a', -14, jaw - 12, -8, jaw - 18, 0, jaw - 18, 6, jaw - 12);
  slab(c, '#ffc4c2', -14, jaw - 10, 10, 2);
}

/** The loudhailer, seen from the end that is meant to be pointed at people, and a hand on it. */
function loudhailer(c: Ctx): void {
  const [S, s, d, D] = FAIR;
  const eight = (color: string, x: number, y: number, r: number) => poly(c, color, x - r * 0.42, y - r, x + r * 0.42, y - r, x + r, y - r * 0.42, x + r, y + r * 0.42, x + r * 0.42, y + r, x - r * 0.42, y + r, x - r, y + r * 0.42, x - r, y - r * 0.42);
  // His arm, out of a sleeve with a red edge.
  poly(c, '#4a2a62', 10, 92, 20, 62, 46, 60, 58, 92);
  poly(c, '#7d4a98', 14, 92, 24, 66, 42, 64, 52, 92);
  poly(c, '#a874c0', 14, 92, 24, 66, 30, 66, 24, 92);
  poly(c, '#d9486a', 20, 62, 44, 58, 46, 66, 22, 70);
  slab(c, '#5a4a56', 28, 36, 10, 22);
  eight(INK, 46, 14, 34);
  eight('#c9d4d8', 46, 14, 32);
  poly(c, '#ffffff', 32, -18, 46, -18, 24, 6, 14, 28, 14, 0);
  poly(c, '#8c98a8', 60, -18, 78, 0, 78, 28, 60, 46, 46, 46, 68, 22, 68, 4);
  eight('#8c2c3c', 47, 15, 25);
  eight('#d9534a', 48, 16, 22);
  poly(c, '#f58a6c', 38, -4, 50, -4, 32, 12, 26, 24, 26, 8);
  eight('#8c2c3c', 50, 18, 13);
  eight(INK, 51, 19, 10);
  poly(c, D, 20, 48, 26, 40, 46, 42, 50, 50, 46, 66, 26, 68, 20, 60);
  poly(c, s, 22, 50, 28, 42, 44, 44, 48, 50, 44, 64, 28, 66, 22, 60);
  poly(c, S, 22, 50, 28, 42, 36, 43, 32, 52, 24, 58);
  for (const y of [48, 54, 60]) slab(c, d, 34, y, 12, 2);
}

/** The sky behind the form, the stone he leans out over, and the arm. */
function leansOut(c: Ctx): void {
  const [S, s, , D] = FAIR;
  slab(c, '#7fbede', -90, -90, 180, 180);
  poly(c, '#b8dfee', -90, 0, 90, -50, 90, 90, -90, 90);
  poly(c, '#ffffff', -90, 30, -70, 16, -50, 20, -34, 8, -14, 16, 0, 34, -10, 42, -90, 42);
  poly(c, '#d8e8f2', -90, 34, -40, 30, -6, 38, -10, 44, -90, 44);
  // The stone he leans out over.
  slab(c, STONE[3], 62, -90, 4, 180);
  for (let j = 0; j < 10; j++) {
    slab(c, STONE[2], 66, -90 + j * 18, 30, 16);
    slab(c, STONE[1], 66, -90 + j * 18, 22, 4);
  }
  // The arm, from below, in purple and a bit of lace.
  poly(c, '#4a2a62', -30, 92, -18, 64, 30, 64, 44, 92);
  poly(c, '#7d4a98', -26, 92, -16, 68, 26, 68, 38, 92);
  poly(c, '#a874c0', -26, 92, -16, 68, 0, 68, -6, 92);
  poly(c, '#5c3476', 26, 68, 38, 92, 20, 92, 14, 68);
  slab(c, '#d9486a', -20, 60, 50, 6);
  for (let i = 0; i < 6; i++) poly(c, i % 2 ? '#e4dce6' : '#fffaf0', -20 + i * 8, 62, -12 + i * 8, 62, -14 + i * 8, 54, -18 + i * 8, 54);
  poly(c, D, -16, 56, -20, 34, -10, 22, 24, 22, 30, 36, 24, 56);
  poly(c, s, -14, 56, -18, 34, -8, 24, 22, 24, 28, 36, 22, 56);
  poly(c, S, -14, 56, -18, 34, -8, 24, 4, 24, -2, 38, -4, 56);
}
/** What was wrong with the form, which he has filled in and they have stamped. */
function refusal(c: Ctx, t: number): void {
  const [S, s, d, D] = FAIR;
  once(c, 'shout arm', -90, -90, 180, 180, leansOut);
  // Yellow, in the wind, and the one line of it that there was anything to put on.
  const w = (x: number) => Math.round(Math.sin(t * 5 + x * 0.05) * 1.4) * 2;
  const form = (color: string, by: number) => poly(c, color, -68 + by, -58 + by + w(0), 0, -64 + by + w(40), 62 - by, -58 + by + w(90), 60 - by, 34 - by + w(90), 0, 32 - by + w(40), -66 + by, 36 - by + w(0));
  form('#7a5a3a', -2);
  form('#ffe48a', 0);
  poly(c, '#fff4bc', -64, -54 + w(0), -10, -60 + w(30), -26, 28 + w(20), -62, 32 + w(0));
  slab(c, '#8a6a4a', -44, -52, 50, 6);
  for (const [y, long] of [[-36, 70], [-20, 78], [-4, 78], [12, 78]] as const) {
    slab(c, '#b8935a', -54, y, 10, 2);
    slab(c, '#d9b468', -40, y + 2, long + 6, 2);
  }
  // What he put was very probably clear when he said it.
  stroke(c, '#3f5f9a', 2, -28, -38, -22, -44, -18, -36, -10, -44, -6, -36, 2, -42, 6, -36, 14, -44, 18, -38, 28, -40, 34, -36);
  const [word, r] = [signed('refused'), '#c4303c'];
  const long = word.length * 14;
  for (const [y, i] of [[-22, 0], [4, 1]] as const) stroke(c, r, 3, -long / 2 - 4, y + 10, long / 2 + 4, y - 10 + i);
  for (const side of [-1, 1]) stroke(c, r, 3, side * (long / 2 + 4), side < 0 ? -12 : -32, side * (long / 2 + 4), side < 0 ? 14 : -6);
  // Banged on in a temper, and uphill.
  [...word].forEach((ch, i) => letters(c, ch, (i - (word.length - 1) / 2) * 14, -4 - Math.round(((i / (word.length - 1)) * 20 - 10) / 2) * 2, r, 2));
  // A thumb on this side of it, with a nail.
  poly(c, D, 0, 44, -10, 26, -8, 8, 2, 2, 12, 8, 12, 26, 22, 40);
  poly(c, s, 2, 42, -8, 26, -6, 10, 2, 4, 10, 10, 10, 26, 18, 40);
  poly(c, S, -4, 34, -8, 26, -6, 10, 2, 4, 4, 8, 0, 28);
  poly(c, '#ffeadc', -4, 12, 2, 6, 6, 10, 6, 18, -2, 20);
  slab(c, d, -2, 28, 10, 2);
}

export function drawBishop(c: Ctx, t: number, says: boolean, form: boolean): void {
  if (form) return refusal(c, t);
  belfry(c, t);
  const wide = says && Math.sin(t * 9) > -0.4;
  inked(c, 'shout bishop', +wide, -10, 4, ALL, k => bishop(k, wide));
  inked(c, 'shout hailer', 0, Math.sin(t * 9) > 0 ? 0 : 2, 6, ALL, loudhailer);
}

// ------------------------------------------------------------------ one hand of anybody's

/** A fist from in front: four knuckles standing next to one another and a thumb laid across them, `x`, `y` in the middle of it. */
export function fist(c: Ctx, [S, s, d, D]: Skin, x: number, y: number): void {
  poly(c, D, x - 18, y - 12, x - 12, y - 18, x + 12, y - 18, x + 18, y - 12, x + 18, y + 10, x + 10, y + 18, x - 12, y + 18, x - 18, y + 10);
  for (let i = 0; i < 4; i++) {
    const [a, top] = [x - 16 + i * 8, y - (i % 3 ? 16 : 14)];
    slab(c, i === 3 ? d : s, a, top, 6, 22);
    if (i < 3) slab(c, S, a, top, i ? 4 : 6, 6);
    slab(c, d, a, y + 2, 6, 2);
  }
  poly(c, D, x - 18, y + 2, x - 8, y - 2, x + 8, y + 2, x + 10, y + 10, x - 2, y + 14, x - 14, y + 16);
  poly(c, s, x - 16, y + 4, x - 8, y, x + 6, y + 4, x + 8, y + 8, x - 2, y + 12, x - 12, y + 14);
  poly(c, S, x - 16, y + 4, x - 8, y, x + 2, y + 3, x - 6, y + 6, x - 14, y + 10);
  slab(c, '#ffeee0', x + 2, y + 4, 4, 4);
}

// ------------------------------------------------------------------ Quim, one for the road

/** A glass by the foot of it, leaning by `lean`, with what was left when he thought of whose they were. */
function toast(c: Ctx, x: number, y: number, lean: number): void {
  const at = (...p: number[]) => p.map((v, i) => (i % 2 ? y + v : x + v - lean * (p[i + 1] / 60)));
  poly(c, INK, ...at(-3, 6, 3, 6, 3, -20, 16, -28, 18, -62, -18, -62, -16, -28, -3, -20));
  poly(c, '#dcecf0', ...at(-1, 4, 1, 4, 1, -20, 13, -30, 15, -60, -15, -60, -13, -30, -1, -20));
  poly(c, '#b0ccd8', ...at(8, -26, 13, -30, 15, -60, 9, -60));
  poly(c, '#a85e24', ...at(-2, -21, 2, -21, 13, -30, 14, -38, -14, -38, -13, -30));
  poly(c, '#f0a03a', ...at(-2, -23, 0, -23, 7, -30, 8, -38, -14, -38, -12, -31));
  poly(c, '#fff4d8', ...at(-14, -42, 14, -42, 14, -38, -14, -38));
  // Tide marks. He took his time.
  poly(c, '#ffffff', ...at(-12, -58, -8, -58, -7, -34, -11, -34));
  poly(c, '#fff4d8', ...at(-4, -50, 8, -51, 8, -49, -4, -48));
}

export function drawQuim(c: Ctx, t: number, says: boolean): void {
  const wide = says && Math.sin(t * 8) > -0.2;
  const up = Math.round(Math.sin(t * 3)) * 2;
  inked(c, 'shout quim', +wide, -14, 10, ALL, k => {
    const [S, s, d, D] = FAIR;
    // Tweed, and the shirt it no longer meets over.
    poly(k, '#33402e', -88, 92, -80, 58, -56, 42, 10, 42, 36, 56, 44, 92);
    poly(k, '#6f8a50', -84, 92, -76, 60, -54, 46, 8, 46, 30, 58, 38, 92);
    poly(k, '#a4bc78', -84, 92, -76, 60, -54, 46, -38, 46, -58, 64, -62, 92);
    poly(k, '#4c6240', 14, 48, 30, 58, 38, 92, 22, 92);
    poly(k, '#fff6e6', -36, 46, 0, 46, 8, 92, -26, 92);
    poly(k, '#d8c8bc', -8, 46, 0, 46, 8, 92, -4, 92);
    poly(k, '#33402e', -40, 44, -32, 46, -22, 92, -32, 92);
    poly(k, D, -36, 30, 4, 30, 4, 48, -14, 58, -36, 48);
    poly(k, s, -34, 30, 2, 30, 2, 46, -14, 54, -34, 46);
    // One ear, and the wool in front of it.
    poly(k, D, -64, -10, -54, -16, -44, -10, -44, 14, -54, 18, -62, 8);
    poly(k, S, -62, -8, -54, -14, -46, -8, -46, 12, -54, 14, -60, 6);
    poly(k, d, -56, -6, -50, -6, -50, 8, -54, 8);
    poly(k, D, -48, -26, 22, -26, 26, 4, 22, 30, 4, 44, -26, 44, -44, 28, -50, 0);
    poly(k, s, -46, -26, 20, -26, 24, 4, 20, 28, 4, 42, -26, 42, -42, 26, -48, 0);
    poly(k, S, -46, -26, -2, -26, 2, 4, -8, 20, -38, 24, -46, 2);
    poly(k, d, 14, -26, 20, -26, 24, 4, 20, 28, 8, 40, 10, 20, 16, 4);
    for (const [x, w] of [[-34, 16], [4, 14]] as const) {
      slab(k, d, x, 2, w, 4);
      eye(k, D, x + 2, -8, w - 4, 2);
      // Half down, since about four o'clock.
      slab(k, s, x, -10, w, 6);
      slab(k, D, x, -4, w, 2);
      poly(k, '#9d97aa', x - 4, -16, x + 6, -22, x + w + 2, -18, x + w + 2, -12, x + 6, -16, x - 2, -10);
      poly(k, '#ddd8e0', x - 2, -17, x + 6, -21, x + w, -18, x + 6, -18);
    }
    poly(k, '#ee6a5c', -42, 8, -30, 6, -22, 12, -26, 20, -40, 20);
    poly(k, '#ff9c86', -40, 8, -32, 8, -30, 14, -40, 14);
    poly(k, '#cf5850', 10, 8, 20, 6, 22, 16, 12, 18);
    // The nose of a man who has always meant to give it up on Monday.
    poly(k, '#8f3a40', -10, -6, 2, -6, 12, 8, 12, 18, 4, 24, -10, 24, -16, 16, -16, 8);
    poly(k, '#ee6a5c', -8, -4, 0, -4, 10, 8, 10, 16, 4, 22, -8, 22, -14, 15, -14, 8);
    poly(k, '#ff9c86', -8, -4, -2, -4, 2, 6, -4, 14, -12, 14, -14, 8);
    slab(k, '#ffe2d4', -8, 6, 6, 4);
    if (wide) {
      poly(k, '#5c1828', -24, 28, 8, 28, 4, 40, -20, 40);
      slab(k, '#fff6ea', -16, 28, 18, 4);
      slab(k, '#d9566a', -14, 36, 12, 4);
    } else stroke(k, '#7a2c34', 2, -20, 34, -8, 36, 4, 33);
    poly(k, '#8f8a9e', -38, 30, -28, 20, -8, 18, 4, 18, 18, 22, 24, 30, 10, 32, -6, 28, -24, 34);
    poly(k, '#f2eef0', -35, 29, -26, 22, -10, 20, -4, 25, -24, 31);
    poly(k, '#c8c2cc', 0, 20, 16, 24, 21, 29, 10, 30, -2, 26);
    // The cap.
    poly(k, '#33261e', -58, -20, -56, -40, -38, -56, -4, -60, 22, -48, 34, -34, 34, -24, 4, -28, -44, -24);
    poly(k, '#6c5640', -54, -22, -52, -39, -36, -53, -4, -57, 20, -46, 30, -34, 4, -34, -44, -28);
    poly(k, '#a08a66', -52, -30, -50, -39, -36, -51, -10, -55, -24, -44, -42, -36);
    poly(k, '#4c3a30', 4, -34, 30, -34, 30, -28, 4, -30, -44, -26, -44, -30);
    slab(k, '#a08a66', 10, -36, 14, 2);
    // His other hand where his wallet is, which comes to the same as his heart.
    poly(k, '#33402e', -88, 66, -72, 56, -46, 66, -40, 84, -64, 92, -88, 92);
    poly(k, '#6f8a50', -88, 70, -72, 60, -50, 69, -44, 82, -64, 90, -88, 92);
    poly(k, '#a4bc78', -86, 70, -72, 60, -54, 67, -74, 76);
    poly(k, '#fff6e6', -52, 66, -44, 64, -38, 80, -46, 84);
    poly(k, D, -44, 64, -30, 58, -4, 60, 0, 66, -2, 82, -22, 88, -40, 82);
    for (let i = 0; i < 4; i++) {
      poly(k, i > 2 ? d : s, -30, 60 + i * 6, -8 + (i % 3 ? 4 : 0), 61 + i * 6, -6 + (i % 3 ? 4 : 0), 65 + i * 6, -30, 65 + i * 6);
      slab(k, S, -30, 60 + i * 6, 14, 2);
    }
    poly(k, s, -42, 66, -30, 60, -26, 84, -38, 81);
    poly(k, S, -42, 66, -30, 60, -28, 72, -40, 76);
  });
  inked(c, 'shout toast', 0, 38, 24 + up, ALL, k => {
    // The sleeve, a cuff, and between his fingers three feet of glass.
    poly(k, '#33402e', -8, 72, -14, 20, 16, 16, 24, 72);
    poly(k, '#6f8a50', -4, 72, -10, 24, 12, 20, 20, 72);
    poly(k, '#a4bc78', -4, 72, -10, 24, 0, 22, 4, 72);
    poly(k, '#4c6240', 6, 40, 14, 34, 16, 44, 8, 52);
    poly(k, '#fff6e6', -14, 20, 14, 16, 16, 24, -12, 28);
    toast(k, -9, -16, -24);
    toast(k, 9, -14, 22);
    toast(k, 0, -20, 0);
    fist(k, FAIR, 0, 0);
  });
}

// ------------------------------------------------------------------ Dolors, with the bar shut

export function drawDolors(c: Ctx, t: number, says: boolean): void {
  const wide = says && Math.sin(t * 8) > 0;
  const sob = Math.round(Math.sin(t * 5)) * 2;
  inked(c, 'shout dolors', +wide, 0, 10 + sob, ALL, k => {
    const [S, s, d, D] = FAIR;
    const [plum, lit, deep] = ['#a83c54', '#d8687a', '#6a2440'];
    poly(k, '#3e1428', -90, 92, -84, 56, -58, 40, 48, 40, 74, 56, 82, 92);
    poly(k, plum, -86, 92, -80, 58, -56, 44, 46, 44, 70, 58, 78, 92);
    poly(k, lit, -86, 92, -80, 58, -56, 44, -40, 44, -62, 64, -66, 92);
    poly(k, deep, 46, 44, 70, 58, 78, 92, 56, 92, 52, 64);
    poly(k, '#aca0b4', -42, 92, -38, 56, -30, 42, -22, 42, -26, 58, 20, 58, 14, 42, 22, 42, 34, 58, 40, 92);
    poly(k, '#fffaf0', -38, 92, -34, 58, -28, 44, -24, 44, -28, 62, 22, 62, 30, 92);
    poly(k, '#d9d2d4', 22, 62, 16, 44, 20, 44, 32, 60, 37, 92, 28, 92);
    poly(k, D, -24, 28, 16, 28, 20, 46, -4, 60, -28, 46);
    poly(k, s, -22, 28, 14, 28, 16, 46, -4, 56, -25, 46);
    poly(k, d, -20, 34, 14, 34, 10, 42, -12, 44);
    // Red, up, and coming down.
    poly(k, '#4c1c20', -52, 6, -56, -24, -44, -50, -14, -62, 20, -60, 42, -44, 50, -18, 44, 8, 34, 0, -42, 4);
    poly(k, '#a83c28', -49, 4, -52, -24, -41, -47, -14, -58, 19, -56, 39, -42, 46, -18, 41, 2, 30, -20, -40, -14);
    poly(k, '#de6c3c', -49, -6, -51, -24, -41, -46, -16, -56, -4, -54, -28, -38, -40, -16);
    poly(k, '#4c1c20', -26, -56, -30, -70, -16, -82, 8, -84, 24, -74, 24, -60, 4, -52);
    poly(k, '#a83c28', -23, -57, -26, -69, -14, -79, 8, -80, 20, -72, 20, -61, 4, -56);
    poly(k, '#de6c3c', -23, -60, -26, -69, -14, -79, 2, -79, -10, -70, -14, -60);
    poly(k, '#ffd766', 18, -78, 26, -84, 28, -66, 22, -60);
    for (const [x, tone] of [[-50, S], [40, d]] as const) {
      poly(k, D, x - 2, -8, x + 4, -12, x + 10, -8, x + 10, 8, x + 4, 12, x - 2, 4);
      poly(k, tone, x, -6, x + 4, -10, x + 8, -6, x + 8, 6, x + 4, 9, x, 2);
      poly(k, '#ffd766', x + 2, 12, x + 8, 12, x + 10, 20, x + 5, 24, x, 20);
    }
    poly(k, D, -42, -24, 34, -26, 42, -8, 40, 14, 26, 34, 4, 44, -14, 44, -36, 34, -46, 14, -46, -8);
    poly(k, s, -40, -24, 32, -26, 40, -8, 38, 13, 24, 33, 4, 42, -14, 42, -34, 32, -44, 13, -44, -8);
    poly(k, S, -40, -24, 8, -25, 14, -4, 8, 16, -34, 24, -44, 12, -44, -8);
    poly(k, d, 32, -26, 40, -8, 38, 13, 24, 33, 4, 42, 0, 38, 20, 24, 28, 4, 24, -26);
    // Up in the middle, as far as they go.
    poly(k, '#6a2a24', -42, -10, -36, -18, -10, -28, -8, -22, -34, -10);
    poly(k, '#6a2a24', 36, -12, 30, -20, 4, -28, 2, -22, 28, -12);
    // Shut, and two lashes to each that the water has to go round.
    for (const x of [-32, 8]) {
      poly(k, '#e88c80', x - 2, 2, x + 24, 2, x + 20, 12, x + 2, 12);
      stroke(k, D, 3, x, -4, x + 6, 2, x + 16, 2, x + 22, -4);
      for (const q of [2, 11, 20]) stroke(k, D, 1, x + q, 2, x + q + (q - 11) * 0.3, 7);
    }
    poly(k, D, -10, -8, 2, -8, 8, 8, 4, 14, -10, 14, -16, 8);
    poly(k, '#ee8878', -8, -6, 0, -6, 6, 8, 2, 12, -9, 12, -13, 8);
    poly(k, '#ffb8a4', -8, -6, -4, -6, -2, 6, -10, 8);
    // The lower lip, which has come out to see what the matter is.
    if (wide) {
      poly(k, '#5c1828', -20, 34, -14, 20, 8, 20, 16, 34);
      slab(k, '#fff6ea', -12, 22, 18, 4);
    } else stroke(k, '#7a1c30', 3, -18, 30, -10, 22, 6, 22, 14, 30);
    poly(k, '#8a1c34', -18, 30, -8, 27, 6, 27, 14, 30, 8, 38, -10, 38);
    poly(k, '#d9344a', -14, 31, -7, 29, 5, 29, 10, 31, 6, 36, -8, 36);
    slab(k, '#ff8c90', -8, 30, 8, 2);
  });
  // It starts at her eyelids, as water does, and gives up on the way.
  const run = Math.floor(t * 10);
  for (const [x, way] of [[-22, -1], [20, 1]] as const) {
    const y = 14 + sob;
    const [a, b] = [x + way * 18, x + way * 46];
    for (const [color, w, dy] of [['#3f86b8', 6, 0], ['#7cc8ea', 4, 0], ['#e6faff', 2, -1]] as const) stroke(c, color, w, x, y + dy, a, y - 8 + dy, x + way * 34, y + 4 + dy, b, y + 28 + dy);
    for (let i = 0; i < 3; i++) {
      const k = ((run + i * 4) % 12) / 12;
      const [px, py] = [b + way * (k * 14 + i * 2), y + 30 + k * 40];
      poly(c, '#3f86b8', px, py - 6, px + 5, py + 2, px + 3, py + 6, px - 3, py + 6, px - 5, py + 2);
      slab(c, '#a8e4f8', px - 2, py, 4, 4);
      slab(c, '#ffffff', px - 2, py, 2, 2);
    }
    // And what of it goes straight down.
    slab(c, '#a8e4f8', x - way * 4, y + 4 + ((run % 6) * 4), 2, 4);
  }
  // A corner of her apron, for later.
  inked(c, 'shout apron', 0, 34, 68 + sob, ALL, k => {
    poly(k, '#3e1428', 20, 40, 30, 0, 56, -4, 60, 40);
    poly(k, '#a83c54', 24, 40, 33, 4, 52, 0, 56, 40);
    poly(k, '#aca0b4', -16, 40, -22, 12, -34, -22, -14, -14, -6, -26, 6, -10, 14, 12, 10, 40);
    poly(k, '#fffaf0', -13, 40, -18, 10, -28, -16, -13, -9, -6, -20, 2, -8, 4, 40);
    poly(k, '#d9d2d4', 2, 40, -2, 14, 2, -6, 10, 12, 8, 40);
    fist(k, FAIR, 12, 6);
  });
}

// ------------------------------------------------------------------ what the plumber has with him, and Jaume

/** The only thing he has that nobody could take for anything else, waved from below by a hand at `x`, `y`; and his cloth over the shoulder nearer to us. */
export function drawPlunger(c: Ctx, t: number, x: number, y: number): void {
  const swing = Math.round(Math.sin(t * 7) * 2) * 2;
  inked(c, 'shout plunger', swing, x, y, ALL, k => {
    const tip = swing + 6;
    stroke(k, '#6a3f2c', 6, -4, 34, tip, -18);
    stroke(k, '#d09a5c', 4, -4, 34, tip, -18);
    stroke(k, '#f2cc8e', 1, -6, 34, tip - 2, -18);
    poly(k, '#4a1420', tip - 6, -20, tip + 6, -20, tip + 8, -26, tip + 22, -32, tip + 24, -48, tip - 24, -48, tip - 22, -32, tip - 8, -26);
    poly(k, '#e0483e', tip - 5, -21, tip + 5, -21, tip + 7, -27, tip + 20, -33, tip + 22, -44, tip - 22, -44, tip - 20, -33, tip - 7, -27);
    poly(k, '#ff9478', tip - 20, -34, tip - 22, -43, tip - 8, -43, tip - 10, -32);
    poly(k, '#8c2832', tip + 6, -28, tip + 20, -33, tip + 22, -43, tip + 12, -43);
    slab(k, '#3a1420', tip - 24, -48, 48, 4);
    fist(k, FAIR, 0, 0);
  });
}
export function drawCloth(c: Ctx, x: number, y: number): void {
  inked(c, 'shout cloth', 0, x, y, ALL, k => {
    poly(k, '#fff8ea', -12, -8, 2, -14, 14, -8, 16, 8, 14, 44, -14, 48, -16, 10);
    poly(k, '#d2c6c0', 6, -12, 14, -8, 16, 8, 14, 44, 4, 46, 8, 10);
    poly(k, '#ffffff', -10, -6, 0, -11, 4, -4, -6, 6);
    for (const dy of [-2, 26, 34]) poly(k, '#d9443f', -15, dy + 3, 14, dy, 14, dy + 4, -15, dy + 7);
    for (let i = 0; i < 5; i++) slab(k, i % 2 ? '#d2c6c0' : '#fff8ea', -14 + i * 6, 46 - (i > 2 ? 2 : 0), 2, 6);
    stroke(k, '#d2c6c0', 1, -4, 0, -6, 22);
  });
}

/** The other one of a pair, sole towards us, with a thumb before it and four fingers round the back, and some of the sea still in it. */
export function drawWelly(c: Ctx, t: number, x: number, y: number): void {
  const shake = Math.round(Math.sin(t * 6)) * 2;
  inked(c, 'shout welly', shake, x, y, ALL, k => {
    const [S, s, d, D] = TAN;
    const q = shake;
    for (let i = 0; i < 4; i++) finger(k, TAN, -26, -14 + i * 9, 14, 6);
    // Its leg, leaning, and the foot of it up in the air.
    poly(k, '#1c4434', -18, 22, -20 + q, -34, -28 + q, -50, -24 + q, -66, 2 + q, -72, 28 + q, -62, 34 + q, -48, 28 + q, -40, 12 + q, -38, 16, 20);
    poly(k, '#4a9c5a', -15, 20, -17 + q, -34, -25 + q, -50, -21 + q, -63, 2 + q, -68, 25 + q, -59, 30 + q, -48, 26 + q, -43, 9 + q, -41, 12, 18);
    poly(k, '#9ad484', -15, 20, -17 + q, -34, -10 + q, -36, -7, 19);
    poly(k, '#2f7048', 4, 18, 2 + q, -36, 9 + q, -41, 12, 18);
    slab(k, '#1c4434', -17, 14, 30, 2);
    // The sole, with a stripe to every storm.
    poly(k, '#12302a', -24 + q, -52, -20 + q, -64, 2 + q, -70, 26 + q, -60, 31 + q, -50, 10 + q, -54);
    for (let i = 0; i < 5; i++) stroke(k, '#4f8a70', 1, -18 + i * 10 + q, -64 + Math.abs(i - 2) * 2, -14 + i * 9 + q, -56);
    // A palm under it all, the thumb, and as much of his jersey as goes up with them.
    poly(k, '#16283c', -18, 34, 20, 34, 34, 62, 4, 70);
    poly(k, '#3f7f9c', -15, 36, 17, 36, 30, 61, 5, 67);
    poly(k, '#6fb0c4', -15, 36, -4, 36, 12, 65, 5, 67);
    poly(k, '#f4f0e8', -9, 46, 22, 44, 25, 50, -5, 53);
    poly(k, D, -14, 38, -20, 22, -6, 10, 10, 8, 22, 16, 18, 38);
    poly(k, s, -12, 38, -18, 23, -6, 12, 9, 10, 19, 17, 15, 38);
    poly(k, S, -12, 38, -18, 23, -6, 12, 0, 12, -6, 26, -4, 38);
    poly(k, D, 18, 20, 22, 6, 14, -14, 4, -22, -2, -16, 4, -4, 6, 14);
    poly(k, s, 16, 20, 19, 6, 12, -13, 4, -19, 0, -15, 6, -5, 8, 14);
    poly(k, S, 8, 12, 6, -5, 0, -15, 4, -19, 7, -14, 11, 0);
    poly(k, '#ffe6cc', 2, -15, 5, -17, 9, -11, 6, -8);
    slab(k, d, 8, 0, 8, 2);
  });
  const k = (t * 0.8) % 1;
  const [dx, dy] = [x + 34 + shake, y - 44 + k * k * 90];
  poly(c, '#3f86b8', dx, dy - 5, dx + 4, dy + 1, dx + 2, dy + 5, dx - 2, dy + 5, dx - 4, dy + 1);
  slab(c, '#d6f6ff', dx - 2, dy, 2, 4);
}
