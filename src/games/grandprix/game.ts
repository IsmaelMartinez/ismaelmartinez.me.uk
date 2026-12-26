/**
 * The flow: title, season, qualifying, race and back, and the frame that runs
 * while driving. Rules live in the pure modules, pictures in `gl/`, screens in
 * `screens.ts`; this file only decides what happens next.
 */
import './ui.css';
import { listenUntilSwap } from '../engine/listen';
import { createGameAudio } from '../engine/audio';
import { wireSoundToggles } from '../engine/soundButton';
import { clamp, seededRng } from '../engine/math';
import { CIRCUITS, type CircuitId } from './circuits';
import { REDLINE, type DriveInput } from './car';
import { buildTrack, DS, type Track } from './track';
import { TEAMS, PLAYER, type TeamId } from './teams';
import { wantsPit, WHEELS } from './damage';
import { behindWinner, callPit, classification, createSession, putOnTrack, resetPlayer, rivalLap, tickSession, TRACE_STEP, wonBy, type Entry, type Mode, type RaceEvent, type Session } from './race';
import { fromLine, laneOf, pitSide } from './pits';
import { circuitOf, driverById, entriesOf, newCareer, nextSeason, recordRound, seasonOver } from './season';
import { composeInput, KEYS, padSteer, type Pad, type Touch } from './input';
import { loadAssets, type Assets } from './gl/assets';
import { createStage, type Stage } from './gl/stage';
import { VIEWS } from './gl/camera';
import { createHud } from './hud';
import { createRaceSound } from './sound';
import { createSoundtrack } from './soundtrack';
import { fill, h, lapTime, svg } from './dom';
import * as screens from './screens';
import { medalFor, medalTimes, TRIAL_TEAM, type Medal } from './medals';
import { awardMedal, bestLaps, loadCareer, loadForm, loadGhost, loadSettings, medals, offerLap, saveCareer, saveForm, saveSettings } from './records';
import { nextPace } from './form';
import { rains, wetRound } from './weather';
import type { Strings } from './strings';

interface Run {
  kind: 'season' | 'single' | 'trial' | 'demo';
  mode: Mode;
  id: CircuitId;
  s: Session;
  rival: string | null;
  /** The lap to beat, when there is one. */
  goal: number | null;
  ghost: number[] | null;
  medals: Record<Medal, number> | null;
  /** Seconds of the opening shot left. */
  intro: number;
  /** Seconds since the flag. */
  after: number;
  shown: boolean;
  /** Runs it again from the start. */
  again: () => void;
}

const STEP = 1 / 120;
/** Seconds of the opening shot. */
const INTRO = 5.5;
const DEMO: readonly CircuitId[] = ['monza', 'interlagos', 'suzuka', 'spa', 'montmelo'];

/** `pilot` drives in place of the keyboard, for tests that play through the real screens. */
export function initGrandPrix(root: HTMLElement, T: Strings, pilot?: (s: Session) => DriveInput): void {
  if (root.dataset.gameWired) return;
  root.dataset.gameWired = 'true';
  root.classList.add('gp');

  const settings = loadSettings();
  // Only the context, the two mute switches and the small sounds: the music is on record.
  const audio = createGameAudio({ tracks: [] });
  const music = createSoundtrack(audio);
  const sound = createRaceSound(audio);
  const hud = createHud(T);
  hud.el.hidden = true;
  let canvas = h('canvas', { tabindex: '-1', 'aria-hidden': 'true' });
  const holder = h('div', { style: 'display:contents' });
  let stage: Stage | null = null;
  let assets: Assets | null = null;
  let career = loadCareer();
  let track: Track | null = null;
  let built: string | null = null;
  let run: Run | null = null;
  let paused = false;
  let gone = false;
  let carTeam: TeamId = 'verdant';
  let last = 0;
  let flash = 0;
  let fade = 0;
  let clock = 0;
  let heard = false;
  /** The boost is explained until it has been used a few times, and the pits when they are needed. */
  let boosts = 0;
  let boosting = false;
  let nag = 0;
  let spins = 0;
  let toldPits = false;
  let hands: 'keys' | 'pad' | 'touch' = 'keys';

  // ---- hands ----
  const keys = new Set<string>();
  const tapped = new Set<string>();
  const touch: Touch = { steer: 0, gas: false, brake: false, boost: false, active: false, auto: settings.autoGas };
  let padWas: number[] = [];
  const driving = (): boolean => Boolean(run && run.kind !== 'demo' && !paused && holder.childElementCount === 0);
  const pressed = (a: keyof typeof KEYS, code: string): boolean => (KEYS[a] as readonly string[]).includes(code);
  listenUntilSwap(window, 'keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (driving()) {
      const button = (e.target as Element | null)?.closest?.('button');
      // The buttons over the race are worked from the keyboard too; a driving key gives the wheel back.
      if (button && (e.code === 'Enter' || e.code === 'Space')) return;
      if (Object.values(KEYS).some(list => (list as readonly string[]).includes(e.code)) || e.code === 'Enter') {
        e.preventDefault();
        if (!e.repeat) button?.blur();
        if (!e.repeat) act(e.code);
        keys.add(e.code);
        holding('keys');
      }
      return;
    }
    if (pressed('pause', e.code) && paused) {
      e.preventDefault();
      resume();
    } else if (/^Arrow/.test(e.code)) {
      e.preventDefault();
      moveFocus(e.code);
    }
  });
  listenUntilSwap(window, 'keyup', e => void keys.delete(e.code));
  listenUntilSwap(window, 'blur', () => {
    keys.clear();
    if (driving() && run!.s.phase !== 'done') pause();
  });
  listenUntilSwap(document, 'visibilitychange' as keyof WindowEventMap, () => {
    if (document.hidden && driving() && run!.s.phase !== 'done') pause();
  });

  /** The hints name what the player is actually holding. */
  function holding(what: typeof hands): void {
    hands = what;
    // What is left to the thumbs, the automatic throttle above all, is theirs only while they drive.
    touch.active = what === 'touch';
    hud.keys({ keys: T.space, pad: 'B', touch: '' }[what], { keys: 'T', pad: '\u2191', touch: '' }[what]);
  }
  const gasKey = (): string => (hands === 'keys' ? '\u2191' : hands === 'pad' ? 'RT' : T.btnGas);
  const keyFor = (a: 'boost' | 'pit'): string => (hands === 'keys' ? (a === 'boost' ? T.space : 'T') : hands === 'pad' ? (a === 'boost' ? 'B' : '\u2191') : a === 'boost' ? T.btnBoost : T.btnPit);
  function box(): void {
    if (!run?.s.pits || run.s.phase !== 'live') return;
    hud.say(callPit(run.s) ? T.boxing : T.off, 'good', 1.4);
  }

  /** What one press does, once, whichever device it came from. */
  function act(code: string): void {
    if (!run) return;
    if (pressed('pause', code)) return pause();
    if (run.intro > 0) {
      run.intro = 0;
      stage?.cut();
      return;
    }
    if (run.s.phase === 'done') {
      if (run.after > 1) run.after = 99;
      return;
    }
    if (pressed('view', code) && stage) {
      settings.view = VIEWS[(VIEWS.indexOf(stage.rig.view) + 1) % VIEWS.length];
      stage.rig.view = settings.view;
      stage.cut();
      saveSettings(settings);
    } else if (pressed('restart', code) && run.s.phase === 'live') {
      resetPlayer(run.s);
      stage?.cut();
      hud.say(T.resetCar);
    } else if (pressed('pit', code)) box();
    else if (pressed('up', code)) tapped.add('up');
    else if (pressed('down', code)) tapped.add('down');
  }

  /** Arrow keys walk the buttons by where they are on screen. */
  function moveFocus(code: string): void {
    const all = [...holder.querySelectorAll<HTMLElement>('button')].filter(b => b.offsetParent);
    const from = document.activeElement as HTMLElement | null;
    if (!from || !all.includes(from)) return void all[0]?.focus();
    const a = from.getBoundingClientRect();
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code] ?? [0, 0];
    let best: HTMLElement | null = null;
    let score = Infinity;
    for (const b of all) {
      const q = b.getBoundingClientRect();
      const x = q.left + q.width / 2 - a.left - a.width / 2;
      const y = q.top + q.height / 2 - a.top - a.height / 2;
      const along = x * dx + y * dy;
      const off = Math.abs(x * dy) + Math.abs(y * dx);
      if (along > 6 && along + off * 2.2 < score) {
        score = along + off * 2.2;
        best = b;
      }
    }
    if (best) {
      best.focus();
      sound.tick();
    }
  }

  function readPad(): Pad | null {
    let g: Gamepad | null = null;
    try {
      g = [...(navigator.getGamepads?.() ?? [])].find(q => q?.connected) ?? null;
    } catch {
      return null; // A frame may forbid it.
    }
    if (!g) return null;
    const now = g.buttons.map(b => b.value);
    const down = (k: number): boolean => (now[k] ?? 0) > 0.5 && (padWas[k] ?? 0) <= 0.5;
    const menu = !driving();
    if (down(9)) {
      if (menu && paused) resume();
      else if (!menu) pause();
    } else if (menu) {
      if (down(12)) moveFocus('ArrowUp');
      if (down(13)) moveFocus('ArrowDown');
      if (down(14)) moveFocus('ArrowLeft');
      if (down(15)) moveFocus('ArrowRight');
      if (down(0)) (document.activeElement as HTMLElement | null)?.click();
    } else {
      if (now.some(v => v > 0.5) || Math.abs(g.axes[0] ?? 0) > 0.4) holding('pad');
      if (down(12)) box();
      if (down(0) && (run!.intro > 0 || run!.s.phase === 'done')) act('Enter');
      if (down(3)) act('KeyC');
      if (down(8)) act('KeyR');
      if (settings.manual && down(5)) tapped.add('up');
      if (settings.manual && down(4)) tapped.add('down');
    }
    padWas = now;
    return { axes: g.axes, buttons: settings.manual ? now.map((v, k) => (k === 5 ? 0 : v)) : now };
  }
  function rumble(force: number, ms: number): void {
    try {
      for (const g of navigator.getGamepads?.() ?? []) void g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: force, weakMagnitude: force * 0.6 })?.catch(() => {});
    } catch {
      // No motors, no matter.
    }
  }

  // ---- thumbs ----
  const hold = (cls: string, label: string, on: (down: boolean) => void): HTMLElement => {
    const b = h('button', { type: 'button', class: cls }, label);
    const set = (down: boolean) => (e: Event): void => {
      e.preventDefault();
      b.classList.toggle('on', down);
      on(down);
    };
    b.addEventListener('pointerdown', set(true));
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(false));
    return b;
  };
  const knob = h('i');
  const wheel = h('div', { class: 'gp-wheel', role: 'slider', 'aria-label': T.kSteer, 'aria-valuemin': '-1', 'aria-valuemax': '1', 'aria-valuenow': '0' }, h('b', {}, '\u25C0'), h('b', {}, '\u25B6'), knob);
  const turn = (e: PointerEvent): void => {
    e.preventDefault();
    const q = wheel.getBoundingClientRect();
    const at = clamp(((e.clientX - q.left) / q.width) * 2 - 1, -0.72, 0.72);
    touch.steer = padSteer(at / 0.72);
    knob.style.left = `${50 + at * 50}%`;
  };
  wheel.addEventListener('pointerdown', e => {
    wheel.setPointerCapture(e.pointerId);
    wheel.classList.add('on');
    turn(e);
  });
  wheel.addEventListener('pointermove', e => {
    if (wheel.classList.contains('on')) turn(e);
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) wheel.addEventListener(n, () => {
    wheel.classList.remove('on');
    touch.steer = 0;
  });
  const gasBtn = hold('gp-gas', T.btnGas, d => (touch.gas = d));
  const pitBtn = h('button', { type: 'button', class: 'gp-pitb', onclick: () => box() }, T.btnPit);
  const thumbs = h('div', { class: 'gp-touch', hidden: true }, wheel, gasBtn, hold('gp-brake', T.btnBrake, d => (touch.brake = d)), hold('gp-boostb', T.btnBoost, d => (touch.boost = d)), pitBtn);

  // ---- furniture ----
  const icon = (d: string): SVGElement => svg('svg', { viewBox: '0 0 24 24' }, svg('path', { d }));
  const tools = h('div', { class: 'gp-tools' },
    h('button', { type: 'button', id: 'music-btn', 'data-music-on': root.dataset.musicOn, 'data-music-off': root.dataset.musicOff }),
    h('button', { type: 'button', id: 'sfx-btn', 'data-sfx-on': root.dataset.sfxOn, 'data-sfx-off': root.dataset.sfxOff }),
    h('button', { type: 'button', 'aria-label': T.fullscreen, onclick: () => void full() }, icon('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5')),
    h('button', { type: 'button', class: 'gp-hold', 'aria-label': T.kPause, onclick: () => (driving() ? pause() : undefined) }, icon('M8 5v14M16 5v14')));
  root.replaceChildren(canvas, hud.el, thumbs, holder, tools);
  wireSoundToggles(audio);
  holding('keys');
  async function full(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch {
      // Refused: the page stays as it is.
    }
  }
  // Pressed with a pointer it does not keep the keyboard, or the boost key would press it again.
  tools.addEventListener('click', e => {
    if (e.detail > 0) (document.activeElement as HTMLElement | null)?.blur?.();
  });
  root.addEventListener('pointerdown', e => {
    wake();
    if (e.pointerType === 'touch') {
      holding('touch');
      thumbs.hidden = !driving();
      root.classList.add('gp-touching');
    }
    if (driving() && (run!.intro > 0 || run!.s.phase === 'done')) act('Enter');
  });
  listenUntilSwap(window, 'keydown', () => wake());
  /** Sound may only start from a gesture; the first one of any kind does it. */
  function wake(): void {
    if (heard) return;
    heard = true;
    audio.start();
    music.play(run && run.kind !== 'demo' ? 'race' : 'menu');
  }

  function show(el: HTMLElement | null): void {
    holder.replaceChildren(...(el ? [el] : []));
    keys.clear();
    tapped.clear();
    thumbs.hidden = Boolean(el) || !touch.active;
    touch.steer = 0;
    touch.gas = touch.brake = touch.boost = false;
    touch.auto = settings.autoGas;
    gasBtn.hidden = settings.autoGas;
    pitBtn.hidden = !run?.s.pits;
    tools.querySelector<HTMLElement>('.gp-hold')!.hidden = Boolean(el);
    if (!el) {
      (document.activeElement as HTMLElement | null)?.blur?.();
      return;
    }
    (el.querySelector<HTMLElement>('.gp-btn.main') ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }
  const nextPaint = (): Promise<void> => new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));

  // ---- sessions ----
  /** Counts what has been asked for, so that anything overtaken while it loads stands down. */
  let asked = 0;
  /** False when something else was asked for meanwhile, and what was to follow should not. */
  async function begin(kind: Run['kind'], mode: Mode, id: CircuitId, entries: Entry[], o: { rival?: string | null; again: () => void; laps?: number; wet?: boolean }): Promise<boolean> {
    const mine = ++asked;
    const held = (): boolean => !gone && mine === asked;
    const wet = Boolean(o.wet);
    const key = `${id}${wet}`;
    run = null;
    hud.el.hidden = true;
    sound.stop();
    if (built !== key || !track) {
      // For the film as well: the buttons of the race it follows must not be left to press.
      const l = screens.loading(kind === 'demo' ? T.building : CIRCUITS[id].name);
      show(l.el);
      l.set(0.35);
      await nextPaint();
      if (!held()) return false;
      built = '';
      track = buildTrack(id, wet);
      try {
        await stage!.load(track, entries, Math.max(0, entries.findIndex(e => e.player)));
      } catch {
        // The film behind the menu can be done without; a session cannot.
        if (!held()) return false;
        if (kind !== 'demo') show(screens.lost(T, o.again, () => void home()));
        return true;
      }
      if (!held()) return false;
      built = key;
    } else stage!.recast(entries, Math.max(0, entries.findIndex(e => e.player)));
    const difficulty = kind === 'season' ? career!.difficulty : settings.difficulty;
    const s = createSession(track, {
      mode, laps: o.laps ?? settings.laps, entries, difficulty, pace: loadForm()[difficulty], seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
      manual: settings.manual, autoBrake: settings.autoBrake, toll: kind === 'demo' ? 'none' : settings.toll, steady: settings.steady, demo: kind === 'demo'
    });
    const trial = kind === 'trial' ? medalTimes(track) : null;
    const best = bestLaps()[id] ?? null;
    let goal: number | null = null;
    if (trial) {
      const slower = Object.values(trial).filter(v => v < (best ?? Infinity));
      goal = slower.length ? Math.max(...slower) : best;
    }
    if (mode === 'quali') {
      const foe = entriesOf(career!).find(e => e.driver.id === career!.rival);
      if (foe) goal = rivalLap(track, foe, career!.difficulty, seededRng(career!.round * 97 + foe.driver.number), loadForm()[career!.difficulty]);
    }
    run = { kind, mode, id, s, rival: o.rival ?? null, goal, ghost: kind === 'trial' ? loadGhost(id) : null, medals: trial, intro: mode === 'race' && kind !== 'demo' ? INTRO : 0, after: 0, shown: false, again: o.again };
    paused = false;
    flash = 0;
    fade = 0;
    nag = clock + INTRO;
    spins = 0;
    stage!.rig.view = settings.view;
    stage!.cut();
    if (kind === 'demo') {
      // Straight into the pack at speed.
      s.phase = 'live';
      const start = Math.random() * track.length;
      s.cars.forEach((c, k) => {
        const at = start - k * 15;
        const i = Math.floor((((at % track!.length) + track!.length) % track!.length) / DS);
        putOnTrack(track!, c, at, track!.line[i]);
        c.vx = c.profile[i] * 0.94;
        c.offset = 0;
        while (c.gear < 6 && c.vx > c.gear * 15) c.gear++;
      });
      if (heard) music.play('menu');
      return true;
    }
    show(null);
    hud.bind(s, run.rival, goal);
    if (heard) music.play('race');
    if (mode !== 'race') hud.say(CIRCUITS[id].name, 'big', 2.2);
    else if (wet) hud.say(T.wetStart, '', INTRO + 4);
    return true;
  }

  function pause(): void {
    if (!run || paused) return;
    paused = true;
    music.pause(true);
    sound.hush(true);
    show(screens.pause(T, true, resume, () => (unpause(), run!.again()), () => options(() => reopen()), () => (unpause(), leave())));
  }
  function reopen(): void {
    paused = false;
    pause();
  }
  function unpause(): void {
    paused = false;
    music.pause(false);
    sound.hush(false);
  }
  function resume(): void {
    if (!run) return;
    unpause();
    run.s.autoBrake = settings.autoBrake;
    run.s.manual = settings.manual;
    run.s.steady = settings.steady;
    if (stage) stage.rig.view = settings.view;
    stage?.cut();
    show(null);
  }
  function leave(): void {
    if (run?.kind === 'season') void demo().then(held => held && season());
    else void home();
  }

  function onEvent(e: RaceEvent): void {
    const { s, rival } = run!;
    const me = s.cars[s.player];
    const name = (k: number): string => s.cars[k].entry.driver.name;
    switch (e.type) {
      case 'light':
        sound.beep(false);
        break;
      case 'go':
        sound.beep(true);
        sound.cheer(1);
        hud.say(T.go, 'big', 1);
        rumble(0.6, 260);
        break;
      case 'lap': {
        if (e.car !== s.player) break;
        if (!e.clean) hud.say(T.voidLap, 'bad', 2.6);
        else if (s.mode !== 'race' || e.best) lapDone(e.time);
        if (s.mode === 'race' && me.lap + 1 === s.laps) hud.say(T.lastLap, 'good', 2);
        // Said once a visit: half way round the race a stop is still worth making.
        else if (s.wear && !toldPits && me.lap >= 1) {
          toldPits = true;
          hud.say(fill(T.pitHint, { key: keyFor('pit') }), '', 3.4);
        }
        break;
      }
      case 'sector':
        if (e.delta !== null || s.mode !== 'race') hud.sector(e.time, e.delta);
        break;
      case 'finish':
        if (e.car !== s.player || s.mode !== 'race') break;
        hud.say(e.position === 1 ? T.won : fill(T.finished, { n: e.position }), 'big', 4.5);
        sound.cheer(e.position <= 3 ? 1.6 : 0.7);
        flash = e.position <= 3 ? 0.5 : 0.2;
        if (e.position <= 3 && heard) music.play('podium');
        break;
      case 'hit':
        sound.hit(e.force, e.wall);
        stage!.rig.kick(e.force * 0.9);
        rumble(Math.min(1, e.force * 1.3), 90 + 220 * e.force);
        for (let k = 0; k < 3; k++) stage!.fx!.spark(me.x + Math.random() - 0.5, me.y + 0.2, me.z + Math.random() - 0.5, Math.cos(me.a) * me.vx, Math.sin(me.a) * me.vx, Math.round(4 + e.force * 14));
        break;
      case 'pass': {
        const foe = s.cars[e.car].entry.driver.id === rival;
        if (foe) hud.say(fill(e.gained ? T.beatRival : T.lostRival, { name: name(e.car) }), e.gained ? 'good' : 'bad', 2);
        else hud.say(fill(T.gainedPos, { n: me.position }), e.gained ? 'good' : 'bad', 1.1);
        if (e.gained) sound.chime(foe);
        break;
      }
      case 'apex':
        if (e.grade === 'perfect') {
          hud.say(T.perfect, '', 0.8);
          sound.chime(true);
        }
        break;
      case 'spark':
        stage!.fx!.spark(s.cars[e.car].x, s.cars[e.car].y + 0.05, s.cars[e.car].z, Math.cos(me.a) * me.vx, Math.sin(me.a) * me.vx, Math.round(20 * e.force));
        rumble(0.25, 60);
        break;
      case 'broke': {
        stage!.fleet!.shed(e.car, e.part, s.cars[e.car]);
        if (e.car !== s.player) break;
        hud.say(fill(T.broke, { what: (WHEELS as readonly string[]).includes(e.part) ? T.wheel : T[e.part as 'engine'] }), 'bad', 2.2);
        sound.hit(1, true);
        stage!.rig.kick(1);
        nag = clock + 2.6;
        break;
      }
      case 'pit':
        if (e.phase === 'stop' && Math.abs(s.cars[e.car].x - me.x) + Math.abs(s.cars[e.car].z - me.z) < 60) for (const after of [340, 1740]) setTimeout(() => run && sound.gun(), after);
        if (e.car !== s.player) break;
        if (e.phase === 'in') hud.say(me.boxing ? T.pitMark : T.inPits, '', 1.8);
        if (e.phase === 'go') {
          hud.say(touch.active && touch.auto ? T.pitGo : fill(T.pitGas, { key: gasKey() }), 'good', 1.6);
        }
        break;
      case 'splash':
        sound.splash(e.force);
        rumble(e.force * 0.7, 200);
        if (e.force > 0.55) hud.say(T.splash, 'bad', 0.9);
        break;
      case 'missedPit':
        hud.say(T.missedPit, 'bad', 1.8);
        break;
      case 'spun':
        // Twice in a race is enough to be told there is help.
        if (++spins === 2 && !settings.steady && s.mode === 'race') hud.say(T.steadyHint, '', 4);
        break;
      case 'reset':
        hud.say(T.resetCar);
        stage!.cut();
        break;
    }
  }

  let shown = false;
  /** Says what to press when it would help, and no more often than that. */
  function advise(s: Session): void {
    const me = s.cars[s.player];
    if (me.boosting && !boosting && ++boosts === 3) {
      settings.knowsBoost = true;
      saveSettings(settings);
    }
    boosting = me.boosting;
    if (s.phase !== 'live' || me.pit) return;
    // Which side to be on, in time to get there.
    const togo = laneOf(s.track).off - fromLine(s.track, me.place.s);
    const near = me.boxing && togo > 0 && togo < Math.max(170, me.vx * 4);
    if (near && !shown) hud.say(pitSide(s.track) < 0 ? T.pitLeft : T.pitRight, 'good', 3);
    shown = near;
    if (clock < nag) return;
    if (s.wear && !me.boxing && s.laps - me.lap > 1 && (wantsPit(me.health) || me.health.tyres < 0.28)) {
      hud.say(fill(wantsPit(me.health) ? T.carHurt : T.tyresWorn, { key: keyFor('pit') }), 'bad', 3);
      nag = clock + 22;
    } else if (!settings.knowsBoost && me.boost > 0.3 && me.vx > 45 && Math.abs(me.steer) < 0.15 && !me.boosting) {
      hud.say(fill(T.boostReady, { key: keyFor('boost') }), 'good', 3);
      nag = clock + 14;
    }
  }

  function lapDone(time: number): void {
    const r = run!;
    const mine = r.kind !== 'trial' ? null : r.s.bestTrace;
    if (r.kind !== 'trial') {
      if (r.s.mode === 'race') hud.say(`${T.fastest} ${lapTime(time)}`, '', 1.8);
      return;
    }
    const medal = medalFor(r.medals!, time);
    if (offerLap(r.id, time, mine)) {
      r.ghost = mine;
      hud.say(`${T.record} ${lapTime(time)}`, 'good', 2.6);
      audio.playSfx('score');
    } else hud.say(lapTime(time), '', 2);
    if (medal && awardMedal(r.id, medal)) {
      hud.say({ gold: T.medalGold, silver: T.medalSilver, bronze: T.medalBronze }[medal], 'good', 3);
      sound.cheer(1);
    }
    const best = bestLaps()[r.id]!;
    const left = Object.values(r.medals!).filter(v => v < best);
    r.goal = left.length ? Math.max(...left) : best;
    hud.aim(r.goal);
  }

  /** The chequered flag, once the player has had a look round. */
  function finish(): void {
    const r = run!;
    r.shown = true;
    hud.el.hidden = true;
    const { s } = r;
    if (r.mode === 'quali') {
      const c = career!;
      const mine = s.cars[s.player].bestLap;
      const rng = seededRng(c.round * 997 + c.titles * 13 + 5);
      const times = entriesOf(c).map(e => ({
        entry: e,
        time: e.player ? mine : e.driver.id === r.rival && r.goal ? r.goal : rivalLap(s.track, e, c.difficulty, rng, loadForm()[c.difficulty])
      })).sort((a, b) => a.time - b.time);
      sound.stop();
      show(screens.grid(T, r.id, times.map(q => ({ id: q.entry.driver.id, team: q.entry.team, value: lapTime(q.time) })), c.rival, () => race(times.map(q => q.entry))));
      return;
    }
    const level = r.kind === 'season' ? career!.difficulty : settings.difficulty;
    const form = loadForm();
    saveForm({ ...form, [level]: nextPace(level, form[level], wonBy(s), s.time) });
    const order = classification(s);
    const rows = order.map((k, at) => {
      const c = s.cars[k];
      const gap = behindWinner(s, k);
      const value = at === 0 ? lapTime(c.finished || s.time) : gap.laps ? `+${gap.laps === 1 ? T.lapOne : fill(T.lapsN, { n: gap.laps })}` : `+${gap.seconds.toFixed(1)}`;
      return { id: c.entry.driver.id, team: c.entry.team, value };
    });
    const place = rows.findIndex(q => q.id === PLAYER.id) + 1;
    if (r.kind === 'season') {
      const c = career!;
      const rival = c.rival;
      const result = recordRound(c, rows.map(q => q.id));
      saveCareer(c);
      if (result.seat?.up) audio.playSfx('score');
      const scored = rows.map((q, k) => ({ ...q, value: result.points[k].gained ? `${q.value}   +${result.points[k].gained}` : q.value }));
      show(screens.results(T, r.id, scored, rival, result, [screens.button(T.next, season, 'main'), screens.button(T.toMenu, () => void home())]));
    } else show(screens.results(T, r.id, rows, null, null, [screens.button(T.again, r.again, place === 1 ? '' : 'main'), screens.button(T.pickCircuit, pickSingle, place === 1 ? 'main' : ''), screens.button(T.toMenu, () => void home())]));
    if (heard) music.play('menu');
  }

  // ---- screens ----
  let inBox = false;
  const demo = (): Promise<boolean> => {
    const id = DEMO[Math.floor(Math.random() * DEMO.length)];
    return begin('demo', 'race', id, entriesOf(newCareer('pro')), { again: () => {}, laps: 99, wet: rains(id, Math.random(), 'auto') });
  };
  function menu(): void {
    show(screens.title(T, career, {
      season, fresh, single: pickSingle, trial: pickTrial, options: () => options(menu), how: () => show(screens.howTo(T, menu))
    }));
  }
  async function home(): Promise<void> {
    sound.stop();
    hud.el.hidden = true;
    if (run?.kind !== 'demo' && !(await demo())) return;
    menu();
  }
  function options(back: () => void): void {
    const was = settings.quality;
    show(screens.options(T, settings, () => saveSettings(settings), () => {
      if (settings.quality !== was) remake();
      back();
    }));
  }
  /** Graphics level: the renderer is rebuilt on a fresh canvas, and the circuit with it. */
  function remake(): void {
    if (!stage || !assets || !track) return;
    const mine = ++asked;
    const was = built;
    // Nothing to race on until it is up again: a session begun before then lays its own circuit.
    built = '';
    stage.dispose();
    const fresh = h('canvas', { tabindex: '-1', 'aria-hidden': 'true' });
    canvas.replaceWith(fresh);
    canvas = fresh;
    stage = createStage(canvas, assets, settings.quality, { hold: T.boardHold, go: T.boardGo });
    fit();
    const entries = run ? run.s.cars.map(c => c.entry) : entriesOf(newCareer());
    void stage.load(track, entries, Math.max(0, entries.findIndex(e => e.player))).then(() => {
      if (mine === asked) built = was;
    }, () => {
      if (gone || mine !== asked) return;
      const again = run && run.kind !== 'demo' ? run.again : null;
      if (run) unpause();
      run = null;
      show(screens.lost(T, again, () => void home()));
    });
  }
  function fresh(): void {
    const go = (): void => {
      career = newCareer(settings.difficulty);
      saveCareer(career);
      season();
    };
    if (career && career.round > 0) show(screens.ask(fill(T.replaceSave, { n: career.round + 1 }), T.yesNew, T.keep, go, menu));
    else go();
  }
  function season(): void {
    if (!career) return fresh();
    const c = career;
    c.difficulty = settings.difficulty;
    if (seasonOver(c)) {
      show(screens.seasonEnd(T, c, () => {
        career = nextSeason(c);
        saveCareer(career);
        season();
      }, () => void home()));
      return;
    }
    const id = circuitOf(c);
    // Once a duel is on it stays on; a new name can be changed until the car leaves the garage.
    let pick = c.rival;
    const sign = (): void => {
      if (!c.rival) c.rival = pick;
      saveCareer(c);
    };
    show(screens.hub(T, c, bestLaps()[id], settings, () => wetRound(c, id, settings.weather), {
      rival: r => (pick = r),
      change: () => saveSettings(settings),
      qualify: () => (sign(), qualify()),
      skip: () => {
        sign();
        const e = entriesOf(c);
        race([...e.filter(q => !q.player), ...e.filter(q => q.player)]);
      },
      back: () => void home()
    }));
  }
  function qualify(): void {
    const c = career!;
    void begin('season', 'quali', circuitOf(c), entriesOf(c).filter(e => e.player), { rival: c.rival, again: qualify, laps: 1, wet: wetRound(c, circuitOf(c), settings.weather) });
  }
  function race(entries: Entry[]): void {
    const c = career!;
    void begin('season', 'race', circuitOf(c), entries, { rival: c.rival, again: () => race(entries), wet: wetRound(c, circuitOf(c), settings.weather) });
  }
  function pickSingle(): void {
    show(screens.circuits(T, {}, {}, { chosen: carTeam, pick: t => (carTeam = t) }, id => single(id), () => void home(), screens.raceOptions(T, settings, () => saveSettings(settings))));
  }
  function single(id: CircuitId, luck = Math.random()): void {
    const field = entriesOf(newCareer());
    const me = field.find(e => e.player)!;
    // The second driver of the chosen team stands aside for the day.
    const out = field.filter(e => e.team === carTeam && !e.player).pop();
    if (me.team !== carTeam && out) {
      out.team = me.team;
      me.team = carTeam;
    }
    const rest = field.filter(e => !e.player).sort((a, b) => TEAMS[a.team].rank - TEAMS[b.team].rank);
    rest.splice(11, 0, me);
    void begin('single', 'race', id, rest, { again: () => single(id, luck), wet: rains(id, luck, settings.weather) });
  }
  function pickTrial(): void {
    show(screens.circuits(T, bestLaps(), medals(), null, trial, () => void home()));
  }
  function trial(id: CircuitId): void {
    void begin('trial', 'trial', id, [{ driver: driverById(PLAYER.id), team: TRIAL_TEAM, player: true }], { again: () => trial(id), laps: 99 });
  }

  // ---- the frame ----
  function ghostAt(trace: number[] | null, t: number): { x: number; y: number; z: number; a: number } | null {
    if (!trace || t < 0) return null;
    const f = t / TRACE_STEP;
    const k = Math.floor(f) * 4;
    if (k + 7 >= trace.length) return null;
    const u = f % 1;
    const mix = (q: number): number => trace[k + q] + (trace[k + 4 + q] - trace[k + q]) * u;
    const turn = Math.atan2(Math.sin(trace[k + 7] - trace[k + 3]), Math.cos(trace[k + 7] - trace[k + 3]));
    return { x: mix(0), y: mix(1), z: mix(2), a: trace[k + 3] + turn * u };
  }

  function frame(now: number): void {
    // Before anything that may give up on this frame: the pause menu muffles it and the button silences it.
    music.update();
    if (gone) return;
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    const pad = readPad();
    if (!run || !stage?.world || paused) return;
    clock += dt;
    const { s } = run;
    const me = s.cars[s.player];
    const demoing = run.kind === 'demo';
    const input = demoing ? { steer: 0, throttle: 0, brake: 0, boost: false } : (pilot?.(s) ?? composeInput(keys, pad, touch));
    // Thumbs have no paddles, so the box changes for itself while they drive.
    s.manual = settings.manual && hands !== 'touch';
    if (run.intro > 0) {
      // Ends on the driving view itself, so there is nothing to cut to.
      run.intro -= dt;
    } else {
      // As many equal steps as the frame needs, so nothing is left over to judder.
      const n = Math.max(1, Math.ceil(dt / STEP));
      for (let k = 0; k < n && run && dt > 0; k++) {
        input.up = k === 0 && tapped.delete('up');
        input.down = k === 0 && tapped.delete('down');
        for (const e of tickSession(s, input, dt / n)) if (!demoing) onEvent(e);
      }
    }
    if (!run) return;

    const rig = stage.rig;
    let blur = 1;
    if (demoing) {
      if (rig.tv(s.track, me, dt)) stage.cut();
      blur = 0.3;
      if (stage.fleet) stage.fleet.ghost(null);
    } else if (run.intro > 0) {
      if (rig.intro(s.track, me, 1 - run.intro / INTRO)) stage.cut();
      blur = 0.3;
    } else if (s.phase === 'done') {
      run.after += dt;
      if (run.after < 1.1 || s.mode === 'quali') rig.follow(s.track, me, dt, false);
      else {
        if (rig.tv(s.track, me, dt)) stage.cut();
        blur = 0.3;
      }
      if (!run.shown && run.after > (s.mode === 'quali' ? 1.8 : 6)) finish();
    } else if (me.pit?.phase === 'stop' && rig.view !== 'cockpit') {
      if (rig.box(me, 1 - me.pit.left / me.pit.total, pitSide(s.track))) stage.cut();
      blur = 0.3;
      inBox = true;
    } else {
      if (inBox) stage.cut();
      inBox = false;
      rig.follow(s.track, me, dt, KEYS.behind.some(k => keys.has(k)));
    }
    if (!run) return;
    if (run.ghost) stage.fleet?.ghost(me.lap >= 0 ? ghostAt(run.ghost, s.time - me.lapStart) : null);

    stage.world.lights(s.phase === 'grid' ? s.lights : 0);
    flash = Math.max(0, flash - dt * 1.6);
    fade = Math.min(1, fade + dt * 2.5);
    stage.frame(s.cars, s.player, dt, { aid: settings.line && !demoing && s.phase !== 'done', rush: clamp(me.vx / 90, 0, 1.2) * (me.boosting ? 1.5 : 1), flash, fade, blur, rear: settings.rear && !inBox && run.intro <= 0 && s.phase !== 'done' && !demoing, shine: settings.shine });
    root.classList.toggle('gp-rear', settings.rear && !hud.el.hidden);
    if (demoing) return;
    hud.el.hidden = run.intro > 0 || run.shown;
    if (!hud.el.hidden) {
      hud.update(s, clock);
      advise(s);
    }
    if (heard && !run.shown) sound.update(s, dt, rig.view === 'cockpit' || rig.view === 'pod');
    else sound.stop();
    if (me.rpm > REDLINE * 0.985 && s.phase === 'live') rumble(0.12, 40);
  }

  function fit(): void {
    const r = root.getBoundingClientRect();
    stage?.resize(r.width, r.height);
  }
  const seen = new ResizeObserver(fit);
  seen.observe(root);

  document.addEventListener('astro:before-swap', () => {
    gone = true;
    seen.disconnect();
    sound.stop();
    music.stop();
    audio.dispose();
    stage?.dispose();
  }, { once: true });

  void (async () => {
    const l = screens.loading(T.loading);
    show(l.el);
    try {
      assets = await loadAssets((done, total) => l.set(done / total));
      if (gone) return;
      stage = createStage(canvas, assets, settings.quality, { hold: T.boardHold, go: T.boardGo });
      fit();
      await home();
      last = performance.now();
      requestAnimationFrame(frame);
    } catch (error) {
      show(h('section', { class: 'gp-screen gp-load' }, h('h2', { style: 'font-size:32px;max-width:26ch' }, T.failed), h('p', {}, String((error as Error)?.message ?? ''))));
    }
  })();
}
