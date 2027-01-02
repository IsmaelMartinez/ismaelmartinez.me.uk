import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { attend, createRig, OPENING, SHOTS, shotOf, takeOf, TALL, turned } from '../../src/games/grandprix/gl/camera';
import { cornerOf, CREW, HUBS, lands, LID, lidSide, scene, seconds, shoulder, shoved, snagOf, stand, type Scene, walk, wingTimes, workClock } from '../../src/games/grandprix/change';
import { jobs, newCondition, planOf, stopTime, type Part } from '../../src/games/grandprix/damage';
import { mendsAt, SNAGGED, story } from '../../src/games/grandprix/story';
import { GANTRY } from '../../src/games/grandprix/gl/pitlane';
import { boxAt, fromLine, laneOffset, pitSide } from '../../src/games/grandprix/pits';
import { knocks } from '../../src/games/grandprix/pitsound';
import { TEAMS } from '../../src/games/grandprix/teams';
import { lineDriver } from './grandprix-policies';
import { buildTrack, DS, gapTo, groundY } from '../../src/games/grandprix/track';
import { canOf, FROM, rideHome, seesAlong, takeAt, wayHome, type Beat } from '../../src/games/grandprix/home';
import { createSession, HOME, lateFor, MARKS, putOnTrack, tickSession, type PitStop, type Racer } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';

const DT = 1 / 60;
const NO = { steer: 0, throttle: 0, brake: 0, boost: false };
const field = (id: CircuitId, demo: boolean, alone = false, seed = 3) => createSession(buildTrack(id), { mode: 'race', laps: 99, entries: entriesOf(newCareer()).filter(e => e.player || !alone), difficulty: 'rookie', seed, demo });

const gapOf = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('the director', () => {
  it.each([['monza', 3], ['monaco', 3], ['monaco', 4001], ['monaco', 8007], ['suzuka', 3]] as const)('holds its shots at %s (%i), and only jumps when it says so', (id, seed) => {
    const s = field(id, true, false, seed);
    s.phase = 'live';
    const rig = createRig();
    const me = s.cars[s.player];
    const was = rig.camera.position.clone();
    let cuts = 0;
    let since = 0;
    let shortest = Infinity;
    for (let f = 0; f < 60 * 60; f++) {
      for (let k = 0; k < 2; k++) tickSession(s, NO, DT / 2);
      was.copy(rig.camera.position);
      const cut = rig.tv(s.track, me, DT);
      // As the stage does on every cut: this is what once made each frame a new one.
      if (cut) rig.snap();
      if (cut) {
        if (cuts > 1) shortest = Math.min(shortest, since);
        cuts++;
        since = 0;
      } else expect(rig.camera.position.distanceTo(was)).toBeLessThan(3);
      since += DT;
    }
    expect(cuts).toBeGreaterThan(8);
    expect(cuts).toBeLessThan(40);
    expect(shortest).toBeGreaterThan(1);
  });

  it('never films a car in a tunnel from outside it, nor from up in its roof', () => {
    const t = buildTrack('monaco');
    const [from, to] = t.def.tunnel!;
    const shots = new Set<string>();
    for (let start = from - 700; start < to; start += 37) {
      const s = field('monaco', true, true);
      s.phase = 'live';
      const me = s.cars[s.player];
      const rig = createRig();
      for (let f = 0; start + f * 60 * DT < to + 60; f++) {
        putOnTrack(t, me, start + f * 60 * DT, 0);
        me.vx = 60;
        rig.tv(t, me, DT);
        if (me.place.s < from || me.place.s > to) continue;
        const { x, y, z } = rig.camera.position;
        const { i } = t.nearest(x, z);
        const off = (z - t.z[i]) * t.tx[i] - (x - t.x[i]) * t.tz[i];
        const where = `at ${me.place.s.toFixed(0)}, having begun at ${start}: ${off.toFixed(1)} to the side and ${(y - t.y[i]).toFixed(1)} up`;
        expect(off, where).toBeLessThan(t.wallR[i] + 0.3);
        expect(-off, where).toBeLessThan(t.wallL[i] + 0.3);
        expect(y - t.y[i], where).toBeLessThan(4);
        shots.add(y - me.y > 0.9 ? 'high' : 'low');
      }
    }
    expect(shots.size).toBe(2);
  });

  it('sees down a straight and not round a corner', () => {
    const s = field('monza', true, true);
    const me = s.cars[s.player];
    const { track } = s;
    putOnTrack(track, me, 20, 0);
    for (const d of [-8, 0, 8]) expect(seesAlong(track, 150, d, me)).toBe(true);
    // The tightest corner there is, from well before it to well after.
    let i = 0;
    track.k.forEach((k, n) => Math.abs(k) > Math.abs(track.k[i]) && (i = n));
    putOnTrack(track, me, (i * DS - 80 + track.length) % track.length, 0);
    expect(seesAlong(track, (i * DS + 120) % track.length, 0, me)).toBe(false);
    // To the right is to the right: a line laid just outside the wall on either side is told from one just inside.
    for (const side of [-1, 1]) {
      putOnTrack(track, me, 20, 0);
      const wall = side < 0 ? track.wallL : track.wallR;
      const least = Math.min(...Array.from({ length: Math.floor(130 / DS) }, (_, n) => wall[Math.floor(20 / DS) + n]));
      expect(seesAlong(track, 150, side * (least - 1), me)).toBe(true);
      expect(seesAlong(track, 150, side * (least + 60), me)).toBe(false);
    }
  });

  it('salutes a winner in one shot', () => {
    const s = field('monza', true);
    s.phase = 'live';
    const rig = createRig();
    let cuts = 0;
    for (let f = 0; f < 120; f++) {
      tickSession(s, NO, DT);
      if (!rig.salute(s.track, s.cars[s.player], f * DT, DT)) continue;
      cuts++;
      rig.snap();
    }
    expect(cuts).toBe(1);
  });

  it.each(['monaco', 'monza', 'suzuka', 'montreal', 'spa'] as const)('goes home with them at %s in the pictures of the plan, with the head and the raised hands in all that are of the driver', id => {
    const t = buildTrack(id);
    // Somebody to look at on either side of the road, and a post every so often.
    const seats = new Float32Array(Array.from({ length: 60 }, (_, k) => k).flatMap(k => {
      const i = Math.round((60 + k * 12) / DS);
      const side = k % 20 < 10 ? 1 : -1;
      return [t.x[i] - t.tz[i] * side * 24, t.z[i] + t.tx[i] * side * 24, 7];
    }));
    const posts = Array.from({ length: 12 }, (_, k) => ({ i: Math.round((40 + k * 55) / DS), side: (k % 2 ? 1 : -1) as 1 | -1 }));
    const all = new Set<string>();
    for (const aspect of [16 / 9, 390 / 844]) for (let race = 0; race < 12; race++) {
      const s = field(id, true, true);
      const me = s.cars[s.player];
      s.phase = 'live';
      putOnTrack(t, me, 1, 0);
      me.vx = 72;
      me.finished = s.time = 90;
      s.home = { mate: -1, side: 1, weave: race % 3 === 0 };
      const { plan, sights, lasts } = rideHome(t, me, race % 3 ? 2 : 3, race * 7919 + 5, race, seats, posts, [...all]);
      const rig = createRig();
      rig.camera.aspect = aspect;
      const [was, now] = [new THREE.Vector3(), new THREE.Vector3()];
      const cuts: number[] = [];
      for (let u = FROM; u < lasts; u += DT) {
        const from = now.set(me.x, me.y, me.z).clone();
        tickSession(s, NO, DT);
        was.copy(rig.camera.position);
        const as = plan[takeAt(plan, u)].as;
        const still = as === 'wall' || as === 'stand' || as === 'post';
        if (rig.salute(t, me, u, DT, plan, sights[takeAt(plan, u)])) {
          rig.snap();
          cuts.push(u);
          all.add(as);
        } else {
          const moved = still ? was : was.sub(from).add(now.set(me.x, me.y, me.z));
          expect(rig.camera.position.distanceTo(moved), `${as} at ${u.toFixed(2)}`).toBeLessThan(as === 'air' || as === 'afar' ? 0.8 : 0.25);
        }
        if (as === 'wall') continue;
        const { camera } = rig;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        const where = `${id} ${race} ${aspect.toFixed(2)} ${as} at ${u.toFixed(2)}`;
        const [dx, dz] = [camera.position.x - me.x, camera.position.z - me.z];
        const [ahead, right] = [dx * Math.cos(me.a) + dz * Math.sin(me.a), dz * Math.cos(me.a) - dx * Math.sin(me.a)];
        // Clear of the car, and of the walls.
        expect(Math.abs(right) < 1.1 && Math.abs(ahead) < 2.9 && camera.position.y - me.y < 0.9, where).toBe(false);
        if (!still && as !== 'afar') {
          const out = -(dx * t.tz[me.place.i]) + dz * t.tx[me.place.i] + me.place.d;
          if (as !== 'air') expect(out, where).toBeGreaterThan(-t.wallL[me.place.i] + 0.3);
          if (as !== 'air') expect(out, where).toBeLessThan(t.wallR[me.place.i] - 0.3);
          // Nor from so far behind that the wing is before his head.
          expect(Math.atan2(Math.abs(right), ahead), where).toBeLessThan(2.45);
        }
        // The helmet, and as high as either glove goes.
        if (u - cuts[cuts.length - 1] < 0.6) continue;
        for (const [x, y, z] of [[-0.09, 0.74, 0], [0.07, 1.18, 0.27], [0.07, 1.18, -0.27]]) {
          const p = new THREE.Vector3(me.x + x * Math.cos(me.a) - z * Math.sin(me.a), me.y + y, me.z + x * Math.sin(me.a) + z * Math.cos(me.a)).project(camera);
          expect(Math.max(Math.abs(p.x), Math.abs(p.y)), `${where}: ${[x, y, z]}`).toBeLessThan(1);
          expect(p.z, where).toBeLessThan(1);
        }
      }
      expect(cuts).toHaveLength(plan.length);
    }
    expect(all.size).toBeGreaterThan(7);
  });

  it('films them before a stand only from where no wall is between, and is with them at the end of it and not a long way on', () => {
    const wrong: string[] = [];
    let shown = 0;
    for (const id of SEASON) {
      const t = buildTrack(id);
      for (const people of [-1, 1] as const) for (const [at, to] of [[3.8, 6], [8, 10]] as const) {
        const s = field(id, true, true);
        const me = s.cars[s.player];
        s.phase = 'live';
        putOnTrack(t, me, 1, 0);
        me.vx = 72;
        me.finished = s.time = 90;
        s.home = { mate: -1, side: 1, weave: false };
        const way = wayHome(t, me.place.s, me.vx, me.profile);
        const seats = new Float32Array(Array.from({ length: 60 }, (_, k) => Math.round((20 + k * 12) / DS) % t.n).flatMap(i => [t.x[i] - t.tz[i] * people * 24, t.z[i] + t.tx[i] * people * 24, 7]));
        if (!canOf(t, way, seats, [])('stand', at, to)) continue;
        shown++;
        const rig = createRig();
        rig.camera.aspect = 16 / 9;
        const on = gapTo(way.at[Math.round(at * 10)].s, way.at[Math.round(to * 10)].s, t.length);
        const plan: Beat[] = [{ at: FROM, as: 'wall' }, { at, as: 'stand' }];
        let [hid, least] = [0, 99];
        let stands: number | undefined;
        for (let u = FROM; u < to; u += DT) {
          tickSession(s, NO, DT);
          rig.salute(t, me, u, DT, plan, { stand: people, on });
          if (u < at + 0.1) continue;
          const { x, z } = rig.camera.position;
          stands ??= Array.from({ length: 400 }, (_, k) => (me.place.i + k) % t.n).sort((a, b) => Math.hypot(t.x[a] - x, t.z[a] - z) - Math.hypot(t.x[b] - x, t.z[b] - z))[0];
          const d = (z - t.z[stands]) * t.tx[stands] - (x - t.x[stands]) * t.tz[stands];
          const off = gapTo(me.place.s, stands * DS, t.length);
          if (off > 6 && !seesAlong(t, stands * DS, d, me)) hid += DT;
          least = Math.min(least, Math.abs(off));
        }
        if (hid > 0.3 || least > 18) wrong.push(`${id} ${people} ${at}: behind the wall for ${hid.toFixed(1)} s, never nearer than ${least.toFixed(0)} m off along the road`);
      }
    }
    expect(shown).toBeGreaterThan(25);
    expect(wrong).toEqual([]);
  });

  it('looks at a winner from far up a straight, and only with nobody between them and a road without a bend', () => {
    const far = (id: CircuitId, at: number, ahead: boolean, aspect: number): number => {
      const s = field(id, true, !ahead);
      const me = s.cars[s.player];
      s.phase = 'live';
      if (ahead) s.cars.forEach((c, k) => c !== me && putOnTrack(s.track, c, at + 900 + k * 30, 0));
      putOnTrack(s.track, me, at, 1);
      if (ahead) putOnTrack(s.track, s.cars[s.player ? 0 : 1], at + 14, 0);
      me.vx = 45;
      const rig = createRig();
      rig.camera.aspect = aspect;
      attend(rig.camera, s.cars);
      rig.salute(s.track, me, 0, DT, [{ at: 0, as: 'afar' }]);
      const off = Math.hypot(rig.camera.position.x - me.x, rig.camera.position.z - me.z);
      const was = off;
      for (let f = 1; f < 180 && off > 20; f++) {
        tickSession(s, NO, DT);
        expect(rig.salute(s.track, me, f * DT, DT, [{ at: 0, as: 'afar' }])).toBe(false);
        const now = Math.hypot(rig.camera.position.x - me.x, rig.camera.position.z - me.z);
        expect(Math.abs(now - was)).toBeLessThan(3.5);
        rig.camera.updateProjectionMatrix();
        rig.camera.updateMatrixWorld();
        for (const [y, z] of [[0.74, 0], [1.18, 0.27], [1.18, -0.27], [0.3, 1.05], [0.3, -1.05]]) {
          const p = new THREE.Vector3(me.x - z * Math.sin(me.a), me.y + y, me.z + z * Math.cos(me.a)).project(rig.camera);
          expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(0.97);
        }
      }
      return off;
    };
    for (const aspect of [16 / 9, 390 / 844]) {
      expect(far('monza', 200, false, aspect)).toBeGreaterThan(24);
      expect(far('monza', 200, true, aspect)).toBeLessThan(6);
      expect(far('monaco', 130, false, aspect)).toBeLessThan(6);
    }
  });

  it('salutes them from the side on which nobody drives into the picture', () => {
    for (const hand of [1, -1]) {
      const s = field('monza', true);
      const [me, other] = [s.cars[s.player], s.cars[s.player ? 0 : 1]];
      s.cars.forEach((c, k) => putOnTrack(s.track, c, 2000 + k * 30, 0));
      putOnTrack(s.track, me, 400, 0.2 * hand);
      // A little ahead, and on the side with more road.
      putOnTrack(s.track, other, 407, -2.6 * hand);
      me.vx = other.vx = 30;
      const rig = createRig();
      attend(rig.camera, s.cars);
      rig.salute(s.track, me, 0, DT);
      const [dx, dz] = [rig.camera.position.x - me.x, rig.camera.position.z - me.z];
      expect((dz * Math.cos(me.a) - dx * Math.sin(me.a)) * hand).toBeGreaterThan(1);
    }
  });

  it.each(['monaco', 'monza'] as const)('opens a race at %s with four pictures, clear of every car, and lands on the driving view', id => {
    const s = field(id, false);
    const rig = createRig();
    const me = s.cars[s.player];
    const was = rig.camera.position.clone();
    let cuts = 0;
    for (let f = 0; f <= 330; f++) {
      was.copy(rig.camera.position);
      if (rig.intro(s.track, me, f / 330)) {
        cuts++;
        rig.snap();
      } else expect(rig.camera.position.distanceTo(was)).toBeLessThan(0.35);
      for (const c of s.cars) {
        const dx = rig.camera.position.x - c.x;
        const dz = rig.camera.position.z - c.z;
        const along = Math.abs(dx * Math.cos(c.a) + dz * Math.sin(c.a));
        const beside = Math.abs(-dx * Math.sin(c.a) + dz * Math.cos(c.a));
        expect(along < 2.6 && beside < 1.15).toBe(false);
      }
    }
    expect(cuts).toBe(4);
    was.copy(rig.camera.position);
    rig.follow(s.track, me, DT, false);
    expect(rig.camera.position.distanceTo(was)).toBeLessThan(0.05);
  });
});

describe('the opening of a race', () => {
  it.each(SEASON.map((id, n) => [id, n] as const))('has four pictures at %s, none of them out of a wall, a car or the ground, wherever the player stands', (id, n) => {
    const t = buildTrack(id);
    for (const [k, place] of [2, 1, 16, 5, 9, 15].entries()) {
      const rest = entriesOf(newCareer()).filter(e => !e.player);
      const field = [...rest.slice(0, place - 1), entriesOf(newCareer()).find(e => e.player)!, ...rest.slice(place - 1)];
      const s = createSession(t, { mode: 'race', laps: 3, entries: field, difficulty: 'pro', seed: 1, toll: 'none' });
      const me = s.cars[s.player];
      const foe = k % 3 ? s.cars[(place + 3) % 16 === s.player ? 0 : (place + 3) % 16] : null;
      for (const aspect of [390 / 844, 844 / 390]) for (const luck of n % 2 ? [k, k + 4] : [k + 2, k + 6]) {
        const rig = createRig();
        rig.camera.aspect = aspect;
        const cuts: number[] = [];
        for (let f = 0; f <= 330; f++) {
          if (rig.intro(t, me, f / 330, { cars: s.cars, luck, foe })) {
            cuts.push(f);
            rig.snap();
          }
          const { x, y, z } = rig.camera.position;
          const name = `from ${place}, luck ${luck}, at ${f}`;
          if (f === 200) {
            // The player's own car from all but beside it, cockpit and three wheels of it at the least, on a phone held upright as well.
            rig.camera.updateMatrixWorld();
            const seen = [[1.45, 0.8], [1.45, -0.8], [-1.3, 0.8], [-1.3, -0.8], [0, 0]].map(([ahead, out]) => new THREE.Vector3(me.x + Math.cos(me.a) * ahead - Math.sin(me.a) * out, me.y + 0.4, me.z + Math.sin(me.a) * ahead + Math.cos(me.a) * out).project(rig.camera));
            expect(Math.abs(seen[4].x), name).toBeLessThan(0.5);
            expect(seen.slice(0, 4).filter(p => Math.abs(p.x) < 1).length, name).toBeGreaterThanOrEqual(3);
          }
          for (const c of s.cars) {
            const [dx, dz] = [x - c.x, z - c.z];
            const along = Math.abs(dx * Math.cos(c.a) + dz * Math.sin(c.a)) - 2.4;
            const beside = Math.abs(-dx * Math.sin(c.a) + dz * Math.cos(c.a)) - 1.1;
            // Its own chase view stands closer to a car behind it than a film may.
            if (f < 330 * OPENING[2]) expect(Math.hypot(Math.max(0, along), Math.max(0, beside)), name).toBeGreaterThan(0.6);
          }
          let i = 0;
          let near = Infinity;
          for (let j = -120; j < 60; j++) {
            const m = (j + 2 * t.n) % t.n;
            const far = Math.hypot(x - t.x[m], z - t.z[m]);
            if (far < near) [i, near] = [m, far];
          }
          const d = (z - t.z[i]) * t.tx[i] - (x - t.x[i]) * t.tz[i];
          expect(d, name).toBeGreaterThan(-t.wallL[i] + 0.3);
          expect(d, name).toBeLessThan(t.wallR[i] - 0.3);
          expect(y - groundY(t, i * DS, d), name).toBeGreaterThan(0.25);
        }
        expect(cuts, `from ${place}`).toHaveLength(4);
        // None of them a glimpse, at five and a half seconds for the lot.
        [...cuts.slice(1), 330].forEach((f, q) => expect(f - cuts[q]).toBeGreaterThan(55));
      }
    }
  });
});

const broken = (...parts: Part[]) => {
  const c = newCondition();
  for (const p of parts) c.parts[p] = 0;
  return jobs(c);
};
/** The whole of a stop as the crew's own rules have it. */
const now = (c: Racer, hand: number): Scene => {
  const p = c.pit!;
  const e = workClock(p);
  return scene({ e, T: p.total - p.late, plan: planOf(c.health, hand < 0), dx: p.off, dz: 0, togo: 0, go: 0, held: p.held, now: e });
};
/** The middles of their heads. */
const heads = (q: Scene): [number, number, number][] => q.asks.map(a => {
  const [l, r] = [shoulder(a, -1), shoulder(a, 1)];
  return [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 + 0.24, (l[2] + r[2]) / 2];
});
/** Everybody and everything about the car at that moment, from the middle of it: heads, and the wings that are being carried. */
const about = (c: Racer, hand: number): [number, number, number][] => {
  const q = now(c, hand);
  const wings = [q.wings.nose, q.wings.tail].flatMap(w => [w.old, w.fresh]).flatMap(w => (w ? [w.slice(0, 3) as [number, number, number]] : []));
  return [...heads(q), ...wings];
};

describe('the pictures of a stop', () => {
  /** Every stop there can be: each wing whole, bent or gone, a wheel and the engine likewise. */
  const HEALTH = [1, 0.5, 0];
  const stops = HEALTH.flatMap(frontWing => HEALTH.flatMap(rearWing => HEALTH.flatMap(fl => [1, 0].flatMap(rr => [1, 0].map(engine => ({ frontWing, rearWing, fl, rr, engine }))))));
  it.each([['a screen that is wide', false], ['a phone held upright', true]])('show whatever is broken being mended, and nothing too shortly to be read, on %s', (_, tall) => {
    for (const parts of stops) for (const off of [0, 1, -2, MARKS.long, -MARKS.short]) {
      const name = `${JSON.stringify(parts)} at ${off}`;
      const c = newCondition();
      Object.assign(c.parts, parts);
      const [list, plan] = [jobs(c), planOf(c)];
      const late = lateFor(off);
      const total = late + stopTime(list);
      const p: PitStop = { phase: 'stop', left: total, total, jobs: list, off, late, held: false };
      const seen: { take: string; for: number }[] = [];
      const at: [number, string][] = [];
      for (; p.left > 0; p.left -= DT) {
        const take = takeOf(p, tall, plan);
        at.push([workClock(p), take]);
        if (seen.at(-1)?.take === take) seen.at(-1)!.for += DT;
        else seen.push({ take, for: DT });
      }
      // A car that has to be pushed is seen being pushed, if that takes long enough to be looked at; after that it is told as any other.
      const pushed = lateFor(off) > 1.5;
      expect(seen.findIndex(q => q.take === 'push'), name).toBe(pushed ? 1 : -1);
      if (pushed) expect(seen.splice(1, 1)[0].for, name).toBeGreaterThan(1.26);
      const on = (from: number, until: number): string[] => [...new Set(at.filter(([e]) => e > from && e < until).map(q => q[1]))];
      const times = wingTimes(plan);
      const both = times.front && times.rear;
      const lame = parts.fl < 1 || parts.rr < 1;
      // The new one comes, is on, and is done up; and with two of them so is either old one seen to go.
      for (const [take, w] of [['nose', times.front], ['tail', times.rear]] as const) {
        expect(seen.some(q => q.take === take), name).toBe(w !== null);
        if (!w) continue;
        const bent = (take === 'nose' ? plan.front : plan.rear) === 'bent';
        expect(on(w.home - 0.6, w.home + 0.28), `${take} on, ${name}`).toEqual([take]);
        if (!lame) expect(on(w.home, w.home + 0.6), `${take} done up, ${name}`).toEqual([take]);
        if (both && bent) expect(on(w.off - 0.13, w.off + 0.5), `${take} off, ${name}`).toEqual([take]);
      }
      // With only the one of them to see to, it is watched going from the first second, and everybody after that.
      for (const [take, w] of [['nose', times.front], ['tail', times.rear]] as const) if (w && !both && !tall && !lame) {
        expect(seen[1].take, name).toBe(take);
        expect(on(Math.max(0.35, w.off - 0.5), w.off + 1), `${take} off, ${name}`).toEqual([take]);
        // The rear one that is gone is on again too soon for anything else.
        expect(seen[2].take, name).toBe(plan.engine ? 'engine' : take === 'tail' && plan.rear === 'gone' ? 'own' : 'wheels');
      }
      // Six pictures and home where all of it is broken, and each of them long enough to be read.
      expect(seen.length - 1, name).toBeLessThanOrEqual(both ? (lame && parts.engine < 1 ? 7 : 6) : 4);
      // The first of them is the end of the drive in, and cuts to nothing.
      // Of a stop for tyres alone the first is always the same and is known by heart, and may be shorter.
      const plain = !times.front && !times.rear && !lame && parts.engine === 1;
      for (const q of seen.slice(1)) expect(q.for, `${q.take} of ${name}`).toBeGreaterThan(plain && q.take === 'wheels' ? 0.9 : q.take === 'own' ? 1.17 : 1.26);
      expect(plain ? seen.length : 4, name).toBe(4);
      expect(seen[0].take).toBe('own');
      expect(seen.at(-1)!.take).toBe('own');
      // An engine has a picture of its own wherever there is a moment for it, and else a good part of the tail's (below), which he is in.
      const mended = seen.filter(q => q.take === 'engine').reduce((sum, q) => sum + q.for, 0);
      if (parts.engine === 1) expect(mended, name).toBe(0);
      else if (!both) expect(mended, name).toBeGreaterThan(1.26);
      else expect(mended > 1.26 || (parts.rearWing === 0 && at.filter(([e, take]) => take === 'tail' && e > 0.95 + (parts.frontWing ? 1.9 : 0)).length * DT > 1), name).toBe(true);
      // Whoever is shown at the corner is at work on it for as long as it takes to see that, and no stop waits for a picture of nothing.
      const shown = at.filter(q => q[1] === 'corner').map(q => q[0]);
      if (shown.length && !plain) {
        expect(lame, name).toBe(true);
        const k = cornerOf(plan);
        const works = shown.filter(e => scene({ e, T: total - late, plan, dx: off, dz: 0, togo: 0, go: 0, held: false, now: e }).wheels[k].off || e < seconds(plan).wheels[k] - 1.58);
        expect(works.length * DT, `at the corner, ${name}`).toBeGreaterThan(0.65);
      } else if (parts.fl === 0) expect.unreachable(`a front wheel gone and nobody seen to mend it: ${name}`);
    }
    expect(HOME).toBeGreaterThanOrEqual(1);
  });

  it.each(['fl', 'fr', 'rl', 'rr'] as const)('open on the bare hub of a car that has lost its %s wheel, in the middle of the picture and past nobody', w => {
    for (const id of ['montmelo', 'interlagos'] as const) for (const aspect of [1.78, 0.46]) {
      const s = field(id, false);
      const me = s.cars[s.player];
      const hand = pitSide(s.track);
      me.health.parts[w] = 0;
      const list = jobs(me.health);
      const total = stopTime(list);
      const p: PitStop = (me.pit = { phase: 'stop', left: total, total, jobs: list, off: 0, late: 0, held: false });
      Object.assign(me, { x: 0, y: 0, z: 0, a: 0 });
      const rig = createRig();
      rig.camera.aspect = aspect;
      const hub = HUBS[cornerOf(planOf(me.health, hand < 0))];
      let seen = 0;
      for (let e = 0; e < 1.4; e += DT) {
        p.left = total - e;
        rig.box(me, e / total, hand, s.track, DT);
        if (takeOf(p, aspect < 0.75, planOf(me.health, hand < 0)) === 'own') continue;
        rig.camera.updateMatrixWorld();
        rig.camera.updateProjectionMatrix();
        const eye = rig.camera.position.clone();
        const at = new THREE.Vector3(hub[0], hub[1], hub[2] * hand);
        const far = at.distanceTo(eye);
        const on = at.clone().project(rig.camera);
        expect(Math.max(Math.abs(on.x), Math.abs(on.y)), `${id} at ${e.toFixed(2)}`).toBeLessThan(0.6);
        // Near enough for a bare hub to be told from a wheel.
        expect(far * Math.tan((rig.camera.fov * Math.PI) / 360)).toBeLessThan(2);
        const line = at.clone().sub(eye).normalize();
        const clear = heads(now(me, hand)).every(([x, y, z]) => {
          const off = new THREE.Vector3(x, y, z * hand).sub(eye);
          const f = off.dot(line);
          return f < 0 || f > far - 0.1 || off.sub(line.clone().multiplyScalar(f)).length() > 0.14;
        });
        if (clear) seen += DT;
      }
      expect(seen, `${id} at ${aspect}`).toBeGreaterThan(0.8);
    }
  });

  it('show the lid in the engine opened and shut wherever the engine has a picture, and a snag for as long as it lasts', () => {
    for (const parts of stops) for (const tall of [false, true]) if (parts.engine === 0) {
      const c = newCondition();
      Object.assign(c.parts, parts);
      const [list, plan] = [jobs(c), planOf(c)];
      const total = stopTime(list);
      const p: PitStop = { phase: 'stop', left: total, total, jobs: list, off: 0, late: 0, held: false };
      if (!lidSide(plan)) continue;
      const mends = mendsAt(p, plan);
      const during = new Set<string>();
      for (let u = 0; u < LID.shut; u += 0.02) during.add(takeOf({ ...p, left: total - mends - u }, tall, plan));
      const told = story(p, tall, plan, 0).some(q => q[0] === 'engine');
      if (told) expect([...during], `${JSON.stringify(parts)}, tall ${tall}`).toEqual(['engine']);
      else expect([...during], `${JSON.stringify(parts)}, tall ${tall}`).toEqual(['tail']);
    }
    // A corner whose nut has not taken is what there is to see from then until it has, whichever picture had been next.
    const c = newCondition();
    const plan = planOf(c);
    const total = stopTime(jobs(c));
    for (const tall of [false, true]) for (let w = 0; w < 4; w++) {
      const p: PitStop = { phase: 'stop', left: total, total, jobs: jobs(c), off: 0, late: 0, held: false };
      expect(turned(SNAGGED(w), tall)).toEqual({ take: 'corner', w });
      for (let e = 2.2; e < 2.72; e += 0.02) expect(takeOf({ ...p, left: total - e }, tall, plan, SNAGGED(w)), `corner ${w} at ${e.toFixed(2)}`).toBe('corner');
    }
  });

  it.each(['montmelo', 'montreal'] as const)('show the board and the driver in the first of them, with no head and no air line before either, at %s', id => {
    const s = field(id, false);
    const me = s.cars[s.player];
    const hand = pitSide(s.track);
    Object.assign(me, { x: 0, y: 0, z: 0, a: 0 });
    const total = stopTime(jobs(me.health));
    const p: PitStop = (me.pit = { phase: 'stop', left: total, total, jobs: jobs(me.health), off: 0, late: 0, held: false });
    const rig = createRig();
    rig.camera.aspect = 1.78;
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    let looks = 0;
    for (let e = -2; e < 1.05; e += DT) {
      p.left = total - Math.max(0, e);
      const q = scene({ e, T: total, plan: planOf(me.health, hand < 0), dx: 0, dz: 0, togo: Math.max(0, -e * 10), go: 0, held: false, now: e });
      walk(men, q.asks, DT);
      if (e < 0.35 || takeOf(p) !== 'wheels') continue;
      looks++;
      rig.box(me, e / total, hand, s.track, DT);
      rig.camera.updateMatrixWorld();
      rig.camera.updateProjectionMatrix();
      const eye = rig.camera.position;
      const to = (v: readonly number[]): THREE.Vector3 => new THREE.Vector3(v[0], v[1], v[2] * hand);
      /** How far a point is from the line to what is looked at, m, if it is nearer than that. */
      const before = (v: THREE.Vector3, what: THREE.Vector3): number => {
        const way = what.clone().sub(eye);
        const f = v.clone().sub(eye).dot(way) / way.lengthSq();
        return f > 0 && f < 0.98 ? v.distanceTo(eye.clone().addScaledVector(way, f)) : 9;
      };
      const disc = to(q.board.tip);
      const [across, up] = (v => [Math.abs(v.x), Math.abs(v.y)])(disc.clone().project(rig.camera));
      expect(Math.max(across, up), `the board at ${e.toFixed(2)}`).toBeLessThan(0.98);
      // The middle of the disc, where the word is; a head is some twenty centimetres wide.
      for (const h of heads({ ...q, asks: men } as unknown as Scene)) expect(before(to(h), disc), `a head before the board at ${e.toFixed(2)}`).toBeGreaterThan(0.16);
      const helmet = to([-0.42, 0.93, 0]);
      const front = HUBS.findIndex(h => h[0] > 0 && h[2] < 0);
      const [a, b] = [to([GANTRY.x, GANTRY.y, -GANTRY.z]), to(q.wheels[front].gun.at)];
      for (let f = 0; f <= 1; f += 0.02) expect(before(a.clone().lerp(b, f), helmet), `an air line before the driver at ${e.toFixed(2)}`).toBeGreaterThan(0.14);
    }
    expect(looks).toBeGreaterThan(30);
  });

  it('look at the nut that did not take, and have the turn that was due for the stop after it', () => {
    const s = field('montmelo', false);
    const me = s.cars[s.player];
    const plan = planOf(me.health, pitSide(s.track) < 0);
    const off = Array.from({ length: 60 }, (_, k) => k * 0.005).find(q => snagOf(q, plan) >= 0)!;
    const total = stopTime(jobs(me.health));
    /** Where the camera is at the end of the work, stop after stop. */
    const films = (offs: number[]): string[] => {
      const rig = createRig();
      rig.camera.aspect = 1.78;
      rig.turn = 0;
      return offs.map(at => {
        me.pit = { phase: 'stop', left: total - 2.5, total, jobs: jobs(me.health), off: at, late: 0, held: false };
        rig.box(me, 0.5, pitSide(s.track), s.track, 0);
        return rig.camera.position.toArray().map(v => v.toFixed(3)).join();
      });
    };
    const plain = films([0, 0, 0]);
    const odd = films([0, off, 0]);
    expect(new Set(plain).size).toBe(3);
    expect(odd[0]).toBe(plain[0]);
    expect(odd[2]).toBe(plain[1]);
    expect(snagOf(0, plan)).toBe(-1);
  });

  it.each([['a screen that is wide', 1.78], ['a phone held upright', 0.46]])('show hands at work on the engine whatever else is broken, on %s', (_, aspect) => {
    const s = field('montmelo', false);
    const me = s.cars[s.player];
    for (const frontWing of [1, 0.5, 0]) for (const rearWing of [1, 0.5, 0]) for (const [fl, rr] of [[1, 1], [0, 1], [1, 0.5]]) {
      Object.assign(me.health.parts, { frontWing, rearWing, fl, rr, engine: 0 });
      const [list, plan] = [jobs(me.health), planOf(me.health)];
      const total = stopTime(list);
      const p: PitStop = (me.pit = { phase: 'stop', left: total, total, jobs: list, off: 0, late: 0, held: false });
      const rig = createRig();
      rig.camera.aspect = aspect;
      const men = Array.from({ length: CREW }, (_, i) => stand(i));
      const to = ([x, y, z]: readonly number[]): THREE.Vector3 => new THREE.Vector3(me.x + Math.cos(me.a) * x - Math.sin(me.a) * z, me.y + y, me.z + Math.sin(me.a) * x + Math.cos(me.a) * z);
      let [run, best] = [0, 0];
      for (let e = -1.5; e < total; e += 1 / 30) {
        p.left = total - Math.max(0, e);
        walk(men, scene({ e, T: total, plan, dx: 0, dz: 0, togo: Math.max(0, -e * 10), go: 0, held: false, now: e }).asks, 1 / 30);
        if (e < 0.02 || takeOf(p, aspect < 0.75, plan) === 'own') {
          run = 0;
          continue;
        }
        rig.box(me, e / total, 1, s.track, 1 / 30);
        rig.camera.updateMatrixWorld();
        rig.camera.updateProjectionMatrix();
        const shown = men.some(m => [m.left, m.right].some(h => {
          if (!h || Math.hypot(h[0] + 0.85, h[2]) > 0.62 || h[1] < 0.7 || h[1] > 1.2) return false;
          const at = to(h);
          const v = at.clone().project(rig.camera);
          if (v.z > 1 || Math.abs(v.x) > 0.95 || v.y > 0.85 || v.y < -0.95) return false;
          const line = new THREE.Line3(rig.camera.position, at);
          // Nobody's head before it.
          return men.every(q => {
            const [l, r] = [shoulder(q, -1), shoulder(q, 1)];
            const head = to([(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 + 0.22, (l[2] + r[2]) / 2]);
            return line.closestPointToPoint(head, true, new THREE.Vector3()).distanceTo(head) > 0.13;
          });
        }));
        run = shown ? run + 1 / 30 : 0;
        best = Math.max(best, run);
      }
      // As long as it takes to see what somebody is doing.
      expect(best, `${frontWing} ${rearWing} ${fl} ${rr}`).toBeGreaterThan(0.7);
    }
  });

  it.each([['rearWing', 0.5], ['rearWing', 0], ['frontWing', 0.5], ['frontWing', 0]] as const)('show hands at work on the %s at %f, and nobody big before them', (part, health) => {
    for (const id of ['montmelo', 'interlagos'] as const) {
      const s = field(id, false);
      const me = s.cars[s.player];
      me.health.parts[part] = health;
      const hand = pitSide(s.track);
      const list = jobs(me.health);
      const total = stopTime(list);
      const p: PitStop = (me.pit = { phase: 'stop', left: total, total, jobs: list, off: 0, late: 0, held: false });
      const rig = createRig();
      rig.camera.aspect = 1.78;
      const men = Array.from({ length: CREW }, (_, i) => stand(i));
      const to = ([x, y, z]: readonly number[]): THREE.Vector3 => new THREE.Vector3(me.x + Math.cos(me.a) * x - Math.sin(me.a) * z * hand, me.y + y, me.z + Math.sin(me.a) * x + Math.cos(me.a) * z * hand);
      const mine = part === 'rearWing' ? [16, 19, 21] : [18, 15, 20, 17];
      let [works, seen] = [0, 0];
      for (let e = -2; e < total - 1.3; e += DT) {
        p.left = total - Math.max(0, e);
        const q = now(me, hand);
        if (e < 0) Object.assign(q, scene({ e, T: total, plan: planOf(me.health, hand < 0), dx: 0, dz: 0, togo: -e * 10, go: 0, held: false, now: e }));
        walk(men, q.asks, DT);
        if (e < 0.3) continue;
        rig.box(me, e / total, hand, s.track, DT);
        const take = takeOf(p, false, planOf(me.health, hand < 0));
        if (take !== 'nose' && take !== 'tail') continue;
        rig.camera.updateMatrixWorld();
        rig.camera.updateProjectionMatrix();
        for (const i of men.keys()) if (!mine.includes(i)) {
          // From his hips to the top of his head and as wide as his shoulders, as much of it as is in the picture.
          const m = men[i];
          const [l, r] = [shoulder(m, -1), shoulder(m, 1)];
          const box = [l, r, [l[0], l[1] + 0.4, l[2]], [r[0], r[1] + 0.4, r[2]], [m.x, m.hip, m.z]].map(v => to(v).project(rig.camera));
          if (box.some(v => v.z > 1)) continue;
          const span = (k: 'x' | 'y'): number => Math.max(0, Math.min(1, Math.max(...box.map(v => v[k]))) - Math.max(-1, Math.min(...box.map(v => v[k]))));
          expect((span('x') * span('y')) / 4, `${i} at ${e.toFixed(2)}, ${id}`).toBeLessThan(0.1);
        }
        const busy = q.tools.filter(t => t.runs > 0.5 && t.out > 0.9);
        if (!busy.length) continue;
        works++;
        // The fist round one of them at least: well inside the picture, and no head or chest between it and us.
        seen += Number(busy.some(t => {
          const at = to(men[t.who][t.hand]!);
          const v = at.clone().project(rig.camera);
          if (Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.9) return false;
          const line = new THREE.Line3(rig.camera.position, at);
          return men.every(m => {
            const [l, r] = [shoulder(m, -1), shoulder(m, 1)];
            const chest = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, (l[2] + r[2]) / 2];
            return [[0.22, 0.14], [-0.12, 0.17]].every(([up, wide]) => {
              const c = to([chest[0], chest[1] + up, chest[2]]);
              return line.closestPointToPoint(c, true, new THREE.Vector3()).distanceTo(c) > wide;
            });
          });
        }));
      }
      expect(works * DT).toBeGreaterThan(0.6);
      expect(seen / works, id).toBeGreaterThan(0.85);
    }
  });

  it('show whoever pushes a car to its marks, from over the end that comes', () => {
    for (const off of [-2.5, 1.45]) {
      const s = field('montmelo', false);
      const me = s.cars[s.player];
      const list = jobs(me.health);
      const late = lateFor(off);
      const total = late + stopTime(list);
      const p: PitStop = (me.pit = { phase: 'stop', left: total, total, jobs: list, off, late, held: false });
      const rig = createRig();
      rig.camera.aspect = 1.78;
      const men = Array.from({ length: CREW }, (_, i) => stand(i));
      let shown = 0;
      let slowest = 9;
      for (let since = 0; since < late + 0.2; since += DT) {
        p.left = total - since;
        const e = workClock(p);
        const way = shoved(off, late, 0, 99) - shoved(off, late, 0, since);
        const pushing = Math.abs(way) > 0.05;
        const q = scene({ e, T: total - late, plan: planOf(me.health), dx: off, dz: 0, togo: 0, go: 0, held: false, now: e, late, push: way });
        walk(men, q.asks, DT);
        rig.box(me, since / total, 1, s.track, DT);
        if (takeOf(p, false, planOf(me.health)) !== 'push' || !pushing || since < 1.1) continue;
        rig.camera.updateMatrixWorld();
        rig.camera.updateProjectionMatrix();
        const mine = heads({ ...q, asks: men } as unknown as Scene).filter((_, i) => [1, 4, 7, 10, ...(off < 0 ? [19, 21] : [18, 20])].includes(i));
        const there = mine.map(h => new THREE.Vector3(me.x + Math.cos(me.a) * h[0] - Math.sin(me.a) * h[2], me.y + h[1], me.z + Math.sin(me.a) * h[0] + Math.cos(me.a) * h[2]).project(rig.camera)).filter(v => Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 && v.z < 1).length;
        slowest = Math.min(slowest, there);
        shown++;
      }
      expect(shown * DT).toBeGreaterThan(0.6);
      expect(slowest, `${off}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('look at the corner that is broken, from over the car, with the hub in the middle', () => {
    for (const tall of [false, true]) for (const [w, part] of (['fl', 'fr', 'rl', 'rr'] as const).entries()) {
      const c = newCondition();
      c.parts[part] = 0;
      const { from, to } = shotOf('corner', tall, planOf(c));
      expect(Math.hypot(to[0] - HUBS[w][0], to[2] - HUBS[w][2])).toBeLessThan(0.45);
      // Close to it, and not from behind the backs of those who are at it.
      expect(Math.hypot(...from.map((v, k) => v - HUBS[w][k]))).toBeLessThan(2.75);
      expect(Math.abs(from[2])).toBeLessThan(0.7);
    }
  });

  it('look at faces and not down on caps from close to a wheel, on a phone held upright', () => {
    const plan = planOf(newCondition());
    const list = jobs(newCondition());
    const total = stopTime(list);
    for (const turn of [0, 1, 2, 3]) {
      const q = shotOf('corner', true, plan, turn);
      const steep: number[] = [];
      let pictures = 0;
      const p: PitStop = { phase: 'stop', left: total, total, jobs: list, off: 0, late: 0, held: false };
      for (let e = 0; e < total; e += DT) {
        p.left = total - e;
        if (takeOf(p, true, plan, turn) !== 'corner') continue;
        pictures++;
        const camera = new THREE.PerspectiveCamera(q.fov[0] + ((q.fov[1] - q.fov[0]) * e) / total, 390 / 780);
        camera.position.set(...q.from);
        camera.lookAt(...q.to);
        camera.rotateX(0.09);
        camera.updateMatrixWorld();
        // Of those who are at that wheel: how far up from their heads one has to look to see whoever is filming.
        for (const h of heads(scene({ e, T: total, plan, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e }))) {
          const head = new THREE.Vector3(...h);
          const v = head.clone().project(camera);
          if (Math.max(Math.abs(v.x), Math.abs(v.y)) > 0.95 || v.z > 1 || head.distanceTo(camera.position) > 4) continue;
          steep.push((Math.atan2(q.from[1] - h[1], Math.hypot(q.from[0] - h[0], q.from[2] - h[2])) * 180) / Math.PI);
        }
      }
      steep.sort((a, b) => a - b);
      expect(steep.length / pictures, `heads at turn ${turn}`).toBeGreaterThan(2);
      expect(steep[steep.length >> 1], `turn ${turn}`).toBeLessThan(25);
      expect(steep.at(-1)!, `turn ${turn}`).toBeLessThan(38);
    }
  });

  it('close in on the board all through the count, on its side of the lane, and let go with the car', () => {
    for (const id of ['montmelo', 'interlagos'] as const) {
      const s = field(id, false);
      const me = s.cars[s.player];
      const list = jobs(newCondition());
      const total = stopTime(list);
      const p: PitStop = (me.pit = { phase: 'stop', left: 2.4, total, jobs: list, off: 0, late: 0, held: false });
      const rig = createRig();
      const seen = (left: number): { far: number; fov: number; board: number } => {
        while (p.left > left) {
          p.left -= DT;
          if (p.left > 1.35) rig.box(me, 1 - p.left / total, pitSide(s.track), s.track, DT);
          else rig.follow(s.track, me, DT, false);
        }
        rig.camera.updateMatrixWorld();
        rig.camera.updateProjectionMatrix();
        const v = rig.camera.position;
        const [x, z] = [3.3, -1.05 * pitSide(s.track)];
        const board = new THREE.Vector3(me.x + Math.cos(me.a) * x - Math.sin(me.a) * z, me.y + 1.12, me.z + Math.sin(me.a) * x + Math.cos(me.a) * z);
        return { far: v.distanceTo(new THREE.Vector3(me.x, me.y, me.z)), fov: rig.camera.fov, board: Math.abs(board.project(rig.camera).x) };
      };
      const [open, half, close] = [seen(1.2), seen(0.6), seen(0.02)];
      expect(open.far - half.far).toBeGreaterThan(0.25);
      expect(half.far - close.far).toBeGreaterThan(0.4);
      expect(open.fov - close.fov).toBeGreaterThan(4);
      expect(close.board).toBeLessThan(0.3);
      p.phase = 'out';
      p.left = 0;
      for (let k = 0; k < 36; k++) rig.follow(s.track, me, DT, false);
      expect(rig.camera.fov - close.fov).toBeGreaterThan(3);
    }
  });

  it('are never the same twice running of a stop for tyres, and show somebody\'s work from close to in every one of them', () => {
    const c = newCondition();
    const [list, plan] = [jobs(c), planOf(c)];
    const total = stopTime(list);
    const p: PitStop = { phase: 'stop', left: total, total, jobs: list, off: 0, late: 0, held: false };
    for (const tall of [false, true]) {
      const kinds = [0, 1, 2, 3, 4].map(turn => {
        let shown = 0;
        let what = '';
        for (p.left = total; p.left > 0; p.left -= DT) {
          const take = takeOf(p, tall, plan, turn);
          if (take === 'own' || take === 'wheels') continue;
          shown += DT;
          const q = shotOf(take, tall, plan, turn);
          what = `${take} ${q.from.map(v => v.toFixed(2))}`;
          // Of the wheel that is off, the hands that have it, the head of whoever that is and the gun: in the picture, all but the tops of heads.
          const e = workClock(p);
          const camera = new THREE.PerspectiveCamera(q.fov[0] + (q.fov[1] - q.fov[0]) * (1 - p.left / total), tall ? 390 / 780 : 16 / 9);
          camera.position.set(...q.from);
          camera.lookAt(...q.to);
          camera.updateMatrixWorld();
          const s = scene({ e, T: total, plan, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e });
          const on = (v: readonly number[]): boolean => {
            const n = new THREE.Vector3(...v).project(camera);
            return Math.max(Math.abs(n.x), Math.abs(n.y)) < 0.97;
          };
          const w = turned(turn, tall).w;
          if (take === 'corner' && e > (tall ? 1.8 : 1.55)) {
            for (const v of [s.wheels[w].fresh?.at ?? HUBS[w], s.wheels[w].gun.at]) expect(on(v), `${what} at ${e.toFixed(2)}, ${v.map(q => q.toFixed(2))}`).toBe(true);
          } else if (take === 'above') for (const v of HUBS) expect(on(v), `${what}, hub at ${v}`).toBe(true);
        }
        expect(shown, `${what || turn}`).toBeGreaterThan(1.5);
        return what;
      });
      expect(new Set(kinds.slice(0, 4)).size).toBe(4);
      expect(kinds[4]).toBe(kinds[0]);
    }
    // By the number of the stop, whichever car or race it is of.
    const rig = createRig();
    const s = field('montmelo', false);
    const me = s.cars[s.player];
    const turns: number[] = [];
    for (let n = 0; n < 5; n++) {
      me.pit = { ...p, left: total - 2 };
      for (let k = 0; k < 3; k++) (n < 3 ? rig : createRig()).box(me, 0.5, 1, s.track, DT);
      turns.push(rig.turn);
    }
    expect(turns.map(q => q - turns[0])).toEqual([0, 1, 2, 5, 8]);
  });

  /** A stop as it is driven, on a circuit with its pits on either hand, the picture as wide as that. */
  const film = (id: CircuitId, aspect: number, part: Part, health: number, look: (q: { rig: ReturnType<typeof createRig>; cut: boolean; s: ReturnType<typeof field>; moved: number; at: THREE.Vector3 }) => void): number => {
    const s = field(id, false, true);
    const me = s.cars[0];
    s.phase = 'live';
    const box = boxAt(TEAMS[me.entry.team].rank);
    putOnTrack(s.track, me, (s.track.length + box - 70) % s.track.length, laneOffset(s.track, box - 70, box));
    Object.assign(me, { lap: 0, dist: s.track.length + box - 70, vx: 26, boxing: true });
    me.health.parts[part] = health;
    const rig = createRig();
    rig.camera.aspect = aspect;
    const bot = lineDriver(0.93);
    const was = new THREE.Vector3();
    let cuts = 0;
    for (let f = 0; f < 60 * 25 && !(me.pit?.phase === 'out' && fromLine(s.track, me.place.s) > box + 40); f++) {
      for (let k = 0; k < 2; k++) tickSession(s, bot(s), DT / 2);
      const p = me.pit;
      was.copy(rig.camera.position);
      const from = { x: me.x, z: me.z };
      let cut = false;
      if (p?.phase === 'stop') cut = rig.box(me, 1 - p.left / p.total, pitSide(s.track), s.track, DT);
      else rig.follow(s.track, me, DT, false);
      if (cut) {
        cuts++;
        rig.snap();
      }
      const v = rig.camera.position;
      const dx = v.x - from.x;
      const dz = v.z - from.z;
      const at = new THREE.Vector3(dx * Math.cos(me.a) + dz * Math.sin(me.a), v.y - me.y, (dz * Math.cos(me.a) - dx * Math.sin(me.a)) * pitSide(s.track));
      if (f) look({ rig, cut, s, moved: v.distanceTo(was), at });
    }
    expect(me.pit?.phase).toBe('out');
    return cuts;
  };

  it.each([
    ['montmelo', 1.78, 'frontWing', 0.5], ['interlagos', 1.78, 'rearWing', 0.5], ['monaco', 0.46, 'frontWing', 0], ['montreal', 2.16, 'rearWing', 0], ['montmelo', 1.78, 'engine', 0.4], ['interlagos', 0.46, 'engine', 0.4]
  ] as const)('stay clear of the crew, the gantry and the wall at %s on a screen %f as wide as high with %s at %f, and never jump unsaid', (id, aspect, part, health) => {
    let shots = 0;
    const cuts = film(id, aspect, part, health, ({ rig, cut, s, moved, at }) => {
      const me = s.cars[0];
      if (!cut) expect(moved, 'a jump').toBeLessThan(0.9);
      if (me.pit?.phase !== 'stop') return;
      const far = Math.hypot(at.x, at.y, at.z);
      expect(far).toBeGreaterThan(2.6);
      // An upright phone steps back for the end of the count, to have all four arms in the picture.
      expect(far).toBeLessThan(aspect < 0.75 ? 11.3 : 9.5);
      for (const [x, y, z] of about(me, pitSide(s.track))) expect(Math.hypot(at.x - x, at.y - y, at.z - z)).toBeGreaterThan(0.9);
      // The beams reach from over the lane's edge to the garage.
      for (const x of [GANTRY.x, -GANTRY.x]) if (at.z > -1.4) expect(Math.max(Math.abs(at.x - x), Math.abs(at.y - 3.15))).toBeGreaterThan(0.5);
      // On this side of the pit wall, and above whoever comes by.
      expect(at.z).toBeGreaterThan(-7.6);
      if (at.z < -2.4) expect(at.y).toBeGreaterThan(1.8);
      // What it is about is in the picture: the car's middle, or the end of it that is being changed.
      rig.camera.updateMatrixWorld();
      rig.camera.updateProjectionMatrix();
      const end = { nose: 2.2, tail: -2.1, engine: -1.1, wheels: 0, corner: 0, above: 0, push: -2.1, own: 0 }[takeOf(me.pit, aspect < 0.75, planOf(me.health))];
      const seen = new THREE.Vector3(me.x + Math.cos(me.a) * end, me.y + 0.5, me.z + Math.sin(me.a) * end).project(rig.camera);
      expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(end ? 0.55 : 1);
      shots++;
    });
    expect(cuts).toBeGreaterThanOrEqual(2);
    // A wing that comes off, all of them, and the new one.
    expect(cuts).toBeLessThanOrEqual(part !== 'engine' && (part === 'frontWing' || health > 0) && aspect > 1 ? 4 : 3);
    expect(shots).toBeGreaterThan(250);
  });

  it('show the wing that is being changed', () => {
    const rig = createRig();
    const s = field('montmelo', false);
    const me = s.cars[s.player];
    for (const [list, ahead] of [[broken('frontWing'), 1.9], [broken('rearWing'), -2]] as const) {
      for (const p of ['frontWing', 'rearWing'] as const) me.health.parts[p] = list.some(q => q.part === p) ? 0.5 : 1;
      me.pit = { phase: 'stop', left: HOME + 0.4, total: stopTime(list), jobs: list, off: 0, late: 0, held: false };
      rig.box(me, 0.5, 1, s.track);
      rig.camera.updateMatrixWorld();
      const at = new THREE.Vector3(me.x + Math.cos(me.a) * ahead, me.y + 0.5, me.z + Math.sin(me.a) * ahead).project(rig.camera);
      expect(Math.hypot(at.x, at.y)).toBeLessThan(0.45);
    }
  });

  it.each([0.5, 0])('leave the board to be read while a new nose is carried in past it and whoever brought it gets up again, %f', health => {
    const s = field('montmelo', false);
    const me = s.cars[s.player];
    me.health.parts.frontWing = health;
    const list = jobs(me.health);
    const total = stopTime(list);
    const done = list.find(q => q.part === 'frontWing')!.seconds;
    const world = ([x, y, z]: readonly number[]): THREE.Vector3 => new THREE.Vector3(me.x + Math.cos(me.a) * x - Math.sin(me.a) * z, me.y + y, me.z + Math.sin(me.a) * x + Math.cos(me.a) * z);
    const rig = createRig();
    rig.camera.aspect = 1.78;
    let [worst, when, seen] = [0, 0, 0];
    const him = stand(14);
    for (let e = Math.max(0.4, done - 7); e < done - 1.4; e += 0.05) {
      me.pit = { phase: 'stop', left: total - e, total, jobs: list, off: 0, late: 0, held: false };
      rig.box(me, e / total, 1, s.track);
      rig.camera.updateMatrixWorld();
      rig.camera.updateProjectionMatrix();
      const q = now(me, 1);
      const { fresh } = q.wings.nose;
      const eye = rig.camera.position;
      if (!fresh) continue;
      const mid = world(q.board.tip).project(rig.camera);
      if (Math.max(Math.abs(mid.x), Math.abs(mid.y)) > 0.95) continue;
      seen++;
      // Nor does he put his own free hand over the word.
      walk([him], [q.asks[14]], 0.05);
      const [palm, tip] = [him.right!, q.board.tip].map(v => world(v));
      const sight = tip.clone().sub(eye);
      const f = palm.clone().sub(eye).dot(sight) / sight.lengthSq();
      if (e > 1.3 && f < 1 && gapOf(him.right!, q.board.grip) > 0.3) expect(palm.distanceTo(eye.clone().addScaledVector(sight, f)), `his hand at ${e.toFixed(2)}`).toBeGreaterThan(0.27);
      // The wing from end to end, a hand's breadth thick, and everybody's head and shoulders.
      const ends = Array.from({ length: 15 }, (_, k) => (k - 7) * 0.1).map(z => world([fresh[0] + Math.sin(fresh[3]) * z, fresh[1], fresh[2] + Math.cos(fresh[3]) * z]));
      const things = [...ends.map(v => [v, 0.1] as const), ...heads(q).filter((_, i) => i !== 14).flatMap(h => [[world(h), 0.13], [world([h[0], h[1] - 0.32, h[2]]), 0.2]] as const)];
      let hidden = 0;
      for (let k = 0; k < 60; k++) {
        const r = 0.25 * Math.sqrt((k + 0.5) / 60);
        const p = world([q.board.tip[0], q.board.tip[1] + r * Math.sin(k * 2.4), q.board.tip[2] + r * Math.cos(k * 2.4)]);
        const way = p.clone().sub(eye);
        if (things.some(([v, wide]) => ((f: number) => f > 0 && f < 0.97 && v.distanceTo(eye.clone().addScaledVector(way, f)) < wide)(v.clone().sub(eye).dot(way) / way.lengthSq()))) hidden++;
      }
      if (hidden / 60 > worst) [worst, when] = [hidden / 60, e - done];
    }
    expect(seen).toBeGreaterThan(30);
    expect(worst, `${when.toFixed(2)} s before it is home`).toBeLessThan(0.25);
  });

  it.each([['frontWing', 0.5], ['frontWing', 0], ['rearWing', 0.5], ['rearWing', 0]] as const)('see the %s at %f put on, past nobody\'s head', (part, health) => {
    const s = field('montmelo', false);
    const me = s.cars[s.player];
    me.health.parts[part] = health;
    const list = jobs(me.health);
    const total = stopTime(list);
    const done = list.find(q => q.part === part)!.seconds;
    const world = ([x, y, z]: readonly number[]): THREE.Vector3 => new THREE.Vector3(me.x + Math.cos(me.a) * x - Math.sin(me.a) * z, me.y + y, me.z + Math.sin(me.a) * x + Math.cos(me.a) * z);
    for (const aspect of [1.78, 0.46, 2.16]) {
      const rig = createRig();
      rig.camera.aspect = aspect;
      let carried = 0;
      // The last of the way to the car, and until it is home.
      for (let e = done - 2.7; e < done - 1.4; e += 0.05) {
        me.pit = { phase: 'stop', left: total - e, total, jobs: list, off: 0, late: 0, held: false };
        rig.box(me, e / total, 1, s.track);
        rig.camera.updateMatrixWorld();
        rig.camera.updateProjectionMatrix();
        const q = now(me, 1);
        const { fresh } = q.wings[part === 'frontWing' ? 'nose' : 'tail'];
        const wing = world(fresh ?? (part === 'frontWing' ? [2.25, 0.25, 0] : [-2.1, 0.85, 0]));
        if (fresh) carried++;
        const on = wing.clone().project(rig.camera);
        expect(Math.max(Math.abs(on.x), Math.abs(on.y)), `${e.toFixed(2)} at ${aspect}`).toBeLessThan(0.8);
        for (const h of heads(q)) {
          const head = world(h);
          const far = head.distanceTo(rig.camera.position);
          if (far > wing.distanceTo(rig.camera.position) - 0.1) continue;
          // How far from the line of sight to the middle of the wing the head is, in metres where the head is.
          const line = wing.clone().sub(rig.camera.position).normalize();
          const off = head.clone().sub(rig.camera.position);
          expect(off.sub(line.multiplyScalar(off.dot(line))).length(), `somebody in the way ${(done - e).toFixed(2)} s before it is done`).toBeGreaterThan(0.17);
        }
      }
      expect(carried).toBeGreaterThan(5);
    }
  });

  it('hold the whole of what is being changed on a phone held upright, below the card', () => {
    const s = field('montmelo', false);
    const me = s.cars[s.player];
    for (const [part, ends] of [
      ['frontWing', [[2.35, 0.3, 0.8], [2.35, 0.3, -0.8]]], ['rearWing', [[-2.1, 0.9, 0.8], [-2.1, 0.9, -0.8]]], ['engine', [[-0.85, 0.75, 0.6], [-1.45, 0.75, 0.3], [-0.85, 0.75, -0.6]]]
    ] as [Part, [number, number, number][]][]) for (const aspect of [0.46, 0.5, 0.56]) {
      const list = broken(part);
      const total = stopTime(list);
      me.health.parts = { ...newCondition().parts, [part]: 0.3 };
      const rig = createRig();
      rig.camera.aspect = aspect;
      for (const left of [HOME + 0.1, HOME + 1.4]) {
        me.pit = { phase: 'stop', left, total, jobs: list, off: 0, late: 0, held: false };
        rig.box(me, 1 - left / total, 1, s.track);
        rig.camera.updateMatrixWorld();
        for (const [x, y, z] of ends) {
          const at = new THREE.Vector3(me.x + Math.cos(me.a) * x - Math.sin(me.a) * z, me.y + y, me.z + Math.sin(me.a) * x + Math.cos(me.a) * z).project(rig.camera);
          expect(Math.abs(at.x), `${part} at ${aspect}`).toBeLessThan(1);
          expect(at.y).toBeLessThan(0.7);
          expect(at.y).toBeGreaterThan(-0.95);
        }
      }
    }
  });

  it.each(['montmelo', 'interlagos'] as const)('lets whoever sits in the car at %s feel every wheel go home, by a few millimetres and no more', id => {
    const s = field(id, false);
    const me = s.cars[s.player];
    const [c, side] = [newCondition(), pitSide(s.track)];
    me.health = c;
    const list = jobs(c);
    const total = stopTime(list);
    const p: PitStop = (me.pit = { phase: 'stop', left: total, total, jobs: list, off: 0, late: 0, held: false });
    const rig = createRig();
    rig.view = 'cockpit';
    const at = (): THREE.Vector3 => {
      p.left -= 1 / 240;
      rig.follow(s.track, me, 1 / 240, false);
      return rig.camera.position.clone();
    };
    const rest = at();
    const hubs = knocks(p, c, side).filter(q => q.noise === 'hub').map(q => q.at);
    expect(hubs).toHaveLength(4);
    let [most, felt] = [0, 0];
    let was = rest;
    while (workClock(p) < 3) {
      const v = at();
      most = Math.max(most, v.distanceTo(rest));
      const e = workClock(p);
      if (hubs.some(h => h > e - 1 / 240 && h <= e) && v.distanceTo(was) > 0.0012) felt++;
      was = v;
    }
    expect(felt).toBeGreaterThanOrEqual(3);
    expect(most).toBeGreaterThan(0.002);
    expect(most).toBeLessThan(0.007);
  });

  it('has those who cheer in the picture as the car goes, on a phone held upright', () => {
    for (const id of ['montmelo', 'interlagos'] as const) {
      const s = field(id, false, true);
      const me = s.cars[0];
      s.phase = 'live';
      const box = boxAt(TEAMS[me.entry.team].rank);
      putOnTrack(s.track, me, (s.track.length + box - 70) % s.track.length, laneOffset(s.track, box - 70, box));
      Object.assign(me, { lap: 0, dist: s.track.length + box - 70, vx: 26, boxing: true });
      const rig = createRig();
      rig.camera.aspect = 0.56;
      const bot = lineDriver(0.93);
      const men = Array.from({ length: CREW }, (_, i) => stand(i));
      let away = -1;
      const seen: [number, number][] = [];
      const side = pitSide(s.track);
      let base = { x: 0, y: 0, z: 0, a: 0 };
      for (let f = 0; f < 60 * 25 && away < 0.95; f++) {
        for (let k = 0; k < 2; k++) tickSession(s, bot(s), DT / 2);
        const p = me.pit;
        if (p?.phase === 'stop') {
          base = { x: me.x, y: me.y, z: me.z, a: me.a };
          if (rig.box(me, 1 - p.left / p.total, side, s.track, DT)) rig.snap();
          away = 0;
        } else {
          if (away >= 0) away += DT;
          rig.follow(s.track, me, DT, false);
        }
        if (away < 0 || !p) continue;
        const T = p.total - p.late;
        const e = p.phase === 'stop' ? workClock(p) : T + away;
        const q = scene({ e, T, plan: planOf(me.health), dx: 0, dz: 0, togo: p.phase === 'stop' ? 0 : -Math.hypot(me.x - base.x, me.z - base.z), go: 1, held: false, luck: 0, now: e, away: p.phase === 'stop' ? undefined : away, mood: 'perfect' });
        walk(men, q.asks, DT);
        if (![0.3, 0.6].some(w => Math.abs(away - w) < DT / 2)) continue;
        rig.camera.updateMatrixWorld();
        rig.camera.updateProjectionMatrix();
        const inside = men.filter(m => {
          const up = [m.left, m.right].filter(h => h && h[1] > m.hip + 0.55);
          if (!up.length) return false;
          return [[m.x, m.hip + 0.72, m.z], ...up].every(h => {
            const v = new THREE.Vector3(base.x + Math.cos(base.a) * h![0] - Math.sin(base.a) * h![2] * side, base.y + h![1], base.z + Math.sin(base.a) * h![0] + Math.cos(base.a) * h![2] * side).project(rig.camera);
            return Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.95 && v.z < 1;
          });
        });
        seen.push([away, inside.length]);
      }
      expect(seen).toHaveLength(2);
      for (const [at, n] of seen) expect(n, `${id} at ${at.toFixed(1)}`).toBeGreaterThanOrEqual(at < 0.45 ? 8 : 6);
    }
  });

  it('have no air hose across the lens', () => {
    // They hang from the gantry's four corners, and the one in the middle of a picture is all anybody would see.
    for (const { from, to } of [SHOTS.nose, SHOTS.tail, TALL.nose, TALL.tail]) for (const x of [GANTRY.x, -GANTRY.x]) for (const z of [GANTRY.z, -GANTRY.z]) {
      const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
      const q = Math.min(1, Math.max(0, ((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz)));
      expect(Math.hypot(from[0] + dx * q - x, from[2] + dz * q - z)).toBeGreaterThan(0.6);
    }
  });

  it('are all taken from under the booms of the gantry on a wide screen', () => {
    // Nothing they look at is higher than that, so no line of sight comes up to one.
    for (const [name, { from, by, to }] of Object.entries(SHOTS)) for (const u of [0, 1]) expect(Math.max(from[1] + by[1] * u, to[1]), name).toBeLessThan(GANTRY.y - 0.1);
  });

  it('have no boom of the gantry across what they show on a phone', () => {
    // From the lens to every hub, either wing and the driver: past both of them, each a line from over the lane to the garage.
    for (const [name, shot] of Object.entries(TALL)) if (name !== 'corner') for (const u of [0, 0.5, 1]) {
      const from = shot.from.map((v, k) => v + shot.by[k] * u);
      const all = [...HUBS, [2.3, 0.3, 0], [-2.1, 0.85, 0], [0.1, 0.8, 0]];
      const looks = name === 'wheels' ? all : name === 'nose' ? [all[4], all[0], all[1]] : name === 'tail' ? [all[5], all[2], all[3]] : [[-1, 0.8, 0]];
      for (const to of looks) for (const x of [GANTRY.x, -GANTRY.x]) for (let q = 0; q <= 1; q += 0.01) {
        const p = from.map((v, k) => v + (to[k] - v) * q);
        if (p[2] > -1.35) expect(Math.hypot(p[0] - x, p[1] - 3.2), `${name} to ${to}`).toBeGreaterThan(0.2);
      }
    }
  });

  it('and none at the edge of one either, whatever the phone', () => {
    const v = new THREE.Vector3();
    for (const size of [390 / 700, 390 / 844, 360 / 640]) for (const name of ['nose', 'tail'] as const) for (const u of [0, 1]) {
      const { from, by, to, fov } = TALL[name];
      const camera = new THREE.PerspectiveCamera(fov[u], size);
      camera.position.set(from[0] + by[0] * u, from[1] + by[1] * u, from[2] + by[2] * u);
      camera.lookAt(...to);
      camera.updateMatrixWorld();
      for (const x of [GANTRY.x, -GANTRY.x]) for (let z = -2.4; z <= 2.4; z += 0.2) for (const y of [GANTRY.y, GANTRY.y + 0.5]) {
        v.set(x, y, z).project(camera);
        expect(v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1, `${name} on ${size.toFixed(2)}: ${x}, ${y}, ${z.toFixed(1)}`).toBe(false);
      }
    }
  });

  it('shake as the car comes down, and cut home on the bang of a stop for tyres', () => {
    const s = field('montmelo', false);
    const me = s.cars[s.player];
    const list = jobs(newCondition());
    const total = stopTime(list);
    const rig = createRig();
    const jolts: number[] = [];
    let home = 0;
    let was = 0;
    let speed = 0;
    let after = false;
    me.pit = { phase: 'stop', left: total, total, jobs: list, off: 0, late: 0, held: false };
    for (let e = 0.6; e < total - 0.9; e += DT) {
      me.pit.left = total - e;
      const cut = rig.box(me, e / total, 1, s.track, DT);
      if (cut) {
        if (e > 1) home = e;
        rig.snap();
      }
      const y = rig.camera.position.y;
      const now = y - was;
      if (e > 0.7 && !cut && !after && Math.abs(now - speed) > 0.012) jolts.push(e);
      [was, speed, after] = [y, now, cut];
    }
    const [nose, tail] = lands(planOf(newCondition()), total);
    expect(home - nose).toBeGreaterThan(0);
    expect(home - nose).toBeLessThan(0.05);
    // Still until the tail is down, and then not.
    expect(Math.min(...jolts) - tail).toBeGreaterThan(-DT);
    expect(Math.min(...jolts) - tail).toBeLessThan(0.05);
  });

  it('show the tyres of whoever is six metres ahead over the car they are chased from', () => {
    const s = field('monza', true, true);
    const me = s.cars[s.player];
    const rig = createRig();
    rig.view = 'chase';
    rig.camera.aspect = 1.78;
    for (const speed of [20, 80]) {
      me.vx = speed;
      for (let f = 0; f < 120; f++) rig.follow(s.track, me, DT, false);
      rig.camera.updateMatrixWorld();
      rig.camera.updateProjectionMatrix();
      const seen = (ahead: number, up: number): number => new THREE.Vector3(me.x + Math.cos(me.a) * ahead, me.y + up, me.z + Math.sin(me.a) * ahead).project(rig.camera).y;
      expect(seen(4, 0), `${speed}`).toBeGreaterThan(seen(-0.4, 0.95));
    }
  });

  it('give the road more of an upright phone than the sky, on the level and on a hill, and leave a wide screen as it was', () => {
    for (const [aspect, from, until] of [[0.46, 0.2, 0.36], [1.78, 0, 0.24]]) for (const id of ['monza', 'spa'] as const) {
      const s = field(id, true, true);
      const me = s.cars[s.player];
      const rig = createRig();
      rig.view = 'chase';
      rig.camera.aspect = aspect;
      s.phase = 'live';
      const bot = lineDriver(0.93);
      let [sum, n] = [0, 0];
      for (let f = 0; f < 40 * 60; f++) {
        tickSession(s, bot(s), DT);
        rig.follow(s.track, me, DT, false);
        if (f < 600) continue;
        rig.camera.updateMatrixWorld();
        rig.camera.updateProjectionMatrix();
        // Where the road is going, a long way off, and the tyres nearest to us.
        const slope = s.track.grade[me.place.i];
        const far = new THREE.Vector3(me.x + Math.cos(me.a) * 900, rig.camera.position.y + slope * 900, me.z + Math.sin(me.a) * 900).project(rig.camera);
        const near = new THREE.Vector3(me.x - Math.cos(me.a) * 1.9, me.y, me.z - Math.sin(me.a) * 1.9).project(rig.camera);
        [sum, n] = [sum + far.y, n + 1];
        expect(near.y, `${id} ${f}`).toBeGreaterThan(-0.92);
      }
      expect(sum / n, id).toBeGreaterThan(from);
      expect(sum / n, id).toBeLessThan(until);
    }
  });
  it.each(['chase', 'low'] as const)('let the car go away from whoever is watching, from behind it in the %s view', view => {
    let was = 0;
    let start = 0;
    let gone = 0;
    let most = 0;
    let last = 0;
    film('montmelo', 1.78, 'frontWing', 0, ({ rig, s, moved }) => {
      rig.view = view;
      const me = s.cars[0];
      const far = rig.camera.position.distanceTo(new THREE.Vector3(me.x, me.y, me.z));
      if (me.pit?.phase === 'out') {
        start ||= was;
        gone += DT;
        if (gone < 1) expect(far - was, `after ${gone.toFixed(2)} s`).toBeGreaterThan(-0.002);
        expect(moved).toBeLessThan(0.9);
        most = Math.max(most, far);
        last = far;
      }
      was = far;
    });
    expect(gone).toBeGreaterThan(1.5);
    // By most of a metre, and then it goes after it.
    expect(most - start).toBeGreaterThan(0.7);
    expect(last).toBeLessThan(most - 0.5);
  });
});
