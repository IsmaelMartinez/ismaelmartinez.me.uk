/**
 * What comes off each team's car: the cover of its engine with what is under it, a wing as it is after an accident, and the stub of one that has gone.
 * All of it is cut out of the car's own shapes.
 */
import * as THREE from 'three';
import { coverOff, cut, lined } from './cover';
import { drained, sent, settled } from './slim';
import { crumpled, NOSE, STUB, TAIL, type P3 } from '../change';
import type { TeamId } from '../teams';
import { clamp } from '../../engine/math';

type End = 'nose' | 'tail';
/** In the paint, and in everything else. */
type Halves = (THREE.BufferGeometry | null)[];
export interface Pieces {
  cover: { shell: THREE.BufferGeometry; lining: THREE.BufferGeometry; box: THREE.BufferGeometry };
  bent: Record<End, Halves>;
  torn: Record<End, Halves>;
}
type Shapes = (kind: 'paint' | 'rest', name: string) => THREE.BufferGeometry | null;

/** `side`: that of the road that the pits are on, which is the side a wing is bent to. */
export function piecesOf(team: TeamId, side: number, shape: Shapes): Pieces {
  const both = <T,>(of: (name: End) => T): Record<End, T> => ({ nose: of('nose'), tail: of('tail') });
  const shell = coverOff(shape('paint', `body_${team}`)!);
  const bent = both(name => (['paint', 'rest'] as const).map(kind => crushed(name, shape(kind, `${name}_${team}`), side)));
  const torn = both(name => bent[name].map(g => g && stub(name, g, side)));
  const all: Pieces = { cover: { shell, ...lined(shell) }, bent, torn };
  // All that is made of another is made by now.
  each(all, sent);
  return all;
}
/** All its shapes, one by one. */
export const each = ({ cover, bent, torn }: Pieces, to: (g: THREE.BufferGeometry) => void): void =>
  [...Object.values(cover), ...bent.nose, ...bent.tail, ...torn.nose, ...torn.tail].forEach(g => g && to(g));

const middle = (name: End): P3 => (name === 'nose' ? NOSE : TAIL);

/** A wing as it comes out of an accident, paint and all the rest. */
function crushed(name: End, g: THREE.BufferGeometry | null, side: number): THREE.BufferGeometry | null {
  if (!g) return null;
  const b = g.clone();
  const mid = middle(name);
  const from = b.getAttribute('position');
  const at = new Float32Array(from.count * 3);
  const c = b.getAttribute('color');
  // As wide as it was: with three where the paint has four it would be another shader, compiled in the middle of a race.
  const wide = c.itemSize;
  const shade = new THREE.BufferAttribute(new (c.array.constructor as Uint8ArrayConstructor)(from.count * wide), wide, c.normalized);
  for (let k = 0; k < from.count; k++) {
    const p: P3 = [from.getX(k) - mid[0], from.getY(k) - mid[1], (from.getZ(k) - mid[2]) * side];
    const q = crumpled(name, p);
    at.set([q[0] + mid[0], q[1] + mid[1], q[2] * side + mid[2]], k * 3);
    // Scraped and blackened, more so towards the end that took it.
    const far = clamp((-p[2] - 0.1) / (name === 'nose' ? 0.6 : 0.36), 0, 1);
    const rub = 1 - far * (0.25 + 0.6 * Math.abs(Math.sin(p[0] * 31 + p[1] * 47 + p[2] * 23)));
    shade.setXYZW(k, c.getX(k) * rub, c.getY(k) * rub, c.getZ(k) * rub, c.getW(k));
  }
  for (const a of [from, c, b.getAttribute('normal')]) drained(a.array);
  b.setAttribute('position', new THREE.BufferAttribute(at, 3));
  b.setAttribute('color', shade);
  b.deleteAttribute('normal');
  b.computeVertexNormals();
  settled(b);
  return b;
}

/** What stays on the car of either, cut along the numbers the crew take hold of it by. */
function stub(name: End, g: THREE.BufferGeometry, side: number): THREE.BufferGeometry {
  const mid = middle(name);
  return cut(g, STUB[name].cuts.map(([[x, y, z], d]) => [[x, y, z * side], d + x * mid[0] + y * mid[1] + z * side * mid[2]] as const));
}
