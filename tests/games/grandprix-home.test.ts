/** The way home after the flag: what it is worth to whom, what is shown of it and in what order, how the cars go, what the team at the wall does and what is heard. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { classification, createSession, putOnTrack, tickSession, type Difficulty, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, DS, gapTo, type Track } from '../../src/games/grandprix/track';
import { ALONGSIDE, freeOf, FROM, HANGERS, hangerAt, joyOf, LASTS, paceHome, planRide, rideHome, takeAt, trustOf, wayHome, willBe, type Picture, type Went } from '../../src/games/grandprix/home';
import type { Joy } from '../../src/games/grandprix/glad';
import { dice } from '../../src/games/grandprix/keys';
import { lineDriver } from './grandprix-policies';

/** Whether the cars go home as they do, or race on as if there were no flag, for the test that asks what that does to anybody else. */
const home = vi.hoisted(() => ({ on: true }));
vi.mock('../../src/games/grandprix/home', async load => {
  const real = await load<typeof import('../../src/games/grandprix/home')>();
  return {
    ...real,
    paceHome: (since: number) => (home.on ? real.paceHome(since) : 70),
    mateOf: (...a: Parameters<typeof real.mateOf>) => (home.on ? real.mateOf(...a) : { ...real.mateOf(...a), mate: -1 })
  };
});

const DT = 1 / 60;
/** A stand of a hundred and twenty metres on the outside of the straight and one further on, and a post every twenty, so that there is one wherever they are looked for. */
function beside(t: Track): { seats: Float32Array; posts: { i: number; side: 1 | -1 }[] } {
  const seats: number[] = [];
  for (const [from, side] of [[180, -1], [430, 1]] as const) for (let s = from; s < from + 120; s += 12) {
    const i = Math.round(s / DS) % t.n;
    seats.push(t.x[i] - t.tz[i] * side * 24, t.z[i] + t.tx[i] * side * 24, 7);
  }
  return { seats: new Float32Array(seats), posts: Array.from({ length: Math.floor(t.length / 20) }, (_, k) => ({ i: Math.round((k * 20 + 10) / DS), side: k % 2 ? 1 : -1 })) };
}
const JOYS: Joy[] = [3, 2, 1, 0, -1];

describe('how glad they are', () => {
  it.each([
    [{ place: 1 }, 2], [{ place: 1, champion: true }, 3], [{ place: 5, champion: true }, 3], [{ place: 2 }, 1], [{ place: 3 }, 1], [{ place: 4 }, 0], [{ place: 6 }, 0], [{ place: 7 }, -1], [{ place: 16 }, -1],
    [{ place: 5, gained: 5 }, 1], [{ place: 5, gained: 4 }, 0], [{ place: 9, gained: 6 }, 0], [{ place: 6, first: true }, 1], [{ place: 4, home: true }, 1], [{ place: 8, home: true }, 0], [{ place: 2, home: true, gained: 9 }, 1]
  ] as [Went, Joy][])('%o is worth %i', (went, joy) => expect(joyOf(went)).toBe(joy));
  it('keeps nobody waiting who has little to be glad of', () => {
    expect(JOYS.map(j => LASTS[j])).toEqual([10, 7, 6, 6.5, 5]);
  });
});

describe('the pictures of it', () => {
  it('begin at the wall more often than not, last long enough to be seen, and are not in the order of the race before', () => {
    const seen: string[] = [];
    let was = '';
    let walls = 0;
    const all = new Set<string>();
    for (let race = 0; race < 200; race++) {
      const joy = race < 12 ? 2 : JOYS[(race * 7) % 5];
      const plan = planRide(race * 7919 + 5, joy, seen);
      expect(plan[0].at).toBe(FROM);
      expect(['wall', 'driver', 'comes', 'level', 'nose']).toContain(plan[0].as);
      if (plan[0].as === 'wall') walls++;
      expect(new Set(plan.map(q => q.as)).size).toBe(plan.length);
      plan.forEach((q, k) => expect((plan[k + 1]?.at ?? LASTS[joy]) - q.at).toBeGreaterThan(1.2));
      const told = plan.map(q => q.as).join();
      expect(told, `race ${race}`).not.toBe(was);
      was = told;
      if (race < 12) plan.forEach(q => all.add(q.as));
      seen.push(...plan.slice(1).map(q => q.as));
    }
    // Most of them, and not all.
    expect(walls / 200).toBeGreaterThan(0.6);
    expect(walls / 200).toBeLessThan(0.8);
    // A dozen wins, and there is none that has not been seen.
    const every: Picture[] = ['wall', 'comes', 'driver', 'level', 'nose', 'behind', 'afar', 'air', 'stand', 'post', 'rival'];
    expect(every.filter(as => !all.has(as))).toEqual([]);
  });
  it('are only of what is there: no post without one, no stand without people, no rival who has not come', () => {
    const t = buildTrack('monza');
    const s = createSession(t, { mode: 'race', laps: 1, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3 });
    const me = s.cars[s.player];
    Object.assign(me.place, { s: 1, i: 0 });
    me.vx = 80;
    const there = beside(t);
    const kinds = (seats: Float32Array, posts: { i: number; side: 1 | -1 }[], mate: boolean): Set<string> => new Set(Array.from({ length: 60 }, (_, k) => rideHome(t, me, (k % 3 + 1) as Joy, k * 7919 + 5, k, seats, posts, [], mate).plan.map(q => q.as)).flat());
    const none = kinds(new Float32Array(0), [], false);
    for (const as of ['stand', 'post', 'rival']) expect(none.has(as), as).toBe(false);
    const all = kinds(there.seats, there.posts, true);
    for (const as of ['stand', 'post', 'rival']) expect(all.has(as), as).toBe(true);
    // And of the post it has been told of, on its side.
    for (let k = 0; k < 40; k++) {
      const ride = rideHome(t, me, 2, k * 7919 + 5, k, there.seats, there.posts, [], true);
      ride.plan.forEach((q, n) => q.as === 'post' && expect(ride.sights[n].post).not.toBeNull());
    }
  });
  it('are one after another', () => {
    const plan = planRide(40, 3, []);
    expect([0, 1, 1.75, 5.9, 60].map(q => takeAt(plan, q))).toEqual([0, 0, 1, 3, 4]);
  });
});

describe.each(SEASON)('home at %s', id => {
  interface Told { s: Session; order: string; hits: number; slow: number; near: number; two: number; asks: number }
  const drive = (on: boolean, seed: number, difficulty: Difficulty = 'rookie'): Told => {
    home.on = on;
    const t = buildTrack(id as CircuitId);
    const s = createSession(t, { mode: 'race', laps: 1, entries: entriesOf(newCareer()), difficulty, seed, toll: 'none' });
    const me = s.cars[s.player];
    const by = lineDriver(1);
    const told: Told = { s, order: '', hits: 0, slow: 99, near: 99, two: 0, asks: 0 };
    let [both, ride]: [number, ReturnType<typeof rideHome> | null] = [0, null];
    for (let f = 0; f < 60 * 420; f++) {
      const events = tickSession(s, by(s), DT);
      if (!me.finished) continue;
      const u = s.time - me.finished;
      const { seats, posts } = beside(t);
      ride ??= rideHome(t, me, 2, 37, 1, seats, posts);
      if (u < 20) for (const e of events) if (e.type === 'hit') told.hits++;
      if (u > 3 && u < 7) told.slow = Math.min(told.slow, me.vx);
      if (u > 1.5 && u < 20) s.cars.forEach(c => void (c !== me && !c.pit && Math.abs(gapTo(me.place.s, c.place.s, t.length)) < 4.6 && (told.near = Math.min(told.near, Math.abs(c.place.d - me.place.d) - 2))));
      if (u < LASTS[2]) {
        const free = trustOf(t, me.place.i, me.vx, me.vy);
        const arms = ride.glad.at(u, free).arms;
        both = Math.min(arms[0].off, arms[1].off) > 0.9 ? both + DT : 0;
        told.two = Math.max(told.two, both);
      }
      if (s.cars.every(c => c.finished) && u > 20) break;
    }
    told.order = classification(s).map(k => s.cars[k].entry.driver.id).join();
    return told;
  };
  let told: Told;
  beforeAll(() => {
    told = drive(true, 5);
  }, 60000);
  it('is driven slowly enough to be waved at, and into nobody', () => {
    expect(told.hits).toBe(0);
    expect(told.slow).toBeLessThan(20);
    expect(told.slow).toBeGreaterThan(5);
    if (told.s.home!.mate >= 0) expect(told.near).toBeGreaterThan(0.8);
  });
  it('is known at the flag: where the car will be, and when it needs no hand on the wheel', () => {
    const t = buildTrack(id as CircuitId);
    const s = createSession(t, { mode: 'race', laps: 99, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'rookie', seed: 3, toll: 'none' });
    const me = s.cars[s.player];
    s.phase = 'live';
    putOnTrack(t, me, 1, 0);
    me.vx = 72;
    me.finished = s.time = 90;
    s.home = { mate: -1, side: 1, weave: false };
    const way = wayHome(t, me.place.s, me.vx, me.profile);
    let [off, wrong] = [0, 0];
    for (let k = 1; k <= 100; k++) {
      for (let n = 0; n < 6; n++) tickSession(s, { throttle: 0, brake: 0, steer: 0, boost: false }, DT);
      off = Math.max(off, Math.abs(gapTo(way.at[k].s, me.place.s, t.length)));
      if (way.at[k].free && trustOf(t, me.place.i, me.vx, me.vy) < 0.6) wrong += 0.1;
    }
    expect(off).toBeLessThan(16);
    expect(wrong).toBeLessThan(0.8);
  });
  it('changes nothing for whoever is still racing', () => {
    expect(told.order).toBe(drive(false, 5).order);
  }, 60000);
});

describe('a rival who comes alongside', () => {
  it('is there when the picture of it is, and comes no nearer than a hand can be raised', () => {
    home.on = true;
    let [shown, came] = [0, 0];
    const close: string[] = [];
    for (let k = 0; k < 80; k++) {
      const t = buildTrack(SEASON[k % 16]);
      const roll = dice(k * 977 + 5);
      const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 5 + k * 977, toll: 'none' });
      const me = s.cars[s.player];
      const by = lineDriver(1);
      s.phase = 'live';
      s.time = 90;
      // Into the last hundred metres, somebody a little before them or behind, and the others spread over the road.
      s.cars.forEach((c, n) => {
        const on = c === me ? -100 : n === (s.player ? 0 : 1) ? -100 + (roll() - 0.6) * 70 : -400 - n * 160;
        putOnTrack(t, c, (on + t.length) % t.length, c === me ? 0 : (roll() - 0.5) * 6);
        Object.assign(c, { vx: Math.min(75, c.profile[c.place.i]), lap: s.laps - 1, dist: s.laps * t.length + on });
        c.offset = c.place.d - t.line[c.place.i];
      });
      const mate = s.cars[s.player ? 0 : 1];
      mate.vx = me.vx;
      if (Math.abs(gapTo(me.place.s, mate.place.s, t.length)) < 6) putOnTrack(t, mate, mate.place.s, me.place.d > 0 ? me.place.d - 3.2 : me.place.d + 3.2);
      let [least, when] = [99, ''];
      let comes: boolean | undefined;
      for (let f = 0; f < 60 * 25; f++) {
        tickSession(s, by(s), DT);
        const u = me.finished ? s.time - me.finished : -1;
        if (u < 0) continue;
        comes ??= willBe(t, s.cars, s.player, s.home!.mate);
        const gap = gapTo(me.place.s, mate.place.s, t.length);
        if (u > 1.5 && Math.abs(gap) < 4.3 && Math.abs(mate.place.d - me.place.d) - 2 < least) [least, when] = [Math.abs(mate.place.d - me.place.d) - 2, `${k} ${t.id} at ${u.toFixed(1)}, ${gap.toFixed(1)} m on, ${me.place.d.toFixed(1)} and ${mate.place.d.toFixed(1)}`];
        if (Math.abs(u - ALONGSIDE.level - 1.4) < DT / 2 && comes) {
          came++;
          if (Math.abs(gap) < 4) shown++;
        }
        if (u > 10) break;
      }
      if (least < 0.7) close.push(`${least.toFixed(2)}: ${when}`);
    }
    expect(close).toEqual([]);
    expect(came).toBeGreaterThan(20);
    expect(shown / came).toBeGreaterThan(0.8);
  }, 120000);
});

describe('both hands off the wheel', () => {
  it('only where the car goes straight on, and there for a win once at the least and for a title twice', () => {
    let places = 0;
    for (const id of SEASON) {
      const t = buildTrack(id);
      const { seats, posts } = beside(t);
      const s = createSession(t, { mode: 'race', laps: 1, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3 });
      const me = s.cars[s.player];
      Object.assign(me.place, { s: 0, i: 0 });
      me.vx = 75;
      const free = freeOf(wayHome(t, 0, 75, me.profile));
      const room = free.some(([a, b]) => b - Math.max(a, 4.2) > 2.3 && a < LASTS[2] - 1.6);
      if (!room) continue;
      places++;
      for (let k = 0; k < 12; k++) {
        const { acts } = rideHome(t, me, 2, k * 7919 + 5, k, seats, posts).glad;
        expect(acts.some(a => a.hand === 2 && a.at + 1.1 < LASTS[2]), `${id} ${k}: ${JSON.stringify(free)} ${acts.slice(0, 5).map(a => `${a.what}@${(a.at + 1.1).toFixed(1)}-${(a.to + 1.1).toFixed(1)}`)}`).toBe(true);
      }
    }
    expect(places).toBeGreaterThan(8);
  });
});

describe('the team at the wall', () => {
  it('has hands that do not jump, whoever comes by, and nobody goes over it', () => {
    for (const place of [1, 3, 5, 6, 9]) for (let n = 0; n < HANGERS; n++) {
      let was = hangerAt(n, -1, place);
      for (let f = 0; f < 60 * 6; f++) {
        const now = hangerAt(n, f * DT - 1, place);
        for (const side of ['left', 'right'] as const) {
          const [a, b] = [now[side]!, was[side]!];
          expect(Math.hypot(...a.map((v, k) => v - b[k])) / DT, `${n} place ${place} at ${(f * DT - 1).toFixed(2)}`).toBeLessThan(8.5);
        }
        expect(now.z).toBeGreaterThan(0.2);
        was = now;
      }
    }
  });
  it('holds out a board or a hand and is still otherwise: more of them for a win than for anything less', () => {
    // A hand is out when it is off the net.
    const out = (place: number): number => Array.from({ length: HANGERS }, (_, n) => n).filter(n => JSON.stringify(hangerAt(n, -1, place).left) + JSON.stringify(hangerAt(n, -1, place).right) !== JSON.stringify(hangerAt(n, 1, place).left) + JSON.stringify(hangerAt(n, 1, place).right)).length;
    expect(out(1)).toBe(3);
    expect(out(5)).toBe(1);
    expect(out(12)).toBe(1);
    for (const place of [1, 3, 5, 12]) for (let n = 0; n < HANGERS; n++) {
      // Once it is there it does not stir, whoever's hand it is.
      const held = hangerAt(n, 2, place);
      for (let since = 2; since < 6; since += 0.1) expect([hangerAt(n, since, place).left, hangerAt(n, since, place).right, hangerAt(n, since, place).hip]).toEqual([held.left, held.right, held.hip]);
    }
  });
});

describe('what is heard of it', () => {
  it('comes with what is seen, and nothing after the end', () => {
    const t = buildTrack('monza');
    const s = createSession(t, { mode: 'race', laps: 1, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3 });
    const me = s.cars[s.player];
    Object.assign(me.place, { s: 0, i: 0 });
    me.vx = 75;
    const { seats, posts } = beside(t);
    let horns = 0;
    for (const joy of JOYS) for (let k = 0; k < 20; k++) {
      const { cues, glad } = rideHome(t, me, joy, k * 7919 + 5, k, seats, posts);
      cues.forEach((q, n) => {
        expect(q.at).toBeLessThan(LASTS[joy]);
        if (n) expect(q.at).toBeGreaterThanOrEqual(cues[n - 1].at);
        // Whoever answers does so within a second of being waved at.
        if (q.at > 1.5) expect(glad.acts.some(a => q.at - a.at > 0 && q.at - a.at < 2.2)).toBe(true);
      });
      horns += cues.filter(q => q.what === 'horn').length;
      if (joy < 0) expect(cues.filter(q => q.at < 1.5)).toEqual([]);
      expect(cues.filter(q => q.what === 'horn').length).toBeLessThan(2);
    }
    expect(horns).toBeGreaterThan(5);
  });
});

it('lets go of the race within five seconds and never speeds up into the people', () => {
  expect(paceHome(0)).toBeGreaterThan(88);
  expect(paceHome(5)).toBeLessThan(18);
  expect(paceHome(9)).toBeLessThan(29);
});
