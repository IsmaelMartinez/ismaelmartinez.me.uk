/**
 * What the paint, the lacquer over it and a helmet are made of: the cuts of a livery, letters drawn from their distance to the
 * edge, metal flake, pearl, a matt nose, what stands round the car in the lacquer, the lamps of a tunnel running over it, and
 * the rain that stands on it. All of it goes into the one shader that every car's paint shares, as numbers, so nothing is
 * compiled for a team. The pieces are spliced in by `car` in `materials.ts`.
 */
import * as THREE from 'three';
import { DS, type Track } from '../track';
import { REACH } from './lettering';
import { CUTS, cutsOf, NEUTRAL, PIECE, type Finish, type Scheme } from './livery';

type Uniforms = Record<string, { value: unknown }>;
const rgb = (hex: string): THREE.Vector3 => new THREE.Vector3(...new THREE.Color(hex).toArray());
/** A plane that nothing is on the right side of, for the cuts a scheme does not use. */
const NEVER: readonly [number, number, number, number] = [0, 0, 0, -1];

/** What the shader of a car's paint is told about it. */
export function coloursOf(s: Scheme, second: boolean): Uniforms {
  const cuts = cutsOf(s, second);
  const all = Array.from({ length: CUTS }, (_, k) => cuts[k]);
  const f = s.finish;
  return {
    cutOf: { value: all.map(c => new THREE.Vector4(...(c?.of ?? NEVER))) },
    cutAnd: { value: all.map(c => new THREE.Vector4(...(c?.and ?? NEVER))) },
    cutInk: { value: all.map(c => (c ? new THREE.Vector4(...rgb(c.ink).toArray(), c.on) : new THREE.Vector4())) },
    cutBend: { value: all.map(c => new THREE.Vector2(c?.bend, c?.about)) },
    coats: { value: [s.base, s.front, s.rear, s.badge[Number(second)], s.back].map(rgb) },
    inks: { value: s.inks.map(rgb) },
    ...madeOf(f)
  };
}

/** What anything lacquered is made of. */
export const madeOf = (f: Finish): Uniforms => ({
  make: { value: new THREE.Vector4(f.rough, f.coat, f.flake, f.pearl) },
  turns: { value: rgb(f.turns) },
  matt: { value: f.matt }
});

/** Places along a tunnel, one under each lamp: where they are and which way the road runs, for the lamps to be seen in the paint. */
export const LAMPS = 40;
const GAP = 5 * DS;
export type Tube = { value: THREE.Vector4[] };
export const noTube = (): Tube => ({ value: Array.from({ length: LAMPS }, () => new THREE.Vector4(1e6, 1e6, 1, 0)) });
export function tubeOf(t: Pick<Track, 'def' | 'n' | 'x' | 'z' | 'tx' | 'tz'>, to: Tube): void {
  const { tunnel } = t.def;
  if (!tunnel) return;
  // The first lamp hangs two samples in (`tunnel.ts`), and there is one every five.
  const from = Math.floor(tunnel[0] / DS) + 2;
  const span = Math.floor((tunnel[1] - tunnel[0]) / DS) - 3;
  to.value.forEach((v, k) => {
    const i = (from + Math.min(k * 5, span)) % t.n;
    v.set(t.x[i], t.z[i], t.tx[i], t.tz[i]);
  });
}

/** What a material hands to `car` to be lacquered (`userData.coat`). */
export interface Lacquer { of: 'paint' | 'lid'; more: Uniforms }

export interface Weather {
  wet: boolean;
  lite: boolean;
  tunnel: boolean;
}

const EDGE = 'float edge(float d) { float w = fwidth(d) * 0.7 + 1e-5; return smoothstep(-w, w, d); }';

/**
 * How shadows fall on a car. The renderer turns the places it asks at from one dot of the screen to the next, which is a stipple that every shadow's edge drags along with it over
 * the paint, and that stands still on the steering wheel. Here they stay put, and lie `spread` times as far apart where a square of the map is several dots of the picture.
 */
export const SHADED = `float spread = 1.0;\n${THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy ) * PI2', '0.6').replaceAll('shadowRadius * texelSize', 'shadowRadius * spread * texelSize')}`;

/**
 * Splices all of it into the shader of a car's paint or of a helmet. It needs `vO`, the place on the model, and what
 * `car` works out about where the car is: `indoors`, `gShade`.
 */
export function lacquered(s: THREE.WebGLProgramParametersWithUniforms, of: 'paint' | 'lid', { wet, lite, tunnel }: Weather, more: Uniforms): void {
  Object.assign(s.uniforms, more);
  const paint = of === 'paint';
  s.vertexShader = s.vertexShader
    .replace('#include <common>', /* glsl */ `#include <common>
      centroid varying vec3 vN;
      ${tunnel ? `uniform vec4 tube[${LAMPS}]; varying vec4 vTube;` : ''}`)
    .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
      vN = normal;
      ${tunnel ? /* glsl */ `{
        vec2 here = (modelMatrix * vec4(transformed, 1.0)).xz; float best = 1e9;
        for (int k = 0; k < ${LAMPS}; k++) {
          vec2 off = here - tube[k].xy; float q = dot(off, off);
          if (q < best) { best = q; vTube = vec4(float(k) * ${GAP.toFixed(1)} + dot(off, tube[k].zw), dot(off, vec2(-tube[k].w, tube[k].z)), tube[k].zw); }
        }
      }` : ''}`);

  // After everything that is declared before it, for it reads the noise and the place in the world.
  s.fragmentShader = s.fragmentShader
    .replace('void main() {', /* glsl */ `
      centroid varying vec3 vN; ${paint ? '' : 'varying vec3 vO;'}
      uniform vec4 make; uniform vec3 turns; uniform float matt;
      ${tunnel ? 'varying vec4 vTube;' : ''}
      ${paint || (wet && !lite) ? 'uniform mat3 normalMatrix;' : ''}
      ${EDGE}
      ${paint ? /* glsl */ `
      uniform vec4 cutOf[${CUTS}]; uniform vec4 cutAnd[${CUTS}]; uniform vec4 cutInk[${CUTS}]; uniform vec2 cutBend[${CUTS}];
      uniform vec3 coats[5]; uniform vec3 inks[2];` : ''}
      /** What stands round the car, as it shows in something that shines: \`sky\` is what the sky alone would give in the direction \`r\`. */
      vec3 around(vec3 sky, vec3 r, float indoors, float shade) {
        // Below the horizon there is the road, and it is dark.
        vec3 seen = sky * mix(vec3(0.42, 0.40, 0.38), vec3(1.0), smoothstep(-0.10, 0.01, r.y));
        ${lite ? '' : /* glsl */ `
        // Along it stand trees and stands, higher where the car is in their shade, with a pale barrier at their feet.
        vec2 way = r.xz / max(length(r.xz), 0.05);
        float high = 0.06 + 0.13 * texture2D(detail, way * 0.11 + vW.xz * 0.0011).g + 0.20 * (1.0 - shade);
        float stands = (1.0 - smoothstep(high - 0.05, high + 0.06, r.y)) * smoothstep(-0.03, 0.01, r.y);
        seen = mix(seen, sky * vec3(0.20, 0.215, 0.17), stands * 0.85);
        seen += sky * vec3(0.30, 0.31, 0.32) * smoothstep(0.004, 0.012, r.y) * (1.0 - smoothstep(0.022, 0.034, r.y));`}
        vec3 roof = vec3(0.050, 0.040, 0.026) + vec3(0.26, 0.21, 0.14) * smoothstep(-0.12, 0.05, r.y) * (1.0 - smoothstep(0.25, 0.55, r.y));
        ${tunnel && !lite ? /* glsl */ `
        // The lamps go by overhead in two rows: where the ray comes to their height, and how far along and across that is.
        float go = (4.5 - vO.y) / max(r.y, 0.03);
        vec2 hit = vec2(vTube.x + dot(r.xz, vTube.zw) * go, vTube.y + dot(r.xz, vec2(-vTube.w, vTube.z)) * go);
        float along = abs(fract(hit.x / ${GAP.toFixed(1)} + 0.5) - 0.5) * ${GAP.toFixed(1)}, across = min(abs(hit.y - 6.4), abs(hit.y + 6.4));
        vec2 w = max(fwidth(hit), vec2(0.02)); w = min(w, vec2(6.0));
        // Drawn out where it is too small for the picture, and dimmer by as much.
        float lamp = clamp((1.25 - along) / w.x + 0.5, 0.0, 1.0) * clamp((0.11 - across) / w.y + 0.5, 0.0, 1.0) * min(1.0, 0.24 / w.y + 0.1);
        roof += vec3(9.0, 7.2, 4.6) * lamp * smoothstep(0.06, 0.16, r.y);` : ''}
        return mix(seen, roof, indoors);
      }
      void main() {`)
    .replace('#include <map_fragment>', paint ? /* glsl */ `
      vec4 drawn = texture2D(map, vMapUv);
      vec3 at = vec3(vO.xy, abs(vO.z));
      // Which piece of the car it is comes with it; the collar is a part of the body that one cut has to itself.
      float own = floor((1.0 - vColor.a) * ${(255 / PIECE).toFixed(3)} + 0.5), piece = own > 3.5 ? 0.0 : own;
      diffuseColor.rgb = coats[int(piece)];
      if (piece == 2.0 && vO.x < -2.0 && vN.x < -0.25 && at.z < 0.488) diffuseColor.rgb = coats[4];
      for (int k = 0; k < ${CUTS}; k++) {
        float off = vO.x - cutBend[k].y;
        vec3 q = vec3(at.x, at.y + cutBend[k].x * off * off, at.z);
        float d = min(dot(cutOf[k].xyz, q) + cutOf[k].w, dot(cutAnd[k].xyz, q) + cutAnd[k].w);
        diffuseColor.rgb = mix(diffuseColor.rgb, cutInk[k].rgb, edge(d) * step(min(abs(piece - cutInk[k].w), abs(own - cutInk[k].w)), 0.5));
      }
      // Whichever ink reads on what is under it. Close to, the edge of a letter is where the distance says; from where a letter is a few dots it runs out into its own mean.
      vec3 ink = dot(diffuseColor.rgb, vec3(0.30, 0.59, 0.11)) > 0.27 ? inks[0] : inks[1];
      vec2 dots = vec2(textureSize(map, 0));
      float texels = sqrt(length(dFdx(vMapUv) * dots) * length(dFdy(vMapUv) * dots)), few = smoothstep(1.2, 3.2, texels);
      float w = clamp(texels * ${(0.7 / (REACH * 2)).toFixed(3)}, 0.02, 0.35);
      float said = mix(smoothstep(0.5 - w, 0.5 + w, drawn.a), smoothstep(0.18, 0.80, drawn.a), few);
      // Nothing is written on the inside of a wing's plates, where the flaps would cut it off.
      if (piece > 0.5 && piece < 2.5 && at.z > 0.47 && vN.z * sign(vO.z) < -0.6) said = 0.0;
      // Nor on the tub beside a pod, which the same strip of the sheet falls on.
      if (piece < 0.5 && vO.x < 0.66 && vO.x > -1.1 && at.y < 0.39 && at.z < 0.34 && abs(vN.z) > 0.3) said = 0.0;
      diffuseColor.rgb = mix(diffuseColor.rgb, ink, said);
      float sticker = smoothstep(0.85, 0.92, drawn.a) * step(0.5, said);
      diffuseColor.rgb = mix(diffuseColor.rgb * drawn.rgb * ${(1 / new THREE.Color().setRGB(NEUTRAL / 255, 0, 0, THREE.SRGBColorSpace).r).toFixed(4)}, drawn.rgb, sticker);
      float plain = max(said, step(0.5, piece));
      if (piece == 2.0) spread = 2.6;
      float glass = 0.0;` : /* glsl */ `
      vec4 drawn = texture2D(map, vMapUv);
      diffuseColor.rgb = drawn.rgb;
      float plain = 0.0;
      // The visor has the foot of the sheet to itself.
      float glass = step(0.755, vMapUv.y);`)
    .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      float flake = make.z * (1.0 - plain) * (1.0 - glass), dull = smoothstep(matt - 0.004, matt + 0.004, vO.x) * (1.0 - plain);
      ${paint ? /* glsl */ `
      // The rounded rim of a wing's plate is lit by itself, and where it is thinner than a dot some have it and some do not: dashes that run along it. There it goes with the side one sees, as does what is all but flat, or the rim's corners show as creases across the plate.
      float rim = 0.0; vec3 flat_ = normal;
      if (piece > 0.5 && piece < 2.5 && at.z > 0.47) {
        flat_ = normalMatrix * vec3(0.0, 0.0, 1.0); flat_ = normalize(flat_) * sign(dot(flat_, vViewPosition));
        rim = max(smoothstep(0.82, 0.96, abs(vN.z)), smoothstep(0.0025, 0.0044, min(length(dFdx(vO)), length(dFdy(vO)))));
        normal = normalize(mix(normal, flat_, rim));
      }` : ''}
      ${lite ? '' : /* glsl */ `
      if (flake > 0.0) {
        // Each flake lies its own way under the lacquer. Gone before one is two dots wide.
        vec3 cell = vO / 0.0021; float seen = 1.0 - smoothstep(0.35, 0.85, max(length(dFdx(cell)), length(dFdy(cell))));
        if (seen > 0.0) {
          vec3 id = floor(cell); vec3 lies = fract(sin(vec3(dot(id, vec3(12.99, 78.23, 37.72)), dot(id, vec3(39.35, 11.13, 83.16)), dot(id, vec3(73.16, 52.24, 9.15)))) * 43758.5453) - 0.5;
          normal = normalize(normal + lies * 0.34 * seen * flake);
        }
      }`}`)
    .replace('#include <clearcoat_normal_fragment_maps>', /* glsl */ `#include <clearcoat_normal_fragment_maps>
      float drops = 0.0;
      ${paint ? '// Its lacquer too, which would have the bright sky in it along the whole of the rim.\n      clearcoatNormal = normalize(mix(clearcoatNormal, flat_, rim));' : ''}
      ${wet && !lite ? BEADS(paint) : ''}`)
    .replace('#include <lights_physical_fragment>', /* glsl */ `
      float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.35 + turns * dot(diffuseColor.rgb, vec3(0.33)) * 0.9, make.w * (1.0 - plain) * (1.0 - facing) * (1.0 - facing));
      roughnessFactor = mix(mix(make.x, 0.62, dull), 0.10, glass);
      metalnessFactor = max(flake * 0.42, glass * 0.55);
      ${wet ? 'diffuseColor.rgb *= 0.88 - 0.10 * drops;' : ''}
      #include <lights_physical_fragment>
      // Wings are sprayed thinner than the body, or the sky lies on the words on them.
      material.clearcoat = mix(mix(make.y${paint ? ' * mix(1.0, 0.5, step(0.5, piece) * step(piece, 2.5))' : ''}, 0.10, dull), 1.0, glass);
      ${wet ? 'material.clearcoat = mix(material.clearcoat, 1.0, 0.75); material.clearcoatRoughness = min(material.clearcoatRoughness, 0.05 + 0.2 * drops);' : ''}`)
    .replace('#include <lights_fragment_maps>', /* glsl */ `#include <lights_fragment_maps>
      clearcoatRadiance = around(clearcoatRadiance, transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix), indoors, gShade);
      radiance = mix(radiance, vec3(0.16, 0.13, 0.085), indoors);${paint ? /* glsl */ `
      // Between the planes of the rear wing the lower one is seen through a slot, along its skin, with the sun on it and all the bright sky in its lacquer, though it is the flap
      // that stands over it. From behind that is a line as wide as a dot, which breaks up into dashes: it is let go of as it gets there.
      float slot = step(1.5, piece) * step(piece, 2.5) * smoothstep(0.30, 0.55, vN.y) * smoothstep(0.0025, 0.0044, min(length(dFdx(vO)), length(dFdy(vO)))), left = 1.0 - 0.7 * slot;
      reflectedLight.directDiffuse *= left; reflectedLight.directSpecular *= left; clearcoatSpecularDirect *= left; clearcoatRadiance *= left; radiance *= left; irradiance *= left;` : ''}`);
}

/**
 * Rain on it. On what faces up it stands in beads, in two sizes, each a lens of its own in the lacquer; down the flanks it
 * runs, straight at rest and slanting back with the speed. `dirt.w` is that speed, 0 to 1.
 */
const BEADS = (paint: boolean): string => /* glsl */ `{
  float pace = ${paint ? 'clamp(dirt.w, 0.0, 1.0)' : '0.0'}, up = smoothstep(0.35, 0.62, vN.y), flank = 1.0 - smoothstep(0.10, 0.45, abs(vN.y));
  // Along the car, and across it or up it, whichever the surface does.
  bool lies = up > 0.0; vec3 far = ${paint ? 'vec3(1.0, 0.0, 0.0)' : '(abs(vN.x) > abs(vN.z) && !lies ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0))'}, side = lies ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec2 p = vec2(dot(vO, far), dot(vO, side)); float px = max(length(dFdx(vO)), length(dFdy(vO)));
  vec2 bent = vec2(0.0); float rim = 0.0;
  if (px < 0.006) {
    for (int k = 0; k < 2; k++) {
      float size = k == 0 ? 0.0165 : 0.0085, seen = (1.0 - smoothstep(0.16, 0.42, px / size)) * max(up, 0.45 * (1.0 - flank)) ;
      // Wind draws them out along the car and leaves fewer.
      vec2 q = p / size * vec2(1.0 - 0.55 * pace, 1.0) + float(k) * 7.3; vec2 id = floor(q);
      float dice = hash(id), more = hash(id + 31.7);
      float r = mix(0.13, 0.46, more * more) * step(dice, 0.62 - 0.3 * pace);
      vec2 to = fract(q) - 0.5 - (vec2(hash(id + 3.1), hash(id + 5.9)) - 0.5) * (0.92 - 2.0 * max(r, 0.13));
      float on = length(to) / max(r, 0.01), dome = (1.0 - smoothstep(0.86, 1.0, on)) * step(0.001, r) * seen;
      bent += to / max(r, 0.01) * dome * 0.85; rim += dome * smoothstep(0.45, 0.95, on);
    }
    float seen = (1.0 - smoothstep(0.0012, 0.0034, px)) * flank;
    if (seen > 0.0) {
      // Runs: each in a lane of its own, a head that crawls down and the wet line it leaves above it.
      vec2 q = vec2(p.x - (p.y - 0.4) * 1.6 * pace, p.y); float lane = q.x / 0.026, id = floor(lane), speed = 0.05 + 0.13 * hash(vec2(id, 1.7));
      float swim = sin(q.y * 41.0 + id * 3.7) * 0.10, off = fract(lane) - 0.5 - (hash(vec2(id, 9.1)) - 0.5) * 0.5 - swim;
      float drop = fract(q.y / 0.31 + hash(vec2(id, 4.3)) + time * speed), on_ = step(hash(vec2(id, 6.6)), 0.6);
      float head = length(vec2(off / 0.17, (drop - 0.10) / 0.034)), tail = (1.0 - smoothstep(0.03, 0.10, abs(off))) * smoothstep(0.10, 0.14, drop) * (1.0 - smoothstep(0.25, 0.75, drop));
      float bead = (1.0 - smoothstep(0.8, 1.0, head)) * on_ * seen;
      bent += vec2(off / 0.17, (drop - 0.10) / 0.034) * bead * 0.8 + vec2(off * 7.0, 0.0) * tail * on_ * seen * 0.6; rim += bead * smoothstep(0.4, 0.95, head);
    }
  }
  drops = clamp(rim, 0.0, 1.0);
  clearcoatNormal = normalize(clearcoatNormal + normalMatrix * (far * bent.x + side * bent.y));
}`;
