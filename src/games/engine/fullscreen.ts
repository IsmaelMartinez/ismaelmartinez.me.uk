/**
 * The button beside the sound toggles that opens a cabinet over the whole
 * screen, readouts and controls included, and closes it again. `mountCabinet`
 * wires it, so a cabinet has it by having the shared header and the shared
 * mount, and nothing of its own.
 *
 * Two things happen, and only the first is needed. The root takes the `is-full`
 * class, which is the whole layout (arcade.css) and covers the window on its
 * own. Then the browser is asked for real full screen, which hides its bars.
 * An iPhone has none to give to anything but a video and an embedded page may
 * be refused it, and in both the panel still fills the window.
 */
const FULL = 'is-full';
/** On `<html>` while a panel is open, so that the page behind it cannot scroll. */
const PAGE = 'game-full';

/** Whether a cabinet's canvas is in an opened panel, for the two that size it themselves. */
export function isExpanded(canvas: HTMLElement): boolean {
  return canvas.closest(`.${FULL}`) !== null;
}

export function wireFullscreen(root: HTMLElement, canvas: HTMLCanvasElement): void {
  const button = root.querySelector<HTMLButtonElement>('#full-btn');
  if (!button) return;
  const page = document.documentElement;
  const scroller = root.querySelector<HTMLElement>('.canvas-scroll');
  let open = false;
  let native = false;

  // The canvases fit themselves to their box on a window resize, so that is
  // the one signal every cabinet already hears.
  const refit = () => window.dispatchEvent(new Event('resize'));
  const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(refit) : null;

  function set(next: boolean): void {
    if (open === next) return;
    open = next;
    if (open && canvas.height) root.style.setProperty('--canvas-ratio', String(canvas.width / canvas.height));
    root.classList.toggle(FULL, open);
    page.classList.toggle(PAGE, open);
    button!.setAttribute('aria-pressed', String(open));
    const label = (open ? button!.dataset.fullOff : button!.dataset.fullOn) ?? '';
    button!.setAttribute('aria-label', label);
    button!.title = label;
    const area = root.querySelector('.game-area');
    if (open && area) watcher?.observe(area);
    else watcher?.disconnect();
    refit();
    if (scroller) scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;
  }

  async function expand(): Promise<void> {
    set(true);
    try {
      await root.requestFullscreen?.({ navigationUI: 'hide' });
    } catch {
      // Refused: the panel already fills the window.
    }
  }

  function shrink(): void {
    set(false);
    if (document.fullscreenElement === root) void document.exitFullscreen().catch(() => {});
  }

  button.addEventListener('click', e => {
    if (open) shrink();
    else void expand();
    // A clicked button keeps the focus, and the next Space, which is fire or
    // drop in half the cabinets, would press it again. A keyboard's own press
    // has no click count and keeps its place.
    if (e.detail > 0) button.blur();
  });

  // The browser closes its own full screen on Escape and tells nobody else.
  const onChange = () => {
    const now = document.fullscreenElement === root;
    if (native && !now) set(false);
    // Closed again before the browser had answered: give the screen straight back.
    if (now && !open) void document.exitFullscreen().catch(() => {});
    // Until this moment the box was still the browser's full screen, whatever
    // the class said, and anything measured before it was measured wrong.
    if (native !== now) refit();
    native = now;
  };
  // Without the browser's, Escape is ours, unless a prompt has just used it.
  const onKey = (e: KeyboardEvent) => {
    if (open && !native && e.key === 'Escape' && !e.defaultPrevented) shrink();
  };
  document.addEventListener('fullscreenchange', onChange);
  document.addEventListener('keydown', onKey);
  document.addEventListener(
    'astro:before-swap',
    () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('keydown', onKey);
      shrink();
    },
    { once: true }
  );
}
