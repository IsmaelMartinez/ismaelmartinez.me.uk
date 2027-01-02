/** What the driver reads while driving. The DOM is built once; frames only change text and transforms that moved. */
import { h, svg, outline, lapTime, delta, fill, isDark, num } from './dom';
import type { Strings } from './strings';
import { IDLE, REDLINE } from './car';
import { gapTo } from './track';
import { createTeller, type Kind, type Line, type More, type Tone } from './tell';
import { ROWS } from './layout';
import { BOARD, brakeFor, calls, counts, crewTime, flagged, helped, LAUNCH, MARKS, limited, revsOf, takenOn, timeGap, type Mark, type PitStop, type Session, type Visit } from './race';
import { TEAMS, PLAYER } from './teams';
import { WHEELS, type Part } from './damage';
import { workClock } from './change';
import { createContest, createOutlook, forecast, type Contest } from './forecast';

/** A time on the board of a session against the clock. */
export interface Aim {
  label: string;
  time: number;
  /** A medal's name, or nothing. */
  kind?: string;
  /** The one being driven for. */
  on?: boolean;
  /** Had already. */
  won?: boolean;
}
export interface Billing {
  /** What kind of session it is, where there is no place to show. */
  title?: string;
  aims?: Aim[];
  /** The best there has been, s, where it stands beside the clock. */
  best?: number | null;
  /** Explain the start. */
  tip?: boolean;
  /** Explain the box. */
  box?: boolean;
  /** Explain how to leave it. */
  leave?: boolean;
}

/** What can light up for a moment in place of a word: the figure it is about. A number is a car, by its row in the table. */
export type Spot = 'place' | 'stops' | 'boost' | 'revs' | 'lim' | Part | number;

/** What the button for the pits says and does: asked for, on, and the words on it. */
export interface Call {
  ask: boolean;
  on: boolean;
  soft: boolean;
  text: string;
}
export interface Hud {
  el: HTMLElement;
  bind(s: Session, rival: string | null, more?: Billing): void;
  /** New times to beat. */
  aim(aims: Aim[]): void;
  /** `live` is how far the lap is up or down on the best one at this very spot. */
  update(s: Session, now: number, live?: number | null): void;
  /** Something for the one line there is; see `tell.ts` for whose it is. */
  tell(kind: Kind, text: string, more?: More): void;
  /** The same for as long as it is held up; an empty one takes it down. */
  hold(kind: Kind, text: string, more?: More): void;
  unsay(kind: Kind): void;
  hush(): void;
  /** In the middle and large, for when the car drives itself. */
  shout(text: string): void;
  flash(spot: Spot, good: boolean): void;
  /** What to press for the boost, the pits and the throttle on the device in hand; nothing where it is a button of its own. */
  keys(boost: string, pit: string, gas: string): void;
  /** What a press of the pits' key does, and whether it is wanted. */
  call(c: Call): void;
  /** The boost wants to be found. */
  coax(on: boolean): void;
  /** The place the crew have just said out loud: the tag beside the place says the same from then on. */
  foresee(n: number): void;
  /** The place a lap this far through would have earned. */
  placed(n: number): void;
  sector(time: number, d: number | null): void;
  /** A figure in the place of the sector's time, and the time of a lap in the clock's. */
  note(text: string, tone: Tone, last?: number): void;
  lap(time: number, kind: '' | 'good' | 'gold' | 'lost'): void;
  /** Everything but the large words out of the picture, for the films. */
  film(on: boolean): void;
}

const LAMPS = 5;
const TYRE = 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 6a4 4 0 1 1 0 8 4 4 0 0 1 0-8z';
const BOLT = 'M15 0 3 14h7L8 24 21 9h-8z';
/** Where on the gauge of the box a car that many metres past its marks is, 0 to 1: the last metre has as much room as the twenty before it. */
const onBar = (m: number): number => Math.min(1, Math.max(0, (Math.asinh(m / MARKS.good) + 4.2) / 5.9));
/** Seconds what came of stopping is there to be read, and seconds before the board goes up that the revs are wanted. */
const TOLD = 1.7;
/** Seconds the card says where a brake pressed just now will leave the car. */
const TAPPED = 0.6;
const REVS = 2.5;
/** Seconds a figure is lit for, and a time stands in for the one that is running. */
const LIT = 1.2;
const STANDS = 2.6;

/** Seconds lost before the line that are worth telling of: a slower car than the one it is measured by loses two tenths there whatever is done. */
const DAWDLED = 0.3;
/** The parts of a visit as four small marks: green for as good as it gets, red for time thrown away. Shape says it as well as colour, or, where it is known, how much. */
export const markChips = (T: Strings, { marks, cost }: Pick<Visit, 'marks' | 'cost'>): HTMLElement[] =>
  ([marks.line !== 'bad' && (cost.way ?? 0) >= DAWDLED ? [T.wayIn, 'fair', cost.way] : [T.mLine, marks.line, cost.line], [T.mBox, marks.box, cost.box], [T.mAway, marks.away, 0], [T.mExit, marks.exit, 0]] as [string, Mark, number][]).filter(([, m]) => m).map(([name, m, by]) => h('span', { class: m }, m !== 'good' && by >= 0.05 ? null : h('i', { 'aria-hidden': 'true' }, { good: '\u2713', fair: '\u2013', bad: '\u2715', '': '' }[m]), name, m !== 'good' && by >= 0.05 ? ` +${num(T, by, 1)}` : '', h('small', { class: 'gp-said' }, `: ${{ good: T.mGood, fair: T.mFair, bad: T.mBad, '': '' }[m]}`)));

/** Seconds of a race in which everybody is close and nobody has to be told, metres from middle to middle at which the glow begins and at which it is whole, with the other's nose level with the rear wheels, and how strong it is then. */
const CROWDED = 5;
const [GLOWS, LEVEL] = [8, 4];
const HALF = 0.5;
const near: [number, number, number] = [0, 0, 0];
/** Somebody beside the player or all but, where they cannot be seen: on the left, right behind and on the right, 0 to `HALF`. The same three figures every time. */
export function glowing(s: Session): typeof near {
  near.fill(0);
  const me = s.cars[s.player];
  if (s.phase === 'grid' || s.time < CROWDED || me.finished) return near;
  for (let k = 0; k < s.cars.length; k++) {
    if (k === s.player) continue;
    const { place } = s.cars[k];
    const g = gapTo(place.s, me.place.s, s.track.length);
    if (g < -2 || g > GLOWS) continue;
    const side = place.d - me.place.d;
    const at = side < -1.3 ? 0 : side > 1.3 ? 2 : 1;
    near[at] = Math.max(near[at], HALF * Math.min(1, (GLOWS - g) / (GLOWS - LEVEL)));
  }
  return near;
}

/** A row of the table. */
interface Row {
  p: HTMLElement;
  n: HTMLElement;
  name: HTMLElement;
  gap: HTMLElement;
}
const nameOf = (name: string): string => name.split(' ').at(-1)!;

export function createHud(T: Strings): Hud {
  const put = (e: Element, v: string): void => {
    if (e.textContent !== v) e.textContent = v;
  };
  /** What was last written, so that nothing is said twice: even the same again has the page work out how it looks. */
  const wrote = new WeakMap<HTMLElement, string>();
  const style = (e: HTMLElement, name: 'transform' | 'opacity', v: string): void => {
    if (wrote.get(e) === v) return;
    wrote.set(e, v);
    e.style[name] = v;
  };
  /** A block of its own, on its spot in the layout. */
  const block = (box: string, name: string, ...kids: (Element | Element[])[]): HTMLElement => h('div', { class: name, 'data-box': box }, ...kids);

  /** One small shape in place of a word. */
  const sign = (d: string): SVGElement => svg('svg', { viewBox: '0 0 24 24' }, svg('path', { d }));

  // ---- who and where ----
  const place = h('b');
  const of = h('span');
  // What the place is worth: where the car would come out of the pits, and where the stops still to be made would leave it.
  const fore = h('em', { class: 'gp-fore', hidden: true });
  const title = h('span', { class: 'gp-mode' });
  const pos = block('place', 'gp-place', place, of, title, fore);
  const line = (): Row => {
    const n = h('i');
    const name = h('span');
    const gap = h('b');
    return { p: h('p', {}, n, name, gap), n, name, gap };
  };
  // The field where there is room for it, and where there is not, the three that matter. The rival is always in it.
  const rows = Array.from({ length: ROWS.desk }, line);
  const few = Array.from({ length: ROWS.phone }, line);
  const tower = h('div', { class: 'gp-tower' }, rows.map(r => r.p));
  const strip = h('div', { class: 'gp-strip' }, few.map(r => r.p));
  const board = h('div', { class: 'gp-aims' });
  const table = block('table', 'gp-rows', tower, strip, board);

  // ---- the time ----
  const clock = h('b');
  const times = block('clock', 'gp-clock', clock);
  const lap = h('span');
  const split = h('b');
  const laps = block('lap', 'gp-lap', lap, split);
  const mini = block('map', 'gp-mini');

  // ---- the start: five lamps, and the revs that will win it ----
  const lamps = Array.from({ length: LAMPS }, () => h('i'));
  const needle = h('i');
  const tip = h('p', {}, T.startTip);
  const start = h('div', { class: 'gp-start', hidden: true }, h('div', { class: 'lamps' }, lamps),
    h('div', { class: 'band' }, h('span', { style: `left:${LAUNCH[0] * 100}%;right:${100 - LAUNCH[1] * 100}%` }), needle), tip);

  // ---- the box, in the mirror's place: how far it is to the marks and where the car would stop, then what the crew are at, then the revs to leave with ----
  const green = (from: number, to: number, kind = ''): HTMLElement => h('span', { class: kind, style: `left:${from * 100}%;right:${100 - to * 100}%` });
  const far = h('b');
  const stops = h('i');
  const marks = h('div', { class: 'band marks' }, green(onBar(-MARKS.good), onBar(MARKS.good)), green(onBar(-MARKS.perfect), onBar(MARKS.perfect), 'best'), stops);
  const spin = h('i');
  const gate = h('div', { class: 'band' }, green(LAUNCH[0], LAUNCH[1]), spin);
  const work = h('div', { class: 'jobs' });
  const gauge = block('mirror', 'gp-box', far, work, marks, gate);
  gauge.hidden = true;

  // ---- the car, all of it in one strip ----
  const bit = (tag: string, at: Record<string, string | number>): SVGElement => svg(tag, at);
  const parts: Record<Part, SVGElement> = {
    frontWing: bit('path', { d: 'M4 8 Q22 0 40 8 L40 13 Q22 8 4 13Z' }), rearWing: bit('rect', { x: 9, y: 82, width: 26, height: 8 }),
    fl: bit('rect', { x: 2, y: 20, width: 9, height: 18, rx: 2 }), fr: bit('rect', { x: 33, y: 20, width: 9, height: 18, rx: 2 }),
    rl: bit('rect', { x: 0, y: 59, width: 11, height: 19, rx: 2 }), rr: bit('rect', { x: 33, y: 59, width: 11, height: 19, rx: 2 }),
    engine: bit('path', { d: 'M17 54 H27 L25 78 H19Z' })
  };
  const shape = svg('svg', { viewBox: '-1 0 46 92', class: 'car' }, svg('path', { d: 'M20 10 H24 L28 40 L33 46 V56 H27 L25 82 H19 L17 56 H11 V46 L16 40Z', fill: 'rgb(245 242 233 / .35)' }), ...Object.values(parts));
  const speed = h('b', { class: 'speed' });
  const gear = h('span', { class: 'gear' });
  const lim = h('em', { class: 'lim', hidden: true }, T.limiter);
  const revs = h('div', { class: 'revs' }, Array.from({ length: 16 }, () => h('i')), lim);
  const boostBar = h('i');
  const boostKey = h('kbd');
  const boost = h('div', { class: 'boost' }, sign(BOLT), h('div', {}, boostBar), boostKey);
  const wear = h('i');
  const tyre = h('div', { class: 'wear' }, sign(TYRE), h('div', {}, wear));
  const pitKey = h('kbd');
  const pitWord = h('span');
  const tag = h('div', { class: 'tag' }, pitKey, pitWord);
  const car = block('car', 'gp-strip-car', shape, speed, gear, h('div', { class: 'bars' }, revs, boost, tyre), tag);

  // ---- words, and whoever is beside or behind ----
  const says = h('div', { class: 'gp-say', role: 'status', 'data-box': 'line' });
  const big = h('p', { class: 'gp-shout', role: 'status' });
  const arrows = [h('i'), h('i', { 'data-box': 'mirror' }), h('i')];
  const close = h('div', { class: 'gp-close', 'aria-hidden': 'true' }, arrows);
  const el = h('div', { class: 'gp-hud' }, close, pos, table, times, laps, mini, car, start, gauge, says, big);

  const teller = createTeller();
  /** The line that is up, as it was written. */
  let said: Line | null = null;
  let contest = createContest();
  let dots: SVGElement[] = [];
  let rival = -1;
  let slow = 0;
  let fast = 0;
  let beats = 0;
  let lit = -1;
  let [splitUntil, clockUntil] = [0, 0];
  /** The lap that has been said to be void. */
  let told = -1;
  let towed = 0;
  let coaxing = false;
  let clockNow = 0;
  let off = 0;
  let stop: PitStop | null = null;
  let drill = false;
  let tappedAt = -9;
  /** A visit to the pits is told in seconds. */
  const clockOf = (t: number): string => (drill ? t.toFixed(2) : lapTime(t));
  let leaves = true;
  let gas = '';
  let outlook = createOutlook();
  let taught = true;
  /** The place told beside the place, the one that wants to be, for how many looks, and until when the last change of it is lit. */
  let foreseen = { kind: '', n: 0, next: 0, looks: 0, until: 0 };
  let tasks: { el: HTMLElement; seconds: number }[] = [];
  const lights = new Map<Spot, { until: number; good: boolean }>();
  /** The class of whatever is lit up, for as long as it is. */
  const glow = (spot: Spot): string => {
    const q = lights.get(spot);
    return q && clockNow < q.until ? (q.good ? 'lit up' : 'lit down') : '';
  };
  const dress = (e: Element, base: string, spot: Spot): void => {
    const c = `${base} ${glow(spot)}`.trim();
    if (e.getAttribute('class') !== c) e.setAttribute('class', c);
  };
  /** A tyre, a wing or a spanner, for where there is no room for the word. */
  const icon = (name: string): SVGElement => sign(name === T.tyres || name === T.wheel ? TYRE : name === T.engine ? 'M21 7a6 6 0 0 1-8 6l-7 8-3-3 8-7a6 6 0 0 1 7-8l-4 4 3 3z' : 'M2 6h3v4h14V6h3v12h-3v-4H5v4H2z');
  const what = (p: string): string => ((WHEELS as readonly string[]).includes(p) ? T.wheel : T[p as keyof Strings]);
  /** The way to the marks and the time spent on them. */
  const boxed = (s: Session): void => {
    const me = s.cars[s.player];
    const p = me.pit?.phase === 'stop' ? me.pit : null;
    const way = brakeFor(s);
    gauge.hidden = !p && !way;
    if (gauge.hidden) {
      teller.unsay('wait');
      teller.unsay('tip');
      return;
    }
    const surname = (k: number): string => nameOf(s.cars[k].entry.driver.name);
    const { good, perfect, short } = MARKS;
    let at = 0;
    if (way) {
      // The line has more room to either side of it than the marks have.
      at = way.line ? way.rest / 4 : way.rest;
      const taken = way.by >= 0;
      // Standing behind a team mate there are no metres to count, only the seconds until they go.
      const work = taken && me.vx < 0.4 ? s.cars[way.by].pit : null;
      const metres = work ? (work.phase === 'stop' ? `${num(T, work.left, 1)} s` : '') : `${num(T, Math.max(0, way.togo), way.togo < 10 ? 1 : 0)} m`;
      const waits = !taken && !way.line && me.vx < 0.4 && way.togo > short;
      // Over the whole card, because their eyes are on the crew.
      const now = calls(s, way);
      // The foot is down: for a moment it says where that will leave the car, while the needle stands there.
      const landed = way.line ? undefined : me.pit?.tapped;
      if (landed === undefined) tappedAt = -9;
      else if (tappedAt < 0) tappedAt = clockNow;
      const lands = landed !== undefined && clockNow - tappedAt < TAPPED;
      put(far, now ? T.brakeNow : lands ? `${landed < 0 ? '\u2212' : '+'}${num(T, Math.abs(landed), 1)} m` : metres);
      teller.hold('wait', taken ? fill(T.boxTaken, { name: surname(way.by) }) : waits ? T.rollOn : '', { tone: 'bad' });
      teller.hold('tip', taken || waits || now || !taught || takenOn(me.pit) ? '' : way.line ? T.lineTip : helped(s) ? T.tapTip : T.markTip);
      gauge.classList.toggle('now', now);
      gauge.classList.remove('work');
      gauge.classList.add('way');
    } else if (p) {
      if (p !== stop) {
        const each = new Map<string, number>();
        for (const j of p.jobs) each.set(what(j.part), Math.max(j.seconds, each.get(what(j.part)) ?? 0));
        tasks = [...each].map(([name, seconds]) => ({ el: h('span', { title: name }, icon(name), h('em', { class: 'gp-said' }, name)), seconds }));
        work.replaceChildren(...tasks.map(q => q.el));
      }
      const e = workClock(p);
      for (const q of tasks) {
        q.el.style.setProperty('--done', `${Math.round(Math.min(1, Math.max(0, e / q.seconds)) * 50) * 2}%`);
        q.el.classList.toggle('done', e >= q.seconds - BOARD);
      }
      at = p.off;
      const told = p.total - p.left < TOLD;
      // Up from nought, as on television: what is counted down to is the board, and that is there to be seen.
      put(far, num(T, crewTime(p), 1));
      const missed = `${fill(p.off > 0 ? T.stopLong : T.stopShort, { m: num(T, Math.abs(p.off), 1) })}${p.late > 0.05 ? `: +${num(T, p.late - (p.fine ?? 0), 1)} s` : ''}`;
      const how = p.given ? '' : Math.abs(p.off) <= perfect ? `${T.perfectStop}: \u2212${num(T, p.gain ?? 0, 1)} s` : Math.abs(p.off) <= good ? `${T.goodStop}: ${missed}` : missed;
      const sleeps = revsOf(me) < 0.15;
      teller.hold('wait', p.held ? fill(T.held, { name: surname(p.wait!.by) }) : '', { tone: 'bad' });
      teller.hold('tip', told ? how : leaves && p.left < REVS ? (s.thumbs ? T.tapBoost : sleeps ? fill(T.revTip, { key: gas }) : T.startTip) : '', { tone: !told ? '' : Math.abs(p.off) > good ? 'bad' : 'good' });
      const v = Math.min(1, Math.max(0, revsOf(me)));
      spin.style.left = `${(v * 100).toFixed(1)}%`;
      gate.classList.toggle('right', v > LAUNCH[0] && v < LAUNCH[1]);
      gauge.classList.remove('now', 'way');
      gauge.classList.add('work');
      gate.classList.toggle('ask', sleeps);
      marks.hidden = !told || Boolean(p.given);
      gate.hidden = told || p.left > REVS || s.thumbs;
    }
    if (way) {
      marks.hidden = way.by >= 0 || takenOn(me.pit);
      gate.hidden = true;
      if (work.firstChild) work.replaceChildren();
    }
    stops.style.left = `${(onBar(at) * 100).toFixed(1)}%`;
    marks.classList.toggle('right', Math.abs(at) <= good);
    marks.classList.toggle('best', Math.abs(at) <= perfect);
    stop = p;
  };
  const signed = (g: number): string => `${g > 0 ? '\u2212' : '+'}${Math.abs(g).toFixed(1)}`;
  /** Seconds to another car, positive when it is ahead. */
  const apart = (s: Session, k: number): number => (s.cars[k].dist > s.cars[s.player].dist ? timeGap(s, k, s.player) : -timeGap(s, s.player, k));
  /** One row: who, and how far off. The rival's says what the stops have made of it instead, while there are stops to come. */
  const write = (q: Row, s: Session, k: number, c: Contest | null): void => {
    const o = s.cars[k];
    const colour = TEAMS[o.entry.team].base;
    put(q.n, String(o.position));
    q.n.style.setProperty('--c', colour);
    q.n.style.setProperty('--k', isDark(colour) ? '#fff' : '#111');
    put(q.name, k === s.player && o.entry.driver.name === PLAYER.name ? T.you : o.entry.driver.short);
    const duel = s.phase === 'live' && s.duel?.car === k ? s.duel : null;
    const net = c && c.kind !== 'stays' && c.kind !== 'box';
    // A tyre by the name of whoever has made a stop. The one being raced to the exit has an edge in the colour of how that stands.
    dress(q.p, `${k === s.player ? 'me' : k === rival ? 'foe' : ''}${o.stops ? ' done' : ''}${o.health.soft || o.pit?.soft ? ' soft' : ''}${duel ? (duel.first ? ' ahead' : ' behind') : ''}${c?.kind === 'box' && c.mine > 0 && c.time > c.mine ? ' slow' : ''}${net ? ' net' : ''}`, k);
    put(q.gap, k === s.player ? '' : duel ? signed(-duel.by) : c?.kind === 'box' ? `${T.inPit} ${c.time.toFixed(1)}` : o.pit ? T.inPit : net ? signed(-c.lead) : signed(apart(s, k)));
  };
  /** Those in the table, in the order of the road: the one raced to the exit and the rival whatever happens, whoever is next up the road and whoever is after the player, and then whoever is nearest. */
  const shown = (s: Session, order: number[], n: number): number[] => {
    const at = s.cars[s.player].position - 1;
    const near = order.map((_, d) => [order[at - d - 1], order[at + d + 1]]).flat();
    const all = n === ROWS.desk ? [s.player, order[0], s.duel?.car, rival, ...near] : [s.duel?.car, rival, ...near];
    return [...new Set(all.filter((k): k is number => k !== undefined && k >= 0 && (n === ROWS.desk || k !== s.player)))].slice(0, n).sort((a, b) => s.cars[a].position - s.cars[b].position);
  };
  /** The tag beside the place. It settles before it changes, and lights up when it does. */
  const foretell = (s: Session): void => {
    const me = s.cars[s.player];
    const f = s.mode === 'race' && s.phase === 'live' && me.pit && !flagged(s) ? forecast(s) : null;
    const o = outlook(s);
    const worth = glow('stops').slice(4);
    if (o) {
      const words = o.from === o.to ? `P${o.from}` : `P${o.from}\u2013${o.to}`;
      if (foreseen.kind !== 'net') foreseen = { kind: 'net', n: 0, next: 0, looks: 0, until: 0 };
      if (fore.textContent !== words && o.turn) foreseen.until = clockNow + LIT;
      put(fore, words);
      fore.title = o.turn === 'end' ? fill(T.stopsDone, { n: o.from }) : o.from === o.to ? fill(T.netPlace, { n: o.from }) : fill(T.netRange, { a: o.from, b: o.to });
      fore.className = `gp-fore net ${worth || (o.turn === 'end' ? 'up' : clockNow < foreseen.until ? o.turn : '')}`.trim();
      fore.hidden = o.turn !== 'end' && o.from === o.to && o.from === me.position;
      return;
    }
    const kind = f ? 'out' : '';
    const n = f?.place ?? 0;
    if (kind !== foreseen.kind) foreseen = { kind, n, next: n, looks: 0, until: 0 };
    else if (n === foreseen.n) foreseen.looks = 0;
    else {
      foreseen.looks = n === foreseen.next ? foreseen.looks + 1 : 1;
      foreseen.next = n;
      if (foreseen.looks >= (me.pit?.phase === 'in' ? 5 : 3)) {
        fore.className = `gp-fore ${n < foreseen.n ? 'up' : 'down'}`;
        foreseen = { kind, n, next: n, looks: 0, until: clockNow + LIT };
      }
    }
    if (clockNow >= foreseen.until) fore.className = `gp-fore ${worth}`.trim();
    fore.hidden = !kind;
    if (!kind) return;
    put(fore, fill(T.outShort, { n: foreseen.n }));
    fore.title = fill(T.outIn, { n: foreseen.n });
  };
  const list = (aims: Aim[]): void => board.replaceChildren(...aims.map(a => h('p', { class: `${a.kind ?? ''} ${a.on ? 'on' : ''}` }, h('i', {}, a.won ? '\u2713' : ''), h('span', {}, a.label), h('b', {}, clockOf(a.time)))));
  /** Another car for the same piece of road is the one thing about the others that is worth a word. */
  const fight = (s: Session): void => {
    const d = s.phase === 'live' && s.duel?.road ? s.duel : null;
    teller.hold('duel', d ? fill(d.first ? T.roadFirst : T.roadSecond, { name: nameOf(s.cars[d.car].entry.driver.name) }) : '', d ? { tone: d.first ? '' : 'good', figure: Math.abs(d.by) < 1 ? `${num(T, Math.abs(d.by), 1)} s` : '' } : {});
  };
  /** The one line. It is written anew only when it is another one. */
  const speak = (): void => {
    const q = teller.look(clockNow);
    if (!q) {
      if (says.firstChild) says.replaceChildren();
      said = null;
      return;
    }
    if (!says.firstChild || !said || q.kind !== said.kind || q.text !== said.text || q.tone !== said.tone) says.replaceChildren(h('p', { class: `${q.tone}${q.way < 0 ? ' left' : q.way > 0 ? ' right' : ''}` }, q.text, h('b', { 'aria-hidden': 'true' })));
    put(says.firstElementChild!.lastElementChild!, q.figure);
    said = q;
  };
  return {
    el,
    bind(s, who, more = {}) {
      teller.hush();
      says.replaceChildren();
      put(big, '');
      lights.clear();
      splitUntil = clockUntil = 0;
      told = -1;
      put(split, '');
      split.className = '';
      slow = fast = 0;
      const race = s.mode === 'race' && !s.drill;
      drill = s.drill;
      leaves = more.leave ?? true;
      outlook = createOutlook();
      contest = createContest();
      place.hidden = of.hidden = tower.hidden = strip.hidden = !race;
      put(place, '');
      title.hidden = race;
      put(title, more.title ?? '');
      put(lap, more.best ? `${T.best} ${clockOf(more.best)}` : '');
      lap.className = '';
      list(more.aims ?? []);
      board.hidden = race;
      foreseen = { kind: '', n: 0, next: 0, looks: 0, until: 0 };
      fore.hidden = true;
      off = 0;
      start.hidden = !race;
      gauge.hidden = true;
      taught = Boolean(more.box);
      stop = null;
      tip.hidden = !more.tip;
      rival = race && who ? s.cars.findIndex(c => c.entry.driver.id === who) : -1;
      car.classList.toggle('bare', !s.wear);
      car.classList.toggle('whole', !s.damage);
      tag.hidden = !s.pits || drill;
      const { d, box } = outline(s.track.id);
      const size = Math.max(...box.split(' ').slice(2).map(Number));
      const map = svg('svg', { viewBox: box, 'aria-hidden': 'true' },
        svg('path', { d, fill: 'none', stroke: 'rgb(0 0 0 / .55)', 'stroke-width': size * 0.05, 'stroke-linejoin': 'round' }),
        svg('path', { d, fill: 'none', stroke: '#f5f2e9', 'stroke-width': size * 0.024, 'stroke-linejoin': 'round' }));
      // Told apart by shape and not by colour alone: the player's has a ring round it, and the rival's is a diamond.
      const dot = (r: number, fill: string, stroke = '#111216', width = 0.008): SVGElement => svg('circle', { r: size * r, fill, stroke, 'stroke-width': size * width });
      const q = size * 0.042;
      dots = s.cars.map((c, k) => (k === s.player ? svg('g', {}, dot(0.062, 'none', '#111216', 0.03), dot(0.062, 'none', '#f5f2e9', 0.014), dot(0.032, '#ffd21f'))
        : k === rival ? svg('path', { d: `M0 ${-q}L${q} 0 0 ${q} ${-q} 0Z`, fill: '#ff3a2e', stroke: '#111216', 'stroke-width': size * 0.008 })
          : dot(0.026, TEAMS[c.entry.team].base)));
      // The rival over the rest of them, and the player over all.
      map.append(...dots.filter((_, k) => k !== s.player && k !== rival), ...(rival < 0 ? [] : [dots[rival]]), dots[s.player]);
      mini.replaceChildren(map);
    },
    aim: list,
    film(on) {
      el.classList.toggle('film', on);
    },
    update(s, now, live = null) {
      clockNow = now;
      const me = s.cars[s.player];
      // Nobody reads a figure sixty times a second, and each one written is a piece of the page laid out and painted again.
      const quick = now >= fast;
      if (quick) {
        fast = now + 0.045;
        put(speed, String(Math.round(Math.hypot(me.vx, me.vy) * 3.6)));
        style(boostBar, 'transform', `scaleX(${me.boost.toFixed(2)})`);
      }
      put(gear, (me.vx < 1 && s.phase === 'grid') || me.pit?.phase === 'stop' ? 'N' : String(me.gear));
      if (!start.hidden) {
        if (s.phase === 'grid') {
          off = now;
          lamps.forEach((q, k) => q.classList.toggle('on', k < s.lights));
          const v = Math.min(1, Math.max(0, revsOf(me)));
          needle.style.left = `${(v * 100).toFixed(1)}%`;
          start.classList.toggle('right', v > LAUNCH[0] && v < LAUNCH[1]);
        } else {
          // All out at once is the signal, so the dark lamps stay to be seen for as long as the car takes to get going, and no longer.
          for (const q of lamps) q.classList.remove('on');
          start.hidden = now - off > 0.9 || me.vx > 4;
        }
      }
      const on = Math.round(Math.max(0, (me.rpm - IDLE) / (REDLINE - IDLE)) * 16);
      if (on !== lit) {
        lit = on;
        [...revs.children].forEach((c, k) => c.classList.toggle('on', k < on));
      }
      lim.hidden = !limited(s) && !glow('lim');
      dress(lim, 'lim', 'lim');
      // For as long as power is held back for a corner that was cut, the boost says that it is no use.
      if (me.owed > 0) lights.set('boost', { until: now + 0.2, good: false });
      dress(revs, 'revs', 'revs');
      // The tow comes and goes by the metre; the sign of it does not.
      if (me.tow > 0.25) towed = now + 0.6;
      dress(boost, `boost${me.boosting ? ' go' : now < towed ? ' tow' : ''}${counts(s) ? ' line' : coaxing && me.boost > 0.3 ? ' coax' : ''}`, 'boost');
      // The map is a drawing the page itself paints: a few times a second is plenty.
      if (++beats % 4 === 0) dots.forEach((d, k) => d.setAttribute('transform', `translate(${s.cars[k].x.toFixed(1)} ${s.cars[k].z.toFixed(1)})`));

      const near = glowing(s);
      arrows.forEach((a, k) => style(a, 'opacity', near[k].toFixed(1)));

      // At practice the only clock is the one of the visit.
      const running = drill ? (s.visit ? Math.max(0, s.time - s.visit.from) : 0) : me.lap >= 0 && s.phase === 'live' ? s.time - me.lapStart : me.finished ? me.lastLap : 0;
      // A lap that will not count says so where it is being timed, from the moment it is lost, and in a word the once.
      const lost = s.mode === 'trial' && !drill && me.lap >= 0 && !s.cleanLap ? 'lost' : '';
      if (lost && told !== me.lap) {
        told = me.lap;
        this.note(T.lapVoid, 'bad');
      }
      if (quick && now >= clockUntil) {
        put(clock, running > 0 ? clockOf(running) : '');
        if (clock.className !== lost) clock.className = lost;
      }
      if (quick && now >= splitUntil) {
        // How far up or down a void lap is says nothing.
        if (live !== null && !lost) {
          put(split, `${live < 0 ? '\u2212' : '+'}${Math.abs(live).toFixed(2)}`);
          split.className = live < 0 ? 'good' : 'bad';
        } else if (split.textContent) split.textContent = '';
      }
      boxed(s);
      fight(s);
      speak();
      dress(place, '', 'place');
      if (now < slow) return;
      slow = now + 0.2;
      if (s.wear) {
        for (const p of Object.keys(parts) as Part[]) {
          // A wheel shows whichever is worse off, itself or its rubber.
          const v = me.health.parts[p] && ((WHEELS as readonly Part[]).includes(p) ? Math.min(me.health.parts[p], 0.02 + me.health.tyres * 1.75) : me.health.parts[p]);
          dress(parts[p], !v ? 'gone' : v < 0.4 ? 'bad' : v < 0.8 ? 'worn' : '', p);
        }
        const t = me.health.tyres;
        style(wear, 'transform', `scaleX(${t.toFixed(2)})`);
        tyre.className = `wear${me.health.soft ? ' soft' : ''}${t < 0.2 ? ' bad' : t < 0.45 ? ' worn' : ''}`;
      }
      if (s.mode !== 'race' && !drill) put(lap, fill(T.lapN, { n: Math.max(1, me.lap + 1) }));
      if (s.mode !== 'race' || drill) return;
      put(place, String(me.position));
      foretell(s);
      put(of, `/${s.cars.length}`);
      const n = Math.min(s.laps, Math.max(1, me.lap + 1));
      put(lap, fill(T.lap, { n, of: s.laps }));
      lap.className = n === s.laps && s.laps > 1 ? 'final' : '';
      const order = s.cars.map((_, k) => k).sort((a, b) => s.cars[a].position - s.cars[b].position);
      const c = rival >= 0 ? contest.look(s) : null;
      for (const list of [rows, few]) {
        const who = shown(s, order, list.length);
        list.forEach((r, q) => {
          r.p.hidden = who[q] === undefined;
          if (who[q] !== undefined) write(r, s, who[q], who[q] === rival ? c : null);
        });
      }
      if (rival >= 0) dots[rival].classList.toggle('near', c?.kind === 'out');
    },
    tell(kind, text, more) {
      teller.tell(clockNow, kind, text, more);
    },
    hold(kind, text, more) {
      teller.hold(kind, text, more);
    },
    unsay(kind) {
      teller.unsay(kind);
    },
    hush() {
      teller.hush();
      says.replaceChildren();
    },
    shout(text) {
      put(big, text);
    },
    flash(spot, good) {
      lights.set(spot, { until: clockNow + LIT, good });
      if (typeof spot === 'number') slow = 0;
    },
    foresee(n) {
      if (foreseen.kind === 'out') Object.assign(foreseen, { n, next: n, looks: 0 });
    },
    placed(n) {
      place.hidden = false;
      if (place.textContent) this.flash('place', n <= Number(place.textContent.slice(1)));
      put(place, `P${n}`);
    },
    keys(b, p, g) {
      gas = g;
      put(boostKey, b);
      put(pitKey, p);
    },
    call(c) {
      put(pitWord, c.text);
      tag.className = `tag${c.on ? ' on' : c.ask ? ' ask' : ''}${c.soft ? ' soft' : ''}`;
    },
    coax(on) {
      coaxing = on;
    },
    sector(time, d) {
      this.note(d === null ? lapTime(time) : delta(d), d === null ? '' : d < 0 ? 'good' : 'bad');
    },
    note(text, tone, last = STANDS) {
      put(split, text);
      split.className = tone;
      splitUntil = clockNow + last;
    },
    lap(time, kind) {
      put(clock, lapTime(time));
      clock.className = kind;
      clockUntil = clockNow + STANDS + 0.4;
    }
  };
}
