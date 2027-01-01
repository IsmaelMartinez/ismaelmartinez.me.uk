/** What the title waits for: the rules and the words, and nothing that draws a circuit. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const HERE = resolve('src/games/grandprix');

/** Every file, and every package, that comes with this one by what it imports for more than its types. */
function comes(from: string, met = new Set<string>()): Set<string> {
  if (met.has(from)) return met;
  met.add(from);
  for (const [, what = '', path] of readFileSync(from, 'utf8').matchAll(/^(?:import|export)\s(?:([^;]*?)\sfrom )?'([^']+)';/gm)) {
    if (/^type\b/.test(what)) continue;
    const names = /^\{([^}]*)\}$/.exec(what)?.[1].split(',').map(n => n.trim()).filter(Boolean);
    if (names?.length && names.every(n => n.startsWith('type '))) continue;
    const to = `${resolve(dirname(from), path)}.ts`;
    if (!path.startsWith('.')) met.add(path);
    else if (existsSync(to)) comes(to, met);
  }
  return met;
}

describe('Super Paddock: what the title waits for', () => {
  it('is not three.js nor anything that draws, which come after it', () => {
    const all = [...comes(`${HERE}/game.ts`)].map(f => f.replace(`${HERE}/`, ''));
    expect(all.filter(f => /^three\b|^gl\/(stage|assets|picture|camera|world)\.ts$/.test(f))).toEqual([]);
    expect(all).toContain('race.ts');
    expect(all).toContain('views.ts');
    expect([...comes(`${HERE}/gl/picture.ts`)]).toContain('three');
  });
});
