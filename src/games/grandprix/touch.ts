// What driving feels like in the hands: the motors of a gamepad, and the one in a phone, which can only be on or off and is
// kept for what matters. Single events (a knock, the go, a box hit well) come from `game.ts`; what goes on and on comes from here.
import { kerbOf, kerbSeen } from './feel';
import type { Racer } from './race';
import { REDLINE } from './car';
import { clamp } from '../engine/math';

/** For a gamepad, how strongly and for how many milliseconds; for a phone, for how many. Nought is nothing. */
export interface Feel { force: number; ms: number; buzz: number }
/** A phone's motor is never asked for more than four times a second, but a knock goes before anything else. */
const REST = 0.25;

export function createTouch() {
  const out: Feel = { force: 0, ms: 0, buzz: 0 };
  let [clock, busy, rested, blocks, gear, boosting, kerbed, slip] = [0, 0, 0, 0, 0, false, false, 0];
  const phone = (ms: number): number => {
    if (clock < rested) return 0;
    rested = clock + REST;
    return ms;
  };
  return {
    /** Something that happened: how long a phone is to buzz for it. The lesser things keep quiet until it is over. */
    event(force: number, ms: number): number {
      busy = Math.max(busy, clock + ms / 1000);
      if (force < 0.45) return 0;
      rested = clock + REST;
      return Math.round(15 + 25 * clamp((force - 0.45) / 0.55, 0, 1));
    },
    /** Through standing water: a slap at the wheel, and on a phone one however slight, or nobody who steers with thumbs would feel any but the worst. */
    splash(force: number): Feel {
      busy = Math.max(busy, clock + 0.2);
      rested = clock + REST;
      out.force = 0.25 + 0.45 * clamp(force, 0, 1);
      out.ms = 200;
      out.buzz = Math.round(20 + 20 * clamp(force, 0, 1));
      return out;
    },
    /** Once a frame while the player drives. The answer is good until the next. */
    step(c: Pick<Racer, 'vx' | 'surface' | 'under' | 'place' | 'gear' | 'shift' | 'boosting' | 'slide' | 'rpm' | 'pit'>, dt: number): Feel {
      clock += dt;
      out.force = out.ms = out.buzz = 0;
      const say = (force: number, ms: number): void => {
        if (clock < busy || force <= out.force) return;
        out.force = force;
        out.ms = ms;
      };
      if (c.rpm > REDLINE * 0.985) say(0.12, 40);
      const kerb = kerbOf(c) !== 0 && c.vx > 8 && !c.pit;
      // A knock for every block the eye is shown.
      const was = Math.floor(blocks);
      blocks = kerb ? blocks + kerbSeen(c.vx) * dt : 0;
      if (kerb && (!kerbed || Math.floor(blocks) > was)) say(0.2, 40);
      if (kerb && !kerbed) out.buzz = phone(15);
      kerbed = kerb;
      // Sliding is a steady tremble, which grows, and is asked for a little before the last one ends.
      slip -= dt;
      if (c.slide > 0.25 && c.vx > 8 && !c.pit && slip <= 0) {
        say(0.1 + 0.2 * clamp((c.slide - 0.25) / 0.6, 0, 1), 90);
        slip = 0.08;
      }
      if (c.gear !== gear && gear && c.gear) say(0.15, 40);
      gear = c.gear;
      if (c.boosting && !boosting) {
        say(0.35, 120);
        busy = Math.max(busy, clock + 0.12);
        out.buzz = phone(25) || out.buzz;
      }
      boosting = c.boosting;
      return out;
    }
  };
}
