/**
 * Everything a circuit will ever draw, handed to the card while the loading screen is still up. A browser sends a shape
 * the first time it comes into view and compiles a shader the first time it is used, which on a first lap is always at
 * the wrong moment. So each thing is drawn once here, three corners of it, on a picture four pixels wide.
 */
import * as THREE from 'three';
import { LIGHT } from './post';

/** Drawn together at most: this many things, and about this many bytes that have not been sent yet. */
const LOT = 48;
const HEAVY = 6 * 1048576;
/** Milliseconds of work before the page gets to paint. */
const SPELL = 12;
/** Milliseconds after which the driver is no longer waited for. */
const PATIENCE = 9000;

const HOOKS = ['onBeforeRender', 'onAfterRender', 'onBeforeShadow', 'onAfterShadow'] as const;

const rest = (ms = 0): Promise<void> => new Promise(r => setTimeout(r, ms));

/** Keeps the shaders of these on the card after they have been thrown away themselves, until the answer is called: a shader goes with the last material that is drawn with it, so what is kept is the materials. */
export function holding(roots: THREE.Object3D[]): () => void {
  const kept = new Set<THREE.Material>();
  for (const root of roots) root.traverse(o => [(o as THREE.Mesh).material ?? []].flat().forEach(m => kept.add(m)));
  for (const m of kept) m.dispose = () => {};
  return () => {
    for (const m of kept) {
      delete (m as Partial<THREE.Material>).dispose;
      m.dispose();
    }
    kept.clear();
  };
}

/** `roots` is what to make ready, in the scene already or not; `last` is run at the end, for whatever is drawn outside the scene, and `mirrored` how many samples the mirrors have. Stops as soon as `wanted` says no, and between two lots waits for as long as `yields` does. */
export async function warm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, samples: number, roots: THREE.Object3D[], wanted: () => boolean, last?: () => void, yields?: () => Promise<void>, mirrored = 0): Promise<void> {
  const things: THREE.Mesh[] = [];
  const lights: THREE.Object3D[] = [];
  scene.traverse(o => {
    if ((o as THREE.Light).isLight) lights.push(o);
  });
  for (const root of roots) root.traverse(o => {
    if ((o as THREE.Mesh).isMesh) things.push(o as THREE.Mesh);
  });
  // Those that throw shadows first, so that the shadow map is only cleared for them.
  things.sort((a, b) => Number(b.castShadow) - Number(a.castShadow));
  /** One of each material, and of each way it is drawn. */
  const kinds = [...new Map(things.map(o => [`${[o.material].flat().map(m => m.uuid).join()}${o instanceof THREE.SkinnedMesh}${o instanceof THREE.InstancedMesh}${o.castShadow}`, o])).values()];
  const camera = new THREE.PerspectiveCamera();
  // The sorts of picture the scene is drawn into: the screen's, and the lighter kind of the reflections and the mirrors. A card builds
  // everything anew for a picture of another format or with other samples, so each has to be what it is later (`grandprix-warm.test.ts`).
  const films = [new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }), ...[...new Set([0, mirrored])].map(n => new THREE.WebGLRenderTarget(4, 4, { ...LIGHT, samples: n }))];

  /** Only these, alone in the scene and all in view, for as long as `work` takes. */
  const among = (some: THREE.Mesh[], film: THREE.WebGLRenderTarget, work: () => void): void => {
    const back: (() => void)[] = [];
    const lend = <T extends object, K extends keyof T>(o: T, k: K, v: T[K]): void => {
      const own = Object.hasOwn(o, k);
      const was = o[k];
      o[k] = v;
      back.push(() => {
        if (own) o[k] = was;
        else delete o[k];
      });
    };
    const { shadowMap } = renderer;
    const [target, face, level] = [renderer.getRenderTarget(), renderer.getActiveCubeFace(), renderer.getActiveMipmapLevel()];
    lend(renderer, 'autoClear', false);
    lend(renderer, 'sortObjects', false);
    const casts = some.some(o => o.castShadow);
    lend(shadowMap, 'autoUpdate', casts);
    lend(shadowMap, 'needsUpdate', false);
    lend(scene, 'matrixWorldAutoUpdate', false);
    lend(scene, 'children', [...lights, ...some]);
    const shapes = new Set<THREE.BufferGeometry>();
    for (const o of some) {
      lend(o, 'visible', true);
      lend(o, 'frustumCulled', false);
      lend(o, 'children', []);
      // A hook may count its instances down to none again.
      for (const k of HOOKS) lend(o, k, () => {});
      if (o instanceof THREE.InstancedMesh) lend(o, 'count', 1);
      if (!Array.isArray(o.material)) shapes.add(o.geometry);
    }
    for (const g of shapes) {
      lend(g, 'drawRange', { start: 0, count: 3 });
      if (g instanceof THREE.InstancedBufferGeometry) lend(g, 'instanceCount', 1);
    }
    try {
      renderer.setRenderTarget(film);
      work();
    } finally {
      for (const f of back.reverse()) f();
      // The real shadows were wiped, and the mirrors and reflections are drawn before the picture that lays them again.
      if (casts) shadowMap.needsUpdate = true;
      renderer.setRenderTarget(target, face, level);
    }
  };

  const sent = new Set<object>();
  /** Bytes that drawing it would send, leaving out what is only known to its shader. */
  const weight = (o: THREE.Mesh): number => {
    let n = 0;
    const count = (key: object | null | undefined, bytes: () => number): void => {
      if (!key || sent.has(key)) return;
      sent.add(key);
      n += bytes();
    };
    for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) count(a, () => a!.array.byteLength);
    for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
      const image = m.map?.image as { width: number; height: number } | undefined;
      count(m.map, () => (image ? image.width * image.height * 5.3 : 0));
    }
    return n;
  };
  let began = performance.now();
  /** Lets the page paint, now and then. False once there is nothing left to do it for. */
  const breathe = async (): Promise<boolean> => {
    if (performance.now() - began > SPELL) {
      await rest();
      await yields?.();
      began = performance.now();
    }
    return wanted();
  };

  /** Until the card has worked through all it has been given: asking it anything before that stops the page until it has. */
  const settled = async (): Promise<void> => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (const until = performance.now() + PATIENCE; fence && wanted() && performance.now() < until && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED;) await rest(8);
    gl.deleteSync(fence);
  };

  try {
    // Every shader is asked for before any is waited for, so that the driver can work on several at once.
    const asked = new Set<THREE.Material>();
    for (let k = 0; k < kinds.length; k += 4) {
      among(kinds.slice(k, k + 4), films[0], () => (renderer.compile(scene, camera) as Set<THREE.Material>).forEach(m => asked.add(m)));
      if (!(await breathe())) return;
    }
    const ready = (m: THREE.Material): boolean => (renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() ?? true;
    for (const until = performance.now() + PATIENCE; performance.now() < until; await rest(8)) {
      if (!wanted()) return;
      for (const m of asked) if (ready(m)) asked.delete(m);
      if (!asked.size) break;
    }
    await settled();
    // What has been let go of meanwhile must not be drawn again: the card would keep it for good.
    if (!wanted()) return;
    began = performance.now();

    for (const [list, film] of films.map((f, n) => [n ? kinds : things, f] as const)) {
      for (let k = 0; k < list.length;) {
        const some: THREE.Mesh[] = [];
        for (let heavy = 0; k < list.length && some.length < LOT && heavy < HEAVY; k++) {
          // Not a caster and a bystander together, or the bystanders pay for the shadow map.
          if (some.length && some[0].castShadow !== list[k].castShadow) break;
          heavy += weight(list[k]);
          some.push(list[k]);
        }
        among(some, film, () => renderer.render(scene, camera));
        if (!(await breathe())) return;
      }
    }
    last?.();
    // Sent is not the same as there.
    await settled();
  } finally {
    for (const f of films) f.dispose();
  }
}
