/**
 * The ceremony: three steps across the start straight, the first three on them
 * with their cups, the player's car parked in front and their teams at the foot
 * of it, under paper in the winner's colours. Everything stands in the podium's
 * own metres: x to the right of whoever is looking, z towards them.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createTroupe, type Figure, type P3 } from './figure';
import type { Lacquer } from './finish';
import { VISOR, wrapHelmet } from './helmets';
import { SPONSOR } from './livery';
import { driverLook, lookOf, type Look } from './looks';
import { BOTTLE, celebrates, cheers, createCeremony, createFans, CUPS, LIFT, roundOf, shotAt, STEPS, stirOf, type Winner } from '../ceremony';
import type { Racer } from '../race';
import { TEAM_IDS, TEAMS, type Driver, type TeamId } from '../teams';
import { DS, groundY, sampleAt, type Track } from '../track';
import { clamp } from '../../engine/math';

/** How far past the line it stands: clear of the gantry, with a straight behind it either way. */
const AT = 46;
const DEEP = 1.5;
/** Where the player's car stands, whichever step the player is on: side on, its nose to the left. */
const CAR = { x: -1.25, z: 3.1 } as const;
const FANS = 16;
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
  /** The field as it is by now, with the player's car parked here. */
  readonly cars: Racer[];
  update(dt: number, eye: THREE.Vector3): void;
  /** How much of a feast it is just now for those in the stands, 0 to 1. */
  stir(): number;
  /** Whether the camera is somewhere else altogether since the last picture. */
  view(camera: THREE.PerspectiveCamera): boolean;
  dispose(): void;
}

/** A driver's own helmet as it is in the car, on the card already, with its paint. */
export interface Helmet { shape: THREE.BufferGeometry; paint: THREE.Material }
/** The one a car's driver is wearing, known by its lacquer, since the player's goes by another name. It stays the car's: whoever borrows it throws none of it away. */
export function helmetIn(car: THREE.Object3D): Helmet | null {
  let it: Helmet | null = null;
  car.traverse(o => void (!it && o instanceof THREE.Mesh && ((o.material as THREE.Material).userData.coat as Lacquer | undefined)?.of === 'lid' && (it = { shape: o.geometry, paint: o.material as THREE.Material })));
  return it;
}
/** How high its lower edge is on the car, and the middle of it. */
export const RIM: P3 = [-0.1, 0.613, 0];

/** `top` is the first three, as places in `field`. `title` goes on the board behind them. What they do is drawn from `seed`, and `crowned` is for the season's champion. */
export function createPodium(t: Track, figure: Figure, sun: THREE.Vector3, field: Racer[], mine: number, top: number[], title: string, seed = 1, crowned = false, helmets: (k: number) => Helmet | null = () => null): Podium {
  const plan = createCeremony(seed, crowned);
  const group = new THREE.Group();
  group.name = 'podium';
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => {
    made.push(o);
    return o;
  };
  const i0 = Math.round(AT / DS);
  // Faces whichever way along the road has the sun on their faces.
  const way = t.tx[i0] * sun.x + t.tz[i0] * sun.z > 0 ? 1 : -1;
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

  // ---- the steps ------------------------------------------------------------
  const white = keep(new THREE.MeshStandardMaterial({ color: 0xcfccc2, roughness: 0.55 }));
  const red = keep(new THREE.MeshStandardMaterial({ color: 0xa3150f, roughness: 0.92 }));
  const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const base = 0.7;
  solid(mergeGeometries(STEPS.map(s => box(s.w - 0.02, s.h + base, DEEP, s.x, (s.h - base) / 2, 0)))!, white);
  // Carpet on the treads, and out over the road in front.
  solid(mergeGeometries([...STEPS.map(s => box(s.w - 0.02, 0.03, DEEP + 0.03, s.x, s.h + 0.012, 0))])!, red);
  const rug = new THREE.PlaneGeometry(6.4, 1.5, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, DEEP / 2 + 0.72);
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
  const numbers = STEPS.map((s, k) => {
    const h = Math.min(0.62, s.h - 0.06);
    const g = new THREE.PlaneGeometry(h, h).translate(s.x, s.h - 0.03 - h / 2, DEEP / 2 + 0.006);
    const uv = g.getAttribute('uv');
    for (let q = 0; q < 4; q++) uv.setX(q, (uv.getX(q) + k) / 3);
    return g;
  });
  solid(mergeGeometries(numbers)!, keep(new THREE.MeshStandardMaterial({ map: figures, roughness: 0.55 }))).castShadow = false;

  // ---- the board behind them --------------------------------------------------
  const WIDE = 8.4;
  const TALL = 3.9;
  const winner = TEAMS[team(0)];
  const board = print(1536, 713, c => {
    c.fillStyle = '#28508f';
    c.fillRect(0, 0, 1536, 713);
    c.save();
    c.transform(1, 0, -0.35, 1, 0, 0);
    [winner.base, winner.second, '#f1efe8'].forEach((ink, k) => {
      c.fillStyle = ink;
      c.fillRect(1390 + k * 86, -10, 62, 740);
      c.fillRect(-60 + k * 86, -10, 62, 740);
    });
    c.restore();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#f1efe8';
    // Either side of the winner, whose cup goes up between the two.
    fit(c, 'GRAND PRIX', 452, 84, 92, 430);
    c.fillStyle = '#f3c21b';
    fit(c, title.toUpperCase(), 1080, 84, 92, 430);
    // The backers, over and over, as behind any podium.
    const names = Object.values(SPONSOR).map(p => p[0]).filter((n, k, all) => all.indexOf(n) === k);
    for (let row = 0; row < 5; row++) for (let q = 0; q < 4; q++) {
      c.fillStyle = (row + q) % 2 ? '#a9bde2' : '#f1efe8';
      fit(c, names[(row * 3 + q) % names.length], 408 + q * 240 + (row % 2) * 40 - 20, 204 + row * 86, 36, 190);
    }
  });
  const back = -DEEP / 2 - 0.55;
  const panel = solid(new THREE.PlaneGeometry(WIDE, TALL).translate(0, 0.62 + TALL / 2, back + 0.07), keep(new THREE.MeshStandardMaterial({ map: board, roughness: 0.7 })));
  panel.castShadow = false;
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.5, metalness: 0.5 }));
  solid(mergeGeometries([
    box(WIDE + 0.16, TALL + 0.16, 0.1, 0, 0.62 + TALL / 2, back),
    ...[-WIDE / 2, -WIDE / 6, WIDE / 6, WIDE / 2].flatMap(x => [box(0.1, 5.1, 0.1, x, 1.85, back - 0.1), box(0.08, 0.08, 1.5, x, 0.12, back - 0.8)])
  ])!, dark);

  // ---- cups and a wreath --------------------------------------------------------
  const P = (list: number[][]): THREE.Vector2[] => list.map(([x, y]) => new THREE.Vector2(x, y));
  const cup = (h: number): THREE.BufferGeometry => {
    const bowl = new THREE.LatheGeometry(P([[0, 0], [0.34, 0], [0.34, 0.07], [0.27, 0.1], [0.1, 0.16], [0.07, 0.26], [0.1, 0.36], [0.24, 0.44], [0.33, 0.6], [0.36, 0.86], [0.41, 1], [0.38, 1], [0.32, 0.84], [0.2, 0.52], [0, 0.5]].map(([x, y]) => [x * h, y * h])), 28);
    const ears = [-1, 1].map(s => new THREE.TorusGeometry(0.17 * h, 0.026 * h, 8, 18, Math.PI * 1.25).rotateZ(s > 0 ? -Math.PI * 0.6 : Math.PI * 0.35).translate(s * 0.37 * h, 0.7 * h, 0));
    for (const e of ears) (e.getAttribute('uv').array as Float32Array).fill(0);
    return mergeGeometries([bowl, ...ears])!;
  };
  /** Polished: a light tent of its own to shine with, drawn as a photographer lights a cup, and a line of names round the bowl. */
  const metal = (hex: number, roughness = 0.2): THREE.Material => {
    const m = keep(new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.86 }));
    m.name = 'cup';
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\ncentroid varying vec2 vBand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBand = uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\ncentroid varying vec2 vBand;').replace('#include <emissivemap_fragment>', /* glsl */ `
        vec3 back_ = (vec4(reflect(-normalize(vViewPosition), normal), 0.0) * viewMatrix).xyz;
        float strip = smoothstep(0.12, 0.2, abs(back_.x)) * (1.0 - smoothstep(0.42, 0.55, abs(back_.x))) * smoothstep(-0.2, 0.1, back_.y);
        float tent = 0.02 + 0.14 * smoothstep(0.3, 0.8, back_.y) + 0.75 * strip + 0.05 * (1.0 - smoothstep(-0.75, -0.25, back_.y));
        // The dark of the crowd and the board round it is what makes it look like metal.
        diffuseColor.rgb *= 0.32 + 0.68 * smoothstep(-0.05, 0.35, abs(back_.y - 0.12));
        float row_ = (vBand.y - 0.605) / 0.055, col_ = vBand.x * 46.0;
        float cut_ = step(0.0, row_) * step(row_, 1.0) * step(0.22, abs(row_ - 0.5) < 0.36 ? fract(sin(dot(floor(vec2(col_ * 3.0, row_ * 5.0)), vec2(12.9, 78.2))) * 43758.5) - 0.3 : 0.0);
        cut_ = max(cut_, step(abs(abs(row_ - 0.5) - 0.56), 0.05));
        diffuseColor.rgb *= 1.0 - 0.6 * cut_;
        totalEmissiveRadiance += diffuseColor.rgb * tent * (1.0 - 0.5 * cut_);`);
    };
    return m;
  };
  const cups = [solid(cup(CUPS[0].tall), metal(0xffc64a)), solid(cup(CUPS[1].tall), metal(0xe8ecf2)), solid(cup(CUPS[2].tall), metal(0xb07a3c, 0.28))];
  const wreath = solid(laurel([winner.base, winner.second]), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })));
  // On the winner's shoulders, whatever those do.
  wreath.geometry.translate(0, 1.47, -0.012);
  wreath.matrixAutoUpdate = false;
  wreath.frustumCulled = false;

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

  // ---- the people -----------------------------------------------------------------
  const folk = keep(createTroupe(figure, 3 + FANS));
  group.add(folk.mesh);
  /** Drivers in a team cap, but the player in the helmet, and everybody else as they come. */
  const wear = (n: number, id: TeamId, driver?: Driver): void => {
    const paint = TEAMS[id];
    const suit = new THREE.Color(paint.base);
    const sum = suit.r + suit.g + suit.b;
    if (sum > 2.2) suit.setRGB(0.62, 0.62, 0.6);
    if (sum < 0.16) suit.addScalar(0.05);
    const second = new THREE.Color(paint.second === paint.base ? paint.accent : paint.second);
    if (second.r + second.g + second.b > 2.2) second.setRGB(0.62, 0.62, 0.6);
    const face = driver && (driverLook(driver) ?? UNDER);
    folk.wear(n, suit, second, second, TEAM_IDS.indexOf(id), driver ? face && { ...face, stands: STANDS[n] } : { ...lookOf(id, n, n % 3 ? 'crew' : 'staff'), helmet: false }, false, driver ? 0.42 : 0.2);
  };
  // The helmet that came off stands on the step beside its owner's feet.
  let worn = -1;
  top.slice(0, 3).forEach((k, n) => {
    const { driver } = field[k].entry;
    wear(n, field[k].entry.team, driver);
    // The player has his on still, the visor up.
    if (!driverLook(driver)) return void (worn = n);
    const it = helmets(k);
    if (!it) return;
    const s = STEPS[n];
    const lid = new THREE.Mesh(it.shape, it.paint);
    lid.name = 'helmet';
    lid.castShadow = lid.receiveShadow = true;
    // Out of the way of feet, cup and bottle, and looking at whoever is looking, a little to one side.
    const a = 0.35 * (n - 1) - Math.PI / 2;
    lid.rotation.y = a;
    lid.position.set(s.x + (n === 2 ? 0.7 : -0.7) - RIM[0] * Math.cos(a), s.h + 0.02 - RIM[1], 0.4 + RIM[0] * Math.sin(a));
    group.add(lid);
  });
  const fans = Array.from({ length: FANS }, (_, n) => {
    const side = n % 2 ? 1 : -1;
    const row = Math.floor(n / 2);
    // Mostly the winner's people, and the others on their own man's side.
    const own = row % 3 === 2 ? 0 : n % 4 < 2 ? 0 : side < 0 ? 1 : 2;
    wear(3 + n, team(own));
    const x = side * (3.55 + (row % 4) * 0.72 + hash(n) * 0.2);
    const z = 0.95 - Math.floor(row / 4) * 0.9 + (row % 4) * 0.22 + hash(n + 40) * 0.25;
    return { x, z, y: floor(x, z), a: Math.atan2(-0.4 - z, -x * 0.9) };
  });
  const glad = createFans(plan, FANS, seed);
  const paint = worn < 0 ? null : helmets(top[worn])?.paint;
  const on = paint ? [solid(shellOf(), paint), solid(liningOf(), wreath.material as THREE.Material)] : [];
  for (const o of on) {
    o.name = 'worn';
    o.matrixAutoUpdate = false;
    o.frustumCulled = false;
  }
  // The small cameras of those who film it.
  const film = solid(mergeGeometries([box(0.075, 0.1, 0.17, 0, 0, 0), new THREE.CylinderGeometry(0.034, 0.03, 0.06, 12).rotateX(Math.PI / 2).translate(0, 0.012, 0.11), box(0.05, 0.05, 0.06, -0.055, 0.03, -0.05)].map(g => (g.index ? g.toNonIndexed() : g)))!, dark);
  const films = [film, ...Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(film.geometry, dark);
    group.add(m);
    return m;
  })];

  // Contact under feet, which the sun cannot give those standing in the board's shade.
  const blot = print(64, 64, c => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,.62)');
    g.addColorStop(0.45, 'rgba(0,0,0,.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const under = [...STEPS.map(s => [s.x, s.h + 0.034, 0]), ...fans.map(f => [f.x, f.y + 0.025, f.z])].map(([x, y, z]) => new THREE.PlaneGeometry(0.95, 0.8).rotateX(-Math.PI / 2).translate(x, y, z));
  solid(mergeGeometries(under)!, keep(new THREE.MeshBasicMaterial({ map: blot, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))).castShadow = false;

  // ---- paper ------------------------------------------------------------------------
  const PAPER = 340;
  const flakes = new THREE.InstancedBufferGeometry();
  const card = keep(new THREE.PlaneGeometry(0.055, 0.085));
  flakes.index = card.index;
  flakes.setAttribute('position', card.getAttribute('position'));
  const seeds = new Float32Array(PAPER * 4);
  const inks = new Float32Array(PAPER * 3);
  const palette = [winner.base, winner.second, '#f3c21b', '#f1efe8'].map(q => new THREE.Color(q));
  for (let k = 0; k < PAPER; k++) {
    seeds.set([hash(k), hash(k + 300), hash(k + 600), hash(k + 900)], k * 4);
    const ink = palette[k % 4];
    inks.set([ink.r + 0.03, ink.g + 0.03, ink.b + 0.03], k * 3);
  }
  flakes.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  flakes.setAttribute('aInk', new THREE.InstancedBufferAttribute(inks, 3));
  flakes.instanceCount = PAPER;
  const clock = { value: 0 };
  const paper = new THREE.Mesh(keep(flakes), keep(new THREE.ShaderMaterial({
    name: 'confetti', side: THREE.DoubleSide, uniforms: { clock },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec3 aInk; uniform float clock; varying vec3 vInk;
      void main() {
        float speed = 0.8 + aSeed.w * 0.55;
        // Each falls, and is thrown again from above; none is there before the cup goes up.
        float run = clock - aSeed.y * 1.8;
        float y = 5.6 + aSeed.z * 2.6 - mod(run, 7.0 + aSeed.y * 4.0) * speed;
        vec3 turn = vec3(run * (1.6 + aSeed.x * 2.0), run * (0.7 + aSeed.z), aSeed.w * 6.0);
        vec3 c = cos(turn), s = sin(turn);
        vec3 p = position;
        p.yz = mat2(c.x, s.x, -s.x, c.x) * p.yz;
        p.xz = mat2(c.y, s.y, -s.y, c.y) * p.xz;
        vec3 at = vec3((aSeed.x - 0.5) * 13.0 + sin(run * 1.3 + aSeed.z * 9.0) * 0.35, y, (aSeed.z - 0.35) * 8.0 + cos(run * 1.1) * 0.3);
        // The two sides catch the light differently.
        vInk = aInk * (0.55 + 0.75 * abs(c.x * c.y));
        float there = step(0.0, run) * step(0.02, y);
        // None of it so near the lens that it would hide a face.
        there *= step(1.6, -(modelViewMatrix * vec4(at, 1.0)).z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at + p * there, 1.0);
      }`,
    fragmentShader: 'varying vec3 vInk; void main() { gl_FragColor = vec4(vInk, 1.0); }'
  })));
  paper.frustumCulled = false;
  group.add(paper);

  // ---- what comes out of the bottles: thrown on the card, from where the neck was when each drop left it
  const FOAM = 660;
  const drops = new THREE.InstancedBufferGeometry();
  const leaf = keep(new THREE.PlaneGeometry(1, 1));
  drops.index = leaf.index;
  drops.setAttribute('position', leaf.getAttribute('position'));
  const [from, thrown] = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(FOAM * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage));
  drops.setAttribute('aFrom', from);
  drops.setAttribute('aThrown', thrown);
  drops.instanceCount = FOAM;
  const since = { value: 0 };
  const spray = new THREE.Mesh(keep(drops), keep(new THREE.ShaderMaterial({
    name: 'foam', transparent: true, depthWrite: false, uniforms: { clock: since },
    vertexShader: /* glsl */ `
      attribute vec4 aFrom; attribute vec4 aThrown; uniform float clock; varying vec2 vAt; varying float vThick; varying float vSoft;
      void main() {
        // Foam is light: the air has most of its speed within a few metres.
        float age = clock - aFrom.w, k = 1.7, slowed = (1.0 - exp(-k * age)) / k, there = step(0.0, age) * step(age, 1.15);
        vec4 at = modelViewMatrix * vec4(aFrom.xyz + aThrown.xyz * slowed - vec3(0.0, 3.4 * age * age, 0.0), 1.0);
        vec3 goes = mat3(modelViewMatrix) * (aThrown.xyz * exp(-k * age) - vec3(0.0, 6.8 * age, 0.0));
        vec2 along = normalize(goes.xy + vec2(1e-4));
        // Most of it flies as drops, long while they are fast; the rest is mist, less than nought in the sheet.
        bool mist = aThrown.w < 0.0;
        float size = mist ? -aThrown.w * (0.3 + 2.4 * age) : aThrown.w * (0.7 + 0.6 * age);
        vec2 q = position.xy * size; q.x *= 1.0 + (mist ? 0.1 : 0.75) * length(goes.xy);
        at.xy += there * mat2(along, vec2(-along.y, along.x)) * q;
        vAt = position.xy * 2.0; vSoft = mist ? 1.0 : 0.0; vThick = (mist ? 0.1 : 0.95) * (1.0 - smoothstep(0.5, 1.15, age)) * step(1.2, -at.z);
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: 'varying vec2 vAt; varying float vThick; varying float vSoft; void main() { float r = 1.0 - dot(vAt, vAt); if (r < 0.02) discard; gl_FragColor = vec4(vec3(0.62, 0.61, 0.57) + 0.12 * vAt.y, vThick * mix(min(1.0, r * 1.6), r * r, vSoft)); }'
  })));
  spray.frustumCulled = false;
  group.add(spray);
  let [next, owed, wetted] = [0, 0, -9];
  /** As much of it as belongs into so many seconds. */
  const foam = (n: number, b: Winner['bottle'], dt: number): void => {
    owed += dt * 190 * b.open;
    for (; owed >= 1; owed--) {
      const k = next++ % FOAM;
      const [p, q, r] = [hash(next), hash(next + 0.37), hash(next + 0.71)];
      const speed = (n ? 5.2 : 6.6) * (0.75 + 0.5 * p) * (0.4 + 0.6 * b.open);
      const wide = q > 0.85 ? 0.12 : 0.16;
      from.setXYZW(k, ...(b.at.map((v, i) => v + b.way[i] * BOTTLE.long) as P3), time - dt * r);
      thrown.setXYZW(k, (b.way[0] + (q - 0.5) * wide) * speed, (b.way[1] + (r - 0.5) * wide) * speed, (b.way[2] + (hash(next + 0.13) - 0.5) * wide) * speed, q > 0.85 ? -0.13 : 0.012 + 0.022 * q * q);
    }
    from.needsUpdate = thrown.needsUpdate = true;
    wetted = time;
  };
  const UP = new THREE.Vector3(0, 1, 0);
  const ahead = new THREE.Vector3();

  let time = 0;
  let shot = 0;
  const eyeHere = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const goal = new THREE.Vector3();
  return {
    group,
    get cars() {
      return park();
    },
    update(dt, eye) {
      time += dt;
      clock.value = time - LIFT - 0.25;
      since.value = time;
      for (let n = 0; n < 3; n++) {
        if (!top[n] && top[n] !== 0) {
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
        if (b.open > 0) foam(n, b, dt);
      }
      folk.chest(0, wreath.matrix);
      spray.visible = time - wetted < 1.5;
      for (const o of on) folk.skull(worn, o.matrix);
      let shot = 0;
      for (let n = 0; n < FANS; n++) {
        const pose = cheers(plan, glad, fans, n, time);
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
    view(camera) {
      const tall = camera.aspect < 1;
      const { what: now, from: since_, to: until } = shotAt(plan, time, tall);
      const cut = now !== shot;
      shot = now;
      const u = roundOf(plan, time);
      const frames = (from: P3, to: P3, fov: number): boolean => {
        camera.up.set(0, 1, 0);
        camera.position.copy(group.localToWorld(spot.set(...from)));
        camera.lookAt(group.localToWorld(goal.set(...to)));
        camera.fov = fov;
        camera.near = 0.3;
        camera.updateProjectionMatrix();
        return cut;
      };
      const opens = (half: number, away: number): number => (Math.atan(half / away) * 360) / Math.PI;
      const { h } = STEPS[0];
      if (now > 0 && now < 4 && tall) {
        // One at a time, from a little under his chin, his cup in the picture with him.
        const { x, h } = STEPS[now - 1];
        const lone = now === 1 ? 1.98 : 1.86;
        const v = clamp((u - since_) / 4, 0, 1.5) - 0.4;
        return frames([x + (now === 2 ? 0.95 : -0.95) + 0.25 * v, h + 1.05, 4.3], [x + (now === 1 ? 0 : now === 2 ? -0.08 : 0.08), h + (now === 1 ? 1.52 : 1.38), 0.05], clamp(opens(Math.max(lone / 2, 0.62 / camera.aspect), 4.35), 18, 46));
      }
      if (now === 1 || now === 11) {
        // From below and to one side, close enough for faces, and round to the other side while they shake hands.
        const v = now === 1 ? smooth(Math.max(since_, until - 6), until, u) : 0.1 * smooth(since_, until, u);
        return frames([-1.8 + v * 2.3, h + 0.55 + 0.25 * v, 5.6 - v * 0.7], [-0.02, h + 1.22 - 0.1 * v, 0], clamp(opens(3 / Math.min(camera.aspect, 1.78), 5.6), 24, 60));
      }
      if (now === 8) {
        // All three on the one step, from the front and a little to one side.
        const v = smooth(since_, until, u);
        return frames([-0.8 + 1.5 * v, h + 0.75, 5.2 - 0.5 * v], [0, h + 1.12, 0], clamp(opens(1.35 / Math.min(camera.aspect, 1.78) + (tall ? 0 : 0.45), 5.1), 20, 60));
      }
      if (now > 8) {
        // Their people, from the step they are looking up at.
        const side = now === 9 ? -1 : 1;
        const v = smooth(since_, since_ + 5, u);
        return frames([side * (0.9 + 0.3 * v), 2.55 - 0.15 * v, 2.9 - 0.4 * v], [side * 4.7, 1.12, 0.4], clamp(opens(1.75 / Math.min(camera.aspect, 1.78), 4.4), 30, 62));
      }
      if (now > 5) {
        // The two who shake hands, over the car.
        const side = now === 6 ? -1 : 1;
        const v = (u - since_ - 0.8) / 2;
        // Far enough round to the second man that the winner's cup, on the other side of him, is not cut by the edge; with the third it stands between them.
        const to = now === 6 ? -1.03 : 0.86;
        return frames([side * (0.55 + 0.25 * v), h + 0.7, 5], [to, h + 0.98, 0], clamp(opens((now === 6 ? 1.02 : 1.16) / camera.aspect, 5), 18, 56));
      }
      if (now === 5) {
        // In among it while the bottles are open. The cups stand on everybody's left meanwhile, so the third man's is the furthest out, and lowest.
        const v = smooth(since_, until, u);
        return frames([1.9 - 1.1 * v, h + 0.35, tall ? 9.2 : 5.7], [0.22, h + (tall ? 0.8 : 0.93), 0], clamp(opens((tall ? 2.75 : 3.1) / Math.min(camera.aspect, 1.78), tall ? 9.3 : 5.8), 24, 66));
      }
      if (now === 4 && tall) {
        // The three of them from low down among those who clap, creeping in and past: tall enough for the cups and for whoever is in front.
        const v = 1 - Math.exp(-Math.max(0, u - since_) / 5);
        group.localToWorld(spot.set(1.1 - 0.9 * v + 0.1 * Math.sin(time * 0.3), 1.05 + 0.08 * v, 8.2 - 0.6 * v));
        // Aimed low, since a card covers the foot of the screen.
        group.localToWorld(goal.set(0.05, 1.05, 0));
        camera.up.set(0, 1, 0);
        camera.position.copy(spot);
        camera.lookAt(goal);
        // Opened as it comes nearer, so that the outer two and their cups never leave the picture.
        camera.fov = clamp((Math.atan(2.75 / spot.distanceTo(goal) / camera.aspect) * 360) / Math.PI, 24, 80);
        camera.near = 0.3;
        camera.updateProjectionMatrix();
        return cut;
      }
      // One long move in, which comes to rest and then only breathes.
      const near = now ? 1 : 1 - Math.exp(-time / 2.6);
      const a = -0.5 + near * 0.4 + Math.sin(time * 0.16) * 0.13 * near;
      const far = 16.5 - near * 4.7;
      group.localToWorld(spot.set(Math.sin(a) * far, 3.5 - near * 1.15, Math.cos(a) * far));
      // Aimed low, so that the car stands clear of the names along the foot of the screen.
      group.localToWorld(goal.set(tall ? -0.25 : 0, 0.7, 0.4));
      camera.up.set(0, 1, 0);
      camera.position.copy(spot);
      camera.lookAt(goal);
      // Ten metres across; on a phone held upright no more than the steps and the car, or they are a stripe between sky and road.
      camera.fov = clamp((Math.atan((tall ? 3.8 : 6.3) / (far - 0.6) / Math.min(camera.aspect, 1.78)) * 360) / Math.PI, 24, 74);
      camera.near = 0.5;
      camera.updateProjectionMatrix();
      return cut;
    },
    dispose() {
      for (const o of made) o.dispose();
    }
  };
}

/** A laurel wreath that lies on the shoulders and hangs down the chest: pointed leaves, four triangles to each, in two greens, tied with a ribbon in the winner's colours. */
function laurel(ribbon: string[]): THREE.BufferGeometry {
  const [place, ink] = [[] as number[], [] as number[]];
  const ring = (a: number): THREE.Vector3 => {
    const drop = (1 - Math.cos(a)) / 2;
    return new THREE.Vector3(Math.sin(a) * 0.145, 0.03 - drop * 0.48, -0.075 + smooth(0, 0.24, drop) * 0.3 - smooth(0.6, 1, drop) * 0.03);
  };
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
    const a = side * (0.12 + f * 2.9);
    const root = ring(a);
    const along = ring(a + side * 0.05).sub(root).normalize();
    const drop = (1 - Math.cos(a)) / 2;
    const out = new THREE.Vector3(Math.sin(a) * 0.5 * (1 - drop), 1 - 0.85 * drop, 1.3 * drop).normalize();
    const across = new THREE.Vector3().crossVectors(along, out).normalize();
    const lean = [0.62, -0.62, 0.08][(k >> 1) % 3] + 0.3 * (hash(k) - 0.5);
    const long = 0.075 + 0.022 * hash(k + 50);
    const way = along.clone().multiplyScalar(Math.cos(lean)).addScaledVector(across, Math.sin(lean)).addScaledVector(out, 0.24 + 0.3 * hash(k + 90)).normalize();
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
  const knot = ring(Math.PI).add(new THREE.Vector3(0, 0, 0.03));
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

/** Whoever has his helmet on has this face in it, of which the eyes and the mouth are to be seen. */
const UNDER: Look = { face: 3, high: 1, wide: 1, hair: [0.02, 0.02, 0.022] } as Look;
/** Round the back and over the top all the way, and in front only above the eyes and below the mouth. */
const [FROM, ROUND] = [Math.PI / 2 + 0.82, Math.PI * 2 - 1.64];
const headed = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.scale(0.138, 0.146, 0.158).translate(...LID);
/** A helmet that is on somebody's head, its visor up, laid out for the driver's own sheet: in the skull's own metres, once it stands upright. */
export function shellOf(): THREE.BufferGeometry {
  const ball = (r: number, wide: number, tall: number, from: number, round: number, top: number, down: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, wide, tall, from, round, top, down);
  const bowl = mergeGeometries([
    ball(1, 32, 8, 0, Math.PI * 2, 0, 1.28), ball(1, 30, 8, FROM, ROUND, 1.28, 0.62), ball(1, 32, 5, 0, Math.PI * 2, 1.9, 0.36),
    new THREE.CylinderGeometry(0.93, 0.8, 0.2, 32, 1, true).translate(0, -0.72, 0)
  ])!;
  // The sheet is laid round it with its face along x, as in the car.
  const shell = wrapHelmet(bowl.rotateY(Math.PI / 2)).rotateY(-Math.PI / 2);
  // The visor, pushed up over the brow, with its strip at the top.
  const visor = ball(1.03, 20, 5, 0.42, Math.PI - 0.84, 0.78, 0.5);
  const uv = visor.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - VISOR + 0.012 + (1 - uv.getY(i)) * (VISOR - 0.018));
  return headed(mergeGeometries([shell, visor])!);
}
/** The dark inside of it, round the opening. */
function liningOf(): THREE.BufferGeometry {
  const g = headed(new THREE.SphereGeometry(0.93, 30, 6, FROM, ROUND, 1.1, 1));
  return g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(0.03), 3));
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
