/** @vitest-environment jsdom */
/** Which races have stops in them, through the real screens. The drawing is stood in for: what is under test is `game.ts`. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';
import type { Session } from '../../src/games/grandprix/race';

vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    return {
      gone: false, busy: false, lost: false, beat: 1, strain: 0, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ root: {} })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: async () => {}, recast: async () => {}, resize: nothing, frame: nothing, strike: nothing, cut: nothing, film: nothing, podium: (cars: unknown) => cars, show: (cars: unknown) => cars, dispose: nothing
    };
  }
}));

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const press = (text: string): void => [...root().querySelectorAll('button')].find(q => q.textContent!.startsWith(text))!.click();

describe('the races with stops in them', () => {
  let last: Session | null = null;
  let flag = false;
  const open = async (settings: object): Promise<void> => {
    localStorage.clear();
    localStorage.setItem('arcade-gp-settings', JSON.stringify(settings));
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    initGrandPrix(root(), T, s => {
      last = s;
      if (flag) {
        s.phase = 'done';
        Object.assign(s.cars[s.player], { finished: 1, lap: s.laps });
      }
      return { steer: 0, throttle: 1, brake: 0, boost: false };
    });
    await vi.advanceTimersByTimeAsync(500);
  };
  const season = async (): Promise<Session> => {
    press(T.newSeason);
    await vi.advanceTimersByTimeAsync(500);
    press(T.skip);
    await vi.advanceTimersByTimeAsync(1500);
    return last!;
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
    last = null;
    flag = false;
    vi.resetModules();
  }, 20000);
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }, 20000);

  it('are those of a season, for somebody who had turned them off before the season had its own say', async () => {
    await open({ toll: 'none', laps: 3 });
    expect(await season()).toMatchObject({ mode: 'race', wear: true, damage: false });
    // Told, and not to be told again.
    expect(JSON.parse(localStorage.getItem('arcade-gp-settings')!)).toMatchObject({ knowsStops: true, toll: 'none', seasonToll: 'tyres' });
  }, 20000);

  it('are not those of a season that has them off, whatever is asked of single races', async () => {
    await open({ toll: 'damage', seasonToll: 'none' });
    expect(await season()).toMatchObject({ mode: 'race', wear: false, damage: false });
  }, 20000);

  it('are not single races, unless asked for', async () => {
    await open({});
    press(T.single);
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-garage .gp-ride')!.click();
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-brief .gp-btn.main')!.click();
    await vi.advanceTimersByTimeAsync(1500);
    expect(last).toMatchObject({ mode: 'race', wear: false });
  }, 20000);

  it('are not thrown away by a pad still pressing the boost as the flag falls', async () => {
    await open({});
    press(T.single);
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-garage .gp-ride')!.click();
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-brief .gp-btn.main')!.click();
    await vi.advanceTimersByTimeAsync(1500);
    const pad = { connected: true, index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
    const stab = async (): Promise<void> => {
      for (const value of [1, 0]) {
        pad.buttons[1].value = value;
        await vi.advanceTimersByTimeAsync(100);
      }
    };
    const up = (): boolean => [...root().querySelectorAll('.gp-screen')].some(q => q.textContent!.includes(T.result));
    flag = true;
    for (let k = 0; k < 60 && !up(); k++) await stab();
    expect(up()).toBe(true);
    for (let k = 0; k < 15; k++) await stab();
    expect(up()).toBe(true);
    // With the hands off it for a moment the same button is the way back.
    await vi.advanceTimersByTimeAsync(1700);
    await stab();
    await vi.advanceTimersByTimeAsync(1000);
    expect(up()).toBe(false);
    Object.defineProperty(navigator, 'getGamepads', { value: undefined, configurable: true });
  }, 20000);
});
