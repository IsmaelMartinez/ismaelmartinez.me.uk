/**
 * The grid: eight invented teams and sixteen invented drivers in the spirit of
 * the early nineties. No real team, driver or sponsor is named. DOM-free.
 */
import type { Entry } from './race';

export type TeamId = 'albion' | 'didcot' | 'rossa' | 'verdant' | 'tyrone' | 'azur' | 'emerald' | 'faenza';
export type Livery = 'chevron' | 'split' | 'plain' | 'flash' | 'band' | 'spear';

export interface Team {
  name: string;
  /** Three-letter code for the timing tower. */
  code: string;
  /** 1 is the best car. */
  rank: number;
  power: number;
  grip: number;
  base: string;
  second: string;
  accent: string;
  livery: Livery;
  /** Cylinders, for the engine note. */
  engine: 8 | 10 | 12;
  /** How high the end plate of its rear wing is where the crew slap it, two metres and ten behind the middle of the car. The shapes themselves are in `scripts/grandprix/shapes.py`. */
  plate: number;
}

export const TEAMS: Record<TeamId, Team> = {
  albion: { name: 'Albion', code: 'ALB', rank: 1, power: 1.03, grip: 1.03, base: '#ece6d8', second: '#cc3a1c', accent: '#15161a', livery: 'chevron', engine: 12, plate: 0.955 },
  didcot: { name: 'Didcot', code: 'DID', rank: 2, power: 1.025, grip: 1.022, base: '#12307c', second: '#f2c312', accent: '#f2f0ea', livery: 'split', engine: 10, plate: 1.03 },
  rossa: { name: 'Corsa Rossa', code: 'ROS', rank: 3, power: 1.02, grip: 1.008, base: '#c8100f', second: '#c8100f', accent: '#101114', livery: 'plain', engine: 12, plate: 1 },
  verdant: { name: 'Verdant', code: 'VER', rank: 4, power: 1.0, grip: 1.008, base: '#f0c419', second: '#0d7554', accent: '#1c4fb0', livery: 'flash', engine: 8, plate: 1.03 },
  tyrone: { name: 'Tyrone', code: 'TYR', rank: 5, power: 0.99, grip: 1.0, base: '#f1efe9', second: '#16224e', accent: '#16224e', livery: 'band', engine: 10, plate: 1.02 },
  azur: { name: 'Écurie Azur', code: 'AZU', rank: 6, power: 0.985, grip: 0.99, base: '#1660c9', second: '#f1f0ec', accent: '#ff7a1f', livery: 'spear', engine: 10, plate: 0.9 },
  emerald: { name: 'Emerald', code: 'EME', rank: 7, power: 0.98, grip: 0.985, base: '#0b8a4b', second: '#1b4fbf', accent: '#f3f1e8', livery: 'flash', engine: 8, plate: 0.98 },
  faenza: { name: 'Faenza', code: 'FAE', rank: 8, power: 0.97, grip: 0.98, base: '#17181c', second: '#f3c21b', accent: '#f1efe8', livery: 'split', engine: 8, plate: 0.91 }
};

export const TEAM_IDS = (Object.keys(TEAMS) as TeamId[]).sort((a, b) => TEAMS[a].rank - TEAMS[b].rank);

export interface Driver {
  id: string;
  name: string;
  short: string;
  nation: string;
  number: number;
  /** What a circuit is to them, which is nobody's business but their own: it goes into how much they like it (`race.ts`). */
  taste: number;
  /** 0 to 1. */
  skill: number;
  /** Shell and stripe of the helmet. */
  helmet: [string, string];
}

/** In team order, two to a team; the player takes the second seat of one of them. */
/** The names are nobody's: the game is public, so none may be a real driver's or read as one. Nor does any team have the two numbers that a real one had in those years, and number 1 is kept for a champion. An id only ties a saved career together, and stays when a name changes. */
export const DRIVERS: readonly Driver[] = [
  { id: 'serra', name: 'Caio Valente', short: 'VAL', nation: 'BRA', number: 3, taste: 1, skill: 0.95, helmet: ['#0c6c70', '#f1e6cf'] },
  { id: 'hauser', name: 'Gernot Hauser', short: 'HAU', nation: 'AUT', number: 5, taste: 2, skill: 0.86, helmet: ['#f0ede4', '#a8202c'] },
  { id: 'marsden', name: 'Colin Ashworth', short: 'ASH', nation: 'GBR', number: 14, taste: 5, skill: 0.945, helmet: ['#4a2f86', '#f3d34a'] },
  { id: 'patrone', name: 'Remo Baldini', short: 'BAL', nation: 'ITA', number: 16, taste: 6, skill: 0.85, helmet: ['#e9e7e1', '#1f8a6b'] },
  { id: 'proulx', name: 'Luc Fontenay', short: 'FON', nation: 'FRA', number: 17, taste: 27, skill: 0.935, helmet: ['#d5dae0', '#101a3c'] },
  { id: 'alessi', name: 'Théo Garance', short: 'GAR', nation: 'FRA', number: 18, taste: 28, skill: 0.88, helmet: ['#16181d', '#ff8a1f'] },
  { id: 'keller', name: 'Mats Keller', short: 'KEL', nation: 'GER', number: 8, taste: 19, skill: 0.93, helmet: ['#f0eee6', '#17181c'] },
  { id: 'picard', name: 'Duda Paixão', short: 'PAI', nation: 'BRA', number: 9, taste: 20, skill: 0.87, helmet: ['#c61b1e', '#f1efe9'] },
  { id: 'naka', name: 'Sora Ishida', short: 'ISH', nation: 'JPN', number: 6, taste: 3, skill: 0.74, helmet: ['#f0eee8', '#d31f26'] },
  { id: 'moden', name: 'Stelio Grandi', short: 'GRA', nation: 'ITA', number: 7, taste: 4, skill: 0.78, helmet: ['#1d1f25', '#e9c22a'] },
  { id: 'boutet', name: 'Joris Delvaux', short: 'DEL', nation: 'BEL', number: 20, taste: 25, skill: 0.8, helmet: ['#e64a19', '#22242a'] },
  { id: 'comte', name: 'Rémi Castagne', short: 'CAS', nation: 'FRA', number: 21, taste: 26, skill: 0.72, helmet: ['#5fb0e6', '#1f55b0'] },
  { id: 'cesari', name: 'Livio Tarantini', short: 'TAR', nation: 'ITA', number: 10, taste: 33, skill: 0.76, helmet: ['#f1efe9', '#0b8a4b'] },
  { id: 'gachon', name: 'Stijn Maes', short: 'MAE', nation: 'BEL', number: 11, taste: 32, skill: 0.73, helmet: ['#93a0ac', '#c4161c'] },
  { id: 'martin', name: 'Quim Soldevila', short: 'SOL', nation: 'ESP', number: 31, taste: 23, skill: 0.75, helmet: ['#f3c21b', '#c61b1e'] },
  { id: 'morbi', name: 'Renzo Lupini', short: 'LUP', nation: 'ITA', number: 33, taste: 24, skill: 0.7, helmet: ['#0e7c86', '#f1efe9'] }
];

/** The player as somebody who has said nothing about themselves. Their own name and country go on over this, where the field is put out (`asMe`). */
export const PLAYER: Driver = {
  id: 'you', name: 'You', short: 'YOU', nation: 'CAT', number: 12, taste: 12, skill: 1, helmet: ['#f4d20f', '#c81e22']
};

/** Letters a name may have. */
export const NAME_MOST = 16;
/**
 * A name as typed, made fit to paint on a car: letters and figures of any script, and what goes between them in a name. The rest,
 * emoji and all, is left out, since the lettering keeps only the shape of a thing and a face would come out as a blot. Nothing
 * left worth the name is no name.
 */
export function cleanName(v: unknown): string {
  if (typeof v !== 'string') return '';
  const kept = v.normalize('NFC').replace(/\p{Zs}+/gu, ' ').replace(/[^\p{L}\p{M}\p{N} '’.·-]|\p{Variation_Selector}|\u20E3/gu, '').replace(/(\p{L}\p{M}*)|\p{M}/gu, '$1').replace(/ +/g, ' ').trim();
  const cut = [...kept].slice(0, NAME_MOST).join('').trim();
  return /[\p{L}\p{N}]/u.test(cut) ? cut : '';
}
/** Accents aside, so that VÁL does not stand in the tower next to VAL. */
const bare = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '');
/** Three letters for the tower, from the surname as the others' are, and nobody else's. */
export function shortOf(name: string): string {
  const words = name.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  const all = [...[words.at(-1) ?? '', ...words.slice(0, -1)].join('').toUpperCase()];
  const head = all.slice(0, 2).join('');
  const tries = [all.slice(0, 3).join(''), ...all.slice(3).map(c => head + c), ...[2, 3, 4, 5, 6, 7, 8, 9].map(n => head + n)];
  return tries.find(t => !DRIVERS.some(d => d.short === bare(t))) ?? head;
}
/** The field with the player in it as they call themselves, and from where they say. Their number and their helmet stay what they were. */
export const asMe = (entries: Entry[], name: string, nation: string): Entry[] => entries.map(e => (e.player
  ? { ...e, driver: { ...e.driver, name: name || PLAYER.name, short: name ? shortOf(name) : PLAYER.short, nation } }
  : e));
