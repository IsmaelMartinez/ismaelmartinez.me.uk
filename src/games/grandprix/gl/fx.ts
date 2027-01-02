/** Everything loose in the air or left on the road: smoke, dust, spray, sparks, rain, rubber marks and the driving line. */
import * as THREE from 'three';
import type { SkyRig } from './sky';
import type { Racer } from '../race';
import { attend } from './camera';
import { BOX, boxAt, fromLine, laneOf, laneOffset, lanePace, lanePath, PAVED, pitSide, pitWall, writtenAt } from '../pits';
import { TEAMS } from '../teams';
import { DS, groundY, PITS_END, sampleAt, waterAt, wrap, type Track, driedAt, DRYING } from '../track';
import { rubberOn } from '../trackside';
import { bares, BOX as SPARES, lands, LID, lidSide, UNDONE, workClock } from '../change';
import { kerbOf } from '../feel';
import { steps, touches } from '../ride';
import { planOf, WHEELS } from '../damage';
import { mendsAt } from '../story';
import { clamp } from '../../engine/math';

const MAX = 1700;
const MARKS = 2200;
const AID = 90;
/** Under each of them, in a low sun, another a little larger and pale. */
const QUADS = AID * 2;

type Puff = 'smoke' | 'tyre' | 'dust' | 'spray' | 'splash' | 'grass' | 'haze' | 'mire' | 'slurry' | 'launch' | 'veil' | 'ring' | 'fan' | 'steam' | 'streak' | 'boil' | 'wake' | 'wisp';
/** Wheels as the marks and the smoke want them: ahead, to the right, and half the tread. */
const AT = [[1.42, -0.86, 0.15], [1.42, 0.86, 0.15], [-1.5, -0.8, 0.21], [-1.5, 0.8, 0.21]] as const;

/** Where the pipes end on the right, by the cylinders: ahead, up and out (`pipes` in car.py, and the ends of the flames a little beyond). */
export const PIPES: Record<number, readonly (readonly [number, number, number])[]> = { 8: [[-1.85, 0.398, 0.284]], 10: [[-1.89, 0.376, 0.284]], 12: [[-1.88, 0.406, 0.284], [-1.88, 0.342, 0.296]] };
/** A flame out of one of the pipes on that side. */
function spit(fx: Pick<Fx, 'flame'>, c: Racer, cos: number, sin: number, side: number, vx: number, vz: number, blue: boolean): void {
  const ends = PIPES[TEAMS[c.entry.team].engine];
  const [x, y, z] = ends[Math.floor(Math.random() * ends.length)];
  fx.flame(c.x + cos * x - sin * z * side, c.y + y, c.z + sin * x + cos * z * side, vx, vz, blue);
}

/**
 * Whether the pits lie in the shade `u` metres from the line, with the sun that way: of their own building, or of the stand
 * across the road. What is thrown up there must not be lit as if it hung in the sun.
 */
export function shaded(t: Track, sun: { x: number; y: number; z: number }, u: number): boolean {
  const i = wrap(Math.round(u / DS), t.n);
  const side = pitSide(t);
  const over = (t.tx[i] * sun.z - t.tz[i] * sun.x) * side;
  const climb = sun.y / Math.max(1e-3, Math.abs(over));
  // The edge of the building's roof, and that of the stand's: how far off and how high.
  if (over > 0) return (PAVED - 1 - BOX) * climb < 7.3;
  return (BOX + pitWall(t, u) + (side < 0 ? t.wallR : t.wallL)[i] + 3.6) * climb < 15.2;
}

/** How black a mark each kind of getaway leaves, so many metres from the box: a slow one none, a perfect one a short clean pair, a wild one twice as long that lets go once on its way. */
export function rubberAt(start: Racer['start'], gone: number): number {
  if (gone < -0.5) return 0;
  if (start === 'slow') return 0;
  if (start === 'perfect') return clamp((7 - gone) / 3, 0, 1);
  return clamp((13 - gone) / 5, 0, 1) * (gone > 5.2 && gone < 6.4 ? 0 : 1);
}

export interface Fx {
  group: THREE.Group;
  spark(x: number, y: number, z: number, vx: number, vz: number, count: number): void;
  puff(x: number, y: number, z: number, kind: Puff, vx: number, vz: number, size: number): void;
  /** Something solid thrown up by a tyre. */
  chip(x: number, y: number, z: number, kind: 'stone' | 'blade' | 'soil' | 'drop', vx: number, vz: number): void;
  /** A lick of fire out of an exhaust. */
  flame(x: number, y: number, z: number, vx: number, vz: number, blue?: boolean): void;
  /** Coloured smoke let off among the people in a stand, a few seconds of it from one place: `drift` is the way it goes. */
  flare(p: readonly number[], drift: readonly number[], colour: readonly number[], dt: number): void;
  /** Per frame: emits for the cars, then moves everything. `seated` is the view from the cockpit, which nothing outside gets into. */
  update(cars: Racer[], player: number, dt: number, camera: THREE.PerspectiveCamera, aid: boolean, seated?: boolean, there?: (k: number) => boolean, dried?: number): void;
  clear(): void;
  dispose(): void;
}

export function createFx(t: Track, sky: SkyRig, density: number): Fx {
  const group = new THREE.Group();
  const wet = Boolean(t.def.wet);
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const vel = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aPos', pos);
  geo.setAttribute('aCol', col);
  geo.setAttribute('aVel', vel);
  const light = sky.horizon.clone().multiplyScalar(0.75).add(sky.sunColor.clone().multiplyScalar(sky.mood.power * 0.075));
  const air = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { light: { value: light }, wrap: { value: 0.4 } }, defines: { HOT: 'false' },
    // aPos: place and size. aVel: velocity, and 1 for a spark, 2 for a stone or a clod, 3 for a flame. The first two are stretched along their flight.
    vertexShader: /* glsl */ `
      attribute vec4 aPos; attribute vec4 aCol; attribute vec4 aVel; uniform float wrap; varying vec2 vQ; varying vec4 vC; varying float vS; varying float vR; varying float vUp; varying float vLow;
      void main() {
        // What lies on the ground says so by how far down its number is, and is wide and low.
        bool lies = aVel.w < -7000.0;
        bool lit = aVel.w > 0.5 && (aVel.w < 1.5 || aVel.w > 2.5);
        if (lit != HOT) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec4 c = viewMatrix * vec4(aPos.xyz, 1.0);
        vec2 q = position.xy; vQ = q * 2.0; vC = aCol; vS = aVel.w; vR = fract(aPos.w * 13.7 + aCol.r * 7.0);
        if (aVel.w > 0.5) {
          vec2 dir = (viewMatrix * vec4(aVel.xyz, 0.0)).xy; float l = length(dir);
          dir = l > 0.01 ? dir / l : vec2(1.0, 0.0);
          c.xy += dir * q.x * (aPos.w + l * (aVel.w > 2.5 ? 0.0 : aVel.w > 1.5 ? 0.003 : 0.022)) + vec2(-dir.y, dir.x) * q.y * aPos.w;
        } else if (lies) c.xy += q * aPos.w * vec2(1.7, 0.62);
        else {
          // Drawn out along its way while it is young and quick, and as much thinner for it.
          vec2 dir = (viewMatrix * vec4(aVel.xyz, 0.0)).xy; float l = length(dir);
          dir = l > 0.01 ? dir / l : vec2(1.0, 0.0);
          float far = 1.0 + min(0.9, 0.035 * l / aPos.w);
          c.xy += (dir * q.x * far + vec2(-dir.y, dir.x) * q.y / far) * aPos.w;
        }
        // Smoke carries the height of its ground, and thins out before it would be cut by it.
        vUp = aPos.y + (vec4(c.xyz - (viewMatrix * vec4(aPos.xyz, 1.0)).xyz, 0.0) * viewMatrix).y - (aVel.w + (lies ? 9000.0 : 5000.0));
        vLow = lies ? 0.09 : 0.55;
        gl_Position = projectionMatrix * c;
        // A puff has depth: judged a little nearer than its card, it wraps a tyre instead of being sliced by it.
        if (aVel.w < 0.5 || aVel.w > 3.5) {
          vec4 front = projectionMatrix * vec4(c.xy, min(c.z + aPos.w * (lies ? 0.5 : 1.0) * wrap, -0.2), 1.0); gl_Position.z = front.z / front.w * gl_Position.w;
          // One about to pass through the lens would be a flat fog over everything: it thins out first.
          vC.a *= smoothstep(0.8, 2.5, -c.z);
          // And one that can no longer be seen is not painted either: those nearest the lens cover the most of the picture.
          if (vC.a < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 light; varying vec2 vQ; varying vec4 vC; varying float vS; varying float vR; varying float vUp; varying float vLow;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main() {
        float r = length(vQ);
        if (vS > 1.5 && vS < 2.5) { if (abs(vQ.x) * (0.8 + vR) + abs(vQ.y) * (1.6 - vR) > 1.0) discard; gl_FragColor = vec4(vC.rgb * light, 1.0) * vC.a; return; }
        // One lick of flame runs into the next; a spark covers what is behind it.
        if (vS > 0.5) { float a = (1.0 - smoothstep(vS > 2.5 ? 0.0 : 0.2, 1.0, r)); gl_FragColor = vS > 2.5 ? vec4(vC.rgb * a * 0.6, a * 0.55) : vec4(vC.rgb * a, min(1.0, a * 8.0)); return; }
        float puff = n(vQ * 1.7 + vR * 50.0) * 0.6 + n(vQ * 4.1 + vR * 90.0) * 0.4;
        float a = (1.0 - smoothstep(0.15, 1.0, r + (puff - 0.5) * 0.7)) * vC.a * smoothstep(-0.02, vLow, vUp);
        gl_FragColor = vec4(vC.rgb * light * (0.85 + 0.35 * vQ.y) * a, a);
      }`
  });
  const cloud = new THREE.Mesh(geo, air);
  cloud.frustumCulled = false;
  cloud.renderOrder = 6;
  group.add(cloud);
  // Sparks and flames fly with the cars: marked as the player's own car is, or the blur of the road behind drags each one out into a slab.
  const glow = air.clone();
  glow.defines = { HOT: 'true' };
  glow.uniforms = air.uniforms;
  glow.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  const embers = new THREE.Mesh(geo, glow);
  embers.frustumCulled = false;
  embers.renderOrder = 6;
  embers.visible = false;
  group.add(embers);

  const life = new Float32Array(MAX);
  const age = new Float32Array(MAX);
  const kinds = new Uint8Array(MAX);
  const base = new Float32Array(MAX);
  /** Just lit: the car has already come this far, and a flame moved on with it at once would burn in front of its own exhaust. */
  const lit = new Uint8Array(MAX);
  let head = 0;
  /** What of the light above reaches whoever throws something up now. In the pits' own shade that is the sky's, and what the sun on everything else sends in. */
  const OPEN = [1, 1, 1];
  let shade = OPEN;
  const within = new THREE.Color().copy(sky.horizon).multiplyScalar(0.75).add(sky.sunColor.clone().multiplyScalar(sky.mood.power * 0.011));
  const grey = (within.r + within.g + within.b) / 3;
  // Under a sky that is bright all the way down no more than so much of it gets in there, or the smoke outshines white paint.
  const least = Math.min(1, 0.46 / (grey * sky.mood.exposure));
  const DIM = (['r', 'g', 'b'] as const).map(q => ((within[q] * 0.55 + grey * 0.45) * least) / light[q]);
  /** By rank, whether a box stands in it. */
  const dim = Array.from({ length: 9 }, (_, rank) => shaded(t, sky.sun, boxAt(rank)));
  const lightOn = (c: Racer): number[] => {
    if (!c.pit) return OPEN;
    const u = fromLine(t, c.place.s);
    return u > -120 && u < PITS_END && dim[clamp(Math.round((boxAt(1) - u) / 25) + 1, 0, 8)] ? DIM : OPEN;
  };
  /** On the slip roads every car is wide of the circuit, and there is no dust there. */
  const swept = (c: Racer): boolean => {
    const u = fromLine(t, c.place.s);
    return c.place.d * pitSide(t) > 0 && u > L0.off - 20 && u < L0.on + 30;
  };
  const L0 = laneOf(t);
  const emit = (x: number, y: number, z: number, size: number, red: number, green: number, blue: number, thick: number, vx: number, vy: number, vz: number, spark: 0 | 1 | 2 | 3, last: number, kind: number): void => {
    const k = head;
    const lies = kind === 4 || kind === 5;
    head = (head + 1) % MAX;
    const o = k * 4;
    const p = pos.array;
    p[o] = x;
    p[o + 1] = y;
    p[o + 2] = z;
    p[o + 3] = size;
    const [c, v] = [col.array, vel.array];
    c[o] = spark ? red : red * shade[0];
    c[o + 1] = spark ? green : green * shade[1];
    c[o + 2] = spark ? blue : blue * shade[2];
    c[o + 3] = thick;
    v[o] = vx;
    v[o + 1] = vy;
    v[o + 2] = vz;
    v[o + 3] = spark || (lies ? y - 0.05 - 9000 : y - 0.16 - 5000);
    life[k] = last;
    age[k] = 0;
    kinds[k] = kind;
    base[k] = thick;
    lit[k] = spark === 1 || spark === 3 ? 1 : 0;
  };

  // Rubber laid on the road, a ring of quads.
  const markPos = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const markCol = new THREE.BufferAttribute(new Float32Array(MARKS * 16), 4).setUsage(THREE.DynamicDrawUsage);
  const markGeo = new THREE.BufferGeometry();
  markGeo.setAttribute('position', markPos);
  markGeo.setAttribute('color', markCol);
  markGeo.setIndex(Array.from({ length: MARKS }, (_, k) => [k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3]).flat());
  // Rubber goes down in threads: dense in the middle of the tread, broken and feathered at its edges.
  const tread = document.createElement('canvas');
  tread.width = 64;
  tread.height = 256;
  const pen = tread.getContext('2d')!;
  const dots = pen.createImageData(64, 256);
  const thread = Array.from({ length: 64 }, () => 0.55 + 0.45 * Math.random());
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const e = Math.min(x, 63 - x) / 32;
    const a = Math.min(1, e * 3.4) * thread[x] * (0.72 + 0.28 * Math.random()) * (0.85 + 0.15 * Math.sin(y * 0.0491 + x));
    dots.data.set([255, 255, 255, a * 255], (y * 64 + x) * 4);
  }
  pen.putImageData(dots, 0, 0);
  const treadMap = new THREE.CanvasTexture(tread);
  treadMap.wrapT = THREE.RepeatWrapping;
  treadMap.anisotropy = 8;
  const markUv = new THREE.BufferAttribute(new Float32Array(MARKS * 8), 2).setUsage(THREE.DynamicDrawUsage);
  markGeo.setAttribute('uv', markUv);
  const markMat = new THREE.MeshBasicMaterial({ map: treadMap, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, forceSinglePass: true });
  const marks = new THREE.Mesh(markGeo, markMat);
  marks.frustumCulled = false;
  group.add(marks);
  let mark = 0;
  // A mark is a few bytes in a quarter of a megabyte, so only it is sent, once the whole lot has been.
  let whole = true;
  markPos.onUpload(() => {
    whole = false;
  });
  const trail: (number[] | null)[] = [null, null, null, null];
  const lay = (wheel: number, x: number, y: number, z: number, a: number, strength: number, colour: number[], broad = 1): void => {
    const w = AT[wheel][2] * broad;
    const here = [x - Math.sin(a) * w, y + 0.016, z + Math.cos(a) * w, x + Math.sin(a) * w, y + 0.016, z - Math.cos(a) * w, strength];
    const was = trail[wheel];
    if (was && Math.hypot(was[0] - here[0], was[2] - here[2]) < 0.35) return;
    if (was && Math.hypot(was[0] - here[0], was[2] - here[2]) < 5) {
      markPos.array.set([...was.slice(0, 6), here[3], here[4], here[5], here[0], here[1], here[2]], mark * 12);
      const [v0, v1] = [0, Math.hypot(was[0] - here[0], was[2] - here[2]) / 1.6];
      markUv.array.set([0, v0, 1, v0, 1, v1, 0, v1], mark * 8);
      for (let q = 0; q < 4; q++) markCol.array.set([...colour, (q < 2 ? was[6] : strength) * 0.62], mark * 16 + q * 4);
      if (!whole) for (const a of [markPos, markUv, markCol]) a.addUpdateRange(mark * 4 * a.itemSize, 4 * a.itemSize);
      mark = (mark + 1) % MARKS;
      markPos.needsUpdate = markCol.needsUpdate = markUv.needsUpdate = true;
    }
    trail[wheel] = here;
  };

  // The driving line: chevrons that go from green to red as the car arrives too fast.
  const aidGeo = new THREE.BufferGeometry();
  const aidPos = new THREE.BufferAttribute(new Float32Array(QUADS * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const aidCol = new THREE.BufferAttribute(new Float32Array(QUADS * 16), 4).setUsage(THREE.DynamicDrawUsage);
  aidGeo.setAttribute('position', aidPos);
  aidGeo.setAttribute('color', aidCol);
  aidGeo.setIndex(Array.from({ length: QUADS }, (_, k) => [k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3]).flat());
  const aidMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, forceSinglePass: true, blending: THREE.AdditiveBlending });
  // Into the pits and out of them it is paint and not light: what only adds to a road white with a low sun cannot be seen on it. Dark at its edges, it stands out from a
  // black road and from a bright one alike.
  // The left half is the arrow with its dark edge, and the right half the pale one under it.
  const rim = document.createElement('canvas');
  rim.width = 256;
  rim.height = 256;
  const ink = rim.getContext('2d')!;
  const arrow = (x: number, inset: number, fill: string): void => {
    const [l, r, top, foot, mid] = [x + 4 + inset, x + 124 - inset, 4 + inset * 1.6, 252 - inset * 1.6, x + 64];
    ink.fillStyle = fill;
    ink.beginPath();
    for (const [px, py] of [[l, top + 78], [mid, top], [r, top + 78], [r, foot], [mid, foot - 78], [l, foot]]) ink.lineTo(px, py);
    ink.fill();
  };
  arrow(0, 0, '#0a1220');
  arrow(0, 11, '#fff');
  arrow(128, 0, '#fff');
  const rimMap = new THREE.CanvasTexture(rim);
  rimMap.anisotropy = 8;
  const glare = t.def.sky === 'gold' && !t.def.wet;
  const pitMat = new THREE.MeshBasicMaterial({ map: rimMap, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, forceSinglePass: true });
  aidGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(Array.from({ length: QUADS }, (_, k) => (k < AID ? [0.5, 0, 1, 0, 1, 1, 0.5, 1] : [0, 0, 0.5, 0, 0.5, 1, 0, 1])).flat()), 2));
  const aidMesh = new THREE.Mesh(aidGeo, aidMat);
  aidMesh.frustumCulled = false;
  aidMesh.renderOrder = 2;
  group.add(aidMesh);

  // Rain: streaks in a box that travels with the camera.
  let rain: THREE.Mesh | null = null;
  const rainU = { time: { value: 0 }, eye: { value: new THREE.Vector3() }, wind: { value: new THREE.Vector3() }, light: { value: light } };
  if (wet) {
    const count = Math.round(3800 * density);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    const seed = new Float32Array(count * 3);
    for (let k = 0; k < seed.length; k++) seed[k] = Math.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 3));
    g.instanceCount = count;
    rain = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: rainU, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed; uniform float time; uniform vec3 eye; uniform vec3 wind; varying float vA; varying vec2 vQ;
        void main() {
          vec3 box = vec3(34.0, 15.0, 34.0);
          vec3 p = aSeed * box; p.y -= time * (15.0 + 4.0 * aSeed.x); p.x += time * 2.0;
          p = mod(p - eye, box) - box * 0.5 + eye; p.y += 4.0;
          vec3 fall = vec3(2.0, -16.0, 0.0) - wind;
          vec4 a = viewMatrix * vec4(p, 1.0); vec4 b = viewMatrix * vec4(p + fall * 0.022, 1.0);
          vec4 c = mix(a, b, position.y + 0.5);
          vec2 dir = normalize(b.xy - a.xy + 1e-5);
          c.xy += vec2(-dir.y, dir.x) * position.x * 0.011;
          vA = (1.0 - smoothstep(5.0, 17.0, length(a.xyz))) * smoothstep(0.6, 2.0, -a.z); vQ = position.xy;
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: 'uniform vec3 light; varying float vA; varying vec2 vQ; void main(){ float a = vA * 0.36 * (1.0 - smoothstep(0.1, 0.5,abs(vQ.y))); gl_FragColor = vec4(light * 1.25 * a, a * 0.6); }'
    }));
    rain.frustumCulled = false;
    rain.renderOrder = 8;
    group.add(rain);
  }

  const COLOUR = { smoke: [0.6, 0.6, 0.63, 0.3], tyre: [0.86, 0.87, 0.9, 0.36], dust: [0.86, 0.72, 0.52, 0.5], grass: [0.5, 0.42, 0.27, 0.34], haze: [0.5, 0.46, 0.4, 0.06], spray: [0.86, 0.9, 0.95, 0.17], wake: [0.92, 0.96, 1.01, 0.42], splash: [0.95, 1, 1.05, 0.4], mire: [0.36, 0.30, 0.22, 0.42], slurry: [0.55, 0.49, 0.4, 0.36], launch: [0.9, 0.9, 0.93, 0.27], veil: [0.92, 0.93, 0.96, 0.05], wisp: [0.5, 0.5, 0.53, 0.17], streak: [0.9, 0.9, 0.93, 0.34], boil: [0.88, 0.88, 0.91, 0.2], ring: [1.05, 1, 0.9, 0.24], fan: [1.05, 1.1, 1.15, 0.5], steam: [0.82, 0.84, 0.88, 0.16] };
  /** With fewer of them to go round, each is bigger and thicker. */
  const few = density < 0.8;
  const CHIP = { stone: [0.52, 0.45, 0.34], blade: [0.13, 0.2, 0.05], soil: [0.12, 0.085, 0.05], drop: [0.95, 1, 1.06] };
  const seen: { throttle: number; gear: number; flat: number; worked: number; pushed: number }[] = [];
  /** How much each kind of getaway throws up. A slow one turns no wheel, so there is next to nothing. */
  const LAUNCH = { perfect: 0.8, slow: 0.16, wild: 1.3 };
  /** Seconds in this frame, and how much of what is thrown up is drawn for the car in hand. */
  let step = 0;
  let share = 1;
  const chance = (perSecond: number): boolean => Math.random() < perSecond * step * density;
  /** As many this frame as the rate asks for, each put somewhere (`back`, in seconds) along the way the car has come since the last. */
  const count = (perSecond: number): number => Math.floor(perSecond * step * density * share + Math.random());
  const back = (): number => Math.random() * step;
  /** One spark of the plank's: torn off along the road, and hardly off it. */
  const grind = (x: number, y: number, z: number, vx: number, vz: number): void => {
    const hot = 6 + Math.random() * 14;
    const f = 0.45 + Math.random() * 0.4;
    floor = y - 0.02;
    emit(x, y, z, 0.008 + Math.random() ** 3 * 0.015, hot, hot * (0.4 + Math.random() * 0.25), hot * 0.1, 1, vx * f - vz * (Math.random() - 0.5) * 0.05, 0.3 + Math.random() ** 2 * 2.1, vz * f + vx * (Math.random() - 0.5) * 0.05, 1, 0.14 + Math.random() * 0.3, 0);
  };
  const loosened = (c: Racer, w: number): boolean => c.under[w] === 'grass' || c.under[w] === 'gravel';

  /** An end of the car comes down between `before` and `e` on the crew's clock. By itself, since what it needs would otherwise be kept aside for every car in every frame. */
  const landed = (c: Racer, before: number, e: number, cos: number, sin: number): void => {
    lands(planOf(c.health), c.pit!.total - c.pit!.late).forEach((at, end) => {
      if (before >= at || e < at) return;
      // A flat ring round each foot of a tyre, thrown out and gone: a cloud there would be smoke, and nothing burns. In the wet it is drops that jump.
      const n = few ? 7 : 14;
      for (const [ax, az] of AT.slice(end * 2, end * 2 + 2)) for (let q = 0; q < n; q++) {
        const way = ((q + Math.random() * 0.6) / n) * Math.PI * 2;
        const [ex, ez] = [Math.cos(way), Math.sin(way)];
        const v = 1.9 + Math.random() * 1.3;
        const [px, pz] = [c.x + cos * ax - sin * az + ex * 0.26, c.z + sin * ax + cos * az + ez * 0.26];
        if (!wet) fx.puff(px, c.y + 0.05, pz, 'ring', ex * v, ez * v, 0.25);
        else {
          fx.puff(px, c.y + 0.05, pz, 'ring', ex * v * 0.7, ez * v * 0.7, 0.18);
          for (let d = few ? 2 : 5; d > 0; d--) fx.chip(px, c.y + 0.06, pz, 'drop', ex * (0.7 + Math.random() * 1.3), ez * (0.7 + Math.random() * 1.3));
        }
      }
    });
  };

  /** Which way in the places of the arrows were worked out for: they lie still on the road, so only the one that comes into sight is new. */
  let laidFor = -1;
  let laidBy: ArrayLike<number> | null = null;
  let laidTo = 0;
  /** How many have been put down since the circuit was built: each has its own place in the lists, whatever the lap does. */
  let laidIn = 0;
  const into = new Uint8Array(AID);
  const told = new Float32Array(AID);
  const limits = new Float32Array(AID);
  const aim = { seated: false, long: 2.3, half: 0.3 };
  const [HOT, WARM, GO] = [[1.7, 0.1, 0.04], [1.3, 0.85, 0.05], [0.06, 0.9, 0.3]];
  // In a low sun less green, or it turns to lilac; in the rain more light, or it is a dark thing on a dark road.
  const blue = glare ? [0, 0.22, 0.85] : wet ? [0.05, 0.5, 1.5] : [0.02, 0.3, 1.15];
  /** How much of the pale edge under each is seen: a dark one does nothing on a road as bright as a low sun makes it, nor on one black with rain. */
  const pales = glare ? 1 : wet ? 0.6 : 0;
  /** Puts arrow `e` (so many times four metres from the start of the lap) on the road, and works out how fast a car may be there. */
  const point = (e: number, k: number, c: Racer, guide: boolean): void => {
    const s = wrap(e * 2, t.n) * DS;
    const u = fromLine(t, s);
    const box = boxAt(TEAMS[c.entry.team].rank);
    const out = c.pit?.phase === 'out';
    // Within reach of the pits the arrows leave the road for them, as far as the crew; and from the crew back out.
    const pits = guide && u > L0.off - 170 && u < L0.on && (out || u < box);
    const lane = (ds: number): number => {
      const [v, line] = [u + ds, sampleAt(t, t.line, s + ds)];
      if (!pits) return line;
      if (v < L0.off) return line + (pitSide(t) * lanePath(t, v) - line) * clamp((v - L0.off + 160) / 145, 0, 1) ** 2;
      return c.boxing || out ? laneOffset(t, v, box) : pitSide(t) * lanePath(t, v);
    };
    // Each points the way the lane goes there and not the way the circuit does.
    const long = pits ? aim.long : 2.3;
    const [foot, tip] = [lane(0), lane(long)];
    // Turned that way and not pushed over, or it is a broken arrow.
    const slant = (tip - foot) / long;
    const square = 1 / Math.sqrt(1 + slant * slant);
    const i = Math.round(s / DS) % t.n;
    // Drawn out where the road is a few pixels high, and from the seat, with the eye a metre off it, long ones far apart: short ones are a smear.
    const gap = pits && aim.seated && Math.round(u / 4) % 3 ? 0 : 1;
    for (let under = 0; under < 2; under++) {
      const rim = under && pales ? 0.09 : 0;
      for (let q = 0; q < 4; q++) {
        const wide = gap * ((pits ? aim.half : 0.3) + rim) * square * (q === 1 || q === 2 ? 1 : -1);
        const ds = gap * (q > 1 ? long + rim : -rim) - wide * slant;
        const d = (q > 1 ? tip : foot) + wide;
        const o = ((under ? k : AID + k) * 4 + q) * 3;
        aidPos.array[o] = sampleAt(t, t.x, s + ds) - t.tz[i] * d;
        aidPos.array[o + 1] = sampleAt(t, t.y, s + ds) - d * t.bank[i] + 0.03;
        aidPos.array[o + 2] = sampleAt(t, t.z, s + ds) + t.tx[i] * d;
      }
    }
    into[k] = Number(pits);
    // What is painted on the way in is there to be read.
    told[k] = pits ? (writtenAt(t, u) ? 0.12 : 1) : 0;
    limits[k] = pits ? Math.min(c.profile[i], lanePace(t, u), out ? 99 : Math.sqrt(2 * 13 * Math.max(0, box - u)) + 1) : c.profile[i];
  };

  const fx: Fx = {
    group,
    flare([x, y, z], [wx, wz], [r, g, b], dt) {
      // Few large puffs that grow as they go up and along.
      if (Math.random() < dt * (few ? 1.6 : 2.6)) {
        // Most stands have a roof, and smoke in full sun under one is a lamp: no more light than gets in there. Drawn out along the rows, or it is a ball.
        const k = 0.55 + Math.random() * 0.3;
        const on = 1.6 + Math.random() * 2.2;
        shade = OPEN;
        emit(x, y, z, 0.7, r * k, g * k, b * k, few ? 0.72 : 0.6, wx * on, 0.5 + Math.random() * 0.9, wz * on, 0, 3.4 + Math.random() * 1.6, 7);
      }
    },
    chip(x, y, z, kind, vx, vz) {
      const k = 0.6 + Math.random() * 0.7;
      const [r, g, b] = CHIP[kind];
      if (kind === 'drop') {
        emit(x, y, z, 0.016 + Math.random() * 0.016, r * k, g * k, b * k, 0.8, vx, 1.3 + Math.random() * 1.1, vz, 2, 0.24 + Math.random() * 0.14, 0);
        return;
      }
      emit(x, y, z, kind === 'blade' ? 0.012 + Math.random() * 0.016 : 0.009 + Math.random() ** 4 * 0.022, r * k, g * k, b * k, 1, vx + (Math.random() - 0.5) * 4, 1 + Math.random() * 4.4, vz + (Math.random() - 0.5) * 4, 2, 0.45 + Math.random() * 0.75, 0);
    },
    flame(x, y, z, vx, vz, blue = false) {
      const n = Math.hypot(vx, vz) || 1;
      for (let k = 0; k < 7; k++) {
        const f = k / 7;
        const hot = 9 * (1 - f) + 1.5;
        // The boost burns lean: white at the pipe and blue behind it, and longer than what is only spat out.
        const long = blue ? 0.6 + Math.random() * 0.5 : 0.42;
        const [r, g, b] = blue ? [hot * 0.34 * (1 - f), hot * (0.62 - 0.3 * f), hot * 1.15] : [hot, hot * (0.42 - 0.2 * f), hot * (0.16 - 0.12 * f)];
        emit(x - (vx / n) * f * long, y + f * 0.03, z - (vz / n) * f * long, 0.13 * (1 - f * 0.5) + Math.random() * 0.05, r, g, b, 1, vx * 0.93, 0.2, vz * 0.93, 3, 0.045 + Math.random() * 0.06, 0);
      }
    },
    spark(x, y, z, vx, vz, count) {
      for (let k = 0; k < count; k++) {
        const hot = 4 + Math.random() * 14;
        emit(x + (Math.random() - 0.5) * 0.7, y, z + (Math.random() - 0.5) * 0.7, 0.018 + Math.random() * 0.02, hot, hot * (0.36 + Math.random() * 0.2), hot * 0.08, 1,
          vx * (0.35 + Math.random() * 0.5) + (Math.random() - 0.5) * 7, 0.6 + Math.random() * 4.6, vz * (0.35 + Math.random() * 0.5) + (Math.random() - 0.5) * 7, 1, 0.25 + Math.random() * 0.6, 0);
      }
    },
    puff(x, y, z, kind, vx, vz, size) {
      const water = kind === 'spray' || kind === 'wake' || kind === 'splash' || kind === 'mire' || kind === 'slurry';
      const [r, g, b, a] = COLOUR[kind];
      // No two puffs quite the same shade.
      const k = 0.88 + Math.random() * 0.24;
      if (kind === 'fan') {
        // Thrown and not hung: up and back off the tread in a sheet that comes down again.
        emit(x, y, z, few ? size * 1.4 : size, r * k, g * k, b * k, few ? a * 1.3 : a, vx + (Math.random() - 0.5) * 0.8, 1.1 + Math.random() * 2.1, vz + (Math.random() - 0.5) * 0.8, 0, 0.42 + Math.random() * 0.3, 6);
        return;
      }
      const lies = kind === 'launch' || kind === 'veil' || kind === 'ring' || kind === 'streak' || kind === 'wisp';
      if (lies) {
        const stray = kind === 'ring' || kind === 'streak' || kind === 'wisp' ? 0.3 : 0.7;
        emit(x, y, z, few ? size * 1.35 : size, r * k, g * k, b * k, few ? a * 1.25 : a, vx + (Math.random() - 0.5) * stray, 0, vz + (Math.random() - 0.5) * stray, 0,
          kind === 'launch' ? 0.55 + Math.random() * 0.6 : kind === 'wisp' ? 0.25 + Math.random() * 0.25 : kind === 'streak' ? 0.22 + Math.random() * 0.2 : kind === 'veil' ? 1.5 + Math.random() * 0.7 : 0.42 + Math.random() * 0.2, kind === 'ring' ? 5 : 4);
        return;
      }
      if (kind === 'boil') {
        emit(x, y, z, few ? size * 1.3 : size, r * k, g * k, b * k, few ? a * 1.2 : a, vx + (Math.random() - 0.5) * 1.6, 1.1 + Math.random() * 1.3, vz + (Math.random() - 0.5) * 1.6, 0, 1.1 + Math.random() * 0.8, 3);
        return;
      }
      const thin = few && kind === 'wake';
      emit(x, y, z, thin ? size * 1.2 : size, r * k, g * k, b * k, thin ? a * 1.45 : a, vx + (Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 1.4, vz + (Math.random() - 0.5) * 2.4, 0,
        kind === 'wake' ? 0.85 + Math.random() * 0.4 : water ? 0.75 + Math.random() * 0.5 : kind === 'dust' ? 1.3 + Math.random() * 1.6 : kind === 'tyre' ? 0.9 + Math.random() * 1.1 : 0.7 + Math.random() * 0.9, water ? 2 : kind === 'dust' || kind === 'tyre' ? 3 : 1);
    },
    update(cars, player, dt, camera, aid, seated = false, there = () => true, dried = 0) {
      air.uniforms.wrap.value = seated ? 0 : 0.4;
      const eye = camera.position;
      const me = cars[player];
      attend(camera, cars, me);
      step = dt;
      floor = cars[player].y + 0.01;
      for (let k = 0; k < cars.length; k++) {
        const c = cars[k];
        shade = lightOn(c);
        const dist = Math.hypot(c.x - eye.x, c.z - eye.z);
        if (dist > 150 || !there(k)) continue;
        const cos = Math.cos(c.a);
        const sin = Math.sin(c.a);
        // Where it is going, which in a slide is not where it is pointing.
        const wx = cos * c.vx - sin * c.vy;
        const wz = sin * c.vx + cos * c.vy;
        const speed = Math.hypot(c.vx, c.vy);
        const way = speed > 3 ? Math.atan2(wz, wx) : c.a;
        share = dist < 60 ? 1 : 0.5;
        const mine = k === player;
        const memo = (seen[k] ??= { throttle: 0, gear: c.gear, flat: 0, worked: 0, pushed: 0 });
        const soft = loosened(c, 0) || loosened(c, 1) || loosened(c, 2) || loosened(c, 3);
        // Only the player's tyres are worked out; everybody else locks one now and then under heavy braking, and hard when they get a bend wrong.
        const hard = c.ax < -18 && c.brake > 0.5;
        if (!mine && hard && !memo.flat && Math.random() < dt * 0.5) memo.flat = 0.35 + Math.random() * 0.5;
        memo.flat = hard ? Math.max(0, memo.flat - dt) : 0;
        const front = mine ? Math.max(c.brake > 0.3 ? c.lock : 0, c.brake > 0.85 && c.ax < -26 ? 0.38 : 0) + c.scrub * 0.8 : c.wide > 0.7 ? 1 : memo.flat ? 0.5 : 0;
        // The rivals get away cleanly, all but whoever made a mess of it.
        const rear2 = mine ? Math.max(c.slide, c.spin, c.brake > 0.3 ? c.lock * 0.5 : 0) : c.start === 'slow' && c.vx < 6 && c.throttle > 0.5 ? 0.4 : 0;
        // Down off the jacks, each end in its turn: what lies on the ground is blown out from under the tyres, low, dust or water.
        if (c.pit?.phase === 'stop') {
          const e = workClock(c.pit);
          if (dist < 40) landed(c, memo.worked, e, cos, sin);
          // What was shut in under the engine's cover comes up as it is lifted off, thin and soon gone.
          if (dist < 40 && e > UNDONE + 0.2 && e < SPARES.out - 0.1 && bares(planOf(c.health))) for (let n = count(26); n > 0; n--) {
            fx.puff(c.x + cos * (SPARES.at[0] + Math.random() * 0.3 - 0.15), c.y + SPARES.at[1] + 0.05, c.z + sin * (SPARES.at[0] + Math.random() * 0.3 - 0.15), 'steam', 0, 0, 0.13);
          }
          // And out of the lid in one that stays on, as it is opened.
          const plan = planOf(c.health, pitSide(t) < 0);
          const lid = dist < 40 && lidSide(plan) * pitSide(t);
          const opens = lid ? mendsAt(c.pit, plan) + 0.1 : 0;
          if (lid && memo.worked < opens && e >= opens) for (let k = few ? 3 : 6; k > 0; k--) {
            const z = lid * (LID.at[2] + 0.03);
            fx.puff(c.x + cos * LID.at[0] - sin * z, c.y + LID.at[1] + 0.05 + 0.03 * k, c.z + sin * LID.at[0] + cos * z, 'steam', 0, 0, 0.1);
          }
          memo.worked = e;
        } else memo.worked = Infinity;
        const out = mine ? 0 : steps(t, c, k);
        for (let w = 0; w < 4; w++) {
          const ax = AT[w][0];
          const az = AT[w][1];
          if (!c.health.parts[WHEELS[w]]) continue;
          const x = c.x + cos * ax - sin * az;
          const z = c.z + sin * ax + cos * az;
          const s = Math.sign(az);
          const loose = w < 2 ? (mine || w === (k & 1) ? front : 0) : rear2;
          const off = loosened(c, w);
          const soil = c.soil[w];
          if (off) {
            if (speed < 4 || dist > 110) continue;
            const pace = clamp((speed / 30) * (1 + 0.8 * Math.max(c.slide, c.spin)), 0.3, 2);
            const gravel = c.under[w] === 'gravel';
            // A plume that hangs behind the car, and what the tyres dig out thrown up through it.
            if (!wet) for (let n = count((gravel ? 46 : 26) * pace); n > 0; n--) {
              const q = back();
              fx.puff(x - wx * q, c.y + 0.14, z - wz * q, gravel ? 'dust' : 'grass', wx * 0.22 - sin * s * 1.2, wz * 0.22 + cos * s * 1.2, 0.55 + Math.random() * 0.35);
            }
            for (let n = count((gravel ? 75 : 55) * pace); n > 0; n--) {
              const q = back();
              fx.chip(x - wx * q, c.y + 0.08, z - wz * q, gravel ? 'stone' : Math.random() < 0.7 ? 'blade' : 'soil', wx * (0.35 + Math.random() * 0.4) - sin * s * 2, wz * (0.35 + Math.random() * 0.4) + cos * s * 2);
            }
            // Wet turf comes up as muddy water.
            if (wet) {
              for (let n = count(46 * pace); n > 0; n--) {
                const q = back();
                fx.puff(x - wx * q, c.y + 0.14, z - wz * q, gravel ? 'slurry' : 'mire', wx * 0.45 - sin * s * 2.6, wz * 0.45 + cos * s * 2.6, 0.42 + Math.random() * 0.25);
              }
              for (let n = count(gravel ? 0 : 60 * pace); n > 0; n--) {
                const q = back();
                fx.chip(x - wx * q, c.y + 0.1, z - wz * q, 'soil', wx * (0.4 + Math.random() * 0.4) - sin * s * 2, wz * (0.4 + Math.random() * 0.4) + cos * s * 2);
              }
            }
          } else {
            if (wet && c.vx > (c.pit ? 5 : 12) && w > 1) {
              // On a line that has dried there is less for this wheel to throw up.
              const damp = dried ? 1 - 0.7 * driedAt(t, rubberOn(t), c.place.s, c.place.d + s * DRYING.track, dried) : 1;
              // The one or two the player is right behind trail a wall of it: thick and not many, since a phone pays for every pixel of each, and those nobody is following have less.
              const led = !mine && dist < 48 && (c.x - me.x) * Math.cos(me.a) + (c.z - me.z) * Math.sin(me.a) > 6;
              for (let n = count(42 * damp * clamp(c.vx / 60, 0.2, 1.2) * (led ? 0.95 : mine ? 1.2 : dist < 48 ? 0.9 : 0.8)); n > 0; n--) {
                // Off the back of the tread, anywhere from the road to the top of it, and still small there.
                const q = back();
                const b = 0.22 + Math.random() * 0.2;
                fx.puff(x - cos * b - wx * q, c.y + 0.12 + Math.random() * (led ? 0.5 : 0.34), z - sin * b - wz * q, led ? 'wake' : 'spray', wx * (led ? 0.5 : 0.42), wz * (led ? 0.5 : 0.42), led ? 0.85 : 0.45);
              }
              // And drops, flung up off it where they can be made out.
              if (dist < 26) for (let n = count(60 * damp * clamp(c.vx / 50, 0.2, 1)); n > 0; n--) {
                const q = back();
                fx.chip(x - cos * 0.28 - wx * q, c.y + 0.2 + Math.random() * 0.4, z - sin * 0.28 - wz * q, 'drop', wx * (0.5 + Math.random() * 0.3) - sin * (Math.random() - 0.5) * 3, wz * (0.5 + Math.random() * 0.3) + cos * (Math.random() - 0.5) * 3);
              }
              // Through a puddle it goes up in a sheet to either side.
              if (waterAt(t, c.place.s, c.place.d, driedAt(t, rubberOn(t), c.place.s, c.place.d, dried)) > 0.3 && c.vx > 25 && chance(130)) fx.puff(x - sin * s * 0.5, c.y + 0.3, z + cos * s * 0.5, 'splash', wx * 0.55 - sin * s * 6, wz * 0.55 + cos * s * 6, 0.55);
            }
            // A tyre sliding over a wet road shoves the water aside.
            if (wet && loose > 0.25 && speed > 8) for (let n = count(55 * loose); n > 0; n--) {
              const q = back();
              fx.puff(x - wx * q, c.y + 0.12, z - wz * q, 'spray', wx * 0.5 - sin * s * 2.4, wz * 0.5 + cos * s * 2.4, 0.4);
            }
            // Rubber smoke starts at the contact patch and rolls up round the back of the tyre.
            // Nobody spins a wheel in their box before they are let go. There it is torn off the tyre along the ground and stays low and behind
            // it, or it would hide the crew; a rival's is less of it, so that its own crew can be seen.
            const away = c.pit?.phase === 'out';
            if (c.pit) {
              if (away && w > 1 && loose > 0.2) {
                const much = mine ? LAUNCH[c.start] : 0.3;
                if (wet) {
                  // The same in the rain: what stood under the tyre is flung back off it in a low fan, the more the wilder it spins.
                  for (let n = count(190 * loose * much); n > 0; n--) {
                    const q = back();
                    fx.puff(x - cos * (0.22 + Math.random() * 0.2) - wx * q, c.y + 0.1 + Math.random() * 0.12, z - sin * (0.22 + Math.random() * 0.2) - wz * q, 'fan', wx * 0.35 - cos * (2 + 3.4 * loose) - sin * s * (0.3 + Math.random() * 1.2), wz * 0.35 - sin * (2 + 3.4 * loose) + cos * s * (0.3 + Math.random() * 1.2), 0.16 + loose * 0.12);
                  }
                  // Let go of altogether it stands up behind the car as a cloud of mist as high as the wing.
                  if (mine && c.start === 'wild') for (let n = count(40 * loose); n > 0; n--) {
                    const q = back();
                    fx.puff(x - cos * (0.5 + Math.random() * 0.7) - wx * q, c.y + 0.4 + Math.random() * 0.4, z - sin * (0.5 + Math.random() * 0.7) - wz * q, 'boil', -cos * 1.2 - sin * s * 0.9, -sin * 1.2 + cos * s * 0.9, 0.4 + loose * 0.3);
                  }
                  if (mine) for (let n = count(70 * much); n > 0; n--) {
                    const q = back();
                    fx.chip(x - cos * 0.3 - wx * q, c.y + 0.14, z - sin * 0.3 - wz * q, 'drop', wx * 0.3 - cos * (2 + Math.random() * 4) - sin * s * Math.random() * 1.6, wz * 0.3 - sin * (2 + Math.random() * 4) + cos * s * Math.random() * 1.6);
                  }
                } else {
                  const [kind, thrown] = !mine || c.start === 'wild' ? ['launch', 0.9] as const : c.start === 'slow' ? ['veil', 0.4] as const : ['streak', 4.5 + 3 * loose] as const;
                  for (let n = count(150 * loose * much * clamp(speed / 5, 0.8, 2)); n > 0; n--) {
                    const q = back();
                    const b = 0.02 + Math.random() * 0.22;
                    fx.puff(x - cos * b - wx * q, c.y + 0.05, z - sin * b - wz * q, kind, wx * 0.3 - cos * thrown - sin * s * 0.25, wz * 0.3 - sin * thrown + cos * s * 0.25, 0.2 + loose * 0.12);
                  }
                  // Let go of altogether it boils up round the tyres, over the wing and out to the sides, and the box is left hazy.
                  if (mine && c.start === 'wild') {
                    for (let n = count(52 * loose); n > 0; n--) {
                      const q = back();
                      fx.puff(x - cos * (0.3 + Math.random() * 0.5) - wx * q, c.y + 0.35 + Math.random() * 0.25, z - sin * (0.3 + Math.random() * 0.5) - wz * q, 'boil', -cos * 0.7 - sin * s * 1.5, -sin * 0.7 + cos * s * 1.5, 0.42 + loose * 0.3);
                    }
                    for (let n = count(11); n > 0; n--) {
                      const q = back();
                      fx.puff(x - cos * 0.5 - wx * q, c.y + 0.05, z - sin * 0.5 - wz * q, 'veil', -cos * 0.4, -sin * 0.4, 0.75);
                    }
                  }
                }
              }
            }
            // A rival whose tail steps out: a wisp from the outer tyre.
            else if (!wet && !mine && w === (out > 0 ? 2 : 3) && Math.abs(out) > 0.02 && dist < 70) for (let n = count(900 * Math.abs(out)); n > 0; n--) {
              const q = back();
              fx.puff(x - cos * 0.2 - wx * q, c.y + 0.08, z - sin * 0.2 - wz * q, 'tyre', wx * 0.2, wz * 0.2, 0.3);
            }
            // Wheelspin is no cloud: thin grey threads torn off along the road and left behind, so that the car is never lost in them. A start flung away makes more.
            else if (!wet && loose > 0.22 && w > 1 && (!mine || (c.spin >= c.slide && c.spin > c.lock * 0.5))) for (let n = count(70 * loose * (mine && c.start === 'wild' && c.botched > 0 ? 1.6 : 1)); n > 0; n--) {
              const q = back();
              fx.puff(x - cos * 0.3 - wx * q, c.y + 0.05, z - sin * 0.3 - wz * q, 'wisp', wx * 0.3 - cos * (2.5 + 2 * loose) - sin * s * 0.3, wz * 0.3 - sin * (2.5 + 2 * loose) + cos * s * 0.3, 0.14 + loose * 0.1);
            }
            else if (!wet && loose > 0.22) for (let n = count(70 * loose * clamp(speed / 18, 0.6, 1.3)); n > 0; n--) {
              const q = back();
              fx.puff(x - cos * 0.2 - wx * q, c.y + 0.1, z - sin * 0.2 - wz * q, 'tyre', wx * 0.24 - sin * s * 0.8, wz * 0.24 + cos * s * 0.8, 0.34 + loose * 0.4);
            }
            // Dirt brought back on to the road, and the dust that lies off the line.
            if (soil > 0.15 && c.vx > 8 && dist < 90) for (let n = count(26 * soil); n > 0; n--) {
              const q = back();
              fx.chip(x - wx * q, c.y + 0.1, z - wz * q, 'soil', wx * 0.55, wz * 0.55);
            }
            if (!wet && soil > 0.2 && c.vx > 8) for (let n = count(20 * soil); n > 0; n--) {
              const q = back();
              fx.puff(x - wx * q, c.y + 0.1, z - wz * q, 'grass', wx * 0.3, wz * 0.3, 0.45);
            }
            else if (!wet && w > 1 && c.vx > 30 && dist < 90 && Math.abs(c.place.d) + 0.9 > t.half - 0.7 && !swept(c)) for (let n = count(24); n > 0; n--) {
              const q = back();
              fx.puff(x - wx * q, c.y + 0.08, z - wz * q, 'haze', wx * 0.18, wz * 0.18, 0.3 + Math.random() * 0.2);
            }
          }
          if (!mine && !(memo.flat && w < 2)) continue;
          if (c.pit) {
            // How the start went is there to be looked back at: a narrow clean pair of marks, or a wide pair that wanders.
            const gone = c.pit.phase === 'out' && c.pit.total && w > 1 && !wet ? fromLine(t, c.place.s) - boxAt(TEAMS[c.entry.team].rank) - c.pit.off : -9;
            const laid = c.throttle > 0.2 ? rubberAt(c.start, gone) : 0;
            if (laid > 0.02) {
              const wild = c.start === 'wild';
              const o = wild ? 0.11 * Math.sin(gone * 1.5 + w) * clamp(gone / 2, 0, 1) : 0;
              lay(w, x - sin * o, c.y + 0.004, z + cos * o, way, laid * 1.6, [0.003, 0.003, 0.004], wild ? 1.3 : 0.75);
            } else trail[w] = null;
            continue;
          }
          const strength = off ? 0.72 + Math.random() * 0.2 : soil > 0.08 ? soil * (0.45 + 0.45 * Math.random()) : wet ? 0 : clamp((loose - 0.25) * 1.6, 0, 1);
          if (mine && strength > 0.03 && speed > 3) lay(w, x, groundY(t, c.place.s, c.place.d + az) + 0.004, z, way, strength, c.under[w] === 'gravel' ? [0.17, 0.135, 0.09] : off || soil > 0.08 ? [0.07, 0.052, 0.03] : [0.012, 0.012, 0.013]);
          else if (mine) trail[w] = null;
        }
        // Unburnt fuel goes off in the pipes when the throttle is shut, and at each change down.
        const shut = memo.throttle > 0.6 && c.throttle < 0.2 && c.rpm > 9000;
        const down = c.gear < memo.gear && c.throttle < 0.3 && c.vx > 15;
        memo.throttle = c.throttle;
        memo.gear = c.gear;
        if ((shut || down) && dist < 80 && c.health.parts.engine > 0.2) for (let s = -1; s < 2; s += 2) if (Math.random() < 0.75) spit(fx, c, cos, sin, s, wx, wz, false);
        // And the boost burns in them: a burst as it comes on, and a lick now and then while it lasts. In front it says why somebody is going by.
        const lights = c.boosting && dist < 110 && (!memo.pushed || Math.random() < dt * (memo.pushed < 0.3 ? 26 : 9));
        memo.pushed = c.boosting ? memo.pushed + dt : 0;
        if (lights) for (let s = -1; s < 2; s += 2) spit(fx, c, cos, sin, s, wx, wz, true);
        // The floor strikes a kerb here and there, and on the road it lies where that drives it down: titanium, in a sheet that goes out behind the car.
        if (dist < 100 && !wet && !soft && c.vx > 62 && kerbOf(c) && Math.random() < dt * 9) fx.spark(c.x - cos * 1.1, c.y + 0.05, c.z - sin * 1.1, wx, wz, 7);
        const low = dist < 130 && !soft ? touches(t, c) : 0;
        if (low) for (let n = count(130 + 380 * low); n > 0; n--) {
          const q = back();
          const ax = Math.random() < 0.6 ? -0.95 : 0.55;
          const az = (Math.random() < 0.5 ? -1 : 1) * (0.1 + Math.random() * 0.12);
          grind(c.x + cos * ax - sin * az - wx * q, c.y + 0.03, c.z + sin * ax + cos * az - wz * q, wx, wz);
        }
        // A sick engine smokes, and a hub without its wheel draws a line of sparks. At walking pace the smoke is a grey wisp, and it is
        // gone a second into the stop, or nothing would be seen of what is done about it.
        const sick = 1 - c.health.parts.engine;
        const slow = 1 - clamp((c.vx - 4) / 18, 0, 1);
        const left = c.pit?.phase === 'stop' ? 0.3 * clamp(1 - (c.pit.total - c.pit.left) / 1.2, 0, 1) : 1 - 0.7 * slow;
        if (sick > 0.45 && dist < 90 && chance(16 * sick * left)) fx.puff(c.x - cos * 1.7, c.y + 0.5, c.z - sin * 1.7, sick > 0.7 && slow < 0.5 ? 'dust' : 'smoke', wx * 0.5, wz * 0.5, 0.4 + sick * 0.4 * (1 - 0.6 * slow));
        if (c.vx > 6 && dist < 90) for (let w = 0; w < 4; w++) {
          if (!c.health.parts[WHEELS[w]] && Math.random() < 30 * dt) fx.spark(c.x + cos * AT[w][0] - sin * AT[w][1], c.y + 0.06, c.z + sin * AT[w][0] + cos * AT[w][1], wx, wz, 3);
        }
      }

      const were = cloud.visible;
      cloud.visible = embers.visible = false;
      for (let k = 0; k < MAX; k++) {
        if (!life[k]) continue;
        age[k] += dt;
        const o = k * 4;
        if (age[k] >= life[k]) {
          life[k] = 0;
          pos.array[o + 3] = 0;
          continue;
        }
        cloud.visible = true;
        const f = age[k] / life[k];
        const p = pos.array;
        const v = vel.array;
        if (v[o + 3] > 0.5) {
          v[o + 1] -= 9.8 * dt;
          if (p[o + 1] < groundAt(p[o + 1])) v[o + 1] = Math.abs(v[o + 1]) * 0.4;
          if (v[o + 3] !== 2) {
            embers.visible = true;
            col.array[o] *= 1 - dt * 2.2;
            col.array[o + 1] *= 1 - dt * 3.4;
          }
        } else {
          const lies = kinds[k] === 4 || kinds[k] === 5;
          if (kinds[k] === 6) v[o + 1] -= 7 * dt;
          const slow = Math.exp(-dt * (lies ? 4 : kinds[k] === 2 ? 1.6 : kinds[k] === 7 ? 0.3 : 2.4));
          v[o] *= slow;
          v[o + 1] *= slow;
          v[o + 2] *= slow;
          p[o + 3] += dt * (kinds[k] === 2 ? 3.4 : kinds[k] === 3 ? 2.9 : kinds[k] === 5 ? 1.5 : lies ? 1.1 : kinds[k] === 6 ? 1.5 : kinds[k] === 7 ? 1.9 : 2.3) * (1 - f * 0.5);
          col.array[o + 3] = base[k] * (1 - f) ** (kinds[k] === 5 ? 0.75 : 1.3) * Math.min(1, f * (lies ? 40 : kinds[k] === 2 ? 26 : 9));
        }
        if (lit[k]) {
          lit[k] = 0;
          continue;
        }
        p[o] += v[o] * dt;
        p[o + 1] = (kinds[k] === 4 || kinds[k] === 5) && v[o + 3] < 0 ? v[o + 3] + 9000.02 + p[o + 3] * 0.24 : p[o + 1] + v[o + 1] * dt;
        p[o + 2] += v[o + 2] * dt;
      }
      // Clear air costs nothing.
      if (were || cloud.visible) pos.needsUpdate = col.needsUpdate = vel.needsUpdate = true;

      // Asked for the pits: the way in is drawn on the road whether or not the driving line is.
      const guide = cars[player].boxing || cars[player].pit !== null;
      aidMesh.visible = aid || guide;
      aidMesh.material = guide ? pitMat : aidMat;
      if (aid || guide) {
        const c = cars[player];
        aim.seated = seated;
        aim.long = seated ? 7.5 : 3;
        aim.half = seated ? 0.62 : 0.42;
        const how = Number(guide) + 2 * Number(c.boxing) + 4 * Number(c.pit?.phase === 'out') + 8 * Number(seated);
        const first = Math.ceil((c.place.s + 7) / 4);
        const round = Math.floor(t.n / 2);
        // How far it has come since, a lap being so many of them.
        const fresh = how === laidFor && c.profile === laidBy ? Math.min(AID, wrap(first - laidTo, round)) : AID;
        laidFor = how;
        laidBy = c.profile;
        laidTo = first;
        laidIn += fresh;
        for (let k = AID - fresh; k < AID; k++) point(wrap(first + k, round), (laidIn + k) % AID, c, guide);
        if (fresh) aidPos.needsUpdate = true;
        for (let k = 0; k < AID; k++) {
          const e = (laidIn + k) % AID;
          // What the car would be doing there if it braked from now on, against what the bend allows.
          const need = c.vx * c.vx - 2 * 21 * Math.max(0, k * 4 + 1);
          const hot = clamp((Math.sqrt(Math.max(0, need)) - limits[e]) / 9 + 0.5, 0, 1);
          const near = c.vx > limits[e] + 2;
          const dim = clamp((k + 0.5) / 2, 0, 1) * clamp((AID - k) / 40, 0, 1) * 0.5;
          const pits = into[e] > 0;
          const rgb = hot > 0.6 && near ? HOT : pits ? blue : near ? WARM : GO;
          const strength = Math.min(1, (pits ? 1 : clamp(k / 4, 0, 1)) * dim * (pits ? told[e] : aid ? 1 : 0) * (guide ? 1.9 : 1));
          // Gone well before the blue as an arrow fades, or it is the white that is left of it.
          const pale = pits ? pales * strength ** 3 : 0;
          const [over, under] = [(AID + e) * 16, e * 16];
          for (let q = 0; q < 16; q += 4) {
            aidCol.array[over + q] = rgb[0];
            aidCol.array[over + q + 1] = rgb[1];
            aidCol.array[over + q + 2] = rgb[2];
            aidCol.array[over + q + 3] = strength;
            aidCol.array[under + q] = aidCol.array[under + q + 1] = 0.78;
            aidCol.array[under + q + 2] = 0.74;
            aidCol.array[under + q + 3] = pale;
          }
        }
        aidCol.needsUpdate = true;
      }
      if (rain) {
        const at = cars[player].place.s;
        rain.visible = !t.def.tunnel || at < t.def.tunnel[0] || at > t.def.tunnel[1];
        rainU.time.value += dt;
        rainU.eye.value.copy(eye);
        const c = cars[player];
        rainU.wind.value.set(Math.cos(c.a) * c.vx, 0, Math.sin(c.a) * c.vx);
      }
    },
    clear() {
      life.fill(0);
      pos.array.fill(0);
      markPos.array.fill(0);
      whole = true;
      for (const a of [markPos, markUv, markCol]) a.clearUpdateRanges();
      pos.needsUpdate = markPos.needsUpdate = markUv.needsUpdate = markCol.needsUpdate = true;
      trail.fill(null);
      seen.length = 0;
    },
    dispose() {
      group.traverse(o => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      treadMap.dispose();
      rimMap.dispose();
      pitMat.dispose();
      aidMat.dispose();
      quad.dispose();
    }
  };
  let floor = 0;
  const groundAt = (y: number): number => {
    // They all fly near the player, so one height a frame is enough.
    floor = y < floor - 3 || y > floor + 3 ? y - 0.2 : floor;
    return floor;
  };
  const spark = fx.spark.bind(fx);
  fx.spark = (x, y, z, vx, vz, count) => {
    floor = y - 0.02;
    spark(x, y, z, vx, vz, count);
  };
  fx.clear();
  return fx;
}
