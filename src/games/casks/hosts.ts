/**
 * Àvia Morag and Great-uncle Ferran at home, where Paco walks in and they have
 * to be the size they are: she is one metre forty with her hair up. From close
 * by, at the table, they are in `elders.ts`.
 */
import { AVIA_PAINT, COAT, COAT_FAR, FERRAN_PAINT, GOWN, GOWN_FAR, gown, LACE, MORAG_FAR, MORAG_SKIN, PEWTER, PEWTER_FAR, shine } from './elders';
import { ramp, rgb, Sheet, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { arm, crease, facet, hand, tonesOf, type Grip, type Spot } from './limbs';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

/*
 * Her letters are those of the big one: H h D E hair, c C the comb, S s d f n skin, b a brow,
 * g w k L l her glasses, P a pearl, m M T t her mouth, K q Q j her dress, W w v lace, G R the brooch.
 */
const AVIA_HEAD = `
  .......HHHh.....
  ......HHhDDD....
  ......HhDDhD....
  ..cCc..EDhE.....
  ...CCHHhhDhDD...
  ..cCHHhDDhhDD...
  ......EDhhDE....
  .HHHHHhDSDhhDDD.
  HHhhDDDSDhhhDD..
  HhDdsbbSSSSbbS..
  hDdsSSbbSbbSSS..
  hDdgggggSgggggg.
  .hdgwwkgggwwkgn.
  .PdgggggSggggnnn
  ..dsSffSSSSfnn..
  ..fdsSmmmmmSS...
  ...fddssSSSs....
  ....PPPsPPP.....`;
const AVIA_OPEN: Record<1 | 2, string> = {
  1: `
  ..fdsSMMMMMSS...
  ...fddsTTTss....
  ....PPPsPPP.....`,
  2: `
  ..fdsSttttmSS...
  ...fddMMMMms....
  ....PPPTTPP.....`
};
const AVIA_TRUNK = `
  .......sssS.......
  ....QvWvWvWvQ.....
  ..KKKqWWGGWvQqQQ..
  .KKqqqWGRRGWvQqqQ.
  .KKqqqWGRRGvvQqqQj
  .KKqqqqWGGWvQqqqQj
  .KKqKKqqWWWvQKKqQj
  .KKqKKqqqWWvQKqqQj
  ..KqKqqqqqvQqqqQj.
  ..KQQqqqqQQqqqQQj.
  ..KqqqqqqQqqqqQj..
  ..KQQQQQGQQQQQj...
  ..KKqqqQqqqQqQj...
  ..KKqqqQqGqQqQj...
  ..KKqqqQqqqQqQj...
  ..KKqqqQqGqQqQj...`;
const BOOTS = ramp('#4a3a48', '#241c2a');
const SILVER = ramp('#c4cdd3', '#7f8a96');
const APRON: Ramp = [rgb('#ffffff'), rgb('#e4dce6'), rgb('#aa9cbc')];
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
    const [white, own, , dull] = tonesOf(APRON);
    sheet.next();
    facet(sheet, own, -3, hip, 7, hip, 9, -3, -4, -3);
    facet(sheet, white, -3, hip, 0, hip, -1, -3, -4, -3);
    facet(sheet, dull, 5, hip, 7, hip, 9, -3, 6, -3);
    crease(sheet, dull, 2, hip + 3, 2, -4);
  }
  const up = hip - 15 - m.breath + (how === 'leans' ? 3 : how === 'reels' ? 1 : 0);
  // Her hands, the apron and what she is holding go by a line across her chest.
  const o = up + 4;
  const y = o + 4;
  const far = (elbow: Spot, at: Spot, grip?: Grip) =>
    arm(sheet, { from: [6 + over, o + 2], elbow, hand: at, sleeve: GOWN_FAR, skin: MORAG_FAR, w: 4, trim: LACE, grip });
  const near = (elbow: Spot, at: Spot, grip?: Grip) =>
    arm(sheet, { from: [-6 + over, o + 2], elbow, hand: at, sleeve: GOWN, skin: MORAG_SKIN, w: 5, trim: LACE, grip });

  // The far arm, behind the rest of her.
  if (how === 'ladles') {
    const at = y - 1 - m.lift;
    far([10, y + 7], [15, at]);
    const [bright, own, , dull] = tonesOf(SILVER);
    sheet.next();
    crease(sheet, dull, 11, at + 6, 13, at + 5);
    crease(sheet, bright, 13, at + 4, 18, at - 12);
    crease(sheet, dull, 14, at + 4, 19, at - 12);
    sheet.next();
    [[18, 10], [18, 10], [19, 8], [20, 6]].forEach(([l, w], j) => {
      sheet.box(l, at - 12 + j, w, 1, own);
      sheet.box(l, at - 12 + j, 2, 1, bright);
      sheet.box(l + w - 3, at - 12 + j, 3, 1, dull);
    });
    sheet.box(18, at - 13, 10, 1, rgb('#e08230'));
    sheet.box(20, at - 14, 6, 1, rgb('#ffb45c'));
    hand(sheet, MORAG_FAR, 15, at, 'fist');
  } else if (how === 'guards') far([14, y + 7], [20, y - 4 - m.lift], 'open');
  else if (how === 'reels') far([13, y + 3], [9, y - 6], 'open');
  else if (how === 'clings') far([10, y + 6], [4, y + 6], 'flat');
  else if (how === 'washes') far([10 + over, y + 6], [15 + over, y + 7 + m.lift], 'loose');
  else if (how === 'serves') far([10, y + 7], [15, y + 4], 'palm');
  else if (how === 'waits') far([11, y + 5], [5, y + 6], 'fist');
  else if (how === 'offers' || how === 'gives' || how === 'pours') far([11 + over, y + 6], [6 + over, y + 9], 'fist');
  else if (how === 'strikes') far([12, y + 5], [5, y + 9], 'fist');
  else far([10 + over, y + 5], [12 + over, y + 10], 'flat');

  // Her trunk goes over by degrees.
  const trunk = rowsOf(AVIA_TRUNK).map((row, j) => '.'.repeat(Math.max(0, Math.round(over * (1 - j / 15)) + 3)) + row);
  draw(sheet, AVIA_PAINT, trunk, -12, up);
  if (!sits) {
    const [white, own, , dull] = tonesOf(APRON);
    sheet.next();
    sheet.box(-3, o + 7, 9, 5, own);
    sheet.box(-3, o + 7, 3, 5, white);
    sheet.box(4, o + 8, 2, 4, dull);
    sheet.box(-8, o + 11, 15, 1, own);
    sheet.box(4, o + 11, 3, 1, dull);
  }

  const rows = rowsOf(AVIA_HEAD);
  if (m.mouth) rows.splice(-3, 3, ...rowsOf(AVIA_OPEN[m.mouth]));
  if (how === 'reels' && !m.mouth) rows.splice(-3, 2, '..fdsSmmmmmss...', '...fddmMMmms....');
  const soft = how === 'offers' || how === 'gives' || how === 'pours' || how === 'washes';
  // Without the frown there is somebody else altogether.
  if (soft) {
    rows[9] = 'HhDdsSbbSSSbbS..';
    rows[10] = 'hDdsbSSSSSSSbS..';
    if (!m.mouth) rows.splice(-4, 2, '..dsSmSSSSSmn...', '..fdsSmmmmmSS...');
  }
  if (how === 'reels') {
    rows[9] = 'HhDdsSSbbSbbSS..';
    rows[10] = 'hDdsbbSSSSSbbS..';
  }
  if (m.blink) rows[12] = rows[12].replace(/[wkL]/g, 'l');
  const nod = how === 'leans' ? 0.16 : how === 'washes' ? 0.1 : how === 'reels' ? -0.12 : 0;
  draw(sheet, AVIA_PAINT, rows, -7 + Math.round(over * 1.2), up - rows.length + 2 + (how === 'leans' ? 1 : 0), nod ? i => Math.round((i - 7) * nod) : undefined);

  // The near one.
  if (how === 'leans') near([-3 + over, y + 7], [11 + over, y + 3 - m.lift], 'finger');
  else if (how === 'ladles' || how === 'sits') near([-8, y + 6], [1, y + 9], 'fist');
  else if (how === 'guards') near([-14, y + 7], [-20, y - 4 + m.lift], 'open');
  else if (how === 'strikes') near([-1, y + 7], [14, y + 1 - m.lift], 'point');
  else if (how === 'reels') near([-13, y + 3], [-9, y - 6], 'open');
  else if (how === 'clings') near([-9, y + 6], [1, y + 7], 'flat');
  else if (how === 'waits') near([-9, y + 6], [2, y + 7], 'flat');
  else if (how === 'washes') near([-4 + over, y + 8], [9 + over, y + 7 - m.lift], 'loose');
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
    if (how !== 'gives') hand(sheet, MORAG_SKIN, 12 + over, y + 2, how === 'offers' ? 'palm' : 'fist');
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
  ....HHHHHHHH.....
  ..HHhhhhhhhhDD...
  .HhhhHHHhhhhhD...
  .HhhDDSSSSSSDhD..
  .HhDDSSSSSSSSDD..
  HhhDSxxxSSSxxxs..
  HhhDsSwMSSSSwMs..
  hhhDsSddSSSSddSd.
  .hDDdsSSSSsdSSSd.
  .hDyWWWWWWdWWWdd.
  .hDWWwyyyyyyywwW.
  ..xWwywxxxxwywx..
  ..xWwywwwwwwywx..
  ..xWwywwwwwwywx..
  ..xWwywwywwywwx..
  ...xWwywywywwx...
  ...xWwywyxwywx...
  ....xWyx..xWyx...
  .....xx....xx....`;
const FERRAN_SAYS: Record<1 | 2, string[]> = { 1: ['..xWwywMMMMwywx..'], 2: ['..xWwywMMMMwywx..', '..xWwywMMMMwywx..'] };
const FERRAN_TRUNK = `
  .....qqvvvvqq...
  ..KKKcqWWvqcCCC.
  .KKKccKqWqvKcCCC
  .KKcccKKVVvqKcCC
  .KKccKVVGvvqKcCC
  .KKccKVVvvvqKcCC
  .KKccKVVGvvqcKCC
  ..KccKVVvvqccKC.
  ..KcccKVVvqccKj.
  ..KccccKvqcccCj.
  ..KcccCccKqcCcj.
  ..KccCcccKqcCcj.
  ..KccCcccKqcCcj.
  ...KcCcccKqcCc..
  ...KcCcccKqcCc..
  ...KcCcccKqcCc..`;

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
  const up = hip - 16 - m.breath;
  // His hands go by a line across his chest, under the end of his beard.
  const y = up + 8;
  const bent = (side: 'far' | 'near', elbow: Spot, at: Spot, grip?: Grip) =>
    arm(sheet, { from: [side === 'far' ? 6 : -5, y - 2], elbow, hand: at, sleeve: side === 'far' ? COAT_FAR : COAT, skin: side === 'far' ? PEWTER_FAR : PEWTER, w: 4, trim: PEWTER[0], grip });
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
      crease(sheet, PEWTER[1], sx, sy, sx + 3, sy - 4);
      sheet.box(sx + 1, sy - 7, 6, 3, rgb(DINNER.w));
      sheet.box(sx + 1, sy - 7, 3, 2, rgb(DINNER.W));
      sheet.box(sx + 5, sy - 6, 2, 2, rgb(DINNER.v));
    }
    hand(sheet, PEWTER_FAR, sx, sy, 'fist');
  } else if (how === 'claps') bent('far', [12, y + 5], [12 + m.lift, y - 2], 'flat');
  else if (how === 'hands') bent('far', [13, y + 8], [15, y - 1 - m.breath], 'open');
  else if (how === 'full') bent('far', [11, y + 5], [5, y + 7], 'flat');
  else bent('far', [9, y + 6], [8, y + 12], 'loose');

  // There is less and less of him on the way down.
  const wave = Math.round(Math.sin(m.lift) * 1);
  const c = tonesOf(COAT);
  sheet.next();
  facet(sheet, c[1], -7, hip - 1, 8, hip - 1, 6 + wave, hip + 6, 1 - wave, hip + 11, -3 - wave, hip + 13, -5 + wave, hip + 7);
  facet(sheet, c[0], -7, hip - 1, -4, hip - 1, -2 + wave, hip + 7, -3 - wave, hip + 13, -5 + wave, hip + 7);
  facet(sheet, c[3], 4, hip - 1, 8, hip - 1, 6 + wave, hip + 6, 1 - wave, hip + 11, 3 + wave, hip + 6);
  crease(sheet, c[2], 0, hip, 1 + wave, hip + 6);
  draw(sheet, FERRAN_PAINT, rowsOf(FERRAN_TRUNK), -8, up);
  const rows = rowsOf(FERRAN_HEAD);
  if (m.mouth) rows.splice(11, m.mouth, ...FERRAN_SAYS[m.mouth]);
  else if (how === 'eats' && m.lift < 0) rows.splice(11, 1, '..xWwywwxxwwywx..');
  // Shut, and turned up at the corners.
  if (how === 'full' || (how === 'eats' && m.lift < 1)) {
    rows[5] = 'HhhDSSxxSSSSxxs..';
    rows[6] = 'HhhDsfSSfSfSSs...';
    if (!m.mouth) rows[11] = '..xWwxywwwwyxwx..';
    if (!m.mouth) rows[12] = '..xWwywxxxxwywx..';
  } else if (m.blink || how === 'hands') rows[6] = 'HhhDsSxxSSSSxxs..';
  draw(sheet, FERRAN_PAINT, rows, -7, up - rows.length + 8);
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
  ...drawings(AVIA_PAINT as Readonly<Record<string, Paint>>, AVIA_HEAD, ...Object.values(AVIA_OPEN), AVIA_TRUNK), ...drawings(DINNER_PAINT, ...HELPINGS, PLATE), ...drawings(FERRAN_PAINT as Readonly<Record<string, Paint>>, FERRAN_HEAD, ...Object.values(FERRAN_SAYS), FERRAN_TRUNK)
];
