/** What a stop is told to be worth, against what it turns out to be, and what there is still to win once the car is let go. */
import { describe, expect, it } from 'vitest';
import { afterStops, createContest, forecast, rivalsAtExit, stopCosts, visit } from '../../src/games/grandprix/forecast';
import { AWAY, callPit, counts, createSession, lineIn, putOnTrack, tickSession, TAP, timeGap, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { fromLine, laneOf, lanePath, PIT_LIMIT, pitSide } from '../../src/games/grandprix/pits';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, DS, type Track } from '../../src/games/grandprix/track';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { lineDriver } from './grandprix-policies';

const CIRCUIT_IDS = Object.keys(CIRCUITS) as CircuitId[];
const DT = 1 / 60;
const FINE = 1 / 120;
const laid = new Map<string, Track>();
const lay = (id: CircuitId, wet = false): Track => laid.get(id + wet) ?? laid.set(id + wet, buildTrack(id, wet)).get(id + wet)!;
const whole = (id: CircuitId, seed: number, wet = false, foe?: string): Session =>
  createSession(lay(id, wet), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', pace: 0.76, seed, toll: 'tyres', foe });
const u = (s: Session): number => fromLine(s.track, s.cars[s.player].place.s);

/** Drives a race and stops at the end of the lap given, until `end` says so. */
const race = (s: Session, stop: number, see: (e: RaceEvent[]) => boolean): void => {
  const bot = lineDriver(0.93, true);
  const me = s.cars[s.player];
  for (let k = 0; k < 500 / DT; k++) {
    if (s.phase === 'live' && me.lap === stop - 1 && !me.pit && !me.stops && me.place.s > s.track.length * 0.55) me.boxing = true;
    if (see(tickSession(s, bot(s), DT))) return;
  }
};

describe('the forecast of a stop', () => {
  it('has the place the car comes out in, to within one or two, from before it is even in the lane', () => {
    const off: number[] = [];
    for (const [id, wet] of [['montmelo', false], ['kyalami', false], ['silverstone', true]] as const) {
      for (const seed of [13, 26, 39]) {
        const s = whole(id, seed, wet);
        const me = s.cars[s.player];
        let said = 0;
        race(s, 1, e => {
          if (e.some(q => q.type === 'pit' && q.car === s.player && q.phase === 'in')) said = forecast(s)!.place;
          if (!said || me.pit || !me.stops) return false;
          off.push(Math.abs(me.position - said));
          return true;
        });
      }
    }
    expect(off).toHaveLength(9);
    expect(Math.max(...off)).toBeLessThanOrEqual(3);
    expect(off.filter(n => n <= 1).length).toBeGreaterThanOrEqual(6);
  });

  it('counts a stop against everybody who still has one to make, and against nobody else', () => {
    const s = whole('montmelo', 13);
    s.phase = 'live';
    const L = s.track.length;
    // The player has been in and is last; the field is spread over ten seconds in front.
    s.cars.forEach((c, k) => {
      const at = L * 0.4 + (k === s.player ? 0 : 40 + k * 20);
      putOnTrack(s.track, c, at, 0);
      Object.assign(c, { lap: 1, dist: L + at, stops: k === s.player ? 1 : 0, vx: 50 });
      c.health.tyres = 0.5;
    });
    s.cars.forEach(c => (c.position = 1 + s.cars.filter(o => o.dist > c.dist).length));
    expect(s.cars[s.player].position).toBe(16);
    expect(afterStops(s)).toBe(1);
    for (const c of s.cars) c.stops = 1;
    expect(afterStops(s)).toBe(16);
    // One who was lapped has had the flag and drives on: it is behind, however far it gets.
    const other = s.cars.find((_, k) => k !== s.player)!;
    Object.assign(other, { finished: 90, lap: 1 });
    expect(afterStops(s)).toBe(15);
  });

  it('reckons what a stop costs by the field that is racing, on a circuit that is used again', () => {
    const [fast, slow] = [0.76, 0.6].map(pace => createSession(lay('montmelo'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', pace, seed: 3, toll: 'tyres' }));
    expect(fast.clock[100]).toBeLessThan(slow.clock[100]);
    expect(stopCosts(fast)).toBeGreaterThan(stopCosts(slow) + 0.1);
  });
});

/** On the way in from `before` metres short of the slip road, called to the box. */
const coming = (id: CircuitId, o: { before?: number; wet?: boolean; tyres?: number; help?: boolean } = {}): Session => {
  const t = lay(id, o.wet);
  const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'pro', pace: 0.76, seed: 3, toll: 'tyres', autoBrake: o.help });
  s.phase = 'live';
  s.time = 60;
  const me = s.cars[s.player];
  const d = t.length + laneOf(t).off - (o.before ?? 300);
  putOnTrack(t, me, d, t.line[Math.floor(d / DS)]);
  Object.assign(me, { vx: me.profile[me.place.i] * 0.8, lap: 1, dist: t.length + d, boxing: true });
  me.health.tyres = o.tyres ?? 0.6;
  return s;
};

describe('a stop that is called off', () => {
  it.each(['montmelo', 'monza'] as const)('at %s is in no forecast any more, and the car is told who is coming like any other', id => {
    const s = coming(id);
    const me = s.cars[s.player];
    const L = laneOf(s.track);
    const bot = lineDriver(0.93, true);
    const told: [number, number][] = [];
    let off = false;
    let out = -1;
    for (let k = 0; k < 60 / DT && !(off && !me.pit); k++) {
      tickSession(s, bot(s), DT);
      if (!off && me.pit && u(s) > -150) {
        callPit(s);
        off = true;
        expect(me.boxing).toBe(false);
      }
      if (off && me.pit) {
        told.push([s.time, visit(s, me)]);
        if (me.pit.phase === 'out' && out < 0) out = u(s);
      }
    }
    expect(told.length).toBeGreaterThan(100);
    for (const [at, left] of told) expect(Math.abs(at + left - s.time)).toBeLessThan(2);
    expect(out).toBeGreaterThan(0);
    expect(out).toBeLessThan(L.out);
  });
});

describe('a car that is a lap down', () => {
  it('is not ahead for being nearer the way out', () => {
    const at = (laps: number): number => {
      const s = leaving('montmelo', { back: 200, by: 0 });
      const c = s.cars.find((_, k) => k !== s.player)!;
      const v = laneOf(s.track).out - 20;
      putOnTrack(s.track, c, (v + s.track.length) % s.track.length, pitSide(s.track) * lanePath(s.track, v));
      Object.assign(c, { vx: PIT_LIMIT, dist: s.cars[s.player].dist + 180 - laps * s.track.length, pit: { phase: 'out', left: 0, total: 4.4, jobs: [], off: 0, late: 0, held: false } });
      return forecast(s)!.place;
    };
    expect([at(0), at(1)]).toEqual([2, 1]);
  });
});

describe('the brakes left to the game', () => {
  it.each([['hungaroring', false], ['hungaroring', true], ['mexico', true]] as const)('find the way in at %s on tyres at the end of their stint, wet %s', (id, wet) => {
    const s = coming(id, { before: 500, wet, tyres: 0.2, help: true });
    const bot = lineDriver();
    let hits = 0;
    let stopped = false;
    for (let k = 0; k < 60 / DT && !stopped; k++) {
      for (const e of tickSession(s, { ...bot(s), throttle: 1, brake: 0 }, DT)) {
        if (e.type === 'hit') hits++;
        if (e.type === 'pit' && e.phase === 'stop') stopped = true;
      }
    }
    expect([stopped, hits]).toEqual([true, 0]);
  });
});

/** Let go by the crew: `back` metres short of the end of the limit, alone, or with one rival set `by` seconds from being there with it. */
const leaving = (id: CircuitId, o: { back?: number; by?: number; wet?: boolean } = {}): Session => {
  const t = lay(id, o.wet);
  const L = laneOf(t);
  const all = entriesOf(newCareer());
  const entries = o.by === undefined ? all.filter(e => e.player) : [all[0], all.find(e => e.player)!];
  const s = createSession(t, { mode: 'race', laps: 3, entries, difficulty: 'pro', pace: 0.76, seed: 3, toll: 'tyres' });
  s.phase = 'live';
  s.time = 60;
  const me = s.cars[s.player];
  const from = L.out - (o.back ?? 40);
  const at = (from + t.length) % t.length;
  putOnTrack(t, me, at, pitSide(t) * lanePath(t, from));
  Object.assign(me, { vx: PIT_LIMIT, lap: 1, dist: t.length + at, stops: 1, boxing: false, boost: 0.6 });
  me.pit = { phase: 'out', left: 0, total: 4.4, jobs: [], off: 0, late: 0, held: false };
  if (o.by !== undefined) {
    const c = s.cars.find(q => q !== me)!;
    // Back up the road from where the way out ends by as long as the car needs to get there.
    let d = L.on;
    for (let left = visit(s, me) + o.by; left > 0; d -= 2) left -= 2 / c.profile[Math.floor((((d % t.length) + t.length) % t.length) / DS) % t.n];
    const there = ((d % t.length) + t.length) % t.length;
    putOnTrack(t, c, there, t.line[Math.floor(there / DS)]);
    Object.assign(c, { vx: c.profile[c.place.i], lap: d < 0 ? 0 : 1, dist: t.length + d, stops: 1 });
  }
  return s;
};

describe('the flying exit', () => {
  /** Seconds from there to forty metres down the road, and how often it was cheered. `press` is asked with the seconds past the line. */
  const exit = (id: CircuitId, press: (at: number, time: number) => boolean): { time: number; cheers: number; told: number; left: number } => {
    const s = leaving(id);
    const L = laneOf(s.track);
    const bot = lineDriver();
    const out = { time: 0, cheers: 0, told: 0, left: 0 };
    for (let k = 0; k < 20 / FINE; k++) {
      const p = s.cars[s.player].pit;
      const at = p?.free ?? (u(s) - L.out) / PIT_LIMIT;
      for (const e of tickSession(s, { ...bot(s), boost: press(at, k * FINE) }, FINE)) if (e.type === 'away') out[e.well ? 'cheers' : 'told']++;
      if (u(s) > L.on + 40) return { ...out, time: k * FINE, left: s.cars[s.player].boost };
    }
    throw new Error('never got out');
  };

  it.each(['montmelo', 'kyalami', 'adelaide'] as const)('at %s goes to the one press at the line, not to a thumb held down or hammering', id => {
    const timed = exit(id, at => at >= 0);
    const near = exit(id, at => at >= AWAY * 0.8);
    const held = exit(id, () => true);
    const never = exit(id, () => false);
    expect([timed.cheers, near.cheers, held.cheers, never.cheers]).toEqual([1, 1, 0, 0]);
    expect(held.told).toBe(1);
    // Some of it is there already, and the rest is in the bar.
    expect(held.time - timed.time).toBeGreaterThan(0.09);
    expect(timed.left - held.left).toBeGreaterThan(0.35);
    expect(timed.time).toBeLessThan(near.time);
    // Half of what a good one wins is still in the bar, at six tenths of a second for a whole bar of it, as below.
    expect(near.time - 0.6 * near.left).toBeLessThan(held.time - 0.6 * held.left - 0.05);
    expect(held.time).toBeLessThan(never.time);
    for (const rate of [2, 3, 5, 8]) {
      const mashed = exit(id, (_, t) => (t * rate) % 1 < 0.5);
      expect(mashed.time, `${rate} a second`).toBeGreaterThanOrEqual(held.time - 0.02);
      expect(mashed.cheers).toBe(0);
    }
  });
});

describe('a flying exit with a cut still to be paid for', () => {
  // The debt is not paid in the lane, and whoever owes has no boost: so nothing asks for one, and none is banked for later.
  it.each(['montreal', 'silverstone', 'kyalami'] as const)('at %s is neither asked for nor cheered nor kept', id => {
    const s = leaving(id);
    const me = s.cars[s.player];
    const bot = lineDriver();
    Object.assign(me, { owed: 2, boost: 0.5 });
    let [asked, lit, told] = [0, 0, 0];
    for (let k = 0; k < 20 / FINE && me.pit; k++) {
      if (lineIn(s) !== null) asked++;
      if (counts(s)) lit++;
      // Pressed at the line, as the hint used to ask.
      const at = me.pit.free ?? (u(s) - laneOf(s.track).out) / PIT_LIMIT;
      for (const e of tickSession(s, { ...bot(s), boost: at >= 0 && at < 0.2 }, FINE)) if (e.type === 'away') told++;
    }
    expect([asked, lit, told, me.shove]).toEqual([0, 0, 0, 0]);
    expect([me.owed, me.boost]).toEqual([2, 0.5]);
  });
});

describe('the light for the press at the line', () => {
  // The bar is empty throughout: the shove is for nothing.
  it.each([-0.3, -0.24, -0.15, 0, 0.1, 0.17, 0.24, 0.3])('is on %f s past it if, and only if, a press would pay', at => {
    const s = leaving('montmelo');
    const me = s.cars[s.player];
    const L = laneOf(s.track);
    const bot = lineDriver();
    for (let k = 0; k < 20 / FINE; k++) {
      me.boost = 0;
      const now = me.pit?.free ?? (u(s) - L.out) / Math.max(5, me.vx);
      if (now >= at) {
        const lit = counts(s);
        let well = false;
        for (let q = 0; q < 1 / FINE; q++) for (const e of tickSession(s, { ...bot(s), boost: true }, FINE)) well ||= e.type === 'away' && e.well;
        expect([lit, well]).toEqual([Math.abs(at) < AWAY, Math.abs(at) < AWAY]);
        expect(counts(s)).toBe(false);
        return;
      }
      tickSession(s, { ...bot(s), boost: false }, FINE);
    }
    throw new Error('never got there');
  });
});

describe('a flying exit where the way out leads into a corner', () => {
  const T = 1 / 120;
  /** Seconds from the board to well down the road, and the boost there is left by then. */
  const go = (id: CircuitId, press: boolean): { time: number; boost: number } => {
    const s = leaving(id);
    const L = laneOf(s.track);
    const bot = lineDriver();
    for (let k = 0; k < 40 / T; k++) {
      const at = u(s) - L.out;
      tickSession(s, { ...bot(s), boost: press && at >= -0.3 && at < 25 }, T);
      if (u(s) > L.on + 450) return { time: k * T, boost: s.cars[s.player].boost };
    }
    throw new Error('never got out');
  };
  it.each(CIRCUIT_IDS)('at %s costs nothing on the way and is worth having', id => {
    const [with_, without] = [go(id, true), go(id, false)];
    expect(without.time - with_.time).toBeGreaterThan(-0.03);
    // A bar full of boost is a second of it: three tenths of that, or as many hundredths on the clock as make up for it.
    expect(without.time - with_.time + 0.6 * (with_.boost - without.boost)).toBeGreaterThan(0.12);
  });
});

describe('a thumb getting away', () => {
  /** Stands with a second to go and taps `at` seconds after the board, or never; hammers at it for NaN. */
  const go = (at: number | null): { well: number; v: number } => {
    const s = leaving('montmelo');
    s.thumbs = true;
    const me = s.cars[s.player];
    const from = laneOf(s.track).out - 90;
    putOnTrack(s.track, me, (from + s.track.length) % s.track.length, pitSide(s.track) * lanePath(s.track, from));
    me.vx = 0;
    me.pit = { phase: 'stop', left: 1.2, total: 4.4, jobs: [{ part: 'tyres', seconds: 4 }], off: 0, late: 0, held: false };
    let well = 0;
    let gone = -1;
    for (let k = 0; k < 4 / FINE; k++) {
      const t = k * FINE - 1.2;
      const boost = at === null ? false : Number.isNaN(at) ? (t * 6 + 60) % 1 < 0.5 : t >= at && t < at + 0.1;
      for (const e of tickSession(s, { steer: 0, throttle: 1, brake: 0, boost }, FINE)) {
        if (e.type === 'getaway') well++;
        if (e.type === 'pit' && e.phase === 'go') gone = k;
      }
      if (gone >= 0 && k === gone + 100) return { well, v: me.vx };
    }
    throw new Error('never let go');
  };

  it('has a tap with the board to be good at, and loses nothing without it', () => {
    const plain = go(null);
    expect(plain.well).toBe(0);
    for (const at of [-TAP * 0.7, 0.02, TAP * 0.7]) {
      const tap = go(at);
      expect(tap.well, String(at)).toBe(1);
      expect(tap.v).toBeGreaterThan(plain.v + 0.5);
    }
    for (const at of [-0.6, 0.6, NaN]) expect(go(at), String(at)).toEqual({ well: 0, v: expect.closeTo(plain.v, 1) });
  });
});

describe('the race for the road at the exit', () => {
  it('is with one man until he is clear, and changes hands no oftener than the two of them do', () => {
    let turns = 0;
    let met = 0;
    for (const seed of [13, 26, 39, 52]) {
      const s = whole('montmelo', seed);
      const me = s.cars[s.player];
      let was: Session['duel'] = null;
      const said: number[] = [];
      race(s, 1, e => {
        for (const q of e) if (q.type === 'merge') said.push(q.car);
        const now = s.duel;
        if (now && was) {
          // Let go of only when he is clear of it.
          if (now.car !== was.car) expect(rivalsAtExit(s).some(q => q.car === was!.car && Math.abs(q.by) < 1)).toBe(false);
          else if (now.first !== was.first && me.pit) turns++;
        }
        if (was && !now && !me.pit) {
          met++;
          // And it came out as it was last told.
          const L = s.track.length;
          const ahead = ((((me.dist - s.cars[was.car].dist) % L) + 1.5 * L) % L) - L / 2 > 0;
          if (Math.abs(was.by) > 0.15) expect(was.first).toBe(ahead);
        }
        was = now && { ...now };
        // Beyond the way out it goes on until the first bend.
        return Boolean(me.stops && !me.pit && !now);
      });
      expect(new Set(said).size).toBe(said.length);
    }
    expect(met).toBeGreaterThanOrEqual(3);
    expect(turns).toBeLessThanOrEqual(1);
  });

  it.each(['kyalami', 'interlagos', 'adelaide'] as const)('at %s has the other one leave a car room', id => {
    for (const by of [-0.4, -0.2, 0, 0.2]) {
      const s = leaving(id, { by, back: 20 });
      const me = s.cars[s.player];
      const c = s.cars.find(q => q !== me)!;
      const L = laneOf(s.track);
      const bot = lineDriver();
      let gave = false;
      for (let k = 0; k < 12 / DT && u(s) < L.on + 6; k++) {
        tickSession(s, bot(s), DT);
        if (c.cede) gave = true;
        if (u(s) > L.out && Math.abs(c.dist - me.dist) < 6) expect(Math.abs(c.place.d - me.place.d), `${by} s`).toBeGreaterThan(2);
      }
      expect(gave, `${by} s`).toBe(true);
    }
  });
});

describe('a rival with a name', () => {
  it('more often than not answers a stop made from beside them, next time round, and nobody else does', () => {
    let answers = 0;
    let runs = 0;
    for (let seed = 1; seed <= 16; seed++) {
      // Seeds as far apart as the game's own: next door to one another they all begin alike.
      const s = whole('montmelo', seed * 0x9e3779b);
      s.phase = 'live';
      s.laps = 5;
      const me = s.cars[s.player];
      const L = laneOf(s.track);
      s.foe = s.player ? 0 : 1;
      const foe = s.cars[s.foe];
      const put = (k: number, d: number): void => {
        const at = ((d % s.track.length) + s.track.length) % s.track.length;
        putOnTrack(s.track, s.cars[k], at, 0);
        Object.assign(s.cars[k], { lap: Math.floor(d / s.track.length), dist: d, vx: 25, plan: 4 });
      };
      const base = 2 * s.track.length + L.off + 5;
      s.cars.forEach((_, k) => put(k, base - s.track.length * 0.3 - k * 12));
      put(s.player, base);
      put(s.foe, base + (seed > 12 ? 900 : 40));
      me.boxing = true;
      putOnTrack(s.track, me, (L.off + 5 + s.track.length) % s.track.length, pitSide(s.track) * lanePath(s.track, L.off + 5));
      const bot = lineDriver();
      for (let k = 0; k < 40 / DT && !me.pit?.total; k++) tickSession(s, bot(s), DT);
      expect(me.pit?.phase).toBe('stop');
      for (const c of s.cars) if (c !== foe) expect(c.answers).toBe(false);
      if (seed > 12) expect(foe.answers, 'from nine hundred metres off').toBe(false);
      else {
        runs++;
        if (foe.answers) {
          answers++;
          expect(foe.plan).toBe(Math.floor(foe.dist / s.track.length + 0.1) + 1);
        }
      }
    }
    expect(answers).toBeGreaterThan(runs * 0.4);
    expect(answers).toBeLessThan(runs);
  });
});

describe('the duel with the named rival through the stops', () => {
  it('is told ahead as it turns out, in its order, and added up once', () => {
    const off: number[] = [];
    let [clocks, wins] = [0, 0];
    for (const id of ['montmelo', 'silverstone', 'estoril'] as const) {
      for (const seed of [7919, 15838, 23757]) {
        const order = entriesOf(newCareer());
        const [mine] = order.splice(order.findIndex(e => e.player), 1);
        order.splice(5, 0, mine);
        const s = createSession(lay(id), { mode: 'race', laps: 3, entries: order, difficulty: 'pro', pace: 0.8, seed, toll: 'tyres', foe: order[4].driver.id });
        const [me, foe] = [s.cars[s.player], s.cars[s.foe]];
        const contest = createContest();
        const kinds: string[] = [];
        let [said, before] = [NaN, NaN];
        /** How long either of them was in the pits, by the clock on the wall. */
        const spent = [0, 0];
        race(s, 1, () => {
          const c = contest.look(s);
          [me, foe].forEach((q, k) => (spent[k] += q.pit && !(q.stops && q.pit.phase === 'in') ? DT : 0));
          if (!me.stops && !foe.stops && !me.pit && !foe.pit) before = timeGap(s, s.player, s.foe);
          if (c && kinds.at(-1) !== c.kind) kinds.push(c.kind);
          if (c?.kind === 'theirs' && !foe.pit) said = c.lead;
          if (c?.kind === 'box') {
            clocks++;
            expect(c.mine).toBe(me.quickest);
            expect(c.time).toBeLessThan(20);
          }
          if (c?.kind === 'out' && !foe.pit && said === said) {
            off.push(Math.abs(timeGap(s, s.player, s.foe) - said));
            said = NaN;
          }
          return me.finished > 0;
        });
        expect(['', 'yours', 'yours,out', 'theirs', 'theirs,box,out', 'box,out', 'theirs,out', 'out'], `${id} ${seed}`).toContain(kinds.join());
        const won = contest.won();
        expect(won === null, `${id} ${seed}`).toBe(!me.stops || !foe.stops);
        if (!won) continue;
        wins++;
        // The visits and nothing else: not the lap that the one drove who stopped later.
        expect(Math.abs(won.by - (spent[1] - spent[0])), `${id} ${seed}`).toBeLessThan(0.1);
        if (won.passed) expect(before).toBeLessThan(0);
      }
    }
    expect(clocks).toBeGreaterThan(60);
    expect(wins).toBeGreaterThan(4);
    expect(off.length).toBeGreaterThan(3);
    // A few seconds either way is a race; more would be a lie.
    expect(Math.max(...off)).toBeLessThan(3);
  });
});

describe('the road after the pits', () => {
  // Side by side out of the pits there is hardly a lap at Monaco that did not end in a shunt at the first bend.
  // Over 120 starts there it is one in eight, and twelve of them may have none or four: any change to a race deals them afresh.
  it.each([['monaco', 5], ['kyalami', 1]] as const)('is shared at %s', (id, most) => {
    let [hits, came] = [0, 0];
    for (let n = 1; n <= 12; n++) {
      const order = entriesOf(newCareer());
      const [mine] = order.splice(order.findIndex(e => e.player), 1);
      order.splice((n * 3) % 14, 0, mine);
      const s = createSession(lay(id), { mode: 'race', laps: 3, entries: order, difficulty: 'pro', pace: 0.8, seed: n * 7919, toll: 'tyres' });
      const me = s.cars[s.player];
      let [at, last] = [-1, -9];
      race(s, 1 + (n % 2), e => {
        if (me.stops && !me.pit && at < 0) at = s.time;
        if (at >= 0 && s.time - last > 0.5 && e.some(q => q.type === 'hit' && !q.wall && q.force > 0.14)) [hits, last] = [hits + 1, s.time];
        return at >= 0 && s.time - at > 8;
      });
      came += Number(at >= 0);
    }
    expect(came).toBe(12);
    expect(hits).toBeLessThanOrEqual(most);
  });
});
