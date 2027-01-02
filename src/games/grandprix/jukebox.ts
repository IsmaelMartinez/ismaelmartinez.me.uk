/** What is playing, in the options, and on to the next one. The music is switched on and off by the button in the corner. */
import { h } from './dom';
import { artistOf, type Soundtrack } from './soundtrack';
import type { Strings } from './strings';

export interface Jukebox {
  el: HTMLElement;
  /** Every frame: a track ends by itself, and the button in the corner switches the music off. */
  update(): void;
}

export function createJukebox(T: Strings, o: { music: Pick<Soundtrack, 'now' | 'skip'>; on(): boolean }): Jukebox {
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
    deck.hidden = !on;
    title.textContent = tune?.title ?? '';
    artist.textContent = tune ? artistOf(tune) : '';
  }
  update();
  return { el: h('div', { class: 'gp-jukebox' }, deck), update };
}
