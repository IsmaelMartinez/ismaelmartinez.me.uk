/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { tyreGrip } from '../../src/games/grandprix/damage';
import { callPit, createSession, tickSession, type Session } from '../../src/games/grandprix/race';
import { drivenGap, newForm, nextPace } from '../../src/games/grandprix/form';
import { bestStops, DEFAULTS, loadSettings, offerStop, saveSettings, type Settings } from '../../src/games/grandprix/records';
import { hub, options, raceOptions, results } from '../../src/games/grandprix/screens';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { lifeOf, pitPlans, pitRadio, pitWindow, stopPays, type Word } from '../../src/games/grandprix/stops';
import { STRINGS } from '../../src/games/grandprix/strings';
import { buildTrack } from '../../src/games/grandprix/track';
import type { DriveInput } from '../../src/games/grandprix/car';
import { lineDriver } from './grandprix-policies';

const KEY = 'arcade-gp-settings';
const T = STRINGS.en;
const LENGTHS = [3, 5, 10];
const teams = entriesOf(newCareer()).map(e => e.team);

describe('the setting for stops in a season', () => {
  beforeEach(() => localStorage.clear());

  it('is on for somebody new, and off everywhere else', () => {
    expect(loadSettings().seasonToll).toBe('tyres');
    expect(loadSettings().toll).toBe('none');
  });

  it('comes on with settings from before it existed, and damage that was chosen stays', () => {
    for (const old of [{ toll: 'none' }, { toll: 'damage' }, { damage: true }, { damage: false }, { toll: 'tyres', laps: 10 }]) {
      localStorage.setItem(KEY, JSON.stringify(old));
      const now = loadSettings();
      const chose = old.toll === 'damage' || old.damage === true;
      expect(now.seasonToll).toBe(chose ? 'damage' : 'tyres');
      expect(now.toll).toBe('toll' in old ? old.toll : old.damage ? 'damage' : 'none');
      expect(now.knowsStops).toBe(chose || old.toll === 'tyres');
    }
  });

  it('keeps each of the two as it was chosen', () => {
    saveSettings({ ...loadSettings(), seasonToll: 'none', toll: 'damage' });
    expect(loadSettings()).toMatchObject({ seasonToll: 'none', toll: 'damage' });
    localStorage.setItem(KEY, JSON.stringify({ seasonToll: 'nonsense' }));
    expect(loadSettings().seasonToll).toBe('tyres');
  });
});

describe('stops on the screens', () => {
  const open = (set: Settings): { el: HTMLElement; went: () => number } => {
    let went = 0;
    const go = (): void => {};
    return { el: hub(T, newCareer(), undefined, set, () => false, { rival: go, change: go, qualify: () => went++, skip: () => went++, back: go }), went: () => went };
  };
  const press = (el: HTMLElement, label: string): void => [...el.querySelectorAll('button')].find(b => b.textContent!.startsWith(label))!.click();

  it('changes the season on the season’s page and single races on theirs', () => {
    const set = { ...DEFAULTS };
    press(open(set).el, T.tyreWear);
    expect(set).toMatchObject({ seasonToll: 'damage', toll: 'none' });
    press(raceOptions(T, set, () => {}), T.tyreWear);
    expect(set).toMatchObject({ seasonToll: 'damage', toll: 'tyres' });
    press(options(T, set, () => {}, () => {}), T.tollSingle);
    expect(set).toMatchObject({ seasonToll: 'damage', toll: 'damage' });
  });

  it('gives the news once, until a race has been gone to', () => {
    const set = { ...DEFAULTS };
    expect(open(set).el.textContent).toContain(T.newStops);
    const { el, went } = open(set);
    press(el, T.skip);
    expect(went()).toBe(1);
    expect(set.knowsStops).toBe(true);
    expect(open(set).el.textContent).not.toContain(T.newStops);
  });

  it('says on which laps to stop, and nothing once stops are off', () => {
    const set: Settings = { ...DEFAULTS, laps: 3 };
    expect(open(set).el.textContent).toContain('Lap 2');
    expect(open(set).el.textContent).not.toContain('Lap 1');
    expect(open({ ...set, laps: 5 }).el.textContent).toContain('Lap 2 or 3');
    expect(open({ ...set, laps: 10 }).el.textContent).toContain('Lap 4 to 6');
    const none: Settings = { ...set, seasonToll: 'none' };
    const off = open(none).el;
    expect(off.textContent).not.toContain(T.pitPlan + 'Lap');
    expect(off.textContent).not.toContain(T.newStops);
    press(off, T.skip);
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
    const at = (stops: [string, string][]) => results(T, 'monza', rows, null, null, c, [], stops).querySelector('.gp-stops');
    expect(at([])).toBeNull();
    expect(at([[T.bestStop, '3.92 s'], [T.fieldStop, 'Ishida 4.10 s']])!.textContent).toMatch(/3\.92 s.*Ishida 4\.10 s/);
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
    for (let seed = 0; seed < 300; seed++) {
      const plans = pitPlans(teams, laps, seededRng(seed));
      expect(plans).toEqual(pitPlans(teams, laps, seededRng(seed)));
      const on = (lap: number): number => plans.filter(p => p === lap).length;
      for (let lap = 1; lap < laps; lap++) expect(on(lap)).toBeLessThanOrEqual(8);
      for (let k = 0; k < plans.length; k += 2) if (plans[k] >= from && plans[k] <= to) expect(plans[k + 1]).not.toBe(plans[k]);
      odd += plans.filter(p => p < from || p > to).length;
    }
    // One or two a race try something else.
    expect(odd / 300).toBeGreaterThan(1);
    expect(odd / 300).toBeLessThan(4);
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
  /** A race on paper: where everybody is, and who is in the lane. */
  const paper = (cars: { id: string }[]): Session => ({
    player: 0, track: { length: LENGTH },
    cars: cars.map((c, k) => ({ entry: { driver: { id: c.id }, player: !k }, lap: 0, dist: 0, pit: null, boxing: false, finished: 0, health: { tyres: 1, parts: {} } }))
  }) as unknown as Session;
  const put = (s: Session, k: number, laps: number): void => void Object.assign(s.cars[k], { dist: laps * LENGTH, lap: Math.floor(laps) });

  /** A whole race alone, in at the end of the lap given: everything that is said, with the lap it is said on. */
  const heard = (laps: number, stop: number): string[] => {
    const s = paper([{ id: 'you' }]);
    const radio = pitRadio(laps);
    const all: string[] = [];
    let since = 0;
    for (let at = 0; at < laps; at += 0.01) {
      put(s, 0, at);
      if (stop && at >= stop && since < stop) since = at;
      s.cars[0].pit = stop && at >= stop && at < stop + 0.05 ? ({ phase: 'stop' } as never) : null;
      s.cars[0].health.tyres = Math.max(0, 1 - (at - since) / lifeOf(laps));
      const w = radio(s, null);
      if (w) all.push(`${w.say} ${Math.floor(at) + 1}`);
    }
    return all;
  };

  it('says so on the first and the last good lap, then only while a stop would still pay, and at the end what is left', () => {
    expect(heard(3, 0)).toEqual(['stopEarly 1', 'stopNow 2', 'tyresDone 3']);
    expect(heard(5, 0)).toEqual(['stopOrNext 2', 'stopNow 3', 'tyresGoing 4', 'tyresDone 5']);
    expect(heard(10, 0)).toEqual(['goodLap 4', 'stopNow 6', 'tyresGoing 7', 'tyresGoing 8', 'tyresDone 10']);
  });

  it('has nothing more to say once the stop is made', () => {
    expect(heard(3, 1)).toEqual(['stopEarly 1']);
    expect(heard(5, 3)).toEqual(['stopOrNext 2', 'stopNow 3']);
    expect(heard(10, 5)).toEqual(['goodLap 4']);
  });

  it('is quiet while the car is already coming in', () => {
    const s = paper([{ id: 'you' }]);
    const radio = pitRadio(3);
    s.cars[0].boxing = true;
    put(s, 0, 0.5);
    expect(radio(s, null)).toBeNull();
    s.cars[0].boxing = false;
    expect(radio(s, null)?.say).toBe('stopEarly');
  });

  it('tells of the rival coming in, and of whom the stops have got the player past', () => {
    const s = paper([{ id: 'you' }, { id: 'foe' }, { id: 'other' }]);
    const radio = pitRadio(5);
    const all: Word[] = [];
    const at = (me: number, foe: number, other: number, lane: number[] = []): void => {
      [me, foe, other].forEach((v, k) => put(s, k, v));
      s.cars.forEach((c, k) => (c.pit = lane.includes(k) ? ({ phase: 'stop' } as never) : null));
      for (let n = 0; n < 3; n++) {
        const w = radio(s, 'foe');
        if (w) all.push(w);
      }
    };
    at(1.1, 1.2, 1.3);
    // In first: behind both, and then past them while they are in.
    at(2.0, 2.1, 2.2, [0]);
    at(2.1, 2.3, 2.4);
    expect(all).toEqual([]);
    at(3.0, 3.01, 3.3, [1]);
    expect(all).toEqual([{ say: 'foePits', car: 1, tone: '' }]);
    at(3.1, 3.05, 3.35);
    expect(all.slice(1)).toEqual([{ say: 'cameOut', car: 1, tone: 'good' }]);
    // The other one comes out ahead, and is passed on the road later, which is no work of the stops.
    at(3.2, 3.1, 3.4, [2]);
    at(3.3, 3.2, 3.41);
    at(3.95, 3.7, 3.9);
    expect(all).toHaveLength(2);
  });

  it('names one a lap out of a whole field that has been got past, and the rival whatever else has been said', () => {
    const field = ['you', 'a', 'b', 'c', 'foe'].map(id => ({ id }));
    const s = paper(field);
    const radio = pitRadio(5);
    const all: string[] = [];
    const step = (me: number, them: number, lane: number[]): void => {
      field.forEach((_, k) => put(s, k, k ? them : me));
      s.cars.forEach((c, k) => (c.pit = lane.includes(k) ? ({ phase: 'stop' } as never) : null));
      const w = radio(s, 'foe');
      if (w) all.push(`${w.say} ${s.cars[w.car].entry.driver.id}`);
    };
    step(1.9, 1.95, []);
    step(2.0, 2.05, [0]);
    step(2.05, 2.9, []);
    step(3.1, 3.05, [1, 2, 3, 4]);
    for (const left of [[2, 3, 4], [3, 4], [4], []]) step(3.15, 3.1, left);
    expect(all).toEqual(['foePits foe', 'cameOut a', 'cameOut foe']);
  });
});
