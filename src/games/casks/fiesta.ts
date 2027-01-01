/** Who the square is full of: Hamish, Núria, a piper, and thirty people standing on one another. */
import { words } from './brush';
import { glow, oval, PIXEL, poly, slab, stamp, stroke, type Ctx } from './pixels';
import type { LineKey } from './lines/en';
import { figure, ramp, rgb, Sheet, towards, DUSK, SUN, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
import * as body from './body';
import { between, go, mat, poly as cut, tube, type Mat, type Spot } from './body';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import { picture } from './tones';

type Paints = Readonly<Record<string, Paint>>;

const INK: Paint = [36, 24, 42];
const WHITE: Paint = [255, 253, 246];
const TEAR: Paint = rgb('#a8dcf0');

/** What a head says when it is not shut: rows laid over it from the one given. */
function say(rows: string[], from: number, open: string | undefined): void {
  if (open) rowsOf(open).forEach((r, i) => (rows[from + i] = r));
}

/** Where an arm stops so that the hand on the end of it is at `to`. */
const short = (elbow: Spot, to: Spot, by: number): Spot => {
  const far = Math.hypot(to[0] - elbow[0], to[1] - elbow[1]) || 1;
  return go(to, [(elbow[0] - to[0]) / far, (elbow[1] - to[1]) / far], by);
};
/** An arm from the shoulder to where the hand is to be, in a sleeve that is rolled up unless it has a cuff on the end of it. */
function reaches(sheet: Sheet, { from, elbow, to, sleeve, skin, w, grip, cuff, far, flip, roll = 0.2, thick = w * 0.84 }: { roll?: number; thick?: number; from: Spot; elbow: Spot; to: Spot; sleeve: Mat; skin: Mat; w: number; grip?: body.HandName; cuff?: Mat; far?: boolean; flip?: boolean }): void {
  // The bare forearm goes in whole first: what is left of it round a sleeve can fall short of it.
  if (!cuff) body.paint(sheet, tube([elbow, short(elbow, to, 1.6)], [thick - 0.4, w * 0.68 - 0.6]), skin, { far });
  body.arm(sheet, { shoulder: from, elbow, wrist: short(elbow, to, 1.6), sleeve, skin, widths: [w, thick, w * 0.68], cuff, to: cuff ? 1 : roll, grip, far, flip });
}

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
  if (line === 'feed.over') return picture(ctx, CRUST, CRUMB, 834, 204);
  picture(ctx, HELD[age > 0.5 ? 'bitten' : 'whole'][face < 0 ? 0 : 1], CRUMB, 825 + face * 15 - 13, 229);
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
const LINEN = mat('#5e4a62 #b8a6aa #e6dacf #fffaf0');
const HAMISH_SKIN = mat('#6b382c #a25c48 #e0a27a #fac8a0');
const BROGUE = mat('#1c121a #2c2028 #4c3630 #7c5a48');
const SOCK = mat('#6e5a68 #a2929c #e0d4c4 #fffaf0');
const BELT = mat('#17101a #241a28 #3a2c34 #5a4652');

/** A shirt with room in it, which he fills, open at the neck, with a lace that has given up, and a belt that it hangs over. */
function barrelled(sheet: Sheet, top: number, waist: number): void {
  const t: body.Torso = { top: [0.5, top], hem: [0.5, waist + 1], sh: 14.5, waist: 12, low: 12, belly: 2.5 };
  const on = body.torso(sheet, t, LINEN);
  // What there is under it, and it is warm there.
  const chest = body.front(sheet, on, t, HAMISH_SKIN, { fx: 1.5, top: 4, low: 0.5, bottom: top + 11 });
  body.dots(sheet, HAMISH_SKIN, 1, [[1, top + 5], [3, top + 6], [2, top + 8]], chest);
  body.line(sheet, LINEN, 0, [0, top + 8], [4, top + 8], on);
  // Where it is tucked in and hangs over.
  body.line(sheet, LINEN, 1, [-8, waist - 5], [-2, waist - 4], on);
  body.line(sheet, LINEN, 1, [4, waist - 4], [10, waist - 6], on);
  body.paint(sheet, cut([-11.5, waist - 3], [13.5, waist - 3], [13.5, waist + 1], [-11.5, waist + 1]), BELT);
  sheet.piece();
  sheet.box(0, waist - 3, 4, 4, HAMISH.G);
  sheet.box(1, waist - 2, 2, 2, HAMISH.K);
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
  const waist = m.sitting ? 0 : bent ? -27 : up ? -34 : -32;
  const top = waist - 18 - m.breath;
  const turn = m.phase === null ? 0 : (m.phase / 16) * Math.PI * 2;
  if (!m.sitting) {
    for (const near of [false, true]) {
      const on = near ? 1 : -1;
      const swing = m.phase === null ? 0 : Math.sin(turn) * on;
      const lift = m.phase === null ? 0 : Math.round(Math.max(0, Math.cos(turn) * on) * 3);
      // His weight is on the near one, unless there is a tree in his arms.
      const x = m.phase === null ? (near ? -7 : 8) * (up || bent || caber === 'heaves' ? 1.3 : 1) : (near ? -2 : 2) + swing * 7;
      const hip: Spot = [near ? -5 : 6, waist + 9];
      const ankle: Spot = [x, -2 - lift];
      const knee: Spot = [(hip[0] + x) / 2 + (bent ? 4 : m.phase === null && near ? 0 : 1), bent ? -12 : -13 - lift * 0.6];
      const calf = between(knee, ankle, 0.4);
      body.paint(sheet, tube([hip, knee, calf, ankle], [9.4, 7, 8, 5]), HAMISH_SKIN, { far: !near, onto: near });
      body.paint(sheet, tube([between(knee, ankle, 0.25), calf, ankle], [7.4, 8, 5.2]), SOCK, { far: !near });
      // A flash of red at the garter.
      body.paint(sheet, cut([x - 4, calf[1] - 3], [x + 4, calf[1] - 3], [x + 4, calf[1] - 1], [x - 4, calf[1] - 1]), SOCK, { far: !near });
      sheet.box(x + (near ? -4 : 2), calf[1] - 1, 2, 3, HAMISH.r);
      body.shoe(sheet, swing < -0.3 && lift > 0 ? 'toedown' : 'flat', x, -lift, BROGUE, !near);
    }
    kilt(sheet, waist, 16, -11.5, 13.5, 2.5, { base: rgb('#3a7a5a'), band: rgb('#24425a'), line: rgb('#e0a83e') }, up ? -2 : Math.round(Math.sin(turn) * 1.5));
    draw(sheet, HAMISH, rowsOf(SPORRAN), -2 - (up ? 1 : 0), waist + 3);
    for (const [x, y] of [[-6, 0], [-5, 1], [-4, 2], [9, 0], [8, 1], [7, 2]]) sheet.dot(x, waist + y, HAMISH.G);
  }
  const reach = (side: 1 | -1, elbow: Spot, to: Spot, grip: body.HandName = 'fist', flip = false) => {
    const from: Spot = [side < 0 ? -11.5 : 12.5, top + 5];
    reaches(sheet, { from, elbow: [from[0] + elbow[0], from[1] + elbow[1]], to: [from[0] + to[0], from[1] + to[1]], sleeve: LINEN, skin: HAMISH_SKIN, w: 9.6, thick: 9.4, roll: 0.06, grip, far: side > 0, flip });
  };
  const s = m.phase === null ? 0 : Math.sin(turn) * 4;
  // Both hands are wanted in front of him, so neither is drawn yet.
  if (caber === 'covers') sheet.next();
  else if (caber === 'lets') reach(1, [8, -4], [13, -20], 'open');
  else if (up) reach(1, [7, -6], [5, -22], 'open');
  else if (bent || caber === 'heaves') reach(1, [8, 12], [15, 15]);
  else if (caber === 'looks' || m.arms === 'hips' || m.arms === 'fold') reach(1, [9, 7], [1, 17]);
  else if (m.arms === 'hold') reach(1, [7, 7], [11, -9 - m.lift]);
  else if (m.talking) reach(1, [6, 9], [15, 4 - m.lift], 'palm');
  else reach(1, [8, 8], [6 + s, 24]);

  barrelled(sheet, top, waist);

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
    reach(1, [5, 9], [-9, 1], 'flat', true);
    reach(-1, [-5, 9], [9, -3], 'flat');
  } else if (caber === 'lets') reach(-1, [-4, -7], [-3, -22], 'open');
  else if (bent || caber === 'heaves') reach(-1, [4, 18], [28, 17]);
  // A hand like a shelf over his eyes, once he has wiped them.
  else if (caber === 'looks') reach(-1, [-9, -4], [5, -15], 'flat');
  else if (up) reach(-1, [-7, -6], [-5, -22], 'open');
  else if (m.arms === 'fold') reach(-1, [-5, 8], [6, -5 + m.lift]);
  else if (m.arms === 'hold') reach(-1, [-7, 7], [-11, -9 - m.lift]);
  else if (m.arms === 'hips' && !m.talking) reach(-1, [-10, 8], [3, 16]);
  else if (m.talking) reach(-1, [-4, 10], [9, 7], 'flat');
  else reach(-1, [-8, 8], [-5 - s, 24]);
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
const SHIRT = mat('#3a1430 #7a2444 #a83a52 #cc5c70');
const GIRL = mat('#6b382c #a4604c #e6a67e #fbd0aa');
const TROUSERS = mat('#5a4c60 #b8aab0 #e4d8ca #fffaec');
const SASH = mat('#0e0a14 #1c1622 #352c3c #574a60');
const PLIMSOLL = mat('#4a3026 #a88a6c #d9c6a4 #f0e2c4');
const RED = ramp('#c9453d');

/** A shirt a size too large, a sash a size too long, and the end of it. */
function striker(sheet: Sheet, top: number, waist: number, stands: boolean): void {
  const t: body.Torso = { top: [0.5, top], hem: [0.5, waist + 1], sh: 6.4, waist: 5, low: 5.8 };
  const on = body.torso(sheet, t, SHIRT);
  body.front(sheet, on, t, body.WHITE, { top: 2.4, low: 0.4, bottom: top + 4 });
  body.line(sheet, SHIRT, 1, [-3, top + 6], [-1, top + 4], on);
  body.paint(sheet, cut([-5.5, waist - 2], [6.5, waist - 2], [6.5, waist + 1], [-5.5, waist + 1]), SASH);
  // What is left over of it hangs down her front, fringe and all.
  if (!stands) return;
  sheet.piece();
  body.paint(sheet, cut([-8, waist - 2], [-4, waist - 1], [-5, waist + 4], [-8, waist + 4]), SASH);
  for (const x of [-8, -6]) sheet.box(x, waist + 4, 1, 2, SASH[2]);
}

export function nuria(m: Moment): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? 0 : -15;
  const top = hip - 15 - m.breath;
  if (!m.sitting) for (const near of [false, true]) {
    // One foot out, for tapping.
    const turn = m.phase === null ? null : (m.phase / 16) * Math.PI * 2;
    const on = near ? 1 : -1;
    const x = turn === null ? (near ? -3.5 : 5) : (near ? -1 : 1) + Math.sin(turn) * on * 5;
    const lift = turn === null ? 0 : Math.round(Math.max(0, Math.cos(turn) * on) * 2);
    const hx = near ? -2.5 : 2.5;
    body.leg(sheet, { hip: [hx, hip], knee: [(hx + x) / 2 + (turn === null ? 0.3 : 1), (hip - lift - 2) / 2], ankle: [x, -2 - lift], cloth: TROUSERS, widths: [6.4, 5.4, 4.6], far: !near });
    body.shoe(sheet, lift > 0 && turn !== null && Math.sin(turn) * on < -0.3 ? 'toedown' : 'small', x, -lift, PLIMSOLL, !near);
    // The ribbon it is tied with.
    sheet.box(x - 1, -2 - lift, 3, 1, RED[near ? 1 : 2]);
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
  const y = top + 4;
  const arm = (near: boolean, elbow: Spot, to: Spot, grip: body.HandName = 'fist', flip = false) => reaches(sheet, { from: [near ? -5 : 5.5, y], elbow, to, sleeve: SHIRT, skin: GIRL, w: 4.4, grip, far: !near, flip });
  if (m.arms === 'up') arm(false, [11.5, y - 4], [10.5, y - 16]);
  else if (!folded || (m.talking && m.arms !== 'hold')) arm(false, [10, y + 5], [5, y + 10], 'fist', true);
  striker(sheet, top, hip, !m.sitting);
  const rows = rowsOf(NURIA_HEAD);
  say(rows, 12, NURIA_OPEN[m.mouth as 1 | 2]);
  if (m.blink) {
    rows[9] = rows[9].replace(/wwk/g, 'SSS');
    rows[10] = rows[10].replace(/wk/g, 'll');
  }
  draw(sheet, NURIA, rows, -7, top - 13);
  if (m.arms === 'up') arm(true, [-11.5, y - 4], [-10.5, y - 16]);
  else if (folded && (!m.talking || m.arms === 'hold')) {
    // One over the other, and a corner at either end.
    arm(false, [9, y + 7], [-2, y + 6]);
    arm(true, [-9, y + 6], [4, y + 6], 'flat');
  } else if (m.talking) arm(true, [-6, y + 7], [8, y + 1 - m.lift], 'finger');
  else arm(true, [-10, y + 6], [-4, y + 10]);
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
const JACKET = mat('#1a2444 #28395f #4a6c94 #86a4c4');
const PIPER_SKIN = mat('#6b382c #a05c4a #e0a27c #fac8a2');
const HOSE = mat('#6e5a68 #a2929c #e0d4c4 #fffaf0');
const DANCING = mat('#17101a #2a1e2c #4a3a46 #7a6874');
const CUFF = mat('#6e5a58 #b4a294 #f1e6cc #fffaf0');
const BAG = mat('#12302e #25504e #4a8a70 #7cba90');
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
  const waist = m.sitting ? 0 : -25;
  const top = waist - 12 - (blowing && beat > 1 ? 1 : 0);
  if (!m.sitting) {
    const tap = beat % 4 < 2 && !m.talking ? 1 : 0;
    for (const near of [false, true]) {
      const x = near ? -4 : 5;
      const knee: Spot = [x * 0.85 + (near ? 0 : 0.5), -12];
      body.paint(sheet, tube([[near ? -3.5 : 4, waist + 6], knee, between(knee, [x, -2], 0.35), [x, -2]], [6.4, 4.6, 5.4, 3.4]), PIPER_SKIN, { far: !near, onto: near });
      body.paint(sheet, tube([between(knee, [x, -2], 0.2), between(knee, [x, -2], 0.4), [x, -2]], [5.2, 5.4, 3.6]), HOSE, { far: !near });
      body.paint(sheet, cut([x - 3, -11], [x + 3, -11], [x + 3, -9], [x - 3, -9]), HOSE, { far: !near });
      // The far one keeps time, by its toe.
      body.shoe(sheet, near || !tap ? 'flat' : 'toeup', x, 0, DANCING, !near);
      sheet.dot(x + 1, -2, IVORY);
    }
    kilt(sheet, waist, 12, -7, 8, 2, { base: rgb('#a03448'), band: rgb('#54244a'), line: rgb('#f0c04c') });
  }
  // Three drones over the shoulder, each with an opinion.
  const shake = m.talking ? 0 : [0, 1, 0, -1][beat & 3];
  for (const [x, up, w] of [[-8, 21, 1], [-15 + shake, 18, 1], [-23, 15 + shake, 2]]) {
    pipe(sheet, w, -5 + (x + 9) * 0.3, top + 3, x, top - up, DRONE);
    pipe(sheet, w + 1, -5 + (x + 5) * 0.62, top + 2 - up * 0.62, x, top - up, DRONE, 0, 1);
  }

  const y = top + 3;
  const t: body.Torso = { top: [0.5, top], hem: [0.5, waist + 1], sh: 7.4, waist: 5.8, low: 6.8 };
  const on = body.torso(sheet, t, JACKET);
  body.front(sheet, on, t, body.WHITE, { fx: 1.5, top: 2.4, low: 0.4, bottom: top + 5 });
  for (const j of [4, 6, 8]) sheet.box(2, top + j, 1, 1, PIPER.G);
  body.paint(sheet, cut([-6.5, waist - 3], [7.5, waist - 3], [7.5, waist], [-6.5, waist]), BELT);
  sheet.piece();
  sheet.box(1, waist - 3, 2, 3, PIPER.G);
  // The chanter, and the far hand at the bottom of it.
  const far = (elbow: Spot, to: Spot, grip: body.HandName) => reaches(sheet, { from: [6, y], elbow, to, sleeve: JACKET, skin: PIPER_SKIN, w: 5.4, cuff: CUFF, grip, far: true });
  if (!m.talking) {
    pipe(sheet, 2, 6, y + 7, 11, y + 19, PIPE, 0.05);
    sheet.box(10, y + 19, 4, 2, IVORY);
    far([13, y + 6], [10, y + 15], 'fist');
  } else {
    pipe(sheet, 2, 4, y + 8, 6, y + 21, PIPE, 0.05);
    sheet.box(5, y + 21, 4, 2, IVORY);
    far([11, y + 7], [17, y - m.lift], 'open');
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
  // A sheep, to begin with, and it still has corners where the legs were.
  const [w, h] = [7 + Math.round(full * 0.5), ry];
  const skin = body.paint(sheet, cut(...([[-w, -1], [-w + 2, -h + 1], [-1, -h], [5, -h + 1], [w, -h], [w + 1, -h + 3], [w - 1, h - 2], [4, h], [-4, h], [-w + 1, h - 2]] as const).map(([i, j]): Spot => [bx + i, by + j])), BAG, { dim: 0.25 });
  if (full) body.line(sheet, BAG, 3, [bx + 3, by - 1], [bx + 5, by - 2], skin);
  else body.line(sheet, BAG, 1, [bx - 2, by - 1], [bx + 2, by], skin);
  sheet.piece();
  for (const i of [-4, -1, 2, 5]) sheet.box(bx + i, by + h - (Math.abs(i) > 3 ? 1 : 0), 1, 2, PIPER.G);
  // The elbow does the work: over it, and as far in as it goes.
  reaches(sheet, { from: [-5, y], elbow: [-9 - full * 0.5, y + 6], to: m.talking ? [0, y + 11] : [9, y + 10], sleeve: JACKET, skin: PIPER_SKIN, w: 5.4, cuff: CUFF, grip: m.talking ? 'flat' : undefined });
  if (m.talking) pipe(sheet, 2, 5, by - 3, 11, by - 9, PIPE, 1);
  else {
    pipe(sheet, 2, 4, by - ry + 1, 4, top - 2, PIPE, 0.2);
    // The near hand has the high notes.
    body.hand(sheet, 'fist', [9, y + 10], PIPER_SKIN);
    for (const i of [0, 1, 2]) if ((beat + i) % 3) sheet.dot(12, y + 9 + i, PIPER_SKIN[0]);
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
const SLEEVE = mat('#3e1430 #661f40 #a4384c #d0606e');
const SHADED = mat('#2a0e24 #4a1a36 #74263f #8c3048');
const BREECHES = mat('#3a1430 #561c3c #8c2e44 #b85668');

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

const headOf = (i: number, shouts = false) => once(`head${i}${shouts}`, () => sheetFor(s => {
  const rows = [...HEADS[i % HEADS.length]];
  // From the moustache down it is all mouth.
  if (shouts) rows.splice(5, 2, '.cEEEEcd', '.SMMMMsd');
  draw(s, paintFor(i * 5 + (i >> 2), i * 7 + (i >> 1)), rows, -4, -7);
}));
/** Somebody standing on somebody: which arm goes round whom, or -1 or 1 for an end of the row, who keeps one arm to himself. */
const bodyOf = (end: number) => once(`body${end}`, () => sheetFor(s => {
  for (const side of [-1, 1] as const) if (end === side || end === 2) reaches(s, { from: [side * 4, -17], elbow: [side * 9, -13], to: [side * 4, -9], sleeve: SLEEVE, skin: GIRL, w: 4, cuff: body.WHITE, grip: 'swing', far: side > 0 });
  draw(s, CLOTH, rowsOf(STOREY), -5, -19);
}));
/** An arm along the shoulders of whoever stands next. */
const yoke = () => once('yoke', () => sheetFor(s => {
  body.paint(s, cut([1, 0], [8, 1], [8, 4], [1, 5]), SLEEVE, { lying: true });
  body.band(s, cut([1, 0], [8, 0], [8, 1], [1, 1]), 0, SLEEVE, 3);
  s.next();
  s.box(8, 1, 3, 2, GIRL[2]);
  s.box(8, 1, 2, 1, GIRL[3]);
}));
/** A foot with nothing on, and a dark line under it, which is the weight of him. */
const barefoot = (side: 1 | -1) => once(`foot${side}`, () => sheetFor(s => {
  s.next();
  s.box(-2, -3, 3, 2, CLOTH.t);
  s.box(-2, -1, 4, 2, GIRL[2]);
  s.box(-2, -1, 3, 1, GIRL[3]);
  s.box(1, 0, 1, 1, GIRL[1]);
}, side));
/** Bread with tomato, whole or bitten, in somebody's hand. */
const slice = (bitten: 0 | 1) => once(`slice${bitten}`, () => sheetFor(s => {
  draw(s, { R: rgb('#e0503f'), r: rgb('#ff9a78'), c: rgb('#f0cc8c'), C: rgb('#b57f46') }, rowsOf(bitten ? '..RrR. .RRRRR cccccc .CCCC.' : '.RrRR. RRRRrR cccccc .CCCC.'), -3, -4);
  s.next();
  s.box(0, 0, 3, 2, GIRL[2]);
}));
const child = () => once('child', () => sheetFor(s => {
  for (const side of [-1, 1] as const) reaches(s, { from: [side * 3, -10], elbow: [side * 7, -7], to: [side * 3, -3], sleeve: SLEEVE, skin: GIRL, w: 3.4, cuff: body.WHITE, grip: 'swing', far: side > 0 });
  draw(s, CLOTH, rowsOf(CHILD), -4, -12);
}));

/** An uncle seen from the side, with his whole weight in it. */
const pusher = (i: number, face: 1 | -1) => once(`push${i}${face}`, () => sheetFor(s => {
  const cloth = i % 2 ? SLEEVE : BREECHES;
  const [h, n, l] = [SKINS[(i * 5) % 5], DUSK, SUN];
  const skin: Mat = [towards(h, INK, 0.55), towards(h, n, 0.28), h, towards(h, l, 0.3)];
  // The front one bent, the back one as straight as a prop.
  body.leg(s, { hip: [-3, -9], knee: [3, -7], ankle: [0, -2], cloth: TROUSERS, widths: [5.4, 4.6, 3.8], far: true });
  body.shoe(s, 'small', 0, 0, PLIMSOLL, true);
  body.leg(s, { hip: [-5, -9], knee: [-8.5, -6], ankle: [-12, -2], cloth: TROUSERS, widths: [6.2, 5, 4.2] });
  body.shoe(s, 'small', -12, 0, PLIMSOLL);
  reaches(s, { from: [4, -16], elbow: [9, -15], to: [14, -19], sleeve: SHADED, skin, w: 4, cuff: body.WHITE, grip: 'swing', far: true });
  // A back like a table that has been told to hold.
  body.paint(s, cut([-8, -13], [-1, -20], [5, -18], [6, -13], [0, -8], [-6, -7]), cloth);
  body.paint(s, cut([-9, -12], [-6, -14], [-1, -8], [-5, -6]), SASH);
  draw(s, paintFor(i * 5, i * 3 + 1), HEADS[[0, 4, 2, 5, 3, 1][i % 6]], 1, -24);
  reaches(s, { from: [0, -15], elbow: [5, -11], to: [13, -14], sleeve: cloth, skin, w: 5, grip: 'swing' });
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
  const skin = mat('#5a2428 #86403e #d0745e #f2a484');
  for (const side of [1, -1] as const) {
    // He has got down to it, and will need a hand up.
    body.leg(s, { hip: [side * 4, -9], knee: [side * 9, -7], ankle: [side * 7, -2], cloth: TROUSERS, widths: [6.4, 5.6, 4.6], far: side > 0 });
    s.next();
    s.box(side * 7 - 3, -1, 6, 1, CLOTH.t);
    s.box(side * 7 - 3, 0, 6, 1, CLOTH.g);
    reaches(s, { from: [side * 7, -13], elbow: [side * 13, -11], to: [side * 10, -21], sleeve: side < 0 ? SLEEVE : SHADED, skin, w: 6, grip: 'open', far: side > 0, flip: side < 0 });
  }
  body.paint(s, cut([-6, -16], [6, -16], [10, -14], [10, -7], [-10, -7], [-10, -14]), SLEEVE);
  body.paint(s, cut([-10, -9], [10, -9], [9, -5], [-9, -5]), SASH);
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
      const arm = (elbow: Spot, to: Spot, grip: body.HandName) => reaches(s, { from: [side * 3, -10], elbow, to, sleeve: SLEEVE, skin: GIRL, w: 4, grip, far: side > 0, flip: side < 0 });
      // Head down, and both hands on her helmet.
      if (m.arms === 'fold') arm([side * 9, -13], [side * 5, -20], 'swing');
      // As far as she goes, which is not as far as the hat.
      else if (side > 0 && m.arms === 'hold') arm([8, -14], [13, -23], 'open');
      else arm([side * 9, -13], [side * 7 + wave, -21], 'open');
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
  reaches(s, { from: [2, 1], elbow: [8, 0], to: [12, -9], sleeve: SLEEVE, skin: GIRL, w: 4, grip: 'fist' });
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
