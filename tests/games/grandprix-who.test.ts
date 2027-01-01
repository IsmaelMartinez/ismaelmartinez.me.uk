/** @vitest-environment jsdom */
/** Who the player says they are: a name and a nationality, painted, listed and remembered. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bitsOf } from '../../src/games/grandprix/gl/lettering';
import { wearOf } from '../../src/games/grandprix/gl/wear';
import { createHud } from '../../src/games/grandprix/hud';
import { flagOf, isHome, NATION_IDS, paintFlag, regionOf } from '../../src/games/grandprix/nations';
import { loadSettings, saveSettings } from '../../src/games/grandprix/records';
import { createSession } from '../../src/games/grandprix/race';
import { nationName, options, raceOptions, table, who } from '../../src/games/grandprix/screens';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { STRINGS } from '../../src/games/grandprix/strings';
import { asMe, cleanName, DRIVERS, NAME_MOST, PLAYER, shortOf } from '../../src/games/grandprix/teams';
import { buildTrack } from '../../src/games/grandprix/track';

/** A sheet of paint here says only whose it was painted for. */
vi.mock('../../src/games/grandprix/gl/livery', () => ({ SPONSOR: new Proxy({}, { get: () => [''] }), paintLivery: (o: { driver: { nation: string } }) => ({ from: o.driver.nation, dispose() {} }) }));
vi.mock('../../src/games/grandprix/gl/helmets', () => ({ helmet: () => ({ dispose() {} }) }));
vi.mock('../../src/games/grandprix/gl/lettering', async load => ({ ...(await load<object>()), forgetWords: () => {} }));

const T = STRINGS.en;
const go = (): void => {};
afterEach(() => localStorage.clear());

describe('a name', () => {
  it('is trimmed, of sixteen letters at most, in whatever script', () => {
    expect(cleanName('  Marta   Puig ')).toBe('Marta Puig');
    // A space that was pasted, or typed on a Japanese keyboard, parts two words as well as any other.
    for (const gap of ['\u00a0', '\u3000', '\u202f ']) expect(cleanName(`Marta${gap}Puig`)).toBe('Marta Puig');
    expect([...cleanName('a'.repeat(40))]).toHaveLength(NAME_MOST);
    // Typed as a letter and then its accent, it is the one letter all the same.
    expect(cleanName('Nu\u0301ria')).toBe('N\u00faria');
    // A mark with no letter to stand on goes, and one that has a letter stays, however many there are.
    expect(cleanName('\u0301Ana 7\u0301\u0302')).toBe('Ana 7');
    expect(cleanName('x\u0323\u0302')).toBe('x\u0323\u0302');
    for (const name of ['Núria Gal·la', "Seán O'Brien", 'Jean-Luc', 'Ανδρέας', 'Марта', '王伟', 'अनिता']) expect(cleanName(name)).toBe(name);
  });
  it('leaves out what the lettering cannot draw, and markup with it, and is no name when nothing is left', () => {
    expect(cleanName('Marta 🏎️ ❤️ 🇪🇸 👍🏽')).toBe('Marta');
    expect(cleanName('<b>Bo</b>\n\u202e')).toBe('bBob');
    for (const nothing of ['🏎️', '...', '   ', '', undefined, 7]) expect(cleanName(nothing)).toBe('');
  });
  it('gives the tower three letters of the surname, accents and all, that are nobody else\u2019s', () => {
    expect(shortOf('Marta Puig')).toBe('PUI');
    expect(shortOf('Iñaki Muñoz')).toBe('MUÑ');
    expect(shortOf('Bo')).toBe('BO');
    // Valente has VAL, accents or no.
    for (const name of ['Marta Valls', 'Marta Vála']) expect(shortOf(name).normalize('NFD').replace(/\p{M}/gu, '')).not.toBe('VAL');
    for (const d of DRIVERS) expect(DRIVERS.map(o => o.short), d.name).not.toContain(shortOf(d.name));
  });
  it('goes on the player\u2019s car and nobody else\u2019s, and comes off again', () => {
    const c = newCareer();
    const field = asMe(entriesOf(c), 'Marta Puig', 'SCO');
    const me = field.find(e => e.player)!.driver;
    expect([me.name, me.short, me.nation, me.number, me.helmet]).toEqual(['Marta Puig', 'PUI', 'SCO', PLAYER.number, PLAYER.helmet]);
    expect(field.filter(e => !e.player)).toEqual(entriesOf(c).filter(e => !e.player));
    expect(asMe(field, '', 'CAT').find(e => e.player)!.driver).toEqual(PLAYER);
    expect(PLAYER.name).toBe('You');
  });
  it('is what the tower shows of the player, and \u201cYou\u201d until they say', () => {
    for (const [name, shown] of [['', 'Tú'], ['Marta Puig', 'PUI']] as const) {
      const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: asMe(entriesOf(newCareer()), name, 'CAT'), difficulty: 'rookie', seed: 1 });
      const hud = createHud(STRINGS.es);
      hud.bind(s, null);
      s.phase = 'live';
      hud.update(s, 10);
      expect(hud.el.querySelector('.gp-rows .me span')!.textContent).toBe(shown);
    }
  });
});

describe('the car', () => {
  it('is painted again for another flag, though the name stays', async () => {
    const owner = {};
    for (const nation of ['CAT', 'SCO']) {
      const { sheets } = await wearOf(owner, asMe(entriesOf(newCareer()).filter(e => e.player), 'Marta Puig', nation), 0, 512, async () => {});
      expect((sheets[0] as unknown as { from: string }).from).toBe(nation);
    }
  });
});

describe('what the device keeps of it', () => {
  it('is nothing at first, and Catalonia, for an old save as well', () => {
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ laps: 5 }));
    expect([loadSettings().name, loadSettings().nation, loadSettings().laps]).toEqual(['', 'CAT', 5]);
  });
  it('comes back as it was, and what was tampered with is put right', () => {
    saveSettings({ ...loadSettings(), name: 'Marta', nation: 'SCO' });
    expect([loadSettings().name, loadSettings().nation]).toEqual(['Marta', 'SCO']);
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ name: { toString: 'x' }, nation: 'constructor' }));
    expect([loadSettings().name, loadSettings().nation]).toEqual(['', 'CAT']);
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ name: `  ${'x'.repeat(99)}<` }));
    expect(loadSettings().name).toBe('x'.repeat(NAME_MOST));
  });
});

describe('the nations', () => {
  it('are a good many, each with a flag that stays on its card', () => {
    expect(NATION_IDS.length).toBeGreaterThan(40);
    for (const id of ['CAT', 'ESP', 'ENG', 'SCO', 'GBR', 'IRL', ...DRIVERS.map(d => d.nation)]) expect(NATION_IDS).toContain(id);
    for (const id of NATION_IDS) {
      const marks = flagOf(id);
      expect(marks.length, id).toBeGreaterThan(0);
      // South Africa's fork and a saltire's ends run over the edge, and are cut there.
      for (const m of marks) for (const v of 'at' in m ? m.at : m.disc) expect(Number.isFinite(v) && v >= -15 && v <= 70, `${id} ${v}`).toBe(true);
    }
  });
  it('set the Union\u2019s red saltire off to one side, and keep Brazil and Japan from being stripes', () => {
    // The red of each quarter lies to one side of its diagonal, and always the same way round, so that the whole is a pinwheel and not a mirror.
    const reds = flagOf('GBR').filter(m => 'at' in m && m.ink === '#c8102e' && m.at.length === 8).slice(0, 4) as { at: number[] }[];
    const side = reds.map(({ at: [cx, cy, ox, oy, px, py] }) => Math.sign((ox - cx) * (py - cy) - (oy - cy) * (px - cx)));
    expect(side).toEqual([1, 1, 1, 1]);
    for (const id of ['BRA', 'JPN']) expect(flagOf(id).some(m => 'disc' in m), id).toBe(true);
  });
  it('are painted from the shapes the screens draw', () => {
    const said: string[] = [];
    const c = new Proxy({} as Record<string, unknown>, { get: (_, k) => (k in _ ? _[k as string] : (...a: unknown[]) => void said.push(`${String(k)} ${a.join()}`)), set: (o, k, v) => ((o[k as string] = v), said.push(`${String(k)} ${v}`), true) });
    paintFlag(c as unknown as CanvasRenderingContext2D, 'JPN', 5, 6, 30, 20);
    expect(said).toEqual(['save ', 'translate 5,6', 'scale 0.5,0.5', 'beginPath ', 'rect 0,0,60,40', 'clip ', 'fillStyle #ffffff', 'beginPath ', 'moveTo 0,0', 'lineTo 60,0', 'lineTo 60,40', 'lineTo 0,40', 'fill ', 'fillStyle #bc002d', 'beginPath ', `arc 30,20,12,0,${Math.PI * 2}`, 'fill ', 'restore ']);
  });
  it('are named in the page\u2019s language, by the browser or by our own words', () => {
    for (const [lang, words] of Object.entries(STRINGS)) {
      const tag = lang === 'cat' ? 'ca' : lang;
      const names = NATION_IDS.map(id => nationName(words, id, tag));
      for (const [k, name] of names.entries()) expect(name && name !== regionOf(NATION_IDS[k]), `${tag} ${NATION_IDS[k]}`).toBe(true);
      expect(new Set(names).size).toBe(names.length);
    }
    expect([nationName(STRINGS.es, 'GER', 'es'), nationName(STRINGS.es, 'SCO', 'es')]).toEqual(['Alemania', 'Escocia']);
  });
  it('say whose home race it is', () => {
    expect([isHome('CAT', 'ESP'), isHome('SCO', 'GBR'), isHome('ENG', 'GBR'), isHome('ITA', 'SMR'), isHome('SCO', 'ESP'), isHome('CAT', 'GBR')]).toEqual([true, true, true, true, false, false]);
  });
});

describe('the screen that asks', () => {
  const type = (field: HTMLInputElement, value: string): void => {
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  it('keeps each answer as it is given, and puts what is typed into the page as text', () => {
    const set = loadSettings();
    let kept = 0;
    let left = 0;
    const el = who(T, set, 'en', () => kept++, () => left++);
    const field = el.querySelector('input')!;
    type(field, '<img src=x> Puig 🏎️');
    expect(set.name).toBe('img srcx Puig');
    field.dispatchEvent(new Event('change'));
    expect(field.value).toBe(set.name);
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('PUI');
    // The field takes no more than will be kept, or it would show a name that is not the one.
    expect(field.maxLength).toBe(NAME_MOST);
    const names = [...el.querySelectorAll('.gp-nation')].map(b => b.textContent!);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
    const on = (): string[] => [...el.querySelectorAll('.gp-nation[aria-pressed="true"]')].map(b => b.textContent!);
    expect(on()).toEqual(['Catalonia']);
    [...el.querySelectorAll<HTMLButtonElement>('.gp-nation')].find(b => b.textContent === 'Scotland')!.click();
    expect([set.nation, on(), kept]).toEqual(['SCO', ['Scotland'], 2]);
    // One way out, at the foot, and no red button that is not it.
    expect(el.querySelectorAll('.gp-row .gp-btn.back')).toHaveLength(1);
    expect(el.querySelectorAll('.main')).toHaveLength(0);
    el.querySelector<HTMLElement>('.gp-btn.back')!.click();
    expect(left).toBe(1);
  });
  it('is one press from the choosing of a race and from the options', () => {
    let asked = 0;
    const set = loadSettings();
    for (const el of [raceOptions(T, set, go, undefined, () => asked++), options(T, set, go, go, undefined, () => asked++)]) {
      const b = el.querySelector<HTMLElement>('.gp-who')!;
      expect(b.getAttribute('aria-label')).toBe('Driver: You, Catalonia');
      b.click();
    }
    expect(asked).toBe(2);
    expect(options(T, set, go, go, go).querySelector('.gp-who')).toBeNull();
  });
  it('names the player in a table by what they call themselves, still marked out', () => {
    const el = table({ ...T, you: 'Marta' }, [{ id: 'you', team: 'faenza', value: '' }], null);
    expect(el.querySelector('tr.me td:nth-child(2)')!.textContent).toBe('Marta');
  });
});

describe('the three letters on the car', () => {
  it('are set apart only where that does not pull a word to pieces', () => {
    for (const s of ['PUI', 'MUÑ', 'ΑΝΔ', 'МАР', 'AB2']) expect(bitsOf(s, 0.12), s).toEqual([...s]);
    // Accents that have no letter of their own to go into stay on the one they are written on.
    expect(bitsOf('x\u0323\u0302AV', 0.12)).toEqual(['x\u0323\u0302', 'A', 'V']);
    // Arabic joins and runs from the right, Hebrew runs from the right, and a Devanagari vowel sign belongs to its letter.
    for (const s of ['محم', 'דני', 'अनि']) expect(bitsOf(s, 0.12), s).toEqual([s]);
  });
});
