/**
 * Fernando, who is Paco at his best: the same man with his hat on, both his
 * shoes, his eyes open and his jacket too, posed from joints for whatever he was
 * doing last night.
 */
import { hatOn } from './animals';
import { mouthAt, ramp, rgb, Sheet, towards, type Paint, type Picture, type Ramp } from './figure';
import { FAR_JEANS, FAR_SKIN, HEAD, JEANS, OPEN, PAINT, SHIRT, shoe, SKIN, TRUNK } from './paco';
import { crease, facet, hand as handed, tonesOf, type Grip } from './limbs';
import { stamp, type Ctx } from './pixels';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type At = readonly [number, number];

/** How he stands, in pixels from between his feet; arms from the shoulder, an elbow and then a hand. */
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
export const FACE = rowsOf(HEAD).map((r, j) => (j === 4 ? '.hhDSSSSSbbS.' : j === 5 ? '.hDsbbSSSSS..' : j === 8 ? '..dsSuuSSSnn.' : r));
/** Shut, in two happy arches. */
const HAPPY = ['.hDsSxxSSxx..', '.dSsxSSxxSSx.'];
const GRIN = rowsOf(`
  ..dttEEEEt...
  ..dtttmmt....
  ..ddttttt....`);
const FAR_SHIRT = ramp('#bd6f2c');
/** The near half of his jacket, which has never been done up. */
const FLAP = rowsOf(`
  ...ooOq
  ..ooOOq
  ..ooOOq
  ..oOOqq
  ..qqqq.`);
const BEER: Ramp = ramp('#eda63c', '#c06f2a');
const FOAM: Ramp = ramp('#fff8e4', '#e2d2ba');

const KISS = rowsOf(`
  ..dttSSrrm...
  ..dtttSrr....
  ..ddttttt....`);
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

/** An arm as flat as Paco's: a forearm, a hand, and a sleeve rolled above the elbow. */
function sleeved(sheet: Sheet, [x, y]: At, [ex, ey]: At, [hx, hy]: At, sleeve: Ramp, skin: Ramp, grip: Grip, way: 1 | -1 = 1): void {
  sheet.next();
  sheet.limb(3, skin, ex, ey, hx, hy);
  handed(sheet, skin, hx, hy, grip, 1, way);
  sheet.next();
  sheet.limb(4, sleeve, x, y, ex, ey);
  sheet.next();
  const [dx, dy] = [hx - ex, hy - ey];
  if (Math.abs(dx) > Math.abs(dy)) sheet.box(Math.round(ex + Math.sign(dx) * 2), Math.round(ey) - 2, 2, 5, sleeve[0]);
  else sheet.box(Math.round(ex) - 2, Math.round(ey + Math.sign(dy) * 2), 5, 2, sleeve[0]);
}

/** On his back in the sand with his face to the sky: the same drawings, a quarter of the way round. */
export type Rest = 'looks' | 'talks' | 'asleep';
const quarter = (rows: readonly string[]): string[] => Array.from({ length: rows[0].length }, (_, i) => rows.map(r => r[r.length - 1 - i]).join(''));
function lying(how: Rest, mouth: 0 | 1 | 2, breath: 0 | 1): Picture {
  const sheet = new Sheet(1, 80, 50);
  const slack = how === 'asleep';
  // One leg out, and one knee up until there is nobody holding it there.
  const shin = (skin: Ramp | null, x: number, y: number) => {
    sheet.next();
    if (skin) {
      sheet.box(x, y - 6, 3, 6, skin);
      sheet.box(x + 1, y - 8, 2, 3, skin);
      return;
    }
    sheet.box(x, y - 5, 2, 5, ramp('#9a5a30', '#74401f'));
    sheet.box(x + 1, y - 8, 2, 8, ramp('#9a5a30', '#74401f'));
    sheet.box(x + 3, y - 8, 1, 8, rgb('#3d2417'));
  };
  // A leg that lies: from the hip along to the ankle, thicker where it begins.
  const along = (c: Ramp, x: number, y: number, u: number, v: number, wide: number, thin: number) => {
    const [lit, own, , dark] = tonesOf(c);
    const [h, k] = [wide / 2, thin / 2];
    sheet.next();
    facet(sheet, own, x, y - h, u, v - k, u, v + k, x, y + h);
    facet(sheet, lit, x, y - h, u, v - k, u, v - k + 1, x, y - h + 2);
    facet(sheet, dark, x, y + h - 2, u, v + k - 1, u, v + k, x, y + h);
    if (Math.abs(u - x) > 5) crease(sheet, dark, (x + u) / 2, (y + v) / 2, (x + u) / 2 + 1, (y + v) / 2 + 1);
  };
  along(FAR_JEANS, 6, -8, 24, -7, 5, 4);
  shin(FAR_SKIN, 25, -4);
  // The far arm under his head.
  sleeved(sheet, [-6, -11], [-13, -14], [-20, -11], FAR_SHIRT, FAR_SKIN, 'fist');
  draw(sheet, COLOURS, quarter(rowsOf(TRUNK).slice(0, 13)), -8, -14 - breath);
  sheet.next();
  sheet.box(4, -11, 5, 9, JEANS);
  if (slack) {
    along(JEANS, 5, -4, 23, -2, 5, 4);
    shin(null, 24, 0);
  } else {
    const [lit, own, , dark] = tonesOf(JEANS);
    sheet.next();
    facet(sheet, own, 14, -14, 18, -14, 22, -3, 18, -3);
    facet(sheet, dark, 17, -14, 18, -14, 22, -3, 21, -3);
    sheet.box(17, -4, 6, 1, lit);
    sheet.next();
    facet(sheet, own, 5, -7, 12, -15, 16, -15, 16, -11, 9, -1, 5, -1);
    facet(sheet, lit, 5, -7, 12, -15, 15, -15, 6, -5);
    facet(sheet, dark, 16, -11, 9, -1, 7, -1, 15, -12);
    sheet.next();
    sheet.box(18, -3, 8, 2, ramp('#9a5a30', '#74401f'));
    sheet.box(18, -1, 8, 1, rgb('#3d2417'));
  }
  const rows = [...FACE];
  if (mouth) rows.splice(-3, 3, ...rowsOf(OPEN[mouth]));
  else if (!slack) rows.splice(-3, 3, ...GRIN);
  if (slack) rows.splice(5, 2, ...HAPPY);
  draw(sheet, COLOURS, quarter(rows), -19, -13 + (slack ? 1 : 0));
  // A hand on his chest; it comes down on the sand when he goes.
  if (slack) {
    sleeved(sheet, [-6, -2], [0, -2], [9, 1], SHIRT, SKIN, 'flat');
  } else {
    sleeved(sheet, [-7, -4], [0, -4], [2, -11], SHIRT, SKIN, 'flat', -1);
  }
  return sheet.finish();
}

/** His legs are too short for folds: a plane for the thigh and one for the shin, a corner at the knee and what he has turned up. */
function denim(sheet: Sheet, c: Ramp, [hx, hy]: At, [kx, ky]: At, [fx, fy]: At): void {
  const [lit, own, , dark, deep] = tonesOf(c);
  const [x, y, u, v, p, q] = [hx, hy, kx, ky, fx, fy].map(Math.round);
  // Whatever lies nearer to level is as thick downwards as the rest is across.
  const flat = Math.abs(u - x) > Math.abs(v - y);
  sheet.next();
  facet(sheet, own, u - 2, v - 1, u + 2, v - 1, p + 2, q, p - 2, q);
  facet(sheet, lit, u - 2, v - 1, u - 1, v - 1, p - 1, q, p - 2, q);
  facet(sheet, dark, u + 1, v, u + 2, v - 1, p + 2, q, p + 1, q);
  if (flat) {
    const way = Math.sign(u - x);
    facet(sheet, own, x - way * 2, y - 2, u + way * 2, v - 2, u + way * 2, v + 1, u + way, v + 2, x - way * 2, y + 3);
    facet(sheet, lit, x - way * 2, y - 2, u + way * 2, v - 2, u + way * 2, v - 1, x - way * 2, y - 1);
    facet(sheet, dark, x - way * 2, y + 1, u, v + 1, u, v + 2, x - way * 2, y + 3);
  } else {
    facet(sheet, own, x - 2, y - 2, x + 3, y - 2, u + 2, v, u + 2, v + 1, u - 2, v + 1, u - 2, v);
    facet(sheet, lit, x - 2, y - 2, x - 1, y - 2, u - 1, v, u - 2, v + 1);
    facet(sheet, dark, x + 2, y - 2, x + 3, y - 2, u + 2, v, u + 2, v + 1, u + 1, v + 1);
    crease(sheet, deep, u, v + 1, u + 2, v + 1);
  }
  sheet.box(p - 2, q - 1, 4, 1, lit);
  sheet.box(p + 1, q - 1, 1, 1, dark);
}

function build(p: Stance, mouth: 0 | 1 | 2, breath: 0 | 1): Picture {
  const sheet = new Sheet(p.face ?? 1, 104, 100);
  const hip = p.hip ?? -17;
  const lean = p.lean ?? 0;
  const legs = p.only !== 'rest';
  const body = p.only !== 'legs';
  const leg = (near: boolean, hx: number, [x, up]: At) => {
    const c = near ? JEANS : FAR_JEANS;
    const [kx, ky] = joint(hx, hip + 1, x, -3 - up, 6.7, 6.6, 1);
    denim(sheet, c, [hx, hip + 1], [kx, ky], [x, -4 - up]);
    shoe(sheet, near || !p.bare, false, x, -up, up > 0 && up < 3);
  };
  if (legs) {
    leg(false, p.astride ? -8 : -2.5, p.far ?? [-4, 0]);
    leg(true, p.astride ? 9 : 2, p.near ?? [3, 0]);
    sheet.next();
    if (!p.astride) sheet.box(-4, hip - 1, 10, 4, JEANS);
  }
  if (!body) return sheet.finish();

  const up = hip - 13 - breath;
  const bend = p.bend ?? 0;
  const arm = (near: boolean, [elbow, hand]: readonly [At, At]) => {
    const [x, y] = [(near ? -1.5 : 5) + lean + bend * 0.7, up + 5 + Math.max(0, bend) * 0.25];
    const skin = near ? SKIN : FAR_SKIN;
    const sleeve = near ? SHIRT : FAR_SHIRT;
    const [ex, ey, hx, hy] = [x + elbow[0], y + elbow[1], x + hand[0], y + hand[1]];
    const side = near ? 'near' : 'far';
    if (p.glass === side) {
      const [gx, gy] = [Math.round(hx), Math.round(hy)];
      sheet.next();
      sheet.box(gx - 1, gy - 7, 6, 8, BEER);
      sheet.box(gx - 1, gy - 9, 6, 2, FOAM);
      sheet.box(gx, gy - 6, 1, 5, rgb('#ffe08a'));
    }
    if (p.holds?.[0] === side) {
      const [gx, gy] = [Math.round(hx), Math.round(hy)];
      if (p.holds[1] === 'bottle') draw(sheet, THINGS, BOTTLE, gx - 2, gy - 8);
      else if (p.holds[1] === 'trumpet') draw(sheet, GOLD, HORN, gx - 9, gy - 5);
      else if (p.holds[1] === 'brush') {
        sheet.limb(1, ramp('#c99a68', '#8a5a3c'), gx - 2, gy + 2, gx + 6, gy - 3);
        sheet.box(gx + 6, gy - 5, 3, 3, rgb('#4a1f24'));
      }
    }
    const [thumb, shown, has] = [p.holds?.[0] === side && p.holds[1] === 'thumb', p.open === side || p.open === 'both', p.glass === side || p.holds?.[0] === side];
    const grip: Grip = thumb ? 'point' : shown ? 'open' : has ? 'fist' : hy > ey + 2 ? 'loose' : hy > ey - 6 ? 'palm' : 'fist';
    const way = hx < ex - 1 && (grip === 'palm' || grip === 'loose') ? -1 : 1;
    sleeved(sheet, [x, y], [ex, ey], [hx, hy], sleeve, skin, grip, way);
  };
  arm(false, p.farArm ?? [[5, 4], [11, -1]]);
  if (bend) draw(sheet, COLOURS, rowsOf(TRUNK).map((row, j) => '.'.repeat(Math.max(0, Math.round(bend * Math.max(0, 1 - j / 12)) + 8)) + row), -15 + lean, up + Math.round(Math.max(0, bend) * 0.25));
  else draw(sheet, COLOURS, rowsOf(TRUNK), -7 + lean, up);
  draw(sheet, COLOURS, FLAP, -10 + lean, up + 10);

  const rows = [...FACE];
  const open = p.gentle ? 0 : mouth;
  if (open) rows.splice(-3, 3, ...rowsOf(OPEN[open]));
  else if (!p.gentle) rows.splice(-3, 3, ...GRIN);
  if (p.kiss) rows.splice(-3, 3, ...KISS);
  if (p.shut || p.crying) rows.splice(5, 2, ...HAPPY);
  if (p.crying) for (const [j, x] of [[7, 5], [8, 5], [9, 4], [7, 9], [8, 10]]) rows[j] = rows[j].slice(0, x) + 'i' + rows[j].slice(x + 1);
  const [aside, sunk, nose] = p.nod ?? [0, 0, 0];
  const top = up - rows.length + 1 + sunk + Math.round(Math.max(0, bend) * 0.25);
  draw(sheet, COLOURS, rows, -5 + lean + bend + aside, top, nose ? i => Math.round((i - 6) * nose) : undefined);
  if (p.hat === 'teeth') {
    // By the brim, and he is singing round it.
    hatOn(sheet, 14 + lean, top + 14, true);
    sheet.next();
    sheet.box(2 + lean, top + 9, 5, 1, PAINT.E);
  } else if (p.hat !== 'off') hatOn(sheet, 1 + lean, top + 2);
  arm(true, p.nearArm ?? [[-5, 3], [-10, -2]]);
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
export const FERNANDO: readonly Drawing[] = [...drawings(COLOURS, FACE, HAPPY, GRIN, FLAP, KISS), ...drawings(THINGS, BOTTLE), ...drawings(GOLD, HORN)];
