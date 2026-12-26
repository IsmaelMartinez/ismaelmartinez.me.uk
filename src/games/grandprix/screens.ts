/** The screens between the driving. Each is a function from what it shows to an element; the flow lives in `game.ts`. */
import { h, circuitMap, fill, lapTime, type Child } from './dom';
import { CIRCUITS, SEASON, type CircuitId } from './circuits';
import { TEAMS, TEAM_IDS, PLAYER, type TeamId } from './teams';
import { circuitOf, driverById, rivalChoices, standings, type Career, type RoundResult } from './season';
import { CIRCUIT_DATA } from './circuits.data';
import type { Medal } from './medals';
import type { Settings } from './records';
import { MUSIC_CREDIT } from './soundtrack';
import type { Strings } from './strings';

type Go = () => void;

export const button = (label: string, go: Go, cls = '', note = ''): HTMLButtonElement =>
  h('button', { type: 'button', class: `gp-btn ${cls}`, onclick: go }, label, note ? h('small', {}, note) : null);

const screen = (cls: string, ...kids: Child[]): HTMLElement => h('section', { class: `gp-screen ${cls}` }, kids);
const chip = (team: TeamId): HTMLElement => h('span', { class: 'gp-chip', style: `background:linear-gradient(90deg, ${TEAMS[team].base} 60%, ${TEAMS[team].second} 60%)` });

export interface Row {
  id: string;
  team: TeamId;
  value: string;
}
export function table(T: Strings, rows: Row[], rival: string | null): HTMLElement {
  return h('table', { class: 'gp-table' }, h('tbody', {}, rows.map((r, k) =>
    h('tr', { class: r.id === PLAYER.id ? 'me' : r.id === rival ? 'foe' : '' },
      h('td', {}, String(k + 1)), h('td', {}, chip(r.team), r.id === PLAYER.id ? T.you : driverById(r.id).name), h('td', {}, r.value)))));
}

export function loading(title: string): { el: HTMLElement; set(f: number): void } {
  const bar = h('i');
  return { el: screen('gp-load', h('h2', {}, title), h('div', { class: 'gp-bar' }, bar)), set: f => (bar.style.width = `${Math.round(f * 100)}%`) };
}

/** A circuit that could not be fetched: another go, or the way out. */
export function lost(T: Strings, retry: Go | null, quit: Go): HTMLElement {
  return screen('gp-solid', h('div', { class: 'gp-panel', style: 'max-width:620px', role: 'alert' }, h('h2', { style: 'font-size:40px' }, T.loadFailed), retry ? button(T.tryAgain, retry, 'main') : null, button(T.toMenu, quit, retry ? '' : 'main')));
}

export interface Actions {
  season: Go;
  fresh: Go;
  single: Go;
  trial: Go;
  options: Go;
  how: Go;
}
export function title(T: Strings, career: Career | null, a: Actions): HTMLElement {
  return screen('gp-title gp-shade',
    h('div', {}, h('h1', { class: 'gp-logo' }, h('span', {}, 'Super'), h('span', {}, 'Paddock')), h('p', { class: 'gp-sub' }, T.tagline)),
    h('nav', { class: 'gp-menu' },
      career ? button(T.carryOn, a.season, 'main', `${career.round + 1}/${SEASON.length}`) : null,
      button(T.newSeason, a.fresh, career ? '' : 'main'),
      button(T.single, a.single), button(T.trial, a.trial), button(T.options, a.options), button(T.how, a.how)));
}

export function ask(text: string, yes: string, no: string, onYes: Go, onNo: Go): HTMLElement {
  return screen('gp-solid', h('div', { class: 'gp-panel', style: 'max-width:620px' }, h('h2', { style: 'font-size:40px' }, text), button(no, onNo, 'main'), button(yes, onYes)));
}

const head = (big: string, small = '', right: Child = null): HTMLElement => h('header', { class: 'gp-head' }, h('div', {}, h('h2', {}, big), small ? h('p', {}, small) : null), right);

export const trackLength = (id: CircuitId): number => {
  const p = CIRCUIT_DATA[id].nodes.split(' ').map(n => n.split(',').map(v => Number(v) / 10));
  return p.reduce((sum, a, k) => sum + Math.hypot(a[0] - p[(k + 1) % p.length][0], a[1] - p[(k + 1) % p.length][1]), 0);
};

const facts = (list: [string, string][]): HTMLElement => h('dl', { class: 'gp-facts' }, list.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));

export interface HubActions {
  rival(id: string | null): void;
  /** A setting on the page was changed. */
  change: Go;
  qualify: Go;
  skip: Go;
  back: Go;
}
export function hub(T: Strings, c: Career, best: number | undefined, set: Settings, wet: () => boolean, a: HubActions): HTMLElement {
  const id = circuitOf(c);
  const def = CIRCUITS[id];
  const mine = c.seats[PLAYER.id];
  const table_ = standings(c).map(s => ({ id: s.id, team: s.team, value: String(s.points) }));
  const at = table_.findIndex(r => r.id === PLAYER.id);
  const from = Math.max(0, Math.min(at - 3, table_.length - 8));
  const cards: HTMLElement[] = [];
  for (const id of rivalChoices(c)) {
    const team = c.seats[id];
    const card = h('button', { type: 'button', class: 'gp-card', 'aria-pressed': 'false' }, h('strong', {}, chip(team), driverById(id).name), h('span', {}, TEAMS[team].name));
    card.addEventListener('click', () => {
      const on = !card.classList.contains('on');
      cards.forEach(o => (o.classList.remove('on'), o.setAttribute('aria-pressed', 'false')));
      card.classList.toggle('on', on);
      card.setAttribute('aria-pressed', String(on));
      a.rival(on ? id : null);
    });
    cards.push(card);
  }
  const duel = c.rival
    ? h('div', { class: 'gp-col' }, h('p', { class: 'gp-news' }, fill(T.rivalNow, { name: driverById(c.rival).name, team: TEAMS[c.seats[c.rival]].name }), ' · ',
        c.duel ? fill(c.duel > 0 ? T.duelUp : T.duelDown, { n: Math.abs(c.duel) }) : T.duelLevel))
    : h('div', { class: 'gp-col' }, h('h3', {}, T.rivalPick), h('p', { style: 'margin:0' }, T.rivalWhy), h('div', { class: 'gp-rivals' }, cards));
  const rows = table(T, table_, c.rival);
  rows.querySelectorAll('tr').forEach((r, k) => (r.hidden = k < from || k >= from + 8));
  const news = h('div');
  const tell = (): void => news.replaceChildren(facts([[T.length, `${(trackLength(id) / 1000).toFixed(2)} km`], [T.laps, String(set.laps)], [T.weather, wet() ? T.wet : T.dry], [T.yourBest, best ? lapTime(best) : '–']]));
  tell();
  return screen('gp-solid', h('div', { class: 'gp-panel' },
    head(def.name, fill(T.round, { n: c.round + 1, of: SEASON.length }), h('p', {}, chip(mine), TEAMS[mine].name)),
    h('div', { class: 'gp-cols' },
      h('div', { class: 'gp-col' }, circuitMap(id, 'gp-map'),
        news, raceOptions(T, set, () => {
          a.change();
          tell();
        })),
      h('div', { class: 'gp-col' }, duel, h('h3', {}, T.standings), rows)),
    h('div', { class: 'gp-row' }, button(T.qualify, a.qualify, 'main'), button(T.skip, a.skip), button(T.back, a.back))));
}

export function grid(T: Strings, id: CircuitId, rows: Row[], rival: string | null, go: Go): HTMLElement {
  const n = rows.findIndex(r => r.id === PLAYER.id) + 1;
  const half = Math.ceil(rows.length / 2);
  const right = table(T, rows, rival);
  const left = table(T, rows, rival);
  left.querySelectorAll('tr').forEach((r, k) => (r.hidden = k >= half));
  right.querySelectorAll('tr').forEach((r, k) => (r.hidden = k < half));
  return screen('gp-solid', h('div', { class: 'gp-panel' }, head(fill(T.gridPos, { n }), `${CIRCUITS[id].name} · ${T.grid}`), h('div', { class: 'gp-cols' }, left, right), h('div', { class: 'gp-row' }, button(T.toGrid, go, 'main'))));
}

export function results(T: Strings, id: CircuitId, rows: Row[], rival: string | null, round: RoundResult | null, buttons: HTMLElement[]): HTMLElement {
  const n = rows.findIndex(r => r.id === PLAYER.id) + 1;
  const news: HTMLElement[] = [];
  if (round?.duel && rival) news.push(h('p', { class: `gp-news ${round.seat ? 'calm' : ''}` }, fill(round.duel === 'won' ? T.duelWon : T.duelLost, { name: driverById(rival).name })));
  if (round?.seat) news.push(h('p', { class: 'gp-news' }, fill(round.seat.up ? T.seatUp : T.seatDown, { team: TEAMS[round.seat.to].name })));
  const half = Math.ceil(rows.length / 2);
  const parts = [table(T, rows, rival), table(T, rows, rival)];
  parts.forEach((p, q) => p.querySelectorAll('tr').forEach((r, k) => (r.hidden = q ? k < half : k >= half)));
  return screen('gp-solid', h('div', { class: 'gp-panel' },
    head(n === 1 ? T.won : n <= 3 ? T.podium : fill(T.finished, { n }), `${CIRCUITS[id].name} · ${T.result}`), news, h('div', { class: 'gp-cols' }, parts), h('div', { class: 'gp-row' }, buttons)));
}

export function seasonEnd(T: Strings, c: Career, next: Go, back: Go): HTMLElement {
  const rows = standings(c).map(s => ({ id: s.id, team: s.team, value: String(s.points) }));
  const n = rows.findIndex(r => r.id === PLAYER.id) + 1;
  const parts = [table(T, rows, null), table(T, rows, null)];
  parts.forEach((p, q) => p.querySelectorAll('tr').forEach((r, k) => (r.hidden = q ? k < 8 : k >= 8)));
  return screen('gp-solid', h('div', { class: 'gp-panel' }, head(n === 1 ? T.champion : fill(T.seasonDone, { n }), T.standings, h('p', {}, `${T.titles} ${c.titles + (n === 1 ? 1 : 0)}`)),
    h('div', { class: 'gp-cols' }, parts), h('div', { class: 'gp-row' }, button(T.nextYear, next, 'main'), button(T.toMenu, back))));
}

export function circuits(T: Strings, best: Partial<Record<CircuitId, number>>, won: Partial<Record<CircuitId, Medal>>, cars: { chosen: TeamId; pick(t: TeamId): void } | null, go: (id: CircuitId) => void, back: Go, extras: HTMLElement | null = null): HTMLElement {
  const names: Record<Medal, string> = { gold: T.medalGold, silver: T.medalSilver, bronze: T.medalBronze };
  const teams: HTMLElement[] = cars ? TEAM_IDS.map(id => {
    const b = h('button', { type: 'button', class: `gp-card ${id === cars.chosen ? 'on' : ''}`, 'aria-pressed': String(id === cars.chosen) }, h('strong', {}, chip(id), TEAMS[id].name));
    b.addEventListener('click', () => {
      teams.forEach(o => (o.classList.toggle('on', o === b), o.setAttribute('aria-pressed', String(o === b))));
      cars.pick(id);
    });
    return b;
  }) : [];
  return screen('gp-solid', h('div', { class: 'gp-panel' },
    head(cars ? T.single : T.trial, T.pickCircuit, button(T.back, back)),
    cars ? h('div', { class: 'gp-rivals' }, teams) : null, extras,
    h('div', { class: 'gp-circuits' }, SEASON.map(id => h('button', { type: 'button', class: 'gp-card', onclick: () => go(id) },
      circuitMap(id, ''), h('strong', {}, CIRCUITS[id].name),
      h('span', {}, best[id] ? lapTime(best[id]) : CIRCUITS[id].country, won[id] ? h('span', { class: `gp-medal ${won[id]}`, style: 'float:right' }, names[won[id]]) : null))))));
}

type Stepper = <K extends keyof Settings>(label: string, key: K, of: [Settings[K], string][]) => HTMLElement;
/** Buttons that step a setting through its values. */
const rowOf = (s: Settings, change: () => void): Stepper => (label, key, of) => {
  const value = h('small', { style: 'opacity:1' });
  const show = (): void => void (value.textContent = of.find(o => o[0] === s[key])?.[1] ?? '');
  show();
  return h('button', { type: 'button', class: 'gp-btn', onclick: () => {
    s[key] = of[(of.findIndex(o => o[0] === s[key]) + 1) % of.length][0];
    show();
    change();
  } }, label, value);
};
const skies = (T: Strings): [Settings['weather'], string][] => [['auto', T.weatherAuto], ['dry', T.weatherDry], ['wet', T.weatherWet]];

const tolls = (T: Strings): [Settings['toll'], string][] => [['none', T.off], ['tyres', T.tollTyres], ['damage', T.tollDamage]];

/** The choices that change a race the most, offered where the race is chosen. */
export function raceOptions(T: Strings, s: Settings, change: () => void): HTMLElement {
  const row = rowOf(s, change);
  return h('div', { class: 'gp-extras' }, row(T.weather, 'weather', skies(T)), row(T.toll, 'toll', tolls(T)), row(T.raceLaps, 'laps', [3, 5, 10].map(n => [n, fill(T.lapsN, { n })])));
}

export function options(T: Strings, s: Settings, change: () => void, back: Go): HTMLElement {
  const row = rowOf(s, change);
  const flag: [boolean, string][] = [[true, T.on], [false, T.off]];
  return screen('gp-solid', h('div', { class: 'gp-panel', style: 'max-width:640px' }, head(T.options, T.difficultyNote),
    h('div', { class: 'gp-col', style: 'gap:6px' },
      row(T.difficulty, 'difficulty', [['rookie', T.rookie], ['pro', T.pro], ['ace', T.ace]]),
      row(T.raceLaps, 'laps', [3, 5, 10].map(n => [n, fill(T.lapsN, { n })])),
      row(T.line, 'line', flag), row(T.autoBrake, 'autoBrake', flag),
      row(T.weather, 'weather', skies(T)), row(T.toll, 'toll', tolls(T)), row(T.steady, 'steady', flag),
      row(T.rear, 'rear', flag), row(T.shine, 'shine', flag), row(T.autoGas, 'autoGas', flag),
      row(T.gears, 'manual', [[false, T.auto], [true, T.manual]]),
      row(T.view, 'view', [['chase', T.chase], ['low', T.lowView], ['pod', T.pod], ['cockpit', T.cockpit]]),
      row(T.quality, 'quality', [['low', T.low], ['medium', T.medium], ['high', T.high]]),
      button(T.back, back, 'main'))));
}

export function howTo(T: Strings, back: Go): HTMLElement {
  const keys: [string, string][] = [
    [`← → ${T.orWord} A D`, T.kSteer], [`↑ ${T.orWord} W`, T.kGas], [`↓ ${T.orWord} S`, T.kBrake], [`${T.space} ${T.orWord} Shift`, T.kBoost], ['T', T.kPit], ['Q E', T.kGears], ['C', T.kView], ['B', T.kBehind], ['R', T.kReset], ['Esc', T.kPause]
  ];
  return screen('gp-solid', h('div', { class: 'gp-panel', style: 'max-width:640px' }, head(T.how), h('dl', { class: 'gp-keys' }, keys.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    h('p', { style: 'font-size:13px;opacity:.6' }, T.mapCredit),
    h('p', { style: 'font-size:13px;opacity:.6' }, `${T.musicCredit}: ${MUSIC_CREDIT.text}, `, h('a', { href: MUSIC_CREDIT.licence, target: '_blank', rel: 'noopener', style: 'color:inherit' }, 'CC BY 4.0'), `. ${T.musicCut}`),
    h('p', { class: 'gp-news calm' }, T.boostNote), h('p', { class: 'gp-news calm' }, T.slideNote), h('p', { class: 'gp-news calm' }, T.wetNote), h('p', { class: 'gp-news calm' }, fill(T.pitsNote, { key: 'T' })), h('p', { class: 'gp-news calm' }, T.damageNote), h('p', { style: 'margin:0' }, T.touchNote), h('p', { style: 'margin:0' }, T.padNote), button(T.back, back, 'main')));
}

export function pause(T: Strings, live: boolean, resume: Go, restart: Go, opts: Go, quit: Go): HTMLElement {
  return screen('gp-shade', h('div', { class: 'gp-panel' }, h('h2', { style: 'font-size:72px' }, T.paused),
    h('nav', { class: 'gp-menu' }, button(T.resume, resume, 'main'), live ? button(T.restart, restart) : null, button(T.options, opts), button(T.quit, quit))));
}
