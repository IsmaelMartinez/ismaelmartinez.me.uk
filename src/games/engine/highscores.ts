/**
 * Arcade scoring rules, plus the little state a device genuinely owns.
 *
 * Every cabinet used to keep its own ten-row table in localStorage alongside
 * the shared board. That second table is gone (see ADR 002): the panel now
 * shows one board, the world one in `globalScores.ts`, so a score means the
 * same thing wherever it is read. What stays on the device is only what is
 * local by nature — the initials the player last typed, and their personal
 * best per game, which drives the HUD "best" readouts, the one-time record
 * toast, and the attract-screen numbers on the arcade floor.
 *
 * The pure rules (sanitise, qualify, format) are separated from the guarded
 * storage layer so they stay unit-testable without a DOM.
 */

import { loadScore, saveScore } from './storage';

export interface ScoreEntry {
  initials: string;
  score: number;
}

/** Rows on the published board. `qualifies` measures against this. */
export const MAX_ENTRIES = 10;
export const INITIALS_LENGTH = 3;
const DEFAULT_INITIALS = 'AAA';

const INITIALS_KEY = 'arcade-initials';

/**
 * Which set of personal bests is in use. Changing it is how every one of them
 * is reset, on every device: the games read keys nothing has been written to.
 * `2027-01` is the public launch, as in `BOARD_ERA` in `api/scores.ts`, and
 * the two are best changed together. It is also where a cabinet whose scoring
 * scale changes would get a suffix of its own.
 *
 * Whatever came before (`arcade-best-<gameId>`, the `arcade-hs-*` tables and
 * the single-number keys older than both) is no longer read. It is left where
 * it is rather than deleted, so going back stays possible.
 */
const BEST_ERA = '2027-01';

export const bestKey = (gameId: string): string => `arcade-best-${BEST_ERA}-${gameId}`;

/** Classic six-digit arcade readout, e.g. 340 → "000340". */
export const formatScore = (score: number): string => score.toString().padStart(6, '0');

/** The typeable initials alphabet: uppercase A–Z/0–9, at most three characters. */
export function filterInitials(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, INITIALS_LENGTH);
}

/** Like filterInitials, but empty becomes "AAA" so an entry always has a name. */
export function sanitizeInitials(raw: string): string {
  return filterInitials(raw) || DEFAULT_INITIALS;
}

/**
 * True when `score` would earn a spot on `table`, which is now always the
 * world board. Used only to decide whether to interrupt the player for
 * initials — a run is offered to the board either way, so a stale or
 * unreachable board can never cost someone a score.
 */
export function qualifies(table: ScoreEntry[], score: number): boolean {
  if (score <= 0) return false;
  return table.length < MAX_ENTRIES || score > table[table.length - 1].score;
}

/** This device's best run at a game, or 0 if there is none. */
export const loadBest = (gameId: string): number => loadScore(bestKey(gameId));

/** Records a personal best, ignoring anything that does not beat the old one. */
export function saveBest(gameId: string, score: number): void {
  if (score > loadBest(gameId)) saveScore(bestKey(gameId), score);
}

/** Last initials entered on this device, for prefilling the entry form. */
export function loadInitials(): string {
  try {
    return sanitizeInitials(localStorage.getItem(INITIALS_KEY) || DEFAULT_INITIALS);
  } catch {
    return DEFAULT_INITIALS;
  }
}

export function saveInitials(initials: string): void {
  try {
    localStorage.setItem(INITIALS_KEY, sanitizeInitials(initials));
  } catch {
    // Storage unavailable; initials just won't be remembered.
  }
}
