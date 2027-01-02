/** Puts it together: one renderer, the circuit in it, and a frame. */
import * as THREE from 'three';
import type { Sky } from '../circuits';
import type { Assets } from './assets';
import { createSky, type SkyRig } from './sky';
import { holding, warm } from './warm';
import { shadowTarget } from './slim';
import { detailFor } from './trees';
import { createWorld, type World } from './world';
import type { Ranges } from './bodies';
import { inHand, shapesOf, type Shapes } from './shapes';
import { wearOf, type Wear } from './wear';
import { createFleet, type Fleet } from './cars';
import { loadLand, type Land } from './land';
import { loadSights, type Lists } from './sights';
import { createCrews, type BoardWords, type Crews } from './crew';
import { createFx, type Fx } from './fx';
import { createStanding } from './standing';
import { createShades, type Shades } from './shades';
import { createRear, hanging, PARTS, type Light } from './mirror';
import { createShine } from './shine';
import { createStudio, type Studio } from './studio';
import { createPost, type Post } from './post';
import { createRig, type Rig } from './camera';
import { handheld } from '../records';
import { createPace, drawnSize, homeOf, keepHome, RUNGS, THRIFT, type Thrift } from '../frames';
import { RANK, myTurn } from '../turns';
import { wentOf } from './paddock';
import { wipedAt, workClock } from '../change';
import { homeInParts, type Home } from './home';
import { atBox, helmetIn, podiumInParts, type Helmet, type InParts, type Podium } from './podium';
import { byAndBy, createRehearsal } from './rehearsal';
import { besides, boxAt, comingBy, fromLine, laneOf, laneOffset, pitSide } from '../pits';
import { silence, uproarOf, type Uproar } from './mood';
import type { Cue, Story } from '../ceremony';
import { createGlad, type Glad } from '../glad';
import type { Arrival } from '../arrival';
import type { Look } from '../showcase';
import { TEAMS } from '../teams';
import type { Entry, Racer } from '../race';
import type { Track } from '../track';

/** Lets go of what an earlier card held without asking this one to delete it: it never had it, and says so of every piece. */
export function forgetting(gl: object, work: () => void): void {
  const own = gl as Record<string, unknown>;
  const calls = ['Buffer', 'Framebuffer', 'Program', 'Renderbuffer', 'Shader', 'Texture', 'VertexArray'].map(k => `delete${k}`);
  for (const k of calls) own[k] = () => {};
  try {
    work();
  } finally {
    for (const k of calls) delete own[k];
  }
}

/** For how many frames a phone keeps the picture that a lake has of its far bank: taken again for each of them it was a third of what the whole frame asked of the page. */
const LAKE = 3;

/**
 * On a shadow map with nine centimetres to a dot, a wheel gun or a lever throws nothing anybody could make out, and each is a draw
 * of its own: only what is as large as a wheel throws a shadow there. A wheel throws that of the light one that comes along with it.
 */
export function thrift(crew: THREE.Object3D): void {
  crew.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || !o.castShadow) return;
    const g = o.geometry as THREE.BufferGeometry;
    if (g instanceof THREE.InstancedBufferGeometry) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const { real, proxy } = g.userData as Partial<Ranges>;
    if (real && proxy) {
      o.onBeforeShadow = () => g.setDrawRange(...proxy);
      o.onAfterShadow = () => g.setDrawRange(...real);
    } else if (g.boundingSphere!.radius < 0.34) o.castShadow = false;
  });
}

/** What is a dot or less on a phone from any distance: the lettering on a tyre, a brake disc behind its spokes for as long as it does not glow, and what a mechanic holds in one hand. */
export interface Trifle {
  mesh: THREE.Mesh;
  /** Metres from which it is left out, through a normal lens. */
  out: number;
  /** What shows it from any distance once it glows. */
  glows: THREE.MeshStandardMaterial | null;
}
export function trifles(...roots: THREE.Object3D[]): Trifle[] {
  const found: Trifle[] = [];
  for (const root of roots) root.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    const name = (o.material as THREE.Material).name;
    if (name === 'letters' || name.startsWith('disc')) found.push({ mesh: o, out: 14, glows: name === 'letters' ? null : (o.material as THREE.MeshStandardMaterial) });
    else if (name === 'crewkit' && o.geometry.boundingSphere && o.geometry.boundingSphere.radius < 0.2) found.push({ mesh: o, out: 20, glows: null });
  });
  return found;
}
/** Leaves them out by the layer they are on, since whether they are visible is for whoever they belong to. */
export function overlook(some: readonly Trifle[], eye: THREE.Vector3, zoom: number): void {
  const { x, y, z } = eye;
  const by = zoom * zoom;
  for (let k = 0; k < some.length; k++) {
    const { mesh, out, glows } = some[k];
    const e = mesh.matrixWorld.elements;
    const away = ((e[12] - x) ** 2 + (e[13] - y) ** 2 + (e[14] - z) ** 2) * by;
    const hot = glows !== null && glows.emissiveIntensity > 0.02;
    // A little slack, or one at the limit would come and go.
    if (away > (out * 1.12) ** 2 && !hot) mesh.layers.mask = 0;
    else if (away < out * out || hot) mesh.layers.mask = 1;
  }
}

export type Quality = 'low' | 'medium' | 'high';

/** Samples to a pixel in the studio, at the least, whatever a race is driven with. */
const STILL = 2;
/** Seconds at a time in which a podium is brought to where it was. */
const REPLAYS = 0.1;
/** And no more of it than this, in seconds: by then they only go round, and whoever left it on for ten minutes would wait for all ten. */
const REPLAYED = 60;

const LEVELS: Record<Quality, { sheet: number; trees: number; sward: number; near: number; shot: number; cast: boolean; shadow: number; samples: number; livery: number; pixels: number; most: number; fx: number; fancy: boolean; rear: number; shine: number; speck: number; sight: number; behind: [number, number]; lite: boolean }> = {
  low: { sheet: 2048, trees: 0.55, sward: 0, near: 55, shot: 192, cast: false, shadow: 1024, samples: 0, livery: 512, pixels: 1.35, most: 1.1e6, fx: 0.5, fancy: false, rear: 256, shine: 0.3, speck: 2.4, sight: 0.6, behind: [3, 420], lite: true },
  medium: { sheet: 4096, trees: 0.85, sward: 96, near: 85, shot: 256, cast: true, shadow: 2048, samples: 4, livery: 1024, pixels: 1.5, most: 2.1e6, fx: 1, fancy: true, rear: 512, shine: 0.4, speck: 0.6, sight: 0.8, behind: [2, 900], lite: false },
  high: { sheet: 4096, trees: 1, sward: 128, near: 115, shot: 256, cast: true, shadow: 4096, samples: 4, livery: 1024, pixels: 2, most: 3.7e6, fx: 1.3, fancy: true, rear: 704, shine: 0.5, speck: 0.3, sight: 1, behind: [2, 900], lite: false }
};

export interface Stage {
  renderer: THREE.WebGLRenderer;
  rig: Rig;
  world: World | null;
  fleet: Fleet | null;
  fx: Fx | null;
  /** Builds a circuit and its field. Heavy: about a second. */
  load(t: Track, entries: Entry[], player: number): Promise<void>;
  /** A new field on the circuit already built. Settled once it can be drawn without a hitch. */
  recast(entries: Entry[], player: number): Promise<void>;
  /** Does ahead whatever `recast` with these would have to do first, a little at a time and with the field that is out there going on. */
  prepare(entries: Entry[], player: number): Promise<void>;
  /** The browser has taken the card away and what was on it is not back yet. */
  readonly lost: boolean;
  /** Something is being made ready: nothing is to move meanwhile. */
  readonly busy: boolean;
  /** 2 when only thirty frames a second are to be drawn, and for how many seconds it has had to. */
  readonly least: number;
  /** What the page leaves out for want of time, and how long it worked for the last frame, in seconds, which is how that is known. */
  readonly thrift: Thrift;
  work: number;
  readonly strain: number;
  resize(w: number, h: number): void;
  /** True from a change of size, or a circuit laid afresh, until a frame is drawn: whoever holds the picture still draws it again. */
  readonly stale: boolean;
  frame(cars: Racer[], player: number, dt: number, o: { aid: boolean; rush: number; flash: number; fade: number; blur?: number; rear?: boolean; shine?: boolean; laps?: number; /** How far a wet line has dried; left out, as it was (a film or a photograph of the same race). */ dried?: number; /** Whether engines are running on the spot. */ hot?: boolean }): void;
  /** Where the people sit, for whoever plans the way home. */
  readonly seats: Float32Array;
  /** What is heard of the people in the stands where the car is, or the podium. */
  readonly uproar: Uproar;
  /** Puts the first three (places in `field`) on the podium, and gives back the field with the player's car parked in front of it. `crowned` is for a season that was won. */
  podium(field: Racer[], who: number, top: number[], title: string, seed?: number, crowned?: boolean): Racer[];
  /** The car of one of those three rolls up to its board, and its driver gets out. Gives back the field with it in the lane, and says how long it lasts. */
  arrive(field: Racer[], who: number, top: number[], seed?: number): { cars: Racer[]; plan: Arrival };
  /** What is to be heard at that podium, and how far into it we are; nothing while there is none. */
  readonly feast: { cues: readonly Cue[]; time: number } | null;
  /** Has one of them built and with the card while something else is on, so that the cut to it finds everything there. What is asked for again in other words is built anew. */
  rehearse(what: 'home' | 'podium', field: Racer[], who: number, top: number[], title: string, seed?: number, crowned?: boolean): void;
  /** A car on show at its own box. */
  show(field: Racer[], who: number): Racer[];
  /** The studio the cars are chosen in, on this card but with nothing of a circuit in it, made when it is first asked for. The field on the circuit makes room for it, so a `recast` is due before anybody drives. */
  studio(): Studio;
  /** The studio is closed, and nothing of it is kept. */
  leave(): void;
  /** The scene is over: everything as it was. */
  strike(): void;
  /** The camera of whichever scene is on. A car on show can be looked at from where somebody has turned it to. */
  film(cars: Racer[], who: number, dt: number, look?: Look): void;
  /** The camera has jumped: nothing on screen carries over from the last frame. */
  cut(): void;
  dispose(): void;
}

/** How long a circuit that is being built waits for a car that is asked for meanwhile, ms. */
const YIELDS = 30000;
/** Why one is not built any further: something else was asked for, or the page has a new stage. */
const UNWANTED = new Error('nobody waits for it');

/** `stock` fetches the pictures and the models. The page keeps no copy of what the card has, so it is asked again when the card is taken away. */
export function createStage(canvas: HTMLCanvasElement, stock: (sky: Sky) => Promise<Assets>, quality: Quality, words?: BoardWords): Stage {
  const q = LEVELS[quality];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance', stencil: false });
  // Asking each shader how it went has the page wait for it, all told for most of a second on a slow phone.
  if (!import.meta.env?.DEV) renderer.debug.checkShaderErrors = false;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  const rear = createRear(renderer, q.rear, q.behind[1]);
  const post: Post = createPost(renderer, q.samples, q.fancy, rear.texture, q.lite);
  const shine = createShine(renderer, q.shine);
  const glass = new THREE.Vector4();
  const rig = createRig();
  const scene = new THREE.Scene();
  // Once a frame, by `frame`, and not again for the mirrors and the reflections.
  scene.matrixWorldAutoUpdate = false;
  let sky: SkyRig | null = null;
  let assets: Assets | null = null;
  let asking: Promise<Assets> | null = null;
  let crews: Crews | null = null;
  const staff = (t: Track, entries: Entry[], player: number, kit = assets!): void => {
    if (crews) {
      scene.remove(crews.group);
      crews.dispose();
    }
    crews = createCrews(t, stage.fleet!, kit.figure, entries[player].team, player, words, entries[player].driver?.number ?? 0);
    if (q.lite) thrift(crews.group);
    scene.add(crews.group);
    if (q.lite) small = trifles(crews.group, stage.fleet!.group);
  };
  let small: Trifle[] = [];
  /** What the field throws on a phone's shadow map, in a few draws. */
  let shades: Shades | null = null;
  const shade = (fleet: Fleet | null): void => {
    if (shades) {
      scene.remove(shades.group);
      shades.dispose();
    }
    shades = fleet && q.lite ? createShades(fleet.group) : null;
    if (shades) scene.add(shades.group);
  };
  const map = renderer.shadowMap;
  const plain = map.render;
  const standing = q.lite ? createStanding(renderer, plain) : null;
  if (standing) map.render = (lights, of, camera) => {
    // The renderer asks for it with every picture, and only one in a frame has the sun in it: what is drawn on the glass has none, and the mirrors make do with the map there is.
    if (!lights.length || (!map.autoUpdate && !map.needsUpdate)) return plain.call(map, lights, of, camera);
    shades?.cast();
    // While things are only being made ready they are in the scene by themselves.
    if (stage.world && of.children.includes(stage.world.scene)) standing.draw(lights, of, camera, stage.world.cast);
    else plain.call(map, lights, of, camera);
    shades?.rest();
  };
  let track: Track | null = null;
  let steps: Podium | Home | null = null;
  let filmed = 0;
  /** What whoever has a new seat does in it. */
  let greets: Glad | null = null;
  /** What a driver wears on foot is what was seen in the car. */
  const helmetOf = (k: number): Helmet | null => (stage.fleet ? helmetIn(stage.fleet.views[k].root) : null);
  const NOBODY = new Float32Array(0);
  /** Puts that up. `hand` is the field as whoever asked for it has it: after a lost card it is given the cars of the new one, which goes on `since` seconds in, as the clock of it is theirs, and with it the shape of the screen it was planned for, whatever that has been turned to since. */
  const comesIn = (field: Racer[], who: number, top: number[], seed: number, hand: Racer[] = [], since = 0, tall = upright()): { cars: Racer[]; plan: Arrival } => {
    stage.strike();
    const it = rehearsal.take('home', field, ...homeFor(field, who, top, seed, tall));
    staged = at => void comesIn(field, who, top, seed, hand, at, tall);
    steps = it;
    scene.add(it.group);
    stage.fx?.clear();
    // Whoever was in front is out of the car by now, and whoever is still to come is not there yet.
    alone(top.slice(0, top.indexOf(who) + 1), true);
    if (since) it.update(since, rig.camera.position);
    filmed = since;
    hand.splice(0, hand.length, ...it.cars);
    post.cut();
    return { cars: hand, plan: it.plan };
  };
  /** The same for the podium. */
  const crowns = (field: Racer[], who: number, top: number[], title: string, seed?: number, crowned?: boolean, since = 0): Racer[] => {
    stage.strike();
    if (!track || !sky) return field;
    staged = at => void crowns(field, who, top, title, seed, crowned, at);
    const it = rehearsal.take('podium', field, ...podiumFor(field, who, top, title, seed, crowned));
    steps = it;
    // Whoever did not want to see the car come in has no use for it any more.
    rehearsal.drop('home');
    scene.add(it.group);
    stage.fx?.clear();
    alone([who], true);
    // In short steps: what is sprayed and how wet they are goes by how long it has been going on.
    const been = Math.min(since, REPLAYED);
    for (let at = 0; at < been; at += REPLAYS) it.update(Math.min(REPLAYS, been - at), rig.camera.position);
    filmed = been;
    post.cut();
    return it.cars;
  };
  /** Only these cars are to be seen. */
  const alone = (who: number[] | null, empty = false): void => stage.fleet?.views.forEach((v, k) => {
    v.root.visible = !who || who.includes(k);
    for (const o of v.driver) o.visible = !(empty && who?.includes(k));
  });
  /** A car out of the picture throws nothing up either. */
  const there = (k: number): boolean => stage.fleet?.views[k].root.visible ?? true;
  /** A phone's mirror is made of light cars and of what can be made out in it, and has no use for people but in the lane. */
  let crowded = false;
  /** How loud the people in the stands are, and with which hand of the camera towards them. */
  const uproar = silence();
  const hand = new THREE.Vector3();
  /** Coloured smoke over the stands where there is any, at no more than this many places: those that the camera has in front of it. */
  const BURNING = 3;
  const burning = new Int32Array(BURNING);
  const burn = (dt: number, camera: THREE.Camera): void => {
    const { torches, burns } = stage.world!.surfaces.mood;
    if (!burns || !torches.length || !dt) return;
    camera.getWorldDirection(hand).multiplyScalar(70).add(camera.position);
    const off = (k: number): number => (k < 0 ? 150 : Math.hypot(torches[k].p[0] - hand.x, torches[k].p[2] - hand.z));
    burning.fill(-1);
    for (let k = 0; k < torches.length; k++) {
      // Each goes out in its own time.
      if (burns < 9 * torches[k].luck) continue;
      let n = BURNING;
      while (n > 0 && off(k) < off(burning[n - 1])) {
        if (n < BURNING) burning[n] = burning[n - 1];
        n--;
      }
      if (n < BURNING) burning[n] = k;
    }
    for (const k of burning) if (k >= 0) stage.fx!.flare(torches[k].p, torches[k].drift, torches[k].colour, dt);
  };
  const lighter: Light = (from, sharp, part) => {
    const moves = part === PARTS - 1;
    if (moves) stage.fleet!.small(from);
    else stage.world!.small(from, sharp, part);
    stage.world!.scene.visible = !from || !moves;
    stage.fleet!.group.visible = stage.fx!.group.visible = !from || moves;
    sky!.dome.visible = !from || part === 0;
    if (crews) crews.group.visible = !from || (moves && crowded);
  };
  let time = 0;
  /** How far the line has dried in what was last driven. */
  let dried = 0;
  let glance = 0;
  let width = 1;
  let height = 1;
  // The picture gives way before the frame rate does, and what a machine can keep up with is remembered from one circuit to the next.
  let home = homeOf(quality, quality === 'low' ? 3 : 0);
  const pace = createPace(home, handheld());
  post.share(RUNGS[pace.rung].scale);
  // Setting a canvas's size wipes it, so it only ever happens right before a draw.
  let stale = false;
  /** Pixels from top to bottom of the whole picture. */
  let drawn = 1;
  const across = new THREE.Vector3();
  const upward = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const apply = (): void => {
    stale = false;
    // Four samples to a pixel of a big sharp screen come to half a gigabyte, for detail nobody can see at speed.
    const [w, h] = drawnSize(width, height, globalThis.devicePixelRatio || 1, q.pixels, q.most);
    drawn = h;
    renderer.setSize(w, h, false);
    post.size(w, h);
    shine.size(w, h);
    rig.camera.aspect = width / height;
    rig.camera.updateProjectionMatrix();
  };

  /** Counts the loads, so that one overtaken by a later one, or by the stage's end, never puts its circuit up. */
  let loads = 0;
  /** Makes these and what the field may yet need ready for the card, for as long as it is still the same field. Frames drawn meanwhile say nothing of how fast the machine is. */
  const ready = async (roots: THREE.Object3D[], last?: () => void): Promise<void> => {
    const [mine, fleet] = [loads, stage.fleet!];
    const wanted = (): boolean => mine === loads && fleet === stage.fleet;
    pace.hold(true);
    try {
      await warm(renderer, scene, q.samples, [...roots, ...fleet.later()], wanted, last, yields, rear.samples);
    } finally {
      if (wanted()) pace.hold(false);
    }
  };
  /** Whether the screen is a phone's, held upright. */
  const upright = (): boolean => rig.camera.aspect < 0.75;
  /** What both scenes after the flag need to be built. */
  const homeFor = (field: Racer[], who: number, top: number[], seed: number): [as: string, work: () => InParts<Home>] =>
    [[who, ...top, seed].join(), () => homeInParts(track!, assets!.figure, field, who, top, seed, helmetOf(who))];
  const podiumFor = (field: Racer[], who: number, top: number[], title: string, seed?: number, crowned?: boolean): [as: string, work: () => InParts<Podium>] =>
    [[who, ...top, title, seed, crowned].join(), () => podiumInParts(track!, assets!.figure, sky!.sun, field, who, top, title, seed, crowned, helmetOf(who))];
  const rehearsal = createRehearsal((group, wanted) => {
    const mine = loads;
    return warm(renderer, scene, q.samples, [group], () => mine === loads && wanted());
  }, () => new Promise(r => setTimeout(r)));
  /** Lets go of the shaders that are kept for the scenes after the flag. */
  let unheld: (() => void) | null = null;
  /**
   * Both of those scenes built for nobody, once on a stage, a piece at a time after its first circuit is up, and only their shaders kept: eighteen of them
   * came within a few seconds of the finish. Nobody waits for it, least of all whoever is on their way to a first race: it goes on behind the film. A field
   * that is changed meanwhile has it begun again.
   */
  const unseen = async (entries: Entry[], player: number): Promise<void> => {
    if (unheld || !stage.fleet) return;
    const [mine, fleet, made] = [loads, stage.fleet, [] as (Home | Podium)[]];
    const wanted = (): boolean => mine === loads && fleet === stage.fleet && !lost && !over;
    // Whoever waited for the circuit has their turn first, and may have another field for it.
    await rest();
    if (!wanted()) return;
    pace.hold(true);
    try {
      const cast = entries.map(entry => ({ entry }) as Racer);
      const first = [...new Set([player, ...entries.keys()])].slice(0, 3);
      for (const work of [homeFor(cast, player, first, 1)[1], podiumFor(cast, player, first, '')[1]]) {
        const it = wanted() ? await byAndBy<Home | Podium>(work(), async () => (await rest(), yields()), wanted) : null;
        if (!it) return;
        made.push(it);
      }
      const groups = made.map(o => o.group);
      if (wanted()) await warm(renderer, scene, q.samples, groups, wanted, undefined, yields);
      if (wanted()) unheld ??= holding(groups);
    } catch {
      // Then they are compiled when they are wanted, as they used to be.
    } finally {
      made.forEach(o => o.dispose());
      if (wanted()) pace.hold(false);
    }
  };
  let field: [Entry[], number] | null = null;
  // A browser may take the card away, from a phone's page in the background above all. The page keeps no copy of a circuit, so it is built again.
  /** The load still waiting for its files, which will build on the new card by itself. */
  let fetching = 0;
  /** Puts up again the closing scene that is on, and the one the next load has to. */
  let staged: ((since: number) => void) | null = null;
  let encore: (() => void) | null = null;
  const again = (): void => {
    // With no circuit up yet there is nothing to build again, and the studio is made anew by whoever has it open.
    if (!track && !fetching) lost = false;
    if (!track || !field || fetching) return;
    const [then, since] = [staged, filmed];
    encore = then && ((): void => then(since));
    // Should it fail, `lost` stays up, and whoever is watching it starts over on a fresh canvas.
    stage.load(track, ...field).catch(() => void (busy = false));
  };
  let lost = false;
  let busy = false;
  let studio: Studio | null = null;
  /** What stands in the scene was made on a card that has been taken away since. */
  let former = false;
  const gone = (): void => {
    forgetting(renderer.getContext(), () => {
      studio?.dispose();
      post.smooth(q.samples);
    });
    studio = null;
    former = Boolean(track);
    unheld = null;
    lost = true;
    assets = null;
  };
  canvas.addEventListener('webglcontextlost', gone);
  canvas.addEventListener('webglcontextrestored', again);
  /** What was asked for is up, unless the card went meanwhile or something newer was asked for. */
  const settle = (mine: number, fleet: Fleet | null): void => {
    if (mine !== loads || fleet !== stage.fleet) return;
    busy = false;
    stale = true;
    if (!renderer.getContext().isContextLost()) lost = false;
  };
  /** Whatever goes wrong while it is made ready, nothing is being made ready any more. */
  const freed = async <T>(work: () => Promise<T>): Promise<T> => {
    const mine = loads;
    try {
      return await work();
    } catch (error) {
      if (mine === loads) busy = false;
      throw error;
    }
  };
  const rest = (ms = 0): Promise<void> => new Promise(r => setTimeout(r, ms));
  /** This stage is no more. */
  let over = false;
  /** Whoever is choosing a car waits for that and not for a circuit they have yet to drive on; but a car that never comes holds nothing up for good. */
  let patience = YIELDS;
  const yields = async (): Promise<void> => {
    const since = performance.now();
    await Promise.race([myTurn(RANK.circuit), rest(patience)]);
    patience = Math.max(0, patience - (performance.now() - since));
  };
  /** Between two stretches of building a circuit, which ends there and then if there is nothing left to build it for: a page that has a new stage already is not to have two of them. */
  const breath = async (): Promise<void> => {
    await rest();
    await yields();
    if (over) throw UNWANTED;
  };
  /** On a phone, whose shadows are coarse as well, everything has a lighter layer. */
  const coarse = q.shadow < 2048;
  /** What a field is made of, a piece at a time: its shapes, which are only made once, and what it wears. Null when this stage is gone. `ahead`: for the one after that which is out there. */
  const worked = async (t: Track, kit: Assets, entries: Entry[], player: number, ahead = false): Promise<[Shapes, Wear] | null> => {
    try {
      return [await shapesOf(kit, coarse, pitSide(t), breath), await wearOf(kit, entries, player, q.livery, breath, ahead)];
    } catch (why) {
      if (why === UNWANTED) return null;
      throw why;
    }
  };
  /** Settled when the circuit that is being built is up, or has been given up for another: the next waits for that, so that there are never two. */
  let building: Promise<void> | null = null;
  /** Has nobody on the circuit any more, for as long as it stands empty. */
  const vacate = (): void => {
    if (!stage.fleet || busy) return;
    shade(null);
    small = [];
    if (crews) {
      scene.remove(crews.group);
      crews.dispose();
      crews = null;
    }
    scene.remove(stage.fleet.group);
    stage.fleet.dispose();
    stage.fleet = null;
  };
  /** Takes down the circuit that is up. */
  const clear = (): void => {
    const all = (): void => {
      stage.strike();
      rehearsal.drop();
      stage.world?.dispose();
      shade(null);
      standing?.of(null);
      stage.fleet?.dispose();
      stage.fx?.dispose();
      crews?.dispose();
      sky?.dispose();
      scene.clear();
      scene.environment = null;
      // What was drawn last is remembered by the lists it was drawn from.
      renderer.renderLists.dispose();
    };
    if (former) forgetting(renderer.getContext(), all);
    else all();
    former = false;
    stage.world = stage.fleet = stage.fx = crews = sky = null;
    small = [];
    rig.leafy = () => false;
  };
  const air = new THREE.Vector4();
  const plume = new THREE.Vector3();
  const eyes = new THREE.Vector3();
  /** The air over the engine of the car the camera is nearest to; from far off, over the whole of its row. */
  function shimmer(cars: Racer[]): THREE.Vector4 | null {
    const cam = rig.camera;
    let near: Racer | null = null;
    let least = Infinity;
    for (const c of cars) {
      const far = Math.hypot(c.x - cam.position.x, c.z - cam.position.z);
      if (far < least) [near, least] = [c, far];
    }
    if (!near || near.vx > 6) return null;
    cam.updateMatrixWorld();
    plume.set(near.x - Math.cos(near.a) * 1.3, near.y + 0.85, near.z - Math.sin(near.a) * 1.3);
    const deep = -eyes.copy(plume).applyMatrix4(cam.matrixWorldInverse).z;
    if (deep < 0.6) return null;
    const tall = 2 * deep * Math.tan((cam.fov * Math.PI) / 360);
    // Half a metre beyond it is behind it.
    eyes.set(0, 0, -deep - 0.5).applyMatrix4(cam.projectionMatrix);
    plume.project(cam);
    return air.set(plume.x * 0.5 + 0.5, plume.y * 0.5 + 0.5, (1.1 + least * 0.11) / tall, eyes.z * 0.5 + 0.5);
  }
  const stage: Stage = {
    renderer, rig, world: null, fleet: null, fx: null,
    get lost() {
      return lost;
    },
    get busy() {
      return busy;
    },
    get stale() {
      return stale;
    },
    get seats() {
      return stage.world?.surfaces.mood.seats ?? NOBODY;
    },
    get uproar() {
      return uproar;
    },
    get least() {
      return pace.least;
    },
    get thrift() {
      return THRIFT[pace.thrift];
    },
    work: 0,
    get strain() {
      return pace.strain;
    },
    async load(t, entries, player) {
      const mine = ++loads;
      patience = YIELDS;
      const after = encore;
      encore = null;
      fetching = mine;
      busy = true;
      // The circuit there was goes before anything is asked for the next: with both on hand at once a phone's page is thrown out. The pictures in the page's
      // hands are let go of as well, and twice the page gets a moment, which is when a browser clears up after itself.
      while (building) await building;
      if (mine !== loads) return;
      if (stage.world || sky) {
        clear();
        await rest(30);
        await rest(30);
        if (mine !== loads) return;
      }
      // Neither waits for the other: on a slow line that is two trips there and back.
      const ground = Promise.all([loadLand(t.id), q.lite ? loadSights(t.id) : null]);
      ground.catch(() => {});
      const gather = async (): Promise<[Assets, THREE.Texture, Land, Lists | null]> => {
        for (;;) {
          const kit = (assets ??= await (asking ??= stock(t.def.sky).finally(() => void (asking = null))));
          const [map, [land, sights]] = await Promise.all([kit.sky(t.def.sky), ground]);
          // Taken away meanwhile, the card took what was already on it along.
          if (kit === assets || mine !== loads) return [kit, map, land, sights];
        }
      };
      // Its own hold on them: a card taken away while the circuit is being built takes `assets` along, and what is half built is built to the end and then again.
      const [kit, map, land, sights] = await gather().finally(() => {
        if (fetching === mine) fetching = 0;
        if (mine === loads) busy = false;
      });
      if (mine !== loads) return;
      busy = true;
      await freed(async () => {
        await yields();
        if (mine !== loads) return;
        former = false;
        track = t;
        field = [entries, player];
        sky = createSky(renderer, t.def, map);
        const making = createWorld(t, kit, land, sky, q, renderer, entries[player]?.team, async () => {
          await breath();
          // One whose card has been taken away is finished all the same: what it has made went with that card, and is let go of as a whole.
          if (mine !== loads && kit === assets) throw UNWANTED;
        });
        building = making.then(() => {}, () => {}).then(() => void (building = null));
        const made = await making.catch((why: unknown) => {
          if (why === UNWANTED) return null;
          throw why;
        });
        if (over || !made) return made?.dispose();
        stage.world = made;
        const worn = await worked(t, kit, entries, player);
        await yields();
        // Something else was asked for meanwhile: whoever did takes this one down first.
        if (mine !== loads || !worn) return;
        // Made for the circuit as it is built on a phone, which is who needs them.
        stage.world.look(sights);
        // Nothing in it ever moves.
        const still = stage.world.scene;
        still.updateMatrixWorld(true);
        still.updateMatrixWorld = () => {};
        shine.of(still, stage.world.surfaces);
        rig.leafy = stage.world.leafy;
        stage.fleet = createFleet(t, ...worn, stage.world.surfaces, entries, player, rear.texture, q.sight, coarse);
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
        // Three centimetres: with more, light leaks round anything as thin as a windscreen.
        light.shadow.bias = -0.00012;
        // As much more as a coarser map's own squares are larger, or a wall the sun only grazes throws its shadow on itself, in a weave.
        light.shadow.normalBias = 0.03 * Math.max(1, 3072 / q.shadow);
        // The places it is asked at are turned from pixel to pixel, which is a weave where they lie far apart: over the coarse map's large squares, closer.
        light.shadow.radius = q.shadow < 2048 ? 1 : 2;
        light.shadow.map = shadowTarget(renderer, light);
        standing?.of(stage.world.scene, light);
        scene.add(sky.dome, stage.world.scene, stage.fleet.group, stage.fx.group, light, light.target);
        shade(stage.fleet);
        staff(t, entries, player, kit);
        post.sky(sky, Boolean(t.def.wet));
        post.cut();
        rig.forget();
        across.set(0, 1, 0).cross(sky.sun).normalize();
        upward.copy(sky.sun).cross(across);
        // The targets as well are made while nothing is on. With the studio open they are there already, and the picture is its own.
        if (!studio) apply();
        after?.();
        await stage.world.laid;
        await yields();
        if (mine !== loads) return;
        await ready([scene], () => studio || (post.render(new THREE.Scene(), rig.camera, { time: 0, dt: 0, rush: 0, flash: 0, fade: 0, blur: 0 }), post.cut()));
        settle(mine, stage.fleet);
        void unseen(entries, player);
      });
    },
    async recast(entries, player) {
      const [t, world] = [track, stage.world];
      if (!t || !world) return;
      busy = true;
      const [mine, kit] = [loads, assets!];
      await freed(async () => {
        const worn = await worked(t, kit, entries, player);
        if (mine !== loads || !worn) return;
        field = [entries, player];
        stage.strike();
        shade(null);
        if (stage.fleet) {
          scene.remove(stage.fleet.group);
          stage.fleet.dispose();
        }
        stage.fleet = createFleet(t, ...worn, world.surfaces, entries, player, rear.texture, q.sight, coarse);
        scene.add(stage.fleet.group);
        shade(stage.fleet);
        staff(t, entries, player);
        stage.fx?.clear();
        post.cut();
        rig.forget();
        const fleet = stage.fleet;
        await ready([fleet.group, crews!.group]);
        settle(mine, fleet);
        void unseen(entries, player);
      });
    },
    async prepare(entries, player) {
      if (track && assets && !lost) await worked(track, assets, entries, player, true);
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
      dried = o.dried ?? dried;
      stage.world.surfaces.dried.value = dried;
      const eye = rig.camera.position;
      crews?.update(cars, dt, eye, o.laps);
      steps?.update(dt, eye);
      stage.fleet.update(cars, dt, rig.camera, drawn * RUNGS[pace.rung].scale, THRIFT[pace.thrift].sight);
      const me = cars[player];
      if (steps) spot.copy(steps.group.position);
      else spot.set(me.x + Math.cos(me.a) * 24, me.y, me.z + Math.sin(me.a) * 24);
      // The whole team is on its feet as whoever comes home on the podium goes by, and quiet once he is being filmed.
      const figure = assets!.figure;
      // As the car goes by them, and not once anything is being filmed, or they wave behind every picture of it.
      figure.home = me.finished && me.position <= 3 && !steps ? figure.home ?? { how: 1, at: time } : null;
      figure.went = wentOf(me.pit, time) ?? figure.home;
      const mine = fromLine(track!, me.place.s);
      const leaving = me.pit?.phase === 'out' && mine > laneOf(track!).out;
      stage.world.surfaces.mood.update(cars, player, dt, eye, o.laps ?? 0, steps ? steps.stir() : 0);
      uproarOf(stage.world.surfaces.mood, spot.x, spot.z, hand.setFromMatrixColumn(rig.camera.matrixWorld, 0), uproar);
      stage.world.pitExit(cars.some(c => c !== me && !c.pit && (leaving ? besides(track!, mine, me.vx, c.place.s, c.place.d, c.vx) : comingBy(track!, c.place.s, c.place.d, c.vx))));
      stage.world.marshals.update(cars, dt, Boolean(o.laps));
      stage.world.update(time, rig.camera, 0.62 / Math.tan((rig.camera.fov * Math.PI) / 360), spot, Math.min(RUNGS[pace.rung].detail, detailFor(drawn * RUNGS[pace.rung].scale * 1.25)), drawn * RUNGS[pace.rung].scale);
      stage.fleet.views[player].head.visible = !rig.seated(me);
      if (pace.rung < RUNGS.length - 2) burn(dt, rig.camera);
      stage.fx.update(cars, player, dt, rig.camera, o.aid, rig.seated(me), there, dried);
      // The shadow box leads the car, and moves in whole texels of the light's own plane so edges hold still.
      const step = 92 / q.shadow;
      if (standing) standing.box(spot, across, upward, sky.sun, step);
      else {
        const u = spot.dot(across);
        const v = spot.dot(upward);
        spot.addScaledVector(across, Math.round(u / step) * step - u).addScaledVector(upward, Math.round(v / step) * step - v);
      }
      sky.light.target.position.copy(spot);
      sky.light.position.copy(sky.sun).multiplyScalar(130).add(spot);
      renderer.info.reset();
      scene.updateMatrixWorld();
      if (q.lite) overlook(small, eye, Math.tan((rig.camera.fov * Math.PI) / 360) / 0.62);
      // The car's own mirrors are in sight from the seat, unless the screen is too narrow to hold them.
      const seat = rig.seated(me) && width > height * 1.25;
      const hung = Boolean(o.rear) && !seat;
      // The reflections belong to the main camera: the mirrors make do with the sky.
      stage.world.surfaces.shine.shineOn.value = 0;
      stage.world.surfaces.pond.shineOn.value = 0;
      // On the way out of the pits they are turned to the circuit, for whoever is coming by there.
      crowded = Boolean(me.pit);
      glance += ((leaving ? -pitSide(track!) : 0) - glance) * (1 - Math.exp(-dt * 3.5));
      if (Math.abs(glance) < 0.004) glance = 0;
      // From outside it is only a glint on the car, and on a phone the picture of a stop has enough to draw without.
      const every = seat || hung ? q.behind[0] : q.lite && me.pit?.phase === 'stop' ? Infinity : 8;
      rear.draw(scene, me, track!.grade[me.place.i], stage.fleet.own, every, glance, q.lite ? lighter : null, THRIFT[pace.thrift].mirror);
      if (o.shine && RUNGS[pace.rung].shine) {
        if (track!.def.wet) shine.road(scene, rig.camera, track!, me, stage.world.surfaces, stage.fleet.reflected, stage.fx.group);
        else {
          const level = stage.world.pond(rig.camera);
          if (level !== null) shine.water(scene, rig.camera, level, stage.world.surfaces, stage.fleet.reflected, stage.fx.group, q.lite ? LAKE : 1);
        }
      }
      const { half, tall, top } = hanging(width, height);
      post.render(scene, rig.camera, { time, dt, rush: o.rush, flash: o.flash, fade: o.fade, blur: o.blur ?? 1, seated: rig.seated(me), wiped: me.pit?.phase === 'stop' && me.pit.jobs.length === 1 ? wipedAt(workClock(me.pit)) * pitSide(track!) : 0, heat: o.hot ? shimmer(cars) : null, glass: hung ? glass.set(0.5, 1 - tall - top / height, half, tall) : null });
      if (pace.frame(dt, stage.work)) post.share(RUNGS[pace.rung].scale);
      if (pace.home !== null && pace.home !== home) keepHome(quality, (home = pace.home));
    },
    arrive: (field, who, top, seed = 1) => comesIn(field, who, top, seed),
    get feast() {
      return steps && 'cues' in steps ? steps : null;
    },
    podium: (field, who, top, title, seed, crowned) => crowns(field, who, top, title, seed, crowned),
    rehearse(what, field, who, top, title, seed, crowned) {
      if (!track || !sky || lost) return;
      if (what === 'home') void rehearsal.begin(what, field, ...homeFor(field, who, top, seed ?? 1));
      else void rehearsal.begin(what, field, ...podiumFor(field, who, top, title, seed, crowned));
    },
    show(field, who) {
      stage.strike();
      if (!track) return field;
      staged = () => void stage.show(field, who);
      stage.fx?.clear();
      alone([who]);
      post.cut();
      const u = boxAt(TEAMS[field[who].entry.team].rank);
      return field.map((c, k) => (k === who ? atBox(track!, c, u, laneOffset(track!, u, u)) : c));
    },
    studio() {
      if (stale) apply();
      vacate();
      if (studio) return studio;
      // One car, large and slow, on dark ground: without them its edges are rows of dots that crawl.
      const samples = Math.max(q.samples, STILL);
      post.smooth(samples);
      return (studio = createStudio({ renderer, post, shine, samples, livery: q.livery, shadow: q.shadow, lite: q.lite, wet: () => Boolean(track?.def.wet), shapes: () => assets && inHand(assets, coarse) }));
    },
    leave() {
      if (!studio) return;
      studio.dispose();
      studio = null;
      post.smooth(q.samples);
      // A circuit that was laid meanwhile has not had the targets made for it, nor a wet one its lens.
      stale = true;
      post.share(RUNGS[pace.rung].scale);
      if (sky) post.sky(sky, Boolean(track?.def.wet));
      post.cut();
    },
    strike() {
      filmed = 0;
      greets = null;
      for (const v of stage.fleet?.views ?? []) v.glad = null;
      staged = null;
      if (steps) {
        steps.strike?.();
        scene.remove(steps.group);
        steps.dispose();
        steps = null;
      }
      alone(null);
    },
    film(cars, who, dt, look) {
      filmed += dt;
      if (steps) void (steps.view(rig.camera, rig.calm) && post.cut());
      else {
        if (look) rig.pose(cars[who], look, pitSide(track!));
        else if (rig.garage(cars[who], filmed, pitSide(track!))) post.cut();
        // A hand up to the new crew, and then whatever else comes into his head.
        stage.fleet!.views[who].glad = (greets ??= createGlad(who + filmed * 1e6, 1, 1)).at(filmed - 1.2, 1);
      }
    },
    cut() {
      post.cut();
      rig.snap();
    },
    dispose() {
      over = true;
      canvas.removeEventListener('webglcontextlost', gone);
      canvas.removeEventListener('webglcontextrestored', again);
      loads++;
      studio?.dispose();
      steps?.dispose();
      rehearsal.drop();
      unheld?.();
      stage.world?.dispose();
      shade(null);
      standing?.of(null);
      stage.fleet?.dispose();
      stage.fx?.dispose();
      sky?.dispose();
      post.dispose();
      rear.dispose();
      shine.dispose();
      crews?.dispose();
      renderer.dispose();
      // Now, and not whenever the browser gets round to it.
      renderer.forceContextLoss();
    }
  };
  return stage;
}
