/**
 * The stern of the N.º 2, for the last few minutes of the story: a man, a
 * cask, a captain and a table, and the island getting smaller behind them. The
 * hour goes by the lines, so it is as slow an evening as whoever reads it.
 */
import { hash01 } from '../engine';
import type { PacoPose } from './people';
import { glow, oval, poly, slab, stroke, tone, words, type Ctx } from './brush';
import * as body from './body';
import { DENIM, INK, MUSTARD, SKIN, towards, WHITE } from './body';
import { CAPTAIN, CAPTAIN_MOUTH, CAPTAIN_PAINT, COAT_PAINT, FAR_OIL, FAR_SUEDE, HARD, OIL, oilskin, SEA_BOOT, SEA_RUBBER, SUEDE } from './crew';
import { tonesOf } from './planes';
import { evening, glints, HOURS, LIGHTS, LINE, lit, lowSun, SIDE } from './dusk';
import { mouthAt, rgb, Sheet, type Picture } from './figure';
import type { Shapes } from './fog';
import { drawIsle } from './isle';
import { KNOCKS } from './knocks';
import type { LineKey } from './lines/en';
import { foot, HEAD, jacketBack, OPEN, PAINT } from './paco';
import { drawCask, drawGull, drawPaco, person, smudgeOf } from './people';
import { PIXEL, stamp, within } from './pixels';
import { plume } from './plume';
import { H, W } from './places';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import { drawCup, drawPorthole, reachAt } from './porthole';
import { drawTable } from './quayside';
import type { Frame } from './render';
import { drawSnail } from './snail';
import { drawSpyglass, SHOUTS } from './spyglass';
import type { Speaker, Weather } from './story';
import { armsOf } from './acting';
import { picture } from './tones';
import { herLook } from './wreck-out';

/** Where the four of them stand. */
export const STERN = { paco: 262, cask: 322, captain: 394, table: 466, floor: 316 } as const;
/** At the rail, when there is only the sea to look at. */
const RAIL = 312;

export const HOUR: Partial<Record<LineKey, number>> = {
  'sail.paco': 1, 'sail.fernando': 1, 'sail.yes': 1, 'sail.sit': 1, 'sail.litres': 1, 'sail.damp': 1, 'sail.seat': 1, 'sail.sunset': 1, 'sail.tuesday': 1, 'sail.settles': 2, 'sail.peg': 3, 'sail.knock': 2, 'sail.new': 2, 'sail.knows': 2, 'sail.arm': 3, 'sail.nolook': 3, 'sail.ready': 2, 'sail.years': 2, 'sail.home': 3, 'sail.1974': 3,
  'sail.sea': 4, 'sail.why': 4, 'sail.dontknow': 4, 'sail.pause': 5, 'sail.fine': 5, 'sail.this': 6, 'sail.side': 6, 'sail.ofsea': 6, 'sail.island': 7
};
/** From here on they have their backs to us. */
const WATCHED = 4;
/** Where the island has got to by each hour, and how much of it there is once they are away. */
const ISLE_AT = [430, 420, 396, 340, 214, 200, 188, 180];
const AWAY = 0.92;

/* A cask, crossed out. */
const NO_CASKS = rowsOf(`
  ....rrrrrr....
  ..rrwwwwwwrr..
  .rrwwbbbbwwrr.
  .rrrbBbbBbwwr.
  rwwrrkkkkkbwwr
  rwbbrrbbbBbwwr
  rwbbbrrbbBbwwr
  rwbBbbrrbBbwwr
  rwbBbbbrrBbwwr
  rwwkkkkkrrwwwr
  .rwwbBbbBrrrr.
  .rrwwbbbbwrrr.
  ..rrwwwwwwrr..
  ....rrrrrr....`);
const NO_CASKS_PAINT = { r: '#d8402f', w: '#fff8e8', b: '#c98a4c', B: '#8f5a34', k: '#5d6679' };
const RING = rowsOf(`
  .......rrrrwwww.......
  .....rrrrrrwwwwww.....
  ...rrrrrrrrwwwwwwww...
  ..rrrrrrrrRCwwwwwwww..
  ..rrrrrR......Cwwwww..
  .rrrrrR........Cwwwww.
  .rrrrR..........Cwwww.
  rrrrR............Cwwww
  rrrrR............Cwwww
  rrrrR............Cwwww
  wwwwC............Rrrrr
  wwwwC............Rrrrr
  wwwwC............Rrrrr
  .wwwwC..........Rrrrr.
  .wwwwwC........Rrrrrr.
  ..wwwwwC......Rrrrrr..
  ..wwwwwwwwCRrrrrrrrR..
  ...CwwwwwwwrrrrrrrR...
  .....CCwwwwrrrrRR.....
  .......CCCCRRRR.......`);
const RING_PAINT = { r: '#e0523f', R: '#9c2c38', w: '#fff8e8', C: '#c8b8ae' };

/** The ship itself: what is painted once, and lies under every hour in turn. */
function stern(ctx: Ctx): void {
  // The deck, running away from us to the rail.
  slab(ctx, '#bf9058', 0, 290, W, H - 290);
  const far = (k: number) => 320 + k * 21;
  const by = (k: number) => 320 + k * 34;
  for (let k = -17; k < 17; k++) {
    const c = ['#c99a62', '#b98850', '#d2a56c', '#c2935a'][Math.floor(hash01(k + 40, 3) * 4)];
    poly(ctx, c, far(k), 290, far(k + 1), 290, by(k + 1), H, by(k), H);
    stroke(ctx, '#8a6240', 1, far(k), 290, by(k), H);
    // Where one plank ends and another goes on.
    const at = 0.15 + hash01(k + 40, 5) * 0.7;
    const [x, y] = [far(k) + (by(k) - far(k)) * at, 290 + 70 * at];
    slab(ctx, '#8a6240', x, y, 22 + at * 12, 2);
    slab(ctx, '#7a5438', x + 4, y + 4, 2, 2);
    slab(ctx, '#7a5438', x + 4, y - 4, 2, 2);
  }
  // What the rail throws on it.
  slab(ctx, 'rgba(60,30,60,0.26)', 0, 290, W, 6);
  // The bulwark, and the holes in it that let the sea out again.
  slab(ctx, '#f3e8d0', 0, 268, W, 24);
  slab(ctx, '#fff8e6', 0, 268, W, 3);
  slab(ctx, '#cbb9a4', 0, 286, W, 6);
  slab(ctx, '#a8433c', 0, 280, W, 6);
  slab(ctx, '#d8604e', 0, 280, W, 2);
  for (let x = 30; x < W; x += 104) {
    slab(ctx, '#7d5148', x, 274, 26, 6, 2);
    slab(ctx, '#3a3040', x + 2, 276, 22, 4, 2);
    // Rust, which has been coming out of it since 1974.
    for (const [dx, long] of [[4, 8], [14, 12], [20, 5]]) slab(ctx, '#b8683c', x + dx, 280, 2, long);
  }
  // Posts, three wires, and a rail that a lot of elbows have been on.
  for (let x = 12; x < W; x += 72) {
    slab(ctx, '#a99c96', x + 4, 238, 3, 32);
    slab(ctx, '#f6eedc', x, 236, 4, 34);
    slab(ctx, '#cbb9a4', x - 3, 264, 12, 6);
    slab(ctx, '#fff8e6', x - 3, 264, 12, 2);
  }
  for (const y of [246, 256]) {
    slab(ctx, '#e8e0d0', 0, y, W, 2);
    slab(ctx, '#8f8890', 0, y + 2, W, 1);
  }
  slab(ctx, '#5c3424', 0, 238, W, 2);
  slab(ctx, '#9c5c34', 0, 232, W, 6);
  slab(ctx, '#d99a58', 0, 232, W, 2);
  for (let i = 0; i < 9; i++) slab(ctx, '#7a4228', 20 + i * 70, 235, 18 + hash01(i, 9) * 20, 2);
  // Somebody has scratched a year in it, and never said why.
  words(ctx, '1974', 536, 279, 8, '#a8433c');
  // The staff at the stern.
  poly(ctx, '#8a5a34', 24, 236, 29, 236, 20, 96, 17, 96);
  poly(ctx, '#d9a464', 24, 236, 26, 236, 18, 96, 17, 96);
  oval(ctx, '#f0c04c', 18, 93, 4);
  slab(ctx, '#5c3424', 20, 226, 14, 16, 2);
  // A ring for whoever goes over, with the name of the ship they went off.
  picture(ctx, RING, RING_PAINT, 138, 236);
  // The saloon, which is shut, and the door of it, which is not.
  slab(ctx, '#b9a896', 562, 0, 6, 300);
  slab(ctx, '#f1e4ca', 568, 0, 72, 300);
  slab(ctx, '#fff6e0', 568, 0, 3, 300);
  slab(ctx, '#a8433c', 568, 268, 72, 32);
  slab(ctx, '#d8604e', 568, 268, 72, 2);
  slab(ctx, '#d9c8ae', 568, 128, 72, 2);
  for (let y = 16; y < 260; y += 28) slab(ctx, '#d0bea6', 574, y, 3, 3);
  slab(ctx, '#7d5148', 594, 150, 46, 150, [8, 0, 0, 0]);
  slab(ctx, '#2f7a6a', 598, 154, 42, 146, [6, 0, 0, 0]);
  slab(ctx, '#56a48c', 598, 158, 2, 142);
  slab(ctx, '#1f5650', 604, 232, 36, 58);
  slab(ctx, '#3f8f7c', 606, 234, 34, 56);
  oval(ctx, '#1f4a4a', 622, 192, 15);
  oval(ctx, '#d9b060', 622, 192, 13);
  oval(ctx, '#46607a', 622, 192, 10);
  slab(ctx, '#f0c04c', 602, 214, 4, 8, 1);
  // The rule she has just carried a table past.
  slab(ctx, 'rgba(60,30,60,0.24)', 578, 68, 38, 44);
  slab(ctx, '#7d5148', 574, 64, 38, 44);
  slab(ctx, '#fff8e8', 576, 66, 34, 40);
  picture(ctx, NO_CASKS, NO_CASKS_PAINT, 579, 70);
  slab(ctx, '#d8402f', 582, 101, 22, 2);
  // A lamp over it, on a bracket.
  slab(ctx, '#3a3448', 580, 30, 20, 3);
  slab(ctx, '#3a3448', 580, 30, 3, 10);
  poly(ctx, '#3a3448', 592, 33, 604, 33, 608, 41, 588, 41);
  slab(ctx, '#fff0b0', 592, 41, 12, 8, [0, 0, 4, 4]);
  rope(ctx);
  // A telescope to look back through. It takes coins, and it is counting.
  slab(ctx, '#2c3a4c', 208, 312, 26, 6, 2);
  slab(ctx, '#3f5a70', 218, 252, 7, 62);
  slab(ctx, '#7f9cac', 218, 252, 2, 62);
  slab(ctx, '#2c3a4c', 212, 246, 18, 14, 2);
  slab(ctx, '#f0c04c', 216, 250, 10, 6);
  poly(ctx, '#2c3a4c', 194, 226, 240, 234, 239, 248, 192, 244);
  poly(ctx, '#d9a33f', 196, 229, 238, 236, 237, 240, 195, 235);
  poly(ctx, '#ffe08a', 196, 229, 238, 236, 238, 237, 196, 231);
  poly(ctx, '#a5742c', 195, 235, 237, 240, 237, 245, 194, 241);
}

/** Rope, put away by somebody who likes rope, and called away before the last of it. */
function rope(ctx: Ctx): void {
  const [dark, low, mid, lit] = ['#5d3e2c', '#a5763f', '#d8b070', '#f4dba4'];
  poly(ctx, 'rgba(60,30,40,0.3)', 48, 336, 120, 334, 176, 346, 130, 349, 62, 346);
  // The end of it, which has gone for a walk over the planks.
  for (const [w, c, up] of [[10, dark, 0], [6, mid, 0], [2, lit, -2]] as const) {
    stroke(ctx, c, w, 112, 334 + up, 132, 341 + up);
    stroke(ctx, c, w, 132, 341 + up, 148, 336 + up);
    stroke(ctx, c, w, 148, 336 + up, 168, 339 + up);
  }
  for (const x of [118, 126, 138, 146, 156]) stroke(ctx, low, 2, x, 342 - (x > 140 ? 4 : x < 124 ? 4 : 0), x + 4, 336 - (x > 140 ? 4 : x < 124 ? 4 : 0));
  slab(ctx, '#c9453d', 166, 334, 4, 10);
  slab(ctx, lit, 170, 336, 4, 2);
  slab(ctx, mid, 170, 341, 6, 2);
  // Round upon round, and one of them thrown on by somebody else.
  for (const [cx, y, rx] of [[85, 336, 35], [86, 329, 33], [91, 322, 32], [84, 315, 29]] as const) {
    const ry = rx * 0.27;
    oval(ctx, dark, cx, y + 1, rx + 1, ry + 2);
    oval(ctx, low, cx, y, rx, ry + 1);
    oval(ctx, mid, cx, y - 2, rx, ry);
    oval(ctx, lit, cx - 3, y - 3, rx - 6, ry - 2);
    // The lay of it, a strand at a time round the front.
    for (let x = -rx + 4; x < rx - 2; x += 6) {
      const at = y - 2 + ry * Math.sqrt(1 - (x / rx) ** 2);
      poly(ctx, dark, cx + x, at + 2, cx + x + 2, at + 2, cx + x + 5, at - 4, cx + x + 3, at - 4);
    }
  }
  oval(ctx, low, 83, 311, 17, 4);
  oval(ctx, '#3a2834', 83, 312, 14, 3);
}

/** Nothing of the place is baked but in fog, where it would be all there is: the light is on its way down all the time. */
export function deck(_ctx: Ctx): void {}
export function deckNear(_ctx: Ctx, _wide: number): void {}
export const deckShapes: Shapes = { back: [['near', stern]], lost: [] };

const sheets = new Map<string, HTMLCanvasElement>();
function sheet(name: string): HTMLCanvasElement {
  let c = sheets.get(name);
  if (!c) {
    c = document.createElement('canvas');
    c.width = W / PIXEL;
    c.height = H / PIXEL;
    sheets.set(name, c);
  }
  return c;
}
const onSheet = (name: string, paint: (c: Ctx) => void): HTMLCanvasElement => {
  const canvas = sheet(name);
  const c = canvas.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.imageSmoothingEnabled = false;
  c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
  paint(c);
  return canvas;
};
const flat = (ctx: Ctx, picture: HTMLCanvasElement, dx = 0, dy = 0) => {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(picture, dx, dy);
  ctx.restore();
};
const painted = ['', ''];
/** The ship in the light of an hour, of which two are kept: the one it is and the one it is going to be. */
function shipAt(hour: number): HTMLCanvasElement {
  const name = `ship${hour % 2}`;
  if (painted[hour % 2] === String(hour)) return sheet(name);
  painted[hour % 2] = String(hour);
  return onSheet(name, c => {
    stern(c);
    lit(c, LIGHTS[hour].tint);
  });
}

/* The back of his head, which nobody has had to look at till now. */
const NAPE = rowsOf(`
  ....HHhhhh....
  ..HHhhhHhhhD..
  .HHhDhhhhhDhD.
  .HhhhhHhhhhhD.
  HhhDhhhhDhhhDD
  HhhhhhhhhhhDhD
  hhhhDhhhhhhhhD
  .hhhhhhDhhhDD.
  shhDhhhhhhhDDs
  sdhhhhhDhhhDDs
  .dhhDhhhhDhDd.
  ..hDhhDhhDDD..
  ...sSSSSsdd...
  ....sSSssd....`);
/** And of hers: a cap, what hair there is under it drawn over to one side for the plait, the nape it leaves bare, and a collar. */
const CAP_BACK = rowsOf(`
  .....11222222....
  ..111222222222...
  .1112222222222233
  .1122222222222233
  .1222222222222233
  ..33333333333333.
  ..gGGGGGGGGGGGgg.
  ..33333333333333.
  .sWWWWwWWWwwwxds.
  .sWWWwWWWwwxxdds.
  ..WWwWWwwxxsddd..
  ..WwWwwxxsssdd...
  ..wwwxsssssddd...
  ..YYYYYYYYyyyoo..
  .YYyyyyyyyyyyooO.
  .OOooooooooooOOO.`);
const TRESS = rowsOf(`
  .WWw.
  WWwwx
  wxWWx
  .WWwx
  WWwx.
  wxWWx
  .WWwx
  WWwx.
  wxWWx
  .TTT.
  .Wwx.
  ..Wx.`);

interface Behind {
  /** Turned round to say something, or looking at what everybody is looking at. */
  round: boolean;
  mouth: 0 | 1 | 2;
  breath: number;
  shod: boolean;
  boot: boolean;
  /** Her tea has got as far as her mouth. */
  sip: boolean;
  /** Whether it is the coat from the shop window that is turned to us. */
  coat: boolean;
}
const kept = new Map<string, Picture>();
const once = (name: string, of: Behind, face: 1 | -1, build: (s: Sheet) => void): Picture => {
  const key = [name, ...Object.values(of)].join();
  let made = kept.get(key);
  if (!made) {
    const s = new Sheet(face);
    build(s);
    kept.set(key, (made = s.finish()));
  }
  return made;
};

/* Her sea boots and what is over them, and hands that have hauled on things. */
const MUG = body.mat('#5d6679 #b9c6d0 #dfe6ea #f6fafb');
/** Her coat or her oilskin, as the cloth of a sleeve. */
const cloth = ([lit, plain, shade]: typeof OIL): body.Mat => [towards(shade, INK, 0.55), shade, plain, lit];

/** Paco with his elbows on the rail, or one of them, and a hand on what he came with. */
const pacoBehind = (of: Behind): Picture => once('paco', of, 1, s => {
  const up = -37 - of.breath;
  for (const side of [-1, 1] as const) {
    body.leg(s, { hip: [side * 3.5, -24], knee: [side * 4.5, -13], ankle: [side * 5, -2], cloth: DENIM, widths: [6.6, 5.4, 4.4], far: side > 0 });
    // The far foot is his left one, which from behind is on our left.
    foot(s, of, side < 0 ? 'far' : 'near', { x: side * 5, up: 0, as: 'flat' });
  }
  body.arm(s, { shoulder: [-6, up + 3], elbow: [-13, up + 9], wrist: [-12, up + 3], sleeve: MUSTARD, skin: SKIN, widths: [6, 5.2, 4.6], cuff: WHITE, grip: 'fist' });
  // The other hand is on the cask.
  body.arm(s, { shoulder: [6, up + 3], elbow: [13, up + 10], wrist: [21, up + 13], sleeve: MUSTARD, skin: SKIN, widths: [6, 5.2, 4.6], cuff: WHITE, grip: 'flat' });
  jacketBack(s, { top: [0, up], hem: [0, -23], sh: 7.4, waist: 5.8, low: 6.6 });
  if (of.round) {
    const rows = rowsOf(HEAD);
    if (of.mouth) rows.splice(-3, 3, ...rowsOf(OPEN[of.mouth]));
    draw(s, PAINT, rows, -7, up - rows.length);
  } else draw(s, PAINT, NAPE, -7, up - 13);
});

const captainBehind = (of: Behind): Picture => once('captain', of, of.round ? -1 : 1, s => {
  const up = -37 - of.breath;
  const way = of.round ? -1 : 1;
  for (const side of [1, -1]) {
    const [x, far] = [side * 6, side > 0];
    body.leg(s, { hip: [side * 5, -22], knee: [side * 5.6, -12], ankle: [x, -3], cloth: SEA_RUBBER, widths: [7.6, 6.2, 5], far });
    body.paint(s, body.tube([[x, -8], [x, -2]], [6.6, 5.6]), SEA_BOOT, { far });
    body.line(s, SEA_BOOT, 3, [x - 2, -8], [x + 2, -8]);
    body.shoe(s, 'flat', x, 0, SEA_BOOT, far);
  }
  const [near, far] = of.coat ? [SUEDE, FAR_SUEDE] : [OIL, FAR_OIL];
  const cuff = body.matOf(of.coat ? '#fff3d6' : '#f6cd5c');
  // The arm with the tea in it is on the side of the table, whichever way she looks.
  const reach = (side: number, tea: boolean) => {
    const [hx, hy] = tea && of.sip ? [side * 9, up + 1] : [side * 16, up + 6];
    body.arm(s, { shoulder: [side * 7.5, up + 4.5], elbow: [side * 15, up + 13], wrist: [hx, hy], sleeve: cloth(side < 0 ? near : far), skin: HARD, widths: [7.2, 6.4, 5.4], cuff, grip: tea ? undefined : 'fist', far: side > 0 });
    if (!tea) return;
    body.paint(s, body.poly([hx - 3, hy - 7], [hx + 3, hy - 7], [hx + 3, hy], [hx - 3, hy]), MUG);
    body.hand(s, 'fist', [hx, hy], HARD, side < 0);
  };
  reach(-way, false);
  reach(way, true);
  oilskin(s, tonesOf(near), up, 26, 0, true);
  if (of.round) {
    draw(s, CAPTAIN_PAINT, of.mouth ? [...CAPTAIN.slice(0, 12), ...CAPTAIN_MOUTH[of.mouth], ...CAPTAIN.slice(12 + CAPTAIN_MOUTH[of.mouth].length)] : CAPTAIN, -9, up - 13);
    draw(s, CAPTAIN_PAINT, TRESS, -11, up + 1);
  } else {
    draw(s, of.coat ? COAT_PAINT : CAPTAIN_PAINT, CAP_BACK, -9, up - 13);
    draw(s, CAPTAIN_PAINT, TRESS, -9, up - 1);
  }
});

const ease = (k: number): number => k * k * (3 - 2 * k);
const held = (n: number): number => Math.min(1, Math.max(0, n));

/** How the evening is getting on. There is one of it. */
const told = { hour: 0, was: 0, since: -99, isle: ISLE_AT[0], from: ISLE_AT[0], size: AWAY, grew: AWAY, line: null as LineKey | null, sun: [...LIGHTS[0].sun], left: [...LIGHTS[0].sun], clock: -99 };
/** How long it takes for the light to go from one hour to the next. */
const TURNS = 2.6;
/** Where the sun is when there is nothing left of it to be seen, and how long it takes over it. */
const SET = [500, 204] as const;
export const SETS = 3;
/** Hers: a cask on an island, in the sea. The island has never been asked what its flag is, and this is what she had. */
const ensign = (i: number, j: number): 'c' | 'b' | 'g' | 'G' | 'w' | 'k' => {
  const x = Math.abs(i - 14.5);
  if (x < (j === 1 || j === 6 ? 3 : 4) && j > 0 && j < 7) return j === 2 || j === 5 ? 'k' : 'w';
  if (j > 10) return j === 11 && i % 4 < 2 ? 'c' : 'b';
  return x < 12 && j >= 11 - 5 * (1 - (x / 12) ** 2) ? (i > 17 ? 'G' : 'g') : 'c';
};
const ENSIGN = { c: ['#fff8e8', '#dccfc4'], b: ['#3f8fc0', '#2c6a98'], g: ['#6cb45c', '#4c8a4c'], G: ['#4f9a50', '#3a7444'], w: ['#d09050', '#a86c3c'], k: ['#5a3428', '#43282a'] } as const;

/**
 * How large the island is over the stern while somebody shouts, or while he
 * makes up his mind whom to wave at. Whoever is waved at in whatever order, it
 * never comes any nearer, and it waits for him.
 */
export function farOff(key: LineKey | null, waving: boolean, was: number | null): number {
  const step = key ? SHOUTS.indexOf(key) : -1;
  if (step < 0) return waving && was !== null ? was : AWAY;
  const size = 1.2 - (step / SHOUTS.length) * (1.2 - AWAY);
  return was === null ? size : Math.min(size, was);
}

function tell(f: Frame): void {
  const key = f.line?.key ?? null;
  const fresh = told.clock < -9 || f.clock < told.clock || f.cued?.name === 'sail';
  told.clock = f.clock;
  let hour = told.hour;
  if (f.cued?.name === 'sail' || (key && (key.startsWith('bye.') || key.startsWith('teeth.')))) hour = 0;
  else if (key && HOUR[key]) hour = HOUR[key];
  else if (f.story.flags.done || f.cued?.name === 'back') hour = HOURS - 1;
  if (fresh || Math.abs(hour - told.hour) > 1) {
    Object.assign(told, { hour, was: hour, since: -99, isle: ISLE_AT[hour], from: ISLE_AT[hour], sun: [...LIGHTS[hour].sun], left: [...LIGHTS[hour].sun] });
  } else if (hour !== told.hour) {
    Object.assign(told, { was: told.hour, hour, since: f.clock, from: told.isle, left: [...told.sun] });
  }
  const k = f.still ? 1 : ease(held((f.clock - told.since) / TURNS));
  const slow = f.still ? 1 : ease(held((f.clock - told.since) / (TURNS * 2)));
  told.isle = told.from + (ISLE_AT[hour] - told.from) * k;
  // It goes down while we are told that it does, and all of it.
  const down = key === 'sail.pause';
  if (down && fresh) told.sun = [...(told.left = [...LIGHTS[hour].sun])];
  const [to, by] = down ? [SET, f.still ? 1 : ease(held((f.line!.age - 0.2) / SETS))] : [LIGHTS[hour].sun, slow];
  told.sun = told.left.map((v, i) => v + (to[i] - v) * by);
  // Every goodbye is said from a little farther off.
  const size = f.cued?.name === 'sail' ? (f.still ? 1.2 : 1.9 - 0.7 * ease(held(f.cued.age / 3))) : farOff(key, f.story.talk === 'wave', f.cued || fresh ? null : told.size);
  if (f.cued?.name === 'sail' || fresh || f.still) told.size = size;
  else told.size += Math.max(-0.012, Math.min(0.012, size - told.size));
}

/** How much of a shadow there is to be had from a sun as far down as that, in quarters: none once it is in the sea. */
export const shadowOf = (sun: number): number => Math.ceil(held((LINE + 26 - sun) / 30) * 4) / 4;

function smoke(ctx: Ctx, t: number, hour: number, casting: number): void {
  const shades = hour > 4 ? ['#33284f', '#4a3560', '#8a5278'] : hour > 2 ? ['#7a6488', '#a88498', '#e8a890'] : ['#9a98ac', '#c4c2cc', '#eeebe6'];
  const [edge, mid, lit] = shades;
  plume(ctx, t, { x: 606, y: -4, toX: casting ? 90 : 190, toY: 34, thick: casting ? 62 : 44, tones: [lit, mid, edge], speed: 19, seed: 9 });
}

/** The road back, which the ship makes and the sea takes up again. */
function wake(ctx: Ctx, t: number, hour: number, x: number, much: number): void {
  // Once the sun is low there is one road of light on the water, and this is not it.
  const [white, blue] = hour > 2 ? [LIGHTS[hour].sea[1], LIGHTS[hour].sea[2]] : hour ? ['#fff3d8', LIGHTS[hour].sea[2]] : ['#ffffff', '#8fd4dc'];
  for (let y = LINE + 6, r = 0; y < SIDE; y += 2 + (y - LINE) * 0.05, r++) {
    const k = (y - LINE) / (SIDE - LINE);
    const middle = x + (330 - x) * k ** 0.8;
    const half = 3 + k * k * 74 * much;
    slab(ctx, blue, middle - half * 0.8 + Math.sin(r + t) * 2, y, half * 1.6, 2);
    for (const side of [-1, 1]) {
      const run = Math.floor(t * 3 - r * 0.7);
      const long = 2 + (3 + k * 26) * hash01(r * 3 + side + run, 77);
      slab(ctx, white, middle + side * half - long / 2 + Math.sin(t * 2 + r) * 2, y, long, 2);
      if (hash01(r + side + run, 79) > 0.55) slab(ctx, white, middle + side * half * hash01(r * 5 + side + run, 81), y, long * 0.7, 2);
    }
  }
}

function flags(ctx: Ctx, t: number, windy: boolean): void {
  const wave = (i: number) => Math.round(Math.sin(t * (windy ? 7 : 3.2) - i * 0.9) * (windy ? 2 : 1.4)) * 2;
  // Hers, at the stern, a strip at a time.
  for (let i = 0; i < 15; i++) {
    const [x, y] = [21 + i * 4, 102 + (i > 1 ? wave(i) : 0) + i * (windy ? 0 : 0.8)];
    const c = Math.cos(t * 3.2 - i * 0.9) > 0.3;
    for (const col of [i * 2, i * 2 + 1]) for (let j = 0, from = 0; j < 15; j++) {
      if (j < 14 && ensign(col, j + 1) === ensign(col, from)) continue;
      slab(ctx, ENSIGN[ensign(col, from)][c ? 0 : 1], x + (col - i * 2) * 2, y + from * 2, 2, (j + 1 - from) * 2);
      from = j + 1;
    }
  }
  const paint = ['#3f7fb0', '#f0c04c', '#fff8e8', '#d9534a', '#4f9a6a'];
  stroke(ctx, '#5c4a50', 1, 18, 96, 80, 72, 150, 40, 226, -4);
  for (let i = 0; i < 8; i++) {
    const k = (i + 0.6) / 8.4;
    const [x, y] = [18 + k * 208, 96 - k * 66 - k * k * 34 + 6];
    const c = paint[(i * 2) % 5];
    const by = wave(i) / 2;
    poly(ctx, c, x, y - 4, x + 14, y - 10, x + 13 + by, y + 5, x + 1 + by, y + 11);
    poly(ctx, tone(paint[(i * 2 + 3) % 5], 0), x + 7, y - 7, x + 14, y - 10, x + 13 + by, y + 5, x + 7 + by, y + 8);
  }
}

/** Whoever is on board, with the light on them. */
function aboard(c: Ctx, f: Frame, says: (who: Speaker) => boolean, hour: number, notYet: string): void {
  const { paco: px, cask, captain: cx, table, floor } = STERN;
  const watching = hour >= WATCHED;
  const y = watching ? RAIL : floor;
  const standing = [[px, 15], [cask, 19], [cx, 22], [table, 20]] as const;
  // They go out with the sun, a step at a time, and what is left is what the lamp over the door makes of them.
  const low = hour > 2 ? shadowOf(told.sun[1]) : 0;
  if (low) for (const [x, w] of standing) poly(c, `rgba(50,24,70,${low * 0.34})`, x - w, y, x + w, y, x + w - 46 - (hour - 3) * 5, H, x - w * 1.3 - 46 - (hour - 3) * 5, H);
  else if (hour > 4) for (const [x, w] of standing) {
    poly(c, 'rgba(30,18,58,0.2)', x - w, y - 2, x + w, y - 2, x + w - 24, y + 10, x - w - 20, y + 10);
    poly(c, 'rgba(30,18,58,0.24)', x - w, y - 2, x + w, y - 2, x + w - 10, y + 5, x - w - 8, y + 5);
  }
  drawGull(c, 528, 233, false, f.still ? 0 : f.clock);
  const own = (who: Speaker) => (f.still && !says(who) ? 0 : f.clock);
  // By then she has drunk it.
  const empty = f.line?.key === 'sail.arm' || f.line?.key === 'sail.nolook';
  drawTable(c, table, y - 4, watching || empty ? null : f.still ? 0 : f.clock);
  if (empty && !reachAt(f.line!.key, f.line!.age, f.still, CUP)?.held) drawCup(c, CUP, f.line!.key === 'sail.nolook');
  if (watching) {
    const stand = (who: 'paco' | 'captain', x: number) => {
      const clock = own(who);
      const talks = says(who);
      // She takes hers when there is nothing left to say.
      const of: Behind = { round: talks, mouth: mouthAt({ talking: talks, clock }), breath: Math.sin(clock * 1.7 + (who === 'paco' ? 0 : 2)) > 0.2 ? 1 : 0, shod: !!f.paco.shod, boot: f.paco.boot, sip: who === 'captain' && !talks && (f.still || Math.sin(clock * 0.55) > 0.75), coat: who === 'captain' && !!f.story.flags.weekend };
      const made = who === 'paco' ? pacoBehind(of) : captainBehind(of);
      stamp(c, made.canvas, x, y, made.ox, made.oy);
    };
    oval(c, 'rgba(38,26,52,0.26)', px, y, 18, 4);
    oval(c, 'rgba(38,26,52,0.26)', cx, y, 26, 5);
    stand('paco', px);
    drawCask(c, cask, y + 2, 0.75, notYet, smudgeOf(f.story));
    stand('captain', cx);
    return;
  }
  const arms = armsOf('captain', f);
  person(c, cx, floor, herLook(f.story), { face: -1, talking: says('captain'), clock: own('captain'), arms: arms === 'up' ? 'up' : 'hips' });
  const key = f.line?.key;
  // Something in there has manners.
  const back = f.line?.key === 'sail.knock' && !f.still ? KNOCKS.back.findIndex(at => f.line!.age > at && f.line!.age < at + 0.22) : -1;
  drawCask(c, cask + (back < 0 ? 0 : Math.floor(f.line!.age * 18) % 2 ? 2 : -2), floor + 2, 0.75, notYet, smudgeOf(f.story));
  // Until somebody else is to sit there.
  if (f.line?.key === 'snail.sail' || f.line?.key === 'snail.sail2') drawSnail(c, cask, floor - 58, -1);
  if (back >= 0) for (const [dx, dy, w, h] of [[-34, -44, 8, 2], [-32, -56, 6, 2], [26, -44, 8, 2], [26, -56, 6, 2]]) slab(c, '#fff6d8', cask + dx, floor + dy, w, h);
  const him: PacoPose = { ...f.paco, casks: 0, clock: f.still && !f.paco.talking ? 0 : f.clock };
  // He pats it.
  if (f.line?.key === 'sail.ready') Object.assign(him, { face: 1, act: 'receive', held: null, stride: 0 });
  if (f.line?.key === 'sail.knock') {
    const age = f.still ? 0 : f.line.age;
    const hits = KNOCKS.his.some(at => age > at && age < at + 0.14);
    // Twice, with a knuckle, and then he waits.
    Object.assign(him, { face: 1, act: age < 1.1 ? 'receive' : 'recoil', was: 'receive', into: 3, held: null, stride: 0 });
    drawPaco(c, px + (age < 1.1 ? (hits ? 14 : 10) : 0), floor, him);
    return;
  }
  if (key === 'sail.settles') {
    // The one that nobody else has been let sit on.
    Object.assign(him, { face: -1, act: 'rest', held: null, stride: 0, sitting: true });
    drawPaco(c, cask + 4, floor - 52, him);
    return;
  }
  drawPaco(c, px, floor, him);
}
/** Where she keeps her tea, on a cask with a cloth on. */
const CUP = [STERN.table - 4, STERN.floor - 62] as const;

/** Whoever is there, and whatever moves. */
export function drawDeck(ctx: Ctx, f: Frame, weather: Weather, t: number, says: (who: Speaker) => boolean, notYet: string): void {
  tell(f);
  const { hour, was } = told;
  const k = f.still ? 1 : held((f.clock - told.since) / TURNS);
  const between = (from: () => void, to: () => void) => {
    if (k < 1) from();
    ctx.save();
    ctx.globalAlpha = k;
    to();
    ctx.restore();
  };
  // By day it is the weather's sky, which is there already.
  between(() => was && flat(ctx, evening(was)), () => hour && flat(ctx, evening(hour)));
  const casting = f.cued?.name === 'sail' ? 1 : 0;
  if (hour || weather === 'sun') {
    ctx.save();
    // On a windy day there has been none of it till now.
    if (weather !== 'sun' && !was) ctx.globalAlpha = k;
    lowSun(ctx, told.sun[0], told.sun[1], was + (hour - was) * k);
    ctx.restore();
  }
  smoke(ctx, t, hour, casting);
  drawIsle(ctx, told.isle, told.size, k < 0.5 ? was : hour, t, hour < 2);
  if (hour) glints(ctx, hour, told.sun[0], t);
  wake(ctx, t, hour, told.isle, casting ? 1.35 : hour > 4 ? 0.7 : 1);
  between(() => flat(ctx, shipAt(was)), () => flat(ctx, shipAt(hour)));
  if (hour > 2) {
    // Somebody has put the lamp on, and the galley is doing something about supper.
    slab(ctx, '#fff6c8', 592, 41, 12, 8, [0, 0, 4, 4]);
    glow(ctx, 598, 46, 54, '255,214,120');
    oval(ctx, '#ffc862', 622, 192, 10);
    oval(ctx, '#ffe7a0', 619, 189, 6);
    glow(ctx, 622, 192, 34, '255,206,110');
  }
  const cloth = onSheet('flags', c => {
    flags(c, t, weather === 'wind');
    lit(c, LIGHTS[hour].tint);
  });
  flat(ctx, cloth);
  const people = onSheet('people', c => aboard(c, f, says, hour, notYet));
  const { rim, tint } = LIGHTS[hour];
  if (rim && hour > 1) {
    // The sun gets round the edge of them.
    const edge = onSheet('edge', c => {
      flat(c, people);
      lit(c, rim);
    });
    within(ctx, 0, 0, W, STERN.floor - 24, () => {
      flat(ctx, edge, 1, 0);
      if (hour > 3) flat(ctx, edge, 0, -1);
    });
  }
  lit(people.getContext('2d')!, tint);
  flat(ctx, people);
  drawPorthole(ctx, f.line?.key ?? null, f.line?.age ?? 0, f.still, CUP);
  drawSpyglass(ctx, f, says);
  // The next hour is painted while this one is being read.
  if (k === 1 && hour < HOURS - 1) {
    evening(hour + 1);
    shipAt(hour + 1);
  }
}

/** For the test. */
export const ABOARD: readonly Drawing[] = [...drawings(PAINT, NAPE), ...drawings(CAPTAIN_PAINT, CAP_BACK, TRESS), ...[[RING, RING_PAINT] as const, [NO_CASKS, NO_CASKS_PAINT] as const].flatMap(([rows, c]) => drawings(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, rgb(v)])), rows))];
