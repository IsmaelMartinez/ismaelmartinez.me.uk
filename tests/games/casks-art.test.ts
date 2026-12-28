import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FACES, HATS } from '../../src/games/casks/faces';
import { canWrite } from '../../src/games/casks/letters';
import { LINES } from '../../src/games/casks/lines';
import { bedsFor, playCue, type Shot } from '../../src/games/casks/sound';
import { moodOf, TUNES } from '../../src/games/casks/soundtrack';
import { PACO_PAINT, PACO_ROWS } from '../../src/games/casks/paco';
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

  it('has Paco in straight rows, with a colour for every letter', () => {
    for (const rows of PACO_ROWS) {
      for (const row of rows) {
        expect(row.length, row).toBe(rows[0].length);
        for (const c of row) expect(c === '.' || c in PACO_PAINT, `${c} in ${row}`).toBe(true);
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
    const heard = new Set<string>(['foghorn', 'gull', 'dog', 'sand', 'stone']);
    const cues: Cue[] = ['weather', 'place', 'take', 'steak', 'drop', 'door', 'hum', 'moo', 'ring', 'plates', 'bill', 'gasp', 'bray', 'cheer', 'short', 'throw', 'pancetta', 'meanwhile', 'back', 'end'];
    for (const weather of WEATHERS) {
      for (const cue of cues) playCue((name: Shot) => heard.add(name), cue, weather);
      for (const stage of ['beach', 'harbour', 'pub', 'square', 'house'] as const) for (const bed of Object.keys(bedsFor(stage, weather))) heard.add(bed);
    }
    expect([...heard].sort()).toEqual([...files].sort());
  });

  it('never leaves a place silent', () => {
    for (const weather of WEATHERS) for (const stage of ['beach', 'harbour', 'pub', 'square', 'house'] as const) expect(Object.keys(bedsFor(stage, weather)).length).toBeGreaterThan(0);
  });

  it('credits every track and every recording it was cut from', () => {
    for (const { title } of Object.values(TUNES).flat()) expect(credits).toContain(`“${title}”`);
    const script = readFileSync('scripts/casks/audio.sh', 'utf8');
    for (const [, number] of script.matchAll(/^also (?:shot|bed) \w+ (\d+)_/gm)) expect(credits, number).toContain(number);
    expect(readFileSync('src/pages/[lang]/fun/casks.astro', 'utf8')).toContain('creditFor(TUNES)');
  });

  it('changes the music with the place, for a duel and for the house', () => {
    const s = createStory();
    expect(moodOf(s)).toBe('beach');
    s.place = 'pub';
    expect(moodOf(s)).toBe('pub');
    s.talk = 'quim';
    expect(moodOf(s)).toBe('duel');
    s.away = true;
    expect(moodOf(s)).toBe('house');
  });
});
