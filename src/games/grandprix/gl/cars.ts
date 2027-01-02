/** The field: one modelled car dressed sixteen ways, leaning, steering and spinning its wheels. */
import * as THREE from 'three';
import { ghostShow } from '../feel';
import type { Surfaces } from './materials';
import type { Ranges } from './bodies';
import { createDash, createHands, seatOf, wheelPrint } from './cockpit';
import { sent } from './slim';
import { coloursOf, madeOf, tubeOf, type Lacquer } from './finish';
import { isSecond, schemeOf } from './livery';
import { glazed, OWN_ALPHA, patterned } from './makes';
import { mirrorGlass } from './mirror';
import type { Kind, Lod, Shapes } from './shapes';
import type { Wear } from './wear';
import { createWheels, FRONT, REAR, retire, rolled, type Carried, type Turning } from './wheels';
import { TEAMS, type TeamId } from '../teams';
import { CUTS } from './figure';
import type { Entry, Racer } from '../race';
import type { GladPose } from '../glad';
import { leans, lolls, looks, stands, stops } from '../ride';
import { createShifts } from '../shifts';
import { TEMPER, type Temper } from '../temper';
import type { Pieces } from './pieces';
import { hung, type State } from '../change';
import { groundY, locate, sampleAt, type Place, type Surface, type Track } from '../track';
import { WHEELS, wingState, type Part } from '../damage';
import { drawnY, perch } from '../underfoot';
import { kerbOf, kerbSeen, pushAt, thump } from '../feel';
import { clamp } from '../../engine/math';
import { REFLECTED } from './shine';

const LEVEL: [number, number] = [0, 0];
/** How far a kerb has the side of a car up that is on it, m. */
const CURB = 0.022;
/** What a car carries where that wing goes: something of one that is gone is always left. */
const onIt = (health: number): State | 'torn' => (wingState(health) === 'gone' ? 'torn' : wingState(health));

/**
 * What the wheels wear: x on the tread and y up the wall of each. Treads scrub clean on the road, the wall only by and by. A wheel that the
 * crew take off keeps what it had (`worn`), and the one that goes on instead has none of it, though the rules have the old ones until the car goes.
 */
export function caked(v: Pick<CarView, 'dirt' | 'work' | 'spun' | 'changed'>, c: Pick<Racer, 'soil' | 'pit' | 'vx'>, dt: number, wet: boolean, worn?: readonly Pick<Worn, 'dirt'>[]): void {
  const four = v.dirt.wheels;
  const stopped = c.pit?.phase === 'stop';
  for (let w = 0; w < four.length; w++) {
    const q = four[w];
    // Everybody but the player stays on the road, and has one to an axle.
    const all = four.length === 4;
    if (all && stopped && !v.changed[w]) worn?.[w].dirt.copy(q);
    v.changed[w] = stopped && (v.changed[w] || Boolean(v.work?.off[w]));
    const own = all && !v.changed[w] ? c.soil[w] : 0;
    q.x = own;
    q.y = v.changed[w] ? 0 : Math.max(own * 0.9, q.y * Math.exp((-dt * Math.max(0, c.vx)) / (wet ? 380 : 620)));
    q.z = v.dirt.body.z;
    q.w = (all ? w < 2 : !w) ? v.spun.front.value : v.spun.rear.value;
  }
}

/** How much of what is under a wheel goes up the side of the car. */
const flung = (on: Surface, wet: boolean): number => (on === 'gravel' ? 0.5 : on === 'grass' ? (wet ? 0.6 : 0.24) : 0);

const basis = new THREE.Matrix4();
/** Whether something may be in the mirrors of a car: whatever is no more than its own length in front of it. */
export function behind(car: THREE.Object3D, at: THREE.Vector3): boolean {
  const e = car.matrixWorld.elements;
  return (at.x - e[12]) * e[0] + (at.y - e[13]) * e[1] + (at.z - e[14]) * e[2] < 6;
}

/**
 * How a car lies on the road: its nose, its roof and its right-hand side, as the columns of a matrix. By itself, in plain numbers and with nothing
 * handed about: inside the long `update`, and in vectors, it left a third of all that comes to rest there in a frame.
 */
export function lies(to: THREE.Quaternion, t: Track, c: Pick<Racer, 'a' | 'place'>): void {
  const { i, s, d } = c.place;
  const turn = c.a - Math.atan2(t.tz[i], t.tx[i]);
  // Slopes read across its own length and width.
  const grade = sampleAt(t, t.grade, s);
  const fall = (groundY(t, s, d + 0.7) - groundY(t, s, d - 0.7)) / 1.4;
  const ax = Math.cos(c.a);
  const az = Math.sin(c.a);
  const rise = grade * Math.cos(turn) + fall * Math.sin(turn);
  const sinks = fall * Math.cos(turn) - grade * Math.sin(turn);
  const long = Math.sqrt(1 + rise * rise);
  const fx = ax / long;
  const fy = rise / long;
  const fz = az / long;
  const nx = sinks * fz - ax * fy;
  const ny = ax * fx + az * fz;
  const nz = -az * fy - sinks * fx;
  const tall = Math.sqrt(nx * nx + ny * ny + nz * nz);
  const ux = nx / tall;
  const uy = ny / tall;
  const uz = nz / tall;
  const e = basis.elements;
  e[0] = fx;
  e[1] = fy;
  e[2] = fz;
  e[4] = ux;
  e[5] = uy;
  e[6] = uz;
  e[8] = fy * uz - fz * uy;
  e[9] = fz * ux - fx * uz;
  e[10] = fx * uy - fy * ux;
  to.setFromRotationMatrix(basis);
}

/** The body on its springs, in roll (0) or pitch (1): where it gets to in `dt` on its way from `at` to `to`. */
function sprung(sway: [number, number], k: 0 | 1, at: number, to: number, dt: number, soft: number): number {
  let speed = sway[k];
  for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
    const d = Math.min(left, 1 / 120);
    speed += (((to - at) * 190) / soft - speed * 13) * d;
    at += speed * d;
  }
  sway[k] = speed;
  return at;
}

const frame4 = new THREE.Matrix4();
const FAR_OFF = 0.3;
/** How far from the camera a wheel is still stood on what is under it: past that a few centimetres are not a dot. On a phone that is soon. */
const FOOTED = [110, 45] as const;
/** Half the width of a wheel. */
const HALF = { front: 0.16, rear: 0.225 } as const;
/**
 * Gives a body the heave, pitch and roll of what is drawn under its four wheels, as it would have them on its springs,
 * eased by `ease` from what `ride` holds. The wheels themselves are seated afterwards (`seated`) and are not eased, or one
 * would be in a kerb while it caught up.
 */
export function stand(t: Track, from: number, root: THREE.Object3D, ride: Float32Array, ease: number): void {
  const e = frame4.makeRotationFromQuaternion(root.quaternion).elements;
  const at = root.position;
  let [all, nose, right] = [0, 0, 0];
  for (let w = 0; w < 4; w++) {
    const spec = w < 2 ? FRONT : REAR;
    const z = w % 2 ? spec.z : -spec.z;
    const x = at.x + e[0] * spec.x + e[4] * spec.y + e[8] * z;
    const y = at.y + e[1] * spec.x + e[5] * spec.y + e[9] * z;
    const q = at.z + e[2] * spec.x + e[6] * spec.y + e[10] * z;
    const off = clamp(perch(t, from, x, q, e[8], e[9], e[10], 0, spec.y) - y, -FAR_OFF, FAR_OFF);
    all += off / 4;
    nose += w < 2 ? off / 2 : -off / 2;
    right += w % 2 ? off / 2 : -off / 2;
  }
  ride[0] += (all - ride[0]) * ease;
  ride[1] += (nose / (FRONT.x - REAR.x) - ride[1]) * ease;
  ride[2] += (-right / (FRONT.z + REAR.z) - ride[2]) * ease;
}

const leant = new THREE.Quaternion();
const axis = new THREE.Euler();
const lent = new THREE.Vector3();
/**
 * Takes an eye that is fixed to the car along with what `stand` has done to it, or a kerb lifts the dash into the picture.
 * `calm` leaves the horizon level.
 */
export function aboard(root: THREE.Object3D, ride: Float32Array, camera: THREE.Object3D, calm: boolean): void {
  const at = root.position;
  // What was done to the car in its own terms, in the world's: that is from how it lay before to how it lies now.
  leant.setFromEuler(axis.set(ride[2], 0, ride[1], 'ZXY')).invert().premultiply(root.quaternion).invert().premultiply(root.quaternion);
  camera.position.copy(lent.copy(camera.position).sub(at).setY(camera.position.y + ride[0] - at.y).applyQuaternion(leant).add(at));
  if (!calm) camera.quaternion.premultiply(leant);
}

/**
 * Where wheel `hub` of a car has to sit, in the car's own height, to stand on what is under it, and no further from `rest`
 * than a wheel can travel: beyond that the footing is a drop at the road's edge, or a car put where its place knows nothing of.
 * `turn` is how far it is steered, since it stands across the way it points.
 */
export function seated(t: Track, from: number, root: THREE.Object3D, hub: { x: number; z: number }, half: number, R: number, rest: number, turn = 0): number {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const e = frame4.makeRotationFromQuaternion(root.quaternion).elements;
  const at = root.position;
  const x = at.x + e[0] * hub.x + e[4] * rest + e[8] * hub.z;
  const z = at.z + e[2] * hub.x + e[6] * rest + e[10] * hub.z;
  const y = (perch(t, from, x, z, e[8] * cos + e[0] * sin, e[9] * cos + e[1] * sin, e[10] * cos + e[2] * sin, half, R) - at.y - e[1] * hub.x - e[9] * hub.z) / e[5];
  return rest + clamp(y - rest, -FAR_OFF, FAR_OFF);
}

/** Whether a car is far enough off for the lighter layer of its shapes. */
export interface Fit { lean: boolean }
const WHOLE: Fit = { lean: false };
export interface CarView {
  fit: Fit;
  root: THREE.Group;
  near: THREE.Group;
  far: THREE.Group;
  /** For when the whole car is a few dozen pixels. */
  tiny: THREE.Group;
  /** The helmet, which is where the camera sits in the cockpit view. */
  head: THREE.Object3D;
  /** The driver, arms and all, for when the car is left standing empty. */
  driver: THREE.Object3D[];
  /** What the arms and the helmet do once there is something to be glad of (`glad.ts`). The player's own only. */
  glad: GladPose | null;
  spin: number;
  roll: number;
  pitch: number;
  jolt: number;
  /** Seconds into the boost's push, blocks of kerb gone over, which side is up on one, and whether it is between two gears. */
  push: number;
  blocks: number;
  curbed: number;
  shifting: boolean;
  /** Which wings are on: 1 the front, 2 the rear. And which of them are bent, which are drawn apart from the body, close to. */
  whole: number;
  hurt: number;
  bent: Partial<Record<'nose' | 'tail', THREE.Group>>;
  /** The same of what is left of one that was torn off. */
  torn: Partial<Record<'nose' | 'tail', THREE.Group>>;
  /** How far it is down on each corner that has lost its wheel. */
  sag: number[];
  /** What the pit crew has done to it: how far each end is raised, front and rear, which wheels are off, and what it has of its wings. */
  work: { lift: [number, number]; off: boolean[]; nose: State | 'torn'; tail: State | 'torn' } | null;
  /** The player's own hands follow the wheel; nobody else's can be seen to. */
  hands: ((steer: number, glad?: GladPose | null) => void) | null;
  skins: { mesh: THREE.Mesh; kind: Kind; lod: Lod }[];
  /** How far the wheels turn while the shutter is open: what draws the tyre maker's name out into an arc, and the spokes into a veil. */
  spun: { front: { value: number }; rear: { value: number } };
  /** 0 to 1: how hot the brakes are, which is how they glow, and how much of the countryside the car is wearing. */
  heat: number;
  red: number;
  /** Whether the name on its tyres can be made out. */
  named: boolean;
  dirt: { body: THREE.Vector4; wheels: THREE.Vector4[] };
  /** Which wheels the crew have had off in this stop: what goes on instead is clean. */
  changed: boolean[];
  /** How far the driven wheels have turned; the front ones have their own count, since they can be locked. */
  spinRear: number;
  /** The body on its springs: how fast it is moving in roll and pitch. */
  sway: [number, number];
  /** What the ground under its wheels has done to it: heave, pitch and roll (`stand`). */
  ride: Float32Array;
  /** How it leans, by which car it is, and the hand of the player's that changes gear. */
  body: Temper['body'];
  shifts: ReturnType<typeof createShifts> | null;
}

export interface Worn { dirt: THREE.Vector4 }
export interface Fleet {
  group: THREE.Group;
  views: CarView[];
  /** The player's four as they came off the car, with what they had picked up. */
  worn: Worn[];
  /** A wheel for the crew to carry, clean unless told otherwise: it is drawn wherever this is put, for as long as it is to be seen there. */
  carry(front: boolean, soil?: THREE.Vector4): Carried;
  /** Whether the player's car is in the picture, wheels and all. */
  readonly own: { visible: boolean };
  /** What nobody could make out in the picture that the road has of them. */
  trifles: readonly THREE.Object3D[];
  /** A nose or tail in car k's paint, placed as it is on the car: a new one, one that has been hit, or the stub of one. */
  piece(name: 'nose' | 'tail', k: number, is?: State | 'torn'): THREE.Group;
  /** The cover of car k's engine, as it lies on the car, with its inside and the box under it; and its paint. */
  cover: { of(k: number): Pieces['cover']; paint(k: number): THREE.Material };
  /** What is not on any car yet and may be before the end: wheels at speed, a wing off, a new one. Only to be made ready. */
  later(): THREE.Object3D[];
  /** For the picture that `camera` is about to take, `high` dots high. */
  /** `rider` is told of by the camera: one that is fixed to the player's car goes with its body, before anything is left out of the picture. */
  update(cars: Racer[], dt: number, camera: THREE.PerspectiveCamera, high?: number, reach?: number, rider?: { aboard: boolean; calm: boolean }): void;
  /** For a picture as small as a phone's mirror: every car as the light one it is from farther off, by how large it is in there. Null puts all back. */
  small(from: THREE.Vector3 | null): void;
  /** For the picture that the road or a lake has of them, seen from `from`: nobody who is far off, and of the rest only what can be made out in it. Null puts all back. `still`: in the floor under a car that stands there to be looked at, which has the body itself, on a phone as well. */
  reflected(from: THREE.Vector3 | null, still?: boolean): void;
  /** A part comes off and goes its own way. */
  shed(k: number, part: Part, from: Racer): void;
  /** The best lap's car, or null to hide it. */
  /** `car` is the player's and `eye` the camera: near either, the ghost is all but gone. */
  ghost(at: { x: number; y: number; z: number; a: number } | null, car?: { x: number; z: number }, eye?: { x: number; z: number }): void;
  dispose(): void;
}

export function createFleet(t: Track, shapes: Shapes, wear: Wear, mats: Surfaces, entries: Entry[], player: number, rear: THREE.Texture, sight = 1, coarse = false): Fleet {
  const group = new THREE.Group();
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => {
    made.push(o);
    if (o instanceof THREE.BufferGeometry) sent(o);
    return o;
  };

  // How far off a car is drawn lighter, and lighter again, each with some slack: on a phone as soon as a rim or a wishbone is a dot, which is two lengths of the car away.
  const swaps = coarse ? [23, 20, 66, 72] : [44, 38, 105, 115];

  // One car of each team, the player's own first: the shadow of it does for everybody.
  const teams = [...new Set([entries[player] ?? entries[0], ...entries].map(e => e.team))];
  const bodyOf = (kind: Kind, team: TeamId, whole: number, lod: Lod): THREE.BufferGeometry => shapes.body(kind, team, lod).whole[whole];
  // What the player looks at all race, as their own team has it.
  const seat = seatOf((entries[player] ?? entries[0]).team);
  const dash = createDash(seat);
  keep(dash.texture);
  const dots = { value: 900 };
  const print = keep(wheelPrint(seat));
  const rain = Boolean(t.def.wet);
  /** A material that dirt can settle on. */
  const soiled = <T extends THREE.Material>(m: T, soil?: THREE.Vector4): T => {
    m.userData.dirt = { value: soil ?? new THREE.Vector4() };
    return m;
  };
  const finish = (still: boolean, inside = false): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ name: inside ? 'inside' : 'trim', vertexColors: true, side: THREE.DoubleSide });
    return keep(patterned(mats.car(inside ? m : soiled(m), true, still), print, rain, { dots, ...(still && { taste: seat }) }));
  };
  const trimMat = finish(false);
  // Its own for the wheels that are drawn all together, or three looks the shader up again for each change from one to the other.
  const trimMany = finish(false);
  const trimMine = finish(true);
  /** The driver and what the driver holds stay clean. */
  const cleanMine = finish(true, true);
  const screenMat = keep(glazed(mats.car(new THREE.MeshStandardMaterial({ name: 'screen', color: 0x0b0d10, roughness: 0.05, side: THREE.DoubleSide, forceSinglePass: true }), false, false)));
  {
    // Perspex: hardly there from in front, a mirror along its edges.
    const before = screenMat.onBeforeCompile;
    screenMat.onBeforeCompile = (q, r) => {
      before.call(screenMat, q, r);
      q.fragmentShader = q.fragmentShader.replace(OWN_ALPHA, 'gl_FragColor.a = 0.13 + 0.62 * pow(max(0.0, 1.0 - abs(dot(normal, normalize(vViewPosition)))), 3.0);');
    };
  }

  const shadow = keep(contactShadow());
  const shadowMat = keep(new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const shadowGeo = keep(new THREE.PlaneGeometry(5.6, 2.9).rotateX(-Math.PI / 2));

  /** Whichever of its layers is wanted: the field shares its shapes, so that is settled for each mesh as it is drawn. */
  const cheaply = (o: THREE.Mesh, fit: Fit): THREE.Mesh => {
    if (!coarse) return o;
    const layer = (of: keyof Ranges) => (): void => {
      const range = (o.geometry.userData as Partial<Ranges>)[of];
      if (range) o.geometry.setDrawRange(range[0], range[1]);
    };
    const [real, lean] = [layer('real'), layer('lean')];
    o.onBeforeRender = () => (fit.lean ? lean() : real());
    o.onBeforeShadow = layer('proxy');
    o.onAfterShadow = real;
    return o;
  };
  const fitted = (fit: Fit, g: THREE.BufferGeometry, m: THREE.Material, cast = true): THREE.Mesh => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    return cheaply(o, fit);
  };
  /** Spares and pieces, which are looked at from close by. */
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast?: boolean): THREE.Mesh => fitted(WHOLE, g, m, cast);

  const wheels = createWheels(shapes, mats, print, rain, coarse, entries.length * 2 + 24, dots);
  group.add(wheels.group);
  made.push(wheels);
  /** What nobody could make out in the picture that the road has of a car. */
  const trifles: THREE.Object3D[] = [...wheels.trifles];
  /** The player's four as they came off the car, with what they had picked up, and every wheel that the crews carry. */
  const worn = Array.from({ length: 4 }, (): Worn => ({ dirt: new THREE.Vector4() }));
  const carried: Carried[] = [];

  const { figures, domes } = shapes;
  const dressed = (which: keyof typeof figures, wears: Record<string, THREE.Color>): THREE.BufferGeometry => keep(figures[which](wears));

  tubeOf(t, mats.tube);
  const views = entries.map((e, k): CarView => {
    const mine = k === player;
    const fit: Fit = { lean: false };
    const piece = (g: THREE.BufferGeometry, m: THREE.Material, cast?: boolean): THREE.Mesh => fitted(fit, g, m, cast);
    const team = TEAMS[e.team];
    const map = wear.sheets[k];
    // The player's four pick up their own dirt; everybody else stays on the road and makes do with one to an axle.
    const dirt: CarView['dirt'] = { body: mine ? (trimMine.userData.dirt.value as THREE.Vector4) : new THREE.Vector4(), wheels: Array.from({ length: mine ? 4 : 2 }, () => new THREE.Vector4()) };
    dirt.body.set(0, 0, 0, 0);
    const scheme = schemeOf(team);
    const bare = soiled(new THREE.MeshPhysicalMaterial({ name: 'paint', map, vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.035, specularIntensity: 0.3, side: THREE.DoubleSide }), dirt.body);
    bare.userData.coat = { of: 'paint', more: coloursOf(scheme, isSecond(e, entries)) } satisfies Lacquer;
    const paint = keep(mats.car(bare, false, mine));
    const trims = mine ? trimMine : trimMat;
    const spun: CarView['spun'] = { front: { value: 0 }, rear: { value: 0 } };
    const clean = mine ? cleanMine : trimMat;
    const root = new THREE.Group();
    root.rotation.order = 'YZX';
    const near = new THREE.Group();
    const far = new THREE.Group();
    const tiny = new THREE.Group();
    const skins: CarView['skins'] = [];
    // The player's own car is only ever seen close to, but for what the road shows of it.
    for (const lod of mine ? ([0, 1] as const) : ([0, 1, 2] as const)) for (const kind of ['paint', 'trim'] as const) {
      // The one in the middle of the picture keeps every edge it has.
      const m = fitted(mine ? WHOLE : fit, bodyOf(kind, e.team, 3, lod), kind === 'paint' ? paint : trims, !lod);
      skins.push({ mesh: m, kind, lod });
      [near, far, tiny][lod].add(m);
    }
    // Helmet and overalls wear the driver's own colours.
    const suit = new THREE.Color(scheme.overalls);
    const own = new THREE.MeshPhysicalMaterial({ name: 'lid', map: wear.lids[k], clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 0.3 });
    own.userData.coat = { of: 'lid', more: madeOf({ rough: 0.36, coat: 1, flake: k % 3 ? 0 : 0.5, pearl: 0, turns: '#ffffff', matt: 9 }) } satisfies Lacquer;
    const shell = keep(mats.car(own, false, mine));
    const wears = { suit, glove: gloves(e.driver.helmet), helmet: new THREE.Color(e.driver.helmet[0]) };
    const driver = new THREE.Group();
    const head = new THREE.Group();
    head.name = 'head';
    driver.add(piece(dressed(mine ? 'alone' : 'whole', wears), clean, false), head);
    if (shapes.neck) head.add(piece(shapes.neck, clean, false));
    head.add(piece(domes.near, shell, false));
    near.add(driver);
    trifles.push(driver);
    const people: THREE.Object3D[] = [driver];
    let hands: CarView['hands'] = null;
    if (mine) {
      // Where the yoke of the overalls is of the second colour so are the sleeves, as one sees when they climb out.
      const own = createHands(keep, shapes.rim, keep(shapes.sleeves(CUTS[e.team] ? wears : { ...wears, suit: new THREE.Color(TEAMS[e.team].second) })), clean, finish(true, true));
      near.add(own.group);
      own.group.traverse(o => void (o instanceof THREE.Mesh && cheaply(o, fit)));
      people.push(own.arms);
      hands = own.turn;
      trifles.push(own.group);
      for (const [g, picture] of [[shapes.glass.mirror, rear], [shapes.glass.dash, dash.texture]] as const) if (g) {
        const face = piece(g, keep(mirrorGlass(picture)), false);
        near.add(face);
        // Without its glass the blind mirror under it would have a lamp in it, which the floor of the studio spreads into a white ball.
        if (picture !== rear) trifles.push(face);
      }
    }
    if (shapes.screen) {
      const screen = piece(shapes.screen, screenMat, false);
      near.add(screen);
      trifles.push(screen);
    }
    // From a distance the driver is part of the car: everything but the helmet in one piece, and then that too.
    if (!mine) {
      far.add(piece(dressed('far', wears), clean, false), piece(domes.far, shell, false));
      tiny.add(piece(dressed('tiny', wears), clean, false));
    }

    // Only where each of them is: they are drawn all together.
    for (const g of [near, far, tiny]) for (const spec of [FRONT, REAR]) for (const s of [1, -1]) {
      const hub = new THREE.Group();
      hub.name = spec === FRONT ? 'front' : 'rear';
      hub.position.set(spec.x, spec.y, spec.z * s);
      hub.userData.part = WHEELS[(spec === FRONT ? 0 : 2) + (s > 0 ? 1 : 0)];
      const [w, inner] = [new THREE.Object3D(), new THREE.Object3D()];
      w.name = 'wheel';
      w.rotation.order = 'YZX';
      // Modelled with its face to the left of the car.
      w.rotation.y = inner.rotation.y = s > 0 ? Math.PI : 0;
      // Unlike the wheel this stays as it is when the crew has it off. The caliper is behind the axle on both sides.
      if (s > 0) inner.scale.x = -1;
      hub.add(w, inner);
      g.add(hub);
    }
    root.add(near, far, tiny);
    // Where all its pieces are is worked out once a frame, by `gather`, and only for the body that is showing.
    root.updateMatrixWorld = () => {};
    for (const body of [near, far, tiny]) body.updateMatrixWorld = force => {
      if (body.visible) THREE.Object3D.prototype.updateMatrixWorld.call(body, force);
    };
    group.add(root);
    return { root, fit, near, far, tiny, head: head, driver: people, glad: null, hands, spin: 0, roll: 0, pitch: 0, jolt: 0, push: 0, blocks: 0, curbed: 0, shifting: false, whole: 3, work: null, skins, spun, hurt: 0, bent: {}, torn: {}, heat: 0, red: 0, named: true, dirt, spinRear: 0, sway: [0, 0], ride: new Float32Array(3), body: TEMPER[e.team].body, shifts: hands ? createShifts(TEMPER[e.team].paddles) : null, sag: [0, 0, 0, 0], changed: [false, false, false, false] };
  });

  /** What every car has alike, in one draw for the field. */
  const many = (g: THREE.BufferGeometry, m: THREE.Material, count: number): THREE.InstancedMesh => {
    const o = keep(new THREE.InstancedMesh(g, m, count));
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.count = 0;
    group.add(o);
    return o;
  };
  const blots = many(shadowGeo, shadowMat, entries.length);
  blots.renderOrder = 1;
  const rolling = (['front', 'rear'] as const).map(axle => shapes.farWheels.map(far => many(far[axle], trimMany, entries.length * 2)));
  for (const o of rolling.flat()) o.receiveShadow = true;
  const LOW = new THREE.Matrix4().makeTranslation(0, 0.025, 0);
  const at4 = new THREE.Matrix4();
  /** Where it is seen from, what is in that picture, and room for a wheel. */
  const main = new THREE.Vector3();
  const frame = new THREE.Frustum();
  const taken = new THREE.Matrix4();
  const ball = new THREE.Sphere(new THREE.Vector3(), 0.45);
  const turning: Turning = { soil: new THREE.Vector4(), spin: 0, own: false };
  /** Gathers what a car has in common with the rest once it stands where it is going to be drawn. */
  const place = (v: CarView): void => {
    THREE.Object3D.prototype.updateMatrixWorld.call(v.root);
    blots.setMatrixAt(blots.count++, at4.multiplyMatrices(v.root.matrixWorld, LOW));
    const body = (v.near.visible ? v.near : v.far.visible ? v.far : v.tiny).children;
    turning.own = v === views[player];
    const lean = !turning.own && v.fit.lean;
    for (let n = 0; n < body.length; n++) {
      const o = body[n];
      const front = o.name === 'front';
      if (!front && o.name !== 'rear') continue;
      const w = o.children[0];
      ball.center.setFromMatrixPosition(o.children[1].matrixWorld);
      const out = v.near.visible && !frame.intersectsSphere(ball);
      // On a phone the mirror and the road have their own turn at it, so that a wheel which is out of the picture is nothing to this one.
      if (out && coarse) continue;
      // Elsewhere it is only in the mirrors, where a rival's may as well be a light one; one's own stands right beside them.
      if (!v.near.visible || (out && !turning.own)) {
        if (!w.visible) continue;
        const lot = rolling[front ? 0 : 1][v.tiny.visible ? 1 : 0];
        lot.setMatrixAt(lot.count++, w.matrixWorld);
        continue;
      }
      wheels.hub(o.children[1].matrixWorld, front, v.red, turning.own);
      if (!w.visible) continue;
      const which = WHEELS.indexOf(o.userData.part);
      turning.soil = v.dirt.wheels[v.dirt.wheels.length === 4 ? which : front ? 0 : 1];
      turning.spin = (front ? v.spun.front : v.spun.rear).value;
      wheels.wheel(w.matrixWorld, front, turning, lean, v.named);
    }
  };
  /** Those the crews have in hand, or have put down. */
  const carry = (): void => {
    for (let k = 0; k < carried.length; k++) {
      const w = carried[k];
      let seen: THREE.Object3D | null = w;
      while (seen?.visible && seen.parent) seen = seen.parent;
      if (!seen?.visible) continue;
      w.updateWorldMatrix(true, false);
      ball.center.setFromMatrixPosition(w.matrixWorld);
      if (coarse && !frame.intersectsSphere(ball)) continue;
      wheels.wheel(w.matrixWorld, w.userData.front, w.userData, false, true);
    }
  };
  /** What is out of the picture while the road has it. */
  const unseen: THREE.Object3D[] = [];
  const all = [blots, ...rolling.flat(), ...wheels.lots];
  const note = (name: 'others' | 'close' | 'every'): void => {
    for (let k = 0; k < all.length; k++) all[k].userData[name] = all[k].count;
  };
  /** Whether the mirrors are turned aside, as they are on the way out of the pits. */
  let aside = false;
  /** The mirrors want whoever is not in front of the player, and the reflections nobody who is far off: whoever is in both comes first, then the rest of those near by, the player, and everybody else. `light`: every car as it is from farther off. */
  const gather = (eye: THREE.Vector3, light = false): void => {
    for (const o of all) o.count = 0;
    const own = views[player];
    const near = (v: CarView): boolean => v.root.position.distanceToSquared(eye) <= REFLECTED ** 2;
    const back = (v: CarView): boolean => !own || aside || behind(own.root, v.root.position);
    for (const v of views) if (v !== own && v.root.visible && near(v) && back(v)) place(v);
    if (!light) carry();
    note('others');
    for (const v of views) if (v !== own && v.root.visible && near(v) && !back(v)) place(v);
    if (own?.root.visible && near(own)) place(own);
    note('close');
    for (const v of views) if (v.root.visible && !near(v)) place(v);
    note('every');
    for (const o of all) {
      o.visible = o.count > 0;
      if (!o.visible) continue;
      const { aSoil, aOwn } = o.geometry.attributes as Record<string, THREE.InstancedBufferAttribute | undefined>;
      for (const a of [o.instanceMatrix, aSoil, aOwn]) if (a) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, o.count * a.itemSize);
        a.needsUpdate = true;
      }
    }
  };

  /** Every car as a light one for whoever sees them from `from`, and from `little` metres on as a lighter one still. */
  const lightly = (from: THREE.Vector3 | null, little: number): void => {
    for (let k = 0; k < views.length; k++) {
      const v = views[k];
      if (from) whole[k] = Number(v.near.visible);
      if (!whole[k]) continue;
      v.near.visible = !from;
      v.tiny.visible = Boolean(from) && k !== player && from!.distanceTo(v.root.position) > little;
      v.far.visible = Boolean(from) && !v.tiny.visible;
    }
    gather(from ?? main, Boolean(from));
  };

  const ghostMat = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { show: { value: 1 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
    fragmentShader: 'uniform float show; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(max(0.0,1.0-abs(dot(normalize(vN),normalize(vV)))),1.6); gl_FragColor = vec4(vec3(0.25,0.75,1.0)*(0.08+0.75*f)*show,1.0); }'
  }));
  const spirit = new THREE.Group();
  spirit.add(new THREE.Mesh(bodyOf('paint', teams[0], 3, 1), ghostMat));
  for (const [spec, geo] of [[FRONT, shapes.farWheels[0].front], [REAR, shapes.farWheels[0].rear]] as const) {
    for (const s of [1, -1]) {
      const w = new THREE.Mesh(geo, ghostMat);
      w.position.set(spec.x, spec.y, spec.z * s);
      if (s > 0) w.rotation.y = Math.PI;
      spirit.add(w);
    }
  }
  spirit.visible = false;
  group.add(spirit);

  const lamps = rain ? createLamps(entries.map(e => LENS[e.team])) : null;
  if (lamps) {
    group.add(keep(lamps).mesh);
    keep(lamps.look);
  }

  // Loose parts: thrown, bounced, and left where they stop for a while.
  interface Loose { o: THREE.Mesh[]; g: THREE.Group; v: THREE.Vector3; w: THREE.Vector3; left: number; high: number; at: Place }
  const loose: Loose[] = [];
  const shed: Fleet['shed'] = (k, name, from) => {
    const v = views[k];
    const wheel = (WHEELS as readonly string[]).includes(name);
    if (!wheel && name === 'engine') return;
    const g = new THREE.Group();
    const paint = v.skins[0].mesh.material as THREE.Material;
    const look = v.skins[1].mesh.material as THREE.Material;
    const o: THREE.Mesh[] = [];
    let mid: [number, number, number];
    if (wheel) {
      const front = name[0] === 'f';
      o.push(mesh(front ? shapes.wheels.front : shapes.wheels.rear, look));
      const spec = front ? FRONT : REAR;
      mid = [spec.x, spec.y, spec.z * (name[1] === 'r' ? 1 : -1)];
    } else {
      const which = name === 'frontWing' ? 'nose' : 'tail';
      mid = name === 'frontWing' ? [2.05, 0.2, 0] : [-2.1, 0.8, 0];
      const [p, q] = shapes.pieces.get(entries[k].team)!.bent[which];
      if (p) o.push(mesh(p, paint));
      if (q) o.push(mesh(q, look));
      for (const m of o) m.position.set(-mid[0], -mid[1], -mid[2]);
    }
    g.add(...o);
    const cos = Math.cos(from.a);
    const sin = Math.sin(from.a);
    g.position.set(from.x + cos * mid[0] - sin * mid[2], from.y + mid[1] + 0.1, from.z + sin * mid[0] + cos * mid[2]);
    g.rotation.y = -from.a;
    group.add(g);
    const r = (s: number): number => (Math.random() - 0.5) * s;
    loose.push({
      o, g, left: 14, high: wheel ? 0.32 : 0.12, at: { ...from.place },
      v: new THREE.Vector3(cos * from.vx * 0.75 + r(6), 3 + Math.random() * 3.5, sin * from.vx * 0.75 + r(6)), w: new THREE.Vector3(r(9), r(12), r(9))
    });
    if (loose.length > 14) group.remove(loose.shift()!.g);
  };
  const tumble = (dt: number): void => {
    for (let k = loose.length - 1; k >= 0; k--) {
      const p = loose[k];
      p.left -= dt;
      if (p.left <= 0) {
        group.remove(p.g);
        loose.splice(k, 1);
        continue;
      }
      const at = p.g.position;
      p.v.y -= 9.8 * dt;
      at.addScaledVector(p.v, dt);
      locate(t, at.x, at.z, p.at.i, p.at);
      const wall = p.at.d < 0 ? t.wallL[p.at.i] - t.beltL[p.at.i] : t.wallR[p.at.i] - t.beltR[p.at.i];
      if (Math.abs(p.at.d) > wall - 0.3 && at.y < groundY(t, p.at.s, p.at.d) + 1.1) {
        // Off the barrier.
        const nx = t.tz[p.at.i] * Math.sign(p.at.d);
        const nz = -t.tx[p.at.i] * Math.sign(p.at.d);
        const into = p.v.x * nx + p.v.z * nz;
        if (into < 0) {
          p.v.x -= 1.5 * into * nx;
          p.v.z -= 1.5 * into * nz;
        }
      }
      const floor = drawnY(t, p.at.s, p.at.d) + p.high;
      if (at.y < floor) {
        at.y = floor;
        p.v.y = p.v.y < -1.2 ? -p.v.y * 0.42 : 0;
        const drag = Math.exp(-dt * (p.high > 0.2 ? 0.7 : 2.4));
        p.v.x *= drag;
        p.v.z *= drag;
        p.w.multiplyScalar(Math.exp(-dt * 3));
      }
      p.g.rotation.x += p.w.x * dt;
      p.g.rotation.y += p.w.y * dt;
      p.g.rotation.z += p.w.z * dt;
    }
  };

  /**
   * What the car wears. Mud goes on by the side that was in it. The tyres shed theirs in a few hundred metres (`caked`); the paint keeps what hit it until the rain or the wind has it off, or the crew.
   */
  const soil = (v: CarView, c: Racer, dt: number): void => {
    const wet = Boolean(t.def.wet);
    const pace = clamp(c.vx / 25, 0, 1.2);
    const { body } = v.dirt;
    const stopped = c.pit?.phase === 'stop';
    const less = Math.exp(-dt * (stopped ? 0.35 : (wet ? 0.014 : 0.004) * pace));
    body.x = (body.x + (1 - body.x) * ((flung(c.under[0], wet) + flung(c.under[2], wet)) * 0.5 * pace) * dt) * less;
    body.y = (body.y + (1 - body.y) * ((flung(c.under[1], wet) + flung(c.under[3], wet)) * 0.5 * pace) * dt) * less;
    // How the wind draws out the rain that is on it, and then a film off the road itself, which is never more than a film.
    body.w += (clamp(c.vx / 60, 0, 1) - body.w) * Math.min(1, dt * 1.5);
    body.z += ((wet ? 0.55 : 0.3) - body.z) * dt * pace * (wet ? 0.012 : 0.0025);
    if (stopped) body.z *= Math.exp(-dt * 0.35);
    caked(v, c, dt, wet, v === views[player] ? worn : undefined);
  };

  const f = new THREE.Vector3();
  const lean = new THREE.Quaternion();
  const tilt = new THREE.Euler();
  const NECK = new THREE.Vector3(-0.11, 0.62, 0);
  /** Which cars are drawn whole in the picture itself while a mirror is made of light ones. */
  const whole = new Uint8Array(entries.length);
  return {
    group, views, shed, worn, trifles,
    carry(front, soil) {
      const w = new THREE.Object3D() as Carried;
      w.userData = { front, soil: soil ?? new THREE.Vector4(), spin: 0, own: false };
      carried.push(w);
      return w;
    },
    piece(name, k, is = 'fine') {
      const g = new THREE.Group();
      const team = entries[k].team;
      const [p, q] = is === 'torn' ? shapes.pieces.get(team)!.torn[name] : is === 'bent' ? shapes.pieces.get(team)!.bent[name] : (['paint', 'trim'] as const).map(kind => shapes.body(kind, team, 0)[name]);
      if (p) g.add(mesh(p, views[k].skins[0].mesh.material as THREE.Material));
      if (q) g.add(mesh(q, trimMat));
      return g;
    },
    cover: { of: k => shapes.pieces.get(entries[k].team)!.cover, paint: k => views[k].skins[0].mesh.material as THREE.Material },
    later() {
      // One car of each team: its wings are its own, bent and torn as well. A body without one is only another run of the same corners, which the card has.
      const firsts = teams.map(team => entries.findIndex(e => e.team === team));
      return [
        // A wheel that has come off goes its own way, and is drawn by itself.
        mesh(shapes.wheels.front, trimMat), mesh(shapes.wheels.rear, trimMat),
        ...firsts.flatMap(k => (['fine', 'bent', 'torn'] as const).flatMap(is => [this.piece('nose', k, is), this.piece('tail', k, is)]))
      ];
    },
    update(cars, dt, camera, high = 900, reach = 1, rider) {
      dots.value = high;
      const eye = camera.position;
      // Against a normal lens: through a long one a far car is a close one.
      const zoom = Math.tan((camera.fov * Math.PI) / 360) / 0.62;
      tumble(dt);
      for (let k = 0; k < cars.length; k++) {
        const c = cars[k];
        const v = views[k];
        const has = c.health.parts;
        const work = v.work;
        const nose = work?.nose ?? onIt(has.frontWing);
        const tail = work?.tail ?? onIt(has.rearWing);
        const whole = Number(nose === 'fine' || nose === 'bent') + 2 * Number(tail === 'fine' || tail === 'bent');
        const hurt = Number(nose === 'bent') + 2 * Number(tail === 'bent') + 4 * Number(nose === 'torn') + 8 * Number(tail === 'torn');
        if (whole !== v.whole || hurt !== v.hurt) {
          v.whole = whole;
          v.hurt = hurt;
          for (const q of v.skins) q.mesh.geometry = bodyOf(q.kind, entries[k].team, q.lod ? whole : whole & ~hurt, q.lod);
          for (const [name, bit] of [['nose', 1], ['tail', 2]] as const) {
            for (const [list, is, on] of [[v.bent, 'bent', hurt & bit], [v.torn, 'torn', hurt & (bit * 4)]] as const) {
              if (on && !list[name]) v.near.add((list[name] = this.piece(name, k, is)));
              if (list[name]) list[name].visible = Boolean(on);
            }
          }
        }
        // A locked wheel stands still over the road and a spinning one runs ahead of it.
        const turnF = c.vx * (1 - clamp((c.lock - 0.62) * 4, 0, 1));
        const turnR = c.vx + c.spin * 22;
        v.spun.front.value = (Math.abs(turnF) / FRONT.y / 60) * 0.8;
        v.spun.rear.value = (Math.abs(turnR) / REAR.y / 60) * 0.8;
        lies(v.root.quaternion, t, c);
        // Somebody else's car is on its line by the rules, and is seen to be held there.
        const across = k === player || work || eye.distanceToSquared(v.root.position) > 90 * 90 ? 0 : stands(t, c, k);
        if (across) v.root.rotateY(-across);
        // One end may be on a jack and the other on the ground.
        const lift = work?.lift ?? LEVEL;
        const lf = lift[0];
        const lr = lift[1];
        // A kerb goes by a block at a time, on the side that is on it; everything else shakes a car as it comes.
        const kerbed = kerbOf(c);
        const rough = kerbed ? 0.003 : c.surface === 'road' ? 0.0015 : c.surface === 'paving' ? 0.004 : 0.03;
        v.blocks = kerbed ? v.blocks + kerbSeen(c.vx) * dt : 0;
        const over = kerbed * (0.45 + 0.55 * thump(v.blocks)) * clamp(c.vx / 15, 0, 1);
        v.curbed += (over - v.curbed) * Math.min(1, dt * 45);
        v.jolt += ((Math.random() - 0.5) * 2 * rough * clamp(c.vx / 40, 0, 1.4) - v.jolt) * Math.min(1, dt * 40);
        const at = v.root.position;
        at.set(c.x, c.y, c.z);
        // Each wheel stands on what is drawn under it, and the body rides on the four.
        const footed = eye.distanceToSquared(at) < FOOTED[Number(coarse)] ** 2;
        if (footed) stand(t, c.place.i, v.root, v.ride, dt > 0 ? Math.min(1, dt * 30) : 1);
        else v.ride.fill(0);
        // After that, or the jack's tilt would be taken for the ground's.
        if (lf !== lr) v.root.rotateZ((lf - lr) / (FRONT.x - REAR.x));
        at.y += v.ride[0] + v.jolt + 0.5 * CURB * Math.abs(v.curbed) + lf + ((lr - lf) * FRONT.x) / (FRONT.x - REAR.x);
        v.root.rotateZ(v.ride[1]);
        v.root.rotateX(v.ride[2]);
        // On springs: it overshoots a little and settles, which is what a car with weight does.
        v.roll = clamp(sprung(v.sway, 0, v.roll, leans(c.ay, v.body.roll), dt, v.body.soft), -0.05, 0.05);
        v.pitch = clamp(sprung(v.sway, 1, v.pitch, clamp(c.ax * 0.0009, -0.02, 0.016) * v.body.pitch, dt, v.body.soft), -0.025, 0.022);
        // With the drive gone for a change up the nose drops, and comes up again with the next gear.
        if (c.shift > 0 && !v.shifting && c.throttle > 0.4) v.sway[1] -= 0.13;
        v.shifting = c.shift > 0;
        // The air presses it down at speed.
        const squash = -0.012 * clamp(c.vx / 80, 0, 1) ** 2;
        const sat = squash + stops(v.roll, v.pitch, squash);
        // A stop from high speed brings the discs to red heat, and the wind takes it away again.
        v.heat += (clamp(-c.ax / 34, 0, 1) * (c.brake > 0.2 ? 1 : 0) * clamp(c.vx / 50, 0, 1.3) * (1 - v.heat) * 1.5 - v.heat * (0.2 + 0.004 * c.vx)) * dt;
        v.red = clamp((v.heat - 0.22) / 0.6, 0, 1);
        soil(v, c, dt);
        // Down on whichever corner has no wheel under it.
        // unless the crew have it up on their jacks, or have put a new one there.
        const up = Boolean(work) && Math.max(lf, lr) > 0.03;
        for (let w = 0; w < 4; w++) v.sag[w] += ((has[WHEELS[w]] || (work && (up || !work.off[w])) ? 0 : 1) - v.sag[w]) * Math.min(1, dt * 14);
        // In the order of `WHEELS`.
        const lop = (v.sag[1] + v.sag[3] - v.sag[0] - v.sag[2]) * 0.07 - (CURB / 1.7) * v.curbed;
        const dip = (v.sag[2] + v.sag[3] - v.sag[0] - v.sag[1]) * 0.035;
        v.spin -= rolled(turnF, FRONT.y, dt);
        v.spinRear -= rolled(turnR, REAR.y, dt);
        const dist = eye.distanceTo(v.root.position);
        // Some slack either way, or a car at the limit would swap models back and forth.
        const seen = (dist * zoom) / (sight * reach);
        const close = seen < (v.near.visible ? swaps[0] : swaps[1]) || k === player;
        const little = !close && seen > (v.tiny.visible ? swaps[2] : swaps[3]);
        v.near.visible = close;
        v.fit.lean = !work && dist * zoom > (v.fit.lean ? 4.2 : 4.5);
        v.far.visible = !close && !little;
        v.tiny.visible = little;
        // On a phone what is written on a tyre is a dot or less from farther off.
        v.named = !coarse || dist * zoom < 14;
        const body = close ? v.near : little ? v.tiny : v.far;
        v.hands?.(clamp(c.steer * 0.75 + c.wheel * 1.3, -1, 1), v.glad ?? v.shifts!(c, dt));
        // A megabyte and a half each time, and from behind the car there is no reading it.
        if (k === player && v.hands) dash.show(c, dt, dist * zoom < 2.5);
        if (close) {
          // The driver looks into the bend, and the helmet goes where the forces take it, out of it. Whose hands are not seen looks where the road goes.
          const nod = clamp(c.ax * 0.0035, -0.13, 0.06);
          const side = lolls(c.ay);
          const gaze = k === player ? c.steer * 0.3 + Math.atan2(c.vy, Math.max(8, c.vx)) * 0.7 : looks(t, c) - across;
          tilt.set(side, -clamp(gaze, -0.6, 0.6), nod);
          // And goes with what the arms do, at once, since that has a weight of its own already.
          if (v.glad) tilt.set(tilt.x + v.glad.tip, tilt.y - v.glad.turn, tilt.z + v.glad.nod);
          v.head.quaternion.slerp(lean.setFromEuler(tilt), Math.min(1, dt * (v.glad ? 22 : 7)));
          v.head.position.copy(NECK).sub(f.copy(NECK).applyQuaternion(v.head.quaternion));
        }
        // Let go from its box it squats on its driven wheels and lifts its nose, more than the springs would say, because it is what is looked at.
        const since = c.pit?.phase === 'out' ? c.pit.gone ?? 9 : 9;
        const rears = since < 1 ? 0.026 * (clamp(since / 0.12, 0, 1) - clamp((since - 0.4) / 0.6, 0, 1))  : 0;
        // And the same as the boost comes on.
        v.push = c.boosting || (v.push > 0 && v.push < 0.9) ? v.push + dt : 0;
        const shove = 0.024 * pushAt(v.push);
        lean.setFromEuler(tilt.set(v.roll + lop, 0, v.pitch + dip + rears + shove));
        for (let n = 0; n < body.children.length; n++) {
          const o = body.children[n];
          if (o.name === 'front' || o.name === 'rear') {
            const w = o.children[0];
            const front = o.name === 'front';
            w.visible = work ? !work.off[WHEELS.indexOf(o.userData.part)] : has[o.userData.part as Part] > 0;
            // Into a slide the player's wheels point where the car is going, not where it is facing.
            if (front) o.rotation.y = k === player ? -clamp(c.wheel + c.steer * 0.13, -0.42, 0.42) : across - c.steer * 0.16;
            const at = front ? v.spin : v.spinRear;
            w.rotation.z = w.rotation.y ? -at : at;
            // Whatever the body does, a wheel stays on the ground: it only hangs a little as the crew lift the car.
            const end = front ? lf : lr;
            const rest = front ? FRONT.y : REAR.y;
            o.position.y = hung(end) + (footed ? seated(t, c.place.i, v.root, o.position, HALF[front ? 'front' : 'rear'], rest, rest - end, front ? o.rotation.y : 0) : rest - end);
          } else {
            o.quaternion.copy(lean);
            o.position.y = sat;
          }
        }
        lamps?.place(k, v.root, lean, sat, k === player);
      }
      if (rider?.aboard) aboard(views[player].root, views[player].ride, camera, rider.calm);
      camera.updateMatrixWorld();
      frame.setFromProjectionMatrix(taken.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      aside = Boolean(cars[player]?.pit);
      gather(main.copy(eye));
      lamps?.shine(dt);
    },
    get own() {
      const { root } = views[player];
      return {
        get visible() {
          return root.visible;
        },
        set visible(on) {
          root.visible = on;
          for (const o of all) o.count = on ? o.userData.every : o.userData.others;
        }
      };
    },
    small: from => lightly(from, 26),
    reflected(from, still = false) {
      const light = coarse && !still;
      if (from) {
        for (const { root } of views) if (root.visible && root.position.distanceToSquared(from) > (coarse ? 70 : REFLECTED) ** 2) unseen.push(root);
        if (!light) for (const o of trifles) if (o.visible) unseen.push(o);
      }
      for (let k = 0; k < unseen.length; k++) unseen[k].visible = !from;
      if (!from) unseen.length = 0;
      if (light) lightly(from, 13);
      else for (const o of all) o.count = from ? o.userData.close : o.userData.every;
    },
    ghost(at, car, eye) {
      spirit.visible = Boolean(at);
      if (at) {
        const far = (p?: { x: number; z: number }): number => (p ? Math.hypot(at.x - p.x, at.z - p.z) : Infinity);
        ghostMat.uniforms.show.value = ghostShow(far(car), far(eye));
        spirit.position.set(at.x, at.y, at.z);
        spirit.rotation.y = -at.a;
      }
    },
    dispose() {
      retire(made);
    }
  };
}

/** Which glass each team has over it, as `rain_lamp` in car.py builds them. */
const LAMP = ['bars', 'posts', 'round', 'bulbs'] as const;
type Lamp = (typeof LAMP)[number];
export const LENS: Record<TeamId, Lamp> = { albion: 'bars', didcot: 'bulbs', rossa: 'round', verdant: 'posts', tyrone: 'posts', azur: 'round', emerald: 'bars', faenza: 'bulbs' };

/**
 * The rain light at the back of every car. It has to be seen before the car is: drawn after the spray and hardly dimmed by the
 * weather, the bars themselves and a glow round them, all sixteen in one draw. It beats three times a second, no two cars together.
 */
function createLamps(kinds: readonly Lamp[]): { mesh: THREE.Mesh; look: THREE.Material; place(k: number, root: THREE.Object3D, lean: THREE.Quaternion, down: number, own: boolean): void; shine(dt: number): void; dispose(): void } {
  /** The middle of it on the car, from `car.py`. */
  const AT = new THREE.Vector3(-2.372, 0.3055, 0);
  const count = kinds.length;
  const g = new THREE.InstancedBufferGeometry();
  // Two cards each: z says which.
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1].flatMap(z => [-1, -1, z, 1, -1, z, -1, 1, z, 1, 1, z]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
  const lot = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const [spot, turn] = [lot(), lot()];
  g.setAttribute('aSpot', spot);
  g.setAttribute('aTurn', turn);
  g.setAttribute('aLens', new THREE.InstancedBufferAttribute(Float32Array.from(kinds, k => LAMP.indexOf(k)), 1));
  g.instanceCount = count;
  const look = new THREE.ShaderMaterial({
    name: 'rainlight', transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */ `attribute vec4 aSpot; attribute vec4 aTurn; attribute float aLens; varying vec3 vQ; varying float vLit; varying float vLens;
      vec3 spun(vec3 v) { return v + 2.0 * cross(aTurn.xyz, cross(aTurn.xyz, v) + aTurn.w * v); }
      void main() {
        vec4 c = viewMatrix * vec4(aSpot.xyz, 1.0); float d = length(c.xyz);
        // Dark from in front and from the side: it is let into the back of the car.
        float seen = smoothstep(0.05, 0.45, dot(spun(vec3(-1.0, 0.0, 0.0)), cameraPosition - aSpot.xyz) / d);
        vQ = position; vLens = aLens; vLit = abs(aSpot.w) * seen / (1.0 + d * d * 0.00004);
        if (position.z < 0.5) c = viewMatrix * vec4(aSpot.xyz + spun(vec3(-0.004, position.y * 0.037, position.x * 0.039)), 1.0);
        else { float far = aSpot.w < 0.0 ? 0.13 : 0.26 + min(d * 0.013, 1.1); c.xyz *= 1.0 - 0.22 / max(d, 0.5); c.xy += position.xy * far; }
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */ `varying vec3 vQ; varying float vLit; varying float vLens;
      void main() {
        float a;
        if (vQ.z < 0.5) {
          // From where the pieces of it are under a dot, all four kinds are as bright as each other.
          float bar = abs(fract(vQ.y * 2.0) - 0.5) * 2.0, post = abs(fract(vQ.x * 1.5 + 0.5) - 0.5) * 2.0, disc_ = length(vQ.xy);
          vec2 cell = (fract(vQ.xy * 1.5 + 0.5) - 0.5) * 2.0; float edge_ = 1.0 - smoothstep(0.94, 1.0, max(abs(vQ.x), abs(vQ.y)));
          float lens = vLens < 0.5 ? 1.0 - smoothstep(0.66, 0.90, bar) : vLens < 1.5 ? 1.0 - smoothstep(0.70, 0.94, post) : vLens < 2.5 ? (1.0 - smoothstep(0.84, 0.95, disc_)) * (0.75 + 0.5 * exp(-8.0 * disc_ * disc_)) : 1.4 * exp(-2.6 * dot(cell, cell)) * (1.0 - smoothstep(0.8, 1.0, length(cell)));
          a = 6.5 * mix(lens, 0.8, smoothstep(0.08, 0.30, fwidth(vQ.y))) * edge_;
        }
        else { float r = length(vQ.xy); if (r > 1.0) discard; float q = 1.0 - r; a = 0.75 * q * q * q + 2.4 * pow(q, 12.0); }
        gl_FragColor = vec4(vec3(1.0, 0.006, 0.004) * a * vLit, 0.0);
      }`
  });
  const mesh = new THREE.Mesh(g, look);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  let time = 0;
  return {
    mesh, look,
    place(k, root, lean, down, own) {
      p.copy(AT).applyQuaternion(lean).setY(p.y + down).applyQuaternion(root.quaternion).add(root.position);
      q.copy(root.quaternion).multiply(lean);
      const beat = (time * 3 + k * 0.381) % 1;
      const lit = !root.visible ? 0 : 0.14 + 0.86 * clamp(Math.min(beat, 0.58 - beat) * 9, 0, 1);
      // Negative: the player's own, which is always in view and glows less widely.
      spot.setXYZW(k, p.x, p.y, p.z, own ? -lit * 0.8 : lit);
      turn.setXYZW(k, q.x, q.y, q.z, q.w);
    },
    shine(dt) {
      time = (time + dt) % 1000;
      spot.needsUpdate = turn.needsUpdate = true;
    },
    dispose: () => g.dispose()
  };
}

/** Gloves in the brighter of the helmet's two colours, so that the hands show against the cockpit. */
export const gloves = (lid: [string, string]): THREE.Color => {
  const [a, b] = lid.map(c => new THREE.Color(c));
  const best = a.r + a.g + a.b > b.r + b.g + b.b ? a : b;
  return best.multiplyScalar(0.8).lerp(new THREE.Color(0.3, 0.3, 0.3), 0.12);
};

function contactShadow(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  // Alpha only: a soft body with a darker patch under each tyre.
  const soft = (x: number, y: number, rx: number, ry: number, a: number): void => {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    f.addColorStop(0, `rgba(0,0,0,${a})`);
    f.addColorStop(0.55, `rgba(0,0,0,${a * 0.72})`);
    f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const X = (m: number): number => 128 + (m / 5.6) * 256;
  const Y = (m: number): number => 64 + (m / 2.9) * 128;
  for (const x of [-1.2, -0.4, 0.3, 1]) soft(X(x), 64, 50, 40, 0.74);
  soft(X(2.1), 64, 22, 40, 0.4);
  for (const [x, z] of [[1.42, 0.86], [1.42, -0.86], [-1.5, 0.8], [-1.5, -0.8]]) soft(X(x), Y(z), 21, 15, 0.98);
  return new THREE.CanvasTexture(c);
}
