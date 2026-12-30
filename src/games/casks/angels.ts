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
import { inked, oval, poly, slab, stroke } from './pixels';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import { mix, picture } from './tones';

export type Angel = 'gordon' | 'remei';
export type Attitude =
  | 'sits' | 'head' | 'shout' | 'drinks' | 'point' | 'palm' | 'two' | 'feels' | 'shame' | 'bless' | 'shush' | 'offers' | 'offered' | 'wakes'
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
  ........dsSSSs........
  .....SSxdssSSxSSs.....
  ...SSSSxxdsSxxSSSs....
  ..SSSSxxxxxxxxxSSSs...
  ..SSSxxxxxxxxxxxSSs...
  .SSSsxxxxxxxxxxxxssd..
  .SSsxxxxxxxxxxxxxxsd..
  .SsxxxxxxxxxxxxxxxXXd.
  .sxxxxxxxxxxxxxxxxxXX.
  .xxxxxxxxxxxxxxxxxxxXX
  .xxxxxxxxxxxxxxxxxxxXX
  .xxxxxxxxxxxxxxxxxxXXX
  ..vVVvVVvVVvVVvVVvvvv.
  ..SSSSSSSSSSoSSSSSSss.
  ...ssSSSSSSSSSSSSsss..
  ...JjJJjJJjJJjJJjJj...`;
/** A vest made mostly of holes, which is what keeps one warm. */
const knitted = (rows: string[]): string[] => rows.map((row, j) => [...row].map((c, i) => (c === 'x' || c === 'X' ? ((i + j) % 5 === 0 || (i - j + 40) % 5 === 0 ? (c === 'x' ? 'V' : 'v') : c === 'x' ? 's' : 'd') : c)).join(''));

/*
 * H h D  a nest    e E  what somebody has laid in it    Y y  her halo, up out of the way, like sunglasses
 * the rest as in him
 */
const REMEI_HEAD = `
  .......H....h........
  ..h...HHhh.hH...H....
  ...hhHHhhhhhhhhee.H..
  ..hHHhhhhDhhhheEEehH.
  .HHhhhDDhhhhhheEEehh.
  .HhhDDhhhhHHhhheehhD.
  HhhDhhhHHHhhhhDDhhhDh
  .hhhhYYYYYYYYYYYhhhD.
  .hhYYyyyyyyyyyyyYYhDD
  hhhYyhhhDDDDhhhhyyhD.
  .hDhyyyyyyyyyyyyyhhDh
  .HhhDhDSSSSSSSDhDhhD.
  ..hDhDSbbSSSSbbDDhhD.
  .hhhDDSSSSSSSSSSDhDh.
  ..hhDsSllllSSllllDhD.
  .H.DdsSwwkkSSwwkkSD..
  ...hddSSuuuSSSuuuSn..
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
  .....dsSs......
  ....SdssSS.....
  ..LLLSdsSLLLL..
  .LNNLLLsLLLnnL.
  .NNNnNLLLNnnnq.
  .NNnnNnLnNnnnq.
  .NnnnNnnnNnnqq.
  ..NnnNnnnNnnq..
  ..NnnNnnnNnnq..
  ..NnnNnnnNnnq..
  ..NnnNnnnNnnq..
  .NNnnNnnnNnnqq.
  .NnnnNnnnNnnnq.
  .NnnNnnnnnNnnqq
  NNnnNnnnnnNnnnq
  NnnnNnnnnnNnnnq`;
const paints = (c: Record<string, string>): Record<string, Paint> => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, rgb(v)]));
const GORDON_PAINT = paints({
  H: '#d98a56', h: '#b0663c', D: '#74402c', S: '#f3bd98', s: '#dd9c7a', d: '#b06e58', n: '#ffa890', r: '#ffe9d0', b: '#8a4c30', l: '#cf8f74', w: '#fff2ea', k: '#2a1c30', u: '#a87488', p: '#ec8a74', t: '#c69a88', m: '#7c4040', M: '#5c1828', T: '#d66262', E: '#faf4e8',
  V: '#fffaf0', v: '#cfc6d2', o: '#a86250', J: '#8fb0cc', j: '#f3ecdc'
});
const REMEI_PAINT = paints({
  H: '#b9a7a8', h: '#8c7680', D: '#5a4858', e: '#cfe4ea', E: '#93b4c4', Y: '#fff0a0', y: '#e8b440', S: '#f6d6c2', s: '#deb09e', d: '#b0808a', n: '#ffc0ae', b: '#6a5260', l: '#d0a0a2', w: '#fff8f4', k: '#2a1c30', u: '#a884a8', p: '#eab0a4', m: '#96505a', M: '#5c1828', T: '#d66262',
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
const POSES: Readonly<Record<Attitude, Pose>> = {
  sits: { near: [-2, 6, 4, 10, 'flat'], far: [3, 5, 7, 8, 'fist'], bottle: 'far' },
  // Both hands, in case it comes off.
  head: { near: [-7, -2, -4, -11, 'flat'], far: [7, -2, 5, -11, 'flat'], head: [0, 2], mien: 'pained' },
  shout: { near: [-7, -2, -11, -9, 'open'], far: [6, -3, 11, -10, 'open'], head: [0, -1], mien: 'wide', wings: 0.7 },
  drinks: { near: [-2, 6, 4, 10, 'flat'], far: [8, 2, 8, -5, 'fist'], head: [-2, 0], mien: 'pained' },
  point: { near: [9, 4, 20, 1, 'point'], far: [2, 6, 2, 10, 'fist'], bottle: 'far' },
  palm: { near: [-6, 4, -11, -1, 'open'], far: [6, 4, 12, -1, 'open'], head: [0, 1], mien: 'meek' },
  two: { near: [9, 6, 18, -2, 'two'], far: [3, 5, 7, 8, 'fist'], bottle: 'far' },
  feels: { near: [-7, -6, 2, -19, 'flat'], far: [3, 5, 7, 8, 'fist'], head: [0, 1], mien: 'meek', bottle: 'far' },
  shame: { near: [1, 6, 6, 10, 'point'], far: [4, 6, 3, 10, 'point'], head: [1, 2], mien: 'meek' },
  bless: { near: [9, 5, 18, -6, 'two'], far: [3, 5, 7, 8, 'fist'], mien: 'glad', bottle: 'far', wings: 0.35 },
  shush: { near: [9, 7, 16, 0, 'point'], far: [3, 5, 7, 8, 'fist'], head: [0, 1], bottle: 'far' },
  offers: { near: [9, 6, 19, 3, 'fist'], far: [4, 6, 6, 9, 'flat'], head: [2, 1], mien: 'glad' },
  offered: { near: [9, 6, 19, 3, 'fist'], far: [4, 6, 6, 9, 'flat'], head: [2, 2], mien: 'glad' },
  wakes: { near: [-6, -2, -5, -11, 'fist'], far: [8, 1, 12, -6, 'open'], head: [0, 0], mien: 'pained', wings: 1 },
  cross0: { near: [2, 5, 4, -10, 'flat'], far: [4, 4, 5, -9, 'fist'], mien: 'meek', bottle: 'far' },
  cross1: { near: [0, 6, 4, 8, 'flat'], far: [4, 6, 1, 8, 'fist'], mien: 'meek', bottle: 'far' },
  cross2: { near: [-4, 5, -1, 2, 'flat'], far: [3, 5, -4, 2, 'fist'], mien: 'meek', bottle: 'far' },
  cross3: { near: [3, 6, 10, 2, 'flat'], far: [6, 4, 7, 0, 'fist'], mien: 'meek', bottle: 'far' }
};

const FEATHER: Ramp = [rgb('#ffffff'), rgb('#ece6ea'), rgb('#b9aec6')];
const FAR_FEATHER: Ramp = [rgb('#e2dbe4'), rgb('#cbc1d2'), rgb('#9688a8')];
/** One wing out of a shoulder: a bent arm, and feathers all the way along it, one of them always pointing somewhere else. */
function wing(sheet: Sheet, side: 1 | -1, x: number, y: number, open: number, seed: number): void {
  const c = side > 0 ? FAR_FEATHER : FEATHER;
  const to = (a: number, b: number) => a + (b - a) * open;
  const [ex, ey] = [x + side * to(8, 12), y - to(5, 13)];
  const [tx, ty] = [x + side * to(11, 24), y - to(1, 17)];
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const [fx, fy] = k < 0.5 ? [x + (ex - x) * k * 2, y + (ey - y) * k * 2] : [ex + (tx - ex) * (k * 2 - 1), ey + (ty - ey) * (k * 2 - 1)];
    // Straight down when they are shut, and round to level at the tip when they are not.
    const bent = i === 3 + (seed % 3) ? 0.7 : 0;
    const a = Math.PI / 2 - to(0.05 + k * 0.12, k * 1.45) - bent + (hash01(seed + i, 5) - 0.5) * 0.24;
    const long = to(11 + Math.sin(k * Math.PI) * 5, 9 + k * 8) + hash01(seed + i, 7) * 2;
    sheet.limb(3, c, fx, fy, fx + side * Math.cos(a) * long, fy + Math.sin(a) * long);
  }
  sheet.limb(4, c, x, y, ex, ey, tx, ty);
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
const TOES = { gordon: [rgb('#f3bd98'), rgb('#c98468')], remei: [rgb('#f6d6c2'), rgb('#c99a96')] };

function angel(who: Angel, m: Moment, how: Attitude, open: number): Picture {
  const his = who === 'gordon';
  const sheet = new Sheet(m.face, 104, 104);
  const pose = POSES[how];
  const hip = -HANGS;
  const up = hip - (his ? 14 : 14) - m.breath;
  const spread = Math.max(open, pose.wings ?? 0);
  const skin = his ? ramp('#f3bd98', '#d08c6e') : ramp('#f6d6c2', '#d4a49c');
  const farSkin = his ? ramp('#d08c6e') : ramp('#d4a49c');
  const shoulder = his ? 7 : 5;

  wing(sheet, 1, 4, up + 4, spread, his ? 3 : 8);
  wing(sheet, -1, -4, up + 4, spread, his ? 11 : 4);

  // Their legs, over the edge, where a visitor can see that there is one sock between the two of them.
  const cloth = his ? ramp('#9dbcd4', '#7a9ab8') : ramp('#cfe0ea', '#a9c0d6');
  for (const far of [true, false]) {
    const x = far ? 4 : -4;
    const swing = far ? -m.breath : m.breath;
    const kx = x + 5;
    const [fx, fy] = [kx + 1 + swing, hip + (his ? 15 : 17)];
    if (his) {
      sheet.limb(6, cloth, x, hip - 1, kx, hip + 1);
      sheet.limb(5, cloth, kx, hip + 1, kx + swing, hip + 8);
      sheet.join();
      for (const j of [2, 5]) sheet.box(kx - 2, hip + j + 1, 4, 1, rgb('#f3ecdc'));
    }
    sheet.limb(3, far ? farSkin : skin, kx + swing * 0.6, hip + (his ? 9 : 4), fx - 1, fy);
    sheet.next();
    const [toe, under] = TOES[who];
    if (his && !far) {
      // The sock, with a window in it for the big toe.
      sheet.box(fx - 3, fy - 5, 4, 5, ramp('#d9534a', '#a83a48'));
      sheet.box(fx - 3, fy, 7, 3, ramp('#d9534a', '#a83a48'));
      sheet.box(fx - 3, fy - 4, 4, 1, rgb('#f6cf5a'));
      sheet.box(fx, fy, 1, 3, rgb('#f6cf5a'));
      sheet.box(fx + 3, fy, 2, 2, toe);
    } else {
      sheet.box(fx - 3, fy, 7, 2, far ? under : toe);
      sheet.box(fx - 3, fy + 2, 6, 1, under);
      for (const dx of [2, 4]) sheet.dot(fx + dx, fy, under);
    }
  }
  if (!his) {
    // Her nightdress as far as the knee.
    sheet.next();
    sheet.taper(ramp('#cfe0ea', '#a9c0d6'), hip - 1, -8, 10, hip + 8, -5, 13);
    for (const dx of [-2, 4, 9]) sheet.box(dx, hip + 2, 1, 5, rgb('#7d92b4'));
    sheet.box(-5, hip + 7, 18, 1, rgb('#fffaf0'));
  }

  const hand = (x: number, y: number, kind: NonNullable<Reach[4]>, c: Ramp) => {
    const [hx, hy] = [Math.round(x), Math.round(y)];
    sheet.next();
    if (kind === 'flat') return sheet.box(hx - 2, hy - 1, 5, 3, c);
    sheet.box(hx - 1, hy - 1, 4, 4, c);
    if (kind === 'point') sheet.box(hx + 3, hy - 1, 3, 1, c[0]);
    if (kind === 'two') for (const dx of [-1, 1]) sheet.box(hx + dx, hy - 5, 1, 4, c[0]);
    if (kind === 'open') for (const [dx, h] of [[-1, 2], [1, 3], [3, 2]]) sheet.box(hx + dx, hy - 1 - h, 1, h, c[0]);
  };
  const upright = how === 'shush' || how === 'shame';
  const arm = (side: 'near' | 'far', c: Ramp) => {
    const [ax, ay, bx, by, kind = 'fist'] = pose[side];
    const x = (side === 'near' ? -shoulder : shoulder) + (his ? 1 : 0);
    const y = up + 4;
    const wave = m.talking && (kind === 'open' || kind === 'point' || kind === 'two') ? m.lift : 0;
    const [hx, hy] = [x + bx, y + by + wave];
    if (his && pose.bottle === side) draw(sheet, BOTTLE_PAINT, rowsOf(BOTTLE), Math.round(hx), Math.round(hy) - 6);
    sheet.limb(his ? 5 : 3, c, x, y, x + ax, y + ay);
    if (!his) {
      // A sleeve that has given up at the elbow.
      sheet.limb(4, side === 'near' ? ramp('#cfe0ea', '#a9c0d6') : ramp('#a9c0d6', '#7d92b4'), x, y, x + ax * 0.8, y + ay * 0.8);
    }
    sheet.limb(his ? 4 : 3, c, x + ax, y + ay, hx, hy);
    if (his) sheet.join();
    hand(hx, hy, upright && kind === 'point' ? 'fist' : kind, c);
    if (upright && kind === 'point') sheet.box(Math.round(hx) + 1, Math.round(hy) - 5, 1, 4, c[0]);
  };
  // Hands that go to a head go over it.
  const over = how === 'head' || how === 'drinks' || how.startsWith('cross');
  if (!over) arm('far', farSkin);
  if (his) draw(sheet, GORDON_PAINT, knitted(rowsOf(GORDON_TRUNK)), -10, up);
  else draw(sheet, REMEI_GOWN, rowsOf(REMEI_TRUNK), -7, up);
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
    const glass = ramp('#5f9a5c', '#35663f');
    sheet.limb(2, glass, 9, up - 1, 13, up - 5);
    sheet.limb(5, glass, 14, up - 7, 18, up - 13);
    sheet.join();
    sheet.box(14, up - 11, 4, 4, rgb('#f6ead0'));
  }
  if (over) arm('far', farSkin);
  arm('near', skin);
  if (how === 'offers') {
    const [x, y] = [-shoulder + 19, up + 6];
    sheet.next();
    DRAM.forEach((r, j) => [...r].forEach((c, i) => c !== '.' && sheet.dot(x + 1 + i, y - 5 + j, rgb(DRAM_PAINT[c as keyof typeof DRAM_PAINT]))));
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
    'tell.angels.halo': 'feels', 'ahalo.table': 'feels', 'ahalo.five': 'shout', 'tell.angels.admit': 'shout', 'aadmit.look': 'shame', 'aadmit.six': 'shame', 'ang.again': 'shush', 'idle.angels': 'palm', 'tell.angels.bye': 'head',
    'show.angels.any1': 'palm', 'show.angels.any2': 'head', 'halo.mine': 'shout', 'halo.straight': 'feels', 'halo.bless': 'bless', 'drink.good': 'bless', 'drink.told': 'point', 'drink.hungry': 'palm', 'drink.avia': 'drinks', 'use.copper': 'head'
  },
  remei: {
    'wake.morning': 'head', 'wake.tuesday': 'wakes', 'wake.yes': 'head', 'wake.look': 'point', 'wake.fernando': 'shush', 'wake.paco': 'head', 'wake.said': 'palm', 'moan.angels': 'head', 'moan.angelsBack': 'palm',
    'tell.angels.share': 'two', 'share.two': 'head', 'share.each': 'two', 'anight.empty': 'head', 'tell.angels.first': 'palm', 'afirst.you': 'point', 'ajob.nights': 'point', 'ahalo.table': 'point', 'ahalo.five': 'head',
    'tell.angels.admit': 'head', 'aadmit.look': 'point', 'halo.mine': 'head', 'halo.straight': 'point', 'tell.angels.drink': 'offers', 'drink.petrol': 'offered', 'drink.avia': 'shush', 'use.copper': 'head'
  }
};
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
  const does = line && DOES[who][line];
  if (does) return does;
  // With nobody looking he has a drop, to see whether it helps.
  if (!line && who === 'gordon' && !still && t % 11 > 9.4) return 'drinks';
  return 'sits';
}
/** Whether they are talking to one another and not to him. */
export const aside = (who: Angel, line: LineKey | null): boolean => who === 'gordon' && !!line && ['wake.look', 'wake.tuesday', 'wake.yes', 'ajob.nights', 'ahalo.table', 'aadmit.look', 'halo.straight', 'ahalo.five'].includes(line);

const RING = `
  ....yyyyyyyy....
  ..yyYYYYYYYYyy..
  .yYYy......yYYy.
  .yYy........yYo.
  .oyyy......yyoo.
  ..ooyyyyyyyyoo..
  ....oooooooo....`;
/** His halo, back where it was, which is not straight. It buzzes, and now and then it goes out for a moment. */
export function drawHalo(ctx: Ctx, x: number, y: number, t: number, turn: 1 | -1): void {
  const dim = Math.sin(t * 3.1) > 0.93 || t % 5.3 < 0.1;
  const paint = dim ? { y: '#b98a4a', Y: '#d9b06a', o: '#7a4c34' } : { y: '#ffd95c', Y: '#fffbd0', o: '#c98a2e' };
  const squint = (i: number) => Math.round((i - 3) * 0.6) * turn;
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
