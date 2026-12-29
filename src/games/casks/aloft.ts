/**
 * Paco on the steeple, which is a picture of its own. He is drawn as he always
 * is, looking to the right, with the steeple up the middle of the sheet, and
 * the sheet is turned over, so that he hangs on its far side with the sky behind him.
 */
import { hatOn } from './animals';
import { mouthAt, rgb, Sheet, type Paint, type Picture } from './figure';
import { bulge, FAR_JEANS, FAR_LEATHER, FAR_SKIN, HEAD, JEANS, OPEN, PAINT, RUBBER, shoe, SHIRT, SKIN, TRUNK } from './paco';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

export interface Aloft {
  /** On his head, with one arm to spare. */
  hat: boolean;
  /** Held up in it, in a clean handkerchief. */
  pancetta: boolean;
  talking: boolean;
  boot: boolean;
  shod?: boolean;
  casks: number;
  clock: number;
}

/** His cheek against the slates, and both eyes shut. */
const SQUASHED = `
  .....HHhhh....
  ...HHhhhHHhD..
  ..HHhhDhHhhDh.
  .hHhhDDhhDhHhD
  .hhhhhHHhhhhhD
  .hhDDhDSSSSDDh
  .DhhDSbbSSSbbS
  ..sSdSSSbSSbSS
  ..dsSSSSSSSSSS
  ..dSSSlllSSlls
  ...dsSuuSSnnSc
  ...dstSSScnncc
  ....dttSmmmccc
  ....dtttttmtcc
  .....ddttttt..`;
const SQUEAL = `
  ....dttMMMMccc
  ....dttMTTMtcc
  .....ddtMMtt..`;
const MEAT = `
  ...RRRRRRRRRR...
  ..RRRRRRRRRRRr..
  ..FFFFFFFFFFFr..
  ..pppPppppPppr..
  ..FFpppFFFppFr..
  ..pPppFFpppPpr..
  ..FFFFFFFFFFFr..
  .WppPpppPppppWW.
  WWWWppppppwwWWWW
  WWCWWWwwwWWWWCWw
  .WWWWWWWWWCWWWw.
  .wWCWWWWCWWWWw..
  ..wWWwWWWWwWw...
  ...ww..wWw..w...
  ........w.......`;
const COLOURS: Record<string, Paint> = {
  ...PAINT, c: rgb('#f09a86'), R: rgb('#9c3f34'), r: rgb('#6f2830'), F: rgb('#ffe6d2'), p: rgb('#e8736a'), P: rgb('#c44a50'), W: rgb('#fffdf4'), w: rgb('#c3cbe0'), C: rgb('#7fa6d8')
};

function build(p: Omit<Aloft, 'clock'> & { mouth: 0 | 1 | 2; breath: 0 | 1 }): Picture {
  const sheet = new Sheet(-1, 84, 84);
  const holds = (x: number, y: number) => {
    sheet.next();
    for (const dy of [0, 2, 4]) sheet.box(x, y + dy, 3, 1, FAR_SKIN);
    sheet.box(x, y, 2, 5, FAR_SKIN);
  };
  // What comes round from behind: a boot, or a foot, and until he has a hand free, a hand.
  sheet.next();
  if (p.shod) {
    sheet.box(9, -4, 4, 5, FAR_LEATHER);
    sheet.box(13, -6, 3, 7, FAR_LEATHER);
    sheet.box(16, -6, 1, 7, rgb('#3d2417'));
  } else if (p.boot) {
    sheet.box(9, -4, 4, 5, RUBBER);
    sheet.box(13, -7, 4, 8, RUBBER);
    sheet.box(17, -7, 1, 8, rgb('#e6dcc4'));
  } else {
    sheet.box(9, -4, 4, 4, FAR_SKIN);
    sheet.box(13, -7, 3, 7, FAR_SKIN);
  }
  if (!p.hat) holds(4, -22);

  // The legs go round it as they would round a tree.
  sheet.limb(6, FAR_JEANS, -11, -7, -6, -10);
  if (p.casks) bulge(sheet, -13, -4, FAR_JEANS);
  sheet.limb(6, JEANS, -10, -6, -3, -10);
  sheet.limb(5, JEANS, -3, -10, 8, -9);
  sheet.join();
  if (p.casks > 1) bulge(sheet, -6, -6, JEANS);
  shoe(sheet, true, false, 11, -8, false);

  const top = -21;
  if (p.hat) {
    // The spare arm, on the side of the sky.
    const [ex, ey, hx, hy] = p.pancetta ? [-20, top + 8, -27, top + 2] : [-21, top - 1, 0, 0];
    if (p.pancetta) {
      sheet.limb(3, FAR_SKIN, ex, ey, hx, hy);
      sheet.box(hx - 2, hy - 2, 5, 3, FAR_SKIN);
      draw(sheet, COLOURS, rowsOf(MEAT), hx - 8, hy - 13);
    }
    sheet.limb(5, SHIRT, -14, top + 4, ex, ey);
  }
  draw(sheet, PAINT, rowsOf(TRUNK).slice(0, 13).map(r => (p.hat ? [...r].reverse().join('') : r)), -17, top);

  if (p.hat) {
    const rows = rowsOf(HEAD);
    if (p.mouth) rows.splice(-3, 3, ...rowsOf(OPEN[p.mouth]));
    // He looks the other way, at whoever is looking.
    draw(sheet, PAINT, rows.map(r => [...r].reverse().join('')), -18, top - 13 - p.breath);
    hatOn(sheet, -11, top - 9 - p.breath, true);
    if (!p.pancetta) {
      sheet.limb(3, SKIN, -21, top - 2, -21, top - 7);
      sheet.box(-23, top - 10, 4, 4, SKIN);
      sheet.box(-20, top - 9, 3, 2, SKIN);
    }
  } else {
    const rows = rowsOf(SQUASHED);
    if (p.mouth) rows.splice(-3, 3, ...rowsOf(SQUEAL));
    draw(sheet, COLOURS, rows, -14, top - 13);
  }

  // And the near arm right round the front of it.
  const y = top + 5;
  sheet.limb(3, SKIN, -1, y + 1, 6, y - 2);
  sheet.box(5, y - 4, 4, 4, SKIN);
  sheet.box(8, y - 4, 1, 1, SKIN[0]);
  sheet.box(8, y - 2, 1, 1, SKIN[0]);
  sheet.limb(5, SHIRT, -9, y, -2, y + 2);
  sheet.next();
  sheet.box(-1, y - 1, 2, 5, SHIRT[0]);
  return sheet.finish();
}

const kept = new Map<string, Picture>();

export function aloftPicture(p: Aloft): Picture {
  const look = { hat: p.hat, pancetta: p.pancetta, talking: p.talking, boot: p.boot, shod: !!p.shod, casks: p.casks, mouth: mouthAt(p), breath: (p.hat && Math.sin(p.clock * 1.9) > 0.2 ? 1 : 0) as 0 | 1 };
  const key = Object.values(look).join();
  let picture = kept.get(key);
  if (!picture) kept.set(key, (picture = build(look)));
  return picture;
}

/** For the test. */
export const ALOFT: readonly Drawing[] = drawings(COLOURS, SQUASHED, SQUEAL, MEAT);
