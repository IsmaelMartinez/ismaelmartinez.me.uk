/**
 * What the league is told: one line of text both phones write for themselves
 * and sign. The Function that keeps the table (`api/league.ts`) writes the
 * same line from what it is sent, and a test holds the two to be the same.
 */
import type { Kind } from './note';

export interface Player {
  pub: string;
  name: string;
}
export interface Result {
  /** The room's name and the game's number in it, so that no game counts twice. */
  id: string;
  kind: Kind;
  at: number;
  host: Player;
  guest: Player;
  score: [host: number, guest: number];
}

export const resultLine = (r: Result): string =>
  ['calcio-league-1', r.id, r.kind, r.at, r.host.pub, r.host.name, r.guest.pub, r.guest.name, ...r.score].join('|');

/** A row of the league, as published. `id` is the start of the player's key. */
export interface Row {
  id: string;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals: [scored: number, conceded: number];
  points: number;
}
/** What became of a result: counted, over the pair's daily few, or not taken. */
export type Verdict = 'counted' | 'enough' | 'failed' | 'practice';
export interface Table {
  season: string;
  rows: Row[];
}
