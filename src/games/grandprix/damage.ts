/**
 * A car that can break. Every part has its own health and its own way of
 * spoiling the car: a front wing takes the steering with it, a rear wing the
 * corners, a wheel nearly everything. Optional (`Settings.toll`), and the
 * same rules hold for the player and the rivals. Pure and DOM-free.
 */
import { clamp } from '../engine/math';
import type { CarSpec } from './car';
import { seconds, type Plan, type State } from './change';

export const PARTS = ['frontWing', 'rearWing', 'fl', 'fr', 'rl', 'rr', 'engine'] as const;
export type Part = (typeof PARTS)[number];
export const WHEELS = ['fl', 'fr', 'rl', 'rr'] as const satisfies readonly Part[];
const isWheel = (p: Part): boolean => (WHEELS as readonly Part[]).includes(p);

export interface Condition {
  /** 1 is new, 0 is gone. */
  parts: Record<Part, number>;
  /** Rubber left, 1 to 0. */
  tyres: number;
  /** On the softer set, which holds better and is gone sooner. */
  soft?: boolean;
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
    // The radiators are in the flanks.
    dealt.engine = 0.3;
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

/** Good as new for a while, then a little worse all the time, and gone at the very end. */
export const tyreGrip = (left: number): number => 1 - 0.16 * clamp((0.7 - left) / 0.55, 0, 1) - 0.26 * clamp((0.15 - left) / 0.15, 0, 1);

/** What the softer set has over the standard one in grip, and how much of its life. */
export const SOFT = { grip: 1.06, life: 0.5 };

const hurtOf = (left: number): number => (left ? (1 - left) * 0.3 : 1);
/** Worked out for every car in every frame of a race, so whoever has a place for it already gives that as `into`. */
export function effectsOf(c: Condition, into = {} as Effects): Effects {
  const p = c.parts;
  let corners = 0;
  let missing = 0;
  for (const w of WHEELS) {
    corners += hurtOf(p[w]);
    if (!p[w]) missing++;
  }
  into.grip = tyreGrip(c.tyres) * (c.soft ? SOFT.grip : 1) * Math.max(0.35, 1 - 0.17 * corners);
  into.downforce = 0.45 + 0.23 * p.frontWing + 0.32 * p.rearWing;
  into.drag = (1 - 0.12 * (p.rearWing ? 0 : 1)) * (1 + 0.5 * missing);
  into.power = (0.45 + 0.55 * clamp(p.engine / 0.85, 0, 1)) * (missing ? 0.72 : 1);
  into.front = 0.62 + 0.38 * p.frontWing;
  into.tail = 1 - p.rearWing;
  into.pull = clamp((hurtOf(p.fr) + 0.6 * hurtOf(p.rr) - hurtOf(p.fl) - 0.6 * hurtOf(p.rl)) * 0.17, -0.3, 0.3);
  into.top = missing ? 40 - 7 * (missing - 1) : 200;
  return into;
}

export const hurtSpec = (s: CarSpec, e: Effects): CarSpec => ({ power: s.power * e.power, grip: s.grip * e.grip, downforce: s.downforce * e.grip * e.downforce, drag: s.drag * e.drag, low: s.low, top: s.top });

export interface Job {
  part: Part | 'tyres';
  /** How long after the crew start it is done. */
  seconds: number;
}
/** Everything is worked on at once, so a stop is as long as its longest job. */
export const stopTime = (list: Job[]): number => Math.max(...list.map(j => j.seconds));
/** Above this nobody would trouble with it. */
const SOUND = { wheel: 0.75, other: 0.92 };
const stateOf = (health: number, sound: number): State => (health > sound ? 'fine' : health ? 'bent' : 'gone');
/** How a wing looks. */
export const wingState = (health: number): State => stateOf(health, SOUND.other);
/** What there is to do, as whoever does it sees it: `left` for pits on the left of the road, where the wheels by the garage are the car's left ones. */
export const planOf = ({ parts }: Condition, left = false): Plan => ({
  front: wingState(parts.frontWing), rear: wingState(parts.rearWing), engine: parts.engine <= SOUND.other,
  wheels: WHEELS.map((_, k) => stateOf(parts[WHEELS[left ? k ^ 1 : k]], SOUND.wheel))
});
/** What the crew would do now, the first to be done first. Fresh tyres go on whatever else is wrong. */
export function jobs(c: Condition): Job[] {
  const plan = planOf(c);
  const s = seconds(plan);
  const list: Job[] = [{ part: 'tyres', seconds: s.tyres }];
  if (plan.front !== 'fine') list.push({ part: 'frontWing', seconds: s.front });
  if (plan.rear !== 'fine') list.push({ part: 'rearWing', seconds: s.rear });
  plan.wheels.forEach((w, k) => w !== 'fine' && list.push({ part: WHEELS[k], seconds: s.wheels[k] }));
  if (plan.engine) list.push({ part: 'engine', seconds: s.engine });
  return list.sort((a, b) => a.seconds - b.seconds);
}

export function mend(c: Condition, soft = false): void {
  Object.assign(c, newCondition(), { soft: soft || undefined });
}

/** Whether a sensible driver would come in: something is off the car, or badly bent. */
export const wantsPit = (c: Condition): boolean => PARTS.some(p => c.parts[p] < (p === 'frontWing' || p === 'rearWing' ? 0.3 : isWheel(p) ? 0.35 : 0.4));
