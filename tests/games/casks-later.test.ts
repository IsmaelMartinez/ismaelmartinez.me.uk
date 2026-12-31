/** What the page fetches by itself after the first picture: that it is apart, that all of it arrives, and that nobody is shown a place that has not. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as later from '../../src/games/casks/later';
import { en } from '../../src/games/casks/lines/en';
import { written } from '../../src/games/casks/lines/spoken';
import { createStory } from '../../src/games/casks/story';

const HERE = resolve('src/games/casks');

/** Every file that comes with this one, by what it imports for more than its types. */
function comes(from: string, met = new Set<string>()): Set<string> {
  if (met.has(from)) return met;
  met.add(from);
  for (const [, what, path] of readFileSync(from, 'utf8').matchAll(/^(?:import|export)\s([^;]*?)\sfrom '(\.[^']+)';/gm)) {
    if (/^type\b/.test(what)) continue;
    const names = /\{([^}]*)\}/.exec(what)?.[1].split(',').map(n => n.trim()).filter(Boolean);
    if (names?.length && names.every(n => n.startsWith('type '))) continue;
    const to = [`${resolve(dirname(from), path)}.ts`, resolve(dirname(from), path, 'index.ts')].find(existsSync);
    if (to) comes(to, met);
  }
  return met;
}

describe('Two Casks: what comes later', () => {
  it('does not bring the pictures past the bridge, or a word anybody says, with the first one', () => {
    const all = [...comes(`${HERE}/index.ts`)].map(f => f.replace(`${HERE}/`, ''));
    expect(all).toContain('beach.ts');
    const apart = [...readFileSync(`${HERE}/across.ts`, 'utf8').matchAll(/from '\.\/([\w-]+)'/g)].map(m => `${m[1]}.ts`);
    expect(apart.length).toBeGreaterThan(15);
    expect(all.filter(f => apart.includes(f) || /^lines\/(en|es|cat|index)\.ts$/.test(f))).toEqual([]);
  });

  it('hands the page what is written on it and nothing that is said', () => {
    const now = written(en);
    expect(now['ui.start']).toBe(en['ui.start']);
    expect(Object.keys(now).every(k => k.startsWith('ui.'))).toBe(true);
    expect(JSON.stringify(now).length).toBeLessThan(JSON.stringify(en).length / 8);
  });

  it('shows nothing it has not got, and has all of it once it has come', async () => {
    const s = createStory();
    expect(later.awaits(s)).toBe(false);
    for (const more of [{ place: 'hill' }, { place: 'deck' }, { away: true }, { night: 'captain' }, { flags: { hat: true } }] as const) expect(later.awaits({ ...s, ...more })).toBe(true);
    const across = (await import('../../src/games/casks/across')) as Record<string, unknown>;
    const taken = later as unknown as Record<string, unknown>;
    expect(taken.hill).not.toBe(across.hill);
    await later.fetchPast();
    for (const name of Object.keys(across)) expect(taken[name], name).toBe(across[name]);
    expect(later.awaits({ ...s, place: 'hill' })).toBe(false);
  });
});
