/**
 * Gordon and Remei, who were asked to look after some whisky. Made the way the
 * others are, a head and a trunk that are pictures and joints for the rest,
 * with a pair of wings that are a fan of feathers, so that they can be shut,
 * open, or on the way from one to the other in no order at all.
 */
import { hash01 } from '../engine';
import type { Ctx } from './brush';
import { ramp, rgb, Sheet, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
import type { LineKey } from './lines/en';
import { arm as limb, crease, facet, hand as palmed, shank, tonesOf, type Grip } from './limbs';
import { glow, inked, oval, poly, slab, stroke } from './pixels';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import { mix, picture } from './tones';

export type Angel = 'gordon' | 'remei';
export type Attitude =
  | 'sits' | 'head' | 'shout' | 'drinks' | 'point' | 'palm' | 'two' | 'feels' | 'shame' | 'bless' | 'shush' | 'offers' | 'emptied' | 'offered' | 'wakes'
  | 'cross0' | 'cross1' | 'cross2' | 'cross3';

/*
 * H h D  what there is of his hair    S s d n  skin    r  where a halo was for a very long time
 * b      brows    l  heavy lids       w k  his eyes    u  what is under them    p  cheeks    t  Tuesday's beard    m  mouth
 */
const GORDON_HEAD = `
  .....SSSSSSS......
  ...SSSSSSSSSSs....
  ..SSSSSSSSSSSSs...
  .rrrrSSSSSSSrrrr..
  .hSrrrrrrrrrrrSs..
  hHhSSSrrrrrSSSSS..
  HhhDSbbbSSSbbbSs..
  hhDhSSSSSSSSSSSS..
  .hDsllllSSllllSS..
  sSsSwwkkSSwwkkSnn.
  dsdSSuuuSSSuuuSnnn
  .ddpSSuuSSSSuuSnnn
  .ddpppSSSSSSSSSnn.
  ..dtppSSSSSSSppS..
  ..dttttttttttttt..
  ...dttttmmmmmtt...
  ...ddtttttttttt...
  .....ddtttttt.....`;
const GORDON_OPEN: Record<1 | 2, string> = {
  1: `
  ...dttttMMMMMtt...
  ...ddttttTTTttt...
  .....ddtttttt.....`,
  2: `
  ...dtttMEEEEMtt...
  ...ddttMMMMMMtt...
  .....ddtMTTTt.....`
};
const GORDON_TRUNK = `
  ........ddsss.........
  .....SSxddsssxss......
  ...SSSsxdddddXssss....
  ..SSSsxxxddddxXsssd...
  .SSSsxxxxxxxxxXXsdd...
  .SSssxxxxxxxxxxXXsdd..
  .SssxxxxxxxxxxxXXXdd..
  .ssxxxxxxxxxxxxXXXXd..
  .sxxxxxxxxxxxxxXXXXX..
  .xxxxxxxxxxxxxxXXXXXX.
  .xxxxxxxxxxxxxxXXXXXX.
  .VVVVVVVVVVVVVVvvvvvv.
  ..SSSSSSSSSSossssssdd.
  ..sSSSSSSSSSosssssddd.
  ...ddddddddddddddddd..
  ...JJjJJJjJJJjjJjjJjj.`;
/** A vest made mostly of holes, which is what keeps one warm. */
const knitted = (rows: string[]): string[] => rows.map((row, j) => [...row].map((c, i) => {
  if (c !== 'x' && c !== 'X') return c;
  // It hangs over what he keeps under it.
  const string = i % 3 === 1 || (j + (i > 4 && i < 15 ? 0 : 1)) % 3 === 0;
  return c === 'x' ? (string ? 'V' : 's') : string ? 'v' : 'd';
}).join(''));

/*
 * H h D  a nest    e E  what somebody has laid in it    Y y  her halo, up out of the way, like sunglasses
 * the rest as in him
 */
const REMEI_HEAD = `
  .....ooooooooooo.....
  ...oo...........oo...
  ..yYy...........yYy..
  ....yYYYYYYYYYYYy....
  .....................
  ....HH......hh.......
  ..HHHhh..HHhhD.......
  ...HHHhhhhhhhhee.....
  .HHhhhhhDhhhheEEe....
  HHhhhDDhhhhhheEEehh..
  .HhhDDhhhhHHhhheehhD.
  .HhDhhhHHHhhhhDDhhDDD
  HHhhDhhhHHhhhhhDhhhD.
  .hhhDhhHHhhhhhDDhhhD.
  .hhDDhhhhhhDhhhDDhhDD
  .hDhhhDhhhDDDhhhDhhD.
  HHhhDhDSSSSSSSDhDhhD.
  .hhDhDSbbSSSSbbDDhhDD
  ..hhDDSSSSSSSSSSDhDD.
  ..hhDsSllllSSllllDhD.
  .HHDdsSwwkkSSwwkkSDD.
  .hhhddSSuuuSSSuuuSn..
  ....ddSSSuuSSSSuSnn..
  .....ddSSSSSSSSSnnn..
  .....ddpSSSSSSSSnn...
  ......dspSSSmmmmS....
  ......ddsSSSSSSS.....
  ........ddsSSSs......`;
const REMEI_OPEN: Record<1 | 2, string> = {
  1: `
  ......dspSSMMMMSS....
  ......ddsSSSTTSS.....
  ........ddsSSSs......`,
  2: `
  ......dspSMEEEEMS....
  ......ddsSMMMMMS.....
  ........ddsTTTs......`
};
const REMEI_TRUNK = `
  .....ddss......
  ....ddddss.....
  ..LLLdddsLLL...
  .LLNLLdLLNnqq..
  LLNNNnLLnnnnqq.
  LNNNNnnNnnnnqq.
  LNNNnnnNnnnqqq.
  .NNNnnnNnnnqqq.
  .LNNnnnNNnnqq..
  .LNNqnnNNnqqq..
  .LNNqnnNNnqnq..
  .LNNqnNNNnqnqq.
  LNNNqnNNNnqnqq.
  LNNqnnNNnnqnqqq
  LNNqnnNNnqnnqqq
  LNNqnnNNnqnnqqq`;
const paints = (c: Record<string, string>): Record<string, Paint> => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, rgb(v)]));
const GORDON_PAINT = paints({
  H: '#d98a56', h: '#b0663c', D: '#74402c', S: '#f3bd98', s: '#dd9c7a', d: '#b06e58', n: '#ffa890', r: '#ffe9d0', b: '#8a4c30', l: '#cf8f74', w: '#fff2ea', k: '#2a1c30', u: '#a87488', p: '#ec8a74', t: '#c69a88', m: '#7c4040', M: '#5c1828', T: '#d66262', E: '#faf4e8',
  V: '#fffaf0', v: '#cfc6d2', o: '#a86250', J: '#8fb0cc', j: '#f3ecdc'
});
const REMEI_PAINT = paints({
  H: '#b9a7a8', h: '#8c7680', D: '#5a4858', e: '#cfe4ea', E: '#93b4c4', Y: '#fff0a0', y: '#e8b440', o: '#a8742c', S: '#f6d6c2', s: '#deb09e', d: '#b0808a', n: '#ffc0ae', b: '#6a5260', l: '#d0a0a2', w: '#fff8f4', k: '#2a1c30', u: '#a884a8', p: '#eab0a4', m: '#96505a', M: '#5c1828', T: '#d66262',
  L: '#fffaf0', N: '#cfe0ea', q: '#7d92b4'
});
/** Her nightdress and her nose have a letter in common, and so have her teeth and the egg. */
const REMEI_GOWN = { ...REMEI_PAINT, n: rgb('#a9c0d6') };
const REMEI_MOUTH = { ...REMEI_PAINT, E: rgb('#faf4e8') };

const BOTTLE = `
  .cc..
  .cc..
  .gG..
  .gG..
  hggG.
  hgggG
  wwwwW
  wrrwW
  wwwwW
  hgggG
  hgggG
  .GGG.`;
const BOTTLE_PAINT = paints({ c: '#d9a066', g: '#5f9a5c', G: '#35663f', h: '#a8d490', w: '#f6ead0', W: '#cdb796', r: '#a83a4c' });
const HOT = `
  ....kk....
  ...kccK...
  ....ccK...
  ..ppppqq..
  .pPpppppq.
  .ppqpqpqQ.
  .pPqpqpqQ.
  .ppqpqpqQ.
  .pPqpqpqQ.
  .ppqpqpqQ.
  .pPpppppQ.
  ..qqqqQQ..`;
const HOT_PAINT = paints({ k: '#5a3a4a', K: '#3a2434', c: '#f3ecdc', p: '#e8707a', P: '#ffb0ac', q: '#bf4860', Q: '#8a2f4a' });
/** As small as a glass can be and still be called one. */
export const DRAM = ['h.g', 'hwg', 'aAb', '.b.'];
export const DRAM_PAINT = { h: '#ffffff', g: '#b4ccd6', w: '#e4f0f0', a: '#ffd47a', A: '#e89a34', b: '#a8602c' };

type Reach = readonly [elbowX: number, elbowY: number, x: number, y: number, hand?: 'flat' | 'fist' | 'open' | 'point' | 'two'];
type Mien = 'plain' | 'pained' | 'wide' | 'meek' | 'glad';
interface Pose { near: Reach; far: Reach; head?: readonly [number, number]; mien?: Mien; /** Which hand has the bottle, his or anybody's. */ bottle?: 'near' | 'far'; wings?: number }
export const POSES: Readonly<Record<Attitude, Pose>> = {
  sits: { near: [-5, 6, 3, 9, 'flat'], far: [6, 6, 11, 2, 'fist'], bottle: 'far' },
  // Both hands, in case it comes off.
  head: { near: [-7, -2, -4, -11, 'flat'], far: [7, -2, 5, -11, 'flat'], head: [0, 2], mien: 'pained' },
  shout: { near: [-7, -2, -11, -9, 'open'], far: [6, -3, 11, -10, 'open'], head: [0, -1], mien: 'wide', wings: 0.7 },
  drinks: { near: [-2, 6, 4, 10, 'flat'], far: [8, 2, 8, -5, 'fist'], head: [-2, 0], mien: 'pained' },
  point: { near: [9, 4, 20, 1, 'point'], far: [2, 6, 2, 10, 'fist'], bottle: 'far' },
  palm: { near: [-6, 4, -11, -1, 'open'], far: [6, 4, 12, -1, 'open'], head: [0, 1], mien: 'meek' },
  two: { near: [9, 6, 18, -2, 'two'], far: [6, 6, 11, 2, 'fist'], bottle: 'far' },
  feels: { near: [-7, -6, 2, -19, 'flat'], far: [6, 6, 11, 2, 'fist'], head: [0, 1], mien: 'meek', bottle: 'far' },
  shame: { near: [1, 6, 6, 10, 'point'], far: [4, 6, 3, 10, 'point'], head: [1, 2], mien: 'meek' },
  bless: { near: [9, 5, 18, -6, 'two'], far: [6, 6, 11, 2, 'fist'], mien: 'glad', bottle: 'far', wings: 0.35 },
  shush: { near: [9, 7, 16, 0, 'point'], far: [6, 6, 11, 2, 'fist'], head: [0, 1], bottle: 'far' },
  offers: { near: [9, 6, 19, 3, 'fist'], far: [4, 6, 6, 9, 'flat'], head: [2, 1], mien: 'glad' },
  emptied: { near: [9, 6, 19, 3, 'fist'], far: [4, 6, 6, 9, 'flat'], head: [2, 1], mien: 'glad' },
  offered: { near: [9, 6, 19, 3, 'fist'], far: [4, 6, 6, 9, 'flat'], head: [2, 2], mien: 'glad' },
  wakes: { near: [-6, -2, -5, -11, 'fist'], far: [8, 1, 12, -6, 'open'], head: [0, 0], mien: 'pained', wings: 1 },
  // One hand does it, and the other goes on holding whatever it has. His is the one with the bottle in it.
  cross0: { near: [-3, 1, 4, -11, 'flat'], far: [3, 5, 7, 9, 'flat'], mien: 'meek', bottle: 'near' },
  cross1: { near: [-3, 6, 5, 4, 'flat'], far: [3, 5, 7, 9, 'flat'], mien: 'meek', bottle: 'near' },
  cross2: { near: [-6, 6, 0, 0, 'flat'], far: [3, 5, 7, 9, 'flat'], mien: 'meek', bottle: 'near' },
  cross3: { near: [2, 6, 11, 0, 'flat'], far: [3, 5, 7, 9, 'flat'], mien: 'meek', bottle: 'near' }
};

const FEATHER: Ramp = [rgb('#ffffff'), rgb('#e4dce8'), rgb('#a597b8')];
const FAR_FEATHER: Ramp = [rgb('#d6cddc'), rgb('#b7aac4'), rgb('#7e6f98')];
/** One feather: straight to near its end, and then a point; dark on the side that lies under the next. */
function quill(sheet: Sheet, c: Ramp, x: number, y: number, a: number, long: number, wide: number, side: 1 | -1): void {
  const [ux, uy] = [side * Math.cos(a), Math.sin(a)];
  const at = (k: number, w: number) => [Math.round(x + ux * long * k + uy * w), Math.round(y + uy * long * k - ux * w)];
  const h = wide / 2;
  sheet.next();
  facet(sheet, c[1], ...at(0, -h), ...at(0.8, -h), ...at(1, 0), ...at(0.86, h), ...at(0, h));
  // The light is to the left of all of them, whichever way they point.
  const lit = uy > 0.4 ? -1 : side;
  facet(sheet, c[2], ...at(0, lit * -h), ...at(0.8, lit * -h), ...at(0.98, 0), ...at(0.6, lit * -h + lit * 1.6), ...at(0, lit * -h + lit * 1.6));
  facet(sheet, c[0], ...at(0, lit * h), ...at(0.8, lit * h), ...at(0.7, lit * (h - 2)), ...at(0, lit * (h - 2)));
}
/** One wing out of a shoulder: a bent arm, and feathers all the way along it, one of them always pointing somewhere else. */
function wing(sheet: Sheet, side: 1 | -1, x: number, y: number, open: number, seed: number): void {
  const c = side > 0 ? FAR_FEATHER : FEATHER;
  sheet.modelled = true;
  const to = (a: number, b: number) => a + (b - a) * open;
  const [ex, ey] = [x + side * to(8, 12), y - to(5, 13)];
  const [tx, ty] = [x + side * to(12, 24), y - to(1, 17)];
  const on = (k: number): readonly [number, number] => (k < 0.5 ? [x + (ex - x) * k * 2, y + (ey - y) * k * 2] : [ex + (tx - ex) * (k * 2 - 1), ey + (ty - ey) * (k * 2 - 1)]);
  const odd = 1 + (seed % 3);
  // Open, there is more of the arm to hang them from, and no daylight between them.
  const many = open > 0.4 ? 8 : 5;
  for (let i = 0; i < many; i++) {
    const k = i / (many - 1);
    // Straight down when they are shut, and round to level at the tip when they are not.
    const bent = i === odd ? to(0.4, 0.25) : 0;
    const a = Math.PI / 2 - to(0.05 + k * 0.25, k * k * 1.15) - bent + (hash01(seed + i, 5) - 0.5) * 0.14;
    quill(sheet, c, ...on(k), a, to(13 + Math.sin(k * Math.PI) * 5, 9 + k * 9) + hash01(seed + i, 7) * 2, 6, side);
  }
  // The short ones that lie over where those begin.
  for (let i = 0; i < 3; i++) {
    const k = 0.22 + i * 0.28;
    quill(sheet, c, ...on(k), Math.PI / 2 - to(0.1 + k * 0.25, k * 0.9), to(8, 7), 7, side);
  }
  const [lit, own, , dark] = tonesOf(c);
  const [px, py, qx, qy, rx, ry] = [x, y, ex, ey, tx, ty].map(Math.round);
  sheet.next();
  facet(sheet, own, px, py - 2, qx - side, qy - 2, qx + side * 2, qy - 1, rx + side, ry - 1, rx, ry + 2, qx, qy + 3, px, py + 3);
  crease(sheet, lit, px, py - 2, qx, qy - 2);
  crease(sheet, lit, qx, qy - 1, rx, ry - 1);
  crease(sheet, dark, qx, qy + 2, px, py + 2);
}

function face(rows: string[], mien: Mien, blink: boolean): string[] {
  const eyes = rows.findIndex(r => r.includes('w'));
  const put = (j: number, change: (row: string) => string) => (rows[j] = change(rows[j]));
  if (mien === 'pained') {
    // Shut, from both sides at once.
    const pinch = (j: number, from: RegExp, left: string, right: string) => put(j, r => r.replace(from, left).replace(from, right));
    pinch(eyes - 1, /llll/, 'kkSS', 'SSkk');
    pinch(eyes, /wwkk/, 'SSkk', 'kkSS');
    pinch(eyes + 1, /uuu/, 'kkS', 'Skk');
  } else if (mien === 'wide') {
    put(eyes - 1, r => r.replace(/llll/g, 'wwww'));
    put(eyes, r => r.replace(/wwkk/g, 'wkkw'));
  } else if (mien === 'meek') {
    put(eyes, r => r.replace(/wwkk/g, 'llll'));
    put(eyes + 1, r => r.replace(/uuu/g, 'kkk'));
  } else if (blink) put(eyes, r => r.replace(/wwkk/g, 'lldd'));
  if (mien === 'glad') {
    const lips = rows.findIndex(r => r.includes('mmm'));
    if (lips > 0) put(lips, r => r.replace(/mmmmm?/, m => 'E'.repeat(m.length)));
  }
  return rows;
}

/** How far over the beam the paper's own ground is, so that there is room for legs. */
const HANGS = 24;
const SKINS: Record<Angel, readonly [near: Ramp, far: Ramp]> = {
  gordon: [[rgb('#ffd2ae'), rgb('#eea985'), rgb('#ab6552')], [rgb('#eeb08c'), rgb('#d89474'), rgb('#9c5a4e')]],
  remei: [[rgb('#ffe6d6'), rgb('#ecc0ae'), rgb('#b07e88')], [rgb('#e2bcae'), rgb('#c79c9a'), rgb('#8c6478')]]
};
const PYJAMAS: Ramp = [rgb('#c2dcec'), rgb('#8fb0cc'), rgb('#5c7ba2')];
const FAR_PYJAMAS: Ramp = [rgb('#86a4c2'), rgb('#6b89ac'), rgb('#465f8a')];
const GOWN: Ramp = [rgb('#f2f8fa'), rgb('#bcd2e2'), rgb('#7d92b4')];
const FAR_GOWN: Ramp = [rgb('#bcd2e2'), rgb('#9ab2cc'), rgb('#647aa2')];
const WOOL: Ramp = [rgb('#f07a64'), rgb('#cf4c48'), rgb('#8e2f46')];
const BAND = rgb('#f6cf5a');
/** A foot that hangs, by its ankle: a heel, an arch and toes. */
const FOOT = rowsOf(`
  .1223....
  1122221..
  122222111
  122223313
  .33...33.`);

function angel(who: Angel, m: Moment, how: Attitude, open: number): Picture {
  const his = who === 'gordon';
  const sheet = new Sheet(m.face, 104, 104);
  const pose = POSES[how];
  const hip = -HANGS;
  const up = hip - (his ? 14 : 14) - m.breath;
  const spread = Math.max(open, pose.wings ?? 0);
  const [skin, farSkin] = SKINS[who];
  const shoulder = his ? 7 : 5;

  wing(sheet, 1, 4, up + 4, spread, his ? 3 : 8);
  wing(sheet, -1, -4, up + 4, spread, his ? 11 : 4);

  // Their legs, over the edge, where a visitor can see that there is one sock between the two of them.
  for (const far of [true, false]) {
    const x = far ? 4 : -4;
    const swing = far ? -m.breath : m.breath;
    const kx = x + 4;
    const [fx, fy] = [kx + 1 + swing, hip + (his ? 15 : 17)];
    const c = tonesOf(far ? farSkin : skin);
    const foot = (wool: boolean) => {
      const w = tonesOf(WOOL);
      sheet.next();
      // The sock, with a window in it for the big toe.
      FOOT.forEach((row, j) => [...row].forEach((q, i) => q !== '.' && sheet.dot(fx - 3 + i, fy - 1 + j, (wool && i < 7 ? w : c)[Number(q) - 1 + (Number(q) > 2 ? 1 : 0)])));
      if (wool) sheet.box(fx + 3, fy + 1, 1, 2, BAND);
    };
    shank(sheet, { hip: [kx, hip + (his ? 5 : 3)], knee: [kx + swing * 0.5, hip + 8], foot: [fx - 1, fy - 1], skin: far ? farSkin : skin, sock: his && !far ? WOOL : undefined, w: his ? 5 : 4 });
    if (his && !far) sheet.box(fx - 3, fy - 3, 5, 1, BAND);
    foot(his && !far);
    if (his) {
      // What is left of the legs of his pyjamas, which come out towards us and then down.
      const p = tonesOf(far ? FAR_PYJAMAS : PYJAMAS);
      const [l, r] = [kx - 4, kx + 4];
      sheet.next();
      facet(sheet, p[1], x - 5, hip - 2, x + 6, hip - 2, r, hip + 1, r + swing, hip + 9, l + swing, hip + 9, l - 1, hip + 2);
      facet(sheet, p[0], x - 5, hip - 2, x + 5, hip - 2, r - 1, hip + 1, l + 2, hip + 2, l + 2 + swing, hip + 9, l + swing, hip + 9, l - 1, hip + 2);
      facet(sheet, p[3], r - 2, hip + 2, r, hip + 1, r + swing, hip + 9, r - 3 + swing, hip + 9);
      for (const k of [4, 7]) {
        sheet.box(l + swing, hip + k, 6, 1, far ? rgb('#c9c0cc') : rgb('#f8f1e2'));
        sheet.box(l + 6 + swing, hip + k, 2, 1, rgb('#a99fb8'));
      }
    }
  }
  const upright = how === 'shush' || how === 'shame';
  const arm = (side: 'near' | 'far', c: Ramp) => {
    const [ax, ay, bx, by, kind = 'fist'] = pose[side];
    const x = (side === 'near' ? -shoulder : shoulder) + (his ? 1 : 0);
    const y = up + 4;
    const wave = m.talking && (kind === 'open' || kind === 'point' || kind === 'two') ? m.lift : 0;
    const [hx, hy] = [Math.round(x + bx), Math.round(y + by + wave)];
    const holds = his && pose.bottle === side;
    const grip: Grip = kind === 'two' || (upright && kind === 'point') ? 'finger' : kind;
    const at = { from: [x, y], elbow: [x + ax, y + ay], hand: [hx, hy], skin: c, grip: holds ? undefined : grip } as const;
    // He has nothing on but the vest; hers is a sleeve that has given up at the elbow.
    if (his) limb(sheet, { ...at, sleeve: c, w: 6, trim: c[1] });
    else limb(sheet, { ...at, sleeve: side === 'near' ? GOWN : FAR_GOWN, w: 5, bare: 4, ends: 'short' });
    if (holds) {
      draw(sheet, BOTTLE_PAINT, rowsOf(BOTTLE), hx - 2, hy - 3);
      palmed(sheet, c, hx, hy, 'fist');
    }
    if (kind === 'two') {
      sheet.box(hx - 2, hy - 5, 1, 4, c[0]);
    }
  };
  // Hands that go to a head go over it.
  const over = how === 'head' || how === 'drinks';
  if (!over) arm('far', farSkin);
  if (his) draw(sheet, GORDON_PAINT, knitted(rowsOf(GORDON_TRUNK)), -10, up);
  else draw(sheet, REMEI_GOWN, rowsOf(REMEI_TRUNK), -7, up);
  if (!his) {
    // Her nightdress as far as the knee, over the edge of the beam.
    const g = tonesOf(GOWN);
    // All one with what is above it.
    sheet.join();
    facet(sheet, g[1], -8, hip - 2, 9, hip - 2, 12, hip + 1, 13, hip + 9, -6, hip + 9, -8, hip + 1);
    facet(sheet, g[0], -8, hip - 2, 9, hip - 2, 11, hip + 1, -2, hip + 2, -3, hip + 9, -6, hip + 9, -8, hip + 1);
    facet(sheet, g[3], 9, hip + 2, 12, hip + 1, 13, hip + 9, 9, hip + 9);
    facet(sheet, g[3], 3, hip + 3, 4, hip + 3, 5, hip + 9, 3, hip + 9);
    facet(sheet, g[0], 5, hip + 3, 6, hip + 3, 7, hip + 9, 5, hip + 9);
    crease(sheet, g[2], 0, hip + 4, 0, hip + 8);
    sheet.box(-6, hip + 8, 15, 1, g[0]);
    sheet.box(9, hip + 8, 4, 1, g[2]);
  }
  if (!his && !['head', 'shout', 'palm', 'wakes'].includes(how)) draw(sheet, HOT_PAINT, rowsOf(HOT), 0, up + 5);

  const rows = rowsOf(his ? GORDON_HEAD : REMEI_HEAD);
  const looked = face(rows, pose.mien ?? 'plain', m.blink);
  const [aside, down] = pose.head ?? [0, 0];
  const [left, top] = [(his ? -8 : -9) + aside, up - rows.length + 3 + down];
  if (m.mouth) looked.splice(-3, 3, ...rowsOf((his ? GORDON_OPEN : REMEI_OPEN)[m.mouth]));
  if (his) draw(sheet, GORDON_PAINT, looked, left, top);
  else {
    draw(sheet, REMEI_PAINT, looked, left, top);
    if (m.mouth || pose.mien === 'glad') {
      draw(sheet, REMEI_MOUTH, looked.map((r, j) => (j < looked.length - 3 ? '.'.repeat(r.length) : r)), left, top);
      sheet.join();
    }
  }
  if (how === 'drinks') {
    // Nearly straight up, to be sure.
    const [lit, own, , dark] = tonesOf(ramp('#5f9a5c', '#35663f'));
    sheet.next();
    facet(sheet, own, 8, up - 1, 10, up + 1, 14, up - 4, 18, up - 5, 22, up - 13, 17, up - 16, 12, up - 9, 12, up - 5);
    facet(sheet, lit, 8, up - 1, 12, up - 5, 12, up - 9, 17, up - 16, 18, up - 15, 13, up - 7);
    facet(sheet, dark, 14, up - 4, 18, up - 5, 22, up - 13, 20, up - 13, 16, up - 6);
    sheet.box(14, up - 11, 4, 4, rgb('#f6ead0'));
  }
  if (over) arm('far', farSkin);
  arm('near', skin);
  if (how === 'offers' || how === 'emptied') {
    const [x, y] = [-shoulder + 19, up + 6];
    sheet.next();
    DRAM.forEach((r, j) => [...r].forEach((c, i) => c !== '.' && sheet.dot(x + 1 + i, y - 5 + j, rgb(DRAM_PAINT[how === 'emptied' && 'aA'.includes(c) ? 'w' : (c as keyof typeof DRAM_PAINT)]))));
  }
  return sheet.finish();
}

const looks = new Map<string, Look>();
/** One of them in one attitude, with their wings so far open: 0 shut, 4 as far as they go. */
export function angelLook(who: Angel, how: Attitude, open: number): Look {
  const key = `${who} ${how} ${open}`;
  let look = looks.get(key);
  if (!look) looks.set(key, (look = { own: m => angel(who, m, how, open / 4), tall: 0.6 }));
  return look;
}
/** From the point they are drawn on up to the beam they sit on, in units. */
export const SEATED = HANGS * 2;

/** What each of them does about each line, theirs or not. Whatever is not here they sit through. */
const DOES: Record<Angel, Partial<Record<LineKey, Attitude>>> = {
  gordon: {
    'wake.morning': 'wakes', 'wake.tuesday': 'head', 'wake.yes': 'two', 'wake.wings': 'head', 'wake.fernando': 'shout', 'wake.paco': 'head', 'wake.said': 'bless', 'moan.angels': 'head', 'moan.angelsBack': 'drinks',
    'share.two': 'head', 'share.time': 'two', 'tell.angels.night': 'point', 'anight.empty': 'head', 'anight.well': 'bless', 'afirst.said': 'drinks', 'tell.angels.job': 'bless', 'ajob.nights': 'shame',
    'tell.angels.halo': 'feels', 'ahalo.table': 'feels', 'ahalo.five': 'shout', 'sock.short': 'shame', 'egg.hat': 'shout', 'wings.hung': 'shame', 'ang.again': 'shush', 'idle.angels': 'palm', 'tell.angels.bye': 'head',
    'show.angels.any1': 'palm', 'show.angels.any2': 'head', 'halo.mine': 'shout', 'halo.straight': 'feels', 'halo.bless': 'bless', 'drink.good': 'bless', 'drink.told': 'point', 'drink.hungry': 'palm', 'drink.avia': 'drinks', 'use.copper': 'head', 'pour.again': 'feels', 'pour.done': 'shame'
  },
  remei: {
    'wake.morning': 'head', 'wake.tuesday': 'wakes', 'wake.yes': 'head', 'wake.look': 'point', 'wake.fernando': 'shush', 'wake.paco': 'head', 'wake.said': 'palm', 'moan.angels': 'head', 'moan.angelsBack': 'palm',
    'tell.angels.share': 'two', 'share.two': 'head', 'share.each': 'two', 'anight.empty': 'head', 'tell.angels.first': 'palm', 'afirst.you': 'point', 'ajob.nights': 'point', 'ahalo.table': 'point', 'ahalo.five': 'head',
    'tell.angels.wings': 'two', 'wings.hung': 'point', 'tell.angels.sock': 'point', 'tell.angels.egg': 'shush', 'egg.hat': 'head',
    'halo.mine': 'head', 'halo.straight': 'point', 'tell.angels.drink': 'offers', 'drink.petrol': 'offered', 'drink.avia': 'shush', 'use.copper': 'head', 'pour.wants': 'point', 'pour.polite': 'palm', 'pour.done': 'head'
  }
};
/** How long a glass takes to get up there, on nothing but its own smell. */
export const COMES = 1.5;
const CROSSES: readonly Attitude[] = ['cross0', 'cross1', 'cross2', 'cross3'];

export function attitude(who: Angel, line: LineKey | null, age: number, t: number, still: boolean): Attitude {
  if (line === 'drink.cross') {
    const n = still ? 0 : Math.floor(age / 0.34);
    // She has finished while he is still looking for his other shoulder.
    return n > (who === 'gordon' ? 7 : 3) ? 'sits' : CROSSES[(who === 'gordon' ? Math.floor(n / 2) : n) % 4];
  }
  // It was louder than he meant.
  if (line === 'wake.fernando' && who === 'gordon') return age < 1.1 && !still ? 'shout' : 'head';
  if (line === 'tell.angels.drink' && who === 'remei' && (age > 1.2 || still)) return 'offered';
  // He has a hand out for it before it has thought of coming.
  if (line === 'pour.share' && who === 'gordon') return still || age > COMES + 1 ? 'emptied' : age < COMES ? 'point' : 'offers';
  const does = line && DOES[who][line];
  if (does) return does;
  // With nobody looking he has a drop, to see whether it helps.
  if (!line && who === 'gordon' && !still && t % 11 > 9.4) return 'drinks';
  return 'sits';
}
/** Whether they are talking to one another and not to him. */
export const aside = (who: Angel, line: LineKey | null): boolean => who === 'gordon' && !!line && ['wake.look', 'wake.tuesday', 'wake.yes', 'ajob.nights', 'ahalo.table', 'halo.straight', 'ahalo.five'].includes(line);

const RING = `
  ....yyyyyyyy....
  ..yyYYYYYYYYyy..
  .yYYy......yYYy.
  .yYy........yYo.
  .oyyy......yyoo.
  ..ooyyyyyyyyoo..
  ....oooooooo....`;
/** Whether it is out just now: never for somebody whose picture stands still, who would not see it come on again. */
export const flickers = (t: number): boolean => t > 0 && (Math.sin(t * 3.1) > 0.97 || t % 5.3 < 0.1);

/** His halo, back where it was, which is not straight. It buzzes, and now and then it goes out for a moment. */
export function drawHalo(ctx: Ctx, x: number, y: number, t: number, turn: 1 | -1): void {
  const dim = flickers(t);
  const paint = dim ? { y: '#b98a4a', Y: '#d9b06a', o: '#7a4c34' } : { y: '#ffd95c', Y: '#fffbd0', o: '#c98a2e' };
  const squint = (i: number) => Math.round((i - 3) * 0.6) * turn;
  if (!dim) glow(ctx, x + 2, y + 4, 34, '255,214,92');
  picture(ctx, RING, paint, x - 16, y + Math.round(Math.sin(t * 23) * 0.5) * 2, squint);
  if (dim) return;
  for (let i = 0; i < 3; i++) {
    const k = (t * 1.7 + i / 3) % 1;
    if (k > 0.3) continue;
    const [sx, sy] = [x + [-22, 20, 4][i], y + [0, 10, -8][i]];
    slab(ctx, '#fff6b8', sx, sy, 4, 2);
    slab(ctx, '#fff6b8', sx + [-2, 4, 2][i], sy - 2, 2, 2);
  }
}

/** Washing, as far as anybody would think, with feet. `nose` is how far one has come out of it, from 0 to 1, and `heave` how much is going on in there. */
export function drawBundle(ctx: Ctx, who: Angel, x: number, y: number, t: number, nose: number, heave: number): void {
  const his = who === 'gordon';
  const breath = Math.round((Math.sin(t * 1.5 + (his ? 0 : 2.1)) + 1) * 1.5);
  const jolt = heave ? Math.floor(t * 9) % 3 : 0;
  const twitch = nose ? Math.floor(t * 5) % 2 : 0;
  inked(ctx, `bundle ${who}`, breath + jolt * 10 + twitch * 100 + Math.round(nose * 4) * 1000 + (heave ? 10000 : 0), x, y, [58, 74, 58, 40], c => {
    const b = breath * 2 + jolt * 4;
    const [cloth, lit, dark, deep] = his ? ['#d8cfd8', '#fdf8ee', '#a79ab4', '#7d6f92'] : ['#a9c0d6', '#dceaf2', '#7d92b4', '#5a6a90'];
    // What hangs over the edge: a sleeve, or a strap.
    if (his) {
      poly(c, '#8fb0cc', -34, -4, -20, -4, -22, 24, -34, 26);
      for (const q of [4, 12, 20]) slab(c, '#f3ecdc', -34, q, 12, 2);
      slab(c, '#5f7f9f', -24, -2, 2, 24);
    } else {
      poly(c, '#8a2f4a', 8, -6, 26, -6, 26, 18, 10, 18);
      slab(c, '#e8707a', 8, -4, 14, 20, 3);
      slab(c, '#ffb0ac', 10, -2, 2, 16);
      for (const q of [13, 17]) slab(c, '#bf4860', q, 0, 2, 14);
      slab(c, '#f3ecdc', 12, 16, 6, 6);
      slab(c, '#5a3a4a', 11, 20, 8, 2);
    }
    // Feet, at the end where one would look for a pillow.
    for (const [fx, up, sock] of [[-50, 0, his], [-44, 13, false]] as const) {
      const skin = his ? ['#f3bd98', '#c98468'] : ['#f6d6c2', '#c99a96'];
      if (sock) {
        slab(c, '#a83a48', fx - 4, -18 - up, 10, 18, 3);
        slab(c, '#d9534a', fx - 4, -18 - up, 6, 16, 3);
        slab(c, '#f6cf5a', fx - 4, -10 - up, 10, 2);
        slab(c, '#d9534a', fx + 2, -8 - up, 22, 8);
        slab(c, skin[0], fx - 4, -20 - up, 5, 6, 2);
      } else {
        slab(c, skin[1], fx - 2, -18 - up, 9, 18, 3);
        slab(c, skin[0], fx - 2, -18 - up, 5, 16, 3);
        for (const q of [0, 1, 2]) slab(c, q ? skin[1] : skin[0], fx - 2 + q * 3, -20 - up - (q ? 0 : 2), 3, 4, 1);
        slab(c, skin[1], fx + 4, -8 - up, 18, 8);
      }
    }
    // A sheet, with a sleeper's worth of hills in it.
    poly(c, deep, -30, 0, -32, -14, -20, -26 - b * 0.5, 0, -34 - b, 22, -30 - b, 38, -20 - b * 0.4, 48, -8, 48, 0);
    poly(c, cloth, -30, 0, -30, -14, -18, -26 - b * 0.5, 0, -34 - b, 20, -30 - b, 30, -18 - b * 0.4, 36, 0);
    poly(c, dark, -10, 0, 4, -14, 24, -20 - b * 0.6, 34, -10, 38, 0);
    poly(c, lit, -28, -14, -18, -26 - b * 0.5, 0, -34 - b, 14, -32 - b, 0, -24 - b * 0.7, -14, -16);
    stroke(c, dark, 2, -22, -4, -14, -14, 2, -18 - b * 0.4);
    stroke(c, deep, 2, 8, -4, 16, -12, 26, -12);
    if (his) for (const q of [-24, -16, -8]) slab(c, '#d9534a', q, -8 - ((q + 24) >> 1), 2, 8);
    else for (const [px, py] of [[-20, -10], [-8, -20], [4, -26], [-4, -8], [14, -20]]) slab(c, lit, px, py - b * 0.4, 4, 4, 1);
    // A corner of a wing that did not fit in.
    for (const [q, h] of [[30, 18], [36, 14], [42, 9]]) {
      poly(c, '#b9aec6', q - 4, -8, q + 2, -10 - h, q + 6, -8);
      poly(c, '#ffffff', q - 4, -8, q + 1, -10 - h, q + 1, -8);
    }
    if (nose) {
      const out = Math.round(nose * 8);
      const [nx, ny] = [24 + twitch * 2, -26 - b - out];
      slab(c, his ? '#f3bd98' : '#f6d6c2', nx - 8, ny + 4, 16, out + 6, 3);
      slab(c, his ? '#ec8a74' : '#eab0a4', nx - 10, ny, 18, 10, 4);
      slab(c, '#ffd0bc', nx - 8, ny, 8, 4, 2);
      slab(c, '#7c4040', nx - 6 - twitch * 2, ny + 8, 4, 2);
      slab(c, '#7c4040', nx + 2, ny + 8, 4, 2);
    }
    if (heave) {
      // An elbow, or a knee, or somebody else's.
      poly(c, lit, -8 + jolt * 10, -28 - b, 0 + jolt * 10, -46 - jolt * 5, 12 + jolt * 8, -28 - b);
      poly(c, dark, 2 + jolt * 10, -44 - jolt * 5, 6 + jolt * 9, -28 - b, 12 + jolt * 8, -28 - b);
    }
  });
}

/** One feather on its way down, from side to side, `k` of the way. */
export function feather(ctx: Ctx, x: number, y: number, k: number, seed: number): void {
  const lean = Math.sin(k * 14 + seed * 2);
  const [fx, fy] = [x + lean * 14, y + k * 170];
  const w = lean > 0 ? 1 : -1;
  poly(ctx, '#8f82a2', fx - 7 * w, fy + 3, fx + 1 * w, fy - 2, fx + 8 * w, fy, fx + 2 * w, fy + 5);
  poly(ctx, '#ffffff', fx - 6 * w, fy + 2, fx + 1 * w, fy - 2, fx + 7 * w, fy, fx + 1 * w, fy + 2);
}

/** Dust out of a hundred and fifty years of blankets: it swells, and leaves by shrinking. */
export function dust(ctx: Ctx, x: number, y: number, age: number): void {
  for (const lit of [0, 1]) {
    for (let i = 0; i < 13; i++) {
      const k = age / (0.9 + hash01(i, 71) * 0.8);
      if (k <= 0 || k >= 1) continue;
      const a = (i / 13) * Math.PI * 2 + hash01(i, 73);
      const far = 26 + 60 * Math.sqrt(k) * (0.6 + hash01(i, 75) * 0.5);
      const r = (4 + hash01(i, 77) * 6) * Math.sin(Math.min(1, k * 1.3 + 0.2) * Math.PI);
      if (r > 1) oval(ctx, mix(['#8a748c', '#d8c8c4'][lit], '#4a3440', 0.1), x + Math.cos(a) * far - lit * 3, y + Math.sin(a) * far * 0.6 - lit * 3 - k * 10, r * (lit ? 0.7 : 1));
    }
  }
}

/** For the test. */
export const ANGELS: readonly Drawing[] = [
  ...drawings(GORDON_PAINT, GORDON_HEAD, GORDON_OPEN[1], GORDON_OPEN[2], knitted(rowsOf(GORDON_TRUNK))), ...drawings(REMEI_PAINT, REMEI_HEAD), ...drawings(REMEI_MOUTH, REMEI_OPEN[1], REMEI_OPEN[2]), ...drawings(REMEI_GOWN, REMEI_TRUNK),
  ...drawings(BOTTLE_PAINT, BOTTLE), ...drawings(HOT_PAINT, HOT), [DRAM, Object.fromEntries(Object.entries(DRAM_PAINT).map(([k, v]) => [k, rgb(v)]))]
];
