/**
 * HOTFIX: the arcade's open-city cabinet, after the top-down city games of
 * 1997. One on-call shift in a town that is half Edinburgh and half
 * Barcelona: answer the ringing phone boxes, borrow whatever has wheels, and
 * run errands that are each a joke about something the owner maintains.
 *
 * The rules live in `run.ts` over `map.ts` and `jobs.ts` (DOM-free, played
 * headlessly by the tests); `render.ts` draws, `input.ts` reads the controls,
 * `sound.ts` and `music.ts` are the ears. This module owns the wiring: the
 * page's elements, the loop and the camera, which run event becomes which
 * sound, floater, toast, banner or HUD write, the scoreboard, and the
 * overlays. It expects the markup in src/pages/[lang]/fun/hotfix.astro.
 */
import {
  createEffects,
  createGameAudio,
  createGameLoop,
  createToaster,
  formatClock,
  initScoreboard,
  listenUntilSwap,
  mountCabinet,
  setupHiDpiCanvas,
  wireSoundToggles
} from '../engine';
import { createControls, releasePointerFocus } from './input';
import type { JobId } from './jobs';
import { CITY, DISTRICT_NAMES, WORLD_H, WORLD_W, wayTo, type PlaceId, type Point } from './map';
import { ENDING, HOTFIX_MUSIC, STINGERS } from './music';
import { VIEW_H, VIEW_W, createCityLayer, type Camera } from './city';
import { drawLife, drawPigeons, drawSky, inView, viewOf } from './life';
import {
  drawArrow,
  drawBeam,
  drawExplosion,
  drawBug,
  drawCar,
  drawDrone,
  drawDusk,
  drawEffects,
  drawHeadlights,
  drawHud,
  drawHurt,
  drawMarker,
  drawMinimap,
  drawPerson,
  drawPhone,
  drawPickup,
  drawPlayer,
  drawPrompt,
  drawRain,
  drawReticle,
  drawShots,
  drawStain,
  drawStick,
  drawWash,
  drawYou,
  textScale,
  PENGUIN,
  lightAt,
  type Stain
} from './render';
import {
  CAR_SPECS,
  JOB_BONUS_SECONDS,
  NO_INPUT,
  carSpeed,
  carToEnter,
  createRun,
  heatLevel,
  nearestObjective,
  objective,
  playerPos,
  sonarSignal,
  tickRun,
  type RunEvent,
  type RunInput,
  type RunState
} from './run';
import { createCitySound } from './sound';

type Phase = 'idle' | 'play' | 'paused' | 'over';

interface Strings {
  jobs: Record<JobId, { title: string; brief: string }>;
  places: Record<PlaceId, string>;
  ui: Record<string, string>;
}

/** Seconds of shift over which the afternoon turns to night. */
const DUSK_SECONDS = 150;
const money = (n: number): string => `£${n.toLocaleString('en-GB')}`;
const fill = (text: string, values: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => `${values[key] ?? ''}`);

export function initHotfixGame(): void {
  const mounted = mountCabinet('hotfix-root');
  if (!mounted) return;
  const { root, canvas, ctx, el } = mounted;
  const startOverlay = el('start-overlay');
  const overOverlay = el('over-overlay');
  const startBtn = el('start-btn');
  const againBtn = el('again-btn');
  const cashEl = el('cash');
  const multEl = el('mult');
  const clockEl = el('clock');
  const heatEl = el('heat');
  const recordEl = el('record');
  const objectiveEl = el('objective');
  const finalScoreEl = el('final-score');
  const finalJobsEl = el('final-jobs');
  const finalBugsEl = el('final-bugs');
  const hintEl = document.getElementById('hotfix-hint');
  const hintText = hintEl?.textContent ?? '';
  /** What stands under the buttons: a job's brief while it is on, and otherwise the page's own hint. */
  const setHint = (text = hintText) => {
    if (hintEl) hintEl.textContent = text;
  };

  const parse = <V>(key: string): V => JSON.parse(root.dataset[key] ?? '{}') as V;
  const strings: Strings = { jobs: parse('tJobs'), places: parse('tPlaces'), ui: parse('tUi') };
  const ui = (key: string): string => strings.ui[key] ?? '';

  const toastArea = document.getElementById('toast-area');
  const showToast = createToaster(toastArea).show;
  // A job's brief is a sentence or two, and wants reading at the wheel.
  const showBrief = createToaster(toastArea, { durationMs: 6500 }).show;

  // --- Canvas ------------------------------------------------------------------
  const city = createCityLayer();
  const hidpi = setupHiDpiCanvas(canvas, ctx, VIEW_W, VIEW_H, { onApply: city.reset });
  // Measured when the picture changes size and not every frame, which would cost
  // a layout. That is not only with the window: a low one narrows it as the card goes.
  let words = 1;
  const fitWords = () => (words = textScale(canvas.clientWidth));
  fitWords();
  if (typeof ResizeObserver === 'function') new ResizeObserver(fitWords).observe(canvas);
  else listenUntilSwap(window, 'resize', fitWords);

  // --- State --------------------------------------------------------------------
  let phase: Phase = 'idle';
  let run: RunState = createRun();
  let clock = 0;
  const cam: Camera = { x: 380, y: 660, zoom: 1.15 };
  let banner = { text: '', left: 0, color: '#fff' };
  let shake = 0;
  let rain = 0;
  let ringIn = 0;
  let pingIn = 0;
  let tickIn = 0;
  let smokeIn = 0;
  let hurtFlash = 0;
  let blasts: { x: number; y: number; t: number }[] = [];
  /** The arrow's heading, eased so it swings round a corner rather than jumping. */
  let arrowAt: number | null = null;
  let droneShots = 0;
  let onFoot: boolean | null = null;
  let skids: { x: number; y: number; a: number; life: number }[] = [];
  let stains: Stain[] = [];
  /** The DOM test's hand on the wheel; null means the real controls. */
  let devInput: RunInput | null = null;
  const hud = { cash: -1, mult: -1, clock: -1, heat: -1, objective: '' };

  const fx = createEffects({
    gravityScale: 0,
    burstSpeed: 110,
    burstSize: 2,
    burstLife: 0.5,
    floaterSize: 12,
    floaterRise: 24,
    floaterLife: 1.1
  });

  const board = initScoreboard(document.getElementById('highscores'));
  recordEl.textContent = money(board.best());

  const audio = createGameAudio(HOTFIX_MUSIC);
  wireSoundToggles(audio);
  const sound = createCitySound(audio);

  // The door's key, or its button where there is no keyboard to press.
  const doorKey = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches ? '🚪' : 'Enter:';
  const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const brakeBtn = document.getElementById('btn-brake');
  const hornBtn = document.getElementById('btn-horn');
  const controls = createControls(canvas, hidpi.toLogical, listenUntilSwap, () => phase === 'play', {
    action: document.getElementById('btn-action'),
    handbrake: brakeBtn,
    horn: hornBtn
  });

  releasePointerFocus(root);

  // --- Helpers --------------------------------------------------------------------
  const say = (text: string, color = '#f8fafc', seconds = 1.8) => {
    banner = { text, left: seconds, color };
  };
  /** How loud something at a point is from where the player stands: 1 beside them, 0 out of earshot. */
  const near = (x: number, y: number, range = 460): number => {
    const p = playerPos(run);
    return Math.max(0, 1 - Math.hypot(x - p.x, y - p.y) / range);
  };

  function bankScore() {
    const { best, newRecord } = board.bank(run.cash);
    if (newRecord) showToast(`🏅 ${ui('newRecord')}`);
    recordEl.textContent = money(best);
  }

  function objectiveText(): string {
    const job = run.job;
    if (!job) return ui(run.phoneWait > 0 ? 'objWait' : 'objPhone');
    const stage = job.def.stages[job.stage];
    if (stage.type === 'goto') {
      // Spanish and Catalan run "a el" together, and Catalan "a els" as well.
      return fill(ui('objGoto'), { place: strings.places[stage.place] }).replace(/ a (els?) /, (_, el) => (el === 'el' ? ' al ' : ' als '));
    }
    if (stage.type === 'sweep') return fill(ui('objSweep'), { places: job.remaining.map(id => strings.places[id]).join(' · ') });
    if (stage.type === 'squash') return fill(ui('objSquash'), { n: job.count });
    if (stage.type === 'purge') return fill(ui('objPurge'), { n: job.count });
    if (stage.type === 'collect') return fill(ui(run.player.car ? 'objCollectCar' : 'objCollect'), { n: job.count });
    return ui('objSonar');
  }

  /** Lights a readout for a moment, for something it has just been given. */
  function flash(readout: HTMLElement) {
    readout.classList.remove('gained');
    // Read between the two, or a flash still running would not start again.
    void readout.offsetWidth;
    readout.classList.add('gained');
  }

  function updateHud() {
    if (hud.cash !== run.cash) {
      hud.cash = run.cash;
      cashEl.textContent = money(run.cash);
    }
    if (hud.mult !== run.mult) {
      hud.mult = run.mult;
      multEl.textContent = `×${run.mult}`;
    }
    const seconds = Math.ceil(run.clock);
    if (hud.clock !== seconds) {
      hud.clock = seconds;
      clockEl.textContent = formatClock(seconds);
      clockEl.classList.toggle('urgent', seconds <= 10);
    }
    const level = heatLevel(run);
    if (hud.heat !== level) {
      hud.heat = level;
      heatEl.textContent = level ? '🚨'.repeat(level) : '—';
    }
    const text = objectiveText();
    if (hud.objective !== text) {
      hud.objective = text;
      objectiveEl.textContent = text;
    }
  }

  // --- Run lifecycle ------------------------------------------------------------------
  function startRun() {
    run = createRun(Math.floor(Math.random() * 1_000_000));
    fx.clear();
    skids = [];
    stains = [];
    blasts = [];
    arrowAt = null;
    banner.left = 0;
    shake = 0;
    droneShots = 0;
    onFoot = null;
    setHint();
    rain = 0;
    cam.x = run.player.x;
    cam.y = run.player.y;
    cam.zoom = 1.45;
    board.beginRun();
    recordEl.textContent = money(board.best());
    controls.release();
    phase = 'play';
    audio.setDanger(false);
    audio.setPaused(false);
    audio.start();
    say(DISTRICT_NAMES[run.district], '#fde68a', 2.4);
    updateHud();
  }

  function endRun() {
    phase = 'over';
    setHint();
    controls.release();
    sound.quiet();
    if (!audio.playEnding(ENDING)) {
      audio.playSfx('gameover');
      audio.stop();
    }
    bankScore();
    updateHud();
    finalScoreEl.textContent = money(run.cash);
    finalJobsEl.textContent = `${run.jobsDone}`;
    finalBugsEl.textContent = `${run.squashed}`;
    overOverlay.style.display = 'flex';
    board.show(run.cash);
  }

  function handleEvents(events: RunEvent[]) {
    for (const ev of events) {
      switch (ev.type) {
        case 'cash':
          fx.floater(ev.x, ev.y - 12, `+${money(ev.amount)}`, '#fde047', ev.amount >= 200 ? { size: 17, glow: true, life: 1.6 } : {});
          bankScore();
          break;
        case 'crash': {
          const level = Math.min(1, ev.speed / 220) * near(ev.x, ev.y);
          sound.play(ev.speed > 110 ? 'crash' : 'bump', level);
          fx.burst(ev.x, ev.y, ev.speed > 110 ? 10 : 4, '#fde68a', { speed: 60 + ev.speed * 0.5, life: 0.3, size: 1.5 });
          if (ev.player) shake = Math.max(shake, Math.min(9, ev.speed / 26));
          break;
        }
        case 'squash':
          stains.push({ x: ev.x, y: ev.y, life: 30 });
          sound.play('squash');
          fx.burst(ev.x, ev.y, 9, ev.gold ? '#facc15' : '#84cc16', { speed: 90, life: 0.4, size: 2 });
          break;
        case 'dive':
          sound.play('yelp', near(ev.x, ev.y, 300));
          break;
        case 'enter':
        case 'exit':
          sound.play('door');
          break;
        case 'jack':
          fx.floater(run.player.x, run.player.y - 16, ui('oi'), '#fca5a5');
          break;
        case 'job': {
          const job = strings.jobs[ev.id];
          // On a phone the whole brief would sit over the road: the title goes there and the rest under the buttons.
          if (canvas.clientWidth < 520) showToast(`📟 ${job.title}`);
          else showBrief(`📟 ${job.title}: ${job.brief}`);
          setHint(`📟 ${job.title}: ${job.brief}`);
          if (!audio.playStinger(STINGERS.job)) audio.playSfx('blip');
          break;
        }
        case 'stage':
          sound.play('checkpoint');
          break;
        case 'jobDone':
          setHint();
          say(`${strings.jobs[ev.id].title} ✓`, '#86efac', 2.2);
          // Clear of the money, which rises from the same spot.
          fx.floater(playerPos(run).x, playerPos(run).y - 34, `+${JOB_BONUS_SECONDS}s`, '#86efac', { size: 14, life: 1.6 });
          flash(clockEl);
          if (hud.mult !== run.mult) flash(multEl);
          sound.play('cash');
          if (!audio.playStinger(STINGERS.done)) audio.playSfx('score');
          fx.burst(playerPos(run).x, playerPos(run).y, 26, '#fde047', { speed: 170, life: 0.8, size: 2.5, glow: true });
          break;
        case 'jobFailed':
          setHint();
          showToast(`⌛ ${fill(ui('jobFailed'), { job: strings.jobs[ev.id].title })}`);
          if (!audio.playStinger(STINGERS.failed)) audio.playSfx('hit');
          break;
        case 'heat':
          audio.setDanger(ev.level >= 2);
          break;
        case 'busted':
          say(ui('busted'), '#93c5fd', 2.6);
          showToast(`🚓 ${ui('bustedDesc')}`);
          sound.play('whistle');
          if (!audio.playStinger(STINGERS.busted)) audio.playSfx('hit');
          cam.x = run.player.x;
          cam.y = run.player.y;
          break;
        case 'burning':
          showToast(`🔥 ${ui('burning')}`);
          break;
        case 'explode': {
          const level = near(ev.x, ev.y, 700);
          sound.play('explode', level);
          blasts.push({ x: ev.x, y: ev.y, t: 0 });
          shake = Math.max(shake, 14 * level);
          fx.burst(ev.x, ev.y, 34, '#fb923c', { speed: 220, life: 0.7, size: 3.5, glow: true });
          fx.burst(ev.x, ev.y, 16, '#fef3c7', { speed: 110, life: 0.4, size: 2.5 });
          stains.push({ x: ev.x, y: ev.y, life: 60, burnt: true });
          break;
        }
        case 'wrecked':
          showToast(`💥 ${ui('wrecked')}`);
          break;
        case 'rain':
          if (ev.on) showToast(`🌧️ ${ui('rain')}`);
          break;
        case 'wash':
          sound.play('wash');
          showToast(`🫧 ${ui('washed')}`);
          fx.burst(playerPos(run).x, playerPos(run).y, 24, '#e0f2fe', { speed: 80, life: 0.9, size: 3 });
          break;
        case 'collect':
          sound.play('checkpoint');
          fx.floater(ev.x, ev.y - 10, PENGUIN, '#fff', { size: 16 });
          break;
        case 'checkpoint':
          sound.play('checkpoint');
          fx.floater(ev.x, ev.y - 14, '✓', '#86efac', { size: 20, glow: true });
          break;
        case 'bump':
          fx.floater(playerPos(run).x, playerPos(run).y - 18, ui('ahem'), '#e2e8f0');
          break;
        case 'district':
          say(DISTRICT_NAMES[ev.id], '#fde68a', 2.2);
          break;
        case 'horn':
          sound.play('horn');
          break;
        case 'shot':
          sound.play(ev.weapon);
          fx.emit({ x: ev.x, y: ev.y, vx: Math.cos(ev.angle) * 30, vy: Math.sin(ev.angle) * 30, life: 0.07, maxLife: 0.07, color: '#fef9c3', size: ev.weapon === 'rocket' ? 7 : 4.5, shape: 'circle' });
          break;
        case 'hit':
          sound.play('bump', 0.5 * near(ev.x, ev.y));
          fx.burst(ev.x, ev.y, 5, '#fde68a', { speed: 110, life: 0.22, size: 1.6 });
          break;
        case 'wreck':
          if (ev.cop) say(ui('copWreck'), '#93c5fd', 1.8);
          break;
        case 'pickup':
          sound.play('pickup');
          fx.burst(ev.x, ev.y, 10, '#fef9c3', { speed: 80, life: 0.4, size: 2 });
          if (ev.kind !== 'bash') fx.floater(ev.x, ev.y - 14, ev.kind === 'coffee' ? '+50' : ui(`gun_${ev.kind}`), '#fef9c3', { size: 13 });
          break;
        case 'zap':
          sound.play('zap', near(ev.x, ev.y));
          fx.burst(ev.x, ev.y, 16, '#93c5fd', { speed: 150, life: 0.5, size: 2.5, glow: true });
          fx.burst(ev.x, ev.y, 8, '#475569', { speed: 70, life: 0.8, size: 3 });
          break;
        case 'hurt':
          sound.play('hurt');
          shake = Math.max(shake, 4);
          hurtFlash = 0.25;
          break;
        case 'wasted':
          say(ui('wasted'), '#fca5a5', 2.6);
          showToast(`🏥 ${ui('wastedDesc')}`);
          if (!audio.playStinger(STINGERS.busted)) audio.playSfx('hit');
          cam.x = run.player.x;
          cam.y = run.player.y;
          break;
        case 'bash':
          if (ev.state === 'start') {
            say(ui('bash'), '#fdba74', 2.2);
            showToast(`🪲 ${ui('bashStart')}`);
          } else if (ev.state === 'done') {
            say(ui('bashDone'), '#86efac', 2.2);
            sound.play('cash');
          } else showToast(`🪲 ${ui('bashOver')}`);
          break;
        case 'warn':
          showToast(`⏰ ${ui('warn')}`);
          break;
        case 'over':
          endRun();
          break;
      }
    }
  }

  // --- Pause -------------------------------------------------------------------------
  function setPaused(on: boolean) {
    if (on && phase === 'play') {
      phase = 'paused';
      controls.release();
      sound.quiet();
      audio.setPaused(true);
    } else if (!on && phase === 'paused') {
      phase = 'play';
      audio.setPaused(false);
    }
  }
  const togglePause = () => setPaused(phase === 'play');
  listenUntilSwap(document, 'keydown', e => {
    // A held key repeats, and a repeat would resume what the press paused.
    if (e.repeat) return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') togglePause();
  });
  // A hidden tab pauses the shift. `visibilitychange` is a document event the
  // engine's `listenUntilSwap` (typed on window events) does not cover, so it
  // retires itself the same way by hand.
  const onVisibility = () => {
    if (document.hidden) setPaused(true);
  };
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('astro:before-swap', () => document.removeEventListener('visibilitychange', onVisibility), {
    once: true
  });
  (canvas.closest('.game-area') ?? canvas).addEventListener('pointerdown', () => {
    if (phase === 'paused') setPaused(false);
  });
  document.getElementById('pause-btn')?.addEventListener('click', togglePause);
  // Alt-tabbing away without hiding the tab would leave a held key latched.
  listenUntilSwap(window, 'blur', () => controls.release());

  // --- Loop ----------------------------------------------------------------------------
  function followCamera(dt: number) {
    const car = run.player.car;
    const p = playerPos(run);
    const vx = car ? car.vx : 0;
    const vy = car ? car.vy : 0;
    const speed = car ? carSpeed(car) : 0;
    // Look ahead of a moving car, and pull back as it gathers speed.
    const wantZoom = car ? 1.2 - Math.min(1, speed / 240) * 0.38 : 1.45;
    cam.zoom += (wantZoom - cam.zoom) * Math.min(1, dt * 2);
    const k = Math.min(1, dt * 5);
    cam.x += (p.x + vx * 0.35 - cam.x) * k;
    cam.y += (p.y + vy * 0.35 - cam.y) * k;
    const halfW = VIEW_W / 2 / cam.zoom;
    const halfH = VIEW_H / 2 / cam.zoom;
    cam.x = Math.min(WORLD_W - halfW, Math.max(halfW, cam.x));
    cam.y = Math.min(WORLD_H - halfH, Math.max(halfH, cam.y));
  }

  function ambience(dt: number) {
    const car = run.player.car;
    rain += ((run.raining ? 1 : 0) - rain) * Math.min(1, dt * 0.8);
    let siren = 0;
    for (const c of run.cars) if (c.driver === 'cop') siren = Math.max(siren, 0.25 + 0.75 * near(c.x, c.y, 520));
    sound.drive({
      engine: car ? carSpeed(car) / CAR_SPECS[car.kind].top : null,
      skid: car ? car.slide / 90 : 0,
      siren,
      rain
    });

    // Tyre marks behind a sliding car, smoke off a hurt one.
    for (const c of run.cars) {
      if (c.dead || c.slide < 55 || carSpeed(c) < 40) continue;
      skids.push({ x: c.x - Math.cos(c.angle) * 8, y: c.y - Math.sin(c.angle) * 8, a: c.angle, life: 14 });
    }
    if (skids.length > 420) skids.splice(0, skids.length - 420);
    for (const s of skids) s.life -= dt;
    for (const s of stains) s.life -= dt;
    skids = skids.filter(s => s.life > 0);
    stains = stains.filter(s => s.life > 0);
    smokeIn -= dt;
    if (smokeIn <= 0) {
      smokeIn = 0.09;
      for (const c of run.cars) {
        const hurt = c.hp / CAR_SPECS[c.kind].hp;
        if (c.dead > 6 || hurt > 0.4) continue;
        const flame = c.burning > 0;
        fx.emit({
          x: c.x + Math.cos(c.angle) * 8,
          y: c.y + Math.sin(c.angle) * 8,
          vx: (Math.random() - 0.5) * 16,
          vy: -18 - Math.random() * 14,
          life: 0.8,
          maxLife: 0.8,
          color: flame ? (Math.random() < 0.5 ? '#fb923c' : '#facc15') : '#78716c',
          size: flame ? 3.5 : 3,
          shape: 'circle'
        });
      }
    }

    // The phone boxes ring when there is a job to be had, louder the nearer the box.
    const goal = objective(run);
    ringIn -= dt;
    if (goal.phone && goal.points.length && ringIn <= 0) {
      ringIn = 2.2;
      const nearest = nearestObjective(run);
      if (nearest) sound.play('ring', near(nearest.x, nearest.y, 420));
    }
    // The sonar job: pings that quicken and climb as the kit gets nearer.
    const signal = sonarSignal(run);
    pingIn -= dt;
    if (signal > 0 && pingIn <= 0) {
      pingIn = 1.5 - signal * 1.28;
      sound.play('ping', 1, signal);
    }
    tickIn -= dt;
    if (run.clock <= 10 && tickIn <= 0) {
      tickIn = 1;
      sound.play('tick');
    }
  }

  function update(dt: number) {
    clock += dt;
    banner.left = Math.max(0, banner.left - dt);
    shake = Math.max(0, shake - 34 * dt);
    hurtFlash = Math.max(0, hurtFlash - dt);
    for (const b of blasts) b.t += dt * 1.15;
    blasts = blasts.filter(b => b.t < 1);
    fx.update(dt);
    if (phase === 'idle') {
      // Behind the start card the camera strolls between the castle, the park and the basilica.
      const t = still ? 0 : clock * 0.06;
      cam.zoom = 1.15;
      cam.x = 640 - Math.cos(t) * 260;
      cam.y = 660 + Math.sin(t * 1.4) * 90;
    }
    if (phase !== 'play') return;
    handleEvents(tickRun(run, devInput ?? controls.read(), dt));
    if (phase !== 'play') return;
    // The drones' own fire: a sound for each new hostile shot in the air.
    const hostile = run.shots.filter(s => s.hostile).length;
    if (hostile > droneShots) sound.play('droneShot');
    droneShots = hostile;
    // The middle and right touch buttons change their faces with what they do.
    const foot = !run.player.car;
    if (foot !== onFoot) {
      onFoot = foot;
      if (brakeBtn) {
        brakeBtn.textContent = foot ? '🔫' : '🛑';
        brakeBtn.setAttribute('aria-label', ui(foot ? 'fire' : 'brake'));
      }
      if (hornBtn) {
        hornBtn.textContent = foot ? '🔁' : '📣';
        hornBtn.setAttribute('aria-label', ui(foot ? 'swap' : 'horn'));
      }
    }
    followCamera(dt);
    ambience(dt);
    updateHud();
  }

  function render() {
    ctx.fillStyle = '#2fa5dc';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const [jx, jy] = shake > 0 && !still ? [Math.round((Math.random() - 0.5) * 2 * shake), Math.round((Math.random() - 0.5) * 2 * shake)] : [0, 0];
    const world = () => {
      ctx.save();
      ctx.translate(VIEW_W / 2, VIEW_H / 2);
      ctx.translate(jx, jy);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);
    };
    world();
    city.draw(ctx, cam);
    // Everything that wobbles, flickers or flashes in place reads this clock, stopped for anyone who
    // has asked for less motion; what the run moves still moves.
    const idle = still ? 0 : clock;
    const dusk = Math.min(1, run.time / DUSK_SECONDS);
    const { sun, night } = lightAt(dusk);
    drawLife(ctx, cam, idle);
    const view = viewOf(cam);
    const seen = (p: Point) => inView(view, p.x, p.y);

    for (const s of stains) if (seen(s)) drawStain(ctx, s);
    ctx.fillStyle = 'rgba(40, 26, 44, 0.3)';
    for (const s of skids) {
      const ox = -Math.sin(s.a) * 5;
      const oy = Math.cos(s.a) * 5;
      ctx.fillRect(s.x + ox - 1.5, s.y + oy - 1.5, 3, 3);
      ctx.fillRect(s.x - ox - 1.5, s.y - oy - 1.5, 3, 3);
    }

    drawDusk(ctx, view, dusk, 0.8);
    city.drawNight(ctx, cam, night);

    const level = heatLevel(run);
    for (const wash of CITY.washes) drawWash(ctx, wash, idle, level > 0);
    const goal = objective(run);
    const ringing = phase !== 'idle' && goal.phone && goal.points.length > 0;
    for (const phone of CITY.phones) drawPhone(ctx, phone, ringing, idle);
    if (!goal.phone && !goal.hidden) {
      const stage = run.job?.def.stages[run.job.stage];
      const small = stage?.type === 'squash' || stage?.type === 'collect' || stage?.type === 'purge';
      for (const point of goal.points as Point[]) drawMarker(ctx, point, small ? 13 : 44, small ? '#facc15' : '#fde047', idle);
    }

    for (const pickup of run.pickups) if (seen(pickup)) drawPickup(ctx, pickup, idle);
    for (const bug of run.bugs) if (seen(bug)) drawBug(ctx, bug, idle);
    // Whoever is on the move puts the pigeons up; with the clock stopped they are left to their crumbs.
    drawPigeons(ctx, cam, idle, still ? [] : [playerPos(run), ...run.cars.filter(c => Math.hypot(c.vx, c.vy) > 20)]);
    for (const person of run.people) if (seen(person)) drawPerson(ctx, person, rain > 0.5, still ? 0 : run.time);
    for (const car of run.cars) if (seen(car)) drawCar(ctx, car, idle);
    drawPlayer(ctx, run, idle);
    for (const drone of run.drones) drawDrone(ctx, drone, idle);
    drawShots(ctx, run.shots);
    drawSky(ctx, cam, idle, sun * (1 - rain));
    drawDusk(ctx, view, dusk, 0.2);
    if (phase === 'play' && run.lock) drawReticle(ctx, run.lock, idle);
    if (phase === 'play') {
      const door = carToEnter(run);
      const mine = run.player.car;
      if (door) drawPrompt(ctx, `${doorKey} ${ui('getIn')}`, door.x, door.y - 22, words, viewOf(cam, 0));
      else if (mine?.burning) drawPrompt(ctx, `${doorKey} ${ui('getOut')}`, mine.x, mine.y - 24, words, viewOf(cam, 0));
      if (!mine?.burning && !door) drawYou(ctx, playerPos(run).x, playerPos(run).y, idle);
    }
    ctx.restore();

    world();
    drawHeadlights(ctx, run, night);
    drawBeam(ctx, idle, night);
    ctx.restore();
    drawRain(ctx, idle, rain, cam, night);
    // Fire and the sums of money are bright whatever the weather is doing.
    world();
    for (const b of blasts) drawExplosion(ctx, b.x, b.y, b.t);
    drawEffects(ctx, fx);
    ctx.restore();
    drawHurt(ctx, hurtFlash * 2.6);

    if (phase === 'play' || phase === 'paused') {
      const target = goal.hidden ? null : nearestObjective(run);
      if (target) {
        const here = playerPos(run);
        const next = wayTo(here.x, here.y, target.x, target.y, 8);
        const want = Math.atan2(next.y - here.y, next.x - here.x);
        const turn = arrowAt === null ? 0 : Math.atan2(Math.sin(want - arrowAt), Math.cos(want - arrowAt));
        arrowAt = arrowAt === null ? want : arrowAt + turn * 0.18;
        drawArrow(ctx, here, target, arrowAt, cam, goal.phone ? '#f87171' : '#fde047', idle);
      } else arrowAt = null;
      drawMinimap(ctx, run, playerPos(run), goal.hidden ? [] : goal.points, goal.phone, idle);
      drawHud(
        ctx,
        run,
        {
          job: run.job ? strings.jobs[run.job.def.id].title : '',
          banner: banner.text,
          bannerLeft: banner.left,
          bannerColor: banner.color,
          paused: phase === 'paused' ? ui('paused') : '',
          signal: ui('signal'),
          bash: ui('bash')
        },
        sonarSignal(run),
        idle,
        words
      );
      drawStick(ctx, controls.stickOrigin(), controls.stickAt());
    }
  }

  const loop = createGameLoop(update, render);

  startBtn.addEventListener('click', () => {
    startOverlay.style.display = 'none';
    startRun();
  });
  againBtn.addEventListener('click', () => {
    board.hide();
    overOverlay.style.display = 'none';
    startRun();
  });

  updateHud();
  loop.start();

  // A hand on the wheel for the DOM suite and for play-testing bots, only
  // when the page is opened with #dev, as PRIME TIME's `primetimeDev`; retired
  // with the page so a ClientRouter swap cannot leave it pointing at a dead
  // run. Never read by the game itself.
  if (window.location.hash === '#dev') {
    const devWindow = window as unknown as Record<string, unknown>;
    devWindow.hotfixDev = {
      getRun: () => run,
      setInput: (input: RunInput | null) => {
        devInput = input;
      },
      noInput: NO_INPUT
    };
    document.addEventListener('astro:before-swap', () => delete devWindow.hotfixDev, { once: true });
  }
}
