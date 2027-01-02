/** @vitest-environment jsdom */
/** A race that is held has no frames of its own, so one is drawn again when the screen changes shape. The drawing is stood in for: what is under test is `game.ts`. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';

/** The seconds each frame was drawn with, and each time the camera was pointed. */
let frames: number[] = [];
let aimed: number[] = [];
let stale = false;
let rigs: { view: string }[] = [];
let mirrors: boolean[] = [];
vi.mock('../../src/games/grandprix/gl/land', () => ({ loadLand: async () => {} }));
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    const made = {
      get stale() { return stale; },
      busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: { position: { y: 0 } } })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: (_t: unknown, _c: unknown, dt: number) => void aimed.push(dt), camera: { position: { x: 0, z: 0 } } },
      load: async () => {}, recast: async () => {}, resize: () => void (stale = true), frame: (_c: unknown, _p: number, dt: number, o: { rear?: boolean }) => void (stale = false, frames.push(dt), mirrors.push(Boolean(o?.rear))),
      strike: nothing, cut: nothing, film: nothing, dispose: nothing
    };
    rigs.push(made.rig);
    return made;
  }
}));

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const click = (q: string): void => root().querySelector<HTMLElement>(q)!.click();
let turn = (): void => {};
const wait = (ms = 200): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

describe('a still picture on a screen that changes shape', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { turn = f; } observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
    frames = [];
    aimed = [];
    rigs = [];
    mirrors = [];
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ weather: 'dry', starts: 9, view: 'cockpit' }));
  });
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is drawn once more, with nothing moved, behind the pause menu', async () => {
    vi.resetModules();
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    initGrandPrix(root(), T, () => ({ steer: 0, throttle: 1, brake: 0, boost: false }));
    await wait(500);
    [...root().querySelectorAll('button')].find(b => b.textContent!.includes(T.single))!.click();
    click('.gp-mycar');
    click('.gp-swatch.on');
    click('.gp-show .way');
    click('.gp-row .way');
    await wait(15_000);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true }));
    expect(root().textContent).toContain(T.resume);
    // Nothing is left over the picture behind the menu: no instruments, and the last one drawn has no mirror.
    expect([root().querySelector<HTMLElement>('.gp-hud')!.hidden, root().classList.contains('gp-rear'), mirrors.at(-1)]).toEqual([true, false, false]);
    // Held: nothing is drawn while nothing changes.
    frames = [];
    aimed = [];
    await wait(1000);
    expect(frames).toEqual([]);
    // As the rig of a canvas made afresh behind the menu is, which has not been told the chosen view.
    rigs.at(-1)!.view = 'chase';
    turn();
    await wait(1000);
    expect(frames).toEqual([0]);
    expect(aimed).toEqual([0]);
    expect(rigs.at(-1)!.view).toBe('cockpit');
  });
});
