/**
 * What a car meets at the edge of a circuit: steel rail and stacks of tyres. There are kilometres of both, and they were half of all
 * the corners a phone had to keep, so a rail is one flat strip whose beams and folds its shader works out, and a stack is one shape
 * that the card draws wherever there is one.
 */
import * as THREE from 'three';
import { Soup, type V3 } from './build';
import { drained } from './slim';

/** The top of a rail over its foot, and how far in front of the line of the wall the strip stands: about as far as the crests of its beams would. */
export const RAIL_TOP = 0.98;
export const RAIL_OUT = -0.01;
/** Metres from one upright behind it to the next, which is also the length of a beam. */
export const LENGTH = 4;

/** A length of rail between two points at its foot, `from` and `to` metres along, `high` how much of its height is left at either end. `way` is towards the road. */
export function railing(soup: Soup, a: V3, b: V3, from: number, to: number, way: [V3, V3], high: [number, number] = [1, 1]): void {
  // A shape turns its normals to the way its corners go round, and the shader tells the front of a rail by them: from the end that has the road on that side.
  // By both ends together, since round a tight bend one of them alone may face the other way.
  const turned = (a[2] - b[2]) * (way[0][0] + way[1][0]) + (b[0] - a[0]) * (way[0][2] + way[1][2]) < 0;
  const [p, q, u, v, m, n, k, l] = turned ? [b, a, to, from, way[1], way[0], high[1], high[0]] : [a, b, from, to, way[0], way[1], high[0], high[1]];
  soup.quad(p, q, [q[0], q[1] + RAIL_TOP * l, q[2]], [p[0], p[1] + RAIL_TOP * k, p[2]], [1, 1, 1], 0.5, 0.7,
    [u, 0, v, 0, v, RAIL_TOP, u, RAIL_TOP], [m, n, n, m]);
}

/**
 * The pattern of a rail, for the fragment shader: `at` is metres along and up. Three beams, each with two crests and a groove between, a dark
 * seam where one lies over the next, and the uprights on its other side. What is thinner than a pixel is given as much of it as it covers, and folds
 * that are too fine to be seen leave an even sheet, a little darker for what lies in the grooves: lit one by one they break up into dashes that crawl.
 */
export const RAILS = /* glsl */ `
  float across_(float d, float wide, float px) { return clamp((wide - abs(d)) / px + 0.5, 0.0, 1.0) * min(1.0, wide * 2.0 / px); }
  /** x the slope of the sheet there (up its face, towards the viewer), y how much light the folds let in, z how plainly they can be seen. */
  vec3 rail(vec2 at, vec2 px, float front) {
    float beam = fract(at.y * 3.0 / ${RAIL_TOP.toFixed(2)}), seen = 1.0 - smoothstep(0.022, 0.065, px.y);
    float wave = beam * 12.566;
    float open = mix(0.86, 0.62 + 0.38 * smoothstep(-1.0, 0.1, -cos(wave)), seen);
    // The seam between two beams, wider than the groove down the middle of one.
    float seam = min(beam, 1.0 - beam) * ${(RAIL_TOP / 3).toFixed(4)};
    open *= 1.0 - 0.62 * across_(seam, 0.009, px.y);
    float along = abs(fract(at.x / ${LENGTH.toFixed(1)} + 0.5) - 0.5) * ${LENGTH.toFixed(1)};
    if (front > 0.0) open *= 1.0 - 0.45 * across_(along - 0.16, 0.007, px.x);
    else open *= 1.0 - 0.72 * across_(along, 0.06, px.x);
    return vec3(-1.25 * sin(wave) * seen * front, open, seen);
  }`;

/**
 * One stack, three tyres high with its foot at nought and the road on the side of +x: near by with round shoulders, from further off as three bands
 * with nothing behind them, and as little as will throw its shadow. Its ranges of indices for the three are in `userData`.
 */
export function stackShape(lite: boolean): THREE.BufferGeometry {
  const soup = new Soup();
  const RUBBER: V3 = [0.03, 0.03, 0.032];
  // The painted one in the middle takes its colour from the instance.
  const COLOURS: V3[] = [RUBBER, [1, 1, 1], RUBBER];
  const TALL = 0.355;
  /** Sides `from` to `to` of so many. */
  const ring = (sides: number, r0: number, y0: number, r1: number, y1: number, l0: number, l1: number, c: V3, rough: number, from = 0, to = sides): void => {
    for (let k = from; k < to; k++) {
      const [p, q] = [k, k + 1].map(e => (e / sides) * Math.PI * 2);
      const at = (a: number, r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
      const n = (a: number, l: number): V3 => [Math.cos(a) / Math.hypot(1, l), l / Math.hypot(1, l), Math.sin(a) / Math.hypot(1, l)];
      soup.quad(at(q, r0, y0), at(p, r0, y0), at(p, r1, y1), at(q, r1, y1), c, rough, 0, undefined, [n(q, l0), n(p, l0), n(p, l1), n(q, l1)]);
    }
  };
  const LID: V3 = [0.012, 0.012, 0.013];
  const lid = (sides: number): void => soup.lid(0, TALL * 3 - 0.012, 0, 0.37, LID, 0.9, sides);
  // `packed` puts what counts as large first, which is what keeps the three apart.
  const ends: number[] = [];
  const lot = (large: number, build: () => void): void => {
    soup.whole = large;
    build();
    ends.push(soup.quads * 6);
  };
  lot(400, () => {
    COLOURS.forEach((c, k) => {
      const y = k * TALL;
      const rough = k === 1 ? 0.7 : 0.85;
      // On a phone without the two sides that face the wall.
      if (lite) return ring(8, 0.4, y, 0.4, y + TALL, -0.5, 0.5, c, rough, -3, 3);
      const dark = c.map(v => v * 0.45) as V3;
      ring(12, 0.35, y, 0.42, y + 0.07, -1.4, -0.3, dark, rough);
      ring(12, 0.42, y + 0.07, 0.42, y + TALL - 0.07, -0.25, 0.25, c, rough);
      ring(12, 0.42, y + TALL - 0.07, 0.35, y + TALL, 0.3, 1.4, dark, rough);
    });
    lid(lite ? 8 : 12);
  });
  lot(20, () => {
    COLOURS.forEach((c, k) => ring(4, 0.4, k * TALL, 0.4, (k + 1) * TALL, -0.4, 0.4, c, 0.8, -1, 1));
    lid(4);
  });
  // Behind everything of it that the sun can be on, or it would lie in its own shadow.
  lot(0, () => {
    if (!lite) return ring(8, 0.38, 0, 0.38, TALL * 3 - 0.02, 0, 0, RUBBER, 1), lid(8);
    const [x, y, z] = [-0.05, TALL * 3 - 0.04, 0.41];
    soup.quad([x, 0, -z], [x, 0, z], [x, y, z], [x, y, -z], RUBBER, 1);
    soup.quad([x, y, -z], [x, y, z], [x - 0.36, y, z], [x - 0.36, y, -z], RUBBER, 1);
  });
  const g = soup.geometry();
  // Each is drawn whole, however far off: `enough` is not for it.
  delete g.userData.steps;
  g.userData.near = [0, ends[0]];
  g.userData.far = [ends[0], ends[1] - ends[0]];
  g.userData.shade = [ends[1], ends[2] - ends[1]];
  return g;
}

/** Where a stack stands, which way it is turned (its +x to the road), and the colour of its middle one. */
export interface Stack {
  p: V3;
  turn: number;
  colour: V3;
}

/** The stacks of a stretch of road as one draw. */
export function stacked(shape: THREE.BufferGeometry, material: THREE.Material, stacks: Stack[]): THREE.InstancedMesh {
  // The same numbers on the card for all of them, but each with a range of its own to draw.
  const own = new THREE.BufferGeometry();
  own.setIndex(shape.index);
  for (const k of Object.keys(shape.attributes)) own.setAttribute(k, shape.getAttribute(k));
  own.setDrawRange(...(shape.userData.near as [number, number]));
  const mesh = new THREE.InstancedMesh(own, material, stacks.length);
  const [m, q, e, one] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3()];
  const [v, box] = [new THREE.Vector3(), new THREE.Box3()];
  const colours = new Float32Array(stacks.length * 3);
  stacks.forEach(({ p, turn, colour }, k) => {
    // Nobody stacks tyres dead straight, and no two are worn alike.
    const odd = (n: number): number => (Math.sin(p[0] * 12.9898 + p[2] * 78.233 + n * 37.719) * 43758.5453) % 1;
    q.setFromEuler(e.set(odd(1) * 0.035, turn, odd(2) * 0.035));
    m.compose(v.set(p[0] + odd(3) * 0.03, p[1], p[2] + odd(4) * 0.03), q, one.set(1, 0.99 + odd(5) * 0.02, 1));
    mesh.setMatrixAt(k, m);
    const worn = 0.9 + odd(6) * 0.12;
    for (let c = 0; c < 3; c++) colours[k * 3 + c] = colour[c] * worn;
    box.expandByPoint(v);
  });
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colours, 3);
  mesh.boundingSphere = own.boundingSphere = box.expandByScalar(1.3).getBoundingSphere(new THREE.Sphere());
  for (const a of [mesh.instanceMatrix, mesh.instanceColor]) a.onUpload(() => {
    const was = a.array;
    a.array = was.slice(0, 0) as typeof was;
    drained(was);
  });
  mesh.matrixAutoUpdate = false;
  return mesh;
}
