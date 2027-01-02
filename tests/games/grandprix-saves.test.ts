/** @vitest-environment jsdom */
/** Nothing earned is lost: a race counts from the flag on, a career is asked after before it is thrown away, and a second window cannot put the season back. The drawing is stood in for. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';
import { fill } from '../../src/games/grandprix/dom';
import { newCareer, nextSeason, qualifiedGrid, recordRound, type Career } from '../../src/games/grandprix/season';
import { PLAYER } from '../../src/games/grandprix/teams';
import { createSession, tickSession, type Session } from '../../src/games/grandprix/race';
import { buildTrack } from '../../src/games/grandprix/track';
import { SEASON } from '../../src/games/grandprix/circuits';
import { lineDriver } from './grandprix-policies';

const seen = vi.hoisted(() => ({ podia: [] as string[], stages: 0, stage: null as { lost: boolean; [more: string]: unknown } | null, hushed: false, broken: false }));
vi.mock('../../src/games/grandprix/sound', async real => {
  const all = await real<typeof import('../../src/games/grandprix/sound')>();
  return { ...all, createRaceSound: (...o: Parameters<typeof all.createRaceSound>) => {
    const s = all.createRaceSound(...o), { hush } = s;
    return Object.assign(s, { hush: (on: boolean) => (seen.hushed = on, hush(on)) });
  } };
});
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', async () => {
  const { createArrival } = await import('../../src/games/grandprix/arrival');
  return { createStage: () => {
    seen.stages++;
    const nothing = (): void => {};
    return seen.stage = {
      gone: false, busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, uproar: {}, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: {} })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: async () => { if (seen.broken) throw new Error('no circuit'); }, recast: async () => {}, prepare: async () => {}, resize: nothing, frame: nothing, strike: nothing, studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing }), leave: nothing, cut: nothing, film: nothing, show: (cars: unknown) => cars, dispose: nothing, rehearse: nothing,
      podium: (...o: unknown[]) => (seen.podia.push(JSON.stringify(o.slice(1))), o[0]),
      arrive: (cars: unknown, who: number, top: number[]) => ({ cars, plan: createArrival(0.3, (top.indexOf(who) + 1) as 1 | 2 | 3) })
    };
  } };
});

const T = STRINGS.en;
const CAREER = 'arcade-gp-career';
const SETTINGS = 'arcade-gp-settings';
const root = (): HTMLElement => document.querySelector('#gp')!;
const wait = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const key = (code: string): void => void window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
const button = (text: string): HTMLButtonElement | undefined => [...root().querySelectorAll('button')].find(q => q.textContent!.includes(text));
const press = (text: string): void => {
  const b = button(text);
  if (!b) throw new Error(`no ${text} in ${root().textContent}`);
  b.click();
};
const stored = (): Career => JSON.parse(localStorage.getItem(CAREER)!) as Career;
const keep = (c: Career): void => localStorage.setItem(CAREER, JSON.stringify(c));
/** What another window does: saves, and this one is told. */
const elsewhere = async (name: string, value: unknown): Promise<void> => {
  localStorage.setItem(name, JSON.stringify(value));
  window.dispatchEvent(new StorageEvent('storage', { key: name }));
  await wait(100);
};

describe('a career on the device', () => {
  let flag = 0;
  /** Who comes in right behind the leader, when it matters. */
  let runner = '';
  let last: Session | null = null;
  const open = async (): Promise<void> => {
    document.body.innerHTML = '<div id="gp"></div>';
    vi.resetModules();
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    initGrandPrix(root(), T, s => {
      last = s;
      if (flag && s.phase !== 'done') {
        s.phase = 'done';
        const me = s.cars[s.player];
        s.cars.filter(c => c !== me).sort((a, b) => Number(b.entry.driver.id === runner) - Number(a.entry.driver.id === runner)).forEach((c, k) => Object.assign(c, { finished: 90 + (k < flag - 1 ? k : k + 1), position: k < flag - 1 ? k + 1 : k + 2, lap: s.laps }));
        Object.assign(me, { finished: 88.5 + flag, position: flag, lap: s.laps, bestLap: 60 });
      }
      return { steer: 0, throttle: 1, brake: 0, boost: false };
    });
    await wait(500);
  };
  /** From the season's page out on to the circuit, by the button that says `go`, and past the pictures of the grid. */
  const out = async (go: string): Promise<void> => {
    last = null;
    press(go);
    for (let k = 0; k < 60 && !last; k++) await wait(500);
    await wait(12000);
    expect(last).not.toBeNull();
  };
  const cross = async (place: number): Promise<void> => {
    flag = place;
    for (let k = 0; k < 100 && last!.phase !== 'done'; k++) await wait(50);
    await wait(100);
    flag = 0;
  };
  const raceFrom = T.raceFrom.split('{')[0].trim();
  const season = async (career: Career): Promise<void> => {
    keep(career);
    await open();
    press(career.round >= SEASON.length ? T.seasonEnded : T.carryOn);
    await wait(200);
  };
  const close = async (): Promise<void> => {
    document.dispatchEvent(new Event('astro:before-swap'));
    await wait(100);
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    localStorage.clear();
    localStorage.setItem(SETTINGS, JSON.stringify({ toll: 'none', laps: 3 }));
    [last, flag, runner] = [null, 0, ''];
    seen.podia.length = 0;
    seen.broken = seen.hushed = false;
  });
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('calls the player what another window has just called them', async () => {
    await season(newCareer('pro'));
    const named = async (): Promise<string> => {
      root().querySelector<HTMLElement>('.gp-setup')!.click();
      await wait(200);
      const name = root().querySelector('.gp-who small')!.textContent!;
      root().querySelector<HTMLElement>('.gp-btn.back')!.click();
      await wait(200);
      return name;
    };
    expect(await named()).toBe(T.you);
    await elsewhere(SETTINGS, { toll: 'none', laps: 3, name: 'Marta Puig', nation: 'SCO' });
    expect(await named()).toBe('Marta Puig');
  });

  it('leaves the name for what is under it at a press of a phone\u2019s Enter, which does not say where the key lies', async () => {
    // Nothing is laid out here, and what is not laid out cannot be stood on: one under the other, then.
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return { left: 0, width: 100, top: [...root().querySelectorAll('*')].indexOf(this) * 50, height: 20 } as DOMRect;
    });
    await season(newCareer('pro'));
    root().querySelector<HTMLElement>('.gp-setup')!.click();
    await wait(200);
    root().querySelector<HTMLElement>('.gp-who')!.click();
    await wait(200);
    const field = root().querySelector<HTMLInputElement>('.gp-name')!;
    field.focus();
    const e = new KeyboardEvent('keydown', { key: 'Enter', code: '', bubbles: true, cancelable: true });
    field.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(document.activeElement).not.toBe(field);
    expect(document.activeElement!.className).toContain('gp-nation');
  });

  it('has a race in it from the flag on, whatever is done with the page after that', async () => {
    await season(newCareer('pro'));
    await out(raceFrom);
    await cross(1);
    expect(stored()).toMatchObject({ round: 1, points: { [PLAYER.id]: 10 }, wins: { [PLAYER.id]: 1 } });
    expect(localStorage.getItem('arcade-gp-finishes')).toContain(':1');
    await close();
    await open();
    expect(stored().results).toHaveLength(1);
    expect(root().textContent).toContain('2/16');
  }, 30000);

  it.each([
    ['Escape', (): void => key('Escape')],
    ['a phone\'s way back', (): void => (history.replaceState(null, ''), void window.dispatchEvent(new PopStateEvent('popstate')))]
  ] as const)('takes %s after the flag for a wish to get on, and offers nothing that would undo the race', async (_, go) => {
    vi.spyOn(history, 'back').mockImplementation(() => {});
    await season(newCareer('pro'));
    await out(raceFrom);
    await cross(2);
    await wait(1500);
    go();
    await wait(300);
    expect(button(T.resume)).toBeUndefined();
    expect(button(T.restart)).toBeUndefined();
    expect(button(T.quit)).toBeUndefined();
    expect(root().querySelector('.gp-scene')).not.toBeNull();
    // Counted the once.
    expect(stored().results).toHaveLength(1);
  }, 30000);

  it('keeps the grid that was qualified for through a reload, and races from it', async () => {
    await season(newCareer('pro'));
    await out(T.qualify);
    await cross(1);
    const ids = stored().qualified!.ids;
    expect(ids).toHaveLength(16);
    await close();
    await season(stored());
    const from = fill(T.raceFrom, { n: ids.indexOf(PLAYER.id) + 1 });
    expect(root().textContent).toContain(from);
    await out(from);
    expect(last!.cars.map(c => c.entry.driver.id)).toEqual(ids);
  }, 60000);

  it('asks before a champion of year two starts all over, and says what goes', async () => {
    const champion: Career = { ...newCareer('pro'), titles: 1, year: 1, past: { wins: 11, podiums: 14, poles: 5 } };
    keep(champion);
    await open();
    press(T.newSeason);
    await wait(100);
    expect(root().textContent).toContain(fill(T.replaceCareer, { t: 1, w: 11 }));
    expect(stored().titles).toBe(1);
  }, 30000);

  it('does not talk of a finished season as if it were still on', async () => {
    const done: Career = { ...newCareer('pro'), round: SEASON.length, titles: 2 };
    keep(done);
    await open();
    expect(button(T.seasonEnded)).toBeDefined();
    expect(root().textContent).not.toContain(T.carryOn);
    press(T.newSeason);
    await wait(100);
    expect(root().textContent).not.toContain('17');
    expect(root().textContent).toContain(fill(T.replaceCareer, { t: 2, w: 0 }));
  }, 30000);

  it('asks nothing where there is nothing to lose', async () => {
    keep(newCareer('pro'));
    await open();
    press(T.newSeason);
    await wait(100);
    expect(button(T.yesNew)).toBeUndefined();
  }, 30000);

  it('takes up what another window has saved, instead of putting the season back', async () => {
    await season(newCareer('pro'));
    const on: Career = { ...stored(), round: 8, points: { [PLAYER.id]: 55 } };
    await elsewhere(CAREER, on);
    expect(root().textContent).toContain(fill(T.round, { n: 9, of: 16 }));
    await out(raceFrom);
    expect(stored()).toMatchObject({ round: 8, points: { [PLAYER.id]: 55 } });
  }, 30000);

  it('redraws the title, and keeps the settings of the other window', async () => {
    await open();
    await elsewhere(CAREER, { ...newCareer('pro'), round: 8 });
    expect(root().textContent).toContain('9/16');
    await elsewhere(SETTINGS, { toll: 'none', laps: 10, difficulty: 'ace', line: false });
    press(T.carryOn);
    await wait(200);
    press(raceFrom);
    await wait(200);
    expect(JSON.parse(localStorage.getItem(SETTINGS)!)).toMatchObject({ difficulty: 'ace', line: false, laps: 10 });
  }, 30000);

  it('stops a race that the season has moved on from, and counts it for nothing', async () => {
    await season(newCareer('pro'));
    await out(raceFrom);
    const on: Career = { ...stored(), round: 3, points: { [PLAYER.id]: 20 } };
    await elsewhere(CAREER, on);
    expect(root().textContent).toContain(T.movedOn);
    // It came up by itself, so hands still on the car are let come to rest first.
    await wait(1000);
    press(T.next);
    await wait(300);
    expect(root().textContent).toContain(fill(T.round, { n: 4, of: 16 }));
    expect(stored()).toEqual(on);
  }, 30000);

  /** The same career further down the road, as another window would leave it. */
  const further = (): Career => ({ ...stored(), round: 3, points: { [PLAYER.id]: 20 }, results: [] });

  it('stops a race that the season moved on from while its circuit was being laid', async () => {
    await season(newCareer('pro'));
    last = null;
    press(raceFrom);
    await elsewhere(CAREER, further());
    await wait(8000);
    expect(root().textContent).toContain(T.movedOn);
    expect(stored()).toEqual({ ...stored(), round: 3 });
  }, 30000);

  it('will not race from a grid that the season has left behind', async () => {
    await season(newCareer('pro'));
    await out(T.qualify);
    await cross(1);
    const on = further();
    await elsewhere(CAREER, on);
    await wait(5000);
    last = null;
    press(T.race);
    await wait(8000);
    // The run that was finished may still be ticking over behind the screen; none has been begun.
    expect((last as Session | null)?.phase ?? 'done').toBe('done');
    expect(root().textContent).toContain(fill(T.round, { n: 4, of: 16 }));
    expect(stored()).toEqual(on);
  }, 60000);

  it('goes to the season\'s page, and out to no race, from results that were overtaken on the way home', async () => {
    await season(newCareer('pro'));
    await out(raceFrom);
    await cross(5);
    const on = further();
    await elsewhere(CAREER, on);
    for (let k = 0; k < 20 && !root().querySelector('.gp-btn.main'); k++) {
      key('Enter');
      await wait(2000);
    }
    last = null;
    (root().querySelector('.gp-btn.main') as HTMLButtonElement).click();
    await wait(8000);
    // The run that was finished may still be ticking over behind the screen; none has been begun.
    expect((last as Session | null)?.phase ?? 'done').toBe('done');
    expect(root().textContent).toContain(fill(T.round, { n: 4, of: 16 }));
    expect(stored()).toEqual(on);
  }, 60000);

  it('does not offer a new season from a champion\'s podium that another window has left behind', async () => {
    const won: Career = { ...newCareer('pro'), round: SEASON.length, points: { [PLAYER.id]: 120 } };
    await season(won);
    await wait(1500);
    expect(root().querySelector('.gp-scene')).not.toBeNull();
    const on: Career = { ...newCareer('pro'), titles: 1, year: 1, round: 2 };
    await elsewhere(CAREER, on);
    key('Enter');
    await wait(1000);
    expect(root().textContent).toContain(fill(T.round, { n: 3, of: 16 }));
    expect(stored()).toEqual(on);
  }, 30000);

  it('takes up what another window saves while the finished season is on the page', async () => {
    await season({ ...newCareer('pro'), round: SEASON.length, points: { [PLAYER.id]: 120 } });
    await wait(1500);
    key('Enter');
    await wait(1000);
    expect(root().querySelector('.gp-scene')).toBeNull();
    const on: Career = { ...newCareer('pro'), titles: 1, year: 1, round: 2 };
    await elsewhere(CAREER, on);
    expect(root().textContent).toContain(fill(T.round, { n: 3, of: 16 }));
    expect(stored()).toEqual(on);
  }, 30000);

  it('begins no career by itself when another window wipes the device', async () => {
    await season({ ...newCareer('pro'), round: 4 });
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    await wait(1000);
    expect(localStorage.getItem(CAREER)).toBeNull();
    expect(button(T.newSeason)).toBeDefined();
  }, 30000);

  it('does not try again at a race that the season has left behind', async () => {
    await season(newCareer('pro'));
    await wait(5000);
    // The next circuit asked for is another one, and it does not come.
    await elsewhere(CAREER, { ...stored(), round: 1 });
    seen.broken = true;
    press(raceFrom);
    await wait(8000);
    const again = button(T.tryAgain)!;
    expect(again).toBeDefined();
    const on = further();
    await elsewhere(CAREER, on);
    seen.broken = false;
    last = null;
    again.click();
    await wait(8000);
    expect(root().textContent).toContain(fill(T.round, { n: 4, of: 16 }));
    expect(stored()).toEqual(on);
  }, 30000);

  it('is silent while the picture is lost after the flag, and is heard again with it', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    await season(newCareer('pro'));
    await out(raceFrom);
    await cross(5);
    expect(seen.hushed).toBe(false);
    seen.stage!.lost = true;
    await wait(200);
    expect(seen.hushed).toBe(true);
    seen.stage!.lost = false;
    await wait(200);
    expect(seen.hushed).toBe(false);
  }, 30000);

  it('builds the picture at the level another window chose once the options are left', async () => {
    await season(newCareer('pro'));
    await wait(5000);
    const had = seen.stages;
    await elsewhere(SETTINGS, { toll: 'none', laps: 3, quality: 'low' });
    press(T.back);
    await wait(200);
    press(T.options);
    await wait(200);
    expect(seen.stages).toBe(had);
    press(T.back);
    await wait(3000);
    expect(seen.stages).toBe(had + 1);
  }, 30000);

  it('lays nothing in a tab that has been put to sleep, whatever another window saves', async () => {
    await season(newCareer('pro'));
    await wait(5000);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await wait(120_000);
    const had = seen.stages;
    await elsewhere(CAREER, further());
    await wait(5000);
    expect(seen.stages).toBe(had);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await wait(5000);
    expect(seen.stages).toBe(had + 1);
  }, 30000);

  it('counts nothing into a save that another window has just made, though no news of it has come yet', async () => {
    await season(newCareer('pro'));
    await out(raceFrom);
    const on = further();
    keep(on);
    await cross(1);
    expect(stored()).toEqual(on);
  }, 30000);

  it('takes the question back when what would be lost has changed', async () => {
    keep({ ...newCareer('pro'), round: 4 });
    await open();
    press(T.newSeason);
    await wait(100);
    const on: Career = { ...newCareer('pro'), titles: 1, year: 1, round: 2 };
    await elsewhere(CAREER, on);
    expect(button(T.yesNew)).toBeUndefined();
    press(T.newSeason);
    await wait(100);
    expect(root().textContent).toContain(fill(T.replaceCareer, { t: 1, w: 0 }));
    expect(stored()).toEqual(on);
  }, 30000);

  it('does not hang on a circuit when the career is wiped while it is being laid', async () => {
    await season(newCareer('pro'));
    press(raceFrom);
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    await wait(8000);
    expect(root().textContent).toContain(T.movedOn);
    press(T.next);
    await wait(300);
    expect(button(T.single)).toBeDefined();
    expect(localStorage.getItem(CAREER)).toBeNull();
  }, 30000);

  it('only redraws the page in a tab asleep when another window wins the title', async () => {
    await season(newCareer('pro'));
    await wait(5000);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await wait(120_000);
    await elsewhere(CAREER, { ...newCareer('pro'), round: SEASON.length, points: { [PLAYER.id]: 120 } });
    expect(root().querySelector('.gp-scene')).toBeNull();
    expect(root().textContent).toContain(T.nextYear);
  }, 30000);

  it('gives the title that is won on countback its own ride and podium', async () => {
    const career = newCareer('pro');
    const rival = Object.keys(career.seats).find(id => id !== PLAYER.id)!;
    // Level with the best of them after the last race, and with the win.
    Object.assign(career, { round: SEASON.length - 1, points: { [PLAYER.id]: 90, [rival]: 94 }, wins: {} });
    await season(career);
    await out(raceFrom);
    runner = rival;
    await cross(1);
    await wait(1500);
    key('Enter');
    await wait(500);
    expect(seen.podia[0]).toMatch(/,true\]$/);
  }, 30000);

  it('tells the champion of the season that was won, whatever another window has begun since', async () => {
    const career: Career = { ...newCareer('pro'), round: SEASON.length - 1, points: { [PLAYER.id]: 120 }, wins: { [PLAYER.id]: 7 } };
    await season(career);
    await out(raceFrom);
    await cross(1);
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    await wait(1500);
    key('Enter');
    await wait(500);
    expect(root().querySelector('.gp-crown')?.textContent).toContain(`${T.titles} 1`);
  }, 30000);
});

describe('a player who has stopped for good', () => {
  const race = (): { s: Session; track: ReturnType<typeof buildTrack> } => {
    const track = buildTrack('kyalami');
    const career = newCareer('pro');
    const entries = Object.entries(career.seats).map(([id, team]) => ({ driver: { ...PLAYER, id }, team, player: id === PLAYER.id }));
    return { s: createSession(track, { mode: 'race', laps: 1, entries, difficulty: 'pro', seed: 3 }), track };
  };

  it('is placed where they stand a minute or so after the winner, and not before', () => {
    const { s } = race();
    let won = 0;
    for (let k = 0; k < 120 * 600 && s.phase !== 'done'; k++) {
      tickSession(s, { steer: 0, throttle: 0, brake: 1, boost: false }, 1 / 120);
      won ||= s.cars.some(c => c.finished) ? s.time : 0;
    }
    expect(s.retired).toBe(true);
    expect(s.time - won).toBeGreaterThan(60);
    expect(s.time - won).toBeLessThan(90);
    expect(s.cars[s.player].position).toBe(s.cars.length);
    // And the car stays where it was put down, through the seconds before the results come up.
    const { x, z } = s.cars[s.player];
    for (let k = 0; k < 120 * 3; k++) tickSession(s, { steer: 0, throttle: 0, brake: 1, boost: false }, 1 / 120);
    expect(Math.hypot(s.cars[s.player].x - x, s.cars[s.player].z - z)).toBeLessThan(0.5);
  }, 60000);

  it('is not mistaken for somebody who is only very slow', () => {
    const { s } = race();
    const drive = lineDriver();
    for (let k = 0; k < 120 * 2400 && s.phase !== 'done'; k++) {
      const input = drive(s);
      if (s.cars[s.player].vx > 6) Object.assign(input, { throttle: 0, boost: false, brake: Math.max(input.brake, 0.2) });
      tickSession(s, input, 1 / 120);
    }
    expect(s.cars[s.player].finished).toBeGreaterThan(0);
    expect(s.retired).toBeUndefined();
    // Long after the winner, or this has proved nothing.
    expect(s.cars[s.player].finished - Math.min(...s.cars.filter(c => c.finished).map(c => c.finished))).toBeGreaterThan(120);
  }, 120000);
});

describe('the grid in the save', () => {
  it('is of its own round, and gone with it', () => {
    const c = newCareer('pro');
    c.qualified = { round: 0, ids: [PLAYER.id, ...Object.keys(c.seats).filter(id => id !== PLAYER.id)] };
    expect(qualifiedGrid(c)![0].player).toBe(true);
    expect(qualifiedGrid({ ...c, round: 1 })).toBeNull();
    expect(qualifiedGrid({ ...c, qualified: { round: 0, ids: ['nobody'] } })).toBeNull();
    expect(nextSeason(c).qualified).toBeUndefined();
    recordRound(c, Object.keys(c.seats));
    expect(c.qualified).toBeUndefined();
  });
});
