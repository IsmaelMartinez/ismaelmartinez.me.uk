/**
 * What the near cars throw on the shadow map, all together: a wheel or a body that several cars have in common is one draw
 * there and not one for each, which is a dozen and a half for the four cars round the player. They are shapes that are only
 * there while the map is being drawn, and what wears them throws nothing by itself any more.
 */
import * as THREE from 'three';
import type { Ranges } from './bodies';
import { over } from './slim';

export interface Shades {
  group: THREE.Group;
  /** Puts them where the cars are now, and in the picture. To be taken out again with `rest`. */
  cast(): void;
  rest(): void;
  dispose(): void;
}

/** `root`: the field. Shapes that come with a light copy for the map (`withProxy` in cars.ts) and are worn by more than one. */
export function createShades(root: THREE.Object3D): Shades {
  /** What tells one shadow from another: whole bodies of different teams have the same (`shade` in bodies.ts). */
  const cast = (g: THREE.BufferGeometry): object => (g.userData as { shade?: object }).shade ?? g;
  const by = new Map<object, THREE.Mesh[]>();
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || !o.castShadow || !o.geometry.userData.proxy) return;
    by.set(cast(o.geometry), [...(by.get(cast(o.geometry)) ?? []), o]);
  });
  const group = new THREE.Group();
  group.visible = false;
  const depth = new THREE.MeshDepthMaterial();
  // Never seen, and its sides are what the map goes by. The cars' own would be compiled once more for shapes that have no colours to give it.
  const unseen = new THREE.MeshBasicMaterial({ name: 'unseen', side: THREE.DoubleSide });
  // What a wheel changes to at speed has the same light copy to it, so whichever it was made with will do.
  const sets = [...by].filter(([, who]) => who.length > 1).map(([worn, who]) => {
    const g = who[0].geometry;
    // Its corners are the car's own, which goes on being drawn from them, in the next field as well, when this is thrown away.
    const light = over(g, ...Object.keys(g.attributes).filter(name => name !== 'position'));
    light.setDrawRange(...(g.userData as Ranges).proxy);
    const mesh = new THREE.InstancedMesh(light, unseen, who.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.customDepthMaterial = depth;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.count = 0;
    group.add(mesh);
    for (const o of who) o.castShadow = false;
    return { mesh, who, worn };
  });
  const shown = (o: THREE.Object3D): boolean => {
    for (let q: THREE.Object3D | null = o; q && q !== root; q = q.parent) if (!q.visible) return false;
    return true;
  };
  return {
    group,
    cast() {
      group.visible = root.visible;
      if (!group.visible) return;
      for (let k = 0; k < sets.length; k++) {
        const { mesh, who, worn } = sets[k];
        let n = 0;
        for (let w = 0; w < who.length; w++) {
          const o = who[w];
          // A body that has lost a wing since wears another shape, and throws that by itself.
          const same = cast(o.geometry) === worn || o.name === 'wheel';
          o.castShadow = !same;
          if (same && shown(o)) mesh.setMatrixAt(n++, o.matrixWorld);
        }
        mesh.count = n;
        mesh.visible = n > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    rest: () => void (group.visible = false),
    dispose() {
      for (const { mesh } of sets) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      depth.dispose();
      unseen.dispose();
    }
  };
}
