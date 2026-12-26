/** What the driver reads while driving. The DOM is built once; frames only change text and transforms that moved. */
import { h, svg, outline, lapTime, delta, fill } from './dom';
import { IDLE, REDLINE } from './car';
import { gapTo } from './track';
import { timeGap, type Session } from './race';
import { TEAMS } from './teams';
import { WHEELS, type Part } from './damage';

export interface Hud {
  el: HTMLElement;
  bind(s: Session, rival: string | null, target: number | null): void;
  /** A new time to beat, leaving what is being said alone. */
  aim(target: number | null): void;
  update(s: Session, now: number): void;
  say(text: string, kind?: '' | 'big' | 'good' | 'bad', last?: number): void;
  hush(): void;
  /** What to press for the boost and the pits on the device in hand. */
  keys(boost: string, pit: string): void;
  sector(time: number, d: number | null): void;
}

const dark = (hex: string): boolean => {
  const v = parseInt(hex.slice(1), 16);
  return 0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255) < 140;
};

export function createHud(T: Record<string, string>): Hud {
  const put = (e: Element, v: string): void => {
    if (e.textContent !== v) e.textContent = v;
  };
  const place = h('b');
  const lap = h('span');
  const of = h('span');
  const pos = h('div', { class: 'pos' }, place, h('div', {}, of, lap));
  const tower = h('div', { class: 'gp-tower' });
  const clock = h('b');
  const best = h('span');
  const split = h('span');
  const times = h('div', { class: 'gp-times' }, clock, best, h('br'), split);
  const speed = h('b');
  const gear = h('span', { class: 'gear' });
  const revs = h('div', { class: 'revs' }, Array.from({ length: 16 }, () => h('i')));
  const boostBar = h('i');
  const boostKey = h('kbd');
  const boost = h('div', { class: 'boost' }, boostBar);
  const boostRow = h('div', { class: 'gp-boost' }, h('span', {}, T.kBoost), boostKey, boost);
  const dash = h('div', { class: 'gp-dash' }, h('div', { class: 'speed' }, speed, h('span', {}, 'km/h'), gear), revs, boostRow);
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
  const fit = h('div', { class: 'gp-fit' }, svg('svg', { viewBox: '-1 0 46 92' }, svg('path', { d: 'M20 10 H24 L28 40 L33 46 V56 H27 L25 82 H19 L17 56 H11 V46 L16 40Z', fill: 'rgb(245 242 233 / .35)' }), ...Object.values(parts)),
    h('div', {}, h('span', {}, T.tyres), h('div', { class: 'wear' }, wear), h('span', {}, T.btnPit, ' ', pitKey), crew));
  const mini = h('div', { class: 'gp-mini' });
  const says = h('div', { class: 'gp-say', role: 'status' });
  const arrows = [h('i'), h('i'), h('i')];
  const close = h('div', { class: 'gp-close' }, arrows);
  const el = h('div', { class: 'gp-hud' }, pos, tower, times, mini, dash, fit, says, close);

  let dots: SVGElement[] = [];
  let rows: { p: HTMLElement; n: HTMLElement; name: HTMLElement; gap: HTMLElement }[] = [];
  let rival: string | null = null;
  let target: number | null = null;
  let slow = 0;
  let lit = -1;
  let splitUntil = 0;
  let clockNow = 0;
  return {
    el,
    bind(s, who, aim) {
      rival = who;
      target = aim;
      says.replaceChildren();
      split.textContent = '';
      slow = 0;
      const race = s.mode === 'race';
      pos.hidden = tower.hidden = !race;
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
      rows = Array.from({ length: Math.min(8, s.cars.length) }, () => {
        const n = h('i');
        const name = h('span');
        const gap = h('span');
        const p = h('p', {}, n, name, gap);
        return { p, n, name, gap };
      });
      tower.replaceChildren(...rows.map(r => r.p));
    },
    aim(to) {
      target = to;
    },
    update(s, now) {
      clockNow = now;
      const me = s.cars[s.player];
      put(speed, String(Math.round(Math.hypot(me.vx, me.vy) * 3.6)));
      put(gear, me.vx < 1 && s.phase === 'grid' ? 'N' : String(me.gear));
      const on = Math.round(Math.max(0, (me.rpm - IDLE) / (REDLINE - IDLE)) * 16);
      if (on !== lit) {
        lit = on;
        [...revs.children].forEach((c, k) => c.classList.toggle('on', k < on));
      }
      boostBar.style.transform = `scaleX(${me.boost.toFixed(3)})`;
      boostRow.classList.toggle('go', me.boosting);
      boostRow.classList.toggle('full', me.boost > 0.3 && !me.boosting);
      dots.forEach((d, k) => d.setAttribute('transform', `translate(${s.cars[k].x.toFixed(1)} ${s.cars[k].z.toFixed(1)})`));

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

      const running = me.lap >= 0 && s.phase === 'live' ? s.time - me.lapStart : me.finished ? me.lastLap : 0;
      put(clock, running > 0 ? lapTime(running) : '');
      if (now >= splitUntil && split.textContent) split.textContent = '';
      if (now < slow) return;
      slow = now + 0.2;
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
        const what = (p: string): string => ((WHEELS as readonly string[]).includes(p) ? T.wheel : T[p]);
        if (me.pit?.phase === 'stop') {
          let spent = me.pit.total - me.pit.left;
          const job = me.pit.jobs.find(j => (spent -= j.seconds) < 0) ?? me.pit.jobs[me.pit.jobs.length - 1];
          put(crew, `${what(job.part)} ${Math.max(0, me.pit.left).toFixed(1)}`);
        } else put(crew, me.pit ? T.inPits : me.boxing ? T.boxing : '');
        fit.classList.toggle('call', me.boxing || Boolean(me.pit));
      }
      const goal = target ?? (me.bestLap || null);
      put(best, goal ? `${target ? T.target : T.best} ${lapTime(goal)}` : '');
      if (s.mode !== 'race') return;
      put(place, String(me.position));
      put(of, `/ ${s.cars.length}`);
      put(lap, fill(T.lap, { n: Math.min(s.laps, Math.max(1, me.lap + 1)), of: s.laps }));
      const order = s.cars.map((_, k) => k).sort((a, b) => s.cars[a].position - s.cars[b].position);
      // The leader, then the cars round the player.
      const from = Math.max(1, Math.min(order.length - rows.length + 1, me.position - 4));
      const shown = [order[0], ...order.slice(from, from + rows.length - 1)];
      rows.forEach((r, q) => {
        const k = shown[q];
        const c = s.cars[k];
        const colour = TEAMS[c.entry.team].base;
        put(r.n, String(c.position));
        r.n.style.setProperty('--c', colour);
        r.n.style.setProperty('--k', dark(colour) ? '#fff' : '#111');
        put(r.name, k === s.player ? T.you : c.entry.driver.short);
        r.p.className = k === s.player ? 'me' : c.entry.driver.id === rival ? 'foe' : '';
        const g = k === s.player ? 0 : c.dist > me.dist ? timeGap(s, k, s.player) : -timeGap(s, s.player, k);
        put(r.gap, k === s.player ? '' : `${g > 0 ? '−' : '+'}${Math.abs(g).toFixed(1)}`);
      });
    },
    say(text, kind = '', last = 1.6) {
      const p = h('p', { class: kind }, text);
      while (says.children.length > 2) says.firstElementChild!.remove();
      says.append(p);
      setTimeout(() => p.remove(), last * 1000);
    },
    keys(b, p) {
      put(boostKey, b);
      put(pitKey, p);
    },
    hush() {
      says.replaceChildren();
    },
    sector(time, d) {
      split.textContent = d === null ? lapTime(time) : delta(d);
      split.className = d === null ? '' : d < 0 ? 'down' : 'up';
      splitUntil = clockNow + 2.6;
    }
  };
}
