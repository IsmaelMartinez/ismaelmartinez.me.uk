import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createRig, SHOTS, takeOf, TALL } from '../../src/games/grandprix/gl/camera';
import { HUBS, lands, scene, shoulder, workClock, type Scene } from '../../src/games/grandprix/change';
import { jobs, newCondition, planOf, stopTime, type Part } from '../../src/games/grandprix/damage';
import { GANTRY } from '../../src/games/grandprix/gl/pitlane';
import { boxAt, fromLine, laneOffset, pitSide } from '../../src/games/grandprix/pits';
import { TEAMS } from '../../src/games/grandprix/teams';
import { lineDriver } from './grandprix-policies';
import { buildTrack } from '../../src/games/grandprix/track';
import { createSession, HOME, lateFor, MARKS, putOnTrack, tickSession, type PitStop, type Racer } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import type { CircuitId } from '../../src/games/grandprix/circuits';

const DT = 1 / 60;
const NO = { steer: 0, throttle: 0, brake: 0, boost: false };
const field = (id: CircuitId, demo: boolean, alone = false) => createSession(buildTrack(id), { mode: 'race', laps: 99, entries: entriesOf(newCareer()).filter(e => e.player || !alone), difficulty: 'rookie', seed: 3, demo });

describe('the director', () => {
  it.each(['monza', 'monaco', 'suzuka'] as const)('holds its shots at %s, and only jumps when it says so', id => {
    const s = field(id, true);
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

  it.each(['monaco', 'monza'] as const)('opens a race at %s with one cut, clear of every car, and lands on the driving view', id => {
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
    expect(cuts).toBe(2);
    was.copy(rig.camera.position);
    rig.follow(s.track, me, DT, false);
    expect(rig.camera.position.distanceTo(was)).toBeLessThan(0.05);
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
  const stops = HEALTH.flatMap(frontWing => HEALTH.flatMap(rearWing => HEALTH.flatMap(fl => HEALTH.map(engine => ({ frontWing, rearWing, fl, engine })))));
  it('are at most three cuts whatever is to be done, each long enough to read, with every wing seen going on, and home before the board', () => {
    for (const parts of stops) for (const off of [0, 1, -2, MARKS.long, -MARKS.short]) {
      const name = `${JSON.stringify(parts)} at ${off}`;
      const c = newCondition();
      Object.assign(c.parts, parts);
      const list = jobs(c);
      const late = lateFor(off);
      const total = late + stopTime(list);
      const p: PitStop = { phase: 'stop', left: total, total, jobs: list, off, late, held: false };
      const seen: { take: string; for: number }[] = [];
      const wings = list.filter(q => q.part === 'frontWing' || q.part === 'rearWing');
      const met = new Set<string>();
      for (; p.left > 0; p.left -= DT) {
        const take = takeOf(p);
        if (seen.at(-1)?.take === take) seen.at(-1)!.for += DT;
        else seen.push({ take, for: DT });
        // The last of them with the new one at the car and not on it yet, and another at least until the new one is there: two may be done at once.
        for (const [k, q] of wings.entries()) if (Math.abs(q.seconds - (k === wings.length - 1 ? 2.1 : 2.95) - workClock(p)) < DT) {
          met.add(q.part);
          expect(take, name).toBe(q.part === 'frontWing' ? 'nose' : 'tail');
        }
      }
      expect(met.size).toBe(wings.length);
      expect(seen.length - 1, name).toBeLessThanOrEqual(3);
      // The first of them is the end of the drive in, and cuts to nothing.
      for (const q of seen.slice(1)) expect(q.for, `${q.take} of ${name}`).toBeGreaterThan(1.29);
      expect(seen[0].take).toBe('own');
      expect(seen.at(-1)!.take).toBe('own');
      expect(seen.some(q => q.take === 'tail'), name).toBe(list.some(q => q.part === 'rearWing'));
      expect(seen.some(q => q.take === 'engine'), name).toBe(!wings.length && list.some(q => q.part === 'engine'));
      expect(seen.some(q => q.take === 'nose'), name).toBe(list.some(q => q.part === 'frontWing'));
    }
    expect(HOME).toBeGreaterThanOrEqual(1);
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
      expect(far).toBeLessThan(9.5);
      for (const [x, y, z] of about(me, pitSide(s.track))) expect(Math.hypot(at.x - x, at.y - y, at.z - z)).toBeGreaterThan(0.9);
      // The beams reach from over the lane's edge to the garage.
      for (const x of [GANTRY.x, -GANTRY.x]) if (at.z > -1.4) expect(Math.max(Math.abs(at.x - x), Math.abs(at.y - 3.15))).toBeGreaterThan(0.5);
      // On this side of the pit wall, and above whoever comes by.
      expect(at.z).toBeGreaterThan(-7.6);
      if (at.z < -2.4) expect(at.y).toBeGreaterThan(1.8);
      // What it is about is in the picture: the car's middle, or the end of it that is being changed.
      rig.camera.updateMatrixWorld();
      rig.camera.updateProjectionMatrix();
      const end = { nose: 2.2, tail: -2.1, engine: -1.1, wheels: 0, own: 0 }[takeOf(me.pit)];
      const seen = new THREE.Vector3(me.x + Math.cos(me.a) * end, me.y + 0.5, me.z + Math.sin(me.a) * end).project(rig.camera);
      expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(end ? 0.55 : 1);
      shots++;
    });
    expect(cuts).toBeGreaterThanOrEqual(2);
    expect(cuts).toBeLessThanOrEqual(3);
    expect(shots).toBeGreaterThan(250);
  });

  it('show the wing that is being changed', () => {
    const rig = createRig();
    const s = field('montmelo', false);
    const me = s.cars[s.player];
    for (const [list, ahead] of [[broken('frontWing'), 1.9], [broken('rearWing'), -2]] as const) {
      me.pit = { phase: 'stop', left: HOME + 0.4, total: stopTime(list), jobs: list, off: 0, late: 0, held: false };
      rig.box(me, 0.5, 1, s.track);
      rig.camera.updateMatrixWorld();
      const at = new THREE.Vector3(me.x + Math.cos(me.a) * ahead, me.y + 0.5, me.z + Math.sin(me.a) * ahead).project(rig.camera);
      expect(Math.hypot(at.x, at.y)).toBeLessThan(0.45);
    }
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

  it('have no air hose across the lens', () => {
    // They hang from the gantry's four corners, and the one in the middle of a picture is all anybody would see.
    for (const { from, to } of [SHOTS.nose, SHOTS.tail, TALL.nose, TALL.tail]) for (const x of [GANTRY.x, -GANTRY.x]) for (const z of [GANTRY.z, -GANTRY.z]) {
      const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
      const q = Math.min(1, Math.max(0, ((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz)));
      expect(Math.hypot(from[0] + dx * q - x, from[2] + dz * q - z)).toBeGreaterThan(0.6);
    }
  });

  it('have no boom of the gantry across what they show on a phone', () => {
    // From the lens to every hub, either wing and the driver: past both of them, each a line from over the lane to the garage.
    for (const [name, shot] of Object.entries(TALL)) for (const u of [0, 0.5, 1]) {
      const from = shot.from.map((v, k) => v + shot.by[k] * u);
      const all = [...HUBS, [2.3, 0.3, 0], [-2.1, 0.85, 0], [0.1, 0.8, 0]];
      const looks = name === 'wheels' ? all : name === 'nose' ? [all[4], all[0], all[1]] : name === 'tail' ? [all[5], all[2], all[3]] : [[-1, 0.8, 0]];
      for (const to of looks) for (const x of [GANTRY.x, -GANTRY.x]) for (let q = 0; q <= 1; q += 0.01) {
        const p = from.map((v, k) => v + (to[k] - v) * q);
        if (p[2] > -1.35) expect(Math.hypot(p[0] - x, p[1] - 3.2), `${name} to ${to}`).toBeGreaterThan(0.2);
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
    for (let e = 0.6; e < total - 0.9; e += DT) {
      me.pit = { phase: 'stop', left: total - e, total, jobs: list, off: 0, late: 0, held: false };
      const cut = rig.box(me, e / total, 1, s.track, DT);
      if (cut) {
        if (e > 1) home = e;
        rig.snap();
      }
      const y = rig.camera.position.y;
      const now = y - was;
      if (e > 0.7 && !cut && Math.abs(now - speed) > 0.012) jolts.push(e);
      [was, speed] = [y, now];
    }
    const [nose, tail] = lands(planOf(newCondition()), total);
    expect(home - nose).toBeGreaterThan(0);
    expect(home - nose).toBeLessThan(0.05);
    // Still until the tail is down, and then not.
    expect(Math.min(...jolts) - tail).toBeGreaterThan(-DT);
    expect(Math.min(...jolts) - tail).toBeLessThan(0.05);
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
