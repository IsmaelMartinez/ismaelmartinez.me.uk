/** The line and the places painted before it: there to be stood on close to, and from far off a faint mark instead of a scatter of white dots. */
import { describe, expect, it } from 'vitest';
import source from '../../src/games/grandprix/gl/materials.ts?raw';
import { GRID } from '../../src/games/grandprix/gl/materials';

const words = GRID.replace(/fwidth\(d\)/g, 'across').replace(/\bfloat /g, 'let ');
/** How much paint there is at a place, `s0` metres from the line and `d` across, in a pixel `fs` long and `across` wide. */
const paint = new Function('s0', 'd', 'fs', 'across', `
  const { floor, min, max, abs } = Math, half_ = 6, clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, step = (a, v) => (v < a ? 0 : 1), fract = v => v - floor(v), mod = (a, b) => a - b * floor(a / b);
  const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const bar = (a, lo, hi, p) => ${/float bar\([^)]*\) \{ return (.*?); \}/.exec(source)![1]};
  ${words} return [slot, check * start];`) as (s0: number, d: number, fs: number, across: number) => [number, number];
/** A row of a computer's picture as far off as that, the eye a metre and a bit over the road: how much road is in it, and in one of its pixels across. */
const wide = (z: number): [number, number] => [(z * z) / (1.15 * 900), z / 900];

describe('the starting grid', () => {
  it('has seventeen places before the line, left and right by turns, each with an arm at either end', () => {
    const at = Array.from({ length: 1600 }, (_, k) => -k * 0.1);
    const places = (d: number): number => at.filter((s0, k) => k && paint(s0, d, 0.02, 0.02)[0] > 0.5 && paint(at[k - 1], d, 0.02, 0.02)[0] <= 0.5).length;
    expect([places(2.52), places(-2.52)].sort()).toEqual([8, 9]);
    expect(paint(-6.5 - 0.08, 2.52, 0.02, 0.02)[0] + paint(-6.5 - 0.08, -2.52, 0.02, 0.02)[0]).toBeCloseTo(1, 5);
    expect(paint(0, 0.3, 0.02, 0.02)[1] + paint(0, 0.9, 0.02, 0.02)[1]).toBe(1);
  });

  it('is never broken up: along a mark no pixel is paint and the next one road, however far off', () => {
    for (const z of [40, 80, 120, 180, 260]) {
      const [fs, across] = wide(z);
      // The line's own squares are one tone from there.
      const squares = Array.from({ length: 24 }, (_, k) => paint(0, k * 0.15, fs, across)[1]);
      expect(Math.max(...squares) - Math.min(...squares)).toBeLessThan(0.02);
      // The rows a camera has as it creeps up to it, and all the pixels across one place.
      for (let s0 = -160; s0 < 2; s0 += fs / 3) {
        const row = Array.from({ length: Math.ceil(2.2 / across) }, (_, k) => paint(s0, 2.52 - 1.05 + k * across, fs, across));
        // Nor is there more white in it than there is paint: a stripe a hand wide, seen from there, is a shade and no line.
        const most = Math.max(...row.map(p => p[0]));
        expect(most).toBeLessThanOrEqual(Math.min(1, 1.7 / fs) + 1e-6);
        if (z >= 180) expect(row.slice(1).some((p, k) => p[0] > 0.3 && row[k][0] < 0.02)).toBe(false);
      }
    }
  });

  it('does not blink as the car comes nearer: from one picture to the next no place changes by more than there is of it', () => {
    for (const z of [60, 100, 160]) {
      const [fs, across] = wide(z);
      for (let s0 = -150; s0 < -4; s0 += 0.25) {
        // Three centimetres on, in the same pixel.
        const [a, b] = [paint(s0, 2.52, fs, across)[0], paint(s0 + 0.03, 2.52, fs, across)[0]];
        expect(Math.abs(a - b)).toBeLessThan(0.05);
      }
    }
  });
});

describe('the road where one light gives way to another', () => {
  const read = (head: string): string => source.slice(source.indexOf(head) + head.length).split(';')[0];

  it('goes from the day into a tunnel with no line of night between the two', () => {
    // What each row of the road is given is blended from one to the next, so whatever lies between two of them is seen as well.
    const world = import.meta.glob('../../src/games/grandprix/gl/world.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.values(world)[0]).toContain('more: [rubber[j], dark(j) + inTunnel(j)]');
    const light = (v: number): number => {
      const indoors = Math.max(v - 1, 0);
      return new Function('v', 'indoors', 'min', `return ${read('float gDark = ').replace('vMore.y', 'v')};`)(v, indoors, Math.min);
    };
    expect(read('float indoors = ')).toBe('max(vMore.y - 1.0, 0.0)');
    for (let v = 1; v < 2; v += 0.01) {
      expect(light(v + 0.01)).toBeLessThanOrEqual(light(v));
      expect(light(v) - light(v + 0.01)).toBeLessThan(0.01);
    }
    expect(light(1)).toBe(1);
    expect(light(2)).toBeCloseTo(0.16, 5);
  });

  it('has most of the bare sky taken off it in the mirrors, where nothing stands in the water, and none of it from the road ahead', () => {
    const line = source.split('\n').find(l => l.includes('outgoingLight -= reflectedLight.indirectSpecular'))!;
    for (const [lite, low, high] of [[false, 0.15, 0.3], [true, 0.5, 0.65]] as const) {
      const words = /-= (.*);/.exec(line)![1].replace(/\$\{lite \? '(.*?)' : '(.*?)'\}/, lite ? '$1' : '$2');
      const taken = new Function('reflectedLight', 'shineOn', 'graze', 'indoors', 'mix', `return ${words};`);
      const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
      const left = (shineOn: number, graze: number): number => 1 - taken({ indirectSpecular: 1 }, shineOn, graze, 0, mix);
      expect(left(0, 1)).toBeGreaterThan(low);
      expect(left(0, 1)).toBeLessThan(high);
      expect(left(0, 0)).toBeGreaterThan(left(0, 1));
      expect(left(1, 1)).toBe(1);
    }
  });
});
