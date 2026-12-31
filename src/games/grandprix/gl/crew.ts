/**
 * The pit crew at work: twenty-two jointed people a team, who come out for their
 * car, jack it up, change its wheels and whatever is broken, and let it go. What
 * every one of them does, and when, is in `change.ts`; here it is only drawn. The
 * player's team is always there; two more serve whichever other cars are stopping
 * where they will be seen (`guests.ts`).
 *
 * Nobody is ever in the car's way. It comes in and leaves straight along z = 0,
 * a metre either side: until it has stopped, and from `CLEAR` before it goes,
 * everybody stands at `AWAY` or more, and they cross to the garage only once it
 * has gone.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { retire, type Fleet, type Worn } from './cars';
import { banks, lined } from './cover';
import { createTroupe, handOf, type Figure, type Pose } from './figure';
import { guestsFor } from './guests';
import type { Racer } from '../race';
import { along, braces, COVER, createRoom, CREW, faceOf, gunOf, HUBS, JACK, lets, LID, luckOf, moodOf, moved, NOSE, NOTHING, RATCHET, resting, RUN, scene, shoved, WELCOME, smooth, snagOf, stand, TAIL, tilt, walk, workClock, WATCH, VISOR, type Me, type P3, type Prop, type Scene, type Stop } from '../change';
import { mendsAt } from '../story';
import { planOf, WHEELS } from '../damage';
import { boxAt, fromLine, laneOffset, pitSide, pitWall } from '../pits';
import { createSignal, lapsFor, PAINT, SIGNAL } from '../signal';
import { createSignBoard } from './signal';
import { lookOf } from './looks';
import { GANTRY } from './pitlane';
import { painted } from './slim';
import { TEAM_IDS, TEAMS, type TeamId } from '../teams';
import { groundY, sampleAt, type Track } from '../track';
import { clamp } from '../../engine/math';


export interface Crews {
  group: THREE.Group;
  /** Before the fleet's own update, because it raises cars and takes their wheels off. `laps` is how long the race is, for the board at the wall, and nought where there is none. */
  update(cars: Racer[], dt: number, eye: THREE.Vector3, laps?: number): void;
  dispose(): void;
}

/** White gloves, up to the elbow, for the four whose arms are the count to the go, for the two in front who put a hand up with those behind, and for whoever tells the driver what is done there; and their overalls on: dark ones and bare arms cannot be seen against the crowd or the garage. */
const SIGNAL_GLOVES: P3 = [0.9, 0.9, 0.86];
const HANDS: readonly number[] = [0, 3, 6, 9, 12, 14, 18];
export const dressed = (team: TeamId, i: number): ReturnType<typeof lookOf> => (HANDS.includes(i) ? { ...lookOf(team, i, 'crew'), gloves: SIGNAL_GLOVES, tied: false, shirt: false, sleeves: false } : lookOf(team, i, 'crew'));

export function createCrews(t: Track, fleet: Fleet, figure: Figure, team: TeamId, player: number, words: BoardWords = { hold: 'BRAKES', go: '1st GEAR' }): Crews {
  const group = new THREE.Group();
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => {
    made.push(o);
    return o;
  };
  const kit = keep(new THREE.MeshStandardMaterial({ name: 'crewkit', vertexColors: true, roughness: 0.45, metalness: 0.4 }));

  const tone = (g: THREE.BufferGeometry, of: (x: number, y: number, z: number) => P3): THREE.BufferGeometry => {
    const p = g.getAttribute('position');
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.set(of(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    return g;
  };
  const DARK: P3 = [0.05, 0.05, 0.055];
  const tube = (r0: number, r1: number, long: number, c: P3, sides = 14): THREE.BufferGeometry => tone(new THREE.CylinderGeometry(r0, r1, long, sides).rotateX(Math.PI / 2), () => c);
  const join = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => keep(mergeGeometries(list)!);
  const STEEL: P3 = [0.5, 0.5, 0.52];
  // The gun points along -z, at the hub on the right of the car: socket, neck, hammer case, motor, grip, trigger and air fitting.
  const gunShape = join([
    tube(0.046, 0.046, 0.075, STEEL, 6).translate(0, 0, -0.255),
    tube(0.026, 0.026, 0.07, DARK).translate(0, 0, -0.19),
    tube(0.062, 0.04, 0.07, STEEL).translate(0, 0, -0.13),
    tube(0.066, 0.062, 0.13, [0.62, 0.4, 0.02]).translate(0, 0, -0.03),
    tube(0.068, 0.068, 0.018, DARK).translate(0, 0, 0.04),
    tube(0.05, 0.064, 0.1, [0.62, 0.4, 0.02]).translate(0, 0, 0.095),
    tube(0.03, 0.05, 0.02, DARK).translate(0, 0, 0.155),
    tone(new THREE.BoxGeometry(0.044, 0.17, 0.062).rotateX(-0.18).translate(0, -0.13, 0.075), () => DARK),
    tone(new THREE.BoxGeometry(0.016, 0.045, 0.02).translate(0, -0.08, 0.025), () => [0.6, 0.04, 0.03]),
    tone(new THREE.CylinderGeometry(0.017, 0.017, 0.06, 8).translate(0, -0.235, 0.095), () => [0.55, 0.42, 0.12])
  ]);
  // The jack's foot is at its origin and its lever runs out along +x: two cheeks on four wheels, and a long lever with a bend in it, whose short end takes the car.
  const wheelAt = (x: number, z: number, q: number): THREE.BufferGeometry => tube(q, q, 0.035, DARK, 14).translate(x, q, z);
  const RED: P3 = [0.6, 0.05, 0.04];
  const jackBase = join([
    ...[-0.13, 0.13].flatMap(z => [
      tone(new THREE.BoxGeometry(0.58, 0.035, 0.02).translate(0.1, 0.055, z), () => RED),
      tone(new THREE.BoxGeometry(0.05, 0.14, 0.018).translate(JACK.pivot[0], 0.12, z), () => RED)
    ]),
    tone(new THREE.BoxGeometry(0.1, 0.03, 0.26).translate(0.34, 0.06, 0), () => RED),
    tube(0.014, 0.014, 0.3, STEEL, 10).translate(JACK.pivot[0], JACK.pivot[1], 0),
    ...[-0.16, 0.16].flatMap(z => [wheelAt(-0.14, z, 0.036), wheelAt(0.36, z, 0.055)])
  ]);
  const handle = [
    ...[-0.05, 0.05].map(z => tone(new THREE.CylinderGeometry(0.014, 0.014, JACK.long, 8).rotateZ(Math.PI / 2).translate(JACK.long / 2, 0, z), () => STEEL)),
    tone(new THREE.BoxGeometry(0.03, 0.02, 0.12).translate(0.55, 0, 0), () => STEEL),
    tube(0.018, 0.018, 0.5, DARK, 10).translate(JACK.long, 0, 0)
  ].map(g => g.rotateZ(JACK.bend));
  const jackLever = [0, 1].map(k => join([
    tone(new THREE.BoxGeometry(JACK.saddle, 0.036, 0.05).translate(-JACK.saddle / 2, 0, 0), () => STEEL),
    tone(new THREE.BoxGeometry(0.09, 0.03, k ? 0.2 : 0.42).translate(-JACK.saddle, JACK.top - 0.015, 0), () => DARK),
    // The tail is higher off the ground than the nose.
    ...(k ? [tone(new THREE.BoxGeometry(0.05, JACK.horn, 0.07).translate(-JACK.saddle, JACK.top + JACK.horn / 2, 0), () => STEEL), tone(new THREE.BoxGeometry(0.09, 0.025, 0.14).translate(-JACK.saddle, JACK.top + JACK.horn - 0.0125, 0), () => DARK)] : []),
    ...handle.map(g => g.clone())
  ]));
  // An air ratchet: its head at the origin, looking down -y at whatever it undoes, and the rest of it back along +z to a fist.
  const ratchetShape = join([
    tone(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6).translate(0, -0.012, 0), () => STEEL),
    tone(new THREE.CylinderGeometry(0.036, 0.036, 0.042, 12).translate(0, 0.026, 0), () => STEEL),
    tube(0.021, 0.027, 0.1, STEEL, 10).translate(0, 0.026, 0.07),
    // Red, whoever's crew it is, or it is lost among their sleeves.
    tube(0.036, 0.032, 0.17, [0.75, 0.045, 0.02], 10).translate(0, 0.026, 0.2),
    tube(0.038, 0.038, 0.025, DARK, 10).translate(0, 0.026, 0.297)
  ]);
  // What the visor is wiped with: a chamois under the palm, longer than the hand and rucked, seen from both its sides. It is laid out where the hand was modelled.
  const clothShape = ((): THREE.BufferGeometry => {
    const { wrist, along, palm, thumb } = handOf(figure);
    const flat = new THREE.PlaneGeometry(0.19, 0.17, 10, 9);
    const at = flat.getAttribute('position');
    const [v, ix] = [new THREE.Vector3(), [...flat.index!.array]];
    for (let k = 0; k < at.count; k++) {
      const [x, z] = [at.getX(k), at.getY(k)];
      const out = 0.034 + 1.6 * z * z + 0.008 * Math.sin(x * 70 + z * 35) + 5 * Math.max(0, x - 0.03) ** 2;
      v.copy(wrist).addScaledVector(along, 0.105 + x + 0.012 * Math.sin(z * 45)).addScaledVector(palm, out).addScaledVector(thumb, z);
      // The right one is the left one in a glass.
      at.setXYZ(k, -v.x, v.y, v.z);
    }
    flat.computeVertexNormals();
    const under_ = flat.clone();
    for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]];
    under_.setIndex(ix).computeVertexNormals();
    return join([flat, under_].map(g => tone(g, (x, y, z) => ((q: number): P3 => [0.78 * q, 0.68 * q, 0.42 * q])(0.8 + 0.2 * Math.sin((x + y) * 90 + z * 60)))));
  })();
  const bottle = join([
    tone(new THREE.CylinderGeometry(0.085, 0.085, 0.46, 14).translate(0, 0.23, 0), () => [0.62, 0.03, 0.025]),
    tone(new THREE.SphereGeometry(0.085, 14, 6, 0, 7, 0, Math.PI / 2).translate(0, 0.46, 0), () => [0.62, 0.03, 0.025]),
    tone(new THREE.BoxGeometry(0.03, 0.05, 0.16).translate(0, 0.57, 0.02), () => DARK),
    tone(new THREE.CylinderGeometry(0.014, 0.022, 0.3, 8).rotateX(-0.9).translate(0, 0.45, -0.15), () => DARK)
  ]);
  // A box of electronics with fins on it, its plug and the lever over it: as it comes out of there, and as it should be.
  const boxShapes = [[[0.07, 0.045, 0.03], [0.1, 0.03, 0.015]], [[0.5, 0.5, 0.52], [0.62, 0.43, 0.02]]].map(([body, trim]) => join([
    tone(new THREE.BoxGeometry(0.16, 0.09, 0.11), () => body as P3),
    ...[-0.05, 0, 0.05].map(x => tone(new THREE.BoxGeometry(0.012, 0.02, 0.112).translate(x, 0.052, 0), () => body.map(v => v * 0.6) as P3)),
    tone(new THREE.BoxGeometry(0.165, 0.022, 0.03).translate(0, 0.02, -0.045), () => trim as P3)
  ]));
  // The lid in an engine's cover, standing on its hinge with its outside along +z, and the dark hole behind it with what shines in there.
  const lidShape = join([
    tone(new THREE.BoxGeometry(LID.wide, LID.tall, 0.008).translate(0, LID.tall / 2, 0), (_, __, z) => (z > 0 ? [0.09, 0.09, 0.1] : [0.5, 0.5, 0.52])),
    ...[-0.08, 0.08].map(x => tone(new THREE.BoxGeometry(0.03, 0.018, 0.012).translate(x, LID.tall - 0.015, 0.006), () => [0.75, 0.045, 0.02]))
  ]);
  const holeShape = join([
    tone(new THREE.BoxGeometry(LID.wide + 0.012, LID.tall + 0.01, 0.01).translate(0, LID.tall / 2, -0.004), () => [0.012, 0.012, 0.014]),
    ...[-0.07, -0.02, 0.03].map(x => tone(new THREE.BoxGeometry(0.022, 0.075, 0.006).translate(x, LID.tall / 2, 0.002), () => [0.62, 0.43, 0.02])),
    tone(new THREE.BoxGeometry(0.03, 0.05, 0.006).translate(0.085, LID.tall / 2, 0.002), () => STEEL)
  ]);
  const engine = keep(banks());
  /** The inside of each team's cover and what is right under it. */
  const linings = new Map<THREE.BufferGeometry, ReturnType<typeof lined>>();
  fleet.views.forEach((_, k) => {
    const shape = fleet.cover.of(k);
    if (linings.has(shape)) return;
    const both = lined(shape);
    keep(both.lining);
    keep(both.box);
    linings.set(shape, both);
  });
  const poleShape = keep(tone(new THREE.CylinderGeometry(0.016, 0.016, 1, 8).translate(0, 0.5, 0), () => [0.7, 0.7, 0.72]));
  // The board: `BRAKES` on one half of the sheet and `GO` on the other, on both faces. The whole crew may be hung inside out, and the words must still read.
  const boardShape = keep(new THREE.CylinderGeometry(BOARD, BOARD, 0.02, 40).rotateX(Math.PI / 2).rotateY(Math.PI / 2));
  {
    const p = boardShape.getAttribute('position');
    const n = boardShape.getAttribute('normal');
    const uv = boardShape.getAttribute('uv');
    // Across as whoever faces it sees it; the rim takes the white of the border.
    for (let i = 0; i < p.count; i++) uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? 0.25 + (p.getZ(i) / BOARD) * 0.246 * Math.sign(n.getX(i)) * -pitSide(t) : 0.25, 0.5 + (Math.abs(n.getX(i)) > 0.5 ? p.getY(i) / BOARD : 0.97) * 0.492);
  }
  const boards = keep(boardFaces(words));

  /** Which of the car's wheels, in the order of `WHEELS`, each of the crew's corners is, and the other way about. */
  const ofCar = (k: number): number => (pitSide(t) > 0 ? k : k ^ 1);
  const scratch = { a: new THREE.Vector3(), b: new THREE.Vector3() };
  const turn = new THREE.Vector3();

  const build = (first: TeamId, shadows = true, wall = false): { root: THREE.Group; team: TeamId; busy: number; wear(id: TeamId): void; step(cars: Racer[], dt: number, eye: THREE.Vector3, laps?: number): void; signals(me: Racer, laps: number, dt: number): void } => {
    const root = new THREE.Group();
    const lens = new THREE.Vector3();
    const people = keep(createTroupe(figure, CREW + Number(wall), shadows, pitSide(t) < 0));
    root.add(people.mesh);
    const solid = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => {
      const o = new THREE.Mesh(g, m);
      o.receiveShadow = true;
      o.castShadow = shadows;
      root.add(o);
      return o;
    };
    const tyre = (k: number, worn?: Worn): THREE.Mesh => {
      const o = solid(k < 2 ? fleet.spares.front : fleet.spares.rear, worn?.look ?? fleet.spares.look);
      // Turned back round where the whole crew is a mirror image, or the maker's name would be one as well.
      o.scale.z = pitSide(t);
      o.rotation.order = 'YXZ';
      o.rotation.y = HUBS[k][2] * pitSide(t) > 0 ? Math.PI : 0;
      const name = fleet.spares.letters;
      o.add(new THREE.Mesh(k < 2 ? name.front : name.rear, worn?.letters ?? name.look));
      return o;
    };
    const fresh = HUBS.map((_, k) => tyre(k));
    // The player's own come off the car as they are, mud and all.
    const old = HUBS.map((_, k) => tyre(k, wall ? fleet.spares.worn[ofCar(k)] : undefined));
    const guns = HUBS.map(() => solid(gunShape, kit));
    const jacks = jackLever.map(shape => {
      const base = solid(jackBase, kit);
      const lever = new THREE.Mesh(shape, kit);
      lever.castShadow = shadows;
      lever.position.set(JACK.pivot[0], JACK.pivot[1], 0);
      base.add(lever);
      return { base, lever };
    });
    const flask = solid(bottle, kit);
    const cloth = solid(clothShape, kit);
    cloth.castShadow = false;
    cloth.matrixAutoUpdate = false;
    /** The four who do up a wing have one each, at the belt until it is wanted. */
    const ratchets = Array.from({ length: 4 }, () => solid(ratchetShape, kit));
    // Too small a thing for its shadow to be missed, which would cost as much again.
    for (const o of ratchets) o.castShadow = false;
    // The engine's cover in whoever's paint, turned back round like the wings, and what is under it.
    const lid = new THREE.Group();
    const shell = new THREE.Mesh(fleet.cover.of(player), fleet.cover.paint(player));
    shell.position.set(-COVER[0], -COVER[1], 0);
    shell.castShadow = shadows;
    const lining = new THREE.Mesh(linings.get(shell.geometry)!.lining, kit);
    lid.add(shell, lining);
    lid.rotation.order = 'YXZ';
    const bare = solid(engine, kit);
    const airbox = solid(linings.get(shell.geometry)!.box, kit);
    bare.add(airbox);
    lid.scale.z = bare.scale.z = pitSide(t);
    root.add(lid);
    const boxes = boxShapes.map(g => solid(g, kit));
    const hole = solid(holeShape, kit);
    const flap = new THREE.Mesh(lidShape, kit);
    hole.add(flap);
    // As wide as a hand: nobody misses the shadow of it.
    hole.castShadow = false;
    const hoses = keep(createHoses());
    const air = solid(hoses.shape, kit);
    air.frustumCulled = false;
    const pole = solid(poleShape, kit);
    const sign = keep(boards.clone());
    const disc = solid(boardShape, keep(new THREE.MeshStandardMaterial({ name: 'pitboard', map: sign, roughness: 0.5 })));
    /** Wings in hand, an old one and a new one, in the paint of whoever they are for. */
    const pieces: Record<string, THREE.Group> = {};
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    const room = createRoom();
    /** Whoever holds the board out at the wall, who is one of the troupe but nobody the car has any business with. */
    const tells = createSignal();
    const word = wall ? keep(createSignBoard(pitSide(t), PAINT[t.def.sky])) : null;
    if (word) root.add(word.mesh);
    const grasps: [P3, P3, P3] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const teller: Pose = { x: 0, y: 0, z: 0, a: 0, hip: 0.94, lean: 0, step: 0, run: 0, left: null, right: null, look: null, dt: 0 };
    /** Where the hands of each and what he looks at are with the car where it stopped, and what the figures are told: one of each a man, written afresh every time. */
    const hands: [P3, P3, P3][] = men.map(() => [[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
    const held: ReturnType<typeof gunOf>[] = [];
    const poses: Pose[] = men.map(() => ({ x: 0, y: 0, z: 0, a: 0, hip: 0, lean: 0, step: 0, run: 0, left: null, right: null, look: null, dt: 0, up: undefined, grip: undefined, faces: undefined, rests: 0, mood: undefined, gun: undefined }));
    const o: Stop = { e: -9, T: 9, plan: NOTHING, dx: 0, dz: 0, togo: 99, go: 1, held: false, now: Math.random() * 60 };
    /** Seconds that a new driver has been standing there. */
    let met = 0;
    let doing: 'home' | 'called' | 'stop' | 'gone' = 'home';
    /** How far the car's wheels had turned when it stopped, which is how the crew's have to go on. */
    let rolled = 0;
    /** And how far it has been pushed since. */
    let shoves = 0;
    let whose = -1;
    /** Seconds it took them to get to it. */
    let late = 0;
    /** Whether they have been sent to a car that is already standing there, and are at it at once. */
    let there = false;
    /** Time not yet lived through, by people too far off to be seen moving. */
    let owed = 0;
    /** Where whoever has the board was last asked to stand. */
    let post: Me | null = null;
    /** Its speed a moment ago, and what it loses of that a second. */
    let [was, slows] = [0, 0];
    /** Whether whoever took the old wheels on the lane side still has them. */
    const kept = HUBS.map(() => false);
    /** How far each of the old ones has been rolled along the ground. */
    const rolls = HUBS.map(() => 0);

    const piece = (name: 'nose' | 'tail', old: boolean): THREE.Group => {
      const is = !old ? 'fine' : o.plan[name === 'nose' ? 'front' : 'rear'] === 'gone' ? 'torn' : 'bent';
      const id = `${name}${old ? 0 : 1}${is}${whose}`;
      if (!pieces[id]) {
        const mid = name === 'nose' ? NOSE : TAIL;
        const inner = fleet.piece(name, whose, is);
        inner.position.set(-mid[0], -mid[1], -mid[2]);
        const g = (pieces[id] = new THREE.Group().add(inner));
        // Turned back round, like the tyres, so that what is written on it reads.
        g.scale.z = pitSide(t);
        g.rotation.order = 'YXZ';
        root.add(g);
      }
      return pieces[id];
    };

    /** Whoever comes by in the lane, nearest first. */
    const coming = (cars: Racer[], who: number): P3 | null => {
      let best: P3 | null = null;
      cars.forEach((c, k) => {
        if (k === who || !c.pit || c.vx < 3) return;
        const { x, z } = root.worldToLocal(scratch.b.set(c.x, root.position.y, c.z));
        if (x > SEEN[0] && x < SEEN[1] && z < -1 && z > -12 && (!best || Math.abs(x) < Math.abs(best[0]))) best = [x - o.dx, 0.8, z - o.dz];
      });
      return best;
    };

    const crew = {
      root, team: first, busy: 0,
      wear(id: TeamId) {
        crew.team = id;
        const paint = TEAMS[id];
        o.plate = paint.plate;
        const suit = new THREE.Color(paint.base);
        // White overalls would burn out in the sun, and black ones vanish.
        const sum = suit.r + suit.g + suit.b;
        if (sum > 2.2) suit.setRGB(0.6, 0.6, 0.58);
        if (sum < 0.16) suit.addScalar(0.055);
        const hat = new THREE.Color(paint.second);
        const sleeve = hat.r + hat.g + hat.b > 2.2 ? new THREE.Color(0.6, 0.6, 0.58) : hat;
        for (let i = 0; i < CREW; i++) people.wear(i, suit, sleeve, hat, TEAM_IDS.indexOf(id), dressed(id, i));
        if (wall) people.wear(CREW, suit, sleeve, hat, TEAM_IDS.indexOf(id), { ...lookOf(id, CREW, 'crew'), helmet: false, tied: false, shirt: false, gloves: SIGNAL_GLOVES });
        const s = boxAt(paint.rank);
        const at = (s + t.length) % t.length;
        const d = laneOffset(t, s, s);
        const tx = sampleAt(t, t.tx, at);
        const tz = sampleAt(t, t.tz, at);
        root.position.set(sampleAt(t, t.x, at) - tz * d, groundY(t, at, d), sampleAt(t, t.z, at) + tx * d);
        root.rotation.set(0, -Math.atan2(tz, tx), Math.atan(sampleAt(t, t.grade, at)), 'YZX');
        // Everything below is written for pits on the right; on the left it is its own mirror image.
        root.scale.z = pitSide(t);
        root.updateMatrixWorld();
        men.forEach((m, i) => Object.assign(m, stand(i)));
        doing = 'home';
        there = true;
        owed = 1 / 15;
        kept.fill(false);
        for (const w of old) w.visible = false;
        for (const id in pieces) pieces[id].visible = false;
      },
      signals(me: Racer, laps: number, dt: number) {
        if (!word) return;
        tells.step(t, me, laps, dt);
        const { up } = tells;
        word.mesh.visible = up > 0;
        const rank = boxAt(TEAMS[crew.team].rank);
        const deep = pitWall(t, rank + SIGNAL.x) + SIGNAL.o - Math.abs(laneOffset(t, rank, rank));
        const rise_ = smooth(0, 1, up);
        const foot = SIGNAL.down + (SIGNAL.up - SIGNAL.down) * rise_;
        if (tells.word) word.write(tells.word);
        word.mesh.position.set(SIGNAL.x, foot + SIGNAL.tall / 2, deep);
        word.mesh.rotation.y = -SIGNAL.turn;
        const [c, n] = [Math.cos(SIGNAL.turn), Math.sin(SIGNAL.turn)];
        // Behind it, with a fist round either pole; or leaning there with his arms folded.
        const m = teller;
        m.x = SIGNAL.x + 0.34 * c;
        m.z = deep + 0.34 * n;
        m.a = Math.PI + SIGNAL.turn;
        const fist = clamp(foot - 0.62, 0.62, 1.34);
        // Written into the same few lists, since this goes on for the whole of a race.
        const [left, right, eyes] = grasps;
        for (const [h, over] of [[left, 0.24], [right, -0.24]] as const) [h[0], h[1], h[2]] = [SIGNAL.x + 0.03 * c - over * n, fist, deep + 0.03 * n + over * c];
        [m.left, m.right] = up > 0 ? [left, right] : [null, null];
        m.fold = up <= 0;
        m.grip = 1;
        m.lean = 0.04 - 0.06 * rise_;
        m.dt = dt;
        if (up > 0) root.worldToLocal(scratch.a.set(me.x, me.y + 0.8, me.z)).toArray(eyes);
        else [eyes[0], eyes[1], eyes[2]] = [SIGNAL.x - 20, 0.8, deep - 6];
        m.look = eyes;
        people.pose(CREW, m);
      },
      step(cars: Racer[], passed: number, eye: THREE.Vector3, laps = 0) {
        owed += passed;
        // Standing about a long way off they move fifteen times a second, which nobody can tell.
        if (doing === 'home' && owed < 1 / 15 && root.position.distanceTo(eye) > 60) return;
        const dt = owed;
        owed = 0;
        if (word) crew.signals(cars[player], lapsFor(cars, player, laps), dt);
        // The car being served, the one on its way in, or the one that has not yet pulled away.
        let who = -1;
        const gap = (c: Racer): number => Math.hypot(c.x - root.position.x, c.z - root.position.z);
        cars.forEach((c, k) => {
          if (c.entry.team !== crew.team || !c.pit) return;
          // Driving through without stopping.
          if (k === player && c.pit.phase === 'in' && !c.boxing) return;
          if (c.pit.phase === 'out' && (gap(c) > 9 || !c.pit.total)) return;
          if (who < 0 || c.pit.phase !== 'in') who = k;
        });
        const c = who < 0 ? null : cars[who];
        const near = c ? gap(c) : 999;
        const p = c?.pit;
        const side = pitSide(t);
        o.now += dt;
        const at = c && root.worldToLocal(scratch.a.set(c.x, root.position.y, c.z));
        if (c && p?.phase === 'stop') {
          if (doing !== 'stop') {
            rolled = fleet.views[who].spin;
            // A team-mate's come off a car that never leaves the road.
            if (wall && who !== player) for (const { dirt } of fleet.spares.worn) dirt.set(0, 0, 0, 0);
            o.luck = luckOf(p.off);
            o.snag = snagOf(p.off, planOf(c.health, side < 0));
            o.mends = mendsAt(p, planOf(c.health, side < 0));
            shoves = 0;
          }
          // Its wheels turn as it is pushed.
          const by = (p.pushed ?? 0) - shoves;
          if (by) {
            shoves += by;
            const v = fleet.views[who];
            v.spin -= by / HUBS[0][1];
            v.spinRear -= by / HUBS[2][1];
            rolled = v.spin;
          }
          root.worldToLocal(lens.copy(eye));
          o.seat = Math.hypot(lens.x - p.off - (p.pushed ?? 0) + 0.5, lens.y - 1) < 1;
          o.push = shoved(p.off, p.late, p.fine ?? 0, 99) - (p.pushed ?? 0);
          doing = 'stop';
          whose = who;
          o.T = p.total - p.late;
          o.e = workClock(p);
          o.plan = planOf(c.health, side < 0);
          o.held = p.held;
          o.kept = p.wait?.time ?? 0;
          o.mood = moodOf(p, o.kept);
          o.wet = t.def.wet;
          o.comes = p.held ? coming(cars, who) : null;
          o.late = late = p.late;
          o.had ??= [o.dx, o.dz];
          o.dx = clamp(at!.x, -3, 2);
          o.dz = clamp(at!.z, -0.6, 0.6);
          o.togo = -at!.x;
          // On the fifth beat of the count, and not a moment before it.
          o.go = smooth(o.T - 0.05, o.T + 0.03, o.e);
        } else if (c && p?.phase === 'in' && near < 80) {
          if (doing !== 'called') {
            kept.fill(false);
            for (const w of old) w.visible = false;
            for (const id in pieces) pieces[id].visible = false;
            Object.assign(o, { dx: 0, dz: 0, had: undefined, late: 0, stands: 0, away: undefined, push: 0 });
            [was, slows] = [c.vx, 0];
            post = null;
          }
          doing = 'called';
          whose = who;
          Object.assign(o, { e: -9, T: 9, plan: planOf(c.health, side < 0), togo: -at!.x, held: false });
          if (dt > 0) slows += ((was - c.vx) / dt - slows) * Math.min(1, dt * 10);
          was = c.vx;
          braces(o, at!.x, at!.z, c.vx, slows, dt);
          // Up out of everybody's way until he is where he should be with it.
          o.go += clamp((post && Math.hypot(men[14].x - post.x, men[14].z - post.z) < 0.9 ? 0 : 1) - o.go, -dt * 4, dt * 4);
        } else if (doing === 'stop') {
          doing = 'gone';
          o.e = o.T;
          HUBS.forEach((_, w) => (kept[w] = !(w % 2) && o.plan.wheels[w] !== 'gone'));
        } else if (doing === 'called') doing = 'home';
        if (doing === 'gone') {
          // Wherever it has got to, and long gone if it is not in the lane any more.
          const left = cars[whose];
          o.togo = left?.pit && gap(left) < 80 ? -root.worldToLocal(scratch.a.set(left.x, root.position.y, left.z)).x : -99;
          lets(o, dt);
          o.go = Math.min(1, o.go + dt / 0.08);
          if (o.e > o.T + WATCH) doing = 'home';
        }
        const home = doing === 'home';
        crew.busy = home ? Math.max(0, crew.busy - dt) : 3.5;
        // A car that is shown at its box without having come in has a new driver in it, who puts a hand up to them.
        const mine = cars[player];
        met = home && wall && !mine.pit && !mine.vx && mine.entry.team === crew.team && gap(mine) < 1 ? met + dt : 0;
        const s: Scene = home ? resting(o.now, kept, met) : scene(o, room);
        const [dx, dz] = home ? [0, 0] : [o.dx, o.dz];
        // To the car where it stopped, not where it should have.
        const share = s.asks.map((a, i) => (home ? NOWHERE : moved(o, late, i, a.x)));
        const view = doing === 'stop' ? fleet.views[who] : null;
        if (view) view.work = { lift: s.lift, off: WHEELS.map((_, k) => s.wheels[ofCar(k)].off), nose: onCar(s.wings.nose), tail: onCar(s.wings.tail) };

        const shifted = (v: P3 | null, x: number, z: number, to: P3): P3 | null => {
          if (!v) return null;
          to[0] = v[0] + x;
          to[1] = v[1];
          to[2] = v[2] + z;
          return to;
        };
        s.asks.forEach((a, i) => {
          const [x, z] = share[i];
          a.x += x;
          a.z += z;
          a.left = shifted(a.left, x, z, hands[i][0]);
          a.right = shifted(a.right, x, z, hands[i][1]);
          a.look = shifted(a.look, dx, dz, hands[i][2]);
        });
        post = s.asks[14];
        if (there && doing === 'stop') men.forEach((m, i) => {
          const { x, z, a, hip, lean, left, right, look } = s.asks[i];
          Object.assign(m, { x, z, a, hip, lean, left, right, look });
        });
        there &&= home;
        walk(men, s.asks, dt);
        // Whoever wipes the visor has the cloth in his hand all through it, unless there is something else for him to do.
        const wipes = !home && o.plan.front === 'fine' && !o.plan.engine;
        men.forEach((m, i) => {
          const pose = poses[i];
          pose.x = m.x;
          pose.z = m.z;
          pose.a = m.a;
          pose.hip = m.hip;
          pose.lean = m.lean;
          pose.step = m.stride;
          pose.run = clamp(m.pace / RUN, 0, 1);
          pose.left = m.left;
          pose.right = m.right;
          pose.look = m.look;
          pose.dt = dt;
          pose.up = m.up;
          pose.grip = home ? undefined : s.asks[i].grip;
          pose.faces = home ? undefined : s.asks[i].faces;
          if (i === VISOR && wipes && pose.grip) pose.grip = [pose.grip[0], 0.35];
          pose.rests = m.rests;
          pose.gun = held[i] = gunOf(s, men, i, share[i][0], share[i][1]);
          pose.mood = doing === 'gone' ? faceOf(o, i) : met > WELCOME.claps ? GLAD : undefined;
          people.pose(i, pose);
        });
        /** What is carried goes where its owner has got to. */
        const from = (who: number): [Me, Me] | null => (who >= 0 && s.asks[who].holds ? [s.asks[who], men[who]] : null);
        const set = (mesh: THREE.Object3D, v: P3, who: number): number => {
          const by = from(who);
          const q = shifted(v, who < 0 ? dx : share[who][0], who < 0 ? dz : share[who][1], spot)!;
          const at = by ? along(by[0], by[1], q) : q;
          mesh.position.set(at[0], at[1], at[2]);
          return by ? by[1].a - by[0].a : 0;
        };
        /** Its face, or its nose, along `turn` and tipped over on to that. */
        const face = (mesh: THREE.Object3D, v: Prop, flip: boolean): void => {
          const a = v.turn + set(mesh, v.at, v.who) + (flip ? Math.PI : 0);
          mesh.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
        };
        s.wheels.forEach((k, w) => {
          for (const [mesh, v] of [[old[w], k.old], [fresh[w], k.fresh]] as const) {
            if (v === undefined) continue;
            mesh.visible = Boolean(v);
            if (!v) continue;
            face(mesh, v, side < 0);
            if (whose >= 0) (mesh.children[0] as THREE.Mesh).geometry = fleet.spares.letters.of(w < 2 ? 'front' : 'rear', fleet.views[whose].sets[mesh === old[w] ? 'old' : 'fresh']);
            mesh.rotation.x = -side * v.tip * (Math.PI / 2);
            // The new one goes on the way the old one came off, or its lettering would jump as it goes home.
            const spun = mesh === old[w] ? rolled + (rolls[w] = v.rolled ?? rolls[w]) / 0.33 : rolled * smooth(0.3, 1.7, home || doing === 'called' ? 0 : o.e);
            mesh.rotation.z = (HUBS[w][2] * side > 0 ? -1 : 1) * spun;
          }
          const g = guns[w];
          // Just where the hands on it have been put.
          const { at, turn, tip } = held[w * 3]!;
          g.position.fromArray(at);
          g.rotation.set(-tip, Math.atan2(-Math.cos(turn), -Math.sin(turn)), 0, 'YXZ');
          // The air line: from the boom to the butt of the gun.
          g.updateMatrix();
          const { b } = scratch;
          b.set(0, -0.26, 0.095).applyMatrix4(g.matrix);
          hoses.hang(w, [(w > 1 ? -1 : 1) * GANTRY.x, GANTRY.y, Math.sign(HUBS[w][2]) * GANTRY.z], [b.x, b.y, b.z], men[w * 3], dt, lens);
        });
        hoses.done();
        ratchets.forEach((mesh, k) => {
          const it = s.tools[k];
          // At a belt a long way off it is a pixel, and four draws: more than the board at the wall costs whoever is coming by.
          mesh.visible = Boolean(it) && (it.out > 0 || root.position.distanceTo(eye) < 40);
          if (!mesh.visible) return;
          const m = men[it.who];
          const { a, b } = scratch;
          const left = it.hand === 'left' ? 1 : -1;
          const [c, n] = [Math.cos(m.a), Math.sin(m.a)];
          // On his hip, handle up; and from there out to the pin, with its other end in his fist wherever that is.
          a.set(m.x - c * 0.02 + n * 0.19 * left, m.hip - 0.12, m.z - n * 0.02 - c * 0.19 * left);
          b.set(0, 1, 0);
          const h = m[it.hand];
          if (h && it.out > 0) {
            const [x, y, z] = it.pin;
            b.lerp(turn.set(h[0] - x - dx, h[1] - y, h[2] - z - dz), it.out).normalize();
            a.lerp(turn.set(h[0], h[1], h[2]).addScaledVector(b, -RATCHET), it.out);
          } else b.normalize();
          mesh.position.copy(a);
          mesh.quaternion.setFromUnitVectors(turn.set(0, 0, 1), b);
        });
        s.jacks.forEach((v, k) => {
          const { base, lever } = jacks[k];
          base.rotation.y = -(v.turn + set(base, v.at, v.who));
          lever.rotation.z = v.tip;
        });
        cloth.visible = wipes;
        if (wipes) {
          people.fist(VISOR, cloth.matrix);
          cloth.matrixWorldNeedsUpdate = true;
        }
        flask.position.set(s.flask.at[0] + dx, 0, s.flask.at[2] + dz);
        flask.rotation.y = -s.flask.turn;

        // The board, down in front of the driver or up in the air.
        {
          const { grip, tip, who, go } = s.board;
          const { a, b } = scratch;
          set(pole, grip, who);
          set(disc, tip, who);
          a.subVectors(disc.position, pole.position);
          // Up behind the board, which is turned about its own middle, to where that is still on it: any shorter and it hangs in the air beside its pole.
          pole.scale.set(1, a.length() - BOARD * 0.35, 1);
          pole.quaternion.setFromUnitVectors(b.set(0, 1, 0), a.normalize());
          // Turned to whoever is over the lane as much as to the driver, until it goes up.
          disc.rotation.set(0, 0.42 * s.board.faces, 0.28 * s.board.faces, 'YXZ');
          sign.offset.x = go > 0.5 && (doing === 'stop' || doing === 'gone') ? 0.5 : 0;
        }

        for (const name of ['nose', 'tail'] as const) {
          const v = s.wings[name];
          for (const [is, w] of [[v.old, true], [v.fresh, false]] as const) {
            if (is === undefined) continue;
            const its = `${name}${w ? 0 : 1}`;
            for (const id in pieces) if (id.startsWith(its)) pieces[id].visible = false;
            if (!is) continue;
            const g = piece(name, w);
            g.visible = true;
            const turned = set(g, [is[0], is[1], is[2]], w ? -1 : v.who);
            g.rotation.set(is[4], is[3] - turned, is[5]);
            // Leaning or standing by the wall it darkens the ground under it, like anything else.
            if (is[1] < 0.8) people.blot(g.position.x, 0.018, g.position.z, name === 'nose' ? 0.9 : 0.4, 0.4, 0.8 * clamp(1.4 - is[1] * 1.6, 0, 1));
          }
        }
        lid.visible = bare.visible = Boolean(s.cover);
        if (s.cover) {
          const [x, y, z, , roll, up] = s.cover;
          shell.geometry = fleet.cover.of(whose);
          lining.geometry = linings.get(shell.geometry)!.lining;
          airbox.geometry = linings.get(shell.geometry)!.box;
          shell.material = fleet.cover.paint(whose);
          lid.position.set(x + dx, y, z + dz);
          lid.rotation.set(roll, 0, up);
          const lie = tilt(s.lift);
          bare.position.set(COVER[0] - COVER[1] * lie + dx, COVER[1] + s.lift[1] + ((s.lift[0] - s.lift[1]) * (COVER[0] - HUBS[2][0])) / (HUBS[0][0] - HUBS[2][0]), dz);
          bare.rotation.z = lie;
        }
        boxes.forEach((m, k) => {
          const at = s.boxes && (k ? s.boxes.fresh : s.boxes.old);
          m.visible = Boolean(at);
          if (at) m.position.set(at[0] + dx, at[1], at[2] + dz);
        });
        hole.visible = Boolean(s.lid);
        if (s.lid) {
          hole.position.set(s.lid.at[0] + dx, s.lid.at[1], s.lid.at[2] + dz);
          hole.scale.z = s.lid.side;
          // It leans in with the side of the car.
          hole.rotation.x = -LID.lean * s.lid.side;
          flap.rotation.x = s.lid.open;
        }
        // Whatever stands on the ground, or is about to.
        for (const o of [...fresh, ...old]) {
          const low = Math.abs(o.rotation.x) > 0.8 ? 0.2 : 0.335;
          if (o.visible) people.blot(o.position.x, 0.018, o.position.z, 0.4, low < 0.3 ? 0.42 : 0.3, 0.95 * clamp(1 - (o.position.y - low) * 4, 0, 1));
        }
        for (const { base } of jacks) people.blot(base.position.x + 0.1 * Math.cos(base.rotation.y), 0.018, base.position.z, 0.5, 0.32, 0.85);
        people.blot(flask.position.x, 0.018, flask.position.z, 0.2, 0.2, 0.5);
        people.flush(root.worldToLocal(scratch.a.copy(eye)));
      }
    };
    crew.wear(first);
    group.add(root);
    return crew;
  };

  const own = build(team, true, true);
  // Built with the rest, and not when the first rival comes in. The second of them throws no shadow under the sun, only what lies under its feet.
  const guests = fleet.views.length > 1 ? [build(team), build(team, false)] : [];
  for (const g of guests) g.root.visible = false;
  return {
    group,
    update(cars, dt, eye, laps = 0) {
      for (const v of fleet.views) v.work = null;
      own.root.visible = own.root.position.distanceTo(eye) < 260;
      if (own.root.visible || own.busy > 0) own.step(cars, own.root.visible ? dt : 0.2, eye, laps);
      if (!guests.length || !(cars.some(c => c.pit) || guests.some(g => g.root.visible))) return;
      // From where we are along the lane: in front of the lens, not only of the car.
      const me = cars[player];
      const ahead = Math.cos(me.a) * (eye.x - me.x) + Math.sin(me.a) * (eye.z - me.z);
      const next = guestsFor(t, cars, own.team, fromLine(t, me.place.s) + clamp(ahead, -30, 30), guests.map(g => ({ team: g.root.visible ? g.team : null, busy: g.busy > 0 })));
      guests.forEach((g, k) => {
        const id = next[k];
        if (id && (id !== g.team || !g.root.visible)) g.wear(id);
        g.root.visible = Boolean(id) && g.root.position.distanceTo(eye) < 260;
        if (g.root.visible) g.step(cars, dt, eye);
      });
    },
    dispose: () => retire(made)
  };
}

/** A new one that is home is drawn as the crew's until it holds, and not twice. */
const onCar = (w: Scene['wings']['nose']): Scene['wings']['nose']['car'] => (w.car === 'fine' && w.fresh ? 'gone' : w.car);
const GLAD = { smile: 0.95, open: 0.2, strain: 0 };
const NOWHERE = [0, 0] as const;
/** For `set` alone: where something goes. */
const spot: P3 = [0, 0, 0];
/** How far back and on the car that comes down the lane is worth a look, metres. */
const SEEN = [-70, 14] as const;

/** What the board says to the driver, held and let go. */
export interface BoardWords { hold: string; go: string }
/** How big it is, from the middle to the edge. */
const BOARD = 0.25;

function boardFaces(words: BoardWords): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S * 2;
  c.height = S;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [[words.hold, '#c4141a'], [words.go, '#0c8a35']].forEach(([word, colour], k) => {
    g.fillStyle = '#f1efe8';
    g.fillRect(k * S, 0, S, S);
    g.fillStyle = colour;
    g.beginPath();
    g.arc((k + 0.5) * S, S / 2, S * 0.435, 0, 7);
    g.fill();
    g.fillStyle = '#f6f4ee';
    // One line to a word, each as wide as the disc has room for there.
    const lines = word.split(' ');
    lines.forEach((line, j) => {
      const y = (j - (lines.length - 1) / 2) * 0.27;
      const tall = lines.length > 1 ? 118 : 132;
      g.font = `900 ${tall}px "Arial Black", "Helvetica Neue", Impact, sans-serif`;
      g.save();
      g.translate((k + 0.5) * S, S * (0.5 + y));
      const wide = 2 * Math.sqrt(0.385 ** 2 - (Math.abs(y) + 0.06) ** 2) * S;
      g.scale(Math.min(1, wide / g.measureText(line).width), 1.12);
      g.fillText(line, 0, 6);
      g.restore();
    });
  });
  const t = painted(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Four air lines in one shape, each a slack curve from a pulley overhead to whatever is on the end of it. */
function createHoses(): { shape: THREE.BufferGeometry; hang(k: number, a: P3, b: P3, who: { x: number; z: number }, dt: number, eye: { x: number; y: number; z: number }): void; done(): void; dispose(): void } {
  const [LINES, ALONG, ROUND, THICK] = [4, 18, 6, 0.0135];
  const each = (ALONG + 1) * ROUND;
  const pos = new Float32Array(LINES * each * 3);
  const nor = new Float32Array(LINES * each * 3);
  const col = new Float32Array(LINES * each * 3);
  const index: number[] = [];
  for (let k = 0; k < LINES; k++) for (let i = 0; i <= ALONG; i++) for (let j = 0; j < ROUND; j++) {
    const v = k * each + i * ROUND + j;
    // The lane's are between us and the car in half of the pictures, and are dark, or they are the first thing seen in them.
    col.set(k % 2 ? [0.5, 0.04, 0.03] : [0.02, 0.03, 0.06], v * 3);
    if (i < ALONG) {
      const w = k * each + i * ROUND + ((j + 1) % ROUND);
      index.push(v, v + ROUND, w, w, v + ROUND, w + ROUND);
    }
  }
  const shape = new THREE.BufferGeometry();
  const attribute = (a: Float32Array): THREE.BufferAttribute => new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage);
  shape.setAttribute('position', attribute(pos));
  shape.setAttribute('normal', attribute(nor));
  shape.setAttribute('color', new THREE.BufferAttribute(col, 3));
  shape.setIndex(index);
  const trails = Array.from({ length: LINES }, () => ({ on: false, at: [0, 0], go: [0, 0], round: [0, 0] }));
  const [p, q, dir, x, y] = Array.from({ length: 5 }, () => new THREE.Vector3());
  // Written afresh for each line and gone with it: this is done some three hundred times a frame.
  const aside = [0, 0];
  const lag = [0, 0];
  const turns = Array.from({ length: ROUND }, (_, j) => [Math.cos((j / ROUND) * Math.PI * 2), Math.sin((j / ROUND) * Math.PI * 2)]);
  return {
    shape,
    hang(k, a, b, who, dt, eye) {
      // The slack of it is always a little behind the gun, and goes on past when that stops.
      const v = trails[k];
      const step = Math.min(dt, 0.05);
      for (let n = 0; n < 2; n++) {
        const to = b[n * 2];
        if (!v.on || Math.abs(to - v.at[n]) > 1.5) {
          v.at[n] = to;
          v.go[n] = 0;
        }
        v.go[n] += ((to - v.at[n]) * 90 - v.go[n] * 9) * step;
        v.at[n] += v.go[n] * step;
      }
      // Round whoever has the gun and not through him: the whole loop is bent aside, by as much as it would come too near.
      const [ex, ez] = [b[0] - a[0], b[2] - a[2]];
      const t = Math.max(0, Math.min(0.85, ((who.x - a[0]) * ex + (who.z - a[2]) * ez) / Math.max(1e-6, ex * ex + ez * ez)));
      const [ox, oz] = [a[0] + ex * t - who.x, a[2] + ez * t - who.z];
      const d = Math.max(1e-3, Math.hypot(ox, oz));
      const much = Math.max(0, 0.36 - d) / d;
      const ease = v.on ? 1 - Math.exp(-step * 10) : 1;
      // With somebody at the car it lies behind his back, out of his way and out of ours.
      const out = Math.sign(a[2]);
      const behind = smooth(3, 2.3, Math.abs(who.z)) * Math.min(0.62, Math.max(0, who.z * out + 0.36 - a[2] * out));
      v.round[0] += (ox * much * (behind ? 0.4 : 1) - v.round[0]) * ease;
      v.round[1] += ((behind ? behind * out : oz * much) - v.round[1]) * ease;
      v.on = true;
      // And past his legs, which are under the gun: out to the side of them the pulley is on.
      const [gx, gz] = [b[0] - who.x, b[2] - who.z];
      const reach = Math.max(0.2, Math.hypot(gx, gz));
      const hand = gx * (a[2] - who.z) - gz * (a[0] - who.x) > 0 ? 0.45 : -0.45;
      aside[0] = (-gz / reach) * hand;
      aside[1] = (gx / reach) * hand;
      for (let n = 0; n < 2; n++) lag[n] = Math.max(-0.3, Math.min(0.3, v.at[n] - b[n * 2]));
      // Straight down out of the pulley, and up into the butt of the gun from below: a loop that is longer than it needs to be.
      const long = Math.hypot(a[0] - b[0], a[2] - b[2]);
      const at = (f: number, out: THREE.Vector3): THREE.Vector3 => {
        const g = 1 - f;
        const w0 = g * g * g;
        const w1 = 3 * g * g * f;
        const w2 = 3 * g * f * f;
        const w3 = f * f * f;
        const low = Math.max(0.05, b[1] - 0.5);
        out.set(
          (w0 + w1) * a[0] + (w2 + w3) * b[0],
          w0 * a[1] + w1 * (a[1] - 1.1 - long * 0.2) + w2 * low + w3 * b[1],
          (w0 + w1) * a[2] + (w2 + w3) * b[2]
        );
        const bend = (w1 + w2) * 1.33;
        out.x += aside[0] * w2;
        out.z += aside[1] * w2;
        out.x += lag[0] * w2 * 1.6 + v.round[0] * bend;
        out.z += lag[1] * w2 * 1.6 + v.round[1] * bend;
        return out;
      };
      for (let i = 0; i <= ALONG; i++) {
        // Closest together where it bends most, at the gun.
        const f = 1 - (1 - i / ALONG) ** 1.6;
        at(f, p);
        dir.subVectors(at(Math.min(1, f + 0.02), q), at(Math.max(0, f - 0.02), y)).normalize();
        x.set(1, 0, 0).addScaledVector(dir, -dir.x).normalize();
        y.crossVectors(dir, x);
        // Close to the lens it would be a rope across the picture.
        const thick = THICK * Math.min(1, Math.max(0.3, Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) / 6));
        for (let j = 0; j < ROUND; j++) {
          const v = (k * each + i * ROUND + j) * 3;
          const c = turns[j][0];
          const d = turns[j][1];
          const nx = x.x * c + y.x * d;
          const ny = x.y * c + y.y * d;
          const nz = x.z * c + y.z * d;
          nor[v] = nx;
          nor[v + 1] = ny;
          nor[v + 2] = nz;
          pos[v] = p.x + nx * thick;
          pos[v + 1] = p.y + ny * thick;
          pos[v + 2] = p.z + nz * thick;
        }
      }
    },
    done() {
      shape.attributes.position.needsUpdate = shape.attributes.normal.needsUpdate = true;
    },
    dispose: () => shape.dispose()
  };
}
