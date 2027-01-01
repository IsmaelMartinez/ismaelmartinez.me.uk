/**
 * The four who work the harbour and the bar, or sit there while others do: the
 * captain, Auld Jaume, Dolors and Quim. Made the way Paco is, with a picture for
 * the head and one for the trunk and joints for the rest, along with whatever
 * they sit on, hold or have pulled out of the sea.
 */
import { ramp, rgb, Sheet, towards, DUSK, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { arm as sleeved, crease, facet, farOf, hand as palmed, leg, shoe as clog, tonesOf, type Grip, type Tones } from './limbs';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type Paints = Record<string, Paint>;

/** The colours a face is made of, whoever's it is: S s d skin, D its folds, n a nose in the light, r colour in it, e k an eye, m M T E a mouth. */
const flesh = (light: string, mid: string, dark: string, red: string): Paints => ({
  S: rgb(light), s: rgb(mid), d: rgb(dark), D: towards(rgb(dark), DUSK, 0.3), n: towards(rgb(light), [255, 248, 224], 0.42), r: rgb(red), l: towards(rgb(dark), DUSK, 0.16),
  e: [255, 253, 246], k: [34, 24, 40], m: [112, 48, 50], M: [88, 24, 38], T: [218, 98, 96], E: [250, 244, 232]
});

/** The same drawing with other rows from one of them on, which is how a mouth opens. */
export const over = (rows: string[], from: number, by: string[]): string[] => [...rows.slice(0, from), ...by, ...rows.slice(from + by.length)];

type Spot = readonly [number, number];
/** Where a near and a far elbow and hand go when nothing better has been thought of, from the shoulder. */
const REACH: Record<Moment['arms'], readonly [Spot, Spot, Spot, Spot]> = {
  down: [[-2, 7], [0, 13], [2, 7], [2, 13]],
  fold: [[-1, 7], [9, 6], [2, 6], [-4, 8]],
  hips: [[-7, 6], [-1, 11], [7, 6], [1, 11]],
  up: [[-5, -4], [-3, -13], [6, -4], [4, -13]],
  hold: [[1, 7], [12, 4], [4, 6], [10, 5]],
  wide: [[-6, 4], [-13, 2], [6, 4], [13, 2]]
};

type Reach = readonly [near: Spot, hand: Spot, far: Spot, farHand: Spot];
/** Arms that hang, and go with the other foot when they walk. */
function hangs(m: Moment, ne: Spot, nh: Spot, fe: Spot, fh: Spot): Reach {
  if (m.phase === null) return [ne, nh, fe, fh];
  const s = Math.sin((m.phase / 16) * Math.PI * 2);
  const to = ([x, y]: Spot, k: number): Spot => [x + Math.round(k), y - Math.round(Math.abs(k) / 4)];
  return [to(ne, -s), to(nh, -s * 4), to(fe, s), to(fh, s * 4)];
}

/** Legs that stand, the far one a little before the near, or walk if they have to. `shoe` is told whether that foot is on its toes. */
function legs(sheet: Sheet, m: Moment, { hip, gap, w, hem, cloth, long = 6 }: { hip: number; gap: number; w: number; hem?: number; cloth: Ramp; long?: number }, shoe: (near: boolean, x: number, y: number, tip: boolean) => void): void {
  const turn = m.phase === null ? 0 : (m.phase / 16) * Math.PI * 2;
  for (const near of [false, true]) {
    const [side, on] = near ? [-1, 1] : [1, -1];
    const swing = m.phase === null ? 0 : Math.sin(turn) * on;
    const up = m.phase === null ? 0 : Math.max(0, Math.cos(turn) * on) * 3;
    const [hx, fx] = [side * gap * 0.5, m.phase === null ? side * gap + (near ? 0 : 1) : side * gap * 0.3 + swing * long];
    const half = Math.hypot(fx - hx, hip + 3 + up) / 2 + 0.4;
    leg(sheet, { hip: [hx, hip], knee: joint(hx, hip, fx, -3 - up, half, half, 1), foot: [fx, -3 - up], cloth: near ? cloth : farOf(cloth), w, hem });
    shoe(near, fx, -up, swing < -0.3 && up > 0.6);
  }
}
/** Planes by the row they hang from: what a trunk is cut out of. */
const cutter = (sheet: Sheet, x: number, y: number) => (tone: Paint, ...pts: number[]) => facet(sheet, tone, ...pts.map((v, i) => v + (i % 2 ? y : x)));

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
export const RUBBER: Ramp = [rgb('#6d6884'), rgb('#403c52'), rgb('#26213a')];
export const MUG = ramp('#e9eef0', '#b9c6d0');
export const HARD_SKIN: Ramp = [rgb('#fbd0b2'), rgb('#e6a586'), rgb('#a8624e')];
export const FAR_HARD: Ramp = [rgb('#e6ac8c'), rgb('#c98a70'), rgb('#8c4e48')];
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

/** What she has on, from her shoulders to where it stops: a flap down the front of it, a cape across the back, and a hem that stands out behind. */
export function oilskin(sheet: Sheet, c: Tones, up: number, n: number, swing: number, back = false): void {
  sheet.next();
  const f = cutter(sheet, 0, up);
  // A foot of it at the bottom, as it was cut for a bigger man.
  const hem = (x: number) => x + Math.round((swing * n) / 21);
  f(c[1], -6, 1, 6, 1, 10, 4, 12, 11, hem(12), n - 2, hem(14), n, hem(-14), n, hem(-12), n - 4, -11, 11, -11, 4);
  f(c[0], -6, 1, -2, 1, -6, 9, hem(-9), n, hem(-14), n, hem(-12), n - 4, -11, 11, -11, 4);
  f(c[3], 7, 2, 10, 4, 12, 11, hem(12), n - 2, hem(14), n, hem(8), n, 9, 9);
  if (back) {
    // It hangs over itself once, for the rain, and opens at the bottom, for the legs.
    crease(sheet, c[3], -11, up + 9, 11, up + 9);
    crease(sheet, c[2], -6, up + 10, 11, up + 10);
    facet(sheet, c[3], 0, up + 12, 1, up + 12, 3, up + n, 0, up + n);
    crease(sheet, c[0], -1, up + 13, -1, up + n - 1);
    return;
  }
  // Under her chin, which has a say in this too.
  f(c[2], -4, 1, 7, 1, 8, 3, -2, 3);
  // The flap, one side over the other.
  crease(sheet, c[3], 2, up + 3, hem(2), up + n - 1);
  crease(sheet, c[0], 1, up + 3, hem(1), up + n - 1);
  if (n < 17) return;
  // Pockets for a rope and a sandwich, which have been in them for years.
  for (const [x, w] of [[-7, 5], [5, 5]] as const) crease(sheet, c[3], x, up + 14, x + w - 1, up + 14);
  // Where it stands out from her there is nobody in it.
  f(c[3], hem(-4), n - 4, hem(-3), n - 4, hem(-2), n, hem(-5), n);
}

/** As she is every day, or in the coat she packed in 1974. */
export function captain(m: Moment, coat = false): Picture {
  const sheet = new Sheet(m.face);
  const [paint, near, back] = coat ? [COAT_PAINT, SUEDE, FAR_SUEDE] : [CAPTAIN_PAINT, OIL, FAR_OIL];
  const hem = m.sitting ? 13 : 0;
  if (!m.sitting) legs(sheet, m, { hip: -10, gap: 5, w: 7, hem: 6, cloth: RUBBER }, (n, x, y, tip) => clog(sheet, n ? RUBBER : farOf(RUBBER), rgb('#17131f'), x, y, { shaft: tip ? 0 : 3, tip }));
  const up = -29 + hem - m.breath;
  // The mug stays where it is while she writes somebody down.
  const pencil = m.arms === 'fold';
  const mug = m.arms === 'hold' || pencil;
  const [ne, nh, fe, fh] = m.arms === 'down' ? hangs(m, [-4, 7], [0, 14], [4, 7], [5, 14]) : REACH[m.arms];
  const arm = (side: 1 | -1, elbow: Spot, hand: Spot, grip?: Grip, trim?: Paint) => {
    const [x, y] = [side > 0 ? 7 : -8, up + 5];
    const to: Spot = [x + hand[0], y + hand[1]];
    sleeved(sheet, { from: [x, y], elbow: [x + elbow[0], y + elbow[1]], hand: to, sleeve: side > 0 ? back : near, skin: side > 0 ? FAR_HARD : HARD_SKIN, w: 7, grip, trim });
    return to;
  };
  const held: Grip = m.arms === 'up' ? 'open' : m.arms === 'wide' ? 'palm' : m.arms === 'down' ? 'loose' : 'fist';
  // One hand on her hip, where it has been since the last captain.
  if (pencil) {
    const y = up + 1 - m.lift;
    arm(1, [7, 5], [10, -4 - m.lift]);
    sheet.next();
    sheet.box(16, y - 9, 2, 9, ramp('#e88a3c', '#a84c2e'));
    sheet.box(16, y - 11, 2, 2, rgb('#f0d8b0'));
    sheet.box(17, y - 12, 1, 1, rgb('#33283a'));
    sheet.box(16, y + 1, 2, 2, rgb('#e07a7a'));
    palmed(sheet, FAR_HARD, 17, up + 1 - m.lift, 'fist');
  } else if (mug) arm(1, [8, 6], [2, 12], 'fist');
  else arm(1, fe, fh, held);
  draw(sheet, paint, NECK, -5, up - 1);
  const stride = m.phase === null ? 0 : Math.sin((m.phase / 16) * Math.PI * 2);
  oilskin(sheet, tonesOf(near), up, m.sitting ? 16 : 21, Math.round(stride));
  // A clasp is one that shuts with gloves on.
  for (const y of m.sitting ? [6, 11] : [6, 11, 16]) {
    sheet.box(0, up + y, 4, 1, paint.K);
    sheet.box(2, up + y, 1, 1, paint.G);
  }
  if (coat) draw(sheet, paint, COLLAR, -10, up);
  let rows = m.mouth ? over(CAPTAIN, 12, CAPTAIN_MOUTH[m.mouth]) : CAPTAIN;
  if (m.blink) rows = over(rows, 8, [rows[8].replace(/l/g, 'S'), rows[9].replace(/[ek]/g, 'l')]);
  draw(sheet, CAPTAIN_PAINT, rows, -9, up - 13);
  const plait = () => draw(sheet, CAPTAIN_PAINT, PLAIT, -10, up + 1);
  if (!mug) {
    arm(-1, ne, nh, held);
    plait();
    return sheet.finish();
  }
  const [hx, hy] = [10, up + 8 - m.lift];
  // Her other hand has gone in under that elbow, where it is warm.
  if (!pencil) {
    sheet.next();
    facet(sheet, tonesOf(back)[1], 6, up + 12, 11, up + 11, 12, up + 17, 6, up + 19);
    facet(sheet, tonesOf(back)[3], 6, up + 17, 12, up + 15, 12, up + 17, 6, up + 19);
    palmed(sheet, HARD_SKIN, 4, up + 16, 'fist');
  }
  arm(-1, [1, 10], [hx + 7, hy - up - 5], undefined, paint.K);
  plait();
  sheet.next();
  sheet.box(hx + 2, hy - 3, 6, 7, MUG);
  sheet.box(hx + 3, hy - 3, 4, 1, rgb('#7a4a30'));
  palmed(sheet, HARD_SKIN, hx, hy + 1, 'fist');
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
/* A wellington, 1 to 4 from the light to the dark, wider at the top than whatever goes into it, and its sole. */
const WELLY = rowsOf(`
  .1112224.
  .1122334.
  .1122334.
  .1222334.
  .1222334.
  .11222234
  .11222233
  .12222334
  .SSS.SSSS`);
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
/* His jersey three times over, since the hoops go round the sleeves one way and round him another. */
const WOOL: Ramp = [rgb('#6aa8bc'), rgb('#3f7a94'), rgb('#2a4a6a')];
const SLEEVE: Ramp = [rgb('#6ba9bd'), rgb('#407b95'), rgb('#2b4b6b')];
const FAR_WOOL: Ramp = [rgb('#3c7490'), rgb('#305c78'), rgb('#233a58')];
const HOOP: Ramp = [rgb('#fbf8ec'), rgb('#e2e4e2'), rgb('#b2bacc')];
const FAR_HOOP: Ramp = [rgb('#c0c8d0'), rgb('#a4aec0'), rgb('#8088a4')];
const OLD_SKIN: Ramp = [rgb('#efbd98'), rgb('#d2946f'), rgb('#94593f')];
const FAR_OLD: Ramp = [rgb('#d49a76'), rgb('#b57a58'), rgb('#7c4a3c')];
const SEA_TROUSERS: Ramp = [rgb('#748088'), rgb('#4a565e'), rgb('#2c323e')];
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
  const c = tonesOf(near ? WELLIES : FAR_WELLIES);
  const rows = tip ? TIPPED_WELLY : WELLY;
  draw(sheet, { 1: c[0], 2: c[1], 3: c[2], 4: c[3], S: rgb('#1b2f2c') }, rows, Math.round(x) - 4, Math.round(y) + 1 - rows.length);
}

/** A leg sat down: a thigh flat enough to put a cup on, a corner at the knee with the light on it, and a shin straight down out of that into the boot. */
function lap(sheet: Sheet, cloth: Ramp, x: number, y: number, knee: number): void {
  const c = tonesOf(cloth);
  sheet.next();
  facet(sheet, c[1], x, y, knee, y, knee, y + 5, knee - 1, y + 9, knee - 6, y + 9, knee - 7, y + 5, x, y + 5);
  facet(sheet, c[0], x + 2, y - 1, knee - 1, y - 1, knee, y, knee, y + 1, x, y + 1);
  facet(sheet, c[3], x, y + 4, knee - 7, y + 4, knee - 7, y + 6, x, y + 6);
  facet(sheet, c[3], knee - 7, y + 4, knee - 6, y + 4, knee - 5, y + 9, knee - 7, y + 9);
  sheet.box(knee - 2, y - 1, 2, 1, towards(c[0], [255, 250, 232], 0.45));
  crease(sheet, c[2], knee - 5, y + 3, knee - 3, y + 2);
}

/** The hoops go round whatever is in it: `where` says how far along that is, and whether there is one there. */
function hooped(sheet: Sheet, face: 1 | -1, wool: Ramp, hoop: Ramp, where: (x: number, y: number) => number): void {
  const [from, to] = [tonesOf(wool), tonesOf(hoop)];
  sheet.color.forEach((c, i) => {
    const tone = c ? from.indexOf(c as Paint) : -1;
    if (tone < 0) return;
    const [x, y] = [(i % WIDE) - (WIDE >> 1), Math.floor(i / WIDE) - (sheet.color.length / WIDE - 7)];
    const at = where(face > 0 ? x : -1 - x, y);
    if (((Math.round(at) % 4) + 4) % 4 === 1) sheet.color[i] = to[tone];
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
  const hip = m.sitting ? -BARREL : -15;
  // On its side, held on by thirty years.
  if (stuck) draw(sheet, CASK_PAINT, LYING, -21, hip - 10);
  if (m.sitting) {
    lap(sheet, farOf(SEA_TROUSERS), 2, hip - 2, 18);
    welly(sheet, false, 17, 0);
    lap(sheet, SEA_TROUSERS, -5, hip - 1, 13);
    welly(sheet, true, 11, 0);
  }
  const walks = () => legs(sheet, m, { hip, gap: 3.4, w: 6, hem: 5, cloth: SEA_TROUSERS }, (near, x, y, tip) => welly(sheet, near, x, y, tip));
  if (!m.sitting) walks();
  const up = hip - 13 - m.breath;
  const hush = m.sitting && m.arms === 'hips';
  const rod = m.arms === 'hold' || hush || (m.sitting && m.arms === 'fold');
  const shows = m.talking && m.arms === 'hold';
  const [ne, nh, fe, fh] = m.arms === 'down' ? hangs(m, [-3, 7], [0, 14], [4, 6], [3, 13]) : REACH[m.arms];
  const held: Grip = m.arms === 'up' ? 'open' : m.arms === 'wide' ? 'palm' : m.arms === 'down' ? 'loose' : 'fist';
  const along: Partial<Record<'near' | 'far', (x: number, y: number) => number>> = {};
  const arm = (near: boolean, elbow: Spot, hand: Spot, grip?: Grip) => {
    const from: Spot = [near ? -5 : 4, up + 4];
    const [e, to]: [Spot, Spot] = [[from[0] + elbow[0], from[1] + elbow[1]], [from[0] + hand[0], from[1] + hand[1]]];
    sleeved(sheet, { from, elbow: e, hand: to, sleeve: near ? SLEEVE : FAR_WOOL, skin: near ? OLD_SKIN : FAR_OLD, w: 6, trim: near ? rgb('#5c98ae') : rgb('#346a86'), grip });
    along[near ? 'near' : 'far'] = downArm(from, e, to);
  };
  // The far one comes out from behind him either way, and with a rod in it goes on up to that.
  if (rod) arm(false, [8, 6], [7, 6]);
  else arm(false, fe, fh, held);
  // On its way back that hand goes by behind his legs, and does not meet the other in front of them.
  if (m.phase !== null && !m.sitting && !rod) walks();
  // A back that has been bent over a hole in the ice, or would have been if there were any.
  const c = tonesOf(WOOL);
  const f = cutter(sheet, 0, up);
  sheet.next();
  f(tonesOf(SEA_TROUSERS)[3], -6, 11, 6, 11, 6, 14, -6, 14);
  sheet.next();
  f(c[1], -5, 0, 4, 0, 7, 3, 8, 11, 6, 13, -6, 13, -9, 10, -9, 3);
  f(c[0], -5, 0, -2, 0, -5, 6, -6, 13, -9, 10, -9, 3);
  f(c[3], 5, 1, 7, 3, 8, 11, 6, 13, 3, 13, 5, 7);
  crease(sheet, c[4], -5, up + 11, -2, up + 10);
  crease(sheet, c[3], 1, up + 11, 4, up + 9);
  // His head sinks into his shoulders until there is something to hold it up for.
  const chin = up + (straight || combed || hurrah || stuck ? 0 : 2);
  // His arm goes in under the beard, as everything does.
  const beard = () => {
    draw(sheet, FISHER_PAINT, face, -8, chin - 15);
    draw(sheet, FISHER_PAINT, [...mouth, ...(combed ? HALF_BEARD : BEARD).slice(mouth.length - 1)], -7, chin + 2);
  };
  const mouth = (combed ? HALF_MOUTH : FISHER_MOUTH)[hurrah ? 2 : m.mouth];
  const bald = combed ? [...(capped ? FISHER.slice(0, 9) : COMBED), ...FISHER.slice(9, 14), ...SHAVEN] : FISHER;
  const bare = glances ? over(bald, 12, [bald[12].replace(/Sek/g, 'ekS')]) : bald;
  const face = m.blink && !hurrah ? over(bare, 12, [bare[12].replace(/[ek]/g, 'D')]) : bare;
  if (rod && !shows && !hush && !hurrah) arm(true, [-2, 7], [8, 8]);
  beard();
  if (rod) {
    // The butt of it, tucked under his arm; the rest is drawn in the harbour, where it moves.
    sheet.limb(2, ramp('#a87c48', '#7a5a34'), 4, hip + 2, 10, hip - 8);
    palmed(sheet, FAR_OLD, 10, up + 9, 'fist');
  }
  if (hurrah) arm(true, [-7, -4], [-8, -16 - m.lift], 'open');
  // A finger up to where his mouth must be.
  else if (hush) arm(true, [-2, 7], [10, 2], 'finger');
  else if (rod && !shows) palmed(sheet, OLD_SKIN, 4, hip - 2, 'fist');
  // It was this big.
  else if (rod) arm(true, [-6, 5], [-10, -3 - m.lift], 'open');
  else arm(true, ne, nh, held);
  hooped(sheet, m.face, WOOL, HOOP, (x, y) => y - up + (x > 4 ? 1 : x < -6 ? 1 : 0));
  if (along.near) hooped(sheet, m.face, SLEEVE, HOOP, along.near);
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
/* Q q u her blouse; A a c her apron. */
export const BLOUSE = rowsOf(`
  .......DddSSs...........
  ....QQQQDdsSSQQqu.......
  ..QQQqqqQDdsSQqqqquu....
  .QQqqqqqqQDdQqqqqqquu...
  .QqqqqqAAAAAAAAaqqqqu...
  QQqqqAAAAAAAAAAAaaqquu..
  QqqqAAAAAAAAAAAAAaaqquu.
  QqqAAAAAAAAAAAAAAaaaquu.
  QqqAAAAAAAAAAAAAAAaacuu.
  uqqAAAAAAAAAAAAAAAaaccu.
  .uqaAAAAAAAaAAAAAaaacu..
  .uuqaaAAAaaaaaAAaaaccu..
  ..uuccccccccccccccccu...
  ..uQCCCCCCCCCCCCCCaau...
  ..qccccccccccccccccccu..
  .qAAAAAacAAAAAacAAaacu..
  .qAAAAAacAAAAAacAAaacu..
  .AAAAAaacAAAAaacAaaccc..`);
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
export const BLOUSE_SLEEVE = ramp('#b8455a', '#8a2f42');
export const FAR_BLOUSE: Ramp = [rgb('#a03c54'), rgb('#842c44'), rgb('#5c1f3a')];
export const HAM: Ramp = [rgb('#fbd3b8'), rgb('#eab094'), rgb('#b06a5c')];
export const FAR_HAM: Ramp = [rgb('#ecb89c'), rgb('#d29680'), rgb('#96584e')];
const CLOTH = ramp('#e4ecee', '#a4b4c8');
const APRON = ramp('#fbf8ee', '#c9c0c8');
const DOLORS_SHOE = ramp('#5a4038');
const UNDER_APRON: Ramp = [rgb('#f7c2b4'), rgb('#e0857c'), rgb('#a84c58')];
const GLASS = ramp('#d5e6e4', '#9dbcc4');

/** What a bout does to them: `strikes` with a finger out for whoever they are against, or `reels` from what came back. */
export type Bout = 'strikes' | 'reels';

/** What is under the bar when there is one: her apron with its frill, and the skirt with its own. */
function skirts(sheet: Sheet, hip: number): void {
  const [r, a] = [tonesOf(UNDER_APRON), tonesOf(APRON)];
  sheet.next();
  facet(sheet, r[1], -11, hip + 5, 9, hip + 5, 11, hip + 12, -12, hip + 12);
  facet(sheet, r[0], -11, hip + 5, -7, hip + 5, -8, hip + 12, -12, hip + 12);
  facet(sheet, r[3], 5, hip + 5, 9, hip + 5, 11, hip + 12, 6, hip + 12);
  for (const x of [-7, -2, 3]) facet(sheet, r[3], x, hip + 7, x + 1, hip + 7, x + 2, hip + 12, x, hip + 12);
  sheet.box(-12, hip + 11, 23, 1, r[2]);
  sheet.next();
  facet(sheet, a[0], -10, hip - 1, 8, hip - 1, 11, hip + 7, -12, hip + 7);
  facet(sheet, a[2], 5, hip - 1, 8, hip - 1, 11, hip + 7, 6, hip + 7);
  // Gathered at the waist, so its folds open on the way down.
  for (const x of [-5, 1]) {
    facet(sheet, a[2], x - 1, hip, x + 1, hip, x + 2, hip + 7, x - 1, hip + 7);
    crease(sheet, a[3], x + 1, hip, x + 1, hip + 6);
  }
  // The frill: one tuck after another, each lit on its near side.
  for (let i = 0; i < 6; i++) {
    const x = -12 + i * 4;
    sheet.box(x, hip + 7, 3, 1, i > 4 ? a[2] : a[0]);
    sheet.box(x, hip + 8, 3, 1, i > 4 ? a[3] : a[2]);
    if (i < 5) sheet.box(x + 3, hip + 7, 1, 1, a[3]);
  }
}

export function dolors(m: Moment, bout?: Bout): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? 0 : -15;
  sheet.modelled = true;
  if (!m.sitting) {
    legs(sheet, m, { hip: -12, gap: 4, w: 6, cloth: ramp('#4a3a4a', '#33283a') }, (near, x, y, tip) => clog(sheet, near ? DOLORS_SHOE : farOf(DOLORS_SHOE), rgb('#1d1722'), x - 1, y, { tip }));
    skirts(sheet, hip);
  }
  const up = hip - 18 - m.breath;
  const arm = (near: boolean, elbow: Spot, hand: Spot, grip?: Grip) => {
    const [x, y] = [near ? -9 : 9, up + 5];
    const to: Spot = [x + hand[0], y + hand[1]];
    sleeved(sheet, { from: [x, y], elbow: [x + elbow[0], y + elbow[1]], hand: to, sleeve: near ? BLOUSE_SLEEVE : FAR_BLOUSE, skin: near ? HAM : FAR_HAM, w: 8, bare: 6, ends: 'rolled', size: 2, grip });
    return to;
  };
  if (bout) {
    const hit = bout === 'reels';
    const by = hit ? -3 : 3;
    // The whole of her goes with it, one way or the other.
    if (hit) arm(false, [6, -1], [9, -10 - m.lift], 'open');
    draw(sheet, DOLORS_PAINT, BLOUSE, by - 12, up);
    let rows = hit ? over(DOLORS, 7, DOLORS_HIT) : DOLORS;
    if (m.mouth) rows = over(rows, 14, DOLORS_MOUTH[m.mouth]);
    draw(sheet, DOLORS_PAINT, rows, by * 2 - 9, up - (hit ? 14 : 12));
    if (!hit) arm(false, [6, 3], [15, 3 - m.lift], 'point');
    arm(true, hit ? [0, 7] : [-6, 5], hit ? [10, 4] : [1, 11], hit ? 'flat' : 'fist');
    return sheet.finish();
  }
  const polishing = m.arms === 'hold';
  // Both hands on the bar, and leaning over it when it is between the two of them.
  const leaning = m.sitting && m.arms === 'fold';
  const planted = leaning || (m.sitting && m.arms === 'down');
  const scolding = m.talking && !planted && m.arms !== 'up' && m.arms !== 'fold';
  const [ne, nh, fe, fh] = leaning ? ([[-1, 7], [6, 12], [4, 6], [7, 11]] as const) : planted ? ([[-4, 5], [-1, 11], [4, 5], [2, 11]] as const) : REACH[m.arms];
  const held: Grip = planted ? 'flat' : m.arms === 'up' ? 'open' : m.arms === 'wide' ? 'palm' : m.arms === 'down' ? 'loose' : 'fist';
  if (!polishing && !scolding) arm(false, fe, fh, held);
  draw(sheet, DOLORS_PAINT, BLOUSE, leaning ? -11 : -12, up);
  let rows = m.mouth ? over(DOLORS, 14, DOLORS_MOUTH[m.mouth]) : DOLORS;
  if (m.blink) rows = over(rows, 10, [rows[10].replace(/[lk]/g, 'S'), rows[11].replace(/[ek]/g, 'l')]);
  draw(sheet, DOLORS_PAINT, rows, leaning ? -3 : -9, up - (leaning ? 11 : 15));
  if (scolding) {
    // One finger, which has emptied this room before.
    arm(false, [5, 5], [11, -4 - m.lift], 'finger');
    arm(true, [-7, 6], [-1, 11], 'fist');
  } else if (polishing) {
    const [x, y] = arm(false, [3, 6], [2, 4]);
    sheet.next();
    sheet.box(x - 1, y - 7, 6, 8, GLASS);
    sheet.box(x, y - 6, 1, 5, [255, 255, 255]);
    palmed(sheet, HAM, x, y, 'fist', 2);
    const [hx, hy] = arm(true, [0, 8], [12, 5 - m.breath * 2]);
    sheet.next();
    sheet.box(hx - 1, hy - 3, 6, 5, CLOTH);
    sheet.box(hx + 1, hy + 2, 4, 4, CLOTH);
    sheet.box(hx + 1, hy + 4, 4, 1, rgb('#c9524a'));
    palmed(sheet, HAM, hx - 2, hy, 'fist', 2);
  } else arm(true, ne, nh, held);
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
const TWEED: Ramp = [rgb('#a9b87c'), rgb('#76875a'), rgb('#445046')];
const FAR_TWEED: Ramp = [rgb('#74835a'), rgb('#5c6a48'), rgb('#3e4a42')];
const CORDS: Ramp = [rgb('#9c8260'), rgb('#705a48'), rgb('#46343a')];
const PINK: Ramp = [rgb('#fbcaa8'), rgb('#e8a180'), rgb('#a85c4c')];
const FAR_PINK: Ramp = [rgb('#e2a484'), rgb('#c98568'), rgb('#8c4c44')];
const BROGUES: Ramp = [rgb('#a8643c'), rgb('#74402a'), rgb('#422428')];

/** A jacket that has not met in the middle since 1988, and what has come between the two halves of it. */
function belly(sheet: Sheet, x: number, up: number): void {
  const [j, w] = [tonesOf(TWEED), [QUIM_PAINT.W, QUIM_PAINT.w, QUIM_PAINT.u]];
  const f = cutter(sheet, x, up);
  sheet.next();
  // The far half, which is mostly behind him.
  f(tonesOf(FAR_TWEED)[1], 4, 0, 7, 0, 11, 4, 10, 15, 5, 15);
  sheet.next();
  f(w[0], -2, 1, 5, 1, 8, 3, 11, 8, 11, 11, 8, 13, -2, 13);
  f(w[1], 11, 8, 11, 11, 8, 13, -2, 13, -2, 12, 6, 11, 9, 8);
  // It pulls at the buttons that are left.
  crease(sheet, w[1], x + 3, up + 5, x + 4, up + 5);
  crease(sheet, w[2], x + 3, up + 9, x + 5, up + 8);
  sheet.box(x + 6, up + 5, 1, 1, QUIM_PAINT.B);
  sheet.box(x + 7, up + 9, 1, 1, QUIM_PAINT.B);
  sheet.next();
  f(QUIM_PAINT.K, -3, 13, 9, 13, 8, 15, -3, 15);
  f(QUIM_PAINT.G, 4, 13, 6, 13, 6, 15, 4, 15);
  sheet.next();
  f(j[1], -6, 1, -1, 0, 2, 3, 0, 8, 1, 14, -1, 15, -10, 15, -9, 9, -9, 4);
  f(j[0], -6, 1, -4, 1, -5, 8, -7, 15, -10, 15, -9, 9, -9, 4);
  f(j[3], 0, 5, 1, 5, 0, 8, 1, 14, -1, 15, -3, 15, -2, 9);
  // A lapel with a corner to it.
  f(j[0], -2, 1, 0, 1, 2, 4, 0, 6, -1, 5, -2, 6);
  crease(sheet, j[3], x - 2, up + 6, x, up + 7);
  // A pocket, with the flap out.
  f(j[0], -8, 10, -4, 10, -4, 12, -8, 12);
  crease(sheet, j[3], x - 8, up + 12, x - 4, up + 12);
  sheet.next();
  f(QUIM_PAINT.C, -2, -1, 5, -1, 5, 1, 3, 2, 2, 5, 0, 2);
  f(QUIM_PAINT.c, 2, 1, 5, 0, 5, 1, 3, 2, 2, 5, 1, 3);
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
  const hip = m.sitting ? -STOOL : -14;
  if (m.sitting) {
    leg(sheet, { hip: [1, hip - 3], knee: [12, hip - 3], foot: [14, hip + 8], cloth: farOf(CORDS), w: 6 });
    clog(sheet, farOf(BROGUES), rgb('#241d28'), 15, hip + 11);
    leg(sheet, { hip: [-4, hip - 2], knee: [8, hip - 2], foot: [5, hip + 10], cloth: CORDS, w: 7, hem: 6 });
    clog(sheet, BROGUES, rgb('#241d28'), 6, hip + 13);
  }
  const walks = () => legs(sheet, m, { hip, gap: 3.6, w: 7, hem: 6, cloth: CORDS }, (near, x, y, tip) => clog(sheet, near ? BROGUES : farOf(BROGUES), rgb('#241d28'), x, y, { tip }));
  if (!m.sitting) walks();
  const up = hip - 13 - m.breath;
  const [ne, nh, fe, fh] = m.arms === 'down' ? hangs(m, [-3, 7], [0, 14], [4, 6], [4, 13]) : REACH[m.arms];
  const held: Grip = m.arms === 'up' ? 'open' : m.arms === 'wide' ? 'palm' : m.arms === 'down' ? 'loose' : 'fist';
  const arm = (near: boolean, elbow: Spot, hand: Spot, grip?: Grip) => {
    const [x, y] = [near ? -6 : 5, up + 4];
    const to: Spot = [x + hand[0], y + hand[1]];
    sleeved(sheet, { from: [x, y], elbow: [x + elbow[0], y + elbow[1]], hand: to, sleeve: near ? TWEED : FAR_TWEED, skin: near ? PINK : FAR_PINK, w: 6, grip });
    return to;
  };
  const pint = (x: number, y: number) => {
    sheet.next();
    sheet.box(x, y - 6, 6, 9, ramp('#eda63c', '#c06f2a'));
    sheet.box(x, y - 8, 6, 2, ramp('#fff8e4', '#e2d2ba'));
    sheet.box(x + 1, y - 5, 1, 6, rgb('#ffe08a'));
  };
  if (bout) {
    const hit = bout === 'reels';
    const by = hit ? -2 : 2;
    arm(false, hit ? [6, -3] : [7, 2], hit ? [10, -12 - m.lift] : [15, 0 - m.lift], hit ? 'open' : 'point');
    belly(sheet, by, up);
    const mouth = m.mouth || hit ? QUIM_MOUTH[m.mouth || 1] : QUIM.slice(14, 16);
    draw(sheet, QUIM_PAINT, hit ? [...QUIM_HIT, ...QUIM.slice(10, 14), ...mouth] : over(QUIM, 14, mouth), by * 2 - 9, up - (hit ? 11 : 12));
    if (hit) draw(sheet, QUIM_PAINT, QUIM.slice(0, 5), -17, up - 22);
    const [hx, hy] = arm(true, hit ? [0, 8] : [-1, 8], hit ? [12, 6] : [11, 8]);
    pint(hx + 1, hy);
    // Some of it has not stopped yet.
    if (hit) for (const [dx, dy] of [[8, -10], [10, -7], [5, -12]]) sheet.box(hx + dx, hy + dy, 1, 2, rgb('#eda63c'));
    palmed(sheet, PINK, hx, hy + 1, 'fist');
    const made = sheet.finish();
    return m.sitting ? { ...made, oy: made.oy - STOOL } : made;
  }
  // On its way up, his beer stops for anything worth hearing.
  const stopped = m.sitting && m.arms === 'up';
  const drinking = m.arms === 'hold' || stopped;
  if (!drinking) {
    arm(false, fe, fh, held);
    if (m.phase !== null && !m.sitting) walks();
  }
  else if (m.talking) arm(false, [7, 4], [12, -3 + m.lift], 'open');
  belly(sheet, 0, up);
  let rows = m.mouth ? over(QUIM, 14, QUIM_MOUTH[m.mouth]) : QUIM;
  if (m.blink) rows = over(rows, 8, [rows[8].replace(/l/g, 'S'), rows[9].replace(/[ek]/g, 'l')]);
  draw(sheet, QUIM_PAINT, rows, -9, up - 14);
  if (drinking && dry) arm(true, [-1, 8], [14, 3], 'palm');
  else if (drinking) {
    const [x, y] = arm(true, stopped ? [4, 8] : [-1, 8], stopped ? [13, -4] : [14, 5 - m.lift]);
    pint(x + 1, y);
    palmed(sheet, PINK, x, y + 1, 'fist');
  } else arm(true, ne, nh, held);
  const made = sheet.finish();
  return m.sitting ? { ...made, oy: made.oy - STOOL } : made;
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
  ...drawings(DOLORS_PAINT, DOLORS, ...DOLORS_MOUTH, DOLORS_HIT, BLOUSE), ...drawings(QUIM_PAINT, QUIM, ...QUIM_MOUTH, QUIM_HIT), ...drawings(CASK_PAINT, CASK, LYING), ...PILE.map(([rows, light, dark, sole]): Drawing => [rows, leather(light, dark, sole)])
];
