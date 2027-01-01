/** Who the square is full of: Hamish, Núria, a piper, and thirty people standing on one another. */
import { words } from './brush';
import { glow, oval, PIXEL, poly, slab, stamp, stroke, type Ctx } from './pixels';
import type { LineKey } from './lines/en';
import { figure, ramp, rgb, Sheet, towards, DUSK, SUN, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { arm as sleeved, crease, facet, farOf, hand as palmed, leg, shank, shoe, tonesOf, type Grip, type Size } from './limbs';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import { picture } from './tones';

type Paints = Readonly<Record<string, Paint>>;
type At = readonly [number, number];

const INK: Paint = [36, 24, 42];
const WHITE: Paint = [255, 253, 246];
const TEAR: Paint = rgb('#a8dcf0');

/** What a head says when it is not shut: rows laid over it from the one given. */
function say(rows: string[], from: number, open: string | undefined): void {
  if (open) rowsOf(open).forEach((r, i) => (rows[from + i] = r));
}

/** Planes by where they hang from: what a trunk is cut out of. */
const cutter = (sheet: Sheet, x: number, y: number) => (tone: Paint, ...pts: number[]) => facet(sheet, tone, ...pts.map((v, i) => v + (i % 2 ? y : x)));

const CRUMB = { c: '#8a4f2c', C: '#d99a54', b: '#fbe6bc', t: '#e2553f', T: '#ff8a68', o: '#d8b23c', k: '#4a2634' };
const CRUST = rowsOf('.kkkkk. kCCCCck kbTtbk. .kkkk..');
const WHOLE = rowsOf('..kkkkkkkkk.. .kCCCCCCCcck. kCCCCCCCCCcck kbTtTTtTtTobk kbttTttttttbk kccccccccccck .kkkkkkkkkkk.');
const BITTEN = WHOLE.map((row, j) => row.slice(0, 13 - [4, 5, 6, 5, 6, 5, 4][j]).padEnd(13, '.'));
const turnedRound = (rows: readonly string[]): string[] => rows.map(row => [...row].reverse().join(''));
/** Each of them as it is held out to the left, and to the right. */
const HELD = { whole: [WHOLE, turnedRound(WHOLE)], bitten: [BITTEN, turnedRound(BITTEN)] } as const;
/** What was made for her: whole, then with a bite out of it, and at last a crust at the end of an arm. */
export function sandwiched(ctx: Ctx, line: LineKey | null, age: number, face: 1 | -1): void {
  if (line !== 'feed.good' && line !== 'feed.over') return;
  if (line === 'feed.over') return picture(ctx, CRUST, CRUMB, 834, 216);
  picture(ctx, HELD[age > 0.5 ? 'bitten' : 'whole'][face < 0 ? 0 : 1], CRUMB, 825 + face * 15 - 13, 241);
}

/** Pleats, each with a side to the light and a corner at the hem, and the lines of a tartan that step where they cross one; and a flat front with an edge to it. */
function kilt(sheet: Sheet, top: number, long: number, l: number, r: number, flare: number, c: { base: Paint; band: Paint; line: Paint }, swing = 0): void {
  sheet.next();
  const wide = r - l;
  const pleats = Math.round(wide / 3.4);
  for (let j = 0; j < long; j++) {
    const k = j / (long - 1);
    const [a, b] = [Math.round(l - flare * k + swing * k), Math.round(r + flare * k + swing * k)];
    for (let x = a; x < b; x++) {
      const u = ((x - a + 0.5) / (b - a)) * pleats;
      const front = u > pleats * 0.36 && u < pleats * 0.72;
      const at = u - Math.floor(u);
      // Every other pleat hangs a row lower.
      const row = j + (front || Math.floor(u) % 2 ? 0 : 1);
      if (!front && j === long - 1 && Math.floor(u) % 2 === 0) continue;
      let p = row % 6 === 1 ? c.line : row % 6 > 3 ? c.band : c.base;
      if (front && Math.abs(u - pleats * 0.5) < 0.2) p = towards(p, c.band, 0.6);
      if (u < pleats * 0.2) p = towards(p, SUN, 0.22);
      else if (u > pleats * 0.78) p = towards(p, DUSK, 0.42);
      if (front ? u + pleats / wide > pleats * 0.72 : at > 0.68) p = towards(p, DUSK, 0.5);
      sheet.dot(x, top + j, p);
    }
  }
}

/* ---- Hamish ---- */

/*
 * R r  the bobble      1 2 3  his tammy     4 g  the check round it
 * H D  hair            B c C  beard, light to dark      b  brows, up in the middle: he is about to cry
 * S s d n p  skin, light, middling, dark, his nose, and red
 */
const HAMISH_HEAD = `
  .......RRr........
  .......Rrr........
  ....1111222222....
  ..11112222222223..
  .11122222222222233
  .1222222222222333.
  ..333333333333333.
  ...4g4g4g4g4g4g...
  ..HDSSSbbSbbSSs...
  ..HDSbbbSSSbbbs...
  ..HDSSwkSsSwkSs...
  ..HDsswkSnnwksd...
  ..BcppSSnnnnqpd...
  ..BcBBBBqnnqBBBC..
  .BBBccccBBccccBC..
  .BcccCmmmmmmCccC..
  .BcBccccccccccBC..
  .BccBcccBcccBccC..
  ..BccBcccBccccCC..
  ..BcccCcccCcccC...
  ...BccCccCccCC....
  ....BcC.cCcC......
  .....C...C........`;
const SPORRAN = `
  .GGGGGG.
  GgGGGGgg
  FFFFFFFf
  FFFfFFff
  FFFFFFff
  FKFFKFff
  .K.fK.f.`;
const HAMISH: Paints = {
  R: rgb('#f0705a'), r: rgb('#c03c3c'), 1: rgb('#5c86a6'), 2: rgb('#35607f'), 3: rgb('#24405f'), 4: rgb('#d9443f'), g: rgb('#f1eadb'),
  H: rgb('#d9743a'), D: rgb('#9c4427'), B: rgb('#ef9450'), c: rgb('#c9642c'), C: rgb('#93402a'), b: rgb('#8a3a22'),
  S: rgb('#f0bf98'), s: rgb('#dca27a'), d: rgb('#bd7c5c'), n: rgb('#f2977c'), p: rgb('#e8907a'), q: rgb('#b86450'), w: WHITE, k: INK, t: TEAR,
  m: [98, 34, 34], M: [84, 20, 34], T: [218, 98, 96], E: [250, 244, 232],
  W: rgb('#fdf8ea'), x: rgb('#eadfcc'), v: rgb('#bfaea8'), L: rgb('#a08a80'), K: rgb('#3a2c34'), Q: rgb('#241a28'), G: rgb('#f0c04c'), F: rgb('#efe6d6'), f: rgb('#bcaaa4')
};

const HAMISH_OPEN = {
  1: `
  .BcccCMMMMMMCccC..
  .BcBccCTTTTCccBC..`,
  2: `
  .BcccCEEEEEECccC..
  .BcBcCMMMMMMCcBC..
  .BccBcCTTTTCBccC..`
};
const LINEN: Ramp = [rgb('#fffaf0'), rgb('#ece0d0'), rgb('#b8a6aa')];
const FAR_LINEN: Ramp = [rgb('#d9ccc2'), rgb('#c2b3b0'), rgb('#8c7c90')];
const HAMISH_ARM: Ramp = [rgb('#fac8a0'), rgb('#e0a27a'), rgb('#a25c48')];
const HAMISH_FAR: Ramp = [rgb('#dba680'), rgb('#c08463'), rgb('#824a42')];
const RED = ramp('#c9453d');
const BROGUE: Ramp = [rgb('#7c5a48'), rgb('#4c3630'), rgb('#2c2028')];
const SOCK: Ramp = [rgb('#fffaf0'), rgb('#e0d4c4'), rgb('#a2929c')];

/** A shirt with room in it, which he fills, open at the neck, with a lace that has given up. */
function barrelled(sheet: Sheet, top: number): void {
  const c = tonesOf(LINEN);
  const f = cutter(sheet, 0, top);
  sheet.next();
  f(c[1], -7, 0, 7, 0, 12, 2, 14, 7, 13, 11, 10, 15, -9, 15, -12, 11, -12, 4, -10, 1);
  f(c[0], -7, 0, 1, 0, -3, 5, -9, 9, -8, 15, -9, 15, -12, 11, -12, 4, -10, 1);
  f(c[3], 9, 1, 12, 2, 14, 7, 13, 11, 10, 15, 5, 15, 9, 9);
  // Under the chest, where it is tucked into the belt and hangs over it.
  f(c[2], -6, 9, 0, 10, 8, 9, 9, 10, 0, 12, -7, 10);
  f(c[2], 1, 12, 9, 11, 7, 15, 1, 15);
  for (const x of [-7, -2, 4]) crease(sheet, c[3], x, top + 14, x + 1, top + 12);
  // What there is under it, and it is warm there.
  f(HAMISH.d, -1, 3, 5, 3, 3, 9, 2, 10, 1, 9);
  f(HAMISH.c, 0, 5, 4, 5, 2, 9);
  crease(sheet, HAMISH.L, 0, top + 7, 4, top + 7);
  sheet.next();
  f(HAMISH.K, -9, 14, 11, 14, 11, 17, -9, 17);
  f(HAMISH.Q, 6, 14, 11, 14, 11, 17, -9, 17, -9, 16, 6, 16);
  f(HAMISH.G, 0, 14, 4, 14, 4, 17, 0, 17);
  f(HAMISH.K, 1, 15, 3, 15, 3, 16, 1, 16);
}

/**
 * With a man in his hands: down on his knees with him, up straight, and both arms
 * where they stop once he has let go. And after that, looking where he went.
 * Or with both of his hands over whatever has just come out of his mouth.
 */
type Caber = 'winds' | 'heaves' | 'lets' | 'looks' | 'covers';

export function hamish(m: Moment, caber?: Caber): Picture {
  const sheet = new Sheet(m.face);
  const up = m.arms === 'up' || caber === 'lets';
  const bent = caber === 'winds';
  const waist = m.sitting ? 0 : bent ? -21 : up ? -28 : -26;
  const top = waist - 17 - m.breath;
  const turn = m.phase === null ? 0 : (m.phase / 16) * Math.PI * 2;
  if (!m.sitting) {
    for (const near of [false, true]) {
      const on = near ? 1 : -1;
      const swing = m.phase === null ? 0 : Math.sin(turn) * on;
      const lift = m.phase === null ? 0 : Math.round(Math.max(0, Math.cos(turn) * on) * 3);
      // His weight is on the near one, unless there is a tree in his arms.
      const x = m.phase === null ? (near ? -6 : 7) * (up || bent || caber === 'heaves' ? 1.3 : 1) : (near ? -2 : 2) + swing * 7;
      const hip = near ? -5 : 6;
      const knee: At = [(hip + x) / 2 + (bent ? 4 : m.phase === null && near ? 0 : 1), bent ? -9 : -10 - lift * 0.6];
      shank(sheet, { hip: [hip, waist + 10], knee, foot: [x, -2 - lift], skin: near ? HAMISH_ARM : HAMISH_FAR, sock: near ? SOCK : farOf(SOCK), w: 6, from: 0.3 });
      const bare = near ? HAMISH_ARM : HAMISH_FAR;
      if (!bent) sheet.box(Math.round(knee[0]) - 3, Math.round(knee[1]) - 1, 2, 3, bare[near ? 0 : 1]);
      // A flash of red at the garter.
      const over = near ? SOCK : farOf(SOCK);
      sheet.next();
      sheet.box(x - 4, -7 - lift, 8, 2, over[0]);
      sheet.box(x + 1, -7 - lift, 3, 2, over[1]);
      sheet.box(x + (near ? -4 : 2), -5 - lift, 2, 2, near ? RED[1] : RED[2]);
      shoe(sheet, near ? BROGUE : farOf(BROGUE), INK, x, -lift, { tip: swing < -0.3 && lift > 0 });
    }
    kilt(sheet, waist, 13, -10, 12, 3, { base: rgb('#3a7a5a'), band: rgb('#24425a'), line: rgb('#e0a83e') }, up ? -2 : Math.round(Math.sin(turn) * 1.5));
    draw(sheet, HAMISH, rowsOf(SPORRAN), -2 - (up ? 1 : 0), waist + 3);
    for (const [x, y] of [[-6, 0], [-5, 1], [-4, 2], [9, 0], [8, 1], [7, 2]]) sheet.dot(x, waist + y, HAMISH.G);
  }
  const reach = (side: 1 | -1, elbow: At, to: At, grip: Grip = 'fist', way: 1 | -1 = 1) => {
    const from: At = [side < 0 ? -10 : 11, top + 5];
    const e: At = [from[0] + elbow[0], from[1] + elbow[1]];
    const h: At = [from[0] + to[0], from[1] + to[1]];
    sleeved(sheet, { from, elbow: e, hand: h, sleeve: side < 0 ? LINEN : FAR_LINEN, skin: side < 0 ? HAMISH_ARM : HAMISH_FAR, w: 9, bare: 7, ends: 'rolled', grip, size: 2, way });
  };
  const s = m.phase === null ? 0 : Math.sin(turn) * 4;
  // Both hands are wanted in front of him, so neither is drawn yet.
  if (caber === 'covers') sheet.next();
  else if (caber === 'lets') reach(1, [8, -4], [13, -20], 'open');
  else if (up) reach(1, [7, -6], [5, -23], 'open');
  else if (bent || caber === 'heaves') reach(1, [3, 9], [10, 15]);
  else if (caber === 'looks' || m.arms === 'hips' || m.arms === 'fold') reach(1, [8, 8], [0, 14]);
  else if (m.arms === 'hold') reach(1, [7, 7], [11, -9 - m.lift]);
  else if (m.talking) reach(1, [6, 8], [15, 3 - m.lift], 'palm');
  else reach(1, [3, 8], [3 + s, 20], 'loose');

  barrelled(sheet, top);

  const rows = rowsOf(HAMISH_HEAD);
  say(rows, 15, up && !m.mouth ? HAMISH_OPEN[2] : HAMISH_OPEN[m.mouth as 1 | 2]);
  if (m.blink) {
    rows[10] = rows[10].replace(/wk/g, 'ss');
    rows[11] = rows[11].replace(/wk/g, 'dd');
  }
  // It is a sad story, whichever one he is telling.
  if (m.talking || m.blink) {
    const fall = m.talking ? 12 + Math.max(0, m.lift) : 12;
    rows[fall] = rows[fall].slice(0, 5) + 't' + rows[fall].slice(6);
  }
  // His chin goes up after whoever it is.
  draw(sheet, HAMISH, rows, -8 + (caber === 'lets' ? 1 : 0), top - 16);

  if (caber === 'covers') {
    // One on top of the other, and as much of the beard as they will hold.
    reach(1, [5, 8], [-9, 1], 'flat', -1);
    reach(-1, [-5, 8], [9, -3], 'flat');
  } else if (caber === 'lets') reach(-1, [-4, -7], [-3, -23], 'open');
  else if (bent || caber === 'heaves') reach(-1, [-1, 11], [22, 13]);
  // A hand like a shelf over his eyes, once he has wiped them.
  else if (caber === 'looks') reach(-1, [-9, -4], [5, -15], 'flat');
  else if (up) reach(-1, [-7, -6], [-5, -23], 'open');
  else if (m.arms === 'fold') reach(-1, [-5, 7], [6, -5 + m.lift]);
  else if (m.arms === 'hold') reach(-1, [-7, 7], [-11, -9 - m.lift]);
  else if (m.arms === 'hips' && !m.talking) reach(-1, [-8, 9], [5, 12]);
  else if (m.talking) reach(-1, [-4, 9], [9, 6], 'flat');
  else reach(-1, [-4, 9], [-2 - s, 20], 'loose');
  return sheet.finish();
}

/* ---- Núria ---- */

/*
 * 1 2 3 g  her helmet, and the holes in it     q  its strap    H h D  hair
 * b  brows, down in the middle                 f  freckles     m  a mouth like a closed factory
 */
const NURIA_HEAD = `
  ....111122.....
  ..111122g222...
  .1111g22g22g2..
  .111g222222g23.
  112222222222233
  .3333333333333.
  .HhDSSSSSSSSs..
  .HhbbSSSSSbbb..
  .hhSSbbSbbSSs..
  .hDSwwkSwwkSs..
  .hDqSwkSSwkSnn.
  ..dqfSfSSSfSn..
  ..dSqSmmmmmSs..
  ...dqmSSSSSm...
  ....dqqqsss....`;
const NURIA: Paints = {
  1: rgb('#ffe48a'), 2: rgb('#f0c04c'), 3: rgb('#c08a34'), g: rgb('#7c5a34'), q: rgb('#8c5a52'), H: rgb('#8a5a3c'), h: rgb('#5e3b2c'), D: rgb('#3a2424'), b: rgb('#3a2024'),
  S: rgb('#f3c4a0'), s: rgb('#dfa680'), d: rgb('#bd7e60'), n: rgb('#f0a888'), f: rgb('#d9946e'), w: WHITE, k: INK, l: rgb('#c98d6c'), m: rgb('#7c2f34'), M: rgb('#5c1826'), T: rgb('#da6260'), E: rgb('#faf4e8'),
  O: rgb('#b8485a'), o: rgb('#932f44'), x: rgb('#6c2140'), W: rgb('#f1eadb'), K: rgb('#352c3c'), J: rgb('#574a60'), Q: rgb('#1c1622'), t: rgb('#cfc5b0')
};
const NURIA_OPEN = {
  1: `
  ..dSqSMMMMMSs..
  ...dqMTTTTTM...`,
  2: `
  ..dSqMEEEEEMs..
  ...dqMMMMMMM...
  ....dqTTTTs....`
};
const SHIRT: Ramp = [rgb('#c8566a'), rgb('#9c3148'), rgb('#5e1f40')];
const FAR_SHIRT: Ramp = [rgb('#86304a'), rgb('#6e2642'), rgb('#481a38')];
const GIRL: Ramp = [rgb('#fbd0aa'), rgb('#e6a67e'), rgb('#a4604c')];
const FAR_GIRL: Ramp = [rgb('#deaa88'), rgb('#c68a68'), rgb('#8a5048')];
const TROUSERS: Ramp = [rgb('#fffaec'), rgb('#eee4d4'), rgb('#b8aab0')];
const FAR_TROUSERS: Ramp = [rgb('#ddd2c8'), rgb('#cabec0'), rgb('#968a9e')];

/** A shirt a size too large, a sash a size too long, and the end of it. */
function striker(sheet: Sheet, top: number, stands: boolean): void {
  const c = tonesOf(SHIRT);
  const f = cutter(sheet, 0, top);
  // What is left over of the sash hangs where a pocket would be.
  sheet.next();
  if (stands) {
    f(NURIA.K, -7, 8, -4, 8, -5, 15, -8, 15);
    f(NURIA.J, -7, 8, -6, 8, -7, 15, -8, 15);
    for (const x of [-8, -6]) sheet.box(x, top + 15, 1, 1, NURIA.K);
  }
  sheet.next();
  f(c[1], -4, 0, 4, 0, 7, 2, 6, 8, -6, 8, -7, 2);
  f(c[0], -4, 0, -1, 0, -4, 5, -5, 8, -6, 8, -7, 2);
  f(c[3], 5, 1, 7, 2, 6, 8, 3, 8, 4, 4);
  crease(sheet, c[3], -2, top + 7, 0, top + 5);
  f(NURIA.W, -1, 0, 4, 0, 2, 3);
  f(NURIA.t, 2, 0, 4, 0, 2, 3);
  sheet.next();
  f(NURIA.K, -6, 7, 6, 7, 6, 11, -6, 11);
  f(NURIA.J, -6, 7, -2, 7, 1, 11, -2, 11, -4, 9, -6, 9);
  f(NURIA.Q, 3, 7, 6, 7, 6, 11, 4, 11);
}

export function nuria(m: Moment): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? 0 : -13;
  const top = hip - 10 - m.breath;
  if (!m.sitting) for (const near of [false, true]) {
    // One foot out, for tapping.
    const turn = m.phase === null ? null : (m.phase / 16) * Math.PI * 2;
    const on = near ? 1 : -1;
    const x = turn === null ? (near ? -3 : 5) : (near ? -1 : 1) + Math.sin(turn) * on * 5;
    const lift = turn === null ? 0 : Math.round(Math.max(0, Math.cos(turn) * on) * 2);
    const cloth = near ? TROUSERS : FAR_TROUSERS;
    leg(sheet, { hip: [near ? -3 : 3, hip + 1], knee: [((near ? -3 : 3) + x) / 2 + (turn === null ? 0 : 1), -7 - lift / 2], foot: [x, -3 - lift], cloth, w: 5, hem: 4 });
    shoe(sheet, ramp('#d9c6a4', '#a88a6c'), NURIA.g, x, -lift, { small: true, tip: lift > 0 && turn !== null && Math.sin(turn) * on < -0.3 });
    // The ribbon it is tied with.
    sheet.box(x - 1, -2 - lift, 3, 1, near ? SHIRT[1] : FAR_SHIRT[1]);
  }
  // Two plaits, tight enough to hang a ham from.
  for (const [x, out] of [[5, 1], [-6, -1]]) {
    sheet.next();
    for (let j = 0; j < 8; j++) {
      const at = x + out * Math.round(j * 0.45);
      sheet.box(at, top - 3 + j, 3, 1, j % 3 === 2 ? NURIA.D : NURIA.h);
      if (j % 3 !== 2) sheet.box(at + (j % 3), top - 3 + j, 1, 1, NURIA.H);
    }
    sheet.next();
    sheet.box(x + out * 4, top + 5, 3, 1, RED[1]);
    sheet.box(x + out * 4 + (out > 0 ? 1 : 0), top + 6, 2, 2, NURIA.h);
  }
  // The arms are the strike.
  const folded = m.arms === 'fold' || m.arms === 'hold' || m.arms === 'down';
  const y = top + 3;
  const arm = (near: boolean, elbow: At, to: At, grip?: Grip, size: Size = 1) => sleeved(sheet, { from: [near ? -5 : 5, y], elbow, hand: to, sleeve: near ? SHIRT : FAR_SHIRT, skin: near ? GIRL : FAR_GIRL, w: 5, bare: 4, ends: 'rolled', grip, size });
  if (m.arms === 'up') arm(false, [10, y - 5], [8, y - 15], 'fist');
  else if (!folded || (m.talking && m.arms !== 'hold')) arm(false, [10, y + 4], [5, y + 9], 'fist', 0);
  striker(sheet, top, !m.sitting);
  const rows = rowsOf(NURIA_HEAD);
  say(rows, 12, NURIA_OPEN[m.mouth as 1 | 2]);
  if (m.blink) {
    rows[9] = rows[9].replace(/wwk/g, 'SSS');
    rows[10] = rows[10].replace(/wk/g, 'll');
  }
  draw(sheet, NURIA, rows, -7, top - 13);
  if (m.arms === 'up') arm(true, [-10, y - 5], [-8, y - 15], 'fist');
  else if (folded && (!m.talking || m.arms === 'hold')) {
    // One over the other, and a corner at either end.
    arm(false, [9, y + 4], [-3, y + 6]);
    arm(true, [-9, y + 4], [5, y + 4], 'flat');
  } else if (m.talking) arm(true, [-6, y + 6], [8, y + 1 - m.lift], 'finger');
  else arm(true, [-10, y + 4], [-4, y + 8], 'fist', 0);
  return sheet.finish();
}

/* ---- The piper ---- */

/*
 * 1 2 3 R  his bonnet and its bobble    a A  the check round it    P p  a cheek full of air
 * B c C    a beard, light to dark
 */
const PIPER_HEAD = `
  ......RR......
  ....2222222...
  ..11222222223.
  .1122222222233
  1222222222333.
  .3333333333...
  ..aAaAaAaAa...
  ..cDSbbSSbb...
  ..cDbSSbSSSb..
  ..cDSwkSSwks..
  ..cdSwkSnwks..
  ..cBsSSSnnns..
  ..cBcSSnnnnd..
  ..ccBBBmmmC...
  ...cBcccccC...
  ...cccBccCC...
  ....cBcccC....
  .....cccC.....
  ......cC......`;
/** With a lungful in it. */
const PIPER_BLOWN: Record<number, string> = { 9: '..cDSkkSSkks..', 10: '..cPPPSSnPPs..', 11: '.cPPPPPSnnPPd.', 12: '.cPPPPPnnnnPd.', 13: '.ccpPPPpmmBC..' };
const PIPER_OPEN = {
  1: `
  ..ccBBMMMMC...
  ...cBcTTTcC...`,
  2: `
  ..ccBEEEEEC...
  ...cBMMMMMC...
  ...cccTTTCC...`
};
const PIPER: Paints = {
  1: rgb('#5a5068'), 2: rgb('#332a3a'), 3: rgb('#1f1826'), R: rgb('#d9443f'), a: rgb('#f1eadb'), A: rgb('#b8433f'), D: rgb('#241a24'), B: rgb('#5e4a48'), c: rgb('#3c2a2c'), C: rgb('#231820'), b: rgb('#241a24'),
  S: rgb('#efbc98'), s: rgb('#d9a07c'), d: rgb('#b87a5e'), n: rgb('#e8806c'), P: rgb('#ee8f7a'), p: rgb('#c9645a'), w: WHITE, k: INK, m: rgb('#5a2028'), M: rgb('#54142a'), T: rgb('#da6260'), E: rgb('#f7f0e0'),
  O: rgb('#6c8cb0'), o: rgb('#446488'), q: rgb('#2c4264'), W: rgb('#f1eadb'), G: rgb('#f0c86a'), K: rgb('#2a2230')
};
const JACKET: Ramp = [rgb('#86a4c4'), rgb('#4a6c94'), rgb('#28395f')];
const FAR_JACKET: Ramp = [rgb('#4c6a8c'), rgb('#385272'), rgb('#22304e')];
const PIPER_SKIN: Ramp = [rgb('#fac8a2'), rgb('#e0a27c'), rgb('#a05c4a')];
const HOSE: Ramp = [rgb('#fffaf0'), rgb('#e0d4c4'), rgb('#a2929c')];
const BAG: Ramp = [rgb('#7cba90'), rgb('#4a8a70'), rgb('#25504e')];
const PIPE = ramp('#4a3a46', '#2a1e2c');
const DRONE = ramp('#7a5248', '#4a3036');
const IVORY = rgb('#f1e6cc');

/** A tube with a collar or two of ivory on it. */
function pipe(sheet: Sheet, w: number, x0: number, y0: number, x1: number, y1: number, wood: Ramp, ...collars: number[]): void {
  sheet.limb(w, wood, x0, y0, x1, y1);
  for (const k of collars) {
    const [x, y] = [Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k)];
    sheet.box(x - (w >> 1), y - 1, w + (k === 1 ? 1 : 0), 2, IVORY);
  }
}

/** His sixteenths are not of a step: they are of a breath, which goes in at the top and comes out as a tune, more or less. */
export function piper(m: Moment): Picture {
  const sheet = new Sheet(m.face);
  const beat = m.phase ?? 0;
  const blowing = !m.talking && beat < 8;
  const squeeze = m.talking ? 1 : beat < 4 ? beat / 4 : beat < 8 ? 1 : 1 - (beat - 8) / 8;
  const full = m.talking ? 0 : Math.round(squeeze * 2);
  const waist = m.sitting ? 0 : -20;
  const top = waist - 10 - (blowing && beat > 1 ? 1 : 0);
  if (!m.sitting) {
    const tap = beat % 4 < 2 && !m.talking ? 1 : 0;
    for (const near of [false, true]) {
      const x = near ? -4 : 5;
      const [skin, sock, leather] = near ? [PIPER_SKIN, HOSE, PIPE] : [farOf(PIPER_SKIN), farOf(HOSE), farOf(PIPE)];
      shank(sheet, { hip: [near ? -4 : 4, -13], knee: [x + (near ? 0 : 1), -10], foot: [x, -2], skin, sock, w: 5, from: 0.24 });
      sheet.next();
      sheet.box(x - 3, -9, 6, 2, sock[0]);
      sheet.box(x + 1, -9, 2, 2, sock[1]);
      // The far one keeps time, by its toe.
      if (near || !tap) shoe(sheet, leather, INK, x, 0);
      else draw(sheet, { 1: leather[0], 2: leather[1], 3: leather[2], S: INK }, ['.....112.', '.112222SS', '11222SS..', 'SSSSS....'], x - 3, -3);
      sheet.dot(x + 1, -2, IVORY);
    }
    kilt(sheet, waist, 10, -7, 8, 2, { base: rgb('#a03448'), band: rgb('#54244a'), line: rgb('#f0c04c') });
  }
  // Three drones over the shoulder, each with an opinion.
  const shake = m.talking ? 0 : [0, 1, 0, -1][beat & 3];
  for (const [x, up, w] of [[-8, 21, 1], [-15 + shake, 18, 1], [-23, 15 + shake, 2]]) {
    pipe(sheet, w, -5 + (x + 9) * 0.3, top + 3, x, top - up, DRONE);
    pipe(sheet, w + 1, -5 + (x + 5) * 0.62, top + 2 - up * 0.62, x, top - up, DRONE, 0, 1);
  }

  const y = top + 3;
  const jacket = tonesOf(JACKET);
  const f = cutter(sheet, 0, top);
  sheet.next();
  f(jacket[1], -4, 0, 5, 0, 7, 2, 8, 6, 7, 12, -6, 12, -7, 6, -7, 2);
  f(jacket[0], -4, 0, -1, 0, -4, 6, -4, 12, -6, 12, -7, 6, -7, 2);
  f(jacket[3], 5, 1, 7, 2, 8, 6, 7, 12, 4, 12, 5, 6);
  crease(sheet, jacket[3], 2, top + 2, 2, top + 11);
  for (const j of [3, 5, 7]) sheet.box(1, top + j, 1, 1, PIPER.G);
  f(PIPER.W, 0, 0, 5, 0, 3, 3);
  sheet.next();
  f(PIPER.K, -6, 9, 8, 9, 8, 11, -6, 11);
  f(PIPER.G, 1, 9, 3, 9, 3, 11, 1, 11);
  // The chanter, and the far hand at the bottom of it.
  if (!m.talking) {
    pipe(sheet, 2, 6, y + 7, 11, y + 17, PIPE, 0.05);
    sheet.box(10, y + 17, 4, 2, IVORY);
    sleeved(sheet, { from: [6, y], elbow: [13, y + 5], hand: [10, y + 13], sleeve: FAR_JACKET, skin: farOf(PIPER_SKIN), w: 5, trim: IVORY, grip: 'fist' });
  } else {
    pipe(sheet, 2, 4, y + 8, 6, y + 19, PIPE, 0.05);
    sheet.box(5, y + 19, 4, 2, IVORY);
    sleeved(sheet, { from: [6, y], elbow: [11, y + 6], hand: [17, y - m.lift], sleeve: FAR_JACKET, skin: farOf(PIPER_SKIN), w: 5, trim: IVORY, grip: 'open' });
  }
  const rows = rowsOf(PIPER_HEAD);
  if (blowing && full) for (const [j, r] of Object.entries(PIPER_BLOWN)) rows[+j] = r;
  else if (m.blink) {
    rows[9] = rows[9].replace(/wk/g, 'SS');
    rows[10] = rows[10].replace(/wk/g, 'kk');
  }
  say(rows, 13, PIPER_OPEN[m.mouth as 1 | 2]);
  draw(sheet, PIPER, rows, -6, top - 16);
  // The bag, which is fatter than it was a moment ago, or thinner: the elbow does the work.
  const [bx, by, ry] = [1, y + 6 + (m.talking ? 2 : 0), 4 + full];
  const bag = tonesOf(BAG);
  // A sheep, to begin with, and it still has corners where the legs were.
  const [w, h] = [7 + Math.round(full * 0.5), ry];
  const g = cutter(sheet, bx, by);
  sheet.next();
  g(bag[1], -w, -1, -w + 2, -h + 1, -1, -h, 5, -h + 1, w, -h, w + 1, -h + 3, w - 1, h - 2, 4, h, -4, h, -w + 1, h - 2);
  g(bag[0], -w, -1, -w + 2, -h + 1, -1, -h, 5, -h + 1, 1, -h + 3, -3, -1, -w + 2, 1);
  g(bag[3], w, -h, w + 1, -h + 3, w - 1, h - 2, 4, h, -4, h, -w + 1, h - 2, 2, h - 2, w - 2, -1);
  if (full) crease(sheet, bag[0], 3 + bx, by - 1, 5 + bx, by - 2);
  else crease(sheet, bag[3], bx - 2, by - 1, bx + 2, by);
  for (const i of [-4, -1, 2, 5]) sheet.box(bx + i, by + h - (Math.abs(i) > 3 ? 1 : 0), 1, 2, PIPER.G);
  // The elbow does the work: over it, and as far in as it goes.
  sleeved(sheet, { from: [-5, y], elbow: [-9 - full * 0.5, y + 5], hand: m.talking ? [0, y + 10] : [9, y + 9], sleeve: JACKET, skin: PIPER_SKIN, w: 5, trim: IVORY, grip: m.talking ? 'flat' : undefined });
  if (m.talking) pipe(sheet, 2, 5, by - 3, 11, by - 9, PIPE, 1);
  else {
    pipe(sheet, 2, 4, by - ry + 1, 4, top - 2, PIPE, 0.2);
    // The near hand has the high notes.
    palmed(sheet, PIPER_SKIN, 9, y + 9, 'fist');
    for (const i of [0, 1, 2]) if ((beat + i) % 3) sheet.dot(12, y + 8 + i, PIPER_SKIN[0]);
  }
  return sheet.finish();
}

/* ---- The human tower ---- */

/* h H a head of hair   r R a red scarf round it   k eyes   S s d n p skin   c a moustache or a beard   g spectacles   E teeth   t sweat */
const HEADS = [
  // Clenched, with a moustache to do it behind.
  `
  .rRRRRr.
  rRRRRRRr
  .SbbSbbd
  .SkSSkSd
  .SSnnSSd
  .ccccccd
  .SEEEEsd
  ..sssd..`,
  // Has decided not to look.
  `
  ..hHHh..
  .hHhhhh.
  .hSSSShd
  .bbSSbbd
  .SkSSkSd
  .pSnnSpd
  .sSmmSsd
  ..sssd..`,
  // Bald, red, and holding his breath.
  `
  ..nSSS..
  .nSSSSs.
  .SSSSSSd
  .bbSSbbt
  .SkSSkSd
  .ppnnppd
  .pSmmSpd
  ..pppd..`,
  // Thinks about supper.
  `
  .rRRRRr.
  .RRRRRRr
  .hSSSShd
  .hgkgkgd
  .hggSggd
  .SSnnSSd
  .hSmmmhd
  ..hhhh..`,
  // Shouting instructions.
  `
  ..HHhh..
  .HHhhhhh
  .hbSSbhd
  .SkSSkSd
  .SSnnSSd
  .cEEEEcd
  .cMMMMcd
  ..cccc..`,
  // Has an itch.
  `
  ..HHHh..
  .HHhhhh.
  .HhSSShh
  .HSSSSSh
  .hkSSkSh
  .hSnnpSh
  .hSmmSsh
  .h.sss.h`
].map(rowsOf);
const SCALPS = [['#4a3340', '#6a4a50'], ['#8a5630', '#b8794a'], ['#a59ca8', '#cfc8cc'], ['#c9642c', '#e88a48'], ['#5e3b2c', '#8a5a3c'], ['#e4d8c0', '#fff6e0']] as const;
const SKINS = ['#ecb890', '#cf9468', '#f4c8a8', '#e09a7c', '#9c6648', '#d0745e'].map(rgb);
const CLOTH: Paints = {
  // The light lies along their shoulders, so that a floor of them can be told from the next.
  P: rgb('#ee8a86'), O: rgb('#c8505c'), o: rgb('#99344a'), q: rgb('#6c2140'), J: rgb('#4a3e58'), K: rgb('#2a2232'), k: rgb('#17121e'), Q: rgb('#4a1a36'), T: rgb('#fbf5e6'), t: rgb('#e0d4c6'), v: rgb('#b0a0a8'), S: rgb('#e6ac86'), g: rgb('#7c5a44')
};
const paintFor = (skin: number, hair: number): Paints => {
  const s = SKINS[skin % SKINS.length];
  const [h, H] = SCALPS[hair % SCALPS.length].map(rgb);
  return {
    S: towards(s, SUN, 0.14), s: towards(s, DUSK, 0.12), d: towards(s, DUSK, 0.3), n: towards(s, [240, 110, 96], 0.4), p: towards(s, [226, 80, 84], 0.45),
    h, H, b: towards(h, INK, 0.45), c: towards(h, INK, 0.1), r: rgb('#a82e3a'), R: rgb('#e0524a'), k: INK, g: rgb('#4a3a52'), m: [104, 40, 48], M: [84, 20, 38], E: WHITE, t: TEAR
  };
};
/** Shoulders at the top, feet at the bottom, and room between the feet for somebody's head. His knees are not quite straight, and neither is he. */
const STOREY = `
  ..PPSSPO..
  PPPOoSoOOq
  OPOoooooqq
  OOoooooqqq
  .OoooooqQ.
  .OooqqqqQ.
  .JKKKKKKk.
  .JJKKKKkk.
  .kJKKKkkk.
  .TTTttttv.
  .TTTtvttv.
  TTTt.vtttv
  TTt...tttv
  TTv...tvvv
  TTt....ttv
  .Tt....tv.
  .Tt....tv.
  TTv....vvv
  ggg....gkk`;
const CHILD = `
  .PPSSOq.
  PPOoooqq
  OOooooqq
  .OooooqQ
  .JKKKKk.
  .JJKKkk.
  .TTttvv.
  TTt..ttv
  TT....tv
  TT....tv
  tv....vv
  gg....gk`;
const SLEEVE: Ramp = [rgb('#d0606e'), rgb('#a4384c'), rgb('#661f40')];
const SHADED: Ramp = [rgb('#8c3048'), rgb('#74263f'), rgb('#4a1a36')];

const stock = new Map<string, Picture>();
/** A picture made the first time it is asked for. */
function once(name: string, make: () => Picture): Picture {
  const known = stock.get(name);
  if (known) return known;
  const made = make();
  stock.set(name, made);
  return made;
}
const sheetFor = (draws: (sheet: Sheet) => void, face: 1 | -1 = 1): Picture => {
  const sheet = new Sheet(face, 44, 44);
  sheet.modelled = true;
  draws(sheet);
  return sheet.finish();
};

const headOf = (i: number, shouts = false) => once(`head${i}${shouts}`, () => sheetFor(s => {
  const rows = [...HEADS[i % HEADS.length]];
  // From the moustache down it is all mouth.
  if (shouts) rows.splice(5, 2, '.cEEEEcd', '.SMMMMsd');
  draw(s, paintFor(i * 5 + (i >> 2), i * 7 + (i >> 1)), rows, -4, -7);
}));
/** Somebody standing on somebody: which arm goes round whom, or -1 or 1 for an end of the row, who keeps one arm to himself. */
const bodyOf = (end: number) => once(`body${end}`, () => sheetFor(s => {
  for (const side of [-1, 1] as const) if (end === side || end === 2) sleeved(s, { from: [side * 4, -17], elbow: [side * 9, -13], hand: [side * 5, -9], sleeve: side < 0 ? SLEEVE : SHADED, skin: side < 0 ? GIRL : FAR_GIRL, w: 4, grip: 'fist', size: 0 });
  draw(s, CLOTH, rowsOf(STOREY), -5, -19);
}));
/** An arm along the shoulders of whoever stands next. */
const yoke = () => once('yoke', () => sheetFor(s => {
  s.next();
  facet(s, SLEEVE[1], 1, 0, 7, 1, 7, 3, 1, 4);
  facet(s, SLEEVE[0], 1, 0, 7, 1, 7, 2, 1, 2);
  facet(s, CLOTH.P as Paint, 1, 0, 7, 0, 7, 1, 1, 1);
  s.next();
  s.box(8, 1, 3, 2, GIRL[1]);
  s.box(8, 1, 2, 1, GIRL[0]);
}));
/** A foot with nothing on, and a dark line under it, which is the weight of him. */
const barefoot = (side: 1 | -1) => once(`foot${side}`, () => sheetFor(s => {
  s.next();
  s.box(-2, -3, 3, 2, CLOTH.t);
  s.box(-2, -1, 4, 2, GIRL[1]);
  s.box(-2, -1, 3, 1, GIRL[0]);
  s.box(1, 0, 1, 1, GIRL[2]);
}, side));
/** Bread with tomato, whole or bitten, in somebody's hand. */
const slice = (bitten: 0 | 1) => once(`slice${bitten}`, () => sheetFor(s => {
  draw(s, { R: rgb('#e0503f'), r: rgb('#ff9a78'), c: rgb('#f0cc8c'), C: rgb('#b57f46') }, rowsOf(bitten ? '..RrR. .RRRRR cccccc .CCCC.' : '.RrRR. RRRRrR cccccc .CCCC.'), -3, -4);
  s.next();
  s.box(0, 0, 3, 2, GIRL);
}));
const child = () => once('child', () => sheetFor(s => {
  for (const side of [-1, 1] as const) sleeved(s, { from: [side * 3, -10], elbow: [side * 7, -7], hand: [side * 4, -3], sleeve: side < 0 ? SLEEVE : SHADED, skin: side < 0 ? GIRL : FAR_GIRL, w: 3, grip: 'fist', size: 0 });
  draw(s, CLOTH, rowsOf(CHILD), -4, -12);
}));

/** An uncle seen from the side, with his whole weight in it. */
const pusher = (i: number, face: 1 | -1) => once(`push${i}${face}`, () => sheetFor(s => {
  const cloth: Ramp = i % 2 ? SLEEVE : [rgb('#b85668'), rgb('#8c2e44'), rgb('#561c3c')];
  const c = tonesOf(cloth);
  const skin = ramp(`rgb(${SKINS[(i * 5) % 5].map(Math.round).join()})`);
  // The front one bent, the back one as straight as a prop.
  leg(s, { hip: [-3, -9], knee: [3, -7], foot: [0, -3], cloth: FAR_TROUSERS, w: 5 });
  shoe(s, ramp('#a88a6c'), CLOTH.k as Paint, 0, 0, { small: true });
  leg(s, { hip: [-5, -9], knee: [-7, -6], foot: [-12, -3], cloth: TROUSERS, w: 6, hem: 5 });
  shoe(s, ramp('#d9c6a4', '#a88a6c'), CLOTH.g as Paint, -12, 0, { small: true });
  sleeved(s, { from: [4, -16], elbow: [9, -15], hand: [14, -19], sleeve: SHADED, skin, w: 4, grip: 'flat', size: 0 });
  // A back like a table that has been told to hold.
  s.next();
  facet(s, c[1], -8, -13, -1, -20, 5, -18, 6, -13, 0, -8, -6, -7);
  facet(s, c[0], -8, -13, -1, -20, 3, -19, -4, -13, -7, -10);
  facet(s, c[3], 6, -15, 6, -13, 0, -8, -6, -7, -5, -9, 1, -11);
  s.next();
  facet(s, CLOTH.K as Paint, -9, -12, -6, -14, -1, -8, -5, -6);
  facet(s, CLOTH.J as Paint, -9, -12, -6, -14, -5, -12, -8, -10);
  draw(s, paintFor(i * 5, i * 3 + 1), HEADS[[0, 4, 2, 5, 3, 1][i % 6]], 1, -24);
  sleeved(s, { from: [0, -15], elbow: [5, -11], hand: [13, -14], sleeve: cloth, skin, w: 5, bare: 4, ends: 'rolled', grip: 'flat', size: 0 });
}, face));

/** Uncle Pere, at the very bottom, in the middle, after seven courses. */
const PERE = `
  ...ShhhhhS...
  ..nSSSSSSSs..
  .nSSSSSSSSSd.
  .bbbbSSbbbbd.
  .SSwkSSwkSSdt
  .SSSSSnSSSSd.
  .pppSnnnSppd.
  hpHHHHHHHHphd
  hHHHHHHHHHHhd
  .hcEkEkEkchd.
  .hhcccccchhd.
  ..hhhhhhhhd..`;
const PERE_OPEN: Record<1 | 2, string> = { 1: '.hcMMMMMMchd.', 2: '.hcEMMMMEchd.' };
const pere = (mouth: 0 | 1 | 2) => once(`pere${mouth}`, () => sheetFor(s => {
  const skin: Ramp = [rgb('#f2a484'), rgb('#d0745e'), rgb('#86403e')];
  for (const side of [1, -1] as const) {
    // He has got down to it, and will need a hand up.
    leg(s, { hip: [side * 4, -9], knee: [side * 9, -7], foot: [side * 7, -3], cloth: side < 0 ? TROUSERS : FAR_TROUSERS, w: 6 });
    s.next();
    s.box(side * 7 - 3, -1, 6, 1, CLOTH.t);
    s.box(side * 7 - 3, 0, 6, 1, CLOTH.g);
    sleeved(s, { from: [side * 7, -13], elbow: [side * 13, -11], hand: [side * 10, -21], sleeve: side < 0 ? SLEEVE : SHADED, skin: side < 0 ? skin : farOf(skin), w: 6, bare: 5, ends: 'rolled', grip: 'open' });
  }
  const c = tonesOf(SLEEVE);
  s.next();
  facet(s, c[1], -6, -16, 6, -16, 10, -14, 10, -7, -10, -7, -10, -14);
  facet(s, c[0], -6, -16, -2, -16, -6, -7, -10, -7, -10, -14);
  facet(s, c[3], 7, -16, 10, -14, 10, -7, 5, -7);
  s.next();
  facet(s, CLOTH.K as Paint, -10, -9, 10, -9, 9, -5, -9, -5);
  facet(s, CLOTH.J as Paint, -10, -9, -4, -9, 0, -5, -5, -5, -7, -7, -10, -7);
  facet(s, CLOTH.k as Paint, 6, -9, 10, -9, 9, -5, 6, -5);
  const rows = rowsOf(PERE);
  if (mouth) rows[9] = PERE_OPEN[mouth];
  draw(s, { ...paintFor(5, 2), w: WHITE }, rows, -6, -24);
}));

/*
 * Núria once she is up there, where there is no room for detail.
 */
const NURIA_SMALL = `
  ..11122...
  .1122g22..
  1122222g3.
  .3333333..
  .hSSSSSd..
  hhkSSkSd..
  h.SSnSSd..
  .hSmmmSd..
  h..sss....`;
const TOP: Look = {
  tall: 0.36,
  own: m => sheetFor(s => {
    draw(s, CLOTH, rowsOf(CHILD), -4, -11);
    for (const side of [-1, 1] as const) {
      const wave = m.talking && side > 0 ? m.lift : 0;
      if (m.arms === 'fold') {
        // Head down, and both hands on her helmet.
        sleeved(s, { from: [side * 3, -10], elbow: [side * 9, -13], hand: [side * 5, -20], sleeve: side < 0 ? SLEEVE : SHADED, skin: side < 0 ? GIRL : FAR_GIRL, w: 3, bare: 3, ends: 'rolled', grip: 'flat', size: 0, way: side < 0 ? 1 : -1 });
      } else if (side > 0 && m.arms === 'hold') {
        // As far as she goes, which is not as far as the hat.
        sleeved(s, { from: [3, -10], elbow: [8, -14], hand: [13, -23], sleeve: SHADED, skin: FAR_GIRL, w: 3, bare: 3, ends: 'rolled', grip: 'open', size: 0 });
      } else {
        sleeved(s, { from: [side * 3, -10], elbow: [side * 9, -13], hand: [side * 7 + wave, -21], sleeve: side < 0 ? SLEEVE : SHADED, skin: side < 0 ? GIRL : FAR_GIRL, w: 3, bare: 3, ends: 'rolled', grip: 'open', size: 0 });
      }
    }
    const rows = rowsOf(NURIA_SMALL);
    if (m.blink) rows[5] = rows[5].replace(/k/g, 'd');
    if (m.mouth) rows[7] = '.hSMMMSd..';
    draw(s, { ...NURIA, d: NURIA.s }, rows, -5, -19);
  }, m.face)
};

/** How many stand abreast on each floor, from the ground up, and how high their shoulders are, in pixels. */
const FLOORS = [[4, 26], [3, 45], [2, 64]] as const;
const ABREAST = 11;

/** Whoever answers for all of them has a hand on nobody's ankle: the last man of the second row. Uncle Pere speaks for himself. */
const VOICE = [1, 2] as const;
const HIS: readonly LineKey[] = ['lesson.heard', 'lesson.tower2', 'claim.pere'];
/** Where in the tower a line comes from, from the middle of its foot. */
export const calledFrom = (line: LineKey | null): { x: number; y: number; pere: boolean } => (line && HIS.includes(line) ? { x: 0, y: -4, pere: true } : { x: (VOICE[1] - 1) * ABREAST * 2 + 8, y: -FLOORS[VOICE[0]][1] * 2 - 4, pere: false });

/** The human tower: everybody's uncle at the bottom, and floors of people on their shoulders. `up` is all of it, with a girl on top, who is three metres short of the hat, and `score` is what the uncles with a hand free make of a throw. In the middle of the third row there is nobody, with an arm round him from either side; `third` is how much of him there is to be seen. */
export function drawTower(ctx: Ctx, x: number, y: number, up: boolean, talking: 'pere' | 'row' | null, clock: number, girl: 'speaks' | 'reaches' | 'ducks' = 'reaches', score?: string, third = 0): void {
  const lean = Math.sin(clock * 1.7) * (up ? 1.1 : 0.7);
  const put = (p: Picture, px: number, py: number) => stamp(ctx, p.canvas, x + Math.round(px) * 2, y + Math.round(py) * 2, p.ox, p.oy);
  /** The higher, the farther. */
  const sway = (high: number) => lean * (high / 27) ** 1.4 * 0.7;
  const wide = Math.sin(clock * 13) > 0.2;
  const strain = (i: number) => (Math.sin(clock * 3 + i * 2.1) > 0.5 ? 1 : 0);
  oval(ctx, 'rgba(38,26,52,0.24)', x + 4, y, 62, 8);
  if (up) {
    const p = figure(TOP, { clock, arms: ({ speaks: 'up', reaches: 'hold', ducks: 'fold' } as const)[girl], talking: girl === 'speaks' });
    put(p, sway(86), girl === 'ducks' ? -72 : -75);
    put(child(), sway(75), -63);
    put(headOf(5), sway(75), -75 - strain(3));
  }
  FLOORS.map((f, i) => [...f, i] as const).reverse().forEach(([n, high, f]) => {
    const at = (i: number) => sway(high) + (i - (n - 1) / 2) * ABREAST;
    const nobody = (i: number) => n === 3 && i === 1;
    const faintly = (paint: () => void) => {
      if (!third) return;
      ctx.save();
      ctx.globalAlpha = third;
      paint();
      ctx.restore();
    };
    for (let i = 0; i < n; i++) if (!nobody(i)) put(bodyOf(i === 0 ? -1 : i === n - 1 ? 1 : 0), at(i), 19 - high);
    if (n === 3) faintly(() => put(bodyOf(0), at(1), 19 - high));
    for (let i = 0; i < n - 1; i++) put(yoke(), at(i), -high);
    // Whoever stands on them has taken his shoes off, out of manners.
    const over = FLOORS[f + 1];
    if (over) for (let i = 0; i < over[0]; i++) if (over[0] !== 3 || i !== 1 || third > 0.5) for (const side of [-1, 1] as const) put(barefoot(side), sway(over[1]) + (i - (over[0] - 1) / 2) * ABREAST + side * 3, -high);
    for (let i = 0; i < n; i++) if (!nobody(i)) put(headOf(f * 4 + i, talking === 'row' && wide && f === VOICE[0] && i === VOICE[1]), at(i), -high - strain(f * 4 + i));
    if (n === 3) faintly(() => {
      put(headOf(f * 4 + 1), at(1), -high);
      put(raised(1), at(1) + 5, 2 - high - (Math.sin(clock * 6) > 0 ? 1 : 0));
    });
    if (!up || score) return;
    // Every other one has a slice of what it was all about, and takes his time over it.
    for (let i = (f + 1) % 2; i < n; i += 2) {
      const lap = (clock * 0.6 + i * 0.37 + f * 0.61) % 3;
      const bite = lap > 2.2;
      put(slice(bite ? 1 : 0), at(i) + (bite ? 3 : 5), -high + (bite ? 1 : 6));
      if (lap > 2.4) for (const q of [0, 1]) slab(ctx, '#f3dca8', x + Math.round(at(i) + 1 + q * 4) * 2, y - high * 2 + 4 + Math.round((lap - 2.4) * 14) * 2 + q * 4, 2, 2);
    }
  });
  // One of them a side and no more: with three there was nothing down here but shins.
  for (const face of [1, -1] as const) put(pusher(face > 0 ? 0 : 1, face), -face * (24 - strain(face)), 1);
  put(pere(talking === 'pere' ? (wide ? 2 : 1) : 0), 0, 1);
  if (!score) return;
  for (const [side, high, out] of [[-1, 47, 11], [1, 47, 11], [-1, 28, 17]] as const) {
    const [px, py] = [Math.round(sway(high)) + side * (out + 12), -high - 14];
    put(raised(side), sway(high) + side * out, 2 - high);
    put(board(), px, py + 8);
    // One of them has it the wrong way up.
    words(ctx, score === '9' && high < 30 ? '6' : score, x + px * 2, y + py * 2 + 11, 18, '#a83a4c');
  }
}

/** An arm with a verdict at the end of it. */
const raised = (side: 1 | -1) => once(`raised${side}`, () => sheetFor(s => {
  sleeved(s, { from: [2, 1], elbow: [8, 0], hand: [12, -9], sleeve: SLEEVE, skin: GIRL, w: 4, bare: 3, ends: 'rolled', grip: 'fist', size: 0 });
}, side));
const board = () => once('board', () => sheetFor(s => {
  s.next();
  s.box(-6, -14, 13, 14, ramp('#fdf3d6', '#d9c8a8'));
  s.box(-5, -13, 11, 12, rgb('#fdf3d6'));
}));

/** The crate she has declared a picket line, and what she has to say on it, on a stick. */
export function crate(ctx: Ctx, x: number, y: number): void {
  const p = once('crate', () => sheetFor(s => {
    const wood = ramp('#b98a54', '#8f643a');
    s.next();
    s.box(-9, -8, 18, 9, CLOTH.g);
    for (const j of [-8, -5, -2]) {
      s.next();
      s.box(-9, j, 18, 3, wood);
    }
    for (const i of [-9, 6]) {
      s.next();
      s.box(i, -8, 3, 9, wood);
      for (const j of [-7, -4, -1]) s.dot(i + 1, j, CLOTH.K);
    }
    // Somebody's oranges came in it.
    s.next();
    s.box(-2, -5, 4, 3, rgb('#e8963c'));
    s.dot(0, -6, rgb('#4f8a52'));
    s.dot(-1, -5, rgb('#ffd28a'));
  }));
  stamp(ctx, p.canvas, x, y, p.ox, p.oy);
}

export function placard(ctx: Ctx, x: number, y: number): void {
  const p = once('placard', () => sheetFor(s => {
    s.limb(2, ramp('#a8743e', '#7d5638'), 0, -12, 0, 0);
    s.next();
    s.box(-7, -20, 14, 11, ramp('#fdf3d6', '#d9c8a8'));
    s.box(-6, -19, 12, 9, rgb('#fdf3d6'));
    s.dot(-6, -19, CLOTH.K);
    s.dot(5, -19, CLOTH.K);
    // A corner of it has been out in the rain.
    s.dot(6, -10, rgb('#c4ab8c'));
    s.dot(5, -10, rgb('#c4ab8c'));
    s.dot(6, -11, rgb('#c4ab8c'));
  }));
  stamp(ctx, p.canvas, x, y, p.ox, p.oy);
}

/** A parasol with its handle in the air, or rather the other way round: it is not to keep anything off, it is to catch somebody. */
const PARASOL = [`
  ..kk..
  .kRrk.
  .kRrk.
  .kWwk.
  .kRrk.
  .kRrk.
  .kWwk.
  .kRrk.
  ..kk..
  ..hh..
  ..hh..
  ..hh..
  ..hh..
  ..hh..`, `
  .kk..........kk.
  kRRkk..hh..kkrrk
  kRRWWkkhhkkwwrrk
  .kRRWWRhhrwwrrk.
  ..kRRWRRrrwrrk..
  ...kkRWRrwrkk...
  .....kkkkkk.....
  .......hh.......
  .......hh.......
  .......hh.......`, `
  .................hhh...............
  ................hh.hh..............
  ................hh.hh..............
  ................hh.................
  .k..............hh..............k..
  kRkk............hh............kkrk.
  kRRWkk..........hh..........kkwrrk.
  .kRRWWkkkk......hh......kkkkwwrrk..
  .kRRRWWWRRkkkkkkhhkkkkkkRRwwwrrrk..
  ..kRRRWWWRRRRWWWhhWWrrrrrwwwrrrk...
  ..kRRRRWWWRRRRWWWWWrrrrrwwwrrrrk...
  ...kRRRRWWWRRRWWWWwrrrrwwwrrrrk....
  ....kkRRRWWWRRRWWWwrrrwwwrrrkk.....
  ......kkRRWWWRRWWwwrrwwwrrkk.......
  ........kkkRWWRRWwrrwwrkkk.........
  ...........kkkkkkkkkkkkk...........
  ................kk.................
  ................kk.................`];
const PARASOL_PAINT = { k: '#4a2032', R: '#f0705e', r: '#b83a44', W: '#fff6e2', w: '#d9c4b8', h: '#a8703c' };
/** Held up by somebody in the front row. `age` is how long ago he saw that he would be needed. */
export function parasol(ctx: Ctx, x: number, y: number, age: number, clock: number): void {
  const how = age < 0.7 ? 0 : age < 0.85 ? 1 : 2;
  const rows = rowsOf(PARASOL[how]);
  // Left a bit. Right a bit.
  const px = x + Math.round(Math.sin(clock * 1.9) * (how === 2 ? 5 : 0)) * PIXEL;
  picture(ctx, rows, PARASOL_PAINT, px - rows[0].length, y - rows.length * PIXEL + 12);
  // Two hands and a pair of sleeves.
  slab(ctx, '#33263c', px - 10, y + 20, 20, 40, 4);
  slab(ctx, '#5c4a6c', px - 10, y + 20, 4, 30);
  slab(ctx, '#6d4a52', px - 6, y + 12, 12, 10, 2);
  slab(ctx, '#8d6468', px - 6, y + 12, 4, 6);
}

/** Two people in a lit window on the far side of everything, with a cup each. */
const TEA = `
  ...............kkk...................
  ...............kRk...................
  ....kkkkkkkkkkkkRkkkkkkkkkkkkkkkk....
  ...kRRRRRRRRRRRRRRRRRRRRRRRRRRRRrk...
  ..kRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRrk..
  .krrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrk.
  ..kbkkkkkkkkkkkkkkkkkkkkkkkkkkkkkbk..
  ..kbkyyyyyyyyyyYYYYYyyyyyyyyyyyykbk..
  ..kbkyyyyyyyyyYYYYYYYyyyyyyyyyyykbk..
  ..kbkyyyWWWyyyYYYYYYYyyynnnnyyyykbk..
  ..kbkyyWWWWWyyYYYYYYYyynnnnnnyyykbk..
  ..kbkyyWSSkSyyYYYYYYYyyskSSWWyyykbk..
  ..kbkyyWSSSSSyYYYYYYYyysSSSWWWyykbk..
  ..kbkyyWWWWWyyYYYYYYYyyySSSWWWyykbk..
  ..kbkyyaWWWaayyYYYYYyyyooOooWoyykbk..
  ..kbkyaaaWaaaayYYYYyyyooooOoooyykbk..
  ..kbkaaaaaaaaayyyyyyyoooooOooooykbk..
  ..kbkkkkkkkkkkkkkkkkkkkkkkkkkkkkkbk..
  ..kbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbk..
  ..kbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbk..`;
const TEA_PAINT = {
  k: '#2a1e34', R: '#8a4a52', r: '#63344a', b: '#3f5a6c', y: '#f6b860', Y: '#ffe6a0', W: '#fffaf0', S: '#f0bc98', s: '#e0a080', n: '#2f4c74', a: '#3f7a94', o: '#f2c23c', O: '#a5661f'
};
export function drawTea(ctx: Ctx, x: number, y: number, age: number, clock: number): void {
  // A bit of quay, going dark, and the water it is on.
  poly(ctx, '#2f4458', x - 90, y + 6, x - 66, y - 2, x + 62, y - 2, x + 84, y + 6);
  poly(ctx, '#57697a', x - 66, y - 2, x + 62, y - 2, x + 66, y, x - 70, y);
  glow(ctx, x, y - 20, 62, '255,214,130');
  picture(ctx, TEA, TEA_PAINT, x - 37, y - 40);
  for (let i = 0; i < 5; i++) slab(ctx, i % 2 ? '#ffd98a' : '#f2b255', x - 16 + i * 2 + Math.round(Math.sin(clock * 2 + i * 1.7) * 2) * 2, y + 6 + i * 4, 30 - i * 5, 2);
  // Up they go, and there they meet.
  const up = Math.round(Math.max(0, Math.min(1, (age - 0.6) * 1.6)) * 4) * PIXEL;
  for (const [side, sleeve, cup, shade] of [[1, '#3f7a94', '#ffffff', '#a9b6c4'], [-1, '#f2c23c', '#f0705e', '#a83c4a']] as const) {
    // From its middle, a hand's breadth out from between them.
    const at = x + 1 - side * (up ? 5 : 9);
    stroke(ctx, sleeve, 4, at - side * 8, y - 10, at - side * 3, y - 9 - up);
    slab(ctx, '#2a1e34', at - 5, y - 17 - up, 10, 10);
    slab(ctx, cup, at - 3, y - 15 - up, 6, 6);
    slab(ctx, shade, at + 1, y - 13 - up, 2, 4);
    if (up) slab(ctx, '#fff6e0', at, y - 22 - up, 2, 3);
  }
}

/** For the test. */
export const FIESTA: readonly Drawing[] = [
  ...drawings(HAMISH, HAMISH_HEAD, ...Object.values(HAMISH_OPEN), SPORRAN), ...drawings(NURIA, NURIA_HEAD, ...Object.values(NURIA_OPEN), NURIA_SMALL),
  ...drawings(PIPER, PIPER_HEAD, ...Object.values(PIPER_BLOWN), ...Object.values(PIPER_OPEN)), ...HEADS.flatMap((rows, i) => drawings(paintFor(i, i), rows)),
  ...drawings({ ...paintFor(5, 2), w: WHITE }, PERE, ...Object.values(PERE_OPEN)), ...drawings(CLOTH, STOREY, CHILD)
];
