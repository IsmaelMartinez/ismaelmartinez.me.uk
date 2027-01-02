/**
 * The flow: title, season, qualifying, race and back, and the frame that runs
 * while driving. Rules live in the pure modules, pictures in `gl/`, screens in
 * `screens.ts`; this file only decides what happens next.
 */
import { createTouch } from './touch';
import { createThumbs } from './thumbs';
import { createTrail } from './trail';
import { createWayBack } from './wayback';
import './ui.css';
import { listenUntilSwap } from '../engine/listen';
import { createGameAudio } from '../engine/audio';
import { wireSoundToggles } from '../engine/soundButton';
import { clamp } from '../engine/math';
import { CIRCUITS, SEASON, type CircuitId, type Sky } from './circuits';
import { speedProfile, type DriveInput } from './car';
import { buildTrack, DS, gapTo, type Track } from './track';
import { TEAMS, PLAYER, asMe, type TeamId } from './teams';
import { isHome } from './nations';
import { wantsPit, WHEELS } from './damage';
import { BOARD, brakeFor, callStands, pressPit, calls as brakeNow, classification, createDrill, flagTime, createSession, crewTime, flagged, HOME, nextLap, pointless, POINTS, putOnTrack, resetPlayer, revsOf, RIVAL_PACE, softFor, softLasts, lineIn, counts, sectorShares, specFor, TAP, takenOn, tickSession, timeGap, TRACE_STEP, winnerTime, type Difficulty, type Entry, type Mode, type Racer, type RaceEvent, type Session, type Visit, wonBy, wrongWay } from './race';
import { fromLine, laneOf, pitSide } from './pits';
import { engineAt, noisesOf, type Arrival } from './arrival';
import { FROM, joyOf, rideHome, rideSeen, ridesSeen, takeAt, trustOf, type Ride, willBe } from './home';
import type { Story } from './ceremony';
import type { Joy } from './glad';
import { circuitOf, driverById, entriesOf, fightOf, gridOf, harder, newCareer, nextSeason, qualifiers, recordRound, lifetime, qualifiedGrid, rivalChoices, seasonOver, singleGrid, standings, startOf, type Career } from './season';
import { climb, signOf } from './rungs';
import { gapsOf } from './gaps';
import { composeInput, createPads, glances, keyName, KEYS, MENU, PAD, padName, readKeys, type Pad, type Touch } from './input';
import { pitRadio, pitWindow, stopPays } from './stops';
import { createContest, forecast } from './forecast';
import type { Assets } from './gl/assets';
import { loadLand } from './gl/land';
import type { Stage } from './gl/stage';
import { OPENING, VIEWS } from './views';
import { createPlaces } from './places';
import { createHud, type Aim, type Call } from './hud';
import { arrange, insetsOf } from './layout';
import { leads, RANK, myTurn } from './turns';
import { createWall } from './tell';
import { createFeastSound, type FeastSound } from './feastsound';
import { createRaceSound, SHOWN, tuneOf } from './sound';
import { createSoundtrack } from './soundtrack';
import { createJukebox } from './jukebox';
import { fill, h, lapTime, num, svg } from './dom';
import * as screens from './screens';
import { createPhoto, type Photo } from './photo';
import { createShowroom, type Parlour } from './showroom';
import { drillTimes, perfectVisit, medalFor, MEDALS, medalTimes, raceTimes, wayLost, TRIAL_TEAM, type Medal, aimAt } from './medals';
import { lapClock } from './pace';
import { skipped } from './frames';
import { awardDrill, awardMedal, bank, bestFinishes, bestLaps, bestParts, bestPlaces, bestStops, bestVisit, drilled, forgetLevel, handheld, helps, loadCareer, loadForm, loadGhost, loadRungs, loadSettings, lowerLevel, medals, offerFinish, offerLap, offerParts, offerRace, offerStop, offerVisit, saveCareer, saveForm, saveRungs, saveSettings, SHARED, usualLevel } from './records';
import { drivenGap, EDGE, holds, learn, nextEdge, paceAt } from './form';
import { rains, wetRound } from './weather';
import type { Strings } from './strings';

interface Run {
  kind: 'season' | 'single' | 'trial' | 'drill' | 'demo';
  /** What it is driven at, whatever is chosen from the pause for the next one. */
  level: Difficulty;
  mode: Mode;
  id: CircuitId;
  s: Session;
  rival: string | null;
  /** The lap to beat, when there is one. */
  goal: number | null;
  /** Against the clock: the laps driven, those that did not count, and the best there was before going out. */
  laps: number;
  voided: number;
  had: number | null;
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
  /** What there is by chance in how it is celebrated, and the way home from it, from the flag on. */
  luck: number;
  home: Ride | null;
  shown: boolean;
  /** The season as it stood when a race of it was begun: see `stampOf`. */
  stamp: string;
  /** From the flag on: the finishing order, how glad they are, and what puts up the screens for it. All of it was counted there and then. */
  order?: number[];
  joy?: Joy;
  end?: () => void;
  /** The career in which this race won a better seat. */
  won?: Career;
  /** What its podium has to tell of it: settled once, before the win is counted. */
  told?: Partial<Story>;
  /** What of the scenes to come has been built, out of sight. */
  rehearsed?: { home?: boolean; podium?: boolean };
  /** Whether a seat has been won has been looked into. */
  foreseen?: boolean;
  /** Runs it again from the start. */
  again: () => void;
  /** The best visit to the pits of this race. */
  visit?: { visit: Visit; medal: Medal | null };
  /** Places won by the stops, or lost, and whether the brake for the box could have been timed by hand and was not. */
  stopped?: number;
  tapNews?: boolean;
  /** The best lap the player had when the medals were last looked at. */
  held?: number;
  /** A pit stop at practice that is over, how long ago, and the best there was before it. */
  over?: { visit: Visit | null; had: number | null; parts: Visit['parts'] | null; since: number };
}

/** A film between the race and its table. It holds until it is told to go on. */
interface Scene {
  cars: Racer[];
  who: number;
  time: number;
  /** Whose engine is heard in it. */
  starts?: TeamId;
  /** One that is over by itself: what happens in it, and what of that has been heard. */
  plan?: Arrival;
  heard?: number;
  next(): void;
}

/** A circuit that is up or on its way there. There is one at a time: whoever wants the same one waits for it, and whoever wants another replaces it. */
interface Site {
  /** Whose garage is fitted out in full, which is built in. */
  own: TeamId;
  id: CircuitId;
  wet: boolean;
  track: Track | null;
  /** The field it was put up with. */
  entries: Entry[];
  /** Settled once it is up, or once another has taken its place. */
  ready: Promise<void>;
  up: boolean;
  /** Nothing has driven on it yet, so that field can go out as it stands. */
  fresh: boolean;
  /** Its field has made room for the studio, and another has to be put on before anybody drives. */
  bare?: boolean;
}

const STEP = 1 / 120;
/** Seconds after the car may go that a chime for it is rung: the crew's "Go!" has the moment to itself. */
const AFTER_GO = 1.2;
/** Milliseconds a choice has to have stood before its circuit is laid on the quiet, and where there is only one to choose. */
const SCOUT = 1500;
const SCOUT_SURE = 300;
/** Seconds at half the frame rate after which the automatic graphics level comes down for the next circuit. */
const STRAINED = 20;
/** Before this a scene cannot be passed over, so that a key still held from the race does not. */
const SETTLE = 0.8;
/** What the seconds since the flag are set to by whoever will not wait. */
const SKIPPED = 99;
/** Seconds after the flag for which a thumb, a driving key or a pedal is still that, and no wish to be past it all. */
const STILL_DRIVING = 3;
/** How much throttle the automatic one holds on the grid: the middle of the band. */
const HOLD = 0.68;
/** Starts for which the revs are explained. */
const TAUGHT = 4;
/** And pit stops before the same goes for those. */
const TAUGHT_BOX = 1;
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

/** What is left of the blur of speed for whoever has asked their system for less motion. */
const CALM_BLUR = 0.25;

/** `pilot` drives in place of the keyboard, for tests that play through the real screens. */
export function initGrandPrix(root: HTMLElement, words: Strings, pilot?: (s: Session) => DriveInput): void {
  if (root.dataset.gameWired) return;
  root.dataset.gameWired = 'true';
  root.classList.add('gp');

  const settings = loadSettings();
  /** The words, with "you" put by for the player's own name wherever it labels them, once they have given one. */
  const T: Strings = { ...words };
  const called = (): void => void (T.you = settings.name || words.you);
  called();
  /** The field with the player as they have said they are: every one goes by here before it is put out. */
  const asSaid = (entries: Entry[]): Entry[] => asMe(entries, settings.name, settings.nation);
  // Only the context, the two mute switches and the small sounds: the music is on record.
  const audio = createGameAudio({ tracks: [] });
  const music = createSoundtrack(audio);
  const sound = createRaceSound(audio);
  const hud = createHud(T);
  hud.el.hidden = true;
  let canvas = h('canvas', { tabindex: '-1', 'aria-hidden': 'true' });
  const holder = h('div', { style: 'display:contents' });
  /** How far along what is being fetched and laid is, while there is something else to look at. */
  const haul = h('div', { class: 'gp-haul', 'aria-hidden': 'true' }, h('i'));
  let stage: Stage | null = null;
  /** Fetched behind the title, for the first renderer: every other one fetches its own. */
  let assets: Assets | null = null;
  let career = loadCareer();
  let track: Track | null = null;
  let site: Site | null = null;
  let scouting = 0;
  /** Cars kept out of the winner's picture. */
  let crowded: boolean[] = [];
  /** How far the car can be left to itself, 0 to 1. */
  let trust = 0;
  let run: Run | null = null;
  let scene: Scene | null = null;
  /** What comes after the scene that is waiting for its cars to be there. */
  let awaited: (() => void) | null = null;
  /** The cars on show, while somebody is looking at them. */
  let parlour: Parlour | null = null;
  let photo: Photo | null = null;
  /** A circuit laid while choosing it, so that it need not be laid again to drive on. */
  let laid: Track | null = null;
  let looked: CircuitId = settings.circuit;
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
  let last = 0;
  let flash = 0;
  let fade = 0;
  let clock = 0;
  let heard = false;
  /** What it is heard through: silent until the browser lets it run, and again once something else on the phone has it. */
  let ears: BaseAudioContext | null = null;
  /** The boost is explained once, and lit until it has been used a few times. */
  let boosts = 0;
  let boosting = false;
  let nag = 0;
  /** The laps at whose end a stop is a good one in the race that is on, worked out once. */
  let open: ReturnType<typeof pitWindow> = null;
  let spins = 0;
  /** Whether it has been explained that what is cut off a corner is given back. */
  let cut = false;
  /** Those and the times the car had to be put back on the road. */
  let falls = 0;
  /** The pit wall, while there is a race with stops in it. */
  let radio: ReturnType<typeof pitRadio> | null = null;
  let wall = createWall();
  let contest = createContest();
  /** The place last lit up for. */
  let places = createPlaces(0);
  /** The last knock felt: cars that lean on each other touch at every step. */
  const knock = { at: -9, force: 0 };
  let hands: 'keys' | 'pad' | 'touch' = handheld() ? 'touch' : 'keys';

  // ---- hands ----
  const keys = new Set<string>();
  const tapped = new Set<string>();
  const touch: Touch = { steer: 0, gas: false, brake: false, boost: false, active: false, auto: settings.autoGas };
  const pads = createPads();
  /** The one that is listened to, for its motors; whether one has been pressed that is laid out some other way; and for how long a pad has been all there is, with no sound. */
  let inHand = -1;
  let strange = false;
  let dumb = 0;
  let pushed = '';
  const driving = (): boolean => Boolean(run && run.kind !== 'demo' && !paused && holder.childElementCount === 0);
  const pressed = (a: keyof typeof KEYS, code: string): boolean => (KEYS[a] as readonly string[]).includes(code);
  listenUntilSwap(window, 'keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Whatever is typed into a name is the name's, P and Escape's neighbours among them, and a phone's keys do not make it a keyboard.
    if ((e.target as Element | null)?.matches?.('input[type=text]') && (e.isComposing || !/^(Escape|Enter|ArrowUp|ArrowDown)$/.test(e.code || e.key))) return;
    root.classList.add('gp-typed');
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
    } else if ((e.code || e.key) === 'Enter' && (e.target as Element | null)?.matches?.('input[type=text]')) {
      // Done with the name: on to what is under it. A phone's keyboard says which key it is and not where it lies.
      e.preventDefault();
      moveFocus('ArrowDown');
    } else if (e.code === 'Enter' && !holder.contains(document.activeElement)) {
      // A press on bare floor took the keyboard away: it is given back before it is used.
      e.preventDefault();
      moveFocus(e.code);
    } else if (/^Arrow/.test(e.code) && (e.target as Element | null)?.matches?.('input[type=range]')) return; // A slider moves by them.
    else if (photo?.key(e.code)) e.preventDefault();
    else if (/^Arrow/.test(e.code)) {
      e.preventDefault();
      moveFocus(e.code);
    }
  });
  listenUntilSwap(window, 'keyup', e => void keys.delete(e.code));
  /** What redraws the screen that is up, should the career be changed under it. */
  let page: (() => void) | null = null;
  // Another window has saved. What this one holds is taken again from the device, or its next save would put the clock back.
  listenUntilSwap(window, 'storage', e => {
    if (e.key === SHARED.settings || e.key === null) {
      const was = `${settings.name}\n${settings.nation}`;
      Object.assign(settings, loadSettings());
      called();
      // They go by another name or flag over there, and a screen that is up has the old one on it.
      if (was !== `${settings.name}\n${settings.nation}` && e.key !== null) page?.();
    }
    if (e.key !== SHARED.career && e.key !== null) return;
    career = loadCareer();
    named = null;
    if (run?.kind === 'season' && !run.end && run.stamp !== stampOf(career)) overtaken();
    // Wiped over there: the season's page would begin another career by itself.
    else if (page && !career) menu();
    else page?.();
  });
  listenUntilSwap(window, 'blur', () => {
    keys.clear();
    if (driving() && run!.s.phase !== 'done') pause();
  });
  listenUntilSwap(document, 'visibilitychange' as keyof WindowEventMap, () => {
    if (document.hidden && driving() && run!.s.phase !== 'done') pause();
    // After the flag nothing is held up by a tab that is put away, and what goes on sounding there is let go of.
    if (parlour || (!paused && (scene || run?.s.phase === 'done'))) sound.hush(document.hidden);
    clearTimeout(nap);
    if (document.hidden) nap = window.setTimeout(sleep, NAP);
    else if (asleep && !stage) remake();
  });
  let nap = 0;
  /** A forgotten tab would hold on to a gigabyte. All but the race itself is let go of, and built again on the way back. */
  function sleep(): void {
    // A circuit half laid is waited for.
    if (!stage || !(run || site?.up) || down || stage.busy || stage.lost) {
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
    const other = (hands === 'touch') !== (what === 'touch');
    hands = what;
    root.classList.toggle('gp-pad', what === 'pad');
    // What is left to the thumbs, the automatic throttle above all, is theirs only while they drive.
    touch.active = what === 'touch';
    hud.keys({ keys: T.space, pad: padName('boost'), touch: '' }[what], { keys: keyName('KeyT'), pad: padName('pit'), touch: '' }[what], gasKey());
    if (other) fit();
  }
  let doubted = -9;
  /** Until when a second press of the pits' button is being offered, and what it would do. */
  let asks = 0;
  const ASKS = 2.2;
  const gasKey = (): string => (hands === 'keys' ? '\u2191' : hands === 'pad' ? padName('gas') : T.btnGas);
  const keyFor = (a: 'boost' | 'pit'): string => (hands === 'keys' ? (a === 'boost' ? T.space : keyName('KeyT')) : hands === 'pad' ? padName(a) : a === 'boost' ? T.btnBoost : T.btnPit);
  function box(): void {
    if (!run?.s.pits || run.s.phase !== 'live' || run.kind === 'drill') return;
    if (pointless(run.s) && clock - doubted > SURE) {
      doubted = clock;
      return hud.tell('answer', T.tooLate);
    }
    const me = run.s.cars[run.s.player];
    const was = me.boxing;
    const now = pressPit(run.s);
    // Whatever the pit wall was asking for has had its answer.
    hud.unsay('wall');
    const lasts = softLasts(run.s);
    asks = 0;
    // The button itself says what it has done. Words are for what cannot be seen on it.
    if (now && me.softs && !lasts) {
      const { good, togo } = softFor(run.s);
      const laps = (n: number): string => (n === 1 ? T.lapOne : fill(T.lapsN, { n }));
      asks = me.pit ? 0 : clock + 2.8;
      hud.tell('answer', fill(T.softShort, { a: laps(good), b: String(togo) }), { tone: 'bad' });
    } else if (now && !me.softs && lasts && !me.pit) asks = clock + ASKS;
    // It was neither on nor taken: there is no lap left to stop on.
    else if (!now && !me.pit && !was) hud.tell('answer', T.tooLate);
  }
  /** What the button for the pits says now, and whether pressing it is a good idea. */
  function pitCall(s: Session): Call {
    const me = s.cars[s.player];
    const asked = clock < asks && me.boxing && !me.pit;
    const lap = me.lap + 1;
    const due = s.wear && s.phase === 'live' && !me.boxing && !me.pit && !me.finished && lap >= 1 && lap < s.laps
      && (wantsPit(me.health) || (!me.stops && open !== null && lap >= open[0] && lap <= open[1]) || (me.health.tyres < 0.4 && stopPays(me.health.tyres, s.laps - lap, s.laps, me.health.soft)));
    return {
      ask: due, on: callStands(s), soft: callStands(s) && (me.softs || asked),
      text: asked ? (me.softs ? T.btnOut : T.btnSoft) : me.pit?.phase === 'in' && me.pit.again || me.boxing && nextLap(s) ? T.boxNext : T.btnPit
    };
  }

  /** While the opening is still a film, and not yet the way down to the driving view. */
  const opens = (r: Run): boolean => r.intro > INTRO * (1 - OPENING[2]);

  /** What one press does, once, whichever device it came from. */
  function act(code: string): void {
    if (!run) return;
    // After the flag there is nothing to pause, leave or restart: the same keys only hurry the way home.
    if (pressed('pause', code) && run.s.phase !== 'done') return pause();
    if (run.intro > 0) {
      run.intro = 0;
      thumbs.el.hidden = !touch.active;
      stage?.cut();
      return;
    }
    if (run.s.phase === 'done') {
      // Hands that are still driving have seen nothing yet, and when they do stop it they have not seen the car come in: that is the next press's to pass over.
      if (code === 'Enter' || pressed('pause', code)) run.after = run.after > 1 ? SKIPPED : run.after;
      else if (run.after > STILL_DRIVING && run.home) run.after = Math.max(run.after, run.home.lasts);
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
    } else if (pressed('pit', code)) box();
    else if (pressed('up', code)) tapped.add('up');
    else if (pressed('down', code)) tapped.add('down');
  }

  /** The pause button, a pad's Start and a phone's way back, out on the road. */
  const hold = (): void => (run!.s.phase === 'done' ? act('Escape') : pause());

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
    if (parlour?.key(code)) return sound.tick();
    const all = [...holder.querySelectorAll<HTMLElement>('button, summary, input[type=text], .gp-out')].filter(b => b.offsetParent && getComputedStyle(b).visibility !== 'hidden');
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

  /** What a phone's own way back does: out of the car into the pause menu, and out of a menu by its own button. */
  const way = createWayBack(heard => listenUntilSwap(window, 'popstate', heard), () => {
    // Under the cover nothing is to be had, as with a key: the race would run on by itself once the picture is back.
    if (veil) return;
    if (scene) onward();
    else if (driving()) hold();
    else goBack();
  });

  function readPad(): Pad | null {
    let list: (Gamepad | null)[];
    try {
      list = [...(navigator.getGamepads?.() ?? [])];
    } catch {
      return null; // A frame may forbid it.
    }
    const { pad: g, was, lost, odd } = pads.read(list);
    inHand = g?.index ?? -1;
    // What was said of one nobody could read is not left standing once it is unplugged.
    strange = (strange || odd) && list.some(p => p?.connected && p.mapping !== 'standard');
    // A flat battery or a pulled cable leaves nobody at the wheel.
    if (lost && hands === 'pad' && driving() && run!.s.phase !== 'done') pause(true);
    if (!g || veil) return null;
    const now = g.buttons;
    const down = (k: number): boolean => (now[k] ?? 0) > 0.5 && (was[k] ?? 0) <= 0.5;
    const hit = (a: keyof typeof PAD): boolean => PAD[a].some(down);
    const menu = !driving();
    if (now.some((_, k) => down(k))) {
      strange = false;
      holding('pad');
      // Where the browser counts a pad's button as a person, this is all it takes.
      wake();
    }
    if (hit('pause')) {
      if (scene) onward();
      else if (menu && paused) goBack();
      else if (!menu) hold();
    } else if (menu) {
      // The stick walks the buttons as the cross does, one step to a push.
      const [x, y] = g.axes;
      const push = Math.abs(x) > 0.6 || Math.abs(y) > 0.6 ? (Math.abs(x) > Math.abs(y) ? (x < 0 ? 'ArrowLeft' : 'ArrowRight') : y < 0 ? 'ArrowUp' : 'ArrowDown') : '';
      const way = down(12) ? 'ArrowUp' : down(13) ? 'ArrowDown' : down(14) ? 'ArrowLeft' : down(15) ? 'ArrowRight' : push !== pushed && !photo ? push : '';
      if (push || Math.hypot(x, y) < 0.4) pushed = push;
      if (way) holding('pad');
      if (down(MENU.before) || down(MENU.after)) {
        parlour?.step(down(MENU.before) ? -1 : 1);
        photo?.zoom(down(MENU.before) ? -1 : 1);
      }
      if (scene) {
        if (now.some((_, k) => down(k))) onward();
      } else if (way) moveFocus(way);
      else if (down(MENU.pick)) {
        const at = document.activeElement as HTMLElement | null;
        if (at && holder.contains(at)) at.click();
        else moveFocus('');
      } else if (down(MENU.back)) goBack(true);
    } else {
      if (now.some(v => v > 0.5) || Math.abs(g.axes[0] ?? 0) > 0.4) holding('pad');
      if (hit('pit')) box();
      if (down(0) && (run!.intro > 0 || run!.s.phase === 'done')) act('');
      if (hit('view')) act('KeyC');
      if (hit('restart')) act('KeyR');
      if (settings.manual && hit('up')) tapped.add('up');
      if (settings.manual && hit('down')) tapped.add('down');
    }
    // With a box to change by hand the paddle is not the boost as well.
    return { axes: g.axes, buttons: settings.manual ? now.map((v, k) => (PAD.up.includes(k) ? 0 : v)) : now };
  }
  /** One line under the title for whoever has only a pad in their hands: that it is not one the game can read, or that the browser wants a click or a key before it makes a sound. */
  function padLine(dt: number): void {
    const title = holder.firstElementChild;
    const silent = hands === 'pad' && ears?.state !== 'running' && !(audio.isMusicMuted() && audio.isSfxMuted());
    // A moment's grace, since sound that is coming takes one.
    dumb = silent ? dumb + dt : 0;
    if (!title?.classList.contains('gp-title')) return;
    const text = strange ? T.padStrange : dumb > 0.5 ? (handheld() ? T.padSoundTap : T.padSound) : '';
    const line = title.querySelector('.gp-padline');
    if (!text) line?.remove();
    else if (!line) title.querySelector('.gp-logo')!.parentElement!.append(h('p', { class: 'gp-note gp-padline', role: 'status' }, text));
    else if (line.textContent !== text) line.textContent = text;
  }
  const motors = createTouch();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** The one motor of a phone, for whoever drives with their thumbs and has the effects on. */
  function buzz(ms: number): void {
    if (ms && hands === 'touch' && !audio.isSfxMuted() && !calm.matches) navigator.vibrate?.(ms);
  }
  function rumble(force: number, ms: number, small = false): void {
    if (!small) buzz(motors.event(force, ms));
    // The same two things that still a phone still a pad, and only the one being driven with shakes.
    if (hands !== 'pad' || audio.isSfxMuted() || calm.matches) return;
    try {
      void navigator.getGamepads?.()[inHand]?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: force, weakMagnitude: force * 0.6 })?.catch(() => {});
    } catch {
      // No motors, no matter.
    }
  }

  const thumbs = createThumbs(T, touch, box);
  const pitBtn = thumbs.pit;

  // ---- furniture ----
  const icon = (d: string): SVGElement => svg('svg', { viewBox: '0 0 24 24' }, svg('path', { d }));
  const tools = h('div', { class: 'gp-tools' },
    h('button', { type: 'button', id: 'music-btn', 'data-glyph-on': ' ', 'data-glyph-off': ' ', 'data-music-on': root.dataset.musicOn, 'data-music-off': root.dataset.musicOff }),
    h('button', { type: 'button', id: 'sfx-btn', 'data-glyph-on': ' ', 'data-glyph-off': ' ', 'data-sfx-on': root.dataset.sfxOn, 'data-sfx-off': root.dataset.sfxOff }),
    // An iPhone has none to give.
    document.fullscreenEnabled ? h('button', { type: 'button', 'aria-label': T.fullscreen, onclick: () => void full() }, icon('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5')) : null);
  const holdBtn = h('button', { type: 'button', class: 'gp-hold', 'data-box': 'pause', 'aria-label': T.kPause, onclick: () => (driving() ? hold() : undefined) }, icon('M8 5v14M16 5v14'));
  /** As large as what the phone keeps for itself, which it may only know a moment after it has been turned: then its size changes, and nothing else does. */
  const edges = h('i', { class: 'gp-edges' });
  root.replaceChildren(canvas, hud.el, thumbs.el, holder, haul, holdBtn, edges, tools);
  // The switches are found by their ids, so they are in the page for this and then wait to be put on a screen.
  wireSoundToggles(audio);
  // The button does the switching for both, so that the two always say the same.
  const jukebox = createJukebox(T, { music, on: () => !audio.isMusicMuted(), flip: () => tools.querySelector<HTMLElement>('#music-btn')!.click() });
  tools.remove();
  holding(hands);
  void readKeys().then(() => holding(hands));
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
    // What the keyboard stands on is only marked for somebody who is using one.
    root.classList.remove('gp-typed');
    if (e.pointerType === 'touch') {
      holding('touch');
      thumbs.el.hidden = !driving();
      root.classList.add('gp-touching');
    }
    if (driving() && (run!.intro > 0 || run!.s.phase === 'done')) act('');
  });
  // Which part of a press sound may start from is the browser's to say: for a finger on an iPhone it is the lifting of it.
  for (const n of ['pointerup', 'touchend', 'click', 'keydown'] as const) listenUntilSwap(window, n, () => wake());
  /** Every press of any kind asks for the sound, which the first one brings and a phone call takes away again. */
  function wake(): void {
    ears = audio.effectsBus()?.ctx ?? null;
    if (heard) return;
    heard = true;
    // A call takes the sound first and the page a moment later, if at all.
    ears?.addEventListener('statechange', () => {
      if ((ears!.state as string) === 'interrupted' && driving() && run!.s.phase !== 'done') pause();
    });
    audio.start();
    music.play(run && run.kind !== 'demo' ? 'race' : 'menu');
  }

  /** When the screen that is up came up by itself, with the player's hands still on the controls. */
  let landed = -Infinity;
  /** The control last pressed. Not every browser gives a button the keyboard when a mouse presses it. */
  let pressedOn: Element | null = null;
  const trail = createTrail();
  holder.addEventListener('click', e => {
    if (performance.now() - landed >= HANDS_OFF) return void (pressedOn = (e.target as Element).closest('button, summary, .gp-out'));
    e.stopPropagation();
    e.preventDefault();
  }, true);
  /** Puts up a screen that nobody has asked for just now: it comes at the end of the driving. */
  function land(el: HTMLElement): void {
    show(el, true);
    landed = performance.now();
  }
  function show(el: HTMLElement | null, anew = false): void {
    const found = trail(holder.firstElementChild, pressedOn ?? document.activeElement, el, anew);
    pressedOn = null;
    if (parlour) {
      parlour = null;
      arrived();
      sound.stop();
      music.duck(1);
      stage?.leave?.();
      root.classList.remove('gp-studio');
    }
    photo = null;
    landed = -Infinity;
    page = null;
    clearTimeout(scouting);
    holder.replaceChildren(...(el ? [el] : []));
    // On the root and by name: a rule there that asks what is inside it has the browser look again at every change of a figure.
    root.classList.toggle('gp-covered', Boolean(el?.matches('.gp-shade, .gp-solid')));
    root.classList.toggle('gp-loading', Boolean(el?.matches('.gp-load')));
    el?.querySelector('.gp-corner')?.append(tools);
    el?.querySelector('.gp-music')?.append(jukebox.el);
    keys.clear();
    tapped.clear();
    thumbs.el.hidden = Boolean(el) || !touch.active;
    thumbs.release();
    touch.auto = settings.autoGas;
    thumbs.gas(!settings.autoGas);
    way.within(!el || paused || Boolean(scene) || Boolean(el.querySelector('.gp-btn.back')) || el.matches('.gp-load:not([role=alert])'));
    pitBtn.hidden = !run?.s.pits;
    holdBtn.hidden = Boolean(el);
    if (!el) {
      (document.activeElement as HTMLElement | null)?.blur?.();
      return;
    }
    name(el);
    // Put there before the focus moves in, so that a screen reader says where that is. Back where one came from, if one did.
    const back = found();
    back?.focus({ preventScroll: true });
    // One that is tucked away will not take it.
    if (!back || document.activeElement !== back) (el.querySelector<HTMLElement>('[data-first]') ?? el.querySelector<HTMLElement>('.gp-btn.main') ?? el.querySelector<HTMLElement>('.gp-btn') ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
    else back.scrollIntoView?.({ block: 'nearest' });
  }
  /** Every screen is a thing with a name, its heading, unless it has said otherwise. */
  function name(el: HTMLElement): void {
    if (!el.hasAttribute('role')) el.setAttribute('role', 'group');
    const words = [...el.querySelectorAll('.gp-head h2, .gp-head p')];
    const said = (words.length ? words : [el.querySelector('h1, h2')]).map(e => e?.textContent).filter(Boolean).join(', ');
    if (!el.hasAttribute('aria-label') && said) el.setAttribute('aria-label', said);
  }
  const nextPaint = (): Promise<void> => new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));

  // ---- sessions ----
  /** Counts what has been asked for, so that anything overtaken while it loads stands down. */
  let asked = 0;
  const cast = (list: Entry[]): string => list.map(e => `${e.driver.id}${e.team}${e.player ? `*${e.driver.short}${e.driver.nation}` : ''}`).join();
  const seatOf = (entries: Entry[]): number => Math.max(0, entries.findIndex(e => e.player));
  const ownOf = (entries: Entry[]): TeamId => entries[seatOf(entries)].team;
  /** Whether what is up or on its way will do. A season is driven from the player's own garage; for a day in somebody else's car any will, and nobody waits for another. */
  const fits = (id: CircuitId, wet: boolean, entries: Entry[], kept: boolean): boolean => site?.id === id && site.wet === wet && (!kept || site.own === ownOf(entries));
  /** Lays a circuit, or gives back the one that is up or on its way when it is the same. Never two: `stage.load` lets go of the last one first. */
  function lay(id: CircuitId, wet: boolean, entries: Entry[], kept = false): Site {
    // A level that has kept this machine at half the rate is one too many: the next circuit goes up on the one below.
    const strained = Boolean(site?.up && stage && settings.quality === 'auto' && stage.strain > STRAINED && lowerLevel(usualLevel()) !== null);
    if (site && fits(id, wet, entries, kept) && !down && !strained) return site;
    const own: Site = { own: ownOf(entries), id, wet, track: null, entries, ready: Promise.resolve(), up: false, fresh: true };
    site = own;
    root.classList.add('gp-bare');
    // What is this circuit's alone comes along with what all of them have, and not after it.
    void myTurn(RANK.circuit).then(() => void (site === own && loadLand(id).catch(() => {})));
    const work = async (): Promise<void> => {
      await nextPaint();
      await furnish();
      if (gone || site !== own) return;
      track = own.track = laid && laid.id === id && !wet ? laid : buildTrack(id, wet);
      laid = null;
      if (down || strained || !stage) {
        try {
          raise();
        } catch (error) {
          // Not even once: this browser never will.
          if (!stage) {
            asked++;
            unable();
          }
          throw error;
        }
      }
      await stage!.load(track, entries, seatOf(entries));
      own.up = true;
      if (site === own) root.classList.remove('gp-bare');
    };
    own.ready = work().catch(error => {
      if (site !== own) return;
      site = null;
      throw error;
    });
    // Whoever is waiting hears of it; when nobody is, the next to ask tries again.
    own.ready.catch(() => {});
    return own;
  }
  /** Puts another field on the circuit that is up. It counts as on its way until that field can be drawn, and one that is overtaken meanwhile is never put on. */
  function dress(entries: Entry[]): Promise<void> {
    const at = site!;
    const before = at.ready;
    asked++;
    run = null;
    Object.assign(at, { entries, up: false, fresh: true, bare: false });
    at.ready = before.catch(() => {}).then(async () => {
      if (site !== at || at.entries !== entries) return;
      await stage!.recast(entries, seatOf(entries));
      if (at.entries === entries) at.up = true;
    });
    at.ready.catch(() => {
      if (site === at) site = null;
    });
    return at.ready;
  }
  /** Lays what is likely to be asked for next, once the choice has stood for a while. Where the circuit is up already, only the cars on it are changed, and sooner. */
  function scout(after: number, id: CircuitId, wet: boolean, list: Entry[], kept = false): void {
    const entries = asSaid(list);
    clearTimeout(scouting);
    const same = Boolean(site?.up) && fits(id, wet, entries, kept);
    scouting = window.setTimeout(() => {
      // Another window's news may draw a page in a tab that has let go of everything: nothing is laid there until somebody looks.
      if (asleep) return;
      if (fits(id, wet, entries, kept)) {
        // Not under the film, which would stop for it.
        if (!run && site!.up && !down && (site!.bare || cast(site!.entries) !== cast(entries))) dress(entries).catch(() => {});
        return;
      }
      asked++;
      run = null;
      lay(id, wet, entries, kept);
    }, same ? Math.min(after, SCOUT_SURE) : after);
  }
  /** False when something else was asked for meanwhile, and what was to follow should not. */
  async function begin(kind: Run['kind'], mode: Mode, id: CircuitId, list: Entry[], o: { rival?: string | null; again: () => void; laps?: number; wet?: boolean; stamp?: string }): Promise<boolean> {
    const entries = asSaid(list);
    const mine = ++asked;
    const held = (): boolean => !gone && mine === asked;
    const wet = Boolean(o.wet);
    clearTimeout(scouting);
    run = null;
    scene = awaited = null;
    stage?.strike();
    hud.el.hidden = true;
    hud.film(false);
    sound.stop();
    let at = lay(id, wet, entries, kind === 'season');
    const asIs = at.fresh && !at.bare && cast(at.entries) === cast(entries);
    // The film behind the menu comes when it comes, and another go at the same stop is only a moment away: what is on the screen stays until it is there.
    if (kind !== 'demo' && (!at.up || (!asIs && kind !== 'drill'))) {
      const l = screens.loading(screens.placeOf(T, id));
      show(l.el);
      l.set(0.35);
      await nextPaint();
      if (!held()) return false;
      l.creep();
    }
    try {
      // It may be put up afresh while it is waited for, on another canvas.
      for (; !at.up; at = site!) {
        await at.ready;
        if (!held()) return false;
      }
      if (!asIs) await stage!.recast(entries, seatOf(entries));
      if (!held()) return false;
    } catch {
      if (!held()) return false;
      site = null;
      filming = -1;
      // The film can be done without; a session cannot.
      if (kind !== 'demo') show(screens.lost(T, () => (kind === 'season' && o.stamp !== stampOf(career) ? season() : afresh(o.again)), home));
      return true;
    }
    at.fresh = at.bare = false;
    if (!track) return false;
    // Wiped in another window while this was being laid.
    if (kind === 'season' && !career) return overtaken(), true;
    const difficulty = kind === 'season' ? career!.difficulty : settings.difficulty;
    const s = kind === 'drill' ? createDrill(track, { entries, difficulty, seed: 1, manual: settings.manual, autoBrake: helps(settings.autoBrake, wet), steady: helps(settings.steady, wet) }) : createSession(track, {
      mode, laps: o.laps ?? settings.laps, entries, difficulty, pace: paceAt(loadForm(), difficulty), seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
      manual: settings.manual, autoBrake: helps(settings.autoBrake, wet), toll: kind === 'demo' ? 'none' : settings.toll, steady: helps(settings.steady, wet), demo: kind === 'demo', foe: o.rival, edge: kind === 'season' ? career!.edge ?? EDGE : 0, nursed: !settings.stops
    });
    const trial = kind === 'trial' ? medalTimes(track) : kind === 'drill' ? drillTimes(id, wet, helping(wet)) : null;
    const best = kind === 'drill' ? bestVisit(id, wet, helping(wet)) : bestLaps()[id] ?? null;
    let goal: number | null = !trial ? null : kind === 'trial' ? lapGoal(trial, best) : nextMedal(trial, best);
    let field: Run['field'] = [];
    if (mode === 'quali') {
      field = qualifiers(track, career!, paceAt(loadForm(), difficulty));
      goal = (field.find(q => q.entry.driver.id === career!.rival) ?? field[0]).time;
    }
    const ghost = kind === 'trial' ? loadGhost(id) : null;
    run = { kind, level: difficulty, mode, id, s, rival: o.rival ?? null, goal, laps: 0, voided: 0, had: best, field, ghost, pace: ghost && lapClock(track, ghost), shares: mode === 'race' ? [] : sectorShares(track, speedProfile(track, specFor(TRIAL_TEAM, wet))), medals: trial, intro: mode === 'race' && kind !== 'demo' && kind !== 'drill' ? INTRO : 0, after: 0, luck: (Math.random() * 2 ** 31) | 0, home: null, shown: false, again: o.again, stamp: o.stamp ?? '' };
    paused = false;
    flash = 0;
    fade = 0;
    nag = clock + INTRO;
    contest = createContest();
    open = s.wear ? pitWindow(s.laps) : null;
    radio = s.wear && kind !== 'demo' && kind !== 'drill' ? pitRadio(s.laps) : null;
    wall = createWall();
    spins = falls = 0;
    cut = false;
    racing = null;
    gambling = false;
    shown = foretold = false;
    places = createPlaces(s.cars[s.player].position);
    asks = 0;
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
    hud.bind(s, run.rival, {
      title: mode === 'quali' ? T.quali : kind === 'drill' ? T.drillShort : T.trial, aims: aims(run), best: kind === 'drill' ? best : null,
      tip: settings.starts < TAUGHT, box: settings.stops < TAUGHT_BOX, leave: settings.aways < TAUGHT_AWAY
    });
    hud.coax(!settings.knowsBoost && settings.sawBoost);
    if (heard) music.play('race');
    if (kind === 'drill') stage!.rig.forget();
    // The season may have been raced on elsewhere while this circuit was being laid, and there is no sense in driving a race that cannot count.
    if (kind === 'season' && run.stamp !== stampOf(career)) overtaken();
    return true;
  }

  const nextMedal = (times: Record<Medal, number>, best: number | null): number | null => {
    const left = Object.values(times).filter(v => v < (best ?? Infinity));
    return left.length ? Math.max(...left) : best;
  };
  /** The lap to drive for against the clock: a medal, or one's own best where that is the nearer thing. */
  const lapGoal = (times: Record<Medal, number>, best: number | null): number => {
    const { medal, own } = aimAt(times, best);
    return own || !medal ? best! : times[medal];
  };
  const surname = (e: Entry): string => e.driver.name.split(' ').at(-1)!;
  /** The times on the board: the pole and the rival's, or the three medals. */
  function aims(r: Run): Aim[] {
    if (r.medals) {
      const names = { gold: T.medalGold, silver: T.medalSilver, bronze: T.medalBronze };
      const list = MEDALS.map(([m]) => ({ label: names[m], time: r.medals![m], kind: m as string, on: r.medals![m] === r.goal, won: (r.held ?? Infinity) <= r.medals![m] }));
      // Against the clock one's own best is always up with them.
      const mine = r.kind === 'trial' ? bestLaps()[r.id] : undefined;
      if (mine !== undefined) return [...list, { label: T.best, time: mine, kind: 'mine', on: mine === r.goal }];
      // With them all taken it is the player's own best that is left to beat.
      return list.some(a => a.on) || r.goal === null ? list : [...list, { label: T.best, time: r.goal, on: true }];
    }
    if (r.mode !== 'quali') return [];
    const foe = r.field.find(q => q.entry.driver.id === r.rival);
    return [{ label: T.poleTime, time: r.field[0].time, on: !foe }, ...(foe ? [{ label: surname(foe.entry), time: foe.time, kind: 'foe', on: true }] : [])];
  }

  /** The pause menu, which says so while the circuit is being laid again under a race on hold. */
  let bench: HTMLElement | null = null;
  function pause(padGone = false): void {
    if (!run || paused || run.s.phase === 'done') return;
    paused = true;
    music.pause(true);
    sound.hush(true);
    bench = screens.pause(T, site && !site.up ? T.building : padGone ? T.padGone : spins > 1 && !helps(settings.steady, Boolean(run.s.track.def.wet)) ? T.steadyHint : '', true, resume, () => (unpause(), run!.again()), () => options(() => reopen(), true), () => (unpause(), leave()), canShoot(run) ? shoot : undefined, run.kind === 'trial' ? T.quitTrial : T.quit);
    show(bench);
  }
  /** Not from among the crew, nor before there is anything to see. */
  const canShoot = (r: Run): boolean => Boolean(stage?.world && !stage.lost && site?.up && !r.s.cars[r.s.player].pit && r.intro <= 0 && r.s.phase !== 'done');
  function shoot(): void {
    if (!run || !canShoot(run)) return;
    const { s, id } = run;
    const taken = createPhoto(T, {
      stage: () => (stage && !stage.busy && !stage.lost && site?.up ? stage : null), track: s.track, cars: s.cars, player: s.player, laps: s.laps, shine: settings.shine,
      title: `${screens.placeOf(T, id)}  \u00b7  Super Paddock`,
      back() {
        hud.el.hidden = false;
        reopen();
      }
    });
    show(taken.el);
    hud.el.hidden = true;
    photo = taken;
  }
  /** The season has been raced on elsewhere while this race of it was out: to count it as well would put the season back. */
  function overtaken(): void {
    paused = true;
    music.pause(true);
    sound.hush(true);
    land(screens.moved(T, () => (unpause(), leave())));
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
    // Never into a race that cannot be seen yet: the menu waits for the circuit.
    if (site && !site.up) return reopen();
    unpause();
    const wet = Boolean(run.s.track.def.wet);
    run.s.autoBrake = helps(settings.autoBrake, wet);
    run.s.manual = settings.manual;
    run.s.steady = helps(settings.steady, wet);
    if (stage) stage.rig.view = settings.view;
    stage?.cut();
    show(null);
  }
  function leave(): void {
    const back = run?.kind === 'drill' ? drillBack : run?.kind === 'season' && career ? season : menu;
    // Against the clock there is something to show for it, once a lap has been driven.
    const card = run?.kind === 'trial' && run.laps ? outingOf(run) : null;
    lull();
    void film();
    if (card) show(card);
    else back();
  }
  /** What came of a time attack. Everything on it was kept as it happened. */
  function outingOf(r: Run): HTMLElement {
    const me = r.s.cars[r.s.player];
    return screens.outing(T, r.id, { laps: r.laps, voided: r.voided, lap: me.bestLap || null, best: bestLaps()[r.id] ?? (me.bestLap || null), had: r.had, medal: medals()[r.id] ?? null, times: r.medals! }, r.again, pickTrial, home);
  }

  function onEvent(e: RaceEvent): void {
    const { s, rival } = run!;
    const me = s.cars[s.player];
    switch (e.type) {
      case 'light':
        sound.beep(false);
        break;
      case 'go':
        sound.beep(true);
        sound.cheer(1);
        rumble(0.6, 260);
        break;
      case 'launch':
        // A perfect one is boost in hand, and a bad one was in the revs.
        hud.flash(e.grade === 'perfect' ? 'boost' : 'revs', e.grade === 'perfect');
        if (e.grade === 'perfect') {
          sound.chime(true);
          rumble(0.9, 420);
        } else if (settings.starts < TAUGHT) hud.tell('hint', e.grade === 'slow' ? T.slowStart : T.wildStart, { tone: 'bad' });
        settings.starts++;
        saveSettings(settings);
        break;
      case 'lap': {
        if (e.car !== s.player || run!.kind === 'drill') break;
        if (run!.kind === 'trial') {
          run!.laps++;
          // A lap that did not count is shown as that and nothing else.
          if (!e.clean) {
            run!.voided++;
            hud.lap(e.time, 'lost');
            hud.note(T.lapVoid, 'bad');
          }
        }
        // The first lap of a race is always the fastest so far, and at the flag there is better to say.
        if (e.clean && (s.mode !== 'race' || (e.best && me.lap > 1 && !me.finished))) lapDone(e.time);
        if (s.mode === 'race' && me.lap + 1 === s.laps) sayFinal(s);
        break;
      }
      case 'sector':
        // Nor is a sector of a lap that will not count held against anything.
        if (run!.kind === 'drill' || (s.mode === 'trial' && !s.cleanLap)) break;
        if (s.mode === 'race') {
          if (e.delta !== null) hud.sector(e.time, e.delta);
        } else {
          // Against the lap being chased, until there is one of the player's own that is better.
          const at = run!.shares[e.index];
          const due = run!.goal === null || e.delta !== null ? null : run!.goal * at;
          hud.sector(e.time, e.delta ?? (due && e.time - due));
          if (s.mode === 'quali') hud.placed(placed(run!, e.time, at));
        }
        break;
      case 'finish':
        if (e.car !== s.player) break;
        if (s.mode === 'quali') {
          if (!count(run!)) break;
          const n = placed(run!, me.bestLap, 1);
          hud.placed(n);
          hud.shout(n === 1 ? T.pole : fill(T.finished, { n }));
          if (n === 1) {
            flash = 0.4;
            audio.playSfx('score');
            sound.cheer(1.2);
          } else sound.chime(n <= 8);
          break;
        }
        if (s.mode !== 'race' || !count(run!)) break;
        hud.hush();
        goHome(run!);
        hud.shout(run!.home!.joy === 3 ? T.champion : e.position === 1 ? T.won : e.position <= 3 ? T.podium : fill(T.finished, { n: e.position }));
        sound.cheer(e.position <= 3 ? 1.6 : 0.7);
        flash = e.position <= 3 ? 0.5 : 0.2;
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
          hud.flash(e.car, e.gained);
          if (e.gained) sound.chime(true);
          places.settle(me.position);
          hud.flash('place', e.gained);
        }
        break;
      }
      case 'apex':
        if (e.grade === 'perfect') hud.flash('boost', true);
        // A word only for whoever has asked to be told: otherwise the light on the boost going up is all there is to it.
        // On the way to the pits a corner is there to be left, and praise for it is one more thing to read.
        if (settings.apexes && e.grade === 'perfect' && !me.boxing && !me.pit) {
          hud.tell('praise', T.perfect);
          sound.chime(true);
        }
        break;
      case 'spark':
        rumble(0.25, 60);
        break;
      case 'broke': {
        stage!.fleet!.shed(e.car, e.part, s.cars[e.car]);
        if (e.car !== s.player) break;
        hud.flash(e.part, false);
        // What to do about it goes with it, where there is something to be done.
        hud.tell('broke', fill(s.wear && !me.boxing && !me.pit && s.laps - me.lap > 1 && wantsPit(me.health) ? T.brokePit : T.broke, { what: (WHEELS as readonly string[]).includes(e.part) ? T.wheel : T[e.part as 'engine'] }), { tone: 'bad' });
        sound.hit(1, true);
        stage!.rig.kick(1);
        break;
      }
      case 'pit':
        if (e.car !== s.player) break;
        if (e.phase === 'in') entered = s.time;
        if (e.phase === 'go') {
          // After the flag the car sees to itself, and there is nothing to be proud of.
          if (!me.finished) release(s, e.grade);
        } else if (e.phase === 'stop' && me.pit!.gain) {
          sound.chime(true);
          rumble(0.4, 120);
        }
        break;
      case 'speeding':
        hud.flash('lim', false);
        hud.note(`+${e.cost.toFixed(1)}`, 'bad');
        rumble(0.5, 200);
        break;
      case 'cut':
        hud.note(`+${e.cost.toFixed(1)}`, 'bad');
        rumble(0.5, 200);
        // Said once: from then on the figure beside the clock and the light on the boost are enough.
        if (!cut) hud.tell('news', T.cut, { tone: 'bad', seen: () => (cut = true) });
        break;
      case 'away':
        hud.unsay('leave');
        hud.flash('boost', e.well);
        if (!e.well) break;
        sound.chime(true);
        rumble(0.7, 260);
        break;
      case 'visit':
        visited(s, e.visit);
        break;
      case 'getaway':
        settings.aways++;
        saveSettings(settings);
        sound.chime(true, AFTER_GO);
        rumble(0.7, 260);
        break;
      case 'merge':
        // The race to the exit is told in one place, which lights up; words over it would be the same thing twice.
        rumble(0.25, 120);
        break;
      case 'splash': {
        sound.splash(e.force);
        const felt = motors.splash(e.force);
        rumble(felt.force, felt.ms, true);
        buzz(felt.buzz);
        // The water snatches at the car: one small swing of the picture, and no words.
        stage!.rig.kick(e.force * 0.4);
        break;
      }
      case 'missedPit':
        if (run!.kind === 'drill') break;
        hud.tell('answer', e.again ? T.missedPit : T.tooLate, { tone: 'bad' });
        break;
      case 'spun':
        // Twice in a race is enough to be told there is help, but nobody opens a menu in a spin: it waits in the pause and on the results.
        spins++;
        falls++;
        break;
      case 'reset':
        falls++;
        stage!.cut();
        break;
      case 'freed':
        stage!.cut();
        break;
    }
  }

  /** Where a lap this far through would stand on the grid. */
  const placed = (r: Run, time: number, share: number): number => 1 + r.field.filter(q => q.time * share < time).length;

  /** Seconds to the rival within which the last lap is about them. */
  const CLOSE = 3;
  function sayFinal(s: Session): void {
    const me = s.cars[s.player];
    const them = s.cars.findIndex(c => c.entry.driver.id === run!.rival);
    const ahead = them >= 0 && s.cars[them].dist > me.dist;
    const gap = them < 0 ? CLOSE : ahead ? timeGap(s, them, s.player) : timeGap(s, s.player, them);
    hud.tell('news', `${T.lastLap}${gap < CLOSE ? ` \u00b7 ${fill(ahead ? T.finalAhead : T.finalBehind, { name: surname(s.cars[them].entry), gap: num(T, gap, 1) })}` : ''}`, { tone: 'good' });
  }

  // ---- the pits ----
  /** Whether the pits have all of the player's attention, so that nothing else is to be said across them. */
  const busy = (): boolean => {
    return Boolean(run?.s.cars[run.s.player].pit) || Boolean(run?.s.duel?.road);
  };
  /** The last call for the pits has had its side of the road said, and this visit its forecast. */
  let shown = false;
  let foretold = false;
  let entered = 0;
  let racing: Session['duel'] = null;
  let gambling = false;
  /** The board goes up: the time of it beside the clock, and all the rest on the results, where there is time to read it. */
  function release(s: Session, grade: string | undefined): void {
    const me = s.cars[s.player];
    const p = me.pit!;
    // What the crew took, and no part of it what was spent waiting for somebody to come by.
    const time = Math.round(crewTime(p) * 100) / 100;
    const well = !p.given;
    settings.stops++;
    s.nursed = false;
    if (p.tapped !== undefined) settings.tapped = true;
    if (grade) settings.aways = grade === 'perfect' ? settings.aways + 1 : 0;
    saveSettings(settings);
    // With no foot on it at all it is not the revs that want explaining.
    if (grade === 'slow' && revsOf(me) < 0.15 && hands !== 'touch') hud.tell('answer', fill(T.pitGas, { key: gasKey() }), { tone: 'good', so: () => me.vx < 6 });
    const clean = p.jobs.length === 1;
    const theirs = s.cars.reduce((a, c, k) => (k !== s.player && c.quickest && (a < 0 || c.quickest < s.cars[a].quickest) ? k : a), -1);
    const best = clean && well ? offerStop(run!.id, time) : null;
    const field = clean && well && theirs >= 0 && time < Math.round(s.cars[theirs].quickest * 100) / 100;
    if (!well && !takenOn(p) && !settings.tapped) run!.tapNews = true;
    hud.note(`${num(T, time, 2)} s`, best || p.gain ? 'good' : p.late > 0.05 ? 'bad' : '', 3);
    if (best || field) {
      sound.cheer(0.8, AFTER_GO);
      sound.chime(true, AFTER_GO);
    } else if (grade === 'perfect') sound.chime(true, AFTER_GO);
    rumble(grade === 'perfect' ? 0.9 : 0.5, 300);
  }
  /** Whether the car will see to some of the braking for whoever has it in their hands now. */
  const helping = (wet: boolean): boolean => helps(settings.autoBrake, wet) || (touch.active && touch.auto);
  /** Back on the circuit: the whole of it against the best there has been here. */
  function visited(s: Session, v: Visit): void {
    const r = run!;
    const wet = Boolean(s.track.def.wet);
    v.cost.way = wayLost(r.id, wet, v.helped, v.way);
    const had = v.plain ? offerVisit(r.id, wet, v.time, v.helped) : bestVisit(r.id, wet, v.helped);
    const parts = v.plain ? offerParts(r.id, wet, v.parts, v.helped) : bestParts(r.id, wet, v.helped);
    const better = v.plain && had !== null && v.time < had - 0.004;
    if (v.plain && r.kind !== 'drill') {
      const times = raceTimes(r.id, wet, v.helped, s.cars[s.player].entry.team);
      if (!r.visit || v.time < r.visit.visit.time) r.visit = { visit: v, medal: medalFor(times, v.time) };
    }
    if (r.kind !== 'drill') hud.tell('news', `${T.visit} ${num(T, v.time, 2)} s${better ? ` \u00b7 ${T.best}` : ''}`, { tone: better ? 'good' : '' });
    if (better) {
      sound.chime(true);
      sound.cheer(0.8);
    }
    if (r.kind === 'drill') r.over = { visit: v, had, parts, since: 0 };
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
    const helped = visit ? visit.helped : helping(wet);
    const times = drillTimes(r.id, wet, helped);
    const medal = visit?.plain ? medalFor(times, visit.time) : null;
    if (medal && awardDrill(r.id, wet, medal)) sound.cheer(1);
    land(screens.drilled(T, r.id, { visit, had, parts, times, flawless: perfectVisit(r.id, wet, helped), medal, won: drilled(wet)[r.id] ?? null }, r.again, pickDrill, leave));
  }

  /** Seconds before the end of the limit from which there is a word about the press that counts there. */
  const AHEAD = 1.8;
  /** What there is to say on the way in and out: only what has to be done about it. */
  function guide(s: Session): void {
    const me = s.cars[s.player];
    const p = me.pit;
    const line = lineIn(s);
    hud.hold('hint', s.mode === 'race' && s.phase === 'grid' && !s.demo && s.track.def.wet ? T.wetStart : '');
    hud.hold('drive', p?.phase !== 'in' ? '' : takenOn(p) ? fill(T.taken, { key: gasKey() }) : me.boxing && (p.idle ?? 0) > 2 ? fill(T.idle, { key: gasKey() }) : '', { tone: 'bad' });
    hud.hold('back', wrongWay(s) ? T.wrongWay : '', { tone: 'bad' });
    // By the road and not by the clock: what is to be done at a line is of use only as it comes. Said the first time; from then on the light on the boost is enough.
    hud.hold('leave', p?.phase === 'out' && settings.stops <= TAUGHT_BOX && line !== null && line > -AHEAD && line <= 0 ? fill(T.awayTip, { key: keyFor('boost') }) : '');
    // Down the slip road the place at the other end stands beside the place.
    if (!p) foretold = false;
    else if (p.phase === 'in' && me.boxing && !foretold && !brakeFor(s) && s.time > entered + 0.4) {
      foretold = true;
      const f = run!.kind === 'drill' || flagged(s) ? null : forecast(s);
      if (f) hud.foresee(f.place);
    }
    // What the stop itself costs is no loss to be told of: the line under the place says what will come back.
    if (p) places.settle(me.position);
    // How the race for the road at the end of it came out, once both of them are there.
    const now = s.phase === 'live' ? s.duel : null;
    if (now) racing = now;
    else if (racing && !p) {
      const them = s.cars[racing.car];
      const first = gapTo(them.place.s, me.place.s, s.track.length) > 0;
      if (Math.abs(gapTo(me.place.s, them.place.s, s.track.length)) < 120) {
        hud.flash(racing.car, first);
        hud.flash('place', first);
      }
      places.settle(me.position);
      racing = null;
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
    root.classList.toggle('gp-line', counts(s));
    // What the next press would do, for as long as that is a question, and whether it is wanted.
    const c = pitCall(s);
    if (pitBtn.textContent !== c.text) pitBtn.textContent = c.text;
    pitBtn.classList.toggle('soft', c.soft);
    pitBtn.classList.toggle('called', c.on);
    pitBtn.classList.toggle('ask', c.ask);
    hud.call(c);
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

  /** Seconds until a hint that nobody got to see is given again: by then the last one has been up or is out of date. */
  const AGAIN = 9;
  /** Says what to press when it would help, and no more often than that. */
  function advise(s: Session): void {
    const me = s.cars[s.player];
    if (me.boosting && !boosting && ++boosts === 3) {
      settings.knowsBoost = true;
      saveSettings(settings);
      hud.coax(false);
    }
    boosting = me.boosting;
    guide(s);
    if (s.phase === 'live' && !busy()) {
      const moved = places.look(clock, me.position);
      if (moved) hud.flash('place', moved > 0);
      if (moved > 0) sound.chime(false);
    }
    if (contest.look(s)?.kind === 'stays' && !gambling) {
      gambling = true;
      // Whoever is behind already does not have to be caught.
      if (s.cars[s.foe].dist > me.dist) hud.flash(s.foe, true);
    }
    const word = s.phase === 'live' && radio?.(s, run!.rival);
    // A broken car is called in for that, and not told in the same breath to think about it.
    const as = word && !(word.call && wantsPit(me.health)) ? wall(word.say) : '';
    if (word && as === 'call') {
      const next = word.say === 'undercut' ? word.car : -1;
      hud.tell('wall', fill(T[word.say === 'goodLap' ? 'stopOrNext' : word.say === 'softNow' ? 'stopNow' : word.say as 'undercut'], { name: surname(s.cars[word.car].entry) }), {
        // Whoever was to be got past with a stop may be gone by then.
        tone: word.tone, so: () => !me.boxing && !me.pit && (next < 0 || s.cars[next].position === me.position - 1)
      });
    } else if (word && as === 'row') hud.flash(word.car, true);
    else if (word && as === 'stops') {
      hud.flash('stops', word.tone === 'good');
      run!.stopped = (run!.stopped ?? 0) + (word.say === 'cameOut' ? 1 : (word.say === 'stopsWon' ? 1 : -1) * word.n!);
    }
    if (s.phase !== 'live' || me.pit) return;
    // Which side to be on, in time to get there.
    const togo = laneOf(s.track).off - fromLine(s.track, me.place.s);
    if (!me.boxing || nextLap(s) || togo < -120) shown = false;
    else if (!shown && togo > 0 && togo < Math.max(170, me.vx * 4)) {
      // Once for each call: braking for the way in must not make it news again.
      shown = true;
      const way = pitSide(s.track) < 0 ? -1 : 1;
      hud.tell('side', way < 0 ? T.pitLeft : T.pitRight, { tone: 'good', way, so: () => me.boxing && !me.pit && !nextLap(s) });
    }
    // The first stop is over, wherever it was made: from here on the tyres wear right down.
    if (clock >= nag && s.wear && settings.stops && !settings.knowsWear) {
      nag = clock + AGAIN;
      hud.tell('hint', T.wornTip, { seen: () => {
        settings.knowsWear = true;
        saveSettings(settings);
      } });
    }
    // Said once for good. From then on the button or the bar itself is lit whenever there is some to spend, until it has been found.
    if (clock >= nag && !settings.knowsBoost && !settings.sawBoost && me.boost > 0.3 && me.vx > 45 && Math.abs(me.steer) < 0.15 && !me.boosting && !me.owed) {
      // It may have to wait for something that matters more, and then be out of date: only once it has been up is it said, and otherwise it is said again.
      nag = clock + AGAIN;
      hud.tell('hint', fill(T.boostReady, { key: keyFor('boost') }), { tone: 'good', so: () => !me.boosting && !me.owed, seen: () => {
        settings.sawBoost = true;
        saveSettings(settings);
        hud.coax(true);
      } });
    }
    thumbs.el.classList.toggle('coax', !settings.knowsBoost && settings.sawBoost && me.boost > 0.3);
  }

  function lapDone(time: number): void {
    const r = run!;
    const mine = r.kind !== 'trial' ? null : r.s.bestTrace;
    if (r.kind !== 'trial') {
      if (r.s.mode === 'race') hud.note(lapTime(time), 'good');
      return;
    }
    const medal = medalFor(r.medals!, time);
    if (offerLap(r.id, time, mine)) {
      r.ghost = mine;
      r.pace = mine && lapClock(r.s.track, mine);
      // The clock stands at it for a moment, in gold.
      hud.lap(time, 'gold');
      audio.playSfx('score');
    } else hud.lap(time, '');
    if (medal && awardMedal(r.id, medal)) sound.cheer(1);
    r.goal = lapGoal(r.medals!, bestLaps()[r.id] ?? null);
    r.held = Math.min(r.held ?? Infinity, time);
    hud.aim(aims(r));
  }

  /** The screens for what was counted at the flag, once the player has had a look round. */
  function finish(): void {
    const r = run!;
    r.shown = true;
    hud.el.hidden = true;
    r.end!();
  }
  const stampOf = (c: Career | null): string => (c ? [c.luck, c.year, c.titles, c.round, c.rival].join() : '');
  /** Counts the run, the first time it is asked. False where another window has raced the season on, and there is nothing to count it into. */
  function count(r: Run): boolean {
    // Asked of the device itself: the news of another window's save may still be on its way.
    if (!r.end && r.kind === 'season' && r.stamp !== stampOf(career = loadCareer() ?? career)) return false;
    r.end ??= settle(r);
    return true;
  }
  /**
   * The chequered flag. Everything that was earned is counted and put away at once, so that nothing pressed, shut or reloaded
   * on the way home can lose it. What it hands back only shows it.
   */
  function settle(r: Run): () => void {
    const { s } = r;
    const order = (r.order = classification(s));
    if (r.mode === 'quali') {
      const c = career!;
      const mine = s.cars[s.player].bestLap;
      const times = [...r.field, { entry: s.cars[s.player].entry, time: mine }].sort((a, b) => a.time - b.time);
      // Once a round, however often it is qualified for again.
      if (times[0].entry.player && c.poleAt !== c.round) {
        c.poles = (c.poles ?? 0) + 1;
        c.poleAt = c.round;
      }
      c.qualified = { round: c.round, ids: times.map(q => q.entry.driver.id) };
      saveCareer(c);
      const was = stampOf(c);
      return () => {
        sound.stop();
        // Should another window have raced on since the flag, this grid is of a round that has been and gone.
        const go = (): void => (stampOf(career) !== was ? season() : race(times.map(q => q.entry)));
        land(screens.grid(T, r.id, times.map(q => ({ id: q.entry.driver.id, team: q.entry.team, value: lapTime(q.time) })), c.rival, times[1].time - mine, go, leave, screens.planOf(T, settings.toll, settings.laps)));
        page = () => void (stampOf(career) !== was && season());
      };
    }
    const level = r.level;
    const gaps = gapsOf(s);
    const rows = gaps.map(({ car, laps, seconds }, at) => {
      const c = s.cars[car];
      const value = at === 0 ? lapTime(winnerTime(s, c)) : laps ? `+${laps === 1 ? T.lapOne : fill(T.lapsN, { n: laps })}` : `+${seconds.toFixed(1)}`;
      return { id: c.entry.driver.id, team: c.entry.team, value };
    });
    const place = rows.findIndex(q => q.id === PLAYER.id) + 1;
    // Asked before this race is counted among the wins.
    if (place <= 3) r.told = toldOf(r);
    offerFinish(r.id, place, level);
    // Water that has beaten somebody is answered once with help for it, and says nothing of the level they are at.
    const beaten = Boolean(s.track.def.wet) && falls > 1 && !(s.steady && s.autoBrake);
    const form = loadForm();
    // A car that was walked away from says nothing of how anybody drives.
    if (!s.retired) saveForm(learn(form, level, drivenGap(wonBy(s), s.time, s.wear && !s.cars[s.player].stops, r.kind === 'season' ? s.cars[s.player].entry.team : undefined), s.time, holds(level, place, s.foe < 0 ? null : order.indexOf(s.foe) + 1, beaten), place === 1));
    // The last page of a season has no next race to offer it for, so it is kept for one that has.
    const offers = beaten && !settings.rainAsked && !(r.kind === 'season' && career!.round + 1 >= SEASON.length);
    const dries = (go: () => void): (() => void) | null => offers ? () => {
      for (const key of ['steady', 'autoBrake'] as const) if (settings[key] === 'off') settings[key] = 'wet';
      saveSettings(settings);
      go();
    } : null;
    // Whoever wins easily again and again is asked whether they would like it harder, and whoever keeps coming last the other way about.
    const rung = climb(loadRungs(level), level, beaten || s.retired ? '' : signOf(level, place, rows.length, gaps[1].laps ? Infinity : gaps[1].seconds, paceAt(form, level) > RIVAL_PACE[level], TEAMS[s.cars[s.player].entry.team].rank === 1));
    saveRungs(rung.rungs);
    const offer = (go: () => void): { to: Difficulty; go: () => void } | null => rung.offer && rung.offer !== settings.difficulty ? {
      to: rung.offer, go: () => {
        settings.difficulty = rung.offer!;
        saveSettings(settings);
        go();
      }
    } : null;
    bank(POINTS[place - 1] ?? 0);
    // Whose crew was quickest, for tyres and nothing else, and where that leaves the player's.
    const own = s.cars[s.player].quickest;
    const crews = s.cars.filter(c => c.quickest).sort((a, b) => a.quickest - b.quickest);
    const rank = crews.findIndex(c => c.entry.player) + 1;
    // A place among the crews is told where it is something to be told.
    const stops: [string, string][] = own ? [[T.yourStop, `${num(T, own, 2)} s${crews.length > 1 && rank <= crews.length / 2 ? ` \u00b7 P${rank}` : ''}`]] : [];
    if (r.visit) stops.push([T.visit, `${num(T, r.visit.visit.time, 2)} s${r.visit.medal ? ` \u00b7 ${{ gold: T.medalGold, silver: T.medalSilver, bronze: T.medalBronze }[r.visit.medal]}` : ''}`]);
    // What they were worth in the duel, whichever way it went.
    const worth = contest.won();
    if (worth) stops.push([T.stopDuel, fill(T.stopGain, { s: `${worth.by < 0 ? '\u2212' : '+'}${num(T, Math.abs(worth.by), 1)}`, name: surname(s.cars[s.foe].entry) })]);
    if (r.stopped) stops.push([T.gridPlaces, `${r.stopped > 0 ? '+' : '\u2212'}${Math.abs(r.stopped)}`]);
    // And what was kept back while driving, or never got its turn.
    const worn = !s.wear || settings.knowsWear ? '' : settings.stops ? T.wornTip : settings.starts <= TAUGHT ? T.wornNote : '';
    // Whoever did not win is told who was next and by how little, and anybody that it was their best race here so far. One that ended a lap down was a shorter one, and has no seconds.
    const ahead = place > 1 ? gaps[place - 2] : null;
    const short = ahead && !gaps[place - 1].laps ? { s: gaps[place - 1].seconds - ahead.seconds, name: surname(s.cars[ahead.car].entry) } : null;
    const better = gaps[place - 1].laps ? null : offerRace(r.id, Boolean(s.track.def.wet), s.laps, s.wear, flagTime(s.cars[s.player]));
    const said = { level, stops, short, better: better && better >= 0.1 ? better : 0, visit: r.visit?.visit ?? null, notes: [spins > 1 && !s.steady && !offers ? T.steadyHint : '', r.tapNews ? T.tapNews : '', worn].filter(Boolean) };
    const films: ((next: () => void) => void)[] = [];
    const first = r.kind === 'season' && place <= POINTS.length && !career!.points[PLAYER.id];
    let champion = false;
    let after: () => void;
    if (r.kind === 'season') {
      const c = career!;
      const rival = c.rival;
      const was = c.round ? fightOf(c) : null;
      const result = recordRound(c, rows.map(q => q.id));
      const [me, foe] = [s.player, s.foe].map(k => gaps.find(g => g.car === k));
      /** Seconds the rival came in after the player, or before with less than nought. */
      const by = me && foe ? (foe.laps === me.laps ? foe.seconds - me.seconds : (foe.laps - me.laps) * Infinity) : null;
      if (by !== null && !s.retired) c.edge = nextEdge(c.edge ?? EDGE, by, s.time, result.settled);
      saveCareer(c);
      const seat = result.seat;
      // By the table as the season's end will read it, countback and all.
      champion = seasonOver(c) && standings(c)[0].id === PLAYER.id;
      if (seat?.up) r.won = c;
      const scored = rows.map((q, k) => ({ ...q, value: result.points[k].gained ? `${q.value}   +${result.points[k].gained}` : q.value }));
      bank(c.points[PLAYER.id] ?? 0);
      // With a duel on there is nothing to be settled first, and the next race is one press away; a new rival is chosen on the season's page.
      const over = seasonOver(c);
      const id = circuitOf(c);
      const wet = wetRound(c, id, settings.weather);
      const stamp = stampOf(c);
      // Raced on elsewhere during the podium: to the season's page, which says where it has got to.
      const next = over || !c.rival ? season : (): void => (stampOf(career) !== stamp ? season() : (enlist(career!.rival), race(gridOf(career!))));
      const main = over ? screens.button(T.next, season, 'main') : !c.rival ? screens.button(T.rivalPick, season, 'main') : screens.button(fill(T.nextAt, { name: screens.placeOf(T, id) }), next, 'main', [screens.stakeNote(T, c) || `P${startOf(c)}`, wet ? T.wet : ''].filter(Boolean).join(' \u00b7 '));
      if (champion) films.push(next => {
        feted = c;
        if (place > 1) crown(c, next);
        else next();
      });
      if (seat?.up) films.push(next => newSeat(r, c, seat.from, seat.to, next));
      after = () => {
        land(screens.results(T, r.id, scored, rival, result, c, [screens.button(T.toMenu, home, 'back'), [over || !c.rival ? null : screens.button(T.seasonPage, season)], main], { ...said, was, apart: by === null ? undefined : Math.abs(by), offer: over ? null : offer(next), rain: over ? null : dries(next) }));
        page = () => void (stampOf(career) !== stamp && season());
        if (!over) scout(SCOUT, id, wet, entriesOf(c).filter(e => e.player), true);
      };
    } else {
      // From the podium on to the next circuit; after anything less there is something to put right first.
      const to = SEASON[(SEASON.indexOf(r.id) + 1) % SEASON.length];
      const luck = Math.random();
      const next = place <= 3 ? (): void => single(to, luck) : r.again;
      if (place === 1) said.notes.unshift(fill(T.wonOf, { n: tally().won, of: SEASON.length }));
      after = () => {
        land(screens.results(T, r.id, rows, null, null, null, [screens.button(T.toMenu, home, 'back'), [screens.button(T.toCircuits, pickSingle)], screens.button(place <= 3 ? fill(T.nextAt, { name: screens.placeOf(T, to) }) : T.retry, next, 'main')], { ...said, offer: offer(next), rain: dries(next) }));
        if (place <= 3) scout(SCOUT, to, rains(to, luck, settings.weather), singleGrid(settings.car, luck));
      };
    }
    r.joy = joyOf({ place, champion, gained: s.player + 1 - place, first, home: isHome(s.cars[s.player].entry.driver.nation, s.track.def.country) });
    const counted = career;
    return () => {
      // Said once, and only once it has been seen.
      if (offers) settings.rainAsked = true;
      if (worn && settings.stops) settings.knowsWear = true;
      if (offers || (worn && settings.stops)) saveSettings(settings);
      // The podium comes before the title's own and the new seat. Whoever has seen enough of the way home has seen enough of the end of it.
      // Whoever has won the season with this race has one podium, told in full: this one from its top step, or else the season's own.
      if (place <= 3 && !(champion && place > 1)) films.unshift(next => podium(r, order.slice(0, 3), champion && counted, next));
      if (place <= 3 && r.after < SKIPPED) films.unshift(next => arrive(r, order.slice(0, 3), next));
      const roll = (): void => {
        const film = films.shift();
        if (film) return film(roll);
        if (heard) music.play('menu');
        after();
      };
      roll();
    };
  }

  // ---- the scenes that end a race ----
  /** What is heard while the driver climbs out, by the clock of the scene; and with the last of it, the podium. */
  function comesIn(on: Scene, p: Arrival): void {
    if (ears?.state === 'running') {
      sound.runs(run!.s.cars[on.who].entry.team, engineAt(p, on.time));
      const all = noisesOf(p);
      for (on.heard ??= 0; on.heard < all.length && all[on.heard].at <= on.time; on.heard++) sound.heard(all[on.heard].what);
    }
    if (heard && on.time > (p.place === 1 ? p.stands : p.over)) music.play('podium');
    if (on.time > p.lasts) onward();
  }
  let applause: FeastSound | null = null;
  /** On to whatever comes after the scene, once it has been seen. */
  function onward(): void {
    if (!scene || scene.time < SETTLE) return;
    const { next } = scene;
    scene = null;
    applause?.cut();
    sound.stop();
    stage!.strike();
    stage!.rig.forget();
    stage!.cut();
    next();
  }
  /** Past the films still to come, which belong to a renderer that is going or gone; what they told is on the results. */
  function skim(): void {
    while (scene || awaited) {
      if (scene) {
        scene.time = SETTLE;
        onward();
        continue;
      }
      const next = awaited!;
      awaited = null;
      next();
    }
  }
  function roll(cars: Racer[], who: number, card: HTMLElement, next: () => void, more: Pick<Scene, 'starts' | 'plan'> = {}): void {
    scene = { cars, who, time: 0, next, ...more };
    sound.stop();
    fade = 0;
    card.addEventListener('click', onward);
    show(card);
    // The record for the winners waits until they are up.
    if (heard && !more.plan) music.play('podium');
  }
  /** At the flag: how glad they are, and with that everything there is of the way home. */
  function goHome(r: Run): void {
    const me = r.s.cars[r.s.player];
    const joy = r.joy!;
    r.home = rideHome(r.s.track, me, joy, r.luck, settings.starts, stage!.seats ?? new Float32Array(0), stage!.world!.posts ?? [], ridesSeen(), willBe(r.s.track, r.s.cars, r.s.player, r.s.home?.mate ?? -1));
    rideSeen(r.home.plan);
    if (r.s.home) r.s.home.weave = joy === 3;
    crowded = [];
  }
  /** The scenes to come are made ready during the ride, one at a time and where the picture jumps anyway, since each takes a moment to build. */
  function rehearse(r: Run, cut: boolean): void {
    const top = r.order!.slice(0, 3);
    if (!cut || r.after < 1.5 || !top.includes(r.s.player)) return;
    const [had, crowned] = [(r.rehearsed ??= {}), r.joy === 3];
    // One at a cut, and each once: the order was settled at the flag.
    const what = !had.home ? 'home' : !had.podium && !(crowned && top[0] !== r.s.player) ? 'podium' : null;
    if (!what) return;
    had[what] = true;
    if (what === 'home') return stage!.rehearse?.(what, r.s.cars, r.s.player, top, '', r.luck);
    stage!.rehearse?.(what, r.s.cars, r.s.player, top, ...feastOf(r, crowned));
  }
  /** What is on the board behind them, by which chance it goes, and what it has to tell. */
  const feastOf = (r: Run, crowned: boolean): [title: string, seed: number, told: Partial<Story>] =>
    [crowned ? T.champion : screens.placeOf(T, r.id), r.luck, { ...r.told, waved: Boolean(r.home?.glad.acts.some(a => a.what === 'wave')), ...(crowned && { title: true }) }];
  /** The car comes to the board with its place on it, and whoever drove it climbs out. */
  function arrive(r: Run, top: number[], next: () => void): void {
    const { cars, player } = r.s;
    const on = stage!.arrive?.(cars, player, top, r.luck);
    if (!on) return next();
    roll(on.cars, player, screens.homeCard(T, hands), next, { plan: on.plan });
  }
  /** What the ceremony makes something of: whom it was against and how near, how far the player came, and whether it is the first time. */
  function toldOf(r: Run): Partial<Story> {
    const { cars, player, foe } = r.s;
    const top = r.order!.slice(0, 3);
    const mine = top.indexOf(player);
    const gaps = gapsOf(r.s);
    const [me, it] = [player, foe].map(k => gaps.find(g => g.car === k));
    return {
      rival: top.indexOf(foe), gap: me && it && me.laps === it.laps && Math.abs(me.seconds - it.seconds) < 1 ? 0.5 : 3, duel: foe < 0 ? 0 : Math.sign(cars[foe].position - cars[player].position),
      // The grid is the order they are in.
      first: mine === 0 && tally().won === 0, gained: player - mine
    };
  }
  /** `crowned` is the season that was won with it, as it was counted: another window may have begun the next one since. */
  function podium(r: Run, top: number[], crowned: Career | null | false, next: () => void): void {
    const { cars, player } = r.s;
    const first = top.map(k => ({ id: cars[k].entry.driver.id, team: cars[k].entry.team }));
    roll(stage!.podium(cars, player, top, ...feastOf(r, Boolean(crowned))), player, crowned ? screens.titleCard(T, crowned, hands) : screens.podiumCard(T, r.id, first, hands), next);
    if (crowned) audio.playSfx('score');
    sound.cheer(1.6);
  }
  /** The field in the cars it has now, which may not be the ones it raced. */
  const reseated = (cars: Racer[], c: Career): Racer[] => cars.map(q => ({ ...q, entry: { ...q.entry, team: c.seats[q.entry.driver.id] } }));
  /** Puts them on, and then the scene with them in it: until they are there the last picture stays, and nothing is said yet of what is not to be seen. */
  function changed(now: Racer[], next: () => void, put: () => void): void {
    awaited = next;
    const done = (go: () => void) => (): void => {
      if (awaited !== next) return;
      awaited = null;
      go();
    };
    stage!.recast(now.map(q => q.entry), run!.s.player).then(done(put), done(next));
  }
  /** A seat that is won is known during the ride home, and what the car needs is painted then. */
  function foresee(r: Run): void {
    if (r.foreseen || !r.won || r.after < 4) return;
    r.foreseen = true;
    const { cars, player } = r.s;
    stage!.prepare(reseated(cars, r.won).map(q => q.entry), player).catch(() => {});
  }
  function newSeat(r: Run, c: Career, from: TeamId, to: TeamId, next: () => void): void {
    const { cars, player } = r.s;
    const now = reseated(cars, c);
    changed(now, next, () => {
      roll(stage!.show(now, player), player, screens.seatCard(T, from, to, hands), next, { starts: to });
      audio.playSfx('score');
    });
  }
  /** The season whose title has had its podium. */
  let feted: Career | null = null;
  /** The champion on the top step, with the season's second and third. */
  function crown(c: Career, next: () => void): void {
    feted = c;
    const { cars, player } = run!.s;
    const now = reseated(cars, c);
    const top = standings(c).slice(0, 3).map(q => now.findIndex(k => k.entry.driver.id === q.id));
    changed(now, next, () => {
      roll(stage!.podium(now, player, top, T.champion, run!.luck + 1, { title: true }), player, screens.titleCard(T, c, hands), next);
      audio.playSfx('score');
      sound.cheer(1.6);
    });
  }

  // ---- screens ----
  let laned = 0;
  /** The film that was asked for last. It is on, or on its way, for as long as nothing has been asked for since. */
  let filming = -1;
  /**
   * The film behind the menu. It is of the circuit that is up or on its way, so that going back to the menu lays nothing; and of the race that is next when there
   * is none, with the player's own garage in it, so that what is behind the button is up already when it is pressed.
   */
  function film(): Promise<boolean> {
    filming = asked + 1;
    if (site) {
      const { id, wet, entries } = site;
      return begin('demo', 'race', id, entries.length > 1 ? entries : singleGrid(entries[0].team, 0), { again: () => {}, laps: 99, wet });
    }
    const c = !career ? newCareer(settings.difficulty) : seasonOver(career) ? nextSeason(career) : career;
    const id = circuitOf(c);
    return begin('demo', 'race', id, entriesOf(c), { again: () => {}, laps: 99, wet: wetRound(c, id, settings.weather) });
  }
  const tally = (): { won: number; medals: number } => ({ won: Object.values(bestFinishes()).filter(n => n === 1).length, medals: Object.keys(medals()).length });
  function menu(): void {
    const practise = (): void => (drillBack = home, pickDrill());
    show(screens.title(T, career, settings.difficulty, tally(), {
      season, fresh, single: pickSingle, trial: pickTrial, drill: practise, options: () => options(menu),
      how: () => show(screens.howTo(T, hands, menu, { label: !career ? T.newSeason : seasonOver(career) ? T.seasonEnded : T.carryOn, go: career ? season : fresh, drill: practise }))
    }, root.dataset.arcade));
    page = menu;
  }
  /** The noise of the race gives way to the music of the menu. */
  function lull(): void {
    sound.stop();
    if (heard) music.play('menu');
  }
  /** At once: the film comes in behind it when there is one. */
  function home(): void {
    lull();
    if (filming !== asked) void film();
    menu();
  }
  /** The level the picture was made at, which another window's choice does not change until this one's options are left. */
  let made = settings.quality;
  /** `held` when a race is on hold behind it. */
  function options(back: () => void, held = false): void {
    const then = (go: () => void) => (): void => {
      if (settings.quality === 'auto' && made !== 'auto') forgetLevel();
      if (settings.quality !== made) remake();
      made = settings.quality;
      go();
    };
    // Not over a race on hold: whoever is in that car stays who they were until the next time out.
    show(screens.options(T, settings, () => saveSettings(settings), then(back), held ? then(resume) : undefined, held ? undefined : then(() => who(() => options(back)))));
  }
  /** A name and a flag, and back to where it was asked from, with the car behind it painted afresh. */
  function who(back: () => void): void {
    const was = `${settings.name}\n${settings.nation}`;
    show(screens.who(T, settings, document.documentElement.lang || 'en', () => {
      called();
      saveSettings(settings);
    }, () => {
      back();
      // After the screen has been put up, or what it lays ahead would overtake the film and leave one car stood still behind it. A film still on its way counts too.
      if (was !== `${settings.name}\n${settings.nation}` && filming === asked) void film();
    }, hands === 'keys'));
  }
  /** Graphics level: the renderer is rebuilt on a fresh canvas, and the circuit with it. */
  function remake(): void {
    if (!(stage || asleep)) return;
    // Not begun yet: it goes up as it is asked for when it is.
    if (!site?.track) return void (down = true);
    const entries = run ? run.s.cars.map(c => c.entry) : site.entries;
    const again: Site = { ...site, entries, bare: false, up: false, ready: Promise.resolve(), fresh: !run };
    site = again;
    const fail = (): void => {
      if (gone || site !== again) return;
      // A page that comes back into view is often without its network for a moment.
      if ((asleep || veil) && ++tries < 4) {
        rest();
        window.setTimeout(() => site === again && !gone && remake(), 2000);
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
        scene = awaited = null;
        home();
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
    root.classList.toggle('gp-bare', !run);
    again.ready = stage!.load(again.track!, entries, seatOf(entries));
    again.ready.then(() => {
      if (site !== again) return;
      asleep = false;
      tries = 0;
      again.up = true;
      root.classList.remove('gp-bare');
      if (missed && holder.contains(missed.card)) show(missed.under);
      missed = null;
      if (paused && bench && holder.contains(bench)) reopen();
    }, fail);
  }
  const stock = async (sky: Sky): Promise<Assets> => {
    const first = assets;
    assets = null;
    return first ?? drawing!.loadAssets(() => {}, sky);
  };
  let fetching: Promise<void> | null = null;
  /** What draws, once it is there. The title does not wait for it. */
  let drawing: typeof import('./gl/picture') | null = null;
  /** Everything there is to fetch, once. One that failed is tried again by whoever asks next. */
  function furnish(): Promise<void> {
    if (fetching) return fetching;
    const sky = site ? (site.wet ? 'rain' : CIRCUITS[site.id].sky) : undefined;
    const all = leads(RANK.circuit, import('./gl/picture').then(p => (drawing = p).loadAssets((done, total) => haul.style.setProperty('--far', String((0.6 * done) / total)), sky)));
    return (fetching = Promise.all([all, sound.prepare()]).then(([got]) => {
      assets = got;
      haul.classList.add('creep');
    }, (error: unknown) => {
      fetching = null;
      throw error;
    }));
  }
  /** Another try. Chromium keeps in mind that a script did not come and never asks for it again, so a page without the one that draws is loaded anew. With no line at all that would leave nobody anything to look at. */
  const afresh = (retry: () => void): void => drawing || !navigator.onLine ? retry() : location.reload();
  /** A fresh renderer on a fresh canvas, with nothing on it yet. */
  function raise(): void {
    down = true;
    stage?.dispose();
    const fresh = h('canvas', { tabindex: '-1', 'aria-hidden': 'true' });
    canvas.replaceWith(fresh);
    canvas = fresh;
    stage = drawing!.createStage(canvas, stock, settings.quality === 'auto' ? usualLevel() : settings.quality, { hold: T.boardHold, go: T.boardGo });
    made = settings.quality;
    down = false;
    fit();
  }
  function fresh(): void {
    const go = (): void => {
      career = { ...newCareer(settings.difficulty), luck: Math.floor(Math.random() * 1e6) };
      named = null;
      saveCareer(career);
      season();
    };
    const c = career;
    // A title not yet turned into a new season is one to lose all the same.
    const titles = c ? c.titles + (seasonOver(c) && standings(c)[0].id === PLAYER.id ? 1 : 0) : 0;
    const whole = c && (c.past || titles || seasonOver(c));
    if (c && (whole || c.round || c.poles || c.qualified)) show(screens.ask(whole ? fill(T.replaceCareer, { t: titles, w: lifetime(c).wins }) : fill(T.replaceSave, { n: c.round + 1 }), T.yesNew, T.keep, go, menu));
    else return go();
    // What would be lost is another thing once another window has saved, so it is asked afresh from the title.
    page = menu;
  }
  /** Out to the next round, or to the same one from the start: against whom, and at the level that is chosen now. Seat, points and duel are what they were. */
  function enlist(rival: string | null): void {
    const c = career!;
    c.rival ??= rival;
    c.difficulty = settings.difficulty;
    saveCareer(c);
  }
  /** The name last chosen, and for which round: whoever goes off to practise a stop finds it as they left it. */
  let named: { round: number; rival: string | null } | null = null;
  function season(): void {
    if (!career) return fresh();
    const c = career;
    if (seasonOver(c)) {
      // Drawn again for another window's sake, it is not feted again.
      const redraw = (): void => {
        feted = career;
        season();
      };
      const end = (): void => {
        // Another window may have moved on while the champion was up there, and this page's button would put the season back.
        if (stampOf(career) !== stampOf(c)) return redraw();
        if (heard) music.play('menu');
        show(screens.seasonEnd(T, c, settings.difficulty, () => {
          career = nextSeason(c);
          named = null;
          if (career.crowned) {
            settings.difficulty = harder(settings.difficulty);
            saveSettings(settings);
          }
          saveCareer(career);
          season();
        }, home));
        page = redraw;
      };
      if (standings(c)[0].id === PLAYER.id && run && stage && feted !== c) crown(c, end); // No podium in a tab that is asleep.
      else end();
      page = redraw; // From the podium on.
      return;
    }
    const id = circuitOf(c);
    const next = (): void => scout(SCOUT_SURE, id, wetRound(c, id, settings.weather), entriesOf(c).filter(e => e.player), true);
    // Once a duel is on it stays on; a new name can be changed until the car leaves the garage. Nobody has to think of one: the nearest is there already.
    if (named?.round !== c.round) named = { round: c.round, rival: rivalChoices(c)[0] ?? null };
    const pick = named;
    const grid = qualifiedGrid(c);
    show(screens.hub(T, c, bestLaps()[id], settings, () => wetRound(c, id, settings.weather), {
      named: pick.rival,
      from: grid ? grid.findIndex(e => e.player) + 1 : undefined,
      rival: r => (pick.rival = r),
      change: () => (saveSettings(settings), next()),
      qualify: () => (enlist(pick.rival), qualify()),
      race: () => (enlist(pick.rival), race(grid ?? gridOf(career!))),
      cars: () => visit(c.seats[PLAYER.id], season, () => entriesOf(c), t => screens.wayTo(T, c, pick.rival, t)),
      who: () => who(season),
      drill: () => {
        drillBack = season;
        drill(id, wetRound(c, id, settings.weather));
      },
      back: home
    }));
    page = season;
    next();
  }
  function qualify(): void {
    const c = career!;
    void begin('season', 'quali', circuitOf(c), entriesOf(c).filter(e => e.player), { rival: c.rival, stamp: stampOf(c), again: () => (enlist(null), qualify()), laps: 1, wet: wetRound(c, circuitOf(c), settings.weather) });
  }
  function race(entries: Entry[]): void {
    const c = career!;
    void begin('season', 'race', circuitOf(c), entries, { rival: c.rival, stamp: stampOf(c), again: () => (enlist(null), race(entries)), wet: wetRound(c, circuitOf(c), settings.weather) });
  }
  /** The circuit of a single race, with the car of the last one: whoever likes both is two presses from the grid. */
  const pickSingle = (): void => chooseSingle(new Map());
  /** `luck` is the weather drawn so far, which a change of car leaves as it is. */
  function chooseSingle(luck: Map<CircuitId, number>): void {
    const again = (): void => chooseSingle(luck);
    const drillHere = (): void => {
      drillBack = again;
      drill(looked, settings.weather === 'wet');
    };
    // The weather is drawn as a circuit is looked at and not as it is raced, so that it can be laid meanwhile. Nobody's first race is run in the rain, unless they ask for it.
    const luckOf = (id: CircuitId): number => luck.get(id) ?? (luck.set(id, settings.starts ? Math.random() : 1), luck.get(id)!);
    const next = (): void => scout(SCOUT, looked, rains(looked, luckOf(looked), settings.weather), singleGrid(settings.car, luckOf(looked)));
    const change = (): void => (saveSettings(settings), next());
    show(screens.circuits(T, T.single, {
      best: bestLaps(), stops: bestStops(), finish: bestFinishes(), places: bestPlaces(), won: {}, wet: id => rains(id, luckOf(id), settings.weather), times: null, race: { set: settings, change, drill: drillHere, who: () => who(again) }, car: { team: settings.car, go: () => pickCar(again) }
    }, looked, id => (looked = id, next()), id => single(id, luckOf(id)), home));
    next();
  }
  function pickCar(then: () => void): void {
    visit(settings.car, then, team => singleGrid(team, 0), null, t => {
      settings.car = t;
      saveSettings(settings);
    });
  }
  /** Round the cars, to choose one or only for a look. `field` is who would race if the player were in the car looked at, and `why` how a car is come by that is only to be looked at. */
  /** Whoever goes to look at the cars is waited on first, until there is one. */
  let arrived = (): void => {};
  function visit(mine: TeamId, then: () => void, field: (t: TeamId) => Entry[], why: ((t: TeamId) => string) | null, take?: (t: TeamId) => void): void {
    const room = createShowroom(T, mine, {
      studio() {
        // The first circuit brings a stage along, but not before a good deal more has been fetched than a car needs.
        // One that lost its card for good before there was a circuit is made anew here, once, since no circuit does it.
        const dead = down && !asleep && !site?.track;
        if (!drawing) return null;
        if ((!stage || (dead && !mended)) && !unfit) {
          mended ||= Boolean(stage);
          try {
            raise();
          } catch {
            unfit = true;
          }
        }
        if (!stage || down || stage.lost) return null;
        if (site?.up) site.bare = true;
        return stage.studio();
      },
      coming: () => !drawing && fetching !== null,
      // In a season the field is the same whoever is asked for, and the player's own place in it is in the car they have.
      entry: team => ({ ...asSaid(field(team).find(e => e.player) ? field(team).filter(e => e.player) : alone(team))[0], team }),
      engine(team, t) {
        if (ears?.state !== 'running') return;
        sound.show(team, t);
        music.duck(t > 0 && t < SHOWN ? 0.35 : 1);
      },
      crew: team => field(team).filter(e => e.team === team).sort((a, b) => Number(!a.player) - Number(!b.player)).map(e => e.driver),
      why: why ?? undefined,
      tick: () => sound.tick(),
      there: () => arrived(),
      done(team) {
        if (team) take?.(team);
        then();
      }
    }, !take, matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    let unfit = false;
    let mended = false;
    show(room.el);
    parlour = room;
    furnish().catch(() => {});
    void leads(RANK.car, new Promise<void>(r => (arrived = r)));
    root.classList.add('gp-studio');
    asked++;
    run = null;
  }
  function single(id: CircuitId, luck: number): void {
    if (settings.toll !== 'none') settings.knowsStops = true;
    settings.circuit = looked = id;
    saveSettings(settings);
    void begin('single', 'race', id, singleGrid(settings.car, luck), { again: () => single(id, luck), wet: rains(id, luck, settings.weather) });
  }
  /** Alone on the circuit, as at practice and against the clock. */
  const alone = (team: TeamId = TRIAL_TEAM): Entry[] => [{ driver: driverById(PLAYER.id), team, player: true }];
  function pickTrial(): void {
    const next = (): void => scout(SCOUT, looked, false, alone());
    show(screens.circuits(T, T.trial, { best: bestLaps(), finish: {}, won: medals(), times: medalsAt }, looked, id => (looked = id, next()), trial, home));
    next();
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
    void begin('trial', 'trial', id, alone(), { again: () => trial(id), laps: 99 });
  }

  /** Where the practice of a stop was come to from. */
  let drillBack = (): void => home();
  function pickDrill(): void {
    if (heard) music.play('menu');
    const wet = settings.weather === 'wet';
    const next = (): void => scout(SCOUT, looked, wet, alone());
    const best = Object.fromEntries(Object.keys(CIRCUITS).flatMap(id => {
      const v = bestVisit(id as CircuitId, wet, helping(wet));
      return v ? [[id, v]] : [];
    }));
    show(screens.circuits(T, T.drill, { best, finish: {}, won: drilled(wet), times: id => Promise.resolve(drillTimes(id, wet, helping(wet))), drill: T.drillNote }, looked, id => (looked = id, next()), id => drill(id, wet), () => drillBack()));
    next();
  }
  function drill(id: CircuitId, wet: boolean): void {
    looked = id;
    void begin('drill', 'race', id, alone(), { again: () => drill(id, wet), wet });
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
        // Nor does an engine on show drone on while there is nothing to be seen of it.
        if (parlour) {
          sound.stop();
          music.duck(1);
        }
        veil = screens.loading(T.building).el;
        root.append(veil);
      }
      // After the flag there is no pause menu to quieten it: what goes on sounding would be held at its last note.
      if (!paused && !parlour && (scene || run?.s.phase === 'done')) sound.hush(lost || document.hidden);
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
    jukebox.update();
    if (gone) return;
    requestAnimationFrame(frame);
    if (stage && skipped(stage.least, (now - last) / 1000)) return;
    const began = performance.now();
    picture(now);
    if (stage) stage.work = (performance.now() - began) / 1000;
  }
  /** Frames since the instruments were last looked at. */
  let unread = 0;
  function picture(now: number): void {
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    // Asked every frame, so that the setting counts from the moment it is changed.
    const still = calm.matches;
    if (stage) stage.rig.calm = still;
    const pad = readPad();
    padLine(dt);
    const held = mend(dt);
    // The studio needs no circuit, so it goes on while one is being laid; whether there is a card to draw it on is its own to ask.
    if (parlour) return parlour.frame(dt, pad?.axes);
    if (held) return;
    if (photo) return photo.frame(dt, pad?.axes ?? []);
    if (!run || !stage?.world || paused || (run.over && run.shown)) return redraw();
    clock += dt;
    if (scene) {
      scene.time += dt;
      fade = Math.min(1, fade + dt * 2.5);
      flash = Math.max(0, flash - dt * 1.6);
      stage.film(scene.cars, scene.who, dt);
      stage.frame(scene.cars, scene.who, dt, { aid: false, rush: 0, flash: still ? 0 : flash, fade, blur: still ? 0.3 * CALM_BLUR : 0.3, shine: settings.shine });
      root.classList.remove('gp-rear');
      if (ears?.state === 'running') {
        const { feast } = stage;
        sound.stands(stage.uproar);
        const bus = feast && audio.effectsBus();
        if (bus) (applause ??= createFeastSound(bus.ctx, bus.out)).update(feast.cues, feast.time, bus.level);
        if (scene.starts) sound.show(scene.starts, scene.time - 1.1);
      }
      if (scene.plan) comesIn(scene, scene.plan);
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
      // Its films have the screen to themselves; the last of it comes down behind the car, and there they are to be found.
      thumbs.el.hidden = !touch.active || opens(run);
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
    rig.lift = liftOf(run);
    let blur = 1;
    if (demoing) {
      if (rig.tv(s.track, me, dt)) stage.cut();
      blur = 0.3;
      if (stage.fleet) stage.fleet.ghost(null);
    } else if (run.intro <= 0 && s.phase === 'done') {
      if (!count(run)) return overtaken();
      run.after += dt;
      foresee(run);
      // However it came to its end, unless nobody is in the car to be glad of it.
      if (s.mode === 'race' && !run.home && !s.retired) goHome(run);
      const home = run.home;
      if (!home || run.after < FROM) rig.follow(s.track, me, dt, false);
      else {
        const on = takeAt(home.plan, run.after);
        const cut = rig.salute(s.track, me, run.after, dt, home.plan, { ...home.sights[on], beside: (s.home?.mate ?? -1) < 0 ? 0 : s.home!.side });
        if (cut) stage.cut();
        // Whoever is running with the player would fill the pictures of them, and come and go in them: they are left out from the first of those on, but for the one who draws alongside.
        if (cut && home.plan[on].as !== 'wall' && !crowded.length) crowded = s.cars.map((c, k) => k !== s.player && k !== s.home?.mate && Math.abs(gapTo(me.place.s, c.place.s, s.track.length)) < 26);
        rehearse(run, cut);
        // Read by now, and in the way of an arm that goes up.
        if (run.after > 3.7) hud.shout('');
        // Nobody still racing is to be seen from the inside.
        const { x, z } = rig.camera.position;
        stage.fleet!.views.forEach((v, k) => (v.root.visible = k === s.player || !crowded[k] && Math.hypot(s.cars[k].x - x, s.cars[k].z - z) > 3.4));
        blur = 0.3;
        hud.film(true);
        holdBtn.hidden = thumbs.el.hidden = true;
      }
      if (home) {
        // Both hands off the wheel only where the car goes straight on by itself, and will for a while.
        trust += (trustOf(s.track, me.place.i, me.vx, me.vy) - trust) * Math.min(1, dt * 5);
        stage.fleet!.views[s.player].glad = home.glad.at(run.after, trust);
        for (const q of home.cues) if (q.at > run.after - dt && q.at <= run.after && ears?.state === 'running') sound.heard(q.what, q.pan);
      }
      if (!run.shown && run.after > (home ? home.lasts : 3)) finish();
      if (scene) return;
    } else blur = aim(run, dt, pad);
    if (!run) return;
    if (run.ghost) stage.fleet?.ghost(me.lap >= 0 ? ghostAt(run.ghost, s.time - me.lapStart) : null, me, rig.camera.position);

    stage.world.lights(s.phase === 'grid' ? s.lights : 0);
    flash = Math.max(0, flash - dt * 1.6);
    fade = Math.min(1, fade + dt * 2.5);
    // At the box the gauge hangs where the mirror does.
    const called = Boolean(brakeFor(s));
    const mirror = settings.rear && me.pit?.phase !== 'stop' && !called && !run.over && !holder.firstElementChild;
    stage.frame(s.cars, s.player, dt, { aid: settings.line && !demoing && s.phase !== 'done' && !opens(run), rush: still ? 0 : clamp(me.vx / 90, 0, 1.2) * (me.boosting ? 1.5 : 1), flash: still ? 0 : flash, fade, blur: still ? blur * CALM_BLUR : blur, rear: mirror && run.intro <= 0 && s.phase !== 'done' && !demoing, shine: settings.shine, laps: s.mode === 'race' && !demoing && !run.shown ? s.laps : 0, dried: s.dried, hot: s.phase === 'grid' });
    root.classList.toggle('gp-rear', mirror && !hud.el.hidden && rig.view !== 'cockpit');
    root.classList.toggle('gp-served', me.pit?.phase === 'stop');
    root.classList.toggle('gp-crew', me.pit?.phase === 'stop' && me.pit.left > HOME);
    root.classList.toggle('gp-lane', Boolean(me.pit));
    if (demoing) return;
    hud.el.hidden = run.intro > 0 || run.shown;
    // Every frame of it round the box, where the call to brake is worth a perfect stop.
    if (!hud.el.hidden && ++unread >= (s.phase === 'live' && !me.pit && !called ? stage.thrift.hud : 1)) {
      unread = 0;
      const into = s.time - me.lapStart;
      hud.update(s, clock, run.pace && me.lap >= 0 && s.phase === 'live' && into > 1 ? into - run.pace(me.place.s) : null);
      advise(s);
      countIn(s);
    }
    if (run.kind === 'drill') {
      // Past the pits without having been in them, or straight through.
      const u = fromLine(s.track, me.place.s);
      if (!run.over && !me.pit && !me.stops && u > 5 && u < 900) run.over = { visit: null, had: bestVisit(run.id, Boolean(s.track.def.wet), helping(Boolean(s.track.def.wet))), parts: null, since: 0 };
      if (run.over && (run.over.since += dt) > LOOK_BACK) return review();
    }
    // On the way home it is for the people to be heard.
    music.duck(run.shown ? 1 : run.home ? 0.3 : tuneOf(me.pit));
    if (ears?.state === 'running' && !run.shown) sound.update(s, dt, rig.view === 'cockpit' || rig.view === 'pod', stage.uproar);
    else sound.stop();
    if (s.phase === 'live' && !run.shown) {
      const felt = motors.step(me, dt);
      if (felt.force) rumble(felt.force, felt.ms, true);
      buzz(felt.buzz);
    }
  }

  /** How far the jacks have the player's car off the ground, which the eye goes up with. */
  const liftOf = (r: Run): number => {
    const me = r.s.cars[r.s.player];
    return me.pit?.phase === 'stop' && stage?.fleet ? stage.fleet.views[r.s.player].root.position.y - me.y : 0;
  };
  /** Points the camera at a race that is still being driven, and says how much blur of speed goes with it. */
  function aim(r: Run, dt: number, pad: Pad | null): number {
    const { s } = r;
    const me = s.cars[s.player];
    const { rig } = stage!;
    if (r.intro > 0) {
      if (rig.intro(s.track, me, 1 - r.intro / INTRO, { cars: s.cars, luck: r.luck, foe: s.cars.find(c => c.entry.driver.id === r.rival) ?? null })) stage!.cut();
      return 0.3;
    }
    if (me.pit?.phase === 'stop' && rig.view !== 'cockpit') {
      if (rig.box(me, 1 - me.pit.left / me.pit.total, pitSide(s.track), s.track, dt)) stage!.cut();
      return 0.3;
    }
    // So near to everything the blur of speed would leave nothing to steer by.
    laned += ((me.pit ? 1 : 0) - laned) * Math.min(1, dt * 2.5);
    rig.follow(s.track, me, dt, KEYS.behind.some(k => keys.has(k)) || glances(pad));
    return 1 - 0.75 * laned;
  }
  /**
   * A race that is held has no frames of its own, so after a turn of the screen or a drag of the window the old picture was
   * stretched into the new shape behind the menu. It is drawn once more as it stands: nothing moves, only the camera is framed anew.
   */
  function redraw(): void {
    if (!run || !stage?.world || !stage.stale || stage.busy || stage.lost || (site && !site.up)) return;
    const { s } = run;
    const me = s.cars[s.player];
    stage.rig.lift = liftOf(run);
    // A canvas made afresh behind the menu has a camera that has not been told which one was chosen.
    stage.rig.view = settings.view;
    aim(run, 0, null);
    const rear = settings.rear && run.intro <= 0 && s.phase !== 'done' && !run.over && me.pit?.phase !== 'stop' && !brakeFor(s);
    stage.frame(s.cars, s.player, 0, { aid: settings.line && s.phase !== 'done' && !opens(run), rush: 0, flash: 0, fade, blur: 0, rear, shine: settings.shine, laps: s.mode === 'race' && !run.shown ? s.laps : 0, dried: s.dried, hot: s.phase === 'grid' });
  }

  /** How the screen is held. */
  let held = '';
  function fit(): void {
    const r = root.getBoundingClientRect();
    stage?.resize(r.width, r.height);
    if (!r.width || !r.height) return;
    const { shape } = arrange(root, hands === 'touch', r.width, r.height, insetsOf(root));
    // A phone turned round in the middle of a race has moved every button away from the thumb that was on it.
    if (held && shape !== held && hands === 'touch' && driving() && run!.s.phase !== 'done') pause();
    held = shape;
  }
  const seen = new ResizeObserver(fit);
  seen.observe(root);
  seen.observe(edges);

  document.addEventListener('astro:before-swap', () => {
    gone = true;
    clearTimeout(nap);
    seen.disconnect();
    sound.stop();
    music.stop();
    audio.dispose();
    stage?.dispose();
  }, { once: true });

  /** This browser cannot draw the game, now or ever. */
  const unable = (): void => show(h('section', { class: 'gp-screen gp-load', role: 'alert' }, h('h2', { style: 'font-size:32px;max-width:26ch' }, T.failed), screens.wayOut(T, root.dataset.arcade)));
  /** The title is up before anything is: what is fetched and laid behind it is waited for only by whoever goes out to drive before it is there. */
  function start(): void {
    const mine = asked + 1;
    home();
    furnish().catch(() => {
      if (!gone && asked === mine) show(screens.unfetched(T, () => afresh(start), root.dataset.arcade));
    });
  }
  // Asked before anything is fetched, or it would be megabytes for nothing.
  const probe = document.createElement('canvas').getContext('webgl2');
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  if (probe) start();
  else unable();
  requestAnimationFrame(frame);
}
