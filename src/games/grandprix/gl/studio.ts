/**
 * The studio a car is shown in: a floor like dark water, long lamps overhead and behind it a poster in the colours of the team, with
 * nothing of a circuit in it, so it is there before any circuit is. The camera, the lamps and the poster stay where they are and the car
 * is what turns. The car is made as the game makes every other (`parked` below is the one place that asks for it), and only ever one at
 * a time: the last is let go of before the next is made. Once a circuit has had the shapes of all eight made it borrows those; before that it
 * has the shapes of the one car made for itself, and throws them away with it.
 */
import * as THREE from 'three';
import { smooth } from '../change';
import { CIRCUITS, type CircuitDef } from '../circuits';
import type { Entry, Racer } from '../race';
import { createSession } from '../race';
import type { Look } from '../showcase';
import { PLAYER, type TeamId } from '../teams';
import type { Track } from '../track';
import { TRACKSIDE } from '../trackside';
import { leads, RANK } from '../turns';
import { loadCar, type Assets } from './assets';
import { createFleet, type Fleet } from './cars';
import { createSurfaces, type GroundMap, type Surfaces } from './materials';
import type { Post } from './post';
import { shapesFor, type Shapes } from './shapes';
import type { Reflected, Shine } from './shine';
import type { SkyRig } from './sky';
import { shadowTarget } from './slim';
import { warm } from './warm';
import { undress, wearOf, type Wear } from './wear';

export interface Shot {
  look: Look;
  dt: number;
  /** How far the lamps are up, and how far round they have yet to swing. */
  light: number;
  sweep: number;
  /** Metres the car is ahead of its place. */
  ahead: number;
  /** How much of the width is taken up by words at the right, as a share of it: the car stands in the middle of the rest. */
  side: number;
}
export interface Studio {
  /** Has this car made, once it can be drawn whole. False when another was asked for meanwhile, or the studio is closed. */
  dress(entry: Entry): Promise<boolean>;
  /** Whose colours are on the wall. */
  hang(team: TeamId): void;
  /** `aspect` is of the whole screen. */
  draw(o: Shot, aspect: number): void;
  dispose(): void;
}
/** What it borrows of the stage. */
export interface Loan {
  renderer: THREE.WebGLRenderer;
  post: Post;
  shine: Shine;
  samples: number;
  /** How wide a sheet of paint is, how large the shadow map, and whether shapes and shaders are a phone's. */
  livery: number;
  shadow: number;
  lite: boolean;
  /** What the last pass was compiled for, which has to stay as it is. */
  wet(): boolean;
  /** The shapes of all eight cars, when a circuit has had them made. */
  shapes(): Shapes | null;
}

/** The poster of each team: the field behind the car, the stripes across it, and the name. All its own colours, chosen so that the car stands out from them. */
const POSTER: Record<TeamId, { field: string; edge: string; stripe: string; name: string; glow: number }> = {
  albion: { field: '#b32a12', edge: '#15161a', stripe: '#ece6d8', name: '#e8553a', glow: 1 },
  didcot: { field: '#4d9fe2', edge: '#f2c312', stripe: '#f2f0ea', name: '#a5d5fb', glow: 0.8 },
  rossa: { field: '#7a0a0a', edge: '#ddd6c4', stripe: '#101114', name: '#d0201c', glow: 1 },
  verdant: { field: '#1c4fb0', edge: '#f0c419', stripe: '#f1efe9', name: '#5f8ff0', glow: 1 },
  tyrone: { field: '#a9b0bc', edge: '#16224e', stripe: '#c22a2a', name: '#dfe3ea', glow: 0.62 },
  azur: { field: '#e8641a', edge: '#1660c9', stripe: '#f1f0ec', name: '#ffa468', glow: 0.8 },
  emerald: { field: '#0b7a43', edge: '#1b4fbf', stripe: '#f3f1e8', name: '#35bd78', glow: 0.95 },
  faenza: { field: '#e0a90f', edge: '#17181c', stripe: '#f1efe8', name: '#ffdc5e', glow: 0.72 }
};

/** Milliseconds of making a car before the page gets to draw. */
const SPELL = 12;
/** Why one is not made any further. */
const OVERTAKEN = new Error('another car was asked for');

/** Metres from the car to the wall behind it. */
const WALL = 7;

/** A level square of nothing, long enough for a car to be parked on: every sample the same. By name it is a real circuit, since there are those that look up what else a circuit has by that. */
function flat(): Track {
  const n = 64;
  const line = (v = 0): Float32Array => new Float32Array(n).fill(v);
  const def = { name: CIRCUITS.monza.name, country: '', laps: 1, sky: 'soft', rain: 0, wet: false, sun: 0, verge: 0, runoff: 0, gravel: false, hills: 0, grass: [1, 1, 1], woods: [], planted: [], forest: 0, pit: [-60, -40, 40], lane: { wall: 'bare', board: '#000', slab: [1, 1, 1] }, kerb: ['#fff', '#fff'] } as unknown as CircuitDef;
  return {
    id: 'monza', def, n, length: n * 2, half: 6, x: Float32Array.from({ length: n }, (_, k) => k * 2), y: line(), z: line(), tx: line(1), tz: line(), k: line(), grade: line(), dip: line(), bank: line(),
    wallL: line(30), wallR: line(30), wallYL: line(), wallYR: line(), trapL: new Uint8Array(n), trapR: new Uint8Array(n), beltL: line(), beltR: line(), kerbL: new Uint8Array(n), kerbR: new Uint8Array(n),
    line: line(), lineK: line(), corners: [], water: line(), waterD: line(), bridge: null, heightAt: () => 0, nearest: () => ({ i: 0, dist: 0 })
  };
}
/** One dot of one colour, for whatever a circuit would have a sheet of. */
function dot(...rgb: [number, number, number]): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([...rgb, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

/** Where the light comes from: over the shoulder of whoever looks, from the left. The camera stands out along x and looks back at the car. */
const SUN = new THREE.Vector3(0.62, 0.95, 0.5).normalize();
const MOOD = { el: 50, sun: [1, 0.97, 0.92], power: 3, ambient: 1, haze: 0, exposure: 1.2, grade: [1.06, 0.012] } as unknown as SkyRig['mood'];

type Lamp = readonly [wide: number, high: number, at: readonly [number, number, number], power: number, tint?: number];
// Overhead, the length of the car and more; a slit behind it for its upper edges; one at either side; low ones for the line along the flanks and the nose;
// and two broad dim ones behind whoever looks, without which a tail, all upright and dark, has nothing to show. None is thin and fierce: on an edge
// narrower than a dot such a lamp is a row of sparks, however many samples there are.
const LAMPS: readonly Lamp[] = [
  [15, 1.5, [1.6, 6.4, 0], 4.6, 0xfffaf2],
  [17, 1.1, [-8, 3.6, 0], 3.4, 0xeaf1ff],
  [17, 0.7, [-9, 1.5, 0], 2.4, 0xeaf1ff],
  [2.4, 3, [6, 3.4, 7.5], 4, 0xfff6ea],
  [2.4, 3, [6, 3.4, -7.5], 3, 0xf2f5ff],
  [9, 0.7, [5, 1.5, 8], 4.6],
  [9, 0.7, [5, 1.5, -8], 4.6],
  [8, 5, [9, 1.6, 7], 1.6, 0xf4f6ff],
  [8, 5, [9, 1.6, -7], 1, 0xf4f6ff]
];
/** The lamps as the paint sees them: long boxes of light in a dark room, which draw one clean line each along the car. */
function lamps(renderer: THREE.WebGLRenderer, list = LAMPS): THREE.WebGLRenderTarget {
  const room = new THREE.Scene();
  const made: { dispose(): void }[] = [];
  for (const [w, h, at, power, tint = 0xffffff] of list) {
    const g = new THREE.PlaneGeometry(w, h);
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(power), side: THREE.DoubleSide });
    const o = new THREE.Mesh(g, m);
    o.position.set(...at);
    o.lookAt(0, 0.5, 0);
    room.add(o);
    made.push(g, m);
  }
  const shell = new THREE.SphereGeometry(20, 24, 12);
  const dark = new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 d; void main() { float u = normalize(d).y; gl_FragColor = vec4(mix(vec3(0.010, 0.011, 0.014), vec3(0.040, 0.042, 0.048), smoothstep(-0.1, 0.9, u)), 1.0); }'
  });
  made.push(shell, dark);
  room.add(new THREE.Mesh(shell, dark));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0, 0.1, 40);
  pmrem.dispose();
  made.forEach(o => o.dispose());
  return target;
}

/** The car's number, drawn soft and cut hard by the shader, so that a small sheet makes a clean edge at any size. */
function lettering(to: THREE.CanvasTexture, n: number): void {
  const c = to.image as HTMLCanvasElement;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.font = `900 italic ${c.height * 1.18}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  g.filter = 'blur(2px)';
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.fillText(String(n), c.width / 2, c.height * 0.93);
  g.filter = 'none';
  to.needsUpdate = true;
}

const PLACE = 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
/** Hard slanted bands of colour round a dark room, brightest behind the car and gone before the edge of the picture. */
const POSTERED = /* glsl */ `
varying vec3 vW; uniform vec3 field, edge, stripe, name; uniform float glow, light, wide, crest; uniform sampler2D word;
float cut(float d) { float w = fwidth(d) * 0.75; return smoothstep(-w, w, d); }
float band(float x, float from, float to) { return cut(x - from) * cut(to - x); }
void main() {
  // Right on the screen, and up; the bands lean as the lettering does.
  float x = -vW.z, y = vW.y, s = (x - y * 0.42) / wide;
  vec3 col = field * 0.10;
  col = mix(col, field * 0.62, band(s, -0.44, 0.30));
  col = mix(col, field, band(s, -0.30, 0.20));
  col = mix(col, edge, band(s, 0.20, 0.262));
  col = mix(col, stripe, band(s, 0.274, 0.286));
  col = mix(col, edge * 0.7, band(s, -0.475, -0.455));
  // The number stands behind the car, its head just under the top of the picture, leaning as the bands do.
  float tall = min(crest * 0.80, wide * 0.52);
  vec2 at = vec2((x - (y - crest * 0.5) * 0.12) / (tall * 1.25) + 0.5, (y - crest * 0.95) / tall + 1.0);
  if (all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)))) {
    float q = texture2D(word, at).r, w = max(fwidth(q) * 0.7, 0.02);
    col = mix(col, name, smoothstep(0.5 - w, 0.5 + w, q) * 0.88);
  }
  vec2 p = vec2(x / (wide * 0.46), (y - crest * 0.45) / (crest * 0.62));
  float lit = exp(-dot(p, p) * 1.15) * smoothstep(-0.2, 0.9, y);
  gl_FragColor = vec4(col * glow * lit * mix(0.34, 1.0, light) * 0.62 + vec3(0.0022, 0.0024, 0.003), 1.0);
}`;
/** Polished and dark: the car stands on its head in it, softer the further from the tyres, in a pool of light. */
const FLOOR = /* glsl */ `
varying vec3 vW; uniform vec3 field; uniform float light, glow; uniform sampler2D shineMap; uniform mat4 shineMat; uniform float shineOn;
void main() {
  float r = length(vW.xz * vec2(1.0, 0.8));
  vec3 col = vec3(0.0022, 0.0024, 0.003) + (vec3(0.03, 0.032, 0.036) * exp(-r * r * 0.05) + field * 0.03 * glow * exp(-r * r * 0.02)) * mix(0.12, 1.0, light);
  if (shineOn > 0.5) {
    vec4 sp = shineMat * vec4(vW, 1.0); vec2 at = sp.xy / sp.w;
    vec3 seen = textureLod(shineMap, at, 0.6).rgb * 0.4;
    for (int k = 0; k < 4; k++) seen += textureLod(shineMap, at + vec2(float(k) - 1.5, 0.0) * 0.004, 2.2).rgb * 0.15;
    col += min(seen, vec3(3.0)) * 0.62 * (1.0 - smoothstep(3.5, 13.0, r));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

/** The one place that asks for a car: a field of one, on a level square with a neutral sky, and whoever drives it standing on its place. */
function parked(square: Track, shapes: Shapes, wear: Wear, mats: Surfaces, entry: Entry, loan: Loan, glass: THREE.Texture): { fleet: Fleet; cars: Racer[] } {
  const fleet = createFleet(square, shapes, wear, mats, [entry], 0, glass, 1, loan.shadow < 2048);
  const { cars } = createSession(square, { mode: 'trial', laps: 1, entries: [entry], difficulty: 'pro', seed: 1, toll: 'none' });
  Object.assign(cars[0], { x: 0, y: 0, z: 0, a: 0, vx: 0, vy: 0, place: { i: 0, s: 0, d: 0 } });
  return { fleet, cars };
}

export function createStudio(loan: Loan): Studio {
  const { renderer, post, shine } = loan;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1.6, 0.25, 60);
  const square = flat();
  const env = lamps(renderer);
  scene.environment = env.texture;
  const sky = { sun: SUN, sunColor: new THREE.Color(...MOOD.sun), horizon: new THREE.Color(0, 0, 0), mood: MOOD, env: env.texture } as SkyRig;
  // Whatever a circuit has a sheet of is one dot here, and what the shadows are read from says that the sun is out everywhere.
  const [grey, day, far] = [dot(128, 128, 128), dot(0, 0, 255), dot(26, 28, 34)];
  const box = new THREE.Vector4(0, 0, 1, 1);
  const blank = { texture: day, box, cover: grey, coverBox: box, shore: grey, shoreBox: box, quay: { value: null }, quayBox: { value: box } } as unknown as GroundMap;
  const mats = createSurfaces({ ground: grey, groundN: grey, crowd: grey, facades: grey } as unknown as Assets, square.def, TRACKSIDE[square.id], sky, blank, false, grey, grey, true);

  const sun = new THREE.DirectionalLight(sky.sunColor, MOOD.power);
  sun.position.copy(SUN).multiplyScalar(14);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(Math.min(2048, loan.shadow));
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 4, far: 26 });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 2;
  sun.shadow.map = shadowTarget(renderer, sun);
  // From behind, for the edge that lifts it off the wall.
  const rim = new THREE.DirectionalLight(0xdfe9ff, 1.6);
  rim.position.set(-6, 4.2, -5);

  const paper = document.createElement('canvas');
  [paper.width, paper.height] = [640, 512];
  const word = new THREE.CanvasTexture(paper);
  word.generateMipmaps = false;
  word.minFilter = THREE.LinearFilter;
  word.format = THREE.RedFormat;
  const own = { field: { value: new THREE.Color() }, light: { value: 0 }, glow: { value: 1 } };
  const wall = new THREE.ShaderMaterial({ name: 'poster', vertexShader: PLACE, fragmentShader: POSTERED, uniforms: { ...own, edge: { value: new THREE.Color() }, stripe: { value: new THREE.Color() }, name: { value: new THREE.Color() }, wide: { value: 10 }, crest: { value: 4 }, word: { value: word } } });
  const floor = new THREE.ShaderMaterial({ name: 'studio-floor', vertexShader: PLACE, fragmentShader: FLOOR, uniforms: { ...own, ...mats.pond } });
  const [sheet, disc] = [new THREE.PlaneGeometry(70, 24).rotateY(Math.PI / 2).translate(-WALL, 12, 0), new THREE.CircleGeometry(36, 48).rotateX(-Math.PI / 2)];
  const [back, ground] = [new THREE.Mesh(sheet, wall), new THREE.Mesh(disc, floor)];
  back.renderOrder = 2;
  ground.renderOrder = 1;
  /** What is round the car, and so in no picture of it that the floor has. */
  const hall = new THREE.Group().add(back, ground);
  scene.add(hall, sun, sun.target, rim);

  let made: (ReturnType<typeof parked> & { free(): void }) | null = null;
  let asked = 0;
  let closed = false;
  /** Whose the sheets are that the one car wears. */
  const wardrobe = {};
  let time = 0;
  const drop = (): void => {
    if (made) scene.remove(made.fleet.group);
    made?.fleet.dispose();
    made?.free();
    made = null;
  };
  const stands: Reflected = from => made!.fleet.reflected(from, true);
  const hung = { team: null as TeamId | null };

  /** The number on the wall, which for a champion is another: painted once the letters are there, and again when it changes. */
  let number: number = PLAYER.number;
  let inked = false;
  void document.fonts?.load('900 italic 40px "Barlow Condensed"').catch(() => {}).then(() => ((inked = true), lettering(word, number)));
  const make = async (entry: Entry): Promise<boolean> => {
    const mine = ++asked;
    if (entry.driver.number !== number) {
      number = entry.driver.number;
      if (inked) lettering(word, number);
    }
    const wanted = (): boolean => mine === asked;
    drop();
    let began = performance.now();
    /** The page draws now and then while the car is made, and it is not made any further once nobody wants it. */
    const breath = async (): Promise<void> => {
      if (performance.now() - began > SPELL) {
        await new Promise(r => setTimeout(r, 0));
        began = performance.now();
      }
      if (!wanted()) throw OVERTAKEN;
    };
    let next: NonNullable<typeof made> | null = null;
    try {
      const lent = loan.shapes();
      const { shapes, free } = lent ? { shapes: lent, free: () => {} } : await shapesFor(await loadCar(), loan.shadow < 2048, entry.team, breath);
      await breath();
      const wear = await wearOf(wardrobe, [entry], 0, loan.livery, breath);
      await breath();
      next = { ...parked(square, shapes, wear, mats, entry, loan, far), free };
      const { fleet, cars } = next;
      fleet.update(cars, 0, camera, renderer.domElement.height);
      // The best lap's car, and on a computer the wheels of cars far off, are never seen here.
      await warm(renderer, scene, loan.samples, fleet.group.children.filter(o => o.visible || (loan.lite && o instanceof THREE.InstancedMesh)), wanted);
      if (!wanted()) throw OVERTAKEN;
    } catch (why) {
      next?.fleet.dispose();
      next?.free();
      if (closed) undress(wardrobe);
      if (why === OVERTAKEN) return false;
      throw why;
    }
    made = next;
    scene.add(next.fleet.group);
    return true;
  };
  return {
    hang(team) {
      if (hung.team === team) return;
      hung.team = team;
      const p = POSTER[team];
      for (const k of ['field', 'edge', 'stripe', 'name'] as const) (wall.uniforms[k].value as THREE.Color).set(p[k]);
      own.glow.value = p.glow;
    },
    // Whatever else wants the page or the card waits for it.
    dress: entry => leads(RANK.car, make(entry)),
    draw({ look, dt, light, sweep, ahead, side }, aspect) {
      time += dt;
      const { from, to, fov } = look;
      // The camera stays where it is: whoever goes round the car has the car turned for them.
      const turn = -Math.atan2(from[2], from[0]);
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      camera.position.set(from[0] * cos - from[2] * sin, from[1], from[0] * sin + from[2] * cos);
      camera.fov = fov;
      camera.aspect = aspect;
      camera.lookAt(to[0] * cos - to[2] * sin, to[1], to[0] * sin + to[2] * cos);
      camera.setViewOffset(aspect, 1, (side / 2) * aspect, 0, aspect, 1);
      own.light.value = light;
      wall.uniforms.wide.value = 2 * (camera.position.x + WALL) * Math.tan((fov * Math.PI) / 360) * aspect;
      // How high the wall is seen to go: where the upper edge of the picture meets it.
      const down = Math.atan2(to[1] - from[1], Math.hypot(to[0] - from[0], to[2] - from[2]));
      wall.uniforms.crest.value = camera.position.y + (camera.position.x + WALL) * Math.tan(down + (fov * Math.PI) / 360);
      // From the side that is seen of the car, which is the other one from behind it.
      const behind = smooth(1.3, 2.2, Math.abs(turn));
      // And lower and stronger there, where all that is seen is upright, and black or in the shade of the wing.
      SUN.set(0.68, 0.76 - 0.28 * behind, 0.5 * THREE.MathUtils.clamp(Math.cos(turn) * 2.5, -1, 1)).normalize();
      sun.position.copy(SUN).multiplyScalar(12);
      sun.intensity = MOOD.power * (1 + 0.45 * behind) * light;
      rim.intensity = 1.6 * light;
      scene.environmentIntensity = 0.03 + 0.97 * light;
      scene.environmentRotation.set(0, sweep, 0);
      if (made) {
        const c = made.cars[0];
        const went = Math.cos(c.a) * c.x + Math.sin(c.a) * c.z;
        Object.assign(c, { a: turn, x: cos * ahead, z: sin * ahead, vx: dt > 0 ? THREE.MathUtils.clamp((ahead - went) / dt, -12, 12) : 0 });
        made.fleet.update(made.cars, dt, camera, renderer.domElement.height);
      }
      post.share(1);
      post.sky(sky, loan.wet());
      renderer.info.reset();
      mats.pond.shineOn.value = 0;
      // In the floor by the long lamps alone: the gleam of either of the two small ones, on a single dot of it, is spread out by the blur into a white ball.
      const [key, edge] = [sun.intensity, rim.intensity];
      sun.intensity = rim.intensity = 0;
      if (made && light > 0.01) shine.water(scene, camera, 0, mats, stands, hall);
      [sun.intensity, rim.intensity] = [key, edge];
      post.render(scene, camera, { time, dt, rush: 0, flash: 0, fade: 1, blur: 0, dry: true });
    },
    dispose() {
      asked++;
      closed = true;
      drop();
      undress(wardrobe);
      mats.dispose();
      for (const o of [env, word, grey, day, far, wall, floor, sheet, disc, sun, rim]) o.dispose();
      sun.shadow.map?.dispose();
    }
  };
}
