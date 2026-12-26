import { describe, expect, it } from 'vitest';

const sources = import.meta.glob('../../src/games/grandprix/gl/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** The two edges of every smoothstep in a shader, as written. */
function edges(source: string): [string, string][] {
  const found: [string, string][] = [];
  for (let i = source.indexOf('smoothstep('); i >= 0; i = source.indexOf('smoothstep(', i + 1)) {
    const parts = [''];
    for (let j = i + 11, deep = 0; j < source.length; j++) {
      const c = source[j];
      if (c === ')' && !deep) break;
      if ('([{'.includes(c)) deep++;
      else if (')]}'.includes(c)) deep--;
      if (c === ',' && !deep) parts.push('');
      else parts[parts.length - 1] += c;
    }
    // A pair chosen by the circuit is one substitution that holds both edges, in each of its two forms.
    const pairs = parts.length === 2 ? [...parts[0].matchAll(/'([-\d.]+), ([-\d.]+)'/g)].map((m): [string, string] => [m[1], m[2]]) : [[parts[0], parts[1]] as [string, string]];
    expect(pairs.length).toBeGreaterThan(0);
    found.push(...pairs);
  }
  return found;
}

/** An edge worked out with every name in it standing for the same small length: enough to tell which way a pair runs. */
const LENGTH = 0.01;
function value(edge: string): number {
  const plain = edge
    .replace(/\$\{\(POOL \* ([\d.]+)\)\.toFixed\(2\)\}/g, '$1')
    .replace(/^[^?]*\?([^:]*):.*$/, '$1')
    .replace(/[a-zA-Z_][\w.]*/g, String(LENGTH))
    .trim();
  expect(plain).toMatch(/^[-+*/().\d\s]+$/);
  return Number(new Function(`return ${plain}`)());
}

describe('the shaders', () => {
  it('give every smoothstep its edges in rising order, without which GLSL leaves it undefined', () => {
    let seen = 0;
    const wrong: string[] = [];
    for (const [file, source] of Object.entries(sources)) for (const [a, b] of edges(source)) {
      // The helper in cars.ts takes its edges from its callers.
      if (a.trim() === 'a' && b.trim() === 'b') continue;
      seen++;
      if (!(value(a) < value(b))) wrong.push(`${file.split('/').pop()}: ${a}, ${b}`);
    }
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThan(200);
  });
});
