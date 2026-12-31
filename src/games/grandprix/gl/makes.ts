/** What a car is made of, apart from its paint: the colour, finish and pattern of each material, and how the parts of the model are laid into one shape with all of that at its corners. */
import * as THREE from 'three';
import type { CarPart } from './assets';
import { joined } from './bodies';
import { over } from './slim';

/** What a surface is made of, for the patterns in `patterned`: the pattern coordinates come with the model, in metres unless said. */
export const PLAIN = 0, CARBON = 1, TYRE = 2, SUEDE = 3, CLOTH = 4, GLOVE = 5, WEB = 6, PIPE = 7, PRINT = 8, CORE = 9, CAST = 10, SATIN = 11, DISC = 12, ROD = 13;
/** Of a wheel's spokes: it is only a number to tell them by, and one far enough from the rim's for `clusters` in bodies.ts not to run the two together. */
export const SPOKE = 14;
/** A wheel with its spokes at the end of its index, and `userData.spokes` of it theirs, so that a draw may leave them off. */
export function spokesLast(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { array } = g.index!;
  const { color } = g.attributes;
  const spokes: number[] = [];
  let at = 0;
  for (let k = 0; k < array.length; k += 3) {
    const [a, b, c] = [array[k], array[k + 1], array[k + 2]];
    if (Math.round(color.getW(a) * 255) === SPOKE) spokes.push(a, b, c);
    else for (const v of [a, b, c]) array[at++] = v;
  }
  array.set(spokes, at);
  g.userData.spokes = spokes.length;
  return g;
}

/** Colour, roughness, metalness and make of everything that is not team paint. */
const LOOK: Record<string, [number, number, number, number, number, number]> = {
  carbon: [0.020, 0.020, 0.022, 0.34, 0, CARBON], lining: [0.020, 0.018, 0.016, 0.55, 0, CARBON], dark: [0.004, 0.004, 0.004, 0.9, 0, PLAIN], shell: [0.016, 0.016, 0.017, 0.52, 0, SATIN],
  metal: [0.42, 0.42, 0.44, 0.33, 0.9, PLAIN], alloy: [0.55, 0.55, 0.57, 0.30, 0.8, PLAIN], cast: [0.165, 0.160, 0.148, 0.50, 0.55, CAST], pipe: [0.36, 0.31, 0.27, 0.34, 0.9, PIPE],
  arm: [0.026, 0.026, 0.028, 0.28, 0, ROD], rubber: [0.018, 0.018, 0.018, 0.72, 0, PLAIN], nut: [0.62, 0.33, 0.03, 0.3, 0.75, PLAIN], stripe: [0.72, 0.52, 0.02, 0.45, 0, PLAIN], go: [0.01, 0.24, 0.05, 0.4, 0, PLAIN],
  pad: [0.02, 0.02, 0.023, 0.95, 0, SATIN], web: [0.012, 0.03, 0.16, 0.72, 0, WEB], lamp: [0.4, 0.004, 0.004, 0.3, 0, PLAIN], clear: [0.05, 0.055, 0.06, 0.04, 0, PLAIN], mirror: [0.8, 0.85, 0.9, 0.05, 1, PLAIN],
  tyre: [0.040, 0.039, 0.038, 0.66, 0, TYRE], rim: [0.125, 0.122, 0.118, 0.36, 0.45, PLAIN], spoke: [0.115, 0.112, 0.108, 0.40, 0.4, SPOKE], suit: [0.5, 0.03, 0.03, 0.85, 0, CLOTH],
  visor: [0.02, 0.015, 0.03, 0.06, 0.7, PLAIN], glove: [0.045, 0.045, 0.05, 0.85, 0, GLOVE], suede: [0.020, 0.019, 0.019, 0.95, 0, SUEDE], print: [0.012, 0.012, 0.013, 0.42, 0.2, PRINT], core: [0.09, 0.09, 0.09, 0.5, 0.6, CORE],
  disc: [0.05, 0.05, 0.055, 0.42, 0.35, DISC], white: [0.62, 0.62, 0.6, 0.8, 0, CLOTH], dash: [0.008, 0.008, 0.009, 0.2, 0, PLAIN]
};

/** Steps to a metre of a pattern: as fine as the model has it, and two bytes reach eight metres either way. */
const GRAIN = 4096;
/** In a dyed one's first copy: which of the dyes a corner is to have, over and above its make. */
const DYE = 16;

/**
 * Merges the parts that are not `skip`, with their colours, finishes and makes in the vertices. `soften` lets light back into the baked shade.
 * All of it is kept small, for there are a dozen of these to a field: the colour in two bytes each, with the make in its cover, the finish in one
 * and the pattern in steps of a quarter of a millimetre (`patterned` reads them back).
 */
export function merge(parts: CarPart[], skip: string[], tint: Record<string, THREE.Color> = {}, soften = 0, dyes: readonly string[] = []): THREE.BufferGeometry | null {
  const list = parts.filter(p => !skip.includes(p.material));
  if (!list.length) return null;
  const total = list.reduce((n, p) => n + p.geometry.attributes.position.count, 0);
  const col = new Uint16Array(total * 4);
  const fin = new Uint8Array(total * 4);
  const make = new Int16Array(total * 2);
  const small = (v: number): number => Math.round(Math.min(1, v) * 65535);
  let at = 0;
  // What the model has beyond what is worked out here goes across as it is, in a cover of its own and not in a copy.
  const covers = list.map(({ geometry, material }) => {
    const look = LOOK[material] ?? LOOK.carbon;
    const { uv, color: ao, ...rest } = geometry.attributes;
    const dye = dyes.indexOf(material) + 1;
    const c = dye ? WHITE : tint[material];
    const [r, g, b] = c ? [c.r, c.g, c.b] : look;
    const is = (look[5] + dye * DYE) * 257;
    for (let i = 0; i < geometry.attributes.position.count; i++, at++) {
      const o = ao && material !== 'mirror' ? ao.getX(i) + (1 - ao.getX(i)) * soften : 1;
      col[at * 4] = small(r * o);
      col[at * 4 + 1] = small(g * o);
      col[at * 4 + 2] = small(b * o);
      col[at * 4 + 3] = is;
      fin[at * 4] = Math.round(look[3] * 255);
      fin[at * 4 + 1] = Math.round(look[4] * 255);
      make[at * 2] = Math.round(uv.getX(i) * GRAIN);
      // The exporter turned the sheet over.
      make[at * 2 + 1] = Math.round((1 - uv.getY(i)) * GRAIN);
    }
    const cover = new THREE.BufferGeometry();
    cover.setIndex(geometry.index);
    for (const [name, a] of Object.entries(rest)) cover.setAttribute(name, a);
    return cover;
  });
  const all = joined(covers);
  all.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  all.setAttribute('aFin', new THREE.BufferAttribute(fin, 4, true));
  all.setAttribute('aMake', new THREE.BufferAttribute(make, 2));
  return all;
}
const WHITE = new THREE.Color(1, 1, 1);

/**
 * One shape in many colours: what the parts make, put through `then`, and after that as often as asked for with other colours for some of its materials.
 * All of them share everything but the colour.
 */
export function dyed(parts: CarPart[], skip: string[], then: (g: THREE.BufferGeometry) => THREE.BufferGeometry, soften = 0): (tint: Record<string, THREE.Color>) => THREE.BufferGeometry {
  const dyes = [...new Set(parts.map(p => p.material))].filter(m => ['suit', 'glove', 'helmet'].includes(m) && !skip.includes(m));
  // First in white, with the shade on it and which of them it is to have.
  const base = then(merge(parts, skip, {}, soften, dyes)!);
  const plain = Uint16Array.from(base.getAttribute('color').array);
  base.deleteAttribute('color');
  return tint => {
    const own = over(base, 'color');
    const col = Uint16Array.from(plain);
    for (let k = 0; k < col.length; k += 4) {
      const is = plain[k + 3] / 257;
      const dye = Math.floor(is / DYE);
      if (!dye) continue;
      const { r, g, b } = tint[dyes[dye - 1]];
      col[k] = Math.round(plain[k] * Math.min(1, r));
      col[k + 1] = Math.round(plain[k + 1] * Math.min(1, g));
      col[k + 2] = Math.round(plain[k + 2] * Math.min(1, b));
      col[k + 3] = (is % DYE) * 257;
    }
    own.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    return own;
  };
}

/** What a team has its steering wheel made like: the thread of the seam round the rim, and the plate in the middle. */
export interface Taste {
  thread: THREE.Color;
  plate: THREE.Color;
}

/**
 * Weaves, stitches, scuffs and stains, worked out where they are seen instead of painted on a sheet: they stay sharp at
 * arm's length and fade out before they can shimmer. `rain` cuts the tyres. With `many` it is for shapes drawn many at once (`wheels.ts`), each of which
 * says for itself how far it turns while the shutter is open, and how hot it is. `taste` is for what is looked at from the seat: a finer cloth,
 * and what a team has its steering wheel made like. `dots` is how many of them the picture is high: a wishbone is drawn no thinner than one, or it is a row of dashes that run along it.
 */
export function patterned<T extends THREE.Material>(m: T, print: THREE.Texture, rain: boolean, { many = false, taste, dots = { value: 900 } }: { many?: boolean; taste?: Taste; dots?: { value: number } } = {}): T {
  const tow = taste ? '0.0029' : '0.0062';
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.customProgramCacheKey = () => `${key.call(m)}-made${rain ? '-rain' : ''}${many ? '-many' : ''}${taste ? '-seat' : ''}`;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { print: { value: print }, dots }, taste && { thread: { value: taste.thread }, plate: { value: taste.plate } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aMake; uniform float dots; varying vec2 vQ; centroid varying float vMake; varying vec3 vAt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvQ = aMake / ${GRAIN.toFixed(1)}; vMake = color.a * 255.0; vAt = position;
if (abs(vMake - ${ROD}.0) < 0.5) { float dot_ = -(modelViewMatrix * vec4(position, 1.0)).z / (dots * projectionMatrix[1][1]); transformed += normal * clamp(dot_ - 0.0038, 0.0, 0.02); }${many ? `\n// Too fast to be seen one by one: all of a spoke in one point, which is nothing to draw.\nif (aOwn.x > 0.5 && abs(vMake - ${SPOKE}.0) < 0.5) transformed = vec3(0.0);` : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec2 vQ; centroid varying float vMake; varying vec3 vAt; uniform sampler2D print;
        ${taste ? 'uniform vec3 thread, plate;' : ''}
        ${many ? '#define spin vOwn.x' : 'const float spin = 0.0;'}
        float fall(float a, float b, float x) { return 1.0 - smoothstep(a, b, x); }
        float band(float x, float at, float w) { return fall(w * 0.35, w, abs(x - at)); }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float high = 0.0, finish = 1.0, fuzz = 0.0, sooty = 0.0, ember = 0.0;
        float px = max(length(dFdx(vQ)), length(dFdy(vQ))), far = max(length(dFdx(vAt)), length(dFdy(vAt)));
        int make = int(vMake + 0.5);
        if (make == ${CARBON}) {
          // Two over, two under, each tow catching the light its own way: a broad cloth, which can be read from two or three metres, and a fine one under the driver's nose.
          vec2 c = vQ / ${tow}; vec2 id = floor(c), f = fract(c) - 0.5;
          float over = step(2.0, mod(id.x + id.y, 4.0)), seen = 1.0 - smoothstep(0.18, 0.55, px / ${tow});
          float along = dot(normalize(vViewPosition), normalize(over > 0.5 ? dFdx(vViewPosition) + 1e-6 : dFdy(vViewPosition) + 1e-6));
          diffuseColor.rgb *= mix(1.0, mix(${taste ? '0.72, 1.36' : '0.55, 1.75'}, over) * (0.8 + 0.7 * abs(along)), seen);
          high = seen * ${taste ? '0.00008' : '0.00026'} * (over > 0.5 ? 1.0 - 3.0 * f.x * f.x : 1.0 - 3.0 * f.y * f.y);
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
          float stitch = fall(0.26, 0.34, cell) * fall(0.085, 0.125, abs(off));
          diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.6 * seam), ${taste ? 'thread' : 'vec3(0.42, 0.41, 0.38)'}, stitch * seen);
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
          diffuseColor.rgb = mix(${taste ? '(vQ.x > 0.5 ? diffuseColor.rgb : plate)' : 'diffuseColor.rgb'} * (0.8 + 0.5 * brush), ink.rgb * vColor.r / 0.012, ink.a);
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
      .replace('#include <lights_physical_fragment>', `${many ? 'totalEmissiveRadiance += vec3(1.0, 0.11 + 0.3 * vOwn.w * vOwn.w, 0.012 + 0.05 * vOwn.w * vOwn.w * vOwn.w) * 3.6 * vOwn.w * ember;' : ''}\nmetalnessFactor *= 1.0 - sooty;\nroughnessFactor = clamp(roughnessFactor * finish, 0.04, 1.0);\n#include <lights_physical_fragment>`)
      // The sun runs along a black rod as a line thinner than a pixel, which is so bright that whichever pixels it falls in are white and the rest are not.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nif ((make <= ${CARBON} || make == ${ROD}) && metalnessFactor < 0.1) reflectedLight.directSpecular /= 1.0 + 5.0 * reflectedLight.directSpecular;`);
  };
  return m;
}

/** What `mats.car` ends every shader with, to be replaced where the alpha means something else. */
export const OWN_ALPHA = /gl_FragColor\.a = [^;]+;/;

/** Seen through or read against what is behind it, without touching the alpha the motion blur reads. */
export function glazed<T extends THREE.Material>(m: T): T {
  m.transparent = true;
  m.depthWrite = false;
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}
