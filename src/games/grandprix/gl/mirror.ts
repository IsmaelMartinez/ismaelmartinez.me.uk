/**
 * What is behind the car, for the mirrors: a second, smaller look at the same
 * scene from the driver's shoulders. It is drawn every other frame, which at
 * that size nobody can tell, or a third of it at a time on a phone, and hardly
 * at all while no mirror can be seen.
 */
import * as THREE from 'three';
import { LIGHT } from './post';
import { hanging, REAR_ASPECT } from '../layout';
import type { Racer } from '../race';

export { hanging, REAR_ASPECT };

/** Metres aside to a metre back that a driver on the way out of the pits turns the mirrors to the circuit. */
export const GLANCE = 0.23;

/** Points the mirrors' camera back from a car on a road that climbs by `slope`, over a shoulder by `glance`. */
export function aimed(camera: THREE.PerspectiveCamera, c: { x: number; y: number; z: number; a: number }, slope: number, glance: number): void {
  const cos = Math.cos(c.a), sin = Math.sin(c.a);
  // Neck stretched as well, to see over a barrier, and what is there looked at a little closer.
  const over = Math.abs(glance);
  const aside = 30 * GLANCE * glance;
  const fov = 17 - 3 * over;
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.position.set(c.x - cos * 0.4, c.y + 1.02 + 0.45 * over, c.z - sin * 0.4);
  camera.lookAt(c.x - cos * 30 - sin * aside, c.y + 0.75 + 0.3 * over - slope * 30, c.z - sin * 30 + cos * aside);
}

/** Half of what stands there, the other half, and then whatever moves. */
export const PARTS = 3;
export type Light = (from: THREE.Vector3 | null, sharp: number, part: number) => void;

export interface Rear {
  texture: THREE.Texture;
  /** To a dot of it. */
  samples: number;
  /** Draws it, `every` so many frames. `own` is the player's car, which would fill the glass. `glance`, from -1 to 1, is a look over a shoulder: the left one, or the right.
   * With `light` it is made a part at a time, `PARTS` frames running, and shown when all of it is there, or one frame in a few would be half as
   * long again as the rest: it is told which part is about to be drawn, where from and how many dots a metre has from a metre away, and null after it. `apart`: how many frames from one part to the next. */
  draw(scene: THREE.Scene, c: Racer, slope: number, own: { visible: boolean }, every: number, glance?: number, light?: Light | null, apart?: number): void;
  dispose(): void;
}

export function createRear(renderer: THREE.WebGLRenderer, width: number, far = 900): Rear {
  const target = new THREE.WebGLRenderTarget(width, Math.round(width / REAR_ASPECT), { ...LIGHT, samples: width > 500 ? 4 : 0 });
  const camera = new THREE.PerspectiveCamera(17, REAR_ASPECT, 0.3, far);
  /** Where a mirror made in parts is put together, out of sight. */
  let work: THREE.WebGLRenderTarget | null = null;
  let part = 0;
  let turn = 0;
  return {
    texture: target.texture,
    samples: target.samples,
    draw(scene, c, slope, own, every, glance = 0, light = null, apart = 1) {
      // Once begun it is finished, however often it is wanted.
      if (turn++ % (part ? apart : light ? Math.max(every, apart) : every)) return;
      // What stands there is seen from one place, both halves, and what moves from where the car is by then.
      if (part !== 1) aimed(camera, c, slope, glance);
      if (light) work ??= target.clone();
      const shadows = renderer.shadowMap.autoUpdate;
      const seen = own.visible;
      own.visible = false;
      renderer.shadowMap.autoUpdate = false;
      const clears = renderer.autoClear;
      renderer.autoClear = part === 0;
      renderer.setRenderTarget(light ? work : target);
      const sharp = target.height / 2 / Math.tan((camera.fov * Math.PI) / 360);
      light?.(camera.position, sharp, part);
      try {
        renderer.render(scene, camera);
      } finally {
        // Back before anybody is told that it is over: the field's wheels and soft shadows are put together again there, the car's own among them.
        own.visible = seen;
        light?.(null, sharp, part);
        renderer.autoClear = clears;
      }
      if (light) {
        part = (part + 1) % PARTS;
        if (!part) {
          renderer.initRenderTarget(target);
          renderer.copyTextureToTexture(work!.texture, target.texture);
        }
      }
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadows;
    },
    dispose() {
      target.dispose();
      work?.dispose();
    }
  };
}

/** The glass on the car: a flat picture, marked so that it never smears like the rest of the player's car, and a hair above it (see post.ts), so that the figures on it are left as sharp as they are. */
export const mirrorGlass = (texture: THREE.Texture): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: texture } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vQ; void main(){ vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // From outside the whole of it is a few dots, which would each pick out one place of it and swarm: there it is made of all that lies under them.
    fragmentShader: `uniform sampler2D map; varying vec2 vQ;
      void main(){
        vec2 dot_ = fwidth(vQ);
        vec3 seen = vec3(0.0);
        if (max(dot_.x * float(textureSize(map, 0).x), dot_.y * float(textureSize(map, 0).y)) < 2.5) seen = texture2D(map, vQ).rgb;
        else for (int k = 0; k < 36; k++) seen += min(texture2D(map, clamp(vQ + (vec2(float(k % 6), float(k / 6)) / 5.0 - 0.5) * 1.6 * dot_, 0.0, 1.0)).rgb, vec3(2.0)) / 36.0;
        gl_FragColor = vec4(seen * vec3(0.86, 0.9, 0.94), 0.01);
      }`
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
