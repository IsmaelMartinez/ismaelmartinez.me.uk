/**
 * Àvia Morag and Great-uncle Ferran at home, where Paco walks in and they have
 * to be the size they are: she is one metre forty with her hair up. From close
 * by, at the table, they are in `elders.ts`.
 */
import { AVIA_PAINT, arm, FERRAN_PAINT, gown, hand, shine } from './elders';
import { ramp, rgb, Sheet, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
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
const AVIA_TRUNK = `
  ......wWWWWv......
  ....qqWWwWWWvq....
  ..KKqqwWGGWWvqqQ..
  .KKqqqqWGRGWvqqqQ.
  .KqqqqqwWGWwvqqqQj
  KqqqqqqqWwWvqqqqQj
  KqqqqKqqwWvqqKqqQj
  KqqqqqKqqWqqKqqqQj
  .KqqqqqQqGqQqqqQj.
  .KqqqqqQqqqQqqqQj.
  ..KqqqqQqGqQqqQj..
  ..KqqqqQqqqQqqQj..`;
const GOWN = ramp('#3d3048', '#2a2036');
const GOWN_FAR = ramp('#2a2036');
const SKIN = ramp('#f3ceb2', '#d09a84');
const FAR_SKIN = ramp('#dca98e');
const BOOTS = ramp('#1f1528');
const SILVER = ramp('#c4cdd3', '#7f8a96');
const APRON: Ramp = [rgb('#ffffff'), rgb('#efe8ee'), rgb('#b9adc6')];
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
    gown(sheet, GOWN, AVIA_PAINT.j, m.phase, hip - 1, 7, 9, BOOTS);
    // The apron, tied behind.
    sheet.next();
    sheet.taper(APRON, hip, -2, 7, -3, -3, 9);
    for (let y = hip + 4; y < -4; y++) sheet.dot(3, y, APRON[2]);
    sheet.box(-3, -4, 12, 1, APRON[2]);
  }
  const up = hip - 11 - m.breath + (how === 'leans' ? 3 : how === 'reels' ? 1 : 0);
  const y = up + 4;
  const far = (elbow: readonly [number, number], at: readonly [number, number], kind: 'fist' | 'flat' | 'point' = 'fist') => {
    arm(sheet, GOWN_FAR, 5, [5 + over, y], elbow, at);
    hand(sheet, FAR_SKIN, at[0] + 1, at[1], kind);
  };
  const near = (elbow: readonly [number, number], at: readonly [number, number], kind: 'fist' | 'flat' | 'point' = 'fist') => {
    arm(sheet, GOWN, 5, [-6 + over, y], elbow, at);
    hand(sheet, SKIN, at[0] + 1, at[1], kind);
  };
  /** A hand with all its fingers out, for stopping people. */
  const spread = (x: number, at: number, way: 1 | -1, skin: Ramp) => {
    sheet.next();
    sheet.box(x - 1, at - 2, 4, 5, skin);
    for (const dy of [-3, -1, 1, 3]) sheet.box(way > 0 ? x + 3 : x - 3, at + dy, 2, 1, skin[0]);
    sheet.box(x, at - 4, 1, 2, skin[0]);
  };

  // The far arm, behind the rest of her.
  if (how === 'ladles') {
    sheet.limb(1, SILVER, 14, y + 2 - m.lift, 21, y - 8 - m.lift);
    sheet.next();
    sheet.box(19, y - 12 - m.lift, 7, 1, SILVER[0]);
    sheet.box(19, y - 11 - m.lift, 7, 2, SILVER);
    sheet.box(20, y - 9 - m.lift, 5, 1, SILVER);
    far([9, y + 7], [13, y + 2 - m.lift]);
  } else if (how === 'guards') {
    arm(sheet, GOWN_FAR, 5, [6, y], [11, y + 1], [16, y - 1 - m.lift]);
    spread(18, y - 1 - m.lift, 1, FAR_SKIN);
  } else if (how === 'reels') far([9, y + 3], [7, y - 6], 'flat');
  else if (how === 'clings') far([9, y + 5], [4, y + 6], 'flat');
  else if (how === 'washes') {
    const rub = m.lift;
    far([9 + over, y + 6], [13 + over, y + 6 + rub], 'flat');
  } else if (how === 'serves') far([9, y + 6], [14, y + 4]);
  else if (how === 'waits') far([9, y + 6], [3, y + 5], 'flat');
  else if (how === 'offers' || how === 'gives' || how === 'pours') far([8 + over, y + 7], [5 + over, y + 9], 'flat');
  else if (how === 'strikes') far([11, y + 5], [5, y + 9]);
  else far([8 + over, y + 7], [9 + over, y + 9], 'flat');

  // Her trunk goes over by degrees.
  const trunk = rowsOf(AVIA_TRUNK).map((row, j) => '.'.repeat(Math.max(0, Math.round(over * (1 - j / 11)) + 3)) + row);
  draw(sheet, AVIA_PAINT, trunk, -12, up);
  if (!sits) {
    sheet.next();
    sheet.box(-2, up + 8, 8, 4, APRON);
    sheet.box(-8, up + 11, 16, 1, APRON[1]);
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
  if (how === 'leans') near([-3 + over, y + 6], [9 + over, y + 2 - m.lift], 'point');
  else if (how === 'ladles' || how === 'sits') near([-7, y + 6], [-1, y + 9], 'flat');
  else if (how === 'guards') {
    arm(sheet, GOWN, 5, [-7, y], [-12, y + 1], [-17, y - 1 + m.lift]);
    spread(-19, y - 1 + m.lift, -1, SKIN);
  } else if (how === 'strikes') {
    near([-1, y + 5], [12, y + 1 - m.lift], 'fist');
    sheet.box(15, y + 1 - m.lift, 4, 1, SKIN[0]);
  } else if (how === 'reels') near([-8, y + 3], [-2, y - 5], 'flat');
  else if (how === 'clings') near([-7, y + 6], [2, y + 7], 'flat');
  else if (how === 'waits') near([-7, y + 6], [3, y + 7], 'flat');
  else if (how === 'washes') near([-4 + over, y + 7], [9 + over, y + 7 - m.lift], 'flat');
  else if (how === 'serves') {
    near([-4, y + 7], [8, y + 6]);
    heap(sheet, 15, y + 5, 4);
  } else {
    // Very slowly, in both senses.
    near([0 + over, y + 6], [11 + over, y + 2]);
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
const FERRAN_TRUNK = `
  .....KqWWWqKK...
  ...KKcqWwWqcKC..
  ..KKccKqWqvKccC.
  .KKcccKVVvvKcccC
  .KccccKVGvqKcccC
  .KccccKVvvqKcccC
  .KccccKVGvqKcccC
  .KcccccKvvqKcccC
  .KccccccKvqKccCj
  ..KcccccKqKcccCj
  ..KcccccKqKcccC.
  ..KccccccKccccC.`;
const COAT: Ramp = [rgb('#c8e6ea'), rgb('#8ebccb'), rgb('#6797b0')];
const COAT_FAR: Ramp = [rgb('#8ebccb'), rgb('#74a5b8'), rgb('#5a8aa4')];
const PALE: Ramp = [rgb('#ffffff'), rgb('#d3edf0'), rgb('#8fbccc')];

export type Guest =
  /** A spoon at the ready, and what it has been waiting for. */
  | 'waits' | 'eats'
  /** With two dinners behind him. */
  | 'full'
  /** Applause that makes no sound, and what respect gets him up for. */
  | 'claps' | 'stands'
  /** Only a head and a hand, from inside something. */
  | 'inside';

function guest(m: Moment, how: Guest): Picture {
  const sheet = new Sheet(m.face, 76, 92);
  const hip = how === 'stands' ? -20 : -8;
  const up = hip - 12 - m.breath;
  const y = up + 4;
  const bent = (side: 'far' | 'near', elbow: readonly [number, number], at: readonly [number, number]) => {
    arm(sheet, side === 'far' ? COAT_FAR : COAT, 4, side === 'far' ? [6, y] : [-5, y], elbow, at);
    sheet.next();
    sheet.box(at[0] - 1, at[1] - 2, 4, 4, PALE);
  };
  if (how === 'waits' || how === 'eats') {
    const [sx, sy] = how === 'eats' ? [10, m.lift > 0 ? y - 4 : y + 2] : [13, y + 1 - m.lift];
    if (how === 'waits') {
      sheet.limb(1, PALE, sx + 1, sy + 3, sx + 1, sy - 5);
      sheet.next();
      sheet.box(sx, sy - 10, 3, 5, PALE);
    } else {
      sheet.limb(1, PALE, sx, sy, sx + 4, sy - 3);
      sheet.next();
      sheet.box(sx + 2, sy - 6, 5, 3, rgb(DINNER.w));
      sheet.box(sx + 2, sy - 6, 2, 1, rgb(DINNER.W));
    }
    bent('far', [10, y + 6], [sx, sy]);
  } else if (how === 'claps') bent('far', [11, y + 4], [9 + m.lift, y - 1]);
  else if (how === 'full') bent('far', [9, y + 6], [4, y + 7]);
  else bent('far', [8, y + 6], [8, y + 10]);

  // There is less and less of him on the way down.
  const wave = Math.round(Math.sin(m.lift) * 1);
  sheet.next();
  sheet.taper(COAT, hip - 1, -7, 8, hip + 6, -4 + wave, 6 + wave);
  sheet.taper(COAT_FAR, hip + 5, -4 + wave, 5 + wave, hip + 12, -4 - wave, -1 - wave);
  draw(sheet, FERRAN_PAINT, rowsOf(FERRAN_TRUNK), -8, up);
  const rows = rowsOf(FERRAN_HEAD);
  if (m.mouth) rows.splice(13, m.mouth, ...FERRAN_SAYS[m.mouth]);
  else if (how === 'eats' && m.lift < 0) rows.splice(13, 1, '..DhhhhDDmmhhhhH');
  // Shut, and turned up at the corners.
  if (how === 'full' || (how === 'eats' && m.lift < 1)) {
    rows[7] = '.hDdSSffSSSffS..';
    rows[8] = '.hhdsfSSfSfSSfs.';
    if (!m.mouth) rows[13] = '..DhhhmDhhhDmhhH';
    if (!m.mouth) rows[14] = '...hhDhmmmmhhhhD';
  } else if (m.blink) rows[8] = '.hhdsfffSSfffSs.';
  draw(sheet, FERRAN_PAINT, rows, -7, up - rows.length + 5);
  if (how === 'claps') bent('near', [-3, y + 6], [8 - m.lift, y + 1]);
  else if (how === 'stands') bent('near', [-8, y + 6], [2, y + 3]);
  else bent('near', [-7, y + 6], [1, y + 7]);
  return shine(sheet, sheet.finish());
}

/** A look for each thing they do, made once. */
const made = <T extends string>(all: readonly T[], own: (m: Moment, how: T) => Picture, tall: number): Record<T, Look> =>
  Object.fromEntries(all.map(how => [how, { own: (m: Moment) => own(m, how), tall, wide: 1.1 }])) as Record<T, Look>;
export const MORAG = made<Host>(['sits', 'ladles', 'leans', 'serves', 'guards', 'strikes', 'reels', 'clings', 'offers', 'pours', 'gives', 'waits', 'washes'], host, 0.6);
export const FERRAN = made<Guest>(['waits', 'eats', 'full', 'claps', 'stands', 'inside'], guest, 0.6);

/** For the test. */
export const HOSTS: readonly Drawing[] = [
  ...drawings(AVIA_PAINT as Readonly<Record<string, Paint>>, AVIA_HEAD, ...Object.values(AVIA_OPEN), AVIA_TRUNK), ...drawings(DINNER_PAINT, ...HELPINGS, PLATE), ...drawings(FERRAN_PAINT as Readonly<Record<string, Paint>>, FERRAN_HEAD, ...Object.values(FERRAN_SAYS), FERRAN_TRUNK)
];
