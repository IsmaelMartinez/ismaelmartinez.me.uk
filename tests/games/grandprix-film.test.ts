/** @vitest-environment jsdom */
/** What a player waits for: the circuit behind the menu is the one that is raced next, so nothing is built twice. The drawing is stood in for: what is under test is `game.ts`. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { newCareer, type Career } from '../../src/games/grandprix/season';
import { STRINGS } from '../../src/games/grandprix/strings';
import { wetRound } from '../../src/games/grandprix/weather';
import type { Session } from '../../src/games/grandprix/race';
import type { Track } from '../../src/games/grandprix/track';

/** Every circuit that was built, and how often only the cars on one were changed. */
const built: string[] = [];
let recasts = 0;
/** What is still being fetched or laid, when it is to take its time. */
let slow = false;
let offline = false;
let waiting: (() => void)[] = [];
const taken = (): Promise<void> => (slow ? new Promise(r => void waiting.push(r)) : Promise.resolve());
const arrive = async (): Promise<void> => {
  waiting.splice(0).forEach(f => f());
  await vi.advanceTimersByTimeAsync(200);
};
/** What was asked for before anything had arrived. */
const early: string[] = [];
vi.mock('../../src/games/grandprix/gl/land', () => ({ loadLand: async (id: string) => void early.push(id) }));
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async (_: unknown, sky?: string) => {
  early.push(sky ?? 'no sky');
  if (offline) throw new Error('offline');
  await taken();
  return {};
} }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    return {
      busy: false, lost: false, beat: 1, strain: 0, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ root: {} })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: (t: Track) => (built.push(`${t.id}${t.def.wet ? ' wet' : ''}`), taken()),
      recast: async () => void recasts++, resize: nothing, frame: nothing, strike: nothing, cut: nothing, film: nothing, podium: (cars: unknown) => cars, show: (cars: unknown) => cars,
      dispose: nothing
    };
  }
}));

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const press = (text: string): void => {
  const b = [...root().querySelectorAll('button')].find(q => q.textContent!.includes(text));
  if (!b) throw new Error(`no ${text} in ${root().textContent}`);
  b.click();
};
/** The circuits of a single race, opened at whichever it opens at. */
const pickers = (): void => {
  press(T.single);
  root().querySelector<HTMLElement>('.gp-mycar')!.click();
  root().querySelector<HTMLElement>('.gp-ride.on')!.click();
};
const card = (id: CircuitId): HTMLElement => root().querySelectorAll<HTMLElement>('.gp-circuits .gp-card')[SEASON.indexOf(id)];
const go = (): void => root().querySelector<HTMLElement>('.gp-row .way')!.click();
let seen: Session | null = null;
let weather = 'auto';
/** Opens the page as somebody with this career, or with none, and waits for the title. */
const open = async (career: Career | null, more = {}): Promise<void> => {
  localStorage.clear();
  localStorage.setItem('arcade-gp-settings', JSON.stringify({ weather, starts: 1, ...more }));
  if (career) localStorage.setItem('arcade-gp-career', JSON.stringify(career));
  vi.resetModules();
  const { initGrandPrix } = await import('../../src/games/grandprix/game');
  initGrandPrix(root(), T, s => (seen = s, { steer: 0, throttle: 1, brake: 0, boost: false }));
  await vi.advanceTimersByTimeAsync(500);
};

describe('what is built while the menu is up', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
    built.length = recasts = early.length = 0;
    slow = offline = false;
    waiting = [];
    weather = 'auto';
    seen = null;
  });
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is the first race of a season nobody has begun', async () => {
    await open(null);
    expect(built).toEqual([SEASON[0]]);
    press(T.newSeason);
    press(T.qualify);
    await vi.advanceTimersByTimeAsync(500);
    expect(built).toEqual([SEASON[0]]);
    expect(recasts).toBe(1);
  });

  it('has its own sky and land fetched along with what all of them share, or a slow line waits for them twice', async () => {
    slow = true;
    weather = 'wet';
    await open(null);
    expect(early).toEqual([SEASON[0], 'rain']);
    expect(built).toEqual([]);
  });

  it('is the next race of the season that is on, in its own weather', async () => {
    // In a better seat than it began in, and with a round that is run in the rain.
    let round = 3;
    const career = { ...newCareer('pro'), titles: 1 };
    while (!wetRound({ ...career, round }, SEASON[round], 'auto')) round++;
    await open({ ...career, round });
    expect(built).toEqual([`${SEASON[round]} wet`]);
    press(T.carryOn);
    press(T.qualify);
    await vi.advanceTimersByTimeAsync(500);
    expect(built).toHaveLength(1);
    expect(recasts).toBe(1);
  });

  it('is the first race of the year after once a season is over', async () => {
    await open({ ...newCareer('pro'), round: SEASON.length });
    expect(built).toEqual([SEASON[0]]);
  });

  it('is not waited for by the title, and is joined by whoever asks for the same race', async () => {
    slow = true;
    await open(null);
    // Nothing has even been fetched yet.
    expect(root().querySelector('.gp-title')).not.toBeNull();
    expect(root().classList).toContain('gp-bare');
    press(T.newSeason);
    press(T.qualify);
    await vi.advanceTimersByTimeAsync(500);
    expect(root().querySelector('.gp-load')).not.toBeNull();
    expect(built).toEqual([]);
    await arrive();
    expect(built).toEqual([SEASON[0]]);
    expect(seen).toBeNull();
    slow = false;
    await arrive();
    expect(built).toEqual([SEASON[0]]);
    expect(root().querySelector('.gp-screen')).toBeNull();
    expect(root().classList).not.toContain('gp-bare');
    await vi.advanceTimersByTimeAsync(6000);
    expect(seen!.track.id).toBe(SEASON[0]);
    expect(seen!.demo).toBeFalsy();
  });

  it('says so when nothing can be fetched, and tries again', async () => {
    offline = true;
    await open(null);
    expect(root().textContent).toContain(T.gameFailed);
    offline = false;
    press(T.tryAgain);
    await vi.advanceTimersByTimeAsync(500);
    expect(root().querySelector('.gp-title')).not.toBeNull();
    expect(built).toEqual([SEASON[0]]);
  });

  it('is the circuit a choice has rested on, and never one that was passed over', async () => {
    weather = 'dry';
    await open(null);
    pickers();
    for (const id of ['spa', 'imola', 'suzuka'] as const) {
      card(id).click();
      await vi.advanceTimersByTimeAsync(1200);
    }
    expect(built).toEqual([SEASON[0]]);
    await vi.advanceTimersByTimeAsync(600);
    expect(built).toEqual([SEASON[0], 'suzuka']);
    go();
    await vi.advanceTimersByTimeAsync(100);
    // Up already, with that very field on it: there is nothing to wait for.
    expect(root().querySelector('.gp-screen')).toBeNull();
    expect(built).toHaveLength(2);
    expect(recasts).toBe(0);
    await vi.advanceTimersByTimeAsync(6000);
    expect(seen!.track.id).toBe('suzuka');
  });

  it('is left alone when the list is left, and joined when it is asked for half way', async () => {
    weather = 'dry';
    await open(null);
    pickers();
    card('spa').click();
    await vi.advanceTimersByTimeAsync(1000);
    press(T.back);
    await vi.advanceTimersByTimeAsync(3000);
    expect(built).toEqual([SEASON[0]]);
    pickers();
    slow = true;
    await vi.advanceTimersByTimeAsync(1700);
    expect(built).toEqual([SEASON[0], 'spa']);
    go();
    await vi.advanceTimersByTimeAsync(3000);
    expect(root().querySelector('.gp-load')).not.toBeNull();
    slow = false;
    await arrive();
    expect(built).toEqual([SEASON[0], 'spa']);
    expect(root().querySelector('.gp-screen')).toBeNull();
  });

  it('gives way to the race when something else was being laid, whichever is ready first', async () => {
    weather = 'dry';
    await open(null);
    pickers();
    card('spa').click();
    slow = true;
    await vi.advanceTimersByTimeAsync(1700);
    card('monza').click();
    go();
    await vi.advanceTimersByTimeAsync(3000);
    expect(built).toEqual([SEASON[0], 'spa', 'monza']);
    waiting.shift()!();
    await vi.advanceTimersByTimeAsync(300);
    expect(root().querySelector('.gp-load')).not.toBeNull();
    slow = false;
    await arrive();
    await vi.advanceTimersByTimeAsync(6000);
    expect(seen!.track.id).toBe('monza');
    expect(built).toHaveLength(3);
  });

  it('stays up on the way back to the menu, which is there at once', async () => {
    weather = 'dry';
    await open(null);
    pickers();
    card('spa').click();
    go();
    await vi.advanceTimersByTimeAsync(8000);
    window.dispatchEvent(new Event('blur'));
    press(T.quit);
    expect(root().querySelector('.gp-title')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(3000);
    expect(built).toEqual([SEASON[0], 'spa']);
    // And the season lays its own as soon as it is opened.
    press(T.newSeason);
    await vi.advanceTimersByTimeAsync(600);
    expect(built).toEqual([SEASON[0], 'spa', SEASON[0]]);
  });

  it('comes up again on a new canvas when the graphics are changed before it is there', async () => {
    slow = true;
    await open(null);
    await arrive();
    expect(built).toHaveLength(1);
    press(T.options);
    [...root().querySelectorAll<HTMLElement>('.gp-segs button')].find(b => b.textContent === T.low)!.click();
    press(T.back);
    await vi.advanceTimersByTimeAsync(200);
    expect(built).toHaveLength(2);
    slow = false;
    await arrive();
    expect(root().classList).not.toContain('gp-bare');
    press(T.newSeason);
    press(T.qualify);
    await vi.advanceTimersByTimeAsync(6500);
    expect(built).toHaveLength(2);
    expect(seen!.demo).toBeFalsy();
  });

  it('looks after the tyres of whoever has never made a stop, and of nobody else', async () => {
    for (const stops of [0, 1]) {
      await open(null, { stops });
      pickers();
      go();
      await vi.advanceTimersByTimeAsync(500);
      expect(seen!.nursed).toBe(!stops);
      document.dispatchEvent(new Event('astro:before-swap'));
      document.body.innerHTML = '<div id="gp"></div>';
      seen = null;
    }
  });

  it('is dry for the first race anybody drives, unless they ask for rain', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await open(null);
    localStorage.clear();
    document.dispatchEvent(new Event('astro:before-swap'));
    document.body.innerHTML = '<div id="gp"></div>';
    built.length = 0;
    vi.resetModules();
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    initGrandPrix(root(), T, s => (seen = s, { steer: 0, throttle: 1, brake: 0, boost: false }));
    await vi.advanceTimersByTimeAsync(500);
    pickers();
    card('spa').click();
    go();
    await vi.advanceTimersByTimeAsync(500);
    expect(built.at(-1)).toBe('spa');
  });
});
