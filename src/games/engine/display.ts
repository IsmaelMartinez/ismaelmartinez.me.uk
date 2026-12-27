/**
 * Calls `refit` whenever the canvas may cover a different number of device
 * pixels. devicePixelRatio changes with browser zoom (which fires resize) but
 * also when the window moves to a different-DPR monitor at the same CSS size,
 * which fires no resize: a matchMedia query pinned to the current ratio is the
 * only reliable signal for that, re-armed after every change. A ClientRouter
 * swap replaces the canvas, so the listeners unhook themselves (on swap, or on
 * the next change) rather than holding the old game alive.
 */
export function watchDisplay(canvas: HTMLCanvasElement, refit: () => void): void {
  let mq: MediaQueryList | null = null;
  const onChange = () => {
    if (!canvas.isConnected) {
      unhook();
      return;
    }
    refit();
    arm();
  };
  const arm = () => {
    const query = `(resolution: ${window.devicePixelRatio || 1}dppx)`;
    // Still armed on a query that matches the current ratio (the common case
    // for the many resize events of a window drag), so don't rebuild it.
    if (mq?.matches && mq.media === query) return;
    mq?.removeEventListener('change', onChange);
    mq = window.matchMedia(query);
    mq.addEventListener('change', onChange, { once: true });
  };
  const unhook = () => {
    window.removeEventListener('resize', onChange);
    mq?.removeEventListener('change', onChange);
    document.removeEventListener('astro:before-swap', unhook);
  };
  arm();
  window.addEventListener('resize', onChange);
  document.addEventListener('astro:before-swap', unhook);
}
