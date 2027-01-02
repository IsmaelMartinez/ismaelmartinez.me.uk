/** @vitest-environment jsdom */
/** What makes another race worth it: nobody has won before the start, before the last lap, or for good. */
import { afterEach, describe, expect, it } from 'vitest';
import { buildTrack } from '../../src/games/grandprix/track';
import { SEASON } from '../../src/games/grandprix/circuits';
import { createSession, rivalLap, RIVAL_PACE, tickSession, type Difficulty, type Entry, type Session } from '../../src/games/grandprix/race';
import { drivenGap, learn, newForm, nextPace, paceAt } from '../../src/games/grandprix/form';
import { canDrop, entriesOf, gridOf, newCareer, nextSeason, qualifiers, recordRound, rivalChoices, singleGrid, type Career } from '../../src/games/grandprix/season';
import { bestFinishes, bestPlaces, offerFinish, offerRace } from '../../src/games/grandprix/records';
import * as screens from '../../src/games/grandprix/screens';
import { STRINGS } from '../../src/games/grandprix/strings';
import { lineDriver } from './grandprix-policies';

afterEach(() => localStorage.clear());
const ids = (g: Entry[]): string[] => g.map(e => e.driver.id);

describe('qualifying', () => {
  it('is no gift to the best hands there are: a pole in four at the most, and a place near the front', () => {
    const c = newCareer('pro');
    c.seats.you = 'tyrone';
    const places = SEASON.slice(0, 12).map((id, round) => {
      c.round = round;
      const t = buildTrack(id);
      const s = createSession(t, { mode: 'quali', laps: 1, entries: entriesOf(c).filter(e => e.player), difficulty: 'pro', pace: 0.86, seed: 1000 + round * 7919 });
      const drive = lineDriver(1, true);
      while (!s.cars[0].bestLap && s.time < 300) tickSession(s, drive(s), 1 / 60);
      return 1 + qualifiers(t, c, 0.86).filter(q => q.time < s.cars[0].bestLap).length;
    });
    expect(places.filter(p => p === 1).length, places.join()).toBeLessThanOrEqual(3);
    expect(places.reduce((a, p) => a + p, 0) / places.length, places.join()).toBeLessThan(9);
  }, 120000);

  it('asks a little more on medium than on easy', () => {
    const t = buildTrack('monza');
    const e = entriesOf(newCareer())[0];
    const lap = (d: 'rookie' | 'pro'): number => rivalLap(t, e, d, () => 0.5, 0.7);
    expect(lap('pro')).toBeLessThan(lap('rookie') * 0.995);
  });
});

describe('who is quick this year', () => {
  it('is not one and the same driver at every round and in every season', () => {
    const fronts: string[][] = [];
    for (let career = 1; career <= 4; career++) {
      let c: Career = { ...newCareer('pro'), luck: career * 7919 };
      for (let year = 0; year < 3; year++) {
        const first = SEASON.map((_, round) => ids(gridOf({ ...c, round })).filter(id => id !== 'you')[0]);
        expect(new Set(first).size).toBeGreaterThanOrEqual(2);
        fronts.push(first);
        c = nextSeason({ ...c, round: 16 });
      }
    }
    const most = fronts.map(f => [...new Set(f)].sort((a, b) => f.filter(x => x === b).length - f.filter(x => x === a).length)[0]);
    expect(new Set(most).size, most.join()).toBeGreaterThanOrEqual(2);
    expect(Math.max(...[...new Set(most)].map(d => most.filter(x => x === d).length)), most.join()).toBeLessThanOrEqual(8);
  });

  it('never has the rival with a name on a bad day', () => {
    const c: Career = { ...newCareer('pro'), luck: 3 };
    c.rival = rivalChoices(c)[0];
    const forms = (rival: string | null): number[] => SEASON.map((_, round) => gridOf({ ...c, rival, round }).find(e => e.driver.id === c.rival)!.form!);
    const [named, plain] = [forms(c.rival), forms(null)];
    named.forEach((f, k) => expect(f).toBeGreaterThanOrEqual(plain[k]));
    expect(Math.min(...named)).toBeGreaterThan(Math.min(...plain) + 0.01);
  });

  it('lines a single race up otherwise the next time, and the same way for another go at it', () => {
    expect(ids(singleGrid('faenza', 0.3))).toEqual(ids(singleGrid('faenza', 0.3)));
    expect(ids(singleGrid('faenza', 0.3))).not.toEqual(ids(singleGrid('faenza', 0.7)));
    const g = singleGrid('rossa', 0.5);
    expect(new Set(ids(g)).size).toBe(16);
    expect(g.findIndex(e => e.player)).toBe(11);
    expect(g[11].team).toBe('rossa');
  });
});

describe('the step from one level to the next', () => {
  it('begins a little above what the one below had come to, for as long as it has not been raced', () => {
    const f = { ...newForm(), rookie: 0.62 };
    expect(paceAt(f, 'pro')).toBe(0.7);
    expect(paceAt({ ...f, rookie: 0.72 }, 'pro')).toBeCloseTo(0.77);
    expect(paceAt({ ...f, rookie: 0.78 }, 'pro')).toBe(RIVAL_PACE.pro);
    expect(paceAt(newForm(), 'pro')).toBe(RIVAL_PACE.pro);
    // What is learnt there starts from where it was raced.
    const g = learn({ ...f, rookie: 0.72 }, 'pro', -8, 230, false);
    expect(g.pro).toBeLessThan(0.77);
    expect(paceAt(g, 'pro')).toBe(g.pro);
  });

  it('goes up at every level, whatever was learnt at which', () => {
    const some = (d: Difficulty): number[] => ({ rookie: [0.48, 0.65, 0.74, 0.82], pro: [0.7, 0.76, 0.81, 0.95], ace: [0.8, 0.86, 0.92, 1.05] })[d];
    for (const rookie of some('rookie')) for (const pro of some('pro')) for (const ace of some('ace')) {
      const f = { ...newForm(), rookie, pro, ace };
      const [low, mid, top] = (['rookie', 'pro', 'ace'] as Difficulty[]).map(d => paceAt(f, d));
      // By enough that it holds in qualifying as well, where medium finds more for one lap than hard.
      expect(mid, JSON.stringify(f)).toBeGreaterThanOrEqual(low + 0.02 - 1e-9);
      expect(top * 1.06, JSON.stringify(f)).toBeGreaterThan(mid * 1.08);
    }
    // Twice last on hard, and medium is what it says: easier.
    let f = newForm();
    for (let k = 0; k < 2; k++) f = learn(f, 'ace', -25, 240, false);
    expect(paceAt(f, 'pro')).toBeCloseTo(f.ace - 0.05);
  });

  it('meets somebody who was nowhere at once, but not once they have won there', () => {
    expect(nextPace('rookie', 0.65, -32, 280, false, false)).toBeLessThan(0.57);
    expect(nextPace('rookie', 0.65, -32, 280, false, true)).toBeCloseTo(0.6);
    expect(nextPace('rookie', 0.65, -19, 280, false, false)).toBeGreaterThan(0.59);
  });

  it('lets hard come within reach of whoever is at the back of it every time, and not of whoever has won there', () => {
    let f = newForm();
    for (let k = 0; k < 20; k++) f = learn(f, 'ace', -25, 240, false);
    expect(f.ace).toBe(0.8);
    // Somebody who won there, and has a bad year after it, still has what they beat.
    f = learn(newForm(), 'ace', 3, 240, false);
    for (let k = 0; k < 20; k++) f = learn(f, 'ace', -25, 240, false);
    expect(f.ace).toBe(0.9);
    f = newForm();
    for (let k = 0; k < 20; k++) f = learn(f, 'pro', -25, 240, false);
    expect(f.pro).toBeLessThan(0.75);
  });

  it('has the rivals answer a win in the best car by a nose, however many laps it had', () => {
    for (const d of ['rookie', 'pro', 'ace'] as Difficulty[]) for (const time of [240, 400, 800]) {
      const was = paceAt(newForm(), d);
      expect(learn(newForm(), d, drivenGap(0.3, time, false, 'albion'), time, false)[d], `${d} ${time}`).toBeGreaterThan(was);
    }
  });

  it('leaves a better car some of what it is worth, and takes a race won by a nose for one that was in hand', () => {
    expect(drivenGap(-4, 240, false, 'albion')).toBeLessThan(drivenGap(-4, 240, false) - 1);
    expect(drivenGap(0.3, 240, false)).toBe(drivenGap(4, 240, false));
    expect(drivenGap(12, 240, false)).toBe(12);
    expect(drivenGap(-4, 240, false)).toBe(-4);
  });
});

describe('a seat that has been won', () => {
  const order = (c: Career, first: string, then: string): string[] => [first, then, ...ids(entriesOf(c)).filter(id => id !== first && id !== then)];
  const settle = (c: Career, up: boolean): void => {
    c.rival = rivalChoices(c)[0];
    const r = c.rival;
    for (let k = 0; k < 2; k++) recordRound(c, up ? order(c, 'you', r) : order(c, r, 'you'));
  };
  it('is not lost again by the very next duel, but by the one after', () => {
    const c = newCareer();
    settle(c, true);
    const seat = c.seats.you;
    expect(seat).not.toBe('faenza');
    expect(canDrop(c)).toBe(false);
    settle(c, false);
    expect(c.seats.you).toBe(seat);
    expect(canDrop(c)).toBe(true);
    settle(c, false);
    expect(c.seats.you).not.toBe(seat);
  });
});

describe('a lead', () => {
  /** A race won from a field too slow for this driver, looked at on every tick. */
  const led = (look: (s: Session, was: number[]) => void): void => {
    const s = createSession(buildTrack('interlagos'), { mode: 'race', laps: 3, entries: singleGrid('tyrone', 0.4), difficulty: 'pro', pace: 0.78, seed: 424242 });
    const drive = lineDriver(1, true);
    while (s.phase !== 'done' && s.time < 500) {
      const was = s.cars.map(c => c.zeal);
      tickSession(s, drive(s), 1 / 60);
      if (s.phase === 'live') look(s, was);
    }
  };
  it('is hunted by the second car alone until the last lap, never past what that car can do, and by nobody in front of the player', () => {
    let most = 0;
    let wrong = 0;
    led((s, was) => {
      const me = s.cars[s.player];
      s.cars.forEach((c, k) => {
        most = Math.max(most, c.zeal);
        if (c.zeal > c.spare + 1e-9) wrong++;
        if (c.zeal > was[k] && (me.position !== 1 || c.position !== 2) && me.lap < s.laps - 1 && Math.abs(c.dist - me.dist) > 3) wrong++;
        if (c.zeal > was[k] && c.dist > me.dist + 3) wrong++;
      });
    });
    expect(most).toBeGreaterThan(0.05);
    expect(wrong).toBe(0);
  }, 60000);
  it('is a race between two cars again from close by', () => {
    let near = 0;
    led((s, was) => {
      const me = s.cars[s.player];
      if (me.lap < s.laps - 1) s.cars.forEach((c, k) => c !== me && me.dist - c.dist > 3 && me.dist - c.dist < 11 && c.zeal > was[k] && near++);
    });
    expect(near).toBe(0);
  }, 60000);
});

describe('what a race leaves behind', () => {
  it('is the best place at each level, and the older ones without one, which nobody wrote down', () => {
    localStorage.setItem('arcade-gp-finishes', '{"monza":1,"spa":7}');
    expect(bestPlaces()).toEqual({});
    offerFinish('monza', 4, 'pro');
    offerFinish('monza', 6, 'pro');
    offerFinish('spa', 2, 'ace');
    expect(bestPlaces()).toEqual({ monza: { pro: 4 }, spa: { ace: 2 } });
    expect(bestFinishes()).toEqual({ monza: 1, spa: 2 });
  });
  it('is the time of the whole race, each kind of race for itself', () => {
    expect(offerRace('monza', false, 3, false, 250)).toBeNull();
    expect(offerRace('monza', false, 3, false, 248.2)).toBeCloseTo(1.8);
    expect(offerRace('monza', false, 3, false, 249)).toBeNull();
    for (const [wet, laps, worn] of [[true, 3, false], [false, 5, false], [false, 3, true]] as const) expect(offerRace('monza', wet, laps, worn, 200)).toBeNull();
    expect(offerRace('monza', false, 3, false, 248)).toBeCloseTo(0.2);
  });
  it('says who was next and by how little, in every language, and not when it was far', () => {
    for (const T of Object.values(STRINGS)) {
      const page = (s: number, better = 0): string => screens.results(T, 'monza', [{ id: 'keller', team: 'emerald', value: '' }, { id: 'you', team: 'faenza', value: '' }], null, null, null, [null, [], null], { level: 'pro', short: { s, name: 'Keller' }, better }).querySelector('.gp-head')!.textContent!;
      expect(page(0.4)).toContain(`0${T.point}4`);
      expect(page(0.4)).toContain('Keller');
      expect(page(31)).not.toContain('Keller');
      // In sight above the table and not under the buttons.
      expect(page(31, 1.8)).toContain(`1${T.point}8`);
    }
  });
});
