/**
 * Critter Rescue — a pocket Lemmings.
 *
 * Pure rules live in bitmap.ts (per-pixel terrain), critter.ts (the FSM and the
 * five skills), levels.ts (vector level authoring), and score.ts (run points,
 * combos, and end-of-level bonuses); this module owns the canvas, the DOM
 * wiring, and the simulation loop. It runs on the shared fixed-timestep engine
 * loop because critter movement is per-tick. Level progress persists through
 * its own storage key (see progress.ts) while the shared scoreboard keeps the
 * top-10 run scores.
 *
 * It expects the markup defined in src/pages/[lang]/fun/lemmings.astro.
 */
import {
  createGameLoop,
  initScoreboard,
  setupHiDpiCanvas,
  createGameAudio,
  wireSoundToggles,
  mountCabinet,
  type GameAudio
} from '../engine';
import { ACT_MUSIC } from './music';
import { TerrainBitmap } from './bitmap';
import { loadAct, loadShared, PX, type SharedArt } from './art';
import { createTerrainArt } from './terrainArt';
import { createScene, WORLDS } from './scene';
import { airborne, createArrow, createCrowd, drawBadge, drawFuse, type Pose } from './critterArt';
import {
  createCritter,
  assignSkill,
  stepCritter,
  isActive,
  CRITTER_H,
  type Critter,
  type CritterWorld,
  type Skill
} from './critter';
import {
  buildLevel,
  atExit,
  levelHatches,
  levelStock,
  LEVELS,
  LEVEL_W,
  LEVEL_H,
  EXIT_H,
  actOf
} from './levels';
import { createStallWatch, levelEnding } from './stall';
import { levelSelectItems, loadClearedLevels, saveClearedLevels } from './progress';
import { exitArrowAngle, rescueProgress } from './hud';
import { newCombo, comboOnRescue, rescuePoints, levelBonuses } from './score';

const SKILL_ORDER: Skill[] = ['blocker', 'digger', 'basher', 'builder', 'floater', 'bomber'];
const PICK_RADIUS = 12; // px (level space) a tap may miss a critter by
const NUKE_INTERVAL = 4; // ticks between successive detonations during a nuke
/** Every level is counted in, three, two, one: time to read the field and pick up a skill. */
const COUNT_FROM = 3;
const COUNT_TICKS = 60;
/** How long the word that starts it hangs in the air. */
const GO_TICKS = 40;
// A timed level's last ten seconds: its clock flashes red and the music turns
// to the act's danger variant.
const CLOCK_URGENT_TICKS = 600;

// Deliberately NOT engine/effects: these debris motes fade on a life*2 ramp
// and shrink as they die, which the shared module's life/maxLife alpha and
// fixed sizes can't express at this tiny scale.
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

/**
 * A floating score readout ("+125 ×3") that drifts up from a rescue.
 * Also deliberately local: outlined for contrast on a bright sky, decays at 0.8× time, and clamps to the level edges at
 * spawn — none of which the shared floater model carries.
 */
interface TextPop {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

/**
 * A picture left behind by something that happened: a blast, a critter gone
 * home, a critter lost. Purely for show, and stepped with the particles.
 */
interface Moment {
  kind: 'blast' | 'home' | 'lost';
  x: number;
  y: number;
  dir: 1 | -1;
  id: number;
  t: number;
}
const MOMENT_TICKS = { blast: 40, home: 22, lost: 60 };

/** The game's answer to a tap, for show alone: on the critter that took the skill or would not, or where nobody was. */
interface Reply {
  kind: 'took' | 'refused' | 'missed';
  x: number;
  y: number;
  /** The critter it is about, which it stays with as it walks on. */
  who: Critter | null;
  t: number;
}
const REPLY_TICKS = 26;
const REPLY_COLOR = { took: '#4ade80', refused: '#f43f5e', missed: '#e5e7eb' };

/** How long the nuke waits for the second press, in ticks. */
const NUKE_ASK_TICKS = 150;

/** A critter that is in no level, for the pictures that only need a pose. */
const IDLE: Pose = { id: 0, x: 0, y: 0, dir: 1, state: 'walker', floater: false, fallDist: 0, fuse: -1 };

export function initLemmingsGame(): void {
  const mounted = mountCabinet('lemmings-root');
  if (!mounted) return;
  const { root, canvas, ctx, el } = mounted;
  const startOverlay = el('start-overlay');
  const resultOverlay = el('result-overlay');
  const levelSelectOverlay = el('level-select-overlay');
  const levelGrid = el('level-grid');
  const startBtn = el('start-btn') as HTMLButtonElement;
  const levelSelectBtn = el('level-select-btn') as HTMLButtonElement;
  const levelBackBtn = el('level-back-btn') as HTMLButtonElement;
  const nextBtn = el('next-btn') as HTMLButtonElement;
  const retryBtn = el('retry-btn') as HTMLButtonElement;
  const endRunBtn = el('end-run-btn') as HTMLButtonElement;
  const nukeBtn = el('nuke-btn') as HTMLButtonElement;
  const spawnSlider = el('spawn-slider') as HTMLInputElement;
  const resultEmoji = el('result-emoji');
  const resultTitle = el('result-title');
  const resultDesc = el('result-desc');
  const savedCount = el('saved-count');
  const neededCount = el('needed-count');
  const outCount = el('out-count');
  const runScoreEl = el('run-score');
  const resultScoreVal = el('result-score-val');
  const bonusTimeRow = el('bonus-time-row');
  const bonusTimeVal = el('bonus-time-val');
  const bonusPerfectRow = el('bonus-perfect-row');
  const bonusPerfectVal = el('bonus-perfect-val');
  const bonusQuotaRow = el('bonus-quota-row');
  const bonusQuotaVal = el('bonus-quota-val');
  const progressBar = document.getElementById('progress-bar');
  const progressFill = document.getElementById('progress-fill');
  const levelNum = el('level-num');
  const bestLevel = el('best-level');
  const bestScoreEl = el('best-score');
  const levelHint = el('level-hint');
  const stuckHint = el('stuck-hint');
  const skillButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.skill-btn'));
  const skillBar = root.querySelector<HTMLElement>('.skill-bar');
  const nukeText = nukeBtn.textContent;
  const nukeLabel = nukeBtn.getAttribute('aria-label') ?? '';

  const strings = {
    complete: root.dataset.tComplete || 'Level Complete!',
    failed: root.dataset.tFailed || 'Not Enough Rescued',
    timeUp: root.dataset.tTimeUp || 'Time Up!',
    victory: root.dataset.tVictory || 'Every Critter Home!',
    completeDesc: root.dataset.tCompleteDesc || 'You rescued {n} of {m}!',
    failedDesc: root.dataset.tFailedDesc || 'Only {n} of {m} made it. Try again!',
    victoryDesc: root.dataset.tVictoryDesc || 'You cleared every level!',
    level: root.dataset.tLevel || 'Level',
    locked: root.dataset.tLocked || 'Locked',
    go: root.dataset.tGo || 'Go!',
    nukeSure: root.dataset.tNukeSure || 'Sure?'
  };
  const fill = (tpl: string, n: number, m: number) =>
    tpl.replace('{n}', n.toString()).replace('{m}', m.toString());
  // Per-level hints the page resolved into `data-t-hint<index>` attributes
  // (e.g. `data-t-hint6` → `dataset.tHint6`); blank for levels without one.
  const hintFor = (index: number): string => root.dataset[`tHint${index}`] ?? '';

  // The world behind and the ground itself are baked layers (see scene.ts and
  // terrainArt.ts); the terrain repaints only round what changed.
  const scene = createScene();
  const terrain = createTerrainArt();
  const crowd = createCrowd();
  const arrow = createArrow();
  const hiDpi = setupHiDpiCanvas(canvas, ctx, LEVEL_W, LEVEL_H, { ratio: PX, onApply: scene.rebuild });
  let terrainVersion = -1;
  let shared: SharedArt | null = null;

  /**
   * Fetches an act's pictures, and puts them up if play is still in that act.
   * A picture that never comes leaves the plain colours: nothing waits for it.
   */
  function dressAct(act: number, show = true) {
    loadAct(act).then(
      art => {
        if (!show || actOf(levelIndex) !== act) return;
        scene.dress(null, art);
        terrain.dress(null, art);
        terrainVersion = -1;
      },
      () => {}
    );
  }

  // Two clocks, both stepped by the fixed-timestep loop: one for what the
  // critters are doing, and one for scenery, which stands still for a visitor
  // who has asked for reduced motion.
  let clock = 0;
  let sceneClock = 0;
  const calm = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  const board = initScoreboard(document.getElementById('highscores'));

  // Each act has its own score and its own audio instance: the engine takes
  // one score per createGameAudio, and the acts differ in tempo, key, lead
  // wave, stingers and danger variant, which a form's scenes share. Only
  // the act in force exists, replaced when play crosses into another act
  // (see playActMusic); the mute preferences are global storage, which each
  // new instance reads when it is made.
  let musicAct = 0;
  let music = createGameAudio(ACT_MUSIC[musicAct]);
  // Everything below, the header toggles included, talks to this forwarder,
  // so it always reaches the act that is playing rather than the first one.
  const audio = new Proxy({} as GameAudio, {
    get: (_target, key) => {
      const member = music[key as keyof GameAudio];
      return typeof member === 'function' ? member.bind(music) : member;
    }
  });
  wireSoundToggles(audio);

  // --- Mutable game state ---
  let levelIndex = 0;
  let def = LEVELS[0];
  let bmp = new TerrainBitmap(LEVEL_W, LEVEL_H);
  let critters: Critter[] = [];
  let particles: Particle[] = [];
  let textPops: TextPop[] = [];
  let moments: Moment[] = [];
  let replies: Reply[] = [];
  let debris = WORLDS[0].debris;
  let stock: Record<Skill, number> = blankStock();
  let selected: Skill | null = null;
  let spawned = 0;
  let saved = 0;
  // Critters the level killed, and the ids of the two deaths the *player*
  // chose (a bomber's fuse, the Nuke's chain) so they are not counted as such.
  let lost = 0;
  const deliberate = new Set<number>();
  let spawnTimer = 0;
  let nextId = 1;
  let phase: 'title' | 'ready' | 'playing' | 'result' = 'title';
  /** Ticks left of the count that opens a level, during which nothing else moves. */
  let countIn = 0;
  let nuking = false;
  /** Ticks left in which a second press sets the nuke off. */
  let nukeAsks = 0;
  let nukeTimer = 0;
  // Points accumulate across the levels of one run (a run ends on a failed
  // quota, the final victory, or the player calling it a day from a mid-run
  // clear); combo/tick state is per-level.
  let runScore = 0;
  // Set when the player ends a run themselves, so the button that would have
  // carried them to the next level starts a fresh run instead.
  let runEnded = false;
  let combo = newCombo();
  let levelTicks = 0;
  // Watches the field for a standstill. It ends nothing: it raises the "you look
  // stuck" hint, and it says which tick the level is billed for (see stall.ts).
  const stall = createStallWatch();
  // The tick the field last changed before the player conceded, captured when
  // they hit Nuke — the chain that follows keeps the field moving, so by the
  // time it resolves the watcher can no longer tell where the waiting ended.
  let concededAt: number | null = null;
  // Progress lives in its own key; older installs stored it as the table's
  // "score", which loadClearedLevels migrates on first read.
  let cleared = loadClearedLevels(board.best(), LEVELS.length);

  bestLevel.textContent = cleared.toString();
  // The persisted personal best was banked but never shown (#267). It is read
  // rather than armed: this cabinet still does not call beginRun, so nothing
  // here arms the mid-run record toast.
  bestScoreEl.textContent = board.best().toString();

  function blankStock(): Record<Skill, number> {
    return { blocker: 0, digger: 0, basher: 0, builder: 0, floater: 0, bomber: 0 };
  }

  function spawnInterval(): number {
    // Slider 1 (trickle) … 10 (flood) → ticks between spawns.
    const rate = parseInt(spawnSlider.value, 10) || 5;
    return (11 - rate) * 8;
  }

  // The world the FSM sees: terrain edits plus where blockers stand. The
  // edit calls double as juice hooks — every dig/bash kicks up the
  // act's own debris and every tread laid puffs golden sawdust, so the terrain visibly
  // reacts without the FSM knowing particles exist.
  const world: CritterWorld = {
    width: LEVEL_W,
    height: LEVEL_H,
    solid: (x, y) => bmp.solid(x, y),
    erodible: (x, y) => bmp.erodible(x, y),
    eraseRect: (x, y, w, h) => {
      bmp.eraseRect(x, y, w, h);
      spawnParticles(x + w / 2, y + h / 2, debris[bmp.version % 2], 3);
    },
    buildRow: (x, y, w) => {
      bmp.buildRow(x, y, w);
      spawnParticles(x + w / 2, y, '#fbbf24', 2);
    },
    blockerAt: (x, y) =>
      critters.some(
        c => c.state === 'blocker' && Math.abs(x - c.x) <= 2 && y <= c.y && y >= c.y - (CRITTER_H - 1)
      )
  };

  function loadLevel(index: number) {
    levelIndex = index;
    def = LEVELS[index];
    bmp = buildLevel(def);
    const act = actOf(index);
    debris = WORLDS[act].debris;
    scene.load(index, bmp.data);
    terrain.load(index, act, bmp.data, scene.plants);
    terrainVersion = bmp.version;
    dressAct(act);
    critters = [];
    particles = [];
    textPops = [];
    moments = [];
    replies = [];
    askNuke(0);
    saved = 0;
    lost = 0;
    deliberate.clear();
    spawned = 0;
    spawnTimer = 0;
    nuking = false;
    combo = newCombo();
    levelTicks = 0;
    stall.reset();
    concededAt = null;
    setStuckHint(false);
    // The bomber (pick-one blast) is the single-critter counterpart to the
    // always-available nuke, so every level grants a small reserve rather than
    // authoring it into each hand-tuned stock — `levelStock` deals that hand,
    // and the playthrough harness deals itself the same one.
    stock = levelStock(def);
    selected = SKILL_ORDER.find(s => stock[s] > 0) ?? null;
    levelNum.textContent = (index + 1).toString();
    neededCount.textContent = def.needed.toString();
    // Trickier levels carry a one-line hint, resolved into a data attribute on
    // the root by the page; show it under the field, hide it otherwise.
    const hint = hintFor(index);
    levelHint.textContent = hint;
    levelHint.hidden = !hint;
    syncHud();
    syncToolbar();
  }

  /**
   * Raises or withdraws the standstill notice.
   *
   * The wording is written into the element and cleared out of it again, rather
   * than sitting there permanently behind a `hidden` attribute that comes and
   * goes. `role="status"` makes this a live region, and assistive technology
   * announces a change to a region's *contents*; an element whose text never
   * changes is not a change, so a hint driven by `hidden` alone could go up on
   * screen and never be spoken. The locale's own string still comes from
   * `useTranslations` at build time, parked in `data-hint` until it is needed,
   * and the page hides the element while it is empty.
   *
   * The equality guard matters as much as the write: `update` calls this on
   * every one of the sixty ticks a second, and rewriting the same sentence
   * would re-announce it each time.
   */
  function setStuckHint(on: boolean) {
    const text = on ? (stuckHint.dataset.hint ?? '') : '';
    if (stuckHint.textContent !== text) stuckHint.textContent = text;
  }

  function syncHud() {
    savedCount.textContent = saved.toString();
    outCount.textContent = critters.filter(isActive).length.toString();
    runScoreEl.textContent = runScore.toString();
    bestLevel.textContent = cleared.toString();
    const progress = rescueProgress(saved, def.needed);
    if (progressFill) progressFill.style.width = `${(progress * 100).toFixed(1)}%`;
    if (progressBar) {
      // Keep the ARIA range valid: the max is at least 1 (quota-free levels read
      // as a filled bar) and valuenow never exceeds it when the crowd over-delivers.
      const goal = Math.max(1, def.needed);
      progressBar.setAttribute('aria-valuemax', goal.toString());
      progressBar.setAttribute('aria-valuenow', Math.min(Math.max(saved, 0), goal).toString());
      progressBar.classList.toggle('is-complete', saved >= def.needed);
    }
  }

  function syncToolbar() {
    // Left on, it would glow again each time the buttons come back to life.
    skillBar?.classList.remove('is-asking');
    for (const btn of skillButtons) {
      const skill = btn.dataset.skill as Skill;
      const count = stock[skill] ?? 0;
      const countEl = btn.querySelector('.skill-count');
      if (countEl) countEl.textContent = count.toString();
      btn.disabled = count <= 0 || (phase !== 'playing' && phase !== 'ready');
      btn.classList.toggle('active', selected === skill && count > 0);
    }
  }

  function selectSkill(skill: Skill) {
    if ((stock[skill] ?? 0) <= 0) return;
    selected = skill;
    syncToolbar();
  }

  function spawnTextPop(x: number, y: number, text: string, color: string) {
    // Keep the readout on screen when the rescue happens near an edge.
    textPops.push({
      x: Math.max(24, Math.min(LEVEL_W - 24, x)),
      y: Math.max(10, y),
      text,
      color,
      life: 1
    });
  }

  function spawnParticles(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 20 + Math.random() * 60;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 20,
        life: 0.4 + Math.random() * 0.4,
        color
      });
    }
  }

  function leaveMoment(kind: Moment['kind'], c: Critter) {
    moments.push({ kind, x: c.x, y: c.y, dir: c.dir, id: c.id, t: 0 });
  }

  function applySkillAt(px: number, py: number) {
    if (phase !== 'playing') return;
    if (!selected || (stock[selected] ?? 0) <= 0) {
      // Nothing in hand: point at the bar, as long as there is something to pick up.
      if (skillBar && SKILL_ORDER.some(s => stock[s] > 0)) {
        skillBar.classList.remove('is-asking');
        void skillBar.offsetWidth;
        skillBar.classList.add('is-asking');
      }
      return;
    }
    let best: Critter | null = null;
    let bestDist = PICK_RADIUS;
    for (const c of critters) {
      if (!isActive(c)) continue;
      // Measure to the critter's body centre.
      const dist = Math.hypot(c.x - px, c.y - CRITTER_H / 2 - py);
      if (dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }
    const took = best !== null && assignSkill(best, selected);
    replies.push({ kind: took ? 'took' : best ? 'refused' : 'missed', x: px, y: py, who: best, t: 0 });
    if (took) {
      stock[selected] -= 1;
      audio.playSfx('blip');
      // The last one leaves the hand empty: another skill picked up for the
      // player turned the next tap into a wall nobody had asked for.
      if (stock[selected] <= 0) selected = null;
      syncToolbar();
    } else if (best) {
      audio.playSfx('hit');
    }
  }

  /**
   * The player's way out, and the only one: a level whose crowd can no longer
   * reach the exit is never ended for them (see stall.ts), so this button is
   * what makes such a level escapable. It clears the field, which resolves the
   * level through its ordinary `settled` ending a few ticks later.
   *
   * Conceding also freezes what the level is billed for at the tick the field
   * last moved, so a player who wins the quota, watches a straggler pace a
   * pocket, and then nukes to move on is not charged for the wait.
   */
  function startNuke() {
    if (phase !== 'playing' || nuking) return;
    askNuke(0);
    nuking = true;
    nukeTimer = 0;
    concededAt = levelTicks - stall.idleTicks;
    setStuckHint(false);
    spawned = def.spawnCount; // no more critters emerge
    audio.playSfx('explosion');
  }

  /** Has the nuke's button ask for a second press for so many ticks, or at 0 take the question back. */
  function askNuke(ticks: number) {
    const asking = ticks > 0;
    if (asking !== nukeAsks > 0) {
      nukeBtn.textContent = asking ? `💥 ${strings.nukeSure}` : nukeText;
      nukeBtn.setAttribute('aria-label', asking ? `${strings.nukeSure} ${nukeLabel}` : nukeLabel);
      nukeBtn.classList.toggle('is-asking', asking);
    }
    nukeAsks = ticks;
  }

  /**
   * One stray tap on the nuke ended the run, so it asks first. Not when the
   * press costs nothing or was invited: the quota is home, or the notice about
   * the standstill has just named this very button.
   */
  function pressNuke() {
    if (phase !== 'playing' || nuking) return;
    if (nukeAsks > 0 || stall.stuck || saved >= def.needed) startNuke();
    else askNuke(NUKE_ASK_TICKS);
  }

  /**
   * Blows a single critter up: a real crater out of the terrain (the bitmap's
   * eraseCircle exists for exactly this) plus a two-tone fireball so the blast
   * reads as an explosion, not a fizzle. Shared by the mass nuke's chain and a
   * bomber's fuse — the pick-one and kill-all paths detonate identically.
   */
  function detonate(c: Critter) {
    deliberate.add(c.id);
    c.alive = false;
    c.state = 'splatted';
    bmp.eraseCircle(c.x, Math.round(c.y - CRITTER_H / 2), 8);
    leaveMoment('blast', c);
    spawnParticles(c.x, c.y - CRITTER_H / 2, '#f97316', 14);
    spawnParticles(c.x, c.y - CRITTER_H / 2, '#fde047', 8);
    audio.playSfx('hit');
  }

  /** Reveals a bonus row on the result overlay, or hides it for a zero bonus. */
  function setBonusRow(row: HTMLElement, val: HTMLElement, points: number) {
    row.hidden = points <= 0;
    val.textContent = `+${points}`;
  }

  /**
   * Ends the level. `endedBy` is the caller's verdict on *why* it ended (the
   * level's authored clock, rather than the crowd resolving) — finishLevel never
   * re-derives it from tick state, so a quota failure that merely coincides with
   * the final tick is not mislabelled as a timeout.
   *
   * Billing, per ending. Both of the endings the *level* reaches are scored on
   * the ticks that genuinely elapsed: a crowd that resolves itself is billed for
   * the run it took, and an authored clock running out is billed for the whole
   * clock — which is what a countdown the player watched expiring has to cost,
   * and pays no speed bonus on a level whose par the clock outlasts. Only the
   * one ending the *player* reaches is scored anywhere else: conceding freezes
   * the bill at the tick the field last moved, so the standstill the game itself
   * asked them to sit through before offering the Nuke button is not charged for.
   */
  function finishLevel(endedBy: 'clock' | null = null) {
    if (phase === 'result') return;
    phase = 'result';
    askNuke(0);
    const atTick = concededAt ?? levelTicks;
    setStuckHint(false);
    syncToolbar();
    const won = saved >= def.needed;
    const last = levelIndex === LEVELS.length - 1;
    const bonuses = levelBonuses({
      saved,
      needed: def.needed,
      lost,
      ticks: atTick,
      par: def.par
    });
    runScore += bonuses.total;
    setBonusRow(bonusTimeRow, bonusTimeVal, bonuses.time);
    setBonusRow(bonusPerfectRow, bonusPerfectVal, bonuses.perfect);
    setBonusRow(bonusQuotaRow, bonusQuotaVal, bonuses.overQuota);
    resultScoreVal.textContent = runScore.toString();
    // The readout in the header stops with the level, so it is given the bonuses here.
    runScoreEl.textContent = runScore.toString();
    if (won) {
      cleared = Math.max(cleared, levelIndex + 1);
      saveClearedLevels(cleared);
      bestLevel.textContent = cleared.toString();
      // Keep the run's points safe even if the tab closes mid-run. This
      // cabinet never calls beginRun, so the record celebration is never armed
      // and banking here cannot fire a mid-run record toast.
      bestScoreEl.textContent = board.bank(runScore).best.toString();
    }
    const victory = won && last;
    // One outcome chain sets both faces of the result, so emoji and title can
    // never drift apart. A quota missed on the clock gets its own framing —
    // the player should speed up, not rescue differently.
    let emoji = '💔';
    let title = strings.failed;
    if (victory) {
      emoji = '🏆';
      title = strings.victory;
    } else if (won) {
      emoji = '🎉';
      title = strings.complete;
    } else if (endedBy === 'clock') {
      emoji = '⏰';
      title = strings.timeUp;
    }
    resultEmoji.textContent = emoji;
    resultTitle.textContent = title;
    // Describe the rescue out of the total crowd (the goal is on the HUD), so
    // an over-quota clear never reads oddly as "8 of 4".
    resultDesc.textContent = won
      ? victory
        ? strings.victoryDesc
        : fill(strings.completeDesc, saved, def.spawnCount)
      : fill(strings.failedDesc, saved, def.spawnCount);
    nextBtn.style.display = won ? 'inline-block' : 'none';
    nextBtn.textContent = victory
      ? nextBtn.dataset.playAgain || 'Play Again'
      : nextBtn.dataset.nextLevel || 'Next Level';
    retryBtn.style.display = won ? 'none' : 'inline-block';
    // Offered on exactly the screen that leaves the run open, so the player
    // always has a door to the shared board that is not "fail the next level".
    endRunBtn.style.display = won && !victory ? 'inline-block' : 'none';
    resultOverlay.style.display = 'flex';
    if (won) audio.playSfx('score');
    audio.setDanger(false);
    // A mid-run clear lands its stinger over the running score, which carries
    // on into the next level. A run's end closes the music on its own phrase
    // (see music.ts); with the music muted it cannot play, and the game falls
    // back to the effect and a plain stop, so the next run still opens on its
    // intro. The victory's effect is the `score` above.
    const clearedStinger = bonuses.perfect > 0 ? 'perfect' : 'cleared';
    if (victory) {
      if (!audio.playEnding('victory')) audio.stop();
    } else if (won) {
      audio.playStinger(clearedStinger);
    } else if (!audio.playEnding('over')) {
      audio.playSfx('gameover');
      audio.stop();
    }
    // A run ends on the final victory or a failed quota; either way the run's
    // points face the table. Mid-run level clears keep the board out of the way.
    if (victory || !won) board.show(runScore);
    else board.hide();
  }

  /** One tick of the count: a blip on each number, and the level runs from the end of the last. */
  function stepCount() {
    if (countIn % COUNT_TICKS === 0) audio.playSfx('blip');
    countIn--;
    if (countIn <= 0) phase = 'playing';
  }

  function update() {
    if (phase === 'ready') return stepCount();
    if (phase !== 'playing') return;
    levelTicks++;
    if (nukeAsks > 0) askNuke(nukeAsks - 1);
    if (def.timeLimit !== undefined) audio.setDanger(def.timeLimit - levelTicks <= CLOCK_URGENT_TICKS);

    if (nuking) {
      nukeTimer++;
      if (nukeTimer >= NUKE_INTERVAL) {
        nukeTimer = 0;
        const victim = critters.find(isActive);
        if (victim) detonate(victim);
      }
    } else if (spawned < def.spawnCount) {
      spawnTimer--;
      if (spawnTimer <= 0) {
        // With a second hatch present, spawns alternate between the two.
        const hatches = levelHatches(def);
        const h = hatches[spawned % hatches.length];
        critters.push(createCritter(nextId++, h.x, h.y, h.dir));
        spawned++;
        spawnTimer = spawnInterval();
      }
    }

    for (const c of critters) {
      if (!isActive(c)) continue;
      // A lit bomber fuse ticks down whatever the critter is doing (walking,
      // blocking, mid-fall); at zero it detonates in place — the pick-one
      // counterpart to the mass nuke.
      if (c.fuse >= 0) {
        c.fuse--;
        if (c.fuse <= 0) {
          detonate(c);
          continue;
        }
      }
      const wasAlive = c.alive;
      const wasFalling = c.state === 'faller';
      const fell = c.fallDist;
      stepCritter(c, world);
      // A survivable landing after a real drop kicks up a puff of dust.
      if (wasFalling && c.state === 'walker' && fell > 12) {
        spawnParticles(c.x, c.y, debris[0], Math.min(8, 3 + fell / 20));
      }
      // A lit fuse is a commitment: a critter counting down can't be rescued
      // at the door, so lighting a bomber never quietly banks a rescue instead
      // of a blast. It walks on and detonates on schedule.
      if (isActive(c) && c.fuse < 0 && atExit(c, def)) {
        c.state = 'exited';
        c.alive = false;
        saved++;
        combo = comboOnRescue(combo, levelTicks);
        const gained = rescuePoints(combo.streak);
        runScore += gained;
        spawnTextPop(
          c.x,
          c.y - CRITTER_H - 6,
          combo.streak > 1 ? `+${gained} ×${combo.streak}` : `+${gained}`,
          combo.streak > 1 ? '#ffe45c' : '#ffffff'
        );
        leaveMoment('home', c);
        spawnParticles(c.x, c.y - CRITTER_H / 2, '#ffe45c', combo.streak > 1 ? 14 : 8);
        audio.playSfx('rescue');
      } else if (wasAlive && c.state === 'splatted') {
        if (!deliberate.has(c.id)) lost++;
        leaveMoment('lost', c);
        spawnParticles(c.x, c.y - CRITTER_H / 2, '#f07bd6', 6);
      }
    }

    // Retire fully-resolved critters (keep exited/splatted a moment via particles).
    critters = critters.filter(c => isActive(c));
    syncHud();

    // Whether the level is over is decided in one pure place (stall.ts), which
    // the headless playthrough harness calls too — the loop and the harness
    // agreeing on when a level ends is the whole point of the helper, since a
    // harness that ends levels on its own terms once certified twenty-five
    // levels the browser would happily hang on.
    stall.observe({
      critters,
      saved,
      spawned,
      terrainVersion: bmp.version,
      stock: SKILL_ORDER.reduce((n, s) => n + stock[s], 0)
    });
    // A frozen field ends nothing. It offers the player the way out instead: a
    // line of text naming the Nuke button, which appears once the field has
    // gone nowhere for a while and withdraws itself the moment anything moves
    // again. Guessing wrong here costs that sentence and nothing else, which is
    // the whole reason the hint replaced the automatic ending it used to drive.
    setStuckHint(stall.stuck && !nuking);
    const ending = levelEnding({
      allOut: spawned >= def.spawnCount,
      onlyBlockersLeft: critters.every(c => c.state === 'blocker'),
      ticks: levelTicks,
      timeLimit: def.timeLimit,
      conceded: nuking
    });
    if (ending === 'settled') finishLevel();
    else if (ending === 'clock') finishLevel('clock');
  }

  // --- Rendering ---

  /**
   * A small destination arrow floating above a critter, pointing toward the
   * exit door so players can read where each one is headed. The heading comes
   * from the pure `exitArrowAngle` (measured from the critter's body centre to
   * the door's centre); this only paints it.
   */
  function drawExitArrow(c: Critter) {
    const angle = exitArrowAngle(
      { x: c.x, y: c.y - CRITTER_H / 2 },
      { x: def.exit.x, y: def.exit.y - EXIT_H / 2 }
    );
    arrow(ctx, c.x + 0.5, c.y - (c.floater && airborne(c) ? 28 : 15.5), angle);
  }

  function drawMoment(m: Moment) {
    const k = m.t / MOMENT_TICKS[m.kind];
    // With reduced motion each of these holds one pose where it happened and fades.
    const still = calm?.matches ?? false;
    const go = still ? 0 : k;
    const cy = m.y - CRITTER_H / 2;
    if (m.kind === 'blast') {
      ctx.globalAlpha = still ? 1 - k : 1;
      if (!still && m.t < 9) {
        // A ring of dust racing out along the ground from the first instant.
        const go2 = m.t / 9;
        ctx.globalAlpha = 0.7 * (1 - go2);
        ctx.strokeStyle = '#fff3d6';
        ctx.lineWidth = 2.4 * (1 - go2) + 0.3;
        ctx.beginPath();
        ctx.ellipse(m.x + 0.5, cy, 6 + go2 * 20, (6 + go2 * 20) * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (shared) ctx.drawImage(shared.blast, (still ? 4 : Math.floor(k ** 0.8 * 16)) * 208, 0, 208, 208, m.x + 0.5 - 23, cy - 24, 46, 46);
      else {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = '#ffb52b';
        ctx.beginPath();
        ctx.arc(m.x, cy, still ? 13 : 6 + k * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (m.kind === 'home') {
      // One last hop, into the light.
      ctx.save();
      ctx.globalAlpha = 1 - k * k;
      const s = 1 - go * 0.45;
      ctx.translate(m.x + 0.5 + (def.exit.x - m.x) * go, m.y + 1 - Math.sin(go * Math.PI) * 6);
      ctx.scale(s, s);
      crowd.pose(ctx, 'cheer', still ? 0 : m.t / 3, 0, 0, m.dir);
      ctx.restore();
    } else {
      // A little winged ghost, drifting up and away.
      ctx.save();
      ctx.globalAlpha = 0.85 * (1 - k);
      ctx.translate(m.x + (still ? 0 : Math.sin(m.t * 0.12) * 2), Math.min(LEVEL_H - 6, m.y) - go * 26);
      crowd.ghost(ctx, 0, 0, still ? 0 : Math.sin(m.t * 0.42));
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** A ring that opens a little as it fades, or with reduced motion only fades. */
  function drawReply(r: Reply) {
    const k = r.t / REPLY_TICKS;
    ctx.globalAlpha = 1 - k * k;
    ctx.strokeStyle = REPLY_COLOR[r.kind];
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc((r.who?.x ?? r.x) + (r.who ? 0.5 : 0), r.who ? r.who.y - CRITTER_H / 2 : r.y, 8 + (calm?.matches ? 0 : k * 5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** White-hot text with a dark rim, legible on sky and soil alike. */
  function inked(text: string, x: number, y: number, fill: string) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#2b1030';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  /** Behind the start card: one of each trade, so the title shows the cast. */
  function drawCast() {
    const ground = 159;
    for (const [i, dir] of [1, 1, -1, 1].entries()) {
      const x = Math.round((sceneClock * 0.5 + i * 86) % (LEVEL_W + 20)) - 10;
      crowd.draw(ctx, { ...IDLE, id: i, x: dir > 0 ? x : LEVEL_W - x, y: ground, dir: dir as 1 | -1 }, clock, false);
    }
    crowd.draw(ctx, { ...IDLE, id: 2, x: 282, y: 96 + Math.sin(sceneClock * 0.02) * 14, state: 'faller', fallDist: 99, floater: true }, sceneClock, false);
  }

  function render() {
    scene.drawBack(ctx, sceneClock);

    if (bmp.version !== terrainVersion) {
      const uprooted = scene.replant(bmp.data);
      terrain.update(bmp.data);
      for (const box of uprooted) terrain.repaint(...box);
      terrainVersion = bmp.version;
    }
    scene.drawExit(ctx, sceneClock);
    terrain.draw(ctx);

    // Debris flies behind the crowd, so a spade never hides the face behind it.
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 3));
      // A crumb with a lit side, tumbling as it goes.
      const s = 0.7 + Math.min(0.6, p.life) * 1.7;
      const a = p.life * 9 + p.vx;
      for (const [k, col] of [[1, p.color], [0.55, 'rgba(255,255,255,0.35)']] as const) {
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const r = s * k * (i % 2 ? 0.95 : 0.7);
          ctx.lineTo(p.x - s * (1 - k) * 0.4 + Math.cos(a + i * 1.257) * r, p.y - s * (1 - k) * 0.5 + Math.sin(a + i * 1.257) * r);
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    for (const c of critters) {
      const low = bmp.solid(c.x, c.y - CRITTER_H - 1) || bmp.solid(c.x, c.y - CRITTER_H + 1);
      crowd.draw(ctx, c, clock, low);
    }
    if (phase === 'title') drawCast();
    // The crates go over the crowd, so a critter is seen to drop out of one.
    scene.drawHatches(ctx, sceneClock);
    for (const m of moments) drawMoment(m);
    for (const r of replies) drawReply(r);
    // Destination arrows sit on top of the critters, only while a level is
    // live. A lit fuse shows its countdown there instead, and a blocker is
    // going nowhere.
    if (phase === 'playing') {
      for (const c of critters) {
        if (c.fuse >= 0) drawFuse(ctx, c, clock);
        else if (c.state !== 'blocker') drawExitArrow(c);
      }
    }

    scene.drawFront(ctx, sceneClock);

    // Floating score readouts, over everything else.
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const tp of textPops) {
      ctx.globalAlpha = Math.max(0, Math.min(1, tp.life * 2));
      inked(tp.text, tp.x, tp.y, tp.color);
    }
    ctx.globalAlpha = 1;

    // Timed levels wear their clock top-centre, flashing red for the last 10s.
    // Every countdown a level runs under is on screen: an untimed level has no
    // clock behind the scenes either, and nothing but this one can end a level
    // on time the player was never shown.
    if ((phase === 'playing' || phase === 'ready') && def.timeLimit !== undefined) {
      const remaining = Math.max(0, def.timeLimit - levelTicks);
      const secs = Math.ceil(remaining / 60);
      // Urgent from the moment the label first reads 10s down.
      const urgent = remaining <= CLOCK_URGENT_TICKS;
      ctx.fillStyle = urgent && clock % 30 < 15 ? '#c4122a' : 'rgba(28,20,48,0.86)';
      ctx.beginPath();
      ctx.arc(LEVEL_W / 2 - 17, 11, 8, Math.PI / 2, -Math.PI / 2);
      ctx.arc(LEVEL_W / 2 + 17, 11, 8, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(`⏱ ${secs}s`, LEVEL_W / 2, 14.5);
    }
    drawCount();
  }

  /** The count over the middle of the field, each number landing large and settling, then the word to go. */
  function drawCount() {
    const going = phase === 'playing' && levelTicks < GO_TICKS;
    if (phase !== 'ready' && !going) return;
    const k = going ? levelTicks / GO_TICKS : 1 - (((countIn - 1) % COUNT_TICKS) + 1) / COUNT_TICKS;
    const land = calm?.matches ? 0 : Math.max(0, 1 - k * 5);
    ctx.save();
    ctx.translate(LEVEL_W / 2, LEVEL_H * 0.42);
    ctx.scale(1 + land * 0.5, 1 + land * 0.5);
    ctx.globalAlpha = going ? 1 - k * k : 1;
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#2b1030';
    const text = going ? strings.go : Math.ceil(countIn / COUNT_TICKS).toString();
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = going ? '#bef264' : '#ffe45c';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function stepParticles() {
    const dt = 1 / 60;
    clock++;
    if (!calm?.matches) sceneClock++;
    moments = moments.filter(m => ++m.t < MOMENT_TICKS[m.kind]);
    replies = replies.filter(r => ++r.t < REPLY_TICKS);
    particles = particles.filter(p => {
      p.life -= dt;
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.life > 0;
    });
    textPops = textPops.filter(tp => {
      tp.life -= dt * 0.8;
      tp.y -= 14 * dt;
      return tp.life > 0;
    });
  }

  // --- Input ---

  canvas.addEventListener('pointerdown', e => {
    const p = hiDpi.toLogical(e);
    applySkillAt(p.x, p.y);
    e.preventDefault();
  });

  const titleArt = root.querySelector<HTMLCanvasElement>('.title-art');
  skillButtons.forEach(btn => {
    btn.addEventListener('click', () => selectSkill(btn.dataset.skill as Skill));
  });

  nukeBtn.addEventListener('click', pressNuke);
  // A browser clicks a button again and again while Enter is held on it, which would answer the question by itself.
  nukeBtn.addEventListener('keydown', e => {
    if (e.repeat && e.key === 'Enter') e.preventDefault();
  });
  loadShared().then(
    pictures => {
      shared = pictures;
      crowd.dress(pictures);
      scene.dress(pictures, null);
      terrain.dress(pictures, null);
      terrainVersion = -1;
      if (titleArt) drawBadge(titleArt, 'walker', pictures);
      for (const btn of skillButtons) {
        const art = btn.querySelector<HTMLCanvasElement>('.skill-art');
        if (art) drawBadge(art, btn.dataset.skill as Skill, pictures);
      }
    },
    () => {}
  );

  function beginLevel(index: number) {
    loadLevel(index);
    phase = 'ready';
    countIn = COUNT_FROM * COUNT_TICKS;
    startOverlay.style.display = 'none';
    levelSelectOverlay.style.display = 'none';
    resultOverlay.style.display = 'none';
    // The next act's pictures come while this one is played.
    const next = actOf(Math.min(index + 2, LEVELS.length - 1));
    if (next !== actOf(index)) dressAct(next, false);
    playActMusic(index);
    syncToolbar();
  }

  /**
   * Plays the act's score for a level. Crossing into another act replaces the
   * score with the next act's tune, from its top. Anything else, the next
   * level of the same act or a retry, leaves the score where it is: `start()`
   * does nothing to music already playing, and the pause a failed level put
   * on it lifts.
   */
  function playActMusic(index: number) {
    const act = actOf(index);
    if (act !== musicAct) {
      music.dispose();
      musicAct = act;
      music = createGameAudio(ACT_MUSIC[act]);
    }
    audio.setDanger(false);
    audio.setPaused(false);
    audio.start();
  }

  /** Starts a fresh run (points back to zero) at the given level. */
  function startRun(index: number) {
    board.hide();
    runScore = 0;
    runEnded = false;
    beginLevel(index);
  }

  // Level-select: jump to any level unlocked so far. Unlock state is derived
  // from `cleared` (the highest level cleared, the game's single progress
  // source of truth) — clearing a level opens the next, never a separate flag.
  function buildLevelGrid() {
    levelGrid.textContent = '';
    for (const item of levelSelectItems(LEVELS.length, cleared)) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'level-cell';
      cell.disabled = !item.unlocked;
      cell.setAttribute(
        'aria-label',
        `${strings.level} ${item.number}${item.unlocked ? '' : ` (${strings.locked})`}`
      );
      if (item.unlocked) {
        const num = document.createElement('span');
        num.textContent = item.number.toString();
        cell.appendChild(num);
        cell.addEventListener('click', () => startRun(item.index));
      } else {
        const lock = document.createElement('span');
        lock.className = 'level-lock';
        lock.textContent = '🔒';
        cell.appendChild(lock);
      }
      levelGrid.appendChild(cell);
    }
  }

  function openLevelSelect() {
    buildLevelGrid();
    startOverlay.style.display = 'none';
    levelSelectOverlay.style.display = 'flex';
  }

  function closeLevelSelect() {
    levelSelectOverlay.style.display = 'none';
    startOverlay.style.display = 'flex';
  }

  levelSelectBtn.addEventListener('click', openLevelSelect);
  levelBackBtn.addEventListener('click', closeLevelSelect);

  startBtn.addEventListener('click', () => startRun(0));
  nextBtn.addEventListener('click', () => {
    const victory = levelIndex === LEVELS.length - 1 && saved >= def.needed;
    board.hide();
    // A victory lap restarts as a fresh run; mid-run the points carry over.
    // A run the player ended themselves is over too, so it restarts as well.
    if (victory || runEnded) startRun(0);
    else beginLevel(Math.min(levelIndex + 1, LEVELS.length - 1));
  });
  /**
   * Ends the run from a mid-run clear. `board.show` is what actually puts the
   * points on the shared board: the `board.hide` on that screen commits
   * nothing, because nothing was ever pending (see scoreboard.ts). Retitles
   * the continue button in the same breath, so the screen cannot offer to
   * carry a finished run into another level.
   */
  endRunBtn.addEventListener('click', () => {
    if (runEnded) return;
    runEnded = true;
    endRunBtn.style.display = 'none';
    nextBtn.textContent = nextBtn.dataset.playAgain || 'Play Again';
    board.show(runScore);
    // The run's bow; muted, the score stops all the same, so Play Again opens
    // the next run on its intro.
    if (!audio.playEnding('curtain')) audio.stop();
  });
  // A failed level already ended the run (and banked its score), so a retry
  // begins a new run from the same level.
  retryBtn.addEventListener('click', () => startRun(levelIndex));

  // Idle backdrop behind the start overlay.
  loadLevel(0);
  createGameLoop(
    () => {
      update();
      stepParticles();
    },
    render
  ).start();
}
