/** @vitest-environment jsdom */
/** The water a car can feel, which the game says to steer round: that it is marked for itself on the road, felt at the wheel, heard, and known of before the race. */
import { describe, expect, it } from 'vitest';
import type { GameAudio } from '../../src/games/engine/audio';
import { DEEP, PUDDLES, RIM, SHEEN } from '../../src/games/grandprix/gl/materials';
import source from '../../src/games/grandprix/gl/materials.ts?raw';
import { circuits } from '../../src/games/grandprix/screens';
import { createRaceSound } from '../../src/games/grandprix/sound';
import { STRINGS } from '../../src/games/grandprix/strings';
import { createTouch } from '../../src/games/grandprix/touch';
import { POOL } from '../../src/games/grandprix/track';
import { browser } from './grandprix-speaker';

// The road shader's own lines, up to the rain's rings: the sheen, the puddle and its rim.
const words = PUDDLES.slice(0, PUDDLES.indexOf('// A drop')).replace(/\$\{[^}]*\}/g, '').replace(/fwidth\(athwart\)/g, 'dot').replace(/fwidth\(puddle\)/g, 'dot').replace(/\bfloat /g, 'let ').replace(/^\s*tar \*=.*$/m, '');
const road = new Function('o', `
  const { abs, max, min, sqrt } = Math, smoothstep = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const { d, deepness, dot, away, pace } = o, vPool = { x: deepness, y: 0 }, vViewPosition = { z: away }, wet_ = 1, wide = 1, mid = 0.5, edge = 1, rubber = 0, fine = 0.5;
  ${words} return { pool, deep, gleam };`) as (o: { d: number; deepness: number; dot: number; away: number; pace: number }) => { pool: number; deep: number; gleam: number };
const at = (d: number, deepness: number, o: { dot?: number; away?: number; pace?: number } = {}) => road({ d, deepness, dot: 0.05, away: 40, pace: 1.2, ...o });

describe('a puddle on the road', () => {
  it('is the only whole mirror there: the sheen of a wet road comes no nearer to one than half', () => {
    expect(SHEEN).toBeLessThanOrEqual(0.5);
    expect(at(0, 0).pool).toBeCloseTo(SHEEN);
    expect(at(0, 0.8)).toMatchObject({ pool: 1, deep: 1 });
  });

  it('has a pale rim where its water ends, and none across a shallow end or on a road with no water', () => {
    const rim = POOL * 0.86;
    expect(at(rim, 0.8).gleam).toBeGreaterThan(0.6);
    expect(at(0, 0.8).gleam).toBe(0);
    expect(at(rim + 1.2, 0.8).gleam).toBe(0);
    for (let d = 0; d < 5; d += 0.1) expect(at(d, 0.15).gleam).toBe(0);
  });

  it('keeps its rim seen from far off at speed, fainter where it is finer than a dot, and does not flash it under the nose', () => {
    const rim = POOL * 0.86;
    const [near, far] = [at(rim, 0.8, { away: 6 }).gleam, at(rim, 0.8, { dot: 2.2 }).gleam];
    expect(near).toBe(0);
    expect(far).toBeGreaterThan(0.2);
    expect(far).toBeLessThan(at(rim, 0.8).gleam);
    expect(at(rim, 0.8, { away: 6, pace: 0 }).gleam).toBeGreaterThan(0.6);
  });

  it('is darkened and given its rim after the reflection is laid on, more so on a phone, which has none', () => {
    expect(DEEP.lite).toBeGreaterThan(DEEP.full);
    expect(Number(RIM)).toBeLessThan(POOL);
    expect(source).toMatch(/mirrored\(s\);[^]{0,600}replace\('#include <opaque_fragment>', `outgoingLight \*= 1\.0 - \$\{lite \? DEEP\.lite : DEEP\.full\} \* deep/);
    // Rain on it, and none of that at a speed at which a ring is elsewhere by the next picture.
    expect(PUDDLES).toMatch(/gleam \+= [^;]*ring \* deep[^;]*pace/);
  });
});

describe('through it', () => {
  it('is a slap at the wheel, harder the faster, and on a phone however slight', () => {
    const slight = { ...createTouch().splash(0.2) };
    const hard = { ...createTouch().splash(0.9) };
    expect(slight.buzz).toBeGreaterThan(0);
    expect(hard.force).toBeGreaterThan(slight.force);
    expect(hard.ms).toBeGreaterThanOrEqual(150);
  });

  it('is not drowned at once by the tremble of a slide', () => {
    const touch = createTouch();
    touch.splash(0.6);
    const car = { vx: 60, surface: 'road', under: ['road', 'road', 'road', 'road'], place: { d: 0 }, gear: 4, shift: 0, boosting: false, slide: 0.9, rpm: 9000, pit: null } as unknown as Parameters<typeof touch.step>[0];
    expect(touch.step(car, 0.05).force).toBe(0);
    expect(touch.step(car, 0.3).force).toBeGreaterThan(0);
  });

  it('is heard, through the effects and not without them', () => {
    const b = browser();
    const heard = createRaceSound({ effectsBus: () => ({ ctx: b.ctx, out: b.node('out'), level: 0.3 }) } as unknown as GameAudio, () => Promise.reject(new Error('none')));
    heard.tick();
    const before = b.nodes.filter(n => n.kind === 'filter').length;
    heard.splash(0.6);
    expect(b.nodes.filter(n => n.kind === 'filter').length).toBe(before + 2);
    const mute = createRaceSound({ effectsBus: () => null } as unknown as GameAudio);
    expect(() => mute.splash(0.6)).not.toThrow();
  });
});

describe('before a single race', () => {
  const go = (): void => {};
  // jsdom has no scrolling, and the screen brings the chosen card into view.
  Element.prototype.scrollIntoView = go;
  const shelf = { best: {}, finish: {}, won: {}, times: null };
  const said = (el: HTMLElement): string[] => [...el.querySelectorAll('.gp-brief .gp-facts > div')].map(q => q.textContent!);

  it('says whether it will be wet or dry where the circuit is chosen, in every language, and not how likely it was', () => {
    for (const T of Object.values(STRINGS)) {
      for (const [wet, word] of [[true, T.wet], [false, T.dry]] as const) {
        const el = circuits(T, T.single, { ...shelf, wet: () => wet }, 'monza', go, go, go);
        expect(said(el)).toContain(`${T.weather}${word}`);
        expect(said(el).join(' ')).not.toContain('%');
      }
    }
  });

  it('says nothing of the weather where there is no race to be had', () => {
    const T = STRINGS.en;
    expect(said(circuits(T, T.trial, shelf, 'monza', go, go, go)).join(' ')).not.toContain(T.weather);
  });
});
