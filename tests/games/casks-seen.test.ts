import { describe, expect, it } from 'vitest';
import { createActing } from '../../src/games/casks/acting';
import { POSES as ANGELS_POSES } from '../../src/games/casks/angels';
import { closing, nearMouth } from '../../src/games/casks/butcher-close';
import { SIGN } from '../../src/games/casks/hill';
import { farOff } from '../../src/games/casks/deck';
import { fetchPast } from '../../src/games/casks/later';
import { HATTED, PACO } from '../../src/games/casks/marks';
import { ARMS } from '../../src/games/casks/mum';
import { PLACES, type Spot } from '../../src/games/casks/places';
import { LOFT, paintLoft } from '../../src/games/casks/scene';
import { visible, type Weather } from '../../src/games/casks/story';
import type { Ctx } from '../../src/games/casks/brush';
import { SHOUTS } from '../../src/games/casks/spyglass';
import { play, staged } from './casks-play';

await fetchPast();

/** A sheet of paper that only knows which of its dots have been painted. */
function paper(wide: number, tall: number): { ctx: Ctx; bare: () => number } {
  const dots = new Uint8Array(wide * tall);
  let m = [0.5, 0, 0, 0.5, 0, 0];
  const kept: number[][] = [];
  const by = (x: number, y: number, across: number, down: number) => (m = [m[0] * across, m[1], m[2], m[3] * down, m[4] + x * m[0], m[5] + y * m[3]]);
  const ctx = {
    canvas: { width: wide, height: tall }, fillStyle: '', globalAlpha: 1,
    save: () => void kept.push(m), restore: () => void (m = kept.pop()!), translate: (x: number, y: number) => void by(x, y, 1, 1), scale: (x: number, y: number) => void by(0, 0, x, y),
    getTransform: () => ({ a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }), setTransform: (...to: number[]) => void (m = to),
    fillRect(x: number, y: number, w: number, h: number) {
      const [l, t, r, b] = [x * m[0] + m[4], y * m[3] + m[5], (x + w) * m[0] + m[4], (y + h) * m[3] + m[5]].map(Math.round);
      for (let j = Math.max(0, t); j < Math.min(tall, b); j++) dots.fill(1, j * wide + Math.max(0, l), j * wide + Math.max(0, l, Math.min(wide, r)));
    }
  };
  return { ctx: ctx as unknown as Ctx, bare: () => dots.reduce((n, d) => n + (d ? 0 : 1), 0) };
}

describe('Two Casks: what is seen', () => {
  it('has a whole sky over the picture on a phone held upright, in any weather', () => {
    for (const stage of ['beach', 'square'] as const) for (const weather of ['sun', 'rain', 'wind', 'fog'] as Weather[]) {
      const p = paper(320, LOFT);
      paintLoft(p.ctx, stage, weather);
      expect(p.bare(), `${stage} ${weather}`).toBe(0);
    }
  });

  it('leaves the island where it is until he has waved at somebody, and never brings it back', () => {
    const [near, far] = [farOff(SHOUTS[0], true, null), farOff(SHOUTS.at(-1)!, true, null)];
    expect(far).toBeLessThan(near);
    expect(farOff(null, true, near)).toBe(near);
    expect(farOff(SHOUTS[0], true, far)).toBe(far);
  });

  it('goes up close for the hand that is up, with the telling of it at the foot', () => {
    const s = staged('butcher', 'sun', []);
    for (const key of ['week.hand', 'week.quim'] as const) expect(closing({ story: s, line: { key, age: 1 } })).toBe('hand');
    expect(nearMouth('title', 'hand', 0)).toMatchObject({ below: true });
    expect(nearMouth('title', 'hand', 0)!.y).toBeGreaterThan(270);
  });

  it('turns him to whoever he is blaming', () => {
    const s = staged('butcher', 'sun', ['sawButcher', 'packed', 'aired'], []);
    s.talk = 'others';
    const step = createActing();
    const paco = { x: PLACES.butcher.hamish!.stand[0], face: 1 as const, walking: false };
    const at = (key: 'ask.others.nuria' | 'ask.others.quim', clock: number) => step({ story: s, paco, speaking: 'paco', line: { key }, clock, still: true } as unknown as Parameters<typeof step>[0]).face;
    expect(at('ask.others.nuria', 1)).toBe(-1);
    expect(at('ask.others.quim', 9)).toBe(1);
  });

  it('keeps the sign at the bridge clear of whoever stands and talks to the troll', () => {
    const [stand] = PLACES.hill.troll!.stand;
    const [x, , w] = PLACES.hill.bridge!.box;
    expect(SIGN.x * 2 + 44).toBeLessThan(stand - 28);
    expect(x + w).toBeGreaterThan(SIGN.x * 2 + 36);
  });

  it('has the captain and the lawyer to be pressed in the front row, and nobody on top of anybody', () => {
    const s = staged('butcher', 'sun', ['sawButcher', 'packed', 'aired'], []);
    for (const who of ['captain', 'lawyer'] as const) {
      expect(play(s, 'look', who)).toEqual([`crowd.${who}`]);
      expect(play(s, 'talk', who)).toEqual([`party.${who}`]);
      expect(play(s, 'talk', who)).toEqual([`party.${who}2`]);
    }
    const row = (['nuria', 'carme', 'granny', 'fisher', 'lawyer', 'hamish', 'dolors', 'captain', 'quim'] as Spot[]).map(w => PLACES.butcher[w]!.box);
    row.slice(1).forEach((b, i) => expect(b[0]).toBeGreaterThanOrEqual(row[i][0] + row[i][2]));
    s.flags.against = true;
    expect(visible(s)).not.toContain('captain');
  });

  it('chalks him up with the hat on, once he has it on', () => {
    const rows = HATTED[0].split(' ');
    expect(rows).toHaveLength(10);
    for (const row of rows) expect(row).toHaveLength(9);
    for (const c of new Set(rows.join('').replace(/\./g, ''))) expect(HATTED[1][c], c).toBeDefined();
    expect(rows.slice(-5)).toEqual(PACO[0].split(' ').slice(-5));
  });

  it('keeps one hand out of the way of the other: a cross made with one, a spoon clear of a receiver', () => {
    const crosses = (['cross0', 'cross1', 'cross2', 'cross3'] as const).map(k => ANGELS_POSES[k]);
    for (const p of crosses) {
      expect(p.far).toEqual(crosses[0].far);
      expect(Math.hypot(p.far[2] + 6 - (p.near[2] - 6), p.far[3] - p.near[3])).toBeGreaterThan(9);
    }
    const [, receiver, , spoon] = ARMS.point;
    expect(spoon[1] - receiver[1]).toBeGreaterThan(14);
  });
});
