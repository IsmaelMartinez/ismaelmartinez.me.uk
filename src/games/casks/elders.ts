/**
 * Whoever has reached an age at which they are looked up to: the granny and the
 * lawyer in the pub, and Àvia Morag and her Ferran at the table on the hill. The
 * last two are half as big again as everybody else, and so have more drawn on
 * them. What is on their tables is here as well, since their hands are on it.
 */
import { ramp, rgb, Sheet, type Moment, type Paint, type Picture, type Ramp, towards } from './figure';
import { arm, crease, facet, farOf, hand, leg, shoe, tonesOf, type Grip, type Spot } from './limbs';
import { glow, inked, oval, poly, slab, stroke, type Ctx } from './pixels';
import { words } from './brush';
import { picture, steam } from './tones';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type Paints = Readonly<Record<string, Paint>>;
const paints = (c: Record<string, string>): Paints => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, rgb(v)]));
const toned = (light: string, own: string, dark: string): Ramp => [rgb(light), rgb(own), rgb(dark)];

/** Two legs in trousers, standing or walking. */
function legs(sheet: Sheet, near: Ramp, far: Ramp, leather: Ramp, phase: number | null, long: number, w: number): number {
  const step = (u: number): { x: number; up: number; tip: boolean } => {
    const k = u % 1;
    if (k < 0.5) return { x: long * (0.42 - k * 1.68), up: 0, tip: k > 0.44 };
    const q = (k - 0.5) * 2;
    return { x: long * (-0.42 + q * q * (3 - 2 * q) * 0.84), up: Math.sin(q * Math.PI) * long * 0.2, tip: q < 0.42 };
  };
  const feet = phase === null ? [{ x: w * 0.7, up: 0, tip: false }, { x: -w * 0.5, up: 0, tip: false }] : [step(phase / 16 + 0.5), step(phase / 16)];
  const hip = -long + (phase === null ? 0 : Math.round(Math.abs(feet[0].x - feet[1].x) / long));
  feet.forEach(({ x, up, tip }, i) => {
    const hx = i ? -w * 0.2 : w * 0.3;
    const [kx, ky] = joint(hx, hip + 1, x, -3 - up, long * 0.45, long * 0.45, 1);
    leg(sheet, { hip: [hx, hip + 1], knee: phase === null ? [x + 0.6, -3 - long * 0.42] : [kx, ky], foot: [x, -3 - up], cloth: i ? near : far, w, hem: w - 1 });
    shoe(sheet, i ? leather : farOf(leather), rgb('#17101c'), x, -up, { small: true, tip });
  });
  return hip;
}

/** A skirt to the ground that opens in folds on the way down, and the toes of two boots under it. */
export function gown(sheet: Sheet, c: Ramp, phase: number | null, hip: number, waist: number, hem: number, leather: Ramp): void {
  const swing = phase === null ? 0 : Math.sin((phase / 8) * Math.PI);
  for (const s of [1, -1]) {
    const rise = phase !== null && s * Math.cos((phase / 8) * Math.PI) > 0.5 ? 1 : 0;
    shoe(sheet, s > 0 ? farOf(leather) : leather, rgb('#17101c'), s * hem * 0.36 + 1 + s * swing * hem * 0.36, -rise, { small: true });
  }
  const t = tonesOf(c);
  const [l, r] = [-hem - Math.max(0, -swing) * 1.6, hem + Math.max(0, swing) * 1.6];
  const at = (k: number, foot: boolean): number => (foot ? l + (r - l) * k : -waist + waist * 2 * k);
  const cut = (tone: Paint, a0: number, a1: number, b0: number, b1: number, from = hip) => facet(sheet, tone, at(a0, false), from, at(a1, false), from, at(b1, true), -1, at(b0, true), -1);
  sheet.next();
  cut(t[1], 0, 1, 0, 1);
  cut(t[0], 0, 0.16, 0, 0.22);
  cut(t[3], 0.74, 1, 0.7, 1);
  // Each fold is dark on the side that is away from the light, and what stands out beside it is lit.
  cut(t[3], 0.32, 0.38, 0.3, 0.42, hip + 3);
  cut(t[0], 0.4, 0.42, 0.42, 0.5, hip + 6);
  cut(t[4], 0.62, 0.66, 0.62, 0.7, hip + 2);
}

/*
 * The granny.
 * H h D  hair          S s d f  skin, light to dark    p      her cheeks
 * g      the frames    w k L    her eyes and the light on them, which the glass makes enormous
 * V v q Q the shawl    P r      the dress under it     G e    a pin, an earring
 */
const GRANNY_HEAD = `
  ....HHHh........
  ...HHhhhDD......
  ...HhhDDhD......
  ..HHHhhhhhhD....
  .HHhhhhhhhhhD...
  .HhhDDhhhDDDD...
  HhDDSSSSSSSSSD..
  HDSgggggSggggg..
  hDSgwwwgggwwwg..
  .DSgwkwgSgwkwg..
  .eSgwkwgSgwkwgn.
  .eSgggggSgggggnn
  ..dppSSSSSSSSn..
  ..dSSSmmmmSd....
  ..ddsssssSd.....`;
const GRANNY_OPEN: Record<1 | 2, string> = {
  1: `
  ..dSSmMMMMmd..
  ..ddsssTTsd...
  ....dSSd......`,
  2: `
  ..dSSmEEEEmd..
  ..ddsmMMMMm...
  ....dsTT......`
};
const GRANNY_TRUNK = `
  .......sSSs.......
  ....VVVVVvvfdvv...
  ..VVVVVvvvvfdvvqq.
  ..VVVvvvvvvqGqqvq.
  ..VVvvvvvvqPPqqvq.
  ..VVvvvvqqPPPrqvq.
  ..VVvvqqVvqPPrqqq.
  ..VVqqVVvvqPPrrqq.
  ...qqVVvvqPPPrrQ..
  ....VVvvqqPPPrrQ..
  ....Vvvvq.PPPrr...
  ....q.q.q.PPPrr...
  ....Q.Q.Q.PPPrr...
  ....PPPPPPPPPrr...
  ....PPPPPPPPPrr...`;
const GRANNY_PAINT = paints({
  H: '#ffffff', h: '#dbdbdb', D: '#9292b6', S: '#ffdbb6', s: '#ffb692', d: '#b66d6d', f: '#924949', n: '#ffdbdb', p: '#ff9292', g: '#6d4949', w: '#fffdf6', k: '#241a30', L: '#cfe6ee', m: '#8d4a4c', M: '#5c1828', T: '#d66262', E: '#faf4e8',
  V: '#b692db', v: '#926db6', q: '#6d4992', Q: '#492449', P: '#49496d', r: '#242449', G: '#f0c45a', e: '#f0c45a'
});
const GRANNY_SLEEVE = toned('#926db6', '#6d4992', '#492449');
const FAR_GRANNY_SLEEVE = farOf(GRANNY_SLEEVE);
const GRANNY_SKIRT = toned('#6d6d92', '#49496d', '#242449');
const OLD_SKIN = toned('#ffdbb6', '#ffb692', '#b66d49');
const FAR_OLD_SKIN = farOf(OLD_SKIN);
const BOOT = ramp('#4c3c54', '#2a2034');

/** Four holes, which is two and two. */
const BUTTON = `
  .RRRr.
  RkrkrD
  RrrrrD
  rkrkrD
  .rDDD.`;
const BUTTON_PAINT = paints({ R: '#ff8a6c', r: '#d8443a', D: '#8f2438', k: '#3a1420' });

/** `baton` is where her hand is, from her shoulder, when there is a tile in it and somebody to keep in time; or the button, that is to be one. */
export function granny(m: Moment, baton?: Spot, button = false): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? 0 : -14;
  if (!m.sitting) gown(sheet, GRANNY_SKIRT, m.phase, hip - 2, 6, 9, BOOT);
  // Her shoulders and hands go by where they have always been, which is below the top of her shawl.
  const up = hip - 15;
  const o = up + 3;
  const down = !m.sitting && !m.talking && m.arms === 'down';
  const reach = (near: boolean, elbow: Spot, to: Spot, grip?: Grip) =>
    arm(sheet, { from: [near ? -4 : 5, o + 4], elbow, hand: to, sleeve: near ? GRANNY_SLEEVE : FAR_GRANNY_SLEEVE, skin: near ? OLD_SKIN : FAR_OLD_SKIN, w: 4, grip });
  // The far hand keeps her tiles where nobody can see them.
  if (m.arms === 'up') reach(false, [11, o - 1], [12, o - 10], 'open');
  else if (!down) reach(false, [8, o + 9], [13, o + 7], 'fist');
  draw(sheet, GRANNY_PAINT, rowsOf(GRANNY_TRUNK), -9, up - m.breath);
  const rows = rowsOf(GRANNY_HEAD);
  if (m.mouth) rows.splice(-3, 3, ...rowsOf(GRANNY_OPEN[m.mouth]));
  if (m.blink) for (const j of [8, 9, 10]) rows[j] = rows[j].replace(/[wkL]/g, j === 9 ? 'd' : 'S');
  draw(sheet, GRANNY_PAINT, rows, -6, up - rows.length + 2 - m.breath);
  if (baton) {
    const [x, y] = [baton[0], o + baton[1]];
    reach(true, y < o - 5 ? [Math.min(11, x - 1), o + 7] : [0, o + 10], [x + 1, y + 2]);
    sheet.next();
    if (button) draw(sheet, BUTTON_PAINT, rowsOf(BUTTON), x - 1, y - 6);
    else {
      sheet.box(x, y - 5, 4, 7, rgb('#fbf4e0'));
      sheet.box(x + 3, y - 5, 1, 7, rgb('#cdbf9f'));
      sheet.box(x, y - 2, 4, 1, rgb('#8a6a58'));
      for (const [dx, dy] of [[0, -5], [2, -3], [0, -1], [2, 1]]) sheet.dot(x + dx, y + dy, rgb('#3a2b34'));
    }
    hand(sheet, OLD_SKIN, x + 1, y + 2, 'fist');
  } else if (m.arms === 'up') reach(true, [-11, o], [-10, o - 10], 'open');
  else if (m.talking) reach(true, [2, o + 10], [14, o + 4 - m.lift], 'finger');
  else if (down) reach(true, [-5, o + 10], [2, o + 11], 'flat');
  else reach(true, [-3, o + 10], [7, o + 8], 'flat');
  return sheet.finish();
}

/*
 * The lawyer.
 * H h D  hair, oiled flat     S s d  skin      b g w k  brows, glasses, eyes
 * K c C j his suit            W v    his shirt R r      his tie
 */
const LAWYER_HEAD = `
  ...hhhhhhhh.....
  .hHHHHSHHHhhD...
  hHHhhhShhhhhDD..
  hhDDDSSDDDDDD...
  hDdSSSSSSSSSS...
  .dSSbbbSSSbbb...
  SdSgggggSggggg..
  dSSgwkwgggwkwg..
  .dSgSSSgSgSSSgn.
  .dSgggggSgggggnn
  ..dSSSSSSSSnnn..
  ..dsSSmmmmSnd...
  ...dsSSSSSs.....
  ....dssd........`;
const LAWYER_OPEN: Record<1 | 2, string> = {
  1: `
  ..dSSMMMMMSnd.
  ..dsSSSTTTs...
  ...dsSSSSs....
  ....dssd......`,
  2: `
  ..dSSEEEEESnd.
  ..dsSMMMMMS...
  ...dsMTTMSs...
  ....dssd......`
};
const LAWYER_TRUNK = `
  .....ddSs.....
  ....WddsSW....
  .KKKWWdsWWccC.
  KKKCCWWRWWCcCC
  KKcccCWRvcCccC
  KKccCCcRrcCccC
  KKcccCCRrCccCj
  .KccccCRrCccj.
  .KcccccRrcccj.
  .KccccccrCccj.
  .KccccccCccCj.
  ..KcccccCccj..
  ..KccccccCcj..
  ..KccccCcccj..
  ..KccccCcccj..
  ..KccccCccCj..`;
const LAWYER_PAINT = paints({
  H: '#6d6d92', h: '#242449', D: '#240024', S: '#ffdbb6', s: '#ffb692', d: '#b66d49', n: '#ffdbdb', b: '#2a1f30', g: '#49496d', w: '#fffdf6', k: '#241a30', m: '#8a5250', M: '#5c1828', T: '#d06a68', E: '#faf4e8',
  K: '#6d6d92', c: '#49496d', C: '#242449', j: '#242424', W: '#f8f4ea', v: '#c9c2cf', R: '#c4485a', r: '#8a2f42'
});
const SUIT = toned('#6d6d92', '#49496d', '#242449');
const SUIT_FAR = farOf(SUIT);
const OXFORD = ramp('#4a3a48', '#241c2a');
const CUFF = rgb('#f8f4ea');

export function lawyer(m: Moment): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? -2 : legs(sheet, SUIT, SUIT_FAR, OXFORD, m.phase, 19, 5);
  // On the floor there is no height for the whole of him, so his jacket has ridden up as he sat down.
  const trunk = m.sitting ? rowsOf(LAWYER_TRUNK).slice(0, 14) : rowsOf(LAWYER_TRUNK);
  const up = hip + 1 - trunk.length;
  // Where his hands and what is in them go by.
  const o = up + 4;
  if (m.sitting) {
    // The far knee up, for his drink to stand on.
    leg(sheet, { hip: [2, hip], knee: [9, hip - 5], foot: [12, -4], cloth: SUIT_FAR, w: 5, hem: 4 });
    sheet.box(11, -3, 3, 1, rgb('#c4485a'));
    shoe(sheet, farOf(OXFORD), rgb('#17101c'), 13, 1, { small: true });
  }
  // Each arm with the other leg.
  const swing = m.phase === null ? 0 : -Math.cos((m.phase / 8) * Math.PI);
  const down = !m.sitting && !m.talking && m.arms === 'down';
  const both = (side: 1 | -1) => {
    const x = side > 0 ? 5 : -5;
    const at = (elbow: Spot, to: Spot, grip: Grip) =>
      // An inch of cuff, no more.
      arm(sheet, { from: [x, o + 2], elbow: [x + elbow[0], o + elbow[1]], hand: [x + to[0], o + to[1]], sleeve: side > 0 ? SUIT_FAR : SUIT, skin: side > 0 ? FAR_OLD_SKIN : OLD_SKIN, w: 4, trim: CUFF, grip });
    if (m.sitting && side > 0) {
      sheet.next();
      sheet.box(x + 8, o - 2, 4, 5, rgb('#d98f3c'));
      sheet.box(x + 8, o - 3, 1, 5, rgb('#ffffff'));
      sheet.box(x + 11, o - 3, 1, 5, rgb('#a8bcc4'));
      sheet.box(x + 9, o - 1, 1, 3, rgb('#f3c06a'));
      at([4, 9], [9, 3], 'fist');
    } else if (m.arms === 'up') at([side * 6, 2], [side * 6, -7], 'open');
    else if (down) at([side * 1.5 - side * swing * 2 - 1, 10], [side * 0.5 - side * swing * 6, 15], 'loose');
    else if (side < 0 && m.talking) at(m.sitting ? [3, 9] : [5, 11], m.sitting ? [17, 8 - m.lift] : [17, 3 - m.lift], m.sitting ? 'palm' : 'finger');
    else if (side < 0) at(m.sitting ? [-1, 9] : [-2, 11], m.sitting ? [7, 7] : [8, 9], 'flat');
    else at([4, 10], [8, 7], 'fist');
  };
  both(1);
  // On its way back his far hand goes by behind him, or it would meet the near one in front.
  if (down && m.phase !== null) legs(sheet, SUIT, SUIT_FAR, OXFORD, m.phase, 19, 5);
  draw(sheet, LAWYER_PAINT, trunk, -7, up);
  const rows = rowsOf(LAWYER_HEAD);
  if (m.mouth) rows.splice(-4, 4, ...rowsOf(LAWYER_OPEN[m.mouth]));
  if (m.blink) rows[7] = rows[7].replace(/[wk]/g, 'd');
  // He keeps his head down, in both senses.
  draw(sheet, LAWYER_PAINT, rows, m.sitting ? -5 : -6, up - rows.length + (m.sitting ? 4 : 2) - (m.sitting ? 0 : m.breath));
  if (m.sitting) {
    // The near leg folded in front, with a document on it.
    const c = tonesOf(SUIT);
    shoe(sheet, OXFORD, rgb('#17101c'), -4, 1, { small: true });
    sheet.next();
    facet(sheet, c[1], -7, hip - 2, 6, hip - 3, 11, hip - 1, 9, 2, 0, 2, -6, 1);
    facet(sheet, c[0], -7, hip - 2, 6, hip - 3, 11, hip - 1, 4, hip - 1, -7, hip);
    facet(sheet, c[3], -2, 0, 10, 0, 9, 2, 0, 2);
    crease(sheet, c[3], 5, hip, 8, hip - 1);
    sheet.next();
    sheet.box(-1, hip - 2, 8, 2, CUFF);
    sheet.box(0, hip - 1, 6, 1, rgb('#a99fb0'));
  }
  both(-1);
  return sheet.finish();
}

/*
 * Àvia Morag.
 * H h D E  hair                S s d f  skin           b  brows     l  lids
 * g L w k  her glasses and what is behind them         m  her mouth P  pearls
 * c C      the comb in her hair
 * K q Q j  her dress           W w v    its lace       G R  the brooch
 */
const AVIA_HEAD = `
  .............HHHHh..........
  ......c.c.cHHHHhhDDD........
  .....cCcCcCHHhhhDDhD........
  .....CcCcCcHhhDDDhhD........
  .....cCcCcChhDDhhhhD........
  ......CCCCCCEDDhhDE.........
  .......C.C.HHHhhDDhhDD......
  .........HHHhhDDhhhDDDD.....
  ........HHhhhDDhhhhhDDDD....
  .........EhhDDhhhhhDDDE.....
  ....HHHHHHHhDDhhhhhDDhDD....
  ..HHHhhhhhhDDhhhhhhhDDhhDD..
  ..HhhhhhhhDDhhhhhhhhhDDhDD..
  ..HhhhhhhDDDhDDDDDhhhhDDDD..
  ..HhhDDdSbbSSSSSSSSSbbDhDD..
  ..hhDDdSSSbbbSSSSSbbbSSDE...
  ...hDDdsSggggggSSggggggg....
  ...hDDdsggLLLLlggLLLLlggn...
  ...EfddsSgwkkwgSSgwkkwgnn...
  ...EPddsSggggggSSggggggnnn..
  ....PdsSSSSSfSSSSSSdSnnnnnn.
  ....fdsSSSSSSSSSSSSddffnnnn.
  .....fdsdfSSSSSSSSdSSSSddf..
  .....fddsdfSmmmmmmmmSSd.....
  ......fddsdSmSSSSSSmSd......
  .......fddssssSSdddSsd......
  .........ffddddddsss........
  ........PPfddssssdPPP.......`;
const AVIA_OPEN: Record<1 | 2, string> = {
  1: `
  .....fddsdfSmmmmmmmmSSd.....
  ......fddsdSmMMMMMMmSd......
  .......fddssssmTTTmssd......
  .........ffddddddsss........
  ........PPfddssssdPPP.......`,
  2: `
  .....fddsdfSmmmmmmmmSSd.....
  ......fddsdSmttttttmSd......
  .......fddsssmMMMMMmsd......
  .........ffdmTTTTmss........
  ........PPfddssssdPPP.......`
};
const AVIA_TRUNK = `
  ............vvvvvvvvvv............
  ...........QvWvWvWvWvQ............
  ...........QvvvvvvvvvQ............
  ...KKKKKKKKqqWWWGGWWvQqqqqqqqQQ...
  ..KKKKKqqqqqqWWGRRGWWvQqqqqqqQQQ..
  .KKKqqqqqqqqqWGRRRRGWvQqqqqqqqQQQ.
  .KKqqqqqqqqqqWWGRRGWWvQqqqqqqqqQQ.
  .KKqqqqqqqqqqWWWGGWWWvQqqqqqqqqQQ.
  .KKqqqqqqqqKKqWWWWWWvQqKKqqqqqqQQ.
  .KKqqqqqqqKKqqqWWvWWvQqKKqqqqqqQj.
  .KKqqqqqqqKKqqqqWWWvQqqKqqqqqqqQj.
  ..KqqqqqqqKqqqqqqWvQqqqqqqqqqqQQj.
  ..KQqqqqqqqqqqqqqqQqqqqqqqqqqQQj..
  ...KQQQqqqqqqqqqQQqqqqqqqqqQQQj...
  ....KKqqQQQQQQQQQGqQQQQQQQQqqj....
  .....KKqqqQqqQQqqqqqqqQQqqqQj.....
  .....KKqqqQqqqQqqqGqqqQqqqqQj.....
  .....KKqqqQqqqQqqqqqqqQqqqQQj.....
  .....KKqqqQqqqQqqqGqqqQqqqQQj.....
  .....KKqqqqQqqQqqqqqqqQqqQQQj.....
  .....KKqqqqQqqQqqqGqqqQqqQQQj.....
  .....KKqqqqQqqQqqqqqqqQqqQQQj.....
  .....KKqqqqQqqqQqqGqqQqqqQQQj.....
  .....KKqqqqQqqqQqqqqqQqqqQQQj.....
  .....KKqqqqqQqqQqqGqqQqqQQQQj.....
  .....KKqqqqqQqqQqqqqqQqqQQQQj.....
  ....KKqqqqqqQqqQqqqqqQqqQQQQQj....
  ....KKqqqqqqQqqQqqqqqQqqQQQQQj....`;
export const AVIA_PAINT = paints({
  H: '#ffffff', h: '#dbdbdb', D: '#b6b6db', E: '#6d6d92', S: '#ffdbb6', s: '#ffb692', d: '#db9249', f: '#b66d49', n: '#ffdbdb', b: '#6d4992', l: '#db9249', g: '#dbb600', L: '#ffffb6', w: '#fdfaf0', k: '#2a1c36', m: '#9c3a48', M: '#54142a', T: '#cf6068', t: '#f6efe2', P: '#fff8ea',
  c: '#5c2a26', C: '#a4553a', K: '#926db6', q: '#49496d', Q: '#242449', j: '#240024', W: '#ffffff', v: '#b692db', G: '#f0c45a', R: '#d8455a'
});
export const GOWN = toned('#926db6', '#49496d', '#242449');
export const GOWN_FAR = farOf(GOWN);
export const LACE = rgb('#e6dcec');
export const MORAG_SKIN = toned('#ffdbb6', '#ffb692', '#b66d49');
export const MORAG_FAR = farOf(MORAG_SKIN);
const SILVER = ramp('#c4cdd3', '#7f8a96');
const BROTH = [rgb('#ffb45c'), rgb('#e08230')] as const;

export function avia(m: Moment): Picture {
  const sheet = new Sheet(m.face, 132, 104);
  const hip = m.sitting ? 0 : -26;
  if (!m.sitting) gown(sheet, GOWN, m.phase, hip - 1, 11, 19, OXFORD);
  const up = hip - 27 - m.breath;
  // Her hands and the ladle go by a line across her chest, below the top of her collar.
  const o = up + 6;
  const y = o + 4 - m.lift;
  const reach = (near: boolean, elbow: Spot, to: Spot, grip?: Grip) =>
    arm(sheet, { from: [near ? -11 : 12, up + 10], elbow, hand: to, sleeve: near ? GOWN : GOWN_FAR, skin: near ? MORAG_SKIN : MORAG_FAR, w: near ? 7 : 6, trim: LACE, grip, size: 2 });
  if (m.arms === 'up') reach(false, [21, o + 2], [20, o - 14], 'fist');
  else if (m.arms === 'hold' || m.talking) {
    // The ladle, which points at whoever has not finished.
    const [silver, , , dull] = tonesOf(SILVER);
    reach(false, [17, o + 16], [25, y + 3]);
    sheet.next();
    // A hook to hang it by, a handle to one edge of the bowl, and what is in it.
    crease(sheet, dull, 21, y + 11, 23, y + 9);
    facet(sheet, SILVER[1], 23, y + 8, 25, y + 9, 35, y - 15, 33, y - 16);
    crease(sheet, silver, 23, y + 7, 33, y - 16);
    sheet.next();
    [[33, 14], [33, 14], [34, 12], [34, 12], [35, 10], [37, 6]].forEach(([l, w], j) => {
      sheet.box(l, y - 15 + j, w, 1, SILVER[1]);
      sheet.box(l, y - 15 + j, 3, 1, silver);
      sheet.box(l + w - 4, y - 15 + j, 4, 1, dull);
    });
    sheet.box(35, y - 17, 10, 1, BROTH[0]);
    sheet.box(33, y - 16, 14, 1, BROTH[1]);
    sheet.box(43, y - 15, 2, 3, BROTH[1]);
    hand(sheet, MORAG_FAR, 25, y + 3, 'fist', 2);
  } else reach(false, [16, o + 16], [14, o + 23], 'fist');
  draw(sheet, AVIA_PAINT, rowsOf(AVIA_TRUNK), -17, up);
  const rows = rowsOf(AVIA_HEAD);
  if (m.mouth) rows.splice(-5, 5, ...rowsOf(AVIA_OPEN[m.mouth]));
  if (m.blink) rows[18] = rows[18].replace(/[wk]/g, 'l');
  draw(sheet, AVIA_PAINT, rows, -11, up - rows.length + 3);
  if (m.arms === 'up') reach(true, [-22, o + 2], [-20, o - 14], 'fist');
  else reach(true, [-14, o + 17], [4, o + 17], 'fist');
  return sheet.finish();
}

/*
 * Ferran, all of one pale colour.
 * H h D  hair     W w y x  beard     S s d  skin     b k  brows and eyes     m M  his mouth
 * K c C j his coat          V v q    his waistcoat                    W w  his shirt and cravat    G  a watch chain
 */
const FERRAN_HEAD = `
  ........HHHHHHHHH.........
  ......HHhhhhhhhhhDD.......
  ....HHhhhHHHHHhhhhhD......
  ...HHhhhhhhhhhhhhhhDD.....
  ...HhhhhhhhhDDDhhhhhD.....
  ..HHhhhhhhDDSSSSSDDhDD....
  ..HhhDhhhDSSSSSSSSSDhD....
  ..HhDhhhDSSSSSSSSSSsDD....
  .HhhDhhDsSSSSSSSSSSsD.....
  .HhDhhhDsSSSSxxSSSxxSs....
  .HhDhhDdsSxxxxSSSSSxxxs...
  .hhDhhDdsxxSSSSSSSSSSxx...
  .hhDhhDdsSddddSSSSddddS...
  .hhDhhDdsSwwMMSSSSwwMMSs..
  .hhDhhDDsSwwMMSSSSwwMMSs..
  .hhDhhDDdsSddSSSSSsddSSSd.
  .DhDhhDddsSSSSSSSSsdSSSSSd
  .DhDhhDDddsSSSSSSSsddSSSdd
  ..DhDhDWWWWWWwsxxxdWWWdddd
  ..DhDDWWwwwwwwWWWWWwwwwWW.
  ...DDWWwwyyyyyyyyyyyyywwWy
  ....xWwwywxxmmmmmmmxxywwWx
  ....xWwwywwwWWWWWWwwywwwx.
  ....xWwwywwywwwwwwywwywwx.
  ....xWwwywwywwwwwwywwywwx.
  .....xWwywwywwwwywwywwyx..
  .....xWwywwywwwyyywwywwx..
  ......xWwywwwyx.xWwywwx...
  ......xWwywwyx..xWwywx....
  .......xWwywx....xWwyx....
  ........xWyx......xWx.....
  .........xx........xx.....`;
const FERRAN_OPEN: Record<1 | 2, string> = {
  1: `
  ....yWwwywwwMMMMMMwwywwwy.
  ....yWwwywwywMMMMwywwywwy.`,
  2: `
  ....yWwwywwMMMMMMMMwywwwy.
  ....yWwwywwyMMMMMMywwywwy.
  ....yWwwywwywMMMMwywwywwy.`
};
const FERRAN_TRUNK = `
  .........qqvvvvvvqq.......
  ..KKKKKKKqWvvvvvvvqcCCCC..
  .KKKKKcqqqWWWWWWvqccCCCCC.
  .KKcccccKqWWwWvqqcKcCCCCC.
  .KKccccKKqqWWvqqvKcccCCCj.
  .KKcccKKVVqvqvqvKcccCCCj..
  ..KcccKKVVVVvvvvqKKccCCj..
  ..KccccKVVVVGvvvqcKccCCj..
  ..KccccKVVVvvvvqqcKccCCj..
  ..KccccKVVVvGvvqqcKccCCj..
  ..KccccKVVVvvvvvqCcKccCj..
  ..KcccccKVVvGvvqCccKcCCj..
  ..KccccGKVVvvvvqCccKcCCj..
  ..KcccccGGVvGvqCcccKcCCj..
  ..KccccccKGGGvqCcccKcCCj..
  ..KcccccccKVvGqCccccCCCj..
  ..KccccccCKVvvqCccccCCCj..
  ..KccccCccKVqCcccCccCCCj..
  ..KcccCcccKVqCccCccCcCCj..
  ..KcccCccccKqCcCcccCcCCj..`;
export const FERRAN_PAINT = paints({
  H: '#92dbff', h: '#6db6db', D: '#4992b6', S: '#b6dbdb', s: '#92b6b6', d: '#6d9292', n: '#dbffff', y: '#92dbdb', x: '#246d92', b: '#246d92', w: '#dbffff', k: '#244973', m: '#244973', M: '#002449',
  K: '#dbffff', c: '#92b6db', C: '#6d92b6', j: '#496d92', V: '#dbffff', v: '#b6dbdb', q: '#92b6b6', W: '#ffffff', G: '#ffffdb'
});
export const COAT: Ramp = [rgb('#dbffff'), rgb('#92b6db'), rgb('#6d92b6')];
export const COAT_FAR: Ramp = [rgb('#92b6db'), rgb('#6d92b6'), rgb('#496d92')];
export const PEWTER: Ramp = [rgb('#ffffff'), rgb('#d3edf0'), rgb('#86b4c6')];
export const PEWTER_FAR: Ramp = [rgb('#dcf3f5'), rgb('#aed6df'), rgb('#719fb4')];
const COLD: Paint = [58, 104, 142];
const RIM: Paint = [176, 236, 244];

export function ferran(m: Moment): Picture {
  const sheet = new Sheet(m.face, 132, 104);
  const hip = m.sitting ? 0 : -22;
  const up = hip - 20 - m.breath;
  const raised = m.arms === 'hold' || m.talking;
  const y = up + 9 - m.lift;
  const reach = (near: boolean, elbow: Spot, to: Spot, grip?: Grip) =>
    arm(sheet, { from: [near ? -8 : 9, up + 6], elbow, hand: to, sleeve: near ? COAT : COAT_FAR, skin: near ? PEWTER : PEWTER_FAR, w: 6, trim: PEWTER[0], grip, size: 2 });
  if (raised) {
    // A spoon, held ready these hundred years.
    reach(false, [14, up + 15], [21, y + 1]);
    sheet.next();
    sheet.box(21, y - 8, 2, 14, PEWTER[1]);
    sheet.box(21, y - 8, 1, 14, PEWTER[0]);
    sheet.next();
    facet(sheet, PEWTER[1], 20, y - 16, 24, y - 16, 26, y - 13, 26, y - 10, 23, y - 7, 21, y - 7, 18, y - 10, 18, y - 13);
    facet(sheet, PEWTER[2], 24, y - 14, 26, y - 13, 26, y - 10, 23, y - 7, 21, y - 7, 24, y - 10);
    facet(sheet, PEWTER[0], 20, y - 16, 22, y - 16, 20, y - 9, 18, y - 10, 18, y - 13);
    hand(sheet, PEWTER_FAR, 21, y + 1, 'fist', 2);
  } else reach(false, [13, up + 15], [12, up + 22], 'fist');
  if (!m.sitting) {
    // There is less and less of him on the way down, and what there is hangs in folds.
    const wave = m.phase === null ? 0 : Math.round(Math.sin((m.phase / 8) * Math.PI) * 2);
    const c = tonesOf(COAT);
    sheet.next();
    facet(sheet, c[1], -11, hip - 1, 11, hip - 1, 9 + wave, hip + 9, 2 - wave, hip + 18, -4 - wave, hip + 20, -8 + wave, hip + 10);
    facet(sheet, c[0], -11, hip - 1, -7, hip - 1, -4 + wave, hip + 10, -4 - wave, hip + 20, -8 + wave, hip + 10);
    facet(sheet, c[3], 5, hip - 1, 11, hip - 1, 9 + wave, hip + 9, 2 - wave, hip + 18, -1 - wave, hip + 19, 4 + wave, hip + 9);
    crease(sheet, c[3], -1, hip, 1 + wave, hip + 9);
    crease(sheet, c[2], 1 + wave, hip + 9, -2 - wave, hip + 17);
  }
  draw(sheet, FERRAN_PAINT, rowsOf(FERRAN_TRUNK), -14, up);
  const rows = rowsOf(FERRAN_HEAD);
  if (m.mouth) {
    const open = rowsOf(FERRAN_OPEN[m.mouth]);
    rows.splice(22, open.length, ...open);
  }
  if (m.blink) for (const j of [13, 14]) rows[j] = rows[j].replace(/[wk]/g, j === 14 ? 'd' : 'S');
  draw(sheet, FERRAN_PAINT, rows, -11, up - 25);
  // The other hand on his stomach, which has been empty just as long.
  reach(true, [-11, up + 15], [3, up + 14], 'flat');
  return shine(sheet, sheet.finish());
}

/** The dead are not drawn round in ink but in a cold blue, with a ring or two of light outside it. */
export function shine(sheet: Sheet, p: Picture): Picture {
  const { width: w, height: h } = p.canvas;
  const c = p.canvas.getContext('2d')!;
  const image = c.getImageData(0, 0, w, h);
  const far = new Uint8Array(w * h).fill(9);
  for (let i = 0; i < far.length; i++) {
    if (!sheet.color[i]) continue;
    far[i] = 0;
    // What falls on them from the living is violet, which they have no more of.
    const [r, g, b] = image.data.subarray(i * 4, i * 4 + 3);
    if (g * 2 < r + b + 2) image.data.set(towards(COLD, PEWTER[0], (r * 0.3 + g * 0.59 + b * 0.11 - 70) / 185), i * 4);
  }
  for (let ring = 1; ring < 4; ring++) {
    for (let i = w; i < far.length - w; i++) {
      if (far[i] !== 9 || ![i - 1, i + 1, i - w, i + w].some(j => far[j] === ring - 1)) continue;
      far[i] = ring;
      image.data.set(ring === 1 ? [78, 136, 172, 255] : [...RIM, ring === 2 ? 120 : 50], i * 4);
    }
  }
  c.putImageData(image, 0, 0);
  return p;
}

/** The table the lawyer has been under since before the law changed, high enough to sit up beneath, with his papers and his bag. */
export function chambers(ctx: Ctx, x: number, y: number, fee: number, tenant: (c: Ctx) => void): void {
  // The far legs, and as much dark as he can bill for.
  oval(ctx, 'rgba(24,10,24,0.42)', x, y - 2, 42, 8);
  for (const dx of [-28, 24]) slab(ctx, '#3f2a2a', x + dx, y - 54, 4, 50);
  slab(ctx, 'rgba(24,10,24,0.34)', x - 34, y - 56, 68, 14);
  inked(ctx, 'files', 0, x - 30, y, [12, 26, 16, 4], c => {
    // What he has not read yet.
    slab(c, '#cdbf9f', -10, -18, 18, 18);
    for (const [dx, dy] of [[-10, -18], [-8, -12], [-10, -6]]) slab(c, '#fdf6e0', dx, dy, 18, 2);
    for (const [dx, dy] of [[-10, -14], [-8, -8], [-10, -2]]) slab(c, '#a3917c', dx, dy, 18, 2);
    slab(c, '#c4485a', -4, -20, 4, 20);
  });
  tenant(ctx);
  inked(ctx, 'chambers', 0, x, y, [42, 82, 42, 6], c => {
    for (const dx of [-38, 32]) {
      slab(c, '#5d4133', dx, -58, 6, 58);
      slab(c, '#8b6545', dx, -58, 2, 58);
    }
    slab(c, '#a87c52', -42, -62, 82, 4);
    slab(c, '#c99a68', -42, -62, 82, 2);
    slab(c, '#5d4133', -40, -58, 78, 4);
    // Everything anybody ever said, and a red tape round it.
    slab(c, '#cdbf9f', 10, -74, 22, 12);
    for (const dy of [-74, -70, -66]) slab(c, '#fdf6e0', 10 - (dy === -70 ? 2 : 0), dy, 22, 2);
    slab(c, '#c4485a', 20, -74, 4, 12);
    // His hat, and a pen nobody has given back.
    slab(c, '#2a2334', -30, -66, 24, 4, 2);
    slab(c, '#2a2334', -26, -76, 16, 12, [4, 4, 0, 0]);
    slab(c, '#5a5068', -26, -76, 4, 8, [2, 0, 0, 0]);
    slab(c, '#8a2f42', -26, -68, 16, 2);
  });
  // Sheets that have got away from him.
  for (const [dx, dy] of [[-16, 0], [28, 4], [-44, 4]]) {
    poly(ctx, '#6a4a3a', x + dx, y + dy + 2, x + dx + 14, y + dy + 2, x + dx + 18, y + dy + 6, x + dx + 2, y + dy + 6);
    poly(ctx, '#fdf6e0', x + dx, y + dy, x + dx + 14, y + dy, x + dx + 18, y + dy + 4, x + dx + 2, y + dy + 4);
    slab(ctx, '#a99fb0', x + dx + 4, y + dy + 2, 8, 2);
  }
  inked(ctx, 'bag', 0, x + 52, y + 2, [18, 30, 18, 4], c => {
    slab(c, '#4a2d24', -6, -24, 12, 6, 2);
    slab(c, '#7a4a2b', -14, -20, 28, 20, 2);
    slab(c, '#a5673c', -14, -20, 28, 2);
    slab(c, '#a5673c', -14, -20, 2, 18);
    slab(c, '#5a3420', -14, -12, 28, 2);
    slab(c, '#f0c45a', -2, -14, 4, 6);
  });
  // What he is asking today, on a card that is changed as often as he is.
  inked(ctx, 'fee', fee, x + 52, y - 4, [22, 18, 22, 4], c => {
    slab(c, '#cdbf9f', -18, -14, 36, 16);
    slab(c, '#fffaf0', -18, -14, 34, 14);
    slab(c, '#c4485a', -18, -14, 34, 2);
    words(c, `£${fee}`, -1, -1, 6, '#8a2f42');
  });
}

/** His boat, which is as much of it as would go on the table. */
const BOAT = `
  .....mfff...
  .....mff....
  ....wmr.....
  ...wwmrr....
  ...wwmrrr...
  ..wwwmrrrr..
  ..wwwmRRRRR.
  .....m......
  ww...m.....w
  Bwwwwwwwwwww
  BBBBBBBBBBb.
  .bbbbbbbbd..
  ..ddddddd...`;
/** What has come of it: whether everything is in the air just now, and what has been put down since. */
export interface Winnings { jump: boolean; gold: boolean; boat: boolean; /** There is a bit of a swell on. */ rocks?: -1 | 0 | 1 }

/** Table four: the dominoes, and what everybody else used to own. */
export function dominoes(ctx: Ctx, x: number, y: number, won: Winnings | null = null): void {
  const stage = won ? 1 + (won.jump ? 8 : 0) + (won.gold ? 2 : 0) + (won.boat ? 4 : 0) + (won.rocks ? 24 + won.rocks * 8 : 0) : 0;
  inked(ctx, 'dominoes', stage, x, y, [58, 78, 58, 8], c => {
    slab(c, '#5d4133', -6, -26, 12, 24);
    slab(c, '#8b6545', -6, -26, 4, 24);
    poly(c, '#5d4133', -18, 0, -10, -6, 10, -6, 18, 0);
    slab(c, '#8b6545', -10, -6, 12, 2);
    poly(c, '#a87c52', -46, -42, 46, -42, 54, -26, -54, -26);
    poly(c, '#c0925f', -46, -42, 0, -42, -20, -26, -54, -26);
    slab(c, '#5d4133', -54, -26, 108, 4);
    slab(c, '#7d5838', -54, -26, 108, 2);
    // Laid end to end, and round the corner when the table ran out.
    const up = won?.jump ? 2 : 0;
    const tile = (dx: number, y0: number, ...pips: number[]) => {
      const dy = y0 - up;
      slab(c, '#8a6a58', dx, dy + 2, 10, 6);
      slab(c, '#fbf4e0', dx, dy, 10, 6);
      slab(c, '#cdbf9f', dx + 4, dy, 2, 6);
      for (let i = 0; i < pips.length; i += 2) slab(c, '#3a2b34', dx + pips[i], dy + pips[i + 1], 2, 2);
    };
    tile(-40, -36, 0, 2, 6, 0, 8, 4);
    tile(-28, -36, 0, 0, 2, 4, 6, 2);
    tile(-16, -36, 2, 2, 6, 0, 8, 4);
    tile(-4, -34, 0, 0, 2, 4, 8, 2);
    tile(8, -34, 2, 2, 6, 4);
    if (won) {
      // The double two. It has four holes, and nobody has found anything against it.
      slab(c, '#5a3a34', 20, -32, 12, 4);
      picture(c, BUTTON, { R: '#ff8a6c', r: '#d8443a', D: '#8f2438', k: '#3a1420' }, 20, -38 - up * 2);
      // Theirs, which it does not matter now who sees.
      tile(-46, -30, 2, 2, 6, 4);
      tile(-32, -30, 0, 0, 8, 2);
    } else {
      // Theirs, stood up so that she cannot see. She knows.
      for (const dx of [-44, -38, -32, -26, 30, 36]) {
        slab(c, '#b3a07c', dx + 2, -44, 2, 6);
        slab(c, '#f3ead0', dx, -44, 2, 6);
        slab(c, '#fffaf0', dx, -46, 4, 2);
      }
    }
    // The boat, the pub and Gerald, in notes and small change.
    for (let i = 0; i < 3; i++) {
      slab(c, i % 2 ? '#5f9a5a' : '#8fc27a', 4 + (i % 2) * 2, -40 - i * 2, 16, 2);
      slab(c, '#d9ecb8', 10 + (i % 2) * 2, -40 - i * 2, 4, 2);
    }
    if (!won) {
      slab(c, '#d9a02e', 22, -38, 8, 4);
      slab(c, '#ffe08a', 22, -40, 8, 2);
      slab(c, '#d9a02e', 34, -34, 6, 2);
      slab(c, '#ffe08a', 34, -36, 6, 2);
    }
    // A pair of earrings, still warm.
    if (won?.gold) for (const dx of [6, 14]) picture(c, '.yY. y..o y..o .oo. .rr.', { y: '#fff0b0', Y: '#f6c844', o: '#b9812f', r: '#d8443a' }, dx, -50 - up);
    // On the corner of it, where he can keep an eye on her and we on him.
    if (won?.boat) picture(c, BOAT, { m: '#6a4030', w: '#fffaf0', W: '#d3c8ce', r: '#d8443a', R: '#f07a5e', b: '#3f7fa8', B: '#7fc0d8', d: '#2a5070', h: '#c98a4c', f: '#f0c04c' }, 32, -54 - up - (won.rocks ? 2 : 0), row => (row < 8 ? (won.rocks ?? 0) : 0));
  });
}

export function dish(ctx: Ctx, x: number, y: number): void {
  inked(ctx, 'dish', 0, x, y, [30, 10, 30, 10], c => {
    oval(c, '#a99fb0', 0, 2, 26, 6);
    oval(c, '#fbf7ee', 0, 0, 26, 6);
    oval(c, '#c9bfcb', 0, 0, 19, 4);
    oval(c, '#c9742c', 0, 0, 18, 4);
    oval(c, '#eda443', 1, 1, 15, 3);
    // Pasta like a snail with nobody in, a carrot and something green.
    slab(c, '#fff0c4', -10, -2, 6, 2);
    slab(c, '#d9a860', -8, 0, 4, 2);
    slab(c, '#5f9a4a', 6, 0, 4, 2);
    slab(c, '#d9532a', 0, -2, 4, 2);
  });
}

/** What lights table four from the day she has to give the other one back. */
export function bottled(ctx: Ctx, x: number, y: number, clock: number): void {
  inked(ctx, 'bottled', 0, x, y, [12, 40, 12, 4], c => {
    slab(c, '#2f6a4c', -4, -12, 8, 12);
    slab(c, '#2f6a4c', -2, -18, 4, 6);
    slab(c, '#5fa874', -4, -12, 2, 10);
    slab(c, '#f1e6cf', -2, -8, 6, 4);
    slab(c, '#d9c6b0', -2, -28, 4, 10);
    slab(c, '#fff8e4', -2, -28, 2, 10);
    // As much of it has run down as has burned.
    slab(c, '#fff8e4', -4, -20, 2, 6);
  });
  glow(ctx, x, y - 34, 46, '255,206,120');
  const lean = Math.round(Math.sin(clock * 5) * 0.8) * 2;
  slab(ctx, '#e8843a', x - 2, y - 36, 4, 6);
  slab(ctx, '#ffd35c', x - 2, y - 38, 2, 8);
  slab(ctx, '#fff8d8', x - 2 + lean, y - 42, 2, 6);
}

export function candle(ctx: Ctx, x: number, y: number, clock: number): void {
  inked(ctx, 'candle', 0, x, y, [14, 50, 14, 4], c => {
    slab(c, '#a8782e', -10, -4, 20, 4, 2);
    slab(c, '#f0c45a', -10, -4, 14, 2);
    slab(c, '#a8782e', -2, -16, 4, 12);
    slab(c, '#f0c45a', -2, -16, 2, 12);
    slab(c, '#d9a03c', -4, -12, 8, 2);
    slab(c, '#f0c45a', -6, -18, 12, 2);
    slab(c, '#d9c6b0', -4, -40, 8, 22);
    slab(c, '#fff8e4', -4, -40, 4, 22);
    // It has been a long dinner.
    slab(c, '#fff8e4', 4, -34, 2, 8);
    slab(c, '#fff8e4', -6, -26, 2, 6);
  });
  glow(ctx, x, y - 48, 64, '255,206,120');
  const lean = Math.round(Math.sin(clock * 7 + x) * 0.8) * 2;
  const tall = Math.sin(clock * 11 + x) > 0 ? 2 : 0;
  poly(ctx, '#e8742c', x - 4, y - 44, x - 4, y - 48, x + lean, y - 58 - tall, x + 4, y - 48, x + 4, y - 44, x + 2, y - 40, x - 2, y - 40);
  poly(ctx, '#ffd45e', x - 2, y - 42, x - 2, y - 48, x + lean * 0.5, y - 54, x + 2, y - 48, x + 2, y - 42);
  slab(ctx, '#fffbe0', x - 1, y - 46, 2, 4);
}

/** The table at Can MacPuig, with the soup on it, and room for more. */
export function feast(ctx: Ctx, clock: number, expected = false): void {
  // Somebody has been sent for, and here is where he will sit.
  if (expected) inked(ctx, 'chair', 0, 582, 262, [22, 96, 22, 4], c => {
    slab(c, '#5a3440', -18, -90, 36, 90, [10, 10, 0, 0]);
    slab(c, '#84505a', -18, -90, 6, 88, [6, 0, 0, 0]);
    slab(c, '#a83c4a', -10, -78, 22, 50, [6, 6, 0, 0]);
    slab(c, '#cf5a5c', -10, -78, 6, 50, [4, 0, 0, 0]);
    for (const dx of [-16, 0, 16]) slab(c, '#d9a24c', dx - 2, -94, 4, 6);
    for (const dy of [-66, -50]) slab(c, '#f2c86e', 0, dy, 4, 4);
  });
  oval(ctx, 'rgba(20,10,20,0.34)', 344, 318, 250, 16);
  for (const x of [120, 552]) {
    slab(ctx, '#2a1826', x, 262, 16, 56);
    slab(ctx, '#54343f', x + 2, 262, 4, 54);
    slab(ctx, '#2a1826', x - 2, 312, 20, 6, 2);
  }
  // The cloth: flat on top, and hanging in folds with lace along the bottom.
  poly(ctx, '#f3ecdc', 92, 226, 594, 226, 612, 246, 76, 246);
  poly(ctx, '#d3c8c6', 92, 226, 594, 226, 596, 228, 90, 228);
  poly(ctx, '#d9cec4', 76, 246, 612, 246, 606, 278, 82, 278);
  slab(ctx, '#fffaf0', 76, 246, 536, 2);
  for (let i = 0; i < 11; i++) {
    const x = 98 + i * 47 + (i % 3) * 6;
    const wide = 8 + (i % 2) * 4;
    const lean = (i - 5) * 0.8;
    poly(ctx, '#b5a7ae', x, 248, x + 4, 248, x + wide + lean, 278, x - 4 + lean, 278);
    poly(ctx, '#978999', x, 250, x + 2, 250, x + 2 + lean, 278, x - 4 + lean, 278);
    poly(ctx, '#efe7da', x + 6, 248, x + 10, 248, x + wide + 10 + lean, 278, x + wide + lean, 278);
  }
  for (let x = 84; x < 604; x += 10) {
    slab(ctx, '#fbf6fb', x, 278, 8, 4);
    slab(ctx, '#cfc4d6', x + 2, 280, 4, 2);
    slab(ctx, '#fbf6fb', x + 2, 282, 4, 2);
  }
  for (const x of [140, 286, 490]) dish(ctx, x, 238);
  inked(ctx, 'porro', 0, 232, 238, [22, 42, 26, 4], c => {
    // The one with a spout, which only looks easy.
    poly(c, '#a9c4c4', 6, -14, 22, -32, 24, -30, 10, -6);
    poly(c, '#a9c4c4', -10, 0, 10, 0, 12, -8, 2, -20, 0, -38, -8, -38, -6, -20, -14, -8);
    poly(c, '#8a2438', -10, 0, 10, 0, 12, -8, 8, -12, -10, -12, -14, -8);
    poly(c, '#c4485a', -10, -2, -4, -2, -6, -12, -10, -12, -12, -8);
    slab(c, '#f3fbf6', -6, -36, 2, 14);
    slab(c, '#f3fbf6', -10, -10, 2, 4);
  });
  inked(ctx, 'crust', 0, 338, 242, [26, 24, 26, 4], c => {
    slab(c, '#8f5528', -20, -14, 38, 14, [12, 10, 4, 4]);
    slab(c, '#cf8a44', -20, -16, 32, 12, [10, 8, 6, 6]);
    slab(c, '#eab468', -14, -16, 20, 2);
    for (const dx of [-12, -2, 8]) stroke(c, '#ffe2a6', 2, dx, -12, dx + 4, -6);
  });
  inked(ctx, 'pot', 0, 402, 242, [50, 46, 50, 6], c => {
    for (const s of [-1, 1]) stroke(c, '#4a4660', 4, s * 32, -24, s * 44, -22, s * 42, -12, s * 32, -12);
    poly(c, '#3a3650', -32, -30, 34, -30, 36, -16, 30, -6, 20, 0, -20, 0, -30, -6, -36, -16);
    poly(c, '#5b5778', -32, -30, 6, -30, 4, -14, -4, 0, -20, 0, -30, -6, -36, -16);
    poly(c, '#8f8cae', -30, -24, -24, -24, -26, -16, -22, -6, -28, -6, -32, -16);
    oval(c, '#26223a', 0, -30, 36, 8);
    oval(c, '#7d799c', 0, -32, 36, 8);
    oval(c, '#26223a', 0, -32, 32, 6);
    oval(c, '#c9742c', 0, -31, 31, 5);
    oval(c, '#eda443', 2, -30, 26, 4);
    // Everything that was in the kitchen.
    oval(c, '#8a4a2c', -12, -33, 7, 4);
    slab(c, '#b56a40', -16, -36, 6, 2);
    slab(c, '#fff0c4', 4, -32, 8, 2);
    slab(c, '#d9a860', 6, -30, 6, 2);
    slab(c, '#d9532a', 16, -32, 6, 2);
    slab(c, '#5f9a4a', -4, -28, 6, 2);
  });
  steam(ctx, 402, 198, clock || 0.4);
  for (const x of [196, expected ? 536 : 556]) candle(ctx, x, 240, clock);
  if (expected) inked(ctx, 'laid', 0, 580, 242, [30, 34, 30, 4], c => {
    // A napkin folded into a boat, and what he always leaves.
    oval(c, '#b9adc6', 0, -2, 24, 6);
    oval(c, '#ffffff', 0, -4, 24, 6);
    oval(c, '#dcd5e6', 0, -4, 16, 3);
    poly(c, '#ffffff', -14, -8, -10, -22, -2, -14, 2, -28, 6, -14, 12, -22, 14, -8, 8, -4, -8, -4);
    poly(c, '#cfc6dc', 2, -28, 6, -14, 12, -22, 14, -8, 8, -4, 2, -4);
    for (const [dx, dy] of [[14, -6], [19, -3]]) {
      poly(c, '#e8762c', dx - 8, dy - 2, dx + 4, dy - 4, dx + 4, dy + 2, dx - 8, dy);
      slab(c, '#4f9a4a', dx + 4, dy - 4, 4, 4);
    }
  });
}

/** For the test. */
export const ELDERS: readonly Drawing[] = [
  ...drawings(GRANNY_PAINT, GRANNY_HEAD, ...Object.values(GRANNY_OPEN), GRANNY_TRUNK), ...drawings(LAWYER_PAINT, LAWYER_HEAD, ...Object.values(LAWYER_OPEN), LAWYER_TRUNK),
  ...drawings(AVIA_PAINT, AVIA_HEAD, ...Object.values(AVIA_OPEN), AVIA_TRUNK), ...drawings(FERRAN_PAINT, FERRAN_HEAD, ...Object.values(FERRAN_OPEN), FERRAN_TRUNK)
];
