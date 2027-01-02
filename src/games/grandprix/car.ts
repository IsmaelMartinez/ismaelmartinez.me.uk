/**
 * How a car goes, stops and turns. One set of numbers drives everything: the
 * player's physics, the rivals' speed profiles and the medal times, so tuning
 * the grip moves all three together. DOM-free.
 *
 * The player's car stands on four tyres, each on its own piece of ground. They
 * hold up to a slip angle and give way past it, front and rear apart, so the car
 * can push on, step out, be caught and be spun. The steering asks the front
 * tyres for a share of what they have, whatever the speed, which is what lets a
 * keyboard's all-or-nothing arrow keys drive a 300 km/h corner; the front wheels
 * trail into a slide of their own accord, as they do in a real car if let.
 *
 * On a dry road it is planted (`FIRM`): it goes where the keys say and stops
 * turning when they are let go. On grass it is loose, and in the rain everywhere.
 */
import { clamp } from '../engine/math';
import { DS, wrap, type Track } from './track';

export const G = 9.81;

export interface CarSpec {
  /** Power over mass, W/kg. */
  power: number;
  /** Cornering at walking pace, m/s². */
  grip: number;
  /** Extra cornering per (m/s)². */
  downforce: number;
  /** Air drag per (m/s)². */
  drag: number;
  /** What this car has over others out of a slow corner, as a share of the traction there, and at the end of a straight, as a share of its power: nothing if left out. */
  low?: number;
  top?: number;
}

export const BASE: CarSpec = { power: 905, grip: 16.4, downforce: 0.0039, drag: 0.00122 };
export const WET_GRIP = 0.72;
/** What a crest takes from the cornering, m/s² for each 1/m of it and (m/s)² of speed. Little more than gravity, since a wing presses as hard over a brow as on the flat. */
const CREST = 1.2;

export const scaleSpec = (s: CarSpec, power: number, grip: number): CarSpec => ({
  power: s.power * power, grip: s.grip * grip, downforce: s.downforce * grip, drag: s.drag, low: s.low, top: s.top
});

export const lateralGrip = (s: CarSpec, v: number): number => s.grip + s.downforce * v * v;
export const brakeForce = (s: CarSpec, v: number): number => (s.grip + s.downforce * v * v) * 0.92;
/** Drive before drag, held down by traction out of slow corners. */
export const driveForce = (s: CarSpec, v: number): number => Math.min(traction(s, v), powerAt(s, v) / Math.max(v, 6));
/** What the driven wheels can put down, m/s². Below what is driven in the pits, and on the grid, all of them are alike: a stop is measured to the tenth. */
const traction = (s: CarSpec, v: number): number => s.grip * 0.8 * (1 + (s.low ?? 0) * clamp((v - 18) / 6, 0, 1) * clamp(2 - v / 24, 0, 1)) + s.downforce * v * v * 0.6;
const powerAt = (s: CarSpec, v: number): number => s.power * (1 + (s.top ?? 0) * clamp((v - 50) / 15, 0, 1));
export const topSpeed = (s: CarSpec): number => Math.cbrt(powerAt(s, 99) / s.drag);

/**
 * The fastest a car can be at every sample of the racing line: the cornering
 * limit, then what the engine can reach and what the brakes can lose. A dip
 * presses the car into the road and a crest lifts it off. `into` is written over, for whoever asks again and again.
 */
export function speedProfile(t: Track, spec: CarSpec, grip = 1, into?: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const { n } = t;
  const v = into?.length === n ? into : new Float32Array(n);
  const top = topSpeed(spec);
  for (let i = 0; i < n; i++) {
    const k = Math.abs(t.lineK[i]);
    // a(v) = grip + downforce v² + dip v² must cover k v².
    const need = k - (spec.downforce + clamp(t.dip[i], -0.004, 0.004) * CREST) * grip;
    v[i] = need > 1e-5 ? Math.min(top, Math.sqrt((spec.grip * grip) / need)) : top;
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const j = wrap(i + 1, n);
      const a = Math.min(driveForce(spec, v[i]), brakeForce(spec, v[i]) * grip) - spec.drag * v[i] * v[i] - G * t.grade[i];
      v[j] = Math.min(v[j], Math.sqrt(Math.max(4, v[i] * v[i] + 2 * a * DS)));
    }
    for (let i = n - 1; i >= 0; i--) {
      const j = wrap(i + 1, n);
      // Corner entry shares the tyre with braking, so the last of it is gentler.
      const share = Math.sqrt(Math.max(0.12, 1 - Math.min(1, (Math.abs(t.lineK[i]) * v[j] * v[j]) / (lateralGrip(spec, v[j]) * grip)) ** 2));
      const a = brakeForce(spec, v[j]) * grip * share * 0.86 + spec.drag * v[j] * v[j] + G * t.grade[i];
      v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * a * DS));
    }
  }
  return v;
}

/** Lap time of a profile along the racing line, which is shorter than the centreline. */
export function profileTime(t: Track, v: Float32Array): number {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += (DS * (1 - t.line[i] * t.k[i])) / v[i];
  return s;
}

/** Road speed each gear runs out at, m/s. */
export const GEARS = [24, 36, 49, 62, 76, 94];
export const REDLINE = 13800;
export const IDLE = 4200;
export const SHIFT_TIME = 0.11;
/** How quickly the revs follow the road, a second. */
export const REVS = 22;

export interface DriveInput {
  /** -1 left to 1 right. */
  steer: number;
  throttle: number;
  brake: number;
  boost: boolean;
  /** One-shot gear requests, used only with the manual box. */
  up?: boolean;
  down?: boolean;
}

export interface Body {
  x: number;
  z: number;
  /** Heading of the chassis. */
  a: number;
  /** Speed along and across the chassis, m/s. */
  vx: number;
  vy: number;
  /** Yaw rate, rad/s. */
  r: number;
  steer: number;
  gear: number;
  /** Seconds left of the current gear change. */
  shift: number;
  rpm: number;
  /** How far past their grip the rear tyres are, 0 to 1: smoke, squeal, marks. */
  slide: number;
  /** The same for the front ones: the car pushing on. */
  scrub: number;
  /** Locked front wheels, 0 to 1. */
  lock: number;
  /** Driven wheels turning faster than the road, 0 to 1. */
  spin: number;
  /** Where the pedals have got to: feet take a moment. */
  gas: number;
  stop: number;
  /** Angle of the front wheels to the car, radians, for whoever draws them. */
  wheel: number;
  /** Last step's accelerations along and across, for the camera and the suspension. */
  ax: number;
  ay: number;
}

export const newBody = (): Body => ({
  x: 0, z: 0, a: 0, vx: 0, vy: 0, r: 0, steer: 0, gear: 1, shift: 0, rpm: IDLE, slide: 0, scrub: 0, lock: 0, spin: 0, gas: 0, stop: 0, wheel: 0, ax: 0, ay: 0
});

/** Something for each wheel: front left, front right, rear left, rear right. */
export type Four = [number, number, number, number];

export interface Footing {
  /** Multiplier on each tyre's grip: what it stands on and what is stuck to it. */
  grip: Four;
  /** Rolling drag of soft ground on each wheel, m/s² of the whole car's if all four were in it. */
  mud: Four;
  /** Water under each wheel deep enough to float it, 0 to 1. */
  float: Four;
  grade: number;
  dip: number;
  /** 0 to 1, how much of the air a car ahead has already moved. */
  tow: number;
  boost: number;
  /** How well the front answers, 1 when whole. */
  front: number;
  /** How far the rear has lost its wing, 0 when whole. */
  tail: number;
  /** 1 on a wet road: the tyres let go later, further and for longer. */
  wet: number;
  /** Ruts and tussocks, 0 to 1, that pull the car about. */
  rough: number;
  /** Stability help: the car is kept from swapping ends. */
  help: boolean;
  /** Which car it is. */
  feel: Readonly<Feel>;
}

/** How a car answers its driver on a dry road; in the rain they are all alike. What none of it touches is how fast a bend can be taken. */
export interface Feel {
  /** How hard it is to turn, m²: the square of the radius the weight stands at. A long engine is a slow nose. */
  turn: number;
  /** What the rear axle holds beyond its share, and what takes out the turning that is not the car's path, as `FIRM` says. */
  rear: number;
  settle: number;
  /** How far the front tyres have to be turned for what they hold, as a share of the usual: over 1 is a lazier nose. */
  front: number;
  /** How much of the rear tyres' hold on the bend goes with the throttle down, as a share of the usual, and with the foot off it. */
  power: number;
  lift: number;
}

/** A short, hard shove: m/s² of it, which the tyres have no part in so that it never spins the car, what it takes off the air, and how much of the bar goes in a second. */
export const BOOST = { shove: 7, air: 0.35, burn: 0.36 };

export const newFooting = (): Footing => ({ grip: [1, 1, 1, 1], mud: [0, 0, 0, 0], float: [0, 0, 0, 0], grade: 0, dip: 0, tow: 0, boost: 0, front: 1, tail: 0, wet: 0, rough: 0, help: false, feel: PLAIN });

/** Axles ahead of and behind the middle of the car, and half the distance between the wheels of one. */
export const NOSE = 1.42;
export const TAIL = 1.5;
export const TREAD = 0.83;
const BASE_LENGTH = NOSE + TAIL;
/** The slip angle a tyre holds best at, radians. */
const PEAK = 0.085;
/** Furthest the front wheels turn. */
const LOCK = 0.42;

/**
 * What a dry road adds, and rain and loose ground take away. A key is all or nothing, so every bend is taken at the limit: with
 * the rear tyres hardly stronger than the front ones, and nothing to settle the car short of a slide, each press swung the nose
 * up to twice as far round as it was to stay, and each release swung it back the other way. `rear` is what the rear axle holds
 * beyond its share, which costs no cornering, since the front one sets that. `settle`, per second, takes out whatever turning is
 * not the turning of the car's path. `grass` is how much of both dry grass and gravel leave: it still slides there, but not so
 * far round, and hits half as many walls for it. The figures behind both are in `docs/plans/2026-12-28-super-paddock-dry-handling.md`.
 */
const FIRM = { rear: 0.13, settle: 5, grass: 0.35 };
/** The car all of this was found with, and what every car is in the rain. */
export const PLAIN: Readonly<Feel> = Object.freeze({ turn: 1.9, rear: FIRM.rear, settle: FIRM.settle, front: 1, power: 1, lift: 0 });

/**
 * What the stability help puts in the place of that on a wet road, where there is none of it: as a share of `FIRM.settle`. Without it the
 * help caught every spin and left the cause of them, the nose swung to and fro by each press of a key, and with it on ordinary hands
 * still went off eleven times a lap. The road itself stays as loose as it is for whoever drives without help.
 */
const STEADY = 1.6;

/** Force of a tyre against slip, both as shares of its peak. `soft` 0 lets go gently, 1 lets go and stays gone. */
export function tyreCurve(s: number, soft: number): number {
  const c = 1.3 + 0.2 * soft;
  return Math.sin(c * Math.atan(Math.tan(Math.PI / 2 / c) * s));
}
/** The slip that gives a share of the peak force, below the peak. */
export function slipFor(share: number, soft: number): number {
  const c = 1.3 + 0.2 * soft;
  return Math.tan(Math.asin(clamp(share, -1, 1)) / c) / Math.tan(Math.PI / 2 / c);
}

/** One gear up or down for a car doing `v`, unless there is none or it would tear the engine apart. */
function change(b: Body, up: boolean, v: number): void {
  const g = clamp(b.gear + (up ? 1 : -1), 1, GEARS.length);
  if (g === b.gear || (!up && v > GEARS[g - 1] * 1.06)) return;
  b.gear = g;
  b.shift = SHIFT_TIME;
}
/** What wheel `w` holds, with the water under it taken off. */
const holdOf = ({ grip, float }: Footing, w: 0 | 1 | 2 | 3, lift: number): number => grip[w] * (1 - 0.5 * float[w] * lift);
const ease = (at: number, to: number, k: number, dt: number): number => at + (to - at) * Math.min(1, dt * k);

/** Whether the engine has hold of the wheels at all: not between two gears, nor beyond the end of one. */
export const pulls = (b: { shift: number; gear: number }, v: number): boolean => !b.shift && v / GEARS[b.gear - 1] <= 1.03;

/** Runs for every step of every frame, so it makes nothing that has to be cleared away: no closures, no lists. */
export function stepBody(b: Body, spec: CarSpec, input: DriveInput, f: Footing, manual: boolean, dt: number): void {
  const v = Math.max(0, b.vx);
  const speed = Math.hypot(b.vx, b.vy);
  const { wet, mud, feel } = f;
  const dry = 1 - wet;
  const inertia = PLAIN.turn + (feel.turn - PLAIN.turn) * dry;

  // Steering wheel: quick to come back to straight, slower to wind on at speed.
  const back = Math.abs(input.steer) < Math.abs(b.steer) || input.steer * b.steer < 0;
  const rate = back ? 8.5 : 6.4 - 2.9 * clamp(v / 85, 0, 1);
  b.steer += clamp(input.steer - b.steer, -rate * dt, rate * dt);
  b.gas += clamp(input.throttle - b.gas, -16 * dt, 7 * dt);
  b.stop += clamp(input.brake - b.stop, -16 * dt, 14 * dt);

  // Gears.
  b.shift = Math.max(0, b.shift - dt);
  if (manual) {
    if (input.up) change(b, true, v);
    if (input.down) change(b, false, v);
  } else if (!b.shift) {
    if (v > GEARS[b.gear - 1] * 0.975) change(b, true, v);
    else if (b.gear > 1 && v < GEARS[b.gear - 2] * 0.8) change(b, false, v);
  }
  const ratio = v / GEARS[b.gear - 1];
  const launch = v < 14 ? b.gas * (1 - v / 14) * 0.35 : 0;
  // Spinning wheels take the revs up with them.
  const goal = clamp(IDLE + (REDLINE - IDLE) * Math.max(ratio * 1.02 - 0.02 + b.spin * 0.35 * b.gas, launch), IDLE, REDLINE * 1.03);
  b.rpm += (goal - b.rpm) * Math.min(1, dt * REVS);
  // The engine pulls hardest near the top of a gear, so short-shifting costs.
  const pull = !pulls(b, v) ? 0 : manual ? 0.72 + 0.28 * Math.sin(clamp(ratio, 0, 1) * 1.75) : 1;

  // The road's bend takes from the car's weight or adds to it. Over a sharp brow the share of all that holds the car down, wings and all, takes far
  // more than the profile says: Estoril's first took four times that, and braking where the profile says put the car off on every lap. So a brow takes
  // a tenth as it always did, and beyond that no more than the profile says, which keeps a sharper one from ever being kinder than a gentler one.
  const press = lateralGrip(spec, v);
  const load = clamp(Math.max(1 + (f.dip * v * v) / G, Math.min(0.9, 1 + (f.dip * CREST * v * v) / press)), 0.55, 1.5);
  // Fast through standing water a tyre rides up on it, and there is little to steer or stop with.
  const lift = clamp((v - 28) / 34, 0, 1);
  const g0 = holdOf(f, 0, lift);
  const g1 = holdOf(f, 1, lift);
  const g2 = holdOf(f, 2, lift);
  const g3 = holdOf(f, 3, lift);
  const gf = (g0 + g1) / 2;
  const gr = (g2 + g3) / 2;
  /** How little there is to hold on to: a tyre on something loose gives way slowly and never quite grips. */
  const soft = clamp(0.3 * wet + (1 - Math.min(gf, gr)) * 0.9, 0, 1);
  /** 1 on a dry road, even with soil on the tyres or two wheels in the grass, little of it with a whole axle in there, and nothing in the rain. */
  const firm = (1 - wet) * clamp((Math.min(gf, gr) - 0.5) / 0.2, FIRM.grass, 1);
  // Braking leans the car on its nose and power on its tail, and each end holds with what is on it.
  const shift = clamp(-b.ax * 0.0038, -0.07, 0.13);
  const lat = press * load;
  const holdF = lat * ((1.03 * TAIL) / BASE_LENGTH) * gf * (1 + shift);
  const holdR = lat * (((1.12 + feel.rear * firm) * NOSE) / BASE_LENGTH) * gr * (1 - shift) * (1 - 0.16 * f.tail * clamp(v / 45, 0, 1)) * (1 - feel.lift * dry * (1 - b.gas) * clamp(v / 20, 0, 1));

  // Along the car.
  const way = clamp(b.vx / 0.6, -1, 1);
  const air = spec.drag * speed * b.vx * (1 - 0.42 * f.tow) * (1 - BOOST.air * f.boost);
  const bite = traction(spec, v) * load;
  // What the engine asks of the rear tyres against what they have to give. On the wet it has more than they can use.
  const asked = Math.min(bite * (1 + 0.1 * wet), powerAt(spec, v) / Math.max(v, 6)) * b.gas * pull;
  const push = asked / Math.max(0.5, bite * gr * 1.14);
  const spin = clamp((push - 0.97) / 0.7, 0, 1);
  const drive = bite * gr * 1.14 * Math.min(push, 1) * (1 - 0.22 * spin);
  const force = brakeForce(spec, v) * load;
  /** The pads are made for a dry road: on anything else the same foot locks the wheels. */
  const stopF = b.stop / Math.max(0.1, gf);
  const stopR = (b.stop * 0.9) / Math.max(0.1, gr);
  const lockF = clamp((stopF - 1.02) / 0.8, 0, 1);
  const lockR = clamp((stopR - 1.02) / 0.8, 0, 1);
  const brakes = force * (0.58 * gf * Math.min(1, stopF) * (1 - 0.14 * lockF) + 0.42 * gr * Math.min(1, stopR / 0.9) * (1 - 0.14 * lockR));
  const coast = b.gas < 0.05 && speed > 1 ? 1.6 + v * 0.02 : 0;
  const sink = clamp(speed / 24, 0.15, 1.6) / 4;
  const boggy = (mud[0] + mud[1] + mud[2] + mud[3]) * sink;

  // Across it. What a tyre spends on going or stopping it has not got for turning.
  const share = 0.56 + 0.12 * soft;
  const usedF = Math.sqrt(1 - share * Math.min(1, stopF) ** 2) * (1 - 0.55 * lockF);
  const usedR = Math.sqrt(1 - share * Math.min(1, b.stop > 0.05 ? stopR * 0.92 : push * 0.92 * (1 + (feel.power - 1) * dry)) ** 2) * (1 - 0.42 * Math.max(spin, lockR));
  const peak = PEAK * (1 + (feel.front - 1) * dry) * (1 + 0.25 * wet + 0.7 * (1 - Math.min(1, gf)));
  const peakR = PEAK * (1 + 0.25 * wet + 0.7 * (1 - Math.min(1, gr)));
  const over = Math.max(4, Math.abs(b.vx));
  const alongF = Math.atan2(b.vy + NOSE * b.r, over);
  const alongR = Math.atan2(b.vy - TAIL * b.r, over);
  const held = Math.sign(b.steer) * (slipFor(Math.min(1, Math.abs(b.steer)) * f.front, soft) + Math.max(0, Math.abs(b.steer) - 0.92) * 2.5) * peak;
  // Rolling backwards, the same lock turns the car the other way.
  b.wheel = clamp((f.help ? 0.98 : 0.94) * alongF * way + held, -LOCK, LOCK);
  const sF = (alongF - b.wheel * way) / peak;
  const sR = alongR / peakR;
  const fyF = -tyreCurve(sF, soft) * holdF * usedF;
  const fyR = -tyreCurve(sR, soft) * holdR * usedR;

  const ax = drive + BOOST.shove * f.boost * b.gas * Math.min(1, gr) - air - way * (brakes + coast + boggy) - fyF * Math.sin(b.wheel) * 0.6 - G * f.grade;
  const ay = fyF + fyR;
  let turn = (NOSE * fyF - TAIL * fyR) / inertia;
  // One side in the grass drags the car that way, and brakes less there; rolling backwards, the other way round.
  turn += (way * (mud[1] + mud[3] - mud[0] - mud[2]) * sink * 0.5 * TREAD) / inertia;
  turn += (way * force * b.stop * clamp((g1 + g3 - g0 - g2) / 4, -0.2, 0.2) * TREAD * 0.5) / inertia;
  turn += f.rough * clamp(v / 26, 0, 1.3) * (Math.sin(b.x * 0.9 + b.z * 0.35) + Math.sin(b.z * 1.23 - b.x * 0.5)) * 1.5;
  /** On grass, and most of all wet grass, there is not enough to hold to save the car from its own driver. */
  const catchable = clamp(gr * 1.6 - 0.6, 0.04, 1);
  /** On a wet road a slide is as easy to start but surer to be caught, or nobody of ordinary quickness would get home. */
  const hands = wet * clamp(catchable * 2 - 1, 0, 1);
  // Past the point of catching, somebody's quick hands; nearly all of it with the help on.
  const gone = Math.sign(alongR) * Math.max(0, Math.abs(alongR) - peakR * (f.help ? 0.9 : 1.3 - 0.15 * hands));
  turn += gone * (f.help ? 95 : (42 + 40 * hands) * catchable) * clamp(v / 12, 0, 1);
  // A slide has weight in it: it comes round and settles rather than wagging.
  turn -= (b.r - ay / Math.max(8, speed)) * clamp((Math.abs(alongR) - peakR) / 0.12, 0, 1) * (f.help ? 5 : (4.5 + 0.5 * hands) * catchable);
  turn -= (b.r - ay / Math.max(8, speed)) * (f.help ? Math.max(firm, STEADY * wet) : firm) * (FIRM.settle + (feel.settle - FIRM.settle) * dry) * clamp(v / 12, 0, 1);

  const rolling = clamp(speed / 6, 0, 1);
  b.slide = ease(b.slide, clamp((Math.abs(sR) - 1.05) * 0.85, 0, 1) * rolling, 12, dt);
  b.scrub = ease(b.scrub, clamp((Math.abs(sF) - 1.3) * 0.9, 0, 1) * rolling, 12, dt);
  b.lock = ease(b.lock, Math.max(b.stop > 0.9 && v > 12 && v < 58 ? 0.55 : 0, lockF * rolling), 10, dt);
  b.spin = ease(b.spin, Math.max(spin, launch * 2.4 * (speed > 0.6 ? 1 : 0.3)), 10, dt);

  const vx = b.vx;
  if (Math.abs(vx) <= 0.5 && b.gas < 0.05 && speed < 1) b.vx *= 1 - Math.min(1, dt * 8);
  else b.vx += (ax + b.r * b.vy) * dt;
  b.vy += (ay - b.r * vx) * dt;
  b.r += turn * dt;
  // At a walking pace the wheels simply roll where they point.
  const slow = clamp((5 - speed) / 3, 0, 1);
  if (slow) {
    b.r += (b.steer * f.front * (vx / 7.5) - b.r) * slow * Math.min(1, dt * 18);
    b.vy *= 1 - slow * Math.min(1, dt * 10);
  }
  b.a += b.r * dt;
  const c = Math.cos(b.a);
  const n = Math.sin(b.a);
  b.x += (c * b.vx - n * b.vy) * dt;
  b.z += (n * b.vx + c * b.vy) * dt;
  b.ax += (ax - b.ax) * Math.min(1, dt * 14);
  b.ay += (ay - b.ay) * Math.min(1, dt * 14);
}
