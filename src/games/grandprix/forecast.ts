/**
 * Where a stop will leave somebody, before it is over: how long a car has still to spend in the pits, when everybody else
 * will be at the end of the way out, and what place that makes. The words, the line under the place and the race for the road
 * at the exit all read it from here, so that they cannot say different things. Pure and DOM-free.
 */
import { DS, type Track } from './track';
import { boxAt, fromLine, laneOf, lanePace } from './pits';
import { jobs, stopTime } from './damage';
import { lifeOf, stopPays } from './stops';
import { clocked as at } from './pace';
import { TEAMS } from './teams';
import type { Racer, Session } from './race';

/** m/s² a car slows down for its box with, and pulls away from it with. */
const STOPS = 11;
const GOES = 8.5;

/** Seconds to `to` from `u` metres past the line, in the lane, from `v` m/s: standing still where it has to be `stop` (or nowhere, NaN). */
function through(t: Track, u: number, to: number, v: number, stop: number): number {
  let time = 0;
  const step = 2;
  for (let at = u; at < to; at += step) {
    const near = stop - at;
    const most = near > 0 ? Math.sqrt(2 * STOPS * Math.max(0.6, near)) : 90;
    // Past the box it has pulled away from nothing.
    if (near <= 0 && near > -step) v = 3;
    v = Math.max(3, Math.min(lanePace(t, at), most, Math.sqrt(v * v + 2 * GOES * step)));
    time += Math.min(step, to - at) / v;
  }
  return time;
}

/** Seconds a car that is in the pits, or on its last metres to them, still needs to the end of the way out. */
export function visit(s: Session, c: Racer): number {
  const t = s.track;
  const L = laneOf(t);
  const u = fromLine(t, c.place.s);
  const p = c.pit;
  const from = Math.max(u, L.off);
  const before = u < L.off ? (L.off - u) / Math.max(30, c.vx) : 0;
  if (p?.phase === 'out') return through(t, from, L.on, Math.max(c.vx, 3), NaN);
  const box = boxAt(TEAMS[c.entry.team].rank);
  if (p?.phase === 'stop') {
    const gain = p.gain ?? 0;
    return p.left / (1 + gain / Math.max(0.1, p.total - gain)) + through(t, u, L.on, 3, NaN);
  }
  // Called off or missed, there is no stop in it. A rival's call is over as soon as it has turned in.
  if (c.entry.player && !s.demo && !c.finished && !c.boxing) return before + through(t, from, L.on, Math.max(c.vx, 20), NaN);
  return before + through(t, from, L.on, Math.max(c.vx, 20), box) + stopTime(jobs(c.health)) + (p?.fine ?? 0);
}

const clocked = (s: Session, dist: number): number => at(s.clock, s.track.length, dist);

/** Seconds a lap takes that car alone, by its own profile. */
const laps = new WeakMap<Float32Array, number>();
function lapOf(c: Racer): number {
  let time = laps.get(c.profile);
  if (time === undefined) {
    time = c.profile.reduce((a, v) => a + DS / v, 0);
    laps.set(c.profile, time);
  }
  return time;
}

/** Seconds until a car is `dist` metres into the race, nought once it has been. */
function until(s: Session, c: Racer, dist: number): number {
  if (c.dist >= dist) return 0;
  const L = laneOf(s.track);
  const u = fromLine(s.track, c.place.s);
  // A rival drives its own profile, on the tyres it has; the player as well as they do on their own.
  const pace = (c.entry.player && !s.demo ? 1 : lapOf(c) / s.clock[s.clock.length - 1]) / Math.sqrt(s.wear ? c.hurt.grip : 1);
  const road = (from: number, to: number): number => Math.max(0, clocked(s, to) - clocked(s, from)) * pace;
  // Whoever is a lap down has that still to drive once out of the pits.
  const after = c.dist + L.on - u;
  if (c.pit) return visit(s, c) + road(after, dist);
  if (c.boxing && u < L.off) {
    const off = c.dist + L.off - u;
    if (off < dist) return road(c.dist, off) + through(s.track, L.off, L.on, 40, boxAt(TEAMS[c.entry.team].rank)) + stopTime(jobs(c.health)) + road(after, dist);
  }
  return road(c.dist, dist);
}

export interface Forecast {
  place: number;
  /** Whoever is just in front there and just behind, by their number in the session, or -1, and seconds to them. */
  ahead: number;
  behind: number;
  before: number;
  after: number;
}

/** How everybody stands when the player comes to the end of the way out, with a stop that goes as it is going. Null when they are not coming in. */
export function forecast(s: Session): Forecast | null {
  const me = s.cars[s.player];
  const t = s.track;
  const L = laneOf(t);
  const u = fromLine(t, me.place.s);
  if (!(me.pit || (me.boxing && u > L.off - 500 && u < 0)) || me.finished || u > L.on) return null;
  const mine = visit(s, me);
  const there = me.dist + L.on - u;
  const f: Forecast = { place: 1, ahead: -1, behind: -1, before: Infinity, after: Infinity };
  s.cars.forEach((c, k) => {
    // Whoever has had the flag goes on driving, but counts for no more than they had then.
    if (c === me || (c.finished && c.lap * s.track.length < there)) return;
    const by = until(s, c, there) - mine;
    if (by <= 0) f.place++;
    // Somebody who has gone by already is told by the road between.
    const gap = c.dist >= there ? -mine - (clocked(s, c.dist) - clocked(s, there)) : by;
    if (gap <= 0 && -gap < f.before) [f.ahead, f.before] = [k, -gap];
    if (gap > 0 && gap < f.after) [f.behind, f.after] = [k, gap];
  });
  return f;
}

/** By how many seconds the player beats each car to the end of the way out, less than nought when it goes by first: those near enough to be a race. */
export function rivalsAtExit(s: Session): { car: number; by: number }[] {
  const me = s.cars[s.player];
  const L = laneOf(s.track);
  const u = fromLine(s.track, me.place.s);
  if (me.pit?.phase !== 'out' || u > L.on || me.finished) return [];
  const mine = visit(s, me);
  const there = me.dist + L.on - u;
  // By the road and not by the race: somebody a lap behind wants the same piece of it.
  return s.cars.flatMap((c, k) => {
    if (c === me || c.pit || c.finished || c.vx < 15) return [];
    const lap = Math.round((c.dist - me.dist) / s.track.length) * s.track.length;
    const end = there + lap;
    const by = (c.dist >= end ? -(c.dist - end) / c.vx : until(s, c, end)) - mine;
    return Math.abs(by) < 3.5 ? [{ car: k, by }] : [];
  });
}

/** The same when it is the named rival who comes out and the player who is on the road: by how many seconds the player is first. */
export function foeAtExit(s: Session): { by: number } | null {
  const [me, foe] = [s.cars[s.player], s.cars[s.foe]];
  if (!foe || foe.pit?.phase !== 'out' || me.pit || me.finished || me.vx < 15 || !me.stops) return null;
  const u = fromLine(s.track, foe.place.s);
  const end = foe.dist + laneOf(s.track).on - u;
  const by = visit(s, foe) - (me.dist >= end ? -(me.dist - end) / me.vx : until(s, me, end));
  return Math.abs(by) < 3.5 ? { by } : null;
}

/** What a stop costs against driving on, s. */
const costs = new WeakMap<Float32Array, number>();
export function stopCosts(s: Session): number {
  let cost = costs.get(s.clock);
  if (cost === undefined) {
    const L = laneOf(s.track);
    cost = through(s.track, L.off, L.on, 40, boxAt(4)) + 4.4 - (clocked(s, L.on) - clocked(s, L.off));
    costs.set(s.clock, cost);
  }
  return cost;
}

/** Whether a car has its stop still to make, as far as anybody outside its garage can tell: by the tyres it will have when it next comes by. */
function owes(s: Session, c: Racer): boolean {
  const togo = s.laps - c.lap - 1;
  if (!s.wear || c.stops || c.finished || togo < 1) return false;
  const left = Math.min(1, c.lap + 1 - c.dist / s.track.length);
  return stopPays(Math.max(0, c.health.tyres - left / lifeOf(s.laps)), togo, s.laps);
}

/** The place each stop still to be made would leave the player in, give or take `slack` seconds. The same as the place they are in once nobody owes one. */
export function afterStops(s: Session, slack = 0): number {
  const L = laneOf(s.track);
  const stands = (c: Racer): number => {
    if (c.finished) return clocked(s, c.lap * s.track.length);
    const u = fromLine(s.track, c.place.s);
    const lost = c.pit && u < L.on ? visit(s, c) - (clocked(s, c.dist + L.on - u) - clocked(s, c.dist)) : owes(s, c) ? stopCosts(s) : 0;
    return clocked(s, c.dist) - lost;
  };
  const me = s.cars[s.player];
  const mine = stands(me);
  return 1 + s.cars.filter(c => c !== me && stands(c) > mine + slack).length;
}

/** Seconds either way that nobody can be sure of, how often a race of so many parts to the lap is looked at again, and for how long what is found has to hold. */
const UNSURE = 1;
const PARTS = 3;
const HOLDS = 2;
export interface Outlook {
  from: number;
  to: number;
  /** Which way it went, on the look after a stop was really made. */
  turn: '' | 'up' | 'down';
}
/**
 * The place after the stops as something to be read at a glance: from one place to another while it is close, looked at again
 * three times a lap and whenever somebody has made a stop, and never changed for what does not last. Cars that swap
 * back and forth on the road are no news.
 */
export function createOutlook(): (s: Session) => Outlook | null {
  let now: Outlook | null = null;
  let [part, made, since] = [-1, -1, -1];
  let fresh = false;
  let next = { from: 0, to: 0 };
  return s => {
    const me = s.cars[s.player];
    if (!s.wear || s.phase !== 'live' || me.pit || me.finished || !s.cars.some(c => c.stops)) return (now = null);
    const seen = { from: afterStops(s, UNSURE), to: afterStops(s, -UNSURE) };
    const at = Math.floor((me.dist / s.track.length) * PARTS);
    const stops = s.cars.reduce((n, c) => n + c.stops, 0);
    if (!now) [now, part, made] = [{ ...seen, turn: '' }, at, stops];
    if (at !== part || stops !== made) {
      if (stops !== made) fresh = true;
      [part, made, since, next] = [at, stops, s.time, seen];
    }
    if (since < 0) return now;
    if (seen.from !== next.from || seen.to !== next.to) [since, next] = [s.time, seen];
    else if (s.time - since >= HOLDS) {
      const by = seen.from + seen.to - now.from - now.to;
      // A step by less than a whole place says nothing.
      if (Math.abs(by) > 2 || (seen.from === seen.to && by)) now = { ...seen, turn: !fresh ? '' : by < 0 ? 'up' : 'down' };
      since = -1;
      fresh = false;
    }
    return now;
  };
}

