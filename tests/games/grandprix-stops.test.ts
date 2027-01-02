/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { tyreGrip } from '../../src/games/grandprix/damage';
import { callPit, createSession, tickSession, type Session } from '../../src/games/grandprix/race';
import { drivenGap, newForm, nextPace } from '../../src/games/grandprix/form';
import { bestStops, DEFAULTS, loadSettings, offerStop, saveSettings, type Settings } from '../../src/games/grandprix/records';
import { hub, options, planOf, results } from '../../src/games/grandprix/screens';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { lifeOf, pitPlans, pitRadio, pitWindow, stopPays, type Word } from '../../src/games/grandprix/stops';
import { STRINGS } from '../../src/games/grandprix/strings';
import { buildTrack } from '../../src/games/grandprix/track';
import type { DriveInput } from '../../src/games/grandprix/car';
import { keyboardDriver, lineDriver } from './grandprix-policies';

const KEY = 'arcade-gp-settings';
const T = STRINGS.en;
const LENGTHS = [3, 5, 10];
const teams = entriesOf(newCareer()).map(e => e.team);

describe('the setting for tyre wear and damage', () => {
  beforeEach(() => localStorage.clear());

  it('is on for somebody new, in single races as well, and news to them', () => {
    expect(loadSettings()).toMatchObject({ toll: 'tyres', knowsStops: false });
  });

  it('is not turned on on a device that has been played on', () => {
    for (const old of [{ toll: 'none' }, { laps: 5 }, { damage: false }]) {
      localStorage.setItem(KEY, JSON.stringify(old));
      expect(loadSettings().toll, JSON.stringify(old)).toBe('none');
    }
  });

  it('takes the milder of the two there used to be, so that whoever turned either off is left alone', () => {
    for (const [old, now] of [[{ toll: 'none', seasonToll: 'tyres' }, 'none'], [{ toll: 'damage', seasonToll: 'none' }, 'none'], [{ toll: 'tyres', seasonToll: 'damage' }, 'tyres'], [{ toll: 'damage', seasonToll: 'nonsense' }, 'damage'], [{ damage: true }, 'damage']] as const) {
      localStorage.setItem(KEY, JSON.stringify(old));
      expect(loadSettings().toll, JSON.stringify(old)).toBe(now);
    }
  });

  it('is kept as it is chosen, and asked for again from off', () => {
    localStorage.setItem(KEY, JSON.stringify({ toll: 'none', seasonToll: 'tyres' }));
    for (const toll of ['tyres', 'damage', 'none'] as const) {
      saveSettings({ ...loadSettings(), toll });
      expect(loadSettings().toll).toBe(toll);
    }
  });
});

describe('stops on the screens', () => {
  const RACE = T.raceFrom.split('{')[0];
  const open = (set: Settings): { el: HTMLElement; went: () => number; asked: () => number } => {
    let [went, asked] = [0, 0];
    const go = (): void => {};
    return { el: hub(T, newCareer(), undefined, set, () => false, { named: null, rival: go, change: go, qualify: () => went++, race: () => went++, options: () => asked++, back: go }), went: () => went, asked: () => asked };
  };
  const press = (el: HTMLElement, label: string): void => [...el.querySelectorAll('button')].find(b => b.textContent!.startsWith(label))!.click();
  const line = (set: Settings): string => open(set).el.querySelector('.gp-setup')!.textContent!;

  it('is said with the rest of the race in one line on the season’s page, which leads to where it is changed', () => {
    expect(line({ ...DEFAULTS, toll: 'none' })).toBe('Easy · 3 laps · dry · no wear');
    expect(line({ ...DEFAULTS, toll: 'tyres' })).toBe('Easy · 3 laps · dry · tyres wear');
    expect(line({ ...DEFAULTS, difficulty: 'ace', laps: 10, toll: 'damage' })).toBe('Hard · 10 laps · dry · wear and damage');
    const { el, asked } = open({ ...DEFAULTS });
    expect(el.querySelectorAll('.gp-setup')).toHaveLength(1);
    el.querySelector<HTMLElement>('.gp-setup')!.click();
    expect(asked()).toBe(1);
    const set: Settings = { ...DEFAULTS, toll: 'none' };
    const row = [...options(T, set, () => {}, () => {}).querySelectorAll('.gp-set')].find(r => r.textContent!.startsWith(T.tyreWear))!;
    [...row.querySelectorAll('button')].find(b => b.textContent === T.on)!.click();
    expect(set.toll).toBe('tyres');
  });

  it('gives the news once, until a race has been gone to', () => {
    const set = { ...DEFAULTS };
    expect(open(set).el.textContent).toContain(T.newStops);
    const { el, went } = open(set);
    press(el, RACE);
    expect(went()).toBe(1);
    expect(set.knowsStops).toBe(true);
    expect(open(set).el.textContent).not.toContain(T.newStops);
  });

  it('says on which laps to stop on the grid, and nothing once stops are off', () => {
    expect([3, 5, 10].map(n => planOf(T, 'tyres', n))).toEqual(['Lap 1 or 2', 'Lap 2 or 3', 'Lap 4 to 6']);
    expect(planOf(T, 'none', 3)).toBe('');
    const none: Settings = { ...DEFAULTS, toll: 'none' };
    const off = open(none).el;
    expect(off.textContent).not.toContain(T.newStops);
    press(off, RACE);
    expect(none.knowsStops).toBe(false);
  });
});

describe('the best stops there have been', () => {
  it('are kept for each circuit, and a new best is told from a first go', () => {
    localStorage.clear();
    expect(offerStop('monza', 4.4)).toBeNull();
    expect(bestStops()).toEqual({ monza: 4.4 });
    expect(offerStop('monza', 4.5)).toBeNull();
    expect(offerStop('monza', 4.2)).toBe('ever');
    // The first at another circuit, slower than that, is nothing to tell; to beat it is.
    expect(offerStop('suzuka', 4.6)).toBeNull();
    expect(offerStop('suzuka', 4.3)).toBe('here');
    expect(offerStop('suzuka', 3.9)).toBe('ever');
    expect(bestStops()).toEqual({ monza: 4.2, suzuka: 3.9 });
    localStorage.setItem('arcade-gp-stops', '{"monza":"x","suzuka":-1');
    expect(bestStops()).toEqual({});
  });
  it('stand under the table at the end of a race with stops in it, and only there', () => {
    const c = newCareer();
    const rows = [{ id: 'you', team: c.seats.you, value: '' }];
    const at = (stops: [string, string][]) => results(T, 'monza', rows, null, null, null, [null, [], null], { level: 'rookie', stops }).querySelector('.gp-stops');
    expect(at([])).toBeNull();
    expect(at([[T.bestStop, '3.92 s'], [T.visit, '21.10 s']])!.textContent).toMatch(/3\.92 s.*21\.10 s/);
  });
});

describe('when to stop', () => {
  it('leaves a choice of laps at every length', () => {
    expect(LENGTHS.map(pitWindow)).toEqual([[1, 2], [2, 3], [4, 6]]);
  });

  it('leaves something on the car at the end of the longest stint it asks for, and next to nothing at the end of a race without a stop', () => {
    for (const laps of LENGTHS) {
      const [from, to] = pitWindow(laps)!;
      expect(tyreGrip(1 - Math.max(to, laps - from) / lifeOf(laps))).toBeGreaterThan(0.83);
      expect(tyreGrip(1 - laps / lifeOf(laps))).toBeLessThan(0.7);
    }
    expect(tyreGrip(1)).toBe(1);
    // One lap is not a race to stop in, and its tyres are not done before it is.
    expect(pitWindow(1)).toBeNull();
    expect(tyreGrip(1 - 1 / lifeOf(1))).toBeGreaterThan(0.8);
  });

  it('asks for one stop and not for another after it', () => {
    for (const laps of LENGTHS) {
      const [from, to] = pitWindow(laps)!;
      for (let lap = from; lap <= to; lap++) {
        expect(stopPays(1 - lap / lifeOf(laps), laps - lap, laps)).toBe(true);
        for (let n = lap + 1; n < laps; n++) expect(stopPays(1 - (n - lap) / lifeOf(laps), laps - n, laps), `${laps} laps, in on ${lap}, again on ${n}`).toBe(false);
      }
    }
  });

  it.each(LENGTHS)('spreads the rivals over the laps of a race of %i', laps => {
    const [from, to] = pitWindow(laps)!;
    let odd = 0;
    const front: number[] = [];
    const rest: number[] = [];
    for (let seed = 0; seed < 300; seed++) {
      const plans = pitPlans(teams, laps, seededRng(seed));
      expect(plans).toEqual(pitPlans(teams, laps, seededRng(seed)));
      const on = (lap: number): number => plans.filter(p => p === lap).length;
      for (let lap = 1; lap < laps; lap++) expect(on(lap)).toBeLessThanOrEqual(8);
      // One crew to a team.
      for (let k = 0; k < plans.length; k += 2) if (plans[k] && plans[k] <= to) expect(plans[k + 1]).not.toBe(plans[k]);
      odd += plans.filter(p => !p || p > to).length;
      for (const p of plans) if (p) expect(p).toBeGreaterThanOrEqual(from);
      // With nobody's team-mate beside him on the grid.
      const apart = [...teams.filter((_, k) => k % 2), ...teams.filter((_, k) => !(k % 2))];
      pitPlans(apart, laps, seededRng(seed)).forEach((p, k) => p && (k < 4 ? front : rest).push(p));
    }
    // One or two a race try something else, and the front row leaves it later than those stuck behind it.
    expect(odd / 300).toBeGreaterThan(1);
    expect(odd / 300).toBeLessThan(3);
    const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
    expect(mean(front) - mean(rest)).toBeGreaterThan(0.1);
  });
});

/**
 * Alone, from a rolling start, in at the end of the lap given: the lap times, the race's, how worn the tyres were on the way in,
 * and the least grip there ever was. `late` is somebody ordinary: keys only, so many steps of 1/120 s behind what they see, and
 * no idea of a slide until it is a big one.
 */
function drive(laps: number, stop: number, o: { id?: 'monaco' | 'monza'; wet?: boolean; late?: number } = {}): { time: number; each: number[]; left: number; worst: number } {
  const s = createSession(buildTrack(o.id ?? 'monaco', Boolean(o.wet)), { mode: 'race', laps, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'rookie', seed: 4, toll: 'tyres' });
  s.phase = 'live';
  const me = s.cars[0];
  const bot = lineDriver(o.late ? 0.92 : 0.93, Boolean(o.late));
  const seen: DriveInput[] = Array.from({ length: o.late ?? 0 }, () => ({ steer: 0, throttle: 1, brake: 0, boost: false }));
  const hands = (): DriveInput => {
    if (!o.late || me.pit) return bot(s);
    const { slide, spin } = me;
    me.slide = me.spin = 0;
    const q = bot(s);
    Object.assign(me, { slide, spin });
    seen.push({ ...q, throttle: q.throttle > 0 && Math.abs(Math.atan2(me.vy, Math.max(3, me.vx))) < 0.16 ? 1 : 0, brake: q.brake > 0.1 ? 1 : 0 });
    return seen.shift()!;
  };
  const hz = o.late ? 120 : 60;
  const each: number[] = [];
  let called = false;
  let left = 1;
  let worst = 1;
  for (let k = 0; k < 1500 * hz && !me.finished; k++) {
    if (!called && me.lap + 1 === stop && me.dist % s.track.length > 900) called = callPit(s);
    for (const e of tickSession(s, hands(), 1 / hz)) {
      if (e.type === 'lap') each.push(e.time);
      if (e.type === 'pit' && e.phase === 'in') left = me.health.tyres;
    }
    worst = Math.min(worst, me.hurt.grip);
  }
  expect(me.finished).toBeGreaterThan(0);
  return { time: me.finished, each, left, worst };
}

describe('a stop, driven', () => {
  it.each([[3, false], [5, false], [10, false], [3, true]])('pays in a race of %i laps (wet: %s), by something and not by everything', (laps, wet) => {
    const [from, to] = pitWindow(laps)!;
    const without = drive(laps, 0, { wet });
    const stopped = drive(laps, from, { wet });
    expect(without.time - stopped.time).toBeGreaterThan(2.5);
    expect(without.time / stopped.time).toBeLessThan(1.045);
    // Slower and slower, and never all at once: in three laps the last has to be worth a stop by itself, and in ten no lap is.
    const steps = without.each.slice(1).map((t, k) => t / without.each[k]);
    expect(Math.max(...steps)).toBeLessThan({ 3: 1.23, 5: 1.16, 10: 1.08 }[laps]!);
    // The last of the laps the player is told about is as good as the first, and a lap too soon is worse without being hopeless.
    if (laps === 3) expect(Math.abs(drive(laps, to, { wet }).time - stopped.time)).toBeLessThan(1.5);
    if (laps === 5) {
      const hasty = drive(laps, from - 1);
      expect(hasty.time - stopped.time).toBeGreaterThan(2);
      expect(hasty.time - stopped.time).toBeLessThan(9);
    }
  }, 30000);

  it.each([1, 2])('is in time in ordinary hands too, on lap %i of three', lap => {
    const { left, worst } = drive(3, lap, { id: 'monza', late: 22 });
    if (lap === 2) expect(left).toBeGreaterThan(0.1);
    expect(left).toBeLessThan(0.7);
    expect(worst).toBeGreaterThan(0.75);
  }, 30000);
});

describe('the level of the field, after a race that wanted a stop', () => {
  it('does not wait for whoever will not make one, and still finds a level they can race at', () => {
    // Half a minute behind for want of a stop, or twenty seconds behind with one.
    expect(nextPace('rookie', 0.6, drivenGap(-14, 290, true), 290)).toBeGreaterThan(nextPace('rookie', 0.6, drivenGap(-14, 290, false), 290));
    expect(drivenGap(-14, 290, false)).toBe(-14);
    // Somebody whom a field at .6 beats by ten seconds without a stop, and by a second more for every hundredth above it.
    let pace = newForm().rookie;
    for (let k = 0; k < 30; k++) pace = nextPace('rookie', pace, drivenGap(-10 - (pace - 0.6) * 100, 290, true), 290);
    expect(pace).toBeGreaterThan(0.55);
    expect(pace).toBeLessThan(0.66);
  });
});

describe('the pit wall', () => {
  const LENGTH = 4000;
  /** A lap of a hundred seconds, on paper. */
  const LAP = 100;
  const paper = (cars: string[]): Session => ({
    player: 0, time: 0, clock: Float32Array.from({ length: 101 }, (_, k) => (k * LAP) / 100), track: { length: LENGTH, def: {} },
    cars: cars.map((id, k) => ({ entry: { driver: { id }, player: !k }, lap: 0, dist: 0, position: k + 1, stops: 0, plan: 0, answers: false, pit: null, boxing: false, finished: 0, health: { tyres: 1, parts: {} } }))
  }) as unknown as Session;
  const put = (s: Session, k: number, laps: number): void => void Object.assign(s.cars[k], { dist: laps * LENGTH, lap: Math.floor(laps) });

  /** A whole race of the player's, in at the end of the lap given: everything that is said, with the lap it is said on. `gap` is seconds to the car ahead. */
  const heard = (laps: number, stop: number, gap?: number, position = 1, rival: string | null = null, nursed = false): string[] => {
    const s = Object.assign(paper(gap === undefined ? ['you'] : ['you', 'them']), { nursed });
    const radio = pitRadio(laps);
    const all: string[] = [];
    let since = 0;
    for (let at = 0; at < laps; at += 0.01) {
      put(s, 0, at);
      if (gap !== undefined) put(s, 1, at + gap / LAP);
      s.time = at * LAP;
      s.cars[0].position = position;
      if (stop && at >= stop && since < stop) since = at;
      s.cars[0].pit = stop && at >= stop && at < stop + 0.05 ? ({ phase: 'stop' } as never) : null;
      s.cars[0].health.tyres = Math.max(0, 1 - (at - since) / lifeOf(laps));
      const w = radio(s, rival);
      if (w) all.push(`${w.say} ${Math.floor(at) + 1}`);
    }
    return all;
  };

  it('with a clear road says so on the first and the last good lap, then only while a stop would still pay, and at the end what is left', () => {
    expect(heard(3, 0)).toEqual(['stopEarly 1', 'softNow 2', 'tyresDone 3']);
    expect(heard(5, 0)).toEqual(['stopOrNext 2', 'softNow 3', 'tyresGoing 4', 'tyresDone 5']);
    expect(heard(10, 0)).toEqual(['goodLap 4', 'softNow 6', 'tyresGoing 7', 'tyresGoing 8', 'tyresDone 10']);
  });

  it('offers whoever is stuck behind their rival the way round them, once, on the first lap that is any good', () => {
    expect(heard(3, 0, 0.8, 2, 'them')).toEqual(['undercut 1', 'softNow 2', 'tyresDone 3']);
    expect(heard(5, 0, 0.8, 6, 'them').slice(0, 2)).toEqual(['undercut 2', 'softNow 3']);
    expect(heard(10, 0, 0.8, 6, 'them').slice(0, 2)).toEqual(['undercut 4', 'softNow 6']);
    // Behind anybody else it is no news, and the lit button says it; but not to somebody who has yet to make a stop.
    expect(heard(3, 0, 0.8, 2)).toEqual(['softNow 2', 'tyresDone 3']);
    expect(heard(3, 0, 0.8, 2, null, true)[0]).toBe('undercut 1');
    // Nobody is stuck three seconds behind; down the field there is still no reason to call it a gamble.
    expect(heard(3, 0, 3, 2)[0]).toBe('stopEarly 1');
    expect(heard(3, 0, 3, 9)[0]).toBe('stopOrNext 1');
    // Nor is a road clear with somebody just in front, however lately come upon.
    const s = paper(['you', 'them']);
    const radio = pitRadio(3);
    s.cars[0].position = 2;
    let word: Word | null = null;
    for (let at = 0; at < 0.7 && !word; at += 0.01) {
      put(s, 0, at);
      put(s, 1, at + (at < 0.3 ? 4 : 1) / LAP);
      s.time = at * LAP;
      word = radio(s, null);
    }
    expect(word?.say).toBe('stopOrNext');
  });

  it('says nothing of softs to somebody who has yet to make a stop at all', () => {
    const s = paper(['you']);
    s.nursed = true;
    const radio = pitRadio(3);
    put(s, 0, 1.5);
    expect(radio(s, null)?.say).toBe('stopNow');
  });

  it('has nothing more to say once the stop is made', () => {
    expect(heard(3, 1)).toEqual(['stopEarly 1']);
    expect(heard(5, 3)).toEqual(['stopOrNext 2', 'softNow 3']);
    expect(heard(10, 5)).toEqual(['goodLap 4']);
  });

  it('is quiet while the car is already coming in', () => {
    const s = paper(['you']);
    const radio = pitRadio(3);
    s.cars[0].boxing = true;
    put(s, 0, 0.5);
    expect(radio(s, null)).toBeNull();
    s.cars[0].boxing = false;
    expect(radio(s, null)?.say).toBe('stopEarly');
  });

  /** Puts everybody where they are, those in `lane` at their boxes, and hears what comes of it. */
  const race = (ids: string[], laps = 5) => {
    const s = paper(ids);
    const radio = pitRadio(laps);
    const all: Word[] = [];
    return { s, all, at: (where: number[], lane: number[] = []): void => {
      where.forEach((v, k) => put(s, k, v));
      s.cars.forEach((c, k) => (c.pit = lane.includes(k) ? ({ phase: 'stop' } as never) : null));
      for (let n = 0; n < 3; n++) {
        const w = radio(s, 'foe');
        // What the player is told to do is the matter of the tests above.
        if (w && !w.call) all.push(w);
      }
    } };
  };

  it('tells of the rival coming in, and of whom the stops have got the player past', () => {
    const { all, at } = race(['you', 'foe', 'other']);
    at([1.1, 1.2, 1.3]);
    // In first: behind both, and then past them while they are in.
    at([2.0, 2.1, 2.2], [0]);
    at([2.1, 2.3, 2.4]);
    expect(all).toEqual([]);
    at([3.0, 3.01, 3.3], [1]);
    expect(all).toEqual([{ say: 'foePits', car: 1, tone: '', call: false }]);
    at([3.1, 3.05, 3.35]);
    expect(all.slice(1)).toEqual([{ say: 'cameOut', car: 1, tone: 'good', call: false }]);
    // The other one comes out ahead, and is passed on the road later, which is no work of the stops.
    at([3.2, 3.1, 3.4], [2]);
    at([3.3, 3.2, 3.41]);
    at([3.95, 3.7, 3.9]);
    expect(all).toHaveLength(2);
  });

  it('tells whoever is still out that the rival has gone in, while there is an answer to it', () => {
    const { s, all, at } = race(['you', 'foe'], 3);
    at([0.3, 0.31]);
    s.cars[0].health.tyres = 0.6;
    at([0.99, 1.0], [1]);
    // With this lap all but over there is only the next one to answer on.
    expect(all.map(w => w.say)).toEqual(['foeCoverNext']);
    const now = race(['you', 'foe'], 3);
    now.at([0.8, 0.88]);
    now.s.cars[0].health.tyres = 0.6;
    now.at([0.89, 0.95], [1]);
    expect(now.all.map(w => w.say)).toEqual(['foeCover']);
    const late = race(['you', 'foe'], 3);
    late.at([1.3, 1.31]);
    late.s.cars[0].health.tyres = 0.1;
    late.at([2.01, 2.02], [1]);
    expect(late.all.map(w => w.say)).toEqual(['foePits']);
  });

  it('says so when the rival is coming in because the player did', () => {
    const { s, all, at } = race(['you', 'foe']);
    at([1, 1.02], [0]);
    Object.assign(s.cars[1], { answers: true, plan: 3 });
    at([1.5, 1.6]);
    expect(all).toEqual([]);
    at([2.1, 2.2]);
    at([2.3, 2.4]);
    expect(all.map(w => w.say)).toEqual(['foeAnswers']);
    // Never while the player stands in the box, where it would be kept until it is too old to say.
    const near = race(['you', 'foe']);
    Object.assign(near.s.cars[1], { answers: true, plan: 3 });
    near.at([2.0, 2.05], [0]);
    expect(near.all).toEqual([]);
    near.at([2.05, 2.3]);
    expect(near.all.map(w => w.say)).toEqual(['foeAnswers']);
  });

  it('adds up a field that the stop has got past, once the lane is empty, and names the rival whatever else has been said', () => {
    const { all, at } = race(['you', 'a', 'b', 'c', 'foe']);
    const them = (v: number): number[] => [v, v, v, v];
    at([1.9, ...them(1.95)]);
    at([2.0, ...them(2.05)], [0]);
    at([2.05, ...them(2.9)]);
    at([3.1, ...them(3.05)], [1, 2, 3, 4]);
    for (const left of [[2, 3, 4], [3, 4], [4], []]) at([3.15, ...them(3.1)], left);
    expect(all.map(w => [w.say, w.n])).toEqual([['foePits', undefined], ['cameOut', undefined], ['stopsWon', 3]]);
    // And the other way about: they went first, and the player comes out behind them.
    const late = race(['you', 'a', 'b']);
    late.at([2.0, 1.99, 1.98]);
    late.at([2.05, 2.0, 2.0], [1, 2]);
    late.at([2.5, 2.4, 2.4]);
    late.at([3.0, 2.95, 2.95], [0]);
    late.at([3.05, 3.1, 3.1]);
    expect(late.all.map(w => [w.say, w.n])).toEqual([['stopsLost', 2]]);
    // Two for one is one, and one is told by name.
    const even = race(['you', 'a', 'b', 'c']);
    even.at([2.0, 2.05, 2.06, 1.95]);
    even.at([2.05, 2.1, 2.1, 2.0], [0, 1, 2, 3]);
    even.at([2.5, 2.45, 2.44, 2.55]);
    expect(even.all.map(w => [w.say, w.car])).toEqual([['cameOut', 1]]);
  });
});

describe('a first race of somebody who never hears of the pits', () => {
  /** Laps of a short race at the keys, never lifting for worn tyres, and the place at the end of it. */
  const drive = (nursed: boolean, seed = 1): { laps: number[]; place: number; left: number } => {
    const track = buildTrack('kyalami', false);
    const entries = entriesOf(newCareer());
    entries.splice(11, 0, entries.splice(entries.findIndex(e => e.player), 1)[0]);
    const s = createSession(track, { mode: 'race', laps: 3, entries, difficulty: 'rookie', pace: newForm().rookie, seed: 104736 + (seed - 1) * 7919, toll: 'tyres', nursed });
    const hands = keyboardDriver({ lag: 0.22, tap: 0.11, pace: 0.85, hold: 0.4, seed });
    const me = s.cars[s.player];
    const laps: number[] = [];
    for (let k = 0; k < 120 * 900 && !me.finished; k++) for (const e of tickSession(s, hands(s), 1 / 120)) if (e.type === 'lap' && e.car === s.player) laps.push(e.time);
    return { laps, place: me.position, left: me.health.tyres };
  };
  it('is slower for want of a stop, and still a race to the flag', () => {
    // The middle one of five: whichever car it is, one such race in four has a spin and a long slide in it.
    const races = [1, 2, 3, 4, 5];
    const softs = races.map(n => drive(true, n));
    const hards = races.map(n => drive(false, n));
    const middle = (of: number[]): number => of.sort((a, b) => a - b)[2];
    const last = (r: { laps: number[] }): number => r.laps[2] / r.laps[1];
    for (const r of hards) expect(r.left).toBe(0);
    // On tyres that are gone altogether the last lap is one long slide.
    expect(middle(hards.map(last))).toBeGreaterThan(1.3);
    for (const r of softs) expect(r.left).toBeGreaterThan(0.1);
    expect(middle(softs.map(last))).toBeLessThan(1.24);
    expect(middle(softs.map(r => r.place))).toBeLessThan(middle(hards.map(r => r.place)));
  }, 120000);
});
