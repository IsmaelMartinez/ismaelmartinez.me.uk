import { describe, expect, it } from 'vitest';
import { createRoom, luckOf, NOTHING, scene, seconds, snagOf, type Stop } from '../../src/games/grandprix/change';

/**
 * A crew's scenes are written into one room, frame after frame (`createRoom`), and the scripts of a stop are made once for all of it. None
 * of that may be seen: whoever starts afresh each time has to get the same figures to the last digit, with another crew at work in between.
 */
type Plan = Stop['plan'];
const FINE: Plan['wheels'] = ['fine', 'fine', 'fine', 'fine'];
const PLANS: Plan[] = [
  NOTHING, { ...NOTHING, front: 'bent' }, { ...NOTHING, front: 'gone' }, { ...NOTHING, rear: 'bent' }, { ...NOTHING, rear: 'gone', engine: true },
  { ...NOTHING, engine: true }, { ...NOTHING, wheels: ['bent', 'fine', 'gone', 'fine'] }, { ...NOTHING, wheels: ['fine', 'gone', 'fine', 'bent'] },
  { front: 'bent', rear: 'bent', engine: true, wheels: ['fine', 'bent', 'fine', 'fine'] }, { front: 'gone', rear: 'bent', engine: false, wheels: [...FINE] }
];
const long = (p: Plan): number => {
  const s = seconds(p);
  return Math.max(s.tyres, ...s.wheels, p.front === 'fine' ? 0 : s.front, p.rear === 'fine' ? 0 : s.rear, p.engine ? s.engine : 0);
};
const MOODS = ['perfect', 'good', 'poor', 'held'] as const;
/** The clock of one stop as the crew has it, all in one object that is written over. */
function* stop(k: number, dt: number): Generator<Stop> {
  // Each of them twice running, the second time taking longer over it or with another draw of the luck.
  const plan = PLANS[(k >> 1) % PLANS.length];
  const off = [0, 0.305, -0.6, 0.85, 0.12][(k < 20 ? k >> 1 : k) % 5];
  const held = k % 7 === 3 ? 1.5 : 0;
  const T = long(plan) + (k < 20 ? 0.35 * (k % 2) : 0);
  const o: Stop = { e: -3, T, plan, luck: luckOf(off), snag: snagOf(off, plan), mends: 1.5 + k % 3, dx: off, dz: k % 3 ? 0.2 : 0, togo: 60, go: 0, held: false, wet: k % 4 === 1, seat: k % 2 === 1, mood: MOODS[k % 4], late: k % 3 ? 0.4 : 0, now: k * 3.1 };
  for (let e = -3; e < T + 3.4 + held; e += dt) {
    const w = e - T - held;
    o.e = w > 0 ? T + w : Math.min(e, T);
    o.held = e > T && w <= 0;
    o.go = o.held ? 0 : Math.min(1, Math.max(0, w / 0.08));
    o.away = w > 0 ? w : undefined;
    o.togo = Math.max(0, -e * 20) - 3.2 * Math.max(0, w) ** 2;
    o.plan = { ...plan, wheels: [...plan.wheels] };
    o.now += dt;
    yield o;
  }
}
/** The first thing in which two scenes differ, or nothing. */
function differs(a: unknown, b: unknown, at = ''): string {
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return Object.is(a ?? null, b ?? null) || a === b ? '' : `${at}: ${String(a)} and ${String(b)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = differs((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`);
    if (d) return d;
  }
  return '';
}

/** Lists and people made afresh in a frame that can be seen in the scene: several hundred of them without a room. */
const NEW = 20;

describe('the room a crew works in', () => {
  it('changes nothing of what they do, with another crew at theirs in between', () => {
    const [mine, theirs] = [createRoom(), createRoom()];
    let seen = 0;
    for (let k = 0; k < 40; k++) {
      const others = stop(k * 3 + 7, 1 / 7);
      for (const o of stop(k, 1 / 11)) {
        const s = scene(o, mine);
        const their = others.next().value;
        if (their) scene(their, theirs);
        expect(differs(s, scene({ ...o })), `stop ${k} at ${o.e.toFixed(2)}`).toBe('');
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(4000);
  });

  it('hands back what it was handed the frame before, and not something new', () => {
    const room = createRoom();
    const all = new Set<unknown>();
    let had = 0;
    let frames = 0;
    // One stop to fill it, and then the same again.
    for (const again of [false, true]) {
      had = all.size;
      for (const o of stop(16, 1 / 30)) {
        const seen = new Set<unknown>();
        const lists = (v: unknown): void => {
          if (v === null || typeof v !== 'object' || seen.has(v)) return;
          seen.add(v);
          all.add(v);
          for (const w of Object.values(v)) lists(w);
        };
        lists(scene(o, room));
        frames += Number(again);
      }
    }
    expect((all.size - had) / frames).toBeLessThan(NEW);
  });
});
