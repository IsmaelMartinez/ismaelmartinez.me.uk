import { isExpanded } from './fullscreen';
import { listenUntilSwap } from './listen';

/** Room left between the play area and whatever is above or below it. */
const GAP = 8;

/**
 * Which way to scroll, in pixels, so that the play area can be seen: `area` and
 * the readouts over it (`head`, their top) are where they stand in the window,
 * and `top` to `bottom` is the part of the window that nothing covers.
 */
export function scrollToShow(area: { top: number; bottom: number }, head: number, top: number, bottom: number): number {
  const fits = area.bottom - area.top <= bottom - top;
  if (fits && area.top >= top && area.bottom <= bottom) return 0;
  // Too far down the page: come up only as far as it takes.
  if (fits && area.top > top) return area.bottom - bottom;
  // Too far up it: bring the readouts back too, if they fit.
  return (area.bottom - head <= bottom - top ? head : area.top) - top;
}

function show(what: HTMLElement, head?: number): void {
  const at = what.getBoundingClientRect();
  if (!at.height) return;
  const bar = document.querySelector('.nav')?.getBoundingClientRect().bottom ?? 0;
  const by = scrollToShow(at, head ?? at.top, Math.max(0, bar) + GAP, window.innerHeight - GAP);
  if (by) window.scrollBy({ top: by, behavior: 'instant' });
}

/**
 * On a phone a start or result card can stand far taller than the game, so the
 * button that closes it is a scroll down the page, and the moment it is pressed
 * the page shrinks and leaves the player looking at whatever comes after the
 * game. This brings the play area back once the card is gone, shows a card
 * that opens from its top, and keeps the space bar from scrolling it away again.
 */
export function wireView(root: HTMLElement, canvas: HTMLCanvasElement): void {
  const area = canvas.closest<HTMLElement>('.game-area');
  if (!area) return;
  const showGame = () => show(area, root.querySelector('.game-header')?.getBoundingClientRect().top);
  area.addEventListener('click', event => {
    // The button's own listeners have run by now, so the card has gone if it is going.
    const card = (event.target as Element).closest?.('.game-overlay');
    if (!card || isExpanded(canvas) || card.getClientRects().length) return;
    showGame();
  });
  // The other way about: a card that opens over a game whose player is further
  // down the page, at its buttons, or that reaches below the fold.
  const cards = Array.from(area.querySelectorAll<HTMLElement>('.game-overlay'));
  for (const card of cards) {
    let open = card.getClientRects().length > 0;
    new MutationObserver(() => {
      const was = open;
      open = card.getClientRects().length > 0;
      if (open === was || isExpanded(canvas)) return;
      if (open) show(card);
      // Gone by itself, as when a friend joins from another device.
      else if (!cards.some(o => o.getClientRects().length)) showGame();
    }).observe(card, { attributes: true, attributeFilter: ['style', 'hidden', 'class'] });
  }
  // The space bar turns a page, which in the middle of a game takes it out of
  // sight. Only while it is being played and looked at: with a card up, further
  // down the page or on a control, the key does what it does anywhere else.
  listenUntilSwap(window, 'keydown', e => {
    if (e.key !== ' ' || (e.target !== document.body && e.target !== document.documentElement)) return;
    const at = canvas.getBoundingClientRect();
    const seen = Math.min(at.bottom, window.innerHeight) - Math.max(at.top, 0) > at.height / 2;
    const card = Array.from(area.querySelectorAll('.game-overlay')).some(o => o.getClientRects().length);
    if (seen && !card) e.preventDefault();
  });
}
