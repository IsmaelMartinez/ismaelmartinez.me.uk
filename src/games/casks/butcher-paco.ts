/** Paco at the butcher's, where he is a ham, a waiter, a butcher and, for eleven seconds, a customer. */
import { mouthAt, ramp, rgb, Sheet, towards, type Paint, type Picture, type Ramp } from './figure';
import * as body from './body';
import { DENIM, MUSTARD, WHITE as CUFF } from './body';
import { cask, foot, HEAD, jacket, OPEN, PAINT } from './paco';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type Spot = readonly [number, number];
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
const BLADE: Ramp = [rgb('#ffffff'), rgb('#d5e4ec'), rgb('#8fa4b8')];
const WOOD = ramp('#96583c', '#5a3024');
const RED = rgb('#e2584c');
/** His hands when all the blood has gone to them. */
const PINKED = body.mat('#6b2c30 #b45c58 #ee9e8a #ffbcaa');

/** Where an elbow goes and where a wrist does, from the shoulder, and what the hand does. */
type Reach = readonly [Spot, Spot, body.HandName?];
interface Pose { legs: Legs; near: Reach; far: Reach; rows: readonly string[]; paint?: Record<string, Paint>; head?: readonly [number, number, number]; lean?: number; over?: boolean }
/** Trussed: one arm across the other. */
const TRUSSED = { near: [[1, 8], [10, 7], 'flat'], far: [[0, 8], [-9, 7], 'flat'] } as const satisfies Record<string, Reach>;
const POSES: Readonly<Record<Task, Pose>> = {
  ham: { legs: 'hangs', ...TRUSSED, rows: PUFFED, paint: HAM, over: true },
  stiff: { legs: 'hangs', ...TRUSSED, rows: STIFF, paint: HAMMER, over: true },
  hand: { legs: 'hangs', near: TRUSSED.near, far: [[9, 1], [19, 0], 'fist'], rows: PUFFED, paint: HAM, over: true },
  edge: { legs: 'hangs', ...TRUSSED, rows: EDGE, paint: HAM, over: true, head: [0, 0, 0.12] },
  moo: { legs: 'hangs', ...TRUSSED, rows: MOO, paint: HAM, over: true },
  kneels: { legs: 'kneels', near: [[4, 7], [14, 5], 'palm'], far: [[5, 7], [3, 11], 'hang'], rows: GLAD, lean: 2, head: [1, 1, -0.08] },
  waits: { legs: 'kneels', near: [[2, 8], [10, 10], 'fist'], far: [[5, 7], [3, 11], 'hang'], rows: GLAD, head: [0, 0, 0] },
  knife: { legs: 'stands', near: [[-7, 5], [-1, 11], 'fist'], far: [[7, -4], [11, -15], 'hold'], rows: SURE, head: [0, 0, 0.16] },
  cuts: { legs: 'stands', near: [[3, 7], [13, 8], 'hold'], far: [[5, 6], [12, 10], 'fist'], rows: SURE, lean: 2, head: [1, 1, -0.1] },
  slides: { legs: 'stands', near: [[-8, 4], [-17, 7], 'open'], far: [[4, 8], [3, 14], 'hang'], rows: HALF, head: [1, 0, 0.06] },
  smelled: { legs: 'stands', near: [[-6, 7], [-9, 13], 'palm'], far: [[6, 7], [10, 13], 'palm'], rows: HALF, head: [0, 1, -0.06] },
  stacks: { legs: 'stands', near: [[0, 9], [10, 12], 'flat'], far: [[3, 9], [9, 11], 'flat'], rows: GLAD, lean: 1 },
  sits: { legs: 'chair', near: [[2, 8], [10, 10], 'fist'], far: [[4, 8], [9, 9], 'fist'], rows: PLAIN, head: [0, 0, 0] },
  rises: { legs: 'rises', near: [[-5, 6], [-2, 12], 'fist'], far: [[5, 7], [9, 12], 'fist'], rows: GLAD, lean: 3, head: [1, 0, 0] },
  eats: { legs: 'chair', near: [[4, 8], [11, -2], 'fist'], far: [[4, 7], [10, 0], 'fist'], rows: FULL[0], head: [0, 0, 0] },
  rolled: { legs: 'stands', near: [[-7, 7], [1, 12], 'fist'], far: [[7, 7], [-1, 12], 'fist'], rows: SURE },
  stares: { legs: 'chair', near: [[2, 8], [11, 5], 'fist'], far: [[4, 7], [12, 5], 'fist'], rows: STOPPED, head: [0, 0, -0.06] }
};

interface Him { task: Task; face: 1 | -1; aside: boolean; mouth: 0 | 1 | 2; breath: 0 | 1; chew: 0 | 1; boot: boolean; shod: boolean }

/** How high his hips are, for each way his legs go. */
const HIPS: Record<Legs, number> = { hangs: -24, stands: -24, kneels: -14, chair: -15, rises: -19 };
const THIGH = 11;

function build({ task, face, aside, mouth, breath, chew, boot, shod }: Him): Picture {
  const pose = POSES[task];
  const sheet = new Sheet(face, 84, 100);
  const paint = pose.paint ?? PAINT;
  const hanging = pose.legs === 'hangs';
  const hip = HIPS[pose.legs];
  const skin = hanging ? PINKED : body.SKIN;
  const over = pose.lean ?? 0;
  const up = hip - 13 - (hanging ? 0 : breath);
  const shod_ = { boot, shod };

  const leg = (side: 'near' | 'far', hx: number, knee: Spot, x: number, high: number, as: 'flat' | 'toedown') => {
    body.leg(sheet, { hip: [hx, hip], knee, ankle: [x, -2 - high], cloth: DENIM, widths: [6.6, 5.4, 4.4], far: side === 'far' });
    foot(sheet, shod_, side, { x, up: high, as });
  };
  const bent = (hx: number, x: number): Spot => joint(hx, hip, x, -2, THIGH, THIGH, 1);
  if (hanging) {
    // Like two strings of something, with a cask in each.
    leg('far', 3.5, [4, -13], 3, 3, 'toedown');
    cask(sheet, 5, hip + 10, true);
    leg('near', -3.5, [-4, -13], -3, 1, 'toedown');
    cask(sheet, -5, hip + 12, false);
  } else if (pose.legs === 'kneels') {
    leg('far', -2, [-1, -3], -12, 0, 'toedown');
    leg('near', 2, [12, hip + 1], 11, 0, 'flat');
    cask(sheet, 6, hip + 1, false);
  } else if (pose.legs === 'chair' || pose.legs === 'rises') {
    const rising = pose.legs === 'rises';
    leg('far', 1, rising ? [7, -11] : [8, hip - 1], rising ? 3 : 5, 0, 'flat');
    leg('near', -1, rising ? [10, -10] : [12, hip + 1], rising ? 9 : 13, 0, 'flat');
    cask(sheet, 4, hip + 1, false);
  } else {
    leg('far', 3, bent(3, 6.5), 6.5, 0, 'flat');
    cask(sheet, 5, hip + 10, true);
    leg('near', -3, bent(-3, -5.5), -5.5, 0, 'flat');
    cask(sheet, -5, hip + 10, false);
  }

  const shoulder = (side: 'near' | 'far'): Spot => [over + (side === 'near' ? -6.2 : 6.6), up + 2.6];
  const wrist = (side: 'near' | 'far'): Spot => {
    const [[x, y], [, [bx, by]]] = [shoulder(side), pose[side]];
    return [Math.round(x + bx), Math.round(y + by)];
  };
  const arm = (side: 'near' | 'far') => {
    const [[x, y], [[ax, ay], [bx], grip = 'fist']] = [shoulder(side), pose[side]];
    const flip = grip === 'palm' || grip === 'open' ? bx < 0 : false;
    body.arm(sheet, { shoulder: [x, y], elbow: [x + ax, y + ay], wrist: wrist(side), sleeve: MUSTARD, skin, widths: [6, 5.2, 4.6], cuff: CUFF, grip, flip, far: side === 'far' });
  };
  const knife = () => {
    const [x, y] = wrist('far');
    sheet.next();
    sheet.box(x, y - 7, 3, 5, WOOD);
    sheet.next();
    sheet.box(x - 2, y - 19, 7, 12, BLADE);
    sheet.box(x + 4, y - 20, 2, 12, BLADE);
  };
  if (!pose.over) {
    if (task === 'knife') knife();
    arm('far');
  }

  body.neck(sheet, [over, up - 2], skin);
  // The collar goes up on the hook, and he goes after it.
  if (hanging) body.paint(sheet, body.poly([-6, up - 5], [-2, up - 5], [2, up + 3], [-6, up + 3]), MUSTARD);
  jacket(sheet, false, { top: [over, up], hem: [0, hip + 1], sh: 7.4, waist: 5.8, low: 6.6 });
  let rows = task === 'ham' && aside ? ASIDE : task === 'eats' ? FULL[chew] : pose.rows;
  if (mouth && !hanging) rows = swap(rows, 12, OPEN[mouth]);
  else if (mouth) rows = swap(rows, 11, MOO.slice(11).join(' '));
  const [dx, dy, tilt] = pose.head ?? [0, 0, 0];
  sheet.next();
  draw(sheet, paint, rows, -7 + over + dx, up - rows.length + dy, tilt ? i => Math.round((i - 7) * tilt) : undefined);
  if (pose.over) arm('far');
  const [x, y] = wrist('near');
  if (task === 'cuts') {
    sheet.next();
    sheet.box(x + 3, y - 1, 12, 5, BLADE);
    sheet.box(x - 2, y - 2, 6, 3, WOOD);
  }
  arm('near');
  if (task === 'kneels') {
    // A cloth over his arm, and the better plate.
    sheet.next();
    sheet.box(x - 9, y - 1, 5, 9, WHITE);
    sheet.box(x - 9, y + 6, 5, 1, RED);
    plate(sheet, x + 2, y - 1);
  } else if (task === 'stacks') {
    // One pile, each plate with the shade of the next on it.
    sheet.next();
    [0, 1, 0, -1, 0, 1, 1].forEach((dx, i) => {
      sheet.box(x + dx - 4, y - 2 - i * 2, 15, 1, MARBLED[0]);
      sheet.box(x + dx - 3, y - 1 - i * 2, 13, 1, MARBLED[2]);
    });
  } else if (task === 'eats' || task === 'stares') {
    sheet.next();
    crust(sheet, x + 2, y - (task === 'eats' ? 2 : 4));
  }
  return sheet.finish();
}

function plate(sheet: Sheet, x: number, y: number): void {
  sheet.next();
  sheet.box(x - 7, y - 1, 15, 1, MARBLED);
  sheet.box(x - 4, y, 9, 1, MARBLED[2]);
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
