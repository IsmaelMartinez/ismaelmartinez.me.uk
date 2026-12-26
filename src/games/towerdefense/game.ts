/**
 * Line Hold — an isometric tower-defense cabinet.
 *
 * Pure rules live in path.ts / waves.ts / towers.ts / enemies.ts /
 * economy.ts; this module owns DOM wiring, input, and canvas rendering. It
 * expects the markup defined in src/pages/[lang]/fun/towerdefense.astro.
 *
 * The drawing itself lives beside this file: scene.ts is the valley the board
 * stands in (its still part baked once into a static layer), structures.ts the
 * towers, portal and keep, marchers.ts the horde, and sprites.ts bakes those
 * figures on first use. What is left here is the order things are painted in:
 * tile-anchored scenery, towers and marchers share one painter sweep so they
 * occlude each other correctly, and shots, health bars and text go on top.
 */
import {
  createGameLoop,
  createStaticLayer,
  initScoreboard,
  setupHiDpiCanvas,
  isoTileFromPoint,
  fillTile,
  strokeTile,
  forEachTileBackToFront,
  createGameAudio,
  wireSoundToggles,
  createToaster,
  createEffects,
  seededRng,
  hash01 as hash,
  mountCabinet,
  createConfirmPrompt
} from '../engine';
import { VIEW, CANVAS_W, CANVAS_H, INK, line, oval, poly, project } from './view';
import { createSpriteSheet, type DrawOptions } from './sprites';
import { CLOUD_BOX, SCENERY_BOX, drawValleyLife, paintCloud, paintScenery, paintValley, placeScenery } from './scene';
import { MARCHER_BOX, MARCHER_HEIGHT, WALK_FRAMES, paintMarcher } from './marchers';
import {
  KEEP_BOX,
  PORTAL_BOX,
  TOWER_BOX,
  drawCannon,
  drawCoilGlow,
  drawFlag,
  drawIceLife,
  drawKeepFire,
  drawPortalLight,
  drawPortalRunes,
  keepStage,
  muzzleHeight,
  paintKeep,
  paintPortal,
  paintPortalGround,
  paintTower
} from './structures';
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
  START_LIVES,
  WAVE_BASE,
  createEconomy,
  spend,
  awardKill,
  leak,
  clearWave,
  score,
  type Economy
} from './economy';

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

interface Ring {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
}

/** A shot's landing: the flash of it, then the mark it leaves on the road. */
interface Impact {
  x: number;
  y: number;
  kind: TowerKind;
  age: number;
}

/** A marcher that has just been cut down, falling out of the march. */
interface Fallen {
  kind: EnemyKind;
  x: number;
  y: number;
  diag: number;
  flip: boolean;
  back: boolean;
  age: number;
}

const IMPACT_LIFE = 1.3;
const FALLEN_LIFE = 0.55;
/** Seconds a tower takes to spring up when it is built or raised a level. */
const POP_TIME = 0.32;
/** Walk cycles per tile, so a foot stays put on the ground it stands on. */
const STRIDES: Record<EnemyKind, number> = { scout: 1.5, sprinter: 0.85, brute: 1.15, warlord: 0.8 };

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

  // --- The still picture --------------------------------------------------
  const scenery = placeScenery(map);
  const ground = createStaticLayer(CANVAS_W, CANVAS_H, target => paintValley(target, map));
  const sheet = createSpriteSheet();
  // Read live: a visitor can change the setting with the page open.
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  const hiDpi = setupHiDpiCanvas(canvas, ctx, CANVAS_W, CANVAS_H, {
    onApply: dpr => {
      sheet.reset(dpr);
      ground.rebuild(dpr);
    }
  });
  // The tool bar sells each tower with its own picture.
  for (const picture of root.querySelectorAll<HTMLCanvasElement>('canvas.tool-art')) {
    const kind = picture.dataset.kind as TowerKind;
    const g = picture.getContext('2d');
    if (!g) continue;
    picture.width = 88;
    picture.height = 88;
    // A bolt is the tall one; at this scale all three stand to their real size.
    g.scale(1.8, 1.8);
    sheet.draw(g, `tower-${kind}-1`, TOWER_BOX, p => paintTower(p, kind, 1), 24.4, 40, { outline: 1 });
    if (kind === 'blast') drawCannon(g, 24.4, 40, 1, -0.4, 0);
  }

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
  // Render-side memory only: nothing below is read by a rule.
  let impacts: Impact[] = [];
  let fallen: Fallen[] = [];
  /** Clock at which each tower tile was last built on or raised. */
  const raisedAt = new Map<number, number>();
  /** Each marcher's last seen health, and when its hit flash ends. */
  const wounds = new WeakMap<Enemy, { hp: number; until: number }>();
  /** 0 for a sleeping portal, 1 for one with the horde coming through. */
  let portalPower = 0.3;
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
    const p = project(tx, ty);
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
    rings = [];
    towerAim.clear();
    impacts = [];
    fallen = [];
    raisedAt.clear();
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

  /** Ages everything that exists only to be looked at. */
  function updateArt(dt: number) {
    impacts = impacts.filter(impact => (impact.age += dt) < IMPACT_LIFE);
    fallen = fallen.filter(body => (body.age += dt) < FALLEN_LIFE);
    // The runes light through the lull, one by one, and the arch opens for as
    // long as there is anyone left to come out of it.
    let target = 0.3;
    if (phase === 'build' || phase === 'confirm') target = 0.08 + 0.72 * Math.max(0, 1 - buildTimer / BUILD_TIME);
    else if (phase === 'wave') target = spawnerDone(spawner, currentWave) ? 0.12 : 1;
    portalPower += (target - portalPower) * Math.min(1, dt * 4);
  }

  function update(dt: number) {
    clock += dt;
    updateArt(dt);
    bannerTimer = Math.max(0, bannerTimer - dt);
    keepFlash = Math.max(0, keepFlash - dt);
    fx.update(dt);
    shots = shots.filter(shot => (shot.life -= dt) > 0);
    rings = rings.filter(ring => {
      ring.life -= dt;
      ring.r = ring.maxR * (1 - Math.max(0, ring.life) / 0.3);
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
        const sp = project((map.spawn % GRID_W) + 0.5, Math.floor(map.spawn / GRID_W) + 0.5);
        spawnBurst(sp.x, sp.y - 8, 6, '#d946ef', { speed: 34, life: 0.45, size: 1.6 });
      }
    }

    const leaks = stepEnemies(enemies, map.route.length, dt);
    let leakedThisStep = false;
    for (const leaked of leaks) {
      const lives = leak(eco, leaked.livesCost);
      const gp = routePosition(map.route, routeLast);
      const kp = project(gp.x, gp.y);
      addFloater(gp.x, gp.y, `-${leaked.livesCost} ♥`, '#ffffff');
      spawnBurst(kp.x, kp.y - 12, 12, '#dcc79a', { speed: 80, life: 0.6, size: 2.2, gravity: 1 });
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

    const events = stepTowers(towers, enemies, map.route, dt);
    let firedThisStep = false;
    for (const event of events) {
      // The rules shoot at the middle of the road; the picture is of a marcher in
      // its file, so that is where the shot lands and the body falls.
      const struck = enemies.find(e => e.id === (event.type === 'shot' ? event.target : event.id));
      const at = struck ? marcherTile(struck) : event.type === 'shot' ? { x: event.tx, y: event.ty } : event;
      if (event.type === 'shot') {
        const from = towerTop(towerAt(event.from)!);
        shots.push({
          fx: from.x,
          fy: from.y,
          tx: at.x,
          ty: at.y,
          kind: event.kind,
          life: SHOT_LIFE,
          seed: Math.random() * 1000,
          from: event.from
        });
        const impact = project(at.x, at.y);
        impacts.push({ x: impact.x, y: impact.y, kind: event.kind, age: 0 });
        // The bombard's tub traverses to face its last target (render-side
        // aim memory; bounded by the number of standing towers).
        towerAim.set(event.from, Math.atan2(impact.y - from.y, impact.x - from.x));
        if (event.kind === 'blast') {
          rings.push({ x: impact.x, y: impact.y, r: 0, maxR: TOWERS.blast.splash * VIEW.halfW * Math.SQRT2, life: 0.3 });
          spawnBurst(impact.x, impact.y - 8, 8, '#ff8a1f', { speed: 95, life: 0.4, size: 2, gravity: 1 });
          spawnBurst(impact.x, impact.y - 8, 5, '#5a5166', { speed: 45, life: 0.65, size: 2.6 });
        } else if (event.kind === 'frost') {
          spawnBurst(impact.x, impact.y - 8, 6, '#f0fbff', { speed: 42, life: 0.5, size: 1.6 });
        } else {
          spawnBurst(impact.x, impact.y - 8, 4, '#fff27a', { speed: 70, life: 0.22, size: 1.5 });
        }
        firedThisStep = true;
      } else {
        awardKill(eco, event.bounty);
        addFloater(at.x, at.y, `+${event.bounty}`, '#fbbf24');
        const kp = project(at.x, at.y);
        const heading = headingAt(struck ? Math.floor(struck.progress) : map.route.indexOf(Math.floor(event.y) * GRID_W + Math.floor(event.x)));
        fallen.push({ kind: event.kind, x: kp.x, y: kp.y, diag: Math.max(0, Math.floor(at.x + at.y - 1)), age: 0, ...heading });
        spawnBurst(kp.x, kp.y - 8, 10, ENEMY_COLORS[event.kind], { speed: 85, life: 0.5, size: 2, gravity: 1 });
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

  /** Screen point of a tower's muzzle: the orb, the cannon, or the tall crystal. */
  function towerTop(tower: Tower): { x: number; y: number } {
    const p = project((tower.tile % GRID_W) + 0.5, Math.floor(tower.tile / GRID_W) + 0.5);
    return { x: p.x, y: p.y - muzzleHeight(tower.kind, tower.level) };
  }

  /** Which way the road runs at a step: the picture faces right, or is mirrored. */
  function headingAt(step: number): { flip: boolean; back: boolean } {
    const at = Math.max(0, Math.min(routeLast - 1, step));
    const along = map.route[at + 1] - map.route[at];
    // Along +x the road runs down and right, along +y down and left, and
    // along -x up and left, which is the one leg seen from behind.
    return { flip: along !== 1, back: along === -1 };
  }

  function drawTower(tower: Tower, x: number, y: number) {
    const { kind, level, tile } = tower;
    const c = project(x + 0.5, y + 0.5);
    // Recoil: strongest the instant a shot leaves, decaying with its tracer.
    let recoil = 0;
    for (const shot of shots) {
      if (shot.from === tile) recoil = Math.max(recoil, shot.life / SHOT_LIFE);
    }
    const age = calm?.matches ? 1 : (clock - (raisedAt.get(tile) ?? -1)) / POP_TIME;
    let pop: DrawOptions | undefined;
    if (age < 1) {
      // Springs up past its height and settles.
      const k = 1 - Math.pow(1 - age, 3) * Math.cos(age * 7);
      pop = { sx: 1 + (1 - k) * 0.35, sy: Math.max(0.1, k) };
    }
    oval(ctx, c.x + 8, c.y + 3, 17, 7, 'rgba(24, 62, 34, 0.32)');
    sheet.draw(ctx, `tower-${kind}-${level}`, TOWER_BOX, g => paintTower(g, kind, level), c.x, c.y, { outline: 1 }, pop);
    if (pop) return;
    // An idle tower's own life stops for reduced motion; its recoil is a real shot's.
    const t = calm?.matches ? 4 : clock;
    const charge = tower.cooldown <= 0.08 ? 1 : 0.3;
    if (kind === 'bolt') drawCoilGlow(ctx, c.x, c.y, level, tile, t, charge, recoil);
    else if (kind === 'blast') drawCannon(ctx, c.x, c.y, level, towerAim.get(tile) ?? -0.4, recoil);
    else drawIceLife(ctx, c.x, c.y, level, tile, t, recoil);
  }

  function drawPortal(x: number, y: number, t: number) {
    const c = project(x + 0.5, y + 0.5);
    sheet.draw(ctx, 'portal-ground', PORTAL_BOX, paintPortalGround, c.x - 4, c.y - 2);
    drawPortalLight(ctx, c.x - 4, c.y - 2, portalPower, t);
    sheet.draw(ctx, 'portal', PORTAL_BOX, paintPortal, c.x - 4, c.y - 2);
    drawPortalRunes(ctx, c.x - 4, c.y - 2, portalPower, t);
  }

  /** The keep wears its lost lives: damage by stages, and a flag that sinks. */
  function drawKeep(x: number, y: number, t: number) {
    const c = project(x + 0.5, y + 0.5);
    const stage = phase === 'idle' ? 0 : keepStage(eco.lives, START_LIVES);
    const kx = c.x + 5 + (calm?.matches ? 0 : Math.sin(clock * 70) * keepFlash * 5);
    const ky = c.y + 1;
    const paint = (g: CanvasRenderingContext2D) => paintKeep(g, stage);
    drawFlag(ctx, kx, ky, Math.max(0, eco.lives) / START_LIVES, t);
    sheet.draw(ctx, `keep-${stage}`, KEEP_BOX, paint, kx, ky, { outline: 1 });
    drawKeepFire(ctx, kx, ky, stage, t);
    if (keepFlash > 0) {
      sheet.draw(ctx, `keep-${stage}-hit`, KEEP_BOX, paint, kx, ky, { tint: '#ff2d2d' }, { alpha: Math.min(0.42, keepFlash * 1.2) });
    }
  }

  /**
   * Where a marcher stands: on the road, in one of three files across it, so
   * a late wave is a column with faces in it rather than one heap.
   */
  function marcherTile(enemy: Enemy): { x: number; y: number } {
    const pos = routePosition(map.route, enemy.progress);
    const file = (enemy.id % 3) - 1;
    const lane = enemy.kind === 'warlord' ? file * 0.16 : file * 0.3 + (hash(enemy.id, 5) - 0.5) * 0.08;
    // The files run across the road, so they turn with it: over the half tile
    // either side of a bend the offset swings from one axis to the other.
    const node = Math.round(enemy.progress);
    const across = (step: number) => {
      const { flip, back } = headingAt(step);
      return flip && !back ? 1 : 0;
    };
    const turn = enemy.progress - node + 0.5;
    const w = across(node - 1) * (1 - turn) + across(node) * turn;
    return { x: pos.x + lane * w, y: pos.y + lane * (1 - w) };
  }

  function marcherPoint(enemy: Enemy): { x: number; y: number } {
    const at = marcherTile(enemy);
    return project(at.x, at.y);
  }

  function drawMarcher(kind: EnemyKind, frame: number, back: boolean, x: number, y: number, look: 'plain' | 'hit' | 'chill', options: DrawOptions) {
    const side = back && kind !== 'sprinter';
    sheet.draw(
      ctx,
      `${kind}-${frame}-${side}-${look}`,
      MARCHER_BOX[kind],
      g => paintMarcher(g, kind, frame / WALK_FRAMES, side),
      x,
      y,
      { outline: 1, tint: look === 'hit' ? 'rgba(255, 255, 255, 0.85)' : look === 'chill' ? 'rgba(70, 180, 255, 0.55)' : undefined },
      options
    );
  }

  function drawEnemy(enemy: Enemy) {
    const p = marcherPoint(enemy);
    const big = enemy.kind === 'warlord';
    const chilled = enemy.slow > 0;
    const { flip, back } = headingAt(Math.floor(enemy.progress));
    const cycle = (enemy.progress * STRIDES[enemy.kind] + hash(enemy.id, 6)) % 1;
    const frame = Math.floor(cycle * WALK_FRAMES);

    const wound = wounds.get(enemy);
    if (!wound) wounds.set(enemy, { hp: enemy.hp, until: 0 });
    else if (enemy.hp < wound.hp) {
      wound.hp = enemy.hp;
      // With a pause between flashes: under a full battery a warlord is hit
      // every few frames, and would otherwise be a white shape for good.
      if (clock > wound.until + 0.22) wound.until = clock + 0.07;
    }

    if (big) {
      ctx.globalAlpha = 0.2 + (calm?.matches ? 0 : 0.08 * Math.sin(clock * 5));
      oval(ctx, p.x, p.y, 21, 10, '#ff3b2f');
      ctx.globalAlpha = 1;
    }
    oval(ctx, p.x + 2, p.y + 0.6, big ? 15 : enemy.kind === 'brute' ? 11 : 8, big ? 6 : 3.4, 'rgba(74, 46, 20, 0.42)');
    if (chilled) oval(ctx, p.x, p.y + 0.8, big ? 16 : 10, big ? 7 : 4.4, 'rgba(196, 240, 255, 0.85)');
    // Out of the portal a marcher takes shape over its first half tile.
    const arrive = Math.min(1, 0.25 + enemy.progress * 1.6);
    drawMarcher(enemy.kind, frame, back, p.x, p.y, wound && wound.until > clock ? 'hit' : chilled ? 'chill' : 'plain', { flip, alpha: arrive });

    if (chilled) {
      // Ice at the feet and a snowflake riding over the head.
      for (const side of [-1, 1]) {
        const ix = p.x + side * (big ? 11 : 6);
        poly(ctx, [ix - 2.4, p.y + 2.4, ix - 0.6 + side, p.y - (big ? 9 : 5), ix + 2.4, p.y + 2], '#dff7ff', '#2583c4', 0.9);
      }
    } else if (enemy.kind === 'sprinter' && !calm?.matches) {
      // Dust at a running hound's heels.
      const behind = flip ? 1 : -1;
      ctx.fillStyle = 'rgba(255, 246, 224, 0.8)';
      for (let n = 0; n < 2; n++) {
        const f = (cycle + n * 0.5) % 1;
        ctx.globalAlpha = (1 - f) * 0.75;
        oval(ctx, p.x + behind * (12 + f * 9), p.y + (back ? 5 : -4) * f, 1.5 + f * 2.4, 1.2 + f * 1.6, '#fff6e0');
      }
      ctx.globalAlpha = 1;
    }
  }

  /** Health bars go over the whole field, so a tower never hides who is hurt. */
  function drawHealth(enemy: Enemy) {
    if (!enemy.alive) return;
    const chilled = enemy.slow > 0;
    if (enemy.hp >= enemy.maxHp && !chilled) return;
    const p = marcherPoint(enemy);
    const top = p.y - MARCHER_HEIGHT[enemy.kind] - 9;
    if (enemy.hp < enemy.maxHp) {
      const frac = Math.max(0, enemy.hp / enemy.maxHp);
      const w = enemy.kind === 'warlord' ? 34 : enemy.kind === 'brute' ? 15 : 12;
      const h = enemy.kind === 'warlord' ? 4 : 2.2;
      ctx.fillStyle = INK;
      ctx.fillRect(p.x - w / 2 - 1, top - 1, w + 2, h + 2);
      ctx.fillStyle = frac > 0.5 ? '#4ade3a' : frac > 0.25 ? '#ffc21f' : '#ff4a3d';
      ctx.fillRect(p.x - w / 2, top, w * frac, h);
    }
    if (chilled) {
      const fy = top - 5.4;
      for (const [width, color] of [[3, '#155a96'], [1.2, '#ffffff']] as const) {
        ctx.beginPath();
        for (let n = 0; n < 3; n++) {
          const a = (n * Math.PI) / 3;
          ctx.moveTo(p.x - Math.cos(a) * 3.2, fy - Math.sin(a) * 3.2);
          ctx.lineTo(p.x + Math.cos(a) * 3.2, fy + Math.sin(a) * 3.2);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }
  }

  function drawFallen(body: Fallen) {
    const f = body.age / FALLEN_LIFE;
    const side = body.flip ? 1 : -1;
    const hop = Math.sin(Math.min(1, f * 1.6) * Math.PI) * 7;
    drawMarcher(body.kind, 2, body.back, body.x + side * f * 9, body.y - hop, f < 0.18 ? 'hit' : 'plain', {
      flip: body.flip,
      rotate: side * Math.min(1, f * 1.8) * 1.45,
      alpha: Math.min(1, (1 - f) * 2.2)
    });
    // The soul of it goes up as a puff, larger for a larger marcher.
    const r = (body.kind === 'warlord' ? 15 : body.kind === 'brute' ? 9 : 6) * (0.5 + f);
    ctx.globalAlpha = (1 - f) * 0.65;
    for (let n = 0; n < 4; n++) {
      const a = n * 1.57 + 0.6;
      oval(ctx, body.x + Math.cos(a) * r, body.y - 5 + Math.sin(a) * r * 0.5 - f * 6, r * 0.45, r * 0.38, '#fffaf0');
    }
    ctx.globalAlpha = 1;
  }

  /** The square of board a tower reaches, filled and edged as one shape. */
  function drawReach(tile: number, range: number, fill: string, edge: string) {
    const tx = tile % GRID_W;
    const ty = Math.floor(tile / GRID_W);
    const x0 = Math.max(0, tx - range);
    const y0 = Math.max(0, ty - range);
    const x1 = Math.min(GRID_W, tx + range + 1);
    const y1 = Math.min(GRID_H, ty + range + 1);
    const pts = [project(x0, y0), project(x1, y0), project(x1, y1), project(x0, y1)].flatMap(p => [p.x, p.y]);
    poly(ctx, pts, fill, 'rgba(30, 24, 60, 0.55)', 4);
    poly(ctx, pts, 'rgba(255, 255, 255, 0)', edge, 2);
  }

  /** What a landing leaves on the ground, under everyone's feet. */
  function drawMark(impact: Impact) {
    const f = impact.age / IMPACT_LIFE;
    ctx.globalAlpha = 1 - f;
    if (impact.kind === 'blast') {
      oval(ctx, impact.x, impact.y, 13, 6.5, 'rgba(84, 54, 34, 0.55)');
      oval(ctx, impact.x, impact.y, 7, 3.5, 'rgba(48, 32, 32, 0.6)');
    } else if (impact.kind === 'frost') {
      oval(ctx, impact.x, impact.y, 11, 5.5, 'rgba(206, 243, 255, 0.85)');
      oval(ctx, impact.x + 2, impact.y + 0.6, 6, 2.8, 'rgba(255, 255, 255, 0.9)');
    } else {
      oval(ctx, impact.x, impact.y, 4.4, 2.2, 'rgba(84, 54, 34, 0.5)');
    }
    ctx.globalAlpha = 1;
  }

  function drawFlash(impact: Impact) {
    const f = impact.age / (impact.kind === 'blast' ? 0.42 : 0.26);
    if (f >= 1) return;
    const { x } = impact;
    const y = impact.y - 7;
    if (impact.kind === 'blast') {
      // A fireball that opens, cools and breaks up into smoke.
      const r = 6 + Math.sqrt(f) * 15;
      ctx.globalAlpha = 1 - f * f;
      for (let n = 0; n < 7; n++) {
        const a = n * 0.9 + impact.x;
        oval(ctx, x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.45 - f * 9, r * 0.42, r * 0.36, f < 0.45 ? '#ff6a1a' : '#6a5f78');
      }
      if (f < 0.7) {
        oval(ctx, x, y - f * 5, r * 0.8, r * 0.62, f < 0.3 ? '#ffb02e' : '#ff7a24');
        oval(ctx, x, y - f * 5, r * 0.5 * (1 - f), r * 0.42 * (1 - f), '#fffbe0');
      }
    } else if (impact.kind === 'frost') {
      ctx.globalAlpha = 1 - f;
      for (let n = 0; n < 6; n++) {
        const a = (n * Math.PI) / 3 + 0.3;
        const r = 4 + f * 11;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r * 0.7;
        poly(ctx, [px + Math.cos(a) * 5, py + Math.sin(a) * 4, px - Math.sin(a) * 1.8, py + Math.cos(a) * 1.8, px - Math.cos(a) * 2, py - Math.sin(a) * 2, px + Math.sin(a) * 1.8, py - Math.cos(a) * 1.8], '#ffffff', '#1f7fc4', 1);
      }
    } else {
      ctx.globalAlpha = 1 - f;
      for (let n = 0; n < 5; n++) {
        const a = n * 1.26 + impact.x;
        const r = 3 + f * 8;
        const ray = [x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, x + Math.cos(a) * r, y + Math.sin(a) * r];
        line(ctx, ray, '#8a4a00', 3);
        line(ctx, ray, '#fff27a', 1.6);
      }
      oval(ctx, x, y, 4 * (1 - f), 4 * (1 - f), '#ffffff');
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Shots are drawn dark first and bright over it: against sunlit grass a pale
   * tracer on its own disappears.
   */
  function drawShot(shot: Shot) {
    const to = project(shot.tx, shot.ty);
    const ty = to.y - 7;
    const alpha = Math.max(0, shot.life / SHOT_LIFE);
    if (shot.kind === 'bolt') {
      const segs = 6;
      const pts = [shot.fx, shot.fy];
      for (let seg = 1; seg < segs; seg++) {
        const t = seg / segs;
        const jitter = (hash(Math.floor(shot.seed), seg) - 0.5) * 13;
        pts.push(shot.fx + (to.x - shot.fx) * t + jitter, shot.fy + (ty - shot.fy) * t + jitter * 0.5);
      }
      pts.push(to.x, ty);
      ctx.globalAlpha = Math.min(1, alpha * 1.6);
      line(ctx, pts, '#6d28d9', 5.4);
      line(ctx, pts, '#ffd21f', 3.2);
      line(ctx, pts, '#ffffff', 1.3);
      const fork = [pts[4], pts[5], pts[4] + (pts[4] - pts[2]) * 0.4 + 7, pts[5] + 7];
      line(ctx, fork, '#6d28d9', 3.2);
      line(ctx, fork, '#ffe564', 1.4);
    } else if (shot.kind === 'frost') {
      ctx.globalAlpha = Math.min(1, alpha * 1.5);
      const beam = [shot.fx, shot.fy, to.x, ty];
      line(ctx, beam, '#1262a8', 6);
      line(ctx, beam, '#5fd2ff', 3.8);
      line(ctx, beam, '#ffffff', 1.5);
      for (const k of [0.2, 0.45, 0.7]) {
        const t = (k + (1 - alpha) * 0.3) % 1;
        const cx = shot.fx + (to.x - shot.fx) * t;
        const cy = shot.fy + (ty - shot.fy) * t;
        poly(ctx, [cx, cy - 4.6, cx + 3, cy, cx, cy + 4.6, cx - 3, cy], '#ffffff', '#1262a8', 1);
      }
    } else {
      // An iron shell on a lobbed arc, with fire and smoke strung out behind.
      const at = (t: number): [number, number] => [
        shot.fx + (to.x - shot.fx) * t,
        shot.fy + (ty - shot.fy) * t - Math.sin(t * Math.PI) * 17
      ];
      const t = 1 - alpha;
      for (let n = 5; n >= 1; n--) {
        const [px, py] = at(Math.max(0, t - n * 0.08));
        ctx.globalAlpha = 0.85 - n * 0.12;
        oval(ctx, px, py, 4.2 - n * 0.3, 4.2 - n * 0.3, n < 3 ? '#ff8a1f' : '#75697f');
      }
      ctx.globalAlpha = 1;
      const [sx, sy] = at(t);
      oval(ctx, sx, sy, 4.6, 4.6, INK);
      oval(ctx, sx - 1.2, sy - 1.4, 1.5, 1.3, '#c8cce0');
    }
    ctx.globalAlpha = 1;
  }

  /**
   * The engine's floaters with an ink edge. Its own `drawFloaters` fills plain
   * text, which the old night board carried and sunlit grass does not.
   */
  function drawFloaters() {
    ctx.lineJoin = 'round';
    for (const f of fx.floaters) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.4));
      ctx.font = `bold ${f.size + 3}px monospace`;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawBanner() {
    const a = Math.min(1, bannerTimer / 0.4) * Math.min(1, (1.8 - bannerTimer) / 0.25 + 0.2);
    const text = bannerText.toUpperCase();
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.font = 'bold 22px monospace';
    const half = Math.max(90, ctx.measureText(text).width / 2 + 20);
    const x = CANVAS_W / 2;
    const y = VIEW.originY - 32;
    for (const side of [-1, 1]) {
      poly(ctx, [x + side * (half - 10), y - 10, x + side * (half + 22), y - 10, x + side * (half + 12), y + 6, x + side * (half + 22), y + 22, x + side * (half - 10), y + 22], '#9f1239', INK, 2);
    }
    poly(ctx, [x - half, y - 18, x + half, y - 18, x + half, y + 17, x - half, y + 17], '#e11d48', INK, 2);
    line(ctx, [x - half + 4, y - 14, x + half - 4, y - 14], '#ffd34a', 1.6);
    line(ctx, [x - half + 4, y + 13, x + half - 4, y + 13], '#ffd34a', 1.6);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, x, y + 1);
    ctx.restore();
  }

  function render() {
    // Decoration keeps its own time, so a visitor who asked for less motion
    // gets a still valley while the march itself plays on.
    const t = calm?.matches ? 4 : clock;
    ground.draw(ctx);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let n = 0; n < 4; n++) {
      const x = ((n * 230 + t * (3 + n)) % (CANVAS_W + 120)) - 60;
      sheet.draw(ctx, `cloud-${n}`, CLOUD_BOX, g => paintCloud(g, n * 9 + 2), x, 21 + (n % 2) * 13);
    }
    drawValleyLife(ctx, t);

    for (const impact of impacts) drawMark(impact);

    // Range preview under everything that moves.
    const affordable = selectedTool !== null && eco.money >= TOWERS[selectedTool].cost;
    const canBuild = selectedTool !== null && hoverTile >= 0 && map.buildable[hoverTile] && !towerAt(hoverTile);
    if (selectedTower) {
      drawReach(selectedTower.tile, towerRange(selectedTower), 'rgba(56, 160, 255, 0.24)', '#e6f6ff');
    } else if (selectedTool && canBuild) {
      drawReach(hoverTile, TOWERS[selectedTool].range, 'rgba(255, 255, 255, 0.26)', '#fff3b0');
    }

    // Marchers interleave with everything tall by diagonal so towers, trees
    // and the keep occlude the march correctly (Syndicate's trick).
    const diagonals = GRID_W + GRID_H - 1;
    const enemiesByDiag: Enemy[][] = Array.from({ length: diagonals }, () => []);
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      // By depth on screen, in step with the tiles: a tile's centre is at its diagonal + 1.
      const pos = marcherTile(enemy);
      const d = Math.min(diagonals - 1, Math.max(0, Math.floor(pos.x + pos.y - 1)));
      enemiesByDiag[d].push(enemy);
    }
    const drawMarch = (diag: number) => {
      for (const body of fallen) if (body.diag === diag) drawFallen(body);
      // Nearest last, now that they walk abreast.
      enemiesByDiag[diag].sort((a, b) => marcherPoint(a).y - marcherPoint(b).y).forEach(drawEnemy);
    };
    let lastDiag = -1;
    forEachTileBackToFront(GRID_W, GRID_H, (x, y, i, diag) => {
      if (diag !== lastDiag) {
        if (lastDiag >= 0) drawMarch(lastDiag);
        lastDiag = diag;
      }
      if (i === map.spawn) drawPortal(x, y, t);
      if (i === map.goal) drawKeep(x, y, t);
      const deco = scenery.get(i);
      if (deco) {
        const c = project(x + 0.5, y + 0.5);
        sheet.draw(ctx, `scenery-${i}`, SCENERY_BOX, g => paintScenery(g, deco, i), c.x, c.y);
      }
      const tower = towerAt(i);
      if (selectedTower && selectedTower.tile === i) {
        strokeTile(ctx, VIEW, x, y, INK, 5);
        strokeTile(ctx, VIEW, x, y, '#ffffff', 2.4);
      }
      if (i === hoverTile && (phase === 'build' || phase === 'wave') && !(tower && tower === selectedTower)) {
        const ok = canBuild && affordable;
        fillTile(ctx, VIEW, x, y, tower ? 'rgba(255, 255, 255, 0.35)' : ok ? 'rgba(40, 210, 90, 0.5)' : 'rgba(255, 60, 50, 0.45)');
        strokeTile(ctx, VIEW, x, y, INK, 4);
        strokeTile(ctx, VIEW, x, y, tower ? '#ffffff' : ok ? '#c8ffb0' : '#ffd0c8', 2);
        if (canBuild && selectedTool) {
          // The tower itself, not a stand-in block, so a kind is chosen by eye.
          const kind = selectedTool;
          const c = project(x + 0.5, y + 0.5);
          sheet.draw(ctx, `tower-${kind}-1`, TOWER_BOX, g => paintTower(g, kind, 1), c.x, c.y, { outline: 1 }, { alpha: affordable ? 0.72 : 0.35 });
          if (kind === 'blast') {
            ctx.globalAlpha = affordable ? 0.72 : 0.35;
            drawCannon(ctx, c.x, c.y, 1, -0.4, 0);
            ctx.globalAlpha = 1;
          }
        }
      }
      if (tower) drawTower(tower, x, y);
    });
    if (lastDiag >= 0) drawMarch(lastDiag);

    // A warlord's bar is the one that matters in a crowd, so it goes last.
    for (const enemy of enemies) if (enemy.kind !== 'warlord') drawHealth(enemy);
    for (const enemy of enemies) if (enemy.kind === 'warlord') drawHealth(enemy);

    for (const ring of rings) {
      const f = Math.max(0, ring.life / 0.3);
      ctx.globalAlpha = f;
      for (const [width, color] of [[4.4, '#7a1d0c'], [2.2, '#ffd34a']] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.ellipse(ring.x, ring.y, ring.r, ring.r * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    for (const impact of impacts) drawFlash(impact);
    for (const shot of shots) drawShot(shot);

    fx.drawParticles(ctx);
    drawFloaters();
    if (bannerTimer > 0) drawBanner();
    ctx.lineCap = 'butt';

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
    raisedAt.set(tile, clock);
    const x = (tile % GRID_W) + 0.5;
    const y = Math.floor(tile / GRID_W) + 0.5;
    addFloater(x, y, `-${def.cost}`, '#fca5a5');
    // Construction dust as the tower lands.
    const c = project(x, y);
    spawnBurst(c.x, c.y - 4, 8, '#e8d3a4', { speed: 45, life: 0.4, size: 1.6 });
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
    raisedAt.set(selectedTower.tile, clock);
    const x = (selectedTower.tile % GRID_W) + 0.5;
    const y = Math.floor(selectedTower.tile / GRID_W) + 0.5;
    addFloater(x, y, `-${cost}`, '#fca5a5');
    const c = project(x, y);
    spawnBurst(c.x, c.y - muzzleHeight(selectedTower.kind, selectedTower.level), 8, TOWER_COLORS[selectedTower.kind], {
      speed: 40,
      life: 0.45,
      size: 1.8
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
