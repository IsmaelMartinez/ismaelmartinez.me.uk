/** @vitest-environment jsdom */
/** The ride home and the ceremony through the real screens: how long they last by themselves, and that a key, a tap or a press of the pad is all it takes to be past them. The drawing is stood in for. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';
import { newCareer, type Career } from '../../src/games/grandprix/season';
import { PLAYER, TEAM_IDS } from '../../src/games/grandprix/teams';
import type { Session } from '../../src/games/grandprix/race';

const seen = vi.hoisted(() => ({ rehearsed: [] as string[], shown: [] as string[], prepared: 0, cast: null as (() => void) | null, slow: false }));
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    const as = (...o: unknown[]): string => JSON.stringify(o.slice(1));
    return {
      gone: false, busy: false, lost: false, beat: 1, strain: 0, uproar: 1, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ root: {} })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: async () => {}, recast: () => (seen.slow ? new Promise<void>(ok => { seen.cast = ok; }) : Promise.resolve()), prepare: async () => void seen.prepared++, resize: nothing, frame: nothing, strike: nothing, studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing }), leave: nothing, cut: nothing, film: nothing, show: (cars: unknown) => cars, dispose: nothing,
      rehearse: (...o: unknown[]) => void seen.rehearsed.push(as(...o)), podium: (...o: unknown[]) => (seen.shown.push(as(...o)), o[0])
    };
  }
}));

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const wait = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const key = (code = 'Enter'): void => void window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));

describe('what comes after the flag', () => {
  let flag = 0;
  let last: Session | null = null;
  const podium = (): HTMLElement | null => root().querySelector('.gp-scene');
  const results = (): boolean => root().querySelector('.gp-side') !== null;
  /** To the flag of a single race, in that place. */
  const home = async (place: number, career?: Career): Promise<void> => {
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ toll: 'none', laps: 3 }));
    if (career) localStorage.setItem('arcade-gp-career', JSON.stringify(career));
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    initGrandPrix(root(), T, s => {
      last = s;
      if (flag && s.phase !== 'done') {
        s.phase = 'done';
        const me = s.cars[s.player];
        const ahead = s.cars.filter(c => c !== me).slice(0, 3);
        ahead.forEach((c, k) => Object.assign(c, { finished: 90 + (k + 1 < flag ? k : k + 10), position: k + 1 < flag ? k + 1 : k + 2, lap: s.laps }));
        Object.assign(me, { finished: 95, position: flag, lap: s.laps });
      }
      return { steer: 0, throttle: 1, brake: 0, boost: false };
    });
    await wait(500);
    const press = (text: string): void => [...root().querySelectorAll('button')].find(q => q.textContent!.includes(text))!.click();
    if (career) {
      press(T.carryOn);
      await wait(200);
      press(T.raceFrom.split('{')[0].trim());
    } else {
      press(T.single);
      await wait(200);
      root().querySelector<HTMLElement>('.gp-mycar')!.click();
      root().querySelector<HTMLElement>('.gp-swatch')!.click();
      root().querySelector<HTMLElement>('.gp-show .way')!.click();
      await wait(200);
      root().querySelector<HTMLElement>('.gp-row .way')!.click();
    }
    for (let k = 0; k < 60 && !last; k++) await wait(500);
    // Past the pictures of the grid.
    await wait(12000);
    flag = place;
    for (let k = 0; k < 400 && last!.phase !== 'done'; k++) await wait(50);
    expect(last!.phase).toBe('done');
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    localStorage.clear();
    document.body.innerHTML = '<div id="gp"></div>';
    [last, flag] = [null, 0];
    seen.rehearsed.length = seen.shown.length = seen.prepared = 0;
    seen.slow = false;
    seen.cast = null;
    vi.resetModules();
  }, 20000);
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }, 20000);

  it.each([[1, 14], [2, 11]])('is a ride and then the podium, for whoever comes in as number %i, %i seconds later', async (place, long) => {
    await home(place);
    await wait(long * 1000 - 700);
    expect(podium()).toBeNull();
    // Built behind the ride, the very one that is shown then.
    expect(seen.rehearsed).toHaveLength(1);
    await wait(1400);
    expect(podium()).not.toBeNull();
    expect(seen.shown).toEqual(seen.rehearsed);
    // It goes on for as long as anybody looks.
    await wait(60000);
    expect(podium()).not.toBeNull();
  }, 30000);

  it('lets a key end the ride, though not one that was still being pressed for the race', async () => {
    await home(1);
    await wait(500);
    key();
    await wait(300);
    expect(podium()).toBeNull();
    await wait(1000);
    key();
    await wait(200);
    expect(podium()).not.toBeNull();
  }, 30000);

  it.each(['a key', 'a tap'])('lets %s end the ceremony, once it has been there long enough to be meant', async how => {
    await home(1);
    await wait(1800);
    key();
    await wait(200);
    const go = (): void => (how === 'a key' ? key('Space') : podium()!.click());
    expect(podium()).not.toBeNull();
    go();
    await wait(200);
    expect(podium()).not.toBeNull();
    await wait(600);
    go();
    await wait(200);
    expect(podium()).toBeNull();
    expect(results()).toBe(true);
  }, 30000);

  it('shows a seat that was won only once the car stands there: until then the podium stays, without a word', async () => {
    const career = newCareer('pro');
    const above = TEAM_IDS[TEAM_IDS.indexOf(career.seats[PLAYER.id]) - 1];
    career.rival = Object.keys(career.seats).find(k => career.seats[k] === above)!;
    career.duel = 1;
    career.round = 3;
    await home(1, career);
    await wait(6000);
    // While the player is still riding home.
    expect(seen.prepared).toBe(1);
    seen.slow = true;
    key();
    await wait(200);
    expect(podium()).not.toBeNull();
    await wait(1500);
    key();
    await wait(3000);
    expect(seen.cast).not.toBeNull();
    expect(root().querySelector('.gp-seat')).toBeNull();
    expect(results()).toBe(false);
    seen.cast!();
    await wait(200);
    expect(root().querySelector('.gp-seat')).not.toBeNull();
  }, 30000);
});
