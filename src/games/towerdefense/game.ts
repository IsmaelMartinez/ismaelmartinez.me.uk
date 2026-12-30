/**
 * Line Hold — an isometric tower-defense cabinet.
 *
 * Pure rules live in path.ts / waves.ts / towers.ts / enemies.ts /
 * economy.ts; this module owns DOM wiring, input, and canvas rendering. It
 * expects the markup defined in src/pages/[lang]/fun/towerdefense.astro.
 *
 * Rendering splits three ways: the battlefield (sky, ground slab, mottled
 * grass, cobbled road) is baked once into a static layer; tile-anchored
 * scenery with height (trees, rocks, the spawn arch, the keep) precomputes
 * at init but draws inside the painter sweep so towers and enemies occlude
 * correctly; everything that moves draws per frame on top.
 */
import {
  createGameLoop,
  createStaticLayer,
  initScoreboard,
  setupHiDpiCanvas,
  isoProject,
  isoTileFromPoint,
  fillTile,
  strokeTile,
  drawBlock,
  forEachTileBackToFront,
  chebyshev,
  createGameAudio,
  wireSoundToggles,
  createToaster,
  createEffects,
  seededRng,
  type IsoView,
  hash01 as hash,
  mountCabinet,
  createConfirmPrompt,
  createPause,
  drawPauseMark,
  listenUntilSwap
} from '../engine';
import { CUES, ENDINGS, HORDE_LAUNCH, TOWERDEFENSE_MUSIC } from './music';
import { GRID_W, GRID_H, createTdMap, routePosition, type TdMap } from './path';
import { spawnEnemy, stepEnemies, type Enemy, type EnemyKind } from './enemies';
import {
  TOWERS,
  createTower,
  upgradeCost,
  towerRange,
  towerDamage,
  towerDps,
  stepTowers,
  type Tower,
  type TowerKind
} from './towers';
import { waveDef, waveArc, ARC_WAVES, AUTHORED_WAVES, hpScale, createSpawner, spawnerDone, stepSpawner, type Spawner, type WaveEntry } from './waves';
import {
  TOWER_COLORS,
  drawKeep,
  drawMarcher,
  drawScenery,
  drawSpawnArch,
  drawTower,
  drawTowerGround,
  loadHorde,
  muzzleLift,
  paintField,
  tileMid,
  type Scenery,
  type TowerLook
} from './art';
import {
  WAVE_BASE,
  createEconomy,
  spend,
  awardKill,
  leak,
  clearWave,
  score,
  type Economy
} from './economy';

const VIEW: IsoView = { halfW: 20, halfH: 10, originX: GRID_H * 20, originY: 70 };
const CANVAS_W = (GRID_W + GRID_H) * VIEW.halfW;
const CANVAS_H = (GRID_W + GRID_H) * VIEW.halfH + VIEW.originY + 16;
/** Seconds of building time before the next wave rolls in on its own. */
const BUILD_TIME = 12;

const ENEMY_COLORS: Record<EnemyKind, string> = {
  scout: '#4ade80',
  sprinter: '#fb923c',
  brute: '#a78bfa',
  warlord: '#f87171'
};

interface Shot {
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  kind: TowerKind;
  life: number;
  /** Stable jitter seed so a bolt's zigzag doesn't reroll every frame. */
  seed: number;
  /** Firing tower's tile — drives that tower's recoil animation. */
  from: number;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
}

const SHOT_LIFE = 0.14;

/**
 * `confirm` is a live run held still while the stand-down prompt is open. It
 * is a phase rather than a flag beside one so every existing `phase !== 'build'
 * && phase !== 'wave'` guard covers it for free (Microcity's trick): the build
 * countdown freezes, the canvas stops accepting towers, and — the point — the
 * next wave cannot roll in underneath the prompt and turn the answer into a
 * different question.
 */
type Phase = 'idle' | 'build' | 'wave' | 'confirm' | 'over';

export function initTowerDefenseGame(): void {
  const mounted = mountCabinet('towerdefense-root');
  if (!mounted) return;
  const { root, canvas, ctx, el } = mounted;
  const startOverlay = el('start-overlay');
  const overOverlay = el('over-overlay');
  const startBtn = el('start-btn');
  const againBtn = el('again-btn');
  const overIcon = el('over-icon');
  const overTitle = el('over-title');
  const overDesc = el('over-desc');
  const finalScoreEl = el('final-score');
  const moneyEl = el('money');
  const livesEl = el('lives');
  const waveEl = el('wave-num');
  const scoreEl = el('score');
  const recordEl = el('record');
  const seedEl = el('seed');
  const waveBtn = el('wave-btn') as HTMLButtonElement;
  const upgradeBtn = el('upgrade-btn') as HTMLButtonElement;
  const fastBtn = el('fast-btn') as HTMLButtonElement;
  const standDownBtn = el('stand-down-btn') as HTMLButtonElement;
  const standDownOverlay = el('stand-down-overlay');
  const standDownConfirmBtn = el('stand-down-confirm') as HTMLButtonElement;
  const standDownCancelBtn = el('stand-down-cancel') as HTMLButtonElement;
  const towerInfoEl = el('tower-info');
  const fieldScroll = el('canvas-scroll');
  const panHint = el('pan-hint');
  const toastArea = el('toast-area');
  const { show: showToast } = createToaster(toastArea);
  const toolButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.tower-tool'));
  loadHorde();

  const s = (key: string, fallback: string) => root.dataset[key] || fallback;
  const strings = {
    waveIn: s('tWaveIn', 'Wave {n} in {s}s'),
    waveNow: s('tWaveNow', 'Wave {n} incoming!'),
    waveCleared: s('tWaveCleared', 'Wave cleared'),
    waveLeaked: s('tWaveLeaked', 'They got through, no wave bonus'),
    interest: s('tInterest', 'interest'),
    newRecord: s('tNewRecord', 'New record!'),
    breach: s('tBreach', 'The line is breached!'),
    victory: s('tVictory', 'Line held!'),
    victoryDesc: s('tVictoryDesc', 'Every wave broke against your towers.'),
    gameOver: s('tGameOver', 'The line has fallen'),
    gameOverDesc: s('tGameOverDesc', 'The horde marched through your defences.'),
    stoodDown: s('tStoodDown', 'Garrison stood down'),
    stoodDownDesc: s('tStoodDownDesc', 'You ended the watch with the line unbroken.'),
    maxLevel: s('tMaxLevel', 'MAX'),
    level: s('tLevel', 'Lv'),
    towerNames: {
      bolt: s('tTowerBolt', 'Bolt'),
      blast: s('tTowerBlast', 'Blast'),
      frost: s('tTowerFrost', 'Frost')
    } as Record<TowerKind, string>
  };

  const map: TdMap = createTdMap();
  const routeLast = map.route.length - 1;

  // --- Scenery placement (once per init; drawn inside the painter sweep) --
  // Trees and rocks only stand beyond tower reach, so the buildable shelf
  // stays clean and the scenery never has to fight a tower for a tile.
  const scenery = new Map<number, Scenery>();
  for (let i = 0; i < map.path.length; i++) {
    if (map.path[i] || map.buildable[i]) continue;
    const r = hash(i, 3);
    if (r < 0.11) scenery.set(i, { kind: 'pine', v: hash(i, 4) });
    else if (r < 0.17) scenery.set(i, { kind: 'bush', v: hash(i, 5) });
    else if (r < 0.21) scenery.set(i, { kind: 'rock', v: hash(i, 6) });
  }

  // --- Static battlefield bake ------------------------------------------
  // Flat ground only: anything with vertical extent draws in the sweep.
  const ground = createStaticLayer(CANVAS_W, CANVAS_H, target => paintField(target, VIEW, map, GRID_W, GRID_H, CANVAS_W, CANVAS_H, scenery));
  const hiDpi = setupHiDpiCanvas(canvas, ctx, CANVAS_W, CANVAS_H, { onApply: ground.rebuild });

  /** A fresh run seed. Six digits: long enough to be worth reading out, short
   *  enough to fit the HUD beside five other readouts. */
  function rollSeed(): number {
    return Math.floor(Math.random() * 1000000);
  }

  // --- Game state ---------------------------------------------------------
  let phase: Phase = 'idle';
  let eco: Economy = createEconomy();
  let towers: Tower[] = [];
  let enemies: Enemy[] = [];
  let waveIdx = 0;
  // Set once the authored campaign is broken and the endless assault begins.
  let clearedCampaign = false;
  // The launched wave, cached at each wave boundary — endless waves are built
  // fresh by waveDef, so the per-frame loop must not call it every tick.
  let currentWave: WaveEntry[] = waveDef(0);
  // The run's seed, and the single stream every wave's spawner draws from
  // (#264). One stream for the whole run rather than one per wave is what makes
  // a seed reproduce a run rather than reproduce a wave. It is shown to the
  // player because a number nobody can read is not a seed, it is noise: two
  // people comparing boards can now see whether they held the same line.
  let runSeed = rollSeed();
  let runRng = seededRng(runSeed);
  let spawner: Spawner = createSpawner(currentWave, runRng);
  let buildTimer = BUILD_TIME;
  let selectedTool: TowerKind | null = 'bolt';
  let selectedTower: Tower | null = null;
  let hoverTile = -1;
  /** A tile that has just turned a tower away, and the seconds left of saying so. */
  let refused = { tile: -1, left: 0 };
  /** Waves at double speed, for a line that needs no more help. */
  let fast = false;
  let clock = 0;
  /** The clock for decoration alone: it stands still for anyone who has asked for less motion. */
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const idleClock = () => (calm?.matches ? 0 : clock);
  let shots: Shot[] = [];
  let rings: Ring[] = [];
  const fx = createEffects({
    gravityScale: 130,
    // Downward velocities squashed for the isometric battlefield.
    vySquash: 0.55,
    launchKick: 25,
    burstSpeed: 60,
    burstSize: 1.6,
    glowBlur: 4,
    floaterSize: 11,
    floaterRise: 16,
    floaterLife: 1.1
  });
  /** Last firing direction per tower tile (screen-space angle, radians). */
  const towerAim = new Map<number, number>();
  /** Seconds left on the "WAVE N" banner splash. */
  let bannerTimer = 0;
  let bannerText = '';
  /** Seconds left on the keep's red breach flash. */
  let keepFlash = 0;

  const board = initScoreboard(document.getElementById('highscores'));
  recordEl.textContent = `${board.best()}`;

  const audio = createGameAudio(TOWERDEFENSE_MUSIC);
  const form = TOWERDEFENSE_MUSIC.form!;
  /** Where the horde's tune starts. */
  const HORDE_TOP = form.danger!.order[0];
  wireSoundToggles(audio);
  // Wired before the stand-down prompt, so that the Escape which closes the
  // prompt finds the run still in 'confirm' and does not pause it as well.
  const pause = createPause(canvas, () => phase === 'build' || phase === 'wave', on => audio.setPaused(on));

  /**
   * The voices a phase of wave `wave` plays over the always-on violins and
   * basses (see music.ts). A lull is the preparation cue's horn; a battle
   * brings the kit in and grows through its arc, Plants vs. Zombies' way,
   * the horn joining from the arc's third wave and the fife from its fifth;
   * the horde has everything.
   */
  function cueLayers(battle: boolean, wave: number): Record<'horn' | 'winds' | 'drums', boolean> {
    if (!battle) return { horn: true, winds: false, drums: false };
    const into = wave >= AUTHORED_WAVES - 1 ? ARC_WAVES : wave % ARC_WAVES;
    return { drums: true, horn: into >= 2, winds: into >= 4 };
  }

  /**
   * Moves the score to the cue for a phase of wave `wave`: its arc's
   * preparation or battle scene, or the horde from the finale's launch on,
   * which then holds through every lull after it (releasing it each wave
   * flipped tempo, section and register twice a cycle). The move lands on the
   * next bar line at the cue's top, and every layer change waits for that
   * same bar line, so a wave hears its tune from the first note and a layer
   * never enters mid-phrase. The `setSection` after the `setScene` is what
   * makes that hold even when a launch comes before a lull's move has landed,
   * which cancels the move and would leave the layers waiting for the next
   * section of the battle still playing.
   */
  function cue(battle: boolean, wave: number) {
    const horde = wave >= (battle ? AUTHORED_WAVES - 1 : AUTHORED_WAVES);
    if (horde) {
      audio.setDanger(true);
      audio.setSection(HORDE_TOP);
    } else {
      const scene = CUES[waveArc(wave)][battle ? 'battle' : 'prep'];
      audio.setScene(scene);
      audio.setSection(form.scenes![scene].order[0]);
    }
    // A horde lull keeps the horde's whole band, as its scene holds.
    for (const [voice, on] of Object.entries(cueLayers(battle || horde, wave))) audio.setLayer(voice, on, on ? 0.1 : 0.5, 'section');
    if (battle) audio.playStinger(horde ? HORDE_LAUNCH : CUES[waveArc(wave)].launch);
  }

  function addFloater(tx: number, ty: number, text: string, color: string) {
    const p = isoProject(VIEW, tx, ty);
    // Bounties earned together climb in a column rather than printing over one another.
    let y = p.y - 24;
    for (const f of fx.floaters) if (Math.abs(f.x - p.x) < 22 && Math.abs(f.y - y) < 11) y = f.y - 11;
    fx.floater(p.x, y, text, color);
  }

  const spawnBurst = fx.burst;

  /** Banks the run's score; announces (once per run) a beaten table best. */
  function bankScore() {
    const { best, newRecord } = board.bank(score(eco));
    if (newRecord) showToast(`🏅 ${strings.newRecord}`);
    recordEl.textContent = `${best}`;
  }

  /** Plays an element's `is-hit` flash from the start, though it may still be playing. */
  function flash(target: HTMLElement) {
    target.classList.remove('is-hit');
    void target.offsetWidth;
    target.classList.add('is-hit');
  }

  /** Marks whether some of the field, the keep above all, is out of sight to the right. */
  function markPan() {
    panHint.classList.toggle('is-on', fieldScroll.scrollLeft + fieldScroll.clientWidth < fieldScroll.scrollWidth - 8);
  }

  function towerAt(tile: number): Tower | null {
    return towers.find(t => t.tile === tile) ?? null;
  }

  function startRun() {
    eco = createEconomy();
    towers = [];
    enemies = [];
    waveIdx = 0;
    clearedCampaign = false;
    currentWave = waveDef(0);
    runSeed = rollSeed();
    runRng = seededRng(runSeed);
    seedEl.textContent = `${runSeed}`;
    spawner = createSpawner(currentWave, runRng);
    buildTimer = BUILD_TIME;
    selectedTower = null;
    selectedTool = 'bolt';
    shots = [];
    rings = [];
    towerAim.clear();
    fx.clear();
    bannerTimer = 0;
    keepFlash = 0;
    fast = false;
    refused.left = 0;
    pause.set(false);
    board.beginRun();
    standDownPrompt.dismiss();
    phase = 'build';
    // A run starts in the teaching arc's build lull, which is the form's
    // `order`, so it needs no move: only its layers put back at once,
    // whatever the last run ended on.
    for (const [voice, on] of Object.entries(cueLayers(false, 0))) audio.setLayer(voice, on, 0);
    audio.start();
  }

  /**
   * The stand-down prompt. Outside the build lull it would post a score with
   * marchers still on the field, so it opens from 'build' alone; the engine
   * owns the overlay, the focus moves and the Escape/Tab trap (see the
   * aria-modal note in towerdefense.astro).
   */
  const standDownPrompt = createConfirmPrompt({
    overlay: standDownOverlay,
    opener: standDownBtn,
    confirm: standDownConfirmBtn,
    cancel: standDownCancelBtn,
    canOpen: () => phase === 'build' && !pause.on,
    isOpen: () => phase === 'confirm',
    onOpen: () => {
      phase = 'confirm';
      audio.setPaused(true);
    },
    onCancel: () => {
      phase = 'build';
      audio.setPaused(false);
    },
    onConfirm: () => endRun('standdown')
  });

  function launchWave() {
    phase = 'wave';
    currentWave = waveDef(waveIdx);
    spawner = createSpawner(currentWave, runRng);
    bannerText = strings.waveNow.replace('{n}', String(waveIdx + 1));
    bannerTimer = 1.8;
    showToast(`⚔️ ${bannerText}`);
    // The arc's battle cue from its top, and the launch stinger over the bar
    // it waits for; the horde from the finale on, until the run ends, since
    // `start()` always begins outside danger.
    cue(true, waveIdx);
  }

  /**
   * The single terminal path. A breach is the involuntary way in; standing the
   * garrison down is the voluntary one, and both post the same number — the
   * `score(eco)` banked live at every wave boundary — so ending a holding line
   * on purpose can neither be worth less than losing it nor be worth more than
   * it earned. Without the stand-down door only breaches ever reached
   * `board.show`, and since clearing the authored campaign rolls the run into
   * an endless assault rather than a victory wall, a player who held every
   * wave had no terminal state at all except eventually losing.
   */
  function endRun(reason: 'breach' | 'standdown') {
    phase = 'over';
    pause.set(false);
    selectedTower = null;
    // Confirming leaves the prompt without going through its cancel path, so
    // the overlay and the key trap are torn down here too. The button's
    // disabled state needs no such care: `refreshHud` owns it off the phase,
    // which is already 'over'.
    standDownPrompt.dismiss();
    const stoodDown = reason === 'standdown';
    // A stand-down confirms from the paused prompt: the phrase must not play
    // muffled, and the next run starts clear.
    audio.setPaused(false);
    // A line that held ends in the major, whichever door it took out; with the
    // music off the effect marks the ending instead, and stops what is left.
    const held = stoodDown || clearedCampaign;
    if (!audio.playEnding(held ? ENDINGS.held : ENDINGS.fallen)) {
      audio.playSfx(stoodDown ? 'score' : 'gameover');
      audio.stop();
    }
    bankScore();
    // Clearing the whole authored campaign earns the trophy screen for how far
    // the line held, whichever way the run then ended.
    overIcon.textContent = stoodDown ? '🏳️' : clearedCampaign ? '🏆' : '💥';
    overTitle.textContent = stoodDown
      ? strings.stoodDown
      : clearedCampaign
        ? strings.victory
        : strings.gameOver;
    overTitle.classList.toggle('stood-down', stoodDown);
    overDesc.textContent = stoodDown
      ? strings.stoodDownDesc
      : clearedCampaign
        ? strings.victoryDesc
        : strings.gameOverDesc;
    finalScoreEl.textContent = `${score(eco)}`;
    overOverlay.style.display = 'flex';
    // Standing down dismisses the prompt that held focus, so without this the
    // keyboard lands on `document.body`. Ahead of `board.show`, which takes
    // focus for the initials prompt when the run charts; this is where focus
    // lands when it does not.
    overTitle.focus();
    // After the overlay is visible, so the initials input can take focus.
    board.show(score(eco));
  }

  function waveCleared() {
    // Surviving a wave is not holding it: if anything reached the keep, the
    // wave still moves the run on and still pays its interest, but scores
    // nothing. The economy counts the leaks itself, behind `leak`.
    const { held, interest } = clearWave(eco);
    // Held or leaked, the field is empty and the lull begins: the next wave's
    // preparation cue (or the horde's own lull, once the finale has
    // launched), which is a new arc's the moment an arc is done.
    cue(false, waveIdx + 1);
    // A defence can run long — bank the run's score at every wave boundary
    // so a closed tab never loses a record (same guarantee as the sims).
    bankScore();
    const gp = routePosition(map.route, routeLast);
    addFloater(gp.x, gp.y - 1, `+${interest} ${strings.interest}`, '#4ade80');
    if (held) {
      showToast(`🛡️ ${strings.waveCleared} +${WAVE_BASE} · +${interest} ${strings.interest}`);
      audio.playSfx('score');
    } else {
      showToast(`🩸 ${strings.waveLeaked} · +${interest} ${strings.interest}`);
    }
    waveIdx++;
    if (waveIdx === AUTHORED_WAVES) {
      // No victory wall: clearing the last authored wave rolls the run into an
      // endless assault so a strong defence keeps chasing score.
      clearedCampaign = true;
      showToast(`🏆 ${strings.victory}`);
      audio.playSfx('score');
    }
    phase = 'build';
    buildTimer = BUILD_TIME;
  }

  function update(dt: number) {
    if (pause.on) return;
    clock += dt;
    refused.left = Math.max(0, refused.left - dt);
    bannerTimer = Math.max(0, bannerTimer - dt);
    keepFlash = Math.max(0, keepFlash - dt);
    fx.update(dt);
    shots = shots.filter(shot => (shot.life -= dt) > 0);
    rings = rings.filter(ring => {
      ring.life -= dt;
      // Opens fast and then fades in place, so the full reach is seen before it goes.
      ring.r = ring.maxR * (1 - (Math.max(0, ring.life) / 0.3) ** 4);
      return ring.life > 0;
    });
    if (phase !== 'build' && phase !== 'wave') return;

    if (phase === 'build') {
      buildTimer -= dt;
      if (buildTimer <= 0) launchWave();
    } else {
      for (const kind of stepSpawner(spawner, currentWave, dt)) {
        enemies.push(spawnEnemy(kind, hpScale(waveIdx)));
        // Marchers materialise out of the arch in a purple shimmer.
        const sp = isoProject(VIEW, (map.spawn % GRID_W) + 0.5, Math.floor(map.spawn / GRID_W) + 0.5);
        spawnBurst(sp.x, sp.y - 8, 6, '#a78bfa', { speed: 30, life: 0.4, size: 1.4, glow: true });
      }
    }

    const leaks = stepEnemies(enemies, map.route.length, dt);
    let leakedThisStep = false;
    for (const leaked of leaks) {
      const lives = leak(eco, leaked.livesCost);
      const gp = routePosition(map.route, routeLast);
      const kp = isoProject(VIEW, gp.x, gp.y);
      addFloater(gp.x, gp.y, `-${leaked.livesCost} ♥`, '#f87171');
      spawnBurst(kp.x, kp.y - 12, 12, '#f87171', { speed: 70, life: 0.5, size: 1.8, glow: true });
      keepFlash = 0.45;
      leakedThisStep = true;
      if (lives <= 0) {
        showToast(`💥 ${strings.breach}`);
        endRun('breach');
        return;
      }
    }
    // One boom per step keeps a cluster of leaks from stacking the mixer.
    if (leakedThisStep) {
      audio.playSfx('explosion');
      flash(livesEl);
      flash(panHint);
    }

    const events = stepTowers(towers, enemies, map.route, dt);
    let firedThisStep = false;
    for (const event of events) {
      if (event.type === 'shot') {
        const from = towerTop(towerAt(event.from)!);
        shots.push({
          fx: from.x,
          fy: from.y,
          tx: event.tx,
          ty: event.ty,
          kind: event.kind,
          life: SHOT_LIFE,
          seed: Math.random() * 1000,
          from: event.from
        });
        const impact = isoProject(VIEW, event.tx, event.ty);
        // The bombard's tub traverses to lie along its last shot's tracer (render-side
        // aim memory; bounded by the number of standing towers).
        towerAim.set(event.from, Math.atan2(impact.y - 6 - from.y, impact.x - from.x));
        if (event.kind === 'blast') {
          // On the ground and at the reach of the damage: a circle of tiles
          // projects to an ellipse √2 half-tiles wide for each tile of radius.
          rings.push({ x: impact.x, y: impact.y, r: 0, maxR: TOWERS.blast.splash * Math.SQRT2 * VIEW.halfW, life: 0.3 });
          spawnBurst(impact.x, impact.y - 8, 8, '#fdba74', { speed: 85, life: 0.35, size: 1.8, gravity: 1, glow: true });
          spawnBurst(impact.x, impact.y - 8, 5, '#78716c', { speed: 40, life: 0.6, size: 2.2 });
        } else if (event.kind === 'frost') {
          spawnBurst(impact.x, impact.y - 8, 6, '#bae6fd', { speed: 30, life: 0.5, size: 1.3, glow: true });
        } else {
          spawnBurst(impact.x, impact.y - 8, 4, '#fde68a', { speed: 55, life: 0.2, size: 1.3, glow: true });
        }
        firedThisStep = true;
      } else {
        awardKill(eco, event.bounty);
        addFloater(event.x, event.y, `+${event.bounty}`, '#fbbf24');
        const kp = isoProject(VIEW, event.x, event.y);
        spawnBurst(kp.x, kp.y - 8, 10, ENEMY_COLORS[event.kind], {
          speed: 80,
          life: 0.5,
          size: 1.7,
          gravity: 1,
          glow: true
        });
      }
    }
    // One blip per step keeps a full battery from machine-gunning the mixer.
    if (firedThisStep) audio.playSfx('hit');

    // Clean the fallen out of the march once their bursts have spawned.
    if (enemies.length > 32) enemies = enemies.filter(e => e.alive);

    if (phase === 'wave' && spawnerDone(spawner, currentWave) && enemies.every(e => !e.alive)) {
      waveCleared();
    }
  }

  // --- Rendering ----------------------------------------------------------

  /** Screen point of a tower's muzzle — per kind, the spot the art fires from. */
  function towerTop(tower: Tower): { x: number; y: number } {
    const p = tileMid(VIEW, tower.tile % GRID_W, Math.floor(tower.tile / GRID_W));
    return { x: p.x, y: p.y - muzzleLift(tower.kind, tower.level) };
  }

  /** How a tower looks this frame: its aim and its kick are the picture's alone. */
  function towerLook(tower: Tower): TowerLook {
    let recoil = 0;
    for (const shot of shots) if (shot.from === tower.tile) recoil = Math.max(recoil, shot.life / SHOT_LIFE);
    return { kind: tower.kind, level: tower.level, tile: tower.tile, charging: tower.cooldown <= 0.08, recoil, aim: towerAim.get(tower.tile) ?? 0.1 };
  }

  /** Which way the enemy's next step takes it on screen: right or left, and towards us or away. */
  function enemyFacing(enemy: Enemy): { dir: number; away: boolean } {
    const at = routePosition(map.route, enemy.progress);
    const next = routePosition(map.route, Math.min(enemy.progress + 0.3, routeLast));
    const here = isoProject(VIEW, at.x, at.y);
    const ahead = isoProject(VIEW, next.x, next.y);
    return { dir: ahead.x >= here.x ? 1 : -1, away: ahead.y < here.y };
  }

  /**
   * Where a marcher is drawn. The rules know only how far along the route it
   * has come; the picture spreads the column over the width of the road, or a
   * tight wave would be one long caterpillar, and starts it behind the arch.
   */
  function enemySpot(enemy: Enemy): { x: number; y: number } {
    const t = enemy.progress;
    const at = routePosition(map.route, t);
    const back = routePosition(map.route, t - 0.4);
    const on = routePosition(map.route, t + 0.4);
    // Taken across the bend, the way ahead turns a corner smoothly.
    const long = Math.hypot(on.x - back.x, on.y - back.y) || 1;
    const [dx, dy] = [(on.x - back.x) / long, (on.y - back.y) / long];
    const room = Math.max(0, Math.min(1, t / 1.2, (routeLast - t) / 1.2));
    const lane = enemy.kind === 'warlord' ? 0 : [-0.2, 0.17, -0.02, 0.24, -0.11][enemy.id % 5] * room;
    const behind = Math.max(0, 1 - t) * 0.55;
    return { x: at.x - dy * lane - dx * behind, y: at.y + dx * lane - dy * behind };
  }

  function drawEnemy(enemy: Enemy) {
    const pos = enemySpot(enemy);
    const p = isoProject(VIEW, pos.x, pos.y);
    // Coming through the arch, only as much of it shows as has crossed over.
    const crossing = enemy.progress < 1;
    if (crossing) {
      const sill = tileMid(VIEW, map.spawn % GRID_W, Math.floor(map.spawn / GRID_W));
      ctx.save();
      ctx.beginPath();
      ctx.rect(sill.x - 1, sill.y - 80, 160, 160);
      ctx.clip();
    }
    drawMarcher(
      ctx,
      p.x,
      p.y,
      {
        kind: enemy.kind,
        id: enemy.id,
        ...enemyFacing(enemy),
        walked: calm?.matches ? 0 : enemy.progress,
        chilled: enemy.slow > 0,
        health: enemy.hp / enemy.maxHp
      },
      idleClock()
    );
    if (crossing) ctx.restore();
  }

  /** Soft fill over every tile within `range` of `tile`. */
  function drawRangeOverlay(tile: number, range: number, color: string) {
    for (let i = 0; i < map.path.length; i++) {
      if (chebyshev(tile, i, GRID_W) > range) continue;
      fillTile(ctx, VIEW, i % GRID_W, Math.floor(i / GRID_W), color);
    }
  }

  function drawShot(shot: Shot) {
    const to = isoProject(VIEW, shot.tx, shot.ty);
    const alpha = Math.max(0, shot.life / SHOT_LIFE);
    ctx.globalAlpha = alpha;
    if (shot.kind === 'bolt') {
      // Jagged lightning: fixed jitter per shot, glowing core over a haze.
      const segs = 4;
      const pts: Array<[number, number]> = [[shot.fx, shot.fy]];
      for (let seg = 1; seg < segs; seg++) {
        const t = seg / segs;
        const jitter = (hash(Math.floor(shot.seed), seg) - 0.5) * 9;
        pts.push([
          shot.fx + (to.x - shot.fx) * t + jitter,
          shot.fy + (to.y - 6 - shot.fy) * t + jitter * 0.5
        ]);
      }
      pts.push([to.x, to.y - 6]);
      ctx.save();
      ctx.shadowColor = '#fde68a';
      ctx.shadowBlur = 6;
      for (const [width, style] of [
        [3, 'rgba(253, 230, 138, 0.35)'],
        [1.4, '#fef9c3']
      ] as const) {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let n = 1; n < pts.length; n++) ctx.lineTo(pts[n][0], pts[n][1]);
        ctx.stroke();
      }
      ctx.restore();
    } else if (shot.kind === 'frost') {
      // A pale beam with ice shards riding it.
      ctx.save();
      ctx.shadowColor = '#bae6fd';
      ctx.shadowBlur = 5;
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(shot.fx, shot.fy);
      ctx.lineTo(to.x, to.y - 6);
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      for (const t of [0.35, 0.65]) {
        const cx = shot.fx + (to.x - shot.fx) * t;
        const cy = shot.fy + (to.y - 6 - shot.fy) * t;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 2.4);
        ctx.lineTo(cx + 1.8, cy);
        ctx.lineTo(cx, cy + 2.4);
        ctx.lineTo(cx - 1.8, cy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else {
      // Mortar shell: a tracer with a bright shell riding down it.
      ctx.strokeStyle = 'rgba(253, 164, 175, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(shot.fx, shot.fy);
      ctx.lineTo(to.x, to.y - 6);
      ctx.stroke();
      const t = 1 - alpha;
      const sx = shot.fx + (to.x - shot.fx) * t;
      const sy = shot.fy + (to.y - 6 - shot.fy) * t - Math.sin(t * Math.PI) * 10;
      ctx.save();
      ctx.shadowColor = '#fda4af';
      ctx.shadowBlur = 5;
      ctx.fillStyle = '#fecdd3';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ground.draw(ctx);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Range preview under everything that moves.
    if (selectedTower) {
      drawRangeOverlay(selectedTower.tile, towerRange(selectedTower), 'rgba(125, 211, 252, 0.16)');
    } else if (selectedTool && hoverTile >= 0 && map.buildable[hoverTile] && !towerAt(hoverTile)) {
      drawRangeOverlay(hoverTile, TOWERS[selectedTool].range, 'rgba(253, 230, 138, 0.14)');
    }

    for (const tower of towers) drawTowerGround(ctx, VIEW, towerLook(tower), tower.tile % GRID_W, Math.floor(tower.tile / GRID_W));

    // Enemies interleave with everything tall by diagonal so towers, trees,
    // and the keep occlude the march correctly.
    const diagonals = GRID_W + GRID_H - 1;
    const depth = (e: Enemy) => {
      const at = enemySpot(e);
      return at.x + at.y;
    };
    const enemiesByDiag: Enemy[][] = Array.from({ length: diagonals }, () => []);
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const pos = routePosition(map.route, enemy.progress);
      const d = Math.min(diagonals - 1, Math.max(0, Math.floor(pos.x) + Math.floor(pos.y)));
      enemiesByDiag[d].push(enemy);
    }
    for (const row of enemiesByDiag) if (row.length > 1) row.sort((a, b) => depth(a) - depth(b));
    let lastDiag = -1;
    forEachTileBackToFront(GRID_W, GRID_H, (x, y, i, diag) => {
      if (diag !== lastDiag) {
        if (lastDiag >= 0) enemiesByDiag[lastDiag].forEach(drawEnemy);
        lastDiag = diag;
      }
      if (i === map.spawn) drawSpawnArch(ctx, VIEW, x, y, idleClock());
      if (i === map.goal) drawKeep(ctx, VIEW, x, y, idleClock(), keepFlash);
      const deco = scenery.get(i);
      if (deco) drawScenery(ctx, VIEW, deco, x, y);
      const tower = towerAt(i);
      if (tower) drawTower(ctx, VIEW, towerLook(tower), x, y, idleClock());
      if (i === hoverTile && (phase === 'build' || phase === 'wave')) {
        // Red over ground the click would refuse, whether the tile or the purse says no.
        const ok = selectedTool && map.buildable[i] && !tower && eco.money >= TOWERS[selectedTool].cost;
        if (ok && selectedTool) {
          // Ghost preview of the tower about to be raised (L1 body height).
          ctx.globalAlpha = 0.45;
          drawBlock(ctx, VIEW, x, y, 16, TOWER_COLORS[selectedTool], 0.16);
          ctx.globalAlpha = 1;
        }
        // Over a standing tower the click selects it, so it wears the selection's blue.
        const colour = tower ? 'rgba(125, 211, 252, 0.7)' : ok ? 'rgba(74, 222, 128, 0.9)' : 'rgba(248, 113, 113, 0.7)';
        strokeTile(ctx, VIEW, x, y, colour, 1.5);
      }
      if (i === refused.tile && refused.left > 0) {
        strokeTile(ctx, VIEW, x, y, `rgba(248, 113, 113, ${Math.min(1, refused.left / 0.25)})`, 2.5);
      }
      if (selectedTower && selectedTower.tile === i) {
        strokeTile(ctx, VIEW, x, y, 'rgba(125, 211, 252, 0.9)', 2);
      }
    });
    if (lastDiag >= 0) enemiesByDiag[lastDiag].forEach(drawEnemy);

    for (const shot of shots) drawShot(shot);

    for (const ring of rings) {
      ctx.strokeStyle = `rgba(253, 164, 175, ${Math.max(0, ring.life / 0.3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(ring.x, ring.y, ring.r, ring.r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    fx.draw(ctx);

    // "WAVE N" splash banner.
    if (bannerTimer > 0) {
      const a = Math.min(1, bannerTimer / 0.4) * Math.min(1, (1.8 - bannerTimer) / 0.25 + 0.2);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(bannerText.toUpperCase(), CANVAS_W / 2, VIEW.originY - 26);
      ctx.restore();
    }

    if (pause.on) {
      ctx.fillStyle = 'rgba(8, 12, 24, 0.5)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      // In the middle of what is in sight: on a phone that is only part of the field.
      const shown = canvas.clientWidth || 1;
      const mid = (fieldScroll.scrollLeft + Math.min(fieldScroll.clientWidth, shown) / 2) / shown;
      drawPauseMark(ctx, (mid || 0.5) * CANVAS_W, CANVAS_H / 2);
    }

    refreshHud();
  }

  function refreshHud() {
    moneyEl.textContent = `${eco.money}`;
    livesEl.textContent = `${eco.lives}`;
    scoreEl.textContent = `${score(eco)}`;
    waveEl.textContent =
      phase === 'idle'
        ? '—'
        : waveIdx < AUTHORED_WAVES
          ? `${waveIdx + 1}/${AUTHORED_WAVES}`
          : `${waveIdx + 1} ∞`;

    if (phase === 'build') {
      waveBtn.disabled = pause.on;
      waveBtn.textContent = `▶ ${strings.waveIn
        .replace('{n}', String(waveIdx + 1))
        .replace('{s}', String(Math.max(1, Math.ceil(buildTimer))))}`;
    } else if (phase === 'wave') {
      waveBtn.disabled = true;
      const left = enemies.filter(e => e.alive).length;
      waveBtn.textContent = `⚔️ ${left > 0 ? left : '…'}`;
    } else {
      waveBtn.disabled = true;
      waveBtn.textContent = '▶';
    }

    // Offered between waves and nowhere else: with marchers on the field the
    // run has points still in flight, so what a stand-down would post is
    // ambiguous. `confirm` keeps it enabled because the cancel path hands
    // focus back to it, and a disabled button cannot take focus.
    standDownBtn.disabled = pause.on || (phase !== 'build' && phase !== 'confirm');
    fastBtn.disabled = phase === 'idle' || phase === 'over';
    fastBtn.setAttribute('aria-pressed', String(fast));

    toolButtons.forEach(button => {
      const kind = button.dataset.kind as TowerKind;
      button.classList.toggle('active', selectedTool === kind && !selectedTower);
      // Too dear is not refused: the tower being saved for can be in hand already.
      button.disabled = phase === 'idle' || phase === 'over';
      button.classList.toggle('too-dear', !button.disabled && eco.money < TOWERS[kind].cost);
    });

    if (selectedTower) {
      const cost = upgradeCost(selectedTower);
      // The same figures the tool bar sells the tower on, at the level this one
      // has actually reached, and beside each what the next level makes of it,
      // so an upgrade shows what it buys before it is bought (#263). Splash and
      // chill only appear on the towers that have them, which is what makes the
      // three read as different tools rather than as three prices.
      const def = TOWERS[selectedTower.kind];
      // Damage per second is the number that ranks the three towers, and it is
      // what the tool bar sells them on. Here there is room for the hit behind
      // it too, which is what a blast's splash actually applies.
      const now = selectedTower;
      const next = cost === null ? now : { ...now, level: now.level + 1 };
      const figure = (icon: string, of: (tower: Tower) => number) =>
        `${icon} ${of(now)}${of(next) === of(now) ? '' : `→${of(next)}`}`;
      const stats = [figure('⚔', tower => Math.round(towerDps(tower))), figure('✊', towerDamage), figure('◎', towerRange)];
      if (def.splash > 0) stats.push(`💥 ${def.splash}`);
      if (def.slow > 0) stats.push(`❄ ${def.slow}`);
      towerInfoEl.textContent =
        `${strings.towerNames[selectedTower.kind]} ${strings.level}${selectedTower.level}` +
        ` · ${stats.join(' · ')}`;
      towerInfoEl.hidden = false;
      upgradeBtn.hidden = false;
      if (cost === null) {
        upgradeBtn.disabled = true;
        upgradeBtn.textContent = strings.maxLevel;
      } else {
        upgradeBtn.disabled = pause.on || eco.money < cost;
        upgradeBtn.textContent = `⬆ ${cost}`;
      }
    } else {
      towerInfoEl.hidden = true;
      upgradeBtn.hidden = true;
    }
  }

  // --- Input wiring -------------------------------------------------------

  function tileFromEvent(e: MouseEvent): number {
    // Logical (not backing-store) coordinates: the backing store is
    // DPR-scaled, so canvas.width/rect.width would land tiles wide.
    const p = hiDpi.toLogical(e);
    return isoTileFromPoint(VIEW, p.x, p.y, GRID_W, GRID_H);
  }

  canvas.addEventListener('mousemove', e => {
    hoverTile = tileFromEvent(e);
  });
  canvas.addEventListener('mouseleave', () => {
    hoverTile = -1;
  });

  // Safari's click does not say what made it, so the press before it is asked.
  let byTouch = false;
  fieldScroll.addEventListener(
    'pointerdown',
    e => {
      byTouch = e.pointerType === 'touch';
      // A finger on a paused field may only be looking along it, so what goes
      // on is the tap when it is one, and not the press the engine's pause hears.
      if (pause.on) e.stopPropagation();
    },
    true
  );

  canvas.addEventListener('click', e => {
    // A finger does not hover: the browser makes up a mouse move for a tap, and
    // the outline it leaves would stay on the tile for good.
    if (byTouch) hoverTile = -1;
    if (pause.on) {
      pause.set(false);
      return;
    }
    if (phase !== 'build' && phase !== 'wave') return;
    const tile = tileFromEvent(e);
    if (tile < 0) {
      selectedTower = null;
      return;
    }
    const existing = towerAt(tile);
    if (existing) {
      // Tap a tower to inspect/upgrade it; tap it again to dismiss.
      selectedTower = selectedTower === existing ? null : existing;
      return;
    }
    // Looking away from a tower only puts it down: it must not cost a new one.
    if (selectedTower) {
      selectedTower = null;
      return;
    }
    if (!selectedTool) return;
    if (!map.buildable[tile]) {
      refused = { tile, left: 0.5 };
      return;
    }
    const def = TOWERS[selectedTool];
    const x = (tile % GRID_W) + 0.5;
    const y = Math.floor(tile / GRID_W) + 0.5;
    if (!spend(eco, def.cost)) {
      // The gold there is over the gold it takes, which no purchase ever shows.
      refused = { tile, left: 0.5 };
      addFloater(x, y, `${eco.money}/${def.cost}`, '#f87171');
      flash(moneyEl);
      return;
    }
    towers.push(createTower(selectedTool, tile));
    addFloater(x, y, `-${def.cost}`, '#fca5a5');
    // Construction dust as the tower lands.
    const c = isoProject(VIEW, x, y);
    spawnBurst(c.x, c.y - 4, 8, '#a8a29e', { speed: 45, life: 0.4, size: 1.6 });
    audio.playSfx('blip');
  });

  toolButtons.forEach(button => {
    button.addEventListener('click', () => {
      selectedTool = button.dataset.kind as TowerKind;
      selectedTower = null;
    });
  });

  upgradeBtn.addEventListener('click', () => {
    if (!selectedTower || pause.on) return;
    const cost = upgradeCost(selectedTower);
    if (cost === null || !spend(eco, cost)) return;
    selectedTower.level++;
    const x = (selectedTower.tile % GRID_W) + 0.5;
    const y = Math.floor(selectedTower.tile / GRID_W) + 0.5;
    addFloater(x, y, `-${cost}`, '#fca5a5');
    const c = isoProject(VIEW, x, y);
    spawnBurst(c.x, c.y - muzzleLift(selectedTower.kind, selectedTower.level), 8, TOWER_COLORS[selectedTower.kind], {
      speed: 40,
      life: 0.45,
      size: 1.5,
      glow: true
    });
    audio.playSfx('blip');
  });

  waveBtn.addEventListener('click', () => {
    if (phase === 'build' && !pause.on) launchWave();
  });

  fastBtn.addEventListener('click', () => {
    fast = !fast;
  });

  fieldScroll.addEventListener(
    'scroll',
    () => {
      // The arrow has done its work; the shade stays for as long as there is more to see.
      if (fieldScroll.scrollLeft > 8) panHint.classList.add('is-known');
      markPan();
    },
    { passive: true }
  );
  listenUntilSwap(window, 'resize', markPan);
  markPan();

  startBtn.addEventListener('click', () => {
    startOverlay.style.display = 'none';
    startRun();
  });

  againBtn.addEventListener('click', () => {
    overOverlay.style.display = 'none';
    board.hide();
    startRun();
  });

  createGameLoop(dt => {
    update(dt);
    // A second step of the same length, so a hurried wave plays out as it would
    // have. Never in the lull, whose countdown is in seconds.
    if (fast && phase === 'wave') update(dt);
  }, render).start();
}
