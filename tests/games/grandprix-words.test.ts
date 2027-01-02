/** @vitest-environment jsdom */
/** The words: that the how-to leaves nothing out, that a figure has its language's mark, and that nobody is told of a key they have not got. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { circuits, drilled, howTo, results } from '../../src/games/grandprix/screens';
import { markChips } from '../../src/games/grandprix/hud';
import { num } from '../../src/games/grandprix/dom';
import { keyName, MENU, PAD, PAD_NAMES, padName, readKeys } from '../../src/games/grandprix/input';
import { STRINGS, type Strings } from '../../src/games/grandprix/strings';
import { POINTS } from '../../src/games/grandprix/race';

// jsdom has no layout, and so nothing to scroll.
Element.prototype.scrollIntoView = () => {};
const go = (): void => {};
const LANGS = Object.values(STRINGS);
/** One of the folded parts of the how-to, by its heading. */
const part = (el: Element, name: string): string => [...el.querySelectorAll('details')].find(d => d.querySelector('summary')!.textContent === name)!.textContent!;
const touch = (coarse: boolean): void => void vi.stubGlobal('matchMedia', (q: string) => ({ matches: coarse && q.includes('coarse') }));
/** A board by what is printed on it, as Chromium tells it. */
const board = (letters?: Record<string, string>) => ({ keyboard: letters && { getLayoutMap: async () => new Map(Object.entries(letters)) } });
const AZERTY = { KeyQ: 'a', KeyW: 'z', KeyA: 'q', KeyE: 'e', KeyD: 'd', KeyS: 's', KeyT: 't', KeyC: 'c', KeyB: 'b', KeyR: 'r' };

afterEach(async () => {
  vi.unstubAllGlobals();
  await readKeys(board());
});

describe('the how-to', () => {
  it('says what soft tyres are, what a cut costs, who scores and how a race is started, in every language', () => {
    for (const T of LANGS) {
      const el = howTo(T, 'keys', go);
      expect(part(el, T.howPits)).toContain(T.softNote);
      expect(part(el, T.howCuts)).toContain(T.cutNote);
      expect(part(el, T.howDuel)).toContain(T.startsNote);
      expect(part(el, T.howDuel)).toContain(POINTS.join(', '));
    }
  });

  it('names the D-pad wherever its sign stands, and the buttons of the menus', () => {
    for (const T of LANGS) {
      const el = howTo(T, 'pad', go);
      const listed = [...el.querySelectorAll('.gp-lead .gp-keys dt')].map(d => d.textContent!);
      for (const k of listed.filter(t => t.includes('\u271A'))) expect(k).toContain(T.dpad);
      for (const t of [...el.querySelectorAll('.gp-lesson p, details p')].map(p => p.textContent!).filter(t => t.includes('\u271A'))) expect(t.toLowerCase()).toContain(`${T.dpad.toLowerCase()} ${padName('pit')}`);
      const menus = el.querySelector('.gp-lead .gp-note')!.textContent!;
      for (const k of Object.values(MENU)) expect(menus).toMatch(new RegExp(`(^|[^A-Z])${PAD_NAMES[k]}([^A-Z]|$)`));
      expect(menus).not.toContain('{');
      for (const keys of Object.values(PAD)) for (const k of keys) expect(listed.join(' ')).toContain(PAD_NAMES[k]);
    }
  });

  it('lists no keyboard on a phone that has shown none, and does once a key has been pressed', () => {
    const lists = (hands: 'keys' | 'pad' | 'touch'): string => howTo(STRINGS.en, hands, go).textContent!;
    touch(true);
    for (const hands of ['touch', 'pad'] as const) expect(lists(hands)).not.toContain('Shift');
    expect(lists('keys')).toContain('Shift');
    touch(false);
    expect(lists('touch')).toContain('Shift');
  });

  it('shows the letters printed on the keys where the browser can say, and the usual ones where it cannot', async () => {
    const keys = (): string[] => [...howTo(STRINGS.en, 'keys', go).querySelectorAll('.gp-lead .gp-keys dt')].map(d => d.textContent!);
    await readKeys(board(AZERTY));
    expect(keys()).toEqual(expect.arrayContaining(['\u2190 \u2192 or Q D', '\u2191 or Z', 'A E', 'T']));
    await readKeys(board());
    expect(keys()).toEqual(expect.arrayContaining(['\u2190 \u2192 or A D', '\u2191 or W', 'Q E']));
    // A frame may forbid the asking.
    await readKeys({ keyboard: { getLayoutMap: () => Promise.reject(new Error('no')) } });
    expect(keyName('KeyW')).toBe('W');
  });
});

describe('a figure in words', () => {
  it('has a comma in Spanish and Catalan and a point in English', () => {
    expect(num(STRINGS.en, 3.72, 2)).toBe('3.72');
    for (const T of [STRINGS.es, STRINGS.cat]) expect(num(T, 3.72, 2)).toBe('3,72');
  });

  const pointed = /\d\.\d+\s?(s|m|km)(?![a-z])/;
  const said = (T: Strings): string[] => {
    const shelf = { best: {}, finish: {}, stops: { monza: 6.12 }, won: {}, times: null };
    const visit = { time: 14.25, parts: [4.5, 5.25, 4.5] as [number, number, number], marks: { line: 'bad', box: 'good', away: 'good', exit: 'good' } as const, cost: { line: 1.25, box: 0 }, plain: true };
    const d = { visit, had: 15.5, parts: [5.5, 5.5, 5.5] as [number, number, number], times: { gold: 13.5, silver: 14, bronze: 15 }, flawless: 13.1, medal: 'bronze' as const, won: 'bronze' as const };
    const after = { level: 'pro' as const, short: { s: 1.8, name: 'X' }, better: 2.4, visit: null };
    return [
      circuits(T, 'x', shelf as never, 'monza', go, go, go), drilled(T, 'monza', d as never, go, go, go),
      results(T, 'monza', [{ id: 'you', team: 'faenza', value: '' }], null, null, null, [null, [], null], after)
    ].map(el => el.textContent!);
  };
  it('is written so on the screens', () => {
    for (const T of [STRINGS.es, STRINGS.cat]) for (const text of said(T)) expect(text).not.toMatch(pointed);
    for (const text of said(STRINGS.en)) expect(text).toMatch(pointed);
    // What the line cost is a figure with no unit after it, on its chip.
    const chips = (T: Strings): string => markChips(T, { marks: { line: 'bad', box: 'good', away: 'good', exit: 'good' }, cost: { line: 1.25, box: 0 } }).map(el => el.textContent!).join(' ');
    expect(chips(STRINGS.es)).toContain('+1,3');
    expect(chips(STRINGS.en)).toContain('+1.3');
  });
});
