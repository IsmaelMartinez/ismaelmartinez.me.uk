/**
 * Microcity — a pocket SimCity-style zoning sim.
 *
 * Pure rules live in tiles.ts / simulation.ts / budget.ts / terrain.ts /
 * disasters.ts, and the picture in scene.ts and sprites.ts; this module owns
 * DOM wiring and the simulation loop. It expects the markup defined in src/pages/[lang]/fun/city.astro.
 */
import {
  createGameLoop,
  initScoreboard,
  setupHiDpiCanvas,
  isoProject,
  isoTileFromPoint,
  rotatedDims,
  unrotateTile,
  rotatePoint,
  createViewRotator,
  createGameAudio,
  wireSoundToggles,
  createToaster,
  createEffects,
  type Rotation,
  mountCabinet,
  listenUntilSwap,
  createConfirmPrompt
} from '../engine';
import { CITY_MUSIC, TIER_SCENES, musicTier } from './music';
import {
  CITY_W,
  CITY_H,
  cityIdx,
  createCity,
  canBuild,
  buildCost,
  build,
  refusal,
  pathBetween,
  DRAWN_TOOLS,
  type CityTile,
  type CityTool,
  type ZoneType
} from './tiles';
import { generateTerrain } from './terrain';
import { CANVAS_H, CANVAS_W, COUNTRY_GROUND, createCityScene, makeView, seasonOf } from './scene';
import { createShowcase } from './showcase';
import { spriteTop } from './sprites';
import {
  computePowered,
  computeFireCover,
  roadAdjacent,
  cityStats,
  computeDemand,
  growthStep,
  DENSITY_UNLOCK_POP
} from './simulation';
import { monthlyIncome, monthlyExpenses, solvency } from './budget';
import { targetCarCount, spawnCar, stepCar, computeCongestion, isCongested, type Car } from './traffic';
import { POP_MILESTONES, MILESTONE_GRANTS, METROPOLIS_INDEX } from './milestones';
import {
  isFlammable,
  ignitionChance,
  startFire,
  stepFires,
  rollEvent,
  sumDemandModifiers,
  disasterIntensity,
  tornadoChance,
  spawnTornado,
  stepTornado,
  quakeChance,
  earthquakeDamage,
  BURN_TICKS,
  BURN_TICKS_COVERED,
  type Fire,
  type Tornado,
  type ActiveEvent,
  type CityEventId
} from './disasters';

const START_MONEY = 2500;
const MONTH_LENGTH = 20; // seconds of game time
const GROWTH_INTERVAL = 1.2;
/** Cars crawl to this fraction of their speed over a congested road tile, so
 *  traffic visibly clots at chokepoints. */
const CONGESTED_CAR_SPEED = 0.35;

/**
 * `confirm` is a live run held still while the retire prompt is open. It is a
 * phase rather than a flag beside one so every existing `phase !== 'play'`
 * guard covers it for free: the simulation stops, the canvas stops accepting
 * builds, and — the point — a city cannot go bankrupt underneath the prompt
 * and stack a game-over overlay behind it.
 */
type Phase = 'idle' | 'play' | 'confirm' | 'over';

export function initCityGame(): void {
  const mounted = mountCabinet('city-root');
  if (!mounted) return;
  const { root, canvas, ctx, el } = mounted;
  const startOverlay = el('start-overlay');
  const overOverlay = el('over-overlay');
  const startBtn = el('start-btn');
  const restartBtn = el('restart-btn');
  const retireBtn = el('retire-btn') as HTMLButtonElement;
  const retireOverlay = el('retire-overlay');
  const retireConfirmBtn = el('retire-confirm') as HTMLButtonElement;
  const retireCancelBtn = el('retire-cancel') as HTMLButtonElement;
  const overIconEl = el('over-icon');
  const overTitleEl = el('over-title');
  const overDescEl = el('over-desc');
  // The bankruptcy copy is server-rendered and localised; capture it so the
  // retirement variant can be swapped in and back out without a second set of
  // data-t attributes for strings the page already carries.
  const bankruptIcon = overIconEl.textContent ?? '';
  const bankruptTitle = overTitleEl.textContent ?? '';
  const bankruptDesc = overDescEl.textContent ?? '';
  const moneyEl = el('money');
  const balanceEl = document.getElementById('balance');
  const popEl = el('population');
  const jobsEl = el('jobs');
  const monthEl = el('month');
  const recordEl = el('record');
  const finalMonthsEl = el('final-months');
  const finalPopEl = el('final-pop');
  const objectiveEl = el('objective');
  const toastArea = el('toast-area');
  const { show: showToast } = createToaster(toastArea);
  const demandBars: Record<ZoneType, HTMLElement> = {
    res: el('demand-res'),
    com: el('demand-com'),
    ind: el('demand-ind')
  };
  const toolButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.tool-btn'));
  const speedButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.speed-btn'));

  const strings = {
    month: root.dataset.tMonth || 'Month',
    income: root.dataset.tIncome || 'Taxes',
    expenses: root.dataset.tExpenses || 'Upkeep',
    cantAfford: root.dataset.tCantAfford || 'Not enough funds!',
    perMonth: root.dataset.tPerMonth || '/mo',
    tapAgain: root.dataset.tTapAgain || 'Tap the same tile again to confirm',
    needsFill: root.dataset.tNeedsFill || 'Fill it first, or bridge it with a road',
    needsClear: root.dataset.tNeedsClear || 'Clear it first with Bulldoze',
    milestone: root.dataset.tMilestone || 'Population',
    objPop: root.dataset.tObjPop || '{n} residents',
    established: root.dataset.tEstablished || 'Metropolis — endless!',
    fireAlert: root.dataset.tFireAlert || 'Fire has broken out!',
    tornadoAlert: root.dataset.tTornadoAlert || 'Tornado touching down!',
    quakeAlert: root.dataset.tQuakeAlert || 'Earthquake!',
    crimeAlert: root.dataset.tCrimeAlert || 'Crime is rising. Build a police station!',
    densityUnlocked: root.dataset.tDensityUnlocked || 'High-density zoning unlocked!',
    lowFunds: root.dataset.tLowFunds || 'Low funds! The next monthly bill would empty the treasury.',
    inTheRed:
      root.dataset.tInTheRed || 'In the red! Balance the books this month or the city goes bankrupt.',
    newRecord: root.dataset.tNewRecord || 'New record population!',
    retired: root.dataset.tRetired || 'City Retired',
    retiredDesc:
      root.dataset.tRetiredDesc ||
      'You called time on a solvent city. Its peak population goes to the board.',
    events: {
      grant: root.dataset.tEventGrant || 'Government grant awarded',
      protest: root.dataset.tEventProtest || 'Tax protest at the town hall',
      festival: root.dataset.tEventFestival || 'Street festival draws crowds',
      strike: root.dataset.tEventStrike || 'Factory workers on strike',
      boom: root.dataset.tEventBoom || 'Business is booming'
    } satisfies Record<CityEventId, string>
  };

  const scene = createCityScene();
  const showcase = createShowcase();
  /** Reduced motion: no traffic behind the start card, and an earthquake that does not shake the picture. */
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const hiDpi = setupHiDpiCanvas(canvas, ctx, CANVAS_W, CANVAS_H, { onApply: scene.resize });

  // On narrow screens the board keeps a minimum size inside a pannable
  // container; start the view centred.
  const scroller = document.getElementById('canvas-scroll');
  if (scroller) scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;

  const audio = createGameAudio(CITY_MUSIC);
  wireSoundToggles(audio);

  let tiles: CityTile[] = createCity();
  let phase: Phase = 'idle';
  let money = START_MONEY;
  let month = 1;
  let monthTimer = 0;
  let growthTimer = 0;
  let peakPop = 0;
  let milestoneIdx = 0;
  /** Set once the metropolis milestone is reached — play continues endless. */
  let established = false;
  let selectedTool: CityTool = 'road';
  let speedMult = 1;
  let hoverTile = -1;
  let armedTile = -1;
  /** How often a run still explains that a tap has to be repeated. */
  let tapHints = 0;
  /** A mouse drawing a line of tiles, and the last of them (-1 while it is off the map). */
  let drawing = false;
  let drawFrom = -1;
  /** Whether that line began on water, where the bridge's price has been seen and accepted. */
  let drawBridges = false;
  /** The last such word to the player, and when it can be said again. */
  let remarked = { text: '', until: 0 };
  let clock = 0;
  let rotation: Rotation = 0;
  let VIEW = makeView(rotation);
  let cars: Car[] = [];
  let fires: Fire[] = [];
  let tornado: Tornado | null = null;
  let shake = 0; // seconds of screen shake left (earthquakes)
  /** The ground's own scar from the last earthquake; `fade` runs 1 to 0. */
  let crack: { idx: number; fade: number } | null = null;
  let densityToastShown = false;
  let crimeToastShown = false;
  /**
   * The treasury went negative at the last month's books and the city is
   * living on its grace month. The next set of books either finds it solvent
   * again — this clears — or ends the run.
   */
  let inTheRed = false;
  /** Whether the "next month's bill is bigger than the treasury" warning has
   *  already been raised for the current slide; cleared once the projection
   *  says the city survives another month, so it fires on the way in rather
   *  than every month until the end. */
  let lowFundsWarned = false;
  /** The score's population tier (see music.ts's `musicTier`), which picks its piece. */
  let tier = 0;
  let activeEvents: ActiveEvent[] = [];
  let smoke: { x: number; y: number; vx: number; r: number; life: number; maxLife: number; sooty: boolean }[] = [];
  let sparks: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];
  // Floaters live in the shared effects module; smoke and sparks stay local
  // (their life*2 alpha ramp and stepped sizes diverge from its draw model).
  const fx = createEffects({ floaterSize: 10, floaterRise: 14, floaterLife: 1 });
  const board = initScoreboard(document.getElementById('highscores'));
  let powered = computePowered(tiles);
  let fireCover = computeFireCover(tiles);
  let stats = cityStats(tiles);
  let demand = computeDemand(stats);
  // Which road tiles are congested — congestion is a pure function of the
  // slow-changing grid, so it's recomputed only in refreshDerivedState and the
  // cached booleans are reused by both the growth choke and the per-frame car
  // slowdown (no per-tick re-derivation).
  let congested = computeCongestion(tiles).map(isCongested);

  // The record readout shows the table's best, beaten live by the current run.
  recordEl.textContent = board.best().toString();
  // Seed the goal strip with the first milestone before the run starts.
  renderObjective();

  /**
   * Whether the treasury can cover a tool. A *free* tool is never refused: only
   * bulldoze costs nothing, and the grace month `budget.ts` gives an overdrawn
   * city is a chance to act only if demolition still works while `money` is
   * negative (issue #266). Paid tools stay out of reach until the books recover.
   */
  const affordable = (cost: number) => cost === 0 || cost <= money;

  /** Projects fractional world-tile coordinates through the current rotation. */
  function projectWorld(tx: number, ty: number): { x: number; y: number } {
    const p = rotatePoint(tx, ty, CITY_W, CITY_H, rotation);
    return isoProject(VIEW, p.tx, p.ty);
  }

  function addFloater(i: number, text: string, color: string) {
    const p = projectWorld((i % CITY_W) + 0.5, Math.floor(i / CITY_W) + 0.5);
    // Over the towers in the back corner it starts low enough to rise its full second inside the picture.
    fx.floater(p.x, Math.max(26, p.y - spriteTop(tiles[i].type, tiles[i].level) - 8), text, color);
  }

  /** A little celebratory (or calamitous) burst of sparks over a tile. */
  function addSparks(i: number, color: string, count = 8) {
    const p = projectWorld((i % CITY_W) + 0.5, Math.floor(i / CITY_W) + 0.5);
    const y = p.y - spriteTop(tiles[i].type, tiles[i].level) - 4;
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const s = 12 + Math.random() * 26;
      sparks.push({
        x: p.x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 18,
        life: 0.5 + Math.random() * 0.4,
        color
      });
    }
  }

  function refreshDerivedState() {
    powered = computePowered(tiles);
    fireCover = computeFireCover(tiles);
    stats = cityStats(tiles);
    demand = computeDemand(stats, sumDemandModifiers(activeEvents));
    congested = computeCongestion(tiles).map(isCongested);
    if (balanceEl) {
      const balance = monthlyIncome(stats) - monthlyExpenses(tiles, stats);
      balanceEl.textContent = `${balance < 0 ? '−' : '+'}£${Math.abs(balance)}${strings.perMonth}`;
      balanceEl.classList.toggle('negative', balance < 0);
    }
    const next = musicTier(stats.population, tier);
    // Each tier is its own piece, which the score moves to at its next bar line.
    if (next !== tier) {
      tier = next;
      audio.setScene(TIER_SCENES[tier]);
    }
  }

  /**
   * The music is muffled whenever a live run is held still: at the pause
   * speed, and while the Retire prompt is open. Muffled, not stopped, so it
   * keeps its place and a resume carries on rather than starting the pass over.
   */
  function syncMusicPause() {
    const live = phase === 'play' || phase === 'confirm';
    audio.setPaused(live && (speedMult === 0 || phase === 'confirm'));
  }

  /** Paints the goal strip: the grace month's ultimatum while the treasury is
   *  overdrawn, otherwise the next population milestone and progress, or the
   *  "metropolis" banner once the city is established.
   *
   *  The overdraft takes the strip because a toast is a 2.4s notice inside a
   *  20s grace month, and this is the one line on the page that says what the
   *  player must do next. It is `aria-live="polite"`, which the toast stack
   *  deliberately is not, so the ultimatum is also the only one of the two a
   *  screen reader announces. */
  function renderObjective() {
    if (inTheRed) {
      if (objectiveEl.textContent !== strings.inTheRed) objectiveEl.textContent = strings.inTheRed;
      return;
    }
    if (established || milestoneIdx >= POP_MILESTONES.length) {
      if (objectiveEl.textContent !== strings.established) objectiveEl.textContent = strings.established;
      return;
    }
    const target = POP_MILESTONES[milestoneIdx];
    const label = strings.objPop.replace('{n}', target.toString());
    const text = `${label} (${Math.min(stats.population, target)}/${target})`;
    if (objectiveEl.textContent !== text) objectiveEl.textContent = text;
  }

  function resetCity() {
    tiles = createCity();
    generateTerrain(tiles);
    money = START_MONEY;
    month = 1;
    monthTimer = 0;
    growthTimer = 0;
    peakPop = 0;
    milestoneIdx = 0;
    established = false;
    speedMult = 1;
    cars = [];
    fires = [];
    tornado = null;
    shake = 0;
    crack = null;
    densityToastShown = false;
    crimeToastShown = false;
    inTheRed = false;
    lowFundsWarned = false;
    tapHints = 2;
    letGo();
    board.beginRun();
    activeEvents = [];
    smoke = [];
    sparks = [];
    fx.clear();
    speedButtons.forEach(b => b.classList.toggle('active', b.dataset.speed === '1'));
    // The village is the score's order, where `start()` below puts it.
    tier = 0;
    refreshDerivedState();
    renderObjective();
    board.hide();
    retirePrompt.dismiss();
    phase = 'play';
    retireBtn.disabled = false;
    syncMusicPause();
    audio.start();
  }

  /**
   * The retire prompt. A retire outside a live run would post a stale (or
   * empty) peak from the idle board, so it opens from 'play' alone; the
   * engine owns the overlay, the focus moves and the Escape/Tab trap (see the
   * aria-modal note in city.astro).
   */
  const retirePrompt = createConfirmPrompt({
    overlay: retireOverlay,
    opener: retireBtn,
    confirm: retireConfirmBtn,
    cancel: retireCancelBtn,
    canOpen: () => phase === 'play',
    isOpen: () => phase === 'confirm',
    onOpen: () => {
      phase = 'confirm';
      syncMusicPause();
    },
    onCancel: () => {
      phase = 'play';
      syncMusicPause();
    },
    onConfirm: () => gameOver('retired')
  });

  /**
   * The single terminal path. Bankruptcy is the involuntary way in; retiring
   * is the voluntary one, and both post the same number — `peakPop`, the very
   * figure banked live during the run — so ending a solvent city on purpose
   * can neither be worth less than losing it nor be worth more than it earned.
   * Without the retire door only failures ever reached `board.show`, which is
   * why the shared board held nothing but collapsed cities.
   */
  function gameOver(reason: 'bankrupt' | 'retired') {
    phase = 'over';
    letGo();
    retireBtn.disabled = true;
    // Confirming leaves the prompt without going through its cancel path, so
    // the overlay and the key trap are torn down here too.
    retirePrompt.dismiss();
    // Lifted before the ending, so a retire's phrase is not played through the
    // muffle its own prompt put on the score.
    syncMusicPause();
    // The band's own last bars; with the music muted the effect marks the end.
    if (!audio.playEnding(reason)) {
      audio.playSfx(reason === 'retired' ? 'score' : 'gameover');
      audio.stop();
    }
    const retired = reason === 'retired';
    overIconEl.textContent = retired ? '🏁' : bankruptIcon;
    overTitleEl.textContent = retired ? strings.retired : bankruptTitle;
    overTitleEl.classList.toggle('retired', retired);
    overDescEl.textContent = retired ? strings.retiredDesc : bankruptDesc;
    finalMonthsEl.textContent = month.toString();
    finalPopEl.textContent = peakPop.toString();
    overOverlay.style.display = 'flex';
    // Confirming dismisses the prompt that held focus, so without this the
    // keyboard lands on `document.body` and the next Tab restarts at the top of
    // the page — the cancel path already hands focus back, and the terminal path
    // owes the same. Ahead of `board.show`, which takes focus for the initials
    // prompt when the run charts; this is where it lands when it does not.
    overTitleEl.focus();
    board.show(peakPop);
  }

  function update(dt: number) {
    rotator.update(dt);
    clock += dt;

    fx.update(dt);
    scene.update(dt);
    if (phase === 'idle' && !calm?.matches) showcase.update(dt);
    if (shake > 0) shake = Math.max(0, shake - dt);
    if (crack && (crack.fade -= dt / 7) <= 0) crack = null;
    smoke = smoke.filter(s => {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y -= 14 * dt;
      s.r += 3.5 * dt;
      return s.life > 0;
    });
    sparks = sparks.filter(s => {
      s.life -= dt;
      s.vy += 70 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      return s.life > 0;
    });

    if (phase !== 'play' || speedMult === 0) return;
    const simDt = dt * speedMult;

    // Traffic scaled to the population; cars crawl over congested tiles, so
    // chokepoints visibly clot (the same congestion throttles growth below).
    cars = cars.filter(car => {
      const slow = congested[car.to] || congested[car.from];
      return stepCar(tiles, car, simDt * (slow ? CONGESTED_CAR_SPEED : 1));
    });
    if (cars.length < targetCarCount(stats.population)) {
      const car = spawnCar(tiles);
      if (car) cars.push(car);
    }

    // Power plants puff smoke while the city runs; fires belch it
    const burning = new Set(fires.map(f => f.idx));
    tiles.forEach((tile, i) => {
      const puffs = tile.type === 'power' ? 1.6 : burning.has(i) ? 3.2 : 0;
      if (puffs && Math.random() < simDt * puffs) {
        const sooty = tile.type !== 'power';
        const p = sooty
          ? projectWorld((i % CITY_W) + 0.5, Math.floor(i / CITY_W) + 0.5)
          : scene.chimneyTop(i, rotation, VIEW);
        smoke.push({
          x: p.x + (Math.random() - 0.5) * 4,
          y: p.y - (sooty ? spriteTop(tile.type, tile.level) + 4 : 0),
          vx: 3 + Math.random() * 5,
          r: 1.5 + Math.random() * 1.5,
          life: 1.6 + Math.random() * 0.8,
          maxLife: 2.4,
          sooty
        });
      }
    });

    growthTimer += simDt;
    if (growthTimer >= GROWTH_INTERVAL) {
      growthTimer -= GROWTH_INTERVAL;
      const result = growthStep(tiles, Math.random, sumDemandModifiers(activeEvents), congested);
      if (result.grown.length || result.decayed.length) refreshDerivedState();
      for (const i of result.grown) {
        addFloater(i, '▲', '#4ade80');
        addSparks(i, '#4ade80', 6);
      }
      for (const i of result.decayed) addFloater(i, '▼', '#f87171');
      // One-time nudge the first time crime bites, so the player learns the
      // new pressure rather than watching an unexplained district shrink.
      if (result.crimeDecayed.length && !crimeToastShown) {
        crimeToastShown = true;
        showToast(`🚨 ${strings.crimeAlert}`);
      }

      // Chaos: active fires spread and burn down; new ones spark up
      if (fires.length) {
        const burnt = stepFires(tiles, fires, fireCover, Math.random);
        fires = burnt.fires;
        for (const i of burnt.spread) addFloater(i, '🔥', '#fb923c');
        // Fire crews contained a blaze: the tile is saved, so cheer it with a
        // splash floater and a soft chime (no derived-state refresh — nothing
        // on the tile changed).
        for (const i of burnt.extinguished) {
          addFloater(i, '💧', '#38bdf8');
          addSparks(i, '#38bdf8', 5);
        }
        if (burnt.extinguished.length) audio.playSfx('rescue');
        if (burnt.burnedOut.length) {
          audio.playSfx('explosion');
          refreshDerivedState();
        }
      }
      if (Math.random() < ignitionChance(tiles, fireCover)) {
        const fire = startFire(tiles, fireCover, Math.random);
        if (fire && !fires.some(f => f.idx === fire.idx)) {
          fires.push(fire);
          addFloater(fire.idx, '🔥', '#fb923c');
          showToast(`🔥 ${strings.fireAlert}`);
          audio.playSfx('hit');
          // Ignition is capped at 2% a growth tick, one a minute at most on average, so
          // every fire that breaks out can have its stinger. Spread does not.
          audio.playStinger('fire');
        }
      }

      // Late-game weather: a roaming tornado, its odds ramping with the
      // city's age and size.
      const intensity = disasterIntensity(month, stats.population);
      if (tornado) {
        const step = stepTornado(tiles, tornado, Math.random);
        tornado = step.tornado;
        if (step.wrecked.length) {
          for (const i of step.wrecked) addFloater(i, '💥', '#fbbf24');
          audio.playSfx('hit');
          refreshDerivedState();
        }
      } else if (Math.random() < tornadoChance(intensity)) {
        tornado = spawnTornado(Math.random);
        showToast(`🌪️ ${strings.tornadoAlert}`);
        audio.playSfx('explosion');
        audio.playStinger('disaster');
      }

      if (!densityToastShown && stats.population >= DENSITY_UNLOCK_POP) {
        densityToastShown = true;
        showToast(`🏙️ ${strings.densityUnlocked}`);
      }

      peakPop = Math.max(peakPop, stats.population);
      // Banking stashes a grown peak immediately, so a mid-run tab close
      // keeps the record; beating an established best is worth a fanfare.
      const { best, newRecord } = board.bank(peakPop);
      if (recordEl.textContent !== best.toString()) recordEl.textContent = best.toString();
      if (newRecord) {
        showToast(`🏅 ${strings.newRecord}`);
        audio.playSfx('score');
      }
      // Milestones with teeth: each crossing pays a cash grant, and the last
      // (metropolis) is the prestige win — play continues endless after it.
      while (milestoneIdx < POP_MILESTONES.length && stats.population >= POP_MILESTONES[milestoneIdx]) {
        const grant = MILESTONE_GRANTS[milestoneIdx];
        money += grant;
        showToast(`🏙️ ${strings.milestone} ${POP_MILESTONES[milestoneIdx]} +£${grant}`);
        if (milestoneIdx === METROPOLIS_INDEX) {
          established = true;
          showToast(`🏆 ${strings.established}`);
        }
        audio.playSfx('score');
        milestoneIdx++;
      }
      renderObjective();
    }

    monthTimer += simDt;
    if (monthTimer >= MONTH_LENGTH) {
      monthTimer -= MONTH_LENGTH;
      month++;
      const income = monthlyIncome(stats);
      const expenses = monthlyExpenses(tiles, stats);
      money += income - expenses;
      showToast(`${strings.month} ${month} · ${strings.income} +£${income} · ${strings.expenses} -£${expenses}`);

      // Geology: the ground itself turns hostile in the late game
      if (Math.random() < quakeChance(disasterIntensity(month, stats.population))) {
        const quake = earthquakeDamage(tiles, Math.random);
        for (const i of quake.damaged) addFloater(i, '💥', '#f87171');
        for (const i of quake.ignited) {
          if (!fires.some(f => f.idx === i)) {
            fires.push({ idx: i, ticks: fireCover[i] ? BURN_TICKS_COVERED : BURN_TICKS });
            addFloater(i, '🔥', '#fb923c');
          }
        }
        shake = 0.9;
        crack = { idx: quake.epicentre, fade: 1 };
        showToast(`🫨 ${strings.quakeAlert}`);
        audio.playSfx('explosion');
        audio.playStinger('disaster');
        refreshDerivedState();
      }

      // Politics: expire old events, maybe roll a fresh one
      activeEvents.forEach(a => a.monthsLeft--);
      activeEvents = activeEvents.filter(a => a.monthsLeft > 0);
      const event = rollEvent(month, Math.random);
      if (event) {
        money += event.money;
        if (event.months > 0) activeEvents.push({ event, monthsLeft: event.months });
        const delta = event.money ? ` ${event.money > 0 ? '+' : '−'}£${Math.abs(event.money)}` : '';
        showToast(`${event.emoji} ${strings.events[event.id]}${delta}`);
      }
      refreshDerivedState();

      // The books, read for the run rather than just for the treasury: a
      // warning while the city can still act on it, then one grace month in
      // the red before this becomes the terminal state it used to be on the
      // first negative balance (issue #266). The rule itself is pure — see
      // budget.ts's `solvency` — so only what the player sees lives here.
      const verdict = solvency(money, income - expenses, inTheRed);
      if (verdict === 'bankrupt') {
        gameOver('bankrupt');
        return;
      }
      const wasInTheRed = inTheRed;
      inTheRed = verdict === 'grace';
      if (verdict === 'grace') {
        showToast(`🚨 ${strings.inTheRed}`);
        audio.playSfx('hit');
        audio.playStinger('red');
      } else if (verdict === 'lowFunds') {
        // Once per slide into danger, not once a month until the end of it.
        if (!lowFundsWarned) {
          lowFundsWarned = true;
          showToast(`⚠️ ${strings.lowFunds}`);
          audio.playSfx('hit');
        }
      } else {
        lowFundsWarned = false;
      }
      // The goal strip carries the ultimatum while the city is overdrawn, so
      // it has to be repainted at both edges of the grace month.
      if (wasInTheRed !== inTheRed) renderObjective();
    }
  }

  // --- Rendering ---
  // scene.ts draws the city; this picks which one (the player's, or the little
  // town behind the start card) and lays the game's own particles over it.

  function drawParticles() {
    for (const puff of smoke) {
      ctx.globalAlpha = Math.max(0, (puff.life / puff.maxLife) * (puff.sooty ? 0.6 : 0.8));
      ctx.fillStyle = puff.sooty ? '#4b4650' : '#ffffff';
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, Math.min(1, s.life * 2));
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 1.2, s.y - 1.2, 2.4, 2.4);
    }
    // A dark rim under every floater, which is what keeps it readable on grass
    // and snow alike; the engine then draws the text itself over it.
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#17263c';
    for (const f of fx.floaters) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.4));
      ctx.font = `bold ${f.size}px monospace`;
      ctx.strokeText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    fx.drawFloaters(ctx);
  }

  /** What a second tap would spend, over the tile the first one marked. */
  function drawPrice(i: number) {
    const cost = buildCost(tiles, i % CITY_W, Math.floor(i / CITY_W), selectedTool);
    if (!cost) return;
    const p = projectWorld((i % CITY_W) + 0.5, Math.floor(i / CITY_W) + 0.5);
    const y = Math.max(20, p.y - spriteTop(selectedTool === 'bulldoze' || selectedTool === 'fill' ? 'empty' : selectedTool, 0) - 16);
    ctx.font = 'bold 15px monospace';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#17263c';
    ctx.strokeText(`£${cost}`, p.x, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`£${cost}`, p.x, y);
  }

  let ground = '';
  function render() {
    // In full screen the country goes on beside the map, in the same season.
    const land = COUNTRY_GROUND[seasonOf(phase === 'idle' ? showcase.month : month)];
    if (land !== ground) root.style.setProperty('--city-ground', (ground = land));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // The shake below slides the whole picture, so the strip it uncovers is wiped first.
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    // Earthquake screen shake: jitter the whole scene while `shake` runs down.
    ctx.save();
    if (shake > 0) {
      // Reduced motion shakes by nothing
      // but still draws: this stream also feeds the game, which must not change.
      const amp = calm?.matches ? 0 : 5 * shake;
      ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
    }
    if (phase === 'idle') scene.draw(ctx, { ...showcase, rotation, view: VIEW });
    else {
      scene.draw(ctx, {
        tiles,
        rotation,
        view: VIEW,
        month,
        cars,
        burning: new Set(fires.map(f => f.idx)),
        powered,
        hasRoad: i => roadAdjacent(tiles, i),
        tornado,
        crack
      });
    }
    const marked = hoverTile >= 0 ? hoverTile : armedTile;
    if (marked >= 0 && phase === 'play') {
      const x = marked % CITY_W;
      const y = Math.floor(marked / CITY_W);
      const valid = canBuild(tiles, x, y, selectedTool) && affordable(buildCost(tiles, x, y, selectedTool));
      scene.drawCursor(ctx, marked, valid, selectedTool);
      if (marked === armedTile && valid) drawPrice(marked);
    }
    drawParticles();
    ctx.restore(); // end earthquake shake

    moneyEl.textContent = `£${Math.floor(money)}`;
    popEl.textContent = stats.population.toString();
    jobsEl.textContent = stats.jobs.toString();
    monthEl.textContent = month.toString();
    for (const zone of ['res', 'com', 'ind'] as ZoneType[]) {
      const value = demand[zone];
      demandBars[zone].style.height = `${((value + 50) / 100) * 100}%`;
      demandBars[zone].classList.toggle('negative', value < 0);
    }
  }

  // --- Input wiring ---

  function tileFromEvent(e: MouseEvent): number {
    // Mid-flip the rotateY transform shrinks the bounding rect, so the
    // screen→tile math below would pick a tile far from the cursor.
    if (rotator.animating()) return -1;
    // Logical (not backing-store) coordinates: the backing store is
    // DPR-scaled, so canvas.width/rect.width would land tiles wide.
    const p = hiDpi.toLogical(e);
    const dims = rotatedDims(CITY_W, CITY_H, rotation);
    const vi = isoTileFromPoint(VIEW, p.x, p.y, dims.w, dims.h);
    if (vi < 0) return -1;
    const { x, y } = unrotateTile(vi % dims.w, Math.floor(vi / dims.w), CITY_W, CITY_H, rotation);
    return cityIdx(x, y);
  }

  /** Drops whatever the pointer had marked or was drawing. */
  function letGo() {
    hoverTile = -1;
    armedTile = -1;
    drawing = false;
  }

  /** Tells the player something, but not again while the same words are still up. */
  function remark(text: string): boolean {
    if (remarked.text === text && clock < remarked.until) return false;
    remarked = { text, until: clock + 2 };
    showToast(text);
    return true;
  }

  /** Says why nothing was built. */
  function refuse(text: string) {
    audio.playSfx('hit');
    remark(text);
  }

  /** Whether the tool can go here. If not, the player is told why, unless `quiet`. */
  function allowed(i: number, quiet = false): boolean {
    const x = i % CITY_W;
    const y = Math.floor(i / CITY_W);
    if (!canBuild(tiles, x, y, selectedTool)) {
      const why = refusal(tiles[i], selectedTool);
      if (why && !quiet) refuse(why === 'fill' ? strings.needsFill : strings.needsClear);
      return false;
    }
    if (affordable(buildCost(tiles, x, y, selectedTool))) return true;
    refuse(strings.cantAfford);
    // One line drawn, one notice.
    drawing = false;
    return false;
  }

  function place(i: number) {
    const x = i % CITY_W;
    const y = Math.floor(i / CITY_W);
    money -= buildCost(tiles, x, y, selectedTool);
    build(tiles, x, y, selectedTool);
    // Bulldozing a burning tile doubles as a firebreak
    fires = fires.filter(f => isFlammable(tiles[f.idx]));
    audio.playSfx('blip');
    refreshDerivedState();
  }

  // A finger leaves no cursor behind it, and the mouse events a browser makes
  // up after a tap would wipe the mark the tap has just set.
  let coarsePointer = false;
  canvas.addEventListener('mousemove', e => {
    if (!coarsePointer) hoverTile = tileFromEvent(e);
  });
  canvas.addEventListener('mouseleave', () => {
    if (!coarsePointer) hoverTile = -1;
  });

  /** Set by a press that has built already, so that the click it ends in does not build again. */
  let pressBuilt = false;
  canvas.addEventListener('pointerdown', e => {
    coarsePointer = e.pointerType !== 'mouse';
    pressBuilt = false;
    drawing = false;
    if (coarsePointer) hoverTile = -1;
    if (coarsePointer || e.button !== 0 || phase !== 'play' || !DRAWN_TOOLS.has(selectedTool)) return;
    const i = tileFromEvent(e);
    if (i < 0) return;
    pressBuilt = true;
    armedTile = -1;
    drawing = true;
    drawFrom = i;
    drawBridges = tiles[i].type === 'water';
    if (allowed(i)) place(i);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    coarsePointer = false;
    // The button can be let go where nothing here hears it.
    if (!(e.buttons & 1)) drawing = false;
    if (!drawing || phase !== 'play') return;
    const to = tileFromEvent(e);
    if (to >= 0 && drawFrom >= 0) {
      for (const i of pathBetween(drawFrom, to)) {
        // A bridge costs five roads: a line drawn from the land stops at the bank.
        if (selectedTool === 'road' && tiles[i].type === 'water' && !drawBridges) drawing = false;
        if (!drawing) break;
        if (allowed(i, true)) place(i);
      }
    }
    // Off the map and back on somewhere else is a new line, not one across the middle.
    drawFrom = to;
  });
  const stopDrawing = () => (drawing = false);
  listenUntilSwap(window, 'pointerup', stopDrawing);
  listenUntilSwap(window, 'pointercancel', stopDrawing);

  // Touch taps can't hover-preview, so the first tap arms a tile (showing
  // the placement highlight) and a second tap on the same tile confirms.
  canvas.addEventListener('click', e => {
    if (pressBuilt) {
      pressBuilt = false;
      return;
    }
    if (phase !== 'play') return;
    const i = tileFromEvent(e);
    if (i < 0) return;
    const armed = armedTile;
    armedTile = -1;
    if (!allowed(i)) return;
    if (coarsePointer && armed !== i) {
      armedTile = i;
      if (tapHints > 0 && remark(strings.tapAgain)) tapHints--;
      return;
    }
    place(i);
  });

  toolButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      selectedTool = btn.dataset.tool as CityTool;
      armedTile = -1;
      toolButtons.forEach(b => b.classList.toggle('active', b === btn));
    });
  });

  speedButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      speedMult = parseInt(btn.dataset.speed || '1', 10);
      speedButtons.forEach(b => b.classList.toggle('active', b === btn));
      // The pause speed (0) is the sim's own pause button, so it muffles the
      // music. The toolbar lives outside `.game-area` and stays
      // pointer-reachable over every overlay (the retire prompt traps only the
      // keyboard, per its own note in city.astro), so a speed change can land
      // while that prompt is open, and `syncMusicPause` reads both. Before a
      // run and after one ends it leaves the music to the phase.
      syncMusicPause();
    });
  });

  const rotator = createViewRotator(canvas, rot => {
    rotation = rot;
    VIEW = makeView(rot);
    letGo();
    // Screen-space particles were projected under the old rotation
    smoke = [];
    sparks = [];
    fx.clear();
  });
  document.getElementById('rotate-left')?.addEventListener('click', () => rotator.start(-1));
  document.getElementById('rotate-right')?.addEventListener('click', () => rotator.start(1));


  startBtn.addEventListener('click', () => {
    startOverlay.style.display = 'none';
    resetCity();
  });
  restartBtn.addEventListener('click', () => {
    overOverlay.style.display = 'none';
    resetCity();
  });

  createGameLoop(update, render).start();
}
