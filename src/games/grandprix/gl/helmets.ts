/**
 * A design for each driver. One is a list of patches on a ball, the last on top, and a patch says of any place on it how far
 * inside its own edge that is, so that every line comes out clean and nothing pinches at the crown. The sheet goes once round
 * the head with its seam at the back, and has the visor along its foot.
 */
import * as THREE from 'three';
import type { Driver } from '../teams';
import { painted } from './slim';
import { squash } from './squash';

/** A place on the helmet: a direction from the middle of it (x ahead, y up, z to the right), and the same as angles, nought ahead. */
interface Place { x: number; y: number; z: number; round: number; up: number }
type Patch = readonly [ink: string, inside: (p: Place) => number];

const band = (at: number, half: number) => ({ up }: Place): number => half - Math.abs(up - at);
/** The same patch with a thin line of another colour round it. */
const edged = (line: string, wide: number, [ink, inside]: Patch): Patch[] => [[line, p => inside(p) + wide], [ink, inside]];
/** How far into the nearer of `n` even teeth an angle is, 0 at the edge of one to 1 in the middle. */
const teeth = (a: number, n: number): number => 1 - 2 * Math.abs((((a * n) / (Math.PI * 2)) % 1 + 1) % 1 - 0.5) * 1;
/** A star or a burst from the crown: `n` points, out to `far` and back to `near`. */
const burst = (n: number, near: number, far: number) => ({ round, up }: Place): number => (near + (far - near) * teeth(round, n) - (Math.PI / 2 - up)) * 0.6;
const all = (...of: ((p: Place) => number)[]) => (p: Place): number => Math.min(...of.map(f => f(p)));
const any = (...of: ((p: Place) => number)[]) => (p: Place): number => Math.max(...of.map(f => f(p)));
/** A drop on its side over the ear, the tail towards the back. */
const drop = (r: number, at = -0.05) => ({ x, y, z }: Place): number => {
  const [a, b] = [x + 0.12, y - at];
  return Math.abs(z) < 0.35 ? -1 : r * (a > 0 ? 1 : Math.max(0.02, 1 + a * 0.95)) - Math.hypot(a > 0 ? a : 0, b);
};
/** Feathers swept back from the visor, one above the other. */
const feathers = (n: number) => ({ x, y, z }: Place): number => {
  const row = (y + 0.35) * n * 0.75 + (x - 0.4) * 0.8;
  const in_ = 0.5 - Math.abs(row - Math.floor(row) - 0.5) - Math.max(0, 0.42 - x) * 0.16;
  return Math.min(in_ * 0.42 - 0.05, 0.42 - x, Math.abs(z) - 0.2, x + 0.85, y + 0.5);
};

const DESIGNS: Record<string, (shell: string, second: string) => Patch[]> = {
  // A broad cream spiral that winds up into an orange crown.
  serra: (_, b) => [...edged('#e8742a', 0.045, [b, ({ round, up }) => 0.24 - Math.abs((((round / (Math.PI * 2)) * 1.15 + up + 9) % 1.15) - 0.575)]), ['#e8742a', p => p.up - 1.12]],
  hauser: (_, b) => [...edged('#c79a34', 0.03, [b, feathers(3)]), [b, p => p.up - 1.2], ['#c79a34', band(1.15, 0.022)]],
  marsden: (_, b) => [[b, band(1.22, 0.09)], [b, band(0.93, 0.06)], [b, band(0.70, 0.035)], [b, band(-0.42, 0.07)], ['#f1efe9', band(-0.31, 0.02)]],
  patrone: (_, b) => [[b, ({ z }) => 0.17 - Math.abs(z)], ['#e9e7e1', ({ z }) => 0.10 - Math.abs(z)], ['#d1452b', ({ z }) => 0.045 - Math.abs(z)], [b, all(({ z }) => 0.055 - Math.abs(Math.abs(z) - 0.42), ({ y }) => y - 0.05)], [b, band(-0.5, 0.12)]],
  proulx: (_, b) => [...edged('#b8265a', 0.04, [b, burst(5, 0.30, 1.05)]), ['#b8265a', band(-0.36, 0.022)], [b, p => -0.42 - p.up]],
  alessi: (_, b) => [[b, burst(14, 0.15, 1.18)], ['#16181d', burst(14, 0.02, 0.72)], ['#f4e3c4', p => p.up - 1.36], [b, band(-0.42, 0.03)]],
  keller: (_, b) => [
    [b, ({ round, up }) => { const [a, c] = [(round + 7) / 0.196, (up - 0.52) / 0.15]; return Math.abs(c) > 1 ? -1 : (((Math.floor(a) + Math.floor(c + 8)) % 2 ? 1 : -1) * Math.min(Math.abs(a - Math.round(a)) * 0.196, c - Math.floor(c) < 0.5 ? (c - Math.floor(c)) * 0.15 : 0.15 - (c - Math.floor(c)) * 0.15)); }],
    ['#d03a24', band(0.71, 0.028)], ['#d03a24', band(0.33, 0.028)], [b, p => -0.44 - p.up]
  ],
  picard: (_, b) => [[b, ({ z }) => z], ['#1c4f9c', ({ z }) => 0.045 - Math.abs(z)], ['#1c4f9c', band(-0.42, 0.05)]],
  naka: (_, b) => [...edged('#17181c', 0.028, [b, ({ x, y, z }) => 0.36 - Math.hypot(x + 0.18, y - 0.26) - (Math.abs(z) < 0.3 ? 1 : 0)]), ['#17181c', all(({ x, y }) => 0.022 - Math.abs(y - 0.26 + (x + 0.18) * 0.12), ({ x }) => -0.5 - x)], [b, band(-0.44, 0.06)]],
  moden: (_, b) => [...edged('#f1efe9', 0.035, [b, drop(0.33, 0.12)]), [b, all(({ z }) => 0.10 - Math.abs(z), ({ y }) => y)]],
  boutet: (_, b) => [...edged('#f3e8d2', 0.04, [b, ({ round, up }) => up - 0.62 - 0.17 * Math.sin(round * 4)]), ['#e64a19', ({ round, up }) => up - 1.02 - 0.12 * Math.sin(round * 4 + 1)], [b, ({ round, up }) => -0.32 - up - 0.05 * Math.sin(round * 4)]],
  comte: (_, b) => [[b, ({ round, up }) => (0.62 - 0.42 * teeth(round, 9) - up) * 0.55], ['#12305f', ({ round, up }) => (0.30 - 0.34 * teeth(round + 0.3, 9) - up) * 0.55], ['#f0b52a', p => p.up - 1.24]],
  cesari: (_, b) => [[b, ({ round, up }) => { const a = 0.5 - Math.abs((((round / 0.449) % 1) + 1) % 1 - 0.5); const c = 0.5 - Math.abs((((up + 0.15) / 0.62) % 1 + 1) % 1 - 0.5); return up > 1.09 ? -1 : (a + c - 0.5) * 0.3; }], ['#15161a', band(1.12, 0.035)], ['#d7a92f', p => p.up - 1.16]],
  gachon: (_, b) => [[b, ({ x, up }) => 0.02 - Math.abs(up - 0.42 - x * 0.22)], [b, all(({ x, up }) => 0.012 - Math.abs(up - 0.34 - x * 0.22), ({ x }) => -x)], [b, all(drop(0.10, 0.02), ({ z }) => z)]],
  martin: (_, b) => [[b, any(...[0, 0.36, 0.72].map(at => ({ z }: Place) => 0.085 - Math.abs(Math.abs(z) - at)))], ['#f3efe2', band(-0.42, 0.03)]],
  morbi: (_, b) => [...edged('#0b2f3a', 0.03, [b, all(({ x, y, z }) => (0.52 - Math.abs(z) + x * 0.4) * 0.8 - (y < 0 ? 1 : 0), ({ up }) => up - 0.36)]), ['#e8742a', all(({ z }) => 0.05 - Math.abs(z), ({ up }) => up - 0.2)], [b, band(-0.42, 0.05)]],
  you: (_, b) => [...edged('#15161a', 0.03, [b, ({ round, up }) => 0.13 - Math.abs(up - 0.86 + 0.30 * Math.abs(round) / Math.PI)]), ...edged('#15161a', 0.03, [b, ({ round, up }) => 0.05 - Math.abs(up - 0.50 + 0.30 * Math.abs(round) / Math.PI)]), [b, p => -0.36 - p.up]]
};
export const DESIGNED = Object.keys(DESIGNS);

/** How much of the sheet the visor has, along the foot of it, and how far round the front it goes, either way. */
export const VISOR = 0.25;
const ROUND = 1.62;
/** From the crown down to where the collar hides the rest. */
const [CROWN, HEM] = [Math.PI / 2, -0.98];

/** The colour of a helmet at a place on it, as rgb from 0 to 1. `dot` is how wide one texel is there, as an angle. */
export function lidAt(d: Pick<Driver, 'id' | 'helmet'>): (round: number, up: number, dot: number) => [number, number, number] {
  const at = inked(d);
  return (round, up, dot) => {
    const c = Math.cos(up);
    const out: [number, number, number] = [0, 0, 0];
    at({ x: Math.cos(round) * c, y: Math.sin(up), z: Math.sin(round) * c, round, up }, dot, out);
    return out;
  };
}

/** The same without anything made on the way: a sheet asks a hundred thousand times. */
function inked(d: Pick<Driver, 'id' | 'helmet'>): (p: Place, dot: number, out: [number, number, number]) => void {
  const [shell, second] = d.helmet;
  const hex = (c: string): [number, number, number] => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16) / 255) as [number, number, number];
  const patches = (DESIGNS[d.id] ?? DESIGNS.you)(shell, second).map(([ink, inside]) => ({ ink: hex(ink), inside }));
  const base = hex(shell);
  return (p, dot, out) => {
    for (let k = 0; k < 3; k++) out[k] = base[k];
    for (let n = 0; n < patches.length; n++) {
      const { ink, inside } = patches[n];
      const a = Math.min(1, Math.max(0, inside(p) / dot + 0.5));
      if (a) for (let k = 0; k < 3; k++) out[k] += (ink[k] - out[k]) * a;
    }
  };
}

/** `name` is the backer on the strip along the top of the visor. */
export function helmet(d: Pick<Driver, 'id' | 'helmet'>, name: string, wide: number): THREE.Texture {
  const tall = wide / 2;
  const rows = tall * (1 - VISOR);
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = tall;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  const image = c.createImageData(wide, rows);
  const at = inked(d);
  const dot = (Math.PI * 2) / wide;
  const round = Float64Array.from({ length: wide }, (_, u) => (0.5 - (u + 0.5) / wide) * Math.PI * 2);
  const [cos, sin] = [round.map(Math.cos), round.map(Math.sin)];
  const p: Place = { x: 0, y: 0, z: 0, round: 0, up: 0 };
  const rgb: [number, number, number] = [0, 0, 0];
  for (let v = 0, i = 0; v < rows; v++) {
    p.up = CROWN + ((v + 0.5) / rows) * (HEM - CROWN);
    p.y = Math.sin(p.up);
    const c = Math.cos(p.up);
    for (let u = 0; u < wide; u++, i += 4) {
      p.round = round[u];
      p.x = cos[u] * c;
      p.z = sin[u] * c;
      at(p, dot, rgb);
      for (let k = 0; k < 3; k++) image.data[i + k] = rgb[k] * 255;
      image.data[i + 3] = 255;
    }
  }
  c.putImageData(image, 0, 0);
  // The visor: dark, a little warmer towards the foot; a strip over it with a name, and the tab of a tear-off at one end.
  const [top, high] = [rows + 1, tall - rows - 1];
  const g = c.createLinearGradient(0, top, 0, tall);
  g.addColorStop(0, '#0e0f16');
  g.addColorStop(0.55, '#17141c');
  g.addColorStop(1, '#2c1d16');
  c.fillStyle = g;
  c.fillRect(0, rows, wide, tall - rows);
  const [shell, second] = d.helmet;
  const pale = (s: string): number => 0.3 * parseInt(s.slice(1, 3), 16) + 0.59 * parseInt(s.slice(3, 5), 16) + 0.11 * parseInt(s.slice(5, 7), 16);
  const [ground, ink] = pale(shell) < pale(second) ? [shell, second] : [second, shell];
  c.fillStyle = ground;
  c.fillRect(0, top, wide, high * 0.42);
  c.fillStyle = ink;
  c.font = `800 ${wide * 0.07}px "Barlow Condensed", "Arial Narrow", Impact, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.save();
  c.translate(wide / 2, top + high * 0.265); // Clear of the seal, which hides the top of the strip.
  c.scale(1.05, 0.5);
  c.fillText(name, 0, 0);
  c.restore();
  c.fillStyle = '#c9cdd2';
  c.fillRect(wide * 0.10, top + high * 0.54, wide * 0.022, high * 0.2);
  const t = painted(new THREE.CanvasTexture(canvas));
  t.flipY = false;
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return squash(t);
}

const middle = (g: THREE.BufferGeometry): THREE.Vector3 => {
  g.computeBoundingBox();
  return g.boundingBox!.getCenter(new THREE.Vector3());
};

/** Lays the sheet round a helmet. Where a triangle lies across the seam at the back, its far corners are had twice. */
export function wrapHelmet(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const [p, n] = [source.getAttribute('position'), source.getAttribute('normal')];
  const c = middle(source);
  const uv: number[] = [];
  const from: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) - c.x, p.getY(i) - c.y, p.getZ(i) - c.z];
    const up = Math.asin(Math.min(1, Math.max(-1, y / (Math.hypot(x, y, z) || 1))));
    uv.push(0.5 - Math.atan2(z, x) / (Math.PI * 2), Math.min(0.998, (CROWN - up) / (CROWN - HEM)) * (1 - VISOR));
    from.push(i);
  }
  const index = source.index ? [...source.index.array] : from.slice();
  const twin = new Map<number, number>();
  for (let k = 0; k < index.length; k += 3) {
    const us = [0, 1, 2].map(q => uv[index[k + q] * 2]);
    if (Math.max(...us) - Math.min(...us) < 0.5) continue;
    for (let q = 0; q < 3; q++) if (us[q] < 0.5) {
      const i = index[k + q];
      if (!twin.has(i)) {
        twin.set(i, from.length);
        from.push(from[i]);
        uv.push(uv[i * 2] + 1, uv[i * 2 + 1]);
      }
      index[k + q] = twin.get(i)!;
    }
  }
  return shaped(from, p, n, uv, index);
}

/** The visor's own part of the sheet, stretched over it. */
export function wrapVisor(source: THREE.BufferGeometry, of: THREE.BufferGeometry): THREE.BufferGeometry {
  const [p, n] = [source.getAttribute('position'), source.getAttribute('normal')];
  const c = middle(of);
  source.computeBoundingBox();
  const { min, max } = source.boundingBox!;
  const uv: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const round = Math.atan2(p.getZ(i) - c.z, p.getX(i) - c.x);
    uv.push(Math.min(0.999, Math.max(0.001, 0.5 - round / (ROUND * 2))), 1 - VISOR + 0.012 + ((max.y - p.getY(i)) / (max.y - min.y)) * (VISOR - 0.018));
  }
  return shaped(Array.from({ length: p.count }, (_, i) => i), p, n, uv, source.index ? [...source.index.array] : Array.from({ length: p.count }, (_, i) => i));
}

type Numbers = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
function shaped(from: number[], p: Numbers, n: Numbers, uv: number[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, a] of [['position', p], ['normal', n]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(from.flatMap(i => [a.getX(i), a.getY(i), a.getZ(i)]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
