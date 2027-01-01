// One career from its first race to its last, for scripts/grandprix/careers.js, which says how to run it. What goes from one race into the
// next is done here in the order in which `settle` and `season` in game.ts do it, so a change there belongs here too.
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { SEASON, type CircuitId } from '../../../src/games/grandprix/circuits';
import { drivenGap, EDGE, holds, learn, newForm, nextEdge, paceAt } from '../../../src/games/grandprix/form';
import { gapsOf } from '../../../src/games/grandprix/gaps';
import { classification, createSession, RIVAL_PACE, tickSession, wonBy, type Difficulty, type SessionOptions } from '../../../src/games/grandprix/race';
import { climb, freshRungs, signOf } from '../../../src/games/grandprix/rungs';
import { circuitOf, entriesOf, fightOf, gridOf, harder, newCareer, nextSeason, qualifiers, recordRound, rivalChoices, seasonOver, singleGrid, type Career } from '../../../src/games/grandprix/season';
import { TEAMS, type TeamId } from '../../../src/games/grandprix/teams';
import { buildTrack } from '../../../src/games/grandprix/track';
import { rains, wetRound } from '../../../src/games/grandprix/weather';
import { seededRng } from '../../../src/games/engine/math';
import { handsOf } from './hands';

export interface Setting {
  hands: string;
  level: Difficulty;
  toll: NonNullable<SessionOptions['toll']>;
  laps: number;
  /** Races to run, sixteen to a season. */
  races: number;
  /** A qualifying lap before every race. */
  quali: boolean;
  /** Races that belong to no season, in this car. */
  single: TeamId | null;
  /** Takes another level whenever it is offered, and goes up with a title. Otherwise the level stays as it was chosen. */
  offers: boolean;
  seed: number;
}
export interface Raced {
  id: CircuitId;
  wet: boolean;
  level: Difficulty;
  /** The rivals' pace in it. */
  pace: number;
  /** How good a car the player had: 1 is the best. */
  rank: number;
  start: number;
  place: number;
  /** The player's place as the leader began the last lap. */
  last: number;
  stops: number;
  /** What came off the player's car, in which lap, and on what: a wall, or the number of another car. Only with damage. */
  broke: string[];
  /** The place in the championship that this race ended. */
  champion?: number;
  /** The level offered after it. */
  offer?: Difficulty;
}

const STEP = 1 / 120;
/** Nobody takes as long as this to get round, so whoever does is stuck. */
const STUCK = 2400;

export function career(o: Setting): Raced[] {
  if (o.single && !(o.single in TEAMS)) throw new Error(`single is one of ${Object.keys(TEAMS).join(', ')}`);
  const rng = seededRng(o.seed * 104729 + 7);
  const luck = (): number => (rng() * 2 ** 32) >>> 0;
  const been = new Map<CircuitId, number>();
  const raced: Raced[] = [];
  let level = o.level;
  let c: Career = { ...newCareer(level), luck: o.seed * 7919 };
  let [form, rungs, nursed] = [newForm(), freshRungs(level), true];
  for (let n = 0; n < o.races; n++) {
    if (seasonOver(c)) {
      c = nextSeason(c);
      if (o.offers && c.crowned) level = harder(level);
    }
    c.difficulty = level;
    // They name any of those there are to choose from.
    const choices = rivalChoices(c);
    if (!o.single) c.rival ??= choices[Math.floor(rng() * choices.length)] ?? null;
    const id = o.single ? SEASON[n % SEASON.length] : circuitOf(c);
    const wet = o.single ? rains(id, rng(), 'auto') : wetRound(c, id, 'auto');
    const track = buildTrack(id, wet);
    const pace = paceAt(form, level);
    const here = been.get(id) ?? 0;
    been.set(id, here + 1);
    const hands = () => handsOf(o.hands, o.seed * 31 + n, n, here);
    const all = { difficulty: level, pace, steady: wet, autoBrake: wet };
    let grid = o.single ? singleGrid(o.single, rng()) : gridOf(c);
    if (o.quali && !o.single) {
      const entries = entriesOf(c).filter(e => e.player);
      const s = createSession(track, { ...all, mode: 'quali', laps: 1, entries, seed: luck() });
      const drive = hands();
      while (!s.cars[0].bestLap && s.time < STUCK) tickSession(s, drive(s), STEP);
      grid = [...qualifiers(track, c, pace), { entry: entries[0], time: s.cars[0].bestLap || Infinity }].sort((a, b) => a.time - b.time).map(q => q.entry);
    }
    const s = createSession(track, { ...all, mode: 'race', laps: o.laps, entries: grid, seed: luck(), toll: o.toll, foe: o.single ? null : c.rival, nursed, edge: o.single ? 0 : c.edge ?? EDGE });
    const drive = hands();
    const me = s.cars[s.player];
    const team = me.entry.team;
    let last = 0;
    const broke: string[] = [];
    while (s.phase !== 'done') {
      const events = tickSession(s, drive(s), STEP);
      const hit = events.find(e => e.type === 'hit');
      for (const e of events) if (e.type === 'broke' && e.car === s.player) broke.push(`${e.part} ${me.lap + 1} ${hit?.type === 'hit' ? (hit.wall ? 'wall' : `car ${hit.other}`) : '?'}`);
      // The game spares a newcomer's tyres until their first stop, and no longer.
      if (me.stops) s.nursed = nursed = false;
      if (!last && s.cars.some(q => q.dist >= (o.laps - 1) * track.length)) last = classification(s).indexOf(s.player) + 1;
      if (s.time > STUCK) throw new Error(`${o.hands} with seed ${o.seed} never came home at ${id}`);
    }
    const gaps = gapsOf(s);
    const own = gaps.find(g => g.car === s.player)!;
    const foe = gaps.find(g => g.car === s.foe);
    const place = gaps.indexOf(own) + 1;
    const now: Raced = { id, wet, level, pace, rank: TEAMS[team].rank, start: s.player + 1, place, last, stops: me.stops, broke };
    form = learn(form, level, drivenGap(wonBy(s), s.time, s.wear && !me.stops, o.single ? undefined : team), s.time, holds(level, place, foe ? gaps.indexOf(foe) + 1 : null, false), place === 1);
    const rung = climb(rungs, level, signOf(level, place, gaps.length, gaps[1].laps ? Infinity : gaps[1].seconds, pace > RIVAL_PACE[level], now.rank === 1));
    rungs = rung.rungs;
    if (!o.single) {
      const { settled } = recordRound(c, gaps.map(g => s.cars[g.car].entry.driver.id));
      if (foe) c.edge = nextEdge(c.edge ?? EDGE, foe.laps === own.laps ? foe.seconds - own.seconds : (foe.laps - own.laps) * Infinity, s.time, settled);
      if (seasonOver(c)) now.champion = fightOf(c).place;
    }
    if (rung.offer) {
      now.offer = rung.offer;
      if (o.offers) level = rung.offer;
    }
    raced.push(now);
  }
  return raced;
}

if (!isMainThread) parentPort!.postMessage(career(workerData as Setting));
