/**
 * The driver's fingers, which are modelled closed round the wheel: three bones to each of them, found by where a corner of the glove
 * is, so that a hand can let go, lie flat or hold up one of them. The joints are printed by `scripts/grandprix/arms.py`'s own sums, for the
 * hand on the car's left: ahead, up, and out from the middle, the thumb first and the tip last.
 */
import * as THREE from 'three';

type P3 = readonly [number, number, number];
const JOINTS: readonly (readonly P3[])[] = [
  [[0.3163, 0.5712, 0.1693], [0.2957, 0.5934, 0.1529], [0.3259, 0.5878, 0.1263], [0.3389, 0.5905, 0.0987]],
  [[0.3863, 0.5753, 0.1519], [0.3824, 0.5774, 0.1234], [0.3779, 0.5783, 0.0978], [0.3497, 0.5741, 0.0915]],
  [[0.3874, 0.5462, 0.1555], [0.3688, 0.5498, 0.1225], [0.3512, 0.5548, 0.0987], [0.3343, 0.5586, 0.0745]],
  [[0.3812, 0.5246, 0.156], [0.3608, 0.5305, 0.1303], [0.3462, 0.5369, 0.108], [0.3303, 0.5415, 0.0836]],
  [[0.3699, 0.5041, 0.1509], [0.355, 0.5091, 0.1335], [0.3443, 0.5134, 0.1205], [0.3327, 0.5176, 0.1024]]
];
const WRIST: P3 = [0.2765, 0.5428, 0.1795];
/** The hand as it lies on the wheel: along it, towards the thumb and out of the palm. */
export const LAID = { along: [0.9769, 0.0299, -0.2114], thumb: [-0.016, 0.9976, 0.0673], palm: [-0.2129, 0.0624, -0.9751] } as const;
/** Which way each points when it is straight, along the hand, towards the thumb and out of the palm. */
const STRAIGHT: readonly P3[] = [[0.6, 0.78, 0.18], [0.99, 0.1, 0.06], [1, 0.005, 0.05], [0.99, -0.09, 0.06], [0.97, -0.21, 0.08]];
/** And which way each of its three goes in a fist, with nothing in it: the thumb across the others. */
const SHUT: readonly (readonly P3[])[] = [
  [[0.75, 0.1, 0.65], [0.35, -0.5, 0.79], [0.0, -0.98, 0.2]],
  ...[0.03, 0, -0.03, -0.08].map((s): readonly P3[] => [[0.12, s, 0.99], [-0.98, s, 0.2], [-0.2, s, -0.98]])
];
/** Bones to a hand. */
export const FINGERS = 15;

/** Which bone of the hand, 0 to 14, or -1 for the hand itself, a corner goes with, the one it shares it with and how much of it is the first one's. */
export function boneOf(x: number, y: number, out: number): [number, number, number] {
  let least = 9;
  let got: [number, number, number] = [-1, -1, 1];
  const near = (a: P3, b: P3): [number, number] => {
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const u = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (out - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)));
    return [Math.hypot(x - a[0] - dx * u, y - a[1] - dy * u, out - a[2] - dz * u), u];
  };
  JOINTS.forEach((joints, f) => {
    const [palm] = near(WRIST, joints[0]);
    if (palm - 0.004 < least) [least, got] = [palm - 0.004, [-1, -1, 1]];
    for (let k = 0; k < 3; k++) {
      const [d, u] = near(joints[k], joints[k + 1]);
      if (d >= least) continue;
      least = d;
      const own = f * 3 + k;
      // Skin goes with both sides of a joint for a third of the way from it.
      got = u < 0.33 ? [own, k ? own - 1 : -1, 0.5 + u * 1.5] : u > 0.67 && k < 2 ? [own, own + 1, 0.5 + (1 - u) * 1.5] : [own, own, 1];
    }
  });
  return got;
}

/** Lays the fingers of one hand, whose own bone is `hand`: each from shut (0) to straight (1), the first of them by `point` where that is more, and shut round the wheel or, by `fist`, with nothing in them. `side` is -1 for the left. */
export function createFingers(side: -1 | 1): (hand: THREE.Matrix4, bones: readonly THREE.Bone[], open: number, point: number, fist: number) => void {
  const V = (p: P3): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2] * side);
  const axes = [LAID.along, LAID.thumb, LAID.palm].map(V);
  const joints = JOINTS.map(list => list.map(V));
  const inHand = (p: P3): THREE.Vector3 => axes.reduce((v, a, k) => v.addScaledVector(a, p[k]), new THREE.Vector3()).normalize();
  const goal = STRAIGHT.map(inHand);
  const ways = joints.map(list => list.slice(1).map((p, k) => p.clone().sub(list[k])));
  // The turn each has to make on the whole of its way to being straight: about one axis, or a finger would swing out sideways half way.
  const turns = ways.map((list, f) => list.map(w => new THREE.Quaternion().setFromUnitVectors(w.clone().normalize(), goal[f])));
  const shuts = ways.map((list, f) => list.map((w, k) => new THREE.Quaternion().setFromUnitVectors(w.clone().normalize(), inHand(SHUT[f][k]))));
  const NONE = new THREE.Quaternion();
  const ONE = new THREE.Vector3(1, 1, 1);
  const [q, at, from, m] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];
  return (hand, bones, open, point, fist) => {
    for (let f = 0; f < 5; f++) {
      const by = Math.min(1.05, Math.max(0, f === 1 ? Math.max(open, point) : f ? open : open * (1 - 0.8 * point)));
      at.copy(joints[f][0]);
      for (let k = 0; k < 3; k++) {
        q.copy(NONE).slerp(shuts[f][k], fist).slerp(turns[f][k], by);
        from.copy(joints[f][k]).applyQuaternion(q);
        m.compose(from.subVectors(at, from), q, ONE);
        bones[f * 3 + k].matrixWorld.multiplyMatrices(hand, m);
        at.add(from.copy(ways[f][k]).applyQuaternion(q));
      }
    }
  };
}
