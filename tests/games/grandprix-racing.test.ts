/** What makes a race worth running: rivals who err, push and find the player's level, and a boost and a shunt that count for something. */
import { describe, expect, it } from 'vitest';
import { BOOST, newBody, newFooting, stepBody } from '../../src/games/grandprix/car';
import { holds, drivenGap, newForm, nextPace, raised, sane } from '../../src/games/grandprix/form';
import { lanePath, pitSide } from '../../src/games/grandprix/pits';
import { createSession, putOnTrack, revsOf, specFor, tickSession, wonBy, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, CAR_HALF, gapTo, type Track } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const NONE = { steer: 0, throttle: 0, brake: 0, boost: false };
const cache = new Map<string, Track>();
const track = (id: 'kyalami' | 'monza' | 'interlagos' | 'estoril' | 'spa' | 'imola' | 'montmelo', wet = false): Track => {
  const key = `${id}${wet}`;
  if (!cache.has(key)) cache.set(key, buildTrack(id, wet));
  return cache.get(key)!;
};

function race(id: 'kyalami' | 'interlagos' | 'estoril', drive: (s: Session) => typeof NONE, seed: number, pace: number): Session {
  const s = createSession(track(id), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed, pace });
  for (let k = 0; k < 120 * 700 && s.phase !== 'done'; k++) tickSession(s, drive(s), DT);
  expect(s.phase).toBe('done');
  return s;
}

describe('the level of the field', () => {
  it('goes up after an easy win, down after a drubbing, and hardly moves after a close one', () => {
    expect(nextPace('rookie', 0.6, 20, 280)).toBeGreaterThan(0.63);
    expect(nextPace('rookie', 0.6, -25, 280)).toBeLessThan(0.57);
    expect(Math.abs(nextPace('rookie', 0.6, -3, 280) - 0.6)).toBeLessThan(0.005);
    expect(Math.abs(nextPace('rookie', 0.6, 0.5, 280) - 0.6)).toBeLessThan(0.005);
    // They are quicker to catch up with a winner than to wait for somebody left behind.
    expect(nextPace('pro', 0.8, 5, 280) - 0.8).toBeGreaterThan((0.8 - nextPace('pro', 0.8, -9, 280)) * 1.3);
    let p = 0.6;
    for (let k = 0; k < 60; k++) p = nextPace('rookie', p, -90, 280);
    expect(p).toBeGreaterThanOrEqual(0.48);
    expect(sane({ rookie: 'x', pro: 9, ace: NaN })).toEqual({ ...newForm(), pro: 0.95 });
    // A level found before all of them were raised goes up with them.
    expect(raised({ rookie: 0.6, pro: 0.8 })).toEqual({ rookie: 0.65, pro: expect.closeTo(0.85), ace: newForm().ace });
    expect(raised({})).toEqual(newForm());
  });

  it('does not come down for somebody who has beaten their rival, stood on the podium or been thrown off by the rain, and goes up for them all the same', () => {
    const after = (gap: number, place: number, foe: number | null, soaked: boolean, d: 'pro' | 'rookie' = 'pro'): number => nextPace(d, 0.8, gap, 280, holds(d, place, foe, soaked));
    expect(after(-20, 8, 9, false)).toBe(0.8);
    expect(after(-9, 3, null, false)).toBe(0.8);
    expect(after(-9, 2, 1, false)).toBe(0.8);
    expect(after(-60, 16, 2, true)).toBe(0.8);
    expect(after(-20, 8, 7, false)).toBeLessThan(0.78);
    expect(after(-20, 8, null, false)).toBeLessThan(0.78);
    expect(after(8, 1, 5, false)).toBeGreaterThan(0.83);
    // On easy the points are part of it.
    expect(after(-20, 6, 9, false, 'rookie')).toBe(0.8);
    expect(after(-20, 8, 9, false, 'rookie')).toBeLessThan(0.78);
  });

  it('settles so that a tidy driver, who begins by winning as they please, is made to work for it', () => {
    let pace = newForm().rookie;
    const gaps: number[] = [];
    (['kyalami', 'interlagos', 'estoril', 'kyalami', 'interlagos'] as const).forEach((id, k) => {
      const s = race(id, lineDriver(0.92, true), k + 1, pace);
      gaps.push(wonBy(s));
      pace = nextPace('rookie', pace, drivenGap(wonBy(s), s.time, false), s.time);
    });
    expect(pace).toBeGreaterThan(0.68);
    expect(Math.abs(gaps[3]) + Math.abs(gaps[4])).toBeLessThan(18);
  }, 60000);
});

describe('the rivals', () => {
  it('make mistakes, more of them in the rain, and use what they have to pass', () => {
    const run = (id: 'monza', wet: boolean): { wide: number; pushed: number; passed: number } => {
      let [wide, pushed] = [0, 0];
      let passed = 0;
      for (const seed of [1, 2, 3]) {
        const s = createSession(track(id, wet), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed, demo: true });
        const was = s.cars.map(() => [0, false] as [number, boolean]);
        let order = s.cars.map(c => c.position);
        for (let k = 0; k < 120 * 330; k++) {
          tickSession(s, NONE, DT);
          s.cars.forEach((c, q) => {
            if (c.wide > was[q][0]) wide++;
            if (c.boosting && !was[q][1]) pushed++;
            was[q] = [c.wide, c.boosting];
          });
          if (k % 240) continue;
          // Places that change hands on the road once the start has sorted itself out.
          const now = s.cars.map(c => c.position);
          if (s.time > 30) passed += now.filter((p, q) => p < order[q]).length;
          order = now;
        }
      }
      return { wide, pushed, passed };
    };
    const dry = run('monza', false);
    const wet = run('monza', true);
    expect(dry.wide).toBeGreaterThan(3);
    expect(dry.wide).toBeLessThan(60);
    expect(wet.wide).toBeGreaterThan(dry.wide);
    expect(dry.pushed).toBeGreaterThan(10);
    expect(dry.passed).toBeGreaterThan(60);
    expect(wet.passed).toBeGreaterThan(60);
  }, 60000);
});

describe('pushing and shoving', () => {
  it('makes a bar of boost worth a pass', () => {
    const time = (boost: number): number => {
      const c = newBody();
      const f = newFooting();
      c.vx = 45;
      c.gear = 3;
      let [x, at] = [0, 0];
      for (; x < 800; at += DT) {
        f.boost = boost && at < 1 / BOOST.burn ? 1 : 0;
        stepBody(c, specFor('verdant', false), { ...NONE, throttle: 1 }, f, false, DT);
        x += c.vx * DT;
      }
      return at;
    };
    const saved = time(0) - time(1);
    expect(saved).toBeGreaterThan(0.6);
    expect(saved).toBeLessThan(1.4);
  });

  it('costs the one who runs into the back of somebody', () => {
    const s = createSession(track('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()).slice(-2), difficulty: 'rookie', seed: 1 });
    s.phase = 'live';
    s.time = 20;
    const me = s.cars[s.player];
    const other = s.cars[1 - s.player];
    putOnTrack(s.track, me, 300, 0.4);
    putOnTrack(s.track, other, 304.6, 0);
    me.vx = 66;
    other.vx = 52;
    me.gear = other.gear = 5;
    me.boost = 1;
    const seen: RaceEvent[] = [];
    for (let k = 0; k < 30; k++) seen.push(...tickSession(s, NONE, DT));
    expect(seen.some(e => e.type === 'hit')).toBe(true);
    expect(me.vx).toBeLessThan(other.vx);
    expect(me.daze).toBeGreaterThan(0.5);
    expect(me.boost).toBeLessThan(0.7);
  });
});

describe('the start', () => {
  /** The revs held one way until the lights go, then flat out: how far the car has come in three seconds. */
  const away = (hold: (revs: number) => boolean): { grade: string; far: number; boost: number } => {
    const s = createSession(track('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 5 });
    const me = s.cars[s.player];
    const from = me.dist;
    let grade = '';
    for (let k = 0; k < 4000 && s.time < 3; k++) for (const e of tickSession(s, { ...NONE, throttle: s.phase === 'live' || hold(revsOf(me)) ? 1 : 0 }, DT)) if (e.type === 'launch') grade = e.grade;
    expect(s.time).toBeGreaterThanOrEqual(3);
    return { grade, far: me.dist - from, boost: me.boost };
  };

  it('has the throttle down on the grid while it is held, which is what the engine is heard by', () => {
    const s = createSession(track('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 5 });
    for (const throttle of [1, 0]) {
      for (let k = 0; k < 60; k++) tickSession(s, { ...NONE, throttle }, DT);
      expect(s.phase).toBe('grid');
      expect(s.cars[s.player].throttle).toBe(throttle);
    }
  });

  it('is worse with the revs too low or too high, by a car or two and not by the race', () => {
    const good = away(r => r < 0.67);
    const slow = away(() => false);
    const wild = away(() => true);
    expect([good.grade, slow.grade, wild.grade]).toEqual(['perfect', 'slow', 'wild']);
    for (const bad of [slow, wild]) {
      expect(good.far - bad.far).toBeGreaterThan(3);
      expect(good.far - bad.far).toBeLessThan(12);
      expect(good.boost).toBeGreaterThan(bad.boost);
    }
  });

  it('can be got right by tapping a key a fifth of a second late', () => {
    let right = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = createSession(track('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed });
      const seen: number[] = Array(21 + (seed % 7)).fill(0);
      let on = false;
      for (let k = 0; k < 120 * 9 && s.phase === 'grid'; k++) {
        seen.push(revsOf(s.cars[s.player]));
        const r = seen.shift()!;
        on = r > 0.72 ? false : r < 0.62 || on;
        if (tickSession(s, { ...NONE, throttle: on ? 1 : 0 }, DT).some(e => e.type === 'launch' && e.grade === 'perfect')) right++;
      }
    }
    expect(right).toBeGreaterThan(24);
  });
});

describe('a car in the way', () => {
  it.each(['monza', 'imola'] as const)('is seen in time and driven round, wherever it has stopped: %s', id => {
    const t = track(id);
    let struck = 0;
    for (let q = 0; q < 12; q++) {
      const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', seed: q + 1 });
      s.phase = 'live';
      s.time = 20;
      const me = s.cars[s.player];
      const at = ((q + 0.5) * t.length) / 12;
      putOnTrack(t, me, at, t.line[Math.round(at / 2) % t.n] + ((q % 5) - 2));
      s.cars.forEach((c, k) => {
        if (k === s.player) return;
        const back = (at - 260 - (k % 15) * 22 + t.length) % t.length;
        putOnTrack(t, c, back, t.line[Math.floor(back / 2) % t.n]);
        c.vx = c.profile[c.place.i] * 0.95;
        c.offset = 0;
        c.gear = 5;
      });
      const by = new Set<number>();
      for (let k = 0; k < 120 * 8; k++) {
        me.vx = me.vy = 0;
        for (const e of tickSession(s, { ...NONE, brake: 1 }, DT)) if (e.type === 'hit' && e.other !== undefined && e.force > 0.3) by.add(e.other);
      }
      struck += by.size;
    }
    // Fifteen cars go by twelve times over. One in fifteen used to run into it, and hard.
    expect(struck).toBeLessThan(5);
  });

  it('spins one way and does not change its mind', () => {
    const t = track('monza');
    for (let q = 0; q < 24; q++) {
      const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()).slice(-2), difficulty: 'pro', seed: 1 });
      s.phase = 'live';
      s.time = 20;
      const c = s.cars[1 - s.player];
      putOnTrack(t, s.cars[s.player], 10, 0);
      putOnTrack(t, c, 60 + (q * t.length) / 24, 0);
      c.vx = 30;
      c.twirl = 1.9;
      let was = c.a;
      for (let k = 0; k < 230; k++) {
        tickSession(s, NONE, DT);
        expect(Math.abs(Math.atan2(Math.sin(c.a - was), Math.cos(c.a - was)))).toBeLessThan(0.12);
        was = c.a;
      }
    }
  });
});

describe('wheel to wheel', () => {
  const beside = (vy: number, steer = 0.12): { s: Session; hits: number; hard: number } => {
    const s = createSession(track('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()).slice(-2), difficulty: 'rookie', seed: 1, toll: 'damage' });
    s.phase = 'live';
    s.time = 20;
    const me = s.cars[s.player];
    const other = s.cars[1 - s.player];
    // Against the edge of the road, where the other one has nowhere left to go: in the middle of it they would simply make room.
    const edge = -(s.track.half - CAR_HALF);
    putOnTrack(s.track, me, 300, edge + 2.1);
    putOnTrack(s.track, other, 300, edge);
    me.vx = other.vx = 60;
    me.gear = other.gear = 5;
    me.vy = -vy;
    let [hits, hard] = [0, 0];
    for (let k = 0; k < 120; k++) {
      // Leant on for a whole second.
      other.vx = me.vx;
      other.place.s = me.place.s;
      for (const e of tickSession(s, { ...NONE, throttle: 1, steer: -steer }, DT)) if (e.type === 'hit') [hits, hard] = [hits + 1, Math.max(hard, e.force)];
    }
    return { s, hits, hard };
  };
  it('rubbing leaves no mark, and a real swipe does', () => {
    const soft = beside(0);
    expect(soft.hits).toBeGreaterThan(0);
    expect(soft.hard).toBeLessThan(0.45);
    expect(Math.min(...Object.values(soft.s.cars[soft.s.player].health.parts))).toBeGreaterThan(0.9);
    // Not even kept up for a second with the wheel hard over, which used to take a wheel half off.
    const push = beside(0, 0.7);
    expect(Math.min(...Object.values(push.s.cars[push.s.player].health.parts))).toBeGreaterThan(0.75);
    const hard = beside(9);
    expect(hard.hard).toBeGreaterThan(0.6);
    expect(Math.min(...Object.values(hard.s.cars[hard.s.player].health.parts))).toBeLessThan(0.9);
  });
});

describe('the wrong way and the flag', () => {
  it('turns a lost driver round, moving or not', () => {
    const s = createSession(track('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()).slice(-1), difficulty: 'rookie', seed: 1 });
    s.phase = 'live';
    const me = s.cars[s.player];
    putOnTrack(s.track, me, 600, 0);
    me.a += Math.PI;
    let back = false;
    for (let k = 0; k < 120 * 4 && !back; k++) back = tickSession(s, { ...NONE, throttle: 1 }, DT).some(e => e.type === 'reset');
    expect(back).toBe(true);
    expect(Math.cos(me.a - Math.atan2(s.track.tz[me.place.i], s.track.tx[me.place.i]))).toBeGreaterThan(0.99);
  });

  it('gets a car out of the pit lane that has turned round in it, but not one that waits there', () => {
    const waits = (turned: number): boolean => {
      const s = createSession(track('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()).slice(-1), difficulty: 'rookie', seed: 1 });
      s.phase = 'live';
      const me = s.cars[s.player];
      let back = false;
      for (let k = 0; k < 120 * 3 && !back; k++) {
        // Held where it is, as by the car in front.
        putOnTrack(s.track, me, s.track.length - 60, pitSide(s.track) * lanePath(s.track, -60));
        me.a += turned;
        me.pit = { phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false };
        me.vx = me.vy = 0;
        back = tickSession(s, { ...NONE, throttle: 1 }, DT).some(e => e.type === 'reset');
      }
      return back;
    };
    expect(waits(Math.PI)).toBe(true);
    expect(waits(0)).toBe(false);
  });

  it('takes the car over at the line without a jerk', () => {
    const s = createSession(track('monza'), { mode: 'race', laps: 1, entries: entriesOf(newCareer()).slice(-1), difficulty: 'rookie', seed: 1 });
    s.phase = 'live';
    const me = s.cars[s.player];
    putOnTrack(s.track, me, s.track.length - 5, 2);
    me.dist = s.track.length - 5;
    me.lap = 0;
    me.vx = 60;
    me.gear = 5;
    me.a += 0.2;
    let was = me.a;
    for (let k = 0; k < 200; k++) {
      tickSession(s, NONE, DT);
      expect(Math.abs(me.a - was)).toBeLessThan(0.02);
      was = me.a;
    }
    expect(me.finished).toBeGreaterThan(0);
    expect(Math.abs(gapTo(me.place.s, 0, s.track.length))).toBeGreaterThan(10);
  });
});

describe('a player who has stopped beside a rival', () => {
  it('does not keep them there', () => {
    for (const side of [1, -1]) {
      const s = createSession(track('spa'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()).slice(-2), difficulty: 'pro', seed: 5 });
      s.phase = 'live';
      const t = s.track;
      const me = s.cars[s.player];
      const o = s.cars[1 - s.player];
      const edge = side * (t.half - 1.1);
      putOnTrack(t, me, 222, edge - side * 2.05);
      putOnTrack(t, o, 222.5, edge);
      for (const c of s.cars) Object.assign(c, { dist: c.place.s, lap: 0, vx: 0 });
      for (let k = 0; k < 6 / DT; k++) tickSession(s, { ...NONE, brake: 1 }, DT);
      expect(gapTo(me.place.s, o.place.s, t.length), `on side ${side}`).toBeGreaterThan(30);
    }
  });
});

describe('what a race leaves behind for the collector', () => {
  it('is little, with the whole field on the road and all the help there is', () => {
    const s = createSession(track('montmelo'), { mode: 'race', laps: 30, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 4, toll: 'damage', autoBrake: true, steady: true });
    const t = s.track;
    const me = s.cars[s.player];
    const [on, left, right] = [NONE, { ...NONE, steer: -0.05 }, { ...NONE, steer: 0.05 }].map(q => ({ ...q, throttle: 1 }));
    const drive = (steps: number): void => {
      for (let k = 0; k < steps; k++) {
        const off = t.line[(me.place.i + 12) % t.n] - me.place.d;
        tickSession(s, off > 0.7 ? right : off < -0.7 ? left : on, DT);
      }
    };
    // Compiled by then, which takes longer than anything it does.
    drive(120 * 100);
    const weighed: number[] = [];
    for (let k = 0; k < 120; k++) {
      const before = process.memoryUsage().heapUsed;
      drive(20);
      const more = (process.memoryUsage().heapUsed - before) / 10 / 1024;
      // Less than nothing where the collector came by in the middle of it.
      if (more > 0) weighed.push(more);
    }
    // Kilobytes in a picture, which is two steps: it was sixty-six here, and is about forty-six, since every step made its lists, its functions and a new set of pedals. Outside these tests, where the modules are one, half of forty-seven is left.
    expect(weighed.sort((a, b) => a - b)[weighed.length >> 1]).toBeLessThan(57);
  });
});
