/**
 * Track limits. A corner cut was worth up to three and a half seconds and cost nothing, so now it is paid back: what the road
 * would have taken is worked out from the car's own speed profile, at the pace the driver was going just before, and whatever
 * they saved by leaving it is taken out of their power soon afterwards. Running wide and losing time costs nothing further,
 * nor does being pushed off, and the pits and their slip roads are left alone. Only the player can leave the road, so only
 * the player is watched. In the rain nobody is: it takes enough off them already. DOM-free.
 */
import { clamp } from '../engine/math';
import { DS, wrap } from './track';
import { driveForce, type CarSpec } from './car';

/** Metres before leaving the road that the saving is counted from, since the brakes are left late for a cut; and after rejoining it, since the speed is carried on. */
const BEFORE = 160;
const AFTER = 140;
/** Metres before that by which the driver's own pace is judged, and the slowest pace anybody is allowed: or crawling up to a chicane would make a fortune of it. */
const PACE_OVER = 400;
const SLOWEST = 1.12;
/** Seconds that are let pass, for a wheel too many is no cut; and what the road is taken to cost beyond the driver's pace on the straight before it, since bends are where people lose most on the profile. */
export const FREE = 0.25;
const BENDS = 1.02;
/** The most throttle while something is owed, and seconds after a knock from another car in which leaving the road is their doing. */
export const HOLD = 0.25;
const KNOCKED = 1.5;
/** Seconds off the road within which a knock is taken to be what put them there: the two need not be felt in the same step. */
const AT_ONCE = 0.3;

const RING = 1024;

export interface Limits {
  /** The time, and what the profile would have taken, at each sample of the road lately gone by. */
  time: Float64Array;
  due: Float64Array;
  /** The oldest sample that may be trusted and the newest written; the distance raced and the profile's clock as last seen. */
  first: number;
  head: number;
  dist: number;
  clock: number;
  /** An excursion that is yet to be judged: from which sample it counts and at which it is judged. */
  from: number;
  till: number;
  /** When another car last touched this one, and when the excursion that is open began. */
  knock: number;
  left: number;
  /** They are off the road, and were put there by somebody: then they are let be until they are back on it, however long that takes. */
  away: boolean;
  spared: boolean;
  /** The speed the car would have by now with nothing held back. */
  free: number;
}

export const newLimits = (): Limits => ({ time: new Float64Array(RING), due: new Float64Array(RING), first: 0, head: NaN, dist: 0, clock: 0, from: NaN, till: 0, knock: -9, left: 0, away: false, spared: false, free: 0 });

/** Nothing that went before counts: the car has been through the pits. */
export function forget(l: Limits): void {
  l.head = NaN;
  l.from = NaN;
  // Nor is the speed they came in with: what the lane takes from them is no payment.
  l.free = 0;
}

/** Another car touched this one: leaving the road just after is not held against them. What was already cut still is, or a tap on the way back would wipe it away. */
export function knocked(l: Limits, now: number): void {
  l.knock = now;
  if (now - l.left < AT_ONCE) {
    l.from = NaN;
    l.spared = true;
  }
}

/** The seconds that an excursion still open has saved; it is closed by asking. */
export function judge(l: Limits, now: number): number {
  const { from, head } = l;
  l.from = NaN;
  if (Number.isNaN(from)) return 0;
  const oldest = Math.max(l.first, head - RING + 1);
  const a = Math.max(from, oldest);
  const p = Math.max(a - PACE_OVER / DS, oldest);
  const [t0, d0] = [l.time[wrap(a, RING)], l.due[wrap(a, RING)]];
  const due = d0 - l.due[wrap(p, RING)];
  const pace = due > 0 ? clamp((t0 - l.time[wrap(p, RING)]) / due, 1, SLOWEST) : 1;
  const road = (l.clock - d0) * pace;
  const took = now - t0;
  return road - took > FREE ? road * BENDS - took : 0;
}

/** Keeps the clocks, and gives the seconds to be taken back the moment an excursion has been judged, else nothing. `at` is the profile's speed here. */
export function watch(l: Limits, dist: number, at: number, off: boolean, now: number): number {
  const i = Math.floor(dist / DS);
  if (Number.isNaN(l.head)) {
    Object.assign(l, { first: i, head: i, dist, clock: 0 });
    l.time[wrap(i, RING)] = now;
    l.due[wrap(i, RING)] = 0;
  }
  if (dist > l.dist) {
    l.clock += (dist - l.dist) / at;
    l.dist = dist;
  }
  while (l.head < i) {
    l.head++;
    l.time[wrap(l.head, RING)] = now;
    l.due[wrap(l.head, RING)] = l.clock;
  }
  // Asked only as they leave: pushed a long way out, nobody is back within the time that a knock is remembered for.
  if (off && !l.away) l.spared = now - l.knock <= KNOCKED;
  l.away = off;
  if (off && !l.spared) {
    if (Number.isNaN(l.from)) {
      l.from = i - BEFORE / DS;
      l.left = now;
    }
    l.till = i + AFTER / DS;
  }
  return !off && i >= l.till ? judge(l, now) : 0;
}

/** What holding the power back has cost in this step, s: measured against the car that was not held, which gets all the throttle asked for, and no more than this one where the engine has nothing to push with (`pulling`). */
export function held(l: Limits, spec: CarSpec, v: number, at: number, throttle: number, brake: number, pulling: boolean, dt: number): number {
  // Off the throttle or on the brake, both would be slowing alike.
  l.free = brake > 0.1 || throttle <= HOLD ? v : clamp(l.free + ((pulling ? driveForce(spec, l.free) * throttle : 0) - spec.drag * l.free * l.free) * dt, v, Math.max(v, at));
  return (dt * (l.free - v)) / Math.max(20, l.free);
}
