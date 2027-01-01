/** The order a circuit is put up and taken down in. What draws is stood in for: what is under test is `gl/stage.ts`. */
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStage } from '../../src/games/grandprix/gl/stage';
import type { Track } from '../../src/games/grandprix/track';

const log = vi.hoisted((): string[] => []);
const up = vi.hoisted(() => ({ now: 0, most: 0, finish: [] as (() => void)[], slow: false, asks: false }));
/** Whatever is asked of it, it does nothing. */
const dull = vi.hoisted(() => (own: object = {}): never => new Proxy(own, {
  get: (o, k) => (k in o ? (o as Record<string | symbol, unknown>)[k] : k === 'then' ? undefined : () => undefined)
}) as never);

vi.mock('three', async original => ({
  ...await original<typeof THREE>(),
  WebGLRenderer: class {
    shadowMap = { autoUpdate: true, render: () => void log.push('shadows') };
    info = {};
    renderLists = { dispose: () => void log.push('lists') };
    getContext = (): object => dull();
    constructor() {
      return dull(this);
    }
  }
}));

vi.mock('../../src/games/grandprix/gl/world', async () => {
  const { Scene } = await import('three');
  return {
    createWorld: async (t: Track, ...rest: unknown[]) => {
      log.push(`build ${t.id}`);
      up.most = Math.max(up.most, ++up.now);
      if (up.slow) await new Promise<void>(r => void up.finish.push(r));
      // As the real one asks between two stretches of its work, and lets go of what it has if there is nobody to go on for.
      if (up.asks) await (rest[6] as () => Promise<void>)().catch((why: unknown) => {
        up.now--;
        log.push(`half ${t.id}`);
        throw why;
      });
      return { scene: new Scene(), leafy: () => false, laid: Promise.resolve(), surfaces: {}, look: () => false, cast: (now: boolean) => void log.push(now ? 'in the sun' : 'out of it'), dispose: () => (up.now--, log.push(`down ${t.id}`)) };
    }
  };
});
vi.mock('../../src/games/grandprix/gl/land', () => ({ loadLand: async (id: string) => void log.push(`fetch ${id}`) }));
vi.mock('../../src/games/grandprix/gl/sky', async () => {
  const { Color, DirectionalLight, Group, Vector3 } = await import('three');
  return { createSky: () => ({ dome: new Group(), light: new DirectionalLight(), sun: new Vector3(1, 1, 0), horizon: new Color(), env: null, mood: { ambient: 1, haze: 0 }, dispose: () => void log.push('sky') }) };
});
vi.mock('../../src/games/grandprix/gl/cars', async () => {
  const { Group } = await import('three');
  return { createFleet: (_: unknown, shapes: string, wear: string) => (log.push(`field of ${shapes} and ${wear}`), { group: new Group(), views: [], later: () => [], update: () => {}, small: () => {}, dispose: () => void log.push('fleet') }) };
});
vi.mock('../../src/games/grandprix/gl/shapes', () => ({ shapesOf: async (_: object, __: boolean, ___: number, breath: () => Promise<void>) => (await breath(), log.push('shapes'), 'shapes') }));
vi.mock('../../src/games/grandprix/gl/wear', () => ({
  wearOf: async (_: object, entries: { team: string }[], __: number, ___: number, breath: () => Promise<void>, ahead = false) => (await breath(), log.push(`paint ${entries[0].team}${ahead ? ' ahead' : ''}`), `${entries[0].team}'s paint`)
}));
vi.mock('../../src/games/grandprix/gl/crew', async () => {
  const { Group } = await import('three');
  return { createCrews: (_: unknown, __: unknown, figure: object) => (log.push(figure ? 'crew' : 'nobody'), { group: new Group(), update: () => {}, dispose: () => {} }) };
});
vi.mock('../../src/games/grandprix/gl/fx', async () => {
  const { Group } = await import('three');
  return { createFx: () => ({ group: new Group(), update: () => {}, dispose: () => {}, clear: () => {} }) };
});
vi.mock('../../src/games/grandprix/gl/slim', () => ({ shadowTarget: () => null }));
vi.mock('../../src/games/grandprix/gl/warm', () => ({ warm: async () => {} }));
vi.mock('../../src/games/grandprix/gl/mirror', () => ({ REAR_ASPECT: 4, createRear: () => dull({ texture: null }) }));
vi.mock('../../src/games/grandprix/gl/shine', () => ({ createShine: () => dull() }));
vi.mock('../../src/games/grandprix/gl/post', () => ({ createPost: () => dull({ smooth: (n: number) => void log.push(`smooth ${n}`) }) }));
vi.mock('../../src/games/grandprix/gl/camera', async () => {
  const { PerspectiveCamera } = await import('three');
  return { createRig: () => dull({ camera: new PerspectiveCamera(), leafy: () => false }) };
});
const parlour = vi.hoisted(() => ({ busy: false, dispose: () => {} }));
vi.mock('../../src/games/grandprix/gl/studio', () => ({ createStudio: () => parlour }));
vi.mock('../../src/games/grandprix/gl/podium', () => ({ createPodium: () => dull(), atBox: () => null }));

const at = (id: string): Track => ({ id, def: { sky: id, wet: false } }) as unknown as Track;
const stock = async (): Promise<never> => ({ sky: async (id: string) => void log.push(`picture ${id}`), figure: {} }) as never;
const make = (): ReturnType<typeof createStage> => createStage(dull({ width: 1, height: 1, addEventListener: () => {} }), stock, 'low');

describe('the next circuit', () => {
  beforeEach(() => {
    log.length = up.now = up.most = up.finish.length = 0;
    up.slow = up.asks = false;
  });
  it('is not asked for before the last one is gone, all of it', async () => {
    const stage = make();
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    expect(log).toContain('build one');
    log.length = 0;
    await stage.load(at('two'), [{ team: 'argent' }] as never, 0);
    const first = Math.min(log.indexOf('fetch two'), log.indexOf('picture two'));
    for (const gone of ['down one', 'sky', 'fleet', 'lists']) {
      expect(log, gone).toContain(gone);
      expect(log.indexOf(gone), gone).toBeLessThan(first);
    }
    expect(up.most).toBe(1);
  });
  it('has what a new seat needs painted during the ride home, with the field that is out there going on', async () => {
    const stage = make();
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    log.length = 0;
    const ahead = stage.prepare([{ team: 'albion' }] as never, 0);
    expect(stage.busy).toBe(false);
    await ahead;
    expect(stage.busy).toBe(false);
    expect(log).toEqual(['shapes', 'paint albion ahead']);
    // And only that field goes up, once it is asked for, and the old one goes no sooner than there is something to put in its place.
    log.length = 0;
    const cast = stage.recast([{ team: 'albion' }] as never, 0);
    expect(stage.busy).toBe(true);
    await cast;
    expect(stage.busy).toBe(false);
    expect(log.filter(l => /paint|fleet|field/.test(l))).toEqual(['paint albion', 'fleet', "field of shapes and albion's paint"]);
  });
  it('waits for one that is still being built, and takes that down as well', async () => {
    const stage = make();
    up.slow = true;
    const one = stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    await vi.waitFor(() => expect(log).toContain('build one'));
    const two = stage.load(at('two'), [{ team: 'argent' }] as never, 0);
    await new Promise(r => setTimeout(r, 80));
    expect(log).not.toContain('fetch two');
    up.slow = false;
    up.finish.forEach(f => f());
    await Promise.all([one, two]);
    expect(log.indexOf('down one')).toBeGreaterThan(0);
    expect(log.indexOf('down one')).toBeLessThan(log.indexOf('build two'));
    expect(up.most).toBe(1);
    expect(up.now).toBe(1);
  });
  it('is built to the end when the card is taken away meanwhile, instead of failing', async () => {
    const heard: Record<string, () => void> = {};
    const stage = createStage(dull({ width: 1, height: 1, addEventListener: (k: string, f: () => void) => void (heard[k] = f) }), stock, 'low');
    up.slow = true;
    const one = stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    await vi.waitFor(() => expect(log).toContain('build one'));
    heard.webglcontextlost();
    up.finish.forEach(f => f());
    await expect(one).resolves.toBeUndefined();
    expect(log).toContain('crew');
  });
  it('waits with its next stretch while somebody is having a car made, and goes on without being asked', async () => {
    const stage = make();
    up.asks = true;
    parlour.busy = true;
    stage.studio();
    const one = stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    await vi.waitFor(() => expect(log).toContain('build one'));
    await new Promise(r => setTimeout(r, 80));
    expect(log).not.toContain('crew');
    parlour.busy = false;
    await one;
    expect(log).toContain('crew');
  });
  it('smooths the picture for the one car in the studio, however it is raced, and no longer', async () => {
    const stage = make();
    stage.studio();
    stage.studio();
    expect(log.filter(l => l.startsWith('smooth'))).toEqual(['smooth 2']);
    stage.leave();
    stage.leave();
    expect(log.filter(l => l.startsWith('smooth'))).toEqual(['smooth 2', 'smooth 0']);
  });
  it.each([true, false])('is let go of when the stage goes while it is being built, before its end if it still asks (%s)', async asks => {
    const stage = make();
    up.slow = true;
    up.asks = asks;
    const one = stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    await vi.waitFor(() => expect(log).toContain('build one'));
    stage.dispose();
    up.finish.forEach(f => f());
    // Nobody hears of it as a failure: a new stage is on its way.
    await expect(one).resolves.toBeUndefined();
    expect(log).toContain(asks ? 'half one' : 'down one');
    expect(up.now).toBe(0);
    expect(stage.world).toBeNull();
    expect(log).not.toContain('crew');
  });
  it('has what is not to be seen in the way of the sun while its shadows are drawn, and only then', async () => {
    const stage = make();
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    log.length = 0;
    const map = stage.renderer.shadowMap as unknown as { autoUpdate: boolean; render(): void };
    map.render();
    expect(log).toEqual(['in the sun', 'shadows', 'out of it']);
    // The mirrors go by the shadows there are.
    log.length = 0;
    map.autoUpdate = false;
    map.render();
    expect(log).not.toContain('in the sun');
  });
});
