/**
 * @vitest-environment jsdom
 */
/** What the page does about what it has not got: a download that never comes, and a save that another tab has moved on. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../src/games/casks/lines/en';
import { VERBS, createStory, restore } from '../../src/games/casks/story';
import { PLACES } from '../../src/games/casks/places';
import { staged } from './casks-play';

const SAVE = 'arcade-save-casks';
const IDS = ['stage', 'spots', 'speech', 'heard', 'sentence', 'score', 'verbs', 'pockets', 'choices', 'hint-btn', 'here-btn', 'skip-btn', 'end-overlay', 'start-overlay', 'start-lead', 'resume-btn', 'start-btn', 'start-sure', 'half-overlay', 'on-btn', 'down-btn', 'again-btn', 'end-sure', 'adrift', 'reload-btn'];

/** A canvas that takes whatever is painted on it and shows none of it. */
const picture = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
function paint(canvas: HTMLCanvasElement): unknown {
  const any: unknown = new Proxy(() => any, {
    get: (_, key) =>
      key === 'canvas' ? canvas : key === 'createImageData' ? picture : key === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => picture(w, h) : key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : any,
    set: () => true
  });
  return any;
}

const el = (id: string) => document.getElementById(id)!;
const keep = (place: 'beach' | 'hill') => localStorage.setItem(SAVE, JSON.stringify(place === 'beach' ? createStory() : staged(place, 'sun', [])));
const kept = () => restore(localStorage.getItem(SAVE))?.place;

async function open(): Promise<void> {
  document.body.innerHTML = `<div id="casks-root"><canvas id="game-canvas"></canvas><canvas id="above"></canvas><canvas id="tail"></canvas><canvas id="title"></canvas>
    ${IDS.map(id => (id.endsWith('-btn') ? `<button id="${id}"></button>` : `<div id="${id}"></div>`)).join('')}<div class="panel"></div>
    <script id="casks-lines" data-lang="en" type="application/json">${JSON.stringify(Object.fromEntries(Object.entries(en).filter(([k]) => k.startsWith('ui.'))))}</script></div>`;
  el('verbs').innerHTML = VERBS.map(v => `<button data-verb="${v}"></button>`).join('');
  el('resume-btn').hidden = el('adrift').hidden = true;
  el('start-btn').textContent = en['ui.start'];
  (await import('../../src/games/casks/game')).initCasksGame();
}

describe('Two Casks: what the page has not got', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return paint(this) as never;
    });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal('scrollBy', () => {});
    vi.stubGlobal('ImageData', class {
      constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
    });
    localStorage.clear();
    Range.prototype.getBoundingClientRect = () => new DOMRect();
  });
  afterEach(() => {
    // Takes this page's listeners and its loop with it.
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.doUnmock('../../src/games/casks/lines/en');
    vi.doUnmock('../../src/games/casks/across');
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('says so once the words have failed twice and somebody has pressed for them, and not before', async () => {
    vi.doMock('../../src/games/casks/lines/en', () => {
      throw new Error('no network');
    });
    await open();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(el('adrift').hidden).toBe(true);
    el('start-btn').click();
    await vi.advanceTimersByTimeAsync(100);
    expect(el('adrift').hidden).toBe(false);
  });

  it('says so for the later pictures only where the one on show needs them', async () => {
    vi.doMock('../../src/games/casks/across', () => {
      throw new Error('no network');
    });
    await open();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(el('adrift').hidden).toBe(true);
    keep('hill');
    window.dispatchEvent(new Event('storage'));
    await vi.advanceTimersByTimeAsync(100);
    expect(el('adrift').hidden).toBe(false);
  });

  it('carries on from what is saved when it is pressed, not from when the page was opened', async () => {
    keep('beach');
    await open();
    keep('hill');
    el('resume-btn').click();
    await vi.advanceTimersByTimeAsync(2000);
    const there = [...el('spots').querySelectorAll<HTMLElement>('[data-spot]')].map(b => b.dataset.spot!);
    expect(there.length).toBeGreaterThan(0);
    expect(there.filter(spot => !(spot in PLACES.hill))).toEqual([]);
    expect(kept()).toBe('hill');
  });

  it('leaves alone the page he has come back to, when the words come for the one he left', async () => {
    let arrive = (): void => {};
    vi.doMock('../../src/games/casks/lines/en', async load => {
      await new Promise<void>(done => (arrive = done));
      return await load();
    });
    await open();
    el('start-btn').click();
    document.dispatchEvent(new Event('astro:before-swap'));
    await open();
    arrive();
    await vi.advanceTimersByTimeAsync(2000);
    expect(el('start-overlay').style.display).not.toBe('none');
    expect(el('casks-root').className).not.toContain('is-playing');
  });

  it('asks twice before starting over a save that has appeared since', async () => {
    await open();
    keep('hill');
    el('start-btn').click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(el('start-sure').textContent).toBe(en['ui.sure']);
    expect(kept()).toBe('hill');
  });

  it('has the title card follow what another tab saves, and clears away', async () => {
    await open();
    keep('hill');
    window.dispatchEvent(new Event('storage'));
    expect([el('resume-btn').hidden, el('start-btn').textContent]).toEqual([false, en['ui.again']]);
    localStorage.clear();
    window.dispatchEvent(new Event('storage'));
    expect([el('resume-btn').hidden, el('start-btn').textContent, el('start-lead').textContent]).toEqual([true, en['ui.start'], en['ui.intro']]);
  });
});
