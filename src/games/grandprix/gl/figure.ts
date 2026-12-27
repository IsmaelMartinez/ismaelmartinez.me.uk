/**
 * People. One modelled figure (`scripts/grandprix/crew.py`), dressed in overalls or in a team shirt, with any of twelve
 * heads and whatever goes on them (`looks.ts`), bent at seventeen joints on the graphics card, so a whole crew is a
 * handful of draws. A troupe is a set of them; each is posed by saying where the body, the hips and the hands are, and
 * the rest works itself out: feet that stay where they are put, a head that turns to what is looked at and a chest that
 * goes a little way with it.
 */
import * as THREE from 'three';
import { LAMPLIGHT } from './build';
import { SPONSOR } from './livery';
import type { Look } from './looks';
import { painted } from './slim';
import { squash } from './squash';
import { loadPack } from './pack';
import { TEAM_IDS, TEAMS } from '../teams';
import { clamp } from '../../engine/math';
import figureUrl from '../assets/crew.bin?url';
import maskUrl from '../assets/crew.webp?url';
import normalUrl from '../assets/crew-n.webp?url';
import staffUrl from '../assets/staff.webp?url';
import staffNUrl from '../assets/staff-n.webp?url';
import facesUrl from '../assets/faces.webp?url';
import headUrl from '../assets/head.webp?url';
import headNUrl from '../assets/head-n.webp?url';

const NAMES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R', 'grip.L', 'grip.R'] as const;
type Name = (typeof NAMES)[number];
const BONES = NAMES.length;

/** What the packed file says about the figure besides its shapes. */
interface Facts {
  bones: Record<Name, [number[], number[]]>;
  neck: P3;
  middle: P3;
  eyes: P3;
  lips: number;
  hem: number;
  wrist: number;
  /** Where a shirt goes into its trousers. */
  tuck: number;
  faces: { skin: P3; woman: boolean; gone: number }[];
}

/** What there is of it without its pictures. */
export interface Shapes {
  /** Overalls and a shirt, the heads that go on both, and one shape for anybody further off. */
  near: THREE.BufferGeometry;
  shirt: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  /** Where each corner of each of the heads is, which way it faces and how far the hair stands off it there. */
  forms: THREE.DataTexture;
  rest: Record<Name, { from: THREE.Vector3; long: number; back: THREE.Matrix4 }>;
  facts: Facts;
}

export interface Figure extends Shapes {
  mask: THREE.Texture;
  normal: THREE.Texture;
  staff: THREE.Texture;
  staffN: THREE.Texture;
  faces: THREE.Texture;
  headMask: THREE.Texture;
  headN: THREE.Texture;
  /** The most of a troupe that are drawn in full at once; the machine's level sets it. */
  most: number;
}

/** Corners of a head to a row of `forms`, two places each. */
const ROW = 512;

export async function loadFigure(): Promise<Figure> {
  const loader = new THREE.TextureLoader();
  const sheet = async (url: string, srgb = false): Promise<THREE.Texture> => {
    const t = painted(await loader.loadAsync(url));
    t.flipY = false;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const [shapes, mask, normal, staff, staffN, faces, headMask, headN] = await Promise.all([
    loadShapes(figureUrl), sheet(maskUrl), sheet(normalUrl), sheet(staffUrl), sheet(staffNUrl), sheet(facesUrl, true), sheet(headUrl), sheet(headNUrl)
  ]);
  return { ...shapes, mask, normal, staff, staffN, faces, headMask, headN, most: 1e9 };
}

/** Made ready for the card once it is known how fine they have to be: where only a few are drawn in full, half as large. */
function ready(f: Figure): void {
  if (sized.has(f)) return;
  sized.add(f);
  for (const [t, holds] of [[f.mask, 'apart'], [f.normal, 'colour'], [f.staff, 'apart'], [f.staffN, 'colour'], [f.faces, 'colour'], [f.headMask, 'apart'], [f.headN, 'colour']] as const) {
    const image = t.image as HTMLImageElement | null;
    if (!image) continue;
    if (f.most < FEW) {
      const small = document.createElement('canvas');
      [small.width, small.height] = [image.width / 2, image.height / 2];
      const c = small.getContext('2d')!;
      c.imageSmoothingQuality = 'high';
      c.drawImage(image, 0, 0, small.width, small.height);
      t.image = small;
    }
    squash(t, holds);
  }
}
const sized = new WeakSet<Figure>();
/** Fewer drawn in full than this is a small machine. */
const FEW = 40;

export async function loadShapes(url: string): Promise<Shapes> {
  const { head: facts, data } = await loadPack<Facts>(url);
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
  // The heads share their triangles; where the corners are is read from a sheet, a face to a band of it.
  const corners = data.codeHead.length;
  const rows = Math.ceil(corners / ROW);
  const store = new Uint16Array(ROW * 2 * rows * facts.faces.length * 4);
  const half = THREE.DataUtils.toHalfFloat;
  facts.faces.forEach((_, f) => {
    for (let i = 0; i < corners; i++) {
      const from = f * corners + i;
      const k = ((f * rows + Math.floor(i / ROW)) * ROW + (i % ROW)) * 8;
      for (let q = 0; q < 3; q++) {
        store[k + q] = half(data.positionHead[from * 3 + q] / 50000);
        store[k + 4 + q] = half(data.normalHead[from * 3 + q] / 127);
      }
      store[k + 3] = half(data.tuftHead[from] / 5000);
    }
  });
  const forms = painted(new THREE.DataTexture(store, ROW * 2, rows * facts.faces.length, THREE.RGBAFormat, THREE.HalfFloatType));
  forms.needsUpdate = true;
  const head = new THREE.BufferGeometry();
  head.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(data.positionHead.subarray(0, corners * 3), (v, k) => v / 50000 + facts.neck[k % 3]), 3));
  head.setAttribute('uv', new THREE.BufferAttribute(data.uvHead as Uint16Array, 2, true));
  head.setAttribute('aCode', new THREE.BufferAttribute(Float32Array.from(data.codeHead), 1));
  head.setAttribute('aHold', new THREE.BufferAttribute(data.holdHead as Uint8Array, 2, true));
  head.setIndex(new THREE.BufferAttribute(data.indexHead as Uint16Array, 1));
  const rest = {} as Figure['rest'];
  for (const n of NAMES) {
    const [a, b] = facts.bones[n].map(p => new THREE.Vector3(...p));
    // At rest everything faces +z but the feet, whose upper side faces up.
    const m = frame(new THREE.Matrix4(), a, b, n.startsWith('foot') ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1));
    rest[n] = { from: a, long: a.distanceTo(b), back: m.invert() };
  }
  return { near: shape(''), shirt: shape('Shirt'), head, far: shape('Far'), forms, rest, facts };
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

/** Where the left cup of a headset is on the figure, on its outside. */
const CUP: P3 = [0.112, 1.632, 0.055];
/** Arms folded, on the figure as modelled and facing +z: each wrist, and which way the hand goes on from it. The left goes under the right. */
const FOLD: [P3, P3][] = [[[-0.06, 1.17, 0.18], [-0.95, 0.06, -0.3]], [[0.065, 1.2, 0.228], [0.9, 0.22, -0.36]]];
/** From the wrist to the middle of what is held: along the hand, and out of the palm for an open hand and a closed one. */
const PALM = { along: 0.09, open: 0.014, shut: 0.034 } as const;
/** Half the width and depth of a chest with an arm beside it, and how far its middle is in front of the shoulders'. */
const RIBS = { wide: 0.222, deep: 0.178, ahead: 0.03 } as const;

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Facing, 0 along +x, growing towards +z. */
  a: number;
  /** Height of the hips; about 0.94 standing up straight. For somebody of the usual height: the rest are scaled. */
  hip: number;
  /** How far the back bends forward, radians. */
  lean: number;
  /** Where in the step, for somebody who runs on the spot; a body that moves takes its steps from the ground it covers. */
  step: number;
  /** How much of a run it is, from 0 to 1. */
  run: number;
  /** Where the hands are in the same axes as x and z, or null to let them hang. */
  left: P3 | null;
  right: P3 | null;
  /** Turns the head towards this, and the chest a little way with it, where given. */
  look?: P3 | null;
  /** Seconds since it was last posed; where it is left out, the time between two pictures. */
  dt?: number;
  /** On a stool: the hips at `hip`, the feet out in front. */
  sit?: boolean;
  /** A hand to that side of the headset, wherever the head is turned. */
  ear?: 'left' | 'right';
  /** The hands lie on something, palms down; or they are under it, palms up, both or one. */
  flat?: boolean;
  up?: boolean | 'left' | 'right';
  /** The arms are folded, and where the hands would be is not asked. */
  fold?: boolean;
  /** Seconds a hand takes from one thing to the next; a third of one where it is left out. */
  over?: number;
  /** How closed the hands are, from 0 to 1, or the left and the right. Left out, they close on what they are given. */
  grip?: number | readonly [number, number];
}

export interface Troupe {
  mesh: THREE.Group;
  pose(i: number, p: Pose): void;
  /** A soft shadow under something the figures have set down, where x and z are in their axes. Asked for anew each frame. */
  blot(x: number, y: number, z: number, wide: number, deep: number, dark: number): void;
  /** `team` puts that team's backer on the chest and back; -1 leaves the patches plain. Without a look, a closed helmet on the figure as modelled. */
  wear(i: number, suit: THREE.Color, trim: THREE.Color, hat: THREE.Color, team?: number, look?: Look, lit?: boolean): void;
  /** Sends the poses to the card. With an eye, only those within sight of it are drawn, and the far ones lightly; those under a roof throw nothing into the sun's shadows. */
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

/** Places in `dress` to a person. */
const PLACES = 10;
const f1 = (v: number): string => v.toFixed(5);

/** What both the light and the full shapes know about whoever they are drawing. */
const WORN = /* glsl */ `
  uniform sampler2D dress;
  // 0 suit and team, 1 the second colour and whether it is a shirt, 2 hat and whether that is a helmet, 3 skin and face, 4 hair and how far it has gone back,
  // 5 beard, moustache, what is worn on the head and whether there is a pass, 6 the cups over the ears and whether the overalls are a rain jacket, 7 gloves and whether there is a clipboard, 8 trousers and shoes, 9 how much of a garage's lamplight falls on them, how worn the overalls are, what shows where they are undone at the neck (nought is done up), and pads on the knees (1) a rag in the pocket (2) and overalls tied round the waist (4).
  vec4 who(int row, int k) { return texelFetch(dress, ivec2(k, row), 0); }
  bool has(float bits, float one) { return mod(floor(bits / one), 2.0) > 0.5; }
`;
/** Whoever stands in a garage is lit by its tubes and has less of the day, as the walls round him have (`materials.ts`). */
const LAMPS = /* glsl */ `
  float roofed = who(int(vRow + 0.5), 9).r;
  totalEmissiveRadiance = diffuseColor.rgb * ${LAMPLIGHT} * roofed * (0.4 + 0.34 * (vec4(normal, 0.0) * viewMatrix).y);
  // Tubes on every side leave an edge of light even on the darkest face.
  totalEmissiveRadiance += roofed * 0.05 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);`;
const ROOF = '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.0 - 0.55 * roofed; reflectedLight.indirectSpecular *= 1.0 - 0.55 * roofed;';
const [CAP, EARS, MIKE, BAND, GLASSES, TAIL] = [1, 2, 4, 8, 16, 32];

/** `mirrored` is for a troupe hung in a group turned inside out, so that what they wear still reads forwards. */
export function createTroupe(f: Figure, count: number, shadows = true, mirrored = false): Troupe {
  ready(f);
  const store = new Float32Array(BONES * 3 * 4 * count);
  const bones = new THREE.DataTexture(store, BONES * 3, count, THREE.RGBAFormat, THREE.FloatType);
  bones.needsUpdate = true;
  const colours = new Float32Array(PLACES * 4 * count);
  const dress = new THREE.DataTexture(colours, PLACES, count, THREE.RGBAFormat, THREE.FloatType);
  const at = new Float32Array(count * 3);
  const names = backers();
  const L = f.rest;
  const { neck, middle, eyes, lips, hem, tuck, faces } = f.facts;
  const [heel, toe] = f.facts.bones['foot.L'];
  const long = Math.hypot(toe[0] - heel[0], toe[2] - heel[2]);
  // The left hand as it was modelled: along it, and out of its palm. scripts/grandprix/crew.py lays the clipboard by the same two.
  const [wrist, along] = [L['hand.L'].from, new THREE.Vector3(...f.facts.bones['hand.L'][1]).sub(L['hand.L'].from).normalize()];
  const palm = new THREE.Vector3(0, 0, 1).addScaledVector(along, -along.z).normalize().cross(along).negate();
  const v3 = (v: THREE.Vector3): string => `vec3(${v.toArray().map(f1).join()})`;
  const top = L['upper.L'].from.y;
  const elbow = L['fore.L'].from;
  const shoulderAt = L['upper.L'].from;
  const shared = { bones: { value: bones }, dress: { value: dress }, names: { value: names }, forms: { value: f.forms } };
  const DEFINES = {
    FLIP: mirrored ? '-1.0' : '1.0', HEAD: f1(neck[1] + 0.13), MID: `vec2(${f1(top - 0.183)}, ${f1(top - 0.183)})`, TOP: f1(top), HEM: f1(hem), WAIST: f1(L.chest.from.y), TUCK: f1(tuck), EYES: f1(eyes[1]), LIPS: f1(lips),
    NECK: `vec3(${neck.map(f1).join()})`, MIDDLE: `vec3(${middle.map(f1).join()})`, ROWS: Math.ceil(f.head.getAttribute('aCode').count / ROW),
    // The top of a foot, and which way it goes.
    INSTEP: `vec4(${[heel[0], heel[2] + 0.03, (toe[0] - heel[0]) / long, (toe[2] - heel[2]) / long].map(f1).join()})`,
    // Along the arm from the shoulder to the wrist, for what is only on part of it.
    ARM: `vec3(${[elbow.x - shoulderAt.x, elbow.y - shoulderAt.y, elbow.z - shoulderAt.z].map(f1).join()})`, SHOULDER: `vec3(${shoulderAt.toArray().map(f1).join()})`, ELBOW: `vec3(${elbow.toArray().map(f1).join()})`,
    WRIST: v3(wrist), ALONG: v3(along), PALM: v3(palm),
    FORE: `vec3(${L['hand.L'].from.clone().sub(elbow).toArray().map(f1).join()})`
  };
  const JOINTS = /* glsl */ `
    attribute float aCode; attribute float aRow; uniform sampler2D bones; varying float vCode; varying float vRow; centroid varying vec3 vRest; centroid varying vec3 vFace;
    ${WORN}
    mat4 boneAt(float b) {
      int x = int(b) * 3, y = int(aRow);
      vec4 p = texelFetch(bones, ivec2(x, y), 0), q = texelFetch(bones, ivec2(x + 1, y), 0), r = texelFetch(bones, ivec2(x + 2, y), 0);
      return mat4(p.x, q.x, r.x, 0.0, p.y, q.y, r.y, 0.0, p.z, q.z, r.z, 0.0, p.w, q.w, r.w, 1.0);
    }`;
  /** Bends a body; whatever this person does not have on is drawn in to a point. */
  const bend = (s: THREE.WebGLProgramParametersWithUniforms): void => {
    Object.assign(s.uniforms, shared);
    s.defines = { ...s.defines, ...DEFINES };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aBone; attribute vec4 aWeight;\n${JOINTS}`)
      .replace('void main() {', /* glsl */ `void main() {
        mat4 bent = boneAt(aBone.x) * aWeight.x + boneAt(aBone.y) * aWeight.y + boneAt(aBone.z) * aWeight.z + boneAt(aBone.w) * aWeight.w;
        vCode = aCode; vRow = aRow; vRest = position; vFace = normal;
        // Nobody wears a belt over sleeves he has tied.
        bool lid = who(int(aRow), 2).a > 0.5; float gear = who(int(aRow), 5).b;
        bool off = aCode > 2.5 && aCode < 4.5 ? !lid : aCode > 12.5 ? who(int(aRow), 7).a < 0.5 : aCode > 11.5 ? lid || !has(gear, ${f1(EARS)}) : aCode > 10.5 ? lid || !has(gear, ${f1(CAP)}) : aCode > 9.5 ? lid : aCode > 8.5 ? who(int(aRow), 5).a < 0.5 : aCode > 0.5 && aCode < 1.5 && position.y > 0.8 && has(who(int(aRow), 9).a, 4.0);`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(bent) * normal);')
      .replace('#include <begin_vertex>', /* glsl */ `
        // The hand under a clipboard is flat against it.
        vec3 at_ = position, hand_ = position - WRIST;
        if (aCode > 5.5 && aCode < 6.5 && position.x > 0.0 && who(int(aRow), 7).a > 0.5) at_ -= PALM * max(0.0, dot(hand_, PALM) - 0.026) * step(0.0, dot(hand_, ALONG));
        // Overalls let down lie round him in a roll, thickest where the sleeves are knotted.
        if (aCode > 6.5 && aCode < 7.5 && has(who(int(aRow), 9).a, 4.0)) {
          vec2 knot_ = (position.xy - vec2(-0.012, TUCK - 0.05)) / 0.05;
          at_ += normal * (0.03 * smoothstep(TUCK - 0.115, TUCK - 0.07, position.y) * (1.0 - 0.8 * smoothstep(TUCK - 0.025, TUCK, position.y)) + 0.026 * exp(-dot(knot_, knot_)) * step(0.0, position.z));
        }
        vec3 transformed = off ? vec3(0.0) : (bent * vec4(at_, 1.0)).xyz;`);
  };
  /** `open` where one can see up a sleeve. */
  const cloth = (map: THREE.Texture, normalMap: THREE.Texture, afar: number, open = false): THREE.MeshStandardMaterial => {
    // Green is up the picture here and three.js takes it for down a sheet that is not turned over.
    const m = new THREE.MeshStandardMaterial({ name: 'figure', map, normalMap, normalScale: new THREE.Vector2(1.25, -1.25), side: open ? THREE.DoubleSide : THREE.FrontSide });
    m.customProgramCacheKey = () => `figure${mirrored}${open}`;
    m.onBeforeCompile = s => {
      bend(s);
      s.uniforms.afar = { value: afar };
      s.vertexShader = s.vertexShader.replace('= off ?', '= off || fract(aRow) > 0.25 ?');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vCode; varying float vRow; centroid varying vec3 vRest; centroid varying vec3 vFace; uniform sampler2D names; uniform float afar;\n${WORN}${STITCH}`)
        .replace('#include <map_fragment>', /* glsl */ `
        // The mask: r shade in the folds, g the second colour, b white patches and the visor.
        vec3 mask = texture2D(map, vMapUv).rgb;
        int row = int(vRow + 0.5);
        float one = float(row);
        vec4 first = who(row, 0), other_ = who(row, 1), skin = who(row, 3);
        vec3 suit = first.rgb, trim = other_.rgb, hat = who(row, 2).rgb;
        bool smart = other_.a > 0.5;
        float code = vCode;
        vec3 side = vec3(abs(vRest.x), vRest.yz);
        float arm = dot(side - SHOULDER, ARM) / dot(ARM, ARM) * step(0.19, side.x);
        // Far off a shirt is only another way to paint the overalls.
        if (afar > 0.5 && smart) {
          mask.gb = vec2(0.0);
          if (code < 0.5) code = vRest.y < TUCK && arm < 0.5 ? 7.0 : arm > 0.62 ? 6.0 : 0.0;
          else if (code > 4.5 && code < 5.5) code = 6.0;
        }
        // The shade in an armpit was worked out with the arm beside it.
        vec3 pit = side - SHOULDER + vec3(0.015, 0.1, 0.0);
        mask.r = mix(mask.r, 1.0, 0.75 * exp(-dot(pit, pit) / 0.007));
        // The outside of a sleeve is all of one colour, wherever a fold may have turned it.
        if (!smart && code < 0.5) mask.g = max(mask.g, smoothstep(0.008, 0.018, vRest.y - SHOULDER.y - (side.x - SHOULDER.x) * (ELBOW.y - SHOULDER.y) / (ELBOW.x - SHOULDER.x)) * step(0.215, side.x) * step(side.x, ELBOW.x));
        float second = smoothstep(0.35, 0.65, mask.g), third = smoothstep(0.35, 0.65, mask.b);
        float rough = 0.86;
        float ahead = smoothstep(0.1, 0.4, vFace.z);
        float behind = step(vFace.z, 0.0);
        // The weave, for as long as it can be seen.
        vec3 grain = fwidth(vRest);
        float weave = (1.0 - smoothstep(0.00025, 0.0006, max(grain.x, max(grain.y, grain.z)))) * sin(vRest.x * 2600.0) * sin(vRest.y * 2600.0);
        vec3 worn;
        if (code < 0.5 && !smart) {
          // In the rain it is a jacket, and what is below it are trousers.
          float coat = who(row, 6).a, below = coat * (1.0 - smoothstep(0.918, 0.922, vRest.y));
          worn = mix(suit, trim, second);
          // Piping along the joins, and pads on the knees that have seen some tarmac.
          worn = mix(worn, vec3(0.55), (1.0 - smoothstep(0.1, 0.24, abs(mask.g - 0.46))) * 0.8);
          vec4 kept = who(row, 9);
          float pad = float(has(kept.a, 1.0)) * (1.0 - coat) * (1.0 - smoothstep(0.062, 0.075, abs(vRest.y - 0.5))) * smoothstep(0.35, 0.6, vFace.z);
          worn = mix(worn, vec3(0.03) + 0.02 * step(0.5, fract(vRest.y * 60.0)), pad);
          rough = mix(rough, 0.62, pad);
          // The seam a sleeve is set in with, and the cloth drawn up along it.
          float armhole = side.x - 0.185 - 0.12 * (vRest.y - SHOULDER.y), at_arm = smoothstep(SHOULDER.y - 0.15, SHOULDER.y - 0.13, vRest.y);
          worn *= (1.0 - 0.5 * line(armhole, 0.0018) * at_arm) * (1.0 - 0.2 * exp(-armhole * armhole / 0.0004) * (0.7 + 0.3 * sin(vRest.y * 240.0 + vRest.z * 90.0)) * at_arm);
          // How it is made: a zip down the front under its flap, a belt, a pocket on each thigh, tape round the shins.
          float trunk = step(1.06, vRest.y) * step(vRest.y, 1.5) * step(abs(vRest.x), 0.2);
          float legs = step(vRest.y, 0.96);
          worn *= 1.0 - 0.5 * line(abs(vRest.x) - 0.021, 0.0016) * trunk * ahead;
          float zip = line(vRest.x, 0.0045) * trunk * ahead * step(1.08, vRest.y);
          worn = mix(worn, vec3(0.42) * (0.55 + 0.45 * step(0.5, fract(vRest.y * 160.0))), zip * (1.0 - third));
          // From close to, the belt is a real one.
          float belt = afar * (1.0 - coat) * (1.0 - smoothstep(0.021, 0.024, abs(vRest.y - WAIST))) * step(abs(vRest.x), 0.24);
          worn = mix(worn, vec3(0.016), belt);
          float outer = smoothstep(0.45, 0.7, abs(vFace.x)) * smoothstep(0.1, 0.13, side.x) * legs * (1.0 - coat);
          vec2 pk = abs(vec2(vRest.z, vRest.y - 0.76)) - vec2(0.055, 0.075);
          worn *= 1.0 - 0.55 * line(max(pk.x, pk.y), 0.002) * outer;
          worn *= 1.0 - 0.45 * line(vRest.y - 0.805, 0.0018) * outer * step(pk.x, 0.0);
          worn *= 1.0 - 0.4 * line(vRest.z, 0.0014) * outer;
          float tape = (1.0 - coat) * (1.0 - smoothstep(0.014, 0.016, abs(vRest.y - 0.24)));
          worn = mix(worn, vec3(0.5, 0.52, 0.52), tape * legs);
          rough = mix(rough, 0.3, tape * legs);
          // Nobody's are clean by Sunday: brake dust from the shins down and where hands get wiped.
          float soil = speck(vRest.xy * 9.0 + one * 7.3) * 0.65 + speck(vRest.zy * 31.0 + one) * 0.35;
          float grime = smoothstep(0.42, 0.8, soil) * (0.1 + 0.3 * kept.g + (0.25 + 0.5 * kept.g) * (1.0 - smoothstep(0.15, 0.62, vRest.y)));
          // Most of all where he kneels, sits and wipes his hands, and at the cuffs.
          vec3 seat = (vRest - vec3(sign(vRest.x) * 0.09, 0.88, -0.12)) / vec3(0.09, 0.1, 0.09), thigh = (vRest - vec3(sign(vRest.x) * 0.13, 0.72, 0.09)) / vec3(0.05, 0.1, 0.07);
          float kneel = (vRest.y - 0.5) / 0.09;
          float rubbed = max(max(exp(-dot(seat, seat)), exp(-dot(thigh, thigh))), max(exp(-kneel * kneel) * smoothstep(0.1, 0.5, vFace.z), smoothstep(1.55, 1.95, arm)));
          grime = max(grime, rubbed * smoothstep(0.2, 0.62, soil) * (0.15 + 0.6 * kept.g));
          worn = mix(worn, vec3(0.045, 0.04, 0.036), grime * (1.0 - 0.8 * coat));
          worn = mix(worn * (1.0 - 0.6 * coat * line(vRest.y - 0.922, 0.003)), who(row, 8).rgb, below);
          rough = mix(rough, mix(0.34, 0.8, below), coat);
          worn *= 1.0 + 0.1 * weave;
          // Undone at the neck: what is worn under it, and the skin over that.
          float down_ = NECK.y - 0.075 - vRest.y, gape = 0.04 * (1.0 - down_ / 0.115) - abs(vRest.x);
          float open_ = step(0.02, kept.b) * (1.0 - coat) * ahead * step(1.2, vRest.y) * step(down_, 0.115);
          worn = mix(worn, mix(trim, vec3(0.42), 0.3) * 0.8, open_ * smoothstep(-0.009, -0.0075, gape) * step(gape, 0.0));
          float shirt_ = smoothstep(0.02, 0.022, down_ + vRest.x * vRest.x * 9.0);
          worn = mix(worn, mix(skin.rgb * 0.8, vec3(kept.b) * (0.8 + 0.2 * step(0.004, down_ - 0.02 + vRest.x * vRest.x * 9.0)), shirt_) * (0.4 + 0.6 * smoothstep(0.0, 0.012, gape)), open_ * smoothstep(-0.0005, 0.0005, gape));
          // A rag out of the back pocket.
          float hangs = 0.8 + 0.016 * sin(vRest.x * 160.0 + one);
          float rag = float(has(kept.a, 2.0)) * (1.0 - coat) * behind * step(abs(abs(vRest.x) - 0.105), 0.026) * step(hangs, vRest.y) * step(vRest.y, 0.905) * step(0.0, vRest.x * (mod(one, 2.0) - 0.5));
          worn = mix(worn, mix(vec3(0.42, 0.41, 0.38), vec3(0.09, 0.08, 0.07), 0.7 * soil) * (0.75 + 0.25 * sin(vRest.x * 300.0)), rag);
          // The backer's name, on the chest and larger across the back.
          vec2 at = vec2(FLIP * mix(vRest.x, 0.012 - vRest.x, behind) / mix(0.215, 0.255, behind) + 0.5, (vRest.y - mix(MID.x, MID.y, behind)) / 0.075 + 0.5);
          float ink = first.a > 0.5 && abs(at.x - 0.5) < 0.5 && abs(at.y - 0.5) < 0.5 ? texture2D(names, vec2(at.x, (first.a - at.y) / 8.0)).r : 0.0;
          worn = mix(worn, mix(vec3(0.66), vec3(0.02, 0.022, 0.03), ink), third);
        }
        else if (code < 0.5) {
          worn = mix(suit, trim, second);
          // Where the panels are sewn, the buttons under the collar, and the backer on the breast and across the shoulders.
          worn *= 1.0 - 0.35 * line(mask.g - 0.5, 0.05) * (1.0 - afar);
          float vest = float(has(who(row, 9).a, 4.0));
          float placket = step(TOP - 0.13, vRest.y) * ahead * (1.0 - vest);
          worn *= 1.0 - 0.4 * line(abs(vRest.x) - 0.014, 0.0012) * placket;
          vec2 b = vec2(vRest.x, fract((vRest.y - TOP) / 0.045) * 0.045 - 0.0225);
          worn = mix(worn, vec3(0.5), (1.0 - smoothstep(0.0045, 0.0055, length(b))) * placket);
          vec2 at = vec2(FLIP * mix(vRest.x - 0.066 * FLIP, 0.008 - vRest.x, behind) / mix(0.071, 0.27, behind) + 0.5, (vRest.y - TOP + mix(0.13, 0.15, behind)) / mix(0.022, 0.08, behind) + 0.5);
          float ink = first.a > 0.5 && abs(at.x - 0.5) < 0.5 && abs(at.y - 0.5) < 0.5 && arm < 0.3 ? texture2D(names, vec2(at.x, (first.a - at.y) / 8.0)).r : 0.0;
          float pale = dot(worn, vec3(0.3, 0.6, 0.1));
          worn = mix(worn, pale > 0.22 ? vec3(0.02, 0.022, 0.03) : vec3(0.72), ink * (1.0 - vest));
          // A ribbon round the neck for the pass.
          float hung = who(row, 5).a * ahead * step(1.19, vRest.y) * (1.0 - smoothstep(0.0045, 0.0055, abs(abs(vRest.x) - (vRest.y - 1.19) * 0.21)));
          worn = mix(worn, trim * 0.6 + 0.02, hung * (1.0 - afar));
          worn *= 0.94 + 0.12 * speck(vRest.xy * 7.0 + one) + 0.08 * weave;
        }
        else if (code < 1.5) { worn = mix(vec3(0.022), suit * 0.75, who(row, 6).a); rough = mix(0.55, 0.34, who(row, 6).a); }
        else if (code < 2.5) {
          // A boot or a shoe: a sole, a cap over the toes, and laces up a tongue.
          bool light_ = who(row, 8).a > 0.1;
          worn = light_ ? vec3(who(row, 8).a) : vec3(0.022);
          vec2 q = side.xz - INSTEP.xy, g = vec2(dot(q, INSTEP.zw), dot(q, vec2(-INSTEP.w, INSTEP.z)));
          float upper = smoothstep(0.25, 0.5, vFace.y) * step(-0.005, g.x) * step(g.x, 0.085);
          worn = mix(worn, light_ ? worn * 0.8 : vec3(0.05), (1.0 - smoothstep(0.018, 0.02, abs(g.y))) * upper);
          worn = mix(worn, light_ ? vec3(0.6) : vec3(0.26), (1.0 - smoothstep(0.016, 0.018, abs(g.y))) * upper * line(fract(g.x / 0.0155 + g.y * 9.0) - 0.5, 0.17));
          worn *= 1.0 - 0.45 * max(line(abs(g.y) - 0.0215, 0.0012) * upper, line(g.x - 0.108 + g.y * g.y * 9.0, 0.0014) * step(0.02, vRest.y));
          float sole = 1.0 - smoothstep(0.022, 0.0235, vRest.y);
          worn = mix(worn, light_ ? vec3(0.42) : vec3(0.07), sole);
          rough = mix(light_ ? 0.6 : 0.42, 0.8, sole);
        }
        else if (code < 3.5) {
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
        else if (code < 4.5) { worn = vec3(0.035); rough = 0.8; }
        else if (code < 5.5) { worn = who(row, 7).rgb; rough = 0.62; }
        else if (code < 6.5) {
          worn = skin.rgb * (0.93 + 0.14 * speck(vRest.xy * 26.0 + one));
          rough = 0.5;
          // A watch: a strap square to the arm, with its face on the back of the wrist.
          float down = (1.0 - dot(side - ELBOW, FORE) / dot(FORE, FORE)) * length(FORE) - 0.034;
          float has_ = step(0.0, vRest.x) * mod(one, 2.0) * (1.0 - afar);
          worn = mix(worn, vec3(0.02), line(down, 0.0085) * has_);
          float dial = length(vec2(down, side.z - ELBOW.z - FORE.z * 0.87)), glass = step(0.3, vFace.y) * has_;
          worn = mix(worn, vec3(0.45), (1.0 - smoothstep(0.0145, 0.016, dial)) * glass);
          worn = mix(worn, vec3(0.03), (1.0 - smoothstep(0.011, 0.0125, dial)) * glass);
          rough = mix(rough, 0.2, (1.0 - smoothstep(0.0145, 0.016, dial)) * glass);
        }
        else if (code < 7.5) {
          worn = who(row, 8).rgb;
          // A crease down the front, the pockets, and the fly.
          worn *= 1.0 - 0.3 * line(side.x - 0.095, 0.0016) * ahead * step(vRest.y, 0.86);
          worn *= 1.0 - 0.4 * line(side.x - 0.115 - (TUCK - 0.02 - vRest.y) * 0.32, 0.0012) * step(TUCK - 0.16, vRest.y) * step(0.0, vFace.z);
          worn *= 1.0 - 0.4 * line(vRest.x - 0.008, 0.0015) * ahead * step(0.86, vRest.y);
          // Overalls let down: the top half rolled round him, its sleeves knotted in front and hanging.
          float tied = float(has(who(row, 9).a, 4.0));
          float roll = tied * smoothstep(TUCK - 0.085, TUCK - 0.08, vRest.y + 0.008 * sin(atan(vRest.x, vRest.z) * 5.0 + one));
          // One hangs lower than the other, as they do, and both spread to the cuff.
          float drop_ = TUCK - 0.06 - vRest.y, long_ = vRest.x > -0.012 ? 0.34 : 0.24;
          float off_ = abs(abs(vRest.x + 0.012) - 0.03 - 0.2 * drop_) - 0.024 - 0.045 * max(0.0, drop_);
          float ends = tied * ahead * (1.0 - smoothstep(-0.001, 0.001, off_)) * step(drop_, long_) * step(0.0, drop_);
          float knot = tied * ahead * (1.0 - smoothstep(0.036, 0.04, length((vRest.xy - vec2(-0.012, TUCK - 0.05)) * vec2(1.0, 1.25))));
          vec3 let_ = who(row, 8).rgb, cuff = who(row, 2).rgb;
          worn = mix(worn, let_ * (0.82 + 0.18 * sin(vRest.y * 150.0 + sin(vRest.x * 26.0 + one) * 2.0)), roll);
          worn = mix(worn, mix(let_ * (0.92 + 0.12 * sin(off_ * 260.0)), cuff, step(long_ - 0.035, drop_)), ends);
          worn = mix(worn, let_ * (0.72 + 0.3 * sin(vRest.x * 170.0 + vRest.y * 60.0)), knot);
          // What they throw on the leg behind them.
          worn *= 1.0 - 0.55 * tied * ahead * (1.0 - ends) * (1.0 - knot) * (1.0 - smoothstep(0.0, 0.012, off_)) * step(drop_, long_ + 0.01) * step(0.0, drop_);
          worn *= 1.0 - 0.6 * line(vRest.y - TUCK + 0.094, 0.007) * tied * (1.0 - ends);
          worn *= 1.0 + 0.1 * weave;
          rough = 0.9;
        }
        else if (code < 8.5) { worn = (smart ? trim : suit) * (1.0 + 0.1 * weave); rough = 0.88; }
        else if (code < 9.5) { worn = vRest.y > 1.165 ? trim : mix(vec3(0.7), vec3(0.12), step(abs(vRest.x), 0.02) * step(vRest.y, 1.155) * step(1.125, vRest.y)); rough = 0.25; }
        else if (code < 10.5) {
          // A head from thirty metres: skin, and hair behind a line.
          vec3 d = vRest - MIDDLE;
          float round_ = atan(abs(d.x), d.z);
          float hair = smoothstep(-0.006, 0.006, d.y - mix(0.066, -0.085, smoothstep(0.95, 2.2, round_)));
          vec4 h = who(row, 4), g = who(row, 5);
          worn = mix(skin.rgb, h.rgb, hair * (1.0 - 0.8 * h.a * step(0.05, d.y) * step(round_, 1.4)));
          worn = mix(worn, h.rgb, max(g.r, 0.0) * 0.8 * step(d.y, -0.055) * step(round_, 1.4) * step(NECK.y - 0.01, vRest.y));
          worn = mix(worn, vec3(0.01), float(has(g.b, ${f1(GLASSES)})) * step(abs(d.y), 0.02) * step(round_, 0.7));
          worn = mix(worn, hat, float(has(g.b, ${f1(BAND)})) * step(abs(d.y - 0.05), 0.016));
          rough = 0.6;
        }
        else if (code < 11.5) { worn = hat; rough = 0.85; }
        else if (code > 12.5) {
          // A clipboard, and what is written on it.
          float row_ = fract(dot(vRest, normalize(FORE)) * 90.0);
          worn = code > 13.5 ? vec3(0.66) * (1.0 - 0.75 * step(row_, 0.28) * step(0.35, speck(vRest.xz * 160.0))) : vec3(0.12, 0.06, 0.025);
          rough = 0.6;
        }
        else { worn = vRest.y > MIDDLE.y + 0.035 ? vec3(0.02) : who(row, 6).rgb; rough = 0.4; }
        diffuseColor.rgb = worn * (code > 5.5 && code < 6.5 ? pow(vec3(mask.r), vec3(0.7, 1.0, 1.15)) : code > 9.5 ? vec3(0.9) : vec3(0.25 + 0.75 * mask.r));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
        .replace('#include <emissivemap_fragment>', LAMPS)
        .replace('#include <lights_fragment_end>', ROOF);
    };
    return m;
  };

  const heads = new THREE.MeshStandardMaterial({ name: 'heads', map: f.faces, normalMap: f.headN, normalScale: new THREE.Vector2(0.9, -0.9), side: THREE.DoubleSide });
  heads.customProgramCacheKey = () => `heads${mirrored}`;
  heads.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, { shade: { value: f.headMask } });
    s.defines = { ...s.defines, ...DEFINES };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 aHold; uniform sampler2D forms;\n${JOINTS}`)
      .replace('void main() {', /* glsl */ `void main() {
        int mine = int(aRow), id = gl_VertexID;
        vec4 about = who(mine, 5); float gear = about.b; bool cap = has(gear, ${f1(CAP)});
        ivec2 from = ivec2((id % ${ROW}) * 2, id / ${ROW} + int(who(mine, 3).a) * ROWS);
        vec4 here = texelFetch(forms, from, 0); vec3 facing = texelFetch(forms, from + ivec2(1, 0), 0).xyz;
        // Hair lies flat under a cap and a band, and a beard has some thickness.
        vec3 place = here.xyz + NECK;
        float round_ = (place.y - MIDDLE.y - 0.05 + 0.006 * (1.0 - normalize(place.xz - MIDDLE.xz + 0.0001).y)) / 0.02; round_ *= round_;
        float tuft = here.w * (1.0 - 0.9 * aHold.x * float(cap)) * (1.0 - 0.93 * float(has(gear, ${f1(BAND)})) * exp(-round_ * round_));
        place += facing * (tuft + aHold.y * 0.007 * max(0.0, about.r - 0.3));
        // What goes down inside the clothes keeps close to the neck at the sides and behind, or it comes out through them when he bends.
        vec2 out_ = place.xz - NECK.xz;
        place.xz = NECK.xz + out_ * mix(1.0, min(1.0, 0.056 / max(length(out_), 0.001)), aCode < 0.5 ? (1.0 - smoothstep(NECK.y - 0.05, NECK.y - 0.022, place.y)) * (1.0 - smoothstep(0.0, 0.03, out_.y)) : 0.0);
        bool off = aCode > 9.5 ? !has(gear, ${f1(TAIL)}) : aCode > 7.5 ? !has(gear, ${f1(GLASSES)}) : aCode > 6.5 ? !has(gear, ${f1(BAND)}) : aCode > 5.5 ? !has(gear, ${f1(MIKE)}) : aCode > 3.5 ? !has(gear, ${f1(EARS)}) : aCode > 1.5 && !cap;
        float up = smoothstep(NECK.y - 0.075, NECK.y - 0.012, place.y);
        mat4 bent = boneAt(1.0) * (1.0 - up) + boneAt(2.0) * up;
        vCode = aCode; vRow = aRow; vRest = place; vFace = facing;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(bent) * facing);')
      .replace('#include <begin_vertex>', 'vec3 transformed = off ? vec3(0.0) : (bent * vec4(place, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vCode; varying float vRow; centroid varying vec3 vRest; centroid varying vec3 vFace; uniform sampler2D shade; uniform sampler2D names;\n${WORN}${STITCH}`)
      .replace('#include <map_fragment>', /* glsl */ `
        int row = int(vRow + 0.5);
        vec4 hat = who(row, 2), skin = who(row, 3), hair = who(row, 4), about = who(row, 5);
        float rough = 0.8;
        vec3 worn;
        vec3 d = vRest - MIDDLE;
        if (vCode < 1.5) {
          // Twelve faces to a sheet; r is shade, g how far above the hairline, b the hairs of the head and, on the face, where a beard grows.
          vec3 mask = texture2D(shade, vMapUv).rgb;
          vec2 cell = (vec2(mod(skin.a, 4.0), floor(skin.a / 4.0)) + clamp(vMapUv, 0.004, 0.996)) / vec2(4.0, 3.0);
          worn = textureGrad(map, cell, dFdx(vMapUv) / vec2(4.0, 3.0), dFdy(vMapUv) / vec2(4.0, 3.0)).rgb;
          rough = vCode > 0.5 ? 0.12 : 0.52 - 0.1 * (1.0 - smoothstep(0.0, 0.03, abs(d.x))) * step(0.0, d.z);
          float above = (mask.g - 0.5) * 0.05, comb = mask.b;
          float round_ = atan(abs(d.x), d.z);
          float part = fract(float(row) * 0.618) * 2.0 - 1.0;
          above -= 0.013 * max(0.0, clamp(d.x / 0.04, -1.0, 1.0) * part) * step(0.0, d.z) * step(-0.012, above);
          float grown = smoothstep(-0.008, 0.013, above + (comb - 0.5) * 0.014) * (1.0 - hair.a * 0.9 * (1.0 - smoothstep(0.7, 1.35, round_)) * (0.55 + 0.45 * comb));
          float chin = above < -0.012 ? comb : 0.0;
          float lip = smoothstep(LIPS + 0.001, LIPS + 0.006, vRest.y) * (1.0 - smoothstep(0.026, 0.036, abs(d.x)));
          float fuzz = speck(vRest.xy * 900.0) * 0.5 + 0.5 * speck(vRest.zy * 700.0);
          float beard = clamp(chin * max(about.r, about.g * lip) * (0.7 + 0.6 * fuzz), 0.0, 1.0);
          worn = mix(worn, hair.rgb * (0.45 + 0.9 * fuzz), beard * 0.92);
          worn = mix(worn, hair.rgb * (0.25 + 1.7 * comb), grown);
          // The brows are painted dark, and take after the hair.
          float brow = smoothstep(EYES + 0.007, EYES + 0.012, vRest.y) * (1.0 - smoothstep(EYES + 0.036, EYES + 0.044, vRest.y)) * (1.0 - smoothstep(0.06, 0.07, abs(d.x))) * step(0.0, d.z);
          brow *= 1.0 - smoothstep(0.3, 0.75, dot(worn, vec3(0.3, 0.6, 0.1)) / dot(skin.rgb, vec3(0.3, 0.6, 0.1)));
          worn = mix(worn, hair.rgb * 0.8 + skin.rgb * 0.06, brow * (0.42 + 0.33 * speck(vec2(vRest.x * 1300.0 + vRest.y * 700.0, vRest.y * 260.0))));
          // Blood near the skin at the ears and the end of the nose, more of it in some than in others.
          float flush_ = max(smoothstep(0.066, 0.078, abs(d.x)) * step(EYES - 0.06, vRest.y) * step(vRest.y, EYES + 0.045), (1.0 - smoothstep(0.012, 0.024, abs(d.x))) * smoothstep(EYES - 0.056, EYES - 0.046, vRest.y) * (1.0 - smoothstep(EYES - 0.03, EYES - 0.014, vRest.y)) * smoothstep(0.08, 0.1, d.z));
          if (vCode < 0.5) worn *= mix(vec3(1.0), vec3(1.1, 0.82, 0.78), flush_ * (1.0 - grown) * (0.4 + 0.6 * fract(float(row) * 0.37)));
          rough = mix(rough, 0.7, max(grown, beard));
          // Light that gets into skin comes out redder, so shade there is never grey.
          worn *= pow(vec3(0.12 + 0.88 * mask.r), mix(vec3(0.75, 1.05, 1.15), vec3(1.0), max(grown, vCode)));
          if (vCode < 0.5) worn *= 0.5 + 0.5 * smoothstep(NECK.y - 0.088, NECK.y - 0.045, vRest.y);
          else {
            // An eye is in the shade of its lid, is not white, and has a light in it.
            worn *= vec3(0.62, 0.6, 0.58) * (1.0 - 0.6 * smoothstep(EYES + 0.0005, EYES + 0.0055, vRest.y));
            worn += 0.75 * (1.0 - smoothstep(0.0007, 0.0013, length(vec2(abs(d.x) - 0.0312 - 0.0016 * sign(d.x), vRest.y - EYES - 0.0018))));
          }
        }
        else if (vCode < 3.5) {
          // Six panels sewn together, a button on top and a badge in front.
          float a = atan(d.x, d.z);
          worn = hat.rgb * (1.0 - 0.35 * line(fract(a / 1.0472 + 0.5) - 0.5, 0.008) * step(vCode, 2.5));
          vec2 at = vec2(FLIP * d.x / 0.085 + 0.5, (d.y - 0.088) / 0.026 + 0.5);
          float team = who(row, 0).a;
          float ink = team > 0.5 && vCode < 2.5 && d.z > 0.0 && abs(at.x - 0.5) < 0.5 && abs(at.y - 0.5) < 0.5 ? texture2D(names, vec2(at.x, (team - at.y) / 8.0)).r : 0.0;
          worn = mix(worn, dot(hat.rgb, vec3(0.3, 0.6, 0.1)) > 0.22 ? vec3(0.02, 0.022, 0.03) : vec3(0.72), ink);
          worn *= 0.55 + 0.45 * smoothstep(0.0, 0.3, dot(vFace, vec3(0.0, 1.0, 0.0)) + 0.6);
          rough = 0.88;
        }
        else if (vCode < 4.5) { worn = who(row, 6).rgb; rough = 0.36; }
        else if (vCode < 6.5) { worn = vec3(0.018); rough = 0.5; }
        else if (vCode < 7.5) { worn = hat.rgb * (0.85 + 0.15 * step(0.5, fract(vRest.y * 220.0))); rough = 0.92; }
        else if (vCode < 8.5) { worn = vec3(0.012, 0.011, 0.012); rough = 0.06; }
        else if (vCode < 9.5) { worn = vec3(0.03); rough = 0.35; }
        else { worn = hair.rgb * (0.6 + 0.8 * speck(vec2(atan(d.x, -d.z) * 40.0 + vRest.x * 300.0, vRest.y * 14.0))); rough = 0.6; }
        diffuseColor.rgb = worn;`)
      .replace('#include <normal_fragment_maps>', 'if (vCode < 0.5) {\n#include <normal_fragment_maps>\n}')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <emissivemap_fragment>', LAMPS)
      .replace('#include <lights_fragment_end>', ROOF);
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = bend;
  const group = new THREE.Group();
  const layer = (source: THREE.BufferGeometry, m: THREE.Material): { m: THREE.Mesh; g: THREE.InstancedBufferGeometry; rows: THREE.InstancedBufferAttribute } => {
    const g = new THREE.InstancedBufferGeometry();
    // Its own buffers over the same numbers, so that one troupe leaving takes nothing from another.
    const own = (o: THREE.BufferAttribute): THREE.BufferAttribute => new THREE.BufferAttribute(o.array, o.itemSize, o.normalized);
    g.setIndex(own(source.index!));
    for (const k in source.attributes) g.setAttribute(k, own(source.attributes[k] as THREE.BufferAttribute));
    const rows = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    rows.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aRow', rows);
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { m: mesh, g, rows };
  };
  const [overalls, shirts, afar] = [cloth(f.mask, f.normal, 0), cloth(f.staff, f.staffN, 0, true), cloth(f.mask, f.normal, 1)];
  const layers = { suit: layer(f.near, overalls), shirt: layer(f.shirt, shirts), head: layer(f.head, heads), far: layer(f.far, afar) };
  // One shape is enough of a shadow for all of them.
  layers.far.m.castShadow = shadows;
  layers.far.m.customDepthMaterial = depth;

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
  const v = { f: V(), l: V(), up: V(), H: V(), W: V(), N: V(), T: V(), a: V(), b: V(), c: V(), d: V(), e: V(), h: V(), n: V(), o: V(), side: V(), p: V(), q: V(), g: V(), c2: V() };
  const M = new THREE.Matrix4();
  const S3 = V();
  const chest = new THREE.Matrix4();
  const unchest = new THREE.Matrix4();
  const forth = V();
  const aloft = V();
  const hand = new THREE.Matrix4();
  const skull = new THREE.Matrix4();
  const parts = NAMES.map(n => L[n]);
  const [HIPS, CHEST, SKULL] = [0, 1, 2];
  /** The bones of each side by number. */
  const SIDES = (['L', 'R'] as const).map((s, n) => {
    const at = (bone: string): number => NAMES.indexOf(`${bone}.${s}` as Name);
    return { n, thigh: at('thigh'), shin: at('shin'), foot: at('foot'), upper: at('upper'), fore: at('fore'), hand: at('hand'), grip: at('grip') };
  });
  /** Lays a bone from a to b. `thick` and `long` are this person's build beside the figure as modelled. */
  const set = (i: number, n: number, a: THREE.Vector3, b: THREE.Vector3, front: THREE.Vector3, thick: number, long: number): THREE.Matrix4 => {
    frame(M, a, b, front).scale(S3.set(thick, long, thick)).multiply(parts[n].back);
    const e = M.elements;
    const k = (i * BONES + n) * 12;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) store[k + r * 4 + c] = e[c * 4 + r];
    return M;
  };
  /** The joint between a and b, bent towards `way`; b is pulled in if it is out of reach. */
  const bendAt = (out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, one: number, two: number, way: THREE.Vector3): void => {
    v.n.subVectors(b, a);
    const far = v.n.length() || 1e-3;
    const len = clamp(far, Math.abs(one - two) + 0.02, (one + two) * 0.9994);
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
  const half = Math.abs(L['thigh.L'].from.x);
  /** How far one hip goes up and the other down when all the weight is on one leg. */
  const HANG = 0.0105;
  const ankle = L['foot.L'].from.y;
  const ease = (a: number, b: number, x: number): number => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  /** How far an arm is out of the chest at the elbow and along the forearm; less than nought is inside. */
  const clear = (elbow: THREE.Vector3, wrist: THREE.Vector3): number => {
    let least = 9;
    for (const t of [0, 0.3, 0.6]) {
      v.h.lerpVectors(elbow, wrist, t).applyMatrix4(unchest);
      // An arm that hangs beside the ribs is thinner than one that lies across them, and below the belt there are none.
      least = Math.min(least, Math.hypot(v.h.x / RIBS.wide, (v.h.z - RIBS.ahead) / RIBS.deep) - 1 + ease(1.02, 0.9, v.h.y));
    }
    return least;
  };
  const turnTo = (from: number, to: number, by: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * by;

  /** What each of them carries from one picture to the next. */
  interface Row {
    fresh: boolean;
    x: number;
    z: number;
    /** Which way it is going, and where in the stride, from 0 to 1. */
    wx: number;
    wz: number;
    gait: number;
    going: number;
    feet: { x: number; z: number; a: number; t: number; fx: number; fz: number; fa: number }[];
    yaw: number;
    nod: number;
    roll: number;
    weight: number;
    /** How much further down he has to bend for his hands to reach what they are after, being taller than the figure. */
    stoop: number;
    grip: [number, number];
    /** How far each shoulder is drawn in and down, from 0 for an arm in the air to 1. */
    drawn: [number, number];
    /** What each hand is about (nothing, a hold, the headset), where it was before that in the body's own axes, and how far it has got. */
    arms: { kind: number; t: number; from: THREE.Vector3; was: THREE.Vector3; turn: THREE.Vector3; turned: THREE.Vector3; goal: THREE.Vector3 }[];
    clock: number;
    tall: number;
    wide: number;
    woman: boolean;
    shirt: boolean;
    helmet: boolean;
    roofed: boolean;
  }
  const people: Row[] = Array.from({ length: count }, (_, i) => ({
    fresh: true, x: 0, z: 0, wx: 0, wz: 0, gait: (i * 0.381) % 1, going: 0, feet: [0, 1].map(() => ({ x: 0, z: 0, a: 0, t: 1, fx: 0, fz: 0, fa: 0 })),
    yaw: 0, nod: 0, roll: 0, weight: 0, stoop: 0, grip: [0.5, 0.5], drawn: [1, 1], arms: [0, 1].map(() => ({ kind: 0, t: 1, from: V(), was: V(), turn: V(), turned: V(), goal: V() })), clock: (i * 7.13) % 40, tall: 1, wide: 1, woman: false, shirt: false, helmet: true, roofed: false
  }));
  /** Seconds between the last two pictures. */
  let beat = 1 / 60;
  let last = 0;
  /** Those drawn in full in the last picture, who are given up a little later than they are taken on. */
  const full = new Uint8Array(count);
  const range = new Float32Array(count);
  const order: number[] = [];

  return {
    mesh: group,
    pose(i, p) {
      moved = true;
      const r = people[i];
      const dt = Math.min(0.1, p.dt ?? beat);
      r.clock += dt;
      const soon = (rate: number): number => (r.fresh ? 1 : 1 - Math.exp(-dt * rate));
      const tall = r.tall;
      const wide = r.wide;
      const F = v.f.set(Math.cos(p.a), 0, Math.sin(p.a));
      // To the figure's own left.
      const S = v.l.set(F.z, 0, -F.x);
      at.set([p.x, p.y, p.z], i * 3);
      const run = clamp(p.run, 0, 1);
      const low = clamp((0.86 - p.hip) / 0.35, 0, 1);
      const lean = p.lean + run * 0.2 + r.stoop;
      const idle = (1 - run) * (1 - low) * (p.sit ? 0.3 : 1);
      // ---- how far it has come, and so where it is in its stride
      const [mx, mz] = [p.x - r.x, p.z - r.z];
      const gone = Math.hypot(mx, mz);
      if (gone > 1.2) r.fresh = true;
      const pace = (0.5 + 0.58 * run) * tall;
      if (r.fresh) [r.wx, r.wz, r.going] = [F.x, F.z, run > 0.05 ? 1 : 0];
      else if (gone > 1e-5) {
        const k = Math.min(1, gone * 9);
        r.wx += (mx / gone - r.wx) * k;
        r.wz += (mz / gone - r.wz) * k;
        r.gait = (r.gait + gone / (2 * pace)) % 1;
      } else if (run > 0.05) r.gait = (((p.step / (2 * Math.PI)) % 1) + 1) % 1;
      [r.x, r.z] = [p.x, p.z];
      r.going = clamp(r.going + (run > 0.05 ? dt / 0.16 : -dt / 0.1), 0, 1);
      const walks = run > 0.05;
      const on = 0.62 - 0.22 * run;
      const swing = Math.cos(2 * Math.PI * (r.gait - on / 2 + 0.25)) * run;
      // ---- the feet: carried by the ground while they are on it, and moved one at a time when it is only a matter of standing elsewhere
      const kneels = p.hip < 0.66 && !p.sit && !walks;
      for (const s of SIDES) {
        const n = s.n;
        const q = n ? -1 : 1;
        const foot = r.feet[n];
        const stance = p.sit ? [0.3, half + 0.05] : kneels ? (n ? [0.26, 0.15] : [-0.42, 0.11]) : [low * 0.1 * q + 0.03 * q * (i % 2 ? 1 : -1), half + 0.035 + low * 0.1 + (i % 3) * 0.012];
        const [ahead, out] = [stance[0] * tall, stance[1] * tall * q];
        const [ix, iz, ia] = [p.x + F.x * ahead + S.x * out, p.z + F.z * ahead + S.z * out, p.a - q * (kneels ? 0.05 : 0.17 + 0.05 * (i % 4))];
        if (r.fresh) Object.assign(foot, { x: ix, z: iz, a: ia, t: 1 });
        if (walks) {
          foot.t = 1;
          continue;
        }
        const other = r.feet[1 - n];
        if (foot.t >= 1 && other.t >= 1) {
          const off = Math.hypot(ix - foot.x, iz - foot.z);
          const far = Math.hypot(ix - other.x, iz - other.z);
          // The one that is further out goes first.
          if ((off > 0.085 || Math.abs(Math.atan2(Math.sin(ia - foot.a), Math.cos(ia - foot.a))) > 0.42) && (n === 1 || off >= far * 0.5)) Object.assign(foot, { t: 0, fx: foot.x, fz: foot.z, fa: foot.a });
        }
        if (foot.t < 1) {
          foot.t = Math.min(1, foot.t + dt / 0.27);
          const k = ease(0, 1, foot.t);
          foot.x = foot.fx + (ix - foot.fx) * k;
          foot.z = foot.fz + (iz - foot.fz) * k;
          foot.a = turnTo(foot.fa, ia, k);
        }
      }
      // ---- hips: carried on one leg and then the other by somebody with nothing to do
      const sway = Math.sin(r.clock * 0.31 + i) + 0.6 * Math.sin(r.clock * 0.173 + i * 2.4);
      r.weight += (clamp(sway * 2.2, -1, 1) * idle * (p.left && p.right ? 0.45 : 1) - r.weight) * soon(1.6);
      const breath = Math.sin(r.clock * (1.5 + 0.2 * (i % 3)) + i) * (1 - run);
      const up = (out: THREE.Vector3, tip: number, side: number): THREE.Vector3 => out.copy(F).multiplyScalar(Math.sin(tip)).setY(Math.cos(tip)).addScaledVector(S, side);
      const bob = 0.03 * run * Math.cos(4 * Math.PI * (r.gait - (on + 0.5) / 2));
      v.H.set(p.x, 0, p.z).addScaledVector(F, (p.sit ? 0 : -0.12 * low) - 0.1 * Math.sin(lean) * (1 - low)).addScaledVector(S, 0.05 * r.weight * tall);
      let hips = (Math.min(p.hip, 0.945) - run * 0.045 + bob) * tall;
      // Somebody who stands does so on a straight leg, wherever its foot is, and lets the other hip drop.
      const drop = HANG * r.weight * tall;
      const stands = p.sit ? 0 : ease(0.86, 0.91, p.hip) * (1 - r.going);
      if (stands) {
        const long = (parts[SIDES[0].thigh].long + parts[SIDES[0].shin].long) * 0.9988 * tall;
        const [l, d] = r.feet.map((foot, n) => Math.sqrt(long ** 2 - Math.min(0.2, (v.H.x + S.x * half * (1 - 2 * n) * tall * wide - foot.x) ** 2 + (v.H.z + S.z * half * (1 - 2 * n) * tall * wide - foot.z) ** 2)));
        hips += (Math.min(l - drop, d + drop) + ankle * tall - hips) * stands;
      }
      v.H.y = p.y + hips - 0.16 * r.stoop * tall;
      up(v.T, lean * 0.45, (-HANG / half) * r.weight).normalize();
      v.W.copy(v.H).addScaledVector(v.T, L.hips.long * tall);
      const twist = 0.2 * swing;
      // ---- what is looked at: the eyes would be there first, then the head, and the chest a little
      let yaw = 0.16 * idle * Math.sin(r.clock * 0.23 + i * 1.7) * Math.sin(r.clock * 0.61 + i);
      const chestTip = lean * 1.1 + 0.012 * breath;
      let nod = lean * 0.55 + low * 0.1 + 0.03;
      const busy = p.fold ? 0 : Number(Boolean(p.left)) + Number(Boolean(p.right));
      if (p.look) {
        v.b.set(...p.look).sub(v.W).addScaledVector(F, -0.05);
        const flat = Math.hypot(v.b.x, v.b.z);
        const free = r.shirt || busy < 2 ? 1.35 : 1.1;
        // Behind him is out of the question, and he settles for as far as it goes.
        yaw = clamp(Math.atan2(v.b.dot(S), v.b.dot(F)), -free, free);
        nod = clamp(-Math.atan2(v.b.y - 0.55 * tall, Math.max(0.3, flat)), chestTip - 0.75, chestTip + 0.6);
      }
      r.yaw += (yaw - r.yaw) * soon(p.look ? 6.5 : 2.5);
      r.nod += (nod - r.nod) * soon(6);
      const part = busy < 2 ? 0.3 : 0.14;
      v.side.copy(F).addScaledVector(S, -twist + r.yaw * part * 0.35 * (1 - run));
      set(i, HIPS, v.H, v.W, v.side, wide * (r.woman ? 1.03 : 1), tall);
      // One arm at work lifts its own shoulder and drops the other; hands off to one side take the chest with them.
      const [hl, hr] = busy ? [p.left ? p.left[1] : p.y + 0.85 * tall, p.right ? p.right[1] : p.y + 0.85 * tall] : [0, 0];
      let aside = 0;
      if (busy) {
        v.b.set(0, 0, 0);
        if (p.left) v.b.add(v.c.set(...p.left));
        if (p.right) v.b.add(v.c.set(...p.right));
        aside = clamp((v.b.multiplyScalar(1 / busy).sub(v.W).dot(S) - (busy === 1 ? (p.left ? 0.2 : -0.2) : 0)) * 0.3, -0.16, 0.16);
      }
      r.roll += (clamp((hr - hl) * 0.11, -0.11, 0.11) + aside + 0.1 * r.weight - r.roll) * soon(9);
      up(v.T, chestTip, r.roll).normalize();
      v.N.copy(v.W).addScaledVector(v.T, L.chest.long * tall);
      const cy = r.yaw * part + clamp(r.roll * -0.6, -0.1, 0.1);
      v.side.copy(F).multiplyScalar(Math.cos(cy)).addScaledVector(S, Math.sin(cy) + twist * 1.25);
      chest.copy(set(i, CHEST, v.W, v.N, v.side, wide * (r.woman ? 0.92 : 1), tall));
      unchest.copy(chest).invert();
      forth.setFromMatrixColumn(chest, 2).normalize();
      aloft.setFromMatrixColumn(chest, 1).normalize();
      const big = (0.55 + 0.45 * tall) * (r.woman ? 0.965 : 1);
      v.side.copy(F).multiplyScalar(Math.cos(r.yaw)).addScaledVector(S, Math.sin(r.yaw));
      v.T.copy(v.side).multiplyScalar(Math.sin(r.nod)).setY(Math.cos(r.nod)).addScaledVector(S, 0.35 * r.roll + 0.03 * Math.sin(r.clock * 0.4 + i * 3));
      v.a.copy(v.N).addScaledVector(v.T, L.head.long);
      skull.copy(set(i, SKULL, v.N, v.a, v.side, big, big));
      print(i * 3 + 2, v.H.x, p.y + LAID, v.H.z, p.a, 0.66, 0.56, 0.5 + 0.2 * low, 0);
      let short = -1;
      for (const s of SIDES) {
        const n = s.n;
        const q = n ? -1 : 1;
        const foot = r.feet[n];
        const slim = wide ** 0.7 * (r.woman ? 0.94 : 1);
        const sleeve = slim * (r.shirt ? 1 : 0.93);
        // ---- the leg
        let rise = Math.sin(Math.PI * foot.t) * (foot.t < 1 ? 0.055 : 0);
        let tip = 0;
        if (walks || r.going > 0) {
          const k = (r.gait + (n ? 0.5 : 0)) % 1;
          const reach = on * pace;
          const air = (k - on) / (1 - on);
          const ahead = k < on ? reach * (1 - (2 * k) / on) : reach * (2 * ease(0, 1, air) - 1);
          const wide_ = half * 0.62 * q * tall;
          const [x, z] = [p.x + r.wx * ahead + S.x * wide_, p.z + r.wz * ahead + S.z * wide_];
          if (walks) {
            const c = r.going;
            foot.x += (x - foot.x) * c;
            foot.z += (z - foot.z) * c;
            foot.a = turnTo(foot.a, p.a - q * 0.08, c);
          }
          // Down on the heel, off from the toe, and folded up behind on the way through.
          tip = (k < on ? 0.75 * ease(0.62 * on, on, k) - 0.24 * ease(0.16 * on, 0, k) : air < 0.55 ? 0.75 + 0.35 * run * Math.sin((Math.PI * air) / 0.55) - 0.75 * ease(0.1, 0.55, air) : -0.24 * ease(0.55, 1, air)) * r.going;
          rise = Math.max(rise, ((k < on ? 0 : (0.06 + 0.24 * run) * Math.sin(Math.PI * air ** 0.75)) + Math.max(0, Math.sin(tip)) * 0.13) * r.going);
        }
        v.a.copy(v.H).addScaledVector(S, half * q * tall * wide).setY(v.H.y + drop * q);
        const knee = kneels && n === 0;
        if (knee) rise = 0.05;
        v.b.set(foot.x, p.y + ankle * tall + rise, foot.z);
        v.p.set(Math.cos(foot.a), 0, Math.sin(foot.a));
        v.c.copy(v.p).multiplyScalar(0.7).addScaledVector(F, 0.5).addScaledVector(S, q * (knee ? 0.04 : 0.05 + low * 0.24)).setY(knee ? -0.6 : 0.12);
        bendAt(v.d, v.a, v.b, parts[s.thigh].long * tall, parts[s.shin].long * tall, v.c);
        v.e.subVectors(v.d, v.b);
        set(i, s.thigh, v.a, v.d, square(v.h, v.e, v.a, v.d, F), slim, tall);
        v.e.subVectors(v.d, v.a);
        // The shin turns with the foot as much as with the knee.
        set(i, s.shin, v.d, v.b, square(v.h, v.e.normalize().addScaledVector(v.p, 0.8), v.d, v.b, F), slim, tall);
        const down = 0.42 + (knee ? 1.15 : tip);
        v.e.copy(v.p).multiplyScalar(Math.cos(down)).setY(-Math.sin(down)).add(v.b);
        print(i * 3 + n, v.b.x + v.p.x * 0.07, p.y + LAID, v.b.z + v.p.z * 0.07, foot.a, 0.30, 0.19, 0.95, Math.max(0, rise - 0.02));
        set(i, s.foot, v.b, v.e, v.h.copy(v.p).multiplyScalar(Math.sin(down)).setY(Math.cos(down)), tall * (r.woman ? 0.94 : 1), tall);
        // ---- the arm
        v.a.copy(parts[s.upper].from).applyMatrix4(chest);
        // An arm that hangs draws its shoulder in and down; as modelled it is half raised.
        const lifts = p.fold ? 0 : p.ear === (n ? 'right' : 'left') ? 1 : ease(-0.25, 0.05, ((n ? p.right : p.left)?.[1] ?? -9) - v.a.y);
        r.drawn[n] += (1 - lifts - r.drawn[n]) * soon(12);
        v.a.addScaledVector(S, -0.02 * q * tall * r.drawn[n]).y += (0.003 * breath - 0.008 * r.drawn[n]) * tall;
        const want = p.fold ? null : n ? p.right : p.left;
        const other = p.fold ? null : n ? p.left : p.right;
        const [one, two] = [parts[s.upper].long * tall, parts[s.fore].long * tall];
        const ear = p.ear === (n ? 'right' : 'left');
        const kind = ear ? 2 : want ? 1 : p.fold ? 3 : 0;
        const arm = r.arms[n];
        const under = !ear && (p.up === true || p.up === (n ? 'right' : 'left'));
        const flat = !ear && p.flat;
        const size = 0.5 + 0.5 * tall * (r.woman ? 0.92 : 1);
        // The fingers turn at the knuckles; as modelled they are round a handle.
        r.grip[n] += ((kind === 3 ? 0.45 : (typeof p.grip === 'object' ? p.grip[n] : p.grip) ?? (kind ? (ear ? 0.5 : flat || under ? 0.25 : 1) : walks ? 0.85 : 0.5)) - r.grip[n]) * soon(12);
        if (ear) {
          v.g.set(CUP[0] * q, CUP[1], CUP[2]).applyMatrix4(skull);
          v.b.copy(v.g).addScaledVector(S, 0.047 * q).addScaledVector(F, 0.015).setY(v.g.y - 0.085);
        } else if (want) {
          v.g.set(...want);
          v.c.subVectors(v.g, v.a);
          // The shoulder goes with a long reach, and up with a high one.
          const over = clamp(v.c.length() - 0.42, 0, 0.12);
          v.a.addScaledVector(v.c.normalize(), over * 0.4);
          v.a.y += clamp((v.g.y - v.a.y + 0.12) * 0.22, 0, 0.05);
          v.b.copy(v.g).addScaledVector(v.c, -0.075);
        } else if (kind) v.b.set(...FOLD[n][0]).applyMatrix4(chest);
        else {
          const back = Math.cos(2 * Math.PI * (r.gait - on / 2 + 0.25)) * q;
          v.b.copy(v.a).addScaledVector(F, 0.095 + 0.02 * breath + 0.16 * run - back * 0.34 * run + 0.1 * low).addScaledVector(S, q * (0.052 + 0.035 * (wide - 1) * 4 - 0.07 * run * Math.max(0, -back) - 0.02 * r.weight * q)).setY(v.a.y - (0.51 - run * 0.2 - 0.1 * low - run * 0.09 * Math.max(0, -back)) * tall);
          if (p.sit) v.b.copy(v.H).addScaledVector(F, 0.33).addScaledVector(S, 0.13 * q).setY(v.H.y + 0.12);
        }
        // From one thing to the next the hand takes its time, and so it does to the same thing somewhere else.
        if (want) v.c.copy(v.g).sub(v.e.set(p.x, p.y, p.z)).set(v.c.dot(F), v.c.y, v.c.dot(S));
        if (kind !== arm.kind || (want && v.c.distanceTo(arm.goal) > 0.1 + 5 * dt)) {
          arm.t = r.fresh ? 1 : 0;
          arm.from.copy(arm.was);
          arm.turn.copy(arm.turned);
        }
        arm.kind = kind;
        if (want) arm.goal.copy(v.c);
        arm.t = Math.min(1, arm.t + dt / (p.over ?? 0.3));
        const got = ease(0, 1, arm.t);
        /** Puts the elbow where it belongs for the wrist: down and back, but out in front of a hand that is held up, and never in the ribs. */
        const bends = (): void => {
          const high = kind && kind < 3 ? ease(-0.12, 0.08, v.b.y - v.a.y) : 0;
          v.c.copy(F).multiplyScalar(kind === 3 ? 0.1 : -0.55 + 1.1 * high).addScaledVector(S, (kind ? 0.36 - 0.06 * high : 0.1) * q).setY(-0.75);
          bendAt(v.d, v.a, v.b, one, two, v.c);
          let room = clear(v.d, v.b);
          if (room >= 0) return;
          // Round the line from the shoulder to the wrist, outwards, until it is clear.
          const round = 0.16 * (Math.sign(v.c.crossVectors(v.n, v.o).dot(S) * q) || 1);
          for (let k = 0; k < 12; k++) {
            const had = room;
            v.d.sub(v.a).applyAxisAngle(v.n, round).add(v.a);
            room = clear(v.d, v.b);
            if (room >= 0 || room < had - 1e-4) {
              v.d.sub(v.a).applyAxisAngle(v.n, -round * (room >= 0 ? room / (room - had) : 1)).add(v.a);
              return;
            }
          }
        };
        /** Which way the hand goes on from the wrist (`v.q`), and which way its thumb is (`v.o`). */
        const turns = (): void => {
          v.e.subVectors(v.a, v.d);
          square(v.h, v.e, v.d, v.b, F);
          v.p.subVectors(v.b, v.d).normalize();
          v.q.copy(v.p);
          if (kind === 3) {
            v.q.set(...FOLD[n][1]).transformDirection(chest);
            v.o.copy(aloft);
          } else if (kind) {
            // As far as a wrist will towards what it is on, with the palms of a pair facing one another.
            v.o.subVectors(v.g, v.b).normalize();
            if (ear) v.q.lerp(v.o, 0.92 * got).normalize();
            else if (v.o.dot(v.p) > -0.2) v.q.addScaledVector(v.o, 0.45 * got).normalize();
            v.c.set(0, 0, 0);
            if (other && !ear) v.c.set(...other).sub(v.g);
            const apart = v.c.length();
            // On a table the hand lies flat, whatever the arm does.
            if (flat || under) v.q.setY(v.q.y * (1 - 0.8 * got)).normalize();
            if (flat) v.c.set(-q * v.q.z, 0, q * v.q.x);
            else if (under) v.c.set(q * v.q.z, 0, -q * v.q.x);
            else if (apart > 0.08 && apart < 0.8) v.c.multiplyScalar(q / apart).cross(v.q);
            else v.c.set(0, 1, 0).addScaledVector(S, -0.5 * q).addScaledVector(F, v.q.y > 0.6 ? -1 : 0);
            square(v.o, v.c, v.b, v.c2.copy(v.b).add(v.q), v.h);
            v.o.multiplyScalar(0.85).addScaledVector(v.h, 0.15);
          } else v.o.copy(F).addScaledVector(S, -0.35 * q).addScaledVector(v.h, 0.2);
        };
        // The wrist stops short of what the hand holds, by as much as the palm is out in front of it.
        if (want) for (let k = 0; k < 3; k++) {
          bends();
          turns();
          v.o.addScaledVector(v.q, -v.o.dot(v.q)).normalize();
          v.b.copy(v.g).addScaledVector(v.q, -PALM.along * size).addScaledVector(v.c.crossVectors(v.q, v.o), -q * (PALM.open + (PALM.shut - PALM.open) * r.grip[n]) * size);
        }
        if (want && v.b.y < v.a.y - 0.25) short = Math.max(short, v.b.distanceTo(v.a) - 0.97 * (one + two));
        if (got < 1) v.b.lerp(v.c.set(p.x, p.y + arm.from.y, p.z).addScaledVector(F, arm.from.x).addScaledVector(S, arm.from.z), 1 - got);
        bends();
        turns();
        if (got < 1) v.o.normalize().lerp(arm.turn, 1 - got);
        v.e.subVectors(v.b, v.d);
        set(i, s.upper, v.a, v.d, square(v.c2, v.e, v.a, v.d, F), sleeve, tall);
        const [wx, wz] = [v.b.x - p.x, v.b.z - p.z];
        arm.was.set(wx * F.x + wz * F.z, v.b.y - p.y, wx * S.x + wz * S.z);
        arm.turned.copy(v.o);
        v.c.copy(v.h).addScaledVector(v.o, 0.8);
        set(i, s.fore, v.d, v.b, square(v.a, v.c, v.d, v.b, v.h), sleeve, tall);
        v.a.copy(v.b).add(v.q);
        hand.copy(set(i, s.hand, v.b, v.a, v.o, size, size));
        const open = (1 - r.grip[n]) * 0.85;
        v.d.copy(parts[s.grip].from).applyMatrix4(hand);
        v.c.crossVectors(v.q, v.o).normalize();
        v.o.addScaledVector(v.q, -v.o.dot(v.q)).normalize();
        v.a.copy(v.q).multiplyScalar(Math.cos(open)).addScaledVector(v.c, -q * Math.sin(open)).add(v.d);
        set(i, s.grip, v.d, v.a, v.o, size, size);
      }
      r.stoop += clamp(short * 2.2, -r.stoop, 0.55 - r.stoop) * soon(11);
      r.fresh = false;
    },
    wear(i, suit, trim, hat, team = -1, look, lit = false) {
      const who = faces[look?.face ?? 0];
      const plain: P3 = [0.035, 0.035, 0.035];
      const helmet = !look || Boolean(look.helmet);
      const gear = look && !helmet ? CAP * Number(Boolean(look.cap)) + EARS * Number(Boolean(look.ears)) + MIKE * Number(look.ears === 1) + BAND * Number(Boolean(look.band)) + GLASSES * Number(Boolean(look.glasses)) + TAIL * Number(who.woman) : 0;
      const over = look?.hat && !helmet ? look.hat : [hat.r, hat.g, hat.b];
      // No two pairs of overalls have been washed as often, and none is as bright as paint.
      const own = (c: THREE.Color): P3 => {
        const grey = 0.3 * c.r + 0.6 * c.g + 0.1 * c.b;
        const by = (look?.shirt ? 1 : 0.92 + 0.16 * (((i * 0.618) % 1))) * (1 - 0.15 * clamp((grey - 0.3) / 0.15, 0, 1));
        const dull = 0.95 - 0.1 * ((i * 0.377) % 1);
        return [c.r, c.g, c.b].map(q => (grey + (q - grey) * dull) * by) as P3;
      };
      colours.set([
        ...own(suit), team + 1,
        ...own(trim), Number(Boolean(look?.shirt)),
        ...over, Number(helmet),
        ...who.skin, look?.face ?? 0,
        ...(look?.hair ?? plain), who.gone,
        look?.beard ?? 0, look?.tache ?? 0, gear, Number(Boolean(look?.pass)),
        ...(look?.cups ?? plain), Number(Boolean(look?.coat)),
        ...(look ? (look.gloves ?? who.skin) : plain), Number(Boolean(look?.board)),
        ...(look?.slacks ?? plain), look?.shoes ? look.shoes[0] : 0,
        Number(lit), look?.worn ?? 0.3, look?.open ?? 0, Number(Boolean(look?.pads)) + 2 * Number(Boolean(look?.rag)) + 4 * Number(Boolean(look?.tied))
      ], i * PLACES * 4);
      dress.needsUpdate = true;
      Object.assign(people[i], { tall: look?.high ?? 1, wide: look?.wide ?? 1, woman: Boolean(look && who.woman), shirt: Boolean(look?.shirt), helmet, roofed: lit });
      moved = true;
    },
    blot(x, y, z, wide, deep, dark) {
      if (extra.length < EXTRA) extra.push([x, y, z, 0, wide, deep, dark, 0]);
    },
    flush(eye, sight = 1e9, close = 26, sunlit) {
      const now = performance.now();
      beat = clamp((now - last) / 1000, 1 / 144, 1 / 24);
      last = now;
      let c = 0;
      const put = (from: ArrayLike<number>, o: number): void => {
        for (let q = 0; q < 4; q++) {
          spot.array[c * 4 + q] = from[o + q];
          size.array[c * 4 + q] = from[o + 4 + q];
        }
        c++;
      };
      order.length = 0;
      for (let i = 0; i < count; i++) {
        range[i] = eye ? Math.hypot(at[i * 3] - eye.x, at[i * 3 + 1] - eye.y, at[i * 3 + 2] - eye.z) : 0;
        if (range[i] - full[i] < close) order.push(i);
      }
      // Where only so many can be drawn in full, it is the nearest.
      if (order.length > f.most) order.sort((a, b) => range[a] - full[a] - range[b] + full[b]).length = f.most;
      full.fill(0);
      for (const i of order) full[i] = 1;
      const n = { suit: 0, shirt: 0, head: 0, far: 0 };
      const { far, suit, shirt, head } = layers;
      const reached = (i: number): boolean => !people[i].roofed && (!sunlit || Math.hypot(at[i * 3] - sunlit.x, at[i * 3 + 1] - sunlit.y, at[i * 3 + 2] - sunlit.z) < 90);
      // The light shape throws everybody's shadow, so it is also laid down for those drawn in full, marked by a half as nothing but a shadow. Those the
      // shadow map can reach come first, and it is given no others when told where it lies.
      let lit = 0;
      let seen = 0;
      for (const kind of ['full', 'lit', 'dark']) {
        for (let i = 0; i < count; i++) {
          // Whoever is under a roof is hidden by its pillars from much less far.
          if (range[i] > (people[i].roofed ? sight * 0.4 : sight) || kind !== (full[i] ? 'full' : reached(i) ? 'lit' : 'dark')) continue;
          if (range[i] < 70) for (let q = 0; q < 3; q++) put(feet, (i * 3 + q) * 8);
          if (full[i]) {
            if (shadows && reached(i)) far.rows.array[n.far++] = i + 0.5;
            if (people[i].shirt) shirt.rows.array[n.shirt++] = i;
            else suit.rows.array[n.suit++] = i;
            if (!people[i].helmet) head.rows.array[n.head++] = i;
          } else {
            far.rows.array[n.far++] = i;
            seen++;
          }
        }
        if (kind === 'lit') lit = n.far;
      }
      far.m.onBeforeShadow = () => void (far.g.instanceCount = lit);
      far.m.onBeforeRender = () => void (far.g.instanceCount = seen ? n.far : 0);
      for (const k of ['suit', 'shirt', 'head', 'far'] as const) {
        const l = layers[k];
        l.g.instanceCount = n[k];
        l.m.visible = n[k] > 0;
        if (n[k]) l.rows.needsUpdate = true;
      }
      // Nothing goes to the card for people nobody can see, or who have not stirred.
      if (moved && n.suit + n.shirt + n.far) {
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
      for (const l of Object.values(layers)) l.g.dispose();
      for (const o of [bones, dress, names, overalls, shirts, afar, heads, depth, under, dim]) o.dispose();
    }
  };
}
