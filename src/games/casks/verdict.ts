/** How a round of any of the bouts has gone, from the line that says so: one place for the words, the pips and the pictures. */
import { strange } from './bridge';
import type { Story } from './beats';
import type { LineKey } from './lines/en';

export type Verdict = 'hit' | 'miss' | 'free';

const HIT = /^(tro\.hit|fri\.hit|dol\.(hit|what)|scr\.hit|sink\.clock$)/;
const MISS = /^(tro\.(miss|sorry|legal|undone|lost)|dol\.(miss|pay|lost)|scr\.(miss|pay)|pud\.sit$)/;
const FREE = /^tro\.free/;

/** What a line says about the round, if anybody is having one. */
export function verdictOf(s: Story, line: LineKey | null): Verdict | null {
  if (!line || !['troll', 'dolors', 'washing'].includes(s.talk as string)) return null;
  if (FREE.test(line)) return 'free';
  if (HIT.test(line)) return 'hit';
  return MISS.test(line) ? (strange(s) ? 'free' : 'miss') : null;
}

export interface Standing { right: number; wrong: number }
/** The score as it has just been said, since the story only writes it down once the next round is on. */
export function createStanding(): (s: Story, line: LineKey | null) => Standing {
  let told = { of: '', right: 0, wrong: 0 };
  return (s, line) => {
    const { right, wrong } = s.duel;
    const of = `${s.talk},${right},${wrong}`;
    if (told.of !== of) told = { of, right, wrong };
    const verdict = verdictOf(s, line);
    if (verdict === 'hit') told = { of, right: right + 1, wrong };
    else if (verdict === 'miss') told = { of, right, wrong: wrong + 1 };
    return told;
  };
}
