/**
 * The ceremony: three steps across the start straight, the first three on them
 * with their cups, the player's car parked in front and their teams at the foot
 * of it, under paper in the winner's colours. Everything stands in the podium's
 * own metres: x to the right of whoever is looking, z towards them.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAR, calmPicture, picture } from './feastfilms';
import { createTroupe, type Figure, type P3 } from './figure';
import type { Lacquer } from './finish';
import { SPONSOR } from './livery';
import { gloves } from './cars';
import { driverLook, helmeted, lookOf } from './looks';
import { createShower } from './shower';
import { buildStage, DRESSINGS } from './staging';
import { celebrates, createCeremony, CUPS, DEEP, PLAIN, roundOf, STEPS, stirOf, type Cue, type Story, type View } from '../ceremony';
import { cheers, createFans, homesOf, HOSTS } from '../fans';
import { pitSide } from '../pits';
import type { Racer } from '../race';
import { TEAM_IDS, TEAMS, type Driver, type TeamId } from '../teams';
import { DS, groundY, sampleAt, type Track } from '../track';
import { clamp } from '../../engine/math';

/** How far past the line it stands: clear of the gantry, with a straight behind it either way. */
const AT = 46;
const FANS = 14;
/** Where the middle of a helmet is on the figure as it was modelled. */
const LID: P3 = [0, 1.665, 0.015];
/** The winner with his feet apart, the second on one leg, the third leaning back. */
const STANDS = [1, 0, 3] as const;

const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
/** The same every time, so that nobody trembles. */
const hash = (n: number): number => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

export interface Podium {
  group: THREE.Group;
  /** What is to be heard and when, and how long the scene has been on. */
  readonly cues: readonly Cue[];
  readonly time: number;
  /** The field as it is by now, with the player's car parked here. */
  readonly cars: Racer[];
  update(dt: number, eye: THREE.Vector3): void;
  /** How much of a feast it is just now for those in the stands, 0 to 1. */
  stir(): number;
  /** Whether the camera is somewhere else altogether since the last picture. */
  view(camera: THREE.PerspectiveCamera, calm?: boolean): boolean;
  /** Gives back what it borrowed, once it is over. */
  strike?(): void;
  dispose(): void;
}

/** A driver's own helmet as it is in the car, on the card already: the painted shell, and the rim, seal, fittings and balaclava that make it a helmet and not a ball. */
export interface Helmet { shape: THREE.BufferGeometry; paint: THREE.Material; trim?: THREE.Mesh }
/** The one a car's driver is wearing, known by its lacquer, since the player's goes by another name, and the rest of what is on his head. It stays the car's: whoever borrows it throws none of it away. */
export function helmetIn(car: THREE.Object3D): Helmet | null {
  let it: Helmet | null = null;
  car.traverse(o => void (!it && o instanceof THREE.Mesh && ((o.material as THREE.Material).userData.coat as Lacquer | undefined)?.of === 'lid'
    && (it = { shape: o.geometry, paint: o.material as THREE.Material, trim: o.parent?.name === 'head' ? o.parent.children.find((q): q is THREE.Mesh => q !== o && q instanceof THREE.Mesh) : undefined })));
  return it;
}
/** The middle of it on the car, where it is on the figure as modelled, and how much larger: a driver sits there with the chin drawn in. */
const [IN_CAR, ON_FOOT, LARGER] = [[-0.0985, 0.7435, 0], [0, 1.66, 0.045], 1.09] as const;
/** That helmet on somebody's shoulders, closed as it is in the car. `follow` is for every picture, with where the skull has got to; `mirrored` for a scene that is, or its lettering runs backwards. */
export function wornOn(it: Helmet, mirrored = false): { mesh: THREE.Mesh; follow(skull: THREE.Matrix4): void } {
  const put = (shape: THREE.BufferGeometry, paint: THREE.Material | THREE.Material[], name: string): THREE.Mesh => {
    const o = new THREE.Mesh(shape, paint);
    o.name = name;
    o.castShadow = o.receiveShadow = true;
    o.matrixAutoUpdate = false;
    o.frustumCulled = false;
    return o;
  };
  const mesh = put(it.shape, it.paint, 'worn');
  // Modelled about the same head, so it goes wherever the shell goes.
  if (it.trim) mesh.add(put(it.trim.geometry, it.trim.material, 'worn-trim'));
  // Its face is along x there and along z here.
  const sits = new THREE.Matrix4().makeTranslation(...ON_FOOT).multiply(new THREE.Matrix4().makeScale(mirrored ? -LARGER : LARGER, LARGER, LARGER))
    .multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(-IN_CAR[0], -IN_CAR[1], -IN_CAR[2]));
  return { mesh, follow: skull => void mesh.matrix.multiplyMatrices(skull, sits) };
}

/** A scene that is built a piece at a time: after each it says what it has made so far, which is for whoever gives up on it to throw away. */
export type InParts<T> = Generator<{ dispose(): void }[], T>;
/** All of it at once, for whoever needs it now. */
export function atOnce<T>(work: InParts<T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

export const createPodium = (...as: Parameters<typeof podiumInParts>): Podium => atOnce(podiumInParts(...as));
/** `top` is the first three, as places in `field`. `title` goes on the wall behind them, and `helmet` on the player's head. What they do is drawn from `seed` and from `told`, which is what there is to say of the race. */
export function* podiumInParts(t: Track, figure: Figure, sun: THREE.Vector3, field: Racer[], mine: number, top: number[], title: string, seed = 1, told: Partial<Story> = {}, helmet: Helmet | null = null): InParts<Podium> {
  const looks = top.slice(0, 3).map(k => {
    const { driver } = field[k].entry;
    if (k !== mine) return driverLook(driver);
    const { r, g, b } = gloves(driver.helmet);
    return helmeted(driver, [r, g, b], Boolean(helmet));
  });
  const story: Story = { ...PLAIN, mine: top.indexOf(mine), wet: Boolean(t.def.wet), tall: [0, 1, 2].map(n => looks[n]?.high ?? 1) as [number, number, number], ...told };
  const plan = createCeremony(seed, story);
  const lite = figure.most < 12;
  const dress = DRESSINGS[t.id];
  const group = new THREE.Group();
  group.name = 'podium';
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => {
    made.push(o);
    return o;
  };
  const i0 = Math.round(AT / DS);
  // Faces whichever way along the road has the sun on their faces, unless this place has a better reason.
  const way = dress.way ?? (t.tx[i0] * sun.x + t.tz[i0] * sun.z > 0 ? 1 : -1);
  const face = Math.atan2(t.tz[i0] * way, t.tx[i0] * way);
  group.position.set(t.x[i0], groundY(t, AT, 0), t.z[i0]);
  group.rotation.y = Math.PI / 2 - face;
  group.updateMatrixWorld();
  /** The road under a place here, in the podium's own height. */
  const floor = (x: number, z: number): number => groundY(t, AT + way * z, -way * x) - group.position.y;

  const s = AT + way * CAR.z;
  const p = group.localToWorld(new THREE.Vector3(CAR.x, 0, CAR.z));
  const park = (): Racer[] => field.map((c, k) => (k === mine ? parked(c, p.x, groundY(t, s, -way * CAR.x), p.z, face + Math.PI / 2, s, -way * CAR.x) : c));

  const team = (k: number): TeamId => field[top[k] ?? top[0]].entry.team;
  const solid = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => {
    const o = new THREE.Mesh(keep(g), m);
    o.castShadow = o.receiveShadow = true;
    group.add(o);
    return o;
  };

  yield made;
  // ---- the steps ------------------------------------------------------------
  const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const built = buildStage(dress, lite, floor);
  solid(built.solid, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 })));
  const red = keep(new THREE.MeshStandardMaterial({ color: dress.carpet, roughness: 0.92 }));
  const rug = new THREE.PlaneGeometry(6.4, 1.15, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, DEEP / 2 + 0.55);
  const rp = rug.getAttribute('position');
  for (let k = 0; k < rp.count; k++) rp.setY(k, floor(rp.getX(k), rp.getZ(k)) + 0.02);
  solid(rug, red).castShadow = false;

  const print = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d')!);
    const tex = keep(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  };
  const FONT = '"Arial Black", "Helvetica Neue", Impact, sans-serif';
  const fit = (c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, room: number): void => {
    c.save();
    c.font = `italic 900 ${size}px ${FONT}`;
    // A long name comes down in size before it is squeezed.
    const tight = room / c.measureText(s).width / 0.78;
    if (tight < 1) c.font = `italic 900 ${size * tight}px ${FONT}`;
    c.translate(x, y);
    c.scale(Math.min(1.05, room / c.measureText(s).width), 1);
    c.fillText(s, 0, 0);
    c.restore();
  };
  yield made;
  const figures = print(768, 256, c => {
    c.fillStyle = '#efece2';
    c.fillRect(0, 0, 768, 256);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    ['#c99a1c', '#8d949c', '#a8683a'].forEach((ink, k) => {
      c.fillStyle = ink;
      fit(c, String(k + 1), 128 + k * 256, 136, 230, 220);
    });
  });
  yield made;
  const numbers = STEPS.map((s, k) => {
    const h = Math.min(0.62, s.h - 0.06);
    const g = new THREE.PlaneGeometry(h, h).translate(s.x, s.h - 0.03 - h / 2, DEEP / 2 + 0.006);
    const uv = g.getAttribute('uv');
    for (let q = 0; q < 4; q++) uv.setX(q, (uv.getX(q) + k) / 3);
    return g;
  });
  solid(mergeGeometries(numbers)!, keep(new THREE.MeshStandardMaterial({ map: figures, roughness: 0.55 }))).castShadow = false;

  // ---- the wall behind them, no higher than their chests -------------------------
  const winner = TEAMS[team(0)];
  const names = Object.values(SPONSOR).map(p => p[0]).filter((n, k, all) => all.indexOf(n) === k);
  yield made;
  const board = print(1536, 400, c => {
    c.fillStyle = dress.wall;
    c.fillRect(0, 0, 1536, 400);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const half of [0, 1]) {
      c.fillStyle = dress.stripe;
      c.fillRect(half * 768, 116, 768, 8);
      c.fillStyle = dress.ink;
      fit(c, half ? title.toUpperCase() : 'GRAND PRIX', half * 768 + 384, 62, 84, 640);
      // The backers, over and over, as behind any podium.
      for (let row = 0; row < 3; row++) for (let q = 0; q < 3; q++) fit(c, names[(row * 3 + q + half * 4) % names.length], half * 768 + 134 + q * 250 + (row % 2) * 24 - 12, 170 + row * 82, 40, 205);
    }
  });
  const wall = keep(new THREE.MeshStandardMaterial({ map: board, roughness: 0.7 }));
  solid(built.walls, wall).castShadow = false;
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.5, metalness: 0.5 }));

  yield made;
  // ---- cups and a wreath --------------------------------------------------------
  const P = (list: number[][]): THREE.Vector2[] => list.map(([x, y]) => new THREE.Vector2(x, y));
  const cup = (h: number): THREE.BufferGeometry => {
    // Three ways to turn one, all with the same rim, the same foot and a band for the words: a deep bowl, a bell on a long stem, and an urn.
    const foot = [[[0.34, 0], [0.34, 0.07], [0.27, 0.1], [0.1, 0.16], [0.07, 0.26], [0.1, 0.36], [0.24, 0.44]], [[0.31, 0], [0.31, 0.05], [0.13, 0.09], [0.06, 0.2], [0.09, 0.28], [0.06, 0.4], [0.2, 0.49]], [[0.3, 0], [0.32, 0.1], [0.22, 0.13], [0.11, 0.17], [0.12, 0.22], [0.2, 0.27], [0.31, 0.4]]][Math.abs(Math.floor(seed / 7)) % 3];
    const bowl = new THREE.LatheGeometry(P([[0, 0], ...foot, [0.33, 0.6], [0.36, 0.86], [0.41, 1], [0.38, 1], [0.32, 0.84], [0.2, 0.52], [0, 0.5]].map(([x, y]) => [x * h, y * h])), lite ? 20 : 32);
    const ears = [-1, 1].map(s => new THREE.TorusGeometry(0.17 * h, 0.026 * h, 8, 18, Math.PI * 1.25).rotateZ(s > 0 ? -Math.PI * 0.6 : Math.PI * 0.35).translate(s * 0.37 * h, 0.7 * h, 0));
    for (const e of ears) (e.getAttribute('uv').array as Float32Array).fill(0);
    return mergeGeometries([bowl, ...ears])!;
  };
  /** Polished: a light tent of its own to shine with, drawn as a photographer lights a cup, and a line of names round the bowl. */
  const engraved = print(1024, 128 * 3, c => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 1024, 384);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let n = 0; n < 3; n++) {
      const y = n * 128;
      c.fillStyle = '#111';
      for (const q of [6, 116]) c.fillRect(0, y + q, 1024, 6);
      fit(c, title.toUpperCase(), 400, y + 66, 74, 600);
      fit(c, String(n + 1), 870, y + 68, 92, 80);
      // Two sprays of leaves round the number.
      for (const side of [-1, 1]) for (let k = 0; k < 7; k++) {
        const a = side * (0.5 + k * 0.36);
        c.beginPath();
        c.ellipse(870 + Math.sin(a) * 74, y + 64 + Math.cos(a) * 44, 15, 6, side * (0.9 - k * 0.42), 0, 7);
        c.fill();
      }
    }
  });
  const metal = (hex: number, n: number, roughness: number): THREE.Material => {
    const m = keep(new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.9 }));
    m.name = 'cup';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { engraved: { value: engraved }, place: { value: n } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\ncentroid varying vec2 vBand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBand = uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\ncentroid varying vec2 vBand; uniform sampler2D engraved; uniform float place;').replace('#include <emissivemap_fragment>', /* glsl */ `
        vec3 back_ = (vec4(reflect(-normalize(vViewPosition), normal), 0.0) * viewMatrix).xyz;
        float strip = smoothstep(0.12, 0.2, abs(back_.x)) * (1.0 - smoothstep(0.42, 0.55, abs(back_.x))) * smoothstep(-0.2, 0.1, back_.y);
        float tent = 0.02 + 0.16 * smoothstep(0.3, 0.8, back_.y) + 0.75 * strip + 0.05 * (1.0 - smoothstep(-0.75, -0.25, back_.y));
        // The dark of the crowd and the wall round it is what makes it look like metal.
        diffuseColor.rgb *= 0.32 + 0.68 * smoothstep(-0.05, 0.35, abs(back_.y - 0.12));
        // The place, a wreath and which of the three it was, twice round the bowl, and between two lines: too far off to be read they are a shade and nothing else.
        vec2 at_ = vec2(vBand.x * 2.0 + 0.25, (vBand.y - 0.578) / 0.058);
        float cut_ = step(0.0, at_.y) * step(at_.y, 1.0) * (1.0 - texture2D(engraved, vec2(fract(at_.x), 1.0 - (place + 1.0 - at_.y) / 3.0), -0.5).r) * (1.0 - smoothstep(0.004, 0.012, fwidth(vBand.x * 2.0)) * 0.6);
        diffuseColor.rgb *= 1.0 - 0.72 * cut_;
        totalEmissiveRadiance += diffuseColor.rgb * tent * (1.0 - 0.6 * cut_);`);
    };
    return m;
  };
  yield made;
  const cups = [solid(cup(CUPS[0].tall), metal(0xffc64a, 0, 0.13)), solid(cup(CUPS[1].tall), metal(0xe8ecf2, 1, 0.17)), solid(cup(CUPS[2].tall), metal(0xb07a3c, 2, 0.2))];
  yield made;
  const wreath = solid(laurel([winner.base, winner.second]), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })));
  // On the winner's shoulders, whatever those do.
  wreath.matrixAutoUpdate = false;
  wreath.frustumCulled = false;

  yield made;
  // ---- a bottle each: green glass, gold foil down the neck and a pale label
  const glass = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22 }));
  const shape = (): THREE.BufferGeometry => {
    const g = new THREE.LatheGeometry(P([[0, 0], [0.05, 0], [0.052, 0.012], [0.052, 0.07], [0.0525, 0.071], [0.0525, 0.165], [0.052, 0.166], [0.052, 0.21], [0.044, 0.25], [0.024, 0.29], [0.0195, 0.31], [0.0165, 0.4], [0.02, 0.402], [0.02, 0.418], [0.0155, 0.42], [0.0155, 0.43], [0, 0.43]]), 16);
    const y = g.getAttribute('position');
    const ink = new Float32Array(y.count * 3);
    for (let k = 0; k < y.count; k++) ink.set(y.getY(k) > 0.27 ? [0.62, 0.42, 0.1] : y.getY(k) > 0.0705 && y.getY(k) < 0.1655 ? [0.72, 0.68, 0.56] : [0.012, 0.05, 0.022], k * 3);
    g.setAttribute('color', new THREE.BufferAttribute(ink, 3));
    return g;
  };
  const bottles = STEPS.map(() => solid(shape(), glass));

  yield made;
  // ---- the people -----------------------------------------------------------------
  const folk = keep(createTroupe(figure, 3 + FANS + HOSTS, true, false, true));
  yield made;
  group.add(folk.mesh);
  const wear = (n: number, id: TeamId, driver?: Driver): void => {
    const paint = TEAMS[id];
    const suit = new THREE.Color(paint.base);
    const sum = suit.r + suit.g + suit.b;
    if (sum > 2.2) suit.setRGB(0.62, 0.62, 0.6);
    if (sum < 0.16) suit.addScalar(0.05);
    const second = new THREE.Color(paint.second === paint.base ? paint.accent : paint.second);
    if (second.r + second.g + second.b > 2.2) second.setRGB(0.62, 0.62, 0.6);
    const look = driver ? { ...looks[n]!, stands: STANDS[n] } : { ...lookOf(id, n, n % 3 ? 'crew' : 'staff'), helmet: false };
    folk.wear(n, suit, second, second, TEAM_IDS.indexOf(id), look, false, driver ? 0.42 : 0.2);
  };
  yield made;
  top.slice(0, 3).forEach((k, n) => wear(n, field[k].entry.team, field[k].entry.driver));
  const worn = helmet && story.mine >= 0 ? wornOn(helmet) : null;
  if (worn) group.add(worn.mesh);
  yield made;
  const glad = createFans(plan, FANS, seed);
  const homes = homesOf(glad);
  const fans = homes.map(({ x, z }, n) => {
    wear(3 + n, team(glad[n].own));
    return { x, z, y: floor(x, z), a: Math.atan2(-0.4 - z, -x * 0.9) };
  });
  yield made;
  // Whoever hands the cups up, in the blazer of the club.
  for (let n = 0; n < HOSTS; n++) {
    const k = 3 + FANS + n;
    const navy = new THREE.Color(0x141c33);
    folk.wear(k, navy, navy, navy, -1, { ...lookOf(null, n * 4 + (Math.abs(seed) % 3), 'marshal'), helmet: false, cap: false, ears: 0, coat: true, open: 0.5, worn: 0, slacks: [0.16, 0.155, 0.15], shoes: [0.03, 0.02, 0.015], gloves: undefined, pads: false }, false, 0.2);
  }
  yield made;
  // The small cameras of those who film it.
  const film = solid(mergeGeometries([box(0.075, 0.1, 0.17, 0, 0, 0), new THREE.CylinderGeometry(0.034, 0.03, 0.06, 12).rotateX(Math.PI / 2).translate(0, 0.012, 0.11), box(0.05, 0.05, 0.06, -0.055, 0.03, -0.05)].map(g => (g.index ? g.toNonIndexed() : g)))!, dark);
  const films = [film, ...Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(film.geometry, dark);
    group.add(m);
    return m;
  })];

  yield made;
  // ---- what lies where the winner stood in the foam: it spreads, and darkens the carpet
  const pool = print(128, 128, c => {
    for (let k = 0; k < 26; k++) {
      const [a, d, r] = [hash(k) * 7, hash(k + 40) * 34, 9 + 17 * hash(k + 80)];
      const g = c.createRadialGradient(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r * 0.55, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r);
      g.addColorStop(0, 'rgba(8,6,6,.5)');
      g.addColorStop(1, 'rgba(8,6,6,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    }
  });
  const wetGround = keep(new THREE.MeshStandardMaterial({ map: pool, transparent: true, depthWrite: false, roughness: 0.42, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const puddle = solid(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), wetGround);
  puddle.castShadow = false;
  puddle.position.set(0, STEPS[0].h + 0.032, 0.05);

  yield made;
  // ---- paper, and what comes out of the bottles
  const shower = keep(createShower({
    bursts: plan.bursts, wet: story.wet, lite, gold: story.title, road: new THREE.Vector3(floor(0, 2), (floor(1, 2) - floor(-1, 2)) / 2, (floor(0, 4) - floor(0, 0)) / 4),
    inks: story.title ? ['#f3c21b', '#d99a12', '#ffe38a', winner.base] : [...[winner.base, winner.second, winner.accent].filter(q => new THREE.Color(q).getHSL({ h: 0, s: 0, l: 0 }).l > 0.12), '#f3c21b', '#f1efe8']
  }));
  group.add(shower.group);
  yield made;
  const [soaked, foamed] = [[0, 0, 0], [0, 0, 0]];
  const counted = [0, 0, 0];
  const heads: (P3 | null)[] = [null, null, null];
  const stands: -1 | 1 = pitSide(t) * way > 0 ? 1 : -1;
  const UP = new THREE.Vector3(0, 1, 0);
  const ahead = new THREE.Vector3();

  let time = 0;
  let was = -1;
  let shot: View | '' = '';
  const eyeHere = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const moved = new THREE.Matrix4();
  return {
    group,
    cues: plan.cues,
    get time() {
      return time;
    },
    get cars() {
      return park();
    },
    update(dt, eye) {
      time += dt;
      shower.update(time);
      for (let n = 0; n < 3; n++) {
        if (top[n] === undefined) {
          folk.pose(n, { x: 0, y: -50, z: 0, a: 0, hip: 0.93, lean: 0, step: 0, run: 0, left: null, right: null });
          cups[n].visible = bottles[n].visible = false;
          continue;
        }
        const { pose, cup: c, bottle: b } = celebrates(plan, n, time);
        pose.dt = dt;
        folk.pose(n, pose);
        cups[n].position.set(...c.at);
        cups[n].rotation.set(0, c.turn, c.tilt, 'YXZ');
        bottles[n].position.set(...b.at);
        bottles[n].quaternion.setFromUnitVectors(UP, ahead.set(...b.way));
        shower.foam(n, b, dt, time, heads);
        folk.skull(n, moved);
        spot.set(...LID).applyMatrix4(moved);
        heads[n] = [spot.x, spot.y, spot.z];
        if (worn && n === story.mine) worn.follow(moved);
        // ---- how wet he is by now, and what still lies on him
        const more = shower.hits[n] - counted[n];
        counted[n] = shower.hits[n];
        soaked[n] += (1 - soaked[n]) * (1 - Math.exp(-more / 90));
        foamed[n] += (1 - foamed[n]) * (1 - Math.exp(-more / 110));
        foamed[n] *= Math.exp(-dt / 9);
        folk.drench(n, soaked[n], foamed[n], 0.75);
      }
      const wide = 0.7 + 1.15 * soaked[0];
      puddle.visible = soaked[0] > 0.02;
      puddle.scale.set(wide, 1, Math.min(1.4, wide));
      wetGround.opacity = 0.8 * Math.min(1, soaked[0] * 1.6);
      folk.chest(0, wreath.matrix);
      let shot = 0;
      for (let n = 0; n < FANS + HOSTS; n++) {
        const pose = cheers(plan, glad, fans, n, time, floor);
        pose.dt = dt;
        folk.pose(3 + n, pose);
        if (!pose.films || shot >= films.length) continue;
        // In the hand that is at his eye.
        const m = films[shot++];
        m.position.set(...(pose.right as P3)).y += 0.045;
        m.position.addScaledVector(ahead.set(Math.cos(pose.a), 0, Math.sin(pose.a)), 0.02);
        m.rotation.set(-0.22, Math.PI / 2 - pose.a, 0, 'YXZ');
      }
      films.forEach((m, k) => (m.visible = k < shot));
      folk.flush(group.worldToLocal(eyeHere.copy(eye)));
    },
    stir: () => stirOf(plan, time),
    view(camera, calm) {
      const p = (calm ? calmPicture : picture)(plan, roundOf(plan, time), time, camera.aspect, stands);
      // The same picture asked for a second time is a cut as well, if another was meant to come between.
      const cut = p.what !== shot || p.since !== was;
      [shot, was] = [p.what, p.since];
      camera.up.set(0, 1, 0);
      camera.position.copy(group.localToWorld(spot.set(...p.from)));
      camera.lookAt(group.localToWorld(goal.set(...p.to)));
      camera.fov = p.fov;
      camera.near = 0.3;
      camera.updateProjectionMatrix();
      return cut;
    },
    dispose() {
      for (const o of made) o.dispose();
    }
  };
}

/**
 * Where the stem of the winner's wreath lies on the figure as modelled, from the nape to the knot, on the left: behind the collar, over the shoulder close
 * to the neck and down the chest to above the belt, a finger's breadth off the cloth all the way. Drawn freely it hung a hand in front of the chest.
 */
export const STEM = new THREE.CatmullRomCurve3(([
  [-0.02, 1.512, -0.077], [0.03, 1.514, -0.076], [0.072, 1.522, -0.058], [0.104, 1.54, -0.02], [0.118, 1.53, 0.03], [0.124, 1.492, 0.076], [0.128, 1.42, 0.113], [0.127, 1.33, 0.136], [0.112, 1.24, 0.153], [0.07, 1.16, 0.174], [0, 1.122, 0.19]
] as P3[]).map(p => new THREE.Vector3(...p)));

/** That wreath: pointed leaves, four triangles to each, in two greens, tied with a ribbon in the winner's colours. */
function laurel(ribbon: string[]): THREE.BufferGeometry {
  const [place, ink] = [[] as number[], [] as number[]];
  const greens = ['#2c6a26', '#5f8a35', '#1f5122', '#3f7a2c'].map(c => new THREE.Color(c));
  const put = (c: THREE.Color, ...at: THREE.Vector3[]): void => at.forEach(p => {
    place.push(p.x, p.y, p.z);
    ink.push(c.r, c.g, c.b);
  });
  const LEAVES = 168;
  for (let k = 0; k < LEAVES; k++) {
    // Both halves grow from the back of the neck down to the ribbon, the leaves in threes: one out, one in, one along the stem.
    const side = k % 2 ? 1 : -1;
    const f = (k >> 1) / (LEAVES / 2);
    const at = 0.04 + f * 0.95;
    const [root, along] = [STEM.getPointAt(at), STEM.getTangentAt(at)];
    // Away from the body, which is up on the shoulders and forwards on the chest.
    const out = new THREE.Vector3(root.x * 0.5, root.y - Math.min(1.38, root.y), root.z - 0.03);
    out.addScaledVector(along, -out.dot(along)).normalize();
    for (const o of [root, along, out]) o.x *= side;
    // Round the neck there is a collar on the one side and a helmet over it: smaller leaves, and flatter.
    const free = smooth(0.2, 0.5, at);
    const across = new THREE.Vector3().crossVectors(along, out).normalize();
    const lean = ([0.62, -0.62, 0.08][(k >> 1) % 3] + 0.3 * (hash(k) - 0.5)) * (0.7 + 0.3 * free);
    const long = (0.075 + 0.022 * hash(k + 50)) * (0.75 + 0.25 * free);
    const way = along.clone().multiplyScalar(Math.cos(lean)).addScaledVector(across, Math.sin(lean)).addScaledVector(out, (0.24 + 0.3 * hash(k + 90)) * (0.5 + 0.5 * free)).normalize();
    const wide = new THREE.Vector3().crossVectors(way, out).normalize().multiplyScalar(long * 0.2);
    const up = new THREE.Vector3().crossVectors(wide, way).normalize().multiplyScalar(Math.sign(new THREE.Vector3().crossVectors(wide, way).dot(out)) || 1);
    const [foot, tip] = [root.clone().addScaledVector(out, 0.012), root.clone().addScaledVector(out, 0.008).addScaledVector(way, long)];
    const rib = foot.clone().lerp(tip, 0.45);
    // Folded along its rib, so that its halves catch the light one after the other.
    const [l, r] = [rib.clone().add(wide), rib.clone().sub(wide)].map(p => p.addScaledVector(up, 0.007));
    const c = greens[(k * 7 + (k >> 2)) % 4];
    const dark = c.clone().multiplyScalar(0.72);
    put(c, foot, l, rib, rib, l, tip);
    put(dark, foot, rib, r, rib, tip, r);
  }
  const knot = STEM.getPointAt(1).add(new THREE.Vector3(0, 0, 0.03));
  for (const s of [-1, 1]) {
    const c = new THREE.Color(ribbon[s < 0 ? 0 : 1]);
    const at = (x: number, y: number, z = 0): THREE.Vector3 => knot.clone().add(new THREE.Vector3(x * s, y, z));
    // A loop of the bow, and an end that hangs with a notch in it.
    put(c, at(0, 0, 0.012), at(0.075, 0.032, 0.02), at(0.07, -0.026, 0.012));
    put(c, at(0, 0, 0.01), at(0.07, -0.17, 0.004), at(0.022, -0.16, 0.006), at(0, 0, 0.01), at(0.03, 0, 0.01), at(0.07, -0.17, 0.004));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3));
  g.computeVertexNormals();
  return g;
}

/** Where a car stands at its own crew's feet, for being looked at. */
export function atBox(t: Track, c: Racer, u: number, d: number): Racer {
  const s = (u + t.length) % t.length;
  const tx = sampleAt(t, t.tx, s);
  const tz = sampleAt(t, t.tz, s);
  return parked(c, sampleAt(t, t.x, s) - tz * d, groundY(t, s, d), sampleAt(t, t.z, s) + tx * d, Math.atan2(tz, tx), s, d);
}

const parked = (c: Racer, x: number, y: number, z: number, a: number, s: number, d: number): Racer => ({
  ...c, x, y, z, a, place: { i: Math.floor(s / DS), s, d },
  vx: 0, vy: 0, r: 0, ax: 0, ay: 0, steer: 0, wheel: 0, lock: 0, spin: 0, slide: 0, scrub: 0, throttle: 0, brake: 0, boosting: false, surface: 'road', pit: null
});
