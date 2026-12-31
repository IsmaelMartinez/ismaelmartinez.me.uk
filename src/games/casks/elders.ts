/**
 * Whoever has reached an age at which they are looked up to: the granny and the
 * lawyer in the pub, and Àvia Morag and her Ferran at the table on the hill. The
 * last two are half as big again as everybody else, and so have more drawn on
 * them. What is on their tables is here as well, since their hands are on it.
 */
import { ramp, rgb, Sheet, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { glow, inked, oval, poly, slab, stroke, type Ctx } from './pixels';
import { words } from './brush';
import { picture } from './tones';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type Point = readonly [number, number];
type Paints = Readonly<Record<string, Paint>>;
const paints = (c: Record<string, string>): Paints => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, rgb(v)]));

/** An arm from a shoulder to a hand by way of an elbow, the sleeve all in one piece. */
export function arm(sheet: Sheet, sleeve: Ramp, w: number, from: Point, elbow: Point, hand: Point): void {
  sheet.limb(w, sleeve, ...from, ...elbow);
  sheet.limb(w - 1, sleeve, ...elbow, ...hand);
  sheet.join();
}

/** Two legs in trousers, standing or walking. */
function legs(sheet: Sheet, near: Ramp, far: Ramp, shoe: Ramp, phase: number | null, long: number, w: number): number {
  const step = (u: number): { x: number; up: number } => {
    const k = u % 1;
    if (k < 0.5) return { x: long * (0.42 - k * 1.68), up: 0 };
    const q = (k - 0.5) * 2;
    return { x: long * (-0.42 + q * q * (3 - 2 * q) * 0.84), up: Math.sin(q * Math.PI) * long * 0.24 };
  };
  const feet = phase === null ? [{ x: -w * 0.6, up: 0 }, { x: w * 0.4, up: 0 }] : [step(phase / 16 + 0.5), step(phase / 16)];
  const hip = -long + (phase === null ? 0 : Math.round(Math.abs(feet[0].x - feet[1].x) / long));
  feet.forEach(({ x, up }, i) => {
    const hx = i ? w * 0.3 : -w * 0.3;
    const [kx, ky] = joint(hx, hip, x, -2 - up, long * 0.5, long * 0.5, 1);
    sheet.limb(w, i ? near : far, hx, hip, kx, ky, x, -2 - up);
    sheet.next();
    sheet.box(x - w / 2, -1 - up, w + 2, 2, shoe);
  });
  return hip;
}

/** A skirt to the ground, with its folds and the toes of two boots under it. */
export function gown(sheet: Sheet, c: Ramp, fold: Paint, phase: number | null, hip: number, waist: number, hem: number, shoe: Ramp): void {
  const swing = phase === null ? 0 : Math.sin((phase / 8) * Math.PI);
  for (const s of [-1, 1]) {
    sheet.next();
    sheet.box(s * hem * 0.3 + s * swing * hem * 0.4, phase !== null && s * Math.cos((phase / 8) * Math.PI) > 0.5 ? -2 : -1, 4, 2, shoe);
  }
  sheet.next();
  const sway = Math.round(swing);
  sheet.taper(c, hip, -waist, waist, -1, -hem + Math.min(0, sway), hem + Math.max(0, sway));
  for (const k of [-0.5, 0.1, 0.6]) for (let y = hip + 4 + Math.abs(k) * 6; y < -1; y++) sheet.dot(Math.round(waist * k + ((hem - waist) * k * (y - hip)) / -hip), y, fold);
}

/*
 * The granny.
 * H h D  hair          S s d f  skin, light to dark    p      her cheeks
 * g      the frames    w k L    her eyes and the light on them, which the glass makes enormous
 * V v q Q the shawl    P r      the dress under it     G e    a pin, an earring
 */
const GRANNY_HEAD = `
  ....HHhh.........
  ...HhhhhD........
  ...HhDDhD........
  ....DhhDDh.......
  ..HHHhhhhhhhh....
  .HHhhhhhhhhhhhh..
  .HhhhDDDhhhhhhhD.
  HhhDDhhhDDDDhhhD.
  hhDhggggDhggggDD.
  hDhgLwwwgswwwwg..
  hDhgwwkkgSwwkkg..
  .DhgwwkkggwwkkgS.
  .eSsgwwwgSswwwgSn
  ..dSSgggSSSgggSnn
  ..dSpppSdSSSSSnnn
  ...dSppSSSmmmmSd.
  ....dsSSdSSSSs...
  .....ddsssSSs....`;
const GRANNY_OPEN: Record<1 | 2, string> = {
  1: `
  ...dSppSSmMMMmSd.
  ....dsSSdsTTs....
  .....ddsssSSs....`,
  2: `
  ...dSppSSmEEMmSd.
  ....dsSSdMMMMs...
  .....ddsssTTs....`
};
const GRANNY_TRUNK = `
  .....VVVvvvvS....
  ...VVVvvvvvvqvv..
  ..VVvvvvvvvvqvvv.
  .VVvvvvvvvvqGvvvq
  .VvvvvVvvvqPPqvvq
  VVvvVvvvvqPPrrqvq
  VvvVvvvvvqPPrrqvq
  VvvvvvvvqPPrrrqqQ
  VvvvvvvqqPPrrrrqQ
  VvvvvvqqPPPrrrr..
  qVqVqVqPPPPrrrr..
  Q.Q.Q.PPPPPrrrr..
  ......PPPPPrrrr..`;
const GRANNY_PAINT = paints({
  H: '#fffdf4', h: '#dcd5d6', D: '#a397ad', S: '#f6d3b6', s: '#e6b797', d: '#c48f7a', f: '#9d6a66', n: '#ffe6cc', p: '#eba896', g: '#3a2b46', w: '#fffdf6', k: '#241a30', L: '#cfe6ee', m: '#8d4a4c', M: '#5c1828', T: '#d66262', E: '#faf4e8',
  V: '#a893c9', v: '#7f69a6', q: '#5a4783', Q: '#42335f', P: '#54436f', r: '#3c2f54', G: '#f0c45a', e: '#f0c45a'
});
const GRANNY_SLEEVE = ramp('#5a4a78', '#42355c');
const OLD_SKIN = ramp('#ecc4a8', '#cf9c80');
const BLACK = ramp('#33283a');

/** A small hand: shut round something, flat on a table, or with a finger up to make a point. */
export function hand(sheet: Sheet, skin: Ramp, x: number, y: number, how: 'fist' | 'flat' | 'point'): void {
  const [hx, hy] = [Math.round(x), Math.round(y)];
  sheet.next();
  if (how === 'flat') {
    sheet.box(hx - 1, hy - 1, 4, 2, skin);
    sheet.dot(hx + 3, hy, skin[1]);
    sheet.dot(hx + 1, hy - 1, skin[0]);
    return;
  }
  sheet.box(hx - 1, hy - 1, 3, 3, skin);
  if (how === 'point') sheet.box(hx + 1, hy - 4, 1, 3, skin[0]);
}

/** Four holes, which is two and two. */
const BUTTON = `
  .RRRr.
  RkrkrD
  RrrrrD
  rkrkrD
  .rDDD.`;
const BUTTON_PAINT = paints({ R: '#ff8a6c', r: '#d8443a', D: '#8f2438', k: '#3a1420' });

/** `baton` is where her hand is, from her shoulder, when there is a tile in it and somebody to keep in time; or the button, that is to be one. */
export function granny(m: Moment, baton?: Point, button = false): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? 0 : -14;
  if (!m.sitting) gown(sheet, ramp('#42355c', '#33283a'), rgb('#33283a'), m.phase, hip - 2, 6, 8, BLACK);
  const up = hip - 12;
  const down = !m.sitting && !m.talking && m.arms === 'down';
  // The far hand keeps her tiles where nobody can see them.
  if (m.arms === 'up') {
    arm(sheet, GRANNY_SLEEVE, 4, [5, up + 3], [8, up - 3], [8, up - 9]);
    hand(sheet, OLD_SKIN, 8, up - 11, 'fist');
  } else if (!down) {
    arm(sheet, GRANNY_SLEEVE, 4, [5, up + 4], [7, up + 7], [10, up + 6]);
    hand(sheet, OLD_SKIN, 11, up + 6, 'fist');
  }
  draw(sheet, GRANNY_PAINT, rowsOf(GRANNY_TRUNK), -9, up - m.breath);
  const rows = rowsOf(GRANNY_HEAD);
  if (m.mouth) rows.splice(-3, 3, ...rowsOf(GRANNY_OPEN[m.mouth]));
  if (m.blink) for (const j of [9, 10, 11, 12]) rows[j] = rows[j].replace(/[wkL]/g, j === 11 ? 'd' : 'S');
  draw(sheet, GRANNY_PAINT, rows, -6, up - rows.length + 2 - m.breath);
  if (baton) {
    const [x, y] = [baton[0], up + baton[1]];
    arm(sheet, GRANNY_SLEEVE, 4, [-2, up + 5], [5, up + 6], [x - 1, y + 1]);
    sheet.next();
    if (button) draw(sheet, BUTTON_PAINT, rowsOf(BUTTON), x - 1, y - 6);
    else {
      sheet.box(x, y - 5, 4, 7, rgb('#fbf4e0'));
      sheet.box(x + 3, y - 5, 1, 7, rgb('#cdbf9f'));
      sheet.box(x, y - 2, 4, 1, rgb('#8a6a58'));
      for (const [dx, dy] of [[0, -5], [2, -3], [0, -1], [2, 1]]) sheet.dot(x + dx, y + dy, rgb('#3a2b34'));
    }
    hand(sheet, OLD_SKIN, x, y + 1, 'fist');
  } else if (m.arms === 'up') {
    arm(sheet, GRANNY_SLEEVE, 4, [-3, up + 3], [-8, up - 2], [-8, up - 8]);
    hand(sheet, OLD_SKIN, -8, up - 10, 'fist');
  } else if (m.talking) {
    arm(sheet, GRANNY_SLEEVE, 4, [-2, up + 5], [4, up + 9], [11, up + 5 - m.lift]);
    hand(sheet, OLD_SKIN, 13, up + 3 - m.lift, 'point');
  } else {
    arm(sheet, GRANNY_SLEEVE, 4, [-2, up + 5], [1, up + 8], down ? [2, up + 9] : [5, up + 6]);
    hand(sheet, OLD_SKIN, down ? 4 : 7, down ? up + 9 : up + 6, 'flat');
  }
  return sheet.finish();
}

/*
 * The lawyer.
 * H h D  hair, oiled flat     S s d  skin      b g w k  brows, glasses, eyes
 * K c C j his suit            W v    his shirt R r      his tie
 */
const LAWYER_HEAD = `
  ....hhhhhh......
  ..hhHHHhshh.....
  .hhHHhhDsDhD....
  .hhhhhhDSSDhD...
  hhDDDhDSSSSDD...
  hDdSDDSSSSSS....
  .dSSbbbSSbbS....
  .dSbSSSSSSSSb...
  SdgggggggggggS..
  dSSgwkgSSgwkgn..
  .dSgwkgSSgwkgnn.
  .dSSggSSSSggSnnn
  .dSSSSdSSSSSSnnn
  ..dSSdSSSSSS.nd.
  ..dsSSSmmmmS....
  ...dsSSSSSs.....
  ....dsSSSs......
  .....dssd.......`;
const LAWYER_OPEN: Record<1 | 2, string> = {
  1: `
  ..dsSSMMMMMS....
  ...dsSSTTTs.....
  ....dsSSSs......
  .....dssd.......`,
  2: `
  ..dsSSEEEEES....
  ...dsSMMMMM.....
  ....dsMTTMs.....
  .....dssd.......`
};
const LAWYER_TRUNK = `
  .....dsSd.....
  ....WdsSsW....
  ..KKWWsSWWcC..
  .KKccWWRWWccC.
  KKcccCWRrcKccC
  KccccKCRrCKccC
  KcccccKRrKcccj
  KccccccRrccccj
  KcccccCRrCcccj
  Kccccccrcccccj
  KccccccCccWccj
  KcccccCCcccccj
  Kccccccjcccccj
  Kccccccjcccccj`;
const LAWYER_PAINT = paints({
  H: '#6f6a86', h: '#33283a', D: '#1c1524', S: '#f0cdb2', s: '#dcae92', d: '#b98474', n: '#ffe3cb', b: '#2a1f30', g: '#4a4358', w: '#fffdf6', k: '#241a30', m: '#8a5250', M: '#5c1828', T: '#d06a68', E: '#faf4e8',
  K: '#6d7593', c: '#434a63', C: '#2e3349', j: '#22253a', W: '#f8f4ea', v: '#c9c2cf', R: '#c4485a', r: '#8a2f42'
});
const SUIT = ramp('#434a63', '#2e3349');
const SUIT_FAR = ramp('#2e3349');
const CUFF = rgb('#f8f4ea');

export function lawyer(m: Moment): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? -2 : legs(sheet, SUIT, SUIT_FAR, BLACK, m.phase, 17, 4);
  // On the floor there is no height for the whole of him, so his jacket has ridden up as he sat down.
  const trunk = m.sitting ? rowsOf(LAWYER_TRUNK).slice(0, 10) : rowsOf(LAWYER_TRUNK);
  const up = hip + 1 - trunk.length;
  if (m.sitting) {
    // The far knee up, for his drink to stand on.
    sheet.limb(4, SUIT_FAR, 3, hip, 9, hip - 5, 12, hip - 1);
    sheet.next();
    sheet.box(11, 0, 6, 1, BLACK);
    sheet.box(11, -1, 4, 1, BLACK);
    sheet.box(11, -2, 3, 1, rgb('#c4485a'));
  }
  const swing = m.phase === null ? 0 : Math.sin((m.phase / 8) * Math.PI);
  const down = !m.sitting && !m.talking && m.arms === 'down';
  const both = (side: 1 | -1) => {
    const x = side > 0 ? 4 : -5;
    const c = side > 0 ? SUIT_FAR : SUIT;
    const at = (elbow: Point, to: Point, how: 'fist' | 'flat' | 'point', way: 'up' | 'along' | 'down') => {
      const [hx, hy] = [x + to[0], up + to[1]];
      arm(sheet, c, 4, [x, up + 5], [x + elbow[0], up + elbow[1]], [hx, hy]);
      // An inch of cuff, no more.
      sheet.next();
      if (way === 'along') sheet.box(hx + 1, hy - 1, 1, 3, CUFF);
      else sheet.box(hx - 1, hy + (way === 'up' ? -1 : 1), 3, 1, CUFF);
      hand(sheet, OLD_SKIN, hx + (way === 'along' ? 3 : 0), hy + (way === 'up' ? -3 : way === 'down' ? 3 : 0), how);
    };
    if (m.sitting && side > 0) {
      sheet.next();
      sheet.box(x + 8, up - 2, 4, 5, rgb('#d98f3c'));
      sheet.box(x + 8, up - 3, 1, 5, rgb('#ffffff'));
      sheet.box(x + 11, up - 3, 1, 5, rgb('#a8bcc4'));
      sheet.box(x + 9, up - 1, 1, 3, rgb('#f3c06a'));
      at([3, 7], [6, 3], 'fist', 'along');
    } else if (m.arms === 'up') at([side * 5, 1], [side * 4, -5], 'fist', 'up');
    else if (down) at([side * 1.5 - side * swing * 2, 10], [side - side * swing * 5, 13], 'fist', 'down');
    else if (side < 0 && m.talking) at(m.sitting ? [5, 8] : [5, 9], m.sitting ? [12, 7 - m.lift] : [15, 5 - m.lift], 'point', 'up');
    else if (side < 0) at(m.sitting ? [0, 7] : [1, 9], m.sitting ? [5, 7] : [8, 7], 'flat', 'along');
    else at([3, 8], [6, 7], 'fist', 'along');
  };
  both(1);
  draw(sheet, LAWYER_PAINT, trunk, -7, up);
  const rows = rowsOf(LAWYER_HEAD);
  if (m.mouth) rows.splice(-4, 4, ...rowsOf(LAWYER_OPEN[m.mouth]));
  if (m.blink) for (const j of [9, 10]) rows[j] = rows[j].replace(/[wk]/g, j === 10 ? 'd' : 'S');
  // He keeps his head down, in both senses.
  draw(sheet, LAWYER_PAINT, rows, m.sitting ? -5 : -6, up - rows.length + (m.sitting ? 4 : 2) - (m.sitting ? 0 : m.breath));
  if (m.sitting) {
    // The near leg folded in front, with a document on it.
    sheet.limb(4, SUIT, -3, hip, 7, hip - 1);
    sheet.limb(4, SUIT, 6, hip, 0, -1);
    sheet.next();
    sheet.box(-5, -1, 5, 2, BLACK);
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
  ..c.c.c.....HHHHHHh.........
  .cCcCcCc..HHHHhhhhhhD.......
  cCCCCCCCcHHhhDDDhhhhhD......
  cC.C.C.CcHhDhhhhDDhhhD......
  .cCCCCCChHDhHHHhhhDhhhD.....
  .cC.C.CcHhDhHhhDhhDhhhD.....
  ..cCCCCcHhDhhDDhhhDhhDE.....
  ..cC.CCcHhhDhhhhhDhhhDE.....
  ...cCCCcHhhhDDDDDhhhDE......
  ...HHHHHhhhhhhhhhhDDDhhh....
  .HHhhhhhDDDDhhhhhhhhhhhhhD..
  .HhhhDDDhhhhDDDDhhhDDDhhhhD.
  HhhDDhhhhDDDSSSSSDDSSSDDhhD.
  HhDhhhDDdSSSSSSSSSSSSSSSDhE.
  hhDhhDddSSSSSSSSSSSSSSSSdhE.
  hDhhDdsSSbbbSSSSSSSSbbbSdE..
  hDhDdssSSSbbbbSSSSbbbbSSs...
  .DhDdssSSSSSSbSSSSbSSSSSs...
  .EhddssSSgggggggSSggggggs...
  ..hfdssSgLlllllgSSgllllLgn..
  ..EddssSgwwwkkwgggwwkkwgnn..
  ...PdssSSgwwkkgSSSgwkkwgnnn.
  ...PddssSSgggggSSSSggggSnnnn
  ....fddsssSSffSSSSdSSfSSnnnn
  ....fdddssSSSSSSSdSSSSSSnnnd
  .....fddsssSSSSSdSSSSddddd..
  .....fdddssSSSSdSSSSSSSSSd..
  ......fddsssSSSdSmmmmmmmd...
  ......ffdddsssSSmdSSSSSSm...
  .......ffddsssSSSSdddddS....
  ........ffddsssSSSSSSSs.....
  .........fffdddsssssssd.....
  ..........dfffddddddd.......`;
const AVIA_OPEN: Record<1 | 2, string> = {
  1: `
  ......fddsssSSSdSmmmmmmmd...
  ......ffdddsssSSmMMMMMMm....
  .......ffddsssSSSmTTTmSS....
  ........ffddsssSSSSSSSs.....
  .........fffdddsssssssd.....
  ..........dfffddddddd.......`,
  2: `
  ......fddsssSSSdmmmmmmmmd...
  ......ffdddsssSSmttttttm....
  .......ffddsssSSmMMMMMMm....
  ........ffddsssSSmTTTTmS....
  .........fffdddsssmmmssd....
  ..........dfffddddddd.......`
};
const AVIA_TRUNK = `
  ..............wWWWWWWv............
  .............wWvWvWvWwv...........
  .............WWwWwWwWWv...........
  ...........qKWWWWGGWWWvq..........
  .......KKKKqqwWWGRRGWWvqqqQQ......
  .....KKqqqqqqwWGRRRRGWvqqqqqqQQ...
  ...KKqqqqqqqqqwWGRRGWvqqqqqqqqqQ..
  ..KKqqqqqqqqqqwWWGGWWvqqqqqqqqqqQ.
  .KKqqqqqqqqqqqqwWvWWvqqqqqqqqqqqQQ
  .KqqqqqqqqqqqqqwWWvWvqqqqqqqqqqqQQ
  .KqqqqqqqqqqKqqqwWWvqqqqqKqqqqqqQj
  .KqqqqqqqqqqqKqqwvWvqqqqKqqqqqqqQj
  .KqqqqqqqqqqqqKqwWvqqqqKqqqqqqqQQj
  ..KqqqqqqqqqqqqQqWvqqqQqqqqqqqqQj.
  ..KqqqqqqqqqqqqQqwqqqqQqqqqqqqQQj.
  ...KqqqqqqqqqqqQqGqqqqQqqqqqqQQj..
  ...KKqqqqqqqqqQqqqqqqqqQqqqqqQQj..
  ....KqqqqqqqqqQqqGqqqqqQqqqqQQj...
  ....KqqqqqqqqqQqqqqqqqqQqqqqQQj...
  ....KqqqqqqqqqQqqGqqqqqQqqqqQQj...
  ....KqqqqqqqqqQqqqqqqqqQqqqqQQj...
  ....KqqqqqqqqqQqqGqqqqqQqqqqQQj...`;
export const AVIA_PAINT = paints({
  H: '#fffcf2', h: '#ded6dc', D: '#ab9fb8', E: '#7a6c8c', S: '#f3ceb2', s: '#e2b195', d: '#c48c7c', f: '#94626a', n: '#ffe2c8', b: '#6f5f80', l: '#c79684', g: '#d9a83e', L: '#fff6d8', w: '#fdfaf0', k: '#2a1c36', m: '#9c3a48', M: '#54142a', T: '#cf6068', t: '#f6efe2', P: '#fff8ea',
  c: '#5c2a26', C: '#a4553a', K: '#6a567c', q: '#3d3048', Q: '#2a2036', j: '#1c1526', W: '#fbf6fb', v: '#a494b8', G: '#f0c45a', R: '#d8455a'
});
const GOWN = ramp('#3d3048', '#2a2036');
const GOWN_FAR = ramp('#2a2036');
const LACE = ramp('#d9cfe0', '#a494b8');
const SILVER = ramp('#c4cdd3', '#7f8a96');

/** A hand half as big again, shut round the handle of something. */
const FIST = `
  .SSSS.
  SSSSsd
  dddSsd
  SSSSsd
  .dddd.`;

export function avia(m: Moment): Picture {
  const sheet = new Sheet(m.face, 132, 104);
  const hip = m.sitting ? 0 : -26;
  if (!m.sitting) gown(sheet, GOWN, AVIA_PAINT.j, m.phase, hip - 1, 13, 19, BLACK);
  const up = hip - 21 - m.breath;
  const y = up + 4 - m.lift;
  if (m.arms === 'up') {
    arm(sheet, GOWN_FAR, 7, [12, up + 7], [20, up], [19, up - 12]);
    draw(sheet, AVIA_PAINT, rowsOf(FIST), 16, up - 19);
  } else if (m.arms === 'hold' || m.talking) {
    // The ladle, which points at whoever has not finished.
    sheet.limb(2, SILVER, 25, y + 5, 31, y - 6, 38, y - 14);
    sheet.next();
    sheet.box(36, y - 15, 11, 1, SILVER[0]);
    sheet.box(36, y - 14, 11, 3, SILVER);
    sheet.box(37, y - 11, 9, 1, SILVER);
    sheet.box(39, y - 10, 5, 1, SILVER);
    arm(sheet, GOWN_FAR, 7, [12, up + 8], [16, up + 17], [22, y + 6]);
    sheet.limb(7, LACE, 21, y + 6, 22, y + 5);
    draw(sheet, AVIA_PAINT, rowsOf(FIST), 23, y);
  } else {
    arm(sheet, GOWN_FAR, 7, [12, up + 8], [16, up + 16], [15, up + 21]);
  }
  draw(sheet, AVIA_PAINT, rowsOf(AVIA_TRUNK), -17, up);
  const rows = rowsOf(AVIA_HEAD);
  if (m.mouth) rows.splice(-6, 6, ...rowsOf(AVIA_OPEN[m.mouth]));
  if (m.blink) for (const j of [20, 21]) rows[j] = rows[j].replace(/[wk]/g, j === 20 ? 'l' : 'S');
  draw(sheet, AVIA_PAINT, rows, -11, up - rows.length + 3);
  if (m.arms === 'up') {
    arm(sheet, GOWN, 8, [-11, up + 7], [-20, up], [-18, up - 12]);
    draw(sheet, AVIA_PAINT, rowsOf(FIST), -21, up - 19);
  } else {
    arm(sheet, GOWN, 8, [-11, up + 8], [-13, up + 16], [-3, up + 15]);
    sheet.limb(8, LACE, -1, up + 15, 0, up + 15);
    draw(sheet, AVIA_PAINT, rowsOf(FIST), 3, up + 13);
  }
  return sheet.finish();
}

/*
 * Ferran, all of one pale colour.
 * H h D  hair and beard     S s d f  skin     b k  brows and eyes     m M  his mouth
 * K c C j his coat          V v q    his waistcoat                    W w  his shirt and cravat    G  a watch chain
 */
const FERRAN_HEAD = `
  .......HHHHHhh...........
  .....HHHHhhhhhhhh........
  ...HHHhhhhDDDDhhhhh......
  ..HHhhhDDDhhhhDDhhhD.....
  ..HhhDDhhhhhDDSSDDhhD....
  .HhhDhhhhDDDSSSSSSDhhD...
  .HhDhhhDDsSSSSSSSSSDhD...
  .hhDhhDssSSSSSSSSSSSDD...
  .hDhhDdsSSSSSSSSSSSSs....
  .hDhhDdsSSSSSbbSSbbSs....
  .DhhDddsSSbbbSSSSSSbbs...
  ..hhDdssSbSSSSSSSSSSSs...
  ..hDDdsSSffffSSSSSffffs..
  ..DhDdsSfwwkkfSSSfwkkfS..
  ...hDdsSSwwkkSSSSSwkkSSS.
  ...hhddssfffSSSSSSfffSSS.
  ...DhddssfssssdssssfssnnN
  ...hhDdddsssssdSSSSSSSnnn
  ...hhDdddfsssdsSSSSdddnn.
  ...DhhDdffssHHHHsdHHHHs..
  ....hhDddfHHHhhhHHhhhhhH.
  ....hhhDdHHhhhDDhhhDDhhhH
  ....DhhDhHhhDhmmmmmmmDhhH
  ....DhhhhhhDhhhHHHHhhDhhh
  .....hhDhhhDhhHHHhhhDhhhD
  .....DhhDhhhDhHhhhhDhhhD.
  ......DhhDhhDhHhhhDhhhD..
  .......DhhDhDhHhhDhhhD...
  ........DDhhDhhhhDhhD....
  ..........DhhhhhhhhD.....
  ...........DDhhhhDD......
  .............DDDD........`;
const FERRAN_OPEN: Record<1 | 2, string> = {
  1: `
  ....DhhDhHhhDhMMMMMMMDhhH
  ....DhhhhhhDhhhMMMMhhDhhh`,
  2: `
  ....DhhDhHhhDMMMMMMMMDhhH
  ....DhhhhhhDhhMMMMMMhDhhh
  .....hhDhhhDhhHMMMhhDhhhD`
};
const FERRAN_TRUNK = `
  .........KKqWWWWWqKK......
  ......KKKcqWWwWWqcKKKc....
  ....KKcccKqWwWWWqKcccCC...
  ...KKccccKVqWWWqvKccccCC..
  ..KKcccccKVVqWqvvKcccccCj.
  ..KccccccKVVVqvvvKcccccCj.
  ..KccccccKVVGvvvqKcccccCj.
  ..KcccccccKVvvvvqKcccccCj.
  ..KcccccccKVGvvvqKcccccCj.
  ..KcccccccKVvvvqKccccccCj.
  ..KccccccccKGvvqKccccccCj.
  ..KccccccccKvvvqKccccccCj.
  ..KcccccccGGGvvqKccccccCj.
  ..KccccccGcKvGqKcccccccCj.
  ..KcccccccGKvvqKcccccccCj.
  ...KccccccccKvqKccccccCj..
  ...KccccccccKvqKccccccCj..
  ...KccccccccKqKcccccccCj..
  ...KccccccccKqKcccccccCj..
  ...KccccccccKqKcccccccCj..`;
export const FERRAN_PAINT = paints({
  H: '#ffffff', h: '#dcf3f5', D: '#96c4d2', S: '#b9dde4', s: '#98c6d4', d: '#78a9be', f: '#5a88a8', n: '#dcf5f5', N: '#8fbccc', b: '#3f6c92', w: '#ffffff', k: '#22406a', m: '#4a7898', M: '#33587a',
  K: '#c8e6ea', c: '#8ebccb', C: '#74a5b8', j: '#5a8aa4', V: '#e4f7f5', v: '#b9dfe0', q: '#8dbcc6', W: '#ffffff', G: '#f3f8d8'
});
const COAT: Ramp = [rgb('#c8e6ea'), rgb('#8ebccb'), rgb('#6797b0')];
const COAT_FAR: Ramp = [rgb('#8ebccb'), rgb('#74a5b8'), rgb('#5a8aa4')];
const PEWTER: Ramp = [rgb('#ffffff'), rgb('#d3edf0'), rgb('#8fbccc')];
const RIM: Paint = [176, 236, 244];

export function ferran(m: Moment): Picture {
  const sheet = new Sheet(m.face, 132, 104);
  const hip = m.sitting ? 0 : -22;
  const up = hip - 20 - m.breath;
  const raised = m.arms === 'hold' || m.talking;
  const y = up + 9 - m.lift;
  if (raised) {
    // A spoon, held ready these hundred years.
    sheet.limb(2, PEWTER, 20, y + 6, 21, y - 7);
    sheet.next();
    sheet.box(20, y - 14, 4, 1, PEWTER);
    sheet.box(19, y - 13, 6, 5, PEWTER);
    sheet.box(20, y - 8, 4, 1, PEWTER);
    arm(sheet, COAT_FAR, 6, [8, up + 6], [13, up + 15], [18, y + 5]);
    sheet.limb(6, PEWTER, 17, y + 4, 18, y + 3);
    draw(sheet, FERRAN_PAINT, rowsOf(FIST), 18, y - 1);
  } else arm(sheet, COAT_FAR, 6, [8, up + 6], [11, up + 14], [12, up + 20]);
  if (!m.sitting) {
    // There is less and less of him on the way down.
    const wave = m.phase === null ? 0 : Math.round(Math.sin((m.phase / 8) * Math.PI) * 2);
    sheet.next();
    sheet.taper(COAT, hip - 1, -11, 10, hip + 9, -6 + wave, 7 + wave);
    sheet.taper(COAT_FAR, hip + 8, -6 + wave, 7 + wave, hip + 17, -5 - wave, -1 - wave);
  }
  draw(sheet, FERRAN_PAINT, rowsOf(FERRAN_TRUNK), -14, up);
  const rows = rowsOf(FERRAN_HEAD);
  if (m.mouth) {
    const open = rowsOf(FERRAN_OPEN[m.mouth]);
    rows.splice(22, open.length, ...open);
  }
  if (m.blink) for (const j of [13, 14]) rows[j] = rows[j].replace(/[wk]/g, j === 14 ? 'f' : 'S');
  draw(sheet, FERRAN_PAINT, rows, -11, up - 25);
  // The other hand on his stomach, which has been empty just as long.
  arm(sheet, COAT, 6, [-8, up + 7], [-9, up + 15], [-1, up + 15]);
  sheet.limb(6, PEWTER, 0, up + 15, 1, up + 15);
  draw(sheet, FERRAN_PAINT, rowsOf(FIST), 3, up + 13);
  return shine(sheet, sheet.finish());
}

/** The dead are not drawn round in ink but in a cold blue, with a ring or two of light outside it. */
export function shine(sheet: Sheet, p: Picture): Picture {
  const { width: w, height: h } = p.canvas;
  const c = p.canvas.getContext('2d')!;
  const image = c.getImageData(0, 0, w, h);
  const far = new Uint8Array(w * h).fill(9);
  for (let i = 0; i < far.length; i++) if (sheet.color[i]) far[i] = 0;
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
export interface Winnings { jump: boolean; gold: boolean; boat: boolean }

/** Table four: the dominoes, and what everybody else used to own. */
export function dominoes(ctx: Ctx, x: number, y: number, won: Winnings | null = null): void {
  const stage = won ? 1 + (won.jump ? 8 : 0) + (won.gold ? 2 : 0) + (won.boat ? 4 : 0) : 0;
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
    if (won?.boat) picture(c, BOAT, { m: '#6a4030', w: '#fffaf0', W: '#d3c8ce', r: '#d8443a', R: '#f07a5e', b: '#3f7fa8', B: '#7fc0d8', d: '#2a5070', h: '#c98a4c', f: '#f0c04c' }, 30, -64 - up);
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
  // Steam, which goes by getting smaller.
  for (let i = 0; i < 4; i++) {
    const k = (clock * 0.3 + i / 4) % 1;
    const r = 7 * Math.sin(Math.min(1, k * 1.6 + 0.25) * Math.PI * 0.5) * (1 - k);
    if (r > 1) oval(ctx, 'rgba(255,238,220,0.34)', 388 + i * 9 + Math.sin(clock * 1.6 + i * 2 + k * 5) * 5, 198 - k * 60, r + 2, r + 1);
  }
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
  ...drawings(AVIA_PAINT, AVIA_HEAD, ...Object.values(AVIA_OPEN), AVIA_TRUNK, FIST), ...drawings(FERRAN_PAINT, FERRAN_HEAD, ...Object.values(FERRAN_OPEN), FERRAN_TRUNK, FIST)
];
