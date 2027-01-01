/**
 * The championship and the career inside it. Sixteen rounds, points for the
 * first six, and the rivalry that keeps the player coming back: name a driver
 * in a better car, beat them twice before they beat you twice, and their seat
 * is yours. Lose it and you swap downwards. Pure; the page only stores it.
 */
import { SEASON, type CircuitId } from './circuits';
import { DRIVERS, PLAYER, TEAMS, TEAM_IDS, type Driver, type TeamId } from './teams';
import { seededRng } from '../engine/math';
import { LEVELS, POINTS, rivalLap, worthOf, type Difficulty, type Entry } from './race';
import type { Track } from './track';

/** Beating the rival this many more times than they beat you settles it. */
export const RIVAL_TARGET = 2;
/** Championship points for seeing off a challenger from the best seat, where there is no better car to win. */
export const DEFENCE = 3;

export interface Career {
  version: 1;
  round: number;
  difficulty: Difficulty;
  /** Which driver sits in which car; the player is under 'you'. */
  seats: Record<string, TeamId>;
  points: Record<string, number>;
  wins: Record<string, number>;
  /** Finishing order of every round run, driver ids. */
  results: string[][];
  rival: string | null;
  /** Positive when the player leads the duel. */
  duel: number;
  titles: number;
  /** Fastest in qualifying this season. Missing from careers saved before it was counted. */
  poles?: number;
  /** The round the last of them was taken in. */
  poleAt?: number;
  /** The grid qualified for and not yet raced from: driver ids, from pole. */
  qualified?: { round: number; ids: string[] };
  /** The seasons before this one, added up, and the duels won from the top seat. These too came later than the first careers. */
  past?: Honours;
  defended?: number;
  /** This season's duels that were settled, for the player and against, and the team it was begun in. */
  settled?: [won: number, lost: number];
  began?: TeamId;
  /** The seat was won by the last duel, and the next one lost costs nothing but itself. */
  fresh?: boolean;
  /** Races that the duel has gone on for. */
  raced?: number;
  /** Duels won from the top seat since one was last lost. */
  run?: number;
  /** How much more the named rival finds in themselves than usual: see `nextEdge`. */
  edge?: number;
  /** The year before: the place in the championship and the points. */
  last?: [place: number, points: number];
  /** What sets this career apart from every other: a whole number. */
  luck?: number;
  /** Seasons finished in this career, which is what the form of a year goes by. */
  year?: number;
  /** Champion of the year before, and so number 1 on the car. */
  crowned?: boolean;
}
export interface Honours {
  wins: number;
  podiums: number;
  poles: number;
}

export interface SeatChange {
  from: TeamId;
  to: TeamId;
  up: boolean;
  driver: string;
}

/** A new career starts at the back: the player replaces the last team's number two. */
export function newCareer(difficulty: Difficulty = 'rookie'): Career {
  const seats: Record<string, TeamId> = {};
  DRIVERS.forEach((d, i) => (seats[d.id] = TEAM_IDS[i >> 1]));
  const out = DRIVERS[DRIVERS.length - 1].id;
  seats[PLAYER.id] = seats[out];
  delete seats[out];
  return { version: 1, round: 0, difficulty, seats, points: {}, wins: {}, results: [], rival: null, duel: 0, titles: 0, began: seats[PLAYER.id] };
}

export const driverById = (id: string) => (id === PLAYER.id ? PLAYER : DRIVERS.find(d => d.id === id)!);

export const circuitOf = (c: Career): CircuitId => SEASON[Math.min(c.round, SEASON.length - 1)];

export const seasonOver = (c: Career): boolean => c.round >= SEASON.length;

/** The reigning champion carries number 1, which nobody has otherwise. */
function numbered(d: Driver, c: Career): Driver {
  return c.crowned && d.id === PLAYER.id ? { ...d, number: 1 } : d;
}

export function entriesOf(c: Career): Entry[] {
  return Object.entries(c.seats)
    .map(([id, team]) => ({ driver: numbered(driverById(id), c), team, ...(id === PLAYER.id ? { player: true } : {}) }))
    .sort((a, b) => TEAMS[a.team].rank - TEAMS[b.team].rank);
}

/** How much better or worse than usual a driver can be all year, and on the day. */
const [YEAR, DAY] = [0.03, 0.04];
/** A whole number thrown far from its neighbours. `seededRng` will not do here: one round would be all but the same as the next. */
function thrown(n: number): number {
  const x = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  const y = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (y ^ (y >>> 16)) >>> 0;
}
/** Every driver's luck, from -1 to 1. */
const fortunes = (seed: number) => (d: Driver): number => (2 * thrown(thrown(seed) + d.taste)) / 2 ** 32 - 1;
/**
 * The rivals as they are at this round, the same however often it is asked. Without it the best driver in the best car started
 * every race from the front, and won every championship there was.
 */
function inForm(c: Career): Entry[] {
  const year = ((c.luck ?? 0) * 64 + (c.year ?? c.titles) + 1) * 64;
  const [all, day] = [fortunes(year + SEASON.length), fortunes(year + c.round)];
  // The one with a name has no bad days, or there is no duel on them.
  const today = (d: Driver): number => (d.id === c.rival ? Math.max(0, day(d)) : day(d));
  return entriesOf(c).filter(e => !e.player).map(e => ({ ...e, form: 1 + YEAR * all(e.driver) + DAY * today(e.driver) }));
}
const byWorth = (a: Entry, b: Entry): number => worthOf(b) - worthOf(a);

/** Where the player starts in a race that belongs to no season, from nought. */
const MIDDLE = 11;
/** The field of a single race in a car of this team, as it lines up on a day of that `luck`, 0 to 1. */
export function singleGrid(team: TeamId, luck: number): Entry[] {
  const field = entriesOf(newCareer());
  const me = field.find(e => e.player)!;
  // The second driver of the chosen team stands aside for the day.
  const out = field.filter(e => e.team === team && !e.player).pop();
  if (me.team !== team && out) {
    out.team = me.team;
    me.team = team;
  }
  const day = fortunes(1 + Math.floor(luck * 1e6));
  const rest = field.filter(e => !e.player).map((e): Entry => ({ ...e, form: 1 + DAY * day(e.driver) })).sort(byWorth);
  rest.splice(MIDDLE, 0, me);
  return rest;
}

/** The rivals' laps in qualifying for this round, fastest first and without the player. */
export function qualifiers(t: Track, c: Career, pace: number): { entry: Entry; time: number }[] {
  const rng = seededRng(c.round * 997 + c.titles * 13 + 5);
  return inForm(c).map(entry => ({
    entry, time: rivalLap(t, entry, c.difficulty, entry.driver.id === c.rival ? seededRng(c.round * 97 + entry.driver.taste) : rng, pace)
  })).sort((a, b) => a.time - b.time);
}

/** How many there are to choose from in the best car. */
const NEAREST = 3;
/** The drivers worth challenging, the likeliest first: one or two teams up, or, with no better car to win, whoever is nearest in the championship. */
export function rivalChoices(c: Career): string[] {
  const mine = TEAMS[c.seats[PLAYER.id]].rank;
  if (mine === 1 && c.round) {
    const own = c.points[PLAYER.id] ?? 0;
    return standings(c).filter(s => s.id !== PLAYER.id).sort((a, b) => Math.abs(a.points - own) - Math.abs(b.points - own)).slice(0, NEAREST).map(s => s.id);
  }
  const pool = Object.entries(c.seats).filter(([id, team]) => {
    if (id === PLAYER.id) return false;
    const rank = TEAMS[team].rank;
    return mine === 1 ? rank <= 2 : rank < mine && rank >= mine - 2;
  });
  return pool.sort((a, b) => TEAMS[b[1]].rank - TEAMS[a[1]].rank).map(([id]) => id);
}

export interface RoundResult {
  points: { id: string; gained: number }[];
  duel: 'won' | 'lost' | null;
  /** The duel as this round left it, before a settled one is wiped. */
  score: number;
  settled: boolean;
  seat: SeatChange | null;
  /** Points for a duel won from the best seat. */
  bonus: number;
}

/** Races after which a duel that is still level is settled by the next. */
const TRADED = 4;
/** Whether the round to come is all or nothing: two who go on trading wins would be at it all year, and the year is not to end on a race that decides nothing. */
export const decides = (c: Career): boolean => c.round === SEASON.length - 1 || (c.rival !== null && (c.raced ?? 0) >= TRADED);

/** Scores a round (finishing order, ids) and settles the duel. Mutates the career. */
export function recordRound(c: Career, order: string[]): RoundResult {
  const points = order.map((id, k) => ({ id, gained: POINTS[k] ?? 0 }));
  // A season that was under way before duels were counted keeps no count, since it would be a wrong one.
  if (!c.round) c.began ??= c.seats[PLAYER.id];
  for (const p of points) if (p.gained) c.points[p.id] = (c.points[p.id] ?? 0) + p.gained;
  c.wins[order[0]] = (c.wins[order[0]] ?? 0) + 1;
  c.results.push(order);
  let duel: RoundResult['duel'] = null;
  let score = 0;
  let settled = false;
  let seat: SeatChange | null = null;
  let bonus = 0;
  if (c.rival) {
    duel = order.indexOf(PLAYER.id) < order.indexOf(c.rival) ? 'won' : 'lost';
    const way = duel === 'won' ? 1 : -1;
    score = decides(c) ? way * RIVAL_TARGET : c.duel + way;
    settled = Math.abs(score) >= RIVAL_TARGET;
    c.duel = settled ? 0 : score;
    c.raced = settled ? 0 : (c.raced ?? 0) + 1;
    if (settled) {
      const up = score > 0;
      const from = c.seats[PLAYER.id];
      const [won, lost] = c.settled ?? [0, 0];
      if (c.began) c.settled = up ? [won + 1, lost] : [won, lost + 1];
      // Win and take the rival's car; lose and the team moves you down one.
      const other = up ? c.rival : canDrop(c) ? downTo(c) : null;
      const to = other ? c.seats[other] : from;
      if (other && to !== from && (up ? TEAMS[to].rank < TEAMS[from].rank : true)) {
        c.seats[PLAYER.id] = to;
        c.seats[other] = from;
        seat = { from, to, up, driver: other };
      }
      if (up && !canClimb(c) && !seat) {
        bonus = DEFENCE;
        c.points[PLAYER.id] = (c.points[PLAYER.id] ?? 0) + bonus;
        c.defended = (c.defended ?? 0) + 1;
      }
      c.fresh = up && seat !== null;
      c.run = bonus ? (c.run ?? 0) + 1 : 0;
      c.rival = null;
    }
  }
  c.round++;
  delete c.qualified;
  return { points, duel, score, settled, seat, bonus };
}

/** Whoever sits one team below takes the player's car after a lost duel. */
function downTo(c: Career): string | null {
  const below = TEAMS[c.seats[PLAYER.id]].rank + 1;
  const hit = Object.entries(c.seats).filter(([, team]) => TEAMS[team].rank === below);
  hit.sort((a, b) => (c.points[b[0]] ?? 0) - (c.points[a[0]] ?? 0));
  return hit[0]?.[0] ?? null;
}

/** What a duel can cost: in the last team there is nowhere to be sent, and a seat just won is not lost again by the first one. */
export const canDrop = (c: Career): boolean => !c.fresh && downTo(c) !== null;
/** What it can bring: from the best car there is nothing to climb to. */
export const canClimb = (c: Career): boolean => TEAMS[c.seats[PLAYER.id]].rank > 1;

export interface Standing {
  id: string;
  team: TeamId;
  points: number;
  wins: number;
}

/** Whose results are the better, with the points equal: whoever has more wins, then more second places, and so on down, as in any championship. Less than nought for the first. */
function countback(c: Career, a: string, b: string): number {
  const places = (id: string): number[] => c.results.map(r => r.indexOf(id)).filter(k => k >= 0).sort((p, q) => p - q);
  const [mine, theirs] = [places(a), places(b)];
  for (let k = 0; k < Math.max(mine.length, theirs.length); k++) if (mine[k] !== theirs[k]) return (mine[k] ?? Infinity) - (theirs[k] ?? Infinity);
  return 0;
}

export function standings(c: Career): Standing[] {
  return Object.entries(c.seats)
    .map(([id, team]) => ({ id, team, points: c.points[id] ?? 0, wins: c.wins[id] ?? 0 }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || countback(c, a.id, b.id) || TEAMS[a.team].rank - TEAMS[b.team].rank);
}

/** Where the player lines up without a qualifying lap: where they finished last, be it a race or the year before, but never in the first five places, which are to be qualified for. */
export const UNQUALIFIED = 6;
/** And the first time out: the middle of the field, as in a race on its own. */
export const NEWCOMER = 12;
export function startOf(c: Career): number {
  const last = c.results.length ? c.results[c.results.length - 1].indexOf(PLAYER.id) + 1 : c.last?.[0];
  return last ? Math.max(UNQUALIFIED, last) : NEWCOMER;
}
/**
 * The grid with nobody having qualified: the rivals by what they have in them that day, the player in the place that is theirs, and the named rival
 * right in front of them, so that the duel is on the road from the first bend on and not somewhere else in the field.
 */
export function gridOf(c: Career): Entry[] {
  const all = inForm(c).sort(byWorth);
  const foe = (e: Entry): boolean => e.driver.id === c.rival;
  const grid = all.filter(e => !foe(e));
  grid.splice(startOf(c) - (c.rival ? 2 : 1), 0, ...all.filter(foe), ...entriesOf(c).filter(e => e.player));
  return grid;
}

/** The grid that was qualified for this round, if there is one and it still makes sense. */
export function qualifiedGrid(c: Career): Entry[] | null {
  const ids = c.qualified?.round === c.round ? c.qualified.ids : null;
  if (!Array.isArray(ids)) return null;
  const field = [...inForm(c), ...entriesOf(c).filter(e => e.player)];
  const grid = field.filter(e => ids.includes(e.driver.id)).sort((a, b) => ids.indexOf(a.driver.id) - ids.indexOf(b.driver.id));
  return grid.length === field.length ? grid : null;
}

/** Where the player stands in the championship, and against whom: whoever is next above them for as long as they can be caught, and then whoever is behind. */
export interface Fight {
  place: number;
  points: number;
  other: string;
  /** Points the player has on them, less than nought when they are the ones ahead. */
  by: number;
  /** Neither of the two can be caught any more, or catch up. */
  sure: boolean;
}
/** The most points there are still to be had for defending the best seat, with every race from here on won: the same road as in `recordRound`. Nobody but the player gets any. */
function defences(c: Career): number {
  let [duel, raced, rank, won] = [c.duel, c.rival ? c.raced ?? 0 : 0, TEAMS[c.seats[PLAYER.id]].rank, 0];
  // Whoever is named has a seat to win, and after that there are two to be climbed at a time.
  let next = c.rival ? TEAMS[c.seats[c.rival]].rank : rank - 2;
  for (let k = c.round; k < SEASON.length; k++) {
    duel = k === SEASON.length - 1 || raced >= TRADED ? RIVAL_TARGET : duel + 1;
    raced++;
    if (duel < RIVAL_TARGET) continue;
    if (rank === 1) won++;
    rank = Math.max(1, Math.min(rank, next));
    next = rank - 2;
    duel = raced = 0;
  }
  return DEFENCE * won;
}
export function fightOf(c: Career): Fight {
  const all = standings(c);
  const at = all.findIndex(q => q.id === PLAYER.id);
  const mine = all[at].points;
  const left = (SEASON.length - c.round) * POINTS[0];
  const open = (q?: Standing): boolean => q !== undefined && left > 0 && (q.points > mine ? q.points - mine <= left + defences(c) : mine - q.points <= left);
  const [above, below] = [all[at - 1], all[at + 1]];
  const other = open(above) ? above : below ?? above;
  return { place: at + 1, points: mine, other: other.id, by: mine - other.points, sure: !open(other) };
}
/** The most there is to be won or lost in the round to come, if anything: the title, the seat, the points for defending it, or a place in the championship that a win could bring. */
export type Stake = { what: 'title' | 'keep' } | { what: 'seat'; team: TeamId } | { what: 'hold'; n: number } | { what: 'place'; n: number };
export function stakeOf(c: Career): Stake | null {
  if (clinches(c) === 'win') return { what: 'title' };
  if (c.rival && (decides(c) || c.duel === RIVAL_TARGET - 1)) return canClimb(c) ? { what: 'seat', team: c.seats[c.rival] } : { what: 'hold', n: DEFENCE };
  if (c.rival && c.duel === 1 - RIVAL_TARGET && canDrop(c)) return { what: 'keep' };
  const f = fightOf(c);
  return f.points && f.place > 1 && f.by <= 0 && -f.by <= POINTS[0] && !f.sure ? { what: 'place', n: f.place - 1 } : null;
}
/** Whether the title is already the player's whatever happens, or would be with a win in the round to come. */
export function clinches(c: Career): 'done' | 'win' | null {
  const best = Math.max(...standings(c).filter(q => q.id !== PLAYER.id).map(q => q.points));
  const mine = c.points[PLAYER.id] ?? 0;
  const left = SEASON.length - c.round;
  // A tie is no title yet.
  if (mine > best + left * POINTS[0]) return 'done';
  return left > 0 && mine + POINTS[0] > best + POINTS[1] + (left - 1) * POINTS[0] ? 'win' : null;
}

/** The player's season in three figures. */
export const honours = (c: Career): Honours => ({
  wins: c.wins[PLAYER.id] ?? 0, podiums: c.results.filter(r => r.slice(0, 3).includes(PLAYER.id)).length, poles: c.poles ?? 0
});

/** The best the player has done this season, 1 for a win, or nought before the first race. */
export const bestOf = (c: Career): number => c.results.map(r => r.indexOf(PLAYER.id) + 1).filter(n => n > 0).sort((a, b) => a - b)[0] ?? 0;

/** Every season's together. */
export function lifetime(c: Career): Honours {
  const now = honours(c), was = c.past;
  return { wins: now.wins + (was?.wins ?? 0), podiums: now.podiums + (was?.podiums ?? 0), poles: now.poles + (was?.poles ?? 0) };
}

/** The setting a champion is raised to for the year after. */
export const harder = (d: Difficulty): Difficulty => (d === 'rookie' ? 'pro' : 'ace');
export const easier = (d: Difficulty): Difficulty => (d === 'ace' ? 'pro' : 'rookie');

/** The next year: seats and titles carry over, the points do not. */
export function nextSeason(c: Career): Career {
  const { place, points } = fightOf(c);
  const champion = place === 1;
  return { ...c, year: (c.year ?? c.titles) + 1, last: [place, points], settled: undefined, began: c.seats[PLAYER.id], round: 0, points: {}, wins: {}, results: [], poles: 0, poleAt: undefined, qualified: undefined, past: lifetime(c), crowned: champion, titles: c.titles + (champion ? 1 : 0) };
}

/** A saved career, or null when it is missing or not one this version can read. */
export function parseCareer(raw: string | null): Career | null {
  if (!raw) return null;
  try {
    // One driver went by another id until the game was public.
    const c = JSON.parse(raw.replaceAll('"berger"', '"hauser"')) as Career;
    const ids = new Set([PLAYER.id, ...DRIVERS.map(d => d.id)]);
    const seats = Object.entries(c.seats ?? {});
    const sane =
      c.version === 1 && Number.isInteger(c.round) && c.round >= 0 && c.round <= SEASON.length && seats.length === 16 &&
      seats.every(([id, team]) => ids.has(id) && team in TEAMS) && PLAYER.id in c.seats && c.points !== null && typeof c.points === 'object' &&
      c.wins !== null && typeof c.wins === 'object' && Array.isArray(c.results) && (c.rival === null || (c.rival in c.seats && c.rival !== PLAYER.id)) &&
      LEVELS.includes(c.difficulty) && Number.isFinite(c.duel) && Number.isFinite(c.titles);
    return sane ? c : null;
  } catch {
    return null;
  }
}
