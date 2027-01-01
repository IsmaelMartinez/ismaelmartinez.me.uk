/**
 * The scenes after the flag, made ready before they are on. Every shader they need is compiled behind the loading screen, with a scene that nobody sees,
 * and each of the real ones is built a few milliseconds at a time during the ride home: made in one go, it stood still there for a third of a second on a phone.
 */
import type * as THREE from 'three';
import type { Racer } from '../race';
import type { Home } from './home';
import { atOnce, type InParts, type Podium } from './podium';

interface Scenes { home: Home; podium: Podium }
/** Milliseconds of building between two frames. */
const PIECE = 4;

/** Builds something with a rest every few milliseconds. What there is of it is thrown away, and nothing comes of it, if it is no longer wanted after one. */
export async function byAndBy<T>(work: InParts<T>, rest: () => Promise<void>, wanted: () => boolean = () => true): Promise<T | null> {
  for (let since = performance.now(); ;) {
    const step = work.next();
    if (step.done) return step.value;
    if (performance.now() - since < PIECE) continue;
    const gone = (): null => (step.value.forEach(o => o.dispose()), null);
    await rest().catch((why: unknown) => {
      gone();
      throw why;
    });
    if (!wanted()) return gone();
    since = performance.now();
  }
}

export interface Rehearsal {
  /** Builds one in the background, for these cars; `as` says what it was asked to be. */
  begin<K extends keyof Scenes>(what: K, field: Racer[], as: string, work: () => InParts<Scenes[K]>): Promise<void>;
  /** The one that was built, if it is the one that is wanted now, which is the caller's from then on; else it is built there and then. */
  take<K extends keyof Scenes>(what: K, field: Racer[], as: string, work: () => InParts<Scenes[K]>): Scenes[K];
  /** Throws one away, built or not, or all of them. */
  drop(what?: keyof Scenes): void;
}

/** `ready`: has what is in a group compiled and sent, for as long as it is wanted. `rest`: until after the next frame. */
export function createRehearsal(ready: (group: THREE.Object3D, wanted: () => boolean) => Promise<void>, rest: () => Promise<void>): Rehearsal {
  const spare: { [K in keyof Scenes]?: { it: Scenes[K] | null; field: Racer[]; as: string } } = {};
  const drop: Rehearsal['drop'] = what => {
    for (const k of what ? [what] : (['home', 'podium'] as const)) {
      spare[k]?.it?.dispose();
      delete spare[k];
    }
  };
  return {
    drop,
    async begin(what, field, as, work) {
      drop(what);
      const own = { it: null as Home | Podium | null, field, as };
      spare[what] = own as never;
      const wanted = (): boolean => spare[what] === (own as unknown);
      const made = await byAndBy<Home | Podium>(work(), rest, wanted);
      if (!made) return;
      // Dropped in the very moment it was finished: nobody else knows of it.
      if (!wanted()) return made.dispose();
      own.it = made;
      // Once the scene is on it is too late for this, and what is still missing comes as it is drawn.
      await ready(made.group, wanted);
    },
    take(what, field, as, work) {
      const had = spare[what];
      const it = had?.field === field && had.as === as ? had.it : null;
      if (it) delete spare[what];
      else drop(what);
      return (it as Scenes[typeof what] | null) ?? atOnce(work());
    }
  };
}
