/**
 * The horde. A marcher is a small posed body in three dimensions (forward,
 * sideways, up), turned to its heading and drawn part by part from the far
 * side to the near, so it walks away as truly as it walks towards. Poses are
 * baked as they are first needed: a heading, a step of the gait, a kind.
 */
import { hash01 } from '../engine';
import type { EnemyKind } from './enemies';
import { INK, TAU, light, mix, oval, poly, sprite, type Ctx, type Sprite } from './paint';

const HEADINGS = 16;
const STEPS = 14;

type P3 = readonly [forward: number, side: number, up: number];

interface Body {
  /** A tapering limb between two joints. */
  limb(a: P3, b: P3, ra: number, rb: number, color: string): void;
  ball(p: P3, r: number, color: string): void;
  /** Joints run together under one outline: a spine, a bent arm, a leg. */
  chain(joints: (readonly [P3, number])[], color: string): void;
  /** A flat plate through three or more points: blades, ears, cloth. */
  plate(points: P3[], color: string): void;
  /** A small mark on the surface, only when that side is showing. */
  mark(p: P3, r: number, color: string): void;
}

/** Collects parts, then paints them far to near, each inked and lit from the right. */
function assemble(c: Ctx, heading: number, tint: number, build: (b: Body) => void) {
  const a = (heading / HEADINGS) * TAU;
  // Ground axes on screen, one unit long along a tile's side.
  const dir = (q: number) => {
    const x = Math.cos(q);
    const y = Math.sin(q);
    return [(x - y) * 0.79, (x + y) * 0.395] as const;
  };
  const f = dir(a);
  const s = dir(a + Math.PI / 2);
  const flat = (p: P3) => [p[0] * f[0] + p[1] * s[0], p[0] * f[1] + p[1] * s[1] - p[2]] as const;
  const depth = (p: P3) => (p[0] * f[1] + p[1] * s[1]) * 2 + p[2] * 0.05;
  const cold = (color: string) => (tint ? mix(color, '#5cb6f2', tint) : color);
  const parts: { z: number; paint: () => void }[] = [];
  const hull = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, color: string) => {
    c.fillStyle = color;
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (l > 0.01) {
      const nx = -(y1 - y0) / l;
      const ny = (x1 - x0) / l;
      poly(c, [[x0 + nx * r0, y0 + ny * r0], [x1 + nx * r1, y1 + ny * r1], [x1 - nx * r1, y1 - ny * r1], [x0 - nx * r0, y0 - ny * r0]]);
      c.fill();
    }
    oval(c, x0, y0, r0, r0);
    oval(c, x1, y1, r1, r1);
  };
  build({
    chain(joints, color) {
      const base = cold(color);
      const at = joints.map(([p, r]) => [...flat(p), r] as const);
      const pass = (tone: string, grow: number, scale: number, shift: number) => {
        for (let i = 0; i < Math.max(1, at.length - 1); i++) {
          const [x0, y0, r0] = at[i];
          const [x1, y1, r1] = at[Math.min(i + 1, at.length - 1)];
          hull(x0 + r0 * shift, y0 - r0 * shift, r0 * scale + grow, x1 + r1 * shift, y1 - r1 * shift, r1 * scale + grow, tone);
        }
      };
      parts.push({
        z: joints.reduce((sum, [p]) => sum + depth(p), 0) / joints.length,
        paint() {
          pass(INK, 0.65, 1, 0);
          pass(mix(base, '#0e1530', 0.42), 0, 1, 0);
          pass(base, 0, 0.78, 0.2);
          if (at[0][2] > 1.3) pass(mix(base, '#eef4ff', 0.3), 0, 0.32, 0.42);
        }
      });
    },
    limb(p, q, rp, rq, color) {
      this.chain([[p, rp], [q, rq]], color);
    },
    ball(p, r, color) {
      this.chain([[p, r]], color);
    },
    plate(points, color) {
      const at = points.map(flat);
      const base = cold(color);
      parts.push({
        z: points.reduce((sum, p) => sum + depth(p), 0) / points.length,
        paint() {
          poly(c, at);
          c.strokeStyle = INK;
          c.lineWidth = 1.3;
          c.lineJoin = 'round';
          c.stroke();
          c.fillStyle = base;
          c.fill();
        }
      });
    },
    mark(p, r, color) {
      const [x, y] = flat(p);
      // Behind the head from here, so not seen.
      if (p[0] * f[1] + p[1] * s[1] < -0.2) return;
      parts.push({
        z: depth(p) + 60,
        paint() {
          c.fillStyle = color;
          oval(c, x, y, r, r);
        }
      });
    }
  });
  parts.sort((p, q) => p.z - q.z).forEach(part => part.paint());
}

/** Two legs swinging in turn, each foot planted for its half of the stride. */
function leg(b: Body, phase: number, side: number, hip: number, stride: number, thick: number, color: string, boot: string, lean = 0) {
  const swing = Math.cos(phase);
  const lift = Math.max(0, Math.sin(phase)) * stride * 0.55;
  const foot: P3 = [swing * stride, side, lift + thick * 0.6];
  const knee: P3 = [swing * stride * 0.45 + stride * 0.28 + lift * 0.3 + lean, side * 1.05, hip * 0.52 + lift * 0.5];
  b.chain([[[lean, side, hip], thick], [knee, thick * 0.84], [foot, thick * 0.66]], color);
  b.limb(foot, [foot[0] + thick * 1.7, side, foot[2] - 0.1], thick * 0.78, thick * 0.62, boot);
}

function goblin(b: Body, phase: number, torch: boolean) {
  const bob = Math.abs(Math.sin(phase)) * 0.9;
  const skin = '#52c06a';
  leg(b, phase, 1.7, 5.2, 3.6, 1.15, '#3d8f52', '#5a3c28');
  leg(b, phase + Math.PI, -1.7, 5.2, 3.6, 1.15, '#3d8f52', '#5a3c28');
  b.limb([-0.4, 0, 5.4 + bob], [0.7, 0, 9.8 + bob], 2.7, 2.9, '#7a5233');
  b.limb([-0.5, 0, 5.8 + bob], [-0.4, 0, 6.2 + bob], 3, 3, '#4a2f20');
  const swing = Math.cos(phase) * 1.8;
  // Off arm swings; the other carries.
  b.chain([[[0.6, 3.2, 9.6 + bob], 1.1], [[0.9 - swing * 0.6, 4.2, 7 + bob], 0.95], [[2.4 - swing, 3.8, 5.8 + bob], 1.05]], skin);
  const hand: P3 = torch ? [4.2, -4, 10.5 + bob] : [3.2, -4, 7.4 + bob];
  b.chain([[[0.6, -3.2, 9.6 + bob], 1.1], [[1.6, -4.4, 7.6 + bob], 0.95], [hand, 1.1]], skin);
  if (torch) {
    b.limb([4, -4, 8.6 + bob], [4.7, -4, 15 + bob], 0.55, 0.9, '#7b5230');
  } else {
    b.limb([-3.4, -4.1, 3.6 + bob], [7.6, -3.8, 12.4 + bob], 0.42, 0.42, '#8b633c');
    b.plate([[7.2, -4.7, 12.6 + bob], [10.8, -3.7, 15 + bob], [7.9, -2.9, 11.9 + bob]], '#c8d6e8');
  }
  // A head too big for it, all ears and nose.
  const head = 14 + bob;
  b.ball([1.4, 0, head], 3.5, skin);
  for (const s of [-1, 1]) {
    b.plate([[0.8, s * 2.8, head + 1.2], [-0.6, s * 8.4, head + 3], [0.6, s * 3, head - 1.6]], s > 0 ? '#3f9f57' : '#4db266');
    b.mark([4.6, s * 1.5, head + 0.7], 1.05, INK);
    b.mark([4.75, s * 1.5, head + 0.7], 0.72, '#ffe45c');
  }
  b.limb([4.2, 0, head - 0.4], [6.6, 0, head - 1.5], 1, 0.55, '#46ab5e');
  b.limb([-0.6, 0, head + 2.4], [1.8, 0, head + 2.8], 2.1, 1.7, '#6b4a2c');
}

function warg(b: Body, phase: number) {
  // A bounding run: hind pair and fore pair out of step, spine flexing.
  const flex = Math.sin(phase) * 1.1;
  const fur = '#f08a38';
  const deep = '#b3541f';
  const paw = (x: number, side: number, q: number, hip: number) => {
    const swing = Math.cos(q);
    const lift = Math.max(0, Math.sin(q)) * 2.6;
    const foot: P3 = [x + swing * 5.2, side, 0.8 + lift];
    const knee: P3 = [x + swing * 1.8 + (x < 0 ? -1.4 : 0.9), side, hip * 0.5 + lift * 0.6];
    b.chain([[[x, side * 0.85, hip], 1.9], [knee, 1.05], [foot, 0.72]], x < 0 ? '#d9742c' : fur);
    b.limb(foot, [foot[0] + 1.3, side, foot[2]], 0.8, 0.6, '#3a2320');
  };
  paw(-5.4, 1.9, phase, 6.6 + flex);
  paw(-5.4, -1.9, phase + 0.7, 6.6 + flex);
  paw(4, 1.9, phase + Math.PI, 6.8 - flex);
  paw(4, -1.9, phase + Math.PI + 0.7, 6.8 - flex);
  b.limb([-6.4, 0, 8.4 + flex], [-10, 0, 10 + flex * 1.4], 1.4, 1.6, deep);
  b.limb([-10, 0, 10 + flex * 1.4], [-13.4, 0, 9.4 + flex * 2], 1.6, 0.5, '#ffd9a0');
  // Mane bristling along the shoulders.
  for (let i = 0; i < 4; i++) b.plate([[4.6 - i * 2.2, 0.9, 10.6 - flex * 0.8], [2.4 - i * 2.4, 0, 14 - i * 0.7 - flex * 0.8], [2.8 - i * 2.2, -0.9, 10.2 - flex * 0.6]], '#7a3216');
  const hz = 11.4 - flex * 0.9;
  b.chain([[[-5.4, 0, 7.6 + flex], 2.7], [[-0.6, 0, 8 - flex * 0.2], 2.4], [[4.2, 0, 8.6 - flex], 3.3], [[7.4, 0, hz - 0.6], 2.5], [[9.3, 0, hz + 0.3], 2.55]], fur);
  b.limb([10.8, 0, hz - 0.2], [14, 0, hz - 0.9], 1.45, 0.95, '#f6b06c');
  b.limb([10.6, 0, hz - 1.7], [13, 0, hz - 2.5], 0.8, 0.5, '#7a2230');
  b.mark([14.6, 0, hz - 0.5], 0.7, INK);
  for (const s of [-1, 1]) {
    b.plate([[8.4, s * 1.1, hz + 2], [7, s * 2.4, hz + 6.2], [7.2, s * 2.6, hz + 1.2]], deep);
    b.mark([11, s * 1.4, hz + 0.9], 0.85, INK);
    b.mark([11.1, s * 1.4, hz + 0.9], 0.55, '#fff27a');
  }
}

function ogre(b: Body, phase: number) {
  const roll = Math.sin(phase) * 1.1;
  const bob = Math.abs(Math.sin(phase)) * 1.1;
  const hide = '#9a78e0';
  leg(b, phase, 3.3, 8.2, 4.2, 2.3, '#7c5cc4', '#2f2a44');
  leg(b, phase + Math.PI, -3.3, 8.2, 4.2, 2.3, '#7c5cc4', '#2f2a44');
  b.limb([-0.6, roll * 0.3, 9 + bob], [0.8, roll, 15.6 + bob], 5.6, 6.4, hide);
  b.limb([-0.8, 0, 8.6 + bob], [-0.6, 0, 9 + bob], 5.8, 5.8, '#4a3a5c');
  b.plate([[4.6, 2.2, 9 + bob], [4.6, -2.2, 9 + bob], [5 + Math.cos(phase), 0, 3.6 + bob]], '#6e4a34');
  b.limb([3.4, roll * 0.6, 12 + bob], [4.2, roll * 0.6, 14 + bob], 3.3, 3, '#b79cf0');
  const swing = Math.cos(phase) * 2.6;
  for (const s of [-1, 1]) {
    const q = s > 0 ? -swing : swing * 0.4;
    const elbow: P3 = [1.5 + q * 0.6, s * 8.6 + roll, 11 + bob];
    const fist: P3 = [4 + q, s * 8.4 + roll, 6.6 + bob];
    b.chain([[[0.8, s * 6.6 + roll, 17 + bob], 2.7], [elbow, 2.2], [fist, 2.6]], hide);
    if (s < 0) {
      // A tree trunk of a club, over the shoulder side, studded.
      b.limb([3.2 + q, -8.4 + roll, 6 + bob], [9.6 + q * 0.6, -8.8 + roll, 17 + bob], 1.1, 2.7, '#7c5534');
      for (let i = 0; i < 3; i++) b.mark([8.6 + q * 0.6 + i * 0.7, -7.2 + roll - i * 1.2, 13.6 + i * 2 + bob], 0.8, '#d6dfec');
    }
    // Iron over each shoulder, with a spike.
    b.limb([0.6, s * 6.8 + roll, 18.4 + bob], [0.8, s * 7.6 + roll, 17.6 + bob], 3.4, 3, '#6c768c');
    b.limb([0.6, s * 8.2 + roll, 20 + bob], [0.4, s * 10.4 + roll, 23.6 + bob], 1.1, 0.2, '#d6dfec');
  }
  const head: P3 = [4.6, roll * 1.3, 20 + bob];
  b.ball(head, 4, hide);
  b.limb([7, roll * 1.3, 18 + bob], [7.4, roll * 1.3, 17.8 + bob], 2.7, 2.5, '#b79cf0');
  for (const s of [-1, 1]) {
    b.limb([4.4, roll * 1.3 + s * 3.2, 22.4 + bob], [5, roll * 1.3 + s * 6.6, 24 + bob], 1.4, 1, '#e8dcc2');
    b.limb([5, roll * 1.3 + s * 6.6, 24 + bob], [6.8, roll * 1.3 + s * 7, 27.4 + bob], 1, 0.2, '#fff6de');
    b.limb([9.2, roll * 1.3 + s * 1.7, 17 + bob], [9.8, roll * 1.3 + s * 2, 19.6 + bob], 0.62, 0.2, '#fff6de');
    b.mark([8.4, roll * 1.3 + s * 1.7, 21 + bob], 1.15, INK);
    b.mark([8.6, roll * 1.3 + s * 1.7, 20.9 + bob], 0.72, '#ffe14d');
  }
}

function warlord(b: Body, phase: number) {
  const roll = Math.sin(phase) * 0.9;
  const bob = Math.abs(Math.sin(phase)) * 1.2;
  const skin = '#e0483e';
  const iron = '#4a4154';
  leg(b, phase, 4, 12.5, 5.6, 2.8, iron, '#1d1826');
  leg(b, phase + Math.PI, -4, 12.5, 5.6, 2.8, iron, '#1d1826');
  // A cloak that drags and swings behind the step.
  const drag = Math.cos(phase * 2) * 1.2;
  b.plate([[-3, 7.4 + roll, 26 + bob], [-3, -7.4 + roll, 26 + bob], [-9.5 - drag, -8.4, 4], [-8 + drag, -3.4, 2.4], [-10 - drag, 0, 3.6], [-8 + drag, 3.4, 2.4], [-9.5 - drag, 8.4, 4]], '#7a1524');
  b.limb([-0.4, roll * 0.4, 13.6 + bob], [0.6, roll, 23 + bob], 5.8, 7.2, iron);
  b.limb([3.6, roll * 0.7, 17 + bob], [4.6, roll * 0.8, 22 + bob], 3.4, 4, '#6a5f78');
  b.mark([8.2, roll * 0.8, 20.6 + bob], 1.9, '#ffb13d');
  b.mark([8.4, roll * 0.8, 20.8 + bob], 1, '#fff2b8');
  b.limb([-0.6, 0, 12.8 + bob], [-0.4, 0, 13.2 + bob], 6.1, 6.1, '#c98c36');
  b.plate([[5.2, 2.6, 12.6 + bob], [5.2, -2.6, 12.6 + bob], [5.8 + drag, -1.8, 4.6], [5.8 + drag, 1.8, 4.6]], '#a51f30');
  const swing = Math.cos(phase) * 2.4;
  for (const s of [-1, 1]) {
    const q = s > 0 ? -swing : swing * 0.3;
    const elbow: P3 = [2 + q * 0.6, s * 10.4 + roll, 17 + bob];
    const fist: P3 = [5.6 + q, s * 9.8 + roll, 13 + bob];
    b.chain([[[0.6, s * 8 + roll, 24.6 + bob], 3], [elbow, 2.5], [fist, 2.7]], skin);
    b.limb([elbow[0] * 0.5 + fist[0] * 0.5, s * 10.1 + roll, 15 + bob], fist, 3, 2.7, iron);
    if (s < 0) {
      // The great axe: a haft across him and two crescents of steel.
      b.limb([0.4 + q, -9.6 + roll, 4.4 + bob], [10.2 + q, -10.2 + roll, 30 + bob], 0.9, 0.9, '#6d4326');
      const ax = 9.4 + q;
      const ay = -10.2 + roll;
      const az = 28 + bob;
      b.plate([[ax + 1, ay, az + 2.4], [ax + 5.4, ay, az + 5.6], [ax + 8, ay, az - 1], [ax + 5, ay, az - 7], [ax - 0.4, ay, az - 3]], '#dfe8f6');
      b.plate([[ax - 0.4, ay, az + 2], [ax - 4.6, ay, az + 5.4], [ax - 7.4, ay, az + 0.6], [ax - 5.6, ay, az - 4.6], [ax - 1.4, ay, az - 2.6]], '#9fb0c8');
    }
    b.limb([0.4, s * 8.2 + roll, 26.4 + bob], [0.8, s * 9.8 + roll, 25 + bob], 4.2, 3.6, '#5c5269');
    for (const k of [0, 1]) b.limb([0.4 - k * 2, s * (9 + k) + roll, 29 + bob], [-0.4 - k * 2.4, s * (12 + k) + roll, 34 - k * 2 + bob], 1.3, 0.2, '#e4c98d');
  }
  const h = 31 + bob;
  b.ball([3.4, roll * 1.2, h], 4.6, skin);
  b.limb([5.8, roll * 1.2, h - 2.2], [6.6, roll * 1.2, h - 2.6], 3, 2.6, '#c23a34');
  b.limb([7.4, roll * 1.2, h - 4], [7.2, roll * 1.2, h - 7.4], 1.7, 0.5, '#2a1620');
  for (const s of [-1, 1]) {
    b.limb([3, roll * 1.2 + s * 3.8, h + 1.8], [2.4, roll * 1.2 + s * 8, h + 3.2], 1.8, 1.4, '#d9c7a4');
    b.limb([2.4, roll * 1.2 + s * 8, h + 3.2], [3.4, roll * 1.2 + s * 9.4, h + 9], 1.4, 0.25, '#fff3d6');
    b.mark([7.8, roll * 1.2 + s * 1.9, h + 0.6], 1.4, INK);
    b.mark([8, roll * 1.2 + s * 1.9, h + 0.5], 0.95, '#ffe14d');
    b.limb([8.6, roll * 1.2 + s * 1.5, h - 3.6], [9, roll * 1.2 + s * 1.7, h - 1.2], 0.55, 0.2, '#fff6de');
  }
  // The crown.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const p = (q: number, r: number, u: number): P3 => [3.2 + Math.cos(q) * r, roll * 1.2 + Math.sin(q) * r, h + u];
    b.plate([p(a - 0.4, 3.9, 3), p(a, 4.5, 7.6 + (i % 2)), p(a + 0.4, 3.9, 3)], i % 2 ? '#ffd257' : '#f0ab2f');
  }
}

const KINDS: Record<EnemyKind, { build: (b: Body, phase: number, torch: boolean) => void; box: [number, number, number, number]; /** Radians of gait to a tile walked. */ pace: number; shadow: [number, number]; top: number }> = {
  scout: { build: goblin, box: [40, 36, 20, 28], pace: 9.4, shadow: [5.6, 2.8], top: 21 },
  sprinter: { build: warg, box: [46, 36, 23, 25], pace: 6.6, shadow: [9.5, 4.2], top: 20 },
  brute: { build: ogre, box: [50, 50, 25, 38], pace: 8, shadow: [9, 4.5], top: 32 },
  warlord: { build: warlord, box: [70, 66, 35, 52], pace: 6, shadow: [13, 6.4], top: 46 }
};

const cache = new Map<string, Sprite>();
function pose(kind: EnemyKind, heading: number, step: number, chilled: boolean, torch: boolean): Sprite {
  const key = `${kind}${heading}.${step}${chilled ? 'c' : ''}${torch ? 't' : ''}`;
  let art = cache.get(key);
  if (!art) {
    const { build, box } = KINDS[kind];
    art = sprite(...box, c => assemble(c, heading, chilled ? 0.62 : 0, b => build(b, (step / STEPS) * TAU, torch)));
    cache.set(key, art);
  }
  return art;
}

export interface MarcherLook {
  kind: EnemyKind;
  id: number;
  /** Tiles walked, which is what moves its legs. */
  walked: number;
  /** Ground direction in tiles, already eased through a corner. */
  angle: number;
  chilled: boolean;
}

const carriesTorch = (look: MarcherLook) => look.kind === 'scout' && look.id % 4 === 1;

export const marcherTop = (kind: EnemyKind) => KINDS[kind].top;

function frameOf(look: MarcherLook): Sprite {
  const turn = ((Math.round((look.angle / TAU) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS;
  const gait = look.walked * KINDS[look.kind].pace + hash01(look.id, 801) * TAU;
  const step = Math.floor((((gait / TAU) % 1) + 1) * STEPS) % STEPS;
  return pose(look.kind, turn, step, look.chilled, carriesTorch(look));
}

/** The light a marcher throws on the road; under every figure, so drawn first. */
export function drawMarcherGlow(c: Ctx, x: number, y: number, t: number, look: MarcherLook) {
  if (carriesTorch(look)) light(c, x, y, 26, 14, '#ff9a3d', 0.5 + 0.08 * Math.sin(t * 11 + look.id));
  if (look.kind === 'warlord') light(c, x, y, 40, 21, '#ff3b2a', 0.6 + 0.1 * Math.sin(t * 4 + look.id));
}

export function drawMarcher(c: Ctx, x: number, y: number, t: number, look: MarcherLook) {
  const { shadow } = KINDS[look.kind];
  c.fillStyle = 'rgba(4, 8, 18, 0.5)';
  c.beginPath();
  c.ellipse(x - shadow[0] * 0.45, y + 1.2, shadow[0] * 1.15, shadow[1], -0.2, 0, TAU);
  c.fill();
  if (look.chilled) {
    // Ice taking hold round its feet.
    c.fillStyle = 'rgba(184, 232, 255, 0.5)';
    oval(c, x, y + 1, shadow[0] * 1.2, shadow[1] * 1.15);
  }
  frameOf(look).draw(c, x, y);
  if (carriesTorch(look)) {
    // The flame sits at the torch's head: forward 4.8, to its left, 16 up.
    const f = (q: number) => [(Math.cos(q) - Math.sin(q)) * 0.79, (Math.cos(q) + Math.sin(q)) * 0.395] as const;
    const step = Math.round((look.angle / TAU) * HEADINGS) * (TAU / HEADINGS);
    const [ax, ay] = f(step);
    const [bx, by] = f(step + Math.PI / 2);
    const fx = x + ax * 4.8 - bx * 4;
    const fy = y + ay * 4.8 - by * 4 - 16.4;
    light(c, fx, fy, 13, 13, '#ff9a3d', 0.75);
    for (const [r, tall, color] of [[1.9, 5.4, '#ff7a2a'], [1.2, 3.8, '#ffd45e'], [0.6, 2, '#fffbe0']] as const) {
      const lick = Math.sin(t * 13 + look.id) * r * 0.5;
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(fx - r, fy);
      c.quadraticCurveTo(fx - r, fy - tall * 0.5, fx + lick, fy - tall);
      c.quadraticCurveTo(fx + r, fy - tall * 0.5, fx + r, fy);
      c.quadraticCurveTo(fx, fy + r * 1.3, fx - r, fy);
      c.fill();
    }
  }
  if (look.chilled) {
    const top = KINDS[look.kind].top;
    for (let i = 0; i < 5; i++) {
      const f = (t * 0.9 + i / 5 + hash01(look.id, 802)) % 1;
      const sx = x + (hash01(i, 803 + (look.id % 7)) - 0.5) * shadow[0] * 2.4 + Math.sin(t * 3 + i) * 1.2;
      const sy = y - top * (1 - f) * 0.95;
      c.fillStyle = `rgba(232, 248, 255, ${Math.sin(f * Math.PI)})`;
      poly(c, [[sx, sy - 1.3], [sx + 1, sy], [sx, sy + 1.3], [sx - 1, sy]]);
      c.fill();
    }
  }
}

/** A marcher going down: knocked over the way it was facing, sinking into light. `f` runs 0 to 1. */
export function drawFallen(c: Ctx, x: number, y: number, f: number, look: MarcherLook) {
  const away = Math.cos(look.angle) - Math.sin(look.angle) >= 0 ? -1 : 1;
  const drop = Math.min(1, f * 2.6);
  c.save();
  c.globalAlpha = Math.min(1, (1 - f) * 1.8);
  c.translate(x, y - Math.sin(drop * Math.PI) * 5);
  c.rotate(away * drop * drop * 1.45);
  c.scale(1, 1 - drop * 0.25);
  frameOf(look).draw(c, 0, 0);
  c.restore();
}
