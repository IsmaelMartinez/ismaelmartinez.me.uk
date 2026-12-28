/**
 * PRIME TIME: the arcade's twin-stick cabinet, after Smash TV (1990).
 *
 * The rules live in `run.ts` and its neighbours (DOM-free, played headlessly
 * by the tests); `render.ts` draws, `input.ts` reads the sticks, `sound.ts`
 * and `music.ts` are the ears. This module owns the wiring: the page's
 * elements, the loop, which run event becomes which flash, floater, toast,
 * stinger or HUD write, the scoreboard, and the overlays. It expects the
 * markup in src/pages/[lang]/fun/primetime.astro.
 */
import {
  createEffects,
  createGameAudio,
  createGameLoop,
  createToaster,
  initScoreboard,
  listenUntilSwap,
  mountCabinet,
  wireSoundToggles,
  type EffectsFloater
} from '../engine';
import { CANVAS_H, CANVAS_W } from './arena';
import { createFramebuffer } from './framebuffer';
import { RESULT, TITLE, cardCanvas, drawResult, drawTitle } from './title';
import { ENEMIES } from './enemies';
import { DOME_KEYS, ITEMS, type ItemId } from './items';
import { createTwinStick } from './input';
import { ENDINGS, PRIMETIME_MUSIC, SCENES, STINGERS } from './music';
import {
  ENEMY_COLOR,
  CORPSE_SECONDS,
  drawBanner,
  drawBossBar,
  drawCorpses,
  drawPlayerDeath,
  createFloor,
  type Corpse,
  drawDomeHud,
  drawDoorContents,
  drawDoors,
  drawEnemies,
  drawItems,
  drawMap,
  drawParticles,
  drawPaused,
  drawPlayer,
  drawShock,
  drawShots,
  drawSticks,
  drawFloaters,
  lookAt,
  shadeFor,
  drawWhiteout,
  floaterBox
} from './render';
import { CIRCUITS } from './rooms';
import {
  DOME_THEME,
  FEED,
  THEMES,
  themeFor,
  bakeSet,
  buildSet,
  createCrowd,
  createPops,
  drawBulbs,
  drawCameras,
  drawConfetti,
  drawFloorLights,
  drawRunwayLights,
  drawScreens,
  drawSpot,
  type StudioSet,
  type StudioTheme
} from './scene';
import { NO_INPUT, createRun, tickRun, type HostLine, type RunEvent, type RunInput, type RunState } from './run';
import { createHost } from './host';
import { createArenaSound } from './sound';
import type { WeaponId } from './weapons';

type Phase = 'idle' | 'play' | 'paused' | 'over';

/** Seconds a host line stays up. */
const BANNER_SECONDS = 1.8;
/** Seconds the muzzle flash lasts after a shot. */
const FLASH_SECONDS = 0.05;
/** Seconds the smart bomb's white takes to clear. */
const WHITEOUT_SECONDS = 0.35;

/** Type size of an ordinary payout; a big one is 20 (`render.ts` sets them in its two faces). */
const FLOATER_SIZE = 13;
const FLOATER_LIFE = 0.7;
/** Payouts closer together than this are shown as one rising total. */
const TALLY_SECONDS = 0.4;
/** How long one total goes on climbing before the next payout starts another, where it was earned. */
const TALLY_LONGEST = 0.9;

export function initPrimeTimeGame(): void {
  const mounted = mountCabinet('primetime-root');
  if (!mounted) return;
  const { root, canvas, el } = mounted;
  const startOverlay = el('start-overlay');
  const overOverlay = el('over-overlay');
  const startBtn = el('start-btn');
  const againBtn = el('again-btn');
  const finalScoreEl = el('final-score');
  const cashEl = el('cash');
  const livesEl = el('lives');
  const keysEl = el('keys');
  const weaponEl = el('weapon');
  const studioEl = el('studio');
  const recordEl = el('record');
  const titleCtx = cardCanvas(root.querySelector('#title-art'), TITLE);
  const resultCtx = cardCanvas(root.querySelector('#over-art'), RESULT);
  const overTitle = el('over-title');
  const overDesc = el('over-desc');

  const t = (key: string): string => root.dataset[key] ?? '';
  const strings = {
    host: {
      welcome: t('tWelcome'),
      bigMoney: t('tBigMoney'),
      bigPrizes: t('tBigPrizes'),
      loveIt: t('tLoveIt'),
      carnage: t('tCarnage'),
      goodLuck: t('tGoodLuck'),
      newCar: t('tNewCar'),
      noKeys: t('tNoKeys'),
      extraLife: t('tExtraLife')
    } satisfies Record<HostLine, string>,
    studio: t('tStudio'),
    studioClear: t('tStudioClear'),
    dome: t('tDome'),
    lastLife: t('tLastLife'),
    paused: t('tPaused'),
    pausedHint: t('tPausedHint'),
    newRecord: t('tNewRecord'),
    gameOver: t('tGameOver'),
    gameOverDesc: t('tGameOverDesc'),
    winner: t('tWinner'),
    winnerDesc: t('tWinnerDesc'),
    weapons: {
      machine: t('tWeaponMachine'),
      spread: t('tWeaponSpread'),
      grenade: t('tWeaponGrenade'),
      rocket: t('tWeaponRocket')
    } satisfies Record<WeaponId, string>,
    gear: {
      shield: t('tItemShield'),
      boots: t('tItemBoots'),
      bomb: t('tItemBomb'),
      life: t('tItemLife')
    } as Partial<Record<ItemId, string>>
  };

  const showToast = createToaster(document.getElementById('toast-area')).show;

  // --- Canvas ------------------------------------------------------------------
  // Everything is drawn into the framebuffer, at the sprites' own size.
  const screen = createFramebuffer(canvas, mounted.ctx);
  const { ctx } = screen;
  let theme: StudioTheme = THEMES[0];
  // A studio is baked the first time it is shown, and kept.
  const sets = new Map<StudioTheme, StudioSet | null>();
  function setFor(t: StudioTheme): StudioSet | null {
    let set = sets.get(t);
    if (set === undefined) sets.set(t, (set = buildSet(t)));
    return set;
  }
  // The other studios are baked behind the start card and the map, a step
  // every few frames, so walking into one never stalls. Whatever is not
  // ready in time is baked on the spot by `setFor`.
  const toBake = [...THEMES.slice(1), DOME_THEME];
  let bake: ReturnType<typeof bakeSet> | null = null;
  let bakeWait = 30;
  function bakeAhead(): void {
    if (!toBake.length || --bakeWait > 0) return;
    bakeWait = 4;
    if (sets.has(toBake[0])) bake = null;
    else {
      bake ??= bakeSet(toBake[0]);
      const step = bake.next();
      if (!step.done) return;
      sets.set(toBake[0], step.value);
      bake = null;
    }
    toBake.shift();
  }
  const floor = createFloor();
  floor.lay(setFor(theme));
  const crowd = createCrowd();
  // The picture on the wall monitor: the live frame round the contestant, half size.
  const feed = document.createElement('canvas');
  feed.width = FEED.w;
  feed.height = FEED.h;
  const feedCtx = feed.getContext('2d');
  if (feedCtx) feedCtx.imageSmoothingEnabled = false;
  let feedAt = -1;
  // A visitor who asked for less motion gets the set, the doors and the prizes
  // held still; the figures and everything else the game says still move.
  const calm = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let splats = 0;
  function setTheme(next: StudioTheme) {
    if (next === theme) return;
    theme = next;
    floor.lay(setFor(theme));
  }

  // --- State --------------------------------------------------------------------
  let phase: Phase = 'idle';
  let run: RunState = createRun();
  let clock = 0;
  let flashT = 0;
  let banner = { text: '', life: 0, colour: '#fff', age: 0 };
  let shock: { x: number; y: number; t: number; radius: number } | null = null;
  /** A white flash over the floor (the smart bomb). */
  let whiteout = 0;
  const pops = createPops();
  /** Seconds since the confetti went up; negative while there is none. */
  let confettiT = -1;
  let confettiCount = 0;
  /** Seconds the audience stays on its feet. */
  let cheer = 0;
  /** Screen shake left, in px. */
  let shake = 0;
  /** Enemies hit in the last few frames, by id, with the clock they stop flashing at. */
  const hitUntil = new Map<number, number>();
  /** Bodies tumbling off the floor. */
  let corpses: Corpse[] = [];
  /** The payout on screen that the next one may be added to. */
  let tally: { floater: EffectsFloater; sum: number; at: number; from: number } | null = null;
  /** The DOM test's hand on the sticks; null means the real ones. */
  let devInput: RunInput | null = null;
  /** Seconds until a won run's overlay goes up; 0 is none pending. */
  let pendingEnd = 0;
  const hud = { cash: -1, lives: -1, keys: -1, weapon: '', studio: -1 };

  const fx = createEffects({
    gravityScale: 0,
    burstSpeed: 120,
    burstSize: 2,
    burstLife: 0.45,
    glowBlur: 0,
    floaterSize: FLOATER_SIZE,
    floaterRise: 26,
    floaterLife: FLOATER_LIFE
  });

  const board = initScoreboard(document.getElementById('highscores'));
  const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;
  recordEl.textContent = dollars(board.best());

  const audio = createGameAudio(PRIMETIME_MUSIC);
  wireSoundToggles(audio);
  const sound = createArenaSound(audio);
  // The presenter's voice: the page's language is the html lang the layout
  // sets from `localeMeta` (`ca` for the cat route), which picks the files.
  const host = createHost(audio, strings.host, document.documentElement.lang || 'en');
  document.addEventListener('astro:before-swap', () => host.dispose(), { once: true });
  // A mute cuts the sounding line so the floor is free for the next one;
  // listening after `wireSoundToggles` reads the state the click just set.
  document.getElementById('sfx-btn')?.addEventListener('click', () => host.refresh());

  const surface = canvas.closest<HTMLElement>('.game-area') ?? canvas;
  const sticks = createTwinStick(surface, screen.toLogical, listenUntilSwap, () => phase === 'play');

  // --- Helpers --------------------------------------------------------------------
  function say(text: string, colour = theme.trim) {
    banner = { text, life: BANNER_SECONDS, colour, age: 0 };
  }

  function throwConfetti(count: number) {
    confettiT = 0;
    confettiCount = count;
    cheer = Math.max(cheer, 4);
  }

  function bankScore() {
    const { best, newRecord } = board.bank(run.cash);
    if (newRecord) showToast(`🏅 ${strings.newRecord}`);
    recordEl.textContent = dollars(best);
  }

  function updateHud() {
    if (hud.cash !== run.cash) {
      hud.cash = run.cash;
      cashEl.textContent = dollars(run.cash);
    }
    if (hud.lives !== run.lives) {
      hud.lives = run.lives;
      livesEl.textContent = `${run.lives}`;
    }
    if (hud.keys !== run.keys) {
      hud.keys = run.keys;
      // Past the number that opens the prize room they still pay, so they still count.
      keysEl.textContent = `${run.keys}/${DOME_KEYS}`;
      keysEl.classList.toggle('enough', run.keys >= DOME_KEYS);
    }
    const weapon = run.player.weapon === 'machine' ? strings.weapons.machine : `${strings.weapons[run.player.weapon]} ${run.player.ammo}`;
    if (hud.weapon !== weapon) {
      hud.weapon = weapon;
      weaponEl.textContent = weapon;
    }
    const studio = run.phase === 'dome' ? 4 : run.circuit + 1;
    if (hud.studio !== studio) {
      hud.studio = studio;
      studioEl.textContent = run.phase === 'dome' ? '★' : `${studio}`;
    }
  }

  // --- Run lifecycle ------------------------------------------------------------------
  function startRun() {
    run = createRun(Math.floor(Math.random() * 1_000_000));
    fx.clear();
    banner.life = 0;
    shock = null;
    whiteout = 0;
    flashT = 0;
    pendingEnd = 0;
    shake = 0;
    hitUntil.clear();
    corpses = [];
    floor.lay(setFor(theme));
    pops.clear();
    confettiT = -1;
    cheer = 2.5;
    setTheme(themeFor(run, theme));
    board.beginRun();
    recordEl.textContent = dollars(board.best());
    sticks.release();
    phase = 'play';
    audio.setDanger(false);
    audio.setScene(null);
    audio.start();
    say(strings.studio.replace('{n}', '1'));
    host.call('welcome');
    updateHud();
  }

  function endRun(kind: 'over' | 'won') {
    phase = 'over';
    sticks.release();
    if (!audio.playEnding(kind === 'won' ? ENDINGS.winner : ENDINGS.gameOver)) {
      audio.playSfx(kind === 'won' ? 'rescue' : 'gameover');
      audio.stop();
    }
    bankScore();
    updateHud();
    finalScoreEl.textContent = dollars(run.cash);
    if (resultCtx) drawResult(resultCtx, kind === 'won');
    overTitle.textContent = kind === 'won' ? strings.winner : strings.gameOver;
    overDesc.textContent = kind === 'won' ? strings.winnerDesc : strings.gameOverDesc;
    overOverlay.style.display = 'flex';
    board.show(run.cash);
  }

  function handleEvents(events: RunEvent[]) {
    for (const ev of events) {
      switch (ev.type) {
        case 'cash': {
          const big = ev.amount >= 5000;
          bankScore();
          // What lands in one breath is one sum that climbs, not a stack of
          // them over the crowd. Only the words: the run has banked each.
          if (!big && tally && clock - tally.at < TALLY_SECONDS && clock - tally.from < TALLY_LONGEST && fx.floaters.includes(tally.floater)) {
            tally.sum += ev.amount;
            tally.at = clock;
            tally.floater.text = `+${dollars(tally.sum)}`;
            tally.floater.life = FLOATER_LIFE;
            break;
          }
          // Kills land together: a sum that would print over a fresh one takes
          // the nearest free line above it, or below where the ceiling is close.
          const text = `+${dollars(ev.amount)}`;
          const mine = floaterBox(text, big ? 20 : FLOATER_SIZE);
          const line = Math.ceil(mine.h);
          const home = Math.max(16, ev.y - 14);
          const free = (y: number) =>
            y >= 16 &&
            !fx.floaters.some(f => {
              const box = floaterBox(f.text, f.size);
              return f.life > 0.25 && Math.abs(f.x - ev.x) < (box.w + mine.w) / 2 && Math.abs(f.y - y) < (box.h + mine.h) / 2;
            });
          let y = home;
          for (let n = 1; !free(y) && n * line < CANVAS_H; n++) {
            y = [home - n * line, home + n * line].find(at => at < CANVAS_H - 8 && free(at)) ?? y;
          }
          fx.floater(ev.x, y, text, '#ffe95c', big ? { size: 20, life: 1.2 } : {});
          if (!big) tally = { floater: fx.floaters[fx.floaters.length - 1], sum: ev.amount, at: clock, from: clock };
          break;
        }
        case 'kill': {
          const big = ev.kind === 'tank' || ev.kind === 'shrapnel' || ev.kind === 'snake';
          if (ev.kind === 'grunt') floor.splat(ev.x, ev.y, ++splats * 97);
          pops.add('kill', ev.x, ev.y - 4, big ? 1.5 : 1);
          fx.burst(ev.x, ev.y, big ? 14 : 6, ENEMY_COLOR[ev.kind], big ? { speed: 160, life: 0.6, size: 2.5 } : {});
          if (ev.kind in ENEMIES) sound.play(big ? 'bigKill' : 'kill');
          // The body tumbles along the blow, a little faster for the small fry.
          const kick = ev.kind === 'grunt' || ev.kind === 'orb' ? 260 : 140;
          corpses.push({
            kind: ev.kind,
            x: ev.x,
            y: ev.y,
            vx: ev.dx * kick + (Math.random() - 0.5) * 40,
            vy: ev.dy * kick + (Math.random() - 0.5) * 40 - 30,
            t: 0,
            armed: ev.armed,
            kit: run.circuit,
            look: ev.kind === 'grunt' ? lookAt(ev.x, ev.y) : 0,
            spin: Math.random() < 0.5 ? -1 : 1
          });
          if (ev.kind === 'mutoid' || ev.kind === 'scarface' || ev.kind === 'cobra') shake = Math.max(shake, 10);
          break;
        }
        case 'shot':
          flashT = FLASH_SECONDS;
          sound.play(ev.weapon);
          break;
        case 'hit':
          pops.add('hit', ev.x, ev.y);
          hitUntil.set(ev.id, clock + 0.07);
          fx.burst(ev.x, ev.y, 2, '#ff7a1a', { speed: 60, life: 0.2, size: 1.2 });
          if (run.boss && Math.hypot(ev.x - run.boss.x, ev.y - run.boss.y) <= run.boss.r + 8) sound.play('bossHit');
          break;
        case 'blast':
          pops.add('blast', ev.x, ev.y, ev.radius);
          fx.burst(ev.x, ev.y, 26, '#f4511e', { speed: ev.radius * 2.4, life: 0.5, size: 3 });
          fx.burst(ev.x, ev.y, 10, '#ffd21f', { speed: ev.radius * 1.2, life: 0.3, size: 2 });
          sound.play('blast');
          shake = Math.max(shake, 5);
          break;
        case 'pickup': {
          const def = ITEMS[ev.item];
          if (def.worth > 0) {
            sound.play('prize');
            audio.playStinger(ev.item === 'car' ? STINGERS.car : STINGERS.prize);
          } else {
            sound.play('pickup');
            if (ev.item === 'life') audio.playStinger(STINGERS.extraLife);
            const name = def.weapon ? strings.weapons[def.weapon] : strings.gear[ev.item];
            if (name) showToast(name);
          }
          pops.add('prize', ev.x, ev.y, ev.item === 'car' ? 1.9 : 1);
          if (def.worth >= 2500) cheer = Math.max(cheer, 1.6);
          fx.burst(ev.x, ev.y, 10, '#ffb21f', { speed: 90, life: 0.5, size: 2 });
          break;
        }
        case 'death':
          shake = Math.max(shake, 8);
          fx.burst(ev.x, ev.y, 30, '#ef4444', { speed: 180, life: 0.8, size: 3 });
          fx.burst(ev.x, ev.y, 12, '#fbbf24', { speed: 90, life: 0.6, size: 2.5 });
          sound.play('death');
          audio.playStinger(STINGERS.death);
          break;
        case 'respawn':
          shock = { x: ev.x, y: ev.y, t: 0, radius: ev.radius };
          sound.play('respawn');
          if (run.lives === 1) {
            say(strings.lastLife, '#ef4444');
            audio.setDanger(true);
          }
          break;
        case 'roomClear':
          // A boss room's clear is the boss's fall, which has its own phrase;
          // the generic clear stinger would cut it (the clear can also trail
          // the fall by the sweep of the boss's last shots, so the room is
          // read, not the batch).
          if (!CIRCUITS[run.circuit].rooms[run.roomKey].boss) audio.playStinger(STINGERS.roomClear);
          sound.play('doors');
          throwConfetti(CIRCUITS[run.circuit].rooms[run.roomKey].boss ? 320 : 170);
          break;
        case 'host':
          say(strings.host[ev.line], ev.line === 'carnage' ? '#ef4444' : ev.line === 'newCar' ? '#facc15' : theme.trim);
          host.call(ev.line);
          break;
        case 'enterRoom':
          floor.lay(setFor(theme));
          confettiT = -1;
          setTheme(themeFor(run, theme));
          audio.setScene(ev.boss ? SCENES.boss : null);
          // A scene change takes the score out of the danger variant (see
          // Cascade's tune changes), so the last life is asserted again here.
          audio.setDanger(run.lives === 1);
          if (ev.key === CIRCUITS[ev.circuit].start && run.roomsCleared > 0) say(strings.studio.replace('{n}', String(ev.circuit + 1)));
          break;
        case 'bossStage':
          if (run.boss) fx.burst(run.boss.x, run.boss.y, 24, '#ff8a1f', { speed: 200, life: 0.5, size: 2.5 });
          sound.play('bigKill');
          shake = Math.max(shake, 6);
          break;
        case 'bossDown':
          pops.add('blast', ev.x, ev.y, 110);
          for (let i = 0; i < 5; i++) {
            fx.burst(ev.x + (Math.random() - 0.5) * 50, ev.y + (Math.random() - 0.5) * 50, 20, ENEMY_COLOR[ev.kind], { speed: 220, life: 0.9, size: 3 });
          }
          sound.play('bomb');
          audio.playStinger(STINGERS.bossDown);
          break;
        case 'studioClear':
          audio.playStinger(STINGERS.studioClear);
          showToast(strings.studioClear.replace('{n}', String(ev.studio)).replace('{bonus}', ev.bonus.toLocaleString('en-US')));
          if (run.lives > 1) audio.setDanger(false);
          break;
        case 'bomb':
          whiteout = WHITEOUT_SECONDS;
          shake = Math.max(shake, 8);
          sound.play('bomb');
          break;
        case 'dome':
          setTheme(DOME_THEME);
          throwConfetti(260);
          audio.setScene(SCENES.dome);
          audio.setDanger(false);
          say(strings.dome, '#facc15');
          break;
        case 'gameOver':
          endRun('over');
          break;
        case 'won':
          // A win in the same tick as a host line (no keys for the dome)
          // would hide the line under the overlay: let it be read first.
          pendingEnd = Math.max(0.05, banner.life);
          break;
        case 'doorsOpen':
        case 'exit':
          break;
      }
      if (ev.type === 'pickup' && ev.item === 'life' && run.lives > 1) audio.setDanger(false);
    }
  }

  // --- Pause -------------------------------------------------------------------------
  const pauseBtn = document.getElementById('pause-btn');
  function setPaused(on: boolean) {
    if (on && phase === 'play') {
      phase = 'paused';
      sticks.lift();
      audio.setPaused(true);
      host.setPaused(true);
    } else if (!on && phase === 'paused') {
      phase = 'play';
      audio.setPaused(false);
      host.setPaused(false);
    }
    pauseBtn?.setAttribute('aria-pressed', String(phase === 'paused'));
  }
  listenUntilSwap(document, 'keydown', e => {
    // A held key repeats, and a repeat would resume what the press paused.
    if (e.repeat) return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      if (phase === 'play') setPaused(true);
      else if (phase === 'paused') setPaused(false);
    }
  });
  // A hidden tab pauses the show. `visibilitychange` is a document event the
  // engine's `listenUntilSwap` (typed on window events) does not cover, so it
  // retires itself the same way by hand.
  const onVisibility = () => {
    if (!document.hidden) return;
    setPaused(true);
    // A key that comes up while the tab is away is never heard of.
    sticks.release();
  };
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('astro:before-swap', () => document.removeEventListener('visibilitychange', onVisibility), {
    once: true
  });
  // A tap on the pause card resumes, for a touch player with no P key; the
  // header's pause button is their way in. Heard after the sticks, so that the
  // tap is not also a thumb on one of them.
  surface.addEventListener('pointerdown', () => {
    if (phase === 'paused') setPaused(false);
  });
  pauseBtn?.addEventListener('click', () => {
    if (phase === 'play') setPaused(true);
    else if (phase === 'paused') setPaused(false);
  });
  // Another window in front of this one gets the keys, though the tab is still
  // in sight: the show waits, and a key held on the way out is not left down.
  listenUntilSwap(window, 'blur', () => {
    setPaused(true);
    sticks.release();
  });

  // --- Loop ----------------------------------------------------------------------------
  function update(dt: number) {
    clock += dt;
    flashT = Math.max(0, flashT - dt);
    banner.life = Math.max(0, banner.life - dt);
    banner.age += dt;
    cheer = Math.max(0, cheer - dt);
    if (confettiT >= 0) confettiT += dt;
    pops.update(dt);
    whiteout = Math.max(0, whiteout - dt);
    if (shock) shock.t += dt;
    shake = Math.max(0, shake - 30 * dt);
    for (const c of corpses) {
      c.t += dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vx *= 1 - 3 * dt;
      c.vy *= 1 - 3 * dt;
    }
    corpses = corpses.filter(c => c.t < CORPSE_SECONDS);
    for (const [id, until] of hitUntil) if (until <= clock) hitUntil.delete(id);
    fx.update(dt);
    if (phase !== 'play') return;
    if (pendingEnd > 0) {
      pendingEnd -= dt;
      if (pendingEnd <= 0) {
        pendingEnd = 0;
        endRun('won');
      }
      return;
    }
    const input = devInput ?? sticks.read(run.player);
    handleEvents(tickRun(run, input, dt));
    updateHud();
  }

  function render() {
    // The shake moves the whole frame; the gap it opens at the edge is dark.
    const still = calm?.matches ?? false;
    const onMap = run.phase === 'map';
    setTheme(themeFor(run, theme));
    const shaking = shake > 0 && !still && !onMap;
    const set = setFor(theme);
    if (phase !== 'play' || onMap) bakeAhead();
    if (shaking || !set) {
      ctx.fillStyle = theme.dark;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }
    if (shaking) {
      ctx.save();
      ctx.translate(Math.round((Math.random() - 0.5) * 2 * shake), Math.round((Math.random() - 0.5) * 2 * shake));
    }
    shadeFor(theme);
    const setClock = still ? 0 : clock;
    const cheering = cheer > 0 || run.phase === 'dome';
    const wallTaken = run.phase === 'dome' || run.boss !== null;
    floor.draw(ctx);
    if (!onMap) {
      drawFloorLights(ctx, setClock, theme, floor.glow);
      drawSpot(ctx, floor.lit, run.alive ? run.player : null);
    }
    crowd.drawBack(ctx, setClock, cheering, !still);
    drawBulbs(ctx, setClock, theme, cheering, 'floor');
    drawScreens(ctx, setClock, theme, still ? null : feed);
    if (!onMap) {
      drawRunwayLights(ctx, setClock, run.phase === 'room' && run.schedule.length > 0);
      drawDoors(ctx, run, setClock, theme, !still);
      drawDoorContents(ctx, run);
      // Confetti that is down lies under everyone's feet.
      if (confettiT >= 0) drawConfetti(ctx, still ? 60 : confettiT, confettiCount);
      // With a boss's bar or the dome's own board along the wall, the host's sign hangs behind the fight instead.
      if (wallTaken) drawBanner(ctx, banner.text, banner.life, banner.colour, CANVAS_H / 2 - 100, still ? 1 : banner.age, setClock);
      drawItems(ctx, run.items, clock, setClock);
      drawShock(ctx, shock);
      pops.draw(ctx, 'under');
      drawCorpses(ctx, corpses);
      const flashes = new Set<number>();
      for (const [id, until] of hitUntil) if (until > clock) flashes.add(id);
      drawEnemies(ctx, run, clock, flashes);
      // Fire over the crowd, but never over what can kill him, or him.
      pops.draw(ctx, 'over');
      drawShots(ctx, run, clock);
      drawPlayer(ctx, run, clock, flashT);
      drawPlayerDeath(ctx, run, clock);
      drawParticles(ctx, fx);
      if (feedCtx && Math.floor(clock * 10) !== feedAt) {
        feedAt = Math.floor(clock * 10);
        const x = Math.max(0, Math.min(CANVAS_W - FEED.w * 2, Math.round(run.player.x) - FEED.w));
        const y = Math.max(0, Math.min(CANVAS_H - FEED.h * 2, Math.round(run.player.y) - FEED.h - 4));
        feedCtx.drawImage(ctx.canvas, x, y, FEED.w * 2, FEED.h * 2, 0, 0, FEED.w, FEED.h);
      }
    }
    // The near side of the room stands in front of all of it.
    if (set) ctx.drawImage(set.front, 0, 0);
    drawBulbs(ctx, setClock, theme, cheering, 'rail');
    crowd.drawFront(ctx, setClock, cheering);
    drawCameras(ctx, setClock, still ? { x: CANVAS_W / 2, y: CANVAS_H / 2 } : run.player);
    if (onMap) drawMap(ctx, run, { studio: strings.studio, dome: strings.dome }, theme, !still);
    else {
      // Otherwise it hangs on the back wall over the marquee, clear of the floor.
      if (!wallTaken) drawBanner(ctx, banner.text, banner.life, banner.colour, 20, still ? 1 : banner.age, setClock);
      drawFloaters(ctx, fx, run.player);
      drawBossBar(ctx, run);
      if (run.phase === 'dome') drawDomeHud(ctx, run, { studio: strings.studio, dome: strings.dome });
      drawWhiteout(ctx, whiteout, WHITEOUT_SECONDS);
      drawSticks(ctx, sticks.move, sticks.fire);
    }
    if (shaking) ctx.restore();
    if (phase === 'paused') drawPaused(ctx, strings.paused, strings.pausedHint);
    if (titleCtx && startOverlay.style.display !== 'none') drawTitle(titleCtx, setClock);
    screen.present();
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

  // A hand on the sticks for the DOM suite and for play-testing bots, only
  // when the page is opened with #dev, as Cascade's `cascadeDev`; retired
  // with the page so a ClientRouter swap cannot leave it pointing at a dead
  // run. Never read by the game itself.
  if (window.location.hash === '#dev') {
    const devWindow = window as unknown as Record<string, unknown>;
    devWindow.primetimeDev = {
      getRun: () => run,
      setInput: (input: RunInput | null) => {
        devInput = input;
      },
      noInput: NO_INPUT
    };
    document.addEventListener('astro:before-swap', () => delete devWindow.primetimeDev, { once: true });
  }
}
