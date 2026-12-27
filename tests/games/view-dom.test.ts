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
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  /** A game that stands 400 px above the window, with a card over it. */
  function page() {
    document.body.innerHTML = `<div id="g"><div class="game-area"><canvas></canvas>
      <div class="game-overlay"><button></button></div><button class="other"></button></div></div>`;
    const root = document.getElementById('g')!;
    const area = root.querySelector<HTMLElement>('.game-area')!;
    const card = root.querySelector<HTMLElement>('.game-overlay')!;
    area.getBoundingClientRect = () => ({ top: -400, bottom: -200, height: 200 }) as DOMRect;
    card.getClientRects = () => ({ length: card.style.display === 'none' ? 0 : 1 }) as DOMRectList;
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => (f(0), 0));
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
