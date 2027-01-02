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
import { paintFlag } from '../nations';
import type { Look } from './looks';
import { closed, painted, picture } from './slim';
import { squash } from './squash';
import { loadPack } from './pack';
import { TEAM_IDS, TEAMS, type TeamId } from '../teams';
import { GRASP } from '../change';
import { clamp } from '../../engine/math';
import figureUrl from '../assets/crew.bin?url';
import maskUrl from '../assets/crew.webp?url';
import normalUrl from '../assets/crew-n.webp?url';
import staffUrl from '../assets/staff.webp?url';
import staffNUrl from '../assets/staff-n.webp?url';
import facesUrl from '../assets/faces.webp?url';
import headUrl from '../assets/head.webp?url';
import headNUrl from '../assets/head-n.webp?url';
import takesUrl from '../assets/takes.bin?url';
import { takesOf, type Takes, type TakesHead } from '../motion';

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
  /** Each finger of the left hand, the thumb first: its three joints and its tip, along the hand from the wrist, out of the palm and towards the thumb. */
  fingers: P3[][];
  /** Where hair that is tied back comes out of its tie. */
  tie: P3;
  faces: { skin: P3; woman: boolean; gone: number; tail: boolean }[];
}

/** What there is of it without its pictures. */
export interface Shapes {
  /** Overalls and a shirt, the heads that go on both, and one shape for anybody further off. */
  near: THREE.BufferGeometry;
  shirt: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  /** And fewer still for those of a phone's picture who are hardly more than a dot or two, and for its sun's shadow map. */
  wee: THREE.BufferAttribute;
  /** Fewer triangles between the same corners, for those a little way off. */
  mid: { near: THREE.BufferAttribute; shirt: THREE.BufferAttribute; head: THREE.BufferAttribute };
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
  /** It rains on whoever is not under a roof. */
  wet?: boolean;
  /** How the player's stop went, once the car is off again, and when that was: set by the stage, answered by those at the garage (`paddock.ts`). */
  went?: { how: number; at: number } | null;
  /** When the player came home among the first three, which they answer in the same way. */
  home?: { how: number; at: number } | null;
  /** What people do who were recorded doing it. */
  takes: Takes;
  /** What is looked through, so that those drawn in full are ones who can be seen. */
  view?: THREE.PerspectiveCamera;
}

/** Corners of a head to a row of `forms`, two places each. */
const ROW = 512;

export async function loadFigure(): Promise<Figure> {
  const sheet = async (url: string, srgb = false): Promise<THREE.Texture> => {
    const t = await picture(url, false);
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const [shapes, mask, normal, staff, staffN, faces, headMask, headN, takes] = await Promise.all([
    loadShapes(figureUrl), sheet(maskUrl), sheet(normalUrl), sheet(staffUrl), sheet(staffNUrl), sheet(facesUrl, true), sheet(headUrl), sheet(headNUrl), loadTakes(takesUrl)
  ]);
  return { ...shapes, mask, normal, staff, staffN, faces, headMask, headN, takes, most: 1e9 };
}
export async function loadTakes(url: string): Promise<Takes> {
  const { head, data } = await loadPack<TakesHead>(url);
  return takesOf(head, data.rows);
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
      closed(image);
      t.image = small;
    }
    squash(t, holds);
  }
}
const sized = new WeakSet<Figure>();
/** As far off as this, metres through an ordinary lens, all of somebody's triangles are no longer worth it. */
const MIDDLING = 7;
/** And as far off as this, on a small machine, a third of those of the light shape will do. */
const WEE = 17;
/** What is worn under overalls. */
const PLAIN = new THREE.Color(0.46, 0.46, 0.44);
/** Fewer drawn in full than this is a small machine. */
const FEW = 40;

/**
 * Lays the cloth flat where a badge is sewn on it, back and front: a crease a finger deep there made a torn edge of the badge's own on whoever bent
 * down to a wheel and was seen from above.
 */
function stiffen(g: THREE.BufferGeometry, y: number): void {
  const [place, code] = [g.attributes.position, g.attributes.aCode];
  const near = Array.from({ length: place.count }, (_, k) => k).filter(k => code.getX(k) === 0 && Math.abs(place.getX(k)) < 0.17 && Math.abs(place.getY(k) - y) < 0.12);
  const flat = near.map(k => {
    const [x, h, z] = [place.getX(k), place.getY(k), place.getZ(k)];
    // As far out as the cloth around it is.
    let [n, all] = [0, 0];
    for (const j of near) {
      if (place.getZ(j) * z < 0) continue;
      const w = Math.exp(-((place.getX(j) - x) ** 2 + ((place.getY(j) - h) * 1.2) ** 2) / 0.0036);
      [n, all] = [n + w, all + w * place.getZ(j)];
    }
    const [side, up] = [Math.abs(x), Math.abs(h - y)];
    return z + (all / n - z) * (1 - THREE.MathUtils.smoothstep(side, 0.105, 0.15)) * (1 - THREE.MathUtils.smoothstep(up, 0.05, 0.09));
  });
  near.forEach((k, i) => place.setZ(k, flat[i]));
}

/** How much further away than it is the throat is taken to be inside a collar, in metres. */
const UNDER = 0.05;
/** Hangs the lower edge of the collar on the same bones as the cloth it lies on, or the two part, the more the further he bends and reaches. */
function settle(g: THREE.BufferGeometry): void {
  const { position: place, aCode: code, aBone, aWeight } = g.attributes as Record<string, THREE.BufferAttribute>;
  const of = (c: number): number[] => Array.from({ length: place.count }, (_, k) => k).filter(k => Math.round(code.getX(k)) === c && place.getY(k) > 1.36);
  const cloth = of(0);
  for (const k of of(8)) {
    let [near, on] = [0.02, -1];
    for (const j of cloth) {
      const d = Math.hypot(place.getX(j) - place.getX(k), place.getY(j) - place.getY(k), place.getZ(j) - place.getZ(k));
      if (d < near) [near, on] = [d, j];
    }
    if (on >= 0) for (const a of [aBone, aWeight]) for (let q = 0; q < 4; q++) a.array[k * 4 + q] = a.array[on * 4 + q];
  }
}

/** Draws the forearm of a sleeve in towards the wrist, where a cuff holds it: as thick all the way down as it was, an arm is a length of hose. */
function tapers(g: THREE.BufferGeometry, [from, to]: number[][]): void {
  const { position: place, aCode: code } = g.attributes;
  const along = new THREE.Vector3(Math.abs(to[0]) - Math.abs(from[0]), to[1] - from[1], to[2] - from[2]);
  const q = new THREE.Vector3();
  for (let k = 0; k < place.count; k++) {
    const way = Math.sign(place.getX(k));
    if (code.getX(k) !== 0 || Math.abs(place.getX(k)) < 0.19 || place.getY(k) < 0.95) continue;
    q.set(way * place.getX(k) - Math.abs(from[0]), place.getY(k) - from[1], place.getZ(k) - from[2]);
    const u = q.dot(along) / along.lengthSq();
    const by = 1 - 0.18 * THREE.MathUtils.smoothstep(u, 0.1, 0.6) * (1 - THREE.MathUtils.smoothstep(u, 0.8, 0.92));
    if (by === 1) continue;
    q.addScaledVector(along, -u).multiplyScalar(by - 1);
    place.setXYZ(k, place.getX(k) + way * q.x, place.getY(k) + q.y, place.getZ(k) + q.z);
  }
}

/**
 * The same corners with as few triangles between them as somebody of forty dots has any use for: those of one cell and one piece of the same stuff are
 * run together into one of them. A head is what one knows somebody by and is kept twice as fine.
 */
export function sparse(g: THREE.BufferGeometry, cell: number): THREE.BufferAttribute {
  const { position, uv, aCode } = g.attributes;
  const [first, to] = [new Map<string, number>(), new Uint16Array(position.count)];
  for (let k = 0; k < position.count; k++) {
    const fine = position.getY(k) > 1.45 ? cell / 2 : cell;
    const key = [position.getX(k), position.getY(k), position.getZ(k)].map(v => Math.round(v / fine)).join() + `,${aCode.getX(k)},${Math.round(uv.getX(k) * 6)},${Math.round(uv.getY(k) * 6)}`;
    if (!first.has(key)) first.set(key, k);
    to[k] = first.get(key)!;
  }
  const [out, had] = [[] as number[], new Set<string>()];
  for (let k = 0; k < g.index!.count; k += 3) {
    const [a, b, c] = [0, 1, 2].map(q => to[g.index!.getX(k + q)]);
    if (a === b || b === c || a === c) continue;
    const key = a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (!had.has(key)) out.push(a, b, c);
    had.add(key);
  }
  return new THREE.BufferAttribute(new Uint16Array(out), 1);
}

export async function loadShapes(url: string): Promise<Shapes> {
  const { head: facts, data } = await loadPack<Facts>(url);
  const shape = (tag: string): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(data[`position${tag}`], v => v / 10000), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(data[`normal${tag}`] as Int8Array, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(data[`uv${tag}`] as Uint16Array, 2, true));
    g.setAttribute('aBone', new THREE.BufferAttribute(data[`bone${tag}`] as Uint8Array, 4));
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
  // Where each corner is on the average of them all, which is what says whether it is of a lip or a brow, whoever's it is.
  const mean = new Float32Array(corners * 3).map((_, k) => facts.faces.reduce((sum, _, f) => sum + data.positionHead[(f * corners) * 3 + k], 0) / facts.faces.length / 50000 + facts.neck[k % 3]);
  head.setAttribute('position', new THREE.BufferAttribute(mean, 3));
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
  const fewer = (tag: string): THREE.BufferAttribute => new THREE.BufferAttribute(data[`mid${tag}`] as Uint16Array, 1);
  const near = shape('');
  stiffen(near, facts.bones['upper.L'][0][1] - 0.178);
  const [shirt, far] = [shape('Shirt'), shape('Far')];
  for (const g of [near, shirt, far]) settle(g);
  for (const g of [near, far]) tapers(g, facts.bones['fore.L']);
  return { near, shirt, head, far, wee: sparse(far, 0.09), mid: { near: fewer(''), shirt: fewer('Shirt'), head: fewer('Head') }, forms, rest, facts };
}

const fx = new THREE.Vector3();
const fy = new THREE.Vector3();
const fz = new THREE.Vector3();
/** One metre long, as three's `normalize` has it to the last bit; that one hands its length back to itself as something for the collector. */
function unit(q: THREE.Vector3): THREE.Vector3 {
  const { x, y, z } = q;
  const by = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
  q.x = x * by;
  q.y = y * by;
  q.z = z * by;
  return q;
}
/** The angle between two of them. */
function between(a: THREE.Vector3, b: THREE.Vector3): number {
  const long = Math.sqrt((a.x * a.x + a.y * a.y + a.z * a.z) * (b.x * b.x + b.y * b.y + b.z * b.z));
  return long ? Math.acos(clamp((a.x * b.x + a.y * b.y + a.z * b.z) / long, -1, 1)) : Math.PI / 2;
}
/** What is left of `q` square to `n`, which is a metre long. */
function across(q: THREE.Vector3, n: THREE.Vector3): THREE.Vector3 {
  const by = -(q.x * n.x + q.y * n.y + q.z * n.z);
  q.x += n.x * by;
  q.y += n.y * by;
  q.z += n.z * by;
  return q;
}
/** A bone's own axes: y along it, z to its front. */
function frame(m: THREE.Matrix4, a: THREE.Vector3, b: THREE.Vector3, front: THREE.Vector3): THREE.Matrix4 {
  unit(fy.subVectors(b, a));
  across(fz.copy(front), fy);
  if (fz.x * fz.x + fz.y * fz.y + fz.z * fz.z < 1e-6) fz.set(fy.y, -fy.x, 0.01);
  unit(fz);
  fx.crossVectors(fy, fz);
  // Straight in: sixteen numbers handed to `Matrix4.set` are as many objects, for every bone of everybody.
  const e = m.elements;
  e[0] = fx.x;
  e[1] = fx.y;
  e[2] = fx.z;
  e[4] = fy.x;
  e[5] = fy.y;
  e[6] = fy.z;
  e[8] = fz.x;
  e[9] = fz.y;
  e[10] = fz.z;
  e[12] = a.x;
  e[13] = a.y;
  e[14] = a.z;
  e[3] = e[7] = e[11] = 0;
  e[15] = 1;
  return m;
}

/**
 * The length of (x, y, z), worked out as `Math.hypot` does it, to the last bit: that one makes an object of every number it is
 * given, and it is asked for some thousands of times in a picture with a crew in it.
 */
function hypot(x: number, y: number, z?: number): number {
  const most = Math.max(Math.abs(x), Math.abs(y), Math.abs(z ?? 0));
  if (!most) return 0;
  let sum = (x / most) * (x / most);
  let one = (y / most) * (y / most);
  const all = sum + one;
  if (z === undefined) return Math.sqrt(all) * most;
  // What the first sum lost by rounding is taken off the next one.
  one = (z / most) * (z / most) - (all - sum - one);
  sum = all + one;
  return Math.sqrt(sum) * most;
}

/** The sheet of lettering has a row of 64 for each of the eight teams, and grows two more for each driver, for as many as a podium holds: most troupes have none. */
const SUITS = 4;
const TALL = (8 + 2 * SUITS) * 64;

/** One driver's flag and number, and under them his name, in the `k`th of the places for that. */
function stitches(t: THREE.Texture, k: number, d: NonNullable<Look['suit']>): void {
  const sheet = t.image as HTMLCanvasElement;
  const c = sheet.getContext('2d')!;
  // Grown the first time: which clears it and forgets the pen, so the backers are kept and the pen is taken up again.
  if (sheet.height < TALL) {
    const backers = c.getImageData(0, 0, 256, 512);
    sheet.height = TALL;
    c.putImageData(backers, 0, 0);
    pen(c);
    t.dispose();
  }
  const y = (8 + 2 * k) * 64;
  c.fillStyle = '#000';
  c.fillRect(0, y, 256, 128);
  paintFlag(c, d.nation, 0, y, 96, 64);
  c.fillStyle = '#fff';
  c.fillText(String(d.number), 192, y + 34, 120);
  c.fillText(d.short, 128, y + 98, 240);
  t.needsUpdate = true;
}

/** Of a helmet's two colours, the one that shows on that suit. */
function belted(suit: THREE.Color, [a, b]: [string, string]): THREE.Color {
  const off = (c: THREE.Color): number => Math.abs(c.r - suit.r) + Math.abs(c.g - suit.g) + Math.abs(c.b - suit.b);
  const [one, two] = [new THREE.Color(a), new THREE.Color(b)];
  return off(one) < off(two) ? two : one;
}

function pen(c: CanvasRenderingContext2D): void {
  c.font = 'italic 900 40px "Arial Black", "Helvetica Neue", Impact, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
}

/** The eight teams' backers, one under another. */
function backers(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, 256, 512);
  c.fillStyle = '#fff';
  pen(c);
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

/** Something that is on its way, and how fast. */
interface Glide { at: number; v: number }
/** One step of it towards `to`: no faster than `most` a second, and never quicker into its stride or out of it than `hard` a second every second. */
export function glide(g: Glide, to: number, most: number, hard: number, dt: number): void {
  const d = to - g.at;
  const far = Math.abs(d);
  // As fast as can still be stopped from in what is left of the way, and gently over the last of it.
  const v = Math.min(most, Math.sqrt(1.2 * hard * far), far * 16);
  const by = (d < 0 ? -v : v) - g.v;
  const limit = hard * dt;
  g.v += by > limit ? limit : by < -limit ? -limit : by;
  g.at += g.v * dt;
}
/** One step of a loose spring towards `to`, `w` radians a second, which goes `z` of the way to not overshooting. Steady however long the step. */
function sprung(g: Glide, to: number, w: number, z: number, dt: number): void {
  g.v = (g.v + dt * w * w * (to - g.at)) / (1 + 2 * z * w * dt + w * w * dt * dt);
  g.at += g.v * dt;
}
/** The short way round from one bearing to another. */
const round = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Where the left cup of a headset is on the figure, on its outside. */
const CUP: P3 = [0.112, 1.632, 0.055];
/** Arms folded, on the figure as modelled and facing +z: each wrist, and which way the hand goes on from it. The left goes under the right. */
const FOLD: [P3, P3][] = [[[-0.06, 1.17, 0.18], [-0.95, 0.06, -0.3]], [[0.065, 1.2, 0.228], [0.9, 0.22, -0.36]]];
/** From the wrist to the middle of what is held: along the hand, and out of the palm for an open hand and a closed one. */
const PALM = { along: 0.09, open: 0.014, shut: 0.034 } as const;
/** Which knee each of them goes down on, the left or the right; 2 is neither, but low on both feet. */
const DOWN = [0, 1, 2, 1, 0, 1, 0, 2, 1] as const;
/** How far down an own helmet looks, radians: 32 degrees, and what the trunk and a cocked head add on top keeps it under 35. */
const TIPS = 0.55;
/** Half the width and depth of a chest with an arm beside it, and how far its middle is in front of the shoulders'. */
const RIBS = { wide: 0.222, deep: 0.178, ahead: 0.03 } as const;
/** How fast an elbow comes round the line from its shoulder to its wrist, radians a second: any quicker and the arm is a toy's. */
const SWIVEL = 6;
/** On its way from one thing to another no wrist comes nearer its own shoulder than this: an arm folded double has no say in where its elbow goes. */
const NEAR = 0.3;
/** From one thing to another a hand goes no faster than this, metres a second at its quickest, and is never longer about it than the second figure. */
const REACH = { speed: 2.8, long: 0.95 } as const;
/** How far out of the straight way round a hand swings on a long one, so that it goes past the shoulder and not through the face. */
const BULGE = 0.5;

/**
 * What the trunk does for the arms, by the metre and the radian: how far it leans back under both hands overhead, and how far it bows and gives at the knees as they set off up
 * there; how far it turns for a hand put out or drawn up; how far the hips go forward and across to stay under it all; and how far a shoulder goes with a hand that reaches.
 */
const WITH = { back: 0.25, bow: 0.5, dip: 0.17, turn: 0.4, cock: 0.3, fore: 0.07, across: -0.02, reach: 0.045 } as const;
/** How thick a leg in overalls is above the knee, from the bone. */
const LAP = 0.075;
const rests = (p: Pose, n: number): boolean => ((p.rests ?? 0) & (1 << n)) > 0;

export interface Pose {
  /** A cut: be there at once, and do not walk over. */
  anew?: boolean;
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
  /** What the face does, each from 0 to 1. Left out, it goes with the work: set over anything heavy, shouting with a fist in the air. */
  mood?: { smile?: number; open?: number; strain?: number };
  /** The head laid over towards the right shoulder, radians: half of what a man in a helmet has to say for himself. */
  cock?: number;
  /** How closed the hands are, flat at 0, hanging loose at 0.6 and round a handle at 1, or the left and the right. Left out, they close on what they are given. */
  grip?: number | readonly [number, number];
  /** Which way the palm of either hand has to face, a length of one; nought where it is as the arm has it. */
  faces?: readonly [P3, P3];
  /** A wheel gun he has: which way its nose points and how far that is tipped down, which hand has it by the handle (0 the left), and whether the other is under it. The hands go to where they belong on it, whatever `left` and `right` say. */
  gun?: { at: P3; turn: number; tip: number; trigger: 0 | 1; both: boolean };
  /** Which of them lies on his own knee instead, wherever that is as he crouches there: 1 for the left, 2 for the right, 3 for both. Somewhere has to be asked for with it, for the shoulders. */
  rests?: number;
  /** Where the soles of his feet are, for whoever climbs on something: the left and the right, in the axes of the hands. Left out, they find their own place at the height of `y`, which with them is only what `hip` counts from. */
  feet?: readonly [P3, P3];
  /** Recorded movement (`motion.ts`), worn as it is: of all the rest only `y`, `mood` and `dt` are asked for. */
  take?: Take;
}

/** One moment of a recording, already where it belongs in the axes of the hands. */
export interface Take {
  row: Float32Array;
  /** How long the legs of whoever was recorded are, hip to ankle. */
  legs: number;
  /** What the left and the right hand hold, if anything; else they do what was recorded. */
  hold?: readonly [Hold | null, Hold | null];
  grip?: readonly [number, number];
}
/** Where a wrist has to be and by how much of the way, which way the fingers lie, and the thumb; without one the palm is down. */
export interface Hold { at: P3; much: number; along: P3; thumb?: P3 }

export interface Troupe {
  mesh: THREE.Group;
  pose(i: number, p: Pose): void;
  /** A soft shadow under something the figures have set down, where x and z are in their axes. Asked for anew each frame. */
  blot(x: number, y: number, z: number, wide: number, deep: number, dark: number): void;
  /** Where the chest of one of them has got to, for what hangs on it: made at the place it has on the figure as modelled. */
  chest(i: number, to: THREE.Matrix4): void;
  /** And for what is on somebody's head. */
  skull(i: number, to: THREE.Matrix4): void;
  /** And of his right hand, for what he never lets go of. */
  fist(i: number, to: THREE.Matrix4): void;
  /** `team` puts that team's backer on the chest and back; -1 leaves the patches plain. Without a look, a closed helmet on the figure as modelled. `flash` is how much of the light beside a photographer's camera falls on him. */
  wear(i: number, suit: THREE.Color, trim: THREE.Color, hat: THREE.Color, team?: number, look?: Look, lit?: boolean, flash?: number): void;
  /** How wet he is with what was sprayed at him, how much foam is on him yet, and how flat his hair lies with sweat, each 0 to 1; only for a troupe made for it. */
  drench(i: number, wet: number, foam: number, damp: number): void;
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

/**
 * How cloth creases where a limb is bent, in metres that it stands up: pinched into a few sharp folds on the inside, which
 * fan out and fade round the outside. `s` is how far along the limb from the joint, `t` how far round from the inside, 0 to 1.
 */
const CREASES = /* glsl */ `
  flat varying vec4 vBent; flat varying vec4 vHeld;
  // One in three is deep and the next is hardly there, or they would be rings.
  // A card's cosine may come to a hair over one, and a power of less than nought is no number: it was a black dot with a halo on everybody's clothes, and never in software.
  float fold(float p, float sharp) { float w = max(0.0, 0.5 - 0.5 * cos(fract(p) * 6.2832)); return pow(w, sharp) * (0.25 + 0.75 * fract(sin(floor(p) * 91.7 + 3.0) * 437.5)); }
  float creased(float s, float t, float bent, float size, float own) {
    float reach = size * mix(0.052, 0.085, t);
    float p = s / (size * mix(0.03, 0.075, t)) + 0.7 * sin(own + t * 3.1) + 1.5 * (speck(vec2(t * 4.0 + own, s * 9.0)) - 0.5) + own;
    return -fold(p, 2.2) * exp(-s * s / (reach * reach)) * mix(1.0, 0.16, smoothstep(0.1, 0.85, t)) * smoothstep(0.2, 1.3, bent) * size;
  }
  /** Everything a pose does to a pair of overalls: nought or less, one being a deep fold. */
  float folds(vec3 rest, vec3 face, float one) {
    bool left = rest.x > 0.0;
    vec3 side = vec3(abs(rest.x), rest.yz);
    float h = 0.0, own = one * 1.7 + (left ? 0.0 : 2.0);
    if (side.x > 0.185 && rest.y > 0.9) {
      vec3 way = normalize(normalize(ARM) + normalize(FORE));
      float s = dot(side - ELBOW, way);
      float bent = left ? vBent.x : vBent.y;
      h += creased(s, 0.5 - 0.5 * face.z, bent, 1.0, own);
      // One goes right across the inside of it.
      h -= 1.15 * smoothstep(0.6, 1.5, bent) * smoothstep(0.1, 0.7, face.z) * exp(-s * s / 0.00006);
      // It is always a little long in the sleeve.
      float cuff = dot(side - WRIST, way) + 0.045;
      h -= 0.45 * fold(cuff / 0.021 + 0.8 * speck(vec2(face.z * 2.0 + own, 3.0)), 1.6) * exp(-cuff * cuff / 0.0011);
    }
    if (rest.y < 0.9) {
      float knee = rest.y - 0.5, behind = 0.5 + 0.5 * face.z;
      h += creased(knee, behind, left ? vBent.z : vBent.w, 1.4, own);
      float boot = rest.y - 0.16;
      h -= 0.7 * fold(rest.y / 0.032 + 0.7 * face.x + 1.1 * speck(vec2(atan(face.x, face.z) * 1.6 + own, rest.y * 9.0)), 1.7) * exp(-boot * boot / 0.0034);
    }
    // Across the lap of somebody who sits or squats, from the crotch out.
    float lap = dot(vec2(side.x - 0.02, rest.y - 0.86), vec2(-0.42, 0.91));
    h += creased(lap, 0.5 - 0.5 * face.z, 1.1 * (left ? vHeld.z : vHeld.w), 1.5, own) * (1.0 - smoothstep(0.2, 0.24, side.x)) * step(rest.y, WAIST - 0.02);
    // An arm in the air pulls the cloth of chest and back up after it from the armpit.
    vec2 pit = vec2(SHOULDER.x + 0.005 - side.x, rest.y - SHOULDER.y + 0.1);
    float far = length(pit), up = left ? vHeld.x : vHeld.y;
    h -= up * fold(atan(pit.y, pit.x) * 2.3 + 0.5 * speck(vec2(far * 16.0, own)), 1.8) * smoothstep(0.02, 0.05, far) * exp(-far * far / 0.018) * smoothstep(0.1, 0.5, abs(face.z)) * step(side.x, SHOULDER.x + 0.02) * step(WAIST, rest.y);
    return h;
  }
  /** Turned by the slope of folds h metres high, and what they are a pixel to the side and a pixel up. */
  vec3 raised(vec3 n, vec3 h, vec3 place) {
    vec3 x = dFdx(place), y = dFdy(place), a = cross(y, n), b = cross(n, x);
    float det = dot(x, a);
    return normalize(abs(det) * n - sign(det) * ((h.y - h.x) * a + (h.z - h.x) * b));
  }
`;
/**
 * How a team's overalls are cut: 0 the yoke and sides that are on the sheet; 1 a broad band round the chest and plain sleeves; 2 a sash; 3 two hoops round
 * each upper arm and a stripe from armpit to ankle. No two teams beside one another in the lane have the same.
 */
export const CUTS: Record<TeamId, 0 | 1 | 2 | 3> = { albion: 1, didcot: 0, rossa: 3, verdant: 2, tyrone: 3, azur: 1, emerald: 2, faenza: 0 };
const CUT = /* glsl */ `
  const int CUTS[9] = int[9](0, ${TEAM_IDS.map(id => CUTS[id]).join()});
  /** How far a place is inside what is of the second colour, in metres, and less than nought outside it. */
  float inside(int cut, vec3 rest, vec3 face, float arm) {
    vec3 side = vec3(abs(rest.x), rest.yz);
    float sleeve = side.x - 0.185 - 0.12 * (rest.y - SHOULDER.y), up = step(0.95, rest.y);
    if (cut == 1) return min(0.062 - abs(rest.y - (face.z > 0.0 ? MID.x : MID.y)), mix(1.0, -sleeve, up));
    // Over the left shoulder and down to the right hip, in front as behind.
    if (cut == 2) return min(min(0.062 - abs(dot(vec2(rest.x - 0.02, rest.y - 1.26), vec2(-0.74, 0.67))), rest.y - WAIST), 0.02 - sleeve);
    float hoops = sleeve > 0.0 && rest.y > 0.95 ? 0.0145 - abs(abs(arm * length(ARM) - 0.125) - 0.026) : -1.0;
    float leg = side.x - mix(0.1988, 0.1111, (rest.y - 0.073) / 0.872);
    return max(hoops, min(min(0.022 - abs(rest.z - mix(0.02, 0.0, up)), rest.y < 0.945 ? leg - 0.012 : side.x - 0.07), min(rest.y - 0.13, min(SHOULDER.y - 0.06 - rest.y, -sleeve * up + 1.0 - up))));
  }`;
/** Rain on whatever faces the sky and is under no roof: darker, and it shines. */
const RAIN = /* glsl */ `
  float soaked(vec3 n, vec3 rest, float roofed) {
    float up = (vec4(n, 0.0) * viewMatrix).y;
    return (1.0 - roofed) * max(smoothstep(-0.05, 0.6, up + 0.7 * (speck(rest.xy * 13.0 + rest.z * 9.0) - 0.5)), 0.85 * (1.0 - smoothstep(0.12, 0.42, rest.y + 0.12 * speck(rest.xz * 22.0))));
  }
  /** And whoever was sprayed, in patches that run together from the chest up. */
  float drenched(vec3 n, vec3 rest, float roofed, vec4 poured) {
    float wet = 0.0;
    #if WET
      wet = soaked(n, rest, max(0.0, roofed));
    #endif
    #if FOAM
      float runs = speck(vec2(rest.x * 17.0 + rest.z * 6.0, rest.y * 7.0));
      wet = max(wet, smoothstep(0.0, 0.22, poured.r * (0.35 + 0.65 * smoothstep(0.75, 1.3, rest.y)) * 1.25 - runs * 0.75) * min(1.0, 0.45 + poured.r));
    #endif
    return wet;
  }
  /** What is left of the foam: on whatever faces the sky, in flecks. */
  float froth(vec3 n, vec3 rest, vec4 poured) {
    float up = (vec4(n, 0.0) * viewMatrix).y;
    float flecks = 0.6 * speck(rest.xy * 95.0 + rest.z * 71.0) + 0.4 * speck(rest.zy * 41.0 + rest.x * 53.0);
    // Little of it stays anywhere but on the head, the shoulders and whatever else it can lie on.
    float lies = 0.62 * smoothstep(0.15, 0.85, up) + 0.3 * smoothstep(1.15, 1.5, rest.y) + 0.1 * speck(rest.xy * 9.0 + rest.z * 7.0);
    return smoothstep(0.0, 0.16, flecks * 0.55 + poured.g * (0.12 + 0.62 * lies) - 0.72) * 0.9;
  }`;

/** How far above the ground a shadow lies, so that it is not in it. */
const LAID = 0.018;

/** Places in `bones` to a person: three to a bone, and then how closed the hands are, smile and mouth; brows, eyelids and elbows; knees and hips; how far up the arms are, and how far each upper arm is turned about itself by its elbow; which way the eyes are turned in the head, and how far hair that is tied back swings to the side and behind. */
export const WIDE = BONES * 3 + 5;
/** Places in `dress` to a person. */
const PLACES = 12;
const f1 = (v: number): string => v.toFixed(5);

/** The left hand as it was modelled: along it, out of its palm and towards its thumb. scripts/grandprix/crew.py measures the fingers and lays the clipboard by the same three. */
export const handOf = (f: Pick<Figure, 'rest' | 'facts'>): Record<'wrist' | 'along' | 'palm' | 'thumb', THREE.Vector3> => {
  const wrist = f.rest['hand.L'].from;
  const along = new THREE.Vector3(...f.facts.bones['hand.L'][1]).sub(wrist).normalize();
  const thumb = new THREE.Vector3(0, 0, 1).addScaledVector(along, -along.z).normalize();
  return { wrist, along, palm: along.clone().cross(thumb), thumb };
};

/** What both the light and the full shapes know about whoever they are drawing. */
const WORN = /* glsl */ `
  uniform sampler2D dress;
  // 0 suit and team, 1 the second colour and whether it is a shirt, 2 hat and whether that is a helmet, 3 skin and face, 4 hair and how far it has gone back,
  // 5 beard, moustache, what is worn on the head and whether there is a pass, 6 the cups over the ears and whether the overalls are a rain jacket, 7 gloves and whether there is a clipboard, 8 trousers and shoes, 9 how much of a garage's lamplight falls on them (less than nought is a photographer's flash), how worn the overalls are, what shows where they are undone at the neck (nought is done up), and pads on the knees (1) a rag in the pocket (2), overalls tied round the waist (4) and sleeves pushed up (8), 10 how wet whoever was sprayed is, how much foam still lies on him, and how his hair lies flat with sweat, 11 a driver's belt and which place on the sheet of lettering is his, from 1; nought is nobody's. What 1 says of a shirt has the belly in it too, up to 0.45 for a large one.
  vec4 who(int row, int k) { return texelFetch(dress, ivec2(k, row), 0); }
  bool has(float bits, float one) { return mod(floor(bits / one), 2.0) > 0.5; }
`;
/** Whoever stands in a garage is lit by its tubes and has less of the day, as the walls round him have (`materials.ts`). */
const LAMPS = /* glsl */ `
  float lamp_ = who(int(vRow + 0.5), 9).r, roofed = max(0.0, lamp_);
  totalEmissiveRadiance = diffuseColor.rgb * ${LAMPLIGHT} * roofed * (0.4 + 0.34 * (vec4(normal, 0.0) * viewMatrix).y);
  // Less than nought it is a flash, up to the left of whoever is looking.
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.94, 0.85) * max(0.0, -lamp_) * pow(max(0.0, 0.25 + 0.75 * dot(normal, vec3(-0.48, 0.42, 0.77))), 1.5);
  // Tubes on every side leave an edge of light even on the darkest face.
  totalEmissiveRadiance += roofed * 0.05 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);`;
/** Light goes on under skin past where it falls, the red of it furthest; hair shines across the way it lies, once white and once in its own colour. */
const FLESH = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 sun_ = directionalLights[0].direction, eye_ = normalize(vViewPosition);
    float lit_ = dot(normal, sun_);
    const vec3 soft_ = vec3(0.27, 0.15, 0.1);
    reflectedLight.directDiffuse += fleshy * directLight.color * RECIPROCAL_PI * diffuseColor.rgb * (clamp((lit_ + soft_) / (1.0 + soft_), 0.0, 1.0) - clamp(lit_, 0.0, 1.0));
    if (strandy > 0.0) {
      vec3 half_ = normalize(sun_ + eye_), comb_ = normalize(vComb + normal * 0.12 * (strandy - 0.8) * length(vComb));
      float a_ = dot(comb_, half_), b_ = a_ + 0.14, on_ = smoothstep(-0.1, 0.4, lit_) * strandy;
      reflectedLight.directSpecular += on_ * directLight.color * (0.035 * pow(max(0.0, 1.0 - a_ * a_), 90.0) + diffuseColor.rgb * 0.3 * pow(max(0.0, 1.0 - b_ * b_), 22.0));
    }
  }
  #endif
  // A dark face turned away from the sun is drawn by the sky along its edges.
  float dark_ = fleshy * (1.0 - smoothstep(0.02, 0.12, dot(skin.rgb, vec3(0.3, 0.6, 0.1)))), edge_ = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  #if defined( RE_IndirectDiffuse )
  reflectedLight.indirectDiffuse += dark_ * irradiance * RECIPROCAL_PI * (0.02 + 0.09 * edge_ * edge_);
  #endif
`;
/** What reaches skin from all round has been through it, and through the skin beside it: shade there is warm. For the lamps' share of it and the sky's. */
const WARM = 'mix(vec3(1.0), vec3(1.12, 0.96, 0.87), fleshy)';
const ROOF = '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= (1.0 - 0.55 * roofed) * ' + WARM + '; reflectedLight.indirectSpecular *= 1.0 - 0.55 * roofed;';
const [CAP, EARS, MIKE, BAND, GLASSES, TAIL, OWN] = [1, 2, 4, 8, 16, 32, 64];

/** `mirrored` is for a troupe hung in a group turned inside out, so that what they wear still reads forwards; `sprayed` for one whose clothes and hair can get wet from a bottle (`drench`). */
export function createTroupe(f: Figure, count: number, shadows = true, mirrored = false, sprayed = false): Troupe {
  ready(f);
  const store = new Float32Array(WIDE * 4 * count);
  const bones = new THREE.DataTexture(store, WIDE, count, THREE.RGBAFormat, THREE.FloatType);
  bones.needsUpdate = true;
  const colours = new Float32Array(PLACES * 4 * count);
  const dress = new THREE.DataTexture(colours, PLACES, count, THREE.RGBAFormat, THREE.FloatType);
  const at = new Float32Array(count * 3);
  const names = backers();
  /** Who has each of the drivers' places on that sheet. */
  const stitched: number[] = [];
  const L = f.rest;
  const { neck, middle, eyes, lips, hem, tuck, faces } = f.facts;
  const [heel, toe] = f.facts.bones['foot.L'];
  const long = Math.hypot(toe[0] - heel[0], toe[2] - heel[2]);
  const { wrist, along, palm, thumb: towards } = handOf(f);
  const v3 = (v: THREE.Vector3): string => `vec3(${v.toArray().map(f1).join()})`;
  const top = L['upper.L'].from.y;
  const elbow = L['fore.L'].from;
  const shoulderAt = L['upper.L'].from;
  const shared = { bones: { value: bones }, dress: { value: dress }, names: { value: names }, forms: { value: f.forms } };
  const DEFINES = {
    FLIP: mirrored ? '-1.0' : '1.0', HEAD: f1(neck[1] + 0.13), MID: `vec2(${f1(top - 0.176)}, ${f1(top - 0.183)})`, TOP: f1(top), HEM: f1(hem), WAIST: f1(L.chest.from.y), TUCK: f1(tuck), EYES: f1(eyes[1]), LIPS: f1(lips),
    NECK: `vec3(${neck.map(f1).join()})`, MIDDLE: `vec3(${middle.map(f1).join()})`, ROWS: Math.ceil(f.head.getAttribute('aCode').count / ROW),
    // The top of a foot, and which way it goes.
    INSTEP: `vec4(${[heel[0], heel[2] + 0.03, (toe[0] - heel[0]) / long, (toe[2] - heel[2]) / long].map(f1).join()})`,
    // Along the arm from the shoulder to the wrist, for what is only on part of it.
    ARM: `vec3(${[elbow.x - shoulderAt.x, elbow.y - shoulderAt.y, elbow.z - shoulderAt.z].map(f1).join()})`, SHOULDER: `vec3(${shoulderAt.toArray().map(f1).join()})`, ELBOW: `vec3(${elbow.toArray().map(f1).join()})`,
    WRIST: v3(wrist), ALONG: v3(along), PALM: v3(palm), THUMB: v3(towards), WET: f.wet ? 1 : 0, FOAM: sprayed ? 1 : 0,
    TIE: `vec3(${f.facts.tie.map(f1).join()})`,
    FORE: `vec3(${L['hand.L'].from.clone().sub(elbow).toArray().map(f1).join()})`
  };
  const JOINTS = /* glsl */ `
    attribute float aCode; attribute float aRow; uniform sampler2D bones; varying float vCode; varying float vRow; centroid varying vec3 vRest; centroid varying vec3 vFace;
    ${WORN}
    vec4 state(int k) { return texelFetch(bones, ivec2(${BONES * 3} + k, int(aRow)), 0); }
    mat4 boneAt(float b) {
      int x = int(b) * 3, y = int(aRow);
      vec4 p = texelFetch(bones, ivec2(x, y), 0), q = texelFetch(bones, ivec2(x + 1, y), 0), r = texelFetch(bones, ivec2(x + 2, y), 0);
      return mat4(p.x, q.x, r.x, 0.0, p.y, q.y, r.y, 0.0, p.z, q.z, r.z, 0.0, p.w, q.w, r.w, 1.0);
    }
    mat4 spun(vec3 u, float a, vec3 o) {
      float c = cos(a), s = sin(a), d = 1.0 - c;
      mat3 q = mat3(c + d * u.x * u.x, d * u.x * u.y + s * u.z, d * u.x * u.z - s * u.y, d * u.x * u.y - s * u.z, c + d * u.y * u.y, d * u.y * u.z + s * u.x, d * u.x * u.z + s * u.y, d * u.y * u.z - s * u.x, c + d * u.z * u.z);
      return mat4(vec4(q[0], 0.0), vec4(q[1], 0.0), vec4(q[2], 0.0), vec4(o - q * o, 1.0));
    }
    // Where a point of the body goes. Round a shoulder it is swung a share of the way with the arm, which keeps the roundness that a mean of the two
    // bones presses flat, and an upper arm is turned about itself bit by bit down to the elbow, or the sleeve is wrung like a cloth.
    mat4 bodyAt(vec4 b, vec4 w, vec3 p) {
      vec4 left = vec4(equal(b, vec4(3.0))) * w, right = vec4(equal(b, vec4(9.0))) * w;
      vec2 arms = vec2(dot(left, vec4(1.0)), dot(right, vec4(1.0)));
      float arm = max(arms.x, arms.y), trunk = dot(vec4(equal(b, vec4(1.0))), w);
      bool one = arm > 0.0 ? arms.x >= arms.y : p.x > 0.0;
      float way = one ? 1.0 : -1.0, upper = one ? 3.0 : 9.0, k = arm > 0.0 ? arm / (arm + trunk) : 0.0;
      vec3 o = vec3(way * SHOULDER.x, SHOULDER.yz), along = vec3(way * ARM.x, ARM.yz), u = normalize(along), yoke = vec3(0.0);
      // A shoulder that goes up takes the cloth between it and the neck with it, or that is left behind as a shelf.
      float over = smoothstep(0.0, 1.0, (abs(p.x) - 0.07) / (SHOULDER.x - 0.06)) * smoothstep(-0.12, -0.01, p.y - o.y);
      if (over > k && trunk > 0.0) yoke = (boneAt(upper) * vec4(o, 1.0) - boneAt(1.0) * vec4(o, 1.0)).xyz * (over - k) * (arm + trunk) * 0.85;
      if (arm <= 0.0) {
        mat4 m = boneAt(b.x) * w.x + boneAt(b.y) * w.y;
        if (w.z > 0.0) m += boneAt(b.z) * w.z + boneAt(b.w) * w.w;
        m[3].xyz += yoke;
        return m;
      }
      vec4 turn = state(3);
      mat4 C = boneAt(1.0), U = boneAt(upper);
      vec3 to = normalize(transpose(mat3(C)) * (mat3(U) * u)), axis = cross(u, to);
      float l = length(axis), s = clamp(dot(p - o, u) / length(along), 0.0, 1.0), own = smoothstep(0.4, 1.0, k);
      if (l > 0.001) {
        // Only what is up at the shoulder: the flank, further down, is drawn after the arm and does not swing out with it.
        // An arm let down leaves the top of the sleeve standing wider than it is itself.
        float swung = atan(l, dot(u, to)) * smoothstep(-0.15, -0.03, p.y - o.y), part = k * mix(1.0, 0.62 + 0.38 * smoothstep(0.1, 1.0, s), clamp((u.y - to.y) * 7.0, 0.0, 1.0));
        if (trunk > 0.0) C = C * spun(axis / l, swung * part, o);
        U = U * spun(axis / l, -swung * (1.0 - part), o);
      }
      mat4 T = spun(u, (one ? turn.z : turn.w) * s * own, o), m = mat4(0.0);
      // Lifted, the muscle over the joint bunches up and fills the top of the sleeve.
      mat3 full = mat3(1.0) + 0.08 * smoothstep(0.7, 2.0, atan(l, dot(u, to))) * own * (1.0 - smoothstep(0.25, 1.0, s)) * (mat3(1.0) - outerProduct(u, u));
      T = T * mat4(vec4(full[0], 0.0), vec4(full[1], 0.0), vec4(full[2], 0.0), vec4(o - full * o, 1.0));
      U = U * T;
      if (trunk > 0.0) C = C * T;
      // Round an elbow both bones are swung to meet, as at the shoulder: a mean of the two is flat there, the flatter the more it is bent.
      float fore = dot(vec4(equal(b, vec4(upper + 1.0))), w);
      mat4 F = U;
      if (fore > 0.0) {
        F = boneAt(upper + 1.0);
        vec3 e = vec3(way * ELBOW.x, ELBOW.yz), f = normalize(vec3(way * FORE.x, FORE.yz)), bends = normalize(transpose(mat3(U)) * (mat3(F) * f)), point = normalize(u - bends + 0.0001), hinge = cross(f, bends);
        float h = length(hinge), a = atan(h, dot(f, bends)), half_ = fore / (fore + arm), part = clamp(0.5 + 1.35 * (half_ - 0.5), 0.0, 1.0);
        // There is a point to an elbow, and the more of one the more it is bent.
        yoke += mat3(U) * point * 0.036 * half_ * (1.0 - half_) * smoothstep(0.7, 1.9, acos(clamp(dot(u, bends), -1.0, 1.0))) * smoothstep(0.0, 0.03, dot(p - e, point));
        if (h > 0.001) {
          // Cloth that is folded together there stands out by a little.
          float out_ = 1.0 + 0.8 * half_ * (1.0 - half_) * smoothstep(0.6, 2.0, a);
          mat4 puff = mat4(vec4(out_, 0.0, 0.0, 0.0), vec4(0.0, out_, 0.0, 0.0), vec4(0.0, 0.0, out_, 0.0), vec4(e * (1.0 - out_), 1.0));
          U = U * spun(hinge / h, a * part, e) * puff;
          F = F * spun(hinge / h, -a * (1.0 - part), e) * puff;
        }
      }
      for (int q = 0; q < 4; q++) if (w[q] > 0.0) m += (b[q] == upper ? U : b[q] == 1.0 ? C : b[q] == upper + 1.0 ? F : boneAt(b[q])) * w[q];
      m[3].xyz += yoke;
      return m;
    }`;
  // How a hand is shaped: every finger turns at each of its joints, and the thumb comes over them. They were modelled round a thick handle.
  const digits = f.facts.fingers;
  const bent = (n: number, k: number): number => {
    const way = (a: number): number => Math.atan2(digits[n][a + 1][1] - digits[n][a][1], digits[n][a + 1][0] - digits[n][a][0]);
    return way(k) - way(k - 1);
  };
  const joint = (k: number): string => `vec3[5](${digits.map(d => `vec3(${d[k].map(f1).join()})`).join()})`;
  const thumb = new THREE.Vector3(...digits[0][3]).sub(new THREE.Vector3(...digits[0][0])).normalize();
  const tipped = new THREE.Vector3(...digits[0][3]).sub(new THREE.Vector3(...digits[0][2])).normalize();
  const HAND = /* glsl */ `
    const vec3 J1[5] = ${joint(0)}; const vec3 J2[5] = ${joint(1)}; const vec3 J3[5] = ${joint(2)};
    const float B2[5] = float[5](${digits.map((_, n) => f1(n ? bent(n, 1) : 0)).join()}); const float B3[5] = float[5](${digits.map((_, n) => f1(n ? bent(n, 2) : 0)).join()});
    void closes(inout vec2 p, inout vec2 n, vec2 about, float a) { float c = cos(a), s = sin(a); mat2 m = mat2(c, s, -s, c); p = about + m * (p - about); n = m * n; }
    vec3 swings(vec3 v, vec3 a, vec3 b) { vec3 c = cross(a, b); return v + cross(c, v) + cross(c, cross(c, v)) / (1.0 + dot(a, b)); }
    void digit(inout vec3 p, inout vec3 n, int f, float much, float shut) {
      float m = p.x < 0.0 ? -1.0 : 1.0, tight = shut * shut;
      p.x *= m; n.x *= m;
      vec3 q = p - WRIST, h = vec3(dot(q, ALONG), dot(q, PALM), dot(q, THUMB)), g = vec3(dot(n, ALONG), dot(n, PALM), dot(n, THUMB));
      float w1 = clamp(much, 0.0, 1.0), w2 = clamp(much - 1.0, 0.0, 1.0), w3 = clamp(much - 2.0, 0.0, 1.0);
      if (f == 0) {
        // Beside the palm when it is flat, across the fingers when they are shut.
        const vec3 as_ = ${v3(thumb)};
        float round_ = max(0.0, shut - 0.6) / 0.4;
        vec3 to = normalize(mix(mix(vec3(0.86, 0.17, 0.48), vec3(0.83, 0.44, 0.34), min(1.0, shut / 0.6)), vec3(0.62, 0.77, 0.12), round_));
        to = normalize(mix(as_, to, w1));
        h = J1[0] + swings(h - J1[0], as_, to); g = swings(g, as_, to);
        // Round a handle its last joint lies back over the fingers and holds them shut.
        vec3 on = J1[0] + swings(J3[0] - J1[0], as_, to), was = swings(${v3(tipped)}, as_, to), back = normalize(mix(was, vec3(0.86, 0.08, -0.5), round_ * w3));
        h = on + swings(h - on, was, back); g = swings(g, was, back);
      } else {
        // The little finger is always the most closed of an idle hand.
        float own = (float(f) - 2.4) * 0.3 * shut * (1.0 - shut);
        closes(h.xy, g.xy, J3[f].xy, (0.05 + 1.0 * tight + own - B3[f]) * w3);
        closes(h.xy, g.xy, J2[f].xy, (0.09 + 1.42 * tight + own - B2[f]) * w2);
        closes(h.xy, g.xy, J1[f].xy, own * 0.7 * w1);
      }
      p = WRIST + ALONG * h.x + PALM * h.y + THUMB * h.z; n = ALONG * g.x + PALM * g.y + THUMB * g.z;
      p.x *= m; n.x *= m;
    }`;
  /**
   * Sleeves pushed up over the elbow, and a belly: `up_` is how far past the edge of the sleeve a place is, along the forearm. Below that the arm of the
   * overalls becomes an arm, round and as thick as one, so nobody needs another shape for it.
   */
  const SLEEVE = /* glsl */ `
    float past(vec3 side, float one) { return side.x > 0.19 && side.y > 0.95 ? dot(side - ELBOW, FORE) / dot(FORE, FORE) - 0.07 - 0.09 * fract(one * 0.618) : -9.0; }`;
  /** Bends a body; whatever this person does not have on is drawn in to a point. */
  const bend = (s: THREE.WebGLProgramParametersWithUniforms): void => {
    Object.assign(s.uniforms, shared);
    s.defines = { ...s.defines, ...DEFINES };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aBone; attribute vec4 aWeight; flat varying vec4 vBent; flat varying vec4 vHeld;\n${JOINTS}${HAND}${SLEEVE}`)
      .replace('void main() {', /* glsl */ `void main() {
        mat4 bent = bodyAt(aBone, aWeight, position);
        vCode = aCode; vRow = aRow; vRest = position; vFace = normal;
        vec4 k1_ = state(1); vBent = vec4(k1_.zw, state(2).xy); vHeld = vec4(state(3).xy, state(2).zw);
        vec3 at_ = position, facing_ = normal;
        if (aCode > 4.5 && aCode < 6.5 && aWeight.z == 0.0 && aBone.w > 0.5) digit(at_, facing_, int(aBone.z) - 1, aBone.w / 80.0, position.x > 0.0 ? state(0).x : state(0).y);
        if (aCode < 0.5 && who(int(aRow), 1).a < 0.5 && has(who(int(aRow), 9).a, 8.0)) {
          float up_ = past(vec3(abs(position.x), position.yz), aRow);
          if (up_ > -0.3) {
            vec3 q_ = vec3(abs(position.x), position.yz) - ELBOW, axis_ = normalize(FORE), round_ = q_ - axis_ * dot(q_, axis_), out_ = normalize(round_);
            float along_ = clamp(up_ + 0.12, 0.0, 1.0), thick = mix(0.045, 0.024, smoothstep(0.1, 0.92, along_)) + 0.003 * sin(along_ * 3.0);
            // Rolled over twice, it is as thick as a finger.
            float roll_ = smoothstep(-0.2, -0.17, up_) * (1.0 - smoothstep(-0.02, 0.0, up_)), bare_ = smoothstep(-0.01, 0.01, up_);
            q_ = mix(q_ + out_ * 0.006 * roll_, axis_ * dot(q_, axis_) + out_ * thick, bare_) + ELBOW;
            at_ = vec3(q_.x * sign(position.x), q_.yz);
            facing_ = normalize(mix(facing_, vec3(out_.x * sign(position.x), out_.yz), bare_));
          }
        }
        float belly = fract(who(int(aRow), 1).a);
        if (belly > 0.01 && position.z > 0.0 && abs(position.x) < 0.2 && (aCode < 1.5 || aCode > 6.5 && aCode < 7.5)) {
          float h_ = (position.y - 1.075) / 0.08, by_ = belly * 0.11 * exp(-h_ * h_ - position.x * position.x / 0.02) * smoothstep(0.0, 0.07, position.z);
          at_.z += by_; facing_ = normalize(facing_ + vec3(position.x * by_ * 60.0, h_ * by_ * 14.0, 0.0));
        }
        // Nobody wears a belt over sleeves he has tied.
        bool lid = who(int(aRow), 2).a > 0.5; float gear = who(int(aRow), 5).b;
        bool off = aCode > 2.5 && aCode < 4.5 ? !lid || (aCode < 3.5 && has(gear, ${f1(OWN)})) : aCode > 12.5 ? who(int(aRow), 7).a < 0.5 : aCode > 11.5 ? lid || !has(gear, ${f1(EARS)}) : aCode > 10.5 ? lid || !has(gear, ${f1(CAP)}) : aCode > 9.5 ? lid : aCode > 8.5 ? who(int(aRow), 5).a < 0.5 : aCode > 0.5 && aCode < 1.5 && position.y > 0.8 && has(who(int(aRow), 9).a, 4.0);
        // Under a helmet of his own there is a neck to be seen and no chin, which would hang out of it in front.
        if (aCode > 3.5 && aCode < 4.5 && has(gear, ${f1(OWN)})) at_.z = min(at_.z, mix(0.2, 0.055, smoothstep(1.49, 1.55, position.y)));`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(bent) * facing_);')
      .replace('#include <begin_vertex>', /* glsl */ `
        // Overalls let down lie round him in a roll, thickest where the sleeves are knotted.
        if (aCode > 6.5 && aCode < 7.5 && has(who(int(aRow), 9).a, 4.0)) {
          vec2 knot_ = (position.xy - vec2(-0.012, TUCK - 0.05)) / 0.05;
          at_ += normal * (0.03 * smoothstep(TUCK - 0.115, TUCK - 0.07, position.y) * (1.0 - 0.8 * smoothstep(TUCK - 0.025, TUCK, position.y)) + 0.026 * exp(-dot(knot_, knot_)) * step(0.0, position.z));
        }
        // A collar lies on the cloth, however that is drawn up round the neck by the arms.
        if (aCode > 7.5 && aCode < 8.5) {
          vec2 raised_ = state(3).xy;
          float lifts = (position.x > 0.0 ? raised_.x : raised_.y) * smoothstep(0.03, 0.09, abs(position.x));
          at_ += vec3((position.xz - NECK.xz) * (0.045 + 0.05 * lifts), 0.002 + 0.006 * lifts).xzy;
        }
        vec3 transformed = off ? vec3(0.0) : (bent * vec4(at_, 1.0)).xyz;`);
  };
  /** `open` where one can see up a sleeve. */
  const jointed = [1, 2, 3, 4].flatMap(n => [0, 1].map(k => `vec3(${digits[n][k].map(f1).join()})`)).join();
  const cloth = (map: THREE.Texture, normalMap: THREE.Texture, afar: number, open = false): THREE.MeshStandardMaterial => {
    // Green is up the picture here and three.js takes it for down a sheet that is not turned over.
    const m = new THREE.MeshStandardMaterial({ name: 'figure', map, normalMap, normalScale: new THREE.Vector2(1.25, -1.25), side: open ? THREE.DoubleSide : THREE.FrontSide });
    m.customProgramCacheKey = () => `figure${mirrored}${open}${Boolean(f.wet)}${sprayed}`;
    m.onBeforeCompile = s => {
      bend(s);
      s.uniforms.afar = { value: afar };
      s.vertexShader = s.vertexShader.replace('= off ?', '= off || fract(aRow) > 0.25 ?');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vCode; varying float vRow; centroid varying vec3 vRest; centroid varying vec3 vFace; uniform sampler2D names; uniform float afar;\n${WORN}${STITCH}${CREASES}${RAIN}${SLEEVE}${CUT}\nconst vec3 JOINTED[8] = vec3[8](${jointed});`)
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
        float arm = dot(side - SHOULDER, ARM) / dot(ARM, ARM) * step(0.19, side.x) * step(0.95, side.y);
        // Far off a shirt is only another way to paint the overalls.
        if (afar > 0.5 && smart) {
          mask.gb = vec2(0.0);
          if (code < 0.5) code = vRest.y < TUCK && arm < 0.5 ? 7.0 : arm > 0.62 ? 6.0 : 0.0;
          else if (code > 4.5 && code < 5.5) code = 6.0;
        }
        float crease = afar < 0.5 && !smart && code < 0.5 ? folds(vRest, vFace, one) : 0.0;
        // The forearm below a sleeve that is pushed up.
        float up_ = code < 0.5 && !smart && has(who(row, 9).a, 8.0) ? past(side, one) : -9.0, bare = smoothstep(-0.003, 0.003, up_);
        crease *= 1.0 - smoothstep(-0.2, -0.15, up_);
        // The shade in an armpit was worked out with the arm beside it.
        vec3 pit = side - SHOULDER + vec3(0.015, 0.1, 0.0);
        mask.r = mix(mask.r, 1.0, 0.75 * exp(-dot(pit, pit) / 0.007));
        // The outside of a sleeve is all of one colour, wherever a fold may have turned it.
        int cut = CUTS[int(clamp(first.a, 0.0, 8.0) + 0.5)];
        if (!smart && code < 0.5 && cut == 0) mask.g = max(mask.g, smoothstep(0.008, 0.018, vRest.y - SHOULDER.y - (side.x - SHOULDER.x) * (ELBOW.y - SHOULDER.y) / (ELBOW.x - SHOULDER.x)) * step(0.215, side.x) * step(side.x, ELBOW.x));
        if (!smart && code < 0.5 && cut > 0) {
          // Any other than the one on the sheet is worked out here, with the same piping along its joins, as wide as a finger is thick and no finer than a pixel.
          float in_ = inside(cut, vRest, vFace, arm);
          mask.g = clamp(0.5 + in_ / max(0.012, 2.0 * fwidth(vRest.y)), 0.0, 1.0);
        }
        // The edging of a short sleeve is an even band along its hem, and the sheet has it in rags where the cloth lay in folds, as it has the top of the panel down the side.
        float hem_ = dot(side - SHOULDER, ARM) / dot(ARM, ARM) - (HEM - SHOULDER.x) / ARM.x + 0.045;
        hem_ = clamp(0.5 + hem_ / (fwidth(hem_) + 0.008), 0.0, 1.0);
        if (smart && afar < 0.5 && code < 0.5 && side.y > 0.95) mask.g = side.x > 0.19 ? hem_ : mask.g * (1.0 - smoothstep(0.168, 0.176, side.x));
        // The patch on the chest is drawn to size here: the one on the sheet is wide enough to go round into the armpits.
        if (!smart && code < 0.5 && vFace.z > 0.0 && vRest.y > 1.1) {
          vec2 tag = abs(vec2(vRest.x, vRest.y - MID.x)) - vec2(0.09, 0.028);
          mask.b = clamp(0.5 - (length(max(tag, 0.0)) + min(max(tag.x, tag.y), 0.0) - 0.006) / (fwidth(vRest.y) + 0.0008), 0.0, 1.0);
        }
        // Somebody who goes with no team and has never got his jacket dirty is in a blazer: cloth, and nothing sewn on it.
        bool blazer = first.a < 0.5 && who(row, 6).a > 0.5 && who(row, 9).g < 0.001;
        if (blazer) mask.b = mask.g = 0.0;
        float second = smoothstep(0.35, 0.65, mask.g), third = smoothstep(0.35, 0.65, mask.b);
        float rough = 0.86, fleshy = 0.0;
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
          // What is under the collar is of its colour, should it look out.
          worn = mix(worn, cut == 1 || cut == 3 ? trim : suit, max(1.0 - smoothstep(0.082, 0.084, length(vRest.xz - NECK.xz) - 0.014 * smoothstep(0.02, 0.06, side.x)), step(0.0, vRest.z) * (1.0 - smoothstep(0.027, 0.028, side.x))) * smoothstep(TOP - 0.116, TOP - 0.113, vRest.y));
          vec4 kept = who(row, 9);
          float pad = float(has(kept.a, 1.0)) * (1.0 - coat) * (1.0 - smoothstep(0.062, 0.075, abs(vRest.y - 0.5))) * smoothstep(0.35, 0.6, vFace.z);
          worn = mix(worn, vec3(0.03) + 0.02 * step(0.5, fract(vRest.y * 60.0)), pad);
          rough = mix(rough, 0.62, pad);
          // The seam a sleeve is set in with, and the cloth drawn up along it.
          float armhole = side.x - 0.185 - 0.12 * (vRest.y - SHOULDER.y), at_arm = smoothstep(SHOULDER.y - 0.15, SHOULDER.y - 0.13, vRest.y);
          worn *= (1.0 - 0.38 * line(armhole, 0.0016) * at_arm + 0.14 * line(armhole - 0.0042, 0.0018) * at_arm) * (1.0 - 0.2 * exp(-armhole * armhole / 0.0004) * (0.7 + 0.3 * sin(vRest.y * 240.0 + vRest.z * 90.0)) * at_arm);
          // How it is made: a zip down the front under its flap, a belt, a pocket on each thigh, tape round the shins.
          float trunk = step(1.06, vRest.y) * step(vRest.y, 1.5) * step(abs(vRest.x), 0.2);
          float legs = step(vRest.y, 0.96);
          worn *= 1.0 - 0.5 * line(abs(vRest.x) - 0.021, 0.0016) * trunk * ahead;
          float zip = line(vRest.x, 0.0045) * trunk * ahead * step(1.08, vRest.y);
          worn = mix(worn, vec3(0.42) * (0.55 + 0.45 * step(0.5, fract(vRest.y * 160.0))), zip * (1.0 - third));
          // From close to, the belt is a real one.
          float belt = afar * (1.0 - coat) * (1.0 - smoothstep(0.021, 0.024, abs(vRest.y - WAIST))) * step(abs(vRest.x), 0.24);
          worn = mix(worn, cut == 1 ? vec3(0.42) : vec3(0.016), belt);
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
          rough = mix(rough, mix(blazer ? 0.88 : 0.34, 0.8, below), coat);
          // Whoever gives a sign to the driver has white gloves that go up to the elbow, for an arm that is dark is not there before a dark garage.
          float long_ = step(0.8, who(row, 7).g) * smoothstep(1.2, 1.212, arm);
          worn = mix(worn, who(row, 7).rgb * (1.0 + 0.05 * weave) * (1.0 - 0.35 * line(arm - 1.27, 0.008)), long_);
          // A cuff at the wrist; and on a driver it and the collar are pale, or dark on a pale suit.
          float cuff_ = step(0.19, side.x) * step(0.95, side.y) * smoothstep(0.79, 0.81, dot(side - ELBOW, FORE) / dot(FORE, FORE));
          vec4 own_ = who(row, 11);
          vec3 edge_ = own_.a > 0.5 ? dot(suit, vec3(0.3, 0.6, 0.1)) > 0.22 ? vec3(0.02, 0.022, 0.03) : vec3(0.8) : worn * 0.5;
          worn = mix(worn, edge_, cuff_);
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
          vec2 at = vec2(FLIP * mix(vRest.x, 0.012 - vRest.x, behind) / mix(0.185, 0.23, behind) + 0.5, (vRest.y - mix(MID.x, MID.y, behind)) / mix(0.066, 0.075, behind) + 0.5);
          float ink = first.a > 0.5 && abs(at.x - 0.5) < 0.5 && abs(at.y - 0.5) < 0.5 ? texture2D(names, vec2(at.x, (first.a - at.y) / float(textureSize(names, 0).y / 64))).r : 0.0;
          worn = mix(worn, mix(vec3(0.6), vec3(0.02, 0.022, 0.03), ink), third);
          if (own_.a > 0.5 && coat < 0.5) {
            float sheet_ = 8.0 + 2.0 * (own_.a - 1.0);
            vec3 pale_ink = dot(suit, vec3(0.3, 0.6, 0.1)) > 0.22 ? vec3(0.02, 0.022, 0.03) : vec3(0.8);
            // His flag over one breast and his number over the other, and the number again, large, over the backer on his back.
            vec2 flag_ = vec2(FLIP * (vRest.x - 0.075 * FLIP) / 0.072 + 0.5, (vRest.y - MID.x - 0.066) / 0.048 + 0.5);
            if (ahead > 0.5 && abs(flag_.x - 0.5) < 0.5 && abs(flag_.y - 0.5) < 0.5) worn = pow(texture2D(names, vec2(flag_.x * 0.375, (sheet_ + 1.0 - flag_.y) / float(textureSize(names, 0).y / 64))).rgb, vec3(2.2));
            vec2 fore_ = vec2(FLIP * (vRest.x + 0.075 * FLIP) / 0.125 + 0.5, (vRest.y - MID.x - 0.07) / 0.074 + 0.5);
            vec2 aft_ = vec2(0.5 - FLIP * vRest.x / 0.17, (vRest.y - MID.y - 0.103) / 0.11 + 0.5);
            vec2 no_ = behind > 0.5 ? aft_ : fore_;
            if ((ahead > 0.5 || behind > 0.5) && abs(no_.x - 0.5) < 0.5 && abs(no_.y - 0.5) < 0.5 && arm < 0.3) worn = mix(worn, pale_ink, texture2D(names, vec2(0.5 + no_.x * 0.5, (sheet_ + 1.0 - no_.y) / float(textureSize(names, 0).y / 64))).r);
          }
          if (up_ > -0.25) {
            // Two turns of it, the inside out, and what the edge throws on the arm; and some have more hair there than others.
            float rolled = smoothstep(-0.19, -0.18, up_);
            worn = mix(worn, suit * (0.82 - 0.35 * line(up_ + 0.095, 0.006) - 0.4 * line(up_ + 0.185, 0.006)), rolled);
            float hairs = 1.0 - 0.22 * step(0.0, who(row, 5).r - 0.01) * speck(vec2(atan(vFace.y, vFace.z) * 30.0, up_ * 34.0));
            worn = mix(worn, skin.rgb * (0.93 + 0.14 * speck(vRest.xy * 26.0 + one)) * hairs * (0.55 + 0.45 * smoothstep(0.0, 0.06, up_)), bare);
            rough = mix(rough, 0.5, bare);
            mask.r = mix(mask.r, 1.0, rolled);
          }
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
          float ink = first.a > 0.5 && abs(at.x - 0.5) < 0.5 && abs(at.y - 0.5) < 0.5 && arm < 0.3 ? texture2D(names, vec2(at.x, (first.a - at.y) / float(textureSize(names, 0).y / 64))).r : 0.0;
          float pale = dot(worn, vec3(0.3, 0.6, 0.1));
          worn = mix(worn, pale > 0.22 ? vec3(0.02, 0.022, 0.03) : vec3(0.72), ink * (1.0 - vest));
          // A ribbon round the neck for the pass.
          float hung = who(row, 5).a * ahead * step(1.19, vRest.y) * (1.0 - smoothstep(0.0045, 0.0055, abs(abs(vRest.x) - (vRest.y - 1.19) * 0.21)));
          worn = mix(worn, trim * 0.6 + 0.02, hung * (1.0 - afar));
          worn *= 0.94 + 0.12 * speck(vRest.xy * 7.0 + one) + 0.08 * weave;
        }
        else if (code < 1.5) {
          worn = mix(cut == 1 && !smart ? vec3(0.42) : vec3(0.022), suit * 0.75, who(row, 6).a);
          rough = mix(0.55, 0.34, who(row, 6).a);
          // A driver's belt is off his helmet, with his name on it.
          vec4 own_ = who(row, 11);
          if (own_.a > 0.5) {
            vec2 at_ = vec2(FLIP * vRest.x / 0.11 + 0.5, (vRest.y - WAIST) / 0.04 + 0.5);
            float ink = vFace.z > 0.0 && abs(at_.x - 0.5) < 0.5 && abs(at_.y - 0.5) < 0.5 ? texture2D(names, vec2(at_.x, (10.0 + 2.0 * (own_.a - 1.0) - at_.y) / float(textureSize(names, 0).y / 64))).r : 0.0;
            worn = mix(own_.rgb, vec3(dot(own_.rgb, vec3(0.3, 0.6, 0.1)) > 0.22 ? 0.015 : 0.75), ink);
          }
        }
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
          float mark = kind < 0.5 ? line(level + 0.045 + vRest.z * 0.25, 0.011)
            : kind < 1.5 ? line(level - 0.02 + vRest.z * 0.7, 0.019) * step(vRest.z, 0.03)
            : kind < 2.5 ? smoothstep(-0.5, 0.5, (level - 0.089) / (fwidth(level) + 0.0008)) : 0.0;
          worn = mix(worn, other, mark * (1.0 - third));
          // The seal round the visor, its pivots, the vents above it, and scratches.
          float seal = smoothstep(0.05, 0.3, mask.b) * (1.0 - third);
          worn = mix(worn, vec3(0.02), seal);
          float pivot = (1.0 - smoothstep(0.015, 0.017, length(vec2(vRest.z - 0.035, level - 0.005)))) * step(0.5, abs(vFace.x));
          worn = mix(worn, vec3(0.05), pivot);
          float vent = (1.0 - smoothstep(0.02, 0.022, abs(abs(vRest.x) - 0.035))) * (1.0 - smoothstep(0.004, 0.005, abs(level - 0.085))) * step(0.0, vFace.z);
          worn = mix(worn, vec3(0.012), vent);
          vec3 out_ = normalize(vec3(vRest.x, level - 0.01, vRest.z - 0.02));
          vec2 round_ = vec2(atan(out_.x, out_.z), out_.y);
          float chip = smoothstep(0.82, 0.86, speck(round_ * vec2(34.0, 44.0) + one * 3.1)) * smoothstep(0.55, 0.75, speck(round_ * 5.0 + one)) * (1.0 - smoothstep(0.35, 1.0, fwidth(round_.y) * 44.0));
          worn = mix(worn, vec3(0.3), chip * 0.5 * (1.0 - third));
          worn = mix(worn, vec3(0.008, 0.008, 0.012), third);
          rough = mix(mix(0.24, 0.6, max(seal, vent)), 0.05, third);
        }
        else if (code < 4.5) { worn = vec3(0.035); rough = 0.8; }
        else if (code < 5.5) {
          worn = who(row, 7).rgb; rough = 0.62;
          // A glove is sewn: a cuff with a strap, a panel over the back of the hand, creases at the joints and the seam along each finger. All of it goes once it is finer than a pixel.
          float px = max(length(dFdx(vViewPosition.xy)), length(dFdy(vViewPosition.xy))), near_ = 1.0 - smoothstep(0.0016, 0.0036, px);
          // And a hand with nothing on it is a hand.
          near_ *= step(0.02, distance(worn, skin.rgb));
          if (near_ > 0.0 && afar < 0.5) {
            vec3 q_ = side - WRIST, h_ = vec3(dot(q_, ALONG), dot(q_, PALM), dot(q_, THUMB));
            float back_ = smoothstep(0.1, 0.45, -dot(vec3(abs(vFace.x) * sign(vRest.x * vFace.x), vFace.yz), PALM)), dark = 0.0;
            vec2 plate = abs(h_.xz - vec2(0.056, 0.0)) - vec2(0.018, 0.024);
            float rim = length(max(plate, 0.0)) + min(max(plate.x, plate.y), 0.0) - 0.006;
            for (int k = 0; k < 8; k++) {
              vec3 to_ = h_ - JOINTED[k];
              if (abs(to_.z) < 0.011) dark = max(dark, (0.22 + 0.2 * back_) * exp(-dot(to_.xy, to_.xy) / 0.0001) * (1.0 - smoothstep(0.007, 0.011, abs(to_.z))));
            }
            worn *= 1.0 - dark * near_;
            worn = mix(worn, worn * 0.5 + 0.015, near_ * back_ * clamp(0.5 - rim / max(px, 0.001), 0.0, 1.0) * 0.75);
            worn = mix(worn, vec3(0.035), near_ * clamp(0.5 + (0.024 - h_.x) / max(px, 0.001), 0.0, 1.0) * (1.0 - step(0.8, worn.g)));
          }
        }
        else if (code < 6.5) {
          worn = skin.rgb * (0.93 + 0.14 * speck(vRest.xy * 26.0 + one));
          rough = 0.5;
          fleshy = 0.6;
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
        else if (code < 8.5) { worn = who(row, 11).a > 0.5 ? vec3(dot(suit, vec3(0.3, 0.6, 0.1)) > 0.22 ? 0.022 : 0.8) : (smart || cut == 1 || cut == 3 ? trim : suit) * (1.0 + 0.1 * weave); rough = 0.88; }
        else if (code < 9.5) { worn = vRest.y > 1.165 ? trim : mix(vec3(0.7), vec3(0.12), step(abs(vRest.x), 0.02) * step(vRest.y, 1.155) * step(1.125, vRest.y)); rough = 0.25; }
        else if (code < 10.5) {
          // A head from thirty metres: skin, and hair behind a line.
          vec3 d = vRest - MIDDLE;
          float round_ = atan(abs(d.x), d.z);
          float hair = smoothstep(-0.006, 0.006, d.y - mix(0.066, -0.085, smoothstep(0.95, 2.2, round_)));
          vec4 h = who(row, 4), g = who(row, 5);
          // Darker than each hair is, for what lies between them, or grey hair is a bald head.
          worn = mix(skin.rgb, h.rgb * (0.62 + 0.3 * smoothstep(0.03, 0.12, d.y)), hair * (1.0 - 0.5 * h.a * smoothstep(0.05, 0.07, d.y) * (1.0 - smoothstep(0.7, 1.35, round_))));
          fleshy = 0.35 * (1.0 - hair);
          worn = mix(worn, h.rgb, max(g.r, 0.0) * 0.8 * step(d.y, -0.055) * step(round_, 1.4) * step(NECK.y - 0.01, vRest.y));
          // A face, as far as there is one at that distance: the shade of brow and nose, the eyes in it, and a mouth.
          float dx = abs(d.x), front = step(0.02, d.z) * (1.0 - hair), eye_ = vRest.y - EYES, mouth = vRest.y - LIPS;
          float socket = exp(-(dx - 0.031) * (dx - 0.031) / 0.0002 - (eye_ - 0.007) * (eye_ - 0.007) / 0.00004);
          float under_ = exp(-dx * dx / 0.00022 - (eye_ + 0.05) * (eye_ + 0.05) / 0.00005), lips_ = (1.0 - smoothstep(0.02, 0.027, dx)) * exp(-mouth * mouth / 0.000025);
          float brow_ = (1.0 - smoothstep(0.018, 0.022, abs(dx - 0.034))) * (1.0 - smoothstep(0.003, 0.0065, abs(eye_ - 0.02 + dx * 0.06)));
          // A dark face has less to lose.
          float pale_f = 0.35 + 0.65 * smoothstep(0.03, 0.3, dot(skin.rgb, vec3(0.3, 0.6, 0.1)));
          // Fewer than some four pixels to an eye, and there is only the shade of it.
          float fine_ = 1.0 - smoothstep(0.0022, 0.0055, fwidth(vRest.y)), over_ = 1.0 - 0.35 * max(0.0, who(row, 9).r);
          worn *= 1.0 - front * pale_f * (0.32 * under_ + 0.12 * smoothstep(0.03, 0.065, dx) + 0.3 * (1.0 - smoothstep(-0.06, -0.03, mouth)));
          worn *= mix(vec3(1.0), mix(vec3(0.52, 0.42, 0.38), vec3(0.74, 0.62, 0.58), fine_), front * pale_f * socket * over_);
          vec2 lid_ = (vec2(dx, eye_) - vec2(0.031, 0.0)) * vec2(0.42, 1.0);
          float edge_ = 0.0055 + 0.45 * fwidth(vRest.y), slit = 1.0 - smoothstep(0.0032, edge_, length(lid_));
          worn = mix(worn, mix(0.12 + 0.4 * skin.rgb, vec3(0.04, 0.028, 0.022), 1.0 - smoothstep(0.003, 0.0055, abs(dx - 0.031))), front * 0.8 * slit);
          worn = mix(worn, h.rgb * 0.8 + skin.rgb * 0.08, front * 0.6 * brow_);
          worn = mix(worn, skin.rgb * vec3(0.62, 0.32, 0.3), front * 0.7 * lips_);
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
        // Folds show as little on pale cloth as they do in paint, unless they are drawn a little deeper there.
        float pale_ = smoothstep(0.12, 0.45, dot(worn, vec3(0.3, 0.6, 0.1)));
        float dim_ = mix(0.25 + 0.75 * mask.r, 0.1 + 0.9 * mask.r * mask.r, pale_ * (code < 0.5 || code > 6.5 ? 1.0 : 0.0)) * (1.0 + mix(0.42, 0.56, pale_) * crease);
        diffuseColor.rgb = worn * (code > 5.5 && code < 6.5 ? pow(vec3(mask.r), vec3(0.7, 1.0, 1.15)) : code > 9.5 ? vec3(0.9) : vec3(dim_));
        #if WET || FOAM
          float wet_ = drenched(normalize(vNormal), vRest, who(row, 9).r, who(row, 10));
          bool shell_ = code > 2.5 && code < 3.5;
          // It stands in beads on a helmet.
          float bead = speck(vRest.xy * 330.0 + vRest.z * 170.0);
          if (shell_) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55 + 0.1, smoothstep(0.7, 0.86, bead) * wet_ * (1.0 - smoothstep(0.0008, 0.002, max(grain.x, max(grain.y, grain.z)))));
          diffuseColor.rgb *= 1.0 - (shell_ ? 0.0 : code > 5.5 && code < 6.5 ? 0.12 : 0.42) * wet_;
          rough = shell_ ? rough : mix(rough, code > 0.5 && code < 7.0 ? 0.26 : 0.4, wet_);
          #if FOAM
            float froth_ = froth(normalize(vNormal), vRest, who(row, 10));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.61, 0.56), froth_);
            rough = mix(rough, 0.5, froth_);
          #endif
        #endif`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, 0.85 * smoothstep(-0.19, -0.15, up_)));\nif (crease < -0.004) normal = raised(normal, 0.007 * faceDirection * vec3(crease, folds(vRest + dFdx(vRest), vFace + dFdx(vFace), one), folds(vRest + dFdy(vRest), vFace + dFdy(vFace), one)), -vViewPosition);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
        .replace('#include <emissivemap_fragment>', `${LAMPS}\ntotalEmissiveRadiance *= ${WARM};`)
        .replace('#include <lights_fragment_end>', ROOF);
    };
    return m;
  };

  /** A small machine does without the softer light on skin and hair. */
  const small = f.most < FEW;
  /** How far along the sheet of a face a metre to the side and a metre up is, at the eyes. */
  const TURNS = [2.08, -4.6].map(f1);
  const heads = new THREE.MeshStandardMaterial({ name: 'heads', map: f.faces, normalMap: f.headN, normalScale: new THREE.Vector2(0.9, -0.9), side: THREE.DoubleSide, alphaToCoverage: true });
  heads.customProgramCacheKey = () => `heads${mirrored}${Boolean(f.wet)}${small}${sprayed}`;
  heads.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, { shade: { value: f.headMask } });
    s.defines = { ...s.defines, ...DEFINES };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 aHold; uniform sampler2D forms; flat varying vec4 vMood; flat varying vec2 vGaze; centroid varying float vLip; centroid varying vec3 vComb;\n${JOINTS}`)
      .replace('void main() {', /* glsl */ `void main() {
        int mine = int(aRow), id = gl_VertexID;
        vec4 about = who(mine, 5); float gear = about.b; bool cap = has(gear, ${f1(CAP)});
        ivec2 from = ivec2((id % ${ROW}) * 2, id / ${ROW} + int(who(mine, 3).a) * ROWS);
        vec4 here = texelFetch(forms, from, 0); vec3 facing = texelFetch(forms, from + ivec2(1, 0), 0).xyz;
        // Hair lies flat under a cap and a band, and a beard has some thickness.
        vec3 place = here.xyz + NECK;
        float over_ = place.y - MIDDLE.y - 0.05 + 0.006 * (1.0 - normalize(place.xz - MIDDLE.xz + 0.0001).y), low_h = max(float(cap), 0.75 * who(mine, 10).b) * aHold.x, free_ = 1.0;
        // Under a band it stays pressed for a good way down, and above it comes up again slowly and never as far as it was.
        if (has(gear, ${f1(BAND)})) free_ = over_ < 0.0 ? mix(0.55, 0.05, smoothstep(-0.05, -0.013, over_)) : mix(0.05, 0.6, smoothstep(0.013, 0.08, over_));
        float tuft = here.w * (1.0 - 0.9 * low_h) * free_;
        place += facing * (tuft + aHold.y * step(aCode, 0.5) * 0.007 * max(0.0, about.r - 0.3));
        if (aCode > 9.5 && aCode < 10.5) {
          // Hair that is tied back hangs, however the head is held, but not into the neck; and it follows late.
          vec3 g_ = normalize(transpose(mat3(boneAt(2.0))) * vec3(0.0, -1.0, 0.0)), q_ = place - TIE;
          vec2 sway = state(4).zw;
          vec3 to_ = normalize(vec3(g_.x * 0.8 + sway.x, min(g_.y, -0.45), min(g_.z, 0.04) - sway.y)), c_ = cross(vec3(0.0, -1.0, 0.0), to_);
          vec3 r_ = q_ + cross(c_, q_) + cross(c_, cross(c_, q_)) / (1.0 - to_.y);
          float k_ = smoothstep(0.12, 0.55, uv.y);
          place = TIE + mix(q_, r_, k_); facing = normalize(mix(facing, facing + cross(c_, facing), k_));
        }
        // What goes down inside the clothes keeps close to the neck at the sides and behind, or it comes out through them when he bends.
        vec2 out_ = place.xz - NECK.xz;
        place.xz = NECK.xz + out_ * mix(1.0, min(1.0, 0.056 / max(length(out_), 0.001)), aCode < 0.5 ? (1.0 - smoothstep(-0.055, -0.03, place.y - NECK.y - 0.4 * max(0.0, 0.03 - out_.y))) * (1.0 - smoothstep(0.0, 0.03, out_.y)) : 0.0);
        bool off = aCode > 10.5 ? aHold.x > 0.5 && cap || aHold.y > 0.5 && has(gear, ${f1(BAND)}) : aCode > 9.5 ? !has(gear, ${f1(TAIL)}) : aCode > 7.5 ? !has(gear, ${f1(GLASSES)}) : aCode > 6.5 ? !has(gear, ${f1(BAND)}) : aCode > 5.5 ? !has(gear, ${f1(MIKE)}) : aCode > 3.5 ? !has(gear, ${f1(EARS)}) : aCode > 1.5 && !cap;
        // As far up as the collar goes a neck keeps to the chest, or it would be out over the collar whenever he bends.
        float rim_ = NECK.y - 0.052 + 0.4 * (NECK.z + 0.061 - place.z);
        float low_ = max(-0.075, rim_ - NECK.y), up = clamp((place.y - NECK.y - low_) / max(0.06, -0.012 - low_), 0.0, 1.0);
        up *= up * (3.0 - 2.0 * up);
        if (aCode > 9.5) up = max(up, 0.7);
        mat4 bent = boneAt(1.0) * (1.0 - up) + boneAt(2.0) * up;
        // The way the hair is combed: away from the crown.
        vec3 lies_ = place - MIDDLE - vec3(0.012, 0.09, -0.045); lies_ -= facing * dot(lies_, facing);
        vComb = (viewMatrix * modelMatrix * vec4(mat3(boneAt(2.0)) * (lies_ + vec3(0.0, -0.002, 0.0)), 0.0)).xyz; vGaze = state(4).xy;
        vCode = aCode; vRow = aRow; vRest = aCode < 1.5 ? position : place; vFace = facing;
        vec4 k0_ = state(0), k1_ = state(1);
        vMood = vec4(k0_.zw, k1_.xy); vLip = position.y - LIPS - 0.04 * abs(position.x);
        if (aCode < 0.5 && position.z > MIDDLE.z + 0.03 && position.y > NECK.y + 0.01) {
          float dx = abs(position.x), way_ = sign(position.x), y_ = position.y - LIPS - 0.04 * dx, e_ = position.y - EYES;
          // A smile draws the corners of the mouth up and out, the cheeks after them, and the lower lids a little; the last half of it is joy, which has the whole face.
          float joy_ = smoothstep(0.5, 1.0, k0_.z);
          float corner = exp(-(dx - 0.026) * (dx - 0.026) / 0.00022 - y_ * y_ / 0.00020), cheek = exp(-(dx - 0.042) * (dx - 0.042) / 0.0004 - (y_ - 0.026) * (y_ - 0.026) / 0.0004);
          place += k0_.z * (corner * vec3(way_ * 0.0055, 0.0062, -0.0025) + cheek * vec3(way_ * 0.0015, 0.0035, 0.0025));
          place += joy_ * (corner * vec3(way_ * 0.0025, 0.0046, -0.0015) + cheek * vec3(way_ * 0.001, 0.0042, 0.003));
          // And the brows come down flat, where a worried man's go up in the middle.
          place.y -= k0_.z * (1.0 - joy_) * 0.003 * exp(-(dx - 0.012) * (dx - 0.012) / 0.0004 - (e_ - 0.022) * (e_ - 0.022) / 0.00018);
          place.y += joy_ * 0.0036 * exp(-(dx - 0.012) * (dx - 0.012) / 0.0004 - (e_ - 0.024) * (e_ - 0.024) / 0.0002);
          place.y += (k0_.z * 0.0014 + joy_ * 0.0018) * exp(-(dx - 0.0315) * (dx - 0.0315) / 0.0002 - (e_ + 0.007) * (e_ + 0.007) / 0.00004);
          // The jaw drops from under the upper lip, and swings back as it does.
          float jaw = (1.0 - smoothstep(-0.0003, 0.0003, y_)) * (1.0 - smoothstep(0.004, 0.0265, dx) * smoothstep(-0.03, -0.004, y_)) * (1.0 - smoothstep(0.045, 0.075, dx)) * smoothstep(-0.062, -0.014, y_) * smoothstep(0.05, 0.075, position.z - MIDDLE.z);
          vLip -= k0_.w * jaw * 0.0125;
          place += k0_.w * jaw * vec3(0.0, -0.0125, -0.004);
          place.x -= k0_.w * way_ * 0.003 * exp(-(dx - 0.026) * (dx - 0.026) / 0.0002 - y_ * y_ / 0.0002);
          // Set teeth: the brows down and together, the lips thin.
          float brow = exp(-(dx - 0.024) * (dx - 0.024) / 0.0005 - (e_ - 0.021) * (e_ - 0.021) / 0.00016);
          place += k1_.x * (brow * vec3(way_ * -0.0035, -0.0052, 0.0015) + vec3(0.0, 0.0012 * sign(-y_), -0.0012) * exp(-dx * dx / 0.0006 - y_ * y_ / 0.00005));
        }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(bent) * facing);')
      .replace('#include <begin_vertex>', 'vec3 transformed = off ? vec3(0.0) : (bent * vec4(place, 1.0)).xyz;')
      // A throat and a collar that is drawn up by the arms go through one another here and there. As far up as the collar goes the throat is taken
      // for some way further off than it is, so that it is always the collar one sees, and its own edge.
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        if (aCode < 0.5) {
          float under_ = ${f1(UNDER)} * (1.0 - smoothstep(rim_ + 0.008, rim_ + 0.03, place.y));
          vec4 off_ = projectionMatrix * vec4(mvPosition.xyz * (1.0 - under_ / min(mvPosition.z, -0.1)), 1.0);
          gl_Position.z = off_.z / off_.w * gl_Position.w;
        }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vCode; varying float vRow; centroid varying vec3 vRest; centroid varying vec3 vFace; uniform sampler2D shade; uniform sampler2D names; flat varying vec4 vMood; flat varying vec2 vGaze; centroid varying float vLip; centroid varying vec3 vComb;\n${WORN}${STITCH}${RAIN}${CUT}`)
      .replace('#include <map_fragment>', /* glsl */ `
        int row = int(vRow + 0.5);
        vec4 hat = who(row, 2), skin = who(row, 3), hair = who(row, 4), about = who(row, 5);
        float rough = 0.8, strandy = 0.0, fleshy = 0.0;
        vec3 worn;
        vec3 d = vRest - MIDDLE;
        if (vCode < 1.5) {
          // Twelve faces to a sheet; r is shade, g how far above the hairline, b the hairs of the head and, on the face, where a beard grows.
          vec3 mask = texture2D(shade, vMapUv).rgb;
          vec2 cell = (vec2(mod(skin.a, 4.0), floor(skin.a / 4.0)) + clamp(vMapUv, 0.004, 0.996)) / vec2(4.0, 3.0);
          // The eye turns in its lids: what is painted of it is moved, and it is white where that has left.
          vec2 look_ = vGaze * vec2(0.0042, 0.0026);
          if (vCode > 0.5) cell -= look_ * vec2(${TURNS[0]}, ${TURNS[1]}) / vec2(4.0, 3.0);
          worn = textureGrad(map, cell, dFdx(vMapUv) / vec2(4.0, 3.0), dFdy(vMapUv) / vec2(4.0, 3.0)).rgb;
          if (vCode > 0.5) worn = mix(worn, vec3(0.42, 0.36, 0.33), smoothstep(0.006, 0.0068, length(vec2(abs(d.x) - 0.0312, vRest.y - EYES) - vec2(look_.x * sign(d.x), look_.y))));
          rough = vCode > 0.5 ? 0.12 : 0.52 - 0.1 * (1.0 - smoothstep(0.0, 0.03, abs(d.x))) * step(0.0, d.z);
          float above = (mask.g - 0.5) * 0.05, comb = mask.b;
          float round_ = atan(abs(d.x), d.z);
          // Where a beard may grow, before the parting shifts the line of the hair.
          float chin = above < -0.012 ? comb : 0.0;
          float part = fract(float(row) * 0.618) * 2.0 - 1.0;
          above -= 0.013 * max(0.0, clamp(d.x / 0.04, -1.0, 1.0) * part) * step(0.0, d.z) * step(-0.012, above);
          // A hairline is no edge: it comes down on to the brow a hair at a time, for the best part of a centimetre, and thins out at the temples and the nape.
          vec2 lock = vec2(round_ * 62.0 + d.x * 90.0, d.y * 26.0 + abs(d.x) * 40.0);
          float fine = 1.0 - smoothstep(0.5, 1.4, max(fwidth(lock.x), fwidth(lock.y)));
          float strand = mix(0.5, speck(lock) * 0.5 + 0.5 * speck(lock * 2.1 + 7.0), fine);
          float brow_ = step(0.0, d.z) * (1.0 - smoothstep(0.5, 1.1, round_));
          above += (0.0085 + 0.007 * (speck(vec2(round_ * 5.0 * sign(d.x) + float(row) * 3.7, 0.5)) - 0.5)) * brow_ * step(-0.03, above) * (1.0 - hair.a);
          float grown = smoothstep(-0.0075, 0.007, above + (comb - 0.5) * 0.010 + (strand - 0.5) * 0.013) * (1.0 - hair.a * 0.9 * (1.0 - smoothstep(0.7, 1.35, round_)) * (0.55 + 0.45 * comb));
          // Down the neck it is shorn, and in the shade of what hangs over it.
          float nape = smoothstep(1.5, 2.1, round_), low_ = 1.0 - smoothstep(0.0, 0.019, above);
          grown *= 1.0 - 0.55 * nape * low_ * (0.6 + 0.8 * strand);
          float lip = smoothstep(LIPS + 0.001, LIPS + 0.006, vRest.y) * (1.0 - smoothstep(0.026, 0.036, abs(d.x)));
          float fuzz = speck(vRest.xy * 900.0) * 0.5 + 0.5 * speck(vRest.zy * 700.0);
          float beard = clamp(chin * max(about.r, about.g * lip) * (0.7 + 0.6 * fuzz), 0.0, 1.0);
          worn = mix(worn, hair.rgb * (0.45 + 0.9 * fuzz), beard * 0.92);
          // No head is all of one tone, and light lies along the crown in a band.
          float deep = 1.0 - 0.42 * nape * (1.0 - smoothstep(-0.075, 0.03, d.y)) - 0.25 * exp(-dot(d.xz - vec2(0.012, -0.045), d.xz - vec2(0.012, -0.045)) / 0.00012) * step(0.05, d.y);
          worn = mix(worn, hair.rgb * deep * (0.22 + 1.6 * comb) * (0.62 + 0.76 * speck(vec2(round_ * 7.0 * sign(d.x) + float(row), d.y * 24.0))), grown);
          strandy = grown * (0.35 + comb); fleshy = 1.0 - max(grown, vCode);
          // The brows are painted dark, and take after the hair.
          float brow = smoothstep(EYES + 0.007, EYES + 0.012, vRest.y) * (1.0 - smoothstep(EYES + 0.03, EYES + 0.036, vRest.y)) * (1.0 - smoothstep(0.052, 0.06, abs(d.x))) * step(0.0, d.z);
          brow *= 1.0 - smoothstep(0.3, 0.75, dot(worn, vec3(0.3, 0.6, 0.1)) / dot(skin.rgb, vec3(0.3, 0.6, 0.1)));
          worn = mix(worn, hair.rgb * 0.8 + skin.rgb * 0.06, brow * (0.42 + 0.33 * speck(vec2(vRest.x * 1300.0 + vRest.y * 700.0, vRest.y * 260.0))));
          // Blood near the skin at the ears and the end of the nose, more of it in some than in others.
          float flush_ = max(smoothstep(0.066, 0.078, abs(d.x)) * step(EYES - 0.06, vRest.y) * step(vRest.y, EYES + 0.045), (1.0 - smoothstep(0.012, 0.024, abs(d.x))) * smoothstep(EYES - 0.056, EYES - 0.046, vRest.y) * (1.0 - smoothstep(EYES - 0.03, EYES - 0.014, vRest.y)) * smoothstep(0.08, 0.1, d.z));
          float cheeks_ = exp(-(abs(d.x) - 0.043) * (abs(d.x) - 0.043) / 0.0005 - (vRest.y - EYES + 0.032) * (vRest.y - EYES + 0.032) / 0.0006) * step(0.0, d.z);
          float fair_ = smoothstep(0.12, 0.4, dot(skin.rgb, vec3(0.3, 0.6, 0.1)));
          if (vCode < 0.5) worn *= mix(vec3(1.0), vec3(1.1, 0.8, 0.75), max(flush_, 0.75 * cheeks_ * fair_) * (1.0 - grown) * (0.4 + 0.3 * fair_ + (0.6 - 0.3 * fair_) * fract(float(row) * 0.37)));
          rough = mix(rough, 0.7, max(grown, beard));
          // Light that gets into skin comes out redder, so shade there is never grey.
          worn *= pow(vec3(0.12 + 0.88 * mask.r), mix(vec3(0.75, 1.05, 1.15), vec3(1.0), max(grown, vCode)));
          if (vCode < 0.5) {
            worn *= 0.5 + 0.5 * smoothstep(NECK.y - 0.088, NECK.y - 0.045, vRest.y);
            // Lower than the collar goes behind there is no skin to be seen, however he bends, but the lining.
            vec4 suit_ = who(row, 0), trim_ = who(row, 1); int cut_ = CUTS[int(clamp(suit_.a, 0.0, 8.0) + 0.5)];
            worn = mix(worn, (trim_.a > 0.5 || cut_ == 1 || cut_ == 3 ? trim_.rgb : suit_.rgb) * 0.4, (1.0 - smoothstep(NECK.y - 0.041, NECK.y - 0.035, vRest.y)) * smoothstep(0.0, 0.015, NECK.z - 0.012 - vRest.z));
            // Between the lips of an open mouth it is dark, but for the edge of the upper teeth.
            float laugh_ = smoothstep(0.5, 1.0, vMood.x) * smoothstep(0.1, 0.35, vMood.y);
            float y_ = vRest.y - LIPS - 0.04 * abs(d.x), within = (1.0 - smoothstep(0.017 + 0.006 * laugh_, 0.022 + 0.006 * laugh_, abs(d.x))) * step(0.0, d.z);
            float gap_ = smoothstep(0.08, 0.3, vMood.y) * within * smoothstep(-0.0009, -0.0004, y_) * (1.0 - smoothstep(0.0, 0.0005, y_));
            // And so is what lies behind the lips, once they are apart.
            gap_ = max(gap_, smoothstep(0.03, 0.15, vMood.y) * (1.0 - smoothstep(0.014 + 0.006 * laugh_, 0.021 + 0.006 * laugh_, abs(d.x))) * step(0.0, d.z) * (1.0 - smoothstep(0.0008, 0.0022, d.z - 0.1052 + 8.0 * d.x * d.x)) * smoothstep(-0.0042, -0.003, y_) * (1.0 - smoothstep(0.0, 0.0012, y_)));
// The upper teeth, darker towards the corners and under the lip, then the dark, and the tongue lying below it.
            float side_ = abs(d.x) / (0.0145 + 0.0085 * laugh_), teeth = smoothstep(0.1, 0.3, vMood.y) * smoothstep(-0.0052 - 0.0022 * laugh_, -0.0034 - 0.0022 * laugh_, vLip) * (1.0 - smoothstep(0.7, 1.0, side_));
            vec3 throat = mix(vec3(0.03, 0.009, 0.008), vec3(0.17, 0.05, 0.045), (1.0 - smoothstep(-0.0085, -0.0055, vLip)) * (1.0 - smoothstep(0.45, 0.85, side_)));
            // Too small to be seen into, it is a red mouth and not a black one: a dark line that size runs together with the lips.
            float wee_ = smoothstep(0.0007, 0.0024, fwidth(vRest.y));
            throat = mix(throat, skin.rgb * vec3(0.5, 0.2, 0.18), wee_);
            worn = mix(worn, skin.rgb * vec3(0.8, 0.42, 0.39), (0.25 + 0.5 * wee_) * smoothstep(0.05, 0.25, vMood.y) * (1.0 - smoothstep(0.017, 0.025, abs(d.x))) * (1.0 - smoothstep(0.004, 0.009, abs(y_ + 0.001))) * step(0.0, d.z));
            worn = mix(worn, mix(throat, mix(vec3(0.36, 0.31, 0.25), vec3(0.62, 0.58, 0.5), laugh_) * (1.0 - (0.65 - 0.3 * laugh_) * side_ * side_) * (0.6 + 0.4 * (1.0 - smoothstep(-0.0016, -0.0002, vLip))), teeth), gap_);
            rough = mix(rough, 0.75, gap_);
            // Skin gathers beside a smile, and between brows that are drawn together.
            float line_ = line(length(vec2(abs(d.x) - 0.004, y_ + 0.008) * vec2(1.0, 0.85)) - 0.036, 0.0016) * smoothstep(-0.006, 0.01, y_) * (1.0 - smoothstep(0.024, 0.034, y_)) * step(0.0, d.z);
            worn *= 1.0 - (0.16 + 0.24 * smoothstep(0.5, 1.0, vMood.x)) * vMood.x * line_ - 0.35 * vMood.z * line(abs(d.x) - 0.005, 0.0007) * smoothstep(0.006, 0.012, vRest.y - EYES) * (1.0 - smoothstep(0.022, 0.03, vRest.y - EYES));
            // There is nothing behind the teeth, and what is seen of a head from within is as dark as a throat.
            if (!gl_FrontFacing) worn = mix(vec3(0.02, 0.007, 0.006), skin.rgb * vec3(0.4, 0.15, 0.13), wee_);
          } else if (vMood.w > 0.45) worn = skin.rgb * 0.62;
          else {
            // An eye is in the shade of its lid, is not white, and has a light in it.
            worn *= vec3(0.8, 0.77, 0.74) * (1.0 - 0.42 * smoothstep(EYES + 0.0005, EYES + 0.0055, vRest.y));
            worn += 0.75 * (1.0 - smoothstep(0.0007, 0.0013, length(vec2(abs(d.x) - 0.0312 - 0.0016 * sign(d.x), vRest.y - EYES - 0.0018))));
          }
        }
        else if (vCode < 3.5) {
          // Six panels sewn together, a button on top and a badge in front.
          float a = atan(d.x, d.z);
          worn = hat.rgb * (1.0 - 0.35 * line(fract(a / 1.0472 + 0.5) - 0.5, 0.008) * step(vCode, 2.5));
          vec2 at = vec2(FLIP * d.x / 0.085 + 0.5, (d.y - 0.088) / 0.026 + 0.5);
          float team = who(row, 0).a;
          float ink = team > 0.5 && vCode < 2.5 && d.z > 0.0 && abs(at.x - 0.5) < 0.5 && abs(at.y - 0.5) < 0.5 ? texture2D(names, vec2(at.x, (team - at.y) / float(textureSize(names, 0).y / 64))).r : 0.0;
          worn = mix(worn, dot(hat.rgb, vec3(0.3, 0.6, 0.1)) > 0.22 ? vec3(0.02, 0.022, 0.03) : vec3(0.72), ink);
          worn *= 0.55 + 0.45 * smoothstep(0.0, 0.3, dot(vFace, vec3(0.0, 1.0, 0.0)) + 0.6);
          rough = 0.88;
        }
        else if (vCode < 4.5) { worn = who(row, 6).rgb; rough = 0.36; }
        else if (vCode < 6.5) { worn = vec3(0.018); rough = 0.5; }
        else if (vCode < 7.5) { worn = hat.rgb * (0.85 + 0.15 * step(0.5, fract(vRest.y * 220.0))); rough = 0.92; }
        else if (vCode < 8.5) { worn = vec3(0.012, 0.011, 0.012); rough = 0.06; }
        else if (vCode < 9.5) { worn = vec3(0.03); rough = 0.35; }
        else {
          // A lock of hair or a tail of it, every strand of which ends where it likes; and what the tail is tied with.
          bool tail_ = vCode < 10.5;
          float n_ = tail_ ? 0.0 : floor(vMapUv.x * 128.0), a_ = tail_ ? atan(d.x, -d.z + 0.02) * 2.2 : fract(vMapUv.x * 128.0), t_ = vMapUv.y, own_ = n_ * 3.7 + float(row);
          float strand = 0.55 * speck(vec2(a_ * 9.0 + own_, t_ * 1.6)) + 0.45 * speck(vec2(a_ * 23.0 + own_ * 1.7, t_ * 2.4));
          float ends_ = (tail_ ? 0.6 : 0.36) + (tail_ ? 0.45 : 0.66) * speck(vec2(a_ * (tail_ ? 4.0 : 8.0) + own_ * 2.3, 0.5));
          float cover = clamp((ends_ - t_) / (fwidth(t_) + 0.02) + 0.5, 0.0, 1.0);
          // It grows out of what it lies on, without an edge there or down its sides.
          if (!tail_) cover = min(cover, smoothstep(0.0, 0.22, t_ + 0.24 * (strand - 0.6)) * smoothstep(0.0, 0.16, 0.5 - abs(a_ - 0.5) - 0.1 * strand));
          if (cover < 0.3) discard;
          diffuseColor.a = cover;
          worn = hair.rgb * (0.3 + 1.35 * strand) * (tail_ ? 1.1 : 0.85 + 0.35 * t_);
          if (tail_) worn = mix(worn, mix(vec3(0.02), hat.rgb, 0.5 * mod(float(row), 2.0)), step(t_, 0.17) * step(0.06, t_));
          rough = 0.7; strandy = 0.35 + strand;
        }
        diffuseColor.rgb = worn;
        #if WET || FOAM
          float wet_ = drenched(normalize(vNormal), vRest, who(row, 9).r, who(row, 10));
          bool cloth_ = vCode > 1.5 && vCode < 3.5 || vCode > 6.5 && vCode < 7.5;
          diffuseColor.rgb *= 1.0 - (cloth_ ? 0.42 : vCode < 1.5 ? 0.1 : 0.0) * wet_;
          rough = mix(rough, cloth_ ? 0.42 : 0.24, wet_);
          #if FOAM
            float froth_ = froth(normalize(vNormal), vRest, who(row, 10)) * (vCode < 1.5 ? 0.7 : 1.0);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.61, 0.56), froth_);
          #endif
        #endif`)
      .replace('#include <normal_fragment_maps>', 'if (vCode < 0.5) {\n#include <normal_fragment_maps>\n} else if (vCode > 9.5) normal *= faceDirection;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <emissivemap_fragment>', `${LAMPS}\ntotalEmissiveRadiance *= ${WARM};`)
      .replace('#include <lights_fragment_end>', small ? ROOF : FLESH + ROOF);
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = bend;
  const group = new THREE.Group();
  /** The corners are the figure's own and on the card once, however many troupes there are; only who is drawn is a troupe's. */
  const layer = (source: THREE.BufferGeometry, m: THREE.Material, index = source.index!): { m: THREE.Mesh; g: THREE.InstancedBufferGeometry; rows: THREE.InstancedBufferAttribute; n: number } => {
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(index);
    for (const k in source.attributes) g.setAttribute(k, source.attributes[k]);
    const rows = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    rows.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aRow', rows);
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { m: mesh, g, rows, n: 0 };
  };
  const [overalls, shirts, afar] = [cloth(f.mask, f.normal, 0), cloth(f.staff, f.staffN, 0, true), cloth(f.mask, f.normal, 1)];
  const layers = {
    suit: layer(f.near, overalls), shirt: layer(f.shirt, shirts), head: layer(f.head, heads), far: layer(f.far, afar),
    suitMid: layer(f.near, overalls, f.mid.near), shirtMid: layer(f.shirt, shirts, f.mid.shirt), headMid: layer(f.head, heads, f.mid.head),
    wee: layer(f.far, afar, f.wee)
  };
  const all = Object.values(layers);
  /** In full, and with fewer triangles. */
  const [whole, middling] = [{ suit: layers.suit, shirt: layers.shirt, head: layers.head }, { suit: layers.suitMid, shirt: layers.shirtMid, head: layers.headMid }];
  // One shape is enough of a shadow for all of them.
  const throws = small ? layers.wee : layers.far;
  throws.m.castShadow = shadows;
  throws.m.customDepthMaterial = depth;
  /** Of that shape: how many of the first of them the shadow map can reach, and whether any is there to be seen and not only for its shadow. */
  let [lit, seen] = [0, false];
  throws.m.onBeforeShadow = () => void (throws.g.instanceCount = lit);
  throws.m.onBeforeRender = () => void (throws.g.instanceCount = seen ? throws.n : 0);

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
        // A hair nearer to the eye along its own line of sight, or a lane that falls away sideways cuts it off.
        p.xyz *= 0.994;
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
    const o = k * 8;
    feet[o] = x;
    feet[o + 1] = y;
    feet[o + 2] = z;
    feet[o + 3] = a;
    feet[o + 4] = long;
    feet[o + 5] = wide;
    feet[o + 6] = dark;
    feet[o + 7] = high;
  };
  const feet = new Float32Array(count * 3 * 8);
  /** What has been set down since the last picture, as many as there are of those, and how many patches there are in all. */
  const extra = new Float32Array(EXTRA * 8);
  let [set_, laid] = [0, 0];
  const put = (from: Float32Array, o: number): void => {
    for (let q = 0; q < 4; q++) {
      spot.array[laid * 4 + q] = from[o + q];
      size.array[laid * 4 + q] = from[o + 4 + q];
    }
    laid++;
  };
  /** Posed since the bones were last sent. */
  let moved = true;

  const V = (): THREE.Vector3 => new THREE.Vector3();
  const v = { f: V(), l: V(), up: V(), H: V(), W: V(), N: V(), T: V(), a: V(), b: V(), c: V(), d: V(), e: V(), h: V(), n: V(), o: V(), side: V(), p: V(), q: V(), g: V(), c2: V(), o2: V() };
  const M = new THREE.Matrix4();
  const S3 = V();
  const chest = new THREE.Matrix4();
  const unchest = new THREE.Matrix4();
  const forth = V();
  const aloft = V();
  const hand = new THREE.Matrix4();
  const skull = new THREE.Matrix4();
  const parts = NAMES.map(n => L[n]);
  const [HIPS, CHEST, SKULL, FIST] = [0, 1, 2, 11];
  /** The bones of each side by number. */
  const SIDES = (['L', 'R'] as const).map((s, n) => {
    const at = (bone: string): number => NAMES.indexOf(`${bone}.${s}` as Name);
    return { n, thigh: at('thigh'), shin: at('shin'), foot: at('foot'), upper: at('upper'), fore: at('fore'), hand: at('hand'), grip: at('grip') };
  });
  /** Lays a bone from a to b. `thick` and `long` are this person's build beside the figure as modelled. */
  const set = (i: number, n: number, a: THREE.Vector3, b: THREE.Vector3, front: THREE.Vector3, thick: number, long: number): THREE.Matrix4 => {
    frame(M, a, b, front).scale(S3.set(thick, long, thick)).multiply(parts[n].back);
    const e = M.elements;
    const k = (i * WIDE + n * 3) * 4;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) store[k + r * 4 + c] = e[c * 4 + r];
    return M;
  };
  /** The joint between a and b, bent towards `way`; b is pulled in if it is out of reach. */
  const bendAt = (out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, one: number, two: number, way: THREE.Vector3): void => {
    v.n.subVectors(b, a);
    const far = Math.sqrt(v.n.x * v.n.x + v.n.y * v.n.y + v.n.z * v.n.z) || 1e-3;
    const len = clamp(far, Math.abs(one - two) + 0.02, (one + two) * 0.9994);
    v.n.divideScalar(far);
    if (far > len) b.copy(a).addScaledVector(v.n, len);
    const along = (one * one - two * two + len * len) / (2 * len);
    unit(across(v.o.copy(way), v.n));
    out.copy(a).addScaledVector(v.n, along).addScaledVector(v.o, Math.sqrt(Math.max(0, one * one - along * along)));
  };
  /** Up along a back that is tipped forward by so much, and to one side. */
  const upright = (tip: number, side: number): THREE.Vector3 => unit(v.T.copy(v.f).multiplyScalar(Math.sin(tip)).setY(Math.cos(tip)).addScaledVector(v.l, side));
  /** The part of p square to the bone from a to b, or `other` where that is nothing. */
  const square = (out: THREE.Vector3, p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, other: THREE.Vector3): THREE.Vector3 => {
    unit(v.n.subVectors(b, a));
    across(out.copy(p), v.n);
    return out.x * out.x + out.y * out.y + out.z * out.z < 0.0004 ? out.copy(other) : unit(out);
  };
  const half = Math.abs(L['thigh.L'].from.x);
  /** How far one hip goes up and the other down when all the weight is on one leg. */
  const HANG = 0.0105;
  const ankle = L['foot.L'].from.y;
  const ease = (a: number, b: number, x: number): number => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  /** How far the arm from the elbow at `v.d` to the wrist at `v.b` is out of the chest, there and along the forearm; less than nought is inside. It is asked for over and over, so nothing is handed over or back but in here: a number that a function is given or gives is one for the collector whenever the two were not compiled as one. */
  const room = new Float64Array(1);
  const clears = (): void => {
    const e = unchest.elements;
    let least = 9;
    for (let k = 0; k < 3; k++) {
      const t = k * 0.3;
      const x = v.d.x + (v.b.x - v.d.x) * t;
      const y = v.d.y + (v.b.y - v.d.y) * t;
      const z = v.d.z + (v.b.z - v.d.z) * t;
      const side = (e[0] * x + e[4] * y + e[8] * z + e[12]) / RIBS.wide;
      const deep = (e[2] * x + e[6] * y + e[10] * z + e[14] - RIBS.ahead) / RIBS.deep;
      // An arm that hangs beside the ribs is thinner than one that lies across them, and below the belt there are none, nor above the shoulders.
      const up = e[1] * x + e[5] * y + e[9] * z + e[13];
      const below = Math.min(1, Math.max(0, (1.02 - up) / 0.12, (up - parts[SIDES[0].upper].from.y) / 0.12));
      least = Math.min(least, Math.sqrt(side * side + deep * deep) - 1 + below * below * (3 - 2 * below));
    }
    room[0] = least;
  };
  /** The arm that is being laid, for the two below: which side, what it is about and how far it has got with it, how long its bones are, and what the other hand has. */
  const limb = { n: 0, q: 1, kind: 0, got: 0, one: 0, two: 0, other: null as P3 | null, faces: null as P3 | null, ear: false, flat: false, under: false, rest: false, want: false, leaves: false, size: 0.9, held: 0, its: null as Row['arms'][number] | null };
  const [mid, here, past] = [V(), V(), V()];
  /** Of the body's axes: ahead, up and to the left. And back. */
  const inBody = (out: THREE.Vector3, x: number, y: number, z: number): THREE.Vector3 => out.set(x * F.x + z * F.z, y, x * S.x + z * S.z);
  const outOfBody = (out: THREE.Vector3, q: THREE.Vector3): THREE.Vector3 => out.set(F.x * q.x + S.x * q.z, q.y, F.z * q.x + S.z * q.z);
  const [line, side_, pole] = [V(), V(), V()];
  /** The elbow is not where it is wanted at once: it comes round from where it was, about the line from the shoulder to the wrist. */
  const carries = (): void => {
    const its = limb.its!;
    if (now.fresh) return;
    unit(line.subVectors(v.b, v.a));
    // The way it was out from the line, as near as the line now lets it be: a wrist that goes about close to the shoulder does not take the elbow round with it.
    unit(across(outOfBody(side_, its.elbow), line));
    here.subVectors(v.d, v.a);
    const along = here.dot(line);
    here.addScaledVector(line, -along);
    const round_ = Math.atan2(past.crossVectors(side_, here).dot(line), side_.dot(here));
    // Where the arm points straight along the way the elbow would go, that way is no way at all, and it stays as it was.
    const sure = ease(0.05, 0.35, across(pole.copy(v.c), line).length() / (v.c.length() || 1));
    const most = SWIVEL * now.dt * sure;
    if (Math.abs(round_) <= most) return;
    const far = here.length();
    const by = Math.sign(round_) * most;
    side_.applyAxisAngle(line, by);
    v.d.copy(v.a).addScaledVector(line, along).addScaledVector(side_, far);
    // An elbow left in the ribs on its way makes haste out of them.
    clears();
    if (room[0] < -0.05) v.d.copy(v.a).addScaledVector(line, along).addScaledVector(side_.applyAxisAngle(line, Math.sign(round_) * Math.min(Math.abs(round_) - most, most * 0.75)), far);
  };
  /** Puts the elbow where it belongs for the wrist: down and back, but out in front of a hand that is held up, and never in the ribs. */
  const seeks = (): void => {
    const { kind, q, one, two } = limb;
    const high = kind && kind < 3 ? ease(-0.12, 0.08, v.b.y - v.a.y) : 0;
    v.c.copy(v.f).multiplyScalar(kind === 3 ? 0.1 : -0.55 + 1.1 * high).addScaledVector(v.l, (kind ? 0.36 - 0.06 * high : 0.1) * q).setY(-0.75);
    bendAt(v.d, v.a, v.b, one, two, v.c);
    clears();
    if (room[0] >= 0) return;
    // Round the line from the shoulder to the wrist, outwards, until it is clear. That is a circle: `mid` is its middle, and `here` and `past` are
    // where on it the elbow is now and a quarter further on.
    here.subVectors(v.d, v.a);
    mid.copy(v.n).multiplyScalar(here.dot(v.n));
    here.sub(mid);
    mid.add(v.a);
    past.crossVectors(v.n, here);
    const step = past.dot(v.l) * q < 0 ? -0.16 : 0.16;
    for (let k = 1, last = false; k <= 12; k++) {
      const had = room[0];
      let by = k;
      for (;;) {
        const c = Math.cos(by * step);
        const s = Math.sin(by * step);
        v.d.x = mid.x + here.x * c + past.x * s;
        v.d.y = mid.y + here.y * c + past.y * s;
        v.d.z = mid.z + here.z * c + past.z * s;
        if (last) return;
        clears();
        last = room[0] >= 0 || room[0] < had - 1e-4;
        if (!last) break;
        by -= room[0] >= 0 ? room[0] / (room[0] - had) : 1;
      }
    }
  };
  const bends = (): void => {
    seeks();
    carries();
  };
  /** Which way the hand goes on from the wrist (`v.q`), and which way its thumb is (`v.o`). */
  const turns = (): void => {
    const { n, q, kind, got, other, faces, ear, flat, under } = limb;
    v.e.subVectors(v.a, v.d);
    square(v.h, v.e, v.d, v.b, v.f);
    unit(v.p.subVectors(v.b, v.d));
    v.q.copy(v.p);
    if (kind === 3) {
      v.q.fromArray(FOLD[n][1]).transformDirection(chest);
      v.o.copy(aloft);
    } else if (kind) {
      // As far as a wrist will towards what it is on, with the palms of a pair facing one another.
      unit(v.o.subVectors(v.g, v.b));
      if (ear) unit(v.q.lerp(v.o, 0.92 * got));
      else if (v.o.dot(v.p) > -0.2) unit(v.q.addScaledVector(v.o, 0.45 * got));
      v.c.set(0, 0, 0);
      if (other && !ear) v.c.fromArray(other).sub(v.g);
      if (faces && !ear) v.c.fromArray(faces).multiplyScalar(0.5);
      const apart = v.c.length();
      // On a table the hand lies flat, whatever the arm does.
      if (flat || under) unit(v.q.setY(v.q.y * (1 - 0.8 * got)));
      if (faces && !ear) {
        // And along what the palm is on, as far as a wrist gives.
        v.c2.fromArray(faces);
        unit(v.q.addScaledVector(v.c2, -got * clamp(v.q.dot(v.c2), -0.4, 0.4)));
      }
      if (flat) v.c.set(-q * v.q.z, 0, q * v.q.x);
      else if (under) v.c.set(q * v.q.z, 0, -q * v.q.x);
      else if (apart > 0.08 && apart < 0.8) v.c.multiplyScalar(q / apart).cross(v.q);
      else v.c.set(0, 1, 0).addScaledVector(v.l, -0.5 * q).addScaledVector(v.f, v.q.y > 0.6 ? -1 : 0);
      square(v.o, v.c, v.b, v.c2.copy(v.b).add(v.q), v.h);
      v.o.multiplyScalar(0.85).addScaledVector(v.h, 0.15);
    } else {
      // A hand that hangs is not a paddle on the end of its arm: it falls in a little at the wrist.
      unit(v.q.addScaledVector(v.f, 0.16).addScaledVector(v.l, -0.08 * q));
      v.o.copy(v.f).addScaledVector(v.l, -0.35 * q).addScaledVector(v.h, 0.2);
    }
  };
  /** How far a wrist gives, to the side and back. */
  const GIVES = 0.95;
  /** The hand as what it has hold of wants it (`its.lies`): round a handle, whatever way the arm comes to that; or under something, with the palm up against it. */
  const clasps = (): void => {
    const { q, held, its } = limb;
    if (!its || held < 0.002) return;
    const { way, about, cups } = its.lies;
    // What stays as it is while the hand gives way to the arm, turning about it: the handle, or the way the palm faces.
    unit(across(v.c.copy(v.p), about));
    unit(across(v.o2.copy(way), about));
    const a = Math.atan2(v.c2.crossVectors(v.c, v.o2).dot(about), v.c.dot(v.o2));
    if (v.c.lengthSq() > 0.01 && Math.abs(a) > GIVES) v.o2.applyAxisAngle(about, clamp(a, -GIVES, GIVES) - a);
    v.q.lerp(v.o2, held);
    unit(v.q);
    if (cups) v.c2.crossVectors(about, v.o2).multiplyScalar(q);
    else v.c2.copy(about);
    v.o.lerp(v.c2, held);
    unit(across(v.o, v.q));
  };
  /** Where that has the middle of the hand, and which way it goes on from there: `up` and `back` as `onGun` has them. */
  const onto = (g: NonNullable<Pose['gun']>, h: 0 | 1, q: number, lies: Row['arms'][number]['lies'], to: THREE.Vector3): void => {
    const c = Math.cos(g.turn);
    const s = Math.sin(g.turn);
    const k = Math.cos(g.tip);
    const m = Math.sin(g.tip);
    const [up, back] = GRASP[h];
    const nose = lies.nose.set(k * c, -m, k * s);
    lies.about.set(m * c, k, m * s);
    to.fromArray(g.at).addScaledVector(lies.about, up).addScaledVector(nose, -back);
    lies.cups = h === 1;
    if (h) lies.way.crossVectors(nose, lies.about).multiplyScalar(q);
    else {
      // The handle leans back from the motor.
      lies.about.multiplyScalar(0.984).addScaledVector(nose, 0.179);
      lies.way.copy(nose);
    }
  };
  /** Tells the card something else about somebody than where his bones are. */
  const tell = (i: number, place: number, value: number): void => void (store[(i * WIDE + BONES * 3) * 4 + place] = value);
  const [GRIPS, SMILE, OPEN, STRAIN, BLINK, ELBOWS, KNEES, HIP, RAISED, TURN, GAZE, SWAY] = [0, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 18];
  const turnTo = (from: number, to: number, by: number): number => from + round(from, to) * by;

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
    walks: boolean;
    /** Where each foot is, whether it is off the ground and how far through its step (0 to 1), where that was to end when last asked, and how high it is and how far up on its toes. */
    feet: { x: number; z: number; a: number; up: boolean; t: number; gx: number; gz: number; high: number; tip: number }[];
    /** How he is down, from when he went down: which knee is on the ground, or neither. */
    down: 0 | 1 | 2 | null;
    /** What his face does: smile, mouth, brows. And when he blinks next. */
    mood: [number, number, number];
    blink: number;
    roll: number;
    weight: number;
    /** What is drawn of the height and the lean he is asked for, of where he looks and which way he faces: none of it starts or stops at once. */
    hip: Glide;
    back: Glide;
    turned: Glide;
    nods: Glide;
    face: Glide;
    /** How far he is up on straight legs, 0 to 1, and how high that has his hips. */
    up: number;
    high: Glide;
    /** Over which shoulder he looks back, and how far his chest has come round after his head. */
    over: number;
    chest: number;
    /** What the hands are about, as the trunk feels it: how high, quickly and late, and the difference between them is the wind-up; how the chest turns with them; which is higher; and how far each reaches out. */
    soon: Glide;
    heft: Glide;
    wrung: Glide;
    lopsided: Glide;
    out: [number, number];
    /** How fast he went, and has been going of late, how far his hips are carried on past where he halts and how fast that goes, and how far he leans into it. */
    vx: number;
    vz: number;
    sx: number;
    sz: number;
    ox: number;
    oz: number;
    px: number;
    pz: number;
    push: number;
    list: number;
    /** How much further down he has to bend for his hands to reach what they are after, being taller than the figure. */
    stoop: number;
    grip: [number, number];
    /** How far each shoulder is drawn in and down, from 0 for an arm in the air to 1. */
    drawn: [number, number];
    /** How far it is lifted for a hand over the head, 0 to 1, and how far the arm is turned about itself. */
    hoist: [number, number];
    turn: [number, number];
    /**
     * What each hand is about (nothing, a hold, the headset) and how far it has got with it, from 0 to 1 in `long` seconds. In the body's own axes: what it
     * was after and where that has the wrist, how far the wrist is still from there and what it makes on that, and where it was drawn and how it went.
     */
    arms: { kind: number; idle: boolean; lap: THREE.Vector3; t: number; long: number; goal: THREE.Vector3; aim: THREE.Vector3; off: THREE.Vector3; on: THREE.Vector3; was: THREE.Vector3; went: THREE.Vector3; turned: THREE.Vector3; /** What it has hold of that has a right way round, and how much it goes by that. */ lies: { nose: THREE.Vector3; way: THREE.Vector3; about: THREE.Vector3; cups: boolean }; held: number;
      /** Which side of the line from shoulder to wrist the elbow was on; the way round from one thing to the next, how it began and how far it swings out. */
      elbow: THREE.Vector3; way: { at: number; long: number; turn: THREE.Vector3; spin: THREE.Vector3; far: number; from: number; on: number; out: number } }[];
    clock: number;
    tall: number;
    wide: number;
    woman: boolean;
    shirt: boolean;
    helmet: boolean;
    /** That helmet is his own, out of the car: larger than the crew's, and not to be hung over his boots. */
    borrowed: boolean;
    cocked: number;
    roofed: boolean;
    /** How he stands when he has nothing to do: on one leg with the other out, feet apart, a shoulder down and his head forward, or leaning back. */
    stands: 0 | 1 | 2 | 3;
    /** Where the eyes are in the head, 0 being straight ahead, where else they have wandered to, and when they next will. */
    eyes: [number, number, number, number, number];
    /** Which way hair that is tied back hangs. */
    tail: number;
  }
  const people: Row[] = Array.from({ length: count }, (_, i) => ({
    fresh: true, x: 0, z: 0, wx: 0, wz: 0, gait: (i * 0.381) % 1, going: 0, walks: false, feet: [0, 1].map(() => ({ x: 0, z: 0, a: 0, up: false, t: 1, gx: 0, gz: 0, high: 0, tip: 0 })), down: null, mood: [0, 0, 0], blink: (i * 1.37) % 4,
    roll: 0, weight: 0, hip: { at: 0.94, v: 0 }, back: { at: 0.1, v: 0 }, turned: { at: 0.1, v: 0 }, nods: { at: 0.1, v: 0 }, face: { at: 0.1, v: 0 }, up: 1, high: { at: 0.94, v: 0 }, over: 0, chest: 0, soon: { at: 0, v: 0 }, heft: { at: 0, v: 0 }, wrung: { at: 0, v: 0 }, lopsided: { at: 0, v: 0 }, out: [0, 0],
    vx: 0, vz: 0, sx: 0, sz: 0, ox: 0, oz: 0, px: 0, pz: 0, push: 0, list: 0, stoop: 0, grip: [0.5, 0.5], drawn: [1, 1], hoist: [0, 0], turn: [0, 0], arms: [0, 1].map(() => ({ kind: 0, idle: false, lap: V(), t: 1, long: 0.3, goal: V(), aim: V(), off: V(), on: V(), was: V(), went: V(), turned: V(), lies: { nose: V(), way: V(), about: V(), cups: false }, held: 0, elbow: V(), way: { at: 1, long: 1, turn: V(), spin: V(), far: 0, from: 0, on: 0, out: 0 } })), clock: (i * 7.13) % 40, tall: 1, wide: 1, woman: false, shirt: false, helmet: true, borrowed: false, cocked: 0, roofed: false, stands: (i % 4) as Row['stands'], eyes: [0, 0, 0, 0, 0], tail: 0
  }));
  /**
   * Takes a foot that is in the air on to where it is to come down by `t`, which may have moved since: it covers what is left of the way in what is
   * left of the time, no faster than a leg can throw it, and is down when it is there and not before.
   */
  const carry = (foot: Row['feet'][number], x: number, z: number, a: number, t: number, most: number): void => {
    const k0 = ease(0, 1, foot.t);
    const share = t >= 1 ? 1 : (ease(0, 1, t) - k0) / (1 - k0);
    const dx = x - foot.x;
    const dz = z - foot.z;
    const far = hypot(dx, dz);
    const by = far * share > most ? most / far : share;
    foot.x += dx * by;
    foot.z += dz * by;
    foot.a = turnTo(foot.a, a, Math.min(share, 0.3));
    foot.t = t;
    if (t >= 1 && far * (1 - by) < 0.004) foot.up = false;
  };
  /** Seconds between the last two pictures. */
  let beat = 1 / 60;
  let last = 0;
  /** Those drawn in full in the last picture (2) or nearly so (1), who are given up a little later than they are taken on. */
  const full = new Uint8Array(count);
  const seenBy = new THREE.Matrix4();
  const spotted = V();
  const drawn = new Uint8Array(count);
  const range = new Float32Array(count);
  const aside = new Float32Array(count);
  const order: number[] = [];
  /** By what they are put in order, whether the sun's shadow map gets to them, and which lot they are of. */
  const [first, reached, kinds] = [new Float32Array(count), new Uint8Array(count), new Uint8Array(count)];
  const nearer = (a: number, b: number): number => first[a] - first[b];

  /** The weight of somebody: what he is asked for comes about, but he cannot start, stop, sink, rise or turn in no time. */
  const settles = (r: Row, p: Pose, dt: number): void => {
    if (r.fresh || !dt) {
      if (!r.fresh) return;
      r.hip.at = p.hip;
      r.back.at = p.lean;
      r.face.at = p.a;
      r.hip.v = r.back.v = r.face.v = 0;
      r.vx = r.vz = r.sx = r.sz = r.ox = r.oz = r.px = r.pz = r.push = r.list = 0;
      return;
    }
    const rose = r.hip.v;
    glide(r.hip, p.hip, 1.7, 15, dt);
    glide(r.back, p.lean, 5, 60, dt);
    glide(r.face, r.face.at + round(r.face.at, p.a), 9.5, 130, dt);
    // No lists here, not even to name two things at once: until it has been compiled for good, each of them is left to the collector.
    const vx = (p.x - r.x) / dt;
    const vz = (p.z - r.z) / dt;
    // Whatever his feet do, his hips go on for a moment as they went, and come back over them.
    const RATE = 13;
    r.px += r.vx - vx;
    r.pz += r.vz - vz;
    const kx = r.px + RATE * r.ox;
    const kz = r.pz + RATE * r.oz;
    const less = Math.exp(-RATE * dt);
    r.ox = (r.ox + kx * dt) * less;
    r.oz = (r.oz + kz * dt) * less;
    r.px = (r.px - RATE * kx * dt) * less;
    r.pz = (r.pz - RATE * kz * dt) * less;
    const far = Math.sqrt(r.ox * r.ox + r.oz * r.oz);
    if (far > 0.1) {
      r.ox *= 0.1 / far;
      r.oz *= 0.1 / far;
    }
    r.vx = vx;
    r.vz = vz;
    // Into it as he sets off, against it as he pulls up; and chest first as he gets to his feet.
    const late = 1 - Math.exp(-dt * 7);
    r.sx += (vx - r.sx) * late;
    r.sz += (vz - r.sz) * late;
    const c = Math.cos(r.face.at);
    const s = Math.sin(r.face.at);
    const upright = clamp((r.hip.at - 0.45) / 0.35, 0.25, 1);
    const ahead = (vx - r.sx) * c + (vz - r.sz) * s;
    const aside = (vx - r.sx) * s - (vz - r.sz) * c;
    const soon_ = 1 - Math.exp(-dt * 13);
    r.push += (clamp(ahead * 0.085, -0.2, 0.17) * upright + clamp(((r.hip.v - rose) / dt) * 0.012, -0.04, 0.16) - r.push) * soon_;
    r.list += (clamp(aside * 0.06, -0.12, 0.12) * upright - r.list) * soon_;
  };
  /** What is known of whoever is being posed, for the parts it is done in: each a function of its own, or every number handed on becomes something for the collector. */
  const now = { dt: 0.016, fresh: true, run: 0.1, low: 0.1, lean: 0.1, idle: 0.1, gone: 0.1, pace: 0.1, on: 0.1, swing: 0.1, kneels: false, breath: 0.1, drop: 0.1, busy: 0, own: 0.1, chestTip: 0.1, pitch: 0.1, twist: 0.1, dip: 0.1, fore: 0.1, across: 0.1, cheers: 0, short: -1.1 };
  const [F, S] = [v.f, v.l];
  /** How much of the way something goes in this picture that makes up for it at such and such a rate. */
  const soon = (rate: number): number => (now.fresh ? 1 : 1 - Math.exp(-now.dt * rate));
  type Side = (typeof SIDES)[number];
  const feet_ = (i: number, p: Pose): void => {
    const r = people[i];
    const { tall, walks } = r;
    const { dt, low, gone, pace, on } = now;
    // ---- the feet: carried by the ground while they are on it, and moved one at a time when it is only a matter of standing elsewhere
    const kneels = now.kneels = r.hip.at < 0.66 && !p.sit && !walks && !p.feet;
    // On the one knee, on the other, or low on both feet: neighbours do not go down alike, and nobody changes his mind down there.
    if (!kneels) r.down = null;
    else r.down ??= DOWN[i % DOWN.length];
    const near_ = 0.03 * Math.sin(i * 2.4);
    const off_ = 0.02 * Math.sin(i * 4.1);
    const throws = Math.max(4.9 * dt, 2.7 * gone);
    for (const s of SIDES) {
      const n = s.n;
      const q = n ? -1 : 1;
      const foot = r.feet[n];
      if (p.feet) {
        foot.x = p.feet[n][0];
        foot.z = p.feet[n][2];
        foot.a = r.fresh ? r.face.at : turnTo(foot.a, r.face.at - q * 0.12, soon(9));
        foot.up = false;
        continue;
      }
      if (walks && !r.fresh) {
        const k = (r.gait + (n ? 0.5 : 0)) % 1;
        const reach = on * pace;
        const wide_ = half * 0.62 * q * tall;
        const to = k < on ? reach * (1 - (2 * k) / on) : reach + (1 - (k - on) / (1 - on)) * (1 - on) * 2 * pace;
        const x = p.x + r.wx * to + S.x * wide_;
        const z = p.z + r.wz * to + S.z * wide_;
        if (k >= on && !foot.up) {
          foot.up = true;
          foot.t = 0;
        }
        // In the air it goes to where it will be wanted, and turns on the way; down, it stays where it came down, whichever way he turns over it.
        if (foot.up) carry(foot, x, z, r.face.at - q * 0.08, k < on ? 1 : Math.max(foot.t, (k - on) / (1 - on)), throws);
        continue;
      }
      // How far ahead of the hips it belongs, and how far out.
      let ahead = low * 0.1 * q + 0.03 * q * (i % 2 ? 1 : -1);
      let out = half + 0.035 + low * 0.1 + (i % 3) * 0.012;
      if (p.sit) {
        ahead = 0.3;
        out = half + 0.05;
      } else if (kneels && r.down === 2) {
        ahead = n ? 0.1 + near_ : -0.08 - near_;
        out = 0.2 + off_;
      } else if (kneels) {
        ahead = n === r.down ? -0.42 + near_ : 0.26 + near_;
        out = n === r.down ? 0.13 : 0.175 + off_;
      }
      // Left to himself everybody stands in a way of his own.
      const rests = p.sit || kneels ? 0 : 1 - low;
      const free = r.stands === 0 && n === i % 2;
      if (rests) {
        ahead += rests * (free ? 0.1 : r.stands === 3 ? 0.03 : 0);
        out += rests * (free ? 0.05 : r.stands === 1 ? 0.06 : 0);
      }
      ahead *= tall;
      out = out * tall * q;
      const ix = p.x + F.x * ahead + S.x * out;
      const iz = p.z + F.z * ahead + S.z * out;
      const ia = r.face.at - q * (kneels ? (r.down === 2 ? 0.4 : n === r.down ? 0.05 : 0.14 + 0.05 * (i % 3)) : 0.17 + 0.05 * (i % 4) + rests * (free ? 0.32 : r.stands === 2 ? -0.1 : 0));
      if (r.fresh) Object.assign(foot, { x: ix, z: iz, a: ia, up: false, t: 1, high: 0, tip: 0 });
      const other = r.feet[1 - n];
      if (!foot.up && !other.up) {
        const off = hypot(ix - foot.x, iz - foot.z);
        const far = hypot(ix - other.x, iz - other.z);
        // The one that is further out goes first.
        if ((off > 0.085 || Math.abs(Math.atan2(Math.sin(ia - foot.a), Math.cos(ia - foot.a))) > 0.42) && (n === 1 || off >= far * 0.5)) {
          foot.up = true;
          foot.t = 0;
          foot.gx = ix;
          foot.gz = iz;
        }
      }
      if (foot.up) {
        // Wanted somewhere else by now, it has most of its step before it again.
        if (hypot(ix - foot.gx, iz - foot.gz) > 0.04 + 6 * dt) foot.t = Math.min(foot.t, 0.4);
        foot.gx = ix;
        foot.gz = iz;
        carry(foot, ix, iz, ia, Math.min(1, foot.t + dt / 0.27), throws);
      }
    }
  };
  /** Where the hands are asked to be, which is known before they have set off: so the trunk is under way first, and is still settling after they are there. */
  const winds_ = (i: number, p: Pose): void => {
    const r = people[i];
    const { tall } = r;
    const { dt, run, low, fresh } = now;
    // Not for hands that are at work on something, nor for whoever is climbing: they want their shoulders where they were.
    const free = p.gun || p.flat || p.up || p.fold || p.ear || p.rests || p.feet ? 0 : (1 - run) * (1 - low) * (p.sit ? 0.4 : 1);
    const shoulder = p.y + (r.hip.at + 0.5) * tall;
    let most = 0;
    let both = 0;
    let higher = 0;
    let turn = 0;
    for (let n = 0; n < 2; n++) {
      const h = n ? p.right : p.left;
      const q = n ? 1 : -1;
      let up = 0;
      let out = 0;
      if (h) {
        const over = h[1] - shoulder;
        up = free * ease(-0.1, 0.55, over);
        out = free * ease(-0.45, -0.15, over) * clamp(((h[0] - p.x) * F.x + (h[2] - p.z) * F.z - 0.22) / 0.35, -1, 1);
      }
      most = Math.max(most, up);
      both += 0.5 * up;
      higher += q * up;
      // A hand put out takes its shoulder forward, and one drawn up takes it back.
      turn += q * (WITH.turn * out - WITH.cock * up);
      r.out[n] += (out - r.out[n]) * soon(9);
    }
    // One arm is most of the way to two, as far as a back is concerned.
    const high = 0.4 * most + 0.6 * both;
    if (fresh) {
      r.soon.at = r.heft.at = high;
      r.wrung.at = turn;
      r.lopsided.at = higher;
      r.soon.v = r.heft.v = r.wrung.v = r.lopsided.v = 0;
    } else if (dt > 0) {
      sprung(r.soon, high, 17, 0.75, dt);
      sprung(r.heft, high, 6.5, 0.5, dt);
      sprung(r.wrung, turn, 10, 0.65, dt);
      sprung(r.lopsided, higher, 7, 0.7, dt);
    }
    const wind = r.soon.at - r.heft.at;
    now.pitch = WITH.bow * wind - WITH.back * r.heft.at;
    now.dip = clamp(WITH.dip * wind, 0, 0.07);
    now.twist = r.wrung.at;
    now.fore = WITH.fore * r.heft.at;
    now.across = WITH.across * r.lopsided.at;
  };
  const hips_ = (i: number, p: Pose): void => {
    const r = people[i];
    const { tall, wide } = r;
    const { dt, run, low, lean, idle, on } = now;
    // ---- hips: carried on one leg and then the other by somebody with nothing to do
    const sway = Math.sin(r.clock * 0.31 + i) + 0.6 * Math.sin(r.clock * 0.173 + i * 2.4);
    r.weight += ((r.stands ? clamp(sway * 2.2, -1, 1) : clamp((i % 2 ? 1 : -1) * 1.1 + 0.25 * sway, -1, 1)) * idle * (p.left && p.right ? 0.45 : 1) - r.weight) * soon(1.6);
    now.breath = Math.sin(r.clock * (1.5 + 0.2 * (i % 3)) + i) * (1 - run);
    const bob = 0.03 * run * Math.cos(4 * Math.PI * (r.gait - (on + 0.5) / 2));
    v.H.set(p.x, 0, p.z).addScaledVector(F, (p.sit ? 0 : -0.12 * low) - 0.1 * Math.sin(lean) * (1 - low)).addScaledVector(S, 0.05 * r.weight * tall);
    v.H.x += r.ox;
    v.H.z += r.oz;
    // Forward under what the arms hold up, and a touch across to get under the side that holds most.
    v.H.addScaledVector(F, now.fore * tall).addScaledVector(S, now.across * tall);
    // He gives a little at the knees as he pulls up.
    let hips = (Math.min(r.hip.at, 0.945) - run * 0.045 - 0.13 * Math.max(0, -r.push)) * tall;
    // Somebody who stands does so on a straight leg, wherever its foot is, and lets the other hip drop.
    const drop = now.drop = HANG * r.weight * tall;
    // He comes up on to it over a quarter of a second, however soon he is as good as up.
    const wants = p.sit || p.feet ? 0 : ease(0.74, 0.9, r.hip.at) * (1 - r.going);
    r.up = r.fresh ? wants : r.up + clamp(wants - r.up, -dt / 0.2, dt / 0.25);
    const stands = ease(0, 1, r.up);
    if (stands) {
      const long = (parts[SIDES[0].thigh].long + parts[SIDES[0].shin].long) * 0.9988 * tall;
      let high = 9;
      for (let n = 0; n < 2; n++) {
        const foot = r.feet[n];
        const leg = Math.sqrt(long ** 2 - Math.min(0.2, (v.H.x + S.x * half * (1 - 2 * n) * tall * wide - foot.x) ** 2 + (v.H.z + S.z * half * (1 - 2 * n) * tall * wide - foot.z) ** 2));
        high = Math.min(high, n ? leg + drop : leg - drop);
      }
      hips += (high + ankle * tall - hips) * stands;
    }
    // And nobody's hips are thrown up or dropped, whatever the sums say.
    if (r.fresh) [r.high.at, r.high.v] = [hips, 0];
    else glide(r.high, hips, 1.5, 24, dt);
    v.H.y = p.y + r.high.at + bob * tall - 0.16 * r.stoop * tall - now.dip * tall;
    upright(lean * 0.45 + 0.3 * now.pitch, (-HANG / half) * r.weight);
    v.W.copy(v.H).addScaledVector(v.T, L.hips.long * tall);
  };
  const looks_ = (i: number, p: Pose): void => {
    const r = people[i];
    const { tall } = r;
    const { dt, low, lean, idle, breath } = now;
    // ---- what is looked at: the eyes would be there first, then the head, and the chest a little
    let yaw = 0.16 * idle * Math.sin(r.clock * 0.23 + i * 1.7) * Math.sin(r.clock * 0.61 + i);
    const busy = now.busy = p.fold ? 0 : Number(Boolean(p.left)) + Number(Boolean(p.right));
    // How much of a carriage of his own there is to see.
    const own = now.own = idle * (busy ? 0.35 : 1);
    const chestTip = now.chestTip = lean * 1.1 + 0.012 * breath + own * (r.stands === 2 ? 0.07 : r.stands === 3 ? -0.07 : 0);
    let nod = lean * 0.55 + low * 0.1 + 0.03 + own * (r.stands === 2 ? 0.05 : 0);
    if (p.look) {
      v.b.fromArray(p.look).sub(v.W).addScaledVector(F, -0.05);
      const flat = hypot(v.b.x, v.b.z);
      const free = r.shirt || busy < 2 ? 1.35 : 1.1;
      // Behind him is out of the question, and he settles for as far as it goes.
      // As it passes behind him he goes on looking over the same shoulder until it is well round on the other side, or his head would swing right across.
      yaw = Math.atan2(v.b.dot(S), v.b.dot(F));
      if (r.over * yaw < 0 && Math.abs(yaw) > Math.PI - 0.5) yaw = r.over * Math.PI;
      r.over = Math.abs(yaw) > 1.2 ? Math.sign(yaw) : 0;
      yaw = clamp(yaw, -free, free);
      nod = clamp(-Math.atan2(v.b.y - 0.55 * tall, Math.max(0.3, flat)), chestTip - 0.75, chestTip + 0.6);
    }
    // A big helmet on a thin neck tips no further than this, or it hangs off him like a ball on a stick: a stoop is the chest's to do.
    if (r.borrowed) nod = Math.min(nod, TIPS);
    r.cocked += ((p.cock ?? 0) - r.cocked) * soon(11);
    // The eyes are there first, and wander a little on what they look at; the head comes after them.
    const e = r.eyes;
    if ((e[4] -= dt) < 0) {
      e[2] = 0.5 * Math.sin(r.clock * 5.1 + i) * (p.look ? 0.35 : 1);
      e[3] = 0.35 * Math.sin(r.clock * 7.7 + i * 2) * (p.look ? 0.35 : 1);
      e[4] = 0.35 + 1.5 * Math.abs(Math.sin(r.clock * 3.3 + i));
    }
    const darts = soon(26);
    e[0] += (clamp((yaw - r.turned.at) * 2.6 + e[2], -1, 1) - e[0]) * darts;
    e[1] += (clamp((r.nods.at - nod) * 2.6 + e[3], -1, 1) - e[1]) * darts;
    tell(i, GAZE, e[0]);
    tell(i, GAZE + 1, e[1]);
    if (now.fresh) {
      [r.turned.at, r.turned.v, r.nods.at, r.nods.v] = [yaw, 0, nod, 0];
      r.chest = yaw;
    } else {
      glide(r.turned, yaw, p.look ? 6.6 : 1.6, p.look ? 75 : 8, dt);
      glide(r.nods, nod, 5, 50, dt);
      // The shoulders come round after it.
      r.chest += (r.turned.at - r.chest) * soon(8);
    }
  };
  const chest_ = (i: number, p: Pose): void => {
    const r = people[i];
    const { tall, wide } = r;
    const { run, low, busy, own, chestTip } = now;
    const twist = 0.2 * now.swing;
    const heads = r.face.at - r.turned.at;
    r.tail = r.fresh ? heads : turnTo(r.tail, heads, soon(7));
    tell(i, SWAY, clamp(Math.atan2(Math.sin(r.tail - heads), Math.cos(r.tail - heads)) * 0.9, -0.6, 0.6) + run * 0.18 * Math.sin(4 * Math.PI * r.gait));
    tell(i, SWAY + 1, run * (0.3 + 0.12 * Math.cos(4 * Math.PI * r.gait)));
    const part = busy < 2 ? 0.3 : 0.14;
    v.side.copy(F).addScaledVector(S, -twist + r.chest * part * 0.35 * (1 - run) + 0.3 * now.twist);
    set(i, HIPS, v.H, v.W, v.side, wide * (r.woman ? 1.03 : 1), tall);
    // One arm at work lifts its own shoulder and drops the other; hands off to one side take the chest with them.
    const hl = busy ? (p.left ? p.left[1] : p.y + 0.85 * tall) : 0;
    const hr = busy ? (p.right ? p.right[1] : p.y + 0.85 * tall) : 0;
    let aside = 0;
    if (busy) {
      v.b.set(0, 0, 0);
      if (p.left) v.b.add(v.c.fromArray(p.left));
      if (p.right) v.b.add(v.c.fromArray(p.right));
      aside = clamp((v.b.multiplyScalar(1 / busy).sub(v.W).dot(S) - (busy === 1 ? (p.left ? 0.2 : -0.2) : 0)) * 0.3, -0.16, 0.16);
    }
    r.roll += (clamp((hr - hl) * 0.11, -0.11, 0.11) + aside + 0.1 * r.weight + r.list + (r.stands === 2 ? (i % 2 ? 0.05 : -0.05) * own : 0) - r.roll) * soon(9);
    upright(chestTip + now.pitch, r.roll);
    v.N.copy(v.W).addScaledVector(v.T, L.chest.long * tall);
    const cy = r.chest * part + clamp(r.roll * -0.6, -0.1, 0.1) + now.twist;
    v.side.copy(F).multiplyScalar(Math.cos(cy)).addScaledVector(S, Math.sin(cy) + twist * 1.25);
    chest.copy(set(i, CHEST, v.W, v.N, v.side, wide * (r.woman ? 0.92 : 1), tall));
    unchest.copy(chest).invert();
    unit(forth.setFromMatrixColumn(chest, 2));
    unit(aloft.setFromMatrixColumn(chest, 1));
    const big = (0.55 + 0.45 * tall) * (r.woman ? 0.965 : 1);
    v.side.copy(F).multiplyScalar(Math.cos(r.turned.at)).addScaledVector(S, Math.sin(r.turned.at));
    v.T.copy(v.side).multiplyScalar(Math.sin(r.nods.at)).setY(Math.cos(r.nods.at)).addScaledVector(S, 0.35 * r.roll + r.cocked + 0.03 * Math.sin(r.clock * 0.4 + i * 3));
    v.a.copy(v.N).addScaledVector(v.T, L.head.long);
    skull.copy(set(i, SKULL, v.N, v.a, v.side, big, big));
    print(i * 3 + 2, v.H.x, p.y + LAID, v.H.z, r.face.at, 0.66, 0.56, 0.5 + 0.2 * low, 0);
  };
  /** How high a foot is and how far up on its toes. */
  const treads = (r: Row, s: Side): void => {
    const { walks } = r;
    const { dt, run, gone, on, kneels } = now;
    const n = s.n;
    const foot = r.feet[n];
    // ---- the leg
    let rise = foot.up ? Math.max(0.016, Math.sin(Math.PI * foot.t) * 0.055) : 0;
    let tip = 0;
    if (walks) {
      // Down on the heel, off from the toe, and folded up behind on the way through.
      const k = (r.gait + (n ? 0.5 : 0)) % 1;
      const air = foot.t;
      tip = !foot.up ? 0.75 * ease(0.62 * on, on, k) - 0.24 * ease(0.16 * on, 0, k) : air < 0.55 ? 0.75 + 0.35 * run * Math.sin((Math.PI * air) / 0.55) - 0.75 * ease(0.1, 0.55, air) : -0.24 * ease(0.55, 1, air);
      // Somebody who shuffles hardly lifts his heels.
      tip *= ease(0.02, 0.22, Math.max(run, gone / Math.max(dt, 1e-3) / 6));
      rise = Math.max(rise, (foot.up ? (0.06 + 0.24 * run) * Math.sin(Math.PI * air ** 0.75) : 0) + Math.max(0, Math.sin(tip)) * 0.13);
    }
    const knee = kneels && n === r.down;
    // On both feet he is up on his toes.
    if (kneels && r.down === 2) {
      tip = Math.max(tip, 0.5);
      rise = Math.max(rise, 0.055);
    }
    if (knee) {
      rise = 0.05;
      tip = 1.15;
    }
    // None of it at once: a foot is as heavy as what it does.
    const most = r.fresh ? 9 : dt * (2.4 + 2 * run);
    foot.high += clamp(rise - foot.high, -most, most);
    foot.tip += clamp(tip - foot.tip, -most * 6, most * 6);
  };
  const leg = (i: number, p: Pose, s: Side): void => {
    const r = people[i];
    const { tall, wide } = r;
    const { low, kneels, drop } = now;
    const { n } = s;
    const q = n ? -1 : 1;
    const foot = r.feet[n];
    const { high: rise, tip } = foot;
    const knee = kneels && n === r.down;
    const slim = wide ** 0.7 * (r.woman ? 0.94 : 1);
    v.a.copy(v.H).addScaledVector(S, half * q * tall * wide).setY(v.H.y + drop * q);
    v.b.set(foot.x, (p.feet ? p.feet[n][1] : p.y) + ankle * tall + rise, foot.z);
    v.p.set(Math.cos(foot.a), 0, Math.sin(foot.a));
    v.c.copy(v.p).multiplyScalar(0.7).addScaledVector(F, 0.5).addScaledVector(S, q * (knee ? 0.04 : 0.05 + low * (kneels && r.down === 2 ? 0.42 : 0.24))).setY(knee ? -0.6 : 0.12);
    bendAt(v.d, v.a, v.b, parts[s.thigh].long * tall, parts[s.shin].long * tall, v.c);
    if (rests(p, n)) lies(p, r, s);
    tell(i, KNEES + n, between(v.e.subVectors(v.d, v.a), v.h.subVectors(v.b, v.d)));
    tell(i, HIP + n, Math.PI - between(v.e, v.h.subVectors(v.W, v.H)));
    v.e.subVectors(v.d, v.b);
    set(i, s.thigh, v.a, v.d, square(v.h, v.e, v.a, v.d, F), slim, tall);
    v.e.subVectors(v.d, v.a);
    // The shin turns with the foot as much as with the knee.
    set(i, s.shin, v.d, v.b, square(v.h, unit(v.e).addScaledVector(v.p, 0.8), v.d, v.b, F), slim, tall);
    const down = 0.42 + tip;
    v.e.copy(v.p).multiplyScalar(Math.cos(down)).setY(-Math.sin(down)).add(v.b);
    print(i * 3 + n, v.b.x + v.p.x * 0.07, p.y + LAID, v.b.z + v.p.z * 0.07, foot.a, 0.30, 0.19, 0.95, Math.max(0, rise - 0.02));
    set(i, s.foot, v.b, v.e, v.h.copy(v.p).multiplyScalar(Math.sin(down)).setY(Math.cos(down)), tall * (r.woman ? 0.94 : 1), tall);
  };
  /** On top of that leg (from the hip at `v.a` to the knee at `v.d`), for a hand that has nothing else to do: just short of the knee, or half way along a thigh whose knee is on the ground. It goes with a knee that is moved, and is not thrown by it. */
  const lap = V();
  const lies = (p: Pose, r: Row, s: Side): void => {
    unit(v.n.subVectors(v.d, v.a));
    unit(across(v.o.set(0, 0.8, 0).addScaledVector(F, 0.6), v.n));
    lap.copy(v.a).lerp(v.d, s.n === r.down ? 0.55 : 0.88).addScaledVector(v.o, LAP * r.tall * r.wide ** 0.7);
    const { lap: at, idle } = r.arms[s.n];
    v.o.set((lap.x - p.x) * F.x + (lap.z - p.z) * F.z, lap.y - p.y, (lap.x - p.x) * S.x + (lap.z - p.z) * S.z);
    if (idle && !now.fresh) at.lerp(v.o, soon(12));
    else at.copy(v.o);
    lap.set(p.x, p.y + at.y, p.z).addScaledVector(F, at.x).addScaledVector(S, at.z);
  };
  /** What an arm is about, and where that wants its wrist. */
  const aims = (i: number, p: Pose, s: Side): void => {
    const r = people[i];
    const { tall, wide, walks } = r;
    const { dt, fresh, run, low, on, breath, own, cheers } = now;
    const n = s.n;
    const q = n ? -1 : 1;
    // ---- the arm
    v.a.copy(parts[s.upper].from).applyMatrix4(chest);
    const its = r.arms[n];
    const grasps = p.gun && p.ear !== (n ? 'right' : 'left') ? (p.gun.trigger === n ? 1 : p.gun.both ? 2 : 0) : 0;
    if (grasps) onto(p.gun!, grasps === 1 ? 0 : 1, q, its.lies, v.g);
    its.held += ((grasps ? 1 : 0) - its.held) * (fresh ? 1 : soon(11));
    // An arm that hangs draws its shoulder in and down; as modelled it is half raised.
    const lifts = p.fold ? 0 : p.ear === (n ? 'right' : 'left') ? 1 : ease(-0.25, 0.05, ((n ? p.right : p.left)?.[1] ?? -9) - v.a.y);
    r.drawn[n] += (1 - lifts - r.drawn[n]) * soon(12);
    v.a.addScaledVector(S, -0.02 * q * tall * r.drawn[n]).y += (0.003 * breath - 0.008 * r.drawn[n]) * tall;
    v.a.addScaledVector(F, WITH.reach * tall * r.out[n]);
    const want = p.fold ? null : n ? p.right : p.left;
    // Half of a hand over the head is the shoulder's doing: up, and in towards the neck.
    r.hoist[n] += (ease(-0.12, 0.42, (want?.[1] ?? -9) - v.a.y) - r.hoist[n]) * soon(11);
    v.a.addScaledVector(aloft, 0.085 * tall * r.hoist[n]).addScaledVector(S, -0.03 * q * tall * r.hoist[n]);
    const other = p.fold ? null : n ? p.left : p.right;
    const one = parts[s.upper].long * tall;
    const two = parts[s.fore].long * tall;
    const ear = p.ear === (n ? 'right' : 'left');
    const kind = ear ? 2 : want ? 1 : p.fold ? 3 : 0;
    limb.want = Boolean(want);
    limb.its = its;
    limb.held = its.held;
    const under = !ear && (p.up === true || p.up === (n ? 'right' : 'left'));
    const rest = !ear && !grasps && Boolean(want) && rests(p, n);
    const flat = !ear && (rest || Boolean(p.flat));
    const size = limb.size = 0.5 + 0.5 * tall * (r.woman ? 0.92 : 1);
    // The fingers turn at the knuckles; as modelled they are round a handle.
    // A hand with nothing in it is half shut whatever it is told, and of those who throw both arms up half make fists.
    const fist = cheers === 2 && (i % 4 < 2 || (i % 4 === 2 && !n));
    r.grip[n] += ((kind === 3 ? 0.45 : !kind ? (walks ? 0.75 : 0.62 + 0.03 * (i % 4)) : fist ? 0.95 : rest ? 0.3 : grasps ? (grasps === 1 ? 1 : 0.55) : (typeof p.grip === 'object' ? p.grip[n] : p.grip) ?? (ear ? 0.45 : flat || under ? 0.12 : 1)) + (kind ? 0 : 0.05 * Math.sin(r.clock * 0.7 + i * 1.9 + n * 2.2)) - r.grip[n]) * soon(12);
    tell(i, GRIPS + n, r.grip[n]);
    if (ear) {
      v.g.set(CUP[0] * q, CUP[1], CUP[2]).applyMatrix4(skull);
      v.b.copy(v.g).addScaledVector(S, 0.047 * q).addScaledVector(F, 0.015).setY(v.g.y - 0.085);
    } else if (want) {
      if (rest) v.g.copy(lap);
      else if (!grasps) v.g.fromArray(want);
      v.c.subVectors(v.g, v.a);
      // The shoulder goes with a long reach, and up with a high one.
      const over = clamp(v.c.length() - 0.42, 0, 0.12);
      v.a.addScaledVector(unit(v.c), over * 0.4);
      v.b.copy(v.g).addScaledVector(v.c, -0.075);
    } else if (kind) v.b.fromArray(FOLD[n][0]).applyMatrix4(chest);
    else {
      const back = Math.cos(2 * Math.PI * (r.gait - on / 2 + 0.25)) * q;
      // A hand hangs a little ahead of its shoulder, and swings as far behind as before once he is walking.
      v.b.copy(v.a).addScaledVector(F, 0.095 - 0.08 * r.going + 0.02 * breath + (r.stands === 3 ? -0.05 : r.stands === 2 ? 0.04 : 0) * own + 0.04 * run - back * 0.34 * run + 0.1 * low).addScaledVector(S, q * (0.052 + 0.035 * (wide - 1) * 4 + (r.stands === 1 ? 0.035 : 0) * own - 0.07 * run * Math.max(0, -back) - 0.02 * r.weight * q)).setY(v.a.y - (0.51 - run * 0.2 - 0.1 * low - run * 0.09 * Math.max(0, -back)) * tall);
      if (p.sit) v.b.copy(v.H).addScaledVector(F, 0.33).addScaledVector(S, 0.13 * q).setY(v.H.y + 0.12);
    }
    // From one thing to the next the hand takes its time, and so it does to the same thing somewhere else: longer where it has further to go.
    limb.leaves = kind !== its.kind || rest !== its.idle || Boolean(want && v.c.copy(v.g).sub(v.e.set(p.x, p.y, p.z)).set(v.c.dot(F), v.c.y, v.c.dot(S)).distanceTo(its.goal) > 0.1 + 5 * dt);
    if (limb.leaves) its.t = fresh ? 1 : 0;
    its.kind = kind;
    its.t = Math.min(1, its.t + dt / its.long);
    limb.n = n;
    limb.q = q;
    limb.kind = kind;
    limb.got = ease(0, 1, its.t);
    limb.one = one;
    limb.two = two;
    limb.other = other;
    limb.faces = want && p.faces && (p.faces[n][0] || p.faces[n][1] || p.faces[n][2]) ? p.faces[n] : null;
    limb.ear = ear;
    limb.flat = flat;
    limb.under = under;
    limb.rest = rest;
    // The wrist stops short of what the hand holds, by as much as the palm is out in front of it. That is worked out with the elbow where it would like to be,
    // not where it was drawn last, or the two chase each other and the hand shudders. A gun is too close for that.
    if (want) for (let k = 0; k < 3; k++) {
      if (p.gun) bends();
      else seeks();
      turns();
      unit(across(v.o, v.q));
      clasps();
      v.b.copy(v.g).addScaledVector(v.q, -PALM.along * size).addScaledVector(v.c.crossVectors(v.q, v.o), -q * (PALM.open + (PALM.shut - PALM.open) * r.grip[n]) * size);
    }
    if (want && v.b.y < v.a.y - 0.25) now.short = Math.max(now.short, v.b.distanceTo(v.a) - 0.97 * (one + two));
  };
  const [shoulder, aim, drawn_, from, bulge] = [V(), V(), V(), V(), V()];
  /**
   * Sets off from where the wrist is drawn to where it is wanted (`aim`, from the shoulder): round the shoulder, the way and the reach told apart, over a
   * time that the length of the way decides, and from whatever speed it had.
   */
  const departs = (p: Pose, its: Row['arms'][number]): void => {
    const { way } = its;
    const r0 = Math.max(0.05, its.was.length());
    const r1 = clamp(aim.length(), 0.05, limb.one + limb.two);
    from.copy(its.was).divideScalar(r0);
    drawn_.copy(aim).divideScalar(r1);
    const angle = between(from, drawn_);
    way.turn.crossVectors(drawn_, from);
    // Straight across from one another, it goes by way of the side.
    if (way.turn.lengthSq() < 0.04 && angle > 2) way.turn.addScaledVector(across(bulge.crossVectors(drawn_, from.set(0, 0, limb.q)), drawn_), 1);
    unit(way.turn).multiplyScalar(angle);
    way.out = BULGE * (angle / Math.PI) ** 2;
    way.far = r0 - r1;
    way.from = r0;
    const long = (angle * (r0 + r1) / 2 + Math.abs(way.far)) * (1 + way.out / 2);
    // A gun and a knee have their own pace, which the work sets; the rest take a bell of speed, quickest half way.
    way.long = its.idle || limb.rest || p.gun ? Math.max(p.over ?? 0.3, long / 3) : Math.max(p.over ?? 0.3, Math.min(REACH.long, (1.875 * long) / REACH.speed));
    // What it was doing it goes on doing for a moment, but nobody's arm is a whip.
    const speed = its.went.length();
    if (speed > 2) its.went.multiplyScalar(2 / speed);
    from.copy(its.was).divideScalar(r0);
    way.on = its.went.dot(from) * way.long;
    way.spin.crossVectors(from, its.went).multiplyScalar(way.long / r0).clampLength(0, 1.5);
    way.at = 0;
  };
  /** Where that has it now: `aim` is where it is wanted, and is changed to where it is on the way. */
  const goes = (its: Row['arms'][number]): void => {
    const { way } = its;
    way.at += now.dt;
    const s = way.at / way.long;
    if (s >= 1) return;
    const left = 1 - s * s * s * (10 - s * (15 - 6 * s));
    const still = s - s * s * s * (6 - s * (8 - 3 * s));
    // No further than an arm goes, whatever is pointed at.
    const r1 = Math.min(aim.length(), limb.one + limb.two);
    const reach = r1 + way.far * left + way.on * still;
    // Whatever it is going to may move while it is on the way, and that passes straight through.
    drawn_.copy(way.turn).multiplyScalar(left).addScaledVector(way.spin, still);
    const angle = drawn_.length();
    unit(aim);
    if (angle > 1e-6) aim.applyAxisAngle(drawn_.divideScalar(angle), angle);
    unit(aim.addScaledVector(bulge.set(0, 0, limb.q), way.out * 16 * s * s * (1 - s) * (1 - s))).multiplyScalar(Math.max(Math.min(NEAR, r1, way.from), reach));
  };
  /** Where the wrist is on its way there, and the elbow and the hand with it. */
  const swings = (p: Pose, its: Row['arms'][number]): void => {
    const { dt, fresh } = now;
    const { want, leaves } = limb;
    inBody(shoulder, v.a.x - p.x, v.a.y - p.y, v.a.z - p.z);
    // Where that has the wrist in the body's axes. Whatever the same hold jumps by goes into `off`, which is made up for without a jolt.
    inBody(v.c, v.b.x - p.x, v.b.y - p.y, v.b.z - p.z);
    if (want) inBody(v.e, v.g.x - p.x, v.g.y - p.y, v.g.z - p.z);
    aim.subVectors(v.c, shoulder);
    if (fresh) {
      its.off.set(0, 0, 0);
      its.on.set(0, 0, 0);
      its.way.at = its.way.long = 1;
    }
    else if (leaves) {
      departs(p, its);
      its.off.set(0, 0, 0);
      its.on.set(0, 0, 0);
      // The hand takes as long to turn to what it is going to.
      its.long = its.way.long;
    } else {
      // The same hold, but the hand turns round it, or shuts: that part of it is not the hold's doing.
      v.h.subVectors(its.aim, v.c);
      if (want) v.h.add(v.e).sub(its.goal);
      if (v.h.length() > 0.012) its.off.add(v.h);
    }
    its.idle = limb.rest;
    its.aim.copy(v.c);
    if (want) its.goal.copy(v.e);
    {
      // The hands take their time from one thing to another above; what is left here is the same hold's own small jumps, which are made up at once.
      const RATE = 15;
      const less = Math.exp(-RATE * dt);
      const { off, on } = its;
      const kx = on.x + RATE * off.x;
      const ky = on.y + RATE * off.y;
      const kz = on.z + RATE * off.z;
      off.set((off.x + kx * dt) * less, (off.y + ky * dt) * less, (off.z + kz * dt) * less);
      on.set((on.x - RATE * kx * dt) * less, (on.y - RATE * ky * dt) * less, (on.z - RATE * kz * dt) * less);
    }
    goes(its);
    aim.add(its.off);
    outOfBody(v.b, aim.add(shoulder));
    v.b.x += p.x;
    v.b.y += p.y;
    v.b.z += p.z;
    bends();
    turns();
    // Nor does a wrist turn faster than one does.
    unit(v.o);
    clasps();
    const spun = fresh ? 0 : between(v.o, its.turned);
    if (spun > 11 * dt) unit(v.o.lerp(its.turned, 1 - (11 * dt) / spun));
  };
  /** And the bones along it. */
  const lays = (i: number, p: Pose, s: Side): void => {
    const r = people[i];
    const { n, q, size } = limb;
    const its = r.arms[n];
    const { dt, fresh } = now;
    const { tall } = r;
    const sleeve = r.wide ** 0.7 * (r.woman ? 0.94 : 1) * (r.shirt ? 1 : 0.93);
    // Which way the elbow went, for next time. A straight arm has none to tell of.
    unit(v.n.subVectors(v.b, v.a));
    across(v.e.subVectors(v.d, v.a), v.n);
    if (fresh || v.e.length() > 0.02) inBody(its.elbow, v.e.x, v.e.y, v.e.z).normalize();
    const bends_ = between(v.e.subVectors(v.d, v.a), v.c2.subVectors(v.b, v.d));
    const raised = clamp(unit(v.e).y + 0.35, 0, 1.2);
    v.e.subVectors(v.b, v.d);
    {
      // The bone goes the short way round from how the arm grows out of the chest; how far the elbow turns it beyond that is told apart.
      const had = v.p.subVectors(parts[s.fore].from, parts[s.upper].from).transformDirection(chest);
      const has = unit(v.T.subVectors(v.d, v.a));
      const front = square(v.side, forth, v.a, v.o2.copy(v.a).add(had), aloft);
      v.n.crossVectors(had, has);
      v.o2.crossVectors(v.n, front);
      front.add(v.o2).addScaledVector(v.o2.crossVectors(v.n, v.o2), 1 / Math.max(0.05, 1 + had.dot(has)));
      square(v.c2, v.e, v.a, v.d, F);
      const turned = Math.atan2(v.o2.crossVectors(front, v.c2).dot(has), front.dot(v.c2));
      const by = r.turn[n] + Math.atan2(Math.sin(turned - r.turn[n]), Math.cos(turned - r.turn[n]));
      r.turn[n] = Math.abs(by) > 3.7 ? turned : by;
      tell(i, TURN + n, r.turn[n]);
      set(i, s.upper, v.a, v.d, front, sleeve * (r.shirt ? 1 : 0.94), tall);
    }
    // Where the wrist is from its own shoulder, and how it goes.
    v.g.copy(its.was);
    inBody(its.was, v.b.x - v.a.x, v.b.y - v.a.y, v.b.z - v.a.z);
    if (dt > 0 && !fresh) its.went.subVectors(its.was, v.g).divideScalar(dt);
    else its.went.set(0, 0, 0);
    its.turned.copy(v.o);
    v.c.copy(v.h).addScaledVector(v.o, 0.8);
    set(i, s.fore, v.d, v.b, square(v.a, v.c, v.d, v.b, v.h), sleeve, tall);
    v.a.copy(v.b).add(v.q);
    hand.copy(set(i, s.hand, v.b, v.a, v.o, size, size));
    tell(i, ELBOWS + n, bends_);
    tell(i, RAISED + n, raised);
    const open = 0.85 - 0.98 * r.grip[n] ** 2;
    v.d.copy(parts[s.grip].from).applyMatrix4(hand);
    unit(v.c.crossVectors(v.q, v.o));
    unit(across(v.o, v.q));
    v.a.copy(v.q).multiplyScalar(Math.cos(open)).addScaledVector(v.c, -q * Math.sin(open)).add(v.d);
    set(i, s.grip, v.d, v.a, v.o, size, size);
  };
  const turnsBy = new THREE.Matrix4();
  /** Lays the bones as they were recorded, with our own lengths, and the feet where they stood. Nothing in it remembers the picture before. */
  const wears = (i: number, p: Pose, t: Take): void => {
    const r = people[i];
    const { tall, wide } = r;
    const d = t.row;
    const legs = (parts[SIDES[0].thigh].long + parts[SIDES[0].shin].long) * tall;
    const by = legs / t.legs;
    const get = (o: THREE.Vector3, k: number): THREE.Vector3 => o.set(d[k], d[k + 1], d[k + 2]);
    /** How the trunk's bones lie at rest, turned as the recorded one is. */
    const turned_ = (bone: number, up: number): void => {
      get(v.up, up); get(v.f, up + 3);
      unit(v.up); unit(across(v.f, v.up));
      turnsBy.makeBasis(v.l.crossVectors(v.up, v.f), v.up, v.f);
      const [a, b] = f.facts.bones[NAMES[bone]];
      v.T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().transformDirection(turnsBy);
    };
    v.H.set(d[0], p.y + ankle * tall + d[1] * by * 0.999, d[2]);
    turned_(HIPS, 3);
    const [lx, ly, lz] = [v.l.x, v.l.y, v.l.z];
    F.set(v.f.x, 0, v.f.z).normalize();
    S.set(F.z, 0, -F.x);
    v.W.copy(v.H).addScaledVector(v.T, L.hips.long * tall);
    set(i, HIPS, v.H, v.W, v.f, wide * (r.woman ? 1.03 : 1), tall);
    turned_(CHEST, 9);
    v.N.copy(v.W).addScaledVector(v.T, L.chest.long * tall);
    chest.copy(set(i, CHEST, v.W, v.N, v.f, wide * (r.woman ? 0.92 : 1), tall));
    unchest.copy(chest).invert();
    unit(forth.setFromMatrixColumn(chest, 2));
    unit(aloft.setFromMatrixColumn(chest, 1));
    const big = (0.55 + 0.45 * tall) * (r.woman ? 0.965 : 1);
    turned_(SKULL, 15);
    v.a.copy(v.N).addScaledVector(v.T, L.head.long);
    skull.copy(set(i, SKULL, v.N, v.a, v.f, big, big));
    print(i * 3 + 2, v.H.x, p.y + LAID + 0.02, v.H.z, Math.atan2(F.z, F.x), 0.66, 0.56, 0.5, 0);
    for (const s of SIDES) {
      const { n } = s;
      const q = n ? -1 : 1;
      // ---- the leg: the foot where it was, and the knee on its own side of the line to it
      const k = 45 + n * 9;
      const slim = wide ** 0.7 * (r.woman ? 0.94 : 1);
      v.a.copy(v.H).addScaledVector(v.c.set(lx, ly, lz), half * q * tall * wide);
      v.b.set(d[k], p.y + ankle * tall + Math.max(0, d[k + 1]), d[k + 2]);
      get(v.p, k + 6);
      // A foot that stands lay a few degrees off in the recording.
      const lay = -Math.asin(clamp(v.p.y, -1, 1));
      const tip = Math.sign(lay) * Math.max(0, Math.abs(lay) - 0.1);
      v.p.setY(0).normalize();
      get(v.c, k + 3).addScaledVector(v.p, 0.03);
      bendAt(v.d, v.a, v.b, parts[s.thigh].long * tall, parts[s.shin].long * tall, v.c);
      tell(i, KNEES + n, between(v.e.subVectors(v.d, v.a), v.h.subVectors(v.b, v.d)));
      tell(i, HIP + n, Math.PI - between(v.e, v.h.subVectors(v.W, v.H)));
      v.e.subVectors(v.d, v.b);
      set(i, s.thigh, v.a, v.d, square(v.h, v.e, v.a, v.d, F), slim, tall);
      v.e.subVectors(v.d, v.a);
      set(i, s.shin, v.d, v.b, square(v.h, unit(v.e).addScaledVector(v.p, 0.8), v.d, v.b, F), slim, tall);
      const down = 0.42 + tip;
      v.e.copy(v.p).multiplyScalar(Math.cos(down)).setY(-Math.sin(down)).add(v.b);
      print(i * 3 + n, v.b.x + v.p.x * 0.07, p.y + LAID + 0.02, v.b.z + v.p.z * 0.07, Math.atan2(v.p.z, v.p.x), 0.3, 0.19, 0.95, Math.max(0, d[k + 1]));
      set(i, s.foot, v.b, v.e, v.h.copy(v.p).multiplyScalar(Math.sin(down)).setY(Math.cos(down)), tall * (r.woman ? 0.94 : 1), tall);
    }
    for (const s of SIDES) {
      const { n } = s;
      const k = 21 + n * 12;
      const one = parts[s.upper].long * tall;
      const two = parts[s.fore].long * tall;
      v.a.copy(parts[s.upper].from).applyMatrix4(chest);
      get(v.c, k);
      // An arm that hangs draws its shoulder in and down, and one over the head lifts it.
      const hangs = ease(0.2, -0.8, v.c.y);
      v.a.addScaledVector(S, -0.02 * (n ? -1 : 1) * tall * hangs).y -= 0.008 * tall * hangs;
      v.d.copy(v.a).addScaledVector(unit(v.c), one);
      v.b.copy(v.d).addScaledVector(unit(get(v.c, k + 3)), two);
      const hold = t.hold?.[n];
      if (hold) {
        v.b.lerp(v.g.fromArray(hold.at), hold.much);
        // Its elbow stays on the side of the arm that it was on.
        v.c2.subVectors(v.d, v.a).addScaledVector(v.e.subVectors(v.b, v.a), -0.5);
        bendAt(v.d, v.a, v.b, one, two, v.c2);
      }
      unit(get(v.q, k + 6));
      get(v.o, k + 9);
      if (hold) {
        unit(v.q.lerp(v.g.fromArray(hold.along), hold.much));
        v.o.lerp(hold.thumb ? v.g.fromArray(hold.thumb) : v.g.set(0, n ? 1 : -1, 0).cross(v.q), hold.much);
      }
      unit(across(v.o, v.q));
      square(v.h, v.e.subVectors(v.a, v.d), v.d, v.b, F);
      r.grip[n] = t.grip?.[n] ?? 0.6;
      tell(i, GRIPS + n, r.grip[n]);
      limb.n = n;
      limb.q = n ? -1 : 1;
      limb.size = 0.5 + 0.5 * tall * (r.woman ? 0.92 : 1);
      lays(i, p, s);
    }
    at[i * 3] = v.H.x;
    at[i * 3 + 1] = p.y;
    at[i * 3 + 2] = v.H.z;
    r.x = v.H.x;
    r.z = v.H.z;
    r.tail = Math.atan2(F.z, F.x);
    now.busy = 0;
    now.cheers = 0;
    now.low = 0;
    face(i, p);
    r.fresh = false;
  };
  const face = (i: number, p: Pose): void => {
    const r = people[i];
    const { dt, low, busy, cheers } = now;
    // ---- the face: what he is told to do with it, or what goes with the work
    const heavy = busy ? 0.6 * low * clamp(busy / 2, 0, 1) : 0;
    const cheer = Math.min(1, cheers);
    const moves = soon(9);
    r.mood[0] += ((p.mood?.smile ?? 0.85 * cheer + 0.12 * ((i * 0.37) % 1)) - r.mood[0]) * moves;
    r.mood[1] += (Math.min(0.62, p.mood?.open ?? cheer * (0.42 + 0.14 * Math.sin(r.clock * 7 + i)) + 0.12 * heavy) - r.mood[1]) * moves;
    r.mood[2] += ((p.mood?.strain ?? heavy * (1 - cheer)) - r.mood[2]) * moves;
    r.blink -= dt;
    if (r.blink < -0.14) r.blink = 2.6 + 3.4 * Math.abs(Math.sin(r.clock * 1.7 + i));
    tell(i, SMILE, r.mood[0]);
    tell(i, OPEN, Math.max(0, r.mood[1]));
    tell(i, STRAIN, r.mood[2]);
    tell(i, BLINK, r.blink < 0 ? Math.sin((-r.blink / 0.14) * Math.PI) : 0);
  };

  return {
    mesh: group,
    pose(i, p) {
      moved = true;
      const r = people[i];
      const dt = now.dt = Math.min(0.1, p.dt ?? beat);
      r.clock += dt;
      if (p.take) {
        now.fresh = r.fresh;
        return wears(i, p, p.take);
      }
      const { tall } = r;
      const mx = p.x - r.x;
      const mz = p.z - r.z;
      const gone = now.gone = hypot(mx, mz);
      if (gone > 1.2 || p.anew) r.fresh = true;
      now.fresh = r.fresh;
      settles(r, p, dt);
      F.set(Math.cos(r.face.at), 0, Math.sin(r.face.at));
      // To the figure's own left.
      S.set(F.z, 0, -F.x);
      at[i * 3] = p.x;
      at[i * 3 + 1] = p.y;
      at[i * 3 + 2] = p.z;
      const run = now.run = clamp(p.run, 0, 1);
      const low = now.low = clamp((0.86 - r.hip.at) / 0.35, 0, 1);
      now.lean = r.back.at + run * 0.2 + r.stoop + r.push;
      now.idle = (1 - run) * (1 - low) * (p.sit ? 0.3 : 1);
      // ---- how far it has come, and so where it is in its stride
      // Somebody who hardly moves takes short steps, or his foot comes down where the leg does not reach the ground.
      const pace = now.pace = (0.3 + 0.2 * Math.min(1, run / 0.1) + 0.58 * run) * tall;
      const on = now.on = 0.62 - 0.22 * run;
      const sets = !r.walks && !r.fresh;
      r.walks = run > (r.walks ? 0.03 : 0.05);
      const { walks } = r;
      if (r.fresh) {
        r.wx = F.x;
        r.wz = F.z;
        r.going = walks ? 1 : 0;
      }
      else if (gone > 1e-5) {
        const k = Math.min(1, gone * 9);
        r.wx += (mx / gone - r.wx) * k;
        r.wz += (mz / gone - r.wz) * k;
      }
      if (walks && sets) {
        // He sets off with the foot that is in the air already, or with the one that has been left behind.
        const [l, d] = r.feet;
        const n = l.up || d.up ? Number(d.up) : Number((d.x - l.x) * (gone > 1e-5 ? mx : F.x) + (d.z - l.z) * (gone > 1e-5 ? mz : F.z) < 0);
        r.gait = (on + (1 - on) * (r.feet[n].up ? Math.min(0.9, r.feet[n].t) : 0) + n * 0.5) % 1;
      }
      // On the spot he goes on treading, but it is the ground he covers that says how fast.
      // A step he has begun he finishes, or a foot hangs there for as long as he hardly moves.
      // Nor does he stop on the last long stride of a run with a foot still far behind: that one comes up to the other at once.
      if (walks) {
        const [l, d] = r.feet;
        const left = run < 0.3 && hypot(l.x - d.x, l.z - d.z) > 1.25 * pace ? dt * 2.7 : 0;
        r.gait = (r.gait + Math.max(Math.max(gone, run * run * dt * 1.2) / (2 * pace), gone < 0.3 * dt && (l.up || d.up) ? dt * 1.1 : 0, left)) % 1;
      }
      r.x = p.x;
      r.z = p.z;
      r.going = clamp(r.going + (walks ? dt / 0.16 : -dt / 0.1), 0, 1);
      now.swing = Math.cos(2 * Math.PI * (r.gait - on / 2 + 0.25)) * run;
      feet_(i, p);
      winds_(i, p);
      hips_(i, p);
      looks_(i, p);
      chest_(i, p);
      now.cheers = p.ear || p.up ? 0 : Number((p.left?.[1] ?? p.y) - p.y > 1.55 * tall) + Number((p.right?.[1] ?? p.y) - p.y > 1.55 * tall);
      now.short = -1;
      for (const s of SIDES) {
        treads(r, s);
        leg(i, p, s);
        aims(i, p, s);
        swings(p, r.arms[s.n]);
        lays(i, p, s);
      }
      face(i, p);
      r.stoop += clamp(now.short * 2.2, -r.stoop, 0.55 - r.stoop) * soon(11);
      r.fresh = false;
    },
    wear(i, suit, trim, hat, team = -1, look, lit = false, flash = 0) {
      // Nobody lets his overalls down in the rain.
      if (f.wet && !lit && look?.tied && !look.slacks) look = { ...look, tied: false, shirt: false };
      const let_ = suit;
      const who = faces[look?.face ?? 0];
      const plain: P3 = [0.035, 0.035, 0.035];
      const helmet = !look || Boolean(look.helmet);
      let gear = look && !helmet ? CAP * Number(Boolean(look.cap)) + EARS * Number(Boolean(look.ears)) + MIKE * Number(look.ears === 1) + BAND * Number(Boolean(look.band)) + GLASSES * Number(Boolean(look.glasses)) + TAIL * Number(who.tail) : OWN * Number(Boolean(look?.own));
      // In the rain a third of those who work out in it have a jacket over their overalls, and a cap on.
      const coated = Boolean(look?.coat || (f.wet && !lit && look && !look.suit && !look.shirt && !look.tied && (i * 5 + (team < 0 ? 0 : team)) % 3 === 0));
      if (coated && f.wet && !helmet) gear |= CAP;
      // Overalls let down are the trousers, and what is over them is a plain shirt.
      const lets = Boolean(look?.tied && !look.slacks);
      if (lets) [suit, trim] = [PLAIN, suit];
      const over = look?.hat && !helmet ? look.hat : [hat.r, hat.g, hat.b];
      // No two pairs of overalls have been washed as often, and none is as bright as paint.
      const own = (c: THREE.Color): P3 => {
        const grey = 0.3 * c.r + 0.6 * c.g + 0.1 * c.b;
        const by = (look?.shirt ? 1 : 0.92 + 0.16 * (((i * 0.618) % 1))) * (1 - 0.15 * clamp((grey - 0.3) / 0.15, 0, 1));
        const dull = 0.95 - 0.1 * ((i * 0.377) % 1);
        return [c.r, c.g, c.b].map(q => (grey + (q - grey) * dull) * by) as P3;
      };
      let own_ = stitched.indexOf(i);
      if (look?.suit && own_ < 0 && stitched.length < SUITS) own_ = stitched.push(i) - 1;
      if (look?.suit && own_ >= 0) stitches(names, own_, look.suit);
      const belt = look?.suit ? belted(suit, look.suit.helmet) : null;
      colours.set([
        ...own(suit), team + 1,
        ...own(trim), Number(Boolean(look?.shirt)) + 0.45 * clamp(look?.belly ?? 0, 0, 1),
        ...over, Number(helmet),
        ...who.skin, look?.face ?? 0,
        ...(look?.hair ?? plain), who.gone,
        look?.beard ?? 0, look?.tache ?? 0, gear, Number(Boolean(look?.pass)),
        ...(look?.cups ?? plain), Number(coated),
        ...(look ? (look.gloves ?? who.skin) : plain), Number(Boolean(look?.board)),
        ...(look?.slacks ?? (lets ? own(let_) : plain)), look?.shoes ? look.shoes[0] : 0,
        lit ? 1 : -flash, look?.worn ?? 0.3, look?.open ?? 0, Number(Boolean(look?.pads)) + 2 * Number(Boolean(look?.rag)) + 4 * Number(Boolean(look?.tied)) + 8 * Number(Boolean(look?.sleeves) && !coated && !f.wet),
        0, 0, 0, 0,
        belt?.r ?? 0, belt?.g ?? 0, belt?.b ?? 0, belt ? own_ + 1 : 0
      ], i * PLACES * 4);
      dress.needsUpdate = true;
      Object.assign(people[i], { tall: look?.high ?? 1, wide: look?.wide ?? 1, woman: Boolean(look && who.woman), shirt: Boolean(look?.shirt), helmet, borrowed: Boolean(look?.own), roofed: lit, stands: look?.stands ?? 0 });
      moved = true;
    },
    drench(i, wet, foam, damp) {
      const k = (i * PLACES + 10) * 4;
      // Not for a change nobody would see.
      if (Math.abs(colours[k] - wet) + Math.abs(colours[k + 1] - foam) + Math.abs(colours[k + 2] - damp) < 0.012) return;
      colours[k] = wet;
      colours[k + 1] = foam;
      colours[k + 2] = damp;
      dress.needsUpdate = true;
    },
    chest(i, to) {
      const k = (i * WIDE + CHEST * 3) * 4;
      const e = to.elements;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = store[k + r * 4 + c];
    },
    skull(i, to) {
      const k = (i * WIDE + SKULL * 3) * 4;
      const e = to.elements;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = store[k + r * 4 + c];
    },
    fist(i, to) {
      const k = (i * WIDE + FIST * 3) * 4;
      const e = to.elements;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = store[k + r * 4 + c];
    },
    blot(x, y, z, wide, deep, dark) {
      if (set_ >= EXTRA) return;
      const o = set_++ * 8;
      extra[o] = x;
      extra[o + 1] = y;
      extra[o + 2] = z;
      extra[o + 4] = wide;
      extra[o + 5] = deep;
      extra[o + 6] = dark;
    },
    flush(eye, sight = 1e9, close = 26, sunlit) {
      const now = performance.now();
      beat = clamp((now - last) / 1000, 1 / 144, 1 / 24);
      last = now;
      laid = 0;
      order.length = 0;
      // Through a long lens somebody far off is as large as somebody near.
      const view = eye && f.view;
      const wide_ = view ? 1 / view.projectionMatrix.elements[0] : 1;
      const tall_ = view ? 1 / view.projectionMatrix.elements[5] : 1;
      const lens = view ? clamp(tall_ / 0.42, 0.45, 1.2) : 1;
      if (view) seenBy.multiplyMatrices(view.matrixWorldInverse, group.matrixWorld);
      for (let i = 0; i < count; i++) {
        range[i] = eye ? hypot(at[i * 3] - eye.x, at[i * 3 + 1] - eye.y, at[i * 3 + 2] - eye.z) : 0;
        // Whoever is out of the picture has to be a good deal nearer than those in it.
        aside[i] = 0;
        if (view && range[i] > 1) {
          spotted.set(at[i * 3], at[i * 3 + 1] + 0.9, at[i * 3 + 2]).applyMatrix4(seenBy);
          const room = 0.5 + 0.35 * Number(full[i] > 0);
          if (spotted.z > room || Math.abs(spotted.x) > -spotted.z * wide_ + room || Math.abs(spotted.y) > -spotted.z * tall_ + 0.9 + room) aside[i] = 6;
        }
        // Nor does a back need as many triangles as a face.
        if (view && Math.cos(people[i].tail) * (eye.x - at[i * 3]) + Math.sin(people[i].tail) * (eye.z - at[i * 3 + 2]) < 0) aside[i] += 1.5;
        first[i] = range[i] + aside[i] - Math.min(1, full[i]);
        if (range[i] - Math.min(1, full[i]) < close) order.push(i);
      }
      // Where only so many can be drawn in full, it is the nearest of those in the picture.
      if (order.length > f.most) order.sort(nearer).length = f.most;
      drawn.fill(0);
      for (const i of order) drawn[i] = (range[i] + aside[i]) * lens - 0.6 * Number(full[i] === 2) < MIDDLING ? 2 : 1;
      full.set(drawn);
      for (let k = 0; k < all.length; k++) all[k].n = 0;
      const { far, wee } = layers;
      // 0 for those drawn in full, 1 for the others the sun's shadow map can reach, 2 for the rest, and 3 for whoever is too far away; whoever is under a roof is hidden by its pillars from much less far.
      for (let i = 0; i < count; i++) {
        reached[i] = Number(!people[i].roofed && (!sunlit || hypot(at[i * 3] - sunlit.x, at[i * 3 + 1] - sunlit.y, at[i * 3 + 2] - sunlit.z) < (small ? 72 : 90)));
        kinds[i] = range[i] > (people[i].roofed ? sight * 0.4 : sight) ? 3 : full[i] ? 0 : 2 - reached[i];
        // A phone draws nobody for nothing: out of the picture, with no shadow in it either, and too far off for the mirrors.
        if (small && kinds[i] === 2 && aside[i] >= 6) kinds[i] = 3;
      }
      // One shape throws everybody's shadow, so it is also laid down for those drawn as another, marked by a half as nothing but a shadow. Those the
      // shadow map can reach come first, and it is given no others when told where it lies.
      seen = false;
      for (let kind = 0; kind < 3; kind++) {
        for (let i = 0; i < count; i++) {
          if (kinds[i] !== kind) continue;
          if (range[i] < 70) for (let q = 0; q < 3; q++) put(feet, (i * 3 + q) * 8);
          const light = full[i] ? null : small && range[i] * lens > WEE ? wee : far;
          if (light !== throws && shadows && reached[i]) throws.rows.array[throws.n++] = i + 0.5;
          if (light) {
            light.rows.array[light.n++] = i;
            seen ||= light === throws;
          } else {
            const fits = full[i] === 2 ? whole : middling;
            const worn = people[i].shirt ? fits.shirt : fits.suit;
            worn.rows.array[worn.n++] = i;
            if (!people[i].helmet) fits.head.rows.array[fits.head.n++] = i;
          }
        }
        if (kind === 1) lit = throws.n;
      }
      let any = 0;
      for (let k = 0; k < all.length; k++) {
        const l = all[k];
        l.g.instanceCount = l.n;
        l.m.visible = l.n > 0;
        if (l.n) l.rows.needsUpdate = true;
        any += l.n;
      }
      // Nothing goes to the card for people nobody can see, or who have not stirred.
      if (moved && any) {
        bones.needsUpdate = true;
        moved = false;
      }
      for (let k = 0; k < set_; k++) put(extra, k * 8);
      set_ = 0;
      under.instanceCount = laid;
      patches.visible = laid > 0;
      if (laid) spot.needsUpdate = size.needsUpdate = true;
    },
    dispose() {
      for (const l of all) {
        // What it shares stays, or three would take it off the card from under the others.
        l.g.index = null;
        for (const k in l.g.attributes) if (k !== 'aRow') delete l.g.attributes[k];
        l.g.dispose();
      }
      for (const o of [bones, dress, names, overalls, shirts, afar, heads, depth, under, dim]) o.dispose();
    }
  };
}
