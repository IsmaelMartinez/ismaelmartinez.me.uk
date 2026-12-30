/** The field: one modelled car dressed sixteen ways, leaning, steering and spinning its wheels. */
import * as THREE from 'three';
import type { Assets, CarPart } from './assets';
import type { Surfaces } from './materials';
import { drained, painted, sent } from './slim';
import { liveries } from './livery';
import { mirrorGlass, mirrorUv } from './mirror';
import { TEAMS } from '../teams';
import type { Entry, Racer } from '../race';
import { boneOf, createFingers, FINGERS, LAID } from './fingers';
import type { GladPose } from '../glad';
import { coverOff, cut } from './cover';
import { crumpled, hung, NOSE, STUB, TAIL, type P3, type State } from '../change';
import { groundY, locate, sampleAt, type Place, type Surface, type Track } from '../track';
import { WHEELS, wingState, type Part } from '../damage';
import { kerbOf, kerbSeen, pushAt, thump } from '../feel';
import { pitSide } from '../pits';
import { clamp } from '../../engine/math';
import { IDLE, REDLINE } from '../car';
import { REFLECTED } from './shine';

const FRONT = { x: 1.42, z: 0.86, y: 0.325 };
const REAR = { x: -1.5, z: 0.8, y: 0.335 };

/** What a surface is made of, for the patterns in `patterned`: the pattern coordinates come with the model, in metres unless said. */
const PLAIN = 0, CARBON = 1, TYRE = 2, SUEDE = 3, CLOTH = 4, GLOVE = 5, WEB = 6, PIPE = 7, PRINT = 8, CORE = 9, CAST = 10, SATIN = 11, DISC = 12;

/** Colour, roughness, metalness and make of everything that is not team paint. */
const LOOK: Record<string, [number, number, number, number, number, number]> = {
  carbon: [0.020, 0.020, 0.022, 0.34, 0, CARBON], lining: [0.020, 0.018, 0.016, 0.55, 0, CARBON], dark: [0.004, 0.004, 0.004, 0.9, 0, PLAIN], shell: [0.016, 0.016, 0.017, 0.52, 0, SATIN],
  metal: [0.42, 0.42, 0.44, 0.33, 0.9, PLAIN], alloy: [0.55, 0.55, 0.57, 0.30, 0.8, PLAIN], cast: [0.115, 0.112, 0.105, 0.55, 0.55, CAST], pipe: [0.36, 0.31, 0.27, 0.34, 0.9, PIPE],
  arm: [0.014, 0.014, 0.015, 0.30, 0, PLAIN], rubber: [0.018, 0.018, 0.018, 0.72, 0, PLAIN], nut: [0.62, 0.33, 0.03, 0.3, 0.75, PLAIN], stripe: [0.72, 0.52, 0.02, 0.45, 0, PLAIN], go: [0.01, 0.24, 0.05, 0.4, 0, PLAIN],
  pad: [0.02, 0.02, 0.023, 0.95, 0, SATIN], web: [0.012, 0.03, 0.16, 0.72, 0, WEB], lamp: [0.4, 0.004, 0.004, 0.3, 0, PLAIN], clear: [0.05, 0.055, 0.06, 0.04, 0, PLAIN], mirror: [0.8, 0.85, 0.9, 0.05, 1, PLAIN],
  tyre: [0.040, 0.039, 0.038, 0.66, 0, TYRE], rim: [0.125, 0.122, 0.118, 0.36, 0.45, PLAIN], spoke: [0.115, 0.112, 0.108, 0.40, 0.4, PLAIN], suit: [0.5, 0.03, 0.03, 0.85, 0, CLOTH],
  visor: [0.02, 0.015, 0.03, 0.06, 0.7, PLAIN], glove: [0.045, 0.045, 0.05, 0.85, 0, GLOVE], suede: [0.020, 0.019, 0.019, 0.95, 0, SUEDE], print: [0.012, 0.012, 0.013, 0.42, 0.2, PRINT], core: [0.09, 0.09, 0.09, 0.5, 0.6, CORE],
  disc: [0.05, 0.05, 0.055, 0.42, 0.35, DISC], white: [0.62, 0.62, 0.6, 0.8, 0, CLOTH], dash: [0.008, 0.008, 0.009, 0.2, 0, PLAIN]
};

/** Done with a shape that only another one was made of: its numbers go at once, and not when the collector thinks of it. */
function spent(g: THREE.BufferGeometry | null | undefined): void {
  if (!g) return;
  for (const a of [g.index, ...Object.values(g.attributes)]) if (a) drained(a.array);
  g.dispose();
}

/**
 * In a coarse shadow map a car close to throws the shadow of the tiny one, which nobody could tell from its own. That is
 * laid in the same shape after the real one, and either is drawn by where the drawing begins (`real` and `proxy`). `g` is used up; `light` is not.
 */
export function withProxy(g: THREE.BufferGeometry, light: THREE.BufferGeometry): THREE.BufferGeometry {
  const small = clustered(light, TINY);
  const both = joined([g, small]);
  const { real, lean } = g.userData as Partial<Ranges>;
  Object.assign(both.userData, { real: real ?? [0, g.index!.count], lean, proxy: [g.index!.count, small.index!.count] });
  both.setDrawRange(...(both.userData as Ranges).real);
  spent(g);
  spent(small);
  return both;
}

/** What a shape of many layers has to draw: all of it, the same corners with fewer triangles between them, and a shadow. */
export type Ranges = Record<'real' | 'lean' | 'proxy', [number, number]>;
/**
 * Lays the same shape after itself with everything closer together than `cell` run into one of its own corners: a phone's own car is five metres off and
 * a dot there is a centimetre and a half. Nothing goes to the card for it but a list of corners.
 */
export function leaned(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const { index, kept } = clusters(g, cell);
  const all = g.index!.count;
  const both = new (g.index!.array.constructor as Uint32ArrayConstructor)(all + index.length);
  both.set(g.index!.array);
  for (let k = 0; k < index.length; k++) both[all + k] = kept[index[k]];
  drained(g.index!.array);
  g.setIndex(new THREE.BufferAttribute(both, 1));
  Object.assign(g.userData, { real: [0, all], lean: [all, index.length] });
  g.setDrawRange(0, all);
  return g;
}

/** An attribute as the numbers it reads from, however it is kept. */
const laidOut = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): { array: THREE.TypedArray; step: number; from: number } =>
  a instanceof THREE.InterleavedBufferAttribute ? { array: a.data.array, step: a.data.stride, from: a.offset } : { array: a.array, step: a.itemSize, from: 0 };

type Numbers = { set(from: ArrayLike<number>, at: number): void; [k: number]: number };

/**
 * Several shapes as one. three.js has its own way of doing this, which makes a list of every corner's number one by one, and
 * a field has millions of them: here each list is made once and as long as it has to be. All of them have an index, and the
 * same attributes, kept in the same way.
 */
export function joined(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const count = list.reduce((n, g) => n + g.attributes.position.count, 0);
  const index = new (count > 65535 ? Uint32Array : Uint16Array)(list.reduce((n, g) => n + g.index!.count, 0));
  let [at, first] = [0, 0];
  for (const g of list) {
    const { array } = g.index!;
    for (let k = 0; k < array.length; k++) index[at++] = array[k] + first;
    first += g.attributes.position.count;
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  const names = Object.keys(list[0].attributes);
  for (const name of names) {
    const { itemSize, normalized } = list[0].attributes[name];
    const kind = laidOut(list[0].attributes[name]).array.constructor as Float32ArrayConstructor;
    const all = new kind(count * itemSize);
    let to = 0;
    for (const g of list) {
      const a = g.attributes[name];
      const own = a && laidOut(a);
      if (!own || a.itemSize !== itemSize || a.normalized !== normalized || own.array.constructor !== kind || Object.keys(g.attributes).length !== names.length) throw new Error(`shapes that cannot be joined: ${name}`);
      if (own.step === itemSize) (all as Numbers).set(own.array.length === a.count * itemSize ? own.array : own.array.subarray(0, a.count * itemSize), to);
      else for (let k = 0; k < a.count; k++) for (let q = 0; q < itemSize; q++) all[to + k * itemSize + q] = own.array[k * own.step + own.from + q];
      to += a.count * itemSize;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, itemSize, normalized));
  }
  return out;
}

/** Merges the parts that are not `skip`, with their colours, finishes and makes in the vertices. `soften` lets light back into the baked shade. */
export function merge(parts: CarPart[], skip: string[], tint: Record<string, THREE.Color> = {}, soften = 0): THREE.BufferGeometry | null {
  const list = parts.filter(p => !skip.includes(p.material));
  if (!list.length) return null;
  const total = list.reduce((n, p) => n + p.geometry.attributes.position.count, 0);
  const col = new Float32Array(total * 3);
  const fin = new Float32Array(total * 2);
  const make = new Float32Array(total * 3);
  let at = 0;
  // What the model has beyond what is worked out here goes across as it is, in a cover of its own and not in a copy.
  const covers = list.map(({ geometry, material }) => {
    const look = LOOK[material] ?? LOOK.carbon;
    const { uv, color: ao, ...rest } = geometry.attributes;
    const c = tint[material];
    for (let i = 0; i < geometry.attributes.position.count; i++, at++) {
      const o = ao && material !== 'mirror' ? ao.getX(i) + (1 - ao.getX(i)) * soften : 1;
      col[at * 3] = (c ? c.r : look[0]) * o;
      col[at * 3 + 1] = (c ? c.g : look[1]) * o;
      col[at * 3 + 2] = (c ? c.b : look[2]) * o;
      fin[at * 2] = look[3];
      fin[at * 2 + 1] = look[4];
      make[at * 3] = uv.getX(i);
      // The exporter turned the sheet over.
      make[at * 3 + 1] = 1 - uv.getY(i);
      make[at * 3 + 2] = look[5];
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(geometry.index);
    for (const [name, a] of Object.entries(rest)) g.setAttribute(name, a);
    return g;
  });
  const all = joined(covers);
  all.setAttribute('color', new THREE.BufferAttribute(col, 3));
  all.setAttribute('aFin', new THREE.BufferAttribute(fin, 2));
  all.setAttribute('aMake', new THREE.BufferAttribute(make, 3));
  return all;
}

/**
 * Weaves, stitches, scuffs and stains, worked out where they are seen instead of painted on a sheet: they stay sharp at
 * arm's length and fade out before they can shimmer. `spin` is how far the wheel turns while the shutter is open; `rain` cuts the tyres.
 */
function patterned<T extends THREE.Material>(m: T, print: THREE.Texture, rain: boolean, spin: { value: number } = { value: 0 }): T {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.customProgramCacheKey = () => `${key.call(m)}-made${rain ? '-rain' : ''}`;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { print: { value: print }, spin });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMake; varying vec2 vQ; centroid varying float vMake; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = aMake.xy; vMake = aMake.z; vAt = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec2 vQ; centroid varying float vMake; varying vec3 vAt; uniform sampler2D print; uniform float spin;
        float fall(float a, float b, float x) { return 1.0 - smoothstep(a, b, x); }
        float band(float x, float at, float w) { return fall(w * 0.35, w, abs(x - at)); }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float high = 0.0, finish = 1.0, fuzz = 0.0, sooty = 0.0, ember = 1.0;
        float px = max(length(dFdx(vQ)), length(dFdy(vQ))), far = max(length(dFdx(vAt)), length(dFdy(vAt)));
        int make = int(vMake + 0.5);
        if (make == ${CARBON}) {
          // Two over, two under, each tow catching the light its own way.
          vec2 c = vQ / 0.0024; vec2 id = floor(c), f = fract(c) - 0.5;
          float over = step(2.0, mod(id.x + id.y, 4.0)), seen = 1.0 - smoothstep(0.18, 0.55, px / 0.0024);
          float along = dot(normalize(vViewPosition), normalize(over > 0.5 ? dFdx(vViewPosition) + 1e-6 : dFdy(vViewPosition) + 1e-6));
          diffuseColor.rgb *= mix(1.0, mix(0.55, 1.75, over) * (0.8 + 0.7 * abs(along)), seen);
          high = seen * 0.00016 * (over > 0.5 ? 1.0 - 3.0 * f.x * f.x : 1.0 - 3.0 * f.y * f.y);
          finish = mix(1.0, mix(1.25, 0.85, over), seen);
        } else if (make == ${TYRE}) {
          // vQ: how far across, -1 to 1, and how far below the crown.
          float round = atan(vAt.y, vAt.x), across = vQ.x, still = 1.0 - smoothstep(0.03, 0.35, spin);
          float tread = 1.0 - smoothstep(0.012, 0.026, vQ.y);
          float shoulder = smoothstep(0.62, 0.95, abs(across));
          vec2 at = vec2(round * 0.9, across * 0.55);
          float even = texture2D(detail, vec2(0.31, across * 0.55)).r * 0.5 + texture2D(detail, vec2(0.77, across * 1.3)).g * 0.5;
          float scrub = mix(even, texture2D(detail, at * vec2(0.35, 2.4)).r, still);
          float grain = mix(0.42, texture2D(detail, at * vec2(4.1, 3.7)).b, still);
          float crumbs = still * smoothstep(0.50, 0.78, texture2D(detail, at * vec2(1.1, 1.3) + 0.37).b) * (0.25 + 0.75 * shoulder);
          // Warm grey where it runs, paler where the shoulder has scrubbed, black in the sidewall.
          vec3 run = vec3(0.90, 0.86, 0.815) * (0.68 + 0.62 * scrub) * (0.86 + 0.34 * grain) * (1.0 + 0.45 * band(abs(across), 0.80, 0.20)) * (1.0 - 0.30 * crumbs);
          diffuseColor.rgb *= mix(vec3(0.80), run, tread);
          float wave = still * band(abs(across), 0.66, 0.30) * sin(across * 95.0 + scrub * 16.0 + sin(round * 7.0) * 1.5);
          high = tread * (0.00007 * grain * still + 0.00035 * crumbs + 0.00008 * wave);
          // Moulded rings, and the fine ribs that hide the scuffs.
          float d = vQ.y;
          high += (1.0 - tread) * (0.0011 * band(d, 0.0405, 0.0022) + 0.0009 * band(d, 0.0465, 0.0016) + 0.0014 * band(d, 0.1235, 0.0030) + 0.0008 * band(d, 0.1165, 0.0014)
            + still * 0.00045 * smoothstep(0.0275, 0.030, d) * fall(0.036, 0.0385, d) * sin(round * 260.0));
          // Scrubbed matt where it meets the road, polished where the shoulder turns over; and rubber never goes quite black against the light.
          finish = mix(0.76, mix(1.5, 1.0, shoulder) - 0.15 * scrub + 0.2 * crumbs, tread);
          fuzz = 1.6;
          ${rain ? /* glsl */ `
          // Cut for standing water: two channels round and one down the middle, and cuts that drive it out to either side.
          float side = abs(across), blocks = round * 4.4563384, a = max(far * 14.0, 1e-4);
          float ribs = min(min(side, abs(side - 0.34)), abs(side - 0.70)), wide = max(far * 5.0, 1e-4);
          float gutter = (1.0 - smoothstep(0.050 - wide * 0.5, 0.050 + wide, ribs)) * min(1.0, 0.100 / max(wide, 1e-5));
          float row = side < 0.34 ? 0.0 : side < 0.70 ? 0.5 : 0.22;
          float cell = abs(fract(blocks + side * 2.1 + row) - 0.5);
          float slot = mix(0.17, smoothstep(0.415 - a, 0.415 + a, cell), still * (1.0 - smoothstep(0.15, 0.45, a)));
          float cut = tread * max(gutter, slot);
          diffuseColor.rgb *= 1.0 - 0.86 * cut;
          high -= 0.0040 * cut;
          finish += 0.35 * cut;` : ''}
        } else if (make == ${SUEDE}) {
          float nap = texture2D(detail, vQ * vec2(9.0, 0.35)).b * 0.6 + texture2D(detail, vQ * vec2(3.1, 0.12)).r * 0.4;
          diffuseColor.rgb *= 0.65 + 0.8 * nap;
          fuzz = 1.5;
          // The seam, on the quarter that faces in and back, and its waxed thread.
          float off = vQ.y + 2.35, seen = 1.0 - smoothstep(0.0012, 0.0040, px);
          float seam = fall(0.03, 0.10, abs(off));
          high = 0.0010 * nap - 0.0011 * seam;
          float cell = abs(fract(vQ.x / 0.0072 + off * 1.1) - 0.5);
          float thread = fall(0.26, 0.34, cell) * fall(0.085, 0.125, abs(off));
          diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.6 * seam), vec3(0.42, 0.41, 0.38), thread * seen);
        } else if (make == ${CLOTH}) {
          float knit = texture2D(detail, vAt.xy * 3.1 + vAt.z * 2.3).b;
          diffuseColor.rgb *= 0.86 + 0.28 * knit;
          high = 0.00025 * knit; fuzz = 0.5;
        } else if (make == ${GLOVE}) {
          // vQ: 1 on the palm to -1 on the back; metres from the wrist towards the fingers.
          float seen = 1.0 - smoothstep(0.0010, 0.0032, far);
          float knit = texture2D(detail, vAt.xy * 5.0 + vAt.z * 4.1).b;
          float leather = smoothstep(0.16, 0.20, vQ.x), wrist = fall(-0.004, 0.004, vQ.y);
          vec3 cloth = diffuseColor.rgb * (0.88 + 0.24 * knit);
          // The leather is a deeper shade of the same glove, so that what is wrapped round a black rim still reads as a hand.
          vec3 hide = (diffuseColor.rgb * 0.40 + 0.012) * (0.7 + 0.6 * knit), belt = vec3(0.030, 0.029, 0.029);
          float strap = smoothstep(-0.040, -0.0385, vQ.y) * fall(-0.018, -0.0165, vQ.y);
          diffuseColor.rgb = mix(mix(cloth, hide, leather * (1.0 - wrist)), belt, strap);
          // The seam round the palm is sewn outside, so that nothing rubs.
          float seam = band(vQ.x, 0.18, 0.085) * (1.0 - wrist);
          diffuseColor.rgb *= 1.0 - 0.35 * band(vQ.x, 0.08, 0.05) * (1.0 - wrist) * seen;
          high = 0.0013 * seam + 0.00022 * knit;
          // Quilting over the knuckles, and the elastic at the wrist.
          float back = fall(-0.55, -0.25, vQ.x) * smoothstep(0.028, 0.036, vQ.y) * fall(0.088, 0.096, vQ.y);
          float row = abs(fract((vQ.y - 0.030) / 0.0098) - 0.5) * 2.0;
          high += back * 0.0019 * (1.0 - row * row * row);
          diffuseColor.rgb *= 1.0 - 0.42 * back * smoothstep(0.80, 1.0, row) * seen;
          float ruck = smoothstep(-0.016, -0.010, vQ.y) * fall(0.004, 0.012, vQ.y);
          high += ruck * 0.0007 * sin(vQ.y * 1900.0) * (1.0 - smoothstep(0.0003, 0.0009, far));
          high += 0.0009 * strap;
          fuzz = 0.7;
        } else if (make == ${WEB}) {
          float seen = 1.0 - smoothstep(0.0006, 0.0018, px);
          diffuseColor.rgb *= 1.0 + seen * 0.3 * sin(vQ.x * 3400.0) * sin(vQ.y * 2600.0);
          diffuseColor.rgb *= 0.8 + 0.5 * band(abs(vQ.y), 0.018, 0.0035);
        } else if (make == ${PIPE}) {
          // Straw, plum and blue, in the order the heat leaves them.
          float n = texture2D(detail, vAt.xz * 1.7).g, h = vQ.x * 2.1 + (n - 0.5) * 0.55;
          vec3 burnt = mix(vec3(0.62, 0.42, 0.26), vec3(0.40, 0.24, 0.28), smoothstep(0.2, 0.6, h));
          burnt = mix(burnt, vec3(0.25, 0.27, 0.40), smoothstep(0.55, 0.85, h));
          burnt = mix(burnt, vec3(0.42, 0.37, 0.32), smoothstep(0.85, 1.15, h));
          diffuseColor.rgb = burnt * vColor.r / 0.36 * (0.6 + 0.6 * n);
          finish = 0.8 + 0.8 * n;
          // Soot, inside.
          if (vQ.y > 1.0) { diffuseColor.rgb *= 0.10; sooty = 1.0; finish = 2.6; }
        } else if (make == ${PRINT}) {
          vec2 q = vQ.x > 0.5 ? vec2(0.75, 0.75) - (vQ - vec2(1.0, 0.004)) / 0.0225 * 0.235 : vec2(0.5, 0.25) - (vQ + vec2(0.0, 0.029)) / 0.2;
          vec4 ink = texture2D(print, q);
          float brush = texture2D(detail, vQ * vec2(0.6, 30.0)).r;
          diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.5 * brush), ink.rgb * vColor.r / 0.012, ink.a);
        } else if (make == ${CORE}) {
          float seen = 1.0 - smoothstep(0.0012, 0.004, px);
          float fins = abs(fract(vQ.x / 0.0032) - 0.5) * 2.0, tubes = smoothstep(0.62, 0.72, abs(fract(vQ.y / 0.011) - 0.5) * 2.0);
          diffuseColor.rgb *= mix(0.62, mix(0.25 + 0.75 * fins, 1.5, tubes), seen);
        } else if (make == ${CAST}) {
          float grit = texture2D(detail, vQ * 7.0).b, stain = texture2D(detail, vQ * 0.9).r;
          high = 0.00035 * grit;
          diffuseColor.rgb *= (0.7 + 0.5 * stain) * (0.85 + 0.3 * grit);
          finish = 0.8 + 0.5 * stain;
        } else if (make == ${DISC}) {
          // Carbon: ground in rings, hottest where the pads run, cooler at the bell and out at the rim.
          float r = length(vAt.xy), ring = texture2D(detail, vec2(r * 9.0, 0.3)).r;
          diffuseColor.rgb *= 0.7 + 0.6 * ring;
          ember = smoothstep(0.070, 0.112, r) * (1.0 - 0.55 * smoothstep(0.128, 0.142, r)) * (0.62 + 0.76 * ring) + 0.05;
        } else if (make == ${SATIN}) {
          float grit = texture2D(detail, vQ * 11.0).b;
          high = 0.00018 * grit; diffuseColor.rgb *= 0.85 + 0.3 * grit;
        }`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), a = cross(dy, normal), b = cross(normal, dx);
          float det = dot(dx, a);
          high *= fall(0.0008, 0.0030, far);
          vec3 slope = sign(det) * (clamp(dFdx(high), -0.0012, 0.0012) * a + clamp(dFdy(high), -0.0012, 0.0012) * b);
          normal = normalize(max(abs(det), 1e-12) * normal - slope);
          diffuseColor.rgb *= 1.0 + fuzz * pow(max(0.0, 1.0 - abs(dot(normal, normalize(vViewPosition)))), 3.0);
        }`)
      .replace('#include <lights_physical_fragment>', 'totalEmissiveRadiance *= ember;\nmetalnessFactor *= 1.0 - sooty;\nroughnessFactor = clamp(roughnessFactor * finish, 0.04, 1.0);\n#include <lights_physical_fragment>')
      // The sun runs along a black rod as a line thinner than a pixel, which is so bright that whichever pixels it falls in are white and the rest are not.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nif (make <= ${CARBON} && metalnessFactor < 0.1) reflectedLight.directSpecular /= 1.0 + 5.0 * reflectedLight.directSpecular;`);
  };
  return m;
}

/** What `mats.car` ends every shader with, to be replaced where the alpha means something else. */
const OWN_ALPHA = /gl_FragColor\.a = [\d.]+;/;

/** Seen through or read against what is behind it, without touching the alpha the motion blur reads. */
function glazed<T extends THREE.Material>(m: T): T {
  m.transparent = true;
  m.depthWrite = false;
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}

const LEVEL: [number, number] = [0, 0];
/** How far a kerb has the side of a car up that is on it, m. */
const CURB = 0.022;
/** What a car carries where that wing goes: something of one that is gone is always left. */
const onIt = (health: number): State | 'torn' => (wingState(health) === 'gone' ? 'torn' : wingState(health));

/**
 * Which kind of tyre each wheel is. The car's own condition says so only when it is let go, but the new wheels are on it well
 * before that: whichever the crew has had off comes back as the set that was called for, a rival's as well as the
 * player's. Its marking turns as the wheels gather speed, when it is a blur.
 */
export function shod(v: Pick<CarView, 'soft' | 'sets' | 'work' | 'spun'>, c: Pick<Racer, 'health' | 'pit' | 'softs'>, own: boolean): void {
  const is = Boolean(c.health.soft);
  const at = c.pit?.phase;
  if (at === 'in') {
    v.sets.old = is;
    v.sets.fresh = own ? c.softs : Boolean(c.pit!.soft);
  }
  for (let w = 0; w < 4; w++) {
    if (at === 'stop') v.soft[w] = v.work?.off[w] ? v.sets.fresh : v.soft[w];
    else if (at !== 'out' || v.spun.front.value > 0.3) v.soft[w] = is;
  }
}

/**
 * What the wheels wear: x on the tread and y up the wall of each. Treads scrub clean on the road, the wall only by and by. A wheel that the
 * crew take off keeps what it had (`worn`), and the one that goes on instead has none of it, though the rules have the old ones until the car goes.
 */
export function caked(v: Pick<CarView, 'dirt' | 'work' | 'spun' | 'changed'>, c: Pick<Racer, 'soil' | 'pit' | 'vx'>, dt: number, wet: boolean, worn?: readonly Pick<Worn, 'dirt'>[]): void {
  const four = v.dirt.wheels;
  const stopped = c.pit?.phase === 'stop';
  for (let w = 0; w < four.length; w++) {
    const q = four[w];
    // Everybody but the player stays on the road, and has one to an axle.
    const all = four.length === 4;
    if (all && stopped && !v.changed[w]) worn?.[w].dirt.copy(q);
    v.changed[w] = stopped && (v.changed[w] || Boolean(v.work?.off[w]));
    const own = all && !v.changed[w] ? c.soil[w] : 0;
    q.x = own;
    q.y = v.changed[w] ? 0 : Math.max(own * 0.9, q.y * Math.exp((-dt * Math.max(0, c.vx)) / (wet ? 380 : 620)));
    q.z = v.dirt.body.z;
    q.w = (all ? w < 2 : !w) ? v.spun.front.value : v.spun.rear.value;
  }
}

/** How much of what is under a wheel goes up the side of the car. */
const flung = (on: Surface, wet: boolean): number => (on === 'gravel' ? 0.5 : on === 'grass' ? (wet ? 0.6 : 0.24) : 0);

const basis = new THREE.Matrix4();
/**
 * How a car lies on the road: its nose, its roof and its right-hand side, as the columns of a matrix. By itself, in plain numbers and with nothing
 * handed about: inside the long `update`, and in vectors, it left a third of all that comes to rest there in a frame.
 */
export function lies(to: THREE.Quaternion, t: Track, c: Pick<Racer, 'a' | 'place'>): void {
  const { i, s, d } = c.place;
  const turn = c.a - Math.atan2(t.tz[i], t.tx[i]);
  // Slopes read across its own length and width.
  const grade = sampleAt(t, t.grade, s);
  const fall = (groundY(t, s, d + 0.7) - groundY(t, s, d - 0.7)) / 1.4;
  const ax = Math.cos(c.a);
  const az = Math.sin(c.a);
  const rise = grade * Math.cos(turn) + fall * Math.sin(turn);
  const sinks = fall * Math.cos(turn) - grade * Math.sin(turn);
  const long = Math.sqrt(1 + rise * rise);
  const fx = ax / long;
  const fy = rise / long;
  const fz = az / long;
  const nx = sinks * fz - ax * fy;
  const ny = ax * fx + az * fz;
  const nz = -az * fy - sinks * fx;
  const tall = Math.sqrt(nx * nx + ny * ny + nz * nz);
  const ux = nx / tall;
  const uy = ny / tall;
  const uz = nz / tall;
  const e = basis.elements;
  e[0] = fx;
  e[1] = fy;
  e[2] = fz;
  e[4] = ux;
  e[5] = uy;
  e[6] = uz;
  e[8] = fy * uz - fz * uy;
  e[9] = fz * ux - fx * uz;
  e[10] = fx * uy - fy * ux;
  to.setFromRotationMatrix(basis);
}

/** The body on its springs, in roll (0) or pitch (1): where it gets to in `dt` on its way from `at` to `to`. */
function sprung(sway: [number, number], k: 0 | 1, at: number, to: number, dt: number): number {
  let speed = sway[k];
  for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
    const d = Math.min(left, 1 / 120);
    speed += ((to - at) * 190 - speed * 13) * d;
    at += speed * d;
  }
  sway[k] = speed;
  return at;
}

/** 0 is the car close to, 1 the light model, 2 that one with its corners run together. */
type Lod = 0 | 1 | 2;

/** Whether a car is far enough off for the lighter layer of its shapes. */
export interface Fit { lean: boolean }
const WHOLE: Fit = { lean: false };
export interface CarView {
  fit: Fit;
  root: THREE.Group;
  near: THREE.Group;
  far: THREE.Group;
  /** For when the whole car is a few dozen pixels. */
  tiny: THREE.Group;
  /** The helmet, which is where the camera sits in the cockpit view. */
  head: THREE.Object3D;
  /** The driver, arms and all, for when the car is left standing empty. */
  driver: THREE.Object3D[];
  /** What the arms and the helmet do once there is something to be glad of (`glad.ts`). The player's own only. */
  glad: GladPose | null;
  spin: number;
  roll: number;
  pitch: number;
  jolt: number;
  /** Seconds into the boost's push, blocks of kerb gone over, which side is up on one, and whether it is between two gears. */
  push: number;
  blocks: number;
  curbed: number;
  shifting: boolean;
  /** Which wings are on: 1 the front, 2 the rear. And which of them are bent, which are drawn apart from the body, close to. */
  whole: number;
  hurt: number;
  bent: Partial<Record<'nose' | 'tail', THREE.Group>>;
  /** The same of what is left of one that was torn off. */
  torn: Partial<Record<'nose' | 'tail', THREE.Group>>;
  /** Which of its wheels are of the softer kind, and which sets it came in with and goes out with, as they were called for on the way in: what the crew carry. */
  soft: boolean[];
  sets: { old: boolean; fresh: boolean };
  /** How far it is down on each corner that has lost its wheel. */
  sag: number[];
  /** What the pit crew has done to it: how far each end is raised, front and rear, which wheels are off, and what it has of its wings. */
  work: { lift: [number, number]; off: boolean[]; nose: State | 'torn'; tail: State | 'torn' } | null;
  /** The player's own hands follow the wheel; nobody else's can be seen to. */
  hands: ((steer: number, glad?: GladPose | null) => void) | null;
  skins: { mesh: THREE.Mesh; kind: 'paint' | 'trim' | 'mine'; lod: Lod }[];
  /** How far the wheels turn while the shutter is open: what smears the tyre maker's name into a ring, and the spokes into a veil. */
  spun: { front: { value: number }; rear: { value: number } };
  /** 0 to 1: how hot the brakes are, which is how they glow, and how much of the countryside the car is wearing. */
  heat: number;
  glow: THREE.MeshStandardMaterial;
  dirt: { body: THREE.Vector4; wheels: THREE.Vector4[] };
  /** Which wheels the crew have had off in this stop: what goes on instead is clean. */
  changed: boolean[];
  /** How far the driven wheels have turned; the front ones have their own count, since they can be locked. */
  spinRear: number;
  /** The body on its springs: how fast it is moving in roll and pitch. */
  sway: [number, number];
}

export interface Worn { look: THREE.Material; letters: THREE.Material; dirt: THREE.Vector4 }
export interface Fleet {
  group: THREE.Group;
  views: CarView[];
  /** Wheels for the crew to carry. */
  spares: { front: THREE.BufferGeometry; rear: THREE.BufferGeometry; look: THREE.Material; letters: { front: THREE.BufferGeometry; rear: THREE.BufferGeometry; look: THREE.Material; of(axle: 'front' | 'rear', soft: boolean): THREE.BufferGeometry }; /** The player's four as they came off the car, with what they had picked up. */ worn: Worn[] };
  /** A nose or tail in car k's paint, placed as it is on the car: a new one, one that has been hit, or the stub of one. */
  piece(name: 'nose' | 'tail', k: number, is?: State | 'torn'): THREE.Group;
  /** The cover of the engine, as it lies on the car, cut out of the body of it; and the paint of car k. */
  cover: { shape: THREE.BufferGeometry; paint(k: number): THREE.Material };
  /** What is not on any car yet and may be before the end: wheels at speed, a wing off, a new one. Only to be made ready. */
  later(): THREE.Object3D[];
  /** `zoom` is the lens against a normal one: through a long lens a far car is a close one. */
  update(cars: Racer[], dt: number, eye: THREE.Vector3, zoom?: number): void;
  /** For a mirror as small as a phone's: every rival as the light car it is from farther off, by how large it is in there. Null puts all back. */
  small(from: THREE.Vector3 | null): void;
  /** A part comes off and goes its own way. */
  shed(k: number, part: Part, from: Racer): void;
  /** The best lap's car, or null to hide it. */
  ghost(at: { x: number; y: number; z: number; a: number } | null): void;
  dispose(): void;
}

export function createFleet(t: Track, assets: Assets, mats: Surfaces, entries: Entry[], player: number, detail: number, rear: THREE.Texture, sight = 1, coarse = false): Fleet {
  const group = new THREE.Group();
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => {
    made.push(o);
    // Whatever is made of another shape of the field is made before either is drawn.
    if (o instanceof THREE.BufferGeometry) sent(o);
    return o;
  };
  const part = (name: string): CarPart[] => assets.car.get(name) ?? [];
  const paintOf = (name: string): THREE.BufferGeometry | undefined => part(name).find(p => p.material === 'paint')?.geometry;

  const proxied = (g: THREE.BufferGeometry, light: THREE.BufferGeometry, cell: number): THREE.BufferGeometry => (coarse ? keep(withProxy(leaned(g, cell), light)) : keep(g));
  /** For what throws no shadow. */
  const lighter = (g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry => keep(coarse ? leaned(g, cell) : g);

  // How far off a car is drawn lighter, and lighter again, each with some slack: on a phone as soon as a rim or a wishbone is a dot, which is two lengths of the car away.
  const swaps = coarse ? [23, 20, 66, 72] : [44, 38, 105, 115];

  // The body with either wing, both or neither: one mesh each, made when first needed, so a whole car costs no extra draw.
  const bodies = new Map<string, THREE.BufferGeometry>();
  type Kind = 'paint' | 'trim' | 'mine';
  /** As the model has it, in full or light. */
  const modelled = (kind: Kind, whole: number, far: string): THREE.BufferGeometry => {
    const names = ['body', ...(whole & 1 ? ['nose'] : []), ...(whole & 2 ? ['tail'] : [])].map(q => q + far);
    const list = names.map(q => (kind === 'paint' ? paintOf(q) : merge(part(q), kind === 'mine' ? ['paint', 'mirror', 'dash'] : ['paint']))).filter(q => q !== undefined && q !== null);
    const all = joined(list);
    // The paint's are the model's own.
    if (kind !== 'paint') list.forEach(spent);
    return all;
  };
  const bodyOf = (kind: Kind, whole: number, lod: Lod): THREE.BufferGeometry => {
    const key = `${kind}${whole}${lod}`;
    let geo = bodies.get(key);
    if (geo) return geo;
    if (coarse && lod < 2) {
      // A phone sees the light body from so near that the dark wings of the model's own would show: this one is made of the whole one, and both at once.
      const [all, light] = [modelled(kind, whole, ''), modelled(kind, whole, '_far')];
      bodies.set(`${kind}${whole}1`, keep(clustered(all, TINY)));
      bodies.set(`${kind}${whole}0`, proxied(all, light, PANEL));
      spent(light);
      return bodies.get(key)!;
    }
    if (lod === 2) {
      const light = coarse ? modelled(kind, whole, '_far') : bodyOf(kind, whole, 1);
      geo = keep(clustered(light, TINY));
      if (coarse) spent(light);
    } else geo = keep(modelled(kind, whole, lod ? '_far' : ''));
    bodies.set(key, geo);
    return geo;
  };
  const dash = createDash();
  keep(dash.texture);
  const print = keep(wheelPrint());
  const rain = Boolean(t.def.wet);
  const letters = keep(tyreLetters(rain));
  const letterGeo = { front: keep(sidewall(0.325, 0.16)), rear: keep(sidewall(0.335, 0.225)) };
  /** The softer set is marked in red, with a ring round it: the same ink on another shape, so that one wheel can wear it while the rest of the car does not. */
  const softGeo = { front: keep(sidewall(0.325, 0.16, true)), rear: keep(sidewall(0.335, 0.225, true)) };
  const markOf = (axle: 'front' | 'rear', soft: boolean): THREE.BufferGeometry => (soft ? softGeo : letterGeo)[axle];
  const light = { front: keep(merge(part('wheel_front_far'), [])!), rear: keep(merge(part('wheel_rear_far'), [])!) };
  const wheels = {
    front: proxied(merge(part('wheel_front'), [])!, light.front, ROUND), rear: proxied(merge(part('wheel_rear'), [])!, light.rear, ROUND),
    // Without the spokes, for when they are going round too fast to be seen one by one.
    frontFast: proxied(merge(part('wheel_front'), ['spoke'])!, light.front, ROUND), rearFast: proxied(merge(part('wheel_rear'), ['spoke'])!, light.rear, ROUND),
    frontFar: light.front, rearFar: light.rear
  };
  const hubs = { front: lighter(merge(part('brake_front'), [])!, PANEL), rear: lighter(merge(part('brake_rear'), [])!, PANEL) };
  const discs = { front: lighter(merge(part('disc_front'), [])!, PANEL), rear: lighter(merge(part('disc_rear'), [])!, PANEL) };
  /** A material that dirt can settle on. */
  const soiled = <T extends THREE.Material>(m: T, soil?: THREE.Vector4): T => {
    m.userData.dirt = { value: soil ?? new THREE.Vector4() };
    return m;
  };
  const finish = (still: boolean, inside = false): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ name: inside ? 'inside' : 'trim', vertexColors: true, side: THREE.DoubleSide });
    return keep(patterned(mats.car(inside ? m : soiled(m), true, still), print, rain));
  };
  const trimMat = finish(false);
  // Its own for the wheels that are drawn all together, or three looks the shader up again for each change from one to the other.
  const trimMany = finish(false);
  const trimMine = finish(true);
  /** The driver and what the driver holds stay clean. */
  const cleanMine = finish(true, true);
  const screenMat = keep(glazed(mats.car(new THREE.MeshStandardMaterial({ name: 'screen', color: 0x0b0d10, roughness: 0.05, side: THREE.DoubleSide, forceSinglePass: true }), false, false)));
  {
    // Perspex: hardly there from in front, a mirror along its edges.
    const before = screenMat.onBeforeCompile;
    screenMat.onBeforeCompile = (q, r) => {
      before.call(screenMat, q, r);
      q.fragmentShader = q.fragmentShader.replace(OWN_ALPHA, 'gl_FragColor.a = 0.13 + 0.62 * pow(max(0.0, 1.0 - abs(dot(normal, normalize(vViewPosition)))), 3.0);');
    };
  }
  const screenGeo = merge(part('clear'), []);
  if (screenGeo) keep(screenGeo);

  const shadow = keep(contactShadow());
  const shadowMat = keep(new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const shadowGeo = keep(new THREE.PlaneGeometry(5.6, 2.9).rotateX(-Math.PI / 2));

  /** Whichever of its layers is wanted: the field shares its shapes, so that is settled for each mesh as it is drawn. */
  const cheaply = (o: THREE.Mesh, fit: Fit): THREE.Mesh => {
    if (!coarse) return o;
    const layer = (of: keyof Ranges) => (): void => {
      const range = (o.geometry.userData as Partial<Ranges>)[of];
      if (range) o.geometry.setDrawRange(range[0], range[1]);
    };
    const [real, lean] = [layer('real'), layer('lean')];
    o.onBeforeRender = () => (fit.lean ? lean() : real());
    o.onBeforeShadow = layer('proxy');
    o.onAfterShadow = real;
    return o;
  };
  const fitted = (fit: Fit, g: THREE.BufferGeometry, m: THREE.Material, cast = true): THREE.Mesh => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    return cheaply(o, fit);
  };

  const worn = Array.from({ length: 4 }, (): Worn => {
    const soil = new THREE.Vector4();
    const look = soiled(new THREE.MeshStandardMaterial({ name: 'wheel', vertexColors: true, side: THREE.DoubleSide }), soil);
    look.userData.round = true;
    return { look: keep(patterned(mats.car(look, true, true), print, rain)), letters: keep(sidewallInk(mats, letters, rain, { value: 0 }, soil)), dirt: soil };
  });
  /** Spares and pieces, which are looked at from close by. */
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast?: boolean): THREE.Mesh => fitted(WHOLE, g, m, cast);

  // Not this field's own: the next one wears them again.
  const sheets = liveries(assets, entries.map((e, k) => ({ team: TEAMS[e.team], number: e.driver.number, size: k === player ? detail * 2 : detail })));
  const views = entries.map((e, k): CarView => {
    const mine = k === player;
    const fit: Fit = { lean: false };
    const piece = (g: THREE.BufferGeometry, m: THREE.Material, cast?: boolean): THREE.Mesh => fitted(fit, g, m, cast);
    const team = TEAMS[e.team];
    const map = sheets[k];
    const dirt: CarView['dirt'] = { body: mine ? (trimMine.userData.dirt.value as THREE.Vector4) : new THREE.Vector4(), wheels: Array.from({ length: mine ? 4 : 2 }, () => new THREE.Vector4()) };
    dirt.body.set(0, 0, 0, 0);
    const paint = keep(
      mats.car(soiled(new THREE.MeshPhysicalMaterial({ name: 'paint', map, vertexColors: true, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035, side: THREE.DoubleSide }), dirt.body), false, mine)
    );
    const trims = mine ? trimMine : trimMat;
    const spun: CarView['spun'] = { front: { value: 0 }, rear: { value: 0 } };
    // The player's four pick up their own dirt; everybody else stays on the road and makes do with one to an axle.
    const roll = dirt.wheels.map((soil, w) => {
      const m = soiled(new THREE.MeshStandardMaterial({ name: 'wheel', vertexColors: true, side: THREE.DoubleSide }), soil);
      m.userData.round = true;
      return keep(patterned(mats.car(m, true, mine), print, rain, w < dirt.wheels.length / 2 ? spun.front : spun.rear));
    });
    const clean = mine ? cleanMine : trimMat;
    const root = new THREE.Group();
    root.rotation.order = 'YZX';
    const near = new THREE.Group();
    const far = new THREE.Group();
    const tiny = new THREE.Group();
    const skins: CarView['skins'] = [];
    // The player's own car is only ever seen close to.
    for (const lod of mine ? ([0] as const) : ([0, 1, 2] as const)) for (const kind of ['paint', mine ? 'mine' : 'trim'] as const) {
      // The one in the middle of the picture keeps every edge it has.
      const m = fitted(mine ? WHOLE : fit, bodyOf(kind, 3, lod), kind === 'paint' ? paint : trims, !lod);
      skins.push({ mesh: m, kind, lod });
      [near, far, tiny][lod].add(m);
    }
    const ink = dirt.wheels.map((soil, w) => keep(sidewallInk(mats, letters, rain, w < dirt.wheels.length / 2 ? spun.front : spun.rear, soil)));

    // Helmet and overalls wear the driver's own colours.
    const suit = new THREE.Color(team.livery === 'chevron' ? team.second : team.base);
    const lid = keep(helmet(e.driver.helmet));
    const shell = keep(mats.car(new THREE.MeshPhysicalMaterial({ name: 'lid', map: lid, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 }), false, mine));
    const crew = (name: string, arms: string): THREE.Group => {
      const g = new THREE.Group();
      const rest = merge([...part(name), ...part(arms), ...(arms === 'arms' ? part('steer') : [])], ['helmet', 'visor'], { suit, glove: gloves(e.driver.helmet) });
      if (rest) g.add(piece(lighter(rest, LIMB), clean, false));
      const head = new THREE.Group();
      head.name = 'head';
      const visor = merge(part(name).filter(p => p.material === 'visor'), []);
      if (visor) head.add(piece(keep(visor), clean, false));
      const fittings = merge(part(name.replace('driver', 'lid')), []);
      if (fittings) head.add(piece(keep(fittings), clean, false));
      const own = part(name).find(p => p.material === 'helmet');
      if (own) head.add(piece(keep(wrapHelmet(own.geometry)), shell, false));
      g.add(head);
      return g;
    };
    const driver = crew('driver', mine ? '' : 'arms');
    near.add(driver);
    const people: THREE.Object3D[] = [driver];
    let hands: CarView['hands'] = null;
    if (mine) {
      const own = createHands(keep, lighter(merge(part('steer'), [], {}, 0.35)!, LIMB), lighter(merge(part('reach'), [], { suit, glove: gloves(e.driver.helmet) }, 0.3)!, LIMB), clean, finish(true, true));
      near.add(own.group);
      own.group.traverse(o => void (o instanceof THREE.Mesh && cheaply(o, fit)));
      people.push(own.arms);
      hands = own.turn;
      const glass = part('body').find(p => p.material === 'mirror');
      if (glass) near.add(piece(keep(mirrorUv(glass.geometry.clone())), keep(mirrorGlass(rear)), false));
      const face = part('body').find(p => p.material === 'dash');
      if (face) near.add(piece(keep(dashUv(face.geometry.clone())), keep(mirrorGlass(dash.texture)), false));
    }
    if (screenGeo) near.add(piece(screenGeo, screenMat, false));
    if (!mine) {
      // From a distance the driver is part of the car: everything but the helmet in one piece, and then that too.
      const all = [...part('driver_far'), ...part('arms_far'), ...part('lid_far')];
      const look = { suit, glove: gloves(e.driver.helmet), helmet: new THREE.Color(e.driver.helmet[0]) };
      const [seated, small] = [merge(all, ['helmet'], look), merge(all, [], look)];
      if (seated) far.add(piece(keep(seated), clean, false));
      const dome = part('driver_far').find(p => p.material === 'helmet');
      if (dome) far.add(piece(keep(wrapHelmet(dome.geometry)), shell, false));
      if (small) {
        tiny.add(piece(keep(clustered(small, TINY)), clean, false));
        spent(small);
      }
    }

    const glow = keep(patterned(mats.car(new THREE.MeshStandardMaterial({ name: 'disc', vertexColors: true, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0 }), true, mine), print, rain));
    for (const [g, lod] of [[near, 0], [far, 1], [tiny, 2]] as const) {
      if (mine && lod) continue;
      for (const [spec, geo] of [[FRONT, wheels.front], [REAR, wheels.rear]] as const) {
        for (const s of [1, -1]) {
          const hub = new THREE.Group();
          hub.name = spec === FRONT ? 'front' : 'rear';
          hub.position.set(spec.x, spec.y, spec.z * s);
          const at = spec === FRONT ? 'front' : 'rear';
          const which = mine ? (spec === FRONT ? 0 : 2) + (s > 0 ? 1 : 0) : spec === FRONT ? 0 : 1;
          // Those of the distant cars are drawn all together: here is only where each of them is.
          const w: THREE.Object3D = lod ? new THREE.Object3D() : fitted(mine ? WHOLE : fit, geo, roll[which]);
          w.name = 'wheel';
          w.rotation.order = 'YZX';
          // Modelled with its face to the left of the car.
          w.rotation.y = s > 0 ? Math.PI : 0;
          hub.add(w);
          if (!lod) {
            const inner = piece(spec === FRONT ? hubs.front : hubs.rear, trims, false);
            const disc = piece(spec === FRONT ? discs.front : discs.rear, glow, false);
            // Unlike the wheel these stay as they are when the crew has it off. The caliper is behind the axle on both sides.
            inner.rotation.y = disc.rotation.y = w.rotation.y;
            if (s > 0) inner.scale.x = -1;
            hub.add(inner, disc);
          }
          hub.userData.part = WHEELS[(spec === FRONT ? 0 : 2) + (s > 0 ? 1 : 0)];
          if (!lod) w.add(piece(letterGeo[at], ink[which], false));
          g.add(hub);
        }
      }
    }
    root.add(near, far, tiny);
    // Where all its pieces are is worked out once a frame, by `gather`, and only for the body that is showing.
    root.updateMatrixWorld = () => {};
    for (const body of [near, far, tiny]) body.updateMatrixWorld = force => {
      if (body.visible) THREE.Object3D.prototype.updateMatrixWorld.call(body, force);
    };
    group.add(root);
    return { root, fit, near, far, tiny, head: driver.getObjectByName('head')!, driver: people, glad: null, hands, spin: 0, roll: 0, pitch: 0, jolt: 0, push: 0, blocks: 0, curbed: 0, shifting: false, whole: 3, work: null, skins, spun, hurt: 0, bent: {}, torn: {}, heat: 0, glow, dirt, spinRear: 0, sway: [0, 0], sag: [0, 0, 0, 0], changed: [false, false, false, false], soft: [false, false, false, false], sets: { old: false, fresh: false } };
  });

  /** What every car has alike, in one draw for the field. */
  const many = (g: THREE.BufferGeometry, m: THREE.Material, count: number): THREE.InstancedMesh => {
    const o = keep(new THREE.InstancedMesh(g, m, count));
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.count = 0;
    group.add(o);
    return o;
  };
  const blots = many(shadowGeo, shadowMat, entries.length);
  blots.renderOrder = 1;
  const rolling = ([wheels.frontFar, wheels.rearFar] as const).map(g => [many(g, trimMany, entries.length * 2), many(keep(clustered(g, TINY)), trimMany, entries.length * 2)]);
  for (const o of rolling.flat()) o.receiveShadow = true;
  const LOW = new THREE.Matrix4().makeTranslation(0, 0.025, 0);
  const at4 = new THREE.Matrix4();
  /** Gathers them once every car stands where it is going to be drawn. */
  const place = (v: CarView): void => {
    THREE.Object3D.prototype.updateMatrixWorld.call(v.root);
    blots.setMatrixAt(blots.count++, at4.multiplyMatrices(v.root.matrixWorld, LOW));
    const lod = v.far.visible ? 0 : v.tiny.visible ? 1 : -1;
    if (lod < 0) return;
    for (const o of (lod ? v.tiny : v.far).children) {
      const axle = o.name === 'front' ? 0 : o.name === 'rear' ? 1 : -1;
      const w = o.children[0];
      if (axle < 0 || !w.visible) continue;
      const lot = rolling[axle][lod];
      lot.setMatrixAt(lot.count++, w.matrixWorld);
    }
  };
  const all = [blots, ...rolling.flat()];
  const gather = (eye: THREE.Vector3): void => {
    for (const o of all) o.count = 0;
    // Those the reflections show come first, and they stop there.
    for (const v of views) if (v.root.visible && v.root.position.distanceToSquared(eye) <= REFLECTED ** 2) place(v);
    for (const o of all) o.userData.close = o.count;
    for (const v of views) if (v.root.visible && v.root.position.distanceToSquared(eye) > REFLECTED ** 2) place(v);
    for (const o of all) {
      o.visible = o.count > 0;
      if (!o.visible) continue;
      o.instanceMatrix.clearUpdateRanges();
      o.instanceMatrix.addUpdateRange(0, o.count * 16);
      o.instanceMatrix.needsUpdate = true;
    }
  };

  const ghostMat = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float f = pow(max(0.0,1.0-abs(dot(normalize(vN),normalize(vV)))),1.6); gl_FragColor = vec4(vec3(0.25,0.75,1.0)*(0.08+0.75*f),1.0); }'
  }));
  const spirit = new THREE.Group();
  spirit.add(new THREE.Mesh(paintOf('body_far'), ghostMat));
  for (const [spec, geo] of [[FRONT, wheels.frontFar], [REAR, wheels.rearFar]] as const) {
    for (const s of [1, -1]) {
      const w = new THREE.Mesh(geo, ghostMat);
      w.position.set(spec.x, spec.y, spec.z * s);
      if (s > 0) w.rotation.y = Math.PI;
      spirit.add(w);
    }
  }
  spirit.visible = false;
  group.add(spirit);

  const lamps = rain ? createLamps(entries.length) : null;
  if (lamps) {
    group.add(keep(lamps).mesh);
    keep(lamps.look);
  }

  // Loose parts: thrown, bounced, and left where they stop for a while.
  interface Loose { o: THREE.Mesh[]; g: THREE.Group; v: THREE.Vector3; w: THREE.Vector3; left: number; high: number; at: Place }
  const loose: Loose[] = [];
  const shed: Fleet['shed'] = (k, name, from) => {
    const v = views[k];
    const wheel = (WHEELS as readonly string[]).includes(name);
    if (!wheel && name === 'engine') return;
    const g = new THREE.Group();
    const paint = v.skins[0].mesh.material as THREE.Material;
    const look = v.skins[1].mesh.material as THREE.Material;
    const o: THREE.Mesh[] = [];
    let mid: [number, number, number];
    if (wheel) {
      const front = name[0] === 'f';
      o.push(mesh(front ? wheels.front : wheels.rear, look));
      const spec = front ? FRONT : REAR;
      mid = [spec.x, spec.y, spec.z * (name[1] === 'r' ? 1 : -1)];
    } else {
      const which = name === 'frontWing' ? 'nose' : 'tail';
      mid = name === 'frontWing' ? [2.05, 0.2, 0] : [-2.1, 0.8, 0];
      const [p, q] = hit[which];
      if (p) o.push(mesh(p, paint));
      if (q) o.push(mesh(q, look));
      for (const m of o) m.position.set(-mid[0], -mid[1], -mid[2]);
    }
    g.add(...o);
    const cos = Math.cos(from.a);
    const sin = Math.sin(from.a);
    g.position.set(from.x + cos * mid[0] - sin * mid[2], from.y + mid[1] + 0.1, from.z + sin * mid[0] + cos * mid[2]);
    g.rotation.y = -from.a;
    group.add(g);
    const r = (s: number): number => (Math.random() - 0.5) * s;
    loose.push({
      o, g, left: 14, high: wheel ? 0.32 : 0.12, at: { ...from.place },
      v: new THREE.Vector3(cos * from.vx * 0.75 + r(6), 3 + Math.random() * 3.5, sin * from.vx * 0.75 + r(6)), w: new THREE.Vector3(r(9), r(12), r(9))
    });
    if (loose.length > 14) group.remove(loose.shift()!.g);
  };
  const trims = new Map<string, THREE.BufferGeometry | null>();
  const trimOf = (name: string): THREE.BufferGeometry | null => {
    if (!trims.has(name)) {
      const m = merge(part(name), ['paint']);
      trims.set(name, m && keep(m));
    }
    return trims.get(name)!;
  };
  /** The wings as they come out of an accident, paint and all the rest: one shape for the whole field. */
  const crushed = (name: 'nose' | 'tail', g: THREE.BufferGeometry | null | undefined): THREE.BufferGeometry | null => {
    if (!g) return null;
    const b = g.clone();
    const mid = name === 'nose' ? NOSE : TAIL;
    const side = pitSide(t);
    const from = b.getAttribute('position');
    const at = new Float32Array(from.count * 3);
    const c = b.getAttribute('color');
    // As wide as it was: with three where the paint has four it would be another shader, compiled in the middle of a race.
    const wide = c.itemSize;
    const shade = new Float32Array(from.count * wide);
    for (let k = 0; k < from.count; k++) {
      const p: P3 = [from.getX(k) - mid[0], from.getY(k) - mid[1], (from.getZ(k) - mid[2]) * side];
      const q = crumpled(name, p);
      at.set([q[0] + mid[0], q[1] + mid[1], q[2] * side + mid[2]], k * 3);
      // Scraped and blackened, more so towards the end that took it.
      const far = clamp((-p[2] - 0.1) / (name === 'nose' ? 0.6 : 0.36), 0, 1);
      const rub = 1 - far * (0.25 + 0.6 * Math.abs(Math.sin(p[0] * 31 + p[1] * 47 + p[2] * 23)));
      shade.set([c.getX(k), c.getY(k), c.getZ(k)].map(v => v * rub), k * wide);
      if (wide > 3) shade[k * wide + 3] = c.getW(k);
    }
    for (const a of [from, c, b.getAttribute('normal')]) drained(a.array);
    b.setAttribute('position', new THREE.BufferAttribute(at, 3));
    b.setAttribute('color', new THREE.BufferAttribute(shade, wide));
    b.deleteAttribute('normal');
    b.computeVertexNormals();
    return keep(b);
  };
  const cover = keep(coverOff(paintOf('body')!));
  const hit = { nose: [crushed('nose', paintOf('nose')), crushed('nose', trimOf('nose'))], tail: [crushed('tail', paintOf('tail')), crushed('tail', trimOf('tail'))] };
  /** What stays on the car of either, cut along the numbers the crew take hold of it by. */
  const stub = (name: 'nose' | 'tail'): (THREE.BufferGeometry | null)[] => {
    const mid = name === 'nose' ? NOSE : TAIL;
    const side = pitSide(t);
    const planes = STUB[name].cuts.map(([[x, y, z], d]) => [[x, y, z * side], d + x * mid[0] + y * mid[1] + z * side * mid[2]] as const);
    return hit[name].map(g => g && keep(cut(g, planes.map(([n, d]) => [[...n] as P3, d]))));
  };
  const left = { nose: stub('nose'), tail: stub('tail') };
  const tumble = (dt: number): void => {
    for (let k = loose.length - 1; k >= 0; k--) {
      const p = loose[k];
      p.left -= dt;
      if (p.left <= 0) {
        group.remove(p.g);
        loose.splice(k, 1);
        continue;
      }
      const at = p.g.position;
      p.v.y -= 9.8 * dt;
      at.addScaledVector(p.v, dt);
      locate(t, at.x, at.z, p.at.i, p.at);
      const wall = p.at.d < 0 ? t.wallL[p.at.i] - t.beltL[p.at.i] : t.wallR[p.at.i] - t.beltR[p.at.i];
      if (Math.abs(p.at.d) > wall - 0.3 && at.y < groundY(t, p.at.s, p.at.d) + 1.1) {
        // Off the barrier.
        const nx = t.tz[p.at.i] * Math.sign(p.at.d);
        const nz = -t.tx[p.at.i] * Math.sign(p.at.d);
        const into = p.v.x * nx + p.v.z * nz;
        if (into < 0) {
          p.v.x -= 1.5 * into * nx;
          p.v.z -= 1.5 * into * nz;
        }
      }
      const floor = groundY(t, p.at.s, p.at.d) + p.high;
      if (at.y < floor) {
        at.y = floor;
        p.v.y = p.v.y < -1.2 ? -p.v.y * 0.42 : 0;
        const drag = Math.exp(-dt * (p.high > 0.2 ? 0.7 : 2.4));
        p.v.x *= drag;
        p.v.z *= drag;
        p.w.multiplyScalar(Math.exp(-dt * 3));
      }
      p.g.rotation.x += p.w.x * dt;
      p.g.rotation.y += p.w.y * dt;
      p.g.rotation.z += p.w.z * dt;
    }
  };

  /**
   * What the car wears. Mud goes on by the side that was in it. The tyres shed theirs in a few hundred metres (`caked`); the paint keeps what hit it until the rain or the wind has it off, or the crew.
   */
  const soil = (v: CarView, c: Racer, dt: number): void => {
    const wet = Boolean(t.def.wet);
    const pace = clamp(c.vx / 25, 0, 1.2);
    const { body } = v.dirt;
    const stopped = c.pit?.phase === 'stop';
    const less = Math.exp(-dt * (stopped ? 0.35 : (wet ? 0.014 : 0.004) * pace));
    body.x = (body.x + (1 - body.x) * ((flung(c.under[0], wet) + flung(c.under[2], wet)) * 0.5 * pace) * dt) * less;
    body.y = (body.y + (1 - body.y) * ((flung(c.under[1], wet) + flung(c.under[3], wet)) * 0.5 * pace) * dt) * less;
    // A film off the road itself, which is never more than a film.
    body.z += ((wet ? 0.55 : 0.3) - body.z) * dt * pace * (wet ? 0.012 : 0.0025);
    if (stopped) body.z *= Math.exp(-dt * 0.35);
    caked(v, c, dt, wet, v === views[player] ? worn : undefined);
  };

  const f = new THREE.Vector3();
  const lean = new THREE.Quaternion();
  const tilt = new THREE.Euler();
  const NECK = new THREE.Vector3(-0.11, 0.62, 0);
  const main = new THREE.Vector3();
  /** Which cars are drawn whole in the picture itself while a mirror is made of light ones. */
  const whole = new Uint8Array(entries.length);
  return {
    group, views, shed, spares: { front: wheels.front, rear: wheels.rear, look: trimMat, letters: { ...letterGeo, of: markOf, look: keep(sidewallInk(mats, letters, rain, { value: 0 })) }, worn },
    piece(name, k, is = 'fine') {
      const g = new THREE.Group();
      const [p, q] = is === 'torn' ? left[name] : is === 'bent' ? hit[name] : [paintOf(name), trimOf(name)];
      if (p) g.add(mesh(p, views[k].skins[0].mesh.material as THREE.Material));
      if (q) g.add(mesh(q, trimMat));
      return g;
    },
    cover: { shape: cover, paint: k => views[k].skins[0].mesh.material as THREE.Material },
    later() {
      const own = views[player].skins;
      const rival = views.find((_, k) => k !== player)?.skins ?? [];
      // Every distance at once: a car that loses a wing changes all of its bodies in the same frame.
      const skins = [...own, ...rival];
      return [
        mesh(wheels.frontFast, trimMat), mesh(wheels.rearFast, trimMat), ...Object.values(softGeo).map(g => mesh(g, this.spares.letters.look, false)), ...(['fine', 'bent', 'torn'] as const).flatMap(is => [this.piece('nose', player, is), this.piece('tail', player, is)]),
        // With one wing gone or bent, and with both.
        ...[0, 1, 2].flatMap(whole => skins.map(q => mesh(bodyOf(q.kind, whole, q.lod), q.mesh.material as THREE.Material)))
      ];
    },
    update(cars, dt, eye, zoom = 1) {
      tumble(dt);
      for (let k = 0; k < cars.length; k++) {
        const c = cars[k];
        const v = views[k];
        const has = c.health.parts;
        const work = v.work;
        const nose = work?.nose ?? onIt(has.frontWing);
        const tail = work?.tail ?? onIt(has.rearWing);
        const whole = Number(nose === 'fine' || nose === 'bent') + 2 * Number(tail === 'fine' || tail === 'bent');
        const hurt = Number(nose === 'bent') + 2 * Number(tail === 'bent') + 4 * Number(nose === 'torn') + 8 * Number(tail === 'torn');
        if (whole !== v.whole || hurt !== v.hurt) {
          v.whole = whole;
          v.hurt = hurt;
          for (const q of v.skins) q.mesh.geometry = bodyOf(q.kind, q.lod ? whole : whole & ~hurt, q.lod);
          for (const [name, bit] of [['nose', 1], ['tail', 2]] as const) {
            for (const [list, is, on] of [[v.bent, 'bent', hurt & bit], [v.torn, 'torn', hurt & (bit * 4)]] as const) {
              if (on && !list[name]) v.near.add((list[name] = this.piece(name, k, is)));
              if (list[name]) list[name].visible = Boolean(on);
            }
          }
        }
        // A locked wheel stands still over the road and a spinning one runs ahead of it.
        const turnF = c.vx * (1 - clamp((c.lock - 0.62) * 4, 0, 1));
        const turnR = c.vx + c.spin * 22;
        v.spun.front.value = (Math.abs(turnF) / FRONT.y / 60) * 0.8;
        v.spun.rear.value = (Math.abs(turnR) / REAR.y / 60) * 0.8;
        lies(v.root.quaternion, t, c);
        // One end may be on a jack and the other on the ground.
        const lift = work?.lift ?? LEVEL;
        const lf = lift[0];
        const lr = lift[1];
        if (lf !== lr) v.root.rotateZ((lf - lr) / (FRONT.x - REAR.x));
        // A kerb goes by a block at a time, on the side that is on it; everything else shakes a car as it comes.
        const kerbed = kerbOf(c);
        const rough = kerbed ? 0.003 : c.surface === 'road' ? 0.0015 : c.surface === 'paving' ? 0.004 : 0.03;
        v.blocks = kerbed ? v.blocks + kerbSeen(c.vx) * dt : 0;
        const over = kerbed * (0.45 + 0.55 * thump(v.blocks)) * clamp(c.vx / 15, 0, 1);
        v.curbed += (over - v.curbed) * Math.min(1, dt * 45);
        v.jolt += ((Math.random() - 0.5) * 2 * rough * clamp(c.vx / 40, 0, 1.4) - v.jolt) * Math.min(1, dt * 40);
        const at = v.root.position;
        at.x = c.x;
        at.y = c.y + v.jolt + 0.5 * CURB * Math.abs(v.curbed) + lf + ((lr - lf) * FRONT.x) / (FRONT.x - REAR.x);
        at.z = c.z;
        // On springs: it overshoots a little and settles, which is what a car with weight does.
        v.roll = clamp(sprung(v.sway, 0, v.roll, clamp(c.ay * 0.0012, -0.036, 0.036), dt), -0.045, 0.045);
        v.pitch = clamp(sprung(v.sway, 1, v.pitch, clamp(c.ax * 0.0009, -0.02, 0.016), dt), -0.025, 0.022);
        // With the drive gone for a change up the nose drops, and comes up again with the next gear.
        if (c.shift > 0 && !v.shifting && c.throttle > 0.4) v.sway[1] -= 0.13;
        v.shifting = c.shift > 0;
        // The air presses it down at speed.
        const squash = -0.012 * clamp(c.vx / 80, 0, 1) ** 2;
        // A stop from high speed brings the discs to red heat, and the wind takes it away again.
        v.heat += (clamp(-c.ax / 34, 0, 1) * (c.brake > 0.2 ? 1 : 0) * clamp(c.vx / 50, 0, 1.3) * (1 - v.heat) * 1.5 - v.heat * (0.2 + 0.004 * c.vx)) * dt;
        const red = clamp((v.heat - 0.22) / 0.6, 0, 1);
        v.glow.emissive.setRGB(1, 0.11 + 0.3 * red * red, 0.012 + 0.05 * red ** 3);
        v.glow.emissiveIntensity = red * 3.6;
        soil(v, c, dt);
        // Down on whichever corner has no wheel under it.
        // unless the crew have it up on their jacks, or have put a new one there.
        const up = Boolean(work) && Math.max(lf, lr) > 0.03;
        for (let w = 0; w < 4; w++) v.sag[w] += ((has[WHEELS[w]] || (work && (up || !work.off[w])) ? 0 : 1) - v.sag[w]) * Math.min(1, dt * 14);
        shod(v, c, k === player);
        // In the order of `WHEELS`.
        const lop = (v.sag[1] + v.sag[3] - v.sag[0] - v.sag[2]) * 0.07 - (CURB / 1.7) * v.curbed;
        const dip = (v.sag[2] + v.sag[3] - v.sag[0] - v.sag[1]) * 0.035;
        v.spin -= (turnF * dt) / FRONT.y;
        v.spinRear -= (turnR * dt) / REAR.y;
        const dist = eye.distanceTo(v.root.position);
        // Some slack either way, or a car at the limit would swap models back and forth.
        const seen = (dist * zoom) / sight;
        const close = seen < (v.near.visible ? swaps[0] : swaps[1]) || k === player;
        const little = !close && seen > (v.tiny.visible ? swaps[2] : swaps[3]);
        v.near.visible = close;
        v.fit.lean = !work && dist * zoom > (v.fit.lean ? 4.2 : 4.5);
        v.far.visible = !close && !little;
        v.tiny.visible = little;
        const body = close ? v.near : little ? v.tiny : v.far;
        v.hands?.(clamp(c.steer * 0.75 + c.wheel * 1.3, -1, 1), v.glad);
        // A megabyte and a half each time, and from behind the car there is no reading it.
        if (k === player && v.hands) dash.show(c, dt, dist * zoom < 2.5);
        if (close) {
          // The driver looks into the bend, and the helmet goes where the forces take it.
          const nod = clamp(c.ax * 0.0035, -0.13, 0.06);
          const side = clamp(c.ay * 0.0028, -0.12, 0.12);
          tilt.set(side, -clamp(c.steer * 0.3 + Math.atan2(c.vy, Math.max(8, c.vx)) * 0.7, -0.6, 0.6), nod);
          // And goes with what the arms do, at once, since that has a weight of its own already.
          if (v.glad) tilt.set(tilt.x + v.glad.tip, tilt.y - v.glad.turn, tilt.z + v.glad.nod);
          v.head.quaternion.slerp(lean.setFromEuler(tilt), Math.min(1, dt * (v.glad ? 22 : 7)));
          v.head.position.copy(NECK).sub(f.copy(NECK).applyQuaternion(v.head.quaternion));
        }
        // Let go from its box it squats on its driven wheels and lifts its nose, more than the springs would say, because it is what is looked at.
        const since = c.pit?.phase === 'out' ? c.pit.gone ?? 9 : 9;
        const rears = since < 1 ? 0.026 * (clamp(since / 0.12, 0, 1) - clamp((since - 0.4) / 0.6, 0, 1))  : 0;
        // And the same as the boost comes on.
        v.push = c.boosting || (v.push > 0 && v.push < 0.9) ? v.push + dt : 0;
        const shove = 0.024 * pushAt(v.push);
        lean.setFromEuler(tilt.set(v.roll + lop, 0, v.pitch + dip + rears + shove));
        for (let n = 0; n < body.children.length; n++) {
          const o = body.children[n];
          if (o.name === 'front' || o.name === 'rear') {
            const w = o.children[0] as THREE.Mesh;
            const front = o.name === 'front';
            const fast = (front ? v.spun.front : v.spun.rear).value > 0.5;
            if (close) w.geometry = front ? (fast ? wheels.frontFast : wheels.front) : fast ? wheels.rearFast : wheels.rear;
            if (close) (w.children[0] as THREE.Mesh).geometry = markOf(front ? 'front' : 'rear', v.soft[WHEELS.indexOf(o.userData.part)]);
            w.visible = work ? !work.off[WHEELS.indexOf(o.userData.part)] : has[o.userData.part as Part] > 0;
            // Into a slide the player's wheels point where the car is going, not where it is facing.
            if (front) o.rotation.y = k === player ? -clamp(c.wheel + c.steer * 0.13, -0.42, 0.42) : -c.steer * 0.16;
            const at = front ? v.spin : v.spinRear;
            w.rotation.z = w.rotation.y ? -at : at;
            // Each wheel finds its own bumps, and hangs a little when the crew lifts the car; let down again, the car goes down on its springs and they stay on the ground.
            const rest = o.name === 'front' ? FRONT.y : REAR.y;
            const end = front ? lf : lr;
            o.position.y += (rest + (w.visible ? Math.abs(Math.random() * rough * 0.9 * clamp(c.vx / 30, 0, 1)) : 0) + hung(end) - end - o.position.y) * (end ? 1 : Math.min(1, dt * 30));
          } else {
            o.quaternion.copy(lean);
            o.position.y = squash;
          }
        }
        lamps?.place(k, v.root, lean, squash, k === player);
      }
      gather(main.copy(eye));
      lamps?.shine(dt);
    },
    small(from) {
      for (let k = 0; k < views.length; k++) {
        const v = views[k];
        if (from) whole[k] = Number(k !== player && v.near.visible);
        if (!whole[k]) continue;
        v.near.visible = !from;
        v.tiny.visible = Boolean(from) && from!.distanceTo(v.root.position) > 26;
        v.far.visible = Boolean(from) && !v.tiny.visible;
      }
      gather(from ?? main);
    },
    ghost(at) {
      spirit.visible = Boolean(at);
      if (at) {
        spirit.position.set(at.x, at.y, at.z);
        spirit.rotation.y = -at.a;
      }
    },
    dispose() {
      retire(made);
    }
  };
}

/** Metres a corner may move by to make the tiny car, and for a car a few metres off its panels, its wheels, whose corners stay on the circle whichever are left, and its driver. */
const TINY = 0.06;
const [PANEL, ROUND, LIMB] = [0.022, 0.035, 0.03];

/**
 * Which corners of a shape are left with everything closer together than `cell` run into one point, for where that is less than a pixel, and the
 * triangles there still are between those. Points that face different ways or wear different paint are kept apart, so that it is lit and coloured as
 * the whole one is.
 */
function clusters(g: THREE.BufferGeometry, cell: number): { index: Uint16Array | Uint32Array; kept: Uint32Array } {
  const { position, normal, uv, color } = g.attributes;
  const n = position.count;
  /** What tells one point from another, in whole numbers: its cell, the way it faces, and its paint and shade where it has any. */
  const TELLS = 11;
  const tells = new Int32Array(n * TELLS);
  // A table of its own, for there are half a million of them, and a key and an entry for each was forty megabytes a circuit.
  const slots = new Int32Array(2 ** Math.ceil(Math.log2(Math.max(4, n * 2)))).fill(-1);
  const to = new Uint32Array(n);
  const kept = new Uint32Array(n);
  let points = 0;
  for (let k = 0; k < n; k++) {
    const o = points * TELLS;
    tells[o] = Math.round(position.getX(k) / cell);
    tells[o + 1] = Math.round(position.getY(k) / cell);
    tells[o + 2] = Math.round(position.getZ(k) / cell);
    tells[o + 3] = Math.round(normal.getX(k) * 1.2);
    tells[o + 4] = Math.round(normal.getY(k) * 1.2);
    tells[o + 5] = Math.round(normal.getZ(k) * 1.2);
    if (uv) {
      tells[o + 6] = Math.round(uv.getX(k) * 24);
      tells[o + 7] = Math.round(uv.getY(k) * 24);
    }
    if (color) {
      tells[o + 8] = Math.round(Math.sqrt(color.getX(k)) * 4);
      tells[o + 9] = Math.round(Math.sqrt(color.getY(k)) * 4);
      tells[o + 10] = Math.round(Math.sqrt(color.getZ(k)) * 4);
    }
    let h = 0;
    for (let q = 0; q < TELLS; q++) h = Math.imul(h ^ tells[o + q], 0x9e3779b1) ^ (h >>> 15);
    let s = (h ^ (h >>> 13)) & (slots.length - 1);
    for (; slots[s] >= 0; s = (s + 1) & (slots.length - 1)) {
      const p = slots[s] * TELLS;
      let q = 0;
      while (q < TELLS && tells[p + q] === tells[o + q]) q++;
      if (q === TELLS) break;
    }
    if (slots[s] < 0) {
      slots[s] = points;
      kept[points++] = k;
    }
    to[k] = slots[s];
  }
  /** Whether two of the kept ones are in one cell. */
  const near = (a: number, b: number): boolean => tells[a * TELLS] === tells[b * TELLS] && tells[a * TELLS + 1] === tells[b * TELLS + 1] && tells[a * TELLS + 2] === tells[b * TELLS + 2];
  const count = g.index ? g.index.count : position.count;
  const index = new (points > 65535 ? Uint32Array : Uint16Array)(count);
  let used = 0;
  for (let i = 0; i < count; i += 3) {
    const a = to[g.index ? g.index.getX(i) : i];
    const b = to[g.index ? g.index.getX(i + 1) : i + 1];
    const c = to[g.index ? g.index.getX(i + 2) : i + 2];
    if (!near(a, b) && !near(b, c) && !near(a, c)) {
      index[used++] = a;
      index[used++] = b;
      index[used++] = c;
    }
  }
  const out = { index: index.slice(0, used), kept: kept.slice(0, points) };
  for (const a of [index, tells, slots, to, kept]) drained(a);
  return out;
}

/** The shape that makes. */
export function clustered(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const { index, kept } = clusters(g, cell);
  const points = kept.length;
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    // As they were kept, whatever that is, so that the two can be joined.
    const own = laidOut(a);
    const list = new (own.array.constructor as Float32ArrayConstructor)(points * a.itemSize);
    for (let at = 0; at < points; at++) for (let q = 0; q < a.itemSize; q++) list[at * a.itemSize + q] = own.array[kept[at] * own.step + own.from + q];
    out.setAttribute(name, new THREE.BufferAttribute(list, a.itemSize, a.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  drained(kept);
  return out;
}

/** Lets go of what a field was made of, its materials a little later: the next field wants the same shaders, and a shader nobody holds is thrown away and compiled again. */
export function retire(made: { dispose(): void }[]): void {
  const looks = made.filter(o => o instanceof THREE.Material);
  for (const o of made) if (!(o instanceof THREE.Material)) o.dispose();
  setTimeout(() => looks.forEach(o => o.dispose()), 3000);
}

/**
 * The rain light at the back of every car. It has to be seen before the car is: drawn after the spray and hardly dimmed by the
 * weather, the bars themselves and a glow round them, all sixteen in one draw. It beats three times a second, no two cars together.
 */
function createLamps(count: number): { mesh: THREE.Mesh; look: THREE.Material; place(k: number, root: THREE.Object3D, lean: THREE.Quaternion, down: number, own: boolean): void; shine(dt: number): void; dispose(): void } {
  /** The middle of it on the car, from `car.py`. */
  const AT = new THREE.Vector3(-2.372, 0.3055, 0);
  const g = new THREE.InstancedBufferGeometry();
  // Two cards each: z says which.
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1].flatMap(z => [-1, -1, z, 1, -1, z, -1, 1, z, 1, 1, z]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
  const lot = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const [spot, turn] = [lot(), lot()];
  g.setAttribute('aSpot', spot);
  g.setAttribute('aTurn', turn);
  g.instanceCount = count;
  const look = new THREE.ShaderMaterial({
    name: 'rainlight', transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */ `attribute vec4 aSpot; attribute vec4 aTurn; varying vec3 vQ; varying float vLit;
      vec3 spun(vec3 v) { return v + 2.0 * cross(aTurn.xyz, cross(aTurn.xyz, v) + aTurn.w * v); }
      void main() {
        vec4 c = viewMatrix * vec4(aSpot.xyz, 1.0); float d = length(c.xyz);
        // Dark from in front and from the side: it is let into the back of the car.
        float seen = smoothstep(0.05, 0.45, dot(spun(vec3(-1.0, 0.0, 0.0)), cameraPosition - aSpot.xyz) / d);
        vQ = position; vLit = abs(aSpot.w) * seen / (1.0 + d * d * 0.00004);
        if (position.z < 0.5) c = viewMatrix * vec4(aSpot.xyz + spun(vec3(-0.004, position.y * 0.037, position.x * 0.039)), 1.0);
        else { float far = aSpot.w < 0.0 ? 0.13 : 0.26 + min(d * 0.013, 1.1); c.xyz *= 1.0 - 0.22 / max(d, 0.5); c.xy += position.xy * far; }
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */ `varying vec3 vQ; varying float vLit;
      void main() {
        float a;
        if (vQ.z < 0.5) { float bar = abs(fract(vQ.y * 2.0) - 0.5) * 2.0; a = 6.5 * mix(1.0 - smoothstep(0.66, 0.90, bar), 0.8, smoothstep(0.08, 0.30, fwidth(vQ.y))) * (1.0 - smoothstep(0.94, 1.0, abs(vQ.x))); }
        else { float r = length(vQ.xy); if (r > 1.0) discard; float q = 1.0 - r; a = 0.75 * q * q * q + 2.4 * pow(q, 12.0); }
        gl_FragColor = vec4(vec3(1.0, 0.006, 0.004) * a * vLit, 0.0);
      }`
  });
  const mesh = new THREE.Mesh(g, look);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  let time = 0;
  return {
    mesh, look,
    place(k, root, lean, down, own) {
      p.copy(AT).applyQuaternion(lean).setY(p.y + down).applyQuaternion(root.quaternion).add(root.position);
      q.copy(root.quaternion).multiply(lean);
      const beat = (time * 3 + k * 0.381) % 1;
      const lit = !root.visible ? 0 : 0.14 + 0.86 * clamp(Math.min(beat, 0.58 - beat) * 9, 0, 1);
      // Negative: the player's own, which is always in view and glows less widely.
      spot.setXYZW(k, p.x, p.y, p.z, own ? -lit * 0.8 : lit);
      turn.setXYZW(k, q.x, q.y, q.z, q.w);
    },
    shine(dt) {
      time = (time + dt) % 1000;
      spot.needsUpdate = turn.needsUpdate = true;
    },
    dispose: () => g.dispose()
  };
}

/** Gloves in the brighter of the helmet's two colours, so that the hands show against the cockpit. */
const gloves = (lid: [string, string]): THREE.Color => {
  const [a, b] = lid.map(c => new THREE.Color(c));
  const best = a.r + a.g + a.b > b.r + b.g + b.b ? a : b;
  return best.multiplyScalar(0.8).lerp(new THREE.Color(0.3, 0.3, 0.3), 0.12);
};

/**
 * The steering wheel, and the driver's arms on it. The hands are part of the wheel: they never slip on it or leave it. The
 * wrist goes where the hand takes it, the elbow finds its own place, and what the hand turns is shared out along the
 * forearm. The joints are those of `scripts/grandprix/arms.py`, for the arm on the car's left.
 */
function createHands(keep: <T extends { dispose(): void }>(o: T) => T, wheel: THREE.BufferGeometry, sleeves: THREE.BufferGeometry, material: THREE.Material, bending: THREE.Material): { group: THREE.Group; arms: THREE.Object3D; turn(steer: number, glad?: GladPose | null): void } {
  const HUB = new THREE.Vector3(0.335, 0.535, 0);
  /** Along the column, away from the driver. */
  const COLUMN = new THREE.Vector3(Math.cos(0.41888), -Math.sin(0.41888), 0);
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.position.copy(HUB);
  const rim = new THREE.Mesh(wheel, material);
  rim.position.copy(HUB).negate();
  rim.receiveShadow = true;
  pivot.add(rim);
  group.add(pivot);

  // Four bones to an arm: upper, near and far forearm, hand. The model gives all but the second, which is what is left.
  const part = sleeves.getAttribute('_arm');
  const at = sleeves.getAttribute('position');
  const which = new Uint8Array(at.count * 4);
  const much = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) {
    const first = at.getZ(i) < 0 ? 0 : 4;
    const w = [part.getX(i), 0, part.getY(i), part.getZ(i)];
    w[1] = Math.max(0, 1 - w[0] - w[2] - w[3]);
    const sum = w[0] + w[1] + w[2] + w[3];
    for (let k = 0; k < 4; k++) {
      which[i * 4 + k] = first + k;
      much[i * 4 + k] = w[k] / sum;
    }
  }
  // Of the hand, the fingers have bones of their own, after the eight of the arms.
  for (let i = 0; i < at.count; i++) {
    const held = much[i * 4 + 3];
    if (held < 0.9) continue;
    const [one, two, share] = boneOf(at.getX(i), at.getY(i), Math.abs(at.getZ(i)));
    if (one < 0) continue;
    const first = 8 + (at.getZ(i) < 0 ? 0 : FINGERS);
    which[i * 4] = first + one;
    which[i * 4 + 1] = two < 0 ? which[i * 4 + 3] : first + two;
    much.set([share, 1 - share, 0, 0], i * 4);
  }
  sleeves.deleteAttribute('_arm');
  sleeves.setAttribute('skinIndex', new THREE.BufferAttribute(which, 4));
  sleeves.setAttribute('skinWeight', new THREE.BufferAttribute(much, 4));
  const bones = Array.from({ length: 8 + 2 * FINGERS }, () => new THREE.Bone());
  for (const b of bones) b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false;
  const mesh = new THREE.SkinnedMesh(sleeves, bending);
  mesh.bind(keep(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()))), new THREE.Matrix4());
  // The bones move in the car's own space, where the numbers are small and nothing trembles.
  mesh.bindMode = 'detached';
  mesh.frustumCulled = false;
  // At arm's length one step of the shadow map is as wide as a finger: they are lit without it.
  mesh.receiveShadow = false;
  group.add(mesh);

  const arms = [-1, 1].map((side, k) => {
    const shoulder = new THREE.Vector3(-0.135, 0.545, 0.178 * side);
    const elbow = new THREE.Vector3(ELBOW[0], ELBOW[1], ELBOW[2] * side);
    const wrist = new THREE.Vector3(WRIST[0], WRIST[1], WRIST[2] * side);
    const way = wrist.clone().sub(shoulder).normalize();
    const pole = elbow.clone().sub(shoulder);
    pole.addScaledVector(way, -pole.dot(way)).normalize();
    const [along, thumb, palm] = [LAID.along, LAID.thumb, LAID.palm].map(p => new THREE.Vector3(p[0], p[1], p[2] * side));
    return {
      side, laid: new THREE.Matrix4().makeBasis(along, thumb, palm).transpose(), fingers: createFingers(side as -1 | 1), tips: bones.slice(8 + k * FINGERS, 8 + (k + 1) * FINGERS),
      shoulder, elbow, wrist, pole, bones: bones.slice(k * 4, k * 4 + 4), long: [shoulder.distanceTo(elbow), elbow.distanceTo(wrist)]
    };
  });
  const wrist = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const way = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const swing = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const share = new THREE.Quaternion();
  const REST = new THREE.Quaternion();
  const ONE = new THREE.Vector3(1, 1, 1);
  /** Turned by `q` about a joint that has gone from `a` to `b`. */
  const set = (bone: THREE.Bone, q: THREE.Quaternion, a: THREE.Vector3, b: THREE.Vector3): void => {
    from.copy(a).applyQuaternion(q);
    bone.matrixWorld.compose(to.copy(b).sub(from), q, ONE);
  };
  let was = NaN;
  let rested = false;
  const [free, root] = [new THREE.Quaternion(), new THREE.Vector3()];
  const [along, thumb, palm] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const [axes, spun] = [new THREE.Matrix4(), new THREE.Matrix4()];
  return {
    group,
    arms: mesh,
    turn(steer, glad = null) {
      if (steer === was && !glad && rested) return;
      was = steer;
      rested = !glad;
      pivot.quaternion.setFromAxisAngle(COLUMN, steer * 0.8);
      for (let n = 0; n < 2; n++) {
        const arm = arms[n];
        const up = glad?.arms[n];
        const off = up?.off ?? 0;
        wrist.copy(arm.wrist).sub(HUB).applyQuaternion(pivot.quaternion).add(HUB);
        root.copy(arm.shoulder);
        if (up && off) {
          wrist.lerp(from.set(up.x, up.y, up.z * arm.side), off);
          // Half of an arm in the air is the shoulder's doing: up, forward, and in towards the neck.
          root.add(from.set(0.055, 0.06, -0.018 * arm.side).multiplyScalar(up.lift * off));
        }
        const [a, b] = arm.long;
        way.subVectors(wrist, root);
        const far = Math.min(way.length(), (a + b) * 0.999);
        way.normalize();
        // Out of reach is out of reach.
        wrist.copy(root).addScaledVector(way, far);
        const run = (a * a - b * b + far * far) / (2 * far);
        pole.copy(arm.pole);
        if (up && off) pole.lerp(from.set(up.ex, up.ey, up.ez * arm.side), off);
        pole.addScaledVector(way, -pole.dot(way)).normalize();
        elbow.copy(root).addScaledVector(way, run).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - run * run)));
        swing.setFromUnitVectors(from.subVectors(arm.elbow, arm.shoulder).normalize(), to.subVectors(elbow, root).normalize());
        set(arm.bones[0], swing, arm.shoulder, root);
        way.subVectors(wrist, elbow).normalize();
        free.copy(pivot.quaternion);
        if (up && off) {
          // Off the wheel the hand goes on from the forearm, its palm as near as may be to where it is asked to face, and gives at the wrist.
          palm.set(up.px, up.py, up.pz * arm.side);
          palm.addScaledVector(way, -palm.dot(way)).normalize();
          along.copy(way).multiplyScalar(Math.cos(up.flex)).addScaledVector(palm, Math.sin(up.flex));
          palm.addScaledVector(along, -palm.dot(along)).normalize();
          thumb.crossVectors(palm, along).multiplyScalar(-arm.side);
          along.multiplyScalar(Math.cos(up.side)).addScaledVector(thumb, Math.sin(up.side));
          thumb.crossVectors(palm, along).multiplyScalar(-arm.side);
          free.slerp(twist.setFromRotationMatrix(spun.multiplyMatrices(axes.makeBasis(along, thumb, palm), arm.laid)), off);
        }
        swing.setFromUnitVectors(from.subVectors(arm.wrist, arm.elbow).normalize(), way);
        // What is left of the hand's turn once the forearm has swung, about the forearm itself.
        twist.copy(free).multiply(share.copy(swing).invert());
        const about = twist.x * way.x + twist.y * way.y + twist.z * way.z;
        twist.set(way.x * about, way.y * about, way.z * about, twist.w).normalize();
        set(arm.bones[1], share.copy(REST).slerp(twist, 0.2).multiply(swing), arm.elbow, elbow);
        set(arm.bones[2], share.copy(REST).slerp(twist, 0.75).multiply(swing), arm.wrist, wrist);
        set(arm.bones[3], free, arm.wrist, wrist);
        // On the rim they are shut, whatever the rest of it says.
        arm.fingers(arm.bones[3].matrixWorld, arm.tips, up ? up.open * off : 0, up ? up.point * off : 0, off);
      }
    }
  };
}
/** Where the joints are with the wheel straight, printed by arms.py: forward, up, and out from the middle. */
const ELBOW = [0.0698, 0.3838, 0.2044];
const WRIST = [0.2765, 0.5428, 0.1795];

/** The instruments as a picture, laid across their glass as the driver sees them. */
function dashUv(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set([(p.getZ(i) - min.z) / (max.z - min.z), (p.getY(i) - min.y) / (max.y - min.y)], i * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Shift lights, revs, gear and speed: liquid crystal and lamps, redrawn a dozen times a second while somebody can `read` them, and left alone otherwise. */
function createDash(): { texture: THREE.CanvasTexture; show(c: Racer, dt: number, read: boolean): void } {
  const W = 1024;
  const H = 372;
  const sheet = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return [c, c.getContext('2d')!];
  };
  const [canvas, g] = sheet();
  const [still, b] = sheet();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const DARK = '#10160f';
  const GHOST = 'rgba(24,34,20,.075)';
  // Seven bars to a figure, mitred, leaning a little: which are lit for each of the ten.
  const LIT = [0x77, 0x24, 0x5d, 0x6d, 0x2e, 0x6b, 0x7b, 0x25, 0x7f, 0x6f];
  const figure = (q: CanvasRenderingContext2D, n: number, x: number, y: number, w: number, h: number, t: number, ink: string): void => {
    q.save();
    q.transform(1, 0, -0.09, 1, x + 0.09 * (y + h), y);
    q.fillStyle = ink;
    const e = t * 0.09;
    const bar = (x0: number, y0: number, long: number, up: boolean): void => {
      q.save();
      q.translate(x0, y0);
      if (up) q.rotate(Math.PI / 2);
      q.beginPath();
      q.moveTo(e, 0);
      for (const [px, py] of [[t / 2, -t / 2], [long - t / 2, -t / 2], [long - e, 0], [long - t / 2, t / 2], [t / 2, t / 2]]) q.lineTo(px, py);
      q.fill();
      q.restore();
    };
    const m = LIT[n];
    if (m & 1) bar(0, 0, w, false);
    if (m & 2) bar(0, 0, h / 2, true);
    if (m & 4) bar(w, 0, h / 2, true);
    if (m & 8) bar(0, h / 2, w, false);
    if (m & 16) bar(0, h / 2, h / 2, true);
    if (m & 32) bar(w, h / 2, h / 2, true);
    if (m & 64) bar(0, h, w, false);
    q.restore();
  };
  const number = (q: CanvasRenderingContext2D, n: number, places: number, x: number, y: number, w: number, h: number, t: number, ghost: boolean): void => {
    for (let k = 0; k < places; k++) {
      const at = x + (places - 1 - k) * (w + t * 1.75);
      if (ghost) figure(q, 8, at, y, w, h, t, GHOST);
      else if (k === 0 || n >= 10 ** k) figure(q, Math.floor(n / 10 ** k) % 10, at, y, w, h, t, DARK);
    }
  };
  // What never changes: the glass, its shaded edge, the scale and the small print.
  b.fillStyle = '#08090a';
  b.fillRect(0, 0, W, H);
  const [LX, LY, LW, LH] = [22, 18, W - 44, H - 112];
  const glass = b.createLinearGradient(0, LY, 0, LY + LH);
  glass.addColorStop(0, '#7f9072');
  glass.addColorStop(0.12, '#97a888');
  glass.addColorStop(1, '#a2b192');
  b.fillStyle = glass;
  b.fillRect(LX, LY, LW, LH);
  b.fillStyle = 'rgba(8,14,6,.32)';
  b.fillRect(LX, LY, LW, 5);
  b.fillRect(LX, LY, 4, LH);
  type Spot = [x: number, y: number, w: number, h: number, thick: number];
  const SPEED: Spot = [172, LY + 130, 50, 94, 14];
  const GEAR: Spot = [500, LY + 118, 72, 118, 20];
  const BOOST: Spot = [708, LY + 138, 44, 84, 13];
  const REVS = 46;
  const step = (LW - 44) / REVS;
  // The bars grow as the engine comes on song.
  const bar = (k: number): [number, number, number, number] => [LX + 22 + k * step, LY + 62 - 20 - 26 * Math.min(1, (k / REVS) ** 1.5 * 1.25), step - 4, 20 + 26 * Math.min(1, (k / REVS) ** 1.5 * 1.25)];
  b.fillStyle = GHOST;
  for (let k = 0; k < REVS; k++) b.fillRect(...bar(k));
  b.fillStyle = DARK;
  b.textAlign = 'center';
  b.textBaseline = 'alphabetic';
  b.font = '700 21px Arial, sans-serif';
  for (let k = 0; k <= 7; k++) {
    const x = LX + 22 + (k / 7) * (LW - 44);
    b.fillRect(x - 1.5, LY + 65, 3, 7);
    b.fillText(String(k * 2), clamp(x, LX + 26, LX + LW - 26), LY + 91);
  }
  b.font = '700 24px Arial, sans-serif';
  b.fillText('KM/H', 278, LY + LH - 8);
  b.fillText('BOOST', 774, LY + LH - 8);
  // Kept well inside, where neither the rim nor a thumb covers a figure.
  number(b, 0, 3, ...SPEED, true);
  number(b, 0, 1, ...GEAR, true);
  number(b, 0, 2, ...BOOST, true);
  let age = 0;
  let blank = true;
  return {
    texture,
    show(c, dt, read) {
      age += dt;
      if (!blank && (!read || age < 0.08)) return;
      age = 0;
      blank = false;
      const revs = clamp((c.rpm - IDLE) / (REDLINE - IDLE), 0, 1);
      g.drawImage(still, 0, 0);
      for (let k = 0; k < 10; k++) {
        const on = revs > 0.62 + k * 0.036;
        const x = 80 + k * 96;
        const colour = k < 4 ? '#35f06a' : k < 8 ? '#ffc021' : '#ff3524';
        g.fillStyle = '#23262a';
        g.beginPath();
        g.arc(x, 328, 27, 0, 7);
        g.fill();
        if (on) {
          const lit = g.createRadialGradient(x, 328, 2, x, 328, 23);
          lit.addColorStop(0, '#fffef0');
          lit.addColorStop(0.45, colour);
          lit.addColorStop(1, colour);
          g.fillStyle = lit;
        } else g.fillStyle = k < 4 ? '#0c2413' : k < 8 ? '#2b2109' : '#2c0c09';
        g.beginPath();
        g.arc(x, 328, 21, 0, 7);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,.22)';
        g.beginPath();
        g.ellipse(x - 5, 319, 9, 5, -0.4, 0, 7);
        g.fill();
      }
      g.fillStyle = DARK;
      for (let k = 0; k < Math.round(revs * REVS); k++) g.fillRect(...bar(k));
      number(g, Math.round(Math.hypot(c.vx, c.vy) * 3.6), 3, ...SPEED, false);
      if (c.vx < 0.5 && c.pit) {
        // Neutral: an n on the bars there are.
        g.fillStyle = DARK;
        g.font = '900 170px "Arial Narrow", Impact, sans-serif';
        g.textAlign = 'center';
        g.fillText('N', 512, LY + LH - 18);
      } else number(g, c.gear, 1, ...GEAR, false);
      number(g, Math.min(99, Math.round(c.boost * 100)), 2, ...BOOST, false);
      texture.needsUpdate = true;
    }
  };
}

/** From here on along the sheet the ink is that of the softer set: whole turns, so that the lettering is where it was. */
const RED = 8;

/** The outer face of a wheel: a ring on the straight of the sidewall for the lettering to run round, and a dish where the spokes are, for when they blur. */
export function sidewall(R: number, half: number, soft = false): THREE.BufferGeometry {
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
        uv.push((k / N) * 2 + (soft ? RED : 0), v);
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

/** Paint on rubber: sharp when the wheel is still, drawn out along the turn as it gathers speed. */
function sidewallInk(mats: Surfaces, map: THREE.Texture, rain: boolean, spin: { value: number }, soil?: THREE.Vector4): THREE.MeshStandardMaterial {
  const bare = new THREE.MeshStandardMaterial({ name: rain ? 'letters-rain' : 'letters', roughness: 0.62, side: THREE.DoubleSide, forceSinglePass: true });
  // Mud covers the lettering as it does the wall.
  Object.assign(bare.userData, { dirt: { value: soil ?? new THREE.Vector4() }, round: true });
  const m = glazed(mats.car(bare, false, false));
  const before = m.onBeforeCompile;
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { ink: { value: map }, spin });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D ink; uniform float spin;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float cover = 0.0;
        if (vUv.y < 0.0) {
          cover = -vUv.y * smoothstep(0.15, 0.5, spin);
          diffuseColor.rgb = vec3(0.100, 0.098, 0.094);
        } else {
          float reach = min(spin, 3.14159) / 3.14159;
          // Each tap covers its share of the smear, and none of the height.
          vec2 dx = dFdx(vUv), dy = dFdy(vUv);
          for (int k = 0; k < 16; k++) cover += textureGrad(ink, vUv + vec2(((float(k) + 0.5) / 16.0 - 0.5) * reach, 0.0), vec2(max(length(vec2(dx.x, dy.x)), reach / 16.0), 0.0), vec2(0.0, length(vec2(dx.y, dy.y)))).a;
          cover *= 0.92 / 16.0;
          vec3 mark = ${rain ? 'vec3(0.10, 0.34, 0.86)' : 'vec3(0.80, 0.72, 0.52)'};
          if (vUv.x > ${(RED / 2).toFixed(1)}) {
            // A ring along the outer edge, as sharp as the picture allows and never thinner than it can show.
            float soft = max(length(vec2(dx.y, dy.y)), 0.01);
            cover = max(cover, 0.96 * smoothstep(0.80 - soft, 0.80 + soft, vUv.y));
            mark = vec3(0.86, 0.035, 0.022);
          }
          diffuseColor.rgb = mark * (0.82 + 0.3 * texture2D(detail, vUv * vec2(3.0, 0.6)).b);
        }`)
      .replace(OWN_ALPHA, 'gl_FragColor.a = cover;');
  };
  return m;
}

/** The maker's name, invented like the rest: tall letters set round the wall, a thin ring, and the small print. */
function tyreLetters(rain: boolean): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Up on the sheet is out from the axle; half a turn of a wheel is fourteen times as long as the wall is high.
  const word = (s: string, x: number, h: number, wide: number, gap: number): void => {
    g.font = `900 ${h * 1.38}px "Arial Black", "Helvetica Neue", Impact, sans-serif`;
    const all = [...s].map(q => g.measureText(q).width * wide + gap);
    let at = x - all.reduce((a, b) => a + b, 0) / 2;
    [...s].forEach((q, k) => {
      g.save();
      g.translate(at + all[k] / 2, 84);
      g.scale(wide, 1);
      g.fillText(q, 0, 4);
      g.restore();
      at += all[k];
    });
  };
  word('CORDA', 560, 92, 1.45, 34);
  word(rain ? 'PIOGGIA' : 'STRADALE', 1590, 46, 1.35, 16);
  g.fillRect(1168, 80, 60, 7);
  g.fillRect(1952, 80, 60, 7);
  const t = painted(new THREE.CanvasTexture(c));
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** What is engraved on the steering wheel's spider (the upper half of the sheet), and its badge. */
function wheelPrint(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d')!;
  // Two tenths of a metre across the sheet.
  const X = (m: number): number => (0.5 + m / 0.2) * 1024;
  const Y = (m: number): number => (0.25 - (m + 0.029) / 0.2) * 1024;
  g.fillStyle = '#e8e6df';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const say = (s: string, x: number, y: number, h: number): void => {
    g.font = `700 ${h}px "Arial Narrow", Arial, sans-serif`;
    g.fillText(s, X(x), Y(y));
  };
  say('RADIO', -0.0185, -0.0555, 17);
  say('N', -0.0440, 0.0265, 22);
  say('O/T', 0.0440, 0.0265, 20);
  say('MIX', -0.0335, -0.0278, 0);
  say('A', -0.0165, -0.0455, 17);
  say('B', 0.0165, -0.0455, 17);
  g.strokeStyle = 'rgba(232,230,223,.55)';
  g.lineWidth = 2;
  // The badge, in the lower right quarter.
  g.save();
  g.translate(768, 768);
  g.beginPath();
  g.arc(0, 0, 250, 0, 7);
  g.fillStyle = '#b5121b';
  g.fill();
  g.beginPath();
  g.arc(0, 0, 232, 0, 7);
  g.fillStyle = '#efc21a';
  g.fill();
  g.beginPath();
  g.arc(0, 0, 214, 0, 7);
  g.fillStyle = '#b5121b';
  g.fill();
  g.fillStyle = '#efc21a';
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.moveTo(-120 + k * 74, 96);
    g.lineTo(-52 + k * 74, 96);
    g.lineTo(18 + k * 74, -34);
    g.lineTo(-50 + k * 74, -34);
    g.fill();
  }
  g.font = 'italic 900 78px "Arial Black", Impact, sans-serif';
  g.fillText('SETTA', 0, -96, 330);
  g.restore();
  const t = painted(new THREE.CanvasTexture(c));
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Longitude and latitude round the helmet's own middle. */
function wrapHelmet(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = source.clone();
  g.computeBoundingBox();
  const c = g.boundingBox!.getCenter(new THREE.Vector3());
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - c.x;
    const y = p.getY(i) - c.y;
    const z = p.getZ(i) - c.z;
    uv[i * 2] = Math.abs(Math.atan2(z, x)) / Math.PI;
    uv[i * 2 + 1] = 0.5 + Math.asin(clamp(y / (Math.hypot(x, y, z) || 1), -1, 1)) / Math.PI;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.deleteAttribute('color');
  return g;
}

function helmet([shell, stripe]: [string, string]): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = shell;
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = stripe;
  g.fillRect(0, 78, 128, 17);
  g.fillRect(0, 160, 128, 15);
  g.beginPath();
  g.moveTo(74, 95);
  g.lineTo(104, 95);
  g.lineTo(84, 160);
  g.lineTo(54, 160);
  g.fill();
  const t = painted(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function contactShadow(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  // Alpha only: a soft body with a darker patch under each tyre.
  const soft = (x: number, y: number, rx: number, ry: number, a: number): void => {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    f.addColorStop(0, `rgba(0,0,0,${a})`);
    f.addColorStop(0.55, `rgba(0,0,0,${a * 0.72})`);
    f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const X = (m: number): number => 128 + (m / 5.6) * 256;
  const Y = (m: number): number => 64 + (m / 2.9) * 128;
  for (const x of [-1.2, -0.4, 0.3, 1]) soft(X(x), 64, 50, 40, 0.74);
  soft(X(2.1), 64, 22, 40, 0.4);
  for (const [x, z] of [[1.42, 0.86], [1.42, -0.86], [-1.5, 0.8], [-1.5, -0.8]]) soft(X(x), Y(z), 21, 15, 0.98);
  return new THREE.CanvasTexture(c);
}
