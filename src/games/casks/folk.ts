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
    ...xxxxX...
    .ooxQQXXOq.
    ooOOXXXOOqq
    oOOOOOOOOqq
    oOOOOOOqOqQ
    oOOOqOqOOqQ
    oOOOOqOOqqQ
    oOOOqOOOqqQ
    .OOOOOOqqQ.
    .oOOOqqOqQ.
    .ooOqOOOqQ.
    .xXxXxXxXX.`),
  cardigan: trunk(`
    ....SSSs...
    .ooOSSdvOq.
    ooOOVdVvOOq
    oOOOqVVvqOq
    oOOOqVVvqqQ
    oOOOQVVvQqQ
    .oOOqVVvqq.
    .oOOGqVvqQ.
    .oOOqOqOqQ.
    .oOOGOqOqQ.
    oOOOOqOOqqQ
    xXXXXqXXXXX`),
  blouse: trunk(`
    ....SSSs...
    .ooxxdxxOq.
    ooOxXxXxOOq
    oOOOxGXOOqQ
    oOOqOGOqOqQ
    oOOOqGOOqqQ
    .oOOqGqOqQ.
    .ooOOGqqqQ.
    ..oOqGOqQ..
    ..KKKKKKK..`),
  /** Hoops, on somebody who used to play. */
  jersey: trunk(`
    ....VVdSVV.....
    .oooOVVVVOOqq..
    oOOOOOVvOOOOqq.
    oxxxxxxxxxxxXX.
    oxxxxxxxxxxXXX.
    oOOOOOOOOOqOOqq
    oOOOOOOOOqOOOqq
    xxxxxxxxxxxxXXX
    xxxxxxxxxxxXXXX
    oOOOOOqOOOOOqqq
    .OOOqqOOOOOqqq.
    .xxxxxxxxxxXXX.`),
  coat: trunk(`
    ....xxxxx....
    .oooxXXXXOqq.
    ooOOxxXXOOOqq
    oOOqOxXqOOqqq
    oOOOqOqOOOqqQ
    oOOGOqOGOOqqQ
    oOOOOqOOOqqQQ
    .oOGOqOGOqqQ.
    .oOOOqOOqqqQ.
    .oOGOqOGOqqQ.
    oOOOOqOqqqqqQ
    oOOqOqOOOOqqQ
    oOOqOqOOqOqqQ
    oOOqOqOOqOqqQ
    oOqOOqOOqOOqQ
    oOqOOQOOqOOqQ
    oOqOqQqOOqOqQ
    .Qqqq.qqqQqQ.`, 6),
  trench: trunk(`
    ....xxxxX...
    .oooxXXXOqq.
    oOoqOVVqOoOq
    oOOoqVvqoOqq
    oOOOoqqoOqqQ
    .oOGOqOGOqQ.
    .oOOOqOOqqQ.
    .oOGOqOGqqQ.
    .KKKGGKKKKK.
    .oOqOqOqOqQ.
    oOOqOqOqOqqQ
    oOOqOqOOqOqQ
    oOqOOqOOqOqQ
    oOqOOQOOqOqQ
    oOqOqQqOOqqQ
    Qqqq..qqqQqQ`, 7),
  dress: trunk(`
    .....SSSs.....
    ..ooSSdSSsqq..
    .oOOOxSSxOOqq.
    oOOOOOxxOOOOqq
    oOOOOOOOOOOqqQ
    oOOqqOOOqqOqqQ
    oOOOOqOOOOOqqQ
    .oOOOOqOOOqqQ.
    .xxxxxxxxXXXX.
    .oOqOOOqOOqqQ.`),
  shawl: trunk(`
    ....xxxxX....
    ..xxxxXXXXX..
    .xxxxXxxxXXX.
    xxxxXxxxXxXXX
    xxxXxxxxXxXXX
    .xxXxxxXxXXX.
    .oqXxXxXXqqQ.
    .oOqqXXXqqqQ.
    .oOOqqXqOqqQ.
    .oOOOqOqOqqQ.`),
  /** Shirt, braces and what the shirt has to go round. */
  braces: trunk(`
    ....OSSdsO.....
    .oooOOdSqOxqq..
    oOOxOOqOOOxOqq.
    oOOxOOqOOOxOOqq
    oOOxOOGOOOxOOqQ
    oOOxOqOqOOxOOqQ
    oOOxOOqOOOxOqqQ
    oOOOxOGOOOOxqqQ
    oOOOxOqOOOqxqqQ
    oOOOxOqOOqOxqQ.
    .qOOxOGqqOOxqQ.
    ..KKKKKKKGGKK..`),
  tweed: trunk(`
    ....VsdVv....
    .oooVVxVvOqq.
    oOOqOVxvqOOqq
    oOOOqVxvqOOqQ
    oOOOqVXvqOOqQ
    oOOOOqGqOOqqQ
    oOOOqqOOVvqqQ
    .OOOOqOOqqqQ.
    .OOOOGOOOOqQ.
    oOqqqqOqqqqqQ
    oOOOOqOOOOqqQ
    oOOOqqqOOOqqQ
    .Qqqq..qqqqQ.`, 1),
  /** For somebody who will grow into them. */
  dungarees: trunk(`
    ...oSdsq..
    .oOOOOOqq.
    oOuOOOuOqq
    xxuxxxuxXX
    oOUUUUUuOq
    xxUuuUUuXX
    .OUUUUuuq.
    .uUUUUuuu.
    .UUUUUUuu.`),
  waistcoat: trunk(`
    ....VsdVv....
    .VVVVVxVVvv..
    VVOOVxxVOOvvv
    VVOOqVxvOOqvv
    VVoOOqVqOOqvv
    .VoOOOqOOqqv.
    ..oOOGqOOqQ..
    ..oOOOqOOqQ..
    ..oOqGqOqqQ..
    ..oOOOqOOqQ..
    ..oOOqGqOqQ..`),
  /** Frogs, epaulettes and a white belt: the whole band wore them once. */
  tunic: trunk(`
    ...xGGGGX...
    GGGOxxxXOGGG
    GGOOOqOOOOGG
    oOGGGGGGGOqq
    oOOOOqOOOqqQ
    oOGGGGGGGqqQ
    .oOOOqOOOqQ.
    .oGGGGGGGqQ.
    .oOOOqOOqqQ.
    .VVVVGGVVVv.
    .oOOOqOOqqQ.`),
  /** A bow tie at the top, a watch chain in the middle and lunch under both. */
  chain: trunk(`
    ......VVv......
    .oooOxxXxxOqqq.
    ooOOOOxXxOOOOqq
    oOOOOqVVVqOOOqq
    oOOOOOqVqOOOOqQ
    oOOOOOOGOOOOOqQ
    oOOOOOqqOOOOqqQ
    oOOGOOOGOOOGqqQ
    oOOOGGGqGGGOqqQ
    oOOOOOOGOOOOqqQ
    .oOOOqqqqOOqqQ.
    .QqOq...qOqqQ..`)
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
