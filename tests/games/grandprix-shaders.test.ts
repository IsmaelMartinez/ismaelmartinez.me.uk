import { describe, expect, it } from 'vitest';
import { inside } from '../../src/games/grandprix/gl/materials';
import { DRYING } from '../../src/games/grandprix/track';

const sources = import.meta.glob('../../src/games/grandprix/gl/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** The two edges of every smoothstep in a shader as written, and of every call to `fall`, the helper in cars.ts that hands its own on. */
function edges(source: string): [string, string][] {
  const found: [string, string][] = [];
  for (const call of source.matchAll(/\b(?:smoothstep|(?<!float )fall)\(/g)) {
    const parts = [''];
    for (let j = call.index + call[0].length, deep = 0; j < source.length; j++) {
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
function values(edge: string): number[] {
  // Either way a choice goes.
  const choice = /^[^?]*\?([^:]*):(.*)$/.exec(edge);
  if (choice) return [...values(choice[1]), ...values(choice[2])];
  const plain = edge
    .replace(/\$\{DRYING\.(clear|wet)\.toFixed\(1\)\}/g, (_, k: 'clear' | 'wet') => String(DRYING[k]))
    .replace(/[a-zA-Z_][\w.]*/g, String(LENGTH))
    .trim();
  expect(plain).toMatch(/^[-+*/().\d\s]+$/);
  return [Number(new Function(`return ${plain}`)())];
}

describe('the shaders', () => {
  it('read the pits\' ground off its sheet at `low`, and work nothing of it out in the circuit\'s own road', () => {
    const source = Object.entries(sources).find(([file]) => file.endsWith('/materials.ts'))![1];
    const between = (from: string, to: string): string => {
      const i = source.indexOf(from);
      expect(i).toBeGreaterThan(0);
      return source.slice(i, source.indexOf(to, i));
    };
    const pits = between('const pits = dress(', 'const kerb = dress(').replace(/#ifdef LITE([\s\S]*?)#else[\s\S]*?#endif/g, '$1');
    expect(pits.match(/texture2D\(/g)).toHaveLength(1);
    expect(pits).not.toMatch(/\$\{(IN_PITS|PAINTED|PLACED)\}/);
    expect(between('const road = dress(', 'const paintPits')).not.toMatch(/\$\{(IN_PITS|PAINTED|PLACED)\}/);
    // Painted without a depth, so the lane is over its apron only if they are drawn in the order given.
    expect(between('const paintPits', 'const road = dress(') + source.slice(source.indexOf('parts.forEach'))).toMatch(/m\.renderOrder = k;/);
  });

  it('show no sun in a floor under a roof, and still show it in everything out of doors', () => {
    const source = Object.entries(sources).find(([file]) => file.endsWith('/materials.ts'))![1];
    const from = source.indexOf("name: 'props', vertexColors");
    const props = source.slice(from, source.indexOf('const wall = props', from));
    expect(props).toMatch(/directSpecular \*= 1\.0 - roofed;/);
    expect(props).toMatch(/float roofed = step\(0\.05, vLit\);/);
    // Said after the part of the shader that works the glint out, and before the shade is laid over it.
    expect(props.indexOf('1.0 - roofed;')).toBeLessThan(props.indexOf('shaded(s)'));
  });

  it('give every smoothstep its edges in rising order, without which GLSL leaves it undefined', () => {
    let seen = 0;
    const wrong: string[] = [];
    for (const [file, source] of Object.entries(sources)) for (const [a, b] of edges(source)) {
      // Inside `fall` they are its arguments, which are read where it is called.
      if (a.trim() === 'a' && b.trim() === 'b') continue;
      seen++;
      if (!(Math.max(...values(a)) < Math.min(...values(b)))) wrong.push(`${file.split('/').pop()}: ${a}, ${b}`);
    }
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThan(200);
  });

  it('read a colour, a finish and a normal inside the triangle, and say so once', () => {
    const vertex = inside('#include <color_pars_vertex>\n#include <normal_pars_vertex>\nvarying vec2 vFin; centroid varying float vMake; varying vec3 vAt;');
    for (const name of ['vec[34] vColor', 'vec3 vNormal', 'vec2 vFin', 'float vMake']) expect(vertex.match(new RegExp(`(centroid )*varying ${name};`))?.[0]).toMatch(new RegExp(`^centroid varying ${name};$`));
    expect(vertex).toContain('; varying vec3 vAt;');
    expect(inside(vertex)).toBe(vertex);
  });

  it('come from files that a Safari older than 16.4 can read: one look back in a pattern stops the whole page there', () => {
    const all = import.meta.glob(['../../src/games/grandprix/**/*.ts', '../../src/games/engine/*.ts', '../../src/pages/*/fun/grandprix.astro'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(all).length).toBeGreaterThan(100);
    expect(Object.entries(all).filter(([, text]) => /\(\?<[=!]/.test(text)).map(([file]) => file)).toEqual([]);
  });

  it('name nothing by a word that GLSL keeps for itself, which fails on the card and nowhere before it', () => {
    // Of the words set aside in GLSL ES 3.00 and not used in it, those that read like names.
    const kept = /\b(?:float|int|bool|vec[234]|mat[234])\s+(?:[a-zA-Z_]\w*(?:\s*=[^;,]*)?,\s*)*(active|asm|cast|class|common|coherent|enum|extern|external|filter|fixed|goto|half|inline|input|interface|long|namespace|noinline|output|partition|patch|precise|public|resource|sample|shared|short|sizeof|static|subroutine|superp|template|this|typedef|union|unsigned|using|volatile|flat|smooth|centroid|layout|switch|case|default)\b(?!\s*\()/g;
    const wrong = Object.entries(sources).flatMap(([file, source]) => [...source.matchAll(kept)].map(m => `${file.split('/').pop()}: ${m[1]}`));
    expect(wrong).toEqual([]);
    expect([...'float cast = 1.0; vec2 a, patch;'.matchAll(kept)].map(m => m[1])).toEqual(['cast', 'patch']);
  });
});
