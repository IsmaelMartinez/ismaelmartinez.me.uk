/** The screens between the driving. Each is a function from what it shows to an element; the flow lives in `game.ts`. */
import { h, svg, circuitMap, delta, fill, lapTime, num, pips, type Child } from './dom';
import { CIRCUITS, SEASON, type CircuitId } from './circuits';
import { TEAMS, TEAM_IDS, PLAYER, NAME_MOST, cleanName, shortOf, type Driver, type TeamId } from './teams';
import { flagOf, NATION_IDS, regionOf } from './nations';
import { bestOf, canClimb, canDrop, circuitOf, clinches, decides, DEFENCE, driverById, fightOf, harder, honours, lifetime, rivalChoices, RIVAL_TARGET, seasonOver, stakeOf, standings, startOf, type Career, type Fight, type RoundResult } from './season';
import { CIRCUIT_DATA } from './circuits.data';
import { aimAt, MEDALS, type Medal } from './medals';
import { markChips } from './hud';
import { handheld, type Places, type Settings } from './records';
import { pitWindow } from './stops';
import { PARTS, type Part } from './showcase';
import { against, figure, TRAITS, traitOf, type Trait } from './traits';
import { ENGINE_CREDIT } from './engines';
import { MOTION_CREDIT } from './motion';
import { GO_CREDIT } from './pitsound';
import { MUSIC_CREDITS } from './soundtrack';
import { keyName, MENU, PAD, PAD_NAMES, padName, type Action } from './input';
import noticesUrl from './NOTICES.txt?url';
import carsUrl from './assets/cars.webp?url';
import { LEVELS, POINTS, type Difficulty, type Visit } from './race';
import type { Strings } from './strings';

type Go = () => void;

/** A nation's flag, from the very shapes that are painted on the car. */
const flagIcon = (id: string): SVGElement => svg('svg', { viewBox: '0 0 60 40', class: 'gp-nat', 'aria-hidden': 'true' },
  ...flagOf(id).map(m => ('disc' in m ? svg('circle', { cx: m.disc[0], cy: m.disc[1], r: m.disc[2], fill: m.ink }) : svg('path', { d: `M${m.at.join(' ')}Z`, fill: m.ink }))));
/** What a nation is called in this language: by the browser where the world has a code for it, and by our own words where not. */
export function nationName(T: Strings, id: string, lang: string): string {
  const region = regionOf(id);
  return region ? new Intl.DisplayNames([lang], { type: 'region' }).of(region)! : T[`nation${id}` as keyof Strings];
}
/** The way to saying who one is: the flag and the name as they stand. */
const whoButton = (T: Strings, s: Settings, go: Go): HTMLElement => h('button', { type: 'button', class: 'gp-btn gp-who', 'aria-label': `${T.driver}: ${T.you}, ${nationName(T, s.nation, document.documentElement.lang || 'en')}`, onclick: go },
  h('span', {}, T.driver), h('small', {}, flagIcon(s.nation), T.you));

/**
 * Who is driving: a name, which nobody has to give, and a flag. Each is kept as it is chosen, so the only way on from here is back.
 * What is typed goes into the page as text and nowhere else.
 */
export function who(T: Strings, s: Settings, lang: string, change: () => void, back: Go, typing = false): HTMLElement {
  const field = h('input', { type: 'text', class: 'gp-name', autocomplete: 'nickname', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done', maxlength: NAME_MOST, placeholder: T.unnamed, value: s.name });
  const tower = h('p', { class: 'gp-note', 'aria-live': 'polite' });
  const tell = (): void => {
    tower.replaceChildren(flagIcon(s.nation), fill(T.onTower, { short: s.name ? shortOf(s.name) : T.unnamed }));
  };
  field.addEventListener('input', () => {
    s.name = cleanName(field.value);
    change();
    tell();
  });
  // Only once they are done with it is what was left out taken from under their fingers.
  field.addEventListener('change', () => (field.value = s.name));
  const all = NATION_IDS.map(id => [id, nationName(T, id, lang)] as const).sort((a, b) => a[1].localeCompare(b[1], lang));
  const buttons = all.map(([id, name]) => h('button', { type: 'button', class: 'gp-nation', 'aria-pressed': String(id === s.nation), onclick: () => {
    s.nation = id;
    buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(all[k][0] === id)));
    change();
    tell();
  } }, flagIcon(id), name));
  tell();
  const chosen = buttons[all.findIndex(([id]) => id === s.nation)];
  // A keyboard has the name to type; a pad or a thumb has only the flag to choose, and a thumb is not to be met by a keyboard of its own.
  (typing ? field : chosen)?.setAttribute('data-first', '');
  requestAnimationFrame(() => chosen?.scrollIntoView?.({ block: 'nearest' }));
  return screen('gp-solid', h('div', { class: 'gp-panel' }, head(T.whoTitle),
    h('label', { class: 'gp-naming' }, h('span', {}, T.yourName), field), h('p', { class: 'gp-note' }, fill(T.nameNote, { n: NAME_MOST })), tower,
    h('h3', {}, T.nationality), h('div', { class: 'gp-nations', role: 'group', 'aria-label': T.nationality }, buttons),
    foot(button(T.back, back, 'back'), [], null)));
}

/** A circuit by the name it goes by here: a few of the towns have one of their own in each language. */
export const placeOf = (T: Strings, id: CircuitId): string => (id in T ? T[id as keyof Strings] : CIRCUITS[id].name);

export const button = (label: string, go: Go, cls = '', note = ''): HTMLButtonElement =>
  h('button', { type: 'button', class: `gp-btn ${cls}`, onclick: go }, label, note ? h('small', {}, note) : null);

const screen = (cls: string, ...kids: Child[]): HTMLElement => h('section', { class: `gp-screen ${cls}` }, kids);
/** One that stops whatever was going on to ask or tell something, which a screen reader calls by that name. */
const dialog = (role: 'dialog' | 'alertdialog', el: HTMLElement): HTMLElement => (el.setAttribute('role', role), el);
const chip = (team: TeamId): HTMLElement => h('span', { class: 'gp-chip', style: `background:linear-gradient(90deg, ${TEAMS[team].base} 60%, ${TEAMS[team].second} 60%)` });

/** Where the sound and full-screen buttons go on a screen that carries them. */
const corner = (): HTMLElement => h('div', { class: 'gp-corner' });
/** And where the music's own setting goes (`jukebox.ts`). */
const jukebox = (): HTMLElement => h('div', { class: 'gp-music' });
/**
 * The foot of every screen, always in sight however long the screen is: the way back at the left, the way on at the right,
 * and whatever else there is between them. So a thumb finds each in the same place wherever it is; on a phone held upright
 * the way on has the width, over the rest. `main` can be the button for it, or nothing where there is nowhere to go on to.
 */
function foot(back: Child, others: Child[], main: Child): HTMLElement {
  if (main instanceof HTMLElement) main.classList.add('way');
  return h('div', { class: 'gp-row' }, back, others, main);
}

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
  return dialog('alertdialog', screen('gp-solid', h('div', { class: 'gp-panel' }, h('h2', { style: 'font-size:40px' }, T.loadFailed), foot(button(T.toMenu, quit, retry ? 'back' : 'main back'), [], retry && button(T.tryAgain, retry, 'main')))));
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
  return dialog('alertdialog', screen('gp-solid', h('div', { class: 'gp-panel', style: 'max-width:620px' }, h('h2', { style: 'font-size:40px' }, T.gameFailed), button(T.tryAgain, retry, 'main'), wayOut(T, arcade))));
}

/** The way back to the site the game stands on, when it stands on one. */
export const wayOut = (T: Strings, href?: string): HTMLElement | null => (href ? h('a', { class: 'gp-out', href }, `← ${T.arcade}`) : null);

/** What there is to come back for: circuits won and medals taken, of sixteen each. */
export interface Tally {
  won: number;
  medals: number;
}
/** `level` is the one chosen now, which is what the next round will be driven at. */
export function title(T: Strings, career: Career | null, level: Difficulty, tally: Tally, a: Actions, arcade?: string): HTMLElement {
  const of = SEASON.length;
  const all = career && lifetime(career);
  const record: Fact[] = career && all ? ([[T.titles, career.titles], [T.wins, all.wins], [T.podiums, all.podiums], [T.poles, all.poles]] as [string, number][]).filter(([, v]) => v).map(([k, v]) => [k, String(v)]) : [];
  const el = screen('gp-title gp-shade', corner(),
    h('div', {}, h('h1', { class: 'gp-logo' }, h('span', {}, 'Super'), h('span', {}, 'Paddock')), record.length ? h('div', { class: 'gp-record' }, facts(record)) : h('p', { class: 'gp-sub' }, T.tagline), wayOut(T, arcade)),
    h('nav', { class: 'gp-menu' }, button(T.trial, a.trial, '', tally.medals ? fill(T.medalsN, { n: tally.medals, of }) : ''), button(T.single, a.single, '', tally.won ? fill(T.winsN, { n: tally.won, of }) : '')),
    foot(null, [button(T.how, a.how), button(T.options, a.options), button(T.drillGo, a.drill), career ? button(T.newSeason, a.fresh) : null],
      !career ? button(T.newSeason, a.fresh, 'main') : seasonOver(career) ? button(T.seasonEnded, a.season, 'main') : button(T.carryOn, a.season, 'main', `${career.round + 1}/${of} \u00b7 ${T[level]}`)));
  // The logo is two words in two pieces, which would be read as one.
  el.setAttribute('aria-label', 'Super Paddock');
  return el;
}

/** For a race that another window has left behind: there is nothing to do but go and see where the season has got to. */
export function moved(T: Strings, go: Go): HTMLElement {
  return dialog('alertdialog', screen('gp-solid', h('div', { class: 'gp-panel' }, h('h2', { style: 'font-size:40px' }, T.movedOn), foot(null, [], button(T.next, go, 'main back')))));
}

/** The safe answer is the way back, and the one the keyboard stands on. */
export function ask(text: string, yes: string, no: string, onYes: Go, onNo: Go): HTMLElement {
  return dialog('alertdialog', screen('gp-solid', h('div', { class: 'gp-panel' }, h('h2', { style: 'font-size:40px' }, text), foot(button(no, onNo, 'back'), [], button(yes, onYes)))));
}

const head = (big: Child, small: Child | Child[] = '', right: Child = null): HTMLElement => h('header', { class: 'gp-head' }, h('div', {}, h('h2', {}, big), small ? h('p', {}, small) : null), right);

export const trackLength = (id: CircuitId): number => {
  const p = CIRCUIT_DATA[id].nodes.split(' ').map(n => n.split(',').map(v => Number(v) / 10));
  return p.reduce((sum, a, k) => sum + Math.hypot(a[0] - p[(k + 1) % p.length][0], a[1] - p[(k + 1) % p.length][1]), 0);
};

/** A figure and what it is; one with `least` is the first to go where there is no room for them all. */
type Fact = [string, Child | Child[], ('least' | 'place' | 'sky')?];
const facts = (list: Fact[]): HTMLElement => h('dl', { class: 'gp-facts' }, list.map(([k, v, least]) => h('div', least ? { class: least } : {}, h('dt', {}, k), h('dd', {}, v))));

/** Whether there is news of stops to give: there are some, and nobody has gone out to a race that has them yet. */
const stopNews = (T: Strings, set: Settings, plan: string): HTMLElement[] => (set.knowsStops || !plan ? [] : [h('p', { class: 'gp-ahead' }, T.newStops)]);
/** The laps a stop is best made at the end of, or nothing when the race is not to have any. */
export function planOf(T: Strings, toll: Settings['toll'], laps: number): string {
  const open = toll === 'none' ? null : pitWindow(laps);
  return open ? fill(open[1] - open[0] > 1 ? T.lapsTo : T.lapsOr, { a: open[0], b: open[1] }) : '';
}

const surname = (id: string): string => driverById(id).name.split(' ').at(-1)!;
/** What the next round is worth to the duel. */
function stake(T: Strings, c: Career, rival: string, score: number): string {
  const name = surname(rival);
  if (decides(c)) return promise(T, c, rival);
  if (score === RIVAL_TARGET - 1 && canClimb(c)) return fill(T.duelMore, { name, team: TEAMS[c.seats[rival]].name });
  if (score === RIVAL_TARGET - 1) return fill(T.duelHoldMore, { name, n: DEFENCE });
  if (score === 1 - RIVAL_TARGET) return fill(canDrop(c) ? T.duelLess : T.duelLessLast, { name });
  return score ? '' : T.duelLevel;
}
/** What a duel that is still level can bring, and what it can cost. */
function promise(T: Strings, c: Career, rival: string): string {
  const [up, top, down] = decides(c) ? [T.lastDuel, T.lastDuelTop, T.lastDuelDown] : [T.prize, T.prizeTop, T.prizeDown];
  return `${fill(canClimb(c) ? up : top, { name: surname(rival), team: TEAMS[c.seats[rival]].name, n: DEFENCE })}${canDrop(c) ? ` ${down}` : ''}`;
}

/** How a car that is only to be looked at in a season is come by, in one line. `named` is the rival chosen so far. */
export function wayTo(T: Strings, c: Career, named: string | null, team: TeamId): string {
  const mine = c.seats[PLAYER.id];
  if (team === mine) return '';
  if (TEAMS[team].rank > TEAMS[mine].rank) return T.seatBelow;
  const rivals = c.rival ? [c.rival] : [...(named ? [named] : []), ...rivalChoices(c)];
  const at = rivals.find(id => c.seats[id] === team);
  if (!at) return T.seatFar;
  const [name, up] = [surname(at), decides(c) ? T.lastDuel : c.duel === RIVAL_TARGET - 1 ? T.duelMore : T.prize];
  return fill(up, { name, team: TEAMS[team].name });
}

/** The most there is to win or lose in the round to come, for the button that leads to it. */
export function stakeNote(T: Strings, c: Career): string {
  const s = stakeOf(c);
  if (!s) return '';
  switch (s.what) {
    case 'title': return T.stakeTitle;
    case 'seat': return fill(T.stakeSeat, { team: TEAMS[s.team].name });
    case 'hold': return fill(T.stakeHold, { n: s.n });
    case 'keep': return T.stakeKeep;
    case 'place': return fill(T.stakePlace, { n: s.n });
  }
}

/** Where the player stands in the championship: the place, and what it comes to. Without a point there is no place worth the name, only the first one to win. */
function standing(T: Strings, c: Career): { title: string; line: string; fight: Fight } {
  const fight = fightOf(c);
  const { place, points, by, sure } = fight;
  if (!points && !seasonOver(c)) return { title: T.standings, line: T.firstPoint, fight };
  const said = clinches(c);
  const line = said === 'done' ? T.isWon : said === 'win' ? T.canWin : sure ? T.fightSure : by > 0 ? T.fightLead : by ? T.fightBehind : T.fightLevel;
  return { title: `${T.standings}: ${fill(T.finished, { n: place })}`, line: fill(line, { points, by: Math.abs(by), name: surname(fight.other) }).replace(/^1 pt(o?)s/, '1 pt$1'), fight };
}

export interface HubActions {
  /** Who is named as the page opens. */
  named: string | null;
  /** The place on the grid of a race begun now, when it was qualified for. */
  from?: number;
  rival(id: string | null): void;
  /** A setting on the page was changed. */
  change: Go;
  qualify: Go;
  race: Go;
  /** A pit stop to practise before the first race that has one. */
  drill?: Go;
  /** A look at the cars. */
  cars?: Go;
  /** Who is driving. */
  who?: Go;
  back: Go;
}
export function hub(T: Strings, c: Career, best: number | undefined, set: Settings, wet: () => boolean, a: HubActions): HTMLElement {
  const id = circuitOf(c);
  const mine = c.seats[PLAYER.id];
  // The duel comes first: it is what the round is about. The nearest rival is named already, so that whoever just presses on has somebody to beat.
  const choices = rivalChoices(c);
  const prize = h('p', { class: 'gp-prize', 'aria-live': 'polite' });
  const cards = choices.map(rival => {
    const team = c.seats[rival];
    const lit = rival === a.named;
    const card = h('button', { type: 'button', class: `gp-card ${lit ? 'on' : ''}`, 'aria-pressed': String(lit) }, h('strong', {}, chip(team), driverById(rival).name), h('span', {}, `${TEAMS[team].name}${c.round && !canClimb(c) ? ` \u00b7 ${fill(T.ptsN, { n: c.points[rival] ?? 0 })}` : ''}`));
    card.addEventListener('click', () => {
      const on = !card.classList.contains('on');
      cards.forEach(o => (o.classList.toggle('on', on && o === card), o.setAttribute('aria-pressed', String(on && o === card))));
      a.rival(on ? rival : null);
      prize.textContent = on ? promise(T, c, rival) : T.noRival;
    });
    return card;
  });
  prize.textContent = a.named ? promise(T, c, a.named) : T.noRival;
  const table_ = c.round ? championship(T, c) : c.last ? h('p', { class: 'gp-fight' }, fill(T.lastYear, { n: c.last[0], points: c.last[1] })) : null;
  const duel = c.rival
    ? h('div', { class: 'gp-col' }, h('div', { class: 'gp-duel' }, h('strong', {}, chip(c.seats[c.rival]), fill(T.rivalNow, { name: driverById(c.rival).name })), pips(c.duel, RIVAL_TARGET), h('p', {}, c.duel || decides(c) ? stake(T, c, c.rival, c.duel) : `${T.duelLevel}. ${promise(T, c, c.rival)}`)), table_)
    : h('div', { class: 'gp-col gp-pick' }, h('h3', {}, T.rivalPick), prize, h('div', { class: 'gp-rivals' }, cards));
  const news = h('div', {});
  const said = h('p', { class: 'gp-note', 'aria-live': 'polite' });
  // Nobody can say they were not told once they have gone out to race.
  const out = (go: Go): Go => () => {
    if (set.toll !== 'none' && !set.knowsStops) {
      set.knowsStops = true;
      a.change();
    }
    go();
  };
  const drill = a.drill && button(T.drillFirst, a.drill);
  const tell = (): void => {
    const list = stopNews(T, set, planOf(T, set.toll, set.laps));
    news.replaceChildren(...list);
    news.hidden = !list.length;
    if (drill) drill.hidden = !list.length;
    // What a change of level means for a season that is on, said when there is one.
    said.textContent = c.round && set.difficulty !== c.difficulty ? fill(T.fromHere, { level: T[set.difficulty] }) : '';
    said.hidden = !said.textContent;
  };
  tell();
  const record = lifetime(c);
  const past = ([[T.titles, c.titles], [T.wins, record.wins], [T.podiums, record.podiums], [T.poles, record.poles], [T.defended, c.defended ?? 0]] as [string, number][]).filter(([, v]) => v).map(([k, v]): Fact => [k, k === T.defended && (c.run ?? 0) > 1 ? fill(T.inRow, { n: c.run! }) : String(v)]);
  return screen('gp-solid', h('div', { class: 'gp-panel gp-hub' },
    head(placeOf(T, id), h('span', {}, fill(T.round, { n: c.round + 1, of: SEASON.length }), h('span', { class: 'more' }, ` \u00b7 ${num(T, trackLength(id) / 1000, 2)} km${best ? ` \u00b7 ${T.yourBest} ${lapTime(best)}` : ''}`)), h('div', { class: 'gp-seatnow' }, circuitMap(id, 'gp-map'), myCar(T, mine, T.theCars, a.cars!))),
    h('div', { class: 'gp-cols' }, duel,
      h('div', { class: 'gp-col' }, c.rival ? null : table_, raceOptions(T, set, () => {
        a.change();
        tell();
      }, wet, a.who), said, news, past.length ? h('div', { class: 'gp-record' }, h('h3', {}, T.careerRecord), facts(past)) : null)),
    foot(button(T.back, a.back, 'back'), [drill, button(T.qualify, out(a.qualify))], button(fill(T.raceFrom, { n: a.from ?? startOf(c) }), out(a.race), 'main'))));
}
/** The table round the player, with where that leaves them over it. A press opens the whole of it. */
function championship(T: Strings, c: Career): HTMLElement {
  const rows = standings(c).map(s => ({ id: s.id, team: s.team, value: String(s.points) }));
  const { title, line, fight } = standing(T, c);
  const at = fight.place - 1;
  const el = table(T, rows, c.rival);
  const list = [...el.querySelectorAll('tr')];
  const around = (n: number): number => Math.max(0, Math.min(at - (n >> 1), rows.length - n));
  const [few, some] = [around(3), around(8)];
  let open = false;
  const set = (): void => list.forEach((r, k) => {
    r.classList.toggle('far', !open && (k < few || k >= few + 3));
    r.hidden = !open && (k < some || k >= some + 8);
  });
  set();
  const more = h('button', { type: 'button', class: 'gp-champ', 'aria-expanded': 'false', onclick: () => {
    open = !open;
    more.setAttribute('aria-expanded', String(open));
    set();
  } }, h('strong', {}, title), h('span', {}, line));
  return h('div', {}, more, el);
}

/** `clear` is how far ahead of the second car a pole was, in seconds, and `plan` the laps to stop on. */
export function grid(T: Strings, id: CircuitId, rows: Row[], rival: string | null, clear: number, go: Go, back: Go, plan = ''): HTMLElement {
  const n = rows.findIndex(r => r.id === PLAYER.id) + 1;
  return screen('gp-side', h('div', { class: 'gp-panel' }, head(n === 1 ? T.pole : fill(T.gridPos, { n }), `${placeOf(T, id)} · ${T.grid}`, n === 1 ? h('p', { class: 'gp-big' }, delta(-clear)) : null), plan ? h('p', { class: 'gp-ahead' }, `${T.pitPlan}: ${plan.toLowerCase()}`) : null, field(T, rows, rival), foot(button(T.back, back, 'back'), [], button(T.race, go, 'main'))));
}

/** Seconds within which a duel was a near thing, and is told with how near. */
const CLOSE = 3;
/** And within which the place in front was there to be had, and is worth another go. */
const NEARLY = 10;
/** What else there is to say after a race than who came where. */
export interface After {
  level: Difficulty;
  /** Pit stops, and how they went. */
  stops?: [string, string][];
  visit?: Visit | null;
  notes?: string[];
  /** Who came in one place in front of the player, and by how many seconds. */
  short?: { s: number; name: string } | null;
  /** By how many seconds it was the player's best race here. */
  better?: number;
  /** Seconds between the player and the rival at the flag. */
  apart?: number;
  /** The championship before the round, for whether a place was won in it. */
  was?: Fight | null;
  /** Other rivals, for somebody these are too slow or too quick for, and the way on with them. */
  offer?: { to: Difficulty; go: Go } | null;
  /** Help in the rain, for somebody it has just beaten, and the way on with it. */
  rain?: Go | null;
}
/** `c` is the career after the round. */
export function results(T: Strings, id: CircuitId, rows: Row[], rival: string | null, round: RoundResult | null, c: Career | null, buttons: [back: Child, others: Child[], main: Child], after: After): HTMLElement {
  const n = rows.findIndex(r => r.id === PLAYER.id) + 1;
  const { stops = [], notes = [], offer, was, rain, short, better } = after;
  const news: HTMLElement[] = [];
  if (rain) news.push(h('div', { class: 'gp-offer' }, h('div', {}, h('strong', {}, T.rainHard), h('p', {}, T.rainNote)), button(T.rainHelp, rain)));
  if (offer) news.push(h('div', { class: 'gp-offer' }, h('div', {}, h('strong', {}, fill(offer.to === 'rookie' || (offer.to === 'pro' && after.level === 'ace') ? T.tooHard : T.tooEasy, { level: T[offer.to] })), c && !seasonOver(c) ? h('p', {}, T.staysPut) : null), button(fill(T.raceOn, { level: T[offer.to] }), offer.go)));
  if (round?.duel && rival && c) {
    const name = driverById(rival).name;
    const { score, seat, settled } = round;
    const say = !settled ? stake(T, c, rival, score)
      : seat ? fill(seat.up ? T.seatUp : T.seatDown, { team: TEAMS[seat.to].name })
        : round.bonus ? fill(T.duelHeld, { n: round.bonus }) : fill(T.duelKept, { team: TEAMS[c.seats[PLAYER.id]].name });
    news.push(h('div', { class: `gp-duel ${round.duel}` }, h('strong', {}, (after.apart ?? Infinity) < CLOSE ? fill(round.duel === 'won' ? T.duelWonBy : T.duelLostBy, { name: surname(rival), by: num(T, after.apart!, 1) }) : fill(round.duel === 'won' ? T.duelWon : T.duelLost, { name })),
      pips(score, RIVAL_TARGET), h('p', {}, [score && !settled ? fill(score > 0 ? T.duelUp : T.duelDown, { n: Math.abs(score) }) : '', say].filter(Boolean).join('. '))));
  }
  const now = c && standing(T, c);
  // Among those without a point the order is an accident, and to go down in it is no news.
  const moved = now && was && now.fight.points ? was.place - now.fight.place : 0;
  const line = now && h('p', { class: 'gp-fight' }, h('strong', {}, now.title), moved ? h('i', { class: moved > 0 ? 'up' : 'down' }, `${moved > 0 ? '\u25b2' : '\u25bc'}${Math.abs(moved)}`) : null, h('span', {}, now.line));
  // What brings somebody back for another go stands right under the place, where it is read: below the table it was under the buttons.
  const told = [`${placeOf(T, id)} \u00b7 ${T.difficulty}: ${T[after.level]}`, ...[short && short.s < NEARLY ? fill(T.shortOf, { s: num(T, short.s, 1), name: short.name }) : '', better ? fill(T.bestRace, { s: num(T, better, 1) }) : ''].filter(Boolean).flatMap(q => ['\u00a0\u00b7 ', h('strong', {}, q)])];
  return screen('gp-side', h('div', { class: 'gp-panel' },
    head(n === 1 ? T.won : n <= 3 ? T.podium : fill(T.finished, { n }), told), news.length ? h('div', { class: 'gp-newsrow' }, news) : null, line, field(T, rows, rival),
    h('div', { class: 'gp-tail' }, stops.length ? h('div', { class: 'gp-stops' }, facts(stops), after.visit ? h('p', { class: 'gp-marks' }, markChips(T, after.visit)) : null) : null, notes.map(q => h('p', { class: 'gp-note' }, q))), foot(...buttons)));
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
function ladder(names: Record<Medal, string>, last: [string, number] | null, times: Record<Medal, number>, time: number | null, said: (t: number) => string): HTMLElement {
  const steps: [string, string, number][] = [...[...MEDALS].reverse().map(([m]) => [m, names[m], times[m]] as [string, string, number]), ...(last ? [['flawless', ...last] as [string, string, number]] : [])];
  const n = time === null ? -1 : steps.filter(([, , at]) => time <= at).length - 1;
  const [from, to] = [steps[Math.max(0, n)][2], steps[n + 1]?.[2] ?? steps[n < 0 ? 0 : n][2] - 0.3];
  const at = time === null ? 0 : n < 0 ? 0 : n + Math.min(1, (from - time) / (from - to));
  return h('div', { class: 'gp-ladder' }, steps.map(([cls, name, t], k) => h('p', { class: `gp-medal ${cls} ${k <= n ? 'won' : ''}` }, h('span', {}, name), h('b', {}, said(t)))),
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
    return parts ? h('small', { class: by <= 0 ? 'up' : '' }, by < 0 ? `\u2212${num(T, -by, 2)}` : by ? `+${num(T, by, 2)}` : '=') : null;
  };
  const sum = v?.plain && parts ? v.parts.reduce((a, q, k) => a + Math.min(q, parts[k]), 0) : null;
  const by = v?.plain && had !== null ? v.time - had : null;
  return screen('gp-side gp-drill', h('div', { class: 'gp-panel' },
    head(v ? `${num(T, v.time, 2)} s` : T.drillLost, `${placeOf(T, id)} \u00b7 ${T.drill}`, by === null ? null : h('p', { class: `gp-big ${by < 0 ? 'up' : ''}` }, `${by < 0 ? '\u2212' : '+'}${num(T, Math.abs(by), 2)}`)),
    v ? h('div', { class: 'gp-tally' }, v.plain && v.time <= flawless + 0.004 ? h('p', { class: 'gp-medal flawless won' }, T.flawless) : medal ? h('p', { class: `gp-medal ${medal} won` }, names[medal]) : null, h('div', { class: 'gp-marks' }, markChips(T, v))) : null,
    ladder(names, top ? [T.flawless, flawless] : null, times, v ? v.time : null, t => num(T, t, 2)),
    near ? h('p', { class: 'gp-ahead' }, fill(T.forMedal, { s: num(T, v!.time - near[0], 2), medal: near[1].toLowerCase() })) : null,
    v ? h('dl', { class: 'gp-parts' }, ([T.wayIn, T.crewDid, T.wayOut]).map((name, k) => h('div', {}, h('dt', {}, name), h('dd', {}, num(T, v.parts[k], 2), off(v.parts[k], k))))) : null,
    best !== null ? facts([[T.yourBest, `${num(T, best, 2)} s`], ...(sum !== null && sum < best - 0.004 ? [[T.bestParts, `${num(T, sum, 2)} s`]] as [string, string][] : [])]) : null,
    foot(button(T.back, back, 'back'), [button(T.toCircuits, other)], button(T.again, again, 'main'))));
}

export interface Outing {
  laps: number;
  voided: number;
  /** The best that counted this time out, and the best there is by now. */
  lap: number | null;
  best: number | null;
  /** The best there was before. */
  had: number | null;
  medal: Medal | null;
  times: Record<Medal, number>;
}
/** What came of a time attack, on the way out of it. */
export function outing(T: Strings, id: CircuitId, o: Outing, again: Go, other: Go, back: Go): HTMLElement {
  const names: Record<Medal, string> = { gold: T.medalGold, silver: T.medalSilver, bronze: T.medalBronze };
  const { medal: next, own } = aimAt(o.times, o.best);
  const gain = o.lap !== null && o.had !== null && o.lap < o.had ? o.had - o.lap : null;
  // One's own best where bronze is a long way off; the gap to the next medal; and with nothing left to take, one's own again.
  const ahead = [
    o.best === null ? T.lapNever : own ? fill(T.beatOwn, { time: lapTime(o.best) }) : null,
    o.best !== null && next ? fill(T.forMedal, { s: num(T, o.best - o.times[next], 2), medal: names[next].toLowerCase() }) : null
  ];
  return screen('gp-side gp-drill', h('div', { class: 'gp-panel' },
    head(o.lap === null ? T.lapNone : lapTime(o.lap), `${placeOf(T, id)} \u00b7 ${T.trial}`, gain === null ? null : h('p', { class: 'gp-big up' }, `\u2212${gain.toFixed(2)}`)),
    o.medal ? h('div', { class: 'gp-tally' }, h('p', { class: `gp-medal ${o.medal} won` }, names[o.medal])) : null,
    ladder(names, null, o.times, o.best, lapTime),
    ahead.map(line => line && h('p', { class: 'gp-ahead' }, line)),
    facts([[T.lapsDriven, o.voided ? `${o.laps} (${fill(T.lapsVoid, { n: o.voided })})` : String(o.laps)], ...(o.best !== null ? [[T.yourBest, lapTime(o.best)]] as [string, string][] : [])]),
    foot(button(T.toMenu, back, 'back'), [button(T.toCircuits, other)], button(T.again, again, 'main'))));
}

/** `level` is what the season was raced at. */
export function seasonEnd(T: Strings, c: Career, level: Difficulty, next: Go, back: Go): HTMLElement {
  const rows = standings(c).map(s => ({ id: s.id, team: s.team, value: String(s.points) }));
  const n = rows.findIndex(r => r.id === PLAYER.id) + 1;
  const { wins, podiums, poles } = honours(c);
  const titles = c.titles + (n === 1 ? 1 : 0);
  const [won, lost] = c.settled ?? [0, 0];
  const now = c.seats[PLAYER.id];
  // For whoever was never near the front this is what the year came to.
  const moved = c.began && c.began !== now ? h('p', { class: `gp-moved ${TEAMS[now].rank < TEAMS[c.began].rank ? 'up' : 'down'}` }, chip(c.began), TEAMS[c.began].name, ' \u2192 ', chip(now), h('strong', {}, TEAMS[now].name)) : null;
  return screen('gp-side', h('div', { class: 'gp-panel' }, head(n === 1 ? T.champion : fill(T.seasonDone, { n }), T.standings, titles ? h('p', {}, `${T.titles} ${titles}`) : null),
    facts([[T.wins, String(wins)], [T.podiums, String(podiums)], [T.poles, String(poles)], ...(wins ? [] : [[T.bestFinish, fill(T.finished, { n: bestOf(c) })]] as Fact[]), ...(won + lost ? [[T.duels, `${won}\u2013${lost}`]] as Fact[] : [])]), moved,
    n === 1 ? h('p', { class: 'gp-ahead' }, level === 'ace' ? T.reignAce : fill(T.reign, { level: T[harder(level)] })) : null,
    field(T, rows, null), foot(button(T.toMenu, back, 'back'), [], button(T.nextYear, next, 'main'))));
}

// ---- the scenes between the race and its table ----

/** The words over a scene. It covers the picture, so a press anywhere goes on. */
const scene = (T: Strings, hands: Hands, cls: string, ...kids: Child[]): HTMLElement =>
  h('section', { class: `gp-screen gp-scene ${cls}` }, h('div', { class: 'gp-lower' }, kids), h('button', { type: 'button', class: 'gp-on' }, { touch: T.tap, pad: T.anyButton, keys: T.anyKey }[hands]));

/** Over the car as it comes to its board: nothing but the way on, since all there is to say has been said. */
export const homeCard = (T: Strings, hands: Hands): HTMLElement => scene(T, hands, 'gp-home', h('h2', { class: 'gp-said' }, T.wayHome));

/** The first three, in the order they stand on the steps. */
export function podiumCard(T: Strings, id: CircuitId, first: { id: string; team: TeamId }[], hands: Hands): HTMLElement {
  const n = first.findIndex(q => q.id === PLAYER.id) + 1;
  return scene(T, hands, 'gp-fete',
    h('div', { class: 'gp-call' }, h('h2', {}, n === 1 ? T.won : T.podium), h('p', {}, placeOf(T, id))),
    h('ol', {}, [2, 1, 3].filter(k => first[k - 1]).map(k => {
      const q = first[k - 1];
      return h('li', { class: `p${k} ${q.id === PLAYER.id ? 'me' : ''}` }, h('b', {}, String(k)), h('span', {}, h('strong', {}, q.id === PLAYER.id ? T.you : driverById(q.id).name), h('small', {}, chip(q.team), TEAMS[q.team].name)));
    })));
}

/** How much of the scale a figure fills, so that the worst car still has something. */
const share = (v: number): number => Math.round(clamp01((v - 0.955) / 0.075) * 100);
const clamp01 = (v: number): number => Math.min(1, Math.max(0.08, v));

/** `from` and `to` are the seat that was left and the one that was won. */
export function seatCard(T: Strings, from: TeamId, to: TeamId, hands: Hands): HTMLElement {
  const bar = (label: string, was: number, now: number): HTMLElement => h('div', { class: 'gp-was' }, h('span', {}, label), h('div', {}, h('i', { style: `width:${share(now)}%` }), h('b', { style: `width:${share(was)}%` })));
  return scene(T, hands, 'gp-seat', h('div', { class: 'gp-call' }, h('h2', {}, T.newSeat), h('p', {}, chip(from), TEAMS[from].name, ' \u2192 ', chip(to), h('strong', {}, TEAMS[to].name)), h('p', { class: 'says' }, saysOf(T, to))),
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

/** A team's car as the player would have it, photographed from the side (`scripts/grandprix/portraits.js`). */
const profile = (id: TeamId): HTMLElement => h('i', { class: 'gp-car', 'aria-hidden': 'true' }, h('i', { style: `background-image:url(${carsUrl});background-position-y:${(TEAM_IDS.indexOf(id) * 100) / (TEAM_IDS.length - 1)}%` }));

/** What there is to say of each in one breath. It has to be true of the numbers in `teams.ts`, which a test holds it to. */
const SAYS: Record<TeamId, keyof Strings> = { albion: 'saysAlbion', didcot: 'saysDidcot', rossa: 'saysRossa', verdant: 'saysVerdant', tyrone: 'saysTyrone', azur: 'saysAzur', emerald: 'saysEmerald', faenza: 'saysFaenza' };
export const saysOf = (T: Strings, id: TeamId): string => T[SAYS[id]];
/** A helmet from the side: shell, stripe and visor. */
const lid = ([shell, stripe]: [string, string]): SVGElement => svg('svg', { viewBox: '0 0 24 20', 'aria-hidden': 'true' },
  svg('path', { d: 'M3 18C0 8 5 1 13 1c6 0 10 5 9 11l-1 6z', fill: shell, stroke: 'rgb(255 255 255 / .55)', 'stroke-width': '1' }), svg('path', { d: 'M4 5.5C9 2 17 2 21.5 7v-2C18 1 9-.5 5.6 3.5z', fill: stripe }), svg('path', { d: 'M2.4 15.5h9l1.4 2.5H3z', fill: stripe }), svg('path', { d: 'M13 7.5h9l.2 5h-7z', fill: '#16171b' }));

/** What stands on the small buttons, drawn with the same pen. */
const sign = (d: string): SVGElement => svg('svg', { viewBox: '0 0 24 24', class: 'gp-sign', 'aria-hidden': 'true' }, svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6 }));
const SIGNS = { back: 'M15.5 3.5 7 12l8.5 8.5', on: 'M8.5 3.5 17 12l-8.5 8.5', closer: 'M10.5 3.5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM15.6 15.6 21 21M7.5 10.5h6M10.5 7.5v6', whole: 'M4 9.5V4h5.5M20 9.5V4h-5.5M4 14.5V20h5.5M20 14.5V20h-5.5', hear: 'M4 9.5v5h3.5L12 19V5L7.500 9.5zM15.500 9q2 3 0 6M18.300 6.500q3.500 5.500 0 11' };

/** The car somebody has, on its own colours, and the way to the others. */
const myCar = (T: Strings, id: TeamId, label: string, go: Go): HTMLElement => h('button', { type: 'button', class: 'gp-mycar', 'aria-label': `${label}: ${TEAMS[id].name}`, style: tints(id), onclick: go }, profile(id), h('span', {}, h('small', {}, T.yourCar), h('b', {}, TEAMS[id].name)), sign(SIGNS.on));
/** The colours a team's car is put in front of: never the one that most of it is painted in. */
const tints = (id: TeamId): string => {
  const { base, second, accent } = TEAMS[id];
  return `--c:${id === 'albion' ? second : base};--d:${second === base || id === 'albion' ? accent : second}`;
};

const TRAIT_WORDS: Record<Trait, keyof Strings> = { top: 'topSpeed', pull: 'pull', grip: 'grip', agile: 'agile', calm: 'calm' };

export interface Showroom {
  el: HTMLElement;
  /** What is turned by hand, and brought nearer. */
  view: HTMLElement;
  /** The car the words are about. */
  set(team: TeamId): void;
  /** The part that is looked at from close by, or the whole of it. */
  near(part: Part): void;
  /** On to the next part, or the one before. */
  beside(by: number): void;
  /** Up and down through what there is to press. False where there was nothing to go on to. */
  focus(by: number): boolean;
  /** The car itself is there to be seen, and not a drawing of it. */
  live(on: boolean, never?: boolean): void;
}
/** One car at a time in its studio, with the row of all eight under it. `take` is nothing for somebody who has only come to look, and `crew` is who drives for a team, which a season changes. */
export function showroom(T: Strings, mine: TeamId, o: { pick(t: TeamId): void; look(part: Part): void; hear: Go; step(by: number): void; take: Go | null; back: Go; crew(t: TeamId): Driver[]; /** What there is to say of a car that cannot be taken. */ why?(t: TeamId): string }): Showroom {
  const words: Record<Exclude<Part, 'whole'>, string> = { nose: T.partNose, cockpit: T.cockpit, engine: T.engine, tail: T.partTail };
  const parts = PARTS.filter((p): p is Exclude<Part, 'whole'> => p !== 'whole');
  const view = h('div', { class: 'gp-view' });
  const [name, says, who, stats] = [h('h2'), h('p', { class: 'says' }), h('p', { class: 'who' }), h('div', { class: 'gp-spec' })];
  // What stays while the figures change, so that a finger or a focus on it stays as well.
  const [bars, versus, power] = [h('div', { class: 'gp-bars5' }), h('p', { class: 'versus' }), h('b')];
  const engine = h('button', { type: 'button', class: 'gp-hear', onclick: o.hear }, h('span', {}, T.engine), power, sign(SIGNS.hear));
  stats.append(versus, bars, engine);
  let part: Part = 'whole';
  const trait = (id: TeamId, k: Trait): HTMLElement => {
    const [now, was, way] = [traitOf(id, k), traitOf(mine, k), against(id, mine, k)];
    const at = (v: number): string => `${Math.round(v * 100)}%`;
    const word = T[TRAIT_WORDS[k]] as string;
    // The one of the five that has a figure anybody knows.
    const kmh = k === 'top' ? Math.round(figure.top(id)) : 0;
    const told = [`${word} ${kmh ? `${kmh} km/h` : at(now)}`, way > 0 ? T.better : way < 0 ? T.worse : ''].filter(Boolean).join(', ');
    return h('div', { class: `gp-trait ${way > 0 ? 'more' : way < 0 ? 'less' : ''}`, role: 'img', 'aria-label': told }, h('span', {}, word), h('div', {}, h('i', { style: `width:${at(way ? Math.min(now, was) : now)}` }), way ? h('b', { style: `left:${at(Math.min(now, was))};width:${at(Math.abs(now - was))}` }) : null), h('em', {}, kmh ? h('b', {}, String(kmh), h('small', {}, ' km/h')) : null, way > 0 ? '\u25b2' : way < 0 ? '\u25bc' : ''));
  };
  const look = h('button', { type: 'button', class: 'gp-btn gp-look', onclick: () => o.look(part === 'whole' ? 'nose' : 'whole') });
  const swatches = TEAM_IDS.map(id => h('button', { type: 'button', class: `gp-swatch ${id === mine ? 'mine' : ''}`, 'aria-label': id === mine ? `${TEAMS[id].name}, ${T.yourCar}` : TEAMS[id].name, style: tints(id), onclick: () => o.pick(id) }, profile(id), id === mine ? h('small', {}, T.yourCar) : null));
  const close = parts.map(p => h('button', { type: 'button', onclick: () => o.look(p) }, words[p]));
  const arrow = (by: number): HTMLElement => h('button', { type: 'button', class: `gp-go ${by < 0 ? 'before' : 'after'}`, 'aria-label': by < 0 ? T.carBefore : T.carAfter, onclick: () => o.step(by) }, sign(by < 0 ? SIGNS.back : SIGNS.on));
  const take = o.take && button(T.takeCar, o.take, 'main');
  const why = take ? null : h('p', { class: 'gp-why', 'aria-live': 'polite' });
  const el = screen('gp-show gp-drawn', view, h('div', { class: 'gp-tells', 'aria-live': 'polite' }, name, says, who), corner(), stats, h('div', { class: 'gp-deck' }, arrow(-1), arrow(1),
    h('div', { class: 'gp-swatches', role: 'group', 'aria-label': T.theCars }, swatches), h('div', { class: 'gp-closeups', role: 'group', 'aria-label': T.closer }, close),
    foot(button(T.back, o.back, 'back'), [look, why], take)));
  const near = (to: Part): void => {
    part = to;
    el.classList.toggle('gp-near', to !== 'whole');
    look.replaceChildren(sign(to === 'whole' ? SIGNS.closer : SIGNS.whole), to === 'whole' ? T.closer : T.partWhole);
    close.forEach((b, k) => b.setAttribute('aria-pressed', String(parts[k] === to)));
  };
  near('whole');
  // Where they stand in one row, the one that is on is brought into it.
  const reach = (): void => {
    const b = swatches.find(s => s.classList.contains('on')), row = b?.parentElement;
    // The row alone: \`scrollIntoView\` would push the whole screen along with it.
    if (b && row) row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2;
  };
  return {
    el, view, near,
    set(id) {
      name.textContent = TEAMS[id].name;
      says.textContent = saysOf(T, id);
      who.replaceChildren(...o.crew(id).map(d => h('span', {}, lid(d.helmet), d.id === PLAYER.id ? T.you : d.name)));
      versus.textContent = id === mine ? T.yourCar : fill(T.versus, { name: TEAMS[mine].name });
      bars.replaceChildren(...TRAITS.map(k => trait(id, k)));
      if (take) take.textContent = id === mine ? T.keepCar : T.takeCar;
      if (why) why.textContent = o.why?.(id) ?? '';
      power.textContent = `V${TEAMS[id].engine}`;
      engine.setAttribute('aria-label', `${T.hear}: V${TEAMS[id].engine}`);
      view.replaceChildren(profile(id));
      el.setAttribute('style', tints(id));
      swatches.forEach((b, n) => {
        b.classList.toggle('on', TEAM_IDS[n] === id);
        b.setAttribute('aria-pressed', String(TEAM_IDS[n] === id));
      });
      // Whoever goes along the row by its keys stands on the car that is on, or the next press is for another.
      if (swatches.some(b => b === document.activeElement)) swatches[TEAM_IDS.indexOf(id)].focus({ preventScroll: true });
      reach();
    },
    beside: by => o.look(parts[(parts.indexOf(part as Exclude<Part, 'whole'>) + by + parts.length) % parts.length]),
    focus(by) {
      const row = part === 'whole' ? [engine, swatches.find(b => b.classList.contains('on'))] : [close[parts.indexOf(part as Exclude<Part, 'whole'>)]];
      const all = [...row, ...el.querySelectorAll<HTMLElement>('.gp-row button')].filter(b => b && !(b === look && el.classList.contains('gp-drawn'))) as HTMLElement[];
      const at = all.indexOf(document.activeElement as HTMLElement);
      const to = all[at < 0 ? all.length - 1 : at + by];
      to?.focus({ preventScroll: true });
      return Boolean(to);
    },
    live(on, never = false) {
      el.classList.toggle('gp-drawn', !on);
      el.classList.toggle('gp-plain', !on && never);
      if (on) reach();
    }
  };
}

export interface Shelf {
  best: Partial<Record<CircuitId, number>>;
  /** The player's best stop at each, once there is one. */
  stops?: Record<string, number>;
  finish: Partial<Record<CircuitId, number>>;
  /** And at which level, so that a circuit won on one still has something left on the next. */
  places?: Partial<Record<CircuitId, Places>>;
  won: Partial<Record<CircuitId, Medal>>;
  /** Where a race is on offer, whether it will be a wet one there: the dice are thrown as a circuit is looked at. */
  wet?(id: CircuitId): boolean;
  /** Medal times, for time attack: worked out when a circuit is first looked at. */
  times: ((id: CircuitId) => Promise<Record<Medal, number>>) | null;
  /** It is the pit stop that is driven for them and not the lap: what there is to say of it. */
  drill?: string;
  /** The car it will be driven in, and the way to another. */
  car?: { team: TeamId; go: Go };
  /** A race and its settings, and the practice of a stop for somebody who has not heard of them. */
  race?: { set: Settings; change: Go; drill: Go; who?: Go };
}
const METALS = ['gold', 'silver', 'bronze'];
/** Sixteen circuits, and what there is to know about the one in hand. */
export function circuits(T: Strings, title_: string, shelf: Shelf, chosen: CircuitId, look: (id: CircuitId) => void, go: (id: CircuitId) => void, back: Go): HTMLElement {
  const names: Record<Medal, string> = { gold: T.medalGold, silver: T.medalSilver, bronze: T.medalBronze };
  const { best, finish, won, times, race, car } = shelf;
  const put_ = (v: number): string => (shelf.drill ? `${num(T, v, 2)} s` : lapTime(v));
  let now = chosen;
  const map = h('div', { class: 'gp-plan' });
  const name = h('h3');
  const info = h('div');
  const prizes = h('div', { class: 'gp-prizes' });
  const drill = race && button(T.drillFirst, race.drill);
  const start = button(times ? T.drive : T.race, () => go(now), 'main');
  let news: HTMLElement[] = [];
  const open = (id: CircuitId): void => {
    now = id;
    look(id);
    map.replaceChildren(circuitMap(id, 'gp-map'));
    name.textContent = placeOf(T, id);
    const at = finish[id];
    info.replaceChildren(facts([
      [T.length, `${num(T, trackLength(id) / 1000, 2)} km`, 'least'],
      ...(shelf.wet ? [[T.weather, shelf.wet(id) ? T.wet : T.dry, 'sky']] as Fact[] : []),
      ...(!times && at ? [[T.bestFinish, placed(at, shelf.places?.[id]), 'place']] as Fact[] : []),
      // A record there is none of yet is only worth a line where it is what one has come for.
      ...(best[id] || times ? [[T.yourBest, best[id] ? put_(best[id]) : '\u2013']] as Fact[] : []),
      ...(shelf.stops?.[id] ? [[T.bestStop, `${num(T, shelf.stops[id], 2)} s`, 'least']] as Fact[] : [])]), ...(news = race ? stopNews(T, race.set, planOf(T, race.set.toll, race.set.laps)) : []));
    if (drill) drill.hidden = !news.length;
    if (!times) return;
    const put = (list: Record<Medal, number> | null): void => prizes.replaceChildren(...MEDALS.map(([m]) => h('p', { class: `gp-medal ${m} ${won[id] === m ? 'won' : ''}` }, names[m], h('b', {}, list ? put_(list[m]) : '\u2026'))));
    put(null);
    void times(id).then(list => now === id && put(list));
  };
  /** The best place at each level, in words, and by itself in front where nobody wrote down at which level that was. */
  const placed = (at: number, by: Places = {}): Child[] => {
    const known = Object.values(by);
    return [at < Math.min(...known) ? `${fill(T.finished, { n: at })} ` : '', ...(known.length ? LEVELS.map(d => h('span', { class: 'gp-at' }, h('small', {}, T[d]), ` ${by[d] ? fill(T.finished, { n: by[d] }) : '\u2013'} `)) : [])];
  };
  const cards = SEASON.map(id => {
    const b = h('button', { type: 'button', class: `gp-card ${id === chosen ? 'on' : ''}`, 'aria-pressed': String(id === chosen) },
      circuitMap(id, ''), h('strong', {}, placeOf(T, id)),
      won[id] && times ? h('span', { class: `gp-medal ${won[id]}` }, names[won[id]])
        // The best place there so far, so that sixteen of them are something to fill.
        : finish[id] ? h('span', { class: finish[id] <= 3 ? `gp-medal ${METALS[finish[id] - 1]}` : '' }, fill(T.finished, { n: finish[id] })) : h('span', {}, CIRCUITS[id].country));
    b.addEventListener('click', () => {
      cards.forEach(o => (o.classList.toggle('on', o === b), o.setAttribute('aria-pressed', String(o === b))));
      open(id);
    });
    return b;
  });
  open(chosen);
  requestAnimationFrame(() => cards[SEASON.indexOf(chosen)].scrollIntoView({ block: 'nearest' }));
  return screen('gp-solid', h('div', { class: 'gp-panel' },
    head(title_, T.pickCircuit, car && myCar(T, car.team, T.pickCar, car.go)),
    h('div', { class: 'gp-shelf' }, h('div', { class: 'gp-circuits' }, cards),
      h('div', { class: 'gp-brief' }, map, name, info, times ? prizes : null, shelf.drill ? h('p', { class: 'gp-note' }, shelf.drill) : null, race ? raceOptions(T, race.set, () => {
        race.change();
        open(now);
      }, undefined, race.who) : null)), foot(button(T.back, back, 'back'), [drill], start)));
}

type Of<V> = [V, string | (() => string)][];
const laps = (T: Strings): Of<number> => [3, 5, 10].map(n => [n, fill(T.lapsN, { n })]);
const levels = (T: Strings): Of<Difficulty> => LEVELS.map(d => [d, T[d]]);
const tolls = (T: Strings): Of<Settings['toll']> => [['none', T.off], ['tyres', T.on], ['damage', T.wearDamage]];

/**
 * The choices that change a race the most, offered where the race is chosen: buttons that step through their values, and are at once
 * what there is to know of them. What is chosen counts for a season and a single race alike. A season knows its weather: `wet`.
 */
export function raceOptions(T: Strings, s: Settings, change: () => void, wet?: () => boolean, who?: Go): HTMLElement {
  const all: (() => void)[] = [];
  const row = <K extends keyof Settings>(label: string, key: K, of: Of<Settings[K]>, said: (now: string) => [string, string] = now => [label, now]): HTMLElement => {
    const [name, value] = [h('span'), h('small')];
    all.push(() => {
      const now = of.find(o => o[0] === s[key])?.[1] ?? '';
      [name.textContent, value.textContent] = said(typeof now === 'string' ? now : now());
    });
    return h('button', { type: 'button', class: 'gp-btn', onclick: () => {
      s[key] = of[(of.findIndex(o => o[0] === s[key]) + 1) % of.length][0];
      change();
      all.forEach(f => f());
    } }, name, value);
  };
  const el = h('div', { class: 'gp-extras' }, row(T.difficulty, 'difficulty', levels(T)), row(T.raceLaps, 'laps', laps(T)),
    row(T.weather, 'weather', [['auto', () => (wet ? `${T.weatherAuto}: ${(wet() ? T.wet : T.dry).toLowerCase()}` : T.weatherAuto)], ['dry', T.weatherDry], ['wet', T.weatherWet]]),
    row(T.tyreWear, 'toll', tolls(T), now => {
      const plan = planOf(T, s.toll, s.laps).toLowerCase();
      return plan ? [`${T.tyreWear}: ${now.toLowerCase()}`, `${T.pitPlan}: ${plan}`] : [T.tyreWear, now];
    }));
  all.forEach(f => f());
  if (who) el.append(whoButton(T, s, who));
  return el;
}

/** Every setting there is, each with all it can be in view. From a race that is on hold what counts at once comes first, and `resume` is the way back to it. */
export function options(T: Strings, s: Settings, change: () => void, back: Go, resume?: Go, who?: Go): HTMLElement {
  const flag = <K extends keyof Settings>(label: string, key: K): HTMLElement => {
    const b = h('button', { type: 'button', class: 'gp-set gp-flag', role: 'switch' }, h('span', {}, label), h('i', { 'aria-hidden': 'true' }));
    const show = (): void => b.setAttribute('aria-checked', String(s[key]));
    b.addEventListener('click', () => {
      (s[key] as boolean) = !s[key];
      show();
      change();
    });
    show();
    return b;
  };
  const pick = <K extends keyof Settings>(label: string, key: K, of: [Settings[K], string][]): HTMLElement => {
    const all = of.map(([v, name]) => h('button', { type: 'button', onclick: () => {
      s[key] = v;
      show();
      change();
    } }, name));
    const show = (): void => all.forEach((b, k) => b.setAttribute('aria-pressed', String(of[k][0] === s[key])));
    show();
    return h('div', { class: 'gp-set', role: 'group', 'aria-label': label }, h('span', {}, label), h('div', { class: 'gp-segs' }, all));
  };
  const group = (name: string, note: string, ...kids: HTMLElement[]): HTMLElement => h('section', { class: 'gp-group' }, h('h3', {}, name, note ? h('small', {}, note) : null), kids);
  const aid = (label: string, key: 'autoBrake' | 'steady'): HTMLElement => pick(label, key, [['off', T.off], ['wet', T.inRain], ['on', T.on]]);
  const now = resume ? T.atOnce : '';
  const race = group(T.race, resume ? T.fromNext : '', pick(T.difficulty, 'difficulty', levels(T) as [Difficulty, string][]), pick(T.laps, 'laps', [[3, '3'], [5, '5'], [10, '10']]),
    pick(T.weather, 'weather', [['auto', T.weatherAuto], ['dry', T.weatherDry], ['wet', T.weatherWet]]), pick(T.tyreWear, 'toll', tolls(T) as [Settings['toll'], string][]));
  const help = group(T.groupHelp, now, flag(T.line, 'line'), aid(T.autoBrake, 'autoBrake'), aid(T.steady, 'steady'), flag(T.autoGas, 'autoGas'), flag(T.apexes, 'apexes'), pick(T.gears, 'manual', [[false, T.auto], [true, T.manual]]));
  const look = group(T.groupLook, now, pick(T.view, 'view', [['chase', T.chase], ['low', T.lowView], ['pod', T.pod], ['cockpit', T.cockpit]]), pick(T.quality, 'quality', [['auto', T.autoLevel], ['low', T.low], ['medium', T.medium], ['high', T.high]]),
    flag(T.rear, 'rear'), flag(T.shine, 'shine'));
  // The keyboard begins at the first setting, not at the button for the next song. From a race it begins at the way back to it.
  if (!resume) race.querySelector('[aria-pressed=true]')?.setAttribute('data-first', '');
  return screen('gp-solid', h('div', { class: 'gp-panel' }, head(T.options, '', corner()), jukebox(), who ? whoButton(T, s, who) : null,
    h('div', { class: 'gp-groups' }, resume ? [help, look, race] : [race, help, look]),
    foot(button(T.back, back, 'back'), [], resume && button(T.resume, resume, 'main'))));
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

/** An iPhone gives a page the whole screen only when it is started from the home screen, which nobody would guess; not to be said to somebody who did that, nor where the page is inside another. */
export const wantsHome = (nav: Pick<Navigator, 'userAgent'> & { standalone?: boolean } = navigator, inside = window.self !== window.top): boolean =>
  /iPhone|iPod/.test(nav.userAgent) && !nav.standalone && !inside;

/** `on` is where somebody who has read it goes next. */
export function howTo(T: Strings, hands: Hands, back: Go, on?: { label: string; go: Go; drill: Go }): HTMLElement {
  const keys: [string, string][] = [
    [`\u2190 \u2192 ${T.orWord} ${keyName('KeyA')} ${keyName('KeyD')}`, T.kSteer], [`\u2191 ${T.orWord} ${keyName('KeyW')}`, T.kGas], [`\u2193 ${T.orWord} ${keyName('KeyS')}`, T.kBrake], [`${T.space} ${T.orWord} Shift`, T.kBoost], [keyName('KeyT'), T.kPit], [`${keyName('KeyQ')} ${keyName('KeyE')}`, T.kGears], [keyName('KeyC'), T.kView], [keyName('KeyB'), T.kBehind], [keyName('KeyR'), T.kReset], ['Esc', T.kPause]
  ];
  const names = (a: Action): string => PAD[a].map(k => PAD_NAMES[k]).join(' ');
  const buttons: [string, string][] = [
    [T.leftStick, T.kSteer], [`${T.dpad} ${names('left')} ${names('right')}`, T.kSteer], [names('gas'), T.kGas], [names('brake'), T.kBrake], [names('boost'), T.kBoost], [`${T.dpad} ${names('pit')}`, T.kPit],
    [`${names('down')} ${names('up')}`, T.kGears], [names('view'), T.kView], [`${names('behind')}, ${T.rightStick} \u2193`, T.kBehind], [names('restart'), T.kReset], [names('pause'), T.kPause]
  ];
  const listed = (list: [string, string][]): HTMLElement => h('dl', { class: 'gp-keys' }, list.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  const board = listed(keys);
  // The menus' own four are said once underneath: they are not what anybody drives with.
  const menus = fill(T.padMenus, { a: PAD_NAMES[MENU.pick], b: PAD_NAMES[MENU.back], lb: PAD_NAMES[MENU.before], rb: PAD_NAMES[MENU.after] });
  const pad = h('div', {}, listed(buttons), h('p', { class: 'gp-note' }, menus));
  // A phone that has never had a key pressed on it is not told what its keys do.
  const typed = hands === 'keys' || !handheld();
  const more = (name: string, ...kids: Child[]): HTMLElement => h('details', { class: 'gp-more' }, h('summary', {}, name), kids);
  const card = (kind: 'boost' | 'slide' | 'pits', name: string, text: string): HTMLElement => h('div', { class: 'gp-lesson' }, lesson(kind), h('h3', {}, name), h('p', {}, text));
  const pit = hands === 'keys' ? keyName('KeyT') : hands === 'pad' ? fill(T.padPit, { sign: padName('pit') }) : T.btnPit;
  return screen('gp-solid', h('div', { class: 'gp-panel gp-how' }, head(T.how),
    h('div', { class: 'gp-lead' }, h('div', { class: 'gp-col' }, hands === 'touch' ? thumbs(T) : hands === 'pad' ? pad : board),
      h('div', { class: 'gp-lessons' }, card('boost', T.kBoost, T.boostNote), card('slide', T.howSlides, T.slideShort), card('pits', T.howPits, fill(T.pitsShort, { key: pit })))),
    wantsHome() && h('p', { class: 'gp-note' }, T.homeScreen),
    h('div', { class: 'gp-col', style: 'gap:6px' },
      more(T.howStart, h('p', {}, T.howStartNote)), more(T.howDuel, h('p', {}, T.howDuelNote), h('p', {}, T.startsNote), h('p', {}, fill(T.pointsNote, { points: POINTS.join(', ') }))), more(T.howPits, h('p', {}, `${fill(T.pitsNote, { key: pit })} ${T.seasonStops}`), h('p', {}, T.softNote)), more(T.howSlides, h('p', {}, T.slideNote)), more(T.howCuts, h('p', {}, T.cutNote)), more(T.howWet, h('p', {}, T.wetNote)), more(T.toll, h('p', {}, T.damageNote)),
      more(T.howControls, hands === 'keys' ? h('p', {}, T.touchNote) : typed && board, hands === 'pad' ? h('p', {}, T.touchNote) : pad)),
    h('div', { class: 'gp-credits' }, h('h3', {}, T.credits), h('p', {}, h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, T.mapCredit)),
      h('details', {}, h('summary', {}, `${T.musicCredit}: ${fill(T.musicList, { n: MUSIC_CREDITS.flatMap(q => q.titles).length, m: MUSIC_CREDITS.length })}`),
        MUSIC_CREDITS.map(({ name, link, licence: [terms, text], titles }) => h('p', {}, `“${titles.join('”, “')}” `, h('a', { href: link, target: '_blank', rel: 'noopener' }, `${name} (${new URL(link).host.replace('www.', '')})`), ', ', h('a', { href: text, target: '_blank', rel: 'noopener' }, terms))), h('p', {}, T.musicCut)),
      h('p', {}, `${T.engineCredit}: `, h('a', { href: ENGINE_CREDIT.source, target: '_blank', rel: 'noopener' }, `${ENGINE_CREDIT.text} (freesound.org)`), ', ', h('a', { href: ENGINE_CREDIT.licence, target: '_blank', rel: 'noopener' }, 'CC BY 4.0'), `; ${ENGINE_CREDIT.free}, ${T.engineFree}. ${T.engineCut}`),
      h('p', {}, `${T.voiceCredit}: `, h('a', { href: GO_CREDIT.source, target: '_blank', rel: 'noopener' }, `${GO_CREDIT.text} (freesound.org)`), ', ', h('a', { href: GO_CREDIT.licence, target: '_blank', rel: 'noopener' }, 'CC BY 4.0'), `. ${T.voiceCut}`),
      h('p', {}, `${T.motionCredit}: ${MOTION_CREDIT}`),
      h('p', {}, h('a', { href: noticesUrl, target: '_blank', rel: 'noopener' }, T.allCredits))),
    foot(button(T.back, back, 'back'), [on && button(T.drillGo, on.drill)], on && button(on.label, on.go, 'main'))));
}

export function pause(T: Strings, note: string, live: boolean, resume: Go, restart: Go, opts: Go, quit: Go, photo?: Go, leave = T.quit): HTMLElement {
  return dialog('dialog', screen('gp-shade', corner(), h('div', { class: 'gp-panel' }, h('h2', { style: 'font-size:clamp(40px, 10vmin, 72px)' }, T.paused), note ? h('p', { class: 'gp-note' }, note) : null, jukebox(),
    foot(button(leave, quit), [live ? button(T.restart, restart) : null, button(T.options, opts), photo ? button(T.photo, photo) : null], button(T.resume, resume, 'main')))));
}
/** Over a race that is held: nothing but the row at the foot, and the picture to take hold of. */
export function photo(T: Strings, fov: number, [least, most]: readonly [number, number], o: { lens(fov: number): void; save: Go; back: Go }): { el: HTMLElement; view: HTMLElement; saved(): void; set(fov: number): void } {
  const view = h('div', { class: 'gp-view' });
  const save = button(T.savePhoto, o.save, 'main');
  // To the right is closer, so the numbers run the other way.
  const slide = h('input', { type: 'range', min: String(least), max: String(most), step: '0.5', oninput: (e: Event) => o.lens(least + most - Number((e.target as HTMLInputElement).value)) }) as HTMLInputElement;
  const set = (v: number): void => void (slide.value = String(least + most - v));
  set(fov);
  return {
    el: screen('gp-photo', h('h2', { class: 'gp-said' }, T.photo), view, foot(button(T.back, o.back, 'back'), [h('label', { class: 'gp-lens' }, h('span', {}, T.lens), slide)], save)), view,
    set,
    saved() {
      save.textContent = T.photoSaved;
      setTimeout(() => (save.textContent = T.savePhoto), 1600);
    }
  };
}
