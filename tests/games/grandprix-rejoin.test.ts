/** Getting in and out of the pits among other people: who gives way to whom, what the end of the wall costs, and when a call stands. */
import { describe, expect, it } from 'vitest';
import type { DriveInput } from '../../src/games/grandprix/car';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { fromLine, goresOf, laneOf, lanePath, pitSide } from '../../src/games/grandprix/pits';
import { callPit, createSession, putOnTrack, reachable, tickSession, type Racer, type Session, type SessionOptions } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, DS, gapTo, type Track } from '../../src/games/grandprix/track';
import { keyboardDriver, lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const ALL = Object.keys(CIRCUITS) as CircuitId[];
const EVERYBODY = entriesOf(newCareer());
const MINE = EVERYBODY.filter(e => e.player);
const laid = new Map<string, Track>();
const lay = (id: CircuitId, wet = false): Track => laid.get(id + wet) ?? laid.set(id + wet, buildTrack(id, wet)).get(id + wet)!;
const at = (t: Track, u: number): number => (u + t.length) % t.length;

function race(t: Track, others: number, more: Partial<SessionOptions> = {}): Session {
  const s = createSession(t, { mode: 'race', laps: 5, entries: [...MINE, ...EVERYBODY.filter(e => !e.player).slice(0, others)], difficulty: 'pro', seed: 3, toll: 'tyres', ...more });
  s.phase = 'live';
  s.time = 60;
  return s;
}
function set(s: Session, c: Racer, u: number, d: number, v: number): void {
  const t = s.track;
  putOnTrack(t, c, at(t, u), d);
  Object.assign(c, { vx: v, gear: 5, lap: 1, dist: t.length * (u < 0 ? 2 : 1) + u });
}
const IDLE: DriveInput = { steer: 0, throttle: 0, brake: 0, boost: false };

/**
 * The player just out of the pits and holding the edge of the road at the speed they came out with, with a rival so many metres behind,
 * faster, and so many metres to the other side. How near the two came while level, and the speed the rival gave away for it, km/h.
 */
function beside(t: Track, back: number, apart: number, faster: number, seconds: number, alone = false): { nearest: number; low: number } {
  const s = race(t, 1);
  const [me, o] = s.cars;
  const pits = pitSide(t);
  const L = laneOf(t);
  const edge = pits * (t.half - 1.7);
  const v = Math.min(55, me.profile[Math.floor((L.on + 5) / DS)] * 0.92);
  let u = L.on + 5;
  set(s, me, u, edge, v);
  me.joined = s.time;
  set(s, o, u - back, edge - pits * apart, v + faster);
  let nearest = 99;
  let low = 0;
  for (let k = 0; k < seconds / DT; k++) {
    u += v * DT;
    // Held there by hand: what is asked is what the other one does.
    set(s, me, alone ? u + 900 : u, edge, v);
    // What it finds to catch a leader 900 m up the road has nothing to do with it.
    o.zeal = 0;
    const was = o.vx;
    tickSession(s, IDLE, DT);
    low += Math.max(0, was - o.vx);
    if (Math.abs(gapTo(o.place.s, me.place.s, t.length)) < 5) nearest = Math.min(nearest, Math.abs(o.place.d - me.place.d));
  }
  return { nearest, low: low * 3.6 };
}

describe('coming out beside somebody', () => {
  it('is not driven into: whoever is alongside stays on the side they are on', () => {
    let level = 0;
    for (const id of ALL) for (const back of [-3, 0, 3]) {
      const { nearest } = beside(lay(id), back, 3.3, 2, 2.5);
      if (nearest < 90) level++;
      expect(nearest, `${id}, ${back} m behind`).toBeGreaterThan(2.3);
    }
    expect(level).toBe(ALL.length * 3);
  });

  it('is no reason to brake for anybody who has the other side of the road to go by on', () => {
    for (const id of ALL) {
      const t = lay(id);
      const [with_, without] = [beside(t, 14, 5.4, 9, 1.1), beside(t, 14, 5.4, 9, 1.1, true)];
      expect(with_.low - without.low, id).toBeLessThan(15);
    }
  });
});

describe('the end of the pit wall', () => {
  it('takes no wing off anybody who steers for the road a little early', () => {
    for (const id of ALL) {
      const t = lay(id);
      const s = race(t, 0);
      const [c] = s.cars;
      const nose = goresOf(t).out.nose;
      let worst = 0;
      for (const [from, steer] of [[laneOf(t).out + 1, 0.25], [laneOf(t).out + 1, 0.6], [nose - 30, 1]]) {
        set(s, c, from, pitSide(t) * lanePath(t, from), 50);
        c.pit = { phase: 'out', off: 0 } as never;
        c.boxing = false;
        for (let k = 0; k < 3 / DT && fromLine(t, c.place.s) < nose + 4; k++) for (const e of tickSession(s, { ...IDLE, steer: -steer * pitSide(t), throttle: 1 }, DT)) if (e.type === 'hit') worst = Math.max(worst, e.force);
      }
      expect(worst, id).toBeLessThan(0.14);
    }
  });
});

describe('a call to the pits', () => {
  /** Whoever has called and then keeps to the racing line: metres before the end of the wall at which they are told that it is off. */
  const past = (id: CircuitId, wet: boolean): number => {
    const t = lay(id, wet);
    const s = race(t, 0);
    const [c] = s.cars;
    const L = laneOf(t);
    const u = L.off - 300;
    set(s, c, u, t.line[Math.floor(at(t, u) / DS)], c.profile[Math.floor(at(t, u) / DS)] * 0.8);
    c.boxing = true;
    const line = lineDriver(0.93);
    for (let k = 0; k < 30 / DT; k++) {
      // The driver of these tests goes in when called, so it is not told.
      const called: boolean = c.boxing;
      c.boxing = false;
      const hands = line(s);
      c.boxing = called;
      for (const e of tickSession(s, hands, DT)) if (e.type === 'missedPit') return goresOf(t).in.nose - fromLine(t, c.place.s);
    }
    return NaN;
  };
  it('lapses in the wet while there is still wall to come, for somebody who drives on', () => {
    const left = ALL.map(id => past(id, true));
    expect(left.filter(q => q > 8).length, left.map(q => q.toFixed(0)).join(' ')).toBeGreaterThan(5);
  });

  it('never lapses for somebody on their way over, though they are late', () => {
    let [made, said] = [0, 0];
    for (const id of ALL) for (const seed of [1, 2]) {
      const t = lay(id, true);
      const s = race(t, 0, { steady: true });
      const [c] = s.cars;
      const u = laneOf(t).off - 500;
      set(s, c, u, t.line[Math.floor(at(t, u) / DS)], c.profile[Math.floor(at(t, u) / DS)] * 0.75);
      c.boxing = true;
      const bot = keyboardDriver({ lag: 0.2, tap: 0.09, pace: 0.85, hold: 0.45, seed, pits: true });
      let end = false;
      for (let k = 0; k < 50 / DT && !end; k++) for (const e of tickSession(s, bot(s), DT)) {
        // Missed at the very end of the wall is missed as ever; told off before it is what must not be.
        if (e.type === 'missedPit') [said, end] = [said + Number(goresOf(t).in.nose - fromLine(t, c.place.s) > 4), true];
        if (e.type === 'pit') [made, end] = [made + 1, true];
      }
    }
    expect(said).toBe(0);
    expect(made).toBeGreaterThan(28);
  });

  it.each([['keeping straight on', 0, true], ['on their way over', 3, false], ['sliding the other way', -9, false]] as const)('a moment before the wall is off for somebody %s: %i m/s, %s', (_, over, off) => {
    const t = lay('monza', true);
    const s = race(t, 0);
    const [c] = s.cars;
    const u = goresOf(t).in.nose - 14;
    set(s, c, u, -pitSide(t) * 4, 55);
    // Going that way at that speed, with the nose along the road.
    Object.assign(c, { boxing: true, vy: pitSide(t) * over, a: Math.atan2(t.tz[c.place.i], t.tx[c.place.i]) });
    let told = false;
    for (let k = 0; k < 10; k++) for (const e of tickSession(s, IDLE, DT)) told ||= e.type === 'missedPit';
    expect(told).toBe(off);
  });

  it('is taken as late as hands can keep it on the fast straights, and no later', () => {
    for (const [id, yes, no] of [['interlagos', 100, 60], ['monza', 115, 80], ['estoril', 105, 70], ['silverstone', 95, 60]] as const) {
      const t = lay(id);
      for (const [left, want] of [[yes, true], [no, false]] as const) {
        const s = race(t, 0);
        const [c] = s.cars;
        const u = goresOf(t).in.nose - left;
        const i = Math.floor(at(t, u) / DS);
        set(s, c, u, t.line[i], c.profile[i] * 0.93);
        expect(reachable(s), `${id}, ${left} m before the wall at ${(c.vx * 3.6).toFixed(0)}`).toBe(want);
        callPit(s);
        expect(c.boxing).toBe(true);
      }
    }
  });

  it('lets nobody swing across to it with the throttle down, and leaves whoever is beside it alone', () => {
    const t = lay('monaco');
    for (const [far, most] of [[6, 0.2], [0.5, 1]]) {
      const s = race(t, 0);
      const [c] = s.cars;
      const u = laneOf(t).off + 20;
      set(s, c, u, pitSide(t) * (lanePath(t, u) - far), 29);
      Object.assign(c, { boxing: true, vy: pitSide(t) * 3 });
      tickSession(s, { ...IDLE, throttle: 1, steer: pitSide(t) }, DT);
      expect(c.throttle).toBe(most);
    }
  });
});

describe('the brakes that press themselves', () => {
  const run = (aside: number): { hit: boolean; braked: boolean; by: boolean } => {
    const t = lay('monza');
    const s = race(t, 1, { autoBrake: true });
    const [c, o] = s.cars;
    // Half way down the straight before the first bend.
    const u = laneOf(t).on + 10;
    set(s, c, u, -1, 68);
    let there = u + 42;
    let [hit, braked] = [false, false];
    for (let k = 0; k < 2.6 / DT; k++) {
      there += 52 * DT;
      set(s, o, there, -1 + aside, 52);
      // It is put back every time, so it is going nowhere sideways, whatever it means to do.
      o.drift = 0;
      for (const e of tickSession(s, { ...IDLE, throttle: 1 }, DT)) hit ||= e.type === 'hit' && !e.wall;
      braked ||= c.brake > 0.1;
      if (hit) break;
    }
    return { hit, braked, by: fromLine(t, c.place.s) > there };
  };
  it('see the car in front', () => expect(run(0)).toEqual({ hit: false, braked: true, by: false }));
  it('and not the one that is about to be passed', () => expect(run(2.8)).toEqual({ hit: false, braked: false, by: true }));
});
