/** What makes a race worth running: rivals who err, push and find the player's level, and a boost and a shunt that count for something. */
import { describe, expect, it } from 'vitest';
import { BOOST, newBody, newFooting, stepBody } from '../../src/games/grandprix/car';
import { newForm, nextPace, sane } from '../../src/games/grandprix/form';
import { createSession, putOnTrack, specFor, tickSession, wonBy, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, type Track } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const NONE = { steer: 0, throttle: 0, brake: 0, boost: false };
const cache = new Map<string, Track>();
const track = (id: 'kyalami' | 'monza' | 'interlagos' | 'estoril' | 'spa', wet = false): Track => {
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
    let p = 0.6;
    for (let k = 0; k < 60; k++) p = nextPace('rookie', p, -90, 280);
    expect(p).toBeGreaterThanOrEqual(0.44);
    expect(sane({ rookie: 'x', pro: 9, ace: NaN })).toEqual({ ...newForm(), pro: 0.9 });
  });

  it('settles so that a tidy driver, who begins by winning as they please, is made to work for it', () => {
    let pace = newForm().rookie;
    const gaps: number[] = [];
    (['kyalami', 'interlagos', 'estoril', 'kyalami', 'interlagos'] as const).forEach((id, k) => {
      const s = race(id, lineDriver(0.92, true), k + 1, pace);
      gaps.push(wonBy(s));
      pace = nextPace('rookie', pace, wonBy(s), s.time);
    });
    expect(pace).toBeGreaterThan(0.68);
    expect(Math.abs(gaps[3]) + Math.abs(gaps[4])).toBeLessThan(18);
  }, 60000);
});

describe('the rivals', () => {
  it('make mistakes, more of them in the rain, and use what they have to pass', () => {
    const run = (id: 'monza', wet: boolean): { wide: number; pushed: number; lead: Set<number> } => {
      let [wide, pushed] = [0, 0];
      const lead = new Set<number>();
      for (const seed of [1, 2, 3]) {
        const s = createSession(track(id, wet), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed, demo: true });
        const was = s.cars.map(() => [0, false] as [number, boolean]);
        for (let k = 0; k < 120 * 330; k++) {
          tickSession(s, NONE, DT);
          s.cars.forEach((c, q) => {
            if (c.wide > was[q][0]) wide++;
            if (c.boosting && !was[q][1]) pushed++;
            was[q] = [c.wide, c.boosting];
          });
        }
        lead.add(s.cars.findIndex(c => c.position === 1));
      }
      return { wide, pushed, lead };
    };
    const dry = run('monza', false);
    const wet = run('monza', true);
    expect(dry.wide).toBeGreaterThan(3);
    expect(dry.wide).toBeLessThan(60);
    expect(wet.wide).toBeGreaterThan(dry.wide);
    expect(dry.pushed).toBeGreaterThan(10);
    expect(new Set([...dry.lead, ...wet.lead]).size).toBeGreaterThan(1);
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
