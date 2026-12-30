/**
 * Level-unlock, level-select, and progress persistence for Critter Rescue.
 *
 * What is kept is the set of levels cleared on this device, by their ids, so
 * that levels can be put in another order, or new ones among them, without
 * taking anything from anybody. A level is open once it has been cleared, or
 * the one before it has (which is what the game's own "Next Level" button goes
 * by); the first is always open.
 *
 * It used to be a bare count of levels cleared in order, and before that the
 * same number in the high-score table. Both were written when there were
 * twenty-five levels, in the order of `COUNTED_ORDER`, and are read by it once.
 *
 * Everything except the two thin storage wrappers is DOM-free so the rules are
 * unit-testable without a canvas.
 */
import { loadScore } from '../engine/storage';

export interface LevelSelectItem {
  /** 0-based index into the LEVELS array — what the game loads. */
  index: number;
  /** 1-based number shown to the player. */
  number: number;
  /** True when the player may jump to this level. */
  unlocked: boolean;
}

/** The level-select grid's entries, one for each of these ids, which are in the order they are played. */
export function levelSelectItems(ids: readonly string[], cleared: ReadonlySet<string>): LevelSelectItem[] {
  return ids.map((id, index) => ({
    index,
    number: index + 1,
    unlocked: index === 0 || cleared.has(id) || cleared.has(ids[index - 1])
  }));
}

/** The campaign as it stood while progress was a count. Never to be changed: old counts are read by it. */
export const COUNTED_ORDER: readonly string[] = [
  'first-steps',
  'over-the-wall',
  'step-up',
  'dig-down',
  'long-drop',
  'three-in-a-row',
  'hold-the-line',
  'up-and-over',
  'down-the-shaft',
  'down-and-up',
  'wall-and-step',
  'into-the-pit',
  'double-trouble',
  'beat-the-clock',
  'steel-floor',
  'over-the-steel',
  'two-streams',
  'steel-seam',
  'rush-hour',
  'long-way-home',
  'beat-the-drop',
  'second-wind',
  'across-the-gorge',
  'the-gauntlet',
  'last-stand'
];

const IDS_KEY = 'critter-cleared-ids';
const COUNT_KEY = 'critter-cleared-levels';

/**
 * Interprets a high-score-table score under the pre-rework semantics, where
 * the stored "score" was the highest level cleared. Point scores are always at
 * least RESCUE_POINTS (100) — far above any level number — so a small integer
 * in range can only be a legacy progress entry. Returns 0 when the score is
 * not a legacy value.
 */
export function legacyClearedFromScore(score: number, totalLevels: number): number {
  return Number.isInteger(score) && score >= 1 && score <= totalLevels ? score : 0;
}

/**
 * The levels cleared on this device. When nothing has been kept by id yet, it
 * is worked out from the old count, or from the older table entry (pass the
 * current best score), and kept.
 */
export function loadClearedLevels(legacyTopScore: number): Set<string> {
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(IDS_KEY);
  } catch {
    // Storage unavailable; everybody starts from the first level.
  }
  if (kept !== null) return new Set(kept.split(',').filter(Boolean));
  const count = loadScore(COUNT_KEY) || legacyClearedFromScore(legacyTopScore, COUNTED_ORDER.length);
  const cleared = new Set(COUNTED_ORDER.slice(0, Math.max(0, count)));
  if (cleared.size > 0) saveClearedLevels(cleared);
  return cleared;
}

export function saveClearedLevels(cleared: ReadonlySet<string>): void {
  try {
    localStorage.setItem(IDS_KEY, [...cleared].join(','));
  } catch {
    // Storage unavailable; progress simply won't persist.
  }
}
