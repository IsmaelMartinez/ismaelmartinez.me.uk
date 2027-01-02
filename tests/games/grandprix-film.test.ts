/** @vitest-environment jsdom */
/** What a player waits for: the circuit behind the menu is the one that is raced next, so nothing is built twice. The drawing is stood in for: what is under test is `game.ts`. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { driverById, newCareer, type Career } from '../../src/games/grandprix/season';
import { STRINGS } from '../../src/games/grandprix/strings';
import { PLAYER, TEAM_IDS, TEAMS, type Driver } from '../../src/games/grandprix/teams';
import { wetRound } from '../../src/games/grandprix/weather';
import type { Entry, Session } from '../../src/games/grandprix/race';
import type { Track } from '../../src/games/grandprix/track';
import { DEFAULTS } from '../../src/games/grandprix/records';

/** Every circuit that was built, and how often only the cars on one were changed. */
const built: string[] = [];
let recasts = 0;
/** The player's driver in the field that was last put on. */
let out: Driver | null = null;
/** And how many cars that field had. */
let cars = 0;
const mine = (entries: Entry[]): void => (cars = entries.length, void (out = entries.find(e => e.player)?.driver ?? out));
/** The team of the car that was to be seen in the studio in the last frame, how many were fetched for it, and what of it is still open. */
let onShow: string | null = null;
let dressed = 0;
let studios = 0;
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
    let inside: string | null = null;
    let last = 0;
    const studio = {
      hang: nothing, dispose: nothing,
      dress: async ({ team }: { team: string }) => {
        const mine = ++last;
        dressed++;
        await taken();
        if (mine !== last) return false;
        inside = team;
        return true;
      },
      draw: ({ light }: { light: number }) => void (onShow = light > 0 ? inside : null)
    };
    return {
      studio: () => (studios = 1, studio), leave: () => void (studios = 0),
      busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: {} })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: (t: Track, entries: Entry[]) => (mine(entries), built.push(`${t.id}${t.def.wet ? ' wet' : ''}`), taken()),
      recast: (entries: Entry[]) => (mine(entries), recasts++, taken()), resize: nothing, frame: nothing, strike: nothing, cut: nothing, film: nothing, podium: (cars: unknown) => cars, show: (cars: unknown) => cars,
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
  root().querySelector<HTMLElement>('.gp-swatch.on')!.click();
  root().querySelector<HTMLElement>('.gp-show .way')!.click();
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
    built.length = recasts = early.length = dressed = studios = 0;
    onShow = null;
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

  /** Says who one is, by way of the options where that is not where one is, and comes back. */
  const call = (name: string, nation: string): void => {
    const line = root().querySelector<HTMLElement>('.gp-setup');
    line?.click();
    root().querySelector<HTMLElement>('.gp-who')!.click();
    const field = root().querySelector('input')!;
    field.value = name;
    field.dispatchEvent(new Event('input'));
    [...root().querySelectorAll<HTMLElement>('.gp-nation')].find(b => b.textContent === nation)!.click();
    root().querySelector<HTMLElement>('.gp-btn.back')!.click();
    if (line) root().querySelector<HTMLElement>('.gp-btn.back')!.click();
  };

  it('is repainted with the name and the flag the player gives on the way to it, which go out with them', async () => {
    await open(null);
    press(T.newSeason);
    call('Marta Puig', 'Scotland');
    await vi.advanceTimersByTimeAsync(500);
    expect([out!.name, out!.short, out!.nation]).toEqual(['Marta Puig', 'PUI', 'SCO']);
    press(T.qualify);
    await vi.advanceTimersByTimeAsync(6000);
    expect(seen!.cars[seen!.player].entry.driver.short).toBe('PUI');
    expect(built).toHaveLength(1);
  });

  it('is repainted when they are given after the circuit chosen has been laid with the old ones on it', async () => {
    weather = 'dry';
    await open(null);
    pickers();
    card('suzuka').click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(built).toEqual([SEASON[0], 'suzuka']);
    call('Marta Puig', 'Scotland');
    go();
    await vi.advanceTimersByTimeAsync(500);
    expect([out!.short, out!.nation]).toEqual(['PUI', 'SCO']);
  });

  it('is repainted behind the menu when they are changed in the options', async () => {
    await open(null);
    press(T.options);
    call('Marta Puig', 'Japan');
    await vi.advanceTimersByTimeAsync(500);
    expect([out!.short, out!.nation]).toEqual(['PUI', 'JPN']);
    expect(built).toHaveLength(1);
  });

  it('keeps the whole film going behind the season\u2019s page while the car is painted, however long that takes', async () => {
    await open(null);
    press(T.newSeason);
    await vi.advanceTimersByTimeAsync(500);
    slow = true;
    call('Marta Puig', 'Scotland');
    await vi.advanceTimersByTimeAsync(1000);
    slow = false;
    await arrive();
    await vi.advanceTimersByTimeAsync(500);
    expect([cars, out!.short]).toEqual([16, 'PUI']);
  });

  it('has its name typed without the P of it, or Escape\u2019s neighbours, working the screen', async () => {
    await open(null);
    press(T.options);
    root().querySelector<HTMLElement>('.gp-who')!.click();
    const field = root().querySelector('input')!;
    field.focus();
    for (const code of ['KeyP', 'Space', 'ArrowLeft']) {
      const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
      field.dispatchEvent(e);
      expect(e.defaultPrevented, code).toBe(false);
      expect(root().querySelector('input'), code).not.toBeNull();
    }
    // Enter is done with it, and goes on to what is under it. Nothing here has a size, so each is given a line of its own.
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return new DOMRect(0, [...root().querySelectorAll('button, input')].indexOf(this) * 50, 40, 40);
    });
    field.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true, cancelable: true }));
    expect(document.activeElement!.className).toBe('gp-nation');
    field.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true }));
    expect(root().querySelector('input')).toBeNull();
    expect(root().querySelector('.gp-groups')).not.toBeNull();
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

  it('is the circuit a first single race is on as well, dry, so that whoever has just come waits for one and not for two', async () => {
    await open(null);
    expect(built).toEqual([DEFAULTS.circuit]);
    expect(wetRound(newCareer(DEFAULTS.difficulty), DEFAULTS.circuit, DEFAULTS.weather)).toBe(false);
  });
  it('has its own sky and land fetched along with what all of them share, or a slow line waits for them twice', async () => {
    slow = true;
    weather = 'wet';
    await open(null);
    expect([...early].sort()).toEqual([SEASON[0], 'rain'].sort());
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

  it('never lays a circuit for a change of car, nor asks for a car that was only passed on the way', async () => {
    await open(null);
    press(T.single);
    await vi.advanceTimersByTimeAsync(2000);
    const before = built.length;
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    await vi.advanceTimersByTimeAsync(1000);
    expect(root().querySelector('.gp-show.gp-drawn')).toBeNull();
    const cars = root().querySelectorAll<HTMLElement>('.gp-swatch');
    for (let k = 0; k < 10; k++) {
      cars[k % 8].click();
      // Its words are there at once, with nobody waiting for the car.
      expect(root().querySelector('.gp-tells h2')!.textContent).toBe(TEAMS[TEAM_IDS[k % 8]].name);
      await vi.advanceTimersByTimeAsync(1000);
      expect(onShow).toBe(TEAM_IDS[k % 8]);
    }
    dressed = recasts = 0;
    for (const car of [2, 3, 4, 5, 6]) {
      cars[car].click();
      await vi.advanceTimersByTimeAsync(80);
    }
    await vi.advanceTimersByTimeAsync(1000);
    expect(dressed).toBe(1);
    expect(recasts).toBe(0);
    expect(onShow).toBe(TEAM_IDS[6]);
    // One press takes it, and one more is a race in it on the circuit that is up.
    go();
    expect(JSON.parse(localStorage.getItem('arcade-gp-settings')!).car).toBe(TEAM_IDS[6]);
    go();
    await vi.advanceTimersByTimeAsync(500);
    expect(seen!.cars[seen!.player].entry.team).toBe(TEAM_IDS[6]);
    // The field made room for the studio, which is gone again, and is put on anew.
    expect(recasts).toBeGreaterThan(0);
    expect(studios).toBe(0);
    expect(built).toHaveLength(before);
  });

  it('drives a season from the player\'s own garage, and lays the circuit again only when it was somebody else\'s', async () => {
    weather = 'dry';
    const own = newCareer().seats[PLAYER.id];
    for (const [car, more] of [[own, 0], ['rossa', 1]] as const) {
      built.length = 0;
      await open(null, { car });
      pickers();
      for (const id of ['spa', SEASON[0]]) {
        card(id as CircuitId).click();
        await vi.advanceTimersByTimeAsync(2000);
      }
      expect(built).toEqual([SEASON[0], 'spa', SEASON[0]]);
      root().querySelector<HTMLElement>('.gp-row .back')!.click();
      press(T.newSeason);
      await vi.advanceTimersByTimeAsync(2000);
      expect(built).toHaveLength(3 + more);
      document.dispatchEvent(new Event('astro:before-swap'));
      document.body.innerHTML = '<div id="gp"></div>';
    }
  });

  it('puts the last car asked for on show, however late an earlier one arrives', async () => {
    await open(null);
    press(T.single);
    await vi.advanceTimersByTimeAsync(2000);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    await vi.advanceTimersByTimeAsync(1000);
    const cars = root().querySelectorAll<HTMLElement>('.gp-swatch');
    slow = true;
    cars[0].click();
    await vi.advanceTimersByTimeAsync(400);
    cars[5].click();
    await vi.advanceTimersByTimeAsync(400);
    await arrive();
    // The first has come and is not wanted any more: it stays dark until the second is there.
    expect(onShow).toBeNull();
    await vi.advanceTimersByTimeAsync(400);
    await arrive();
    expect(onShow).toBe(TEAM_IDS[5]);
    expect(root().querySelector('.gp-show')!.classList).not.toContain('gp-drawn');
    // Somebody in a hurry does not wait for a car on show: the race is asked for while it is still on its way.
    cars[1].click();
    await vi.advanceTimersByTimeAsync(400);
    go();
    go();
    for (let k = 0; k < 4; k++) await arrive();
    await vi.advanceTimersByTimeAsync(500);
    expect(seen!.cars[seen!.player].entry.team).toBe(TEAM_IDS[1]);
  });

  it.each([['at once', 50, 0], ['after a while', 3000, 1]] as const)('puts the field on again for whoever only looked, and races %s', async (_, wait, before) => {
    weather = 'dry';
    await open(null);
    pickers();
    card('suzuka').click();
    await vi.advanceTimersByTimeAsync(2000);
    // Laid, and nobody has driven on it: without a visit to the studio it would go out as it stands.
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    await vi.advanceTimersByTimeAsync(1000);
    root().querySelector<HTMLElement>('.gp-show .back')!.click();
    recasts = 0;
    await vi.advanceTimersByTimeAsync(wait);
    expect(recasts).toBe(before);
    go();
    await vi.advanceTimersByTimeAsync(500);
    expect(recasts).toBe(1);
    expect(built.filter(id => id === 'suzuka')).toHaveLength(1);
  });

  it('has a car in the studio before any circuit is up', async () => {
    slow = true;
    await open(null);
    press(T.single);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    slow = false;
    await vi.advanceTimersByTimeAsync(1000);
    expect(built).toEqual([]);
    expect(onShow).not.toBeNull();
  });

  it('shows a car to somebody who may not choose one with no way to take it', async () => {
    await open({ ...newCareer('pro'), round: 2 });
    press(T.carryOn);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    await vi.advanceTimersByTimeAsync(1000);
    expect(root().querySelector('.gp-show')!.textContent).not.toContain(T.takeCar);
    expect(root().querySelectorAll('.gp-show .way')).toHaveLength(0);
    // What a second press would do is lead back, and not switch the music off.
    expect(document.activeElement).toBe(root().querySelector('.gp-show .back'));
    press(T.back);
    expect(root().querySelector('.gp-hub')).not.toBeNull();
  });

  it('shows each team in its own car in a season as well, and not eight times the one the player has', async () => {
    await open({ ...newCareer('pro'), round: 2 });
    press(T.carryOn);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    await vi.advanceTimersByTimeAsync(1000);
    for (const [k, b] of [...root().querySelectorAll<HTMLElement>('.gp-swatch')].entries()) {
      b.click();
      await vi.advanceTimersByTimeAsync(1000);
      expect(onShow).toBe(TEAM_IDS[k]);
    }
  });

  /** Who is said to drive each car, going round the showroom that is open. */
  const crews = (): string[][] => [...root().querySelectorAll<HTMLElement>('.gp-swatch')].map(b => (b.click(), [...root().querySelectorAll('.gp-tells .who span')].map(q => q.textContent!)));
  const nameOf = (id: string): string => (id === PLAYER.id ? T.you : driverById(id).name);

  it('names whoever drives each car in this season, the player among them, also after a seat was won', async () => {
    const career = { ...newCareer('pro'), round: 2 };
    [career.seats.serra, career.seats[PLAYER.id]] = [career.seats[PLAYER.id], career.seats.serra];
    await open(career);
    press(T.carryOn);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    const said = crews();
    TEAM_IDS.forEach((team, k) => expect(said[k].sort(), team).toEqual(Object.keys(career.seats).filter(id => career.seats[id] === team).map(nameOf).sort()));
    expect(said[TEAM_IDS.indexOf('faenza')]).toContain(nameOf('serra'));
  });

  it('names the player and the one beside them in whatever car is looked at for a single race', async () => {
    await open(null);
    press(T.single);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    const said = crews();
    TEAM_IDS.forEach((team, k) => {
      expect(said[k], team).toHaveLength(2);
      expect(said[k][0], team).toBe(T.you);
    });
    go();
    go();
    await vi.advanceTimersByTimeAsync(500);
    const me = seen!.cars[seen!.player].entry;
    expect(seen!.cars.filter(c => c.entry.team === me.team).map(c => nameOf(c.entry.driver.id)).sort()).toEqual([...said.at(-1)!].sort());
  });

  const key = (code: string): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
    (document.activeElement ?? document.body).dispatchEvent(e);
    return e;
  };

  it('leaves the arrow keys to a slider that has the focus', async () => {
    await open(null);
    press(T.options);
    const slide = document.createElement('input');
    slide.type = 'range';
    root().querySelector('.gp-screen')!.append(slide);
    slide.focus();
    expect(key('ArrowRight').defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(slide);
  });

  it('steps over a button that is not to be seen, on the way from one to the next', async () => {
    // Laid out in a row as they come, which nothing here does by itself.
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
    await open(null);
    const row = [...root().querySelectorAll<HTMLElement>('.gp-screen button')].slice(0, 3);
    row[1].style.visibility = 'hidden';
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return new DOMRect(row.includes(this as HTMLElement) ? row.indexOf(this as HTMLElement) * 200 : 5000, row.includes(this as HTMLElement) ? 0 : 5000, 100, 40);
    });
    row[0].focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(row[2]);
  });
  it('goes through the cars with the arrow keys in the studio, wherever the focus is', async () => {
    await open(null);
    press(T.single);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    const name = (): string => root().querySelector('.gp-tells h2')!.textContent!;
    const at = TEAM_IDS.findIndex(t => TEAMS[t].name === name());
    key('ArrowRight');
    expect(name()).toBe(TEAMS[TEAM_IDS[(at + 1) % 8]].name);
    key('ArrowLeft');
    key('ArrowLeft');
    expect(name()).toBe(TEAMS[TEAM_IDS[(at + 7) % 8]].name);
  });
});
