/** The joints across the road, which go by under the car: that there is one every forty to seventy metres and more, that they can be seen, and that none of them flickers. */
import { describe, expect, it } from 'vitest';
import { TRACKSIDE } from '../../src/games/grandprix/trackside';
import source from '../../src/games/grandprix/gl/materials.ts?raw';

const block = source.slice(source.indexOf('const JOINTS = '), source.indexOf('}`;', source.indexOf('const JOINTS = ')));
// What a phone draws of it, in the shader's own words, with the tone it leaves the road in for an answer.
const light = block.slice(block.indexOf('float jAt'), block.indexOf('#ifndef LITE'));
const words = light.replace(/fwidth\(vRoad\.x\)/g, 'wide').replace(/vRoad\.x/g, 'x').replace(/vec2\(/g, 'two(').replace(/\bfloat /g, 'let ');
// On the oldest road there is, whose lengths differ most.
const PATCHED = Math.max(...Object.values(TRACKSIDE).map(l => 0.06 + 0.10 * l.age));
const tone = new Function('PATCHED', 'x', 'wide', `
  const { floor, min, max } = Math, clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, step = (a, v) => (v < a ? 0 : 1), two = (a, b) => [a, b];
  const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = p => { const v = Math.sin(p[0] * 12.9898 + p[1] * 78.233) * 43758.5453; return v - floor(v); };
  const bar = (a, lo, hi, p) => ${/float bar\([^)]*\) \{ return (.*?); \}/.exec(source)![1]};
  let tar = 1; ${words} return tar;`).bind(null, PATCHED) as (x: number, wide: number) => number;

/** The rows of a phone's picture below the horizon, from an eye just over a metre up: how far away each of them is, and how much road there is in it. */
const rows = Array.from({ length: 190 }, (_, k) => (1.15 * 420) / (k + 3)).map((z, k, all) => ({ z, wide: k ? all[k - 1] - z : 0 })).slice(1);
/** How light the road is in each row, from one picture to the next, `by` metres further on each time. */
const film = (from: number, by: number, n: number): number[][] => Array.from({ length: n }, (_, f) => rows.map(r => tone(from + f * by + r.z, r.wide)));

describe('the joints across the road', () => {
  it('come every forty to seventy metres, and can be seen', () => {
    const at: number[] = [];
    for (let x = 0.02; x < 5000; x += 0.02) if (tone(x, 0.01) < 0.75 && (!at.length || x - at[at.length - 1] > 1)) at.push(x);
    const gaps = at.slice(1).map((x, k) => x - at[k]);
    expect(Math.min(...gaps)).toBeGreaterThan(39);
    expect(Math.max(...gaps)).toBeLessThan(69);
    // Some way ahead already, where the eye is.
    const ahead = rows.filter(r => r.z > 9 && r.z < 14);
    expect(ahead.length).toBeGreaterThan(5);
    expect(Math.min(...at.flatMap(x => ahead.map(r => tone(x, r.wide))))).toBeLessThan(0.93);
  });

  it('do not flicker while the car creeps: as one goes by, no row grows darker and lighter more than the once', () => {
    let most = 0;
    for (let from = 0; from < 600; from += 30) {
      const pictures = film(from, 0.03, 60);
      for (let r = 0; r < rows.length; r++) {
        // Turns of any size: a swing back by more than anybody could see begins the next one.
        let [turns, way, last] = [0, 0, pictures[0][r]];
        for (const p of pictures) {
          if (Math.abs(p[r] - last) < 0.015) {
            if ((p[r] - last) * way > 0) last = p[r];
            continue;
          }
          if ((p[r] - last) * way < 0) turns++;
          way = Math.sign(p[r] - last);
          last = p[r];
        }
        most = Math.max(most, turns);
      }
    }
    expect(most).toBeLessThan(2);
  });

  it('do not flash at full speed: the road under the car goes by without the foot of the picture blinking, and a joint far off no blacker than there is of it', () => {
    const pictures = film(0, 80 / 60, 1200);
    const change = (f: number, k: number): number => Math.abs(pictures[f][k] - pictures[f - 1][k]);
    const [near, far] = [rows.flatMap((r, k) => (r.z < 12 ? [k] : [])), rows.flatMap((r, k) => (r.z > 25 ? [k] : []))];
    let [blink, jump] = [0, 0];
    for (let f = 1; f < pictures.length; f++) {
      blink = Math.max(blink, near.reduce((sum, k) => sum + change(f, k), 0) / near.length);
      jump = Math.max(jump, ...far.map(k => change(f, k)));
    }
    expect(blink).toBeLessThan(0.12);
    expect(jump).toBeLessThan(0.2);
  });

  it('keep an edge as rough as the one a repair has for the ground nearby: further on that was a row of dark teeth', () => {
    const line = /float ragged = (.*?);/.exec(source)![1];
    const step = `(a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }`;
    const ragged = new Function('mid', 'fine', 'laidPx', `const smoothstep = ${step}; return ${line};`) as (mid: number, fine: number, px: number) => number;
    // How far the edge runs to and fro, for metres of road to a dot of the picture.
    const swing = (px: number): number => Math.abs(ragged(0.8, 0.8, px) - ragged(0.2, 0.2, px));
    expect(swing(0.03)).toBeGreaterThan(0.2);
    for (const px of [0.1, 0.16, 0.25, 0.5, 2]) expect(swing(px), `${px}`).toBeLessThan(px * 3);
    for (const px of [0.25, 0.5, 2]) expect(swing(px)).toBe(0);
  });

  it('are measured above with the strength the road gives them', () => {
    expect(source).toContain('#define PATCHED ${f1(0.06 + 0.10 * local.age)}');
  });

  it('are asked of the road alone, and the patches are not for a phone', () => {
    expect(source.match(/\$\{JOINTS\}/g)).toHaveLength(1);
    expect(block.indexOf('hAt')).toBeGreaterThan(block.indexOf('#ifndef LITE'));
    expect(block).not.toMatch(/texture2D/);
  });
});
