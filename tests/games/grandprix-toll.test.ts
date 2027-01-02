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
      gone: false, busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: {} })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: async () => {}, recast: async () => {}, resize: nothing, frame: nothing, strike: nothing, studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing }), leave: nothing, cut: nothing, film: nothing, podium: (cars: unknown) => cars, show: (cars: unknown) => cars, dispose: nothing
    };
  }
}));

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const press = (text: string): void => [...root().querySelectorAll('button')].find(q => q.textContent!.startsWith(text))!.click();

describe('the races with stops in them', () => {
  let last: Session | null = null;
  let flag = false;
  const open = async (settings: object | null): Promise<void> => {
    localStorage.clear();
    if (settings) localStorage.setItem('arcade-gp-settings', JSON.stringify(settings));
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
    press(T.raceFrom.split('{')[0]);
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

  it('are off in a season as well for whoever turned them off, at every level, and stay off from race to race', async () => {
    for (const difficulty of ['rookie', 'pro', 'ace']) {
      localStorage.clear();
      await open({ toll: 'none', seasonToll: 'tyres', laps: 3, difficulty });
      expect(await season(), difficulty).toMatchObject({ mode: 'race', wear: false, damage: false });
      document.dispatchEvent(new Event('astro:before-swap'));
      document.body.innerHTML = '<div id="gp"></div>';
      vi.resetModules();
    }
  }, 30000);

  it('are those of a season for whoever has them on', async () => {
    await open({ toll: 'damage', laps: 3, knowsStops: false });
    expect(await season()).toMatchObject({ mode: 'race', wear: true, damage: true });
    // Told, and not to be told again.
    expect(JSON.parse(localStorage.getItem('arcade-gp-settings')!)).toMatchObject({ knowsStops: true });
  }, 20000);

  it('are driven at the level chosen from the pause once they are started again, and not before', async () => {
    await open({ toll: 'none', laps: 3, difficulty: 'rookie' });
    const first = await season();
    const pace = (s: Session): number => s.cars.filter(c => !c.entry.player).reduce((sum, c) => sum + c.profile.reduce((a, v) => a + v, 0) / c.profile.length, 0) / (s.cars.length - 1);
    window.dispatchEvent(new Event('blur'));
    press(T.options);
    const level = [...root().querySelectorAll('button')].find(q => q.textContent === T.ace)!;
    level.click();
    press(T.back);
    expect(last).toBe(first);
    press(T.restart);
    await vi.advanceTimersByTimeAsync(1500);
    expect(last).not.toBe(first);
    // A new draw of luck alone moves it by a hundredth or so.
    expect(pace(last!)).toBeGreaterThan(pace(first) * 1.06);
    expect(JSON.parse(localStorage.getItem('arcade-gp-career')!).difficulty).toBe('ace');
  }, 20000);

  const brief = async (settings: object | null): Promise<HTMLElement> => {
    await open(settings);
    press(T.single);
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    root().querySelector<HTMLElement>('.gp-swatch')!.click();
    root().querySelector<HTMLElement>('.gp-show .way')!.click();
    await vi.advanceTimersByTimeAsync(200);
    return root().querySelector<HTMLElement>('.gp-brief')!;
  };
  const away = async (): Promise<void> => {
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    await vi.advanceTimersByTimeAsync(1500);
  };

  it('are single races as well for somebody new, who is told so before going out, once, and where to practise', async () => {
    const el = await brief(null);
    expect(el.textContent).toContain('tyres wear');
    expect(el.textContent).toContain(T.newStops);
    expect(root().textContent).toContain(T.drill);
    press(T.drill);
    await vi.advanceTimersByTimeAsync(200);
    expect(root().textContent).toContain(T.drill);
    await vi.advanceTimersByTimeAsync(1500);
    window.dispatchEvent(new Event('blur'));
    press(T.quit);
    await vi.advanceTimersByTimeAsync(200);
    expect(root().querySelector('.gp-brief')!.textContent).toContain(T.newStops);
    // Records there are none of yet take no room from it.
    expect(root().querySelector('.gp-brief')!.textContent).not.toContain(T.bestFinish);
    await away();
    expect(last).toMatchObject({ mode: 'race', wear: true, damage: false });
    expect(JSON.parse(localStorage.getItem('arcade-gp-settings')!)).toMatchObject({ knowsStops: true, toll: 'tyres' });
  }, 20000);

  it('are not single races where they have been without them, and nothing is said of stops there until they are asked for', async () => {
    const el = await brief({ toll: 'none', seasonToll: 'tyres', knowsStops: false });
    const line = (): string => root().querySelector('.gp-setup')!.textContent!;
    expect(line()).toContain('no wear');
    expect(el.textContent).not.toContain(T.newStops);
    // By way of the options and back.
    const choose = async (label: string): Promise<void> => {
      root().querySelector<HTMLElement>('.gp-setup')!.focus();
      root().querySelector<HTMLElement>('.gp-setup')!.click();
      const row = [...root().querySelectorAll('.gp-set')].find(r => r.textContent!.startsWith(T.tyreWear))!;
      [...row.querySelectorAll('button')].find(b => b.textContent === label)!.click();
      root().querySelector<HTMLElement>('.gp-row .back')!.click();
      await vi.advanceTimersByTimeAsync(200);
      // The keyboard is where it was.
      expect(document.activeElement).toBe(root().querySelector('.gp-setup'));
    };
    await choose(T.on);
    expect(line()).toContain('tyres wear');
    expect(root().querySelector('.gp-brief')!.textContent).toContain(T.newStops);
    await choose(T.off);
    expect(line()).toContain('no wear');
    await away();
    expect(last).toMatchObject({ mode: 'race', wear: false });
  }, 20000);

  it('are not thrown away by a pad still pressing the boost as the flag falls', async () => {
    await open({});
    press(T.single);
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    root().querySelector<HTMLElement>('.gp-swatch')!.click();
    root().querySelector<HTMLElement>('.gp-show .way')!.click();
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    await vi.advanceTimersByTimeAsync(1500);
    const pad = { connected: true, index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
    const stab = async (): Promise<void> => {
      for (const value of [1, 0]) {
        pad.buttons[1].value = value;
        await vi.advanceTimersByTimeAsync(100);
      }
    };
    const up = (): boolean => root().querySelector('.gp-side') !== null;
    flag = true;
    for (let k = 0; k < 110 && !up(); k++) await stab();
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
