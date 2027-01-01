/**
 * A phone's shadow map in two layers. What stands along the road throws the same shadow from one frame to the next, and was most of what was
 * drawn into the map in every one of them: here that is laid down once, in a map of its own, and again only when the box of light has moved on.
 * For a frame as much of it as the sun shines through is copied across and whatever moves is drawn over it, so that nothing which moves is ever a frame late,
 * and the edge where the shadows end goes along with the camera as smoothly as it ever did.
 */
import * as THREE from 'three';
import { shadowTarget } from './slim';

/** How many squares of the map the layer is moved by at a time, and is larger than the map itself: some nine metres beside its ninety-two. */
const STRIDE = 96;

export interface Standing {
  /** Whose shadows from now on, and by which light. Null lets go of all of it. */
  of(world: THREE.Object3D | null, light?: THREE.DirectionalLight): void;
  /** Takes a place to the middle of the square of the map that it falls in, seen along the light, which has a layer laid that reaches that far: `across` and `upward` are the sides of the map. */
  box(spot: THREE.Vector3, across: THREE.Vector3, upward: THREE.Vector3, sun: THREE.Vector3, texel: number): void;
  /** Draws the map for a scene with that circuit in it. `all` puts in what is left out of the picture itself, and is only asked for when it is drawn. */
  draw(lights: THREE.Light[], scene: THREE.Scene, camera: THREE.Camera, all: (now: boolean) => void): void;
}

/** What a circuit has that throws a shadow: what always throws the same one, and whoever walks about. Anything that is never culled is put in its place by its own shader, or one by one. */
export function casters(world: THREE.Object3D): [still: THREE.Object3D[], moving: THREE.Object3D[]] {
  const [still, moving]: THREE.Object3D[][] = [[], []];
  world.traverse(o => {
    if ((o as THREE.Mesh).isMesh && o.castShadow) (o.frustumCulled && !o.userData.moves ? still : moving).push(o);
  });
  return [still, moving];
}

/** `render`: how the renderer draws a map, which clears it first. */
export function createStanding(renderer: THREE.WebGLRenderer, render: THREE.WebGLShadowMap['render']): Standing {
  const map = renderer.shadowMap;
  let light: THREE.DirectionalLight | null = null;
  let circuit: THREE.Object3D | null = null;
  /** The layer that stands. */
  let kept: THREE.WebGLRenderTarget | null = null;
  /** The middle of it, and how far the middle of the map is from that. */
  const where = new THREE.Vector3();
  const off = new THREE.Vector3();
  let fresh = false;
  const size = new THREE.Vector2();
  const [cut, corner] = [new THREE.Box2(), new THREE.Vector2()];
  const [right, top] = [new THREE.Vector3(), new THREE.Vector3()];
  /** Has the light shine on the larger box round the middle of the layer, for as long as `work` takes. */
  const wider = (work: () => void): void => {
    const { shadow, position, target } = light!;
    const c = shadow.camera;
    const was = [c.left, c.right, c.top, c.bottom] as const;
    size.copy(shadow.mapSize);
    const grown = (size.x + STRIDE) / size.x;
    const shine = (by: number): void => {
      c.updateProjectionMatrix();
      position.addScaledVector(off, by);
      target.position.addScaledVector(off, by);
      light!.updateMatrixWorld();
      target.updateMatrixWorld();
    };
    shadow.mapSize.addScalar(STRIDE);
    [c.left, c.right, c.top, c.bottom] = [c.left * grown, c.right * grown, c.top * grown, c.bottom * grown];
    shine(-1);
    work();
    shadow.mapSize.copy(size);
    [c.left, c.right, c.top, c.bottom] = was;
    shine(1);
  };
  /** Which of it reaches into the box, and whether each of those was there when that was drawn: what is too small to be made out is left out of the picture and throws nothing, until a cut brings the camera closer. */
  const near: THREE.Object3D[] = [];
  const there: boolean[] = [];
  const same = (): boolean => {
    for (let k = 0; k < near.length; k++) if (near[k].visible !== there[k]) return false;
    return true;
  };
  // Nothing is ever put in these: they only stand for the scene, so that nobody goes through the whole circuit to find out what throws a shadow.
  const [still, moving] = [new THREE.Object3D(), new THREE.Object3D()];
  let walkers: THREE.Object3D[] = [];
  const pass = (lights: THREE.Light[], what: THREE.Object3D, camera: THREE.Camera): void => {
    map.needsUpdate = true;
    render.call(map, lights, what as THREE.Scene, camera);
  };
  /** What stands there, over the whole of the map. */
  const lay = (): void => {
    const { map: own, mapSize, camera } = light!.shadow as THREE.DirectionalLightShadow & { map: THREE.WebGLRenderTarget };
    const texel = (camera.right - camera.left) / mapSize.x;
    const [x, y] = [STRIDE / 2 + Math.round(off.dot(right) / texel), STRIDE / 2 + Math.round(off.dot(top) / texel)];
    cut.min.set(x, y);
    cut.max.copy(cut.min).add(mapSize);
    renderer.copyTextureToTexture(kept!.depthTexture!, own.depthTexture!, cut, corner);
    renderer.setRenderTarget(own);
  };
  return {
    of(world, by) {
      kept?.depthTexture?.dispose();
      kept?.dispose();
      [kept, circuit, light, fresh] = [null, world, by ?? null, false];
      [still.children, walkers] = world ? casters(world) : [[], []];
      moving.children = [];
      near.length = there.length = 0;
      if (light) wider(() => (kept = shadowTarget(renderer, light!)));
    },
    box(spot, across, upward, sun, texel) {
      const step = texel * STRIDE;
      const [u, v, w] = [spot.dot(across), spot.dot(upward), spot.dot(sun)];
      // Nearer to the sun or further from it is a change of everything in it, so that goes by the longer step.
      spot.addScaledVector(across, Math.round(u / texel) * texel - u).addScaledVector(upward, Math.round(v / texel) * texel - v).addScaledVector(sun, Math.round(w / step) * step - w);
      const centre = off.copy(across).multiplyScalar(Math.round(u / step) * step).addScaledVector(upward, Math.round(v / step) * step).addScaledVector(sun, Math.round(w / step) * step);
      if (centre.distanceToSquared(where) > 0.01) {
        where.copy(centre);
        fresh = false;
      }
      off.copy(spot).sub(where);
    },
    draw(lights, scene, camera, all) {
      const { shadow } = light!;
      const own = shadow.map!;
      // Asked for by a mirror, which leaves things out, it has to do for this once and for no longer.
      const whole = map.autoUpdate;
      all(true);
      if (!fresh || !same()) {
        shadow.map = kept;
        wider(() => pass(lights, still, camera));
        shadow.map = own;
        right.setFromMatrixColumn(shadow.camera.matrixWorld, 0);
        top.setFromMatrixColumn(shadow.camera.matrixWorld, 1);
        const box = shadow.getFrustum();
        near.length = there.length = 0;
        for (const o of still.children) if (box.intersectsObject(o)) {
          near.push(o);
          there.push(o.visible);
        }
        fresh = whole;
      }
      all(false);
      const list = moving.children;
      list.length = 0;
      for (const o of scene.children) if (o !== circuit) list.push(o);
      for (const o of walkers) list.push(o);
      // Where the map would be wiped, it is given what stands there.
      const wipe = renderer.clear;
      renderer.clear = lay;
      try {
        pass(lights, moving, camera);
      } finally {
        renderer.clear = wipe;
      }
    }
  };
}
