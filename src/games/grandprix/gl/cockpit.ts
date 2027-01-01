/** What the driver has in front of him: the steering wheel with his hands on it, and the instruments. */
import * as THREE from 'three';
import { boneOf, createFingers, FINGERS, LAID } from './fingers';
import { painted } from './slim';
import type { GladPose } from '../glad';
import { TEAMS, type Team, type TeamId } from '../teams';
import type { Taste } from './makes';
import type { Racer } from '../race';
import { IDLE, REDLINE } from '../car';
import { clamp } from '../../engine/math';

/** Ties a pair of sleeves with their hands to the bones they are moved by. */
export function strung(sleeves: THREE.BufferGeometry): THREE.BufferGeometry {
  // Four bones to an arm: upper, near and far forearm, hand. The model gives all but the second, which is what is left.
  const part = sleeves.getAttribute('_arm');
  const at = sleeves.getAttribute('position');
  const which = new Uint8Array(at.count * 4);
  const much = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) {
    const first = at.getZ(i) < 0 ? 0 : 4;
    const w = [part.getX(i), 0, part.getY(i), part.getZ(i)];
    w[1] = Math.max(0, 1 - w[0] - w[2] - w[3]);
    const sum = w[0] + w[1] + w[2] + w[3];
    for (let k = 0; k < 4; k++) {
      which[i * 4 + k] = first + k;
      much[i * 4 + k] = w[k] / sum;
    }
  }
  // Of the hand, the fingers have bones of their own, after the eight of the arms.
  for (let i = 0; i < at.count; i++) {
    const held = much[i * 4 + 3];
    if (held < 0.9) continue;
    const [one, two, share] = boneOf(at.getX(i), at.getY(i), Math.abs(at.getZ(i)));
    if (one < 0) continue;
    const first = 8 + (at.getZ(i) < 0 ? 0 : FINGERS);
    which[i * 4] = first + one;
    which[i * 4 + 1] = two < 0 ? which[i * 4 + 3] : first + two;
    much.set([share, 1 - share, 0, 0], i * 4);
  }
  sleeves.deleteAttribute('_arm');
  sleeves.setAttribute('skinIndex', new THREE.BufferAttribute(which, 4));
  sleeves.setAttribute('skinWeight', new THREE.BufferAttribute(Uint16Array.from(much, v => Math.round(v * 65535)), 4, true));
  return sleeves;
}

/**
 * The steering wheel, and the driver's arms on it. The hands are part of the wheel: they never slip on it or leave it. The
 * wrist goes where the hand takes it, the elbow finds its own place, and what the hand turns is shared out along the
 * forearm. The joints are those of `scripts/grandprix/arms.py`, for the arm on the car's left.
 */
export function createHands(keep: <T extends { dispose(): void }>(o: T) => T, wheel: THREE.BufferGeometry, sleeves: THREE.BufferGeometry, material: THREE.Material, bending: THREE.Material): { group: THREE.Group; arms: THREE.Object3D; turn(steer: number, glad?: GladPose | null): void } {
  const HUB = new THREE.Vector3(0.335, 0.535, 0);
  /** Along the column, away from the driver. */
  const COLUMN = new THREE.Vector3(Math.cos(0.41888), -Math.sin(0.41888), 0);
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.position.copy(HUB);
  const rim = new THREE.Mesh(wheel, material);
  rim.name = 'steering';
  rim.position.copy(HUB).negate();
  rim.receiveShadow = true;
  pivot.add(rim);
  group.add(pivot);

  const bones = Array.from({ length: 8 + 2 * FINGERS }, () => new THREE.Bone());
  for (const b of bones) b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false;
  const mesh = new THREE.SkinnedMesh(sleeves, bending);
  mesh.bind(keep(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()))), new THREE.Matrix4());
  // The bones move in the car's own space, where the numbers are small and nothing trembles.
  mesh.bindMode = 'detached';
  mesh.frustumCulled = false;
  // Only what it is put in order by: worked out from the arms it would take numbers that the page has let go of.
  mesh.boundingSphere = new THREE.Sphere(HUB.clone(), 0.6);
  // At arm's length one step of the shadow map is as wide as a finger: they are lit without it.
  mesh.receiveShadow = false;
  group.add(mesh);

  const arms = [-1, 1].map((side, k) => {
    const shoulder = new THREE.Vector3(-0.135, 0.545, 0.178 * side);
    const elbow = new THREE.Vector3(ELBOW[0], ELBOW[1], ELBOW[2] * side);
    const wrist = new THREE.Vector3(WRIST[0], WRIST[1], WRIST[2] * side);
    const way = wrist.clone().sub(shoulder).normalize();
    const pole = elbow.clone().sub(shoulder);
    pole.addScaledVector(way, -pole.dot(way)).normalize();
    const [along, thumb, palm] = [LAID.along, LAID.thumb, LAID.palm].map(p => new THREE.Vector3(p[0], p[1], p[2] * side));
    return {
      side, laid: new THREE.Matrix4().makeBasis(along, thumb, palm).transpose(), fingers: createFingers(side as -1 | 1), tips: bones.slice(8 + k * FINGERS, 8 + (k + 1) * FINGERS),
      shoulder, elbow, wrist, pole, bones: bones.slice(k * 4, k * 4 + 4), long: [shoulder.distanceTo(elbow), elbow.distanceTo(wrist)]
    };
  });
  const wrist = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const way = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const swing = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const share = new THREE.Quaternion();
  const REST = new THREE.Quaternion();
  const ONE = new THREE.Vector3(1, 1, 1);
  /** Turned by `q` about a joint that has gone from `a` to `b`. */
  const set = (bone: THREE.Bone, q: THREE.Quaternion, a: THREE.Vector3, b: THREE.Vector3): void => {
    from.copy(a).applyQuaternion(q);
    bone.matrixWorld.compose(to.copy(b).sub(from), q, ONE);
  };
  let was = NaN;
  let rested = false;
  const [free, root] = [new THREE.Quaternion(), new THREE.Vector3()];
  const [along, thumb, palm] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const [axes, spun] = [new THREE.Matrix4(), new THREE.Matrix4()];
  return {
    group,
    arms: mesh,
    turn(steer, glad = null) {
      if (steer === was && !glad && rested) return;
      was = steer;
      rested = !glad;
      pivot.quaternion.setFromAxisAngle(COLUMN, steer * 0.8);
      for (let n = 0; n < 2; n++) {
        const arm = arms[n];
        const up = glad?.arms[n];
        const off = up?.off ?? 0;
        wrist.copy(arm.wrist).sub(HUB).applyQuaternion(pivot.quaternion).add(HUB);
        root.copy(arm.shoulder);
        if (up && off) {
          wrist.lerp(from.set(up.x, up.y, up.z * arm.side), off);
          // Half of an arm in the air is the shoulder's doing: up, forward, and in towards the neck.
          root.add(from.set(0.055, 0.06, -0.018 * arm.side).multiplyScalar(up.lift * off));
        }
        const [a, b] = arm.long;
        way.subVectors(wrist, root);
        const far = Math.min(way.length(), (a + b) * 0.999);
        way.normalize();
        // Out of reach is out of reach.
        wrist.copy(root).addScaledVector(way, far);
        const run = (a * a - b * b + far * far) / (2 * far);
        pole.copy(arm.pole);
        if (up && off) pole.lerp(from.set(up.ex, up.ey, up.ez * arm.side), off);
        pole.addScaledVector(way, -pole.dot(way)).normalize();
        elbow.copy(root).addScaledVector(way, run).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - run * run)));
        swing.setFromUnitVectors(from.subVectors(arm.elbow, arm.shoulder).normalize(), to.subVectors(elbow, root).normalize());
        set(arm.bones[0], swing, arm.shoulder, root);
        way.subVectors(wrist, elbow).normalize();
        free.copy(pivot.quaternion);
        if (up && off) {
          // Off the wheel the hand goes on from the forearm, its palm as near as may be to where it is asked to face, and gives at the wrist.
          palm.set(up.px, up.py, up.pz * arm.side);
          palm.addScaledVector(way, -palm.dot(way)).normalize();
          along.copy(way).multiplyScalar(Math.cos(up.flex)).addScaledVector(palm, Math.sin(up.flex));
          palm.addScaledVector(along, -palm.dot(along)).normalize();
          thumb.crossVectors(palm, along).multiplyScalar(-arm.side);
          along.multiplyScalar(Math.cos(up.side)).addScaledVector(thumb, Math.sin(up.side));
          thumb.crossVectors(palm, along).multiplyScalar(-arm.side);
          free.slerp(twist.setFromRotationMatrix(spun.multiplyMatrices(axes.makeBasis(along, thumb, palm), arm.laid)), off);
        }
        swing.setFromUnitVectors(from.subVectors(arm.wrist, arm.elbow).normalize(), way);
        // What is left of the hand's turn once the forearm has swung, about the forearm itself.
        twist.copy(free).multiply(share.copy(swing).invert());
        const about = twist.x * way.x + twist.y * way.y + twist.z * way.z;
        twist.set(way.x * about, way.y * about, way.z * about, twist.w).normalize();
        set(arm.bones[1], share.copy(REST).slerp(twist, 0.2).multiply(swing), arm.elbow, elbow);
        set(arm.bones[2], share.copy(REST).slerp(twist, 0.75).multiply(swing), arm.wrist, wrist);
        set(arm.bones[3], free, arm.wrist, wrist);
        // On the rim they are shut, whatever the rest of it says.
        arm.fingers(arm.bones[3].matrixWorld, arm.tips, up ? up.open * off : 0, Math.max(up ? up.point * off : 0, 0.55 * (glad?.flick?.[n] ?? 0)), off);
      }
    }
  };
}
/** Where the joints are with the wheel straight, printed by arms.py: forward, up, and out from the middle. */
const ELBOW = [0.0698, 0.3838, 0.2044];
const WRIST = [0.2765, 0.5428, 0.1795];

/** The instruments as a picture, laid across their glass as the driver sees them. */
export function dashUv(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set([(p.getZ(i) - min.z) / (max.z - min.z), (p.getY(i) - min.y) / (max.y - min.y)], i * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Shift lights, revs, gear and speed: liquid crystal and lamps, redrawn a dozen times a second while somebody can `read` them, and left alone otherwise. */
export function createDash({ glass: [dim, lit, pale], revs: shape }: Seat): { texture: THREE.CanvasTexture; show(c: Racer, dt: number, read: boolean): void } {
  const W = 1024;
  const H = 372;
  const sheet = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return [c, c.getContext('2d')!];
  };
  const [canvas, g] = sheet();
  const [still, b] = sheet();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const DARK = '#10160f';
  const GHOST = 'rgba(24,34,20,.075)';
  // Seven bars to a figure, mitred, leaning a little: which are lit for each of the ten.
  const LIT = [0x77, 0x24, 0x5d, 0x6d, 0x2e, 0x6b, 0x7b, 0x25, 0x7f, 0x6f];
  const figure = (q: CanvasRenderingContext2D, n: number, x: number, y: number, w: number, h: number, t: number, ink: string): void => {
    q.save();
    q.transform(1, 0, -0.09, 1, x + 0.09 * (y + h), y);
    q.fillStyle = ink;
    const e = t * 0.09;
    const bar = (x0: number, y0: number, long: number, up: boolean): void => {
      q.save();
      q.translate(x0, y0);
      if (up) q.rotate(Math.PI / 2);
      q.beginPath();
      q.moveTo(e, 0);
      for (const [px, py] of [[t / 2, -t / 2], [long - t / 2, -t / 2], [long - e, 0], [long - t / 2, t / 2], [t / 2, t / 2]]) q.lineTo(px, py);
      q.fill();
      q.restore();
    };
    const m = LIT[n];
    if (m & 1) bar(0, 0, w, false);
    if (m & 2) bar(0, 0, h / 2, true);
    if (m & 4) bar(w, 0, h / 2, true);
    if (m & 8) bar(0, h / 2, w, false);
    if (m & 16) bar(0, h / 2, h / 2, true);
    if (m & 32) bar(w, h / 2, h / 2, true);
    if (m & 64) bar(0, h, w, false);
    q.restore();
  };
  const number = (q: CanvasRenderingContext2D, n: number, places: number, x: number, y: number, w: number, h: number, t: number, ghost: boolean): void => {
    for (let k = 0; k < places; k++) {
      const at = x + (places - 1 - k) * (w + t * 1.75);
      if (ghost) figure(q, 8, at, y, w, h, t, GHOST);
      else if (k === 0 || n >= 10 ** k) figure(q, Math.floor(n / 10 ** k) % 10, at, y, w, h, t, DARK);
    }
  };
  // What never changes: the glass, its shaded edge, the scale and the small print.
  b.fillStyle = '#08090a';
  b.fillRect(0, 0, W, H);
  const [LX, LY, LW, LH] = [22, 18, W - 44, H - 112];
  const glass = b.createLinearGradient(0, LY, 0, LY + LH);
  glass.addColorStop(0, dim);
  glass.addColorStop(0.12, lit);
  glass.addColorStop(1, pale);
  b.fillStyle = glass;
  b.fillRect(LX, LY, LW, LH);
  b.fillStyle = 'rgba(8,14,6,.32)';
  b.fillRect(LX, LY, LW, 5);
  b.fillRect(LX, LY, 4, LH);
  type Spot = [x: number, y: number, w: number, h: number, thick: number];
  const SPEED: Spot = [172, LY + 130, 50, 94, 14];
  const GEAR: Spot = [500, LY + 118, 72, 118, 20];
  const BOOST: Spot = [708, LY + 138, 44, 84, 13];
  const REVS = 46;
  const step = (LW - 44) / REVS;
  // The bars grow as the engine comes on song, or go up in steps, or are one even band.
  const tall = (k: number): number => (shape === 'song' ? 20 + 26 * Math.min(1, (k / REVS) ** 1.5 * 1.25) : shape === 'steps' ? 18 + 9 * Math.min(3, Math.floor((k / REVS) * 4)) : 30);
  const bar = (k: number): [number, number, number, number] => [LX + 22 + k * step, LY + 62 - tall(k), step - (shape === 'band' ? 1.5 : 4), tall(k)];
  b.fillStyle = GHOST;
  for (let k = 0; k < REVS; k++) b.fillRect(...bar(k));
  b.fillStyle = DARK;
  b.textAlign = 'center';
  b.textBaseline = 'alphabetic';
  b.font = '700 21px Arial, sans-serif';
  for (let k = 0; k <= 7; k++) {
    const x = LX + 22 + (k / 7) * (LW - 44);
    b.fillRect(x - 1.5, LY + 65, 3, 7);
    b.fillText(String(k * 2), clamp(x, LX + 26, LX + LW - 26), LY + 91);
  }
  b.font = '700 24px Arial, sans-serif';
  b.fillText('KM/H', 278, LY + LH - 8);
  b.fillText('BOOST', 774, LY + LH - 8);
  // Kept well inside, where neither the rim nor a thumb covers a figure.
  number(b, 0, 3, ...SPEED, true);
  number(b, 0, 1, ...GEAR, true);
  number(b, 0, 2, ...BOOST, true);
  let age = 0;
  let blank = true;
  return {
    texture,
    show(c, dt, read) {
      age += dt;
      if (!blank && (!read || age < 0.08)) return;
      age = 0;
      blank = false;
      const revs = clamp((c.rpm - IDLE) / (REDLINE - IDLE), 0, 1);
      g.drawImage(still, 0, 0);
      for (let k = 0; k < 10; k++) {
        const on = revs > 0.62 + k * 0.036;
        const x = 80 + k * 96;
        const colour = k < 4 ? '#35f06a' : k < 8 ? '#ffc021' : '#ff3524';
        g.fillStyle = '#23262a';
        g.beginPath();
        g.arc(x, 328, 27, 0, 7);
        g.fill();
        if (on) {
          const lit = g.createRadialGradient(x, 328, 2, x, 328, 23);
          lit.addColorStop(0, '#fffef0');
          lit.addColorStop(0.45, colour);
          lit.addColorStop(1, colour);
          g.fillStyle = lit;
        } else g.fillStyle = k < 4 ? '#0c2413' : k < 8 ? '#2b2109' : '#2c0c09';
        g.beginPath();
        g.arc(x, 328, 21, 0, 7);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,.22)';
        g.beginPath();
        g.ellipse(x - 5, 319, 9, 5, -0.4, 0, 7);
        g.fill();
      }
      g.fillStyle = DARK;
      for (let k = 0; k < Math.round(revs * REVS); k++) g.fillRect(...bar(k));
      number(g, Math.round(Math.hypot(c.vx, c.vy) * 3.6), 3, ...SPEED, false);
      if (c.vx < 0.5 && c.pit) {
        // Neutral: an n on the bars there are.
        g.fillStyle = DARK;
        g.font = '900 170px "Arial Narrow", Impact, sans-serif';
        g.textAlign = 'center';
        g.fillText('N', 512, LY + LH - 18);
      } else number(g, c.gear, 1, ...GEAR, false);
      number(g, Math.min(99, Math.round(c.boost * 100)), 2, ...BOOST, false);
      texture.needsUpdate = true;
    }
  };
}

/** What a driver looks at all race, as one team has it. */
export interface Seat extends Taste {
  /** The display: how dark its upper edge is, its glass and how light it is at the foot. */
  glass: [string, string, string];
  /** How the revs are drawn: bars that grow as the engine comes on song, bars in four steps, or one band. */
  revs: 'song' | 'steps' | 'band';
  /** Who made the wheel: the ground, the ring and letters, and the name on its boss. */
  boss: [ground: string, ink: string, name: string];
  /** Said beside the buttons, from the upper left clockwise. */
  says: [string, string, string, string];
  /** What is engraved in the plate. */
  ink: string;
}

/** Those who buy an engine of a kind buy the display that goes with it. */
const DISPLAYS: Record<Team['engine'], Pick<Seat, 'glass' | 'revs'>> = {
  12: { glass: ['#7f9072', '#97a888', '#a2b192'], revs: 'song' },
  10: { glass: ['#8a9094', '#a6adb0', '#b4babb'], revs: 'steps' },
  8: { glass: ['#94815a', '#b39c6c', '#bda879'], revs: 'band' }
};
const BLACK = '#1d1d1f';
const ALLOY = '#8d9094';
const [CREAM, NIGHT] = ['#e8e6df', '#101113'];
/** Three makers of wheels, none of whom there ever was: the plate, what is engraved in it, the boss and the words. */
const WHEELS = {
  setta: { plate: BLACK, ink: CREAM, boss: ['#b5121b', '#efc21a', 'SETTA'], says: ['N', 'O/T', 'B', 'A'] },
  orvia: { plate: ALLOY, ink: NIGHT, boss: ['#111214', '#e9e9e6', 'ORVIA'], says: ['N', 'BOOST', 'P2', 'P1'] },
  tallo: { plate: BLACK, ink: CREAM, boss: ['#e9e6dc', '#1a3f8f', 'TALLO'], says: ['NEUT', 'PUSH', 'II', 'I'] }
} as const satisfies Record<string, { plate: string } & Pick<Seat, 'ink' | 'boss' | 'says'>>;
const BUYS: Record<TeamId, keyof typeof WHEELS> = { albion: 'tallo', didcot: 'orvia', rossa: 'setta', verdant: 'tallo', tyrone: 'orvia', azur: 'setta', emerald: 'orvia', faenza: 'setta' };

export function seatOf(id: TeamId): Seat {
  const team = TEAMS[id];
  const { plate, ink, boss, says } = WHEELS[BUYS[id]];
  // Sewn in whichever of the team's colours shows up on black suede.
  const loud = (c: string): number => {
    const { s, l } = new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 });
    return s * Math.min(1, l * 3) + l * 0.6;
  };
  const thread = [team.base, team.second, team.accent].reduce((a, b) => (loud(b) > loud(a) ? b : a));
  return { ...DISPLAYS[team.engine], thread: new THREE.Color(thread), plate: new THREE.Color(plate), ink, boss: [...boss], says: [...says] };
}

/** What is engraved on the steering wheel's spider (the upper half of the sheet), and its badge. */
export function wheelPrint({ boss: [ground, ring, name], says, ink }: Seat): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d')!;
  // Two tenths of a metre across the sheet.
  const X = (m: number): number => (0.5 + m / 0.2) * 1024;
  const Y = (m: number): number => (0.25 - (m + 0.029) / 0.2) * 1024;
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const say = (s: string, x: number, y: number, h: number): void => {
    g.font = `700 ${h}px "Arial Narrow", Arial, sans-serif`;
    g.fillText(s, X(x), Y(y), 100);
  };
  // The sheet lies as the driver sees it turned about: what stands at +0.044 is under the left thumb.
  say('RADIO', -0.0185, -0.0555, 17);
  say(says[0], -0.0440, 0.0265, 21);
  say(says[1], 0.0440, 0.0265, 21);
  say(says[3], -0.0165, -0.0455, 17);
  say(says[2], 0.0165, -0.0455, 17);
  // The badge, in the lower right quarter.
  g.save();
  g.translate(768, 768);
  for (const [r, colour] of [[250, ground], [232, ring], [214, ground]] as const) {
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.fillStyle = colour;
    g.fill();
  }
  g.fillStyle = ring;
  const slab = (...at: [number, number][]): void => {
    g.beginPath();
    at.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fill();
  };
  if (name === 'SETTA') for (let k = 0; k < 3; k++) slab([-120 + k * 74, 96], [-52 + k * 74, 96], [18 + k * 74, -34], [-50 + k * 74, -34]);
  else if (name === 'TALLO') {
    slab([-104, -30], [104, -30], [104, 8], [-104, 8]);
    slab([-22, 8], [22, 8], [22, 120], [-22, 120]);
  } else {
    // A wheel with its three spokes.
    g.lineWidth = 24;
    g.strokeStyle = ring;
    g.beginPath();
    g.arc(0, 46, 70, 0, 7);
    g.stroke();
    for (const a of [0, Math.PI, Math.PI / 2]) slab(...([[0, -11], [70, -11], [70, 11], [0, 11]] as const).map(([x, y]): [number, number] => [x * Math.cos(a) - y * Math.sin(a), 46 + x * Math.sin(a) + y * Math.cos(a)]));
  }
  g.font = 'italic 900 78px "Arial Black", Impact, sans-serif';
  g.fillText(name, 0, -96, 330);
  g.restore();
  const t = painted(new THREE.CanvasTexture(c));
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
