/** The screens between the driving. Each is a function from what it shows to an element; the flow lives in `game.ts`. */
import { h, svg, circuitMap, delta, fill, isDark, lapTime, pips, type Child } from './dom';
import { CIRCUITS, SEASON, type CircuitId } from './circuits';
import { TEAMS, TEAM_IDS, PLAYER, type TeamId } from './teams';
import { canClimb, canDrop, circuitOf, DEFENCE, driverById, harder, honours, lifetime, rivalChoices, RIVAL_TARGET, standings, type Career, type RoundResult } from './season';
import { CIRCUIT_DATA } from './circuits.data';
import { MEDALS, type Medal } from './medals';
import { markChips } from './hud';
import type { Settings } from './records';
import { pitWindow } from './stops';
import { ENGINE_CREDIT } from './engines';
import { MUSIC_CREDIT } from './soundtrack';
import noticesUrl from './NOTICES.txt?url';
import type { Difficulty, Visit } from './race';
import type { Strings } from './strings';

type Go = () => void;

export const button = (label: string, go: Go, cls = '', note = ''): HTMLButtonElement =>
  h('button', { type: 'button', class: `gp-btn ${cls}`, onclick: go }, label, note ? h('small', {}, note) : null);

const screen = (cls: string, ...kids: Child[]): HTMLElement => h('section', { class: `gp-screen ${cls}` }, kids);
const chip = (team: TeamId): HTMLElement => h('span', { class: 'gp-chip', style: `background:linear-gradient(90deg, ${TEAMS[team].base} 60%, ${TEAMS[team].second} 60%)` });

/** Where the sound and full-screen buttons go on a screen that carries them. */
const corner = (): HTMLElement => h('div', { class: 'gp-corner' });
/** The way on, always in sight however long the screen is. */
const foot = (...kids: (Child | Child[])[]): HTMLElement => h('div', { class: 'gp-row' }, ...kids);

export interface Row {
  id: string;
  team: TeamId;
  value: string;
}
export function table(T: Strings, rows: Row[], rival: string | null): HTMLElement {
  const at = rows.findIndex(r => r.id === PLAYER.id);
  // On a short screen only those round the player are kept: two either side, or the first five.
  const from = Math.max(0, Math.min(at - 2, rows.length - 5));
  return h('table', { class: 'gp-table' }, h('tbody', {}, rows.map((r, k) =>
    h('tr', { class: `${r.id === PLAYER.id ? 'me' : r.id === rival ? 'foe' : ''} ${k < from || k >= from + 5 ? 'far' : ''}` },
      h('td', {}, String(k + 1)), h('td', {}, chip(r.team), r.id === PLAYER.id ? T.you : driverById(r.id).name), h('td', {}, r.value)))));
}

/**
 * A whole field in two columns. On a phone on its side they are the first five and the five round the player,
 * or the next five when the player is already among the first, so that neither column stands half empty.
 */
export function field(T: Strings, rows: Row[], rival: string | null): HTMLElement {
  const at = rows.findIndex(r => r.id === PLAYER.id);
  const half = Math.ceil(rows.length / 2);
  const second = Math.max(5, Math.min(at - 2, rows.length - 5));
  const part = (from: number, to: number): HTMLElement => {
    const t = table(T, rows, rival);
    t.querySelectorAll('tr').forEach((r, k) => {
      r.classList.remove('far');
      r.hidden = k < from || k >= to;
    });
    return t;
  };
  return h('div', {}, h('div', { class: 'gp-cols gp-full' }, part(0, half), part(half, rows.length)), h('div', { class: 'gp-cols gp-brisk' }, part(0, 5), part(second, second + 5)));
}

/** `creep` leaves the bar to itself: how long the rest takes nobody knows, but that something is being done has to show. */
export function loading(title: string): { el: HTMLElement; set(f: number): void; creep(): void } {
  const bar = h('i');
  return { el: screen('gp-load', h('h2', {}, title), h('div', { class: 'gp-bar' }, bar)), set: f => (bar.style.width = `${Math.round(f * 100)}%`), creep: () => bar.classList.add('creep') };
}

/** A circuit that could not be fetched: another go, or the way out. */
export function lost(T: Strings, retry: Go | null, quit: Go): HTMLElement {
  return screen('gp-solid', h('div', { class: 'gp-panel', style: 'max-width:620px', role: 'alert' }, h('h2', { style: 'font-size:40px' }, T.loadFailed), retry ? button(T.tryAgain, retry, 'main') : null, button(T.toMenu, quit, retry ? 'back' : 'main back')));
}

export interface Actions {
  season: Go;
  fresh: Go;
  single: Go;
  trial: Go;
  drill: Go;
  options: Go;
  how: Go;
}
/** The game itself could not be fetched. */
export function unfetched(T: Strings, retry: Go, arcade?: string): HTMLElement {
  return screen('gp-solid', h('div', { class: 'gp-panel', style: 'max-width:620px', role: 'alert' }, h('h2', { style: 'font-size:40px' }, T.gameFailed), button(T.tryAgain, retry, 'main'), wayOut(T, arcade)));
}

/** The way back to the site the game stands on, when it stands on one. */
export const wayOut = (T: Strings, href?: string): HTMLElement | null => (href ? h('a', { class: 'gp-out', href }, `← ${T.arcade}`) : null);

export function title(T: Strings, career: Career | null, a: Actions, arcade?: string): HTMLElement {
  return screen('gp-title gp-shade', corner(),
    h('div', {}, h('h1', { class: 'gp-logo' }, h('span', {}, 'Super'), h('span', {}, 'Paddock')), h('p', { class: 'gp-sub' }, T.tagline), wayOut(T, arcade)),
    h('nav', { class: 'gp-menu' },
      career ? button(T.carryOn, a.season, 'main', `${Math.min(career.round + 1, SEASON.length)}/${SEASON.length}`) : null,
      button(T.newSeason, a.fresh, career ? '' : 'main'),
      button(T.single, a.single), button(T.trial, a.trial), button(T.drill, a.drill), button(T.options, a.options), button(T.how, a.how)));
}

export function ask(text: string, yes: string, no: string, onYes: Go, onNo: Go): HTMLElement {
  return screen('gp-solid', h('div', { class: 'gp-panel', style: 'max-width:620px' }, h('h2', { style: 'font-size:40px' }, text), button(no, onNo, 'main back'), button(yes, onYes)));
}

const head = (big: string, small = '', right: Child = null): HTMLElement => h('header', { class: 'gp-head' }, h('div', {}, h('h2', {}, big), small ? h('p', {}, small) : null), right);

export const trackLength = (id: CircuitId): number => {
  const p = CIRCUIT_DATA[id].nodes.split(' ').map(n => n.split(',').map(v => Number(v) / 10));
  return p.reduce((sum, a, k) => sum + Math.hypot(a[0] - p[(k + 1) % p.length][0], a[1] - p[(k + 1) % p.length][1]), 0);
};

/** A figure and what it is; one with `least` is the first to go where there is no room for them all. */
type Fact = [string, string, 'least'?];
const facts = (list: Fact[]): HTMLElement => h('dl', { class: 'gp-facts' }, list.map(([k, v, least]) => h('div', least ? { class: least } : {}, h('dt', {}, k), h('dd', {}, v))));

/** That there are stops, for as long as nobody has gone out to a race that has them. */
export const stopNews = (T: Strings, set: Settings, drill?: Go): HTMLElement[] => (set.knowsStops ? [] : [h('p', { class: 'gp-ahead' }, T.newStops), ...(drill ? [button(T.drillFirst, drill)] : [])]);
/** The laps a stop is best made at the end of, or nothing when the race is not to have any. */
export function planOf(T: Strings, toll: Settings['toll'], laps: number): string {
  const open = toll === 'none' ? null : pitWindow(laps);
  return open ? fill(open[1] - open[0] > 1 ? T.lapsTo : T.lapsOr, { a: open[0], b: open[1] }) : '';
}

/** What the next round is worth to the duel. */
function stake(T: Strings, c: Career, rival: string, score: number): string {
  const name = driverById(rival).name;
  if (score === RIVAL_TARGET - 1 && canClimb(c)) return fill(T.duelMore, { name, team: TEAMS[c.seats[rival]].name });
  if (score === RIVAL_TARGET - 1) return fill(T.duelHoldMore, { name, n: DEFENCE });
  if (score === 1 - RIVAL_TARGET) return fill(canDrop(c) ? T.duelLess : T.duelLessLast, { name });
  return score ? '' : T.duelLevel;
}

export interface HubActions {
  rival(id: string | null): void;
  /** A setting on the page was changed. */
  change: Go;
  qualify: Go;
  skip: Go;
  /** A pit stop to practise before the first race that has one. */
  drill?: Go;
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
    ? h('div', { class: 'gp-duel' }, h('strong', {}, chip(c.seats[c.rival]), fill(T.rivalNow, { name: driverById(c.rival).name, team: TEAMS[c.seats[c.rival]].name })), pips(c.duel, RIVAL_TARGET), h('p', {}, stake(T, c, c.rival, c.duel)))
    : h('div', { class: 'gp-col' }, h('h3', {}, T.rivalPick), h('p', { style: 'margin:0' }, canClimb(c) ? (canDrop(c) ? T.rivalWhy : T.rivalWhyLast) : fill(T.rivalWhyTop, { n: DEFENCE })), h('div', { class: 'gp-rivals' }, cards));
  const rows = table(T, table_, c.rival);
  const all = lifetime(c);
  const record: [string, string][] = ([[T.titles, c.titles], [T.wins, all.wins], [T.podiums, all.podiums], [T.poles, all.poles], [T.defended, c.defended ?? 0]] as [string, number][]).filter(([, v]) => v).map(([k, v]) => [k, String(v)]);
  rows.querySelectorAll('tr').forEach((r, k) => (r.hidden = k < from || k >= from + 8));
  const news = h('div', { class: 'gp-col' });
  const tell = (): void => {
    const plan = planOf(T, set.seasonToll, set.laps);
    news.replaceChildren(facts([[T.length, `${(trackLength(id) / 1000).toFixed(2)} km`], [T.laps, String(set.laps)], ...(plan ? [[T.pitPlan, plan]] as [string, string][] : []), [T.weather, wet() ? T.wet : T.dry], ...(best ? [[T.yourBest, lapTime(best)]] as [string, string][] : [])]),
      ...(plan ? stopNews(T, set, a.drill) : []));
  };
  tell();
  // Nobody can say they were not told once they have gone out to race.
  const out = (go: Go): Go => () => {
    if (set.seasonToll !== 'none' && !set.knowsStops) {
      set.knowsStops = true;
      a.change();
    }
    go();
  };
  return screen('gp-solid', h('div', { class: 'gp-panel gp-hub' },
    head(def.name, fill(T.round, { n: c.round + 1, of: SEASON.length }), h('p', {}, chip(mine), TEAMS[mine].name)),
    h('div', { class: 'gp-cols' },
      h('div', { class: 'gp-col' }, circuitMap(id, 'gp-map'),
        news, raceOptions(T, set, () => {
          a.change();
          tell();
        }, 'seasonToll'), record.length ? h('div', { class: 'gp-record' }, h('h3', {}, T.careerRecord), facts(record)) : null),
      h('div', { class: 'gp-col' }, duel, h('h3', {}, T.standings), rows)),
    foot(button(T.qualify, out(a.qualify), 'main'), button(T.skip, out(a.skip)), button(T.back, a.back, 'back'))));
}

/** `clear` is how far ahead of the second car a pole was, in seconds, and `plan` the laps to stop on. */
export function grid(T: Strings, id: CircuitId, rows: Row[], rival: string | null, clear: number, go: Go, plan = ''): HTMLElement {
  const n = rows.findIndex(r => r.id === PLAYER.id) + 1;
  return screen('gp-side', h('div', { class: 'gp-panel' }, head(n === 1 ? T.pole : fill(T.gridPos, { n }), `${CIRCUITS[id].name} · ${T.grid}`, n === 1 ? h('p', { class: 'gp-big' }, delta(-clear)) : null), plan ? h('p', { class: 'gp-ahead' }, `${T.pitPlan}: ${plan.toLowerCase()}`) : null, field(T, rows, rival), foot(button(T.toGrid, go, 'main'))));
}

/** `c` is the career after the round. */
export function results(T: Strings, id: CircuitId, rows: Row[], rival: string | null, round: RoundResult | null, c: Career | null, buttons: HTMLElement[], stops: [string, string][] = [], said: { visit: Visit | null; notes: string[] } = { visit: null, notes: [] }): HTMLElement {
  const n = rows.findIndex(r => r.id === PLAYER.id) + 1;
  const news: HTMLElement[] = [];
  if (round?.duel && rival && c) {
    const name = driverById(rival).name;
    const { score, seat, settled } = round;
    const say = !settled ? stake(T, c, rival, score)
      : seat ? fill(seat.up ? T.seatUp : T.seatDown, { team: TEAMS[seat.to].name })
        : round.bonus ? fill(T.duelHeld, { n: round.bonus }) : fill(T.duelKept, { team: TEAMS[c.seats[PLAYER.id]].name });
    news.push(h('div', { class: `gp-duel ${round.duel}` }, h('strong', {}, fill(round.duel === 'won' ? T.duelWon : T.duelLost, { name })),
      pips(score, RIVAL_TARGET), h('p', {}, [score ? fill(score > 0 ? T.duelUp : T.duelDown, { n: Math.abs(score) }) : '', say].filter(Boolean).join('. '))));
  }
  return screen('gp-side', h('div', { class: 'gp-panel' },
    head(n === 1 ? T.won : n <= 3 ? T.podium : fill(T.finished, { n }), `${CIRCUITS[id].name} · ${T.result}`), news, field(T, rows, rival), stops.length ? h('div', { class: 'gp-stops' }, facts(stops), said.visit ? h('p', { class: 'gp-marks' }, markChips(T, said.visit)) : null) : null, said.notes.map(n => h('p', { class: 'gp-note' }, n)), foot(buttons)));
}

export interface Drilled {
  visit: Visit | null;
  /** The best there was before it. */
  had: number | null;
  /** The best there was of each part of it, whichever go it came from. */
  parts: Visit['parts'] | null;
  times: Record<Medal, number>;
  /** What it takes with nothing left to be done better. Only somebody with gold is told of it. */
  flawless: number;
  medal: Medal | null;
  /** The best medal there is by now. */
  won: Medal | null;
}
/** The medals in a row, each as wide as the time there is to it, and where on it this go came out. */
function ladder(names: Record<Medal, string>, last: [string, number] | null, times: Record<Medal, number>, time: number | null): HTMLElement {
  const steps: [string, string, number][] = [...[...MEDALS].reverse().map(([m]) => [m, names[m], times[m]] as [string, string, number]), ...(last ? [['flawless', ...last] as [string, string, number]] : [])];
  const n = time === null ? -1 : steps.filter(([, , at]) => time <= at).length - 1;
  const [from, to] = [steps[Math.max(0, n)][2], steps[n + 1]?.[2] ?? steps[n < 0 ? 0 : n][2] - 0.3];
  const at = time === null ? 0 : n < 0 ? 0 : n + Math.min(1, (from - time) / (from - to));
  return h('div', { class: 'gp-ladder' }, steps.map(([cls, name, t], k) => h('p', { class: `gp-medal ${cls} ${k <= n ? 'won' : ''}` }, h('span', {}, name), h('b', {}, t.toFixed(2)))),
    time === null ? null : h('i', { 'aria-hidden': 'true', style: `left:${((at / steps.length) * 100).toFixed(1)}%` }));
}
/** What came of one go at the pit stop. The way to another is the first thing on it, so that one key is enough. */
export function drilled(T: Strings, id: CircuitId, d: Drilled, again: Go, other: Go, back: Go): HTMLElement {
  const names: Record<Medal, string> = { gold: T.medalGold, silver: T.medalSilver, bronze: T.medalBronze };
  const { visit: v, had, times, medal, parts, flawless } = d;
  // One that is not kept is held against nothing, and is nobody's best.
  const best = v?.plain ? Math.min(v.time, had ?? Infinity) : had;
  // The next one up from this go, by how much it was missed.
  const next = v && [...MEDALS].reverse().find(([m]) => times[m] < v.time);
  const top = d.won === 'gold';
  const near = next ? [times[next[0]], names[next[0]]] as const : top && v && v.time > flawless + 0.004 ? [flawless, T.flawless] as const : null;
  const off = (q: number, k: number): HTMLElement | null => {
    const by = parts ? Math.round((q - parts[k]) * 100) / 100 : 0;
    return parts ? h('small', { class: by <= 0 ? 'up' : '' }, by < 0 ? `\u2212${(-by).toFixed(2)}` : by ? `+${by.toFixed(2)}` : '=') : null;
  };
  const sum = v?.plain && parts ? v.parts.reduce((a, q, k) => a + Math.min(q, parts[k]), 0) : null;
  const by = v?.plain && had !== null ? v.time - had : null;
  return screen('gp-side gp-drill', h('div', { class: 'gp-panel' },
    head(v ? `${v.time.toFixed(2)} s` : T.drillLost, `${CIRCUITS[id].name} \u00b7 ${T.drill}`, by === null ? null : h('p', { class: `gp-big ${by < 0 ? 'up' : ''}` }, `${by < 0 ? '\u2212' : '+'}${Math.abs(by).toFixed(2)}`)),
    v ? h('div', { class: 'gp-tally' }, v.plain && v.time <= flawless + 0.004 ? h('p', { class: 'gp-medal flawless won' }, T.flawless) : medal ? h('p', { class: `gp-medal ${medal} won` }, names[medal]) : null, h('div', { class: 'gp-marks' }, markChips(T, v))) : null,
    ladder(names, top ? [T.flawless, flawless] : null, times, v ? v.time : null),
    near ? h('p', { class: 'gp-ahead' }, fill(T.forMedal, { s: (v!.time - near[0]).toFixed(2), medal: near[1].toLowerCase() })) : null,
    v ? h('dl', { class: 'gp-parts' }, ([T.wayIn, T.crewDid, T.wayOut]).map((name, k) => h('div', {}, h('dt', {}, name), h('dd', {}, v.parts[k].toFixed(2), off(v.parts[k], k))))) : null,
    best !== null ? facts([[T.yourBest, `${best.toFixed(2)} s`], ...(sum !== null && sum < best - 0.004 ? [[T.bestParts, `${sum.toFixed(2)} s`]] as [string, string][] : [])]) : null,
    foot(button(T.again, again, 'main'), button(T.toCircuits, other), button(T.back, back, 'back'))));
}

/** `level` is what the season was raced at. */
export function seasonEnd(T: Strings, c: Career, level: Difficulty, next: Go, back: Go): HTMLElement {
  const rows = standings(c).map(s => ({ id: s.id, team: s.team, value: String(s.points) }));
  const n = rows.findIndex(r => r.id === PLAYER.id) + 1;
  const { wins, podiums, poles } = honours(c);
  const titles = c.titles + (n === 1 ? 1 : 0);
  return screen('gp-side', h('div', { class: 'gp-panel' }, head(n === 1 ? T.champion : fill(T.seasonDone, { n }), T.standings, titles ? h('p', {}, `${T.titles} ${titles}`) : null),
    facts([[T.wins, String(wins)], [T.podiums, String(podiums)], [T.poles, String(poles)]]),
    n === 1 ? h('p', { class: 'gp-ahead' }, level === 'ace' ? T.reignAce : fill(T.reign, { level: T[harder(level)] })) : null,
    field(T, rows, null), foot(button(T.nextYear, next, 'main'), button(T.toMenu, back, 'back'))));
}

// ---- the scenes between the race and its table ----

/** The words over a scene. It covers the picture, so a press anywhere goes on. */
const scene = (T: Strings, hands: Hands, cls: string, ...kids: Child[]): HTMLElement =>
  h('section', { class: `gp-screen gp-scene ${cls}` }, h('div', { class: 'gp-lower' }, kids), h('button', { type: 'button', class: 'gp-on' }, { touch: T.tap, pad: T.anyButton, keys: T.anyKey }[hands]));

/** The first three, in the order they stand on the steps. */
export function podiumCard(T: Strings, id: CircuitId, first: { id: string; team: TeamId }[], hands: Hands): HTMLElement {
  const n = first.findIndex(q => q.id === PLAYER.id) + 1;
  return scene(T, hands, 'gp-fete',
    h('div', { class: 'gp-call' }, h('h2', {}, n === 1 ? T.won : T.podium), h('p', {}, CIRCUITS[id].name)),
    h('ol', {}, [2, 1, 3].filter(k => first[k - 1]).map(k => {
      const q = first[k - 1];
      return h('li', { class: `p${k} ${q.id === PLAYER.id ? 'me' : ''}` }, h('b', {}, String(k)), h('span', {}, h('strong', {}, q.id === PLAYER.id ? T.you : driverById(q.id).name), h('small', {}, chip(q.team), TEAMS[q.team].name)));
    })));
}

/** How much of the scale a figure fills, so that the worst car still has something. */
const share = (v: number): number => Math.round(clamp01((v - 0.955) / 0.075) * 100);
const clamp01 = (v: number): number => Math.min(1, Math.max(0.08, v));

export function seatCard(T: Strings, from: TeamId, to: TeamId, hands: Hands): HTMLElement {
  const bar = (label: string, was: number, now: number): HTMLElement => h('div', { class: 'gp-was' }, h('span', {}, label), h('div', {}, h('i', { style: `width:${share(now)}%` }), h('b', { style: `width:${share(was)}%` })));
  return scene(T, hands, 'gp-seat', h('div', { class: 'gp-call' }, h('h2', {}, T.newSeat), h('p', {}, chip(from), TEAMS[from].name, ' \u2192 ', chip(to), h('strong', {}, TEAMS[to].name))),
    h('div', { class: 'gp-bars' }, bar(T.speed, TEAMS[from].power, TEAMS[to].power), bar(T.grip, TEAMS[from].grip, TEAMS[to].grip)));
}

const trophy = (): SVGElement => svg('svg', { viewBox: '0 0 64 72', class: 'gp-cup', 'aria-hidden': 'true' },
  svg('path', { d: 'M14 12H5c0 14 5 20 14 22M50 12h9c0 14-5 20-14 22', fill: 'none', stroke: '#c98f1c', 'stroke-width': 4 }),
  svg('path', { d: 'M12 6h40c0 24-6 36-16 39v9h-8v-9C18 42 12 30 12 6z', fill: '#f3c21b' }), svg('path', { d: 'M18 9h7c0 16 2 26 6 33-9-4-13-16-13-33z', fill: '#ffe9a0' }),
  svg('path', { d: 'M20 54h24l4 12H16z', fill: '#c98f1c' }));

export function titleCard(T: Strings, c: Career, hands: Hands): HTMLElement {
  const { wins, podiums, poles } = honours(c);
  return scene(T, hands, 'gp-crown', trophy(), h('div', { class: 'gp-call' }, h('h2', {}, T.champion), h('p', {}, `${T.titles} ${c.titles + 1}`)), facts([[T.wins, String(wins)], [T.podiums, String(podiums)], [T.poles, String(poles)]]));
}

/** A car from the side in its team's colours: enough to tell one from another. */
const profile = (id: TeamId): SVGElement => {
  const q = TEAMS[id];
  const wheel = (x: number, r: number): SVGElement[] => [svg('circle', { cx: x, cy: 41 - r, r, fill: '#16171b' }), svg('circle', { cx: x, cy: 41 - r, r: r * 0.52, fill: '#8d9198' }), svg('circle', { cx: x, cy: 41 - r, r: r * 0.16, fill: '#16171b' })];
  return svg('svg', { viewBox: '0 0 160 44', class: 'gp-car', 'aria-hidden': 'true' },
    svg('path', { d: 'M4 38.5h28l3-3H10L6 32H3z', fill: q.second }),
    svg('path', { d: 'M9 34.5 34 28l24-5.5 12-1.5 6 1.5h8l5-10c6-2 12-1 17 2l28 11 8 3v9H60l-24-1z', fill: q.base }),
    svg('path', { d: 'M9 34.5 34 31l26-2.5h52l22 5.5h8v3.5H60l-24-1z', fill: q.second }),
    svg('path', { d: 'M71 21.2l4-3h7l2.6 4.3h-9z', fill: '#16171b' }), svg('circle', { cx: 82, cy: 18.6, r: 4.2, fill: PLAYER.helmet[0] }), svg('path', { d: 'M78 18h4.5v1.8h-4.3z', fill: '#16171b' }),
    svg('path', { d: 'M139 10h17v14h-4l-2 9h-5l2-9h-8z', fill: q.second === q.base ? q.accent : q.second }),
    ...wheel(39, 10), ...wheel(136, 11.5));
};

/** The eight cars to choose from: what each is good for, and how hard a day it makes. */
export function cars(T: Strings, chosen: TeamId, pick: (t: TeamId) => void, back: Go): HTMLElement {
  const bar = (label: string, v: number): HTMLElement => h('div', { class: 'gp-stat' }, h('span', {}, label), h('div', {}, h('i', { style: `width:${share(v)}%` })));
  return screen('gp-solid', h('div', { class: 'gp-panel' }, head(T.pickCar, T.single, button(T.back, back, 'back')),
    h('div', { class: 'gp-garage' }, TEAM_IDS.map(id => {
      const q = TEAMS[id];
      const level = q.rank <= 3 ? T.easy : q.rank <= 6 ? T.fair : T.hard;
      return h('button', { type: 'button', class: `gp-card gp-ride ${id === chosen ? 'main' : ''}`, style: `--c:${q.base};--d:${q.second === q.base ? q.accent : q.second};--k:${isDark(q.base) ? '#fff' : '#111216'}`, onclick: () => pick(id) },
        h('strong', {}, q.name, h('em', {}, level)), profile(id), bar(T.speed, q.power), bar(T.grip, q.grip), h('div', { class: 'gp-stat' }, h('span', {}, T.engine), h('b', {}, `V${q.engine}`)));
    }))));
}

export interface Shelf {
  best: Partial<Record<CircuitId, number>>;
  /** The player's best stop at each, once there is one. */
  stops?: Record<string, number>;
  finish: Partial<Record<CircuitId, number>>;
  won: Partial<Record<CircuitId, Medal>>;
  /** The chance of rain with the weather that has been asked for. */
  rain(id: CircuitId): number;
  /** Medal times, for time attack: worked out when a circuit is first looked at. */
  times: ((id: CircuitId) => Promise<Record<Medal, number>>) | null;
  /** It is the pit stop that is driven for them and not the lap: what there is to say of it. */
  drill?: string;
  /** On which laps to stop there, where there are stops, and what there is to say to somebody who has not heard of them. */
  plan?: () => string;
  news?: () => HTMLElement[];
}
/** Sixteen circuits, and what there is to know about the one in hand. */
export function circuits(T: Strings, title_: string, shelf: Shelf, chosen: CircuitId, look: (id: CircuitId) => void, go: (id: CircuitId) => void, back: Go, extras: ((change: Go) => HTMLElement) | null = null): HTMLElement {
  const names: Record<Medal, string> = { gold: T.medalGold, silver: T.medalSilver, bronze: T.medalBronze };
  const { best, finish, won, times } = shelf;
  const put_ = (v: number): string => (shelf.drill ? `${v.toFixed(2)} s` : lapTime(v));
  let now = chosen;
  const map = h('div', { class: 'gp-plan' });
  const name = h('h3');
  const info = h('div');
  const prizes = h('div', { class: 'gp-prizes' });
  const start = button(times ? T.drive : T.race, () => go(now), 'main');
  const open = (id: CircuitId): void => {
    now = id;
    look(id);
    map.replaceChildren(circuitMap(id, 'gp-map'));
    name.textContent = CIRCUITS[id].name;
    const at = finish[id];
    info.replaceChildren(facts([
      [T.length, `${(trackLength(id) / 1000).toFixed(2)} km`, 'least'],
      ...(times ? [] : [[T.rainChance, `${Math.round(shelf.rain(id) * 100)}%`, 'least'], ...(shelf.plan?.() ? [[T.pitPlan, shelf.plan()]] : []), ...(at ? [[T.bestFinish, fill(T.finished, { n: at })]] : [])] as Fact[]),
      // A record there is none of yet is only worth a line where it is what one has come for.
      ...(best[id] || times ? [[T.yourBest, best[id] ? put_(best[id]) : '\u2013']] as Fact[] : []),
      ...(shelf.stops?.[id] ? [[T.bestStop, `${shelf.stops[id].toFixed(2)} s`, 'least']] as Fact[] : [])]), ...(shelf.news?.() ?? []));
    if (!times) return;
    const put = (list: Record<Medal, number> | null): void => prizes.replaceChildren(...MEDALS.map(([m]) => h('p', { class: `gp-medal ${m} ${won[id] === m ? 'won' : ''}` }, names[m], h('b', {}, list ? put_(list[m]) : '\u2026'))));
    put(null);
    void times(id).then(list => now === id && put(list));
  };
  const cards = SEASON.map(id => {
    const b = h('button', { type: 'button', class: `gp-card ${id === chosen ? 'on' : ''}`, 'aria-pressed': String(id === chosen) },
      circuitMap(id, ''), h('strong', {}, CIRCUITS[id].name),
      won[id] && times ? h('span', { class: `gp-medal ${won[id]}` }, names[won[id]]) : h('span', {}, CIRCUITS[id].country));
    b.addEventListener('click', () => {
      cards.forEach(o => (o.classList.toggle('on', o === b), o.setAttribute('aria-pressed', String(o === b))));
      open(id);
    });
    return b;
  });
  open(chosen);
  requestAnimationFrame(() => cards[SEASON.indexOf(chosen)].scrollIntoView({ block: 'nearest' }));
  return screen('gp-solid', h('div', { class: 'gp-panel' },
    head(title_, T.pickCircuit, button(T.back, back, 'back')),
    h('div', { class: 'gp-shelf' }, h('div', { class: 'gp-circuits' }, cards),
      h('div', { class: 'gp-brief' }, map, name, info, times ? prizes : null, shelf.drill ? h('p', { class: 'gp-note' }, shelf.drill) : null, extras?.(() => open(now)), start))));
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

const tolls = (T: Strings): [Settings['toll'], string][] => [['none', T.off], ['tyres', T.on], ['damage', T.wearDamage]];

/** The choices that change a race the most, offered where the race is chosen. The season keeps its own answer about its tyres. */
export function raceOptions(T: Strings, s: Settings, change: () => void, toll: 'toll' | 'seasonToll' = 'toll'): HTMLElement {
  const row = rowOf(s, change);
  return h('div', { class: 'gp-extras' }, row(T.weather, 'weather', skies(T)), row(T.tyreWear, toll, tolls(T)), row(T.raceLaps, 'laps', [3, 5, 10].map(n => [n, fill(T.lapsN, { n })])));
}

export function options(T: Strings, s: Settings, change: () => void, back: Go): HTMLElement {
  const row = rowOf(s, change);
  const flag: [boolean, string][] = [[true, T.on], [false, T.off]];
  return screen('gp-solid', h('div', { class: 'gp-panel', style: 'max-width:640px' }, head(T.options, T.difficultyNote, corner()),
    h('div', { class: 'gp-col', style: 'gap:6px' },
      row(T.difficulty, 'difficulty', [['rookie', T.rookie], ['pro', T.pro], ['ace', T.ace]]),
      row(T.raceLaps, 'laps', [3, 5, 10].map(n => [n, fill(T.lapsN, { n })])),
      row(T.line, 'line', flag), row(T.autoBrake, 'autoBrake', flag),
      row(T.weather, 'weather', skies(T)), row(T.tollSingle, 'toll', tolls(T)), row(T.steady, 'steady', flag),
      row(T.rear, 'rear', flag), row(T.apexes, 'apexes', flag), row(T.shine, 'shine', flag), row(T.autoGas, 'autoGas', flag),
      row(T.gears, 'manual', [[false, T.auto], [true, T.manual]]),
      row(T.view, 'view', [['chase', T.chase], ['low', T.lowView], ['pod', T.pod], ['cockpit', T.cockpit]]),
      row(T.quality, 'quality', [['auto', T.autoLevel], ['low', T.low], ['medium', T.medium], ['high', T.high]]),
      button(T.back, back, 'main back'))));
}

export type Hands = 'keys' | 'pad' | 'touch';

/** The phone as it is held, with every pad where it is while driving. */
const thumbs = (T: Strings): HTMLElement => h('div', { class: 'gp-phone', role: 'img', 'aria-label': T.touchNote },
  h('span', { class: 'wheel' }, h('b', {}, '\u25C0'), T.kSteer, h('b', {}, '\u25B6')), h('span', { class: 'gas' }, T.btnGas), h('span', { class: 'brake' }, T.btnBrake), h('span', { class: 'boost' }, T.btnBoost), h('span', { class: 'pit' }, T.btnPit),
  h('small', { class: 'l' }, T.leftThumb), h('small', { class: 'r' }, T.rightThumb));

/** Three little pictures: a tow, a slide caught, the lane. Red is the player, seen from above. */
const lesson = (kind: 'boost' | 'slide' | 'pits'): SVGElement => {
  const car = (x: number, y: number, a: number, ink: string): SVGElement => svg('g', { transform: `translate(${x} ${y}) rotate(${a})` },
    svg('path', { d: 'M-15-6h9v3l14 1 8 .8v2.4L8 2-6 3v3h-9z', fill: ink }), ...[[-14, -9], [-14, 6], [5, -8.4], [5, 5.4]].map(([q, w]) => svg('rect', { x: q, y: w, width: 7, height: 3, fill: '#0b0c0f' })), svg('circle', { cx: 0, cy: 0, r: 1.8, fill: '#fff' }));
  const line = (d: string, ink: string, w: number, dash = ''): SVGElement => svg('path', { d, fill: 'none', stroke: ink, 'stroke-width': w, 'stroke-linecap': 'butt', ...(dash ? { 'stroke-dasharray': dash } : {}) });
  const road = '#3a3d44';
  const all: Record<typeof kind, SVGElement[]> = {
    boost: [line('M0 32H160', road, 44), line('M0 11H160M0 53H160', '#f5f2e9', 1.5), line('M62 27H108M62 32H112M62 37H108', '#39b9ff', 2, '7 4'), car(132, 32, 0, '#dfe3e8'), car(42, 32, 0, '#e2231a')],
    slide: [line('M-6 58C60 58 104 40 112-8', road, 44), line('M20 57C58 52 80 42 92 26', '#17181c', 2.4, '5 2'), line('M14 63C52 58 74 48 86 32', '#17181c', 2.4, '5 2'), car(92, 28, -88, '#e2231a'), line('M97 12C101 4 108 0 118 0', '#ffd21f', 3), svg('path', { d: 'M116-5l9 5-9 5z', fill: '#ffd21f' })],
    pits: [line('M0 18H160', road, 30), line('M0 18C44 18 44 48 86 48H160', road, 18), line('M0 33.5H30M92 33.5H160', '#f5f2e9', 1.5), line('M16 20C46 22 48 48 82 48', '#39b9ff', 2.6, '7 4'), svg('rect', { x: 104, y: 40, width: 40, height: 16, fill: 'none', stroke: '#ffd21f', 'stroke-width': 1.6 }), car(124, 48, 0, '#e2231a')]
  };
  return svg('svg', { viewBox: '0 0 160 64', 'aria-hidden': 'true' }, ...all[kind]);
};

export function howTo(T: Strings, hands: Hands, back: Go): HTMLElement {
  const keys: [string, string][] = [
    [`\u2190 \u2192 ${T.orWord} A D`, T.kSteer], [`\u2191 ${T.orWord} W`, T.kGas], [`\u2193 ${T.orWord} S`, T.kBrake], [`${T.space} ${T.orWord} Shift`, T.kBoost], ['T', T.kPit], ['Q E', T.kGears], ['C', T.kView], ['B', T.kBehind], ['R', T.kReset], ['Esc', T.kPause]
  ];
  const board = h('dl', { class: 'gp-keys' }, keys.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  const pad = h('p', { class: 'gp-padnote' }, T.padNote);
  const more = (name: string, ...kids: Child[]): HTMLElement => h('details', { class: 'gp-more' }, h('summary', {}, name), kids);
  const card = (kind: 'boost' | 'slide' | 'pits', name: string, text: string): HTMLElement => h('div', { class: 'gp-lesson' }, lesson(kind), h('h3', {}, name), h('p', {}, text));
  const pit = hands === 'keys' ? 'T' : hands === 'pad' ? '\u2191' : T.btnPit;
  return screen('gp-solid', h('div', { class: 'gp-panel', style: 'max-width:900px' }, head(T.how, '', button(T.back, back, 'main back')),
    h('div', { class: 'gp-col' }, hands === 'touch' ? thumbs(T) : hands === 'pad' ? pad : board),
    h('div', { class: 'gp-lessons' }, card('boost', T.kBoost, T.boostNote), card('slide', T.howSlides, T.slideNote), card('pits', T.howPits, `${fill(T.pitsNote, { key: pit })} ${T.seasonStops}`)),
    h('div', { class: 'gp-col', style: 'gap:6px' },
      more(T.howStart, h('p', {}, T.howStartNote)), more(T.howDuel, h('p', {}, T.howDuelNote)), more(T.howWet, h('p', {}, T.wetNote)), more(T.toll, h('p', {}, T.damageNote)),
      more(T.howControls, hands === 'keys' ? h('p', {}, T.touchNote) : board, hands === 'pad' ? h('p', {}, T.touchNote) : pad)),
    h('div', { class: 'gp-credits' }, h('h3', {}, T.credits), h('p', {}, h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, T.mapCredit)),
      h('p', {}, `${T.musicCredit}: ${MUSIC_CREDIT.text}, `, h('a', { href: MUSIC_CREDIT.licence, target: '_blank', rel: 'noopener' }, 'CC BY 4.0'), `. ${T.musicCut}`),
      h('p', {}, `${T.engineCredit}: `, h('a', { href: ENGINE_CREDIT.source, target: '_blank', rel: 'noopener' }, `${ENGINE_CREDIT.text} (freesound.org)`), ', ', h('a', { href: ENGINE_CREDIT.licence, target: '_blank', rel: 'noopener' }, 'CC BY 4.0'), `; ${ENGINE_CREDIT.free}, ${T.engineFree}. ${T.engineCut}`),
      h('p', {}, h('a', { href: noticesUrl, target: '_blank', rel: 'noopener' }, T.allCredits)))));
}

export function pause(T: Strings, note: string, live: boolean, resume: Go, restart: Go, opts: Go, quit: Go): HTMLElement {
  return screen('gp-shade', corner(), h('div', { class: 'gp-panel' }, h('h2', { style: 'font-size:clamp(40px, 10vmin, 72px)' }, T.paused),
    h('nav', { class: 'gp-menu' }, button(T.resume, resume, 'main'), live ? button(T.restart, restart) : null, button(T.options, opts), button(T.quit, quit)), note ? h('p', { class: 'gp-note' }, note) : null));
}
