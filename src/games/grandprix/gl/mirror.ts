/**
 * What is behind the car, for the mirrors: a second, smaller look at the same
 * scene from the driver's shoulders. It is drawn every other frame, which at
 * that size nobody can tell, and not at all while no mirror can be seen.
 */
import * as THREE from 'three';
import { LIGHT } from './post';
import type { Racer } from '../race';

/** Width over height of the whole rear view; each mirror on the car shows a little more than half of it. */
export const REAR_ASPECT = 4.2;

export interface Rear {
  texture: THREE.Texture;
  /** Draws it, `every` so many frames. `own` is the player's car, which would fill the glass. */
  draw(scene: THREE.Scene, c: Racer, slope: number, own: THREE.Object3D, every: number): void;
  dispose(): void;
}

export function createRear(renderer: THREE.WebGLRenderer, width: number, far = 900): Rear {
  const target = new THREE.WebGLRenderTarget(width, Math.round(width / REAR_ASPECT), { ...LIGHT, samples: width > 500 ? 4 : 0 });
  const camera = new THREE.PerspectiveCamera(17, REAR_ASPECT, 0.3, far);
  const at = new THREE.Vector3();
  let turn = 0;
  return {
    texture: target.texture,
    draw(scene, c, slope, own, every) {
      if (turn++ % every) return;
      const cos = Math.cos(c.a);
      const sin = Math.sin(c.a);
      camera.position.set(c.x - cos * 0.4, c.y + 1.02, c.z - sin * 0.4);
      camera.lookAt(at.set(c.x - cos * 30, c.y + 0.75 - slope * 30, c.z - sin * 30));
      const shadows = renderer.shadowMap.autoUpdate;
      const seen = own.visible;
      own.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadows;
      own.visible = seen;
    },
    dispose: () => target.dispose()
  };
}

/** The glass on the car: a flat picture, marked like the rest of the player's car so that it never smears. */
export const mirrorGlass = (texture: THREE.Texture): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: texture } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vQ; void main(){ vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vQ; void main(){ gl_FragColor = vec4(texture2D(map, vQ).rgb * vec3(0.86, 0.9, 0.94), 0.0); }'
  });

/** Lays the rear view across a pair of mirrors: the outer edge of each is its own side's, and the inner ones overlap. */
export function mirrorUv(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  let inner = Infinity;
  let outer = 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < p.count; i++) {
    inner = Math.min(inner, Math.abs(p.getZ(i)));
    outer = Math.max(outer, Math.abs(p.getZ(i)));
    lo = Math.min(lo, p.getY(i));
    hi = Math.max(hi, p.getY(i));
  }
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const f = ((Math.abs(p.getZ(i)) - inner) / (outer - inner)) * 0.58;
    uv[i * 2] = p.getZ(i) < 0 ? 0.42 + f : 0.58 - f;
    uv[i * 2 + 1] = (p.getY(i) - lo) / (hi - lo);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
