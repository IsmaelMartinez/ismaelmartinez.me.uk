/**
 * A match played from two devices, as a record of shots. Both devices roll the
 * same match from the same seed and only ever tell each other what they fired,
 * so the whole match can be played again from the two lists. That is also how
 * a device that was reloaded finds its place. DOM-free and network-free.
 *
 * Two rules hold it together. Nothing but the match may draw from the match's
 * `random`, and a shot changes nothing by the tick it is fired on, since the
 * two devices never fire on the same one.
 */
import { fire, resetMatch, startRound, tickMatch, WINS_PER_MATCH, type MatchState } from '../match';
import { WEAPON_IDS, type WeaponId } from '../weapons';
import { seededRng } from '../../engine/math';

export interface Move {
  angle: number;
  power: number;
  weapon: WeaponId;
  /** Both tanks' armour and both sides' rounds just before the shot: the two devices' check on each other. */
  was: number[];
}

/** All one side has to say. The latest note replaces every earlier one. */
export interface Note {
  /** Matches played in this room before this one. */
  game: number;
  moves: Move[];
  /** The shots of the match before, for a friend who has yet to see its end. */
  before: Move[];
  left: boolean;
}

/**
 * The shots one side has in a match. Far more than anybody needs, small enough
 * that a note fits what relays take, and a bound on what a stranger's note can
 * make this device do. Whoever has fired them all cannot go on (`spent`).
 */
export const MOST_MOVES = 200;
const STEP = 1 / 60;
/** Longer than any shell flies, so a replay always ends. */
const MOST_TICKS = 60 * 60;

const within = (v: unknown, low: number, high: number): v is number => typeof v === 'number' && v >= low && v <= high;

function readMoves(value: unknown): Move[] | null {
  if (!Array.isArray(value) || value.length > MOST_MOVES) return null;
  const moves: Move[] = [];
  for (const m of value as Partial<Move>[]) {
    if (!m || !within(m.angle, 5, 175) || !within(m.power, 10, 100) || !WEAPON_IDS.includes(m.weapon as WeaponId)) return null;
    if (!Array.isArray(m.was) || m.was.length !== 4 || !m.was.every(n => within(n, 0, 100))) return null;
    moves.push({ angle: m.angle, power: m.power, weapon: m.weapon as WeaponId, was: m.was });
  }
  return moves;
}

/** A note as it came off the network, or null if it is not one. */
export function readNote(value: unknown): Note | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Partial<Note>;
  const moves = readMoves(v.moves);
  const before = readMoves(v.before);
  if (!moves || !before || !Number.isInteger(v.game) || !within(v.game, 0, 1e6)) return null;
  return { game: v.game, moves, before, left: v.left === true };
}

/** One side's own note and the newest it has from the other. */
export interface Record {
  mine: Note;
  theirs: Note | null;
  /** How many of the other side's shots of this match have been played here. */
  played: number;
}

export const newRecord = (): Record => ({ mine: { game: 0, moves: [], before: [], left: false }, theirs: null, played: 0 });

export const spent = (r: Record): boolean => r.mine.moves.length >= MOST_MOVES;

/** Files a note. False when it says nothing new, as a slow relay's older copy does. */
export function receive(r: Record, note: Note): boolean {
  const old = r.theirs;
  if (old) {
    if (note.game < old.game || (note.game === old.game && note.moves.length < old.moves.length)) return false;
    if (note.game === old.game && note.moves.length === old.moves.length && note.left === old.left) return false;
  }
  r.theirs = note;
  return true;
}

/** The other side's shots of the match being played here. They may already be in the next one. */
export function theirMoves(r: Record): Move[] {
  if (r.theirs?.game === r.mine.game) return r.theirs.moves;
  return r.theirs?.game === r.mine.game + 1 ? r.theirs.before : [];
}

/** The other side's next shot, once it has come. */
export function takeMove(r: Record): Move | null {
  const move = theirMoves(r)[r.played];
  if (!move) return null;
  r.played++;
  return move;
}

export function nextGame(r: Record): void {
  r.mine = { game: r.mine.game + 1, moves: [], before: r.mine.moves, left: false };
  r.played = 0;
}

const standing = (m: MatchState): number[] => [...m.tanks.map(t => t.hp), ...m.wins];

/** The shot the current tank is about to fire. */
export function moveOf(m: MatchState): Move {
  const { angle, power, weapon } = m.tanks[m.current];
  return { angle, power, weapon, was: standing(m) };
}

/** Lays the current tank's gun as `move` says. False when the two devices no longer agree on the match. */
export function layGun(m: MatchState, move: Move): boolean {
  const tank = m.tanks[m.current];
  if (tank.ammo[move.weapon] <= 0 || standing(m).some((n, i) => n !== move.was[i])) return false;
  tank.angle = move.angle;
  tank.power = move.power;
  tank.weapon = move.weapon;
  return true;
}

export const matchOver = (m: MatchState): boolean => m.wins.some(w => w >= WINS_PER_MATCH);

/** Opens the match both devices share. `seed` is the room's; every match in it rolls from its own. */
export function openMatch(m: MatchState, seed: number, game: number, seat: number): void {
  m.random = seededRng((seed + Math.imul(game, 0x9e3779b9)) >>> 0);
  m.seat = seat;
  resetMatch(m, 'online');
}

/**
 * Plays the match again up to the last shot either side has fired, and leaves
 * it there: on somebody's turn, at the end of a round or of the match. False
 * when the two lists do not make a match.
 */
export function replay(m: MatchState, r: Record, seed: number): boolean {
  openMatch(m, seed, r.mine.game, m.seat);
  startRound(m);
  const theirs = theirMoves(r);
  let own = 0;
  r.played = 0;
  for (;;) {
    if (m.phase === 'round-over') {
      if (matchOver(m) || (own >= r.mine.moves.length && r.played >= theirs.length)) return true;
      startRound(m);
    }
    const move = m.current === m.seat ? r.mine.moves[own++] : theirs[r.played++];
    if (!move) {
      if (m.current !== m.seat) r.played--;
      return true;
    }
    if (!layGun(m, move)) return false;
    fire(m);
    for (let i = 0; m.phase === 'fly'; i++) {
      if (i > MOST_TICKS) return false;
      tickMatch(m, STEP);
    }
  }
}
