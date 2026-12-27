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

export interface Shine {
  size(w: number, h: number): void;
  /** `others` are the cars, drawn when they are near. `skip` is left out of the picture: spray and rain would only fog it. */
  road(scene: THREE.Scene, eye: THREE.PerspectiveCamera, t: Track, c: Racer, to: Surfaces, others: THREE.Object3D[], skip: THREE.Object3D[]): void;
  /** The same for a lake or the sea at `level`. */
  water(scene: THREE.Scene, eye: THREE.PerspectiveCamera, level: number, to: Surfaces, others: THREE.Object3D[], skip: THREE.Object3D[]): void;
  dispose(): void;
}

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
  const hidden: THREE.Object3D[] = [];
  return {
    size(w, h) {
      target.setSize(Math.max(2, Math.round(w * share)), Math.max(2, Math.round(h * share)));
    },
    road(scene, eye, t, c, to, others, skip) {
      const { i, s: at, d } = c.place;
      const bank = sampleAt(t, t.bank, at);
      const grade = sampleAt(t, t.grade, at);
      const tx = t.tx[i];
      const tz = t.tz[i];
      // The road's own plane under the car: it climbs with the grade and leans with the camber.
      n.set(-tx * grade - tz * bank, 1, -tz * grade + tx * bank).normalize();
      spot.set(c.x, sampleAt(t, t.y, at) - d * bank, c.z);
      // The ground is the mirror, so it is not in the picture; nor can the road read what is being drawn.
      reflect(scene, eye, to.shine, m => m === to.road || m === to.pits || m === to.ground || m === to.tufts || m === to.sward || m === to.kerb, others, skip);
    },
    water(scene, eye, level, to, others, skip) {
      n.set(0, 1, 0);
      spot.set(eye.position.x, level, eye.position.z);
      reflect(scene, eye, to.pond, m => m === to.water, others, skip);
    },
    dispose: () => target.dispose()
  };

  function reflect(scene: THREE.Scene, eye: THREE.PerspectiveCamera, u: ShineUniforms, mirror: (m: unknown) => boolean, others: THREE.Object3D[], skip: THREE.Object3D[]): void {
      eye.updateMatrixWorld();
      from.setFromMatrixPosition(eye.matrixWorld);
      if (look.copy(from).sub(spot).dot(n) < 0.05) {
        u.shineOn.value = 0;
        return;
      }
      const flip = (v: THREE.Vector3): THREE.Vector3 => v.addScaledVector(n, -2 * v.dot(n));
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(eye.quaternion);
      camera.up.set(0, 1, 0).applyQuaternion(eye.quaternion);
      flip(camera.up);
      camera.position.copy(from).addScaledVector(n, -2 * look.dot(n));
      camera.lookAt(look.copy(camera.position).add(flip(ahead)));
      camera.near = eye.near;
      camera.far = 900;
      camera.updateMatrixWorld();
      camera.projectionMatrix.copy(eye.projectionMatrix);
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
      const hide = (o: THREE.Object3D): void => {
        if (o.visible) {
          o.visible = false;
          hidden.push(o);
        }
      };
      skip.forEach(hide);
      // Nor is anything too far off to be made out in it.
      for (const o of others) if (o.position.distanceToSquared(from) > REFLECTED ** 2) hide(o);
      const short: [THREE.InstancedMesh, number][] = [];
      scene.traverse(o => {
        const m = (o as THREE.Mesh).material;
        // The wheels of every car at once: those of the near ones come first.
        if (o.userData.close !== undefined) {
          const all = o as THREE.InstancedMesh;
          short.push([all, all.count]);
          all.count = o.userData.close as number;
        }
        if (mirror(m)) hide(o);
        // One that is never culled is placed by its shader, so its bounds say nothing of where it is.
        else if (m && !o.matrixAutoUpdate && o.frustumCulled) {
          const ball = (o as THREE.Mesh).geometry.boundingSphere;
          if (ball && ball.radius < 900 && ball.center.distanceTo(from) > 550 + ball.radius) hide(o);
        }
      });
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      u.shineMap.value = null;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadows;
      for (const o of hidden) o.visible = true;
      for (const [o, n] of short) o.count = n;
      u.shineMap.value = target.texture;
      u.shineOn.value = 1;
  }
}
