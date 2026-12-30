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
          const keys = [was.a !== now.a, now.b && !was.b, now.c && !was.c].flatMap((went, key) => (went ? [key] : []));
          // Two in the same tick, one let go as another goes down, and nothing here says whose kick it was.
          if (keys.length !== 1) continue;
          checked++;
          expect(SAID[e.kind], `${e.kind} off ${words[keys[0]]}`).toContain(words[keys[0]]);
        }
        was = now;
      }
    }
    expect(checked).toBeGreaterThan(60);
  });

  it('says so for a pass on its way only once a press would be kept for it', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 6; seed++) {
      const m = createMatch({ rng: seededRandom(seed * 17 + 3), difficulty: 0.4 });
      const play = competent();
      for (let t = 0; t < 6000 && m.phase !== 'over'; t++) {
        if (m.phase === 'play' && !m.owner && m.passInFlight === 0) {
          const { rng: _, ...rest } = m;
          const copy = () => ({ ...structuredClone(rest), rng: seededRandom(1) });
          // Everybody moves before the press is read, so the word may be either side of that.
          const next = copy();
          tickMatch(next, DT, NEUTRAL_INPUT);
          const words = [promptFor(m), promptFor(next)];
          (['a', 'b', 'c'] as const).forEach((key, at) => {
            const then = copy();
            then.prev = { a: false, b: false, c: false };
            then.queued = null;
            const events = tickMatch(then, DT, { ...NEUTRAL_INPUT, [key]: true });
            // The stick may go to another man, or somebody reach it, within the tick.
            if (then.owner || next.controlled !== m.controlled) return;
            const kept = then.queued !== null || events.some(e => e.type === 'strike' && e.side === 0);
            const said = words.map(w => w[at]);
            const without = ['tackle', 'press', 'switch', 'header'].slice(0, at === 0 ? 4 : 3);
            if (said[0] === said[1]) seen.add(`${said[0]} ${kept}`);
            expect(said.some(w => (kept ? w === 'header' || !without.includes(w) : without.includes(w))), `seed ${seed} tick ${t} ${key} ${said}`).toBe(true);
          });
        }
        tickMatch(m, DT, play(m, DT));
      }
    }
    for (const what of ['tackle false', 'press false', 'switch false', 'cross true', 'pass true']) expect([...seen]).toContain(what);
  });

  it('has a word for each in every language, short enough for a thumb button', () => {
    for (const lang of ['en', 'es', 'cat'] as const) {
      const words = translations[lang]['fun.football.verbs'].split(',');
      expect(words).toHaveLength(VERBS.length);
      for (const word of words) expect(word.length).toBeLessThanOrEqual(9);
    }
  });
});
