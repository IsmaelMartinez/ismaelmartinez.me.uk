/**
 * What everybody else has on. A trunk is a drawing, a pixel at a time and
 * looking to the right, coloured by whoever wears it, so that a jacket is cut
 * once and worn by several. Its first row is the neck and it ends at the hip,
 * except for the tails of a coat, which hang below.
 *
 * o O q Q  the cloth, light to dark     S s d  a neck, and the shade of a chin on it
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
    ....xxXX...
    .oooxQQXOq.
    ooOOOOOOOqq
    oOOOOOOOOqq
    oOOOOOOOqqq
    .oOOOOOOqq.
    ..OOOOOOqq.
    ..oOOOOOqQ.
    ..oOOOOOqQ.
    ..oOOOOqqQ.
    ..ooOOOqqQ.
    ..xxxxxxXX.`),
  cardigan: trunk(`
    ....SSSs...
    .oooOSdvOq.
    ooOOVVVvOOq
    oOOOoVVvqOq
    oOOOoVVvqqq
    .oOOoVVvqq.
    ..oOoVVvqq.
    ..oOOVvqqQ.
    ..oOGqVvqQ.
    ..oOOqOqOQ.
    .oOGOqOqqqQ
    .xXXXXqXXXX`),
  blouse: trunk(`
    ....SSSs...
    .ooxxdxxOq.
    ooOOxxxxOOq
    oOOOOxGOOqq
    .oOOOOOOqq.
    ..oOOGOOqQ.
    ..oOOOOqQ..
    ..oOOGOqQ..
    ..ooOOqqQ..
    ..KKKKKKK..`),
  /** Hoops, on somebody who used to play. */
  jersey: trunk(`
    ....VVdSVV.....
    .ooooVVVVOOqqq.
    ooOOOOVvOOOOOqq
    oxxxxxxxxxxxXXX
    .xxxxxxxxxxXXX.
    .oOOOOOOOOOqqq.
    ..OOOOOOOOOqq..
    ..xxxxxxxxXXX..
    ..xxxxxxxXXXX..
    ..OOOOOOOOqqq..
    ..OOOOOOOOqqq..
    ..xxxxxxxXXXX..`),
  coat: trunk(`
    ....xxxxx....
    .ooooxXXXOqq.
    ooOOOxxXOOOqq
    oOOOOqxXqOOqq
    oOOOOqOqOOqqq
    .oOGOqOGOqqQ.
    ..OOOqOOOqq..
    ..oOGqOGOqq..
    ..oOOqOOOqq..
    ..oOGqOGOqq..
    ..OOOqOOOqq..
    ..oOOqOOOqQ..
    ..oOOqOOOOqQ.
    .oOOqOqOOOqQ.
    .oOOqOqOOqOqQ
    .oOqOOqOOqOqQ
    oOOqOQOOOqOqQ
    .Qqqq..qqqqQ.`, 6),
  trench: trunk(`
    ....xxxxX...
    .oooxXXXOqq.
    ooOqOVVqOoOq
    oOOoqVvqoOqq
    .oOOoqqoOqq.
    ..OGOqOGOqQ.
    ..oOOqOOqqQ.
    ..oGOqOGqqQ.
    ..KKGGKKKKK.
    ..oOqOqOqOq.
    .oOOqOqOqOqq
    .oOOqOqOOqOq
    oOOqOOQOOqOq
    oOqOOqOOqOqQ
    oOqOqQqOOqqQ
    Qqqq..qqqQqQ`, 7),
  dress: trunk(`
    .....SSSs.....
    ..ooSSdSSsqq..
    .oOOOxSSxOOqq.
    .oOOOOxxOOOqq.
    ..oOOOOOOOqq..
    ...OOOOOOqq...
    ...OOOOOOqq...
    ..xxxxxxXXXX..
    ..oOOOOOOOqq..
    .oOOOOOOOOOqq.`),
  shawl: trunk(`
    ....xxxxX....
    .xxxxxXXXXXX.
    xxxxxxxxXXXXX
    xxxxXxxxXXXXX
    .xxxXxxxXXXX.
    ..xxxXxXXXX..
    ..oqXxXxXqQ..
    ..oOqqXqqqQ..
    ..oOOqOOqqQ..
    ..oOOqOOqqQ..`),
  /** Shirt, braces and what the shirt has to go round. */
  braces: trunk(`
    ....OSSdsO.....
    .ooooOdSqOqqq..
    ooOxOOqOOOxOqq.
    oOOxOOqOOOxOqqq
    oOOxOOGOOOxOqqq
    oOOxOOqOOOxOqqq
    .oOxOOqOOOxOqq.
    .oOOxOGOOOxqqq.
    .oOOxOqOOqxqqq.
    .oOOxOqOOqxqqq.
    .oOOxOGOOqxqqq.
    ..KKKKKKGGKKK..`),
  tweed: trunk(`
    ....VsdVv....
    .ooooVxVvOqq.
    ooOOOVxvqOOqq
    oOOOqVxvqOOqq
    .oOOqVXvqOqq.
    ..OOOqGqOqq..
    ..OOqqOqqqq..
    ..OOOOqOOqq..
    ..OOOGqOOqq..
    .oOOOOqOOOqq.
    .oOOOOqOOOqq.
    .oOOOqqqOOqq.
    .Qqqq..qqqqQ.`, 1),
  /** For somebody who will grow into them. */
  dungarees: trunk(`
    ...oSdsq..
    .ooOOOOqq.
    oOuOOOuOqq
    .xuxxxuxX.
    .OUUUUUuq.
    .xUuuUUuX.
    .OUUUUuuq.
    .UUUUUuuu.
    .UUUUUUuu.`),
  waistcoat: trunk(`
    ....VsdVv....
    .VVVVVxVVvvv.
    VVOOqVxvOOvvv
    VVOOqVxvOOqvv
    .VoOOqVqOOqv.
    ..oOOOqOOqQ..
    ..oOOGqOOqQ..
    ..oOOOqOOqQ..
    ..oOOGqOqqQ..
    ..oOOOqOOqQ..
    ..oOOGqOqqQ..`),
  /** Frogs, epaulettes and a white belt: the whole band wore them once. */
  tunic: trunk(`
    ...xGGGGX...
    GGGOxxxXOGGG
    GGOOOqOOOOGG
    oOGGGGGGGOqq
    .oOOOqOOOqq.
    ..GGGGGGGq..
    ..OOOqOOOq..
    ..GGGGGGGq..
    ..OOOqOOqq..
    ..VVVGGVVv..
    .oOOOqOOqqQ.`),
  /** A bow tie at the top, a watch chain in the middle and lunch under both. */
  chain: trunk(`
    ......VVv......
    .ooooxxXxxOqqq.
    ooOOOOxXxOOOOqq
    oOOOOqVVVqOOOqq
    oOOOOOqVqOOOOqq
    oOOOOOOGOOOOOqq
    oOOOOOqqOOOOqqq
    oOOOOOOOOOOOqqq
    oOGOOOGOOOGOqqq
    oOOGGGqGGGqOqqq
    .oOOOOOOOOOqqq.
    .Qqqq...qqqqQ..`)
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
