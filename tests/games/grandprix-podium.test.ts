/** The podium: who stands where with what in his hands, out of the recordings, on the drawn figures and through the cameras that are really used. */
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { celebrates, createCeremony, CUPS, CUT, PLAIN, roundOf, shotAt, STEPS, stirOf, type Ceremony, type Story } from '../../src/games/grandprix/ceremony';
import { cheers, createFans, placesOf } from '../../src/games/grandprix/fans';
import { between } from '../../src/games/grandprix/feastsound';
import type { Figure, P3 } from '../../src/games/grandprix/gl/figure';
import { CAR, picture } from '../../src/games/grandprix/gl/feastfilms';
import { driverLook, helmeted, lookOf } from '../../src/games/grandprix/gl/looks';
import { createPodium, helmetIn, STEM, wornOn } from '../../src/games/grandprix/gl/podium';
import { DRESSINGS } from '../../src/games/grandprix/gl/staging';
import { AT, facesOf } from '../../src/games/grandprix/motion';
import type { Racer } from '../../src/games/grandprix/race';
import { DRIVERS, TEAM_IDS } from '../../src/games/grandprix/teams';
import { buildTrack } from '../../src/games/grandprix/track';
import { asked, drawn, readFigure, wearing } from './grandprix-figures';

const DT = 1 / 60;
let figure: Figure;
beforeAll(async () => void (figure = await readFigure()));
/** As many races as are looked at: three of the others, one won, a third place and a title. */
const SEEDS = [1, 2, 3, 6];
const TOLD: Partial<Story>[] = [{}, { mine: 0 }, { mine: 2 }, { mine: 0, title: true }];
const PLANS = SEEDS.map((s, k) => createCeremony(s, { ...PLAIN, ...TOLD[k] }));
const gap = (a: ArrayLike<number>, b: ArrayLike<number>): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const times = (from: number, to: number, by = DT): number[] => Array.from({ length: Math.floor((to - from) / by) }, (_, k) => from + k * by);
const THREE_OF = [0, 1, 2] as const;

describe("the winner's wreath", () => {
  it('goes round the neck and lies on the cloth, from behind the collar to the knot', () => {
    const { index } = figure.near;
    const at = figure.near.getAttribute('position');
    const corner = (k: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(at, index!.getX(k));
    const cloth = Array.from({ length: index!.count / 3 }, (_, k) => new THREE.Triangle(corner(k * 3), corner(k * 3 + 1), corner(k * 3 + 2)));
    const near = new THREE.Vector3();
    const stem = STEM.getSpacedPoints(40);
    for (const p of stem) {
      const least = Math.min(...cloth.map(c => c.closestPointToPoint(p, near).distanceTo(p)));
      // Away from the middle of the trunk there is none of it left: a collar has a lining, so which way the nearest bit faces says nothing.
      const away = new THREE.Ray(p, new THREE.Vector3(p.x * 0.5, p.y - Math.min(1.38, p.y), p.z - 0.03).normalize());
      const where = p.toArray().map(v => v.toFixed(3)).join();
      expect(cloth.some(c => away.intersectTriangle(c.a, c.b, c.c, false, near)), `inside at ${where}`).toBe(false);
      expect(least, `sunk at ${where}`).toBeGreaterThan(0.006);
      expect(least, `in the air at ${where}`).toBeLessThan(0.03);
    }
    // Behind the neck at the one end, and the knot above the belt at the other.
    expect(stem[0].z).toBeLessThan(figure.facts.neck[2] - 0.08);
    expect(stem[0].y).toBeGreaterThan(1.48);
    expect(stem.at(-1)!.y).toBeGreaterThan(1.1);
  });
});

describe('what the three of them do', () => {
  it('moves nobody and nothing by leaps, but for the one cut that hides the cups coming down', () => {
    for (const plan of PLANS) for (const n of THREE_OF) {
      const jumps: string[] = [];
      let was: { cup: P3; hips: number[]; head: number } | null = null;
      for (const t of times(0, plan.until * 2 - plan.from)) {
        const w = celebrates(plan, figure.takes, n, t);
        const now = { cup: [...w.cup.at] as P3, hips: [...w.take.row.slice(0, 3)], head: facesOf(w.take.row) };
        // The cut itself is the one place where anything may be elsewhere.
        if (was && !(t >= CUT && t - DT < CUT)) {
          if (gap(now.cup, was.cup) > 0.05) jumps.push(`cup ${n} at ${t.toFixed(2)}: ${gap(now.cup, was.cup).toFixed(2)}`);
          if (gap(now.hips, was.hips) > 0.02) jumps.push(`body ${n} at ${t.toFixed(2)}`);
          if (Math.abs(Math.sin(now.head - was.head)) > 0.06) jumps.push(`head ${n} at ${t.toFixed(2)}: ${(now.head - was.head).toFixed(3)} talks ${JSON.stringify(plan.talks.find(k => t > k.from && t < k.to))}`);
        }
        was = now;
      }
      expect(jumps.slice(0, 8)).toEqual([]);
    }
  });
  it('cuts to another picture just there, upright or not', () => {
    for (const plan of PLANS) for (const tall of [false, true]) {
      expect(plan.from).toBe(CUT);
      expect(shotAt(plan, CUT - 0.01, tall).what).not.toBe(shotAt(plan, CUT + 0.01, tall).what);
      // And where it goes round.
      expect(shotAt(plan, plan.until - 0.01, tall).what).not.toBe(shotAt(plan, plan.until + 0.01, tall).what);
    }
  });
  it('lifts each cup once, all the way, with the others a little after the winner', () => {
    for (const plan of PLANS) {
      const full = THREE_OF.map(n => {
        const up = times(0, 60, 0.02).map(t => celebrates(plan, figure.takes, n, t).up);
        const rises = up.filter((v, k) => k && v > 0.5 && up[k - 1] <= 0.5).length;
        expect(rises).toBe(1);
        const first = up.findIndex(v => v > 0.98) * 0.02;
        expect(first).toBeGreaterThan(1.5);
        // Long enough to be seen up there.
        expect(CUT - first).toBeGreaterThan(1.2);
        return first;
      });
      expect(full[0]).toBeLessThan(Math.min(full[1], full[2]));
    }
  });
  it('is at rest in six seconds and shows no picture for longer than that', () => {
    expect(CUT).toBeLessThan(6);
    for (const plan of PLANS) for (const tall of [false, true]) for (const t of times(0, plan.until, 0.25)) {
      const { what, from, to } = shotAt(plan, t, tall);
      expect(to - from, `${what} at ${from}`).toBeLessThanOrEqual(6);
      expect(to - from, `${what} at ${from}`).toBeGreaterThan(1.2);
    }
  });
  it('has them look at one another, never past the winner, and whoever is looked at look back', () => {
    for (let seed = 1; seed < 30; seed++) {
      const plan = createCeremony(seed, { ...PLAIN, mine: seed % 3 });
      expect(plan.talks.length).toBeGreaterThan(2);
      for (const k of plan.talks) {
        expect([k.a, k.b]).toContain(0);
        expect(k.from).toBeGreaterThanOrEqual(CUT);
        expect(k.to).toBeLessThan(plan.until);
        const mid = (k.from + k.to) / 2;
        for (const [me, him] of [[k.a, k.b], [k.b, k.a]]) {
          const { row } = celebrates(plan, figure.takes, me, mid).take;
          // His nose points to that side.
          expect(row[AT.head + 3] * Math.sign(STEPS[him].x - STEPS[me].x), `${me} at ${him}, race ${seed}`).toBeGreaterThan(0.3);
        }
      }
      plan.talks.slice(1).forEach((k, n) => expect(k.from - plan.talks[n].to).toBeGreaterThan(1));
    }
  });
  it('holds their heads up: none hangs to one side', () => {
    for (const plan of PLANS) for (const n of [1, 2] as const) for (const t of times(0, plan.until, 0.1)) expect(celebrates(plan, figure.takes, n, t).take.row[AT.head + 1]).toBeGreaterThan(0.93);
  });
  it('is the same again for the same race, and another for another', () => {
    expect(createCeremony(4)).toEqual(createCeremony(4));
    expect(new Set(Array.from({ length: 20 }, (_, k) => JSON.stringify(createCeremony(k)))).size).toBe(20);
  });
  it('gets the stands up as the cups go up, once, and is heard as the paper is seen', () => {
    for (const plan of PLANS) {
      expect(stirOf(plan, 3)).toBeGreaterThan(0.95);
      for (const t of times(0, 80, 0.1)) expect(Math.abs(stirOf(plan, t + 0.1) - stirOf(plan, t))).toBeLessThan(0.1);
      expect(stirOf(plan, plan.until + 3)).toBeLessThan(0.6);
      const heard = times(0, 100, 0.05).flatMap(t => between(plan.cues, t, t + 0.05));
      expect(heard.map(c => c.at)).toEqual([...plan.bursts]);
    }
  });
  it('is made something of by every circuit, no two alike', () => {
    const looks = Object.values(DRESSINGS).map(d => [d.wall, d.side, d.stripe, ...d.props].join());
    expect(new Set(looks).size).toBe(16);
    expect(new Set(Object.values(DRESSINGS).map(d => d.wall)).size).toBe(16);
  });
});

describe('on the figures', () => {
  /** Where the middle of a cup of its own is, `up` of its height over its foot. */
  const on = (n: number, c: ReturnType<typeof celebrates>['cup'], up: number): THREE.Vector3 => new THREE.Vector3(0, CUPS[n].tall * up, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), c.tilt).applyAxisAngle(new THREE.Vector3(0, 1, 0), c.turn).add(new THREE.Vector3(...c.at));
  it.each([0, 1, 2, 3])('has every cup in the hands that hold it, clear of the head, and everybody on his own step, %i', which => {
    const plan = PLANS[which];
    const looks = [0, 1, 2].map(n => ({ ...(n === plan.story.mine ? helmeted(DRIVERS[0], [0.5, 0.5, 0], true) : driverLook(DRIVERS[n + 1])), high: 1, wide: 1 }));
    const { people, at, palm } = drawn(figure, looks);
    let fastest = 0;
    let was: THREE.Vector3[] | null = null;
    for (const t of times(0, plan.from + 12)) {
      const w = THREE_OF.map(n => {
        const v = celebrates(plan, figure.takes, n, t);
        people.pose(n, wearing(v.take, STEPS[n].h + 0.02));
        return { ...v, cup: { ...v.cup, at: [...v.cup.at] as P3 } };
      });
      people.flush();
      const hands = THREE_OF.flatMap(n => [palm(n, 'L'), palm(n, 'R')]);
      if (was && !(t >= CUT && t - DT < CUT)) hands.forEach((h, k) => (fastest = Math.max(fastest, h.distanceTo(was![k]) / DT)));
      was = hands;
      for (const n of THREE_OF) {
        const where = `${n} at ${t.toFixed(2)}, ${w[n].up.toFixed(2)} up`;
        if (n) {
          // By the stem, on the side away from the winner.
          const d = palm(n, n === 1 ? 'R' : 'L').distanceTo(on(n, w[n].cup, 0.27));
          expect(d, where).toBeLessThan(0.1);
        } else for (const side of ['L', 'R'] as const) {
          // At the edge of its foot, one either side.
          const d = palm(0, side).sub(on(0, w[0].cup, 0));
          expect(Math.abs(d.y), `${where} ${side}`).toBeLessThan(0.08);
          expect(Math.abs(Math.hypot(d.x, d.z) - CUPS[0].foot), `${where} ${side}`).toBeLessThan(0.06);
        }
        const head = at(n, 'head').add(new THREE.Vector3(0, 0.12, 0.02));
        // A helmet is sixteen centimetres from its middle, and a bare head less.
        for (const [up, r] of [[0, 0.34], [0.5, 0.2], [0.8, 0.35], [1, 0.41]]) {
          const middle = on(n, w[n].cup, up);
          const flat = new THREE.Vector3(head.x - middle.x, 0, head.z - middle.z);
          const near = flat.setLength(Math.min(flat.length(), r * CUPS[n].tall)).add(middle);
          expect(near.distanceTo(head), `the cup is in his face: ${where}`).toBeGreaterThan(n === plan.story.mine ? 0.16 : 0.13);
        }
        for (const foot of ['foot.L', 'foot.R'] as const) {
          const f = at(n, foot);
          expect(Math.abs(f.x - STEPS[n].x), where).toBeLessThan(STEPS[n].w / 2 - 0.1);
          expect(Math.abs(f.z), where).toBeLessThan(0.62);
          expect(f.y - STEPS[n].h, where).toBeGreaterThan(0.05);
        }
      }
    }
    people.dispose();
    expect(fastest).toBeLessThan(3);
  });
});

describe('those at the foot of it', () => {
  const COUNT = 10;
  const crews = PLANS.map((plan, k) => ({ plan, fans: createFans(plan, COUNT, SEEDS[k]) }));
  it('are mostly the player\'s own, stand at their own steps and leave the car and the lane before it alone', () => {
    for (const { plan, fans } of crews) {
      const mine = Math.max(0, plan.story.mine);
      expect(fans.filter(f => f.own === mine).length).toBeGreaterThanOrEqual(5);
      expect(fans.filter(f => f.own === mine && Math.abs(f.x - STEPS[mine].x) < 1.2).length).toBeGreaterThanOrEqual(4);
      for (const f of fans) expect(f.z < CAR.z - 1 || Math.abs(f.x - CAR.x) > 2.9).toBe(true);
      // Nobody is in anybody else, and nobody wanders off.
      fans.forEach((a, n) => {
        for (const b of fans.slice(n + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.38);
        for (const t of times(0, plan.until, 0.5)) {
          const { row } = cheers(plan, figure.takes, fans, n, t, 0);
          expect(Math.hypot(row[0] - a.x, row[2] - a.z)).toBeLessThan(0.3);
        }
      });
    }
  });
  it('stand all along one side for a title, and never more than there is room for', () => {
    expect(new Set(placesOf(0, COUNT, true).map(p => p.own))).toEqual(new Set([0]));
    expect(placesOf(2, COUNT, false)).toHaveLength(COUNT);
  });
  it('clap while the cups are up, some of them, and then stand for good', () => {
    for (const { plan, fans } of crews) {
      expect(fans.some(f => f.claps)).toBe(true);
      expect(fans.some(f => !f.claps)).toBe(true);
      fans.forEach((f, n) => {
        const seen = times(0, plan.until + 30, 0.1).filter(t => (cheers(plan, figure.takes, fans, n, t, 0).hold?.[0]?.much ?? 0) > 0);
        if (!f.claps) return expect(seen).toEqual([]);
        expect(seen[0]).toBeGreaterThan(1.5);
        expect(seen.at(-1)!).toBeLessThan(CUT + 3.1);
      });
    }
  });
  it('clap with the one palm on the other, and at the pace of hands', () => {
    const { plan, fans } = crews[1];
    const { people, palm } = drawn(figure, fans.map((_, n) => ({ ...lookOf('albion', n, 'crew'), helmet: false })));
    const least = fans.map(() => 9);
    let was: THREE.Vector3[] | null = null;
    for (const t of times(0, CUT + 4)) {
      fans.forEach((_, n) => people.pose(n, wearing(cheers(plan, figure.takes, fans, n, t, 0))));
      people.flush();
      const now = fans.flatMap((_, n) => [palm(n, 'L'), palm(n, 'R')]);
      if (was) now.forEach((h, k) => expect(h.distanceTo(was![k]) / DT, `${k >> 1} at ${t.toFixed(2)}`).toBeLessThan(7));
      fans.forEach((_, n) => (least[n] = Math.min(least[n], now[n * 2].distanceTo(now[n * 2 + 1]))));
      was = now;
    }
    people.dispose();
    fans.forEach((f, n) => f.claps && expect(least[n]).toBeLessThan(0.09));
  });
});

describe('the helmet of whoever is the player', () => {
  /** Cars with a helmet in each, as `cars.ts` leaves them: near, and a poorer one for farther off. */
  const cars = [0, 1, 2].map(k => {
    const car = new THREE.Group();
    // `gl/materials.ts` names the player's own after the others.
    const paint = new THREE.MeshStandardMaterial({ name: k === 1 ? 'lid-still' : 'lid', userData: { coat: { of: 'lid' } } });
    const [near, far] = [new THREE.SphereGeometry(0.13), new THREE.SphereGeometry(0.13, 6, 4)].map(g => new THREE.Mesh(g.translate(-0.1, 0.743, 0), paint));
    car.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'trim' })), new THREE.Group().add(near), far);
    return { car, near };
  });
  const field = (mine: number): Racer[] => [0, 1, 2].map(k => ({ entry: { team: TEAM_IDS[k], driver: k === mine ? { ...DRIVERS[0], id: 'you' } : DRIVERS[k + 1] } })) as unknown as Racer[];

  it('is a closed one in every picture of him, whoever drives', () => {
    // A figure with a helmet on has no head drawn at all, so there is no face to be seen past it.
    for (const d of DRIVERS) for (const own of [true, false]) expect(helmeted(d, [1, 1, 0], own)).toMatchObject({ helmet: true, cap: false, own });
  });
  it.each([0, 1, 2])('is the one out of his own car, on his head from first to last, and is given back whole, step %i', step => {
    let gone = 0;
    for (const { near } of cars) for (const o of [near.geometry, near.material as THREE.Material]) (o as THREE.BufferGeometry).addEventListener('dispose', () => void gone++);
    const top = [0, 2];
    top.splice(step, 0, 1);
    const podium = createPodium(buildTrack('montmelo'), figure, new THREE.Vector3(0.4, 0.8, 0.3), field(1), 1, top, 'x', 3, false, helmetIn(cars[1].car));
    const helmets = podium.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && ['worn', 'helmet', 'cap'].includes(o.name));
    expect(helmets).toHaveLength(1);
    expect(helmets[0].geometry).toBe(cars[1].near.geometry);
    expect(helmets[0].material).toBe(cars[1].near.material);
    const middle = new THREE.Vector3();
    for (let k = 0; k < 60 * 20; k++) {
      podium.update(DT, new THREE.Vector3(0, 3, 30));
      expect(helmets[0].visible).toBe(true);
      middle.set(-0.0985, 0.7435, 0).applyMatrix4(helmets[0].matrix);
      expect(Math.hypot(middle.x - STEPS[step].x, middle.z)).toBeLessThan(0.35);
      expect(middle.y - STEPS[step].h).toBeGreaterThan(1.35);
    }
    podium.dispose();
    expect(gone).toBe(0);
  });
  it('faces the way he does, and can be read in a scene that is mirrored', () => {
    const it = helmetIn(cars[1].car)!;
    for (const mirrored of [false, true]) {
      const { mesh, follow } = wornOn(it, mirrored);
      follow(new THREE.Matrix4());
      // Ahead is along x in the car and along z on a figure.
      expect(new THREE.Vector3(1, 0, 0).transformDirection(mesh.matrix).z).toBeCloseTo(1);
      expect(Math.sign(mesh.matrix.determinant())).toBe(mirrored ? -1 : 1);
    }
  });
});

describe('through the cameras', () => {
  const look = (camera: THREE.PerspectiveCamera, plan: Ceremony, t: number, stand: -1 | 1): ReturnType<typeof picture> => {
    const p = picture(plan, roundOf(plan, t), t, camera.aspect, stand);
    camera.fov = p.fov;
    camera.position.set(...p.from);
    camera.lookAt(...p.to);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return p;
  };
  it.each([[16 / 9], [390 / 780], [844 / 390]])('has whoever a picture is of large enough to be seen, %f', aspect => {
    const camera = new THREE.PerspectiveCamera(40, aspect);
    for (const plan of PLANS) for (const stand of [-1, 1] as const) for (const t of times(0, plan.until, 0.5)) {
      const p = look(camera, plan, t, stand);
      // How much of the height of the screen somebody of 1.8 m takes where the picture is looking.
      const high = 1.8 / (2 * gap(p.from, p.to) * Math.tan((p.fov * Math.PI) / 360));
      if (p.what !== 'wide') expect(high, `${p.what} at ${t}`).toBeGreaterThan(0.26);
      expect(p.from.every(Number.isFinite) && p.from[1] > 1).toBe(true);
    }
  });
  it.each([0, 1, 2])('keeps the player in every picture of an upright screen, at the edge at least, as number %i of the three', mine => {
    const camera = new THREE.PerspectiveCamera(40, 390 / 844);
    const out: string[] = [];
    for (let k = 0; k < 8; k++) {
      const plan = createCeremony(2000 + k * 13, { ...PLAIN, mine });
      for (const stand of [-1, 1] as const) for (const t of times(0.5, plan.until, 0.25)) {
        const { what } = look(camera, plan, t, stand);
        const v = new THREE.Vector3(STEPS[mine].x, STEPS[mine].h + 1.5, 0).project(camera);
        if (Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1 || v.z > 1) out.push(`${what} at ${t.toFixed(2)}`);
      }
    }
    expect([...new Set(out)]).toEqual([]);
  });
  it.each([16 / 9, 390 / 844])('has the cups whole in the picture while they are up, %f', aspect => {
    const camera = new THREE.PerspectiveCamera(40, aspect);
    for (const plan of PLANS) for (const t of times(2.6, CUT)) {
      look(camera, plan, t, 1);
      for (const n of aspect > 1 ? THREE_OF : [Math.max(0, plan.story.mine) as 0 | 1 | 2]) {
        const { cup } = celebrates(plan, figure.takes, n, t);
        const top = new THREE.Vector3(cup.at[0], cup.at[1] + CUPS[n].tall, cup.at[2]).project(camera);
        expect(Math.abs(top.x), `${n} at ${t.toFixed(2)}`).toBeLessThan(1);
        expect(top.y, `${n} at ${t.toFixed(2)}`).toBeLessThan(0.98);
      }
    }
  });
  const parked = (which: number): ReturnType<typeof createPodium> => {
    const field = [0, 1, 2].map(k => ({ entry: { team: TEAM_IDS[k], driver: DRIVERS[k + 1] } })) as unknown as Racer[];
    const podium = createPodium(buildTrack('montmelo'), figure, new THREE.Vector3(0.4, 0.8, 0.3), field, PLANS[which].story.mine, [0, 1, 2], 'x', SEEDS[which], PLANS[which].story.title);
    podium.group.updateMatrixWorld(true);
    return podium;
  };
  it('stands its camera still within each picture for whoever is calm', () => {
    const podium = parked(1);
    const moved = [0, 0];
    const cameras = [false, true].map(() => new THREE.PerspectiveCamera(40, 16 / 9));
    const was = [new THREE.Vector3(), new THREE.Vector3()];
    for (let k = 0; k < 60 * 20; k++) {
      podium.update(DT, new THREE.Vector3(0, 3, 30));
      cameras.forEach((camera, c) => {
        const cut = podium.view(camera, Boolean(c));
        // The second to ask is never told of the cut, so it goes by how far it was moved.
        const by = camera.position.distanceTo(was[c]);
        if (k && !cut && by < 0.3) moved[c] += by;
        was[c].copy(camera.position);
      });
    }
    podium.dispose();
    expect(moved[0]).toBeGreaterThan(1);
    expect(moved[1]).toBeLessThan(1e-6);
  });
  it('takes the picture of the moment that is about to be drawn, so that no cut comes a frame late', () => {
    const podium = parked(1);
    asked(podium, 20);
    podium.dispose();
  });
  it.each([390 / 844, 390 / 660])('has the player\'s car whole in the first picture on an upright phone, %f', aspect => {
    const podium = parked(1);
    const camera = new THREE.PerspectiveCamera(40, aspect);
    const p = new THREE.Vector3();
    for (let k = 1; k < 84; k++) {
      podium.update(DT, new THREE.Vector3(0, 3, 30));
      podium.view(camera);
      camera.updateMatrixWorld();
      if (k < 60) continue;
      const [nose, tail] = [-2.3, 2.3].map(x => podium.group.localToWorld(p.set(CAR.x + x, 0.3, CAR.z)).project(camera).x);
      expect(Math.max(-nose, tail), `${(k / 60).toFixed(2)}`).toBeLessThan(1.02);
      expect(tail - nose).toBeGreaterThan(1.2);
    }
    podium.dispose();
  });
});
