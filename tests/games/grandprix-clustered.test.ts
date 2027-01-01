import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { clustered } from '../../src/games/grandprix/gl/bodies';

/** A strip of small squares, each in its own colour. */
function strip(colours: [number, number, number][]): THREE.BufferGeometry {
  const parts = { position: [] as number[], normal: [] as number[], color: [] as number[] };
  const index: number[] = [];
  colours.forEach((c, k) => {
    const at = parts.position.length / 3;
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      parts.position.push(k + x, y, 0);
      parts.normal.push(0, 0, 1);
      parts.color.push(...c);
    }
    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  });
  const g = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries(parts)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  g.setIndex(index);
  return g;
}

describe('a shape run together for the distance', () => {
  it('joins what is close and alike', () => {
    const g = clustered(strip([[1, 0, 0], [1, 0, 0]]), 1);
    expect(g.attributes.position.count).toBe(6);
    expect(g.index!.count).toBe(12);
    // Nothing is left of what is smaller than the cell.
    expect(clustered(strip([[1, 0, 0]]), 8).index!.count).toBe(0);
  });

  it('keeps paints apart whichever of their colours differs', () => {
    for (const other of [[0, 0, 0], [1, 1, 0], [1, 0, 1]] as [number, number, number][]) {
      const g = clustered(strip([[1, 0, 0], other]), 1);
      expect(g.attributes.position.count).toBe(8);
    }
  });
});
