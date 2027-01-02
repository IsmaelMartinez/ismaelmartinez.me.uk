/** @vitest-environment jsdom */
/**
 * Time attack: a ghost that never hides the road, one's own best on the board, a void lap that says so, and a card on the way out.
 * The screens and the session are the game's own; only the drawing is stood in for, and the laps are a yard long.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lapTime, fill } from '../../src/games/grandprix/dom';
import { ROWS } from '../../src/games/grandprix/layout';
import { ghostShow } from '../../src/games/grandprix/feel';
import { aimAt, medalTimes } from '../../src/games/grandprix/medals';
import { STRINGS } from '../../src/games/grandprix/strings';
import { buildTrack } from '../../src/games/grandprix/track';
import type { Session } from '../../src/games/grandprix/race';

const ghosts: unknown[][] = [];
vi.mock('../../src/games/grandprix/gl/land', () => ({ loadLand: async () => {} }));
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    return {
      busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      fleet: { ghost: (...a: unknown[]) => void ghosts.push(a), views: Array.from({ length: 16 }, () => ({ ride: [0], root: {} })) },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 3, z: 4 } } },
      load: async () => {}, recast: async () => {}, resize: nothing, frame: nothing, strike: nothing, cut: nothing, film: nothing, dispose: nothing, leave: nothing
    };
  }
}));

const T = STRINGS.en;
const times = medalTimes(buildTrack('monza'));
const root = (): HTMLElement => document.querySelector('#gp')!;
const wait = (ms = 300): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const button = (text: string): HTMLElement | undefined => [...root().querySelectorAll('button')].find(q => q.textContent!.includes(text));
const press = async (text: string): Promise<void> => {
  const b = button(text);
  if (!b) throw new Error(`no ${text} in ${root().textContent}`);
  b.click();
  await wait();
};
const key = async (code: string): Promise<void> => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
  await wait();
};

/** The lap that is to be over at the next step. */
let due: { time: number; off?: boolean } | null = null;
let seen: Session | null = null;
const lap = async (time: number, off = false): Promise<void> => {
  due = { time, off };
  await wait();
  expect(due).toBeNull();
};
const board = (): string[] => [...root().querySelectorAll('.gp-aims p')].map(p => `${p.className.trim()}: ${p.textContent}`);
const clock = (): HTMLElement => root().querySelector<HTMLElement>('.gp-clock b')!;
const split = (): HTMLElement => root().querySelector<HTMLElement>('.gp-lap b')!;
const drive = async (): Promise<void> => {
  document.body.innerHTML = '<div id="gp"></div>';
  vi.resetModules();
  const { initGrandPrix } = await import('../../src/games/grandprix/game');
  initGrandPrix(root(), T, s => {
    seen = s;
    if (due && s.phase === 'live') {
      const me = s.cars[s.player];
      Object.assign(me, { lap: 0, dist: s.track.length - 0.01, vx: 40, lapStart: s.time - due.time });
      s.cleanLap = !due.off;
      due = null;
    }
    // Standing on the brakes, so that it stays on the road it was put down on.
    return { steer: 0, throttle: 0, brake: 1, boost: false };
  });
  await wait(500);
  await press(T.trial);
  await press(T.drive);
  for (let k = 0; k < 40 && seen?.phase !== 'live'; k++) await wait(500);
  expect(seen?.phase).toBe('live');
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
  Element.prototype.scrollIntoView = () => {};
  localStorage.clear();
  localStorage.setItem('arcade-gp-settings', JSON.stringify({ circuit: 'monza', weather: 'dry' }));
  [due, seen] = [null, null];
  ghosts.length = 0;
});
afterEach(() => {
  document.dispatchEvent(new Event('astro:before-swap'));
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the ghost', () => {
  it('is all but gone by the car or by the eye, whole from afar, and never jumps on the way', () => {
    expect(ghostShow(0, 7)).toBeLessThan(0.1);
    // Behind the car, which puts it right before the camera.
    expect(ghostShow(6, 1)).toBeLessThan(0.1);
    expect(ghostShow(40, 47)).toBe(1);
    // From the seat, where car and eye are one.
    expect(ghostShow(3, 3)).toBeLessThan(0.1);
    let last = ghostShow(0, 7);
    for (let d = 0.25; d <= 40; d += 0.25) {
      const now = ghostShow(d, d + 7);
      expect(now).toBeGreaterThanOrEqual(last);
      expect(now - last).toBeLessThan(0.05);
      last = now;
    }
  });

  it('is told where the player and the camera are', async () => {
    localStorage.setItem('arcade-gp-ghost-2-monza', JSON.stringify(Array.from({ length: 400 }, () => 1)));
    localStorage.setItem('arcade-gp-laps-2', JSON.stringify({ monza: 60 }));
    await drive();
    await lap(1000);
    const [at, car, eye] = ghosts.filter(a => a[0]).at(-1)!;
    expect(at).toMatchObject({ x: 1 });
    expect(car).toBe(seen!.cars[seen!.player]);
    expect(eye).toMatchObject({ x: 3, z: 4 });
  }, 30000);
});

describe('what there is to drive for', () => {
  it('is one\'s own best while bronze is a long way off, and a medal otherwise', () => {
    expect(aimAt(times, null)).toEqual({ medal: 'bronze', own: false });
    expect(aimAt(times, times.bronze + 8)).toEqual({ medal: 'bronze', own: true });
    expect(aimAt(times, times.bronze + 0.5)).toEqual({ medal: 'bronze', own: false });
    expect(aimAt(times, times.bronze - 0.5)).toEqual({ medal: 'silver', own: false });
    expect(aimAt(times, times.gold - 1)).toEqual({ medal: null, own: true });
  });

  it('is on the board while driving, with one\'s own best under the medals', async () => {
    const slow = times.bronze + 9;
    localStorage.setItem('arcade-gp-laps-2', JSON.stringify({ monza: slow }));
    await drive();
    expect(board()).toHaveLength(4);
    expect(board()[3]).toBe(`mine on: ${T.best}${lapTime(slow)}`);
    expect(board()[2]).not.toContain(' on:');
    // Nearly at bronze it is bronze that is driven for, and one's own stays up.
    await lap(times.bronze + 0.4);
    expect(board()[2]).toMatch(/^bronze on:/);
    expect(board()[3]).toMatch(/^mine: /);
  }, 30000);

  it('has no best of one\'s own to show before there is one', async () => {
    await drive();
    expect(board()).toHaveLength(3);
    await lap(times.bronze + 9);
    expect(board()).toHaveLength(4);
  }, 30000);
});

describe('the board on a phone', () => {
  it('sets four rows in the room of three, which is all the layout gives it', () => {
    const css = readFileSync('src/games/grandprix/ui.css', 'utf8');
    const em = Number(/\.gp-aims:has\(p:nth-child\(4\)\) p \{ height: ([\d.]+)em/.exec(css)?.[1]);
    expect(em * 4).toBeLessThanOrEqual(ROWS.phone * 1.5);
    expect(css).toMatch(/:is\(\.gp-at-side, \.gp-at-tall\) \.gp-aims:has/);
  });
});

describe('a void lap', () => {
  it('says so as it happens, once, and is never shown as if it counted', async () => {
    await drive();
    await lap(90);
    await wait(4000);
    seen!.cleanLap = false;
    await wait();
    expect(split().textContent).toBe(T.lapVoid);
    expect(split().className).toBe('bad');
    expect(clock().className).toBe('lost');
    // The once: after its moment the place is empty again, with no figure for how the lap compares.
    await wait(5000);
    expect(split().textContent).toBe('');
    // Nor is a sector of it timed against anything.
    const me = seen!.cars[seen!.player];
    me.dist = (me.lap + 0.4) * seen!.track.length;
    await wait();
    expect(seen!.sector).toBeGreaterThan(0);
    expect(split().textContent).toBe('');
    await lap(70, true);
    expect(clock().textContent).toBe(lapTime(70));
    expect(clock().className).toBe('lost');
    expect(split().textContent).toBe(T.lapVoid);
    expect(board()[3]).toContain(lapTime(90));
    expect(localStorage.getItem('arcade-gp-laps-2')).toContain('90');
    // And the next one is a clean slate.
    await wait(4000);
    expect(clock().className).toBe('');
  }, 30000);
});

describe('the gap to a medal, in Catalan', () => {
  it('never puts "de" before a vowel, which gold would have done', () => {
    const cat = STRINGS.cat;
    for (const medal of [cat.medalGold, cat.medalSilver, cat.medalBronze]) expect(fill(cat.forMedal, { s: '1.41', medal: medal.toLowerCase() })).not.toMatch(/\bde [aeiou]/);
  });
});

describe('leaving', () => {
  const leave = async (): Promise<void> => {
    await key('Escape');
    await press(T.quitTrial);
  };

  it('shows what was done, and one press goes on', async () => {
    localStorage.setItem('arcade-gp-laps-2', JSON.stringify({ monza: times.bronze + 12 }));
    await drive();
    await lap(times.bronze + 9);
    await lap(50, true);
    // Kept as it happened, so a shut tab loses nothing.
    const stored = localStorage.getItem('arcade-gp-laps-2')!;
    expect(JSON.parse(stored).monza).toBeCloseTo(times.bronze + 9, 1);
    await leave();
    const card = root().querySelector('.gp-screen')!.textContent!;
    const best = JSON.parse(stored).monza as number;
    expect(card).toContain(`${T.lapsDriven}2 (${fill(T.lapsVoid, { n: 1 })})`);
    expect(card).toContain(`${T.yourBest}${lapTime(best)}`);
    expect(card).toContain(fill(T.beatOwn, { time: lapTime(best) }));
    expect(card).toContain(fill(T.forMedal, { s: (best - times.bronze).toFixed(2), medal: T.medalBronze.toLowerCase() }));
    expect(card).toContain('\u22123.00');
    expect(card).not.toContain(lapTime(50));
    await press(T.toMenu);
    expect(button(T.trial)).toBeDefined();
  }, 30000);

  it('cheers nothing where no lap counted', async () => {
    await drive();
    await lap(80, true);
    await leave();
    const card = root().querySelector('.gp-screen')!.textContent!;
    expect(card).toContain(T.lapNone);
    expect(card).toContain(T.lapNever);
    expect(card).not.toContain(lapTime(80));
    expect(root().querySelector('.gp-big')).toBeNull();
  }, 30000);

  it('goes straight to the menu when not a lap was driven', async () => {
    await drive();
    await leave();
    expect(button(T.trial)).toBeDefined();
  }, 30000);
});
