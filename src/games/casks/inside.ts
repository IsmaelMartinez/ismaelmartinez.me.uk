/** The Drookit Donkey from within, and the dining room of Can MacPuig. */
import { hash01 } from '../engine';
import { dot, masonry, oval, poly, slab, stroke, tone, under, within, words, type Ctx } from './brush';
import { paneOf, PIXEL, stamp, weave } from './pixels';
import { H, W, WIDTH } from './places';
import { letters } from './letters';
import { DOLORS, PACO } from './marks';
import { signed } from './signs';
import type { Weather } from './story';
import { picture } from './tones';

const WIDE = WIDTH.pub;
/** The window that lets the weather in, or a view of it. */
const WINDOW = { x: 106, y: 124, w: 56, h: 60 };

type Paint = Readonly<Record<string, string>>;

const kept = new Map<string, HTMLCanvasElement>();
/** Something that stands in front of somebody: painted once, where it is in the room, and laid down whole ever after, there or somewhere else. */
export function once(ctx: Ctx, name: string, x: number, y: number, w: number, h: number, draw: (c: Ctx) => void, toX = x, toY = y): void {
  let picture = kept.get(name);
  if (!picture) {
    picture = document.createElement('canvas');
    picture.width = w / PIXEL;
    picture.height = h / PIXEL;
    const c = picture.getContext('2d')!;
    c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, -x / PIXEL, -y / PIXEL);
    draw(c);
    kept.set(name, picture);
  }
  stamp(ctx, picture, toX, toY, 0, 0);
}

export type Tint = readonly [number, number, number];
/** What each step of the light does to a colour, from a corner nobody sweeps to right under the lamp. */
export const LAMPLIGHT: readonly Tint[] = [[0.4, 0.35, 0.52], [0.54, 0.46, 0.6], [0.69, 0.6, 0.69], [0.84, 0.77, 0.79], [1, 0.96, 0.9], [1.14, 1.08, 0.94], [1.26, 1.19, 0.98]];
export const CANDLELIGHT: readonly Tint[] = [[0.36, 0.38, 0.62], [0.5, 0.48, 0.7], [0.66, 0.6, 0.76], [0.84, 0.75, 0.82], [1.04, 0.92, 0.86], [1.24, 1.08, 0.86], [1.42, 1.24, 0.9]];

/** How much of a step the weave at the edge of it takes up. */
const FRAY = 0.42;
/** Lets the light into a painted room in steps that fray into one another. Sizes and places are in pixels, and holes stay holes. */
export function light(ctx: Ctx, steps: readonly Tint[], level: (x: number, y: number) => number, from = 0, to = ctx.canvas.width): void {
  const pane = paneOf(ctx);
  [from, to] = [Math.max(from, pane[0]), Math.min(to, pane[1])];
  if (to <= from) return;
  const [w, h] = [to - from, ctx.canvas.height];
  const image = ctx.getImageData(from, 0, w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const by = steps[Math.min(steps.length - 1, Math.max(0, Math.floor(level(from + x, y) + weave(from + x, y) * FRAY)))];
      for (let q = 0; q < 3; q++) image.data[i + q] *= by[q];
    }
  }
  ctx.putImageData(image, from, 0);
}

export const near = (k: number) => Math.min(1, Math.max(0, k));

/** How much of the light never gets as far as the corners of a room so many pixels wide: cut across them in straight lines, as a shadow falls. */
export function corners(x: number, y: number, wide: number): number {
  const side = Math.min(x, wide - x);
  return Math.max(1.9 * near(1.05 - side / 44 - y / 150), 1.5 * near(1.05 - side / 58 - (180 - y) / 34));
}

const OAK = '#6b4238';
const BEAM = '#5a3834';
const PLASTER = '#c4925f';
export const BRASS = { h: '#ffeeb0', g: '#f0c04c', G: '#b9812f', d: '#7a4c2c' };

/** A board: a lit edge, a dark one, and as much grain as its length wants. */
export function board(ctx: Ctx, color: string, x: number, y: number, w: number, h: number, seed: number): void {
  slab(ctx, color, x, y, w, h);
  for (let i = 0; i < w / 46; i++) {
    const long = 10 + Math.floor(hash01(seed + i, 21) * 14) * 2;
    const gx = x + hash01(seed + i, 23) * Math.max(0, w - long);
    const gy = y + 4 + Math.floor(hash01(seed + i, 25) * Math.max(0, (h - 8) / 2)) * 2;
    if (h > 7) slab(ctx, tone(color, i % 3 ? -0.16 : 0.12), gx, gy, Math.min(long, w), 2);
  }
  slab(ctx, tone(color, 0.2), x, y, w, 2);
  slab(ctx, tone(color, -0.38), x, y + h - 2, w, 2);
}

/** Boards laid along a room, wider the nearer they are, with nails where one ends and the next begins. */
export function boards(ctx: Ctx, color: string, wide: number, top: number, rows: readonly number[], seed: number): void {
  let y = top;
  rows.forEach((high, r) => {
    for (let x = -Math.floor(hash01(seed + r, 27) * 60) * 2, i = 0; x < wide; i++) {
      const w = 90 + Math.floor(hash01(seed + r * 17 + i, 29) * 50) * 2;
      const k = hash01(seed + r * 17 + i, 31);
      const c = k > 0.7 ? tone(color, 0.09) : k < 0.3 ? tone(color, -0.1) : color;
      slab(ctx, c, x, y, w, high);
      slab(ctx, tone(c, 0.13), x + 2, y, w * (0.3 + k * 0.5), 2);
      // The grain runs in pairs, one line longer than the other.
      for (let g = 0; g < 2; g++) {
        const gx = x + 12 + hash01(seed + r * 31 + i * 3 + g, 33) * (w - 70);
        const gy = y + 4 + g * Math.max(4, Math.floor(high / 5) * 2);
        if (gy > y + high - 4) continue;
        slab(ctx, tone(c, -0.17), gx, gy, 34, 2);
        slab(ctx, tone(c, -0.17), gx + 26, gy + 2, 20, 2);
      }
      if (k > 0.8 && high > 12) {
        oval(ctx, tone(c, -0.17), x + w * 0.6, y + high / 2, 7, 4);
        oval(ctx, tone(c, -0.34), x + w * 0.6, y + high / 2, 3, 2);
      }
      slab(ctx, tone(c, -0.42), x + w - 2, y, 2, high);
      for (const nx of [x + 4, x + w - 8]) dot(ctx, tone(c, -0.42), nx, y + Math.floor(high / 4) * 2);
      x += w;
    }
    slab(ctx, tone(color, -0.42), 0, y + high - 2, wide, 2);
    y += high;
  });
}

/** Sunk panels under a rail, over a skirting. */
function panelling(ctx: Ctx, wide: number, top: number, floor: number, color: string, step: number): void {
  slab(ctx, color, 0, top, wide, floor - top);
  const [from, to] = [top + 14, floor - 18];
  for (let x = 0, i = 0; x < wide; x += step, i++) {
    slab(ctx, tone(color, -0.12), x + 4, from, step - 8, to - from);
    slab(ctx, tone(color, -0.42), x + 4, from, step - 8, 2);
    slab(ctx, tone(color, -0.42), x + 4, from, 2, to - from);
    slab(ctx, tone(color, 0.16), x + 4, to - 2, step - 8, 2);
    slab(ctx, tone(color, 0.16), x + step - 6, from + 2, 2, to - from - 2);
    if (hash01(i, 35) > 0.55) slab(ctx, tone(color, -0.24), x + 8 + (i % 3) * 2, from + 10 + (i % 4) * 8, 2, 14);
  }
  board(ctx, tone(color, 0.08), 0, top, wide, 8, 3);
  slab(ctx, tone(color, -0.46), 0, top + 8, wide, 2);
  board(ctx, tone(color, -0.06), 0, floor - 12, wide, 12, 5);
}

/** A gilt frame, with whatever is in it drawn three pixels in. */
export function frame(ctx: Ctx, x: number, y: number, w: number, h: number, inside: () => void): void {
  slab(ctx, 'rgba(46,18,50,0.34)', x + 4, y + 4, w, h);
  slab(ctx, '#a06c30', x, y, w, h);
  slab(ctx, '#e2b04e', x, y, w, 2);
  slab(ctx, '#e2b04e', x, y, 2, h);
  slab(ctx, '#6a4030', x, y + h - 2, w, 2);
  slab(ctx, '#6a4030', x + w - 2, y, 2, h);
  slab(ctx, '#4a2a2c', x + 4, y + 4, w - 8, h - 8);
  slab(ctx, '#d39c42', x + 4, y + h - 6, w - 8, 2);
  slab(ctx, '#d39c42', x + w - 6, y + 4, 2, h - 8);
  for (const [cx, cy] of [[x, y], [x + w - 4, y], [x, y + h - 4], [x + w - 4, y + h - 4]]) {
    slab(ctx, '#e2b04e', cx, cy, 4, 4);
    dot(ctx, '#fff0b8', cx, cy);
  }
  within(ctx, x + 6, y + 6, w - 12, h - 12, inside);
}

/** The first landlord, adding it up. */
const LANDLORD = `
  .......wWWWWWWw........
  .....wWWWWWWWWWWw......
  ....wWWWwwwwwWWWWv.....
  ....WWwsssssssswWv.....
  ...wWwsSSSSSSSSsdwv....
  ...WWwbbSSSSSSbbdwv....
  ...WwsbbbbSSbbbbdwwv...
  ...wwsSSbbSSbbSSdwwv...
  ..wWwseeeeSSeeeedwwv...
  ..wWwseeeeSSeeeedvwv...
  ..WWwsuuusSSsuuusdwwv..
  ..WwwsSSSSnnSSSSsdwwv..
  ..wwvsSSSnnnnSSSsdvwv..
  ..WWwsdSSSdddSSdsdwwv..
  ..WwwvsSSSSSSSSssdwvv..
  ..wwvvsSmmmmmmmSsdvwv..
  ..WwwvsmSSSSSSSmdvwwv..
  ..wwvv.dsSSddSsdv.wvv..
  ...vv..ddssssssd..vv...
  .....ccJjjddddjjCc.....
  ...ccCCJjjJJjjjJCCcc...
  ..cCCCCcJjjJJjJcCCCCc..
  .cCCCCCccJjjjJccCCCCCc.
  .cCCCCCCccJjJccCCCCCCcc
  cCCCCCCCgccJccgCCCCCCcc
  cCCCCCCCcccccccCCCCCCcc
  cCCCCCCCgcccccgCCCCCCcc`;
const LANDLORD_PAINT: Paint = {
  W: '#f0ead8', w: '#cfc4b8', v: '#9a8c92', S: '#e6b48c', s: '#cf9470', d: '#a56a58', b: '#8a7c80', e: '#fbf6e4', u: '#b87f66', n: '#d9806a', m: '#6a3034',
  J: '#fffaf0', j: '#d6cac8', C: '#3c4568', c: '#282c48', g: '#e2b04e'
};
/** His eyes go wherever the customer does, and think the less of him for it. */
export function glare(ctx: Ctx, about: number, paid: boolean): void {
  // Once there is a pound in the house he looks at nothing else.
  const by = paid || about >= 490 ? 2 : about < 360 ? 0 : 1;
  for (const x of [412, 424]) slab(ctx, '#2a1c2c', x + by * 2, 102, 4, 4);
  for (const x of [412, 424]) slab(ctx, '#a57a68', x, 102, 8, 2);
}

/** The only pound anybody ever paid in here, and what it does to the man next to it. */
export function framed(ctx: Ctx, t: number): void {
  once(ctx, 'pound', 454, 90, 28, 38, c => {
    frame(c, 454, 94, 24, 30, () => {
      slab(c, '#6a2036', 454, 94, 24, 30);
      slab(c, '#8a2f42', 460, 100, 12, 2);
    });
    picture(c, `
      .kkkkk.
      kgghggk
      khgkkGk
      kgkgGGk
      kgkkGGk
      kgkgGGk
      kGkkkdk
      .kkkkk.`, { k: '#5a3420', g: '#ffd96a', h: '#fff6c4', G: '#e0a23c', d: '#b9812f' }, 460, 101);
  });
  for (const [i, x] of [[0, 402], [1, 436], [2, 410]] as const) {
    const k = (t * 0.32 + i * 0.37) % 1;
    const y = 96 + i * 2 + Math.round(k * k * 14) * 2;
    slab(ctx, '#7fc4e4', x, y, 2, 2);
    slab(ctx, '#d8f4ff', x, y + 2, 2, 2);
    slab(ctx, '#7fc4e4', x + 2, y + 2, 2, 2);
  }
}

/** Everybody who lost to the other island in the year they had a camera, and the dog, who scored. */
const TEAM = `
  ggggggggggggggggggggggg
  gggggggghhhgggggggggggg
  gghhhggssssggggggghhhgg
  ggssssgskskgghhhggsssgg
  ggskskgssssgssssggsksgg
  ggssssgrrrrgskskggsssgg
  grrrrrgrwrrgssssgrrrrrg
  grwrwrgrwrrgrrrrgrwrwrg
  grrrrrgrrrrgrwrrgrrrrrg
  GswwwsGwwwwGrrrrGwwwwwG
  GGwGwGGwGGwGwwwwGwGGDDG
  GGsGsGGsGGsGsGGsGDDDDkD
  GGkGkGGkGGkGkGGkGDGGDoo
  GGGGGGGGGGGGGGGGGDGGDoo`;
/** A loch, with something in it that the painter was told to leave out. */
const LOCH = `
  aaaaaaaaaaaaaa
  aaaaaaaaaaaaaa
  aaaaaaafaaaaaa
  aaaaaafmmaaaaa
  aaaaaffmmmaaaa
  aafaafmmmmmaaa
  affmffmmmmmmaa
  ffmmmffmmmmmmm
  fmmmmmfmmmmmmm
  tttttttttttttt
  llllllllllllll
  llllllDDllllll
  LLLLLLDlLLLLLL
  lllllDDlDDllDl
  LLLLLDDDLLDLDL
  llwwwwwwwwwwwl
  LLLLLLLLLLLLLL
  gggLLLLLLLLLgg
  ggggggLLLggggg`;
/** He was that big. He has not got over it. */
const FISH = `
  ...........ff.........
  .........fFFff........
  ....llllllllllll....f.
  ..llllllllgllgllll.ff.
  .rlwkllglllglllggmfFF.
  ..Rkkmllglllgllgmmff..
  .rrmmmmmmmmmmmmmm.FFf.
  ...bbbbbbbbbbbb....FF.
  .....bbbFFbb........F.
  .........F............`;

const MUG = `
  .ppppp..
  PPpppdd.
  PPpppdPd
  PPpppd.d
  PPpppdPd
  PPpppdd.
  .dddddd.`;

const BOTTLES = [
  `.cc.
  .Gd.
  .Gd.
  Gggd
  Gggd
  lllL
  lllL
  lllL
  Ghgd
  Gggd
  gddd`,
  `..c..
  ..c..
  .Ggd.
  Ggggd
  GhggD
  lllLL
  lllLL
  Ggggd
  .ddd.`,
  `.c.
  .G.
  .G.
  .G.
  Ggd
  Ggd
  lLL
  lLL
  Ghd
  Ggd
  Ggd
  gdd`,
  `..cc..
  ..Gd..
  .GggD.
  GhgggD
  GgllgD
  GgllgD
  GggggD
  .dddd.`,
  `.ccc.
  .Ggd.
  Ggggd
  Ghggd
  Ggggd
  lllLL
  lllLL
  Ggggd
  Ggggd
  ddddd`
];
const GLASS = ['#d98a34', '#a8502c', '#e8b04a', '#6f9450', '#c06a2c', '#4f7f86', '#8a3a3c'];

const HAM = `
  ...kk....
  ...kk....
  ..hrr....
  ..hoo....
  ..hood...
  ..hooo...
  .hhoood..
  .hooood..
  hhooooodd
  hoooooodd
  hoooooodd
  hooooooRd
  hoooooRRd
  .hoooRRd.
  ..ooRRd..
  ...ddd...`;
const GARLIC = `
  ..s..
  .wWs.
  wWsww
  .swWs
  wWsW.
  WsswW
  .wWsw
  wWswW
  .sWws
  ..wW.
  ...s.`;

function corbel(ctx: Ctx, x: number): void {
  poly(ctx, 'rgba(46,18,50,0.3)', x + 6, 26, x + 28, 26, x + 16, 58, x + 10, 62);
  poly(ctx, BEAM, x, 24, x + 20, 24, x + 18, 34, x + 13, 46, x + 13, 58, x + 5, 58, x + 5, 40, x, 34);
  poly(ctx, tone(BEAM, 0.24), x, 24, x + 4, 24, x + 4, 34, x + 8, 42, x + 8, 58, x + 5, 58, x + 5, 40, x, 34);
  poly(ctx, tone(BEAM, -0.34), x + 16, 24, x + 20, 24, x + 18, 34, x + 13, 46, x + 13, 58, x + 11, 58, x + 11, 44);
  slab(ctx, tone(BEAM, -0.34), x + 5, 56, 8, 2);
  dot(ctx, tone(BEAM, -0.5), x + 8, 32);
}

function ceiling(ctx: Ctx): void {
  slab(ctx, tone(BEAM, -0.4), 0, 0, WIDE, 6);
  for (let x = 14; x < WIDE; x += 44) slab(ctx, tone(BEAM, -0.6), x, 0, 2, 6);
  board(ctx, BEAM, 0, 6, WIDE, 18, 7);
  for (let i = 0; i < 16; i++) {
    const x = 24 + i * 62 + hash01(i, 37) * 20;
    slab(ctx, tone(BEAM, -0.24), x, 12 + (i % 2) * 4, 30, 2);
    slab(ctx, tone(BEAM, -0.24), x + 22, 14 + (i % 2) * 2, 22, 2);
  }
  // Notches, for tall people to remember it by.
  for (const x of [118, 338, 604]) {
    slab(ctx, tone(BEAM, -0.5), x, 20, 6, 4);
    slab(ctx, tone(BEAM, 0.3), x + 6, 20, 2, 4);
  }
  slab(ctx, 'rgba(46,18,50,0.36)', 0, 24, WIDE, 4);
  for (let x = 40; x < WIDE; x += 120) corbel(ctx, x);
}

/** Plaster that two hundred years have leaned on. */
function plaster(ctx: Ctx): void {
  slab(ctx, PLASTER, 0, 24, WIDE, 176);
  for (const [x, y, w] of [[92, 66, 42], [186, 74, 26], [252, 60, 52], [330, 88, 34], [546, 56, 40], [492, 74, 28], [182, 160, 44], [300, 164, 38], [540, 176, 60], [96, 98, 30], [226, 152, 22], [630, 70, 14]]) {
    slab(ctx, tone(PLASTER, 0.16), x, y, w, 2);
    slab(ctx, tone(PLASTER, 0.16), x + 8, y - 2, w * 0.5, 2);
    slab(ctx, tone(PLASTER, -0.12), x + 6, y + 2, w * 0.8, 2);
  }
  for (const line of [[182, 28, 188, 40, 184, 50, 192, 62, 190, 72], [188, 40, 196, 46, 198, 54], [548, 28, 544, 42, 552, 54, 548, 66], [552, 54, 562, 60], [298, 186, 306, 176, 304, 166, 314, 156]]) {
    stroke(ctx, tone(PLASTER, 0.3), 1, ...line.map((v, i) => (i % 2 ? v : v + 2)));
    stroke(ctx, tone(PLASTER, -0.46), 1, ...line);
  }
  // The board, and where the darts go.
  oval(ctx, 'rgba(46,18,50,0.3)', 512, 68, 17);
  oval(ctx, '#33293c', 508, 64, 17);
  oval(ctx, '#d9c9a0', 508, 64, 14);
  for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) poly(ctx, '#4a3a44', 508, 64, 508 + (a * 14 - b * 5), 64 + (b * 14 - a * 5), 508 + (a * 14 + b * 5), 64 + (b * 14 + a * 5));
  oval(ctx, '#4f7f5c', 508, 64, 7);
  oval(ctx, '#d9c9a0', 508, 64, 5);
  oval(ctx, '#b0443e', 508, 64, 2);
  for (const [x, y, c] of [[530, 44, '#d9443f'], [486, 90, '#4f86a8']] as const) {
    slab(ctx, 'rgba(46,18,50,0.3)', x, y + 4, 8, 2);
    slab(ctx, '#d3d6da', x, y, 4, 2);
    slab(ctx, c, x + 4, y - 2, 4, 6);
  }
}

function pubDoor(ctx: Ctx): void {
  const red = '#8f3440';
  slab(ctx, 'rgba(46,18,50,0.34)', 82, 152, 4, 134);
  slab(ctx, OAK, 12, 148, 70, 138);
  slab(ctx, tone(OAK, 0.3), 12, 148, 70, 2);
  slab(ctx, tone(OAK, 0.22), 12, 148, 2, 138);
  slab(ctx, tone(OAK, -0.46), 16, 152, 62, 134);
  for (let i = 0; i < 4; i++) {
    const x = 20 + i * 14;
    slab(ctx, i % 2 ? tone(red, -0.06) : red, x, 156, 12, 128);
    slab(ctx, tone(red, 0.24), x, 156, 2, 128);
    slab(ctx, tone(red, -0.4), x + 12, 156, 2, 128);
    slab(ctx, tone(red, -0.22), x + 6, 196 + (i % 3) * 22, 2, 18);
  }
  slab(ctx, tone(red, 0.24), 20, 156, 54, 2);
  for (const y of [170, 258]) {
    slab(ctx, '#33293c', 18, y, 42, 6);
    slab(ctx, '#6d6680', 18, y, 40, 2);
    slab(ctx, '#33293c', 58, y - 2, 6, 10, 2);
    for (const x of [24, 38, 50]) dot(ctx, '#a9a3b8', x, y + 2);
  }
  slab(ctx, '#33293c', 64, 214, 8, 18);
  picture(ctx, '.gg. hggG gggG .GG.', BRASS, 64, 216);
  // Boots have been putting it open for years.
  for (const [x, y, w] of [[40, 274, 12], [44, 270, 6], [56, 278, 10]]) slab(ctx, tone(red, -0.36), x, y, w, 2);
  slab(ctx, '#a77a4c', 18, 284, 58, 4);
  slab(ctx, '#d3a666', 18, 284, 58, 2);
  // For luck, which has never once come in.
  picture(ctx, 'hG...Gh hG...GG hG...GG .hG.GG. ..hGG..', { h: '#b7b0c4', G: '#6a6078' }, 40, 134);
  // Somebody's scarf, left in 1974.
  slab(ctx, OAK, 86, 166, 6, 4);
  for (let i = 0; i < 6; i++) {
    slab(ctx, i % 2 ? '#d9a33f' : '#3f7a5a', 86, 170 + i * 6, 6, 6);
    slab(ctx, i % 2 ? '#f3c561' : '#5f9f7c', 86, 170 + i * 6, 2, 6);
  }
  for (const x of [86, 90]) slab(ctx, '#d9a33f', x, 206, 2, 4);
}

function pubWindow(ctx: Ctx): void {
  const { x, y, w, h } = WINDOW;
  slab(ctx, tone(PLASTER, -0.34), x - 8, y - 8, w + 16, h + 14);
  slab(ctx, tone(PLASTER, 0.3), x + w + 6, y - 6, 2, h + 10);
  slab(ctx, OAK, x - 4, y - 4, w + 8, h + 8);
  slab(ctx, tone(OAK, -0.44), x - 4, y - 4, w + 8, 2);
  slab(ctx, tone(OAK, 0.3), x + w + 2, y - 2, 2, h + 4);
  ctx.clearRect(x, y, w, h);
  for (const side of [-1, 1]) {
    const l = side < 0 ? x - 12 : x + w - 6;
    const red = '#b0443e';
    // Drawn back to the wall and tied, below which it opens again.
    const edge = (q: number) => (q < 44 ? 18 - q * 0.2 : 9 + (q - 44) * 0.16);
    for (let q = 0; q < 72; q += 2) {
      const wide = edge(q);
      const from = side < 0 ? l : l + 18 - wide;
      slab(ctx, red, from, y - 8 + q, wide, 2);
      for (const [k, c] of [[0, tone(red, 0.26)], [0.34, tone(red, -0.34)], [0.56, tone(red, 0.2)], [0.86, tone(red, -0.42)]] as const) slab(ctx, c, from + k * wide, y - 8 + q, 2, 2);
    }
    slab(ctx, '#e2b04e', side < 0 ? l - 1 : l + 8, y + 34, 11, 4);
    slab(ctx, '#8a5a2c', side < 0 ? l - 1 : l + 8, y + 38, 11, 2);
  }
  slab(ctx, 'rgba(46,18,50,0.34)', x - 12, y - 8, w + 24, 2);
  slab(ctx, '#8a5a2c', x - 16, y - 12, w + 32, 4);
  slab(ctx, '#e2b04e', x - 16, y - 12, w + 32, 2);
  for (const ex of [x - 20, x + w + 14]) picture(ctx, 'hgG ggG GGd', BRASS, ex, y - 14);
  board(ctx, '#a06c48', x - 12, y + h + 4, w + 24, 8, 9);
  slab(ctx, 'rgba(46,18,50,0.3)', x - 8, y + h + 12, w + 22, 4);
}

const HILL: Record<Weather, readonly [string, string, string]> = { sun: ['#a9cf6e', '#6fa55a', '#4f86a8'], rain: ['#6f8a74', '#4d6a62', '#56717e'], wind: ['#9dbb72', '#668f60', '#5f8ba3'], fog: ['#b9c8c0', '#aab9b4', '#bac8ca'] };
/** Whatever is going on outside, as far as it can be made out through that glass. */
export function outlook(ctx: Ctx, weather: Weather, sky: readonly string[], t: number): void {
  const { x, y, w, h } = WINDOW;
  const [lit, hill, sea] = HILL[weather];
  within(ctx, x, y, w, h, () => {
    sky.forEach((c, i) => slab(ctx, c, x, y + i * 11, w, h));
    if (weather === 'sun') {
      oval(ctx, '#fff6c4', x + 42, y + 14, 8);
      for (const [cx, cy, cw] of [[4, 20, 16], [8, 16, 8], [28, 30, 14]]) slab(ctx, '#ffffff', x + cx, y + cy, cw, 4);
    } else if (weather !== 'fog') {
      const c = weather === 'rain' ? '#4a596a' : '#f4f0e4';
      for (const [i, cy, cw] of [[0, 8, 34], [1, 18, 26], [2, 2, 22]]) {
        const left = x + ((i * 34 + t * (weather === 'wind' ? 26 : 4)) % 100) - 40;
        slab(ctx, tone(c, -0.2), left, y + cy + 2, cw, 4);
        slab(ctx, c, left + 4, y + cy, cw - 8, 4);
        slab(ctx, c, left + 8, y + cy - 2, cw * 0.3, 2);
      }
    }
    slab(ctx, sea, x, y + 40, w, 6);
    slab(ctx, lit, x + 34, y + 38, 22, 4);
    poly(ctx, lit, x, y + h, x, y + 38, x + 12, y + 36, x + 30, y + 44, x + 56, y + 48, x + 56, y + h);
    poly(ctx, hill, x, y + h, x, y + 44, x + 14, y + 42, x + 32, y + 50, x + 56, y + 52, x + 56, y + h);
    if (weather !== 'fog') {
      slab(ctx, weather === 'rain' ? '#aeb6b4' : '#f6efdc', x + 6, y + 32, 10, 8);
      poly(ctx, '#a5524a', x + 4, y + 33, x + 11, y + 26, x + 18, y + 33);
      dot(ctx, weather === 'rain' ? '#ffd27a' : '#5a6a84', x + 10, y + 34);
    }
    if (weather === 'rain') {
      for (let i = 0; i < 12; i++) slab(ctx, '#a9bcc8', x + hash01(i, 3) * 54, y - 8 + ((hash01(i, 5) * 68 + t * 90) % 68), 1, 8);
      // Drops that have changed their mind half way down the glass.
      for (let i = 0; i < 4; i++) {
        const k = (t * 0.13 + i / 4) % 1;
        dot(ctx, '#dfeaf0', x + 6 + i * 13, y + k * k * 60, 1, 2);
      }
    }
    if (weather === 'wind') for (let i = 0; i < 3; i++) slab(ctx, '#ffffff', x + ((t * 130 + i * 40) % 110) - 30, y + 10 + i * 13, 18, 2);
    // Old glass keeps a little of the light for itself.
    for (const dx of [0, 28]) poly(ctx, 'rgba(255,255,255,0.2)', x + dx + 6, y, x + dx + 14, y, x + dx - 2, y + 30, x + dx - 10, y + 30);
  });
  const bar = '#4a2c30';
  for (const [bx, by, bw, bh] of [[x + 26, y, 4, h], [x, y + 26, w, 4]]) {
    slab(ctx, bar, bx, by, bw, bh);
    slab(ctx, '#8a5a48', bx, by, bw > 4 ? bw : 2, bh > 4 ? bh : 2);
  }
}

/** On the sill: a plant that lives on the ends of drinks. */
export function sill(ctx: Ctx): void {
  picture(ctx, `
    ...l.....
    .lLl.lr..
    lLd.lLRr.
    .dLlLdl..
    ..dLdLLl.
    .tttttt..
    .TtttTT..
    ..tTTT...
    ..tTTT...`, { l: '#8fc365', L: '#5d9448', d: '#3c6b45', r: '#ee7f86', R: '#d9443f', t: '#d07a50', T: '#95503e' }, 142, 170);
}

function pubPictures(ctx: Ctx): void {
  frame(ctx, 196, 104, 58, 40, () => {
    slab(ctx, '#caa876', 196, 104, 58, 40);
    picture(ctx, TEAM, { g: '#9a8a68', G: '#6f7050', h: '#4a3236', s: '#f3d6a8', r: '#8f3c40', w: '#f0dcb0', k: '#33293c', D: '#5a4038', o: '#efe2bc' }, 202, 112);
  });
  frame(ctx, 270, 92, 40, 50, () => picture(ctx, LOCH, { a: '#a9c4c0', f: '#d9d2b4', m: '#6f8a92', t: '#5d7f5c', l: '#6f9fa6', L: '#5d8b98', D: '#37505c', w: '#b9d6d0', g: '#4f6e4c' }, 276, 98));
  slab(ctx, 'rgba(46,18,50,0.34)', 318, 118, 44, 22, 6);
  slab(ctx, '#7d4a34', 314, 114, 46, 22, 6);
  slab(ctx, '#a56a44', 318, 114, 38, 2);
  slab(ctx, '#4f2c2c', 318, 134, 38, 2);
  picture(ctx, FISH, { l: '#b4c8bc', g: '#86a3a2', m: '#6d8a92', b: '#e6dfc0', f: '#a5746c', F: '#7a4c54', w: '#fff6d8', k: '#2a1c2c', r: '#c98a80', R: '#5a2f38' }, 315, 114);
  slab(ctx, '#e2b04e', 330, 132, 14, 2);
}

function hearth(ctx: Ctx): void {
  const stone = '#927f76';
  slab(ctx, 'rgba(46,18,50,0.34)', 476, 28, 6, 156);
  masonry(ctx, stone, 372, 24, 104, 262, 12, 12, 0.8);
  slab(ctx, tone(stone, 0.36), 372, 24, 2, 262);
  slab(ctx, 'rgba(52,26,70,0.3)', 470, 24, 6, 262);
  // Two hundred years of the same smoke.
  for (const [x, y, w, h] of [[398, 166, 52, 18], [404, 156, 38, 10], [410, 150, 22, 6]]) slab(ctx, 'rgba(46,24,40,0.24)', x, y, w, h);
  // The arch over the fire, and the stone in the middle that holds the rest up.
  slab(ctx, tone(stone, -0.4), 382, 194, 84, 92);
  poly(ctx, '#b09a86', 382, 286, 382, 214, 390, 202, 404, 194, 444, 194, 458, 202, 466, 214, 466, 286);
  for (const [x0, y0, x1, y1] of [[382, 232, 392, 232], [382, 250, 392, 250], [382, 268, 392, 268], [456, 232, 466, 232], [456, 250, 466, 250], [456, 268, 466, 268], [384, 212, 394, 218], [396, 199, 403, 208], [410, 194, 414, 204], [464, 212, 454, 218], [452, 199, 445, 208], [438, 194, 434, 204]]) stroke(ctx, tone(stone, -0.36), 1, x0, y0, x1, y1);
  for (const [x, y, w] of [[382, 234, 8], [382, 252, 8], [382, 270, 8], [404, 194, 6], [440, 194, 4], [458, 234, 8], [458, 252, 8], [458, 270, 8]]) slab(ctx, '#d6bf9e', x, y, w, 2);
  poly(ctx, '#c4ab8e', 414, 192, 434, 192, 431, 208, 417, 208);
  slab(ctx, '#e6d0aa', 414, 192, 20, 2);
  slab(ctx, '#3a1c26', 390, 206, 68, 80, [24, 24, 0, 0]);
  // The mantel is a ship's timber, and says so to anybody who asks.
  slab(ctx, 'rgba(46,18,50,0.42)', 368, 194, 116, 6);
  board(ctx, '#7a4a36', 362, 182, 124, 12, 11);
  slab(ctx, '#c48a58', 362, 182, 124, 2);
  for (const x of [372, 404, 452, 476]) dot(ctx, '#3a1c26', x, 188);
  frame(ctx, 394, 80, 58, 66, () => {
    slab(ctx, '#43302e', 394, 80, 58, 66);
    slab(ctx, '#5d4236', 400, 86, 14, 34);
    slab(ctx, '#4f3832', 414, 86, 10, 24);
    picture(ctx, LANDLORD, LANDLORD_PAINT, 400, 86);
  });
  // A candle, a cup won for coming, and a jug with a face like its owner.
  picture(ctx, `
    ..y..
    .yY..
    ..k..
    .wwW.
    .wWW.
    .wwW.
    .wwW.
    ggGGG
    .gGG.`, { y: '#fff0a8', Y: '#f0943c', k: '#5a3430', w: '#fbf0d2', W: '#cdb796', ...BRASS }, 368, 164);
  picture(ctx, `
    hgggG
    ghggG
    ghgGG
    .gGG.
    ..G..
    .gGG.
    .ddd.`, BRASS, 380, 168);
  picture(ctx, `
    bbbbbb..
    bBBBBdd.
    wkwkwd.d
    sSnSsd.d
    mmmmmdd.
    bBBBBd..
    .dddd...`, { b: '#6f93b8', B: '#4a6a94', d: '#33466c', s: '#e6b48c', S: '#f0c8a0', w: '#fff6e0', k: '#2a1c2c', n: '#d9705c', m: '#c9c0b8' }, 464, 168);
  // The slab in front, worn by everybody's boots.
  slab(ctx, '#8d7b74', 376, 280, 96, 8);
  slab(ctx, '#c9b496', 376, 280, 96, 2);
  slab(ctx, '#54424c', 376, 286, 96, 2);
}

/** The pipes, on a nail, where they can do no harm. */
function pipes(ctx: Ctx): void {
  within(ctx, 478, 100, 64, 76, () => {
    const wood = '#4a2c34';
    dot(ctx, '#33293c', 508, 104, 2);
    stroke(ctx, '#7a4c2c', 1, 494, 116, 509, 106, 524, 118);
    for (const [x0, x1, top] of [[500, 487, 106], [509, 509, 110], [517, 532, 106]]) {
      const [y0, dx, dy] = [146, x1 - x0, top - 146];
      stroke(ctx, 'rgba(46,18,50,0.3)', 5, x0 + 3, y0 + 3, x1 + 3, top + 4);
      stroke(ctx, wood, 5, x0, y0, x1, top);
      stroke(ctx, tone(wood, 0.36), 1, x0 - 2, y0, x1 - 2, top);
      for (const k of [0.3, 0.62, 0.95]) {
        const [cx, cy] = [x0 + dx * k, y0 + dy * k];
        slab(ctx, '#f0e6cc', cx - 4, cy - 2, 8, 4);
        slab(ctx, '#b3a596', cx + 2, cy - 2, 2, 4);
      }
      oval(ctx, wood, x1, top - 1, 4, 3);
    }
    slab(ctx, 'rgba(46,18,50,0.3)', 490, 142, 46, 24, 10);
    stroke(ctx, wood, 5, 496, 158, 490, 174);
    stroke(ctx, tone(wood, 0.36), 1, 494, 160, 488, 172);
    for (const y of [163, 168]) dot(ctx, '#f0e6cc', 493 - (y - 163) / 2, y);
    slab(ctx, '#8a3040', 486, 138, 46, 26, 11);
    within(ctx, 486, 138, 46, 26, () => {
      slab(ctx, '#ad4450', 490, 138, 32, 6, 3);
      for (const x of [492, 506, 520]) {
        slab(ctx, '#2f5f4c', x, 140, 6, 22);
        slab(ctx, '#4a8064', x, 140, 2, 12);
      }
      for (const y of [144, 154]) {
        slab(ctx, '#d9a33f', 488, y, 42, 2);
        for (const x of [492, 506, 520]) slab(ctx, '#f3d27a', x, y, 6, 2);
      }
      slab(ctx, '#5a2034', 494, 160, 32, 4, 2);
    });
    for (const x of [500, 516]) picture(ctx, 'g .g GgG gGg g.G', { g: '#e2b04e', G: '#9a6430' }, x, 164);
  });
}

/** What there would have been. */
export function menu(ctx: Ctx): void {
  slab(ctx, 'rgba(46,18,50,0.34)', 568, 86, 66, 82);
  board(ctx, '#8a5a40', 564, 82, 66, 82, 15);
  slab(ctx, tone('#8a5a40', 0.3), 564, 82, 2, 82);
  slab(ctx, tone('#8a5a40', -0.4), 628, 82, 2, 82);
  slab(ctx, '#2b3a3c', 570, 88, 54, 70);
  slab(ctx, '#1c2830', 570, 88, 54, 2);
  // Where last week has been wiped off with a sleeve.
  poly(ctx, '#3a4c4c', 574, 126, 602, 108, 620, 106, 620, 116, 594, 128, 578, 142);
  // Low enough for the accent that MENÚ has on it to stay on the slate.
  words(ctx, signed('menu'), 597, 104, 7.5, '#f7e2a0');
  slab(ctx, '#a99c72', 576, 106, 42, 2);
  for (let i = 0; i < 5; i++) {
    const y = 110 + i * 7;
    const w = 22 - (i % 3) * 4;
    slab(ctx, '#d9dccc', 574, y, w * 0.4, 2);
    slab(ctx, '#d9dccc', 574 + w * 0.4 + 2, y, w * 0.6, 2);
    slab(ctx, '#d9dccc', 612, y, 6, 2);
    stroke(ctx, '#e8756a', 1, 572, y + 2, 621, y - 1);
  }
  // What there is.
  picture(ctx, `
    ...w...w..
    ..w...w...
    wwwwwwwwww
    .wOoOooOw.
    .wwwwwwww.
    ..wwwwww..
    ...wwww...`, { w: '#f0f2e2', o: '#f0a84c', O: '#d9713c' }, 580, 144);
  slab(ctx, '#f0f2e2', 612, 152, 6, 2);
  slab(ctx, '#e8dfc9', 600, 160, 8, 2);
}

function shelves(ctx: Ctx): void {
  slab(ctx, 'rgba(46,18,50,0.34)', 650, 88, 182, 96);
  slab(ctx, OAK, 646, 82, 182, 98);
  slab(ctx, tone(OAK, 0.3), 642, 80, 190, 4);
  slab(ctx, tone(OAK, -0.4), 642, 84, 190, 2);
  slab(ctx, tone(OAK, 0.22), 646, 86, 2, 94);
}

/** Sixty whiskies, and a lamp behind them that makes the most of it. */
function bottles(ctx: Ctx): void {
  for (let r = 0; r < 3; r++) {
    const y = 114 + r * 30;
    const top = y - 26;
    // The light stands behind the middle of a shelf and runs out towards the ends.
    slab(ctx, '#6a3c38', 652, top, 170, 26);
    slab(ctx, '#93553c', 662, top + 4, 150, 22);
    slab(ctx, '#bd7a42', 678, top + 8, 118, 18);
    slab(ctx, '#dba456', 698, top + 14, 78, 12);
    for (let i = 0, x = 655; x < 812; i++) {
      const seed = r * 23 + i;
      const shape = BOTTLES[Math.floor(hash01(seed, 39) * BOTTLES.length)].trim().split(/\s+/);
      const wide = shape[0].length * 2;
      const color = GLASS[Math.floor(hash01(seed, 19) * GLASS.length)];
      const paper = hash01(seed, 43) > 0.4 ? '#e0cda2' : '#b98a62';
      const back = 1 - Math.abs(x - 737) / 100;
      const lit = tone(color, back * 0.3 - 0.14);
      if (r === 1 && i === 9) {
        // One has a ship in it, going nowhere, which is about right for the ferry.
        picture(ctx, `
          ....w......
          ...wwW.....
          .G.wwW..G..
          GhbbbbbgggG
          GgsBBBsgggc
          .dddddddd..`, { w: '#fff6e0', W: '#cdb796', G: '#d6e6d6', h: '#f6fff0', g: '#8fb3ac', s: '#6f9fa6', b: '#8a4a34', B: '#5a3034', d: '#5d8b98', c: '#a5746c' }, x, y - 12);
        x += 24;
        continue;
      }
      picture(ctx, shape.join(' '), { G: tone(lit, 0.4), g: lit, h: tone(lit, 0.66), d: tone(lit, -0.36), D: tone(lit, -0.36), l: tone(paper, back * 0.2 - 0.12), L: tone(paper, -0.3), c: i % 3 ? '#5a2f38' : '#c9a060' }, x, y - shape.length * 2);
      x += wide + (hash01(seed, 45) > 0.86 ? 6 : 1);
    }
    slab(ctx, '#8a5638', 648, y, 178, 2);
    slab(ctx, '#4a2a2e', 648, y + 2, 178, 2);
  }
}

/** Glasses over the bar, and tankards under them on hooks. */
function rack(ctx: Ctx): void {
  for (const x of [646, 822]) slab(ctx, tone(BEAM, -0.2), x, 24, 4, 32);
  for (let i = 0; i < 9; i++) {
    if (i === 6) continue;
    picture(ctx, i % 2 ? 'h.g h.g hgg .g. hgg' : 'h..g haag haag hAAg .gg.', { h: '#e6efe2', g: '#93a9a6', a: '#e2a24a', A: '#b9752f' }, 654 + i * 14, i % 2 ? 44 : 44);
  }
  board(ctx, OAK, 642, 54, 188, 6, 17);
  slab(ctx, 'rgba(46,18,50,0.34)', 646, 60, 184, 4);
  for (let i = 0; i < 9; i++) {
    const x = 658 + i * 18;
    slab(ctx, '#33293c', x + 4, 58, 2, 6);
    if (i === 4) continue;
    picture(ctx, MUG, { P: '#d3d6da', p: '#9a9fae', d: '#64647c' }, x, 62);
  }
}

/** The kitchen end: a sink, and the view. */
function kitchen(ctx: Ctx): void {
  const glaze = '#8fb09c';
  slab(ctx, tone(glaze, -0.3), 852, 96, 148, 190);
  for (let r = 0; r < 12; r++) for (let i = 0; i < 10; i++) {
    const [x, y] = [852 + i * 16, 96 + r * 16];
    if (r === 3 && i === 2) {
      // This one fell in the soup.
      slab(ctx, '#8a7468', x, y, 14, 14);
      slab(ctx, '#6a5450', x, y, 14, 2);
      continue;
    }
    const k = hash01(r * 11 + i, 47);
    const c = k > 0.75 ? tone(glaze, 0.12) : k < 0.2 ? tone(glaze, -0.08) : glaze;
    slab(ctx, c, x, y, 14, 14);
    slab(ctx, tone(glaze, 0.4), x, y, 14, 2);
    slab(ctx, tone(glaze, 0.4), x, y, 2, 14);
    if ((r + i * 2) % 7 === 0) picture(ctx, ['..b.. .bBb. bBoBb .bBb. ..b..', '..... .bb.b bkbbB .bb.B .....', 'b...b .bBb. .BoB. .bBb. b...b'][(r + i) % 3], { b: '#4f7f98', B: '#36587c', o: '#e2b04e', k: '#8fb09c' }, x + 2, y + 2);
  }
  stroke(ctx, tone(glaze, -0.5), 1, 872, 176, 876, 182, 874, 188, 882, 196);
  // The post where the pub stops being responsible.
  slab(ctx, 'rgba(46,18,50,0.3)', 852, 92, 6, 194);
  slab(ctx, OAK, 844, 24, 8, 262);
  slab(ctx, tone(OAK, 0.3), 844, 24, 2, 262);
  slab(ctx, tone(OAK, -0.4), 850, 24, 2, 262);
  slab(ctx, 'rgba(46,18,50,0.3)', 852, 28, 4, 58);
  board(ctx, OAK, 852, 86, 148, 10, 19);
  // A shelf with a jar of something, a ladle, and the one clean cup.
  board(ctx, '#8a5a40', 858, 134, 44, 4, 21);
  picture(ctx, 'rrrr gwoo gwoO gwOo goOo', { r: '#c4533f', g: '#d9e6da', w: '#f6fff0', o: '#d98a3c', O: '#a5602c' }, 862, 124);
  picture(ctx, 'wwwW. wwwWW wwwWW .WWW.', { w: '#fbf6e8', W: '#a9b3b4' }, 876, 126);
  slab(ctx, '#6d6680', 894, 138, 2, 14);
  oval(ctx, '#6d6680', 895, 154, 4, 3);
  // The cupboard under it, behind a cloth.
  slab(ctx, '#7a5a50', 862, 234, 138, 52);
  slab(ctx, tone('#7a5a50', -0.46), 868, 240, 132, 46);
  for (let i = 0; i < 9; i++) {
    const x = 868 + i * 15;
    slab(ctx, i % 2 ? '#a84a48' : '#d6c3b4', x, 240, 15, 40);
    slab(ctx, i % 2 ? '#c4685c' : '#efe2d0', x, 240, 4, 40);
    slab(ctx, i % 2 ? '#7a3040' : '#a08a90', x + 11, 240, 4, 40);
  }
  slab(ctx, '#c9b496', 866, 238, 134, 2);
  for (const y of [252, 266]) slab(ctx, 'rgba(120,40,56,0.34)', 868, y, 132, 4);
  // What is behind the cloth has been there longest.
  picture(ctx, '.gg. gkkg', { g: '#b7e06a', k: '#2a1c2c' }, 908, 282);
  // A stone trough, chipped by better men than Paco.
  slab(ctx, 'rgba(46,18,50,0.4)', 864, 238, 136, 4);
  slab(ctx, '#d3dad4', 858, 224, 142, 14, 2);
  slab(ctx, '#fbfbf0', 858, 224, 142, 4, 1);
  slab(ctx, '#9aa7ae', 860, 236, 140, 2);
  slab(ctx, '#8794a0', 872, 226, 66, 2);
  slab(ctx, '#7a6458', 880, 236, 6, 2);
  picture(ctx, `
    ..PPPPpp.
    .Ppdddpp.
    .Pp..dpp.
    .Pp...pp.
    .Pp...dd.
    .Pp......
    rPp......
    rPp......
    .Pp......
    PPppp....
    .........`, { P: '#dfe2e6', p: '#9a9fae', d: '#64647c', r: '#d9443f' }, 902, 204);
  // A bucket, for the drip that misses.
  picture(ctx, `
    .hh......GG.
    h..hhhhhG..G
    PPppppppppdd
    PPppppppppdd
    .Ppppppppdd.
    .Ppppppppdd.
    .Ppppppppdd.
    ..Ppppppdd..
    ..ddddddddd.`, { h: '#8a8698', G: '#5a5670', P: '#a9bcc6', p: '#7a90a4', d: '#50607c' }, 962, 270);
}

const PLATE = '.hhhhhhhh. hwwwwwwwwd .dddddddd.';
/** Things for the sink, bottom to top; the first number is how much of a pile each adds, in pixels. */
const DISHES: readonly (readonly [number, string])[] = [
  [2, PLATE],
  [2, '.hhhhhhhh. hwbbwwbbwd .dddddddd.'],
  [2, '..hhhhhh.. .hwwwwwwd. ..dddddd..'],
  [4, 'hhhhhhhhhh hwwwwwwwwd .hwbbbbwd. ..hwwwwd.. ...dddd...'],
  [3, 'pppppppppppPP PqqqqqqqqD... .PqqqqqqD.... ..DDDDDD.....']
];
const CROCKERY: Paint = { h: '#fffdf0', w: '#dfe0dc', d: '#8f93a8', b: '#5f8ab0', p: '#7d7a90', q: '#55526a', P: '#a19db0', D: '#38344c' };
const ON_TOP = [
  ['...oo..... .oooooO... ohooooO.oo oohoooOO.. ooooooO... .OOOOO....', { o: '#d9783c', O: '#9a4a30', h: '#ffc98a' }],
  ['bbbbB. hbbbBB hbbbBB .BBBB.', { b: '#5f8ab0', B: '#3c5a84', h: '#a9cbe0' }],
  ['..k... .kkk.. rrrrrR rhrrrR rrrrrR .RRRR.', { k: '#33293c', r: '#c9453d', R: '#8a2c3c', h: '#ff9a84' }]
] as const;

/** Every plate on the island, in columns that have started to notice one another: no higher than `most`, once somebody has begun to get to the end of them. */
export function plates(ctx: Ctx, sway: number, most = 99): void {
  for (let c = 0; c < 6; c++) {
    const [row, front] = [c % 3, c > 2];
    const high = Math.min(most, (front ? 30 : 44) - row * 5 + Math.floor(hash01(c, 23) * 9));
    const x = 942 + row * 20 - (front ? 9 : 0);
    const foot = front ? 226 : 222;
    const lean = (up: number) => Math.round((Math.sin(up * 0.16 + c * 1.7) * 1.5 + sway * (up / 30) ** 1.5 * (0.7 + row * 0.35)) * (up > 3 ? 1 : 0)) * 2;
    let up = 0;
    for (let i = 0; up < high; i++) {
      const [tall, dish] = DISHES[Math.floor(hash01(c * 29 + i, 49) ** 1.7 * DISHES.length)];
      up += tall;
      once(ctx, `dish ${dish}`, 0, 0, 26, 10, q => picture(q, dish, CROCKERY, 0, 0), x + lean(up) - 10, foot - up * 2);
    }
    if (row === (front ? 1 : 0) || c === 2) {
      const [thing, paint] = ON_TOP[c % 3 === 1 ? 1 : c === 0 ? 0 : 2];
      once(ctx, `top ${thing}`, 0, 0, 22, 14, q => picture(q, thing, paint, 0, 0), x + lean(up + 5) - 6, foot - up * 2 - thing.split(' ').length * 2 + 2);
    }
  }
}

/** What he has washed, on the wall where it can be admired: white, and one to a wash. */
export function washed(ctx: Ctx, n: number): void {
  if (!n) return;
  once(ctx, 'wall rack', 858, 160, 46, 44, c => {
    slab(c, 'rgba(46,18,50,0.3)', 864, 198, 38, 4);
    for (const x of [860, 898]) {
      slab(c, '#8a5a40', x, 168, 4, 32);
      slab(c, '#b98058', x, 168, 2, 32);
    }
    slab(c, '#8a5a40', 860, 196, 42, 4);
    slab(c, '#b98058', 860, 196, 42, 2);
  });
  for (let i = 0; i < Math.min(5, n); i++) picture(ctx, '.hhh. hwwwd hhwwd hhwwd hhwwd hhwwd hhwwd hhwwd hhwwd hwwwd hwwwd .ddd.', { h: '#ffffff', w: '#f1f6f8', d: '#a9b6c4' }, 864 + i * 6, 173);
  slab(ctx, '#b98058', 860, 188, 42, 2);
  slab(ctx, '#6a4030', 860, 190, 42, 2);
  // So clean that it can be seen from the door.
  slab(ctx, '#fffbe4', 866 + ((n - 1) % 5) * 6, 170, 2, 6);
  slab(ctx, '#fffbe4', 864 + ((n - 1) % 5) * 6, 172, 6, 2);
}

/** The man behind the plates, as much of him as anybody has seen since 1998. */
export function drier(ctx: Ctx, t: number): void {
  const rub = Math.round(Math.sin(t * 5)) * 2;
  const paint = { c: '#e8efe8', C: '#aebfc0', s: '#f0bd98', S: '#c98a6c', k: '#3a2430', w: '#ffffff', W: '#dfe6ec', d: '#a9b6c4', r: '#d9443f', R: '#a83040', t: '#fff6e0', T: '#d8c9b8' };
  picture(ctx, `
    ....kkkkk......
    ...kwwwwwk.....
    ..kwwWWWwwk....
    ..kwWWWWWwk....
    ..kwWWWWWwkkkkk
    ..kwwWWWsssccCC
    ...kwwwssssccCC
    ....kksSSSkCCCC
    ......kkkkkkkkk`, paint, 902, 168);
  picture(ctx, `
    ...kkkk........
    ..kttttkkkkkkkk
    .kttsssssscccCC
    .krrsssssscccCC
    .kttSSSSSSCCCCC
    .kttTkkkkkkkkkk
    .krrRk.........
    .kttTk.........
    .kttTk.........
    ..kkk..........`, paint, 898 + rub, 176);
}

/** The room, `lit` for as long as there is something over table four. */
export function pubRoom(ctx: Ctx, lit = true): void {
  plaster(ctx);
  panelling(ctx, WIDE, 196, 286, OAK, 28);
  ceiling(ctx);
  boards(ctx, '#86573f', WIDE, 286, [10, 12, 14, 18, 20], 2);
  slab(ctx, 'rgba(46,18,50,0.4)', 0, 286, WIDE, 4);
  // Where glasses have been put down, by people lying next to them.
  for (const [x, y] of [[228, 330], [240, 334], [604, 338]]) {
    oval(ctx, '#6a4038', x, y, 7, 3);
    oval(ctx, '#835540', x, y, 5, 2);
  }
  pubDoor(ctx);
  pubWindow(ctx);
  pubPictures(ctx);
  hearth(ctx);
  pipes(ctx);
  menu(ctx);
  shelves(ctx);
  rack(ctx);
  kitchen(ctx);
  slab(ctx, '#33211b', 636, 228, 206, 14);
  // A tenant in the skirting, up to date with the rent.
  slab(ctx, '#2a1626', 108, 276, 12, 10, [6, 6, 0, 0]);
  slab(ctx, tone(OAK, 0.3), 108, 274, 10, 2);
  picture(ctx, GARLIC, { w: '#f6ecd6', W: '#cdb8b4', s: '#8a6248' }, 832, 24);
  picture(ctx, HAM, { k: '#33293c', h: '#e8a878', o: '#b0603c', r: '#e2b04e', d: '#6a3038', R: '#8a3c38' }, 858, 24);

  // The first of them is over table four, and is not one of ours: `overTable` hangs it.
  const lamps = lit ? [280, TABLE_FOUR / PIXEL] : [280];
  light(ctx, LAMPLIGHT, (x, y) => {
    let k = 2.1;
    if (y < 143) {
      if (y < 13) k = 1.6;
      // A shade throws its light down a wall in a curve, wider and weaker the farther it goes.
      for (const at of lamps) {
        const [dx, dy] = [Math.abs(x - at), y - 36];
        k = Math.max(k, 2.1 + 1.2 * near(1.3 - Math.hypot(dx, dy) / 26));
        if (dy > 0) k = Math.max(k, 2.1 + 3.8 * near(1.25 - Math.hypot(dx, 7) / (dy * 1.5 + 9)) ** 0.7 * near(1.35 - Math.hypot(dx, dy) / 105));
      }
      // What the landlord's own lamp, the shelves, the fire and the bulb give back.
      if (y > 36) k = Math.max(k, 2.1 + 3.6 * near(1.15 - Math.hypot((x - 212) * 1.25, (y - 50) * 0.8) / 34));
      k = Math.max(k, 2.1 + 2.7 * near(1.3 - Math.hypot(x - 187, y - 85) / 14));
      k = Math.max(k, 2.1 + 2.8 * near(1.2 - Math.hypot((x - 368) * 0.62, y - 62) / 76));
      k = Math.max(k, 2.1 + 3.2 * near(1.15 - Math.hypot(x - 212, (y - 128) * 1.2) / 62));
      if (x > 425) k = Math.max(k, 2.1 + 3.3 * near(1.2 - Math.hypot(x - 455, y - 46) / 110));
    } else {
      for (const at of [...lamps, 372]) k = Math.max(k, 2.1 + 2.7 * near(1.15 - Math.hypot(x - at, (y - 154) * 2.6) / 82));
      k = Math.max(k, 2.1 + 4.3 * near(1.15 - Math.hypot(x - 212, (y - 142) * 2.1) / 78));
      k = Math.max(k, 2.1 + 2.1 * near(1.2 - Math.hypot(x - 460, (y - 150) * 2.4) / 70));
    }
    return k - corners(x, y, WIDE / PIXEL);
  });

  bottles(ctx);
  for (const x of [lamps[0], OVER_BAR / PIXEL]) hangingLamp(ctx, x * PIXEL);
  // He left money for this one in particular.
  picture(ctx, '.....g..... ..hgggggG.. .hggggGGGd. ..yWWWWWy..', { ...BRASS, y: '#ffd98a', W: '#fff8d8' }, 412, 70);
  // A bulb, because nobody was asked to dine in there.
  slab(ctx, '#33293c', 909, 24, 2, 30);
  picture(ctx, '.dd. .dd. hyyo hhyo .yo.', { d: '#5a5670', h: '#fffff0', y: '#ffeea8', o: '#f0b458' }, 906, 54);
  for (const x of [111, 115]) dot(ctx, '#ffe28a', x, 280);
}

/** The middle of table four, and what hangs over it. */
export const TABLE_FOUR = 298;
/** The lamp over the bar, for whoever has something to answer for. */
const OVER_BAR = 736;

function hangingLamp(ctx: Ctx, x: number): void {
  slab(ctx, '#2a1a26', x - 1, 24, 2, 36);
  picture(ctx, `
    ........dd........
    .......gggd.......
    ......hggGGd......
    ....hhhggGGGdd....
    ..hhhggggGGGGGdd..
    .hhggggggGGGGGGGd.
    hhgggggggGGGGGGGGd
    ddddddddddddddddd.
    ..yyyWWWWWWWyyyy..
    ....yyWWWWyyy.....`, { d: '#1f4048', h: '#8fd0a8', g: '#4f9a80', G: '#2f6a62', y: '#ffd98a', W: '#fff8d8' }, x - 18, 58);
}

/** For a bout the lamp over the bar comes up and the rest of the room goes down a tone, in one step or two. */
export function limelight(ctx: Ctx, full: boolean): void {
  const dark = `rgba(26,12,44,${full ? 0.26 : 0.18})`;
  slab(ctx, dark, 718, 0, 36, 56);
  for (const by of full ? [0, 14] : [0]) {
    poly(ctx, dark, 0, 0, 718 - by, 0, 718 - by, 74, 566 - by * 2, 186, 552 - by * 2, H, 0, H);
    poly(ctx, dark, WIDE, 0, 754 + by, 0, 754 + by, 74, 850 + by, 150, 856 + by, H, WIDE, H);
  }
  slab(ctx, '#fff8d8', 722, 74, 28, 4);
  slab(ctx, '#ffe9a0', 728, 78, 16, 2);
}

/** Dolors keeps the score in chalk, on a slate on the front of the bar: him with the hair on the left, herself on the right, and under each how many it takes. */
export function slate(ctx: Ctx, [his, hers]: readonly [number, number], fresh: number, last: 0 | 1 | null): void {
  once(ctx, 'slate', 712, 226, 128, 70, c => {
    for (const x of [736, 812]) slab(c, '#33293c', x, 232, 2, 8);
    slab(c, 'rgba(24,10,24,0.4)', 718, 240, 118, 54);
    slab(c, '#5a3420', 714, 236, 118, 54);
    slab(c, '#a5683f', 714, 236, 118, 2);
    slab(c, '#a5683f', 714, 236, 2, 54);
    slab(c, '#2b3a3c', 718, 240, 110, 46);
    slab(c, '#1c2830', 718, 240, 110, 2);
    picture(c, ...PACO, 722, 250);
    picture(c, ...DOLORS, 808, 248);
    slab(c, '#8fa39c', 770, 254, 6, 4);
  });
  // The last one to go up is wet yet.
  const wet = fresh < 0.7;
  const digit = (n: number, x: number, side: 0 | 1) => {
    if (wet && last === side && fresh < 0.12) return;
    letters(ctx, String(n), x, wet && last === side ? 272 : 274, wet && last === side ? '#ffe08a' : '#fffdf0', 3);
  };
  digit(his, 756, 0);
  digit(hers, 791, 1);
  const pips = (x: number, all: number, n: number) => {
    for (let i = 0; i < all; i++) slab(ctx, i < n ? '#ffe08a' : '#50666a', x + i * 8, 278, 6, 4);
  };
  pips(741, 4, his);
  pips(784, 2, hers);
}

/** Quim's, along the foot of the bar: one for every round that has been lost in his hearing, and he drinks to them all. */
export function empties(ctx: Ctx, n: number): void {
  for (let i = 0; i < Math.min(n, 9); i++) {
    const x = 624 + i * 12;
    slab(ctx, 'rgba(24,10,24,0.4)', x + 2, 298, 10, 4);
    picture(ctx, 'e...E hg..G hg..G hw.wG hg..G hgggG .GGG.', { e: '#ffffff', E: '#d5e6e4', h: '#f6fff8', g: 'rgba(196,222,224,0.55)', G: '#8fb0ba', w: '#fff4d8' }, x, 286);
  }
}

/** The glass she was drying, put down. */
export const glass = (ctx: Ctx, x: number, y: number): void => picture(ctx, '.eeee. hggggG hg..gG hg..gG hg..gG hggggG hGGGGG .GGGG.', { e: '#f6fff8', h: '#ffffff', g: '#d5e6e4', G: '#8fb0ba', '.': '' }, x, y - 16);

/** The bar itself, which stands in front of Dolors and behind Paco. */
export function bar(ctx: Ctx): void {
  under(ctx, 740, 300, 104);
  once(ctx, 'bar', 630, 190, 218, 112, c => {
    const wood = '#7a4a3a';
    slab(c, tone(wood, -0.34), 640, 238, 196, 62);
    for (let i = 0; i < 7; i++) {
      const x = 644 + i * 27.6;
      slab(c, wood, x, 244, 24, 44);
      slab(c, tone(wood, 0.2), x, 244, 24, 2);
      slab(c, tone(wood, 0.2), x, 244, 2, 44);
      slab(c, tone(wood, -0.18), x + 6, 250, 14, 32);
      slab(c, tone(wood, -0.44), x + 6, 250, 14, 2);
      slab(c, tone(wood, -0.44), x + 6, 250, 2, 32);
      slab(c, tone(wood, 0.24), x + 8, 280, 12, 2);
      slab(c, tone(wood, 0.24), x + 18, 252, 2, 30);
      if (i % 3 !== 1) slab(c, tone(wood, -0.32), x + 10 + (i % 2) * 4, 258 + (i % 3) * 5, 2, 12);
    }
    // Where feet have been, waiting.
    slab(c, tone(wood, -0.5), 640, 290, 196, 10);
    slab(c, tone(wood, -0.2), 640, 290, 196, 2);
    for (const x of [650, 700, 776, 822]) {
      slab(c, BRASS.G, x, 280, 4, 12);
      slab(c, BRASS.g, x, 280, 2, 12);
    }
    slab(c, BRASS.d, 636, 286, 204, 2);
    slab(c, BRASS.G, 636, 284, 204, 2);
    slab(c, BRASS.g, 636, 282, 204, 2);
    for (const x of [660, 716, 790]) slab(c, BRASS.h, x, 282, 18, 2);
    // Its top, thick and much wiped.
    slab(c, 'rgba(46,18,50,0.4)', 640, 240, 196, 4);
    slab(c, '#a5683f', 632, 230, 212, 10, 2);
    slab(c, '#d99a5c', 632, 230, 212, 4, 2);
    for (const [x, w] of [[656, 40], [714, 26], [784, 36]]) slab(c, '#f6c988', x, 230, w, 2);
    for (const [x, w] of [[646, 30], [702, 44], [770, 28], [808, 22]]) slab(c, '#85503a', x, 236, w, 2);
    slab(c, '#6a3c34', 634, 238, 208, 2);
    // The mat, and the taps that weep on it.
    slab(c, '#3f6a86', 760, 229, 28, 3);
    slab(c, '#6f9fb8', 760, 229, 28, 1);
    for (const [x, g, G] of [[762, '#e8685a', '#a5343c'], [776, '#5f9f7c', '#2f5f4c']] as const) {
      picture(c, `
        .gG..
        ggGG.
        hgGG.
        hgGG.
        ggGG.
        .gG..
        .PP..
        .Pp..
        PPppp
        PPppd
        .Pp.d
        .Pp..
        .Pp..
        .Pp..
        PPppd
        PPppd
        ddddd`, { g, G, h: '#fff0dc', P: '#f0e2b4', p: '#c0903f', d: '#7a4c2c' }, x, 196);
    }
    // Somebody's change, under observation.
    picture(c, '.gg gGG', BRASS, 700, 226);
    // Eggs, in a jar, since before the jar.
    picture(c, `
      .rrrrrrrrrrr.
      .RRRRRRRRRRR.
      ..gGGGGGGGg..
      .gwaaaaaaaag.
      .gwaeeaaaaag.
      .gweeEEaeeag.
      .gweEEaeeEEg.
      .gwaEaaeEEEg.
      .gwaeeaaEEag.
      .gweeEEavvag.
      .gweEEEvvVVg.
      .gwaEEavVVVg.
      .gwaeeaaVVag.
      .gweeEEaeeag.
      .GaeEEaeeEEG.
      ..GGGGGGGGG..`, { r: '#d9544a', R: '#93303c', g: '#dcebd8', G: '#93aca0', w: '#ffffff', a: '#a5b48a', e: '#fbf0d6', E: '#d6be9c', v: '#b9cc7a', V: '#7f9a5c' }, 796, 200);
  });
}

/** Where the bread was until just now. */
export function crumbs(ctx: Ctx): void {
  slab(ctx, '#85503a', 654, 230, 36, 2);
  for (const [x, y] of [[658, 230], [666, 228], [672, 230], [682, 228], [686, 230]]) dot(ctx, '#ffe0a0', x, y);
}

export function loaf(ctx: Ctx): void {
  once(ctx, 'loaf', 650, 206, 46, 28, c => picture(c, `
    ......hhhhhhhh.........
    ...hhhHHwhHHHwhhh......
    ..hhHHwwHHHwwHHHwHo....
    .hHHHwwHHHwwHHHwwHoo...
    .hHHwwHHHwwHHHwwHHooo..
    .oHHwHHHHwHHHHwHHHooo..
    .ooHHHHHHHHHHHHHooood..
    .doooooHHHHoooooooodd..
    ..ddoooooooooooooddd...
    bbbbbbbbbbbbbbbbbbbbbb.
    BBBBBBBBBBBBBBBBBBBBBB.`, { h: '#ffd48a', H: '#e09a4c', w: '#fff0c8', o: '#b9682f', d: '#7a3f2c', b: '#d6a868', B: '#8a5a3c' }, 650, 209));
}

const FIRE = ['#a8302c', '#e0602c', '#f7a03c', '#ffe08a'] as const;
/** The fire: tongues of it that lean on one another, a pixel's width at a time, over logs that never burn down. */
export function fire(ctx: Ctx, t: number): void {
  // The back of the hearth, as red as the fire is high.
  const high = Math.sin(t * 7) * 0.6 + Math.sin(t * 11.3) * 0.4;
  slab(ctx, '#5a2428', 394, 220 + Math.round(high) * 2, 60, 62, [22, 22, 0, 0]);
  slab(ctx, '#86342c', 400, 236 + Math.round(high) * 2, 48, 44, [18, 18, 0, 0]);
  FIRE.forEach((color, k) => {
    const half = 13 - k * 3;
    for (let i = -half; i <= half; i++) {
      const u = i / (half + 0.6);
      const lick = 0.66 + 0.3 * Math.sin(i * 0.8 - t * 4 + k * 0.4) * Math.sin(i * 0.31 + t * 2.3) + 0.14 * Math.sin(i * 0.5 + t * 7.3) + 0.06 * Math.sin(i * 2.1 + t * 11);
      const tall = Math.round((27 - k * 6) * (1 - u * u) ** 0.6 * lick);
      if (tall > 0) slab(ctx, color, 424 + i * 2, 276 - tall * 2, 2, tall * 2);
    }
  });
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.55 + i / 4) % 1;
    if (k < 0.8) dot(ctx, k < 0.4 ? '#ffe08a' : '#f0803c', 410 + i * 9 + Math.sin(k * 9 + i * 2) * 4, 246 - k * 36);
  }
  once(ctx, 'logs', 392, 262, 66, 24, c => picture(c, `
    .................................
    ......bbbb.......................
    ....bbBBBBbb...........bbb.......
    ...eebBBkBBBbbb.....bbbBBBee.....
    ...eoeBBBBkkBBBBbbbbBBBBBeoe.....
    ....eeBBBBBBBBBkkBBBBBBBBee......
    m....kkkBBBBBBBBBBBBBkkkk.....m..
    m..oooookkkkkkkkkkkkkooooooo..m..
    mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm..
    ..m....m....m....m....m....m.....
    ..m...oo.oo..ooo..oo.oo....m.....`, { b: '#c4683c', B: '#6a3430', k: '#38182a', e: '#ffc070', o: '#f0803c', m: '#2a1a2c' }, 393, 262));
}

/** What the fire and the window lay on the floor. */
export function floorLight(ctx: Ctx, t: number, sun: string | null): void {
  if (sun) for (const dx of [0, 30]) poly(ctx, sun, 112 + dx, 296, 136 + dx, 296, 162 + dx * 1.12, 330, 134 + dx * 1.12, 330);
  within(ctx, 250, 288, 350, 60, () => {
    const by = Math.round(Math.sin(t * 7) * 1.2 + Math.sin(t * 11.3)) * 3;
    oval(ctx, 'rgba(255,150,70,0.09)', 424, 290, 118 + by, 34 + by * 0.3);
    oval(ctx, 'rgba(255,170,80,0.12)', 424, 288, 66 + by, 18 + by * 0.3);
  });
}

export function pubNear(ctx: Ctx): void {
  // Two chairs somebody meant to put away.
  for (const x of [190, 640, 1010]) {
    for (const sx of [x, x + 38]) {
      slab(ctx, '#24141f', sx, H - 32, 6, 32);
      slab(ctx, '#573340', sx, H - 32, 2, 32);
    }
    slab(ctx, '#24141f', x - 2, H - 36, 48, 12, 4);
    slab(ctx, '#7a4a44', x + 2, H - 36, 40, 2);
    slab(ctx, '#3a2029', x, H - 34, 44, 4);
    for (const sx of [x + 11, x + 20, x + 29]) {
      slab(ctx, '#24141f', sx, H - 24, 4, 24);
      slab(ctx, '#432734', sx, H - 24, 2, 24);
    }
  }
}

/** The family, who all have the one face and the one thought. */
export const FACE = `
  ...sSSSSSd...
  ..sSSSSSSSd..
  .sSSbbSbbSSd.
  .sbbSSSSSbbd.
  .sSeeeSeeeSd.
  .sueeuSueeud.
  sdSuuSnSuuSdd
  .ddSSnnnSSdd.
  ..dSSdddSSd..
  ..dmmmmmmmd..
  ..dwwrRwwmd..
  ...ddrRddd...
  ....dssd.....`;
export const FACE_PAINT: Paint = { S: '#f0c6a4', s: '#cf9a84', d: '#96606a', b: '#4a303c', e: '#fbf2dc', u: '#a5727a', n: '#d98a7c', m: '#4a2030', w: '#f0e6cc', r: '#e87a78', R: '#b04a5a' };
/** What makes one of them different from the next, laid over that face from its own corner. */
export const KIN: readonly { hangs: readonly [number, number, number, number]; over: string; at: readonly [number, number]; paint: Paint; look: 1 | -1 }[] = [
  {
    // Great-aunt, with a comb, a ruff and a fork.
    hangs: [36, 50, 46, 56],
    over: `
      ......cCc.......
      .....cCcCc......
      ...wWWWWWWWw....
      ..wWWWwwwWWWw...
      ..WWw.....wWv...
      .wWw.......wv...
      .Wv.........v...
      .Wv.........v...
      .wv.........v...
      ..v.........v...
      ................
      ................
      ................
      f.f.............
      f.f.jJjJjJj.....
      fff.JjJjJjJJj...
      .f.JjJjJjJjJJ...
      .fggggggggggG...
      ssdgggggggggGG..
      ssdggggggggGGG..`,
    at: [-2, -5], paint: { c: '#8a4a34', C: '#c47a4a', W: '#efe8e0', w: '#c9bfc6', v: '#948a9e', J: '#fff8ea', j: '#c4b8c4', g: '#4f7a68', G: '#345448', f: '#d3d6da', s: '#dcb094', d: '#8f5f68' }, look: 1
  },
  {
    // Their youngest, who had the moustache from the start.
    hangs: [104, 34, 38, 48],
    over: `
      ....hHh......
      ...hHHhh.....
      .............
      .............
      .............
      .............
      .............
      .............
      .............
      .............
      ..hHHh.hHHh..
      .hh.......hh.
      .............
      .............
      .............
      ..bbBwwwBbb..
      .bbbbBwBbbbb.
      .bbbbbBbbbbb.
      .bbbbbbbbbbb.`,
    at: [0, -2], paint: { h: '#5a3430', H: '#8a5240', b: '#7a4a78', B: '#5a3460', w: '#fff8ea' }, look: 1
  },
  {
    // The general, who fought for second helpings.
    hangs: [420, 40, 50, 58],
    over: `
      ...aAAAAAAa.....
      .aAAAAyyAAAAa...
      aaaaaayyaaaaaa..
      ..h.........h...
      ..h.........h...
      ................
      ................
      ................
      ................
      ................
      ................
      ...hHHHhHHHh....
      ..hHh.....hHh...
      ................
      ................
      .......rrr......
      .yyyrrrRrRrrryyy
      yYyRrrrrRrrrrYyY
      yYyRrryrrryrrYyY
      .rrRrrrrrrrrrrr.
      .rrRrryrrryrrrr.`,
    at: [-1, -4], paint: { a: '#38405e', A: '#5a658a', y: '#f0c04c', Y: '#a5702c', h: '#a9a3b0', H: '#e0dce0', r: '#a84044', R: '#7a2838' }, look: -1
  },
  {
    // A cousin, with his napkin on already.
    hangs: [556, 54, 44, 54],
    over: `
      .hhhhhhhhhh..
      hhHHHHHHhhhh.
      hHhh....hhhh.
      hh........hh.
      h..........h.
      h..........h.
      .............
      .............
      .............
      .............
      .............
      h..........h.
      hh........hh.
      .hhh....hhh.k
      .hHhhhhhhhh.k
      ..nnNNNNnn..k
      .gnNNNNNNng.k
      ggnNNoNNNnggs
      ggnNNNNoNnggs
      gggnNNNNngggg`,
    at: [0, -2], paint: { h: '#5a4a4c', H: '#86726c', n: '#c4b8c4', N: '#fff8ea', o: '#d98a3c', g: '#6a5a40', k: '#d3d6da', s: '#dcb094' }, look: -1
  }
];

export function relation(ctx: Ctx, { hangs: [x, y, w, h], over, at: [dx, dy], paint, look }: (typeof KIN)[number]): void {
  frame(ctx, x, y, w, h, () => {
    slab(ctx, '#3a2a3e', x, y, w, h);
    slab(ctx, '#54394a', x + 6, y + 6, w * 0.34, h * 0.6);
    slab(ctx, '#472f44', x + 6 + w * 0.34, y + 6, w * 0.2, h * 0.44);
    const left = x + Math.round((w - 26) / 4) * 2;
    const top = y + 6 + Math.max(0, Math.round((h - 12 - (over.trim().split(/\s+/).length) * 2) / 2) * 2) - dy * 2;
    picture(ctx, FACE, FACE_PAINT, left, top);
    // Every one of them is looking at the pot.
    for (const ex of [3, 7]) slab(ctx, '#2a1c2c', left + (ex + 0.5 + look * 0.5) * 2, top + 6, 2, 4);
    picture(ctx, over, paint, left + dx * 2, top + dy * 2);
  });
}

export const FLOCK = `
  ......a......
  .....aAa.....
  ....aA.Aa....
  .a.aA.a.Aa.a.
  aAaA.aAa.AaAa
  aA.A.aAa.A.Aa
  .aAaA.a.AaAa.
  ..aaA...Aaa..
  .a..aA.Aa..a.
  aAa..aAa..aAa
  .aAaa.A.aaAa.
  ...aAaAaAa...
  .....aAa.....
  ......a......`;

export function wallpaper(ctx: Ctx): void {
  const paper = '#74507e';
  slab(ctx, paper, 0, 0, W, 214);
  for (let x = 0, i = 0; x < W; x += 40, i++) {
    slab(ctx, tone(paper, -0.09), x, 0, 20, 214);
    slab(ctx, tone(paper, 0.09), x, 0, 2, 214);
    for (let y = 14 + (i % 2) * 24; y < 212; y += 48) picture(ctx, FLOCK, { a: tone(paper, 0.08), A: tone(paper, 0.18) }, x - 2, y);
  }
  // Somebody hung here, until he was found out.
  slab(ctx, tone(paper, 0.2), 110, 112, 36, 46);
  slab(ctx, tone(paper, 0.34), 110, 112, 36, 2);
  dot(ctx, '#33293c', 127, 106);
  // It has begun to come away, and there is another under it, no better.
  poly(ctx, '#a08a64', 614, 40, 640, 40, 640, 88, 630, 78);
  for (const y of [50, 62, 74]) slab(ctx, '#86704f', 624, y, 16, 2);
  poly(ctx, tone(paper, 0.4), 606, 40, 614, 40, 632, 80, 626, 82);
  poly(ctx, tone(paper, -0.4), 614, 40, 618, 40, 634, 78, 632, 80);
}

export function tallWindow(ctx: Ctx): void {
  slab(ctx, '#4a3450', 190, 22, 88, 162, [44, 44, 0, 0]);
  slab(ctx, '#86688c', 192, 24, 84, 158, [42, 42, 0, 0]);
  slab(ctx, '#33243f', 196, 28, 76, 150, [38, 38, 0, 0]);
  board(ctx, '#8a6a86', 184, 176, 100, 8, 23);
}

/** The moon, and the island asleep below it: what a window has to show is not lit by the candles. */
export function night(ctx: Ctx): void {
  within(ctx, 200, 32, 68, 142, () => {
    // Rows of it, bluer and paler towards the sea, cut to the arch.
    const arch = (y: number) => (y < 66 ? 34 - Math.sqrt(Math.max(0, 34 * 34 - (66 - y) ** 2)) : 0);
    for (let y = 32; y < 174; y += 2) {
      const c = y < 56 ? '#2b3868' : y < 82 ? '#34487c' : y < 106 ? '#43609a' : y < 124 ? '#5a7fae' : '#3a5a8c';
      slab(ctx, c, 200 + arch(y + 1), y, 68 - arch(y + 1) * 2, 2);
    }
    for (const [x, y] of [[212, 58], [222, 44], [228, 84], [210, 96], [260, 92], [238, 104]]) dot(ctx, '#dfe6ff', x, y);
    dot(ctx, '#ffffff', 218, 70);
    oval(ctx, '#4a69a4', 248, 68, 20);
    oval(ctx, '#e8dfc4', 248, 68, 13);
    oval(ctx, '#fffbe2', 247, 67, 11);
    for (const [x, y, w, h] of [[242, 62, 3, 2], [250, 70, 2, 2], [244, 72, 1, 1]]) dot(ctx, '#dccfb4', x, y, w, h);
    // Its road on the water.
    for (const [x, y, w] of [[240, 126, 18], [244, 130, 12], [238, 134, 16], [246, 138, 8]]) slab(ctx, '#d6e2ee', x, y, w, 2);
    poly(ctx, '#26325a', 200, 134, 214, 128, 228, 134, 240, 142, 268, 140, 268, 176, 200, 176);
    poly(ctx, '#3d4f80', 200, 134, 214, 128, 224, 132, 212, 134, 200, 140);
    // The town, with the steeple in it and one light on that never goes out.
    for (const [x, y, w, h] of [[202, 150, 12, 26], [212, 144, 10, 30], [224, 152, 14, 24], [238, 148, 10, 28], [250, 154, 18, 22]]) {
      slab(ctx, '#1b2344', x, y, w, h);
      poly(ctx, '#46568a', x - 2, y, x + w / 2, y - 8, x + w / 2, y - 6, x, y + 2);
      poly(ctx, '#1b2344', x, y, x + w / 2, y - 6, x + w, y);
    }
    slab(ctx, '#1b2344', 229, 138, 6, 20);
    poly(ctx, '#1b2344', 228, 138, 232, 122, 236, 138);
    slab(ctx, '#46568a', 228, 136, 2, 16);
    for (const [x, y] of [[206, 156], [216, 150], [216, 162], [230, 160], [242, 156], [256, 160], [262, 166], [208, 166]]) slab(ctx, '#ffd27a', x, y, 2, 4);
    dot(ctx, '#fff6c0', 231, 144);
  });
  const lead = '#33243f';
  slab(ctx, lead, 232, 32, 4, 142);
  slab(ctx, '#6d5a86', 232, 32, 2, 142);
  for (const y of [78, 122]) {
    slab(ctx, lead, 200, y, 68, 4);
    slab(ctx, '#6d5a86', 200, y, 68, 2);
  }
}

export function curtains(ctx: Ctx): void {
  const red = '#a8324c';
  for (const side of [-1, 1]) {
    // Full at the top, gathered by a cord, and spreading on the floor behind the table.
    for (let y = 20; y < 254; y += 2) {
      const q = y < 126 ? 38 - ((y - 20) / 106) ** 1.6 * 20 : 18 + ((y - 126) / 128) ** 0.6 * 16;
      const wide = Math.round(q / 2) * 2;
      const from = side < 0 ? 170 : 298 - wide;
      slab(ctx, red, from, y, wide, 2);
      for (const [k, w, c] of [[0, 1, 0.2], [0.18, 1, -0.4], [0.3, 1.6, 0.24], [0.52, 1.4, -0.46], [0.7, 1, 0.2], [0.9, 1, -0.46]] as const) slab(ctx, tone(red, c), from + Math.floor((k * wide) / 2) * 2, y, Math.max(2, w * 2 * (wide / 38)), 2);
    }
    const tie = side < 0 ? 168 : 278;
    slab(ctx, '#e2b04e', tie, 124, 22, 4);
    slab(ctx, '#8a5a2c', tie, 128, 22, 2);
    picture(ctx, 'gG gG hG ggG gGG gGg g.G', BRASS, side < 0 ? 174 : 288, 130);
    // The moths dine here as well.
    if (side > 0) for (const [x, y, w] of [[284, 160, 2], [290, 176, 1]]) dot(ctx, '#33182c', x, y, w, w);
  }
  slab(ctx, 'rgba(30,14,44,0.4)', 172, 34, 126, 4);
  slab(ctx, tone(red, -0.2), 166, 14, 136, 14);
  for (let i = 0; i < 8; i++) {
    const x = 166 + i * 17;
    slab(ctx, tone(red, -0.2), x, 26, 17, 6, [0, 0, 7, 7]);
    slab(ctx, tone(red, 0.16), x + 2, 16, 5, 12);
    slab(ctx, '#e2b04e', x + 3, 32, 11, 2);
    slab(ctx, '#b9812f', x + 7, 34, 3, 4);
  }
  slab(ctx, '#a06c30', 162, 10, 144, 6);
  slab(ctx, '#f0c04c', 162, 10, 144, 2);
  for (const x of [156, 302]) picture(ctx, '.gg. hggG gggG .GG.', BRASS, x, 8);
}

/** The clock has been wrong since the war. Nobody asks which. */
export function clockCase(ctx: Ctx, stands = true): void {
  const wood = '#6d4048';
  slab(ctx, 'rgba(30,14,44,0.4)', 550, 80, 6, 134);
  // Its trunk, its foot, and the head that is too big for both.
  slab(ctx, wood, 520, 112, 26, 86);
  slab(ctx, tone(wood, 0.26), 520, 112, 2, 86);
  slab(ctx, tone(wood, -0.36), 542, 112, 4, 86);
  slab(ctx, tone(wood, -0.56), 525, 118, 16, 72);
  slab(ctx, '#d39c42', 525, 118, 16, 2);
  slab(ctx, wood, 516, 194, 34, 26);
  slab(ctx, tone(wood, 0.3), 516, 194, 34, 2);
  slab(ctx, tone(wood, -0.3), 522, 200, 22, 14);
  slab(ctx, tone(wood, -0.36), 546, 196, 4, 24);
  slab(ctx, wood, 514, 78, 38, 34);
  slab(ctx, tone(wood, 0.26), 514, 78, 2, 34);
  slab(ctx, tone(wood, -0.36), 548, 78, 4, 34);
  slab(ctx, tone(wood, -0.5), 514, 110, 38, 2);
  poly(ctx, wood, 512, 78, 514, 70, 524, 64, 530, 70, 536, 70, 542, 64, 552, 70, 554, 78);
  slab(ctx, tone(wood, 0.34), 512, 76, 42, 2);
  for (const x of [520, 531, 542]) picture(ctx, 'hg gG', BRASS, x - 1, x === 531 ? 64 : 60);
  oval(ctx, '#b9812f', 533, 94, 14);
  oval(ctx, '#f6ecd0', 533, 94, 12);
  oval(ctx, '#d3bfa8', 535, 96, 9);
  oval(ctx, '#f6ecd0', 532, 93, 9);
  for (const [x, y] of [[532, 84], [532, 102], [523, 93], [541, 93]]) dot(ctx, '#6a4048', x, y);
  if (stands) hands(ctx, 250);
}

/** What time it is, in minutes past midnight, on that face. */
export function hands(ctx: Ctx, minutes: number): void {
  for (const [turn, long] of [[minutes / 720, 5], [minutes / 60, 9]]) {
    const a = turn * Math.PI * 2;
    stroke(ctx, '#33182c', 1, 533, 94, 533 + Math.sin(a) * long, 94 - Math.cos(a) * long);
  }
}

/** The one part of it that still goes. */
export function pendulum(ctx: Ctx, t: number): void {
  const by = Math.round(Math.sin(t * 2.6) * 2) * 2;
  stroke(ctx, '#a5702c', 1, 533, 121, 533 + by, 164);
  oval(ctx, '#8a5a2c', 533 + by, 168, 5);
  oval(ctx, '#f0c04c', 532 + by, 167, 4);
  dot(ctx, '#fff0b8', 530 + by, 164);
}

/** Nobody has been up there with a match, or a cloth, for years. */
export function chandelier(ctx: Ctx, x: number): void {
  const iron = '#33203e';
  for (let y = 12; y < 30; y += 6) {
    slab(ctx, iron, x - 2, y, 4, 4);
    dot(ctx, '#33243f', x - 1, y + 2);
  }
  oval(ctx, iron, x, 34, 5, 6);
  slab(ctx, '#c9a4b0', x - 4, 30, 3, 6);
  for (const s of [-1, 1]) {
    stroke(ctx, iron, 3, x, 40, x + s * 14, 48, x + s * 30, 46, x + s * 36, 36);
    stroke(ctx, iron, 3, x, 40, x + s * 8, 52, x + s * 17, 50, x + s * 19, 40);
    stroke(ctx, '#c9a4b0', 1, x + s * 14 - 1, 46, x + s * 30 - 1, 44);
    for (const [dx, top, h] of [[36, 34, 10], [19, 38, 6]] as const) {
      const cx = x + s * dx;
      slab(ctx, '#c9a4b0', cx - 5, top, 10, 2);
      slab(ctx, iron, cx - 3, top + 2, 6, 2);
      slab(ctx, '#d3c4c4', cx - 2, top - h, 4, h);
      slab(ctx, '#9a869a', cx, top - h, 2, h);
      slab(ctx, '#d3c4c4', cx - 4, top - 3 - (h % 4), 2, 3);
    }
  }
  oval(ctx, iron, x, 56, 4, 5);
  dot(ctx, '#c9a4b0', x - 3, 52);
  // Where the spider lives, who is the only one of them who eats sensibly.
  for (const [x0, y0, x1, y1] of [[x - 34, 38, x - 16, 52], [x - 30, 46, x - 16, 42], [x + 20, 42, x + 34, 40]]) stroke(ctx, '#a998b4', 1, x0, y0, x1, y1);
  slab(ctx, '#a998b4', x + 28, 48, 1, 16);
  picture(ctx, 'k.k .k. k.k', { k: '#2a1a34' }, x + 26, 64);
}

/** A cobweb in a corner. */
export function web(ctx: Ctx, x: number, y: number): void {
  const c = '#9a86a8';
  for (const [dx, dy] of [[40, 4], [30, 18], [16, 28], [2, 36]]) stroke(ctx, c, 1, x, y, x + dx, y + dy);
  for (const k of [0.42, 0.78]) stroke(ctx, c, 1, x + 40 * k, y + 4 * k, x + 26 * k, y + 13 * k, x + 30 * k, y + 18 * k, x + 18 * k, y + 20 * k, x + 16 * k, y + 28 * k, x + 6 * k, y + 27 * k, x + 2 * k, y + 36 * k);
}

/** Can MacPuig at dinner, from close by, for whoever only looks in. It is always dinner. */
export function house(ctx: Ctx): void {
  const wood = '#6a4452';
  wallpaper(ctx);
  // A cornice, with teeth.
  slab(ctx, '#93758e', 0, 0, W, 8);
  slab(ctx, '#5a405e', 0, 6, W, 2);
  for (let x = 2; x < W; x += 12) slab(ctx, '#93758e', x, 8, 6, 4);
  slab(ctx, 'rgba(30,14,44,0.34)', 0, 12, W, 4);
  tallWindow(ctx);
  curtains(ctx);
  KIN.forEach(relative => relation(ctx, relative));
  clockCase(ctx);
  slab(ctx, wood, 0, 212, W, 40);
  for (let x = -14; x < W; x += 52) {
    slab(ctx, tone(wood, -0.14), x, 222, 42, 20);
    slab(ctx, tone(wood, -0.42), x, 222, 42, 2);
    slab(ctx, tone(wood, -0.42), x, 222, 2, 20);
    slab(ctx, tone(wood, 0.2), x + 2, 240, 40, 2);
  }
  board(ctx, tone(wood, 0.08), 0, 210, W, 6, 25);
  slab(ctx, tone(wood, -0.46), 0, 216, W, 2);
  board(ctx, wood, 0, 244, W, 10, 27);
  boards(ctx, '#7a4c4e', W, 254, [12, 14, 18, 20, 22, 24], 6);
  slab(ctx, 'rgba(30,14,44,0.4)', 0, 254, W, 6);
  // A carpet older than the house, with somebody's dinner in the pattern.
  const rug = '#86344e';
  poly(ctx, tone(rug, -0.5), 100, 292, 540, 292, 604, 350, 36, 350);
  poly(ctx, rug, 100, 290, 540, 290, 602, 346, 38, 346);
  poly(ctx, '#c08a4c', 104, 294, 536, 294, 588, 340, 52, 340);
  poly(ctx, '#4c2c58', 107, 296, 533, 296, 582, 338, 58, 338);
  poly(ctx, rug, 116, 300, 524, 300, 564, 332, 76, 332);
  for (let i = 0; i < 7; i++) {
    const x = 122 + i * 66;
    poly(ctx, '#c08a4c', x, 316, x + 12, 309, x + 24, 316, x + 12, 323);
    poly(ctx, '#4c2c58', x + 5, 316, x + 12, 312, x + 19, 316, x + 12, 320);
  }
  for (let x = 42; x < 600; x += 8) slab(ctx, '#c9a884', x, 348, 4, 4);
  chandelier(ctx, 352);

  light(ctx, CANDLELIGHT, (x, y) => {
    let k = 1.5;
    if (y < 127) {
      for (const at of [98, 278]) k = Math.max(k, 1.5 + 4.6 * near(1.12 - Math.hypot((x - at) * 0.86, y - 92) / 84));
      k = Math.max(k, 1.5 + 2.6 * near(1.2 - Math.hypot((x - 190) * 0.8, y - 108) / 88));
    } else {
      // Under the table it is nobody's business.
      k = Math.max(1.2, 1.4 + 3.2 * near(1.2 - Math.hypot((x - 170) * 0.62, (y - 168) * 1.9) / 84));
      if (y < 158) k -= 1.4 * near(1.4 - Math.abs(x - 172) / 140) * near((160 - y) / 16);
    }
    // Whoever dusts does the family, and nothing else.
    if (KIN.some(({ hangs: [l, t, w, h] }) => x >= l / 2 && x < (l + w) / 2 && y >= t / 2 && y < (t + h) / 2)) return Math.min(4.9, k + 1.2);
    return k - corners(x, y, W / PIXEL) * 0.8;
  });
  night(ctx);
  web(ctx, 0, 12);
  // The moon comes in as far as the dog.
  for (const [a, b] of [[0, 30], [36, 66]]) poly(ctx, 'rgba(120,160,230,0.2)', 118 + a, 300, 118 + b, 300, 92 + b * 1.2, 350, 92 + a * 1.2, 350);
}
