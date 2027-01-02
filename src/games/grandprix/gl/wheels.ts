/**
 * The wheels of the whole field and of the crews, with what they turn on and what is written on them. However many cars are close by, those of one kind
 * are one draw: what each has of its own, its mud, its speed, its set of tyres and how hot its brakes are, goes along with where it is.
 */
import * as THREE from 'three';
import type { Ranges } from './bodies';
import { glazed, OWN_ALPHA, patterned, SPOKE } from './makes';
import type { Surfaces } from './materials';
import type { Shapes } from './shapes';
import { over, painted } from './slim';

/** The outer face of a wheel: a ring on the straight of the sidewall for the lettering to run round, and a dish where the spokes are, for when they blur. */
export function sidewall(R: number, half: number): THREE.BufferGeometry {
  const N = 72;
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const index: number[] = [];
  // The face is towards -Z in the game's axes, as the model was exported.
  const strip = (rows: [number, number, number][]): void => {
    const base = pos.length / 3;
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * Math.PI * 2;
      rows.forEach(([r, z, v], j) => {
        const [p, q] = [rows[Math.max(0, j - 1)], rows[Math.min(rows.length - 1, j + 1)]];
        const lean = (q[1] - p[1]) / Math.max(1e-6, q[0] - p[0]);
        const n = 1 / Math.hypot(1, lean);
        pos.push(Math.cos(a) * r, Math.sin(a) * r, -z);
        uv.push((k / N) * 2, v);
        nor.push(-lean * n * Math.cos(a), -lean * n * Math.sin(a), -n);
      });
      if (k < N) for (let j = 0; j < rows.length - 1; j++) {
        const o = base + k * rows.length + j;
        index.push(o, o + 1, o + rows.length, o + rows.length, o + 1, o + rows.length + 1);
      }
    }
  };
  strip([[0.2125, half + 0.0012, 0], [(0.2125 + R - 0.06) / 2, half * 1.005 + 0.0014, 0.5], [R - 0.0605, half * 1.01 + 0.0012, 1]]);
  // Negative: how much of the circle the six spokes fill at that radius.
  const face = Math.min(half * 0.5, 0.095);
  strip(([[0.053, 0.0095, 0.0200], [0.066, 0.004, 0.0165], [0.085, 0, 0.0145], [0.105, 0.002, 0.0145], [0.125, 0.009, 0.0170], [0.142, 0.018, 0.0230], [0.160, 0.030, 0.0480]] as const)
    .map(([r, y, w]) => [r, face + y, -Math.min(1, (12 * w) / (2 * Math.PI * r))]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/**
 * How far a wheel is shown to turn in one picture, at the most. There are six spokes, so past half of their sixty degrees the eye reads them as going
 * backwards, and at thirty pictures a second that began at 20 km/h. Held short of it, whatever the speed or the screen, and the speed is told by the blur.
 */
export const ROLL = 0.34;
export const rolled = (v: number, R: number, dt: number): number => Math.max(-ROLL, Math.min(ROLL, (v * dt) / R));

/**
 * How long an arc the lettering is drawn out into, in half turns (the sheet goes round twice). Never so long that the two names meet: run together they
 * are a pale ring painted on the wall, and say nothing of turning.
 */
export const SMEAR = { from: 0.12, by: 0.4, most: 0.2 };

/** Paint on rubber: sharp when the wheel is still, drawn out along the turn as it gathers speed. */
function sidewallInk(mats: Surfaces, map: THREE.Texture, rain: boolean): THREE.MeshStandardMaterial {
  const bare = new THREE.MeshStandardMaterial({ name: rain ? 'letters-rain' : 'letters', roughness: 0.62, side: THREE.DoubleSide, forceSinglePass: true });
  // Mud covers the lettering as it does the wall.
  Object.assign(bare.userData, { dirt: true, round: true, many: true });
  const m = glazed(mats.car(bare, false, false));
  const before = m.onBeforeCompile;
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { ink: { value: map } });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D ink;\n#define spin vOwn.x')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float cover = 0.0;
        if (vUv.y < 0.0) {
          // Where the spokes were: a veil, brighter in three places that are seen to go round.
          float lobe = cos(vUv.x * ${(3 * Math.PI).toFixed(6)});
          cover = -vUv.y * smoothstep(0.15, 0.5, spin) * (0.82 + 0.18 * lobe);
          diffuseColor.rgb = vec3(0.100, 0.098, 0.094) * (1.15 + 1.0 * lobe);
        } else {
          float reach = clamp((spin - ${SMEAR.from}) * ${SMEAR.by}, 0.0, ${SMEAR.most});
          // Each tap covers its share of the smear, and none of the height.
          vec2 dx = dFdx(vUv), dy = dFdy(vUv);
          for (int k = 0; k < 16; k++) cover += textureGrad(ink, vUv + vec2(((float(k) + 0.5) / 16.0 - 0.5) * reach, 0.0), vec2(max(length(vec2(dx.x, dy.x)), reach / 16.0), 0.0), vec2(0.0, length(vec2(dx.y, dy.y)))).a;
          // Nothing is written at the edges of the ring, where the sheet's last rows came through as a row of dots.
          cover *= (0.94 - reach * 0.4) / 16.0 * smoothstep(0.04, 0.12, vUv.y);
          diffuseColor.rgb = vec3(0.74, 0.74, 0.71);
        }`)
      .replace(OWN_ALPHA, 'gl_FragColor.a = cover;');
  };
  return m;
}

/** The maker's name, invented like the rest, and nothing else: tall white letters set round the wall, twice over. */
function tyreLetters(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Up on the sheet is out from the axle; half a turn of a wheel is fourteen times as long as the wall is high.
  const [h, wide, gap] = [98, 1.5, 38];
  g.font = `900 ${h * 1.38}px "Arial Black", "Helvetica Neue", Impact, sans-serif`;
  const all = [...'CORDA'].map(q => g.measureText(q).width * wide + gap);
  let at = 1024 - all.reduce((a, b) => a + b, 0) / 2;
  [...'CORDA'].forEach((q, k) => {
    g.save();
    g.translate(at + all[k] / 2, 82);
    g.scale(wide, 1);
    g.fillText(q, 0, 4);
    g.restore();
    at += all[k];
  });
  const t = painted(new THREE.CanvasTexture(c));
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Where they turn, from the middle of the car. */
export const FRONT = { x: 1.42, z: 0.86, y: 0.325 };
export const REAR = { x: -1.5, z: 0.8, y: 0.335 };

/** What a wheel has of its own: its mud (`caked`), how far it turns while the shutter is open, and whether it is the player's own, which the blur of the road leaves alone. */
export interface Turning { soil: THREE.Vector4; spin: number; own: boolean }
/** One that somebody carries: put it where the wheel is to be. */
export type Carried = THREE.Object3D & { userData: Turning & { front: boolean } };

/** Everything of one kind that is close by, in one draw. */
interface Lot { mesh: THREE.InstancedMesh; show(whole: boolean): void; soil: Float32Array; own: Float32Array }
type Pair<T> = [front: T, rear: T];

export interface Wheels {
  group: THREE.Group;
  /** Begins again with none. */
  clear(): void;
  /** One where `at` is, without its name when that would be a few dots; `lean` picks the lighter layer. */
  wheel(at: THREE.Matrix4, front: boolean, has: Turning, lean: boolean, named: boolean): void;
  /** What it turns on, with its disc: `heat` from 0 to 1. */
  hub(at: THREE.Matrix4, front: boolean, heat: number, own: boolean): void;
  /** Every draw there is, for whoever wants them counted out (`fleet` in cars.ts). */
  lots: readonly THREE.InstancedMesh[];
  /** What nobody could make out in a reflection. */
  trifles: readonly THREE.Object3D[];
  dispose(): void;
}

export function createWheels(shapes: Pick<Shapes, 'wheels' | 'hubs' | 'walls'>, mats: Surfaces, print: THREE.Texture, rain: boolean, coarse: boolean, room: number, dots?: { value: number }): Wheels {
  const group = new THREE.Group();
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => (made.push(o), o);
  const letters = keep(tyreLetters());
  const bare = (name: string, more = {}): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ name, vertexColors: true, side: THREE.DoubleSide });
    Object.assign(m.userData, { many: true, ...more });
    return keep(patterned(mats.car(m, true, false), print, rain, { many: true, dots }));
  };
  const looks = { wheel: bare('wheels', { dirt: true, round: true }), hub: bare('hubs'), ink: keep(sidewallInk(mats, letters, rain)) };
  // The spokes of a wheel at speed are not in its shadow either.
  const depth = keep(new THREE.MeshDepthMaterial());
  depth.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aOwn; attribute vec4 color;').replace('#include <begin_vertex>', `#include <begin_vertex>\nif (aOwn.x > 0.5 && abs(color.a * 255.0 - ${SPOKE}.0) < 0.5) transformed = vec3(0.0);`);
  };
  /** And for the light shape of one. The renderer's own is for shapes that stand alone, and would be looked up again for these and once more after them, in every frame. */
  const plain = keep(new THREE.MeshDepthMaterial());
  const lots: Lot[] = [];
  const lot = (shape: THREE.BufferGeometry, look: THREE.Material, layer: 'real' | 'lean', cast: boolean): Lot => {
    const g = keep(over(shape));
    const own = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const [soil, more] = [own(), own()];
    g.setAttribute('aSoil', soil).setAttribute('aOwn', more);
    const mesh = keep(new THREE.InstancedMesh(g, look, room));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    mesh.castShadow = cast;
    mesh.receiveShadow = look !== looks.ink;
    mesh.count = 0;
    // They are round the camera, wherever that is: before whatever they hide, and the lettering before anything else that is seen through.
    mesh.renderOrder = -1;
    const { proxy, spokes = 0, ...has } = g.userData as Partial<Ranges> & { spokes?: number };
    const drawn = has[layer] ?? [0, g.index?.count ?? Infinity];
    const spun = layer === 'real' ? spokes : 0;
    /** With the spokes, or without them for as long as nobody in the lot goes slowly enough for them to be seen. */
    let now = drawn[1];
    const show = (whole: boolean): void => g.setDrawRange(drawn[0], (now = drawn[1] - (whole ? 0 : spun)));
    show(true);
    mesh.customDepthMaterial = proxy ? plain : depth;
    if (proxy) {
      mesh.onBeforeShadow = () => g.setDrawRange(...proxy);
      mesh.onAfterShadow = () => g.setDrawRange(drawn[0], now);
    }
    group.add(mesh);
    const all = { mesh, show, soil: soil.array as Float32Array, own: more.array as Float32Array };
    lots.push(all);
    return all;
  };
  const pair = <T,>(of: (at: 'front' | 'rear') => T): Pair<T> => [of('front'), of('rear')];
  /** By layer, and then by axle. */
  const wheels = (coarse ? ['real', 'lean'] as const : ['real'] as const).map(layer => pair(at => lot(shapes.wheels[at], looks.wheel, layer, true)));
  // Within a wheel there is little of it to be seen, and a phone makes do with the lighter one from anywhere.
  const hubs = pair(at => lot(shapes.hubs[at], looks.hub, coarse ? 'lean' : 'real', false));
  const names = pair(at => lot(shapes.walls[at], looks.ink, 'real', false));
  const put = (to: Lot, at: THREE.Matrix4, soil: THREE.Vector4 | null, spin: number, own: boolean, heat: number): void => {
    const k = to.mesh.count;
    if (k >= room) return;
    to.mesh.count++;
    if (!k || spin <= 0.5) to.show(spin <= 0.5);
    to.mesh.setMatrixAt(k, at);
    soil?.toArray(to.soil, k * 4);
    to.own[k * 4] = spin;
    to.own[k * 4 + 1] = Number(own) + (at.determinant() < 0 ? 2 : 0);
    to.own[k * 4 + 3] = heat;
  };
  return {
    group, lots: lots.map(l => l.mesh), trifles: [...names, ...hubs].map(l => l.mesh),
    clear() {
      for (const l of lots) l.mesh.count = 0;
    },
    wheel(at, front, has, lean, named) {
      const axle = front ? 0 : 1;
      put(wheels[lean && coarse ? 1 : 0][axle], at, has.soil, has.spin, has.own, 0);
      if (named) put(names[axle], at, has.soil, has.spin, has.own, 0);
    },
    hub: (at, front, heat, own) => put(hubs[front ? 0 : 1], at, null, 0, own, heat),
    dispose: () => retire(made)
  };
}

/** Lets go of what a field was made of, its materials a little later: the next field wants the same shaders, and a shader nobody holds is thrown away and compiled again. */
export function retire(made: { dispose(): void }[]): void {
  const looks = made.filter(o => o instanceof THREE.Material);
  for (const o of made) if (!(o instanceof THREE.Material)) o.dispose();
  setTimeout(() => looks.forEach(o => o.dispose()), 3000);
}
