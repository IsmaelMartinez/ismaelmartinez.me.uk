/** What the device remembers: the career, best laps with their ghosts, and the settings. Storage may be missing; the game plays on without it. */
import type { CircuitId } from './circuits';
import type { Quality } from './gl/stage';
import { LEVELS, type Difficulty, type Visit } from './race';
import { VIEWS, type View } from './views';
import type { Medal } from './medals';
import type { Toll } from './damage';
import type { Forecast } from './weather';
import { raised, sane, type Form } from './form';
import { parseCareer, type Career } from './season';
import { SEASON } from './circuits';
import { cleanName, PLAYER, TEAM_IDS, type TeamId } from './teams';
import { NATION_IDS } from './nations';
import { freshRungs, REMEMBERED, type Rungs, type Sign } from './rungs';
import { saveBest } from '../engine/highscores';
import { markDone } from '../engine/progress';

const CAREER = 'arcade-gp-career';
// The second set: the first was driven on circuits whose corners have since been put right.
const LAPS = 'arcade-gp-laps-2';
const HONOURS = 'arcade-gp-medals';
const GHOST = 'arcade-gp-ghost-2-';
const FINISHES = 'arcade-gp-finishes';
const PLACES = 'arcade-gp-places';
const RACES = 'arcade-gp-races';
const SETTINGS = 'arcade-gp-settings';
const FORM = 'arcade-gp-form-2';
/** Where it was kept while every level was a notch lower. */
const FORM_WAS = 'arcade-gp-form';
const STOPS = 'arcade-gp-stops';
const RUNGS = 'arcade-gp-rungs';
const VISITS = 'arcade-gp-visits';
const PARTS = 'arcade-gp-visit-parts';
const DRILLS = 'arcade-gp-drills';
/** What another window on the same device may change under this one. */
export const SHARED = { career: CAREER, settings: SETTINGS };

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null): void => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private mode, or full: the lap still counted today.
  }
};
const json = <T>(raw: string | null, fallback: T): T => {
  try {
    return raw ? ((JSON.parse(raw) as T) ?? fallback) : fallback;
  } catch {
    return fallback;
  }
};

export const loadCareer = (): Career | null => parseCareer(read(CAREER));
export const saveCareer = (c: Career | null): void => write(CAREER, c && JSON.stringify(c));

export function bestLaps(): Partial<Record<CircuitId, number>> {
  const all = json<Record<string, unknown>>(read(LAPS), {});
  return Object.fromEntries(Object.entries(all).filter(([, v]) => typeof v === 'number' && v > 10));
}

/** Keeps a lap if it is the best here; says whether it was. */
export function offerLap(id: CircuitId, time: number, trace: number[] | null): boolean {
  const all = bestLaps();
  if ((all[id] ?? Infinity) <= time) return false;
  write(LAPS, JSON.stringify({ ...all, [id]: Math.round(time * 1000) / 1000 }));
  if (trace) write(GHOST + id, JSON.stringify(trace.map((v, k) => (k % 4 === 3 ? Math.round(v * 1000) / 1000 : Math.round(v * 100) / 100))));
  return true;
}

const ORDER: readonly Medal[] = ['bronze', 'silver', 'gold'];
/** The best medal taken at each circuit; one is never lost to a slower day. */
export const medals = (): Partial<Record<CircuitId, Medal>> => json(read(HONOURS), {});
export function awardMedal(id: CircuitId, m: Medal): boolean {
  const all = medals();
  if (all[id] && ORDER.indexOf(all[id]) >= ORDER.indexOf(m)) return false;
  write(HONOURS, JSON.stringify({ ...all, [id]: m }));
  return true;
}

/** The best place taken in a race at each circuit. */
export function bestFinishes(): Partial<Record<CircuitId, number>> {
  const all = json<Record<string, unknown>>(read(FINISHES), {});
  return Object.fromEntries(Object.entries(all).filter(([, v]) => Number.isInteger(v) && (v as number) > 0));
}
export type Places = Partial<Record<Difficulty, number>>;
/** The best place at each level. Of what was kept before there were levels to it nobody knows where it was won, so it is `bestFinishes` alone that has it. */
export function bestPlaces(): Partial<Record<CircuitId, Places>> {
  const all = json<Record<string, Places>>(read(PLACES), {});
  return Object.fromEntries(SEASON.map(id => [id, Object.fromEntries(LEVELS.map(d => [d, all[id]?.[d]] as const).filter(([, n]) => Number.isInteger(n) && n! > 0))] as const).filter(([, kept]) => Object.keys(kept).length));
}
export function offerFinish(id: CircuitId, place: number, level: Difficulty): void {
  const places = bestPlaces();
  const here = places[id] ?? {};
  if ((here[level] ?? Infinity) > place) write(PLACES, JSON.stringify({ ...places, [id]: { ...here, [level]: place } }));
  const all = bestFinishes();
  if ((all[id] ?? Infinity) > place) write(FINISHES, JSON.stringify({ ...all, [id]: place }));
}
/** Keeps the time of a whole race if it is the best of its kind here, and says by how much it beat the one before, s: nothing for a first one, or a slower one. */
export function offerRace(id: CircuitId, wet: boolean, laps: number, worn: boolean, time: number): number | null {
  const key = `${ground(id, wet)}-${laps}${worn ? '-worn' : ''}`;
  const all = json<Record<string, unknown>>(read(RACES), {});
  const had = typeof all[key] === 'number' ? all[key] : null;
  const t = Math.round(time * 1000) / 1000;
  if (had !== null && had <= t) return null;
  write(RACES, JSON.stringify({ ...all, [key]: t }));
  return had === null ? null : had - t;
}

/** The quickest pit stop at each circuit, for tyres and nothing else, by the watch. */
export function bestStops(): Partial<Record<CircuitId, number>> {
  const all = json<Record<string, unknown>>(read(STOPS), {});
  return Object.fromEntries(Object.entries(all).filter(([, v]) => typeof v === 'number' && v > 2));
}
/** Keeps a stop if it is the best: `ever` of all there have been, or `here`. Not for the first one, which beats nothing. */
export function offerStop(id: CircuitId, time: number): 'ever' | 'here' | null {
  const all = bestStops();
  const t = Math.round(time * 100) / 100;
  const had = Object.values(all);
  const [here, ever] = [all[id], had.length ? Math.min(...had) : undefined];
  if ((here ?? Infinity) <= t) return null;
  write(STOPS, JSON.stringify({ ...all, [id]: t }));
  return ever !== undefined && t < ever ? 'ever' : here !== undefined ? 'here' : null;
}

/** A circuit as it is raced on: what is quick on a dry one is not to be had on a wet one. */
const ground = (id: CircuitId, wet: boolean): string => `${id}${wet ? '-wet' : ''}`;
/** And braked for by hand, or with the car's help, which is another matter. The way in is slower in the wet than it once was, and the times of then are not to be beaten: hence the 2. */
const way = (id: CircuitId, wet: boolean, helped: boolean): string => ground(id, wet) + (wet ? '2' : '') + (helped ? '-help' : '');
/** The quickest whole visit to the pits for tyres, from the slip road to the join, in a race or at practice, s. */
export function bestVisit(id: CircuitId, wet: boolean, helped = false): number | null {
  const v = json<Record<string, unknown>>(read(VISITS), {})[way(id, wet, helped)];
  return typeof v === 'number' && v > 10 ? v : null;
}
/** Keeps a visit if it is the best here, and gives back the one there was before it. */
export function offerVisit(id: CircuitId, wet: boolean, time: number, helped = false): number | null {
  const had = bestVisit(id, wet, helped);
  const t = Math.round(time * 100) / 100;
  if ((had ?? Infinity) > t) write(VISITS, JSON.stringify({ ...json<Record<string, unknown>>(read(VISITS), {}), [way(id, wet, helped)]: t }));
  return had;
}
/** The best there has been of each part of it: the way in, the box and the way out. They need not have been the same visit. */
export function bestParts(id: CircuitId, wet: boolean, helped = false): Visit['parts'] | null {
  const v = json<Record<string, unknown>>(read(PARTS), {})[way(id, wet, helped)];
  return Array.isArray(v) && v.length === 3 && v.every(q => typeof q === 'number' && q > 1) ? (v as Visit['parts']) : null;
}
/** Keeps whichever of these parts are the best here, and gives back what there was before. */
export function offerParts(id: CircuitId, wet: boolean, parts: Visit['parts'], helped = false): Visit['parts'] | null {
  const had = bestParts(id, wet, helped);
  const now = parts.map((q, k) => Math.min(Math.round(q * 100) / 100, had?.[k] ?? Infinity));
  write(PARTS, JSON.stringify({ ...json<Record<string, unknown>>(read(PARTS), {}), [way(id, wet, helped)]: now }));
  return had;
}
/** The best medal of the pit stop practice at each circuit, wet and dry apart. */
export const drilled = (wet: boolean): Partial<Record<CircuitId, Medal>> => {
  const all = json<Record<string, Medal>>(read(DRILLS), {});
  return Object.fromEntries(Object.entries(all).filter(([k]) => k.endsWith('-wet') === wet).map(([k, m]) => [k.replace('-wet', ''), m]));
};
export function awardDrill(id: CircuitId, wet: boolean, m: Medal): boolean {
  const all = json<Record<string, Medal>>(read(DRILLS), {});
  const key = ground(id, wet);
  if (ORDER.indexOf(all[key]) >= ORDER.indexOf(m)) return false;
  write(DRILLS, JSON.stringify({ ...all, [key]: m }));
  return true;
}

export function loadGhost(id: CircuitId): number[] | null {
  const g = json<unknown>(read(GHOST + id), null);
  return Array.isArray(g) && g.length > 40 && g.every(v => typeof v === 'number') ? (g as number[]) : null;
}

/** The level the rivals have found for this player. */
export const loadForm = (): Form => {
  const now = read(FORM);
  return now === null ? raised(json(read(FORM_WAS), {})) : sane(json(now, {}));
};
export const saveForm = (f: Form): void => write(FORM, JSON.stringify(f));

/** How the last races went at the level they were driven at, for when to offer another. */
export function loadRungs(level: Difficulty): Rungs {
  const r = json<Partial<Rungs>>(read(RUNGS), {});
  if (r.level !== level || !Array.isArray(r.signs)) return freshRungs(level);
  return { level, signs: r.signs.filter((v): v is Sign => v === 'won' || v === 'last' || v === '').slice(-REMEMBERED), asked: r.asked === true };
}
export const saveRungs = (r: Rungs): void => write(RUNGS, JSON.stringify(r));

export interface Settings {
  /** What the player goes by, empty until they say, and where from. Kept here and sent nowhere. */
  name: string;
  nation: string;
  difficulty: Difficulty;
  /** The car and the circuit of the last single race, which is where the next one begins. */
  car: TeamId;
  circuit: CircuitId;
  /** `auto` is whatever the device has turned out to keep up with. */
  quality: Quality | 'auto';
  view: View;
  line: boolean;
  autoBrake: Help;
  manual: boolean;
  laps: number;
  /** Touch only: the throttle looks after itself. */
  autoGas: boolean;
  /** Neither, tyres that wear, or cars that break as well: one answer, for a season and a single race alike, so that off is off. */
  toll: Toll;
  /** Set once a race has been started with stops in it, which ends the news of them. */
  knowsStops: boolean;
  /** Stability help. */
  steady: Help;
  /** Set once those two have been offered for the rain, which is only ever done once. */
  rainAsked: boolean;
  weather: Forecast;
  /** The rear view across the top of the screen. */
  rear: boolean;
  /** A word and a chime for every apex hit. The boost it earns comes with or without them. */
  apexes: boolean;
  /** The world reflected in a wet road. */
  shine: boolean;
  /** Set once the player has found the boost, which ends the hints about it. */
  knowsBoost: boolean;
  /** Set once those have been said, which is only ever done once. */
  sawBoost: boolean;
  /** Starts made, which ends the hint about the revs. */
  starts: number;
  /** Pit stops made, which ends the hints about those. */
  stops: number;
  /** Set once it has been said that worn tyres cost grip, which they do in full from the first stop on (`Session.nursed`). */
  knowsWear: boolean;
  /** Set once a stop has been timed by hand, which ends the news that it could be. */
  tapped: boolean;
  /** Good getaways from the box since the last bad one: with a few of them nobody needs telling how. */
  aways: number;
}

/** What the car does for the driver: nothing, always, or in the rain alone, which without it is another game for ordinary hands. */
export type Help = 'off' | 'wet' | 'on';
export const helps = (h: Help, wet: boolean): boolean => h === 'on' || (h === 'wet' && wet);

export const DEFAULTS: Settings = { name: '', nation: PLAYER.nation, difficulty: 'rookie', car: 'verdant', circuit: 'kyalami', quality: 'auto', view: 'chase', line: true, autoBrake: 'off', manual: false, laps: 3, autoGas: false, toll: 'tyres', knowsStops: false, steady: 'off', rainAsked: false, weather: 'auto', rear: true, apexes: false, shine: true, knowsBoost: false, sawBoost: false, starts: 0, stops: 0, knowsWear: false, tapped: false, aways: 0 };

/** A phone or a tablet: a slower machine, and one that is held in the hand. */
export const handheld = (): boolean => globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;

const TOLLS: readonly Toll[] = ['none', 'tyres', 'damage'];
const LEVEL = 'arcade-gp-level';
const GRADES: readonly Quality[] = ['low', 'medium', 'high'];
/** What was found this time, for a browser that keeps nothing: a page inside another is often refused. */
let learned: Quality | null = null;
/** The level `auto` stands for here: what the device is likely to manage, or what it has since shown that it does. */
export function usualLevel(): Quality {
  const found = learned ?? (read(LEVEL) as Quality);
  return GRADES.includes(found) ? found : handheld() ? 'low' : 'high';
}
/** One level down for good, because this one was too much. Null when there is none. */
export function lowerLevel(from: Quality): Quality | null {
  const to = GRADES[GRADES.indexOf(from) - 1] ?? null;
  if (to) {
    learned = to;
    write(LEVEL, to);
  }
  return to;
}
/** Forgets what was found, when the player asks for the automatic level afresh. */
export const forgetLevel = (): void => {
  learned = null;
  write(LEVEL, null);
};

export function loadSettings(): Settings {
  // The level is kept under another name since it can be `auto`: before that, every device had `high` written down whether it was chosen or not.
  const s = json<Partial<Omit<Settings, 'quality'>> & { seasonToll?: unknown; quality?: unknown; graphics?: unknown; unaided?: unknown; alone?: unknown }>(read(SETTINGS), {});
  const oneOf = <T>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or);
  const flag = (v: unknown, or: boolean): boolean => (typeof v === 'boolean' ? v : or);
  // It was on or off until it could be had for the rain alone, and off is no less of a choice for having come that way.
  const help = (v: unknown, or: Help): Help => (typeof v === 'boolean' ? (v ? 'on' : 'off') : oneOf(v, ['off', 'wet', 'on'] as const, Object.keys(s).length ? 'off' : or));
  // Every new device had the brakes seen to in the rain, and later its slides, and written down as if it had been asked for. Either is off for all of them, once, and stays with whoever takes it after that.
  const unasked = s.autoBrake === 'wet' && s.unaided !== true;
  const caught = s.steady === 'wet' && s.alone !== true;
  // With settings of their own from before there was a choice, nobody is given it unasked.
  const chosen = oneOf(s.toll, TOLLS, (s as { damage?: unknown }).damage === true ? 'damage' : 'none');
  // For a while the season had a switch of its own, so that whoever had turned tyre wear off met it there all the same. The milder of the two is what counts now.
  const milder = TOLLS[Math.min(TOLLS.indexOf(chosen), TOLLS.indexOf(oneOf(s.seasonToll, TOLLS, chosen)))];
  const toll = Object.keys(s).length ? milder : DEFAULTS.toll;
  return {
    name: cleanName(s.name), nation: oneOf(s.nation, NATION_IDS, DEFAULTS.nation),
    difficulty: oneOf(s.difficulty, LEVELS, DEFAULTS.difficulty),
    car: oneOf(s.car, TEAM_IDS, DEFAULTS.car), circuit: oneOf(s.circuit, SEASON, DEFAULTS.circuit),
    quality: oneOf(s.graphics ?? (s.quality === 'low' || (s.quality === 'medium' && !handheld()) ? s.quality : 'auto'), ['auto', ...GRADES] as const, DEFAULTS.quality),
    // There were two more, low behind the car and on the airbox: each is read as the one nearest to it.
    view: oneOf(({ low: 'chase', pod: 'cockpit' } as Record<string, unknown>)[s.view as string] ?? s.view, VIEWS, DEFAULTS.view),
    line: flag(s.line, DEFAULTS.line), autoBrake: unasked ? 'off' : help(s.autoBrake, DEFAULTS.autoBrake), manual: flag(s.manual, DEFAULTS.manual),
    laps: oneOf(s.laps, [3, 5, 10], DEFAULTS.laps),
    autoGas: flag(s.autoGas, DEFAULTS.autoGas), toll,
    knowsStops: flag(s.knowsStops, s.seasonToll === undefined && chosen !== 'none'), steady: caught ? 'off' : help(s.steady, DEFAULTS.steady), rainAsked: flag(s.rainAsked, false), weather: oneOf(s.weather, ['auto', 'dry', 'wet'], DEFAULTS.weather), rear: flag(s.rear, DEFAULTS.rear), apexes: flag(s.apexes, DEFAULTS.apexes), shine: flag(s.shine, DEFAULTS.shine), knowsBoost: flag(s.knowsBoost, false), sawBoost: flag(s.sawBoost, false), starts: Number.isInteger(s.starts) ? s.starts! : 0, stops: Number.isInteger(s.stops) ? s.stops! : 0, knowsWear: flag(s.knowsWear, Boolean(s.stops)), tapped: flag(s.tapped, false), aways: Number.isInteger(s.aways) ? s.aways! : 0
  };
}
export const saveSettings = ({ quality, ...s }: Settings): void => write(SETTINGS, JSON.stringify({ ...s, graphics: quality, unaided: true, alone: true }));

/** What the arcade floor shows for this cabinet: the most championship points of any season so far, or of one race on its own. */
export function bank(points: number): void {
  saveBest('grandprix', points);
  markDone('grandprix', points);
}
