/** Can MacPuig as a room one walks about in: the front door, the table, whatever she watches the island through, and the kitchen. What does not move is painted here once. */
import { hash01 } from '../engine';
import { dot, glow, oval, poly, slab, stroke, tone, within, words, type Ctx } from './brush';
import {
  board, boards, BRASS, CANDLELIGHT, chandelier, clockCase, corners, curtains, FLOCK, frame, KIN, LAMPLIGHT, light, near, night, relation, tallWindow, web
} from './inside';
import { H, WIDTH } from './places';
import { signed } from './signs';
import { picture } from './tones';

const WIDE = WIDTH.house;
/** Where the wall meets the floor, and where the kitchen begins. */
const FOOT = 276;
export const POST = 940;
/** How far along the window, the clock and what hangs between them stand, from where they are when one looks in from close by. */
const WINDOW = 96;
export const CLOCK = 172;

function paper(ctx: Ctx): void {
  const c = '#74507e';
  slab(ctx, c, 0, 0, POST, 220);
  for (let x = 0, i = 0; x < POST; x += 40, i++) {
    slab(ctx, tone(c, -0.09), x, 0, 20, 220);
    slab(ctx, tone(c, 0.09), x, 0, 2, 220);
    for (let y = 14 + (i % 2) * 24; y < 212; y += 48) picture(ctx, FLOCK, { a: tone(c, 0.08), A: tone(c, 0.18) }, x - 2, y);
  }
  // A cornice, with teeth.
  slab(ctx, '#93758e', 0, 0, POST, 8);
  slab(ctx, '#5a405e', 0, 6, POST, 2);
  for (let x = 2; x < POST; x += 12) slab(ctx, '#93758e', x, 8, 6, 4);
  slab(ctx, 'rgba(30,14,44,0.34)', 0, 12, POST, 4);
}

function dado(ctx: Ctx): void {
  const wood = '#6a4452';
  slab(ctx, wood, 0, 216, POST, FOOT - 216);
  for (let x = -14; x < POST; x += 52) {
    slab(ctx, tone(wood, -0.14), x, 228, 42, 30);
    slab(ctx, tone(wood, -0.42), x, 228, 42, 2);
    slab(ctx, tone(wood, -0.42), x, 228, 2, 30);
    slab(ctx, tone(wood, 0.2), x + 2, 256, 40, 2);
    slab(ctx, tone(wood, 0.2), x + 40, 230, 2, 28);
  }
  board(ctx, tone(wood, 0.08), 0, 214, POST, 6, 25);
  slab(ctx, tone(wood, -0.46), 0, 220, POST, 2);
  board(ctx, wood, 0, FOOT - 12, POST, 12, 27);
}

/** Eleven of them, no two from the same shop, and every one on the inside. */
function frontDoor(ctx: Ctx): void {
  const oak = '#7a3f3c';
  slab(ctx, 'rgba(30,14,44,0.4)', 104, 104, 6, FOOT - 104);
  slab(ctx, '#4a2c3a', 14, 96, 92, FOOT - 96);
  slab(ctx, '#9a6a58', 14, 96, 92, 3);
  slab(ctx, '#9a6a58', 14, 96, 3, FOOT - 96);
  // Over it, somebody's horns.
  slab(ctx, '#2a1826', 22, 104, 76, FOOT - 104);
  slab(ctx, oak, 24, 106, 72, FOOT - 106);
  for (let i = 0; i < 5; i++) {
    const x = 24 + i * 15;
    slab(ctx, tone(oak, i % 2 ? 0.05 : -0.05), x, 106, 14, FOOT - 106);
    slab(ctx, tone(oak, 0.2), x, 106, 2, FOOT - 106);
    slab(ctx, tone(oak, -0.46), x + 13, 106, 2, FOOT - 106);
  }
  const iron = { k: '#33283f', K: '#6d6484', h: '#a9a0bd', b: '#b9812f', B: '#f0c04c', s: '#8f98a4', S: '#d9e2e6', r: '#c9453d', R: '#ff8a6c', d: '#1a1220' };
  // A bar on two hooks.
  slab(ctx, 'rgba(20,8,20,0.5)', 26, 120, 72, 4);
  board(ctx, '#a5744a', 20, 112, 78, 8, 61);
  for (const x of [28, 84]) picture(ctx, 'kKk khk khk khk khk kkk', iron, x, 110);
  // Bolts, short and long.
  for (const [y, from, w] of [[128, 62, 34], [204, 50, 46], [256, 66, 30]] as const) {
    slab(ctx, '#33283f', from, y, w, 8);
    slab(ctx, '#8f98a4', from + 2, y + 2, w, 3);
    slab(ctx, '#d9e2e6', from + 2, y + 2, w, 1);
    slab(ctx, '#6d6484', from + 6, y - 2, 4, 11);
    slab(ctx, '#33283f', 94, y - 2, 6, 12);
  }
  // A padlock, a rim lock with its key in, a wheel off a safe, a chain, a hasp, a latch and one from a diary.
  picture(ctx, '..SSSS.. .Ss..sS. .S....S. .S....S. BBBBBBBB BbbddbbB BbbddbbB BbbbdbbB .bbbbbb.', iron, 74, 144);
  slab(ctx, '#33283f', 72, 141, 22, 4);
  picture(ctx, 'kkkkkkkkkkkk khhhhhhhhhKk kKKKKKKKKKKk kKKddKKKKKKk kKKddKKBBKKk kKKKdKBbbBKk kkkkkkkBBkkk .......b.... .......bb... .......b....', iron, 70, 168);
  picture(ctx, '....K..... .K.KhK.K.. ..KhhhhK.. .KhKddKhK. KhhdBBdhhK .KhKddKhK. ..KhhhhK.. .K.KhK.K.. ....K.....', iron, 40, 172);
  for (let i = 0; i < 9; i++) slab(ctx, i % 2 ? '#d9e2e6' : '#8f98a4', 56 + i * 4, 154 + Math.round(Math.sin((i / 8) * Math.PI) * 5) * 2 - (i % 2) * 2, i % 2 ? 4 : 4, i % 2 ? 2 : 4);
  slab(ctx, '#33283f', 50, 150, 8, 10);
  slab(ctx, '#33283f', 90, 150, 6, 10);
  picture(ctx, 'KKKKKKKKKK KhhhKKKhhK KKKKKKKKKK .....SS... ....BBBB.. ....BdbB.. ....bbbb..', iron, 72, 220);
  picture(ctx, 'RRRR RrBr rrrr', iron, 84, 240);
  picture(ctx, '.KKKK. KhKKKk KKddKk KKddKk .kkkk.', iron, 60, 236);
  // What the post is pushed through, which has been nailed up.
  slab(ctx, '#33283f', 30, 214, 18, 8);
  slab(ctx, '#f0c04c', 32, 216, 14, 4);
  board(ctx, '#a5744a', 28, 215, 24, 5, 63);
  // A mat with a view on visitors.
  poly(ctx, '#3a2436', 14, 284, 110, 284, 120, 304, 6, 304);
  poly(ctx, '#a5744a', 16, 282, 108, 282, 116, 300, 10, 300);
  poly(ctx, '#7a5238', 22, 285, 103, 285, 109, 297, 17, 297);
  words(ctx, signed('sit'), 62, 296, 9, '#f0d8a4');
}

/** Where he hangs his hat. */
export const PEG = [172, 140] as const;
/** The hooks beside the door: coats that nobody has ever been let out in. */
function coats(ctx: Ctx): void {
  board(ctx, '#8a5a50', 110, 128, 72, 6, 29);
  // The end one is for company.
  slab(ctx, '#f0c04c', 170, 130, 4, 8);
  slab(ctx, '#f0c04c', 168, 136, 8, 2);
  for (const [x, c, long] of [[112, '#4f7a68', 78], [128, '#a8503c', 64], [144, '#5a6490', 86]] as const) {
    slab(ctx, '#f0c04c', x + 6, 130, 4, 4);
    slab(ctx, 'rgba(30,14,44,0.4)', x + 4, 138, 16, long);
    poly(ctx, tone(c, -0.3), x + 4, 134, x + 12, 134, x + 17, 142, x + 18, 134 + long, x, 134 + long, x, 142);
    poly(ctx, c, x + 4, 134, x + 9, 134, x + 12, 142, x + 12, 134 + long, x, 134 + long, x, 142);
    slab(ctx, tone(c, 0.24), x + 2, 144, 2, long - 12);
    for (const y of [150, 162, 174]) dot(ctx, '#f0d8a4', x + 10, y);
  }
  // One of them has been here so long that it has had a letter.
  slab(ctx, '#fff6dc', 116, 176, 8, 6);
  slab(ctx, '#c9453d', 120, 178, 2, 2);
}

/** Everybody in 1951: six people looking at a camera and one looking at the fish. */
const GROUP = `
  bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbkbkb
  bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbkbkb
  bbbbbhhhbbbbbbkkkbbbbbbbhhhbbbbbbbbbkkkkk
  bbbbhhhhhbbbbkkkkkbbbbbhhhhhbbbbbbbbkmmmk
  bbbbhsssbbbbbksssbbbbbbhssshbbbbbbbbksssk
  bbbbseesbbbbbseesbbbbbbseesbbbbbbbbbbsesb
  bbbbssssbbhhbssssbbhhhbssssbhhhbbbbbbsssb
  bbbmsmmsmhhhhmmmmbhhhhhsmmshhhhhbbbbbcccc
  bbccwwwccshhhccwcchssshcwwchssshbbbbcccccc
  bbcccwcccseesccwccseesscccccsseesbbbccccc
  bbcccccccssssccccccssssccccccssssbbbccccc
  bccccccccssmsccccccsmmsccccccsmmsbbcccccc
  bccccccwwwwwwwwwwwwwwwwwwwwwwwwwwwwwccccc
  cccccwwWWWWWWWWWWWWWWWWWWWWWWWWWWWWWwwccc
  cccwwWWWWWWWWWfffffffWffWWWWWWWWWWWWWWwwc
  wwwWWWWWWWWWWfefffffffffWWWWWWWWWWWWWWWWw
  WWWWWWWWWWWWWfffffffWffWWWWWWWWWWWWWWWWWW
  WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW`;
function group(ctx: Ctx): void {
  frame(ctx, 738, 58, 94, 52, () => {
    slab(ctx, '#5a4a4c', 738, 58, 94, 52);
    picture(ctx, GROUP.trim().split(/\s+/).map(r => r.slice(0, 41)), { b: '#7a6658', k: '#33262c', h: '#4a3834', s: '#e8d0a8', e: '#4a342c', m: '#8a6a58', c: '#5a463e', w: '#cdb890', W: '#f3e4c0', f: '#8a7a68' }, 744, 65);
  });
  slab(ctx, '#f0c04c', 776, 104, 18, 5);
  dot(ctx, '#7a4c2c', 780, 106, 5);
}

/** A window she has had made for the purpose, low enough to sit at. */
function lookout(ctx: Ctx): void {
  slab(ctx, '#4a3450', 838, 72, 92, 116);
  slab(ctx, '#86688c', 840, 74, 88, 112);
  slab(ctx, '#33243f', 844, 78, 80, 104);
  // Its seat, with somebody's whole day on it.
  board(ctx, '#8a6a86', 832, 184, 104, 8, 23);
  slab(ctx, '#6a4452', 838, 192, 92, 28);
}

/** The beach by night, with one light where his is. */
function beachView(ctx: Ctx): void {
  within(ctx, 848, 82, 72, 96, () => {
    for (let y = 82; y < 178; y += 2) slab(ctx, y < 98 ? '#2b3868' : y < 116 ? '#34487c' : y < 130 ? '#43609a' : y < 142 ? '#5a7fae' : '#34568a', 848, y, 72, 2);
    for (const [x, y] of [[856, 90], [872, 96], [890, 88], [908, 100], [900, 112], [862, 108]]) dot(ctx, '#dfe6ff', x, y);
    // The lighthouse, and the sand below it.
    slab(ctx, '#e8dfe6', 902, 112, 6, 28);
    slab(ctx, '#c9565c', 902, 120, 6, 6);
    slab(ctx, '#ffe9a0', 902, 107, 6, 5);
    poly(ctx, 'rgba(255,233,160,0.3)', 902, 109, 850, 98, 850, 118);
    for (const [x, y, w] of [[852, 146, 14], [870, 144, 10], [884, 148, 16]]) slab(ctx, '#d6e2ee', x, y, w, 2);
    poly(ctx, '#26325a', 890, 142, 920, 136, 920, 150, 890, 148);
    poly(ctx, '#8f8aa4', 848, 160, 880, 154, 920, 150, 920, 180, 848, 180);
    poly(ctx, '#b9b0bd', 848, 160, 880, 154, 920, 150, 920, 152, 880, 157, 848, 163);
    // What he has left there, in the way of footprints.
    for (const [x, y] of [[858, 172], [864, 169], [871, 169], [878, 165], [885, 165], [892, 161]]) slab(ctx, '#5a5a80', x, y, 3, 2);
  });
  for (const x of [882]) {
    slab(ctx, '#33243f', x, 82, 4, 96);
    slab(ctx, '#6d5a86', x, 82, 2, 96);
  }
  slab(ctx, '#33243f', 848, 128, 72, 4);
  slab(ctx, '#6d5a86', 848, 128, 72, 2);
}

/** A cushion with the shape of her in it, the flask, and half a cake. */
function daysOut(ctx: Ctx): void {
  picture(ctx, '..rrrrrrrrrrr.. .rRRRRRRRRRRRr. rRRRddddddRRRrr rRRRRRRRRRRRRrD .rDDDDDDDDDDDD. ..y.........y..', { r: '#c95a6a', R: '#a83c54', d: '#7a2844', D: '#5f2040', y: '#f0c04c' }, 838, 172);
  picture(ctx, '.ccc. .cCC. .ttt. gGGGk wggGk gGGGk wggGk gGGGk wggGk gGGGk .kkk.', { c: '#e8e2ea', C: '#a99fb8', t: '#c9453d', g: '#5f9a7c', G: '#3f7460', w: '#d9443f', k: '#24483f' }, 874, 162);
  // Half of it, and a very straight cut.
  picture(ctx, '....cr......... ..WWWWWWWs..... .WWWWWWWWs..... .bbbbbbbbB..... .jjjjjjjjJ..... .bbbbbbbbB..... PPPPPPPPPPPPPPP ..pppppppppppp.', { c: '#ff8a6c', r: '#c9343d', W: '#fff6e8', s: '#d9c9c4', b: '#e0a860', B: '#a56c38', j: '#c9343d', J: '#8a2438', P: '#fbf7ee', p: '#a99fb0' }, 892, 168);
}

/** The brass one, which has never been pointed at a star. */
export function telescope(ctx: Ctx): void {
  const [x, y] = [824, 196];
  for (const [dx, c] of [[-26, '#5a3436'], [26, '#5a3436'], [2, '#8a5648']] as const) {
    stroke(ctx, '#24141f', 8, x, y, x + dx, 296);
    stroke(ctx, c, 4, x, y, x + dx, 294);
  }
  slab(ctx, '#24141f', x - 16, 252, 34, 5);
  slab(ctx, '#b9812f', x - 14, 253, 30, 2);
  oval(ctx, '#24141f', x, y - 2, 10, 8);
  oval(ctx, '#b9812f', x, y - 3, 8, 6);
  // From her eye on the left, up to the glass, which is as good as out of the window.
  const tube = (from: number, to: number, r: number, c: readonly [string, string, string]) => {
    const [ax, ay, bx, by] = [x - 56 + from, y + 10 - from * 0.4, x - 56 + to, y + 10 - to * 0.4];
    const [u, v] = [-0.37, -0.93];
    const strip = (color: string, k0: number, k1: number, more = 0) => poly(ctx, color, ax + u * k0 - more, ay + v * k0 + more * 0.4, bx + u * k0 + more, by + v * k0 - more * 0.4, bx + u * k1 + more, by + v * k1 - more * 0.4, ax + u * k1 - more, ay + v * k1 + more * 0.4);
    strip('#24141f', r + 2, -r - 2, 2);
    strip(c[1], r, -r);
    strip(c[0], r, r * 0.4);
    strip(c[2], -r * 0.4, -r);
  };
  const brass = ['#ffe39a', '#e0a83c', '#8a5a2c'] as const;
  const collar = ['#fff6d0', '#f0c04c', '#a5702c'] as const;
  tube(0, 8, 5, ['#6d6484', '#40384f', '#24141f']);
  tube(8, 38, 7, brass);
  tube(78, 112, 12, brass);
  tube(40, 80, 9, ['#c95a4a', '#9a3440', '#5f2036']);
  tube(36, 42, 9, collar);
  tube(74, 80, 12, collar);
  tube(110, 118, 14, collar);
}

/** The rug that says there is nothing under it. */
function trapdoor(ctx: Ctx): void {
  poly(ctx, '#24141f', 776, 304, 880, 304, 890, 336, 766, 336);
  poly(ctx, '#8a5a48', 780, 307, 876, 307, 885, 333, 771, 333);
  for (const k of [0.25, 0.5, 0.75]) stroke(ctx, '#4a2c34', 2, 780 + 96 * k, 307, 771 + 114 * k, 333);
  stroke(ctx, '#b57c5c', 1, 780, 307, 876, 307);
  for (const y of [312, 326]) for (const x of [776, 868]) {
    slab(ctx, '#33283f', x, y, 16, 5);
    slab(ctx, '#8f98a4', x, y, 16, 1);
  }
  // Too small by half, and put down at an angle.
  poly(ctx, 'rgba(20,8,20,0.5)', 798, 308, 860, 314, 850, 337, 792, 328);
  poly(ctx, '#3f7a74', 798, 304, 860, 310, 850, 333, 792, 325);
  poly(ctx, '#e8c878', 803, 307, 854, 312, 846, 330, 798, 323);
  poly(ctx, '#2f5f64', 806, 309, 850, 313, 843, 328, 802, 322);
  // A ring that has come through it.
  stroke(ctx, '#24141f', 5, 834, 324, 834, 318, 842, 318, 842, 324);
  stroke(ctx, '#d9e2e6', 2, 834, 324, 834, 318, 842, 318, 842, 324);
  // And a note about it.
  poly(ctx, '#24141f', 802, 302, 832, 305, 830, 323, 799, 320);
  poly(ctx, '#fff6dc', 804, 304, 830, 307, 828, 321, 801, 318);
  words(ctx, 'NO', 815, 317, 9, '#a83040');
}

const TILE = ['..b.. .bBb. bBoBb .bBb. ..b..', '..... .bb.b bkbbB .bb.B .....', 'b...b .bBb. .BoB. .bBb. b...b'];
function kitchen(ctx: Ctx): void {
  const glaze = '#9fb8b0';
  slab(ctx, '#c9b9a8', POST, 0, WIDE - POST, 60);
  slab(ctx, tone(glaze, -0.3), POST, 56, WIDE - POST, FOOT - 56);
  for (let r = 0; r < 14; r++) for (let i = 0; i < 29; i++) {
    const [x, y] = [POST + 8 + i * 16, 60 + r * 16];
    const k = hash01(r * 13 + i, 71);
    const c = k > 0.76 ? tone(glaze, 0.12) : k < 0.18 ? tone(glaze, -0.08) : glaze;
    slab(ctx, c, x, y, 14, 14);
    slab(ctx, tone(glaze, 0.42), x, y, 14, 2);
    slab(ctx, tone(glaze, 0.42), x, y, 2, 14);
    if ((r + i * 2) % 9 === 0) picture(ctx, TILE[(r + i) % 3], { b: '#4f7f98', B: '#36587c', o: '#e2b04e', k: '#8fb09c' }, x + 2, y + 2);
  }
  board(ctx, '#8a5a50', POST, 52, WIDE - POST, 8, 31);
  slab(ctx, 'rgba(46,18,50,0.3)', POST, 60, WIDE - POST, 4);
  // Beams with what there will be cauliflower with.
  for (const x of [980, 1190, 1350]) {
    board(ctx, '#5a3834', x, 0, 12, 52, x);
  }
  // Pans, by size. She has never let anybody use the big one.
  stroke(ctx, '#33283f', 2, 960, 72, 1030, 72);
  for (const [x, r] of [[972, 8], [992, 10], [1016, 12]] as const) {
    slab(ctx, '#33283f', x - 1, 72, 3, 18);
    oval(ctx, '#33202c', x, 90 + r, r + 2);
    oval(ctx, '#c9743c', x, 90 + r, r);
    oval(ctx, '#f0a868', x - 2, 88 + r, r - 4);
    oval(ctx, '#d98a50', x, 90 + r, r - 5);
  }
  // The post where the dining room stops.
  slab(ctx, 'rgba(46,18,50,0.34)', POST + 12, 8, 6, FOOT - 8);
  slab(ctx, '#6a4452', POST - 4, 0, 16, FOOT + 2);
  slab(ctx, '#9a6a78', POST - 4, 0, 3, FOOT + 2);
  slab(ctx, '#3f2838', POST + 9, 0, 3, FOOT + 2);
  slab(ctx, '#7a5262', POST - 8, 0, 24, 14);
  slab(ctx, '#7a5262', POST - 8, FOOT - 14, 24, 18);
  slab(ctx, '#9a6a78', POST - 8, FOOT - 14, 24, 2);
}

/** Where the plates live, when they are let. */
export const DRESSER = { x: 1024, y: 84, w: 92 } as const;
const PLATE = '...hhhhhh... .hhwwwwwwhh. .hwwbbbbwwd. hwwbwwwwbwwd hwbwwrrwwbwd hwbwrwwrwbwd hwbwwrrwwbwd hwwbwwwwbwwd .hwwbbbbwwd. .ddwwwwwwdd. ...dddddd...';
const CHINA = { h: '#ffffff', w: '#f3efe8', d: '#a9a3b8', b: '#5f7ea4', r: '#c9565c' };
/** As many of its shelves as have anything on them, from the top. */
export function crockery(ctx: Ctx, shelves: number, from = 0): void {
  const { x, y } = DRESSER;
  for (let s = from; s < shelves; s++) {
    const foot = y + [40, 76, 126][s];
    if (s === 1 && from === 0) {
      // Only cups there, on hooks, and room for a head.
      for (const dx of [12, 72]) picture(ctx, 'ww.. wwwd wwdd www.', CHINA, x + dx, foot - 28);
      continue;
    }
    for (let i = 0; i < 3; i++) picture(ctx, PLATE, CHINA, x + 8 + i * 26, foot - 22);
  }
}
function dresser(ctx: Ctx): void {
  const { x, y, w } = DRESSER;
  const wood = '#8a5648';
  slab(ctx, 'rgba(46,18,50,0.4)', x + w, y + 6, 8, FOOT - y);
  slab(ctx, wood, x - 2, y - 4, w + 4, 6);
  slab(ctx, tone(wood, 0.3), x - 4, y - 6, w + 8, 3);
  slab(ctx, wood, x, y, w, 132);
  slab(ctx, tone(wood, 0.28), x, y, 3, 132);
  slab(ctx, tone(wood, -0.4), x + w - 4, y, 4, 132);
  slab(ctx, '#4a2c38', x + 6, y + 6, w - 12, 122);
  for (const k of [0, 1]) slab(ctx, '#54343f', x + 12 + k * 36, y + 6, 22, 122);
  for (const sy of [y + 40, y + 76]) {
    slab(ctx, tone(wood, 0.2), x + 4, sy, w - 8, 3);
    slab(ctx, tone(wood, -0.4), x + 4, sy + 3, w - 8, 2);
  }
  // Below it is all drawers.
  slab(ctx, wood, x - 6, 214, w + 12, FOOT - 208);
  board(ctx, tone(wood, 0.1), x - 8, 210, w + 16, 8, 33);
  slab(ctx, tone(wood, -0.5), x - 6, 218, w + 12, 2);
  // The best service, which is for looking at.
  crockery(ctx, 3);
  for (const [dx, dy, dw, dh] of [[0, 224, 42, 16], [50, 224, 42, 16], [0, 244, 42, 30], [50, 244, 42, 30]] as const) {
    slab(ctx, tone(wood, -0.16), x + dx, dy, dw, dh);
    slab(ctx, tone(wood, 0.22), x + dx, dy + dh - 2, dw, 2);
    slab(ctx, tone(wood, -0.44), x + dx, dy, dw, 2);
    slab(ctx, '#f0c04c', x + dx + 18, dy + 6, 6, 4);
  }
  slab(ctx, tone(wood, -0.5), x - 6, FOOT + 2, w + 12, 4);
}

/** The sink she has never been seen away from. */
export const SINK = { x: 1132, y: 222 } as const;
function sink(ctx: Ctx): void {
  const { x, y } = SINK;
  slab(ctx, 'rgba(46,18,50,0.4)', x - 4, y + 14, 112, 5);
  slab(ctx, '#7a5a50', x, y + 12, 108, FOOT - y - 6);
  slab(ctx, '#3a2430', x + 4, y + 16, 104, FOOT - y - 10);
  for (let i = 0; i < 7; i++) {
    const cx = x + 4 + i * 15;
    slab(ctx, i % 2 ? '#5f7ea4' : '#d9d3d0', cx, y + 16, 15, 38);
    slab(ctx, i % 2 ? '#86a4c4' : '#f6f0e8', cx, y + 16, 4, 38);
    slab(ctx, i % 2 ? '#3f587c' : '#a49cac', cx + 11, y + 16, 4, 38);
  }
  slab(ctx, '#c9b496', x + 2, y + 14, 106, 2);
  // Stone, and worn down in the middle by three generations of one woman.
  slab(ctx, '#b9c0c0', x - 6, y, 116, 14, 2);
  slab(ctx, '#f0f3ec', x - 6, y, 116, 3, 1);
  slab(ctx, '#8794a0', x - 4, y + 12, 114, 2);
  slab(ctx, '#7f8c98', x + 10, y + 2, 70, 3);
  for (const dx of [6, 40, 84]) slab(ctx, '#98a2a6', x + dx, y + 7, 8, 2);
  // The tap, which has opinions of its own.
  picture(ctx, `
    ....rrr....
    .....P.....
    ..PPPPpp...
    .PPppppdd..
    .Pp...ppd..
    .Pp....pd..
    .dd....pd..
    .......pd..
    ......PPpd.
    ......Pppd.`, { P: '#f6f8f8', p: '#a9b2c0', d: '#64647c', r: '#d9443f' }, x + 36, y - 20);
  // Soap, a brush, and a jar for the spoons.
  slab(ctx, '#f0a0a8', x + 2, y - 5, 12, 5, 2);
  slab(ctx, '#ffd0d0', x + 3, y - 5, 8, 2);
  picture(ctx, '.w.b.s. .wwb.s. ..wbss. .GGGGG. .GggGG. .GgGGG. ..GGG..', { w: '#d9a860', b: '#8f98a4', s: '#d9e2e6', G: '#4f7f98', g: '#8fc0d0' }, x + 88, y - 14);
}

/** The range, which has not been out since the wedding, and what is beside it. */
function range(ctx: Ctx): void {
  const [ink, dark, iron, lit] = ['#1a1424', '#2f2940', '#484060', '#7d739c'];
  slab(ctx, 'rgba(46,18,50,0.4)', 1346, 96, 8, FOOT - 96);
  slab(ctx, ink, 1304, 0, 24, 170);
  slab(ctx, iron, 1306, 0, 20, 170);
  slab(ctx, lit, 1308, 0, 4, 170);
  slab(ctx, dark, 1320, 0, 6, 170);
  for (const y of [38, 112]) slab(ctx, lit, 1302, y, 28, 5);
  slab(ctx, ink, 1256, 168, 92, 14);
  slab(ctx, iron, 1258, 170, 88, 8);
  slab(ctx, lit, 1258, 170, 88, 2);
  slab(ctx, ink, 1258, 182, 88, 30);
  slab(ctx, dark, 1260, 182, 84, 28);
  slab(ctx, ink, 1250, 210, 104, 70);
  slab(ctx, iron, 1252, 212, 100, 66);
  slab(ctx, lit, 1252, 212, 100, 3);
  // Two doors, and what is behind the one that does not shut.
  slab(ctx, ink, 1258, 222, 42, 44);
  slab(ctx, dark, 1260, 224, 38, 40);
  slab(ctx, '#d9a24c', 1264, 232, 30, 4);
  slab(ctx, ink, 1306, 222, 40, 26);
  slab(ctx, '#a8341f', 1308, 224, 36, 22);
  poly(ctx, '#f28a32', 1310, 246, 1314, 232, 1320, 240, 1326, 228, 1332, 240, 1338, 232, 1342, 246);
  poly(ctx, '#ffd86a', 1318, 246, 1322, 238, 1326, 242, 1330, 236, 1336, 246);
  for (const x of [1316, 1326, 1336]) slab(ctx, ink, x, 224, 3, 22);
  slab(ctx, '#d9a24c', 1310, 254, 34, 4);
  // A kettle, and a rail with a towel on it, folded.
  picture(ctx, '....kkkk..... ...k....k.... ...kkkkkk.... ..kRRrrrrk.kk .kRRrrrrrkkrk kRRrrrrrrrrk. kRRrrrrrrrk.. kRrrrrrrrrk.. .krrrrrrrk... ..kkkkkkk....', { k: ink, r: '#b8403c', R: '#e8786a' }, 1266, 150);
  slab(ctx, '#e8e2ea', 1282, 230, 14, 26);
  slab(ctx, '#c9565c', 1282, 248, 14, 3);
  // Garlic, and the broom that is for guests who will not go.
  for (let i = 0; i < 6; i++) picture(ctx, '..g.. .wWw. wWWwd wWwwd .ddd.', { g: '#a5b06a', w: '#efe2d2', W: '#ffffff', d: '#b9a6b0' }, 1362 + (i % 2) * 8, 60 + i * 10);
  stroke(ctx, ink, 6, 1380, 150, 1376, 244);
  stroke(ctx, '#c08a5c', 2, 1380, 150, 1376, 244);
  poly(ctx, ink, 1366, 240, 1386, 240, 1392, 280, 1360, 280);
  poly(ctx, '#d9a860', 1368, 242, 1384, 242, 1389, 278, 1363, 278);
  for (const x of [1368, 1376, 1383]) slab(ctx, '#a5702c', x, 252, 2, 26);
  slab(ctx, '#c9453d', 1367, 246, 18, 4);
}

/** Can MacPuig, where it is always dinner. */
export function manor(ctx: Ctx): void {
  paper(ctx);
  // Somebody hung here, until he was found out.
  slab(ctx, '#8f6c98', 424, 116, 36, 46);
  slab(ctx, '#a887b0', 424, 116, 36, 2);
  dot(ctx, '#33293c', 441, 110);
  const [aunt, youngest, general, cousin] = KIN;
  const hung = [[aunt, 118, 58], [youngest, 184, 40], [general, 500, 44], [cousin, 606, 58]] as const;
  const at = (dx: number, dy: number, draw: () => void) => {
    ctx.save();
    ctx.translate(dx, dy);
    draw();
    ctx.restore();
  };
  at(WINDOW, 0, () => {
    tallWindow(ctx);
    curtains(ctx);
  });
  for (const [who, x, y] of hung) at(x - who.hangs[0], y - who.hangs[1], () => relation(ctx, who));
  group(ctx);
  dado(ctx);
  at(CLOCK, 56, () => clockCase(ctx, false));
  lookout(ctx);
  kitchen(ctx);
  dresser(ctx);
  sink(ctx);
  range(ctx);
  coats(ctx);
  // The floor: boards as far as the post, and stone after it.
  boards(ctx, '#7a4c4e', WIDE, FOOT, [12, 14, 18, 20, 20], 6);
  // Tiles that all run away to the same place, in two colours, and one that was put in the wrong way round.
  const [pale, dull] = ['#c4b3a8', '#7a7488'];
  within(ctx, POST + 2, FOOT, WIDE - POST, H - FOOT, () => {
    slab(ctx, pale, POST + 2, FOOT, WIDE - POST, H - FOOT);
    const across = (y: number, i: number) => 1090 + (i * 46 - 23) * (0.62 + ((y - FOOT) / (H - FOOT)) * 0.62);
    let y = FOOT;
    [10, 14, 18, 22, 24].forEach((high, r) => {
      for (let i = -6; i < 13; i++) {
        const dark = (i + r) % 2 === 0;
        const c = tone(dark !== (i === 1 && r === 3) ? dull : pale, (hash01(r * 7 + i, 79) - 0.5) * 0.14);
        poly(ctx, c, across(y, i), y, across(y, i + 1), y, across(y + high, i + 1), y + high, across(y + high, i), y + high);
        poly(ctx, tone(c, 0.2), across(y, i), y, across(y, i + 1), y, across(y, i + 1), y + 2, across(y, i), y + 2);
      }
      slab(ctx, '#5a5064', POST + 2, y + high - 1, WIDE - POST, 1);
      y += high;
    });
  });
  slab(ctx, 'rgba(30,14,44,0.4)', 0, FOOT, WIDE, 6);
  slab(ctx, '#5a3440', POST - 2, FOOT, 6, H - FOOT);
  // A carpet older than the house, with somebody's dinner in the pattern.
  const rug = '#86344e';
  poly(ctx, tone(rug, -0.5), 176, 300, 676, 300, 728, 352, 124, 352);
  poly(ctx, rug, 176, 298, 676, 298, 726, 348, 126, 348);
  poly(ctx, '#c08a4c', 182, 301, 670, 301, 712, 343, 140, 343);
  poly(ctx, '#4c2c58', 185, 303, 667, 303, 706, 341, 146, 341);
  poly(ctx, rug, 194, 307, 658, 307, 690, 336, 162, 336);
  for (let i = 0; i < 7; i++) {
    const x = 196 + i * 70;
    poly(ctx, '#c08a4c', x, 321, x + 12, 314, x + 24, 321, x + 12, 328);
    poly(ctx, '#4c2c58', x + 5, 321, x + 12, 317, x + 19, 321, x + 12, 325);
  }
  for (let x = 130; x < 724; x += 8) slab(ctx, '#c9a884', x, 350, 4, 4);
  frontDoor(ctx);
  trapdoor(ctx);
  telescope(ctx);
  daysOut(ctx);
  at(68, 0, () => chandelier(ctx, 352));

  const edge = POST / 2;
  const family = hung.map(([k, x, top]) => [x, top, k.hangs[2], k.hangs[3]] as const);
  light(ctx, CANDLELIGHT, (x, py) => {
    let k = 1.5;
    if (py < 138) {
      for (const cx of [139, 285]) k = Math.max(k, 1.5 + 4.6 * near(1.12 - Math.hypot((x - cx) * 0.86, py - 100) / 84));
      k = Math.max(k, 1.5 + 2.8 * near(1.2 - Math.hypot((x - 210) * 0.8, py - 108) / 88));
      k = Math.max(k, 1.5 + 3.6 * near(1.1 - Math.hypot(x - 57, (py - 84) * 0.8) / 60));
      // The moon has the window seat.
      k = Math.max(k, 1.5 + 2.4 * near(1.1 - Math.hypot(x - 442, (py - 74) * 0.8) / 74));
    } else {
      k = Math.max(1.4, 1.5 + 3.4 * near(1.24 - Math.hypot((x - 210) * 0.5, (py - 168) * 1.7) / 96));
      k = Math.max(k, 1.5 + 2.2 * near(1.1 - Math.hypot((x - 57) * 0.8, (py - 146) * 1.6) / 60), 1.5 + 2.6 * near(1.1 - Math.hypot((x - 430) * 0.7, (py - 160) * 1.6) / 66));
      if (py < 158) k -= 0.9 * near(1.4 - Math.abs(x - 205) / 120) * near((160 - py) / 16);
    }
    if (x > 368 && x < 418 && py > 28 && py < 56) return 4.2;
    if (x > 341 && x < 364 && py > 56 && py < 138) k += 1;
    if (family.some(([l, t, w, h]) => x >= l / 2 && x < (l + w) / 2 && py >= t / 2 && py < (t + h) / 2)) return Math.min(4.9, k + 1.2);
    return k - corners(x, py, WIDE / 2) * 0.8;
  }, 0, edge);
  light(ctx, LAMPLIGHT, (x, py) => {
    // One lamp, over the sink, and hardly anything for the dining room.
    const cone = py < 40 ? 0 : near(1.25 - Math.abs(x - 592) / (34 + py * 0.62));
    const pool = near(1.35 - Math.hypot((x - 586) * 0.62, (py - 112) * 0.7) / 74);
    const fire = near(1.3 - Math.hypot((x - 658) * 0.8, py - 120) / 50);
    return 1.7 + Math.max(cone * 2.6, pool * 4.6, fire * 3) - corners(x, py, WIDE / 2) * 0.7;
  }, edge);
  at(WINDOW, 0, () => night(ctx));
  beachView(ctx);
  telescope(ctx);
  web(ctx, 0, 12);
  // The moon comes in as far as the trapdoor.
  for (const [a, b] of [[0, 28], [34, 62]]) poly(ctx, 'rgba(120,160,230,0.16)', 852 + a, 280, 852 + b, 280, 812 + b * 1.3, 350, 812 + a * 1.3, 350);
  // The lamp over the sink.
  slab(ctx, '#33283f', 1183, 0, 2, 60);
  poly(ctx, '#24141f', 1162, 80, 1174, 60, 1194, 60, 1206, 80);
  poly(ctx, '#5f8a78', 1165, 78, 1176, 62, 1192, 62, 1203, 78);
  poly(ctx, '#93bca4', 1165, 78, 1176, 62, 1181, 62, 1174, 78);
  slab(ctx, '#fff6cf', 1168, 78, 32, 4);
  glow(ctx, 1184, 84, 54, '255,226,150');
  // And one by the door, in case anybody is thinking of it.
  slab(ctx, '#33202c', 112, 96, 4, 14);
  picture(ctx, '.kkk. kyyyk kyYyk kyYyk kyyyk .kkk.', { k: '#33202c', y: '#f2b255', Y: '#fff6cf' }, 108, 98);
  glow(ctx, 113, 104, 40, '255,206,120');
}

/** What is nearer than he is: the backs of chairs that are always being got ready for somebody. */
export function manorNear(ctx: Ctx): void {
  for (const x of [500, 810]) {
    slab(ctx, '#1e1220', x, H - 40, 56, 40, [10, 10, 0, 0]);
    slab(ctx, '#4a2c44', x + 2, H - 40, 52, 3, [8, 8, 0, 0]);
    slab(ctx, '#5f2440', x + 8, H - 32, 40, 32, [6, 6, 0, 0]);
    slab(ctx, '#7d3450', x + 8, H - 32, 40, 3, [6, 6, 0, 0]);
    for (const [dx, dy] of [[18, 14], [36, 14], [27, 22]]) dot(ctx, '#b9812f', x + dx, H - 32 + dy);
    for (const dx of [2, 26, 50]) picture(ctx, 'gg Gg', BRASS, x + dx, H - 44);
  }
}
