import { describe, expect, it } from 'vitest';
import { BASE, newBody, newFooting, profileTime, scaleSpec, slipFor, stepBody, tyreCurve, WET_GRIP, type Body, type DriveInput, type Footing, type Four } from '../../src/games/grandprix/car';
import { BELT, buildTrack, locate, sampleAt, surfaceAt } from '../../src/games/grandprix/track';
import { createSession, putOnTrack, tickSession, type Session } from '../../src/games/grandprix/race';
import { PLAYER } from '../../src/games/grandprix/teams';
import { loadSettings } from '../../src/games/grandprix/records';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const all = (v: number): Four => [v, v, v, v];
/** Degrees between where the car points and where it goes. */
const angle = (b: Body): number => Math.abs(Math.atan2(b.vy, b.vx) * (180 / Math.PI));

/** Drives a car over an endless flat piece of one ground. */
function drive(from: { v: number; wet?: boolean; ground?: Partial<Footing> }, hands: (t: number) => Partial<DriveInput>, seconds: number): { b: Body; worst: number } {
  const b = newBody();
  b.vx = from.v;
  b.gear = Math.min(6, Math.ceil(Math.abs(from.v) / 14));
  const f = Object.assign(newFooting(), { wet: from.wet ? 1 : 0 }, from.ground);
  const spec = scaleSpec(BASE, 1, from.wet ? WET_GRIP : 1);
  let worst = 0;
  for (let k = 0; k < seconds / DT; k++) {
    stepBody(b, spec, { steer: 0, throttle: 0, brake: 0, boost: false, ...hands(k * DT) }, f, false, DT);
    worst = Math.max(worst, angle(b));
  }
  return { b, worst };
}
const SOAP: Partial<Footing> = { grip: all(0.3), mud: all(1.2), rough: 1 };
const LAWN: Partial<Footing> = { grip: all(0.47), mud: all(3.4), rough: 1 };
const floored = (): Partial<DriveInput> => ({ steer: 1, throttle: 1 });

describe('a tyre', () => {
  it('holds best at its peak and gives way past it, for longer on something loose', () => {
    for (const soft of [0, 1]) {
      expect(tyreCurve(1, soft)).toBeCloseTo(1, 6);
      expect(tyreCurve(0.5, soft)).toBeLessThan(1);
      expect(tyreCurve(4, soft)).toBeLessThan(0.95);
      expect(tyreCurve(slipFor(0.6, soft), soft)).toBeCloseTo(0.6, 6);
    }
    expect(tyreCurve(4, 1)).toBeLessThan(tyreCurve(4, 0));
  });
});

describe('the car on its tyres', () => {
  it('steps out under power, further in the wet, and comes back when the driver lets go', () => {
    const dry = drive({ v: 30 }, floored, 1.5);
    const wet = drive({ v: 30, wet: true }, floored, 1.5);
    expect(dry.worst).toBeGreaterThan(6);
    expect(dry.worst).toBeLessThan(18);
    expect(wet.worst).toBeGreaterThan(dry.worst + 0.5);
    for (const rain of [false, true]) {
      const { b } = drive({ v: 30, wet: rain }, t => (t < 1.5 ? floored() : {}), 3);
      expect(angle(b)).toBeLessThan(2);
      expect(Math.abs(b.r)).toBeLessThan(0.1);
    }
  });

  it('is thrown about by grass, and spun by wet grass if it is not let be', () => {
    expect(drive({ v: 40, ground: LAWN }, floored, 3).worst).toBeGreaterThan(30);
    expect(drive({ v: 30, wet: true, ground: SOAP }, floored, 5).worst).toBeGreaterThan(65);
    // Straight across it, off the pedals, is how to get away with it.
    expect(drive({ v: 40, wet: true, ground: SOAP }, () => ({}), 3).worst).toBeLessThan(6);
  });

  it('is dragged towards the wheels in the mud, and away from them rolling backwards', () => {
    const pulled = (v: number): number => drive({ v, ground: { mud: [0, 3, 0, 3] } }, () => ({}), DT).b.r;
    expect(pulled(45)).toBeGreaterThan(0);
    expect(pulled(-45)).toBeCloseTo(-pulled(45), 6);
  });

  it('steers the other way rolling backwards, with its engine still turning', () => {
    for (const v of [4, 12, 20]) {
      const turn = (way: number): Body => drive({ v: way * v }, () => ({ steer: 1 }), 0.3).b;
      expect(turn(1).r).toBeGreaterThan(0.1);
      expect(turn(-1).r).toBeLessThan(-0.1);
      expect(Number.isFinite(turn(-1).rpm)).toBe(true);
    }
  });

  it('can be driven over wet grass with the help on', () => {
    expect(drive({ v: 40, wet: true, ground: { ...SOAP, help: true } }, floored, 4).worst).toBeLessThan(20);
  });

  it('hardly slows or turns on wet grass', () => {
    const left = (ground: Partial<Footing>, wet: boolean): number => drive({ v: 50, wet, ground }, () => ({ brake: 1 }), 1.5).b.vx;
    expect(left({}, false)).toBeLessThan(22);
    expect(left(LAWN, false)).toBeGreaterThan(left({}, false) + 8);
    expect(left(SOAP, true)).toBeGreaterThan(left(LAWN, false) + 4);
    const turned = (ground: Partial<Footing>): number => {
      const { b } = drive({ v: 40, wet: true, ground }, () => ({ steer: 1 }), 1);
      return Math.abs(Math.atan2(Math.sin(b.a) * b.vx + Math.cos(b.a) * b.vy, Math.cos(b.a) * b.vx - Math.sin(b.a) * b.vy));
    };
    expect(turned(SOAP)).toBeLessThan(turned({}) * 0.5);
  });

  it('is pulled towards the side that is in the grass', () => {
    const half = (right: boolean): number => drive({ v: 45, ground: { grip: right ? [1, 0.47, 1, 0.47] : [0.47, 1, 0.47, 1], mud: right ? [0, 3.4, 0, 3.4] : [3.4, 0, 3.4, 0] } }, () => ({}), 0.8).b.a;
    expect(half(true)).toBeGreaterThan(0.01);
    expect(half(false)).toBeCloseTo(-half(true), 6);
  });

  it('never blows up, whatever the hands do', () => {
    for (const ground of [{}, LAWN, SOAP]) for (let n = 0; n < 6; n++) {
      const { b } = drive({ v: 5 + n * 15, wet: n % 2 === 1, ground }, t => ({ steer: Math.sign(Math.sin(t * (3 + n))), throttle: Math.sin(t * 2.1 + n) > 0 ? 1 : 0, brake: Math.sin(t * 1.3 - n) > 0.4 ? 1 : 0 }), 20);
      for (const v of Object.values(b)) expect(Number.isFinite(v)).toBe(true);
      expect(Math.hypot(b.vx, b.vy)).toBeLessThan(100);
      expect(Math.abs(b.r)).toBeLessThan(6);
    }
  });
});

describe('soil on the tyres', () => {
  const session = (wet: boolean): Session => createSession(buildTrack('estoril', wet), { mode: 'trial', laps: 9, entries: [{ driver: PLAYER, team: 'albion', player: true }], difficulty: 'rookie', seed: 1 });
  it.each([false, true])('comes with the grass, costs grip, and wears off on the road (wet: %s)', wet => {
    const s = session(wet);
    const t = s.track;
    const me = s.cars[0];
    const roll = (metres: number, d: number): void => {
      for (let gone = 0; gone < metres; gone += 40 * DT) {
        putOnTrack(t, me, 200, d);
        me.vx = 40;
        me.vy = me.r = 0;
        tickSession(s, { steer: 0, throttle: 0.3, brake: 0, boost: false }, DT);
      }
    };
    const side = [-1, 1].find(q => surfaceAt(t, 100, q * (t.half + 0.8)) === 'grass')!;
    const [inn, out] = side > 0 ? [0, 1] : [1, 0];
    roll(40, side * (t.half + 0.1));
    expect(me.under[out]).toBe('grass');
    expect(me.under[inn]).toBe('road');
    // Only the wheels that went in are dirty.
    expect(me.soil[out]).toBeGreaterThan(0.9);
    expect(me.soil[inn]).toBe(0);
    roll(60, 0);
    expect(me.soil[out]).toBeGreaterThan(0.4);
    roll(600, 0);
    expect(me.soil[out]).toBeLessThan(0.05);
  });
});

describe('the tyre walls', () => {
  // The four corners of the car as it is drawn: length ahead of the middle, and half as wide.
  const CORNERS = [[2.4, 0.8], [1.74, 1], [-1.84, 1], [-2.41, 0.51]].flatMap(([a, w]) => [[a, w], [a, -w]]);
  it.each([0, 0.3, 0.9, 1.5])('stop the car at the tyres and not at the rail behind them, turned %s into them', turn => {
    const t = buildTrack('monza');
    // Where they stand in a straight row for a while.
    const at = Array.from({ length: t.n }, (_, i) => i).find(i => [0, 5, 10, 15, 20].every(q => t.beltL[(i + q) % t.n] > BELT - 0.01 && Math.abs(t.wallL[(i + q) % t.n] - t.wallL[i]) < 0.1))!;
    const s = createSession(t, { mode: 'trial', laps: 9, entries: [{ driver: PLAYER, team: 'albion', player: true }], difficulty: 'rookie', seed: 1 });
    const c = s.cars[0];
    putOnTrack(t, c, at * 2 + 2, 3.6 - t.wallL[at]);
    c.a -= turn;
    c.vx = 24;
    c.vy = turn < 0.5 ? -8 : 0;
    let hit = false;
    for (let k = 0; k < 90; k++) {
      if (tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT).some(e => e.type === 'hit' && e.wall)) hit = true;
      const i = c.place.i;
      if (t.beltL[i] < BELT - 0.01) break;
      const lean = Math.atan2(t.tz[i], t.tx[i]) - c.a;
      for (const [a, w] of CORNERS) expect(a * Math.sin(lean) + w * Math.cos(lean) - c.place.d).toBeLessThan(t.wallL[i] - BELT + 0.15);
    }
    expect(hit).toBe(true);
  });

  it.each(['hungaroring', 'suzuka', 'montmelo'] as const)('and the nose stays out of a wall that turns in ahead of it: %s', id => {
    const t = buildTrack(id);
    const s = createSession(t, { mode: 'trial', laps: 9, entries: [{ driver: PLAYER, team: 'albion', player: true }], difficulty: 'rookie', seed: 1 });
    const c = s.cars[0];
    const face = (d: number, at: number): number => (d < 0 ? sampleAt(t, t.wallL, at) - sampleAt(t, t.beltL, at) : sampleAt(t, t.wallR, at) - sampleAt(t, t.beltR, at));
    const q = { ...c.place };
    let [runs, deep] = [0, 0];
    for (let i = 0; i < t.n; i += 13) for (const side of [-1, 1]) {
      // Clear of the pits, which have walls of their own.
      const u = i * 2 > t.length / 2 ? i * 2 - t.length : i * 2;
      if (Math.abs(u) < 600) continue;
      putOnTrack(t, c, i * 2, side * (face(side, i * 2) - 3));
      c.a += 0.12 * side;
      c.vx = 34;
      c.vy = 0;
      runs++;
      let most = 0;
      for (let k = 0; k < 80; k++) {
        tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT);
        for (const [a, w] of CORNERS) {
          locate(t, c.x + Math.cos(c.a) * a - Math.sin(c.a) * w, c.z + Math.sin(c.a) * a + Math.cos(c.a) * w, c.place.i, q);
          most = Math.max(most, Math.abs(q.d) - face(q.d, q.s));
        }
      }
      if (most > 0.4) deep++;
    }
    expect(runs).toBeGreaterThan(100);
    expect(deep / runs).toBeLessThan(0.02);
  });
});

describe('the options', () => {
  it('takes over an old save that only knew damage on or off', () => {
    const kept: Record<string, string> = {};
    const store = { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v), removeItem: () => {}, clear: () => {}, key: () => null, length: 0 };
    const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true });
    try {
      for (const [old, now] of [[{ damage: true }, 'damage'], [{ damage: false }, 'none'], [{ damage: true, toll: 'tyres' }, 'tyres'], [{ toll: 'nonsense' }, 'none']] as const) {
        kept['arcade-gp-settings'] = JSON.stringify(old);
        expect(loadSettings().toll).toBe(now);
      }
    } finally {
      if (was) Object.defineProperty(globalThis, 'localStorage', was);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});

/**
 * Laps driven by somebody ordinary: keys only, a sixth of a second behind what
 * they see, no idea of a slide until it is a big one. The tidy test driver
 * hides a car that nobody could hold; this one got lost for minutes in it.
 */
describe('in ordinary hands', () => {
  const LATE = 20;
  const clumsy = (id: 'monza' | 'imola' | 'spa' | 'suzuka', wet: boolean, late = LATE): { lap: number; spins: number } => {
    const t = buildTrack(id, wet);
    const s = createSession(t, { mode: 'quali', laps: 1, entries: [{ driver: PLAYER, team: 'tyrone', player: true }], difficulty: 'rookie', seed: 1 });
    const c = s.cars[0];
    const bot = lineDriver(wet ? 0.85 : 0.95, true);
    const seen: DriveInput[] = Array.from({ length: late }, () => ({ steer: 0, throttle: 1, brake: 0, boost: false }));
    let spins = 0;
    let round = false;
    for (let k = 0; k < 40000 && s.phase !== 'done'; k++) {
      const [slide, spin] = [c.slide, c.spin];
      c.slide = c.spin = 0;
      const q = bot(s);
      [c.slide, c.spin] = [slide, spin];
      const slip = Math.abs(Math.atan2(c.vy, Math.max(3, c.vx)));
      seen.push({ ...q, throttle: q.throttle > 0 && slip < 0.16 ? 1 : 0, brake: q.brake > 0.1 ? 1 : 0 });
      tickSession(s, seen.shift()!, 1 / 120);
      const gone = slip > 1.2 && Math.hypot(c.vx, c.vy) > 5;
      if (gone && !round) spins++;
      round = gone;
    }
    return { lap: s.phase === 'done' ? c.bestLap / profileTime(t, c.profile) : Infinity, spins };
  };

  it.each(['monza', 'imola', 'spa', 'suzuka'] as const)('gets round %s in the dry without a spin', id => {
    const { lap, spins } = clumsy(id, false);
    expect(spins).toBe(0);
    expect(lap).toBeLessThan(1.4);
  });

  it('is a handful in the rain, but can be brought home', () => {
    // One lap in the wet is a matter of luck; six drivers a hair apart are not.
    const laps = [15, 16, 17, 18, 19, 20].map(late => clumsy('imola', true, late));
    expect(laps.reduce((sum, q) => sum + q.spins, 0)).toBeLessThan(5);
    expect(laps.reduce((sum, q) => sum + q.lap, 0) / 6).toBeLessThan(1.45);
  });
});
