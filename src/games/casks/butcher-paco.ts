/** Paco at the butcher's, where he is a ham, a waiter, a butcher and, for eleven seconds, a customer. */
import { mouthAt, ramp, rgb, Sheet, towards, type Paint, type Picture, type Ramp } from './figure';
import { bulge, FAR_JEANS, FAR_SKIN, HEAD, JEANS, OPEN, PAINT, SHIRT, shoe, SKIN, TRUNK } from './paco';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type Spot = readonly [number, number];
type Hand = 'fist' | 'open' | 'palm' | 'none';
type Legs = 'hangs' | 'kneels' | 'chair' | 'stands' | 'rises';
/** What he is doing here. */
export const TASKS = ['ham', 'stiff', 'hand', 'edge', 'moo', 'kneels', 'waits', 'knife', 'cuts', 'slides', 'smelled', 'stacks', 'sits', 'rises', 'eats', 'stares', 'rolled'] as const;
export type Task = (typeof TASKS)[number];

const swap = (rows: readonly string[], at: number, by: string): string[] => {
  const with_ = rowsOf(by);
  return [...rows.slice(0, at), ...with_, ...rows.slice(at + with_.length)];
};
const PLAIN = rowsOf(HEAD);
/** As much air as there is room for in there, held. His eyes are the only thing about him that moves, and they should not. */
const PUFFED = swap(PLAIN, 8, `
  ..dsSwwSSSwwS..
  .dSSSwkSSSwkSn.
  .drrpSSSSSpprnn
  .drppprSSprpprn
  .ddrppprmrpppr.
  ..ddrppprppprr.
  ....dddrrrrr...`);
const ASIDE = swap(PUFFED, 9, '.dSSSkwSSSkwSn.');
/** Doing nothing as hard as he can. */
const STIFF = swap(PUFFED, 6, `
  .DhhDbbSSSSbb..
  ..sSdSSbSSbSSs.
  ..dsSkkSSSkkS..
  .dSSSSSSSSSSSn.`);
const MOO = swap(PUFFED, 11, `
  .drppprSSprpprn
  .ddrpprMMMpppr.
  ..ddrppMMMpprr.
  ....dddrrrrr...`);
/** Thick, and salt on the outside. */
const EDGE = swap(PLAIN, 6, `
  .DhhDSSbSSbSS..
  ..sSdSbSSSSbSs.
  ..dsSSSSSSSSS..
  ..dSSSbbSSbbSn.
  ...dsSSSSSSSnnn
  ...dstSSSSSmnn.
  ....dtmEEEEmt..
  ....dttmmmmtt..`);
/** Half of a smile, and the wrong half. */
const HALF = swap(PLAIN, 6, `
  .DhhDSSbSSbSS..
  ..sSdSbSSSSbSs.
  ..dsSllSSllSS..
  ..dSSSwkSSwkSn.
  ...dsSuuSSSSnnn
  ...dstSSSSSmnn.
  ....dtttmmmtt..
  ....dtttttttt..`);
/** With his mouth full. */
const FULL = [swap(PLAIN, 11, `
  ...dstSSSSnSnn.
  ....dtttmmSnS..
  ....dttttmtSt..`), swap(PLAIN, 11, `
  ...dstSSSSSSnn.
  ....dtttmmmSS..
  ....dtttttttt..`)] as const;
/** He has stopped. It is good, and he is trying to think who could have done it. */
const STOPPED = swap(PLAIN, 5, `
  .hhDDhDbbSSbbh.
  .DhhDSSSSSSSS..
  ..sSdSSSSSSSSs.
  ..dsSSwwSSwwS..
  ..dSSSkwSSkwSn.
  ...dsSuuSSuunnn
  ...dstSSSSnSnn.
  ....dtttmmSnt..`);
const GLAD = swap(PLAIN, 11, `
  ...dstSSSSSmnn.
  ....dtmEEEEmt..
  ....dttmmmmtt..`);
const SURE = swap(PLAIN, 6, `
  .DhhDbbSSSSbb..
  ..sSdSSbSSbSSs.
  ..dsSSSSSSSSS..`);

const PINK: Paint = [242, 120, 112];
/** Him, with the blood gone to his head: a third of the way to being served. */
const flushed = (k: number): Record<string, Paint> => ({
  ...PAINT, S: towards(PAINT.S, PINK, k), s: towards(PAINT.s, PINK, k), d: towards(PAINT.d, [168, 60, 72], k), n: towards(PAINT.n, [255, 170, 150], k), t: towards(PAINT.t, [190, 92, 92], k), p: [248, 150, 134], r: [222, 96, 92]
});
const HAM = flushed(0.42);
const HAMMER = flushed(0.72);
const WHITE = ramp('#fffaf0', '#cfc8d6');
const MARBLED: Ramp = [rgb('#ffffff'), rgb('#f2f0ea'), rgb('#a9b0c2')];
const FAR_SLEEVE = ramp('#bd6f2c');
const BLADE: Ramp = [rgb('#ffffff'), rgb('#d5e4ec'), rgb('#8fa4b8')];
const WOOD = ramp('#96583c', '#5a3024');
const RED = rgb('#e2584c');

interface Pose { legs: Legs; near: readonly [Spot, Spot, Hand?]; far: readonly [Spot, Spot, Hand?]; rows: readonly string[]; paint?: Record<string, Paint>; head?: readonly [number, number, number]; lean?: number; over?: boolean }
const POSES: Readonly<Record<Task, Pose>> = {
  ham: { legs: 'hangs', near: [[1, 6], [7, 5], 'none'], far: [[1, 6], [-3, 6], 'none'], rows: PUFFED, paint: HAM, over: true },
  stiff: { legs: 'hangs', near: [[1, 6], [7, 5], 'none'], far: [[1, 6], [-3, 6], 'none'], rows: STIFF, paint: HAMMER, over: true },
  hand: { legs: 'hangs', near: [[1, 6], [7, 5], 'none'], far: [[8, 0], [17, 0], 'fist'], rows: PUFFED, paint: HAM },
  edge: { legs: 'hangs', near: [[1, 6], [7, 5], 'none'], far: [[1, 6], [-3, 6], 'none'], rows: EDGE, paint: HAM, over: true, head: [0, 0, 0.12] },
  moo: { legs: 'hangs', near: [[1, 6], [7, 5], 'none'], far: [[1, 6], [-3, 6], 'none'], rows: MOO, paint: HAM, over: true },
  kneels: { legs: 'kneels', near: [[4, 5], [13, 4], 'palm'], far: [[5, 5], [2, 7], 'none'], rows: GLAD, lean: 2, head: [1, 1, -0.08] },
  waits: { legs: 'kneels', near: [[3, 6], [8, 8], 'fist'], far: [[5, 5], [2, 7], 'none'], rows: GLAD, head: [0, 0, 0] },
  knife: { legs: 'stands', near: [[-7, 3], [-2, 9], 'fist'], far: [[5, -5], [9, -14], 'fist'], rows: SURE, head: [0, 0, 0.16] },
  cuts: { legs: 'stands', near: [[4, 5], [11, 6], 'fist'], far: [[6, 4], [14, 7], 'fist'], rows: SURE, lean: 2, head: [1, 1, -0.1] },
  slides: { legs: 'stands', near: [[-7, 3], [-15, 6], 'open'], far: [[4, 6], [2, 11]], rows: HALF, head: [1, 0, 0.06] },
  smelled: { legs: 'stands', near: [[-4, 6], [-5, 10], 'palm'], far: [[4, 6], [6, 10], 'palm'], rows: HALF, head: [0, 1, -0.06] },
  stacks: { legs: 'stands', near: [[2, 6], [8, 6], 'none'], far: [[5, 5], [10, 5], 'none'], rows: GLAD, lean: 1 },
  sits: { legs: 'chair', near: [[2, 6], [8, 9], 'fist'], far: [[4, 6], [9, 8], 'fist'], rows: PLAIN, head: [0, 0, 0] },
  rises: { legs: 'rises', near: [[-4, 5], [-2, 10], 'fist'], far: [[5, 5], [9, 9], 'fist'], rows: GLAD, lean: 3, head: [1, 0, 0] },
  eats: { legs: 'chair', near: [[3, 6], [8, -1], 'fist'], far: [[4, 6], [9, 0], 'fist'], rows: FULL[0], head: [0, 0, 0] },
  rolled: { legs: 'stands', near: [[-6, 6], [0, 10], 'fist'], far: [[7, 5], [2, 10], 'fist'], rows: SURE },
  stares: { legs: 'chair', near: [[2, 6], [9, 4], 'fist'], far: [[4, 6], [11, 4], 'fist'], rows: STOPPED, head: [0, 0, -0.06] }
};

interface Him { task: Task; face: 1 | -1; aside: boolean; mouth: 0 | 1 | 2; breath: 0 | 1; chew: 0 | 1; boot: boolean; shod: boolean }

function build({ task, face, aside, mouth, breath, chew, boot, shod }: Him): Picture {
  const pose = POSES[task];
  const sheet = new Sheet(face, 84, 96);
  const paint = pose.paint ?? PAINT;
  const hanging = pose.legs === 'hangs';
  const hip = { hangs: -16, stands: -16, kneels: -11, chair: -11, rises: -14 }[pose.legs];
  const skin = hanging ? ramp('#f0a08a', '#c86a62') : SKIN;
  const far = hanging ? ramp('#e08c78', '#b45c58') : FAR_SKIN;
  const leg = (c: Ramp, hx: number, kx: number, ky: number, fx: number, fy: number) => {
    sheet.limb(6, c, hx, hip + 1, kx, ky);
    sheet.limb(5, c, kx, ky, fx, fy);
    sheet.join();
  };
  if (hanging) {
    // Like two strings of something, with a cask in each.
    leg(FAR_JEANS, -2.5, -3, hip + 7, -2, -4);
    shoe(sheet, false, boot, -2, 2, true, shod);
    bulge(sheet, -4, hip + 8, FAR_JEANS);
    leg(JEANS, 2, 3, hip + 7, 2, -4);
    shoe(sheet, true, false, 2, 1, true);
    bulge(sheet, 5, hip + 8, JEANS);
  } else if (pose.legs === 'kneels') {
    leg(FAR_JEANS, -2, -3, -2, -11, -2);
    shoe(sheet, false, boot, -13, 0, true, shod);
    leg(JEANS, 2, 9, hip, 9, -4);
    shoe(sheet, true, false, 9, 0, false);
    bulge(sheet, 5, hip + 1, JEANS);
  } else if (pose.legs === 'chair' || pose.legs === 'rises') {
    const up = pose.legs === 'rises';
    leg(FAR_JEANS, 0, up ? 6 : 8, hip + 1, up ? 4 : 8, -4);
    shoe(sheet, false, boot, up ? 4 : 8, 0, false, shod);
    leg(JEANS, 1, up ? 8 : 11, hip + 2, up ? 7 : 11, -4);
    shoe(sheet, true, false, up ? 7 : 11, 0, false);
    bulge(sheet, 5, hip + 2, JEANS);
  } else {
    const [kx, ky] = joint(-2.5, hip + 1, -4, -3, 6.7, 6.6, 1);
    leg(FAR_JEANS, -2.5, kx, ky, -4, -4);
    shoe(sheet, false, boot, -4, 0, false, shod);
    bulge(sheet, -5, hip + 7, FAR_JEANS);
    leg(JEANS, 2, 3, hip + 7, 3, -4);
    shoe(sheet, true, false, 3, 0, false);
    bulge(sheet, 6, hip + 7, JEANS);
  }
  sheet.next();
  sheet.box(-5, hip - 1, 12, 4, JEANS);
  sheet.box(-6, hip + 1, 14, 2, JEANS);

  const up = hip - 12 - (hanging ? 0 : breath);
  const over = pose.lean ?? 0;
  const arm = (near: boolean, [[ax, ay], [bx, by], hand = 'fist']: Pose['near']) => {
    const [x, y] = [(near ? -1.5 : 5) + over, up + 4];
    const [ex, ey, hx, hy] = [x + ax, y + ay, x + bx, y + by];
    const c = near ? skin : far;
    sheet.limb(3, c, ex, ey, hx, hy);
    const [px, py] = [Math.round(hx), Math.round(hy)];
    if (hand === 'fist') {
      sheet.next();
      sheet.box(px - 1, py - 2, 4, 4, c);
      for (const dx of [0, 2]) sheet.dot(px + dx, py, c[2]);
    } else if (hand === 'palm') {
      sheet.box(px - 2, py - 1, 5, 2, c);
      sheet.box(px + (bx > 0 ? 3 : -4), py - 2, 2, 2, c[0]);
    } else sheet.box(px - 1, py - 1, 4, 3, c);
    sheet.limb(5, near ? SHIRT : FAR_SLEEVE, x, y, ex, ey);
    // Rolled up, as they have been all along.
    sheet.next();
    const level = Math.abs(hx - ex) > Math.abs(hy - ey);
    if (level) sheet.box(Math.round(ex + Math.sign(hx - ex) * 2), Math.round(ey) - 2, 2, 5, SHIRT[0]);
    else sheet.box(Math.round(ex) - 2, Math.round(ey + Math.sign(hy - ey) * 2), 5, 2, SHIRT[0]);
    return [px, py] as const;
  };
  if (!pose.over) {
    const [x, y] = arm(false, pose.far);
    if (task === 'knife') {
      sheet.next();
      sheet.box(x, y - 7, 3, 5, WOOD);
      sheet.next();
      sheet.box(x - 2, y - 19, 7, 12, BLADE);
      sheet.box(x + 4, y - 20, 2, 12, BLADE);
    }
  }
  const slope = rowsOf(TRUNK).map((row, j) => '.'.repeat(Math.round(over * Math.max(0, 1 - j / 11)) + 6) + row);
  // The collar goes up on the hook, and he goes after it.
  if (hanging) {
    sheet.next();
    sheet.box(-5, up - 4, 5, 7, SHIRT);
  }
  draw(sheet, paint, slope, -13, up);
  let rows = task === 'ham' && aside ? ASIDE : task === 'eats' ? FULL[chew] : pose.rows;
  if (mouth && !hanging) rows = swap(rows, 12, OPEN[mouth]);
  else if (mouth) rows = swap(rows, 11, MOO.slice(11).join(' '));
  const [dx, dy, tilt] = pose.head ?? [0, 0, 0];
  draw(sheet, paint, rows, -6 + over + dx, up - rows.length + 2 + dy, tilt ? i => Math.round((i - 7) * tilt) : undefined);
  if (pose.over) arm(false, pose.far);
  if (task === 'cuts') {
    sheet.next();
    sheet.box(12, up + 9, 12, 5, BLADE);
    sheet.box(8, up + 8, 5, 3, WOOD);
  }
  const [x, y] = arm(true, pose.near);
  if (task === 'kneels') {
    // A cloth over his arm, and the better plate.
    sheet.next();
    sheet.box(x - 8, y - 2, 5, 9, WHITE);
    sheet.box(x - 8, y + 5, 5, 1, RED);
    plate(sheet, x + 1, y - 2, true);
  } else if (task === 'stacks') {
    for (let i = 0; i < 7; i++) plate(sheet, x + 3 + [0, 1, 0, -1, 0, 1, 1][i], y - 2 - i * 2, false);
  } else if (task === 'eats' || task === 'stares') {
    sheet.next();
    crust(sheet, x + 1, y - (task === 'eats' ? 3 : 4));
  }
  return sheet.finish();
}

function plate(sheet: Sheet, x: number, y: number, full: boolean): void {
  sheet.next();
  sheet.box(x - 7, y - 1, 15, 1, MARBLED);
  sheet.box(x - 4, y, 9, 1, MARBLED[2]);
  if (!full) return;
  sheet.next();
  sheet.box(x - 5, y - 5, 11, 4, ramp('#e6b066', '#a86c3c'));
  sheet.box(x - 4, y - 5, 9, 1, RED);
  sheet.box(x - 2, y - 5, 2, 1, [255, 190, 150]);
}
/** Bread and tomato, or the half of it that somebody has given him. */
function crust(sheet: Sheet, x: number, y: number): void {
  sheet.box(x - 2, y - 2, 9, 4, ramp('#e6b066', '#a86c3c'));
  sheet.box(x - 1, y - 2, 7, 1, RED);
  sheet.box(x - 1, y - 1, 6, 1, [255, 226, 168]);
}

const kept = new Map<string, Picture>();
/** Him at it, made once for each way there is, in whatever he has on his feet. */
export function atWork(task: Task, p: { face: 1 | -1; talking: boolean; clock: number; boot: boolean; shod?: boolean }): Picture {
  const him: Him = { task, face: p.face, aside: Math.sin(p.clock * 1.1) > 0.3, mouth: p.talking ? mouthAt(p) : 0, breath: Math.sin(p.clock * 1.9) > 0.2 ? 1 : 0, chew: p.clock && Math.sin(p.clock * 11) > 0 ? 1 : 0, boot: p.boot, shod: !!p.shod };
  if (task !== 'ham') him.aside = false;
  if (task !== 'eats') him.chew = 0;
  const key = Object.values(him).join();
  let picture = kept.get(key);
  if (!picture) kept.set(key, (picture = build(him)));
  return picture;
}
/** For the test. */
export const WORK_ROWS: readonly Drawing[] = [...drawings(HAM, PUFFED, ASIDE, STIFF, MOO, EDGE), ...drawings(PAINT, HALF, ...FULL, STOPPED, GLAD, SURE)];
