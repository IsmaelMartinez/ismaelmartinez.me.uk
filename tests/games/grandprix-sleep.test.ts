/** @vitest-environment jsdom */
/** A tab left out of sight gives its memory back, and must give the race back too. The drawing is stood in for: what is under test is `game.ts`. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';
import type { Session } from '../../src/games/grandprix/race';

interface Fake { gone: boolean; busy: boolean; done(ok?: boolean): void }
const stages: Fake[] = [];
let slow = false;
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    let end: ((ok: boolean) => void) | null = null;
    const nothing = (): void => {};
    const s = {
      gone: false, busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: null as unknown, world: null as unknown, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: () => new Promise<void>((yes, no) => {
        s.busy = true;
        end = ok => {
          s.busy = false;
          s.world = { lights: nothing };
          s.fleet = { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: {} })) };
          if (ok || s.gone) yes(); else no(new Error('offline'));
        };
        if (!slow) end(true);
      }),
      recast: async () => {}, resize: nothing, frame: nothing, strike: nothing, studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing }), leave: nothing, cut: nothing, film: nothing, podium: (cars: unknown) => cars, show: (cars: unknown) => cars,
      dispose: () => { s.gone = true; }, done: (ok = true) => end?.(ok)
    };
    stages.push(s);
    return s;
  }
}));

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const press = (text: string): void => {
  const b = [...root().querySelectorAll('button')].find(q => q.textContent!.includes(text));
  if (!b) throw new Error(`no ${text} in ${root().textContent}`);
  b.click();
};
const see = async (on: boolean): Promise<void> => {
  Object.defineProperty(document, 'hidden', { value: !on, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(100);
};
const veiled = (): boolean => Boolean(root().querySelector(':scope > .gp-load'));

describe('a tab out of sight', () => {
  let last: Session | null = null;
  let won = false;
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
    stages.length = 0;
    slow = won = false;
    last = null;
    vi.resetModules();
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    initGrandPrix(root(), T, s => {
      last = s;
      if (won) {
        s.phase = 'done';
        Object.assign(s.cars[s.player], { finished: 1, lap: 3, position: 1 });
      }
      return { steer: 0, throttle: 1, brake: 0, boost: false };
    });
    await vi.advanceTimersByTimeAsync(500);
    press(T.trial);
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    await vi.advanceTimersByTimeAsync(2500);
    expect(last).not.toBeNull();
  });
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is left alone for a while, then lets go of everything but the race', async () => {
    const was = last!;
    const at = was.time;
    expect(at).toBeGreaterThan(0);
    const up = stages.length;
    await see(false);
    await vi.advanceTimersByTimeAsync(60000);
    expect(stages[up - 1].gone).toBe(false);
    await vi.advanceTimersByTimeAsync(61000);
    expect(stages[up - 1].gone).toBe(true);
    slow = true;
    await see(true);
    expect(stages).toHaveLength(up + 1);
    expect(veiled()).toBe(true);
    // Away and back while it is being built is not a reason to begin again.
    await see(false);
    await see(true);
    expect(stages).toHaveLength(up + 1);
    expect(veiled()).toBe(true);
    stages[up].done();
    await vi.advanceTimersByTimeAsync(100);
    expect(veiled()).toBe(false);
    last = null;
    press(T.resume);
    await vi.advanceTimersByTimeAsync(300);
    expect(last).toBe(was);
    expect(was.time).toBeGreaterThan(at);
    expect(was.time).toBeLessThan(at + 2);
  });

  it('keeps the race when it cannot be built again, for another try', async () => {
    const was = last!;
    const up = stages.length;
    await see(false);
    await vi.advanceTimersByTimeAsync(121000);
    slow = true;
    await see(true);
    for (let k = 0; k < 4; k++) {
      expect(stages).toHaveLength(up + k + 1);
      expect(veiled()).toBe(true);
      stages[up + k].done(false);
      await vi.advanceTimersByTimeAsync(2100);
    }
    expect(veiled()).toBe(false);
    expect(root().textContent).toContain(T.loadFailed);
    slow = false;
    press(T.tryAgain);
    await vi.advanceTimersByTimeAsync(200);
    expect(veiled()).toBe(false);
    last = null;
    press(T.resume);
    await vi.advanceTimersByTimeAsync(300);
    expect(last).toBe(was);
  });

  it('does not hold on to the graphics for a podium nobody is watching', async () => {
    window.dispatchEvent(new Event('blur'));
    press(T.quitTrial);
    await vi.advanceTimersByTimeAsync(500);
    press(T.single);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    root().querySelector<HTMLElement>('.gp-swatch')!.click();
    root().querySelector<HTMLElement>('.gp-show .way')!.click();
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    won = true;
    await vi.advanceTimersByTimeAsync(24000);
    expect(root().querySelector('.gp-scene')).not.toBeNull();
    const up = stages.length;
    await see(false);
    await vi.advanceTimersByTimeAsync(121000);
    expect(stages[up - 1].gone).toBe(true);
    await see(true);
    expect(stages).toHaveLength(up + 1);
    expect(veiled()).toBe(false);
    // The results are what comes after it.
    expect(root().querySelector('.gp-scene')).toBeNull();
    expect(root().textContent).toContain(T.toCircuits);
  });

  it('is not put to sleep once it is back in sight', async () => {
    const up = stages.length;
    await see(false);
    await vi.advanceTimersByTimeAsync(60000);
    await see(true);
    await vi.advanceTimersByTimeAsync(200000);
    expect(stages).toHaveLength(up);
    expect(stages[up - 1].gone).toBe(false);
  });
});
