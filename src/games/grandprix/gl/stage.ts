/** Puts it together: one renderer, the circuit in it, and a frame. */
import * as THREE from 'three';
import type { Assets } from './assets';
import { createSky, type SkyRig } from './sky';
import { createWorld, type World } from './world';
import { createFleet, type Fleet } from './cars';
import { createFx, type Fx } from './fx';
import { createPost, type Post } from './post';
import { createRig, type Rig } from './camera';
import type { Entry, Racer } from '../race';
import type { Track } from '../track';

export type Quality = 'low' | 'medium' | 'high';

const LEVELS: Record<Quality, { sheet: number; trees: number; shadow: number; samples: number; livery: number; pixels: number; fx: number; fancy: boolean }> = {
  low: { sheet: 2048, trees: 0.55, shadow: 1024, samples: 0, livery: 512, pixels: 1, fx: 0.5, fancy: false },
  medium: { sheet: 4096, trees: 0.85, shadow: 2048, samples: 4, livery: 1024, pixels: 1.5, fx: 1, fancy: true },
  high: { sheet: 4096, trees: 1, shadow: 4096, samples: 4, livery: 1024, pixels: 2, fx: 1.3, fancy: true }
};

export interface Stage {
  renderer: THREE.WebGLRenderer;
  rig: Rig;
  world: World | null;
  fleet: Fleet | null;
  fx: Fx | null;
  /** Builds a circuit and its field. Heavy: about a second. */
  load(t: Track, entries: Entry[], player: number): Promise<void>;
  /** A new field on the circuit already built. */
  recast(entries: Entry[], player: number): void;
  resize(w: number, h: number): void;
  frame(cars: Racer[], player: number, dt: number, o: { aid: boolean; rush: number; flash: number; fade: number; blur?: number }): void;
  /** The camera has jumped: nothing on screen carries over from the last frame. */
  cut(): void;
  dispose(): void;
}

export function createStage(canvas: HTMLCanvasElement, assets: Assets, quality: Quality): Stage {
  const q = LEVELS[quality];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  const post: Post = createPost(renderer, q.samples, q.fancy);
  const rig = createRig();
  const scene = new THREE.Scene();
  let sky: SkyRig | null = null;
  let track: Track | null = null;
  let time = 0;
  let width = 1;
  let height = 1;
  // Resolution gives way before the frame rate does.
  let scale = 1;
  let slow = 1 / 60;
  let calm = 0;
  // Setting a canvas's size wipes it, so it only ever happens right before a draw.
  let stale = false;
  const across = new THREE.Vector3();
  const upward = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const apply = (): void => {
    stale = false;
    const p = Math.min(globalThis.devicePixelRatio || 1, q.pixels) * scale;
    renderer.setPixelRatio(p);
    renderer.setSize(width, height, false);
    post.size(Math.round(width * p), Math.round(height * p));
    rig.camera.aspect = width / height;
    rig.camera.updateProjectionMatrix();
  };

  const stage: Stage = {
    renderer, rig, world: null, fleet: null, fx: null,
    async load(t, entries, player) {
      const map = await assets.sky(t.def.sky);
      stage.world?.dispose();
      stage.fleet?.dispose();
      stage.fx?.dispose();
      sky?.dispose();
      scene.clear();
      track = t;
      sky = createSky(renderer, t.def, map);
      stage.world = createWorld(t, assets, sky, q);
      stage.fleet = createFleet(t, assets, stage.world.surfaces, entries, player, q.livery);
      stage.fx = createFx(t, sky, q.fx);
      scene.environment = sky.env;
      scene.environmentIntensity = sky.mood.ambient;
      scene.fog = new THREE.FogExp2(sky.horizon.clone().multiplyScalar(0.92), sky.mood.haze);
      const light = sky.light;
      light.castShadow = true;
      light.shadow.mapSize.set(q.shadow, q.shadow);
      const s = light.shadow.camera;
      s.left = s.bottom = -46;
      s.right = s.top = 46;
      s.near = 1;
      s.far = 260;
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = 0.03;
      light.shadow.radius = 2;
      scene.add(sky.dome, stage.world.scene, stage.fleet.group, stage.fx.group, light, light.target);
      post.sky(sky, Boolean(t.def.wet));
      post.cut();
      rig.forget();
      across.set(0, 1, 0).cross(sky.sun).normalize();
      upward.copy(sky.sun).cross(across);
      scale = 1;
      calm = 0;
      stale = true;
    },
    recast(entries, player) {
      if (!track || !stage.world) return;
      if (stage.fleet) {
        scene.remove(stage.fleet.group);
        stage.fleet.dispose();
      }
      stage.fleet = createFleet(track, assets, stage.world.surfaces, entries, player, q.livery);
      scene.add(stage.fleet.group);
      stage.fx?.clear();
      post.cut();
      rig.forget();
    },
    resize(w, h) {
      width = Math.max(2, w);
      height = Math.max(2, h);
      rig.camera.aspect = width / height;
      rig.camera.updateProjectionMatrix();
      stale = true;
    },
    frame(cars, player, dt, o) {
      if (!stage.world || !stage.fleet || !stage.fx || !sky) return;
      if (stale) apply();
      time += dt;
      const eye = rig.camera.position;
      stage.world.update(time);
      stage.fleet.update(cars, dt, eye, Math.tan((rig.camera.fov * Math.PI) / 360) / 0.62);
      const me = cars[player];
      stage.fleet.views[player].driver.visible = rig.view !== 'cockpit';
      stage.fx.update(cars, player, dt, rig.camera, o.aid);
      // The shadow box leads the car, and moves in whole texels of the light's own plane so edges hold still.
      const step = 92 / q.shadow;
      spot.set(me.x + Math.cos(me.a) * 24, me.y, me.z + Math.sin(me.a) * 24);
      const u = spot.dot(across);
      const v = spot.dot(upward);
      spot.addScaledVector(across, Math.round(u / step) * step - u).addScaledVector(upward, Math.round(v / step) * step - v);
      sky.light.target.position.copy(spot);
      sky.light.position.copy(sky.sun).multiplyScalar(130).add(spot);
      renderer.info.reset();
      post.render(scene, rig.camera, { time, dt, rush: o.rush, flash: o.flash, fade: o.fade, blur: o.blur ?? 1 });
      calm += dt;
      // The first moments after a load are never typical, and one long frame is a hitch, not a slow machine.
      if (dt > 0 && dt < 0.09 && calm > 2) {
        slow += (dt - slow) * 0.03;
        if (slow > 1 / 46 && scale > 0.6) {
          scale -= 0.1;
          slow = 1 / 60;
          stale = true;
        }
      }
    },
    cut() {
      post.cut();
      rig.snap();
    },
    dispose() {
      stage.world?.dispose();
      stage.fleet?.dispose();
      stage.fx?.dispose();
      sky?.dispose();
      post.dispose();
      renderer.dispose();
    }
  };
  return stage;
}
