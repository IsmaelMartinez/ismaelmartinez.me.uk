/**
 * What each team's car looks like. The colours are cuts through the car itself: each is what lies on one side of a plane, or
 * between two, worked out where it is seen (`finish.ts`), so that a line runs from a flank over the edge and across the top
 * without a break, whatever shape the car has. Lettering, flags and joints are on a sheet, which has three strips: the right
 * side on the top quarter, the left side below it (mirrored, so that words read forwards on both), and the plan on the lower
 * half with the nose to the right.
 */
import * as THREE from 'three';
import { TEAM_IDS, TEAMS, type Driver, type Team, type TeamId } from '../teams';
import type { Entry } from '../race';
import { forgetWords, lay, stick, wordOf, type Face, type Laid, type Strip } from './lettering';
import { painted } from './slim';
import { squash } from './squash';

/** Each team's two backers; the first is on the crew's backs. */
export const SPONSOR: Record<string, [string, string]> = {
  ALB: ['TORRANO', 'HALCYON'], DID: ['KESTREL', 'NOVA'], ROS: ['OLIO SOL', 'PICO'], VER: ['SOLVANA', 'BRAVA'],
  TYR: ['MERIDIAN', 'ARGENT'], AZU: ['ELEKTRON', 'LLUNA'], EME: ['PICO', 'SOLVANA'], FAE: ['ARGENT', 'KESTREL']
};

/* ---- colours ---------------------------------------------------------------- */

/**
 * What is painted by itself. Which of them a panel is comes with the model, in the cover of its shade (`PIECES` in car.py), because no
 * two teams have their wings, mirrors and airbox in the same place. The mirrors are too small for a pattern; the collar is the airbox
 * and its neck, painted as the body is but for a ring round the way in.
 */
export const BODY = 0, FRONT = 1, REAR = 2, MIRRORS = 3, COLLAR = 4;
/** How the shade's cover says it, out of 255: `squeeze` in car.py. */
export const PIECE = 40;
/** ahead, up and out from the middle: what is on the plane's own side of nought is painted. */
type Plane = readonly [x: number, y: number, out: number, off: number];
interface Cut {
  on: typeof BODY | typeof FRONT | typeof REAR | typeof COLLAR;
  ink: string;
  of: Plane;
  and: Plane;
  /** The car is bent by this much, squared from `about`, before it is cut: what makes a line a curve. */
  bend: number;
  about: number;
}
const ALL: Plane = [0, 0, 0, 1];
/** Above the line from one place on the flank to another; `out` lets it fall away to the sides. */
const above = (x0: number, y0: number, x1: number, y1: number, out = 0): Plane => {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const l = Math.hypot(dx, dy) * Math.sign(dx);
  return [-dy / l, dx / l, out, (dy * x0 - dx * y0) / l];
};
const flip = ([a, b, c, d]: Plane): Plane => [-a, -b, -c, -d];
const below = (...p: Parameters<typeof above>): Plane => flip(above(...p));
/** Ahead of a place at the height of the axles, raked back by `rake` metres for each one up, and swept by `sweep` for each out. */
const ahead = (x: number, rake = 0, sweep = 0): Plane => {
  const l = Math.hypot(1, rake);
  return [1 / l, rake / l, sweep / l, -(x + rake * 0.33) / l];
};
const behind = (...p: Parameters<typeof ahead>): Plane => flip(ahead(...p));
const moved = ([a, b, c, d]: Plane, by: number): Plane => [a, b, c, d + by];
const cut = (ink: string, of: Plane, more: Partial<Cut> = {}): Cut => ({ on: BODY, ink, of, and: ALL, bend: 0, about: 0, ...more });
/** A line as wide as this along the edge of a cut, on the far side of it. */
const rule = (ink: string, of: Plane, wide: number, more: Partial<Cut> = {}): Cut => cut(ink, moved(of, wide), { ...more, and: flip(of) });

/** How the paint itself is made: how rough the colour is, how much lacquer is over it, how much of it is metal flake, and what it turns to at the edges. */
export interface Finish {
  rough: number;
  coat: number;
  flake: number;
  pearl: number;
  turns: string;
  /** Ahead of here the lacquer was left off. */
  matt: number;
}
const GLOSS: Finish = { rough: 0.42, coat: 1, flake: 0, pearl: 0, turns: '#ffffff', matt: 9 };

/* ---- lettering -------------------------------------------------------------- */

const BLOCK = 'italic 900 100px "Arial Black", "Helvetica Neue", Impact, sans-serif';
const TIGHT = 'italic 900 100px "Barlow Condensed", "Arial Narrow", Impact, sans-serif';
const UPRIGHT = '800 100px "Barlow Condensed", "Arial Narrow", Impact, sans-serif';
const BOOK = '900 100px Georgia, "Times New Roman", serif';
const SLANT = 'italic 900 100px Georgia, "Times New Roman", serif';
type Pen = CanvasRenderingContext2D;
const shape = (c: Pen, ...p: number[]): void => {
  c.beginPath();
  for (let k = 0; k < p.length; k += 2) (k ? c.lineTo : c.moveTo).call(c, p[k], p[k + 1]);
  c.fill();
};
const disc = (c: Pen, x: number, y: number, r: number): void => {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
};
/** Who is on the cars and how they write it: the big ones, and those who make the plugs, the springs, the watch and the spanners. */
export const FACES: Record<string, Face> = {
  TORRANO: { font: BLOCK }, HALCYON: { font: BOOK, gap: 0.08 }, KESTREL: { font: TIGHT, gap: 0.05, mark: (c, s) => { shape(c, 0, s * 0.1, s * 0.5, s * 0.42, s, 0, s * 0.62, s * 0.7, s * 0.4, s); } },
  NOVA: { font: UPRIGHT, gap: 0.3 }, 'OLIO SOL': { font: SLANT, mark: (c, s) => { disc(c, s * 0.45, s * 0.55, s * 0.42); } }, PICO: { font: BLOCK }, SOLVANA: { font: SLANT },
  BRAVA: { font: UPRIGHT, gap: 0.1 }, MERIDIAN: { font: UPRIGHT, gap: 0.16 }, ARGENT: { font: BLOCK }, ELEKTRON: { font: TIGHT, gap: 0.04, mark: (c, s) => { shape(c, s * 0.62, 0, s * 0.1, s * 0.58, s * 0.42, s * 0.58, s * 0.24, s, s * 0.86, s * 0.38, s * 0.52, s * 0.38); } },
  LLUNA: { font: BOOK, mark: (c, s) => { shape(c, s * 0.5, 0, s * 0.62, s * 0.38, s, s * 0.5, s * 0.62, s * 0.62, s * 0.5, s, s * 0.38, s * 0.62, 0, s * 0.5, s * 0.38, s * 0.38); } },
  CORDA: { font: BLOCK },
  SCINTA: { font: TIGHT, mark: (c, s) => { shape(c, s * 0.3, 0, s * 0.7, 0, s * 0.7, s * 0.5, s * 0.56, s * 0.5, s * 0.56, s, s * 0.44, s, s * 0.44, s * 0.5, s * 0.3, s * 0.5); } },
  MOLLA: { font: UPRIGHT, gap: 0.12, mark: (c, s) => { for (let k = 0; k < 4; k++) shape(c, s * 0.15, s * (0.12 + k * 0.24), s * 0.85, s * (k * 0.24), s * 0.85, s * (0.12 + k * 0.24), s * 0.15, s * (0.24 + k * 0.24)); } },
  TEMPORA: { font: BOOK, gap: 0.1, mark: (c, s) => { c.lineWidth = s * 0.14; c.beginPath(); c.arc(s * 0.5, s * 0.5, s * 0.4, 0, 7); c.moveTo(s * 0.5, s * 0.2); c.lineTo(s * 0.5, s * 0.5); c.lineTo(s * 0.72, s * 0.5); c.stroke(); } },
  CHIAVE: { font: TIGHT, mark: (c, s) => { shape(c, 0, s * 0.8, s * 0.6, s * 0.2, s * 0.6, 0, s, 0, s * 0.8, s * 0.22, s, s * 0.4, s * 0.76, s * 0.42, s * 0.16, s); } },
  OTTANO: { font: BLOCK }, FRENOLIT: { font: UPRIGHT }, CALOTTA: { font: SLANT }, VERNIZ: { font: TIGHT, gap: 0.1 }, VALISA: { font: BOOK }, TORREFA: { font: SLANT }
};
const NUMBERS: Record<TeamId, Face> = {
  albion: { font: UPRIGHT }, didcot: { font: TIGHT, gap: 0.08 }, rossa: { font: BOOK }, verdant: { font: BLOCK }, tyrone: { font: UPRIGHT }, azur: { font: SLANT }, emerald: { font: TIGHT, gap: 0.08 }, faenza: { font: BLOCK }
};

/** Where a word goes: on both flanks, on the tops of both sides, on the plates of either wing, or on the board on the back of the rear flap or the front of it. */
type On = 'side' | 'top' | 'front' | 'rear' | 'wing' | 'back' | 'flap';
type Said = { say: string; on: On } & Laid;
const say = (word: string, on: On, x: number, y: number, h: number, most?: number, as?: Laid['as']): Said => ({ say: word, on, x, y, h, most, as });
/** Small ones in a row along the foot of the pod, where the mechanics look for them. */
const row = (names: readonly string[], y = 0.172, from = 0.16, step = 0.29): Said[] => names.map((n, k) => say(n, 'side', from - k * step, y, 0.034, step * 0.82));

/* ---- the eight ---------------------------------------------------------------- */

export interface Scheme {
  /** Body, front wing, rear wing and mirrors; the back of the rear flap, which is always in its own shade and is what a pursuer reads. */
  base: string;
  front: string;
  rear: string;
  back: string;
  /** The collar round the airbox and the mirrors, which tell a team's two cars apart: the first's and the second's. */
  badge: [string, string];
  cuts: Cut[];
  /** The dark ink and the pale one: whichever reads on what lies under it is taken. */
  inks: [dark: string, pale: string];
  finish: Finish;
  overalls: string;
  /** The number on the nose is cut out of a board, where more than one colour is under it. */
  roundel?: boolean;
  /** Where the number on the engine's cover goes, on a car whose airbox is in its way (`ON_COVER`). */
  number?: Partial<Laid>;
  says: Said[];
}

const SCHEMES: Record<TeamId, (t: Team) => Scheme> = {
  // Pearl, with a keel that sweeps up to the nose and an engine cover in graphite, a gold rule between.
  albion: t => {
    const [lid, keel] = [above(-1.9, 0.36, 0.25, 0.68, 0.1), below(-1.7, 0.255, 2.3, 0.215)];
    return {
      base: t.base, front: t.second, rear: '#25272c', back: t.base, badge: [t.second, '#d8b04a'], inks: ['#17181c', '#f4efe2'], overalls: t.second,
      finish: { ...GLOSS, pearl: 0.9, turns: '#7d8fd0' },
      cuts: [cut('#25272c', lid, { and: behind(-0.05, 0.9) }), rule('#c79a34', lid, 0.02, { and: behind(-0.05, 0.9) }), cut(t.second, keel, { bend: 0.028, about: 0.6 }), rule('#c79a34', keel, 0.011, { bend: 0.028, about: 0.6 })],
      says: [say('TORRANO', 'side', -0.24, 0.325, 0.118, 0.8), say('HALCYON', 'side', -0.98, 0.675, 0.07, 0.6), say('SCINTA', 'side', 1.16, 0.4, 0.034), say('TEMPORA', 'side', -1.36, 0.335, 0.03, 0.3),
        say('HALCYON', 'top', -0.12, 0.5, 0.055, 0.5), say('MOLLA', 'side', 0.8, 0.44, 0.028), ...row(['OTTANO', 'CORDA', 'CHIAVE'])]
    };
  },
  // Deep blue with flake in it and a yellow sash from the foot of the pod up over the airbox.
  didcot: t => {
    const sash = ahead(-0.46, 1.15);
    return {
      base: t.base, front: t.second, rear: t.base, back: t.second, badge: [t.second, t.accent], inks: ['#0c1a4a', '#f6f3ea'], overalls: t.base,
      finish: { ...GLOSS, rough: 0.36, flake: 0.55 },
      cuts: [cut(t.second, sash, { and: moved(flip(sash), 0.52) }), rule(t.accent, sash, 0.028), rule(t.accent, moved(flip(sash), 0.52), 0.014), cut(t.second, ahead(1.93, 0, -0.9)), rule(t.accent, ahead(1.93, 0, -0.9), 0.02)],
      says: [say('KESTREL', 'side', -0.15, 0.31, 0.1, 0.6), say('NOVA', 'side', -1.12, 0.66, 0.085, 0.4), say('CHIAVE', 'side', 1.2, 0.4, 0.034), say('OTTANO', 'side', 0.83, 0.42, 0.032),
        say('NOVA', 'top', -0.14, 0.5, 0.06, 0.5), say('CORDA', 'side', -1.3, 0.24, 0.03), ...row(['FRENOLIT', 'TEMPORA'], 0.176, 0.12)]
    };
  },
  // Red, with a cream band round the nose and a coachline the length of the car; the wings are graphite and cream.
  rossa: t => {
    const [line, band] = [above(-1.8, 0.50, 2.3, 0.262), ahead(1.72, 0.25)];
    return {
      base: t.base, front: '#2a2b2f', rear: '#e9e0cb', back: '#2a2b2f', badge: ['#e9e0cb', '#2a2b2f'], inks: ['#1b1c20', '#f1e9d6'], overalls: t.base,
      finish: { ...GLOSS, rough: 0.5 },
      cuts: [rule('#e9e0cb', line, 0.016, { bend: 0.02, about: 0.4 }), cut('#2a2b2f', below(-1.7, 0.15, 2.3, 0.15)), cut('#e9e0cb', band, { and: moved(flip(band), 0.13) }), rule('#2a2b2f', band, 0.012), rule('#2a2b2f', moved(flip(band), 0.13), 0.012)],
      says: [say('OLIO SOL', 'side', -0.24, 0.31, 0.105, 0.86), say('PICO', 'side', -1.0, 0.7, 0.085, 0.42), say('MOLLA', 'side', 1.18, 0.385, 0.03), say('SCINTA', 'side', 0.84, 0.405, 0.032),
        say('PICO', 'top', -0.1, 0.5, 0.07, 0.4), say('CORDA', 'side', -1.34, 0.25, 0.034), ...row(['VERNIZ', 'CHIAVE', 'OTTANO'], 0.19)]
    };
  },
  // Plain flat yellow and one broad stripe over the top of it all, edged in blue.
  verdant: t => {
    const spine: Plane = [0, 0, -1, 0.085];
    const nose = ahead(0.5);
    const tail = behind(-1.13, -0.9);
    const up = above(-1.9, 0.2, 2.4, 0.13);
    return {
      base: t.base, front: t.second, rear: t.second, back: t.base, badge: [t.accent, '#f4f1e6'], inks: ['#123c30', '#f8f1d4'], overalls: t.base,
      finish: { ...GLOSS, rough: 0.6, coat: 0.62 }, roundel: true,
      cuts: [rule(t.accent, spine, 0.024), cut(t.second, spine), cut(t.base, flip(nose)), rule(t.accent, tail, 0.03), cut(t.second, tail, { and: up }), cut(t.second, below(-1.7, 0.16, 2.3, 0.10))],
      says: [say('SOLVANA', 'side', -0.2, 0.31, 0.115, 0.82), say('BRAVA', 'side', -1.06, 0.60, 0.075, 0.36), say('TORREFA', 'side', 1.16, 0.4, 0.038), say('FRENOLIT', 'side', 0.82, 0.42, 0.03),
        say('BRAVA', 'top', -0.12, 0.52, 0.06, 0.45), ...row(['VALISA', 'SCINTA', 'MOLLA'], 0.19)]
    };
  },
  // Silver with navy at both ends of it and three red pins at either join.
  tyrone: t => {
    const [bow, stern] = [ahead(1.53, -0.7, -0.6), behind(-0.87, -1.25, -0.4)];
    return {
      base: '#c9ccd2', front: t.second, rear: t.second, back: '#e6e7ea', badge: ['#c8202a', t.second], inks: ['#111a40', '#f2f3f5'], overalls: t.base,
      finish: { ...GLOSS, rough: 0.34, flake: 0.95 },
      cuts: [cut(t.second, bow), rule('#c8202a', moved(bow, 0.03), 0.016), rule('#c8202a', moved(bow, 0.07), 0.009), cut(t.second, stern), rule('#c8202a', moved(stern, 0.03), 0.016), rule('#c8202a', moved(stern, 0.07), 0.009)],
      number: { x: -1.02, y: 0.655, h: 0.1 },
      says: [say('MERIDIAN', 'side', -0.1, 0.31, 0.1, 0.72, 'rule'), say('ARGENT', 'side', -1.36, 0.52, 0.055, 0.36), say('TEMPORA', 'side', 0.92, 0.405, 0.032), say('CALOTTA', 'side', 1.24, 0.38, 0.032),
        say('ARGENT', 'top', -0.12, 0.5, 0.055, 0.48), say('CORDA', 'side', -1.3, 0.25, 0.034), ...row(['OTTANO', 'VERNIZ', 'SCINTA'])]
    };
  },
  // Blue, with a white spear from the nose that opens towards the tail; the nose cone itself is left matt.
  azur: t => {
    const spear = above(-2.2, 0.53, 2.35, 0.225);
    const top = below(-2.2, 1.05, 2.35, 0.45);
    return {
      base: t.base, front: t.second, rear: t.base, back: t.second, badge: ['#ff7a1f', t.second], inks: ['#0d2f6b', '#f6f5ef'], overalls: t.base,
      finish: { ...GLOSS, rough: 0.4, matt: 1.74 },
      cuts: [cut(t.second, spear, { and: top, bend: 0.045, about: 0.7 }), rule('#ff7a1f', spear, 0.022, { bend: 0.045, about: 0.7 }), rule('#ff7a1f', top, 0.012, { bend: 0.045, about: 0.7 }), cut('#0d2f6b', ahead(1.74))],
      says: [say('ELEKTRON', 'side', -0.22, 0.268, 0.092, 0.78), say('LLUNA', 'side', -1.0, 0.62, 0.08, 0.5), say('VALISA', 'side', 1.30, 0.32, 0.032), say('CALOTTA', 'side', 0.99, 0.41, 0.03),
        say('LLUNA', 'top', -0.12, 0.5, 0.06, 0.5), say('CORDA', 'side', -1.34, 0.22, 0.034), ...row(['MOLLA', 'CHIAVE'], 0.168, 0.1)]
    };
  },
  // Green flake, a cream ribbon thrown over it, and blue wherever the air leaves the car.
  emerald: t => {
    const ribbon = behind(-0.60, -1.5, -0.55);
    return {
      base: t.base, front: t.second, rear: t.accent, back: t.second, badge: [t.accent, '#f0b52a'], inks: ['#0c3a2a', '#f7f4ea'], overalls: t.base,
      finish: { ...GLOSS, rough: 0.35, flake: 0.7 },
      cuts: [cut(t.second, ribbon), cut(t.accent, ribbon, { and: moved(flip(ribbon), 0.13) }), rule(t.accent, moved(ribbon, -0.165), 0.02), cut(t.second, ahead(1.64, 0.6, 0.9)), rule(t.accent, ahead(1.64, 0.6, 0.9), 0.024)],
      says: [say('PICO', 'side', 0.08, 0.305, 0.12, 0.46), say('SOLVANA', 'side', -0.98, 0.665, 0.08, 0.56), say('VERNIZ', 'side', 1.08, 0.36, 0.034), say('TORREFA', 'side', 0.84, 0.415, 0.034),
        say('CORDA', 'side', -1.32, 0.25, 0.034), ...row(['FRENOLIT', 'VALISA'], 0.172, 0.2, 0.25)]
    };
  },
  // Satin black over a yellow wedge that starts at the nose and is all of the pod by the time it gets there.
  faenza: t => {
    const wedge = below(-1.9, 0.52, 2.35, 0.225);
    return {
      base: t.base, front: t.second, rear: t.base, back: t.second, badge: [t.second, t.accent], inks: ['#15161a', '#f4f1e6'], overalls: t.base,
      finish: { ...GLOSS, rough: 0.5, coat: 0.42 },
      cuts: [cut(t.second, wedge, { bend: 0.05, about: 0.5 }), rule(t.accent, wedge, 0.03, { bend: 0.05, about: 0.5 }), cut(t.base, below(-1.8, 0.145, 0.6, 0.165)), rule(t.second, behind(-1.50, -0.9), 0.05), rule(t.accent, behind(-1.58, -0.9), 0.02)],
      says: [say('ARGENT', 'side', -0.24, 0.30, 0.115, 0.82), say('KESTREL', 'side', -0.91, 0.665, 0.06, 0.36), say('OTTANO', 'side', 1.17, 0.405, 0.032), say('VERNIZ', 'side', 0.82, 0.44, 0.034),
        say('KESTREL', 'top', -0.12, 0.5, 0.05, 0.5), say('CORDA', 'side', -1.38, 0.24, 0.032), ...row(['SCINTA', 'TEMPORA', 'MOLLA'], 0.19)]
    };
  }
};
const byCode = (t: Team): TeamId => TEAM_IDS.find(id => TEAMS[id].code === t.code)!;
export const schemeOf = (t: Team): Scheme => SCHEMES[byCode(t)](t);
export const wingColour = (t: Team): string => schemeOf(t).front;

/** Most cuts a car may have, which is what the shader has room for. */
export const CUTS = 8;
/** All the cuts of one of a team's two cars, the last on top. */
export const cutsOf = (s: Scheme, second: boolean): Cut[] => [...s.cuts, cut(s.badge[Number(second)], ahead(-0.45), { on: COLLAR })];

/** Which piece of the car a place on it belongs to, near enough for a car that is part of the scenery and has no numbers with it. */
export function pieceAt(x: number, y: number, out: number): number {
  if (x < -0.2 && x > -0.5 && y > 0.8) return COLLAR;
  if (x < -1.8) return REAR;
  if (x > 1.66 && (out > 0.15 || y < 0.17)) return FRONT;
  return x > 0 && x < 0.9 && out > 0.34 && y > 0.54 ? MIRRORS : BODY;
}

/**
 * What colour a team's car is at a place on it, in metres ahead of its middle, up, and to a side: what the shader does, for a
 * car that is part of the scenery.
 */
export function coat(t: Team, second = false): (x: number, y: number, z: number) => string {
  const s = schemeOf(t);
  const cuts = cutsOf(s, second).reverse();
  return (x, y, z) => {
    const out = Math.abs(z);
    const piece = pieceAt(x, y, out);
    const holds = ({ of, and, bend, about }: Cut): boolean => {
      const up = y + bend * (x - about) ** 2;
      return [of, and].every(p => p[0] * x + p[1] * up + p[2] * out + p[3] > 0);
    };
    return cuts.find(c => (c.on === piece || (piece === COLLAR && c.on === BODY)) && holds(c))?.ink ?? [s.base, s.front, s.rear, s.badge[Number(second)], s.base][piece];
  };
}

/* ---- the sheet ------------------------------------------------------------------ */

export const FLAGS: Record<string, readonly [down: boolean, ...string[]]> = {
  BRA: [false, '#1c8a43', '#f0c81e', '#1c8a43'], AUT: [false, '#cf2030', '#f2f0ea', '#cf2030'], GBR: [true, '#23367c', '#f2f0ea', '#c8202c', '#f2f0ea', '#23367c'], ITA: [true, '#1c8a4b', '#f2f0ea', '#cf2030'],
  FRA: [true, '#23409a', '#f2f0ea', '#d5222e'], GER: [false, '#15161a', '#cf2030', '#f0c21e'], JPN: [true, '#f2f0ea', '#cf2030', '#f2f0ea'], BEL: [true, '#15161a', '#f0c21e', '#d5222e'],
  ESP: [false, '#c8202c', '#f0c21e', '#f0c21e', '#c8202c'], CAT: [false, '#f2c21a', '#d0202a', '#f2c21a', '#d0202a', '#f2c21a', '#d0202a', '#f2c21a', '#d0202a', '#f2c21a']
};
/** What the sheet has where nothing is on it: a little less than white, so that the lip of a joint can be lighter than the paint. */
export const NEUTRAL = 221;

const right = (size: number, up = 0): Strip => ({ u: m => ((m + 2.45) / 4.9) * size, v: m => size / 4 - ((m + up) / 1.12) * (size / 4), ku: size / 4.9, kv: size / 4.48, rows: [0, size / 4] });
const left = (size: number, up = 0): Strip => ({ u: m => size - ((m + 2.45) / 4.9) * size, v: m => size / 2 - ((m + up) / 1.12) * (size / 4), ku: size / 4.9, kv: size / 4.48, rows: [size / 4, size / 2] });
const plan = (size: number): Strip => ({ u: m => ((m + 2.45) / 4.9) * size, v: m => size * 0.75 - (m / 4.4) * size, ku: size / 4.9, kv: size / 4.4, rows: [size / 2, size] });
/** The plates of the front wing are kept above the nose on the sheet, out of its way. */
const PLATE = 0.68;

/** Ahead of the rear wheel, for whoever comes alongside; and on the nose, for whoever is caught. */
export const ON_COVER = { x: -0.6, y: 0.685, h: 0.11, most: 0.19 };
export const ON_NOSE = { x: 1.36, y: 0, h: 0.15, most: 0.2 };

/** Whoever is in a car, as far as its paint goes. */
export interface Worn {
  team: Team;
  driver: Pick<Driver, 'number' | 'short' | 'nation'>;
  size: number;
}

export function paintLivery({ team, driver, size }: Worn): THREE.Texture {
  const scheme = schemeOf(team);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  const alpha = new Uint8Array(size * size);
  c.fillStyle = `rgb(${NEUTRAL},${NEUTRAL},${NEUTRAL})`;
  c.fillRect(0, 0, size, size);
  joints(c, size);

  const [one, two] = SPONSOR[team.code];
  const digits = String(driver.number);
  const figures = NUMBERS[byCode(team)];
  // What would be under four dots high is a smudge on a phone's small sheet, and left out there.
  const put = (on: Strip, text: string, how: Laid, face = FACES[text] ?? figures): void => void (how.h * on.kv < 4 || lay(alpha, size, on, wordOf(text, face), how));
  const top = plan(size);
  for (const side of [right, left]) {
    const [flank, plate] = [side(size), side(size, PLATE)];
    for (const s of scheme.says) if (s.on === 'side') put(flank, s.say, s);
    // The rear plate has the backer over the number, both clear of the tyre in front of them; the front one the other backer, ahead of where the flaps begin.
    put(flank, one, { x: -2.10, y: 0.905, h: 0.05, most: 0.46 });
    put(flank, digits, { x: -2.09, y: 0.735, h: 0.165, most: 0.36 });
    put(plate, two, { x: 2.11, y: 0.128, h: 0.052, most: 0.36 });
    put(flank, digits, { ...ON_COVER, ...scheme.number });
    // Whose car it is, below the rim of the cockpit, after the flag.
    put(flank, driver.short, { x: side === right ? 0.66 : 0.54, y: 0.487, h: 0.05 }, { font: UPRIGHT, gap: 0.12 });
    const at = { x: side === right ? 0.54 : 0.66, y: 0.487 };
    const flag = FLAGS[driver.nation];
    if (flag) {
      const [down, ...bars] = flag;
      const [w, h] = [0.072, 0.05];
      bars.forEach((ink, k) => {
        c.fillStyle = ink;
        const [fw, fh] = [w * flank.ku, h * flank.kv];
        const [x, y] = [flank.u(at.x) - fw / 2, flank.v(at.y) - fh / 2];
        const one_ = 1 / bars.length;
        if (down) c.fillRect(x + fw * one_ * k, y, fw * one_ + 0.5, fh);
        else c.fillRect(x, y + fh * one_ * k, fw, fh * one_ + 0.5);
      });
      stick(alpha, size, flank, at, w, h);
    }
  }
  for (const s of scheme.says) if (s.on === 'top') for (const m of [1, -1]) put(top, s.say, { ...s, y: s.y * m, turn: m > 0 ? Math.PI : 0 });
  for (const m of [1, -1]) put(top, one, { x: 2.21, y: 0.44 * m, h: 0.07, most: 0.46, turn: Math.PI / 2 });
  put(top, digits, { ...ON_NOSE, as: scheme.roundel ? 'plate' : undefined, turn: Math.PI / 2 });
  // The rear flap has a board to itself on either side, down the margin of the plan: its back is what a pursuer reads, and whom he follows is at the end of it.
  put(top, one, { x: -1.87, y: -0.948, h: 0.11, most: 0.86 });
  put(top, digits, { x: -1.29, y: -0.948, h: 0.11, most: 0.17, as: 'plate' });
  put(top, two, { x: -0.475, y: -0.948, h: 0.105, most: 0.95 });

  const image = c.getImageData(0, 0, size, size);
  canvas.width = canvas.height = 0;
  for (let i = 0; i < alpha.length; i++) image.data[i * 4 + 3] = alpha[i];
  const t = painted(new THREE.Texture(image));
  t.needsUpdate = true;
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return squash(t, 'cover');
}

/** Panel joints, fasteners and vents: what makes a surface look built. */
export function joints(c: Pen, size: number): void {
  const q = size / 4;
  const S = (m: number): number => (m / 4.9) * size;
  for (const strip of [right(size), left(size)]) {
    const flipped = strip.rows[0] > 0;
    const [sx, sy] = [strip.u, strip.v];
    const seam = (p: number[]): void => {
      for (const [ink, w, o] of [['rgba(0,0,0,.5)', 1, 0], ['rgba(255,255,255,.7)', 0.8, 1]] as const) {
        c.strokeStyle = ink;
        c.lineWidth = Math.max(1, (size / 1024) * 1.15 * w);
        c.beginPath();
        for (let k = 0; k < p.length; k += 2) (k ? c.lineTo : c.moveTo).call(c, sx(p[k]) + o * c.lineWidth, sy(p[k + 1]) + o * c.lineWidth);
        c.stroke();
      }
    };
    const dots = (a: number[], b: number[], count: number): void => {
      for (let k = 0; k <= count; k++) {
        const x = sx(a[0] + ((b[0] - a[0]) * k) / count);
        const y = sy(a[1] + ((b[1] - a[1]) * k) / count);
        const r = Math.max(1, S(0.007));
        c.fillStyle = 'rgba(0,0,0,.45)';
        disc(c, x, y, r);
        c.fillStyle = 'rgba(255,255,255,.7)';
        c.fillRect(x - r * 0.5, y - r * 0.6, r * 0.8, r * 0.5);
      }
    };
    seam([0.72, 0.1, 0.72, 0.6]);
    seam([0.72, 0.36, 1.72, 0.315]);
    seam([-0.44, 0.44, -0.44, 1.0]);
    seam([-0.44, 0.47, -1.05, 0.44, -1.7, 0.36]);
    seam([-0.76, 0.06, -0.76, 0.46]);
    seam([0.3, 0.06, 0.3, 0.46]);
    dots([0.76, 0.33], [1.68, 0.285], 9);
    dots([-0.48, 0.5], [-1.0, 0.475], 5);
    dots([-0.735, 0.09], [-0.735, 0.42], 4);
    // Gills behind the front wheels.
    const few = size < 2048; // on a small sheet four of them run into one ragged patch, so there it has two, wider and paler
    c.fillStyle = `rgba(0,0,0,${few ? 0.42 : 0.72})`;
    for (let k = 0; k < (few ? 2 : 4); k++) {
      c.save();
      c.translate(sx(0.92 - k * (few ? 0.1 : 0.05)), sy(0.31));
      c.transform(1, 0, flipped ? 0.35 : -0.35, 1, 0, 0);
      c.fillRect(0, 0, S(few ? 0.036 : 0.018), q * 0.075);
      c.restore();
    }
    // Years of stone chips and dust along the bottom.
    const f = c.createLinearGradient(0, sy(0.2), 0, sy(0.02));
    f.addColorStop(0, 'rgba(60,52,40,0)');
    f.addColorStop(1, 'rgba(60,52,40,.3)');
    c.fillStyle = f;
    c.fillRect(0, sy(0.2), size, sy(0.02) - sy(0.2));
  }
  const top = plan(size);
  c.strokeStyle = 'rgba(0,0,0,.42)';
  c.lineWidth = Math.max(1, size / 1024);
  for (const m of [1, -1]) for (const p of [[0.72, 0, 0.72, 0.26 * m], [0.3, 0.27 * m, 0.3, 0.72 * m], [-0.72, 0.2 * m, -0.72, 0.64 * m], [-0.44, 0, -0.44, 0.18 * m]]) {
    c.beginPath();
    c.moveTo(top.u(p[0]), top.v(p[1]));
    c.lineTo(top.u(p[2]), top.v(p[3]));
    c.stroke();
  }
}

/* ---- a field of them -------------------------------------------------------------- */

/** Whether this is the second of its team's two cars: the player's always is, and otherwise the one with the higher number. */
export const isSecond = (e: Entry, field: readonly Entry[]): boolean => Boolean(e.player) || field.some(o => o !== e && o.team === e.team && !o.player && o.driver.number < e.driver.number);

const kept = new WeakMap<object, Map<string, THREE.Texture>>();

/**
 * The paint of a field, one sheet for each of `wanted`. A field is much the same from one circuit to the next, and what is on
 * the card already is worn again: painting a sheet and packing it means waiting for the card to hand it back. Whoever is no
 * longer in the field goes first, so there is never more of them than one field has. They belong to `owner`, the assets they
 * go with, which are fetched anew when the card is taken away, and these are then painted anew.
 */
export function liveries(owner: object, wanted: Worn[], paint = paintLivery): THREE.Texture[] {
  const has = kept.get(owner) ?? new Map<string, THREE.Texture>();
  kept.set(owner, has);
  const names = wanted.map(({ team, driver, size }) => `${team.code} ${driver.number} ${driver.short} ${size}`);
  for (const [name, sheet] of has) if (!names.includes(name)) {
    sheet.dispose();
    has.delete(name);
  }
  const sheets = wanted.map((w, k) => {
    let sheet = has.get(names[k]);
    if (!sheet) has.set(names[k], sheet = paint(w));
    return sheet;
  });
  forgetWords();
  return sheets;
}
