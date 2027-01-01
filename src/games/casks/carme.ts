/** Carme, the butcher: three generations of it in her arms, and a carrot in her pocket. */
import * as body from './body';
import { rgb, Sheet, stepAt, type Foot, type Look, type Moment, type Paint, type Picture } from './figure';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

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
const PAINT: Record<string, Paint> = {
  W: rgb('#ffffff'), v: rgb('#c8d0dc'), B: rgb('#3f6a9c'), b: rgb('#2b4a74'), H: rgb('#b9a49c'), h: rgb('#84625a'), x: rgb('#4e3438'),
  S: rgb('#f6cba9'), s: rgb('#e2aa86'), d: rgb('#b97f66'), n: rgb('#5f88b8'), p: rgb('#ec9a88'), k: [40, 28, 44], o: rgb('#f0c04c'), R: rgb('#c04a4a'), r: rgb('#cf8a72'), M: [92, 26, 40], T: rgb('#dc6a66'), E: [252, 246, 234],
  y: rgb('#e6b066'), Y: rgb('#b97c3c')
};
/** The same letters for her face, where an n is a nose. */
const FACE = { ...PAINT, n: rgb('#ffdcc0') };
const SKIN = body.mat('#6b382c #b97f66 #efb592 #ffd8bb');
const BLOUSE = body.matOf('#e2dde0', '#b2abc0');
const SKIRT = body.matOf('#46557f', '#2b3358');
const APRON = body.matOf('#f4efe2', '#c6c9da');
const STRIPE = body.matOf('#6a8cba', '#45608c');
const CLOG = body.matOf('#6a443a', '#40282a');
const WOOD = body.matOf('#96583c', '#6a3a28');
/* A clog on its heel with its toe up, seen from the side: the leather of it, and the wood it stands on. */
const UPPER = ['.kkkk', 'kllsk', 'klssk', 'klsdk', '.kksk', '..kdk', '...kk'];
const SOLE = ['kk.', 'llk', 'lsk', 'lsk', 'lsk', 'ssk', 'kk.'];
const BEECH = body.matOf('#d9a764', '#a8743f');
/** Half a step of hers, which is what her skirt allows. */
const STEP = 5;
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

/** A striped apron: the white of it, and the blue over every other part of that. */
function striped(sheet: Sheet, shape: body.Shape): void {
  const on = body.paint(sheet, shape, APRON, { onto: true, dim: 0.22 });
  for (let x = -14; x < 16; x += 5) body.paint(sheet, body.both(on, body.poly([x, -50], [x + 2, -50], [x + 2, 8], [x, 8])), STRIPE, { flat: 2, patch: true });
}

export function carme(m: Moment, { peg, duster, floor }: How = {}): Picture {
  const sheet = new Sheet(m.face, 80);
  const walking = m.phase !== null && !floor && !m.sitting;
  const u = walking ? m.phase! / 16 : 0;
  const near: Foot = walking ? stepAt(u, STEP, 3) : { x: -5, up: 0, as: 'flat' };
  const far: Foot = walking ? stepAt(u + 0.5, STEP, 3) : { x: 6, up: 0, as: 'flat' };
  const bob = walking ? Math.round(Math.abs(near.x - far.x) / (2 * STEP)) : 0;
  const hip = floor ? -5 : m.sitting ? 1 : -22 + bob;
  const up = floor ? -22 - m.breath : m.sitting ? -14 - m.breath : hip - 16 - m.breath;
  // Sat down she leans back, to leave the legs their room.
  const cx = floor ? -5 : 0;
  type By = readonly [number, number];
  const arm = (close: boolean, elbow: By, to: By, grip: body.HandName = 'fist') => {
    const [x, y] = [cx + (close ? -8 : 8), up + 4];
    const wrist = [x + to[0], y + to[1]] as const;
    // Rolled up since six this morning.
    body.arm(sheet, { shoulder: [x, y], elbow: [x + elbow[0], y + elbow[1]], wrist, sleeve: BLOUSE, skin: SKIN, widths: [7.4, 6.8, 5.4], to: 0.2, grip, flip: !close && grip === 'hang', far: !close });
    return wrist;
  };
  const planted = m.sitting && (m.arms === 'down' || m.arms === 'hips');
  const speaks = m.talking && !floor && !planted && m.arms === 'down';
  const [ne, nh, fe, fh, held = 'fist'] = floor ? ([[-4, 8], [-5, 16], [4, 7], [5, 10], 'flat'] as const)
    : m.arms === 'up' ? ([[-9, -2], [-9, -15], [9, -2], [9, -15], 'open'] as const)
    : planted ? ([[-5, 5], [0, 10], [5, 5], [1, 10], 'flat'] as const)
    : m.arms === 'hips' ? ([[-6, 7], [1, 12], [6, 7], [-1, 12]] as const)
    : m.arms === 'fold' || m.arms === 'hold' ? ([[-3, 10], [10, 8], [3, 7], [-10, 6]] as const)
    : speaks ? ([[-6, 7], [1, 12], [6, 7], [13, 1 - m.lift]] as const)
    : ([[-4, 8], [-4, 16], [4, 8], [4, 16], 'hang'] as const);
  // A hand held out, or laid across her, is drawn after the rest of her, or it goes behind it.
  const forward = speaks || m.arms === 'fold' || m.arms === 'hold' || planted || !!floor;
  const farArm = () => arm(false, fe, fh, speaks ? 'palm' : held);
  if (!duster && !forward) farArm();
  if (!floor && !m.sitting) {
    for (const [f, x, back] of [[far, 3.5, true], [near, -3.5, false]] as const) {
      const ankle = [f.x, -2 - f.up] as const;
      body.shank(sheet, { hip: [x, -14], knee: [(x + ankle[0]) / 2 + 0.5, -8], ankle, cloth: SKIN, far: back });
      body.shoe(sheet, f.as, f.x, -Math.round(f.up), CLOG, back);
    }
  }
  body.neck(sheet, [cx, up - 2], SKIN);
  const trunk: body.Torso = { top: [cx, up], hem: [cx, floor ? -6 : hip + 1], sh: 10, waist: 8, low: 9 };
  const blouse = body.torso(sheet, trunk, BLOUSE);
  body.collar(sheet, [cx, up], BLOUSE);
  const waist = floor ? -10 : m.sitting ? up + 12 : hip - 1;
  if (floor) {
    // Two legs straight out, one above the other with the floor between them, and her skirt in one piece over the lap.
    const clog = (x: number, y: number) => {
      body.stamp(sheet, UPPER, x, y, CLOG);
      body.stamp(sheet, SOLE, x + 4, y, BEECH);
    };
    body.shank(sheet, { hip: [10, -11], knee: [14, -11], ankle: [19, -11], cloth: SKIN, far: true });
    clog(17, -14);
    body.paint(sheet, body.poly([-11, -10], [4, -11], [11, -14], [13, -8], [8, -6], [13, -6], [13, 1], [-9, 1], [-13, -3]), SKIRT, { lying: true, onto: true });
    body.line(sheet, SKIRT, 0, [3, -6], [8, -6]);
    body.shank(sheet, { hip: [11, -3], knee: [14, -3], ankle: [19, -3], cloth: SKIN });
    clog(17, -6);
  } else if (!m.sitting) {
    const sway = walking ? Math.round((near.x + far.x) / 4) : 0;
    const skirt = body.paint(sheet, body.poly([-8, waist], [8, waist], [12 + sway, -8], [-12 + sway, -8]), SKIRT, { onto: true, dim: 0.28 });
    for (const x of [-7, 8]) body.line(sheet, SKIRT, 1, [x * 0.8, waist + 6], [x + sway, -9], skirt);
    body.line(sheet, SKIRT, 0, [-12, -9], [12, -9], skirt);
  }
  // The bib, its two strings, and the rest of it from where she is tied in the middle.
  for (const [a, b] of [[-5, -2], [6, 3]]) body.line(sheet, STRIPE, 1, [cx + a, up + 5], [cx + b, up + 1], blouse);
  striped(sheet, body.poly([cx - 5, up + 5], [cx + 6, up + 5], [cx + 7, waist], [cx - 6, waist]));
  if (!floor && !m.sitting) striped(sheet, body.poly([-7, waist], [8, waist], [10, -12], [-9, -12]));
  body.paint(sheet, body.poly([cx - 8, waist - 1], [cx + 9, waist - 1], [cx + 9, waist + 1], [cx - 8, waist + 1]), STRIPE, { flat: 1, patch: true });
  if (floor) striped(sheet, body.poly([cx - 5, waist], [cx + 7, waist], [cx + 9, -5], [cx - 4, -4]));
  {
    // Her elevenses, out of the top of the pocket.
    const y = waist + (m.sitting || floor ? -6 : 1);
    sheet.piece();
    for (const [x, dy] of [[3, 0], [5, 0], [4, 1]]) for (const j of [0, 1]) sheet.dot(cx + x, y + dy + j, rgb('#5fae52'));
    sheet.box(cx + 3, y + 3, 3, 2, rgb('#f0893c'));
    sheet.box(cx + 4, y + 5, 1, 2, rgb('#b9552c'));
    if (!floor && !m.sitting) body.line(sheet, APRON, 0, [0, y + 4], [7, y + 4]);
  }
  const rows = [...HEAD];
  if (peg) rows.splice(9, 3, ...PEGGED);
  if (m.mouth) rows.splice(12, MOUTHS[m.mouth].length, ...MOUTHS[m.mouth]);
  if (m.blink) rows.splice(8, 1, CLOSED[0]);
  if (m.blink && !peg) rows.splice(9, 1, CLOSED[1]);
  sheet.next();
  draw(sheet, FACE, rows, cx - 8, up - 13);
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
    const [x, y] = [24, up - 3 - m.lift];
    body.paint(sheet, body.tube([[x - 2, y + 3], [x + 4, y - 7]], [3, 3]), WOOD);
    draw(sheet, DUSTER_PAINT, DUSTER, x, y - 17);
    arm(false, [8, 5], [x - 8, y - up - 4], 'hold');
  } else if (forward) farArm();
  arm(true, ne, nh, held);
  return sheet.finish();
}

const made = (how: How, tall: number, wide = 1.2): Look => ({ own: m => carme(m, how), tall, wide, step: STEP });
export const CARME = { stands: made({}, 0.62), floor: made({ floor: true }, 0.4, 1.6), opens: made({ peg: true, duster: true }, 0.62), pegged: made({ peg: true }, 0.62) } as const;
/** For the test. */
export const CARMES: readonly Drawing[] = [...drawings(FACE, HEAD, PEGGED, CLOSED, ...MOUTHS), ...drawings(DUSTER_PAINT, DUSTER)];
