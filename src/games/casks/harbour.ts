/** The harbour: a town that has slid down a hill and been stopped by a ferry. */
import { hash01 } from '../engine';
import { dot, flowers, front, lamp, leaves, masonry, oval, poly, rock, SHADE, slab, stroke, tone, tuft, under, words, type Ctx } from './brush';
import { lighthouse, manor } from './beach';
import { rgb, towards, type Paint } from './figure';
import type { Shapes } from './fog';
import { H, WIDTH } from './places';
import { picture } from './tones';

const WIDE = WIDTH.harbour;

const HAZE: Paint = [190, 214, 220];
/** A colour with some air in front of it. */
const far = (color: string, k: number): string => `#${towards(rgb(color), HAZE, k).map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

const CREST = [[0, 70], [90, 44], [220, 40], [360, 60], [520, 86], [640, 118], [760, 152], [880, 182]] as const;
function crest(x: number): number {
  const i = Math.max(1, CREST.findIndex(p => p[0] >= x));
  const [[x0, y0], [x1, y1]] = [CREST[i - 1], CREST[i]];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

/** The hill, as far as the town has left any of it. */
function hill(ctx: Ctx): void {
  const down = (d: (x: number) => number): number[] => {
    const pts: number[] = [];
    for (let x = 0; x <= 880; x += 20) pts.push(x, crest(x) + d(x));
    return pts;
  };
  poly(ctx, '#8dba68', ...down(() => 0), 890, 204, 896, 232, 0, 232);
  poly(ctx, '#b3d183', ...down(() => 0), ...down(x => 3 + Math.sin(x * 0.03) * 2).reduce<number[]>((all, v, i, a) => (i % 2 ? all : [v, a[i + 1], ...all]), []));
  poly(ctx, '#74a65c', ...down(x => 30 + Math.sin(x * 0.017) * 14), 890, 204, 896, 232, 0, 232);
  poly(ctx, '#5d9153', ...down(x => 62 + Math.sin(x * 0.021 + 2) * 9), 890, 204, 896, 232, 0, 232);
  const field = (color: string, x0: number, x1: number, d0: number, d1: number, rows: number, line: string) => {
    poly(ctx, color, x0, crest(x0) + d0, x1, crest(x1) + d0 + 3, x1 + 10, crest(x1 + 10) + d1, x0 - 12, crest(x0) + d1 + 2);
    for (let i = 1; i < rows; i++) stroke(ctx, line, 1, x0 + ((x1 - x0) * i) / rows, crest(x0 + ((x1 - x0) * i) / rows) + d0 + 3, x0 - 10 + ((x1 - x0 + 18) * i) / rows, crest(x0) + ((crest(x1) - crest(x0)) * i) / rows + d1);
    // A dry wall along the bottom, which has been there longer than the hill.
    const wall = [x0 - 14, crest(x0) + d1 + 3, x1 + 12, crest(x1 + 10) + d1 + 1];
    stroke(ctx, '#6d8a62', 1, wall[0], wall[1] + 2, wall[2], wall[3] + 2);
    stroke(ctx, '#d6d2b4', 1, ...wall);
  };
  field('#a5b862', 34, 96, 22, 46, 8, '#6f9a55');
  field('#b59ab4', 236, 318, 10, 30, 0, '');
  field('#dcc784', 330, 410, 24, 46, 9, '#c4aa6c');
  for (const [x, d] of [[246, 16], [262, 22], [284, 14], [300, 24], [312, 18]]) slab(ctx, '#cbb3c4', x, crest(x) + d, 8, 2);
  // The way up to the house, for whoever is asked.
  const way = [138, 47, 150, 56, 178, 62, 196, 70, 176, 80, 160, 90, 176, 104, 190, 120];
  stroke(ctx, '#bfb383', 3, ...way);
  stroke(ctx, '#e6dcae', 1.6, ...way);
  for (const [x, d, r] of [[8, 14, 9], [22, 18, 7], [216, 6, 8], [204, 9, 6], [426, 10, 9], [442, 15, 8], [456, 12, 7], [540, 14, 9], [556, 18, 7], [320, 50, 8], [116, 56, 8], [102, 60, 7], [672, 14, 8], [716, 12, 7]]) leaves(ctx, x, crest(x) + d, r, r * 0.8, x, '#5b8f58');
  for (const [x, d] of [[470, 30], [484, 34], [478, 24], [356, 12], [58, 8]]) {
    slab(ctx, '#f7f3e4', x, crest(x) + d, 5, 3);
    dot(ctx, '#4f4a5a', x - 1, crest(x) + d);
  }
}

/** Roof over roof up the hill, paler the farther up. */
function town(ctx: Ctx, x0: number, x1: number, base: number, rows: number, seed: number): void {
  const paint = ['#eed6a2', '#e39a86', '#a9cbd0', '#f0e8d6', '#d8b06f', '#b9cf9c', '#e8bfae', '#c3b6d6'];
  const roofs = ['#b05a44', '#9a5046', '#b8694a', '#746c80'];
  for (let r = rows - 1; r >= 0; r--) {
    const y = base - r * 19;
    const off = 0.12 + r * 0.09;
    for (let x = Math.round((x0 + hash01(seed, r) * 10 + r * 6) / 2) * 2; x < x1 - r * 5; ) {
      const i = x + r * 131 + seed;
      const w = 18 + Math.floor(hash01(i, 1) * 7) * 2;
      const h = 18 + Math.floor(hash01(i, 2) * 7) * 2;
      const top = y - h;
      const next = x + w + 1 + +(hash01(i, 8) > 0.8) * 6;
      if (top + 8 < crest(Math.min(860, x + w / 2))) {
        if (hash01(i, 9) > 0.5 && y - 12 > crest(Math.min(860, x + w / 2))) leaves(ctx, x + w / 2, y - 8, 9, 8, i, far('#5b8f58', off));
        x = next;
        continue;
      }
      const c = far(paint[Math.floor(hash01(i, 3) * paint.length)], off);
      const roof = far(roofs[Math.floor(hash01(i, 4) * roofs.length)], off * 0.9);
      const [lit, dim] = [tone(c, 0.4), tone(c, -0.2)];
      if (hash01(i, 5) > 0.55) {
        const cx = x + Math.round(w * 0.3) * 2 - 4;
        slab(ctx, far('#8d7468', off), cx, top - 12, 4, 10);
        slab(ctx, far('#bba596', off), cx, top - 12, 2, 10);
      }
      slab(ctx, c, x, top, w, h);
      slab(ctx, dim, x + w - 4, top, 4, h);
      slab(ctx, lit, x, top, 2, h);
      if (hash01(i, 10) > 0.68) {
        // A gable end.
        poly(ctx, c, x, top + 1, x + w / 2, top - 11, x + w, top + 1);
        poly(ctx, dim, x + w / 2 + 2, top + 1, x + w / 2, top - 11, x + w, top + 1);
        stroke(ctx, tone(roof, 0.16), 2.4, x - 2, top + 1, x + w / 2, top - 11);
        stroke(ctx, tone(roof, -0.2), 2.4, x + w / 2, top - 11, x + w + 1, top + 1);
        dot(ctx, far('#4f6672', off), x + w / 2 - 1, top - 4, 1, 2);
      } else {
        poly(ctx, roof, x - 2, top + 1, x + w * 0.24, top - 9, x + w * 0.78, top - 9, x + w + 2, top + 1);
        poly(ctx, tone(roof, 0.2), x - 2, top + 1, x + w * 0.24, top - 9, x + w * 0.4, top - 9, x + w * 0.2, top + 1);
        slab(ctx, tone(roof, 0.42), x + w * 0.24, top - 9, w * 0.54, 2);
        for (let k = 0; k < 2; k++) for (let q = x + 4 + k * 4; q < x + w - 4; q += 8) dot(ctx, tone(roof, -0.22), q, top - 5 + k * 4, 2);
      }
      slab(ctx, tone(c, -0.36), x, top + 1, w, 2);
      const cols = Math.floor((w - 4) / 8);
      const gap = (w - cols * 4) / (cols + 1);
      for (let k = 0; k < cols * (h > 24 ? 2 : 1); k++) {
        const wx = Math.round((x + gap + (k % cols) * (gap + 4)) / 2) * 2;
        const wy = top + 6 + Math.floor(k / cols) * 10;
        const warm = hash01(i + k, 6) > 0.68;
        slab(ctx, far(warm ? '#f0b050' : '#46606f', off), wx, wy, 4, 6);
        dot(ctx, far(warm ? '#ffe09a' : '#8fb4c0', off), wx, wy);
        slab(ctx, lit, wx - 1, wy + 6, 6, 1);
      }
      if (hash01(i, 11) > 0.8) leaves(ctx, x + w, y - 4, 6, 6, i, far('#5b8f58', off));
      x = next;
    }
  }
}

function steeple(ctx: Ctx): void {
  const [stone, slate] = [far('#c9bca2', 0.14), far('#746c80', 0.12)];
  masonry(ctx, stone, 598, 96, 18, 72, 3, 6, 0.5);
  slab(ctx, tone(stone, -0.22), 611, 96, 5, 72);
  slab(ctx, tone(stone, 0.4), 598, 96, 2, 72);
  slab(ctx, tone(stone, 0.4), 596, 96, 22, 2);
  slab(ctx, tone(stone, -0.35), 598, 98, 18, 2);
  poly(ctx, slate, 594, 97, 607, 56, 620, 97);
  poly(ctx, tone(slate, 0.24), 594, 97, 607, 56, 605, 97);
  for (let r = 0; r < 4; r++) stroke(ctx, tone(slate, -0.22), 1, 604 - r * 2.4, 68 + r * 8, 611 + r * 2.4, 68 + r * 8);
  oval(ctx, tone(stone, -0.4), 607, 108, 6);
  oval(ctx, '#f7edd0', 607, 108, 5);
  stroke(ctx, '#33303a', 1, 607, 108, 607, 105);
  stroke(ctx, '#33303a', 1, 607, 108, 603, 108);
  slab(ctx, '#4c3a50', 604, 122, 6, 12, 3);
  // With something on it that nobody here put there.
  slab(ctx, '#3d2a2e', 600, 56, 14, 3);
  slab(ctx, '#5c4036', 603, 50, 8, 6, 2);
  slab(ctx, '#b8433f', 603, 54, 8, 2);
}

/** A porthole, brass once. */
function port(ctx: Ctx, x: number, y: number, lit: boolean): void {
  oval(ctx, '#7c6a5c', x, y, 6);
  oval(ctx, '#d9c79a', x - 0.6, y - 0.6, 5);
  oval(ctx, '#2f3a50', x, y, 4);
  oval(ctx, lit ? '#f2b255' : '#4a7288', x, y, 3);
  dot(ctx, lit ? '#ffe8ac' : '#a9d0d8', x - 3, y - 3);
}

/** Rust from wherever the wet gets out, thinner as it goes down. */
function weep(ctx: Ctx, x: number, y: number, long: number, wide = 2): void {
  slab(ctx, 'rgba(172,92,44,0.75)', x, y, wide * 2, long * 0.45);
  slab(ctx, 'rgba(150,72,40,0.6)', x, y + long * 0.45, 2, long * 0.55);
}

function rail(ctx: Ctx, x0: number, x1: number, y: number): void {
  for (let x = x0; x <= x1; x += 10) slab(ctx, '#cfc6b4', x, y - 10, 2, 10);
  slab(ctx, '#f7f0de', x0, y - 11, x1 - x0 + 2, 2);
  slab(ctx, '#cfc6b4', x0, y - 6, x1 - x0 + 2, 1);
}

const TARTAN = `
  rrgrryrrgrr
  rrgrryrrgrr
  ggdggyggdgg
  rrgrryrrgrr
  yyyyyyyyyyy
  rrgrryrrgrr
  ggdggyggdgg
  rrgrryrrgrr`;
const NAME = `
  k...k....kk....kkk.
  kk..k...k..k..k...k
  kk..k....kk.......k
  k.k.k............k.
  k..kk...kkkk....k..
  k..kk..........k...
  k...k..k......kkkkk`;
const BELT = `
  .rwwwr.
  rrw.wrr
  ww...wW
  w.....W
  ww...wW
  rRW.WRR
  .RWWWR.`;
const ANCHOR = `
  ..ll..
  ..dd..
  .lddd.
  ..ld..
  ..ld..
  l.ld.d
  ldlddd
  .lddd.`;

/** The whole of The Other One, patched along its length by people who had whatever was to hand. */
export function ferry(ctx: Ctx): void {
  const cream = '#f1e7d0';
  // The bridge, the boat deck and the saloon: each throws its shade on the one below.
  poly(ctx, cream, 1292, 118, 1300, 92, 1392, 90, 1396, 118);
  slab(ctx, tone(cream, 0.6), 1298, 88, 98, 3);
  slab(ctx, tone(cream, -0.34), 1300, 91, 94, 2);
  slab(ctx, tone(cream, -0.18), 1382, 93, 13, 25);
  slab(ctx, '#2c3a52', 1303, 96, 78, 12);
  for (let i = 0; i < 6; i++) {
    slab(ctx, i === 3 ? '#e9b060' : '#456c84', 1305 + i * 13, 98, 10, 8);
    poly(ctx, i === 3 ? '#ffe3a0' : '#94c0cc', 1305 + i * 13, 98, 1312 + i * 13, 98, 1305 + i * 13, 105);
  }
  poly(ctx, cream, 1262, 150, 1270, 118, 1560, 116, 1566, 148);
  slab(ctx, tone(cream, 0.6), 1266, 115, 298, 3);
  slab(ctx, tone(cream, -0.34), 1270, 118, 291, 3);
  poly(ctx, tone(cream, -0.18), 1540, 121, 1561, 121, 1566, 148, 1540, 148);
  poly(ctx, cream, 1212, 186, 1220, 151, 1640, 147, 1646, 182);
  slab(ctx, tone(cream, 0.6), 1216, 148, 428, 3);
  slab(ctx, tone(cream, -0.34), 1220, 151, 421, 3);
  poly(ctx, tone(cream, -0.18), 1614, 154, 1641, 154, 1646, 182, 1614, 182);
  slab(ctx, tone(cream, -0.18), 1213, 176, 432, 10);
  for (let x = 1290; x < 1540; x += 46) slab(ctx, tone(cream, -0.14), x - 8, 121, 2, 27);
  for (let x = 1246; x < 1620; x += 54) slab(ctx, tone(cream, -0.14), x + 5, 154, 2, 22);
  for (let i = 0; i < 12; i++) {
    const [x, lit] = [1280 + i * 23, i % 5 === 2];
    slab(ctx, '#5a4a52', x - 1, 125, 16, 13);
    slab(ctx, lit ? '#f2b255' : '#456c84', x + 1, 127, 12, 9);
    poly(ctx, lit ? '#ffe3a0' : '#94c0cc', x + 1, 127, x + 10, 127, x + 1, 135);
    if (lit) slab(ctx, '#8a4a40', x + 7, 131, 4, 5);
    slab(ctx, tone(cream, 0.6), x - 1, 138, 16, 1);
  }
  for (let i = 0; i < 15; i++) port(ctx, 1236 + i * 27, 163, i % 4 === 1);
  for (const [i, long] of [[0, 14], [3, 10], [7, 16], [10, 9], [14, 13]]) weep(ctx, 1237 + i * 27, 169, long, 1);
  for (const x of [1244, 1594]) picture(ctx, BELT, { r: '#cf4a42', R: '#8f2f44', w: '#fbf4e0', W: '#c4b6a0' }, x, 170);
  rail(ctx, 1222, 1260, 149);
  rail(ctx, 1568, 1638, 148);
  rail(ctx, 1398, 1558, 116);
  // The boats that save you from the boat.
  for (const x of [1412, 1478]) {
    for (const dx of [6, 42]) stroke(ctx, '#66717f', 2, x + dx, 116, x + dx, 92, x + dx + 5, 88);
    poly(ctx, '#d9763a', x, 101, x + 48, 101, x + 41, 113, x + 7, 113);
    poly(ctx, '#f0a057', x, 101, x + 48, 101, x + 46, 104, x + 2, 104);
    poly(ctx, '#a34f34', x + 4, 109, x + 44, 109, x + 41, 113, x + 7, 113);
    poly(ctx, '#e6dcc4', x, 101, x + 10, 95, x + 38, 95, x + 48, 101);
    poly(ctx, '#fbf4e0', x, 101, x + 10, 95, x + 26, 95, x + 18, 101);
    for (const dx of [14, 24, 34]) slab(ctx, '#b3a288', x + dx, 95, 2, 6);
  }
  // The funnel, round, sooty and proud of it.
  const across = (k: number, y: number) => (k < 0 ? 1580 + (145 - y) * 0.087 : 1628 - (145 - y) * 0.087) + k;
  const hoop = (paint: string, y0: number, y1: number) => {
    const [l0, r0, l1, r1] = [across(-0.01, y0), across(0, y0), across(-0.01, y1), across(0, y1)];
    const band = (c: string, a: number, b: number) => poly(ctx, c, l0 + (r0 - l0) * a, y0, l0 + (r0 - l0) * b, y0, l1 + (r1 - l1) * b, y1, l1 + (r1 - l1) * a, y1);
    band(paint, 0, 1);
    band(tone(paint, 0.4), 0.1, 0.28);
    band(tone(paint, -0.22), 0.6, 1);
    band(tone(paint, -0.42), 0.82, 0.95);
  };
  hoop('#e2a63c', 76, 149);
  hoop('#c2473f', 92, 104);
  hoop('#4a4454', 72, 86);
  slab(ctx, '#2a2436', across(0, 72) - 40, 70, 40, 4);
  slab(ctx, '#6d6678', across(0, 72) - 38, 70, 16, 2);
  slab(ctx, '#8d6428', 1582, 126, 46, 2);
  slab(ctx, '#f6cf78', 1584, 128, 24, 1);
  for (const [x, long] of [[1590, 18], [1606, 12], [1614, 22]]) weep(ctx, x, 104, long, 1);
  slab(ctx, '#66717f', 1574, 92, 3, 56);
  slab(ctx, '#aebabb', 1574, 92, 1, 56);
  slab(ctx, '#66717f', 1572, 88, 6, 4);
  // The mast, with everything on it that has ever told anybody where they were.
  slab(ctx, '#66717f', 1345, 62, 4, 27);
  slab(ctx, '#aebabb', 1345, 62, 2, 27);
  slab(ctx, '#66717f', 1334, 72, 26, 2);
  slab(ctx, '#f1e7d0', 1339, 78, 16, 3);
  for (const x of [1334, 1358]) dot(ctx, '#d9503f', x, 74);
  stroke(ctx, 'rgba(70,60,80,0.55)', 1, 1346, 62, 1300, 88);
  stroke(ctx, 'rgba(70,60,80,0.55)', 1, 1348, 62, 1580, 74);

  // The hull, plate on plate.
  const red = '#a93d40';
  poly(ctx, red, 1142, 180, 1164, 182, 1240, 185, 1600, 181, 1674, 174, 1666, 206, 1652, 236, 1190, 236, 1164, 208);
  poly(ctx, tone(red, 0.24), 1142, 180, 1164, 182, 1240, 185, 1600, 181, 1674, 174, 1671, 189, 1600, 194, 1240, 198, 1156, 196);
  poly(ctx, tone(red, -0.3), 1176, 222, 1240, 219, 1600, 216, 1662, 212, 1652, 236, 1190, 236);
  stroke(ctx, tone(red, 0.62), 2, 1143, 181, 1164, 183, 1240, 186, 1600, 182, 1673, 175);
  stroke(ctx, tone(red, -0.42), 1, 1148, 188, 1240, 191, 1600, 187, 1671, 181);
  stroke(ctx, tone(red, -0.26), 1, 1166, 210, 1240, 209, 1600, 205, 1666, 200);
  for (let i = 0; i < 11; i++) {
    const x = 1212 + i * 42;
    slab(ctx, tone(red, -0.2), x, 192, 2, 16);
    slab(ctx, tone(red, -0.44), x + 20, 210, 2, 18);
    if (i % 3 === 1) for (let q = 0; q < 3; q++) dot(ctx, tone(red, 0.4), x + 4, 194 + q * 5);
  }
  // What shows where the paint has gone: the ferry it was before.
  for (const [x, y, w] of [[1300, 212, 20], [1306, 216, 26], [1468, 208, 14], [1462, 212, 24], [1560, 220, 18], [1220, 224, 22]]) {
    slab(ctx, '#4f7d8c', x, y, w, 4);
    slab(ctx, '#7aa6a8', x, y, w, 1);
  }
  slab(ctx, '#2c3a52', 1186, 228, 470, 10);
  slab(ctx, '#e6dcc4', 1184, 226, 472, 2);
  for (const [x, long] of [[1204, 22], [1288, 26], [1372, 16], [1456, 20], [1546, 28], [1636, 20]]) {
    slab(ctx, '#3a1c2c', x - 2, 194, 8, 4);
    weep(ctx, x, 198, long);
  }
  // And where it has gone altogether, along the seam and round the bow.
  for (const [x, y, w] of [[1174, 208, 16], [1196, 212, 12], [1352, 206, 22], [1432, 204, 10], [1532, 203, 18], [1640, 200, 16], [1580, 214, 14]]) {
    slab(ctx, '#8a4434', x, y, w, 4);
    slab(ctx, '#b86a3c', x + 2, y, w - 6, 2);
    weep(ctx, x + w * 0.4, y + 4, 10, 1);
  }
  // Mended, and mended again: a crate, a tray, somebody's kilt, and once a door.
  const planks = (x: number, y: number, w: number, h: number) => {
    slab(ctx, SHADE, x + 2, y + 2, w, h);
    for (let q = 0; q < h; q += 6) {
      const c = ['#b98a54', '#a5703f', '#c49a62'][(q / 6 + x) % 3];
      slab(ctx, c, x - (q % 4), y + q, w, 5);
      slab(ctx, tone(c, 0.34), x - (q % 4), y + q, w, 1);
      slab(ctx, '#5c3b2a', x - (q % 4), y + q + 5, w, 1);
      slab(ctx, tone(c, -0.26), x + 6, y + q + 2, w * 0.4, 1);
      for (const dx of [2, w - 6]) dot(ctx, '#3a2620', x - (q % 4) + dx, y + q + 2);
    }
  };
  planks(1240, 200, 28, 18);
  planks(1594, 200, 24, 18);
  slab(ctx, '#38243a', 1334, 203, 26, 20);
  slab(ctx, '#8d9aa4', 1334, 202, 24, 18);
  slab(ctx, '#c4d0d2', 1334, 202, 24, 2);
  slab(ctx, '#66717f', 1352, 204, 6, 16);
  for (const [dx, dy] of [[2, 3], [20, 3], [2, 14], [20, 14], [11, 3], [11, 14]]) dot(ctx, '#46505e', 1334 + dx, 202 + dy);
  slab(ctx, SHADE, 1502, 200, 22, 16);
  picture(ctx, TARTAN, { r: '#c2473f', g: '#3f6b52', d: '#2c3a52', y: '#e2b45a' }, 1500, 198);
  for (const [x, y] of [[1498, 197], [1520, 197], [1498, 212], [1520, 212]]) dot(ctx, '#f7f0de', x, y);
  slab(ctx, '#38243a', 1417, 197, 23, 31);
  slab(ctx, '#3f7a5a', 1419, 199, 19, 28);
  slab(ctx, '#6aa57c', 1419, 199, 19, 2);
  for (const [dx, dy] of [[3, 4], [11, 4], [3, 16], [11, 16]]) {
    slab(ctx, '#24503f', 1419 + dx, 199 + dy, 6, 9);
    slab(ctx, '#356a50', 1421 + dx, 201 + dy, 4, 7);
  }
  slab(ctx, '#f0c04c', 1434, 213, 3, 3);
  // A sticking plaster, in case.
  slab(ctx, '#e6b190', 1390, 200, 16, 6);
  slab(ctx, '#f5cfae', 1390, 200, 16, 2);
  slab(ctx, '#c98d74', 1395, 202, 6, 2);
  picture(ctx, ANCHOR, { l: '#8d9aa4', d: '#4a4a5c' }, 1220, 196);
  weep(ctx, 1224, 212, 12);
  slab(ctx, tone(red, -0.42), 1168, 189, 46, 20);
  slab(ctx, '#f7edd4', 1166, 187, 46, 20);
  slab(ctx, '#ffffff', 1166, 187, 46, 2);
  weep(ctx, 1170, 203, 6, 1);
  picture(ctx, NAME, { k: '#7a2436' }, 1170, 190);
  rail(ctx, 1158, 1212, 183);
}

/** Leaded glass with the light on behind it, no two panes the same. */
function amber(ctx: Ctx, x: number, y: number, w: number, h: number, cols: number, rows: number, seed: number): void {
  const [pw, ph] = [w / cols, h / rows];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = hash01(seed + r * 7 + c, 71);
      slab(ctx, k > 0.7 ? '#ffd98a' : k < 0.3 ? '#de9246' : '#f2b255', x + c * pw, y + r * ph, pw, ph);
      dot(ctx, '#fff0c0', x + c * pw + 2, y + r * ph + 2, 2);
    }
  }
}

/** A front door for a pub that has been hosing down its customers since 1822. */
function pubFront(ctx: Ctx): void {
  const [green, deep] = ['#28705c', '#143c38'];
  front(ctx, 292, 296, 206, 152, { wall: '#eaddc2', roof: '#6b6474', steps: true, seed: 12, rows: 2, cols: 4, chimney: true });
  slab(ctx, deep, 296, 206, 198, 90);
  slab(ctx, green, 296, 208, 196, 86);
  // The cornice, and what it keeps the sun off.
  slab(ctx, tone(green, 0.44), 294, 206, 202, 2);
  slab(ctx, green, 294, 208, 202, 5);
  slab(ctx, '#e8b548', 294, 213, 202, 2);
  slab(ctx, '#a8742c', 294, 215, 202, 1);
  slab(ctx, SHADE, 296, 216, 198, 5);
  for (const [x, w] of [[304, 28], [410, 34], [452, 34]]) {
    slab(ctx, deep, x - 4, 224, w + 8, 42);
    slab(ctx, tone(green, 0.3), x - 4, 224, 2, 42);
    slab(ctx, tone(green, 0.3), x - 4, 264, w + 8, 2);
    amber(ctx, x, 228, w, 34, 3, 3, x);
    // Heads, some of them awake.
    for (let k = 0; k < 2; k++) {
      const hx = x + 8 + k * (w - 17);
      const low = (k + x) % 3 ? 0 : 3;
      oval(ctx, '#8a4e36', hx, 252 + low, 5, 6);
      slab(ctx, '#8a4e36', hx - 7, 257, 14, 5);
      slab(ctx, '#b06a40', hx - 5, 249 + low, 2, 6);
    }
    if (x === 410) slab(ctx, '#fff0c0', 425, 256, 4, 6);
    for (let k = 1; k < 3; k++) {
      slab(ctx, deep, x + (w * k) / 3 - 1, 228, 2, 34);
      slab(ctx, deep, x, 228 + (34 * k) / 3 - 1, w, 2);
    }
    slab(ctx, SHADE, x, 228, w, 4);
    // A panel under each, and a box of what survives the hosing.
    slab(ctx, deep, x - 2, 276, w + 4, 16);
    slab(ctx, tone(green, -0.18), x, 278, w + 2, 14);
    slab(ctx, tone(green, 0.3), x, 291, w + 2, 1);
    flowers(ctx, x - 1, 268, w + 2, x);
  }
  for (const x of [296, 336, 400, 446, 488]) {
    slab(ctx, green, x, 216, 5, 78);
    slab(ctx, tone(green, 0.34), x, 216, 2, 78);
  }
  slab(ctx, tone(green, -0.45), 296, 292, 198, 4);
  doorway(ctx);
  // The name, on a board of its own.
  slab(ctx, SHADE, 318, 203, 162, 3);
  slab(ctx, '#a8742c', 314, 186, 164, 17);
  slab(ctx, '#f0c86a', 314, 186, 164, 2);
  slab(ctx, '#1c5146', 316, 188, 160, 13);
  slab(ctx, deep, 316, 188, 160, 2);
  words(ctx, 'THE DROOKIT DONKEY', 396, 199.6, 10, '#f7e2a0');
}

/** Wet through, and not a word of complaint. */
const DONKEY = `
  ..w......w....w
  .......w..g.g..
  .w........g.G.w
  ....w....GGGGg.
  .........GGkGGg
  w..GGGGGGGGGGgg
  ..GGGggggggg.dd
  .d.ggggggggd...
  .d.gdddddggd..w
  ...gd....gd....
  w..gd.w..gd.w..
  ...kk....kk....`;

/** It hangs out over the alley, and drips. */
function donkeySign(ctx: Ctx): void {
  slab(ctx, '#2a2436', 250, 172, 44, 3);
  slab(ctx, '#66717f', 250, 172, 44, 1);
  stroke(ctx, '#2a2436', 1.4, 291, 192, 272, 175);
  for (const x of [256, 280]) slab(ctx, '#2a2436', x, 175, 2, 4);
  slab(ctx, SHADE, 254, 182, 38, 36);
  slab(ctx, '#2a2436', 250, 178, 38, 36);
  slab(ctx, '#c4973f', 252, 180, 34, 32);
  slab(ctx, '#3d7596', 254, 182, 30, 28);
  slab(ctx, '#5a97b0', 254, 182, 30, 8);
  slab(ctx, '#4f7d56', 254, 204, 30, 6);
  picture(ctx, DONKEY, { g: '#b9b0ae', G: '#e2dbd2', d: '#7d7480', k: '#2a2436', w: '#c4e6f0' }, 254, 182);
}

/** Round-headed, in a stone arch, with a lantern beside it. */
function doorway(ctx: Ctx): void {
  const stone = '#bfb097';
  slab(ctx, tone(stone, -0.4), 341, 205, 58, 91, [28, 28, 0, 0]);
  slab(ctx, stone, 343, 206, 54, 90, [27, 27, 0, 0]);
  for (let i = 0; i < 9; i++) {
    const [a, b] = [Math.PI + (i * Math.PI) / 9, Math.PI + ((i + 0.86) * Math.PI) / 9];
    poly(ctx, tone(stone, i < 4 ? 0.3 : i % 2 ? 0.08 : -0.12), 370 + Math.cos(a) * 20, 233 + Math.sin(a) * 20, 370 + Math.cos(a) * 27, 233 + Math.sin(a) * 27, 370 + Math.cos(b) * 27, 233 + Math.sin(b) * 27, 370 + Math.cos(b) * 20, 233 + Math.sin(b) * 20);
  }
  for (let y = 236; y < 292; y += 10) {
    for (const x of [343, 390]) {
      slab(ctx, tone(stone, x < 370 ? 0.3 : 0.04), x, y, 7, 2);
      slab(ctx, tone(stone, -0.34), x, y + 8, 7, 2);
    }
  }
  slab(ctx, '#38182a', 350, 213, 40, 83, [20, 20, 0, 0]);
  slab(ctx, '#873745', 352, 216, 36, 80, [18, 18, 0, 0]);
  for (let i = 0; i < 5; i++) {
    const [x, y] = [352 + i * 7.4, 216 + [9, 3, 1, 3, 9][i]];
    slab(ctx, tone('#873745', 0.24), x, y + 2, 2, 292 - y);
    slab(ctx, '#551d33', x + 6, y + 1, 1.6, 294 - y);
  }
  for (const y of [234, 280]) {
    slab(ctx, '#2a2436', 352, y, 26, 3);
    slab(ctx, '#66717f', 352, y, 24, 1);
  }
  slab(ctx, SHADE, 361, 242, 22, 20);
  slab(ctx, '#f7edd4', 359, 240, 22, 20);
  slab(ctx, '#ffffff', 359, 240, 22, 2);
  for (let i = 0; i < 4; i++) slab(ctx, i === 3 ? '#c9453d' : '#8a6a5c', 362, 244 + i * 4, [16, 12, 14, 8][i], 1);
  dot(ctx, '#c9453d', 369, 239);
  oval(ctx, '#a8742c', 384, 266, 3);
  dot(ctx, '#ffe08a', 382, 264);
  slab(ctx, tone(stone, 0.42), 336, 293, 68, 3);
  slab(ctx, tone(stone, -0.24), 336, 296, 68, 4);
  slab(ctx, SHADE, 338, 300, 70, 2);
  // The lantern.
  slab(ctx, '#2a2436', 402, 222, 6, 2);
  slab(ctx, '#2a2436', 400, 225, 8, 14);
  slab(ctx, '#f6bf62', 402, 228, 4, 8);
  dot(ctx, '#fff0c0', 402, 228);
}

const BUTTON = `
  .lll.
  lmkmd
  lmmmd
  mmkmd
  .ddd.`;

/** Mercè's button shop, closed for lunch since March. */
function shop(ctx: Ctx): void {
  const [blue, wall] = ['#3f6f96', '#f1e3c4'];
  front(ctx, 78, 296, 184, 128, { wall: '#e2a594', roof: '#a5523f', seed: 30, rows: 2, cols: 4, shutters: '#4f86a8', chimney: true });
  slab(ctx, wall, 84, 214, 172, 82);
  slab(ctx, tone(wall, -0.16), 246, 214, 10, 82);
  slab(ctx, tone(wall, 0.5), 84, 214, 2, 82);
  masonry(ctx, '#bfb097', 84, 284, 172, 12, 5, 6, 0.7);
  // The board over the door.
  slab(ctx, SHADE, 86, 231, 172, 3);
  slab(ctx, tone(blue, -0.4), 82, 211, 176, 19);
  slab(ctx, blue, 84, 213, 172, 15);
  slab(ctx, tone(blue, 0.42), 82, 211, 176, 2);
  words(ctx, 'BOTONS · BUTTONS', 170, 225, 9, '#fdf3d6');
  for (const x of [92, 188]) {
    slab(ctx, tone(blue, -0.45), x - 4, 236, 66, 46);
    slab(ctx, blue, x - 2, 236, 62, 44);
    slab(ctx, tone(blue, 0.36), x - 2, 236, 2, 44);
    slab(ctx, '#39525f', x, 238, 58, 38);
    slab(ctx, '#4f7480', x, 246, 58, 30);
    const paint = ['#cf4a42', '#e8b548', '#4f8f66', '#8a6aa8', '#f1ead9', '#d9803c', '#5a8ab0'];
    // On cards, by a method known to her alone, with one that somebody has bought.
    for (let r = 0; r < 2; r++) {
      const y = 246 + r * 15;
      slab(ctx, '#cbbda2', x + 2, y - 1, 54, 13);
      slab(ctx, '#f1e6cf', x + 2, y - 1, 54, 2);
      slab(ctx, '#2c3a4a', x, y + 12, 58, 3);
      for (let i = 0; i < 4; i++) {
        const c = paint[(r * 5 + i * 3 + x) % paint.length];
        if ((r * 4 + i + x) % 9 === 3) dot(ctx, '#8d7f6c', x + 9 + i * 13, y + 5);
        else picture(ctx, BUTTON, { m: c, l: tone(c, 0.5), d: tone(c, -0.36), k: tone(c, -0.7) }, x + 4 + i * 13, y);
      }
    }
    poly(ctx, 'rgba(214,238,238,0.28)', x + 6, 238, x + 22, 238, x, 268, x, 248);
    poly(ctx, 'rgba(214,238,238,0.28)', x + 30, 238, x + 36, 238, x + 10, 276, x + 4, 276);
    slab(ctx, '#f7edd4', x - 5, 279, 68, 2);
    slab(ctx, '#a3917c', x - 5, 281, 68, 3);
  }
  // Its door, with the hours on it, both of them.
  slab(ctx, '#223a56', 154, 234, 32, 62);
  slab(ctx, '#355f86', 157, 237, 25, 59);
  slab(ctx, tone('#355f86', 0.34), 157, 237, 2, 59);
  slab(ctx, '#2c4858', 160, 241, 20, 26);
  slab(ctx, '#6a9cae', 160, 241, 20, 24);
  poly(ctx, '#b4d8db', 160, 241, 176, 241, 160, 260);
  slab(ctx, '#223a56', 161, 272, 18, 18);
  slab(ctx, '#416f98', 163, 274, 16, 16);
  slab(ctx, '#fdf3d6', 162, 247, 16, 11);
  slab(ctx, '#c9453d', 164, 249, 10, 1);
  slab(ctx, '#8a6a5c', 164, 252, 12, 1);
  slab(ctx, '#8a6a5c', 164, 255, 7, 1);
  oval(ctx, '#e8b548', 179, 270, 2);
  slab(ctx, '#d9ccb0', 150, 293, 40, 3);
  slab(ctx, '#8d7f6c', 150, 296, 40, 3);
  // The awning, and what it keeps off the buttons.
  slab(ctx, SHADE, 86, 242, 172, 8);
  for (let i = 0; i < 15; i++) {
    const [c, x] = [i % 2 ? '#f7edd4' : '#cf4a42', 80 + i * 12];
    slab(ctx, c, x, 229, 12, 13);
    slab(ctx, tone(c, 0.36), x, 229, 12, 2);
    slab(ctx, tone(c, -0.18), x, 237, 12, 5);
    slab(ctx, tone(c, -0.18), x + 2, 242, 8, 2);
  }
  slab(ctx, tone(blue, -0.4), 78, 227, 184, 2);
  // The button to ring, which is bigger than the shop deserves.
  slab(ctx, '#e2a594', 88, 177, 48, 34);
  oval(ctx, SHADE, 115, 200, 14);
  oval(ctx, '#7a2230', 112, 197, 14);
  oval(ctx, '#cf4a42', 112, 196, 13);
  oval(ctx, '#ef8a6a', 110, 193, 10);
  oval(ctx, '#b83a3c', 112, 197, 9);
  oval(ctx, '#cf4a42', 113, 198, 8);
  for (const [dx, dy] of [[-5, -5], [2, -5], [-5, 2], [2, 2]]) dot(ctx, '#4e1626', 112 + dx, 197 + dy, 2, 2);
}

/** The steps to the square, under an arch, with a hundred and four behind it. */
function steps(ctx: Ctx): void {
  const stone = '#ad9f8a';
  // The lane beyond: one wall in the sun and one out of it, and the sky at the top, a long way off.
  slab(ctx, '#bfe0e2', 518, 176, 62, 40);
  slab(ctx, '#8dba68', 540, 200, 20, 14);
  slab(ctx, '#e3c9a0', 552, 192, 8, 20);
  slab(ctx, '#a5523f', 550, 190, 12, 3);
  poly(ctx, '#7c6c7c', 518, 176, 541, 190, 541, 214, 518, 296);
  poly(ctx, '#6a5a70', 518, 232, 541, 206, 541, 214, 518, 296);
  poly(ctx, '#cdbd9f', 580, 176, 558, 190, 558, 214, 580, 296);
  poly(ctx, '#ad9c88', 580, 236, 558, 206, 558, 214, 580, 296);
  for (const [x, y] of [[522, 196], [530, 206], [524, 220], [534, 198], [521, 244]]) dot(ctx, '#8f7f8c', x, y, 3);
  for (const [x, y] of [[566, 200], [572, 214], [562, 206], [574, 232], [568, 222]]) dot(ctx, '#e6d8ba', x, y, 3);
  for (let i = 0, y = 296; i < 15; i++) {
    const k = i / 14;
    const high = i < 5 ? 8 : i < 10 ? 6 : 4;
    const [left, right] = [518 + k * 22, 580 - k * 21];
    y -= high;
    slab(ctx, i < 6 ? '#8f8076' : '#9f9080', left, y, right - left, high);
    slab(ctx, i < 6 ? '#cbbda2' : '#dccfb2', left, y, right - left, 2);
    // Worn down where everybody has gone up.
    slab(ctx, i < 6 ? '#a99a88' : '#bdae98', left + (right - left) * 0.36, y, (right - left) * 0.3, 2);
    slab(ctx, SHADE, left, y, (right - left) * 0.2, high);
  }
  // Somebody keeps geraniums on the ninth, and moves them for nobody.
  slab(ctx, '#a4573c', 563, 236, 7, 7);
  slab(ctx, '#d0805a', 563, 236, 7, 2);
  slab(ctx, '#5d9448', 562, 231, 9, 5);
  for (const [x, y] of [[563, 229], [567, 231]]) dot(ctx, '#d9443f', x, y, 1);
  // The wall with the arch in it.
  const cx = 549;
  for (let x = 518; x < 580; x += 2) {
    const up = Math.sqrt(Math.max(0, 1 - ((x + 1 - cx) / 31) ** 2)) * 28;
    slab(ctx, stone, x, 174, 2, 34 - up);
    slab(ctx, SHADE, x, 208 - up, 2, 6);
  }
  masonry(ctx, stone, 506, 150, 12, 146, 21, 10, 0.8);
  masonry(ctx, stone, 580, 150, 12, 146, 22, 10, 0.8);
  masonry(ctx, stone, 506, 150, 86, 26, 23, 10, 0.8);
  for (let i = 0; i < 11; i++) {
    const [a, b] = [Math.PI + (i * Math.PI) / 11, Math.PI + ((i + 0.84) * Math.PI) / 11];
    const p = (t: number, r: number) => [cx + Math.cos(t) * r, 208 + Math.sin(t) * (r - 3)];
    poly(ctx, tone(stone, i === 5 ? 0.5 : i < 5 ? 0.32 : i % 2 ? 0.02 : 0.16), ...p(a, 30), ...p(a, 39), ...p(b, 39), ...p(b, 30));
  }
  for (const x of [516, 580]) slab(ctx, x < 550 ? tone(stone, -0.4) : tone(stone, 0.4), x, 208, 2, 88);
  slab(ctx, tone(stone, 0.5), 502, 147, 94, 3);
  slab(ctx, tone(stone, -0.1), 502, 150, 94, 3);
  slab(ctx, SHADE, 506, 153, 86, 4);
  slab(ctx, SHADE, 526, 174, 50, 3);
  slab(ctx, '#264a68', 524, 157, 50, 17);
  slab(ctx, '#3f6f96', 526, 159, 46, 13);
  slab(ctx, '#7aa9c4', 526, 159, 46, 2);
  words(ctx, '↑ 104', 549.5, 170, 9, '#ffffff');
  // Ivy that has read the sign and decided to climb.
  for (const [x, y, r] of [[592, 288, 7], [588, 272, 8], [594, 256, 7], [589, 240, 6], [593, 224, 7], [588, 208, 7], [592, 192, 6], [586, 178, 8], [590, 164, 8], [578, 156, 7], [566, 151, 5]]) leaves(ctx, x, y, r, r * 0.9, x + y, '#4f8a4a');
}

/** Read from across the quay by everybody except the two sides it is about. */
function poster(ctx: Ctx): void {
  const wall = '#bcd3cd';
  // One wall where there were windows, and all the posters before this one.
  slab(ctx, wall, 602, 214, 44, 44);
  for (const [x, y, w, h, c] of [[601, 215, 22, 34, '#a9b9c4'], [624, 204, 22, 40, '#dcb7a4'], [612, 226, 34, 36, '#bfcf9c']] as const) {
    slab(ctx, c, x, y, w, h);
    slab(ctx, tone(c, -0.24), x + w - 4, y + h - 4, 4, 4);
    slab(ctx, wall, x + w - 2, y + h - 2, 2, 2);
  }
  slab(ctx, SHADE, 606, 209, 38, 49);
  slab(ctx, '#f7edd4', 604, 206, 38, 49);
  slab(ctx, '#ffffff', 604, 206, 38, 2);
  slab(ctx, '#d9ccb0', 638, 208, 4, 47);
  poly(ctx, '#c4b698', 642, 246, 642, 255, 632, 255);
  words(ctx, '1922', 623, 220, 9, '#c9453d');
  slab(ctx, '#c9453d', 608, 222, 30, 1);
  picture(ctx, TOWER, { s: '#e2a888', r: '#8a2f42', w: '#5a8ab0', b: '#8a5638', B: '#c08a55', k: '#4e2430' }, 608, 224);
  slab(ctx, '#8a6a5c', 608, 249, 26, 1);
  slab(ctx, '#8a6a5c', 608, 252, 18, 1);
}
/** Four, three, two, one, and a caber on its way over. */
const TOWER = `
  ....s........B.
  ....r........B.
  ...srs......Bb.
  ...rkr......Bb.
  ..srsrs....Bb..
  ..rkrkr....Bb..
  .srsrsrs..Bb.s.
  .rkrkrkr..Bbws.
  srsrsrsrs.b.ww.
  rkrkrkrkr...ww.
  kkkkkkkkk...kk.`;

const PHONE = `
  kk..k.k..k..kk..kkk
  k.k.k.k.k.k.k.k.k..
  kk..kkk.k.k.k.k.kk.
  k...k.k.k.k.k.k.k..
  k...k.k..k..k.k.kkk`;

function phoneBox(ctx: Ctx): void {
  const red = '#c8383c';
  under(ctx, 688, 298, 26);
  slab(ctx, tone(red, -0.42), 664, 194, 44, 104, [10, 10, 0, 0]);
  slab(ctx, red, 666, 196, 40, 100, [8, 8, 0, 0]);
  slab(ctx, tone(red, 0.34), 666, 206, 2, 88);
  slab(ctx, tone(red, -0.24), 698, 206, 8, 90);
  slab(ctx, tone(red, 0.4), 672, 196, 18, 2);
  slab(ctx, tone(red, 0.3), 662, 202, 48, 2);
  slab(ctx, red, 662, 204, 48, 14);
  slab(ctx, tone(red, -0.34), 662, 217, 48, 2);
  slab(ctx, '#f7edd4', 664, 204, 44, 14);
  picture(ctx, PHONE, { k: '#33303a' }, 667, 206);
  slab(ctx, '#5e1626', 670, 220, 32, 70);
  // Glass, three by five, and the box itself behind it.
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 3; c++) {
      const [x, y] = [672 + c * 10, 222 + r * 13];
      slab(ctx, c === 2 ? '#6f97a4' : '#93bcc4', x, y, 8, 11);
      if ((r + c) % 3 === 0) poly(ctx, '#d6eeec', x, y, x + 8, y, x, y + 10);
    }
  }
  slab(ctx, '#33303a', 683, 236, 8, 16);
  slab(ctx, '#66717f', 683, 236, 2, 12);
  slab(ctx, '#33303a', 676, 238, 4, 10);
  slab(ctx, '#aebabb', 698, 252, 3, 8);
  slab(ctx, tone(red, -0.5), 662, 293, 48, 5);
  slab(ctx, tone(red, 0.1), 662, 293, 48, 1);
}

const POT = `
  .....LLLLLLl.....
  ...LLnNkNnNkll...
  ..LkNnlnNkNnlkl..
  .LNnkNlkNnNklNnl.
  .LkNnkldddnNlkNl.
  LLLLLLlddddLLlLLl
  LnNkNnldddkNlnNkl
  LNnNkNlnkNnNlNnNl
  LkNnNklNnNkNlkNnl
  WWWWWWWWWWWWWWWWW
  bbbbbbbbbbbbbbbbb`;
const POT_PAINT = { L: '#dcb980', l: '#a07848', n: '#6b5240', N: '#8c6c4c', k: '#4a3638', d: '#2e2030', W: '#c49a62', b: '#6b4a34' };

/** What each of them has caught: a left boot, coming out toe first or on its back. */
const CATCH = [`
  ..kkkkk....
  .kLLllkk...
  .kLllldkk..
  .kLlllLLLk.
  ..kLlllllLk
  ..kddddddlk
  ..ksssssssk
  ...kkkkkkk.`, `
  ...kkk.kkk.
  ..ksssksssk
  ..kssssssk.
  .kLllllllk.
  .kLlllddk..
  kLLlldkk...
  kLlldk.....
  .kkkk......`];
const CAUGHT = [['#f2c052', '#d0902c', '#91581f', '#4a3638'], ['#e8695a', '#c23f40', '#852a38', '#f1e4cc'], ['#5fa8cc', '#36789f', '#24506f', '#f1e4cc'], ['#a886c4', '#775698', '#4c3768', '#e6dcc4'], ['#74bf72', '#3f8a54', '#285c46', '#e6dcc4']];

function pots(ctx: Ctx): void {
  under(ctx, 812, 300, 46);
  for (const [i, [x, y]] of [[788, 300], [823, 301], [805, 281], [839, 282], [822, 262]].entries()) {
    slab(ctx, SHADE, x - 14, y - 1, 36, 4);
    picture(ctx, POT, POT_PAINT, x - 17, y - 22);
    const [L, l, d, s] = CAUGHT[i];
    picture(ctx, CATCH[i % 2], { L, l, d, s, k: '#2e2030' }, x - 7, y - 15);
  }
  // One claw, still making its point.
  dot(ctx, '#d9603a', 776, 292, 2);
  dot(ctx, '#f0946a', 776, 290);
  dot(ctx, '#d9603a', 780, 290);
  for (const [x, y, c] of [[860, 292, '#d9803c'], [866, 299, '#cf4a42'], [854, 300, '#f1ead9'], [874, 300, '#3f7596']] as const) {
    oval(ctx, tone(c, -0.36), x, y - 3, 5);
    oval(ctx, c, x - 0.6, y - 3.6, 4);
    dot(ctx, tone(c, 0.55), x - 3, y - 6);
  }
}

/** There, and there and back, in figures one can regret from a distance. */
const FARES = [`
  .......kkk...k...kk.
  ..k...k..k..kk..k..k
  ...k..k......k..k..k
  kkkkk.kkkk...k..k..k
  ...k..k......k..k..k
  ..k...k......k..k..k
  .....kkkkkk.kkk..kk.`, `
  ...k...kkk..kk...kk.
  kkkkk.k..k.k..k.k..k
  ...k..k.......k.k..k
  ......kkkk...k..k..k
  .k....k.....k...k..k
  kkkkk.k....k....k..k
  .k...kkkkk.kkkk..kk.`];

function fares(ctx: Ctx): void {
  under(ctx, 1192, 294, 12);
  slab(ctx, '#4a3530', 1189, 254, 6, 40);
  slab(ctx, '#8d6b4c', 1189, 254, 2, 40);
  slab(ctx, '#4a3530', 1184, 291, 16, 4);
  slab(ctx, '#3a2830', 1164, 210, 56, 48);
  slab(ctx, '#7a5638', 1166, 212, 52, 44);
  slab(ctx, '#b98a54', 1166, 212, 52, 2);
  slab(ctx, '#f9f0d8', 1168, 214, 48, 40);
  slab(ctx, '#d9ccb0', 1168, 214, 48, 2);
  picture(ctx, FARES[0], { k: '#7a2436' }, 1172, 218);
  picture(ctx, FARES[1], { k: '#2f567a' }, 1172, 236);
  for (const [x, y] of [[1168, 214], [1214, 214], [1168, 252], [1214, 252]]) dot(ctx, '#7a5638', x, y);
}

const POUND = `
  ..kkk.
  .kk.kk
  .kk...
  kkkkk.
  .kk...
  .kk..k
  kkkkkk`;

/** The ticket booth: its left side, how wide it is, and where its window starts and its counter is. */
export const BOOTH = { x: 1282, w: 96, top: 218, sill: 264 } as const;
function booth(ctx: Ctx): void {
  const blue = '#35809c';
  const { x: left, w: wide, top, sill } = BOOTH;
  const right = left + wide;
  under(ctx, left + wide / 2, 298, 62);
  slab(ctx, tone(blue, -0.55), left - 2, 208, wide + 4, 90);
  for (let i = 0; i < wide / 8; i++) {
    const x = left + i * 8;
    const c = i > 9 ? tone(blue, -0.24) : i % 3 === 1 ? tone(blue, 0.1) : blue;
    slab(ctx, c, x, 208, 8, 90);
    slab(ctx, tone(c, 0.3), x, 208, 2, 90);
    slab(ctx, tone(blue, -0.42), x + 7, 208, 1.6, 90);
    dot(ctx, tone(blue, -0.5), x + 3, 273);
    dot(ctx, tone(blue, -0.5), x + 3, 290);
    // Grain, and paint the salt has had.
    if (i % 2) slab(ctx, tone(c, -0.2), x + 3, 276 + (i % 3) * 4, 2, 8);
    if (i % 4 === 2) slab(ctx, '#b79a78', x + 2, 284, 4, 8);
  }
  slab(ctx, SHADE, left, 212, wide, 4);
  slab(ctx, '#17323f', left + 4, 214, wide - 8, 54);
  slab(ctx, '#f1e6cf', left + 6, 216, wide - 12, 2);
  slab(ctx, '#cbbda2', left + 6, 216, 2, 50);
  slab(ctx, '#cbbda2', right - 8, 216, 2, 50);
  // Nobody in. A lamp, and a kettle that is always nearly there.
  slab(ctx, '#324c5a', left + 8, top, wide - 16, sill - top);
  slab(ctx, '#46626e', left + 8, top, wide - 16, 18);
  slab(ctx, '#5f4a44', left + 8, 256, wide - 16, 8);
  slab(ctx, '#8d6b4c', left + 8, 256, wide - 16, 2);
  slab(ctx, '#5a3a28', left + 48, top, 2, 6);
  poly(ctx, '#a83a38', left + 39, top + 12, left + 44, top + 5, left + 54, top + 5, left + 59, top + 12);
  slab(ctx, '#e8b548', left + 43, top + 12, 12, 2);
  oval(ctx, '#2a2436', left + 24, 250, 9, 7);
  oval(ctx, '#8d9aa4', left + 24, 250, 7, 5);
  slab(ctx, '#d3dcdc', left + 18, 246, 6, 2);
  stroke(ctx, '#2a2436', 2, left + 17, 243, left + 24, 238, left + 31, 243);
  stroke(ctx, '#8d9aa4', 2, left + 31, 251, left + 37, 245);
  poly(ctx, 'rgba(190,226,230,0.24)', left + 50, top, left + 68, top, left + 40, sill, left + 22, sill);
  slab(ctx, '#fbf4e0', left, sill, wide, 2);
  slab(ctx, '#b9a88c', left, sill + 2, wide, 3);
  slab(ctx, SHADE, left + 2, sill + 5, wide, 3);
  slab(ctx, SHADE, right - 24, 274, 16, 20);
  slab(ctx, '#f7edd4', right - 26, 272, 16, 20);
  for (let i = 0; i < 4; i++) slab(ctx, i ? '#8a6a5c' : '#c9453d', right - 24, 275 + i * 4, [12, 10, 12, 6][i], 1);
  slab(ctx, tone(blue, -0.6), left - 2, 294, wide + 4, 4);
  // The awning.
  for (let i = 0; i < 11; i++) {
    const c = i % 2 ? '#f7edd4' : '#c9453d';
    poly(ctx, c, left - 10 + i * 10.6, 210, left + 1 + i * 8.6, 194, left + 9.6 + i * 8.6, 194, left + 0.6 + i * 10.6, 210);
    slab(ctx, tone(c, -0.2), left - 10 + i * 10.6, 208, 10.6, 5);
    slab(ctx, tone(c, -0.2), left - 8 + i * 10.6, 213, 6, 2);
  }
  slab(ctx, '#ffffff', left + 1, 193, wide - 1, 1);
  const board = left + wide / 2 - 18;
  slab(ctx, '#4e2430', board, 178, 36, 18);
  slab(ctx, '#f7edd4', board + 2, 180, 32, 14);
  slab(ctx, '#ffffff', board + 2, 180, 32, 2);
  picture(ctx, POUND, { k: '#7a2436' }, board + 12, 181);
}

/** Luggage that has been waiting since the last ferry but one. */
function luggage(ctx: Ctx): void {
  ctx.save();
  ctx.translate(24, 0);
  under(ctx, 1398, 300, 34);
  for (const [x, y, w, h, c] of [[1372, 300, 30, 22, '#96603c'], [1404, 300, 24, 28, '#4f735c'], [1376, 278, 22, 14, '#b05a44']] as const) {
    slab(ctx, '#33241c', x + w * 0.34, y - h - 5, w * 0.34, 5);
    slab(ctx, '#d9ccb0', x + w * 0.34 + 2, y - h - 3, w * 0.34 - 4, 3);
    slab(ctx, tone(c, -0.5), x - 1, y - h - 1, w + 2, h + 1);
    slab(ctx, c, x, y - h, w, h - 1);
    slab(ctx, tone(c, 0.38), x, y - h, w, 2);
    slab(ctx, tone(c, 0.2), x, y - h, 2, h - 1);
    slab(ctx, tone(c, -0.24), x + w - 6, y - h + 2, 6, h - 3);
    for (const dx of [0.2, 0.68]) {
      slab(ctx, '#4e3430', x + w * dx, y - h, 4, h - 1);
      dot(ctx, '#e8b548', x + w * dx, y - h + 6, 2, 1);
    }
    for (const [dx, dy] of [[0, 0], [w - 4, 0], [0, h - 5], [w - 4, h - 5]]) slab(ctx, tone(c, -0.36), x + dx, y - h + dy, 4, 4);
  }
  slab(ctx, '#5a8ab0', 1384, 286, 8, 6);
  dot(ctx, '#f7edd4', 1386, 288, 2);
  slab(ctx, '#f7edd4', 1414, 284, 6, 8);
  dot(ctx, '#c9453d', 1416, 286);
  ctx.restore();
}

/** Nets in a heap, crates, and the fish that got into them for somebody else. */
function catches(ctx: Ctx): void {
  under(ctx, 1562, 302, 54);
  poly(ctx, '#2f5e66', 1518, 302, 1526, 292, 1544, 286, 1566, 283, 1584, 289, 1596, 302);
  poly(ctx, '#4b8a88', 1520, 300, 1528, 291, 1546, 285, 1562, 283, 1570, 290, 1560, 300);
  for (let i = 0; i < 6; i++) stroke(ctx, i % 2 ? '#7fb5a8' : '#2a4f5c', 1, 1522 + i * 12, 300, 1530 + i * 10, 290 - (i % 3) * 2, 1544 + i * 8, 286 + i);
  for (let i = 0; i < 4; i++) stroke(ctx, '#7fb5a8', 1, 1526 + i * 14, 292, 1540 + i * 14, 300);
  for (const [x, y] of [[1522, 296], [1540, 286], [1562, 281], [1582, 290], [1592, 298]]) {
    oval(ctx, '#a5523f', x, y, 3);
    dot(ctx, '#f0a057', x - 2, y - 2);
  }
  for (const [x, y] of [[1604, 302], [1636, 302], [1619, 284]]) {
    const c = '#4a82a4';
    for (let i = 0; i < 4; i++) picture(ctx, i % 2 ? '.sSs.t SSSSt. .sss.t' : 't.sSs. .tSSkS t.sss.', { s: '#8fa9b8', S: '#dfeaea', t: '#6d8a9c', k: '#33303a' }, x + 1 + i * 6, y - 22 + (i % 2) * 2);
    slab(ctx, tone(c, -0.5), x - 1, y - 17, 31, 18);
    for (let r = 0; r < 3; r++) {
      slab(ctx, c, x, y - 16 + r * 6, 28, 4);
      slab(ctx, tone(c, 0.36), x, y - 16 + r * 6, 28, 1.6);
      slab(ctx, tone(c, -0.22), x + 22, y - 16 + r * 6, 6, 4);
    }
    for (const dx of [0, 24]) slab(ctx, tone(c, dx ? -0.3 : 0.14), x + dx, y - 16, 4, 16);
  }
}

/** Tomatoes, which have come further than he has. */
function tomatoes(ctx: Ctx): void {
  under(ctx, 452, 300, 36);
  for (const [x, y] of [[422, 299], [454, 300]]) {
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 5 - r; i++) {
        const [tx, ty] = [x + 1 + i * 6 + r * 3, y - 22 - r * 5];
        slab(ctx, '#8f2434', tx, ty, 7, 7, 2);
        slab(ctx, '#cf3d32', tx, ty, 6, 6, 1);
        dot(ctx, '#f7947a', tx + 1, ty + 1);
        if ((i + r) % 2) {
          dot(ctx, '#4f8a4a', tx + 2, ty - 1);
          dot(ctx, '#8fc365', tx + 4, ty - 2);
        }
      }
    }
    slab(ctx, '#5c3b2a', x - 2, y - 17, 30, 17);
    for (let r = 0; r < 3; r++) {
      const c = ['#c49a62', '#b98a54', '#a97b48'][r];
      slab(ctx, c, x - 2, y - 17 + r * 6, 30, 4);
      slab(ctx, tone(c, 0.36), x - 2, y - 17 + r * 6, 30, 1.6);
      slab(ctx, tone(c, -0.2), x + 6 + r * 5, y - 14 + r * 6, 8, 1);
    }
    for (const dx of [-2, 24]) {
      slab(ctx, dx < 0 ? '#d6ae76' : '#8a6238', x + dx, y - 17, 4, 17);
      for (const dy of [-15, -9, -3]) dot(ctx, '#4e3430', x + dx + 1, y + dy);
    }
  }
  slab(ctx, '#7a5638', 450, 268, 2, 10);
  slab(ctx, SHADE, 440, 256, 24, 16);
  slab(ctx, '#f7edd4', 438, 254, 24, 16);
  slab(ctx, '#ffffff', 438, 254, 24, 2);
  words(ctx, '1p', 450.5, 267, 7.5, '#7a2436');
}

/** His best friend, and the rope they share. */
function bollard(ctx: Ctx): void {
  const iron = '#39404c';
  const rope = [1082, 284, 1102, 279, 1120, 268, 1138, 246, 1152, 222, 1164, 200];
  stroke(ctx, SHADE, 2, 1082, 298, 1110, 292, 1132, 262);
  stroke(ctx, '#7d6844', 4, ...rope.map((v, i) => (i % 2 ? v + 1 : v)));
  stroke(ctx, '#d6bd84', 2, ...rope.map((v, i) => (i % 2 ? v - 1 : v)));
  ctx.save();
  ctx.translate(16, 0);
  under(ctx, 1058, 299, 18);
  slab(ctx, '#1e1a2a', 1045, 270, 22, 29, 3);
  slab(ctx, iron, 1047, 272, 18, 26, 2);
  slab(ctx, '#66717f', 1049, 274, 4, 22);
  slab(ctx, '#1e1a2a', 1041, 264, 30, 11, 5);
  slab(ctx, iron, 1043, 265, 26, 8, 4);
  slab(ctx, '#8d9aa4', 1046, 266, 12, 2);
  for (const y of [279, 284, 289]) {
    slab(ctx, '#7d6844', 1044, y, 24, 5, 2);
    slab(ctx, '#d6bd84', 1044, y, 20, 3, 1);
    for (let x = 1048; x < 1064; x += 6) dot(ctx, '#a48d58', x, y + 1);
  }
  slab(ctx, '#7a4a34', 1048, 296, 6, 2);
  ctx.restore();
}

/** Setts, laid by somebody paid by the stone: smaller and closer the farther off, and worn smooth where everybody walks. */
function setts(ctx: Ctx): void {
  const stone = '#bcac92';
  let y = 256;
  [2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 5, 5, 6, 6].forEach((n, r) => {
    const near = r / 13;
    const bed = tone(stone, 0.1 - near * 0.36);
    slab(ctx, bed, 0, y, WIDE, n * 2);
    for (let i = 0, x = -((r * 11) % 16); x < WIDE; i++) {
      const long = (Math.round(n * 1.15) + 1 + Math.floor(hash01(i + r * 61, 13) * n * 0.7)) * 2;
      // Lighter and darker ones lie together, where a cart went or a puddle stands.
      const patch = Math.sin(x * 0.013 + r * 0.5) + Math.sin(x * 0.031 - r * 0.8 + 2);
      const k = patch * 0.4 + hash01(i + r * 61, 17);
      const face = k > 1.15 ? 0.3 : k < 0.02 ? -0.02 : 0.2;
      if (Math.abs(patch) > 0.36 || k > 0.8) {
        const c = tone(stone, face - near * 0.36);
        const high = n * 2 - 2;
        slab(ctx, tone(stone, -0.06 - near * 0.38), x + 2, y + high, long, 2);
        // Rounded by a couple of hundred years of feet.
        if (n < 4) slab(ctx, c, x, y, long, high);
        else {
          slab(ctx, tone(stone, -0.02 - near * 0.38), x, y + 2, long + 2, high - 2);
          slab(ctx, c, x + 2, y, long - 4, high);
          slab(ctx, c, x, y + 2, long, high - 4);
        }
        if (n > 2 && k > 0.7) slab(ctx, tone(stone, face + 0.14 - near * 0.36), x + 2, y, long - 4, 2);
      }
      x += long + 2;
    }
    y += n * 2;
  });
}

/** The wall along the water, with its rings, its weed and its opinion of the ferry. */
function quay(ctx: Ctx): void {
  const stone = '#837a80';
  masonry(ctx, stone, 0, 236, WIDE, 20, 91, 10, 0.8);
  slab(ctx, '#b3a896', 0, 230, WIDE, 6);
  slab(ctx, '#d3c8b0', 0, 230, WIDE, 2);
  slab(ctx, '#5e5464', 0, 236, WIDE, 2);
  for (let x = 20; x < WIDE; x += 46) slab(ctx, '#7c7078', x, 231, 2, 5);
  for (let i = 0; i < WIDE / 90; i++) {
    const x = 770 + i * 74 + hash01(i, 9) * 30;
    if (x > WIDE) break;
    slab(ctx, '#5b7a50', x, 238, 8, 4);
    slab(ctx, '#4a6848', x + 2, 242, 4, 6);
    dot(ctx, '#8aa865', x, 238, 2);
  }
  slab(ctx, SHADE, 0, 254, WIDE, 4);
  for (const x of [900, 1000, 1390, 1520, 1640]) {
    slab(ctx, '#2d3338', x - 1, 240, 4, 4);
    oval(ctx, '#2d3338', x + 1, 248, 5);
    oval(ctx, '#66717f', x, 247, 4);
    oval(ctx, stone, x + 1, 248, 2.6);
  }
}

export const LAMPS = [768, 1016, 1478] as const;

const FISH = `
  ...bbbb...b
  .bbbbbbb.bb
  bwbbbbbbbb.
  .bbbbbbb.bb
  ...bbbb...b`;
/** What he has caught since he sat down, chalked up where all can see it. */
export function tally(ctx: Ctx, n: number): void {
  const [x, y] = [854, 206];
  for (const dx of [-14, 12]) slab(ctx, '#4a3530', x + dx, y + 26, 3, 34);
  slab(ctx, '#3a2830', x - 20, y, 42, 28);
  slab(ctx, '#9a7048', x - 18, y + 2, 38, 24);
  slab(ctx, '#d6ab6c', x - 18, y + 2, 38, 2);
  slab(ctx, '#2f4a48', x - 14, y + 6, 30, 16);
  slab(ctx, '#223634', x - 14, y + 6, 30, 2);
  picture(ctx, FISH, { b: '#e6eee6', w: '#2f4a48' }, x - 12, y + 10);
  words(ctx, String(n), x + 13, y + 20, 9, n ? '#ffe08a' : '#e6eee6');
}

/** The way back to the beach. */
function waymark(ctx: Ctx): void {
  under(ctx, 28, 338, 12);
  slab(ctx, '#4e3430', 24, 262, 7, 77);
  slab(ctx, '#9a7048', 24, 262, 2, 77);
  slab(ctx, '#7a5638', 26, 262, 3, 77);
  poly(ctx, '#4e3430', 53, 243, 12, 243, 0, 256, 12, 269, 53, 269);
  poly(ctx, '#b07e48', 51, 245, 13, 245, 3, 256, 13, 267, 51, 267);
  poly(ctx, '#d6ab6c', 51, 245, 13, 245, 11, 248, 51, 248);
  slab(ctx, '#8a5c36', 8, 256, 43, 1.6);
  slab(ctx, '#8a5c36', 38, 250, 9, 1.6);
  oval(ctx, '#ffd76e', 20, 254, 4);
  dot(ctx, '#fff4c4', 17, 251);
  for (const [x, y] of [[28, 260], [32, 258], [36, 260], [40, 258], [44, 260]]) dot(ctx, '#f7f3e4', x, y, 2);
  for (const y of [248, 262]) dot(ctx, '#4e3430', 25, y);
  tuft(ctx, 30, 340, 7, 4);
}

function corner(ctx: Ctx): void {
  front(ctx, 594, 296, 66, 116, { wall: '#bcd3cd', roof: '#a5523f', seed: 47, rows: 3, cols: 2, shutters: '#5f7f52', chimney: true });
  front(ctx, 712, 296, 56, 98, { wall: '#e8ca8a', roof: '#a5523f', seed: 59, rows: 2, cols: 2, door: '#4f6f96', shutters: '#a5523f' });
}

/** The light, and what it stands on. */
function mole(ctx: Ctx): void {
  lighthouse(ctx, 865, 178, 0.88);
  masonry(ctx, '#a39889', 846, 184, 120, 9, 44, 6, 0.8);
  slab(ctx, '#d3c8b0', 844, 181, 124, 3);
  slab(ctx, 'rgba(30,60,90,0.35)', 848, 193, 120, 3);
  for (const x of [900, 930, 958]) rock(ctx, x, 194, 18, 7, x, '#b3a89c', '#7d7480');
}

/** A post for the gull, who has made it his own. */
function perch(ctx: Ctx): void {
  slab(ctx, '#4a3530', 1112, 212, 9, 48);
  slab(ctx, '#85705a', 1113, 213, 6, 47);
  slab(ctx, '#b39a78', 1113, 213, 2, 47);
  slab(ctx, '#f1ead9', 1112, 212, 9, 3);
  dot(ctx, '#f1ead9', 1114, 215, 1, 3);
  slab(ctx, SHADE, 1114, 258, 18, 3);
}

export function harbour(ctx: Ctx): void {
  hill(ctx);
  manor(ctx, 120, 48, true);
  town(ctx, 0, 860, 226, 5, 7);
  steeple(ctx);
  // Where the town stops and the water has a go at it.
  for (const [x, w, h] of [[784, 30, 12], [812, 26, 8], [836, 34, 13], [862, 26, 8], [882, 18, 5]]) rock(ctx, x, 232, w, h, x, '#a99f96', '#7d7480');
  mole(ctx);
  ferry(ctx);
  quay(ctx);
  setts(ctx);

  shop(ctx);
  pubFront(ctx);
  donkeySign(ctx);
  steps(ctx);
  corner(ctx);
  // What the fronts throw on the stones before them, and round the last corner.
  for (const [x, w] of [[78, 184], [292, 300], [594, 66], [712, 56]]) slab(ctx, SHADE, x, 296, w + 6, 4);
  poly(ctx, SHADE, 768, 296, 768, 262, 784, 296);
  for (const x of [80, 266, 284, 496, 660, 710, 770]) tuft(ctx, x, 300, 6, x);
  poster(ctx);
  phoneBox(ctx);
  tomatoes(ctx);
  pots(ctx);
  bollard(ctx);
  perch(ctx);
  fares(ctx);
  booth(ctx);
  luggage(ctx);
  for (const x of LAMPS) lamp(ctx, x, 300);
  tally(ctx, 0);
  catches(ctx);
  waymark(ctx);
}

/** The same for the fog, which leaves out the stones and the water. */
export const harbourShapes: Shapes = {
  back: [
    ['far', ctx => {
      hill(ctx);
      // The foot of it, down to the street, for between one house and the next.
      slab(ctx, '#5d9153', 0, 228, 790, 72);
      manor(ctx, 120, 48, true);
      town(ctx, 0, 860, 226, 5, 7);
      steeple(ctx);
    }],
    ['mid', ctx => {
      quay(ctx);
      for (const draw of [shop, pubFront, donkeySign, steps, corner]) draw(ctx);
    }],
    ['near', ctx => {
      for (const draw of [phoneBox, tomatoes, pots, bollard, luggage, catches, waymark]) draw(ctx);
      for (const x of LAMPS) lamp(ctx, x, 300);
      tally(ctx, 0);
    }]
  ],
  lost: [['far', mole], ['mid', ferry], ['near', ctx => [perch, fares, booth].forEach(draw => draw(ctx))]]
};

/** One of the small boats, each with an opinion about the water, its feet on the waterline. `flag` is how far the wind has its pennant. */
export function boat(ctx: Ctx, color: string, flag: number): void {
  const [lit, dark] = [tone(color, 0.32), tone(color, -0.34)];
  slab(ctx, 'rgba(20,50,80,0.35)', -24, 8, 48, 2);
  poly(ctx, color, -32, -7, 32, -9, 24, 8, -22, 8);
  poly(ctx, dark, -25, 3, 27, 2, 24, 8, -22, 8);
  poly(ctx, lit, -30, -3, 31, -5, 30, -2, -29, 0);
  poly(ctx, '#f1e7d0', -32, -7, 32, -9, 32, -5, -31, -3);
  slab(ctx, '#ffffff', -32, -8, 40, 2);
  slab(ctx, '#bcae94', -12, -21, 20, 14);
  slab(ctx, '#f1e7d0', -12, -21, 14, 14);
  slab(ctx, tone(color, -0.1), -14, -23, 24, 3);
  slab(ctx, lit, -14, -23, 16, 1);
  slab(ctx, '#35566c', -9, -17, 8, 6);
  dot(ctx, '#a9d0d8', -9, -17, 2);
  slab(ctx, '#35566c', 3, -17, 3, 6);
  slab(ctx, '#5c3b2a', 12, -45, 3, 38);
  slab(ctx, '#a97b48', 12, -45, 1, 38);
  stroke(ctx, 'rgba(60,50,70,0.6)', 1, 13, -44, 30, -9);
  stroke(ctx, 'rgba(60,50,70,0.6)', 1, 13, -44, -10, -23);
  poly(ctx, color, 14, -46, 24 + flag, -42, 14, -39);
  // A tyre, for when the quay comes too near.
  for (const x of [-16, 16]) {
    oval(ctx, '#2a2436', x, 0, 4);
    oval(ctx, color, x, 0, 1.6);
  }
}

/** A rail, a coil of rope and the top of somebody's boat. */
export function harbourNear(ctx: Ctx, wide: number): void {
  for (const f of [0.46, 0.8]) {
    const x = Math.round((wide * f) / 2) * 2;
    for (const dx of [0, 74]) {
      slab(ctx, '#1e1826', x + dx, H - 28, 8, 30, [2, 2, 0, 0]);
      slab(ctx, '#4a4658', x + dx + 2, H - 26, 2, 28);
      slab(ctx, '#1e1826', x + dx - 2, H - 32, 12, 6, 2);
      slab(ctx, '#66627a', x + dx, H - 31, 5, 2);
    }
    for (let i = 0; i < 9; i++) {
      const k = i / 8;
      const y = H - 22 + Math.sin(k * Math.PI) * 12;
      slab(ctx, '#1e1826', x + 6 + k * 62, y, 8, i % 2 ? 3 : 6, 2);
      if (i % 2 === 0) dot(ctx, '#57536a', x + 8 + k * 62, y);
    }
  }
  for (const f of [0.05, 0.62]) {
    const x = Math.round((wide * f) / 2) * 2;
    for (let i = 0; i < 4; i++) {
      oval(ctx, '#463630', x, H + 5 - i * 5, 36 - i * 3, 7);
      oval(ctx, '#8f7748', x, H + 3 - i * 5, 35 - i * 3, 6);
      oval(ctx, '#b89c62', x - 5, H + 1 - i * 5, 26 - i * 3, 4);
      for (let q = -2; q <= 2; q++) dot(ctx, '#6d5838', x + q * 12 + i * 3, H + 5 - i * 5 - Math.abs(q));
    }
    oval(ctx, '#463630', x, H - 13, 14, 3);
  }
  // Upside down, which is how it leaks least.
  const x = Math.round(wide * 0.125) * 2;
  poly(ctx, '#2a2436', x - 62, H + 4, x - 50, H - 12, x - 20, H - 21, x + 30, H - 21, x + 58, H - 12, x + 70, H + 4);
  poly(ctx, '#3f5f74', x - 58, H + 4, x - 48, H - 11, x - 20, H - 19, x + 30, H - 19, x + 56, H - 11, x + 66, H + 4);
  poly(ctx, '#7097a4', x - 52, H - 6, x - 48, H - 11, x - 20, H - 19, x + 30, H - 19, x + 40, H - 16, x - 16, H - 15);
  stroke(ctx, '#2f4860', 1, x - 54, H - 2, x - 18, H - 11, x + 30, H - 11, x + 62, H - 2);
  slab(ctx, '#2a2436', x - 24, H - 24, 60, 5);
  slab(ctx, '#8d6b4c', x - 22, H - 23, 48, 2);
}

