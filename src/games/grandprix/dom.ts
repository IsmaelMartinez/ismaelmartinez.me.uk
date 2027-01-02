/** The little DOM the game's screens are built from. Text always goes in as text. */
import { CIRCUIT_DATA } from './circuits.data';
import type { CircuitId } from './circuits';

export type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = String(v);
    else if (k === 'style') e.style.cssText = String(v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat()) if (c) e.append(c);
  return e;
}

const NS = 'http://www.w3.org/2000/svg';
export function svg(tag: string, props: Record<string, string | number> = {}, ...kids: Node[]): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
}

export const fill = (s: string, values: Record<string, string | number>): string => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

export function lapTime(t: number): string {
  if (!Number.isFinite(t) || t <= 0) return '–:––.–––';
  const ms = Math.round(t * 1000);
  return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}
/** A figure inside words or facts, with the mark its language puts before the decimals. Lap times and the tower are a timing screen's, and keep their point. */
export const num = (T: { point: string }, v: number, places: number): string => v.toFixed(places).replace('.', T.point);
export const delta = (t: number): string => `${t < 0 ? '−' : '+'}${Math.abs(t).toFixed(3)}`;

/** A duel at a glance: how far each side has pulled the rope. Positive is the player's. */
export function pips(score: number, of: number): HTMLElement {
  const dots = (n: number, cls: string): HTMLElement[] => Array.from({ length: of }, (_, k) => h('i', { class: k < n ? cls : '' }));
  return h('span', { class: 'gp-pips', 'aria-hidden': 'true' }, dots(Math.max(0, score), 'mine'), h('b'), dots(Math.max(0, -score), 'theirs'));
}

/** Whether white reads better on it than black. */
export const isDark = (hex: string): boolean => {
  const v = parseInt(hex.slice(1), 16);
  return 0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255) < 140;
};

export interface MapShape {
  d: string;
  box: string;
}

/** The outline of a circuit straight from its survey, without building it. */
export function outline(id: CircuitId): MapShape {
  const p = CIRCUIT_DATA[id].nodes.split(' ').map(n => n.split(',').map(v => Number(v) / 10));
  const xs = p.map(q => q[0]);
  const ys = p.map(q => -q[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0;
  const t = Math.max(...ys) - y0;
  const pad = Math.max(w, t) * 0.05;
  return { d: `M${p.map(q => `${q[0].toFixed(0)} ${(-q[1]).toFixed(0)}`).join('L')}Z`, box: `${x0 - pad} ${y0 - pad} ${w + pad * 2} ${t + pad * 2}` };
}

export function circuitMap(id: CircuitId, cls: string): SVGElement {
  const { d, box } = outline(id);
  const size = Math.max(...box.split(' ').slice(2).map(Number));
  const s = CIRCUIT_DATA[id].nodes.split(' ')[0].split(',').map(v => Number(v) / 10);
  return svg('svg', { viewBox: box, class: cls, 'aria-hidden': 'true' },
    svg('path', { d, stroke: 'rgb(0 0 0 / .5)', 'stroke-width': size * 0.036 }),
    svg('path', { d, stroke: '#f5f2e9', 'stroke-width': size * 0.02 }),
    svg('circle', { cx: s[0], cy: -s[1], r: size * 0.022, fill: '#e2231a' }));
}
