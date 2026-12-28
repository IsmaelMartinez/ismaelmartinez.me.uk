import { describe, it, expect } from 'vitest';
import { effectsOf, jobs, newCondition, planOf, strike, SAFE_KNOCK, tyreGrip, type Part } from '../../src/games/grandprix/damage';
import { fromLine, laneOf, laneOffset, lanePace, lanePath, onLane, openAt, outerAt, pitSide, pitWall, boxAt, gateAt, PIT_LIMIT } from '../../src/games/grandprix/pits';
import { brakeForce, type DriveInput } from '../../src/games/grandprix/car';
import { buildTrack, DS, gapTo, type Track } from '../../src/games/grandprix/track';
import { approach, CAR_LENGTH, CAR_WIDTH, callPit, createSession, lateFor, MARKS, putOnTrack, revsOf, tickSession, type RaceEvent, type Racer, type Session } from '../../src/games/grandprix/race';
import { TEAMS } from '../../src/games/grandprix/teams';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const laid = new Map<string, Track>();
const lay = (id: CircuitId, wet: boolean): Track => laid.get(`${id}${wet}`) ?? laid.set(`${id}${wet}`, buildTrack(id, wet)).get(`${id}${wet}`)!;
const start = (id: CircuitId, o: { laps?: number; alone?: boolean; toll?: 'none' | 'tyres' | 'damage'; seed?: number; wet?: boolean; rank?: number } = {}): Session => {
  const all = entriesOf(newCareer());
  const me = all.find(e => e.player)!;
  const other = all.find(e => TEAMS[e.team].rank === o.rank);
  if (other) [me.team, other.team] = [other.team, me.team];
  const s = createSession(lay(id, Boolean(o.wet)), { mode: 'race', laps: o.laps ?? 3, entries: o.alone ? all.filter(e => e.player) : all, difficulty: 'rookie', seed: o.seed ?? 4, toll: o.toll ?? 'damage' });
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
  it('reaches the engine through the flank, with both wings whole', () => {
    const c = newCondition();
    strike(c, 0, 1, 0.6);
    expect(planOf(c)).toMatchObject({ engine: true, front: 'fine', rear: 'fine' });
  });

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

  it('is worked out the same into a place that has held something else', () => {
    const [hurt, whole] = [newCondition(), newCondition()];
    Object.assign(hurt.parts, { frontWing: 0.4, rearWing: 0, fl: 0, rr: 0.5, engine: 0.3 });
    hurt.tyres = 0.1;
    const kept = effectsOf(whole);
    expect(effectsOf(hurt, kept)).toBe(kept);
    expect(kept).toEqual(effectsOf(hurt));
    expect(effectsOf(whole, kept)).toEqual(effectsOf(whole));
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
    for (let u = L.open; u < L.shut; u++) {
      if (openAt(t, u) && !openAt(t, u - 1)) gates++;
      expect(outerAt(t, u)).toBeGreaterThanOrEqual(pitWall(t, u));
      if (u > L.in && u < L.out) expect(onLane(t, u, laneOffset(t, u, boxAt(3)) * pitSide(t))).toBe(true);
    }
    expect(gates).toBe(2);
    // Kept for each circuit as it was laid, and never one for another.
    expect(laneOf(t)).toBe(L);
    const wet = buildTrack(t.id, true);
    expect(laneOf(wet)).toEqual(L);
    expect(lanePace(wet, L.off + 1)).toBeLessThan(lanePace(t, L.off + 1));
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
    // Tarmac under all four wheels the whole way out, the ones over the edge of the circuit included.
    const L = laneOf(s.track);
    let astray = 0;
    drive(s, () => {
      if (me.under.some(on => on !== 'road' && on !== 'kerb')) astray++;
      return !me.pit;
    });
    expect(me.vx).toBeGreaterThan(25);
    expect(jump).toBeLessThan(1.2);
    drive(s, () => {
      if (me.under.some(on => on !== 'road' && on !== 'kerb')) astray++;
      return fromLine(s.track, me.place.s) > L.on + 10;
    });
    expect(astray * DT).toBeLessThan(0.1);
    expect(Math.abs(me.place.d)).toBeLessThan(s.track.half);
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

const NONE: DriveInput = { steer: 0, throttle: 0, brake: 0, boost: false };
const boxOf = (c: Racer): number => boxAt(TEAMS[c.entry.team].rank);
const togo = (s: Session, c = s.cars[s.player]): number => boxOf(c) - fromLine(s.track, c.place.s);
/** Puts a car in the lane, that far before its own box and called to it. */
const inLane = (s: Session, c: Racer, before: number, v = 26): void => {
  const u = boxOf(c) - before;
  putOnTrack(s.track, c, (s.track.length + u) % s.track.length, laneOffset(s.track, u, boxOf(c)));
  c.lap = 0;
  c.dist = s.track.length + u;
  c.vx = v;
  c.gear = 2;
  c.boxing = true;
};
type Foot = (s: Session, t: number) => Partial<DriveInput>;
/** From 60 m before the box to the board, with a foot of its own. */
const intoBox = (foot: Foot, o: { id?: CircuitId; wet?: boolean; help?: boolean; thumbs?: boolean; v?: number; seed?: number; until?: 'stop' | 'go' } = {}) => {
  const s = start(o.id ?? 'montmelo', { alone: true, wet: o.wet, seed: o.seed });
  s.autoBrake = Boolean(o.help);
  s.thumbs = Boolean(o.thumbs);
  const me = s.cars[0];
  inLane(s, me, 60, o.v);
  let nearest = Infinity;
  let hardest = 0;
  for (let k = 0; k < 40 / DT; k++) {
    const v = me.vx;
    const e = tickSession(s, { ...NONE, ...foot(s, k * DT) }, DT);
    if (me.pit?.phase === 'in' && me.pit.drawn && me.vx > 2) hardest = Math.max(hardest, (v - me.vx) / DT);
    nearest = Math.min(nearest, togo(s));
    const at = e.find(q => q.type === 'pit' && q.phase === (o.until ?? 'stop'));
    if (at) return { s, me, nearest, hardest, went: at as Extract<RaceEvent, { type: 'pit' }>, took: k * DT };
  }
  return { s, me, nearest, hardest, went: null, took: Infinity };
};
/** Somebody who sees the gauge a fifth of a second late and knows only all or nothing, as with a key. */
const slowEye = (aim: number): Foot => {
  const seen: number[] = [];
  let down = false;
  return s => {
    const a = approach(s);
    seen.push(a ? a.rest : -99);
    const rest = seen.length > 24 ? seen[seen.length - 25] : -99;
    down = rest > (down ? -MARKS.good : aim);
    const stopped = s.cars[s.player].vx < 0.4;
    return { throttle: stopped && rest < -MARKS.good ? 1 : 0, brake: down ? 1 : 0 };
  };
};

describe('stopping at the marks', () => {
  it('costs nothing near them, and more the further off', () => {
    expect([0, 0.3, 0.8, -0.8].map(lateFor)).toEqual([0, 0, 0, 0]);
    expect(lateFor(1.15)).toBeCloseTo(1.05);
    expect(lateFor(MARKS.long)).toBeCloseTo(2.1);
    expect(lateFor(-MARKS.short)).toBeCloseTo(2.1);
    expect(lateFor(-1.5)).toBeLessThan(lateFor(1.5));
  });

  it.each(['montmelo', 'monaco', 'suzuka', 'kyalami'] as const)('never runs into the crew at %s, however hard it is driven at them', id => {
    for (const wet of [false, true]) {
      for (const v of [22, 32]) {
        const { me, nearest, hardest, went } = intoBox(() => ({ throttle: 1, steer: 1, boost: true }), { id, wet, v });
        expect(went, `${wet ? 'wet' : 'dry'} at ${v}`).not.toBeNull();
        expect(nearest).toBeGreaterThanOrEqual(-MARKS.long);
        // By the brakes, and not by an invisible wall.
        expect(hardest).toBeLessThan(brakeForce(me.spec, 22) * 1.05 + 1.6);
        // Nobody is served for free who does not brake.
        expect(me.pit!.off).toBeGreaterThan(MARKS.good);
        expect(me.pit!.late).toBeGreaterThan(0.6);
      }
    }
  });

  const WRECKS: [string, Partial<Record<Part, number>>][] = [
    ['with nothing broken', {}], ['on two wheels', { fl: 0, fr: 0 }], ['without wings and two wheels', { frontWing: 0, rearWing: 0, fl: 0, rr: 0 }],
    ['with everything broken', { frontWing: 0, rearWing: 0, fl: 0, fr: 0, rl: 0, rr: 0, engine: 0.12 }]
  ];
  it.each(WRECKS)('finds the box of any team on a worn set %s, wet or dry, which is how people come in', (_, parts) => {
    for (const id of ['monaco', 'spa', 'montreal', 'silverstone'] as const) for (const wet of [true, false]) for (const rank of [1, 4, 8]) {
      for (const how of ['feet', 'thumbs', 'flat out'] as const) {
        const s = start(id, { alone: true, wet, rank, toll: 'damage' });
        const me = s.cars[0];
        const from = Math.min(laneOf(s.track).lane, boxOf(me) - 75);
        me.health.tyres = 0;
        Object.assign(me.health.parts, parts);
        me.hurt = effectsOf(me.health);
        inLane(s, me, boxOf(me) - from, Math.min(27, me.hurt.top, lanePace(s.track, from)));
        s.thumbs = how === 'thumbs';
        const bot = lineDriver(0.93);
        const seen: RaceEvent[] = [];
        for (let k = 0; k < 40 / DT && !me.pit?.total; k++) {
          const foot = bot(s);
          // A thumb has the throttle down all the way, and the brakes are left to the car.
          seen.push(...tickSession(s, how !== 'feet' && me.pit ? { ...foot, throttle: 1, brake: 0 } : foot, DT));
        }
        const where = `rank ${rank} at ${id}, ${wet ? 'wet' : 'dry'}, ${how}`;
        expect(seen.some(e => e.type === 'missedPit'), where).toBe(false);
        expect(me.pit?.phase, where).toBe('stop');
        expect(Math.abs(me.pit!.off), where).toBeLessThan(how === 'flat out' ? MARKS.long + 0.001 : MARKS.good);
      }
    }
  }, 60_000);

  it('is served where it stands, for as long as that takes', () => {
    const { s, me } = intoBox(s => ({ brake: (approach(s)?.rest ?? -99) > -9 ? 1 : 0 }));
    expect(me.pit!.off).toBeLessThan(-1.2);
    expect(me.pit!.off).toBeGreaterThan(-MARKS.short);
    expect(me.pit!.late).toBeCloseTo(lateFor(me.pit!.off));
    expect(me.pit!.total).toBeCloseTo(me.pit!.late + 4.4);
    expect(me.pit!.gain).toBe(0);
    expect(togo(s)).toBeCloseTo(-me.pit!.off, 1);
  });

  it('waits for somebody who stops short of all that, and lets them roll on', () => {
    let rolled = 0;
    let waited = 0;
    const { me, went } = intoBox((s, t) => {
      const c = s.cars[s.player];
      if (c.vx < 0.1 && togo(s) > MARKS.short) waited += DT;
      if (waited < 1) return { brake: togo(s) < 28 ? 1 : 0 };
      if (togo(s) > 1.2) rolled = t;
      return togo(s) > 1.2 ? { throttle: 1 } : { brake: 1 };
    });
    expect(waited).toBeGreaterThan(0.9);
    expect(rolled).toBeGreaterThan(1);
    expect(went).not.toBeNull();
    expect(Math.abs(me.pit!.off)).toBeLessThan(MARKS.long);
  });

  it('is perfect by the gauge, for whoever reads it well', () => {
    for (const wet of [false, true]) {
      const s = start('montmelo', { alone: true, wet });
      inLane(s, s.cars[0], 60);
      const seen = drive(s, e => e.some(q => q.type === 'pit' && q.phase === 'go'));
      expect(seen.filter(e => e.type === 'pit').map(e => (e.type === 'pit' ? e.phase : ''))).toEqual(['in', 'stop', 'go']);
    }
    const bot = lineDriver(0.93);
    const { me } = intoBox(bot);
    expect(Math.abs(me.pit!.off)).toBeLessThan(MARKS.perfect);
    expect(me.pit!.late).toBe(0);
  });

  it('forgives ordinary hands, who are late and only know all or nothing', () => {
    const offs = [-3.4, -2.6, -2, -1.4].flatMap(aim => [false, true].map(wet => intoBox(slowEye(aim), { wet }).me.pit!));
    for (const p of offs) expect(p.late).toBeLessThan(1);
    expect(offs.filter(p => p.late === 0).length).toBeGreaterThanOrEqual(5);
  }, 20_000);

  it('is done well, but not perfectly, by the help', () => {
    for (const wet of [false, true]) {
      const { me } = intoBox(() => ({ throttle: 1 }), { help: true, wet });
      expect(me.pit!.late).toBe(0);
      expect(Math.abs(me.pit!.off)).toBeGreaterThan(MARKS.perfect);
    }
  });

  it('keeps the car on the line of its box whatever is done to the wheel, until it is clear of the crew', () => {
    for (const steer of [-1, 1]) {
      const s = start('montmelo', { alone: true });
      const me = s.cars[0];
      inLane(s, me, 60);
      const bot = lineDriver(0.93);
      let worst = 0;
      let after = 0;
      for (let k = 0; k < 20 / DT && after < 1; k++) {
        tickSession(s, { ...bot(s), steer }, DT);
        const left = togo(s);
        if (me.pit?.drawn && left < 10 && left > -7) worst = Math.max(worst, Math.abs(me.place.d - laneOffset(s.track, fromLine(s.track, me.place.s), boxOf(me))));
        if (left < -8) after += DT;
      }
      expect(worst).toBeGreaterThan(0);
      expect(worst).toBeLessThan(0.35);
      // And then it is the player's again.
      expect(me.pit?.drawn).toBeFalsy();
    }
  });

  /** Let go from its box with the throttle down, on either hand of pit, and steered like that until it is `far` metres from the line. */
  const leaving = (id: CircuitId, rank: number, steer: (past: number, t: number) => number, look: (s: Session, past: number) => void, far = 100): RaceEvent[] => {
    const s = start(id, { alone: true, rank });
    const me = s.cars[0];
    inLane(s, me, 0, 0.5);
    Object.assign(me, { gear: 1, boxing: false, pit: { phase: 'out', left: 0, total: 5, jobs: [], off: 0, late: 0, held: false, drawn: true } });
    const seen: RaceEvent[] = [];
    for (let k = 0; k < 20 / DT && fromLine(s.track, me.place.s) < far; k++) {
      seen.push(...tickSession(s, { ...NONE, throttle: 1, steer: steer(-togo(s), k * DT) }, DT));
      look(s, -togo(s));
    }
    expect(fromLine(s.track, me.place.s)).toBeGreaterThan(far - 1);
    expect(me.health.parts).toEqual(newCondition().parts);
    return seen;
  };
  const HANDS = ['montmelo', 'interlagos', 'monaco', 'montreal', 'imola'] as const;

  it.each(HANDS)('sends nobody who leaves the wheel alone into the pit wall at %s', id => {
    for (const rank of [2, 5, 8]) {
      let free = 0;
      let sideways = 0;
      const seen = leaving(id, rank, () => 0, (s, past) => {
        const me = s.cars[0];
        if (free || me.pit?.drawn) return;
        free = past;
        const [tx, tz] = [s.track.tx[me.place.i], s.track.tz[me.place.i]];
        sideways = me.vx * (Math.sin(me.a) * tx - Math.cos(me.a) * tz) + me.vy * (Math.cos(me.a) * tx + Math.sin(me.a) * tz);
      });
      expect(seen.filter(e => e.type === 'hit'), `rank ${rank}`).toEqual([]);
      // Theirs all the same, not long after it is back in the lane.
      expect(free, `rank ${rank}`).toBeGreaterThan(20);
      expect(free, `rank ${rank}`).toBeLessThan(45);
      // And going along the lane, not still on the way across it.
      expect(Math.abs(sideways), `rank ${rank}`).toBeLessThan(0.6);
    }
  });

  it.each(HANDS)('lets nobody steer into the other crews at %s, and turns them gently', id => {
    for (const rank of [2, 5]) for (const long of [0.5, 99]) {
      let from = -1;
      let worst = -9;
      let hardest = 0;
      let was: number[] = [];
      const seen = leaving(id, rank, (past, t) => {
        if (past > 7.5 && from < 0) from = t;
        return from >= 0 && t - from < long ? pitSide(lay(id, false)) : 0;
      }, (s, past) => {
        const { d } = s.cars[0].place;
        const u = fromLine(s.track, s.cars[0].place.s);
        // Its own way out of the box, and then the lane with the car inside its paint.
        if (past > 8) worst = Math.max(worst, Math.abs(d) - Math.max(Math.abs(laneOffset(s.track, u, boxOf(s.cars[0]))), lanePath(s.track, u) + 1.95));
        was = [...was.slice(-2), d];
        if (was.length === 3) hardest = Math.max(hardest, Math.abs(was[0] - 2 * was[1] + was[2]) / DT / DT);
      });
      expect(worst, `rank ${rank} for ${long} s`).toBeLessThan(0.6);
      expect(hardest, `rank ${rank} for ${long} s`).toBeLessThan(80);
      expect(seen.filter(e => e.type === 'hit'), `rank ${rank} for ${long} s`).toEqual([]);
    }
  });
});

describe('getting away', () => {
  const away = (foot: Foot, thumbs = false): { grade: string | undefined; time: number } => {
    const { s, went } = intoBox((q, t) => (q.cars[0].pit?.phase === 'stop' ? foot(q, t) : lineDriver(0.93)(q)), { until: 'go', thumbs });
    let time = 0;
    const from = togo(s);
    while (from - togo(s) < 40 && time < 20) {
      tickSession(s, { ...NONE, throttle: 1 }, DT);
      time += DT;
    }
    return { grade: went!.grade, time };
  };

  it('is a matter of the revs when the board goes up, and worth a few tenths', () => {
    const perfect = away(s => ({ throttle: revsOf(s.cars[0]) < 0.65 ? 1 : 0 }));
    const slow = away(() => ({ throttle: 0 }));
    const wild = away(() => ({ throttle: 1 }));
    expect([perfect.grade, slow.grade, wild.grade]).toEqual(['perfect', 'slow', 'wild']);
    // A thumb is let off with a decent one.
    const decent = away(() => ({ throttle: 0.68 }), true);
    expect(decent.grade).toBeUndefined();
    expect(perfect.time).toBeLessThan(decent.time - 0.05);
    for (const q of [slow, wild]) {
      expect(q.time - decent.time).toBeGreaterThan(0.05);
      expect(q.time - perfect.time).toBeGreaterThan(0.1);
      expect(q.time - perfect.time).toBeLessThan(0.6);
    }
  });

  it('is neither good nor bad for a thumb, which has no revs to hold', () => {
    const s = start('montmelo', { alone: true });
    s.thumbs = true;
    inLane(s, s.cars[0], 60);
    const seen: RaceEvent[] = [];
    for (let k = 0; k < 20 / DT && !seen.some(e => e.type === 'pit' && e.phase === 'go'); k++) seen.push(...tickSession(s, { ...NONE, throttle: 1 }, DT));
    const go = seen.find(e => e.type === 'pit' && e.phase === 'go')!;
    expect(go).toBeDefined();
    expect('grade' in go).toBe(false);
    expect(s.cars[0].botched).toBeLessThanOrEqual(0);
    expect(s.cars[0].pit!.off).toBeGreaterThan(-MARKS.good);
  });
});

describe('other people in the lane', () => {
  const inPit = (s: Session, c: Racer, u: number, v: number, boxing = true): void => {
    putOnTrack(s.track, c, (s.track.length + u) % s.track.length, pitSide(s.track) * lanePath(s.track, u));
    c.vx = v;
    c.boxing = boxing;
    c.pit = { phase: boxing ? 'in' : 'out', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false };
  };
  /** The player at work in the box with half a second left, and the rest of the field out of the way round the back. */
  const working = (): { s: Session; me: Racer; far: Racer } => {
    // From a box in the middle of the row.
    const s = start('montmelo', { rank: 4 });
    const me = s.cars[s.player];
    s.cars.forEach((c, k) => {
      putOnTrack(s.track, c, s.track.length * 0.4 + k * 14, 0);
      c.vx = 0;
    });
    inLane(s, me, 60);
    const bot = lineDriver(0.93);
    for (let k = 0; k < 20 / DT && !(me.pit?.phase === 'stop' && me.pit.left < 0.5); k++) tickSession(s, bot(s), DT);
    expect(me.pit?.phase).toBe('stop');
    // Somebody whose box is further on than the player's.
    const far = s.cars.filter(c => c !== me && boxOf(c) > boxOf(me) + 40).sort((a, b) => boxOf(b) - boxOf(a))[0];
    return { s, me, far };
  };
  const run = (s: Session, limit: number): RaceEvent[] => {
    const seen: RaceEvent[] = [];
    for (let k = 0; k < limit / DT; k++) seen.push(...tickSession(s, { ...NONE, throttle: 0.6 }, DT));
    return seen;
  };

  it('keeps the board down for whoever is too near to stop, until they are past', () => {
    const { s, me, far } = working();
    me.pit!.left = 0.2;
    inPit(s, far, boxOf(me) - 14, 27);
    const seen: RaceEvent[] = [];
    let held = 0;
    let gap = 0;
    for (let k = 0; k < 6 / DT && !seen.some(e => e.type === 'pit' && e.car === s.player); k++) {
      seen.push(...tickSession(s, { ...NONE, throttle: 0.6 }, DT));
      if (me.pit!.held) held += DT;
      gap = gapTo(me.place.s, far.place.s, s.track.length);
    }
    expect(seen.filter(e => e.type === 'held')).toEqual([{ type: 'held', car: s.player, other: s.cars.indexOf(far) }]);
    expect(held).toBeGreaterThan(0.1);
    expect(held).toBeLessThan(0.9);
    expect(gap).toBeGreaterThan(CAR_LENGTH / 2);
    expect(me.pit!.phase).toBe('out');
  });

  it('has whoever is further back make room, and goes on the moment', () => {
    for (const back of [24, 30, 38, 45]) {
      const { s, me, far } = working();
      me.pit!.left = 1.5;
      inPit(s, far, boxOf(me) - back, 27);
      let near = Infinity;
      let waited = 0;
      for (let k = 0; k < 5 / DT; k++) {
        const e = tickSession(s, { ...NONE, throttle: 0.6 }, DT);
        expect(e.some(q => q.type === 'hit'), `${back} m`).toBe(false);
        if (me.pit?.held) waited += DT;
        const gap = gapTo(far.place.s, me.place.s, s.track.length);
        if (me.pit?.phase === 'out' && Math.abs(far.place.d - me.place.d) < 1.9) near = Math.min(near, Math.abs(gap));
      }
      expect(waited, `${back} m`).toBeLessThan(0.7);
      expect(near, `${back} m`).toBeGreaterThan(CAR_LENGTH);
    }
  });

  it('waits for nobody else than that: not for a team mate who is next in line for the same crew', () => {
    const { s, me } = working();
    const near = s.cars.find(c => c !== me && boxOf(c) === boxOf(me))!;
    inPit(s, near, boxOf(near) - 24, 16);
    const seen = run(s, 1);
    expect(seen.some(e => e.type === 'held')).toBe(false);
    expect(me.pit!.phase).toBe('out');
  });

  it('waits for nobody twice', () => {
    const { s, me, far } = working();
    const seen: RaceEvent[] = [];
    for (let t = 0; t < 6 && me.pit!.phase === 'stop'; t += DT) {
      // Stopping and starting again, just behind.
      inPit(s, far, boxOf(me) - 6, t % 0.2 < 0.1 ? 5 : 1);
      seen.push(...tickSession(s, { ...NONE, throttle: 0.6 }, DT));
    }
    expect(seen.filter(e => e.type === 'held').length).toBe(1);
    expect(me.pit!.phase).toBe('out');
  });

  it('gives up waiting for a crawler within the second, and for a whole train', () => {
    const { s, me } = working();
    const others = s.cars.filter(c => c !== me && boxOf(c) > boxOf(me) + 20).slice(0, 5);
    const left = me.pit!.left;
    let t = 0;
    while (me.pit!.phase === 'stop' && t < 20) {
      // Held there by hand, one behind the other.
      others.forEach((c, k) => inPit(s, c, boxOf(me) - 6 - k * 9 + (t % 2), 5));
      tickSession(s, { ...NONE, throttle: 0.6 }, DT);
      t += DT;
    }
    expect(t - left).toBeGreaterThan(0.6);
    expect(t - left).toBeLessThan(1);
  });

  it('waits behind a team mate who is still in the box, and is not told to drive into them', () => {
    for (const how of ['bot', 'flat out', 'help'] as const) {
      const s = start('montmelo', { rank: 4 });
      const me = s.cars[s.player];
      s.cars.forEach((c, k) => {
        putOnTrack(s.track, c, s.track.length * 0.4 + k * 14, 0);
        c.vx = 0;
      });
      const mate = s.cars.find(c => c !== me && boxOf(c) === boxOf(me))!;
      inLane(s, me, 60);
      inPit(s, mate, boxOf(me) - 24, 16);
      s.autoBrake = how === 'help';
      const bot = lineDriver(0.93);
      const seen: RaceEvent[] = [];
      let waited = 0;
      let nearest = Infinity;
      for (let k = 0; k < 40 / DT && me.pit?.phase !== 'out'; k++) {
        const way = approach(s);
        const there = mate.pit && (mate.pit.phase !== 'out' || boxOf(me) - fromLine(s.track, mate.place.s) > -7);
        if (way) {
          expect(way.by >= 0, how).toBe(Boolean(there) || way.by >= 0);
          if (way.by >= 0) {
            expect(s.cars[way.by]).toBe(mate);
            // Measured to their tail, not to the marks.
            expect(way.togo).toBeLessThan(gapTo(me.place.s, mate.place.s, s.track.length) - CAR_LENGTH);
            if (me.vx < 0.1) waited += DT;
          }
        }
        if (mate.pit) nearest = Math.min(nearest, gapTo(me.place.s, mate.place.s, s.track.length));
        seen.push(...tickSession(s, how === 'bot' ? bot(s) : { ...NONE, throttle: 1 }, DT));
      }
      expect(waited, how).toBeGreaterThan(1.5);
      expect(seen.filter(e => e.type === 'hit'), how).toEqual([]);
      expect(nearest, how).toBeGreaterThan(CAR_LENGTH + 0.3);
      expect(seen.some(e => e.type === 'pit' && e.car === s.player && e.phase === 'go'), how).toBe(true);
    }
  });

  it('leaves room for a crew that is at work beside the lane', () => {
    const { s, me } = working();
    const busy = s.cars.find(c => boxOf(c) === boxOf(me) + 50)!;
    inPit(s, busy, boxOf(busy) - 0.02, 0.1);
    // In its box, and not in the lane beside it.
    putOnTrack(s.track, busy, boxOf(busy) - 0.02, laneOffset(s.track, boxOf(busy), boxOf(busy)));
    let least = Infinity;
    for (let k = 0; k < 9 / DT && togo(s) > -70; k++) {
      if (busy.pit?.phase === 'stop') busy.pit.left = 3;
      const past = -togo(s);
      tickSession(s, { ...NONE, throttle: me.pit?.phase === 'stop' ? 0.6 : 1, steer: past > 7.5 ? pitSide(s.track) : 0 }, DT);
      if (Math.abs(past - 50) < 3) least = Math.min(least, Math.abs(laneOffset(s.track, boxOf(busy), boxOf(busy))) - Math.abs(me.place.d));
    }
    expect(busy.pit?.phase).toBe('stop');
    // From the middle of the one car to the middle of the other: half this car, and those who are out at the wheels of that one.
    expect(least).toBeGreaterThan(0.95 + 2.5);
    expect(least).toBeLessThan(5);
  });

  it('is behind the car in front, and never in it', () => {
    const s = start('montmelo', { rank: 2 });
    const me = s.cars[s.player];
    s.cars.forEach((c, k) => {
      putOnTrack(s.track, c, s.track.length * 0.4 + k * 14, 0);
      c.vx = 0;
    });
    // Five at once, all with new boxes to find, and the player among them with the throttle wide open.
    const five = [me, ...s.cars.filter(c => c !== me).slice(0, 4)];
    five.forEach((c, k) => inPit(s, c, laneOf(s.track).in + 60 - k * 9, 24));
    const line = lineDriver(0.93);
    let nearest = Infinity;
    for (let k = 0; k < 60 / DT && five.some(c => c.pit); k++) {
      const bot = me.pit?.phase === 'in' && togo(s) > 30 ? { ...NONE, throttle: 1 } : null;
      tickSession(s, bot ?? line(s), DT);
      for (const a of five) for (const b of five) {
        if (a === b || !a.pit || !b.pit) continue;
        const along = Math.abs(gapTo(a.place.s, b.place.s, s.track.length));
        if (Math.abs(a.place.d - b.place.d) < CAR_WIDTH - 0.25) nearest = Math.min(nearest, along);
      }
    }
    expect(nearest).toBeGreaterThan(CAR_LENGTH + 0.3);
    for (const c of five) expect(c.pit).toBeNull();
  }, 20_000);

  it('is told of whoever is about to pass the end of the way out, once each, and not of an empty road', () => {
    const out = (from: number | null, theirs = 60): RaceEvent[] => {
      const s = start('montmelo');
      const me = s.cars[s.player];
      const L = laneOf(s.track);
      s.cars.forEach((c, k) => {
        putOnTrack(s.track, c, s.track.length * 0.4 + k * 14, 0);
        c.vx = 0;
      });
      inPit(s, me, L.out - 20, 27, false);
      if (from !== null) {
        putOnTrack(s.track, s.cars[0], (s.track.length + L.out + from) % s.track.length, 0);
        s.cars[0].vx = theirs;
      }
      for (const c of s.cars) [c.lap, c.dist] = [1, s.track.length + c.place.s];
      const seen: RaceEvent[] = [];
      const bot = lineDriver(0.93);
      for (let k = 0; k < 8 / DT && me.pit; k++) {
        // One who is no faster stays so.
        if (theirs < 30) s.cars[0].vx = me.vx;
        seen.push(...tickSession(s, bot(s), DT));
      }
      expect(me.pit).toBeNull();
      return seen.filter(e => e.type === 'merge');
    };
    expect(out(null)).toEqual([]);
    expect(out(-120)).toEqual([{ type: 'merge', car: 0 }]);
    expect(out(-700)).toEqual([]);
    // Nor of one who has already gone by.
    expect(out(260, 60)).toEqual([]);
  });
});
