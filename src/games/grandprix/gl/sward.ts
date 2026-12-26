/**
 * The grass within a few metres of the camera, blade by blade.
 *
 * Tufts stand on a grid fixed to the ground, and only the part of that grid
 * round the camera exists: a tuft's slot is its place on the grid modulo the
 * size of the window, so moving on replaces the rows left behind and touches
 * nothing else.
 */
import * as THREE from 'three';

/** Metres between tufts. */
const CELL = 0.3;

export interface Sward {
  mesh: THREE.Mesh;
  update(camera: THREE.Camera): void;
  dispose(): void;
}

/** `ground` gives the height where grass grows, and null anywhere else. */
export function createSward(material: THREE.Material, focus: THREE.Vector4, across: number, ground: (x: number, z: number) => number | null): Sward {
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, quad.getAttribute(k));
  const spots = new Float32Array(across * across * 4);
  const at = new THREE.InstancedBufferAttribute(spots, 4);
  at.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aTuft', at);
  geo.instanceCount = across * across;
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  const forward = new THREE.Vector3();
  let a0 = NaN;
  let b0 = NaN;
  const mod = (v: number): number => ((v % across) + across) % across;
  const chance = (a: number, b: number, k: number): number => {
    const v = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const plant = (a: number, b: number): void => {
    const o = (mod(b) * across + mod(a)) * 4;
    const x = (a + chance(a, b, 1)) * CELL;
    const z = (b + chance(a, b, 2)) * CELL;
    const y = ground(x, z);
    spots[o] = x;
    spots[o + 1] = y === null ? 0 : y - 0.012;
    spots[o + 2] = z;
    spots[o + 3] = y === null ? 0 : 0.055 + 0.085 * chance(a, b, 3) ** 1.6;
  };
  return {
    mesh,
    update(camera) {
      camera.getWorldDirection(forward);
      const lead = across * CELL * 0.3;
      const flat = Math.hypot(forward.x, forward.z) || 1;
      const cx = camera.position.x + (forward.x / flat) * lead;
      const cz = camera.position.z + (forward.z / flat) * lead;
      focus.set(cx, cz, across * CELL * 0.5, 0);
      const a1 = Math.floor(cx / CELL) - (across >> 1);
      const b1 = Math.floor(cz / CELL) - (across >> 1);
      if (a1 === a0 && b1 === b0) return;
      const fresh = !(Math.abs(a1 - a0) < across && Math.abs(b1 - b0) < across);
      for (let b = b1; b < b1 + across; b++) {
        const row = fresh || b < b0 || b >= b0 + across;
        for (let a = a1; a < a1 + across; a++) {
          if (row || a < a0 || a >= a0 + across) plant(a, b);
          else if (a === a0 && a0 + across > a1) a = Math.min(a1 + across, a0 + across) - 1;
        }
      }
      a0 = a1;
      b0 = b1;
      at.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      quad.dispose();
    }
  };
}
