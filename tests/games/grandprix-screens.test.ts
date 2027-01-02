/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { circuits, field, grid, hub, options, showroom, howTo, ask, lost, seasonEnd, wantsHome, type Row } from '../../src/games/grandprix/screens';
import { ENGINE_CREDIT } from '../../src/games/grandprix/engines';
import { MUSIC_CREDITS } from '../../src/games/grandprix/soundtrack';
import { STRINGS } from '../../src/games/grandprix/strings';
import { newCareer, standings } from '../../src/games/grandprix/season';
import { loadSettings } from '../../src/games/grandprix/records';
import { DRIVERS, type Driver } from '../../src/games/grandprix/teams';

// jsdom has no layout, and so nothing to scroll.
Element.prototype.scrollIntoView = () => {};
const T = STRINGS.en;
const go = (): void => {};
const ids = standings(newCareer()).filter(r => r.id !== 'you');
/** A field with the player in the given place, counted from nought. */
const rowsWith = (at: number): Row[] => {
  const rows = ids.map(r => ({ id: r.id, team: r.team, value: '' }));
  rows.splice(at, 0, { id: 'you', team: 'faenza', value: '' });
  return rows;
};
const places = (table: Element): number[] => [...table.querySelectorAll('tr')].filter(r => !r.hidden).map(r => Number(r.cells[0].textContent));

describe('the screens of the Grand Prix', () => {
  it('shows two full columns on a short screen wherever the player finished', () => {
    for (let at = 0; at < 16; at++) {
      const [first, second] = [...field(T, rowsWith(at), null).querySelectorAll('.gp-brisk table')].map(places);
      expect(first).toEqual([1, 2, 3, 4, 5]);
      expect(second).toHaveLength(5);
      expect(Math.min(...second)).toBeGreaterThan(5);
      expect([...first, ...second]).toContain(at + 1);
    }
  });

  it('shows everybody once on a tall one', () => {
    const [first, second] = [...grid(T, 'monza', rowsWith(9), null, 0, go, go).querySelectorAll('.gp-full table')].map(places);
    expect([...first, ...second]).toEqual(Array.from({ length: 16 }, (_, k) => k + 1));
  });

  it('gives Escape and the gamepad one way back out of every screen that has one', () => {
    let left = 0;
    const back = (): void => void left++;
    const set = loadSettings();
    const crew = (): Driver[] => DRIVERS.slice(0, 2);
    const all = [
      hub(T, newCareer(), undefined, set, () => false, { named: null, rival: go, change: go, qualify: go, race: go, options: go, back }),
      options(T, set, go, back), showroom(T, 'verdant', { pick: go, look: go, hear: go, step: go, take: go, back, crew }).el, showroom(T, 'verdant', { pick: go, look: go, hear: go, step: go, take: null, back, crew }).el, howTo(T, 'keys', back), ask('', 'yes', 'no', go, back),
      lost(T, go, back), lost(T, null, back), seasonEnd(T, newCareer(), 'rookie', go, back)
    ];
    for (const el of all) {
      const found = el.querySelectorAll<HTMLElement>('.gp-btn.back');
      expect(found).toHaveLength(1);
      found[0].click();
    }
    expect(left).toBe(all.length);
  });

  it('names the qualifying lap by a word that is not the one for a table, short enough to stand beside the place', () => {
    for (const T of Object.values(STRINGS)) {
      expect(['Clasificación', 'Classificació', T.standings]).not.toContain(T.quali);
      expect(T.quali.length).toBeLessThan(16);
    }
  });
  describe('the whole screen of an iPhone', () => {
    const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    afterEach(() => void vi.unstubAllGlobals());
    it('is told of on one, in every language, and nowhere else', () => {
      const says = (words: typeof T): boolean => howTo(words, 'touch', go).textContent!.includes(words.homeScreen);
      for (const words of Object.values(STRINGS)) expect(says(words)).toBe(false);
      vi.stubGlobal('navigator', { userAgent: iPhone, standalone: false });
      for (const words of Object.values(STRINGS)) expect(says(words)).toBe(true);
    });
    it('is not told of to somebody who has it already, on an iPad, or in a page inside a page', () => {
      expect(wantsHome({ userAgent: iPhone }, false)).toBe(true);
      expect(wantsHome({ userAgent: iPhone, standalone: true }, false)).toBe(false);
      expect(wantsHome({ userAgent: iPhone }, true)).toBe(false);
      expect(wantsHome({ userAgent: iPhone.replace('iPhone; CPU iPhone', 'iPad; CPU') }, false)).toBe(false);
    });
  });
  it('credits the recordings where they are heard, in every language', () => {
    for (const words of Object.values(STRINGS)) {
      const el = howTo(words, 'keys', go).querySelector('.gp-credits')!;
      const links = [...el.querySelectorAll('a')].map(q => q.getAttribute('href'));
      expect(links).toEqual(expect.arrayContaining([ENGINE_CREDIT.source, ENGINE_CREDIT.licence]));
      for (const owed of [...MUSIC_CREDITS.flatMap(q => [...q.titles, q.name, q.licence[0]]), words.musicCut, ENGINE_CREDIT.text, ENGINE_CREDIT.free, words.engineCut]) expect(el.textContent).toContain(owed);
    }
  });

  it('keeps the figures one comes for where a short screen has room for a single row of them', () => {
    const shelf = { best: { monza: 90 }, finish: { monza: 2 }, stops: { monza: 6.1 }, won: {}, wet: () => true };
    const el = circuits(T, 'Race', shelf as never, 'monza', go, go, go);
    const [all, least] = ['.gp-facts > div', '.gp-facts > .least'].map(q => [...el.querySelectorAll(`${q} dt`)].map(d => d.textContent));
    expect(all).toHaveLength(4);
    expect(all.filter(t => !least.includes(t))).toEqual([T.bestFinish, T.yourBest]);
  });
});
