/** What is seen and heard of a car on its springs: which way it leans, where its floor touches, and what somebody else's does under them. */
import { describe, expect, it } from 'vitest';
import { GEARS, IDLE, REDLINE, SHIFT_TIME, speedProfile } from '../../src/games/grandprix/car';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { createSession, tickSession, type Racer } from '../../src/games/grandprix/race';
import { leans, lolls, looks, stands, steps, stops, touches } from '../../src/games/grandprix/ride';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { createShifts, foresees } from '../../src/games/grandprix/shifts';
import type { TeamId } from '../../src/games/grandprix/teams';
import { specFor } from '../../src/games/grandprix/temper';
import { buildTrack, DS, type Track } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';
import cars from '../../src/games/grandprix/gl/cars.ts?raw';

const DT = 1 / 120;
/** How high a point so far to the right of the middle is, once a body has turned by `roll` about the way it goes. */
const height = (z: number, roll: number): number => -z * Math.sin(roll);

describe('a body in a bend', () => {
  it('goes down on the outside of it, and the helmet with it', () => {
    for (const ay of [8, 25, 40]) {
      // To the right: the outside is the left.
      expect(height(-0.9, leans(ay, 1))).toBeLessThan(height(0.9, leans(ay, 1)));
      expect(height(0.9, leans(-ay, 1))).toBeLessThan(height(-0.9, leans(-ay, 1)));
      expect(Math.sign(lolls(ay))).toBe(Math.sign(leans(ay, 1)));
    }
    expect(leans(25, 1) * -57.3).toBeGreaterThan(1.2);
    expect(leans(60, 1.3) * -57.3).toBeLessThan(2.7);
  });
  it('never puts either end of it into the road, and stands on nothing when it is level', () => {
    for (const roll of [-0.05, -0.03, 0, 0.03, 0.05]) for (const pitch of [-0.025, -0.012, 0, 0.02]) {
      const up = stops(roll, pitch, -0.012);
      const foot = Math.min(...[-0.8, 0.8].flatMap(z => [-2.34, 2.34].map(x => 0.04 - 0.012 + up + x * Math.sin(pitch) + height(z, roll))));
      expect(foot).toBeGreaterThan(0.009);
      if (up) expect(foot).toBeLessThan(0.012);
    }
    expect(stops(0, 0, -0.012)).toBe(0);
  });
  it('and that is what is drawn', () => {
    expect(cars).toMatch(/o\.position\.y = sat;/);
    expect(cars).toMatch(/const sat = squash \+ stops\(v\.roll, v\.pitch, squash\)/);
    expect(cars).toMatch(/v\.roll = clamp\(sprung\(v\.sway, 0, v\.roll, leans\(c\.ay, v\.body\.roll\)/);
    expect(cars).toMatch(/const side = lolls\(c\.ay\)/);
  });
});

/** Every place on a lap at which the floor lies on the road, in metres of it, for a car driven as fast as it goes. */
function laid(t: Track, team: TeamId): number[] {
  const p = speedProfile(t, specFor(team, false));
  const all: number[] = [];
  let on = false;
  for (let i = 0; i < t.n; i++) {
    const ax = (p[(i + 1) % t.n] ** 2 - p[i] ** 2) / 2 / DS;
    const now = touches(t, { vx: p[i], ax, place: { i, s: i * DS, d: 0 }, entry: { team }, surface: 'road' } as unknown as Racer) > 0;
    if (now && !on) all.push(0);
    if (now) all[all.length - 1] += DS;
    on = now;
  }
  return all;
}
describe('the floor', () => {
  it('meets the road somewhere on every circuit, for long enough to be seen, and nowhere all the way round', () => {
    for (const id of Object.keys(CIRCUITS) as CircuitId[]) {
      const t = buildTrack(id);
      const at = laid(t, 'albion');
      expect(at.length, id).toBeGreaterThan(0);
      expect(at.length, id).toBeLessThan(11);
      expect(Math.max(...at), id).toBeGreaterThanOrEqual(10);
      expect(at.reduce((a, b) => a + b), id).toBeLessThan(0.035 * t.length);
    }
  });
  it('is there more often under a soft car than under a stiff one', () => {
    let [soft, stiff] = [0, 0];
    for (const id of ['spa', 'suzuka', 'monza', 'montmelo'] as CircuitId[]) {
      const t = buildTrack(id);
      soft += laid(t, 'emerald').reduce((a, b) => a + b);
      stiff += laid(t, 'didcot').reduce((a, b) => a + b);
    }
    expect(soft).toBeGreaterThan(stiff * 1.4);
  });
  it('strikes nothing in the rain, nor at the speed of a bend', () => {
    const c = (vx: number) => ({ vx, ax: 0, place: { i: 230, s: 460, d: 0 }, entry: { team: 'emerald' }, surface: 'road' }) as unknown as Racer;
    expect(touches(buildTrack('montmelo', true), c(86))).toBe(0);
    const t = buildTrack('montmelo');
    for (let i = 0; i < t.n; i++) expect(touches(t, { ...c(50), place: { i, s: i * DS } } as unknown as Racer)).toBe(0);
  });
});

describe('a rival', () => {
  const t = buildTrack('montmelo');
  const s = createSession(t, { mode: 'race', laps: 2, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 5, toll: 'none' });
  const bot = lineDriver(0.93);
  let changes = 0;
  let without = 0;
  let jump = 0;
  let lurch = 0;
  let twitches = 0;
  let across = 0;
  const was = s.cars.map(c => ({ gear: c.gear, rpm: c.rpm, at: 0, out: 0 }));
  for (let f = 0; f < 120 * 130 && s.phase !== 'done'; f++) {
    tickSession(s, bot(s), DT);
    if (s.time < 4) {
      s.cars.forEach((c, k) => Object.assign(was[k], { gear: c.gear, rpm: c.rpm }));
      continue;
    }
    s.cars.forEach((c, k) => {
      if (k === s.player || c.finished) return;
      const w = was[k];
      if (c.gear !== w.gear) {
        changes++;
        if (Math.abs(c.gear - w.gear) > 1 || c.shift < SHIFT_TIME * 0.9) without++;
      }
      jump = Math.max(jump, Math.abs(c.rpm - w.rpm));
      const [at, out] = [stands(t, c, k), steps(t, c, k)];
      if (c.twirl <= 0) lurch = Math.max(lurch, Math.abs(at - w.at));
      if (out && !w.out) twitches++;
      across = Math.max(across, Math.abs(at));
      Object.assign(w, { gear: c.gear, rpm: c.rpm, at, out });
    });
  }
  it('changes gear one at a time and takes as long over it as the player', () => {
    expect(changes).toBeGreaterThan(600);
    expect(without).toBe(0);
    // Nowhere does the needle jump: a frame is two of these.
    expect(jump).toBeLessThan((REDLINE - IDLE) * 0.12);
  });
  it('has a tail that steps out now and then and not everywhere, and never from one picture to the next', () => {
    const laps = s.cars.length * 1.4;
    expect(twitches / laps).toBeGreaterThan(0.4);
    expect(twitches / laps).toBeLessThan(5);
    expect(across).toBeGreaterThan(0.04);
    // No corner of the car more than a hand's breadth from where the rules have it.
    expect(across * 2.2).toBeLessThan(0.21);
    expect(lurch).toBeLessThan(0.012);
  });
  it('looks to the side the road goes', () => {
    let right = 0;
    let wrong = 0;
    for (let i = 0; i < t.n; i++) {
      const look = looks(t, { vx: 45, place: { i, s: i * DS, d: 0 } } as unknown as Racer);
      const k = t.lineK[(i + 11) % t.n];
      if (Math.abs(k) > 0.006) if (Math.sign(look) === Math.sign(k)) right++; else wrong++;
    }
    expect(right).toBeGreaterThan(50);
    expect(wrong).toBe(0);
  });
});

describe('the hand on the lever', () => {
  const seen = (o: object): Racer => ({ gear: 3, shift: 0, throttle: 1, brake: 0, vx: GEARS[2] * 0.985 - 1, ax: 10, steer: 0, pit: null, ...o }) as unknown as Racer;
  it('sets out before the change and is back on the wheel soon after it', () => {
    const at = createShifts(false);
    expect(foresees(seen({ vx: 40 }))).toBe(false);
    expect(foresees(seen({}))).toBe(true);
    let out = 0;
    for (let k = 0; k < 9; k++) out = at(seen({}), 1 / 60)?.arms[1].off ?? 0;
    expect(out).toBe(1);
    let last = 0;
    for (let k = 0; k < 60; k++) if (at(seen({ gear: 4, vx: 48, shift: Math.max(0, SHIFT_TIME - k / 60) }), 1 / 60)) last = k / 60;
    expect(last).toBeGreaterThan(0.15);
    expect(last).toBeLessThan(0.4);
  });
  it('stays on the wheel in a bend, and where there are paddles only the fingers move', () => {
    const lever = createShifts(false);
    for (let k = 0; k < 20; k++) expect(lever(seen({ steer: 0.6 }), 1 / 60)).toBeNull();
    const paddles = createShifts(true);
    paddles(seen({}), 1 / 60);
    let up = 0;
    let down = 0;
    for (let k = 0; k < 20; k++) {
      const p = paddles(seen({ gear: 4, shift: 0.1 }), 1 / 60);
      if (p) expect(p.arms[1].off).toBe(0);
      up = Math.max(up, p?.flick![1] ?? 0);
      down = Math.max(down, p?.flick![0] ?? 0);
    }
    expect(up).toBeGreaterThan(0.9);
    expect(down).toBe(0);
  });
});
