/**
 * What everybody else has on. A trunk is a cut: how broad it is at the
 * shoulder, the waist and the hem, and what is done to it. It is painted on the
 * body everybody has (`figure.ts`, out of `body.ts`), in whatever colours
 * whoever wears it has, so that a jacket is cut once and worn by several.
 */
import { rowsOf } from './puppet';

export interface Cut {
  /** Of the shoulders, and the waist and the hem as parts of them. */
  sh: number;
  waist: number;
  low: number;
  /** Rows of it that hang below the hip, for the tails of a coat. */
  tails?: number;
  /** Sticks out in front by this much, whoever is in it. */
  belly?: number;
}

export const TRUNKS = {
  /** A fisherman's jumper with a roll neck, on somebody with no shoulders to speak of. */
  jumper: { sh: 0.94, waist: 0.86, low: 0.86 },
  cardigan: { sh: 1, waist: 0.84, low: 0.9 },
  blouse: { sh: 0.92, waist: 0.64, low: 0.8 },
  /** Hoops, on somebody who used to play. */
  jersey: { sh: 1.12, waist: 0.8, low: 0.8 },
  coat: { sh: 1.02, waist: 0.8, low: 1.16, tails: 8 },
  trench: { sh: 1.02, waist: 0.7, low: 1.14, tails: 10 },
  dress: { sh: 0.94, waist: 0.66, low: 0.86 },
  shawl: { sh: 0.94, waist: 0.76, low: 0.88 },
  /** Shirt, braces and what the shirt has to go round. */
  braces: { sh: 1.06, waist: 0.9, low: 0.86, belly: 1.5 },
  tweed: { sh: 1, waist: 0.9, low: 0.96, tails: 2, belly: 0.8 },
  /** For somebody who will grow into them. */
  dungarees: { sh: 0.94, waist: 0.86, low: 0.9 },
  waistcoat: { sh: 1.06, waist: 0.72, low: 0.74 },
  /** Frogs, epaulettes and a white belt: the whole band wore them once. */
  tunic: { sh: 1.06, waist: 0.74, low: 0.82 },
  /** A bow tie at the top, a watch chain in the middle and lunch under both. */
  chain: { sh: 0.98, waist: 0.96, low: 0.9, belly: 3 }
} as const satisfies Record<string, Cut>;

/** What some of them have in their hands: Y y Z brass, light to dark; e E white; R r Q red; w a rope; C cork or wood; b L beer. */
export const HORN = rowsOf(`
  ...........yY
  ..........yYZ
  .........yYZZ
  YYYYYYYYYYYZZ
  ..yZyZyZyyyZZ
  .yYyZyZyyZ.yZ
  .yZZZZZZZ...y`);
/** What he has made do with: the point of it to his lips, and the canopy for a bell. */
export const BROLLY = rowsOf(`
  .............R.....
  .........RRRRrq....
  ....RRRRrrrrrrq....
  wwRRrrrqqrrrrrqhhh.
  ....rrrrrqqqrrq...h
  .........rrrqrq.h.h
  .............rq..h.`);
export const DRUM = rowsOf(`
  ...eeeeeeee...
  .eeEEEEEEEEee.
  YeEEEEEEEEEEeZ
  YYeeEEEEEEeeZZ
  rYYYyyyyyZZZZR
  rwRRRwRRRwRRwR
  rrwRwRwRwRwRwQ
  rrRwRRRwRRRwRQ
  rrwRwRwRwRwRwQ
  rwRRRwRRRwRRwQ
  YYRRRRRRRRRQZZ
  .YYYyyyyyZZZZ.
  ...yyyyZZZZ...`);
/** Bread with tomato, which has caught on. */
export const BREAD = rowsOf(`
  .rRRRgR.
  RRgRRRRR
  cccccccC
  .CCCCCC.`);
/** A small flag with a tall hat on it. */
export const PENNANT = rowsOf(`
  wFFFFFFFFf.
  wFFkkkFFFFf
  wFFkkkFFFf.
  wFFrrrFFf..
  wFkkkkkFFf.
  wFFFFFFFFFf
  wffffffff..
  w..........
  w..........
  w..........
  w..........`);
export const GLASS = rowsOf(`
  eEEe.
  LLbbC
  LLb.C
  LLbbC
  LLbb.`);
