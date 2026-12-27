import { isExpanded } from './fullscreen';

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

/**
 * On a phone a start or result card can stand far taller than the game, so the
 * button that closes it is a scroll down the page, and the moment it is pressed
 * the page shrinks and leaves the player looking at whatever comes after the
 * game. This brings the play area back once the card is gone.
 */
export function wireView(root: HTMLElement, canvas: HTMLCanvasElement): void {
  const area = canvas.closest<HTMLElement>('.game-area');
  if (!area) return;
  area.addEventListener('click', event => {
    const card = (event.target as Element).closest?.('.game-overlay');
    if (!card) return;
    // Two frames: the card goes in the click, and the page is laid out after it.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!root.isConnected || isExpanded(canvas) || card.getClientRects().length) return;
      const at = area.getBoundingClientRect();
      if (!at.height) return;
      const bar = document.querySelector('.nav')?.getBoundingClientRect().bottom ?? 0;
      const readouts = root.querySelector('.game-header')?.getBoundingClientRect().top ?? at.top;
      const by = scrollToShow(at, readouts, Math.max(0, bar) + GAP, window.innerHeight - GAP);
      if (by) window.scrollBy({ top: by, behavior: 'instant' });
    }));
  });
}
