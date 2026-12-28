/**
 * Cascade — the arcade's falling-block cabinet.
 *
 * Pure rules live in well.ts / piece.ts / bag.ts / run.ts; this module owns
 * DOM wiring, input (keyboard DAS + touch hold-buttons), and canvas
 * rendering. It expects the markup defined in
 * src/pages/[lang]/fun/cascade.astro.
 *
 * The gorge behind the well (scene.ts) and the block faces (tiles.ts) are
 * baked; this module blits them and draws what the run is doing on top: the
 * stack, the ghost, the sweep over a clearing row, the splash of a chain.
 */
import {
  createGameLoop,
  createStaticLayer,
  initScoreboard,
  setupHiDpiCanvas,
  createGameAudio,
  wireSoundToggles,
  createToaster,
  createEffects,
  formatClock,
  hash01,
  keep,
  mountCabinet,
  pixelBake,
  smooth,
  toRgb,
  listenUntilSwap,
  createPause,
  drawPauseMark,
  thump,
  tone
} from '../engine';
import { CASCADE_MUSIC, BASE_TEMPO, MAX_TEMPO, DANGER_TEMPO_LIFT, FOLK_TOP, tuneFor } from './music';
import { WELL_W, WELL_H, stackTop } from './well';
import { TILE, PREVIEW_TILE, CELL_COLORS, createTileSheet } from './tiles';
import {
  CANVAS_W,
  CANVAS_H,
  WELL_X,
  WELL_Y,
  PIT_W,
  PIT_H,
  NEXT,
  GAUGE,
  POOLS,
  RIM,
  THEMES,
  themeIndex,
  paintScene,
  drawWater,
  drawAir
} from './scene';
import { cellsOf, ROTATIONS, type ActivePiece, type PieceId } from './piece';
import {
  createRun,
  tickRun,
  shift,
  rotate,
  setSoftDrop,
  hardDrop,
  ghostPiece,
  CLEAR_TIME,
  LINES_PER_LEVEL,
  type CascadeRun,
  type RunEvent
} from './run';

/**
 * The stack the well holds behind the start card, so the first screen shows
 * the blocks. Cell values as in the well; the last string is the bottom row.
 */
const SHOWCASE = [
  '0000000033',
  '5000000330',
  '5500001000',
  '0522001007',
  '6022041777',
  '6664441335',
  '7774221355',
  '7116221354'
];

/** Jet and frame colour by chain link; the last one serves every deeper link. */
const CHAIN_COLORS = ['#bdf3ff', '#bdf3ff', '#ff9ce6', '#ffd23f', '#8dff8a', '#ff8a5c'];
const chainColor = (chain: number) => CHAIN_COLORS[Math.min(chain, CHAIN_COLORS.length - 1)];

/** Seconds a new gorge takes to pour in over the old one. */
const WIPE_TIME = 1.1;
const TRAIL_TIME = 0.24;
const GLINT_TIME = 0.2;
/** Seconds of a countdown that are counted out over the well. */
const COUNT_OUT = 10;

/** Spawn-state bounding box per piece, for centring the next preview. */
const PREVIEW_BOUNDS = ROTATIONS.map(states => {
  const cells = states[0];
  return {
    minX: Math.min(...cells.map(([x]) => x)),
    maxX: Math.max(...cells.map(([x]) => x)),
    minY: Math.min(...cells.map(([, y]) => y)),
    maxY: Math.max(...cells.map(([, y]) => y))
  };
});

/** Keyboard auto-shift: initial delay then repeat rate, in seconds. */
const DAS_DELAY = 0.17;
const DAS_REPEAT = 0.05;

// BASE_TEMPO and the MAX_TEMPO ceiling belong to the score and live with it in
// music.ts (the score is sized at the ceiling); this step is the ramp policy
// that winds it up as the level climbs. It is gentle (144 to 168 over eight
// levels) because the Game Boy's tunes hold their pace and only the stack
// speeds them up; the level is heard through the tune changing instead.
const TEMPO_PER_LEVEL = 3;

type Phase = 'idle' | 'play' | 'paused' | 'over';

/** A soft round light in one colour, stretched into every glow the board has. */
const glowDot = (color: string) =>
  keep(`cascade-glow-${color}`, () => {
    const tone = toRgb(color);
    return pixelBake(64, 64, 1, (x, y, plot) => {
      const d = Math.hypot(x - 31.5, y - 31.5) / 31.5;
      plot(tone, Math.max(0, 1 - d) ** 1.7);
    });
  });

/** The light a hard drop leaves: nothing at the top, brightest at the foot, soft at both sides. */
const shaft = (color: string) =>
  keep(`cascade-shaft-${color}`, () => {
    const tone = toRgb(color);
    return pixelBake(32, 96, 1, (x, y, plot) => {
      const side = Math.max(0, 1 - Math.abs(x - 15.5) / 15.5);
      plot(tone, smooth(0, 0.55, side) * (y / 95) ** 1.8);
    });
  });

export function initCascadeGame(): void {
  const mounted = mountCabinet('cascade-root');
  if (!mounted) return;
  const { root, canvas, ctx, el } = mounted;
  const startOverlay = el('start-overlay');
  const overOverlay = el('over-overlay');
  const startBtn = el('start-btn');
  const againBtn = el('again-btn');
  const finalScoreEl = el('final-score');
  const scoreEl = el('score');
  const linesEl = el('lines');
  const levelEl = el('level');
  const recordEl = el('record');
  const clockEl = el('clock');
  const clockItem = el('clock-item');
  const overTopOut = el('over-topout');
  const overTimeUp = el('over-timeup');
  const toastArea = el('toast-area');
  const { show: showToast } = createToaster(toastArea);

  const s = (key: string, fallback: string) => root.dataset[key] || fallback;
  const strings = {
    title: s('tTitle', 'Cascade'),
    next: s('tNext', 'Next'),
    chain: s('tChain', 'Chain ×{n}'),
    levelUp: s('tLevelUp', 'Level {n}'),
    newRecord: s('tNewRecord', 'New record!')
  };

  // --- Baked art -----------------------------------------------------------
  // One layer per gorge: the first is baked for the start screen, the rest as a run starts.
  const layers = THEMES.map(theme =>
    createStaticLayer(CANVAS_W, CANVAS_H, target => paintScene(target, theme, strings))
  );
  const bakedAt = THEMES.map(() => 0);
  const tiles = createTileSheet();
  let ratio = 1;
  let gorge = 0;
  function sceneLayer(index: number) {
    if (bakedAt[index] !== ratio) {
      layers[index].rebuild(ratio);
      bakedAt[index] = ratio;
    }
    return layers[index];
  }
  // No pointer math needed (a board tap just rotates), so the handle is unused.
  // Smoothing is off because every bake lands on the board pixel for pixel;
  // the tile sheet turns it on for the one case that scales.
  setupHiDpiCanvas(canvas, ctx, CANVAS_W, CANVAS_H, {
    smoothing: false,
    onApply: dpr => {
      ratio = dpr;
      tiles.rebuild(dpr);
      sceneLayer(gorge);
    }
  });
  const calm =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  // The danger glow's gradient never changes shape — only its strength does.
  const dangerGradient = ctx.createLinearGradient(0, WELL_Y, 0, WELL_Y + 70);
  dangerGradient.addColorStop(0, 'rgba(255, 30, 60, 1)');
  dangerGradient.addColorStop(1, 'rgba(255, 30, 60, 0)');

  // --- Game state ----------------------------------------------------------
  let phase: Phase = 'idle';
  /**
   * The two ways to play. Marathon is the open-ended stack the cabinet
   * shipped with; countdown is the same rules against a two-minute clock,
   * which keeps the score higher-is-better and so needs a second table
   * rather than a second kind of table.
   */
  type Mode = 'marathon' | 'countdown';
  const COUNTDOWN_SECONDS = 120;
  let mode: Mode = 'marathon';

  let run: CascadeRun = createRun(Math.random);
  let clock = 0;
  const fx = createEffects({
    gravityScale: 260,
    launchKick: 40,
    burstSpeed: 70,
    burstSize: 2,
    glowBlur: 5,
    sparks: true,
    floaterInk: '#1b1233',
    floaterSize: 13,
    floaterRise: 22,
    floaterLife: 1.1
  });
  /** Seconds left on the big centre banner (level-ups). */
  let bannerTimer = 0;
  let bannerText = '';
  /** Highest chain link hit during the current cascade, for the lamps. */
  let chainGlow = 0;
  let chainGlowTimer = 0;
  // Decoration only: none of it is read by the rules, and its scatter comes
  // from hash01, because the piece bag shares Math.random with the bursts.
  /** Distance the river has run; a chain's surge makes it run faster. */
  let flow = 0;
  let surge = 0;
  let sprayed = 0;
  /** Seconds left of the pour that brings a new gorge in, and what it covers. */
  let wipe = 0;
  let wipeFrom = 0;
  /** Where a hard drop fell, and the cells that last locked. */
  let trail: { x: number; y0: number; y1: number }[] = [];
  let trailTimer = 0;
  let trailColor = '#ffffff';
  let glint: { x: number; y: number }[] = [];
  let glintTimer = 0;
  /** The gauge beside the well, easing towards its real reading. */
  let gauge = 0;
  /** Last values written to the HUD, so render skips redundant DOM writes. */
  const hud = { score: -1, lines: -1, level: -1 };

  // One table per mode. Both are wired up front and only the finished run's
  // own board is ever shown, so the page never presents two rankings at once.
  const boards: Record<Mode, ReturnType<typeof initScoreboard>> = {
    marathon: initScoreboard(document.getElementById('highscores')),
    countdown: initScoreboard(document.getElementById('highscores-countdown'))
  };
  const board = () => boards[mode];
  /** The clock's readout before a run: there only for a countdown, and full. */
  function readyClock() {
    clockItem.hidden = mode !== 'countdown';
    clockEl.textContent = formatClock(COUNTDOWN_SECONDS);
    clockEl.classList.remove('hurry');
  }
  recordEl.textContent = `${board().best()}`;

  const audio = createGameAudio(CASCADE_MUSIC);
  wireSoundToggles(audio);

  /** Short notes one after another, for what the score says when the music is off. */
  function ring(notes: readonly number[], delay = 0) {
    const bus = audio.effectsBus();
    if (bus) notes.forEach((hz, i) => tone(bus, bus.ctx.currentTime + delay + i * 0.11, 'triangle', hz, 0.16, bus.level * 0.6));
  }

  const cellPx = (cx: number, cy: number) => ({
    x: WELL_X + cx * TILE,
    y: WELL_Y + cy * TILE
  });

  const spawnBurst = fx.burst;

  /** Throws `count` drops of water up from a stretch of row. */
  function spray(x: number, y: number, w: number, count: number, power: number, color: string) {
    if (calm?.matches) return;
    for (let n = 0; n < count; n++) {
      const id = sprayed++ % 997;
      const life = 0.45 + hash01(id, 3) * 0.55;
      fx.emit({
        x: x + hash01(id, 1) * w,
        y: y + (hash01(id, 2) - 0.5) * 8,
        vx: (hash01(id, 4) - 0.5) * power * 1.3,
        vy: -power * (0.35 + hash01(id, 5) * 0.85),
        life,
        color: n % 3 ? color : '#ffffff',
        size: 1.4 + hash01(id, 6) * 2.6,
        gravity: 1.3,
        shape: 'circle'
      });
    }
  }

  /** Lights the cells a piece has just locked into. */
  function markLock(piece: ActivePiece) {
    glint = cellsOf(piece).filter(c => c.y >= 0);
    glintTimer = GLINT_TIME;
  }

  function addFloater(x: number, y: number, text: string, color: string, size = 13) {
    // Big popups (chains, level-ups) linger longer, drift slower, and glow.
    fx.floater(x, y, text, color, size > 13 ? { size, life: 1.5, rise: 10, glow: true } : {});
  }

  /** Banks the run's score; announces (once per run) a beaten table best. */
  function bankScore() {
    const { best, newRecord } = board().bank(run.score);
    if (newRecord) showToast(`🏅 ${strings.newRecord}`);
    recordEl.textContent = `${best}`;
  }

  /**
   * The level's tempo, lifted while the stack is in danger or a countdown is
   * in its final stretch. The danger variant has no tempo of its own, so the
   * lift rides on whatever the ramp has reached.
   */
  function applyTempo() {
    const ramp = Math.min(MAX_TEMPO, BASE_TEMPO + (run.level - 1) * TEMPO_PER_LEVEL);
    const lifted = run.danger || run.finalStretch;
    audio.setTempo(lifted ? Math.round(ramp * DANGER_TEMPO_LIFT) : ramp);
  }

  /**
   * The tune the music is on or heading to (null is the folk tune, the form's
   * order); undefined when a move to it was overtaken before it landed.
   */
  let tune: ReturnType<typeof tuneFor> | undefined = null;

  /**
   * Moves the music to the level band's tune, at the next bar line. Held back
   * while the stack is in danger, since a scene change would take the score
   * out of the danger variant; the release calls this again. Coming back
   * round to the folk tune starts it from its top rather than where it was
   * left three bands ago.
   */
  function applyTune() {
    const want = tuneFor(run.level);
    if (run.danger || want === tune) return;
    tune = want;
    if (want === null) {
      audio.setScene(null);
      audio.setSection(FOLK_TOP);
    } else {
      audio.setScene(want);
    }
  }

  // Held as a phase of its own, so that whatever asks for 'play' stops with it.
  createPause(canvas, () => phase === 'play', on => {
    phase = on ? 'paused' : 'play';
    letGo();
    audio.setPaused(on);
  });

  /** Takes off the board whatever the last run left moving on it. */
  function clearShow() {
    fx.clear();
    bannerTimer = 0;
    chainGlow = 0;
    chainGlowTimer = 0;
    surge = trailTimer = glintTimer = 0;
  }

  function startRun() {
    // Bake every gorge now: a first bake at a level-up would stall a falling piece.
    THEMES.forEach((_, index) => sceneLayer(index));
    run = createRun(Math.random, mode === 'countdown' ? COUNTDOWN_SECONDS : 0);
    clearShow();
    readyClock();
    recordEl.textContent = `${board().best()}`;
    board().beginRun();
    letGo();
    phase = 'play';
    applyTempo();
    // start() always opens on the form's order, the folk tune, level 1's band.
    tune = null;
    audio.start();
  }

  function endRun(reason: 'topOut' | 'timeUp') {
    phase = 'over';
    setSoftDrop(run, false);
    // The score's own ending for this reason, which stops the music once it
    // has sounded; with the music muted it cannot play, so the shared effect
    // marks the end instead.
    if (!audio.playEnding(reason)) {
      audio.playSfx('gameover');
      audio.stop();
    }
    bankScore();
    finalScoreEl.textContent = `${run.score}`;
    // The two endings get their own server-rendered headline; a clock running
    // out is not the same defeat as the well filling up.
    overTopOut.hidden = reason !== 'topOut';
    overTimeUp.hidden = reason !== 'timeUp';
    overOverlay.style.display = 'flex';
    // After the overlay is visible, so the initials input can take focus.
    board().show(run.score);
  }

  function handleEvents(events: RunEvent[]) {
    for (const event of events) {
      if (event.type === 'clear') {
        // The words hang just over the stack, clear of the rows going out.
        const cy = Math.max(WELL_Y + 74, WELL_Y + Math.min(stackTop(run.well), ...event.rows) * TILE - 16);
        // Burst a spray from every cleared cell in its own colour.
        for (const row of event.rows) {
          for (let x = 0; x < WELL_W; x++) {
            const colour = CELL_COLORS[run.well[row * WELL_W + x]] || '#e2e8f0';
            const p = cellPx(x + 0.5, row + 0.5);
            spawnBurst(p.x, p.y, 2, colour, { speed: 90, life: 0.55, gravity: 1 });
          }
        }
        // A new popup lands about where the last one still hangs, so that one goes.
        for (const f of fx.floaters) f.life = Math.min(f.life, 0.12);
        // The splash grows with the rows cleared and again with every link.
        const force = Math.min(6, event.rows.length + (event.chain - 1) * 2);
        surge = Math.min(1, Math.max(surge, 0.12 + force * 0.16));
        const colour = chainColor(event.chain);
        for (const row of event.rows) {
          spray(WELL_X, WELL_Y + row * TILE + 6, PIT_W, 8 + force * 3, 130 + force * 46, colour);
        }
        if (event.chain > 1) {
          for (let i = 0; i < Math.min(4, event.chain - 1); i++) {
            spray(POOLS[i].cx - 26, POOLS[i].cy - 2, 52, 20, 130 + event.chain * 16, colour);
          }
          // The cascade pays: big popup, lamp, and the bright bell run.
          chainGlow = Math.max(chainGlow, event.chain);
          chainGlowTimer = 1.6;
          addFloater(
            WELL_X + PIT_W / 2,
            cy - 27,
            strings.chain.replace('{n}', String(event.chain)),
            colour,
            24
          );
          audio.playSfx('rescue');
        } else {
          // A plain clear is not a chain: the last one's pools go out with it.
          chainGlow = 0;
          chainGlowTimer = 0;
          audio.playSfx('score');
        }
        addFloater(WELL_X + PIT_W / 2, cy, `+${event.points}`, '#ffe14a', event.chain > 1 ? 20 : 17);
        // Bank the run as it grows so a closed tab keeps the record.
        bankScore();
      } else if (event.type === 'levelUp') {
        bannerText = strings.levelUp.replace('{n}', String(event.level));
        bannerTimer = 1.6;
        applyTempo();
        applyTune();
        // Behind the clear's own notes, and unlike them.
        if (!audio.playStinger('levelUp')) ring([523, 659, 988], 0.22);
        // A flourish of sparks around the well rim.
        for (let n = 0; n < 26; n++) {
          const along = Math.random();
          const side = Math.random() < 0.5;
          spawnBurst(
            side ? WELL_X + along * PIT_W : Math.random() < 0.5 ? WELL_X : WELL_X + PIT_W,
            side ? (Math.random() < 0.5 ? WELL_Y : WELL_Y + PIT_H) : WELL_Y + along * PIT_H,
            1,
            '#facc15',
            { speed: 55, life: 0.8 }
          );
        }
      } else if (event.type === 'danger') {
        // A band change still waiting for its bar line is replaced by the
        // danger jump, and the release would go back to the old tune, so it
        // is forgotten here and made again on recovery.
        const at = audio.section();
        if (event.on && at && at.scene !== tune) tune = undefined;
        // The authored danger variant comes in (or goes) at the next bar line.
        audio.setDanger(event.on);
        // A band change that arrived during danger lands now, on the same bar line.
        if (!event.on) applyTune();
        applyTempo();
      } else if (event.type === 'finalStretch') {
        if (!audio.playStinger('hurry')) ring([880, 660, 880, 660]);
        clockEl.classList.add('hurry');
        applyTempo();
      } else if (event.type === 'topOut') {
        endRun('topOut');
      } else if (event.type === 'timeUp') {
        endRun('timeUp');
      }
    }
  }

  // --- Input ----------------------------------------------------------------
  const held = { left: false, right: false };
  /** Direction DAS is currently driving: the most recent still-held press. */
  let dasDir: -1 | 0 | 1 = 0;
  let dasTimer = 0;
  let arrTimer = 0;
  /** A turn and a step asked for while a row was going out, for the piece that comes next. */
  let next: { turn: -1 | 0 | 1; step: -1 | 0 | 1 } = { turn: 0, step: 0 };
  const between = () => run.phase === 'clearing' || run.phase === 'settling';

  /** Forgets every key and thumb. */
  function letGo() {
    held.left = held.right = false;
    dasDir = 0;
    next = { turn: 0, step: 0 };
    setSoftDrop(run, false);
  }

  function step(dir: -1 | 1) {
    if (phase !== 'play') return;
    if (between()) next.step = dir;
    else shift(run, dir);
  }

  function startDas(dir: -1 | 1) {
    dasDir = dir;
    dasTimer = 0;
    arrTimer = 0;
  }

  function press(dir: -1 | 1) {
    const key = dir < 0 ? 'left' : 'right';
    if (held[key]) return;
    held[key] = true;
    startDas(dir);
    step(dir);
  }

  function release(dir: -1 | 1) {
    held[dir < 0 ? 'left' : 'right'] = false;
    if (dasDir !== dir) return;
    // Fall back to the other, still-physically-held key (its OS repeats are
    // suppressed, so DAS must pick it back up or it goes dead).
    if (held.left) startDas(-1);
    else if (held.right) startDas(1);
    else dasDir = 0;
  }

  function doRotate(dir: 1 | -1) {
    if (phase !== 'play') return;
    if (between()) next.turn = dir;
    else if (rotate(run, dir)) audio.playSfx('blip');
  }

  function doHardDrop() {
    if (phase !== 'play' || !run.piece) return;
    const landing = ghostPiece(run);
    if (landing) {
      const drop = landing.y - run.piece.y;
      trail = cellsOf(landing)
        // One shaft a column, above the piece's topmost cell there.
        .filter((c, _, all) => c.y >= 0 && !all.some(o => o.x === c.x && o.y < c.y))
        .map(c => ({ x: c.x, y0: Math.max(0, c.y - drop), y1: c.y }));
      trailTimer = drop > 0 ? TRAIL_TIME : 0;
      trailColor = CELL_COLORS[landing.id + 1];
      markLock(landing);
    }
    const events = hardDrop(run);
    handleEvents(events);
    // A drop that tops out already played its defeat jingle in endRun —
    // don't thud and kick dust over the game-over screen.
    if (events.some(e => e.type === 'topOut')) return;
    audio.playSfx('hit');
    if (landing) {
      for (const c of cellsOf(landing)) {
        if (c.y < 0) continue;
        const p = cellPx(c.x + 0.5, c.y + 1);
        spawnBurst(p.x, p.y, 2, '#e8f6ff', { speed: 42, life: 0.34, size: 1.5 });
      }
    }
  }

  const GAME_KEYS = new Set([
    'ArrowLeft',
    'ArrowRight',
    'ArrowDown',
    'ArrowUp',
    ' ',
    'z',
    'Z',
    'x',
    'X'
  ]);

  const onKeydown = (e: KeyboardEvent) => {
    if (phase !== 'play' && phase !== 'paused') return;
    if (GAME_KEYS.has(e.key)) e.preventDefault();
    if (phase === 'paused') return;
    if (e.repeat) return; // DAS handles repeats at a steady, framerate-safe rate
    switch (e.key) {
      case 'ArrowLeft':
        press(-1);
        break;
      case 'ArrowRight':
        press(1);
        break;
      case 'ArrowDown':
        setSoftDrop(run, true);
        break;
      case 'ArrowUp':
      case 'x':
      case 'X':
        doRotate(1);
        break;
      case 'z':
      case 'Z':
        doRotate(-1);
        break;
      case ' ':
        doHardDrop();
        break;
    }
  };
  const onKeyup = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') release(-1);
    else if (e.key === 'ArrowRight') release(1);
    else if (e.key === 'ArrowDown') setSoftDrop(run, false);
  };
  listenUntilSwap(document, 'keydown', onKeydown);
  listenUntilSwap(document, 'keyup', onKeyup);

  // Touch pads: hold-to-repeat for shift and soft drop, taps for the rest.
  // `tap` is the single-step action for keyboard/AT activation — those fire
  // click (with detail 0), never pointerdown, so without it the aria-labelled
  // buttons would be announced but dead to a switch or keyboard user.
  function wireHoldButton(id: string, down: () => void, up?: () => void, tap?: () => void) {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      down();
    });
    for (const evt of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
      btn.addEventListener(evt, () => up?.());
    }
    btn.addEventListener('click', e => {
      if (e.detail === 0) (tap ?? down)();
    });
  }
  wireHoldButton(
    'btn-left',
    () => press(-1),
    () => release(-1),
    () => step(-1)
  );
  wireHoldButton(
    'btn-right',
    () => press(1),
    () => release(1),
    () => step(1)
  );
  wireHoldButton(
    'btn-down',
    () => phase === 'play' && setSoftDrop(run, true),
    () => setSoftDrop(run, false),
    () => {
      // One keyboard activation = a short soft-drop pulse. Capture the run
      // so the delayed release can't touch a successor run's state.
      if (phase !== 'play') return;
      const target = run;
      setSoftDrop(target, true);
      setTimeout(() => setSoftDrop(target, false), 150);
    }
  );
  wireHoldButton('btn-rotate', () => doRotate(1));
  wireHoldButton('btn-drop', () => doHardDrop());

  // Tapping the board spins the piece — the natural mobile gesture.
  canvas.addEventListener('click', () => doRotate(1));

  // --- Update ----------------------------------------------------------------

  function update(dt: number) {
    clock += dt;
    bannerTimer = Math.max(0, bannerTimer - dt);
    chainGlowTimer = Math.max(0, chainGlowTimer - dt);
    // Keep the lamps lit through the whole cascade — clearing *and* the
    // settling between links — dropping them only once play resumes.
    if (chainGlowTimer === 0 && run.phase === 'falling') chainGlow = 0;
    fx.update(dt);
    trailTimer = Math.max(0, trailTimer - dt);
    glintTimer = Math.max(0, glintTimer - dt);
    wipe = Math.max(0, wipe - dt);
    surge = Math.max(0, surge - dt * 0.55);
    if (!calm?.matches) flow += dt * (85 + surge * 150);
    const full = phase === 'idle' ? 0.35 : run.timeLimit > 0
      ? run.timeLeft / run.timeLimit
      : (run.lines % LINES_PER_LEVEL) / LINES_PER_LEVEL;
    gauge += (full - gauge) * Math.min(1, dt * 5);
    if (phase !== 'play') return;

    // Delayed auto-shift while a direction is held.
    if (dasDir !== 0) {
      const prev = dasTimer;
      dasTimer += dt;
      if (dasTimer >= DAS_DELAY) {
        // Credit the repeat clock only with time past the delay threshold,
        // so the first repeat doesn't land up to a frame early.
        arrTimer += dasTimer - Math.max(prev, DAS_DELAY);
        while (arrTimer >= DAS_REPEAT) {
          arrTimer -= DAS_REPEAT;
          shift(run, dasDir);
        }
      }
    }

    const before = run.piece;
    const left = Math.ceil(run.timeLeft);
    const events = tickRun(run, dt);
    if (before && events.some(e => e.type === 'lock')) {
      markLock(before);
      // Softer than a hard drop's, and under whatever the lock goes on to clear.
      const bus = events.some(e => e.type === 'topOut') ? null : audio.effectsBus();
      if (bus) thump(bus, bus.ctx.currentTime, 'triangle', 190, 85, 0.07, bus.level * 0.7);
    }
    handleEvents(events);
    if (run.phase === 'falling' && (next.turn || next.step)) {
      const { turn, step: aside } = next;
      next = { turn: 0, step: 0 };
      if (turn) doRotate(turn);
      if (aside) {
        shift(run, aside);
        // A key still held goes on repeating from this step, not on top of it.
        if (dasDir === aside) arrTimer = 0;
      }
    }
    if (run.timeLimit > 0) {
      clockEl.textContent = formatClock(run.timeLeft);
      const now = Math.ceil(run.timeLeft);
      if (now < left && now > 0 && now <= COUNT_OUT) {
        const bus = audio.effectsBus();
        if (bus) tone(bus, bus.ctx.currentTime, 'sine', now > 3 ? 1320 : 1760, 0.05, bus.level * 0.25);
      }
    }
  }

  // --- Rendering ---------------------------------------------------------------

  /** A cell of the well, or of the showcase stack before the first run. */
  function cellAt(x: number, y: number): number {
    if (phase !== 'idle') return run.well[y * WELL_W + x];
    const row = SHOWCASE[y - (WELL_H - SHOWCASE.length)];
    return row ? Number(row[x]) : 0;
  }

  // The ghost only moves when the piece does, and the well can't change
  // under an in-flight piece — tryMove returns a fresh object on every
  // successful move, so piece identity is a complete cache key. Recomputing
  // per frame would walk the whole drop height in allocations.
  let ghostFor: typeof run.piece = null;
  let ghostCached: typeof run.piece = null;
  function currentGhost() {
    if (run.piece !== ghostFor) {
      ghostFor = run.piece;
      ghostCached = run.piece ? ghostPiece(run) : null;
    }
    return ghostCached;
  }

  function drawGhost() {
    if (run.phase !== 'falling' || phase === 'idle') return;
    const ghost = currentGhost();
    const piece = run.piece;
    if (!ghost || !piece || ghost.y === piece.y) return;
    for (const c of cellsOf(ghost)) {
      if (c.y < 0) continue;
      const p = cellPx(c.x, c.y);
      ctx.fillStyle = CELL_COLORS[piece.id + 1];
      ctx.globalAlpha = 0.3;
      ctx.fillRect(p.x + 2, p.y + 2, TILE - 4, TILE - 4);
      ctx.globalAlpha = 0.95;
      // Its own colour, with a white line inside to lift it off the glass:
      // the lightened shade would turn timber's ghost into gold's.
      ctx.strokeStyle = CELL_COLORS[piece.id + 1];
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x + 2, p.y + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x + 3.5, p.y + 3.5, TILE - 7, TILE - 7);
      ctx.globalAlpha = 1;
    }
  }

  function drawNextPreview() {
    const id: PieceId = run.nextId;
    const size = PREVIEW_TILE;
    const b = PREVIEW_BOUNDS[id];
    const ox = NEXT.cx - ((b.maxX - b.minX + 1) * size) / 2 - b.minX * size;
    const oy = NEXT.cy - ((b.maxY - b.minY + 1) * size) / 2 - b.minY * size;
    for (const [cx, cy] of ROTATIONS[id][0]) {
      tiles.draw(ctx, ox + cx * size, oy + cy * size, id + 1, size);
    }
  }

  /** The gorge, and the pour that carries one level band into the next. */
  function drawScene() {
    const want = themeIndex(run.level);
    if (want !== gorge) {
      wipeFrom = gorge;
      gorge = want;
      wipe = calm?.matches ? 0 : WIPE_TIME;
    }
    const moving = calm?.matches ? 0 : clock;
    const rush = calm?.matches ? 0 : surge;
    const layer = sceneLayer(gorge);
    if (wipe <= 0) {
      layer.draw(ctx);
      drawAir(ctx, THEMES[gorge], moving);
      drawWater(ctx, THEMES[gorge], flow, rush, chainGlow);
      return;
    }
    sceneLayer(wipeFrom).draw(ctx);
    drawWater(ctx, THEMES[wipeFrom], flow, rush, chainGlow);
    const t = 1 - wipe / WIPE_TIME;
    const edge = t * t * (CANVAS_H + 30);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, CANVAS_W, edge);
    ctx.clip();
    layer.draw(ctx);
    drawAir(ctx, THEMES[gorge], moving);
    drawWater(ctx, THEMES[gorge], flow, rush, chainGlow);
    ctx.restore();
    // The front of the pour: a band of foam, thin enough to read through.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(0, edge - 26, CANVAS_W, 26);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    for (let x = 0; x <= CANVAS_W; x += 9) {
      const r = 3 + hash01(x, 7) * 5;
      const y = edge + Math.sin(x * 0.09 + clock * 9) * 3;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  /** The locked blocks and their shadow; rows being swept are drawn elsewhere. */
  function drawStack(target: CanvasRenderingContext2D, clearing: number[]) {
    // Only a cell with open glass to its right or below shows any shadow.
    target.fillStyle = 'rgba(0, 0, 16, 0.34)';
    for (let y = 0; y < WELL_H; y++) {
      for (let x = 0; x < WELL_W; x++) {
        if (cellAt(x, y) === 0) continue;
        const p = cellPx(x, y);
        const openRight = x < WELL_W - 1 && cellAt(x + 1, y) === 0;
        const openBelow = y < WELL_H - 1 && cellAt(x, y + 1) === 0;
        if (openRight) target.fillRect(p.x + TILE, p.y + 4, 4, openBelow ? TILE : TILE - 4);
        if (openBelow) target.fillRect(p.x + 4, p.y + TILE, TILE - 4, 4);
      }
    }
    for (let y = 0; y < WELL_H; y++) {
      if (clearing.includes(y)) continue;
      for (let x = 0; x < WELL_W; x++) {
        const v = cellAt(x, y);
        if (v !== 0) tiles.draw(target, WELL_X + x * TILE, WELL_Y + y * TILE, v);
      }
    }
  }

  // The pit as it stands, glass and blocks together. It only changes when a
  // piece locks or a row falls, so every other frame is a single blit.
  const pit = (() => {
    const own = document.createElement('canvas');
    return { canvas: own, ctx: own.getContext('2d', { alpha: false }), key: '' };
  })();
  function pitChanged(clearing: number[]): boolean {
    if (pit.canvas.width !== PIT_W * ratio) {
      pit.canvas.width = PIT_W * ratio;
      pit.canvas.height = PIT_H * ratio;
      pit.key = '';
    }
    const key = `${gorge}|${phase === 'idle'}|${clearing.join()}|${run.well.join('')}`;
    if (key === pit.key) return false;
    pit.key = key;
    return true;
  }

  function drawGauge() {
    const h = GAUGE.h * Math.max(0, Math.min(1, gauge));
    if (h < 1) return;
    ctx.fillStyle = run.finalStretch ? '#ff5a4a' : '#ffd23f';
    ctx.fillRect(GAUGE.x, GAUGE.y + GAUGE.h - h, GAUGE.w, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillRect(GAUGE.x, GAUGE.y + GAUGE.h - h, 1.4, h);
    ctx.fillRect(GAUGE.x, GAUGE.y + GAUGE.h - h, GAUGE.w, 2);
  }

  /** The shaft a hard drop leaves behind it, brightest at the landing. */
  function drawTrail() {
    if (trailTimer <= 0) return;
    const fade = trailTimer / TRAIL_TIME;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.beginPath();
    ctx.rect(WELL_X, WELL_Y, PIT_W, PIT_H);
    ctx.clip();
    // One shaft to a column, however many of the piece's cells fell down it.
    for (const c of trail) {
      if (trail.some(o => o.x === c.x && o.y1 > c.y1)) continue;
      const top = Math.min(...trail.filter(o => o.x === c.x).map(o => o.y0));
      const p = cellPx(c.x, top);
      const h = (c.y1 - top) * TILE;
      ctx.globalAlpha = 0.5 * fade;
      ctx.drawImage(shaft(trailColor), p.x - TILE * 0.2, p.y, TILE * 1.4, h);
    }
    ctx.restore();
  }

  /**
   * A clearing row is swept from the middle out: a jet of light runs along it
   * and each block brightens and dissolves as the jet passes.
   */
  function drawClearing() {
    const t = Math.max(0, Math.min(1, 1 - run.clearTimer / CLEAR_TIME));
    const colour = chainColor(run.chain);
    const reach = Math.min(1, t / 0.6) * (PIT_W / 2);
    const mid = WELL_X + PIT_W / 2;
    const thin = 1 - Math.max(0, (t - 0.5) / 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.rect(WELL_X, WELL_Y, PIT_W, PIT_H);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    for (const y of run.clearingRows) {
      const py = WELL_Y + y * TILE;
      for (let x = 0; x < WELL_W; x++) {
        const v = run.well[y * WELL_W + x];
        if (v === 0) continue;
        const wait = (Math.abs(x - 4.5) / 4.5) * 0.5;
        const gone = Math.max(0, Math.min(1, (t - wait) / 0.36));
        if (gone >= 1) continue;
        // Lit through as the jet reaches it, then dissolved into it.
        ctx.globalAlpha = 1 - gone * gone;
        tiles.draw(ctx, WELL_X + x * TILE, py, v, TILE, 1 - gone * 0.18);
        ctx.imageSmoothingEnabled = true;
        const lit = Math.min(1, Math.max(0, (t - wait + 0.16) / 0.2)) * (1 - gone);
        ctx.globalAlpha = lit * 0.75;
        ctx.drawImage(glowDot('#ffffff'), WELL_X + (x - 0.35) * TILE, py - TILE * 0.35, TILE * 1.7, TILE * 1.7);
      }
      // The jet: a soft body in the chain's colour round a white core, both
      // drawn out to nothing at their ends.
      ctx.globalCompositeOperation = 'lighter';
      for (const [tone, tall, long, a] of [
        [colour, 62, 1.18, 0.6],
        [colour, 26, 1.08, 0.8],
        ['#ffffff', 13, 1, 1]
      ] as const) {
        const h = tall * (0.35 + 0.65 * thin);
        ctx.globalAlpha = a * thin * thin;
        ctx.drawImage(glowDot(tone), mid - reach * long, py + TILE / 2 - h / 2, reach * long * 2, h);
      }
      // Each head of it throws the light forward.
      for (const side of [-1, 1]) {
        const x = mid + side * reach * 0.92;
        ctx.globalAlpha = thin * Math.min(1, (1 - t) * 3);
        ctx.drawImage(glowDot(colour), x - 26, py + TILE / 2 - 26, 52, 52);
        ctx.drawImage(glowDot('#ffffff'), x - 9, py + TILE / 2 - 16, 18, 32);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  /** Lights the frame: red while the stack is in danger, else the chain's colour. */
  function drawFrameLight() {
    const steady = calm?.matches;
    const danger = run.danger && phase === 'play';
    if (danger) {
      ctx.globalAlpha = steady ? 0.85 : 0.75 + 0.25 * Math.sin(clock * 7);
      ctx.strokeStyle = '#ff3b3b';
    } else if (chainGlow > 1) {
      ctx.globalAlpha = Math.min(1, chainGlowTimer / 0.5);
      ctx.strokeStyle = chainColor(chainGlow);
    } else {
      return;
    }
    // The stones themselves take the light, so their joints and carving still show.
    const shine = ctx.globalAlpha;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.rect(WELL_X - RIM, WELL_Y - RIM, PIT_W + RIM * 2, PIT_H + RIM * 2);
    ctx.rect(WELL_X, WELL_Y, PIT_W, PIT_H);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fill('evenodd');
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = shine * 0.3;
    ctx.fill('evenodd');
    ctx.globalAlpha = shine;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(WELL_X - 0.75, WELL_Y - 0.75, PIT_W + 1.5, PIT_H + 1.5);
    ctx.globalAlpha = 1;
  }

  /** Popups and banner text wear a dark outline: they land on any colour of block. */
  function drawOutlined(text: string, x: number, y: number, size: number, color: string) {
    ctx.font = `bold ${size}px monospace`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, size * 0.28);
    ctx.strokeStyle = '#1b0f36';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  /** The level-up ribbon, in the sky over the well so it never covers play. */
  function drawBanner() {
    if (bannerTimer <= 0) return;
    const age = 1.6 - bannerTimer;
    const slide = calm?.matches ? 0 : Math.max(0, 1 - age / 0.18) * -34;
    ctx.save();
    ctx.globalAlpha = Math.min(1, bannerTimer / 0.35);
    ctx.translate(WELL_X + PIT_W / 2, 18 + slide);
    ctx.fillStyle = '#b3203f';
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * 70, -9);
      ctx.lineTo(side * 112, -9);
      ctx.lineTo(side * 101, 4);
      ctx.lineTo(side * 112, 17);
      ctx.lineTo(side * 70, 17);
    }
    ctx.fill();
    ctx.fillStyle = '#ff4d6a';
    ctx.fillRect(-86, -15, 172, 29);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillRect(-86, -13, 172, 1.5);
    ctx.fillRect(-86, 10.5, 172, 1.5);
    drawOutlined(bannerText.toUpperCase(), 0, 0, 20, '#fff3b0');
    ctx.restore();
  }

  /** A countdown's last seconds, where the ribbon hangs: nobody looks up at a clock with a piece in hand. */
  function drawCountOut() {
    if (phase !== 'play' || bannerTimer > 0 || run.timeLimit <= 0 || run.timeLeft > COUNT_OUT) return;
    const left = Math.ceil(run.timeLeft);
    const fresh = calm?.matches ? 0 : Math.max(0, 1 - (left - run.timeLeft) / 0.25);
    drawOutlined(`${left}`, WELL_X + PIT_W / 2, 17, 28 + fresh * 6, left > 3 ? '#fff3b0' : '#ff8a7a');
  }

  function render() {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawScene();
    drawGauge();

    const clearing = run.phase === 'clearing' ? run.clearingRows : [];
    if (wipe > 0 || !pit.ctx) drawStack(ctx, clearing);
    else {
      if (pitChanged(clearing)) {
        pit.ctx.setTransform(ratio, 0, 0, ratio, -WELL_X * ratio, -WELL_Y * ratio);
        layers[gorge].draw(pit.ctx);
        drawStack(pit.ctx, clearing);
      }
      ctx.drawImage(pit.canvas, WELL_X, WELL_Y, PIT_W, PIT_H);
    }
    drawTrail();
    if (glintTimer > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.65 * (glintTimer / GLINT_TIME)})`;
      for (const c of glint) {
        if (clearing.includes(c.y)) continue;
        ctx.fillRect(WELL_X + c.x * TILE, WELL_Y + c.y * TILE, TILE, TILE);
      }
    }
    if (clearing.length > 0) drawClearing();

    // Danger glow when the stack crowds the spawn rows, under the piece in hand.
    const top = stackTop(run.well);
    if (top <= 4 && phase === 'play') {
      // Hoisted gradient, alpha-modulated per frame (the sims' sky trick).
      const beat = calm?.matches ? 0 : 0.14 * Math.sin(clock * 7);
      ctx.globalAlpha = (0.72 + beat) * (1 - top / 10);
      ctx.fillStyle = dangerGradient;
      ctx.fillRect(WELL_X, WELL_Y, PIT_W, 70);
      ctx.globalAlpha = 1;
    }
    drawFrameLight();

    // Popups go over the ghost, whose outline ran through the figures, and under
    // the piece in hand: a chain's still hang there when it has to be placed.
    drawGhost();
    fx.drawParticles(ctx);
    for (const f of fx.floaters) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.4));
      drawOutlined(f.text, f.x, f.y, f.size, f.color);
    }
    ctx.globalAlpha = 1;

    if (run.piece) {
      for (const c of cellsOf(run.piece)) {
        if (c.y < 0) continue;
        const p = cellPx(c.x, c.y);
        tiles.draw(ctx, p.x, p.y, run.piece.id + 1);
      }
    }

    drawNextPreview();

    drawBanner();
    drawCountOut();

    // The well goes dark while the run is held, so a pause is never a look
    // round for the next move against a clock.
    if (phase === 'paused') {
      ctx.fillStyle = '#0d2c44';
      ctx.fillRect(WELL_X, WELL_Y, PIT_W, PIT_H);
      drawPauseMark(ctx, WELL_X + PIT_W / 2, WELL_Y + PIT_H / 2);
    }

    // These only change on clear events; skip the DOM writes otherwise.
    if (hud.score !== run.score) {
      hud.score = run.score;
      scoreEl.textContent = `${run.score}`;
    }
    if (hud.lines !== run.lines) {
      hud.lines = run.lines;
      linesEl.textContent = `${run.lines}`;
    }
    if (hud.level !== run.level) {
      hud.level = run.level;
      levelEl.textContent = `${run.level}`;
    }
  }

  // Mode picker on the start screen. The blurbs are server-rendered siblings
  // rather than runtime strings, so they stay on the `useTranslations` path.
  // Scoped to the picker group on purpose: the game-over screen's "change
  // mode" button borrows `.mode-btn` for its look, and an unscoped query
  // would wire it as a third mode and reset the run's mode on click.
  const modeButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.modes .mode-btn'));
  const blurbs: Record<Mode, HTMLElement> = {
    marathon: el('blurb-marathon'),
    countdown: el('blurb-countdown')
  };
  for (const btn of modeButtons) {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode === 'countdown' ? 'countdown' : 'marathon';
      for (const other of modeButtons) {
        const on = other === btn;
        other.classList.toggle('is-active', on);
        other.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      blurbs.marathon.hidden = mode !== 'marathon';
      blurbs.countdown.hidden = mode !== 'countdown';
      recordEl.textContent = `${board().best()}`;
      readyClock();
    });
  }

  startBtn.addEventListener('click', () => {
    startOverlay.style.display = 'none';
    startRun();
  });

  againBtn.addEventListener('click', () => {
    overOverlay.style.display = 'none';
    board().hide();
    startRun();
  });

  // Back to the picker. Without this the start screen is gone for the rest of
  // the visit and whichever mode you opened with is the only one you can play.
  el('change-mode-btn').addEventListener('click', () => {
    overOverlay.style.display = 'none';
    board().hide();
    startOverlay.style.display = '';
    // The picker stands over the well it opened on, not over the last run's.
    phase = 'idle';
    run = createRun(Math.random);
    clearShow();
    readyClock();
  });

  // Cheat-mode handle, only when the page is opened with #dev: exposes the
  // live run and the real input paths so a bot (or a curious player) can
  // drive full games in a real browser — how the cabinet gets playtested.
  // Retired with the page it drives, so a ClientRouter swap can't leave the
  // global pointing at a dead board.
  if (window.location.hash === '#dev') {
    const devWindow = window as unknown as Record<string, unknown>;
    devWindow.cascadeDev = {
      getRun: () => run,
      shift: (dir: -1 | 1) => shift(run, dir),
      rotate: (dir: 1 | -1) => doRotate(dir),
      hardDrop: () => doHardDrop(),
      softDrop: (on: boolean) => setSoftDrop(run, on)
    };
    document.addEventListener('astro:before-swap', () => delete devWindow.cascadeDev, {
      once: true
    });
  }

  createGameLoop(update, render).start();
}
