/**
 * What a wet road shows of the world above it: the scene drawn once more from
 * under the road, as if the tarmac by the car were a flat mirror. The road's
 * own material does the rest, blurring it by how much water there is and
 * letting go of it where the ground leaves the plane of the mirror.
 */
import * as THREE from 'three';
import { LIGHT } from './post';
import { sampleAt, type Track } from '../track';
import type { Racer } from '../race';
import type { Surfaces } from './materials';

/** Metres from the eye beyond which a car is not in the reflections: its wheels are drawn apart from it, so `cars.ts` has to know. */
export const REFLECTED = 110;

/** The uniforms the road reads. `on` is nought while there is nothing to show. */
export interface ShineUniforms {
  shineMap: { value: THREE.Texture | null };
  shineMat: { value: THREE.Matrix4 };
  shinePlane: { value: THREE.Vector4 };
  shineOn: { value: number };
}

export type Reflected = (from: THREE.Vector3 | null) => void;

export interface Shine {
  size(w: number, h: number): void;
  /** Whose circuit it is from now on: what of it does the reflecting, and what is only worth drawing when it is near, is looked up once and not in every frame. */
  of(world: THREE.Object3D, to: Surfaces): void;
  /** `skip` is left out of the picture: spray and rain would only fog it. `cars` puts the field in it as it is to be seen there, from where it is seen, and back again with null. */
  road(scene: THREE.Scene, eye: THREE.PerspectiveCamera, t: Track, c: Racer, to: Surfaces, cars: Reflected, skip: THREE.Object3D): void;
  /** The same for a lake or the sea at `level`. `lasts`: for how many frames one picture of it will do, as long as the eye goes on as it was going: the water finds its place in it by where it was taken from, so that it lies still in between. Not for a road, whose cars are seen in it at arm's length. */
  water(scene: THREE.Scene, eye: THREE.PerspectiveCamera, level: number, to: Surfaces, cars: Reflected, skip: THREE.Object3D, lasts?: number): void;
  dispose(): void;
}

/** How much wider than the picture one that is to last is taken, for what comes in at the edge meanwhile; and how far the eye may have gone and turned (its cosine) before it is a cut, or as good as one. */
const WIDER = 0.94;
const GONE = 6;
const TURNED = 0.998;

export function createShine(renderer: THREE.WebGLRenderer, share: number): Shine {
  const target = new THREE.WebGLRenderTarget(4, 4, { ...LIGHT, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const camera = new THREE.PerspectiveCamera();
  const n = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const from = new THREE.Vector3();
  const look = new THREE.Vector3();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const q = new THREE.Vector4();
  const ahead = new THREE.Vector3();
  const hidden: THREE.Object3D[] = [];
  /** Whose picture this is, how many more frames it will do for, and the eye it was taken with. */
  let whose: ShineUniforms | null = null;
  let left = 0;
  const taken = { at: new THREE.Vector3(), way: new THREE.Vector3(), level: 0, fov: 0 };
  /** The road and what lies beside it, the water, and whatever has a place of its own on the circuit. */
  let [ground, water, placed]: [THREE.Object3D[], THREE.Object3D[], THREE.Mesh[]] = [[], [], []];
  const hide = (o: THREE.Object3D): void => {
    if (!o.visible) return;
    o.visible = false;
    hidden.push(o);
  };
  /** Turned over in the mirror. */
  const flip = (v: THREE.Vector3): THREE.Vector3 => v.addScaledVector(n, -2 * v.dot(n));
  return {
    of(world, to) {
      whose = null;
      [ground, water, placed] = [[], [], []];
      const mirrors: unknown[] = [to.road, to.pits, to.ground, to.tufts, to.sward, to.kerb];
      world.traverse(o => {
        const { material: m, geometry: g } = o as THREE.Mesh;
        if (!m) return;
        if (mirrors.includes(m)) ground.push(o);
        if (m === to.water) water.push(o);
        // One that is never culled is placed by its shader, so its bounds say nothing of where it is.
        if (!o.matrixAutoUpdate && o.frustumCulled && g.boundingSphere && g.boundingSphere.radius < 900) placed.push(o as THREE.Mesh);
      });
    },
    size(w, h) {
      left = 0;
      target.setSize(Math.max(2, Math.round(w * share)), Math.max(2, Math.round(h * share)));
    },
    road(scene, eye, t, c, to, cars, skip) {
      const { i, s: at, d } = c.place;
      const bank = sampleAt(t, t.bank, at);
      const grade = sampleAt(t, t.grade, at);
      const tx = t.tx[i];
      const tz = t.tz[i];
      // The road's own plane under the car: it climbs with the grade and leans with the camber.
      n.set(-tx * grade - tz * bank, 1, -tz * grade + tx * bank).normalize();
      spot.set(c.x, sampleAt(t, t.y, at) - d * bank, c.z);
      // The ground is the mirror, so it is not in the picture; nor can the road read what is being drawn.
      reflect(scene, eye, to.shine, ground, cars, skip);
    },
    water(scene, eye, level, to, cars, skip, lasts = 1) {
      eye.getWorldDirection(ahead);
      if (whose === to.pond && left > 0 && level === taken.level && eye.fov === taken.fov && ahead.dot(taken.way) > TURNED && eye.position.distanceTo(taken.at) < GONE) {
        left--;
        whose.shineOn.value = 1;
        return;
      }
      taken.at.copy(eye.position);
      taken.way.copy(ahead);
      [taken.level, taken.fov] = [level, eye.fov];
      n.set(0, 1, 0);
      spot.set(eye.position.x, level, eye.position.z);
      reflect(scene, eye, to.pond, water, cars, skip, lasts > 1 ? WIDER : 1);
      if (whose) left = lasts - 1;
    },
    dispose() {
      target.dispose();
      [ground, water, placed] = [[], [], []];
    }
  };

  function reflect(scene: THREE.Scene, eye: THREE.PerspectiveCamera, u: ShineUniforms, mirror: THREE.Object3D[], cars: Reflected, skip: THREE.Object3D, wide = 1): void {
    whose = null;
    eye.updateMatrixWorld();
    from.setFromMatrixPosition(eye.matrixWorld);
    if (look.copy(from).sub(spot).dot(n) < 0.05) {
      u.shineOn.value = 0;
      return;
    }
    ahead.set(0, 0, -1).applyQuaternion(eye.quaternion);
    camera.up.set(0, 1, 0).applyQuaternion(eye.quaternion);
    flip(camera.up);
    camera.position.copy(from).addScaledVector(n, -2 * look.dot(n));
    camera.lookAt(look.copy(camera.position).add(flip(ahead)));
    camera.near = eye.near;
    camera.far = 900;
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(eye.projectionMatrix);
    camera.projectionMatrix.elements[0] *= wide;
    camera.projectionMatrix.elements[5] *= wide;
    u.shineMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    u.shinePlane.value.set(n.x, n.y, n.z, -spot.dot(n));

    // Everything under the road is cut away by leaning the near plane onto it (Lengyel).
    plane.setFromNormalAndCoplanarPoint(n, spot).applyMatrix4(camera.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = camera.projectionMatrix;
    const e = p.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;
    camera.projectionMatrixInverse.copy(p).invert();

    hidden.length = 0;
    hide(skip);
    cars(from);
    for (let k = 0; k < mirror.length; k++) hide(mirror[k]);
    // Nor is anything too far off to be made out in it.
    for (let k = 0; k < placed.length; k++) {
      const { center, radius } = placed[k].geometry.boundingSphere!;
      if (center.distanceTo(from) > 550 + radius) hide(placed[k]);
    }
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    u.shineMap.value = null;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = shadows;
    cars(null);
    for (let k = 0; k < hidden.length; k++) hidden[k].visible = true;
    u.shineMap.value = target.texture;
    u.shineOn.value = 1;
    whose = u;
  }
}
