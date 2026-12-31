/** The people in the stands: that no two of them do the same, that they answer to what goes on, that nobody jumps from one pose into another without a movement between, and that their sheet and the game agree. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ACTS, aloft, createMood, fly, homeOf, HOTS, MOST, nothingYet, POSE, seatsOf, SHEET, uproarOf, type Mood } from '../../src/games/grandprix/gl/crowd';
import { Soup, type V3 } from '../../src/games/grandprix/gl/build';
import { BANK, PITCH, sat, seating, STEPS, TALL } from '../../src/games/grandprix/gl/seats';
import { CIRCUITS, SEASON } from '../../src/games/grandprix/circuits';
import source from '../../src/games/grandprix/gl/materials.ts?raw';
import type { Racer } from '../../src/games/grandprix/race';

// The shader's own lines, run here: plain numbers all of them, but for what comes back.
const words = ACTS.replace(/\bfloat (\w+)\(([^)]*)\)/g, (_, name: string, of: string) => `function ${name}(${of.replace(/float /g, '')})`)
  .replace(/\bvec3 acts\(([^)]*)\)/, (_, of: string) => `function acts(${of.replace(/float /g, '')})`)
  .replace(/return vec3\(([^;]*)\);/, 'return [$1];').replace(/\bfloat /g, 'let ');
interface Air { x: number; y: number }
const acts = new Function('clock', 'mood', 'wave', 'heat', 'way', 'gone', 'a', 'b', 'c', 'd', 'e', 'f', 'calm', `
  const { floor, min, max, sin, abs } = Math, step = (a, v) => (v < a ? 0 : 1);
  ${words} return acts(heat, way, gone, a, b, c, d, e, f, calm);`) as (clock: number, mood: Air, wave: { w: number }, heat: number, way: number, gone: number, a: number, b: number, c: number, d: number, e: number, f: number, calm: number) => [number, number, number];

const luck = (a: number, b: number): number => {
  const v = Math.sin(a * 91.7 + b * 47.3) * 24634.6345;
  return v - Math.floor(v);
};
interface Scene { heat?: number; feast?: number; way?: number; gone?: number; calm?: number; join?: number }
/** What seat `k` does at `t`; four in a row belong together. */
const does = (k: number, t: number, { heat = 0, feast = 0, way = 0, gone = -1, calm = 0, join = 0 }: Scene = {}): [number, number, number] => {
  const mood = { x: 0.09 + 0.84 * feast, y: feast };
  return acts(t, mood, { w: join }, mood.x + heat, way, gone, luck(k, 1), luck(k, 2), luck(k, 3), luck(k, 4), luck(k >> 2, 5), luck(k >> 2, 6), calm);
};
const seats = Array.from({ length: 400 }, (_, k) => k);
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
    const to = (p: number): number => (p === POSE.left || p === POSE.standLeft ? -1 : p === POSE.right || p === POSE.standRight ? 1 : 0);
    for (const way of [-0.9, 0.9]) {
      const looks = seats.map(k => to(does(k, 20, { heat: 0.3, way })[0]));
      expect(looks.filter(q => q === Math.sign(way)).length / seats.length).toBeGreaterThan(0.55);
      expect(looks.filter(q => q === -Math.sign(way)).length / seats.length).toBeLessThan(0.05);
    }
  });

  it('are on their feet at the flag, and every one of them in a way of their own', () => {
    for (const t of [10, 33, 70]) {
      expect(share(t, { feast: 1, heat: 0.3 }, stands)).toBeGreaterThan(0.9);
      const high = share(t, { feast: 1, heat: 0.3 }, p => p >= POSE.half && p <= POSE.standOwn);
      expect(high).toBeGreaterThan(0.35);
      expect(high).toBeLessThan(0.8);
      expect(share(t, { feast: 1 }, p => p >= POSE.standOpen)).toBeGreaterThan(0.08);
    }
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
        const [p] = does(k, t, { heat, way: Math.sign(n / 60 - 8), feast: Math.min(1, Math.max(0, (n / 60 - 15) / 4)) });
        if (p !== was) {
          all++;
          if (stands(p) !== stands(was) && p !== POSE.rise && was !== POSE.rise) sat++;
          if ((low.has(p) && high.has(was)) || (low.has(was) && high.has(p))) leapt++;
        }
        was = p;
      }
    }
    expect(all).toBeGreaterThan(3000);
    expect(sat / all).toBeLessThan(0.005);
    expect(leapt / all).toBeLessThan(0.02);
  });

  it('hold their hands still where those could only twinkle', () => {
    for (const k of seats) for (const o of [{ heat: 0.5 }, { feast: 1 }]) {
      const now = Array.from({ length: 12 }, (_, n) => does(k, 40 + n / 12, { ...o, calm: 1 }));
      expect(now.some(p => p[0] === POSE.open || p[0] === POSE.standOpen)).toBe(false);
      expect(now.every(p => p[2] === 0)).toBe(true);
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
    run(m, 8, t => field(9500 + t * 60, 60, { lap: 3, finished: 200 }));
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

  it('sends a wave off now and then, near whoever is watching, and lets it die out', () => {
    const m = createMood();
    const began: number[] = [];
    let was = 0;
    for (let n = 0; n < 240 * 30; n++) {
      m.update(field(3000 + n * 2), 0, 1 / 30, { x: 500, z: -40 }, 3);
      const w = m.wave.value;
      if (w.w && !was) {
        began.push(n / 30);
        expect(Math.hypot(w.x - 500, w.y + 40)).toBeLessThan(100);
      }
      if (w.z > 150 && w.z < 1e5) expect(w.w).toBeLessThan(0.3);
      was = w.w;
    }
    expect(began.length).toBeGreaterThan(3);
    expect(began.length).toBeLessThan(8);
    const gaps = began.slice(1).map((t, k) => Math.round(t - began[k]));
    expect(new Set(gaps).size).toBeGreaterThan(1);
  });

  it('is calm for whoever has asked for less movement', () => {
    const [m, still] = [createMood(), createMood(true)];
    for (const q of [m, still]) run(q, 90, t => field(9000 + t * 30, 60, { lap: 3, finished: 200 }));
    expect(still.clock.value).toBeLessThan(m.clock.value * 0.4);
    expect(still.mood.value.y).toBeLessThan(0.3);
    expect(still.hot.value[0].z).toBeLessThan(m.hot.value[0].z * 0.5);
    expect(still.wave.value.w).toBe(0);
  });
});

describe('how loud they are', () => {
  /** One stand of three pieces, a hundred metres long, along the road. */
  const stand = new Float32Array([-35, 30, 20, 0, 30, 20, 35, 30, 20]);
  const here = (m: Mood, x = 0): number => uproarOf(m, stand, x, 0);
  it('is most beside a stand, and nothing out in the country', () => {
    const m = createMood();
    run(m, 20, () => field(5000));
    const by = [0, 60, 120, 240, 900].map(x => here(m, x));
    for (let k = 1; k < by.length; k++) expect(by[k]).toBeLessThan(by[k - 1]);
    expect(by[0]).toBeGreaterThan(0.5);
    expect(by[4]).toBe(0);
    expect(uproarOf(m, new Float32Array(0), 0, 0)).toBe(0);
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
    run(m, 6, t => field(9000 + t * 60, 60, { lap: 3, finished: 200 }));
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
    m.wave.value.set(-60, 0, 0, 0.8);
    const [before, there, after] = [10, 60, 130].map(z => (m.wave.value.z = z, here(m)));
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
    const many = new Float32Array(900).fill(40);
    const spend = (n: number): void => {
      for (let k = 0; k < n; k++) {
        m.update(cars, 0, 1 / 60, { x: 0, z: 0 }, 3);
        uproarOf(m, many, k % 90, 0);
      }
    };
    spend(6000);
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
    for (let k = 0; k < 40; k++) aloft(all, (u, j) => [u * PITCH + k * 100, j * 0.46, -j * 0.8], 0, long / PITCH, rows, [0, 0.5, 0.85], k * 7);
    return all;
  };
  it('is thinned out to so many round a circuit, and is one shape of its own', () => {
    const all = spots(25, 80);
    const had = Object.keys(MOST).map(w => all.spots.filter(q => q.what === w).length);
    expect(had[0]).toBeGreaterThan(MOST.flag);
    const soup = new Soup();
    fly(all, soup, { x: 0, z: 0 });
    // A flag is seven quads, a banner six and a bit of paper one.
    const most = MOST.flag * 7 + MOST.banner * 6 + MOST.paper;
    const quads = soup.geometry().index!.count / 6;
    expect(quads).toBeLessThanOrEqual(most);
    expect(quads).toBeGreaterThan(most * 0.9);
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
    expect(file.length).toBeLessThan(500_000);
  });
  it('is drawn by a script that has the same poses in the same order', () => {
    const script = readFileSync(new URL('../../scripts/grandprix/crowd.py', import.meta.url), 'utf8');
    const list = (name: string): string[] => new RegExp(`^${name} = \\[(.*)\\]`, 'm').exec(script)![1].split(', ').map(q => q.slice(1, -1));
    const [low, high] = [list('SEATED'), list('UP')];
    expect(low).toHaveLength(10);
    expect(high).toHaveLength(10);
    for (const [n, name] of low.entries()) expect(POSE[name as keyof typeof POSE]).toBe(n);
    for (const [n, name] of high.entries()) expect(Object.entries(POSE).find(([, v]) => v === n + 10)![0].toLowerCase().replace('stand', '')).toBe(name.replace('ahead', ''));
    const [people, across, wide, sits, tall] = /^PEOPLE, ACROSS, TW, LOW, TALL = (.*)$/m.exec(script)![1].split(', ').map(Number);
    expect({ people, across, wide, low: sits, tall }).toEqual({ people: SHEET.people, across: SHEET.across, wide: SHEET.wide, low: SHEET.low, tall: SHEET.tall });
  });
});
