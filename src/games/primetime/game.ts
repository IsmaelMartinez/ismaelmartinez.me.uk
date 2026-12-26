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
  createStaticLayer,
  createToaster,
  initScoreboard,
  listenUntilSwap,
  mountCabinet,
  setupHiDpiCanvas,
  wireSoundToggles
} from '../engine';
import { CANVAS_H, CANVAS_W } from './arena';
import { ENEMIES } from './enemies';
import { ITEMS, type ItemId } from './items';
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
  drawPaused,
  drawPlayer,
  drawShock,
  drawShots,
  drawSticks,
  drawFloaters,
  floaterBox
} from './render';
import { CIRCUITS } from './rooms';
import {
  DOME_THEME,
  THEMES,
  createCrowd,
  createPops,
  drawBulbs,
  drawCameras,
  drawConfetti,
  drawFloorLights,
  drawRunwayLights,
  drawSpots,
  paintStudio,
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

/** Type size of an ordinary payout; a big one is 20. */
const FLOATER_SIZE = 13;

export function initPrimeTimeGame(): void {
  const mounted = mountCabinet('primetime-root');
  if (!mounted) return;
  const { root, canvas, ctx, el } = mounted;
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
  const overIcon = el('over-icon');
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
  let theme: StudioTheme = THEMES[0];
  const ground = createStaticLayer(CANVAS_W, CANVAS_H, target => paintStudio(target, theme));
  // What a room is played on: the bake above with its gore painted in.
  const floor = createFloor(target => ground.draw(target));
  const crowd = createCrowd();
  const hidpi = setupHiDpiCanvas(canvas, ctx, CANVAS_W, CANVAS_H, {
    onApply: dpr => {
      ground.rebuild(dpr);
      floor.rebuild(dpr);
      crowd.rebuild(dpr);
    }
  });
  // A visitor who asked for less motion gets the set, the doors and the prizes
  // held still; the figures and everything else the game says still move.
  const calm = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let splats = 0;
  function setTheme(next: StudioTheme) {
    if (next === theme) return;
    theme = next;
    ground.rebuild();
    floor.clear();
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
    glowBlur: 6,
    floaterSize: FLOATER_SIZE,
    floaterRise: 26,
    floaterLife: 1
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

  const sticks = createTwinStick(canvas, hidpi.toLogical, listenUntilSwap, () => phase === 'play');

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
      keysEl.textContent = `${run.keys}`;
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

  function themeFor(r: RunState): StudioTheme {
    return r.phase === 'dome' ? DOME_THEME : THEMES[Math.min(THEMES.length - 1, r.circuit)];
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
    floor.clear();
    pops.clear();
    confettiT = -1;
    cheer = 2.5;
    setTheme(themeFor(run));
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
    overIcon.textContent = kind === 'won' ? '🏆' : '📺';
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
              return f.life > 0.35 && Math.abs(f.x - ev.x) < (box.w + mine.w) / 2 && Math.abs(f.y - y) < (box.h + mine.h) / 2;
            });
          let y = home;
          for (let n = 1; !free(y) && n * line < CANVAS_H; n++) {
            y = [home - n * line, home + n * line].find(at => at < CANVAS_H - 8 && free(at)) ?? y;
          }
          fx.floater(ev.x, y, text, '#ffe95c', big ? { size: 20, life: 1.4 } : {});
          bankScore();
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
          floor.clear();
          confettiT = -1;
          setTheme(themeFor(run));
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
          whiteout = 0.5;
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
  function setPaused(on: boolean) {
    if (on && phase === 'play') {
      phase = 'paused';
      sticks.release();
      audio.setPaused(true);
      host.setPaused(true);
    } else if (!on && phase === 'paused') {
      phase = 'play';
      audio.setPaused(false);
      host.setPaused(false);
    }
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
    if (document.hidden) setPaused(true);
  };
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('astro:before-swap', () => document.removeEventListener('visibilitychange', onVisibility), {
    once: true
  });
  // A tap on the pause card resumes, for a touch player with no P key; the
  // header's pause button is their way in.
  canvas.addEventListener('pointerdown', () => {
    if (phase === 'paused') setPaused(false);
  });
  document.getElementById('pause-btn')?.addEventListener('click', () => {
    if (phase === 'play') setPaused(true);
    else if (phase === 'paused') setPaused(false);
  });
  // Alt-tabbing away without hiding the tab would leave a held key latched.
  listenUntilSwap(window, 'blur', () => sticks.release());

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
    // The shake moves the whole frame; the gap it opens at the edge is black.
    const still = calm?.matches ?? false;
    const shaking = shake > 0 && !still && run.phase !== 'map';
    if (shaking) {
      ctx.fillStyle = theme.wallDark;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.save();
      ctx.translate(Math.round((Math.random() - 0.5) * 2 * shake), Math.round((Math.random() - 0.5) * 2 * shake));
    }
    const setClock = still ? 0 : clock;
    const cheering = cheer > 0 || run.phase === 'dome';
    if (run.phase === 'map') ground.draw(ctx);
    else floor.draw(ctx);
    crowd.draw(ctx, setClock, cheering, !still);
    if (run.phase !== 'map') {
      drawFloorLights(ctx, setClock, theme);
      drawSpots(ctx, setClock, theme, run.alive ? run.player : null);
    }
    drawBulbs(ctx, setClock, theme, cheering);
    if (run.phase === 'map') {
      drawMap(ctx, run, { studio: strings.studio, dome: strings.dome }, theme, !still);
    } else {
      drawRunwayLights(ctx, setClock, run.phase === 'room' && run.schedule.length > 0);
      drawDoors(ctx, run, setClock, theme, !still);
      drawDoorContents(ctx, run);
      // Confetti that is down lies under everyone's feet.
      if (confettiT >= 0) drawConfetti(ctx, still ? 60 : confettiT, confettiCount);
      // The host's sign hangs behind the fight: a panel over the middle of the
      // floor would hide the crowd it is shouting about.
      drawBanner(ctx, banner.text, banner.life, banner.colour, undefined, still ? undefined : banner.age);
      drawItems(ctx, run.items, clock, setClock);
      drawShock(ctx, shock);
      pops.draw(ctx, 'under');
      drawCorpses(ctx, corpses);
      const flashes = new Set<number>();
      for (const [id, until] of hitUntil) if (until > clock) flashes.add(id);
      drawEnemies(ctx, run, clock, flashes);
      drawShots(ctx, run, clock);
      drawPlayer(ctx, run, clock, flashT);
      drawPlayerDeath(ctx, run, clock);
      fx.drawParticles(ctx);
      pops.draw(ctx, 'over');
      drawFloaters(ctx, fx);
      drawCameras(ctx, setClock, still ? { x: CANVAS_W / 2, y: CANVAS_H / 2 } : run.player);
      drawBossBar(ctx, run);
      if (run.phase === 'dome') drawDomeHud(ctx, run, { studio: strings.studio, dome: strings.dome });
      if (whiteout > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${whiteout * 1.6})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }
      drawSticks(ctx, sticks.move, sticks.fire);
    }
    if (shaking) ctx.restore();
    if (phase === 'paused') drawPaused(ctx, strings.paused);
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
