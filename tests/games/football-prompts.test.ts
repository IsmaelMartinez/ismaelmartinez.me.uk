import { describe, expect, it } from 'vitest';
import { NEUTRAL_INPUT, createMatch, tickMatch, type MatchInput } from '../../src/games/football/match';
import { VERBS, promptFor, type Verb } from '../../src/games/football/prompts';
import { translations } from '../../src/i18n/translations';
import { competent } from './football-policies';
import { seededRandom } from './seeded-random';

const DT = 1 / 60;
/** What the match logs, and what the words may have said a moment before. */
const SAID: Partial<Record<string, readonly Verb[]>> = {
  pass: ['pass', 'short'],
  throw: ['short', 'long'],
  loft: ['cross', 'long', 'short'],
  clear: ['clear', 'kick'],
  // A volley is a shot too, and the word over a ball in the air is the same.
  shot: ['shoot', 'header'],
  header: ['header', 'tackle', 'shoot', 'clear']
};

describe('what the buttons say they do', () => {
  it('is what they do', () => {
    let checked = 0;
    for (let seed = 0; seed < 12; seed++) {
      const m = createMatch({ rng: seededRandom(seed * 31 + 1), difficulty: 0.4 });
      const play = competent();
      let was: MatchInput = NEUTRAL_INPUT;
      for (let t = 0; t < 12000 && m.phase !== 'over'; t++) {
        const words: readonly Verb[] = promptFor(m);
        const now = play(m, DT);
        for (const e of tickMatch(m, DT, now)) {
          if (e.type !== 'strike' || e.side !== 0) continue;
          // A goes on its release and the other two as they are pressed.
          const key = was.a && !now.a ? 0 : now.a && !was.a ? 0 : now.b && !was.b ? 1 : now.c && !was.c ? 2 : -1;
          if (key < 0) continue;
          checked++;
          expect(SAID[e.kind], `${e.kind} off ${words[key]}`).toContain(words[key]);
        }
        was = now;
      }
    }
    expect(checked).toBeGreaterThan(60);
  });

  it('has a word for each in every language, short enough for a thumb button', () => {
    for (const lang of ['en', 'es', 'cat'] as const) {
      const words = translations[lang]['fun.football.verbs'].split(',');
      expect(words).toHaveLength(VERBS.length);
      for (const word of words) expect(word.length).toBeLessThanOrEqual(9);
    }
  });
});
