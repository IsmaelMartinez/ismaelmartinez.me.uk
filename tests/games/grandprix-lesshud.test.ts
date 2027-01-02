/** @vitest-environment jsdom */
/** What the owner found too much of on the screen: the word for every apex, and a mirror as wide as a phone's road. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';
import { loadSettings, saveSettings } from '../../src/games/grandprix/records';
import { options } from '../../src/games/grandprix/screens';
import { hanging, REAR_ASPECT } from '../../src/games/grandprix/gl/mirror';

const heard = vi.hoisted(() => ({ chimes: 0, apex: false, given: 0 }));
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    return {
      gone: false, busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: { position: { x: 0, y: 0, z: 0 } } })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, box: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: async () => {}, recast: async () => {}, resize: nothing, frame: nothing, strike: nothing, studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing }), leave: nothing, cut: nothing, film: nothing, podium: (cars: unknown) => cars, show: (cars: unknown) => cars, dispose: nothing
    };
  }
}));
vi.mock('../../src/games/grandprix/sound', async real => {
  const all = await real<typeof import('../../src/games/grandprix/sound')>();
  return { ...all, createRaceSound: (...a: Parameters<typeof all.createRaceSound>) => ({ ...all.createRaceSound(...a), chime: () => void heard.chimes++ }) };
});
// A perfect apex on order, whatever the driving was like.
vi.mock('../../src/games/grandprix/race', async real => {
  const all = await real<typeof import('../../src/games/grandprix/race')>();
  return {
    ...all, tickSession: (...a: Parameters<typeof all.tickSession>) => {
      const events = all.tickSession(...a);
      if (!heard.apex || a[0].mode !== 'race' || a[0].phase !== 'live') return events;
      heard.apex = false;
      heard.given++;
      return [...events, { type: 'apex', grade: 'perfect' } as const];
    }
  };
});

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;

describe('the word for an apex', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
    vi.resetModules();
    localStorage.clear();
    Object.assign(heard, { chimes: 0, apex: false, given: 0 });
  }, 20000);
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }, 20000);

  /** What one perfect apex, with nothing else going on, puts on the screen and in the ear. */
  const taken = async (saved: object): Promise<{ words: boolean; chimes: number }> => {
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ toll: 'none', weather: 'dry', knowsBoost: true, starts: 9, ...saved }));
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    let live = 0;
    initGrandPrix(root(), T, s => {
      if (s.mode === 'race' && !s.demo && live === 0) {
        s.phase = 'live';
        s.time = 100;
        live = 1;
      }
      return { steer: 0, throttle: 0, brake: 1, boost: false };
    });
    await vi.advanceTimersByTimeAsync(500);
    [...root().querySelectorAll('button')].find(q => q.textContent!.startsWith(T.single))!.click();
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    root().querySelector<HTMLElement>('.gp-swatch')!.click();
    root().querySelector<HTMLElement>('.gp-show .way')!.click();
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    for (let k = 0; k < 40 && !live; k++) {
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
      await vi.advanceTimersByTimeAsync(500);
    }
    // Long enough for everything about the start to have been said.
    await vi.advanceTimersByTimeAsync(9000);
    const said = root().querySelector('.gp-say')!;
    said.replaceChildren();
    heard.chimes = 0;
    heard.apex = true;
    await vi.advanceTimersByTimeAsync(60);
    expect(heard.given).toBe(1);
    return { words: said.textContent!.includes(T.perfect), chimes: heard.chimes };
  };

  it('is not said, nor rung, to anybody who has not asked for it, settings from before it was a choice included', async () => {
    expect(await taken({})).toEqual({ words: false, chimes: 0 });
  }, 40000);
  it('is both for whoever has', async () => {
    expect(await taken({ apexes: true })).toEqual({ words: true, chimes: 1 });
  }, 40000);

  it('is off until it is switched on, and stays as it was left', () => {
    expect(loadSettings().apexes).toBe(false);
    for (const T of Object.values(STRINGS)) {
      const set = loadSettings();
      const row = [...options(T, set, () => saveSettings(set), () => {}).querySelectorAll<HTMLElement>('.gp-btn, button')].filter(q => q.textContent!.includes(T.apexes));
      expect(row).toHaveLength(1);
      set.apexes = false;
      row[0].click();
      expect(loadSettings().apexes).toBe(true);
    }
  });
});

describe('the hanging mirror', () => {
  // As it was until December 2026: share of the width either side of the middle.
  const was = (w: number, h: number): number => (w > h ? 0.15 : 0.29);
  const area = (w: number, half: number): number => (2 * half * w) ** 2 / REAR_ASPECT;

  it('has half the area it had on a phone, and less than it had on a desk', () => {
    for (const [w, h] of [[844, 390], [667, 375], [932, 430], [390, 844], [360, 800], [430, 932], [320, 568]]) expect(area(w, hanging(w, h).half) / area(w, was(w, h)), `${w}x${h}`).toBeLessThan(0.5);
    for (const [w, h] of [[1440, 900], [1920, 1080], [1024, 768]]) expect(area(w, hanging(w, h).half) / area(w, was(w, h)), `${w}x${h}`).toBeLessThan(0.7);
  });

  it('is wide enough to make a car out, and says where it ends', () => {
    for (const [w, h] of [[844, 390], [667, 375], [390, 844], [360, 800], [320, 568], [1440, 900]]) {
      const m = hanging(w, h);
      expect(2 * m.half * w).toBeGreaterThan(100);
      // The picture in it is never pulled out of shape: glass and frame are the same box.
      expect((m.half * w) / (m.tall * h)).toBeCloseTo(REAR_ASPECT, 6);
      expect(m.under).toBeGreaterThan(m.top + 2 * m.tall * h);
      expect(m.under).toBeLessThan(h * 0.16);
    }
  });

  it('leaves room beside it for the place and the clock on a phone held upright', () => {
    for (const w of [360, 375, 390, 412, 430]) expect(w / 2 - hanging(w, 2 * w).half * w).toBeGreaterThanOrEqual(109);
  });
});
