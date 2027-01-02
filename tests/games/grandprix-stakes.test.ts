/** @vitest-environment jsdom */
/** What there is to race for: a rival who is really there, a duel that always comes to something, and a red button that says what the next race is worth. */
import { describe, expect, it } from 'vitest';
import { CIRCUITS, SEASON } from '../../src/games/grandprix/circuits';
import { EDGE, learn, newForm, nextEdge, sane } from '../../src/games/grandprix/form';
import { createSession, POINTS, tickSession, timeGap } from '../../src/games/grandprix/race';
import { DEFAULTS } from '../../src/games/grandprix/records';
import * as screens from '../../src/games/grandprix/screens';
import { decides, DEFENCE, entriesOf, fightOf, gridOf, newCareer, nextSeason, parseCareer, recordRound, rivalChoices, stakeOf, standings, startOf, type Career } from '../../src/games/grandprix/season';
import { pitRadio } from '../../src/games/grandprix/stops';
import { STRINGS } from '../../src/games/grandprix/strings';
import { TEAMS, type TeamId } from '../../src/games/grandprix/teams';
import { createWall } from '../../src/games/grandprix/tell';
import { buildTrack } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

const T = STRINGS.en;
const go = (): void => {};
/** A round with the player in one place and the rest in the order of their cars, but for whoever is put first. */
const round = (c: Career, place: number, first: string[] = []): ReturnType<typeof recordRound> => {
  const order = [...first, ...entriesOf(c).map(e => e.driver.id).filter(id => id !== 'you' && !first.includes(id))];
  order.splice(place - 1, 0, 'you');
  return recordRound(c, order);
};
/** A career on the eve of round `n`, with the player in that car. */
const eve = (n: number, team: TeamId, points: Record<string, number> = {}): Career => {
  const c = newCareer();
  const other = Object.keys(c.seats).find(id => c.seats[id] === team)!;
  [c.seats[other], c.seats.you] = [c.seats.you, team];
  return { ...c, round: n - 1, points };
};
const hub = (c: Career, words = T, named: string | null = null): HTMLElement =>
  screens.hub(words, c, undefined, { ...DEFAULTS }, () => false, { named, rival: go, change: go, qualify: go, race: go, options: go, back: go });

describe('the rival with a name', () => {
  it('comes back harder the further they are left behind, lets go of somebody they beat, and leaves half of it to the next one', () => {
    expect(nextEdge(EDGE, 8, 230)).toBeGreaterThan(EDGE + 0.02);
    expect(nextEdge(EDGE, 1, 230)).toBeLessThanOrEqual(EDGE);
    expect(nextEdge(EDGE, -6, 230)).toBeLessThan(EDGE);
    expect(nextEdge(EDGE, 8, 230)).toBeGreaterThan(nextEdge(EDGE, 3, 230));
    let [up, down] = [EDGE, EDGE];
    for (let k = 0; k < 40; k++) [up, down] = [nextEdge(up, Infinity, 230), nextEdge(down, -Infinity, 230)];
    expect(up).toBeLessThanOrEqual(0.12);
    expect(down).toBe(0);
    expect(nextEdge(0.1, 1.5, 230, true)).toBeCloseTo((EDGE + 0.1) / 2, 6);
  });

  it('is quicker by it and nobody else is, up to what the best of drivers gets out of a car', () => {
    const c = newCareer();
    const t = buildTrack('monza');
    const grips = (foe: string | null, edge: number): Record<string, number> => {
      const s = createSession(t, { mode: 'race', laps: 1, entries: entriesOf(c), difficulty: 'pro', seed: 5, foe, edge });
      return Object.fromEntries(s.cars.filter(q => !q.entry.player).map(q => [q.entry.driver.id, q.profile.reduce((a, v) => a + v, 0)]));
    };
    const foe = rivalChoices(c)[0];
    const [plain, spurred, over] = [grips(foe, 0), grips(foe, 0.05), grips(foe, 5)];
    for (const id of Object.keys(plain)) {
      if (id === foe) expect(spurred[id]).toBeGreaterThan(plain[id] * 1.005);
      else expect(spurred[id]).toBe(plain[id]);
    }
    expect(over[foe]).toBeLessThan(plain[foe] * 1.15);
    expect(grips(null, 0.05)).toEqual(plain);
  });
});

describe('the level of a season', () => {
  it('never falls below where somebody has first won, or a little under the start, further up than easy', () => {
    let f = newForm();
    for (let k = 0; k < 20; k++) f = learn(f, 'pro', -30, 230, false);
    expect(f.pro).toBe(0.7);
    f = learn(f, 'pro', 0.5, 230, true);
    for (let k = 0; k < 20; k++) f = learn(f, 'pro', -30, 230, false);
    // First beaten at their slowest, and so as slow as that again.
    expect(f.pro).toBe(0.7);
    let g = learn(newForm(), 'pro', 4, 230, true);
    expect(g.pro).toBeGreaterThan(newForm().pro);
    for (let k = 0; k < 20; k++) g = learn(g, 'pro', -30, 230, false);
    expect(g.pro).toBe(0.78);
    // A race that was lost for want of a stop is no win, though the rivals are not let off for it either.
    let lost = learn(newForm(), 'pro', 4, 230, false, false);
    expect(lost.won).toBeUndefined();
    for (let k = 0; k < 20; k++) lost = learn(lost, 'pro', -30, 230, false);
    expect(lost.pro).toBe(0.7);
    let e = learn(newForm(), 'rookie', 4, 230, true);
    for (let k = 0; k < 40; k++) e = learn(e, 'rookie', -30, 230, false);
    expect(e.rookie).toBe(0.48);
    // It is kept with the form, and whatever cannot be read is let go.
    expect(sane(JSON.parse(JSON.stringify(g)))).toEqual(g);
    expect(sane({ won: { pro: 'x', ace: 0.9 } })).toEqual({ ...newForm(), won: { ace: 0.9 } });
  });
});

describe('the race that decides', () => {
  it('is the last of the year, whatever the score, and the fifth between two who go on trading wins', () => {
    for (const [duel, place, up] of [[0, 1, true], [0, 16, false], [1, 1, true], [1, 16, false], [-1, 16, false], [-1, 1, true]] as const) {
      const c = eve(16, 'didcot');
      c.rival = rivalChoices(c)[0];
      c.duel = duel;
      const r = round(c, place);
      expect([r.settled, r.seat?.up, r.score, c.rival, c.duel], `${duel} P${place}`).toEqual([true, up, up ? 2 : -2, null, 0]);
    }
    for (const last of [1, 16]) {
      const c = eve(3, 'didcot');
      c.rival = rivalChoices(c)[0];
      expect([1, 16, 1, 16].map(place => round(c, place).settled)).toEqual([false, false, false, false]);
      expect([decides(c), c.duel]).toEqual([true, 0]);
      expect(stakeOf(c)!.what).toBe('seat');
      const r = round(c, last);
      expect([r.settled, r.seat?.up]).toEqual([true, last === 1]);
      // The next one is a new one.
      c.rival = rivalChoices(c)[0];
      expect([decides(c), c.raced]).toEqual([false, 0]);
    }
  });

  it('is announced as that before it and nowhere else, in every language', () => {
    for (const words of Object.values(STRINGS)) {
      const said = (n: number, team: TeamId, rival: boolean): string => {
        const c = eve(n, team);
        const foe = rivalChoices(c)[0];
        if (rival) c.rival = foe;
        return hub(c, words, foe).querySelector(rival ? '.gp-duel p' : '.gp-prize')!.textContent!;
      };
      const start = words.lastDuel.slice(0, words.lastDuel.indexOf('{'));
      for (const rival of [true, false]) for (const team of ['didcot', 'albion'] as const) {
        expect(said(16, team, rival)).toContain(start);
        expect(said(16, team, rival)).toContain(words.lastDuelDown);
        expect(said(15, team, rival)).not.toContain(start);
      }
    }
  });
});

describe('what the next race is worth', () => {
  it('is the largest thing there is: the title, then the seat, then keeping it, then the place above', () => {
    const c = eve(9, 'didcot', { you: 20, serra: 80, hauser: 26 });
    c.rival = 'serra';
    expect(stakeOf(c)).toEqual({ what: 'place', n: 2 });
    c.duel = -1;
    expect(stakeOf(c)).toEqual({ what: 'keep' });
    c.duel = 1;
    expect(stakeOf(c)).toEqual({ what: 'seat', team: c.seats.serra });
    expect(screens.stakeNote(T, c)).toBe(`Win the ${TEAMS[c.seats.serra].name}`);
    const top = eve(9, 'albion', { you: 20 });
    top.rival = rivalChoices(top)[0];
    top.duel = 1;
    expect(stakeOf(top)).toEqual({ what: 'hold', n: DEFENCE });
    const last = eve(16, 'albion', { you: 60, marsden: 58 });
    last.rival = 'marsden';
    expect(stakeOf(last)).toEqual({ what: 'title' });
    // Nothing is made up where there is nothing.
    expect(stakeOf(eve(9, 'didcot', { you: 20, serra: 80, hauser: 40 }))).toBeNull();
    expect(stakeOf(newCareer())).toBeNull();
    // In the last team there is no seat to lose.
    const low = { ...newCareer(), rival: 'serra', duel: -1 };
    expect(stakeOf(low)).toBeNull();
  });

  it('is told by the fight that is still open, and by nobody’s place before the first point', () => {
    const line = (c: Career): string => hub(c).querySelector('.gp-champ')!.textContent!;
    const none = newCareer();
    round(none, 14);
    expect(line(none)).toBe(`${T.standings}${T.firstPoint}`);
    const one = eve(9, 'didcot', { you: 1, serra: 80 });
    expect(['en', 'es', 'cat'].map(l => /\b1 pt\S*/.exec(screens.hub(STRINGS[l as 'en'], one, undefined, { ...DEFAULTS }, () => false, { named: null, rival: go, change: go, qualify: go, race: go, options: go, back: go }).querySelector('.gp-champ span')!.textContent!)![0])).toEqual(['1 pt,', '1 pt,', '1 pt,']);
    // The place above is out of reach with a race to go, and the one behind is not.
    const late = eve(16, 'didcot', { you: 40, serra: 90, hauser: 33 });
    expect(fightOf(late)).toMatchObject({ place: 2, other: 'hauser', by: 7, sure: false });
    expect(line(late)).toContain('7 ahead of Hauser');
    expect(line(eve(16, 'didcot', { you: 40, serra: 90, hauser: 12 }))).toContain('nobody can change that place now');
    expect(fightOf(eve(16, 'didcot', { you: 40, serra: 50, hauser: 33 }))).toMatchObject({ other: 'serra', by: -10 });
  });
  it('is open for as long as the points for defending the best seat can still turn it', () => {
    // A win and the last duel of the year: 13 points, and the leader has nothing.
    const c = { ...eve(16, 'albion', { you: 40, serra: 52 }), rival: 'serra' };
    expect(fightOf(c)).toMatchObject({ other: 'serra', by: -12, sure: false });
    expect(fightOf({ ...c, points: { you: 40, serra: 54 } }).by).not.toBe(-14);
    // Who has yet to win that seat gets nothing for it in the one race left.
    expect(fightOf({ ...eve(16, 'rossa', { you: 40, serra: 52 }), rival: 'serra' }).by).not.toBe(-12);
    // And nobody behind the player is ever paid for it.
    expect(fightOf(eve(16, 'albion', { you: 52, serra: 40 })).sure).toBe(true);
    const order = ['you', ...Object.keys(c.seats).filter(id => id !== 'you' && id !== 'serra'), 'serra'];
    const end = structuredClone(c);
    recordRound(end, order);
    expect(standings(end)[0].id).toBe('you');
  });

  it('is open for exactly as long as it can be won by winning everything, from any car and with a duel as it stands', () => {
    // The season itself says what there is to be had: every race won, every rival the one with the best car, and the leader without a point.
    const most = (from: Career): number => {
      const c = structuredClone(from);
      const before = c.points.you;
      while (c.round < SEASON.length) {
        c.rival ??= rivalChoices(c).filter(id => id !== 'serra').sort((a, b) => TEAMS[c.seats[a]].rank - TEAMS[c.seats[b]].rank)[0];
        recordRound(c, ['you', ...Object.keys(c.seats).filter(id => id !== 'you' && id !== 'serra'), 'serra']);
      }
      return c.points.you - before;
    };
    for (const team of ['albion', 'rossa', 'verdant', 'faenza'] as const) for (const n of [8, 11, 14, 15, 16]) for (const [duel, raced] of [[0, 0], [1, 1], [-1, 1], [0, 4]]) {
      const c = eve(n, team, { you: 200, serra: 0 });
      // The leader is in the last car, so that no duel is with them.
      const last = Object.keys(c.seats).filter(id => id !== 'you' && id !== 'serra').sort((a, b) => TEAMS[c.seats[b]].rank - TEAMS[c.seats[a]].rank)[0];
      [c.seats.serra, c.seats[last]] = [c.seats[last], c.seats.serra];
      c.rival = rivalChoices(c).filter(id => id !== 'serra').sort((a, b) => TEAMS[c.seats[a]].rank - TEAMS[c.seats[b]].rank)[0];
      Object.assign(c, { duel, raced });
      const gain = most(c);
      const by = (gap: number): number => fightOf({ ...c, points: { you: 200, serra: 200 + gap } }).by;
      const which = `${team}, round ${n}, duel ${duel} after ${raced}`;
      expect(by(gain), which).toBe(-gain);
      expect(by(gain + 1), which).not.toBe(-gain - 1);
    }
  });

  it('in the best car is whoever is nearest in the championship, with what they have', () => {
    const c = eve(9, 'albion', { you: 40, serra: 90, hauser: 12, naka: 44, keller: 37, moden: 31 });
    expect(rivalChoices(c)).toEqual(['keller', 'naka', 'moden'].sort((a, b) => Math.abs(c.points[a] - 40) - Math.abs(c.points[b] - 40)));
    const cards = [...hub(c).querySelectorAll('.gp-rivals .gp-card')].map(q => q.textContent!);
    expect(cards[0]).toContain('37 pts');
    // Lower down it is the car that counts.
    expect(hub(eve(9, 'didcot', { you: 40 })).querySelector('.gp-rivals')!.textContent).not.toContain('pts');
  });

  it('after a duel that was close says how close, and after another only who won', () => {
    const c = newCareer();
    const foe = (c.rival = rivalChoices(c)[0]);
    const r = round(c, 3, [foe]);
    const rows = c.results[0].map(id => ({ id, team: c.seats[id], value: '' }));
    const head = (apart: number): string => screens.results(T, 'kyalami', rows, foe, r, c, [null, [], null], { level: 'pro', apart }).querySelector('.gp-duel strong')!.textContent!;
    expect(head(0.42)).toMatch(/^\S+ beat you by 0\.4 s$/);
    expect(head(7)).not.toContain('by');
    expect(head(Infinity)).not.toContain('by');
  });

  it('carries over to the next year: the place on the grid and last year’s result', () => {
    const c = newCareer();
    for (let k = 0; k < SEASON.length; k++) round(c, 9);
    const next = nextSeason(c);
    const place = standings(c).findIndex(s => s.id === 'you') + 1;
    expect(next.last).toEqual([place, c.points.you ?? 0]);
    expect(startOf(next)).toBe(Math.max(6, place));
    expect(hub(next).textContent).toContain(`Last year: P${place}`);
    expect(startOf(newCareer())).toBe(12);
    // A career from before this was kept is still one.
    const old = JSON.parse(JSON.stringify({ ...next, last: undefined, edge: undefined }));
    expect(startOf(parseCareer(JSON.stringify(old))!)).toBe(12);
  });
});

describe('the words', () => {
  it('call a town by the name it has in each language, and every language has the same words', () => {
    expect(['en', 'es', 'cat'].map(l => screens.placeOf(STRINGS[l as 'en'], 'monaco'))).toEqual(['Monaco', 'Mónaco', 'Mònaco']);
    for (const words of Object.values(STRINGS)) {
      expect(Object.keys(words).sort()).toEqual(Object.keys(T).sort());
      for (const id of SEASON) expect(typeof screens.placeOf(words, id)).toBe('string');
      // And what stands for a name in one stands for it in all of them.
      for (const [k, v] of Object.entries(words)) expect((v.match(/\{\w+\}/g) ?? []).sort(), k).toEqual((T[k as keyof typeof T].match(/\{\w+\}/g) ?? []).sort());
    }
    expect(screens.placeOf(T, 'spa')).toBe(CIRCUITS.spa.name);
  });
});

describe('a season as it is driven', () => {
  it('has the rival in it, and the pit wall speaking of a car in the way in one race of three at the most', () => {
    const c = newCareer('pro');
    let form = newForm();
    let [stuck, close, points] = [0, 0, 0];
    const N = 8;
    for (let n = 0; n < N; n++) {
      c.rival ??= rivalChoices(c)[0];
      const s = createSession(buildTrack(SEASON[n]), { mode: 'race', laps: 3, entries: gridOf(c), difficulty: 'pro', pace: form.pro, seed: 1000 + n * 7919, toll: 'tyres', foe: c.rival, edge: c.edge ?? EDGE });
      const [drive, radio, wall] = [lineDriver(0.97), pitRadio(3), createWall()];
      let nearly = false;
      while (s.phase !== 'done' && s.time < 900) {
        tickSession(s, drive(s), 1 / 60);
        if (s.phase !== 'live') continue;
        const w = radio(s, c.rival);
        if (w && wall(w.say) === 'call' && w.say === 'undercut') stuck++;
        if (s.cars[s.player].lap === 2 && Math.abs(timeGap(s, s.player, s.foe)) < 3) nearly = true;
      }
      expect(s.phase).toBe('done');
      const order = s.cars.map((_, k) => k).sort((a, b) => s.cars[a].position - s.cars[b].position);
      const by = s.cars[s.foe].finished - s.cars[s.player].finished;
      if (nearly) close++;
      const r = recordRound(c, order.map(k => s.cars[k].entry.driver.id));
      c.edge = nextEdge(c.edge ?? EDGE, by, s.time, r.settled);
      points += POINTS[order.indexOf(s.player)] ?? 0;
      form = learn(form, 'pro', 0, s.time, true);
    }
    expect(stuck).toBeLessThanOrEqual(Math.floor(N / 3));
    expect(close).toBeGreaterThanOrEqual(3);
    expect(points).toBeGreaterThan(0);
  }, 240000);
});
