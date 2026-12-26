/**
 * Line Hold — an isometric tower-defense cabinet.
 *
 * Pure rules live in path.ts / waves.ts / towers.ts / enemies.ts /
 * economy.ts; this module owns DOM wiring, input, and canvas rendering. It
 * expects the markup defined in src/pages/[lang]/fun/towerdefense.astro.
 *
 * Rendering splits three ways: the battlefield (sky, ground slab, mottled
 * grass, cobbled road) is baked once into a static layer (scene.ts); whatever
 * stands on it (landmarks.ts, towerArt.ts, marchers.ts) is baked per pose and
 * drawn inside the painter sweep so towers and enemies occlude correctly;
 * light, shots and mist draw per frame on top.
 */
import {
  createGameLoop,
  createStaticLayer,
  initScoreboard,
  setupHiDpiCanvas,
  isoProject,
  isoTileFromPoint,
  strokeTile,
  forEachTileBackToFront,
  createGameAudio,
  wireSoundToggles,
  createToaster,
  createEffects,
  drawBlast,
  FIRE,
  seededRng,
  type IsoView,
  hash01 as hash,
  mountCabinet,
  createConfirmPrompt
} from '../engine';
import { CUES, ENDINGS, HORDE_LAUNCH, TOWERDEFENSE_MUSIC } from './music';
import { GRID_W, GRID_H, idx, createTdMap, routePosition, type TdMap } from './path';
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
import { LAMPS, bakeField, createAmbience } from './scene';
import { castShadow, drawKeep, drawLamp, drawPortal, plantsFor, type Plant } from './landmarks';
import { drawTowerArt, drawTowerPool, ghostTowers, muzzleLift } from './towerArt';
import { drawFallen, drawMarcher, drawMarcherGlow, marcherTop, type MarcherLook } from './marchers';
import { light, oval, poly, rgba, setSpriteScale } from './paint';
import { waveDef, waveArc, ARC_WAVES, AUTHORED_WAVES, hpScale, createSpawner, spawnerDone, stepSpawner, type Spawner, type WaveEntry } from './waves';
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

const TOWER_COLORS: Record<TowerKind, string> = {
  bolt: '#f59e0b',
  blast: '#f43f5e',
  frost: '#38bdf8'
};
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

/** What a shot leaves behind it for the eye alone; `MARK_LIFE` seconds long. */
interface Mark {
  kind: TowerKind;
  x: number;
  y: number;
  life: number;
  seed: number;
}

const SHOT_LIFE = 0.14;
const MARK_LIFE: Record<TowerKind, number> = { bolt: 0.8, blast: 2.6, frost: 1.1 };
/** How long an explosion's flame and smoke stand over a crater. */
const BOOM_LIFE = 0.75;
const FALL_LIFE = 0.7;

/** A marcher just killed, for the second it takes to go down. */
interface Fallen {
  x: number;
  y: number;
  life: number;
  look: MarcherLook;
}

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
  const standDownBtn = el('stand-down-btn') as HTMLButtonElement;
  const standDownOverlay = el('stand-down-overlay');
  const standDownConfirmBtn = el('stand-down-confirm') as HTMLButtonElement;
  const standDownCancelBtn = el('stand-down-cancel') as HTMLButtonElement;
  const towerInfoEl = el('tower-info');
  const toastArea = el('toast-area');
  const { show: showToast } = createToaster(toastArea);
  const toolButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.tower-tool'));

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
  // The woods only stand beyond tower reach, so the pasture stays clean, and
  // they keep low where a plot stands behind them.
  const woods = new Map<number, Plant[]>();
  for (let i = 0; i < map.path.length; i++) {
    if (map.path[i] || map.buildable[i]) continue;
    const x = i % GRID_W;
    const y = Math.floor(i / GRID_W);
    const hides = [1, 2].some(d => x >= d && y >= d && map.buildable[idx(x - d, y - d)]);
    const plants = plantsFor(x, y, i, hides);
    if (plants.length) woods.set(i, plants);
  }

  // --- Static battlefield bake ------------------------------------------
  // Flat ground only: anything with vertical extent draws in the sweep.
  const ground = createStaticLayer(CANVAS_W, CANVAS_H, target => {
    bakeField(target, VIEW, map, CANVAS_W, CANVAS_H);
  });
  /** Each battery at rest, for the preview under the cursor. */
  const ghosts = ghostTowers();
  const ambience = createAmbience(VIEW, CANVAS_W);
  const hiDpi = setupHiDpiCanvas(canvas, ctx, CANVAS_W, CANVAS_H, {
    onApply: dpr => {
      setSpriteScale(dpr);
      ground.rebuild(dpr);
    }
  });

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
  let clock = 0;
  /** The clock for decoration alone: it stands still for anyone who has asked for less motion. */
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const idleClock = () => (calm?.matches ? 0 : clock);
  let shots: Shot[] = [];
  let marks: Mark[] = [];
  let fallen: Fallen[] = [];
  /** How hard the portal is working: up as marchers come through, then easing off. */
  let surge = 0;
  const fx = createEffects({
    gravityScale: 130,
    // Downward velocities squashed for the isometric battlefield.
    vySquash: 0.55,
    launchKick: 25,
    burstSpeed: 60,
    burstSize: 1.6,
    glowBlur: 4,
    floaterSize: 12,
    floaterRise: 16,
    floaterLife: 1.1,
    sparks: true,
    floaterInk: '#1a1020'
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
    fx.floater(p.x, p.y - 24, text, color);
  }

  const spawnBurst = fx.burst;

  /** Banks the run's score; announces (once per run) a beaten table best. */
  function bankScore() {
    const { best, newRecord } = board.bank(score(eco));
    if (newRecord) showToast(`🏅 ${strings.newRecord}`);
    recordEl.textContent = `${best}`;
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
    marks = [];
    fallen = [];
    towerAim.clear();
    fx.clear();
    bannerTimer = 0;
    keepFlash = 0;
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
    canOpen: () => phase === 'build',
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
    clock += dt;
    bannerTimer = Math.max(0, bannerTimer - dt);
    keepFlash = Math.max(0, keepFlash - dt);
    fx.update(dt);
    shots = shots.filter(shot => (shot.life -= dt) > 0);
    marks = marks.filter(mark => (mark.life -= dt) > 0);
    fallen = fallen.filter(body => (body.life -= dt) > 0);
    surge = Math.max(0, surge - dt * 1.6);
    if (phase !== 'build' && phase !== 'wave') return;

    if (phase === 'build') {
      buildTimer -= dt;
      if (buildTimer <= 0) launchWave();
    } else {
      for (const kind of stepSpawner(spawner, currentWave, dt)) {
        enemies.push(spawnEnemy(kind, hpScale(waveIdx)));
        surge = 1;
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
    if (leakedThisStep) audio.playSfx('explosion');

    const upright = enemies.filter(enemy => enemy.alive);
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
        // The bombard's tub traverses to face its last target (render-side
        // aim memory; bounded by the number of standing towers).
        towerAim.set(event.from, Math.atan2(impact.y - from.y, impact.x - from.x));
        marks.push({ kind: event.kind, x: impact.x, y: impact.y, life: MARK_LIFE[event.kind], seed: hash(marks.length, Math.floor(clock * 60)) * 997 });
        if (event.kind === 'blast') {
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
    for (const enemy of upright) {
      if (enemy.alive) continue;
      const look = lookOf(enemy);
      fallen.push({ ...standing(enemy, look), life: FALL_LIFE, look });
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

  /** Screen point of a tower's muzzle: the spot its art fires from. */
  function towerTop(tower: Tower): { x: number; y: number } {
    const p = isoProject(VIEW, (tower.tile % GRID_W) + 0.5, Math.floor(tower.tile / GRID_W) + 0.5);
    return { x: p.x, y: p.y - muzzleLift(tower.kind, tower.level) };
  }

  /** Recoil: strongest the instant a shot leaves, decaying with its tracer. */
  function recoilOf(tower: Tower): number {
    let kick = 0;
    for (const shot of shots) if (shot.from === tower.tile) kick = Math.max(kick, shot.life / SHOT_LIFE);
    return kick;
  }

  /** A marcher's stance: heading eased through corners, legs moved by distance walked. */
  function lookOf(enemy: Pick<Enemy, 'kind' | 'id' | 'progress' | 'slow'>): MarcherLook {
    const back = routePosition(map.route, Math.max(0, enemy.progress - 0.22));
    const ahead = routePosition(map.route, Math.min(routeLast, enemy.progress + 0.22));
    const angle = Math.atan2(ahead.y - back.y, ahead.x - back.x);
    return { kind: enemy.kind, id: enemy.id, walked: enemy.progress, angle, chilled: enemy.slow > 0 };
  }

  /** Where a marcher is drawn: on the road, each keeping a little to its own side of it. */
  function standing(enemy: Pick<Enemy, 'kind' | 'id' | 'progress' | 'slow'>, look: MarcherLook) {
    const pos = routePosition(map.route, enemy.progress);
    const side = enemy.kind === 'warlord' ? 0 : (hash(enemy.id, 811) - 0.5) * 0.36;
    return isoProject(VIEW, pos.x - Math.sin(look.angle) * side, pos.y + Math.cos(look.angle) * side);
  }

  function drawHealth(enemy: Enemy) {
    if (enemy.hp >= enemy.maxHp) return;
    const p = standing(enemy, lookOf(enemy));
    const frac = Math.max(0, enemy.hp / enemy.maxHp);
    const w = enemy.kind === 'warlord' ? 26 : enemy.kind === 'brute' ? 18 : 13;
    const x = p.x - w / 2;
    const y = p.y - marcherTop(enemy.kind) - 4;
    ctx.fillStyle = 'rgba(8, 12, 24, 0.85)';
    ctx.fillRect(x - 0.9, y - 0.9, w + 1.8, 3.8);
    ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#fbbf24' : '#f87171';
    ctx.fillRect(x, y, w * frac, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillRect(x, y, w * frac, 0.7);
  }

  /** The ground a battery can reach: one soft field with a clear edge. */
  function drawReach(tile: number, range: number, color: string) {
    const x = tile % GRID_W;
    const y = Math.floor(tile / GRID_W);
    const x0 = Math.max(0, x - range);
    const y0 = Math.max(0, y - range);
    const x1 = Math.min(GRID_W, x + range + 1);
    const y1 = Math.min(GRID_H, y + range + 1);
    poly(ctx, ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const).map(([tx, ty]) => {
      const p = isoProject(VIEW, tx, ty);
      return [p.x, p.y] as const;
    }));
    ctx.fillStyle = rgba(color, 0.13);
    ctx.fill();
    ctx.strokeStyle = rgba(color, 0.75);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** A thread of lightning between two points: `forks` side branches, the same every frame. */
  function lightning(x0: number, y0: number, x1: number, y1: number, seed: number, forks: number, width: number) {
    const long = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(4, Math.round(long / 9));
    const nx = -(y1 - y0) / (long || 1);
    const ny = (x1 - x0) / (long || 1);
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const f = i / n;
      const off = i === 0 || i === n ? 0 : (hash(Math.floor(seed) + i * 7, 821) - 0.5) * Math.min(15, long * 0.24);
      return [x0 + (x1 - x0) * f + nx * off, y0 + (y1 - y0) * f + ny * off] as const;
    });
    for (const [w, color] of [[5, 'rgba(255, 158, 40, 0.28)'], [2.2, '#ffc94d'], [0.9, '#fffdf0']] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w * width;
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    for (let k = 0; k < forks; k++) {
      const from = pts[1 + Math.floor(hash(Math.floor(seed) + k, 822) * (n - 1))];
      const a = Math.atan2(y1 - y0, x1 - x0) + (hash(Math.floor(seed) + k, 823) < 0.5 ? -1 : 1) * (0.5 + hash(k, 824) * 0.6);
      const l = 8 + hash(Math.floor(seed) + k, 825) * 12;
      lightning(from[0], from[1], from[0] + Math.cos(a) * l, from[1] + Math.sin(a) * l, seed + k * 91 + 3, 0, width * 0.5);
    }
  }

  function drawShot(shot: Shot) {
    const to = isoProject(VIEW, shot.tx, shot.ty);
    const alpha = Math.max(0, shot.life / SHOT_LIFE);
    const ty = to.y - 8;
    if (shot.kind === 'bolt') {
      light(ctx, (shot.fx + to.x) / 2, (shot.fy + ty) / 2, 60, 46, '#ffab2e', alpha * 0.3);
      ctx.globalAlpha = Math.min(1, alpha * 1.6);
      lightning(shot.fx, shot.fy, to.x, ty, shot.seed, 3, 0.7 + alpha * 0.5);
      ctx.globalAlpha = 1;
      light(ctx, to.x, ty, 20, 20, '#ffd766', alpha);
      light(ctx, shot.fx, shot.fy, 18, 18, '#ffd766', alpha * 0.8);
    } else if (shot.kind === 'frost') {
      // A breath of cold: a cone of light with rime riding down it.
      const a = Math.atan2(ty - shot.fy, to.x - shot.fx);
      const nx = -Math.sin(a);
      const ny = Math.cos(a);
      for (const [w0, w1, color] of [[1.6, 6.5, 'rgba(96, 190, 245, 0.35)'], [1, 3.6, 'rgba(186, 232, 255, 0.55)'], [0.5, 1.2, '#ffffff']] as const) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        poly(ctx, [
          [shot.fx + nx * w0, shot.fy + ny * w0],
          [to.x + nx * w1, ty + ny * w1],
          [to.x - nx * w1, ty - ny * w1],
          [shot.fx - nx * w0, shot.fy - ny * w0]
        ]);
        ctx.fill();
      }
      for (let i = 0; i < 7; i++) {
        const f = (hash(Math.floor(shot.seed) + i, 831) + (1 - alpha) * 0.5) % 1;
        const off = (hash(Math.floor(shot.seed) + i, 832) - 0.5) * 9 * f;
        const px = shot.fx + (to.x - shot.fx) * f + nx * off;
        const py = shot.fy + (ty - shot.fy) * f + ny * off;
        ctx.fillStyle = '#effaff';
        poly(ctx, [[px, py - 2.4], [px + 1.5, py], [px, py + 2.4], [px - 1.5, py]]);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      light(ctx, to.x, ty, 18, 16, '#8fdcff', alpha * 0.9);
    } else {
      // The shell is already home by the time it can be drawn, so what shows is
      // the arc it took: a hot streak lobbed from the muzzle, and the flash.
      const steps = 12;
      const arc = (f: number) => [shot.fx + (to.x - shot.fx) * f, shot.fy + (ty - shot.fy) * f - Math.sin(f * Math.PI) * 20] as const;
      ctx.lineCap = 'round';
      for (let i = 0; i < steps; i++) {
        const f = i / steps;
        ctx.strokeStyle = rgba(f > 0.6 ? '#ffd9a0' : '#ff8a5c', alpha * f);
        ctx.lineWidth = 0.8 + f * 3.2;
        ctx.beginPath();
        ctx.moveTo(...arc(f));
        ctx.lineTo(...arc(f + 1 / steps));
        ctx.stroke();
      }
      light(ctx, shot.fx, shot.fy, 26, 22, '#ffb05c', alpha);
    }
  }

  /** What a shot leaves on the ground, under everyone's feet. */
  function drawMark(mark: Mark) {
    const f = 1 - mark.life / MARK_LIFE[mark.kind];
    const fade = Math.min(1, (1 - f) * 2);
    if (mark.kind === 'blast') {
      // The crater, and the reach of the damage running out over the grass: a
      // circle of tiles projects to an ellipse root two half-tiles wide per tile.
      const reach = TOWERS.blast.splash * Math.SQRT2 * VIEW.halfW;
      ctx.fillStyle = `rgba(16, 10, 12, ${fade * 0.5})`;
      oval(ctx, mark.x, mark.y, 15, 7.5);
      ctx.fillStyle = `rgba(6, 4, 8, ${fade * 0.5})`;
      oval(ctx, mark.x, mark.y, 8, 4);
      light(ctx, mark.x, mark.y, 16, 8, '#ff6a2a', Math.max(0, 0.8 - f * 3));
      const run = f * MARK_LIFE.blast / 0.32;
      if (run < 1) {
        const r = reach * (1 - (1 - run) ** 3);
        light(ctx, mark.x, mark.y, reach * 1.3, reach * 0.65, '#ff8a4a', (1 - run) * 0.9);
        ctx.strokeStyle = `rgba(255, 196, 150, ${(1 - run) * 0.9})`;
        ctx.lineWidth = 0.6 + (1 - run) * 3;
        ctx.beginPath();
        ctx.ellipse(mark.x, mark.y, r, r * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (mark.kind === 'frost') {
      const grow = Math.min(1, f * 5);
      ctx.globalAlpha = fade * 0.6;
      ctx.fillStyle = '#a9dcf5';
      oval(ctx, mark.x, mark.y, 13 * grow, 6.5 * grow);
      ctx.strokeStyle = '#f2fbff';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + mark.seed;
        const r = (9 + hash(i, Math.floor(mark.seed)) * 6) * grow;
        ctx.moveTo(mark.x, mark.y);
        ctx.lineTo(mark.x + Math.cos(a) * r, mark.y + Math.sin(a) * r * 0.5);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = `rgba(16, 10, 12, ${fade * 0.35})`;
      oval(ctx, mark.x, mark.y, 5, 2.5);
    }
  }

  function render() {
    ground.draw(ctx);
    ambience.drawFar(ctx, idleClock());
    ambience.drawLampPools(ctx, idleClock());
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Range preview under everything that moves.
    if (selectedTower) {
      drawReach(selectedTower.tile, towerRange(selectedTower), '#7dd3fc');
    } else if (selectedTool && hoverTile >= 0 && map.buildable[hoverTile] && !towerAt(hoverTile)) {
      drawReach(hoverTile, TOWERS[selectedTool].range, '#fde68a');
    }

    if (selectedTower) {
      strokeTile(ctx, VIEW, selectedTower.tile % GRID_W, Math.floor(selectedTower.tile / GRID_W), 'rgba(186, 230, 253, 0.95)', 1.8);
    }

    // Everything lying on the ground, under every figure's feet.
    const time = idleClock();
    for (const mark of marks) drawMark(mark);
    for (const tower of towers) {
      const c = isoProject(VIEW, (tower.tile % GRID_W) + 0.5, Math.floor(tower.tile / GRID_W) + 0.5);
      drawTowerPool(ctx, tower.kind, tower.level, c.x, c.y, recoilOf(tower));
    }

    // Marchers interleave with everything tall by diagonal so towers, trees,
    // and the keep occlude the march correctly (Syndicate's trick). The keep
    // has its back to us, so whoever reaches it goes in behind its walls.
    const diagonals = GRID_W + GRID_H - 1;
    const last = (map.goal % GRID_W) + Math.floor(map.goal / GRID_W) - 1;
    const rows: (() => void)[][] = Array.from({ length: diagonals }, () => []);
    const rowOf = (progress: number) => {
      const pos = routePosition(map.route, progress);
      return Math.min(last, Math.max(0, Math.floor(pos.x) + Math.floor(pos.y)));
    };
    for (const body of fallen) rows[rowOf(body.look.walked)].push(() => drawFallen(ctx, body.x, body.y, 1 - body.life / FALL_LIFE, body.look));
    const marching = enemies.filter(enemy => enemy.alive).map(enemy => {
      const look = lookOf(enemy);
      return { enemy, look, p: standing(enemy, look) };
    });
    marching.sort((a, b) => a.p.y - b.p.y);
    for (const { enemy, look, p } of marching) {
      drawMarcherGlow(ctx, p.x, p.y, time, look);
      rows[rowOf(enemy.progress)].push(() => drawMarcher(ctx, p.x, p.y, time, look));
    }
    let lastDiag = -1;
    forEachTileBackToFront(GRID_W, GRID_H, (x, y, i, diag) => {
      if (diag !== lastDiag) {
        if (lastDiag >= 0) rows[lastDiag].forEach(paint => paint());
        lastDiag = diag;
      }
      const c = isoProject(VIEW, x + 0.5, y + 0.5);
      if (i === map.spawn) drawPortal(ctx, c.x, c.y, time, surge);
      LAMPS.forEach(([tx, ty], k) => {
        if (Math.floor(tx) !== x || Math.floor(ty) !== y) return;
        const p = isoProject(VIEW, tx, ty);
        drawLamp(ctx, p.x, p.y, time, k);
      });
      if (i === map.goal) drawKeep(ctx, c.x, c.y, time, keepFlash);
      for (const plant of woods.get(i) ?? []) {
        const p = isoProject(VIEW, plant.tx, plant.ty);
        castShadow(ctx, p.x, p.y, plant.shadow * 0.5, plant.shadow, 0.36);
        plant.art.draw(ctx, p.x, p.y, plant.sway * Math.sin(time * 0.9 + plant.beat));
      }
      const tower = towerAt(i);
      if (tower) {
        drawTowerArt(ctx, c.x, c.y, time, {
          kind: tower.kind,
          level: tower.level,
          aim: towerAim.get(tower.tile) ?? Math.PI * 0.8,
          kick: recoilOf(tower),
          ready: tower.cooldown <= 0.08,
          seed: tower.tile
        });
      }
      if (i === hoverTile && (phase === 'build' || phase === 'wave')) {
        // Red over ground the click would refuse, whether the tile or the purse says no.
        const ok = selectedTool && map.buildable[i] && !tower && eco.money >= TOWERS[selectedTool].cost;
        strokeTile(ctx, VIEW, x, y, ok ? 'rgba(134, 239, 172, 0.95)' : 'rgba(248, 113, 113, 0.75)', 1.5);
        if (ok && selectedTool) {
          // Ghost preview of the tower about to be raised.
          ctx.save();
          ctx.globalAlpha = 0.6;
          ghosts[selectedTool].draw(ctx, c.x, c.y);
          ctx.restore();
        }
      }
    });
    if (lastDiag >= 0) rows[lastDiag].forEach(paint => paint());

    ambience.drawNear(ctx, time);
    for (const { enemy } of marching) drawHealth(enemy);
    for (const shot of shots) drawShot(shot);
    for (const mark of marks) {
      if (mark.kind !== 'blast') continue;
      const age = (MARK_LIFE.blast - mark.life) / BOOM_LIFE;
      if (age < 1) light(ctx, mark.x, mark.y - 8, 44, 38, '#ff8a3c', (1 - age) ** 2 * 0.8);
      drawBlast(ctx, mark.x, mark.y - 6, 14, age, mark.seed, FIRE, 0.7);
    }

    fx.draw(ctx);

    // "WAVE N" splash banner.
    if (bannerTimer > 0) {
      const a = Math.min(1, bannerTimer / 0.4) * Math.min(1, (1.8 - bannerTimer) / 0.25 + 0.2);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      const y = VIEW.originY - 34;
      const text = bannerText.toUpperCase();
      ctx.font = '800 23px ui-sans-serif, system-ui, sans-serif';
      ctx.letterSpacing = '3px';
      const half = ctx.measureText(text).width / 2 + 26;
      const band = ctx.createLinearGradient(CANVAS_W / 2 - half, 0, CANVAS_W / 2 + half, 0);
      for (const [stop, a] of [[0, 0], [0.18, 0.8], [0.82, 0.8], [1, 0]] as const) band.addColorStop(stop, `rgba(24, 12, 22, ${a})`);
      ctx.fillStyle = band;
      ctx.fillRect(CANVAS_W / 2 - half, y - 18, half * 2, 35);
      const rule = ctx.createLinearGradient(CANVAS_W / 2 - half, 0, CANVAS_W / 2 + half, 0);
      for (const [stop, a] of [[0, 0], [0.5, 1], [1, 0]] as const) rule.addColorStop(stop, `rgba(245, 158, 11, ${a})`);
      ctx.fillStyle = rule;
      ctx.fillRect(CANVAS_W / 2 - half, y - 18, half * 2, 1);
      ctx.fillRect(CANVAS_W / 2 - half, y + 16, half * 2, 1);
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#2a1108';
      ctx.strokeText(text, CANVAS_W / 2, y);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(text, CANVAS_W / 2, y);
      ctx.restore();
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
      waveBtn.disabled = false;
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
    standDownBtn.disabled = phase !== 'build' && phase !== 'confirm';

    toolButtons.forEach(button => {
      const kind = button.dataset.kind as TowerKind;
      button.classList.toggle('active', selectedTool === kind && !selectedTower);
      button.disabled = phase === 'idle' || phase === 'over' || eco.money < TOWERS[kind].cost;
    });

    if (selectedTower) {
      const cost = upgradeCost(selectedTower);
      // The same figures the tool bar sells the tower on, at the level this one
      // has actually reached, so an upgrade's effect is visible before it is
      // bought and after (#263). Splash and chill only appear on the towers
      // that have them, which is what makes the three read as different tools
      // rather than as three prices.
      const def = TOWERS[selectedTower.kind];
      // Damage per second is the number that ranks the three towers, and it is
      // what the tool bar sells them on. Here there is room for the hit behind
      // it too, which is what a blast's splash actually applies.
      const stats = [
        `⚔ ${Math.round(towerDps(selectedTower))}`,
        `✊ ${towerDamage(selectedTower)}`,
        `◎ ${towerRange(selectedTower)}`
      ];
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
        upgradeBtn.disabled = eco.money < cost;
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

  canvas.addEventListener('click', e => {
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
    selectedTower = null;
    if (!selectedTool || !map.buildable[tile]) return;
    const def = TOWERS[selectedTool];
    if (!spend(eco, def.cost)) return;
    towers.push(createTower(selectedTool, tile));
    const x = (tile % GRID_W) + 0.5;
    const y = Math.floor(tile / GRID_W) + 0.5;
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
    if (!selectedTower) return;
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
    if (phase === 'build') launchWave();
  });

  startBtn.addEventListener('click', () => {
    startOverlay.style.display = 'none';
    startRun();
  });

  againBtn.addEventListener('click', () => {
    overOverlay.style.display = 'none';
    board.hide();
    startRun();
  });

  createGameLoop(update, render).start();
}
