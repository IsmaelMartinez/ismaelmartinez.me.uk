/**
 * Whoever is on the road beside the player, or just behind, as they come out on to it from the pits: for a second and a half the picture makes a
 * little room on that side and the engine there is louder. Pure, for `gl/camera.ts` and `sound.ts`, each of which keeps one of its own.
 */
import { smooth } from './change';
import { fromLine, laneOf, outerAt, pitSide } from './pits';
import type { Racer } from './race';
import { gapTo, sampleAt, type Track } from './track';

/**
 * How long all of it takes, and how long before and after the end of the way out it may begin. And whom it is for, metres ahead of the player: whoever
 * is heard; and whoever a step of a metre brings into the picture, which is only those whose nose is beside the camera already. Somebody further
 * back is behind it, and one further up is in the picture as it is.
 */
export const BESIDE = { seconds: 1.5, before: 0.5, after: 1.2, heard: [-12, 4], seen: [-7.3, -3] } as const;

export interface Beside {
  /** 0 to 1 and back, on which side of the player, and who. */
  much: number;
  side: 1 | -1;
  car: Racer | null;
  step(t: Track, me: Racer, cars: readonly Racer[], dt: number): void;
  /** A cut, or another race. */
  forget(): void;
}

/** The nearest of those on the road within reach of it. */
function who(t: Track, me: Racer, cars: readonly Racer[], [from, to]: readonly [number, number]): Racer | null {
  let found: Racer | null = null;
  let near = Infinity;
  for (const o of cars) {
    if (o === me || o.pit || o.vx < 8) continue;
    const gap = gapTo(me.place.s, o.place.s, t.length);
    if (gap < from || gap > to || Math.abs(gap) >= near) continue;
    near = Math.abs(gap);
    found = o;
  }
  return found;
}

export function createBeside(reach: readonly [number, number]): Beside {
  /** Seconds since it began, or since it could have: once for every way out. */
  let age = 9;
  let owed = false;
  const it: Beside = {
    much: 0, side: 1, car: null,
    step(t, me, cars, dt) {
      const out = me.pit?.phase === 'out';
      const togo = out || owed ? laneOf(t).on - fromLine(t, me.place.s) : 0;
      if (me.pit && !out) owed = false;
      // Down the lane, and not yet at the end of it.
      else if (out && togo > BESIDE.before * me.vx) owed = true;
      else if (owed && !me.finished) {
        it.car = who(t, me, cars, reach);
        if (it.car) {
          it.side = it.car.place.d > me.place.d ? 1 : -1;
          age = 0;
        }
        // Somebody who comes up a moment later is still seen; after that they are on the road like anybody else.
        if (it.car || togo < -BESIDE.after * me.vx) owed = false;
      }
      age += dt;
      it.much = it.car ? smooth(0, 0.5, age) * (1 - smooth(0.9, BESIDE.seconds, age)) : 0;
      if (age > BESIDE.seconds) it.car = null;
    },
    forget() {
      age = 9;
      owed = false;
      it.much = 0;
      it.car = null;
    }
  };
  return it;
}

/** How far whoever watches from `back` metres behind the car may go to one side of it, up to a metre, before they are within an arm of a wall. */
export function roomBeside(t: Track, me: Racer, back: number, side: 1 | -1): number {
  const u = fromLine(t, me.place.s);
  let room = 1;
  for (const at of [u, u - back]) {
    const wall = side === pitSide(t) ? outerAt(t, at) : sampleAt(t, side < 0 ? t.wallL : t.wallR, (at + t.length) % t.length);
    room = Math.min(room, wall - side * me.place.d - 1.4);
  }
  return Math.max(0, room);
}
