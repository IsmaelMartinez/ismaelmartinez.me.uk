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

let printed: ReadonlyMap<string, string> | undefined;
/** What is printed on the letter key in that place: on an AZERTY board the one the game calls W says Z. Where the browser will not say (only Chromium does, and not in every frame), the American letter. */
export const keyName = (code: string): string => (printed?.get(code) ?? code.slice(3)).toUpperCase();
export async function readKeys(nav: object = navigator): Promise<void> {
  try {
    printed = await (nav as { keyboard?: { getLayoutMap?(): Promise<ReadonlyMap<string, string>> } }).keyboard?.getLayoutMap?.();
  } catch {
    printed = undefined;
  }
}

/** The same for a gamepad, by the numbers of the standard mapping. What is read and what the how-to says both come from here. */
export const PAD: Record<Action, readonly number[]> = {
  left: [14], right: [15], gas: [7, 0], brake: [6, 2],
  boost: [1, 5], up: [5], down: [4], behind: [11],
  view: [3], restart: [8], pit: [12], pause: [9]
};
/** What is printed on them. The cross has a sign of its own, or its up would be taken for the keyboard's arrow. */
export const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '\u271A\u2191', '\u271A\u2193', '\u271A\u2190', '\u271A\u2192'];
export const padName = (a: Action): string => PAD_NAMES[PAD[a][0]];
/** And the buttons that work the menus. */
export const MENU = { pick: 0, back: 1, before: 4, after: 5 } as const;
/** How far a stick has to go to count as somebody's hand on it, and how far back the right one to look behind. */
const PUSHED = 0.4;
const GLANCE = 0.6;

/** A gamepad as the browser gives it. */
export interface Plugged {
  index: number;
  connected: boolean;
  mapping: string;
  axes: readonly number[];
  buttons: readonly { value: number }[];
}

/**
 * Which of the pads is in somebody's hands: the one on which a button last went down or a stick was last pushed. A stick that
 * only drifts never goes anywhere, so it takes nothing from anybody. One that is laid out some other way is never read, since
 * its numbers would mean the wrong things; it is only noticed, so that it can be said.
 */
export function createPads() {
  const seen = new Map<number, { buttons: number[]; sticks: boolean[] }>();
  let held = -1;
  return {
    read(list: readonly (Plugged | null)[]) {
      const all = list.filter((g): g is Plugged => Boolean(g?.connected));
      const known = all.filter(g => g.mapping === 'standard');
      const lost = held >= 0 && !known.some(g => g.index === held);
      if (lost) held = -1;
      let odd = false;
      let pad: Pad & { index: number } | null = null;
      let was: readonly number[] = [];
      const kept = new Map(seen);
      seen.clear();
      for (const g of all) {
        const before = kept.get(g.index);
        const buttons = g.buttons.map(b => b.value);
        const sticks = g.axes.map(v => Math.abs(v) > PUSHED);
        seen.set(g.index, { buttons, sticks });
        const pressed = buttons.some((v, k) => v > 0.5 && !((before?.buttons[k] ?? 0) > 0.5));
        if (g.mapping !== 'standard') odd ||= pressed;
        else if (pressed || sticks.some((on, k) => on && !before?.sticks[k])) held = g.index;
      }
      // One alone needs no choosing.
      const g = known.find(q => q.index === held) ?? (known.length === 1 ? known[0] : undefined);
      if (g) {
        held = g.index;
        pad = { index: g.index, axes: g.axes, buttons: seen.get(g.index)!.buttons };
        was = kept.get(g.index)?.buttons ?? [];
      }
      return { pad, was, lost, odd };
    }
  };
}

/** Looking back, from a gamepad. */
export const glances = (pad: Pad | null): boolean => Boolean(pad && (PAD.behind.some(k => (pad.buttons[k] ?? 0) > 0.5) || (pad.axes[3] ?? 0) > GLANCE));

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
    const b = (a: Action): number => Math.max(0, ...PAD[a].map(k => pad.buttons[k] ?? 0));
    if (!steer) steer = clamp(shape(pad.axes[0] ?? 0) + (b('right') > 0.5 ? 1 : 0) - (b('left') > 0.5 ? 1 : 0), -1, 1);
    throttle = Math.max(throttle, b('gas'));
    brake = Math.max(brake, b('brake'));
    boost ||= b('boost') > 0.5;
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
