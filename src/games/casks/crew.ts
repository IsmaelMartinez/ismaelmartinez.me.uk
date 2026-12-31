/**
 * The four who work the harbour and the bar, or sit there while others do: the
 * captain, Auld Jaume, Dolors and Quim. Made the way Paco is, with a picture for
 * the head and one for the trunk and joints for the rest, along with whatever
 * they sit on, hold or have pulled out of the sea.
 */
import { ramp, rgb, Sheet, towards, DUSK, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type Paints = Record<string, Paint>;

/** The colours a face is made of, whoever's it is: S s d skin, D its folds, n a nose in the light, r colour in it, e k an eye, m M T E a mouth. */
const flesh = (light: string, mid: string, dark: string, red: string): Paints => ({
  S: rgb(light), s: rgb(mid), d: rgb(dark), D: towards(rgb(dark), DUSK, 0.3), n: towards(rgb(light), [255, 248, 224], 0.42), r: rgb(red), l: towards(rgb(dark), DUSK, 0.16),
  e: [255, 253, 246], k: [34, 24, 40], m: [112, 48, 50], M: [88, 24, 38], T: [218, 98, 96], E: [250, 244, 232]
});

/** The same drawing with other rows from one of them on, which is how a mouth opens. */
export const over = (rows: string[], from: number, by: string[]): string[] => [...rows.slice(0, from), ...by, ...rows.slice(from + by.length)];

/** A closed hand, its fingers round something. */
function fist(sheet: Sheet, skin: Ramp, x: number, y: number, size = 4): void {
  const [hx, hy] = [Math.round(x), Math.round(y)];
  sheet.next();
  sheet.box(hx - 1, hy - 1, size, size, skin);
  for (let i = 1; i < size - 1; i += 2) sheet.box(hx, hy - 1 + i, size - 2, 1, towards(skin[1], skin[2], 0.55));
}

/** An open one, fingers up. */
function palm(sheet: Sheet, skin: Ramp, x: number, y: number): void {
  const [hx, hy] = [Math.round(x), Math.round(y)];
  sheet.next();
  sheet.box(hx - 1, hy - 1, 4, 3, skin);
  sheet.box(hx - 1, hy - 4, 1, 3, skin[0]);
  sheet.box(hx + 1, hy - 5, 1, 4, skin[1]);
  sheet.box(hx + 3, hy - 3, 1, 3, skin[2]);
}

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

/** Legs that stand, or walk if they have to. */
function legs(sheet: Sheet, m: Moment, hip: number, w: number, gap: number, c: Ramp, shoe: (near: boolean, x: number, y: number) => void): void {
  const turn = m.phase === null ? 0 : (m.phase / 16) * Math.PI * 2;
  const back: Ramp = [c[1], towards(c[1], c[2], 0.6), c[2]];
  for (const side of [-1, 1] as const) {
    const swing = m.phase === null ? 0 : Math.sin(turn) * side;
    const up = m.phase === null ? 0 : Math.max(0, Math.cos(turn) * side) * 3;
    const [hx, fx] = [side * gap * 0.6, side * gap * (m.phase === null ? 1 : 0.4) + swing * 6];
    const half = Math.hypot(fx - hx, hip + 3 + up) / 2 + 0.4;
    const [kx, ky] = joint(hx, hip, fx, -3 - up, half, half, 1);
    sheet.limb(w, side > 0 ? c : back, hx, hip, kx, ky, fx, -3 - up);
    shoe(side > 0, fx, -up);
  }
}

/** A boot or a shoe with its heel under the leg. */
function shoe(sheet: Sheet, c: Ramp, sole: Paint, x: number, y: number, shaft: number, w = 5): void {
  const [fx, fy] = [Math.round(x) - (w >> 1), Math.round(y)];
  sheet.next();
  if (shaft) sheet.box(fx, fy - 2 - shaft, w, shaft, c);
  sheet.box(fx, fy - 2, w + 2, 1, c);
  sheet.box(fx, fy - 1, w + 3, 1, c);
  sheet.box(fx, fy, w + 3, 1, sole);
  if (shaft > 2) sheet.box(fx, fy - 2 - shaft, w, 1, c[0]);
}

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
/* Y y o O an oilskin, light to dark; V v a jersey; K G a clasp. */
const OILSKIN = rowsOf(`
  .......VVvvvv...........
  ....YYYyVvvvvoYyo.......
  ..YYYyyyoovvvoyyyyo.....
  .YYyyyyyyyoooYyyyyyoo...
  .YyyyyyyyyyyoYyyyyyyyo..
  YYyyyyyyyyyyoYyyyyyyyyo.
  YyyyyyyyyyyKKGyyyyyyyyo.
  YyyyyyyyyyyyoYyyyyyyyyyo
  YyyyyyyyyyyyoYyyyyyyyyyo
  YYyyyyyyyyyyoYyyyyyyyyoo
  .YyyyyyyyyyyoYyyyyyyyoo.
  .YoyyyyyyyyKKGyyyyyyooo.
  .YyooyyyyyyyoYyyyyyooyo.
  .YyyyyyyyyyyoYyyyyyyyyo.
  YYyoooooooyyoYyyoooooyo.
  YyyoYYYYYoyyoYyyoYYYYyo.
  YyyyyyyyyyyKKGyyyyyyyyoo
  YyyyoyyyyyyyoYyyyyyoyyyo
  YyyyoyyyyyyyoYyyyyyoyyyo
  YyyyoyyyyyyyoYyyyyyoyyoo
  OoooooooooooOooooooooooo`);
export const CAPTAIN_PAINT: Paints = {
  ...flesh('#f4bfa0', '#e0a184', '#bd7a62', '#e08470'),
  m: rgb('#a8404a'), 1: rgb('#4d74a4'), 2: rgb('#2f4c74'), 3: rgb('#20314f'), G: rgb('#f6cd5c'), g: rgb('#c08a2c'), P: rgb('#1d1a2c'), p: rgb('#5d6684'),
  W: rgb('#f8f4ea'), w: rgb('#d9d3cb'), x: rgb('#a59cab'), b: rgb('#c9c0c0'),
  Y: rgb('#ffde72'), y: rgb('#f2c23c'), o: rgb('#cc8f22'), O: rgb('#a5661f'), V: rgb('#48618c'), v: rgb('#2f4c74'), K: rgb('#7c5a10')
};
export const OIL = ramp('#f2c23c', '#d09a1e');
export const FAR_OIL = ramp('#d09a1e');
export const RUBBER = ramp('#3f3b4e', '#2a2636');
export const MUG = ramp('#e9eef0', '#b9c6d0');
export const HARD_SKIN = ramp('#eeb697', '#c98a70');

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
export const [SUEDE, FAR_SUEDE] = [ramp('#d9703a', '#b04c30'), ramp('#a8472e')];

/** As she is every day, or in the coat she packed in 1974. */
export function captain(m: Moment, coat = false): Picture {
  const sheet = new Sheet(m.face);
  const [paint, OIL_NEAR, OIL_FAR] = coat ? [COAT_PAINT, SUEDE, FAR_SUEDE] : [CAPTAIN_PAINT, OIL, FAR_OIL];
  const hem = m.sitting ? 13 : 0;
  if (!m.sitting) legs(sheet, m, -10, 7, 5, RUBBER, (_, x, y) => shoe(sheet, RUBBER, rgb('#17131f'), x, y, 0, 6));
  const up = -29 + hem - m.breath;
  // The mug stays where it is while she writes somebody down.
  const pencil = m.arms === 'fold';
  const mug = m.arms === 'hold' || pencil;
  const [ne, nh, fe, fh] = REACH[m.arms];
  const far = (elbow: Spot, hand: Spot) => {
    sheet.limb(6, OIL_FAR, 7, up + 5, 7 + elbow[0], up + 5 + elbow[1], 7 + hand[0], up + 5 + hand[1]);
    fist(sheet, HARD_SKIN, 7 + hand[0], up + 6 + hand[1]);
  };
  // One hand on her hip, where it has been since the last captain.
  if (pencil) {
    const y = up + 1 - m.lift;
    far([7, 4], [10, -5 - m.lift]);
    sheet.next();
    sheet.box(16, y - 8, 2, 9, ramp('#f2c23c', '#c98a2a'));
    sheet.box(16, y - 10, 2, 2, rgb('#f0d8b0'));
    sheet.box(16, y + 1, 2, 2, rgb('#e07a7a'));
  } else if (mug) far([6, 6], [2, 11]);
  else far(fe, fh);
  draw(sheet, paint, OILSKIN.slice(0, m.sitting ? 16 : undefined), -13, up);
  if (coat) draw(sheet, paint, COLLAR, -10, up);
  let rows = m.mouth ? over(CAPTAIN, 12, CAPTAIN_MOUTH[m.mouth]) : CAPTAIN;
  if (m.blink) rows = over(rows, 8, [rows[8].replace(/l/g, 'S'), rows[9].replace(/[ek]/g, 'l')]);
  draw(sheet, CAPTAIN_PAINT, rows, -9, up - 13);
  const [x, y] = [-9, up + 6];
  const plait = () => draw(sheet, CAPTAIN_PAINT, PLAIT, -10, up + 1);
  if (!mug) {
    sheet.limb(6, OIL_NEAR, x, y, x + ne[0], y + ne[1], x + nh[0], y + nh[1]);
    plait();
    fist(sheet, HARD_SKIN, x + nh[0], y + nh[1] + 1);
    return sheet.finish();
  }
  const [hx, hy] = [10, up + 8 - m.lift];
  sheet.limb(6, OIL_NEAR, x, y, x + 1, up + 13, hx - 3, hy + 2);
  plait();
  sheet.next();
  sheet.box(hx - 2, hy - 1, 2, 6, OIL_NEAR[0]);
  sheet.next();
  sheet.box(hx + 2, hy - 3, 6, 7, MUG);
  sheet.box(hx + 3, hy - 3, 4, 1, rgb('#7a4a30'));
  fist(sheet, HARD_SKIN, hx + 1, hy);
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
/* A a z a blue jersey; h H its hoops in the light and the shade. */
const JERSEY = rowsOf(`
  ....AAaaaaa.....
  ..AAaaaaaaaaz...
  .AAaaaaaaaaaaz..
  .HHHHHHHHHHHhh..
  AAaaaaaaaaaaazz.
  Aaaaaaaaaaaaazz.
  HHHHHHHHHHHHhhh.
  Aaaaaaaaaaaaazz.
  Aaaaaaaaaaaaazz.
  HHHHHHHHHHHHhhh.
  Aaaaaaaaaaaaazz.
  .aaaaaaaaaaaaz..
  .KKKKKKKKKKKKK..`);
const FISHER_PAINT: Paints = {
  ...flesh('#e2ab88', '#cb8c68', '#a56a4c', '#d9775c'),
  O: rgb('#fbf0d8'), o: rgb('#d3bfa6'), R: rgb('#e8705c'), r: rgb('#c9483f'), q: rgb('#8f2d3b'), C: rgb('#f0e2c4'), c: rgb('#c9ad94'),
  P: rgb('#e0504a'), B: rgb('#fffdf5'), W: rgb('#ece6dc'), w: rgb('#cbc2c4'), x: rgb('#9c91a4'),
  A: rgb('#5f9db4'), a: rgb('#3f7a94'), z: rgb('#2b5268'), H: rgb('#e6eeea'), h: rgb('#a9bcc6'), K: rgb('#2a3338')
};
const WOOL = ramp('#3f7a94', '#2f5d73');
const FAR_WOOL = ramp('#2f5d73');
const OLD_SKIN = ramp('#d99f7c', '#b57a58');
const SEA_TROUSERS = ramp('#4a585e', '#333e44');
const FAR_TROUSERS = ramp('#333e44');
const WELLIES = ramp('#4fa65e', '#2f7040');
const FAR_WELLIES = ramp('#2f7040');
const HOOP = ramp('#dfe8e6', '#a9bcc6');
const FAR_HOOP = ramp('#a9bcc6');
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

export function fisher(m: Moment, { straight, combed, hurrah, stuck, capped, glances }: Jaume = {}): Picture {
  const sheet = new Sheet(m.face, WIDE);
  const hip = m.sitting ? -BARREL : -15;
  // On its side, held on by thirty years.
  if (stuck) draw(sheet, CASK_PAINT, LYING, -21, hip - 10);
  if (m.sitting) {
    sheet.limb(5, FAR_TROUSERS, 2, hip - 1, 11, hip - 2, 14, -6);
    shoe(sheet, FAR_WELLIES, rgb('#1d3a2a'), 15, 0, 6);
    sheet.limb(6, SEA_TROUSERS, -1, hip - 1, 7, hip - 1, 7, -6);
    shoe(sheet, WELLIES, rgb('#1d3a2a'), 8, 0, 7, 6);
  } else legs(sheet, m, hip, 5, 3, SEA_TROUSERS, (near, x, y) => shoe(sheet, near ? WELLIES : FAR_WELLIES, rgb('#1d3a2a'), x, y, 5));
  const up = hip - 13 - m.breath;
  const hush = m.sitting && m.arms === 'hips';
  const rod = m.arms === 'hold' || hush || (m.sitting && m.arms === 'fold');
  const shows = m.talking && m.arms === 'hold';
  const [ne, nh, fe, fh] = REACH[m.arms];
  const arm = (near: boolean, elbow: Spot, hand: Spot) => {
    const [x, y] = [near ? -5 : 4, up + 4];
    sheet.limb(5, near ? WOOL : FAR_WOOL, x, y, x + elbow[0], y + elbow[1], x + hand[0], y + hand[1]);
  };
  if (!rod) {
    arm(false, fe, fh);
    fist(sheet, OLD_SKIN, 4 + fh[0], up + 4 + fh[1]);
  }
  draw(sheet, FISHER_PAINT, JERSEY, -9, up);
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
  if (rod && !shows && !hush && !hurrah) arm(true, [0, 8], [7, 7]);
  beard();
  if (rod) {
    // The butt of it, tucked under his arm; the rest is drawn in the harbour, where it moves.
    sheet.limb(2, ramp('#a87c48', '#7a5a34'), 4, hip + 2, 9, hip - 6);
    arm(false, [6, 5], [7, 5]);
    fist(sheet, OLD_SKIN, 9, hip - 7);
  }
  if (hurrah) {
    arm(true, [-6, -5], [-8, -15 - m.lift]);
    palm(sheet, OLD_SKIN, -14, up - 12 - m.lift);
  } else if (hush) {
    // A finger up to where his mouth must be.
    arm(true, [-1, 7], [10, 2]);
    const [x, y] = [5, up + 5];
    fist(sheet, OLD_SKIN, x, y);
    sheet.box(x, y - 5, 2, 4, OLD_SKIN);
  } else if (rod && !shows) {
    fist(sheet, OLD_SKIN, 4, hip - 2);
  } else if (rod) {
    // It was this big.
    arm(true, [-5, 5], [-9, -1 - m.lift]);
    palm(sheet, OLD_SKIN, -15, up + 2 - m.lift);
  } else {
    arm(true, ne, nh);
    fist(sheet, OLD_SKIN, -5 + nh[0], up + 5 + nh[1]);
  }
  // The hoops go round his sleeves as well.
  sheet.color.forEach((c, i) => {
    if ((c === WOOL || c === FAR_WOOL) && (Math.floor(i / WIDE) - up) % 4 === 1) sheet.color[i] = c === WOOL ? HOOP : FAR_HOOP;
  });
  const made = sheet.finish();
  return m.sitting ? { ...made, oy: made.oy - BARREL } : made;
}

// ----------------------------------------------------------------- Dolors

/* H h x red hair, light to dark; j a pin; b brows; o an earring; R lips. */
export const DOLORS = rowsOf(`
  .....hHHHh........
  ...hHHhhhHhx.j....
  ..hHhhxhhhhHxj....
  ..hhxHHHHhhhxx....
  ...xHHhhhHHhhhx...
  ..hHHhhhhhhHHhhx..
  .hHhhhxxxhhhhHhhx.
  .hhhxdSSSSSSSxhhx.
  .hhxdSbbSSSSSbxx..
  .xhxdSSbbbSbbbS...
  ..xddSSlkSSSlkS...
  ..sdsSSekSSSekSn..
  ..ddsSSSSSSSSSnnn.
  ..oDsrrSSSSSSrnn..
  ...oddrSSRRRRRSs..
  .....dDSSSrrrSd...
  ......dddSSSSd....`);
export const DOLORS_MOUTH = [[], rowsOf(`
  ...oddrSRMMMMRSs..
  .....dDSSRRRRSd...`), rowsOf(`
  ...oddrSREEEERSs..
  .....dDSRMMMMRd...
  ......dddRRRRd....`)];
/* Q q u her blouse; A a c her apron. */
export const BLOUSE = rowsOf(`
  .......ddsSSSs..........
  ....QQQQdsSSSSQQqu......
  ..QQQqqqQdsSSQqqqquu....
  .QQqqqAaqqQdQqqqAaquu...
  .QqqqqAaqqqqqqqqAaqqu...
  QQqqqAAaAAAAAAAAAaaqqu..
  QqqqqAAAAAAAAAAAAAaqquu.
  QqqqAAAAAAAAAAAAAAAaqqu.
  QqqqAAAAAAAAAAAAAAAaaqu.
  uqqqAAAAAAcAAAAAAAAacqu.
  .uqqaAAAAcaAAAAAAAaacu..
  ..uqaacaaaAAAAAaaaacu...
  ..uuccccccccccccccccu...
  ..QuCCCCCCCCCCCCCCCcu...
  ..qaAAAAAAAAAAAAAAAacu..
  .qAAAAAcAAAAAAcAAAAaacu.
  .qAAAAAcAAAAAAcAAAAaacu.
  .AAAAAAcAAAAAAcAAAAaacc.`);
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
export const FAR_BLOUSE = ramp('#8a2f42');
export const HAM = ramp('#f2bfa2', '#cc8f78');
export const FAR_HAM = ramp('#dda288', '#bd8070');
const CLOTH = ramp('#e4ecee', '#a4b4c8');
const APRON = ramp('#fbf8ee', '#c9c0c8');
const UNDER_APRON: Ramp = [rgb('#f7c2b4'), rgb('#e0857c'), rgb('#a84c58')];
const GLASS = ramp('#d5e6e4', '#9dbcc4');

/** What a bout does to them: `strikes` with a finger out for whoever they are against, or `reels` from what came back. */
export type Bout = 'strikes' | 'reels';

export function dolors(m: Moment, bout?: Bout): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? 0 : -15;
  if (!m.sitting) legs(sheet, m, -12, 6, 4, ramp('#4a3a4a', '#33283a'), (_, x, y) => shoe(sheet, ramp('#4a3630'), rgb('#241d28'), x, y, 0, 5));
  if (!m.sitting) {
    // The whole of it, now that there is no bar in front, and below its frill the one that she wears under it.
    sheet.next();
    sheet.taper(UNDER_APRON, hip + 5, -11, 9, hip + 12, -11, 10);
    for (let i = 0; i < 5; i++) sheet.box(-9 + i * 4, hip + 9, 2, 2, UNDER_APRON[2]);
    sheet.next();
    sheet.taper(APRON, hip - 1, -10, 8, hip + 7, -12, 10);
    for (const x of [-7, -1, 5]) sheet.box(x, hip, 1, 6, APRON[2]);
    for (let i = 0; i < 6; i++) sheet.box(-11 + i * 4, hip + 7, 2, 1, APRON);
  }
  const up = hip - 18 - m.breath;
  const arm = (near: boolean, elbow: Spot, hand: Spot) => {
    const [x, y] = [near ? -9 : 9, up + 5];
    const [ex, ey, hx, hy] = [x + elbow[0], y + elbow[1], x + hand[0], y + hand[1]];
    const skin = near ? HAM : FAR_HAM;
    sheet.limb(5, skin, (ex + hx) / 2, (ey + hy) / 2, hx, hy);
    sheet.limb(7, skin, ex, ey, ex + (hx - ex) * 0.45, ey + (hy - ey) * 0.45);
    sheet.join();
    const sleeve = near ? BLOUSE_SLEEVE : FAR_BLOUSE;
    sheet.limb(8, sleeve, x, y, x + elbow[0] * 0.7, y + elbow[1] * 0.7);
    sheet.box(x + elbow[0] * 0.7 - 4, y + elbow[1] * 0.7 + 3, 8, 1, sleeve[0]);
    return [hx, hy] as const;
  };
  if (bout) {
    const hit = bout === 'reels';
    const by = hit ? -3 : 3;
    const finger = (x: number, y: number) => {
      fist(sheet, HAM, x, y, 5);
      sheet.box(Math.round(x) + 4, Math.round(y), 6, 2, HAM);
    };
    // The whole of her goes with it, one way or the other.
    if (hit) {
      const [x, y] = arm(false, [5, -2], [9, -10 - m.lift]);
      palm(sheet, HAM, x, y);
    }
    draw(sheet, DOLORS_PAINT, BLOUSE, by - 12, up);
    let rows = hit ? over(DOLORS, 7, DOLORS_HIT) : DOLORS;
    if (m.mouth) rows = over(rows, 14, DOLORS_MOUTH[m.mouth]);
    draw(sheet, DOLORS_PAINT, rows, by * 2 - 9, up - (hit ? 14 : 12));
    if (!hit) finger(...arm(false, [6, 1], [14, 1 - m.lift]));
    const [x, y] = arm(true, hit ? [0, 7] : [-1, 7], hit ? [10, 4] : [5, 12]);
    fist(sheet, HAM, x, y, 5);
    return sheet.finish();
  }
  const polishing = m.arms === 'hold';
  // Both hands on the bar, and leaning over it when it is between the two of them.
  const leaning = m.sitting && m.arms === 'fold';
  const planted = leaning || (m.sitting && m.arms === 'down');
  const scolding = m.talking && !planted && m.arms !== 'up' && m.arms !== 'fold';
  const [ne, nh, fe, fh] = leaning ? ([[-1, 7], [6, 12], [4, 6], [7, 11]] as const) : planted ? ([[-4, 5], [-1, 11], [4, 5], [2, 11]] as const) : REACH[m.arms];
  if (!polishing && !scolding) {
    const [x, y] = arm(false, fe, fh);
    fist(sheet, FAR_HAM, x, y, 5);
  }
  draw(sheet, DOLORS_PAINT, BLOUSE, leaning ? -11 : -12, up);
  let rows = m.mouth ? over(DOLORS, 14, DOLORS_MOUTH[m.mouth]) : DOLORS;
  if (m.blink) rows = over(rows, 10, [rows[10].replace(/[lk]/g, 'S'), rows[11].replace(/[ek]/g, 'l')]);
  draw(sheet, DOLORS_PAINT, rows, leaning ? -3 : -9, up - (leaning ? 11 : 15));
  if (scolding) {
    // One finger, which has emptied this room before.
    const [x, y] = arm(false, [5, 5], [10, -3 - m.lift]);
    fist(sheet, HAM, x, y, 5);
    sheet.box(Math.round(x), Math.round(y) - 6, 2, 5, HAM);
    const [hx, hy] = arm(true, [-7, 6], [-1, 11]);
    fist(sheet, HAM, hx, hy, 5);
  } else if (polishing) {
    const [x, y] = arm(false, [3, 6], [2, 4]);
    sheet.next();
    sheet.box(x - 1, y - 7, 6, 8, GLASS);
    sheet.box(x, y - 6, 1, 5, [255, 255, 255]);
    fist(sheet, HAM, x, y, 5);
    const [hx, hy] = arm(true, [0, 8], [12, 5 - m.breath * 2]);
    sheet.next();
    sheet.box(hx - 1, hy - 3, 6, 5, CLOTH);
    sheet.box(hx + 1, hy + 2, 4, 4, CLOTH);
    sheet.box(hx + 1, hy + 4, 4, 1, rgb('#c9524a'));
    fist(sheet, HAM, hx - 2, hy, 5);
  } else {
    const [x, y] = arm(true, ne, nh);
    fist(sheet, HAM, x, y, 5);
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
/* J j v a green jacket; W w u a shirt with a belly in it; C c a neckerchief; K a belt; B a button that is holding on. */
const JACKET = rowsOf(`
  .....JJcCCCcj.......
  ...JJJjjcCcjJj......
  ..JJjjjjvWCWvJj.....
  .JJjjjjjvWWWWvjj....
  .JjjjjjjvWWWWWvjv...
  JJjjjjjjvWWWWWWvjv..
  JjjjjjjjvWWBWWWwvv..
  JjjjjjjjjvWWWWWWwv..
  JjjjjjjjjvWWWWWWWw..
  JjjjjjjjjvWWBWWWWw..
  JjjvvvvjjvWWWWWWww..
  JjjJJJvjjvuWWWWwwu..
  JjjjjjjjjvKKKKGKK...
  .vvvvvvvvvKKKKK.....`);
const QUIM_PAINT: Paints = {
  ...flesh('#f2b892', '#dc9670', '#b06c50', '#e0705c'),
  1: rgb('#a08c6c'), 2: rgb('#786450'), 3: rgb('#4a3a3c'), p: rgb('#4a3a3c'), H: rgb('#cfc8cc'), h: rgb('#a49ca8'), x: rgb('#6e6478'), b: rgb('#8a8290'), R: rgb('#ff9a86'), q: rgb('#a83444'),
  J: rgb('#9cae70'), j: rgb('#7a8a5a'), v: rgb('#4c5a40'), W: rgb('#f4ead2'), w: rgb('#d3c3b4'), u: rgb('#a8968e'), C: rgb('#d9544a'), c: rgb('#983244'), K: rgb('#43302a'), G: rgb('#f0c04c'), B: rgb('#8a5a3a')
};
const TWEED = ramp('#7a8a5a', '#5a6a42');
const FAR_TWEED = ramp('#5a6a42');
const CORDS = ramp('#75604a', '#54433a');
const FAR_CORDS = ramp('#54433a');
const PINK = ramp('#eeb08c', '#c98568');
const BROGUES = ramp('#6e3f2a', '#4a2a22');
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
    sheet.limb(5, FAR_CORDS, 0, hip - 3, 11, hip - 3, 14, hip + 7);
    shoe(sheet, BROGUES, rgb('#241d28'), 15, hip + 11, 0);
    sheet.limb(6, CORDS, -4, hip - 3, 8, hip - 3, 5, hip + 9);
    shoe(sheet, BROGUES, rgb('#241d28'), 6, hip + 13, 0);
  } else legs(sheet, m, hip, 6, 3.5, CORDS, (_, x, y) => shoe(sheet, BROGUES, rgb('#241d28'), x, y, 0));
  const up = hip - 13 - m.breath;
  const [ne, nh, fe, fh] = REACH[m.arms];
  const arm = (near: boolean, elbow: Spot, hand: Spot) => {
    const [x, y] = [near ? -6 : 4, up + 4];
    sheet.limb(5, near ? TWEED : FAR_TWEED, x, y, x + elbow[0], y + elbow[1], x + hand[0], y + hand[1]);
    return [x + hand[0], y + hand[1]] as const;
  };
  if (bout) {
    const hit = bout === 'reels';
    const by = hit ? -2 : 2;
    const [x, y] = arm(false, hit ? [6, -4] : [7, 1], hit ? [10, -11 - m.lift] : [14, 1 - m.lift]);
    if (hit) palm(sheet, PINK, x, y);
    else {
      fist(sheet, PINK, x, y);
      sheet.box(Math.round(x) + 3, Math.round(y) - 1, 5, 2, PINK);
    }
    draw(sheet, QUIM_PAINT, JACKET, by - 10, up);
    const mouth = m.mouth || hit ? QUIM_MOUTH[m.mouth || 1] : QUIM.slice(14, 16);
    draw(sheet, QUIM_PAINT, hit ? [...QUIM_HIT, ...QUIM.slice(10, 14), ...mouth] : over(QUIM, 14, mouth), by * 2 - 9, up - (hit ? 11 : 12));
    if (hit) draw(sheet, QUIM_PAINT, QUIM.slice(0, 5), -17, up - 22);
    const [hx, hy] = arm(true, hit ? [2, 8] : [0, 9], hit ? [11, 6] : [9, 9]);
    sheet.next();
    sheet.box(hx + 1, hy - 6, 6, 9, ramp('#eda63c', '#c06f2a'));
    sheet.box(hx + 1, hy - 8, 6, 2, ramp('#fff8e4', '#e2d2ba'));
    sheet.box(hx + 2, hy - 5, 1, 6, rgb('#ffe08a'));
    // Some of it has not stopped yet.
    if (hit) for (const [dx, dy] of [[8, -10], [10, -7], [5, -12]]) sheet.box(hx + dx, hy + dy, 1, 2, rgb('#eda63c'));
    fist(sheet, PINK, hx + 1, hy);
    const made = sheet.finish();
    return m.sitting ? { ...made, oy: made.oy - STOOL } : made;
  }
  // On its way up, his beer stops for anything worth hearing.
  const stopped = m.sitting && m.arms === 'up';
  const drinking = m.arms === 'hold' || stopped;
  if (!drinking) {
    const [x, y] = arm(false, fe, fh);
    fist(sheet, PINK, x, y + 1);
  } else if (m.talking) {
    const [x, y] = arm(false, [6, 3], [11, -1 + m.lift]);
    palm(sheet, PINK, x + 1, y - 1);
  }
  draw(sheet, QUIM_PAINT, JACKET, -10, up);
  let rows = m.mouth ? over(QUIM, 14, QUIM_MOUTH[m.mouth]) : QUIM;
  if (m.blink) rows = over(rows, 8, [rows[8].replace(/l/g, 'S'), rows[9].replace(/[ek]/g, 'l')]);
  draw(sheet, QUIM_PAINT, rows, -9, up - 14);
  if (drinking && dry) {
    const [x, y] = arm(true, [2, 8], [13, 3]);
    palm(sheet, PINK, x, y);
  } else if (drinking) {
    const [x, y] = arm(true, stopped ? [5, 7] : [1, 9], stopped ? [13, -5] : [14, 5 - m.lift]);
    sheet.next();
    sheet.box(x + 1, y - 6, 6, 9, ramp('#eda63c', '#c06f2a'));
    sheet.box(x + 1, y - 8, 6, 2, ramp('#fff8e4', '#e2d2ba'));
    sheet.box(x + 2, y - 5, 1, 6, rgb('#ffe08a'));
    fist(sheet, PINK, x + 1, y);
  } else {
    const [x, y] = arm(true, ne, nh);
    fist(sheet, PINK, x, y + 1);
  }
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
  ...drawings(CAPTAIN_PAINT, CAPTAIN, ...CAPTAIN_MOUTH, OILSKIN, PLAIT), ...drawings(FISHER_PAINT, FISHER, ...FISHER_MOUTH, BEARD, JERSEY, COMBED, SHAVEN, ...HALF_MOUTH, HALF_BEARD),
  ...drawings(DOLORS_PAINT, DOLORS, ...DOLORS_MOUTH, DOLORS_HIT, BLOUSE), ...drawings(QUIM_PAINT, QUIM, ...QUIM_MOUTH, QUIM_HIT, JACKET), ...drawings(CASK_PAINT, CASK, LYING), ...PILE.map(([rows, light, dark, sole]): Drawing => [rows, leather(light, dark, sole)])
];
