/** @vitest-environment jsdom */
/** The studio among the rest of the page, before there is any circuit: what a page put away and a graphics card that is lost do to it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';

interface Fake { lost: boolean; gone: boolean }
const stages: Fake[] = [];
const hushed: boolean[] = [];
// Nothing of a circuit ever arrives.
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: () => new Promise(() => {}) }));
vi.mock('../../src/games/grandprix/sound', async original => {
  const real = await original<typeof import('../../src/games/grandprix/sound')>();
  return { ...real, createRaceSound: (...a: Parameters<typeof real.createRaceSound>) => Object.assign(real.createRaceSound(...a), { hush: (on: boolean) => void hushed.push(on) }) };
});
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    const s = {
      lost: false, gone: false, busy: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: null, world: null, fx: null, rig: { forget: nothing }, resize: nothing, frame: nothing, strike: nothing, leave: nothing, cut: nothing,
      studio: () => ({ busy: false, hang: nothing, draw: nothing, dispose: nothing, dress: async () => true }), dispose: () => void (s.gone = true)
    };
    stages.push(s);
    return s;
  }
}));

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const drawn = (): boolean => !root().querySelector('.gp-show')!.classList.contains('gp-drawn');

describe('the studio before any circuit', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
    stages.length = hushed.length = 0;
    vi.resetModules();
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    initGrandPrix(root(), T);
    await vi.advanceTimersByTimeAsync(300);
    [...root().querySelectorAll('button')].find(b => b.textContent!.includes(T.single))!.click();
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    await vi.advanceTimersByTimeAsync(1000);
  });
  afterEach(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is silent for as long as the page is put away', () => {
    expect(drawn()).toBe(true);
    for (const away of [true, false]) {
      Object.defineProperty(document, 'hidden', { value: away, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      expect(hushed.at(-1)).toBe(away);
    }
  });

  it('is put up on a fresh canvas when the card has gone for good, once and not over and over', async () => {
    expect(stages).toHaveLength(1);
    stages[0].lost = true;
    await vi.advanceTimersByTimeAsync(500);
    expect(drawn()).toBe(false);
    await vi.advanceTimersByTimeAsync(20000);
    expect(stages.map(s => s.gone)).toEqual([true, false]);
    expect(drawn()).toBe(true);
    stages[1].lost = true;
    await vi.advanceTimersByTimeAsync(40000);
    expect(stages).toHaveLength(2);
    // The drawing of it is what is left, and it can still be taken.
    expect(root().querySelector('.gp-show')!.classList).toContain('gp-plain');
  });
});
