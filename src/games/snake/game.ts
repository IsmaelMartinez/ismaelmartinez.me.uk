/**
 * Snake — classic grid snake with smooth, interpolated movement.
 *
 * Pure rules live in logic.ts; this module owns DOM wiring, the fixed-step
 * loop, and what is drawn when; scene.ts paints the garden and creature.ts the
 * snake and its fruit. It expects the markup defined in
 * src/pages/[lang]/fun/snake.astro.
 */
import {
  createGameLoop,
  createStaticLayer,
  initScoreboard,
  setupHiDpiCanvas,
  createGameAudio,
  wireSoundToggles,
  createEffects,
  hash01,
  mountCabinet,
  listenUntilSwap,
  createPause,
  drawPauseMark
} from '../engine';
import { BASE_TEMPO, BUZZER, SNAKE_MUSIC, stingerSeconds, tempoForStep } from './music';
import {
  COLS,
  ARENA_WALLS,
  BONUS_TICKS,
  BONUS_POINTS,
  WALL_GRACE_STEPS,
  FOOD_POINTS,
  createSnakeState,
  queueDirection,
  step,
  stepInterval,
  type SnakeState,
  type Vec
} from './logic';
import {
  BOARD,
  CELL,
  CLOUD_H,
  CLOUD_W,
  MARGIN,
  SIZE,
  drawOverhead,
  drawWall,
  drawWarning,
  paintCloud,
  paintGround
} from './scene';
import { drawApple, drawBonus, drawSnake } from './creature';

const DEATH_DELAY = 0.9; // seconds between dying and the game-over overlay
/** Seconds the snake waits before its first step, to find it and to choose a way; turns count already. */
const START_HOLD = 0.8;
/** The same after a pause, only long enough for the eye to get back. */
const RESUME_HOLD = 0.4;
/** How far a finger goes, in pixels, for a turn while it is still down, and for a flick when it lifts. */
const DRAG = 16;
const FLICK = 12;
/** Seconds for a new part of the garden to spread out from the apple that brought it. */
const REVEAL = 0.6;
/** How fast a swallowed apple travels down the body, in cells a second. */
const SWALLOW_SPEED = 9;
/** The lap the title-screen snake runs round the start card, and its length in cells. */
const LAP: readonly Vec[] = (() => {
  const cells: Vec[] = [];
  const near = 1;
  const far = COLS - 2;
  for (let x = near; x < far; x++) cells.push({ x, y: near });
  for (let y = near; y < far; y++) cells.push({ x: far, y });
  for (let x = far; x > near; x--) cells.push({ x, y: far });
  for (let y = far; y > near; y--) cells.push({ x: near, y });
  return cells;
})();
const LAP_LENGTH = 11;

const DIRECTIONS: Record<string, Vec> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
};

const KEY_DIRECTIONS: Record<string, Vec> = {
  ArrowUp: DIRECTIONS.up,
  w: DIRECTIONS.up,
  W: DIRECTIONS.up,
  ArrowDown: DIRECTIONS.down,
  s: DIRECTIONS.down,
  S: DIRECTIONS.down,
  ArrowLeft: DIRECTIONS.left,
  a: DIRECTIONS.left,
  A: DIRECTIONS.left,
  ArrowRight: DIRECTIONS.right,
  d: DIRECTIONS.right,
  D: DIRECTIONS.right
};

type Phase = 'idle' | 'play' | 'dying' | 'over';

const px = (cell: number) => cell * CELL + CELL / 2;

export function initSnakeGame(): void {
  const mounted = mountCabinet('snake-root');
  if (!mounted) return;
  const { root, canvas, ctx, el } = mounted;
  const overlay = el('game-overlay');
  const gameOverOverlay = el('game-over-overlay');
  const startBtn = el('start-btn');
  const restartBtn = el('restart-btn');
  const scoreEl = el('score');
  const highScoreEl = el('high-score');
  const arenaEl = el('arena');
  const finalScoreEl = el('final-score');

  const arenaAdvanceText = root.dataset.tArenaAdvance || 'The walls close in!';

  // Declared before the board layer: `setupHiDpiCanvas` paints the bake
  // immediately, and `paintBoard` reads the standing walls off the state.
  let state: SnakeState = createSnakeState();
  let prevSnake: Vec[] = state.snake.map(s => ({ ...s }));

  // One bake of scenery per rung. A garden is thousands of small marks, far too
  // many to lay down between two steps of a run, so the later ones are baked a
  // frame at a time behind the start card (see `bakeAhead`). `boardLayer` is the
  // current garden plus the standing walls, so a wall setting costs one blit.
  const grounds = ARENA_WALLS.map((_, arena) => createStaticLayer(SIZE, SIZE, c => paintGround(c, arena)));
  const baked = new Set<number>();
  let bakeDpr = 1;
  let lastArena = 0;
  const bake = (arena: number) => {
    if (baked.has(arena)) return;
    baked.add(arena);
    grounds[arena].rebuild(bakeDpr);
  };
  const boardLayer = createStaticLayer(SIZE, SIZE, c => {
    bake(state.arena);
    grounds[state.arena].draw(c);
    c.save();
    c.translate(MARGIN, MARGIN);
    for (const i of state.walls) drawWall(c, i);
    c.restore();
  });
  const cloud = createStaticLayer(CLOUD_W, CLOUD_H, paintCloud);
  setupHiDpiCanvas(canvas, ctx, SIZE, SIZE, {
    onApply: dpr => {
      bakeDpr = dpr;
      baked.clear();
      boardLayer.rebuild(dpr);
      cloud.rebuild(dpr);
    }
  });
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  let phase: Phase = 'idle';
  const pause = createPause(canvas, () => phase === 'play', on => {
    audio.setPaused(on);
    if (!on) hold = Math.max(hold, RESUME_HOLD);
  });
  let moveTimer = 0;
  /** Seconds left before the snake sets off. */
  let hold = 0;
  let deathTimer = 0;
  let clock = 0;
  let shake = 0;
  // Drawing state only: nothing below is read by the rules.
  let reveal = 0;
  let revealFrom = { x: BOARD / 2, y: BOARD / 2 };
  let bulges: number[] = [];
  const fx = createEffects({
    floaterSize: 17,
    floaterRise: 28,
    floaterLife: 0.9,
    sparks: true
  });

  const syncHighScore = () => {
    highScoreEl.textContent = board.best().toString();
  };
  const board = initScoreboard(document.getElementById('highscores'), {
    onSave: syncHighScore
  });
  syncHighScore();

  const audio = createGameAudio(SNAKE_MUSIC);
  wireSoundToggles(audio);

  // The buzzer is one voice, so a stinger takes it over: the tune is cut for
  // as long as the stinger sounds, counted on the game clock, and `soloEnds`
  // then hands the buzzer back. The game-over phrase is not a solo: it ends
  // the music through `playEnding`, which cuts the tune itself.
  let soloLeft = 0;
  let soloEnds: (() => void) | null = null;

  /** Plays a stinger alone on the buzzer, then runs `then`; false, with the tune left on, when it did not play. */
  function solo(name: string, then: () => void): boolean {
    audio.setLayer(BUZZER, false, 0);
    if (!audio.playStinger(name)) {
      audio.setLayer(BUZZER, true, 0);
      return false;
    }
    // playStinger starts its line 50 ms ahead of the audio clock.
    soloLeft = 0.05 + stingerSeconds(name, tempoForStep(stepInterval(state.foodsEaten)));
    soloEnds = then;
    return true;
  }

  /** Ends a solo now, whatever is left of it. */
  function settleSolo() {
    const then = soloEnds;
    soloEnds = null;
    soloLeft = 0;
    then?.();
  }

  function burst(x: number, y: number, colors: readonly string[], count: number) {
    // Snake's pops predate the shared radial burst: uniform 40–150 px/s
    // speeds, jittered lifetimes, drag instead of gravity, round dots —
    // the spawn math stays local and hands finished particles to emit().
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 110;
      fx.emit({
        // They start round the head rather than on it, so the face stays clear.
        x: x + Math.cos(angle) * 11,
        y: y + Math.sin(angle) * 11,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        color: colors[i % colors.length],
        size: 3,
        drag: 2.5,
        shape: 'circle'
      });
    }
  }

  /** Dust kicked up as a wall drops into place. Hashed, so it draws nothing from the run's random stream. */
  function dust(i: number) {
    for (let k = 0; k < 5; k++) {
      const a = hash01(i, k) * Math.PI * 2;
      fx.emit({
        x: px(i % COLS) + Math.cos(a) * 9,
        y: px(Math.floor(i / COLS)) + Math.sin(a) * 9,
        vx: Math.cos(a) * 45,
        vy: Math.sin(a) * 45,
        life: 0.4 + hash01(i, k + 9) * 0.2,
        maxLife: 0.7,
        color: k % 2 ? '#fff6e0' : '#d8c4a0',
        size: 2.2 + hash01(i, k + 20) * 1.4,
        drag: 3,
        shape: 'circle'
      });
    }
  }

  const addFloater = fx.floater;

  const syncArena = () => {
    arenaEl.textContent = `${state.arena + 1}/${ARENA_WALLS.length}`;
  };

  function startGame() {
    state = createSnakeState();
    prevSnake = state.snake.map(s => ({ ...s }));
    phase = 'play';
    pause.set(false);
    moveTimer = 0;
    hold = START_HOLD;
    fx.clear();
    scoreEl.textContent = '0';
    syncArena();
    // A new run opens on the empty board, so the bake has to drop the walls
    // the last run finished behind.
    reveal = 0;
    bulges = [];
    grounds.forEach((_, arena) => bake(arena));
    boardLayer.rebuild();
    overlay.style.display = 'none';
    gameOverOverlay.style.display = 'none';
    board.hide();
    // Snake ignores bank()'s newRecord (no record toast here), but the
    // per-run baseline still has to reset for its stash gate to work.
    board.beginRun();
    // A restart inside the game-over phrase needs nothing here: the engine's
    // start() cuts the phrase and begins the ringtone from its intro.
    audio.setLayer(BUZZER, true, 0);
    // The last run left the music wound up to wherever its snake got to.
    audio.setTempo(BASE_TEMPO);
    audio.setPaused(false);
    audio.start();
  }

  function die() {
    phase = 'dying';
    deathTimer = 0;
    shake = 0.4;
    const head = state.snake[0];
    burst(px(head.x), px(head.y), ['#ffffff', '#ffd166', '#8f9dff'], 26);
    // The buzzer's own crash ends the run's music: playEnding stops the tune
    // under it and closes the music once it has sounded, so no solo is needed.
    // A walls ring still sounding goes with it, and must not hand the buzzer
    // back afterwards. With the music muted the phrase does not play and the
    // effect marks the death instead.
    soloEnds = null;
    soloLeft = 0;
    if (!audio.playEnding('gameover')) {
      audio.playSfx('gameover');
      audio.stop();
    }
  }

  /** Swaps the scenery for the new rung's and starts it spreading from the apple that brought it. */
  function openGarden(from: Vec) {
    lastArena = state.arena - 1;
    boardLayer.rebuild();
    revealFrom = { x: px(from.x), y: px(from.y) };
    reveal = still ? 0 : REVEAL;
  }

  /**
   * Announces points beside the head rather than over it: across the way the
   * snake is going, and on the side with more garden, so the number never
   * covers the head or the cells it is about to take.
   */
  function announce(at: Vec, text: string, color: string, size?: number) {
    const neck = state.snake[1] ?? at;
    const x = px(at.x);
    const y = px(at.y);
    const opts = size ? { size } : {};
    if (neck.x === at.x) addFloater(x + (x < BOARD / 2 ? 34 : -34), y, text, color, opts);
    else addFloater(x, y + (y < BOARD / 2 ? 34 : -22), text, color, opts);
  }

  /** The score on show and in the bank as it grows, so a closed tab keeps the record. */
  function scored() {
    scoreEl.textContent = state.score.toString();
    highScoreEl.textContent = board.bank(state.score).best.toString();
  }

  function advance() {
    prevSnake = state.snake.map(s => ({ ...s }));
    const foodBefore = state.food;
    const arenaBefore = state.arena;
    const wallsBefore = state.walls.size;
    const claimed = [...state.pendingWalls.keys()];
    const eatenBefore = state.foodsEaten;
    const event = step(state);
    // The music follows the snake: every apple tightens the step, and the
    // tempo tightens with it, up to the score's cap.
    if (state.foodsEaten !== eatenBefore) audio.setTempo(tempoForStep(stepInterval(state.foodsEaten)));
    const head = state.snake[0];
    // Walls grow both when a rung arrives and, later, as claimed cells are
    // vacated — either way the bake is stale and has to be redrawn.
    if (state.walls.size !== wallsBefore) {
      boardLayer.rebuild();
      for (const i of claimed) if (!still && state.walls.has(i)) dust(i);
    }
    if (state.arena !== arenaBefore) {
      syncArena();
      openGarden(foodBefore);
      // A rung only arrives on an apple, so the eat effect below already marks
      // it for a player with the music off; the stinger is the music's answer.
      solo('walls', () => audio.setLayer(BUZZER, true, 0));
      // Along the edge the snake is further from, clear of the walls it is about.
      addFloater(BOARD / 2, (head.y < COLS / 2 ? 19.2 : 1.2) * CELL, arenaAdvanceText, '#ffe08a', { life: 1.2, rise: 14 });
      burst(BOARD / 2, BOARD / 2, ['#ffb0dc', '#ffffff', '#c79bff'], 22);
    }
    if (event === 'died') {
      die();
    } else if (event === 'ate') {
      scored();
      audio.playSfx('score');
      if (!still) bulges.push(0);
      burst(px(foodBefore.x), px(foodBefore.y), ['#ff5a4f', '#fff1d6', '#8ee06a'], 10);
      announce(foodBefore, `+${FOOD_POINTS}`, '#ffffff');
    } else if (event === 'ate-bonus') {
      scored();
      audio.playSfx('score');
      if (!still) bulges.push(0);
      burst(px(head.x), px(head.y), ['#ffdf8a', '#ffffff', '#ffa62b'], 18);
      announce(head, `+${BONUS_POINTS}`, '#ffe08a', 22);
    }
  }

  function update(dt: number) {
    clock += dt;
    shake = Math.max(0, shake - dt);

    if (!pause.on) reveal = Math.max(0, reveal - dt);

    fx.update(dt);
    if (soloEnds && (soloLeft -= dt) <= 0) settleSolo();

    if (phase === 'play' && !pause.on && hold > 0) {
      hold -= dt;
    } else if (phase === 'play' && !pause.on) {
      moveTimer += dt;
      bulges = bulges.map(d => d + dt * SWALLOW_SPEED).filter(d => d < state.snake.length);
      const interval = stepInterval(state.foodsEaten);
      while (moveTimer >= interval && phase === 'play') {
        moveTimer -= interval;
        advance();
      }
    }

    if (phase === 'dying') {
      deathTimer += dt;
      if (deathTimer >= DEATH_DELAY) {
        phase = 'over';
        finalScoreEl.textContent = state.score.toString();
        gameOverOverlay.style.display = 'flex';
        // The table commits only when initials land, so bank the score and
        // show the fresh best in the HUD ourselves meanwhile.
        const { best } = board.bank(state.score);
        board.show(state.score);
        highScoreEl.textContent = best.toString();
      }
    }
  }

  // --- Rendering ---

  /** The snake as the rules have it, part way through its current step. */
  function drawPlayer(t: number) {
    const { snake, food, bonus } = state;
    // Until the first step there is nothing to be part way through.
    const moved = prevSnake[0].x !== snake[0].x || prevSnake[0].y !== snake[0].y;
    // The cell the tail is leaving is still part of the trail until the step
    // completes; an apple keeps the tail where it is instead.
    const leaving = moved && prevSnake.length === snake.length ? prevSnake[prevSnake.length - 1] : null;
    const last = snake.length - 1;
    const tail = leaving ? last + 1 - t : last;
    const goal = bonus?.pos ?? (food.x >= 0 ? food : null);
    drawSnake(ctx, {
      trail: leaving ? [...snake, leaving] : snake,
      head: moved ? 1 - t : 0,
      tail,
      bulges,
      gaze: goal && { x: px(goal.x), y: px(goal.y) },
      clock,
      still,
      dead: phase === 'dying' || phase === 'over' ? (phase === 'over' ? DEATH_DELAY : deathTimer) : null
    });
  }

  /** While the snake waits, arrowheads run out from its nose the way it will go. */
  function drawReady() {
    const { x, y } = state.snake[0];
    const dir = state.inputQueue[0] ?? state.direction;
    ctx.save();
    ctx.translate(px(x), px(y));
    ctx.rotate(Math.atan2(dir.y, dir.x));
    ctx.lineCap = ctx.lineJoin = 'round';
    const lit = still ? -1 : Math.floor(clock * 9) % 3;
    for (let k = 0; k < 3; k++) {
      const at = CELL * (1.15 + k * 0.6);
      ctx.beginPath();
      ctx.moveTo(at - 4, -6);
      ctx.lineTo(at + 2, 0);
      ctx.lineTo(at - 4, 6);
      ctx.strokeStyle = '#1d2a3a';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = lit < 0 || lit === k ? '#ffffff' : '#ffd166';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Before a run the snake has the garden to itself, and laps the start card. */
  function drawLap() {
    const s = still ? 14 : clock * 5;
    const front = Math.floor(s) + 1;
    const trail: Vec[] = [];
    for (let k = 0; k <= LAP_LENGTH + 1; k++) trail.push(LAP[(front - k + LAP.length * 2) % LAP.length]);
    const head = front - s;
    drawSnake(ctx, { trail, head, tail: head + LAP_LENGTH, bulges: [], gaze: null, clock, still, dead: null });
  }

  function drawGarden() {
    if (reveal <= 0) {
      boardLayer.draw(ctx);
      return;
    }
    // The old garden, with the new one opening across it in a widening circle.
    // Walls are drawn live here, since they may set before the circle closes.
    const t = 1 - reveal / REVEAL;
    const x = revealFrom.x + MARGIN;
    const y = revealFrom.y + MARGIN;
    const r = t * t * SIZE * 1.45;
    grounds[lastArena].draw(ctx);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    grounds[state.arena].draw(ctx);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.translate(MARGIN, MARGIN);
    for (const i of state.walls) drawWall(ctx, i);
    ctx.restore();
  }

  /** The engine's floaters in outlined letters, since bare ones wash out on a sunlit lawn. */
  function drawFloaters() {
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1d2a3a';
    ctx.lineWidth = 4;
    for (const f of fx.floaters) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.4));
      ctx.font = `bold ${f.size}px monospace`;
      const y = Math.max(4, f.y); // one that rises off the top row stays on the canvas
      ctx.strokeText(f.text, f.x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, y);
    }
    ctx.globalAlpha = 1;
  }

  /** Bakes the next unbaked garden, one to a frame, while nothing is being played. */
  function bakeAhead() {
    const next = grounds.findIndex((_, arena) => !baked.has(arena));
    if (next >= 0) bake(next);
  }

  function render() {
    if (phase === 'idle') bakeAhead();
    ctx.save();
    if (shake > 0 && !still) {
      // Whole-pixel jitter keeps the board blit on the device-pixel grid —
      // a fractional offset would bilinear-blur the baked layer.
      ctx.translate(
        Math.round((Math.random() - 0.5) * shake * 14),
        Math.round((Math.random() - 0.5) * shake * 14)
      );
    }

    drawGarden();
    ctx.translate(MARGIN, MARGIN);

    // Claimed-but-not-yet-solid cells wear hazard stripes, so the player can
    // see where the walls are about to land and steer clear.
    for (const [i, left] of state.pendingWalls) {
      drawWarning(ctx, i, 1 - left / WALL_GRACE_STEPS, clock, still);
    }
    if (state.food.x >= 0 && phase !== 'idle') {
      drawApple(ctx, px(state.food.x), px(state.food.y), state.food.x * COLS + state.food.y, clock, still);
    }
    if (state.bonus) {
      const { pos, ticksLeft } = state.bonus;
      drawBonus(ctx, px(pos.x), px(pos.y), ticksLeft / BONUS_TICKS, pos.x * COLS + pos.y, clock, still);
    }

    const interval = stepInterval(state.foodsEaten);
    if (phase === 'idle') drawLap();
    else drawPlayer(phase === 'play' ? Math.min(1, moveTimer / interval) : 1);
    if (phase === 'play' && hold > 0) drawReady();

    const airTime = still ? 0 : clock;
    drawOverhead(ctx, state.arena, airTime);
    // One cloud's shadow crosses every half minute or so, moved by whole pixels
    // because a blit between pixels has to be resampled.
    ctx.save();
    ctx.translate(
      Math.round((airTime * 22 + 180) % (SIZE * 1.8)) - CLOUD_W,
      Math.round(90 + 60 * Math.sin(airTime * 0.05))
    );
    cloud.draw(ctx);
    ctx.restore();

    fx.drawParticles(ctx);
    drawFloaters();

    if (pause.on && phase === 'play') {
      ctx.fillStyle = 'rgba(10, 24, 40, 0.45)';
      ctx.fillRect(-MARGIN, -MARGIN, SIZE, SIZE);
      drawPauseMark(ctx, BOARD / 2, BOARD / 2);
    }

    ctx.restore();
  }

  // --- Input wiring ---

  const gameKeys = new Set(Object.keys(KEY_DIRECTIONS));

  const onKeydown = (e: KeyboardEvent) => {
    // Below the phase guard on purpose: this listener is document-wide, so
    // swallowing arrows and WASD before it would leave a visitor unable to
    // scroll the page from the idle or game-over screen (issue #271). Typing
    // initials is unaffected either way — the input stops propagation.
    if (phase !== 'play') return;
    if (gameKeys.has(e.key)) e.preventDefault();
    if (pause.on) return;
    const dir = KEY_DIRECTIONS[e.key];
    if (dir) queueDirection(state, dir);
  };
  listenUntilSwap(document, 'keydown', onKeydown);

  document.querySelectorAll<HTMLElement>('.control-btn').forEach(btn => {
    const turn = () => {
      if (phase !== 'play' || pause.on) return;
      const dir = btn.dataset.dir && DIRECTIONS[btn.dataset.dir];
      if (dir) queueDirection(state, dir);
    };
    // As the thumb lands: a click waits for it to lift, a cell or two later.
    btn.addEventListener('pointerdown', turn);
    // A keyboard's press has only the click, with no count to it.
    btn.addEventListener('click', e => {
      if (e.detail === 0) turn();
    });
  });

  // Swipe controls; scrolling is suppressed on the board but not the overlays.
  // The turn comes as soon as the finger has gone far enough one way, and is
  // measured afresh from there, so one drag can turn as often as it likes.
  let touchStartX = 0;
  let touchStartY = 0;
  let turned = false;
  /** The finger that steers: the last to come down on the board, whatever else is held. */
  let finger = -1;
  const steering = (e: TouchEvent) => Array.from(e.changedTouches).find(t => t.identifier === finger);
  function swipe(at: Touch, far: number, lean: number): boolean {
    if (phase !== 'play' || pause.on) return false;
    const dx = at.clientX - touchStartX;
    const dy = at.clientY - touchStartY;
    const across = Math.abs(dx) > Math.abs(dy);
    const long = Math.max(Math.abs(dx), Math.abs(dy));
    if (long < far || long < lean * Math.min(Math.abs(dx), Math.abs(dy))) return false;
    queueDirection(state, DIRECTIONS[across ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up']);
    touchStartX = at.clientX;
    touchStartY = at.clientY;
    return true;
  }
  const gameArea = document.querySelector('.game-area');
  if (gameArea) {
    const onOverlay = (e: TouchEvent) =>
      e.target instanceof HTMLElement && !!e.target.closest('.game-overlay');

    gameArea.addEventListener(
      'touchstart',
      ev => {
        const e = ev as TouchEvent;
        if (onOverlay(e)) return;
        e.preventDefault();
        const [down] = e.changedTouches;
        finger = down.identifier;
        touchStartX = down.clientX;
        touchStartY = down.clientY;
        turned = false;
      },
      { passive: false }
    );
    gameArea.addEventListener(
      'touchmove',
      ev => {
        const e = ev as TouchEvent;
        if (onOverlay(e)) return;
        e.preventDefault();
        // Clearly one way or the other, or a slanting drag would zigzag.
        const at = steering(e);
        if (at && swipe(at, DRAG, 1.3)) turned = true;
      },
      { passive: false }
    );
    gameArea.addEventListener('touchend', ev => {
      const e = ev as TouchEvent;
      if (onOverlay(e) || phase !== 'play' || pause.on) return;
      e.preventDefault();
      // A flick too short, or too slanting, to have turned on the way.
      const at = steering(e);
      if (at && !turned) swipe(at, FLICK, 1);
    });
  }

  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', startGame);

  createGameLoop(update, render).start();
}
