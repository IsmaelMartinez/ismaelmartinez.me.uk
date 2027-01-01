/**
 * Whoever has reached an age at which they are looked up to: the granny and the
 * lawyer in the pub, and Àvia Morag and her Ferran at the table on the hill. The
 * last two are half as big again as everybody else, and so have more drawn on
 * them. What is on their tables is here as well, since their hands are on it.
 */
import * as body from './body';
import { mat, type Mat, type Spot } from './body';
import { rgb, Sheet, stepAt, towards, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { glow, inked, oval, poly, slab, stroke, type Ctx } from './pixels';
import { words } from './brush';
import { picture, steam } from './tones';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

type Paints = Readonly<Record<string, Paint>>;
const paints = (c: Record<string, string>): Paints => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, rgb(v)]));

const OLD_SKIN = mat('#6b382c #ab6f60 #e6b596 #f8d8bc');
const LACE_CUFF = mat('#5a4a6a #a494b8 #e6dcec #fbf6fb');
export const LACE = LACE_CUFF;

/** A skirt to the ground that opens in folds on the way down, and the toes of two boots under it. */
export function gown(sheet: Sheet, m: Mat, phase: number | null, hip: number, waist: number, hem: number, leather: Mat): void {
  const swing = phase === null ? 0 : Math.sin((phase / 8) * Math.PI);
  for (const s of [1, -1]) {
    const rise = phase !== null && s * Math.cos((phase / 8) * Math.PI) > 0.5 ? 1 : 0;
    body.shoe(sheet, 'small', s * hem * 0.36 + 1 + s * swing * hem * 0.36, -rise, leather, s > 0);
  }
  const [l, r] = [-hem - Math.max(0, -swing) * 1.6, hem + Math.max(0, swing) * 1.6];
  const skirt = body.paint(sheet, body.poly([-waist, hip], [waist + 1, hip], [r + 1, -2], [l, -2]), m, { dim: 0.25 });
  // Each fold is dark on the side that is away from the light, and what stands out beside it is lit.
  for (const [k, tone] of [[0.32, 1], [0.66, 1], [0.38, 3]] as const) body.line(sheet, m, tone, [-waist + waist * 2 * k, hip + 3], [l + (r - l) * k, -4], skirt);
}

/* Hands for the two who are half as big again: k line, d dark, s plain, l lit. The numbers are the pixel at the wrist. */
const BIG = {
  fist: [2, 3, rowsOf('..kkkk.. .klllsk. kllllssk klkskssk klssssdk .ksdddk. ..kkkk..')],
  open: [4, 8, rowsOf('.k.k.k... klklklk.. klklklk.k klklklklk klllllksk kllssssk. .klsssk.. ..ksddk.. ...kkk...')],
  flat: [2, 2, rowsOf('.kkkkkk.. kllllllsk klssssssk .kdkdkdk. ..k.k.k..')]
} as const;
export type BigName = keyof typeof BIG;
export function bigHand(sheet: Sheet, name: BigName, [x, y]: Spot, skin: Mat): void {
  const [ax, ay, rows] = BIG[name];
  body.stamp(sheet, rows, Math.round(x) - ax, Math.round(y) - ay, skin);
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
const GRANNY_PAINT = paints({
  H: '#fffdf4', h: '#dcd5d6', D: '#a397ad', S: '#f6d3b6', s: '#e6b797', d: '#c48f7a', f: '#9d6a66', n: '#ffe6cc', p: '#eba896', g: '#3a2b46', w: '#fffdf6', k: '#241a30', L: '#cfe6ee', m: '#8d4a4c', M: '#5c1828', T: '#d66262', E: '#faf4e8',
  V: '#a893c9', v: '#7f69a6', q: '#5a4783', Q: '#42335f', P: '#54436f', r: '#3c2f54', G: '#f0c45a', e: '#f0c45a'
});
const SHAWL = mat('#2a1f45 #5a4783 #7f69a6 #a893c9');
const BLOUSE = mat('#3a2038 #684062 #8c5a80 #ae789a');
const GRANNY_SLEEVE = mat('#251a38 #3f3260 #5f4e82 #8674aa');
const GRANNY_SKIRT = mat('#221830 #33284a #463960 #6e5f8c');
const BOOT = mat('#17101c #2a2034 #4c3c54 #6a5a72');
const GOLD = mat('#5a3a20 #a5702c #f0c45a #ffe08a');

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
  const hip = m.sitting ? 0 : -17;
  if (!m.sitting) gown(sheet, GRANNY_SKIRT, m.phase, hip - 1, 7, 10, BOOT);
  const up = hip - 12;
  const down = !m.sitting && !m.talking && m.arms === 'down';
  const reach = (near: boolean, elbow: Spot, wrist: Spot, grip?: body.HandName) =>
    body.arm(sheet, { shoulder: [near ? -5 : 5, up + 3], elbow, wrist, sleeve: GRANNY_SLEEVE, skin: OLD_SKIN, widths: [5, 4.4, 3.8], cuff: body.WHITE, grip, far: !near });
  const y = up - m.breath;
  body.neck(sheet, [1, y - 2], OLD_SKIN);
  const on = body.torso(sheet, { top: [1, y], hem: [0, hip + 1], sh: 8, waist: 6.6, low: 7.6, hunch: 1.5 }, BLOUSE);
  body.line(sheet, BLOUSE, 1, [2, y + 4], [1, hip - 1], on);
  // Her shawl, over the shoulders and down the back, with a fringe to it.
  const back = body.paint(sheet, body.poly([-3, y], [-6, y], [-10, y + 5], [-10, hip - 3], [-6, hip - 1], [-1, y + 7], [0, y + 1]), SHAWL, { onto: true });
  body.line(sheet, SHAWL, 1, [-5, y + 2], [-7, hip - 4], back);
  body.paint(sheet, body.poly([3, y], [7, y + 1], [9, y + 4], [8, y + 7], [4, y + 6], [2, y + 3]), SHAWL, { onto: true });
  body.dots(sheet, GOLD, 2, [[2, y + 4], [3, y + 4], [2, y + 5]]);
  body.dots(sheet, GOLD, 3, [[2, y + 3]]);
  // The far hand keeps her tiles where nobody can see them.
  if (m.arms === 'up') reach(false, [11, up - 1], [12, up - 10], 'open');
  else if (!down) reach(false, [8, up + 8], [12, up + 7], 'fist');
  const rows = rowsOf(GRANNY_HEAD);
  if (m.mouth) rows.splice(-3, 3, ...rowsOf(GRANNY_OPEN[m.mouth]));
  if (m.blink) for (const j of [9, 10, 11, 12]) rows[j] = rows[j].replace(/[wkL]/g, j === 11 ? 'd' : 'S');
  draw(sheet, GRANNY_PAINT, rows, -6, up - rows.length + 2 - m.breath);
  if (baton) {
    const [x, by] = [baton[0], up + baton[1]];
    // Up high, her elbow goes well out, or her arm is across her own glasses.
    reach(true, by < up - 5 ? [Math.max(13, x + 3), up + 5] : [0, up + 9], [x + 1, by + 2]);
    sheet.next();
    if (button) draw(sheet, BUTTON_PAINT, rowsOf(BUTTON), x - 1, by - 6);
    else {
      sheet.box(x, by - 5, 4, 7, rgb('#fbf4e0'));
      sheet.box(x + 3, by - 5, 1, 7, rgb('#cdbf9f'));
      sheet.box(x, by - 2, 4, 1, rgb('#8a6a58'));
      for (const [dx, dy] of [[0, -5], [2, -3], [0, -1], [2, 1]]) sheet.dot(x + dx, by + dy, rgb('#3a2b34'));
    }
    body.hand(sheet, 'fist', [x + 1, by + 2], OLD_SKIN);
  } else if (m.arms === 'up') reach(true, [-11, up], [-10, up - 10], 'open');
  else if (m.talking) reach(true, [1, up + 9], [11, up + 4 - m.lift], 'finger');
  else if (down) reach(true, [-8, up + 8], [-4, up + 11], 'hang');
  else reach(true, [-4, up + 9], [6, up + 8], 'flat');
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
const LAWYER_PAINT = paints({
  H: '#6f6a86', h: '#33283a', D: '#1c1524', S: '#f0cdb2', s: '#dcae92', d: '#b98474', n: '#ffe3cb', b: '#2a1f30', g: '#4a4358', w: '#fffdf6', k: '#241a30', m: '#8a5250', M: '#5c1828', T: '#d06a68', E: '#faf4e8',
  K: '#6d7593', c: '#434a63', C: '#2e3349', j: '#22253a', W: '#f8f4ea', v: '#c9c2cf', R: '#c4485a', r: '#8a2f42'
});
const SUIT = mat('#161a2e #282c46 #434a66 #6d7593');
/* The same cloth, sat in for longer, so that his legs are not lost under his jacket. */
const TROUSERS = mat('#1b1f36 #3b4262 #5c6588 #8a93b4');
const OXFORD = mat('#0e0a12 #1c1524 #33283e #5a4a64');
const TIE = mat('#4a1826 #8a2f42 #c4485a #e07080');

export function lawyer(m: Moment): Picture {
  const sheet = new Sheet(m.face);
  const walking = !m.sitting && m.phase !== null;
  const foot = (u: number, stand: number) => (walking ? stepAt(u, 5, 3) : { x: stand, up: 0, as: 'flat' as const });
  const u = walking ? m.phase! / 16 : 0;
  const [near, far] = [foot(u, -4.5), foot(u + 0.5, 5)];
  const hip = m.sitting ? -2 : -24 + (walking ? Math.round(Math.abs(near.x - far.x) / 8) : 0);
  // On the floor there is no height for the whole of him, so his jacket has ridden up as he sat down.
  const up = m.sitting ? -11 : hip - 13 - m.breath;
  // Each arm with the other leg.
  const swing = walking ? -Math.cos((m.phase! / 8) * Math.PI) : 0;
  const down = !m.sitting && !m.talking && m.arms === 'down';
  const both = (side: 1 | -1) => {
    const x = side > 0 ? 5 : -5;
    const at = (elbow: Spot, wrist: Spot, grip: body.HandName) =>
      // An inch of cuff, no more.
      body.arm(sheet, { shoulder: [x, up + 3], elbow: [x + elbow[0], up + elbow[1]], wrist: [x + wrist[0], up + wrist[1]], sleeve: SUIT, skin: OLD_SKIN, widths: [5.4, 4.6, 4], cuff: body.WHITE, grip, far: side > 0 });
    if (m.sitting && side > 0) {
      sheet.next();
      sheet.box(x + 9, up - 5, 4, 5, rgb('#d98f3c'));
      sheet.box(x + 9, up - 6, 1, 6, rgb('#ffffff'));
      sheet.box(x + 12, up - 6, 1, 6, rgb('#a8bcc4'));
      sheet.box(x + 10, up - 4, 1, 3, rgb('#f3c06a'));
      at([5, 7], [9, 0], 'fist');
    } else if (m.arms === 'up') at([side * 6, 1], [side * 6, -8], 'open');
    else if (down) at([side * 1.5 - side * swing * 2 - 1, 10], [side * 0.5 - side * swing * 6, 17], 'hang');
    else if (side < 0 && m.talking) at(m.sitting ? [3, 8] : [4, 10], m.sitting ? [16, 7 - m.lift] : [15, 3 - m.lift], m.sitting ? 'palm' : 'finger');
    else if (side < 0) at(m.sitting ? [-1, 8] : [-2, 10], m.sitting ? [7, 7] : [8, 9], 'flat');
    else at([4, 9], [8, 7], 'fist');
  };
  // Behind him, unless it is held out in front. On the floor it is behind the knee that his drink is on.
  const behind = down || m.arms === 'up' || m.sitting;
  if (behind) both(1);
  if (m.sitting) {
    // The far knee up, for his drink to stand on.
    body.leg(sheet, { hip: [4, hip - 1], knee: [14.5, hip - 7], ankle: [18.5, -3], cloth: TROUSERS, widths: [5.6, 5.4, 4] });
    sheet.piece();
    sheet.box(17, -4, 4, 2, TIE[2]);
    body.shoe(sheet, 'flat', 19, 0, OXFORD);
    // His fingers round the glass.
    sheet.next();
    sheet.box(15, up - 2, 5, 3, OLD_SKIN[3]);
    sheet.box(15, up, 5, 1, OLD_SKIN[2]);
  } else {
    body.neck(sheet, [0, up - 2], OLD_SKIN);
    for (const [hx, f, dark] of [[2.5, far, true], [-2.5, near, false]] as const) {
      const ankle: Spot = [f.x, -2 - f.up];
      body.leg(sheet, { hip: [hx, hip], knee: [(hx + ankle[0]) / 2 + 0.6, (hip + ankle[1]) / 2], ankle, cloth: TROUSERS, widths: [6, 5, 4], far: dark });
      body.shoe(sheet, f.as, f.x, -Math.round(f.up), OXFORD, dark);
    }
  }
  const t: body.Torso = { top: [0, up], hem: [0, m.sitting ? -4 : hip + 2], sh: 7.4, waist: 5.4, low: 6.4 };
  const coat = body.torso(sheet, t, SUIT);
  body.front(sheet, coat, t, body.WHITE, { fx: 1, top: 2.6, low: 0.5, bottom: up + 9, lapel: SUIT });
  body.paint(sheet, body.poly([0, up + 1], [2, up + 1], [2.4, up + 8], [1, up + 9], [-0.4, up + 8]), TIE, { patch: true, flat: 2 });
  body.dots(sheet, TIE, 1, [[1, up + 3], [1, up + 4], [1, up + 5], [1, up + 6], [1, up + 7]]);
  body.dots(sheet, SUIT, 3, [[1, up + 11]]);
  body.collar(sheet, [0, up], body.WHITE);
  if (!behind) both(1);
  const rows = rowsOf(LAWYER_HEAD);
  if (m.mouth) rows.splice(-4, 4, ...rowsOf(LAWYER_OPEN[m.mouth]));
  if (m.blink) for (const j of [9, 10]) rows[j] = rows[j].replace(/[wk]/g, j === 10 ? 'd' : 'S');
  // He keeps his head down, in both senses.
  draw(sheet, LAWYER_PAINT, rows, m.sitting ? -5 : -6, up - rows.length + (m.sitting ? 4 : 2));
  if (m.sitting) {
    // The near leg folded in front, knee out and foot tucked across, with a document on it.
    const folded = body.paint(sheet, body.poly([-11, -2], [-8, -5], [-5, -5], [0, -2], [8, -2], [8, 2], [-9, 2]), TROUSERS, { lying: true, onto: true });
    // Where the shin lies across the thigh.
    body.line(sheet, TROUSERS, 0, [-8, -2], [-2, -1], folded);
    body.line(sheet, TROUSERS, 0, [-2, -1], [7, -1], folded);
    sheet.piece();
    sheet.box(8, -1, 2, 2, TIE[2]);
    body.shoe(sheet, 'flat', 11, 1, OXFORD);
    sheet.next();
    sheet.box(-1, hip - 2, 8, 2, body.WHITE[3]);
    sheet.box(0, hip - 1, 6, 1, body.WHITE[1]);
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
export const AVIA_PAINT = paints({
  H: '#fffcf2', h: '#ded6dc', D: '#ab9fb8', E: '#7a6c8c', S: '#f3ceb2', s: '#e2b195', d: '#c48c7c', f: '#94626a', n: '#ffe2c8', b: '#6f5f80', l: '#c79684', g: '#d9a83e', L: '#fff6d8', w: '#fdfaf0', k: '#2a1c36', m: '#9c3a48', M: '#54142a', T: '#cf6068', t: '#f6efe2', P: '#fff8ea',
  c: '#5c2a26', C: '#a4553a', K: '#7d678f', q: '#4b3d5d', Q: '#30253f', j: '#1f172b', W: '#fbf6fb', v: '#a494b8', G: '#f0c45a', R: '#d8455a'
});
export const GOWN = mat('#1b1228 #30253f #4b3d5d #6c5880');
export const MORAG_SKIN = mat('#6b3a34 #b47a68 #ecc0a2 #fcdec4');
export const SILVER = mat('#45566a #7f8a96 #c4cdd3 #f4f8fa');
const BROTH = [rgb('#ffb45c'), rgb('#e08230')] as const;

export function avia(m: Moment): Picture {
  const sheet = new Sheet(m.face, 132, 104);
  const hip = m.sitting ? 0 : -27;
  if (!m.sitting) gown(sheet, GOWN, m.phase, hip - 1, 12, 19, OXFORD);
  const up = hip - 21 - m.breath;
  const y = up + 4 - m.lift;
  const reach = (near: boolean, elbow: Spot, wrist: Spot, grip: BigName) => {
    body.arm(sheet, { shoulder: [near ? -12 : 12, up + 7], elbow, wrist, sleeve: GOWN, skin: MORAG_SKIN, widths: near ? [10, 8.6, 7] : [9, 8, 6.6], cuff: LACE, far: !near });
    bigHand(sheet, grip, wrist, MORAG_SKIN);
  };
  body.neck(sheet, [0, up - 2], MORAG_SKIN);
  const t: body.Torso = { top: [0, up], hem: [0, hip + 2], sh: 17, waist: 12.5, low: 14 };
  const dress = body.torso(sheet, t, GOWN);
  // Pleats either side of the lace, and a band where there was once a waist.
  for (const x of [-9, -5, 6, 10]) body.line(sheet, GOWN, 1, [x, up + 8], [x * 0.85, hip - 1], dress);
  body.band(sheet, dress, up + 16, GOWN, 0);
  body.band(sheet, dress, up + 17, GOWN, 3);
  const yoke = body.paint(sheet, body.poly([-7, up], [8, up], [7, up + 5], [2, up + 13], [-1, up + 13], [-6, up + 5]), LACE, { dim: 0.25 });
  for (let j = 2; j < 11; j += 3) body.dots(sheet, LACE, 1, [[-3, up + j], [4, up + j]], yoke);
  body.paint(sheet, body.poly([-1, up + 2], [2, up + 2], [4, up + 5], [2, up + 8], [-1, up + 8], [-3, up + 5]), GOLD);
  body.paint(sheet, body.poly([-1, up + 4], [2, up + 4], [2, up + 6], [-1, up + 6]), TIE, { flat: 2, patch: true });
  if (m.arms === 'up') reach(false, [21, up + 2], [20, up - 13], 'fist');
  else if (m.arms === 'hold' || m.talking) {
    // The ladle, which points at whoever has not finished.
    reach(false, [17, up + 16], [25, y + 3], 'fist');
    sheet.next();
    // A hook to hang it by, a handle to one edge of the bowl, and what is in it.
    body.line(sheet, SILVER, 1, [21, y + 11], [23, y + 9]);
    body.paint(sheet, body.poly([23, y + 8], [25, y + 9], [35, y - 15], [33, y - 16]), SILVER);
    body.paint(sheet, body.poly([33, y - 15], [47, y - 15], [46, y - 12], [43, y - 9], [37, y - 9], [34, y - 12]), SILVER);
    sheet.next();
    sheet.box(35, y - 17, 10, 1, BROTH[0]);
    sheet.box(33, y - 16, 14, 1, BROTH[1]);
    sheet.box(43, y - 15, 2, 3, BROTH[1]);
    bigHand(sheet, 'fist', [25, y + 3], MORAG_SKIN);
  } else reach(false, [17, up + 16], [15, up + 23], 'fist');
  const rows = rowsOf(AVIA_HEAD);
  if (m.mouth) rows.splice(-6, 6, ...rowsOf(AVIA_OPEN[m.mouth]));
  if (m.blink) for (const j of [20, 21]) rows[j] = rows[j].replace(/[wk]/g, j === 20 ? 'l' : 'S');
  draw(sheet, AVIA_PAINT, rows, -11, up - rows.length + 3);
  if (m.arms === 'up') reach(true, [-22, up + 2], [-20, up - 13], 'fist');
  else reach(true, [-15, up + 17], [2, up + 17], 'fist');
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
export const FERRAN_PAINT = paints({
  H: '#ffffff', h: '#dcf3f5', D: '#96c4d2', S: '#b9dde4', s: '#98c6d4', d: '#78a9be', f: '#5a88a8', n: '#dcf5f5', N: '#8fbccc', b: '#3f6c92', w: '#ffffff', k: '#22406a', m: '#4a7898', M: '#33587a',
  K: '#c8e6ea', c: '#8ebccb', C: '#74a5b8', j: '#5a8aa4', V: '#e4f7f5', v: '#b9dfe0', q: '#8dbcc6', W: '#ffffff', G: '#f3f8d8'
});
export const COAT: Ramp = [rgb('#d4eef0'), rgb('#94c1cf'), rgb('#6290ab')];
export const PEWTER: Ramp = [rgb('#ffffff'), rgb('#d3edf0'), rgb('#86b4c6')];
/* The same, for whatever of him is made as everybody is. */
export const FROCK = mat('#2f5c7e #6290ab #94c1cf #d4eef0');
export const PALM = mat('#3a6a8a #86b4c6 #d3edf0 #ffffff');
const VEST = mat('#4a7a96 #8dbcc6 #b9dfe0 #e4f7f5');
const COLD: Paint = [58, 104, 142];
const RIM: Paint = [176, 236, 244];

export function ferran(m: Moment): Picture {
  const sheet = new Sheet(m.face, 132, 104);
  const hip = m.sitting ? 0 : -22;
  const up = hip - 20 - m.breath;
  const raised = m.arms === 'hold' || m.talking;
  const y = up + 9 - m.lift;
  const reach = (near: boolean, elbow: Spot, wrist: Spot, grip: BigName) => {
    body.arm(sheet, { shoulder: [near ? -10 : 10, up + 5], elbow, wrist, sleeve: FROCK, skin: PALM, widths: [8.4, 7.4, 6], cuff: PALM, far: !near });
    bigHand(sheet, grip, wrist, PALM);
  };
  if (!m.sitting) {
    // There is less and less of him on the way down, and what there is hangs in folds.
    const wave = m.phase === null ? 0 : Math.round(Math.sin((m.phase / 8) * Math.PI) * 2);
    const tail = body.paint(sheet, body.poly([-11, hip - 1], [12, hip - 1], [10 + wave, hip + 9], [3 - wave, hip + 18], [-4 - wave, hip + 21], [-8 + wave, hip + 10]), FROCK);
    body.line(sheet, FROCK, 1, [-1, hip], [1 + wave, hip + 9], tail);
    body.line(sheet, FROCK, 1, [1 + wave, hip + 9], [-2 - wave, hip + 17], tail);
  }
  const t: body.Torso = { top: [0, up], hem: [0, hip + 1], sh: 15, waist: 11, low: 12 };
  const coat = body.torso(sheet, t, FROCK);
  const vest = body.front(sheet, coat, t, VEST, { fx: 2, top: 7, low: 4, lapel: FROCK });
  body.paint(sheet, body.poly([-2, up + 4], [7, up + 4], [4, up + 12], [2, up + 9], [0, up + 12]), PALM);
  for (let j = 9; j < 20; j += 3) body.dots(sheet, PALM, 3, [[2, up + j]], vest);
  body.line(sheet, PALM, 2, [-1, up + 14], [2, up + 16], vest);
  body.line(sheet, PALM, 2, [2, up + 16], [6, up + 14], vest);
  if (raised) {
    // A spoon, held ready these hundred years.
    reach(false, [15, up + 15], [21, y + 1], 'fist');
    sheet.next();
    body.paint(sheet, body.poly([20, y - 9], [23, y - 9], [23, y + 6], [20, y + 6]), PALM);
    body.paint(sheet, body.poly([20, y - 16], [24, y - 16], [26, y - 13], [26, y - 10], [23, y - 7], [21, y - 7], [18, y - 10], [18, y - 13]), PALM);
    bigHand(sheet, 'fist', [21, y + 1], PALM);
  } else reach(false, [14, up + 15], [13, up + 22], 'fist');
  const rows = rowsOf(FERRAN_HEAD);
  if (m.mouth) {
    const open = rowsOf(FERRAN_OPEN[m.mouth]);
    rows.splice(22, open.length, ...open);
  }
  if (m.blink) for (const j of [13, 14]) rows[j] = rows[j].replace(/[wk]/g, j === 14 ? 'f' : 'S');
  draw(sheet, FERRAN_PAINT, rows, -11, up - 25);
  // The other hand on his stomach, which has been empty just as long.
  reach(true, [-13, up + 15], [2, up + 15], 'flat');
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
  ...drawings(GRANNY_PAINT, GRANNY_HEAD, ...Object.values(GRANNY_OPEN)), ...drawings(LAWYER_PAINT, LAWYER_HEAD, ...Object.values(LAWYER_OPEN)),
  ...drawings(AVIA_PAINT, AVIA_HEAD, ...Object.values(AVIA_OPEN)), ...drawings(FERRAN_PAINT, FERRAN_HEAD, ...Object.values(FERRAN_OPEN))
];
