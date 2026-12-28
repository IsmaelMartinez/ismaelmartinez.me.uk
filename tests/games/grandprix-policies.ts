/**
 * The scripted driver the Grand Prix tests race with. It plays through the
 * same `DriveInput` a keyboard fills in, so what it proves winnable is
 * winnable with the controls a player has.
 */
import { DS, gapTo, wrap } from '../../src/games/grandprix/track';
import { lateralGrip, speedProfile, type DriveInput } from '../../src/games/grandprix/car';
import { approach, LAUNCH, nextLap, revsOf, type Session } from '../../src/games/grandprix/race';
import { fromLine, laneOf, lanePace, lanePath, pitSide } from '../../src/games/grandprix/pits';
import { clamp, seededRng } from '../../src/games/engine/math';

/**
 * Follows the racing line by pure pursuit and the speed profile with a margin.
 * `pace` is how much of the car's own profile it dares to use, and `digital`
 * makes it steer as arrow keys do: all or nothing, thirty times a second.
 */
export function lineDriver(pace = 0.93, digital = false): (s: Session) => DriveInput {
  let hold = 0;
  let steer = 0;
  let lane = 0;
  let lanes: Float32Array | null = null;
  let foot = false;
  return s => {
    const t = s.track;
    const c = s.cars[s.player];
    // Standing at the box: on and off the throttle, to have the revs in the band when the board goes up.
    if (c.pit?.phase === 'stop') {
      foot = revsOf(c) < LAUNCH[0] + (foot ? 0.28 : 0.12);
      return { steer: 0, throttle: foot ? 1 : 0, brake: 0, boost: false };
    }
    const look = clamp(c.vx * 0.5, 8, 44);
    const at = wrap(c.place.i + Math.round(look / DS), t.n);
    // Pull out behind a slower car, hold the lane beside it, and lift rather than hit it.
    let shift = 0;
    let follow = Infinity;
    let nearest = Infinity;
    for (let k = 0; k < s.cars.length; k++) {
      if (k === s.player) continue;
      const o = s.cars[k];
      const gap = gapTo(c.place.s, o.place.s, t.length);
      if (gap < -6 || gap > 38) continue;
      const side = o.place.d - c.place.d;
      if (gap > 0 && Math.abs(side) < 2.3) follow = Math.min(follow, o.vx + Math.max(-3, gap - 6.4));
      if (gap >= nearest) continue;
      const room = t.half - 1;
      if (Math.abs(gap) < 6) {
        nearest = -9;
        lane = side > 0 ? -1 : 1;
        shift = o.place.d + lane * 2.9 - t.line[at];
      } else if (gap > 0 && (Math.abs(side) < 3.2 || Math.abs(o.place.d - t.line[at]) < 2.6)) {
        nearest = gap;
        const open = (go: number): boolean => Math.abs(o.place.d + go * 2.9) < room;
        const bend = Math.sign(t.lineK[wrap(c.place.i + 50, t.n)]) || 1;
        if (!lane || !open(lane)) lane = open(bend) ? bend : -bend;
        shift = o.place.d + lane * 2.9 - t.line[at];
      }
    }
    if (nearest === Infinity) lane = 0;
    // Queue through the bends and make the move on the way out or under braking.
    let bending = 0;
    for (let q = 0; q < 14; q += 2) bending = Math.max(bending, Math.abs(t.lineK[wrap(c.place.i + q, t.n)]));
    if (nearest > 0 && bending > 1 / 140) shift = 0;
    let d = clamp(t.line[at] + shift, -t.half + 1, t.half - 1);
    // Called in, it goes over to that side of the road and steers itself off it, as a person has to.
    const L = laneOf(t);
    const u = fromLine(t, c.place.s);
    const calling = (c.boxing && !nextLap(s) && u > L.off - 260 && u < 0) || c.pit;
    if (calling && (c.pit || u > L.off - Math.min(40, c.vx * 0.8))) d = pitSide(t) * lanePath(t, clamp(u + look, L.off, L.on));
    const px = t.x[at] - t.tz[at] * d;
    const pz = t.z[at] + t.tx[at] * d;
    const a = Math.atan2(pz - c.z, px - c.x) - Math.atan2(Math.sin(c.a) * c.vx + Math.cos(c.a) * c.vy, Math.cos(c.a) * c.vx - Math.sin(c.a) * c.vy);
    const bend = (2 * Math.sin(a)) / Math.hypot(px - c.x, pz - c.z);
    const kMax = Math.min(1 / 7.5, (lateralGrip(c.spec, c.vx) * 1.03) / Math.max(1, c.vx * c.vx));
    // A bent nose answers less, so it turns the wheel further and asks less of the car.
    const want = clamp(bend / kMax / c.hurt.front, -1, 1);
    if (!digital) steer = want;
    else if (--hold <= 0) {
      steer = Math.abs(want - c.steer) < 0.12 ? (Math.abs(want) > 0.5 ? Math.sign(want) : 0) : Math.sign(want - c.steer) * (want * c.steer < 0 || Math.abs(want) > Math.abs(c.steer) ? 1 : 0);
      hold = 4;
    }
    // Off the line the bends are as tight as the road, not as the line.
    lanes ??= speedProfile({ ...t, lineK: t.k }, c.spec, 0.94);
    const off = clamp(Math.max(Math.abs(d - t.line[at]), Math.abs(c.place.d - t.line[c.place.i])) / 2.5 - 0.3, 0, 1);
    // The margin is for the corners; on the straights the throttle stays down.
    const dare = (i: number): number => {
      const v = (c.profile[i] + Math.min(0, lanes![i] - c.profile[i]) * off) * Math.sqrt(c.hurt.grip * c.hurt.front);
      return v * (1 - (1 - pace) * clamp((84 - v) / 14, 0, 1));
    };
    let brake = 0;
    for (let q = 2; q < 90; q += 2) {
      const target = Math.min(c.pit ? 90 : dare(wrap(c.place.i + q, t.n)), calling ? lanePace(t, u + q * DS) : 90);
      if (c.vx > target) brake = Math.max(brake, (c.vx * c.vx - target * target) / (2 * q * DS) / (lateralGrip(c.spec, c.vx) * 0.92));
    }
    const over = c.vx > (c.pit ? lanePace(t, u) : dare(c.place.i)) * 1.02 || c.vx > follow;
    if (c.vx > follow + 2.5) brake = Math.max(brake, 0.7);
    // To its marks by the same gauge a player has: on the brake when the needle is nearly home, and off it again if that was too soon.
    const mark = approach(s);
    if (mark && mark.togo < 34) {
      foot = c.vx > 0.05 && (foot ? mark.rest > -0.45 : mark.due <= 0);
      // Behind a team mate who is still in there, there is nothing to do but wait.
      if (mark.by >= 0 && mark.togo < 1.5) return { steer, throttle: 0, brake: 1, boost: false };
      return { steer, throttle: !foot && c.vx < 3 + mark.togo * 0.7 ? 1 : 0, brake: foot ? 1 : 0, boost: false };
    }
    // Feet off everything while the car is sideways, as anyone would.
    const caught = Math.max(c.slide, c.spin) < 0.3 || c.vx < 9;
    return {
      steer, throttle: brake > 0.62 || over || !caught ? 0 : 1, brake: brake > 0.62 ? (digital ? 1 : clamp(brake * 1.05, 0, 1)) : 0, boost: c.boost > 0.5 && Math.abs(c.steer) < 0.2
    };
  };
}

/** Somebody at a keyboard. */
export interface Hands {
  /** Seconds behind what they see. */
  lag: number;
  /** The shortest press they make, and the shortest pause between two. */
  tap: number;
  /** How much of the car's pace they dare to use. */
  pace: number;
  /** The share of a full turn from which they hold the key down rather than tap it. */
  hold: number;
  seed: number;
  /** Knows the way to the pits when called in, and brakes for its bends as late as for any other. */
  pits?: boolean;
}

/**
 * Drives as a person does with arrow keys, which `lineDriver` with its thirty changes of mind a second does not: late, in
 * presses of a finger's length, pointing the nose at where they want to go and guessing where the car has got to meanwhile.
 * They never lift for a slide. A car that swings past where it was pointed has them chasing it from verge to verge.
 */
export function keyboardDriver({ lag, tap, pace, hold, seed, pits }: Hands): (s: Session) => DriveInput {
  const STEP = 1 / 120;
  const rng = seededRng(seed * 7919 + 13);
  const seen: { x: number; z: number; a: number; course: number; v: number; r: number; i: number }[] = [];
  let [key, since, gas, brake, footed, aim, glance] = [0, 9, 1, 0, 9, 0, 0];
  return s => {
    const t = s.track;
    const c = s.cars[s.player];
    seen.push({ x: c.x, z: c.z, a: c.a, course: c.a + Math.atan2(c.vy, Math.max(3, c.vx)), v: c.vx, r: c.r, i: c.place.i });
    if (seen.length > lag / STEP + 1) seen.shift();
    const o = seen[0];
    since += STEP;
    footed += STEP;
    if ((glance -= STEP) <= 0) [glance, aim] = [0.35, (rng() - 0.5) * 1.2];
    const course = o.course + (o.r * lag) / 2;
    const nose = o.a + o.r * lag * 0.8;
    const at = wrap(o.i + Math.round((o.v * lag) / DS) + Math.round(clamp(o.v * 0.62, 9, 60) / DS), t.n);
    const L = laneOf(t);
    const u = fromLine(t, c.place.s);
    const coming = Boolean(pits && (c.pit || (c.boxing && !nextLap(s) && u > L.off - 260 && u < 0)));
    let d = clamp(t.line[at] + aim, -t.half + 1.2, t.half - 1.2);
    if (coming && (c.pit || u > L.off - Math.min(40, c.vx * 0.8))) d = pitSide(t) * (lanePath(t, clamp(u + o.v * lag + clamp(o.v * 0.62, 9, 60), L.off, L.on)) + aim * 0.5);
    const dx = t.x[at] - t.tz[at] * d - o.x - Math.cos(course) * o.v * lag;
    const dz = t.z[at] + t.tx[at] * d - o.z - Math.sin(course) * o.v * lag;
    const want = (2 * Math.sin(Math.atan2(dz, dx) - nose)) / Math.hypot(dx, dz) / Math.min(1 / 7.5, lateralGrip(c.spec, o.v) / Math.max(1, o.v * o.v));
    if (since >= tap) {
      const way = Math.sign(want);
      let next = 0;
      if (Math.abs(want) > hold) next = way;
      // A little is a tap, and the less of it the longer until the next one.
      else if (Math.abs(want) >= 0.14) next = key ? (way !== key || since >= tap * 1.2 ? 0 : key) : since >= (tap * 0.6) / Math.abs(want) ? way : 0;
      if (next !== key) [key, since] = [next, 0];
    }
    if (footed >= 0.1) {
      const dare = (i: number, far = 0): number => coming && u + far >= L.off ? (u + far > L.lane ? 90 : lanePace(t, u + far) * 0.95) : c.profile[i] * (1 - (1 - pace) * clamp((84 - c.profile[i]) / 14, 0, 1));
      // The feet are as late as the hands, and guess the same way at where the car has got to.
      const here = o.i + Math.round((o.v * lag) / DS);
      let need = 0;
      for (let q = 2; q < 90; q += 2) {
        const v = dare(wrap(here + q, t.n), q * DS);
        if (o.v > v) need = Math.max(need, (o.v * o.v - v * v) / (2 * q * DS) / (lateralGrip(c.spec, o.v) * 0.92));
      }
      const foot = need > (brake ? 0.35 : 0.68) ? 1 : 0;
      const go = foot || o.v > dare(wrap(here, t.n)) * 1.03 ? 0 : 1;
      if (foot !== brake || go !== gas) [brake, gas, footed] = [foot, go, 0];
    }
    return { steer: key, throttle: gas, brake, boost: false };
  };
}
