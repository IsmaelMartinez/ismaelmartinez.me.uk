/**
 * Once round the casks and back, with the donkey leading. It sets off behind
 * them, comes along the front of the beach from one end to the other, putting
 * down a shoe, a foot and four hooves that keep better time, and goes home
 * behind the fire.
 */
import type { Frame } from './render';
import type { Ctx } from './brush';
import { drawCouple } from './dance';
import { drawFernando, type Stance } from './fernando';
import { drawUpright } from './upright';

type At = readonly [number, number];
/** Every so far along it, in units. The prints are all in the long stretch in front. */
const ROUTE: readonly At[] = [[648, 294], [560, 288], [496, 296], [468, 318], [498, 336], [620, 342], [800, 340], [980, 338], [1056, 334], [1078, 318], [1030, 300], [880, 296], [770, 280], [700, 284], [648, 294]];
const [FRONT, ROUNDS] = [3, 8];
const LEGS = ROUTE.slice(1).map(([x, y], i) => Math.hypot(x - ROUTE[i][0], (y - ROUTE[i][1]) * 1.6));
const ALL = LEGS.reduce((n, l) => n + l);
/** How many seconds it takes, if nobody hurries them: sixteen beats. */
export const LONG = (60 / 95) * 18;
/** And how many from wherever they are, when somebody has something to say. */
const HOME = 1.5;

/** Where the two of them are, `k` of the way round, and as far along as there are prints by then. */
export function roundAt(k: number): { x: number; y: number; to: number } {
  if (k <= 0) return { x: ROUTE[0][0], y: ROUTE[0][1], to: 0 };
  let d = Math.min(1, k) * ALL;
  let i = 0;
  while (i < LEGS.length - 1 && d > LEGS[i]) d -= LEGS[i++];
  const [[ax, ay], [bx, by]] = [ROUTE[i], ROUTE[i + 1]];
  const u = Math.min(1, d / LEGS[i]);
  const x = ax + (bx - ax) * u;
  return { x, y: ay + (by - ay) * u, to: i < FRONT ? 0 : i < ROUNDS ? x : Infinity };
}

/** What the dance remembers from one picture to the next: when it began, and from where and when they were called home. */
let began: number | null = null;
let called: { at: number; k: number } | null = null;

/** Where the two of them were in the last picture, or null. */
let last: number | null = null;
export const dancedTo = (): number | null => last;

/** How far round they are, or null when nobody is dancing. */
export function danced(f: Frame): number | null {
  const k = reached(f);
  last = k === null ? null : roundAt(k).x;
  return k;
}
function reached(f: Frame): number | null {
  const s = f.story;
  const line = f.line?.key;
  if (s.place !== 'night' || s.talk !== 'lead' || !s.asked.includes('lead.led') || line === 'ask.lead.led') {
    began = called = last = null;
    return null;
  }
  if (f.still) return 1;
  began ??= f.clock - (line === 'nt.lead.led' ? f.line!.age : 0);
  const k = Math.min(1, (f.clock - began) / LONG);
  const dancing = !line || line === 'nt.lead.led' || line === 'nt.lead.three';
  if (dancing && !called) return k;
  called ??= { at: f.clock, k };
  return Math.min(1, called.k + (1 - called.k) * ((f.clock - called.at) / HOME));
}

/** The two of them on their way round. */
export function drawWaltz(ctx: Ctx, f: Frame, x: number, y: number, talking: boolean): void {
  drawCouple(ctx, { who: 'donkey', age: f.clock - (began ?? 0), stopped: false, open: 0, talking: talking ? 'paco' : null, shut: true, boot: false, hat: false, clock: f.clock, awake: true, at: [x, y] });
}

/** Where they stand when they stand, which is between the casks: him, and whoever has hold of him. */
const [HIM, IT, FEET] = [630, 676, 306] as const;
const HOLDS: Stance = { hat: 'off', bare: true, face: 1, near: [3, 0], far: [-4, 0], farArm: [[6, -1], [12, -8]], nearArm: [[4, 5], [12, 3]] };

/** Stopped: for a hoof that is not sure, for a shoe that is not there, and for a word. */
export function drawHome(ctx: Ctx, f: Frame, talking: boolean): void {
  const line = f.line?.key;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  const clock = f.still ? 0 : f.clock;
  if (line === 'nt.lead.unsure') {
    // Out, in, out, and back where it was.
    const step = f.still ? 1 : [0, 1, 2, 1, 3, 3, 1, 0, 0, 0][Math.floor(age * 2.6) % 10];
    drawUpright(ctx, IT, FEET, { near: [6, 0], far: [[-5, 0], [-9, 5], [-14, 2], [-3, 6]][step] as [number, number], lean: 5, hold: [-20, -28], lead: [-15, -44] }, false, clock);
    drawFernando(ctx, HIM, FEET, { ...HOLDS, nod: [1, 1, -0.2], gentle: true }, talking, f.clock);
    return;
  }
  if (line === 'nt.lead.shoe') {
    const up = f.still ? 0 : Math.floor(age * 3) % 2;
    drawUpright(ctx, IT + 6, FEET, { near: [6, 0], far: [-6, 0], lean: 6, hold: [-10, -22], lead: [-12, -24] }, false, clock);
    drawFernando(ctx, HIM, FEET, { hat: 'off', bare: true, face: 1, near: [1, 0], far: [11, 7 + up], nearArm: [[-7, -1], [-13, -5]], farArm: [[6, 4], [11, 9]], nod: [1, 1, -0.16], open: 'near' }, talking, f.clock);
    return;
  }
  // A word in the only ear long enough for it.
  drawUpright(ctx, IT, FEET, { near: [6, 0], far: [-6, 0], lean: 12, hold: [-11, -20], lead: [-12, -23] }, false, clock);
  drawFernando(ctx, HIM + 6, FEET, { hat: 'off', bare: true, face: 1, near: [5, 0], far: [-4, 0], bend: 3, nearArm: [[-5, 5], [-2, 11]], farArm: [[6, -2], [9, -9]], open: 'far', nod: [0, 0, 0.12] }, talking, f.clock);
}
