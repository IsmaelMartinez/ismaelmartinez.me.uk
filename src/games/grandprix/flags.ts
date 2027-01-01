/**
 * Which flag is out at which marshals' post: yellow before a car that stands or crawls, waved at the last post on the way to it
 * and held out at the one before that, blue where somebody a lap ahead is about to come by, and everything they have for whoever
 * comes round on the way home. Pure; `gl/posts.ts` draws it.
 */
import type { Racer } from './race';
import { DS, gapTo, wrap, type Track } from './track';

/** By how much each matters: the higher one is shown where there are two. */
export const FLAG = { none: 0, home: 1, blue: 2, yellow: 3, waved: 4 } as const;

type Seen = Pick<Racer, 'vx' | 'lap' | 'dist' | 'finished' | 'pit' | 'place' | 'profile'>;

/** Seconds a car has to be in trouble before a flag comes out, and seconds the flag stays out once it is not. */
const SURE = 0.7;
const AFTER = 2.5;
/** Metres a post has to be before a car in trouble to be of any use to whoever comes. */
const ROOM = 45;
/** Seconds behind somebody at which whoever is about to lap them is announced. */
const BEHIND = 1.8;
/** Metres before a car on its way home from which the marshals wave to it, and after it has gone by. */
const HOME = [260, 70] as const;
/** Metres after the start within which everybody is slow, and nobody in trouble. */
const START = 250;

export interface Marshals {
  /** What is shown at every post. */
  readonly shown: Uint8Array;
  /** `race` is whether it is one: nobody is cheered home from qualifying. */
  update(cars: readonly Seen[], dt: number, race?: boolean): void;
}

export function createMarshals(t: Track, posts: readonly { i: number }[]): Marshals {
  const shown = new Uint8Array(posts.length);
  const at = posts.map(p => p.i * DS);
  const trouble: number[] = [];
  /** The last post that is at least `room` metres before a place, and the first one after it. */
  const before = (s: number, room: number): number => {
    let best = -1;
    let least = Infinity;
    for (let k = 0; k < at.length; k++) {
      const gap = wrap(s - at[k], t.length);
      if (gap >= room && gap < least) [best, least] = [k, gap];
    }
    return best;
  };
  const show = (k: number, flag: number): void => void (shown[k] = Math.max(shown[k], flag));
  return {
    shown,
    update(cars, dt, race = true) {
      shown.fill(FLAG.none);
      if (!at.length) return;
      for (let k = 0; k < cars.length; k++) {
        const c = cars[k];
        const racing = !c.pit && !c.finished && c.dist > START;
        const slow = racing && c.vx < Math.min(16, 0.45 * c.profile[c.place.i]);
        const was = trouble[k] ?? 0;
        // Up to one while nobody is sure, and from there down again while the road is being cleared.
        trouble[k] = !racing ? 0 : slow ? (was + dt / SURE >= 1 ? 1 + AFTER : was + dt / SURE) : was >= 1 ? was - dt : 0;
        if (trouble[k] >= 1) {
          const near = before(c.place.s, ROOM);
          show(near, FLAG.waved);
          show(wrap(near - 1, at.length), FLAG.yellow);
        }
        if (race && c.finished && !c.pit) for (let q = 0; q < at.length; q++) {
          const gap = gapTo(c.place.s, at[q], t.length);
          if (gap < HOME[0] && gap > -HOME[1]) show(q, FLAG.home);
        }
        if (!racing) continue;
        for (let q = 0; q < cars.length; q++) {
          const o = cars[q];
          // Whoever comes is most of a lap ahead of the one in front of them, and somebody who has their flag needs no telling.
          if (o.pit || o.finished || o.dist - c.dist < t.length * 0.5) continue;
          const gap = wrap(c.place.s - o.place.s, t.length);
          if (gap > BEHIND * Math.max(o.vx, 20)) continue;
          // The post they come to next.
          show(wrap(before(c.place.s, 0) + 1, at.length), FLAG.blue);
        }
      }
    }
  };
}
