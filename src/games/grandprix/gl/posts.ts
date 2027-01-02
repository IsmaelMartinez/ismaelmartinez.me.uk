/**
 * The marshals: their posts, themselves, and the flags they hold out (`flags.ts` says which). And who and what else waits
 * beside a corner for somebody to leave the road: a crane, a car with a lamp on it, cones, and photographers.
 */
import * as THREE from 'three';
import { claps, CUPPED, lot } from '../claps';
import { FLAG } from '../flags';
import type { Track } from '../track';
import type { Trackside } from '../trackside';
import { beside, type Soup, type V3 } from './build';
import type { Mate } from './paddock';
import type { Pose } from './figure';
import { lookOf } from './looks';

const STEEL: V3 = [0.42, 0.43, 0.45];
const DARK: V3 = [0.05, 0.05, 0.055];
const WOOD: V3 = [0.30, 0.24, 0.17];
const PALE: V3 = [0.62, 0.62, 0.60];
const ORANGE: V3 = [0.70, 0.20, 0.03];
const CLOTHS: Record<number, V3> = { [FLAG.blue]: [0.02, 0.11, 0.60], [FLAG.yellow]: [0.80, 0.55, 0.02], [FLAG.waved]: [0.80, 0.55, 0.02] };
/** Metres from which a flag is still worth drawing, and how many of them there may be in one picture. */
const REACH = 330;
/** What they wave for whoever comes home, a colour to a hand: whatever is in the tin. */
const HOMES: readonly (readonly [V3, V3])[] = [
  [[0.80, 0.55, 0.02], [0.02, 0.11, 0.60]], [[0.62, 0.03, 0.03], [0.74, 0.74, 0.70]], [[0.02, 0.11, 0.60], [0.62, 0.03, 0.03]], [[0.03, 0.34, 0.09], [0.80, 0.55, 0.02]]
];

export interface Post { i: number; side: 1 | -1; corner: number }
interface Kit {
  t: Track;
  P: (i: number) => Soup;
  slender: (i: number) => Soup;
  heading: (i: number) => number;
  lite: boolean;
}

/** A square bar from one place to another. */
export function beam(soup: Soup, a: V3, b: V3, half: number, color: V3, rough = 0.6, metal = 0.2): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const u = new THREE.Vector3(0, 1, 0).cross(d);
  if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
  u.normalize().multiplyScalar(half);
  const w = d.clone().cross(u).normalize().multiplyScalar(half);
  const at = (p: V3, x: number, y: number): V3 => [p[0] + u.x * x + w.x * y, p[1] + u.y * x + w.y * y, p[2] + u.z * x + w.z * y];
  const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  ring.forEach(([x, y], k) => {
    const [p, q] = ring[(k + 1) % 4];
    soup.quad(at(a, x, y), at(a, p, q), at(b, p, q), at(b, x, y), color, rough, metal);
  });
  soup.quad(at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1), color, rough, metal);
}

/** Where a post's own floor is: `ahead` along the road from its middle, `out` beyond the wall from its near edge, and up. */
const FLOOR = 0.62;
const OUT = 1.05;
function placer(t: Track, p: Post, a: number): (ahead: number, out: number, up: number) => V3 {
  const o = beside(t, p.i, p.side, OUT, 0);
  return (ahead, out, up) => [o[0] + Math.cos(a) * ahead - Math.sin(a) * p.side * out, o[1] + up, o[2] + Math.sin(a) * ahead + Math.cos(a) * p.side * out];
}

/** The post itself. Its floor is raised, so that a flag is seen over the barrier. */
export function buildPost({ t, P, slender, heading, lite }: Kit, p: Post, look: Trackside['post']): void {
  const a = heading(p.i);
  const at = placer(t, p, a);
  const soup = P(p.i);
  const box = (ahead: number, out: number, up: number, l: number, h: number, w: number, c: V3, rough = 0.8): void => {
    const q = at(ahead, out, up);
    soup.box(q[0], q[1], q[2], a, l, h, w, c, rough, 0, false);
  };
  box(0, 0.75, FLOOR - 0.12, 2.9, 0.12, 1.5, WOOD);
  for (const x of [-1.3, 1.3]) for (const z of [0.1, 1.4]) {
    const q = at(x, z, -0.5);
    soup.pole(q[0], q[1], q[2], 0.05, FLOOR + 0.42, STEEL, 0.5, 0.5, 4);
  }
  const roof = (up: number, pitch: number, c: V3): void => {
    // Two slopes and the cloth or board that hangs down in front.
    const [e0, e1, r0, r1, b0, b1] = [at(-1.6, -0.1, up), at(1.6, -0.1, up), at(-1.6, 0.8, up + pitch), at(1.6, 0.8, up + pitch), at(-1.6, 1.7, up), at(1.6, 1.7, up)];
    soup.quad(e0, e1, r1, r0, c, 0.7);
    soup.quad(r0, r1, b1, b0, c, 0.7);
    const drop = (v: V3): V3 => [v[0], v[1] - 0.24, v[2]];
    soup.quad(drop(e0), drop(e1), e1, e0, look.second, 0.7);
  };
  const legs = (up: number, xs = [-1.4, 1.4]): void => {
    for (const x of xs) for (const z of [0.05, 1.5]) {
      const q = at(x, z, FLOOR);
      slender(p.i).pole(q[0], q[1], q[2], 0.035, up - FLOOR, STEEL, 0.5, 0.6, 4);
    }
  };
  if (look.kind === 'tent') {
    legs(2.75);
    roof(2.75, 0.55, look.paint);
  } else if (look.kind === 'hut') {
    // Closed behind and at one end, with a counter across the front.
    box(0, 1.46, FLOOR, 2.9, 2.0, 0.08, look.paint);
    box(1.42, 0.8, FLOOR, 0.08, 2.0, 1.3, look.paint);
    box(0.7, 0.02, FLOOR, 1.5, 0.8, 0.06, look.paint);
    box(0, 0.72, FLOOR + 2.0, 3.3, 0.1, 2.0, look.second);
    legs(FLOOR + 2.0, [-1.4]);
  } else if (look.kind === 'tower') {
    // Scaffolding, two floors of it, and a board on the front.
    legs(3.6);
    for (const up of [1.75, 3.55]) for (const z of [0.05, 1.5]) beam(slender(p.i), at(-1.4, z, up), at(1.4, z, up), 0.03, STEEL, 0.5, 0.6);
    if (!lite) beam(slender(p.i), at(-1.4, 1.5, FLOOR), at(1.4, 1.5, 3.55), 0.025, STEEL, 0.5, 0.6);
    box(0, 0.75, 3.55, 3.1, 0.06, 1.8, look.paint);
    box(0, 0.0, FLOOR + 0.05, 2.8, 0.62, 0.05, look.second);
  } else {
    // A town has no room for more than a rostrum with a rail behind.
    box(0, 1.46, FLOOR + 0.9, 2.9, 0.08, 0.06, look.paint);
    box(0, 1.46, FLOOR + 0.35, 2.9, 0.16, 0.05, look.second);
    legs(FLOOR + 0.98, [-1.42, 1.42]);
  }
  // What they have to hand: extinguishers in a row, a broom, and the flags they are not using, rolled up in a tin.
  for (let k = 0; k < (lite ? 1 : 3); k++) {
    const q = at(-1.15 + k * 0.22, 1.2, FLOOR);
    soup.pole(q[0], q[1], q[2], 0.085, 0.52, [0.55, 0.03, 0.025], 0.4, 0, 5);
  }
  const tin = at(1.15, 0.2, FLOOR);
  soup.pole(tin[0], tin[1], tin[2], 0.12, 0.4, PALE, 0.6, 0.3, 5);
  [[0.80, 0.55, 0.02], [0.02, 0.11, 0.60], [0.60, 0.04, 0.03]].forEach((c, k) => {
    const lean = at(1.15 + (k - 1) * 0.12, 0.2 + (k - 1) * 0.05, FLOOR + 1.25);
    beam(soup, [tin[0], tin[1] + 0.3, tin[2]], lean, 0.035, c as V3, 0.9, 0);
  });
}

/** Who stands on it: the one with the flags first, then one who watches the other way, where there is room to see him. */
export function crewOf({ t, heading, lite }: Kit, p: Post, look: Trackside['post'], first: number): Mate[] {
  const a = heading(p.i);
  const at = placer(t, p, a);
  const stood = (k: number, ahead: number, out: number, turn: number, up = FLOOR): Mate => {
    const [x, y, z] = at(ahead, out, up);
    const pose: Pose = { x, y, z, a: a + turn, hip: 0.925, lean: 0.03, step: first + k, run: 0, left: null, right: null };
    return { pose, suit: look.suit, trim: look.trim, hat: k % 2 ? look.trim : [0.7, 0.7, 0.68], team: null, look: lookOf(null, first + k, 'marshal') };
  };
  // Towards whoever is coming, and a little to the road; and after them.
  const flagman = stood(0, -0.35, 0.42, Math.PI + p.side * 0.45);
  const other = stood(1, 0.75, 0.85, -p.side * 0.5);
  other.pose.fold = true;
  // In a town they stand close to the walls and one is as good as two, for a phone. Behind a hut's counter the second is half a man on a white wall.
  return (lite && t.def.street) || look.kind === 'hut' ? [flagman] : [flagman, other];
}

/** Three of them behind the rail, one on his knee, with lenses as long as an arm. */
export function photographers({ t, P, heading }: Kit, i: number, side: 1 | -1, first: number): Mate[] {
  return [0, 1, 2].map(k => {
    const foot = beside(t, i, side, 0.85 + 0.3 * (k % 2), 0);
    const way = heading(i);
    const [x, y, z] = [foot[0] + Math.cos(way) * k * 1.25, foot[1], foot[2] + Math.sin(way) * k * 1.25];
    const a = heading(i) + Math.PI + side * (0.5 + 0.12 * k);
    const low = k === 1 ? 0.22 : 0;
    const eye: V3 = [x + Math.cos(a) * 0.24, y + 1.58 - low, z + Math.sin(a) * 0.24];
    beam(P(i), eye, [eye[0] + Math.cos(a) * 0.44, eye[1] - 0.03, eye[2] + Math.sin(a) * 0.44], 0.055, k === 2 ? [0.6, 0.6, 0.57] : DARK, 0.4, 0);
    const hand = (by: number, ahead: number): V3 => [eye[0] + Math.cos(a) * ahead - Math.sin(a) * by, eye[1] - 0.08, eye[2] + Math.sin(a) * ahead + Math.cos(a) * by];
    const suit = ([[0.30, 0.27, 0.20], [0.12, 0.15, 0.22], [0.36, 0.33, 0.29]] as V3[])[k];
    // A bib over whatever they came in, so that a marshal knows them.
    const pose: Pose = { x, y, z, a, hip: 0.925 - low, lean: 0.1, step: k, run: 0, left: hand(-0.06, 0.26), right: hand(0.06, 0.04) };
    return { pose, suit, trim: ORANGE, hat: DARK, team: null, look: lookOf(null, first + k, 'marshal') };
  });
}

/** A wheel standing on the ground, its axle across `a`. */
function wheel(soup: Soup, c: V3, a: number, r: number, wide: number): void {
  const [ax, az] = [-Math.sin(a) * wide * 0.5, Math.cos(a) * wide * 0.5];
  const rim = (k: number, s: number): V3 => [c[0] + Math.cos(a) * Math.cos(k) * r + ax * s, c[1] + r + Math.sin(k) * r, c[2] + Math.sin(a) * Math.cos(k) * r + az * s];
  for (let k = 0; k < 8; k++) {
    const [p, q] = [(k * Math.PI) / 4, ((k + 1) * Math.PI) / 4];
    soup.quad(rim(p, -1), rim(q, -1), rim(q, 1), rim(p, 1), DARK, 0.9, 0);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 8; k += 2) {
    const m: V3 = [c[0] + ax * s, c[1] + r, c[2] + az * s];
    const [p, q, e] = [0, 1, 2].map(d => rim(((k + d) * Math.PI) / 4, s));
    soup.quad(...((s > 0 ? [m, p, q, e] : [m, e, q, p]) as [V3, V3, V3, V3]), DARK, 0.9, 0);
  }
}

/** A lorry crane with its jib over the barrier, pointing `a`, its wheels on the ground at `p`. */
export function crane(soup: Soup, p: V3, a: number, reach: number): void {
  const at = (l: number, s: number, up: number): V3 => [p[0] + Math.cos(a) * l - Math.sin(a) * s, p[1] + up, p[2] + Math.sin(a) * l + Math.cos(a) * s];
  const YELLOW: V3 = [0.66, 0.42, 0.03];
  const box = (l: number, s: number, up: number, long: number, tall: number, wide: number, c: V3, rough = 0.5): void => {
    const q = at(l, s, up);
    soup.box(q[0], q[1], q[2], a, long, tall, wide, c, rough, 0, false);
  };
  box(0, 0, 0.75, 6.4, 0.55, 2.3, YELLOW);
  box(2.45, 0.5, 1.3, 1.5, 1.25, 1.2, YELLOW);
  box(2.62, 0.5, 1.72, 1.3, 0.62, 1.22, DARK, 0.15);
  box(-1.5, -0.2, 1.3, 2.4, 1.0, 1.9, YELLOW);
  box(-2.6, -0.2, 1.3, 0.8, 1.15, 2.0, [0.3, 0.3, 0.31]);
  for (const l of [-2.1, -0.6, 2.2]) for (const s of [-1.05, 1.05]) wheel(soup, at(l, s, 0), a, 0.55, 0.42);
  for (const l of [-3, 3.1]) for (const s of [-1.7, 1.7]) {
    beam(soup, at(l, s * 0.6, 0.85), at(l, s, 0.85), 0.08, YELLOW);
    beam(soup, at(l, s, 0.85), at(l, s, 0), 0.06, STEEL);
  }
  const [foot, tip] = [at(-1.4, -0.2, 2.3), at(-1.4 + reach * 0.78, -0.2, 2.3 + reach * 0.62)];
  const part = (f: number): V3 => [foot[0] + (tip[0] - foot[0]) * f, foot[1] + (tip[1] - foot[1]) * f, foot[2] + (tip[2] - foot[2]) * f];
  beam(soup, foot, part(0.55), 0.27, YELLOW);
  beam(soup, part(0.5), tip, 0.19, [0.72, 0.5, 0.08]);
  beam(soup, at(-0.4, -0.2, 1.9), part(0.4), 0.1, STEEL, 0.3, 0.7);
  // The hook, hanging still.
  beam(soup, tip, [tip[0], tip[1] - reach * 0.34, tip[2]], 0.025, DARK);
  beam(soup, [tip[0], tip[1] - reach * 0.34, tip[2]], [tip[0], tip[1] - reach * 0.34 - 0.45, tip[2]], 0.13, YELLOW);
}

/** An estate car in white with a stripe, and an amber bar on its roof. */
export function tender(soup: Soup, p: V3, a: number, stripe: V3): void {
  const at = (l: number, s: number, up: number): V3 => [p[0] + Math.cos(a) * l - Math.sin(a) * s, p[1] + up, p[2] + Math.sin(a) * l + Math.cos(a) * s];
  const [W, G]: V3[] = [[0.66, 0.66, 0.64], [0.03, 0.04, 0.045]];
  // Its outline from the side, bonnet to tailgate, and what each length of it is made of.
  const shape: [number, number, V3][] = [[2.25, 0.38, W], [2.25, 0.72, W], [1.05, 0.92, G], [0.35, 1.42, W], [-1.75, 1.44, G], [-2.2, 0.95, W], [-2.22, 0.38, W]];
  for (let k = 0; k < shape.length - 1; k++) {
    const [[l0, u0, c], [l1, u1]] = [shape[k], shape[k + 1]];
    const w = (u: number): number => (u > 1 ? 0.68 : 0.84);
    soup.quad(at(l0, -w(u0), u0), at(l0, w(u0), u0), at(l1, w(u1), u1), at(l1, -w(u1), u1), c, c === G ? 0.12 : 0.35);
  }
  for (const s of [-1, 1]) {
    const side = (l0: number, l1: number, u0: number, u1: number, c: V3, w0 = 0.84, w1 = 0.84, in0 = 0, in1 = 0, r = 0.35): void => {
      const q: [V3, V3, V3, V3] = [at(l0, s * w0, u0), at(l1, s * w0, u0), at(l1 + in1, s * w1, u1), at(l0 + in0, s * w1, u1)];
      soup.quad(...((s < 0 ? q.reverse() : q) as [V3, V3, V3, V3]), c, r);
    };
    side(2.25, -2.22, 0.38, 0.72, W);
    side(2.25, -2.21, 0.6, 0.72, stripe, 0.845, 0.845);
    side(1.05, -2.2, 0.72, 0.94, W);
    side(1.05, -2.2, 0.94, 1.43, G, 0.835, 0.69, -0.7, 0.45, 0.12);
    for (const l of [1.4, -1.35]) wheel(soup, at(l, s * 0.76, 0), a, 0.31, 0.2);
  }
  const bar = at(-0.3, 0, 1.44);
  soup.box(bar[0], bar[1], bar[2], a, 0.22, 0.13, 1.1, [0.85, 0.36, 0.02], 0.25, 0, false);
}

export function cone(soup: Soup, p: V3): void {
  soup.box(p[0], p[1], p[2], 0, 0.36, 0.04, 0.36, DARK, 0.9, 0, false);
  soup.pole(p[0], p[1], p[2], 0.14, 0.34, [0.78, 0.17, 0.03], 0.6, 0, 6, 0.08);
  soup.pole(p[0], p[1] + 0.34, p[2], 0.08, 0.14, PALE, 0.6, 0, 6, 0.055);
  soup.pole(p[0], p[1] + 0.48, p[2], 0.055, 0.18, [0.78, 0.17, 0.03], 0.6, 0, 6, 0.02);
}

/** The flags that are out, near enough to be seen: one draw for all of them, and none while nobody is in trouble. */
export interface Cloths {
  mesh: THREE.InstancedMesh;
  /** `pose` is told of everybody whose hands have moved: at which post, and which of its men. */
  update(shown: Uint8Array, time: number, eye: THREE.Vector3, pose: (k: number, n: number) => void): void;
}
export function createCloths(t: Track, posts: readonly Post[], men: readonly (readonly Pose[])[], heading: (i: number) => number, clock: { value: number }, most = 10): Cloths {
  const [LONG, TALL, ACROSS, UP] = [1.15, 0.95, 8, 3];
  const [pos, uv, index]: number[][] = [[], [], []];
  const panel = (nx: number, ny: number, at: (u: number, v: number) => number[], out: number): void => {
    const base = pos.length / 3;
    for (let b = 0; b <= ny; b++) for (let a = 0; a <= nx; a++) {
      pos.push(...at(a / nx, b / ny));
      // How far out from the stick, by which it is free to blow about, and nought for the stick itself.
      uv.push(out * (a / nx), out);
    }
    for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
      const k = base + b * (nx + 1) + a;
      index.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1);
    }
  };
  // The hand is at nought, the stick goes up from it, and the cloth away along x.
  panel(ACROSS, UP, (u, v) => [u * LONG, 0.3 + v * TALL, 0], 1);
  for (const [dx, dz] of [[0.018, 0], [0, 0.018]]) panel(1, 1, (u, v) => [(u - 0.5) * 2 * dx, -0.14 + v * 1.42, (u - 0.5) * 2 * dz], 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const cloth = new THREE.MeshLambertMaterial({ name: 'cloth', side: THREE.DoubleSide });
  cloth.onBeforeCompile = s => {
    s.uniforms.clock = clock;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float clock; varying float vStick;').replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      vStick = uv.y;
      // Held by one edge, it runs in waves towards the other and hangs a little there.
      float beat = uv.x * 5.2 - clock * 11.0 + position.y * 0.6;
      transformed += vec3(-0.10 * uv.x * uv.x, -0.20 * uv.x * uv.x, 0.17 * uv.x * sin(beat));
      vNormal = normalize(normalMatrix * mat3(instanceMatrix) * vec3(-0.75 * uv.x * cos(beat), 0.0, 1.0));`);
    // The sun comes through it, so its far side is no darker than half.
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vStick;').replace('#include <color_fragment>', '#include <color_fragment>\nif (vStick < 0.5) diffuseColor.rgb = vec3(0.05);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * 0.22 * vStick;');
  };
  const mesh = new THREE.InstancedMesh(geo, cloth, most);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let k = 0; k < most; k++) mesh.setColorAt(k, new THREE.Color(1, 1, 1));
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.userData.moves = true;
  mesh.visible = false;
  mesh.count = 0;
  const held = posts.map(() => false);
  const [m, q, swing, hand, one, up, away] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const colour = new THREE.Color();
  let out = 0;
  /** A hand of his with a flag in it: `right` is the one, `x` and `z` the place on the ground it is over, `tilt` how far the stick leans over, `way` the one the cloth flies. */
  const flies = (man: Pose, right: boolean, x: number, y: number, z: number, way: number, tilt: number, c: V3): void => {
    const at = (man[right ? 'right' : 'left'] ??= [0, 0, 0]);
    [at[0], at[1], at[2]] = [x, y, z];
    if (out >= most) return;
    q.setFromAxisAngle(up, way);
    swing.setFromAxisAngle(away, tilt);
    mesh.setMatrixAt(out, m.compose(hand.set(x, y, z), q.multiply(swing), one));
    mesh.setColorAt(out++, colour.setRGB(...c));
  };
  /**
   * For whoever comes home: a flag in either hand, high up and across, to a beat of his own; and the one beside him claps, or has both arms up.
   * Neither leaves the post.
   */
  const cheers = (k: number, time: number, h: number, pose: (k: number, n: number) => void): void => {
    const { side } = posts[k];
    const tempo = 4.6 + 1.5 * lot(k, 7);
    const [man, other] = men[k];
    const two = HOMES[(k * 3) % HOMES.length];
    for (let e = 0; e < 2; e++) {
      const by = e ? 1 : -1;
      const beat = Math.sin(time * tempo + k * 1.9 + (lot(k, 8) < 0.5 ? 0 : e * Math.PI));
      const wide = 0.36 + 0.12 * beat * by;
      // Across his own front: his left and right.
      flies(man, e === 1, man.x - Math.sin(man.a) * wide * by + Math.cos(man.a) * 0.26, man.y + 1.72 + 0.1 * Math.cos(2 * time * tempo + k), man.z + Math.cos(man.a) * wide * by + Math.sin(man.a) * 0.26,
        -h + (side * Math.PI) / 2 + (e ? 0 : Math.PI), -0.15 + 0.7 * beat, two[e]);
    }
    pose(k, 0);
    if (!other) return;
    other.fold = false;
    // Round to the road, and to whoever comes.
    other.a = h + Math.PI + side * 0.75;
    const [c, s] = [Math.cos(other.a), Math.sin(other.a)];
    const arms = lot(k, 9) < 0.35;
    const wide = arms ? 0.3 + 0.05 * Math.sin(time * tempo) : claps(time, k);
    const [fore, high] = arms ? [0.12, 1.92 + 0.09 * Math.sin(time * tempo * 1.7)] : [0.36, 1.42];
    for (const by of [-1, 1]) {
      const at = (other[by > 0 ? 'right' : 'left'] ??= [0, 0, 0]);
      [at[0], at[1], at[2]] = [other.x + c * fore - s * wide * by, other.y + high + (by < 0 && !arms ? CUPPED : 0), other.z + s * fore + c * wide * by];
    }
    pose(k, 1);
  };
  /** How the second of them stands while nothing is on. */
  const stood = men.map(m => m[1]?.a ?? 0);
  const atEase = (k: number, pose: (k: number, n: number) => void): void => {
    const other = men[k][1];
    if (!other) return;
    other.left = other.right = null;
    other.fold = true;
    other.a = stood[k];
    pose(k, 1);
  };
  return {
    mesh,
    update(shown, time, eye, pose) {
      out = 0;
      // A warning first, and a greeting with whatever cloths are left.
      for (let n = 0; n < 2 * posts.length; n++) {
        const k = n % posts.length;
        if ((shown[k] === FLAG.home) !== n >= posts.length) continue;
        const [man, other] = men[k];
        const { side } = posts[k];
        const far = Math.hypot(man.x - eye.x, man.z - eye.z);
        if (!shown[k] || far > REACH || out >= most) {
          if (held[k]) {
            held[k] = false;
            man.left = man.right = null;
            pose(k, 0);
            atEase(k, pose);
          }
          continue;
        }
        held[k] = true;
        const h = heading(posts[k].i);
        if (shown[k] === FLAG.home) {
          cheers(k, time, h, pose);
          continue;
        }
        // He may have been cheering somebody home a moment ago.
        if (other?.fold === false) atEase(k, pose);
        const waved = shown[k] === FLAG.waved || shown[k] === FLAG.blue;
        const beat = waved ? Math.sin(time * 5.6 + k) : 0.12 * Math.sin(time * 1.9 + k);
        // Held out over the barrier towards the road, and swung across there.
        const over = 0.46 + 0.10 * beat;
        const near = 0.24;
        // The cloth flies towards the road, square to whoever is coming.
        man[side > 0 ? 'left' : 'right'] = null;
        flies(man, side > 0, man.x - Math.cos(h) * near + Math.sin(h) * side * over, man.y + 1.42 + (waved ? 0.12 * Math.cos(time * 11.2 + 2 * k) : 0), man.z - Math.sin(h) * near - Math.cos(h) * side * over,
          -h + (side * Math.PI) / 2, waved ? -0.25 + 0.8 * beat : -0.5 + 0.1 * beat, CLOTHS[shown[k]]);
        pose(k, 0);
      }
      mesh.count = out;
      mesh.visible = out > 0;
      if (!out) return;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  };
}
