import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { actFor, ACTS, armsOf, createActing, heldFor, reactFor, type Act } from '../../src/games/casks/acting';
import { ALOFT } from '../../src/games/casks/aloft';
import { ANIMALS } from '../../src/games/casks/animals';
import { CREW } from '../../src/games/casks/crew';
import { DANCERS } from '../../src/games/casks/dance';
import { ELDERS } from '../../src/games/casks/elders';
import { KISS } from '../../src/games/casks/kiss';
import { KEEPER } from '../../src/games/casks/gerald';
import { FERNANDO } from '../../src/games/casks/fernando';
import { FACES, HATS } from '../../src/games/casks/faces';
import { FIESTA } from '../../src/games/casks/fiesta';
import { canWrite } from '../../src/games/casks/letters';
import { LINES } from '../../src/games/casks/lines';
import { bedsFor, playCue, type Shot } from '../../src/games/casks/sound';
import { moodOf, TUNES } from '../../src/games/casks/soundtrack';
import { MUM } from '../../src/games/casks/mum';
import { TEA } from '../../src/games/casks/tea';
import { PACO_PAINT, PACO_ROWS, POSTURES } from '../../src/games/casks/paco';
import { FOLK } from '../../src/games/casks/people';
import type { Drawing } from '../../src/games/casks/puppet';
import { createStory, type Cue, type Weather } from '../../src/games/casks/story';

const at = 'src/games/casks/';
const WEATHERS: Weather[] = ['sun', 'rain', 'wind', 'fog'];

describe('the pixels', () => {
  it('has every head in straight rows of known colours, with two eyes and a mouth to open', () => {
    for (const [name, rows] of Object.entries(FACES)) {
      const wide = rows[0].length;
      for (const row of rows) {
        expect(row.length, `${name}: ${row}`).toBe(wide);
        expect(row, name).toMatch(/^[.SsdHhDBcbwkmpntrg1234]+$/);
      }
      expect(rows.some(r => /m{3}|r{3}/.test(r)), name).toBe(true);
      expect(rows.filter(r => r.includes('k')).length, name).toBeGreaterThan(0);
    }
    // Whoever wears a hat over their own head has a head as wide as it.
    for (const rows of Object.values(HATS)) for (const row of rows) expect(row.length).toBe(FACES.man[0].length);
  });

  it('has everybody drawn by hand in straight rows, with a colour for every letter', () => {
    const all: Record<string, readonly Drawing[]> = { paco: [...PACO_ROWS.map(rows => [rows, PACO_PAINT] as const), ...ALOFT], ANIMALS, CREW, DANCERS, ELDERS, FERNANDO, FIESTA, FOLK, KEEPER, KISS, MUM, TEA };
    for (const [name, some] of Object.entries(all)) {
      expect(some.length, name).toBeGreaterThan(3);
      for (const [rows, paint] of some) {
        for (const row of rows) {
          expect(row.length, `${name}: ${row}`).toBe(rows[0].length);
          for (const c of row) expect(c === '.' || c in paint, `${name}: ${c} in ${row}`).toBe(true);
        }
      }
    }
  });

  it('can write what is written on things, in every language', () => {
    for (const lines of Object.values(LINES)) for (const key of ['ui.notYet', 'ui.banner'] as const) expect(canWrite(lines[key]), lines[key]).toBe(true);
    for (const file of readdirSync(at).filter(f => f.endsWith('.ts'))) {
      for (const [, , text] of readFileSync(at + file, 'utf8').matchAll(/\bwords\(ctx, (['"])(.+?)\1/g)) expect(canWrite(text), `${file}: ${text}`).toBe(true);
    }
  });

  it('is painted with hard edges only', () => {
    for (const file of readdirSync(at).filter(f => f.endsWith('.ts') && f !== 'pixels.ts')) {
      expect(readFileSync(at + file, 'utf8'), file).not.toMatch(/\.(arc|ellipse|roundRect|quadraticCurveTo|bezierCurveTo|fillText|stroke|createLinearGradient|createRadialGradient)\(/);
    }
  });
});

describe('the sound', () => {
  const files = readdirSync(`${at}assets/sound`).map(f => f.replace('.mp3', ''));
  const credits = readFileSync(`${at}CREDITS.md`, 'utf8');

  it('plays only what there is, and has nothing it does not play', () => {
    const heard = new Set<string>(['foghorn', 'gull', 'sand', 'stone']);
    const cues: Cue[] = ['weather', 'place', 'take', 'steak', 'drop', 'door', 'hum', 'moo', 'ring', 'plates', 'bill', 'gasp', 'bray', 'cheer', 'short', 'throw', 'pancetta', 'meanwhile', 'back', 'end'];
    for (const weather of WEATHERS) {
      for (const cue of cues) playCue((name: Shot) => heard.add(name), cue, weather);
      for (const stage of ['beach', 'harbour', 'pub', 'square', 'house'] as const) for (const bed of Object.keys(bedsFor(stage, weather))) heard.add(bed);
    }
    expect([...heard].sort()).toEqual([...files].sort());
  });

  it('never leaves a place silent, and leaves the house to its music', () => {
    for (const weather of WEATHERS) expect(bedsFor('house', weather)).toEqual({});
    for (const weather of WEATHERS) for (const stage of ['beach', 'harbour', 'pub', 'square'] as const) expect(Object.keys(bedsFor(stage, weather)).length).toBeGreaterThan(0);
  });

  it('credits every track and every recording it was cut from', () => {
    for (const { title } of Object.values(TUNES).flat()) expect(credits).toContain(`“${title}”`);
    const script = readFileSync('scripts/casks/audio.sh', 'utf8');
    for (const [, number] of script.matchAll(/^also (?:shot|bed) \w+ (\d+)_/gm)) expect(credits, number).toContain(number);
    expect(readFileSync('src/pages/[lang]/fun/casks.astro', 'utf8')).toContain('creditFor(TUNES)');
  });

  it('changes the music with the place, for a duel, a dance and the house', () => {
    const s = createStory();
    expect(moodOf(s)).toBe('beach');
    s.place = 'pub';
    expect(moodOf(s)).toBe('pub');
    s.talk = 'quim';
    expect(moodOf(s)).toBe('duel');
    // A memory in the middle of a waltz keeps the waltz.
    s.dance = 'dolors';
    expect(moodOf(s)).toBe('waltz');
    s.night = 'champion';
    expect(moodOf(s)).toBe('waltz');
    s.away = true;
    expect(moodOf(s)).toBe('house');
  });
});

describe('the acting', () => {
  const keys = Object.keys(LINES.en) as (keyof typeof LINES.en)[];
  /** The families that are his, or nearly, but for whoever answers a moan. */
  const his = keys.filter(k => /^(open|look2?|take|use|no|talk|moan|turned|item|ask|an|make|promise|kept|notyet)\./.test(k) && !/Back$/.test(k) && !/^item\.\w+$/.test(k));

  it('has a drawing for every pose a line asks for, and a line for every pose', () => {
    const used = new Set<Act>();
    for (const key of keys) {
      for (const act of [actFor(key), reactFor(key, 'hamish'), reactFor(key, 'fernando')]) {
        used.add(act);
        expect(POSTURES[act], key).toBeDefined();
      }
    }
    expect([...used].sort()).toEqual([...ACTS].sort());
  });

  it('never has him say more than six things running in the same pose', () => {
    expect(his.length).toBeGreaterThan(400);
    let run = 0;
    for (const [i, key] of his.entries()) {
      const same = i > 0 && key.split('.')[0] === his[i - 1].split('.')[0] && actFor(key) === actFor(his[i - 1]);
      run = same ? run + 1 : 1;
      expect(run, `${key}: ${actFor(key)}`).toBeLessThanOrEqual(6);
    }
    // Nor most of what he has to say.
    for (const act of ACTS) expect(his.filter(k => actFor(k) === act).length, act).toBeLessThan(his.length / 6);
  });

  it('puts in his hand whatever he is showing somebody', () => {
    expect(heldFor('show.quim.pound')).toBe('pound');
    expect(heldFor('item.list.look')).toBe('list');
    expect(heldFor('look.fog')).toBeNull();
    // What he holds needs a hand to be in.
    for (const key of his) if (key.startsWith('item.') && heldFor(key) && actFor(key) === 'inspect') expect(POSTURES.inspect.holds).toBeDefined();
  });

  it('turns him to whoever he is talking to, and brings him to a pose by degrees', () => {
    const s = createStory();
    s.place = 'pub';
    s.talk = 'champion';
    const him = { x: 664, face: -1, walking: false } as const;
    const step = createActing();
    const at = (speaking: 'paco' | 'quim' | 'dolors', key: (typeof keys)[number], clock: number, still = false) => step({ story: s, paco: him, speaking, line: { key }, clock, still });
    expect(at('paco', 'dol.ask', 1)).toMatchObject({ face: 1, act: actFor('dol.ask'), was: 'rest', into: 1 });
    expect(at('paco', 'dol.ask', 1.06).into).toBe(2);
    expect(at('paco', 'dol.ask', 1.2).into).toBe(3);
    expect(at('quim', 'dol.prompt', 2).face).toBe(-1);
    expect(at('dolors', 'dol.hit1', 3).face).toBe(1);
    expect(at('paco', 'an.wee', 4, true).into).toBe(3);
  });

  it('gives a gesture to whoever speaks and to nobody else', () => {
    const line = { key: 'hamish.hello' } as const;
    expect(armsOf('hamish', { speaking: 'hamish', line })).toBe('fold');
    expect(armsOf('nuria', { speaking: 'hamish', line })).toBeNull();
    expect(armsOf('hamish', { speaking: 'paco', line: { key: 'moan.hamish' } })).toBe('fold');
  });
});
