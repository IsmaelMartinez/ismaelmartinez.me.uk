import { describe, it, expect } from 'vitest';
import { effectsOf, jobs, newCondition, strike, SAFE_KNOCK, tyreGrip } from '../../src/games/grandprix/damage';
import { fromLine, laneOf, laneOffset, lanePace, onLane, openAt, outerAt, pitSide, pitWall, boxAt, gateAt, PIT_LIMIT } from '../../src/games/grandprix/pits';
import { buildTrack, DS } from '../../src/games/grandprix/track';
import { callPit, createSession, tickSession, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const start = (id: CircuitId, o: { laps?: number; alone?: boolean; toll?: 'none' | 'tyres' | 'damage'; seed?: number; wet?: boolean } = {}): Session => {
  const all = entriesOf(newCareer());
  const s = createSession(buildTrack(id, Boolean(o.wet)), { mode: 'race', laps: o.laps ?? 3, entries: o.alone ? all.filter(e => e.player) : all, difficulty: 'rookie', seed: o.seed ?? 4, toll: o.toll ?? 'damage' });
  s.phase = 'live';
  return s;
};
/** Drives until `stop` says so, or a limit nothing in the race knows about. */
const drive = (s: Session, stop: (e: RaceEvent[]) => boolean, limit = 900): RaceEvent[] => {
  const seen: RaceEvent[] = [];
  const bot = lineDriver(0.93);
  for (let k = 0; k < limit / DT; k++) {
    const e = tickSession(s, bot(s), DT);
    seen.push(...e);
    if (stop(e)) return seen;
  }
  throw new Error('ran out of time');
};

describe('a car that can break', () => {
  it('loses the part that was hit, and only from a real blow', () => {
    const c = newCondition();
    expect(strike(c, 0.9, 1, SAFE_KNOCK)).toEqual([]);
    expect(c).toEqual(newCondition());
    expect(strike(c, 0.9, 0, 1)).toEqual(['frontWing']);
    expect(c.parts.rearWing).toBe(1);
    expect(strike(c, -0.9, 0, 1)).toContain('rearWing');
    const d = newCondition();
    for (let k = 0; k < 4; k++) strike(d, 0, 1, 1);
    expect([d.parts.fr, d.parts.rr, d.parts.fl, d.parts.rl]).toEqual([0, 0, 1, 1]);
  });

  it('spoils the car in a way of its own for each part', () => {
    const whole = effectsOf(newCondition());
    expect(whole).toEqual({ grip: 1, downforce: 1, drag: 1, power: 1, front: 1, tail: 0, pull: 0, top: 200 });
    const without = (p: keyof ReturnType<typeof newCondition>['parts']) => {
      const c = newCondition();
      c.parts[p] = 0;
      return effectsOf(c);
    };
    expect(without('frontWing').front).toBeLessThan(0.7);
    expect(without('rearWing').tail).toBe(1);
    expect(without('rearWing').drag).toBeLessThan(1);
    expect(without('fl').pull).toBeLessThan(0);
    expect(without('fr').pull).toBeGreaterThan(0);
    expect(without('rl').top).toBeLessThan(45);
    expect(tyreGrip(0.7)).toBe(1);
    expect(tyreGrip(0)).toBeLessThan(0.85);
  });

  it('is left alone when the option is off, though the pits stay open to anyone who wants them', () => {
    const s = start('monza', { toll: 'none' });
    drive(s, () => s.time > 60);
    for (const c of s.cars) expect(c.health).toEqual(newCondition());
    expect(s.cars.some(c => c.pit)).toBe(false);
    expect(callPit(s)).toBe(true);
  });

  it('laps slower with a wing gone, and crawls on three wheels', () => {
    const lap = (hurt: 'frontWing' | 'rl' | null): number => {
      const s = start('monza', { alone: true, laps: 1 });
      if (hurt) s.cars[0].health.parts[hurt] = 0;
      drive(s, () => s.phase === 'done');
      return s.cars[0].finished;
    };
    const whole = lap(null);
    expect(lap('frontWing')).toBeGreaterThan(whole + 1.5);
    expect(lap('rl')).toBeGreaterThan(whole * 1.4);
  });

  it('breaks against a wall taken nose first', () => {
    const s = start('monza', { alone: true });
    const seen: RaceEvent[] = [];
    for (let k = 0; k < 12 / DT; k++) seen.push(...tickSession(s, { steer: k * DT > 5 ? 1 : 0, throttle: 1, brake: 0, boost: false }, DT));
    expect(seen.some(e => e.type === 'broke' && e.car === 0)).toBe(true);
    expect(s.cars[0].hurt.front).toBeLessThan(1);
  });
});

describe('the pit lane', () => {
  it.each(SEASON)('has its own ground at %s, clear of the road and of every other stretch', id => {
    const t = buildTrack(id);
    const L = laneOf(t);
    for (let u = L.lane; u <= L.out; u += 6) {
      const s = (u + t.length) % t.length;
      const i = Math.floor(s / DS);
      const side = pitSide(t);
      const d = laneOffset(t, u, boxAt(1)) * side;
      expect(d - 1).toBeGreaterThan(side > 0 ? t.wallR[i] : t.wallL[i]);
      const hit = t.nearest(t.x[i] - t.tz[i] * (d + 3) * side, t.z[i] + t.tx[i] * (d + 3) * side);
      const far = Math.abs(fromLine(t, hit.i * DS) - u);
      expect(hit.i < 0 || far < 30).toBe(true);
    }
    for (const u of [L.off, L.on]) expect(Math.abs(laneOffset(t, u, 0))).toBeLessThan(t.half);
    expect(gateAt(t, 0)).toBe(false);
    expect(gateAt(t, Math.round((t.length + L.off + (L.lane - L.off) * 0.6) / DS))).toBe(true);
    // A slow corner's run-off must not push the wall out and carry the lane off with it.
    for (let u = L.off; u < L.on; u += DS) expect(pitWall(t, u)).toBeLessThanOrEqual(t.half + t.def.verge + 1.5);
    // One way in and one way out, each wide enough, and slow enough by the line.
    let gates = 0;
    for (let u = L.off; u < L.on; u++) {
      if (openAt(t, u) && !openAt(t, u - 1)) gates++;
      expect(outerAt(t, u)).toBeGreaterThanOrEqual(pitWall(t, u));
      if (u > L.in && u < L.out) expect(onLane(t, u, laneOffset(t, u, boxAt(3)) * pitSide(t))).toBe(true);
    }
    expect(gates).toBe(2);
    expect(lanePace(t, L.in + 1)).toBeLessThanOrEqual(PIT_LIMIT);
    expect(lanePace(t, L.off + 1)).toBeGreaterThan(19);
  });

  it('takes nobody in who does not steer there', () => {
    const s = start('montmelo', { alone: true });
    const me = s.cars[0];
    drive(s, () => me.lap === 0 && me.dist > 300);
    callPit(s);
    const blind = lineDriver(0.93);
    let missed = false;
    for (let k = 0; k < 200 / DT && !missed; k++) {
      // The same driver, told nothing about the call.
      me.boxing = false;
      const input = blind(s);
      me.boxing = true;
      missed = tickSession(s, input, DT).some(e => e.type === 'missedPit');
      expect(me.pit).toBeNull();
    }
    expect(missed).toBe(true);
    expect(Math.abs(me.place.d)).toBeLessThan(s.track.half + 1);
  });

  it('holds the car to the limit between the lines, keeps it behind the wall, and lets it through without a stop', () => {
    const s = start('estoril', { alone: true });
    const me = s.cars[0];
    drive(s, () => me.lap === 0 && me.dist > 300);
    callPit(s);
    drive(s, () => Boolean(me.pit));
    expect(callPit(s)).toBe(false);
    const L = laneOf(s.track);
    const bot = lineDriver(0.93);
    let through = 0;
    for (let k = 0; k < 60 / DT && me.pit; k++) {
      // Foot down the whole way.
      tickSession(s, { ...bot(s), throttle: 1, brake: 0 }, DT);
      const u = fromLine(s.track, me.place.s);
      if (me.pit && u > L.in + 60 && u < L.out) {
        through++;
        expect(me.vx).toBeLessThan(PIT_LIMIT + 1.5);
        expect(me.place.d * pitSide(s.track)).toBeGreaterThan(pitWall(s.track, u) + 0.9);
      }
    }
    expect(through).toBeGreaterThan(300);
    expect(me.pit).toBeNull();
  });

  it.each(SEASON)('mends the car at %s and gives it back moving, on the road', id => {
    const s = start(id, { alone: true });
    const me = s.cars[0];
    drive(s, () => me.lap === 0 && me.dist > 300);
    expect(callPit(s)).toBe(true);
    // Broken on the way in: a bent car all the way round is the damage tests' business.
    const way = drive(s, () => fromLine(s.track, me.place.s) < 0 && fromLine(s.track, me.place.s) > laneOf(s.track).lane + 4);
    me.health.parts.frontWing = 0;
    me.health.tyres = 0.3;
    let jump = 0;
    let was = { x: me.x, z: me.z };
    const seen = drive(s, e => {
      jump = Math.max(jump, Math.hypot(me.x - was.x, me.z - was.z));
      was = { x: me.x, z: me.z };
      return e.some(q => q.type === 'pit' && q.phase === 'go') || s.phase === 'done';
    });
    expect([...way, ...seen].filter(e => e.type === 'pit').map(e => (e.type === 'pit' ? e.phase : ''))).toEqual(['in', 'stop', 'go']);
    expect(me.health).toEqual(newCondition());
    drive(s, () => !me.pit);
    expect(me.vx).toBeGreaterThan(25);
    expect(Math.abs(me.place.d)).toBeLessThan(s.track.half);
    expect(jump).toBeLessThan(1.2);
    drive(s, () => s.phase === 'done');
    expect(me.bestLap).toBeGreaterThan(30);
  });

  it.each(SEASON)('can be reached by steering in the rain at %s', id => {
    const s = start(id, { alone: true, wet: true });
    const me = s.cars[0];
    drive(s, () => me.lap === 0 && me.dist > 300);
    callPit(s);
    const seen = drive(s, e => e.some(q => q.type === 'pit' && q.phase === 'go') || s.phase === 'done');
    expect(seen.filter(e => e.type === 'pit').map(e => (e.type === 'pit' ? e.phase : ''))).toEqual(['in', 'stop', 'go']);
  });

  it('costs less than twenty-five seconds for tyres alone', () => {
    const run = (stop: boolean): number => {
      const s = start('monza', { alone: true, laps: 2, toll: 'none' });
      drive(s, () => s.cars[0].dist > 300);
      if (stop) callPit(s);
      drive(s, () => s.phase === 'done');
      return s.cars[0].finished;
    };
    const cost = run(true) - run(false);
    expect(cost).toBeGreaterThan(3);
    expect(cost).toBeLessThan(25);
  });

  it.each([3, 5])('is worth it once tyres wear, in a race of %i laps', laps => {
    const run = (stop: boolean): number => {
      const s = start('monaco', { alone: true, laps, toll: 'tyres' });
      if (stop) {
        drive(s, () => s.cars[0].lap === Math.floor(laps / 2) && s.cars[0].dist % s.track.length > 900);
        callPit(s);
      }
      drive(s, () => s.phase === 'done');
      return s.cars[0].finished;
    };
    expect(run(true)).toBeLessThan(run(false) - 2);
  });

  it('wears tyres without breaking anything when only stops are asked for', () => {
    const s = start('monza', { alone: true, toll: 'tyres' });
    const seen: RaceEvent[] = [];
    for (let k = 0; k < 12 / DT; k++) seen.push(...tickSession(s, { steer: k * DT > 5 ? 1 : 0, throttle: 1, brake: 0, boost: false }, DT));
    expect(seen.some(e => e.type === 'hit' && e.force > SAFE_KNOCK * 2)).toBe(true);
    expect(s.cars[0].health.parts).toEqual(newCondition().parts);
    expect(s.cars[0].health.tyres).toBeLessThan(1);
  });

  it('wears tyres going backwards too', () => {
    const s = start('monza', { alone: true, toll: 'tyres' });
    const c = s.cars[0];
    for (let k = 0; k < 1 / DT; k++) {
      const was = c.health.tyres;
      c.vx = -20;
      tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT);
      expect(c.health.tyres).toBeLessThan(was);
    }
  });

  it('sees the rivals in for tyres in a longer race, and the race still ends', () => {
    const s = start('monaco', { laps: 5, seed: 9 });
    const seen = drive(s, () => s.phase === 'done', 1200);
    const stops = new Set(seen.flatMap(e => (e.type === 'pit' && e.phase === 'go' && e.car !== s.player ? [e.car] : [])));
    expect(stops.size).toBeGreaterThan(9);
    expect(s.cars.filter((c, k) => k !== s.player && c.pit && c.pit.phase === 'stop').length).toBeLessThan(3);
  }, 30000);

  it('knows what the crew has to do', () => {
    const c = newCondition();
    expect(jobs(c).map(j => j.part)).toEqual(['tyres']);
    c.parts.rearWing = 0;
    c.parts.rl = 0;
    expect(jobs(c).map(j => j.part)).toEqual(['tyres', 'rearWing', 'rl']);
  });
});
