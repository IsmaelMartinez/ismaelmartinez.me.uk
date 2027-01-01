/**
 * The four who work the harbour and the bar, or sit there while others do: the
 * captain, Auld Jaume, Dolors and Quim. Made the way Paco is, with a picture for
 * the head on the body everybody has (`body.ts`), posed from joints, along with
 * whatever they sit on, hold or have pulled out of the sea.
 */
import * as body from './body';
import { INK, mat, matOf, type HandName, type Mat, type Spot } from './body';
import { ramp, rgb, Sheet, stepAt, towards, DUSK, type Foot, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { tonesOf, type Tones } from './planes';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type Paints = Record<string, Paint>;

/** The colours a face is made of, whoever's it is: S s d skin, D its folds, n a nose in the light, r colour in it, e k an eye, m M T E a mouth. */
const flesh = (light: string, mid: string, dark: string, red: string): Paints => ({
  S: rgb(light), s: rgb(mid), d: rgb(dark), D: towards(rgb(dark), DUSK, 0.3), n: towards(rgb(light), [255, 248, 224], 0.42), r: rgb(red), l: towards(rgb(dark), DUSK, 0.16),
  e: [255, 253, 246], k: [34, 24, 40], m: [112, 48, 50], M: [88, 24, 38], T: [218, 98, 96], E: [250, 244, 232]
});

/** The same drawing with other rows from one of them on, which is how a mouth opens. */
export const over = (rows: string[], from: number, by: string[]): string[] => [...rows.slice(0, from), ...by, ...rows.slice(from + by.length)];

/** Where a near and a far elbow and hand go when nothing better has been thought of, from the shoulder. */
const REACH: Record<Moment['arms'], readonly [Spot, Spot, Spot, Spot]> = {
  down: [[-2.5, 8.5], [-1, 16], [2.5, 8.5], [2, 16]],
  fold: [[-2.5, 9.5], [10, 9], [3, 8], [-7, 6]],
  hips: [[-8.5, 7], [-1, 13], [8.5, 7], [1, 13]],
  up: [[-6, -5], [-4, -16], [7, -5], [5, -16]],
  hold: [[1, 9], [14, 5], [5, 7], [12, 6]],
  wide: [[-5.5, 5.5], [-9.5, 2.5], [5.5, 5.5], [9.5, 2.5]]
};
const GRIPS: Record<Moment['arms'], HandName> = { down: 'hang', fold: 'fist', hips: 'fist', up: 'open', hold: 'fist', wide: 'palm' };

type Reach = readonly [near: Spot, hand: Spot, far: Spot, farHand: Spot];
/** Arms that hang, and go with the other foot when they walk. */
function hangs(m: Moment, ne: Spot, nh: Spot, fe: Spot, fh: Spot): Reach {
  if (m.phase === null) return [ne, nh, fe, fh];
  const s = Math.sin((m.phase / 16) * Math.PI * 2);
  const to = ([x, y]: Spot, k: number): Spot => [x + Math.round(k), y - Math.round(Math.abs(k) / 4)];
  return [to(ne, -s), to(nh, -s * 5), to(fe, s), to(fh, s * 5)];
}

/** Half a step of theirs, and how much road two of them cover, in units of a place. */
const STEP = 9;
export const CREW_CYCLE = 8 * STEP;

/** Legs that stand, the far one a little before the near, or walk if they have to. The one walked on is straight. */
function legs(sheet: Sheet, m: Moment, { hip, apart, cloth, widths }: { hip: number; apart: number; cloth: Mat; widths: readonly [number, number, number] }, shod: (x: number, y: number, as: Foot['as'], far: boolean) => void): void {
  const walking = m.phase !== null;
  for (const far of [true, false]) {
    const f: Foot = walking ? stepAt(m.phase! / 16 + (far ? 0.5 : 0), STEP, 4) : { x: far ? apart + 1 : -apart, up: 0, as: 'flat' };
    const hx = far ? 3 : -3;
    const ankle: Spot = [f.x, -3 - f.up];
    const knee: Spot = walking && !f.up ? [(hx + ankle[0]) / 2 + 0.6, (hip + ankle[1]) / 2] : joint(hx, hip, ankle[0], ankle[1], -hip / 2, -hip / 2 - 2.6, 1);
    body.leg(sheet, { hip: [hx, hip], knee, ankle, cloth, widths, far });
    shod(f.x, -Math.round(f.up), f.as, far);
  }
}
/** Lowest with the legs apart, and highest going over the one stood on. */
const bobbed = (m: Moment): number => (m.phase === null ? 0 : Math.round(Math.abs(Math.cos((m.phase / 16) * Math.PI * 2)) * 2));

// ---------------------------------------------------------------- the captain

/* 1 2 3 her cap; G g the braid; P p the peak and the shine on it; W w x her hair; b a brow. */
export const CAPTAIN = rowsOf(`
  ....111122222.....
  ..1112222222222...
  .11222222222GG23..
  .1222222222GGgg3..
  ..33333333332333..
  .WxgGGGGGGGGGGgPP.
  WWwxdddddPPPPPPppP
  WwWwdSbbbSSSbbb...
  WWWwdSSllkSSllk...
  WWwxdSSekSSSekS...
  WwWxsrrSSSSSSSnn..
  WWwxgrrSSSSSDSnn..
  wWwxddSSSSmmmSSs..
  .wxxdDSSSmSSSmSd..
  .....ddSSSSSss....`);
export const CAPTAIN_MOUTH = [[], rowsOf(`
  wWwxddSSSmmmmSSs..
  .wxxdDSSSmMMMmSd..
  .....ddSSSmmmss...`), rowsOf(`
  wWwxddSSmEEEEmSs..
  .wxxdDSSmMMMMmSd..
  .....ddSSmTTmss...`)];
/** What the wind has not had of her hair, tied with a bit of the rigging. */
const PLAIT = rowsOf(`
  .WWw.
  WWwwx
  wxWWx
  .WWwx
  WWwx.
  wxWWx
  .WWwx
  .TTT.
  .Wwx.
  .Wx..`);
export const CAPTAIN_PAINT: Paints = {
  ...flesh('#f4bfa0', '#e0a184', '#bd7a62', '#e08470'),
  m: rgb('#a8404a'), 1: rgb('#4d74a4'), 2: rgb('#2f4c74'), 3: rgb('#20314f'), G: rgb('#f6cd5c'), g: rgb('#c08a2c'), P: rgb('#1d1a2c'), p: rgb('#5d6684'),
  W: rgb('#f8f4ea'), w: rgb('#d9d3cb'), x: rgb('#a59cab'), b: rgb('#c9c0c0'),
  Y: rgb('#ffde72'), y: rgb('#f2c23c'), o: rgb('#cc8f22'), O: rgb('#a5661f'), V: rgb('#48618c'), v: rgb('#2f4c74'), K: rgb('#7c5a10')
};
export const OIL: Ramp = [rgb('#ffe27c'), rgb('#f0b936'), rgb('#bd7a2a')];
export const FAR_OIL: Ramp = [rgb('#e4ab38'), rgb('#cc8c2a'), rgb('#9c5e2c')];
const MUG = ramp('#e9eef0', '#b9c6d0');
export const SEA_RUBBER = mat('#17131f #26213a #403c52 #6d6884');
export const SEA_BOOT = mat('#0f0c16 #17131f #2c2840 #55506c');
export const HARD = mat('#6a302c #a8624e #e6a586 #fbd0b2');
/* A jersey that comes up to her chin. */
const NECK = rowsOf('.VVvvvvv. VVvvvvvvv VvVvvvvvv');

/* F f a collar as wide as the year it is from; T t the ticket, which nobody has taken off. */
const COLLAR = rowsOf(`
  ....FFFf......FFf...
  ...FFFFFf....FFFFf..
  ..FFFFFFFf..FFFFFFf.
  ...fFFFFFFfFFFFFFf..
  .....fFFFFfFFFFf....
  .......fFFfFFf......`);
export const COAT_PAINT: Paints = { ...CAPTAIN_PAINT, Y: rgb('#f2a05c'), y: rgb('#d9703a'), o: rgb('#a8472e'), O: rgb('#6d2c30'), K: rgb('#fff3d6'), G: rgb('#d8c3a4'), F: rgb('#fff3d6'), f: rgb('#d8c3a4') };
export const COAT: readonly string[] = COLLAR;
export const [SUEDE, FAR_SUEDE]: [Ramp, Ramp] = [[rgb('#f0a064'), rgb('#d4693a'), rgb('#933c34')], [rgb('#b85836'), rgb('#9c4432'), rgb('#6a2a34')]];

/** What she has on, from her shoulders to `n` rows down: a flap down the front of it, a cape across the back, and a hem that stands out behind. */
export function oilskin(sheet: Sheet, c: Tones, up: number, n: number, swing: number, back = false): void {
  const m: Mat = [towards(c[3], INK, 0.55), c[3], c[1], c[0]];
  // A foot of it at the bottom, as it was cut for a bigger man.
  const end = up + n;
  const hem = (x: number): number => x + Math.round((swing * n) / 25);
  const on = body.paint(sheet, body.poly([-5, up], [5, up], [10.5, up + 3], [12.5, up + 10], [11, up + 16], [hem(13.5), end], [hem(-14), end], [-12, up + 16], [-12.5, up + 8], [-10.5, up + 3]), m, { dim: 0.26 });
  const mark = (tone: 0 | 1 | 3, x0: number, y0: number, x1: number, y1: number): void => body.line(sheet, m, tone, [x0, y0], [x1, y1], on);
  body.band(sheet, on, end - 2, m, 1);
  if (back) {
    // It hangs over itself once, for the rain, and opens at the bottom, for the legs.
    mark(1, -10, up + 10, 10, up + 10);
    mark(3, -9, up + 11, 9, up + 11);
    mark(0, 0, up + 16, 0, end - 1);
    mark(3, 1, up + 16, 1, end - 1);
    return;
  }
  // The flap, one side over the other.
  mark(1, 1, up + 3, hem(1), end - 1);
  mark(3, 2, up + 3, hem(2), end - 1);
  if (n < 19) return;
  // Pockets for a rope and a sandwich, which have been in them for years.
  for (const x of [-10, 6]) {
    mark(1, x, up + 18, x + 4, up + 18);
    mark(3, x, up + 17, x + 4, up + 17);
  }
}

/** As she is every day, or in the coat she packed in 1974. */
export function captain(m: Moment, coat = false): Picture {
  const sheet = new Sheet(m.face);
  const [paint, near, back] = coat ? [COAT_PAINT, SUEDE, FAR_SUEDE] : [CAPTAIN_PAINT, OIL, FAR_OIL];
  // Sat down she is cut off at the hip, with her head where it was.
  const hip = m.sitting ? -1 : -22 + bobbed(m);
  const up = hip - 15 - m.breath;
  if (!m.sitting) {
    legs(sheet, m, { hip, apart: 7, cloth: SEA_RUBBER, widths: [7.6, 6.2, 5] }, (x, y, as, far) => {
      body.paint(sheet, body.tube([[x, y - 8], [x, y - 2]], [8, 6.6]), SEA_BOOT, { far });
      body.line(sheet, SEA_BOOT, 3, [x - 3, y - 8], [x + 3, y - 8]);
      body.shoe(sheet, as, x, y, SEA_BOOT, far);
    });
  }
  // The mug stays where it is while she writes somebody down.
  const pencil = m.arms === 'fold';
  const mug = m.arms === 'hold' || pencil;
  const [ne, nh, fe, fh] = m.arms === 'down' ? (m.sitting ? ([[-3, 7], [1, 10], [3, 7], [3, 10]] as const) : hangs(m, [-4.5, 8.5], [-3.5, 16], [4.5, 8.5], [4, 16])) : REACH[m.arms];
  const cuff = matOf(coat ? '#fff3d6' : '#f6cd5c');
  const arm = (far: boolean, elbow: Spot, hand: Spot, grip?: HandName) => {
    const [x, y] = [far ? 9 : -9, up + 4.5];
    // A shade deeper than the coat they lie against, or she has no arms.
    const sleeve = far ? back : ([near[1], towards(near[1], near[2], 0.5), near[2]] as Ramp);
    body.arm(sheet, { shoulder: [x, y], elbow: [x + elbow[0], y + elbow[1]], wrist: [x + hand[0], y + hand[1]], sleeve: [towards(sleeve[2], INK, 0.55), sleeve[2], sleeve[1], sleeve[0]], skin: HARD, widths: [7.2, 6.4, 5.4], cuff, grip, flip: grip !== 'hang' && hand[0] < 0, far });
  };
  // A hand held out in front is drawn over the coat, or it floats.
  const across = pencil || mug;
  if (!across) arm(true, fe, fh, GRIPS[m.arms]);
  draw(sheet, paint, NECK, -5, up - 1);
  const stride = m.phase === null ? 0 : Math.sin((m.phase / 16) * Math.PI * 2);
  oilskin(sheet, tonesOf(near), up, m.sitting ? up * -1 : hip + 11 - up, Math.round(stride));
  // A belt, so that there is a middle to her.
  if (!m.sitting) {
    const leather = mat('#2a1c14 #4a3020 #6e4a2c #96704a');
    body.paint(sheet, body.poly([-11.5, up + 13], [11.5, up + 13], [11.5, up + 16], [-11.5, up + 16]), leather);
  }
  // A clasp is one that shuts with gloves on.
  for (const y of m.sitting ? [6, 11] : [6, 13, 19]) {
    sheet.piece();
    sheet.box(0, up + y, 4, 1, paint.K);
    sheet.box(2, up + y, 1, 1, paint.G);
  }
  if (coat) draw(sheet, paint, COLLAR, -10, up);
  if (pencil) {
    // One hand up with the pencil in it.
    const [x, y] = [17, up + 3 - m.lift];
    arm(true, [6, 7], [x - 9, y - up - 4.5]);
    sheet.next();
    sheet.box(x - 1, y - 9, 2, 9, ramp('#e88a3c', '#a84c2e'));
    sheet.box(x - 1, y - 11, 2, 2, rgb('#f0d8b0'));
    sheet.box(x, y - 12, 1, 1, rgb('#33283a'));
    sheet.box(x - 1, y + 1, 2, 2, rgb('#e07a7a'));
    body.hand(sheet, 'hold', [x, y], HARD);
  } else if (mug) arm(true, [4, 9], [-2, 13], 'fist');
  let rows = m.mouth ? over(CAPTAIN, 12, CAPTAIN_MOUTH[m.mouth]) : CAPTAIN;
  if (m.blink) rows = over(rows, 8, [rows[8].replace(/l/g, 'S'), rows[9].replace(/[ek]/g, 'l')]);
  draw(sheet, CAPTAIN_PAINT, rows, -9, up - 13);
  const plait = () => draw(sheet, CAPTAIN_PAINT, PLAIT, -12, up + 1);
  if (!mug) {
    plait();
    arm(false, ne, nh, GRIPS[m.arms]);
    return sheet.finish();
  }
  const [hx, hy] = [13, up + 11 - m.lift];
  arm(false, [1, 11], [hx + 5, hy - up - 5]);
  plait();
  sheet.next();
  sheet.box(hx + 1, hy - 4, 6, 8, MUG);
  sheet.box(hx + 2, hy - 4, 4, 1, rgb('#7a4a30'));
  body.hand(sheet, 'hold', [hx, hy], HARD);
  return sheet.finish();
}

// ------------------------------------------------------------- Auld Jaume

/* O o a bobble; R r q a red hat, light to dark; C c its stripe; B W w x eyebrows and beard, light to dark. */
const FISHER = rowsOf(`
  .....OOo..........
  ....OOooo.........
  .....oooRr........
  .....RRrrrrq......
  ...RRrrrrrrrqq....
  ..RRrrrrrrrrrrq...
  ..CCCCCCCCCCccc...
  .RrqRrqRrqRrqrq...
  .RrqRrqRrqRrqrq...
  ..xwdSSSSSSSSd....
  .sswWBBWSSSWBBW...
  .sdwwWwdSSSdwWws..
  .ssWdSekSSSekSns..
  ..WWwDSSSSSSDSnns.
  ..WWwrrSSSSSrssnnn
  ..WWwWWWWWWWDssssr
  ..wWWWBBWWWBBWDrd.`);
const FISHER_MOUTH = [rowsOf(`
  .wWWWWWwxxxwWWWWw.`), rowsOf(`
  .wWWWWwMMMMMwWWWw.`), rowsOf(`
  .wWWWWMMMMMMMWWWw.
  .wWWWWwTTTTTwWWWw.`)];
/** The last rows of his face, the near half of them pink. */
const SHAVEN = rowsOf(`
  ..WWwrrSSSSSrssnnn
  ..WWwWWWWWSSSSSSsr
  ..wWWWBBWWWSSSSrd.`);
const BEARD = rowsOf(`
  .wWWWWWWWWWWWWWWw.
  .wWWwWWWBWWWwWWWw.
  .xWWwWWWBWWWwWWwx.
  ..wWWwWWWWWwWWWw..
  ..xWWwWWBWWwWWwx..
  ...wWWwWBWwWWWw...
  ...xwWwWWWwWWwx...
  ....xWWwWWwWwx....
  .....wWWwWWwx.....
  ......xWwWwx......
  .......xwWx.......
  ........wx........`);
/** What is under the hat once there is somebody to take it off for: combed, with water, and a parting. */
const COMBED = rowsOf(`
  ..................
  .....BBBWWWWw.....
  ...BBWWWwWWWWWw...
  ..BWWWWwBBWWWwww..
  .BWWWwBBWWWWwwwww.
  .WWWwBWWWWWwwddwx.
  .WWwBWWwwddSSSSd..
  .wwBwwxdSSSSSSSS..
  .wwwxdSSSSSSSSSd..`);
/** Half a shave: the half towards the booth. */
const HALF_MOUTH = [rowsOf(`
  .wWWWWWwmmmmSSSs..`), rowsOf(`
  .wWWWWwMMMMMSSSs..`), rowsOf(`
  .wWWWWMMMMMMMSSs..
  .wWWWWwTTTTSSSd...`)];
const HALF_BEARD = rowsOf(`
  .wWWWWWWWWSSSSSs..
  .wWWwWWWBxsSPSd...
  .xWWwWWWWxdddd....
  ..wWWwWWWx........
  ..xWWwWWBx........
  ...wWWwWWx........
  ...xwWwWWx........
  ....xWWwWx........
  .....wWWwx........
  ......xWwx........
  .......xwx........
  ........wx........`);
/* A wellington, 1 to 4 from the light to the dark, its top turned down, its toe forward, and its sole. */
const WELLY = rowsOf(`
  .11122334.
  .33333344.
  ..112234..
  ..112234..
  ..112234..
  ..112234..
  ..112234..
  ..1122344.
  ..11222334
  .112222334
  .SSSSSSSSS`);
const TIPPED_WELLY = rowsOf(`
  .1112....
  1112234..
  .1122334.
  .4122334.
  ..1122334
  ..S122334
  ..SS11234
  ....S1233
  .....SSSS`);
const FISHER_PAINT: Paints = {
  ...flesh('#e2ab88', '#cb8c68', '#a56a4c', '#d9775c'),
  O: rgb('#fbf0d8'), o: rgb('#d3bfa6'), R: rgb('#e8705c'), r: rgb('#c9483f'), q: rgb('#8f2d3b'), C: rgb('#f0e2c4'), c: rgb('#c9ad94'),
  P: rgb('#e0504a'), B: rgb('#fffdf5'), W: rgb('#ece6dc'), w: rgb('#cbc2c4'), x: rgb('#9c91a4'),
  A: rgb('#5f9db4'), a: rgb('#3f7a94'), z: rgb('#2b5268'), H: rgb('#e6eeea'), h: rgb('#a9bcc6'), K: rgb('#2a3338')
};
/* His jersey, near and far, and the hoops on each. */
const WOOL = mat('#1c3148 #2a4a6a #3f7a94 #6aa8bc');
const FAR_WOOL = mat('#182840 #233a58 #305c78 #3c7490');
const HOOP = mat('#3c4a66 #b2bacc #e2e4e2 #fbf8ec');
const FAR_HOOP = mat('#30385a #8088a4 #a4aec0 #c0c8d0');
const OLD = mat('#5c3230 #94593f #d2946f #efbd98');
const SEA_TROUSERS = mat('#1c1f28 #2c323e #4a565e #748088');
const WELLIES: Ramp = [rgb('#8ccc78'), rgb('#4a9c5a'), rgb('#256048')];
const FAR_WELLIES: Ramp = [rgb('#4c9458'), rgb('#33784a'), rgb('#1c4a3e')];
/** How wide his sheet is, for finding the rows of it. */
const WIDE = 72;
/** How high the barrel is that he sits on, in pixels. */
const BARREL = 14;

/**
 * How it is going with him. He slumps until he has caught something, throws his
 * hand up when he does, sits straight from then on, and combs and half shaves
 * once he has been asked to tea. `stuck` is the barrel, which gets up when he does.
 */
export interface Jaume {
  straight?: boolean;
  combed?: boolean;
  hurrah?: boolean;
  stuck?: boolean;
  /** The hat back on over the parting, as long as there is something under it. */
  capped?: boolean;
  /** To see whether anybody is looking. */
  glances?: boolean;
}

/** One of them on, with the foot at `x`, `y`. */
function welly(sheet: Sheet, near: boolean, x: number, y: number, tip = false): void {
  const c = near ? WELLIES : FAR_WELLIES;
  const rows = tip ? TIPPED_WELLY : WELLY;
  sheet.next();
  draw(sheet, { 1: c[0], 2: c[1], 3: towards(c[1], c[2], 0.6), 4: c[2], S: rgb('#1b2f2c') }, rows, Math.round(x) - (tip ? 4 : 5), Math.round(y) + 1 - rows.length);
}

/** The hoops go round whatever is in it: `where` says how far along that is, and whether there is one there. */
function hooped(sheet: Sheet, face: 1 | -1, wool: Mat, hoop: Mat, where: (x: number, y: number) => number): void {
  sheet.color.forEach((c, i) => {
    const tone = c ? wool.indexOf(c as Paint) : -1;
    if (tone < 1) return;
    const [x, y] = [(i % WIDE) - (WIDE >> 1), Math.floor(i / WIDE) - (sheet.color.length / WIDE - 7)];
    const at = where(face > 0 ? x : -1 - x, y);
    if (((Math.round(at) % 4) + 4) % 4 === 1) sheet.color[i] = hoop[tone];
  });
}
/** How far down an arm somewhere is. */
const downArm = (a: Spot, b: Spot, c: Spot) => (x: number, y: number): number => {
  const on = (p: Spot, q: Spot) => {
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const far = Math.hypot(dx, dy) || 1;
    const k = ((x - p[0]) * dx + (y - p[1]) * dy) / far;
    const near = Math.max(0, Math.min(far, k));
    return { k, off: Math.hypot(x - p[0] - (dx / far) * near, y - p[1] - (dy / far) * near), far };
  };
  const [u, v] = [on(a, b), on(b, c)];
  return u.off <= v.off ? u.k : u.far + v.k;
};

export function fisher(m: Moment, { straight, combed, hurrah, stuck, capped, glances }: Jaume = {}): Picture {
  const sheet = new Sheet(m.face, WIDE);
  const hip = m.sitting ? -BARREL : -21 + bobbed(m);
  const up = hip - (m.sitting ? 13 : 14) - m.breath;
  // His head sinks into his shoulders until there is something to hold it up for.
  const slumped = !(straight || combed || hurrah || stuck);
  // On its side, held on by thirty years.
  if (stuck) draw(sheet, CASK_PAINT, LYING, -21, hip - 10);
  const walks = () => legs(sheet, m, { hip, apart: 4, cloth: SEA_TROUSERS, widths: [6.8, 5.6, 4.6] }, (x, y, as, far) => welly(sheet, !far, x, y, as !== 'flat' && y < 0));
  const hush = m.sitting && m.arms === 'hips';
  const rod = m.arms === 'hold' || hush || (m.sitting && m.arms === 'fold');
  const shows = m.talking && m.arms === 'hold';
  const [ne, nh, fe, fh] = m.arms === 'down' ? (m.sitting ? ([[0, 7], [10, 10], [4, 6], [9, 8]] as const) : hangs(m, [-2.5, 8], [-1, 15], [3, 8], [3, 15])) : REACH[m.arms];
  const along: Partial<Record<'near' | 'far', (x: number, y: number) => number>> = {};
  const arm = (near: boolean, elbow: Spot, hand: Spot, grip?: HandName) => {
    const from: Spot = [near ? -6.5 : 6, up + 4];
    const [e, to]: [Spot, Spot] = [[from[0] + elbow[0], from[1] + elbow[1]], [from[0] + hand[0], from[1] + hand[1]]];
    body.arm(sheet, { shoulder: from, elbow: e, wrist: to, sleeve: near ? WOOL : FAR_WOOL, skin: OLD, widths: [6.4, 5.6, 4.8], grip, flip: grip !== 'hang' && hand[0] < 0, far: !near });
    along[near ? 'near' : 'far'] = downArm(from, e, to);
  };
  // The far one comes out from behind him either way, and with a rod in it goes on up to that.
  const far = () => (rod ? arm(false, [6, 7], [5, 6]) : arm(false, fe, fh, GRIPS[m.arms]));
  if (m.sitting) {
    body.leg(sheet, { hip: [3, hip - 2], knee: [19, hip - 3], ankle: [20, -5], cloth: SEA_TROUSERS, widths: [6.6, 5.4, 4.6], far: true });
    welly(sheet, false, 20, 0);
    far();
  } else {
    far();
    walks();
  }
  // A back that has been bent over a hole in the ice, or would have been if there were any.
  const trunk: body.Torso = { top: [0, up], hem: [0, hip + 2], sh: 8, waist: 6.4, low: 6.8, hunch: slumped ? 1.5 : 0 };
  const jersey = body.torso(sheet, trunk, WOOL);
  body.band(sheet, jersey, hip, WOOL, 1, 2);
  // The lap goes in front of the jersey.
  if (m.sitting) {
    body.leg(sheet, { hip: [-3, hip], knee: [12, hip], ankle: [10, -5], cloth: SEA_TROUSERS, widths: [7, 5.8, 4.8] });
    welly(sheet, true, 10, 0);
  }
  const chin = up + (slumped ? 2 : 0);
  // His arm goes in under the beard, as everything does.
  const beard = () => {
    sheet.next();
    draw(sheet, FISHER_PAINT, face, -8, chin - 15);
    draw(sheet, FISHER_PAINT, [...mouth, ...(combed ? HALF_BEARD : BEARD).slice(mouth.length - 1)], -7, chin + 2);
    // All one piece, or there is a line between his face and his beard.
    sheet.join();
  };
  const mouth = (combed ? HALF_MOUTH : FISHER_MOUTH)[hurrah ? 2 : m.mouth];
  const bald = combed ? [...(capped ? FISHER.slice(0, 9) : COMBED), ...FISHER.slice(9, 14), ...SHAVEN] : FISHER;
  const bare = glances ? over(bald, 12, [bald[12].replace(/Sek/g, 'ekS')]) : bald;
  const face = m.blink && !hurrah ? over(bare, 12, [bare[12].replace(/[ek]/g, 'D')]) : bare;
  if (rod && !shows && !hush && !hurrah) arm(true, [-1, 8], [10, 8]);
  beard();
  if (rod) {
    // The butt of it, tucked under his arm; the rest is drawn in the harbour, where it moves.
    sheet.limb(2, ramp('#a87c48', '#7a5a34'), 4, hip + 2, 10, hip - 8);
    body.hand(sheet, 'hold', [10, up + 9], OLD);
  }
  if (hurrah) arm(true, [-7, -4], [-8.5, -16 - m.lift], 'open');
  // A finger up to where his mouth must be.
  else if (hush) arm(true, [-1, 8], [12, 2], 'finger');
  else if (rod && !shows) body.hand(sheet, 'fist', [4, hip - 2], OLD);
  // It was this big.
  else if (rod) arm(true, [-6, 6], [-11, -3 - m.lift], 'open');
  else arm(true, ne, nh, GRIPS[m.arms]);
  hooped(sheet, m.face, WOOL, HOOP, (x, y) => y - up + (x > 5 ? 1 : x < -7 ? 1 : 0));
  if (along.near) hooped(sheet, m.face, WOOL, HOOP, along.near);
  if (along.far) hooped(sheet, m.face, FAR_WOOL, FAR_HOOP, along.far);
  const made = sheet.finish();
  return m.sitting ? { ...made, oy: made.oy - BARREL } : made;
}

// ----------------------------------------------------------------- Dolors

/* H h x red hair, light to dark; j a pin; b brows; o an earring; R lips. */
export const DOLORS = rowsOf(`
  .....HHHhx.j......
  ....HHhhhhxjj.....
  ....Hhhhhhxj......
  ...HxxxxxxHHhx....
  ..HHHHHHhhhhhhx...
  .HHHHhhhhhhhhhhx..
  .HHhhhhxxxxxhhhx..
  .HhhxdSSSSSSSxhx..
  .hhxdSbbSSSSSbxx..
  .xhxdSSbbbSbbbS...
  ..xddSSlkSSSlkS...
  ..sdsSSekSSSekSn..
  ..ddsSSSSSSSSSnnn.
  ..oDsrrSSSSSSrnn..
  ...oddrSSRRRRRSs..
  ....dDsSSSrrrSd...
  .....ddddSSSSd....`);
export const DOLORS_MOUTH = [[], rowsOf(`
  ...oddrSRMMMMRSs..
  .....dDSSRRRRSd...`), rowsOf(`
  ...oddrSREEEERSs..
  .....dDSRMMMMRd...
  ......dddRRRRd....`)];
/** Her face when an answer has gone home. */
const DOLORS_HIT = rowsOf(`
  .hhhxdbbSSSSbbhhx.
  .hhxdSSSSSSSSSxx..
  .xhxdSSeeSSSeeS...
  ..xddSSekSSSekS...
  ..sdsSSekSSSekSn..
  ..ddsSSSSSSSSSnnn.
  ..oDsrrSSSSSSrnn..
  ...oddrSSSRRSSSs..
  .....dDSSRMMRSd...
  ......ddSSRRSd....`);
export const DOLORS_PAINT: Paints = {
  ...flesh('#f8ccb0', '#e2a68c', '#bd7a6a', '#ea8f80'),
  H: rgb('#d8663a'), h: rgb('#a8402a'), x: rgb('#6e2430'), j: rgb('#f0c04c'), b: rgb('#6e2430'), o: rgb('#f0c04c'), R: rgb('#c8283c'),
  Q: rgb('#d9667a'), q: rgb('#b8455a'), u: rgb('#7c2c46'), A: rgb('#fbf8ee'), a: rgb('#d9d2d4'), c: rgb('#aca0b4'), C: rgb('#e6dfe0')
};
export const HAM: Ramp = [rgb('#fbd3b8'), rgb('#eab094'), rgb('#b06a5c')];
const CLOTH = ramp('#e4ecee', '#a4b4c8');
const GLASS = ramp('#d5e6e4', '#9dbcc4');
const LINEN = mat('#6e5a68 #c4b8c6 #efe9e4 #fffcf2');
export const RED_BLOUSE = mat('#4e1830 #8a2f42 #b8455a #d9667a');
export const FAR_RED = mat('#3e1428 #5c1f3a #842c44 #a03c54');
const SKIRT = mat('#4a1c2c #7c2c46 #a84c58 #e0857c');
export const HAM_SKIN = mat('#7c3c34 #b06a5c #eab094 #fbd3b8');
const STOCKING = mat('#1d1722 #33283a #4a3a4a #6a5668');
const HER_SHOE = mat('#1d1722 #33283a #5a4038 #7c5a48');

/** What a bout does to them: `strikes` with a finger out for whoever they are against, or `reels` from what came back. */
export type Bout = 'strikes' | 'reels';

/** What is under the bar when there is one: her skirt and the apron with its frill. */
function skirts(sheet: Sheet, hip: number): void {
  const skirt = body.paint(sheet, body.poly([-10, hip - 2], [10, hip - 2], [12, hip + 12], [-13, hip + 12]), SKIRT, { dim: 0.22 });
  for (const x of [-7, 7]) body.line(sheet, SKIRT, 1, [x * 0.8, hip + 1], [x, hip + 11], skirt);
  const apron = body.paint(sheet, body.poly([-7, hip - 1], [8, hip - 1], [10, hip + 8], [-10, hip + 8]), LINEN, { dim: 0.25 });
  // Gathered at the waist, so its folds open on the way down.
  for (const x of [-3, 4]) body.line(sheet, LINEN, 1, [x * 0.7, hip + 1], [x, hip + 5], apron);
  // The frill: one tuck after another.
  body.band(sheet, apron, hip + 6, LINEN, 1);
  for (let x = -9; x < 10; x += 3) body.dots(sheet, LINEN, 1, [[x, hip + 7]], apron);
}

/** Her from the neck to the waist: a blouse open at the throat, and the bib of the apron over it. `by` is how far she has gone with it. */
function bodice(sheet: Sheet, up: number, hip: number, by = 0): void {
  const trunk: body.Torso = { top: [by, up], hem: [0, hip], sh: 11.5, waist: 8, low: 10 };
  const on = body.torso(sheet, trunk, RED_BLOUSE);
  body.paint(sheet, body.poly([by - 4, up], [by + 4, up], [by + 0.5, up + 6]), HAM_SKIN, { flat: 2, patch: true });
  const bib = body.both(body.poly([by - 5, up + 7], [by + 6, up + 7], [8, hip], [-7, hip]), on);
  body.paint(sheet, bib, LINEN, { dim: 0.22 });
  for (const side of [-1, 1]) body.line(sheet, LINEN, 2, [by + side * 5, up + 7], [by + side * 6, up + 1], on);
  body.band(sheet, on, hip - 2, LINEN, 1, 2);
}

export function dolors(m: Moment, bout?: Bout): Picture {
  const sheet = new Sheet(m.face);
  // Behind the bar she is drawn from the waist, with her head where it was.
  const hip = m.sitting ? 0 : -21 + bobbed(m);
  const up = hip - 18 - m.breath + (m.sitting ? 0 : 1);
  if (!m.sitting) {
    legs(sheet, m, { hip, apart: 4, cloth: STOCKING, widths: [6.4, 5, 4] }, (x, y, as, far) => body.shoe(sheet, as, x, y, HER_SHOE, far));
    skirts(sheet, hip);
  }
  const arm = (near: boolean, elbow: Spot, hand: Spot, grip?: HandName) => {
    // Leaning, they are a little higher, or the bar has the one underneath.
    const [x, y] = [near ? -9.5 : 9.5, up + (m.sitting && m.arms === 'fold' && !bout ? 3 : 5)];
    const to: Spot = [x + hand[0], y + hand[1]];
    body.arm(sheet, { shoulder: [x, y], elbow: [x + elbow[0], y + elbow[1]], wrist: to, sleeve: near ? RED_BLOUSE : FAR_RED, skin: HAM_SKIN, widths: m.arms === 'fold' ? [8, 6, 5] : [8, 6.8, 5.4], to: m.arms === 'fold' ? 0.35 : 0.25, grip, flip: grip !== 'hang' && hand[0] < 0, far: !near });
    return to;
  };
  if (bout) {
    const hit = bout === 'reels';
    const by = hit ? -3 : 3;
    // The whole of her goes with it, one way or the other.
    if (hit) arm(false, [6, -1], [9, -10 - m.lift], 'open');
    bodice(sheet, up, hip, by);
    let rows = hit ? over(DOLORS, 7, DOLORS_HIT) : DOLORS;
    if (m.mouth) rows = over(rows, 14, DOLORS_MOUTH[m.mouth]);
    sheet.next();
    draw(sheet, DOLORS_PAINT, rows, by * 2 - 9, up - (hit ? 14 : 12));
    if (!hit) arm(false, [5, 7], [15, 5 - m.lift], 'point');
    arm(true, hit ? [0, 7] : [-6, 5], hit ? [10, 4] : [1, 11], hit ? 'flat' : 'fist');
    return sheet.finish();
  }
  const polishing = m.arms === 'hold';
  // Arms folded, and leaning over the bar on them when it is between the two of them.
  const folded = m.arms === 'fold';
  const leaning = m.sitting && folded;
  const planted = m.sitting && m.arms === 'down';
  const scolding = m.talking && !planted && m.arms !== 'up' && !folded;
  // Folded, the near arm is on top with its hand up on the other one, and the far arm goes under it and out of sight.
  // The sleeves come further down then and the arms are slimmer, or the two are one patch of skin.
  const [ne, nh, fe, fh] = leaning ? ([[-3, 9], [15, 7.5], [3, 10], [-17, 11]] as const) : folded ? ([[-3, 8.5], [16, 3.5], [3, 9], [-18, 8]] as const) : planted ? ([[-4, 5], [-1, 11], [4, 5], [2, 11]] as const)
    : m.arms === 'down' ? hangs(m, [-3.5, 8], [-1, 15], [3.5, 8], [1, 15]) : REACH[m.arms];
  const held: HandName = planted || folded ? 'flat' : GRIPS[m.arms];
  if (!polishing && !scolding && !folded) arm(false, fe, fh, held);
  bodice(sheet, up, hip, leaning ? 1 : 0);
  if (folded) arm(false, fe, fh);
  let rows = m.mouth ? over(DOLORS, 14, DOLORS_MOUTH[m.mouth]) : DOLORS;
  if (m.blink) rows = over(rows, 10, [rows[10].replace(/[lk]/g, 'S'), rows[11].replace(/[ek]/g, 'l')]);
  sheet.next();
  draw(sheet, DOLORS_PAINT, rows, leaning ? -3 : -9, up - (leaning ? 11 : 15));
  if (scolding) {
    // One finger, which has emptied this room before.
    arm(false, [5, 5], [11, -4 - m.lift], 'finger');
    arm(true, [-7, 6], [-1, 11], 'fist');
  } else if (polishing) {
    const [x, y] = arm(false, [3, 7], [-2, 5]);
    sheet.next();
    sheet.box(x - 1, y - 7, 6, 8, GLASS);
    sheet.box(x, y - 6, 1, 5, [255, 255, 255]);
    body.hand(sheet, 'hold', [x, y], HAM_SKIN);
    const [hx, hy] = arm(true, [0, 9], [12, 6 - m.breath * 2]);
    sheet.next();
    sheet.box(hx - 1, hy - 3, 6, 5, CLOTH);
    sheet.box(hx + 1, hy + 2, 4, 4, CLOTH);
    sheet.box(hx + 1, hy + 4, 4, 1, rgb('#c9524a'));
    body.hand(sheet, 'fist', [hx, hy], HAM_SKIN);
  } else {
    arm(true, ne, nh, held);
  }
  return sheet.finish();
}

// ------------------------------------------------------------------- Quim

/* 1 2 3 a flat cap; G its button; H h x grey hair and moustache; r R his nose; b brows. */
const QUIM = rowsOf(`
  .....1112222......
  ...111222222222...
  ..11222232222222..
  .1222222232222222.
  .2233333333333333p
  ..hxdSSSSSSSp333..
  ..hxdSSSSSSbbb....
  .sshdSbbbSSSSSb...
  .sdxdSllSSSSllS...
  .ssddSekSSSSekrr..
  ..sdsrrSSSSSSrRRr.
  ...dsrrSSHHSSrrrr.
  ...dHsSHHHHHSSHrq.
  ...dhHHhhHHhhHHh..
  ....dxhmhhhmhhxs..
  .....ddSmmmSss....`);
const QUIM_MOUTH = [[], rowsOf(`
  ....dxhMMMMMhhxs..
  .....ddSTTTSss....`), rowsOf(`
  ....dxhMEEEMhhxs..
  .....ddMMTTMss....
  ......ddSSSs......`)];
const QUIM_PAINT: Paints = {
  ...flesh('#f2b892', '#dc9670', '#b06c50', '#e0705c'),
  1: rgb('#a08c6c'), 2: rgb('#786450'), 3: rgb('#4a3a3c'), p: rgb('#4a3a3c'), H: rgb('#cfc8cc'), h: rgb('#a49ca8'), x: rgb('#6e6478'), b: rgb('#8a8290'), R: rgb('#ff9a86'), q: rgb('#a83444'),
  J: rgb('#9cae70'), j: rgb('#7a8a5a'), v: rgb('#4c5a40'), W: rgb('#f4ead2'), w: rgb('#d3c3b4'), u: rgb('#a8968e'), C: rgb('#d9544a'), c: rgb('#983244'), K: rgb('#43302a'), G: rgb('#f0c04c'), B: rgb('#8a5a3a')
};
const TWEED = mat('#2e3630 #445046 #76875a #a9b87c');
const FAR_TWEED = mat('#28302c #3e4a42 #5c6a48 #74835a');
const CORDS = mat('#2c2028 #46343a #705a48 #9c8260');
const PINK = mat('#6a302c #a85c4c #e8a180 #fbcaa8');
const BROGUES = mat('#2a1418 #422428 #74402a #a8643c');
const SHIRTING = mat('#6e5a58 #c9b49c #ecdfc6 #fffaf0');

/** A jacket that has not met in the middle since 1988, and what has come between the two halves of it. */
function belly(sheet: Sheet, x: number, up: number, hip: number): void {
  const trunk: body.Torso = { top: [x, up], hem: [x * 0.5, hip + 2], sh: 8.6, waist: 8.8, low: 8.8, belly: 4, hunch: 1 };
  const coat = body.torso(sheet, trunk, TWEED);
  // Out between the fronts of the jacket, which gave up on meeting over it.
  sheet.piece();
  const shirt = body.paint(sheet, body.poly([x, up + 1], [x + 5, up + 1], [x + 7, up + 5], [x + 9, up + 9], [x + 9, hip - 2], [x + 6, hip], [x + 1, hip], [x, up + 8]), SHIRTING);
  const at = (y: number): number => Math.round(body.middle(trunk, y)) + 5;
  // It pulls at the buttons that are left.
  for (const y of [up + 6, up + 10]) {
    body.line(sheet, SHIRTING, 1, [at(y) - 2, y], [at(y) - 1, y], shirt);
    body.dots(sheet, BROGUES, 2, [[at(y), y]]);
  }
  body.band(sheet, shirt, hip - 2, BROGUES, 1, 2);
  // One brace down it, which is all that is left in charge.
  body.line(sheet, CORDS, 1, [x + 1, up + 1], [x + 3, hip - 3], shirt);
  sheet.piece();
  sheet.box(at(hip - 2), hip - 2, 2, 2, QUIM_PAINT.G);
  // A pocket, with the flap out.
  body.line(sheet, TWEED, 0, [x - 7, hip - 4], [x - 3, hip - 4], coat);
  body.line(sheet, TWEED, 3, [x - 7, hip - 5], [x - 3, hip - 5], coat);
  body.paint(sheet, body.poly([x - 2, up], [x + 6, up], [x + 4, up + 3], [x + 3, up + 6], [x + 1, up + 3]), matOf('#d9544a', '#983244'));
}
/** How high his stool is, in pixels. */
const STOOL = 21;

/** What his cap comes off, and stays in the air for. */
const QUIM_HIT = rowsOf(`
  ....dSSSSSSSd.....
  ...dSSSSSSSSSd....
  ..hdSSSSSSSSSSd...
  ..hxSbbbSSSbbbd...
  .sshdSSSSSSSSSb...
  .sdxdSeeSSSSeeS...
  .ssddSekSSSSekrr..`);

/** `dry` is wherever nobody has given him anything: he holds up the hand that it ought to be in, and looks at that. */
export function quim(m: Moment, bout?: Bout, dry = false): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? -STOOL : -21 + bobbed(m);
  const up = hip - 13 - m.breath;
  const shod = (x: number, y: number, as: Foot['as'], far: boolean) => body.shoe(sheet, as, x, y, BROGUES, far);
  const walks = () => legs(sheet, m, { hip, apart: 5, cloth: CORDS, widths: [7, 5.6, 4.6] }, shod);
  if (m.sitting) {
    // One foot up on the rung and the other a little farther out.
    body.leg(sheet, { hip: [1, hip - 2], knee: [13, hip - 2], ankle: [14, -12], cloth: CORDS, widths: [6.6, 5.4, 4.4], far: true });
    shod(14, -9, 'flat', true);
  }
  const [ne, nh, fe, fh] = m.arms === 'down' ? hangs(m, [-2.5, 8], [-1, 15], [3, 8], [4, 15]) : REACH[m.arms];
  const arm = (near: boolean, elbow: Spot, hand: Spot, grip?: HandName) => {
    const [x, y] = [near ? -7 : 6, up + 4];
    const to: Spot = [x + hand[0], y + hand[1]];
    body.arm(sheet, { shoulder: [x, y], elbow: [x + elbow[0], y + elbow[1]], wrist: to, sleeve: near ? TWEED : FAR_TWEED, skin: PINK, widths: [6.6, 5.6, 4.8], grip, flip: grip !== 'hang' && hand[0] < 0, far: !near });
    return to;
  };
  const pint = (x: number, y: number) => {
    sheet.next();
    sheet.box(x, y - 6, 6, 9, ramp('#eda63c', '#c06f2a'));
    sheet.box(x, y - 8, 6, 2, ramp('#fff8e4', '#e2d2ba'));
    sheet.box(x + 1, y - 5, 1, 6, rgb('#ffe08a'));
  };
  const lap = () => {
    if (!m.sitting) return;
    body.leg(sheet, { hip: [-4, hip - 1], knee: [8, hip - 1], ankle: [6, -10], cloth: CORDS, widths: [7.2, 5.8, 4.6] });
    shod(6, -7, 'flat', false);
  };
  const done = (): Picture => {
    const made = sheet.finish();
    return m.sitting ? { ...made, oy: made.oy - STOOL } : made;
  };
  if (bout) {
    const hit = bout === 'reels';
    const by = hit ? -2 : 2;
    arm(false, hit ? [6, -3] : [7, 2], hit ? [10, -12 - m.lift] : [15, 0 - m.lift], hit ? 'open' : 'point');
    if (!m.sitting) walks();
    belly(sheet, by, up, hip);
    lap();
    const mouth = m.mouth || hit ? QUIM_MOUTH[m.mouth || 1] : QUIM.slice(14, 16);
    sheet.next();
    draw(sheet, QUIM_PAINT, hit ? [...QUIM_HIT, ...QUIM.slice(10, 14), ...mouth] : over(QUIM, 14, mouth), by * 2 - 9, up - (hit ? 11 : 12));
    if (hit) draw(sheet, QUIM_PAINT, QUIM.slice(0, 5), -17, up - 22);
    const [hx, hy] = arm(true, hit ? [0, 8] : [-1, 8], hit ? [13, 6] : [12, 8]);
    pint(hx + 1, hy);
    // Some of it has not stopped yet.
    if (hit) for (const [dx, dy] of [[8, -10], [10, -7], [5, -12]]) sheet.box(hx + dx, hy + dy, 1, 2, rgb('#eda63c'));
    body.hand(sheet, 'hold', [hx, hy + 1], PINK);
    return done();
  }
  // On its way up, his beer stops for anything worth hearing.
  const stopped = m.sitting && m.arms === 'up';
  const drinking = m.arms === 'hold' || stopped;
  // A hand held out in front is drawn over the jacket, or it floats.
  const across = m.arms === 'fold';
  if (!drinking && !across) arm(false, fe, fh, GRIPS[m.arms]);
  if (!m.sitting) walks();
  belly(sheet, 0, up, hip);
  lap();
  if (drinking && m.talking) arm(false, [7, 5], [12, -3 + m.lift], 'open');
  if (across) arm(false, fe, fh, 'fist');
  let rows = m.mouth ? over(QUIM, 14, QUIM_MOUTH[m.mouth]) : QUIM;
  if (m.blink) rows = over(rows, 8, [rows[8].replace(/l/g, 'S'), rows[9].replace(/[ek]/g, 'l')]);
  sheet.next();
  draw(sheet, QUIM_PAINT, rows, -9, up - 14);
  if (drinking && dry) arm(true, [0, 9], [15, 3], 'palm');
  else if (drinking) {
    const [x, y] = arm(true, stopped ? [5, 8] : [0, 9], stopped ? [14, -4] : [15, 5 - m.lift]);
    pint(x + 1, y);
    body.hand(sheet, 'hold', [x, y + 1], PINK);
  } else arm(true, ne, nh, GRIPS[m.arms]);
  return done();
}

// ------------------------------------------------- what they have about them

const made = new Map<string, Picture>();
const once = (name: string, paint: (sheet: Sheet) => void): Picture => {
  let picture = made.get(name);
  if (!picture) {
    const sheet = new Sheet(1);
    paint(sheet);
    made.set(name, (picture = sheet.finish()));
  }
  return picture;
};

/** The stool Quim has had since it was a tree. */
export const stool = (): Picture => once('stool', sheet => {
  const wood = ramp('#7a5238', '#543528');
  const seat = 2 - STOOL;
  sheet.limb(2, ramp('#543528'), 2, seat + 3, 5, 0);
  sheet.limb(3, wood, -4, seat + 3, -7, 0);
  sheet.limb(3, wood, 4, seat + 3, 8, 0);
  sheet.next();
  sheet.box(-6, -7, 14, 2, ramp('#e0b95a', '#a5742e'));
  sheet.next();
  sheet.box(-7, seat + 2, 15, 2, wood);
  sheet.next();
  sheet.box(-7, seat - 2, 15, 1, ramp('#a83c4a', '#702438'));
  sheet.box(-8, seat - 1, 17, 3, ramp('#a83c4a', '#702438'));
  for (let x = -6; x < 8; x += 3) sheet.dot(x, seat + 1, rgb('#f0c04c'));
});

/** Auld Jaume's barrel, empty since it was a seat. */
const CASK = rowsOf(`
  ...LLLLLLLLLLlll...
  ..iiiiiiiiiiiiiii..
  .IIIIIIIIIiiiiiiii.
  .LLlLllllkllllkddd.
  .LLlLllllkllllkddd.
  LLllLllllkllllkkddd
  IIIIIIIIIIiiiiiiiig
  LLllLlllkkllllkkddd
  LLllLllllkllllkkddd
  LLllLllllkllllkkddd
  IIIIIIIIIIiiiiiiiig
  .LLlLllllkllllkddd.
  .LLlLllllkllllkddd.
  .IIIIIIIIIiiiiiiii.
  ..Llllllllllllddd..`);
const CASK_PAINT: Paints = { L: rgb('#dca468'), l: rgb('#b67a43'), k: rgb('#7a4a2c'), d: rgb('#865230'), I: rgb('#a9b0ba'), i: rgb('#6e7480'), g: rgb('#474a58') };
/** The same, from the side it has when it goes for a walk. */
const LYING = [...CASK[0]].map((_, i) => CASK.map(row => row[i]).join(''));
export const barrel = (): Picture => once('barrel', sheet => draw(sheet, CASK_PAINT, CASK, -12, 1 - CASK.length));

/* Left boots, light to dark, with their soles, laces and the dark inside them. */
const TALL_BOOT = rowsOf(`
  .LLLLL....
  LkkkkkL...
  LLLLLLd...
  .Llllkd...
  .Lllldd...
  .Llllld...
  .Lllldd...
  .LlllldLL.
  .LlllllllL
  .Lllllldld
  .dllllllld
  .ssss.ssss`);
const LACED = rowsOf(`
  .LLLkk...
  LlllwLd..
  Llllld...
  LlllwLd..
  LlllldLL.
  LlllllllL
  LllllllLd
  dllllllld
  sssss.sss`);
const ON_ITS_SIDE = rowsOf(`
  .........LLl.
  ........Lllls
  .LLLLLLLlllds
  LkkLlllllllds
  Lkkllllllldds
  Lkklldlllldds
  .ddddddd.sss.`);
const SOLE_UP = rowsOf(`
  ....sss.ssss
  ...sssssssss
  ..Llllllllld
  ..Lllllllld.
  ..Llllddd...
  ..Llldd.....
  .LLlldd.....
  .Llldd......
  LLlldd......
  Lkkdd.......`);

type Boot = readonly [rows: readonly string[], light: string, dark: string, sole: string, x: number, y: number];
/** From the bottom of the pile up. */
const PILE: readonly Boot[] = [
  [TALL_BOOT, '#7a5f86', '#4a3a62', '#cbbcae', -12, -14],
  [TALL_BOOT, '#4a4c5c', '#2c2c3e', '#a09aa4', 6, -15],
  [LACED, '#a8944a', '#6a5a3a', '#3a2c28', -4, -21],
  [SOLE_UP, '#b8553a', '#7c3338', '#d9c49c', -5, -13],
  [ON_ITS_SIDE, '#5a7098', '#35436a', '#d3c8b4', -16, -6],
  [LACED, '#8f5a34', '#5a3428', '#2a1c22', 9, -9],
  [TALL_BOOT, '#4c9a58', '#2c6444', '#e6dcc4', -1, -10]
];
const leather = (light: string, dark: string, sole: string): Paints => {
  const c = ramp(light, dark);
  return { L: c[0], l: c[1], d: c[2], k: towards(c[2], DUSK, 0.6), s: rgb(sole), w: rgb('#f0e2c4') };
};

/** Thirty years of fishing, all of it for the left foot; and without the green one, once that has been swapped. */
export const boots = (all: boolean): Picture => once(`boots${all}`, sheet => (all ? PILE : PILE.slice(0, -1)).forEach(([rows, light, dark, sole, x, y]) => draw(sheet, leather(light, dark, sole), rows, x, y)));

/** For the test. */
export const CREW: readonly Drawing[] = [
  ...drawings(CAPTAIN_PAINT, CAPTAIN, ...CAPTAIN_MOUTH, NECK, PLAIT), ...drawings(FISHER_PAINT, FISHER, ...FISHER_MOUTH, BEARD, COMBED, SHAVEN, ...HALF_MOUTH, HALF_BEARD), ...drawings({ 1: WELLIES[0], 2: WELLIES[1], 3: WELLIES[1], 4: WELLIES[2], S: WELLIES[2] }, WELLY, TIPPED_WELLY),
  ...drawings(DOLORS_PAINT, DOLORS, ...DOLORS_MOUTH, DOLORS_HIT), ...drawings(QUIM_PAINT, QUIM, ...QUIM_MOUTH, QUIM_HIT), ...drawings(CASK_PAINT, CASK, LYING), ...PILE.map(([rows, light, dark, sole]): Drawing => [rows, leather(light, dark, sole)])
];
