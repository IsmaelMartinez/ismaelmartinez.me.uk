/**
 * The trees. Close to, every one is modelled: a trunk, limbs, and leafy sprays
 * hung on them as cards, grown by `scripts/grandprix/grow.py`. A little way off a
 * lighter copy of the same tree takes over, with fewer and larger sprays in the
 * depth of its crown, which is also what throws every shadow. The same trees
 * are photographed here from eight sides when a circuit loads, and those
 * pictures stand for them in the distance, so that nothing changes shape or
 * colour as one takes over from the other.
 */
import * as THREE from 'three';
import binUrl from '../assets/trees.bin?url';
import spraysUrl from '../assets/sprays.webp?url';
import spraysNUrl from '../assets/sprays-n.webp?url';
import barkUrl from '../assets/bark.webp?url';
import { loadPack, type Packed } from './pack';
import { drained, painted, picture } from './slim';
import { squashed, squashShot } from './squash';
import type { Surfaces } from './materials';
import type { SkyRig } from './sky';
import type { TreeKind } from '../circuits';
import { clamp } from '../../engine/math';

export type Growth = TreeKind | 'shrub';

export interface TreeKit {
  trees: Record<string, { h: number; k: number; bark: number }>;
  data: Record<string, Packed>;
  sprays: THREE.Texture;
  spraysN: THREE.Texture;
  bark: THREE.Texture;
}

export async function loadTrees(): Promise<TreeKit> {
  const tex = async (url: string, srgb: boolean, cover = false): Promise<THREE.Texture> => {
    const t = await picture(url, true, cover);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return squashed(t, cover ? 'cover' : 'colour');
  };
  const [{ head, data }, sprays, spraysN, bark] = await Promise.all([
    loadPack<{ trees: TreeKit['trees'] }>(binUrl), tex(spraysUrl, true, true), tex(spraysNUrl, false), tex(barkUrl, true)
  ]);
  bark.wrapT = THREE.RepeatWrapping;
  return { trees: head.trees, data, sprays, spraysN, bark };
}

/** The thinnest branch the light copy of a tree has, in metres. */
const TWIG = 0.028;

/**
 * From where a tree is photographed: about as far off as the pictures take over, and as high as the eye of whoever drives by. From infinitely far off, as
 * it once was, every crown drew itself in by a tenth as its picture took over, since its near side is that much larger from the road.
 */
export const LENS = { far: 45, up: 2 } as const;
/** How wide and how high a place `out` from the trunk and `y` up can come out in such a picture, whichever side it is taken from. */
export const seenIn = (out: number, y: number): [number, number] => [out / Math.sqrt(1 - (out / LENS.far) ** 2), LENS.up + Math.max(0, y - LENS.up) * (LENS.far / (LENS.far - out))];

/** One tree of the kit as triangles, in its own metres. */
interface Model {
  geometry: THREE.BufferGeometry;
  /** Where in the index the light copy starts: fewer sprays, each larger, for a tree some way off and for every shadow. */
  light: number;
  /** Side of the square its pictures are taken in. */
  span: number;
}

/** A list of numbers that grows in memory of its own: an ordinary one leaves as much behind it again every time it does. */
class List<T extends Float32Array | Int8Array | Uint8Array | Uint32Array> {
  length = 0;
  private held: T;
  constructor(readonly Kind: new (n: number) => T) {
    this.held = new Kind(4096);
  }
  add(a: number, b: number, c?: number, d?: number): void {
    if (this.length + 4 > this.held.length) {
      const more = new this.Kind(this.held.length * 2);
      more.set(this.held);
      drained(this.held);
      this.held = more;
    }
    this.held[this.length++] = a;
    this.held[this.length++] = b;
    if (c !== undefined) this.held[this.length++] = c;
    if (d !== undefined) this.held[this.length++] = d;
  }
  /** All of them, and the list is done with. */
  all(): T {
    const out = this.held.slice(0, this.length) as T;
    drained(this.held);
    return out;
  }
}

function model(kit: TreeKit, name: Growth, which: number): Model {
  const spec = kit.trees[name];
  const W = kit.data[`${name}${which}w`];
  const P = kit.data[`${name}${which}p`];
  const D = kit.data[`${name}${which}d`];
  const T = kit.data[`${name}${which}t`];
  const rings = W.length / 5;
  const cards = P.length / 4;
  const pos = new List(Float32Array);
  const along = new List(Int8Array);
  const up = new List(Int8Array);
  const out = new List(Int8Array);
  const uv = new List(Float32Array);
  const meta = new List(Uint8Array);
  const index = new List(Uint32Array);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  let low = Infinity;
  let high = 0;
  let wide = 0;
  for (let c = 0; c < cards; c++) {
    low = Math.min(low, P[c * 4 + 1] / spec.k);
    high = Math.max(high, P[c * 4 + 1] / spec.k);
  }
  const heart = low + (high - low) * 0.4;
  // How far up each ring is along its branch, so that bark runs on from one to the next.
  const run = new Float32Array(rings);
  const wood = (light: boolean): void => {
    for (let r = 1; r < rings; r++) {
      const q = W[r * 5 + 4];
      if (q < 0) continue;
      a.set(W[q * 5], W[q * 5 + 1], W[q * 5 + 2]).divideScalar(spec.k);
      b.set(W[r * 5], W[r * 5 + 1], W[r * 5 + 2]).divideScalar(spec.k);
      let rb = W[r * 5 + 3] / 8000;
      let ra = Math.min(W[q * 5 + 3] / 8000, rb * 1.5 + 0.004);
      if (q === 0) {
        a.y -= 0.8;
        ra = W[3] / 8000;
      }
      run[r] = run[q] + a.distanceTo(b);
      if (ra < (light ? TWIG : 0.014)) continue;
      rb = Math.max(rb, 0.006);
      const S = ra > 0.12 ? (light ? 5 : 9) : ra > 0.05 && !light ? 5 : 3;
      d.copy(b).sub(a).normalize();
      // Square to the branch, and turned the same way all along it.
      u.set(1, 0, 0).addScaledVector(d, -d.x);
      if (u.lengthSq() < 0.1) u.set(0, 0, 1).addScaledVector(d, -d.z);
      u.normalize();
      v.crossVectors(d, u);
      // Begun a little inside the last one, or a stout trunk that bends is open at every joint.
      if (q && ra > 0.05) a.addScaledVector(d, -0.25 * ra);
      const first = pos.length / 3;
      const round = Math.max(1, Math.round(ra * 2.6));
      for (let e = 0; e < 2; e++) {
        const p = e ? b : a;
        const r0 = e ? rb : ra;
        for (let k = 0; k <= S; k++) {
          const t = (k / S) * Math.PI * 2;
          const x = u.x * Math.cos(t) + v.x * Math.sin(t);
          const y = u.y * Math.cos(t) + v.y * Math.sin(t);
          const z = u.z * Math.cos(t) + v.z * Math.sin(t);
          // Roots, where the trunk meets the ground.
          const flare = q === 0 && !e ? 1 + 0.28 * Math.sin(t * 5 + which) : 1;
          pos.add(p.x + x * r0 * flare, p.y + y * r0, p.z + z * r0 * flare);
          along.add(d.x * 127, d.y * 127, d.z * 127, 0);
          up.add(x * 127, y * 127, z * 127, 0);
          out.add(x * 127, y * 127, z * 127, 0);
          uv.add((k / S) * round, (e ? run[r] : run[q]) * 0.55);
          // In the shade of its own leaves, up in the crown.
          meta.add(spec.bark, clamp((p.y - low) / 2.5 + 0.5, 0, 1) * 120, 255, light ? 1 : 0);
        }
      }
      for (let k = 0; k < S; k++) { index.add(first + k, first + S + 1 + k, first + k + 1); index.add(first + k + 1, first + S + 1 + k, first + S + 2 + k); }
    }
  };
  const leaves = (light: boolean): void => {
    const palm = name === 'palm';
    let due = 0;
    for (let c = 0; c < cards; c++) {
      // The sprays that make its outline nearly all stay as they are, and those deep in the crown make way for fewer, larger ones. A palm has few enough.
      const keep = light && !palm ? clamp(1.25 - (T[c * 2 + 1] / 255) * 1.15, 0.3, 1) : 1;
      due += keep;
      if (due < 0.999) continue;
      due -= 1;
      const grow = Math.sqrt(1 / keep);
      a.set(P[c * 4], P[c * 4 + 1], P[c * 4 + 2]).divideScalar(spec.k);
      const size = (P[c * 4 + 3] / 4000) * grow;
      d.set(D[c * 6], D[c * 6 + 1], D[c * 6 + 2]).normalize();
      u.set(D[c * 6 + 3], D[c * 6 + 4], D[c * 6 + 5]).normalize();
      v.crossVectors(d, u);
      // Larger about its middle, so that the crown grows no wider for it.
      a.addScaledVector(d, size * (1 / grow - 1) * 0.5);
      const first = pos.length / 3;
      const rows = palm ? (light ? 3 : 5) : 1;
      // Folding shows no more at that distance, and half the triangles go with it.
      const w = light && !palm ? 2 : 3;
      // Folded a little along the middle, each its own way: a flat card shows as one great leaf.
      const cup = w < 3 ? 0 : 0.4 * ((c * 0.381) % 1) - 0.1;
      for (let k = 0; k <= rows; k++) {
        const t = k / rows;
        // A palm's leaf arches over; anything shorter is stiff enough to be flat.
        const fall = palm ? -0.42 * t * t * size : 0;
        for (let h = 0; h < w; h++) {
          const s = h / (w - 1) - 0.5;
          const vee = Math.abs(s) * (palm ? 0.5 : -cup) * size;
          b.copy(a).addScaledVector(d, t * size).addScaledVector(v, s * size).addScaledVector(u, vee);
          b.y += fall;
          pos.add(b.x, b.y, b.z);
          along.add(d.x * 127, d.y * 127, d.z * 127, 0);
          const roll_ = palm ? 0 : cup * Math.sign(s);
          const e = Math.hypot(1, roll_);
          up.add(((u.x + v.x * roll_) / e) * 127, ((u.y + v.y * roll_) / e) * 127, ((u.z + v.z * roll_) / e) * 127, 0);
          const far = Math.hypot(b.x, (b.y - heart) * 0.8, b.z) || 1;
          out.add((b.x / far) * 127, (((b.y - heart) * 0.8) / far) * 127, (b.z / far) * 127, 0);
          uv.add(s + 0.5, t);
          meta.add(T[c * 2], T[c * 2 + 1], 0, light ? 1 : 0);
          const [across, top] = seenIn(Math.hypot(b.x, b.z), b.y);
          wide = Math.max(wide, across);
          high = Math.max(high, top);
        }
      }
      for (let k = 0; k < rows; k++) for (let h = 0; h < w - 1; h++) { index.add(first + k * w + h, first + k * w + h + 1, first + (k + 1) * w + h); index.add(first + (k + 1) * w + h, first + k * w + h + 1, first + (k + 1) * w + h + 1); }
    }
  };
  wood(false);
  leaves(false);
  const span = Math.max(high, wide * 2) * 1.02;
  const light = index.length;
  // In the same buffers, so that it is on the card from the start and nothing has to be sent when the first tree needs it.
  wood(true);
  leaves(true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.all(), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(out.all(), 4, true));
  g.setAttribute('aAlong', new THREE.BufferAttribute(along.all(), 4, true));
  g.setAttribute('aUp', new THREE.BufferAttribute(up.all(), 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv.all(), 2));
  g.setAttribute('aMeta', new THREE.BufferAttribute(meta.all(), 4, false));
  g.setIndex(new THREE.BufferAttribute(pos.length / 3 > 65535 ? index.all() : Uint16Array.from(index.all()), 1));
  g.setDrawRange(0, light);
  return { geometry: g, light, span };
}

const VIEWS = 8;

/** Reads a spray or a piece of bark: what the photographs and the trees themselves are both made of. */
/**
 * Without samples to smooth its edges a leaf is there or not, pixel by pixel, and a wood sparkles as it goes by: a softer
 * picture of it holds still. Much softer than this and the sprigs of a spray run together into one leaf a metre long.
 */
const SOFTER = 1.5;
/** With samples it takes less, and the outline of a leaf beside the road stays as crisp as it is drawn. */
const SOFTENED = 1.3;
/**
 * What is painted on a leaf is taken in part from a softer picture still: against a bright sky a crown of fine sprigs, some light
 * and some dark, glittered from within as it went by. All of it from there, and each spray is one great leaf again.
 */
const PAINT = { softer: 1, share: 0.3 };
/** The photographs hold still with less, and a softer one of a tree far off is a round blot. */
const SOFT_SHOT = 1;
export const sample = (samples: number): string => /* glsl */ `
  uniform sampler2D sprays; uniform sampler2D spraysN; uniform sampler2D barks;
  varying vec2 vUvT; varying vec3 vAlong; varying vec3 vUp; varying vec3 vOut; varying vec3 vMeta;
  // The colour, its cover, and the way it faces in the tree's own space.
  vec4 leafAt(out vec3 n) {
    if (vMeta.z > 0.5) {
      vec2 dx = dFdx(vUvT), dy = dFdy(vUvT);
      float u = clamp(fract(vUvT.x), 0.01, 0.99);
      vec4 c = textureGrad(barks, vec2((floor(vMeta.x + 0.5) + u) * 0.25, 1.0 - abs(mod(vUvT.y, 2.0) - 1.0)), dx * vec2(0.25, 1.0), dy * vec2(0.25, 1.0));
      n = normalize(vUp);
      return vec4(c.rgb, 1.0);
    }
    float tile = floor(vMeta.x + 0.5);
    vec2 at = vec2((mod(tile, 5.0) + clamp(vUvT.x, 0.004, 0.996)) * 0.2, 0.75 - floor(tile / 5.0) * 0.25 + clamp(vUvT.y, 0.004, 0.996) * 0.25);
    vec4 c = texture2D(sprays, at, ${(samples ? SOFTENED : SOFTER).toFixed(1)});
    ${samples ? `c.rgb = mix(c.rgb, texture2D(sprays, at, ${(SOFTENED + PAINT.softer).toFixed(1)}).rgb, ${PAINT.share.toFixed(2)});` : ''}
    vec3 m = texture2D(spraysN, at, ${(samples ? SOFTENED : SOFTER).toFixed(1)}).rgb * 2.0 - 1.0;
    vec3 al = normalize(vAlong), up = normalize(vUp);
    n = normalize(cross(al, up) * m.x + al * m.y + up * max(m.z, 0.15));
    return c;
  }`;

/** How far a leaf is turned to face the way its part of the crown does, for the light: the same in a photograph, or the crown grows darker as that takes over. */
const TURNED = 0.72;

/**
 * How much lighter the leaves of each are printed than they were photographed. A picture is softer than what it was taken of, and what is lost of
 * the light ones and of the sky between them shows as a darker tree: measured at the distance at which the one takes over from the other.
 */
const PRINT: Record<Growth, number> = { beech: 1.06, birch: 1.21, bloom: 1.01, canopy: 1.08, cypress: 1.31, fir: 1.52, gum: 1.16, holm: 1.29, maple: 1.17, oak: 1.14, olive: 1.3, palm: 1.23, parana: 1.09, pine: 1.15, poplar: 1.2, shrub: 1.18, sugi: 1.42, thorn: 1.12, umbrella: 1.1, willow: 1.24 };
/** And without samples, where the tree itself has lost as much: it is taken over from nearer to, and has no sky in its edges. */
const PLAINER = 0.9;
/**
 * And with them, all alike: measured in the wood and not tree by tree, the photographs had from three to nine parts in a hundred less light than the trees
 * they stand for, on a real card and over eight circuits.
 */
const AMONG = 1.1;

/** The light on leaves, whichever way they were drawn: `leaf`, `leafN` in the world, `deep`, `woody`. */
/** Under cloud the light comes from the whole sky and goes a good way into a crown; under the sun the inside of one is dark. */
const light = (sunDir: string, overcast: boolean): string => /* glsl */ `
  #include <lights_fragment_end>
  // The outer leaves keep the sky and the sun from the inner ones.
  float open_ = 1.0 - deep;
  reflectedLight.directDiffuse *= mix(0.30 + 0.70 * open_, 1.0, woody * 0.5);
  reflectedLight.indirectDiffuse *= ${overcast ? '0.50 + 0.72 * open_' : '0.24 + 0.78 * open_ * open_'};
  // Through a leaf the sun comes green and yellow, and through a flower in the flower's own colour.
  float through = pow(max(dot(normalize(-vViewPosition), (viewMatrix * vec4(${sunDir}, 0.0)).xyz), 0.0), 2.0);
  float backlit = clamp(dot(leafN, -${sunDir}) * 0.6 + 0.4, 0.0, 1.0);
  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (0.05 + 0.34 * through * backlit) * mix(vec3(1.15, 1.0, 0.30), vec3(0.9, 0.8, 1.1), smoothstep(0.9, 1.1, diffuseColor.b / max(diffuseColor.g, 0.001))) * open_ * (1.0 - woody);
  reflectedLight.indirectSpecular *= 0.07 * open_;
  // What shine there is belongs to the leaf: left white, a spray seen against the light looks frosted.
  reflectedLight.directSpecular *= mix(0.10 * mix(vec3(1.0), min(diffuseColor.rgb * 4.0, 1.0), 0.7), vec3(0.45), woody) * open_;`;

/**
 * How much of a pixel leaves fill. Near to, the edge of each is cut clean; where
 * a leaf is smaller than a pixel, the share of it they cover is kept, or the
 * gaps between them would close and a spray would look like one great leaf.
 * Sprays deep in the crown (`deep`) count for more than they cover, and close it: the sky
 * behind is so much the brighter that a pixel with a quarter of it is as good as white, and
 * a crown full of those glitters. The outer ones stay open before that dark, or each is one
 * great leaf. So do the photographs (`shot`), where a crown is a single picture. Without
 * samples nothing is dealt out dot by dot but in those, whose leaves are all smaller than a pixel.
 * Some way off (`afar`) a spray is one even shade of cover and no more than a third or so of it, and the outer ones
 * count for more as well: without that a tree was bare from thirty metres on, and in leaf again as its picture took over.
 */
export const cover = (samples: number, shot = false): string => /* glsl */ `
  float edge_ = max(fwidth(diffuseColor.a), 0.02);
  float shut = ${shot ? '1.0' : 'smoothstep(0.4, 0.75, deep)'};
  float share = mix(smoothstep(0.42 - edge_ * 0.5, 0.42 + edge_ * 0.5, diffuseColor.a), min(1.0, diffuseColor.a * mix(${shot ? '1.0, 1.35' : 'mix(1.0, 1.5, afar), 1.7'}, shut)), small);
  ${samples ? 'share = mix(smoothstep(0.14, 0.72, share), smoothstep(0.08, 0.8, share), shut); if (share < 0.13) discard; diffuseColor.a = clamp(share, 0.0, 1.0);' : `if (share < ${shot ? '0.15 + 0.7 * lot' : 'mix(0.45, 0.35, shut)'}) discard; diffuseColor.a = 1.0;`}`;

export interface Planted {
  x: number;
  y: number;
  z: number;
  tall: number;
  kind: Growth;
  /** 0 to 1: its own shade of green. */
  tone: number;
  yaw: number;
  /** Out past the edge of the fine ground, where they are drawn in larger groups. */
  far: boolean;
}

export interface Grove {
  group: THREE.Group;
  /**
   * `centre` is what the shadow map is round, or null when trees throw none.
   * `detail` (0.6 to 1, see `detailFor`) draws in the distances at which a tree
   * gets simpler; it is eased, so it may change at any time.
   */
  update(eye: THREE.Vector3, lens: number, centre: THREE.Vector3 | null, detail?: number): void;
  /** Settled once the photographs are as small on the card as they get. */
  laid: Promise<void>;
  dispose(): void;
}

export interface GroveQuality {
  /** Metres within which trees are modelled. */
  near: number;
  /** Side of one photograph, pixels. */
  shot: number;
  /** Samples to a pixel. */
  samples: number;
  /** Whether they throw their own shadows close to. */
  cast: boolean;
  /** For a phone, which would rather have fewer draws than fewer trees behind it. */
  lite: boolean;
}

/** How far out trees need modelling on a picture this many pixels tall: where one covers fewer than its photograph has, the photograph shows as much. */
export const detailFor = (pixels: number): number => clamp(pixels / 1800, 0.6, 1);

/** The light copy takes over by this share of the distance at which the photographs do. */
const MID = 0.38;

/** A picture this many times wider than it is tall is a mirror's: no screen is, however small the picture on it. */
const MIRROR = 3.8;

/** Metres round the middle of the shadow map in which trees throw real shadows. */
const CAST = 78;

export function createGrove(renderer: THREE.WebGLRenderer, kit: TreeKit, surfaces: Surfaces, sky: SkyRig, wet: boolean, list: Planted[], q: GroveQuality): Grove {
  const group = new THREE.Group();
  const kinds = [...new Set(list.map(p => p.kind))].sort();
  const models = kinds.flatMap(k => [0, 1].map(w => ({ ...model(kit, k, w), h: kit.trees[k].h, small: k === 'shrub' })));
  const rowOf = (p: Planted): number => kinds.indexOf(p.kind) * 2 + (Math.floor(p.tone * 977) % 2);
  const gone: { dispose(): void }[] = [];
  const range = { value: q.near };
  const mid = { value: q.near * MID };
  const sunDir = `vec3(${sky.sun.x.toFixed(5)}, ${sky.sun.y.toFixed(5)}, ${sky.sun.z.toFixed(5)})`;
  const maps = { sprays: { value: kit.sprays }, spraysN: { value: kit.spraysN }, barks: { value: kit.bark } };

  // ---- the photographs ---------------------------------------------------------
  const rows = models.length;
  const atlas = new THREE.WebGLRenderTarget(VIEWS * q.shot, Math.max(1, rows) * q.shot, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  for (const t of atlas.textures) t.anisotropy = 4;
  gone.push(atlas);
  {
    const big = q.shot * 3;
    const film = new THREE.WebGLRenderTarget(big, big, { count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const shoot = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...maps, lighter: { value: 1 } },
      vertexShader: /* glsl */ `
        in vec4 aAlong; in vec4 aUp; in vec4 aMeta;
        out vec2 vUvT; out vec3 vAlong; out vec3 vUp; out vec3 vOut; out vec3 vMeta;
        void main() { vUvT = uv; vAlong = aAlong.xyz; vUp = aUp.xyz; vOut = normal; vMeta = vec3(aMeta.x, aMeta.y / 255.0, aMeta.z / 255.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oNormal; uniform float lighter;
        ${sample(4).replaceAll('varying', 'in').replaceAll('texture2D', 'texture')}
        void main() {
          vec3 n; vec4 c = leafAt(n);
          if (c.a < 0.45) discard;
          // Wood is marked by an alpha of one, which leaves never quite reach, and carries its shade in its colour.
          n = normalize(mix(n, normalize(vOut), vMeta.z > 0.5 ? 0.0 : ${TURNED}));
          bool wood = vMeta.z > 0.5;
          oColor = vec4(sqrt(c.rgb * (wood ? 1.0 - 0.7 * vMeta.y : lighter)), 1.0); oNormal = vec4(n * 0.5 + 0.5, wood ? 1.0 : 0.88 * (1.0 - vMeta.y));
        }`
    });
    const print = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { a: { value: film.textures[0] }, b: { value: film.textures[1] } },
      vertexShader: 'out vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oNormal; in vec2 vAt; uniform sampler2D a; uniform sampler2D b;
        void main() {
          ivec2 at = ivec2(vAt * float(${big}) / 3.0) * 3; vec3 c = vec3(0.0); vec4 n = vec4(0.0); float w = 0.0;
          for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { vec4 s = texelFetch(a, at + ivec2(x, y), 0); c += s.rgb * s.rgb * s.a; n += texelFetch(b, at + ivec2(x, y), 0) * s.a; w += s.a; }
          // Under the empty parts, the colour of whatever leaves are nearest: it is what the smaller copies blend with.
          bool bare = w < 0.5;
          if (bare) for (int r = 1; r < 6 && w < 0.5; r++) for (int k = 0; k < 8; k++) {
            ivec2 o = at + ivec2(round(vec2(cos(float(k) * 0.785), sin(float(k) * 0.785)) * float(r * r * 5)));
            if (o.x < 0 || o.y < 0 || o.x >= ${big} || o.y >= ${big}) continue;
            vec4 s = texelFetch(a, o, 0); c += s.rgb * s.rgb * s.a; n += texelFetch(b, o, 0) * s.a; w += s.a;
          }
          if (w < 0.5) { oColor = vec4(0.32, 0.36, 0.22, 0.0); oNormal = vec4(0.5, 1.0, 0.5, 0.5); return; }
          oColor = vec4(sqrt(c / w), bare ? 0.0 : w / 9.0); oNormal = n / w;
        }`
    });
    const cam = new THREE.PerspectiveCamera();
    const set = new THREE.Scene();
    const sheet = new THREE.Scene();
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), print);
    paper.frustumCulled = false;
    sheet.add(paper);
    const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadow: renderer.shadowMap.enabled };
    renderer.setClearColor(0, 0);
    renderer.shadowMap.enabled = false;
    models.forEach((m, row) => {
      // Of the light copy, which is the one they take over from.
      m.geometry.setDrawRange(m.light, Infinity);
      shoot.uniforms.lighter.value = PRINT[kinds[row >> 1]] * (q.samples ? AMONG : PLAINER);
      shoot.uniformsNeedUpdate = true;
      const mesh = new THREE.Mesh(m.geometry, shoot);
      mesh.frustumCulled = false;
      set.add(mesh);
      // So that what is at the trunk comes out where it stands in the square the picture is shown on.
      const k = 1 / LENS.far;
      cam.projectionMatrix.makePerspective((-m.span / 2) * k, (m.span / 2) * k, (m.span - LENS.up) * k, -LENS.up * k, 1, 2 * LENS.far);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      for (let v = 0; v < VIEWS; v++) {
        const t = (v / VIEWS) * Math.PI * 2;
        cam.position.set(Math.cos(t) * LENS.far, LENS.up, Math.sin(t) * LENS.far);
        cam.lookAt(0, LENS.up, 0);
        renderer.autoClear = true;
        renderer.setRenderTarget(film);
        renderer.render(set, cam);
        atlas.viewport.set(v * q.shot, row * q.shot, q.shot, q.shot);
        atlas.scissor.copy(atlas.viewport);
        atlas.scissorTest = true;
        // Made once at the end, not after each of a hundred pictures.
        for (const s of atlas.textures) s.generateMipmaps = row === rows - 1 && v === VIEWS - 1;
        renderer.autoClear = false;
        renderer.setRenderTarget(atlas);
        renderer.render(sheet, cam);
      }
      set.remove(mesh);
    });
    renderer.setRenderTarget(was.target);
    renderer.autoClear = was.auto;
    renderer.setClearColor(was.color, was.alpha);
    renderer.shadowMap.enabled = was.shadow;
    film.dispose();
    shoot.dispose();
    print.dispose();
    paper.geometry.dispose();
  }

  // Uncompressed they are the largest thing on a phone's card, so they are packed like every other sheet, one after the other: only one of them is ever on the page.
  const shots = { value: atlas.textures[0] };
  const shotsN = { value: atlas.textures[1] };
  let over = false;
  const packed = async (): Promise<void> => {
    const small: THREE.Texture[] = [];
    for (const from of atlas.textures) {
      const t = await squashShot(renderer, atlas, small.length, () => over);
      if (!t) break;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.anisotropy = from.anisotropy;
      small.push(painted(t));
    }
    // Both or neither, since the card keeps the two together.
    if (small.length < 2) return small.forEach(t => t.dispose());
    [shots.value, shotsN.value] = small;
    gone.push(...small);
    gone.splice(gone.indexOf(atlas), 1);
    atlas.dispose();
  };
  // A card that was taken away meanwhile gives nothing back, and the circuit is loaded again then.
  const laid = packed().catch(() => {});

  // One tree fades into the other over a few metres. Only what is solid does it dot by dot: of a thin crown before the sky that leaves loose
  // dots hanging beside it. Leaves go bough by bough, each closing in on itself in its own time, and the other copy is most of the way there first.
  const FADE = /* glsl */ `
    #define STAYS(lot, much) smoothstep((lot) * 0.75, (lot) * 0.75 + 0.25, min(1.0, (much) * 1.5))
    float dots = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));`;
  const TONE = 'vTone = vec3(0.84 + 0.38 * aKind.z, 0.88 + 0.22 * aKind.z, 0.80 + 0.3 * fract(aKind.z * 7.0));';
  const damp = wet ? 0.86 : 1;
  const soft = q.samples ? '' : ` * ${(2 ** SOFT_SHOT).toFixed(3)}`;

  // ---- close to ------------------------------------------------------------------
  const nearVertex = (s: THREE.WebGLProgramParametersWithUniforms): void => {
    Object.assign(s.uniforms, maps, { time: surfaces.time, range, mid });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aAlong; attribute vec4 aUp; attribute vec4 aMeta; attribute vec4 aTree; attribute vec3 aKind;
        varying vec2 vUvT; varying vec3 vAlong; varying vec3 vUp; varying vec3 vOut; varying vec3 vMeta; varying vec3 vTone; varying vec2 vFade; uniform float time; uniform float range; uniform float mid;
        vec3 turned(vec3 p) { return vec3(p.x * aKind.x - p.z * aKind.y, p.y, p.x * aKind.y + p.z * aKind.x); }`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vUvT = uv; vMeta = vec3(aMeta.x, aMeta.y / 255.0, aMeta.z / 255.0);
        vAlong = turned(aAlong.xyz); vUp = turned(aUp.xyz); vOut = turned(normal); ${TONE}
        vec3 bend = vec3(0.0);
        float gust = sin(time * 0.9 + aTree.x * 0.05 + aTree.z * 0.04) * 0.6 + 0.4 * sin(time * 1.7 + aTree.x * 0.21);
        bend.xz += vec2(0.8, 0.6) * (gust * 0.0011 * position.y * position.y);
        // Leaves shiver at the end of their twigs, each spray in its own time.
        if (aMeta.z < 1.0) bend += (0.045 * uv.y) * vec3(sin(time * 3.1 + position.x * 2.0 + position.y), sin(time * 4.3 + position.z * 2.3), cos(time * 2.7 + position.y * 1.9));
        vec3 transformed = aTree.xyz + turned(position + bend) * aTree.w;
        // The dots each copy has: the full one up to where the light one starts, and that one up to the photograph.
        float away = distance(cameraPosition.xz, aTree.xz), full = 1.0 - smoothstep(mid * 0.8, mid, away);
        vFade = aMeta.w > 0.5 ? vec2(full, 1.0 - smoothstep(range * 0.86, range, away)) : vec2(0.0, full);
        if (vFade.x >= vFade.y) transformed = vec3(0.0, -9999.0, 0.0);`);
  };
  const leafMaterial = surfaces.dress(new THREE.MeshStandardMaterial({ name: 'trees', alphaTest: 0.42, alphaToCoverage: true, roughness: 0.72, side: THREE.DoubleSide }), s => {
    nearVertex(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTone; varying vec2 vFade; ${sample(q.samples)}`)
      .replace('#include <map_fragment>', /* glsl */ `
        ${FADE}
        float woody = step(0.5, vMeta.z), deep = vMeta.y;
        if (woody > 0.5 && (dots < vFade.x || dots >= vFade.y)) discard;
        vec3 leafN; vec4 leaf = leafAt(leafN);
        vec3 ray = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
        // A spray seen edge on is a line, and no leaf is that.
        leaf.a *= mix(smoothstep(0.05, 0.26, abs(dot(ray, normalize(vUp)))), 1.0, woody);
        float texels = log2(max(length(dFdx(vUvT)), length(dFdy(vUvT))) * 512.0);
        float small = clamp(texels * 0.5, 0.0, 1.0) * (1.0 - woody), afar = clamp(texels * 0.5 - 1.5, 0.0, 2.0) * (1.0 - woody);
        float turn = fract(vMeta.y * 13.0 + vUp.x * 7.0 + vUp.z * 3.0);
        if (woody < 0.5) leaf.a *= STAYS(turn, 1.0 - vFade.x) * STAYS(turn, vFade.y);
        // A leaf passes on the light that falls on its other side, so it is lit from above whichever side is seen.
        if (woody < 0.5) leafN = normalize(mix(leafN, normalize(vOut), ${TURNED}));
        diffuseColor = vec4(leaf.rgb * mix(vTone, vec3(0.9), woody) * ${damp.toFixed(2)}, leaf.a);`)
      .replace('#include <alphatest_fragment>', cover(q.samples))
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(leafN, 0.0)).xyz);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.80, 0.95, woody);')
      .replace('#include <lights_fragment_end>', light(sunDir, wet));
  });
  // A tree is thousands of leaves one behind another, and a shadow is only their outline: it is thrown by the photograph taken from the sun's side.
  const flat = Math.hypot(sky.sun.x, sky.sun.z) || 1;
  const [sunX, sunZ] = [sky.sun.x / flat, sky.sun.z / flat];
  const shadowMaterial = new THREE.MeshDepthMaterial({ alphaTest: 0.5, side: THREE.DoubleSide });
  shadowMaterial.onBeforeCompile = s => {
    Object.assign(s.uniforms, { shots, time: surfaces.time });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTree; attribute vec3 aKind; varying vec2 vQ; varying vec2 vCell; uniform float time;')
      .replace('#include <begin_vertex>', /* glsl */ `
        float a = ${Math.atan2(sunZ, sunX).toFixed(5)} - atan(aKind.y, aKind.x);
        vCell = vec2(mod(floor(fract(a / 6.2831853) * ${VIEWS}.0 + 0.5), ${VIEWS}.0), aKind.z); vQ = vec2(position.x + 0.5, position.y);
        float lean = sin(time * 0.9 + aTree.x * 0.05 + aTree.z * 0.04) * 0.004 * position.y * position.y;
        vec3 transformed = aTree.xyz + vec3(${sunZ.toFixed(5)}, 0.0, ${(-sunX).toFixed(5)}) * (position.x + lean) * aTree.w + vec3(0.0, position.y * aTree.w, 0.0);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vQ; varying vec2 vCell; uniform sampler2D shots;')
      .replace('#include <map_fragment>', `diffuseColor.a = textureLod(shots, (vCell + clamp(vQ, 0.006, 0.994)) * vec2(${(1 / VIEWS).toFixed(5)}, ${(1 / Math.max(1, rows)).toFixed(6)}), 0.0).a;`);
  };
  gone.push(shadowMaterial);

  // ---- far off ----------------------------------------------------------------------
  const farMaterial = surfaces.dress(new THREE.MeshStandardMaterial({ name: 'trees-far', alphaTest: 0.40, alphaToCoverage: true, roughness: 0.8, side: THREE.DoubleSide }), s => {
    Object.assign(s.uniforms, { shots, shotsN, range, time: surfaces.time });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aTree; attribute vec3 aKind; attribute vec2 aShot; varying vec2 vQ; varying vec3 vPick; varying vec3 vTone; varying vec2 vTurn; varying float vFade; varying float vHigh; uniform float range; uniform float time;`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 toCam = cameraPosition - aTree.xyz;
        float away = length(toCam.xz);
        vec2 dir = toCam.xz / max(away, 1e-3);
        // Which two of its pictures were taken from nearest to here, and how much of each.
        float a = atan(dir.y, dir.x) - atan(aKind.y, aKind.x);
        float f = fract(a / 6.2831853) * ${VIEWS}.0;
        vPick = vec3(floor(f), mod(floor(f) + 1.0, ${VIEWS}.0), smoothstep(0.25, 0.75, fract(f)));
        vQ = vec2(position.x + 0.5, position.y); vTurn = aKind.xy;
        vFade = max(aShot.y, smoothstep(range * 0.86, range, away));
        vec3 right = vec3(dir.y, 0.0, -dir.x);
        float lean = sin(time * 0.9 + aTree.x * 0.05 + aTree.z * 0.04) * 0.004 * position.y * position.y;
        vec3 transformed = aTree.xyz + right * (position.x + lean) * aTree.w + vec3(0.0, position.y * aTree.w, 0.0);
        // Too near to be a picture: nothing of it reaches the screen.
        if (vFade <= 0.0) transformed = vec3(0.0, -9999.0, 0.0);
        vHigh = aShot.x; ${TONE}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vQ; varying vec3 vPick; varying vec3 vTone; varying vec2 vTurn; varying float vFade; varying float vHigh; uniform sampler2D shots; uniform sampler2D shotsN;')
      .replace('#include <map_fragment>', /* glsl */ `
        ${FADE}
        vec2 cell = vec2(${(1 / VIEWS).toFixed(5)}, ${(1 / Math.max(1, rows)).toFixed(6)});
        vec2 q = clamp(vQ, 0.006, 0.994);
        vec2 gx = clamp(dFdx(vQ), -0.12, 0.12) * cell${soft}, gy = clamp(dFdy(vQ), -0.12, 0.12) * cell${soft};
        vec2 s1 = (vec2(vPick.x, vHigh) + q) * cell, s2 = (vec2(vPick.y, vHigh) + q) * cell;
        vec4 c1 = textureGrad(shots, s1, gx, gy), c2 = textureGrad(shots, s2, gx, gy);
        vec4 n1 = textureGrad(shotsN, s1, gx, gy), n2 = textureGrad(shotsN, s2, gx, gy);
        float w2 = vPick.z * c2.a / max(1e-3, vPick.z * c2.a + (1.0 - vPick.z) * c1.a);
        vec4 leaf = vec4(mix(c1.rgb, c2.rgb, w2), mix(c1.a, c2.a, vPick.z));
        if (vFade < 1.0) {
          // Clumps of about a bough's size, all over the picture and still in it.
          vec2 at = vQ * 11.0 + vTurn * 5.0, i = floor(at), f = at - i; f *= f * (3.0 - 2.0 * f);
          #define LOT(o) fract(52.98 * fract(dot(i + o, vec2(0.0671, 0.5837))))
          float turn = mix(mix(LOT(vec2(0.0)), LOT(vec2(1.0, 0.0)), f.x), mix(LOT(vec2(0.0, 1.0)), LOT(vec2(1.0)), f.x), f.y);
          leaf.a *= STAYS(clamp(turn * 1.5 - 0.25, 0.0, 1.0), vFade);
        }
        vec4 nd = mix(n1, n2, w2);
        leaf.rgb *= leaf.rgb;
        // A trunk is soon thinner than a pixel, and a crown must not hang in the air for that.
        leaf.a = min(1.0, leaf.a * (1.0 + 1.6 * (1.0 - smoothstep(0.12, 0.34, vQ.y))));
        float small = 1.0, lot = dots;
        vec3 ln = normalize(nd.rgb * 2.0 - 1.0);
        vec3 leafN = vec3(ln.x * vTurn.x - ln.z * vTurn.y, ln.y, ln.x * vTurn.y + ln.z * vTurn.x);
        float woody = smoothstep(0.90, 0.98, nd.a), deep = clamp(1.0 - nd.a / 0.88, 0.0, 1.0);
        diffuseColor = vec4(leaf.rgb * mix(vTone, vec3(0.9), woody) * ${damp.toFixed(2)}, leaf.a);`)
      .replace('#include <alphatest_fragment>', cover(q.samples, true))
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(leafN, 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', light(sunDir, wet));
  });
  /** The distance at which the photographs have taken over altogether, in the picture itself. */
  let reach = q.near;
  /**
   * The distances for the picture about to be drawn. In one as small as a
   * mirror's the light copy does from the start and the photographs come in
   * sooner. Returns whether it is one of those.
   */
  const aim = (r: THREE.WebGLRenderer): boolean => {
    const to = r.getRenderTarget();
    const small = to !== null && to.width > to.height * MIRROR;
    range.value = small ? reach * 0.5 : reach;
    mid.value = small ? 0.01 : reach * MID;
    return small;
  };
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  gone.push(quad);
  const REGION = q.lite ? 420 : 260;
  const regions = new Map<string, Planted[]>();
  const cells = new Map<number, number[]>();
  const CELL = 40;
  const cellKey = (x: number, z: number): number => (Math.floor(x / CELL) + 5000) * 20000 + Math.floor(z / CELL) + 5000;
  list.forEach((p, i) => {
    const wide = p.far ? REGION * 3 : REGION;
    const key = `${p.far},${Math.floor(p.x / wide)},${Math.floor(p.z / wide)}`;
    if (!regions.has(key)) regions.set(key, []);
    regions.get(key)!.push(p);
    if (p.far) return;
    const c = cellKey(p.x, p.z);
    if (!cells.has(c)) cells.set(c, []);
    cells.get(c)!.push(i);
  });
  for (const some of regions.values()) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, quad.getAttribute(k));
    const a = new Float32Array(some.length * 4);
    const b = new Float32Array(some.length * 3);
    const c = new Float32Array(some.length * 2);
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    some.forEach((p, k) => {
      const row = rowOf(p);
      const size = (p.tall / models[row].h) * models[row].span;
      a.set([p.x, p.y, p.z, size], k * 4);
      b.set([Math.cos(p.yaw), Math.sin(p.yaw), p.tone], k * 3);
      c.set([row, p.far ? 1 : 0], k * 2);
      box.expandByPoint(v.set(p.x, p.y, p.z)).expandByPoint(v.set(p.x, p.y + size, p.z));
    });
    geo.setAttribute('aTree', new THREE.InstancedBufferAttribute(a, 4));
    geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(b, 3));
    geo.setAttribute('aShot', new THREE.InstancedBufferAttribute(c, 2));
    geo.instanceCount = some.length;
    geo.boundingSphere = box.expandByScalar(14).getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(geo, farMaterial);
    mesh.onBeforeRender = aim;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    gone.push(geo);
  }

  const ROOM = 420;
  /** Which trees one draw has. Only the places in it that changed are sent to the card. */
  const roll = (geo: THREE.BufferGeometry, last?: (i: number) => number) => {
    const tree = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const kind = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aTree', tree);
    geo.setAttribute('aKind', kind);
    const who = new Int32Array(ROOM).fill(-1);
    let lo = ROOM;
    let hi = 0;
    const r = {
      count: 0,
      /** The first of them, which are not behind the eye. */
      ahead: 0,
      /** And those after which there are only ones behind and too far off for a mirror. */
      close: 0,
      add(i: number, size: number) {
        if (r.count >= ROOM) return;
        const k = r.count++;
        if (who[k] === i) return;
        who[k] = i;
        const p = list[i];
        tree.setXYZW(k, p.x, p.y, p.z, size);
        kind.setXYZ(k, Math.cos(p.yaw), Math.sin(p.yaw), last ? last(i) : p.tone);
        lo = Math.min(lo, k);
        hi = k + 1;
      },
      send() {
        if (hi <= lo) return;
        tree.addUpdateRange(lo * 4, (hi - lo) * 4);
        kind.addUpdateRange(lo * 3, (hi - lo) * 3);
        tree.needsUpdate = kind.needsUpdate = true;
        lo = ROOM;
        hi = 0;
      }
    };
    return r;
  };
  /** Where the trees were last sorted from, and which way was forward. */
  const last = new THREE.Vector3(1e9, 0, 0);
  const forward = new THREE.Vector3();
  const seen = new THREE.Vector3();
  /** Metres behind the eye at which a tree counts as behind: its crown, and how far the eye may move before they are sorted again. */
  const BACK = 18;
  /** Whether nothing behind can be in a camera's picture: every corner of it looks forward. */
  const onward = (c: THREE.Camera): boolean => {
    const e = c.projectionMatrix.elements;
    seen.copy(forward).transformDirection(c.matrixWorldInverse);
    const x = c.matrixWorld.elements[12] - last.x;
    const z = c.matrixWorld.elements[14] - last.z;
    return x * forward.x + z * forward.z > -5 && -seen.z > (Math.abs(seen.x) * (1 + Math.abs(e[8]))) / e[0] + (Math.abs(seen.y) * (1 + Math.abs(e[9]))) / e[5];
  };
  const stands = models.map(m => {
    const make = (from: number, count: number) => {
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = m.geometry.index;
      for (const [k, v] of Object.entries(m.geometry.attributes)) geo.setAttribute(k, v);
      geo.setDrawRange(from, count);
      geo.instanceCount = 0;
      // Worked out as the photographs were taken. Left empty, it would be again for each copy as it first came into view.
      geo.boundingSphere = m.geometry.boundingSphere;
      const shown = roll(geo);
      const mesh = new THREE.Mesh(geo, leafMaterial);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.onBeforeRender = (r, _s, camera) => {
        // In a mirror every tree is a light one.
        geo.instanceCount = aim(r) ? (from ? shown.close : 0) : onward(camera) ? shown.ahead : shown.count;
      };
      group.add(mesh);
      gone.push(geo);
      return { mesh, geo, shown };
    };
    gone.push(m.geometry);
    const full = make(0, m.light);
    const light = make(m.light, m.geometry.index!.count - m.light);
    return { full, light, throws: q.cast && !m.small };
  });
  const rowAt = list.map(rowOf);
  // The shadows, all of them in one draw: nothing of this is seen in the picture itself.
  const shade = new THREE.InstancedBufferGeometry();
  shade.index = quad.index;
  for (const k of ['position', 'normal', 'uv']) shade.setAttribute(k, quad.getAttribute(k));
  shade.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const casts = roll(shade, i => rowAt[i]);
  // The renderer gives a shadow the sides and the cut-out of the material seen, whatever its own say.
  const shader = new THREE.Mesh(shade, new THREE.MeshBasicMaterial({ name: 'trees-shade', side: THREE.DoubleSide, alphaTest: 0.5 }));
  shader.customDepthMaterial = shadowMaterial;
  shader.frustumCulled = false;
  shader.matrixAutoUpdate = false;
  shader.castShadow = q.cast;
  shader.onBeforeRender = () => {
    shade.instanceCount = 0;
  };
  shader.onBeforeShadow = () => {
    shade.instanceCount = casts.count;
  };
  group.add(shader);
  gone.push(shade, shader.material);

  /** Where the shadows were last cast round: a camera can stand still while the car goes by. */
  const lit = new THREE.Vector3(1e9, 0, 0);
  let lastReach = 0;
  let fine = -1;
  /** The trees within reach, those behind the eye from the far end back. */
  const found = new Int32Array(list.length);
  const seek = (at: THREE.Vector3, reach: number, each: (i: number) => void): void => {
    for (let a = Math.floor((at.x - reach) / CELL); a <= Math.floor((at.x + reach) / CELL); a++) {
      for (let b = Math.floor((at.z - reach) / CELL); b <= Math.floor((at.z + reach) / CELL); b++) {
        const cell = cells.get((a + 5000) * 20000 + b + 5000);
        if (cell) for (const i of cell) {
          if (Math.hypot(list[i].x - at.x, list[i].z - at.z) < reach) each(i);
        }
      }
    }
  };
  const sizeOf = (i: number): number => list[i].tall / models[rowAt[i]].h;
  return {
    group,
    update(eye, lens, centre, detail = 1) {
      // A little each frame: a step in it would show every tree in between changing at once.
      const want = clamp(detail, 0.6, 1);
      fine = fine < 0 ? want : fine + clamp(want - fine, -0.004, 0.004);
      // A long lens brings the far trees near.
      reach = q.near * clamp(lens, 0.8, 2.4) * fine;
      if (Math.hypot(eye.x - last.x, eye.z - last.z) < 4 && Math.abs(reach - lastReach) < 5 && (!centre || Math.hypot(centre.x - lit.x, centre.z - lit.z) < 6)) return;
      last.copy(eye);
      lastReach = reach;
      // The shadows are looked for ahead of the car, which is forward for every camera that follows it.
      if (centre) forward.set(centre.x - eye.x, 0, centre.z - eye.z).normalize();
      for (const s of stands) s.full.shown.count = s.light.shown.count = 0;
      casts.count = 0;
      if (centre) {
        lit.copy(centre);
        seek(centre, CAST, i => {
          if (stands[rowAt[i]].throws) casts.add(i, sizeOf(i) * models[rowAt[i]].span);
        });
      }
      let front = 0;
      let back = list.length;
      seek(eye, reach + 10, i => {
        const p = list[i];
        if ((p.x - eye.x) * forward.x + (p.z - eye.z) * forward.z < -BACK) found[--back] = i;
        else found[front++] = i;
      });
      const off = (i: number): number => Math.hypot(list[i].x - eye.x, list[i].z - eye.z);
      const near = reach * MID + 10;
      const past = reach * MID * 0.8 - 10;
      // Everything the picture itself needs first, so that it can leave out the rest.
      for (let k = 0; k < front; k++) {
        const i = found[k];
        const away = off(i);
        if (away < near) stands[rowAt[i]].full.shown.add(i, sizeOf(i));
        if (away > past) stands[rowAt[i]].light.shown.add(i, sizeOf(i));
      }
      for (const s of stands) for (const { shown } of [s.full, s.light]) shown.ahead = shown.count;
      for (let k = 0; k < front; k++) if (off(found[k]) <= past) stands[rowAt[found[k]]].light.shown.add(found[k], sizeOf(found[k]));
      for (const mirrored of [true, false]) {
        for (let k = back; k < list.length; k++) {
          const i = found[k];
          const away = off(i);
          // A mirror hangs a little way from the eye the trees are sorted round.
          if (away < reach * 0.5 + 16 !== mirrored) continue;
          if (away < near) stands[rowAt[i]].full.shown.add(i, sizeOf(i));
          stands[rowAt[i]].light.shown.add(i, sizeOf(i));
        }
        if (mirrored) for (const s of stands) s.light.shown.close = s.light.shown.count;
      }
      casts.send();
      shader.visible = casts.count > 0;
      for (const s of stands) {
        for (const o of [s.full, s.light]) o.shown.send();
        s.full.mesh.visible = s.full.shown.count > 0;
        s.light.mesh.visible = s.light.shown.count > 0;
      }
    },
    laid,
    dispose() {
      over = true;
      for (const g of gone) g.dispose();
    }
  };
}
