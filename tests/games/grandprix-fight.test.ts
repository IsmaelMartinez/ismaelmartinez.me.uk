/** Racing against people: a rival leaves room, reads brake lights, covers a bend once, cracks under pressure and does not let a stop go unanswered. */
import { describe, expect, it } from 'vitest';
import type { DriveInput } from '../../src/games/grandprix/car';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { laneOf, lanePath, pitSide } from '../../src/games/grandprix/pits';
import { createSession, putOnTrack, tickSession, type Racer, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, DS, gapTo, wrap, type Track } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const ALL = Object.keys(CIRCUITS) as CircuitId[];
const EVERYBODY = entriesOf(newCareer());
const laid = new Map<string, Track>();
const lay = (id: CircuitId): Track => laid.get(id) ?? laid.set(id, buildTrack(id)).get(id)!;
const IDLE: DriveInput = { steer: 0, throttle: 0, brake: 0, boost: false };

/** The player and so many others, a minute into a race. */
function race(t: Track, others: number, seed = 3): Session {
  const s = createSession(t, { mode: 'race', laps: 5, entries: [...EVERYBODY.filter(e => e.player), ...EVERYBODY.filter(e => !e.player).slice(0, others)], difficulty: 'pro', seed, toll: 'tyres' });
  s.phase = 'live';
  s.time = 60;
  s.cars.forEach(c => (c.plan = 0));
  return s;
}
/** So many metres past the line, in the third lap. */
function set(s: Session, c: Racer, at: number, d: number, v: number): void {
  const t = s.track;
  putOnTrack(t, c, wrap(at, t.length), d);
  Object.assign(c, { vx: v, gear: 5, lap: 2, dist: t.length * 2 + at });
}

describe('a rival beside the player', () => {
  it('never turns in on them, whatever its own line does, through any bend anywhere', () => {
    let level = 0;
    for (const id of ALL) {
      const t = lay(id);
      for (const q of t.corners.filter(b => b.radius < 160).slice(0, 5)) for (const side of [-1, 1]) {
        const s = race(t, 1);
        const [me, o] = s.cars;
        // Each on their own half, and the player holding theirs to the apex and beyond.
        const mine = side * 1.8;
        const from = q.apex * DS - 130;
        const v = me.profile[q.apex] * 0.85;
        let at = from;
        set(s, me, at, mine, v);
        set(s, o, at, mine - side * 3.4, v);
        let nearest = 99;
        for (let k = 0; k < 170 / v / DT; k++) {
          at += v * DT;
          set(s, me, at, mine, v);
          o.twirl = o.wide = 0;
          tickSession(s, IDLE, DT);
          const gap = gapTo(o.place.s, me.place.s, t.length);
          if (Math.abs(gap) < 4.4) nearest = Math.min(nearest, Math.abs(o.place.d - me.place.d));
        }
        if (nearest < 90) level++;
        expect(nearest, `${id}, bend at ${Math.round(q.apex * DS)}, from ${side}`).toBeGreaterThan(2.2);
      }
    }
    expect(level).toBeGreaterThan(ALL.length * 8);
  }, 60000);
});

describe('a rival who is leant on at the edge of the road', () => {
  it('lets go of it, unless it is in front', () => {
    const after = (by: number): number => {
      const s = race(lay('monza'), 1);
      const [me, o] = s.cars;
      const edge = s.track.half - 1.5;
      let at = 300;
      set(s, o, at + by, edge, 50);
      for (let k = 0; k < 1 / DT; k++) {
        at += 50 * DT;
        set(s, me, at, edge - 2.2, 50);
        tickSession(s, IDLE, DT);
      }
      return gapTo(me.place.s, o.place.s, s.track.length) - by;
    };
    expect(after(-1)).toBeLessThan(-0.7);
    expect(after(3)).toBeGreaterThan(0);
  });
});

describe('a rival behind the player', () => {
  it('drives on past somebody who has stopped beside it, and does not stand there with them', () => {
    for (const id of ['spa', 'monza', 'kyalami'] as const) for (const side of [-1, 1]) {
      const t = lay(id);
      const s = race(t, 1);
      const [me, o] = s.cars;
      // Against the edge of the road, with the player's car standing a little further in.
      const at = 220;
      set(s, o, at + 1.5, side * (t.half - 1.1), 1);
      for (let k = 0; k < 8 / DT; k++) {
        set(s, me, at, side * (t.half - 3.2), 0);
        tickSession(s, { ...IDLE, brake: 1 }, DT);
      }
      expect(gapTo(at, o.place.s, t.length), `${id}, ${side}`).toBeGreaterThan(30);
    }
  });

  it('reads the brake lights of somebody who brakes sooner than it would', () => {
    const t = lay('monza');
    /** How near it gets to a car that brakes from top speed on the straight, middle to middle, and with nowhere to go but behind. */
    const near = (hard: number): number => {
      const s = race(t, 1);
      const [me, o] = s.cars;
      let [at, v] = [300, 70];
      set(s, me, at, 0, v);
      set(s, o, at - 9, 0, v);
      let least = 99;
      for (let k = 0; k < 1.6 / DT; k++) {
        v = Math.max(20, v - hard * DT);
        at += v * DT;
        set(s, me, at, 0, v);
        me.ax = -hard;
        // Held in line: what is asked is what its right foot does.
        o.offset = -t.line[o.place.i];
        o.place.d = 0;
        o.drift = 0;
        tickSession(s, IDLE, DT);
        least = Math.min(least, gapTo(o.place.s, me.place.s, t.length));
      }
      return least;
    };
    expect(near(0)).toBeGreaterThan(5);
    expect(near(20)).toBeGreaterThan(5.4);
  });
});

describe('a rival with the player on its tail', () => {
  /** Corners taken and mistakes made in them, with the player so many metres behind the whole way. */
  const chase = (back: number): { corners: number; errs: number } => {
    let [corners, errs] = [0, 0];
    for (let seed = 1; seed <= 24; seed++) {
      const s = race(lay('kyalami'), 1, seed * 7919);
      const [me, o] = s.cars;
      set(s, o, 200, 0, 40);
      let was = o.corner;
      for (let k = 0; k < 90 / DT; k++) {
        o.pit = null;
        o.boxing = false;
        o.finished = 0;
        set(s, me, o.dist - back - s.track.length * 2, o.place.d, o.vx);
        tickSession(s, IDLE, DT);
        if (o.corner !== was) {
          corners++;
          if (o.wide > 1.4) errs++;
        }
        was = o.corner;
      }
    }
    return { corners, errs };
  };
  it('cracks far more often the longer they stay there, and still not every other corner', () => {
    const [left, hunted] = [chase(60), chase(11)];
    expect(left.corners).toBeGreaterThan(300);
    expect(hunted.errs / hunted.corners).toBeGreaterThan(0.03);
    expect(hunted.errs / hunted.corners).toBeLessThan(0.15);
    expect(left.errs / left.corners).toBeLessThan(0.02);
  }, 60000);

  it('covers the inside of a slow bend with one move, made on the straight, and leaves the outside open', () => {
    let [covered, alone] = [0, 0];
    for (const id of ['monza', 'spa', 'kyalami', 'imola'] as const) for (let seed = 1; seed <= 6; seed++) for (const back of [18, 200]) {
      const t = lay(id);
      const s = race(t, 1, seed * 7919);
      const [me, o] = s.cars;
      const q = t.corners.find(b => b.radius < 110 && Math.abs(t.lineK[wrap(b.apex - 75, t.n)]) < 0.002)!;
      const inside = Math.sign(t.lineK[q.apex]);
      set(s, o, q.apex * DS - 260, t.line[wrap(q.apex - 130, t.n)], o.profile[wrap(q.apex - 130, t.n)]);
      let [moves, was, far] = [0, 0, -99];
      for (let k = 0; k < 9 / DT && gapTo(o.place.i, q.apex, t.n) > 12; k++) {
        o.twirl = o.wide = 0;
        set(s, me, wrap(o.place.s - back, t.length), 0, o.vx + 1);
        tickSession(s, IDLE, DT);
        if (o.guard > was) moves++;
        was = o.guard;
        if (o.guard) far = o.place.d * inside;
      }
      if (back > 100) {
        alone += moves;
        continue;
      }
      expect(moves).toBeLessThanOrEqual(1);
      if (!moves) continue;
      covered++;
      expect(far, `${id} ${seed}`).toBeGreaterThan(1.5);
      // A car's width and more is left on the other side.
      expect(o.place.d * inside, `${id} ${seed}`).toBeLessThan(t.half - 1);
      expect(t.half + o.place.d * inside, `${id} ${seed}`).toBeGreaterThan(3.2);
    }
    expect(covered).toBeGreaterThan(10);
    expect(alone).toBe(0);
  });
});

describe('a stop made out of a fight', () => {
  it('is mostly answered next time round by the car that was in it, and by nobody further off', () => {
    let [answered, others] = [0, 0];
    for (let seed = 1; seed <= 16; seed++) {
      const t = lay('montmelo');
      const s = race(t, 5, seed * 0x9e3779b);
      const [me, near, ...rest] = s.cars;
      const L = laneOf(t);
      const base = t.length + L.off + 5;
      const put = (c: Racer, by: number): void => {
        putOnTrack(t, c, wrap(base + by, t.length), 0);
        Object.assign(c, { lap: 1, dist: base + by, vx: 25, plan: 4 });
      };
      put(me, 0);
      put(near, 30);
      rest.forEach((c, k) => put(c, -900 - k * 40));
      me.boxing = true;
      putOnTrack(t, me, wrap(L.off + 5, t.length), pitSide(t) * lanePath(t, L.off + 5));
      const bot = lineDriver();
      for (let k = 0; k < 40 / DT && !me.pit?.total; k++) tickSession(s, bot(s), DT);
      expect(me.pit?.phase).toBe('stop');
      if (near.plan !== 4) answered++;
      // Nobody but a named rival is announced for it.
      expect(near.answers).toBe(false);
      others += rest.filter(c => c.plan !== 4).length;
    }
    expect(answered).toBeGreaterThan(6);
    expect(others).toBe(0);
  });
});
