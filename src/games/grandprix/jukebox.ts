/** The music in the options and on the pause menu: on or off, what is playing, and on to the next one. */
import { h } from './dom';
import { artistOf, type Soundtrack } from './soundtrack';
import type { Strings } from './strings';

export interface Jukebox {
  el: HTMLElement;
  /** Every frame: a track ends by itself, and the button in the corner switches the same music. */
  update(): void;
}

export function createJukebox(T: Strings, o: { music: Pick<Soundtrack, 'now' | 'skip'>; on(): boolean; flip(): void }): Jukebox {
  const flag = h('button', { type: 'button', class: 'gp-set gp-flag', role: 'switch', onclick: () => (o.flip(), update()) }, h('span', {}, T.musicCredit), h('i', { 'aria-hidden': 'true' }));
  const [title, artist] = [h('b'), h('small')];
  const next = h('button', { type: 'button', class: 'gp-btn', onclick: () => (o.music.skip(), update()) }, T.nextTrack);
  const deck = h('div', { class: 'gp-tune' }, h('p', {}, title, ' ', artist), next);
  let shown = '';
  function update(): void {
    const on = o.on();
    const tune = o.music.now();
    const now = `${on}${tune?.url}`;
    if (now === shown) return;
    shown = now;
    flag.setAttribute('aria-checked', String(on));
    deck.hidden = !on;
    title.textContent = tune?.title ?? '';
    artist.textContent = tune ? artistOf(tune) : '';
  }
  update();
  return { el: h('div', { class: 'gp-jukebox' }, flag, deck), update };
}
