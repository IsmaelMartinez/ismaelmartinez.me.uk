/** @vitest-environment jsdom */
/**
 * Snake's keyboard wiring, driven through the real page markup.
 *
 * The defect these tests pin (issue #271): the keydown listener is on
 * `document`, and it called `preventDefault()` on every arrow and WASD press
 * *before* checking the phase. A visitor sitting on the idle or game-over
 * screen therefore could not scroll the page with the arrow keys, on a page
 * that is taller than the viewport. Asserting only that the arrows steer the
 * snake would not have caught it, so the assertions below are about what a
 * key does when the game is *not* running.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initSnakeGame } from '../../src/games/snake';
import * as logic from '../../src/games/snake/logic';
import { stepInterval, type SnakeState } from '../../src/games/snake/logic';
import { BASE_TEMPO, BUZZER, stingerSeconds, tempoForStep } from '../../src/games/snake/music';
import {
  createFrameDriver,
  installCanvasContext,
  installJsdomShims,
  installLocalStorage,
  mountHtml,
  pressKey
} from './dom-helpers';

/**
 * Mocked so the audio suites below (issues #368 and #380) can observe the
 * music calls without a real AudioContext. Harmless to every other test in
 * this file: none of them assert on sound.
 *
 * Built inside `vi.hoisted` because the mock factory below runs when
 * `initSnakeGame`'s own import of the engine's audio module is resolved,
 * which happens before this file's own bindings exist (see
 * `tests/api/scores.test.ts`'s `blob` for the same reasoning).
 */
const mockAudio = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  toggleMusicMute: vi.fn(() => false),
  isMusicMuted: vi.fn(() => false),
  setMusicMuted: vi.fn(),
  toggleSfxMute: vi.fn(() => false),
  isSfxMuted: vi.fn(() => false),
  setSfxMuted: vi.fn(),
  playSfx: vi.fn(),
  setTempo: vi.fn(),
  setPaused: vi.fn(),
  playStinger: vi.fn((_name: string) => true),
  playEnding: vi.fn((_name: string) => true),
  setLayer: vi.fn(),
  dispose: vi.fn()
}));

vi.mock('../../src/games/engine/audio', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/games/engine/audio')>();
  return { ...actual, createGameAudio: vi.fn(() => mockAudio) };
});

/**
 * Where the apples go. 'ahead' drops every apple on the cell in front of the
 * head, so a run left to go straight eats on every step: the snake opens at
 * x = 10 heading right, so it eats nine apples along its row and dies at the
 * wall on the tenth step. 'away' puts it in the corner, off that row, so the
 * same run eats nothing. Either way it is the game's own `step` doing the
 * eating, and so its own apple count, step interval and arena ladder the
 * music follows. Null leaves the apples where the game put them.
 */
const feed = vi.hoisted(() => ({ mode: null as 'ahead' | 'away' | null }));

vi.mock('../../src/games/snake/logic', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/games/snake/logic')>();
  type State = ReturnType<typeof actual.createSnakeState>;
  const placeAhead = (s: State) => {
    if (feed.mode === 'ahead') s.food = { x: s.snake[0].x + s.direction.x, y: s.snake[0].y + s.direction.y };
    if (feed.mode === 'away') s.food = { x: 0, y: 0 };
  };
  return {
    ...actual,
    createSnakeState: vi.fn((random?: () => number) => {
      const s = actual.createSnakeState(random);
      placeAhead(s);
      return s;
    }),
    step: (s: State, random?: () => number) => {
      const event = actual.step(s, random);
      placeAhead(s);
      return event;
    }
  };
});

/** The runtime skeleton of src/pages/[lang]/fun/snake.astro. */
const PAGE_HTML = `
  <div id="snake-root" data-t-arena-advance="The walls close in!">
    <span id="score">0</span>
    <span id="high-score">0</span>
    <span id="arena">1/5</span>
    <div class="game-area">
      <canvas id="game-canvas"></canvas>
      <div id="game-overlay"><button id="start-btn">Play</button></div>
      <div id="game-over-overlay" style="display: none;">
        <span id="final-score">0</span>
        <button id="restart-btn">Play Again</button>
      </div>
    </div>
    <button class="control-btn" data-dir="up">↑</button>
  </div>`;

const press = (key: string) => pressKey(document, key);

const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'];

const frames = createFrameDriver();
const { advance } = frames;

const gameOverShown = () =>
  document.getElementById('game-over-overlay')!.style.display !== 'none';

beforeEach(() => {
  installLocalStorage();
  installJsdomShims();
  installCanvasContext();
  frames.install();
  mountHtml(PAGE_HTML);
  initSnakeGame();
  frames.syncClock();
});

afterEach(() => {
  // The keydown listener lives on `document` and outlives the page's own DOM;
  // the module retires it on Astro's swap event, so the teardown here is the
  // same one a real navigation performs. Without it every test would leave a
  // live handler behind, still holding the phase its own run ended in.
  document.dispatchEvent(new Event('astro:before-swap'));
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  feed.mode = null;
  for (const fn of Object.values(mockAudio)) fn.mockClear();
});

describe('Snake keyboard handling off the board (issue #271)', () => {
  it('leaves arrow and WASD presses alone on the idle screen, so the page still scrolls', () => {
    for (const key of GAME_KEYS) {
      expect(press(key).defaultPrevented).toBe(false);
    }
  });

  it('swallows them only while a run is actually playing', () => {
    document.getElementById('start-btn')!.click();
    for (const key of GAME_KEYS) {
      expect(press(key).defaultPrevented).toBe(true);
    }
  });

  it('gives the keys back once the game-over screen is up', () => {
    document.getElementById('start-btn')!.click();
    expect(press('ArrowUp').defaultPrevented).toBe(true);

    // The run opens moving right from the middle of the board, so left alone
    // it drives into the far wall and dies. Ten steps plus the death delay.
    advance(6);
    expect(gameOverShown()).toBe(true);

    for (const key of GAME_KEYS) {
      expect(press(key).defaultPrevented).toBe(false);
    }
  });
});

describe('Snake pause muffles the music rather than stopping it (#368, #380)', () => {
  it('pauses the score in place and unpauses it without a restart', () => {
    document.getElementById('start-btn')!.click();
    expect(mockAudio.start).toHaveBeenCalledTimes(1);

    press('p');
    expect(mockAudio.setPaused).toHaveBeenLastCalledWith(true);
    press('p');
    expect(mockAudio.setPaused).toHaveBeenLastCalledWith(false);
    // A stop and a start would have gone back to the top of the pass.
    expect(mockAudio.stop).not.toHaveBeenCalled();
    expect(mockAudio.start).toHaveBeenCalledTimes(1);
  });
});

describe('Snake under a thumb and off the mark', () => {
  /** The live run, caught as the game makes it. */
  const run = () => vi.mocked(logic.createSnakeState).mock.results.at(-1)!.value as SnakeState;
  const start = () => {
    feed.mode = 'away';
    document.getElementById('start-btn')!.click();
    return run();
  };
  const area = () => document.querySelector('.game-area')!;
  const touch = (type: string, x: number, y: number, identifier = 0, resting: object[] = []) => {
    const at = { identifier, clientX: x, clientY: y };
    area().dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), { touches: [...resting, at], changedTouches: [at] })
    );
  };
  const queue = (s: SnakeState) => s.inputQueue.map(d => `${d.x},${d.y}`);

  it('waits a beat before it sets off, and after a pause, and takes turns meanwhile', () => {
    const s = start();
    const x = s.snake[0].x;
    advance(0.75);
    expect(s.snake[0].x).toBe(x);
    advance(0.5);
    expect(s.snake[0].x).toBeGreaterThan(x);
    press('p');
    press('p');
    press('ArrowUp');
    const at = { ...s.snake[0] };
    advance(0.25);
    expect(s.snake[0]).toEqual(at);
    advance(0.5);
    expect(s.snake[0].y).toBeLessThan(at.y);
  });

  it('turns while the finger is still down, as often as one drag asks', () => {
    const s = start();
    touch('touchstart', 100, 100);
    touch('touchmove', 101, 90);
    expect(queue(s)).toEqual([]);
    touch('touchmove', 102, 80);
    expect(queue(s)).toEqual(['0,-1']);
    // Slanting: neither one way nor the other yet.
    touch('touchmove', 84, 64);
    expect(queue(s)).toEqual(['0,-1']);
    touch('touchmove', 70, 66);
    expect(queue(s)).toEqual(['0,-1', '-1,0']);
    touch('touchend', 70, 40);
    expect(queue(s)).toHaveLength(2);
  });

  it('steers by the finger that came down last, whatever another one holds', () => {
    const s = start();
    const thumb = { identifier: 0, clientX: 300, clientY: 500 };
    touch('touchstart', 100, 100, 1, [thumb]);
    touch('touchmove', 301, 501, 0);
    expect(queue(s)).toEqual([]);
    touch('touchmove', 101, 80, 1, [thumb]);
    expect(queue(s)).toEqual(['0,-1']);
  });

  it('still takes a flick too short to have turned on the way', () => {
    const s = start();
    touch('touchstart', 100, 100);
    touch('touchmove', 100, 113);
    expect(queue(s)).toEqual([]);
    touch('touchend', 100, 113);
    expect(queue(s)).toEqual(['0,1']);
  });

  it('turns as the thumb lands on an arrow, once, and on a keyboard press of it', () => {
    const s = start();
    const up = document.querySelector('.control-btn')!;
    up.dispatchEvent(new Event('pointerdown'));
    expect(queue(s)).toEqual(['0,-1']);
    s.inputQueue.length = 0;
    up.dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(queue(s)).toEqual([]);
    up.dispatchEvent(new MouseEvent('click', { detail: 0 }));
    expect(queue(s)).toEqual(['0,-1']);
  });

  it('moves the best and banks it with every apple of a record run', () => {
    feed.mode = 'ahead';
    document.getElementById('start-btn')!.click();
    advance(1.5);
    expect(gameOverShown()).toBe(false);
    const score = document.getElementById('score')!.textContent!;
    expect(Number(score)).toBeGreaterThan(0);
    expect(document.getElementById('high-score')!.textContent).toBe(score);
  });
});

describe('Snake music follows the snake (#380)', () => {
  /** The tempos the game has asked for since the run began, in order. */
  const tempos = () => mockAudio.setTempo.mock.calls.map(([bpm]) => bpm as number);

  it('opens every run at the base tempo', () => {
    document.getElementById('start-btn')!.click();
    expect(tempos()).toEqual([BASE_TEMPO]);
    // The base tempo is set before the music starts, so a run never opens at the last one's pace.
    expect(mockAudio.setTempo.mock.invocationCallOrder[0]).toBeLessThan(mockAudio.start.mock.invocationCallOrder[0]);
  });

  it('winds the tempo up on every apple, to the tempo of the step the snake is on', () => {
    feed.mode = 'ahead';
    document.getElementById('start-btn')!.click();
    advance(6);
    expect(gameOverShown()).toBe(true);
    // Nine apples along the row, one tempo each, following the step interval.
    const expected = Array.from({ length: 9 }, (_, i) => tempoForStep(stepInterval(i + 1)));
    expect(tempos()).toEqual([BASE_TEMPO, ...expected]);
    expect(expected[8]).toBeGreaterThan(BASE_TEMPO);
  });

  it('leaves the tempo alone on a step that eats nothing', () => {
    feed.mode = 'away';
    document.getElementById('start-btn')!.click();
    advance(6);
    expect(gameOverShown()).toBe(true);
    expect(tempos()).toEqual([BASE_TEMPO]);
  });

  it('plays the walls stinger when the eighth apple brings the first rung', () => {
    feed.mode = 'ahead';
    document.getElementById('start-btn')!.click();
    advance(6);
    // Then the wall at the end of the row, and the game-over phrase as the ending.
    expect(mockAudio.playStinger.mock.calls).toEqual([['walls']]);
    expect(mockAudio.playEnding.mock.calls).toEqual([['gameover']]);
    // It came on the eighth apple's step: after that step's tempo change (call 8) and before the ninth's.
    const order = (fn: { mock: { invocationCallOrder: number[] } }, i: number) => fn.mock.invocationCallOrder[i];
    expect(order(mockAudio.playStinger, 0)).toBeGreaterThan(order(mockAudio.setTempo, 8));
    expect(order(mockAudio.playStinger, 0)).toBeLessThan(order(mockAudio.setTempo, 9));
  });

  it('starts the next run back at the base tempo', () => {
    feed.mode = 'ahead';
    document.getElementById('start-btn')!.click();
    advance(6);
    mockAudio.setTempo.mockClear();
    document.getElementById('restart-btn')!.click();
    expect(tempos()).toEqual([BASE_TEMPO]);
    expect(mockAudio.setPaused).toHaveBeenLastCalledWith(false);
  });
});

describe('Snake stingers take the one buzzer over (#416)', () => {
  /**
   * Steps the game a frame at a time until `playStinger` has been asked for
   * `name`. The driver's frames are 250 ms, so the stinger may already be up
   * to a frame old, which is why the timings below keep half a second clear
   * of the phrase's end on either side.
   */
  const advanceUntilStinger = (name: string) => {
    for (let i = 0; i < 100 && !mockAudio.playStinger.mock.calls.some(([n]) => n === name); i++) advance(0.001);
    expect(mockAudio.playStinger).toHaveBeenCalledWith(name);
  };
  const lastLayer = () => mockAudio.setLayer.mock.calls.at(-1);
  const order = (fn: { mock: { invocationCallOrder: number[] } }) => fn.mock.invocationCallOrder.at(-1)!;

  it('cuts the tune while the walls ring, and hands the buzzer back once they have', () => {
    feed.mode = 'ahead';
    document.getElementById('start-btn')!.click();
    advanceUntilStinger('walls');
    expect(lastLayer()).toEqual([BUZZER, false, 0]);
    expect(order(mockAudio.setLayer)).toBeLessThan(order(mockAudio.playStinger));
    // Paused, so the snake stops short of the wall; the ring still sounds, and is still counted.
    press('p');
    const ring = stingerSeconds('walls', tempoForStep(stepInterval(8)));
    advance(ring - 0.5);
    expect(lastLayer()).toEqual([BUZZER, false, 0]);
    advance(0.5);
    expect(lastLayer()).toEqual([BUZZER, true, 0]);
  });

});

describe('Snake ends its music on the game-over phrase (#417)', () => {
  /** Steps the game a frame at a time until the run has died. */
  const advanceUntilEnding = () => {
    for (let i = 0; i < 100 && mockAudio.playEnding.mock.calls.length === 0; i++) advance(0.001);
  };
  const lastLayer = () => mockAudio.setLayer.mock.calls.at(-1);

  it('plays the phrase through playEnding, which closes the music itself, in place of the shared effect', () => {
    feed.mode = 'away';
    document.getElementById('start-btn')!.click();
    advanceUntilEnding();
    expect(mockAudio.playEnding.mock.calls).toEqual([['gameover']]);
    expect(mockAudio.playStinger).not.toHaveBeenCalled();
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('gameover');
    // A stop of the game's own would cut the phrase it had just started.
    advance(stingerSeconds('gameover', BASE_TEMPO) + 1);
    expect(mockAudio.stop).not.toHaveBeenCalled();
  });

  it('falls back to the effect and stops at once when the phrase cannot play', () => {
    mockAudio.playEnding.mockImplementation(() => false);
    try {
      feed.mode = 'away';
      document.getElementById('start-btn')!.click();
      advanceUntilEnding();
      expect(mockAudio.playSfx).toHaveBeenCalledWith('gameover');
      expect(mockAudio.stop).toHaveBeenCalledTimes(1);
    } finally {
      mockAudio.playEnding.mockImplementation(() => true);
    }
  });

  it('drops a walls ring still sounding at the crash, so it never hands the buzzer back after the ending', () => {
    feed.mode = 'ahead';
    document.getElementById('start-btn')!.click();
    advanceUntilEnding();
    // The first rung came two steps before the wall, well inside its ring.
    expect(mockAudio.playStinger.mock.calls).toEqual([['walls']]);
    expect(lastLayer()).toEqual([BUZZER, false, 0]);
    advance(3);
    expect(lastLayer()).toEqual([BUZZER, false, 0]);
  });

  it('starts the next run with the buzzer on and the music from the top, with no stop in between', () => {
    feed.mode = 'away';
    document.getElementById('start-btn')!.click();
    advanceUntilEnding();
    advance(1);
    expect(gameOverShown()).toBe(true);
    document.getElementById('restart-btn')!.click();
    expect(mockAudio.start).toHaveBeenCalledTimes(2);
    expect(lastLayer()).toEqual([BUZZER, true, 0]);
    expect(mockAudio.setLayer.mock.invocationCallOrder.at(-1)!).toBeLessThan(mockAudio.start.mock.invocationCallOrder.at(-1)!);
    // The engine's start() inside the phrase undoes the ending; the game adds no stop.
    expect(mockAudio.stop).not.toHaveBeenCalled();
  });
});
