/** The beach, from the wreck at one end to the hill at the other. Places are in pixels where a name does not say otherwise. */
import { hash01 } from '../engine';
import { at, oval, poly, slab, stroke, under, words, type Ctx } from './brush';
import type { Shapes } from './fog';
import { WIDTH } from './places';
import { PIXEL } from './pixels';
import { rowsOf } from './puppet';
import { accented, boardFor, signed } from './signs';
import { fill, picture, rough, streak } from './tones';

const WIDE = WIDTH.beach / PIXEL;

const box = (ctx: Ctx, c: string, x: number, y: number, w: number, h: number): void => slab(ctx, c, x * PIXEL, y * PIXEL, w * PIXEL, h * PIXEL);
const flip = (rows: readonly string[]): string[] => rows.map(r => [...r].reverse().join(''));

/** How high a line of points stands at `x`. */
const along = (pts: readonly (readonly [number, number])[]) => (x: number): number => {
  const past = pts.findIndex(p => p[0] >= x);
  const i = past < 0 ? pts.length - 1 : Math.max(1, past);
  const [[x0, y0], [x1, y1]] = [pts[i - 1], pts[i]];
  return y0 + ((y1 - y0) * Math.min(x1 - x0, Math.max(0, x - x0))) / (x1 - x0);
};

const GREY = ['#d2cbb9', '#aea798', '#8c867f', '#6b6670', '#504b5e'];
const DARK = ['#b3ada2', '#8f8a84', '#706b6e', '#565163', '#403b51'];

/** A rock with its foot at `x`: faces that look at the sun, a crooked edge down the middle, and faces that do not. */
function crag(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, c: readonly string[] = GREY): void {
  const k = (i: number, much: number) => (hash01(i, seed) - 0.5) * much;
  const peak = -0.12 + k(1, 0.4);
  const sky = along([[-1, 0.16], [-0.86, 0.56 + k(2, 0.26)], [-0.56 + k(3, 0.14), 0.82 + k(4, 0.2)], [peak - 0.12, 1], [peak + 0.16, 0.95], [0.58 + k(5, 0.14), 0.74 + k(6, 0.2)], [0.86, 0.5 + k(7, 0.24)], [1, 0.14]]);
  const edge = along([[0, peak + 0.42 + k(8, 0.2)], [0.35, peak + 0.2 + k(9, 0.16)], [0.6, peak + 0.26 + k(10, 0.16)], [1, peak]]);
  const back = along([[0, 0.8], [0.4, 0.62 + k(11, 0.2)], [0.8, 0.46]]);
  const shoulder = along([[0, -0.66 + k(12, 0.3)], [0.5, -0.5 + k(13, 0.2)], [0.85, -0.44]]);
  const crack = k(14, 0.5) - 0.2;
  fill(ctx, Math.round(x - w / 2), Math.round(y - h), w, Math.round(h), (i, j) => {
    const u = (i + 0.5 - x) / (w / 2);
    const up = (y - j - 0.5) / h;
    const top = sky(u);
    if (up > top) return null;
    const cap = up > top - 1.2 / h || up > top * 0.8 ? 0 : 1;
    let tone = u > back(up) ? 3 : u > edge(up) ? 2 + (cap ? 0 : -1) : u > shoulder(up) ? cap : cap + (up < 0.45 ? 1 : 0);
    if (w > 18 && Math.abs(u - crack - (up - 0.5) * 0.3) < 1.1 / w && up > 0.24 && up < 0.6) tone = 3;
    if (up < 1.4 / h || up < 0.1) tone += 1;
    return c[Math.min(4, tone)];
  });
}

/** Grass in a clump: dark behind, light in front, and all of it going one way. */
function clump(ctx: Ctx, x: number, y: number, n: number, tall: number, seed: number, c: readonly [string, string, string]): void {
  for (let i = 0; i < n * 2; i++) {
    const u = (i % n) / Math.max(1, n - 1) - 0.5;
    const back = i < n;
    const h = tall * (1 - Math.abs(u) * 0.9) * (0.7 + hash01(seed + i, 91) * 0.5) * (back ? 1 : 0.72);
    const foot = x + u * n * 1.5;
    const lean = u * tall * 0.7 + tall * 0.16;
    stroke(ctx, back ? c[2] : i % 3 ? c[1] : c[0], 1, foot * 2, y * 2 - 1, (foot + lean * 0.35) * 2, (y - h * 0.6) * 2, (foot + lean) * 2, (y - h) * 2);
  }
}
const GRASS = ['#b9d673', '#82b557', '#437c4a'] as const;
const MARRAM = ['#e0d68a', '#a9b063', '#6a7d49'] as const;

/* ---------------------------------------------------------------- the house */

const WALLS = { l: '#a3939f', w: '#7b6d86', m: '#625673', d: '#483f5c', r: '#6a6384', R: '#4b4463', D: '#322c46', k: '#231e33', y: '#ffd873', Y: '#fff2b8', g: '#4d6b8a', o: '#8a4536', O: '#5f2f33', G: '#5b7d4c', i: '#3d5c44', s: '#cbbcab', v: '#d9b04e' };
/** Can MacPuig from the front: two windows for eyes, brows over them, one of them open, and a door it would like you to use. */
const HOUSE = rowsOf(`
  ..................................vvv......
  ..................................v........
  ..................................R........
  .................................rD........
  .................................rRD.......
  ................................rrRD.......
  ................................rrRRD......
  ...............................rrRRDD......
  ...............................rRRRDD......
  ..............................rrRRRDDD.....
  ..............................rrRRRDDD.....
  .............................rrRRRRDDDD....
  .............................rrRRRRDDDD....
  ............................rrRRRRRDDDDD...
  ...........................rrrRRRRRDDDDDD..
  ............................kkkkkkkkkkkk...
  .............rr.............lwwwwwwmmddd...
  ............rrRD............lwwkkkwmmddd...
  ...........rrrRDD...........lwwkgkwmmddd...
  ...........rrRRDD...........lwwkgkwmmddd...
  ..........rrrRRRDD..........lwwkkkwmmddd...
  ..lwd....rrrRRRRDDD....lwd..lwwwwwwmmdd....
  ..lwd...rrrRRRRRRDDD...lwd..lwwsssmmmdd....
  ..lwd..rrrRRRRRRRDDDD..lwd..lwwwwwwmmdd....
  ..lwdrrrrRRRRRRRRRDDDDrrrrRRRDDwwwwmmdd....
  ...rrrrrRRRRRRRRRRRDDDrrrRRRRRDDDwwmmdd....
  ..kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkwmmdd....
  ....lkkkwwwwwwwwwwwkkkmmmmmmmmdddkwmmdd....
  ....lwkkkkwwwwwwwkkkkmmmmmmmmmdddwwmmdd....
  ....wkyykkkkwwwkkkkggkmmmkkkkmdddwwmmdd....
  ....wkyykkYkwwwkkkgggkmmmkggkmdddwwmmdd....
  ....wkykkkYkwwwkkggggkmmmkggkmdddwkkkdd....
  ....wkykkkYkwwwkkggvgkmmmkkkkmdddwkgkdd....
  ....wkkkkkkkwwwkkkkkkkmmmssssmdddwkgkdd....
  ..iiwsssssssmwwsssssssmmmmmmmmdddwkkkdd....
  .iGGlwwwwwwwwwwwwwwmmmmmmmmmmmdddwwmmdd....
  iGGGiwwwwwwkkkkkkwwmmmmmmmmmmmdddwwmmddi...
  GGiGGiwwwwkkOOOOkkwmmkkkkmmmmmdddwwmmdii...
  iGGiGGwwwwkoOkkoOkwmmkggkmmmmmdddwwmmdGi...
  .iGGiwwwwwkoOkkoOkwmmkggkmmmmmdddwwmmdGii..
  ..iGiGwwwwkoOOOoOkwmmkkkkmmmmmdddwwmmdiGi..
  .iGGGiiwwwkoOvOoOkwmmssssmmmmmdddwwmmddii..
  iGiGGiwwwwkoOOOoOkwmmmmmmmmmmmdddwwmmddi...
  dddddddddsssssssssssddddddddddddddddddddd..`);

/** It from across the island, where it is a shape and a light. */
const HOUSE_FAR = rowsOf(`
  .................v...
  .................D...
  ................rRD..
  ................rRD..
  ...............rrRDD.
  ......r........rrRDD.
  .....rRD.......kkkkk.
  .....rRD...l...lwmdd.
  ....rrRDD..w...lwmdd.
  ...rrRRRDD.w...lkkdd.
  ..rrRRRRRDDrRRDwwmd..
  .rrRRRRRRRDrRRRDwmd..
  .kkkkkkkkkkkkkkkwmd..
  ..lwwwwwwmmmmmddwmd..
  ..wkykwkkmmkkmddwmd..
  ..wkykwkkmmkkmddwmd..
  .ilwwwwwwmmmmmddwmdi.
  iGiwwoOwmmmkkmddwmdG.
  .GiwwoOwmmmmmmddwmdi.`);

const TREE = rowsOf(`
  k...k.....k..
  .k..k..k.k...
  .kk.k.kk.k..k
  ..kk.kk.k..k.
  k..kkkkkk.k..
  .kk..kkkkk...
  ...kkkkk.....
  .....kkk.....
  .....kkd.....
  .....kkd.....
  .....kkd.....
  ....kkkd.....
  ....kkkdk....`);

/** Can MacPuig, crooked on its hill, looking down at whoever is looking up, from wherever on the island they do it. */
export function manor(ctx: Ctx, x: number, y: number, far = false): void {
  if (far) return picture(ctx, HOUSE_FAR, WALLS, x - 24, y - HOUSE_FAR.length * 2);
  picture(ctx, TREE, WALLS, x - 80, y - TREE.length * 2 + 2);
  const [px, py] = [Math.round(x / 2), Math.round(y / 2)];
  // Railings, which lean on one another.
  for (let i = 0; i < 14; i++) box(ctx, '#2c2640', px - 36 + i * 3, py - 4 - (i % 4 === 1 ? 1 : 0), 1, 5);
  box(ctx, '#2c2640', px - 37, py - 3, 42, 1);
  picture(ctx, HOUSE, WALLS, x - 42, y - HOUSE.length * 2 + 2);
}

/* ----------------------------------------------------------- the lighthouse */

const LAMP = rowsOf(`
  ........k........
  .......kkk.......
  .....KKkkkkk.....
  ...KKKkkkkkkkk...
  ....yYYyKyyok....
  ....yYYyKyyok....
  ....yYyyKyyok....
  ....yYyyKyook....
  ....yyyyKyook....
  .KKKKkkkkkkkkkkk.
  .K..k..k..k..k.k.
  ...KKkkkkkkkkkk..`);

export function lighthouse(ctx: Ctx, x: number, y: number, size: number): void {
  const [px, py] = [Math.round(x / 2), Math.round(y / 2)];
  const tall = Math.round(37 * size);
  crag(ctx, px - 11, py + 4, 20, 9, 4, DARK);
  crag(ctx, px + 8, py + 4, 30, 7, 8, DARK);
  crag(ctx, px - 2, py + 5, 34, 6, 12, DARK);
  // A round tower: five tones from the lit side to the one that has never been warm.
  const tones = { w: ['#fffaec', '#f3ead9', '#d9ccc6', '#b3a3b0', '#8d7f98'], r: ['#ec7458', '#d44e42', '#b83b3f', '#8e2f42', '#6b2a43'] };
  fill(ctx, px - 7, py - tall, 15, tall + 1, (i, j) => {
    const up = (py - j) / tall;
    const half = 5.4 - up * 1.9;
    const u = (i + 0.5 - px - 0.5) / half;
    if (Math.abs(u) > 1) return null;
    const band = Math.floor(up * 5 + u * u * 0.12);
    const t = u < -0.72 ? 1 : u < -0.2 ? 0 : u < 0.2 ? 1 : u < 0.62 ? 2 : u < 0.86 ? 3 : 4;
    return tones[band % 2 ? 'w' : 'r'][Math.min(4, t + (up > 0.94 ? 1 : 0))];
  });
  picture(ctx, LAMP, { k: '#2c3440', K: '#62707a', y: '#ffe08a', Y: '#fffbdc', o: '#e8a94e' }, (px - 8) * 2, (py - tall - LAMP.length + 1) * 2);
  box(ctx, '#4a3a4a', px - 1, py - Math.round(tall * 0.54), 2, 3);
  box(ctx, '#8fb4c4', px - 1, py - Math.round(tall * 0.54), 1, 2);
  box(ctx, '#4a3a4a', px - 1, py - 5, 3, 6);
  box(ctx, '#7a5a48', px - 1, py - 5, 1, 6);
  // The keeper's house, and the keeper's washing.
  picture(ctx, rowsOf(`
    .......ks....
    .rrrrrrkDD...
    rrrrRRRRRDD..
    RRRRRRRRDDDD.
    .wwwwwwwmmd..
    .wkgwwoowmd..
    .wkgwwoowmd..
    .wwwwwoowmd..
    .sssssssss...`), { r: '#c77a5a', R: '#9a5548', D: '#6b3b45', w: '#fbf2df', m: '#d3c6c0', d: '#a596a6', k: '#4a4458', g: '#7fa3b0', o: '#5f7f8f', s: '#7b7580' }, (px + 7) * 2, (py - 7) * 2);
  box(ctx, '#5a4a4a', px + 23, py - 5, 1, 6);
  stroke(ctx, '#d8d2c6', 1, (px + 18) * 2, (py - 4) * 2, (px + 23) * 2, (py - 4) * 2);
  box(ctx, '#e8604f', px + 19, py - 3, 1, 3);
  box(ctx, '#fffaec', px + 21, py - 3, 2, 2);
}

/* ------------------------------------------------------------- the headland */

const HEAD_TOP = along([[0, 56], [17, 52], [39, 60], [59, 73], [85, 86], [106, 95], [125, 113]]);
const CLIFF_TOP = along([[0, 130], [16, 116], [22, 104], [31, 89], [50, 86], [69, 91], [88, 95], [106, 100], [125, 113]]);

function headland(ctx: Ctx): void {
  const green = ['#c0d878', '#9cc566', '#76ab58', '#558f50', '#3f774d', '#31604b'];
  const stone = ['#dcd2ba', '#b9ad9c', '#958b88', '#756c79', '#575165'];
  fill(ctx, 0, 50, 126, 66, (x, y) => {
    const top = HEAD_TOP(x) + rough(x, 6, 3) * 1.6;
    if (y < top) return null;
    const cliff = CLIFF_TOP(x) + rough(x, 5, 9) * 3;
    if (y >= cliff) return y < cliff + 1.4 ? '#4b6a45' : stone[3];
    const down = y - top;
    const fold = rough(x + down * 0.8, 21, 13) * 9;
    const k = down + streak(x, y, 17, 9) * 1.1;
    return green[k < 1.2 ? 0 : k < 5 + fold * 0.4 ? 1 : k < 13 + fold ? 2 : k < 25 + fold ? 3 : 4];
  });
  // The cliff, slab before slab, the tallest behind.
  for (const [x, w, h, up, i] of [[38, 26, 22, 0, 1], [58, 24, 21, 0, 2], [77, 24, 17, 0, 3], [95, 22, 13, 0, 4], [111, 18, 7, 0, 5], [26, 18, 14, 0, 6], [48, 20, 12, 0, 7], [67, 22, 10, 0, 8], [86, 18, 8, 0, 9], [102, 16, 5, 0, 10]]) crag(ctx, x, 113 - up, w, h, 200 + i, stone);
  for (let i = 0; i < 13; i++) {
    const x = 5 + i * 8.6 + hash01(i, 5) * 4;
    const y = HEAD_TOP(x) + 7 + hash01(i, 6) * 13;
    if (y < CLIFF_TOP(x) - 2) clump(ctx, x, y, 4, 4, i, GRASS);
  }
  // Somebody who comes up here to think.
  picture(ctx, SHEEP[2], FLEECE, 27 * 2, 54 * 2);
}

/* ------------------------------------------------------------------ the hill */

const FLEECE = { W: '#fffdf2', w: '#e6e2e0', s: '#b3abc0', k: '#2f2b3a', K: '#575166' };
const SHEEP = [
  rowsOf(`
    ..WWWWw...
    .WWWwWwkk.
    WWwWWwwkKk
    wWWwwwskk.
    .swwsss...
    ..k..k....
    ..k..k....`),
  rowsOf(`
    ..WWWWw..
    .WWwWWww.
    WWWWwwwsk
    wwWwwsskk
    .wwsss.kk
    ..k..k.k.
    ..k..k...`),
  rowsOf(`
    ..WWWw..
    .WWWWkkw
    WWwWkKkk
    wwwWwkkw
    .ssssss.`)
];

/** Fields, one lying over the edge of another. Each is a line of ground, and what is above the next line is its hollow. */
const FIELDS = [
  along([[410, 134], [440, 115], [474, 102], [505, 88], [540, 79], [575, 66], [609, 57], [650, 53], [700, 48]]),
  along([[410, 134], [470, 112], [505, 99], [530, 95], [560, 97], [590, 104], [625, 97], [660, 86], [700, 80]]),
  along([[410, 136], [462, 126], [500, 117], [540, 114], [575, 119], [612, 124], [650, 112], [700, 104]]),
  along([[410, 140], [470, 135], [520, 131], [570, 136], [620, 140], [660, 131], [700, 126]])
];

function hill(ctx: Ctx): void {
  const green = ['#cbdf7c', '#a5cb69', '#7eb45a', '#5b9a50', '#42804c', '#336949', '#2a5547'];
  fill(ctx, 412, 46, WIDE - 412, 112, (x, y) => {
    let which = -1;
    for (let i = 0; i < FIELDS.length; i++) if (y >= FIELDS[i](x) + rough(x, 7, 40 + i) * 1.4) which = i;
    if (which < 0) return null;
    const down = y - FIELDS[which](x);
    const next = which < FIELDS.length - 1 ? FIELDS[which + 1](x) - y : 40;
    // Ground that falls away to the left looks at the sun.
    const slope = FIELDS[which](x + 6) - FIELDS[which](x - 6);
    let k = 1.6 + down * 0.13 + slope * 0.15 + (rough(x + down * 1.4, 26, 50 + which) - 0.5) * 2 + streak(x, y, 55, 10) * 0.22;
    if (down < 1.6) k = Math.min(k - 1.6, 1.4);
    if (next < 7) k += 1.1 - next * 0.08;
    if (which === 0 && Math.abs(x - 645) < 44 - down * 0.6) k += 1.3;
    return green[Math.min(6, Math.max(0, Math.round(k)))];
  });
  // Grass in rows along the edges of the fields, where it is worth drawing, and gorse.
  for (let f = 0; f < FIELDS.length; f++) {
    for (let i = 0; i < 26; i++) {
      const x = 436 + i * 10.4 + hash01(i + f * 40, 11) * 7;
      const y = FIELDS[f](x) + 3 + hash01(i + f * 40, 13) * (f ? 11 : 8);
      if (hash01(i + f * 40, 15) < 0.42 || onPath(x, y) || Math.abs(x - 645) + (y - 56) * 2 < 40) continue;
      clump(ctx, x, y, 3 + (i % 3), 2.6 + f * 0.5, i * 3 + f, ['#c3da78', '#8dbf5e', '#3f7a4b']);
    }
  }
  for (const [x, y, s] of [[534, 91, 0], [668, 79, 1], [678, 83, 0], [596, 118, 1], [490, 115, 0], [688, 119, 1]]) gorse(ctx, x, y, s);
  for (const wall of [[[530, 82], [525, 98], [510, 111]], [[653, 56], [668, 75], [700, 85]], [[636, 103], [665, 107], [700, 103]]] as const) dyke(ctx, wall);
  for (const [x, y, s] of [[502, 95, 0], [513, 91, 1], [494, 104, 1], [676, 63, 0], [688, 69, 1], [666, 91, 2]] as const) picture(ctx, s === 1 ? flip(SHEEP[s]) : SHEEP[s], FLEECE, x * 2, y * 2);
}

function gorse(ctx: Ctx, x: number, y: number, seed: number): void {
  const paint = { d: '#2b5545', m: '#3f7549', l: '#6a9a4e', y: '#f6d24a', Y: '#fff0a0' };
  picture(ctx, seed ? rowsOf(`
    ...Yy.....
    .Yylmy.Y..
    lymlmmlyy.
    mlymmdmmyd
    dmmddmmddd
    .ddddddd..`) : rowsOf(`
    ..yY...
    .lyml..
    ymmlyd.
    mmdmmdd
    .ddddd.`), paint, x * 2, y * 2);
}

/** A wall with nothing in it but stones and patience. */
function dyke(ctx: Ctx, pts: readonly (readonly [number, number])[]): void {
  for (let s = 1; s < pts.length; s++) {
    const [[x0, y0], [x1, y1]] = [pts[s - 1], pts[s]];
    const n = Math.round(Math.max(Math.abs(x1 - x0) / 3, Math.abs(y1 - y0) / 2));
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const [x, y] = [Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k)];
      const c = ['#a29a94', '#8b8488', '#b5ac9e'][Math.floor(hash01(i + s * 30, x0) * 3)];
      box(ctx, '#33594a', x, y + 2, 4, 1);
      box(ctx, '#6a6472', x, y, 3, 2);
      box(ctx, c, x, y, 2, 2);
      box(ctx, i % 3 ? '#cdc4b0' : '#e4dcc6', x, y - 1, 3, 1);
    }
  }
}

/** The path, as the two sides of it. */
const LEFT = [[546, 151], [560, 131], [579, 122], [606, 113], [616, 104], [603, 96], [588, 88], [595, 79], [613, 71], [631, 64], [636, 57]] as const;
const RIGHT = [[575, 151], [580, 138], [593, 130], [623, 118], [631, 104], [613, 94], [599, 87], [603, 81], [621, 73], [636, 65], [643, 57]] as const;
const onPath = (x: number, y: number): boolean => LEFT.some(([lx, ly], i) => x > lx - 7 && x < RIGHT[i][0] + 7 && Math.abs(y - (ly + RIGHT[i][1]) / 2) < 8);

function path(ctx: Ctx): void {
  const side = (k: number, dx = 0, dy = 0) => LEFT.flatMap(([x, y], i) => [(x + (RIGHT[i][0] - x) * k + dx) * 2, (y + (RIGHT[i][1] - y) * k + dy) * 2]);
  const back = (pts: number[]) => pts.flatMap((_, i) => (i % 2 ? [] : [pts[pts.length - 2 - i], pts[pts.length - 1 - i]]));
  const strip = (color: string, from: number, to: number, dy = 0) => poly(ctx, color, ...side(from, 0, dy), ...back(side(to, 0, dy)));
  strip('#2f5f48', -0.05, 1.08, 1);
  strip('#a07c48', 0, 1);
  strip('#cfab6c', 0.03, 0.84);
  strip('#e8cd90', 0.12, 0.6);
  strip('#d9b97a', 0.3, 0.42);
  // Steps where it is steep, each with a lit edge and a shadow under it.
  for (let i = 0; i < 6; i++) {
    const [x, y] = [566 + i * 9.2, 136 - i * 3.6];
    box(ctx, '#f6e3ac', Math.round(x - 2), Math.round(y), 9, 1);
    box(ctx, '#8f6c44', Math.round(x - 1), Math.round(y) + 1, 9, 1);
  }
  for (const [x, y] of [[560, 140], [585, 124], [612, 110], [610, 98], [594, 86], [608, 76], [571, 146]]) {
    box(ctx, '#7f6a5e', x, y, 3, 2);
    box(ctx, '#d8cbb0', x, y, 2, 1);
  }
  // Grass that has begun to take it back.
  for (const [x, y] of [[555, 138], [570, 126], [592, 118], [607, 100], [586, 87], [601, 76], [585, 137], [600, 128], [628, 112], [616, 91], [612, 79]]) clump(ctx, x, y + 1, 4, 3.4, x, ['#c3da78', '#7eb45a', '#336949']);
  // A fence that gave up half way.
  for (let i = 0; i < 9; i++) {
    const x = 587 + i * 6;
    const y = 134 - Math.round(i * 2.7);
    const drunk = i % 4 === 2 ? 1 : 0;
    box(ctx, '#5b4640', x + 1, y - 6, 1, 7);
    box(ctx, '#a98c68', x, y - 6 + drunk, 1, 7 - drunk);
    if (drunk) box(ctx, '#a98c68', x + 1, y - 7, 1, 2);
    if (i && i !== 6) {
      stroke(ctx, '#8a6f56', 1, (x - 5) * 2, (y - 1) * 2, x * 2, (y - 4) * 2);
      if (i !== 5) stroke(ctx, '#6b5349', 1, (x - 5) * 2, (y + 1) * 2, x * 2, (y - 2) * 2);
    }
  }
}

/* ------------------------------------------------------------------ the sand */

const WET = along([[0, 110], [120, 111], [210, 110], [310, 113], [415, 118], [432, 120], [441, 126], [560, 137], [700, 145]]);
/** Low dunes, by their middle, their foot, how far they go and how high. */
const DUNES = [[166, 141, 46, 6], [322, 138, 44, 5], [441, 144, 34, 7], [504, 150, 44, 7], [690, 160, 60, 9], [20, 172, 80, 7], [395, 174, 90, 6]] as const;

function sand(ctx: Ctx): void {
  const c = ['#fdf0c4', '#f6e1ab', '#ebce93', '#dcb87d', '#c79f69', '#ad8861', '#93745f', '#7d6562'];
  fill(ctx, 0, 109, WIDE, 71, (x, y) => {
    const top = WET(x);
    if (y < top) return null;
    const wave = Math.sin(x * 0.045) * 1.6 + Math.sin(x * 0.017 + 2) * 2.2;
    const s = streak(x, y, 61, 17);
    const down = y - top + Math.max(0, (104 - x) / 4);
    let k = down < 3 + s ? 5.6 : down < 7 + wave * 0.6 + s ? 4.6 : down < 12 + wave + s * 1.2 ? 3.4 : down < 24 + wave * 1.6 + s * 1.6 ? 2 : down < 52 + s * 2 + wave ? 1 : 2;
    for (const [dx, dy, w, h] of DUNES) {
      const u = (x - dx) / w;
      if (Math.abs(u) >= 1) continue;
      const crest = dy - h * (1 - u * u) * (0.85 + rough(x, 13, dx) * 0.3);
      if (y >= crest && y < dy + 3 * (1 - u * u)) k = y < crest + 1.2 ? 0 : y < dy - h * 0.35 + u * h * 0.9 - 1 ? 1 : u > -0.2 + ((y - dy) / h) * 0.6 + s * 0.06 || y > dy - 1 ? 3 : 2;
    }
    return c[Math.round(Math.min(7, k))];
  });
  // The sky, lying in the wettest of it.
  for (let i = 0; i < 26; i++) {
    const x = Math.round(128 + i * 11.4 + hash01(i, 63) * 7);
    box(ctx, i % 3 ? '#b7b7a4' : '#d3d3bd', x, Math.round(WET(x) + 4 + hash01(i, 65) * 4), 3 + Math.round(hash01(i, 67) * 7), 1);
  }
  // Ripples, a few together, as the wind left them.
  for (const [x, y, n] of [[134, 150, 3], [212, 168, 3], [338, 168, 3], [478, 166, 4], [612, 168, 3], [58, 158, 3], [30, 163, 2]]) {
    for (let i = 0; i < n; i++) {
      // Each bends in the middle, and the next one follows it.
      const from = x + Math.round(Math.sin(i * 1.7 + x) * 3);
      for (const [dx, dy, w] of [[0, 1, 4], [4, 0, 7], [11, 1, 5 - (i % 3)]]) {
        box(ctx, '#e0c088', from + dx, y + i * 3 + dy, w, 1);
        box(ctx, '#fdf0c4', from + dx, y + i * 3 + dy - 1, w - 1, 1);
      }
    }
  }
}

/** What the tide brought and thought better of. */
function litter(ctx: Ctx): void {
  const weed = { g: '#7f9150', d: '#4c5c40', o: '#a5803f', O: '#6f5034' };
  const bits = [rowsOf(`
    ..g..d...g
    gd.gdgddg.
    .ddd.d..d.`), rowsOf(`
    .o...oO.
    oOooOO.o
    ..O.O...`), rowsOf(`
    .g.dg.
    gdgd.d`)];
  for (const [x, i, dy] of [[118, 0, 12], [129, 2, 13], [184, 1, 14], [193, 2, 13], [240, 0, 12], [251, 1, 14], [262, 2, 12], [329, 1, 13], [340, 0, 12], [420, 2, 13], [532, 0, 12], [544, 1, 11]]) picture(ctx, bits[i], weed, x * 2, (WET(x) + dy) * 2);
  const shell = { p: '#f3c6b4', P: '#fdece0', d: '#b98577', w: '#fffaf0', s: '#b9a48e', g: '#8d8790', G: '#c4bcb4' };
  const shells = [rowsOf(`
    .PPp.
    PpPpd
    pdpdd
    ..d..`), rowsOf(`
    .Gg
    Ggg`), rowsOf(`
    .ww..
    wsww.
    wwsws
    .ss..`), rowsOf(`
    GGg.
    Gggg`), rowsOf(`
    P.
    pd`)];
  for (let i = 0; i < 24; i++) picture(ctx, shells[Math.floor(hash01(i, 33) * 5)], shell, Math.round(8 + i * 28 + hash01(i, 35) * 20) * 2, Math.round(151 + hash01(i, 37) * 26) * 2);
  // A starfish, flat out.
  picture(ctx, rowsOf(`
    ...o...
    ..yoO..
    oyyooOO
    .ooooO.
    .oO.OO.
    oO...OO`), { o: '#f0965a', O: '#c9603f', y: '#ffc98a' }, 372 * 2, 168 * 2);
}

/* ----------------------------------------------------------------- the wreck */

const SHEER = along([[12, 134], [30, 134], [48, 131], [66, 127], [80, 121], [94, 108]]);
const KEEL = along([[12, 146], [20, 149], [76, 149], [85, 143], [91, 130], [95, 108]]);
/** Which planks are left, counting down from the rail: the rest have been sold, or eaten. */
const GAP = along([[10, 7], [17, 6], [22, 5.6], [34, 4.4], [38, 4.6], [41, 3], [47, 2.6], [50, 0.9], [55, 0], [96, 0]]);

function wreck(ctx: Ctx): void {
  under(ctx, 106, 299, 92);
  const wood = ['#d0a570', '#a67b51', '#805843', '#5c3e39', '#3c2830'];
  const blue = ['#86c8c8', '#4f9bab', '#357690', '#295774', '#20405b'];
  // The far side of her, ribs and all, with the day coming in.
  fill(ctx, 13, 122, 50, 26, (x, y) => {
    const top = SHEER(x) - 4;
    if (y < top + (x < 40 ? 4 + ((x * 7) % 5) : 0) || y > KEEL(x) - 1 || x < 14 + (146 - y) * 0.7) return null;
    return (y - Math.floor(SHEER(x))) % 4 === 0 ? '#2b1d27' : '#46313a';
  });
  // Ribs, standing about with nothing to hold, like what is left of a fish.
  for (let i = 0; i < 6; i++) {
    const foot = 17 + i * 7;
    const tall = [15, 24, 29, 21, 30, 24][i];
    for (let up = 0; up < tall; up++) {
      const bow = Math.round(Math.sin(Math.min(1, up / 30) * 2.4) * 4 - (up / 30) ** 2 * 7);
      const x = foot + bow;
      box(ctx, up === tall - 1 ? wood[0] : wood[1], x, 148 - up, 1, 1);
      box(ctx, up === tall - 1 ? wood[1] : wood[2], x + 1, 148 - up, 1, 1);
      if (up < tall - 1) box(ctx, wood[4], x + 2, 148 - up, 1, 1);
    }
  }
  fill(ctx, 12, 106, 85, 44, (x, y) => {
    const [top, foot] = [SHEER(x), KEEL(x)];
    if (y < top || y >= foot) return null;
    const deep = Math.max(4, foot - top);
    const plank = ((y - top) / deep) * 7;
    if (plank < GAP(x) + (hash01(Math.floor(x / 2) + Math.floor(plank) * 9, 71) - 0.5) * 0.7) return null;
    const n = Math.floor(plank);
    // Up at the stem the planks run away from him, and are only bands.
    if (x > 83) return n < 2 ? blue[x > 89 ? 3 : 2] : wood[(n >> 1) % 2 ? 3 : 2];
    const seam = Math.floor(((y - 1 - top) / deep) * 7) !== n;
    const next = Math.floor(((y + 1 - top) / deep) * 7) !== n;
    const c = n < 2 && hash01(Math.floor((x + n * 5) / 6) + n * 31, 73) > 0.22 ? blue : wood;
    // She turns away from the light towards the bow, and towards the ground.
    const turn = (x > 78 ? 1 : 0) + (x > 87 ? 1 : 0) + (n > 4 ? 1 : 0);
    if ((x + n * 17) % 31 === 0) return c[4];
    if (((x + n * 17) % 31 === 2 || (x + n * 17) % 31 === 29) && !seam && !next) return wood[4];
    return c[Math.min(4, (seam ? 0 : next ? 2 : 1) + turn)];
  });
  // The rail that is left, the stem, and the hole nobody will talk about.
  for (let x = 54; x < 96; x++) {
    box(ctx, x < 84 ? '#f0dcae' : wood[0], x, Math.floor(SHEER(x)) - 2, 1, 1);
    box(ctx, wood[2], x, Math.floor(SHEER(x)) - 1, 1, 1);
  }
  stroke(ctx, wood[3], 3, 191, 212, 185, 258, 174, 288);
  stroke(ctx, wood[1], 1, 189, 212, 183, 258, 172, 286);
  const torn = rowsOf(`
    ...kk.k....
    .kkkkkkkk..
    kkkrkkkrkkk
    .kkrkkkrkkk
    kkkkkkkkkk.
    ..kkk.kk...`);
  picture(ctx, torn, { k: '#21151f', r: '#5c3e39' }, 122, 278);
  // Mast, yard, and what the wind has left of the sail.
  stroke(ctx, wood[3], 4, 100, 270, 92, 190);
  stroke(ctx, wood[1], 2, 98, 270, 90, 190);
  stroke(ctx, wood[3], 3, 60, 210, 126, 200);
  stroke(ctx, wood[0], 1, 60, 208, 126, 198);
  picture(ctx, rowsOf(`
    ...............wmmd
    .........wwwmwwwmdd
    wwmwwwmwwwwmwwwmmd.
    wwmwwwwmwwwmwwwmmd.
    wwwmwwwmwrrrrwwmdd.
    .wwmwwwmwrRRrwmmdD.
    .wwmwwwwmrrRrwmmdD.
    .wwwmwwwmrrrrwmdd..
    ..wwmww.wmwwwwmdD..
    ..wwm.w.wmwwwmmd...
    ...wm...wwmw.mdD...
    ...w....wwm..md....
    .........wm...D....
    .........w.........`), { w: '#fff6df', m: '#e4d4bd', d: '#bda9a4', D: '#917f8d', r: '#dc6f5b', R: '#a5474e' }, 88, 200);
  stroke(ctx, '#d9c08a', 1, 90, 192, 34, 250);
  stroke(ctx, '#d9c08a', 1, 92, 192, 176, 238);
  // Her name.
  const wide = boardFor(20, 2, 'wreck');
  const up = accented('wreck') ? 2 : 0;
  box(ctx, wood[4], 74 - wide / 2, 132 - up, wide + 1, 9 + up);
  box(ctx, '#f8eed6', 74 - wide / 2, 131 - up, wide, 9 + up);
  box(ctx, '#d0bfa6', 74 - wide / 2, 139, wide, 1);
  words(ctx, signed('wreck'), 148, 276, 7.5, '#6b3a2f');
  // Barnacles in company, weed, and sand up to her knees.
  const crust = { w: '#fbf5e8', g: '#bdb3b4', k: '#6d626e' };
  for (const [x, y, s] of [[45, 144, 0], [77, 143, 1], [84, 138, 1], [28, 146, 1]]) picture(ctx, s ? rowsOf(`
    .wg...
    wkgwg.
    .g.wkg`) : rowsOf(`
    .wg.....
    wkgwg.wg
    .g.wkgkg
    ....g...`), crust, x * 2, y * 2);
  for (const [x, y, n] of [[36, 142, 6], [38, 142, 4], [73, 141, 6], [75, 142, 4]]) {
    box(ctx, '#5c7a4a', x + 1, y, 1, n);
    box(ctx, '#93ad5f', x, y, 1, n - 1);
  }
  fill(ctx, 6, 142, 92, 11, (x, y) => {
    const top = 149.4 - 5 * Math.max(0, 1 - Math.abs(x - 26) / 18) - 3 * Math.max(0, 1 - Math.abs(x - 66) / 12) + rough(x, 5, 77);
    return y < top || y > 151 - Math.abs(x - 50) / 30 ? null : y < top + 1 ? '#fdf0c4' : y < top + 3 ? '#f0d59a' : '#dcb87d';
  });
}

/* ------------------------------------------------------------------ the pool */

function pool(ctx: Ctx): void {
  const water = ['#d8f3ea', '#8fd9d2', '#4fb0ba', '#2f879d', '#25627f'];
  fill(ctx, 106, 154, 52, 16, (x, y) => {
    const d = Math.hypot((x + 0.5 - 131) / 25, (y + 0.5 - 161.5) / 7.4) + (rough(x + y * 2, 6, 83) - 0.5) * 0.14;
    if (d > 1) return null;
    if (d > 0.9) return y < 160 ? '#6d5a58' : '#fdf0c4';
    if (d > 0.8) return y < 160 ? '#25627f' : '#a98a68';
    if (y > 157 && y < 160 && x > 117 && x < 137 - (y % 2) * 4) return water[0];
    return water[d > 0.66 ? 2 : d > 0.42 ? 3 : y < 161 ? 3 : 4];
  });
  box(ctx, water[1], 138, 163, 7, 1);
  box(ctx, water[1], 121, 165, 5, 1);
  crag(ctx, 111, 154, 17, 12, 21);
  crag(ctx, 122, 152, 12, 6, 23, DARK);
  crag(ctx, 150, 153, 15, 10, 25);
  crag(ctx, 109, 169, 13, 7, 27);
  crag(ctx, 154, 169, 14, 6, 31, DARK);
  crag(ctx, 142, 170, 7, 3, 33);
  picture(ctx, rowsOf(`
    p.p.p
    rprpr
    .rRR.`), { r: '#e8705a', R: '#a83e50', p: '#ffb59a' }, 143 * 2, 161 * 2);
  // It was somebody's. It is the crab's now.
  picture(ctx, rowsOf(`
    .Yy...
    okyy..
    .yyd.y
    YYyydd
    yyyyd.`), { y: '#ffd94f', Y: '#fff3a8', d: '#d99a35', o: '#f0803c', k: '#3a2c30' }, 119 * 2, 155 * 2);
}

/* ------------------------------------------------------------ the sandcastle */

export const SAND = ['#fbe3a4', '#e6bf7c', '#c69658', '#986a45', '#6b483c'];

/** A round tower of wet sand with its battlements, `x` its left side. */
function keep(ctx: Ctx, x: number, foot: number, w: number, h: number): void {
  const tone = (i: number) => (i === 0 ? 1 : i < w * 0.34 ? 0 : i < w * 0.62 ? 1 : i < w * 0.84 ? 2 : 3);
  fill(ctx, x, foot - h, w, h, (i, j) => SAND[Math.min(4, tone(i - x) + (j === foot - h + 1 || j > foot - 2 ? 1 : 0))]);
  for (let i = 0; i < w; i++) {
    box(ctx, SAND[tone(i)], x + i, foot - h - 1, 1, 1);
    if (i % 3 !== 2) box(ctx, SAND[Math.max(0, tone(i) - 1)], x + i, foot - h - 3, 1, 2);
  }
  box(ctx, SAND[3], x + w, foot - h - 1, 1, 1);
}

/** A spire let fall from a fist, drip on drip, as they are built on the other side of the family. */
function drip(ctx: Ctx, x: number, foot: number, h: number, half: number, seed: number): void {
  fill(ctx, x - half - 2, foot - h, half * 2 + 5, h, (i, j) => {
    const k = (j - foot + h) / h;
    const lump = (j + seed) % 3 === 0 ? 0 : 0.8;
    const r = Math.max(0.6, half * k ** 0.8 + lump * (k > 0.12 ? 1 : 0));
    const u = (i + 0.5 - x - 0.5 - Math.sin(j * 1.1 + seed) * 0.3) / r;
    if (Math.abs(u) > 1) return null;
    return SAND[Math.min(4, (u < -0.1 ? 0 : u < 0.45 ? 1 : 3) + ((j + seed) % 3 === 0 && k > 0.3 ? 1 : 0))];
  });
  box(ctx, '#fff7e0', x, foot - h - 1, 1, 1);
}

function castle(ctx: Ctx): void {
  // A moat with water in it, which is more than the harbour can say at low tide.
  fill(ctx, 185, 149, 55, 14, (x, y) => {
    const d = Math.hypot((x + 0.5 - 212) / 26.5, (y + 0.5 - 156) / 6.2);
    return d > 1 ? null : d > 0.92 ? (y > 156 ? '#fdf0c4' : SAND[3]) : d > 0.84 ? (y > 157 ? SAND[3] : SAND[4]) : y < 153 ? '#2f7f98' : (x + y * 3) % 17 < 5 ? '#c6eee6' : '#5cb8c0';
  });
  fill(ctx, 193, 148, 38, 10, (x, y) => (Math.hypot((x + 0.5 - 212) / 19, (y + 0.5 - 153) / 4.4) < 1 ? (y > 154 ? SAND[3] : SAND[2]) : null));
  drip(ctx, 219, 151, 17, 3, 1);
  drip(ctx, 224, 152, 21, 3, 2);
  drip(ctx, 229, 153, 14, 2.6, 0);
  drip(ctx, 214, 150, 13, 2, 2);
  // The keep, with a gable in steps.
  keep(ctx, 208, 150, 9, 13);
  keep(ctx, 196, 151, 8, 15);
  for (let i = 0; i < 3; i++) {
    box(ctx, SAND[i === 1 ? 0 : 1], 200 + i, 147 - i * 2, 12 - i * 2, 8);
    box(ctx, SAND[0], 200 + i, 147 - i * 2, 2, 1);
    box(ctx, SAND[3], 211 - i, 147 - i * 2, 1, 8);
  }
  // The wall in front, course on course.
  fill(ctx, 195, 149, 35, 8, (x, y) => (y === 149 ? ((x - 195) % 4 < 2 ? SAND[0] : null) : y === 150 ? SAND[0] : (y - 151) % 3 === 2 ? SAND[3] : (x + (y > 153 ? 4 : 0)) % 9 === 0 ? SAND[3] : SAND[x < 214 ? 1 : 2]));
  keep(ctx, 192, 158, 7, 10);
  keep(ctx, 226, 158, 7, 10);
  // A gate, its bridge, its letterbox, and shells for the look of the thing.
  picture(ctx, rowsOf(`
    ..llll..
    .lDDDDl.
    lDoOoOkl
    lDoOyOkl
    .DoOoOk.
    .DoOoOk.
    .oooooO.
    .oooooO.
    .OOOOOO.`), { D: SAND[4], k: '#4a3330', o: '#c48a4f', O: '#8f5a3c', l: SAND[0], y: '#ffe6a0' }, 208 * 2, 150 * 2);
  for (const [x, y] of [[199, 141], [211, 141], [195, 153], [229, 153]]) {
    box(ctx, '#5c4032', x, y, 2, 3);
    box(ctx, SAND[0], x, y + 3, 2, 1);
  }
  for (const [x, y, c] of [[202, 152, '#fffaf0'], [205, 152, '#f3b8a4'], [219, 152, '#fffaf0'], [222, 152, '#f3b8a4'], [205, 143, '#fffaf0']] as const) box(ctx, c, x, y, 1, 1);
  // Planning permission.
  box(ctx, '#7a5a48', 236, 150, 1, 9);
  box(ctx, '#fdf6e0', 233, 147, 7, 7);
  box(ctx, '#c9b9a0', 233, 153, 7, 1);
  box(ctx, '#8a7a86', 234, 148, 4, 1);
  box(ctx, '#8a7a86', 234, 150, 3, 1);
  box(ctx, '#d9443f', 237, 151, 2, 2);
}

/* ------------------------------------------------------------- the morning after */

const PAPER = ['#e0524a', '#f0c04c', '#4f9a7a', '#e88a5a', '#7a8ac8'];

/** A deck chair that saw it all, by its feet. It is painted live, since there is a wind that it goes off with. */
export function deckchair(ctx: Ctx, stands = true): void {
  if (stands) under(ctx, 520, 299, 25);
  const wood = ['#d9a870', '#9a6a48', '#694538'];
  stroke(ctx, wood[2], 3, 512, 298, 545, 264);
  stroke(ctx, wood[2], 3, 542, 298, 518, 270);
  // The cloth hangs in two broad stripes and a narrow one, and sags where people have been.
  fill(ctx, 250, 129, 25, 18, (x, y) => {
    const down = y - 130;
    if (down < 0) return null;
    const from = down < 12 ? 268 - down * 1.25 + Math.sin((down / 12) * Math.PI) * 1.6 : 251 + (14 - down) * 0.6;
    const wide = down < 11 ? 6 : 18 - (down - 11) * 2;
    if (x < from || x >= from + wide || down > 13) return null;
    const i = down < 11 ? Math.floor(((x - from) / wide) * 3) : 2 - Math.min(2, Math.max(0, down - 11));
    return i === 0 ? '#5fb0c6' : i === 1 ? '#fff6e2' : '#2f6a8c';
  });
  stroke(ctx, wood[1], 3, 504, 298, 539, 260);
  stroke(ctx, wood[0], 1, 503, 296, 537, 259);
  stroke(ctx, wood[1], 3, 534, 298, 508, 274);
  stroke(ctx, wood[0], 1, 533, 296, 508, 273);
}

function party(ctx: Ctx): void {
  // The fire, out, and swearing it was never lit.
  oval(ctx, '#8b7269', 766, 307, 36, 9);
  oval(ctx, '#5a4a52', 766, 306, 26, 6);
  oval(ctx, '#7d6f74', 762, 305, 17, 3.6);
  const ring = (i: number) => {
    const a = (i / 11) * Math.PI * 2;
    crag(ctx, 383 + Math.cos(a) * 14, 154.5 + Math.sin(a) * 3.6, 6 + (i % 3), 4 + (i % 2), 60 + i, i % 2 ? GREY : DARK);
  };
  for (const i of [6, 7, 8, 9, 10]) ring(i);
  picture(ctx, rowsOf(`
    ..............ba...
    .bg.........bgK....
    ..gKK.....agKk.....
    ...gKKk.agKKk......
    ....agKKKKkk.......
    .....gKKkKEKk......
    ...agKKeKKkKKk.....
    ..gKKkk.kkeKKKkk...
    .gKkk......kkKKKkb.
    .kk............kk..`), { k: '#231a22', K: '#3f3038', g: '#6f6068', a: '#b5a9a8', e: '#ff8a3c', E: '#ffd06a', b: '#8a5f42' }, 374 * 2, 145 * 2);
  for (const i of [0, 1, 2, 3, 4, 5]) ring(i);
  // A hat nobody has claimed.
  under(ctx, 554, 302, 15);
  picture(ctx, rowsOf(`
    ....rrRR.....
    ...rrRRRD....
    ...rRRRRD....
    ...yyyyyy....
    .rrrRRRRRDDD.
    rrRRRRRDDDDDD
    ..DDDDDDDDD..`), { r: '#ec6a58', R: '#c23f45', D: '#8a2c42', y: '#ffe08a' }, 540, 288);
  // Glasses, one still arguing that it is half full.
  const glass = { g: '#e6f6f4', G: '#a9cdd0', a: '#f0b04c', A: '#c47a38', w: '#ffffff' };
  const stood = rowsOf(`
    g..G
    gaaG
    waAG
    gAAG
    .GG.`);
  const fallen = rowsOf(`
    .gggG..
    gw..Gaa
    .GGGG.A`);
  for (const [x, y] of [[299, 154], [332, 168], [402, 160]]) picture(ctx, stood, glass, x * 2, y * 2);
  for (const [x, y] of [[306, 158], [371, 161]]) picture(ctx, fallen, glass, x * 2, y * 2);
  // Confetti, where the wind swept it together.
  for (const [cx, cy, n] of [[262, 158, 9], [290, 168, 7], [318, 158, 10], [346, 172, 8], [362, 159, 9], [408, 167, 7]]) {
    for (let i = 0; i < n; i++) box(ctx, PAPER[i % 5], cx + Math.round((hash01(i + cx, 81) - 0.5) * 22), cy + Math.round((hash01(i + cx, 83) - 0.5) * 8), 1 + (i % 2), 1);
  }
}

/** A trumpet with nobody on the end of it, for as long as he leaves it there. */
export function strayTrumpet(ctx: Ctx): void {
  under(ctx, 856, 335, 20);
  picture(ctx, rowsOf(`
    .................yg
    ......y.y.y.....ygG
    ......G.G.G...yygGG
    dgyyyyyyyyyyyyyggGG
    .GGGGgGgGgGGGGGgGGG
    .....g.G.G.g....GGd
    .....GggggGG.....Gd
    ......GGGGG........`), { y: '#ffe9a0', g: '#e8b44c', G: '#b87f35', d: '#7a4f33' }, 836, 320);
}

/** Two poles and a string of lanterns between them, painted live for the sea behind them and the wind: they burn all night in weather nobody should be out in. */
export function lanterns(ctx: Ctx, swing: (i: number) => number, lit: boolean): void {
  for (const [x, y] of [[268, 144], [371, 145]]) {
    box(ctx, '#5b4438', x + 1, y - 37, 1, 37);
    box(ctx, '#a98a64', x, y - 37, 1, 37);
    box(ctx, '#d9c08a', x - 1, y - 36, 3, 2);
    box(ctx, '#c79f69', x - 3, y, 8, 1);
    box(ctx, '#fdf0c4', x - 2, y - 1, 4, 1);
  }
  const line = [538, 215, 560, 223, 599, 233, 638, 237, 677, 233, 716, 224, 744, 216];
  stroke(ctx, '#5a4650', 1, ...line);
  for (let i = 0; i < 5; i++) {
    const x = 560 + i * 39;
    const y = [223, 233, 237, 233, 224][i];
    const lean = swing(i);
    const [r, g, b] = [1, 3, 5].map(k => parseInt(PAPER[i].slice(k, k + 2), 16));
    const tone = (k: number, to: number) => `rgb(${[r, g, b].map(q => Math.round(q + (to - q) * k)).join()})`;
    if (lit) oval(ctx, `rgba(255,214,130,0.2)`, x + lean, y + 11, 17);
    picture(ctx, rowsOf(`
      ...kk...
      ..kkkk..
      .lhlmmd.
      lhhlmmdd
      dlllmddD
      lhhlmmdd
      lhllmmdd
      dllmmddD
      lhllmmdd
      .llmmdd.
      ..kkkk..
      ...k....`), { k: '#3a2c38', h: lit ? '#fff6cc' : tone(0.55, 255), l: lit ? tone(0.45, 255) : tone(0.18, 255), m: lit ? tone(0.1, 255) : PAPER[i], d: tone(0.3, 30), D: tone(0.5, 30) }, x - 8, y, row => Math.round((lean * row) / 24));
  }
}

/** A shoe, a bare foot, and beside them four hooves that keep better time. */
export function prints(ctx: Ctx): void {
  const paint = { d: '#a9804f', m: '#cba36b', l: '#fff3cc' };
  const shoe = rowsOf(`
    dd.dddd.
    dd.ddddd
    mm.mmmm.
    .l..lll.`);
  const bare = rowsOf(`
    .....d..
    dd.ddd.d
    dddddd.d
    .mm.mmd.
    ..l..ll.`);
  const hoof = rowsOf(`
    dd.dd
    dd.dd
    m...m
    .l.l.`);
  [[241, 163], [251, 166], [262, 163], [272, 166], [282, 163]].forEach(([x, y], i) => picture(ctx, i % 2 ? bare : shoe, paint, x * 2, y * 2));
  [[242, 172], [249, 174], [258, 172], [265, 174], [274, 172], [281, 174]].forEach(([x, y]) => picture(ctx, hoof, paint, x * 2, y * 2));
  // It went on, past the casks and once round the starfish, and only one of them was leading.
  [[322, 168], [345, 171], [368, 176], [391, 166], [414, 170], [437, 167], [475, 171], [496, 169], [508, 174], [528, 171]].forEach(([x, y], i) => picture(ctx, i % 2 ? bare : shoe, paint, x * 2, y * 2));
  [[312, 173], [334, 175], [356, 170], [380, 173], [402, 175], [426, 174], [485, 175], [518, 176], [540, 175]].forEach(([x, y]) => picture(ctx, hoof, paint, x * 2, y * 2));
}

/** With nobody's footprints on it, for the night before, and the tide where it was then. */
export function beach(ctx: Ctx, clean = false, tide?: (ctx: Ctx, edge: (x: number) => number) => void): void {
  headland(ctx);
  lighthouse(ctx, 290, 172, 0.95);
  hill(ctx);
  path(ctx);
  manor(ctx, 1290, 112);
  sand(ctx);
  for (const [x, y, w, h, seed] of [[668, 150, 30, 24, 11], [692, 152, 30, 31, 9], [650, 151, 26, 19, 5], [679, 153, 24, 18, 18], [637, 152, 16, 10, 14], [663, 154, 24, 11, 25], [698, 155, 18, 14, 29]]) crag(ctx, x, y, w, h, seed, seed % 2 ? GREY : DARK);
  for (let i = 0; i < 7; i++) clump(ctx, 630 + i * 11, 155 + (i % 2), 6, 7, i * 7, GRASS);
  litter(ctx);
  tide?.(ctx, WET);
  // Marram, holding the dunes down.
  for (const [x, y, n] of [[150, 138, 6], [178, 138, 7], [309, 135, 6], [337, 136, 5], [428, 141, 7], [448, 140, 6], [488, 146, 6], [520, 146, 7], [8, 148, 8], [104, 141, 5]]) clump(ctx, x, y, n, 7, x, MARRAM);
  wreck(ctx);
  pool(ctx);
  party(ctx);
  if (clean) deckchair(ctx);
  castle(ctx);
  if (!clean) prints(ctx);
  // Driftwood, in the shape of something with antlers.
  under(ctx, 372, 298, 24);
  picture(ctx, rowsOf(`
    .........l...........l.
    .........lm.........lm.
    ..........lm....l..lm..
    ..........wm....lmwm...
    ...........wm..lwwm....
    ...lllll...lwllwmm.....
    .llwwwwwllllwwwwmd.....
    lwwmwwwwwwwwwmmdd......
    lwmmmdmwwwmmmdd.lm.....
    .dddd..ddddd..mmmd.....`), { l: '#d9ccb4', w: '#b09f8c', m: '#8a7a74', d: '#5f5258' }, 350, 278);
  // What the last tide brought and nobody has claimed: a rib or two, a plank with half a name, and its weed.
  under(ctx, 1290, 308, 26);
  for (const [x, tall] of [[1272, 30], [1286, 38], [1300, 24]]) {
    poly(ctx, '#5c3e39', x, 308, x + 7, 308, x + 13, 308 - tall * 0.6, x + 12, 308 - tall, x + 7, 308 - tall, x + 6, 308 - tall * 0.6);
    poly(ctx, '#a67b51', x, 308, x + 3, 308, x + 9, 308 - tall * 0.6, x + 8, 308 - tall, x + 6, 308 - tall, x + 5, 308 - tall * 0.6);
  }
  slab(ctx, '#805843', 1262, 302, 62, 8);
  slab(ctx, '#d0a570', 1262, 302, 62, 2);
  slab(ctx, '#4f9bab', 1270, 305, 26, 3);
  slab(ctx, '#3c2830', 1318, 305, 2, 2);
  for (const [x, y] of [[576, 152], [590, 150], [604, 153], [618, 151], [634, 154], [648, 152]]) picture(ctx, ['..o...oO.', 'g.OooOO.o', '.dgO.dg..'], { o: '#a5803f', O: '#6f5034', g: '#7f9150', d: '#4c5c40' }, x * 2, y * 2);
  // The stand the thistle grows in.
  for (let i = 0; i < 6; i++) clump(ctx, 471 + i * 4.5, 149 + (i % 2), 5, 5, 40 + i, GRASS);
}

/** The same for the fog, which leaves out the sand. */
export const beachShapes: Shapes = {
  back: [
    ['far', headland],
    ['near', ctx => [party, deckchair, castle].forEach(draw => draw(ctx))]
  ],
  lost: [
    ['far', ctx => {
      lighthouse(ctx, 290, 172, 0.95);
      hill(ctx);
      // Its foot runs out into the sand, and is not cut off with a ruler.
      ctx.globalCompositeOperation = 'destination-out';
      poly(ctx, '#000000', 780, 240, 836, 256, 868, 268, 900, 272, 940, 284, 990, 288, 1040, 298, 1110, 296, 1180, 304, 1260, 298, 1330, 302, 1400, 298, 1400, 340, 780, 340);
      ctx.globalCompositeOperation = 'source-over';
      manor(ctx, 1290, 112);
    }],
    ['near', ctx => [wreck, posts].forEach(draw => draw(ctx))]
  ]
};

/** Posts for the gull, and the rules: painted live, because the sea comes up behind them. */
export function posts(ctx: Ctx): void {
  for (const [x, h] of [[429, 15], [446, 23], [462, 13]]) {
    const y = 128;
    fill(ctx, x, y - h, 4, h + 1, (i, j) => {
      const u = i - x;
      if (j === y - h && u === 3) return null;
      if (j > y - 5 && (j + u) % 4 > (j > y - 2 ? 0 : 1)) return u < 2 ? '#7f9150' : '#4c5c40';
      return j === y - h ? '#d9c8a8' : ['#b59a78', '#8f765e', '#725b52', '#4f3f44'][u];
    });
    box(ctx, '#4f3f44', x + 1, y - h + 4, 1, 4);
    box(ctx, '#fdf0c4', x - 2, y + 1, 4, 1);
    box(ctx, '#b48f64', x + 1, y + 1, 6, 1);
  }
  box(ctx, '#fffaf0', 446, 105, 2, 3);
  under(ctx, 812, 293, 30);
  for (const x of [394, 413]) {
    box(ctx, '#5a4038', x + 1, 112, 2, 34);
    box(ctx, '#a07a54', x, 112, 1, 34);
    box(ctx, '#3f2c30', x, 130, 3, 2);
    box(ctx, '#fdf0c4', x - 2, 145, 4, 1);
  }
  picture(ctx, RULES, { l: '#d2a878', w: '#a87d54', m: '#86603f', d: '#5f4238', k: '#40292c', p: '#fff8e4', q: '#ecdfc6', s: '#c4b2a4', r: '#dc4b44', t: '#6b5a62', g: '#e8c25a' }, 388 * 2, 107 * 2);
}

/** Four of them, and the last one is personal. */
const RULES = rowsOf(`
  .llllllllllllllllllllllllllllll.
  lwwwwmwwwwwwwwmmwwwwwwwwwmwwwwwd
  lmkkkkkkkkkkkkkkkkkkkkkkkkkkkkmd
  lwkppppppgppppppppppppgppppppqkd
  lwkprprppppppppppppppppppppppqkd
  lwkpprppttttptttttptttttppppqqkd
  lmkprprppppppppppppppppppppppqkd
  lwkppppppppppppppppppppppppppqkd
  lwkprprpptttptttptttttptttpppqkd
  lwkpprpppppppppppppppppppppppqkd
  lwkprprpptttttttppppppppppppqqkd
  lmkppppppppppppppppppppppppppqkd
  lwkprprpptttptttttttpppppppppqkd
  lwkpprppppppppppppppppppppppqqkd
  lwkprprppppppppppppppppppppppqkd
  lwkppppprrrrrrrpprrpppppppqqqskd
  lmkprrppppppppppppppppppppqpskkd
  lwkprrppprrrrrrrrrrrrpppppqskkmd
  lwkqqqqqqqqqqqqqqqqqqqqqqqskkkmd
  lwkkkkkkkkkkkkkkkkkkkkkkkkkkkkmd
  lmmwmmmmmmmmdmmmmmmmmmmmmdmmmmmd
  .dddddddddddddddddddddddddddddd.`);

const PLANT = { p: '#f0b4f0', P: '#cf7ae0', q: '#9a4fc0', Q: '#6b3a9a', g: '#a5cf7c', G: '#6fa85f', e: '#467f52', E: '#2f5c4a' };
const BLOOM = rowsOf(`
  .p..P..q.
  .pPpPqPq.
  ppPpPqPqQ
  .pPpPqqQ.
  ..PPPqQ..
  ..gGeEe..
  .gGgGeEE.
  .GgGeGeE.
  .gGgGeEE.
  ..GeGeE..
  ...eEe...`);
const BUD = rowsOf(`
  .pPq.
  pPPqQ
  .PPq.
  .gGe.
  gGgeE
  GgGeE
  .Gee.`);
const LEAF = rowsOf(`
  .g..........
  .gg...g.....
  ..GGg.Gg..g.
  g.gGGGGGg.Gg
  .GGGGGgGGGGe
  ...GgGGgGGee
  ..g..GGG.Gee
  .....G....ee`);

/** The thistle, a pixel of sway to every two units of `sway`, most of it at the top. */
export function thistle(ctx: Ctx, x: number, y: number, sway: number): void {
  at(ctx, x, y, 1, () => {
    const lean = (up: number) => Math.round((sway * up * up) / 1300);
    for (let up = 0; up < 20; up++) {
      box(ctx, '#7fb468', lean(up), -up - 1, 1, 1);
      box(ctx, '#3b6e4e', lean(up) + 1, -up - 1, 1, 1);
    }
    stroke(ctx, '#3b6e4e', 2, 2, -20, 10, -26, 14 + lean(22) * 2, -34);
    const dim = { g: '#7fb468', G: '#56915a', e: '#3b6e4e', E: '#2f5c4a' };
    picture(ctx, LEAF, PLANT, -24, -16);
    picture(ctx, flip(LEAF), dim, 2, -18);
    picture(ctx, LEAF.slice(1, 6).map(r => r.slice(4)), PLANT, -16 + lean(12) * 2, -30);
    picture(ctx, flip(LEAF.slice(1, 6).map(r => r.slice(5))), dim, 2 + lean(12) * 2, -26);
    picture(ctx, BUD, PLANT, 9 + lean(22) * 2, -46);
    picture(ctx, BLOOM, PLANT, -8 + lean(24) * 2, -58);
  });
}

/** Marram close to: broad blades that taper, a dark row, a middling one, and a few in the light. */
function sedge(ctx: Ctx, from: number, to: number): void {
  const c = ['#33493f', '#4f6b42', '#7f9450', '#bdbb6c'];
  const wide = to - from;
  fill(ctx, Math.floor(from) - 4, 166, Math.ceil(wide) + 8, 14, (x, y) => (y > 180 - 8 * Math.max(0, 1 - Math.abs(((x - from) / wide) * 2 - 1) ** 3) * (0.7 + rough(x, 9, 63) * 0.5) ? c[0] : null));
  for (const [row, every, tall] of [[0, 3.4, 21], [1, 4.6, 17], [2, 6.5, 13], [3, 15, 15]]) {
    for (let i = 0; i < wide / every; i++) {
      const salt = i + row * 70 + Math.round(from);
      const foot = from + (i + hash01(salt, 61)) * every;
      const u = (foot - from) / wide - 0.5;
      const h = tall * (0.62 + hash01(salt, 65) * 0.5) * (1 - Math.abs(u) ** 2 * 1.5);
      const lean = (u * 0.7 + 0.24 + (hash01(salt, 67) - 0.5) * 0.7) * h * 0.7;
      const half = row === 3 ? 0.8 : 1.3;
      poly(ctx, c[row], (foot - half) * 2, 362, (foot + lean * 0.3 - half * 0.8) * 2, (181 - h * 0.55) * 2, (foot + lean) * 2, (181 - h) * 2, (foot + lean + 0.9) * 2, (181 - h) * 2, (foot + lean * 0.3 + half) * 2, (181 - h * 0.5) * 2, (foot + half) * 2, 362);
    }
  }
}

/** Grass and a rock, nearer than he is and darker for it. */
export function beachNear(ctx: Ctx, wide: number): void {
  for (const [from, to] of [[-0.02, 0.085], [0.285, 0.335], [0.72, 0.8], [0.935, 1.01]]) sedge(ctx, (from * wide) / 2, (to * wide) / 2);
  const rock = ['#a79f97', '#7f7878', '#625c66', '#4a4456', '#383245'];
  crag(ctx, wide * 0.25, 184, 58, 15, 3, rock);
  crag(ctx, wide * 0.25 + 27, 184, 30, 9, 6, rock);
}
