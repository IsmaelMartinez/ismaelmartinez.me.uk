/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createThumbs, pedalAt, type Thumbs } from '../../src/games/grandprix/thumbs';
import { createWayBack } from '../../src/games/grandprix/wayback';
import { STRINGS } from '../../src/games/grandprix/strings';
import type { Touch } from '../../src/games/grandprix/input';

const box = (left: number, top: number, w: number, h: number): DOMRect => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top }) as DOMRect;
/** As they lie on a phone on its side: the gas in the corner, the brake beside it with 34 px between. */
const AT = { brake: box(660, 294, 74, 74), gas: box(768, 260, 74, 107) };

describe('which pedal a finger presses', () => {
  it('is the nearest, with nothing dead between them', () => {
    for (let x = 640; x <= 844; x++) expect(pedalAt(x, 330, null, AT), `${x}`).toBe(x < 751.5 ? 'brake' : 'gas');
  });
  it('is the other one once a finger has slid over to it, and does not chatter on the way', () => {
    let on = pedalAt(800, 330, null, AT);
    const seen: string[] = [];
    for (let x = 800; x >= 690; x--) if (pedalAt(x, 330, on, AT) !== on) seen.push(`${(on = pedalAt(x, 330, on, AT))} at ${x}`);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/^brake at 74[67]$/);
    for (const x of [750, 753, 749, 754]) expect(pedalAt(x, 330, 'brake', AT)).toBe('brake');
  });
  it('stays pressed wherever a finger strays, and is not to be hit from far off', () => {
    expect(pedalAt(700, 40, 'brake', AT)).toBe('brake');
    expect(pedalAt(700, 40, null, AT)).toBe(null);
  });
  it('is only the brake for whoever leaves the gas to the car', () => {
    expect(pedalAt(745, 330, null, { gas: null, brake: AT.brake })).toBe('brake');
    expect(pedalAt(800, 330, null, { gas: null, brake: AT.brake })).toBe(null);
  });
});

describe('the thumbs', () => {
  let touch: Touch;
  let t: Thumbs;
  let pits = 0;
  const part = (cls: string): HTMLElement => t.el.querySelector(cls)!;
  const at = (cls: string, r: DOMRect): void => void (part(cls).getBoundingClientRect = () => r);
  const finger = (on: string, kind: string, id: number, x = 0, y = 0): Event => {
    const e = Object.assign(new Event(kind, { cancelable: true, bubbles: true }), { pointerId: id, clientX: x, clientY: y, detail: 0 });
    part(on).dispatchEvent(e);
    return e;
  };
  beforeEach(() => {
    touch = { steer: 0, gas: false, brake: false, boost: false, active: true, auto: false };
    pits = 0;
    t = createThumbs(STRINGS.en, touch, () => pits++);
    at('.gp-gas', AT.gas);
    at('.gp-brake', AT.brake);
    at('.gp-wheel', box(0, 187, 354, 203));
  });
  it('go from the gas to the brake without being lifted', () => {
    finger('.gp-pedals', 'pointerdown', 1, 800, 330);
    expect(touch).toMatchObject({ gas: true, brake: false });
    finger('.gp-pedals', 'pointermove', 1, 700, 330);
    expect(touch).toMatchObject({ gas: false, brake: true });
    expect(part('.gp-brake').classList.contains('on')).toBe(true);
    finger('.gp-pedals', 'pointerup', 1);
    expect(touch).toMatchObject({ gas: false, brake: false });
  });
  it('are two: one that is lifted lets go of nothing the other holds', () => {
    finger('.gp-pedals', 'pointerdown', 1, 800, 300);
    finger('.gp-pedals', 'pointerdown', 2, 805, 350);
    finger('.gp-pedals', 'pointerup', 2);
    expect(touch.gas).toBe(true);
    finger('.gp-wheel', 'pointerdown', 3, 330, 330);
    const held = touch.steer;
    expect(held).toBe(1);
    // A palm, or the other hand, on the same half of the screen neither takes the wheel nor straightens it.
    finger('.gp-wheel', 'pointerdown', 4, 20, 330);
    finger('.gp-wheel', 'pointermove', 4, 25, 330);
    finger('.gp-wheel', 'pointerup', 4);
    expect(touch.steer).toBe(held);
    finger('.gp-wheel', 'pointercancel', 3);
    expect(touch.steer).toBe(0);
  });
  it('press the boost and the pits as they land, once, and not by sliding there', () => {
    finger('.gp-pitb', 'pointerdown', 1);
    part('.gp-pitb').dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(pits).toBe(1);
    // From a keyboard.
    part('.gp-pitb').click();
    expect(pits).toBe(2);
    finger('.gp-boostb', 'pointermove', 2);
    expect(touch.boost).toBe(false);
    finger('.gp-boostb', 'pointerdown', 2);
    expect(touch.boost).toBe(true);
    finger('.gp-boostb', 'pointercancel', 2);
    expect(touch.boost).toBe(false);
  });
  it('are all lifted when a menu comes up, and a finger still down does nothing until it lands again', () => {
    finger('.gp-pedals', 'pointerdown', 1, 800, 330);
    finger('.gp-wheel', 'pointerdown', 2, 330, 330);
    finger('.gp-boostb', 'pointerdown', 3);
    t.release();
    expect(touch).toMatchObject({ steer: 0, gas: false, brake: false, boost: false });
    finger('.gp-pedals', 'pointermove', 1, 700, 330);
    finger('.gp-wheel', 'pointermove', 2, 20, 330);
    expect(touch).toMatchObject({ steer: 0, brake: false });
  });
  it('leave the browser no double tap to zoom in on and no swipe to go back by', () => {
    for (const on of ['.gp-wheel', '.gp-pedals', '.gp-pitb']) expect(finger(on, 'touchstart', 1).defaultPrevented, on).toBe(true);
  });
});

describe('the way back of the phone itself', () => {
  /** A browser with one page before this one. */
  const phone = (back: () => void): { way: ReturnType<typeof createWayBack>; steps: () => number; swipe: () => void } => {
    let steps = 1;
    let heard = (): void => {};
    vi.spyOn(history, 'pushState').mockImplementation(() => void steps++);
    const swipe = (): void => {
      steps--;
      if (steps > 0) heard();
    };
    vi.spyOn(history, 'back').mockImplementation(swipe);
    return { way: createWayBack(on => (heard = on), back), steps: () => steps, swipe };
  };
  it('uses up a step of the game and never the race, as often as it is asked', () => {
    let asked = 0;
    const p = phone(() => void asked++);
    p.way.within(true);
    p.way.within(true);
    expect(p.steps()).toBe(2);
    for (let k = 1; k < 4; k++) {
      p.swipe();
      expect([asked, p.steps()]).toEqual([k, 2]);
    }
  });
  it('leaves from the title at the first go, whether or not a race came before', () => {
    let asked = 0;
    const p = phone(() => void asked++);
    p.way.within(false);
    expect(p.steps()).toBe(1);
    p.way.within(true);
    p.way.within(false);
    p.swipe();
    expect([asked, p.steps()]).toEqual([0, 0]);
  });
  it('puts up with a frame that forbids it', () => {
    const p = phone(() => {});
    vi.spyOn(history, 'pushState').mockImplementation(() => {
      throw new Error('no');
    });
    expect(() => p.way.within(true)).not.toThrow();
  });
});
