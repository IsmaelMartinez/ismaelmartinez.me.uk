/**
 * CALCIO '90 — the arcade's football cabinet.
 *
 * Every rule lives in the DOM-free modules beside this one (pitch, teams,
 * match, keeper, ai, setpieces, shootout, tournament) and every pixel is drawn
 * by render.ts into a 320 x 224 framebuffer. This module is the wiring: the
 * screen flow, the keyboard and touch input, the fixed-timestep loop, the
 * audio, the scoreboard, and the single integer-scaled blit that puts the
 * framebuffer on the page.
 *
 * It expects the markup in src/pages/[lang]/fun/football.astro.
 */
import {
  createGameLoop,
  createEffects,
  createGameAudio,
  createToaster,
  initScoreboard,
  loadScore,
  saveScore,
  seededRng,
  wireSoundToggles,
  mountCabinet,
  isExpanded,
  listenUntilSwap,
  watchDisplay
} from '../engine';
import { BASE_TEMPO, FINAL_TEMPO, FOOTBALL_MUSIC, MATCH_THEMES, SEMI_TEMPO, type Scene } from './music';
import { CROWD_COLOURS, PALETTE, answerUnder, createRenderer, integerScale, tallPicture, teamUnder, FB_H, FB_W, type Renderer } from './render';
import { wireThumbs } from './thumbs';
import { NEUTRAL_INPUT, createMatch, tickMatch, type MatchEvent, type MatchInput, type MatchState } from './match';
import { VERBS, promptFor } from './prompts';
import { createMatchSound, playTension } from './sound';
import { attackGoalY, CENTRE_X } from './pitch';
import { ALL_TEAMS, TEAMS, teamByCode, type Team } from './teams';
import {
  ATTRACT_DELAY,
  DEMO_DIFFICULTY,
  DEMO_HALF_SECONDS,
  createDemoDriver,
  demoPairing,
  type DemoDriver
} from './demo';
import {
  SCORE_GOAL,
  createRun,
  difficultyFor,
  easeFor,
  isKnockout,
  playerTeam,
  recordPlayerMatch,
  runScore,
  type RunState
} from './tournament';
import {
  createShootout,
  tickShootout,
  type ShootoutEvent,
  type ShootoutInput,
  type ShootoutState
} from './shootout';

import { createDuelPanel, type DuelWords } from './duel/panel';
import type { Session } from './duel/session';

type Screen =
  | 'title'
  | 'attract'
  | 'select'
  | 'match'
  | 'shootout'
  | 'fullTime'
  | 'tables'
  | 'bracket'
  | 'champion'
  | 'gameOver';

/**
 * The hidden side, remembered across visits. `arcade-` prefixed like every
 * other key the cabinets write (`arcade-best-*`, `arcade-initials`,
 * `arcade-music-muted`), and read through the engine's guarded storage helpers
 * so a blocked-cookies browser simply starts locked every time.
 */
const UNLOCK_KEY = 'arcade-unlock-football';

/**
 * Up up down down left right left right B A — on **the cabinet's** B and A.
 *
 * Each step lists every key that satisfies it. The last two steps are the
 * point: this cabinet's B button is `X` or `K` and its A button is `Z` or `J`,
 * which is what the control legend under the canvas tells the player, so those
 * are the keys the code answers to. The letters `b` and `a` stay in as well —
 * they cost nothing, they are what a player who knows the code from elsewhere
 * will reach for, and `a` is already the WASD left key, which only moves the
 * select cursor.
 */
const KONAMI: readonly (readonly string[])[] = [
  ['ArrowUp'],
  ['ArrowUp'],
  ['ArrowDown'],
  ['ArrowDown'],
  ['ArrowLeft'],
  ['ArrowRight'],
  ['ArrowLeft'],
  ['ArrowRight'],
  ['x', 'k', 'b'],
  ['z', 'j', 'a']
];

/**
 * The index at which the code stops being directions and starts being buttons.
 *
 * A key that satisfies one of those two steps is *consumed* by the code: the A
 * button is also the cabinet's confirm, so without this the press that unlocks
 * the hidden side would open the team's YES / NO box underneath the unlock
 * banner at the same instant.
 */
const KONAMI_BUTTONS = 8;

/** Seconds the unlock banner holds over the select grid. */
const UNLOCK_FLASH = 2.4;

/**
 * Seconds the stand stays worked up after a chance (a shot, a save, the post,
 * a penalty kick) before it settles back to following the ball, and after a
 * goal, which a stand keeps shouting about for longer. A new swell while one
 * is holding extends it rather than starting it again.
 */
export const CROWD_CHANCE_HOLD = 2.5;
export const CROWD_GOAL_HOLD = 5;
/** The stand's tension while a swell holds, and through a shootout. */
export const CROWD_HELD_TENSION = 0.85;
export const CROWD_SHOOTOUT_TENSION = 0.6;
/** A shot that goes behind within this many seconds is a near miss, and the stand says "ooh". */
export const NEAR_MISS_WINDOW = 1.5;
/** How long the stand takes to fall silent at full time, and when the game is paused. */
const CROWD_FULL_TIME_FADE = 1.5;
const CROWD_PAUSE_FADE = 0.25;

/** Seconds the final whistle is left on the pitch, before whatever follows it. */
export const WHISTLE_HOLD = 1.6;
/** Seconds a result is up before a press can put it away, since everybody is still pressing at the whistle. */
export const RESULT_GUARD = 0.7;
/** Seconds the last picture of a run stands on its own before the table comes up. */
export const LAST_PICTURE = 3;

export function initFootballGame(): void {
  const mounted = mountCabinet('football-root');
  if (!mounted) return;
  const { root, canvas, ctx } = mounted;
  const el = (id: string) => document.getElementById(id);
  const s = (key: string, fallback: string) => root.dataset[key] || fallback;

  /** Runtime-composed copy rides in on data attributes, per repo convention. */
  const strings = {
    kickoff: s('tKickoff', 'KICKOFF'),
    goal: s('tGoal', 'GOAL!'),
    throwIn: s('tThrowIn', 'THROW IN'),
    corner: s('tCorner', 'CORNER KICK'),
    goalKick: s('tGoalKick', 'GOAL KICK'),
    halfTime: s('tHalfTime', 'HALF TIME'),
    fullTime: s('tFullTime', 'FULL TIME'),
    paused: s('tPaused', 'PAUSED'),
    pressStart: s('tPressStart', 'PRESS START'),
    selectTeam: s('tSelectTeam', 'SELECT TEAM'),
    score: s('tScore', 'SCORE'),
    best: s('tBest', 'BEST'),
    group: s('tGroup', 'GROUP'),
    tables: s('tTables', 'GROUP TABLES'),
    through: s('tThrough', 'THROUGH'),
    penalties: s('tPenalties', 'PENALTIES'),
    gameOver: s('tGameOver', 'GAME OVER'),
    champions: s('tChampions', 'CHAMPIONS'),
    semiFinal: s('tSemiFinal', 'SEMI FINAL'),
    final: s('tFinal', 'FINAL'),
    bracket: s('tBracket', 'KNOCKOUT'),
    yes: s('tYes', 'YES'),
    no: s('tNo', 'NO'),
    shootout: s('tShootout', 'PENALTIES'),
    suddenDeath: s('tSuddenDeath', 'SUDDEN DEATH'),
    credit: s('tCredit', 'A PIXEL FOOTBALL CABINET'),
    attract: s('tAttract', 'PRESS SPACE TO PLAY'),
    unlocked: s('tUnlocked', 'SECRET TEAM UNLOCKED'),
    newRecord: s('tNewRecord', 'New record!'),
    verbs: s('tVerbs', VERBS.join(',').toUpperCase()).split(','),
    dive: s('tDive', 'DIVE'),
    ratings: (s('tRatings', 'SPD,SKL,DEF,GK').split(',') as string[]).slice(0, 4)
  };
  const ratings: [string, string, string, string] = [
    strings.ratings[0] ?? 'SPD',
    strings.ratings[1] ?? 'SKL',
    strings.ratings[2] ?? 'DEF',
    strings.ratings[3] ?? 'GK'
  ];

  const renderer: Renderer = createRenderer({
    text: {
      kickoff: strings.kickoff,
      goal: strings.goal,
      throwIn: strings.throwIn,
      corner: strings.corner,
      goalKick: strings.goalKick,
      halfTime: strings.halfTime,
      fullTime: strings.fullTime,
      paused: strings.paused,
      pressStart: strings.pressStart,
      selectTeam: strings.selectTeam,
      score: strings.score,
      best: strings.best,
      group: strings.group,
      tables: strings.tables,
      through: strings.through,
      penalties: strings.penalties,
      gameOver: strings.gameOver,
      champions: strings.champions,
      semiFinal: strings.semiFinal,
      final: strings.final,
      bracket: strings.bracket,
      yes: strings.yes,
      no: strings.no,
      shootout: strings.shootout,
      suddenDeath: strings.suddenDeath,
      credit: strings.credit,
      attract: strings.attract,
      unlocked: strings.unlocked,
      ratings
    }
  });

  /**
   * How much of the viewport's height the page keeps for itself, in CSS px.
   *
   * Upright, that is the sticky nav, the section padding, the header row, the
   * tagline, the hint and the instructions, and the number only has to be
   * generous because height is not the binding constraint in a column layout.
   *
   * The landscape block in `football.astro` hides the h1, the tagline, the
   * hint and the instructions and lets the nav scroll away, so what is left is
   * the 44 px header row plus its 4 px margin and the section's 4 px of
   * padding at each end: 56, measured. Reserving 160 there over-reserved by a
   * hundred pixels, and on a 390 px-tall phone that cost a whole integer step
   * — the screen came out at 3x (320 x 224 CSS) inside a wide black bezel when
   * 4x needs only 299 px of the 390.
   *
   * 60 rather than 56 so a rounding or a font metric cannot push the cabinet
   * off the bottom of the fold, and no lower: 54 would buy a third step at
   * dpr 2 as well, and 54 is less than the chrome actually measures.
   *
   * The query is the stylesheet's own and has to stay in step with it.
   */
  const RESERVE = 160;
  const RESERVE_LANDSCAPE = 60;
  const LANDSCAPE = '(orientation: landscape) and (max-height: 500px)';
  const reserve = () => (window.matchMedia(LANDSCAPE).matches ? RESERVE_LANDSCAPE : RESERVE);

  /**
   * Size the visible canvas so one framebuffer pixel is always the same whole
   * block of device pixels.
   *
   * The engine's `setupHiDpiCanvas` is the right tool for a game that draws in
   * logical units and lets CSS own the box — but this cabinet's whole premise
   * is that CSS must *not* own the box. Its contract sizes the backing store
   * from whatever width the stylesheet ended up with (and clamps the ratio at
   * 3), which is exactly how a 960-wide framebuffer came to be painted into a
   * 716 px box and lost a quarter of its rows to the browser's resampler. So
   * the box is computed here instead: pick the largest whole scale that fits
   * the container in device pixels, make the backing store exactly that, and
   * hand CSS the matching size in CSS pixels. The canvas is centred by the
   * stylesheet, and the black `.game-area` behind it is the letterbox.
   */
  let fitted = '';
  function fitCanvas(): void {
    const box = canvas.parentElement;
    const availW = box ? box.clientWidth : FB_W;
    // Height is never the binding constraint at 320:224 inside a column
    // layout, but a landscape phone is exactly where it would be.
    // Opened to the whole screen, the box has a height of its own.
    const availH = box && isExpanded(canvas) ? box.clientHeight : Math.max(FB_H, window.innerHeight - reserve());
    const dpr = window.devicePixelRatio || 1;
    // Held upright, a phone has twice the height an ordinary picture needs.
    const tall = isExpanded(canvas) ? tallPicture(availW, availH, dpr) : null;
    const { w, h, scale } = tall ?? { w: FB_W, h: FB_H, scale: integerScale(availW, availH, dpr) };
    // The ratio is part of the answer, not just the scale: the same whole
    // scale at a different dpr is a different CSS box.
    // The menus are drawn on the same canvas, so it is never smaller than they
    // could be: a tall match may be a few pixels narrower than the box.
    const menus = integerScale(availW, availH, dpr);
    const width = Math.max(w * scale, FB_W * menus);
    const height = Math.max(h * scale, FB_H * menus);
    const now = `${w} ${h} ${width} ${height} ${dpr}`;
    if (now === fitted) return;
    fitted = now;
    renderer.setTall(tall);
    canvas.width = width;
    canvas.height = height;
    // Assigning width wipes the context state, smoothing included.
    ctx.imageSmoothingEnabled = false;
    // The CSS box is the backing store divided by the device ratio, so it
    // covers exactly that many device pixels: a 1:1 blit, no resampling.
    canvas.style.width = `${width / dpr}px`;
    canvas.style.height = `${height / dpr}px`;
  }
  fitCanvas();
  watchDisplay(canvas, fitCanvas);

  const toastArea = el('toast-area');
  const { show: showToast } = createToaster(toastArea as HTMLElement);
  // Ahead of the board's own, which sends whatever it has been shown by then:
  // a run that is over reaches it, however early the page is left.
  const goodbye = () => {
    if (screen === 'match' && match?.phase === 'over' && !match.pendingShootout) settleMatch(false);
    if (run?.over && !submitted) finishRun();
    showBoard();
  };
  listenUntilSwap(window, 'pagehide', goodbye);
  document.addEventListener('astro:before-swap', goodbye, { once: true });
  const board = initScoreboard(el('highscores'));

  /**
   * The engine owns the celebration's physics; `render.ts` owns its pixels.
   *
   * Particles and floaters land in the framebuffer, before the blit, so a goal
   * burst is the same chunky size as everything else on screen — but the
   * engine draws floaters with `ctx.fillText` in a system font and fades both
   * kinds under `globalAlpha`, and 8.1 forbids anti-aliasing and alpha
   * blending in the pixel layer. So `burst`, `emit`, `update` and `clear` are
   * the engine's as the shared channel requires, and `renderer.drawEffects`
   * reads its arrays and rasterises them as whole-pixel squares and bitmap
   * words. `size: 1` makes a particle a 2 x 2 block of framebuffer pixels.
   */
  const fx = createEffects({
    gravityScale: 200,
    burstSpeed: 60,
    burstSize: 1,
    glowBlur: 0,
    floaterRise: 14,
    floaterLife: 1.4
  });

  /**
   * One score, moved between its scenes rather than stopped and started.
   *
   * `createGameAudio` fixes its voices at construction and owns an
   * AudioContext, so separate scores for the menus, the match and the shootout
   * would mean separate contexts and a mute toggle re-wired on every screen.
   * Instead `music.ts` writes each scene as a group of sections in one form,
   * the menu as its order and the rest as its scenes, and `playScene` moves
   * between them at the next bar line; the knockout rounds also lean on the tempo.
   */
  const audio = createGameAudio(FOOTBALL_MUSIC);
  wireSoundToggles(audio);
  /**
   * The match's own sound, the stand and the ball, on the effects channel (see
   * `sound.ts`). Driven from the match's events below, never in attract mode.
   */
  const sound = createMatchSound(audio);

  /* ---------------------------------------------------------------- */
  /* state                                                             */

  let screen: Screen = 'title';
  let paused = false;
  /** Seconds the screen has been up. */
  let shownFor = 0;
  /** Seconds since the final whistle. */
  let whistled = 0;
  /** Seconds until the table comes up over the last picture of a run, or null. */
  let boardIn: number | null = null;
  /**
   * Whether the score is running. It starts on the first press of start, the
   * first gesture the page gets, and stops only for attract mode, which a
   * cabinet demoing itself to an empty room plays in silence.
   */
  let musicOn = false;
  /** Set once a player has pressed start, after which the title screen has its theme too. */
  let musicUnlocked = false;
  /** Seconds of play the stand has left to stay worked up; 0 while it is following the ball. */
  let crowdHold = 0;
  /** `clock` at the last shot, so a ball that then goes behind reads as a near miss. */
  let lastShotAt = -Infinity;
  let clock = 0;
  let run: RunState | null = null;
  let match: MatchState | null = null;
  let shootout: ShootoutState | null = null;
  let cursor = 0;
  let confirming = false;
  let confirmYes = true;
  /**
   * Whether the match just finished was a knockout tie. `recordPlayerMatch`
   * advances the stage, so by the time the full-time screen asks, the run no
   * longer remembers what it was watching.
   */
  let lastKnockout = false;
  /** Set once the finished run has been handed to the scoreboard. */
  let submitted = false;
  /**
   * The attract-mode demo. Deliberately its own variable rather than `match`:
   * nothing that settles a match, banks a score or touches the scoreboard can
   * reach a demo, because a demo has no `RunState` to settle into.
   */
  let demo: MatchState | null = null;
  let driveDemo: DemoDriver = createDemoDriver();
  /**
   * A game against a friend on another phone, while there is one. There is no
   * run beside it, so nothing it does can be banked or reach the scoreboard.
   */
  let online: Session | null = null;
  /** Idle seconds on the title screen; at ATTRACT_DELAY the demo starts. */
  let idle = 0;
  /** True once the Konami code has revealed the thirteenth side. */
  let unlocked = loadScore(UNLOCK_KEY) === 1;
  /** Counts the unlock banner down over the select grid. */
  let unlockFlash = 0;
  /** How far into the Konami sequence the select screen has got. */
  let konami = 0;

  /** The roster the select grid is showing: twelve, or thirteen once unlocked. */
  const roster = (): readonly Team[] => (unlocked ? ALL_TEAMS : TEAMS);

  const score = () => (run ? runScore(run) : 0);

  /** The run's total, banked so a closed tab keeps it, with the record toast. */
  function bank(): void {
    if (!run) return;
    if (board.bank(runScore(run)).newRecord) showToast(`🏅 ${strings.newRecord}`);
  }

  /* ---------------------------------------------------------------- */
  /* input                                                             */

  const keys = new Set<string>();
  /** Analog stick from the touch pad; the keyboard contributes 8-way. */
  const stick = { x: 0, y: 0, active: false };
  const pads = { a: false, b: false, c: false };
  const prevConfirm = { down: false };
  const prevPause = { down: false };
  /**
   * Set when the Konami code eats a press of the A button, cleared when the
   * confirm is released: the unlock and the team's YES / NO box share a key,
   * and only one of them may answer a given press.
   */
  let swallowConfirm = false;
  /**
   * A key tapped and released inside a single frame still counts. Sampling the
   * held state once a frame drops a quick press entirely, which on the static
   * screens means a tap on START doing nothing at all.
   */
  const tapped = { confirm: false, pause: false };
  /** Rising edge on the team-select cursor, so a held stick steps once. */
  const prevCursor = { x: 0, y: 0 };

  const HELD = new Set([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'w',
    'a',
    's',
    'd',
    'z',
    'x',
    'c',
    'j',
    'k',
    'l',
    'p',
    ' ',
    'Enter',
    'Escape'
  ]);

  function keyDown(key: string): boolean {
    return keys.has(key) || keys.has(key.toUpperCase());
  }

  function readInput(): MatchInput {
    let kx = 0;
    let ky = 0;
    if (keyDown('ArrowLeft') || keyDown('a')) kx -= 1;
    if (keyDown('ArrowRight') || keyDown('d')) kx += 1;
    if (keyDown('ArrowUp') || keyDown('w')) ky -= 1;
    if (keyDown('ArrowDown') || keyDown('s')) ky += 1;
    let x = kx;
    let y = ky;
    if (stick.active && (kx === 0 && ky === 0)) {
      x = stick.x;
      y = stick.y;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return {
      x,
      y,
      a: pads.a || keyDown('z') || keyDown('j') || keys.has(' '),
      b: pads.b || keyDown('x') || keyDown('k'),
      c: pads.c || keyDown('c') || keyDown('l')
    };
  }

  /** Enter, Space, or the A button: the one "yes" every screen listens for. */
  function confirmHeld(): boolean {
    return keys.has('Enter') || keys.has(' ') || pads.a || keyDown('z') || keyDown('j');
  }

  const CONFIRM_KEYS = new Set(['Enter', ' ', 'z', 'j']);
  const PAUSE_KEYS = new Set(['p', 'Escape']);
  /**
   * Keys the cabinet swallows outright: everything it steers or fires with,
   * plus `b`, which is only here because the layout's site-wide Konami code
   * would otherwise be listening over the cabinet's own.
   */
  const SWALLOWED = new Set([...HELD, 'b']);

  /**
   * True while the keystroke belongs to the page rather than the cabinet.
   *
   * Capturing keys before they reach the document is what keeps the layout's
   * site-wide Konami handler out of a match, but the same capture must not eat
   * the page's own keyboard. A text field (the high-score initials box) owns
   * every key it is given. A focused button or link owns only the two keys
   * that activate it, so the sound toggles and the back link still work from
   * the keyboard while the arrows and the action keys keep steering the game.
   */
  const TEXT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
  const ACTIVATE_KEYS = new Set([' ', 'Enter']);
  function pageOwnsKey(target: EventTarget | null, key: string): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (TEXT_TAGS.has(target.tagName) || target.isContentEditable) return true;
    return ACTIVATE_KEYS.has(key) && (target.tagName === 'BUTTON' || target.tagName === 'A');
  }

  /** Whether the last thing played with was a keyboard, which has no words on its keys. */
  let typed = false;
  const onKeyDown = (e: KeyboardEvent) => {
    // An open dialog has the keyboard to itself, Escape included.
    if (panel?.open) return;
    if (pageOwnsKey(e.target, e.key)) return;
    typed = true;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (SWALLOWED.has(e.key) || SWALLOWED.has(key)) {
      e.preventDefault();
      // Capture-phase, so this is the cabinet claiming the key before it can
      // reach anything else on the page — specifically the layout's own Konami
      // handler, which listens on `document` and would otherwise fire its
      // arcade overlay in the middle of a match. The guard above keeps the
      // high-score initials box typable.
      e.stopPropagation();
    }
    if (!e.repeat) {
      // The code is fed first: a press it consumes is not also a confirm, and
      // it stays swallowed until the key comes back up so neither the tap nor
      // the held-edge path can open the YES / NO box behind the unlock.
      const konamiTook = feedKonami(e.key.length === 1 ? key : e.key);
      if (konamiTook) swallowConfirm = true;
      if (CONFIRM_KEYS.has(key) && !konamiTook) tapped.confirm = true;
      if (PAUSE_KEYS.has(key)) tapped.pause = true;
    }
    keys.add(key);
  };
  // Releases are never filtered: a key that went down on the canvas and came
  // up over a focused button would otherwise stay "held" forever, which reads
  // as a player at the controls and would keep attract mode from ever running.
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  };
  listenUntilSwap(window, 'keydown', onKeyDown, true);
  listenUntilSwap(window, 'keyup', onKeyUp, true);

  /**
   * The cabinet's own Konami code, live on the team-select screen only.
   *
   * It shares its ten keys with the site-wide easter egg in `Layout.astro`,
   * which is why `onKeyDown` captures and stops those keys: on this page the
   * cabinet answers the code, and the site's arcade overlay stays shut.
   */
  function feedKonami(key: string): boolean {
    if (screen !== 'select') {
      konami = 0;
      return false;
    }
    const matched = KONAMI[konami].includes(key);
    if (matched) konami += 1;
    else konami = KONAMI[0].includes(key) ? 1 : 0;
    // A button step the code has just eaten belongs to the code, not to the
    // screen underneath it.
    const consumed = matched && konami > KONAMI_BUTTONS;
    if (konami >= KONAMI.length) {
      konami = 0;
      revealSecretTeam();
    }
    return consumed;
  }

  /** Put the thirteenth side on the grid, remember it, and make a fuss. */
  function revealSecretTeam(): void {
    if (!unlocked) {
      unlocked = true;
      saveScore(UNLOCK_KEY, 1);
    }
    confirming = false;
    cursor = roster().length - 1;
    unlockFlash = UNLOCK_FLASH;
    audio.playSfx('rescue');
  }

  const inPlay = () => (screen === 'match' || screen === 'shootout') && !paused && !panel?.open;
  const thumbs = wireThumbs(root, { stick, pads }, {
    playing: inPlay,
    touched: () => {
      typed = false;
    },
    dropped: dropShot
  });

  /** The words on the thumb buttons, which say what each does just now. */
  const faces = ['btn-shoot', 'btn-cross', 'btn-pass'].map(id => ({ btn: el(id), rest: el(id)?.textContent?.trim() ?? '' }));
  function labelPads(words: readonly string[] | null): void {
    faces.forEach(({ btn, rest }, i) => {
      const word = words?.[i] ?? rest;
      if (btn && btn.textContent !== word) btn.textContent = word;
    });
  }

  el('btn-pause')?.addEventListener('click', () => togglePause());
  // A tap on the canvas is the arcade's start button on every static screen,
  // but where there is something to choose it is a finger on one of the things.
  canvas.addEventListener('click', e => {
    if (paused) togglePause();
    else if (screen === 'match' || screen === 'shootout') return;
    else if (screen === 'select' && canvas.getBoundingClientRect().width) choose(e);
    else advance();
  });

  function choose(e: MouseEvent): void {
    const box = canvas.getBoundingClientRect();
    const { x, y } = renderer.at(
      canvas.width,
      canvas.height,
      ((e.clientX - box.left) * canvas.width) / box.width,
      ((e.clientY - box.top) * canvas.height) / box.height
    );
    if (confirming) {
      const answer = answerUnder(x, y);
      if (!answer) return;
      confirmYes = answer === 'yes';
      advance();
      return;
    }
    const team = teamUnder(x, y, roster().length);
    if (team < 0) return;
    cursor = team;
    advance();
  }

  /**
   * A phone gives its whole screen to the game from the first press of start:
   * on the page the picture is small and the controls are under the fold. Once
   * a visit, so that whoever closes it again is taken at their word.
   */
  let offered = false;
  el('full-btn')?.addEventListener('click', () => {
    offered = true;
  });
  /** Fingers on the screen now. */
  const down = new Set<number>();
  /** What waits for the last of them to leave. */
  let onceUp: (() => void) | null = null;
  function fillPhone(): void {
    if (offered || !window.matchMedia('(pointer: coarse)').matches) return;
    offered = true;
    const open = () => {
      // The page may have gone on to another cabinet, whose button has the same name.
      if (root.isConnected && !isExpanded(canvas)) el('full-btn')?.click();
    };
    // A browser grants the whole screen only once a touch has ended, and sends
    // that touch's click to whatever is under it by then, so nothing may move
    // until both are over.
    if (down.size) onceUp = open;
    else open();
  }
  listenUntilSwap(window, 'pointerdown', e => {
    if (e.pointerType !== 'mouse') down.add(e.pointerId);
  });
  const lifted = (e: PointerEvent) => {
    down.delete(e.pointerId);
    if (down.size || !onceUp) return;
    setTimeout(onceUp, 50);
    onceUp = null;
  };
  listenUntilSwap(window, 'pointerup', lifted);
  listenUntilSwap(window, 'pointercancel', lifted);

  // A call, another app, a locked phone: whatever was held is let go of, and a
  // game against the machine waits. One against a friend cannot.
  const leave = () => {
    thumbs.release();
    keys.clear();
    if (inPlay() && !online) togglePause();
  };
  listenUntilSwap(window, 'blur', leave);
  const onHidden = () => {
    if (document.hidden) leave();
  };
  document.addEventListener('visibilitychange', onHidden);
  document.addEventListener('astro:before-swap', () => document.removeEventListener('visibilitychange', onHidden), { once: true });

  /** A shot that was being held is let go of without being taken. */
  function dropShot(): void {
    if (shootout?.phase === 'aim') {
      shootout.charge = 0;
      shootout.prevA = true;
    }
    if (!match || online) return;
    match.charging = false;
    if (match.queued?.key === 'a') match.queued = null;
  }

  function togglePause(): void {
    // Nobody can stop a game for two; what there is instead is a way out.
    if (online) return panel?.askLeave();
    if (screen !== 'match' && screen !== 'shootout') return;
    paused = !paused;
    // A kick that was being held is not taken by coming back, whether the
    // button was let go of meanwhile or is still down.
    if (paused) dropShot();
    // The score keeps its place behind a low-pass, so unpausing neither
    // restarts the pass nor brings back a scene the game has moved on from.
    audio.setPaused(paused);
    // The stand is not music: it goes quiet for a pause and comes back after.
    if (paused) sound.crowd.stop(CROWD_PAUSE_FADE);
    else sound.crowd.start();
  }

  /**
   * Moves the score to a scene, starting it first if nothing is playing yet
   * (from the top, which is the menu theme). The move lands on the next bar
   * line and the scene then loops until the next one; a scene already playing
   * is left where it is. The menus play at the score's own tempo and the match
   * and the shootout at the stage's; the final has its own.
   */
  function playScene(next: Scene, tempo = BASE_TEMPO): void {
    if (!musicOn) {
      audio.start();
      musicOn = true;
    }
    audio.setTempo(tempo);
    audio.setScene(next === 'menu' ? null : next);
  }

  /**
   * The stand reacts: on a chance it stays worked up for `hold` seconds of
   * play (paused time does not count), then `tickCrowd` lets it settle back to
   * following the ball. A swell while one holds only extends it, so a
   * scramble of shots is one long rise rather than a pumping one.
   */
  function swellCrowd(hold: number): void {
    if (demo) return;
    crowdHold = Math.max(crowdHold, hold);
  }

  /**
   * Each frame of play: the stand's tension follows the ball (`playTension`),
   * held up while a swell lasts; through a shootout it is nervous throughout.
   */
  function tickCrowd(dt: number): void {
    crowdHold = Math.max(0, crowdHold - dt);
    const following =
      screen === 'match' && match ? playTension(match) : screen === 'shootout' ? CROWD_SHOOTOUT_TENSION : 0;
    sound.crowd.tension(Math.max(following, crowdHold > 0 ? CROWD_HELD_TENSION : 0));
  }

  /** The stand back to following the ball, for a whistle or a new match. */
  function hushCrowd(): void {
    crowdHold = 0;
  }

  /**
   * The match theme for the match about to be played: the final has its own,
   * and every other match takes the next of the three in turn, as the Mega
   * Drive game rotated its in-match music, so the semi comes round to the first.
   */
  function matchScene(state: RunState): Scene {
    if (state.stage === 'final') return 'final';
    return MATCH_THEMES[state.matchesPlayed % MATCH_THEMES.length];
  }

  /* ---------------------------------------------------------------- */
  /* screen flow                                                       */

  /** Put up a screen that a press puts away, but not a press meant for what was there before it. */
  function show(next: Screen): void {
    screen = next;
    shownFor = 0;
  }

  /** The table, once the last picture has been looked at. */
  function showBoard(): void {
    if (boardIn === null) return;
    boardIn = null;
    // Whoever was tapping the picture away must not send the initials off with it.
    shownFor = 0;
    if (run) board.show(runScore(run));
  }

  function startRun(): void {
    run = createRun(Math.random, roster()[cursor].code);
    submitted = false;
    board.hide();
    board.beginRun();
    bank();
    startMatch();
  }

  /**
   * Tempo lifts stage by stage, so the run is audibly getting harder.
   *
   * The ramp is policy about the game and stays here; the pace the score was
   * written at is a property of the arrangement and comes from `music.ts` as
   * `BASE_TEMPO`, the same split Cascade uses, and so do the steps, because
   * each scene's loop is sized at the fastest tempo it is played at. Changing
   * stage mid-loop is safe: the engine's `setTempo` rescales every pending
   * voice cursor by the tempo ratio, so the voices re-time together.
   */
  function stageTempo(state: RunState): number {
    if (state.stage === 'final') return FINAL_TEMPO;
    if (state.stage === 'semi') return SEMI_TEMPO;
    return BASE_TEMPO;
  }

  function startMatch(): void {
    if (!run || !run.opponent) return;
    const teams: [Team, Team] = [playerTeam(run), teamByCode(run.opponent)];
    match = createMatch({
      difficulty: difficultyFor(run),
      ease: easeFor(run),
      teams,
      knockout: isKnockout(run)
    });
    shootout = null;
    lastKnockout = isKnockout(run);
    fx.clear();
    renderer.resetCamera(match);
    screen = 'match';
    whistled = 0;
    paused = false;
    audio.setPaused(false);
    // The drums wait for the kick-off; the match theme rotates and the final
    // has its own. The stand is murmuring before a ball is kicked.
    audio.setLayer('drums', false);
    hushCrowd();
    sound.crowd.start();
    playScene(matchScene(run), stageTempo(run));
  }

  /** Fold the finished match into the run and move to the full-time screen. */
  function settleMatch(wonOnPenalties: boolean): void {
    if (!run || !match) return;
    // The page may be left in a pause, and come back to.
    paused = false;
    audio.setPaused(false);
    audio.setLayer('drums', false);
    hushCrowd();
    sound.crowd.stop(CROWD_FULL_TIME_FADE);
    playScene('menu');
    recordPlayerMatch(run, {
      goalsFor: match.score[0],
      goalsAgainst: match.score[1],
      wonOnPenalties
    });
    bank();
    show('fullTime');
  }

  function finishRun(): void {
    if (!run || submitted) return;
    submitted = true;
    bank();
    // The run's own ending phrase, after which the music is off until the title
    // screen starts it again; with the music muted, the effect marks the end and
    // the score stops all the same, so the next title opens on its intro.
    if (!audio.playEnding(run.champion ? 'champion' : 'eliminated')) {
      audio.playSfx(run.champion ? 'rescue' : 'gameover');
      audio.stop();
    }
    musicOn = false;
    boardIn = LAST_PICTURE;
  }

  /* ---------------------------------------------------------------- */
  /* a friend on another phone                                         */

  /** The session has a game to play, the first of the room or another. */
  function beginOnline(session: Session): void {
    const { teams, live } = session;
    if (!teams) return;
    if (demo) exitAttract();
    online = session;
    run = null;
    confirming = false;
    board.hide();
    // Penalties are drawn in the kits of a match that is never kicked off.
    match = live?.state ?? createMatch({ teams, knockout: true });
    shootout = session.shootout;
    fx.clear();
    renderer.resetCamera(match);
    screen = shootout ? 'shootout' : 'match';
    fillPhone();
    paused = false;
    musicUnlocked = true;
    audio.setPaused(false);
    audio.setLayer('drums', shootout !== null);
    hushCrowd();
    sound.crowd.start();
    playScene(shootout ? 'shootout' : MATCH_THEMES[0]);
  }

  /** The room is closed. */
  function endOnline(): void {
    if (!online) return;
    hushOnline();
    online = null;
    match = null;
    shootout = null;
    screen = 'title';
    idle = 0;
  }

  /** Full time: the theme goes back to the menu's, and the stand home. */
  function hushOnline(): void {
    audio.setLayer('drums', false);
    hushCrowd();
    sound.crowd.stop(CROWD_FULL_TIME_FADE);
    playScene('menu');
  }

  function stepOnline(session: Session, dt: number, input: MatchInput): void {
    const wasPlaying = session.stage === 'playing';
    const { match: events, kicks } = session.step(dt, input);
    if (session.live) {
      match = session.live.state;
      handleMatchEvents(events, match);
    }
    handleKicks(kicks);
    if (session.stage === 'playing') tickCrowd(dt);
    else if (wasPlaying) hushOnline();
  }

  const panel = createDuelPanel(JSON.parse(root.dataset.tDuel || '{}') as DuelWords, {
    busy: () => run !== null,
    begin: beginOnline,
    unlock: () => {
      if (!online) startMenuMusic();
    },
    closed: endOnline
  });

  /* ---------------------------------------------------------------- */
  /* attract mode                                                      */

  /**
   * Start the cabinet demoing itself: an ordinary match with an AI driver on
   * the stick, seeded so the same demo replays from the same number.
   *
   * It borrows nothing from the run and gives nothing back — no `RunState`, no
   * `bank()`, no `board` call anywhere in the attract path — so a demo can
   * neither submit a score nor move the personal best.
   */
  function enterAttract(): void {
    const seed = Math.floor(Math.random() * 0xffffffff);
    const rng = seededRng(seed);
    const [home, away] = demoPairing(rng, TEAMS);
    demo = createMatch({
      rng,
      difficulty: DEMO_DIFFICULTY,
      teams: [TEAMS[home], TEAMS[away]],
      halfSeconds: DEMO_HALF_SECONDS
    });
    driveDemo = createDemoDriver();
    fx.clear();
    renderer.resetCamera(demo);
    screen = 'attract';
    idle = 0;
    if (musicOn) {
      audio.stop();
      musicOn = false;
    }
  }

  /** Drop the demo on the floor. Any input at all does this. */
  function exitAttract(): void {
    demo = null;
    fx.clear();
    screen = 'title';
    idle = 0;
    // The title screen has its theme once someone has pressed start; before
    // that no gesture has unlocked the audio, so it stays as silent as the demo.
    if (musicUnlocked) playScene('menu');
  }

  /** Press start: the first gesture, so the menu theme can begin. */
  function startMenuMusic(): void {
    musicUnlocked = true;
    playScene('menu');
  }

  const RESULTS = new Set<Screen>(['fullTime', 'tables', 'bracket', 'champion', 'gameOver']);

  /** The one "yes" every static screen listens for. */
  function advance(): void {
    if (shownFor < RESULT_GUARD && RESULTS.has(screen)) return;
    // The table is what the first press on the last picture asks for.
    if (boardIn !== null) return showBoard();
    switch (screen) {
      case 'attract':
        exitAttract();
        cursor = 0;
        confirming = false;
        confirmYes = true;
        screen = 'select';
        audio.playSfx('blip');
        startMenuMusic();
        fillPhone();
        return;
      case 'title':
        cursor = 0;
        confirming = false;
        confirmYes = true;
        screen = 'select';
        audio.playSfx('blip');
        startMenuMusic();
        fillPhone();
        return;
      case 'select':
        if (!confirming) {
          confirming = true;
          // The box always opens on YES. Leaving the last answer in place
          // meant that backing out of one team opened the next one pre-set to
          // NO, so the obvious second press cancelled it too — a cursor that
          // remembers a *refusal* is a cursor that punishes changing your
          // mind.
          confirmYes = true;
          audio.playSfx('blip');
          return;
        }
        if (confirmYes) startRun();
        else confirming = false;
        audio.playSfx('blip');
        return;
      case 'fullTime':
        if (!run) return;
        if (run.over) {
          show(run.champion ? 'champion' : 'gameOver');
          finishRun();
        } else {
          // A group matchday shows the tables; a won knockout shows the bracket.
          show(run.stage === 'group' ? 'tables' : 'bracket');
        }
        audio.playSfx('blip');
        return;
      case 'tables':
      case 'bracket':
        startMatch();
        return;
      case 'champion':
      case 'gameOver':
        board.hide();
        run = null;
        match = null;
        screen = 'title';
        playScene('menu');
        return;
      default:
    }
  }

  /* ---------------------------------------------------------------- */
  /* match events                                                      */

  /**
   * The goal moment: the loudest thing the cabinet does.
   *
   * Three layers, all of them pixels. Confetti bursts out of the goalmouth the
   * ball has just crossed, in the scoring side's own kit colours so you can
   * see whose goal it was without reading the score. A second shower rains
   * down the full width of the playfield from above the top of the screen,
   * which is the terrace emptying its confetti onto the pitch. And the points
   * the goal is worth float up in the bitmap font over the mouth, because
   * every point gain is announced where it lands. The big `GOAL!` banner over
   * the middle comes free with the match's own `goal` phase.
   */
  function celebrate(side: 0 | 1, m: MatchState): void {
    // Attract mode drives goals through this same function so the demo looks
    // exactly like a real match; only the sound is muted, matching the demo
    // earning no score below.
    // A stinger is music, so with the music muted the old effect stands in.
    if (!demo && !audio.playStinger(side === 0 ? 'goal-for' : 'goal-against')) {
      audio.playSfx(side === 0 ? 'rescue' : 'hit');
    }
    const kit = m.teams[side];
    const goalY = attackGoalY(side, m.swapped);
    const mouthX = CENTRE_X - renderer.camera.x;
    const mouthY = goalY - renderer.camera.y;
    for (let i = 0; i < 36; i++) {
      fx.burst(
        Math.round(mouthX + (Math.random() - 0.5) * 76),
        Math.round(mouthY + (Math.random() - 0.5) * 12),
        1,
        i % 3 === 0 ? PALETTE.white : i % 3 === 1 ? kit.primary : kit.trim,
        { speed: 78, life: 1, gravity: 1 }
      );
    }
    // The terrace shower: slow, wide, and drawn over the whole playfield.
    for (let i = 0; i < 26; i++) {
      fx.emit({
        x: Math.round(Math.random() * renderer.view.w),
        y: -Math.round(Math.random() * 40),
        vx: (Math.random() - 0.5) * 18,
        vy: 40 + Math.random() * 40,
        life: 1.6,
        color: CROWD_COLOURS[i % CROWD_COLOURS.length],
        gravity: 0.4
      });
    }
    // Only the player's own goals pay: a conceded one earns nothing, and a
    // demo earns nothing at all, so neither claims a number it did not bank.
    if (side === 0 && run && !demo) {
      fx.floater(
        Math.round(Math.min(Math.max(mouthX, 40), renderer.view.w - 40)),
        Math.round(Math.min(Math.max(mouthY, 40), renderer.view.h - 40)),
        `+${SCORE_GOAL}`,
        PALETTE.bannerText
      );
    }
  }

  /**
   * The match's events, as sound and celebration. Every sound is gated on
   * `live`: attract mode drives this same function so the demo looks like a
   * match, and plays it in silence.
   */
  function handleMatchEvents(events: MatchEvent[], m: MatchState): void {
    const live = !demo;
    for (const event of events) {
      switch (event.type) {
        case 'strike':
          if (live) sound.play(event.kind);
          break;
        case 'goal': {
          if (event.side === 0 && run) {
            run.liveGoals = m.score[0];
            bank();
          }
          celebrate(event.side, m);
          if (live) {
            if (event.side === 0) sound.crowd.roar();
            else sound.crowd.groan();
          }
          swellCrowd(CROWD_GOAL_HOLD);
          break;
        }
        case 'save':
          if (live) {
            sound.play(event.caught ? 'catch' : 'save');
            sound.crowd.ooh();
          }
          swellCrowd(CROWD_CHANCE_HOLD);
          break;
        case 'post':
          if (live) {
            sound.play('post');
            sound.crowd.ooh();
          }
          swellCrowd(CROWD_CHANCE_HOLD);
          break;
        case 'shot':
          lastShotAt = clock;
          swellCrowd(CROWD_CHANCE_HOLD);
          break;
        case 'tackle':
          if (live && event.won) sound.play('tackle');
          break;
        case 'restart':
          // The referee stops play for a corner or a goal kick; a throw-in is
          // the linesman's flag. A shot that has just gone behind is a near miss.
          if (live && event.kind !== 'throwIn') {
            sound.play('whistle');
            if (clock - lastShotAt < NEAR_MISS_WINDOW) sound.crowd.ooh();
          }
          break;
        case 'kickoff':
          renderer.resetCamera(m);
          // The ball is live: the whistle, and the drums come in.
          if (live) {
            sound.play('whistle');
            audio.playStinger('kick-off');
            audio.setLayer('drums', true);
          }
          break;
        case 'halfTime':
          if (live) {
            audio.setLayer('drums', false);
            hushCrowd();
            sound.play('whistle-half');
            audio.playStinger('half-time');
          }
          break;
        case 'end':
          // The full-time stinger is the three blasts written in the score's
          // own brass, so the real whistle stands in only when it cannot play.
          if (live) {
            audio.setLayer('drums', false);
            hushCrowd();
            if (!audio.playStinger('full-time')) sound.play('whistle-full');
          }
          break;
        default:
      }
    }
  }

  /** A shootout's events, as sound; who won it, once somebody has. */
  function handleKicks(events: ShootoutEvent[]): 0 | 1 | null {
    let winner: 0 | 1 | null = null;
    for (const event of events) {
      if (event.type === 'kick') {
        const { side, result } = event.kick;
        sound.play('shot');
        if (result === 'saved') sound.play('save');
        // The stand is the player's: his goals are cheered and the other side's groaned at.
        if (result !== 'scored') sound.crowd.ooh();
        else if (side === 0) sound.crowd.roar();
        else sound.crowd.groan();
        swellCrowd(result === 'scored' ? CROWD_GOAL_HOLD : CROWD_CHANCE_HOLD);
      } else {
        // The tie is settled: the same whistle that ends a match.
        audio.setLayer('drums', false);
        if (!audio.playStinger('full-time')) sound.play('whistle-full');
        winner = event.winner;
      }
    }
    return winner;
  }

  /* ---------------------------------------------------------------- */
  /* update                                                            */

  function update(dt: number): void {
    const input = readInput();

    const pauseDown = keys.has('p') || keys.has('Escape');
    if (tapped.pause || (pauseDown && !prevPause.down)) togglePause();
    prevPause.down = pauseDown;
    tapped.pause = false;

    const confirmDown = confirmHeld();
    if (!confirmDown) swallowConfirm = false;
    const confirmEdge = !swallowConfirm && (tapped.confirm || (confirmDown && !prevConfirm.down));
    prevConfirm.down = confirmDown;
    tapped.confirm = false;
    thumbs.seen();

    if (panel?.open && !online) {
      // The cabinet waits behind the dialog, and does not start a demo there.
      idle = 0;
      return;
    }
    if (paused) return;
    // After the pause, so a held picture is held: every screen's idling runs on this.
    clock += dt;
    unseen += dt;
    shownFor += dt;
    if (boardIn !== null && (boardIn -= dt) <= 0) showBoard();
    fx.update(dt);

    if (online) {
      stepOnline(online, dt, panel?.open ? NEUTRAL_INPUT : input);
      return;
    }

    if (screen === 'select') {
      unlockFlash = Math.max(0, unlockFlash - dt);
      const size = roster().length;
      // The stick steps the grid once per push rather than scrolling it.
      const stepX = Math.abs(input.x) > 0.5 ? Math.sign(input.x) : 0;
      const stepY = Math.abs(input.y) > 0.5 ? Math.sign(input.y) : 0;
      if (!confirming) {
        if (stepX !== 0 && prevCursor.x === 0) {
          cursor = (cursor + stepX + size) % size;
          audio.playSfx('blip');
        }
        if (stepY !== 0 && prevCursor.y === 0) {
          cursor = (cursor + stepY * 4 + size) % size;
          audio.playSfx('blip');
        }
      } else if (stepX !== 0 && prevCursor.x === 0) {
        confirmYes = !confirmYes;
        audio.playSfx('blip');
      }
      prevCursor.x = stepX;
      prevCursor.y = stepY;
    } else {
      prevCursor.x = 0;
      prevCursor.y = 0;
    }

    if (screen === 'match' && match && run) {
      if (match.phase !== 'over') handleMatchEvents(tickMatch(match, dt, input), match);
      tickCrowd(dt);
      if (match.phase === 'over' && (whistled += dt) >= WHISTLE_HOLD) {
        if (match.pendingShootout) {
          shootout = createShootout({ difficulty: difficultyFor(run) * (1 - easeFor(run)) });
          // A button still down from the match is not the first kick's.
          shootout.prevA = input.a;
          screen = 'shootout';
          playScene('shootout', stageTempo(run));
          audio.setLayer('drums', true);
        } else {
          settleMatch(false);
        }
      }
      return;
    }

    if (screen === 'shootout' && shootout) {
      const kick: ShootoutInput = { x: input.x, y: input.y, a: input.a };
      const winner = handleKicks(tickShootout(shootout, dt, kick));
      if (winner !== null) settleMatch(winner === 0);
      if (screen === 'shootout') tickCrowd(dt);
      return;
    }

    // Attract mode. Any input at all drops the demo; a confirming one carries
    // straight on into team select through the title case below, which is what
    // "press start and you are playing" means on a cabinet.
    if (screen === 'attract') {
      if (touched(input) || confirmEdge) exitAttract();
      else if (demo) {
        // A hidden tab gets no simulation: rAF is already throttled there, and
        // a demo nobody can see should cost nothing when it resumes either.
        if (document.hidden) return;
        handleMatchEvents(tickMatch(demo, dt, driveDemo(demo, dt)), demo);
        if (demo.phase === 'over') exitAttract();
        return;
      }
    }

    if (confirmEdge) advance();

    // The idle clock only runs on the title screen, and any touch resets it.
    if (screen === 'title') {
      if (touched(input) || confirmEdge) idle = 0;
      else idle += dt;
      if (idle >= ATTRACT_DELAY) enterAttract();
    }
  }

  /** True when the player is doing anything at all this frame. */
  function touched(input: MatchInput): boolean {
    return (
      keys.size > 0 ||
      pads.a ||
      pads.b ||
      pads.c ||
      stick.active ||
      input.a ||
      input.b ||
      input.c ||
      input.x !== 0 ||
      input.y !== 0
    );
  }

  /* ---------------------------------------------------------------- */
  /* render                                                            */

  /**
   * Seconds of play since the last picture. The loop steps the game at 60 Hz
   * and draws at whatever rate the screen runs at, so a drawing that counted
   * its own frames ran the men's legs and the camera at double speed on a
   * 120 Hz display.
   */
  let unseen = 0;

  function render(): void {
    const dt = unseen;
    unseen = 0;
    const total = score();
    const best = board.best();
    root.classList.toggle('playing', inPlay());
    // Off the pitch one button is enough, and the other two say nothing.
    if (screen === 'shootout') labelPads([shootout?.turn === 1 ? strings.dive : strings.verbs[0] ?? 'SHOOT', '', '']);
    else if (screen !== 'match') labelPads(['OK', '', '']);
    switch (screen) {
      case 'title':
        renderer.drawTitle({ clock });
        break;
      case 'attract':
        if (demo) {
          // The demo's HUD is the real HUD: clock, codes, score and radar all
          // live. Only the run totals are zero, because a demo banks nothing.
          renderer.drawMatch(demo, { dt, runScore: 0, best, attract: true });
          renderer.drawEffects(fx);
        }
        break;
      case 'select':
        renderer.drawTeamSelect({ clock, cursor, confirming, confirmYes, unlocked, unlockFlash });
        break;
      case 'match':
        if (match) {
          const stick = readInput();
          const words = promptFor(match).map(verb => strings.verbs[VERBS.indexOf(verb)] ?? verb);
          labelPads(words);
          // Taught through the first match, and always there over a set piece.
          const learning = online !== null || (run !== null && run.matchesPlayed === 0);
          const mine = match.restart?.side === 0 && match.phase === 'play';
          renderer.drawMatch(match, {
            // A paused match holds its picture: no time passes in it.
            dt,
            runScore: online ? null : total,
            best,
            aimX: stick.x,
            prompts: typed && (learning || mine) ? (['Z', 'X', 'C'] as const).map((key, i) => [key, words[i]] as const) : undefined
          });
          renderer.drawEffects(fx);
        }
        break;
      case 'shootout':
        if (shootout && match) renderer.drawShootout(shootout, { clock, teams: match.teams, kits: match.kits });
        break;
      case 'fullTime':
        if (match && run) {
          renderer.drawFullTime({
            clock,
            match,
            outcome: outcomeWord(),
            runScore: total,
            best
          });
        }
        break;
      case 'tables':
        if (run) renderer.drawTables({ run, clock });
        break;
      case 'bracket':
        if (run) renderer.drawBracket({ run, clock });
        break;
      case 'champion':
        if (run) renderer.drawChampion({ clock, team: playerTeam(run), runScore: total, best });
        break;
      case 'gameOver':
        if (run) renderer.drawGameOver({ clock, run, runScore: total, best });
        break;
      default:
    }
    panel?.tick();
    if (paused) renderer.drawPause();
    // The backing store is exactly FB x scale, so this blit is one whole-pixel
    // copy with nothing left over to letterbox.
    renderer.blit(ctx, canvas.width, canvas.height);
  }

  /**
   * The word under the full-time scorers. A group fixture is none of the three
   * the specification lists — you are not "through" for winning one — so it
   * gets no word and the table screen behind it does the talking.
   */
  function outcomeWord(): string {
    if (!run || !match) return '';
    if (run.over) return run.champion ? strings.champions : strings.gameOver;
    if (!lastKnockout) return '';
    return match.score[0] === match.score[1] ? strings.penalties : strings.through;
  }

  createGameLoop(update, render).start();
}
