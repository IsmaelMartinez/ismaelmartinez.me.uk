/** Who the square is full of: Hamish, Núria, a piper, and thirty people standing on one another. */
import { words } from './brush';
import { glow, oval, PIXEL, poly, slab, stamp, stroke, type Ctx } from './pixels';
import { figure, ramp, rgb, Sheet, towards, DUSK, SUN, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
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

/** An arm: sleeve to the elbow, then bare. The elbow goes where it is told. */
function arm(sheet: Sheet, from: At, elbow: At, hand: At, sleeve: Ramp, skin: Ramp, thick: number, bare: number): void {
  sheet.limb(bare, skin, ...elbow, ...hand);
  sheet.limb(thick, sleeve, ...from, ...elbow);
}

/** Pleats at the sides, a flat front, and the lines of a tartan running through both. */
function kilt(sheet: Sheet, top: number, long: number, l: number, r: number, flare: number, c: { base: Paint; band: Paint; line: Paint }, swing = 0): void {
  sheet.next();
  for (let j = 0; j < long; j++) {
    const k = j / (long - 1);
    const [a, b] = [Math.round(l - flare * k + swing * k), Math.round(r + flare * k + swing * k)];
    for (let x = a; x < b; x++) {
      const u = (x - a) / (b - a);
      const pleat = Math.floor(u * 10);
      const fold = Math.floor(((x + 1 - a) / (b - a)) * 10) !== pleat;
      const front = pleat > 3 && pleat < 8;
      let p = c.base;
      if (j % 6 === 3 || j % 6 === 4) p = c.band;
      if (front && (pleat === 5 || pleat === 6) && !fold) p = towards(p, c.band, 0.5);
      if (j % 6 === 1) p = c.line;
      if (front && fold && pleat === 5) p = j % 6 === 1 ? towards(c.line, SUN, 0.4) : towards(p, c.line, 0.6);
      p = u < 0.18 ? towards(p, SUN, 0.16) : u > 0.76 ? towards(p, DUSK, 0.34) : p;
      if (!front && fold) p = towards(p, DUSK, 0.45);
      if (j === long - 1) p = towards(p, DUSK, 0.36);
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
const HAMISH_TRUNK = `
  ......WWWWWWWWWWWWx......
  ...WWWWWWWWWWWWWWWxxv....
  ..WWWWWWWWWWWWxxxxxxvv...
  .WWWWWWWWWWxxxxxxxxxxvv..
  .WWWWWWWWxxxxxxxxxxxxxvv.
  WWWWWWWxxxxxxxxxxxxxxxvv.
  WWWWWWxxxxxxxvLxxxxxxxxvv
  WWWWWxxxxxxxxxvLxxxxxxxvv
  WWWWxxxxxxxxxvLxxxxxxxxvv
  WWWxvxxxxxxxxxxxxxxxxvxvv
  .WWWxvvxxxxxxxxxxxxxvxxv.
  .WWWWxxvvxxxxxxxxxvvxxxv.
  ..WWWWxxxxxxxxxxxxxxxxvv.
  ..WWWxxvxxxxxxxxxvxxxvvv.
  ..vWWxxxvxxxxxxxvxxxvvv..
  ..KKKKKKKKKKGGGKKKKKKKQ..
  ..KQKKKKKKKKGQGKKKKKKKQ..`;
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
const HAMISH_SLEEVE = ramp('#eadfcc', '#cfc0b2');
const HAMISH_ARM = ramp('#e9b48c', '#c98d68');
const INK_SKIN: Paint = rgb('#8a4c40');
const RED = ramp('#c9453d');
const BROGUE = ramp('#4a3630');
const SOCK = ramp('#f1eadb', '#cfc0b2');

/**
 * With a man in his hands: down on his knees with him, up straight, and both arms
 * where they stop once he has let go. And after that, looking where he went.
 * Or with both of his hands over whatever has just come out of his mouth.
 */
type Caber = 'winds' | 'heaves' | 'lets' | 'looks' | 'covers';

export function hamish(m: Moment, caber?: Caber): Picture {
  const sheet = new Sheet(m.face);
  const up = m.arms === 'up' || caber === 'lets';
  const waist = m.sitting ? 0 : caber === 'winds' ? -21 : up ? -28 : -26;
  const top = waist - 17 - m.breath;
  if (!m.sitting) {
    for (const [x, near] of [[6.5, false], [-6.5, true]] as const) {
      const foot = x * (up ? 1.35 : 1);
      const skin = near ? HAMISH_ARM : ramp('#d09a74');
      sheet.limb(8, skin, x, -16, foot, -12);
      // A knee that is outdoors all year.
      sheet.box(foot - 1, -12, 3, 1, towards(skin[1], HAMISH.p, 0.7));
      const sock = near ? SOCK : ramp('#cfc0b2');
      sheet.limb(7, sock, foot, -7, foot, -5);
      sheet.next();
      sheet.box(foot - 4, -10, 9, 2, sock);
      sheet.box(foot + (near ? -4 : 3), -8, 2, 3, RED);
      sheet.next();
      sheet.box(foot - 4, -3, 8, 1, BROGUE);
      sheet.box(foot - 4, -2, 11, 2, BROGUE);
      sheet.box(foot - 4, 0, 11, 1, INK);
      sheet.dot(foot + 2, -3, HAMISH.f);
    }
    kilt(sheet, waist, 13, -11, 13, 3, { base: rgb('#3f7a5c'), band: rgb('#28495a'), line: rgb('#d9a33f') }, up ? -2 : 0);
    draw(sheet, HAMISH, rowsOf(SPORRAN), -2 - (up ? 1 : 0), waist + 3);
    for (const [x, y] of [[-6, 0], [-5, 1], [-4, 2], [9, 0], [8, 1], [7, 2]]) sheet.dot(x, waist + y, HAMISH.G);
  }
  const reach = (side: 1 | -1, elbow: At, hand: At, open = false) => {
    const from: At = [side * 10.5, top + 5];
    const e: At = [from[0] + elbow[0], from[1] + elbow[1]];
    const h: At = [from[0] + hand[0], from[1] + hand[1]];
    const skin = side < 0 ? HAMISH_ARM : ramp('#dba680', '#b97f60');
    sheet.limb(7, skin, ...e, (e[0] + h[0]) / 2, (e[1] + h[1]) / 2);
    sheet.limb(5, skin, (e[0] + h[0]) / 2, (e[1] + h[1]) / 2, ...h);
    sheet.join();
    sheet.box(h[0] - 3, h[1] - 2, 6, 5, skin);
    if (!open) for (const x of [-1, 1]) sheet.dot(h[0] + x, h[1] + 2, INK_SKIN);
    if (!open) sheet.box(h[0] + (side < 0 ? 1 : -3), h[1] - 2, 2, 3, skin[0]);
    if (open) for (const [x, y] of [[-3, -3], [-3, -4], [-1, -4], [-1, -5], [1, -4], [1, -5], [3, -3], [3, -2]]) sheet.dot(h[0] + x, h[1] + y, skin);
    // Hair on the arm, like a doormat.
    for (const [k, off] of [[0.35, 1], [0.6, -1]]) sheet.dot(e[0] + (h[0] - e[0]) * k + off, e[1] + (h[1] - e[1]) * k, HAMISH.B);
    sheet.limb(8, HAMISH_SLEEVE, ...from, ...e);
    sheet.next();
    const flat = Math.abs(h[0] - e[0]) > Math.abs(h[1] - e[1]);
    if (flat) sheet.box(e[0] + (h[0] > e[0] ? 2 : -3), e[1] - 4, 2, 8, HAMISH_SLEEVE);
    else sheet.box(e[0] - 5, e[1] + (h[1] > e[1] ? 1 : -4), 10, 3, HAMISH_SLEEVE);
  };
  if (caber === 'covers') reach(1, [9, 7], [-7, -5]);
  else if (caber === 'lets') reach(1, [9, -4], [13, -19], true);
  else if (up) reach(1, [7, -6], [5, -22], true);
  else if (caber === 'winds' || caber === 'heaves') reach(1, [1, 9], [8, 14]);
  else if (caber === 'looks') reach(1, [8, 9], [0, 14]);
  else if (m.arms === 'hips' || m.arms === 'fold') reach(1, [8, 9], [0, 14]);
  else if (m.arms === 'hold') reach(1, [9, 3], [8, -9 - m.lift]);
  else if (m.talking) reach(1, [6, 8], [15, 3 - m.lift], true);
  else reach(1, [2, 9], [3, 19]);

  draw(sheet, HAMISH, rowsOf(HAMISH_TRUNK), -12, top);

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
    sheet.next();
    reach(1, [9, 7], [-7, -5]);
    sheet.next();
    reach(-1, [-9, 7], [7, -4]);
    sheet.box(-6, top - 1, 9, 5, HAMISH_ARM);
    for (const y of [1, 3]) sheet.box(-5, top - 1 + y, 7, 1, INK_SKIN);
  } else if (caber === 'lets') reach(-1, [5, -9], [20, -21], true);
  else if (caber === 'winds' || caber === 'heaves') reach(-1, [2, 11], [23, 13]);
  else if (caber === 'looks') {
    // A hand like a shelf over his eyes, once he has wiped them.
    reach(-1, [-7, -5], [6, -13]);
    sheet.next();
    sheet.box(-4, top - 12, 13, 2, HAMISH_ARM);
  } else if (up) reach(-1, [-7, -6], [-5, -22], true);
  else if (m.arms === 'fold') reach(-1, [-6, 7], [7, -8 + m.lift]);
  else if (m.arms === 'hold') reach(-1, [-9, 3], [-8, -9 - m.lift]);
  else if (m.arms === 'hips' && !m.talking) reach(-1, [-8, 9], [0, 14]);
  else if (m.talking) reach(-1, [-4, 9], [8, 6]);
  else reach(-1, [-2, 9], [-3, 19]);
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
const NURIA_TRUNK = `
  ..OOoOWWoxx..
  .OOoooOWooxx.
  OOoooooooooxx
  OOooooooooxxx
  OOooooooooxxx
  .Ooooooooxxx.
  .OOooooooxxx.
  .KKKKKKKKKKK.
  .KJKKKKKKKKQ.
  .KKJJKKKKKQQ.
  .TKKKKKKKQQt.`;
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
const SHIRT = ramp('#932f44');
const FAR_SHIRT = ramp('#7a2638');
const GIRL = ramp('#ecb48e', '#cb8c6a');
const TROUSERS = ramp('#f1eadb', '#cfc5b0');
const FAR_TROUSERS = ramp('#cfc5b0');

/** One leg of white trousers, turned up over a rope-soled shoe tied with a ribbon. */
function climber(sheet: Sheet, w: number, c: Ramp, x: number, hip: number, foot: number, lift = 0): void {
  sheet.limb(w, c, x, hip, foot, -4 - lift);
  sheet.next();
  const f = Math.round(foot);
  sheet.box(f - 2, -2 - lift, w + 1, 1, SHIRT);
  sheet.box(f - 2, -1 - lift, w + 2, 1, FAR_TROUSERS);
  sheet.box(f - 2, -lift, w + 2, 1, NURIA.g);
}

export function nuria(m: Moment): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? 0 : -13;
  const top = hip - 10 - m.breath;
  if (!m.sitting) {
    climber(sheet, 5, FAR_TROUSERS, 2.5, hip + 1, 4);
    climber(sheet, 5, TROUSERS, -2.5, hip + 1, -4);
  }
  // Two plaits, tight enough to hang a ham from.
  for (const [x, out] of [[5, 1], [-6, -1]]) {
    sheet.next();
    for (let j = 0; j < 8; j++) sheet.box(x + out * Math.round(j * 0.45), top - 3 + j, 3, 1, j % 3 === 2 ? NURIA.D : j % 3 ? NURIA.h : NURIA.H);
    sheet.next();
    sheet.box(x + out * 4, top + 5, 3, 1, RED[1]);
    sheet.box(x + out * 4 + (out > 0 ? 1 : 0), top + 6, 2, 2, NURIA.h);
  }
  // The arms are the strike.
  const folded = m.arms === 'fold' || m.arms === 'hold' || m.arms === 'down';
  const y = top + 3;
  if (m.arms === 'up') arm(sheet, [5, y], [9, y - 6], [7, y - 14], FAR_SHIRT, GIRL, 4, 3);
  else if (!folded || (m.talking && m.arms !== 'hold')) arm(sheet, [5, y], [8, y + 4], [4, y + (folded ? 5 : 8)], FAR_SHIRT, GIRL, 4, 3);
  draw(sheet, NURIA, rowsOf(NURIA_TRUNK), -6, top);
  const rows = rowsOf(NURIA_HEAD);
  say(rows, 12, NURIA_OPEN[m.mouth as 1 | 2]);
  if (m.blink) {
    rows[9] = rows[9].replace(/wwk/g, 'SSS');
    rows[10] = rows[10].replace(/wk/g, 'll');
  }
  draw(sheet, NURIA, rows, -7, top - 13);
  if (m.arms === 'up') arm(sheet, [-5, y], [-9, y - 6], [-7, y - 14], SHIRT, GIRL, 4, 3);
  else if (folded && (!m.talking || m.arms === 'hold')) {
    sheet.limb(4, FAR_SHIRT, 5, y, 7, y + 3);
    sheet.limb(3, GIRL, 6, y + 4, -4, y + 3);
    sheet.limb(4, SHIRT, -5, y, -7, y + 4, -4, y + 4);
    sheet.limb(3, GIRL, -2, y + 4, 4, y + 2);
    sheet.next();
    sheet.box(4, y, 3, 3, GIRL);
    sheet.dot(4, y + 1, GIRL[2]);
  } else if (m.talking) {
    // A finger is worth a paragraph.
    arm(sheet, [-5, y], [-3, y + 6], [9, y + 2 - m.lift], SHIRT, GIRL, 4, 3);
    sheet.box(9, y - 1 - m.lift, 3, 4, GIRL);
    sheet.box(9, y - 4 - m.lift, 1, 3, GIRL[0]);
  } else arm(sheet, [-5, y], [-9, y + 4], [-5, y + 8], SHIRT, GIRL, 4, 3);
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
const PIPER_TRUNK = `
  ...OOOOWWWoo...
  ..OOOoooWWooqq.
  .OOoooooqGoooqq
  .OOooooooqoooqq
  .OOoooooqGoooqq
  .OOooooooqoooqq
  .OOoooooqGoooqq
  .OOooooooqooqqq
  .OOoooooqGooqq.
  .KKKKKKKKGKKKK.
  .OOooooooqooqq.
  .OOoooooq.oooqq`;
const PIPER: Paints = {
  1: rgb('#5a5068'), 2: rgb('#332a3a'), 3: rgb('#1f1826'), R: rgb('#d9443f'), a: rgb('#f1eadb'), A: rgb('#b8433f'), D: rgb('#241a24'), B: rgb('#5e4a48'), c: rgb('#3c2a2c'), C: rgb('#231820'), b: rgb('#241a24'),
  S: rgb('#efbc98'), s: rgb('#d9a07c'), d: rgb('#b87a5e'), n: rgb('#e8806c'), P: rgb('#ee8f7a'), p: rgb('#c9645a'), w: WHITE, k: INK, m: rgb('#5a2028'), M: rgb('#54142a'), T: rgb('#da6260'), E: rgb('#f7f0e0'),
  O: rgb('#6c8cb0'), o: rgb('#446488'), q: rgb('#2c4264'), W: rgb('#f1eadb'), G: rgb('#f0c86a'), K: rgb('#2a2230')
};
const JACKET = ramp('#446488');
const FAR_JACKET = ramp('#34506f');
const PIPER_SKIN = ramp('#e9b48c', '#c98d68');
const HOSE = ramp('#f1eadb', '#cfc0b2');
const BAG = ramp('#4f8a72', '#2f5f58');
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
    for (const [x, c] of [[4, ramp('#cfc0b2')], [-3, HOSE]] as const) {
      sheet.limb(5, c === HOSE ? PIPER_SKIN : ramp('#cf9470'), x, -12, x, -9);
      sheet.limb(4, c, x, -7, x, -3);
      sheet.next();
      sheet.box(x - 3, -9, 6, 2, c);
      sheet.next();
      const up = x > 0 ? tap : 0;
      sheet.box(x - 2, -2, 5, 1, PIPE);
      sheet.box(x - 2, -1, 4, 2, PIPE);
      sheet.box(x + 2, -1 - up, 4, 2, PIPE);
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
  draw(sheet, PIPER, rowsOf(PIPER_TRUNK), -7, top);
  // The chanter, and the far hand at the bottom of it.
  if (!m.talking) {
    pipe(sheet, 2, 6, y + 7, 11, y + 17, PIPE, 0.05);
    sheet.box(10, y + 17, 4, 2, IVORY);
    arm(sheet, [6, y], [12, y + 6], [10, y + 12], FAR_JACKET, PIPER_SKIN, 4, 3);
  } else {
    pipe(sheet, 2, 4, y + 8, 6, y + 19, PIPE, 0.05);
    sheet.box(5, y + 19, 4, 2, IVORY);
    arm(sheet, [6, y], [10, y + 6], [16, y + 1 - m.lift], FAR_JACKET, PIPER_SKIN, 4, 3);
    for (const [a, b] of [[1, -3], [3, -2], [-1, -2], [4, 0]]) sheet.dot(16 + a, y + 1 - m.lift + b, PIPER_SKIN);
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
  const [bx, by, rx, ry] = [1, y + 6 + (m.talking ? 2 : 0), 7.5 + full * 0.5, 4 + full];
  arm(sheet, [-4, y], [-7 - full * 0.5, y + 6], [m.talking ? 0 : 6, y + 9], JACKET, PIPER_SKIN, 5, 3);
  sheet.next();
  for (let j = -8; j <= 8; j++) for (let i = -10; i <= 10; i++) if ((i / rx) ** 2 + ((j - i * 0.12) / ry) ** 2 <= 1) sheet.dot(bx + i, by + j, BAG);
  for (const i of [-4, -1, 2, 5]) sheet.box(bx + i, by + Math.round(ry) - (Math.abs(i) > 3 ? 1 : 0), 1, 2, PIPER.G);
  for (let i = -3; i < 5; i++) sheet.dot(bx + i, by - Math.round(ry) + 2 + (i > 1 ? 1 : 0), towards(BAG[1], SUN, 0.3));
  if (m.talking) pipe(sheet, 2, 5, by - 3, 11, by - 9, PIPE, 1);
  else {
    pipe(sheet, 2, 4, by - ry + 1, 4, top - 2, PIPE, 0.2);
    // The near hand has the high notes.
    sheet.next();
    sheet.box(7, y + 8, 4, 4, PIPER_SKIN);
    for (const i of [0, 1, 2]) if ((beat + i) % 3) sheet.dot(11, y + 8 + i, PIPER_SKIN[0]);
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
const SKINS = ['#ecb890', '#cf9468', '#f4c8a8', '#de8a78', '#9c6648', '#c05a78'].map(rgb);
const CLOTH: Paints = {
  O: rgb('#c0505f'), o: rgb('#99344a'), q: rgb('#6c2140'), K: rgb('#352c3c'), k: rgb('#1c1622'), T: rgb('#fbf5e6'), t: rgb('#e0d4c6'), v: rgb('#b0a0a8'), S: rgb('#e6ac86'), g: rgb('#7c5a44')
};
const paintFor = (skin: number, hair: number): Paints => {
  const s = SKINS[skin % SKINS.length];
  const [h, H] = SCALPS[hair % SCALPS.length].map(rgb);
  return {
    S: towards(s, SUN, 0.14), s: towards(s, DUSK, 0.12), d: towards(s, DUSK, 0.3), n: towards(s, [240, 110, 96], 0.4), p: towards(s, [226, 80, 84], 0.45),
    h, H, b: towards(h, INK, 0.45), c: towards(h, INK, 0.1), r: rgb('#a82e3a'), R: rgb('#e0524a'), k: INK, g: rgb('#4a3a52'), m: [104, 40, 48], M: [84, 20, 38], E: WHITE, t: TEAR
  };
};
/** Shoulders at the top, feet at the bottom, and room between the feet for somebody's head. */
const STOREY = `
  ..OOSSoq..
  OOOOoooqqq
  OOOooooqqq
  .OOooooqq.
  .OOoooqqq.
  .OOoooqqq.
  .KKKKKKKk.
  .kKKKKKkk.
  .TTTttttv.
  .TTttvttv.
  .TTt.vttv.
  TTt...ttvv
  TTt....tvv
  TTt....ttv
  TTt....ttv
  TTt....ttv
  TTt....ttv
  ttv....vvv
  ggg....ggg`;
const CHILD = `
  .OOSSoq.
  OOOoooqq
  OOoooqqq
  .OOooqq.
  .KKKKKk.
  .TTtttv.
  .TTvttv.
  TTt..ttv
  TT....tv
  TT....tv
  tv....vv
  gg....gg`;
const [SLEEVE, SHADED] = [ramp('#a83a4c'), ramp('#7e2a44')];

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
  draws(sheet);
  return sheet.finish();
};

const headOf = (i: number) => once(`head${i}`, () => sheetFor(s => draw(s, paintFor(i * 5 + (i >> 2), i * 7 + (i >> 1)), HEADS[i % HEADS.length], -4, -7)));
/** Somebody standing on somebody: which arm goes round whom, or -1 or 1 for an end of the row, who keeps one arm to himself. */
const bodyOf = (end: number) => once(`body${end}`, () => sheetFor(s => {
  for (const side of [-1, 1] as const) if (end === side || end === 2) s.limb(3, side < 0 ? SLEEVE : SHADED, side * 4, -17, side * 7, -14, side * 5, -11);
  draw(s, CLOTH, rowsOf(STOREY), -5, -19);
}));
/** An arm along the shoulders of whoever stands next. */
const yoke = () => once('yoke', () => sheetFor(s => {
  s.limb(2, SLEEVE, 2, 2, 7, 2);
  s.next();
  s.box(8, 1, 3, 2, GIRL);
}));
/** Bread with tomato, whole or bitten, in somebody's hand. */
const slice = (bitten: 0 | 1) => once(`slice${bitten}`, () => sheetFor(s => {
  draw(s, { R: rgb('#e0503f'), r: rgb('#ff9a78'), c: rgb('#f0cc8c'), C: rgb('#b57f46') }, rowsOf(bitten ? '..RrR. .RRRRR cccccc .CCCC.' : '.RrRR. RRRRrR cccccc .CCCC.'), -3, -4);
  s.next();
  s.box(0, 0, 3, 2, GIRL);
}));
const child = () => once('child', () => sheetFor(s => {
  for (const side of [-1, 1] as const) s.limb(2, side < 0 ? SLEEVE : SHADED, side * 3, -10, side * 6, -7, side * 4, -4);
  draw(s, CLOTH, rowsOf(CHILD), -4, -12);
}));

/** An uncle seen from the side, with his whole weight in it. */
const pusher = (i: number, face: 1 | -1) => once(`push${i}${face}`, () => sheetFor(s => {
  const cloth = ramp(i % 2 ? '#a83a4c' : '#8a2f42');
  const skin = ramp(`rgb(${SKINS[(i * 5) % 5].map(Math.round).join()})`);
  const foot = (x: number) => {
    s.next();
    s.box(x - 1, -1, 5, 2, CLOTH.g);
  };
  s.limb(4, FAR_TROUSERS, -4, -8, 1, -5, 0, -2);
  foot(0);
  s.limb(4, TROUSERS, -5, -8, -7, -5, -11, -2);
  foot(-11);
  s.limb(3, SHADED, 4, -16, 10, -18);
  s.limb(2, skin, 11, -18, 14, -19);
  s.limb(9, cloth, -4, -11, 2, -15);
  s.limb(4, ramp('#352c3c', '#1c1622'), -7, -10, -3, -7);
  draw(s, paintFor(i * 5, i * 3 + 1), HEADS[[0, 4, 2, 5, 3, 1][i % 6]], 1, -24);
  s.limb(3, cloth, 1, -15, 7, -14);
  s.limb(2, skin, 8, -14, 12, -15);
}, face));

/** Uncle Pere, at the very bottom, in the middle, after seven courses. */
const PERE = `
  ...ShhhhhS...
  ..nSSSSSSSs..
  .nSSSSSSSSSd.
  .SbbbSSbbbSd.
  .SSSbSSbSSSdt
  .SwkSSSwkSSd.
  .ppSnnnnSppd.
  hppSnnnnSpphd
  hhcccccccchhd
  .hcEkEkEkchd.
  .hhcccccchhd.
  ..hhhhhhhhd..`;
const PERE_OPEN: Record<1 | 2, string> = { 1: '.hcMMMMMMchd.', 2: '.hcEMMMMEchd.' };
const pere = (mouth: 0 | 1 | 2) => once(`pere${mouth}`, () => sheetFor(s => {
  const cloth = ramp('#b03e50', '#8a2f42');
  const skin = ramp('#d0688a', '#a04a74');
  for (const side of [-1, 1] as const) {
    s.limb(6, side < 0 ? TROUSERS : FAR_TROUSERS, side * 4, -7, side * 7, -3);
    s.next();
    s.box(side * 7 - 3, -1, 6, 2, CLOTH.g);
    s.limb(3, skin, side * 11, -13, side * 10, -21);
    s.box(side * 10 - 2, -23, 4, 3, skin);
    s.limb(5, cloth, side * 7, -11, side * 11, -12);
  }
  s.next();
  s.taper(cloth, -15, -8, 9, -7, -9, 10);
  s.next();
  s.taper(ramp('#352c3c', '#1c1622'), -8, -9, 10, -5, -8, 9);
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
        s.limb(2, GIRL, side * 7, -14, side * 5, -18);
        s.box(side * 4 - 1, -20, 3, 2, GIRL);
      } else if (side > 0 && m.arms === 'hold') {
        // As far as she goes, which is not as far as the hat.
        s.limb(2, GIRL, 8, -15, 12, -20);
        s.box(12, -23, 3, 3, GIRL);
        s.dot(15, -24, GIRL[1]);
      } else {
        s.limb(2, GIRL, side * 7, -14, side * 6 + wave, -19);
        s.box(side * 6 + wave - 1, -22, 3, 2, GIRL);
      }
      s.limb(3, side < 0 ? SLEEVE : SHADED, side * 3, -10, side * 7, -13);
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

/** The human tower: everybody's uncle at the bottom, and floors of people on their shoulders. `up` is all of it, with a girl on top, who is three metres short of the hat, and `score` is what the uncles with a hand free make of a throw. In the middle of the third row there is nobody, with an arm round him from either side; `third` is how much of him there is to be seen. */
export function drawTower(ctx: Ctx, x: number, y: number, up: boolean, talking: boolean, clock: number, girl: 'speaks' | 'reaches' | 'ducks' = 'reaches', score?: string, third = 0): void {
  const lean = Math.sin(clock * 1.7) * (up ? 1.1 : 0.7);
  const put = (p: Picture, px: number, py: number) => stamp(ctx, p.canvas, x + Math.round(px) * 2, y + Math.round(py) * 2, p.ox, p.oy);
  /** The higher, the farther. */
  const sway = (high: number) => lean * (high / 27) ** 1.4 * 0.7;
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
    for (let i = 0; i < n; i++) if (!nobody(i)) put(headOf(f * 4 + i), at(i), -high - strain(f * 4 + i));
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
  for (const [i, px] of [[4, 11], [2, 18], [0, 25]]) {
    for (const face of [1, -1] as const) put(pusher(i + (face > 0 ? 0 : 1), face), -face * (px - strain(i + face)), i === 0 ? 1 : 0);
  }
  put(pere(talking ? (Math.sin(clock * 13) > 0.2 ? 2 : 1) : 0), 0, 1);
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
  s.limb(3, SLEEVE, 3, 0, 8, -4);
  s.limb(2, GIRL, 9, -5, 12, -9);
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
  ...drawings(HAMISH, HAMISH_HEAD, ...Object.values(HAMISH_OPEN), HAMISH_TRUNK, SPORRAN), ...drawings(NURIA, NURIA_HEAD, ...Object.values(NURIA_OPEN), NURIA_TRUNK, NURIA_SMALL),
  ...drawings(PIPER, PIPER_HEAD, ...Object.values(PIPER_BLOWN), ...Object.values(PIPER_OPEN), PIPER_TRUNK), ...HEADS.flatMap((rows, i) => drawings(paintFor(i, i), rows)),
  ...drawings({ ...paintFor(5, 2), w: WHITE }, PERE, ...Object.values(PERE_OPEN)), ...drawings(CLOTH, STOREY, CHILD)
];
