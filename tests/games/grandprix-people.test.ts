import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createTroupe, CUTS, handOf, loadShapes, WIDE, type Figure, type P3, type Pose, type Troupe } from '../../src/games/grandprix/gl/figure';
import type { Soup } from '../../src/games/grandprix/gl/build';
import { driverLook, lookOf, type Look } from '../../src/games/grandprix/gl/looks';
import { dressed } from '../../src/games/grandprix/gl/crew';
import { bayAt, buildAwning, FLOOR, garagesAt, kitAt, lampsOn } from '../../src/games/grandprix/gl/garage';
import { Soup as RealSoup } from '../../src/games/grandprix/gl/build';
import { claps } from '../../src/games/grandprix/claps';
import { buildPaddock, reacts, wentOf, type Mate } from '../../src/games/grandprix/gl/paddock';
import type { PitStop } from '../../src/games/grandprix/race';
import { CIRCUITS } from '../../src/games/grandprix/circuits';
import { BOX, boxAt, fromLine, PAVED, pitSide } from '../../src/games/grandprix/pits';
import { DRIVERS, TEAM_IDS, TEAMS } from '../../src/games/grandprix/teams';
import { buildTrack, DS } from '../../src/games/grandprix/track';

/** Bones in the order of the sheet they are written to. */
const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R', 'grip.L', 'grip.R'] as const;
type Bone = (typeof BONES)[number];
/** Whether the shader swings the two bones of an elbow to meet and leaves a sleeve that hangs its shoulder, and how much a lifted arm bunches up. */
const SHADER = readFileSync(new URL('../../src/games/grandprix/gl/figure.ts', import.meta.url), 'utf8');
const BENDS = SHADER.includes('U = U * spun(hinge / h, a * part, e) * puff;') && SHADER.includes('F = F * spun(hinge / h, -a * (1.0 - part), e) * puff;');
const PUFFS = Number(/float out_ = 1\.0 \+ ([\d.]+) \* half_/.exec(SHADER)?.[1] ?? 0);
/** How far the point of an elbow is pushed out, four times over, and how much sooner than their weights say the two bones of it change over. */
const POINT = Number(/yoke \+= mat3\(U\) \* point \* ([\d.]+) \*/.exec(SHADER)?.[1] ?? 0);
const TURNS = Number(/part = clamp\(0\.5 \+ ([\d.]+) \* \(half_ - 0\.5\)/.exec(SHADER)?.[1] ?? 1);
const HANGS = SHADER.includes('part = k * mix(1.0, 0.62 + 0.38 * smoothstep(0.1, 1.0, s), clamp((u.y - to.y) * 7.0, 0.0, 1.0));');
const BUNCHES = Number(/mat3 full = mat3\(1\.0\) \+ ([\d.]+) \*/.exec(SHADER)?.[1] ?? 0);
/** How much of a raised shoulder's way the cloth beside it goes, as the shader has it: none if that line is not there. */
const YOKE = Number(/if \(over > k && trunk > 0\.0\) yoke = .* \* \(over - k\) \* \(arm \+ trunk\) \* ([\d.]+);/.exec(SHADER)?.[1] ?? 0);
let figure: Figure;

beforeAll(async () => {
  // Nothing here is drawn: the names of the backers go on a canvas that keeps nothing.
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, takes: {} as Figure['takes'], most: 1e9 };
});

const standing: Pose = { x: 0, y: 0, z: 0, a: 0, hip: 0.93, lean: 0.03, step: 0, run: 0, left: null, right: null };
/** The numbers the card is sent for a troupe's bones. */
const sheet = (people: Troupe): Float32Array => {
  const mesh = people.mesh.children[0] as THREE.Mesh;
  const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
  (mesh.material as THREE.Material).onBeforeCompile(s as never, null as never);
  return s.uniforms.bones.value.image.data as Float32Array;
};
/** Where a point of the figure as modelled has got to. */
const reads = (people: Troupe): ((i: number, bone: Bone, p: THREE.Vector3) => THREE.Vector3) => {
  const store = sheet(people);
  return (i, bone, p) => {
    const o = i * WIDE * 4 + BONES.indexOf(bone) * 12;
    const row = (r: number): number => store[o + r * 4] * p.x + store[o + r * 4 + 1] * p.y + store[o + r * 4 + 2] * p.z + store[o + r * 4 + 3];
    return new THREE.Vector3(row(0), row(1), row(2));
  };
};
const troupe = (look?: Look): { people: Troupe; at: ReturnType<typeof reads> } => {
  const people = createTroupe(figure, 1);
  const grey = new THREE.Color(0.2, 0.2, 0.2);
  people.wear(0, grey, grey, grey, 0, look);
  return { people, at: reads(people) };
};
/** Every corner of one of the shapes where the bones have taken it. */
const skinned = (people: Troupe, g: THREE.BufferGeometry): Float32Array => {
  const store = sheet(people);
  const [place, bone, weight] = ['position', 'aBone', 'aWeight'].map(n => g.attributes[n]);
  const out = new Float32Array(place.count * 3);
  const joint = (b: number): THREE.Matrix4 => new THREE.Matrix4().set(...([...store.subarray(b * 12, b * 12 + 12), 0, 0, 0, 1] as THREE.Matrix4Tuple));
  const bones = BONES.map((_, b) => joint(b));
  const about = (u: THREE.Vector3, a: number, o: THREE.Vector3): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(o).multiply(new THREE.Matrix4().makeRotationAxis(u, a)).multiply(new THREE.Matrix4().makeTranslation(o.clone().negate()));
  // As the card does it: round a shoulder a point swings a share of the way with the arm, and the arm turns about itself down to the elbow.
  const arms = ([[3, 'L', 2], [9, 'R', 3]] as const).map(([b, s, at]) => {
    const o = figure.rest[`upper.${s}`].from;
    const along = figure.rest[`fore.${s}`].from.clone().sub(o);
    const u = along.clone().normalize();
    const turn = (m: THREE.Matrix4, v: THREE.Vector3, back = false): THREE.Vector3 => v.clone().applyMatrix3(back ? new THREE.Matrix3().setFromMatrix4(m).transpose() : new THREE.Matrix3().setFromMatrix4(m));
    const to = turn(bones[1], turn(bones[b], u), true).normalize();
    return { b, s, o, u, long: along.length(), axis: new THREE.Vector3().crossVectors(u, to).normalize(), swung: u.angleTo(to), low: HANGS ? THREE.MathUtils.clamp((u.y - to.y) * 7, 0, 1) : 0, turned: store[(BONES.length * 3 + 3) * 4 + at] };
  });
  for (let k = 0; k < place.count; k++) {
    const at = new THREE.Vector3(place.getX(k), place.getY(k), place.getZ(k));
    const b = [0, 1, 2, 3].map(q => bone.getComponent(k, q));
    const w = [0, 1, 2, 3].map(q => weight.getComponent(k, q));
    const share = (of: number): number => b.reduce((s, v, q) => s + (v === of ? w[q] : 0), 0);
    const arm = [...arms].sort((p, q) => share(q.b) - share(p.b))[0];
    const part = share(arm.b) && share(arm.b) / (share(arm.b) + share(1));
    // And what lies between a shoulder and the neck goes up with the shoulder.
    const near = share(arm.b) ? arm : arms[at.x > 0 ? 0 : 1];
    const over = THREE.MathUtils.smoothstep(Math.abs(at.x), 0.07, figure.rest['upper.L'].from.x + 0.01) * THREE.MathUtils.smoothstep(at.y - near.o.y, -0.12, -0.01);
    if (over > part && share(1)) near.o.clone().applyMatrix4(bones[near.b]).sub(near.o.clone().applyMatrix4(bones[1])).multiplyScalar((over - part) * (share(near.b) + share(1)) * YOKE).toArray().forEach((v, r) => (out[k * 3 + r] += v));
    // The arm's own matrices here: the trunk's and the upper arm's, swung to meet and turned, and round an elbow the forearm's as well.
    const own_ = new Map<number, THREE.Matrix4>();
    if (part) {
      for (const n of [1, arm.b]) {
        const s = THREE.MathUtils.clamp(at.clone().sub(arm.o).dot(arm.u) / arm.long, 0, 1);
        const own = THREE.MathUtils.smoothstep(part, 0.4, 1);
        const swings = part * (1 + arm.low * (0.38 * THREE.MathUtils.smoothstep(s, 0.1, 1) - 0.38));
        const by = 1 + BUNCHES * THREE.MathUtils.smoothstep(arm.swung, 0.7, 2) * own * (1 - THREE.MathUtils.smoothstep(s, 0.25, 1));
        // Thicker across the arm and no longer along it.
        const { x, y, z } = arm.u;
        const full = new THREE.Matrix4().set(...([[x, y, z].map((v, c) => (1 - by) * x * v + (c === 0 ? by : 0)), [x, y, z].map((v, c) => (1 - by) * y * v + (c === 1 ? by : 0)), [x, y, z].map((v, c) => (1 - by) * z * v + (c === 2 ? by : 0))].flatMap(v => [...v, 0]).concat(0, 0, 0, 1) as THREE.Matrix4Tuple));
        full.premultiply(new THREE.Matrix4().makeTranslation(arm.o)).multiply(new THREE.Matrix4().makeTranslation(arm.o.clone().negate()));
        own_.set(n, bones[n].clone().multiply(about(arm.axis, arm.swung * THREE.MathUtils.smoothstep(at.y - arm.o.y, -0.15, -0.03) * (n === 1 ? swings : swings - 1), arm.o)).multiply(about(arm.u, arm.turned * s * own, arm.o)).multiply(full));
      }
      const fore = share(arm.b + 1);
      if (fore && BENDS) {
        const [U, F] = [own_.get(arm.b)!, bones[arm.b + 1]];
        const e = figure.rest[`fore.${arm.s}`].from;
        const f = figure.rest[`hand.${arm.s}`].from.clone().sub(e).normalize();
        const bends = f.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(F)).applyMatrix3(new THREE.Matrix3().setFromMatrix4(U).transpose()).normalize();
        const hinge = new THREE.Vector3().crossVectors(f, bends).normalize();
        const [a, half] = [f.angleTo(bends), fore / (fore + share(arm.b))];
        const of = THREE.MathUtils.clamp(0.5 + TURNS * (half - 0.5), 0, 1);
        const point = arm.u.clone().sub(bends).normalize();
        const juts = POINT * half * (1 - half) * THREE.MathUtils.smoothstep(arm.u.angleTo(bends), 0.7, 1.9) * THREE.MathUtils.smoothstep(at.clone().sub(e).dot(point), 0, 0.03);
        point.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(U)).multiplyScalar(juts).toArray().forEach((v, r) => (out[k * 3 + r] += v));
        const by = 1 + PUFFS * half * (1 - half) * THREE.MathUtils.smoothstep(a, 0.6, 2);
        const puff = new THREE.Matrix4().makeScale(by, by, by).setPosition(e.clone().multiplyScalar(1 - by));
        own_.set(arm.b, U.clone().multiply(about(hinge, a * of, e)).multiply(puff));
        own_.set(arm.b + 1, F.clone().multiply(about(hinge, a * (of - 1), e)).multiply(puff));
      }
    }
    for (let q = 0; q < 4; q++) {
      // A place without a weight says something else: which finger it is.
      if (w[q]) at.clone().applyMatrix4(own_.get(b[q]) ?? bones[b[q]]).toArray().forEach((v, r) => (out[k * 3 + r] += w[q] * v));
    }
  }
  return out;
};
const build = (high: number, wide = 1): Look => ({ ...lookOf('albion', 1, 'crew'), high, wide });

describe('who they are', () => {
  it('gives a crew no two neighbours alike and hardly a closed helmet', () => {
    for (const id of TEAM_IDS) {
      const crew = Array.from({ length: 18 }, (_, i) => lookOf(id, i, 'crew'));
      // The twelve round the car: hair and what is on it, no two alike.
      const near = crew.slice(0, 12).map(l => [l.hair, l.helmet, l.cap, l.ears, l.band].join());
      expect(new Set(near).size, id).toBe(12);
      expect(new Set(crew.slice(0, 12).map(l => l.hair.join())).size).toBeGreaterThan(8);
      for (let i = 1; i < 18; i++) expect(crew[i].face).not.toBe(crew[i - 1].face);
      expect(new Set(crew.map(l => l.face)).size).toBeGreaterThan(9);
      const lids = crew.filter(l => l.helmet).length;
      expect(lids).toBeGreaterThan(0);
      expect(lids).toBeLessThan(5);
      expect(Math.max(...crew.map(l => l.high)) - Math.min(...crew.map(l => l.high))).toBeGreaterThan(0.06);
    }
  });
  it('counts the four arms down in white gloves and long sleeves, whatever the team', () => {
    for (const id of TEAM_IDS) for (const i of [0, 3, 6, 9]) {
      const l = dressed(id, i);
      expect([l.tied, l.shirt, l.sleeves, Math.min(...l.gloves!) > 0.8], `${id} ${i}`).toEqual([false, false, false, true]);
    }
  });

  it('has teams cut differently from those next to them in the lane, four ways in all', () => {
    // They stand in the order of their rank.
    for (let k = 1; k < TEAM_IDS.length; k++) expect(CUTS[TEAM_IDS[k]], `${TEAM_IDS[k - 1]} beside ${TEAM_IDS[k]}`).not.toBe(CUTS[TEAM_IDS[k - 1]]);
    expect(new Set(TEAM_IDS.map(id => CUTS[id])).size).toBe(4);
    // Nor have two in nearly the same two colours the same cut.
    const far = (a: string, b: string): number => Math.hypot(...[1, 3, 5].map(k => parseInt(a.slice(k, k + 2), 16) - parseInt(b.slice(k, k + 2), 16)));
    for (const a of TEAM_IDS) for (const b of TEAM_IDS) if (a < b && far(TEAMS[a].base, TEAMS[b].base) < 60) expect(CUTS[a], `${a} and ${b}`).not.toBe(CUTS[b]);
  });
  it('is the same person at every race', () => expect(lookOf('faenza', 4, 'staff')).toEqual(lookOf('faenza', 4, 'staff')));
  it('puts no beard on a woman', () => {
    for (const id of TEAM_IDS) for (let i = 0; i < 40; i++) {
      const l = lookOf(id, i, 'staff');
      if (figure.facts.faces[l.face].woman) expect([l.beard, l.tache]).toEqual([0, 0]);
    }
  });
});

// What people in the pits are asked to do with their hands, ahead, to the left and up.
const JOBS: [string, Partial<Pose>][] = [
  ['nothing', {}],
  ['arms folded', { fold: true }],
  ['a hand to the headset', { ear: 'right' }],
  ['a wheel carried', { left: [0.36, 1.05, -0.26], right: [0.36, 1.05, 0.26], grip: 0.2 }],
  ['a board against the chest', { left: [0.24, 1.18, -0.06], grip: 0.6 }],
  ['a radio at the mouth', { right: [0.17, 1.46, 0.02] }],
  ['one hand across', { left: [0.26, 1.12, 0.1] }],
  ['a pole down to the ground', { left: [0.45, 0.85, 0.02], right: [0.4, 1.05, 0.05] }],
  ['clapping', { left: [0.33, 1.25, -0.03], right: [0.33, 1.25, 0.03], grip: 0.1 }],
  ['a fist in the air', { right: [0.2, 1.95, 0.22] }],
  ['a desk', { lean: 0.14, left: [0.36, 0.99, -0.14], right: [0.36, 0.99, 0.12], flat: true }],
  ['a wheel gun', { hip: 0.5, lean: 0.5, left: [0.5, 0.36, 0.0], right: [0.42, 0.4, 0.1] }]
];
const BUILDS = [[0.93, 0.9], [1, 1], [1.06, 1.14]];
/** The rings in which a plane meets the cloth: found on the corners `by`, handed back where `draw` has them. */
const sections = (by: ArrayLike<number>, draw: ArrayLike<number>, g: THREE.BufferGeometry, ok: (k: number) => boolean, o: THREE.Vector3, n: THREE.Vector3): THREE.Vector3[][] => {
  const [index, id] = [g.index!, welded(g)], points = new Map<string, THREE.Vector3>(), next = new Map<string, string[]>(), done = new Set<string>(), out: THREE.Vector3[][] = [];
  const off = (k: number): number => (by[k * 3] - o.x) * n.x + (by[k * 3 + 1] - o.y) * n.y + (by[k * 3 + 2] - o.z) * n.z;
  for (let t = 0; t < index.count; t += 3) {
    const v = [0, 1, 2].map(q => id[index.getX(t + q)]), ends: string[] = [];
    if (!v.every(ok)) continue;
    for (let q = 0; q < 3; q++) {
      const [a, b] = [Math.min(v[q], v[(q + 1) % 3]), Math.max(v[q], v[(q + 1) % 3])], [x, y] = [off(a), off(b)], key = `${a}_${b}`;
      if (x > 0 === y > 0) continue;
      if (!points.has(key)) points.set(key, new THREE.Vector3().fromArray(draw, a * 3).lerp(new THREE.Vector3().fromArray(draw, b * 3), x / (x - y)));
      ends.push(key);
    }
    if (ends.length === 2) for (const [p, q] of [ends, [ends[1], ends[0]]]) next.set(p, [...(next.get(p) ?? []), q]);
  }
  for (const start of next.keys()) {
    const ring: THREE.Vector3[] = [];
    for (let at: string | undefined = done.has(start) ? undefined : start; at; at = next.get(at)!.find(p => !done.has(p))) { done.add(at); ring.push(points.get(at)!); }
    if (ring.length > 5) out.push(ring);
  }
  return out;
};
const weldings = new Map<THREE.BufferGeometry, number[]>();
/** The corners of a shape with those at one place counted as one. */
const welded = (g: THREE.BufferGeometry): number[] => {
  const place = g.attributes.position, seen = new Map<string, number>();
  if (!weldings.has(g)) weldings.set(g, Array.from({ length: place.count }, (_, k) => {
    const key = [place.getX(k), place.getY(k), place.getZ(k)].map(v => Math.round(v * 1e4)).join();
    if (!seen.has(key)) seen.set(key, k);
    return seen.get(key)!;
  }));
  return weldings.get(g)!;
};
/** A ring laid flat, looking along `n`. */
const flattened = (ring: THREE.Vector3[], n: THREE.Vector3): [number, number][] => {
  const a = new THREE.Vector3(0, 0, 1).addScaledVector(n, -n.z);
  if (a.length() < 0.2) a.set(1, 0, 0).addScaledVector(n, -n.x);
  const b = new THREE.Vector3().crossVectors(n, a.normalize());
  return ring.map(v => [v.dot(a), v.dot(b)]);
};
/** What a ring encloses, and how many times wider it is one way than the other. */
const section = (ring: THREE.Vector3[]): { area: number; flat: number } => {
  const n = ring.reduce((sum, v, i) => sum.add(new THREE.Vector3().crossVectors(v.clone().sub(ring[0]), ring[(i + 1) % ring.length].clone().sub(ring[0]))), new THREE.Vector3()), area = n.length() / 2;
  const p = flattened(ring, n.normalize()), widths = Array.from({ length: 36 }, (_, k) => {
    const e = p.map(q => q[0] * Math.cos(k * Math.PI / 36) + q[1] * Math.sin(k * Math.PI / 36));
    return Math.max(...e) - Math.min(...e);
  });
  return { area, flat: Math.max(...widths) / Math.min(...widths) };
};
const within = (ring: THREE.Vector3[], n: THREE.Vector3, o: THREE.Vector3): boolean => {
  const [p, [[x, y]]] = [flattened(ring, n), flattened([o], n)];
  return p.reduce((inside, q, i) => { const r = p[(i + p.length - 1) % p.length]; return q[1] > y !== r[1] > y && x < ((r[0] - q[0]) * (y - q[1])) / (r[1] - q[1]) + q[0] ? !inside : inside; }, false);
};
/** Holds a pose until everything has come to rest. */
const settle = (people: Troupe, more: Partial<Pose>, n = 60): void => {
  for (let k = 0; k < n; k++) people.pose(0, { ...standing, ...more, dt: 1 / 60 });
};

describe('no two alike', () => {
  it('has women with the hair of women, the tails only on those who have the hair for one, and lets nobody go bare-armed in a helmet', () => {
    const women = new Set<number>();
    let [tied, sleeves] = [0, 0];
    for (const id of TEAM_IDS) for (let i = 0; i < 18; i++) {
      const l = lookOf(id, i, 'crew');
      if (figure.facts.faces[l.face].woman) {
        women.add(l.face);
        expect(l.beard).toBe(0);
      } else expect(figure.facts.faces[l.face].tail).toBe(false);
      if (l.helmet) expect(l.tied || l.sleeves).toBeFalsy();
      expect(l.tied && l.sleeves).toBeFalsy();
      tied += Number(Boolean(l.tied));
      sleeves += Number(Boolean(l.sleeves));
    }
    // One of them has it short.
    expect([...women].map(f => figure.facts.faces[f].tail).sort()).toEqual([false, true, true]);
    const all = TEAM_IDS.length * 18;
    expect(tied / all).toBeGreaterThan(0.05);
    expect(tied / all).toBeLessThan(0.2);
    expect(sleeves / all).toBeGreaterThan(0.2);
    expect(sleeves / all).toBeLessThan(0.45);
  });
  it('covers every arm of a crew in the rain', () => {
    const arms = (wet: boolean, lit: boolean): boolean => {
      const people = createTroupe({ ...figure, wet }, 1);
      const grey = new THREE.Color(0.2, 0.2, 0.2);
      people.wear(0, grey, grey, grey, 0, { ...lookOf('albion', 1, 'crew'), helmet: false, sleeves: true, tied: false }, lit);
      // Whose sleeves are up is the fourth bit of the last of what the card is told about his clothes.
      const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
      ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
      const dress = s.uniforms.dress.value.image.data as Float32Array;
      people.dispose();
      return Math.floor(dress[9 * 4 + 3] / 8) % 2 === 1;
    };
    expect(arms(false, false)).toBe(true);
    expect(arms(true, false)).toBe(false);
  });
  it('stands about in four ways', () => {
    const chests = ([0, 1, 2, 3] as const).map(stands => {
      const { people, at } = troupe({ ...build(1), stands });
      const sum = new THREE.Vector3();
      for (let k = 0; k < 1200; k++) {
        people.pose(0, { ...standing, dt: 1 / 30 });
        if (k < 60) continue;
        const [neck, l, r] = [at(0, 'head', figure.rest.head.from), at(0, 'foot.L', figure.rest['foot.L'].from), at(0, 'foot.R', figure.rest['foot.R'].from)];
        sum.add(new THREE.Vector3(neck.x, l.x - r.x, l.distanceTo(r)));
      }
      people.dispose();
      return sum.divideScalar(1140);
    });
    for (let a = 0; a < 4; a++) for (let b = 0; b < a; b++) expect(chests[a].distanceTo(chests[b]), `${a} ${b}`).toBeGreaterThan(0.02);
  });
});

describe('what goes with a raised arm', () => {
  it('is a shoulder that slopes up to it from the neck, and an armpit that is not pinched', () => {
    const [place, code] = [figure.near.attributes.position, figure.near.attributes.aCode];
    const from = figure.rest['upper.L'].from;
    const { people: rest, at: was } = troupe(build(1));
    settle(rest, {});
    const { people: up, at: is } = troupe(build(1));
    settle(up, { left: [0.12, 2, -0.28], grip: 1 });
    const [before, now] = [skinned(rest, figure.near), skinned(up, figure.near)];
    // The trunk leans and turns under a raised arm, so what the shoulder does is measured from the chest, carried back to where it stood.
    const chest = (at: ReturnType<typeof reads>): THREE.Matrix4 => {
      const [o, x, y, z] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]].map(p => at(0, 'chest', new THREE.Vector3(...(p as P3))));
      return new THREE.Matrix4().makeBasis(x.sub(o), y.sub(o), z.sub(o)).setPosition(o);
    };
    const back = chest(was).multiply(chest(is).invert());
    for (let k = 0; k < place.count; k++) new THREE.Vector3().fromArray(now, k * 3).applyMatrix4(back).toArray(now, k * 3);
    /** How far the cloth over the shoulder has gone up, so far out from the neck. */
    const rise = (lo: number, hi: number): number => {
      const all: number[] = [];
      for (let k = 0; k < place.count; k++) if (code.getX(k) === 0 && place.getX(k) > lo && place.getX(k) < hi && place.getY(k) > from.y + 0.01) all.push(now[k * 3 + 1] - before[k * 3 + 1]);
      expect(all.length).toBeGreaterThan(5);
      return all.reduce((p, q) => p + q, 0) / all.length;
    };
    // Half way out it has a good share of it, where it used to stay behind as a shelf.
    expect(rise(0.12, 0.15) / rise(from.x - 0.03, from.x)).toBeGreaterThan(0.3);
    const deep = (all: Float32Array): number => {
      let [a, b] = [9, -9];
      for (let k = 0; k < place.count; k++) if (code.getX(k) === 0 && place.getX(k) > from.x - 0.03 && place.getX(k) < from.x + 0.03 && place.getY(k) < from.y - 0.02 && place.getY(k) > from.y - 0.16) [a, b] = [Math.min(a, all[k * 3]), Math.max(b, all[k * 3])];
      return b - a;
    };
    expect(deep(now) / deep(before)).toBeGreaterThan(0.8);
    rest.dispose();
    up.dispose();
  });
});

describe('the collar', () => {
  const REACHES: [string, Partial<Pose>][] = [['stands', {}], ['bends', { lean: 0.6 }], ['bends low', { lean: 1.1, hip: 0.8 }], ['has a hand up', { right: [0.1, 2, 0.2] }], ['has both up', { left: [0.1, 2, -0.2], right: [0.1, 2, 0.2] }],
    ['bends with a hand far out', { lean: 0.6, right: [0.9, 0.95, 0.1], left: [0.3, 0.7, -0.4] }], ['bends low with both out', { lean: 1.1, hip: 0.8, left: [0.8, 0.5, -0.2], right: [0.8, 0.5, 0.2] }], ['has an arm up behind the bend', { lean: 0.6, right: [0.3, 1.9, 0.3] }]];
  it('lies on the cloth all round, whatever the arms do and however far he bends', () => {
    const g = figure.near;
    const [place, code] = ['position', 'aCode'].map(n => g.attributes[n]);
    const all = Array.from({ length: place.count }, (_, k) => k);
    const v = (a: ArrayLike<number>, k: number): THREE.Vector3 => new THREE.Vector3().fromArray(a, k * 3);
    const cloth = all.filter(k => Math.round(code.getX(k)) === 0 && place.getY(k) > 1.36);
    // Its outer face, and the cloth that is under it when he stands.
    const pairs = all.filter(k => Math.round(code.getX(k)) === 8).flatMap(k => {
      const at = v(place.array, k);
      const under = cloth.reduce((a, b) => (v(place.array, a).distanceTo(at) < v(place.array, b).distanceTo(at) ? a : b));
      return v(place.array, under).distanceTo(at) < 0.02 ? [[k, under]] : [];
    });
    const off: string[] = [];
    for (const [name, pose] of REACHES) {
      const { people } = troupe();
      for (let k = 0; k < 90; k++) people.pose(0, { ...standing, ...pose, dt: 1 / 60 });
      const now = skinned(people, g);
      const most = Math.max(...pairs.map(([a, b]) => Math.abs(v(now, a).distanceTo(v(now, b)) - v(place.array, a).distanceTo(v(place.array, b)))));
      if (most > 0.006) off.push(`${name}: ${(most * 1000).toFixed(0)} mm`);
      people.dispose();
    }
    expect(pairs.length).toBeGreaterThan(100);
    expect(off).toEqual([]);
  });

  it('is never cut into rags by a throat that comes through it', () => {
    // Where the two cross it is the collar that is seen, since the throat is taken to be further away than it is: by more than it ever comes out.
    const under = Number(/const UNDER = ([\d.]+);/.exec(SHADER)?.[1] ?? 0) * Number(/float under_ = \$\{f1\(UNDER\)\} \* \(1\.0 - smoothstep\(rim_ \+ 0\.008, .*[\s\S]*gl_Position\.z = off_\.z \/ off_\.w \* gl_Position\.w;/.test(SHADER));
    const g = figure.near;
    const code = g.attributes.aCode;
    const corners = g.index!.array;
    const collar = Array.from({ length: corners.length / 3 }, (_, k) => [corners[k * 3], corners[k * 3 + 1], corners[k * 3 + 2]]).filter(c => c.every(k => Math.round(code.getX(k)) === 8));
    const { data, width } = figure.forms.image as unknown as { data: Uint16Array; width: number };
    const neck = figure.facts.neck;
    const kinds = figure.head.attributes.aCode;
    // The throats of all twelve of them, below where a collar ends, and how much of each corner goes with the head: as the shader has it.
    const rows = Math.ceil(kinds.count / (width / 2));
    const throat = figure.facts.faces.flatMap((_, f) => Array.from({ length: kinds.count }, (_, k) => {
      const o = ((f * rows + Math.floor(k / (width / 2))) * (width / 2) + (k % (width / 2))) * 8;
      return kinds.getX(k) > 0.5 ? null : new THREE.Vector3(...[0, 1, 2].map(q => THREE.DataUtils.fromHalfFloat(data[o + q]) + neck[q]));
    })).flatMap(p => {
      if (!p) return [];
      const rim = neck[1] - 0.052 + 0.4 * (neck[2] + 0.061 - p.z);
      const low = Math.max(-0.075, rim - neck[1]);
      const up = THREE.MathUtils.smoothstep(p.y - neck[1] - low, 0, Math.max(0.06, -0.012 - low));
      return p.y < rim + 0.008 && p.z > neck[2] + 0.02 ? [{ p, up }] : [];
    });
    expect(throat.length).toBeGreaterThan(200);
    let most = 0;
    for (const [, pose] of REACHES) {
      const { people, at } = troupe();
      for (let k = 0; k < 90; k++) people.pose(0, { ...standing, ...pose, dt: 1 / 60 });
      const now = skinned(people, g);
      const shapes = collar.map(c => c.map(k => new THREE.Vector3().fromArray(now, k * 3)));
      const ray = new THREE.Ray();
      const hit = new THREE.Vector3();
      for (const { p, up } of throat) {
        const here = at(0, 'chest', p).lerp(at(0, 'head', p), up);
        const middle = at(0, 'chest', new THREE.Vector3(neck[0], p.y, neck[2]));
        ray.set(here, middle.clone().sub(here).normalize());
        for (const [a, b, c] of shapes) if (ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(here) < middle.distanceTo(here) - 0.01) most = Math.max(most, hit.distanceTo(here));
      }
      people.dispose();
    }
    expect(most, 'out of the collar').toBeLessThan(under);
  });
});

describe('how they move', () => {
  it('finishes a step that was begun, however little he moves', () => {
    const { people, at } = troupe(build(1));
    let [x, hung, longest] = [0, 0, 0];
    for (let k = 0; k < 600; k++) {
      // Off at a walk for a moment, and then hardly at all.
      const speed = k < 60 ? 0 : k < 72 ? 0.8 : 0.04;
      x += speed / 60;
      people.pose(0, { ...standing, x, run: k < 60 ? 0 : k < 72 ? 0.2 : 0.045, dt: 1 / 60 });
      const up = (['foot.L', 'foot.R'] as const).map(b => at(0, b, figure.rest[b].from).y - figure.rest[b].from.y > 0.025);
      expect(up[0] && up[1]).toBe(false);
      hung = up[0] || up[1] ? hung + 1 / 60 : 0;
      longest = Math.max(longest, hung);
    }
    expect(longest).toBeGreaterThan(0);
    expect(longest).toBeLessThan(0.6);
    people.dispose();
  });
  it('gives half of those who throw both arms up fists, a smile to them all, and half closes a hand with nothing in it', () => {
    const people = createTroupe(figure, 8);
    const grey = new THREE.Color(0.2, 0.2, 0.2);
    for (let i = 0; i < 8; i++) people.wear(i, grey, grey, grey, 0, build(1));
    for (let k = 0; k < 60; k++) for (let i = 0; i < 8; i++) people.pose(i, { ...standing, x: i, left: [i + 0.15, 1.95, -0.25], right: [i + 0.15, 1.95, 0.25], grip: [0.08, 0.08], dt: 1 / 60 });
    const hands = Array.from({ length: 8 }, (_, i) => told(people, i).slice(0, 2)).flat();
    const shut = hands.filter(v => v > 0.85).length;
    expect(shut).toBeGreaterThanOrEqual(8);
    expect(shut).toBeLessThan(14);
    expect(Math.min(...Array.from({ length: 8 }, (_, i) => told(people, i)[2]))).toBeGreaterThan(0.75);
    for (let k = 0; k < 60; k++) people.pose(0, { ...standing, grip: [0.1, 0.1], dt: 1 / 60 });
    for (const v of told(people, 0).slice(0, 2)) {
      expect(v).toBeGreaterThan(0.5);
      expect(v).toBeLessThan(0.75);
    }
    people.dispose();
  });
  it('looks with the eyes first, and then with the head', () => {
    const { people } = troupe(build(1));
    settle(people, { look: [3, 1.6, 0] });
    const gaze: number[] = [];
    for (let k = 0; k < 60; k++) {
      people.pose(0, { ...standing, look: [1, 1.6, -2], dt: 1 / 60 });
      gaze.push(Math.abs(told(people, 0)[16]));
    }
    expect(Math.max(...gaze.slice(3, 10))).toBeGreaterThan(0.7);
    expect(gaze.at(-1)).toBeLessThan(0.35);
    people.dispose();
  });
  it('stands on a straight leg, and lets the other one rest', () => {
    for (const [high, wide] of BUILDS) {
      const { people, at } = troupe(build(high, wide));
      const bend = (s: 'L' | 'R'): number => {
        const [hip, knee, ankle] = [at(0, `thigh.${s}`, figure.rest[`thigh.${s}`].from), at(0, `shin.${s}`, figure.rest[`shin.${s}`].from), at(0, `foot.${s}`, figure.rest[`foot.${s}`].from)];
        return (knee.clone().sub(hip).angleTo(ankle.sub(knee)) * 180) / Math.PI;
      };
      let [least, most] = [0, 0];
      for (let k = 0; k < 1500; k++) {
        people.pose(0, { ...standing, dt: 1 / 30 });
        if (k < 30) continue;
        least = Math.max(least, Math.min(bend('L'), bend('R')));
        most = Math.max(most, bend('L'), bend('R'));
      }
      expect(least).toBeLessThan(8);
      expect(most).toBeLessThan(28);
      expect(most).toBeGreaterThan(8);
      people.dispose();
    }
  });
  it('has the cloth flat under the badge on the chest, or its edge looks torn on whoever bends down', () => {
    // Between two places a finger apart the chest may come out no more than its own roundness brings it.
    const [place, code] = [figure.near.attributes.position, figure.near.attributes.aCode];
    const mid = figure.rest['upper.L'].from.y - 0.176;
    const on = Array.from({ length: place.count }, (_, k) => new THREE.Vector3().fromBufferAttribute(place, k))
      .filter((p, k) => code.getX(k) === 0 && p.z > 0 && Math.abs(p.x) < 0.1 && Math.abs(p.y - mid) < 0.05);
    expect(on.length).toBeGreaterThan(12);
    const step = on.flatMap(p => on.filter(q => q.distanceTo(p) < 0.045 && q !== p).map(q => Math.abs(q.z - p.z)));
    expect(Math.max(...step)).toBeLessThan(0.009);
  });
  it('has the shoulders of a man in overalls and not of one in armour, with his elbows near his sides', () => {
    const { people, at } = troupe(build(1));
    for (let k = 0; k < 90; k++) people.pose(0, { ...standing, dt: 1 / 60 });
    const all = skinned(people, figure.near);
    const over = (lo: number, hi: number): number => {
      let [a, b] = [9, -9];
      for (let k = 0; k < all.length; k += 3) if (all[k + 1] > lo && all[k + 1] < hi) [a, b] = [Math.min(a, all[k + 2]), Math.max(b, all[k + 2])];
      return b - a;
    };
    expect(over(1.3, 1.5)).toBeLessThan(0.525);
    expect(over(1.3, 1.5)).toBeGreaterThan(0.42);
    const [l, r] = (['fore.L', 'fore.R'] as const).map(b => at(0, b, figure.rest[b].from));
    expect(Math.abs(l.z - r.z)).toBeLessThan(0.5);
    people.dispose();
  });
  it('keeps the arms out of the ribs, whatever the hands are doing', () => {
    // How far the chest comes out all round, at every other centimetre, from the overalls themselves.
    const [place, bone, weight] = ['position', 'aBone', 'aWeight'].map(n => figure.near.attributes[n]);
    const [low, high] = [1.08, 1.4];
    const ribs = new Map<number, number>();
    const slot = (x: number, y: number, z: number): number => Math.round((y - low) / 0.04) * 100 + Math.round((Math.atan2(x, z - 0.03) + Math.PI) / (Math.PI / 12)) % 24;
    for (let k = 0; k < place.count; k++) {
      if (BONES[bone.getComponent(k, 0)] !== 'chest' || weight.getComponent(k, 0) < 0.75 || place.getY(k) < low || place.getY(k) > high) continue;
      const [x, y, z] = [place.getX(k), place.getY(k), place.getZ(k)];
      ribs.set(slot(x, y, z), Math.max(ribs.get(slot(x, y, z)) ?? 0, Math.hypot(x, z - 0.03)));
    }
    expect(ribs.size).toBeGreaterThan(90);
    for (const [high_, wide] of BUILDS) for (const [job, more] of JOBS) {
      const { people, at } = troupe(build(high_, wide));
      settle(people, more);
      const o = 12 * BONES.indexOf('chest');
      const m = sheet(people);
      const back = new THREE.Matrix4().set(m[o], m[o + 1], m[o + 2], m[o + 3], m[o + 4], m[o + 5], m[o + 6], m[o + 7], m[o + 8], m[o + 9], m[o + 10], m[o + 11], 0, 0, 0, 1).invert();
      for (const s of ['L', 'R'] as const) {
        const [elbow, wrist] = [at(0, `fore.${s}`, figure.rest[`fore.${s}`].from), at(0, `hand.${s}`, figure.rest[`hand.${s}`].from)];
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const p = elbow.clone().lerp(wrist, t).applyMatrix4(back);
          if (p.y < low || p.y > high) continue;
          const out = ribs.get(slot(p.x, p.y, p.z));
          // The middle of the arm, which is some four centimetres thick there itself.
          if (out) expect(Math.hypot(p.x, p.z - 0.03) - out, `${job} ${s} ${t} ${high_}`).toBeGreaterThan(0.015);
        }
      }
      people.dispose();
    }
  });
  it('puts the palms where they are asked to be, to a finger’s breadth', () => {
    for (const [high, wide] of BUILDS) for (const [job, more] of JOBS) {
      const { people } = troupe(build(high, wide));
      settle(people, more, 120);
      const now = skinned(people, figure.near);
      for (const [s, goal] of [['L', more.left], ['R', more.right]] as const) {
        if (!goal) continue;
        let near = 9;
        for (let k = 0; k < now.length / 3; k++) {
          const b = BONES[figure.near.attributes.aBone.getComponent(k, 0)];
          if (b === `hand.${s}` || b === `grip.${s}`) near = Math.min(near, Math.hypot(now[k * 3] - goal[0], now[k * 3 + 1] - goal[1], now[k * 3 + 2] - goal[2]));
        }
        expect(near, `${job} ${s} ${high}`).toBeLessThan(0.02);
      }
      people.dispose();
    }
  });
  it('keeps an arm as round and as thick as it is, wherever it is lifted to', () => {
    // The figure in the game and the one worked out here have to turn a shoulder and an elbow alike.
    expect([BENDS, HANGS, BUNCHES]).toEqual([true, true, 0.08]);
    const LIFTS: [string, Partial<Pose>][] = [
      ['both up in a V', { left: [0.1, 1.9, -0.55], right: [0.1, 1.9, 0.55], grip: 0.1 }], ['both up', { left: [0.12, 2, -0.3], right: [0.12, 2, 0.3], grip: 1 }],
      ['straight up', { left: [0, 2.12, -0.2], right: [0, 2.12, 0.2], grip: 1 }], ['up and bent', { left: [0.2, 1.72, -0.42], right: [0.2, 1.72, 0.42], grip: 1 }],
      ['ahead', { left: [0.55, 1.42, -0.2], right: [0.55, 1.42, 0.2], grip: 0.1 }], ['out', { left: [0.05, 1.4, -0.75], right: [0.05, 1.4, 0.75] }], ['at a wheel', { left: [0.42, 1.15, -0.2], right: [0.42, 1.15, 0.2], grip: 0.6 }]
    ];
    // Where the sleeve is a sleeve all round: in overalls from the armpit to the cuff, in a shirt as far as its hem, and the bare arm out of it.
    const WHERE: [string, THREE.BufferGeometry, number, 'upper' | 'fore', number[]][] = [
      ['overalls', figure.near, 0, 'upper', [0.5, 0.6, 0.7, 0.8, 0.9]], ['overalls', figure.near, 0, 'fore', [0.1, 0.2, 0.4, 0.6, 0.8]],
      ['shirt', figure.shirt, 0, 'upper', [0.5, 0.6]], ['bare arm', figure.shirt, 6, 'fore', [0.2, 0.4, 0.6]]
    ];
    const wrong: string[] = [];
    for (const [high, wide] of BUILDS) for (const [name, g, code, bone, places] of WHERE) for (const s of ['L', 'R'] as const) {
      const place = g.attributes.position.array, ok = (k: number): boolean => g.attributes.aCode.getX(k) === code;
      const [from, to] = [figure.rest[`${bone}.${s}`].from, figure.rest[`${bone === 'upper' ? 'fore' : 'hand'}.${s}`].from];
      const cuts = (more: Partial<Pose>): { area: number; flat: number }[] => {
        const { people, at } = troupe(build(high, wide));
        settle(people, more);
        const now = skinned(people, g);
        const [a, b] = [at(0, `${bone}.${s}`, from), at(0, `${bone}.${s}`, to)], along = b.clone().sub(a).normalize();
        people.dispose();
        return places.map(q => {
          // The same ring of cloth in every pose, seen square on however the elbow has tilted it, and the arm cut straight across at that place.
          const [o, u, c] = [from.clone().lerp(to, q), to.clone().sub(from).normalize(), a.clone().lerp(b, q)];
          const ring = sections(place, place, g, ok, o, u).findIndex(l => within(l, u, o));
          const own = section(sections(place, now, g, ok, o, u)[ring]);
          const across = sections(now, now, g, ok, c, along).find(l => within(l, along, c));
          return { area: own.area, flat: Math.min(own.flat, across ? section(across).flat : 9) };
        });
      };
      const rest = cuts({});
      for (const [job, more] of LIFTS) cuts(more).forEach(({ area, flat }, i) => {
        const [thick, limit] = [area / rest[i].area, 1.45];
        if (thick < 0.85 || flat > limit) wrong.push(`${name}, ${bone}.${s} at ${places[i]}, ${job}, ${high}: ${(thick * 100).toFixed(0)}% of itself, ${flat.toFixed(2)} to 1`);
      });
    }
    expect(wrong).toEqual([]);
  }, 60000);
  it('keeps the hem of a short sleeve in a clean line, with what is turned under it inside', () => {
    const [g, { from }, { from: to }] = [figure.shirt, figure.rest['upper.L'], figure.rest['fore.L']];
    const { position: place, aCode: code, aBone: bone, aWeight: weight } = g.attributes;
    const u = to.clone().sub(from).normalize();
    const rims: [number, number][] = [];
    for (let k = 0; k < place.count; k++) {
      const v = new THREE.Vector3(Math.abs(place.getX(k)), place.getY(k), place.getZ(k)).sub(from);
      if (code.getX(k) !== 0 || v.dot(u) < 0.6 * from.distanceTo(to) || !BONES[bone.getComponent(k, 0)].startsWith('upper') || weight.getComponent(k, 0) < 0.99) continue;
      rims.push([v.dot(u), k]);
    }
    const end = Math.max(...rims.map(q => q[0]));
    expect(rims.length).toBeGreaterThan(100);
    // Two rings, the edge itself and the cloth turned under it, 4 mm further in: hardly a corner of all of them out of line.
    const strays = rims.map(([v]) => end - v).filter(v => v > 0.0015 && Math.abs(v - 0.004) > 0.0025 && v < 0.01);
    expect(strays.length).toBeLessThan(4);
  });
  it('tears no cloth at the armpits, the elbows or the seat', () => {
    for (const [name, g] of [['overalls', figure.near], ['shirt', figure.shirt]] as const) for (const [job, more] of JOBS) {
      const { people } = troupe(build(1));
      settle(people, more);
      const now = skinned(people, g);
      const [place, code, index] = [g.attributes.position, g.attributes.aCode, g.index!];
      let [worst, web] = [0, 0];
      for (let k = 0; k < index.count; k++) {
        const [a, b] = [index.getX(k), index.getX(k % 3 === 2 ? k - 2 : k + 1)];
        const c = code.getX(a);
        if (c !== 0 && c !== 7) continue;
        // Under a lifted arm the cloth that lay in folds is drawn out into a web, and more of it since the arm is let go of by the ribs.
        const under = [a, b].some(q => Math.abs(Math.abs(place.getX(q)) - 0.19) < 0.06 && Math.abs(place.getY(q) - 1.28) < 0.05);
        const rest = Math.hypot(place.getX(a) - place.getX(b), place.getY(a) - place.getY(b), place.getZ(a) - place.getZ(b));
        const then = Math.hypot(now[a * 3] - now[b * 3], now[a * 3 + 1] - now[b * 3 + 1], now[a * 3 + 2] - now[b * 3 + 2]);
        // An edge of a few millimetres may do as it likes; what shows is one that has grown by inches.
        const grown = then / Math.max(rest, 0.012);
        if (under) web = Math.max(web, grown); else worst = Math.max(worst, grown);
      }
      expect(web, `${name}, ${job}, under the arms`).toBeLessThan(4);
      expect(worst, `${name}, ${job}`).toBeLessThan(3);
      people.dispose();
    }
  });
  it('lifts the shoulder with a hand over the head, and does not wring the sleeve there', () => {
    const { people, at } = troupe(build(1));
    settle(people, {});
    const [from, elbow] = [figure.rest['upper.L'].from, figure.rest['fore.L'].from];
    const rests = at(0, 'upper.L', from).y;
    let most = 0;
    // From the front, the side and behind: wherever the hand is, the cloth beside the joint turns with the chest and the elbow has the rest.
    for (const [x, z] of [[0.15, -0.2], [0.05, -0.5], [-0.1, -0.35]]) {
      const { people: up, at: put } = troupe(build(1));
      settle(up, { left: [x, 1.95, z], grip: 1 });
      expect(put(0, 'upper.L', from).y - rests).toBeGreaterThan(0.06);
      expect(put(0, 'upper.L', from).y - rests).toBeLessThan(0.14);
      const now = skinned(up, figure.near);
      const [place, code] = [figure.near.attributes.position, figure.near.attributes.aCode];
      const u = elbow.clone().sub(from).normalize();
      // How thick the sleeve is a hand's breadth down from the joint, and before the arm went up.
      const thick = (all: ArrayLike<number>, bone: (p: THREE.Vector3) => THREE.Vector3): number => {
        const [o, way] = [bone(from.clone()), bone(from.clone().add(u)).sub(bone(from.clone())).normalize()];
        const far: number[] = [];
        for (let k = 0; k < place.count; k++) {
          const s = new THREE.Vector3().fromBufferAttribute(place, k).sub(from).dot(u);
          if (code.getX(k) !== 0 || place.getX(k) < from.x || s < 0.12 || s > 0.17) continue;
          const p = new THREE.Vector3(all[k * 3], all[k * 3 + 1], all[k * 3 + 2]).sub(o);
          far.push(p.addScaledVector(way, -p.dot(way)).length());
        }
        return far.sort((p, q) => p - q)[Math.floor(far.length * 0.15)];
      };
      // How far the cloth next to the joint has been turned about the arm, beyond the way the arm itself went up.
      const chest = (p: THREE.Vector3): THREE.Vector3 => put(0, 'chest', from.clone().add(p)).sub(put(0, 'chest', from));
      const way = put(0, 'upper.L', from.clone().add(u)).sub(put(0, 'upper.L', from)).normalize();
      const swing = new THREE.Quaternion().setFromUnitVectors(chest(u.clone()).normalize(), way);
      const across = new THREE.Vector3(0, 0, 1).addScaledVector(u, -u.z);
      const turned = put(0, 'upper.L', from.clone().add(across)).sub(put(0, 'upper.L', from));
      // The bone itself goes the short way up; what the elbow turns it beyond that is told apart, and there is something to tell.
      expect(turned.angleTo(chest(across.clone()).applyQuaternion(swing)), `turned at the shoulder, ${x}`).toBeLessThan(0.2);
      most = Math.max(most, Math.abs(told(up, 0)[14]));
      const before = thick(place.array, p => p);
      expect(thick(now, p => put(0, 'upper.L', p)) / before, `${x}`).toBeGreaterThan(0.85);
      up.dispose();
    }
    expect(most).toBeGreaterThan(0.6);
    people.dispose();
  });
  it('has a left hand that closes the way the right one does', () => {
    for (const g of [figure.near, figure.shirt]) {
      const [place, bone, weight] = ['position', 'aBone', 'aWeight'].map(n => g.attributes[n]);
      const sum = { L: new THREE.Vector3(), R: new THREE.Vector3() };
      const all = { L: 0, R: 0 };
      for (let k = 0; k < place.count; k++) for (let q = 0; q < 4; q++) {
        const s = BONES[bone.getComponent(k, q)] === 'grip.L' ? 'L' : BONES[bone.getComponent(k, q)] === 'grip.R' ? 'R' : null;
        if (!s) continue;
        sum[s].addScaledVector(new THREE.Vector3().fromBufferAttribute(place, k), weight.getComponent(k, q));
        all[s] += weight.getComponent(k, q);
      }
      const [l, r] = [sum.L.divideScalar(all.L), sum.R.divideScalar(all.R)];
      expect(l.distanceTo(r.setX(-r.x))).toBeLessThan(0.008);
    }
  });
  it('plants a foot and leaves it there while the body walks over it', () => {
    for (const [run, speed] of [[0.25, 1.4], [1, 4.2]]) {
      const { people, at } = troupe(build(1));
      const dt = 1 / 120;
      const foot = new THREE.Vector3().copy(figure.rest['foot.L'].from).setY(0.02);
      let [down, slid, x] = [0, 0, 0];
      let was: THREE.Vector3 | null = null;
      for (let k = 0; k < 360; k++) {
        x += speed * dt;
        people.pose(0, { ...standing, x, run, dt });
        const now = at(0, 'foot.L', foot);
        const flat = now.y < 0.035;
        if (k > 60 && flat) {
          down++;
          if (was) slid += Math.hypot(now.x - was.x, now.z - was.z);
        }
        was = flat ? now : null;
      }
      expect(down).toBeGreaterThan(60);
      // Of the ground covered with that foot down it slides over next to none.
      expect(slid / (down * speed * dt)).toBeLessThan(0.16);
      people.dispose();
    }
  });
  it('brings the palm to what it is to hold, whatever the build', () => {
    for (const [high, wide] of [[0.93, 0.9], [1, 1], [1.06, 1.12]]) {
      const { people, at } = troupe(build(high, wide));
      for (const goal of [[0.42, 1.1, -0.2], [0.35, 0.75, -0.1], [0.2, 1.55, -0.15]] as P3[]) {
        const right: P3 = [goal[0], goal[1], -goal[2]];
        for (let k = 0; k < 90; k++) people.pose(0, { ...standing, right, dt: 1 / 60 });
        const { from } = figure.rest['hand.R'];
        const palm = at(0, 'hand.R', from.clone().lerp(figure.rest['grip.R'].from, 0.9));
        expect(palm.distanceTo(new THREE.Vector3(...right))).toBeLessThan(0.06);
      }
      people.dispose();
    }
  });
  it('takes a hand from one thing to the next without a jump, and to the headset wherever the head is turned', () => {
    const { people, at } = troupe(build(1));
    const palm = (): THREE.Vector3 => at(0, 'hand.R', figure.rest['hand.R'].from);
    const cup = new THREE.Vector3(-0.112, 1.632, 0.055);
    const look: P3 = [2, 1.6, 3];
    let was: THREE.Vector3 | null = null;
    let most = 0;
    for (let k = 0; k < 240; k++) {
      const what = [{}, { right: [0.4, 1.1, 0.2] as P3 }, { ear: 'right' as const }, {}][Math.floor(k / 60)];
      people.pose(0, { ...standing, look, ...what, dt: 1 / 60 });
      const now = palm();
      if (was) most = Math.max(most, now.distanceTo(was));
      was = now;
      if (k === 179) expect(now.distanceTo(at(0, 'head', cup))).toBeLessThan(0.12);
    }
    expect(most).toBeLessThan(0.08);
    expect(most).toBeGreaterThan(0.01);
    people.dispose();
  });
  it('lays both hands palm down, however far he is turned from the desk', () => {
    const { people, at } = troupe(build(1));
    for (const a of [0, -0.6, -1.4]) {
      for (let k = 0; k < 60; k++) people.pose(0, { ...standing, a, sit: true, hip: 0.72, lean: 0.16, left: [0.33, 1.03, -0.16], right: [0.31, 1.03, 0.1], flat: true, dt: 1 / 60 });
      for (const [s, q] of [['L', 1], ['R', -1]] as const) {
        // As modelled the thumb is to the front, so the palm looks across to the other hand.
        const { from } = figure.rest[`hand.${s}`];
        const [wrist, thumb, knuckles] = [from, from.clone().add(new THREE.Vector3(0, 0, 0.1)), figure.rest[`grip.${s}`].from].map(o => at(0, `hand.${s}`, o));
        expect(new THREE.Vector3().crossVectors(knuckles.sub(wrist), thumb.sub(wrist)).multiplyScalar(q).normalize().y, `${s} ${a}`).toBeLessThan(-0.6);
      }
    }
    people.dispose();
  });
  it('turns the head to what is looked at, and no further than a neck goes', () => {
    const { people, at } = troupe(build(1));
    const facing = (look: P3): number => {
      for (let k = 0; k < 120; k++) people.pose(0, { ...standing, look, dt: 1 / 60 });
      const c = figure.rest.head.from;
      const d = at(0, 'head', c.clone().add(new THREE.Vector3(0, 0, 0.1))).sub(at(0, 'head', c));
      return Math.atan2(d.z, d.x);
    };
    expect(facing([5, 1.6, 0])).toBeCloseTo(0, 0);
    expect(facing([5, 1.6, 5])).toBeCloseTo(Math.PI / 4, 1);
    expect(Math.abs(facing([-5, 1.6, -3]))).toBeLessThan(1.7);
    people.dispose();
  });
  it('never lets a pose come apart, on a stool, on one knee or on the run', () => {
    const { people } = troupe(build(0.95));
    for (const more of [{ sit: true, hip: 0.72 }, { hip: 0.45, lean: 0.6 }, { run: 1, step: 2 }, { left: [0, 1, 0] as P3, right: [3, 0, 3] as P3 }]) {
      people.pose(0, { ...standing, ...more, dt: 1 / 60 });
      const store = sheet(people);
      expect(store.every(Number.isFinite)).toBe(true);
      expect(Math.max(...store.map(Math.abs))).toBeLessThan(6);
    }
    people.dispose();
  });
});

/** What the card is told of somebody beside his bones, in the order of `state` in figure.ts. */
const told = (people: Troupe, i: number): number[] => [...sheet(people).slice((i * WIDE + BONES.length * 3) * 4, (i + 1) * WIDE * 4)];
/** Who is drawn, by the name of the shape: only those with a picture's worth of triangles. */
const drawn = (people: Troupe): Record<'suit' | 'shirt' | 'head' | 'far' | 'suitMid' | 'shirtMid' | 'headMid', number[]> => {
  const [suit, shirt, head, far, suitMid, shirtMid, headMid] = (people.mesh.children as THREE.Mesh[]).slice(0, 7).map(m => {
    const g = m.geometry as THREE.InstancedBufferGeometry;
    return [...(g.getAttribute('aRow').array as Float32Array).slice(0, g.instanceCount)];
  });
  return { suit, shirt, head, far, suitMid, shirtMid, headMid };
};
const grey = new THREE.Color(0.2, 0.2, 0.2);
/** A camera at x, y, z that looks along -x. */
const camera = (x: number, z: number, aspect = 1.78): THREE.PerspectiveCamera => {
  const c = new THREE.PerspectiveCamera(40, aspect, 0.1, 500);
  c.position.set(x, 1.6, z);
  c.lookAt(x - 10, 1.2, z);
  c.updateMatrixWorld();
  return c;
};

describe('close to', () => {
  it('knows every finger, joint by joint, of all four hands', () => {
    const bent = figure.facts.fingers;
    expect(bent).toHaveLength(5);
    for (const g of [figure.near, figure.shirt]) for (const side of [1, -1]) {
      const [place, bone, weight] = ['position', 'aBone', 'aWeight'].map(n => g.attributes[n]);
      const { wrist, along, palm, thumb } = handOf(figure);
      for (let f = 0; f < 5; f++) {
        let [much, count] = [0, 0];
        // Its last joint and its tip belong to nobody else, and the tip turns with all three.
        const tip = new THREE.Vector3(...bent[f][3]);
        let near = 1;
        for (let k = 0; k < place.count; k++) {
          if (weight.getComponent(k, 2) || bone.getComponent(k, 3) === 0 || bone.getComponent(k, 2) !== f + 1 || Math.sign(place.getX(k)) !== side) continue;
          count++;
          const p = new THREE.Vector3(Math.abs(place.getX(k)), place.getY(k), place.getZ(k)).sub(wrist);
          const far = p.set(p.dot(along), p.dot(palm), p.dot(thumb)).distanceTo(tip);
          if (far < near) [near, much] = [far, bone.getComponent(k, 3) / 80];
        }
        expect(count, `finger ${f}`).toBeGreaterThan(12);
        expect(near).toBeLessThan(0.02);
        expect(much, `the tip of finger ${f}`).toBeGreaterThan(2.3);
      }
    }
  });
  it('tells the card how far elbows and knees are bent, which arms are up and how closed the hands are', () => {
    const people = createTroupe(figure, 1);
    settle(people, { left: [0.3, 1.95, -0.2], right: [0.25, 1.05, 0.2], grip: [1, 0] });
    const [left, right] = told(people, 0);
    const arms = told(people, 0);
    expect(left).toBeGreaterThan(0.95);
    expect(right).toBeLessThan(0.05);
    expect(arms[12], 'the left arm is up').toBeGreaterThan(0.5);
    expect(arms[13], 'and the right one is not').toBeLessThan(0.1);
    expect(arms[7], 'a bent elbow').toBeGreaterThan(arms[6] + 0.3);
    const upright = arms[8];
    settle(people, { hip: 0.5, lean: 0.4 });
    expect(told(people, 0)[8]).toBeGreaterThan(upright + 1.2);
  });
  it('has a face that goes with the work, and blinks', () => {
    const people = createTroupe(figure, 1);
    settle(people, {});
    expect(told(people, 0)[4]).toBeLessThan(0.05);
    settle(people, { hip: 0.5, lean: 0.4, left: [0.5, 0.4, -0.1], right: [0.5, 0.4, 0.1] });
    expect(told(people, 0)[4]).toBeGreaterThan(0.4);
    settle(people, { right: [0.2, 1.95, 0.22] });
    expect(told(people, 0)[2], 'glad, with a fist in the air').toBeGreaterThan(0.25);
    let shut = 0;
    for (let k = 0; k < 720; k++) {
      people.pose(0, { ...standing, dt: 1 / 60 });
      shut += Number(told(people, 0)[5] > 0.5);
    }
    // Twelve seconds: two or three times, a few pictures each.
    expect(shut).toBeGreaterThan(3);
    expect(shut).toBeLessThan(60);
  });
  it('lets no two neighbours go down in the same way', () => {
    const people = createTroupe(figure, 12);
    const at = reads(people);
    for (let i = 0; i < 12; i++) for (let k = 0; k < 40; k++) people.pose(i, { ...standing, hip: 0.5, lean: 0.4, dt: 1 / 60 });
    const how = Array.from({ length: 12 }, (_, i) => (['L', 'R'] as const).map(s => at(i, `foot.${s}`, figure.rest[`foot.${s}`].from).x));
    const kind = how.map(([l, r]) => (Math.abs(l - r) < 0.35 ? 'both' : l < r ? 'left' : 'right'));
    for (let i = 1; i < 12; i++) expect(kind[i], `${i}`).not.toBe(kind[i - 1]);
    expect(new Set(kind).size).toBe(3);
  });
  it('gives the few that are drawn in full to those in the picture, and keeps to them', () => {
    const few: Figure = { ...figure, most: 3 };
    const people = createTroupe(few, 8);
    for (let i = 0; i < 8; i++) {
      people.wear(i, grey, grey, grey, 0, lookOf('albion', 1, 'crew'));
      // Four in front of the camera, four nearer to it but behind.
      people.pose(i, { ...standing, x: i < 4 ? -4 - i * 0.4 : 1.2, z: (i % 4) * 0.5 - 0.75, dt: 1 / 60 });
    }
    few.view = camera(0, 0);
    people.flush(few.view.position);
    const { suit, suitMid } = drawn(people);
    expect([...suit, ...suitMid].sort()).toEqual([0, 1, 2]);
    few.view = undefined;
    people.flush(new THREE.Vector3(0, 1.6, 0));
    expect(drawn(people).suit.every(i => i >= 4), 'which is not simply the nearest').toBe(true);
  });
  it('draws those far off on a phone with fewer still, and throws every shadow with those', () => {
    const own: Figure = { ...figure, most: 3, view: camera(0, 0) };
    const people = createTroupe(own, 3);
    for (const i of [0, 1, 2]) {
      people.wear(i, grey, grey, grey, 0, { ...lookOf('albion', 1, 'crew'), helmet: false });
      people.pose(i, { ...standing, x: [-3, -14, -30][i], dt: 1 / 60 });
    }
    const wee = (people.mesh.children as THREE.Mesh[])[7];
    const rows = (): number[] => [...((wee.geometry as THREE.InstancedBufferGeometry).getAttribute('aRow').array as Float32Array)];
    people.flush(own.view!.position);
    const { suit, far, suitMid } = drawn(people);
    expect([...suit, ...suitMid, ...far]).not.toContain(2);
    // Half a number is a shadow and nothing else.
    expect(rows().slice(0, 3)).toEqual([0.5, expect.any(Number), 2]);
    expect((people.mesh.children as THREE.Mesh[]).filter(m => m.castShadow)).toEqual([wee]);
    expect(figure.wee.count).toBeLessThan(figure.far.index!.count * 0.7);
    expect(figure.wee.count).toBeGreaterThan(figure.far.index!.count * 0.4);
    // None of them loses his head for it.
    const at = figure.far.getAttribute('position');
    const heads = (list: { count: number; getX(k: number): number }): number => Array.from({ length: list.count }, (_, k) => at.getY(list.getX(k))).filter(y => y > 1.55).length;
    expect(heads(figure.wee)).toBeGreaterThan(heads(figure.far.index!) * 0.7);
    people.dispose();
  });
  it('draws those a little way off with fewer triangles between the same corners', () => {
    const own: Figure = { ...figure, view: camera(0, 0) };
    const people = createTroupe(own, 2);
    for (const i of [0, 1]) {
      people.wear(i, grey, grey, grey, 0, { ...lookOf('albion', 1, 'crew'), helmet: false });
      people.pose(i, { ...standing, x: i ? -14 : -3, dt: 1 / 60 });
    }
    people.flush(own.view!.position);
    expect(drawn(people)).toMatchObject({ suit: [0], head: [0], suitMid: [1], headMid: [1] });
    const { mid, near, shirt, head } = figure;
    for (const [few, whole] of [[mid.near, near], [mid.shirt, shirt], [mid.head, head]] as const) {
      expect(few.count).toBeLessThan(whole.index!.count * 0.62);
      expect(few.count).toBeGreaterThan(whole.index!.count * 0.25);
      expect((few.array as Uint16Array).reduce((a, b) => Math.max(a, b), 0)).toBeLessThan(whole.getAttribute('position').count);
    }
  });
  it('has its corners once, however many troupes there are, and one that goes leaves them be', () => {
    const [a, b] = [createTroupe(figure, 1), createTroupe(figure, 1)];
    const shape = (t: Troupe): THREE.BufferGeometry => (t.mesh.children[0] as THREE.Mesh).geometry;
    expect(shape(a).getAttribute('position')).toBe(shape(b).getAttribute('position'));
    const gone: string[] = [];
    // What three takes off the card when a geometry goes is whatever is still on it.
    for (const m of a.mesh.children.slice(0, 7) as THREE.Mesh[]) m.geometry.addEventListener('dispose', e => gone.push(...Object.keys(e.target.attributes), ...(e.target.index ? ['index'] : [])));
    a.dispose();
    expect(new Set(gone)).toEqual(new Set(['aRow']));
    expect(shape(b).getAttribute('position').count).toBeGreaterThan(1000);
  });
  it('opens a mouth where the lips of every face meet', () => {
    const line = figure.facts.lips;
    const place = figure.head.getAttribute('position');
    const forms = figure.forms.image as unknown as { data: Uint16Array; width: number; height: number };
    const [above, below] = [[] as number[], [] as number[]];
    for (let k = 0; k < place.count; k++) if (Math.abs(place.getX(k)) < 0.013 && place.getZ(k) > figure.facts.middle[2] + 0.06 && Math.abs(place.getY(k) - line) < 0.008) (place.getY(k) - line - 0.04 * Math.abs(place.getX(k)) > 0 ? above : below).push(k);
    expect(Math.min(above.length, below.length)).toBeGreaterThan(3);
    const rows = forms.height / figure.facts.faces.length;
    const high = (k: number, f: number): number => THREE.DataUtils.fromHalfFloat(forms.data[((f * rows + Math.floor(k / (forms.width / 2))) * (forms.width / 2) + (k % (forms.width / 2))) * 8 + 1]);
    // The lips of one are nowhere near those of another, but on each the one lies over the other.
    figure.facts.faces.forEach((_, f) => expect(Math.min(...above.map(k => high(k, f))), `face ${f}`).toBeGreaterThan(Math.max(...below.map(k => high(k, f))) - 0.0035));
  });
});

describe('after the stop', () => {
  const stop = (more: Partial<PitStop>): PitStop => ({ phase: 'stop', left: 1, total: 4, jobs: [], off: 0, late: 0, held: false, ...more });
  it('tells a perfect one from one like any other and from one that cost time', () => {
    for (const [more, how] of [[{ gain: 0.3 }, 1], [{}, 0], [{ late: 1.4 }, -1]] as const) {
      const p = stop(more);
      expect(wentOf(p, 10)).toBeNull();
      p.phase = 'out';
      expect(wentOf(p, 11)).toEqual({ how, at: 11 });
      expect(wentOf(p, 13), 'and does not start again').toEqual({ how, at: 11 });
    }
    const held = stop({ gain: 0.3, phase: 'out', wait: { by: -1, time: 0.5, past: [] } });
    expect(wentOf(held, 12)!.how, 'one that was kept waiting').toBe(-1);
    expect(wentOf(null, 1)).toBeNull();
  });
  it('is shown by arms in the air, or by hands on heads and hips', () => {
    for (let seed = 0; seed < 12; seed++) {
      const at = (how: number, since: number): Pose => {
        const p = { ...standing };
        reacts(p, how, since, seed);
        return p;
      };
      const [glad, sorry] = [at(1, 0.6), at(-1, 1.4)];
      expect(glad.mood!.smile).toBeGreaterThan(0.5);
      expect(sorry.mood!.smile ?? 0).toBe(0);
      expect(sorry.look![1], 'looks at the ground').toBeLessThan(0.5);
      for (const p of [glad, sorry, at(0, 0.6)]) for (const h of [p.left, p.right]) if (h) expect(Math.hypot(h[0], h[1] - 1.45, h[2])).toBeLessThan(0.75);
    }
  });
});

describe('the pit wall and the garages', () => {
  /** Everybody there on one circuit, with nothing built round them. */
  const paddock = (id: 'montmelo' | 'interlagos', wet = false): { mates: Mate[]; t: ReturnType<typeof buildTrack>; car: (rank: number, away: number) => THREE.Vector3 } => {
    const t = buildTrack(id, wet);
    const nothing = new Proxy({}, { get: () => () => undefined }) as unknown as Soup;
    const heading = (i: number): number => Math.atan2(t.tz[(i + t.n) % t.n], t.tx[(i + t.n) % t.n]);
    const mates = buildPaddock({ t, P: () => nothing, heading, garages: garagesAt(() => true), signs: () => nothing, boards: () => nothing });
    /** What the shadows are drawn round while a team's car is `away` metres short of its box. */
    const car = (rank: number, away: number): THREE.Vector3 => {
      const i = (Math.floor((boxAt(rank) - away) / DS) + t.n) % t.n;
      const side = pitSide(t);
      const d = side * ((side > 0 ? t.wallR : t.wallL)[i] + BOX);
      const a = heading(i);
      return new THREE.Vector3(t.x[i] - t.tz[i] * d + Math.cos(a) * 24, t.y[i], t.z[i] + t.tx[i] * d + Math.sin(a) * 24);
    };
    return { mates, t, car };
  };
  it('answers a stop from the garage, at once and each in his own way', () => {
    const { t, car } = paddock('montmelo');
    const nothing = new Proxy({}, { get: () => () => undefined }) as unknown as Soup;
    const heading = (i: number): number => Math.atan2(t.tz[(i + t.n) % t.n], t.tx[(i + t.n) % t.n]);
    for (const id of [TEAM_IDS[1], TEAM_IDS[4], TEAM_IDS[7]]) for (const how of [1, -1]) {
      const mates = buildPaddock({ t, P: () => nothing, heading, garages: garagesAt(() => true), signs: () => nothing, boards: () => nothing, mine: id });
      const own = mates.filter(m => m.team === id);
      const [dt, leaves] = [1 / 60, 5];
      const ups = new Set<number>();
      for (let e = -20; e < leaves + 1.6; e += dt) {
        const at = car(TEAMS[id].rank, e < -4 ? -20 * (e + 4) : e < leaves ? 0 : -3.2 * (e - leaves) ** 2);
        own.forEach((m, i) => {
          m.act!(100 + e, dt, at, e > leaves ? { how, at: 100 + leaves } : null);
          if (e < leaves) return;
          const { pose: p } = m;
          const high = [p.left, p.right].filter(h => h && h[1] - p.y > 1.6);
          if (e < leaves + 0.6 && high.length) ups.add(i);
          // A hand over a face that is glad belongs to a stop to be glad of.
          if (how < 0) for (const h of high) expect(Math.hypot(h![0] - p.x, h![2] - p.z), 'a hand to the head').toBeLessThan(0.16);
          if (how < 0) expect(p.mood?.smile ?? 0).toBe(0);
        });
      }
      if (how > 0) expect(ups.size, id).toBeGreaterThanOrEqual(3);
    }
  });
  it('cheers for a car that comes home on the podium: its own people at the wall and in the garage, each in his own way, and nobody else\'s', () => {
    const { t, car } = paddock('montmelo');
    const nothing = new Proxy({}, { get: () => () => undefined }) as unknown as Soup;
    const heading = (i: number): number => Math.atan2(t.tz[(i + t.n) % t.n], t.tx[(i + t.n) % t.n]);
    const id = TEAM_IDS[4];
    const cheer = (won: boolean): { own: number; all: number; others: number; ways: number; starts: number[] } => {
      const mates = buildPaddock({ t, P: () => nothing, heading, garages: garagesAt(() => true), signs: () => nothing, boards: () => nothing, mine: id });
      const up = new Set<Mate>();
      const ways = new Set<string>();
      const starts = new Map<Mate, number>();
      const dt = 1 / 60;
      for (let e = -3; e < 3; e += dt) {
        // By at speed, the flag at nought.
        const at = car(TEAMS[id].rank, -60 * e);
        for (const m of mates) {
          m.act!(50 + e, dt, at, won && e > 0 ? { how: 1, at: 50 } : null);
          const { pose: p } = m;
          const high = [p.left, p.right].map(h => Boolean(h && h[1] - p.y > 1.6));
          if (e < 0 || !high.some(Boolean) || (p.mood?.smile ?? 0) < 0.6) continue;
          if (!up.has(m)) starts.set(m, e);
          up.add(m);
          if (e > 1.2 && e < 1.2 + dt) ways.add([...high, ...[p.left, p.right].map(h => h && Math.round((h[1] - p.y) * 20))].join());
        }
      }
      const own = mates.filter(m => m.team === id);
      return { own: own.filter(m => up.has(m)).length, all: own.length, others: [...up].filter(m => m.team !== id).length, ways: ways.size, starts: [...starts.values()] };
    };
    const won = cheer(true);
    expect(won.own).toBeGreaterThanOrEqual(3);
    expect(won.others).toBe(0);
    expect(won.ways).toBeGreaterThan(1);
    // Not as one man, and nobody late.
    expect(Math.max(...won.starts)).toBeLessThan(1);
    expect(new Set(won.starts.map(v => v.toFixed(2))).size).toBeGreaterThan(1);
    expect(cheer(false).own).toBe(0);
  });
  it('claps without one hand going through the other, and never two alike', () => {
    for (let n = 0; n < 40; n++) for (let k = 0; k < 300; k++) expect(claps(k / 60, n)).toBeGreaterThanOrEqual(0.03);
    const met = (n: number): number[] => Array.from({ length: 300 }, (_, k) => k).filter(k => claps(k / 60, n) < claps((k - 1) / 60, n) && claps(k / 60, n) <= claps((k + 1) / 60, n));
    expect(met(3).length).toBeGreaterThan(8);
    expect(new Set(Array.from({ length: 12 }, (_, n) => met(n).join())).size).toBe(12);
    // Nor does he keep time like a clock.
    const beats = met(5).map((k, i, a) => k - (a[i - 1] ?? 0)).slice(1);
    expect(Math.max(...beats) - Math.min(...beats)).toBeGreaterThan(2);
  });
  /** What somebody can be seen to be about. */
  const about = ({ pose: p }: Mate): string => [p.fold, p.ear, p.flat, p.up, Boolean(p.left), Boolean(p.right), p.lean.toFixed(2), p.look?.map(v => v.toFixed(0)).join()].join();

  it('has something else to do every few seconds, each in his own time', () => {
    const { mates, car } = paddock('montmelo');
    const far = car(1, 900);
    const did = mates.map(() => new Set<string>());
    const was = mates.map(about);
    let [most, all] = [0, 0];
    for (let k = 0; k < 60 * 20; k++) {
      let begun = 0;
      mates.forEach((m, n) => {
        m.act!(k / 60, 1 / 60, far);
        const now = about(m);
        did[n].add(now);
        if (k && now !== was[n]) begun++;
        was[n] = now;
      });
      most = Math.max(most, begun);
      all += begun;
    }
    expect(Math.min(...did.map(d => d.size))).toBeGreaterThanOrEqual(2);
    expect(did.filter(d => d.size > 2).length / did.length).toBeGreaterThan(0.75);
    // Of sixty people never more than a few at the same moment, though of two who talk to one another both change when the word passes.
    expect(most).toBeLessThan(mates.length / 6);
    expect(all).toBeGreaterThan(mates.length * 4);
  });
  it('has pairs who talk: face to face, one at a time and by turns, with the mouth of whoever has the word', () => {
    const { mates, car } = paddock('montmelo');
    const far = car(1, 900);
    const said = new Map<string, Set<number>>();
    let [talks, both] = [0, 0];
    for (let k = 0; k < 60 * 40; k++) {
      for (const m of mates) m.act!(k / 60, 1 / 60, far);
      if (k % 6) continue;
      const eyes = mates.map(({ pose: p }) => mates.findIndex(({ pose: q }) => q !== p && p.look && Math.hypot(p.look[0] - q.x, p.look[2] - q.z) < 0.01));
      eyes.forEach((n, i) => {
        if (n <= i || eyes[n] !== i) return;
        talks++;
        // The one with the word opens his mouth now and then, the other never.
        const open = [mates[i], mates[n]].map(m => m.pose.mood?.open ?? 0);
        if (Math.min(...open) > 0) both++;
        const key = `${i} ${n}`;
        said.set(key, said.get(key) ?? new Set());
        open.forEach((o, q) => o > 0.1 && said.get(key)!.add(q));
        for (const [a, b] of [[i, n], [n, i]]) {
          const { pose: p } = mates[a];
          expect(p.look![1] - mates[b].pose.y, 'at the face').toBeGreaterThan(1);
          expect(p.look![1] - mates[b].pose.y).toBeLessThan(1.75);
        }
      });
    }
    expect(both).toBe(0);
    expect(said.size).toBeGreaterThanOrEqual(12);
    expect([...said.values()].every(s => s.size === 2), 'both have had something to say').toBe(true);
    expect(talks / 400 / said.size, 'not the whole time').toBeLessThan(0.8);
  });
  it('follows the player’s own stop: never two breaths in the same way, and from one end of the car to the other', () => {
    const { t, car } = paddock('montmelo');
    const nothing = new Proxy({}, { get: () => () => undefined }) as unknown as Soup;
    const heading = (i: number): number => Math.atan2(t.tz[(i + t.n) % t.n], t.tx[(i + t.n) % t.n]);
    const own = buildPaddock({ t, P: () => nothing, heading, garages: garagesAt(() => true), signs: () => nothing, boards: () => nothing, mine: 'rossa' }).filter(m => m.team === 'rossa');
    const at = car(TEAMS.rossa.rank, 0);
    const [ways, looks] = [own.map(() => new Set<string>()), own.map(() => new Set<string>())];
    for (let k = 0; k < 60 * 7; k++) own.forEach((m, i) => {
      m.act!(k / 60, 1 / 60, at);
      if (k < 90) return;
      ways[i].add([m.pose.fold, m.pose.ear, Boolean(m.pose.left), Boolean(m.pose.right)].join());
      looks[i].add(m.pose.look?.map(v => v.toFixed(0)).join() ?? '');
    });
    // Those with their hands full can only look about.
    expect(ways.filter(w => w.size >= 3).length).toBeGreaterThanOrEqual(3);
    expect(looks.filter(l => l.size >= 2).length, looks.map(l => l.size).join()).toBeGreaterThanOrEqual(own.length - 1);
  });
  it('watches the car, but never all of them at once', () => {
    const { mates, car } = paddock('montmelo');
    const { rank } = TEAMS.rossa;
    const mine = mates.filter(m => m.team === 'rossa');
    const at = car(rank, 0);
    const h = new THREE.Vector3();
    let [least, most, sum] = [1, 0, 0];
    for (let k = 0; k < 60 * 30; k++) {
      let eyes = 0;
      for (const m of mine) {
        m.act!(k / 60, 1 / 60, at);
        if (m.pose.look && h.set(...m.pose.look).distanceTo(new THREE.Vector3(at.x, 0, at.z).setY(m.pose.look[1])) > 23.9 && Math.abs(h.y - at.y - 0.55) < 1e-6) eyes++;
      }
      if (k < 300) continue;
      least = Math.min(least, eyes / mine.length);
      most = Math.max(most, eyes / mine.length);
      sum += eyes / mine.length / 1500;
    }
    // Most of them, it being their own; each of them looks away now and then.
    expect(sum).toBeGreaterThan(0.6);
    expect(sum).toBeLessThan(0.95);
    expect(most - least).toBeGreaterThan(0.15);
  });
  it('is not the same picture at every team', () => {
    const { mates, t } = paddock('montmelo');
    const pictures = TEAM_IDS.map(id => mates.filter(m => m.team === id).map(m => {
      const u = boxAt(TEAMS[id].rank);
      const i = (Math.floor(u / DS) + t.n) % t.n;
      return `${((m.pose.x - t.x[i]) * t.tx[i] + (m.pose.z - t.z[i]) * t.tz[i]).toFixed(0)}`;
    }).join());
    expect(new Set(pictures).size).toBeGreaterThanOrEqual(4);
    expect(fromLine(t, 5)).toBe(5);
  });
  it('gives nobody a hold he cannot reach, on either side of the road', () => {
    for (const id of ['montmelo', 'interlagos'] as const) {
      const { mates, car } = paddock(id);
      const people = createTroupe(figure, mates.length);
      const grey = new THREE.Color(0.2, 0.2, 0.2);
      mates.forEach((m, i) => people.wear(i, grey, grey, grey, 0, m.look));
      const at = reads(people);
      const far = car(1, 900);
      const held = mates.map(() => [0, 0]);
      const was = mates.map((): (readonly [number, number, number] | null)[] => [null, null]);
      let [asked, worst] = [0, ''];
      let most = 0;
      for (let k = 0; k < 60 * 24; k++) mates.forEach((m, i) => {
        m.act!(k / 60, 1 / 60, far);
        people.pose(i, { ...m.pose, dt: 1 / 60 });
        ([['L', m.pose.left], ['R', m.pose.right]] as const).forEach(([s, goal], n) => {
          // Once he has had time to get there from the last one.
          held[i][n] = goal && was[i][n] && Math.hypot(...goal.map((v, q) => v - was[i][n]![q])) < 0.06 ? held[i][n] + 1 : 0;
          was[i][n] = goal;
          if (held[i][n] < 50 || k % 6) return;
          asked++;
          const { from } = figure.rest[`hand.${s}`];
          // The palm, or the knuckles where it is a fist.
          const d = at(i, `hand.${s}`, from.clone().lerp(figure.rest[`grip.${s}`].from, 0.75)).distanceTo(new THREE.Vector3(...goal!));
          if (d > most) [most, worst] = [d, `${m.team} ${i} ${s} ${JSON.stringify(m.pose.flat ?? '')}`];
        });
      });
      expect(asked).toBeGreaterThan(1000);
      expect(most, `${id} ${worst}`).toBeLessThan(0.09);
      people.dispose();
    }
  });
  it('puts jackets on those out in the rain, and on nobody under a roof', () => {
    expect(paddock('montmelo').mates.some(m => m.look.coat)).toBe(false);
    const { mates } = paddock('montmelo', true);
    const coats = mates.filter(m => m.look.coat);
    expect(coats.length).toBeGreaterThan(12);
    expect(coats.length).toBeLessThan(mates.length / 2);
    expect(coats.every(m => !m.look.shirt)).toBe(true);
  });
  it('gives the player a face that no other driver has', () => {
    const you = driverLook({ ...DRIVERS[0], id: 'you' });
    expect(you.face).toBeTypeOf('number');
    expect(DRIVERS.some(d => driverLook(d).face === you.face)).toBe(false);
  });
});

describe('the garages', () => {
  it('are the ones that stood when they were built, whatever is claimed in front of them later', () => {
    let free = true;
    const b = garagesAt(q => free && q !== 0);
    free = false;
    expect([b.from, b.to]).toEqual([-84, 50]);
    expect(b.at(boxAt(1))).toBe(true);
    expect(bayAt(b, boxAt(1))).toBe(true);
    expect(b.at(1)).toBe(false);
    expect(b.at(-400)).toBe(false);
  });
  /** What a team's box is given on a circuit, as the corners of its quads: how far ahead, how far beyond the pit wall, how high, and the light on them. */
  const corners = (soup: RealSoup, k: ReturnType<typeof kitAt>): { x: number; o: number; up: number; lit: number }[] => {
    const g = soup.geometry();
    const [p, f] = [g.getAttribute('position'), g.getAttribute('aFin')];
    const zero = k.spot(0, 0);
    const [c, s] = [Math.cos(k.h), Math.sin(k.h)];
    return Array.from({ length: p.count }, (_, i) => {
      const [dx, dz] = [p.getX(i) - zero[0], p.getZ(i) - zero[2]];
      return { x: dx * c + dz * s, o: (dz * c - dx * s) * k.side, up: p.getY(i) - zero[1], lit: f.getY(i) };
    });
  };
  it('are dressed and lit behind every box of every circuit, and nothing of them is in the lane', () => {
    for (const id of Object.keys(CIRCUITS) as (keyof typeof CIRCUITS)[]) {
      const t = buildTrack(id);
      const heading = (i: number): number => Math.atan2(t.tz[(i + t.n) % t.n], t.tx[(i + t.n) % t.n]);
      const soups = new Map<number, RealSoup>();
      const P = (i: number): RealSoup => soups.get(i) ?? soups.set(i, new RealSoup()).get(i)!;
      const other = new RealSoup();
      let free = true;
      const garages = garagesAt(() => free);
      free = false;
      const mates = buildPaddock({ t, P, heading, garages, signs: () => other, boards: () => other });
      for (let rank = 1; rank <= 8; rank++) {
        const at = Math.floor(boxAt(rank) / DS);
        const all = corners(P(at), kitAt(t, P(at), pitSide(t), boxAt(rank), heading(at)));
        const inside = all.filter(c => c.o > PAVED + 0.4 && c.lit > 4.3);
        expect(inside.length, `${id} ${rank}`).toBeGreaterThan(1800);
        // The cabinet at the wall of the box and what else stands beyond the car, but nothing where the car is.
        expect(all.filter(c => Math.abs(c.x) < 2.5 && c.o > BOX - 1 && c.o < BOX + 1.6).length, `${id} ${rank}`).toBe(0);
      }
      expect(mates.filter(m => m.lit).length, id).toBeGreaterThanOrEqual(16);
      expect(mates.filter(m => m.lit).every(m => m.pose.y !== undefined)).toBe(true);
    }
  });
  it('are brightest under their tubes, dim at the door, and dark over the tubes', () => {
    const floor = (o: number): number => lampsOn(o, FLOOR, 0, 1, 0);
    expect(floor(1.6)).toBeGreaterThan(floor(-0.1) * 1.5);
    expect(lampsOn(5.7, 1.6, -1, 0, 0)).toBeGreaterThan(0.45);
    expect(lampsOn(3, 3.3, 0, -1, 0)).toBeLessThan(lampsOn(5.7, 1.6, -1, 0, 0) * 0.6);
  });
  it('are awnings where there is no room for them, which leave the car its box and the road behind its barrier', () => {
    const nothing = new RealSoup();
    for (const id of ['monaco', 'interlagos'] as const) {
      const t = buildTrack(id);
      const heading = (i: number): number => Math.atan2(t.tz[(i + t.n) % t.n], t.tx[(i + t.n) % t.n]);
      for (const team of TEAM_IDS) {
        const u = boxAt(TEAMS[team].rank);
        const soup = new RealSoup();
        const k = kitAt(t, soup, pitSide(t), u, heading(Math.floor(u / DS)));
        buildAwning(k, team, nothing, nothing);
        const all = corners(soup, k);
        expect(Math.max(...all.map(c => c.up))).toBeGreaterThan(2.8);
        // Behind the barrier is another road here and there.
        expect(Math.max(...all.map(c => c.o)), `${id} ${team}`).toBeLessThan(PAVED + 0.35);
        // Nobody walks into its poles: they are over by the barrier, and its roof is above every head.
        const out = all.filter(c => c.up < 2 && c.o < PAVED - 0.65);
        expect(out.filter(c => Math.abs(c.x) < 6 || c.o < BOX + 1.2).map(c => [c.x, c.o, c.up].map(v => v.toFixed(2)).join()).slice(0, 4), `${id} ${team}`).toEqual([]);
      }
    }
  });
});

describe('a driver’s suit', () => {
  const grey = new THREE.Color(0.2, 0.2, 0.2);
  const driver = DRIVERS[0];
  /** What the card is told of one person's clothes, and what was lettered for him. */
  const dressedAs = (look: Look, wet = false): { dress: Float32Array; lettered: string[] } => {
    const lettered: string[] = [];
    const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : k === 'fillText' ? (text: string) => void lettered.push(text) : () => undefined), set: () => true });
    const was = globalThis.document;
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
    const people = createTroupe({ ...figure, wet }, 1);
    lettered.length = 0;
    people.wear(0, grey, grey, grey, 0, look);
    vi.stubGlobal('document', was);
    const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
    ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
    const dress = (s.uniforms.dress.value.image.data as Float32Array).slice();
    people.dispose();
    return { dress, lettered };
  };
  /** The last of the twelve things the card is told: a belt’s colour, and which place on the sheet of lettering. */
  const stitched = (d: Float32Array): number[] => [...d.slice(11 * 4, 12 * 4)];

  it('has his number and his name lettered for it, and a belt off his helmet, and a mechanic has none of them', () => {
    const his = dressedAs(driverLook(driver));
    const theirs = dressedAs(lookOf('albion', 1, 'crew'));
    expect(his.lettered).toEqual([String(driver.number), driver.short]);
    const belt = stitched(his.dress);
    expect(belt[3]).toBe(1);
    const helmet = driver.helmet.map(c => new THREE.Color(c));
    expect(helmet.some(c => Math.abs(c.r - belt[0]) + Math.abs(c.g - belt[1]) + Math.abs(c.b - belt[2]) < 0.001)).toBe(true);
    expect(theirs.lettered).toEqual([]);
    expect(stitched(theirs.dress)).toEqual([0, 0, 0, 0]);
  });
  it('is never put under a rain jacket, which would hide it', () => {
    const coated = (look: Look): number => dressedAs(look, true).dress[6 * 4 + 3];
    expect(coated({ ...driverLook(driver), helmet: false })).toBe(0);
    expect(coated({ ...lookOf('albion', 0, 'crew'), helmet: false, tied: false })).toBe(1);
  });
});

describe('a forearm', () => {
  it('tapers to its cuff and is no longer a tube', () => {
    const [from, to] = figure.facts.bones['fore.L'].map(q => new THREE.Vector3(...(q as P3)));
    const along = to.clone().sub(from);
    const { position, aCode } = figure.near.attributes;
    const round = (a: number, b: number): number => {
      const by: number[] = [];
      for (let k = 0; k < position.count; k++) {
        const p = new THREE.Vector3().fromBufferAttribute(position, k).sub(from);
        const u = p.dot(along) / along.lengthSq();
        const r = p.addScaledVector(along, -u).length();
        if (aCode.getX(k) === 0 && u >= a && u < b && r < 0.12) by.push(r);
      }
      return by.reduce((x, y) => x + y, 0) / by.length;
    };
    expect(round(0.5, 0.75)).toBeLessThan(0.052);
    expect(round(0.5, 0.75) / round(0, 0.25)).toBeLessThan(0.75);
  });
});
