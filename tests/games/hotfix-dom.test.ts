/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { createControls, releasePointerFocus } from '../../src/games/hotfix/input';

/** The keyboard half of the controls, on a page that also has buttons and a text field. */
describe('HOTFIX keyboard, beside the page it lives on', () => {
  const cleanup: (() => void)[] = [];
  afterEach(() => {
    cleanup.splice(0).forEach(fn => fn());
    document.body.innerHTML = '';
  });

  function page() {
    document.body.innerHTML = '<button id="pause">p</button><button id="door">d</button><button id="fire">f</button><input id="initials"><canvas id="c"></canvas>';
    const canvas = document.getElementById('c') as HTMLCanvasElement;
    const controls = createControls(
      canvas,
      () => ({ x: 0, y: 0 }),
      (target, type, handler) => {
        target.addEventListener(type, handler as EventListener);
        cleanup.push(() => target.removeEventListener(type, handler as EventListener));
      },
      () => true,
      { action: document.getElementById('door'), handbrake: document.getElementById('fire') }
    );
    const press = (el: Element, key: string) => {
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      el.dispatchEvent(e);
      return e.defaultPrevented;
    };
    return { controls, press, pause: document.getElementById('pause')!, initials: document.getElementById('initials')! };
  }

  it('takes its keys from the page while a shift is on', () => {
    const { controls, press } = page();
    expect(press(document.body, ' ')).toBe(true);
    expect(controls.read().fire).toBe(true);
  });

  it('leaves Enter and Space to a button that has the focus, and still drives with the arrows', () => {
    const { controls, press, pause } = page();
    expect(press(pause, 'Enter')).toBe(false);
    expect(press(pause, ' ')).toBe(false);
    expect(controls.read()).toMatchObject({ action: false, fire: false });
    expect(press(pause, 'ArrowUp')).toBe(true);
    expect(controls.read().moveY).toBe(-1);
  });

  it('answers a touch button pressed from the keyboard or by a screen reader, once per press', () => {
    const { controls } = page();
    const click = (id: string, detail: number) =>
      document.getElementById(id)!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
    click('door', 0);
    expect(controls.read().action).toBe(true);
    expect(controls.read().action).toBe(false);
    click('fire', 0);
    expect(controls.read().fire).toBe(true);
    expect(controls.read().fire).toBe(false);
    // The click that trails a tap is not a second press: the pointer events have already had it.
    click('door', 1);
    expect(controls.read().action).toBe(false);
  });

  it('leaves every key to a text field', () => {
    const { controls, press, initials } = page();
    expect(press(initials, 'w')).toBe(false);
    expect(controls.read().moveY).toBe(0);
  });

  it('lets go of a button clicked with the mouse, so Space fires again, but not one pressed from the keyboard', () => {
    const { pause } = page();
    releasePointerFocus(document.body);
    pause.focus();
    pause.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(document.activeElement).toBe(pause);
    pause.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(document.activeElement).not.toBe(pause);
  });
});
