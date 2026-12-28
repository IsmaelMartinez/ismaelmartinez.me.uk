/** @vitest-environment jsdom */
/**
 * Tank Duel's match-end sound, driven through the real page wiring (issue
 * #368). `showRoundOver` used to play the descending `gameover` sting on
 * every match end, a human win included — a trophy is for someone in this
 * room, and only the CPU actually taking a vs-CPU match should sound like a
 * loss.
 *
 * `createGameAudio` is mocked so `playSfx` is observable without a real
 * AudioContext. `tickMatch` is spied on once to fire a `roundOver` event
 * straight through the match's own `on` callback — the same synchronous path
 * `finishRound` uses — rather than playing out real projectile physics on the
 * chance of a hit.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initTanksGame } from '../../src/games/tanks';
import { BASE_TEMPO, INTRO_BEATS, STINGER_SECONDS, TANKS_MUSIC } from '../../src/games/tanks/music';
import * as matchModule from '../../src/games/tanks/match';
import * as art from '../../src/games/tanks/art';
import { submitGlobal } from '../../src/games/engine/globalScores';
import type { Effects } from '../../src/games/engine/effects';
import {
  createFrameDriver,
  hsPanelHtml,
  installCanvasContext,
  installJsdomShims,
  installLocalStorage,
  mountHtml,
  pressKey
} from './dom-helpers';

/**
 * Built inside `vi.hoisted` because the mock factory below runs when
 * `initTanksGame`'s own import of the engine's audio module is resolved,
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
  section: vi.fn(() => null),
  setLayer: vi.fn(),
  setSection: vi.fn(() => true),
  setScene: vi.fn(() => true),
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

/** The page's own floaters, which are otherwise only ever drawn. */
const fx = vi.hoisted(() => ({ live: null as unknown as Effects }));
vi.mock('../../src/games/engine/effects', async original => {
  const actual = await original<typeof import('../../src/games/engine/effects')>();
  return { ...actual, createEffects: (o?: object) => (fx.live = actual.createEffects(o)) };
});

vi.mock('../../src/games/engine/globalScores', async () => (await import('./dom-helpers')).mockGlobalScores());

/** The runtime skeleton of src/pages/[lang]/fun/tanks.astro. */
const PAGE_HTML = `
  <div id="tanks-root" class="game-container">
    <div class="scores">
      <span class="score-label" id="p1-label"></span><span id="p1-wins">0</span>
      <span class="score-label" id="p2-label"></span><span id="p2-wins">0</span>
      <span id="score">0</span>
      <div id="score2-item" hidden><span id="score2">0</span></div>
      <div id="best-item"><span id="best">0</span></div>
    </div>
    <div class="game-area">
      <canvas id="game-canvas"></canvas>
      <div id="toast-area"></div>
      <div id="start-overlay" class="game-overlay">
        <button class="arena-btn active" data-arena="hills">Hills</button>
        <button class="arena-btn" data-arena="canyon">Canyon</button>
        <button class="arena-btn" data-arena="mesa">Mesa</button>
        <button class="arena-btn" data-arena="ridges">Ridges</button>
        <button class="arena-btn" data-arena="bunker">Bunker</button>
        <button id="vs-cpu-btn">vs CPU</button>
        <button id="two-player-btn">2P</button>
        <button id="duel-btn">Duel</button>
      </div>
      <div id="duel-overlay" class="game-overlay" style="display: none;">
        <h2 id="duel-title"></h2><p id="duel-text"></p><canvas id="duel-code"></canvas>
        <div id="duel-share" hidden><input id="duel-link" /><button id="duel-copy"></button><button id="duel-send"></button></div>
        <p id="duel-note"></p><button id="duel-go"></button><button id="duel-back"></button>
      </div>
      <div id="duel-leave-overlay" style="display: none;"><button id="duel-leave-no"></button><button id="duel-leave-yes"></button></div>
      <div id="duel-bar" hidden><span id="duel-status"></span><button id="duel-leave"></button></div>
      <div id="round-overlay" class="game-overlay" style="display: none;">
        <span id="round-emoji"></span>
        <h2 id="round-message"></h2>
        <p id="match-score" style="display: none;"></p>
        <div id="local-scores" style="display: none;">
          <span id="local-p1"></span><span id="local-p2"></span>
        </div>
        ${hsPanelHtml('tanks')}
        <button id="next-round-btn"></button>
        <button id="play-again-btn" style="display: none;"></button>
        <button id="end-match-btn"></button>
      </div>
    </div>
    <div class="weapon-bar">
      <button class="weapon-btn active" data-weapon="missile"><span class="weapon-ammo"></span></button>
      <button class="weapon-btn" data-weapon="heavy" aria-describedby="weapon-heavy-note"><span class="weapon-ammo"></span></button>
    </div>
    <p id="weapon-note"></p><span id="weapon-missile-note" hidden>plain</span><span id="weapon-heavy-note" hidden>big</span>
    <div class="control-group">
      <span id="angle-value"></span>
      <input type="range" id="angle-slider" min="5" max="175" value="60" />
    </div>
    <div class="control-group">
      <span id="power-value"></span>
      <input type="range" id="power-slider" min="10" max="100" value="55" />
    </div>
    <button id="fire-btn"></button>
  </div>`;

const frames = createFrameDriver();

beforeEach(() => {
  installLocalStorage();
  installJsdomShims();
  installCanvasContext();
  frames.install();
  mountHtml(PAGE_HTML);
  initTanksGame();
  frames.syncClock();
});

afterEach(() => {
  document.dispatchEvent(new Event('astro:before-swap'));
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  for (const fn of Object.values(mockAudio)) fn.mockClear();
});

/** Forces the next tick to end the match, straight through the real `on` callback. */
function forceMatchOver(winner: 0 | 1): void {
  vi.spyOn(matchModule, 'tickMatch').mockImplementationOnce(m => {
    m.on({ type: 'roundOver', winner, matchOver: true, awards: [] });
  });
  frames.step(1);
}

describe('Tank Duel match-end phrase (#417)', () => {
  it.each([
    ['the player takes a vs-CPU match', 'vs-cpu-btn', 0, 'matchWon'],
    ['the CPU takes the match', 'vs-cpu-btn', 1, 'matchLost'],
    ['player one takes a two-player match', 'two-player-btn', 0, 'matchOver'],
    ['player two takes a two-player match', 'two-player-btn', 1, 'matchOver']
  ] as const)('ends on its own phrase when %s, and leaves the stop to it', (_, mode, winner, ending) => {
    document.getElementById(mode)!.click();
    forceMatchOver(winner);

    expect(mockAudio.playEnding).toHaveBeenCalledTimes(1);
    expect(mockAudio.playEnding).toHaveBeenCalledWith(ending);
    expect(TANKS_MUSIC.stingers?.[ending]).toBeDefined();
    // playEnding stops the music once the phrase has sounded; a stop here would cut it.
    expect(mockAudio.stop).not.toHaveBeenCalled();
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('score');
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('gameover');
  });
});

describe('Tank Duel match-end sound with the music muted (#368)', () => {
  beforeEach(() => {
    mockAudio.playEnding.mockReturnValue(false);
  });
  afterEach(() => {
    mockAudio.playEnding.mockReturnValue(true);
  });

  it('plays the win chime, not the loss sting, when the player takes a vs-CPU match', () => {
    document.getElementById('vs-cpu-btn')!.click();
    forceMatchOver(0);

    expect(mockAudio.playSfx).toHaveBeenCalledWith('score');
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('gameover');
    expect(mockAudio.stop).toHaveBeenCalledTimes(1);
  });

  it('keeps the loss sting when the CPU actually takes the match', () => {
    document.getElementById('vs-cpu-btn')!.click();
    forceMatchOver(1);

    expect(mockAudio.playSfx).toHaveBeenCalledWith('gameover');
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('score');
    expect(mockAudio.stop).toHaveBeenCalledTimes(1);
  });

  it('plays the win chime for a decided two-player match either way', () => {
    document.getElementById('two-player-btn')!.click();
    forceMatchOver(1);

    expect(mockAudio.playSfx).toHaveBeenCalledWith('score');
    expect(mockAudio.playSfx).not.toHaveBeenCalledWith('gameover');
    expect(mockAudio.stop).toHaveBeenCalledTimes(1);
  });
});

/** The real `tickMatch`, taken before any test spies on it. */
const realTick = matchModule.tickMatch;

/**
 * Ends the round through the match's own rules: the losing tank's armour is
 * gone and its shell has landed, so the next real tick ends the turn, and
 * `finishRound` tallies the win, decides whether the match is over and fires
 * `roundOver`, exactly as a killing shot would. `both` is a mutual destruction.
 */
function loseRound(loser: 0 | 1 | 'both'): void {
  vi.spyOn(matchModule, 'tickMatch').mockImplementationOnce((m, dt) => {
    for (const i of loser === 'both' ? [0, 1] : [loser]) m.tanks[i].hp = 0;
    m.shots = [];
    m.blasts = [];
    m.phase = 'fly';
    realTick(m, dt);
  });
  frames.step(1);
}

const click = (id: string) => document.getElementById(id)!.click();
const nextRound = () => click('next-round-btn');
/** Starts a match and forgets its opening jingle, so a test sees only the round-end stingers after it. */
const begin = (id: 'vs-cpu-btn' | 'two-player-btn') => {
  click(id);
  mockAudio.playStinger.mockClear();
};
const pickArena = (arena: string) =>
  document.querySelector<HTMLButtonElement>(`.arena-btn[data-arena="${arena}"]`)!.click();

describe('Tank Duel music answers the match (#379, #415)', () => {
  beforeEach(() => {
    // Only the timers: the frame driver owns the clock the game loop reads.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  it('plays the won stinger when the player takes a round, then muffles the bed behind the overlay', () => {
    begin('vs-cpu-btn');
    loseRound(1);

    expect(mockAudio.playStinger).toHaveBeenCalledTimes(1);
    expect(mockAudio.playStinger).toHaveBeenCalledWith('roundWon');
    // The pause filter would muffle the stinger too, so it waits for it.
    vi.advanceTimersByTime(STINGER_SECONDS * 1000 - 1);
    expect(mockAudio.setPaused).not.toHaveBeenCalledWith(true);
    vi.advanceTimersByTime(1);
    expect(mockAudio.setPaused).toHaveBeenLastCalledWith(true);

    nextRound();
    expect(mockAudio.setPaused).toHaveBeenLastCalledWith(false);
    expect(mockAudio.stop).not.toHaveBeenCalled();
  });

  it('plays the lost stinger when the CPU takes a round', () => {
    begin('vs-cpu-btn');
    loseRound(0);

    expect(mockAudio.playStinger).toHaveBeenCalledTimes(1);
    expect(mockAudio.playStinger).toHaveBeenCalledWith('roundLost');
  });

  it.each([0, 1] as const)('plays the neutral stinger whoever takes a two-player round (loser %i)', loser => {
    begin('two-player-btn');
    loseRound(loser);

    expect(mockAudio.playStinger).toHaveBeenCalledTimes(1);
    expect(mockAudio.playStinger).toHaveBeenCalledWith('round');
  });

  it('plays the neutral stinger for a mutual destruction against the CPU', () => {
    begin('vs-cpu-btn');
    loseRound('both');

    expect(mockAudio.playStinger).toHaveBeenCalledTimes(1);
    expect(mockAudio.playStinger).toHaveBeenCalledWith('round');
  });

  it('leaves the bed unmuffled when the next round starts before the stinger has finished', () => {
    click('vs-cpu-btn');
    loseRound(1);
    nextRound();
    vi.advanceTimersByTime(STINGER_SECONDS * 1000);

    expect(mockAudio.setPaused).not.toHaveBeenCalledWith(true);
  });

  it.each([
    ['the player', 1],
    ['the CPU', 0]
  ] as const)('switches to Sudden Death when %s reaches match point', (_, loser) => {
    click('vs-cpu-btn');
    loseRound(loser);
    nextRound();
    // One round up is not match point: the arena's bed plays on.
    expect(mockAudio.setDanger).toHaveBeenLastCalledWith(false);
    expect(mockAudio.setDanger).not.toHaveBeenCalledWith(true);

    loseRound(loser);
    nextRound();
    expect(mockAudio.setDanger).toHaveBeenLastCalledWith(true);
  });

  it('ends a played-out match on its ending phrase, with no round stinger and no muffle (#417)', () => {
    click('vs-cpu-btn');
    loseRound(1);
    nextRound();
    loseRound(1);
    nextRound();
    mockAudio.playStinger.mockClear();
    mockAudio.setPaused.mockClear();

    loseRound(1);
    vi.advanceTimersByTime(STINGER_SECONDS * 1000);
    expect(mockAudio.playEnding).toHaveBeenCalledTimes(1);
    expect(mockAudio.playEnding).toHaveBeenCalledWith('matchWon');
    expect(mockAudio.stop).not.toHaveBeenCalled();
    expect(mockAudio.playStinger).not.toHaveBeenCalled();
    expect(mockAudio.setPaused).not.toHaveBeenCalledWith(true);
  });

  it('takes Sudden Death away again and goes back to an arena bed for a new match', () => {
    click('vs-cpu-btn');
    loseRound(1);
    nextRound();
    loseRound(1);
    nextRound();
    expect(mockAudio.setDanger).toHaveBeenLastCalledWith(true);
    loseRound(1);
    click('play-again-btn');
    pickArena('bunker');
    click('vs-cpu-btn');

    expect(mockAudio.setDanger).toHaveBeenLastCalledWith(false);
    expect(mockAudio.setScene).toHaveBeenLastCalledWith('bunker');
  });

  it.each(['hills', 'canyon', 'mesa', 'ridges', 'bunker'])(
    'moves the music to the %s bed when a match starts on that arena',
    arena => {
      pickArena(arena);
      // Picking an arena on the start screen is silent: the bed waits for the match.
      expect(mockAudio.start).not.toHaveBeenCalled();
      expect(mockAudio.setScene).not.toHaveBeenCalled();

      click('vs-cpu-btn');
      expect(mockAudio.setScene).toHaveBeenCalledTimes(1);
      expect(mockAudio.setScene).toHaveBeenCalledWith(arena);
      // A scene move is refused while the music is stopped, so it has to follow start().
      expect(mockAudio.setScene.mock.invocationCallOrder[0]).toBeGreaterThan(mockAudio.start.mock.invocationCallOrder[0]);
      // And the score has a bed of that name to move to.
      expect(TANKS_MUSIC.form?.scenes?.[arena]).toBeDefined();
    }
  );

  describe('the match intro (#415)', () => {
    const introPlaying = () =>
      mockAudio.section.mockReturnValue({ name: 'intro', start: 0, danger: false, scene: null } as never);
    afterEach(() => mockAudio.section.mockReturnValue(null));

    it('holds the arena scene for the intro, then asks for it in the intro’s last beat', () => {
      introPlaying();
      pickArena('canyon');
      click('vs-cpu-btn');
      expect(mockAudio.setScene).not.toHaveBeenCalled();
      const lastBeat = ((INTRO_BEATS - 1) * 60 * 1000) / BASE_TEMPO;
      vi.advanceTimersByTime(lastBeat - 1);
      expect(mockAudio.setScene).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(mockAudio.setScene).toHaveBeenCalledTimes(1);
      expect(mockAudio.setScene).toHaveBeenCalledWith('canyon');
    });

    it('lets the intro open the first round, so only the later rounds play the round-start call', () => {
      introPlaying();
      click('vs-cpu-btn');
      expect(mockAudio.playStinger).not.toHaveBeenCalledWith('roundStart');
      loseRound(1);
      nextRound();
      expect(mockAudio.playStinger).toHaveBeenLastCalledWith('roundStart');
    });

    it('drops a scene still waiting on the intro when a new match starts', () => {
      introPlaying();
      pickArena('mesa');
      click('vs-cpu-btn');
      loseRound(1);
      nextRound();
      loseRound(1);
      nextRound();
      loseRound(1);
      click('play-again-btn');
      pickArena('bunker');
      click('vs-cpu-btn');
      vi.advanceTimersByTime(((INTRO_BEATS - 1) * 60 * 1000) / BASE_TEMPO);
      expect(mockAudio.setScene).toHaveBeenCalledTimes(1);
      expect(mockAudio.setScene).toHaveBeenCalledWith('bunker');
    });
  });

  it('opens every round on the round-start jingle, match point included', () => {
    click('vs-cpu-btn');
    expect(mockAudio.playStinger).toHaveBeenCalledTimes(1);
    expect(mockAudio.playStinger).toHaveBeenLastCalledWith('roundStart');

    for (let round = 2; round <= 3; round++) {
      loseRound(1);
      expect(mockAudio.playStinger).toHaveBeenLastCalledWith('roundWon');
      nextRound();
      expect(mockAudio.playStinger).toHaveBeenLastCalledWith('roundStart');
    }
    expect(mockAudio.playStinger).toHaveBeenCalledTimes(5);
    expect(TANKS_MUSIC.stingers?.roundStart).toBeDefined();
  });
});

describe('the start card after a finished match', () => {
  it('leaves none of the last match\'s tanks to fall onto a newly picked arena', () => {
    click('two-player-btn');
    loseRound(1);
    nextRound();
    loseRound(1);
    nextRound();
    loseRound(1);
    const tick = vi.spyOn(matchModule, 'tickMatch');
    frames.step(1);
    const match = tick.mock.calls[0][0];
    expect(match.tanks).toHaveLength(2);

    click('play-again-btn');
    pickArena('canyon');
    expect(match.tanks).toHaveLength(0);
    click('two-player-btn');
    expect(match.tanks).toHaveLength(2);
  });
});

/** The match the page is playing, taken from the next tick. */
function theMatch(): matchModule.MatchState {
  const tick = vi.spyOn(matchModule, 'tickMatch');
  frames.step(1);
  const match = tick.mock.calls[0][0];
  tick.mockRestore();
  return match;
}

describe('the end of a round and the card after it', () => {
  const overlay = () => document.getElementById('round-overlay')!;
  const cardUp = () => overlay().style.display === 'flex';
  /** Ends the match as the winner's third round, with something on the ledger. */
  function winMatch(): void {
    theMatch().wins[0] = 2;
    loseRound(1);
  }

  beforeEach(() => {
    vi.mocked(submitGlobal).mockClear();
  });

  it('leaves the kill in view for a second before the card covers it', () => {
    click('vs-cpu-btn');
    loseRound(1);
    // The score and the tally are the player's at once; only the card waits.
    expect(document.getElementById('p1-wins')!.textContent).toBe('1');
    expect(document.getElementById('score')!.textContent).toBe('250');
    frames.advance(0.75);
    expect(cardUp()).toBe(false);
    frames.advance(1);
    expect(cardUp()).toBe(true);
    expect(document.activeElement?.id).toBe('next-round-btn');
  });

  it('does not put the card up over a round started, or a start card reached, before it came', () => {
    click('vs-cpu-btn');
    loseRound(1);
    nextRound();
    frames.advance(2);
    expect(cardUp()).toBe(false);
    loseRound(1);
    click('play-again-btn');
    frames.advance(2);
    expect(cardUp()).toBe(false);
  });

  it.each([
    ['closed', () => window.dispatchEvent(new Event('pagehide'))],
    ['swapped for another', () => document.dispatchEvent(new Event('astro:before-swap'))]
  ])('still posts a finished match when the page is %s before the card is up', (_, leave) => {
    click('vs-cpu-btn');
    winMatch();
    expect(submitGlobal).not.toHaveBeenCalled();
    leave();
    expect(submitGlobal).toHaveBeenCalledTimes(1);
    expect(vi.mocked(submitGlobal).mock.calls[0][2]).toBeGreaterThan(250);
  });

  it('names the winner in the line and marks whose colour it is', () => {
    click('two-player-btn');
    loseRound(0);
    const line = document.getElementById('round-message')!;
    expect(line.textContent).toBe('Player 2 wins the round!');
    expect(line.dataset.winner).toBe('1');
    nextRound();
    loseRound('both');
    expect(line.dataset.winner).toBeUndefined();
  });

  it('is deaf to the key that fired the last shot', () => {
    click('vs-cpu-btn');
    loseRound(1);
    frames.advance(2);
    const btn = document.getElementById('next-round-btn')!;
    const held = new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true, cancelable: true });
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5000);
    btn.dispatchEvent(held);
    expect(held.defaultPrevented).toBe(true);
    expect(pressKey(btn, ' ').defaultPrevented).toBe(false);
  });

  it('is deaf to any key for the first moment it is up', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    click('vs-cpu-btn');
    loseRound(1);
    frames.advance(2);
    expect(cardUp()).toBe(true);
    const btn = document.getElementById('next-round-btn')!;
    expect(pressKey(btn, 'Enter').defaultPrevented).toBe(true);
    now.mockReturnValue(1500);
    expect(pressKey(btn, 'Enter').defaultPrevented).toBe(false);
  });

  it('counts what a finished match pays at once, and floats it one number after another', () => {
    click('two-player-btn');
    winMatch();
    const awards = () => fx.live.floaters.filter(f => f.text.startsWith('+')).map(f => f.text);
    expect(document.getElementById('score')!.textContent).not.toBe('250');
    expect(awards()).toEqual(['+250']);
    frames.advance(0.3);
    expect(awards()).toHaveLength(2);
  });

  it('can be called off between rounds, and posts what a match against the CPU has made once', () => {
    click('vs-cpu-btn');
    loseRound(1);
    frames.advance(2);
    click('end-match-btn');
    expect(mockAudio.stop).toHaveBeenCalled();
    expect(document.getElementById('match-score')!.textContent).toContain('250');
    expect(document.getElementById('next-round-btn')!.style.display).toBe('none');
    click('play-again-btn');
    expect(document.getElementById('start-overlay')!.style.display).toBe('flex');
    expect(submitGlobal).toHaveBeenCalledTimes(1);
    expect(vi.mocked(submitGlobal).mock.calls[0][2]).toBe(250);
  });

  it('goes straight back to the start card, posting nothing, when two players call it off', () => {
    click('two-player-btn');
    loseRound(1);
    frames.advance(2);
    click('end-match-btn');
    expect(cardUp()).toBe(false);
    expect(document.getElementById('start-overlay')!.style.display).toBe('flex');
    expect(mockAudio.stop).toHaveBeenCalled();
    expect(submitGlobal).not.toHaveBeenCalled();
    expect(localStorage.getItem('arcade-done-tanks')).toBeNull();
  });

  it('offers no way out where there is nothing left to leave', () => {
    click('vs-cpu-btn');
    winMatch();
    frames.advance(2);
    expect(document.getElementById('end-match-btn')!.style.display).toBe('none');
  });

  it('gives every number and name over a tank a line of its own', () => {
    click('vs-cpu-btn');
    const match = theMatch();
    for (let i = 0; i < 3; i++) {
      match.on({ type: 'directHit', shooter: 0, points: 25 });
      match.on({ type: 'damage', target: 1, amount: 20, shooter: 0, points: 20 });
    }
    const floats = fx.live.floaters;
    expect(floats.filter(f => f.text.startsWith('+'))).toHaveLength(6);
    for (const side of [0, 1]) {
      const ys = floats.filter(f => f.x < 400 === (side === 0)).map(f => f.y).sort((a, b) => a - b);
      for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThan(19);
    }
  });
});

describe('the controls through a match', () => {
  it('fires once for a space bar held down', () => {
    click('two-player-btn');
    const match = theMatch();
    const press = (repeat: boolean) =>
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat, bubbles: true, cancelable: true }));
    press(true);
    expect(match.phase).toBe('aim');
    press(false);
    expect(match.phase).toBe('fly');
  });

  it('says on the page whose turn it is, until the round is over', () => {
    const root = document.getElementById('tanks-root')!;
    expect(root.dataset.turn).toBeUndefined();
    click('two-player-btn');
    const match = theMatch();
    expect(root.dataset.turn).toBe(match.current.toString());
    match.phase = 'aim';
    match.current = 1 - match.current;
    match.on({ type: 'turn' });
    expect(root.dataset.turn).toBe(match.current.toString());
    expect(fx.live.floaters.at(-1)?.text).toBe(`Player ${match.current + 1}`);
    loseRound(1);
    expect(root.dataset.turn).toBeUndefined();
  });

  it('keeps the player\'s own gun on the controls while the CPU lays its own', () => {
    click('vs-cpu-btn');
    const match = theMatch();
    match.current = 1;
    match.phase = 'cpu-think';
    match.tanks[0].angle = 33;
    match.tanks[1].angle = 141;
    match.on({ type: 'turn' });
    expect(document.getElementById('angle-value')!.textContent).toBe('33°');
  });

  it('shows the CPU\'s gun swinging to its lay, and there before it fires', () => {
    click('vs-cpu-btn');
    const match = theMatch();
    match.current = 1;
    match.phase = 'cpu-think';
    match.cpuTimer = 5;
    match.cpuShotPending = false;
    const drawn = vi.spyOn(art, 'drawTank');
    const seen = () => drawn.mock.calls.filter(([, tank]) => tank === match.tanks[1]).at(-1)![2].angle;
    match.tanks[1].angle = 160;
    frames.step(1);
    expect(160 - seen()).toBeGreaterThan(0.5);
    frames.advance(0.35);
    expect(160 - seen()).toBeLessThan(0.2);
    drawn.mockRestore();
  });

  it('says what the chosen weapon does', () => {
    click('two-player-btn');
    const note = document.getElementById('weapon-note')!;
    expect(note.textContent).toBe('plain');
    const heavy = document.querySelector<HTMLButtonElement>('[data-weapon="heavy"]')!;
    heavy.click();
    expect(note.textContent).toBe('big');
    expect(heavy.getAttribute('aria-pressed')).toBe('true');
  });
});
