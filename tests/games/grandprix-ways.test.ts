/** @vitest-environment jsdom */
/** Where the way on and the way back are on every screen, and what the screens offer next: the grid nobody qualified for, the title, another level, the gaps. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { EDGE } from '../../src/games/grandprix/form';
import { gapsOf } from '../../src/games/grandprix/gaps';
import { RIVAL_PACE, createSession, tickSession, wonBy, type Session } from '../../src/games/grandprix/race';
import { DEFAULTS, loadRungs, loadSettings, saveRungs, saveSettings } from '../../src/games/grandprix/records';
import { climb, freshRungs, signOf, type Sign } from '../../src/games/grandprix/rungs';
import * as screens from '../../src/games/grandprix/screens';
import { clinches, entriesOf, fightOf, gridOf, newCareer, recordRound, rivalChoices, startOf, type Career } from '../../src/games/grandprix/season';
import { STRINGS } from '../../src/games/grandprix/strings';
import { buildTrack } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
/** What a circuit that is being laid waits for, where a test wants to look at that. */
const laying = vi.hoisted(() => ({ until: null as Promise<void> | null }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    return {
      gone: false, busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: {} })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: async () => laying.until ?? undefined, recast: async () => {}, resize: nothing, frame: nothing, strike: nothing, studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing }), leave: nothing, cut: nothing, film: nothing, podium: (cars: unknown) => cars, show: (cars: unknown) => cars, dispose: nothing
    };
  }
}));

const T = STRINGS.en;
const go = (): void => {};
/** A round with the player in this place. */
const round = (c: Career, place: number): void => {
  const order = entriesOf(c).map(e => e.driver.id).filter(id => id !== 'you');
  order.splice(place - 1, 0, 'you');
  recordRound(c, order);
};
const hubGo = { named: null, rival: go, change: go, qualify: go, race: go, drill: go, options: go, back: go };

describe('the grid of a race nobody qualified for', () => {
  it('has a newcomer in the middle, and then where they finished last, but never in the first five', () => {
    const c = newCareer();
    expect(startOf(c)).toBe(12);
    for (const [place, start] of [[1, 6], [5, 6], [6, 6], [9, 9], [16, 16]]) {
      round(c, place);
      expect(startOf(c), `after P${place}`).toBe(start);
      const grid = gridOf(c);
      expect(grid).toHaveLength(16);
      expect(grid.findIndex(e => e.player) + 1).toBe(start);
      expect(new Set(grid.map(e => e.driver.id)).size).toBe(16);
      // By what they have in them that day, and the same however often it is asked.
      expect(gridOf(c)).toEqual(grid);
    }
  });
});

describe('the championship in a line', () => {
  it('is measured against the next above, or against the second by whoever leads', () => {
    const c = newCareer();
    round(c, 2);
    expect(fightOf(c)).toMatchObject({ place: 2, points: 6, by: -4 });
    round(c, 1);
    round(c, 1);
    expect(fightOf(c)).toMatchObject({ place: 1, points: 26 });
    expect(fightOf(c).by).toBe(26 - Math.max(...Object.entries(c.points).filter(([id]) => id !== 'you').map(([, p]) => p)));
  });
  it('says that a win would settle it exactly when it would, and that it is settled when it is', () => {
    const c = newCareer();
    const said: (string | null)[] = [];
    for (let k = 0; k < SEASON.length; k++) {
      said.push(clinches(c));
      if (said[k] === 'win') {
        const won = structuredClone(c);
        round(won, 1);
        expect(clinches(won)).toBe('done');
      }
      round(c, 1);
    }
    expect(said[0]).toBeNull();
    expect(said.filter(q => q === 'win')).toHaveLength(1);
    expect(said.at(-1)).toBe('done');
    // Level on points is no title yet.
    const tied = { ...newCareer(), round: SEASON.length - 1, points: { you: 20, [rivalChoices(c)[0]]: 10 } };
    expect(clinches(tied)).not.toBe('done');
  });
});

describe('the offer of other rivals', () => {
  const run = (level: 'rookie' | 'pro' | 'ace', signs: Sign[], from = freshRungs(level)) => {
    let rungs = from;
    const offers = signs.map(sign => {
      const r = climb(rungs, level, sign);
      rungs = r.rungs;
      return r.offer;
    });
    return { offers, rungs };
  };
  it('comes after two easy wins in three, and after three in eight further up', () => {
    const at = (level: 'rookie' | 'pro', place: number, by: number, raised = false, best = false): Sign => signOf(level, place, 16, by, raised, best);
    expect(at('pro', 1, 5.1)).toBe('won');
    expect(at('pro', 1, 5)).toBe('');
    expect(at('pro', 16, 40)).toBe('last');
    // From rivals who were made quicker long ago to keep it close, any win counts; and on easy a podium does for whoever has the best car already.
    expect([at('pro', 1, 0.3, true), at('pro', 2, 0.3, true)]).toEqual(['won', '']);
    expect([at('rookie', 3, 2, false, true), at('rookie', 4, 2, false, true), at('rookie', 3, 2), at('pro', 3, 2, false, true)]).toEqual(['won', '', '', '']);
    expect(run('rookie', ['won', '', 'won']).offers).toEqual([null, null, 'pro']);
    expect(run('rookie', ['won', '', '', 'won']).offers).toEqual([null, null, null, null]);
    expect(run('pro', ['won', 'won', '', 'won']).offers).toEqual([null, null, null, 'ace']);
    expect(run('pro', ['won', '', '', '', 'won', '', '', 'won']).offers.at(-1)).toBe('ace');
    expect(run('pro', ['won', '', '', '', 'won', '', '', '', 'won']).offers.at(-1)).toBeNull();
    expect(run('ace', ['won', 'won', 'won', 'won']).offers).toEqual([null, null, null, null]);
  });
  it('is not made again to somebody who left it, before three more in a row', () => {
    const left = run('rookie', ['won', 'won']).rungs;
    expect(run('rookie', ['won', 'won', 'won'], left).offers).toEqual([null, null, 'pro']);
    expect(run('rookie', ['won', 'won', '', 'won'], left).offers).toEqual([null, null, null, null]);
  });
  it('is the other way about for whoever is at the very back twice in three races, except on the easiest', () => {
    expect([14, 15, 16].map(n => signOf('pro', n, 16, 40, false, false))).toEqual(['', 'last', 'last']);
    expect(run('pro', ['last', 'last']).offers).toEqual([null, 'rookie']);
    expect(run('ace', ['last', '', 'last']).offers).toEqual([null, null, 'pro']);
    expect(run('pro', ['last', '', '', 'last']).offers).toEqual([null, null, null, null]);
    // Asked once and left alone, it takes three on end.
    expect(run('pro', ['last', 'last', 'last'], run('pro', ['last', 'last']).rungs).offers).toEqual([null, null, 'rookie']);
    expect(run('rookie', ['last', 'last', 'last', 'last']).offers).toEqual([null, null, null, null]);
  });
  it('counts one level at a time, on the device, and takes nothing it cannot read', () => {
    localStorage.clear();
    saveRungs({ level: 'rookie', signs: ['won'], asked: false });
    expect(loadRungs('rookie').signs).toEqual(['won']);
    expect(loadRungs('pro')).toEqual(freshRungs('pro'));
    saveRungs({ level: 'pro', signs: ['won', '', '', '', 'won', '', ''], asked: false });
    expect(climb(loadRungs('pro'), 'pro', 'won').offer).toBe('ace');
    saveRungs({ level: 'rookie', signs: ['won'], asked: false });
    expect(climb(loadRungs('rookie'), 'pro', 'won').offer).toBeNull();
    localStorage.setItem('arcade-gp-rungs', '{"level":"rookie","signs":["won","x",3]}');
    expect(loadRungs('rookie')).toEqual({ level: 'rookie', signs: ['won'], asked: false });
  });
  it('is a card with one press to it in the results, and there only when there is one', () => {
    let took = 0;
    const page = (offer: screens.After['offer']): HTMLElement => screens.results(T, 'monza', [{ id: 'you', team: 'faenza', value: '' }], null, null, null, [null, [], null], { level: 'rookie', offer });
    expect(page(null).querySelector('.gp-offer')).toBeNull();
    const card = page({ to: 'pro', go: () => took++ }).querySelector('.gp-offer')!;
    expect(card.textContent).toContain('Medium');
    card.querySelector('button')!.click();
    expect(took).toBe(1);
  });
  it('is a card for help in the rain as well, with a word for it in every language', () => {
    for (const T of Object.values(STRINGS)) {
      let took = 0;
      const page = (rain: screens.After['rain']): HTMLElement => screens.results(T, 'monza', [{ id: 'you', team: 'faenza', value: '' }], null, null, null, [null, [], null], { level: 'rookie', rain });
      expect(page(null).querySelector('.gp-offer')).toBeNull();
      const card = page(() => took++).querySelector('.gp-offer')!;
      expect(card.textContent).toContain(T.rainHard);
      card.querySelector('button')!.click();
      expect(took).toBe(1);
    }
  });
});

describe('the gaps in the results', () => {
  it('grow down the order and are not all the same for those still out when the player is home', () => {
    let out = 0;
    for (const seed of [11, 5000, 90000]) {
      // Rivals slow enough for this driver to be one of the first two, whose gap is known from elsewhere as well.
      const s: Session = createSession(buildTrack('kyalami'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', pace: 0.68, seed });
      const drive = lineDriver(1);
      while (s.phase !== 'done' && s.time < 700) tickSession(s, drive(s), 1 / 120);
      const gaps = gapsOf(s);
      expect(gaps).toHaveLength(16);
      expect(gaps[0]).toMatchObject({ laps: 0, seconds: 0 });
      expect(Math.abs(gaps[1].seconds - Math.abs(wonBy(s)))).toBeLessThan(3);
      const same = gaps.filter(g => !g.laps);
      out += s.cars.filter(c => !c.finished).length;
      for (let k = 1; k < same.length; k++) expect(same[k].seconds, `${seed}: ${k + 1}`).toBeGreaterThanOrEqual(same[k - 1].seconds);
      expect(new Set(same.map(g => g.seconds.toFixed(1))).size).toBeGreaterThanOrEqual(same.length - 2);
    }
    // Or it proves nothing about those.
    expect(out).toBeGreaterThan(10);
  }, 60000);
});

describe('the foot of a screen', () => {
  const shelf = { best: {}, finish: {}, stops: {}, won: {}, rain: () => 0, times: null };
  const all = (): Record<string, HTMLElement> => {
    const c = newCareer();
    const set = loadSettings();
    const rows = [{ id: 'you', team: 'faenza' as const, value: '' }];
    return {
      title: screens.title(T, null, 'rookie', { won: 0, medals: 0 }, { season: go, fresh: go, single: go, trial: go, options: go, how: go }),
      hub: screens.hub(T, c, undefined, set, () => false, hubGo),
      circuits: screens.circuits(T, 'x', { ...shelf, race: { set, options: go, drill: go } }, 'monza', go, go, go),
      trial: screens.circuits(T, 'x', shelf, 'monza', go, go, go),
      grid: screens.grid(T, 'monza', rows, null, 0, go, go),
      results: screens.results(T, 'monza', rows, null, null, null, [screens.button('a', go, 'back'), [], screens.button('b', go, 'main')], { level: 'rookie' }),
      end: screens.seasonEnd(T, c, 'rookie', go, go),
      how: screens.howTo(T, 'touch', go, { label: 'x', go, drill: go }),
      pause: screens.pause(T, '', true, go, go, go, go, go),
      held: screens.options(T, set, go, go, go)
    };
  };
  it('has the way on last of all in it and the way back first, so that both are always in one place', () => {
    for (const [name, el] of Object.entries(all())) {
      const rows = el.querySelectorAll('.gp-row');
      expect(rows, name).toHaveLength(1);
      const kids = [...rows[0].children];
      expect(kids.at(-1)!.matches('.main.way'), name).toBe(true);
      expect(el.querySelectorAll('.gp-btn.main'), name).toHaveLength(1);
      const back = el.querySelector('.back');
      if (back) expect(back, name).toBe(kids[0]);
      // Nothing comes after it in the panel.
      expect(rows[0].nextElementSibling, name).toBeNull();
    }
  });
});

describe('the season’s page', () => {
  it('has the nearest rival named already, with what there is to win, and lets go of them at a press', () => {
    const c = newCareer();
    const near = rivalChoices(c)[0];
    let named: string | null = near;
    const el = screens.hub(T, c, undefined, loadSettings(), () => false, { ...hubGo, named: near, rival: r => (named = r) });
    const lit = el.querySelectorAll<HTMLElement>('.gp-rivals .on');
    expect(lit).toHaveLength(1);
    expect(el.querySelector('.gp-prize')!.textContent).toMatch(/Go two races up on .* is yours/);
    // The others wait until they are asked for.
    const shown = (): HTMLElement[] => [...el.querySelectorAll<HTMLElement>('.gp-rivals .gp-card')].filter(q => !q.hidden);
    const change = el.querySelector<HTMLElement>('.gp-change')!;
    expect(shown()).toHaveLength(1);
    change.click();
    expect(shown().length).toBeGreaterThan(1);
    // With them all up there is nothing left for the control to bring.
    expect(change.hidden).toBe(true);
    shown()[1].click();
    expect(named).not.toBe(near);
    expect(shown().map(q => q.classList.contains('on'))).toEqual([true]);
    // A press on the one shown brings them up as well, and a second press on the one named lets them go.
    shown()[0].click();
    el.querySelector<HTMLElement>('.gp-rivals .on')!.click();
    expect(named).toBeNull();
    // With nobody named they are all there to choose from, and the heading asks for one.
    expect(shown().length).toBeGreaterThan(1);
    expect(change.hidden).toBe(true);
    expect(el.querySelector('.gp-pick h3')!.textContent).toBe(T.rivalPick);
    expect(el.querySelector('.gp-prize')!.textContent).toBe(T.noRival);
  });
  it('says what a change of level means once the season is on', () => {
    const c = newCareer();
    const at = (): string => screens.hub(T, c, undefined, { ...DEFAULTS, difficulty: 'pro' }, () => false, hubGo).textContent!;
    const said = T.fromHere.replace('{level}', 'Medium');
    expect(at()).not.toContain(said);
    round(c, 1);
    expect(at()).toContain(said);
  });
});

describe('the camera there was', () => {
  it('is read as the nearest of the two there are', () => {
    for (const [was, now] of [['low', 'chase'], ['pod', 'cockpit'], ['chase', 'chase'], ['cockpit', 'cockpit'], ['nose', 'chase']]) {
      localStorage.setItem('arcade-gp-settings', JSON.stringify({ view: was }));
      expect(loadSettings().view, was).toBe(now);
    }
    localStorage.clear();
  });
});

describe('the options', () => {
  it('put what counts at once first while a race is on hold, with the way back to it', () => {
    const heads = (el: HTMLElement): string[] => [...el.querySelectorAll('.gp-group h3')].map(h => h.firstChild!.textContent!);
    expect(heads(screens.options(T, loadSettings(), go, go))).toEqual([T.race, T.groupHelp, T.groupLook]);
    const held = screens.options(T, loadSettings(), go, go, go);
    expect(heads(held)).toEqual([T.groupHelp, T.groupLook, T.race]);
    expect(held.querySelector('.way')!.textContent).toBe(T.resume);
  });
  it('remember the car and the circuit of the last single race', () => {
    localStorage.clear();
    saveSettings({ ...loadSettings(), car: 'emerald', circuit: 'spa' });
    expect(loadSettings()).toMatchObject({ car: 'emerald', circuit: 'spa' });
    localStorage.setItem('arcade-gp-settings', '{"car":"x","circuit":"nowhere"}');
    expect(loadSettings()).toMatchObject({ car: DEFAULTS.car, circuit: DEFAULTS.circuit });
  });
});

describe('from one race to the next', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });
  const played = async (prepare: (c: Career) => void, open: string, winner: boolean, home = (s: Session, k: number): number => (k === s.player ? (winner ? 1 : 104.5) : 100 + k)): Promise<{ root: HTMLElement; ids: string[]; grids: number[]; press: (q: string) => Promise<void> }> => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    const c = newCareer();
    prepare(c);
    localStorage.setItem('arcade-gp-career', JSON.stringify(c));
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ weather: 'dry', starts: 3, stops: 1, knowsStops: true }));
    document.body.innerHTML = '<div id="gp"></div>';
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    const ids: string[] = [];
    const grids: number[] = [];
    let last: Session | null = null;
    initGrandPrix(document.querySelector('#gp')!, T, s => {
      if (s !== last) {
        last = s;
        ids.push(s.track.id);
        grids.push(s.player + 1);
      }
      if (s.time > 1) {
        s.phase = 'done';
        s.cars.forEach((q, k) => Object.assign(q, { finished: home(s, k), lap: s.laps }));
      }
      return { steer: 0, throttle: 1, brake: 0, boost: false };
    });
    const root = document.querySelector<HTMLElement>('#gp')!;
    const press = async (q: string): Promise<void> => {
      root.querySelector<HTMLElement>(q)!.click();
      await vi.advanceTimersByTimeAsync(400);
    };
    await vi.advanceTimersByTimeAsync(800);
    await press(open);
    return { root, ids, grids, press };
  };
  const after = async (root: HTMLElement): Promise<void> => {
    for (let k = 0; k < 90 && !root.querySelector('.gp-side'); k++) {
      await vi.advanceTimersByTimeAsync(500);
      root.querySelector<HTMLElement>('.gp-scene')?.click();
    }
    expect(root.querySelector('.gp-side')).not.toBeNull();
    // For hands that were still driving a moment ago.
    await vi.advanceTimersByTimeAsync(2000);
  };
  const end = (): void => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  };
  const names = (id: CircuitId): number => SEASON.indexOf(id);

  it('is one press after a win, to the circuit after it, and the same one again after less', async () => {
    for (const won of [true, false]) {
      const { root, ids, press } = await played(go, '.gp-menu .gp-btn:nth-child(2)', won);
      await press('.gp-row .way');
      await after(root);
      await press('.gp-row .way');
      await vi.advanceTimersByTimeAsync(3000);
      const [first, next] = ids.slice(-2).map(id => names(id as CircuitId));
      expect(ids.length).toBeGreaterThanOrEqual(2);
      expect(next).toBe(won ? (first + 1) % SEASON.length : first);
      end();
    }
  }, 60000);

  const key = async (code: string): Promise<void> => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
    await vi.advanceTimersByTimeAsync(50);
    window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true }));
  };
  const choose = (root: HTMLElement, group: string, name: string): void => {
    const row = [...root.querySelectorAll(`.gp-set[aria-label="${group}"] button`)] as HTMLElement[];
    row.find(b => b.textContent === name)!.click();
  };

  it('is a race at the level it was started at, whatever is chosen from the pause', async () => {
    const { root, press } = await played(go, '.gp-menu .gp-btn:nth-child(2)', true);
    await press('.gp-row .way');
    await key('Escape');
    [...root.querySelectorAll<HTMLElement>('.gp-btn')].find(b => b.textContent === T.options)!.click();
    choose(root, T.difficulty, T.pro);
    await press('.gp-row .way');
    await after(root);
    expect(root.querySelector('.gp-head')!.textContent).toContain(`${T.difficulty}: ${T.rookie}`);
    end();
  }, 60000);

  it('waits in the pause while the circuit is laid again for other graphics', async () => {
    const { root, press } = await played(go, '.gp-menu .gp-btn:nth-child(2)', false);
    await press('.gp-row .way');
    await key('Escape');
    [...root.querySelectorAll<HTMLElement>('.gp-btn')].find(b => b.textContent === T.options)!.click();
    choose(root, T.quality, T.low);
    let laid = (): void => {};
    laying.until = new Promise(done => (laid = done));
    await press('.gp-row .way');
    const title = (): string => root.querySelector('h2')?.textContent ?? '';
    expect(title()).toBe(T.paused);
    expect(root.querySelector('.gp-note')!.textContent).toBe(T.building);
    await press('.gp-row .way');
    expect(title()).toBe(T.paused);
    laid();
    laying.until = null;
    await vi.advanceTimersByTimeAsync(100);
    expect(title()).toBe(T.paused);
    expect(root.querySelector('.gp-note')).toBeNull();
    await press('.gp-row .way');
    expect(title()).toBe('');
    end();
  }, 60000);

  it('keeps the grid that was qualified for when somebody goes back to the season’s page', async () => {
    const { root, grids, press } = await played(go, '.gp-row .way', false);
    [...root.querySelectorAll<HTMLElement>('.gp-btn')].find(b => b.textContent === T.qualify)!.click();
    await vi.advanceTimersByTimeAsync(400);
    await after(root);
    const place = [...root.querySelectorAll('.gp-side tr')].findIndex(r => r.classList.contains('me')) + 1;
    expect(place).toBeGreaterThan(0);
    expect(place).not.toBe(12);
    await press('.gp-row .back');
    expect(root.querySelector('.gp-row .way')!.textContent).toContain(T.raceFrom.replace('{n}', String(place)));
    await press('.gp-row .way');
    await vi.advanceTimersByTimeAsync(1000);
    expect(grids.at(-1)).toBe(place);
    end();
  }, 60000);

  it('leaves the rivals at the level they were at when the named one was beaten, however far off the winner was', async () => {
    const level = async (foe: number): Promise<number> => {
      localStorage.clear();
      const { root, press } = await played(go, '.gp-row .way', false, (s, k) => (k === s.player ? 141 : k === s.foe ? foe : 100 + k * (k < 4 ? 1 : 10)));
      await press('.gp-row .way');
      await after(root);
      const { rookie } = JSON.parse(localStorage.getItem('arcade-gp-form-2')!);
      end();
      vi.resetModules();
      return rookie;
    };
    const [won, lost] = [await level(300), await level(101)];
    expect(won).toBe(RIVAL_PACE.rookie);
    expect(lost).toBeLessThan(won);
  }, 60000);

  it('is one press in a season with the duel on, from the place that was just earned', async () => {
    const { root, ids, grids, press } = await played(go, '.gp-row .way', false);
    await press('.gp-row .way');
    await after(root);
    expect(grids.at(-1)).toBe(12);
    // The rival came in five seconds and more behind, and is the quicker for it next time.
    expect(JSON.parse(localStorage.getItem('arcade-gp-career')!).edge).toBeGreaterThan(EDGE);
    await press('.gp-row .way');
    await vi.advanceTimersByTimeAsync(3000);
    expect(ids.slice(-2)).toEqual(SEASON.slice(0, 2));
    expect(grids.at(-1)).toBe(6);
    expect(JSON.parse(localStorage.getItem('arcade-gp-career')!)).toMatchObject({ round: 1, rival: rivalChoices(newCareer())[0] });
    end();
  }, 60000);
});
