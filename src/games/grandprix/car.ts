/**
 * How a car goes, stops and turns. One set of numbers drives everything: the
 * player's physics, the rivals' speed profiles and the medal times, so tuning
 * the grip moves all three together. DOM-free.
 *
 * The player's car is a single-track model with the steering expressed as
 * "how much of the available grip to ask for": full lock always asks for a
 * little more than the tyres have, at any speed, which is what lets a
 * keyboard's all-or-nothing arrow keys drive a 300 km/h corner.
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
}

export const BASE: CarSpec = { power: 905, grip: 16.4, downforce: 0.0039, drag: 0.00122 };
export const WET_GRIP = 0.72;

export const scaleSpec = (s: CarSpec, power: number, grip: number): CarSpec => ({
  power: s.power * power, grip: s.grip * grip, downforce: s.downforce * grip, drag: s.drag
});

export const lateralGrip = (s: CarSpec, v: number): number => s.grip + s.downforce * v * v;
export const brakeForce = (s: CarSpec, v: number): number => (s.grip + s.downforce * v * v) * 0.92;
/** Drive before drag, held down by traction out of slow corners. */
export const driveForce = (s: CarSpec, v: number): number => Math.min(s.grip * 0.8 + s.downforce * v * v * 0.6, s.power / Math.max(v, 6));
export const topSpeed = (s: CarSpec): number => Math.cbrt(s.power / s.drag);

/**
 * The fastest a car can be at every sample of the racing line: the cornering
 * limit, then what the engine can reach and what the brakes can lose. A dip
 * presses the car into the road and a crest lifts it off.
 */
export function speedProfile(t: Track, spec: CarSpec, grip = 1): Float32Array<ArrayBuffer> {
  const { n } = t;
  const v = new Float32Array(n);
  const top = topSpeed(spec);
  for (let i = 0; i < n; i++) {
    const k = Math.abs(t.lineK[i]);
    // a(v) = grip + downforce v² + dip v² must cover k v².
    const need = k - (spec.downforce + clamp(t.dip[i], -0.004, 0.004) * 1.2) * grip;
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
const SHIFT_TIME = 0.11;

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
  /** How far past the grip the tyres are, 0 to 1: smoke, squeal, marks. */
  slide: number;
  /** Locked or spinning wheels, 0 to 1. */
  lock: number;
  /** Last step's accelerations along and across, for the camera and the suspension. */
  ax: number;
  ay: number;
}

export const newBody = (): Body => ({
  x: 0, z: 0, a: 0, vx: 0, vy: 0, r: 0, steer: 0, gear: 1, shift: 0, rpm: IDLE, slide: 0, lock: 0, ax: 0, ay: 0
});

export interface Footing {
  /** Multiplier on the tyres' grip: surface, rain. */
  grip: number;
  /** Rolling drag from soft ground, m/s² at speed. */
  mud: number;
  grade: number;
  dip: number;
  /** 0 to 1, how much of the air a car ahead has already moved. */
  tow: number;
  boost: number;
  /** How well the front answers, 1 when whole. */
  front?: number;
  /** How far the rear has lost its wing, 0 when whole. */
  tail?: number;
  /** 1 on a wet road: the car answers later, slides further and comes back more slowly. */
  wet?: number;
  /** Water under the car deep enough to float it, 0 to 1. */
  float?: number;
}

/** Peak slip angle, radians: past it the tyre gives a little back. */
const PEAK = 0.085;

export function stepBody(b: Body, spec: CarSpec, input: DriveInput, f: Footing, manual: boolean, dt: number): void {
  const v = Math.max(0, b.vx);
  const speed = Math.hypot(b.vx, b.vy);
  const wet = f.wet ?? 0;
  const float = (f.float ?? 0) * clamp((v - 28) / 34, 0, 1);

  // Steering wheel: quick to come back to straight, slower to wind on at speed.
  const back = Math.abs(input.steer) < Math.abs(b.steer) || input.steer * b.steer < 0;
  const rate = back ? 8.5 : 6.4 - 2.9 * clamp(v / 85, 0, 1);
  b.steer += clamp(input.steer - b.steer, -rate * dt, rate * dt);

  // Gears.
  b.shift = Math.max(0, b.shift - dt);
  const want = (up: boolean): void => {
    const g = clamp(b.gear + (up ? 1 : -1), 1, GEARS.length);
    if (g === b.gear) return;
    if (!up && v > GEARS[g - 1] * 1.06) return;
    b.gear = g;
    b.shift = SHIFT_TIME;
  };
  if (manual) {
    if (input.up) want(true);
    if (input.down) want(false);
  } else if (!b.shift) {
    if (v > GEARS[b.gear - 1] * 0.975) want(true);
    else if (b.gear > 1 && v < GEARS[b.gear - 2] * 0.8) want(false);
  }
  const ratio = v / GEARS[b.gear - 1];
  const wheelspin = v < 14 ? input.throttle * (1 - v / 14) * 0.35 : 0;
  const goal = clamp(IDLE + (REDLINE - IDLE) * Math.max(ratio * 1.02 - 0.02, wheelspin), IDLE, REDLINE * 1.03);
  b.rpm += (goal - b.rpm) * Math.min(1, dt * 22);
  // The engine pulls hardest near the top of a gear, so short-shifting costs.
  const pull = b.shift || ratio > 1.03 ? 0 : manual ? 0.72 + 0.28 * Math.sin(clamp(ratio, 0, 1) * 1.75) : 1;

  const load = clamp(1 + (f.dip * v * v) / G, 0.55, 1.5);
  // Fast through standing water the tyres ride up on it, and there is little to steer or stop with.
  const g = f.grip * load * (1 - 0.42 * float);
  const lat = lateralGrip(spec, v) * g;

  // Along the car.
  const air = spec.drag * v * v * (1 - 0.42 * f.tow);
  const drive = driveForce({ ...spec, power: spec.power * (1 + 0.2 * f.boost) }, v) * Math.min(1, f.grip * 1.05) * input.throttle * pull;
  const brakes = brakeForce(spec, v) * g * input.brake;
  const coast = input.throttle < 0.05 && v > 1 ? 1.6 + v * 0.02 : 0;
  let ax = drive - air - coast - (v > 0.5 ? brakes + float * 5 + f.mud * clamp(v / 24, 0.15, 1.6) : 0) - G * f.grade;
  if (v <= 0.5 && input.throttle < 0.05 && Math.abs(ax) < 3) ax = -b.vx / dt / 4;

  // Across it: what braking and power leave of the tyre.
  const used = clamp((input.brake > 0 ? brakes : drive * 0.72) / Math.max(1, brakeForce(spec, v) * g), 0, 1);
  const room = lat * Math.sqrt(1 - 0.5 * used * used);
  const kMax = Math.min(1 / 7.5, (lat * 1.1) / Math.max(1, v * v));
  // Power on out of a slow corner swings the tail; the brakes tuck the nose in.
  const loose = (clamp((38 - v) / 26, 0, 1) + wet * 0.4 * clamp((62 - v) / 34, 0, 1)) * clamp(input.throttle - 0.55, 0, 0.45) * Math.abs(b.steer) * 0.7;
  const trail = input.brake * clamp(v / 40, 0, 1) * 0.1;
  const slip = Math.atan2(b.vy, Math.max(3, v));
  const SLIP = PEAK * (1 + 0.2 * wet);
  // Past the peak the rear tyres pull the car back into line, so a slide is
  // something to hold and gather up rather than the start of a spin.
  const loosened = Math.sign(slip) * Math.max(0, Math.abs(slip) - SLIP * 0.75);
  const yaw = b.steer * kMax * v * (f.front ?? 1) * (1 + loose + trail + 0.3 * (f.tail ?? 0) * clamp(v / 45, 0, 1)) + loosened * (6.5 - 0.9 * wet);
  b.r += (yaw - b.r) * Math.min(1, dt * (v > 8 ? 13 - 2 * wet - 4 * float : 18));

  const s = Math.abs(slip) / SLIP;
  const curve = s < 1 ? s * (1.5 - 0.5 * s * s) : Math.max(0.8, 1.04 - 0.04 * s);
  const ay = -Math.sign(slip) * room * curve;

  b.slide += (clamp((s - 0.86) * 1.6, 0, 1) - b.slide) * Math.min(1, dt * 12);
  const locked = input.brake > 0.9 && v > 12 && v < 58 ? 0.55 : 0;
  b.lock += (Math.max(locked, wheelspin * 2.4 * (speed > 0.6 ? 1 : 0.3)) - b.lock) * Math.min(1, dt * 10);

  const vx = b.vx;
  b.vx += (ax + b.r * b.vy) * dt;
  b.vy += (ay - b.r * vx) * dt;
  if (Math.abs(b.vx) < 3) b.vy *= 1 - Math.min(1, dt * 10);
  if (b.vx < 0) b.vx = Math.max(b.vx, -1);
  b.a += b.r * dt;
  const c = Math.cos(b.a);
  const n = Math.sin(b.a);
  b.x += (c * b.vx - n * b.vy) * dt;
  b.z += (n * b.vx + c * b.vy) * dt;
  b.ax += (ax - b.ax) * Math.min(1, dt * 14);
  b.ay += (b.r * vx - b.ay) * Math.min(1, dt * 14);
}
