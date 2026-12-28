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
import { REDLINE, speedProfile, type DriveInput } from './car';
import { buildTrack, DS, gapTo, type Track } from './track';
import { TEAMS, PLAYER, type TeamId } from './teams';
import { wantsPit, WHEELS } from './damage';
import { behindWinner, BOARD, brakeFor, pressPit, calls as brakeNow, classification, createDrill, createSession, crewTime, flagged, HOME, MARKS, nextLap, pointless, POINTS, putOnTrack, resetPlayer, revsOf, rivalLap, sectorShares, specFor, TAP, takenOn, offersSoft, tickSession, waited as waitedFor, timeGap, TRACE_STEP, type Entry, type Mode, type Racer, type RaceEvent, type Session, type Visit, wonBy } from './race';
import { fromLine, laneOf, pitSide } from './pits';
import { circuitOf, driverById, entriesOf, harder, newCareer, nextSeason, recordRound, seasonOver, standings, type Career } from './season';
import { composeInput, KEYS, padSteer, type Pad, type Touch } from './input';
import { pitRadio } from './stops';
import { createContest, forecast } from './forecast';
import { loadAssets, type Assets } from './gl/assets';
import { createStage, type Stage } from './gl/stage';
import { VIEWS } from './gl/camera';
import { createHud, VISITED, WATCH, type Aim } from './hud';
import { createRaceSound } from './sound';
import { createSoundtrack } from './soundtrack';
import { fill, h, lapTime, svg } from './dom';
import * as screens from './screens';
import { drillTimes, perfectVisit, medalFor, MEDALS, medalTimes, TRIAL_TEAM, type Medal } from './medals';
import { lapClock } from './pace';
import { skipped } from './frames';
import { awardDrill, awardMedal, bank, bestFinishes, bestLaps, bestParts, bestStops, bestVisit, drilled, forgetLevel, loadCareer, loadForm, loadGhost, loadSettings, lowerLevel, medals, offerFinish, offerLap, offerParts, offerStop, offerVisit, saveCareer, saveForm, saveSettings, usualLevel } from './records';
import { drivenGap, nextPace } from './form';
import { rains, wetRound } from './weather';
import type { Strings } from './strings';

interface Run {
  kind: 'season' | 'single' | 'trial' | 'drill' | 'demo';
  mode: Mode;
  id: CircuitId;
  s: Session;
  rival: string | null;
  /** The lap to beat, when there is one. */
  goal: number | null;
  ghost: number[] | null;
  medals: Record<Medal, number> | null;
  /** The best lap as a clock, for how the one being driven compares. */
  pace: ((s: number) => number) | null;
  /** What the rivals did in qualifying, worked out before the player goes out so that there is something to aim at. */
  field: { entry: Entry; time: number }[];
  /** How a lap divides into sectors, for comparing with one that was never driven. */
  shares: number[];
  /** Seconds of the opening shot left. */
  intro: number;
  /** Seconds since the flag. */
  after: number;
  shown: boolean;
  /** Runs it again from the start. */
  again: () => void;
  /** A pit stop at practice that is over, how long ago, and the best there was before it. */
  over?: { visit: Visit | null; had: number | null; parts: Visit['parts'] | null; since: number };
}

/** A film between the race and its table. It holds until it is told to go on. */
interface Scene {
  cars: Racer[];
  who: number;
  time: number;
  next(): void;
}

const STEP = 1 / 120;
/** Seconds at half the frame rate after which the automatic graphics level comes down for the next circuit. */
const STRAINED = 20;
/** Before this a scene cannot be passed over, so that a key still held from the race does not. */
const SETTLE = 0.8;
/** How much throttle the automatic one holds on the grid: the middle of the band. */
const HOLD = 0.68;
/** Starts for which the revs are explained. */
const TAUGHT = 4;
/** And pit stops before the same goes for those. */
const TAUGHT_BOX = 3;
/** Good getaways in a row after which nobody is told how to make one. */
const TAUGHT_AWAY = 5;
/** Seconds in which a second press means it, when the first has been answered with a doubt. */
const SURE = 2;
/** Seconds of road between the end of a practice stop and what came of it, and until its buttons can be pressed: a thumb may still be on the boost. */
const LOOK_BACK = 1.2;
const HANDS_OFF = 450;
/** And for how long there has to have been no press of the way out of it, which on a pad is the boost. */
const FEET_UP = 1500;
/** Milliseconds out of sight before a tab gives its memory back. */
const NAP = 120000;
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
  /** Fetched behind the first loading screen, for the first renderer: every other one fetches its own. */
  let assets: Assets | null = null;
  let career = loadCareer();
  let track: Track | null = null;
  let built: string | null = null;
  /** Cars kept out of the winner's picture. */
  let crowded: boolean[] = [];
  let run: Run | null = null;
  let scene: Scene | null = null;
  /** A circuit laid while choosing it, so that it need not be laid again to drive on. */
  let laid: Track | null = null;
  let looked: CircuitId = 'monza';
  let paused = false;
  /** There is no renderer to draw with, and the last try at one failed. */
  let down = false;
  /** Over everything while the browser has taken the graphics card away and the circuit is put back on the one it gives. Nothing under it can be worked. */
  let veil: HTMLElement | null = null;
  /** The page has been out of sight for so long that the game has given its memory back. */
  let asleep = false;
  /** Tries at building it again since it was last up, and what the screen that says it cannot be done was put over. */
  let tries = 0;
  let missed: { card: HTMLElement; under: HTMLElement | null } | null = null;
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
  /** Seconds to leave the player alone after calling them in. It doubles, for whoever has decided to stay out. */
  let calls = 22;
  let spins = 0;
  /** The pit wall, while there is a race with stops in it. */
  let radio: ReturnType<typeof pitRadio> | null = null;
  let contest = createContest();
  /** The place last told, and when to tell the next: cars that swap back and forth are news once it is settled. */
  let told = 0;
  let tell = 0;
  /** The last knock felt: cars that lean on each other touch at every step. */
  const knock = { at: -9, force: 0 };
  let hands: 'keys' | 'pad' | 'touch' = 'keys';

  // ---- hands ----
  const keys = new Set<string>();
  const tapped = new Set<string>();
  const touch: Touch = { steer: 0, gas: false, brake: false, boost: false, active: false, auto: settings.autoGas };
  let padWas: number[] = [];
  let pushed = '';
  const driving = (): boolean => Boolean(run && run.kind !== 'demo' && !paused && holder.childElementCount === 0);
  const pressed = (a: keyof typeof KEYS, code: string): boolean => (KEYS[a] as readonly string[]).includes(code);
  listenUntilSwap(window, 'keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (veil) {
      if (!/^(F\d+|Tab)$/.test(e.code)) e.preventDefault();
      return;
    }
    if (scene) {
      // The browser keeps its own keys, reloading among them.
      if (/^(F\d+|Shift.*|Tab)$/.test(e.code)) return;
      e.preventDefault();
      if (!e.repeat) onward();
      return;
    }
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
    holding('keys');
    // Still held down from the driving, it would press whatever button has just come up when it is let go.
    if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) return e.preventDefault();
    if (pressed('pause', e.code)) {
      e.preventDefault();
      if (!e.repeat) goBack();
    } else if (e.code === 'Enter' && !holder.contains(document.activeElement)) {
      // A press on bare floor took the keyboard away: it is given back before it is used.
      e.preventDefault();
      moveFocus(e.code);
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
    clearTimeout(nap);
    if (document.hidden) nap = window.setTimeout(sleep, NAP);
    else if (asleep && !stage) remake();
  });
  let nap = 0;
  /** A forgotten tab would hold on to a gigabyte. All but the race itself is let go of, and built again on the way back. */
  function sleep(): void {
    // A circuit half laid is waited for.
    if (!stage || !run || down || stage.busy || stage.lost) {
      nap = window.setTimeout(sleep, NAP);
      return;
    }
    skim();
    rest();
  }
  function rest(): void {
    asleep = down = true;
    stage?.dispose();
    stage = null;
  }

  /** The hints name what the player is actually holding. */
  function holding(what: typeof hands): void {
    hands = what;
    root.classList.toggle('gp-pad', what === 'pad');
    // What is left to the thumbs, the automatic throttle above all, is theirs only while they drive.
    touch.active = what === 'touch';
    hud.keys({ keys: T.space, pad: 'B', touch: '' }[what], { keys: 'T', pad: '\u2191', touch: '' }[what], gasKey());
  }
  let doubted = -9;
  const gasKey = (): string => (hands === 'keys' ? '\u2191' : hands === 'pad' ? 'RT' : T.btnGas);
  const keyFor = (a: 'boost' | 'pit'): string => (hands === 'keys' ? (a === 'boost' ? T.space : 'T') : hands === 'pad' ? (a === 'boost' ? 'B' : '\u2191') : a === 'boost' ? T.btnBoost : T.btnPit);
  function box(): void {
    if (!run?.s.pits || run.s.phase !== 'live' || run.kind === 'drill') return;
    if (pointless(run.s) && clock - doubted > SURE) {
      doubted = clock;
      return hud.say(T.lastNoStop, '', SURE, 'call');
    }
    const me = run.s.cars[run.s.player];
    const was = me.boxing;
    const now = pressPit(run.s);
    if (now) hud.say(me.softs ? T.softOn : `${nextLap(run.s) ? T.boxingNext : T.boxingNow}${offersSoft(run.s) && !me.pit && !nextLap(run.s) ? ` \u00b7 ${fill(T.softAsk, { key: keyFor('pit') })}` : ''}`, 'good', me.softs ? 2 : 2.2, 'call');
    else if (me.pit && !was) hud.say(T.inPits, '', 1.4);
    // It was neither on nor taken: there is no lap left to stop on.
    else hud.say(was ? T.stayOut : T.tooLate, '', 1.6, 'call');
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
    } else if (pressed('restart', code) && run.kind === 'drill') run.again();
    else if (pressed('restart', code) && run.s.phase === 'live') {
      resetPlayer(run.s);
      stage?.cut();
      hud.say(T.resetCar);
    } else if (pressed('pit', code)) box();
    else if (pressed('up', code)) tapped.add('up');
    else if (pressed('down', code)) tapped.add('down');
  }

  /** The way back out of a screen: its own button if it has one, or into the race from the pause menu. */
  function goBack(pad = false): void {
    // Whoever is still on the boost as the flag falls is not asking to leave: each press begins the wait again.
    if (pad && performance.now() - landed < FEET_UP) return void (landed = performance.now());
    const b = holder.querySelector<HTMLElement>('.gp-btn.back');
    if (b) b.click();
    else if (paused) resume();
  }

  /** Arrow keys walk the buttons by where they are on screen. */
  function moveFocus(code: string): void {
    const all = [...holder.querySelectorAll<HTMLElement>('button, summary, .gp-out')].filter(b => b.offsetParent);
    const from = document.activeElement as HTMLElement | null;
    if (!from || !all.includes(from)) return void (all.find(b => b.classList.contains('main')) ?? all[0])?.focus();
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
      // More than the few pixels a button in focus stands out by.
      if (along > 12 && along + off * 2.2 < score) {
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
    if (veil) {
      padWas = now;
      return null;
    }
    const down = (k: number): boolean => (now[k] ?? 0) > 0.5 && (padWas[k] ?? 0) <= 0.5;
    const menu = !driving();
    if (now.some((_, k) => down(k))) holding('pad');
    if (down(9)) {
      if (scene) onward();
      else if (menu && paused) goBack();
      else if (!menu) pause();
    } else if (menu) {
      // The stick walks the buttons as the cross does, one step to a push.
      const [x, y] = g.axes;
      const push = Math.abs(x) > 0.6 || Math.abs(y) > 0.6 ? (Math.abs(x) > Math.abs(y) ? (x < 0 ? 'ArrowLeft' : 'ArrowRight') : y < 0 ? 'ArrowUp' : 'ArrowDown') : '';
      const way = down(12) ? 'ArrowUp' : down(13) ? 'ArrowDown' : down(14) ? 'ArrowLeft' : down(15) ? 'ArrowRight' : push !== pushed ? push : '';
      if (push || Math.hypot(x, y) < 0.4) pushed = push;
      if (way) holding('pad');
      if (scene) {
        if (now.some((_, k) => down(k))) onward();
      } else if (way) moveFocus(way);
      else if (down(0)) {
        const at = document.activeElement as HTMLElement | null;
        if (at && holder.contains(at)) at.click();
        else moveFocus('');
      } else if (down(1)) goBack(true);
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
    h('button', { type: 'button', id: 'music-btn', 'data-glyph-on': ' ', 'data-glyph-off': ' ', 'data-music-on': root.dataset.musicOn, 'data-music-off': root.dataset.musicOff }),
    h('button', { type: 'button', id: 'sfx-btn', 'data-glyph-on': ' ', 'data-glyph-off': ' ', 'data-sfx-on': root.dataset.sfxOn, 'data-sfx-off': root.dataset.sfxOff }),
    h('button', { type: 'button', 'aria-label': T.fullscreen, onclick: () => void full() }, icon('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5')));
  const holdBtn = h('button', { type: 'button', class: 'gp-hold', 'aria-label': T.kPause, onclick: () => (driving() ? pause() : undefined) }, icon('M8 5v14M16 5v14'));
  root.replaceChildren(canvas, hud.el, thumbs, holder, holdBtn, tools);
  // The switches are found by their ids, so they are in the page for this and then wait to be put on a screen.
  wireSoundToggles(audio);
  tools.remove();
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
  holdBtn.addEventListener('click', e => {
    if (e.detail > 0) holdBtn.blur();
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

  /** When the screen that is up came up by itself, with the player's hands still on the controls. */
  let landed = -Infinity;
  holder.addEventListener('click', e => {
    if (performance.now() - landed >= HANDS_OFF) return;
    e.stopPropagation();
    e.preventDefault();
  }, true);
  /** Puts up a screen that nobody has asked for just now: it comes at the end of the driving. */
  function land(el: HTMLElement): void {
    show(el);
    landed = performance.now();
  }
  function show(el: HTMLElement | null): void {
    landed = -Infinity;
    holder.replaceChildren(...(el ? [el] : []));
    el?.querySelector('.gp-corner')?.append(tools);
    keys.clear();
    tapped.clear();
    thumbs.hidden = Boolean(el) || !touch.active;
    touch.steer = 0;
    touch.gas = touch.brake = touch.boost = false;
    touch.auto = settings.autoGas;
    gasBtn.hidden = settings.autoGas;
    pitBtn.hidden = !run?.s.pits;
    holdBtn.hidden = Boolean(el);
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
    // Whose garage is fitted out in full is built in.
    const key = `${id}${wet}${entries.find(e => e.player)?.team ?? ''}`;
    run = null;
    scene = null;
    stage?.strike();
    hud.el.hidden = true;
    hud.film(false);
    sound.stop();
    // A level that has kept this machine at half the rate is one too many: the next circuit goes up on the one below.
    const renew = down || (settings.quality === 'auto' && stage!.strain > STRAINED && lowerLevel(usualLevel()) !== null);
    if (renew || built !== key || !track) {
      // For the film as well: the buttons of the race it follows must not be left to press.
      const l = screens.loading(kind === 'demo' ? T.building : CIRCUITS[id].name);
      show(l.el);
      l.set(0.35);
      await nextPaint();
      if (!held()) return false;
      built = '';
      track = laid && laid.id === id && !wet ? laid : buildTrack(id, wet);
      laid = null;
      try {
        if (renew) raise();
        await stage!.load(track, entries, Math.max(0, entries.findIndex(e => e.player)));
      } catch {
        // The film behind the menu can be done without; a session cannot.
        if (!held()) return false;
        if (kind !== 'demo') show(screens.lost(T, o.again, () => void home()));
        return true;
      }
      if (!held()) return false;
      built = key;
    } else {
      // Another go at the same stop is only a moment away: what is on the screen stays until it is there.
      if (kind !== 'drill') {
        const l = screens.loading(kind === 'demo' ? T.building : CIRCUITS[id].name);
        show(l.el);
        l.set(0.6);
        await nextPaint();
      }
      if (!held()) return false;
      try {
        await stage!.recast(entries, Math.max(0, entries.findIndex(e => e.player)));
      } catch {
        if (!held()) return false;
        built = '';
        if (kind !== 'demo') show(screens.lost(T, o.again, () => void home()));
        return true;
      }
      if (!held()) return false;
    }
    const difficulty = kind === 'season' ? career!.difficulty : settings.difficulty;
    const s = kind === 'drill' ? createDrill(track, { entries, difficulty, seed: 1, manual: settings.manual, autoBrake: settings.autoBrake, steady: settings.steady }) : createSession(track, {
      mode, laps: o.laps ?? settings.laps, entries, difficulty, pace: loadForm()[difficulty], seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
      manual: settings.manual, autoBrake: settings.autoBrake, toll: kind === 'demo' ? 'none' : kind === 'season' ? settings.seasonToll : settings.toll, steady: settings.steady, demo: kind === 'demo', foe: o.rival
    });
    const trial = kind === 'trial' ? medalTimes(track) : kind === 'drill' ? drillTimes(id, wet, helping()) : null;
    const best = kind === 'drill' ? bestVisit(id, wet, helping()) : bestLaps()[id] ?? null;
    let goal: number | null = trial ? nextMedal(trial, best) : null;
    let field: Run['field'] = [];
    if (mode === 'quali') {
      field = qualifiers(track, career!);
      goal = (field.find(q => q.entry.driver.id === career!.rival) ?? field[0]).time;
    }
    const ghost = kind === 'trial' ? loadGhost(id) : null;
    run = { kind, mode, id, s, rival: o.rival ?? null, goal, field, ghost, pace: ghost && lapClock(track, ghost), shares: mode === 'race' ? [] : sectorShares(track, speedProfile(track, specFor(TRIAL_TEAM, wet))), medals: trial, intro: mode === 'race' && kind !== 'demo' && kind !== 'drill' ? INTRO : 0, after: 0, shown: false, again: o.again };
    paused = false;
    flash = 0;
    fade = 0;
    nag = clock + INTRO;
    calls = 22;
    contest = createContest();
    radio = s.wear && kind !== 'demo' && kind !== 'drill' ? pitRadio(s.laps) : null;
    spins = 0;
    carded = 0;
    waiting = [];
    quiet = 0;
    racing = null;
    hadRoad = null;
    gambling = false;
    final = shown = foretold = false;
    told = s.cars[s.player].position;
    tell = 0;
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
    hud.bind(s, run.rival, goal, {
      title: mode === 'quali' ? T.quali : kind === 'drill' ? T.drill : T.trial, aims: aims(run), tip: settings.starts < TAUGHT, box: settings.stops < TAUGHT_BOX, leave: settings.aways < TAUGHT_AWAY, duel: kind === 'season' ? career!.duel : 0
    });
    if (heard) music.play('race');
    if (kind === 'drill') stage!.rig.forget();
    else if (mode !== 'race') hud.say(CIRCUITS[id].name, 'big', 2.2);
    else if (wet) hud.say(T.wetStart, '', INTRO + 4);
    return true;
  }

  const nextMedal = (times: Record<Medal, number>, best: number | null): number | null => {
    const left = Object.values(times).filter(v => v < (best ?? Infinity));
    return left.length ? Math.max(...left) : best;
  };
  /** The rivals' laps for this round, the same however often it is asked. Fastest first, and without the player. */
  function qualifiers(t: Track, c: Career): Run['field'] {
    const rng = seededRng(c.round * 997 + c.titles * 13 + 5), pace = loadForm()[c.difficulty];
    return entriesOf(c).filter(e => !e.player).map(entry => ({
      entry, time: rivalLap(t, entry, c.difficulty, entry.driver.id === c.rival ? seededRng(c.round * 97 + entry.driver.number) : rng, pace)
    })).sort((a, b) => a.time - b.time);
  }
  const surname = (e: Entry): string => e.driver.name.split(' ').at(-1)!;
  /** The times on the board: the pole and the rival's, or the three medals. */
  function aims(r: Run): Aim[] {
    if (r.medals) {
      const names = { gold: T.medalGold, silver: T.medalSilver, bronze: T.medalBronze };
      return MEDALS.map(([m]) => ({ label: names[m], time: r.medals![m], kind: m, on: r.medals![m] === r.goal }));
    }
    if (r.mode !== 'quali') return [];
    const foe = r.field.find(q => q.entry.driver.id === r.rival);
    return [{ label: T.poleTime, time: r.field[0].time, on: !foe }, ...(foe ? [{ label: surname(foe.entry), time: foe.time, kind: 'foe', on: true }] : [])];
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
    if (run?.kind === 'drill') void demo().then(held => held && drillBack());
    else if (run?.kind === 'season') void demo().then(held => held && season());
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
      case 'launch':
        if (e.grade === 'perfect') {
          hud.say(T.perfectStart, 'good', 1.8);
          sound.chime(true);
          rumble(0.9, 420);
        } else hud.say(e.grade === 'slow' ? T.slowStart : T.wildStart, 'bad', 2);
        settings.starts++;
        saveSettings(settings);
        break;
      case 'lap': {
        if (e.car !== s.player || run!.kind === 'drill') break;
        if (!e.clean) hud.say(T.voidLap, 'bad', 2.6);
        // The first lap of a race is always the fastest so far, and at the flag there is better to say.
        else if (s.mode !== 'race' || (e.best && me.lap > 1 && !me.finished)) lapDone(e.time);
        if (s.mode === 'race' && me.lap + 1 === s.laps) {
          // The one thing of a lap's end that is news however long the crew took.
          if (busy()) final = true;
          else hud.say(T.lastLap, 'good', 3.2);
          const them = s.cars.findIndex(c => c.entry.driver.id === rival);
          if (them >= 0) {
            const ahead = s.cars[them].dist > me.dist;
            const words = fill(ahead ? T.rivalAhead : T.rivalBehind, { name: surname(s.cars[them].entry), gap: (ahead ? timeGap(s, them, s.player) : timeGap(s, s.player, them)).toFixed(1) });
            // By the time a stop is over that gap is an old one.
            if (!busy()) hud.say(words, ahead ? 'bad' : '', 3.2);
          }
        }
        break;
      }
      case 'sector':
        if (run!.kind === 'drill') break;
        if (s.mode === 'race') {
          if (e.delta !== null) hud.sector(e.time, e.delta);
        } else {
          // Against the lap being chased, until there is one of the player's own that is better.
          const at = run!.shares[e.index];
          const due = run!.goal === null || e.delta !== null ? null : run!.goal * at;
          hud.sector(e.time, e.delta ?? (due && e.time - due), s.mode === 'quali' ? fill(T.provisional, { n: placed(run!, e.time, at) }) : '');
        }
        break;
      case 'finish':
        if (e.car !== s.player) break;
        if (s.mode === 'quali') {
          const n = placed(run!, me.bestLap, 1);
          hud.say(n === 1 ? T.pole : fill(T.finished, { n }), 'big', 4);
          if (n === 1) {
            flash = 0.4;
            audio.playSfx('score');
            sound.cheer(1.2);
          } else sound.chime(n <= 8);
          break;
        }
        if (s.mode !== 'race') break;
        hud.say(e.position === 1 ? T.won : fill(T.finished, { n: e.position }), 'big', 4.5);
        sound.cheer(e.position <= 3 ? 1.6 : 0.7);
        flash = e.position <= 3 ? 0.5 : 0.2;
        if (e.position <= 3 && heard) music.play('podium');
        break;
      case 'hit':
        if (clock - knock.at < 0.22 && e.force < knock.force * 1.4 + 0.05) break;
        knock.at = clock;
        knock.force = e.force;
        sound.hit(e.force, e.wall);
        stage!.rig.kick(e.force * 0.9);
        rumble(Math.min(1, e.force * 1.3), 90 + 220 * e.force);
        for (let k = 0; k < 3; k++) stage!.fx!.spark(me.x + Math.random() - 0.5, me.y + 0.2, me.z + Math.random() - 0.5, Math.cos(me.a) * me.vx, Math.sin(me.a) * me.vx, Math.round(4 + e.force * 14));
        break;
      case 'pass': {
        const foe = s.cars[e.car].entry.driver.id === rival;
        if (foe && !busy()) {
          hud.say(fill(e.gained ? T.beatRival : T.lostRival, { name: name(e.car) }), e.gained ? 'good' : 'bad', 2, 'place');
          if (e.gained) sound.chime(true);
          told = me.position;
          tell = 0;
        } else tell = clock + 0.5;
        break;
      }
      case 'apex':
        // On the way to the pits a corner is there to be left, and praise for it is one more thing to read.
        if (e.grade === 'perfect' && !me.boxing && !me.pit) {
          hud.murmur(T.perfect, 0.8);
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
        calls = 22;
        break;
      }
      case 'pit':
        if (e.car !== s.player) break;
        hinted = '';
        if (e.phase === 'in') entered = s.time;
        // Whoever has called knows where they are; the arrows on the road say the rest.
        if (e.phase === 'in' && !me.boxing) hud.say(T.inPits, '', 1.8);
        if (e.phase === 'go') {
          calls = 22;
          // After the flag the car sees to itself, and there is nothing to be proud of.
          if (!me.finished) release(s, e.grade);
        } else if (e.phase === 'stop' && me.pit!.gain) {
          sound.chime(true);
          rumble(0.4, 120);
        }
        break;
      case 'speeding':
        hud.say(fill(T.fined, { s: e.cost.toFixed(1) }), 'bad', 1.8);
        rumble(0.5, 200);
        break;
      case 'away':
        // By how much, like the brake: there is always a better one to be had.
        hud.say(e.well ? `${T.away} ${e.off < 0 ? '\u2212' : '+'}${Math.abs(e.off).toFixed(2)}` : T.awaySoon, e.well ? 'good' : '', 1.3, 'crew');
        if (!e.well) break;
        sound.chime(true);
        rumble(0.7, 260);
        break;
      case 'visit':
        visited(s, e.visit);
        break;
      case 'getaway':
        hud.left(T.goodAway);
        settings.aways++;
        saveSettings(settings);
        sound.chime(true);
        rumble(0.7, 260);
        break;
      case 'merge':
        // The race to the exit is told in one place, which lights up; words over it would be the same thing twice.
        rumble(0.25, 120);
        break;
      case 'splash':
        sound.splash(e.force);
        rumble(e.force * 0.7, 200);
        if (e.force > 0.55) hud.say(T.splash, 'bad', 0.9);
        break;
      case 'missedPit':
        if (run!.kind === 'drill') break;
        hud.say(e.again ? T.missedPit : T.tooLate, 'bad', 2, 'call');
        break;
      case 'spun':
        // Twice in a race is enough to be told there is help.
        if (++spins === 2 && !settings.steady && s.mode === 'race') hud.say(T.steadyHint, '', 4);
        break;
      case 'freed':
      case 'reset':
        hud.say(e.type === 'freed' ? T.pushedOn : T.resetCar, '', 1.8, 'call');
        stage!.cut();
        break;
    }
  }

  /** Where a lap this far through would stand on the grid. */
  const placed = (r: Run, time: number, share: number): number => 1 + r.field.filter(q => q.time * share < time).length;

  // ---- the pits ----
  /** Whether the pits have all of the player's attention, so that nothing else is to be said across them. */
  const busy = (): boolean => {
    const p = run?.s.cars[run.s.player].pit;
    return Boolean(p && (p.phase !== 'out' || clock < carded || racing)) || Boolean(run?.s.duel?.road);
  };
  /** Until when the watch is up, and what has to wait for that. */
  let carded = 0;
  let waiting: { tell: () => void; at: number }[] = [];
  let quiet = 0;
  /** Says it now, or as soon as the stop is over. */
  function later(tell: () => void): void {
    if (busy()) waiting = [...waiting.slice(-1), { tell, at: clock }];
    else tell();
  }
  /** After that long it is news no more. */
  const STALE = 6;
  let final = false;
  let hinted = '';
  /** The last call for the pits has had its side of the road said, and this visit its forecast. */
  let shown = false;
  let foretold = false;
  let entered = 0;
  /** Whether the player had the road when the two of them came to it. */
  let hadRoad: boolean | null = null;
  let racing: Session['duel'] = null;
  let gambling = false;
  /** The board goes up: the watch, how the car was stopped, how it left, and what all that is worth. */
  function release(s: Session, grade: string | undefined): void {
    const me = s.cars[s.player];
    const p = me.pit!;
    // What the crew took, and no part of it what was spent waiting for somebody to come by.
    const time = Math.round(crewTime(p) * 100) / 100;
    const well = !p.given;
    settings.stops++;
    if (p.tapped !== undefined) settings.tapped = true;
    if (grade) settings.aways = grade === 'perfect' ? settings.aways + 1 : 0;
    saveSettings(settings);
    // With no foot on it at all it is not the revs that want explaining.
    if (grade === 'slow' && revsOf(me) < 0.15) hud.say(fill(T.pitGas, { key: gasKey() }), 'good', 1.6);
    const clean = p.jobs.length === 1;
    const theirs = s.cars.reduce((a, c, k) => (k !== s.player && c.quickest && (a < 0 || c.quickest < s.cars[a].quickest) ? k : a), -1);
    const had = bestStops()[run!.id];
    const best = clean && well ? offerStop(run!.id, time) : null;
    const field = clean && well && theirs >= 0 && time < Math.round(s.cars[theirs].quickest * 100) / 100;
    const off = Math.abs(p.off);
    const held = waitedFor(p);
    hud.told({
      time, kind: best || p.gain ? 'good' : p.late > 0.05 ? 'bad' : '',
      // Said already, over the crew: here only what went wrong.
      stop: p.given || off <= MARKS.good ? '' : fill(p.off > 0 ? T.stopLong : T.stopShort, { m: off.toFixed(1) }),
      away: grade === 'perfect' ? T.goodAway : grade === 'slow' ? T.poorAway : grade === 'wild' ? T.wildAway : '',
      wait: held ? fill(T.waited, { s: held.time.toFixed(1), name: s.cars[held.by].entry.driver.short }) : '',
      news: p.given && !takenOn(p) && !settings.tapped ? T.tapNews : best === 'ever' ? T.stopEver : best ? T.stopHere : field ? T.stopField : !clean ? '' : had && had < time ? fill(T.stopYours, { s: had.toFixed(2) }) : theirs >= 0 ? fill(T.stopTheirs, { name: s.cars[theirs].entry.driver.short, s: s.cars[theirs].quickest.toFixed(2) }) : ''
    });
    carded = clock + WATCH;
    if (best || field) {
      sound.cheer(0.8);
      sound.chime(true);
    } else if (grade === 'perfect') sound.chime(true);
    rumble(grade === 'perfect' ? 0.9 : 0.5, 300);
  }
  /** Whether the car will see to some of the braking for whoever has it in their hands now. */
  const helping = (): boolean => settings.autoBrake || (touch.active && touch.auto);
  /** Back on the circuit: the whole of it against the best there has been here. */
  function visited(s: Session, v: Visit): void {
    const r = run!;
    const wet = Boolean(s.track.def.wet);
    const had = v.plain ? offerVisit(r.id, wet, v.time, v.helped) : bestVisit(r.id, wet, v.helped);
    const parts = v.plain ? offerParts(r.id, wet, v.parts, v.helped) : bestParts(r.id, wet, v.helped);
    const better = v.plain && had !== null && v.time < had - 0.004;
    hud.visited(v, had);
    if (better) {
      sound.chime(true);
      sound.cheer(0.8);
    }
    if (r.kind === 'drill') r.over = { visit: v, had, parts, since: 0 };
    // Whatever else is news waits until that has been read.
    else quiet = Math.max(quiet, clock + VISITED - 1);
  }
  /** What came of a practice stop. The road stands still behind it. */
  function review(): void {
    const r = run!;
    r.shown = true;
    hud.el.hidden = true;
    sound.stop();
    const { visit, had, parts } = r.over!;
    const wet = Boolean(r.s.track.def.wet);
    // By what it was in the end: somebody may have put the keyboard down for a thumb on the way.
    const helped = visit ? visit.helped : helping();
    const times = drillTimes(r.id, wet, helped);
    const medal = visit?.plain ? medalFor(times, visit.time) : null;
    if (medal && awardDrill(r.id, wet, medal)) sound.cheer(1);
    land(screens.drilled(T, r.id, { visit, had, parts, times, flawless: perfectVisit(r.id, wet, helped), medal, won: drilled(wet)[r.id] ?? null }, r.again, pickDrill, leave));
  }

  /** What there is to say on the way in and out, a word at a time. */
  function guide(s: Session): void {
    const me = s.cars[s.player];
    const p = me.pit;
    const say = (what: string, text: string, kind: 'good' | 'bad' | '', last: number): void => {
      if (hinted !== what) hud.say(text, kind, last, 'crew');
      hinted = what;
    };
    if (p?.phase === 'in' && takenOn(p)) say('taken', fill(T.taken, { key: gasKey() }), '', 3.5);
    else if (p?.phase === 'in' && me.boxing && (p.idle ?? 0) > 2) say('idle', fill(T.idle, { key: gasKey() }), 'bad', 2.4);
    else if (p?.phase === 'out' && p.total && clock > carded && settings.stops < TAUGHT_BOX && me.boost > 0.3 && p.free === undefined && p.push === undefined) say('away', fill(T.awayTip, { key: keyFor('boost') }), '', 2);
    else if (p && me.vx > 5) hinted = hinted === 'away' ? hinted : '';
    // Down the slip road there is time to think about what waits at the other end.
    if (!p) foretold = false;
    else if (p.phase === 'in' && me.boxing && !foretold && !brakeFor(s) && s.time > entered + 0.4) {
      foretold = true;
      const f = run!.kind === 'drill' || flagged(s) ? null : forecast(s);
      const who = (k: number): string => surname(s.cars[k].entry);
      const [a, b] = f ? [f.before < 9 ? f.ahead : -1, f.after < 9 ? f.behind : -1] : [-1, -1];
      if (f) hud.foresee(f.place);
      // The place is under the place; out loud there is only who that means.
      if (a >= 0 || b >= 0) hud.say(fill(a >= 0 && b >= 0 ? T.outBetween : a >= 0 ? T.outBehind : T.outAlone, { a: a >= 0 ? who(a) : '', b: b >= 0 ? who(b) : '' }), '', 2.6, 'crew');
    }
    // What the stop itself costs is no loss to be told of: the line under the place says what will come back.
    if (p) told = me.position;
    // How the race for the road at the end of it came out, once both of them are there.
    const now = s.phase === 'live' ? s.duel : null;
    if (now) {
      if (racing?.car !== now.car) hadRoad = null;
      racing = now;
      if (now.road) hadRoad ??= now.first;
    }
    else if (racing && !p) {
      const them = s.cars[racing.car];
      const first = gapTo(them.place.s, me.place.s, s.track.length) > 0;
      if (Math.abs(gapTo(me.place.s, them.place.s, s.track.length)) < 120) hud.say(fill(racing.theirs ? (first ? T.stayFirst : T.stayAfter) : first ? (hadRoad === false ? T.outGained : T.outFirst) : hadRoad === false ? T.outBehindStill : T.outAfter, { name: surname(them.entry) }), first ? 'good' : 'bad', 2, 'place');
      quiet = clock + 1.8;
      told = me.position;
      racing = null;
      hadRoad = null;
    }
    // Once the race is over none of it is news.
    if (me.finished) waiting = [];
    if (final && !busy() && clock > quiet) {
      final = false;
      if (!me.finished) hud.say(T.lastLap, 'good', 3.2);
      quiet = clock + 1.8;
    }
    waiting = waiting.filter(q => clock - q.at < STALE);
    if (waiting.length && !busy() && clock > quiet) {
      waiting.shift()!.tell();
      quiet = clock + 1.8;
    }
  }

  /** Seconds before the brake is due of each beep of the count to it: three, evenly, and the last one means now. */
  const COUNT = [1.2, 0.8, 0.4, 0];
  let counted = 0;
  let lined = false;
  /** The way into the box by ear, for whoever is looking at the crew. */
  function countIn(s: Session): void {
    const way = brakeFor(s);
    const me = s.cars[s.player];
    root.classList.toggle('gp-now', brakeNow(s, way));
    // A quarter of a second before the board, and for as long as a tap still counts.
    root.classList.toggle('gp-leave', Boolean(s.thumbs && me.pit && me.pit.leave === undefined && (me.pit.phase === 'stop' ? me.pit.left < BOARD && !me.pit.held : me.pit.phase === 'out' && me.pit.gone! < TAP)));
    root.classList.toggle('gp-revs', me.pit?.phase === 'stop' && !s.thumbs && me.pit.left < 2.5 && revsOf(me) < 0.15);
    if (!way || way.by >= 0 || takenOn(me.pit)) {
      counted = 0;
      return;
    }
    if (way.line !== lined) counted = 0;
    lined = way.line;
    const n = COUNT.filter(m => way.due <= m).length;
    // Whoever is braking already has no more use for it.
    if (n > counted && me.vx > 3 && me.foot < 0.1 && me.pit!.tapped === undefined) sound.beep(n === COUNT.length);
    counted = Math.max(counted, n);
  }

  /** Says what to press when it would help, and no more often than that. */
  function advise(s: Session): void {
    const me = s.cars[s.player];
    if (me.boosting && !boosting && ++boosts === 3) {
      settings.knowsBoost = true;
      saveSettings(settings);
    }
    boosting = me.boosting;
    guide(s);
    if (tell && clock > tell && !busy()) {
      tell = 0;
      if (me.position !== told && s.phase === 'live') {
        const up = me.position < told;
        hud.say(fill(T.gainedPos, { n: me.position }), up ? 'good' : 'bad', 1.2, 'place');
        if (up) sound.chime(false);
      }
      told = me.position;
    }
    if (contest.look(s)?.kind === 'stays' && !gambling) {
      gambling = true;
      // Whoever is behind already does not have to be caught.
      if (s.cars[s.foe].dist > me.dist) later(() => hud.say(fill(T.foeGambles, { name: surname(s.cars[s.foe].entry) }), 'good', 3.4, 'wall'));
    }
    const word = s.phase === 'live' && radio?.(s, run!.rival);
    const mine = word && word.call;
    // A broken car is called in for that, and not told in the same breath that there is no hurry.
    if (word && !(mine && wantsPit(me.health))) later(() => hud.say(fill(T[word.say], { key: keyFor('pit'), name: surname(s.cars[word.car].entry), n: word.n ?? '' }), word.tone, 3.4, mine ? 'crew' : 'wall'));
    if (s.phase !== 'live' || me.pit) return;
    // Which side to be on, in time to get there.
    const togo = laneOf(s.track).off - fromLine(s.track, me.place.s);
    if (!me.boxing || nextLap(s) || togo < -120) shown = false;
    else if (!shown && togo > 0 && togo < Math.max(170, me.vx * 4)) {
      // Once for each call: braking for the way in must not make it news again.
      shown = true;
      hud.say(pitSide(s.track) < 0 ? T.pitLeft : T.pitRight, 'good', 3, 'side');
    }
    if (clock < nag) return;
    if (s.wear && !me.boxing && s.laps - me.lap > 1 && wantsPit(me.health)) {
      hud.say(fill(T.carHurt, { key: keyFor('pit') }), 'bad', 3, 'crew');
      nag = clock + calls;
      calls *= 2;
    } else if (!settings.knowsBoost && me.boost > 0.3 && me.vx > 45 && Math.abs(me.steer) < 0.15 && !me.boosting) {
      hud.say(fill(T.boostReady, { key: keyFor('boost') }), 'good', 3);
      nag = clock + 14;
    }
  }

  function lapDone(time: number): void {
    const r = run!;
    const mine = r.kind !== 'trial' ? null : r.s.bestTrace;
    if (r.kind !== 'trial') {
      if (r.s.mode === 'race' && !busy()) hud.say(`${T.fastest} ${lapTime(time)}`, '', 1.8);
      return;
    }
    const medal = medalFor(r.medals!, time);
    if (offerLap(r.id, time, mine)) {
      r.ghost = mine;
      r.pace = mine && lapClock(r.s.track, mine);
      hud.say(`${T.record} ${lapTime(time)}`, 'good', 2.6);
      audio.playSfx('score');
    } else hud.say(lapTime(time), '', 2);
    if (medal && awardMedal(r.id, medal)) {
      hud.say({ gold: T.medalGold, silver: T.medalSilver, bronze: T.medalBronze }[medal], 'good', 3);
      sound.cheer(1);
    }
    r.goal = nextMedal(r.medals!, bestLaps()[r.id] ?? null);
    hud.aim(r.goal, aims(r));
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
      const times = [...r.field, { entry: s.cars[s.player].entry, time: mine }].sort((a, b) => a.time - b.time);
      // Once a round, however often it is qualified for again.
      if (times[0].entry.player && c.poleAt !== c.round) {
        c.poles = (c.poles ?? 0) + 1;
        c.poleAt = c.round;
        saveCareer(c);
      }
      sound.stop();
      land(screens.grid(T, r.id, times.map(q => ({ id: q.entry.driver.id, team: q.entry.team, value: lapTime(q.time) })), c.rival, times[1].time - mine, () => race(times.map(q => q.entry)), screens.planOf(T, settings.seasonToll, settings.laps)));
      return;
    }
    const level = r.kind === 'season' ? career!.difficulty : settings.difficulty;
    const form = loadForm();
    saveForm({ ...form, [level]: nextPace(level, form[level], drivenGap(wonBy(s), s.time, s.wear && !s.cars[s.player].stops), s.time) });
    const order = classification(s);
    // Those still out are timed by where they are, so a slower one ahead must not read as the nearer.
    let behind = 0;
    const rows = order.map((k, at) => {
      const c = s.cars[k];
      const gap = behindWinner(s, k);
      if (!gap.laps) behind = Math.max(behind, gap.seconds);
      const value = at === 0 ? lapTime(c.finished || s.time) : gap.laps ? `+${gap.laps === 1 ? T.lapOne : fill(T.lapsN, { n: gap.laps })}` : `+${behind.toFixed(1)}`;
      return { id: c.entry.driver.id, team: c.entry.team, value };
    });
    const place = rows.findIndex(q => q.id === PLAYER.id) + 1;
    offerFinish(r.id, place);
    bank(POINTS[place - 1] ?? 0);
    // Whose crew was quickest, for tyres and nothing else, and where that leaves the player's.
    const own = s.cars[s.player].quickest;
    const crews = s.cars.filter(c => c.quickest).sort((a, b) => a.quickest - b.quickest);
    const stops: [string, string][] = own ? [[T.bestStop, `${own.toFixed(2)} s${crews.length > 1 ? ` \u00b7 P${crews.findIndex(c => c.entry.player) + 1}` : ''}`], ...(crews[0].entry.player ? [] : [[T.fieldStop, `${crews[0].quickest.toFixed(2)} s \u00b7 ${crews[0].entry.driver.short}`] as [string, string]])] : [];
    // What they were worth in the duel, whichever way it went.
    const worth = contest.won();
    if (worth) stops.push([T.stopDuel, fill(T.stopGain, { s: `${worth.by < 0 ? '\u2212' : '+'}${Math.abs(worth.by).toFixed(1)}`, name: surname(s.cars[s.foe].entry) })]);
    const films: ((next: () => void) => void)[] = [];
    if (place <= 3) films.push(next => podium(r, order.slice(0, 3), next));
    let after: () => void;
    if (r.kind === 'season') {
      const c = career!;
      const rival = c.rival;
      const result = recordRound(c, rows.map(q => q.id));
      saveCareer(c);
      const seat = result.seat;
      if (seat?.up) films.push(next => newSeat(r, c, seat.from, seat.to, next));
      const scored = rows.map((q, k) => ({ ...q, value: result.points[k].gained ? `${q.value}   +${result.points[k].gained}` : q.value }));
      after = () => land(screens.results(T, r.id, scored, rival, result, c, [screens.button(T.next, season, 'main'), screens.button(T.toMenu, () => void home(), 'back')], stops));
      bank(c.points[PLAYER.id] ?? 0);
    } else after = () => land(screens.results(T, r.id, rows, null, null, null, [screens.button(T.again, r.again, place === 1 ? '' : 'main'), screens.button(T.toCircuits, pickCircuit, place === 1 ? 'main' : ''), screens.button(T.toMenu, () => void home(), 'back')], stops));
    const roll = (): void => {
      const film = films.shift();
      if (film) return film(roll);
      if (heard) music.play('menu');
      after();
    };
    roll();
  }

  // ---- the scenes that end a race ----
  /** On to whatever comes after the scene, once it has been seen. */
  function onward(): void {
    if (!scene || scene.time < SETTLE) return;
    const { next } = scene;
    scene = null;
    stage!.strike();
    stage!.rig.forget();
    stage!.cut();
    next();
  }
  /** Past the films still to come, which belong to a renderer that is going or gone; what they told is on the results. */
  function skim(): void {
    while (scene) {
      scene.time = SETTLE;
      onward();
    }
  }
  function roll(cars: Racer[], who: number, card: HTMLElement, next: () => void): void {
    scene = { cars, who, time: 0, next };
    sound.stop();
    fade = 0;
    card.addEventListener('click', onward);
    show(card);
    if (heard) music.play('podium');
  }
  function podium(r: Run, top: number[], next: () => void): void {
    const { cars, player } = r.s;
    const first = top.map(k => ({ id: cars[k].entry.driver.id, team: cars[k].entry.team }));
    roll(stage!.podium(cars, player, top, CIRCUITS[r.id].name), player, screens.podiumCard(T, r.id, first, hands), next);
    sound.cheer(1.6);
  }
  /** The field in the cars it has now, which may not be the ones it raced. */
  function reseated(cars: Racer[], who: number, c: Career): Racer[] {
    const now = cars.map(q => ({ ...q, entry: { ...q.entry, team: c.seats[q.entry.driver.id] } }));
    stage!.recast(now.map(q => q.entry), who).catch(() => {});
    return now;
  }
  function newSeat(r: Run, c: Career, from: TeamId, to: TeamId, next: () => void): void {
    const { player } = r.s;
    roll(stage!.show(reseated(r.s.cars, player, c), player), player, screens.seatCard(T, from, to, hands), next);
    audio.playSfx('score');
  }
  /** The champion on the top step, with the season's second and third. */
  function crown(c: Career, next: () => void): void {
    const { cars, player } = run!.s;
    const now = reseated(cars, player, c);
    const top = standings(c).slice(0, 3).map(q => now.findIndex(k => k.entry.driver.id === q.id));
    roll(stage!.podium(now, player, top, T.champion), player, screens.titleCard(T, c, hands), next);
    audio.playSfx('score');
    sound.cheer(1.6);
  }

  // ---- screens ----
  let laned = 0;
  const demo = (): Promise<boolean> => {
    const id = DEMO[Math.floor(Math.random() * DEMO.length)];
    return begin('demo', 'race', id, entriesOf(newCareer('pro')), { again: () => {}, laps: 99, wet: rains(id, Math.random(), 'auto') });
  };
  function menu(): void {
    show(screens.title(T, career, {
      season, fresh, single: pickSingle, trial: pickTrial, drill: () => (drillBack = () => void home(), pickDrill()), options: () => options(menu), how: () => show(screens.howTo(T, hands, menu))
    }, root.dataset.arcade));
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
      if (settings.quality === 'auto' && was !== 'auto') forgetLevel();
      if (settings.quality !== was) remake();
      back();
    }));
  }
  /** Graphics level: the renderer is rebuilt on a fresh canvas, and the circuit with it. */
  function remake(): void {
    if (!track || !(stage || asleep)) return;
    const mine = ++asked;
    const fail = (): void => {
      if (gone || mine !== asked) return;
      // A page that comes back into view is often without its network for a moment.
      if ((asleep || veil) && ++tries < 4) {
        rest();
        window.setTimeout(() => mine === asked && !gone && remake(), 2000);
        return;
      }
      asleep = false;
      tries = 0;
      // The race and the screen it was left on are kept for as long as anybody wants to try.
      const under = missed ? missed.under : holder.firstElementChild as HTMLElement | null;
      const card = screens.lost(T, () => {
        show(under);
        missed = null;
        asleep = true;
        remake();
      }, () => {
        missed = null;
        if (run) unpause();
        run = null;
        scene = null;
        void home();
      });
      missed = { card, under };
      show(card);
    };
    try {
      raise();
    } catch {
      fail();
      return;
    }
    const entries = run ? run.s.cars.map(c => c.entry) : entriesOf(newCareer());
    const laid = `${track.id}${Boolean(track.def.wet)}${entries.find(e => e.player)?.team ?? ''}`;
    void stage!.load(track, entries, Math.max(0, entries.findIndex(e => e.player))).then(() => {
      if (mine !== asked) return;
      asleep = false;
      tries = 0;
      built = laid;
      if (missed && holder.contains(missed.card)) show(missed.under);
      missed = null;
    }, fail);
  }
  const stock = async (): Promise<Assets> => {
    const first = assets;
    assets = null;
    return first ?? loadAssets(() => {});
  };
  /** A fresh renderer on a fresh canvas, with nothing on it yet. */
  function raise(): void {
    down = true;
    // Nothing to race on until it is up again: a session begun before then lays its own circuit.
    built = '';
    stage?.dispose();
    const fresh = h('canvas', { tabindex: '-1', 'aria-hidden': 'true' });
    canvas.replaceWith(fresh);
    canvas = fresh;
    stage = createStage(canvas, stock, settings.quality === 'auto' ? usualLevel() : settings.quality, { hold: T.boardHold, go: T.boardGo });
    down = false;
    fit();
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
      const end = (): void => {
        if (heard) music.play('menu');
        show(screens.seasonEnd(T, c, settings.difficulty, () => {
          career = nextSeason(c);
          if (career.crowned) {
            settings.difficulty = harder(settings.difficulty);
            saveSettings(settings);
          }
          saveCareer(career);
          season();
        }, () => void home()));
      };
      if (standings(c)[0].id === PLAYER.id && run) crown(c, end);
      else end();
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
      drill: () => {
        sign();
        drillBack = season;
        drill(id, wetRound(c, id, settings.weather));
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
    show(screens.cars(T, carTeam, t => {
      carTeam = t;
      pickCircuit();
    }, () => void home()));
  }
  function pickCircuit(): void {
    const rain = (id: CircuitId): number => ({ auto: CIRCUITS[id].rain, wet: 1, dry: 0 })[settings.weather];
    show(screens.circuits(T, `${T.single} \u00B7 ${TEAMS[carTeam].name}`, { best: bestLaps(), stops: bestStops(), finish: bestFinishes(), won: {}, rain, times: null }, looked, id => (looked = id), id => single(id), pickSingle,
      again => screens.raceOptions(T, settings, () => (saveSettings(settings), again()))));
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
    show(screens.circuits(T, T.trial, { best: bestLaps(), finish: {}, won: medals(), rain: () => 0, times: medalsAt }, looked, id => (looked = id), trial, () => void home()));
  }
  const worth = new Map<CircuitId, Record<Medal, number>>();
  /** The medal times of a circuit, which means laying it: once each, and not while its card is still lighting up. */
  async function medalsAt(id: CircuitId): Promise<Record<Medal, number>> {
    const had = worth.get(id);
    if (had) return had;
    await nextPaint();
    // Only for the one still being looked at.
    if (looked !== id) return new Promise(() => {});
    laid = buildTrack(id, false);
    const times = medalTimes(laid);
    worth.set(id, times);
    return times;
  }
  function trial(id: CircuitId): void {
    void begin('trial', 'trial', id, [{ driver: driverById(PLAYER.id), team: TRIAL_TEAM, player: true }], { again: () => trial(id), laps: 99 });
  }

  /** Where the practice of a stop was come to from. */
  let drillBack = (): void => void home();
  function pickDrill(): void {
    if (heard) music.play('menu');
    const wet = settings.weather === 'wet';
    const best = Object.fromEntries(Object.keys(CIRCUITS).flatMap(id => {
      const v = bestVisit(id as CircuitId, wet, helping());
      return v ? [[id, v]] : [];
    }));
    show(screens.circuits(T, T.drill, { best, finish: {}, won: drilled(wet), rain: () => 0, times: id => Promise.resolve(drillTimes(id, wet, helping())), drill: T.drillNote }, looked, id => (looked = id), id => drill(id, wet), () => drillBack()));
  }
  function drill(id: CircuitId, wet: boolean): void {
    looked = id;
    void begin('drill', 'race', id, [{ driver: driverById(PLAYER.id), team: TRIAL_TEAM, player: true }], { again: () => drill(id, wet), wet });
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

  let waited = 0;
  function mend(dt: number): boolean {
    const lost = asleep || (!down && Boolean(stage?.lost));
    if (lost !== Boolean(veil)) {
      veil?.remove();
      veil = null;
      waited = 0;
      holder.inert = lost;
      if (!lost) holder.querySelector<HTMLElement>('.gp-btn.main')?.focus({ preventScroll: true });
      if (lost) {
        // Whoever was driving gets the car back from the pause menu, not at three hundred an hour.
        if (run && run.kind !== 'demo' && !scene && !run.shown) pause();
        veil = screens.loading(T.building).el;
        root.append(veil);
      }
    }
    // Some browsers never give it back to the same canvas.
    if (lost && stage && !stage.busy && (waited += dt) > 8) {
      skim();
      waited = 0;
      remake();
    }
    return lost || down || Boolean(stage?.busy);
  }

  function frame(now: number): void {
    // Before anything that may give up on this frame: the pause menu muffles it and the button silences it.
    music.update();
    if (gone) return;
    requestAnimationFrame(frame);
    if (stage && skipped(stage.beat, (now - last) / 1000)) return;
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    const pad = readPad();
    if (mend(dt) || !run || !stage?.world || paused || (run.over && run.shown)) return;
    clock += dt;
    if (scene) {
      scene.time += dt;
      fade = Math.min(1, fade + dt * 2.5);
      flash = Math.max(0, flash - dt * 1.6);
      stage.film(scene.cars, scene.who, dt);
      stage.frame(scene.cars, scene.who, dt, { aid: false, rush: 0, flash, fade, blur: 0.3, shine: settings.shine });
      root.classList.remove('gp-rear');
      return;
    }
    const { s } = run;
    const me = s.cars[s.player];
    const demoing = run.kind === 'demo';
    const input = demoing ? { steer: 0, throttle: 0, brake: 0, boost: false } : (pilot?.(s) ?? composeInput(keys, pad, touch));
    // The automatic throttle knows how to wait for the lights, and for the board.
    s.thumbs = touch.active && touch.auto;
    if ((s.phase === 'grid' || me.pit?.phase === 'stop') && s.thumbs && !touch.gas) input.throttle = Math.min(input.throttle, HOLD);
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
    rig.lift = me.pit?.phase === 'stop' && stage.fleet ? stage.fleet.views[s.player].root.position.y - me.y : 0;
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
      const up = s.mode === 'race' && me.position <= 3;
      if (run.after < 1.1 || s.mode === 'quali') rig.follow(s.track, me, dt, false);
      else {
        // The first three are ridden with, arm in the air; the rest are watched home from the side of the road.
        if (up && !run.shown) {
          if (rig.salute(s.track, me, run.after - 1.1, dt)) {
            stage.cut();
            // Whoever is running with the player would fill the picture, and come and go in it: they are left out from the start.
            crowded = s.cars.map((c, k) => k !== s.player && Math.abs(gapTo(me.place.s, c.place.s, s.track.length)) < 26);
            hud.hush();
            hud.say(me.position === 1 ? T.won : T.podium, 'big', 8);
          }
          // Nobody still racing is to be seen from the inside.
          const { x, z } = rig.camera.position;
          stage.fleet!.views.forEach((v, k) => (v.root.visible = k === s.player || !crowded[k] && Math.hypot(s.cars[k].x - x, s.cars[k].z - z) > 3.4));
        } else if (rig.tv(s.track, me, dt)) stage.cut();
        blur = 0.3;
        hud.film(true);
        holdBtn.hidden = thumbs.hidden = true;
      }
      stage.fleet!.views[s.player].cheer = up ? clamp((run.after - 1.6) / 0.6, 0, 1) : 0;
      if (!run.shown && run.after > (s.mode === 'quali' ? 3 : 6)) finish();
      if (scene) return;
    } else if (me.pit?.phase === 'stop' && rig.view !== 'cockpit') {
      if (rig.box(me, 1 - me.pit.left / me.pit.total, pitSide(s.track), s.track, dt)) stage.cut();
      blur = 0.3;
    } else {
      // So near to everything the blur of speed would leave nothing to steer by.
      laned += ((me.pit ? 1 : 0) - laned) * Math.min(1, dt * 2.5);
      blur = 1 - 0.75 * laned;
      rig.follow(s.track, me, dt, KEYS.behind.some(k => keys.has(k)));
    }
    if (!run) return;
    if (run.ghost) stage.fleet?.ghost(me.lap >= 0 ? ghostAt(run.ghost, s.time - me.lapStart) : null);

    stage.world.lights(s.phase === 'grid' ? s.lights : 0);
    flash = Math.max(0, flash - dt * 1.6);
    fade = Math.min(1, fade + dt * 2.5);
    // At the box the gauge hangs where the mirror does.
    const mirror = settings.rear && me.pit?.phase !== 'stop' && !brakeFor(s) && clock >= carded && !run.over && !holder.firstElementChild;
    stage.frame(s.cars, s.player, dt, { aid: settings.line && !demoing && s.phase !== 'done', rush: clamp(me.vx / 90, 0, 1.2) * (me.boosting ? 1.5 : 1), flash, fade, blur, rear: mirror && run.intro <= 0 && s.phase !== 'done' && !demoing, shine: settings.shine });
    root.classList.toggle('gp-rear', mirror && !hud.el.hidden);
    root.classList.toggle('gp-served', me.pit?.phase === 'stop');
    root.classList.toggle('gp-crew', me.pit?.phase === 'stop' && me.pit.left > HOME);
    root.classList.toggle('gp-lane', Boolean(me.pit));
    if (demoing) return;
    hud.el.hidden = run.intro > 0 || run.shown;
    if (!hud.el.hidden) {
      const into = s.time - me.lapStart;
      hud.update(s, clock, run.pace && me.lap >= 0 && s.phase === 'live' && into > 1 ? into - run.pace(me.place.s) : null);
      advise(s);
      countIn(s);
    }
    if (run.kind === 'drill') {
      // Past the pits without having been in them, or straight through.
      const u = fromLine(s.track, me.place.s);
      if (!run.over && !me.pit && !me.stops && u > 5 && u < 900) run.over = { visit: null, had: bestVisit(run.id, Boolean(s.track.def.wet), helping()), parts: null, since: 0 };
      if (run.over && (run.over.since += dt) > LOOK_BACK) return review();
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
    clearTimeout(nap);
    seen.disconnect();
    sound.stop();
    music.stop();
    audio.dispose();
    stage?.dispose();
  }, { once: true });

  /** Hears a gamepad on the screens there are before the first frame, so that it can try again or leave. */
  let live = false;
  function wait(): void {
    if (gone || live) return;
    readPad();
    requestAnimationFrame(wait);
  }
  /** This browser cannot draw the game, now or ever. */
  const unable = (): void => show(h('section', { class: 'gp-screen gp-load', role: 'alert' }, h('h2', { style: 'font-size:32px;max-width:26ch' }, T.failed), screens.wayOut(T, root.dataset.arcade)));
  async function start(): Promise<void> {
    const l = screens.loading(T.loading);
    show(l.el);
    try {
      [assets] = await Promise.all([loadAssets((done, total) => l.set(done / total)), sound.prepare()]);
    } catch {
      if (!gone) show(screens.unfetched(T, () => void start(), root.dataset.arcade));
      return;
    }
    if (gone) return;
    try {
      raise();
      await home();
      last = performance.now();
      live = true;
      requestAnimationFrame(frame);
    } catch {
      unable();
    }
  }
  // Asked before anything is fetched, or it would be megabytes for nothing.
  const probe = document.createElement('canvas').getContext('webgl2');
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  if (probe) void start();
  else unable();
  wait();
}
