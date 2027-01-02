/** @vitest-environment jsdom */
/** The water a car can feel, which the game says to steer round: that it is marked for itself on the road, felt at the wheel, heard, and known of before the race. */
import { describe, expect, it } from 'vitest';
import type { GameAudio } from '../../src/games/engine/audio';
import { DEEP, DRIED, GLEAM, PUDDLES, SHEEN, WATER } from '../../src/games/grandprix/gl/materials';
import source from '../../src/games/grandprix/gl/materials.ts?raw';
import stage from '../../src/games/grandprix/gl/stage.ts?raw';
import game from '../../src/games/grandprix/game.ts?raw';
import { DEFAULTS } from '../../src/games/grandprix/records';
import { circuits } from '../../src/games/grandprix/screens';
import { createRaceSound } from '../../src/games/grandprix/sound';
import { STRINGS } from '../../src/games/grandprix/strings';
import { createTouch } from '../../src/games/grandprix/touch';
import { createDrill, createSession, DRIEST, driedBy, putOnTrack, tickSession, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, driedAt, DRYING, DS, sampleAt, waterAt } from '../../src/games/grandprix/track';
import { rubberOf } from '../../src/games/grandprix/trackside';
import { browser } from './grandprix-speaker';

// The road shader's own lines, up to the rain's rings: the drying line, the puddle's depth, the sheen and the edge.
const words = PUDDLES.slice(0, PUDDLES.indexOf('// A drop')).replace(/fwidth\((vRoad\.x|puddle)\)/g, 'dot').replace(/\bfloat /g, 'let ').replace(/^\s*tar \*?=.*$/gm, '');
const road = new Function('o', `
  const { abs, max, min, sqrt, sin, floor } = Math, clamp = (v, a, b) => min(b, max(a, v)), smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const { s, d, line, mid, waterD, deepness, rubber_, dot, away, pace, dried, lap } = o, vRoad = { x: s, z: line }, vPool = { x: deepness, y: waterD }, vMore = { x: rubber_ }, vViewPosition = { z: away };
  const wet_ = 1, wide = 1, edge = 1, rubber = 0, fine = 0.5;
  ${words} return { pool, puddle, deep, gleam, dry };`) as (o: Record<string, number>) => { pool: number; puddle: number; deep: number; gleam: number; dry: number };

const t = buildTrack('imola', true);
const rubber = rubberOf(t);
/** What the shader is told at this place, as `world.ts` tells it. */
const seen = (s: number, d: number, dried = 0, o: Record<string, number> = {}) => road({
  s, d, line: sampleAt(t, t.line, s), mid: 0.5, waterD: sampleAt(t, t.waterD, s), deepness: sampleAt(t, t.water, s), rubber_: sampleAt(t, rubber, s), dot: 0.05, away: 40, pace: 1.2, dried, lap: t.length, ...o
});
const felt = (s: number, d: number, dried = 0): number => waterAt(t, s, d, driedAt(t, rubber, s, d, dried));
/** Where the water lies, a puddle after another, and each one's stretch of road. */
const pools = ((): [number, number][] => {
  const found: [number, number][] = [];
  for (let i = 1; i < t.n; i++) {
    if (t.water[i] && !t.water[i - 1]) found.push([(i - 1) * DS, (i - 1) * DS]);
    if (t.water[i] && found.length) found[found.length - 1][1] = (i + 1) * DS;
  }
  return found;
})();
const deepest = ((): number => t.water.indexOf(Math.max(...t.water)) * DS)();
/** The two edges of the water across the road every quarter metre along a puddle, whatever lies between them. */
const outline = ([from, to]: [number, number]): ([number, number] | null)[] => Array.from({ length: Math.floor((to - from) * 4) + 1 }, (_, k) => {
  const s = from + k / 4, wet: number[] = [];
  for (let d = -t.half; d <= t.half; d += 0.05) if (felt(s, d) > 0.12) wet.push(d);
  return wet.length ? [wet[0], wet[wet.length - 1]] : null;
});

describe('a puddle on the road', () => {
  it('is felt where it is seen, as the line dries as well, and all round the lap', () => {
    let wet = 0;
    for (const [from, to] of pools) {
      for (let s = from; s < to; s += 0.37) {
        for (let d = -6; d <= 6; d += 0.23) {
          for (const dried of [0, 0.4, 0.8]) {
            const q = seen(s, d, dried);
            expect(q.puddle).toBeCloseTo(felt(s, d, dried), 4);
            expect(q.dry).toBeCloseTo(driedAt(t, rubber, s, d, dried), 4);
            // The grid is painted on metres counted up to the line from below.
            expect(seen(s - t.length, d, dried).puddle).toBeCloseTo(q.puddle, 3);
            wet += q.puddle;
          }
        }
      }
    }
    expect(wet).toBeGreaterThan(100);
  });

  it('gives the card no bare whole number to multiply by a fraction, which it will not draw a road with', () => {
    expect(WATER.replace(/\/\/.*$/gm, '')).not.toMatch(/(?<![\w.])\d+(?![\w.])/);
  });

  it('has no straight side longer than a couple of metres, and no straight end', () => {
    for (const pool of pools) {
      const edges = outline(pool);
      for (const side of [0, 1]) {
        // The longest run of it that keeps within 12 cm of a straight line.
        let longest = 0;
        for (let a = 0; a < edges.length; a++) {
          for (let b = a + 2; b < edges.length; b++) {
            const run = edges.slice(a, b + 1);
            // Where the water reaches the road's own edge, that is what is straight.
            if (run.some(e => !e || Math.abs(e[side]) > t.half - 0.1)) break;
            const at = (k: number): number => run[k]![side];
            if (!run.every((_, k) => Math.abs(at(k) - (at(0) + ((at(run.length - 1) - at(0)) * k) / (run.length - 1))) < 0.1)) break;
            longest = Math.max(longest, (b - a) / 4);
          }
        }
        expect(longest).toBeLessThanOrEqual(3.5);
      }
      // It comes to its end narrowly: a square one is as wide at its last as anywhere.
      const there = edges.filter(e => e !== null);
      if (!there.length) continue;
      for (const e of [there[0], there[there.length - 1]]) expect(e[1] - e[0]).toBeLessThan(2);
    }
  });

  it('is the only whole mirror there: the sheen of a wet road comes no nearer to one than half', () => {
    expect(SHEEN).toBeLessThanOrEqual(0.5);
    expect(seen(0, 0, 0, { deepness: 0 }).pool).toBeCloseTo(SHEEN);
    const d = sampleAt(t, t.waterD, deepest);
    expect(seen(deepest, d)).toMatchObject({ pool: 1, deep: 1 });
  });

  it('has a pale edge where the water is shallow, broken and no brighter than a third of the sky, and none on a road with no water', () => {
    const all: number[] = [];
    for (let s = deepest - 6; s < deepest + 6; s += 0.5) for (let d = -t.half; d < t.half; d += 0.05) {
      const q = seen(s, d);
      if (!q.puddle) expect(q.gleam).toBe(0);
      all.push(q.gleam * GLEAM);
    }
    expect(Math.max(...all)).toBeGreaterThan(0.1);
    expect(Math.max(...all)).toBeLessThan(0.34);
    const d = sampleAt(t, t.waterD, deepest);
    for (let off = 0; off < 5; off += 0.1) expect(seen(0, d + off, 0, { deepness: 0 }).gleam).toBe(0);
    // Under the nose at speed there is none, or it would only flash.
    for (let off = 0; off < 4; off += 0.1) expect(seen(deepest, d + off, 0, { away: 6 }).gleam).toBe(0);
  });

  it('has a bank broken by the grain of the road, and no water where there is none', () => {
    const d = sampleAt(t, t.waterD, deepest);
    let broken = 0;
    for (let off = 0; off < 4; off += 0.1) {
      const [low, high] = [0.35, 0.65].map(mid => seen(deepest, d + off, 0, { mid }));
      if (!low.puddle) expect(high.deep).toBe(0);
      broken = Math.max(broken, high.deep - low.deep);
    }
    expect(broken).toBeGreaterThan(0.2);
  });

  it('is darkened and given its edge after the reflection is laid on, and only gently on a phone', () => {
    // A phone's is little else but this dark, and any deeper it is a shape cut out of the road.
    expect(DEEP.lite).toBeLessThan(0.4);
    expect(source).toMatch(/mirrored\(s\);[^]{0,900}replace\('#include <opaque_fragment>', `outgoingLight \*= 1\.0 - \$\{lite \? DEEP\.lite : DEEP\.full\} \* deep/);
    // Rain on it, and none of that at a speed at which a ring is elsewhere by the next picture.
    expect(PUDDLES).toMatch(/gleam \+= [^;]*ring \* deep[^;]*pace/);
    // Looked down into, the edge gives back less of the sky, or from a camera overhead it is an outline drawn round the water.
    expect(source).toContain('* gleam * (1.0 - 0.6 * smoothstep(0.2, 0.6, dot(normal, normalize(vViewPosition))));');
    // And a dried line throws little of the world back, and is no longer slick.
    expect(source).toContain("'float shows = (1.0 - 0.9 * dry) * shineOn *'");
    expect(source).toContain('${wet}.0 * (1.0 - dry));');
  });
});

describe('the line that dries', () => {
  const grid = (laps: number): Session => createSession(t, { mode: 'race', laps, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 3 });
  /** As if the whole field had come this many laps. */
  const after = (s: Session, laps: number): Session => {
    for (const c of s.cars) c.dist = laps * t.length;
    s.phase = 'live';
    tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, 1 / 60);
    return s;
  };

  it('is as wet as ever on the grid, barely begun at the flag of three laps, plain at five and clear at ten, and never dry', () => {
    expect(after(grid(10), -0.001).dried).toBe(0);
    const [three, five, ten] = [3, 5, 10].map(laps => after(grid(laps), laps).dried);
    expect(three).toBeGreaterThan(0.08);
    expect(three).toBeLessThan(0.2);
    expect(five).toBeGreaterThan(0.3);
    expect(five).toBeLessThan(0.45);
    expect(ten).toBeGreaterThan(0.7);
    expect(after(grid(10), 99).dried).toBe(DRIEST);
    // By what has been driven and not by the clock, and a little at a time.
    for (let laps = 0; laps < 12; laps += 0.01) expect(driedBy((laps + 0.01) * 16) - driedBy(laps * 16)).toBeLessThan(0.002);
    expect(after(grid(10), 5).dried).toBe(after(grid(5), 5).dried);
  });

  it('is only a race in the rain that dries: not a dry one, a lap alone, qualifying or the practice of a stop', () => {
    const o = { entries: entriesOf(newCareer()), difficulty: 'pro' as const, seed: 3 };
    for (const s of [
      createSession(buildTrack('imola'), { ...o, mode: 'race', laps: 5 }),
      createSession(t, { ...o, mode: 'trial', laps: 5 }),
      createSession(t, { ...o, mode: 'quali', laps: 1 }),
      createDrill(t, o)
    ]) expect(after(s, 5).dried).toBe(0);
  });

  it('lies on the racing line alone, the wheel tracks first, more where rubber is laid and less in a hollow, and never altogether', () => {
    const plain = new Float32Array(t.n);
    for (let s = 40; s < t.length; s += 97) {
      const line = sampleAt(t, t.line, s);
      for (const side of [-1, 1]) {
        expect(driedAt(t, plain, s, line + side * 3.5, DRIEST)).toBe(0);
        expect(driedAt(t, plain, s, line + side * 0.84, 0.15)).toBeGreaterThan(driedAt(t, plain, s, line, 0.15) * 1.3);
      }
      expect(driedAt(t, plain, s, line, 9)).toBeLessThanOrEqual(DRYING.most);
      if (!sampleAt(t, t.water, s)) expect(driedAt(t, new Float32Array(t.n).fill(1), s, line, 0.4)).toBeGreaterThan(driedAt(t, plain, s, line, 0.4));
    }
    const s = deepest, line = sampleAt(t, t.line, s);
    const level = { ...t, water: new Float32Array(t.n) };
    expect(driedAt(t, plain, s, line, 0.4)).toBeLessThan(driedAt(level, plain, s, line, 0.4));
  });

  it('takes a puddle that lies on it with it, in feel as in picture, and leaves one that does not', () => {
    let on = 0, dried = 0, off = 0;
    for (const [from, to] of pools) for (let s = from; s < to; s += 0.5) {
      const line = sampleAt(t, t.line, s);
      for (let d = -t.half; d < t.half; d += 0.2) {
        if (Math.abs(d - line) > 3) off = Math.max(off, Math.abs(felt(s, d, DRIEST) - felt(s, d)));
        else if (Math.abs(Math.abs(d - line) - 0.84) < 0.3) {
          on += felt(s, d);
          dried += felt(s, d, DRIEST);
        }
      }
    }
    expect(off).toBe(0);
    expect(on).toBeGreaterThan(10);
    expect(dried).toBeLessThan(on * 0.6);
  });

  it('is much paler far off than near, where so pale a grey is a stripe of white paint down the road', () => {
    // Far off it loses the sky's glare as it pales, and at a quarter grey could not be seen from the seat; near to, half grey was whiter than any dry road.
    expect(DRIED.far).toBeGreaterThan(0.4);
    expect(DRIED.near).toBeLessThan(0.3);
    expect(PUDDLES).toContain('tar = mix(tar, mix(0.27, 0.46, smoothstep(8.0, 45.0, vViewPosition.z))');
  });

  it('is handed on to the road and the spray from the race being driven', () => {
    expect(game).toContain('dried: s.dried,');
    expect(stage).toContain('surfaces.dried.value = dried;');
    expect(stage).toMatch(/fx\.update\([^;]*, dried\);/);
  });

  it('is what a wheel of the player\'s meets', () => {
    const s = grid(10);
    const me = s.cars[s.player];
    const sink = (laps: number, u: number): boolean => {
      after(s, laps);
      putOnTrack(t, me, u, sampleAt(t, t.line, u));
      me.vx = 60;
      me.vy = me.r = 0;
      // A car sent home by the other end of this is fetched back out.
      s.phase = 'live';
      me.finished = 0;
      s.dry = true;
      return tickSession(s, { steer: 0, throttle: 1, brake: 0, boost: false }, 1 / 60).some(e => e.type === 'splash');
    };
    let before = 0, since = 0;
    for (const [from, to] of pools) for (let u = from; u < to; u += 2) {
      before += Number(sink(0, u));
      since += Number(sink(10, u));
    }
    expect(before).toBeGreaterThan(8);
    expect(since).toBeLessThan(before * 0.7);
  });
});

describe('through it', () => {
  it('is one slap to a puddle, however its edge goes in and out under the wheels', () => {
    const s = createSession(t, { mode: 'trial', laps: 9, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 3 });
    const me = s.cars[s.player];
    for (const [from, to] of pools) {
      let slaps = 0;
      for (let u = from - 4; u < to; u += 1) {
        putOnTrack(t, me, u, sampleAt(t, t.line, u));
        me.vx = 60;
        me.vy = me.r = 0;
        if (tickSession(s, { steer: 0, throttle: 1, brake: 0, boost: false }, 1 / 120).some(e => e.type === 'splash')) slaps++;
      }
      expect(slaps).toBeLessThanOrEqual(1);
    }
  });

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
        const el = circuits(T, T.single, { ...shelf, wet: () => wet, race: { set: { ...DEFAULTS }, options: go, drill: go } }, 'monza', go, go, go);
        // Said once, in the line of the race's settings.
        expect(el.querySelector('.gp-setup')!.textContent).toContain(` · ${word.toLowerCase()} · `);
        expect(said(el).join(' ')).not.toContain(T.weather);
        expect(said(el).join(' ')).not.toContain('%');
      }
    }
  });

  it('says nothing of the weather where there is no race to be had', () => {
    const T = STRINGS.en;
    expect(said(circuits(T, T.trial, shelf, 'monza', go, go, go)).join(' ')).not.toContain(T.weather);
  });
});
