/**
 * A car that can break. Every part has its own health and its own way of
 * spoiling the car: a front wing takes the steering with it, a rear wing the
 * corners, a wheel nearly everything. Optional (`Settings.toll`), and the
 * same rules hold for the player and the rivals. Pure and DOM-free.
 */
import { clamp } from '../engine/math';
import type { CarSpec } from './car';

export const PARTS = ['frontWing', 'rearWing', 'fl', 'fr', 'rl', 'rr', 'engine'] as const;
export type Part = (typeof PARTS)[number];
export const WHEELS = ['fl', 'fr', 'rl', 'rr'] as const satisfies readonly Part[];
const isWheel = (p: Part): boolean => (WHEELS as readonly Part[]).includes(p);

export interface Condition {
  /** 1 is new, 0 is gone. */
  parts: Record<Part, number>;
  /** Rubber left, 1 to 0. */
  tyres: number;
}

/** What a race takes out of a car: nothing, its tyres, or its tyres and anything it hits. */
export type Toll = 'none' | 'tyres' | 'damage';

export const newCondition = (): Condition => ({ parts: { frontWing: 1, rearWing: 1, fl: 1, fr: 1, rl: 1, rr: 1, engine: 1 }, tyres: 1 });

/** A knock lighter than this leaves no mark, so rubbing wheels or a wall is free. */
export const SAFE_KNOCK = 0.14;

/**
 * A blow at a point of the car: `ahead` from -1 (tail) to 1 (nose), `right`
 * from -1 to 1. Returns the parts it finished off.
 */
export function strike(c: Condition, ahead: number, right: number, force: number): Part[] {
  const hard = (force - SAFE_KNOCK) * 1.15;
  if (hard <= 0) return [];
  const dealt: Partial<Record<Part, number>> = {};
  const side = clamp((Math.abs(right) - 0.25) / 0.5, 0, 1);
  if (ahead > 0.35) {
    dealt.frontWing = 1.25;
    dealt[right > 0 ? 'fr' : 'fl'] = 0.72 * side;
  } else if (ahead < -0.35) {
    dealt.rearWing = 1.05;
    dealt.engine = 0.5;
    dealt[right > 0 ? 'rr' : 'rl'] = 0.66 * side;
  } else {
    dealt[right > 0 ? 'fr' : 'fl'] = 0.5;
    dealt[right > 0 ? 'rr' : 'rl'] = 0.5;
  }
  const lost: Part[] = [];
  for (const p of PARTS) {
    const d = dealt[p];
    if (!d || !c.parts[p]) continue;
    const left = c.parts[p] - d * hard;
    // The engine never dies outright: there is always a way back to the pits.
    c.parts[p] = p === 'engine' ? Math.max(0.12, left) : left < 0.06 ? 0 : left;
    if (!c.parts[p]) lost.push(p);
  }
  return lost;
}

export interface Effects {
  grip: number;
  downforce: number;
  drag: number;
  power: number;
  /** How well the nose answers the wheel. */
  front: number;
  /** How ready the tail is to step out. */
  tail: number;
  /** Steering the car adds by itself, towards the hurt corner. */
  pull: number;
  /** Fastest it will go, m/s. */
  top: number;
}

/** Worn rubber gives little warning and then a lot. */
export const tyreGrip = (left: number): number => 1 - 0.1 * clamp((0.6 - left) / 0.4, 0, 1) - 0.25 * clamp((0.2 - left) / 0.2, 0, 1);

export function effectsOf(c: Condition): Effects {
  const p = c.parts;
  const hurt = (w: Part): number => (p[w] ? (1 - p[w]) * 0.3 : 1);
  const corners = WHEELS.reduce((s, w) => s + hurt(w), 0);
  const missing = WHEELS.filter(w => !p[w]).length;
  return {
    grip: tyreGrip(c.tyres) * Math.max(0.35, 1 - 0.17 * corners),
    downforce: 0.45 + 0.23 * p.frontWing + 0.32 * p.rearWing,
    drag: (1 - 0.12 * (p.rearWing ? 0 : 1)) * (1 + 0.5 * missing),
    power: (0.45 + 0.55 * clamp(p.engine / 0.85, 0, 1)) * (missing ? 0.72 : 1),
    front: 0.62 + 0.38 * p.frontWing,
    tail: 1 - p.rearWing,
    pull: clamp((hurt('fr') + 0.6 * hurt('rr') - hurt('fl') - 0.6 * hurt('rl')) * 0.17, -0.3, 0.3),
    top: missing ? 40 - 7 * (missing - 1) : 200
  };
}

export const hurtSpec = (s: CarSpec, e: Effects): CarSpec => ({ power: s.power * e.power, grip: s.grip * e.grip, downforce: s.downforce * e.grip * e.downforce, drag: s.drag * e.drag });

export interface Job {
  part: Part | 'tyres';
  seconds: number;
}
/** What the crew would do now, in order. Fresh tyres go on whatever else is wrong. */
export function jobs(c: Condition): Job[] {
  const list: Job[] = [{ part: 'tyres', seconds: 4.4 }];
  for (const p of PARTS) {
    if (c.parts[p] > 0.92) continue;
    if (isWheel(p)) {
      if (c.parts[p] < 0.75) list.push({ part: p, seconds: c.parts[p] ? 1.2 : 2.2 });
    } else list.push({ part: p, seconds: p === 'frontWing' ? 1.6 : p === 'rearWing' ? 2.2 : 2 });
  }
  return list;
}

export function mend(c: Condition): void {
  Object.assign(c, newCondition());
}

/** Whether a sensible driver would come in: something is off the car, or badly bent. */
export const wantsPit = (c: Condition): boolean => PARTS.some(p => c.parts[p] < (p === 'frontWing' || p === 'rearWing' ? 0.3 : isWheel(p) ? 0.35 : 0.4));
