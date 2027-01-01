/**
 * Àvia Morag and Great-uncle Ferran at home, where Paco walks in and they have
 * to be the size they are: she is one metre forty with her hair up. From close
 * by, at the table, they are in `elders.ts`.
 */
import * as body from './body';
import { mat, type Spot } from './body';
import { AVIA_PAINT, FERRAN_PAINT, FROCK, GOWN, gown, LACE, MORAG_SKIN, PALM, PEWTER, shine, SILVER } from './elders';
import { ramp, rgb, Sheet, type Look, type Moment, type Paint, type Picture } from './figure';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

/*
 * Her letters are those of the big one: H h D E hair, c C the comb, S s d f n skin, b a brow,
 * g w k L l her glasses, P a pearl, m M T t her mouth, K q Q j her dress, W w v lace, G R the brooch.
 */
const AVIA_HEAD = `
  ....HHHh.........
  .c.HHhhhD........
  cCcHhDDhhD.......
  CCCHDhhDhD.......
  cCcHhhhDhD.......
  .cCDhhhhDhh......
  ..HHHhhDDhhhh....
  .HHhhhhhhhhhhhD..
  .HhhDDDDDDDhhhhD.
  HhhDdSSSSSSSDDhD.
  hhDdsSSSSSSSSSDD.
  hDDdsbbbSSSbbbS..
  hDhdsSSbbSbbSSS..
  .DhdggggggSggggg.
  .hfdSgwwkgggwwkg.
  ..PdSgLwkgSgLwkgn
  ..PdsSgggSSSgggnn
  ...ddsSffSSSSSnnn
  ...fdssSSSdSSSdd.
  ....fdssSSmmmmm..
  ....ffddssSSSSs..
  .....ffddsssss...`;
const AVIA_OPEN: Record<1 | 2, string> = {
  1: `
  ....fdssSmmmmmm..
  ....ffddssMMMSs..
  .....ffddsTTss...`,
  2: `
  ....fdssSmttttm..
  ....ffddsmMMMMm..
  .....ffddsTTTs...`
};
const BOOTS = mat('#0e0a12 #1c1524 #33283e #5a4a64');
const APRON = mat('#6a5a7a #aa9cbc #e4dce6 #ffffff');
const BROOCH = mat('#5a3a20 #a5702c #f0c45a #ffe08a');
const RUBY = mat('#5a1f30 #8c2c40 #c23f45 #f0705e');
const SPONGE = ramp('#f7cf52', '#d9942f');

/** What she does with herself. */
export type Host =
  /** At table, with the ladle up or down. */
  | 'sits' | 'ladles'
  /** Over the table with a finger up, for the war. */
  | 'leans'
  /** With a plate for somebody. */
  | 'serves'
  /** All one metre forty of her, between him and the sink. */
  | 'guards'
  /** An excuse, and what an answer does to her. */
  | 'strikes' | 'reels'
  /** Holding on to the tap, and holding out what she has never held out to anybody. */
  | 'clings' | 'offers' | 'pours'
  /** The same hand, for whatever a bargain is a bargain for. */
  | 'gives'
  /** With nothing to do for once, and at the sink again. */
  | 'waits' | 'washes';

const SITS: readonly Host[] = ['sits', 'ladles', 'leans', 'serves'];

function host(m: Moment, how: Host): Picture {
  const sheet = new Sheet(m.face, 80, 84);
  const sits = SITS.includes(how);
  const hip = sits ? 0 : -10;
  const over = how === 'leans' ? 6 : how === 'offers' || how === 'gives' ? 2 : how === 'reels' ? -2 : how === 'washes' ? 2 : 0;
  if (!sits) {
    gown(sheet, GOWN, m.phase, hip - 1, 7, 9, BOOTS);
    // The apron, tied behind.
    const apron = body.paint(sheet, body.poly([-4, hip], [7, hip], [9, -3], [-5, -3]), APRON, { dim: 0.25 });
    body.line(sheet, APRON, 1, [2, hip + 3], [2, -4], apron);
  }
  const up = hip - 11 - m.breath + (how === 'leans' ? 3 : how === 'reels' ? 1 : 0);
  const y = up + 4;
  const reach = (side: 'near' | 'far', elbow: Spot, wrist: Spot, grip?: body.HandName) =>
    body.arm(sheet, { shoulder: [(side === 'far' ? 6 : -6) + over, y - 1], elbow, wrist, sleeve: GOWN, skin: MORAG_SKIN, widths: side === 'far' ? [5.4, 4.8, 4.2] : [6, 5.4, 4.6], cuff: LACE, grip, far: side === 'far' });
  const far = (elbow: Spot, at: Spot, grip?: body.HandName) => reach('far', elbow, at, grip);
  const near = (elbow: Spot, at: Spot, grip?: body.HandName) => reach('near', elbow, at, grip);

  // The far arm, behind the rest of her.
  if (how === 'ladles') {
    const at = y - 1 - m.lift;
    far([10, y + 7], [15, at]);
    sheet.next();
    body.line(sheet, SILVER, 1, [11, at + 6], [13, at + 5]);
    body.line(sheet, SILVER, 3, [13, at + 4], [18, at - 12]);
    body.line(sheet, SILVER, 1, [14, at + 4], [19, at - 12]);
    body.paint(sheet, body.poly([18, at - 12], [28, at - 12], [28, at - 10], [25, at - 8], [21, at - 8], [18, at - 10]), SILVER);
    sheet.next();
    sheet.box(18, at - 13, 10, 1, rgb('#e08230'));
    sheet.box(20, at - 14, 6, 1, rgb('#ffb45c'));
    body.hand(sheet, 'fist', [15, at], MORAG_SKIN);
  } else if (how === 'guards') far([14, y + 7], [20, y - 4 - m.lift], 'open');
  else if (how === 'reels') far([13, y + 3], [9, y - 6], 'open');
  else if (how === 'clings') far([10, y + 6], [4, y + 6], 'flat');
  else if (how === 'washes') far([10 + over, y + 6], [15 + over, y + 7 + m.lift], 'swing');
  else if (how === 'serves') far([10, y + 7], [15, y + 4], 'palm');
  else if (how === 'waits') far([11, y + 5], [5, y + 6], 'fist');
  else if (how === 'offers' || how === 'gives' || how === 'pours') far([11 + over, y + 6], [6 + over, y + 9], 'fist');
  else if (how === 'strikes') far([12, y + 5], [7, y + 6], 'fist');
  else far([12 + over, y + 6], [17 + over, y + 10], 'fist');

  // Her trunk goes over by degrees.
  body.neck(sheet, [over, up - 2], MORAG_SKIN);
  const t: body.Torso = { top: [over, up], hem: [0, up + 12], sh: 8.6, waist: 6.4, low: 7.8 };
  const dress = body.torso(sheet, t, GOWN);
  body.line(sheet, GOWN, 1, [over - 4, up + 4], [-4, up + 10], dress);
  body.line(sheet, GOWN, 1, [over + 4, up + 5], [4, up + 10], dress);
  body.paint(sheet, body.poly([over - 5, up + 1], [over + 7, up + 1], [over + 2, up + 7], [over, up + 7]), LACE, { patch: true });
  for (const dx of [-4, -2, 4, 6]) body.dots(sheet, LACE, 1, [[over + dx, up + 2]]);
  body.paint(sheet, body.poly([over, up + 2], [over + 2, up + 2], [over + 3, up + 3.5], [over + 2, up + 5], [over, up + 5], [over - 1, up + 3.5]), BROOCH);
  body.dots(sheet, RUBY, 2, [[over, up + 3], [over + 1, up + 3], [over, up + 4], [over + 1, up + 4]]);
  if (!sits) {
    body.paint(sheet, body.poly([-3, up + 7], [5, up + 7], [6, up + 12], [-3, up + 12]), APRON);
    const strings = body.paint(sheet, body.poly([-8, up + 11], [8, up + 11], [8, up + 12], [-8, up + 12]), APRON, { flat: 2, patch: true });
    body.line(sheet, APRON, 1, [4, up + 11], [8, up + 11], strings);
  }

  const rows = rowsOf(AVIA_HEAD);
  if (m.mouth) rows.splice(-3, 3, ...rowsOf(AVIA_OPEN[m.mouth]));
  if (how === 'reels' && !m.mouth) rows.splice(-3, 3, '....fdssSSmmmS...', '....ffddsmMMMm...', '.....ffddsmmms...');
  const soft = how === 'offers' || how === 'gives' || how === 'pours' || how === 'washes';
  // Without the frown there is somebody else altogether.
  if (soft) {
    rows[10] = 'hhDdsSbbbSSSbbbD.';
    rows[11] = 'hDDdsbSSSbSbSSS..';
    rows[12] = 'hDhdsSSSSSSSSSS..';
    if (!m.mouth) rows.splice(-3, 1, '....fdssmSSSSmS..');
    if (!m.mouth) rows.splice(-2, 1, '....ffddsmmmms...');
  }
  if (how === 'reels') {
    rows[10] = 'hhDdbbbSSSSbbbDD.';
    rows[11] = 'hDDdsSSSSSSSSSS..';
    rows[12] = 'hDhdsSSSSSSSSSS..';
  }
  if (m.blink) for (const j of [14, 15]) rows[j] = rows[j].replace(/[wkL]/g, j === 14 ? 'l' : 'S');
  const nod = how === 'leans' ? 0.16 : how === 'washes' ? 0.1 : how === 'reels' ? -0.12 : 0;
  draw(sheet, AVIA_PAINT, rows, -8 + Math.round(over * 1.2), up - rows.length + 2 + (how === 'leans' ? 1 : 0), nod ? i => Math.round((i - 8) * nod) : undefined);

  // The near one.
  if (how === 'leans') near([-3 + over, y + 7], [11 + over, y + 3 - m.lift], 'finger');
  else if (how === 'ladles' || how === 'sits') near([-8, y + 6], [1, y + 9], 'fist');
  else if (how === 'guards') near([-14, y + 7], [-20, y - 4 + m.lift], 'open');
  else if (how === 'strikes') near([-1, y + 7], [14, y + 1 - m.lift], 'point');
  else if (how === 'reels') near([-13, y + 3], [-9, y - 6], 'open');
  else if (how === 'clings') near([-9, y + 6], [1, y + 7], 'flat');
  else if (how === 'waits') near([-9, y + 6], [2, y + 7], 'flat');
  else if (how === 'washes') near([-4 + over, y + 8], [9 + over, y + 7 - m.lift], 'swing');
  else if (how === 'serves') {
    near([-4, y + 8], [8, y + 6], 'palm');
    heap(sheet, 15, y + 5, 4);
  } else {
    // Very slowly, in both senses.
    near([over, y + 7], [12 + over, y + 2], how === 'gives' ? 'palm' : undefined);
    sheet.next();
    if (how === 'offers') {
      sheet.box(11 + over, y - 4, 8, 5, SPONGE);
      for (const [dx, dy] of [[1, 1], [4, 0], [6, 2], [3, 3]]) sheet.dot(11 + over + dx, y - 4 + dy, rgb('#a5702c'));
      for (const [dx, dy] of [[2, 4], [7, 4]]) sheet.dot(11 + over + dx, y - 3 + dy, rgb('#e4f6fb'));
    } else if (how === 'pours') {
      sheet.box(13 + over, y - 6, 5, 1, rgb('#ffffff'));
      sheet.box(13 + over, y - 5, 5, 2, rgb('#d5e6e4'));
      sheet.box(13 + over, y - 3, 5, 3, rgb('#e09a3c'));
      sheet.box(13 + over, y, 5, 1, rgb('#8fb0ba'));
    }
    if (how !== 'gives') body.hand(sheet, how === 'offers' ? 'palm' : 'fist', [12 + over, y + 2], MORAG_SKIN);
  }
  return sheet.finish();
}

/** What there is to eat, by how many helpings of it there are, on its plate: W w v the cauliflower, g what makes it a salad. */
const HELPINGS = [`
  .......WWWw......
  ....WWWWwvWWWw...
  ..WWWwWWWWwWwWw..
  .WWwvWWwWwvWWwvg.
  gwvvwwvvwvvwvvvgg`, `
  .......WWw.......
  .....WWWwWWWw....
  ....WWwWWwvWWw...
  ..WWWwvWWWWwvWWw.
  .WWwWWwWwvWWWwWwv
  .WwvWWWwvvWwvwWvg
  gwvvwwvvwvvwvvvgg`, `
  ........Ww.......
  .....WWWwWWw.....
  ....WWwWWwWWw....
  ....wvWWWvwWwv...
  ...WWWwvWWWwvWWw.
  ..WWwWWWwvWWWwWwv
  .WWwvWwWWWwvWWwvv
  .WwvWWWwvvWwWwWvg
  gwvvwwvvwvvwvvvgg`, `
  .......WWWw......
  .....WWWwvWWw....
  ....WWwWWWwWwv...
  ....WvWWwvWWwv...
  ...WWWwvWWWwWWw..
  ...WwvWWWwvWWwv..
  ..WWwWWWwvWWWwWw.
  .WWwvWwWWWwvWWwvv
  .WwWWwvWwvWWwWwWv
  WWwvWWWwvvWwWwWvg
  gwvvwwvvwvvwvvvgg`];
const PLATE = `
  .PPPPPPPPPPPPPPPPP.
  ..pPPPPPPPPPPPPPp..
  ....pppppppppppp...`;
export const DINNER = { W: '#fffbe6', w: '#ede2bd', v: '#bfa97a', g: '#5f9a4a', P: '#fbf7ee', p: '#a99fb0' };
const DINNER_PAINT = Object.fromEntries(Object.entries(DINNER).map(([k, v]) => [k, rgb(v)]));
export const dinner = (size: number): string[] => HELPINGS_ROWS[Math.min(3, Math.max(0, size - 1))];
const HELPINGS_ROWS = HELPINGS.map(h => [...rowsOf(h).map(r => `.${r}.`), ...rowsOf(PLATE)]);
/** A plate of it, its foot at a place. */
export function heap(sheet: Sheet, x: number, y: number, size: number): void {
  const rows = dinner(size);
  sheet.next();
  draw(sheet, DINNER_PAINT, rows, x - 9, y - rows.length + 2);
}

const FERRAN_HEAD = `
  .....HHHhh......
  ...HHhhhhhhD....
  ..HhhDDhhhDhD...
  .HhhDDSSSSDhhD..
  .hDDsSSSSSSSDh..
  .hDdsSbbSSbbSD..
  .DhdsbSSSSSSbs..
  .hDdSfffSSfffS..
  .hhdsfwkSSfwkSs.
  .hhDdsffSSSffSnn
  ..hDddssSdSSSnnN
  ..hhDdHHHsdHHHn.
  ..DhhHhhhHHhhhH.
  ..DhhhhDmmmmhhhH
  ...hhDhhhHHhhhhD
  ...DhhDhhhhhhDD.
  ....DhhDhhHhhD..
  .....DhhhDhhD...
  ......DDhhDD....
  ........DD......`;
const FERRAN_SAYS: Record<1 | 2, string[]> = { 1: ['..DhhhhDMMMMhhhH'], 2: ['..DhhhhDMMMMhhhH', '...hhDhhMMMMhhhD'] };

export type Guest =
  /** A spoon at the ready, and what it has been waiting for. */
  | 'waits' | 'eats'
  /** With two dinners behind him. */
  | 'full'
  /** Both of them held up where he can see them. */
  | 'hands'
  /** Applause that makes no sound, and what respect gets him up for. */
  | 'claps' | 'stands'
  /** One of them is a table's length away. */
  | 'reaches'
  /** Only a head and a hand, from inside something. */
  | 'inside';

function guest(m: Moment, how: Guest): Picture {
  const sheet = new Sheet(m.face, 76, 92);
  const hip = how === 'stands' ? -20 : -8;
  const up = hip - 12 - m.breath;
  const y = up + 4;
  const bent = (side: 'far' | 'near', elbow: Spot, wrist: Spot, grip?: body.HandName) =>
    body.arm(sheet, { shoulder: [side === 'far' ? 6 : -6, y - 1], elbow, wrist, sleeve: FROCK, skin: PALM, widths: [5.4, 4.8, 4.2], cuff: PALM, grip, far: side === 'far' });
  if (how === 'waits' || how === 'eats') {
    const [sx, sy] = how === 'eats' ? [13, m.lift > 0 ? y - 3 : y + 3] : [15, y + 1 - m.lift];
    bent('far', [11, y + 7], [sx, sy]);
    sheet.next();
    if (how === 'waits') {
      sheet.box(sx, sy - 5, 1, 8, PEWTER[0]);
      sheet.box(sx - 1, sy - 10, 4, 5, PEWTER[1]);
      sheet.box(sx - 1, sy - 10, 2, 4, PEWTER[0]);
      sheet.box(sx + 2, sy - 9, 1, 4, PEWTER[2]);
    } else {
      body.line(sheet, PALM, 2, [sx, sy], [sx + 3, sy - 4]);
      sheet.box(sx + 1, sy - 7, 6, 3, rgb(DINNER.w));
      sheet.box(sx + 1, sy - 7, 3, 2, rgb(DINNER.W));
      sheet.box(sx + 5, sy - 6, 2, 2, rgb(DINNER.v));
    }
    body.hand(sheet, 'fist', [sx, sy], PALM);
  } else if (how === 'claps') bent('far', [12, y + 5], [12 + m.lift, y - 2], 'flat');
  else if (how === 'hands') bent('far', [13, y + 8], [15, y - 1 - m.breath], 'open');
  else if (how === 'full') bent('far', [11, y + 5], [5, y + 7], 'flat');
  else bent('far', [9, y + 6], [8, y + 12], 'hang');

  // There is less and less of him on the way down.
  const wave = Math.round(Math.sin(m.lift) * 1);
  const tail = body.paint(sheet, body.poly([-7, hip - 1], [8, hip - 1], [6 + wave, hip + 6], [1 - wave, hip + 11], [-3 - wave, hip + 13], [-5 + wave, hip + 7]), FROCK);
  body.line(sheet, FROCK, 1, [0, hip], [1 + wave, hip + 6], tail);
  const t: body.Torso = { top: [0, up], hem: [0, hip + 1], sh: 8.4, waist: 6.2, low: 7 };
  const coat = body.torso(sheet, t, FROCK);
  body.front(sheet, coat, t, PALM, { fx: 1, top: 3.4, low: 2.4, lapel: FROCK });
  body.dots(sheet, FROCK, 1, [[1, up + 8], [1, up + 11]], coat);
  const rows = rowsOf(FERRAN_HEAD);
  if (m.mouth) rows.splice(13, m.mouth, ...FERRAN_SAYS[m.mouth]);
  else if (how === 'eats' && m.lift < 0) rows.splice(13, 1, '..DhhhhDDmmhhhhH');
  // Shut, and turned up at the corners.
  if (how === 'full' || (how === 'eats' && m.lift < 1)) {
    rows[7] = '.hDdSSffSSSffS..';
    rows[8] = '.hhdsfSSfSfSSfs.';
    if (!m.mouth) rows[13] = '..DhhhmDhhhDmhhH';
    if (!m.mouth) rows[14] = '...hhDhmmmmhhhhD';
  } else if (m.blink || how === 'hands') rows[8] = '.hhdsfffSSfffSs.';
  draw(sheet, FERRAN_PAINT, rows, -7, up - rows.length + 5);
  if (how === 'claps') bent('near', [-3, y + 7], [9 - m.lift, y], 'flat');
  else if (how === 'hands') bent('near', [-12, y + 8], [-13, y - 1 - m.breath], 'open');
  else if (how === 'stands') bent('near', [-9, y + 6], [1, y + 6], 'flat');
  else if (how !== 'reaches') bent('near', [-8, y + 6], [1, y + 8], 'flat');
  return shine(sheet, sheet.finish());
}

/** A look for each thing they do, made once. */
const made = <T extends string>(all: readonly T[], own: (m: Moment, how: T) => Picture, tall: number): Record<T, Look> =>
  Object.fromEntries(all.map(how => [how, { own: (m: Moment) => own(m, how), tall, wide: 1.1 }])) as Record<T, Look>;
export const MORAG = made<Host>(['sits', 'ladles', 'leans', 'serves', 'guards', 'strikes', 'reels', 'clings', 'offers', 'pours', 'gives', 'waits', 'washes'], host, 0.6);
export const FERRAN = made<Guest>(['waits', 'eats', 'full', 'hands', 'claps', 'stands', 'reaches', 'inside'], guest, 0.6);

/** For the test. */
export const HOSTS: readonly Drawing[] = [
  ...drawings(AVIA_PAINT as Readonly<Record<string, Paint>>, AVIA_HEAD, ...Object.values(AVIA_OPEN)), ...drawings(DINNER_PAINT, ...HELPINGS, PLATE), ...drawings(FERRAN_PAINT as Readonly<Record<string, Paint>>, FERRAN_HEAD, ...Object.values(FERRAN_SAYS))
];
