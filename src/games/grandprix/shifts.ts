/**
 * The hand that changes gear. On most of the cars the lever is at the driver's right, and the hand goes to it a moment before it is wanted,
 * knocks it back or forwards and is home again in a third of a second; on the best of them there are paddles behind the wheel, and only the
 * fingers move. It is what is seen of a change and no part of it. DOM-free, and the pose handed out is the same one every time.
 */
import { clamp } from '../engine/math';
import { GEARS } from './car';
import type { ArmPose, GladPose } from './glad';
import type { Racer } from './race';

/** The elbow stays inside the car, or it comes out through the side of it. Where the wrist is with the hand round the knob: ahead, up and out, m; and how far the lever goes, back for a higher gear. */
export const LEVER = { x: 0.3, y: 0.58, z: 0.185 };
const THROW = 0.05;
/** Seconds from the wheel to the lever and back, and how long before a change the hand sets out. */
const OUT = 0.13;
const BACK = 0.18;
const FORESEEN = 0.19;
/** Turned further than this the wheel wants both hands. */
const BOTH = 0.35;

const arm = (): ArmPose => ({ off: 0, ...LEVER, px: 0.2, py: -0.9, pz: -0.4, ex: 0, ey: -1, ez: 0.1, flex: 0.15, side: 0, open: 0.12, point: 0, lift: 0 });
const smooth = (f: number): number => f * f * (3 - 2 * f);

type Seen = Pick<Racer, 'gear' | 'shift' | 'throttle' | 'brake' | 'vx' | 'ax' | 'steer' | 'pit'>;
/** Whether the next change is less than `FORESEEN` away, by the way the speed is going. */
export function foresees(c: Seen): boolean {
  if (c.throttle > 0.4 && c.ax > 0.5 && c.gear < GEARS.length) return (GEARS[c.gear - 1] * 0.985 - c.vx) / c.ax < FORESEEN;
  if (c.brake > 0.2 && c.ax < -2 && c.gear > 1) return (c.vx - GEARS[c.gear - 2] * 0.8) / -c.ax < FORESEEN;
  return false;
}

export function createShifts(paddles: boolean): (c: Seen, dt: number) => GladPose | null {
  const pose: GladPose = { arms: [arm(), arm()], turn: 0, nod: 0, tip: 0, flick: [0, 0] };
  let gear = 0;
  /** Seconds since the last change, which way it went, and how far the hand is on its way, 0 to 1. */
  let since = 9;
  let way = 1;
  let gone = 0;
  return (c, dt) => {
    since += dt;
    if (gear && c.gear !== gear && c.shift > 0) {
      way = c.gear > gear ? 1 : -1;
      since = 0;
    }
    gear = c.gear;
    const flick = pose.flick!;
    if (paddles) {
      flick[0] = way < 0 && since < 0.16 ? Math.sin((since / 0.16) * Math.PI) : 0;
      flick[1] = way > 0 && since < 0.16 ? Math.sin((since / 0.16) * Math.PI) : 0;
      return flick[0] || flick[1] ? pose : null;
    }
    const wanted = !c.pit && Math.abs(c.steer) < BOTH && (since < 0.1 || (gone > 0 ? Math.abs(c.steer) < BOTH - 0.05 : true) && foresees(c));
    gone = clamp(gone + (wanted ? dt / OUT : -dt / BACK), 0, 1);
    if (!gone) return null;
    const hand = pose.arms[1];
    hand.off = smooth(gone);
    // Knocked, and let go of where it lies.
    hand.x = LEVER.x - way * THROW * (since < 0.11 ? smooth(since / 0.11) - 0.3 : 0.7 * clamp(1 - (since - 0.11) / 0.12, 0, 1));
    return pose;
  };
}
