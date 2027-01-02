/** The order a circuit is put up and taken down in. What draws is stood in for: what is under test is `gl/stage.ts`. */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStage } from '../../src/games/grandprix/gl/stage';
import type { Track } from '../../src/games/grandprix/track';
import { leads, RANK, myTurn } from '../../src/games/grandprix/turns';

const log = vi.hoisted((): string[] => []);
const up = vi.hoisted(() => ({ now: 0, most: 0, finish: [] as (() => void)[], slow: false, asks: false, hang: null as Promise<void> | null, rear: [] as unknown[] }));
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
  return { createFleet: (_: unknown, shapes: string, wear: string) => (log.push(`field of ${shapes} and ${wear}`), { group: new Group(), views: [{ root: {}, driver: [] }], later: () => [], update: () => {}, small: () => {}, dispose: () => void log.push('fleet') }) };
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
vi.mock('../../src/games/grandprix/gl/warm', () => ({ warm: async (_: unknown, __: unknown, ___: unknown, roots: { name?: string }[], _____: unknown, ______: unknown, _______: unknown, rear?: number) => (up.rear.push(rear), log.push(`ready ${roots.map(r => r.name).filter(Boolean)}`), up.hang && roots[0].name ? up.hang : undefined), holding: () => (log.push('hold'), () => void log.push('let go')) }));
vi.mock('../../src/games/grandprix/gl/shades', async () => {
  const { Group } = await import('three');
  return { createShades: () => ({ group: new Group(), cast: () => {}, rest: () => {}, dispose: () => {} }) };
});
vi.mock('../../src/games/grandprix/gl/mirror', () => ({ REAR_ASPECT: 4, createRear: () => dull({ texture: null, samples: 7 }) }));
vi.mock('../../src/games/grandprix/gl/shine', () => ({ createShine: () => dull() }));
vi.mock('../../src/games/grandprix/gl/post', () => ({ createPost: () => dull({ smooth: (n: number) => void log.push(`smooth ${n}`) }) }));
/** The camera of the last stage that was made. */
const seen = vi.hoisted(() => ({ camera: null as unknown as THREE.PerspectiveCamera }));
vi.mock('../../src/games/grandprix/gl/camera', async () => {
  const { PerspectiveCamera } = await import('three');
  return { createRig: () => dull({ camera: (seen.camera = new PerspectiveCamera()), leafy: () => false }) };
});
const parlour = vi.hoisted(() => ({ dispose: () => {} }));
vi.mock('../../src/games/grandprix/gl/studio', () => ({ createStudio: () => parlour }));
/** A scene of two pieces. */
const scenes = vi.hoisted(() => (name: string) => function* (_: unknown, __: unknown, ...as: unknown[]) {
  const own = { dispose: () => void log.push(`no ${name}`) };
  yield [own];
  log.push(`${name} for ${(as.find(Array.isArray) as unknown[]).length}`);
  if (name === 'home') log.push(as.at(-1) ? 'upright' : 'level');
  let time = 0;
  return { ...own, group: Object.assign(new THREE.Group(), { name }), cars: [], update: (dt: number) => void log.push(`${name} at ${(time += dt).toFixed(1)}`), view: () => false };
});
vi.mock('../../src/games/grandprix/gl/podium', () => ({ podiumInParts: scenes('podium'), atOnce: (work: Generator<unknown, unknown>) => { for (;;) { const step = work.next(); if (step.done) return step.value; } }, helmetIn: () => null, atBox: () => null }));
vi.mock('../../src/games/grandprix/gl/home', () => ({ homeInParts: scenes('home') }));

const at = (id: string): Track => ({ id, def: { sky: id, wet: false } }) as unknown as Track;
const stock = async (): Promise<never> => ({ sky: async (id: string) => void log.push(`picture ${id}`), figure: {} }) as never;
const make = (): ReturnType<typeof createStage> => createStage(dull({ width: 1, height: 1, addEventListener: () => {} }), stock, 'low');

describe('the next circuit', () => {
  beforeEach(() => {
    log.length = up.now = up.most = up.finish.length = up.rear.length = 0;
    up.slow = up.asks = false;
  });
  // What is made after a circuit is up goes on for a moment, and would write into the next one's log.
  const quiet = (): Promise<void> => new Promise(r => setTimeout(r, 30));
  afterEach(quiet);
  it('is not asked for before the last one is gone, all of it', async () => {
    const stage = make();
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    expect(log).toContain('build one');
    log.length = 0;
    await stage.load(at('two'), [{ team: 'argent' }] as never, 0);
    const first = Math.min(log.indexOf('fetch two'), log.indexOf('picture two'));
    // And both were made ready for the very mirrors there are.
    expect(up.rear.filter(n => n === 7)).toHaveLength(2);
    for (const gone of ['down one', 'sky', 'fleet', 'lists']) {
      expect(log, gone).toContain(gone);
      expect(log.indexOf(gone), gone).toBeLessThan(first);
    }
    expect(up.most).toBe(1);
  });
  it('has what a new seat needs painted during the ride home, with the field that is out there going on', async () => {
    const stage = make();
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    await quiet();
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
  it('is given up in the middle as soon as another is asked for, and nobody hears of that as a failure', async () => {
    const stage = make();
    up.slow = up.asks = true;
    const one = stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    await vi.waitFor(() => expect(log).toContain('build one'));
    const two = stage.load(at('two'), [{ team: 'argent' }] as never, 0);
    up.slow = false;
    up.finish.forEach(f => f());
    await expect(one).resolves.toBeUndefined();
    await two;
    expect(log).toContain('half one');
    expect(log).not.toContain('down one');
    expect(log.indexOf('half one')).toBeLessThan(log.indexOf('build two'));
    expect([up.most, up.now]).toEqual([1, 1]);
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
  it('says that the picture is wanted again once a circuit is laid afresh on a card that was lost, turned or not', async () => {
    const heard: Record<string, () => void> = {};
    const stage = createStage(dull({ width: 1, height: 1, addEventListener: (k: string, f: () => void) => void (heard[k] = f) }), stock, 'low');
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    await quiet();
    // A frame of the studio measures the targets, which is what a race's own frame does first.
    stage.studio();
    stage.leave();
    stage.studio();
    expect(stage.stale).toBe(false);
    heard.webglcontextlost();
    heard.webglcontextrestored();
    await vi.waitFor(() => expect(stage.busy).toBe(false));
    expect(stage.stale).toBe(true);
    stage.dispose();
  });
  it('takes the podium up where it was after a card that was lost, and does not begin it again', async () => {
    const heard: Record<string, () => void> = {};
    const stage = createStage(dull({ width: 1, height: 1, addEventListener: (k: string, f: () => void) => void (heard[k] = f) }), stock, 'low');
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    await quiet();
    stage.podium([{}] as never, 0, [0], '');
    for (let k = 0; k < 42; k++) stage.film([], 0, 0.1, null as never);
    // As often as it is lost, and with what has been seen since; and in short steps, by which the spray and the wet go.
    for (const sofar of [4.2, 5.2]) {
      log.length = 0;
      heard.webglcontextlost();
      heard.webglcontextrestored();
      await vi.waitFor(() => expect(log.some(l => l.startsWith('podium at'))).toBe(true));
      const went = log.filter(l => l.startsWith('podium at')).map(l => Number(l.slice(10)));
      expect(went.at(-1)).toBe(sofar);
      expect(Math.max(...went.map((t, k) => t - (went[k - 1] ?? 0)))).toBeLessThan(0.25);
      await quiet();
      for (let k = 0; k < 10; k++) stage.film([], 0, 0.1, null as never);
    }
    stage.dispose();
  });
  it('takes the driver out of the car as it was planned after a card that was lost, though the phone has been turned since', async () => {
    const heard: Record<string, () => void> = {};
    const stage = createStage(dull({ width: 1, height: 1, addEventListener: (k: string, f: () => void) => void (heard[k] = f) }), stock, 'low');
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    await quiet();
    seen.camera.aspect = 0.5;
    log.length = 0;
    stage.arrive([{}] as never, 0, [0], 7);
    expect(log.filter(l => l === 'upright' || l === 'level')).toEqual(['upright']);
    // Twice, as what is put up again has to remember it too.
    for (let k = 0; k < 2; k++) {
      log.length = 0;
      seen.camera.aspect = 2;
      heard.webglcontextlost();
      heard.webglcontextrestored();
      await vi.waitFor(() => expect(stage.busy).toBe(false));
      // The scene that nobody sees is built for the screen as it is now; the one that is on comes first.
      expect(log.find(l => l === 'upright' || l === 'level')).toBe('upright');
      await quiet();
    }
    stage.dispose();
  });
  it('waits with its next stretch while somebody is having a car made, and goes on without being asked', async () => {
    const stage = make();
    up.asks = true;
    up.slow = true;
    const one = stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    await vi.waitFor(() => expect(log).toContain('build one'));
    let made = (): void => {};
    void leads(RANK.car, new Promise<void>(r => (made = r)));
    up.finish.forEach(f => f());
    await new Promise(r => setTimeout(r, 80));
    expect(log).not.toContain('crew');
    made();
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
  it('draws no shadows for what has no sun in it, nor for the mirrors', async () => {
    const stage = make();
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    log.length = 0;
    const map = stage.renderer.shadowMap as unknown as { autoUpdate: boolean; render(lights: object[], scene: object): void };
    map.render([], { children: [stage.world!.scene] });
    map.autoUpdate = false;
    map.render([{}], { children: [stage.world!.scene] });
    expect(log).toEqual(['shadows', 'shadows']);
  });
  it('has the shaders of both scenes after the flag soon after the start, and lets go of them with the circuit', async () => {
    const stage = make();
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    // Nobody waits for them: the circuit is up before they are begun.
    expect(stage.busy).toBe(false);
    expect(log).not.toContain('podium for 1');
    await vi.waitFor(() => expect(log).toContain('no podium'));
    const in_ = (what: string): number => log.indexOf(what);
    // The scenes themselves go at once: what is kept is what is held before they do.
    expect(['home for 1', 'podium for 1', 'ready home,podium', 'hold', 'no home', 'no podium'].map(in_)).toEqual([...['home for 1', 'podium for 1', 'ready home,podium', 'hold', 'no home', 'no podium'].map(in_)].sort((a, b) => a - b));
    expect(in_('home for 1')).toBeGreaterThan(in_('crew'));
    // Once is enough, for as long as there is a stage.
    log.length = 0;
    await stage.load(at('two'), [{ team: 'argent' }] as never, 0);
    await quiet();
    expect(log.filter(l => /home|podium|hold|let go/.test(l))).toEqual([]);
    stage.dispose();
    expect(log).toContain('let go');
  });
  it('begins them again with the field that has taken the place of the one they were being made with', async () => {
    const stage = make();
    await stage.load(at('one'), [{ team: 'argent' }] as never, 0);
    up.hang = new Promise<void>(r => void (up.finish = [r]));
    await vi.waitFor(() => expect(log).toContain('ready home,podium'));
    const other = stage.recast([{ team: 'albion' }, { team: 'rossa' }] as never, 0);
    await quiet();
    up.hang = null;
    up.finish[0]();
    await other;
    await quiet();
    expect(log.filter(l => l === 'hold')).toHaveLength(1);
    expect(log.indexOf('podium for 2')).toBeLessThan(log.indexOf('hold'));
    stage.dispose();
  });
});

describe('whose turn it is', () => {
  it('is that of whatever somebody is waiting for, then the circuit, then the music, and what fails holds nobody up', async () => {
    const said: string[] = [];
    let car = (): void => {};
    let land = (_: Error): void => {};
    void leads(RANK.car, new Promise<void>(r => (car = r)));
    leads(RANK.circuit, new Promise<void>((_, no) => (land = no))).catch(() => said.push('no circuit'));
    const wants = [myTurn(RANK.sound).then(() => said.push('music')), myTurn(RANK.circuit).then(() => said.push('circuit')), myTurn(RANK.car).then(() => said.push('car'))];
    await new Promise(r => setTimeout(r, 5));
    expect(said).toEqual(['car']);
    car();
    await new Promise(r => setTimeout(r, 5));
    expect(said).toEqual(['car', 'circuit']);
    land(new Error('no network'));
    await Promise.all(wants);
    expect(said).toEqual(['car', 'circuit', 'no circuit', 'music']);
  });
});
