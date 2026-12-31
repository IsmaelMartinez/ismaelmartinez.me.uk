/** Carme, the butcher: three generations of it in her arms, and a carrot in her pocket. */
import { ramp, rgb, Sheet, type Look, type Moment, type Paint, type Picture } from './figure';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

/* W v  her cap    R r  the band of it, and of her lips    H h x  hair that was as dark as her daughter's    f  a freckle    o  an earring */
const HEAD = rowsOf(`
  .....WWWWWWWv...
  ....WWWWWWWWWv..
  ....WWWWWWWWWv..
  ....BBBBBBBBBb..
  ..hHHhhhhhhhhx..
  .hHhhhxSSSSSSx..
  hHhhhxSSSSSSSS..
  hhhhxdSxxSSSxx..
  hHhxdSSSkSSSkS..
  hhhxsdSSkSSSkSn.
  .xxddsSSSSSSSnn.
  ...ordppSSSSpnn.
  ....ddrSSSSSRs..
  .....ddSRRRRSd..
  ......ddsSSSd...`);
const MOUTHS = [[], rowsOf(`
  ....ddpSRRRRRs..
  .....ddSMTTMSd..`), rowsOf(`
  ....ddpSREEERs..
  .....ddSMMMMSd..
  ......ddRRRRd...`)];
/** With a peg on her nose, which has never stopped anybody smiling. */
const PEGGED = rowsOf(`
  hhhxsdSSkSSSkSS.
  .xxddsSSSSSSSSS.
  ...ordppSSSSSp..`);
const CLOSED = rowsOf('hHhxdSSSSSSSSS.. hhhxsdSxxSSSxxn.');
/* Q q u  her blouse, and N n A a  the stripes of an apron with nothing on it, ever. J j  a carrot */
const TRUNK = rowsOf(`
  .......ddsSSs.......
  ....QQQQdSSSqQu.....
  ..QQQqqnnAdAAqqqu...
  .QQqqqqnnAAnnqqqqu..
  .QqqqqqnnAAnnAqqqu..
  QQqqqqnnAAAnnAAqqqu.
  QqqqqnnnAAAnnAAaqqu.
  QqqqqnnnAAAnnAAaqqu.
  uqqqqnnnAAAnnAAaqqu.
  .uqqnnnnAAAnnAAannu.
  ..uqBBBBBBBBBBBBBb..
  ..unnAAAnnnAAnnnaa..
  ..nnnAAAnnnAAnnnaan.
  .nnnAAAAnnnAAAnnaan.
  .nnnAAAAnnnAAAnnaan.
  .nnnAAAAnnnAAAnnnaan
  .nnnAAAAnnnAAAnnnaan
  .aaaaaaaaaaaaaaaaaaa`);
const PAINT: Record<string, Paint> = {
  W: rgb('#ffffff'), v: rgb('#c8d0dc'), B: rgb('#3f6a9c'), b: rgb('#2b4a74'), H: rgb('#b9a49c'), h: rgb('#84625a'), x: rgb('#4e3438'),
  S: rgb('#f6cba9'), s: rgb('#e2aa86'), d: rgb('#b97f66'), n: rgb('#5f88b8'), p: rgb('#ec9a88'), k: [40, 28, 44], o: rgb('#f0c04c'), R: rgb('#c04a4a'), r: rgb('#cf8a72'), M: [92, 26, 40], T: rgb('#dc6a66'), E: [252, 246, 234],
  y: rgb('#e6b066'), Y: rgb('#b97c3c'), Q: rgb('#ffffff'), q: rgb('#e6e2e0'), u: rgb('#a8a4b8'), A: rgb('#fbf8ee'), a: rgb('#bcc4d4')
};
/** The same letters for her face, where an n is a nose. */
const FACE = { ...PAINT, n: rgb('#ffdcc0') };
const SKIN = ramp('#f4c4a2', '#cc9074');
const FAR_SKIN = ramp('#dda586', '#b87f68');
const SLEEVE = ramp('#f2eeea', '#c4c0cc');
const FAR_SLEEVE = ramp('#cfcbd4', '#a8a4b8');
const SKIRT = ramp('#41506e', '#2e3a56');
const SHOE = ramp('#5a3a34', '#3c2628');

interface How {
  /** A peg on her nose, and a duster for whoever has been hanging about. */
  peg?: boolean;
  duster?: boolean;
  /** On the floor of her own shop, with her legs out in front of her. */
  floor?: boolean;
}

export function carme(m: Moment, { peg, duster, floor }: How = {}): Picture {
  const sheet = new Sheet(m.face);
  const hip = floor ? -5 : m.sitting ? 0 : -14;
  const up = hip - 11 - m.breath;
  const arm = (near: boolean, elbow: readonly [number, number], hand: readonly [number, number]) => {
    const [x, y] = [near ? -7 : 7, up + 4];
    const [ex, ey, hx, hy] = [x + elbow[0], y + elbow[1], x + hand[0], y + hand[1]];
    sheet.limb(4, near ? SKIN : FAR_SKIN, ex, ey, hx, hy);
    sheet.limb(6, near ? SLEEVE : FAR_SLEEVE, x, y, ex, ey);
    // Rolled up since six this morning.
    sheet.box(ex - 3, ey + 1, 6, 1, near ? SLEEVE[0] : FAR_SLEEVE[0]);
    sheet.next();
    sheet.box(hx - 1, hy - 2, 4, 4, near ? SKIN : FAR_SKIN);
    return [Math.round(hx), Math.round(hy)] as const;
  };
  if (floor) {
    sheet.limb(6, SKIRT, 2, -3, 12, -4);
    sheet.limb(4, FAR_SKIN, 12, -4, 18, -2);
    sheet.next();
    sheet.box(18, -7, 3, 7, SHOE);
    sheet.limb(7, SKIRT, 0, -3, 10, -3);
    sheet.limb(4, SKIN, 10, -2, 15, -1);
    sheet.next();
    sheet.box(15, -6, 3, 7, SHOE);
  } else if (!m.sitting) {
    const step = m.phase === null ? 0 : Math.sin((m.phase / 16) * Math.PI * 2) * 5;
    for (const [x, by, skin] of [[3, step, FAR_SKIN], [-3, -step, SKIN]] as const) {
      const [kx, ky] = joint(x, hip + 2, x + by, -2, 6, 6, 1);
      sheet.limb(4, skin, x, hip + 2, kx, ky, x + by, -3);
      sheet.next();
      sheet.box(x + by - 2, -2, 6, 2, SHOE);
      sheet.box(x + by - 2, 0, 7, 1, rgb('#241a22'));
    }
    sheet.next();
    sheet.taper(SKIRT, hip, -8, 9, -4, -9, 10);
  }
  const planted = m.sitting && (m.arms === 'down' || m.arms === 'hips');
  const [ne, nh, fe, fh] = floor ? ([[-3, 6], [6, 9], [3, 5], [6, 7]] as const)
    : m.arms === 'up' ? ([[-7, -5], [-6, -15], [7, -5], [7, -15]] as const)
    : planted ? ([[-4, 5], [-1, 9], [4, 5], [2, 9]] as const)
    : m.arms === 'hips' ? ([[-7, 5], [-1, 9], [6, 5], [1, 9]] as const)
    : m.arms === 'fold' || m.arms === 'hold' ? ([[-3, 6], [10, 5], [3, 6], [-8, 5]] as const)
    : m.talking ? ([[-5, 5], [-1, 10], [5, 5], [9, 2 - m.lift]] as const)
    : ([[-3, 6], [-2, 12], [3, 6], [3, 12]] as const);
  if (m.arms === 'fold') arm(false, fe, fh);
  else if (!duster) arm(false, fe, fh);
  draw(sheet, { ...PAINT, n: rgb('#6f94c0') }, floor || m.sitting ? TRUNK.slice(0, 13) : TRUNK, -10, up);
  if (!floor) {
    // Her elevenses.
    sheet.next();
    sheet.box(4, up + 8, 2, 3, rgb('#5fae52'));
    sheet.box(4, up + 11, 2, 2, rgb('#e8843c'));
  }
  const rows = [...HEAD];
  if (peg) rows.splice(9, 3, ...PEGGED);
  if (m.mouth) rows.splice(12, MOUTHS[m.mouth].length, ...MOUTHS[m.mouth]);
  if (m.blink) rows.splice(8, 1, CLOSED[0]);
  if (m.blink && !peg) rows.splice(9, 1, CLOSED[1]);
  draw(sheet, FACE, rows, -8, up - 13);
  if (peg) {
    sheet.next();
    sheet.box(5, up - 5, 6, 2, PAINT.y);
    sheet.box(5, up - 2, 6, 2, PAINT.y);
    sheet.box(6, up - 3, 1, 1, PAINT.Y);
    sheet.box(9, up - 3, 1, 1, [150, 160, 176]);
    sheet.box(10, up - 5, 1, 2, PAINT.Y);
    sheet.box(10, up - 2, 1, 2, PAINT.Y);
  }
  if (duster) {
    // Whatever it is, it has a feather in its ear by now.
    const [x, y] = arm(false, [5, 1], [10, -5 - m.lift]);
    sheet.limb(2, ramp('#96583c'), x, y, x + 5, y - 6);
    for (const [dx, dy] of [[4, -13], [8, -13], [2, -10], [10, -10], [6, -15], [6, -10]]) {
      sheet.next();
      sheet.box(x + dx, y + dy, 5, 5, ramp('#e98c74', '#b0504c'));
    }
  }
  arm(true, ne, nh);
  return sheet.finish();
}

const made = (how: How, tall: number, wide = 1.2): Look => ({ own: m => carme(m, how), tall, wide });
export const CARME = { stands: made({}, 0.62), floor: made({ floor: true }, 0.4, 1.6), opens: made({ peg: true, duster: true }, 0.62), pegged: made({ peg: true }, 0.62) } as const;
/** For the test. */
export const CARMES: readonly Drawing[] = [...drawings(FACE, HEAD, PEGGED, CLOSED, ...MOUTHS), ...drawings(PAINT, TRUNK)];
