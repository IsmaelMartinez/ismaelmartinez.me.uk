/**
 * PRIME TIME's framebuffer. The show is drawn once a frame at the sprites'
 * own size, 684 x 444, and copied up to the page in one blit, so every pixel
 * of the picture is the same size as every other. This module owns the sizes
 * of the two canvases, which is why the cabinet does not use the engine's
 * `setupHiDpiCanvas`: there the stylesheet owns the box and the picture is
 * stretched to it, and 684 pixels stretched to 716 come out uneven.
 */
import { isExpanded } from '../engine/fullscreen';
import { CANVAS_H, CANVAS_W } from './arena';

export interface Fit {
  /** Pixels of backing store to one of the framebuffer's; always whole. */
  scale: number;
  /** The canvas's width on the page, in CSS pixels. */
  css: number;
}

/** The share of the room a whole-number scale must fill to be worth its sharp edges. */
const FILLS = 0.85;

/**
 * The canvas for a column `avail` CSS pixels wide on a screen of `dpr`
 * device pixels to one of them. Where a whole number of device pixels to one
 * of the picture's very nearly fills the column, that is what it gets, and
 * nothing is resampled. Where it would not (a phone), the picture fills the
 * column from a store up to twice too big, and the browser averages it down:
 * at under two device pixels to one of the picture's that is what keeps them
 * even.
 */
export function fitPicture(avail: number, dpr: number): Fit {
  const exact = (avail * dpr) / CANVAS_W;
  const whole = Math.floor(exact);
  if (whole >= 1 && whole / exact >= FILLS) return { scale: whole, css: (CANVAS_W * whole) / dpr };
  return { scale: Math.min(4, Math.max(1, Math.ceil(exact) + 1)), css: avail };
}

export interface Framebuffer {
  /** What the game draws on. */
  ctx: CanvasRenderingContext2D;
  /** Copies the finished frame to the page. */
  present(): void;
  /** A pointer event's place in the picture. */
  toLogical(e: { clientX: number; clientY: number }): { x: number; y: number };
}

export function createFramebuffer(canvas: HTMLCanvasElement, screen: CanvasRenderingContext2D): Framebuffer {
  const buffer = document.createElement('canvas');
  buffer.width = CANVAS_W;
  buffer.height = CANVAS_H;
  const ctx = buffer.getContext('2d', { alpha: false }) ?? screen;
  let scale = 0;

  function fit(): void {
    const box = canvas.parentElement;
    const wide = box?.clientWidth || CANVAS_W;
    // Opened to the whole screen, the height can be what runs out first.
    const tall = box && isExpanded(canvas) ? (box.clientHeight * CANVAS_W) / CANVAS_H : wide;
    const next = fitPicture(Math.min(wide, tall), window.devicePixelRatio || 1);
    canvas.style.width = `${next.css}px`;
    canvas.style.height = `${(next.css * CANVAS_H) / CANVAS_W}px`;
    if (next.scale === scale) return;
    scale = next.scale;
    canvas.width = CANVAS_W * scale;
    canvas.height = CANVAS_H * scale;
    // Resizing wipes the context, and the page: put the last frame back at once.
    screen.imageSmoothingEnabled = false;
    present();
  }
  function present(): void {
    if (ctx !== screen) screen.drawImage(buffer, 0, 0, canvas.width, canvas.height);
  }
  fit();

  // The ratio changes with zoom, which fires resize, and with a move to
  // another monitor, which fires only a media query pinned to the old ratio.
  let query: MediaQueryList | null = null;
  const onChange = () => {
    if (!canvas.isConnected) return unhook();
    fit();
    watch();
  };
  const watch = () => {
    query?.removeEventListener('change', onChange);
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    query.addEventListener('change', onChange, { once: true });
  };
  const unhook = () => {
    window.removeEventListener('resize', onChange);
    query?.removeEventListener('change', onChange);
    document.removeEventListener('astro:before-swap', unhook);
  };
  watch();
  window.addEventListener('resize', onChange);
  document.addEventListener('astro:before-swap', unhook);

  return {
    ctx,
    present,
    toLogical(e) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: 0, y: 0 };
      return { x: ((e.clientX - rect.left) * CANVAS_W) / rect.width, y: ((e.clientY - rect.top) * CANVAS_H) / rect.height };
    }
  };
}
