/** @vitest-environment jsdom */
/**
 * CALCIO '90 under two thumbs: nobody looks at their hands while they play, so
 * a thumb that comes down beside something, drifts off it or rolls on to the
 * next has to be understood.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEAD_R, FULL_R, HOLD, NEAR, deflection, followOrigin, keyUnder, wireThumbs, type Box, type Key, type Thumbs } from '../../src/games/football/thumbs';

const BOXES: ReadonlyArray<readonly [Key, Box]> = [
  ['a', { left: 292, top: 580, right: 382, bottom: 656 }],
  ['b', { left: 292, top: 516, right: 382, bottom: 576 }],
  ['c', { left: 199, top: 588, right: 288, bottom: 648 }]
];

describe('the stick', () => {
  it('turns right round in no more than its own width, however far the thumb has drifted', () => {
    let origin = { x: 100, y: 100 };
    for (let x = 100; x <= 300; x += 5) origin = followOrigin(origin, { x, y: 100 });
    expect(deflection(origin, { x: 300, y: 100 }).x).toBe(1);
    // Back the other way: nothing at half way, everything by the end.
    expect(deflection(followOrigin(origin, { x: 300 - FULL_R, y: 100 }), { x: 300 - FULL_R, y: 100 }).x).toBe(0);
    const back = { x: 300 - 2 * FULL_R, y: 100 };
    expect(deflection(followOrigin(origin, back), back).x).toBe(-1);
  });

  it('stays where it is under a thumb that stays on it', () => {
    const origin = { x: 50, y: 50 };
    expect(followOrigin(origin, { x: 50 + FULL_R, y: 50 })).toBe(origin);
    expect(deflection(origin, { x: 50 + DEAD_R, y: 50 })).toEqual({ x: 0, y: 0 });
  });
});

describe('the buttons', () => {
  it('has the nearest one for a thumb that comes down beside them, and none for one far off', () => {
    expect(keyUnder(BOXES, { x: 340, y: 610 })).toBe('a');
    expect(keyUnder(BOXES, { x: 210, y: 588 - NEAR + 2 })).toBe('c');
    expect(keyUnder(BOXES, { x: 340, y: 516 - NEAR + 2 })).toBe('b');
    expect(keyUnder(BOXES, { x: 210, y: 588 - NEAR - 2 })).toBeNull();
  });

  it('goes with a thumb that rolls, and keeps a wobble', () => {
    expect(keyUnder(BOXES, { x: 300, y: 620 }, 'c')).toBe('a');
    expect(keyUnder(BOXES, { x: 340, y: 656 + HOLD - 1 }, 'a')).toBe('a');
    expect(keyUnder(BOXES, { x: 340, y: 656 + HOLD + 1 }, 'a')).toBeNull();
    // Off them all, it presses nothing by coming near one.
    expect(keyUnder(BOXES, { x: 340, y: 660 }, null)).toBeNull();
  });
});

describe('thumbs on the page', () => {
  const stick = { x: 0, y: 0, active: false };
  const pads = { a: false, b: false, c: false };
  const dropped = vi.fn();
  let thumbs: Thumbs;
  let on = true;

  function finger(type: string, id: number, x: number, y: number, target: string): boolean {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
    Object.assign(event, { pointerId: id, pointerType: 'touch' });
    document.getElementById(target)!.dispatchEvent(event);
    return event.defaultPrevented;
  }

  beforeEach(() => {
    vi.stubGlobal('innerWidth', 390);
    on = true;
    document.body.innerHTML = `<div id="root"><button id="btn-pause"></button><div class="cabinet"><canvas id="picture"></canvas><div id="pad"><div id="stick"><i id="stick-nub"></i></div>
      <button id="btn-pass">PASS</button><button id="btn-cross">CROSS</button><button id="btn-shoot">SHOOT</button></div></div></div>`;
    for (const [key, id] of [['a', 'btn-shoot'], ['b', 'btn-cross'], ['c', 'btn-pass']] as const) {
      const box = BOXES.find(([k]) => k === key)![1];
      document.getElementById(id)!.getBoundingClientRect = () => box as DOMRect;
    }
    thumbs = wireThumbs(document.getElementById('root')!, { stick, pads }, { playing: () => on, touched: () => {}, dropped });
  });

  afterEach(() => {
    thumbs.release();
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.unstubAllGlobals();
  });

  it('steers from anywhere on the left of the cabinet, and keeps the page from scrolling away', () => {
    expect(finger('pointerdown', 1, 150, 560, 'pad')).toBe(true);
    finger('pointermove', 1, 150 + FULL_R, 560, 'pad');
    expect(stick).toEqual({ x: 1, y: 0, active: true });
    finger('pointerup', 1, 150 + FULL_R, 560, 'pad');
    expect(stick).toEqual({ x: 0, y: 0, active: false });
  });

  it('leaves the page alone when nothing is being played', () => {
    on = false;
    expect(finger('pointerdown', 1, 150, 560, 'pad')).toBe(false);
    expect(stick.active).toBe(false);
  });

  it('rolls from a pass into a shot, with the stick held by the other thumb', () => {
    finger('pointerdown', 1, 60, 580, 'stick');
    finger('pointermove', 1, 60, 580 - FULL_R, 'stick');
    finger('pointerdown', 2, 240, 610, 'btn-pass');
    expect(pads).toEqual({ a: false, b: false, c: true });
    thumbs.seen();
    // A touch goes on being sent to what it began on.
    finger('pointermove', 2, 310, 612, 'btn-pass');
    expect(pads).toEqual({ a: true, b: false, c: false });
    expect(stick.y).toBe(-1);
    thumbs.seen();
    finger('pointerup', 2, 310, 612, 'btn-pass');
    expect(pads).toEqual({ a: false, b: false, c: false });
    expect(stick.active).toBe(true);
  });

  it('keeps a button through the wobble of a thumb that landed beside it', () => {
    finger('pointerdown', 2, 340, 516 - NEAR + 1, 'pad');
    thumbs.seen();
    finger('pointermove', 2, 341, 516 - NEAR, 'pad');
    thumbs.seen();
    expect(pads.b).toBe(true);
  });

  it('gives a second finger the pass, though on a narrow phone it begins left of the middle', () => {
    vi.stubGlobal('innerWidth', 430);
    finger('pointerdown', 1, 60, 580, 'stick');
    finger('pointerdown', 2, 190, 610, 'pad');
    expect(pads.c).toBe(true);
  });

  it('counts a quick tap once, and one the browser took away not at all', () => {
    finger('pointerdown', 2, 340, 610, 'btn-shoot');
    finger('pointerup', 2, 340, 610, 'btn-shoot');
    expect(pads.a).toBe(true);
    thumbs.seen();
    expect(pads.a).toBe(false);
    finger('pointerdown', 3, 340, 610, 'btn-shoot');
    finger('pointercancel', 3, 340, 610, 'btn-shoot');
    expect(pads.a).toBe(false);
  });

  it('says so when a shot is taken away, though not while another finger has it', () => {
    dropped.mockClear();
    finger('pointerdown', 2, 340, 610, 'btn-shoot');
    finger('pointerdown', 3, 340, 610, 'btn-shoot');
    thumbs.seen();
    finger('pointercancel', 2, 340, 610, 'btn-shoot');
    expect(dropped).not.toHaveBeenCalled();
    finger('pointercancel', 3, 340, 610, 'btn-shoot');
    expect(dropped).toHaveBeenCalledTimes(1);
  });

  it('never gives a thumb to a button that is not shown', () => {
    for (const id of ['btn-pass', 'btn-cross']) document.getElementById(id)!.textContent = '';
    finger('pointerdown', 2, 282, 610, 'pad');
    expect(pads).toEqual({ a: true, b: false, c: false });
    thumbs.seen();
    finger('pointermove', 2, 270, 610, 'pad');
    expect(pads).toEqual({ a: true, b: false, c: false });
  });

  it('counts a tap that is over before the game has looked', () => {
    finger('pointerdown', 3, 340, 610, 'btn-shoot');
    finger('pointerup', 3, 340, 610, 'btn-shoot');
    expect(pads.a).toBe(true);
    thumbs.seen();
    expect(pads.a).toBe(false);
  });
});
