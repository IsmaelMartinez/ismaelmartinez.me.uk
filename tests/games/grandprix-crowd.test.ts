/** The people in the stands: that no two of them do the same, that they answer to what goes on, that nobody jumps from one pose into another without a movement between, and that their sheet and the game agree. */
import { appendFileSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { aloft, fly, homeOf, MOST, nothingYet, torches, WAVED } from '../../src/games/grandprix/gl/aloft';
import { ACTS, BLOCK, clubAt, draw, EXTRA, HOTS, NEAR, POSE, SHEET, SHOCK, TEAMS_CHEERED } from '../../src/games/grandprix/gl/crowd';
import { createMood, isHome, seatsOf, silence, uproarOf, type Mood } from '../../src/games/grandprix/gl/mood';
import { Soup, type V3 } from '../../src/games/grandprix/gl/build';
import { AISLE, BANK, PITCH, sat, seating, STEPS, TALL } from '../../src/games/grandprix/gl/seats';
import { CIRCUITS, SEASON } from '../../src/games/grandprix/circuits';
import source from '../../src/games/grandprix/gl/materials.ts?raw';
import aloftSource from '../../src/games/grandprix/gl/aloft.ts?raw';
import type { Racer } from '../../src/games/grandprix/race';

/** Figures of a run, written beside each other where somebody has asked for them: a passing test says nothing. */
const note = (what: string, figures: object): void => {
  if (process.env.NOTES) appendFileSync(process.env.NOTES, `${what} ${JSON.stringify(figures)}\n`);
};

// The shader's own lines, run here: plain numbers all of them, but for what comes back.
const words = ACTS.replace(/\bfloat (\w+)\(([^)]*)\)/g, (_, name: string, of: string) => `function ${name}(${of.replace(/float /g, '')})`)
  .replace(/\bvec4 acts\(([^)]*)\)/, (_, of: string) => `function acts(${of.replace(/float /g, '')})`)
  .replace(/return vec4\(([^;]*)\);/, 'return [$1];').replace(/\bfloat /g, 'let ');
type Did = [pose: number, lean: number, lift: number, arms: number];
const acts = new Function('clock', '...of', `
  const { floor, min, max, sin, abs } = Math, step = (a, v) => (v < a ? 0 : 1);
  ${words} return acts(...of);`) as (clock: number, ...of: number[]) => Did;

const luck = (a: number, b: number): number => {
  const v = Math.sin(a * 91.7 + b * 47.3) * 24634.6345;
  return v - Math.floor(v);
};
interface Scene { heat?: number; feast?: number; way?: number; gone?: number; calm?: number; join?: number; jolt?: number; since?: number }
/** Twenty to a row and a block to every eight rows, as in a stand. */
const WIDE = 20;
const FULL = WIDE * BLOCK;
/** What seat `k` does at `t`; four in a row belong together, and so does a block. */
const does = (k: number, t: number, { heat = 0, feast = 0, way = 0, gone = -1, calm = 0, join = 0, jolt = 0, since = 0 }: Scene = {}): Did => {
  const block = Math.floor(k / FULL);
  const off = Math.hypot(((k % WIDE) - 9.5) * 0.52, ((Math.floor(k / WIDE) % BLOCK) - 3.5) * 0.8);
  return acts(t, 0.09 + 0.15 * feast, heat, way, feast, gone, join, jolt, since, luck(k, 1), luck(k, 2), luck(k, 3), luck(k, 4), luck(k >> 2, 5), luck(k >> 2, 6), luck(block, 7), luck(block, 8), off, calm);
};
const seats = Array.from({ length: 480 }, (_, k) => k);
const stands = (p: number): boolean => p > 9;
const share = (t: number, o: Scene, is: (p: number) => boolean): number => seats.filter(k => is(does(k, t, o)[0])).length / seats.length;

describe('the people in a stand', () => {
  it('never all do the same: seldom two in a row, and never the same thing for long', () => {
    for (const o of [{}, { heat: 0.4 }, { feast: 1 }]) for (const t of [3, 50, 411.3]) {
      const now = seats.map(k => does(k, t, o)[0]);
      expect(new Set(now).size).toBeGreaterThan(o.feast ? 7 : 6);
      // The commonest of all poses is still only what a few of them do.
      expect(Math.max(...[...new Set(now)].map(p => now.filter(q => q === p).length)) / seats.length).toBeLessThan(0.42);
      expect(seats.slice(1).filter(k => now[k] === now[k - 1]).length / seats.length).toBeLessThan(0.36);
      // A minute later it is another picture altogether.
      const then = seats.map(k => does(k, t + 60, o)[0]);
      expect(seats.filter(k => then[k] !== now[k]).length / seats.length).toBeGreaterThan(0.55);
    }
    // Nobody goes through the same round again and again: what one does in a quarter of an hour, from one half minute to the next.
    const day = (k: number): string => Array.from({ length: 30 }, (_, n) => does(k, n * 30, {})[0]).join();
    const days = seats.slice(0, 60).map(day);
    expect(new Set(days).size).toBe(60);
    for (const d of days) expect(new Set(d.split(',')).size).toBeGreaterThan(4);
  });

  it('get up for a car, some for less than others, watch it go by, and sit down again', () => {
    const up = [0, 0.15, 0.3, 0.45, 0.6, 0.8].map(heat => share(20, { heat, way: 0.9 }, stands));
    expect(up[0]).toBeLessThan(0.15);
    for (let k = 1; k < up.length; k++) expect(up[k]).toBeGreaterThan(up[k - 1]);
    expect(up[3]).toBeGreaterThan(0.3);
    expect(up[3]).toBeLessThan(0.75);
    expect(up[5]).toBeGreaterThan(0.85);
    // Right in front of it they cheer as well as look: a quarter have their arms up, and no more than half only turn their heads.
    const [cheers, looks] = [[] as number[], [] as number[]];
    for (let t = 20; t < 140; t += 7.3) for (const [is, into] of [[(p: number) => p >= POSE.up && p <= POSE.standOwn, cheers], [(p: number) => p === POSE.standLeft || p === POSE.standRight, looks]] as const) into.push(share(t, { heat: 0.85, way: 0.6 }, is));
    const mean = (v: number[]): number => v.reduce((q, w) => q + w, 0) / v.length;
    note('as it goes by', { cheers: mean(cheers), looks: mean(looks) });
    expect(mean(cheers)).toBeGreaterThan(0.22);
    expect(mean(looks)).toBeLessThan(0.55);
    expect(mean(looks)).toBeGreaterThan(0.2);
    const to = (p: number): number => (p === POSE.left || p === POSE.standLeft ? -1 : p === POSE.right || p === POSE.standRight ? 1 : 0);
    for (const way of [-0.9, 0.9]) {
      const turned = seats.map(k => to(does(k, 20, { heat: 0.3, way })[0]));
      expect(turned.filter(q => q === Math.sign(way)).length / seats.length).toBeGreaterThan(0.55);
      expect(turned.filter(q => q === -Math.sign(way)).length / seats.length).toBeLessThan(0.05);
    }
  });

  it('are on their feet at the flag, and every one of them in a way of their own', () => {
    for (const t of [10, 33, 70]) {
      // But for a block here and there that has sat down for a moment.
      expect(share(t, { feast: 1, heat: 0.3 }, stands)).toBeGreaterThan(0.6);
      expect(share(t, { feast: 1, heat: 0.3, jolt: SHOCK.roar, since: 1 }, stands)).toBeGreaterThan(0.95);
      const high = share(t, { feast: 1, heat: 0.3 }, p => p >= POSE.half && p <= POSE.standOwn);
      expect(high).toBeGreaterThan(0.25);
      expect(high).toBeLessThan(0.8);
    }
    // Some clap, a block here and a block there.
    const claps = Array.from({ length: 20 }, (_, n) => share(10 + n * 7, { feast: 1 }, p => p === POSE.standOpen || p === POSE.standShut));
    expect(claps.reduce((a, b) => a + b, 0) / 20).toBeGreaterThan(0.035);
  });

  it('go from one thing to the next by way of what lies between: from the seat by getting up, and with arms that are half way first', () => {
    const low = new Set<number>([POSE.stand, POSE.standLeft, POSE.standRight, POSE.standOpen, POSE.standShut]);
    const high = new Set<number>([POSE.up, POSE.upLeft, POSE.upRight]);
    let [sat, leapt, all] = [0, 0, 0];
    for (const k of seats.slice(0, 120)) {
      let was = does(k, 100, {})[0];
      // A car that comes and goes, and a feast after it, sixty pictures a second.
      for (let n = 1; n < 1800; n++) {
        const t = 100 + n / 60;
        const heat = 0.8 * Math.max(0, 1 - Math.abs(n / 60 - 8) / 4);
        const [p] = does(k, t, { heat, way: Math.sign(n / 60 - 8), feast: Math.min(1, Math.max(0, (n / 60 - 15) / 4)), ...(n > 1500 ? { jolt: SHOCK.roar, since: n / 60 - 25 } : n > 180 && n < 480 ? { jolt: SHOCK.gasp, since: n / 60 - 3 } : {}) });
        if (p !== was) {
          all++;
          if (stands(p) !== stands(was) && p !== POSE.rise && was !== POSE.rise) sat++;
          if ((low.has(p) && high.has(was)) || (low.has(was) && high.has(p))) leapt++;
        }
        was = p;
      }
    }
    note('from the seat, and arms', { sat: sat / all, leapt: leapt / all });
    expect(all).toBeGreaterThan(1500);
    expect(sat / all).toBeLessThan(0.005);
    expect(leapt / all).toBeLessThan(0.025);
  });

  const armsUp = (p: number): boolean => p >= POSE.up && p <= POSE.standOwn;
  const mean = (a: number[]): number => a.reduce((q, v) => q + v, 0) / a.length;
  const spread = (a: number[]): number => Math.sqrt(mean(a.map(v => (v - mean(a)) ** 2)));
  /** The share of a block with their arms up. */
  const shareOf = (block: number, t: number, o: Scene): number => mean(Array.from({ length: FULL }, (_, k) => Number(armsUp(does(block * FULL + k, t, o)[0]))));
  it('make shapes: at a feast one block jumps while the next one rests, and none of them does the same thing for long', () => {
    const blocks = Array.from({ length: 24 }, (_, k) => k);
    for (const t of [20, 47, 93]) expect(spread(blocks.map(b => shareOf(b, t, { feast: 1 })))).toBeGreaterThan(0.12);
    const ranges = blocks.map(b => {
      const minute = Array.from({ length: 60 }, (_, n) => shareOf(b, 20 + n, { feast: 1 }));
      return Math.max(...minute) - Math.min(...minute);
    });
    expect(mean(ranges)).toBeGreaterThan(0.4);
    // Without anything to shout about there is one here and there that sings, and no more.
    for (const t of [20, 47, 93]) expect(blocks.filter(b => shareOf(b, t, {}) > 0.15).length).toBeLessThan(4);
  });

  it('change what they do no oftener than one can follow, though a feast has them jump', () => {
    const often = (o: Scene): number => {
      let all = 0;
      for (let k = 0; k < 480; k += 3) {
        let was = -1;
        for (let n = 0; n < 900; n++) {
          const [p] = does(k, 30 + n / 60, o);
          if (was >= 0 && p !== was) all++;
          was = p;
        }
      }
      return all / 160 / 15;
    };
    const seen = { race: often({}), near: often({ heat: 0.6 }), feast: often({ feast: 1 }) };
    note('changes a second', seen);
    expect(seen.race).toBeLessThan(0.8);
    expect(seen.near).toBeLessThan(1.5);
    expect(seen.feast).toBeLessThan(1.5);
    // And some of them leave the ground, and come down into their knees.
    const lifts = seats.flatMap(k => Array.from({ length: 40 }, (_, n) => does(k, 30 + n / 10, { feast: 1 })[2]));
    expect(Math.max(...lifts)).toBeGreaterThan(0.15);
    expect(Math.max(...lifts)).toBeLessThan(0.25);
    expect(Math.min(...lifts)).toBeLessThan(-0.03);
  });

  it('start at things: a roar has all their arms up within a second, a fright has them stand still with their hands to their heads', () => {
    const o = { feast: 0.5, heat: 0.2 };
    const at = (jolt: number, since: number): number[] => seats.map(k => does(k, 80 + since, { ...o, jolt, since })[0]);
    const part = (now: number[], is: (p: number) => boolean): number => now.filter(is).length / now.length;
    expect(part(at(SHOCK.roar, 0.9), armsUp)).toBeGreaterThan(0.75);
    expect(part(at(SHOCK.roar, 0.9), armsUp)).toBeLessThan(0.98);
    const held = (p: number): boolean => p === EXTRA.despair || p === EXTRA.woe;
    expect(part(at(SHOCK.gasp, 1), held)).toBeGreaterThan(0.25);
    expect(part(at(SHOCK.gasp, 1), armsUp)).toBeLessThan(0.1);
    expect(part(at(SHOCK.gasp, 4), held)).toBe(0);
    // Nobody moves for that second.
    const [one, two] = [at(SHOCK.gasp, 0.8), at(SHOCK.gasp, 1.3)];
    expect(part(one.map((p, k) => Number(p !== two[k])), Boolean)).toBeLessThan(0.15);
    expect(part(at(SHOCK.applause, 1.5), p => [POSE.open, POSE.shut, POSE.standOpen, POSE.standShut].includes(p as 4))).toBeGreaterThan(0.6);
  });

  it('are in the same blocks for the card as for whoever hung the flags over a club', () => {
    // The dice of the card, to the letter, since they are written twice.
    expect(source).toContain('vec4 draw(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xxyz + q.yzzx) * q.zyxy); }');
    const f = (v: number): number => v - Math.floor(v);
    const q = [3.7 * 0.1031, 21.4 * 0.103, 3.7 * 0.0973].map(f);
    const d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33);
    const [x, y, z] = q.map(v => v + d);
    draw(3.7, 21.4).forEach((v, k) => expect(v).toBeCloseTo(f([(x + y) * z, (x + z) * y, (y + z) * x, (z + x) * y][k]), 9));
    const clubs = Array.from({ length: 600 }, (_, k) => clubAt((k % 30) * AISLE, Math.floor(k / 30) * BLOCK));
    const some = clubs.filter(c => c >= 0);
    expect(some.length / clubs.length).toBeGreaterThan(0.1);
    expect(some.length / clubs.length).toBeLessThan(0.28);
    expect(new Set(some).size).toBe(TEAMS_CHEERED);
  });

  it('hold their hands still where those could only twinkle', () => {
    for (const k of seats) for (const o of [{ heat: 0.5 }, { feast: 1 }]) {
      const now = Array.from({ length: 12 }, (_, n) => does(k, 40 + n / 12, { ...o, calm: 1 }));
      expect(now.some(p => p[0] === POSE.open || p[0] === POSE.standOpen)).toBe(false);
      expect(now.every(p => p[2] <= 0)).toBe(true);
    }
  });

  it('pass a wave along: up as it comes by, down again after it, and fewer of them the further it has come', () => {
    const at = (gone: number, join: number): number => share(30, { gone, join }, p => p === POSE.up);
    expect(at(-1, 1)).toBeLessThan(0.02);
    expect(at(4, 1)).toBeGreaterThan(0.85);
    expect(at(4, 0.4)).toBeLessThan(0.5);
    expect(at(12, 1)).toBeLessThan(0.02);
  });
});

/** A field of eight, `at` metres into the race, all the way down one straight. */
const field = (at: number, v = 60, more: Partial<Racer> = {}): Racer[] => Array.from({ length: 8 }, (_, k) => ({ x: at - k * 20, z: 0, a: 0, vx: v, dist: at - k * 20, lap: 0, finished: 0, position: k + 1, ...more }) as unknown as Racer);
const run = (m: Mood, seconds: number, cars: (t: number) => Racer[], eye = { x: 0, z: 0 }, feast = 0, laps = 3): void => {
  for (let n = 0; n < seconds * 30; n++) m.update(cars(n / 30), 0, 1 / 30, eye, laps, feast);
};

describe('what a strip of seats says of itself', () => {
  it('is read back to the letter, though between the corners it arrives a hair over or under: a row in the sun is never in the dark for a dot', () => {
    const told = new Function('vRow', `const { floor, abs } = Math; return ${/float told = (.*?);/.exec(source)![1]};`) as (row: { y: number }) => number;
    for (const base of [0, BANK]) for (const full of [0, 0.31, 0.8, 1]) for (const dim of [0, 0.25, 0.6, 1]) for (const off of [-4e-3, -3e-5, 0, 3e-5, 4e-3]) for (const way of [1, -1]) {
      const [says, is] = [base + sat(full, dim), told({ y: way * (base + sat(full, dim) + off) })];
      expect([Math.floor(is), is % 1]).toEqual([Math.floor(says), says % 1]);
    }
    expect(told({ y: STEPS - 1e-3 })).toBe(STEPS);
  });
});

describe('how much goes on', () => {
  it('is most at the go, at the flag and on the podium, and little in the middle of a race', () => {
    const m = createMood();
    run(m, 8, () => field(-10, 0));
    const grid = m.mood.value.x;
    run(m, 3, t => field(5 + t * 40, 40));
    const go = m.mood.value.x;
    run(m, 60, t => field(2000 + t * 60));
    const race = m.mood.value.x;
    expect(go).toBeGreaterThan(grid + 0.1);
    expect(grid).toBeGreaterThan(race + 0.1);
    expect(m.mood.value.y).toBeLessThan(0.01);
    run(m, 6, t => field(9000 + t * 60, 60, { lap: 2 }));
    expect(m.mood.value.x).toBeGreaterThan(race + 0.05);
    run(m, 6, t => field(9500 + t * 60, 60, { lap: 3, finished: 200 }));
    expect(m.mood.value.y).toBeGreaterThan(0.75);
    run(m, 8, () => field(0, 0, { finished: 200 }), { x: 0, z: 0 }, 1, 0);
    expect(m.mood.value.y).toBeGreaterThan(0.95);
  });

  it('is where the player, the leader and whoever is near are, a little ahead of them', () => {
    const m = createMood();
    run(m, 2, t => field(1000 + t * 60).reverse(), { x: 3000, z: 0 });
    const hot = m.hot.value;
    expect(hot).toHaveLength(HOTS);
    // The player drives last here and the leader is first.
    expect(hot[0].x).toBeGreaterThan(978);
    expect(hot[1].x).toBeGreaterThan(hot[0].x + 100);
    expect(hot.every(h => h.z > 0.3 && h.w > 100)).toBe(true);
    expect(new Set(hot.map(h => Math.round(h.x))).size).toBe(HOTS);
    // Parked, nobody gets up for them.
    run(m, 1, () => field(1200, 0));
    expect(hot[0].z).toBeLessThan(0.4);
  });

  it('never jumps from one car to another, or a whole stand would be up in one picture', () => {
    const m = createMood();
    const p = { x: 400, z: 20 };
    const heat = (): number[] => m.hot.value.map(h => h.z * Math.max(0, 1 - Math.hypot(h.x - p.x, h.y - p.z) / h.w));
    let [was, most, high] = [heat(), 0, 0];
    for (let n = 0; n < 40 * 60; n++) {
      // They go round and round, so that the nearest is always somebody else, and the lead changes.
      const cars = field(0).map((c, k) => {
        const a = (n / 60) * 0.12 * + k * 0.15;
        return { ...c, x: 400 * Math.cos(a), z: 400 * Math.sin(a), a: a + Math.PI / 2, dist: 1000 + (Math.floor(n / 400) % 8 === k ? 90 : k) };
      });
      m.update(cars as unknown as Racer[], 3, 1 / 60, { x: 380, z: 0 }, 3);
      if (n > 5) most = Math.max(most, ...heat().map((h, k) => Math.abs(h - was[k])));
      high = Math.max(high, ...heat());
      was = heat();
    }
    expect(high).toBeGreaterThan(0.5);
    expect(most).toBeLessThan(0.03);
  });

  it('remembers for a few seconds that there was something to see, so that no flag goes down between one car and the next', () => {
    const m = createMood();
    const eye = { x: 0, z: 10 };
    // Two lots of them, two seconds and a half apart.
    const drive = (t: number): object[] => field(-180 + t * 60).map((c, k) => ({ ...c, x: -180 + t * 60 - (k > 3 ? 150 : 0) - (k % 4) * 8 }));
    const over: number[] = [];
    let least = 1;
    for (let n = 0; n < 60 * 30; n++) {
      const t = n / 60;
      m.update(drive(t) as unknown as Racer[], 0, 1 / 60, eye, 3);
      over.push(m.loyal.value.w);
      if (t > 3.2 && t < 6) least = Math.min(least, m.loyal.value.w);
    }
    expect(Math.max(...over)).toBeGreaterThan(0.5);
    expect(least).toBeGreaterThan(0.35);
    // Never at a stroke, and it is over once they have gone.
    expect(Math.max(...over.slice(1).map((v, k) => Math.abs(v - over[k])))).toBeLessThan(0.05);
    expect(over.at(-1)).toBeLessThan(0.1);
  });

  /** Three stands of forty metres in a row beside the road, and one by itself. */
  const row = new Float32Array([-40, 30, 24, 0, 30, 24, 40, 30, 24, 900, 30, 24]);
  it('sends a wave along the stands by whoever is watching, now and then: from an end of them, some there and back, some half way, and some that nobody would have', () => {
    const m = createMood();
    m.seats = row;
    const began: number[] = [];
    const ends: string[] = [];
    const dirs = new Set<number>();
    let [was, most, back, laughs] = [0, 0, 0, 0];
    let runs = 0;
    for (let n = 0; n < 1500 * 30; n++) {
      m.update(field(-100, 0), 0, 1 / 30, { x: 20, z: 0 }, 3);
      const live = m.wave.value.filter(w => w.w).length;
      const k = m.wave.value.findIndex(w => w.w);
      if (live && !was) {
        began.push(n / 30);
        const [w, c] = [m.wave.value[k], m.course.value[k]];
        // From one end of the three, along them, and as far as they go.
        expect(Math.abs(w.y - 30)).toBeLessThan(1);
        expect(Math.abs(w.x)).toBeGreaterThan(45);
        expect(Math.sign(c.x)).toBe(-Math.sign(w.x));
        expect(c.z).toBeGreaterThan(80);
        expect(c.z).toBeLessThan(170);
        dirs.add(Math.sign(c.x));
        [most, back, runs, laughs] = [0, 0, Math.sign(c.x), m.starts];
      }
      if (live) {
        most = Math.max(most, m.wave.value[k].z);
        if (Math.sign(m.course.value[k].x) !== runs) back = 1;
      }
      if (!live && was) ends.push(back ? 'back' : m.starts > laughs ? 'laugh' : most > 40 ? 'half' : 'none');
      was = live;
    }
    expect(dirs.size).toBe(2);
    for (const how of ['back', 'laugh', 'half']) expect(ends.filter(q => q === how).length / ends.length, how).toBeGreaterThan(0.08);
    const gaps = began.slice(1).map((t, k) => Math.round(t - began[k]));
    expect(began.length).toBeGreaterThan(35);
    expect(new Set(gaps).size).toBeGreaterThan(6);
  });

  it('is calm for whoever has asked for less movement', () => {
    const [m, still] = [createMood(), createMood(true)];
    for (const q of [m, still]) q.seats = row;
    let waves = 0;
    for (let n = 0; n < 9; n++) {
      for (const q of [m, still]) run(q, 10, t => field(9000 + (n * 10 + t) * 30, 60, { lap: 3, finished: 200 }));
      expect(still.wave.value.every(w => !w.w)).toBe(true);
      waves += m.wave.value.filter(w => w.w).length;
    }
    expect(waves).toBeGreaterThan(0);
    expect(still.clock.value).toBeLessThan(m.clock.value * 0.4);
    expect(still.mood.value.y).toBeLessThan(0.3);
    expect(still.hot.value[0].z).toBeLessThan(m.hot.value[0].z * 0.5);
  });
});

describe('what they feast, and for whom', () => {
  const nation = (k: number, of: string): Racer['entry'] => ({ team: k < 2 ? 'torrano' : 'didcot', driver: { nation: k === 2 ? of : 'GBR' } }) as unknown as Racer['entry'];
  /** Home comes the player at place `at`, and car 2 is the one from here. */
  const flagged = (at: number, home = 'GBR') => {
    const m = createMood(false, 'ITA', team => (team === 'torrano' ? 2 : 3));
    m.seats = new Float32Array([0, 20, 50]);
    const order = [at, ...[1, 2, 3, 4, 5, 6, 7, 8].filter(p => p !== at)];
    const cars = (t: number, done: boolean): Racer[] => field(1000).map((c, k) => ({ ...c, entry: nation(k, home), position: order[k], lap: done ? 3 : 1, dist: 9000 - order[k] * 20 + t, x: 300 - order[k] * 20, finished: done ? 200 + order[k] / 3 : 0 }));
    run(m, 5, t => cars(t, false));
    const curve: number[] = [];
    for (let n = 0; n < 90; n++) {
      run(m, 1, t => cars(500 + n + t, true));
      curve.push(m.mood.value.y);
    }
    return { m, curve };
  };
  it('is loudest at once, dies down in waves, and is worth more the better the player has done', () => {
    const [won, third, fifth, last] = [1, 3, 5, 8].map(p => flagged(p).curve);
    for (const c of [won, third, fifth, last]) expect(c[2]).toBeGreaterThan(0.6);
    const late = (c: number[]): number => c.slice(20, 60).reduce((a, b) => a + b, 0) / 40;
    expect(late(won)).toBeLessThan(won[2] * 0.7);
    expect(late(won)).toBeGreaterThan(late(third) * 1.1);
    expect(late(third)).toBeGreaterThan(late(fifth) * 1.1);
    expect(late(fifth)).toBeGreaterThan(late(last) * 1.05);
    // It comes back once and again before it is over.
    expect(won.slice(15, 60).filter((v, k, all) => k > 0 && k < all.length - 1 && v > all[k - 1] && v >= all[k + 1]).length).toBeGreaterThan(0);
  });
  it('is a feast from first to last if one of their own has won, whatever the player has done', () => {
    const late = (home: string): number => {
      const m = flagged(8, home);
      return m.curve.slice(20, 60).reduce((a, b) => a + b, 0) / 40;
    };
    // Third on the road is second here: the one from here has to win, so the player is put last and car 2 first.
    const own = createMood(false, 'ITA');
    const cars = (done: boolean): Racer[] => field(1000).map((c, k) => ({ ...c, entry: nation(k, 'ITA'), position: k === 2 ? 1 : k ? k + 2 : 8, dist: k === 2 ? 9500 : 9000 - k, finished: done ? (k === 2 ? 200.123 : 210 + k) : 0 }));
    run(own, 5, () => cars(false));
    expect(own.loyal.value.x).toBeGreaterThan(0.8);
    let sum = 0;
    for (let n = 0; n < 60; n++) {
      run(own, 1, () => cars(true));
      if (n >= 20) sum += own.mood.value.y / 40;
    }
    expect(sum).toBeGreaterThan(late('GBR') * 1.5);
    expect(own.loyal.value.x).toBeGreaterThan(0.8);
  });
  it('gets up further off and more of it for one of their own, and Catalonia is at home at Montmeló', () => {
    expect([isHome('CAT', 'ESP'), isHome('ESP', 'ESP'), isHome('ITA', 'ESP')]).toEqual([true, true, false]);
    const heat = (country: string): { much: number; far: number } => {
      const m = createMood(false, country);
      run(m, 6, t => field(1500 + 60 * t).map((c, k) => ({ ...c, entry: nation(k ? 0 : 2, 'ITA') })));
      return { much: m.hot.value[0].z, far: m.hot.value[0].w };
    };
    expect(heat('ITA').much).toBeGreaterThan(heat('BRA').much * 1.25);
    expect(heat('ITA').far).toBeGreaterThan(heat('BRA').far + 20);
  });
  it('gets up for the player on the way home, a stand at a time, and sits down behind them', () => {
    const { m } = flagged(1);
    expect(m.party.value.w).toBeGreaterThan(0.9);
    // The card's own lines again: how much of a feast it is at a place, once the first of it is over.
    const body = /vec3 near\(vec2 p, vec2 right\) \{([\s\S]*?)\n {2}\}/.exec(NEAR)![1];
    expect(body).toContain('party.w * clamp(1.4 - distance(p, hot[0].xy) / 100.0, 0.0, 1.0)');
    const feast = (off: number): number => m.party.value.w * Math.min(1, Math.max(0, 1.4 - off / 100));
    expect([20, 40, 90, 140, 300].map(feast).map(v => Math.round(v * 10) / 10)).toEqual([1, 1, 0.5, 0, 0]);
  });
  it('starts at an accident once, only where somebody can see it, and claps for whoever goes on', () => {
    const crash = (seat: number[]): string[] => {
      const m = createMood();
      m.seats = new Float32Array(seat);
      const heard: string[] = [];
      let was = 0;
      for (let n = 0; n < 16 * 60; n++) {
        const t = n / 60;
        // Down from sixty metres a second to nothing in a tenth, and away again after five.
        const v = t < 4 ? 60 : t < 4.1 ? 60 - 600 * (t - 4) : t < 9 ? 0 : Math.min(40, (t - 9) * 12);
        m.update([{ ...field(0)[0], x: 500, z: 0, vx: v, dist: 3000 + n }, { ...field(0)[1], x: -4000, dist: 9000 + n }] as unknown as Racer[], 0, 1 / 60, { x: 480, z: 0 }, 9);
        if (m.starts !== was && t > 1) heard.push(m.what);
        was = m.starts;
      }
      return heard;
    };
    expect(crash([520, 40, 30])).toEqual(['gasp', 'applause']);
    expect(crash([5200, 40, 30])).toEqual([]);
  });
});

describe('how loud they are', () => {
  /** One stand of three pieces, a hundred metres long, along the road. */
  const stand = new Float32Array([-35, 30, 20, 0, 30, 20, 35, 30, 20]);
  const here = (m: Mood, x = 0): number => (m.seats = stand, uproarOf(m, x, 0, { x: 0, z: 1 }, silence()).level);
  it('is most beside a stand, and nothing out in the country', () => {
    const m = createMood();
    run(m, 20, () => field(5000));
    const by = [0, 60, 120, 240, 900].map(x => here(m, x));
    for (let k = 1; k < by.length; k++) expect(by[k]).toBeLessThan(by[k - 1]);
    expect(by[0]).toBeGreaterThan(0.5);
    expect(by[4]).toBe(0);
    m.seats = new Float32Array(0);
    expect(uproarOf(m, 0, 0, { x: 0, z: 1 }, silence()).level).toBe(0);
  });
  it('comes from where they sit, and from nearer as one gets there', () => {
    const m = createMood();
    m.seats = stand;
    run(m, 5, () => field(5000));
    const at = (x: number, z: number, rx: number, rz: number) => uproarOf(m, x, z, { x: rx, z: rz }, silence());
    // The stand lies towards greater z: right for whoever has that to the right, and left the other way about.
    expect(at(0, 0, 0, 1).side).toBeGreaterThan(0.5);
    expect(at(0, 0, 0, -1).side).toBeLessThan(-0.5);
    expect(at(0, 60, 0, 1).side).toBeLessThan(-0.5);
    // And straight ahead it is on neither.
    expect(Math.abs(at(-200, 30, 0, 1).side)).toBeLessThan(0.15);
    expect(at(0, 0, 0, 1).near).toBeGreaterThan(at(-120, 0, 0, 1).near * 2);
    m.boats = [0, 90];
    expect(at(0, 0, 0, 1).boats).toBeGreaterThan(0.4);
    expect(at(0, 0, 0, 1).boatSide).toBeGreaterThan(0.8);
    expect(at(600, 0, 0, 1).boats).toBeLessThan(0.05);
  });
  it('swells as another car comes by, roars at the flag, and again for whatever is done on the podium', () => {
    const m = createMood();
    // Somebody else goes past while the player stands there.
    const past: number[] = [];
    for (let n = 0; n < 40 * 30; n++) {
      const cars = field(-700 + n * 2).map((c, k) => (k ? c : { ...c, x: 0, vx: 0, dist: -1000 }));
      m.update(cars, 0, 1 / 30, { x: 0, z: 0 }, 9);
      past.push(here(m));
    }
    expect(Math.max(...past)).toBeGreaterThan(past[60] * 1.25);
    expect(past.at(-1)).toBeLessThan(Math.max(...past) * 0.85);
    run(m, 6, t => field(100 + t * 20, 60, { lap: 3, finished: 200 }));
    const flag = here(m);
    expect(flag).toBeGreaterThan(past[60] * 2);
    run(m, 9, () => field(0, 0, { finished: 200 }), { x: 0, z: 0 }, 0.35, 0);
    const wait = here(m);
    run(m, 1.5, () => field(0, 0, { finished: 200 }), { x: 0, z: 0 }, 1, 0);
    expect(here(m)).toBeGreaterThan(wait * 1.3);
    expect(here(m)).toBeLessThan(2.6);
  });
  it('lets a wave be heard as it goes past, and never jumps', () => {
    const m = createMood();
    const cars = field(5000);
    run(m, 4, () => cars);
    m.wave.value[0].set(-60, 30, 0, 0.8);
    m.course.value[0].set(1, 0, 200, 0);
    const [before, there, after] = [10, 60, 130].map(z => (m.wave.value[0].z = z, here(m)));
    expect(there).toBeGreaterThan(before + 0.15);
    expect(there).toBeGreaterThan(after + 0.15);
    const live = createMood();
    let [was, most] = [0, 0];
    for (let n = 0; n < 200 * 60; n++) {
      live.update(field(-900 + ((n * 1.2) % 1800)), 0, 1 / 60, { x: 0, z: 0 }, 3);
      const now = here(live);
      // The field is set back to where it began now and then, which no race does.
      if (n > 5 && (n * 1.2) % 1800 > 60) most = Math.max(most, Math.abs(now - was));
      was = now;
    }
    expect(most).toBeLessThan(0.12);
  });
  it('leaves next to nothing to be cleared away, since it is asked in every frame of a race', () => {
    const m = createMood();
    const cars = field(5000);
    m.seats = new Float32Array(900).fill(40);
    const [right, out] = [{ x: 0, z: 1 }, silence()];
    const spend = (n: number): void => {
      for (let k = 0; k < n; k++) {
        m.update(cars, 0, 1 / 60, { x: 0, z: 0 }, 3);
        uproarOf(m, k % 90, 0, right, out);
      }
    };
    // Long enough for the compiler to have had its last word. Half warmed, what is measured is the compiler's: Node 26 leaves some 3.7 kB a
    // frame in its middle tier and 0.6 in its top one, which it reaches after 15 000 (Node 24: 4.4 and 1.1, after 11 500).
    spend(40000);
    const each: number[] = [];
    for (let k = 0; k < 9; k++) {
      const before = process.memoryUsage().heapUsed;
      spend(500);
      each.push((process.memoryUsage().heapUsed - before) / 500);
    }
    // Bytes a frame; a clearing up in the middle of one makes it less than nought.
    expect(each.filter(v => v > 0).sort((a, b) => a - b)[2]).toBeLessThan(2000);
  });
  it('comes from where the people were built, and from nothing else in the circuit', () => {
    const [crowd, other] = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()];
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(20, 8, 10).translate(100, 4, -50), crowd), new THREE.Mesh(new THREE.BoxGeometry(9, 9, 9), other));
    const [x, z, r, ...rest] = seatsOf(root, crowd);
    expect(rest).toEqual([]);
    expect([x, z]).toEqual([100, -50]);
    expect(r).toBeGreaterThan(10);
  });
});

describe('what they hold up', () => {
  it('has the flag of every country that has a race', () => {
    for (const id of SEASON) {
      const { country } = CIRCUITS[id];
      expect(homeOf(country), id).toBe(country === 'SMR' ? 'ITA' : country);
    }
  });
  const spots = (rows: number, long: number): ReturnType<typeof nothingYet> => {
    const all = nothingYet();
    for (let k = 0; k < 40; k++) aloft(all, (u, j) => [u * PITCH + k * 100, j * 0.46, -j * 0.8], 0, long / PITCH, rows, [0, 0.5, 0.85], k * 7, 0);
    return all;
  };
  it('is thinned out to so many round a circuit, and is one shape of its own', () => {
    const all = spots(25, 80);
    const had = Object.keys(MOST).map(w => all.spots.filter(q => q.what === w).length);
    expect(had[0]).toBeGreaterThan(MOST.flag);
    // Two in five are the country's own, and nobody else's are near as many.
    const own = (n: number, to = n): number => all.spots.filter(q => q.what === 'flag' && q.look[0] >= n && q.look[0] <= to).length;
    expect(own(0, 1) / had[0]).toBeGreaterThan(0.25);
    for (let n = 2; n < 24; n++) expect(own(n), `flag ${n}`).toBeLessThan(own(0, 1) * 0.7);
    const soup = new Soup();
    fly(all, soup, { x: 0, z: 0 });
    // A flag is seven quads, a banner six and a bit of paper one.
    const most = MOST.flag * 7 + MOST.banner * 6 + MOST.paper;
    const quads = soup.geometry().index!.count / 6;
    expect(quads).toBeLessThanOrEqual(most);
    expect(quads).toBeGreaterThan(most * 0.9);
  });
  it('is waved, and never thrown to and fro: a flag moves on from one picture to the next while a car comes by, late in a race as well', () => {
    const plain = WAVED.replace(/\bfloat (\w+)\(([^)]*)\)/g, (_, name: string, of: string) => `function ${name}(${of.replace(/float /g, '')})`);
    const { swung, runs } = new Function(`const { sin } = Math, mix = (a, b, f) => a + (b - a) * f, clamp = (v, a, b) => Math.min(b, Math.max(a, v)); ${plain}; return { swung, runs };`)() as Record<string, (...of: number[]) => number>;
    let [most, ripple, turns, wide] = [0, 0, 0, 0];
    const DT = 1 / 60;
    const SECONDS = 12;
    for (let k = 0; k < 40; k++) {
      const luck = (k + 0.5) / 40;
      // Up as the car comes, as quickly as `mood.ts` lets anything go up, and down again.
      const eager = (n: number): number => Math.min(1.2, 0.25 + 1.2 * Math.max(0, 1 - Math.abs(((n * DT) % 6) - 3) / 1.2));
      const at = (n: number): number => swung(300 + n * DT + luck * 300, luck, eager(n));
      const cloth = (n: number): number => runs(1, 300 + n * DT + luck * 300, 0, eager(n));
      for (let n = 2; n < SECONDS / DT; n++) {
        const [a, b, c] = [at(n - 2), at(n - 1), at(n)];
        most = Math.max(most, Math.abs(c - b));
        ripple = Math.max(ripple, Math.abs(cloth(n) - cloth(n - 1)));
        wide = Math.max(wide, Math.abs(c));
        if ((b - a) * (c - b) < 0) turns++;
      }
    }
    note('flags', { most, ripple, wide, turns: turns / 40 / SECONDS });
    // Two degrees and a half to a picture, a tenth of a second and more for a fold to go by, and no more than one way and back in a second.
    expect(most).toBeLessThan(0.045);
    expect(ripple).toBeLessThan(0.2);
    expect(turns / 40 / SECONDS).toBeLessThan(1.6);
    // And it is waved, and not only held.
    expect(wide).toBeGreaterThan(0.45);
    // The clock goes with nothing else that changes: that is what this was.
    expect(source.concat(aloftSource)).not.toMatch(/\b(t|clock|time) \* \([^()]*\b(eager|heat|fest|stirred|up_)\b/);
  });

  it('has smoke where that is the custom, far apart and among the people, and none elsewhere', () => {
    const all = spots(25, 80);
    expect(torches(all, {})).toEqual([]);
    const lit = torches(all, { smoke: [[1, 0, 0], [0, 1, 0]] });
    expect(lit.length).toBeGreaterThan(6);
    expect(lit.length).toBeLessThanOrEqual(24);
    for (const [k, a] of lit.entries()) for (const b of lit.slice(k + 1)) expect(Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2])).toBeGreaterThanOrEqual(26);
  });
  it('goes together over a club: its team\'s flags, and its driver\'s name along the front', () => {
    const all = nothingYet('ITA');
    for (let row = 0; row < 24 * BLOCK; row += BLOCK) aloft(all, (u, j) => [u, row + j, 0], 0, 10 * AISLE, BLOCK, [0, 0, 1], row, row);
    const clubs: { g: number; row: number; team: number }[] = [];
    for (let row = 0; row < 24 * BLOCK; row += BLOCK) for (let g = 0; g < 10; g++) if (clubAt(g * AISLE, row) >= 0) clubs.push({ g, row, team: clubAt(g * AISLE, row) });
    expect(clubs.length).toBeGreaterThan(15);
    for (const { g, row, team } of clubs) {
      const over = all.spots.filter(q => q.what === 'flag' && q.p[0] >= g * AISLE && q.p[0] < (g + 1) * AISLE && q.p[1] >= row && q.p[1] < row + BLOCK && q.look[0] === 2 + team);
      expect(over.length).toBeGreaterThanOrEqual(6);
      expect(new Set(over.slice(-6).map(q => q.first)).size).toBe(1);
    }
  });
  it('comes with every stand, and each stand has some', () => {
    const all = nothingYet();
    const points = [0, 20, 40, 60].map((x): { a: V3; b: V3 } => ({ a: [x, 0, 0], b: [x, 8, -14] }));
    for (const flip of [false, true]) seating({ points, flip, rows: 17, colour: [1, 0, 0], full: () => 0.9, seed: 3, people: new Soup(), steel: new Soup(), flags: all });
    const flags = all.spots.filter(q => q.what === 'flag');
    expect(flags.length).toBeGreaterThan(20);
    for (const q of all.spots) {
      expect(q.p[0]).toBeGreaterThanOrEqual(0);
      expect(q.p[0]).toBeLessThanOrEqual(60);
      expect(q.p[1]).toBeGreaterThanOrEqual(0);
      expect(q.p[1]).toBeLessThan(8);
      expect(q.n[2]).toBeGreaterThan(0);
    }
  });
});

describe('the sheet of them', () => {
  const file = readFileSync(new URL('../../src/games/grandprix/assets/crowd.webp', import.meta.url));
  it('is the size the game reads it by, holds everybody, and is no larger than it was allowed to grow', () => {
    // The size stands in the first bytes of a picture with cover.
    expect(file.toString('latin1', 12, 16)).toBe('VP8X');
    expect([file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1]).toEqual([SHEET.w, SHEET.h]);
    expect(SHEET.across * SHEET.wide).toBe(SHEET.w);
    expect(Math.ceil((SHEET.people * SHEET.poses) / 2 / SHEET.across) * (SHEET.low + SHEET.tall)).toBe(SHEET.h);
    expect(TALL).toBeGreaterThanOrEqual(SHEET.high);
    expect(file.length).toBeLessThan(530_000);
  });
  it('is drawn by a script that has the same poses in the same order', () => {
    const script = readFileSync(new URL('../../scripts/grandprix/crowd.py', import.meta.url), 'utf8');
    const list = (name: string): string[] => new RegExp(`^${name} = \\[(.*)\\]`, 'm').exec(script)![1].split(', ').map(q => q.slice(1, -1));
    const [low, high] = [list('SEATED'), list('UP')];
    expect(low).toHaveLength(10);
    expect(high).toHaveLength(10);
    for (const [n, name] of low.entries()) expect(POSE[name as keyof typeof POSE]).toBe(n);
    for (const [n, name] of high.entries()) expect(Object.entries(POSE).find(([, v]) => v === n + 10)![0].toLowerCase().replace('stand', '')).toBe(name.replace('ahead', ''));
    const [sitting, standing] = /^EXTRAS = \[([\s\S]*?)\]\n/m.exec(script)![1].match(/'(\w+)'/g)!.map(q => q.slice(1, -1)).reduce<string[][]>((a, q, k) => (a[Math.floor(k / 8)].push(q), a), [[], []]);
    for (const [n, name] of sitting.entries()) expect(EXTRA[name as keyof typeof EXTRA], name).toBe(20 + n);
    for (const [n, name] of standing.entries()) expect(EXTRA[name as keyof typeof EXTRA], name).toBe(30 + n);
    const [people, across, wide, sits, tall] = /^PEOPLE, ACROSS, TW, LOW, TALL = (.*)$/m.exec(script)![1].split(', ').map(Number);
    expect({ people, across, wide, low: sits, tall }).toEqual({ people: SHEET.people, across: SHEET.across, wide: SHEET.wide, low: SHEET.low, tall: SHEET.tall });
  });
});
