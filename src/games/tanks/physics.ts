/**
 * Projectile ballistics. Coordinates follow canvas convention: y grows
 * downwards, so gravity is positive and launch angles point "up" with
 * negative vy. Angles are degrees from horizontal-right (0 = right,
 * 90 = straight up, 180 = left).
 */
import { surfaceYAt } from './terrain';

export const GRAVITY = 240; // px/s²
const POWER_TO_SPEED = 5.5; // px/s per power point (power range 10–100)
/** Seconds to a step of a shell in the live game. Longer steps fly another curve. */
const SHELL_STEP = 1 / 120;

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export function launchProjectile(
  x: number,
  y: number,
  angleDeg: number,
  power: number
): Projectile {
  const rad = (angleDeg * Math.PI) / 180;
  const speed = power * POWER_TO_SPEED;
  return { x, y, vx: Math.cos(rad) * speed, vy: -Math.sin(rad) * speed };
}

/** Advances a projectile by dt seconds. Wind is a horizontal acceleration. */
export function stepProjectile(p: Projectile, wind: number, dt: number): void {
  p.vx += wind * dt;
  p.vy += GRAVITY * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

/**
 * Skips a shell off the ground: it lifts clear of the surface, flips its
 * downward velocity back upward, and bleeds both velocity components by
 * `restitution` (0..1) so each bounce is shorter than the last. Used by the
 * Skipper weapon; keeps the bounce maths pure and unit-testable.
 */
export function bounceOffSurface(p: Projectile, surfaceY: number, restitution: number): void {
  p.y = surfaceY - 1;
  p.vy = -Math.abs(p.vy) * restitution;
  p.vx *= restitution;
}

/**
 * Whether a shell is gone for good: out by a side, or under the board where
 * there is no ground. A crater can be dug down to `height` itself, so a shell
 * under it inside the field has landed.
 */
export const offField = (p: Projectile, width: number, height: number): boolean =>
  p.x < -100 || p.x > width + 100 || (p.y > height && (p.x < 0 || p.x >= width));

export interface Impact {
  x: number;
  y: number;
}

/**
 * Runs a full trajectory against the terrain and returns the impact point,
 * or null if the shot leaves the field. Used by the CPU to evaluate shots
 * with exactly the same physics the live game uses.
 */
export function simulateShot(
  ground: number[],
  width: number,
  height: number,
  startX: number,
  startY: number,
  angleDeg: number,
  power: number,
  wind: number
): Impact | null {
  const p = launchProjectile(startX, startY, angleDeg, power);
  const dt = SHELL_STEP;
  const maxSteps = 120 * 15;
  for (let i = 0; i < maxSteps; i++) {
    stepProjectile(p, wind, dt);
    if (offField(p, width, height)) return null;
    if (p.y >= surfaceYAt(ground, p.x) && p.x >= 0 && p.x < width) {
      return { x: p.x, y: Math.min(p.y, height) };
    }
  }
  return null;
}

/** How far past the top of its flight the rookie's line follows a shell, as a share of the climb. */
const PAST_THE_TOP = 0.35;
/** A flat shot has hardly any climb, so its line is this many seconds long, or this share of the flight if that is less. */
const LINE_LEAST = 0.8;
const LINE_SHARE = 0.7;

/**
 * The way a shell would go, wind and all, from the muzzle to a little past the
 * top of its flight: enough to see how it bends, and never where it lands
 * unless a hill comes first.
 */
export function flightLine(ground: number[], start: Impact, angleDeg: number, power: number, wind: number): Impact[] {
  const p = launchProjectile(start.x, start.y, angleDeg, power);
  const curve = ((-p.vy / GRAVITY) * (1 + PAST_THE_TOP)) / SHELL_STEP;
  const least = LINE_LEAST / SHELL_STEP;
  const line = [{ x: p.x, y: p.y }];
  let flight = Infinity;
  for (let i = 0; i < Math.max(curve, least / LINE_SHARE); i++) {
    stepProjectile(p, wind, SHELL_STEP);
    if (p.x >= 0 && p.x < ground.length && p.y >= surfaceYAt(ground, p.x)) {
      flight = i;
      break;
    }
    line.push({ x: p.x, y: p.y });
  }
  return line.slice(0, 1 + Math.ceil(Math.max(curve, Math.min(least, flight * LINE_SHARE))));
}

const FALL_GRAVITY = 600; // px/s² for tanks dropping into craters

export interface FallBody {
  /** Vertical position (canvas y, grows downwards). */
  y: number;
  /** y where the current fall started, or null when grounded. */
  fallFrom: number | null;
  fallVy: number;
}

/**
 * Advances a body's gravity drop towards the terrain surface below it.
 *
 * A fall in progress always continues until the body actually reaches the
 * surface — the landing test must not depend on the takeoff threshold, or a
 * step that ends within that margin of the surface would leave `fallFrom`
 * set forever (which froze the game while it waited for tanks to settle).
 *
 * Returns the total drop height on the step the body lands, otherwise null.
 */
export function stepFall(body: FallBody, surface: number, dt: number): number | null {
  if (body.fallFrom === null) {
    if (body.y >= surface - 0.5) {
      // Grounded; track terrain that collapsed by less than the threshold.
      body.y = surface;
      return null;
    }
    body.fallFrom = body.y;
    body.fallVy = 0;
  }
  body.fallVy += FALL_GRAVITY * dt;
  body.y = Math.min(surface, body.y + body.fallVy * dt);
  if (body.y >= surface) {
    const drop = surface - body.fallFrom;
    body.fallFrom = null;
    body.fallVy = 0;
    return drop;
  }
  return null;
}

/** Linear-falloff blast damage; 0 outside the radius, maxDamage at the centre. */
export function explosionDamage(
  impactX: number,
  impactY: number,
  targetX: number,
  targetY: number,
  radius: number,
  maxDamage: number
): number {
  const dist = Math.hypot(targetX - impactX, targetY - impactY);
  if (dist >= radius) return 0;
  return Math.round(maxDamage * (1 - dist / radius));
}
