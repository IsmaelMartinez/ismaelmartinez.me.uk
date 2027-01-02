/**
 * An arm moves as one with somebody in it does: the elbow comes round no faster than an elbow can, the hand goes past its own shoulder and not through it,
 * and one that has nothing to do hangs and swings like a hand rather than a paddle on a string.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createTroupe, loadShapes, type Figure, type Pose, type P3 } from '../../src/games/grandprix/gl/figure';

const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R'] as const;
let figure: Figure;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => undefined), set: () => true }), width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, takes: {} as Figure['takes'], most: 1e9 };
});

const dt = 1 / 60;
const stand: Pose = { x: 0, y: 0, z: 0, a: 0, hip: 0.93, lean: 0.03, step: 0, run: 0, left: null, right: null };
/** Where the right shoulder, elbow and wrist were in each picture, the way the hand went on from the wrist, and what the trunk and a foot were at. Ahead is +x. */
interface Frame { s: THREE.Vector3; e: THREE.Vector3; w: THREE.Vector3; hand: THREE.Vector3; hips: THREE.Vector3; neck: THREE.Vector3; across: THREE.Vector3; foot: THREE.Vector3; girdle: THREE.Vector3 }
function film(long: number, script: (t: number) => Partial<Pose>): Frame[] {
  const people = createTroupe(figure, 1);
  const grey = new THREE.Color(0.2, 0.2, 0.2);
  people.wear(0, grey, grey, grey, 0);
  const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
  ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
  const store = s.uniforms.bones.value.image.data as Float32Array;
  const moved = (bone: (typeof BONES)[number], p: THREE.Vector3): THREE.Vector3 => {
    const o = BONES.indexOf(bone) * 12;
    return new THREE.Vector3(...([0, 4, 8].map(r => store[o + r] * p.x + store[o + r + 1] * p.y + store[o + r + 2] * p.z + store[o + r + 3]) as P3));
  };
  const joint = (bone: (typeof BONES)[number]): THREE.Vector3 => moved(bone, figure.rest[bone].from);
  const out: Frame[] = [];
  for (let t = 0; t < long; t += dt) {
    people.pose(0, { ...stand, dt, ...script(t) });
    const w = joint('hand.R');
    // The right shoulder as the chest sees it, so that whatever the trunk does is left out.
    const [o, i, j, k] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]].map(p => moved('chest', new THREE.Vector3(...p)));
    const girdle = joint('upper.R').applyMatrix4(new THREE.Matrix4().makeBasis(i.sub(o), j.sub(o), k.sub(o)).setPosition(o).invert());
    out.push({ s: joint('upper.R'), e: joint('fore.R'), w, hand: moved('hand.R', new THREE.Vector3(0, figure.rest['hand.R'].long, 0).applyMatrix4(figure.rest['hand.R'].back.clone().invert())).sub(w).normalize(),
      hips: joint('hips'), neck: joint('head'), across: joint('upper.R').sub(joint('upper.L')), foot: joint('foot.L'), girdle });
  }
  people.dispose();
  return out;
}
const degrees = (a: THREE.Vector3, b: THREE.Vector3): number => (a.angleTo(b) * 180) / Math.PI;
/** Both hands straight up over the head, and down again. */
const raise = (): Frame[] => film(4, t => (t > 0.5 && t < 2.2 ? { right: [0.12, 1.96, 0.26], left: [0.12, 1.96, -0.26], grip: 1 } : {}));

describe('a hand on its way from one thing to another', () => {
  it('goes round its own shoulder, no quicker than an arm, and quickest half way', () => {
    const f = raise();
    const from = f.map(p => p.w.clone().sub(p.s));
    const speed = from.map((w, k) => (k ? w.distanceTo(from[k - 1]) / dt : 0));
    const upper = f.map((p, k) => (k ? degrees(p.e.clone().sub(p.s), f[k - 1].e.clone().sub(f[k - 1].s)) / dt : 0));
    expect(Math.max(...speed)).toBeLessThan(3);
    expect(Math.max(...upper)).toBeLessThan(900);
    expect(Math.min(...from.map(w => w.length()))).toBeGreaterThan(0.25);
    // A bell of speed and not a jerk: the quickest of the way up comes a good third into it.
    const top = from.reduce((best, w, k) => (k < 100 && w.y > from[best].y ? k : best), 30);
    const start = speed.findIndex((v, k) => k > 25 && v > 0.05);
    const peak = speed.reduce((best, v, k) => (k >= 30 && k <= top && v > speed[best] ? k : best), 30);
    expect((peak - start) / (top - start)).toBeGreaterThan(0.3);
    expect((peak - start) / (top - start)).toBeLessThan(0.65);
  });
  it('never folds up on to its shoulder for a thing that comes back to meet it', () => {
    // Off to something far away, which is most of the way back at the shoulder before the hand is half way there.
    const near: P3 = [0.24, 1.5, 0.2];
    const far: P3 = [0.1, 1.9, 0.6];
    const f = film(2, t => ({ right: t < 1 ? near : t < 1.05 ? far : (far.map((x, i) => x + (near[i] - x) * Math.min(1, (t - 1.05) * 4)) as P3) }));
    expect(Math.min(...f.slice(60).map(p => p.w.distanceTo(p.s)))).toBeGreaterThan(0.1);
  });
});

describe('an elbow', () => {
  it('comes round to its new place and does not leap there, for a hand that hardly moves', () => {
    // Small circles close in front of the shoulder, where the side the elbow would like to be on changes all the time.
    const f = film(3, t => ({ right: [0.04 * Math.sin(t * 2.5), 1.5 + 0.04 * Math.cos(t * 2.5), 0.1] }));
    const moved = f.slice(60).map((p, k) => {
      const was = f[k + 59];
      return { w: p.w.clone().sub(p.s).distanceTo(was.w.clone().sub(was.s)), e: p.e.clone().sub(p.s).distanceTo(was.e.clone().sub(was.s)) };
    });
    expect(Math.max(...moved.filter(m => m.w < 0.01).map(m => m.e))).toBeLessThan(0.05);
  });
  it('makes haste out of the ribs when coming round would leave it in them', () => {
    // From a hand out to the side to one in front of the middle: the side the elbow was on takes it through the body on the way.
    const f = film(2, t => ({ right: t < 1 ? [-0.1, 1.4, 0.45] : [0.25, 1.35, 0] }));
    // Ahead and across from the middle of the chest, in half widths of it.
    const deep = f.slice(60).flatMap(p => [p.e, p.e.clone().lerp(p.w, 0.4)]).filter(q => q.y > 1.05 && q.y < 1.4).map(q => Math.hypot(q.z / 0.17, q.x / 0.13));
    expect(Math.min(...deep)).toBeGreaterThan(1);
  });
  it('is not held out of a chest that is not there, up behind the head', () => {
    const f = film(1.5, () => ({ right: [-0.1, 1.7, 0.1] }));
    expect(f[f.length - 1].e.y).toBeLessThan(1.55);
  });
});

describe('a hand with nothing to do', () => {
  it('bends a little at the wrist', () => {
    const f = film(1, () => ({}));
    const at = f[f.length - 1];
    expect(degrees(at.w.clone().sub(at.e), at.hand)).toBeGreaterThan(8);
  });
  it('swings behind the shoulder as well as before it at a walk', () => {
    const swing = film(3, t => ({ x: Math.max(0, t - 0.3) * 1.25, run: t > 0.3 ? 0.2 : 0 })).slice(90).map(p => (Math.atan2(p.w.x - p.s.x, p.s.y - p.w.y) * 180) / Math.PI);
    expect(Math.min(...swing)).toBeLessThan(-4);
    expect(Math.max(...swing)).toBeGreaterThan(6);
  });
});

describe('the trunk behind the arms', () => {
  it('is under way before the hands, gives at the knees, and ends up leaning back under them', () => {
    const f = raise();
    // The hands are asked for half a second in.
    const ahead = f.map(p => p.neck.x - f[29].neck.x);
    const started = ahead.findIndex((x, k) => k >= 30 && Math.abs(x) > 0.02);
    const wrist = f.findIndex((p, k) => k >= 30 && p.w.y - f[29].w.y > 0.1);
    expect(started).toBeGreaterThan(0);
    expect(started).toBeLessThan(wrist - 5);
    expect(Math.max(...ahead)).toBeGreaterThan(0.05);
    expect(Math.min(...ahead.slice(90, 130))).toBeLessThan(-0.035);
    expect(f[29].hips.y - Math.min(...f.map(p => p.hips.y))).toBeGreaterThan(0.04);
    // And all without a jump, or a foot shifted.
    expect(Math.max(...f.slice(30).map((p, k) => p.neck.distanceTo(f[k + 29].neck) / dt))).toBeLessThan(1.5);
    expect(Math.max(...f.slice(30).map(p => p.foot.distanceTo(f[29].foot)))).toBeLessThan(0.005);
  });
  it('turns with a hand put out, that shoulder going with it', () => {
    const f = film(2, t => (t > 0.5 ? { right: [0.55, 1.35, 0.2] } : {}));
    expect(f[f.length - 1].across.x - f[29].across.x).toBeGreaterThan(0.08);
    expect(f[f.length - 1].girdle.z - f[29].girdle.z).toBeGreaterThan(0.03);
  });
  it('is left alone by hands that are at work on something', () => {
    const f = film(2.5, t => (t > 0.5 ? { right: [0.12, 1.96, 0.26], flat: true } : {}));
    expect(Math.max(...f.slice(30).map(p => Math.abs(p.neck.x - f[29].neck.x)))).toBeLessThan(0.01);
    expect(Math.max(...f.slice(30).map(p => Math.abs(p.hips.y - f[29].hips.y)))).toBeLessThan(0.005);
  });
});
