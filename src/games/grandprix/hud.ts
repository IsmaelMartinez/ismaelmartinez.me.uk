/** What the driver reads while driving. The DOM is built once; frames only change text and transforms that moved. */
import { h, svg, outline, lapTime, delta, fill, isDark, pips } from './dom';
import { IDLE, REDLINE } from './car';
import { gapTo } from './track';
import { BOARD, brakeFor, calls, crewTime, flagged, helped, HOME, LAUNCH, MARKS, limited, nextLap, revsOf, takenOn, timeGap, type Mark, type PitStop, type Session, type Visit } from './race';
import { driverById, RIVAL_TARGET } from './season';
import { TEAMS } from './teams';
import { WHEELS, type Part } from './damage';
import { workClock } from './change';
import { createContest, createOutlook, forecast } from './forecast';

/** A time on the board of a session against the clock. */
export interface Aim {
  label: string;
  time: number;
  /** A medal's name, or nothing. */
  kind?: string;
  /** The one being driven for. */
  on?: boolean;
}
export interface Billing {
  /** What kind of session it is, where there is no place to show. */
  title?: string;
  aims?: Aim[];
  /** How the duel stands. */
  duel?: number;
  /** Explain the start. */
  tip?: boolean;
  /** Explain the box. */
  box?: boolean;
  /** Explain how to leave it. */
  leave?: boolean;
}
/** What came of a pit stop. */
export interface Told {
  /** By the watch, s. */
  time: number;
  /** How well the car was stopped, how well it left, and what the time is worth; empty where there is nothing to say. */
  stop: string;
  away: string;
  news: string;
  kind: '' | 'good' | 'bad';
  /** How long the board was held for somebody else, and for whom: no part of the time. */
  wait?: string;
}

export interface Hud {
  el: HTMLElement;
  bind(s: Session, rival: string | null, target: number | null, more?: Billing): void;
  /** A new time to beat, leaving what is being said alone. */
  aim(target: number | null, aims?: Aim[]): void;
  /** `live` is how far the lap is up or down on the best one at this very spot. */
  update(s: Session, now: number, live?: number | null): void;
  /** A line with a `slot` takes the place of the one said there before it, so that news of one kind never stacks. */
  say(text: string, kind?: '' | 'big' | 'good' | 'bad', last?: number, slot?: string): void;
  /** The same for what can go unsaid: only when nothing else is up. */
  murmur(text: string, last?: number): void;
  hush(): void;
  /** What to press for the boost, the pits and the throttle on the device in hand. */
  keys(boost: string, pit: string, gas: string): void;
  /** The watch stops: how long the crew took, and why. */
  told(t: Told): void;
  /** How the car left, for whoever is graded for that a moment later. */
  left(how: string): void;
  /** The whole visit, from the slip road to the join, against the best there has been. */
  visited(v: Visit, best: number | null): void;
  /** The place the crew have just said out loud: the line under the place says the same from then on. */
  foresee(n: number): void;
  sector(time: number, d: number | null, note?: string): void;
  /** Everything but what is being said out of the picture, for the films. */
  film(on: boolean): void;
}

const LAMPS = 5;
/** Where on the gauge of the box a car that many metres past its marks is, 0 to 1: the last metre has as much room as the twenty before it. */
const onBar = (m: number): number => Math.min(1, Math.max(0, (Math.asinh(m / MARKS.good) + 4.2) / 5.9));
/** Seconds what came of stopping is there to be read, the same for the time on the watch, and seconds before the board goes up that the revs are wanted. */
const TOLD = 1.7;
/** Seconds the card says where a brake pressed just now will leave the car. */
const TAPPED = 0.6;
export const WATCH = 2.6;
export const VISITED = 3.4;
const REVS = 2.5;

/** The parts of a visit as four small marks: green for as good as it gets, red for time thrown away. Shape says it as well as colour. */
export const markChips = (T: Record<string, string>, marks: Visit['marks']): HTMLElement[] =>
  ([[T.mLine, marks.line], [T.mBox, marks.box], [T.mAway, marks.away], [T.mExit, marks.exit]] as [string, Mark][]).filter(([, m]) => m).map(([name, m]) => h('span', { class: m }, h('i', { 'aria-hidden': 'true' }, { good: '\u2713', fair: '\u2013', bad: '\u2715', '': '' }[m]), name, h('small', { class: 'gp-said' }, `: ${{ good: T.mGood, fair: T.mFair, bad: T.mBad, '': '' }[m]}`)));

export function createHud(T: Record<string, string>): Hud {
  const put = (e: Element, v: string): void => {
    if (e.textContent !== v) e.textContent = v;
  };
  const place = h('b');
  const lap = h('span');
  const of = h('span');
  const pos = h('div', { class: 'pos' }, place, h('div', {}, of, lap));
  // What the place is worth: where the car would come out of the pits, and where the stops still to be made would leave it.
  const fore = h('div', { class: 'gp-fore', hidden: true });
  const tower = h('div', { class: 'gp-tower' });
  const title = h('div', { class: 'gp-mode' });
  const board = h('div', { class: 'gp-aims' });
  // The rival, wherever they are on the road: the reason for the season is never out of sight.
  const foe = { n: h('i'), name: h('span'), gap: h('b'), way: h('em'), duel: h('span'), stop: h('span', { class: 'stop', hidden: true }) };
  let contest = createContest();
  const chip = h('div', { class: 'gp-foe', hidden: true }, foe.n, foe.name, foe.gap, foe.way, foe.duel, foe.stop);
  const line = (): { p: HTMLElement; n: HTMLElement; name: HTMLElement; gap: HTMLElement } => {
    const n = h('i');
    const name = h('span');
    const gap = h('span');
    return { p: h('p', {}, n, name, gap), n, name, gap };
  };
  // Where there is no room for the tower: whoever is next, and whoever is after you.
  const next = [line(), line()];
  const strip = h('div', { class: 'gp-strip' }, next.map(q => q.p));
  const left = h('div', { class: 'gp-left' }, pos, fore, title, chip, strip, board, tower);
  const lamps = Array.from({ length: LAMPS }, () => h('i'));
  const needle = h('i');
  const tip = h('p', {}, T.startTip);
  const start = h('div', { class: 'gp-start', hidden: true }, h('div', { class: 'lamps' }, lamps),
    h('div', { class: 'band' }, h('span', { style: `left:${LAUNCH[0] * 100}%;right:${100 - LAUNCH[1] * 100}%` }), needle), tip);
  // The box: how far it is to the marks and where the car would stop, then what the crew are at, then the revs to leave with.
  const green = (from: number, to: number, kind = ''): HTMLElement => h('span', { class: kind, style: `left:${from * 100}%;right:${100 - to * 100}%` });
  const far = h('b');
  const word = h('p');
  const stops = h('i');
  const marks = h('div', { class: 'band marks' }, green(onBar(-MARKS.good), onBar(MARKS.good)), green(onBar(-MARKS.perfect), onBar(MARKS.perfect), 'best'), stops);
  const spin = h('i');
  const gate = h('div', { class: 'band' }, green(LAUNCH[0], LAUNCH[1]), spin);
  const work = h('div', { class: 'jobs' });
  const gauge = h('div', { class: 'gp-start gp-box', hidden: true }, far, work, marks, gate, word);
  // The watch as it was stopped, in the same place.
  const watch = { time: h('b'), how: h('p'), news: h('p', { class: 'news' }) };
  const card = h('div', { class: 'gp-start gp-box gp-told', hidden: true }, watch.time, watch.how, watch.news);
  // On the way out: whoever is coming down the straight, and by how much they are behind or in front.
  const duel = { name: h('span'), gap: h('b') };
  const duelling = h('div', { class: 'gp-race', hidden: true }, duel.name, duel.gap);
  // The whole of a visit, once it is over: the time, what it is worth, and which part of it there was something to be had in.
  const seen = { time: h('b'), by: h('em'), marks: h('p') };
  const visit = h('div', { class: 'gp-visit', hidden: true }, h('div', {}, h('span', {}, T.visit), seen.time, seen.by), seen.marks);
  const clock = h('b');
  const best = h('span');
  const split = h('span');
  const times = h('div', { class: 'gp-times' }, clock, best, split);
  const speed = h('b');
  const gear = h('span', { class: 'gear' });
  const lim = h('em', { class: 'lim', hidden: true }, T.limiter);
  const revs = h('div', { class: 'revs' }, Array.from({ length: 16 }, () => h('i')));
  const boostBar = h('i');
  const boostKey = h('kbd');
  const boost = h('div', { class: 'boost' }, boostBar, h('em', {}, T.draft));
  const boostRow = h('div', { class: 'gp-boost' }, h('span', {}, T.kBoost), boostKey, boost);
  const dash = h('div', { class: 'gp-dash' }, h('div', { class: 'speed' }, speed, h('span', {}, 'km/h'), gear, lim), revs, boostRow);
  // The car from above, each part in the colour of its health.
  const bit = (tag: string, at: Record<string, string | number>): SVGElement => svg(tag, at);
  const parts: Record<Part, SVGElement> = {
    frontWing: bit('path', { d: 'M4 8 Q22 0 40 8 L40 13 Q22 8 4 13Z' }), rearWing: bit('rect', { x: 9, y: 82, width: 26, height: 8 }),
    fl: bit('rect', { x: 2, y: 20, width: 9, height: 18, rx: 2 }), fr: bit('rect', { x: 33, y: 20, width: 9, height: 18, rx: 2 }),
    rl: bit('rect', { x: 0, y: 59, width: 11, height: 19, rx: 2 }), rr: bit('rect', { x: 33, y: 59, width: 11, height: 19, rx: 2 }),
    engine: bit('path', { d: 'M17 54 H27 L25 78 H19Z' })
  };
  const wear = h('i');
  const pitKey = h('kbd');
  const crew = h('p');
  const set = h('span', {}, T.tyres);
  const fit = h('div', { class: 'gp-fit' }, svg('svg', { viewBox: '-1 0 46 92' }, svg('path', { d: 'M20 10 H24 L28 40 L33 46 V56 H27 L25 82 H19 L17 56 H11 V46 L16 40Z', fill: 'rgb(245 242 233 / .35)' }), ...Object.values(parts)),
    h('div', {}, set, h('div', { class: 'wear' }, wear), h('span', {}, T.btnPit, ' ', pitKey), crew));
  const mini = h('div', { class: 'gp-mini' });
  const says = h('div', { class: 'gp-say', role: 'status' });
  const arrows = [h('i'), h('i'), h('i')];
  const close = h('div', { class: 'gp-close' }, arrows);
  const el = h('div', { class: 'gp-hud' }, close, left, start, gauge, card, duelling, visit, times, mini, dash, fit, says);

  let dots: SVGElement[] = [];
  let rows: { p: HTMLElement; n: HTMLElement; name: HTMLElement; gap: HTMLElement }[] = [];
  let rival: string | null = null;
  let target: number | null = null;
  let slow = 0;
  let beats = 0;
  let lit = -1;
  let splitUntil = 0;
  let towed = 0;
  let clockNow = 0;
  /** The gap to the rival over the last couple of seconds, which is what says whether it is closing. */
  let gaps: number[] = [];
  let off = 0;
  let stop: PitStop | null = null;
  let cardUntil = 0;
  let visitUntil = 0;
  let drill = false;
  let tappedAt = -9;
  /** A visit to the pits is told in seconds, as on its card. */
  const clockOf = (t: number): string => (drill ? t.toFixed(2) : lapTime(t));
  let leaves = true;
  let outlook = createOutlook();
  let gas = '';
  let taught = true;
  /** The place told under the place, the one that wants to be, for how many looks, and until when the last change of it is lit. */
  let foreseen = { kind: '', n: 0, next: 0, looks: 0, until: 0 };
  let tasks: { el: HTMLElement; seconds: number }[] = [];
  /** A tyre, a wing or a spanner, for where there is no room for the word. */
  const icon = (name: string): SVGElement => svg('svg', { viewBox: '0 0 24 24' }, svg('path', {
    d: name === T.tyres || name === T.wheel ? 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 6a4 4 0 1 1 0 8 4 4 0 0 1 0-8z' : name === T.engine ? 'M21 7a6 6 0 0 1-8 6l-7 8-3-3 8-7a6 6 0 0 1 7-8l-4 4 3 3z' : 'M2 6h3v4h14V6h3v12h-3v-4H5v4H2z'
  }));
  const what = (p: string): string => ((WHEELS as readonly string[]).includes(p) ? T.wheel : T[p]);
  /** The way to the marks and the time spent on them. */
  const boxed = (s: Session): void => {
    const me = s.cars[s.player];
    const p = me.pit?.phase === 'stop' ? me.pit : null;
    const way = brakeFor(s);
    gauge.hidden = !p && !way;
    if (gauge.hidden) return;
    const { good, perfect, short } = MARKS;
    let at = 0;
    if (way) {
      // The line has more room to either side of it than the marks have.
      at = way.line ? way.rest / 4 : way.rest;
      const taken = way.by >= 0;
      // Standing behind a team mate there are no metres to count, only the seconds until they go.
      const work = taken && me.vx < 0.4 ? s.cars[way.by].pit : null;
      const metres = work ? (work.phase === 'stop' ? `${work.left.toFixed(1)} s` : '') : `${Math.max(0, way.togo).toFixed(way.togo < 10 ? 1 : 0)} m`;
      const waits = !taken && !way.line && me.vx < 0.4 && way.togo > short;
      // Over the whole card, because their eyes are on the crew.
      const now = calls(s, way);
      // The foot is down: for a moment it says where that will leave the car, while the needle stands there.
      const landed = way.line ? undefined : me.pit?.tapped;
      if (landed === undefined) tappedAt = -9;
      else if (tappedAt < 0) tappedAt = clockNow;
      const lands = landed !== undefined && clockNow - tappedAt < TAPPED;
      put(far, now ? T.brakeNow : lands ? `${landed < 0 ? '\u2212' : '+'}${Math.abs(landed).toFixed(1)} m` : metres);
      put(word, taken ? fill(T.boxTaken, { name: s.cars[way.by].entry.driver.short }) : waits ? T.rollOn : way.line ? T.lineTip : !taught || takenOn(me.pit) ? '' : helped(s) ? T.tapTip : T.markTip);
      word.className = taken || waits ? 'bad' : '';
      gauge.classList.toggle('now', now);
      gauge.classList.remove('brief', 'work');
      gauge.classList.add('way');
    } else if (p) {
      if (p !== stop) {
        const each = new Map<string, number>();
        for (const j of p.jobs) each.set(what(j.part), Math.max(j.seconds, each.get(what(j.part)) ?? 0));
        tasks = [...each].map(([name, seconds]) => ({ el: h('span', {}, icon(name), h('em', {}, name)), seconds }));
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
      put(far, crewTime(p).toFixed(1));
      const missed = `${fill(p.off > 0 ? T.stopLong : T.stopShort, { m: Math.abs(p.off).toFixed(1) })}${p.late > 0.05 ? `: +${(p.late - (p.fine ?? 0)).toFixed(1)} s` : ''}`;
      const how = p.given ? '' : Math.abs(p.off) <= perfect ? `${T.perfectStop}: \u2212${(p.gain ?? 0).toFixed(1)} s` : Math.abs(p.off) <= good ? T.goodStop : missed;
      const sleeps = revsOf(me) < 0.15;
      const by = p.held ? s.cars[p.wait!.by] : null;
      put(word, by ? fill(T.held, { name: by.entry.driver.short }) : told ? how : !leaves ? '' : p.left < REVS ? (s.thumbs ? T.tapBoost : sleeps ? fill(T.revTip, { key: gas }) : T.startTip) : '');
      word.className = by || (told && Math.abs(p.off) > good) ? 'bad' : told ? 'good' : '';
      const v = Math.min(1, Math.max(0, revsOf(me)));
      spin.style.left = `${(v * 100).toFixed(1)}%`;
      gate.classList.toggle('right', v > LAUNCH[0] && v < LAUNCH[1]);
      gauge.classList.remove('now', 'way');
      gauge.classList.add('work');
      gate.classList.toggle('ask', sleeps);
      // On a small screen the words give way to the picture for as long as it is one of the crew.
      gauge.classList.toggle('brief', !told && p.left > HOME);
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
  const write = (q: ReturnType<typeof line>, s: Session, k: number): void => {
    const c = s.cars[k];
    const colour = TEAMS[c.entry.team].base;
    put(q.n, String(c.position));
    q.n.style.setProperty('--c', colour);
    q.n.style.setProperty('--k', isDark(colour) ? '#fff' : '#111');
    put(q.name, k === s.player ? T.you : c.entry.driver.short);
    // A tyre by the name of whoever has made a stop. The one being raced to the exit has their gap there and not here.
    q.p.className = `${k === s.player ? 'me' : c.entry.driver.id === rival ? 'foe' : ''}${c.stops ? ' done' : ''}${c.health.soft ? ' soft' : ''}`;
    put(q.gap, k === s.player || s.duel?.car === k ? '' : gapOf(s, k));
  };
  const gapOf = (s: Session, k: number): string => (s.cars[k].pit ? T.inPit : signed(apart(s, k)));
  /** The line under the place. It settles before it changes, and lights up when it does. */
  const foretell = (s: Session): void => {
    const me = s.cars[s.player];
    const f = s.mode === 'race' && s.phase === 'live' && me.pit && !flagged(s) ? forecast(s) : null;
    const o = outlook(s);
    if (o) {
      const words = o.turn === 'end' ? fill(T.stopsDone, { n: o.from }) : o.from === o.to ? fill(T.netPlace, { n: o.from }) : fill(T.netRange, { a: o.from, b: o.to });
      if (foreseen.kind !== 'net') foreseen = { kind: 'net', n: 0, next: 0, looks: 0, until: 0 };
      if (fore.textContent !== words && o.turn) foreseen.until = clockNow + 1.1;
      put(fore, words);
      fore.className = `gp-fore ${o.turn === 'end' ? 'up' : clockNow < foreseen.until ? o.turn : ''}`;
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
        foreseen = { kind, n, next: n, looks: 0, until: clockNow + 1.1 };
      }
    }
    if (clockNow >= foreseen.until) fore.className = 'gp-fore';
    fore.hidden = !kind;
    if (kind) put(fore, fill(T.outIn, { n: foreseen.n }));
  };
  const signed = (g: number): string => `${g > 0 ? '−' : '+'}${Math.abs(g).toFixed(1)}`;
  /** Seconds to another car, positive when it is ahead. */
  const apart = (s: Session, k: number): number => (s.cars[k].dist > s.cars[s.player].dist ? timeGap(s, k, s.player) : -timeGap(s, s.player, k));
  /** The one being driven for, by its name: a medal, the pole or the rival. With them all taken it is the player's own best. */
  let chased: Aim | null = null;
  const list = (aims: Aim[]): void => {
    chased = aims.find(a => a.on) ?? null;
    board.replaceChildren(...aims.map(a => h('p', { class: `${a.kind ?? ''} ${a.on ? 'on' : ''}` }, h('span', {}, a.label), h('b', {}, clockOf(a.time)))));
  };
  return {
    el,
    bind(s, who, aim, more = {}) {
      rival = who;
      target = aim;
      says.replaceChildren();
      split.textContent = '';
      slow = 0;
      const race = s.mode === 'race' && !s.drill;
      drill = s.drill;
      leaves = more.leave ?? true;
      outlook = createOutlook();
      visit.hidden = true;
      visitUntil = 0;
      pos.hidden = tower.hidden = strip.hidden = !race;
      title.hidden = race;
      title.textContent = more.title ?? '';
      list(more.aims ?? []);
      gaps = [];
      foreseen = { kind: '', n: 0, next: 0, looks: 0, until: 0 };
      fore.hidden = true;
      off = 0;
      start.hidden = !race;
      gauge.hidden = card.hidden = duelling.hidden = true;
      cardUntil = 0;
      taught = Boolean(more.box);
      stop = null;
      start.classList.remove('off');
      tip.hidden = !more.tip;
      const them = race && rival ? s.cars.findIndex(c => c.entry.driver.id === rival) : -1;
      chip.hidden = them < 0;
      if (them >= 0) {
        const colour = TEAMS[s.cars[them].entry.team].base;
        foe.n.style.setProperty('--c', colour);
        foe.n.style.setProperty('--k', isDark(colour) ? '#fff' : '#111');
        foe.name.textContent = driverById(rival!).short;
        foe.duel.replaceChildren(pips(more.duel ?? 0, RIVAL_TARGET));
        contest = createContest();
      }
      fit.hidden = !s.wear;
      fit.classList.toggle('whole', !s.damage);
      const { d, box } = outline(s.track.id);
      const size = Math.max(...box.split(' ').slice(2).map(Number));
      const map = svg('svg', { viewBox: box },
        svg('path', { d, fill: 'none', stroke: 'rgb(0 0 0 / .55)', 'stroke-width': size * 0.05, 'stroke-linejoin': 'round' }),
        svg('path', { d, fill: 'none', stroke: '#f5f2e9', 'stroke-width': size * 0.024, 'stroke-linejoin': 'round' }));
      dots = s.cars.map((c, k) => {
        const me = k === s.player;
        const o = svg('circle', { r: size * (me ? 0.045 : 0.026), fill: me ? '#ffd21f' : c.entry.driver.id === rival ? '#ff3a2e' : TEAMS[c.entry.team].base, stroke: '#111216', 'stroke-width': size * 0.008 });
        return o;
      });
      map.append(...dots.filter((_, k) => k !== s.player), dots[s.player]);
      mini.replaceChildren(map);
      rows = Array.from({ length: Math.min(8, s.cars.length) }, line);
      tower.replaceChildren(...rows.map(r => r.p));
    },
    aim(to, aims) {
      target = to;
      if (aims) list(aims);
    },
    film(on) {
      el.classList.toggle('film', on);
    },
    update(s, now, live = null) {
      clockNow = now;
      const me = s.cars[s.player];
      put(speed, String(Math.round(Math.hypot(me.vx, me.vy) * 3.6)));
      put(gear, (me.vx < 1 && s.phase === 'grid') || me.pit?.phase === 'stop' ? 'N' : String(me.gear));
      if (!start.hidden) {
        if (s.phase === 'grid') {
          off = now;
          lamps.forEach((q, k) => q.classList.toggle('on', k < s.lights));
          const v = Math.min(1, Math.max(0, revsOf(me)));
          needle.style.left = `${(v * 100).toFixed(1)}%`;
          start.classList.toggle('right', v > LAUNCH[0] && v < LAUNCH[1]);
        } else {
          // All out at once is the signal, so the dark lamps stay a moment to be seen.
          for (const q of lamps) q.classList.remove('on');
          start.classList.add('off');
          start.hidden = now - off > 0.9;
        }
      }
      const on = Math.round(Math.max(0, (me.rpm - IDLE) / (REDLINE - IDLE)) * 16);
      if (on !== lit) {
        lit = on;
        [...revs.children].forEach((c, k) => c.classList.toggle('on', k < on));
      }
      lim.hidden = !limited(s);
      boostBar.style.transform = `scaleX(${me.boost.toFixed(3)})`;
      boostRow.classList.toggle('go', me.boosting);
      // The tow comes and goes by the metre; the word for it does not.
      if (me.tow > 0.25) towed = now + 0.6;
      boostRow.classList.toggle('tow', now < towed && !me.boosting);
      boostRow.classList.toggle('full', me.boost > 0.3 && !me.boosting);
      // The map is a drawing the page itself paints: a few times a second is plenty.
      if (++beats % 4 === 0) dots.forEach((d, k) => d.setAttribute('transform', `translate(${s.cars[k].x.toFixed(1)} ${s.cars[k].z.toFixed(1)})`));

      // Someone alongside or tucked in behind: where, and how near.
      const near = [0, 0, 0];
      s.cars.forEach((c, k) => {
        if (k === s.player) return;
        const g = -gapTo(me.place.s, c.place.s, s.track.length);
        if (g < -2 || g > 26) return;
        const side = c.place.d - me.place.d;
        const slot = side < -1.3 ? 0 : side > 1.3 ? 2 : 1;
        near[slot] = Math.max(near[slot], 1 - g / 26);
      });
      arrows.forEach((a, k) => (a.style.opacity = near[k].toFixed(2)));

      // At practice the only clock is the one of the visit.
      const running = drill ? (s.visit ? Math.max(0, s.time - s.visit.from) : 0) : me.lap >= 0 && s.phase === 'live' ? s.time - me.lapStart : me.finished ? me.lastLap : 0;
      put(clock, running > 0 ? clockOf(running) : '');
      if (now >= splitUntil) {
        if (live !== null) {
          put(split, `${live < 0 ? '−' : '+'}${Math.abs(live).toFixed(2)}`);
          split.className = live < 0 ? 'down' : 'up';
        } else if (split.textContent) split.textContent = '';
      }
      boxed(s);
      card.hidden = now >= cardUntil;
      // The time of it is read once the road is won or lost.
      if (s.duel?.road && now < visitUntil) visitUntil = now + VISITED;
      visit.hidden = now >= visitUntil || Boolean(s.duel?.road);
      if (now < slow) return;
      slow = now + 0.2;
      const out = s.phase === 'live' ? s.duel : null;
      duelling.hidden = !out || !card.hidden || !visit.hidden;
      if (out) {
        put(duel.name, out.road ? fill(out.first ? T.roadFirst : T.roadSecond, { name: s.cars[out.car].entry.driver.short }) : fill(out.first ? T.youFirst : T.themFirst, { name: s.cars[out.car].entry.driver.short }));
        // Further off than that it is no race yet, and a figure would only look like one.
        put(duel.gap, Math.abs(out.by) < 1 ? `${Math.abs(out.by).toFixed(1)} s` : '');
        duelling.classList.toggle('up', out.first);
        duelling.classList.toggle('near', out.car === s.warned || Boolean(out.road));
      }
      fit.hidden = !s.wear && !me.boxing && !me.pit;
      if (!fit.hidden) {
        for (const p of Object.keys(parts) as Part[]) {
          // A wheel shows whichever is worse off, itself or its rubber.
          const v = me.health.parts[p] && ((WHEELS as readonly Part[]).includes(p) ? Math.min(me.health.parts[p], 0.02 + me.health.tyres * 1.75) : me.health.parts[p]);
          parts[p].setAttribute('class', !v ? 'gone' : v < 0.4 ? 'bad' : v < 0.8 ? 'worn' : '');
        }
        const t = me.health.tyres;
        wear.style.transform = `scaleX(${t.toFixed(2)})`;
        wear.className = t < 0.2 ? 'bad' : t < 0.45 ? 'worn' : '';
        put(crew, me.pit ? T.inPits : nextLap(s) ? T.boxNext : !me.boxing ? '' : me.softs ? T.boxSoft : T.boxing);
        put(set, me.health.soft ? T.softSet : T.tyres);
        fit.classList.toggle('soft', Boolean(me.health.soft));
        fit.classList.toggle('call', me.boxing || Boolean(me.pit));
        fit.classList.toggle('hurt', (s.wear && t < 0.28) || (s.damage && Object.values(me.health.parts).some(v => v < 0.4)));
      }
      const goal = target ?? (me.bestLap || null);
      // The board already names what is being chased.
      put(best, goal && !chased && !drill ? `${T.best} ${lapTime(goal)}` : '');
      if (s.mode !== 'race' || drill) return;
      put(place, String(me.position));
      foretell(s);
      put(of, `/ ${s.cars.length}`);
      put(lap, fill(T.lap, { n: Math.min(s.laps, Math.max(1, me.lap + 1)), of: s.laps }));
      const order = s.cars.map((_, k) => k).sort((a, b) => s.cars[a].position - s.cars[b].position);
      // The leader, then the cars round the player.
      const from = Math.max(1, Math.min(order.length - rows.length + 1, me.position - 4));
      const shown = [order[0], ...order.slice(from, from + rows.length - 1)];
      const them = s.cars.findIndex(c => c.entry.driver.id === rival);
      // One row is always the rival's, at whichever end of the list they are off.
      if (them >= 0 && !shown.includes(them)) {
        if (s.cars[them].position < me.position) shown[1] = them;
        else shown[shown.length - 1] = them;
      }
      rows.forEach((r, q) => write(r, s, shown[q]));
      next.forEach((q, k) => {
        const who = order[me.position - 1 + (k ? 1 : -1)];
        q.p.hidden = who === undefined;
        if (who !== undefined) write(q, s, who);
      });
      if (them >= 0) {
        const g = apart(s, them);
        put(foe.n, String(s.cars[them].position));
        put(foe.gap, gapOf(s, them));
        chip.classList.toggle('done', s.cars[them].stops > 0);
        chip.classList.toggle('soft', Boolean(s.cars[them].health.soft));
        // While there are stops to come it is they that decide the duel, and not the metres between the two of them.
        const c = contest.look(s);
        foe.stop.hidden = !c;
        foe.duel.hidden = Boolean(c);
        if (c) {
          put(foe.stop, c.kind === 'stays' ? fill(T.foeStays, { s: c.cost!.toFixed(1) }) : c.kind === 'box' ? (c.mine ? fill(T.boxClock, { a: c.time.toFixed(1), b: c.mine.toFixed(2) }) : c.time.toFixed(1)) : fill(c.kind === 'out' ? T.foeOut : c.kind === 'theirs' ? T.foeOwes : T.youOwe, { s: signed(-c.lead) }));
          foe.stop.className = `stop ${(c.kind === 'box' ? c.mine > 0 && c.time > c.mine : c.lead > 0) ? 'good' : ''}`;
        }
        dots[them].classList.toggle('near', c?.kind === 'out');
        gaps.push(g);
        if (gaps.length > 12) gaps.shift();
        // Up is good news whichever of the two is in front.
        const drift = gaps.length < 8 || s.phase !== 'live' ? 0 : gaps[0] - g;
        foe.way.className = drift > 0.06 ? 'up' : drift < -0.06 ? 'down' : '';
        chip.classList.toggle('behind', g < 0);
      }
    },
    say(text, kind = '', last = 1.6, slot = '') {
      const p = h('p', { class: kind, 'data-slot': slot }, text);
      if (slot) says.querySelector(`[data-slot="${slot}"]`)?.remove();
      while (says.children.length > 2) says.firstElementChild!.remove();
      says.append(p);
      setTimeout(() => p.remove(), last * 1000);
    },
    murmur(text, last) {
      if (!says.children.length || says.querySelector(':scope > [data-slot="soft"]:only-child')) this.say(text, '', last, 'soft');
    },
    told(t) {
      cardUntil = clockNow + WATCH;
      put(watch.time, `${t.time.toFixed(2)} s`);
      watch.how.replaceChildren(...[t.stop, t.away, t.wait ?? ''].filter(Boolean).map(q => h('span', {}, q)));
      put(watch.news, t.news);
      card.className = `gp-start gp-box gp-told ${t.kind}`;
      card.hidden = false;
      gauge.hidden = true;
    },
    left(how) {
      if (!card.hidden) watch.how.append(h('span', {}, how));
    },
    visited(v, had) {
      visitUntil = clockNow + VISITED;
      put(seen.time, `${v.time.toFixed(2)} s`);
      const by = had === null ? 0 : Math.round((v.time - had) * 100) / 100;
      put(seen.by, !v.plain || had === null ? '' : by < 0 ? `\u2212${(-by).toFixed(2)}` : `${T.best} ${had.toFixed(2)}`);
      seen.by.className = by < 0 && v.plain ? 'up' : '';
      seen.marks.replaceChildren(...markChips(T, v.marks));
    },
    foresee(n) {
      if (foreseen.kind === 'out') Object.assign(foreseen, { n, next: n, looks: 0 });
    },
    keys(b, p, g) {
      gas = g;
      put(boostKey, b);
      put(pitKey, p);
    },
    hush() {
      says.replaceChildren();
    },
    sector(time, d, note = '') {
      split.textContent = `${d === null ? lapTime(time) : delta(d)}${note ? ` · ${note}` : ''}`;
      split.className = d === null ? '' : d < 0 ? 'down' : 'up';
      splitUntil = clockNow + 2.6;
    }
  };
}
