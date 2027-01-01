/**
 * Everything loaded from disk, once. Vite turns each `?url` import into a
 * hashed file, so the assets only exist in a build whose pages use them.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import carUrl from '../assets/car.glb?url';
import groundUrl from '../assets/ground.webp?url';
import groundNUrl from '../assets/ground-n.webp?url';
import facadesUrl from '../assets/facades.webp?url';
import crowdUrl from '../assets/crowd.webp?url';
import dayUrl from '../assets/sky-day.webp?url';
import goldUrl from '../assets/sky-gold.webp?url';
import softUrl from '../assets/sky-soft.webp?url';
import rainUrl from '../assets/sky-rain.webp?url';
import duskUrl from '../assets/sky-dusk.webp?url';
import { loadFigure, type Figure } from './figure';
import { fetched, opened } from './pack';
import { picture } from './slim';
import { squashed, warmSquash } from './squash';
import { loadTrees, type TreeKit } from './trees';
import type { Sky } from '../circuits';
import { leads, RANK, myTurn } from '../turns';

export interface CarPart {
  geometry: THREE.BufferGeometry;
  material: string;
}

/** Parts of the car by group name: body, driver, steer, wheel_front, wheel_rear and their _far copies. In hand from `unpack` until `putAway`: open, it is five times what it is packed. */
export interface CarKit {
  car: Map<string, CarPart[]>;
  unpack(): Promise<void>;
  putAway(): void;
}

export interface Assets extends CarKit {
  ground: THREE.Texture;
  groundN: THREE.Texture;
  /** Everything that grows. */
  trees: TreeKit;
  facades: THREE.Texture;
  crowd: THREE.Texture;
  /** The people of the pit lane. */
  figure: Figure;
  sky(kind: Sky): Promise<THREE.Texture>;
}

const SKY_URL: Record<Sky, string> = { day: dayUrl, gold: goldUrl, soft: softUrl, rain: rainUrl, dusk: duskUrl };

/** The packed file of the cars, once for whoever asks: the studio has it before the first circuit is there. One that did not come is asked for again. */
let packed: ReturnType<typeof fetched> | null = null;
export async function loadCar(): Promise<CarKit> {
  // The one thing that whoever goes to look at the cars waits for, so the rest is asked for once it is here.
  packed ??= leads(RANK.car, fetched(carUrl, { priority: 'high' }).catch((error: unknown) => {
    packed = null;
    throw error;
  }));
  const body = await packed;
  const kit: CarKit = {
    car: new Map(),
    async unpack() {
      if (kit.car.size) return;
      const { scene } = await new GLTFLoader().parseAsync(await opened(body), '');
      const car = new Map<string, CarPart[]>();
      scene.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        // A group of several materials arrives as a named node with a mesh for each.
        const owner = car.has(mesh.name) || !mesh.parent || mesh.parent === scene ? mesh.name : mesh.parent.name;
        const list = car.get(owner) ?? [];
        list.push({ geometry: mesh.geometry, material: (mesh.material as THREE.Material).name });
        car.set(owner, list);
      });
      kit.car = car;
    },
    putAway: () => void (kit.car = new Map())
  };
  return kit;
}

export async function loadAssets(onStep: (done: number, total: number) => void, first?: Sky): Promise<Assets> {
  warmSquash();
  let done = 0;
  const total = 7;
  const step = <T>(load: () => Promise<T>): Promise<T> =>
    myTurn(RANK.circuit).then(load).then(v => {
      onStep(++done, total);
      return v;
    });
  const tex = async (url: string, repeat: boolean, srgb: boolean, cover = false): Promise<THREE.Texture> => {
    const t = await picture(url, true, cover);
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  /** The one sky there is at a time: each is sixteen megabytes. */
  let held: { kind: Sky; map: Promise<THREE.Texture> } | null = null;
  const sky = (kind: Sky): Promise<THREE.Texture> => {
    if (held?.kind !== kind) {
      const was = held;
      const map = tex(SKY_URL[kind], false, false).then(t => {
        t.wrapS = THREE.RepeatWrapping;
        t.generateMipmaps = false;
        t.minFilter = THREE.LinearFilter;
        return t;
      }).catch((error: unknown) => {
        // Not kept, so that trying again asks for it again.
        if (held?.map === map) held = null;
        throw error;
      });
      held = { kind, map };
      was?.map.then(t => t.dispose(), () => {});
    }
    return held.map;
  };
  const car = loadCar();
  // Whoever asks for all of this has a circuit in mind, and its sky is one more thing to wait for: on its way with the rest, or it is waited for by itself.
  if (first) void myTurn(RANK.circuit).then(() => sky(first)).catch(() => {});
  // The ground's own two hold a separate thing in each channel, which packing blurs together, and a sky is all slopes: those stay whole.
  const [ground, groundN, trees, facades, crowd, cars, figure] = await Promise.all([
    step(() => tex(groundUrl, true, false)),
    step(() => tex(groundNUrl, true, false)),
    step(loadTrees),
    step(() => tex(facadesUrl, false, true).then(t => squashed(t))),
    step(() => tex(crowdUrl, true, true, true).then(t => squashed(t, 'cover'))),
    step(() => car),
    step(loadFigure)
  ]);
  facades.wrapT = THREE.RepeatWrapping;
  /** The cars are made anew for every circuit and every field, and between times there is only the packed file of them. */
  return Object.assign(cars, { ground, groundN, trees, facades, crowd, figure, sky });
}
