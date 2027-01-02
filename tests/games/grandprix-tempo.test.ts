/** How long things take when a person does them, on the drawn figures sixty times a second: the winner's cup here, and how long the whole of it is. Getting out of the car has its own in `grandprix-arrival.test.ts`. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createTroupe, handOf, loadShapes, type Figure, type P3 } from '../../src/games/grandprix/gl/figure';
import { createArrival, type Place } from '../../src/games/grandprix/arrival';
import { celebrates as does, createCeremony, PLAIN, STAIRS, STEPS, underfoot, type Ceremony, type Story } from '../../src/games/grandprix/ceremony';

const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R'] as const;
type Bone = (typeof BONES)[number];
let figure: Figure;
beforeAll(async () => {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, most: 1e9 };
});
describe('the weight of the cup', () => {
  type Joint = 'hips' | 'neck' | 'sL' | 'sR' | 'wL' | 'wR' | 'fL' | 'fR' | 'pL' | 'pR';
  interface Played { plan: Ceremony; mine: number; poses: ReturnType<typeof does>['pose'][]; joints: Record<Joint, THREE.Vector3>[] }
  /** The player on each of the three steps, drawn at sixty to the second, three races each. */
  let played: Played[];
  beforeAll(() => {
    // And two in which a hand of his own wakes while he is still coming up from putting something down.
    const races: [number, number, Partial<Story>][] = [...[0, 1, 2].flatMap(mine => [1, 3, 44].map((seed): [number, number, Partial<Story>] => [mine, seed, {}])), [0, 12, { title: true }], [0, 555, { duel: 1, tall: [0.95, 1.05, 1] }]];
    played = races.map(([mine, seed, told]) => {
      const plan = createCeremony(seed, { ...PLAIN, mine, rival: mine === 0 ? 2 : 0, ...told });
      const people = createTroupe(figure, 1);
      const grey = new THREE.Color(0.2, 0.2, 0.2);
      people.wear(0, grey, grey, grey, 0);
      const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
      ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
      const store = s.uniforms.bones.value.image.data as Float32Array;
      const at = (bone: Bone, of: Bone = bone): THREE.Vector3 => {
        const o = BONES.indexOf(bone) * 12;
        const p = figure.rest[of].from;
        return new THREE.Vector3(...([0, 4, 8].map(r => store[o + r] * p.x + store[o + r + 1] * p.y + store[o + r + 2] * p.z + store[o + r + 3]) as P3));
      };
      const inPalm = (side: 'L' | 'R'): THREE.Vector3 => {
        const { wrist, along, palm } = handOf(figure);
        const v = wrist.clone().addScaledVector(along, 0.09).addScaledVector(palm, 0.028);
        const o = BONES.indexOf(`hand.${side}`) * 12;
        if (side === 'R') v.setX(-v.x);
        return new THREE.Vector3(...([0, 4, 8].map(r => store[o + r] * v.x + store[o + r + 1] * v.y + store[o + r + 2] * v.z + store[o + r + 3]) as P3));
      };
      const poses = Array.from({ length: Math.floor(plan.until * 60) }, (_, k) => does(plan, mine, k / 60).pose);
      const joints = poses.map(p => {
        people.pose(0, { ...p, dt: 1 / 60 });
        return { hips: at('hips'), neck: at('head'), sL: at('upper.L'), sR: at('upper.R'), wL: at('hand.L'), wR: at('hand.R'), fL: at('foot.L'), fR: at('foot.R'), pL: inPalm('L'), pR: inPalm('R') };
      });
      people.dispose();
      return { plan, mine, poses, joints };
    });
  });
  const HANDS = [['left', 'sL', 'wL'], ['right', 'sR', 'wR']] as const;
  it('never whips a wrist about', () => {
    for (const { poses, joints } of played) for (let k = 1; k < joints.length; k++) for (const [, , w] of HANDS) {
      // From his own neck, in his own axes, or whoever turns round is all wrists.
      const from = (n: number): THREE.Vector3 => joints[n][w].clone().sub(joints[n].neck).applyAxisAngle(new THREE.Vector3(0, 1, 0), poses[n].a);
      expect(from(k).distanceTo(from(k - 1)), `${w} at ${(k / 60).toFixed(2)}`).toBeLessThanOrEqual(0.1);
      expect(joints[k][w].distanceTo(joints[k - 1][w]) * 60, `${w} at ${(k / 60).toFixed(2)}`).toBeLessThanOrEqual(4.5);
    }
  });
  it('keeps both hands on the cup while it comes to him, and does not let it float off beyond his reach', () => {
    for (const { plan, mine, poses, joints } of played) for (let k = Math.ceil(plan.parts[mine].gives * 60); k < (plan.parts[mine].gives + 0.65) * 60; k++) {
      for (const [side, palm] of [['left', 'pL'], ['right', 'pR']] as const) expect(joints[k][palm].distanceTo(new THREE.Vector3(...poses[k][side]!)), `${mine} ${side} at ${(k / 60).toFixed(2)}`).toBeLessThan(0.05);
    }
  });
  it('reaches for it in one movement, open-handed, and shuts its hands on arriving', () => {
    for (const { plan, mine, poses } of played) {
      const gives = Math.floor(plan.parts[mine].gives * 60);
      // Half a second off, both hands are already on their way and still open; there, they are shut.
      for (const side of [0, 1] as const) {
        expect(poses[gives - 30][side ? 'right' : 'left'], `${mine}`).not.toBeNull();
        expect((poses[gives - 30].grip as [number, number])[side], `${mine}`).toBeLessThan(0.45);
        expect((poses[gives].grip as [number, number])[side], `${mine}`).toBeGreaterThan(0.65);
      }
    }
  });
  it('starts a free hand from where it hangs, and not from inside its own shoulder', () => {
    for (const { poses, joints } of played) for (let k = 1; k < joints.length; k++) for (const [side, s] of HANDS) {
      const now = poses[k][side];
      if (now && !poses[k - 1][side]) expect(new THREE.Vector3(...now).distanceTo(joints[k - 1][s]), `${side} at ${(k / 60).toFixed(2)}`).toBeGreaterThan(0.3);
    }
  });
  it('takes a hand round in front of its shoulder, and never folds the arm double against it', () => {
    for (const { joints } of played) for (const j of joints) for (const [, s, w] of HANDS) expect(j[w].distanceTo(j[s])).toBeGreaterThan(0.15);
  });
  it('has the winner press his cup up past his face, and bring it down no faster', () => {
    for (const { plan, mine, joints } of played) {
      if (mine) continue;
      // The left is the one that never leaves the cup, and once it is up in that hand alone it has the stem, a hand's breadth above the ear.
      const over = joints.map(j => j.wL.y - j.neck.y);
      const top = plan.told.includes('lift one') ? 0.36 : 0.25;
      let k = Math.floor(plan.lifts[0] * 60);
      while (over[k] < top) k++;
      let low = k;
      while (over[low] > -0.15) low--;
      expect((k - low) / 60).toBeGreaterThanOrEqual(0.8);
      let high = Math.floor((plan.lifts[0] + 7) * 60);
      while (over[high] < top) high--;
      let down = high;
      while (over[down] > -0.15) down++;
      expect((down - high) / 60).toBeGreaterThanOrEqual(1);
    }
  });
  it('goes down on his haunches for it and comes up again like somebody with knees', () => {
    for (const { plan, mine, joints } of played) {
      const high = joints.map(j => j.hips.y - Math.min(j.fL.y, j.fR.y));
      const gives = Math.floor(plan.parts[mine].gives * 60);
      let low = gives - 96;
      for (let k = low; k < gives + 96; k++) if (high[k] < high[low]) low = k;
      /** How long from a tenth of the way to nine tenths, looking `way` from the bottom of it. */
      const takes = (way: -1 | 1): number => {
        const top = Math.max(...Array.from({ length: 120 }, (_, k) => high[low + way * k]));
        const first = (part: number): number => {
          let k = low;
          while (high[k] < high[low] + (top - high[low]) * part) k += way;
          return k;
        };
        return Math.abs(first(0.9) - first(0.1)) / 60;
      };
      expect(takes(-1), `${mine} ${plan.lifts} ${gives}`).toBeGreaterThanOrEqual(0.6);
      expect(takes(1), `${mine} ${plan.lifts} ${gives} ${low} ${plan.told}`).toBeGreaterThanOrEqual(0.8);
    }
  });
  it('leads with the hips and straightens the back last', () => {
    for (const { plan, mine, poses } of played) {
      const gives = Math.floor(plan.parts[mine].gives * 60);
      const near = poses.slice(gives - 96, gives + 96);
      const deep = Math.min(...near.map(p => p.hip));
      const bowed = Math.max(...near.map(p => p.lean));
      /** The first and the last moment at which the hips, and the back, are half way. */
      const half = (on: boolean[]): [number, number] => [on.indexOf(true), on.lastIndexOf(true)];
      const hips = half(near.map(p => p.hip < (0.87 + deep) / 2));
      const back = half(near.map(p => p.lean > bowed / 2));
      expect((back[0] - hips[0]) / 60).toBeGreaterThan(0.08);
      expect((back[1] - hips[1]) / 60).toBeGreaterThan(0.08);
    }
  });
  it('lets a raised arm down, and does not drop it', () => {
    let seen = 0;
    for (const { joints } of played) for (const [, s, w] of HANDS) {
      let up = -1;
      for (const [k, j] of joints.entries()) {
        const over = j[w].y - j[s].y;
        if (over > 0) up = k;
        // From level with the shoulder to all but hanging, which is the lower half of the way: dropped, it took under a fifth of a second.
        if (over < -0.42 && up >= 0) {
          expect((k - up) / 60, `${w} at ${(k / 60).toFixed(2)}`).toBeGreaterThanOrEqual(0.6);
          [up, seen] = [-1, seen + 1];
        }
      }
    }
    expect(seen).toBeGreaterThan(10);
  });
  it('has the player greet them from the top step with one hand, and not stand there like a dummy', () => {
    for (const { plan, mine, poses, joints } of played) {
      const { arrives, gives } = plan.parts[mine];
      let up = 0;
      for (let k = 0; k < (gives - 1) * 60; k++) {
        expect(poses[k].left, `${k / 60}`).toBeNull();
        if (joints[k].wR.y > joints[k].sR.y && Math.abs(k / 60 - arrives) < 1.2) up++;
      }
      expect(up / 60, `${mine}`).toBeGreaterThan(0.6);
    }
  });
  it('stoops to take the cup, and does not squat for it', () => {
    for (const { plan, mine, poses } of played) {
      const gives = Math.floor(plan.parts[mine].gives * 60);
      expect(0.932 - Math.min(...poses.slice(gives - 96, gives + 60).map(p => p.hip))).toBeLessThan(0.25);
    }
  });
  it('takes the winner\'s cup in his knees once it is up, and then holds it there without a bob or a swing', () => {
    for (const { plan, mine, poses, joints } of played) {
      if (mine) continue;
      const from = plan.lifts[0];
      const span = (list: number[]): number => Math.max(...list) - Math.min(...list);
      const held = Array.from({ length: 36 }, (_, k) => Math.floor((from + 2.4) * 60) + k);
      expect(Math.max(...held.map(k => poses[k].hip))).toBeLessThan(0.932 - 0.03);
      expect(span(held.map(k => poses[k].hip))).toBeLessThan(0.02);
      expect(span(held.map(k => joints[k].wL.y))).toBeLessThan(0.025);
      expect(span(held.map(k => joints[k].wL.x))).toBeLessThan(0.025);
    }
  });
  it('climbs the stairs over the whole of each step, and does not hop them', () => {
    // No steeper anywhere than half as much again as the flight itself.
    const slope = 1.6 * (STEPS[0].h / STAIRS[0].risers / STAIRS[0].tread);
    for (let z = -0.75; z > -0.75 - STAIRS[0].risers * STAIRS[0].tread; z -= 0.005) expect(underfoot(0, z) - underfoot(0, z - 0.005)).toBeLessThan(slope * 0.005);
  });
});

describe('how long it all is', () => {
  it('is longer than it was by no more than getting out takes, and the podium at rest in little more than twenty seconds', () => {
    // As measured before any of this was slowed down.
    // Second and third were 6.12 s and a win 6.72 s and up to 0.3 of luck: 1.2 s more for the ones, and 1.8 s for the other, which has its own luck still.
    for (const place of [2, 3] as const satisfies readonly Place[]) for (const seed of [1, 3, 44]) expect(createArrival(seed, place).lasts).toBeLessThanOrEqual(6.12 + 1.2);
    for (const seed of [1, 3, 44]) expect(createArrival(seed, 1).lasts).toBeLessThanOrEqual(6.72 + 0.3 + 1.8);
    for (const mine of [0, 1, 2]) for (const seed of [1, 3, 44]) expect(createCeremony(seed, { ...PLAIN, mine, rival: mine === 0 ? 2 : 0 }).from, `${mine} ${seed}`).toBeLessThan(21.3);
  });
});
