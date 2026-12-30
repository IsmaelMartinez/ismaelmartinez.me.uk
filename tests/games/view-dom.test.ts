/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scrollToShow, wireView } from '../../src/games/engine/view';

describe('scrollToShow', () => {
  // A window with 70 px of site bar and its fold at 800.
  const show = (top: number, bottom: number, head = top - 100) => scrollToShow({ top, bottom }, head, 70, 800);

  it('stays put when all of the game can be seen', () => {
    expect(show(70, 800)).toBe(0);
    expect(show(300, 500)).toBe(0);
  });

  it('comes up only as far as a game below the fold needs', () => {
    expect(show(500, 900)).toBe(100);
  });

  it('goes back up to the readouts, or to the game alone where both do not fit', () => {
    expect(show(-150, 250)).toBe(-250 - 70);
    expect(show(-150, 540)).toBe(-150 - 70);
  });

  it('puts the top of a game taller than the window at the top', () => {
    expect(show(-150, 900)).toBe(-150 - 70);
    expect(show(200, 1200)).toBe(130);
  });
});

describe('wireView', () => {
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  /** A game that stands 400 px above the window, with a card over it. */
  function page() {
    document.body.innerHTML = `<div id="g"><div class="game-area"><canvas></canvas>
      <div class="game-overlay"><h2 tabindex="-1"></h2><button class="btn-primary btn-large"></button></div><button class="other"></button></div><div class="under"></div></div>`;
    const root = document.getElementById('g')!;
    const area = root.querySelector<HTMLElement>('.game-area')!;
    const card = root.querySelector<HTMLElement>('.game-overlay')!;
    area.getBoundingClientRect = () => ({ top: -400, bottom: -200, height: 200 }) as DOMRect;
    card.getClientRects = () => ({ length: card.style.display === 'none' ? 0 : 1 }) as DOMRectList;
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    wireView(root, root.querySelector('canvas')!);
    return { root, card, start: card.querySelector('button')!, scrollBy };
  }

  it('brings the game back when a button closes the card over it', () => {
    const { card, start, scrollBy } = page();
    start.addEventListener('click', () => (card.style.display = 'none'));
    start.click();
    expect(scrollBy).toHaveBeenCalledWith({ top: -408, behavior: 'instant' });
  });

  it('brings the game back when a phone is turned over in the middle of a run', () => {
    let turn = () => {};
    vi.stubGlobal('matchMedia', () => ({ addEventListener: (_: string, f: () => void) => (turn = f), removeEventListener: () => {} }));
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => f());
    const { root, card, scrollBy } = page();
    turn();
    expect(scrollBy).not.toHaveBeenCalled();
    card.style.display = 'none';
    root.classList.add('is-full');
    turn();
    expect(scrollBy).not.toHaveBeenCalled();
    root.classList.remove('is-full');
    turn();
    expect(scrollBy).toHaveBeenCalledWith({ top: -408, behavior: 'instant' });
  });

  it('brings controls marked for it into sight with the game, where both fit', () => {
    const { root, card, start, scrollBy } = page();
    const under = root.querySelector<HTMLElement>('.under')!;
    const area = root.querySelector<HTMLElement>('.game-area')!;
    let end = window.innerHeight + 90;
    area.getBoundingClientRect = () => ({ top: 200, bottom: 500, height: 300 }) as DOMRect;
    under.getBoundingClientRect = () => ({ top: 510, bottom: end, height: 50 }) as DOMRect;
    const close = () => {
      card.style.display = 'flex';
      start.click();
    };
    start.addEventListener('click', () => (card.style.display = 'none'));
    close();
    expect(scrollBy).not.toHaveBeenCalled();
    under.dataset.keepInView = '';
    close();
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 98, behavior: 'instant' });
    // Too much for the window: the game by itself, which is already there.
    end = 200 + window.innerHeight;
    close();
    expect(scrollBy).toHaveBeenCalledTimes(1);
  });

  it('presses the button of the card on show with Enter, once the card has settled', async () => {
    const { root, card, start } = page();
    const clicked = vi.fn();
    let now = 5000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    start.addEventListener('click', clicked);
    start.getClientRects = () => ({ length: 1 }) as DOMRectList;
    card.getBoundingClientRect = () => ({ top: 0, bottom: 300, height: 300 }) as DOMRect;
    const enter = (init: KeyboardEventInit = {}, from: Element = document.body) =>
      from.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init }));
    enter({ repeat: true });
    enter({ ctrlKey: true });
    enter({}, root.querySelector('.other')!);
    enter({}, start);
    expect(clicked).not.toHaveBeenCalled();
    enter();
    expect(clicked).toHaveBeenCalledTimes(1);
    card.style.display = 'none';
    await new Promise(resolve => setTimeout(resolve, 0));
    enter();
    card.style.display = 'flex';
    await new Promise(resolve => setTimeout(resolve, 0));
    now += 200;
    enter();
    expect(clicked).toHaveBeenCalledTimes(1);
    now += 300;
    enter();
    expect(clicked).toHaveBeenCalledTimes(2);
    enter({}, card.querySelector('h2')!);
    expect(clicked, 'from the heading of the card').toHaveBeenCalledTimes(3);
    clicked.mockClear();
    start.classList.remove('btn-primary');
    enter();
    expect(clicked, 'a way back').not.toHaveBeenCalled();
    start.classList.add('btn-primary');
    card.setAttribute('role', 'alertdialog');
    enter();
    expect(clicked).not.toHaveBeenCalled();
    vi.mocked(performance.now).mockRestore();
  });

  it('shows a card from its top when one opens, and the game when it goes by itself', async () => {
    const { card, scrollBy } = page();
    card.getBoundingClientRect = () => ({ top: -300, bottom: 900, height: 1200 }) as DOMRect;
    const settle = () => new Promise(resolve => setTimeout(resolve, 0));
    card.style.display = 'none';
    await settle();
    // Nobody pressed anything: a friend joined from another device.
    expect(scrollBy.mock.calls).toEqual([[{ top: -408, behavior: 'instant' }]]);
    card.style.display = 'flex';
    await settle();
    expect(scrollBy).toHaveBeenLastCalledWith({ top: -308, behavior: 'instant' });
    card.style.color = 'red';
    await settle();
    expect(scrollBy).toHaveBeenCalledTimes(2);
  });

  it('keeps the space bar off the page while the game is played, and only then', () => {
    const { root, card, scrollBy } = page();
    const canvas = root.querySelector('canvas')!;
    const space = (from: Element) => {
      const e = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
      from.dispatchEvent(e);
      return e.defaultPrevented;
    };
    canvas.getBoundingClientRect = () => ({ top: 100, bottom: 500, height: 400 }) as DOMRect;
    expect(space(document.body)).toBe(false);
    card.style.display = 'none';
    expect(space(document.body)).toBe(true);
    expect(space(root.querySelector('.other')!)).toBe(false);
    canvas.getBoundingClientRect = () => ({ top: -390, bottom: 10, height: 400 }) as DOMRect;
    expect(space(document.body)).toBe(false);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it('leaves the page alone while the card stays, off the card, and in full screen', () => {
    const { root, card, start, scrollBy } = page();
    start.click();
    root.querySelector<HTMLElement>('.other')!.click();
    card.style.display = 'none';
    root.classList.add('is-full');
    start.click();
    expect(scrollBy).not.toHaveBeenCalled();
  });
});
