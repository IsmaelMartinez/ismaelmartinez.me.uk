/** Carme, the butcher: three generations of it in her arms, and a carrot in her pocket. */
import { ramp, rgb, Sheet, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { arm as sleeved, crease, facet, farOf, hand as palmed, shank, shoe, tonesOf, type Grip } from './limbs';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

/* W v  her cap    R r  the band of it, and of her lips    H h x  hair that was as dark as her daughter's    f  a freckle    o  an earring */
const HEAD = rowsOf(`
  ....WWWWWWWv..
  ...WWWWWWWWv..
  ...BBBBBBBBb..
  .hHHhhhhhhhx..
  hHhhhxSSSSSS..
  hhhhxSxxSSxx..
  hHhxdSSkSSkS..
  hhhxsSSkSSkSn.
  .xxddSSSSSSnn.
  ..ordpSSSSpnn.
  ...ddrSSSSRs..
  ...ddSRRRRSS..
  ...ddSSSSSSd..`);
const MOUTHS = [[], rowsOf(`
  ...ddrSRRRRRs.
  ...ddSMTTMSS..`), rowsOf(`
  ...ddpREEEERs.
  ...ddSMMMMSS..
  ...ddSRRRRSd..`)];
/** With a peg on her nose, which has never stopped anybody smiling. */
const PEGGED = rowsOf(`
  hhhxsSSkSSkSS.
  .xxddSSSSSSSS.
  ..ordpSSSSSp..`);
const CLOSED = rowsOf('hHhxdSSSSSSS.. hhhxsSxxSSxxn.');
/* Q q u  her blouse, and N n A a  the stripes of an apron with nothing on it, ever. D d  her neck, and what her chin keeps from the light */
const TRUNK = rowsOf(`
  .......DDdsSs.......
  ...QQQQnDDdsQqqqu...
  ..QQQqqnADDdAnqquu..
  ..QQqqqnAAAaAnnquu..
  ..QQqqqnAAAaAnnquu..
  ..QQqqnnAAAaAnnquu..
  ..QQqqnnAAAaAnnNuu..
  ...qqunnAAAaAnnNN...
  ....uuNNAAAaaNNNu...
  ....uuNNaaaaaNNNu...
  ...BBBBBBBBBBBBbbb..
  ...NNaaNNNaaaNNaNN..
  ...nnAAnnnAAannaaN..
  ..nnAAnnnAAAnnaaNN..
  ..nnAAnnnAAAnnaaNN..
  ..nnAAnnnAAAnnaaNN..
  ..aaaaaaaaaaaaNNNN..`);
const PAINT: Record<string, Paint> = {
  D: rgb('#b66d49'), N: rgb('#496d92'),
  W: rgb('#ffffff'), v: rgb('#b6b6db'), B: rgb('#4992b6'), b: rgb('#246d92'), H: rgb('#b69292'), h: rgb('#926d6d'), x: rgb('#6d4949'),
  S: rgb('#ffdbb6'), s: rgb('#ffb692'), d: rgb('#b66d49'), n: rgb('#6d92b6'), p: rgb('#ff9292'), k: [36, 0, 36], o: rgb('#ffb624'), R: rgb('#db4949'), r: rgb('#db926d'), M: [109, 0, 36], T: rgb('#db6d6d'), E: [255, 255, 255],
  y: rgb('#ffb66d'), Y: rgb('#b66d24'), Q: rgb('#ffffff'), q: rgb('#dbdbdb'), u: rgb('#9292b6'), A: rgb('#ffffff'), a: rgb('#b6b6db')
};
/** The same letters for her face, where an n is a nose. */
const FACE = { ...PAINT, n: rgb('#ffdbb6') };
const SKIN: Ramp = [rgb('#ffdbb6'), rgb('#ffb692'), rgb('#b66d49')];
const FAR_SKIN: Ramp = [rgb('#ffb692'), rgb('#db9249'), rgb('#924924')];
const SLEEVE: Ramp = [rgb('#ffffff'), rgb('#dbdbdb'), rgb('#9292b6')];
const FAR_SLEEVE: Ramp = [rgb('#dbdbdb'), rgb('#b6b6b6'), rgb('#6d6d92')];
const SKIRT: Ramp = [rgb('#6d6d92'), rgb('#49496d'), rgb('#242449')];
const SHOE = ramp('#6a443a', '#40282a');
const SOLE = rgb('#241a22');
/* What is left of whatever it was dusted off. */
const DUSTER = rowsOf(`
  .....Pp......
  ..Pp.Ppp.Pp..
  .PPppPppPppr.
  .PpppPppppprr
  Pppr.Pppr.prr
  Ppprrpppr.prr
  .prrppprrpprr
  ..rrrpprrprr.
  ....rrprrr...
  .....rrr.....`);
const DUSTER_PAINT: Record<string, Paint> = { P: rgb('#ffb59a'), p: rgb('#e2796a'), r: rgb('#9c4050') };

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
  const arm = (near: boolean, elbow: readonly [number, number], to: readonly [number, number], grip?: Grip) => {
    const [x, y] = [near ? -7 : 7, up + 4];
    // Rolled up since six this morning.
    sleeved(sheet, { from: [x, y], elbow: [x + elbow[0], y + elbow[1]], hand: [x + to[0], y + to[1]], sleeve: near ? SLEEVE : FAR_SLEEVE, skin: near ? SKIN : FAR_SKIN, w: 5, bare: 4, ends: 'rolled', grip });
    return [x + to[0], y + to[1]] as const;
  };
  if (floor) {
    // Her skirt goes over both knees, and there is a clog at the end of each leg with its sole to whoever comes in.
    const c = tonesOf(SKIRT);
    const clog = (x: number, near: boolean) => {
      const l = tonesOf(near ? SHOE : farOf(SHOE));
      sheet.next();
      facet(sheet, l[1], x, -7, x + 3, -9, x + 4, -8, x + 4, 0, x, 0);
      facet(sheet, l[0], x, -7, x + 2, -9, x + 2, 0, x, 0);
      sheet.box(x + 4, -8, 1, 9, SOLE);
    };
    shank(sheet, { hip: [8, -6], knee: [14, -7], foot: [20, -5], skin: FAR_SKIN, w: 4 });
    clog(21, false);
    sheet.next();
    facet(sheet, c[3], 2, -9, 13, -10, 15, -4, 2, 0);
    shank(sheet, { hip: [6, -2], knee: [10, -2], foot: [15, -1], skin: SKIN, w: 4 });
    clog(15, true);
    sheet.next();
    facet(sheet, c[1], -8, -7, 4, -7, 11, -5, 12, 1, -9, 1);
    facet(sheet, c[0], -8, -7, 4, -7, 11, -5, 4, -4, -8, -4);
    facet(sheet, c[3], -9, -1, 12, -1, 12, 1, -9, 1);
    crease(sheet, c[3], 3, -4, 8, -1);
  } else if (!m.sitting) {
    const step = m.phase === null ? 0 : Math.sin((m.phase / 16) * Math.PI * 2) * 5;
    const lifts = m.phase === null ? 0 : Math.cos((m.phase / 16) * Math.PI * 2);
    for (const [x, by, near] of [[4, step, false], [-3, -step, true]] as const) {
      const rise = Math.max(0, near ? -lifts : lifts) * 2;
      shank(sheet, { hip: [x, hip + 5], knee: [x + by * 0.6 + 1, -7], foot: [x + by, -3 - rise], skin: near ? SKIN : FAR_SKIN, w: 4 });
      shoe(sheet, near ? SHOE : farOf(SHOE), SOLE, x + by, -rise);
    }
    const c = tonesOf(SKIRT);
    sheet.next();
    facet(sheet, c[1], -7, hip + 4, 8, hip + 4, 9, -5, -9, -5);
    facet(sheet, c[0], -7, hip + 4, -3, hip + 4, -6, -5, -9, -5);
    facet(sheet, c[3], 4, hip + 4, 8, hip + 4, 9, -5, 5, -5);
  }
  const planted = m.sitting && (m.arms === 'down' || m.arms === 'hips');
  const [ne, nh, fe, fh, held = 'fist'] = floor ? ([[-4, 6], [3, 8], [4, 5], [2, 7], 'fist'] as const)
    : m.arms === 'up' ? ([[-7, -3], [-6, -14], [7, -3], [7, -14], 'open'] as const)
    : planted ? ([[-6, 4], [-2, 9], [5, 4], [3, 9], 'flat'] as const)
    : m.arms === 'hips' ? ([[-8, 4], [0, 8], [7, 4], [0, 8]] as const)
    : m.arms === 'fold' || m.arms === 'hold' ? ([[-3, 6], [9, 4], [3, 6], [-6, 6]] as const)
    : m.talking ? ([[-8, 4], [0, 8], [5, 5], [11, -1 - m.lift]] as const)
    : ([[-3, 6], [-3, 14], [3, 6], [3, 13], 'loose'] as const);
  if (!duster) arm(false, fe, fh, m.talking && !floor && !planted && m.arms === 'down' ? 'palm' : held);
  draw(sheet, { ...PAINT, n: rgb('#6d92b6') }, floor || m.sitting ? TRUNK.slice(0, 13) : TRUNK, -10, up);
  if (!floor) {
    // Her elevenses.
    sheet.next();
    for (const [x, y] of [[3, 7], [5, 7], [4, 8]]) sheet.box(x, up + y, 1, 2, rgb('#5fae52'));
    sheet.box(3, up + 10, 3, 2, rgb('#f0893c'));
    sheet.box(4, up + 12, 1, 1, rgb('#b9552c'));
  }
  const rows = [...HEAD];
  if (peg) rows.splice(7, 3, ...PEGGED);
  if (m.mouth) rows.splice(10, MOUTHS[m.mouth].length, ...MOUTHS[m.mouth]);
  if (m.blink) rows.splice(6, 1, CLOSED[0]);
  if (m.blink && !peg) rows.splice(7, 1, CLOSED[1]);
  draw(sheet, FACE, rows, -7, up - 12);
  if (peg) {
    sheet.next();
    sheet.box(4, up - 6, 6, 2, PAINT.y);
    sheet.box(4, up - 3, 6, 2, PAINT.y);
    sheet.box(5, up - 4, 1, 1, PAINT.Y);
    sheet.box(8, up - 4, 1, 1, [146, 146, 182]);
    sheet.box(9, up - 6, 1, 2, PAINT.Y);
    sheet.box(9, up - 3, 1, 2, PAINT.Y);
  }
  if (duster) {
    // Whatever it is, it has a feather in its ear by now.
    const [x, y] = arm(false, [6, 2], [12, -5 - m.lift]);
    const wood = ramp('#96583c');
    sheet.limb(2, wood, x - 2, y + 3, x + 4, y - 6);
    draw(sheet, DUSTER_PAINT, DUSTER, x, y - 16);
    palmed(sheet, FAR_SKIN, x, y, 'fist');
  }
  arm(true, ne, nh, held);
  return sheet.finish();
}

const made = (how: How, tall: number, wide = 1.2): Look => ({ own: m => carme(m, how), tall, wide });
export const CARME = { stands: made({}, 0.62), floor: made({ floor: true }, 0.4, 1.6), opens: made({ peg: true, duster: true }, 0.62), pegged: made({ peg: true }, 0.62) } as const;
/** For the test. */
export const CARMES: readonly Drawing[] = [...drawings(FACE, HEAD, PEGGED, CLOSED, ...MOUTHS), ...drawings(PAINT, TRUNK), ...drawings(DUSTER_PAINT, DUSTER)];
