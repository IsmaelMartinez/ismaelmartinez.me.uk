/**
 * What everybody else has on. A trunk is a drawing, a pixel at a time and
 * looking to the right, coloured by whoever wears it, so that a jacket is cut
 * once and worn by several. Its first row is the neck and it ends at the hip,
 * except for the tails of a coat, which hang below.
 *
 * o O q Q  the cloth, light to dark     S s d  a neck
 * V v      what is worn under it        x X    a collar, a scarf, a tie, a stripe
 * U u      what the legs are in         K G    a belt, and its buckle or a button
 */
import { rowsOf } from './puppet';

export interface Trunk {
  rows: readonly string[];
  /** How many of the rows hang below the hip. */
  tails?: number;
}

const trunk = (rows: string, tails?: number): Trunk => ({ rows: rowsOf(rows), tails });

export const TRUNKS = {
  /** A fisherman's jumper with a roll neck, on somebody with no shoulders to speak of. */
  jumper: trunk(`
    ...xxxxX...
    .ooxxxxXOq.
    ooOOXXXOOOq
    oOOOOOOOOqq
    oOOOqOOOqqq
    oOOOqOOOqqq
    oOOOqOOOqqq
    oOOOqOOOqqq
    .OOOqOOOqq.
    .OOOOOOOqq.
    .OOOOOOOqq.
    .xXxXxXxXX.`),
  cardigan: trunk(`
    ....SSSs...
    .ooOSSSvOq.
    ooOOVSVvOOq
    oOOOqVVvqOq
    oOOOqVVvqOq
    oOOOqVVvqOq
    .oOOqVVvqq.
    .oOOGqVvqq.
    .oOOOqqOqq.
    .oOOGqOOOq.
    oOOOOqOOOqq
    xXXXXqXXXXX`),
  blouse: trunk(`
    ....SSSs...
    .ooxxSxxOq.
    ooOxXxXxOOq
    oOOOxGXOOqq
    oOOOqGOOqqq
    oOOOqGOOqqq
    .oOOqGOOqq.
    .ooOqGOqq..
    ..oOOGOqq..
    ..KKKKKKK..`),
  /** Hoops, on somebody who used to play. */
  jersey: trunk(`
    ....VVsSVV.....
    ..ooOVVVVOOq...
    .oOOOOVvOOOOq..
    oxxxxxxxxxxxXX.
    oxxxxxxxxxxxXX.
    oOOOOOOOOOOOOqq
    oOOOOOOOOOOOOqq
    xxxxxxxxxxxxXXX
    xxxxxxxxxxxxXXX
    oOOOOOOOOOOOOqq
    .OOOOOOOOOOOqqq
    .xxxxxxxxxxXXX.`),
  coat: trunk(`
    ....xxxxx....
    .ooxxxxxXOq..
    ooOOxxXXOOOq.
    oOOqOxXqOOOqq
    oOOOqOqOOOOqq
    oOOGOqOGOOOqq
    oOOOOqOOOOOqq
    oOOGOqOGOOOqq
    oOOOOqOOOOOqq
    oOOGOqOGOOOqq
    oOOOOqOqqqqqq
    oOOOOqOOOOOqq
    oOOOOqOOOOOqq
    oOOOOqOOOOOqq
    oOOOOqOOOOqqq
    oOOOOQOOOOOqq
    oOOOqQqOOOOqq
    oqqqq.qqqqqqq`, 6),
  trench: trunk(`
    ....xxxxX...
    .ooxxxxXXOq.
    oOoqOVVqOoOq
    oOOoqVvqoOOq
    oOOOoqqoOOqq
    .oOGOqOGOqq.
    .oOOOqOOOqq.
    .oOGOqOGOqq.
    .KKKGGKKKKK.
    .oOOOqOOOqq.
    oOOOOqOOOOqq
    oOOOOqOOOOqq
    oOOOOqOOOOqq
    oOOOOQOOOOqq
    oOOOqQqOOOqq
    oqqqq.qqqqqq`, 7),
  dress: trunk(`
    .....SSSs.....
    ..oOSSSSSsOq..
    .oOOOxSSxOOOq.
    oOOOOOxxOOOOqq
    oOOOOOOOOOOOqq
    oOOqqOOOqqOOqq
    oOOOOOOOOOOOqq
    .oOOOOOOOOOqq.
    .xxxxxxxxxXXX.
    .oOOOOOOOOOqq.`),
  shawl: trunk(`
    ....xxxxX....
    ..xxxxxXXXX..
    .xxxxXxxXXXX.
    xxxXxxxxxXXXX
    xxxxxXxxXxXXX
    .xXxxxxXxXXX.
    .oqXxxXxXXqq.
    .oOqqXXXqqqq.
    .oOOOqXqOOqq.
    .oOOOOqOOOqq.`),
  /** Shirt, braces and what the shirt has to go round. */
  braces: trunk(`
    ....OSSSsO.....
    .ooOOOSSqOxOq..
    oOOxOOqOOOxOOq.
    oOOxOOqOOOxOOqq
    oOOxOOGOOOxOOqq
    oOOxOOqOOOxOOqq
    oOOxOOqOOOxOOOq
    oOOOxOGOOOOxOOq
    oOOOxOqOOOOxOOq
    oOOOxOqOOOOxOqq
    .qOOxOGOOOOxqq.
    ..KKKKKKKGGKK..`),
  tweed: trunk(`
    ....VsSVv....
    .ooOVVxVvOq..
    oOOqOVxvqOOq.
    oOOOqVxvqOOqq
    oOOOqVXvqOOqq
    oOOOOqGqOOOqq
    oOOOOqOOVvqqq
    oOOOOqOOqqqqq
    oOOOOGOOOOOqq
    oOqqqqOqqqqqq
    oOOOOqOOOOOqq
    oOOOOqqOOOOqq
    .qqqq..qqqqq.`, 1),
  /** For somebody who will grow into them. */
  dungarees: trunk(`
    ...oSSsq..
    .oOOOOOqq.
    oOuOOOuOqq
    xxuxxxuxXX
    oOUUUUUuOq
    xxUuuUUuXX
    .OUUUUUuq.
    .uUUUUUuu.
    .UUUUUUUu.`),
  waistcoat: trunk(`
    ....VsSVv....
    .VVVVVxVVVv..
    VVOOVxxVOOVvv
    VVOOqVxvOOOvv
    VVoOOqVqOOqvv
    .VoOOOqOOOqv.
    ..oOOGqOOOq..
    ..oOOOqOOOq..
    ..oOqGqOqqq..
    ..oOOOqOOOq..
    ..oOOqGqOOq..`),
  /** Frogs, epaulettes and a white belt: the whole band wore them once. */
  tunic: trunk(`
    ...xGGGGX...
    .GGOxxxXOGG.
    GGOOOqOOOOGG
    oOGGGGGGGOqq
    oOOOOqOOOOqq
    oOGGGGGGGOqq
    .oOOOqOOOqq.
    .oGGGGGGGqq.
    .oOOOqOOOqq.
    .VVVVGGVVVv.
    .oOOOqOOOqq.`),
  /** A bow tie at the top, a watch chain in the middle and lunch under both. */
  chain: trunk(`
    ......VVv......
    ..ooOxxXxxOOq..
    .ooOOOxXxOOOOq.
    ooOOOqVVVqOOOqq
    oOOOOOqVqOOOOqq
    .oOOOOOGOOOOOq.
    oOOOOOOqOOOOOqq
    oOOGOOOGOOOGOqq
    oOOOGGGqGGGOOqq
    oOOOOOOGOOOOOqq
    .oOOOOqqqOOOqq.
    .qOOOq...qOqqq.`)
} as const satisfies Record<string, Trunk>;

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
