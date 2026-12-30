import { isExpanded } from './fullscreen';
import { listenUntilSwap } from './listen';

/** How long a card has to have been up before Enter presses its button, so that a hand still on the game cannot. */
const SETTLE_MS = 400;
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

/** `keep` is the bottom of whatever under it has to be seen as well, if there is the room. */
function show(what: HTMLElement, head?: number, keep = 0): void {
  const { top, bottom, height } = what.getBoundingClientRect();
  if (!height) return;
  const bar = document.querySelector('.nav')?.getBoundingClientRect().bottom ?? 0;
  const from = Math.max(0, bar) + GAP;
  const to = window.innerHeight - GAP;
  const by = scrollToShow({ top, bottom: keep > bottom && keep - top <= to - from ? keep : bottom }, head ?? top, from, to);
  if (by) window.scrollBy({ top: by, behavior: 'instant' });
}

/**
 * On a phone a start or result card can stand far taller than the game, so the
 * button that closes it is a scroll down the page, and the moment it is pressed
 * the page shrinks and leaves the player looking at whatever comes after the
 * game. This brings the play area back once the card is gone, shows a card
 * that opens from its top, and keeps the space bar from scrolling it away again.
 * Controls under the picture that the game cannot be played without carry
 * `data-keep-in-view`, and come into sight with it. And Enter presses the
 * button of the card on show, so that a game played on the keyboard is started
 * and started again on it. A phone turned over in the middle of a run finds the
 * game in sight as well.
 */
export function wireView(root: HTMLElement, canvas: HTMLCanvasElement): void {
  const area = canvas.closest<HTMLElement>('.game-area');
  if (!area) return;
  const showGame = () =>
    show(
      area,
      root.querySelector('.game-header')?.getBoundingClientRect().top,
      root.querySelector('[data-keep-in-view]')?.getBoundingClientRect().bottom
    );
  area.addEventListener('click', event => {
    // The button's own listeners have run by now, so the card has gone if it is going.
    const card = (event.target as Element).closest?.('.game-overlay');
    if (!card || isExpanded(canvas) || card.getClientRects().length) return;
    showGame();
  });
  // The other way about: a card that opens over a game whose player is further
  // down the page, at its buttons, or that reaches below the fold.
  const cards = Array.from(area.querySelectorAll<HTMLElement>('.game-overlay'));
  const since = new Map<HTMLElement, number>();
  for (const card of cards) {
    let open = card.getClientRects().length > 0;
    new MutationObserver(() => {
      const was = open;
      open = card.getClientRects().length > 0;
      if (open === was) return;
      if (open) since.set(card, performance.now());
      if (isExpanded(canvas)) return;
      if (open) show(card);
      // Gone by itself, as when a friend joins from another device.
      else if (!cards.some(o => o.getClientRects().length)) showGame();
    }).observe(card, { attributes: true, attributeFilter: ['style', 'hidden', 'class'] });
  }
  // A phone turned over in the middle of a run lays the page out afresh, and
  // the game lands wherever it lands. Once the canvas has fitted itself.
  const turned = window.matchMedia?.('(orientation: portrait)');
  const onTurn = () =>
    requestAnimationFrame(() => {
      if (!isExpanded(canvas) && !cards.some(o => o.getClientRects().length)) showGame();
    });
  turned?.addEventListener('change', onTurn);
  document.addEventListener('astro:before-swap', () => turned?.removeEventListener('change', onTurn), { once: true });
  // The space bar turns a page, which in the middle of a game takes it out of
  // sight. Only while it is being played and looked at: with a card up, further
  // down the page or on a control, the key does what it does anywhere else.
  listenUntilSwap(window, 'keydown', e => {
    const on = e.target;
    const page = on === document.body || on === document.documentElement;
    // A result card may put the focus on its heading, for a screen reader.
    const words = on instanceof Element && cards.some(o => o.contains(on)) && !on.closest('a, button, input, select, textarea, summary');
    if (e.key === 'Enter' && (page || words)) return press(e);
    if (!page) return;
    if (e.key !== ' ') return;
    const at = canvas.getBoundingClientRect();
    const seen = Math.min(at.bottom, window.innerHeight) - Math.max(at.top, 0) > at.height / 2;
    const card = Array.from(area.querySelectorAll('.game-overlay')).some(o => o.getClientRects().length);
    if (seen && !card) e.preventDefault();
  });
  // Heard at the window, after the game has had the key, and kept from whoever
  // listens there next, so that what starts a run is not also a move in it.
  function press(e: KeyboardEvent): void {
    if (e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const up = cards.filter(o => o.getClientRects().length);
    // A question is answered with its own buttons.
    if (!up.length || up.some(o => o.matches('[role="alertdialog"]') || o.querySelector('[role="alertdialog"]'))) return;
    const card = up[up.length - 1];
    if (performance.now() - (since.get(card) ?? -Infinity) < SETTLE_MS) return;
    const at = card.getBoundingClientRect();
    if (at.bottom <= 0 || at.top >= window.innerHeight) return;
    // The way on, and never a way back: a card may have nothing else to press.
    const button = Array.from(card.querySelectorAll<HTMLButtonElement>('.btn-primary.btn-large')).find(b => b.getClientRects().length && !b.disabled);
    if (!button) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    button.click();
  }
}
