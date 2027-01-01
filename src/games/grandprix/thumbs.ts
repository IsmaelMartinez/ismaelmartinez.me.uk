/**
 * The controls under the thumbs of a phone. The browser's own buttons will not do for them: a finger belongs to the button it came down on, so a
 * thumb rolled from the gas to the brake, as anybody's is, went on giving gas, and one finger let go of what another still held. Here every finger is
 * followed by itself: the two pedals are one field in which each finger presses the pedal nearest to it, and the wheel is held by one finger at a time.
 */
import { clamp } from '../engine/math';
import { h } from './dom';
import { padSteer, type Touch } from './input';
import type { Strings } from './strings';

export type Pedal = 'gas' | 'brake';
type Rect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;
/** Px a finger has to be nearer to the other pedal than to its own to change over, so that one lying between the two does not chatter. */
const STICKS = 8;
/** Px beside a pedal at which a finger that comes down still means it. */
const REACH = 34;

const off = (x: number, y: number, r: Rect): number => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));

/** The pedal a finger at `x`, `y` presses, that was on `was` until now. Once down it is on one or the other until it is lifted. */
export function pedalAt(x: number, y: number, was: Pedal | null, at: Record<Pedal, Rect | null>): Pedal | null {
  const gas = at.gas ? off(x, y, at.gas) - (was === 'gas' ? STICKS : 0) : Infinity;
  const brake = at.brake ? off(x, y, at.brake) - (was === 'brake' ? STICKS : 0) : Infinity;
  // Far from both, a thumb that has only strayed presses what it did, and one that has just come down meant neither.
  if (Math.min(gas, brake) > REACH) return was;
  // Between the two and nearer to neither, slowing down is the safer answer.
  return gas < brake ? 'gas' : 'brake';
}

export interface Thumbs {
  el: HTMLElement;
  pit: HTMLElement;
  /** Every finger is taken as lifted: a menu has come up, or the buttons have gone from under them. */
  release(): void;
  /** Whether the gas is the thumb's to press. */
  gas(own: boolean): void;
}

export function createThumbs(T: Strings, touch: Touch, onPit: () => void): Thumbs {
  const face = (cls: string, word: string): HTMLElement => h('button', { type: 'button', class: cls }, word);
  const pedals = { gas: face('gp-gas', T.btnGas), brake: face('gp-brake', T.btnBrake) };
  const field = h('div', { class: 'gp-pedals' });
  const boost = face('gp-boostb', T.btnBoost);
  const pit = face('gp-pitb', T.btnPit);
  const knob = h('i');
  const wheel = h('div', { class: 'gp-wheel', role: 'slider', 'aria-label': T.kSteer, 'aria-valuemin': '-1', 'aria-valuemax': '1', 'aria-valuenow': '0' }, h('b', {}, '\u25C0'), h('b', {}, '\u25B6'), knob);
  const el = h('div', { class: 'gp-touch', hidden: true }, wheel, field, pedals.gas, pedals.brake, boost, pit);

  /** Which finger is on what. */
  const feet = new Map<number, Pedal>();
  const boosting = new Set<number>();
  let holder: number | null = null;
  const press = (): void => {
    for (const k of ['gas', 'brake'] as const) {
      touch[k] = [...feet.values()].includes(k);
      pedals[k].classList.toggle('on', touch[k]);
    }
    touch.boost = boosting.size > 0;
    boost.classList.toggle('on', touch.boost);
  };
  /** A finger is followed wherever it goes until it is lifted. The browser may have let go of it already. */
  const follow = (e: PointerEvent): void => {
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // Then it is followed for as long as it stays.
    }
  };
  const lifted = (on: HTMLElement, letGo: (id: number) => void): void => {
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) on.addEventListener(n, e => {
      letGo(e.pointerId);
      press();
    });
  };

  const step = (e: PointerEvent): void => {
    const place = (b: HTMLElement): DOMRect | null => (b.hidden ? null : b.getBoundingClientRect());
    const on = pedalAt(e.clientX, e.clientY, feet.get(e.pointerId) ?? null, { gas: place(pedals.gas), brake: place(pedals.brake) });
    if (on) feet.set(e.pointerId, on);
    press();
  };
  field.addEventListener('pointerdown', e => {
    follow(e);
    step(e);
  });
  field.addEventListener('pointermove', e => {
    if (feet.has(e.pointerId)) step(e);
  });
  lifted(field, id => feet.delete(id));

  // These two act as they are pressed, and are not to be reached by sliding.
  boost.addEventListener('pointerdown', e => {
    follow(e);
    boosting.add(e.pointerId);
    press();
  });
  lifted(boost, id => boosting.delete(id));
  pit.addEventListener('pointerdown', onPit);
  // From a keyboard it is a click that no finger made.
  pit.addEventListener('click', e => {
    if (e.detail === 0) onPit();
  });

  const turn = (e: PointerEvent): void => {
    const q = wheel.getBoundingClientRect();
    // Behind a menu it has no width, and a thumb still down on it would steer by nought over nought.
    if (!q.width) return;
    const at = clamp(((e.clientX - q.left) / q.width) * 2 - 1, -0.72, 0.72);
    touch.steer = padSteer(at / 0.72);
    knob.style.left = `${50 + at * 50}%`;
  };
  const straight = (): void => {
    holder = null;
    wheel.classList.remove('on');
    touch.steer = 0;
  };
  wheel.addEventListener('pointerdown', e => {
    if (holder !== null) return;
    follow(e);
    holder = e.pointerId;
    wheel.classList.add('on');
    turn(e);
  });
  wheel.addEventListener('pointermove', e => {
    if (e.pointerId === holder) turn(e);
  });
  lifted(wheel, id => void (id === holder && straight()));

  // Neither a double tap that zooms, nor a word taken hold of, nor, where the browser asks first, a swipe in from the edge that leaves the page.
  for (const n of ['touchstart', 'contextmenu'] as const) el.addEventListener(n, e => e.cancelable && e.preventDefault(), { passive: false });

  return {
    el, pit,
    release() {
      feet.clear();
      boosting.clear();
      straight();
      press();
    },
    gas(own) {
      pedals.gas.hidden = !own;
    }
  };
}
