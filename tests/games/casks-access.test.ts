// @vitest-environment jsdom
/** The keys the site keeps for itself, and who a screen reader is told is speaking. */
import { describe, expect, it } from 'vitest';
import { keptFromGame, speakerOf } from '../../src/games/casks/access';
import { LINES } from '../../src/games/casks/lines';
import { createStory, type Speaker } from '../../src/games/casks/story';
import type { Spot } from '../../src/games/casks/places';
import { HEADS } from '../../src/games/casks/places';

describe('Two Casks: whose key it is', () => {
  document.body.innerHTML = `<button id="theme"></button><button id="menu"></button><a href="#">es</a>
    <div id="casks-root"><div class="game-header"><button id="mute"></button></div><button id="skip-btn"><span></span></button>
    <button id="hint"></button><p id="speech" tabindex="-1"></p></div>`;
  const root = document.getElementById('casks-root')!;
  const kept = (q: string) => keptFromGame(document.querySelector(q)!, root);

  it('leaves a control of the site, and the header and the way past, their keys', () => {
    for (const q of ['#theme', '#menu', 'a', '#mute', '#skip-btn span']) expect(kept(q), q).toBe(true);
  });

  it('goes on with the talk from anywhere in the game, or with nothing in hand', () => {
    for (const q of ['body', '#hint', '#speech', '#casks-root']) expect(kept(q), q).toBe(false);
  });
});

describe('Two Casks: who is speaking', () => {
  const name = (lang: keyof typeof LINES, who: Speaker, more: Partial<ReturnType<typeof createStory>> = {}) =>
    speakerOf(who, { ...createStory(), ...more }, LINES[lang], (spot: Spot) => LINES[lang][`spot.${spot}` as 'spot.cow']);

  it('has a name in every language for everybody who has a voice, and none for what is only told', () => {
    const all = new Set<Speaker>(['paco', 'fernando', ...Object.values(HEADS).flatMap(h => Object.keys(h) as Speaker[]), 'mum', 'sheep', 'remei', 'carme']);
    for (const lang of ['en', 'es', 'cat'] as const) {
      for (const who of all) expect(name(lang, who), `${lang} ${who}`).toBeTruthy();
      expect(name(lang, 'title')).toBeNull();
    }
  });

  it('names nobody before the sentence line would', () => {
    expect(name('en', 'fernando')).toBe('A voice in Paco’s head');
    expect(name('en', 'fernando', { place: 'night' })).toBe('Fernando');
    expect(name('en', 'gordon')).toBe('Somebody in the rafters');
    expect(name('en', 'remei', { flags: { angels: true } })).toBe('An angel');
    expect(name('es', 'carme')).toBe('La madre de Núria');
    expect(name('cat', 'granny', { place: 'pub' })).toBe('La taula quatre');
    expect(name('cat', 'granny', { place: 'butcher' })).toBe('La velleta del dòmino');
    expect(name('en', 'crab', { place: 'deck' })).toBe('The waiter');
  });
});
