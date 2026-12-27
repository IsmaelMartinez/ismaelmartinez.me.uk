/**
 * The player's hands. Keyboard, gamepad and touch all come out as one
 * `DriveInput`; the merging is pure so it can be tested without a browser.
 */
import type { DriveInput } from './car';
import { clamp } from '../engine/math';

export interface Pad {
  axes: readonly number[];
  /** Pressed amount of each button, 0 to 1. */
  buttons: readonly number[];
}

export interface Touch {
  steer: number;
  gas: boolean;
  brake: boolean;
  boost: boolean;
  /** True once a finger has been used. */
  active: boolean;
  /** The option that keeps the throttle down unless the brake is on. */
  auto: boolean;
}

/** Codes, not characters, so the layout under the fingers is the same on every keyboard. */
export const KEYS = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'],
  boost: ['Space', 'ShiftLeft', 'ShiftRight'], up: ['KeyE', 'KeyX'], down: ['KeyQ', 'KeyZ'], behind: ['KeyB', 'KeyF'],
  view: ['KeyC', 'KeyV'], restart: ['KeyR'], pit: ['KeyT'], pause: ['Escape', 'KeyP']
} as const;
export type Action = keyof typeof KEYS;

export const DEADZONE = 0.1;

/** A stick with its slack taken out and its middle softened. */
export function shape(v: number): number {
  const m = Math.abs(v);
  if (m < DEADZONE) return 0;
  const u = clamp((m - DEADZONE) / (1 - DEADZONE), 0, 1);
  return Math.sign(v) * (0.55 * u + 0.45 * u * u);
}

/**
 * Where a thumb is on the steering pad, -1 to 1 across it, as lock. Either end
 * works as a button; sliding between them holds anything in the middle.
 */
export function padSteer(at: number): number {
  const m = Math.abs(at);
  return m < 0.08 ? 0 : Math.sign(at) * clamp((m - 0.08) / 0.5, 0, 1);
}

export function composeInput(keys: ReadonlySet<string>, pad: Pad | null, touch: Touch): DriveInput {
  const held = (a: Action): boolean => KEYS[a].some(k => keys.has(k));
  let steer = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
  let throttle = held('gas') ? 1 : 0;
  let brake = held('brake') ? 1 : 0;
  let boost = held('boost');
  if (pad) {
    const b = (k: number): number => pad.buttons[k] ?? 0;
    if (!steer) steer = clamp(shape(pad.axes[0] ?? 0) + (b(15) > 0.5 ? 1 : 0) - (b(14) > 0.5 ? 1 : 0), -1, 1);
    throttle = Math.max(throttle, b(7), b(0));
    brake = Math.max(brake, b(6), b(2));
    boost ||= b(1) > 0.5 || b(5) > 0.5;
  }
  if (touch.active) {
    if (!steer) steer = clamp(touch.steer, -1, 1);
    if (touch.brake) brake = 1;
    if (touch.gas || (touch.auto && !brake)) throttle = 1;
    boost ||= touch.boost;
  }
  // The brake wins: nobody means both.
  if (brake > 0.3) throttle *= 0.15;
  return { steer, throttle, brake, boost };
}
