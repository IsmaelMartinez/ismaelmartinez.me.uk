/** @vitest-environment jsdom */
/**
 * Cascade's score following the game (#375, #412), driven through the real
 * page wiring. The run state machine decides when the stack is in danger and
 * when a countdown enters its final stretch (`cascade.test.ts` plays both
 * headlessly); this suite checks that `game.ts` hands each of them, the level
 * ramp and the level band's tune, to the music.
 *
 * `createGameAudio` is mocked so the calls are observable without a real
 * AudioContext. The run is reached through the page's own `#dev` handle, the
 * one a playtesting bot drives, and its well is edited in place to put the
 * stack where each case needs it.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initCascadeGame } from '../../src/games/cascade';
import { spawnPiece } from '../../src/games/cascade/piece';
import { WELL_W, WELL_H } from '../../src/games/cascade/well';
import { DANGER_ENTER_ROW, DANGER_EXIT_ROW, FINAL_STRETCH, ghostPiece, type CascadeRun } from '../../src/games/cascade/run';
import { BASE_TEMPO, DANGER_TEMPO_LIFT, FOLK_TOP, TUNE_BAND_LEVELS } from '../../src/games/cascade/music';
import {
  createFrameDriver,
  installCanvasContext,
  installJsdomShims,
  installLocalStorage,
  mountHtml
} from './dom-helpers';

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
  effectsBus: vi.fn(() => null),
  setTempo: vi.fn(),
  section: vi.fn(() => null),
  setLayer: vi.fn(),
  setScene: vi.fn(() => true),
  setSection: vi.fn(() => true),
  setDanger: vi.fn(),
  playStinger: vi.fn(() => true),
  playEnding: vi.fn(() => true),
  setPaused: vi.fn(),
  dispose: vi.fn()
}));

vi.mock('../../src/games/engine/audio', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/games/engine/audio')>();
  return { ...actual, createGameAudio: vi.fn(() => mockAudio) };
});

/** The runtime skeleton of src/pages/[lang]/fun/cascade.astro. */
const PAGE_HTML = `
  <div id="cascade-root" class="game-container">
    <span id="score">0</span><span id="lines">0</span><span id="level">1</span>
    <div id="clock-item" hidden><span id="clock">2:00</span></div>
    <span id="record">0</span>
    <button id="pause-btn"></button>
    <div class="game-area">
      <canvas id="game-canvas"></canvas>
      <div id="toast-area"></div>
      <div id="start-overlay" class="game-overlay">
        <div class="modes">
          <button id="mode-marathon" class="mode-btn is-active" data-mode="marathon"></button>
          <button id="mode-countdown" class="mode-btn" data-mode="countdown"></button>
        </div>
        <span id="blurb-marathon"></span><span id="blurb-countdown" hidden></span>
        <button id="start-btn"></button>
      </div>
      <div id="over-overlay" class="game-overlay" style="display: none;">
        <div id="over-topout"></div><div id="over-timeup" hidden></div>
        <strong id="final-score">0</strong>
        <button id="again-btn"></button>
        <button id="change-mode-btn" class="mode-btn change-mode"></button>
      </div>
    </div>
  </div>`;

const frames = createFrameDriver();

/** The live run, through the page's `#dev` handle. */
function liveRun(): CascadeRun {
  const dev = (window as unknown as { cascadeDev: { getRun: () => CascadeRun } }).cascadeDev;
  return dev.getRun();
}

function hardDrop(): void {
  (window as unknown as { cascadeDev: { hardDrop: () => void } }).cascadeDev.hardDrop();
}

/** Puts the stack's top at `row`, in column 0, which the spawning piece never touches. */
function stackTo(run: CascadeRun, row: number): void {
  run.well.fill(0);
  run.well[row * WELL_W] = 1;
}

/** Fills the bottom row, so the next lock clears it and scores its line. */
function primeLine(run: CascadeRun): void {
  run.well.fill(1, (WELL_H - 1) * WELL_W, WELL_H * WELL_W);
}

function start(mode: 'marathon' | 'countdown' = 'marathon'): void {
  document.getElementById(`mode-${mode}`)!.click();
  document.getElementById('start-btn')!.click();
}

/**
 * Clears a line that takes the run to `level`, then lets the clear flash and
 * the landslide play out so the next piece is falling.
 */
function levelUpTo(run: CascadeRun, level: number): void {
  run.lines = (level - 1) * 10 - 1;
  run.level = level - 1;
  run.well.fill(0);
  primeLine(run);
  hardDrop();
  expect(run.level).toBe(level);
  frames.step(4);
  expect(run.phase).toBe('falling');
}

const lifted = (tempo: number) => Math.round(tempo * DANGER_TEMPO_LIFT);

beforeEach(() => {
  installLocalStorage();
  installJsdomShims();
  installCanvasContext();
  frames.install();
  window.location.hash = '#dev';
  mountHtml(PAGE_HTML);
  initCascadeGame();
  frames.syncClock();
});

afterEach(() => {
  document.dispatchEvent(new Event('astro:before-swap'));
  document.body.replaceChildren();
  window.location.hash = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const fn of Object.values(mockAudio)) fn.mockClear();
  mockAudio.section.mockReturnValue(null);
});

describe('Cascade score following the game (#375, #412)', () => {
  it("starts each run at the base tempo on the folk tune, the form's own order", () => {
    start();
    expect(mockAudio.setTempo).toHaveBeenLastCalledWith(BASE_TEMPO);
    expect(mockAudio.start).toHaveBeenCalledTimes(1);
    expect(mockAudio.setScene).not.toHaveBeenCalled();
    expect(mockAudio.setLayer).not.toHaveBeenCalled();
  });

  it('swaps in the danger variant when the stack reaches the top, and releases it only on recovery', () => {
    start();
    const run = liveRun();
    stackTo(run, DANGER_ENTER_ROW);
    frames.step(1);
    expect(mockAudio.setDanger.mock.calls).toEqual([[true]]);
    expect(mockAudio.setTempo).toHaveBeenLastCalledWith(lifted(BASE_TEMPO));

    // A row of recovery is not enough: no flapping inside the band.
    stackTo(run, DANGER_EXIT_ROW - 1);
    frames.step(1);
    expect(mockAudio.setDanger.mock.calls).toEqual([[true]]);

    stackTo(run, DANGER_EXIT_ROW);
    frames.step(1);
    expect(mockAudio.setDanger.mock.calls).toEqual([[true], [false]]);
    expect(mockAudio.setTempo).toHaveBeenLastCalledWith(BASE_TEMPO);
    // Still level 1's band, so recovering changes no tune.
    expect(mockAudio.setScene).not.toHaveBeenCalled();
  });

  it('plays the level-up stinger on every level and winds the tempo up three a level', () => {
    start();
    levelUpTo(liveRun(), 2);
    expect(mockAudio.playStinger).toHaveBeenCalledWith('levelUp');
    expect(mockAudio.setTempo).toHaveBeenLastCalledWith(BASE_TEMPO + 3);
    // Level 2 is still the folk tune's band.
    expect(mockAudio.setScene).not.toHaveBeenCalled();
  });

  it('moves to the next tune at each level band, and back round to the folk tune from its top', () => {
    start();
    const run = liveRun();
    levelUpTo(run, TUNE_BAND_LEVELS);
    expect(mockAudio.setScene).not.toHaveBeenCalled();

    levelUpTo(run, TUNE_BAND_LEVELS + 1);
    expect(mockAudio.setScene.mock.calls).toEqual([['dance']]);
    levelUpTo(run, TUNE_BAND_LEVELS + 2);
    expect(mockAudio.setScene.mock.calls).toEqual([['dance']]);

    levelUpTo(run, 2 * TUNE_BAND_LEVELS + 1);
    expect(mockAudio.setScene.mock.calls).toEqual([['dance'], ['menuet']]);
    expect(mockAudio.setSection).not.toHaveBeenCalled();

    levelUpTo(run, 3 * TUNE_BAND_LEVELS + 1);
    expect(mockAudio.setScene.mock.calls).toEqual([['dance'], ['menuet'], [null]]);
    expect(mockAudio.setSection.mock.calls).toEqual([[FOLK_TOP]]);
    // After the return to the order, so the jump lands in it rather than in the menuet.
    expect(mockAudio.setSection.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockAudio.setScene.mock.invocationCallOrder[2]
    );
    expect(mockAudio.playStinger).toHaveBeenCalledTimes(5);
  });

  it('holds a band change back while the stack is in danger, and makes it on recovery', () => {
    start();
    const run = liveRun();
    // A supported column from the danger row down, so the clear below leaves the stack high.
    for (let y = DANGER_ENTER_ROW; y < WELL_H - 1; y++) run.well[y * WELL_W] = 1;
    frames.step(1);
    expect(mockAudio.setDanger.mock.calls).toEqual([[true]]);

    run.lines = TUNE_BAND_LEVELS * 10 - 1;
    run.level = TUNE_BAND_LEVELS;
    primeLine(run);
    hardDrop();
    expect(run.level).toBe(TUNE_BAND_LEVELS + 1);
    frames.step(4);
    expect(run.danger).toBe(true);
    expect(mockAudio.setScene).not.toHaveBeenCalled();

    stackTo(run, DANGER_EXIT_ROW);
    frames.step(1);
    expect(mockAudio.setDanger.mock.calls).toEqual([[true], [false]]);
    expect(mockAudio.setScene.mock.calls).toEqual([['dance']]);
    // After the release, so the scene change replaces the return to the old tune.
    expect(mockAudio.setScene.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockAudio.setDanger.mock.invocationCallOrder[1]
    );
  });

  it('makes a band change again on recovery when danger overtook it before its bar line', () => {
    start();
    const run = liveRun();
    levelUpTo(run, TUNE_BAND_LEVELS + 1);
    expect(mockAudio.setScene.mock.calls).toEqual([['dance']]);
    // The engine still on the folk tune: the move to the dance is waiting for its bar line.
    mockAudio.section.mockReturnValue({ name: 'fa', start: 0, danger: false, scene: null } as never);
    stackTo(run, DANGER_ENTER_ROW);
    frames.step(1);
    stackTo(run, DANGER_EXIT_ROW);
    frames.step(1);
    expect(mockAudio.setDanger.mock.calls).toEqual([[true], [false]]);
    expect(mockAudio.setScene.mock.calls).toEqual([['dance'], ['dance']]);
  });

  it('leaves a band change alone on recovery once it has landed', () => {
    start();
    const run = liveRun();
    levelUpTo(run, TUNE_BAND_LEVELS + 1);
    mockAudio.section.mockReturnValue({ name: 'ba', start: 0, danger: false, scene: 'dance' } as never);
    stackTo(run, DANGER_ENTER_ROW);
    frames.step(1);
    stackTo(run, DANGER_EXIT_ROW);
    frames.step(1);
    expect(mockAudio.setDanger.mock.calls).toEqual([[true], [false]]);
    expect(mockAudio.setScene.mock.calls).toEqual([['dance']]);
  });

  it('opens a new run on the folk tune whatever band the last one reached', () => {
    start();
    levelUpTo(liveRun(), TUNE_BAND_LEVELS + 1);
    expect(mockAudio.setScene.mock.calls).toEqual([['dance']]);
    // start() puts the score back on its order, so the game must forget the band too.
    document.getElementById('start-btn')!.click();
    levelUpTo(liveRun(), TUNE_BAND_LEVELS + 1);
    expect(mockAudio.setScene.mock.calls).toEqual([['dance'], ['dance']]);
  });

  it("sounds the warning and lifts the tempo for a countdown's final stretch", () => {
    start('countdown');
    const run = liveRun();
    run.timeLeft = FINAL_STRETCH + 0.1;
    frames.step(1);
    expect(mockAudio.playStinger).toHaveBeenCalledWith('hurry');
    expect(mockAudio.setTempo).toHaveBeenLastCalledWith(lifted(BASE_TEMPO));
  });

  it('keeps a marathon out of the final stretch', () => {
    start();
    frames.step(8);
    expect(mockAudio.playStinger).not.toHaveBeenCalledWith('hurry');
  });
});

describe('Cascade between two pieces', () => {
  const key = (type: 'keydown' | 'keyup', k: string) => document.dispatchEvent(new KeyboardEvent(type, { key: k }));

  it('gives the next piece the turn and the step asked for while a row went out', () => {
    start();
    const run = liveRun();
    primeLine(run);
    hardDrop();
    expect(run.phase).toBe('clearing');
    for (const k of ['ArrowUp', 'ArrowLeft']) {
      key('keydown', k);
      key('keyup', k);
    }
    // A bar, which turns in open air.
    run.nextId = 0;
    const plain = spawnPiece(0);
    while (run.phase !== 'falling') frames.step(1);
    expect(run.piece!.rot).not.toBe(plain.rot);
    expect(run.piece!.x).toBe(plain.x - 1);
    // Spent on that one piece.
    run.well.fill(0);
    hardDrop();
    frames.step(1);
    expect(run.piece!.x).toBe(spawnPiece(run.piece!.id).x);
  });

  it('gives it the step of an arrow held all through, and once', () => {
    start();
    const run = liveRun();
    primeLine(run);
    hardDrop();
    key('keydown', 'ArrowLeft');
    while (run.phase !== 'falling') frames.step(1, 10);
    // Let go before the key could repeat.
    key('keyup', 'ArrowLeft');
    const x = spawnPiece(run.piece!.id).x;
    expect(run.piece!.x).toBe(x - 1);
    frames.step(10, 10);
    expect(run.piece!.x).toBe(x - 1);
  });

  it('forgets them on a pause', () => {
    start();
    const run = liveRun();
    primeLine(run);
    hardDrop();
    key('keydown', 'ArrowLeft');
    key('keyup', 'ArrowLeft');
    document.getElementById('pause-btn')!.click();
    document.getElementById('pause-btn')!.click();
    while (run.phase !== 'falling') frames.step(1);
    expect(run.piece!.x).toBe(spawnPiece(run.piece!.id).x);
  });

  it('lets go of a held arrow when another window takes the keys', () => {
    start();
    const run = liveRun();
    key('keydown', 'ArrowLeft');
    const x = run.piece!.x;
    window.dispatchEvent(new Event('blur'));
    document.getElementById('pause-btn')!.click();
    frames.step(2);
    expect(run.piece!.x).toBe(x);
  });
});

describe('Cascade heard and counted', () => {
  const clock = () => document.getElementById('clock')!;
  /** A bus that notes when a voice is started and at what pitch. */
  function listen(): number[] {
    const heard: number[] = [];
    const param = () => ({ setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
    const ctx = {
      currentTime: 0,
      createOscillator: () => {
        const frequency = { ...param(), setValueAtTime: (hz: number) => heard.push(hz) };
        return { frequency, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
      },
      createGain: () => ({ gain: param(), connect: vi.fn() })
    };
    mockAudio.effectsBus.mockReturnValue({ ctx, out: {}, level: 1 } as never);
    return heard;
  }
  afterEach(() => mockAudio.effectsBus.mockReturnValue(null));

  it('sounds a piece that settles by itself', () => {
    const heard = listen();
    start();
    const run = liveRun();
    run.piece = ghostPiece(run);
    run.lockTimer = 0.01;
    expect(heard).toEqual([]);
    frames.step(1);
    expect(heard).toHaveLength(1);
  });

  it('ticks once a second through the last ten, with the clock marked from the last twenty', () => {
    const heard = listen();
    start('countdown');
    const run = liveRun();
    frames.step(1);
    expect(clock().classList.contains('hurry')).toBe(false);
    run.timeLeft = FINAL_STRETCH;
    frames.step(1);
    expect(clock().classList.contains('hurry')).toBe(true);
    expect(heard).toEqual([]);
    run.timeLeft = 10.1;
    run.gravityTimer = -100;
    frames.step(4);
    expect(heard).toHaveLength(1);
    frames.step(4);
    expect(heard).toHaveLength(2);
  });

  it('warns of the final stretch with the music off too', () => {
    const heard = listen();
    mockAudio.playStinger.mockReturnValue(false);
    start('countdown');
    liveRun().timeLeft = FINAL_STRETCH + 0.1;
    frames.step(1);
    mockAudio.playStinger.mockReturnValue(true);
    expect(heard).toHaveLength(4);
  });
});

describe("Cascade's change of mode", () => {
  it('puts the last run away: its score, its clock and its well', () => {
    start('countdown');
    const run = liveRun();
    run.score = 300;
    run.timeLeft = 0.01;
    frames.step(1);
    document.getElementById('change-mode-btn')!.click();
    frames.step(1);
    expect(liveRun()).not.toBe(run);
    expect(document.getElementById('score')!.textContent).toBe('0');
    expect(document.getElementById('clock')!.textContent).toBe('2:00');
    expect(document.getElementById('clock-item')!.hidden).toBe(false);
    document.getElementById('mode-marathon')!.click();
    expect(document.getElementById('clock-item')!.hidden).toBe(true);
    // Nothing falls behind the card.
    const { y } = liveRun().piece!;
    frames.step(8);
    expect(liveRun().piece!.y).toBe(y);
  });
});

describe('Cascade held still', () => {
  it('stops the clock and the pieces, muffles the music, and goes on where it was', () => {
    start('countdown');
    const run = liveRun();
    frames.step(1);
    document.getElementById('pause-btn')!.click();
    const held = { left: run.timeLeft, y: run.piece!.y, x: run.piece!.x };
    expect(mockAudio.setPaused).toHaveBeenLastCalledWith(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    hardDrop();
    frames.step(3);
    expect({ left: run.timeLeft, y: run.piece!.y, x: run.piece!.x }).toEqual(held);
    document.getElementById('pause-btn')!.click();
    expect(mockAudio.setPaused).toHaveBeenLastCalledWith(false);
    frames.step(1);
    expect(run.timeLeft).toBeLessThan(held.left);
  });

  it('leaves Space to the pause button when it has the focus, and drops nothing', () => {
    start();
    const run = liveRun();
    const y = run.piece!.y;
    const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    document.getElementById('pause-btn')!.dispatchEvent(space);
    expect(space.defaultPrevented).toBe(false);
    expect(run.piece!.y).toBe(y);
  });
});

describe("Cascade's run endings (#417)", () => {
  /** Fills the well but the last column, so no row clears and the next piece cannot spawn. */
  function topOut(): void {
    const run = liveRun();
    for (let y = 0; y < WELL_H; y++) run.well.fill(1, y * WELL_W, y * WELL_W + WELL_W - 1);
    hardDrop();
    expect(run.phase).toBe('over');
  }

  it('ends a topped-out run on the score’s own falling phrase, which stops the music itself', () => {
    start();
    topOut();
    expect(mockAudio.playEnding.mock.calls).toEqual([['topOut']]);
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('gameover');
    expect(mockAudio.stop).not.toHaveBeenCalled();
  });

  it('ends a countdown whose clock runs out on the time-up phrase instead', () => {
    start('countdown');
    liveRun().timeLeft = 0.01;
    frames.step(1);
    expect(mockAudio.playEnding.mock.calls).toEqual([['timeUp']]);
    expect(mockAudio.stop).not.toHaveBeenCalled();
  });

  it('falls back to the shared effect and a stop when the ending cannot play', () => {
    mockAudio.playEnding.mockReturnValueOnce(false);
    start();
    topOut();
    expect(mockAudio.playSfx).toHaveBeenCalledWith('gameover');
    expect(mockAudio.stop).toHaveBeenCalledTimes(1);
  });
});
