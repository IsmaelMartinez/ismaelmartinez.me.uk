/**
 * Fernando, who is Paco at his best: the same man with his hat on, both his
 * shoes, his eyes open and his jacket too, posed from joints for whatever he was
 * doing last night.
 */
import { hatOn } from './animals';
import * as body from './body';
import { DENIM, LEATHER, MUSTARD, SKIN, WHITE, type Spot } from './body';
import { mouthAt, ramp, rgb, Sheet, towards, type Paint, type Picture, type Ramp } from './figure';
import { BAREUP, foot, HEAD, jacket, OPEN, PAINT } from './paco';
import { stamp, type Ctx } from './pixels';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type At = readonly [number, number];

/**
 * How he stands, from between his feet; arms from the shoulder, an elbow and then a hand. These are the
 * numbers of a smaller man than he is, and he makes his legs of them half as long again.
 */
export interface Stance {
  face?: 1 | -1;
  /** Feet, and how far each is off the ground. */
  near?: At;
  far?: At;
  /** How high his hips are, and how far his trunk is ahead of them. */
  hip?: number;
  lean?: number;
  nearArm?: readonly [At, At];
  farArm?: readonly [At, At];
  /** Which hand has the glass in it that he never drinks from. */
  glass?: 'near' | 'far';
  /** The palms he shows. */
  open?: 'near' | 'far' | 'both';
  hat?: 'on' | 'teeth' | 'off';
  /** On somebody's shoulders, a leg to each side of their head. */
  astride?: boolean;
  /** Tears, which are the good sort. */
  crying?: boolean;
  /** Listening, with his eyes on somebody and his mouth shut. */
  gentle?: boolean;
  shut?: boolean;
  /** For somebody whose head goes between: only his legs, or all the rest of him. */
  only?: 'legs' | 'rest';
  /** On the beach, with the one shoe. */
  bare?: boolean;
  /** How far he bends, from the belt up; and where his head goes besides, with his nose so far in the air. */
  bend?: number;
  nod?: readonly [x: number, y: number, tilt: number];
  /** What he has in his hand, and which. */
  holds?: readonly ['near' | 'far', 'bottle' | 'brush' | 'trumpet' | 'thumb'];
  /** Lips out, for whoever it is. */
  kiss?: boolean;
}

export const COLOURS: Record<string, Paint> = {
  ...PAINT, l: rgb('#efba93'), u: towards(rgb('#efba93'), [236, 120, 96], 0.42), n: [255, 206, 172], x: rgb('#a86b50'), i: rgb('#8fd0f0')
};
/** Awake, with colour in his cheeks and one eyebrow that knows something. */
export const FACE = rowsOf(HEAD).map((r, j) => (j === 5 ? '.hhDDhDSSSSbbh.' : j === 6 ? '.hhhDSbbSSSSb..' : j === 7 ? '.hsSdSSSSSSSSs.' : j === 8 ? '..dSSSwkSSwkS..' : j === 11 ? r.replace('t', 'd') : r));
/** Shut, in two happy arches. */
const HAPPY = ['..dsSxxSSxxSS..', '..dSxSSxSxSSxn.'];
const GRIN = rowsOf(`
  ....dttEEEEEt..
  ....dtttmmmtt..
  .....ddtttt....`);
const BEER: Ramp = ramp('#eda63c', '#c06f2a');
const FOAM: Ramp = ramp('#fff8e4', '#e2d2ba');

const KISS = rowsOf(`
  ....dttSSrrmm..
  ....dtttSrrr...
  .....ddtttt....`);
/** What he puts the promises in: glass, a cork, and paper with writing on it. */
export const BOTTLE = rowsOf(`
  ..cC..
  ..ag..
  ..ag..
  .aagg.
  .attg.
  .atng.
  .attg.
  .anng.
  .attg.
  .gghh.`);
const HORN = rowsOf(`
  .................yg
  ......y.y.y.....ygG
  ......G.G.G...yygGG
  dgyyyyyyyyyyyyyggGG
  .GGGGgGgGgGGGGGgGGG
  .....g.G.G.g....GGd
  .....GggggGG.....Gd`);
export const THINGS: Record<string, Paint> = {
  a: rgb('#c5efd2'), g: rgb('#58a983'), h: rgb('#2f7263'), t: rgb('#fdf1cd'), n: rgb('#a08a70'), c: rgb('#dcb478'), C: rgb('#c0925a'), y: rgb('#ffe9a0'), G: rgb('#b87f35'), d: rgb('#7a4f33')
};
const GOLD: Record<string, Paint> = { ...THINGS, g: rgb('#e8b44c') };

/** On his back in the sand with his face to the sky: the same drawings, a quarter of the way round. */
export type Rest = 'looks' | 'talks' | 'asleep';
const quarter = (rows: readonly string[]): string[] => Array.from({ length: rows[0].length }, (_, i) => rows.map(r => r[r.length - 1 - i]).join(''));
function lying(how: Rest, mouth: 0 | 1 | 2, breath: 0 | 1): Picture {
  const sheet = new Sheet(1, 80, 50);
  const slack = how === 'asleep';
  const chest = -14 - breath;
  // The far arm under his head.
  body.arm(sheet, { shoulder: [-7, -11], elbow: [-17, -14], wrist: [-23, -9], sleeve: MUSTARD, skin: SKIN, widths: [6, 5.2, 4.6], cuff: WHITE, grip: 'fist', far: true });
  // The far foot is the bare one.
  body.leg(sheet, { hip: [2, -8], knee: [13, -8], ankle: [24, -6], cloth: DENIM, widths: [6.6, 5.4, 4.4], far: true });
  body.stamp(sheet, BAREUP, 24, -11, SKIN);
  body.neck(sheet, [-10, -10], SKIN);
  body.paint(sheet, body.poly([-11, chest + 2], [-7, chest], [4, -12], [4, 0], [-8, 0], [-11, -3]), MUSTARD, { lying: true });
  body.paint(sheet, body.poly([-10, chest + 2], [-7, chest + 1], [2, -11], [2, -8], [-10, -9]), WHITE, { flat: 2, patch: true });
  body.paint(sheet, body.poly([2, -12], [4, -12], [4, -1], [2, -1]), LEATHER, { flat: 2, patch: true });
  // One leg out, and one knee up until there is nobody holding it there.
  if (slack) {
    body.leg(sheet, { hip: [4, -4], knee: [15, -3], ankle: [25, -3], cloth: DENIM });
    body.stamp(sheet, BAREUP, 25, -8, LEATHER);
  } else {
    body.leg(sheet, { hip: [4, -5], knee: [13, -18], ankle: [20, -3], cloth: DENIM });
    body.shoe(sheet, 'flat', 20, 0, LEATHER);
  }
  const rows = [...FACE];
  if (mouth) rows.splice(-3, 3, ...rowsOf(OPEN[mouth]));
  else if (!slack) rows.splice(-3, 3, ...GRIN);
  if (slack) rows.splice(8, 2, ...HAPPY);
  draw(sheet, COLOURS, quarter(rows), -25, -15 + (slack ? 1 : 0));
  // A hand on his chest; it comes down on the sand when he goes.
  body.arm(sheet, {
    shoulder: slack ? [-6, -5] : [-6, -9], elbow: slack ? [2, -2] : [3, -7], wrist: slack ? [11, -2] : [2, -17 - breath],
    sleeve: MUSTARD, skin: SKIN, widths: [6, 5.2, 4.6], cuff: WHITE, grip: 'flat'
  });
  return sheet.finish();
}

/** How a stance's feet and hips become his. */
const LEGS = 1.5;

function build(p: Stance, mouth: 0 | 1 | 2, breath: 0 | 1): Picture {
  const sheet = new Sheet(p.face ?? 1, 104, 100);
  const hip = Math.round((p.hip ?? -16) * LEGS);
  const lean = Math.round((p.lean ?? 0) * 1.3);
  const bend = p.bend ?? 0;
  const legs = p.only !== 'rest';
  const top = p.only !== 'legs';
  const leg = (near: boolean, hx: number, [x, up]: At) => {
    const lift = Math.round(up * 1.3);
    const ankle: Spot = [x * LEGS, -2 - lift];
    // Astride, the knees go out to either side.
    const knee = joint(hx, hip, ankle[0], ankle[1], 11.2, 11, p.astride && !near ? -1 : 1);
    body.leg(sheet, { hip: [hx, hip], knee, ankle, cloth: DENIM, widths: [8.2, 6.2, 4.8], far: !near });
    foot(sheet, { shod: !p.bare, boot: false }, near ? 'near' : 'far', { x: ankle[0], up: lift, as: lift > 0 && lift < 4 ? 'toedown' : 'flat' });
  };

  const up = hip - 13 - breath;
  const neck = 1 + lean + Math.round(bend * 1.4);
  const y0 = up + Math.round(Math.max(0, bend) * 0.4);
  const trunk: body.Torso = { top: [neck, y0], hem: [lean, hip + 1], sh: 7.4, waist: 5.8, low: 6.6 };
  const arm = (near: boolean, [elbow, hand]: readonly [At, At]) => {
    const x = neck + (near ? -6.2 : 6.6);
    const y = y0 + 2.6;
    const [ex, ey, hx, hy] = [x + elbow[0], y + elbow[1], x + hand[0], y + hand[1]];
    const side = near ? 'near' : 'far';
    const [gx, gy] = [Math.round(hx), Math.round(hy)];
    if (p.glass === side) {
      sheet.next();
      sheet.box(gx - 1, gy - 6, 6, 8, BEER);
      sheet.box(gx - 1, gy - 8, 6, 2, FOAM);
      sheet.box(gx, gy - 5, 1, 5, rgb('#ffe08a'));
    }
    if (p.holds?.[0] === side) {
      if (p.holds[1] === 'bottle') draw(sheet, THINGS, BOTTLE, gx - 2, gy - 7);
      else if (p.holds[1] === 'trumpet') draw(sheet, GOLD, HORN, gx - 9, gy - 4);
      else if (p.holds[1] === 'brush') {
        sheet.limb(1, ramp('#c99a68', '#8a5a3c'), gx - 2, gy + 2, gx + 7, gy - 3);
        sheet.box(gx + 7, gy - 5, 3, 3, rgb('#4a1f24'));
      }
    }
    const [thumb, shown, has] = [p.holds?.[0] === side && p.holds[1] === 'thumb', p.open === side || p.open === 'both', p.glass === side || p.holds?.[0] === side];
    const grip: body.HandName = thumb ? 'point' : shown ? 'open' : has ? 'hold' : hy > ey + 2 ? 'hang' : hy > ey - 7 ? 'palm' : 'fist';
    const flip = hx < ex - 1 ? grip !== 'fist' : !near && grip === 'hang';
    body.arm(sheet, { shoulder: [x, y], elbow: [ex, ey], wrist: [hx, hy], sleeve: MUSTARD, skin: SKIN, widths: [6, 5.2, 4.6], cuff: WHITE, grip, flip, far: !near });
  };
  const farArm = p.farArm ?? [[4, 6], [8, 0]];
  // A hand held out in front is drawn after the trunk, or it floats with no arm to it.
  const forward = farArm[1][0] > 2;
  if (top && !forward) arm(false, farArm);
  if (top) body.neck(sheet, [neck, y0 - 2], SKIN);
  if (legs) {
    leg(false, (p.astride ? -11 : -3) + lean, p.far ?? [-4, 0]);
    leg(true, (p.astride ? 11 : 3) + lean, p.near ?? [3, 0]);
    if (p.astride) body.paint(sheet, body.poly([-9 + lean, hip - 2], [9 + lean, hip - 2], [11 + lean, hip + 1], [6 + lean, hip + 4], [lean, hip + 2], [-6 + lean, hip + 4], [-11 + lean, hip + 1]), DENIM);
  }
  if (!top) return sheet.finish();

  jacket(sheet, false, trunk);
  if (forward) arm(false, farArm);

  const rows = [...FACE];
  const open = p.gentle ? 0 : mouth;
  if (open) rows.splice(-3, 3, ...rowsOf(OPEN[open]));
  else if (!p.gentle) rows.splice(-3, 3, ...GRIN);
  if (p.kiss) rows.splice(-3, 3, ...KISS);
  if (p.shut || p.crying) rows.splice(8, 2, ...HAPPY);
  if (p.crying) for (const [j, x] of [[10, 6], [11, 6], [12, 5], [10, 11], [11, 12]]) rows[j] = rows[j].slice(0, x) + 'i' + rows[j].slice(x + 1);
  const [aside, sunk, nose] = p.nod ?? [0, 0, 0];
  const left = neck - 7 + aside + Math.round(bend * 0.3);
  const head = y0 - rows.length + sunk;
  draw(sheet, COLOURS, rows, left, head, nose ? i => Math.round((i - 7) * nose) : undefined);
  if (p.hat === 'teeth') {
    // By the brim, and he is singing round it.
    hatOn(sheet, left + 21, head + 17, true);
    sheet.next();
    sheet.box(left + 9, head + 12, 5, 1, PAINT.E);
  } else if (p.hat !== 'off') hatOn(sheet, left + 7, head + 4);
  arm(true, p.nearArm ?? [[-4, 6], [-8, 0]]);
  return sheet.finish();
}

const kept = new Map<string, Picture>();
/** Him in a stance, made once for each there is. */
export function fernando(p: Stance, talking: boolean, clock: number): Picture {
  const mouth = mouthAt({ talking, clock });
  const breath = Math.sin(clock * 1.9) > 0.2 ? 1 : 0;
  const key = JSON.stringify([p, mouth, breath]);
  let picture = kept.get(key);
  if (!picture) {
    // They are only wanted for as long as a memory lasts.
    if (kept.size > 120) kept.clear();
    kept.set(key, (picture = build(p, mouth, breath)));
  }
  return picture;
}

export function drawFernando(ctx: Ctx, x: number, y: number, p: Stance, talking: boolean, clock: number): void {
  const { canvas, ox, oy } = fernando(p, talking, clock);
  stamp(ctx, canvas, x, y, ox, oy);
}

export function drawResting(ctx: Ctx, x: number, y: number, how: Rest, talking: boolean, clock: number): void {
  const mouth = how === 'asleep' ? 0 : mouthAt({ talking, clock });
  // Slower, once he is under.
  const breath = Math.sin(clock * (how === 'asleep' ? 1.1 : 1.9)) > 0.2 ? 1 : 0;
  const key = `lies${how}${mouth}${breath}`;
  let picture = kept.get(key);
  if (!picture) kept.set(key, (picture = lying(how, mouth, breath)));
  stamp(ctx, picture.canvas, x, y, picture.ox, picture.oy);
}

/** For the test. */
export const FERNANDO: readonly Drawing[] = [...drawings(COLOURS, FACE, HAPPY, GRIN, KISS), ...drawings(THINGS, BOTTLE), ...drawings(GOLD, HORN)];
