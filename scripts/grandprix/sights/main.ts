/** Looks round from every stretch of a circuit and notes what it sees: the page that `scripts/grandprix/sights.js` opens. */
import * as THREE from 'three';
import { loadAssets } from '../../../src/games/grandprix/gl/assets';
import { createWatch, eyesFor, known, laneRows, read, roadRows, rowAt, seenIn, STEP, STRANGE, wideOf, written, type Lists } from '../../../src/games/grandprix/gl/sights';
import { createStage } from '../../../src/games/grandprix/gl/stage';
import { createRig, SHOTS, TALL as UPRIGHT, VIEWS } from '../../../src/games/grandprix/gl/camera';
import { aimed, REAR_ASPECT } from '../../../src/games/grandprix/gl/mirror';
import { createSession, putOnTrack, type Racer, type Session } from '../../../src/games/grandprix/race';
import { newCareer, entriesOf } from '../../../src/games/grandprix/season';
import { boxAt, laneOf, laneOffset, pitSide } from '../../../src/games/grandprix/pits';
import { buildTrack, DS, groundY, wrap, type Track } from '../../../src/games/grandprix/track';
import type { CircuitId } from '../../../src/games/grandprix/circuits';
import { seededRng } from '../../../src/games/engine/math';

/** Corners of a picture's side; at 90 degrees that is as fine as a phone's own picture is at its sharpest. */
const WIDE = 720;
const TALL = 504;
/** A thing that shows fewer of these than that in every picture of a list is not worth a draw. */
const LEAST = 2;

// Every shader says who it is instead of what colour, as soon as it is asked to: at once where the whole of it is there, and at the end where it is cut out by a picture.
let who: Float32Array | null = null;
let program: WebGLProgram | null = null;
const spots = new WeakMap<WebGLProgram, WebGLUniformLocation | null>();
{
  const P = WebGL2RenderingContext.prototype;
  const [source, use, elements, instanced] = [P.shaderSource, P.useProgram, P.drawElements, P.drawElementsInstanced];
  P.shaderSource = function (shader, text) {
    if (text.includes('pc_fragColor')) {
      const say = '\nif (uWho.a > 0.0) { pc_fragColor = uWho; return; }\n';
      const end = text.lastIndexOf('}');
      const cut = /#define USE_ALPHATEST|\bdiscard\b/.test(text);
      text = text.slice(0, end) + say + text.slice(end);
      text = text.replace(/void\s+main\s*\(\s*\)\s*\{/, m => `uniform vec4 uWho;\n${m}${cut ? '' : say}`);
    }
    source.call(this, shader, text);
  };
  P.useProgram = function (p) {
    program = p;
    use.call(this, p);
  };
  const tell = (gl: WebGL2RenderingContext): void => {
    if (!program) return;
    if (!spots.has(program)) spots.set(program, gl.getUniformLocation(program, 'uWho'));
    const at = spots.get(program);
    if (at) gl.uniform4fv(at, who ?? [0, 0, 0, 0]);
  };
  P.drawElements = function (...a) {
    tell(this);
    elements.apply(this, a);
  };
  P.drawElementsInstanced = function (...a) {
    tell(this);
    instanced.apply(this, a);
  };
}

/** Whatever is not cut out by its picture is drawn plainly: it is only its outline that hides things. */
const plain = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map(side => new THREE.ShaderMaterial({ side, forceSinglePass: true, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }));
const solid = new Set(['road', 'ground', 'kerb', 'props', 'rail', 'boards', 'signs', 'facade', 'pits', 'far', 'water', 'lamps']);

const canvas = document.getElementById('c') as HTMLCanvasElement;
const stage = createStage(canvas, () => loadAssets(() => {}), 'low');
stage.resize(innerWidth, innerHeight);
const film = new THREE.WebGLRenderTarget(WIDE, TALL, { depthBuffer: true });
let t: Track;

/** Metres by which a piece of the circuit may have shifted, or grown, and still be the same one for its lists. */
const NUDGED = 8;

const camera = new THREE.PerspectiveCamera(90, 1, 0.3, 9000);
/** Which things show from there, and how many dots of each: all round, or that way only. */
function look(eye: [number, number, number], add: (k: number, dots: number) => void, turn?: number, whole = false, through?: { camera: THREE.PerspectiveCamera; lens: number; centre: THREE.Vector3 }): Uint8Array {
  const { renderer, world, fleet, fx } = stage;
  const scene = world!.scene.parent as THREE.Scene;
  const index = new Map(world!.still.map((q, k) => [q.mesh, k]));
  const px = new Uint8Array(WIDE * TALL * 4);
  const hidden = scene.children.filter(o => o !== world!.scene && !(o as THREE.Light).isLight && o.visible);
  for (const o of hidden) o.visible = false;
  void fleet;
  void fx;
  const direct = renderer.renderBufferDirect;
  const said = new Float32Array(4);
  renderer.renderBufferDirect = function (c, s, g, m, o, group) {
    if (c !== camera || (m.transparent && !whole)) return;
    // What comes and goes hides nothing for good.
    const k = index.get(o as THREE.Mesh);
    if (k === undefined && !o.name && !whole && !(m as THREE.Material).name.startsWith('trees')) return;
    const n = (k ?? 4094) + 1;
    said.set([(n & 255) / 255, (n >> 8) / 255, 0, 1]);
    who = said;
    const light = !whole && solid.has(m.name) && !(g instanceof THREE.InstancedBufferGeometry) && !(o instanceof THREE.InstancedMesh);
    direct.call(this, c, s, g, light ? plain[m.side] : m, o, group);
    who = null;
  };
  const auto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  try {
    for (const a of turn === undefined ? [0, 1, 2, 3].map(q => (q * Math.PI) / 2) : [turn]) {
      camera.fov = (Math.atan(TALL / WIDE) * 360) / Math.PI;
      camera.aspect = WIDE / TALL;
      camera.position.set(...eye);
      camera.lookAt(eye[0] + Math.cos(a), eye[1], eye[2] + Math.sin(a));
      if (through) {
        camera.fov = through.camera.fov;
        camera.aspect = through.camera.aspect;
        camera.position.copy(through.camera.position);
        camera.quaternion.copy(through.camera.quaternion);
      }
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      world!.update(1, camera, through?.lens ?? 1, through?.centre ?? new THREE.Vector3(...eye), 1, WIDE * 1.24);
      renderer.setRenderTarget(film);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(film, 0, 0, WIDE, TALL, px);
      const dots = new Uint32Array(65537);
      const four = new Uint32Array(px.buffer);
      for (let e = 0; e < four.length; e++) dots[four[e] & 65535]++;
      for (let k = 0; k < index.size; k++) if (dots[k + 1]) add(k, dots[k + 1]);
    }
  } finally {
    renderer.setRenderTarget(null);
    renderer.renderBufferDirect = direct;
    renderer.shadowMap.autoUpdate = auto;
    for (const o of hidden) o.visible = true;
  }
  return px;
}

const rest = (): Promise<void> => new Promise(r => setTimeout(r));
const page = {
  /** How much of the circuit as it is built now the lists do not know, or know and is no more, and from what share on they are left alone. */
  stale(file: number[]): { share: number; most: number } {
    const lists = read(new Uint8Array(file).buffer);
    const things = stage.world!.still.map(q => q.thing);
    const strange = known(things, lists, Infinity)!.filter(k => k < 0).length;
    return { share: Math.max(strange, lists.things.length - things.length + strange) / lists.things.length, most: STRANGE };
  },
  /** The lists with what has only changed a little since, in its corners or its size and hardly in its place, known to them again. Says what is left. */
  moved(file: number[]): { file: number[]; again: number; left: string[] } {
    const lists = read(new Uint8Array(file).buffer);
    const things = stage.world!.still.map(q => q.thing);
    const which = known(things, lists, Infinity)!;
    const free = new Set(lists.things.keys());
    for (const k of which) free.delete(k);
    const pairs = things.flatMap((q, k) => (which[k] >= 0 ? [] : [...free].filter(e => lists.things[e].name === q.name).map(e => {
      const o = lists.things[e];
      return { k, e, off: Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z) + Math.abs(o.r - q.r) };
    }))).filter(c => c.off < NUDGED).sort((a, b) => a.off - b.off);
    let again = 0;
    for (const { k, e } of pairs) {
      if (which[k] >= 0 || !free.delete(e)) continue;
      which[k] = e;
      lists.things[e] = things[k];
      again++;
    }
    return { file: [...written(lists)], again, left: things.filter((_, k) => which[k] < 0).map(q => `${q.name} ${q.count}`) };
  },
  look, THREE, stage,
  async load(id: CircuitId) {
    t = buildTrack(id);
    await stage.load(t, entriesOf(newCareer()), 0);
    return stage.world!.still.length;
  },
  async bake(): Promise<number[]> {
    stage.world!.look(null);
    const things = stage.world!.still.map(q => q.thing);
    const road = roadRows(t);
    const [lane, lanes] = laneRows(t);
    const wide = wideOf(things.length);
    const own = new Uint8Array(wide * (road + lanes));
    const from = performance.now();
    for (let row = 0; row < road + lanes; row++) {
      for (const eye of eyesFor(t, { road, lane }, row)) {
        look(eye, (k, dots) => {
          if (dots >= LEAST) own[row * wide + (k >> 3)] |= 1 << (k & 7);
        });
      }
      if (row % 32 === 0) document.title = `${row} of ${road + lanes} stretches, ${Math.round((performance.now() - from) / 1000)} s`;
      await rest();
    }
    // A list has its neighbours' in it as well, so that nothing comes into view between two of them before it is drawn.
    const bits = own.slice();
    const join = (to: number, from: number): void => {
      for (let b = 0; b < wide; b++) bits[to * wide + b] |= own[from * wide + b];
    };
    for (let k = 0; k < road; k++) for (const e of [-1, 1]) join(k, (k + e + road) % road);
    for (let k = 0; k < lanes; k++) for (const e of [-1, 1]) if (k + e >= 0 && k + e < lanes) join(road + k, road + k + e);
    const lists: Lists = { things, road, lane, lanes, bits };
    stage.world!.look(lists);
    return [...written(lists)];
  },
  /** Adds what is to be seen ahead and behind from the middle of every stretch of road, and says to how many of them. */
  async sweep(file: number[]) {
    const lists = read(new Uint8Array(file).buffer);
    const world = stage.world!;
    const which = known(world.still.map(q => q.thing), lists);
    if (!which) return null;
    const wide = wideOf(lists.things.length);
    let added = 0;
    world.look(null);
    for (let row = 0; row < lists.road; row++) {
      const i = Math.floor(((row + 0.5) * STEP) / DS) % t.n;
      const eye: [number, number, number] = [t.x[i], groundY(t, i * DS, 0) + 1.7, t.z[i]];
      const a = Math.atan2(t.tz[i], t.tx[i]);
      for (const turn of [a, a + Math.PI]) look(eye, (k, dots) => {
        const q = which[k];
        if (dots < LEAST || q < 0) return;
        for (const e of [-1, 0, 1]) {
          const at = ((row + e + lists.road) % lists.road) * wide + (q >> 3);
          if (!(lists.bits[at] & (1 << (q & 7)))) added++;
          lists.bits[at] |= 1 << (q & 7);
        }
      }, turn);
      if (row % 32 === 0) document.title = `swept ${row} of ${lists.road}`;
      await rest();
    }
    return { added, file: [...written(lists)] };
  },
  /**
   * From so many places nobody chose, that way and this: how many dots of a picture change for the lists, and how many things
   * are left out. With `mend` whatever is missed goes on to the lists of that stretch and the ones beside it.
   */
  check(file: number[], shots: number, seed = 1, mend = false) {
    const lists = read(new Uint8Array(file).buffer);
    const world = stage.world!;
    const which = known(world.still.map(q => q.thing), lists);
    if (!which) return null;
    const rng = seededRng(seed);
    const out: { s: number; d: number; lost: number; left: number; of: number; who: string }[] = [];
    for (let k = 0; k < shots; k++) {
      // One in four from the pit lane, where the car goes to its box or drives by.
      const inside = k % 4 === 3;
      const L = laneOf(t);
      const u = L.open + rng() * (L.shut - L.open);
      const i = inside ? Math.floor(wrap(u, t.length) / DS) % t.n : Math.floor(rng() * t.n);
      const d = inside ? laneOffset(t, u, u + rng() * 60 - 30) : (rng() * 2 - 1) * (t.half + 2);
      const eye: [number, number, number] = [t.x[i] - t.tz[i] * d, groundY(t, i * DS, d) + 0.9 + rng() * 2.2, t.z[i] + t.tx[i] * d];
      const a = Math.atan2(t.tz[i], t.tx[i]) + (rng() < 0.7 ? 0 : Math.PI) + (rng() - 0.5) * 0.8;
      world.look(null);
      const before = look(eye, () => {}, a).slice();
      world.look(lists);
      const after = look(eye, () => {}, a);
      const from = new Map<string, number>();
      const gone = new Map<number, number>();
      let lost = 0;
      for (let e = 0; e < before.length; e += 4) {
        if (before[e] === after[e] && before[e + 1] === after[e + 1]) continue;
        lost++;
        const n = before[e] + (before[e + 1] << 8) - 1;
        gone.set(n, (gone.get(n) ?? 0) + 1);
        const name = `${world.still[n]?.thing.name ?? '?'} ${n}`;
        from.set(name, (from.get(name) ?? 0) + 1);
      }
      const row = rowAt(t, lists, ...eye);
      if (mend && row >= 0) for (const [n, dots] of gone) if (dots >= LEAST && which[n] >= 0) for (const e of [-1, 0, 1]) {
        const on = row >= lists.road ? row + e : (row + e + lists.road) % lists.road;
        if (on < lists.road === row < lists.road && on < lists.road + lists.lanes) lists.bits[on * wideOf(lists.things.length) + (which[n] >> 3)] |= 1 << (which[n] & 7);
      }
      let left = 0;
      if (row >= 0) which.forEach(q => void (q >= 0 && !seenIn(lists, row, q) && left++));
      out.push({ s: i * DS, d: Math.round(d), lost, left, of: which.length, who: [...from].sort((p, q) => q[1] - p[1]).slice(0, 3).map(([n, v]) => `${n}: ${v}`).join(', ') });
    }
    return { out, file: mend ? [...written(lists)] : file };
  },
  /**
   * From where the game itself looks, with its own cameras, `each` times for every kind of view: how many dots of a picture are of
   * something the lists leave out. With `mend` what is missed goes on to the lists.
   */
  views(file: number[], each: number, seed = 1, mend = false, only?: string) {
    const lists = read(new Uint8Array(file).buffer);
    const world = stage.world!;
    const things = world.still.map(q => q.thing);
    const which = known(things, lists);
    if (!which) return null;
    const watch = createWatch(t, things);
    const rng = seededRng(seed * 7919);
    const s: Session = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed } as never);
    const me: Racer = s.cars[s.player];
    const rig = createRig();
    rig.leafy = world.leafy;
    const cam = rig.camera;
    const back = new THREE.PerspectiveCamera(17, REAR_ASPECT, 0.3, 420);
    const centre = new THREE.Vector3();
    const at = (u: number, d: number, turn = 0): void => {
      putOnTrack(t, me, wrap(u, t.length), d);
      me.a += turn;
      me.vx = [0, 30, 85][Math.floor(rng() * 3)];
    };
    const anywhere = (): number => rng() * t.length;
    const aside = (): number => (rng() * 2 - 1) * (t.half - 0.9);
    const L = laneOf(t);
    const inLane = (): void => {
      const u = L.open + rng() * (L.shut - L.open);
      at(u, laneOffset(t, u, u + rng() * 60 - 30));
    };
    const follow = (view: (typeof VIEWS)[number], aspect = 844 / 390, behind = false): void => {
      rig.view = view;
      cam.aspect = aspect;
      rig.forget();
      rig.follow(t, me, 1 / 60, behind);
    };
    const boxed = (tall: boolean): void => {
      const u = boxAt(Math.floor(rng() * 8));
      at(u, laneOffset(t, u, u));
      const all = Object.values(tall ? UPRIGHT : SHOTS);
      const shot = all[Math.floor(rng() * all.length)];
      const side = pitSide(t);
      const put = ([ahead, up, over]: readonly number[]): THREE.Vector3 => new THREE.Vector3(me.x + Math.cos(me.a) * ahead - Math.sin(me.a) * over * side, me.y + up, me.z + Math.sin(me.a) * ahead + Math.cos(me.a) * over * side);
      cam.aspect = tall ? 390 / 844 : 844 / 390;
      cam.up.set(0, 1, 0);
      cam.position.copy(put(shot.from));
      cam.lookAt(put(shot.to));
      cam.fov = shot.fov[0];
    };
    const kinds: Record<string, () => THREE.PerspectiveCamera | void> = {
      chase: () => (at(anywhere(), aside()), follow('chase')),
      low: () => (at(anywhere(), aside()), follow(rng() < 0.5 ? 'low' : 'pod')),
      seat: () => (at(anywhere(), aside()), follow('cockpit')),
      behind: () => (at(anywhere(), aside()), follow(VIEWS[Math.floor(rng() * 4)], 844 / 390, true)),
      across: () => (at(anywhere(), aside(), (rng() < 0.5 ? -1 : 1) * (1.1 + rng())), follow(VIEWS[Math.floor(rng() * 4)])),
      backwards: () => (at(anywhere(), aside(), Math.PI + rng() * 0.4 - 0.2), follow('chase')),
      edge: () => {
        const u = anywhere();
        const i = Math.floor(u / DS) % t.n;
        const side = rng() < 0.5 ? -1 : 1;
        at(u, side * (t.half + rng() * ((side < 0 ? t.wallL : t.wallR)[i] - t.half - 1)), rng() * 6.283);
        follow(VIEWS[Math.floor(rng() * 4)]);
      },
      lane: () => (inLane(), follow(VIEWS[Math.floor(rng() * 4)])),
      box: () => boxed(false),
      boxTall: () => boxed(true),
      upright: () => (at(anywhere(), aside()), follow('chase', 390 / 844)),
      laneTall: () => (inLane(), follow('chase', 390 / 844)),
      tv: () => {
        // The car arrives, and by turns the other two of its cameras have it.
        at(anywhere(), 0);
        me.vx = 20 + rng() * 60;
        cam.aspect = rng() < 0.3 ? 390 / 844 : 844 / 390;
        rig.forget();
        const [from, on] = [me.place.s, rng() * 330];
        for (let q = 0; q <= on; q += 4) {
          const v = me.vx;
          at(from + q, 0);
          me.vx = v;
          rig.tv(t, me, 4 / v);
        }
      },
      podium: () => {
        const cars = stage.podium(s.cars, s.player, [s.player, 1, 2], '');
        const upright = rng() < 0.5;
        stage.resize(upright ? 390 : 844, upright ? 844 : 390);
        const till = rng() * 16;
        for (let q = 0; q < till; q += 0.5) {
          stage.film(cars, s.player, 0.5);
        }
        stage.strike();
        centre.set(cars[s.player].x, cars[s.player].y, cars[s.player].z);
        return stage.rig.camera;
      },
      mirror: () => {
        at(anywhere(), aside(), rng() < 0.75 ? 0 : rng() * 6.283);
        follow(VIEWS[Math.floor(rng() * 4)]);
        aimed(back, me, t.grade[me.place.i], 0);
      }
    };
    const out: { kind: string; s: number; d: number; up: number; row: number; lens: number; left: number; lost: number; who: string }[] = [];
    for (const [kind, set] of Object.entries(kinds)) for (let k = 0; k < each; k++) {
      if (only && !only.split(',').includes(kind)) break;
      const seen = set() ?? cam;
      const lens = 0.62 / Math.tan((seen.fov * Math.PI) / 360);
      const mirror = kind === 'mirror';
      if (kind !== 'podium') centre.set(me.x + Math.cos(me.a) * 24, me.y, me.z + Math.sin(me.a) * 24);
      seen.updateMatrixWorld();
      watch.use(lists);
      const on = watch.look(seen.position, lens).slice();
      world.look(null);
      let lost = 0;
      const gone: [number, number][] = [];
      look([0, 0, 0], (q, dots) => {
        if (on[q] || (mirror && watch.spare(q, back.position, 32 / Math.tan((back.fov * Math.PI) / 360)))) return;
        lost += dots;
        gone.push([q, dots]);
      }, 0, false, { camera: mirror ? back : seen, lens, centre });
      const p = seen.position;
      const row = rowAt(t, lists, p.x, p.y, p.z);
      if (mend && row >= 0) for (const [n, dots] of gone) if (dots >= LEAST && which[n] >= 0) for (const e of [-1, 0, 1]) {
        const to = row >= lists.road ? row + e : (row + e + lists.road) % lists.road;
        if (to < lists.road === row < lists.road && to < lists.road + lists.lanes) lists.bits[to * wideOf(lists.things.length) + (which[n] >> 3)] |= 1 << (which[n] & 7);
      }
      const { i } = t.nearest(p.x, p.z);
      const d = i < 0 ? 999 : (p.z - t.z[i]) * t.tx[i] - (p.x - t.x[i]) * t.tz[i];
      out.push({ kind, s: i * DS, d: +d.toFixed(1), up: i < 0 ? 0 : +(p.y - groundY(t, i * DS, d)).toFixed(2), row, lens: +lens.toFixed(2), left: on.reduce((sum, v) => sum + 1 - v, 0), lost,
        who: gone.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, v]) => `${things[n].name} ${n}: ${v}`).join(', ') });
    }
    return { out, file: mend ? [...written(lists)] : file };
  },
  step: STEP
};
export type Page = typeof page;
Object.assign(window, { page });
