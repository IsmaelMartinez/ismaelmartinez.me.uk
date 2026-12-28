/**
 * All one phone has to say to the other through the relays, which keep only
 * the newest note of each side: who is playing, how the two phones find each
 * other, the penalties, and the signed result. Everything read here came off
 * the network and is checked before it is believed.
 */
import { ALL_TEAMS } from '../teams';
import { MOST_KICKS, isPick, type Pick } from './penalties';

export type Kind = 'match' | 'pens';

export interface Note {
  team: string;
  /** Three letters for the league table. */
  name: string;
  /** The key this phone signs its league results with. */
  pub: string;
  /** What is being played; the host's to say, and null until it has. */
  kind: Kind | null;
  /** Games finished in this room before this one, and the one asked for next. */
  game: number;
  ready: number;
  /** This phone's half of a direct connection. */
  sdp: string;
  commits: string[];
  reveals: Pick[];
  /** The second the host saw the end of the game, and this side's signature under the result. */
  at: number;
  sig: string;
  left: boolean;
}

export const newNote = (team: string, name: string, pub: string): Note => ({
  team, name, pub, kind: null, game: 0, ready: 0, sdp: '', commits: [], reveals: [], at: 0, sig: '', left: false
});

const isHex = (v: unknown, length: number): v is string => typeof v === 'string' && v.length === length && /^[0-9a-f]*$/.test(v);
const isCount = (v: unknown, most: number): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= most;
export const isName = (v: unknown): v is string => typeof v === 'string' && /^[A-Z0-9]{1,3}$/.test(v);

export function readNote(value: unknown): Note | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Partial<Note>;
  if (!ALL_TEAMS.some(t => t.code === v.team) || !isName(v.name) || !isHex(v.pub, 64)) return null;
  if (v.kind !== null && v.kind !== 'match' && v.kind !== 'pens') return null;
  if (!isCount(v.game, 1e4) || !isCount(v.ready, 1e4) || !isCount(v.at, 1e11)) return null;
  if (typeof v.sdp !== 'string' || v.sdp.length > 12_000) return null;
  if (!Array.isArray(v.commits) || v.commits.length > MOST_KICKS || !v.commits.every(c => isHex(c, 64))) return null;
  if (!Array.isArray(v.reveals) || v.reveals.length > v.commits.length || !v.reveals.every(isPick)) return null;
  if (v.sig !== '' && !isHex(v.sig, 128)) return null;
  return {
    team: v.team as string, name: v.name, pub: v.pub, kind: v.kind, game: v.game, ready: v.ready, sdp: v.sdp,
    commits: v.commits, reveals: v.reveals, at: v.at, sig: v.sig as string, left: v.left === true
  };
}

/** A clean sheet for the room's next game. The people and their connection stay. */
export const nextNote = (n: Note, game: number): Note => ({ ...n, game, ready: game, commits: [], reveals: [], at: 0, sig: '' });
