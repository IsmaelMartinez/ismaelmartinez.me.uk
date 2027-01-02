/** The people of Super Paddock as they are drawn, without a page: their bodies and their recorded movement out of the files that ship, and where each of their bones has got to. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { expect, vi } from 'vitest';
import { createTroupe, handOf, loadShapes, loadTakes, WIDE, type Figure, type P3, type Pose, type Take } from '../../src/games/grandprix/gl/figure';
import type { Look } from '../../src/games/grandprix/gl/looks';

const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R'] as const;
export type Bone = (typeof BONES)[number];

const packed = (name: string): string => `data:application/octet-stream;base64,${readFileSync(new URL(`../../src/games/grandprix/assets/${name}.bin`, import.meta.url)).toString('base64')}`;
export async function readFigure(): Promise<Figure> {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const plain = new THREE.Texture();
  return { ...(await loadShapes(packed('crew'))), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, takes: await loadTakes(packed('takes')), most: 1e9 };
}

/** Somebody who wears a recording and stands at the height of `y`. */
export const wearing = (take: Take, y = 0): Pose => ({ x: 0, y, z: 0, a: 0, hip: 0.93, lean: 0, step: 0, run: 0, left: null, right: null, take, dt: 1 / 60 });

export function drawn(figure: Figure, looks: Look[]) {
  const people = createTroupe(figure, looks.length);
  const grey = new THREE.Color(0.2, 0.2, 0.2);
  looks.forEach((look, i) => people.wear(i, grey, grey, grey, 0, look));
  const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
  ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
  const store = s.uniforms.bones.value.image.data as Float32Array;
  /** Where a place on a bone is now, the place being told as on the figure at rest; without one it is where the bone begins. */
  const at = (i: number, bone: Bone, p: THREE.Vector3 = figure.rest[bone].from): THREE.Vector3 => {
    const o = i * WIDE * 4 + BONES.indexOf(bone) * 12;
    return new THREE.Vector3(...([0, 4, 8].map(r => store[o + r] * p.x + store[o + r + 1] * p.y + store[o + r + 2] * p.z + store[o + r + 3]) as P3));
  };
  const { wrist, along, palm } = handOf(figure);
  const middle = wrist.clone().addScaledVector(along, 0.09).addScaledVector(palm, 0.028);
  return {
    people, at,
    /** The middle of a palm. */
    palm: (i: number, side: 'L' | 'R'): THREE.Vector3 => at(i, `hand.${side}`, side === 'L' ? middle : middle.clone().setX(-middle.x))
  };
}

/** The camera is asked before the people are moved, so it has to be told how soon: what it then shows is what it would show after. */
export function asked(scene: { update(dt: number, eye: THREE.Vector3): void; view(camera: THREE.PerspectiveCamera, calm?: boolean, soon?: number): boolean }, lasts: number): void {
  const [before, after] = [0, 1].map(() => new THREE.PerspectiveCamera(40, 16 / 9));
  for (let t = 0; t < lasts; t += 1 / 60) {
    scene.view(before, false, 1 / 60);
    scene.update(1 / 60, new THREE.Vector3(0, 3, 30));
    scene.view(after);
    expect(before.position.distanceTo(after.position), t.toFixed(2)).toBeLessThan(1e-6);
  }
}
