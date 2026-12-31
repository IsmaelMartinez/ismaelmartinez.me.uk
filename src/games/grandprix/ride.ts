/**
 * How a car sits on its springs and what is seen of that: how far it leans, where the helmet goes, when the floor touches the road, and
 * how somebody else's car moves about under its driver. It is drawn and heard and no more: the rules know nothing of it, and it draws no
 * luck of its own, so the same place on the same lap is the same every time. Pure and DOM-free.
 */
import { clamp } from '../engine/math';
import { TEMPER } from './temper';
import { DS, gapTo, wrap, type Track } from './track';
import type { Racer } from './race';

/** How far a body leans in a bend, rad, about the way it goes: positive is the right side down. A bend to the right presses the left side down. */
export const leans = (ay: number, much: number): number => -clamp(ay * 0.00105, -0.034, 0.034) * much;
/** And the helmet on its neck, over and above that. */
export const lolls = (ay: number): number => -clamp(ay * 0.0032, -0.1, 0.1);

/** The foot of the front wing's outer end: how far ahead, how far out and how far off the road it is at rest, m. It is what comes down first, and the floor's end behind is as low and as far off. */
export const FOOT = { x: 2.34, z: 0.835, y: 0.04 };
/** How much a body that has rolled, dived and sunk that far is held up by its stops, m, so that neither end goes into the road. */
export const stops = (roll: number, pitch: number, sunk: number): number =>
  clamp(0.01 - (FOOT.y + sunk - FOOT.x * Math.abs(pitch) - FOOT.z * Math.abs(roll)), 0, 0.09);

/** The same bump in the same place every lap: a number from nought to one for every `BUMP` metres of a circuit. */
const BUMP = 44;
/** Every circuit has one where the longest straight ends, worn into it by a season of braking: metres from the line, worked out once. */
const worst = new WeakMap<Track, number>();
function wornAt(t: Track): number {
  let at = worst.get(t);
  if (at !== undefined) return at;
  at = 0;
  for (let n = 0, most = 0; n < t.corners.length; n++) {
    const long = wrap(t.corners[n].from - t.corners[(n + t.corners.length - 1) % t.corners.length].to, t.n);
    if (long > most) [most, at] = [long, wrap(t.corners[n].from * DS - 190, t.length)];
  }
  worst.set(t, at);
  return at;
}
export function bumpAt(t: Track, s: number): number {
  const by = gapTo(wornAt(t), s, t.length) / BUMP;
  if (by >= 0 && by < 1) return Math.sin(by * Math.PI) ** 2;
  const u = s / BUMP;
  const b = Math.floor(u);
  const h = Math.sin(b * 127.1 + t.length * 3.7) * 43758.5453;
  // Up and down again within its stretch, and hardly any of them are worth the name.
  return (h - Math.floor(h)) ** 6 * Math.sin((u - b) * Math.PI) ** 2;
}
/** How hard the floor is on the road, 0 to 1: the air presses it down, a dip or the foot of a hill more, braking puts its nose down, and then it takes a bump to finish it. */
export function touches(t: Track, c: Pick<Racer, 'vx' | 'ax' | 'place' | 'entry' | 'surface'>): number {
  if (c.vx < 55 || t.def.wet || c.surface !== 'road') return 0;
  const { soft } = TEMPER[c.entry.team].body;
  const press = 0.56 * (c.vx / 85) ** 2 + 0.05 * Math.max(0, t.dip[c.place.i]) * c.vx * c.vx + 0.08 * clamp(-c.ax / 30, 0, 1) + 0.42 * bumpAt(t, c.place.s) + 0.22 * (soft - 1);
  return clamp((press - 0.86) * 6, 0, 1);
}

/** Seconds a tail is out before it is caught, and how far, rad. */
const CAUGHT = 0.42;
const OUT = 0.06;
/**
 * How far a rival's car stands across its own way, rad, its nose towards the inside of the bend: a little all through it, as any car
 * does that is driven as fast as it goes, and now and then, on the throttle out of a slow one, a tail that steps out and is caught, a
 * little way past straight and back. Who it happens to and where goes by who they are, where they are and which lap it is.
 */
export function stands(t: Track, c: Racer, k: number): number {
  if (c.vx < 12 || c.pit || c.twirl > 0) return 0;
  return clamp(c.ay * 0.0011, -0.03, 0.03) + steps(t, c, k);
}
/** The second half of that by itself: the smoke goes by it. */
export function steps(t: Track, c: Racer, k: number): number {
  if (c.vx < 8 || c.vx > 58 || c.pit || c.twirl > 0) return 0;
  const { feel } = TEMPER[c.entry.team];
  for (let n = 0; n < t.corners.length; n++) {
    const e = t.corners[n];
    if (e.radius > 95) continue;
    // From a little way past the apex, which is where the foot goes down.
    const past = gapTo(e.apex * DS + 10, c.place.s, t.length);
    if (past < 0 || past > 45) continue;
    // By the lap the bend was taken on, or it would change its mind on the line.
    const h = Math.sin((k + 1) * 78.233 + n * 37.719 + (c.lap - Number(c.place.s < e.apex * DS)) * 12.9898) * 43758.5453;
    const luck = h - Math.floor(h);
    const odds = 0.16 + (1 - c.entry.driver.skill) * 0.7 + 0.9 * (0.13 - feel.rear) + 6 * (feel.power - 1) + (t.def.wet ? 0.25 : 0);
    if (luck > odds) return 0;
    const u = past / c.vx / CAUGHT;
    if (u > 2) return 0;
    const wave = Math.sin(Math.PI * u) * (u < 1 ? 1 : 0.35);
    return wave * OUT * (0.55 + 0.45 * (1 - luck / odds)) * e.dir;
  }
  return 0;
}

/** Which way somebody driving looks, as a turn of the head to the right, rad: at the road they will be on in a third of a second. */
export function looks(t: Track, c: Pick<Racer, 'vx' | 'place'>): number {
  const i = wrap(c.place.i + Math.round((c.vx * 0.35 + 6) / DS), t.n);
  return clamp(t.lineK[i] * 11, -0.42, 0.42);
}
