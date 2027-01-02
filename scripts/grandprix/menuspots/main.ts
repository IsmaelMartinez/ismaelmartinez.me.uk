/** Every screen of Super Paddock that has a way on, with much in it. The screens are the game's own; there is no game behind them. See `../menuspots.js`. */
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow-condensed/latin-900-italic.css';
import '../../../src/games/grandprix/ui.css';
import { SEASON } from '../../../src/games/grandprix/circuits';
import { fill } from '../../../src/games/grandprix/dom';
import { createJukebox } from '../../../src/games/grandprix/jukebox';
import { DEFAULTS } from '../../../src/games/grandprix/records';
import * as screens from '../../../src/games/grandprix/screens';
import { entriesOf, fightOf, newCareer, nextSeason, recordRound, rivalChoices, type Career } from '../../../src/games/grandprix/season';
import { TUNES } from '../../../src/games/grandprix/soundtrack';
import { STRINGS } from '../../../src/games/grandprix/strings';
import { DRIVERS, PLAYER, TEAMS } from '../../../src/games/grandprix/teams';

const go = (): void => {};
/** Four rounds in, with a win in the last of them. */
function career(rival: boolean, seed: number): { c: Career; rows: screens.Row[]; round: ReturnType<typeof recordRound>; was: ReturnType<typeof fightOf>; foe: string } {
  const c = newCareer();
  const run = (place: number): ReturnType<typeof recordRound> => {
    const order = entriesOf(c).map(e => e.driver.id).filter(id => id !== 'you');
    order.push(...order.splice(0, seed + c.round));
    order.splice(place - 1, 0, 'you');
    return recordRound(c, order);
  };
  for (const place of [9, 4, 2]) run(place);
  const foe = rivalChoices(c)[0];
  c.rival = foe;
  c.duel = 0;
  const was = fightOf(c);
  const round = run(1);
  const rows = c.results.at(-1)!.map((id, k) => ({ id, team: c.seats[id], value: k ? `+${(k * 3.7).toFixed(1)}${k < 6 ? `   +${6 - k}` : ''}` : '4:33.681   +10' }));
  if (!rival) c.rival = null;
  return { c, rows, round, was, foe };
}

/** A season so far, with the player home in those places. */
function after(places: number[], c = newCareer()): Career {
  for (const place of places) {
    const order = entriesOf(c).map(e => e.driver.id).filter(id => id !== 'you');
    order.push(...order.splice(0, 2 + c.round));
    order.splice(place - 1, 0, 'you');
    recordRound(c, order);
  }
  return c;
}
/** In the best car, whose rivals are the nearest in the table. */
function best(places: number[]): Career {
  const c = newCareer();
  const other = Object.keys(c.seats).find(id => TEAMS[c.seats[id]].rank === 1)!;
  [c.seats.you, c.seats[other]] = [c.seats[other], c.seats.you];
  return after(places, c);
}

const PAGES: Record<string, (T: (typeof STRINGS)['en']) => HTMLElement> = {
  title: T => screens.title(T, career(true, 2).c, 'rookie', { won: 12, medals: 11 }, { season: go, fresh: go, single: go, trial: go, drill: go, options: go, how: go }, '/en/fun'),
  first: T => screens.title(T, null, 'rookie', { won: 0, medals: 0 }, { season: go, fresh: go, single: go, trial: go, drill: go, options: go, how: go }, '/en/fun'),
  name: T => hub(T, career(false, 2).c),
  duel: T => hub(T, career(true, 2).c),
  best: T => hub(T, best([1, 2, 1, 4])),
  last: T => {
    const c = best(SEASON.slice(1).map((_, k) => 1 + (k % 3)));
    c.rival = rivalChoices(c)[0];
    return hub(T, c);
  },
  none: T => hub(T, after([12, 14, 9])),
  second: T => hub(T, nextSeason(after(SEASON.map((_, k) => 1 + (k % 4))))),
  single: T => circuits(T, true), trial: T => circuits(T, false),
  // Over a grey ground in place of the car, since there is no game behind it.
  cars: T => showroom(T, 'faenza', false), look: T => showroom(T, 'rossa', true),
  // How the next car up is come by, with the last race of a duel to go, and from close by with the longest name.
  way: T => showroom(T, 'faenza', true, 'emerald', false, 1), far: T => showroom(T, 'faenza', true, 'azur', true),
  // The longest name, beside the other's figures and from close by.
  azur: T => showroom(T, 'faenza', false, 'azur'), near: T => showroom(T, 'faenza', false, 'azur', true),
  grid: T => screens.grid(T, 'mexico', career(true, 2).rows, career(true, 2).foe, 0.4, go, go, 'Lap 1 or 2'),
  round: T => {
    const { c, rows, round, was, foe } = career(true, 2);
    return screens.results(T, 'interlagos', rows, foe, round, c, [screens.button(T.toMenu, go, 'back'), [screens.button(T.seasonPage, go)], screens.button(fill(T.nextAt, { name: 'Magny-Cours' }), go, 'main', screens.stakeNote(T, c))],
      { level: 'rookie', stops: [[T.yourStop, '3.92 s \u00b7 P2'], [T.visit, '21.10 s']], was, offer: { to: 'pro', go } });
  },
  // The same after a bad day, with a longer name and an offer the other way.
  poor: T => {
    const { c, rows, round, was, foe } = career(true, 2);
    const order = [...rows.slice(1, 14), rows[0], ...rows.slice(14)];
    return screens.results(T, 'silverstone', order, foe, { ...round, duel: 'lost', score: -1 } as typeof round, c, [screens.button(T.toMenu, go, 'back'), [screens.button(T.seasonPage, go)], screens.button(fill(T.nextAt, { name: 'Magny-Cours' }), go, 'main', screens.stakeNote(T, c))],
      { level: 'pro', stops: [[T.yourStop, '3.92 s']], was, offer: { to: 'rookie', go }, short: { s: 9.8, name: 'Ashworth' }, better: 12.3, notes: [T.wornNote] });
  },
  result: T => screens.results(T, 'interlagos', (([a, b, ...rest]) => [b, a, ...rest])(career(true, 2).rows), null, null, null, [screens.button(T.toMenu, go, 'back'), [screens.button(T.toCircuits, go)], screens.button(fill(T.nextAt, { name: 'Magny-Cours' }), go, 'main')],
    { level: 'pro', stops: [[T.yourStop, '3.92 s \u00b7 P2']], short: { s: 0.4, name: 'Fontenay' }, better: 1.8, notes: [fill(T.wonOf, { n: 12, of: 16 })] }),
  // After a race in the rain that threw somebody off the road, asked once.
  rain: T => {
    const { c, rows, round, was, foe } = career(true, 2);
    return screens.results(T, 'silverstone', [...rows.slice(1, 14), rows[0], ...rows.slice(14)], foe, { ...round, duel: 'lost', score: -1 } as typeof round, c, [screens.button(T.toMenu, go, 'back'), [screens.button(T.seasonPage, go)], screens.button(fill(T.nextAt, { name: 'Magny-Cours' }), go, 'main', screens.stakeNote(T, c))],
      { level: 'pro', stops: [[T.yourStop, '3.92 s']], was, rain: go });
  },
  end: T => screens.seasonEnd(T, career(true, 2).c, 'rookie', go, go),
  // A year without a win, with duels and a better car at the end of it.
  climb: T => {
    const { c } = career(true, 2);
    c.wins = {};
    c.results.forEach(order => order.splice(0, 1, order[5]));
    return screens.seasonEnd(T, { ...c, settled: [3, 1], began: 'faenza', seats: { ...c.seats, you: 'rossa' } }, 'pro', go, go);
  },
  how: T => screens.howTo(T, 'touch', go, { label: T.carryOn, go, drill: go }),
  keys: T => screens.howTo(T, 'keys', go, { label: T.carryOn, go, drill: go }), pad: T => screens.howTo(T, 'pad', go),
  // The cards over the scenes that end a race, with the longest names there are.
  podium: T => screens.podiumCard({ ...T, you: 'Mmmmmmmmmmmmmmmm' }, 'interlagos', [PLAYER, ...longest].map((d, k) => ({ id: d.id, team: k ? (k === 1 ? 'verdant' : 'emerald') : 'faenza' })), 'touch'),
  seat: T => screens.seatCard(T, 'faenza', 'verdant', 'keys'), crown: T => screens.titleCard(T, career(true, 2).c, 'pad'),
  pause: T => screens.pause(T, '', true, go, go, go, go, go),
  photo: T => screens.photo(T, 40, [12, 70], { lens: go, save: go, back: go }).el,
  held: T => screens.options(T, { ...DEFAULTS }, go, go, go),
  options: T => screens.options(T, { ...DEFAULTS }, go, go, undefined, go),
  // Who is driving, by the longest name there is room for.
  who: T => screens.who({ ...T, you: 'Mmmmmmmmmmmmmmmm' }, { ...DEFAULTS, name: 'Mmmmmmmmmmmmmmmm' }, 'en', go, go),
  named: T => hub({ ...T, you: 'Mmmmmmmmmmmmmmmm' }, career(true, 2).c),
  rows: T => screens.grid({ ...T, you: 'Mmmmmmmmmmmmmmmm' }, 'mexico', career(true, 2).rows, career(true, 2).foe, 0.4, go, go, 'Lap 1 or 2'),
  // After a go at the pit stop, with the most it can say; and screens for when something has gone wrong.
  drill: T => screens.drilled(T, 'magnycours', { visit: { time: 21.44, parts: [8.21, 4.12, 9.11], plain: true, marks: { line: 'good', box: 'good', away: 'fair', exit: 'bad' }, cost: { line: 0.12, box: 0.08, way: 0.4 } } as never, had: 22.05, parts: [8.4, 4.02, 9.3] as never, times: { gold: 20.9, silver: 21.9, bronze: 23.4 }, flawless: 20.4, medal: 'silver', won: 'silver' }, go, go, go),
  lost: T => screens.lost(T, go, go), unfetched: T => screens.unfetched(T, go, '/en/fun'),
  ask: T => screens.ask(fill(T.replaceSave, { n: 12 }), T.yesNew, T.keep, go, go)
};
const hub = (T: (typeof STRINGS)['en'], c: Career): HTMLElement => screens.hub(T, c, 82.4, { ...DEFAULTS }, () => false, { named: rivalChoices(c)[0], rival: go, change: go, qualify: go, race: go, drill: go, cars: go, who: go, back: go });
const circuits = (T: (typeof STRINGS)['en'], race: boolean): HTMLElement => screens.circuits(T, race ? T.single : T.trial, {
  best: Object.fromEntries(SEASON.map(id => [id, 83.2])), stops: { magnycours: 4.02 }, finish: { magnycours: 1, monza: 3, spa: 8 }, places: { magnycours: { rookie: 1, pro: 2 }, monza: { rookie: 3, pro: 9 }, spa: { pro: 8 } }, won: {}, wet: () => true, times: null,
  ...(race ? { race: { set: { ...DEFAULTS }, change: go, drill: go, who: go }, car: { team: 'rossa', go } } : {})
}, 'magnycours', go, go, go);

/** The two with the most letters to their names. */
const longest = [...DRIVERS].sort((a, b) => b.name.length - a.name.length).slice(0, 2);
const showroom = (T: (typeof STRINGS)['en'], team: 'faenza' | 'rossa', look: boolean, on: 'faenza' | 'rossa' | 'azur' | 'emerald' = team, near = false, duel = 0): HTMLElement => {
  const c = { ...newCareer(), duel };
  c.seats[PLAYER.id] = team;
  if (duel) c.rival = rivalChoices(c)[0];
  const s = screens.showroom(T, team, { pick: go, look: go, hear: go, step: go, take: look ? null : go, why: t => screens.wayTo(T, c, null, t), back: go, crew: t => entriesOf(newCareer()).filter(e => e.team === t).map(e => e.driver) });
  s.set(on);
  s.live(true);
  if (near) s.near('nose');
  return s.el;
};

Object.assign(window, {
  pages: Object.keys(PAGES),
  show(name: string, lang: keyof typeof STRINGS) {
    const el = PAGES[name](STRINGS[lang]);
    // As the game puts its tools into the corner a screen leaves for them.
    const corner = el.querySelector('.gp-corner');
    const tools = document.createElement('div');
    tools.className = 'gp-tools';
    for (let k = 0; k < 3; k++) tools.append(document.createElement('button'));
    corner?.append(tools);
    // And the music where a screen leaves room for it, with the longest name there is.
    const tune = Object.values(TUNES).flat().reduce((a, b) => (b.title.length > a.title.length ? b : a));
    el.querySelector('.gp-music')?.append(createJukebox(STRINGS[lang], { music: { now: () => tune, skip: go }, on: () => true, flip: go }).el);
    document.getElementById('page')!.replaceChildren(el);
  }
});
