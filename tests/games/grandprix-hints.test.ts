/** @vitest-environment jsdom */
/** What Super Paddock tells somebody once, through the real screens: not known to have been said until it was there to be read, never two things at odds, and nothing worked out again for every picture. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { laneOf, pitSide } from '../../src/games/grandprix/pits';
import { putOnTrack, type Session } from '../../src/games/grandprix/race';
import { STRINGS } from '../../src/games/grandprix/strings';
import type { Kind } from '../../src/games/grandprix/tell';

const spy = vi.hoisted(() => ({ lost: false, asked: 0, windows: 0 }));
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
// Hints that get no turn, as when the pit wall has the line, and a count of how often the window for a stop is worked out.
vi.mock('../../src/games/grandprix/hud', async real => {
  const all = await real<typeof import('../../src/games/grandprix/hud')>();
  return {
    ...all, createHud: (...a: Parameters<typeof all.createHud>) => {
      const hud = all.createHud(...a);
      const { tell } = hud;
      hud.tell = (kind: Kind, ...rest) => {
        if (kind === 'hint') spy.asked++;
        if (kind !== 'hint' || !spy.lost) tell(kind, ...rest);
      };
      return hud;
    }
  };
});
vi.mock('../../src/games/grandprix/stops', async real => {
  const all = await real<typeof import('../../src/games/grandprix/stops')>();
  return { ...all, pitWindow: (n: number) => (spy.windows++, all.pitWindow(n)) };
});

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const said = (): string => root().querySelector('.gp-say')!.textContent!;
const kept = (): Record<string, unknown> => JSON.parse(localStorage.getItem('arcade-gp-settings')!);

describe('what is said once', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
    vi.resetModules();
    localStorage.clear();
    Object.assign(spy, { lost: false, asked: 0, windows: 0 });
  }, 20000);
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }, 20000);

  /** A single race at Monza that is on, with `each` to have its way with it before every step. */
  const race = async (saved: object, each: (s: Session) => void): Promise<Session> => {
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ toll: 'tyres', weather: 'dry', laps: 3, starts: 9, aways: 9, knowsBoost: true, knowsStops: true, ...saved }));
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    let now: Session | null = null;
    initGrandPrix(root(), T, s => {
      if (s.mode === 'race' && !s.demo) {
        if (!now) Object.assign(s, { phase: 'live', time: 100 });
        now = s;
        each(s);
      }
      return { steer: 0, throttle: 0, brake: 0, boost: false };
    });
    await vi.advanceTimersByTimeAsync(500);
    [...root().querySelectorAll('button')].find(q => q.textContent!.startsWith(T.single))!.click();
    await vi.advanceTimersByTimeAsync(200);
    [...root().querySelectorAll<HTMLElement>('.gp-circuits .gp-card')].find(q => q.textContent!.includes('Monza'))!.click();
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    for (let k = 0; k < 40 && !now; k++) {
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
      await vi.advanceTimersByTimeAsync(500);
    }
    return now!;
  };
  /** On a straight by itself with something in the bar. */
  const straight = (s: Session): void => {
    const me = s.cars[s.player];
    putOnTrack(s.track, me, 5000, 0);
    Object.assign(me, { vx: 60, boost: 0.6, steer: 0 });
  };

  it('gives the hint about the boost again when nobody got to see it, and then never more', async () => {
    spy.lost = true;
    await race({ knowsBoost: false, stops: 9 }, straight);
    await vi.advanceTimersByTimeAsync(12000);
    expect(spy.asked).toBeGreaterThan(0);
    expect(spy.asked).toBeLessThan(4);
    expect(kept().sawBoost).toBeFalsy();
    spy.lost = false;
    let up = 0;
    for (let k = 0; k < 140; k++) {
      await vi.advanceTimersByTimeAsync(100);
      if (said().includes(T.boostReady.split(':')[0])) up++;
    }
    expect(up).toBeGreaterThan(30);
    expect(kept().sawBoost).toBe(true);
    const before = spy.asked;
    await vi.advanceTimersByTimeAsync(20000);
    expect(spy.asked).toBe(before);
  }, 60000);

  it('says that worn tyres cost grip after a stop made at practice too, and to nobody who has made stops for longer than that was said', async () => {
    let up = false;
    await race({ stops: 1, knowsWear: false }, straight);
    for (let k = 0; k < 120; k++) {
      await vi.advanceTimersByTimeAsync(100);
      up ||= said().includes(T.wornTip);
    }
    expect([up, kept().knowsWear]).toEqual([true, true]);
    document.dispatchEvent(new Event('astro:before-swap'));
    document.body.innerHTML = '<div id="gp"></div>';
    vi.resetModules();
    spy.asked = 0;
    await race({ stops: 1 }, straight);
    await vi.advanceTimersByTimeAsync(12000);
    expect(spy.asked).toBe(0);
  }, 60000);

  it.each([
    ['has the word about it on the results of a race without a stop', { stops: 0, starts: 1 }, T.wornNote], ['has it no more once the first races are over', { stops: 0, starts: 9 }, ''],
    ['has what got no turn on the road on the results', { stops: 1, knowsWear: false }, T.wornTip], ['has nothing where the tyres do not wear', { stops: 0, starts: 1, toll: 'none' }, '']
  ])('%s', async (_, saved, word) => {
    spy.lost = true;
    let over = false;
    await race(saved, s => {
      straight(s);
      if (!over) return;
      s.phase = 'done';
      s.cars.forEach((c, k) => (c.finished ||= 300 + k));
    });
    over = true;
    for (let k = 0; k < 30 && !root().querySelector('.gp-panel table'); k++) {
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
      dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' }));
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(root().querySelector('.gp-panel table')).not.toBeNull();
    const notes = [...root().querySelectorAll('.gp-note')].map(q => q.textContent);
    expect(notes.filter(q => q === T.wornNote || q === T.wornTip)).toEqual(word ? [word] : []);
    if (word === T.wornTip) expect(kept().knowsWear).toBe(true);
  }, 60000);

  it('stops pointing the way to the pits the moment the call is one for the next lap', async () => {
    let late = false;
    const s = await race({ stops: 9 }, s => {
      const me = s.cars[s.player];
      const L = laneOf(s.track);
      putOnTrack(s.track, me, s.track.length + L.off - 100, -pitSide(s.track) * 3);
      Object.assign(me, { vx: 50, lap: 0, boxing: true });
      if (late) s.late = me.lap;
    });
    const way = pitSide(s.track) < 0 ? T.pitLeft : T.pitRight;
    for (let k = 0; k < 80 && !said().includes(way); k++) await vi.advanceTimersByTimeAsync(100);
    expect(said()).toContain(way);
    late = true;
    await vi.advanceTimersByTimeAsync(100);
    expect(said()).not.toContain(way);
  }, 60000);

  it('works the window for a stop out once a race and not once a picture', async () => {
    await race({ stops: 9 }, straight);
    // Past the opening shot, with the instruments up.
    await vi.advanceTimersByTimeAsync(8000);
    const before = spy.windows;
    await vi.advanceTimersByTimeAsync(5000);
    expect(spy.windows).toBe(before);
  }, 60000);
});
