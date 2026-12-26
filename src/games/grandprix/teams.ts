/**
 * The grid: eight invented teams and sixteen invented drivers in the spirit of
 * the early nineties. No real team, driver or sponsor is named. DOM-free.
 */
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
}

export const TEAMS: Record<TeamId, Team> = {
  albion: { name: 'Albion', code: 'ALB', rank: 1, power: 1.03, grip: 1.03, base: '#e9e7e1', second: '#e5261d', accent: '#15161a', livery: 'chevron', engine: 12 },
  didcot: { name: 'Didcot', code: 'DID', rank: 2, power: 1.025, grip: 1.022, base: '#12307c', second: '#f2c312', accent: '#f2f0ea', livery: 'split', engine: 10 },
  rossa: { name: 'Corsa Rossa', code: 'ROS', rank: 3, power: 1.02, grip: 1.008, base: '#c8100f', second: '#c8100f', accent: '#101114', livery: 'plain', engine: 12 },
  verdant: { name: 'Verdant', code: 'VER', rank: 4, power: 1.0, grip: 1.008, base: '#f0c419', second: '#0f7f5c', accent: '#1c4fb0', livery: 'flash', engine: 8 },
  tyrone: { name: 'Tyrone', code: 'TYR', rank: 5, power: 0.99, grip: 1.0, base: '#f1efe9', second: '#16224e', accent: '#16224e', livery: 'band', engine: 10 },
  azur: { name: 'Écurie Azur', code: 'AZU', rank: 6, power: 0.985, grip: 0.99, base: '#1660c9', second: '#f1f0ec', accent: '#d9201c', livery: 'spear', engine: 10 },
  emerald: { name: 'Emerald', code: 'EME', rank: 7, power: 0.98, grip: 0.985, base: '#0b8a4b', second: '#1b4fbf', accent: '#f3f1e8', livery: 'flash', engine: 8 },
  faenza: { name: 'Faenza', code: 'FAE', rank: 8, power: 0.97, grip: 0.98, base: '#17181c', second: '#f3c21b', accent: '#f1efe8', livery: 'split', engine: 8 }
};

export const TEAM_IDS = (Object.keys(TEAMS) as TeamId[]).sort((a, b) => TEAMS[a].rank - TEAMS[b].rank);

export interface Driver {
  id: string;
  name: string;
  short: string;
  nation: string;
  number: number;
  /** 0 to 1. */
  skill: number;
  /** Shell and stripe of the helmet. */
  helmet: [string, string];
}

/** In team order, two to a team; the player takes the second seat of one of them. */
/** The names are nobody's: the game is public, so none may be a real driver's or read as one. An id only ties a saved career together, and stays when a name changes. */
export const DRIVERS: readonly Driver[] = [
  { id: 'serra', name: 'Caio Valente', short: 'VAL', nation: 'BRA', number: 1, skill: 1, helmet: ['#f3cf1d', '#1b7f45'] },
  { id: 'hauser', name: 'Gernot Hauser', short: 'HAU', nation: 'AUT', number: 2, skill: 0.86, helmet: ['#16224e', '#f1efe9'] },
  { id: 'marsden', name: 'Colin Ashworth', short: 'ASH', nation: 'GBR', number: 5, skill: 0.96, helmet: ['#1d3d8f', '#d8262a'] },
  { id: 'patrone', name: 'Remo Baldini', short: 'BAL', nation: 'ITA', number: 6, skill: 0.85, helmet: ['#e9e7e1', '#1a56b8'] },
  { id: 'proulx', name: 'Luc Fontenay', short: 'FON', nation: 'FRA', number: 27, skill: 0.95, helmet: ['#eceae4', '#1a4fb5'] },
  { id: 'alessi', name: 'Théo Garance', short: 'GAR', nation: 'FRA', number: 28, skill: 0.88, helmet: ['#d7d5cf', '#c51618'] },
  { id: 'keller', name: 'Mats Keller', short: 'KEL', nation: 'GER', number: 19, skill: 0.93, helmet: ['#e8e6df', '#1755c0'] },
  { id: 'picard', name: 'Duda Paixão', short: 'PAI', nation: 'BRA', number: 20, skill: 0.87, helmet: ['#c61b1e', '#f1efe9'] },
  { id: 'naka', name: 'Sora Ishida', short: 'ISH', nation: 'JPN', number: 3, skill: 0.74, helmet: ['#f0eee8', '#d31f26'] },
  { id: 'moden', name: 'Stelio Grandi', short: 'GRA', nation: 'ITA', number: 4, skill: 0.78, helmet: ['#15161a', '#f0c419'] },
  { id: 'boutet', name: 'Joris Delvaux', short: 'DEL', nation: 'BEL', number: 25, skill: 0.8, helmet: ['#e64a19', '#15161a'] },
  { id: 'comte', name: 'Rémi Castagne', short: 'CAS', nation: 'FRA', number: 26, skill: 0.72, helmet: ['#2a6ad1', '#f1efe9'] },
  { id: 'cesari', name: 'Livio Tarantini', short: 'TAR', nation: 'ITA', number: 33, skill: 0.76, helmet: ['#f1efe9', '#0b8a4b'] },
  { id: 'gachon', name: 'Stijn Maes', short: 'MAE', nation: 'BEL', number: 32, skill: 0.73, helmet: ['#1c1d22', '#e5261d'] },
  { id: 'martin', name: 'Quim Soldevila', short: 'SOL', nation: 'ESP', number: 23, skill: 0.75, helmet: ['#c61b1e', '#f3c21b'] },
  { id: 'morbi', name: 'Renzo Lupini', short: 'LUP', nation: 'ITA', number: 24, skill: 0.7, helmet: ['#0e7c86', '#f1efe9'] }
];

export const PLAYER: Driver = {
  id: 'you', name: 'You', short: 'YOU', nation: 'CAT', number: 12, skill: 1, helmet: ['#f4d20f', '#c81e22']
};
