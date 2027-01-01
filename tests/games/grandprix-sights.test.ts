/** The lists of what can be seen from where, which spare a phone half of its draws (`gl/sights.ts`), and the rest of what it is spared. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { Lamps } from '../../src/games/grandprix/gl/build';
import { beside, CLOSE, createWatch, eyesFor, known, laneRows, leaveOut, loadSights, read, roadRows, rowAt, seenIn, STEP, wideOf, written, type Lists, type Thing } from '../../src/games/grandprix/gl/sights';
import { createShades } from '../../src/games/grandprix/gl/shades';
import { overlook, thrift, trifles } from '../../src/games/grandprix/gl/stage';
import { laneOf, laneOffset } from '../../src/games/grandprix/pits';
import { buildTrack, DS, groundY, wrap, type Track } from '../../src/games/grandprix/track';

const ids = Object.keys(CIRCUITS) as CircuitId[];
const fileOf = (id: CircuitId): string => fileURLToPath(new URL(`../../src/games/grandprix/assets/sights/${id}.bin`, import.meta.url));
const load = (id: CircuitId): Lists => {
  const b = readFileSync(fileOf(id));
  return read(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};
/** A place `d` to the right of the road and `up` above it. */
const spot = (t: Track, s: number, d: number, up: number): THREE.Vector3 => {
  const q = wrap(s, t.length);
  const i = Math.floor(q / DS) % t.n;
  return new THREE.Vector3(t.x[i] - t.tz[i] * d, groundY(t, q, d) + up, t.z[i] + t.tx[i] * d);
};
const thing = (x: number, name = 'props', r = 5): Thing => ({ name, x, y: 0, z: 0, r, count: 30 });

describe('the lists there are', () => {
  it.each(ids)('%s has them, for the road and the lane it has now', id => {
    expect(existsSync(fileOf(id))).toBe(true);
    // A phone fetches one of them for each circuit.
    expect(statSync(fileOf(id)).size).toBeLessThan(60_000);
    const t = buildTrack(id);
    const l = load(id);
    expect(l.road).toBe(roadRows(t));
    // A slip road may be moved a little without all of it being looked at again.
    const [lane, lanes] = laneRows(t);
    expect(Math.abs(l.lane - lane)).toBeLessThanOrEqual(2 * STEP);
    expect(Math.abs(l.lanes - lanes)).toBeLessThanOrEqual(3);
    const rows = l.road + l.lanes;
    expect(l.bits.length).toBe(rows * wideOf(l.things.length));
    let all = 0;
    for (let row = 0; row < rows; row++) {
      let some = 0;
      l.things.forEach((_, k) => void (some += Number(seenIn(l, row, k))));
      // Never a stretch from which there is nothing to be seen: it was missed.
      expect(some, `${row}`).toBeGreaterThan(10);
      all += some;
    }
    // And together they are worth having.
    expect(all / rows / l.things.length).toBeLessThan(0.6);
  }, 30_000);
  it('come back from a file as they went in', () => {
    const l: Lists = { things: [thing(12.25), thing(-803.5, 'ground', 90.75)], road: 3, lane: -260, lanes: 1, bits: new Uint8Array([1, 2, 3, 0]) };
    const back = read(written(l).buffer as ArrayBuffer);
    expect({ ...back, bits: [...back.bits] }).toEqual({ ...l, bits: [1, 2, 3, 0] });
  });
});

describe('a list that does not come', () => {
  const whole = readFileSync(fileOf('monza'));
  const sent = (some: Uint8Array, ok = true): (() => Promise<unknown>) => async () => ({ ok, arrayBuffer: async () => Uint8Array.from(some).buffer });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  it('is there when it does', async () => {
    vi.stubGlobal('fetch', sent(whole));
    expect((await loadSights('monza'))?.road).toBe(roadRows(buildTrack('monza')));
  });
  it.each([
    ['is refused', async () => Promise.reject(new TypeError('no network'))],
    ['is not found', sent(whole, false)],
    ['breaks off on the way', sent(whole.subarray(0, whole.length - 900))],
    ['breaks off in its first lines', sent(whole.subarray(0, 40))],
    ['is a page that says sorry', sent(new TextEncoder().encode(`<!DOCTYPE html><html><body>${'Nothing here. '.repeat(400)}</body></html>`))],
    ['is empty', sent(new Uint8Array())]
  ])('leaves everything to be drawn: it %s', async (_, answer) => {
    vi.stubGlobal('fetch', answer);
    expect(await loadSights('monza')).toBeNull();
  });
  it('is not waited for for ever', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    const asked = loadSights('monza');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await asked).toBeNull();
  });
  it('is not gone by if it is for a road of another length', () => {
    const t = buildTrack('monza');
    const l = load('monza');
    const watch = createWatch(t, l.things);
    expect(watch.use(l)).toBe(true);
    expect(watch.use({ ...l, road: l.road - 1 })).toBe(false);
  });
});

describe('which of them is gone by', () => {
  const t = buildTrack('monaco');
  const [lane, lanes] = laneRows(t);
  const l = { road: roadRows(t), lane, lanes };
  it('is that of the stretch, for every camera a driver has', () => {
    for (let s = 5; s < t.length; s += 47) for (const [d, up] of [[0, 0.8], [t.half, 2], [-t.half - 1, 3.05], [2, 4.2]]) {
      const at = spot(t, s, d, up);
      const row = rowAt(t, l, at.x, at.y, at.z);
      const from = Math.min(...[-1, 0, 1].map(e => Math.abs(((Math.floor(s / STEP) + e + l.road) % l.road) - row)));
      expect(from, `${s} m, ${d} aside`).toBe(0);
    }
  });
  it('is one of the lane for a car at its box', () => {
    const { open } = laneOf(t);
    let inside = 0;
    for (let u = open + 30; u < 100; u += 10) {
      const at = spot(t, u, laneOffset(t, u, u), 2);
      inside += Number(rowAt(t, l, at.x, at.y, at.z) >= l.road);
    }
    expect(inside).toBeGreaterThan(8);
  });
  it('is none for a camera on a crane, under the ground or far off the road', () => {
    for (const [d, up] of [[0, 9], [0, 0.05], [90, 2]]) {
      const at = spot(t, 1000, d, up);
      expect(rowAt(t, l, at.x, at.y, at.z), `${d} ${up}`).toBe(-1);
    }
  });
  it('was looked at from places that go by it', () => {
    for (let row = 0; row < l.road + l.lanes; row += 7) {
      const eyes = eyesFor(t, l, row);
      expect(eyes.length).toBeGreaterThan(0);
      const near = eyes.map(e => rowAt(t, l, ...e)).filter(q => q >= 0 && (Math.abs(q - row) < 2 || Math.abs(Math.abs(q - row) - l.road) < 2));
      if (row < l.road) expect(near.length, `${row}`).toBeGreaterThan(0);
    }
  });
});

describe('a circuit that is not quite the one the lists were made of', () => {
  const things = Array.from({ length: 40 }, (_, k) => thing(k * 100));
  const l: Lists = { things, road: 1, lane: 0, lanes: 0, bits: new Uint8Array(5) };
  it('has what is new to them drawn', () => {
    const now = things.map((q, k) => (k === 3 ? { ...q, x: q.x + 4 } : k === 7 ? { ...q, count: 33 } : q));
    const which = known(now, l)!;
    expect([...which].map((q, k) => (q < 0 ? k : -1)).filter(k => k >= 0)).toEqual([3, 7]);
    expect(which[8]).toBe(8);
  });
  it('is drawn whole when too much of it is new or gone, since that stood in front of the rest', () => {
    expect(known(things.map((q, k) => (k < 6 ? { ...q, x: q.x + 4 } : q)), l)).toBeNull();
    expect(known(things.slice(6), l)).toBeNull();
    expect(known(things.slice(2), l)).not.toBeNull();
  });
});

describe('what is drawn', () => {
  const t = buildTrack('monza');
  const [lane, lanes] = laneRows(t);
  const road = roadRows(t);
  const eye = spot(t, 1000, 0, 2);
  const at = (away: number, name = 'props', r = 5): Thing => ({ name, x: eye.x + away, y: eye.y, z: eye.z, r, count: 30 });
  /** One close by, one that is not, and two far off of which the lists have the second. */
  const things = [at(CLOSE), at(-90), at(400), at(500)];
  const bits = new Uint8Array(road + lanes).fill(8);
  const watch = createWatch(t, things);
  it('is all of it without a list, and with one what is on it or near by', () => {
    expect([...watch.look(eye, 1)]).toEqual([1, 1, 1, 1]);
    expect(watch.use({ things, road, lane, lanes, bits })).toBe(true);
    expect([...watch.look(eye, 1)]).toEqual([1, 0, 0, 1]);
  });
  it('has in it what is to be seen from the stretch before and the one after, round the line as well', () => {
    const row = rowAt(t, { road, lane, lanes }, eye.x, eye.y, eye.z);
    for (const [step, shown] of [[-2, 0], [-1, 1], [0, 1], [1, 1], [2, 0]]) {
      const one = new Uint8Array(road + lanes);
      one[(row + step + road) % road] = 8;
      watch.use({ things, road, lane, lanes, bits: one });
      expect(watch.look(eye, 1)[3], `${step}`).toBe(shown);
    }
    watch.use({ things, road, lane, lanes, bits });
    const l = { road, lanes };
    expect(beside(l, 0)).toEqual([road - 1, 1]);
    expect(beside(l, road - 1)).toEqual([road - 2, 0]);
    // The lane has two ends, and what is beyond them is not beside it.
    expect(beside(l, road)).toEqual([road, road + 1]);
    expect(beside(l, road + lanes - 1)).toEqual([road + lanes - 2, road + lanes - 1]);
  });
  it('is all of it for a long lens and from up in the air, and the list again after that', () => {
    expect([...watch.look(eye, 2)]).toEqual([1, 1, 1, 1]);
    expect([...watch.look(eye.clone().setY(eye.y + 20), 1)]).toEqual([1, 1, 1, 1]);
    expect([...watch.look(eye, 1)]).toEqual([1, 0, 0, 1]);
    expect(watch.use(null)).toBe(false);
    expect([...watch.look(eye, 1)]).toEqual([1, 1, 1, 1]);
  });
  it('has what is left out of it in the way of the sun, unless it throws nothing or could not be made out', () => {
    const mesh = (castShadow: boolean, visible = true): { castShadow: boolean; visible: boolean } => ({ castShadow, visible });
    const [seen, stand, crowd, tiny] = [mesh(true), mesh(true), mesh(false), mesh(true, false)];
    const some = [seen, stand, crowd, tiny].map(m => ({ mesh: m }));
    const unseen: (typeof seen)[] = [];
    leaveOut(some, new Uint8Array([1, 0, 0, 0]), new Set([seen, tiny]), unseen);
    expect(some.map(q => q.mesh.visible)).toEqual([true, false, false, false]);
    expect(unseen).toEqual([stand]);
    leaveOut(some, new Uint8Array([1, 1, 1, 1]), new Set([seen, tiny]), unseen);
    expect(some.map(q => q.mesh.visible)).toEqual([true, true, true, false]);
    expect(unseen).toEqual([]);
  });
  it('is less in a small mirror: nothing thin, tiny or far off, but always the ground', () => {
    const some = [at(20), at(20, 'fence'), at(200, 'props', 0.5), at(300), at(300, 'ground'), at(4, 'fence', 30)];
    const w = createWatch(t, some);
    expect(some.map((_, k) => w.spare(k, eye, 200))).toEqual([false, true, true, true, false, false]);
  });
});

describe('small things', () => {
  const part = (name: string, r: number, x = 0): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 4, 3), new THREE.MeshStandardMaterial({ name, emissiveIntensity: 0 }));
    m.geometry.computeBoundingSphere();
    m.position.x = x;
    m.castShadow = true;
    m.updateMatrixWorld();
    return m;
  };
  it('on a car or in a hand are left out from where they cannot be made out, with slack, and a glowing disc never', () => {
    const [ink, disc, body, tool] = [part('letters-x', 1), part('disc-fin', 0.2), part('paint', 1), part('crewkit', 0.1)];
    const text = part('letters', 0.3);
    const all = trifles(new THREE.Group().add(ink, disc, body, tool, text));
    expect(all.map(q => q.mesh)).toEqual([disc, tool, text]);
    const drawn = (x: number, zoom = 1): number[] => (overlook(all, new THREE.Vector3(x, 0, 0), zoom), [disc, tool, text].map(m => m.layers.mask));
    expect(drawn(10)).toEqual([1, 1, 1]);
    expect(drawn(15)).toEqual([1, 1, 1]);
    expect(drawn(17)).toEqual([0, 1, 0]);
    expect(drawn(15)).toEqual([0, 1, 0]);
    expect(drawn(30)).toEqual([0, 0, 0]);
    // Through a long lens they are near again.
    expect(drawn(30, 0.3)).toEqual([1, 1, 1]);
    (disc.material as THREE.MeshStandardMaterial).emissiveIntensity = 1;
    expect(drawn(30)).toEqual([1, 0, 0]);
  });
  it('of a crew throw no shadow, and a wheel that of its light one', () => {
    const [gun, jack, wheel] = [part('crewkit', 0.2), part('crewkit', 0.6), part('trim', 0.3)];
    const whole = wheel.geometry.index!.count;
    Object.assign(wheel.geometry.userData, { real: [0, whole - 6], proxy: [whole - 6, 6] });
    wheel.geometry.setDrawRange(0, whole - 6);
    thrift(new THREE.Group().add(gun, jack, wheel));
    expect([gun, jack, wheel].map(m => m.castShadow)).toEqual([false, true, true]);
    const call = (k: 'onBeforeShadow' | 'onAfterShadow'): { start: number; count: number } => ((wheel[k] as () => void)(), { ...wheel.geometry.drawRange });
    expect(call('onBeforeShadow')).toMatchObject({ start: whole - 6, count: 6 });
    expect(call('onAfterShadow')).toMatchObject({ start: 0, count: whole - 6 });
  });
});

describe('a row of lamps', () => {
  it('is one shape, of which each is lit by itself', () => {
    const lamps = new Lamps();
    const ring = (x: number): [number, number, number][] => [[x, 0, 0], [x, 1, 0], [x, 1, 1], [x, 0, 0]];
    [0, 1, 1].forEach((lot, k) => lamps.disc(lot, [k, 0.5, 0.5], ring(k)));
    const g = lamps.geometry();
    lamps.light(0, new THREE.Color(9, 0, 0));
    lamps.light(1, new THREE.Color(0, 0.5, 0));
    const c = g.getAttribute('color');
    const of = (k: number): number[] => [c.getX(k), c.getY(k)];
    const each = c.count / 3;
    expect(each).toBeGreaterThanOrEqual(4);
    for (let k = 0; k < c.count; k++) expect(of(k), `${k}`).toEqual(k < each ? [9, 0] : [0, 0.5]);
  });
});

describe('where the lists are looked at from', () => {
  // Past the edge of the road is behind the wall in a tunnel, and with eyes only there nobody saw the town beyond its mouth.
  it('is the middle of the road as well, and both its sides, for every list and its neighbours', () => {
    const t = buildTrack('monaco');
    const road = roadRows(t);
    const [lane] = laneRows(t);
    const aside = (row: number): number[] => eyesFor(t, { road, lane }, row).map(([x, , z]) => {
      const { i } = t.nearest(x, z);
      return ((z - t.z[i]) * t.tx[i] - (x - t.x[i]) * t.tz[i]) / t.half;
    });
    for (let row = 1; row < road - 1; row++) {
      const all = [-1, 0, 1].flatMap(e => aside(row + e));
      expect(all.some(d => Math.abs(d) < 0.5), `${row}`).toBe(true);
      expect(Math.min(...all), `${row}`).toBeLessThan(-0.9);
      expect(Math.max(...all), `${row}`).toBeGreaterThan(0.9);
    }
  });
  it('shows the town from inside the tunnel', () => {
    const t = buildTrack('monaco');
    const l = read(new Uint8Array(readFileSync(fileOf('monaco'))).buffer);
    const row = rowAt(t, l, t.x[2037 / DS | 0], t.y[2037 / DS | 0] + 1.6, t.z[2037 / DS | 0]);
    let seen = 0;
    // As the watch goes by them, with the lists on either side.
    l.things.forEach((_, k) => void (seen += Number([row, ...beside(l, row)].some(e => seenIn(l, e, k)))));
    expect(seen).toBeGreaterThan(80);
  });
});

describe('the shadows of the near cars', () => {
  const shape = (): THREE.BufferGeometry => {
    const g = new THREE.SphereGeometry(0.3, 6, 4);
    const real = g.index!.count - 12;
    Object.assign(g.userData, { real: [0, real], proxy: [real, 12] });
    g.setDrawRange(0, real);
    return g;
  };
  const wheel = shape();
  const own = shape();
  const look = new THREE.MeshStandardMaterial();
  const cars = [0, 1, 2].map(k => {
    const car = new THREE.Group();
    car.position.x = k * 10;
    const w = new THREE.Mesh(wheel, look);
    w.name = 'wheel';
    const body = new THREE.Mesh(k ? shape() : own, look);
    w.castShadow = body.castShadow = true;
    car.add(w, body);
    return car;
  });
  const root = new THREE.Group().add(...cars);
  const shades = createShades(root);
  const all = shades.group.children as THREE.InstancedMesh[];
  const where = (): number[] => (root.updateMatrixWorld(true), shades.cast(), Array.from({ length: all[0].count }, (_, k) => all[0].instanceMatrix.array[k * 16 + 12]));
  it('are one draw of the light copy for all the wheels, and there only while the map is drawn', () => {
    expect(all).toHaveLength(1);
    expect(shades.group.visible).toBe(false);
    expect(where()).toEqual([0, 10, 20]);
    expect(all[0].geometry.drawRange).toEqual({ start: wheel.userData.real[1], count: 12 });
    expect(shades.group.visible).toBe(true);
    // None is thrown twice, and what only one car wears it throws by itself.
    expect(cars.map(c => c.children.map(o => o.castShadow))).toEqual([[false, true], [false, true], [false, true]]);
    shades.rest();
    expect(shades.group.visible).toBe(false);
  });
  it('wear a look of their own, since the cars\' wants a colour and a finish that they have not got', () => {
    expect(Object.keys(all[0].geometry.attributes)).toEqual(['position']);
    expect(cars.flatMap(c => c.children.map(o => (o as THREE.Mesh).material))).not.toContain(all[0].material);
    expect(all[0].material).toBeInstanceOf(THREE.MeshBasicMaterial);
  });
  it('are only those of the cars that are to be seen', () => {
    cars[1].visible = false;
    expect(where()).toEqual([0, 20]);
    cars[1].visible = true;
  });
  it('leave out what has changed its shape, which throws its own', () => {
    const [mesh] = cars[2].children as THREE.Mesh[];
    mesh.name = 'paint';
    mesh.geometry = shape();
    expect(where()).toEqual([0, 10]);
    expect(mesh.castShadow).toBe(true);
    mesh.geometry = wheel;
    expect(where()).toEqual([0, 10, 20]);
    expect(mesh.castShadow).toBe(false);
  });
  it('take nothing of the cars\' along when they go, since the shapes are kept for the next field and the page has no copy of them', () => {
    const light = all[0].geometry;
    // What the renderer does then: whatever hangs on a shape as it says goodbye is wiped off the card.
    const wiped: unknown[] = [];
    let gone = 0;
    light.addEventListener('dispose', () => (gone++, wiped.push(...[light.index, ...Object.values(light.attributes)].filter(Boolean))));
    shades.dispose();
    expect(gone).toBe(1);
    expect(wiped).toEqual([]);
    expect(wheel.index!.count + wheel.getAttribute('position').count).toBeGreaterThan(0);
  });
});
