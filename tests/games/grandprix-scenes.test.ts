/** @vitest-environment jsdom */
/** The ride home and the ceremony through the real screens: how long they last by themselves, and that a key, a tap or a press of the pad is all it takes to be past them. The drawing is stood in for. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';
import { newCareer, type Career } from '../../src/games/grandprix/season';
import { PLAYER, TEAM_IDS } from '../../src/games/grandprix/teams';
import type { Racer, Session } from '../../src/games/grandprix/race';
import { SEASON } from '../../src/games/grandprix/circuits';
import { LASTS, type Beat } from '../../src/games/grandprix/home';
import { createArrival } from '../../src/games/grandprix/arrival';

const seen = vi.hoisted(() => ({ rehearsed: [] as string[], shown: [] as string[], arrived: [] as string[], prepared: 0, cast: null as (() => void) | null, slow: false }));
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', async () => {
  const { createArrival: arrives } = await import('../../src/games/grandprix/arrival');
  const { takeAt } = await import('../../src/games/grandprix/home');
  let take = -1;
  return { createStage: () => {
    const nothing = (): void => {};
    const as = (...o: unknown[]): string => JSON.stringify(o.slice(1));
    return {
      gone: false, busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, uproar: {}, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ root: {} })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: (_t: unknown, _c: unknown, u: number, _dt: number, plan: Beat[]) => take !== (take = takeAt(plan, u)), forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: async () => {}, recast: () => (seen.slow ? new Promise<void>(ok => { seen.cast = ok; }) : Promise.resolve()), prepare: async () => void seen.prepared++, resize: nothing, frame: nothing, strike: nothing, studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing }), leave: nothing, cut: nothing, film: nothing, show: (cars: unknown) => cars, dispose: nothing,
      rehearse: (what: string, ...o: unknown[]) => void seen.rehearsed.push(what === 'home' ? JSON.stringify([o[1], o[2], o[4], o[6]]) : as(...o)), podium: (...o: unknown[]) => (seen.shown.push(as(...o)), o[0]),
      arrive: (cars: Racer[], who: number, top: number[], seed: number, crowned: boolean) => (seen.arrived.push(JSON.stringify([who, top, seed, crowned])), { cars, plan: arrives(0.3, (top.indexOf(who) + 1) as 1 | 2 | 3, crowned) })
    };
  } };
});

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const wait = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const key = (code = 'Enter'): void => void window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));

describe('what comes after the flag', () => {
  let flag = 0;
  let last: Session | null = null;
  const film = (): HTMLElement | null => root().querySelector('.gp-scene');
  const podium = (): HTMLElement | null => root().querySelector('.gp-scene:not(.gp-home)');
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
        const ahead = s.cars.filter(c => c !== me).slice(0, Math.max(3, flag - 1));
        ahead.forEach((c, k) => Object.assign(c, { finished: 90 + (k + 1 < flag ? k * 0.3 : k + 10), position: k + 1 < flag ? k + 1 : k + 2, lap: s.laps }));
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
    seen.arrived.length = seen.rehearsed.length = seen.shown.length = seen.prepared = 0;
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

  it.each([[1, 2], [2, 1]] as const)('is a ride, the car at its board and then the podium, for whoever comes in as number %i', async (place, joy) => {
    const { lasts } = createArrival(30, place);
    // Fifteen seconds or so for a win and no more than thirteen for the others.
    expect(LASTS[joy] + lasts).toBeLessThan(place === 1 ? 16 : 13);
    await home(place);
    await wait(LASTS[joy] * 1000 - 700);
    expect(film()).toBeNull();
    // Built behind the ride, one at a cut, and the very ones that are shown then.
    expect(seen.rehearsed).toHaveLength(2);
    await wait(1400);
    expect(film()?.classList.contains('gp-home')).toBe(true);
    expect(seen.arrived).toHaveLength(1);
    await wait(lasts * 1000 - 1400);
    expect(seen.shown).toEqual([]);
    await wait(1400);
    expect(podium()).not.toBeNull();
    // The same race in all three of them.
    expect(seen.shown).toHaveLength(1);
    expect(seen.rehearsed).toEqual([seen.arrived[0], seen.shown[0]]);
    // It goes on for as long as anybody looks.
    await wait(60000);
    expect(podium()).not.toBeNull();
  }, 30000);

  it('is over by itself for whoever has no place there, and sooner for whoever has no points', async () => {
    await home(14);
    await wait(LASTS[-1] * 1000 - 700);
    expect(results()).toBe(false);
    await wait(1400);
    expect(results()).toBe(true);
    expect(seen.arrived).toEqual([]);
  }, 30000);

  it('is passed over with one press, ride and arrival together, and from the arrival with one as well', async () => {
    await home(1);
    await wait(1200);
    key();
    await wait(200);
    expect(podium()).not.toBeNull();
    expect(seen.arrived).toEqual([]);
  }, 30000);

  it('goes on to the podium from the arrival with a press', async () => {
    await home(1);
    await wait(LASTS[2] * 1000 + 1500);
    expect(film()).not.toBeNull();
    expect(podium()).toBeNull();
    key();
    await wait(200);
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

  it('builds the scenes again at the next cut should somebody still lose a place, and the podium once the three are as they will be', async () => {
    await home(1);
    await wait(2500);
    expect(seen.rehearsed).toHaveLength(1);
    const [two, three] = [2, 3].map(n => last!.cars.find(c => c.position === n)!);
    [two.position, three.position, two.finished, three.finished] = [3, 2, three.finished, two.finished];
    await wait(4000);
    expect(seen.rehearsed).toHaveLength(3);
    await wait(1000);
    expect(seen.arrived).toEqual([seen.rehearsed[1]]);
  }, 30000);

  const tap = (): void => void root().dispatchEvent(new Event('pointerdown', { bubbles: true }));
  it.each([['a thumb', tap], ['a driving key', (): void => key('ArrowLeft')]] as const)('takes %s that is still steering for no wish to be past it, and a later one for the ride alone', async (_, go) => {
    await home(1);
    for (let k = 0; k < 9; k++) {
      await wait(300);
      go();
    }
    expect(film()).toBeNull();
    await wait(900);
    go();
    await wait(200);
    expect(film()?.classList.contains('gp-home')).toBe(true);
    await wait(900);
    go();
    await wait(100);
    film()?.click();
    await wait(200);
    expect(podium()).not.toBeNull();
  }, 30000);

  it('goes on with a phone\'s own way back in every one of the scenes, and never out of the page', async () => {
    const out = vi.spyOn(history, 'back').mockImplementation(() => {});
    const swipe = async (): Promise<void> => {
      history.replaceState(null, '');
      window.dispatchEvent(new PopStateEvent('popstate'));
      await wait(200);
    };
    await home(1);
    await wait(LASTS[2] * 1000 + 1500);
    expect(film()?.classList.contains('gp-home')).toBe(true);
    await swipe();
    expect(podium()).not.toBeNull();
    await wait(1000);
    await swipe();
    expect(results()).toBe(true);
    expect(out).not.toHaveBeenCalled();
  }, 30000);

  it.each([1, 2])('has one podium for a title, and not that of the race as well, for whoever comes in as number %i', async place => {
    const career = newCareer('pro');
    career.round = SEASON.length - 1;
    career.points[PLAYER.id] = 120;
    await home(place, career);
    await wait(LASTS[3] * 1000 + 500);
    expect(film()?.classList.contains('gp-home')).toBe(true);
    await wait(900);
    key();
    await wait(500);
    expect(root().querySelector('.gp-crown')).not.toBeNull();
    expect(seen.shown).toHaveLength(1);
    expect(seen.shown[0]).toContain('"title":true');
    // That of a race that was won is known while the car rolls home.
    if (place === 1) expect(seen.rehearsed[1]).toBe(seen.shown[0]);
    await wait(1000);
    key();
    await wait(500);
    for (let k = 0; k < 3 && !results(); k++) {
      await wait(1000);
      key();
      await wait(300);
    }
    expect(results()).toBe(true);
    await wait(2000);
    [...root().querySelectorAll('button')].find(q => q.textContent === T.next)!.click();
    await wait(500);
    expect(film()).toBeNull();
    expect(seen.shown).toHaveLength(1);
    expect(root().textContent).toContain(T.champion);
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
    await wait(5500);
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
