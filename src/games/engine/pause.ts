import { listenUntilSwap } from './listen';

/**
 * A run held still. P or Escape, the header's `#pause-btn`, and leaving the tab
 * or the window all pause it, and a tap on the picture goes on, for a phone has no P to press.
 * Without the last two a call or a notification on a phone puts the player
 * straight back into a moving game.
 */
export interface Pause {
  readonly on: boolean;
  set(on: boolean): void;
}

export function createPause(
  canvas: HTMLCanvasElement,
  /** Whether there is a run to hold: asked only on the way in. */
  running: () => boolean,
  changed: (on: boolean) => void
): Pause {
  const button = document.getElementById('pause-btn');
  let on = false;
  function set(next: boolean): void {
    if (next === on || (next && !running())) return;
    on = next;
    button?.setAttribute('aria-pressed', String(on));
    changed(on);
  }

  listenUntilSwap(document, 'keydown', e => {
    // A held key repeats, and a repeat would undo what the press did.
    if (!e.repeat && (e.key === 'p' || e.key === 'P' || e.key === 'Escape')) set(!on);
  });
  const onHide = () => {
    if (document.hidden) set(true);
  };
  document.addEventListener('visibilitychange', onHide);
  document.addEventListener('astro:before-swap', () => document.removeEventListener('visibilitychange', onHide), { once: true });
  // Another window in front of this one gets the keys, though the page can still be seen.
  listenUntilSwap(window, 'blur', () => set(true));
  button?.addEventListener('click', e => {
    set(!on);
    // A mouse or a thumb leaves the button behind, so that the next space bar is a move again.
    if (e.detail) button.blur();
  });
  // From the keyboard, Space and Enter press the button and are not also a move.
  button?.addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === 'Enter') e.stopPropagation();
  });
  // The tap that goes on is not also a move. A press that turns into a scroll
  // has no click, and must not leave this waiting for the next tap's.
  const swallow = (e: Event) => e.stopImmediatePropagation();
  canvas.addEventListener('pointerdown', () => {
    canvas.removeEventListener('click', swallow, true);
    if (!on) return;
    set(false);
    canvas.addEventListener('click', swallow, { capture: true, once: true });
  });

  return {
    get on() {
      return on;
    },
    set
  };
}

/** The two bars on a dark disc, for a cabinet that pauses with no words. */
export function drawPauseMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = 'rgba(13, 17, 28, 0.9)';
  ctx.beginPath();
  ctx.arc(x, y, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 14, y - 18, 9, 36);
  ctx.fillRect(x + 5, y - 18, 9, 36);
}
