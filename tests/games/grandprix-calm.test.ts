/** What the cameras do for whoever has asked their system for less motion: no shake, no swing, one width of view, and films that stand. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createRig, OPENING } from '../../src/games/grandprix/gl/camera';
import { createCeremony, PLAIN, shotAt } from '../../src/games/grandprix/ceremony';
import { calmPicture, picture } from '../../src/games/grandprix/gl/feastfilms';
import { jobs, stopTime } from '../../src/games/grandprix/damage';
import { createSession, putOnTrack, tickSession, type PitStop, type Racer } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { seatLook } from '../../src/games/grandprix/showcase';
import { buildTrack } from '../../src/games/grandprix/track';

const DT = 1 / 60;
const t = buildTrack('monza');
const car = (): Racer => {
  const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1 });
  s.phase = 'live';
  const me = s.cars[s.player];
  putOnTrack(t, me, 200, 0);
  return me;
};
/** The camera's place and view, frame by frame, with whatever is done to the car and the rig before each. */
const follow = (calm: boolean, view: 'chase' | 'cockpit', each: (me: Racer, k: number, rig: ReturnType<typeof createRig>) => void, frames = 120) => {
  const rig = createRig();
  rig.view = view;
  rig.calm = calm;
  const me = car();
  return Array.from({ length: frames }, (_, k) => {
    each(me, k, rig);
    rig.follow(t, me, DT, false);
    return { p: rig.camera.position.clone(), q: rig.camera.quaternion.clone(), fov: rig.camera.fov };
  });
};
/** The most the camera moves against a car that stands still, m. */
const shaken = (all: ReturnType<typeof follow>): number => Math.max(...all.slice(1).map((a, k) => a.p.distanceTo(all[k].p)));

describe('the seat and the chase, calm', () => {
  it.each(['chase', 'cockpit'] as const)('do not shake on the grass, from the %s', view => {
    const rough = (me: Racer): void => {
      me.vx = 60;
      me.surface = 'grass';
    };
    expect(shaken(follow(false, view, rough))).toBeGreaterThan(0.005);
    expect(shaken(follow(true, view, rough))).toBeLessThan(1e-9);
  });

  it('hold one view at any speed and with any boost, and come back to the other when told to', () => {
    const fast = (me: Racer, k: number): void => {
      me.vx = k < 60 ? 10 : 90;
      me.boosting = k > 90;
    };
    const calm = follow(true, 'chase', fast).map(a => a.fov);
    expect(new Set(calm).size).toBe(1);
    const lively = follow(false, 'chase', fast).map(a => a.fov);
    expect(Math.max(...lively) - Math.min(...lively)).toBeGreaterThan(10);
    const turned = follow(true, 'chase', (me, k, rig) => {
      me.vx = 90;
      rig.calm = k < 60;
    }, 240).map(a => a.fov);
    expect(turned.at(-1)!).toBeGreaterThan(turned[59] + 5);
  });

  it('keep their distance from a car that brakes, pulls away or lights its boost', () => {
    const push = (me: Racer, k: number): void => {
      me.vx = 60;
      me.ax = k < 60 ? 18 : -45;
      me.boosting = k > 90;
    };
    const far = (calm: boolean): number[] => {
      const me = car();
      return follow(calm, 'chase', push).slice(1).map(a => Math.hypot(a.p.x - me.x, a.p.z - me.z));
    };
    expect(Math.max(...far(false)) - Math.min(...far(false))).toBeGreaterThan(0.3);
    expect(Math.max(...far(true)) - Math.min(...far(true))).toBeLessThan(1e-9);
  });

  it('does not draw out on the car as it leaves its box', () => {
    // So far down the lane that only the jerk of the getaway is left to see.
    const gone = (me: Racer, k: number): void => {
      me.vx = k < 60 ? 0 : 20;
      me.pit ??= { phase: 'stop', left: 9, total: 9, jobs: [], off: -1000, late: 0, held: true };
      if (k === 60) me.pit.phase = 'out';
    };
    const far = (calm: boolean): number => {
      const me = car();
      const all = follow(calm, 'chase', gone, 240).slice(1).map(a => Math.hypot(a.p.x - me.x, a.p.z - me.z));
      // Only the drawing out and coming after: the camera's own slow way back from the box is the same for all.
      const bumps = all.slice(61).map((d, k) => d - all[60 + k]);
      return Math.max(0, ...bumps);
    };
    expect(far(false)).toBeGreaterThan(0.005);
    expect(far(true)).toBeLessThan(1e-9);
  });

  it('are not swung by a knock nor rolled in a bend more than a little', () => {
    const hit = (me: Racer, k: number, rig: ReturnType<typeof createRig>): void => {
      me.vx = 40;
      if (k === 60) rig.kick(1);
    };
    expect(shaken(follow(false, 'chase', hit).slice(55))).toBeGreaterThan(0.01);
    expect(shaken(follow(true, 'chase', hit).slice(55))).toBeLessThan(1e-9);
    const bend = (me: Racer): void => {
      me.vx = 40;
      me.ay = 40;
    };
    // How far from level the picture lies.
    const lies = (calm: boolean): number => Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(follow(calm, 'chase', bend).at(-1)!.q).y);
    expect(lies(true)).toBeLessThan(lies(false) * 0.5);
  });
});

describe('a stop, calm', () => {
  /** The car standing in its box, and the stop run down to the end a frame at a time. */
  const stopped = (each: (me: Racer, p: PitStop) => void, rearWing = 1): void => {
    const me = car();
    me.vx = 0;
    me.health.parts.rearWing = rearWing;
    const list = jobs(me.health);
    const total = stopTime(list);
    const p: PitStop = (me.pit = { phase: 'stop', left: total, total, jobs: list, off: 0, late: 0, held: false });
    for (; p.left > 0; p.left -= DT) each(me, p);
  };

  it.each([1.6, 0.46])('has cameras that stand, and are not shaken as the car comes down (%f wide for its height)', aspect => {
    const moved = (calm: boolean): number => {
      const rig = createRig();
      rig.calm = calm;
      rig.camera.aspect = aspect;
      let [most, was, took] = [0, new THREE.Vector3(), ''];
      stopped((me, p) => {
        const cut = rig.box(me, 1 - p.left / p.total, 1, t, DT);
        // From the driver's own eyes the camera is still drawing back for a while.
        const own = rig.camera.position.distanceTo(new THREE.Vector3(me.x, me.y, me.z)) > 6;
        if (!cut && took === 'shot' && !own) most = Math.max(most, rig.camera.position.distanceTo(was));
        [was, took] = [rig.camera.position.clone(), own ? 'own' : 'shot'];
      });
      return most;
    };
    expect(moved(false)).toBeGreaterThan(0.002);
    expect(moved(true)).toBeLessThan(1e-9);
  });

  it.each(['chase', 'cockpit'] as const)('does not close in on the board for the count, nor feel the wheels go on, from the %s', view => {
    const seen = (calm: boolean): { fov: number; y: number }[] => {
      const rig = createRig();
      rig.view = view;
      rig.calm = calm;
      const all: { fov: number; y: number }[] = [];
      stopped(me => {
        rig.follow(t, me, DT, false);
        all.push({ fov: rig.camera.fov, y: rig.camera.position.y });
      });
      // Once it has drawn back.
      return all.slice(90);
    };
    const span = (v: number[]): number => Math.max(...v) - Math.min(...v);
    // From the seat the lens stays as it was whatever is done; what is felt there is the head going down.
    const felt = view === 'chase' ? 'fov' : 'y';
    expect(span(seen(false).map(a => a[felt]))).toBeGreaterThan(view === 'chase' ? 1 : 0.002);
    expect(span(seen(true).map(a => a[felt]))).toBeLessThan(view === 'chase' ? 0.1 : 1e-9);
  });

  it('does not bring the head down and nearer for the last moments of it, from behind', () => {
    const span = (calm: boolean): number => {
      const rig = createRig();
      rig.calm = calm;
      const all: number[] = [];
      stopped(me => {
        rig.follow(t, me, DT, false);
        all.push(Math.hypot(rig.camera.position.x - me.x, rig.camera.position.z - me.z));
      });
      return Math.max(...all.slice(90)) - Math.min(...all.slice(90));
    };
    expect(span(false)).toBeGreaterThan(0.1);
    expect(span(true)).toBeLessThan(0.01);
  });

  it('does not turn the head to the mirrors, from the seat', () => {
    const turned = (calm: boolean): number => {
      const rig = createRig();
      rig.view = 'cockpit';
      rig.calm = calm;
      const all: number[] = [];
      stopped(me => {
        rig.follow(t, me, DT, false);
        const to = rig.camera.getWorldDirection(new THREE.Vector3());
        all.push(Math.atan2(to.z, to.x));
      // A rear wing is done behind him, which is what there is to look round at.
      }, 0.2);
      return Math.max(...all.slice(90)) - Math.min(...all.slice(90));
    };
    expect(turned(false)).toBeGreaterThan(0.02);
    expect(turned(true)).toBeLessThan(1e-6);
  });
});

describe('the films, calm', () => {
  // Overgrown from end to end there is no clear place, and in Monaco's tunnel nothing to be seen from a scaffold: neither is a reason to fly or to ride along.
  it.each([['in the open', t, false], ['among trees everywhere', t, true], ['through a tunnel', buildTrack('monaco'), false]] as const)('stand beside the road behind the menu, and keep the lens they began each picture with: %s', (_, t, wood) => {
    const s = createSession(t, { mode: 'race', laps: 99, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3, demo: true });
    s.phase = 'live';
    const me = s.cars[s.player];
    const rig = createRig();
    rig.calm = true;
    if (wood) rig.leafy = () => true;
    let was: { p: THREE.Vector3; fov: number } | null = null;
    let cuts = 0;
    for (let f = 0; f < 60 * 60; f++) {
      for (let k = 0; k < 2; k++) tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT / 2);
      const cut = rig.tv(s.track, me, DT);
      cuts += cut ? 1 : 0;
      // A camera on a post or by the wall: it turns, and neither travels nor zooms.
      if (!cut && was) {
        expect(rig.camera.position.distanceTo(was.p)).toBeLessThan(1e-9);
        expect(rig.camera.fov).toBe(was.fov);
      }
      was = { p: rig.camera.position.clone(), fov: rig.camera.fov };
    }
    expect(cuts).toBeGreaterThan(5);
  });

  it('are over at once if they fly or ride as calm is asked for', () => {
    const s = createSession(t, { mode: 'race', laps: 99, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3, demo: true });
    s.phase = 'live';
    const rig = createRig();
    const me = s.cars[s.player];
    const step = (): boolean => (tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT), rig.tv(s.track, me, DT));
    let asked = 0;
    for (let f = 0, was = rig.camera.position.clone(); f < 60 * 60; f++) {
      const moves = !step() && rig.camera.position.distanceTo(was) > 1e-6;
      was.copy(rig.camera.position);
      if (!moves) continue;
      rig.calm = true;
      expect(step()).toBe(true);
      const at = rig.camera.position.clone();
      step();
      expect(rig.camera.position.distanceTo(at)).toBeLessThan(1e-9);
      rig.calm = false;
      was = rig.camera.position.clone();
      asked++;
    }
    expect(asked).toBeGreaterThan(3);
  });

  it('do not slide before the start, nor swing round the car', () => {
    const rig = createRig();
    rig.calm = true;
    const me = car();
    const seen = new Map<number, string>();
    for (let u = 0; u < 1; u += 0.005) {
      rig.intro(t, me, u, { cars: [me], luck: 0, foe: null });
      const now = OPENING.findIndex(end => u < end);
      const where = rig.camera.position.toArray().map(v => v.toFixed(6)).join();
      if (!seen.has(now)) seen.set(now, where);
      expect(where, `at ${u.toFixed(3)}`).toBe(seen.get(now));
    }
    expect(seen.size).toBe(OPENING.length + 1);
  });

  it('does not go round a car on the way home', () => {
    const rig = createRig();
    rig.calm = true;
    const me = car();
    const at = (u: number): THREE.Vector3 => (rig.salute(t, me, u, DT), rig.camera.position.clone());
    const first = at(0.1);
    for (let u = 0.2; u < 6; u += 0.4) expect(at(u).distanceTo(first)).toBeLessThan(1e-9);
  });

  it('stands still for each picture of a new seat and of the podium', () => {
    for (const u of [0.5, 3.5, 6, 9, 14]) {
      const start = [0, 2.7, 5.7, 8.2, 10.8].filter(q => q <= u).at(-1)!;
      expect(seatLook(u, 1.6, true)).toEqual(seatLook(start, 1.6, true));
    }
    expect(seatLook(2, 1.6)).not.toEqual(seatLook(0.1, 1.6));
    const plan = createCeremony(7919, PLAIN);
    let moved = 0;
    for (let u = 0; u < 60; u += 0.25) {
      const now = shotAt(plan, u, false);
      expect(calmPicture(plan, u, u, 1.6, 1).from).toEqual(calmPicture(plan, now.from, now.from, 1.6, 1).from);
      moved += picture(plan, u, u, 1.6, 1).from.join() === picture(plan, now.from, now.from, 1.6, 1).from.join() ? 0 : 1;
    }
    expect(moved).toBeGreaterThan(40);
  });
});
