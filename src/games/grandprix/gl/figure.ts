/**
 * People. One modelled figure in overalls (`scripts/grandprix/crew.py`), bent at
 * sixteen joints on the graphics card, so a whole crew is a single draw. A
 * troupe is a set of them; each is posed by saying where the feet, hips and
 * hands are, and the limbs work themselves out.
 */
import * as THREE from 'three';
import { SPONSOR } from './livery';
import { painted } from './slim';
import { loadPack } from './pack';
import { TEAM_IDS, TEAMS } from '../teams';
import { clamp } from '../../engine/math';
import figureUrl from '../assets/crew.bin?url';
import maskUrl from '../assets/crew.webp?url';
import normalUrl from '../assets/crew-n.webp?url';

const NAMES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R'] as const;
type Name = (typeof NAMES)[number];
const BONES = NAMES.length;

export interface Figure {
  /** Close up, and further off. */
  near: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  mask: THREE.Texture;
  normal: THREE.Texture;
  rest: Record<Name, { from: THREE.Vector3; long: number; back: THREE.Matrix4 }>;
}

export async function loadFigure(): Promise<Figure> {
  const loader = new THREE.TextureLoader();
  const [{ head, data }, mask, normal] = await Promise.all([loadPack<{ bones: Record<Name, [number[], number[]]> }>(figureUrl), loader.loadAsync(maskUrl), loader.loadAsync(normalUrl)]);
  for (const t of [mask, normal]) {
    painted(t);
    t.flipY = false;
    t.anisotropy = 4;
  }
  const shape = (tag: string): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(data[`position${tag}`], v => v / 10000), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(data[`normal${tag}`] as Int8Array, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(data[`uv${tag}`] as Uint16Array, 2, true));
    g.setAttribute('aBone', new THREE.BufferAttribute(Float32Array.from(data[`bone${tag}`]), 4));
    g.setAttribute('aWeight', new THREE.BufferAttribute(data[`weight${tag}`] as Uint8Array, 4, true));
    g.setAttribute('aCode', new THREE.BufferAttribute(Float32Array.from(data[`code${tag}`]), 1));
    g.setIndex(new THREE.BufferAttribute(data[`index${tag}`] as Uint16Array, 1));
    return g;
  };
  const rest = {} as Figure['rest'];
  for (const n of NAMES) {
    const [a, b] = head.bones[n].map(p => new THREE.Vector3(...p));
    // At rest everything faces +z but the feet, whose upper side faces up.
    const m = frame(new THREE.Matrix4(), a, b, n.startsWith('foot') ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1));
    rest[n] = { from: a, long: a.distanceTo(b), back: m.invert() };
  }
  return { near: shape(''), far: shape('Far'), mask, normal, rest };
}

const fx = new THREE.Vector3();
const fy = new THREE.Vector3();
const fz = new THREE.Vector3();
/** A bone's own axes: y along it, z to its front. */
function frame(m: THREE.Matrix4, a: THREE.Vector3, b: THREE.Vector3, front: THREE.Vector3): THREE.Matrix4 {
  fy.subVectors(b, a).normalize();
  fz.copy(front).addScaledVector(fy, -front.dot(fy));
  if (fz.lengthSq() < 1e-6) fz.set(fy.y, -fy.x, 0.01);
  fz.normalize();
  fx.crossVectors(fy, fz);
  return m.makeBasis(fx, fy, fz).setPosition(a);
}

/** The eight teams' backers, one under another. */
function backers(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, 256, 512);
  c.fillStyle = '#fff';
  c.font = 'italic 900 40px "Arial Black", "Helvetica Neue", Impact, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  TEAM_IDS.forEach((id, k) => {
    const name = SPONSOR[TEAMS[id].code][0];
    c.save();
    c.translate(128, k * 64 + 34);
    c.scale(Math.min(1.1, 212 / c.measureText(name).width), 1.05);
    c.fillText(name, 0, 0);
    c.restore();
  });
  const t = new THREE.CanvasTexture(canvas);
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}

export type P3 = [number, number, number];

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Facing, 0 along +x, growing towards +z. */
  a: number;
  /** Height of the hips; about 0.94 standing up straight. */
  hip: number;
  /** How far the back bends forward, radians. */
  lean: number;
  /** Stride: where in the step, and how much of one from 0 to 1. */
  step: number;
  run: number;
  /** Where the hands are in the same axes as x and z, or null to let them hang. */
  left: P3 | null;
  right: P3 | null;
  /** Turns the head towards this, where given. */
  look?: P3 | null;
}

export interface Troupe {
  mesh: THREE.Group;
  pose(i: number, p: Pose): void;
  /** A soft shadow under something the figures have set down, where x and z are in their axes. Asked for anew each frame. */
  blot(x: number, y: number, z: number, wide: number, deep: number, dark: number): void;
  /** `team` puts that team's backer on the chest and back; -1 leaves the patches plain. */
  wear(i: number, suit: THREE.Color, trim: THREE.Color, hat: THREE.Color, team?: number): void;
  /** Sends the poses to the card. With an eye, only those within sight of it are drawn, and the far ones lightly. */
  flush(eye?: THREE.Vector3, sight?: number, close?: number, lit?: THREE.Vector3): void;
  dispose(): void;
}

const STITCH = /* glsl */ `
  float speck(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)), dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5);
    return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
  }
  // A line w wide either side of nought, which thins out rather than sparkles once it is finer than a pixel.
  float line(float d, float w) { float a = fwidth(d) + 1e-5; return (1.0 - smoothstep(w - a * 0.5, w + a, abs(d))) * min(1.0, 2.0 * w / a); }
`;

/** How far above the ground a shadow lies, so that it is not in it. */
const LAID = 0.018;

/** `mirrored` is for a troupe hung in a group turned inside out, so that what they wear still reads forwards. */
export function createTroupe(f: Figure, count: number, shadows = true, mirrored = false): Troupe {
  const store = new Float32Array(BONES * 3 * 4 * count);
  const bones = new THREE.DataTexture(store, BONES * 3, count, THREE.RGBAFormat, THREE.FloatType);
  bones.needsUpdate = true;
  const colours = new Float32Array(3 * 4 * count);
  const dress = new THREE.DataTexture(colours, 3, count, THREE.RGBAFormat, THREE.FloatType);
  const at = new Float32Array(count * 3);
  const names = backers();
  const shared = { bones: { value: bones }, dress: { value: dress }, names: { value: names } };
  const bend = (s: THREE.WebGLProgramParametersWithUniforms): void => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec4 aBone; attribute vec4 aWeight; attribute float aCode; attribute float aRow;
        uniform sampler2D bones; varying float vCode; varying float vRow; varying vec3 vRest; varying vec3 vFace;
        mat4 boneAt(float b) {
          int x = int(b) * 3, y = int(aRow);
          vec4 p = texelFetch(bones, ivec2(x, y), 0), q = texelFetch(bones, ivec2(x + 1, y), 0), r = texelFetch(bones, ivec2(x + 2, y), 0);
          return mat4(p.x, q.x, r.x, 0.0, p.y, q.y, r.y, 0.0, p.z, q.z, r.z, 0.0, p.w, q.w, r.w, 1.0);
        }`)
      .replace('void main() {', 'void main() {\nmat4 bent = boneAt(aBone.x) * aWeight.x + boneAt(aBone.y) * aWeight.y + boneAt(aBone.z) * aWeight.z + boneAt(aBone.w) * aWeight.w;\nvCode = aCode; vRow = aRow; vRest = position; vFace = normal;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(bent) * normal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = (bent * vec4(position, 1.0)).xyz;');
  };
  const cloth = new THREE.MeshStandardMaterial({ name: 'figure', map: f.mask, normalMap: f.normal, normalScale: new THREE.Vector2(1.25, 1.25) });
  cloth.customProgramCacheKey = () => `figure${mirrored}`;
  cloth.onBeforeCompile = s => {
    bend(s);
    // Half way up each patch, as the pattern cuts them.
    const top = f.rest['upper.L'].from.y;
    const HELMET = f.rest.head.from.y + 0.13;
    s.defines = { ...s.defines, FLIP: mirrored ? '-1.0' : '1.0', HEAD: HELMET.toFixed(4), MID: `vec2(${(top - 0.183).toFixed(4)}, ${(top - 0.183).toFixed(4)})` };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCode; varying float vRow; varying vec3 vRest; varying vec3 vFace; uniform sampler2D dress; uniform sampler2D names;\n' + STITCH)
      .replace('#include <map_fragment>', /* glsl */ `
        // The mask: r shade in the folds, g the second colour, b white patches and the visor.
        vec3 mask = texture2D(map, vMapUv).rgb;
        int row = int(vRow + 0.5);
        float one = float(row);
        vec3 suit = texelFetch(dress, ivec2(0, row), 0).rgb, trim = texelFetch(dress, ivec2(1, row), 0).rgb, hat = texelFetch(dress, ivec2(2, row), 0).rgb;
        float second = smoothstep(0.35, 0.65, mask.g), third = smoothstep(0.35, 0.65, mask.b);
        float rough = 0.86;
        vec3 worn;
        if (vCode < 0.5) {
          worn = mix(suit, trim, second);
          // Piping along the joins, and pads on the knees that have seen some tarmac.
          worn = mix(worn, vec3(0.55), (1.0 - smoothstep(0.1, 0.24, abs(mask.g - 0.46))) * 0.8);
          float pad = (1.0 - smoothstep(0.062, 0.075, abs(vRest.y - 0.5))) * smoothstep(0.35, 0.6, vFace.z);
          worn = mix(worn, vec3(0.03) + 0.02 * step(0.5, fract(vRest.y * 60.0)), pad);
          rough = mix(rough, 0.62, pad);
          // How it is made: quilted panels, a zip down the front under its flap, a belt, a pocket on each thigh, tape round the shins.
          float ahead = smoothstep(0.1, 0.4, vFace.z);
          float trunk = step(1.06, vRest.y) * step(vRest.y, 1.5) * step(abs(vRest.x), 0.2);
          float legs = step(vRest.y, 0.96);
          worn *= 1.0 - 0.15 * line(fract(vRest.x / 0.032 + 0.5) - 0.5, 0.045) * trunk * (1.0 - third);
          worn *= 1.0 - 0.5 * line(abs(vRest.x) - 0.021, 0.0016) * trunk * ahead;
          float zip = line(vRest.x, 0.0045) * trunk * ahead * step(1.08, vRest.y);
          worn = mix(worn, vec3(0.42) * (0.55 + 0.45 * step(0.5, fract(vRest.y * 160.0))), zip * (1.0 - third));
          float belt = (1.0 - smoothstep(0.021, 0.024, abs(vRest.y - 1.03))) * step(abs(vRest.x), 0.24);
          worn = mix(worn, vec3(0.016), belt);
          float buckle = belt * ahead * (1.0 - smoothstep(0.027, 0.03, abs(vRest.x)));
          worn = mix(worn, vec3(0.45), buckle);
          rough = mix(rough, 0.35, buckle);
          float outer = smoothstep(0.45, 0.7, abs(vFace.x)) * legs;
          vec2 pk = abs(vec2(vRest.z, vRest.y - 0.76)) - vec2(0.055, 0.075);
          worn *= 1.0 - 0.55 * line(max(pk.x, pk.y), 0.002) * outer;
          worn *= 1.0 - 0.45 * line(vRest.y - 0.805, 0.0018) * outer * step(pk.x, 0.0);
          worn *= 1.0 - 0.4 * line(vRest.z, 0.0014) * outer;
          float tape = (1.0 - smoothstep(0.014, 0.016, abs(vRest.y - 0.24)));
          worn = mix(worn, vec3(0.5, 0.52, 0.52), tape * legs);
          rough = mix(rough, 0.3, tape * legs);
          // Nobody's are clean by Sunday: brake dust from the shins down and where hands get wiped.
          float soil = speck(vRest.xy * 9.0 + one * 7.3) * 0.65 + speck(vRest.zy * 31.0 + one) * 0.35;
          float grime = smoothstep(0.42, 0.8, soil) * (0.18 + 0.5 * (1.0 - smoothstep(0.15, 0.62, vRest.y)));
          worn = mix(worn, vec3(0.045, 0.04, 0.036), grime);
          // The weave, for as long as it can be seen.
          float near = (1.0 - smoothstep(0.0004, 0.0016, fwidth(vRest.y)));
          worn *= 1.0 + 0.1 * near * sin(vRest.x * 2600.0) * sin(vRest.y * 2600.0);
          // The backer's name, on the chest and larger across the back.
          float team = texelFetch(dress, ivec2(0, row), 0).a;
          float behind = step(vFace.z, 0.0);
          vec2 at = vec2(FLIP * mix(vRest.x, 0.012 - vRest.x, behind) / mix(0.215, 0.255, behind) + 0.5, (vRest.y - mix(MID.x, MID.y, behind)) / 0.075 + 0.5);
          float ink = team > 0.5 && abs(at.x - 0.5) < 0.5 && abs(at.y - 0.5) < 0.5 ? texture2D(names, vec2(at.x, (team - at.y) / 8.0)).r : 0.0;
          worn = mix(worn, mix(vec3(0.66), vec3(0.02, 0.022, 0.03), ink), third);
        }
        else if (vCode < 1.5) { worn = vec3(0.035); rough = 0.7; }
        else if (vCode < 2.5) { worn = mix(vec3(0.022), vec3(0.2), smoothstep(0.1, 0.35, mask.b)); rough = 0.55; }
        else {
          vec3 other = distance(hat, trim) < 0.2 ? suit : trim;
          worn = mix(hat, other, second);
          // No two alike: a band, a pair of flashes, a crown of the other colour, or as it came.
          float kind = mod(one, 4.0);
          float level = vRest.y - HEAD;
          float mark = kind < 0.5 ? (1.0 - smoothstep(0.010, 0.012, abs(level + 0.045 + vRest.z * 0.25)))
            : kind < 1.5 ? (1.0 - smoothstep(0.018, 0.02, abs(level - 0.02 + vRest.z * 0.7))) * step(vRest.z, 0.03)
            : kind < 2.5 ? smoothstep(0.088, 0.09, level) : 0.0;
          worn = mix(worn, other, mark * (1.0 - third));
          // The seal round the visor, its pivots, the vents above it, and scratches.
          float seal = smoothstep(0.05, 0.3, mask.b) * (1.0 - third);
          worn = mix(worn, vec3(0.02), seal);
          float pivot = (1.0 - smoothstep(0.015, 0.017, length(vec2(vRest.z - 0.035, level - 0.005)))) * step(0.5, abs(vFace.x));
          worn = mix(worn, vec3(0.05), pivot);
          float vent = (1.0 - smoothstep(0.02, 0.022, abs(abs(vRest.x) - 0.035))) * (1.0 - smoothstep(0.004, 0.005, abs(level - 0.085))) * step(0.0, vFace.z);
          worn = mix(worn, vec3(0.012), vent);
          float chip = smoothstep(0.8, 0.86, speck(vRest.xy * 70.0 + one * 3.1)) * smoothstep(0.55, 0.75, speck(vRest.zy * 11.0 + one));
          worn = mix(worn, vec3(0.3), chip * 0.5 * (1.0 - third));
          worn = mix(worn, vec3(0.008, 0.008, 0.012), third);
          rough = mix(mix(0.24, 0.6, max(seal, vent)), 0.05, third);
        }
        diffuseColor.rgb = worn * (0.25 + 0.75 * mask.r);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;');
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = bend;
  const group = new THREE.Group();
  const layers = [f.near, f.far].map(source => {
    const g = new THREE.InstancedBufferGeometry();
    // Its own buffers over the same numbers, so that one troupe leaving takes nothing from another.
    const own = (o: THREE.BufferAttribute): THREE.BufferAttribute => new THREE.BufferAttribute(o.array, o.itemSize, o.normalized);
    g.setIndex(own(source.index!));
    for (const k in source.attributes) g.setAttribute(k, own(source.attributes[k] as THREE.BufferAttribute));
    const rows = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    rows.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aRow', rows);
    g.instanceCount = 0;
    const m = new THREE.Mesh(g, cloth);
    m.customDepthMaterial = depth;
    m.castShadow = shadows;
    m.receiveShadow = true;
    m.frustumCulled = false;
    group.add(m);
    return { m, g, rows };
  });

  // What keeps them on the ground where no sun reaches: a soft dark patch under each foot and a wide faint one under the whole.
  const EXTRA = 12;
  const under = new THREE.InstancedBufferGeometry();
  under.setIndex([0, 2, 1, 1, 2, 3]);
  under.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], 3));
  const spot = new THREE.InstancedBufferAttribute(new Float32Array((count * 3 + EXTRA) * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const size = new THREE.InstancedBufferAttribute(new Float32Array((count * 3 + EXTRA) * 4), 4).setUsage(THREE.DynamicDrawUsage);
  under.setAttribute('aSpot', spot);
  under.setAttribute('aSize', size);
  under.instanceCount = 0;
  const dim = new THREE.ShaderMaterial({
    name: 'footing', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    // aSpot: where, and which way its length runs. aSize: half as long and half as wide, how dark, how high off the ground.
    vertexShader: /* glsl */ `attribute vec4 aSpot; attribute vec4 aSize; varying vec2 vQ; varying float vA;
      void main() {
        vec2 f = vec2(cos(aSpot.w), sin(aSpot.w)), q = position.xz * aSize.xy; vQ = position.xz;
        vec4 p = modelViewMatrix * vec4(aSpot.x + f.x * q.x - f.y * q.y, aSpot.y, aSpot.z + f.y * q.x + f.x * q.y, 1.0);
        vA = aSize.z * (1.0 - smoothstep(0.02, 0.3, aSize.w)) * (1.0 - smoothstep(45.0, 70.0, -p.z));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: 'varying vec2 vQ; varying float vA; void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; r = 1.0 - r; gl_FragColor = vec4(0.0, 0.0, 0.0, vA * r * sqrt(r)); }'
  });
  const patches = new THREE.Mesh(under, dim);
  patches.frustumCulled = false;
  patches.renderOrder = 1;
  group.add(patches);
  /** Three to a figure: left foot, right foot, body. */
  const print = (k: number, x: number, y: number, z: number, a: number, long: number, wide: number, dark: number, high: number): void => {
    feet.set([x, y, z, a, long, wide, dark, high], k * 8);
  };
  const feet = new Float32Array(count * 3 * 8);
  let extra: number[][] = [];
  /** Posed since the bones were last sent. */
  let moved = true;

  const V = (): THREE.Vector3 => new THREE.Vector3();
  const v = { f: V(), l: V(), up: V(), H: V(), W: V(), N: V(), T: V(), a: V(), b: V(), c: V(), d: V(), e: V(), h: V(), n: V(), o: V(), side: V() };
  const M = new THREE.Matrix4();
  const chest = new THREE.Matrix4();
  const set = (i: number, n: Name, a: THREE.Vector3, b: THREE.Vector3, front: THREE.Vector3): THREE.Matrix4 => {
    frame(M, a, b, front).multiply(f.rest[n].back);
    const e = M.elements;
    const k = (i * BONES + NAMES.indexOf(n)) * 12;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) store[k + r * 4 + c] = e[c * 4 + r];
    return M;
  };
  /** The joint between a and b, bent towards `way`; b is pulled in if it is out of reach. */
  const bendAt = (out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, one: number, two: number, way: THREE.Vector3): void => {
    v.n.subVectors(b, a);
    const far = v.n.length() || 1e-3;
    const len = clamp(far, Math.abs(one - two) + 0.02, (one + two) * 0.998);
    v.n.divideScalar(far);
    if (far > len) b.copy(a).addScaledVector(v.n, len);
    const along = (one * one - two * two + len * len) / (2 * len);
    v.o.copy(way).addScaledVector(v.n, -way.dot(v.n)).normalize();
    out.copy(a).addScaledVector(v.n, along).addScaledVector(v.o, Math.sqrt(Math.max(0, one * one - along * along)));
  };
  /** The part of p square to the bone from a to b, or `other` where that is nothing. */
  const square = (out: THREE.Vector3, p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, other: THREE.Vector3): THREE.Vector3 => {
    v.n.subVectors(b, a).normalize();
    out.copy(p).addScaledVector(v.n, -p.dot(v.n));
    return out.lengthSq() < 0.0004 ? out.copy(other) : out.normalize();
  };
  const L = f.rest;
  const half = Math.abs(L['thigh.L'].from.x);
  const ankle = L['foot.L'].from.y;
  const shoulder = { L: L['upper.L'].from, R: L['upper.R'].from };

  return {
    mesh: group,
    pose(i, p) {
      moved = true;
      const F = v.f.set(Math.cos(p.a), 0, Math.sin(p.a));
      // To the figure's own left.
      const S = v.l.set(F.z, 0, -F.x);
      at.set([p.x, p.y, p.z], i * 3);
      const run = p.run;
      const low = clamp((0.86 - p.hip) / 0.35, 0, 1);
      const lean = p.lean + run * 0.22;
      const up = (out: THREE.Vector3, tip: number): THREE.Vector3 => out.copy(F).multiplyScalar(Math.sin(tip)).setY(Math.cos(tip));
      const bob = run * 0.035 * Math.abs(Math.sin(p.step));
      v.H.set(p.x, p.y + p.hip - run * 0.04 + bob, p.z).addScaledVector(F, -0.12 * low - 0.1 * Math.sin(lean) * (1 - low));
      up(v.T, lean * 0.45);
      v.W.copy(v.H).addScaledVector(v.T, L.hips.long);
      const twist = run * 0.18 * Math.sin(p.step);
      v.side.copy(F).addScaledVector(S, twist);
      set(i, 'hips', v.H, v.W, v.side);
      up(v.T, lean * 1.1);
      v.N.copy(v.W).addScaledVector(v.T, L.chest.long);
      v.side.copy(F).addScaledVector(S, -twist);
      chest.copy(set(i, 'chest', v.W, v.N, v.side));
      const nod = lean * 0.55 + low * 0.1;
      up(v.T, nod);
      v.a.copy(v.N).addScaledVector(v.T, L.head.long);
      v.side.copy(F);
      if (p.look) {
        v.b.set(...p.look).sub(v.N);
        const yaw = clamp(Math.atan2(v.b.dot(S), Math.max(0.05, v.b.dot(F))), -1, 1);
        v.side.multiplyScalar(Math.cos(yaw)).addScaledVector(S, Math.sin(yaw));
      }
      set(i, 'head', v.N, v.a, v.side);
      const down = p.hip < 0.66;
      print(i * 3 + 2, v.H.x, p.y + LAID, v.H.z, p.a, 0.66, 0.56, 0.5 + 0.2 * low, 0);
      for (const s of ['L', 'R'] as const) {
        const q = s === 'L' ? 1 : -1;
        // ---- the leg
        const phase = p.step + (s === 'L' ? 0 : Math.PI);
        const swing = Math.sin(phase);
        const lift = Math.max(0, Math.cos(phase));
        v.a.copy(v.H).addScaledVector(S, half * q);
        const kneels = down && s === 'L' && run < 0.05;
        const stance = run > 0.05 ? [swing * 0.46 * run, lift * 0.26 * run, half * 0.7] : down ? (s === 'R' ? [0.24, 0, 0.15] : [-0.46, 0.05, 0.1]) : [low * 0.1 * q + 0.03 * q, 0, half + 0.03 + low * 0.09];
        v.b.set(p.x, p.y + ankle + stance[1], p.z).addScaledVector(F, stance[0]).addScaledVector(S, stance[2] * q);
        v.c.copy(F).addScaledVector(S, q * (kneels ? 0.05 : 0.14 + low * 0.25)).setY(kneels ? -0.6 : 0.12);
        bendAt(v.d, v.a, v.b, L[`thigh.${s}`].long, L[`shin.${s}`].long, v.c);
        v.e.subVectors(v.d, v.b);
        set(i, `thigh.${s}`, v.a, v.d, square(v.h, v.e, v.a, v.d, F));
        v.e.subVectors(v.d, v.a);
        set(i, `shin.${s}`, v.d, v.b, square(v.h, v.e, v.d, v.b, F));
        // Flat on the ground, trailing in the air, or up on its toes behind a kneeling man.
        const drop = kneels ? 1.25 : run > 0.05 ? clamp(-swing, 0, 1) * 0.9 * run : 0;
        const tip = 0.42 + drop;
        v.e.copy(F).addScaledVector(S, q * 0.16).normalize().multiplyScalar(Math.cos(tip)).setY(-Math.sin(tip)).add(v.b);
        print(i * 3 + (s === 'L' ? 0 : 1), v.b.x + F.x * 0.07, p.y + LAID, v.b.z + F.z * 0.07, p.a, 0.30, 0.19, 0.95, v.b.y - p.y - ankle);
        set(i, `foot.${s}`, v.b, v.e, v.h.copy(F).multiplyScalar(0.4).setY(1));
        // ---- the arm
        v.a.copy(shoulder[s]).applyMatrix4(chest);
        const want = s === 'L' ? p.left : p.right;
        if (want) {
          v.b.set(...want);
          // The shoulder goes with a long reach.
          v.c.subVectors(v.b, v.a);
          const over = clamp(v.c.length() - 0.42, 0, 0.12);
          v.a.addScaledVector(v.c.normalize(), over * 0.4);
        } else v.b.copy(v.a).addScaledVector(F, 0.1 - swing * 0.34 * run).addScaledVector(S, q * (0.09 - 0.05 * run)).setY(v.a.y - 0.5 + run * 0.16 + 0.1 * low);
        v.c.copy(F).multiplyScalar(-0.55).addScaledVector(S, 0.42 * q).setY(-0.75);
        // The wrist stops short of what the hand holds.
        if (want) v.b.addScaledVector(v.e.subVectors(v.b, v.a).normalize(), -0.07);
        bendAt(v.d, v.a, v.b, L[`upper.${s}`].long, L[`fore.${s}`].long, v.c);
        v.e.subVectors(v.b, v.d);
        set(i, `upper.${s}`, v.a, v.d, square(v.h, v.e, v.a, v.d, F));
        v.e.subVectors(v.a, v.d);
        square(v.h, v.e, v.d, v.b, F);
        set(i, `fore.${s}`, v.d, v.b, v.h);
        v.e.subVectors(v.b, v.d).normalize().add(v.b);
        set(i, `hand.${s}`, v.b, v.e, v.h);
      }
    },
    wear(i, suit, trim, hat, team = -1) {
      [suit, trim, hat].forEach((c, k) => colours.set([c.r, c.g, c.b, k ? 1 : team + 1], (i * 3 + k) * 4));
      dress.needsUpdate = true;
    },
    blot(x, y, z, wide, deep, dark) {
      if (extra.length < EXTRA) extra.push([x, y, z, 0, wide, deep, dark, 0]);
    },
    flush(eye, sight = 1e9, close = 26, sunlit) {
      let c = 0;
      const put = (from: ArrayLike<number>, o: number): void => {
        for (let q = 0; q < 4; q++) {
          spot.array[c * 4 + q] = from[o + q];
          size.array[c * 4 + q] = from[o + 4 + q];
        }
        c++;
      };
      let a = 0;
      let b = 0;
      // Those the shadow map can reach come first, and it is given no others when told where it lies.
      let lit = 0;
      for (const first of [true, false]) {
        for (let i = 0; i < count; i++) {
          const d = eye ? Math.hypot(at[i * 3] - eye.x, at[i * 3 + 1] - eye.y, at[i * 3 + 2] - eye.z) : 0;
          const near = !sunlit || Math.hypot(at[i * 3] - sunlit.x, at[i * 3 + 1] - sunlit.y, at[i * 3 + 2] - sunlit.z) < 90;
          if (d > sight || near !== first) continue;
          if (d < 70) for (let q = 0; q < 3; q++) put(feet, (i * 3 + q) * 8);
          if (d < close) layers[0].rows.array[a++] = i;
          else layers[1].rows.array[b++] = i;
        }
        if (first) lit = b;
      }
      layers[1].m.onBeforeShadow = () => void (layers[1].g.instanceCount = lit);
      layers[1].m.onAfterShadow = () => void (layers[1].g.instanceCount = b);
      [a, b].forEach((n, k) => {
        const l = layers[k];
        l.g.instanceCount = n;
        l.m.visible = n > 0;
        if (n) l.rows.needsUpdate = true;
      });
      // Nothing goes to the card for people nobody can see, or who have not stirred.
      if (moved && a + b) {
        bones.needsUpdate = true;
        moved = false;
      }
      for (const e of extra) put(e, 0);
      extra = [];
      under.instanceCount = c;
      patches.visible = c > 0;
      if (c) spot.needsUpdate = size.needsUpdate = true;
    },
    dispose() {
      for (const l of layers) l.g.dispose();
      for (const o of [bones, dress, names, cloth, depth, under, dim]) o.dispose();
    }
  };
}
