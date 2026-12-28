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
  /** Between asking the browser to close its full screen and hearing that it has. */
  let leaving = false;
  /** What this put out of reach, to be given back exactly. */
  let covered: HTMLElement[] = [];

  /**
   * The page behind an open panel is out of sight and has to be out of reach
   * too, or Tab walks off the last button into links nobody can see.
   */
  function cover(): void {
    for (let at: HTMLElement | null = root; at && at !== document.body; at = at.parentElement) {
      for (const other of at.parentElement?.children ?? []) {
        if (other === at || !(other instanceof HTMLElement) || other.hasAttribute('inert')) continue;
        other.setAttribute('inert', '');
        covered.push(other);
      }
    }
  }

  function uncover(): void {
    for (const other of covered) other.removeAttribute('inert');
    covered = [];
  }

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
    if (open) cover();
    else uncover();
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
    // Still closing from the last press: asked for now it would be closed with
    // it, so it is asked for once that is over (onChange).
    if (leaving) return;
    try {
      await root.requestFullscreen?.({ navigationUI: 'hide' });
    } catch {
      // Refused: the panel already fills the window.
    }
  }

  function shrink(): void {
    set(false);
    if (document.fullscreenElement === root) leave();
  }

  function leave(): void {
    if (leaving) return;
    leaving = true;
    document.exitFullscreen().catch(() => (leaving = false));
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
    const was = native;
    native = document.fullscreenElement === root;
    if (was === native) return;
    if (native) {
      // Closed again before the browser had answered: give the screen straight back.
      if (!open) leave();
    } else if (leaving) {
      leaving = false;
      if (open) void expand();
    } else {
      set(false);
    }
    // Until this moment the box was still the browser's full screen, whatever
    // the class said, and anything measured before it was measured wrong.
    refit();
  };
  // Without the browser's, Escape is ours, and does what it does there: it
  // closes the panel and the game never hears it, though in half the cabinets
  // it is also pause. So it is caught on the way down, before any of them;
  // mountCabinet wires this first. An open prompt keeps it, as its way out.
  const onKey = (e: KeyboardEvent) => {
    // Pressing the button is not also a hard drop or a shot. Its own click is
    // the browser's doing and still comes.
    if (e.target === button && (e.key === ' ' || e.key === 'Enter')) {
      e.stopImmediatePropagation();
      return;
    }
    if (e.key !== 'Escape') return;
    // Held down, it is still one press: its repeats would pause the game behind
    // the panel it has just closed, or close the panel behind a prompt.
    if (e.repeat) {
      e.stopImmediatePropagation();
      return;
    }
    if (!open || native || asking()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    shrink();
  };
  const asking = () =>
    root.querySelector('dialog[open]') !== null ||
    [...root.querySelectorAll<HTMLElement>('[role="alertdialog"]')].some(
      prompt => !prompt.closest('[hidden], [style*="display: none"], [style*="display:none"]')
    );
  document.addEventListener('fullscreenchange', onChange);
  window.addEventListener('keydown', onKey, true);
  document.addEventListener(
    'astro:before-swap',
    () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey, true);
      shrink();
    },
    { once: true }
  );
}
