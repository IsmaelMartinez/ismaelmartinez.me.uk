/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPause } from '../../src/games/engine/pause';

describe('createPause', () => {
  let hidden = false;
  let running = true;
  const changed = vi.fn();
  let canvas: HTMLCanvasElement;
  let button: HTMLButtonElement;

  beforeEach(() => {
    hidden = false;
    running = true;
    changed.mockClear();
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    document.body.innerHTML = '<button id="pause-btn" aria-pressed="false"></button><canvas></canvas>';
    canvas = document.querySelector('canvas')!;
    button = document.querySelector('button')!;
  });
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.restoreAllMocks();
  });
  const make = () => createPause(canvas, () => running, changed);
  const key = (name: string, repeat = false) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: name, repeat }));
  const leave = () => {
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  it('goes on and off with the keys and the button, and says so on the button', () => {
    const pause = make();
    key('p');
    expect(pause.on).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    key('p', true);
    expect(pause.on).toBe(true);
    key('Escape');
    expect(pause.on).toBe(false);
    button.click();
    expect(pause.on).toBe(true);
    expect(changed.mock.calls).toEqual([[true], [false], [true]]);
  });

  it('lets go of the button after a mouse and keeps it for the keyboard', () => {
    make();
    button.focus();
    button.dispatchEvent(new MouseEvent('click', { detail: 0 }));
    expect(document.activeElement).toBe(button);
    button.dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(document.activeElement).not.toBe(button);
  });

  it('holds a run whose window is no longer the one in front', () => {
    const pause = make();
    window.dispatchEvent(new Event('blur'));
    expect(pause.on).toBe(true);
    window.dispatchEvent(new Event('focus'));
    expect(pause.on).toBe(true);
  });

  it('holds a run whose tab is left, and does not go on by itself', () => {
    const pause = make();
    leave();
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pause.on).toBe(true);
  });

  it('has nothing to hold when no run is on', () => {
    const pause = make();
    running = false;
    key('p');
    leave();
    button.click();
    expect(pause.on).toBe(false);
    expect(changed).not.toHaveBeenCalled();
  });

  it('goes on with a tap that is not also a move', () => {
    const pause = make();
    const move = vi.fn();
    canvas.addEventListener('click', move);
    pause.set(true);
    const tap = () => {
      canvas.dispatchEvent(new Event('pointerdown'));
      canvas.click();
    };
    tap();
    expect(pause.on).toBe(false);
    expect(move).not.toHaveBeenCalled();
    tap();
    expect(move).toHaveBeenCalledTimes(1);
  });

  it('stops listening once the page is left', () => {
    const pause = make();
    document.dispatchEvent(new Event('astro:before-swap'));
    key('p');
    leave();
    expect(pause.on).toBe(false);
  });

  it('hears the tap after a press on the held picture that became a scroll', () => {
    make();
    const tapped = vi.fn();
    canvas.addEventListener('click', tapped);
    key('p');
    canvas.dispatchEvent(new Event('pointerdown'));
    // No click came of that one. The next tap is whole, and is a move.
    canvas.dispatchEvent(new Event('pointerdown'));
    canvas.click();
    expect(tapped).toHaveBeenCalledTimes(1);
  });
});
