/** A driver who goes straight on across a corner, for the tests of the track limits: along the chord from one side of it to the other, at several widths and speeds, or along the road. */
import { createSession, putOnTrack, tickSession, type Mode, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { DS, gapTo, wrap, type Track } from '../../src/games/grandprix/track';
import { lateralGrip } from '../../src/games/grandprix/car';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { clamp } from '../../src/games/engine/math';

const DT = 1 / 120;
/** Metres before the apex the run begins, and after it ends: far enough for all that is owed to have been asked for, and mostly paid. */
const BEFORE = 200;
const AFTER = 1000;
/** Metres either side of the apex within which leaving the road is of this corner. */
const HERE = 150;

/** `f` how far towards the chord, `a` half its length in metres, `m` the pace, `flat` whether nobody lifts on the way across. */
export interface Way { f: number; a: number; m: number; flat: boolean; /** The pace on the way across, where it is a dawdle. */ slow?: number }
export const ROAD: readonly Way[] = [0.94, 0.98, 1, 1.03, 1.06].map(m => ({ f: 0, a: 60, m, flat: false }));
export const CHORDS: readonly Way[] = [0.35, 0.6, 0.85, 1].flatMap(f => [35, 60, 90, 130].flatMap(a => ([[1.03, false], [1, true], [1.03, true]] as const).map(([m, flat]) => ({ f, a, m, flat }))));

export interface Run {
  /** Seconds taken, what is still owed at the end of it counted in. */
  time: number;
  /** Seconds beyond the limits at this corner, and seconds the rules asked back. */
  off: number;
  charged: number;
  /** What was still owed at the end. */
  owed: number;
  events: RaceEvent[];
}
export interface How {
  mode: Mode;
  /** Whether the car may be steered off the road and hit a wall without the run being thrown away. */
  rough?: boolean;
  start?: (s: Session) => void;
  each?: (s: Session, events: RaceEvent[]) => void;
}

export function drive(t: Track, q: number, { f, a, m, flat, slow }: Way, { mode, rough, start, each }: How): Run | null {
  const apex = t.corners[q].apex;
  const span = Math.round(BEFORE / DS);
  const i0 = wrap(apex - span, t.n);
  const len = span + Math.round(AFTER / DS);
  const a0 = Math.round(a / DS);
  const pt = (i: number, d: number): number[] => {
    i = wrap(i, t.n);
    return [t.x[i] - t.tz[i] * d, t.z[i] + t.tx[i] * d];
  };
  const s = createSession(t, { mode, laps: 99, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'pro', seed: 1 });
  const c = s.cars[0];
  s.phase = 'live';
  putOnTrack(t, c, i0 * DS, t.line[i0]);
  c.vx = c.profile[i0] * 0.97;
  c.gear = 5;
  // A run over the line begins on the lap before, so that a qualifying lap is not ended by it.
  c.lap = i0 + len >= t.n ? -1 : 0;
  c.dist = c.lap ? c.place.s - t.length : c.place.s;
  start?.(s);
  const [p0, p1] = [pt(apex - a0, t.line[wrap(apex - a0, t.n)]), pt(apex + a0, t.line[wrap(apex + a0, t.n)])];
  const along = (i: number): number => gapTo(wrap(apex - a0, t.n), i, t.n) / (2 * a0);
  const across = (u: number): boolean => f > 0 && u > 0 && u < 1;
  const path: number[][] = [];
  for (let k = -40; k < len + 80; k++) {
    const i = wrap(i0 + k, t.n);
    const line = pt(i, t.line[i]);
    const u = along(i);
    path.push(across(u) ? line.map((v, n) => v + (p0[n] + (p1[n] - p0[n]) * u - v) * f) : line);
  }
  let [time, off, last, ran, charged] = [0, 0, c.place.s, 0, 0];
  const events: RaceEvent[] = [];
  while (ran < len * DS) {
    const look = clamp(c.vx * 0.5, 8, 44);
    const [px, pz] = path[clamp(Math.round(gapTo(i0, c.place.i, t.n)) + Math.round(look / DS) + 40, 0, path.length - 1)];
    const turn = Math.atan2(pz - c.z, px - c.x) - Math.atan2(Math.sin(c.a) * c.vx + Math.cos(c.a) * c.vy, Math.cos(c.a) * c.vx - Math.sin(c.a) * c.vy);
    const bend = (2 * Math.sin(turn)) / Math.hypot(px - c.x, pz - c.z);
    const most = Math.min(1 / 7.5, (lateralGrip(c.spec, c.vx) * 1.03) / Math.max(1, c.vx * c.vx));
    let brake = 0;
    for (let n = 2; n < 90; n += 2) {
      const j = wrap(c.place.i + n, t.n);
      const target = across(along(j)) && (slow || flat) ? (slow ? c.profile[j] * slow : 95) : c.profile[j] * m;
      if (c.vx > target) brake = Math.max(brake, (c.vx * c.vx - target * target) / (2 * n * DS) / (lateralGrip(c.spec, c.vx) * 0.92));
    }
    const over = !(flat && across(along(c.place.i))) && c.vx > c.profile[c.place.i] * m * 1.02;
    const now = tickSession(s, { steer: clamp(bend / most, -1, 1), throttle: brake > 0.62 || over ? 0 : 1, brake: brake > 0.62 ? clamp(brake * 1.05, 0, 1) : 0, boost: false }, DT);
    each?.(s, now);
    for (const e of now) {
      if (e.type === 'cut') charged += e.cost;
      events.push(e);
    }
    time += DT;
    ran += gapTo(last, c.place.s, t.length);
    last = c.place.s;
    if (time > 90 || (!rough && now.some(e => e.type === 'reset' || (e.type === 'hit' && e.wall && e.force > 0.3)))) return null;
    // Beyond the limits as the rules have them, not merely with a wheel on the grass.
    if (c.surface !== 'road' && c.surface !== 'kerb' && Math.abs(c.place.d) > t.half + 1.64 && Math.abs(gapTo(apex, c.place.i, t.n)) * DS < HERE) off += DT;
  }
  return { time: time + c.owed, off, charged, owed: c.owed, events };
}

/** The best of these, among those that `counts`. */
export function best(t: Track, q: number, ways: readonly Way[], how: How, counts: (r: Run) => boolean = () => true): (Run & { way: Way }) | null {
  let found: (Run & { way: Way }) | null = null;
  for (const way of ways) {
    const r = drive(t, q, way, how);
    if (r && counts(r) && (!found || r.time < found.time)) found = { ...r, way };
  }
  return found;
}
/** The corner whose apex is at this many metres. */
export const cornerAt = (t: Track, s: number): number => t.corners.findIndex(c => c.apex * DS === s);
