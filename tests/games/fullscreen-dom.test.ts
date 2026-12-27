/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createConfirmPrompt } from '../../src/games/engine/confirm';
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

const press = (key: string, repeat = false) =>
  root.dispatchEvent(new KeyboardEvent('keydown', { key, repeat, bubbles: true, cancelable: true }));

const settle = () => new Promise(done => setTimeout(done));

beforeEach(() => {
  mountHtml(`<nav><a href="/">Home</a></nav>
  <main><a id="back" href="/fun">Back</a><p id="already" inert></p><div class="game-container" id="root">
    <button id="full-btn" aria-pressed="false" data-full-on="Open" data-full-off="Close"></button>
    <div class="game-area"><canvas id="game-canvas" width="640" height="400"></canvas>
      <div id="prompt" role="alertdialog" style="display: none;"><button id="no"></button><button id="yes"></button></div>
    </div>
  </div></main><footer></footer>`);
  root = document.getElementById('root')!;
  canvas = document.querySelector('canvas')!;
  button = root.querySelector<HTMLButtonElement>('#full-btn')!;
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

  it('opens again when it is pressed before the browser has finished closing', async () => {
    button.click();
    await settle();
    document.exitFullscreen = vi.fn(() => new Promise<void>(() => {}));
    button.click();
    button.click();
    expect(isExpanded(canvas)).toBe(true);
    browserSets(null);
    await settle();
    expect(isExpanded(canvas)).toBe(true);
    expect(holder).toBe(root);
    expect(document.exitFullscreen).toHaveBeenCalledOnce();
    // And the browser's own way out still closes it afterwards.
    browserSets(null);
    expect(isExpanded(canvas)).toBe(false);
  });

  it('keeps the keys that press it from the game, and lets them press it', () => {
    const heard: string[] = [];
    const game = (e: KeyboardEvent) => heard.push(e.key);
    document.addEventListener('keydown', game);
    for (const key of [' ', 'Enter', 'ArrowLeft']) {
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      button.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(false);
    }
    press(' ');
    document.removeEventListener('keydown', game);
    expect(heard).toEqual(['ArrowLeft', ' ']);
  });

  it('fills the window where the browser refuses, and Escape closes that', async () => {
    root.requestFullscreen = vi.fn(async () => Promise.reject(new TypeError('refused')));
    button.click();
    await settle();
    expect(isExpanded(canvas)).toBe(true);
    press('Escape');
    expect(isExpanded(canvas)).toBe(false);
  });

  it('closes on Escape without the game hearing it, even one that listens first on the way down', () => {
    Object.defineProperty(root, 'requestFullscreen', { configurable: true, value: undefined });
    const heard: string[] = [];
    const game = (e: KeyboardEvent) => heard.push(e.key);
    window.addEventListener('keydown', game, true);
    button.click();
    press('p');
    press('Escape');
    expect(isExpanded(canvas)).toBe(false);
    expect(heard).toEqual(['p']);
    press('Escape');
    expect(heard).toEqual(['p', 'Escape']);
    window.removeEventListener('keydown', game, true);
  });

  it('takes a held Escape as one press, which the game does not hear the rest of', () => {
    Object.defineProperty(root, 'requestFullscreen', { configurable: true, value: undefined });
    const heard: string[] = [];
    const game = (e: KeyboardEvent) => heard.push(e.key);
    document.addEventListener('keydown', game);
    button.click();
    press('Escape');
    press('Escape', true);
    press('ArrowLeft', true);
    expect(isExpanded(canvas)).toBe(false);
    expect(heard).toEqual(['ArrowLeft']);
    document.removeEventListener('keydown', game);
  });

  it('leaves Escape to an open prompt, and takes the next one', () => {
    Object.defineProperty(root, 'requestFullscreen', { configurable: true, value: undefined });
    let asking = false;
    const prompt = createConfirmPrompt({
      overlay: document.getElementById('prompt')!,
      opener: document.createElement('button'),
      confirm: document.getElementById('yes') as HTMLButtonElement,
      cancel: document.getElementById('no') as HTMLButtonElement,
      canOpen: () => true,
      isOpen: () => asking,
      onOpen: () => (asking = true),
      onCancel: () => (asking = false),
      onConfirm: () => {}
    });
    button.click();
    prompt.open();
    press('Escape');
    expect(asking).toBe(false);
    press('Escape', true);
    expect(isExpanded(canvas)).toBe(true);
    press('Escape');
    expect(isExpanded(canvas)).toBe(false);
  });

  it('puts the page behind it out of reach, and gives back only what it took', () => {
    const inert = () => [...document.querySelectorAll('[inert]')].map(el => el.id || el.tagName);
    expect(inert()).toEqual(['already']);
    button.click();
    expect(inert()).toEqual(['NAV', 'back', 'already', 'FOOTER']);
    button.click();
    expect(inert()).toEqual(['already']);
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
