/**
 * The ceremony: three steps across the start straight, the first three on them
 * with their cups, the player's car parked in front and their teams at the foot
 * of it, under paper in the winner's colours. Everything stands in the podium's
 * own metres: x to the right of whoever is looking, z towards them.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createTroupe, type Figure, type P3, type Pose } from './figure';
import { SPONSOR } from './livery';
import { driverLook, lookOf } from './looks';
import { claps, CUPPED } from '../claps';
import type { Racer } from '../race';
import { TEAM_IDS, TEAMS, type Driver, type TeamId } from '../teams';
import { DS, groundY, sampleAt, type Track } from '../track';
import { clamp } from '../../engine/math';

/** How far past the line it stands: clear of the gantry, with a straight behind it either way. */
const AT = 46;
/** Winner, second, third: where each step is, how high and how wide. */
const STEPS = [{ x: 0, h: 1.42, w: 1.9 }, { x: -1.95, h: 1.16, w: 2 }, { x: 1.95, h: 1, w: 2 }] as const;
const DEEP = 1.5;
/** Where the player's car stands, whichever step the player is on: side on, its nose to the left. */
const CAR = { x: -1.25, z: 3.1 } as const;
/** Seconds in at which the cup goes up. */
const LIFT = 1.5;
const FANS = 14;
const WAYS = ['claps', 'fist', 'low', 'arms', 'claps', 'folds', 'low'] as const;
/** When the picture goes in to the men on the steps, their cups up, and when it comes out again. */
const [CLOSE, WIDER] = [LIFT + 2.6, LIFT + 5.8];
/** Upright there is room for one at a time: the winner, longest, then the second and the third. */
const TURNS = [0.42, 0.72] as const;
/** Which picture it is: 0 the way in, 1 all three close, or upright 1, 2 and 3 for each of them by himself, and 4 the last one. */
export const podiumShot = (time: number, tall: boolean): number => {
  if (time <= CLOSE) return 0;
  if (time >= WIDER) return 4;
  const v = (time - CLOSE) / (WIDER - CLOSE);
  return tall ? 1 + Number(v > TURNS[0]) + Number(v > TURNS[1]) : 1;
};

const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
/** 1 while something is down for a moment, from `first` on and every so many seconds after that. */
const lowered = (time: number, first: number, every: number): number => {
  if (time < first) return 0;
  const v = (time - first) % every;
  return smooth(0, 0.7, v) * (1 - smooth(1.7, 2.4, v));
};
/** The smaller cups: how high they are, where their ears are from the middle, and how high up. */
export const CUP = { tall: 0.36, ear: 0.17, up: 0.25 } as const;
/**
 * Where the second's and the third's cup is, and the hands on it: by both its ears before the chest, and over the head by the outer one alone,
 * its foot swung in from the arm. By its ear, since an arm that goes up to the stem goes through the foot.
 */
export function cupOf(n: number, time: number): { up: number; at: P3; tilt: number; outer: P3; inner: P3 } {
  const s = STEPS[n];
  const out = n === 1 ? -1 : 1;
  const up = smooth(LIFT + 0.9 + n * 0.5, LIFT + 1.6 + n * 0.5, time) * (1 - lowered(time, LIFT + 5.2 + n * 2.3, 9 + n));
  const tilt = -out * (0.3 * up + 0.05 * up * Math.sin(time * 2.7 + n));
  // It leaves the chest forwards, so that it does not brush past the face.
  const outer: P3 = [s.x + out * (CUP.ear + 0.29 * up), s.h + 1.24 + up * (0.68 + 0.03 * Math.sin(time * 2.1 + n)), 0.36 - up * 0.2 + 0.1 * Math.sin(Math.PI * up)];
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const from = (x: number, y: number): P3 => [outer[0] + x * cos - y * sin, outer[1] + x * sin + y * cos, outer[2]];
  return { up, at: from(-out * CUP.ear, -CUP.up), tilt, outer, inner: from(-out * 2 * CUP.ear, 0) };
}
/** The same every time, so that nobody trembles. */
const hash = (n: number): number => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

export interface Podium {
  group: THREE.Group;
  /** The field with the player's car parked here. */
  cars: Racer[];
  update(dt: number, eye: THREE.Vector3): void;
  /** Whether the camera is somewhere else altogether since the last picture. */
  view(camera: THREE.PerspectiveCamera): boolean;
  dispose(): void;
}

/** `top` is the first three, as places in `field`. `title` goes on the board behind them. */
export function createPodium(t: Track, figure: Figure, sun: THREE.Vector3, field: Racer[], mine: number, top: number[], title: string): Podium {
  const group = new THREE.Group();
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
  const cars = field.map((c, k) => (k === mine ? parked(c, p.x, groundY(t, s, -way * CAR.x), p.z, face + Math.PI / 2, s, -way * CAR.x) : c));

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
    c.fillStyle = '#1b3263';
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
      c.fillStyle = (row + q) % 2 ? '#8fa3cc' : '#f1efe8';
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
  const cups = [solid(cup(0.56), metal(0xffc64a)), solid(cup(CUP.tall), metal(0xe8ecf2)), solid(cup(CUP.tall), metal(0xb07a3c, 0.28))];
  const wreath = solid(laurel([winner.base, winner.second]), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })));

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
    const face = driver && driverLook(driver);
    folk.wear(n, suit, second, driver && !face ? new THREE.Color(driver.helmet[0]) : second, TEAM_IDS.indexOf(id), driver ? face : { ...lookOf(id, n, n % 3 ? 'crew' : 'staff'), helmet: false });
  };
  // The helmet that came off stands on the step beside its owner's feet.
  const lids: THREE.BufferGeometry[] = [];
  const tinted = (g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry => {
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c.toArray()).flat(), 3));
    return g;
  };
  top.slice(0, 3).forEach((k, n) => {
    const { driver } = field[k].entry;
    wear(n, field[k].entry.team, driver);
    if (!driverLook(driver)) return;
    const [shell, stripe] = driver.helmet.map(c => new THREE.Color(c));
    const s = STEPS[n];
    const at: P3 = [s.x + (n === 1 ? 0.52 : -0.52), s.h + 0.02, 0.3];
    const put = (g: THREE.BufferGeometry, c: THREE.Color): void => void lids.push(tinted(g, c).scale(0.128, 0.128, 0.152).rotateY(0.35 * (n - 1)).translate(at[0], at[1] + 0.125, at[2]));
    put(new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, 2.3), shell);
    put(new THREE.CylinderGeometry(0.93, 0.76, 0.34, 24, 1, true).translate(0, -0.82, 0), shell);
    put(new THREE.SphereGeometry(1.012, 24, 3, 0, Math.PI * 2, 0.72, 0.2), stripe);
    // The visor, in front, which is +z.
    put(new THREE.SphereGeometry(1.02, 18, 5, 0.22, Math.PI - 0.44, 1.3, 0.52), new THREE.Color(0.012, 0.012, 0.016));
  });
  if (lids.length) solid(mergeGeometries(lids)!, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, side: THREE.DoubleSide })));
  const fans = Array.from({ length: FANS }, (_, n) => {
    const side = n % 2 ? 1 : -1;
    const row = Math.floor(n / 2);
    // Mostly the winner's people, and the others on their own man's side.
    const own = row % 3 === 2 ? 0 : n % 4 < 2 ? 0 : side < 0 ? 1 : 2;
    wear(3 + n, team(own));
    const x = side * (3.55 + (row % 4) * 0.72 + hash(n) * 0.2);
    const z = 0.95 - Math.floor(row / 4) * 0.9 + (row % 4) * 0.22 + hash(n + 40) * 0.25;
    return { x, z, y: floor(x, z), a: Math.atan2(-0.4 - z, -x * 0.9) + 0, side, beat: hash(n + 7) * 6, eager: hash(n + 23) };
  });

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

  let time = 0;
  let shot = 0;
  const eyeHere = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const goal = new THREE.Vector3();
  return {
    group, cars,
    update(dt, eye) {
      time += dt;
      clock.value = time - LIFT - 0.25;
      const breath = (n: number): number => Math.sin(time * 1.5 + n * 2.1) * 0.006;
      // The winner: from the chest to over the head with both hands, shaken a little. Then down to be looked at, and up again, for as long as anybody looks.
      {
        const { h } = STEPS[0];
        const down = lowered(time, LIFT + 3.9, 8.2);
        const up = smooth(LIFT, LIFT + 0.75, time) * (1 - down);
        const shake = up * (Math.sin(time * 3.4) * 0.035 + Math.sin(time * 1.3) * 0.02);
        // Until it goes up it is held in front of the chest, clear of the face over it.
        const y = h + 0.9 + up * 1.06 + shake;
        const z = 0.42 - up * 0.26;
        // From one side of the crowd to the other, from the hips up.
        const sway = 0.2 * up * Math.sin((time - LIFT) * 0.8);
        const [c, q] = [Math.cos(sway), Math.sin(sway)];
        const turned = (ahead: number, left: number): P3 => [ahead * q + left * c, y, ahead * c - left * q];
        const grip = 0.185;
        folk.pose(0, { x: 0, y: h + 0.02, z: 0, a: Math.PI / 2 - sway, hip: 0.935 + breath(0) - 0.012 * up * (1 + Math.sin(time * 3.4)), lean: 0.02 - up * 0.07 + 0.03 * down, step: 0, run: 0, left: turned(z, grip), right: turned(z, -grip), grip: 0.62, mood: { smile: 0.35 + 0.65 * Math.max(up, down), open: 0.5 * up * (0.6 + 0.4 * Math.sin(time * 1.9)) }, look: up > 0.5 ? [Math.sin((time - LIFT) * 0.8) * 3.2, h + 2.4, 6] : [0, h + 1.2, 0.7] });
        cups[0].position.set(z * q, y - 0.03, z * c);
        cups[0].rotation.set(0.16 * down, sway, 0);
        wreath.position.set(0, h + 1.49, -0.012);
        wreath.rotation.y = sway;
      }
      for (const n of [1, 2]) {
        const s = STEPS[n];
        const out = n === 1 ? -1 : 1;
        if (!top[n] && top[n] !== 0) {
          folk.pose(n, { x: 0, y: -50, z: 0, a: 0, hip: 0.93, lean: 0, step: 0, run: 0, left: null, right: null });
          cups[n].visible = false;
          continue;
        }
        const c = cupOf(n, time);
        const { up } = c;
        // Held by both its ears in front of the chest; up it goes in the outer hand, and the other one waves.
        const wave = up * smooth(0.35, 0.6, 0.5 + 0.5 * Math.sin(time * 0.95 + n * 2));
        // Between two waves it is on his hip or hangs.
        const rests: P3 = n === 1 ? [s.x + 0.21, s.h + 1.02, 0.05] : [s.x - 0.24, s.h + 0.82, 0.06];
        const waves = [s.x - out * (0.42 + Math.sin(time * 6) * 0.09), s.h + 1.75, 0.2];
        const free = c.inner.map((v, q) => {
          const idle = rests[q] + (waves[q] - rests[q]) * wave;
          return v + (idle - v) * smooth(0, 0.35, up);
        }) as P3;
        const loose = up < 0.2 ? 0.8 : 0.75 - 0.6 * wave;
        // Out to the crowd, round to whoever has won, down to what is in his hands.
        const beat = (time * 0.31 + n * 0.37) % 1;
        const look: P3 = up < 0.4 && time > LIFT ? [s.x, s.h + 1, 0.6] : time < LIFT + 1.4 || beat > 0.72 ? [0, 2.9, 0.4] : [s.x - out * (beat > 0.4 ? 3 : -2.5), s.h + 1.5, 7];
        folk.pose(n, { x: s.x, y: s.h + 0.02, z: 0, a: Math.PI / 2 + 0.12 * Math.sin(time * 0.6 + n) * up, hip: 0.93 + breath(n), lean: 0.02, step: 0, run: 0, left: out > 0 ? c.outer : free, right: out > 0 ? free : c.outer, grip: out > 0 ? [0.85, loose] : [loose, 0.85], mood: { smile: 0.3 + 0.6 * up, open: 0.3 * wave }, look });
        cups[n].position.set(...c.at);
        cups[n].rotation.z = c.tilt;
      }
      fans.forEach((f, n) => {
        // Hands up when the cup goes up, clapping over their heads or punching the air, each in their own time.
        const roar = smooth(LIFT - 0.2 + f.eager * 0.5, LIFT + 0.4 + f.eager * 0.6, time);
        const cycle = time * (5.2 + f.eager) + f.beat;
        const hop = roar * Math.max(0, Math.sin(cycle * 0.5)) * 0.05 * f.eager;
        const beat = Math.sin(cycle) * 0.5 + 0.5;
        const [cos, sin] = [Math.cos(f.a), Math.sin(f.a)];
        const put = (ahead: number, y: number, left: number): P3 => [f.x + cos * ahead + sin * left, f.y + y + hop, f.z + sin * ahead - cos * left];
        // Seven ways to be glad of it: most clap over their heads, others punch the air, hold both arms up, or stand by with theirs folded.
        const does = WAYS[n % WAYS.length];
        // Where the palms are: together they are a finger apart.
        const gap = claps(time, n, 0.15);
        const y = 1.12 + roar * (0.66 + f.eager * 0.12);
        const pose: Pose = { x: f.x, y: f.y + (does === 'folds' ? 0 : hop), z: f.z, a: f.a, hip: 0.93 - roar * 0.02 * beat + breath(n), lean: 0.03, step: 0, run: 0, left: null, right: null, look: [0, 2.7, 0.2], mood: { smile: 0.35 + 0.6 * roar * f.eager, open: roar * (does === 'fist' || does === 'arms' ? 0.55 + 0.3 * Math.sin(cycle * 0.5) : 0.25 * f.eager) } };
        if (does === 'folds') Object.assign(pose, { fold: true, hip: 0.935 });
        else if (does === 'arms') Object.assign(pose, { left: put(0.12, 1.1 + roar * 0.82, 0.26 + 0.05 * beat), right: put(0.12, 1.1 + roar * 0.8, -0.26 - 0.05 * beat), grip: 1 });
        else if (does === 'fist') Object.assign(pose, { right: put(0.2, y + 0.16 * beat, -0.24), left: roar > 0.5 ? null : put(0.34, 1.05, 0.2), grip: 1 });
        // Low, in front of the chest, as one claps who means to go on for a while.
        else if (does === 'low') Object.assign(pose, { left: put(0.33, 1.2 + CUPPED, gap), right: put(0.33, 1.2, -gap), grip: 0.12 });
        else Object.assign(pose, { left: put(0.34, y + CUPPED, gap), right: put(0.33, y, -gap), grip: 0.12 });
        folk.pose(3 + n, pose);
      });
      folk.flush(group.worldToLocal(eyeHere.copy(eye)));
    },
    view(camera) {
      const tall = camera.aspect < 1;
      const now = podiumShot(time, tall);
      const cut = now !== shot;
      shot = now;
      if (now > 0 && now < 4 && tall) {
        // One at a time, from a little under his chin, his cup in the picture with him.
        const { x, h } = STEPS[now - 1];
        const lone = now === 1 ? 1.98 : 1.86;
        const v = (time - CLOSE) / (WIDER - CLOSE);
        group.localToWorld(spot.set(x + (now === 2 ? 0.95 : -0.95) + 0.25 * v, h + 1.05, 4.3));
        group.localToWorld(goal.set(x + (now === 1 ? 0 : now === 2 ? -0.08 : 0.08), h + (now === 1 ? 1.52 : 1.38), 0.05));
        camera.up.set(0, 1, 0);
        camera.position.copy(spot);
        camera.lookAt(goal);
        camera.fov = clamp((Math.atan(Math.max(lone / 2, 0.62 / camera.aspect) / 4.35) * 360) / Math.PI, 18, 46);
        camera.near = 0.3;
        camera.updateProjectionMatrix();
        return cut;
      }
      if (now === 1) {
        // From below and to one side, close enough for faces.
        const v = (time - CLOSE) / (WIDER - CLOSE);
        const { h } = STEPS[0];
        group.localToWorld(spot.set(-2.2 + v * 0.35, h + 0.55, 5.6 - v * 0.25));
        group.localToWorld(goal.set(-0.02, h + 1.22, 0));
        camera.up.set(0, 1, 0);
        camera.position.copy(spot);
        camera.lookAt(goal);
        camera.fov = clamp((Math.atan(2.85 / 5.6 / Math.min(camera.aspect, 1.78)) * 360) / Math.PI, 24, 60);
        camera.near = 0.3;
        camera.updateProjectionMatrix();
        return cut;
      }
      if (now === 4 && tall) {
        // The three of them from low down among those who clap, creeping in and past: tall enough for the cups and for whoever is in front.
        const v = 1 - Math.exp(-(time - WIDER) / 5);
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
      const u = 1 - Math.exp(-time / 2.6);
      const a = -0.5 + u * 0.4 + Math.sin(time * 0.16) * 0.13 * u;
      const far = 16.5 - u * 4.7;
      group.localToWorld(spot.set(Math.sin(a) * far, 3.5 - u * 1.15, Math.cos(a) * far));
      // Aimed low, so that the car stands clear of the names along the foot of the screen.
      group.localToWorld(goal.set(0, 0.7, 0.4));
      camera.up.set(0, 1, 0);
      camera.position.copy(spot);
      camera.lookAt(goal);
      // Ten metres across whatever the screen: a phone held upright needs the wider lens.
      camera.fov = clamp((Math.atan((tall ? 6.9 : 6.3) / (far - 0.6) / Math.min(camera.aspect, 1.78)) * 360) / Math.PI, 24, 74);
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
