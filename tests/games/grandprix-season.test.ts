/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { createHud } from '../../src/games/grandprix/hud';
import { lapClock } from '../../src/games/grandprix/pace';
import { createSession, LAUNCH, revsOf, sectorShares, specFor, tickSession, timeGap, TRACE_STEP, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { profileTime, speedProfile } from '../../src/games/grandprix/car';
import { bestOf, canClimb, canDrop, DEFENCE, entriesOf, gridOf, honours, lifetime, newCareer, nextSeason, parseCareer, recordRound, rivalChoices, standings, startOf, type Career } from '../../src/games/grandprix/season';
import { podiumCard, results, seasonEnd } from '../../src/games/grandprix/screens';
import { STRINGS } from '../../src/games/grandprix/strings';
import { TEAMS } from '../../src/games/grandprix/teams';
import { buildTrack, DS } from '../../src/games/grandprix/track';

const DT = 1 / 120;
const monza = buildTrack('monza');
const finish = (first: string[], c: Career): string[] => [...first, ...Object.keys(c.seats).filter(id => !first.includes(id))];

describe('a duel as the player is told about it', () => {
  const lose = (c: Career, times: number) => {
    c.rival = rivalChoices(c)[0];
    let last;
    const foe = c.rival;
    for (let k = 0; k < times; k++) last = recordRound(c, finish([foe, 'you'], c));
    return last!;
  };
  it('says that it is settled even when the last team has nowhere to send anyone', () => {
    const c = newCareer();
    expect(canDrop(c)).toBe(false);
    expect(lose(c, 1)).toMatchObject({ settled: false, score: -1, seat: null });
    c.duel = 0;
    const foe = c.rival!;
    const end = lose(c, 2);
    expect(end).toMatchObject({ settled: true, score: -2, seat: null });
    expect(c).toMatchObject({ rival: null, duel: 0, seats: { you: 'faenza' } });
    const rows = finish([foe, 'you'], c).map(id => ({ id, team: c.seats[id], value: '' }));
    const said = results(STRINGS.en, 'monza', rows, foe, end, c, [null, [], null], { level: 'rookie' }).querySelector('.gp-duel')!;
    expect(said.textContent).toContain('Faenza keeps you');
    expect(said.querySelectorAll('.theirs')).toHaveLength(2);
  });
  it('claims no more wins than it knows of once the two have traded one', () => {
    const c = newCareer();
    const foe = (c.rival = rivalChoices(c)[0]);
    recordRound(c, finish(['you', foe], c));
    const level = recordRound(c, finish([foe, 'you'], c));
    expect(level).toMatchObject({ settled: false, score: 0 });
    for (const T of Object.values(STRINGS)) {
      const said = results(T, 'monza', finish([foe, 'you'], c).map(id => ({ id, team: c.seats[id], value: '' })), foe, level, c, [null, [], null], { level: 'rookie' }).querySelector('.gp-duel')!;
      expect(said.textContent).toContain(T.duelLevel);
      expect(said.textContent).not.toMatch(/\d/);
    }
  });
  it('names the car that one more win brings', () => {
    const c = newCareer();
    const foe = (c.rival = rivalChoices(c)[0]);
    const round = recordRound(c, finish(['you', foe], c));
    const rows = finish(['you', foe], c).map(id => ({ id, team: c.seats[id], value: '' }));
    expect(results(STRINGS.en, 'monza', rows, foe, round, c, [null, [], null], { level: 'rookie' }).querySelector('.gp-duel')!.textContent).toMatch(/You lead by 1\. Beat .* once more and the Emerald is yours/);
    expect(canClimb(c)).toBe(true);
  });
  it('pays for a seat defended at the top, where there is no better car to win', () => {
    const c = newCareer();
    const best = Object.entries(c.seats).find(([, team]) => TEAMS[team].rank === 1)!;
    c.seats[best[0]] = c.seats.you;
    c.seats.you = best[1];
    expect(canClimb(c)).toBe(false);
    const foe = (c.rival = rivalChoices(c)[0]);
    expect(recordRound(c, finish([], c).filter(id => id !== foe).concat(foe)).bonus).toBe(0);
    const before = c.points.you ?? 0;
    const end = recordRound(c, [...Object.keys(c.seats).filter(id => id !== foe && id !== 'you'), 'you', foe]);
    expect(end).toMatchObject({ settled: true, seat: null, bonus: DEFENCE });
    expect(c.points.you - before).toBe(DEFENCE);
    expect(c.defended).toBe(1);
    expect(c.seats.you).toBe(best[1]);
  });
  it('gives a champion number 1 for a year, and keeps the record of every season', () => {
    let c = newCareer();
    const numbers = (): number[] => entriesOf(c).map(e => e.driver.number);
    const mine = (): number => entriesOf(c).find(e => e.player)!.driver.number;
    expect(mine()).toBe(12);
    recordRound(c, finish(['you'], c));
    c = parseCareer(JSON.stringify(nextSeason(c)))!;
    expect(c.titles).toBe(1);
    expect(mine()).toBe(1);
    expect(new Set(numbers()).size).toBe(16);
    recordRound(c, [...Object.keys(c.seats).filter(id => id !== 'you'), 'you']);
    expect(lifetime(c)).toEqual({ wins: 1, podiums: 1, poles: 0 });
    c = nextSeason(c);
    expect(mine()).toBe(12);
    expect(lifetime(c).wins).toBe(1);
  });
  it('reads a career saved while one driver still went by another id', () => {
    const old = newCareer();
    recordRound(old, finish(['hauser', 'you'], old));
    old.rival = 'hauser';
    const c = parseCareer(JSON.stringify(old).replaceAll('hauser', 'berger'));
    expect(c).toEqual(old);
  });
  it('reads a career saved before poles were counted, and starts each year from none', () => {
    const old = newCareer();
    delete old.poles;
    const c = parseCareer(JSON.stringify(old))!;
    expect(honours(c)).toEqual({ wins: 0, podiums: 0, poles: 0 });
    c.poles = 3;
    recordRound(c, finish(['you'], c));
    expect(honours(c)).toEqual({ wins: 1, podiums: 1, poles: 3 });
    expect(honours(nextSeason(c))).toEqual({ wins: 0, podiums: 0, poles: 0 });
  });
  it('lines the named rival up right in front of a player who has not qualified', () => {
    for (const place of [2, 9, 16]) {
      const c = newCareer();
      const others = Object.keys(c.seats).filter(id => id !== 'you');
      others.splice(place - 1, 0, 'you');
      recordRound(c, others);
      const plain = gridOf(c).map(e => e.driver.id);
      expect(plain.indexOf('you')).toBe(startOf(c) - 1);
      for (const foe of rivalChoices(c)) {
        c.rival = foe;
        const grid = gridOf(c).map(e => e.driver.id);
        expect(new Set(grid).size).toBe(16);
        expect(grid.indexOf('you')).toBe(startOf(c) - 1);
        expect(grid[startOf(c) - 2]).toBe(foe);
        // And nobody else changes places with anybody.
        const rest = (ids: string[]): string[] => ids.filter(id => id !== foe && id !== 'you');
        expect(rest(grid)).toEqual(rest(plain));
      }
    }
  });
  it('puts whoever has done better in front of the others without a point, as championships do', () => {
    const c = newCareer();
    const others = Object.keys(c.seats).filter(id => id !== 'you');
    // Seventh in the last car of all: no points, and better than anybody else without them.
    recordRound(c, [...others.slice(0, 6), 'you', ...others.slice(6)]);
    expect(standings(c)[6].id).toBe('you');
    // Two sevenths beat one, and a sixth would have been a point.
    const other = others[8];
    recordRound(c, [...others.slice(0, 6), other, ...others.slice(6).filter(id => id !== other), 'you']);
    expect(standings(c)[6].id).toBe(other);
    recordRound(c, [...others.slice(0, 6), 'you', ...others.slice(6)]);
    expect(standings(c)[6].id).toBe('you');
  });
  it('tells somebody who never won a race what their year came to', () => {
    const c = newCareer();
    expect(bestOf(c)).toBe(0);
    for (let n = 0; n < 2; n++) {
      const foe = rivalChoices(c)[0];
      const from = c.seats.you;
      c.rival = foe;
      const others = Object.keys(c.seats).filter(id => id !== foe && id !== 'you');
      for (let k = 0; k < 2; k++) recordRound(c, [...others.slice(0, 8), 'you', foe, ...others.slice(8)]);
      expect(c.seats.you).not.toBe(from);
    }
    c.rival = rivalChoices(c)[0];
    recordRound(c, finish([c.rival, 'you'], c));
    recordRound(c, finish([c.rival, 'you'], c));
    expect(c.settled).toEqual([2, 1]);
    const kept = parseCareer(JSON.stringify(c))!;
    const said = seasonEnd(STRINGS.en, kept, 'pro', () => {}, () => {}).textContent!;
    expect(said).toContain('P2');
    expect(said).toContain('2\u20131');
    expect(said).toContain(`${TEAMS.faenza.name} \u2192 ${TEAMS[c.seats.you].name}`);
    const next = nextSeason(c);
    expect(next.settled).toBeUndefined();
    expect(next.began).toBe(c.seats.you);
    // One from before this was counted has nothing to say of it.
    expect(seasonEnd(STRINGS.en, { ...newCareer(), began: undefined }, 'pro', () => {}, () => {}).querySelector('.gp-moved')).toBeNull();
  });
  it('counts no duels for a season that was half over before they were counted', () => {
    const c: Career = newCareer();
    const duel = (): void => {
      c.rival = rivalChoices(c)[0];
      for (let k = 0; k < 2; k++) recordRound(c, finish(['you', c.rival!], c));
    };
    duel();
    expect(c.settled).toEqual([1, 0]);
    // As it was saved before: nothing of the first duel, which would be missing from the count for good.
    delete c.settled;
    delete c.began;
    duel();
    expect(c.settled).toBeUndefined();
    // One that had not begun yet counts like any other.
    const early = newCareer();
    delete early.began;
    early.rival = rivalChoices(early)[0];
    for (let k = 0; k < 2; k++) recordRound(early, finish(['you', early.rival!], early));
    expect(early.settled).toEqual([1, 0]);
  });
  it('puts the winner between the other two', () => {
    const first = [{ id: 'serra', team: 'albion' as const }, { id: 'you', team: 'faenza' as const }, { id: 'keller', team: 'verdant' as const }];
    const card = podiumCard(STRINGS.en, 'monza', first, 'keys');
    expect([...card.querySelectorAll('li strong')].map(q => q.textContent)).toEqual(['You', 'Caio Valente', 'Mats Keller']);
  });
});

describe('the start', () => {
  const start = (gas: (s: Session) => number): { grade: string; boost: number } => {
    const s = createSession(monza, { mode: 'race', laps: 3, entries: entriesOf(newCareer()).slice(-4), difficulty: 'rookie', seed: 3 });
    const events: RaceEvent[] = [];
    const before = s.cars[s.player].boost;
    for (let k = 0; k < 3000 && s.phase === 'grid'; k++) events.push(...tickSession(s, { steer: 0, throttle: gas(s), brake: 0, boost: false }, DT));
    const e = events.find(q => q.type === 'launch') as { grade: string };
    return { grade: e.grade, boost: s.cars[s.player].boost - before };
  };
  it('rewards revs held in the band, with a key as well as a pedal', () => {
    // A key knows all or nothing, so it is tapped.
    const key = start(s => (revsOf(s.cars[s.player]) < 0.68 ? 1 : 0));
    expect(key.grade).toBe('perfect');
    expect(key.boost).toBeCloseTo(0.25, 2);
    expect(start(() => (LAUNCH[0] + LAUNCH[1]) / 2).grade).toBe('perfect');
  });
  it('gives nothing for sleeping or for flooring it', () => {
    expect(start(() => 0)).toEqual({ grade: 'slow', boost: 0 });
    expect(start(() => 1)).toEqual({ grade: 'wild', boost: 0 });
  });
});

describe('the lap against the clock', () => {
  it('knows when the best lap came by any point', () => {
    // A lap at an even fifty metres a second.
    const trace: number[] = [];
    for (let t = 0; t * 50 < monza.length; t += TRACE_STEP) {
      const i = Math.min(monza.n - 1, Math.round((t * 50) / DS));
      trace.push(monza.x[i], monza.y[i], monza.z[i], 0);
    }
    const at = lapClock(monza, trace);
    for (const s of [100, 1500, 4000, monza.length - 100]) expect(Math.abs(at(s) - s / 50)).toBeLessThan(0.15);
  });
  it('does not count ground twice when a spin rolled the car back over it', () => {
    const trace: number[] = [];
    for (const s of [0, 10, 20, 30, 40, 30, 20, 30, 40, 50, 60]) {
      const i = s / DS;
      trace.push(monza.x[i], monza.y[i], monza.z[i], 0);
    }
    const at = lapClock(monza, trace);
    expect(at(45)).toBeCloseTo(8.5 * TRACE_STEP, 2);
    expect(at(55)).toBeCloseTo(9.5 * TRACE_STEP, 2);
  });
  it('divides a lap into sectors that add up', () => {
    const v = speedProfile(monza, specFor('albion', false));
    const shares = sectorShares(monza, v);
    expect(shares).toHaveLength(3);
    expect(shares[2]).toBeCloseTo(1, 6);
    expect(shares[0]).toBeGreaterThan(0.2);
    expect(shares[1]).toBeGreaterThan(shares[0]);
    expect(profileTime(monza, v) * shares[0]).toBeGreaterThan(15);
  });
});

describe('the rival on the screen', () => {
  it('is in the table wherever they are running, the short one as well', () => {
    const c = newCareer();
    const s = createSession(monza, { mode: 'race', laps: 3, entries: entriesOf(c), difficulty: 'rookie', seed: 1 });
    const hud = createHud(STRINGS.en);
    const order = [s.player, ...s.cars.map((_, k) => k).filter(k => k !== s.player)];
    const rival = s.cars[order[15]].entry.driver;
    hud.bind(s, rival.id);
    order.forEach((k, n) => {
      s.cars[k].position = n + 1;
      s.cars[k].dist = 2000 - n * 60;
      s.cars[k].vx = 60;
    });
    s.phase = 'live';
    hud.update(s, 1);
    const last = [...hud.el.querySelectorAll('.gp-strip p')].at(-1)!;
    expect(last.textContent).toContain(rival.short);
    expect(last.textContent).toContain(`+${timeGap(s, s.player, order[15]).toFixed(1)}`);
    expect([...hud.el.querySelectorAll('.gp-tower p')].at(-1)!.textContent).toContain(rival.short);
  });
});
