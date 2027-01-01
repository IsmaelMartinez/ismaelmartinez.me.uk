/**
 * Who says what to things nobody needs to do. The keys are made from the names:
 * an item held out to somebody is `show.<who>.<item>`, and anything else gets
 * `show.<who>.any1` or `any2`, so that nobody answers with a shrug meant for a wall.
 */
import type { Item, Speaker } from './beats';
import type { Spot } from './places';

/** Whoever can answer for themselves. For the rest Paco says how it went. */
export const VOICE: Partial<Record<Spot, Speaker>> = {
  captain: 'captain', fisher: 'fisher', dolors: 'dolors', quim: 'quim', granny: 'granny', lawyer: 'lawyer', hamish: 'hamish', nuria: 'nuria', tower: 'tower', band: 'piper', gerald: 'gerald'
};

/** What each of them has an answer to, and how many answers they have to all the rest. */
export const SHOWN: Partial<Record<Spot, readonly [any: 0 | 1 | 2, ...items: Item[]]>> = {
  captain: [2, 'list', 'boot', 'towel', 'pound', 'sandwich', 'ticket', 'four'],
  fisher: [2, 'list', 'boot', 'four', 'case', 'oil', 'fishy', 'pancetta'],
  dolors: [2, 'list', 'receipt', 'empty', 'full', 'boot', 'oil', 'sandwich', 'pancetta'],
  quim: [2, 'list', 'sandwich', 'pound', 'pancetta'],
  granny: [2, 'list', 'tomato', 'oil', 'goodoil'],
  lawyer: [2, 'list', 'receipt', 'pound', 'ticket'],
  gerald: [2, 'button', 'receipt', 'boot', 'pound', 'list'],
  hamish: [2, 'towel', 'sandwich', 'full', 'empty', 'pancetta'],
  nuria: [2, 'goodoil', 'oil', 'list', 'tin'],
  tower: [1, 'bread', 'sandwich', 'empty'],
  band: [1, 'empty'],
  cat: [1, 'tin', 'fishy', 'four'],
  cow: [1],
  gull: [1, 'bread', 'tomato', 'oil'],
  donkey: [1, 'towel', 'list'],
  statue: [1],
  portrait: [1],
  bollard: [1, 'list'],
  phone: [1, 'pound'],
  fountain: [1, 'button', 'towel', 'pound'],
  sea: [1, 'towel', 'empty', 'full'],
  boots: [0, 'boot'],
  stall: [0, 'sandwich', 'bread'],
  sink: [1],
  fire: [1],
  camp: [1],
  hat: [1],
  castle: [1],
  ham: [0, 'bread', 'sandwich'],
  waiter: [2, 'button', 'receipt', 'tenner', 'thistle', 'bread', 'sandwich', 'halo', 'table', 'list', 'pancetta', 'ticket', 'boot'],
  hatch: [1], belts: [1], notice: [1], tables: [1], service: [1], roll: [1], teapot: [1], porthole: [1], heap: [1]
};

/** What there is to be said against things, and who will not take it lying down. */
export const MOANS: readonly Spot[] = [
  'phone', 'pipes', 'menu', 'stall', 'up', 'sink', 'band', 'hill', 'sea', 'empty', 'full', 'sign', 'ferry', 'towel', 'gull', 'crab', 'statue', 'banner', 'cat', 'church', 'hat', 'portrait',
  'light', 'door', 'shop', 'tomatoes', 'pots', 'booth', 'boots', 'poster', 'fire', 'eggs', 'bottles', 'wreck', 'chair', 'camp', 'path', 'fountain', 'thistle', 'castle', 'rules', 'ham', 'drawers', 'shelf', 'till', 'sofa', 'tally', 'calendar',
  'goat', 'bridge', 'burn', 'signpost', 'still', 'gate', 'flock', 'lane', 'hook', 'copper', 'rack', 'samples', 'book',
  'street', 'hams', 'counter', 'scales', 'urn', 'slate', 'block',
  'hatch', 'belts', 'notice', 'tables', 'service', 'roll', 'teapot', 'porthole', 'heap', 'waiter', 'case', 'slept'
];
export const MOANS_BACK: readonly Spot[] = ['captain', 'fisher', 'dolors', 'granny', 'hamish', 'nuria', 'quim', 'lawyer', 'tower', 'gerald'];

/** What there is something else to be said about, on a second look. */
export const AGAIN: readonly Spot[] = ['slept', 'crab', 'cat', 'stall', 'statue', 'church', 'ferry', 'wreck', 'castle', 'portrait', 'menu', 'bottles', 'donkey', 'shop', 'phone', 'fire', 'banner', 'father', 'signpost', 'book', 'rack', 'family', 'telescope', 'gate', 'hams', 'urn', 'notice', 'tables', 'roll', 'teapot', 'porthole', 'heap',
  'captain', 'fisher', 'dolors', 'quim', 'granny', 'lawyer', 'hamish', 'nuria', 'tower', 'gerald', 'light', 'boots', 'sign', 'drawers', 'till', 'pipes', 'shelf', 'eggs', 'gull', 'tomatoes',
  'prints', 'chair', 'trumpet', 'loaf', 'fountain', 'bollard', 'tally', 'poster', 'scales', 'ham', 'sink', 'counter', 'slate', 'belts',
  'path', 'thistle', 'towel', 'hat', 'sea', 'hill', 'cushion', 'booth', 'van', 'darts', 'band', 'calendar', 'sofa', 'shopdoor', 'bridge', 'burn', 'samples', 'patch', 'hook', 'chart', 'block', 'hatch', 'service', 'waiter', 'case', 'register'];
/** The same for whatever is not as he found it, by the name of the line: there is what has become of it, and then there is this as well. */
export const AGAIN_NOW = ['sun', 'rain', 'wind', 'fog', 'hatEmpty', 'captainLips', 'fisherSeven', 'gullRoof', 'nuriaTop', 'tower2', 'hillNear', 'bollardPlain', 'scalesAfter', 'streetAfter'] as const;
/** And something else again on a third, about whatever is met most. */
export const THRICE: readonly string[] = ['prints', 'chair', 'loaf', 'captain', 'fisher', 'dolors', 'quim', 'hamish', 'nuria', 'cat', 'fire', 'menu', 'statue', 'church', 'gull', 'chart', 'sun', 'fog'];
