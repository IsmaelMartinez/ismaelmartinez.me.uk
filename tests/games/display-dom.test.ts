/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchDisplay } from '../../src/games/engine/display';

/** A `matchMedia` whose queries follow `devicePixelRatio`, since jsdom has none. */
class FakeQuery extends EventTarget {
  constructor(readonly media: string) {
    super();
  }
  get matches(): boolean {
    return this.media === `(resolution: ${window.devicePixelRatio}dppx)`;
  }
}

let queries: FakeQuery[];
const setRatio = (ratio: number) => {
  Object.defineProperty(window, 'devicePixelRatio', { value: ratio, configurable: true });
};
/** The window lands on a screen of another ratio: every query that stops matching says so. */
const moveToScreen = (ratio: number) => {
  const before = queries.filter(q => q.matches);
  setRatio(ratio);
  for (const q of before) q.dispatchEvent(new Event('change'));
};

describe('watchDisplay', () => {
  let canvas: HTMLCanvasElement;
  let refit: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    queries = [];
    setRatio(1);
    vi.stubGlobal('matchMedia', (media: string) => {
      const q = new FakeQuery(media);
      queries.push(q);
      return q;
    });
    canvas = document.body.appendChild(document.createElement('canvas'));
    refit = vi.fn<() => void>();
    watchDisplay(canvas, refit);
  });

  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    canvas.remove();
    vi.unstubAllGlobals();
  });

  it('refits on every move to a screen of another ratio, with no resize to announce it', () => {
    moveToScreen(2);
    expect(refit).toHaveBeenCalledTimes(1);
    moveToScreen(1.5);
    expect(refit).toHaveBeenCalledTimes(2);
  });

  it('refits on a resize without arming a second query for the same ratio', () => {
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    expect(refit).toHaveBeenCalledTimes(2);
    expect(queries).toHaveLength(1);
  });

  it('lets go when the page is swapped, and when the canvas has gone', () => {
    document.dispatchEvent(new Event('astro:before-swap'));
    window.dispatchEvent(new Event('resize'));
    moveToScreen(2);
    expect(refit).not.toHaveBeenCalled();

    watchDisplay(canvas, refit);
    canvas.remove();
    window.dispatchEvent(new Event('resize'));
    moveToScreen(3);
    expect(refit).not.toHaveBeenCalled();
  });
});
