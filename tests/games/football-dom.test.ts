/** @vitest-environment jsdom */
/**
 * CALCIO '90's audio wiring, driven through the real page markup.
 *
 * Issue #368 fixed two defects here: unpausing during the penalty shootout
 * used to call `audio.start()` and bring the anthem back, and attract mode
 * replayed a real seeded match through the same `handleMatchEvents` a live
 * match uses, so the demo fired sound effects over what should be a silent
 * cabinet. Issue #377 then gave the score scenes, stingers and a drum layer,
 * all moved from the match's own events, which the rest of this file drives.
 *
 * `createGameAudio` is mocked so every call the game makes on it is
 * observable without a real AudioContext; `tickMatch` is spied on to hand the
 * game a chosen event without playing out real match physics to get there by
 * chance.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initFootballGame } from '../../src/games/football';
import * as matchModule from '../../src/games/football/match';
import * as tournamentModule from '../../src/games/football/tournament';
import type { MatchEvent } from '../../src/games/football/match';
import { BASE_TEMPO, FINAL_TEMPO, SEMI_TEMPO } from '../../src/games/football/music';
import {
  CROWD_CHANCE_HOLD,
  CROWD_GOAL_HOLD,
  CROWD_HELD_TENSION,
  CROWD_SHOOTOUT_TENSION,
  LAST_PICTURE,
  NEAR_MISS_WINDOW,
  RESULT_GUARD,
  WHISTLE_HOLD
} from '../../src/games/football/game';
import * as shootoutModule from '../../src/games/football/shootout';
import {
  createFrameDriver,
  hsPanelHtml,
  installCanvasContext,
  installJsdomShims,
  installLocalStorage,
  mountHtml
} from './dom-helpers';

/**
 * Built inside `vi.hoisted` because the mock factory below runs when
 * `initFootballGame`'s own import of the engine's audio module is resolved,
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
  section: vi.fn((): { name: string; start: number; danger: boolean; scene: string | null } | null => null),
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

/** The match sound (`sound.ts`), mocked the same way so its calls are observable. */
const mockSound = vi.hoisted(() => ({
  play: vi.fn(),
  crowd: {
    start: vi.fn(),
    stop: vi.fn(),
    tension: vi.fn(),
    roar: vi.fn(),
    groan: vi.fn(),
    ooh: vi.fn(),
    on: false
  }
}));

vi.mock('../../src/games/football/sound', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/games/football/sound')>();
  return { ...actual, createMatchSound: vi.fn(() => mockSound) };
});

/** The runtime skeleton of src/pages/[lang]/fun/football.astro. */
const PAGE_HTML = `
  <div id="football-root" class="game-container">
    <button id="btn-pause">pause</button>
    <div class="game-area">
      <canvas id="game-canvas"></canvas>
      <div id="toast-area"></div>
    </div>
    <div id="stick"><div id="stick-nub"></div></div>
    <button id="btn-shoot"></button>
    <button id="btn-cross"></button>
    <button id="btn-pass"></button>
    ${hsPanelHtml('football')}
  </div>`;

const frames = createFrameDriver();

beforeEach(() => {
  for (const fn of Object.values(mockAudio)) fn.mockClear();
  mockSound.play.mockClear();
  for (const fn of Object.values(mockSound.crowd)) if (typeof fn === 'function') fn.mockClear();
  mockAudio.section.mockImplementation(() => null);
  mockAudio.playStinger.mockImplementation(() => true);
  mockAudio.playEnding.mockImplementation(() => true);
  installLocalStorage();
  installJsdomShims();
  installCanvasContext();
  frames.install();
  // There is no board to read here.
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
  mountHtml(PAGE_HTML);
  initFootballGame();
  frames.syncClock();
});

afterEach(() => {
  document.dispatchEvent(new Event('astro:before-swap'));
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The one "yes" every static screen answers: a tap on the canvas. */
function tapCanvas(): void {
  document.getElementById('game-canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

/** Title -> select -> confirming -> startRun(), the cursor's own first team. */
function startAMatch(): void {
  tapCanvas(); // title -> select
  tapCanvas(); // select -> confirming (opens on YES)
  tapCanvas(); // confirming -> startRun()
}

/** Hands the live match one event on the next frame, in place of a real tick. */
function nextTickRaises(event: MatchEvent, settle?: (m: matchModule.MatchState) => void): void {
  vi.spyOn(matchModule, 'tickMatch').mockImplementationOnce(m => {
    settle?.(m);
    return [event];
  });
  frames.step(1);
  // The whistle is left on the pitch for a moment, and a result does not answer
  // a press at once.
  if (event.type === 'end') frames.advance(WHISTLE_HOLD + (event.pendingShootout ? 0.05 : RESULT_GUARD + 0.05));
}

/**
 * Blows for half time the way `finishHalf` does at 45 minutes, pausing the
 * match. The rest of the frame's fifteen ticks are real, and without the pause
 * they were open play in an unseeded match: about one run in forty a CPU pass
 * landed in them and played after the whistle (#440).
 */
function blowHalfTime(): void {
  nextTickRaises({ type: 'halfTime' }, m => {
    m.clock = 45;
    m.phase = 'halfTime';
    m.phaseTimer = matchModule.HALF_TIME_PAUSE;
  });
}

/** Ends the live match level, with a shootout owed, the way `finishHalf` does at 90 minutes. */
function endLevelWithShootout(): void {
  nextTickRaises({ type: 'end', winner: null, pendingShootout: true }, m => {
    m.phase = 'over';
    m.pendingShootout = true;
    m.winner = null;
  });
}

const goal = (side: 0 | 1): MatchEvent => ({
  type: 'goal',
  side,
  record: { side, scorer: 6, minute: 20, contact: 'ground', dribbled: false, fromCross: false }
});

const stingers = () => mockAudio.playStinger.mock.calls.map(call => (call as unknown as [string])[0]);

describe("CALCIO '90 menu theme", () => {
  it('starts on the first press of start, not on the silent title before it', () => {
    frames.advance(1);
    expect(mockAudio.start).not.toHaveBeenCalled();

    tapCanvas(); // title -> select
    expect(mockAudio.start).toHaveBeenCalledTimes(1);
    expect(mockAudio.setScene).toHaveBeenLastCalledWith(null);
    expect(mockAudio.setTempo).toHaveBeenLastCalledWith(BASE_TEMPO);
  });

  it('leaves the looping to the engine rather than steering it every frame (#398)', () => {
    tapCanvas(); // title -> select, the menu theme starts
    mockAudio.setScene.mockClear();
    // Even on the scene's last bar, which the game used to catch and re-request.
    mockAudio.section.mockImplementation(() => ({ name: 'title-turn', start: 20, danger: false, scene: null }));
    frames.advance(2);
    expect(mockAudio.setScene).not.toHaveBeenCalled();
    expect(mockAudio.setSection).not.toHaveBeenCalled();
  });
});

describe("CALCIO '90 match music", () => {
  it('holds the drums back until the kick-off, then brings them in with its stinger', () => {
    startAMatch();
    expect(mockAudio.setScene).toHaveBeenLastCalledWith('match');
    expect(mockAudio.setLayer).not.toHaveBeenCalledWith('drums', true);
    expect(stingers()).not.toContain('kick-off');

    // The real match: the kick-off freeze ends and the ball goes live.
    frames.advance(1);
    expect(stingers()).toContain('kick-off');
    expect(mockAudio.setLayer).toHaveBeenLastCalledWith('drums', true);
  });

  it("marks the player's goal and the CPU's with different stingers", () => {
    startAMatch();
    nextTickRaises(goal(0));
    expect(mockAudio.playStinger).toHaveBeenLastCalledWith('goal-for');
    nextTickRaises(goal(1));
    expect(mockAudio.playStinger).toHaveBeenLastCalledWith('goal-against');
    // The stingers played, so the effects they replace did not.
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('rescue');
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('hit');
  });

  it('falls back to the goal effect when the music is muted and the stinger cannot play', () => {
    startAMatch();
    mockAudio.playStinger.mockImplementation(() => false);
    nextTickRaises(goal(0));
    expect(mockAudio.playSfx).toHaveBeenLastCalledWith('rescue');
  });

  it('takes the drums out at half-time under its stinger', () => {
    startAMatch();
    frames.advance(1); // kick-off: drums in
    blowHalfTime();
    expect(mockAudio.playStinger).toHaveBeenLastCalledWith('half-time');
    expect(mockAudio.setLayer).toHaveBeenCalledWith('drums', false);
    expect(mockAudio.setLayer).not.toHaveBeenLastCalledWith('drums', true);
  });

  it('blows the final whistle and goes back to the menu theme at full time', () => {
    startAMatch();
    mockAudio.setScene.mockClear();
    nextTickRaises({ type: 'end', winner: 0, pendingShootout: false }, m => {
      m.phase = 'over';
      m.winner = 0;
    });
    expect(stingers()).toContain('full-time');
    expect(mockAudio.setScene).toHaveBeenLastCalledWith(null);
    expect(mockAudio.setTempo).toHaveBeenLastCalledWith(BASE_TEMPO);
    expect(mockAudio.stop).not.toHaveBeenCalled();
  });

  it('plays the final on its own theme, at the final tempo', () => {
    const realCreateRun = tournamentModule.createRun;
    vi.spyOn(tournamentModule, 'createRun').mockImplementation((rng, code) => {
      const run = realCreateRun(rng, code);
      run.stage = 'final';
      return run;
    });
    startAMatch();
    expect(mockAudio.setScene).toHaveBeenLastCalledWith('final');
    expect(mockAudio.setTempo).toHaveBeenLastCalledWith(FINAL_TEMPO);
  });

  it('keeps the group match off the final theme', () => {
    startAMatch();
    expect(mockAudio.setScene).not.toHaveBeenCalledWith('final');
  });
});

describe("CALCIO '90 shootout", () => {
  it('moves to the tension bed with the drums in, rather than stopping the music', () => {
    startAMatch();
    endLevelWithShootout();
    expect(mockAudio.setScene).toHaveBeenLastCalledWith('shootout');
    expect(mockAudio.setLayer).toHaveBeenLastCalledWith('drums', true);
    expect(mockAudio.stop).not.toHaveBeenCalled();
  });

  it('pauses by muffling the score, never by stopping and restarting it (#368)', () => {
    startAMatch();
    endLevelWithShootout();
    expect(mockAudio.start).toHaveBeenCalledTimes(1);

    document.getElementById('btn-pause')!.click();
    expect(mockAudio.setPaused).toHaveBeenLastCalledWith(true);
    document.getElementById('btn-pause')!.click();
    expect(mockAudio.setPaused).toHaveBeenLastCalledWith(false);

    // The bug #368 fixed: unpausing here used to call start() and bring the anthem back.
    expect(mockAudio.start).toHaveBeenCalledTimes(1);
    expect(mockAudio.stop).not.toHaveBeenCalled();
  });
});

describe("CALCIO '90 attract mode is silent (#368)", () => {
  it('plays no sound effect, stinger or music while the cabinet demos itself', () => {
    // Deterministic seed (9): a real, seeded demo match that is known to
    // score for both sides inside the first five seconds, so the assertion
    // below is not vacuously true for a demo that never gets the chance.
    vi.spyOn(Math, 'random').mockReturnValue(2.2118911152267575e-9);

    // 12 s idle crosses ATTRACT_DELAY and starts the demo; a further several
    // seconds of real seeded match time carries it past both goals.
    frames.advance(18);

    expect(mockAudio.playSfx).not.toHaveBeenCalled();
    expect(mockAudio.playStinger).not.toHaveBeenCalled();
    expect(mockAudio.playEnding).not.toHaveBeenCalled();
    expect(mockAudio.setLayer).not.toHaveBeenCalled();
    expect(mockAudio.start).not.toHaveBeenCalled();
    // Nor the match sound: the demo's strikes, saves and goals are all real events.
    expect(mockSound.play).not.toHaveBeenCalled();
    for (const verb of ['start', 'roar', 'groan', 'ooh'] as const) {
      expect(mockSound.crowd[verb], verb).not.toHaveBeenCalled();
    }
  });

  it('stops the menu theme when the title screen falls into the demo', () => {
    // A run that is over after one match, so full time leads to the end screen and back to the title.
    const realRecord = tournamentModule.recordPlayerMatch;
    vi.spyOn(tournamentModule, 'recordPlayerMatch').mockImplementation((run, result) => {
      realRecord(run, result);
      run.over = true;
    });
    startAMatch();
    nextTickRaises({ type: 'end', winner: 1, pendingShootout: false }, m => {
      m.phase = 'over';
      m.winner = 1;
    });
    tapCanvas(); // full time -> game over
    frames.advance(LAST_PICTURE + RESULT_GUARD + 0.05);
    tapCanvas(); // game over -> title, still on the menu theme
    expect(mockAudio.stop).not.toHaveBeenCalled();

    frames.advance(13); // idle past ATTRACT_DELAY
    expect(mockAudio.stop).toHaveBeenCalledTimes(1);
  });
});

describe("CALCIO '90 ends a run on its own phrase (#417)", () => {
  /** Plays one match that finishes the run, `champion` or knocked out, and taps through to the end screen. */
  function finishTheRun(champion: boolean): void {
    const realRecord = tournamentModule.recordPlayerMatch;
    vi.spyOn(tournamentModule, 'recordPlayerMatch').mockImplementation((run, result) => {
      realRecord(run, result);
      run.over = true;
      run.champion = champion;
    });
    startAMatch();
    nextTickRaises({ type: 'end', winner: champion ? 0 : 1, pendingShootout: false }, m => {
      m.phase = 'over';
      m.winner = champion ? 0 : 1;
    });
    tapCanvas(); // full time -> the end screen, which finishes the run
    frames.advance(LAST_PICTURE + RESULT_GUARD + 0.05);
  }

  it('ends a knockout on the eliminated phrase in place of the game-over effect', () => {
    finishTheRun(false);
    expect(mockAudio.playEnding).toHaveBeenCalledTimes(1);
    expect(mockAudio.playEnding).toHaveBeenLastCalledWith('eliminated');
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('gameover');
  });

  it('ends a won tournament on the champion phrase in place of the victory effect', () => {
    finishTheRun(true);
    expect(mockAudio.playEnding).toHaveBeenLastCalledWith('champion');
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('rescue');
  });

  it('falls back to the effect and a stop when the phrase cannot play, so the title still opens on the intro', () => {
    mockAudio.playEnding.mockImplementation(() => false);
    finishTheRun(false);
    expect(mockAudio.playSfx).toHaveBeenCalledWith('gameover');
    expect(mockAudio.stop).toHaveBeenCalledTimes(1);
    tapCanvas(); // the end screen -> title
    expect(mockAudio.start).toHaveBeenCalledTimes(2);
  });

  it('starts the music again, intro first, when the end screen goes back to the title', () => {
    finishTheRun(true);
    expect(mockAudio.start).toHaveBeenCalledTimes(1);
    tapCanvas(); // the end screen -> title
    expect(mockAudio.start).toHaveBeenCalledTimes(2);
    expect(mockAudio.setScene).toHaveBeenLastCalledWith(null);
  });

  it('never ends a match that does not end the run', () => {
    startAMatch();
    nextTickRaises({ type: 'end', winner: 0, pendingShootout: false }, m => {
      m.phase = 'over';
      m.winner = 0;
    });
    tapCanvas(); // full time -> the tables
    expect(mockAudio.playEnding).not.toHaveBeenCalled();
  });
});

/** Starts a match on a run doctored first, e.g. to a later matchday or stage. */
function startAMatchWith(doctor: (run: tournamentModule.RunState) => void): void {
  const realCreateRun = tournamentModule.createRun;
  vi.spyOn(tournamentModule, 'createRun').mockImplementation((rng, code) => {
    const run = realCreateRun(rng, code);
    doctor(run);
    return run;
  });
  startAMatch();
}

describe("CALCIO '90 rotates its three match themes (#413)", () => {
  it('plays the first theme for the first group match', () => {
    startAMatch();
    expect(mockAudio.setScene).toHaveBeenLastCalledWith('match');
  });

  it.each([
    [1, 'match-2'],
    [2, 'match-3']
  ])('plays the right theme after %i matches', (played, theme) => {
    startAMatchWith(run => {
      run.matchesPlayed = played;
    });
    expect(mockAudio.setScene).toHaveBeenLastCalledWith(theme);
    expect(mockAudio.setTempo).toHaveBeenLastCalledWith(BASE_TEMPO);
  });

  it('comes round to the first theme for the semi, at the semi tempo', () => {
    startAMatchWith(run => {
      run.matchesPlayed = 3;
      run.stage = 'semi';
    });
    expect(mockAudio.setScene).toHaveBeenLastCalledWith('match');
    expect(mockAudio.setTempo).toHaveBeenLastCalledWith(SEMI_TEMPO);
  });

  it('keeps the final on its own theme whatever the count', () => {
    startAMatchWith(run => {
      run.matchesPlayed = 4;
      run.stage = 'final';
    });
    expect(mockAudio.setScene).toHaveBeenLastCalledWith('final');
  });
});


/** The tension the stand was last given, or undefined before any. */
const lastTension = (): number | undefined => mockSound.crowd.tension.mock.calls.at(-1)?.[0] as number | undefined;
/** Lets play run with nothing happening on the pitch. */
const quietPitch = () => vi.spyOn(matchModule, 'tickMatch').mockImplementation(() => []);
const shot: MatchEvent = { type: 'shot', side: 0, onTarget: true, contact: 'ground' };
const pause = () => document.getElementById('btn-pause')!.click();

describe("CALCIO '90's stand swells on a chance (#413)", () => {
  it('starts every match murmuring, and none before it', () => {
    tapCanvas(); // title -> select
    frames.advance(1);
    expect(mockSound.crowd.start).not.toHaveBeenCalled();
    tapCanvas();
    tapCanvas(); // confirming -> startRun()
    expect(mockSound.crowd.start).toHaveBeenCalledTimes(1);
    frames.step(1);
    // The kick-off freeze is a stoppage.
    expect(lastTension()).toBe(0);
  });

  it('rises on a shot, holds, and settles once the hold runs out', () => {
    startAMatch();
    nextTickRaises(shot);
    expect(lastTension()).toBe(CROWD_HELD_TENSION);
    quietPitch();
    frames.advance(CROWD_CHANCE_HOLD - 0.3);
    expect(lastTension()).toBe(CROWD_HELD_TENSION);
    frames.advance(0.6);
    expect(lastTension()).toBe(0);
  });

  it('holds longer for a goal than for a chance', () => {
    startAMatch();
    nextTickRaises(goal(1));
    quietPitch();
    frames.advance(CROWD_CHANCE_HOLD + 0.5);
    expect(lastTension()).toBe(CROWD_HELD_TENSION);
    frames.advance(CROWD_GOAL_HOLD - CROWD_CHANCE_HOLD);
    expect(lastTension()).toBe(0);
  });

  it('extends a swell already up rather than raising it again', () => {
    startAMatch();
    nextTickRaises(shot);
    const quiet = quietPitch();
    frames.advance(CROWD_CHANCE_HOLD - 0.5);
    quiet.mockRestore();
    nextTickRaises({ type: 'save', side: 1, caught: false });
    quietPitch();
    frames.advance(1);
    // The first hold would have run out by now; the save carried it on.
    expect(lastTension()).toBe(CROWD_HELD_TENSION);
    frames.advance(CROWD_CHANCE_HOLD);
    expect(lastTension()).toBe(0);
  });

  it('does not count paused time against the hold', () => {
    startAMatch();
    nextTickRaises(shot);
    quietPitch();
    pause();
    frames.advance(CROWD_CHANCE_HOLD + 1);
    pause();
    frames.step(1);
    expect(lastTension()).toBe(CROWD_HELD_TENSION);
  });

  it('settles back to the ball at the half-time whistle', () => {
    startAMatch();
    nextTickRaises(shot);
    blowHalfTime();
    expect(lastTension()).toBe(0);
  });

  it('stays nervous through a shootout and rises for each penalty', () => {
    startAMatch();
    endLevelWithShootout();
    vi.spyOn(shootoutModule, 'tickShootout').mockImplementation(() => []);
    frames.step(1);
    expect(lastTension()).toBe(CROWD_SHOOTOUT_TENSION);
    vi.spyOn(shootoutModule, 'tickShootout').mockImplementationOnce(() => [
      { type: 'kick', kick: { side: 0, zone: 0, keeperZone: 2, result: 'scored' } }
    ]);
    frames.step(1);
    expect(lastTension()).toBe(CROWD_HELD_TENSION);
  });
});

describe("CALCIO '90's match sound follows the match", () => {
  const plays = () => mockSound.play.mock.calls.map(call => (call as unknown[])[0]);

  it.each(['pass', 'loft', 'shot', 'header', 'clear', 'throw'] as const)('strikes a %s as one', kind => {
    startAMatch();
    nextTickRaises({ type: 'strike', side: 1, kind });
    expect(mockSound.play).toHaveBeenLastCalledWith(kind);
  });

  it('smothers a catch, slaps a parry, and the stand says ooh at both', () => {
    startAMatch();
    nextTickRaises({ type: 'save', side: 1, caught: true });
    expect(mockSound.play).toHaveBeenLastCalledWith('catch');
    nextTickRaises({ type: 'save', side: 1, caught: false });
    expect(mockSound.play).toHaveBeenLastCalledWith('save');
    expect(mockSound.crowd.ooh).toHaveBeenCalledTimes(2);
  });

  it('rings the post', () => {
    startAMatch();
    nextTickRaises({ type: 'post', side: 0 });
    expect(mockSound.play).toHaveBeenLastCalledWith('post');
    expect(mockSound.crowd.ooh).toHaveBeenCalledTimes(1);
  });

  it("roars at the player's goal and groans at the CPU's", () => {
    startAMatch();
    nextTickRaises(goal(0));
    expect(mockSound.crowd.roar).toHaveBeenCalledTimes(1);
    expect(mockSound.crowd.groan).not.toHaveBeenCalled();
    nextTickRaises(goal(1));
    expect(mockSound.crowd.groan).toHaveBeenCalledTimes(1);
    expect(mockSound.crowd.roar).toHaveBeenCalledTimes(1);
  });

  it('hears a slide that wins the ball, and not one that misses', () => {
    startAMatch();
    nextTickRaises({ type: 'tackle', side: 1, won: false });
    expect(plays()).not.toContain('tackle');
    nextTickRaises({ type: 'tackle', side: 1, won: true });
    expect(mockSound.play).toHaveBeenLastCalledWith('tackle');
  });

  it('whistles a corner and a goal kick but leaves a throw-in to the flag', () => {
    startAMatch();
    quietPitch();
    nextTickRaises({ type: 'restart', kind: 'throwIn', side: 0 });
    expect(plays()).not.toContain('whistle');
    nextTickRaises({ type: 'restart', kind: 'corner', side: 0 });
    expect(plays().filter(n => n === 'whistle')).toHaveLength(1);
    nextTickRaises({ type: 'restart', kind: 'goalKick', side: 1 });
    expect(plays().filter(n => n === 'whistle')).toHaveLength(2);
  });

  it('says ooh at a shot that goes behind, and not at a ball that just runs out', () => {
    startAMatch();
    nextTickRaises({ type: 'restart', kind: 'goalKick', side: 1 });
    expect(mockSound.crowd.ooh).not.toHaveBeenCalled();
    nextTickRaises(shot);
    nextTickRaises({ type: 'restart', kind: 'goalKick', side: 1 });
    expect(mockSound.crowd.ooh).toHaveBeenCalledTimes(1);
    // Long after the shot, a ball behind is only a ball behind.
    quietPitch();
    frames.advance(NEAR_MISS_WINDOW + 0.5);
    vi.restoreAllMocks();
    nextTickRaises({ type: 'restart', kind: 'corner', side: 0 });
    expect(mockSound.crowd.ooh).toHaveBeenCalledTimes(1);
  });

  it('blows for the kick-off and twice for half time', () => {
    startAMatch();
    frames.advance(1); // the real kick-off
    expect(mockSound.play).toHaveBeenCalledWith('whistle');
    blowHalfTime();
    expect(mockSound.play).toHaveBeenLastCalledWith('whistle-half');
  });

  it('leaves the final whistle to the stinger, and blows it when the stinger cannot play', () => {
    const endMatch = () =>
      nextTickRaises({ type: 'end', winner: 0, pendingShootout: false }, m => {
        m.phase = 'over';
        m.winner = 0;
      });
    startAMatch();
    endMatch();
    expect(plays()).not.toContain('whistle-full');

    tapCanvas(); // full time -> the tables
    frames.advance(RESULT_GUARD + 0.05);
    tapCanvas(); // the tables -> the next match
    mockAudio.playStinger.mockImplementation(() => false);
    endMatch();
    expect(plays()).toContain('whistle-full');
  });

  it('no longer plays the generic tones for a save, the post or a shot', () => {
    startAMatch();
    mockAudio.playSfx.mockClear(); // the menu's blips on the way in
    nextTickRaises({ type: 'save', side: 1, caught: false });
    nextTickRaises({ type: 'post', side: 0 });
    nextTickRaises({ ...shot, onTarget: false });
    expect(mockAudio.playSfx).not.toHaveBeenCalled();
  });

  it('strikes each penalty and answers it from the stand', () => {
    startAMatch();
    endLevelWithShootout();
    const kick = (side: 0 | 1, result: 'scored' | 'saved' | 'missed') => {
      vi.spyOn(shootoutModule, 'tickShootout').mockImplementationOnce(() => [
        { type: 'kick', kick: { side, zone: 0, keeperZone: 2, result } }
      ]);
      frames.step(1);
    };
    kick(0, 'scored');
    expect(mockSound.play).toHaveBeenLastCalledWith('shot');
    expect(mockSound.crowd.roar).toHaveBeenCalledTimes(1);
    kick(1, 'saved');
    expect(plays().slice(-2)).toEqual(['shot', 'save']);
    expect(mockSound.crowd.ooh).toHaveBeenCalledTimes(1);
    kick(1, 'scored');
    expect(mockSound.crowd.groan).toHaveBeenCalledTimes(1);
  });
});

describe("CALCIO '90's stand comes and goes with the match", () => {
  it('falls silent at full time and stays silent through the screens after', () => {
    startAMatch();
    nextTickRaises({ type: 'end', winner: 0, pendingShootout: false }, m => {
      m.phase = 'over';
      m.winner = 0;
    });
    expect(mockSound.crowd.stop).toHaveBeenCalledTimes(1);
    expect(mockSound.crowd.start).toHaveBeenCalledTimes(1);
    tapCanvas(); // full time -> the tables
    frames.advance(1);
    expect(mockSound.crowd.start).toHaveBeenCalledTimes(1);
  });

  it('goes quiet for a pause and comes back after it', () => {
    startAMatch();
    pause();
    expect(mockSound.crowd.stop).toHaveBeenCalledTimes(1);
    pause();
    expect(mockSound.crowd.start).toHaveBeenCalledTimes(2);
  });

  it('carries on into a shootout and stops when it is settled', () => {
    startAMatch();
    endLevelWithShootout();
    expect(mockSound.crowd.stop).not.toHaveBeenCalled();
    vi.spyOn(shootoutModule, 'tickShootout').mockImplementationOnce(() => [{ type: 'over', winner: 0 }]);
    frames.step(1);
    expect(mockSound.crowd.stop).toHaveBeenCalledTimes(1);
  });

  it('is down when the run ends, and the end screens do not bring it back', () => {
    const realRecord = tournamentModule.recordPlayerMatch;
    vi.spyOn(tournamentModule, 'recordPlayerMatch').mockImplementation((r, result) => {
      realRecord(r, result);
      r.over = true;
    });
    startAMatch();
    nextTickRaises({ type: 'end', winner: 1, pendingShootout: false }, m => {
      m.phase = 'over';
      m.winner = 1;
    });
    tapCanvas(); // full time -> game over, which finishes the run
    frames.advance(LAST_PICTURE + RESULT_GUARD + 0.05);
    tapCanvas(); // game over -> title
    frames.advance(1);
    expect(mockSound.crowd.start).toHaveBeenCalledTimes(1);
    expect(mockSound.crowd.stop).toHaveBeenCalledTimes(1);
  });
});

/** Which picture is up, asked of the one thing on the page that says so: the class of a game in play. */
const playing = () => document.getElementById('football-root')!.classList.contains('playing');

describe("CALCIO '90's results wait for whoever is still pressing", () => {
  const wins = (m: matchModule.MatchState) => {
    m.phase = 'over';
    m.winner = 0;
  };

  it('keeps full time and the tables up through a hand mashing at the whistle', () => {
    const record = vi.spyOn(tournamentModule, 'recordPlayerMatch');
    startAMatch();
    vi.spyOn(matchModule, 'tickMatch').mockImplementationOnce(m => {
      wins(m);
      return [];
    });
    /** Presses A eight times a second until the game is where it is asked to be. */
    const mashUntil = (there: () => boolean) => {
      for (let i = 0; i < 80; i++) {
        if (there()) return (i * 125) / 1000;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z' }));
        frames.step(1, 60);
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'z' }));
        frames.step(1, 65);
      }
      throw new Error('never got there');
    };
    frames.step(1);
    expect(mashUntil(() => record.mock.calls.length === 1)).toBeGreaterThan(WHISTLE_HOLD - 0.5);
    // Two screens stand between the whistle and the next match.
    expect(mashUntil(playing)).toBeGreaterThan(RESULT_GUARD * 2);
  });

  it('leaves the pitch in sight at the final whistle, then settles the match once', () => {
    const record = vi.spyOn(tournamentModule, 'recordPlayerMatch');
    startAMatch();
    vi.spyOn(matchModule, 'tickMatch').mockImplementationOnce(m => {
      wins(m);
      return [];
    });
    frames.step(1);
    frames.advance(WHISTLE_HOLD - 0.5);
    expect(playing()).toBe(true);
    expect(record).not.toHaveBeenCalled();
    frames.advance(1);
    expect(playing()).toBe(false);
    expect(record).toHaveBeenCalledTimes(1);
  });
});

describe("CALCIO '90's team grid is touched where it is", () => {
  /** A canvas shown at one CSS pixel to one of its own, which jsdom does not lay out. */
  function tapAt(x: number, y: number): void {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: canvas.width, height: canvas.height }) as DOMRect;
    const k = canvas.width / 320;
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x * k, clientY: y * k }));
  }

  it('opens the side under the finger, and starts only on its half of the question', () => {
    const create = vi.spyOn(tournamentModule, 'createRun');
    tapAt(160, 110); // title -> the grid
    for (let i = 0; i < 12; i++) {
      tapAt(49 + (i % 4) * 76, 54 + Math.floor(i / 4) * 42);
      tapAt(205, 147); // NO
      expect(create).not.toHaveBeenCalled();
      tapAt(49 + (i % 4) * 76, 54 + Math.floor(i / 4) * 42);
      tapAt(20, 20); // beside the card
      expect(create).not.toHaveBeenCalled();
    }
    tapAt(160, 218); // nobody there
    tapAt(277, 138); // Scotland
    tapAt(160, 90); // on the card, but not on an answer
    expect(create).not.toHaveBeenCalled();
    tapAt(118, 147); // YES
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][1]).toBe('SCO');
  });
});

describe("CALCIO '90 left in the middle of a match", () => {
  it('waits, with nothing held, and goes on at a tap', () => {
    startAMatch();
    frames.advance(1);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    window.dispatchEvent(new Event('blur'));
    const ticks = vi.spyOn(matchModule, 'tickMatch');
    frames.advance(1);
    expect(ticks).not.toHaveBeenCalled();
    tapCanvas();
    frames.advance(0.25);
    expect(ticks).toHaveBeenCalled();
    expect(ticks.mock.calls[0][2]).toMatchObject({ x: 0, y: 0 });
  });
});

describe("CALCIO '90's shot that was never let go of", () => {
  /** A man with the ball in range and the shot held down, by a thumb. */
  function winding(): matchModule.MatchState {
    const made = vi.spyOn(matchModule, 'createMatch');
    startAMatch();
    const m = made.mock.results.at(-1)!.value as matchModule.MatchState;
    m.phase = 'play';
    m.owner = { side: 0, idx: m.controlled };
    m.players[1].forEach((p, i) => i && Object.assign(p, { x: 14, y: 14 }));
    thumb('pointerdown');
    frames.step(4);
    expect(m.charging).toBe(true);
    return m;
  }
  const thumb = (type: string) =>
    document
      .getElementById('btn-shoot')!
      .dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true }), { pointerId: 5, pointerType: 'touch' }));
  const struck = (m: matchModule.MatchState) => m.log.some(e => e.type === 'strike' && e.side === 0);

  it('is not taken when the browser takes the thumb away, and is when it lifts', () => {
    const m = winding();
    thumb('pointercancel');
    frames.step(3);
    expect(m.charging).toBe(false);
    expect(struck(m)).toBe(false);
    m.owner = { side: 0, idx: m.controlled };
    thumb('pointerdown');
    frames.step(4);
    thumb('pointerup');
    frames.step(3);
    expect(struck(m)).toBe(true);
  });

  it('is not taken by coming back from a pause', () => {
    const m = winding();
    window.dispatchEvent(new Event('blur'));
    tapCanvas();
    frames.step(3);
    expect(struck(m)).toBe(false);
  });
});

describe("CALCIO '90 opened over the whole screen on a phone", () => {
  const finger = (type: string) =>
    window.dispatchEvent(Object.assign(new MouseEvent(type), { pointerId: 1, pointerType: 'touch' }));

  it('waits for the finger to leave, and leaves the next page alone', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
      const root = document.getElementById('football-root')!;
      const clicks = vi.fn();
      const button = document.createElement('button');
      button.id = 'full-btn';
      button.addEventListener('click', clicks);
      root.append(button);
      finger('pointerdown');
      tapCanvas();
      vi.advanceTimersByTime(500);
      expect(clicks).not.toHaveBeenCalled();
      finger('pointerup');
      // Another cabinet by then, with a button of the same name.
      const next = document.createElement('div');
      next.append(button);
      root.replaceWith(next);
      vi.advanceTimersByTime(500);
      expect(clicks).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("CALCIO '90's last moments", () => {
  const key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { key: 'z' }));

  it('does not take the first penalty with a button held since the match', () => {
    const created = vi.spyOn(shootoutModule, 'createShootout');
    startAMatch();
    key('keydown');
    endLevelWithShootout();
    const s = created.mock.results.at(-1)!.value as shootoutModule.ShootoutState;
    frames.step(2, 100);
    expect(s.charge).toBe(0);
    key('keyup');
    frames.step(1, 100);
    expect(s.kicks).toHaveLength(0);
    // One of its own does, and a game that is left lets go of it.
    key('keydown');
    frames.step(1, 100);
    expect(s.charge).toBeGreaterThan(0);
    window.dispatchEvent(new Event('blur'));
    tapCanvas();
    frames.step(1, 100);
    expect(s.kicks).toHaveLength(0);
    expect(s.charge).toBe(0);
    // Nor by the pause button, with the button let go of before coming back.
    key('keyup');
    frames.step(1, 100);
    key('keydown');
    frames.step(1, 100);
    expect(s.charge).toBeGreaterThan(0);
    pause();
    window.dispatchEvent(new Event('blur'));
    pause();
    frames.step(2, 100);
    expect(s.kicks).toHaveLength(0);
  });

  /** A run that is over at the whistle, with the match left standing on the pitch. */
  function lastWhistle(): void {
    const realRecord = tournamentModule.recordPlayerMatch;
    vi.spyOn(tournamentModule, 'recordPlayerMatch').mockImplementation((run, result) => {
      realRecord(run, result);
      run.over = true;
    });
    vi.spyOn(tournamentModule, 'runScore').mockReturnValue(5000);
    startAMatch();
    vi.spyOn(matchModule, 'tickMatch').mockImplementationOnce(m => {
      m.phase = 'over';
      m.winner = 0;
      return [];
    });
    frames.step(1);
  }
  const boardIsUp = () => !document.querySelector<HTMLElement>('.hs-panel')!.hidden;

  it('keeps the initials up through a second tap', () => {
    lastWhistle();
    frames.advance(WHISTLE_HOLD + RESULT_GUARD);
    tapCanvas(); // full time -> game over
    frames.advance(RESULT_GUARD + 0.05);
    expect(boardIsUp()).toBe(false);
    tapCanvas();
    expect(boardIsUp()).toBe(true);
    tapCanvas();
    expect(boardIsUp()).toBe(true);
    frames.advance(RESULT_GUARD + 0.05);
    tapCanvas();
    expect(boardIsUp()).toBe(false);
  });

  it('puts a finished run on the board though the page is left at the whistle', () => {
    lastWhistle();
    expect(boardIsUp()).toBe(false);
    window.dispatchEvent(new Event('pagehide'));
    expect(boardIsUp()).toBe(true);
  });

  it('goes on from there when the page comes back, though it was left in a pause', () => {
    lastWhistle();
    pause();
    window.dispatchEvent(new Event('pagehide'));
    // Full time, and then the last picture with the initials.
    for (let i = 0; i < 2; i++) {
      expect(boardIsUp()).toBe(true);
      frames.advance(RESULT_GUARD + 0.05);
      tapCanvas();
    }
    expect(boardIsUp()).toBe(false);
  });
});
