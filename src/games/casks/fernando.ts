/**
 * Fernando, who is Paco at his best: the same man with his hat on, both his
 * shoes, his eyes open and his jacket too, posed from joints for whatever he was
 * doing last night.
 */
import { hatOn } from './animals';
import { mouthAt, ramp, rgb, Sheet, towards, type Paint, type Picture, type Ramp } from './figure';
import { FAR_JEANS, FAR_SKIN, HEAD, JEANS, OPEN, PAINT, SHIRT, shoe, SKIN, TRUNK } from './paco';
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
}

const COLOURS: Record<string, Paint> = {
  ...PAINT, l: rgb('#efba93'), u: towards(rgb('#efba93'), [236, 120, 96], 0.42), n: [255, 206, 172], x: rgb('#a86b50'), i: rgb('#8fd0f0')
};
/** Awake, with colour in his cheeks and one eyebrow that knows something. */
const FACE = rowsOf(HEAD).map((r, j) => (j === 5 ? '.hhDDhDSSSSbbh.' : j === 6 ? '.hhhDSbbSSSSb..' : j === 7 ? '.hsSdSSSSSSSSs.' : j === 8 ? '..dSSSwkSSwkS..' : j === 11 ? r.replace('t', 'd') : r));
/** Shut, in two happy arches. */
const HAPPY = ['..dsSxxSSxxSS..', '..dSxSSxSxSSxn.'];
const GRIN = rowsOf(`
  ....dttEEEEEt..
  ....dtttmmmtt..
  .....ddtttt....`);
const FAR_SHIRT = ramp('#bd6f2c');
/** The near half of his jacket, which has never been done up. */
const FLAP = rowsOf(`
  ...oOOq
  .ooOOOq
  oOOOOqq
  qOOqqq.
  .qq....`);
const BEER: Ramp = ramp('#eda63c', '#c06f2a');
const FOAM: Ramp = ramp('#fff8e4', '#e2d2ba');

function build(p: Stance, mouth: 0 | 1 | 2, breath: 0 | 1): Picture {
  const sheet = new Sheet(p.face ?? 1, 104, 100);
  const hip = p.hip ?? -16;
  const lean = p.lean ?? 0;
  const legs = p.only !== 'rest';
  const body = p.only !== 'legs';
  const leg = (near: boolean, hx: number, [x, up]: At) => {
    const c = near ? JEANS : FAR_JEANS;
    const [kx, ky] = joint(hx, hip + 1, x, -3 - up, 6.7, 6.6, 1);
    sheet.limb(6, c, hx, hip + 1, kx, ky);
    sheet.limb(5, c, kx, ky, x, -4 - up);
    sheet.join();
    sheet.box(Math.round(x) - 2, -5 - Math.round(up), 5, 1, c[0]);
    shoe(sheet, true, false, x, -up, up > 0 && up < 3);
  };
  if (legs) {
    leg(false, p.astride ? -8 : -2.5, p.far ?? [-4, 0]);
    leg(true, p.astride ? 9 : 2, p.near ?? [3, 0]);
    sheet.next();
    if (!p.astride) sheet.box(-5, hip - 1, 12, 4, JEANS);
  }
  if (!body) return sheet.finish();

  const up = hip - 12 - breath;
  const arm = (near: boolean, [elbow, hand]: readonly [At, At]) => {
    const [x, y] = [(near ? -1.5 : 5) + lean, up + 4];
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
    sheet.limb(3, skin, ex, ey, hx, hy);
    sheet.box(Math.round(hx) - 1, Math.round(hy) - 1, 4, 3, skin);
    if (p.open === side || p.open === 'both') for (const [dx, dy] of [[-1, -3], [0, -4], [2, -4], [3, -2]]) {
      sheet.dot(hx + dx, hy + dy, skin[1]);
      sheet.dot(hx + dx, hy + dy + 1, skin[1]);
    }
    sheet.limb(5, sleeve, x, y, ex, ey);
    sheet.next();
    const [dx, dy] = [hx - ex, hy - ey];
    if (Math.abs(dx) > Math.abs(dy)) sheet.box(Math.round(ex + Math.sign(dx) * 2), Math.round(ey) - 2, 2, 5, sleeve[0]);
    else sheet.box(Math.round(ex) - 2, Math.round(ey + Math.sign(dy) * 2), 5, 2, sleeve[0]);
  };
  arm(false, p.farArm ?? [[5, 4], [11, -1]]);
  draw(sheet, COLOURS, rowsOf(TRUNK), -7 + lean, up);
  draw(sheet, COLOURS, FLAP, -10 + lean, up + 10);

  const rows = [...FACE];
  const open = p.gentle ? 0 : mouth;
  if (open) rows.splice(-3, 3, ...rowsOf(OPEN[open]));
  else if (!p.gentle) rows.splice(-3, 3, ...GRIN);
  if (p.shut || p.crying) rows.splice(8, 2, ...HAPPY);
  if (p.crying) for (const [j, x] of [[10, 6], [11, 6], [12, 5], [10, 11], [11, 12]]) rows[j] = rows[j].slice(0, x) + 'i' + rows[j].slice(x + 1);
  const top = up - rows.length + 2;
  draw(sheet, COLOURS, rows, -6 + lean, top);
  if (p.hat === 'teeth') {
    // By the brim, and he is singing round it.
    hatOn(sheet, 15 + lean, top + 17, true);
    sheet.next();
    sheet.box(3 + lean, top + 12, 5, 1, PAINT.E);
  } else if (p.hat !== 'off') hatOn(sheet, 1 + lean, top + 3);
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

/** For the test. */
export const FERNANDO: readonly Drawing[] = drawings(COLOURS, FACE, HAPPY, GRIN, FLAP);
