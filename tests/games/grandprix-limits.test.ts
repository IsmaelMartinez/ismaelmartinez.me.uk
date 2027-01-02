/** What is gained off the road is given back, and what is merely lost there is left at that: see `limits.ts`. */
import { describe, expect, it } from 'vitest';
import { best, CHORDS, cornerAt, drive, ROAD, type Way } from './grandprix-cuts';
import { buildTrack, type Track } from '../../src/games/grandprix/track';
import { classification, behindWinner, createSession, flagTime, homeAt, putOnTrack, resetPlayer, tickSession, wonBy, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { forget, held, HOLD, knocked, newLimits, watch } from '../../src/games/grandprix/limits';
import { boxAt, goresOf, lanePath, laneOf, pitSide } from '../../src/games/grandprix/pits';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { TEAMS } from '../../src/games/grandprix/teams';
import { gapsOf } from '../../src/games/grandprix/gaps';

const monza = buildTrack('monza');
/** The second chicane, worth over three seconds, and the way across it that paid the most. */
const Q = cornerAt(monza, 1808);
const CUT: Way = best(monza, Q, CHORDS, { mode: 'trial' }, r => r.off > 0.1)!.way;
const GO = { steer: 0, throttle: 1, brake: 0, boost: true };

describe('a corner cut', () => {
  it('paid before: a time attack, which has no such rule, shows what there is to take back', () => {
    const road = best(monza, Q, ROAD, { mode: 'trial' })!;
    expect(road.time - drive(monza, Q, CUT, { mode: 'trial' })!.time).toBeGreaterThan(2);
    expect(drive(monza, Q, CUT, { mode: 'trial' })!.charged).toBe(0);
  });
  it('is asked back once, in a race and in qualifying', () => {
    for (const mode of ['race', 'quali'] as const) {
      const r = drive(monza, Q, CUT, { mode })!;
      expect(r.events.filter(e => e.type === 'cut'), mode).toHaveLength(1);
      expect(r.charged, mode).toBeGreaterThan(2);
      // And nearly all of it paid within the kilometre that follows.
      expect(r.owed, mode).toBeLessThan(r.charged / 4);
    }
  });
  it('holds the power down and has no use for the boost until it is paid', () => {
    let [held, most, boosted] = [0, 0, false];
    drive(monza, Q, CUT, {
      mode: 'race',
      each: s => {
        const c = s.cars[0];
        // From the step after it is asked for.
        if (c.owed > 0.05 && held++) {
          most = Math.max(most, c.throttle);
          boosted ||= c.boosting;
        }
      }
    });
    expect(held).toBeGreaterThan(120);
    expect(most).toBeLessThanOrEqual(HOLD);
    // The boost is held down by a thumb that has not noticed.
    const s = session('race');
    const me = s.cars[s.player];
    Object.assign(me, { owed: 1, boost: 1, vx: 60 });
    tickSession(s, GO, 1 / 120);
    expect([me.boosting, me.boost]).toEqual([false, 1]);
    expect(boosted).toBe(false);
  });
  it('is nobody\u2019s fault after a knock from another car', () => {
    let knocked = false;
    const r = drive(monza, Q, CUT, {
      mode: 'race',
      rough: true,
      start: s => s.cars.push({ ...s.cars[0], entry: entriesOf(newCareer())[0], place: { ...s.cars[0].place }, health: { ...s.cars[0].health, parts: { ...s.cars[0].health.parts } } }),
      // Somebody runs into them just as they leave the road, and then is gone.
      each: (s, now) => {
        const [c, o] = s.cars;
        if (!o) return;
        if (now.some(e => e.type === 'hit' && !e.wall)) {
          knocked = true;
          s.cars.length = 1;
        } else if (Math.abs(c.place.d) > monza.half + 0.6) {
          putOnTrack(monza, o, c.place.s + 3, c.place.d);
          Object.assign(o, { vx: c.vx - 8, offset: c.place.d - monza.line[o.place.i] });
        } else putOnTrack(monza, o, c.place.s + 300, 0);
      }
    })!;
    expect(knocked).toBe(true);
    expect(r.charged).toBe(0);
  });
  it('is nobody\u2019s fault for as long as it takes them to get back from where they were pushed, and theirs the next time', () => {
    for (const [pushed, again] of [[true, false], [false, false], [true, true]]) {
      const l = newLimits();
      let [dist, charged] = [0, 0];
      for (let k = 0; k < 1500; k++) {
        const now = k / 60;
        // Three seconds off the road from the fifth on, at twice the pace the road would allow; and perhaps three more later.
        const off = (now >= 5 && now < 8) || (again && now >= 15 && now < 18);
        if (pushed && k === 299) knocked(l, now);
        dist += (off ? 80 : 40) / 60;
        charged += watch(l, dist, 40, off, now);
      }
      expect(charged > 2, `${pushed} ${again}`).toBe(!pushed || again);
    }
  });
  it('is not wiped away by a knock on the way back', () => {
    const r = drive(monza, Q, CUT, {
      mode: 'race',
      // A tap from somebody once the road has been rejoined, and before the sum is done.
      each: s => {
        const l = s.limits;
        if (!Number.isNaN(l.from) && s.time - l.left > 1 && s.cars[0].surface === 'road') knocked(l, s.time);
      }
    })!;
    expect(r.charged).toBeGreaterThan(2);
  });
  it('is not wiped away by a press of the reset', () => {
    let [left, reset] = [false, false];
    const r = drive(monza, Q, CUT, {
      mode: 'race',
      rough: true,
      each: s => {
        const c = s.cars[0];
        left ||= Math.abs(c.place.d) > monza.half + 1.7;
        if (left && !reset && Math.abs(c.place.d) < monza.half) {
          reset = true;
          resetPlayer(s);
        }
      }
    })!;
    expect(reset).toBe(true);
    expect(r.charged).toBeGreaterThan(1);
    expect(r.time).toBeGreaterThan(best(monza, Q, ROAD, { mode: 'race' })!.time);
  });
  it('is forgotten by a visit to the pits', () => {
    const s = session('race');
    const c = s.cars[s.player];
    const at = laneOf(monza).lane + 40;
    putOnTrack(monza, c, at, pitSide(monza) * lanePath(monza, at));
    Object.assign(c, { vx: 20, lap: 1, dist: 2 * monza.length + at, pit: { phase: 'out', jobs: [], time: 0, late: 0, off: 0, total: 0 } });
    Object.assign(s.limits, { head: 5, from: 3, till: 4 });
    const events = tickSession(s, GO, 1 / 120);
    expect([s.limits.head, s.limits.from]).toEqual([NaN, NaN]);
    expect(events.filter(e => e.type === 'cut')).toHaveLength(0);
  });
  it('costs nothing in the rain, where everybody leaves the road', () => {
    const wet = buildTrack('monza', true);
    let left = 0;
    for (const way of CHORDS) {
      const r = drive(wet, cornerAt(wet, 1808), way, { mode: 'race', rough: true });
      expect(r?.charged ?? 0).toBe(0);
      if (r && r.off > 0.1) left++;
    }
    expect(left).toBeGreaterThan(0);
  });
  it('costs nothing more to somebody who left the road and lost by it', () => {
    let left = 0;
    for (const at of [720, 1808, 3608]) {
      // Across it all the same, but at a dawdle.
      const r = drive(monza, cornerAt(monza, at), { f: 1, a: 60, m: 1, flat: false, slow: 0.45 }, { mode: 'race', rough: true })!;
      if (r.off < 0.1) continue;
      left++;
      expect(r.charged, `${at} m`).toBe(0);
    }
    expect(left).toBeGreaterThan(1);
  });
});

function session(mode: 'race' | 'quali'): Session {
  const s = createSession(monza, { mode, laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 1 });
  s.phase = 'live';
  s.time = 200;
  return s;
}
/** The player a metre short of the line on lap `lap`, flat out, and every rival far enough back not to be in the way. */
function atLine(s: Session, t: Track, lap: number): void {
  const c = s.cars[s.player];
  putOnTrack(t, c, t.length - 1, 0);
  Object.assign(c, { vx: 80, gear: 6, lap, dist: (lap + 1) * t.length - 1, lapStart: 110 });
}
function crossing(s: Session): RaceEvent[] {
  const out: RaceEvent[] = [];
  for (let k = 0; k < 6; k++) out.push(...tickSession(s, { ...GO, boost: false }, 1 / 120));
  return out;
}

describe('what is still owed at the line', () => {
  it('is paid only with what the engine would have given', () => {
    const { spec } = session('race').cars[0];
    const after = (throttle: number, pulling: boolean, free: number): number => {
      const l = Object.assign(newLimits(), { free });
      held(l, spec, 40, 90, throttle, 0, pulling, 0.1);
      return l.free;
    };
    expect(after(1, true, 60)).toBeGreaterThan(60);
    // Beyond the end of a gear there is nothing to be had, held back or not.
    expect(after(1, false, 60)).toBeLessThan(60);
    // And half the throttle is not half the air.
    const top = after(0.5, true, 85);
    expect(top).toBeLessThan(85);
    expect(85 - top).toBeGreaterThan(0.05);
    // Nor with what the pit lane takes from them.
    const l = Object.assign(newLimits(), { free: 80 });
    forget(l);
    expect(held(l, spec, 28, 90, 1, 0, true, 1 / 120)).toBeLessThan(0.0001);
  });
  it('is not paid at the end of a gear that is the driver\u2019s own to change', () => {
    const paid = (manual: boolean): number => {
      const s = session('race');
      const me = s.cars[s.player];
      s.manual = manual;
      // Just short of what third will do, and the car that was not held is past it.
      Object.assign(me, { owed: 1, vx: 48, gear: 3 });
      s.limits.free = 52;
      tickSession(s, GO, 1 / 120);
      return s.limits.free;
    };
    expect(paid(true)).toBeLessThan(52);
    expect(paid(false)).toBeGreaterThan(52);
  });
  it('goes on the time of a qualifying lap', () => {
    const plain = session('quali');
    atLine(plain, monza, 0);
    crossing(plain);
    const s = session('quali');
    atLine(s, monza, 0);
    s.cars[s.player].owed = 2;
    crossing(s);
    expect(s.cars[s.player].bestLap - plain.cars[plain.player].bestLap).toBeCloseTo(2, 1);
    expect(s.cars[s.player].owed).toBe(0);
  });
  it('is not a way of keeping the places at the flag', () => {
    const order = (owed: number): { place: number; said: number; behind: number } => {
      const s = session('race');
      atLine(s, monza, 2);
      const me = s.cars[s.player];
      me.owed = owed;
      // One rival half a second behind, on the same lap.
      const o = s.cars.find(c => c !== me)!;
      for (const c of s.cars) if (c !== me && c !== o) Object.assign(c, { lap: 0, dist: 100 });
      putOnTrack(monza, o, monza.length - 40, 4);
      Object.assign(o, { vx: 80, lap: 2, dist: 3 * monza.length - 40 });
      const said = crossing(s).find(e => e.type === 'finish' && e.car === s.player) as { position: number };
      for (let k = 0; k < 600; k++) tickSession(s, GO, 1 / 120);
      return { place: me.position, said: said.position, behind: behindWinner(s, s.player).seconds };
    };
    expect(order(0)).toMatchObject({ place: 1, said: 1, behind: 0 });
    const docked = order(6);
    expect([docked.place, docked.said]).toEqual([2, 2]);
    expect(docked.behind).toBeGreaterThan(1);
  });
  it('makes no nonsense of results that are asked for before the winner is home', () => {
    const s = session('race');
    atLine(s, monza, 2);
    const me = s.cars[s.player];
    me.owed = 6;
    // One rival 200 m behind on the same lap: still out a second after the player's flag, and the winner all the same.
    const o = s.cars.find(c => c !== me)!;
    for (const c of s.cars) if (c !== me && c !== o) Object.assign(c, { lap: 0, dist: 100 });
    putOnTrack(monza, o, monza.length - 200, 4);
    Object.assign(o, { vx: 80, lap: 2, dist: 3 * monza.length - 200 });
    for (let k = 0; k < 120; k++) tickSession(s, GO, 1 / 120);
    expect([o.finished, me.position]).toEqual([0, 2]);
    // By a couple of seconds, and not by the length of the race.
    expect(wonBy(s)).toBeLessThan(0);
    expect(wonBy(s)).toBeGreaterThan(-6);
    expect(gapsOf(s)[1].seconds).toBeCloseTo(-wonBy(s), 5);
  });
  it('gives nobody a place for standing in their box a hundred metres short of it', () => {
    const s = session('race');
    atLine(s, monza, 2);
    const me = s.cars[s.player];
    me.owed = 3;
    const o = s.cars.find(c => c !== me)!;
    for (const c of s.cars) if (c !== me && c !== o) Object.assign(c, { lap: 0, dist: 100 });
    putOnTrack(monza, o, monza.length - 100, 0);
    Object.assign(o, { vx: 0, lap: 2, dist: 3 * monza.length - 100, pit: { phase: 'stop', left: 5, total: 7, jobs: [], off: 0, late: 0, held: false } });
    expect((crossing(s).find(e => e.type === 'finish') as { position: number }).position).toBe(1);
    expect(me.position).toBe(1);
  });
  it('reckons with a stop only if the box is this side of the line, and with the limit only as far as the way out', () => {
    const s = session('race');
    for (const c of s.cars) if (c !== s.cars[s.player]) {
      const box = boxAt(TEAMS[c.entry.team].rank);
      putOnTrack(monza, c, monza.length - 140, 0);
      Object.assign(c, { lap: 2, dist: 3 * monza.length - 140, pit: { phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false } });
      const coming = homeAt(s, c);
      c.pit!.phase = 'out';
      expect(coming - homeAt(s, c) > 1, `${box}`).toBe(box < 0);
      // A metre before the lane gives them back to the road and a metre after it, they are due home at the same time.
      const { on } = laneOf(monza);
      putOnTrack(monza, c, on - 1, 0);
      Object.assign(c, { lap: 2, dist: 2 * monza.length + on - 1 });
      const inside = homeAt(s, c);
      c.pit = null;
      expect(Math.abs(inside - homeAt(s, c))).toBeLessThan(0.1);
    }
  });
  it('puts everybody who is still out in the order, and by the gaps, in which they will be home', () => {
    for (const owed of [0, 0.7, 2]) {
      const s = session('race');
      atLine(s, monza, 2);
      const me = s.cars[s.player];
      me.owed = owed;
      // Fast ones behind slow ones, all the way back to where the last corner is.
      s.cars.filter(c => c !== me).forEach((c, k) => {
        putOnTrack(monza, c, monza.length - 20 - k * 17, k % 2 ? 4 : -4);
        Object.assign(c, { vx: k % 3 ? 88 : 41, lap: 2, dist: 3 * monza.length - 20 - k * 17 });
      });
      crossing(s);
      const gaps = gapsOf(s).map(q => q.seconds);
      expect(gaps.every((g, k) => g >= (gaps[k - 1] ?? 0)), `${owed}: ${gaps}`).toBe(true);
      const home = classification(s).map(k => homeAt(s, s.cars[k]));
      expect(home, String(owed)).toEqual([...home].sort((a, b) => a - b));
      expect(me.position === 1, String(owed)).toBe(owed === 0);
    }
  });
  it('is counted in the time that the flag is taken to have fallen for them', () => {
    const s = session('race');
    atLine(s, monza, 2);
    s.cars[s.player].owed = 1.5;
    crossing(s);
    const me = s.cars[s.player];
    expect(flagTime(me) - me.finished).toBeCloseTo(1.5, 3);
    expect(classification(s)).toContain(s.player);
  });
  it('does not make a best lap of a race lap that has yet to be paid for', () => {
    const s = session('race');
    atLine(s, monza, 0);
    s.cars[s.player].owed = 1;
    crossing(s);
    expect(s.cars[s.player].bestLap).toBe(0);
  });
  it('is judged on the way into the pits as well, and a boost won at their line waits until it is paid', () => {
    const s = session('race');
    const me = s.cars[s.player];
    putOnTrack(monza, me, 900, 0);
    Object.assign(me, { vx: 60, gear: 5, lap: 1, dist: monza.length + 900, shove: 1, owed: 1 });
    tickSession(s, GO, 1 / 120);
    expect(me.shove).toBe(1);
    me.owed = 0;
    tickSession(s, GO, 1 / 120);
    expect(me.shove).toBeLessThan(1);
    // Off the last corner and straight into the slip road.
    const u = goresOf(monza).in.nose + 20;
    putOnTrack(monza, me, monza.length + u, lanePath(monza, u) * pitSide(monza));
    Object.assign(me, { vx: 20, dist: 2 * monza.length + u });
    const i = Math.floor(me.dist / 2);
    Object.assign(s.limits, { first: i - 100, head: i, dist: me.dist, clock: 7, from: i - 100, till: i + 70 });
    s.limits.time[(i - 100) % 1024] = s.time - 5;
    me.pit = { phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false };
    expect(tickSession(s, GO, 1 / 120).filter(e => e.type === 'cut')).toHaveLength(1);
    expect(tickSession(s, GO, 1 / 120).filter(e => e.type === 'cut')).toHaveLength(0);
  });
  it('is judged at the line if the lap ends before the excursion has been', () => {
    const plain = session('quali');
    atLine(plain, monza, 0);
    crossing(plain);
    const s = session('quali');
    atLine(s, monza, 0);
    // Two seconds saved, a moment ago, off the road.
    const i = Math.floor(s.cars[s.player].dist / 2);
    Object.assign(s.limits, { first: i - 100, head: i, dist: s.cars[s.player].dist, clock: 7, from: i - 100, till: i + 70 });
    s.limits.time[(i - 100) % 1024] = s.time - 5;
    const events = crossing(s);
    expect(events.filter(e => e.type === 'cut')).toHaveLength(1);
    expect(s.cars[s.player].bestLap - plain.cars[plain.player].bestLap).toBeGreaterThan(2);
  });
});
