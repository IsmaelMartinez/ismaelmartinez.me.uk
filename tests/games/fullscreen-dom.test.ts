/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isExpanded, wireFullscreen } from '../../src/games/engine/fullscreen';
import { useTranslations } from '../../src/i18n/translations';
import { mountHtml } from './dom-helpers';

let root: HTMLElement;
let canvas: HTMLCanvasElement;
let button: HTMLButtonElement;
let resizes: number;
const countResize = () => resizes++;

/** The browser's side of it: which element has the screen, and the event. */
let holder: Element | null;
const browserSets = (el: Element | null) => {
  holder = el;
  document.dispatchEvent(new Event('fullscreenchange'));
};

const settle = () => new Promise(done => setTimeout(done));

beforeEach(() => {
  mountHtml(`<div class="game-container" id="root">
    <button id="full-btn" aria-pressed="false" data-full-on="Open" data-full-off="Close"></button>
    <div class="game-area"><canvas id="game-canvas" width="640" height="400"></canvas></div>
  </div>`);
  root = document.getElementById('root')!;
  canvas = document.querySelector('canvas')!;
  button = document.querySelector('button')!;
  holder = null;
  resizes = 0;
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => holder });
  document.exitFullscreen = vi.fn(async () => browserSets(null));
  root.requestFullscreen = vi.fn(async () => browserSets(root));
  window.addEventListener('resize', countResize);
  wireFullscreen(root, canvas);
});

afterEach(() => {
  document.dispatchEvent(new Event('astro:before-swap'));
  window.removeEventListener('resize', countResize);
});

describe('the full-screen button', () => {
  it('opens the panel, says so, and closes it again', async () => {
    button.click();
    await settle();
    expect(root.requestFullscreen).toHaveBeenCalledOnce();
    expect(isExpanded(canvas)).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('Close');
    expect(root.style.getPropertyValue('--canvas-ratio')).toBe('1.6');

    button.click();
    await settle();
    expect(document.exitFullscreen).toHaveBeenCalledOnce();
    expect(isExpanded(canvas)).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('Open');
    expect(document.documentElement.className).not.toContain('game-full');
  });

  it('closes the panel when the browser leaves full screen by itself, and measures after it has', async () => {
    button.click();
    await settle();
    resizes = 0;
    let shownAtLast = true;
    const look = () => (shownAtLast = holder === root);
    window.addEventListener('resize', look);
    browserSets(null);
    window.removeEventListener('resize', look);
    expect(isExpanded(canvas)).toBe(false);
    expect(resizes).toBeGreaterThan(0);
    expect(shownAtLast).toBe(false);
  });

  it('measures again once the browser has really let go of the screen', async () => {
    button.click();
    await settle();
    document.exitFullscreen = vi.fn(async () => {});
    button.click();
    resizes = 0;
    browserSets(null);
    expect(resizes).toBe(1);
  });

  it('gives the screen back when it was closed before the browser answered', () => {
    root.requestFullscreen = vi.fn(() => new Promise<void>(() => {}));
    button.click();
    button.click();
    expect(isExpanded(canvas)).toBe(false);
    browserSets(root);
    expect(document.exitFullscreen).toHaveBeenCalledOnce();
    expect(holder).toBe(null);
  });

  it('fills the window where the browser refuses, and Escape closes that', async () => {
    root.requestFullscreen = vi.fn(async () => Promise.reject(new TypeError('refused')));
    button.click();
    await settle();
    expect(isExpanded(canvas)).toBe(true);
    const spent = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    spent.preventDefault();
    document.dispatchEvent(spent);
    expect(isExpanded(canvas)).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(isExpanded(canvas)).toBe(false);
  });

  it('fills the window where there is no full screen to ask for, as on an iPhone', async () => {
    Object.defineProperty(root, 'requestFullscreen', { configurable: true, value: undefined });
    button.click();
    await settle();
    expect(isExpanded(canvas)).toBe(true);
  });

  it('lets go of the focus after a mouse click, so that Space goes to the game, and keeps it for a keyboard', () => {
    button.focus();
    button.dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(document.activeElement).not.toBe(button);
    button.focus();
    button.dispatchEvent(new MouseEvent('click', { detail: 0 }));
    expect(document.activeElement).toBe(button);
  });

  it('gives the page back when the visitor goes elsewhere', () => {
    button.click();
    document.dispatchEvent(new Event('astro:before-swap'));
    expect(document.documentElement.className).not.toContain('game-full');
  });

  it('has its words in all three languages', () => {
    const words = (['en', 'es', 'cat'] as const).map(l => useTranslations(l)('fun.arcade.fullOff'));
    expect(new Set(words).size).toBe(3);
  });
});
