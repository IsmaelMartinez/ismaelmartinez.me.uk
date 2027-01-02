/** @vitest-environment jsdom */
/** A whole race through the real screens, a stop included: how much is said in it, that it is one thing at a time, and that nothing is put up outside the boxes of layout.ts while the car moves. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';
import { fromLine, laneOf } from '../../src/games/grandprix/pits';
import { layoutOf } from '../../src/games/grandprix/layout';
import { lineDriver } from './grandprix-policies';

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

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const press = (text: string): void => [...root().querySelectorAll('button')].find(q => q.textContent!.startsWith(text))!.click();
/** The most lines there may be in five laps with a stop for somebody who knows the game. */
const MOST = 8;

describe('what a race puts on the screen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
    vi.resetModules();
  }, 20000);
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }, 20000);

  it('does not offer the boost while power is held back for a corner cut', async () => {
    localStorage.clear();
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ toll: 'none', weather: 'dry', laps: 5, starts: 9 }));
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    const bot = lineDriver(0.95);
    const offered = T.boostReady.split('{key}')[0];
    let [ran, held, early, later] = [0, true, false, false];
    initGrandPrix(root(), T, s => {
      const me = s.cars[s.player];
      if (s.mode !== 'race' || s.demo) return { steer: 0, throttle: 0, brake: 0, boost: false };
      if (s.phase === 'live') ran++;
      me.boost = 1;
      // A minute of owing, and then none.
      held = ran < 3600;
      me.owed = held ? 0.5 : 0;
      const said = root().querySelector('.gp-hud .gp-say')?.textContent ?? '';
      if (said.includes(offered)) [early, later] = [early || held, later || !held];
      return { ...bot(s), boost: false };
    });
    await vi.advanceTimersByTimeAsync(500);
    press(T.single);
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    root().querySelectorAll<HTMLElement>('.gp-swatch')[0].click();
    root().querySelector<HTMLElement>('.gp-show .way')!.click();
    await vi.advanceTimersByTimeAsync(200);
    [...root().querySelectorAll<HTMLElement>('.gp-circuits .gp-card')].find(q => q.textContent!.includes('Interlagos'))!.click();
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    for (let k = 0; k < 200 && !later; k++) await vi.advanceTimersByTimeAsync(1000);
    expect([early, later]).toEqual([false, true]);
  }, 240000);

  it('is eight lines at the most in five laps with a stop, one at a time, and nothing that has no box of its own', async () => {
    localStorage.clear();
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ toll: 'tyres', weather: 'dry', laps: 5, stops: 9, aways: 9, starts: 9, knowsStops: true, knowsBoost: true }));
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    const bot = lineDriver(0.95);
    const [lines, loose, laps] = [[] as string[], new Set<string>(), new Set<number>()];
    let [most, up, last, called, over] = [0, 0, null as Element | null, false, false];
    let quiet = 0;
    /** Two corners cut, as far as the rules can tell, and whether the boost said so while power was held. */
    let [cuts, marked, long] = [0, false, 0];
    const boxes = Object.keys(layoutOf(844, 390, true).boxes);
    initGrandPrix(root(), T, s => {
      const me = s.cars[s.player];
      if (s.mode !== 'race' || s.demo) return { steer: 0, throttle: 0, brake: 0, boost: false };
      if (me.finished) over = true;
      if (s.phase === 'live' && me.vx > 5 && !over && me.pit?.phase !== 'stop') {
        laps.add(me.lap);
        const hud = root().querySelector('.gp-hud')!;
        const said = hud.querySelectorAll('.gp-say > *');
        most = Math.max(most, said.length);
        if (said[0] !== last && (last = said[0] ?? null)) lines.push(last.textContent!);
        if (last) up++;
        else quiet++;
        for (const e of hud.children) if (!(e as HTMLElement).hidden && !e.matches('.gp-close') && !boxes.includes((e as HTMLElement).dataset.box!) && e.textContent) loose.add(e.className);
      }
      if (cuts < 2 && me.lap === (cuts ? 4 : 1) && s.limits.head > 200 && Number.isNaN(s.limits.from)) {
        const l = s.limits;
        const from = l.head - 100;
        cuts++;
        Object.assign(l, { from, till: l.head });
        [l.time[from % 1024], l.due[from % 1024]] = [s.time - 1, l.clock - 3];
      }
      // Well after the charge itself is old news, and still paying.
      if (me.owed > 0.2 && ++long === 300) marked = Boolean(root().querySelector('.gp-hud .boost.lit.down'));
      if (!called && me.lap === 2 && fromLine(s.track, me.place.s) > laneOf(s.track).off - 900 && fromLine(s.track, me.place.s) < 0) {
        called = true;
        dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' }));
        dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyT' }));
      }
      const way = me.pit?.phase === 'stop' ? { throttle: 0.55, brake: 0, steer: 0 } : bot(s);
      return { boost: false, ...way };
    });
    await vi.advanceTimersByTimeAsync(500);
    press(T.single);
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    root().querySelectorAll<HTMLElement>('.gp-swatch')[0].click();
    root().querySelector<HTMLElement>('.gp-show .way')!.click();
    await vi.advanceTimersByTimeAsync(200);
    [...root().querySelectorAll<HTMLElement>('.gp-circuits .gp-card')].find(q => q.textContent!.includes('Interlagos'))!.click();
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    for (let k = 0; k < 700 && !over; k++) await vi.advanceTimersByTimeAsync(1000);
    // It was a race, with its stop in it.
    expect([over, called, laps.size]).toEqual([true, true, 6]);
    expect(lines).toContain(T.pitLeft);
    // Told why once, however often it happens.
    expect([cuts, marked]).toEqual([2, true]);
    expect(lines.filter(q => q === T.cut)).toHaveLength(1);
    expect(lines.length, lines.join(' | ')).toBeLessThanOrEqual(MOST);
    expect(most).toBe(1);
    expect([...loose]).toEqual([]);
    // And for most of it there is nothing to read at all.
    expect(up / (up + quiet)).toBeLessThan(0.08);
    // What was left out of it waits on the results: the visit part by part.
    for (let k = 0; k < 30 && !root().querySelector('.gp-stops'); k++) {
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
      dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' }));
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(root().querySelectorAll('.gp-stops .gp-marks > span')).toHaveLength(4);
  }, 240000);
});
