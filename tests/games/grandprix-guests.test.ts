import { describe, it, expect } from 'vitest';
import { guestsFor, type Guest } from '../../src/games/grandprix/gl/guests';
import { boxAt, fromLine } from '../../src/games/grandprix/pits';
import { createSession, tickSession, type Racer } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { TEAMS } from '../../src/games/grandprix/teams';
import { buildTrack } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

const t = buildTrack('montmelo');
const boxOf = (c: Racer): number => boxAt(TEAMS[c.entry.team].rank);
const field = (): Racer[] => createSession(t, { mode: 'race', laps: 5, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3 }).cars;
/** A car in the pits, so many metres short of its box. */
const inPits = (c: Racer, phase: 'in' | 'stop' | 'out', short = 0): Racer => {
  c.pit = { phase, left: 2, total: 5, jobs: [], off: 0, late: 0, held: false };
  c.place.s = (boxOf(c) - short + t.length) % t.length;
  return c;
};

describe('the crews of the others', () => {
  const cars = field();
  const me = cars.findIndex(c => c.entry.player);
  const own = cars[me].entry.team;
  // From the first box a car comes to, on down the lane.
  const line = cars.filter(c => c.entry.team !== own).filter((c, k, all) => all.findIndex(o => o.entry.team === c.entry.team) === k).sort((a, b) => boxOf(a) - boxOf(b));
  const nobody: Guest = { team: null, busy: false };

  it('go to those who are next ahead, not to whoever has been passed', () => {
    for (const c of cars) c.pit = null;
    const [a, b, c, d] = line;
    for (const q of [a, b, c, d]) inPits(q, 'stop');
    // Between the first and the second.
    const eye = (boxOf(a) + boxOf(b)) / 2;
    expect(new Set(guestsFor(t, cars, own, eye, [nobody, nobody]))).toEqual(new Set([b.entry.team, c.entry.team]));
    // Moved on, whoever has the one behind us goes ahead, and the other stays where he is.
    const at = [{ team: b.entry.team, busy: true }, { team: c.entry.team, busy: true }];
    expect(guestsFor(t, cars, own, (boxOf(b) + boxOf(c)) / 2 + 1, at)).toEqual([d.entry.team, c.entry.team]);
  });

  it('are not taken away from in front of us but for a car that stands there alone', () => {
    for (const c of cars) c.pit = null;
    const [a, b, c] = line;
    const eye = boxOf(a) - 30;
    const at = [{ team: a.entry.team, busy: true }, { team: b.entry.team, busy: true }];
    inPits(a, 'stop');
    inPits(b, 'out', -60);
    inPits(c, 'in', 40);
    expect(guestsFor(t, cars, own, eye, at)).toEqual([a.entry.team, b.entry.team]);
    inPits(c, 'stop');
    expect(guestsFor(t, cars, own, eye, at)).toEqual([a.entry.team, c.entry.team]);
  });

  it('are at every car the player comes past in a race, wherever he stops', () => {
    let [stops, bare, nearest, most] = [0, 0, 0, 0];
    for (const seed of [101, 55117, 31337, 4242]) {
      // At a pace that keeps the field about this driver, whatever the levels are set to: it is the crews that are in question.
      const s = createSession(t, { mode: 'race', laps: 5, entries: entriesOf(newCareer()), difficulty: 'pro', pace: 0.76, seed, toll: 'damage' });
      const [you, bot] = [s.cars[s.player], lineDriver(0.93)];
      let guests: Guest[] = [nobody, nobody];
      const clear = [0, 0];
      for (let i = 0; i < 60 * 900 && s.phase !== 'done'; i++) {
        if (you.lap === 2 && !you.pit) you.boxing = true;
        tickSession(s, bot(s), 1 / 60);
        const eye = fromLine(t, you.place.s) - 8;
        const next = guestsFor(t, s.cars, you.entry.team, eye, guests);
        // As in `crew.ts`: busy until some seconds after its car has gone.
        guests = next.map((team, k) => {
          const there = s.cars.some(c => c.entry.team === team && c.pit && c.pit.phase !== 'out');
          clear[k] = there ? 3.5 : Math.max(0, clear[k] - 1 / 60);
          return { team, busy: clear[k] > 0 };
        });
        if (!you.pit) continue;
        const near = s.cars.filter(c => c !== you && c.pit?.phase === 'stop' && c.entry.team !== you.entry.team && boxOf(c) - eye > 0 && boxOf(c) - eye < 80).sort((a, b) => boxOf(a) - boxOf(b));
        most = Math.max(most, near.length);
        stops += near.length;
        const alone = near.filter(c => !next.includes(c.entry.team));
        bare += alone.length;
        if (alone.length && alone[0] === near[0]) nearest++;
      }
    }
    // Enough of them, and more than one at a time, for it to have been a question at all.
    expect(stops).toBeGreaterThan(60);
    expect(most).toBeGreaterThan(1);
    expect(nearest).toBe(0);
    expect(bare / stops).toBeLessThan(0.12);
  });
});
