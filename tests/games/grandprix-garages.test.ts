import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { flatUv, hoardingUv, signUv, stripUv, type Flat } from '../../src/games/grandprix/gl/boards';
import { Soup } from '../../src/games/grandprix/gl/build';
import { createTroupe, loadShapes, type Figure } from '../../src/games/grandprix/gl/figure';
import { BAY, buildShell, garagesAt, glowOf, KEPT, kitAt, TENANTS } from '../../src/games/grandprix/gl/garage';
import { HOUSES } from '../../src/games/grandprix/gl/house';
import { buildPaddock, type Mate } from '../../src/games/grandprix/gl/paddock';
import { BOX, boxAt, PAVED, pitSide } from '../../src/games/grandprix/pits';
import { TEAM_IDS, TEAMS, type TeamId } from '../../src/games/grandprix/teams';
import { buildTrack, DS, type Track } from '../../src/games/grandprix/track';

let figure: Figure;
beforeAll(async () => {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, takes: {} as Figure['takes'], most: 1e9 };
});

const headingOf = (t: Track) => (i: number): number => Math.atan2(t.tz[((i % t.n) + t.n) % t.n], t.tx[((i % t.n) + t.n) % t.n]);
const quads = (s: Soup): number => s.geometry().getAttribute('position').count / 4;
/** The whole length of them as the circuit has them built: what stands out in the lane, and a soup for each pair of bays. */
function built(id: CircuitId, lite: boolean, mine: TeamId = 'faenza') {
  const t = buildTrack(id);
  const heading = headingOf(t);
  const [out, boards] = [new Soup(), new Soup()];
  const rooms = new Map<number, Soup>();
  const inside = (u: number): Soup => {
    const k = Math.floor((u - boxAt(1) + BAY / 2) / (BAY * 2));
    return rooms.get(k) ?? rooms.set(k, new Soup()).get(k)!;
  };
  const garages = garagesAt(() => true);
  for (let q = garages.from; q < garages.to; q += 6) buildShell(t, inside((q + 3) * DS), pitSide(t), q, heading(q + 3));
  const mates = buildPaddock({ t, P: () => out, heading, garages, signs: () => boards, boards: () => boards, lite, inside, mine });
  return { t, out, rooms, mates, heading };
}

describe('what the garages cost', () => {
  it('is a third of what it was, spare cars apart, and less again on a phone', () => {
    const count = (lite: boolean): number => {
      const { out, rooms } = built('montmelo', lite);
      return quads(out) + [...rooms.values()].reduce((n, s) => n + quads(s), 0);
    };
    const [high, low] = [count(false), count(true)];
    expect(high).toBeGreaterThan(6000);
    expect(high).toBeLessThan(17000);
    expect(low).toBeLessThan(13500);
    expect(low).toBeLessThan(high * 0.85);
  });
  it('is out of the sun: what is under the roof is not with what throws shadows, on either side of the road', () => {
    for (const id of ['montmelo', 'interlagos'] as const) {
      const { t, out, rooms, heading } = built(id, false);
      /** How far beyond the pit wall everything within a bay of a box is. */
      const deep = (soup: Soup, u: number): number[] => {
        const p = soup.geometry().getAttribute('position');
        const k = kitAt(t, soup, pitSide(t), u, heading(Math.floor(u / DS)));
        const [zero, side] = [k.spot(0, 0), k.spot(0, 1)];
        const [ox, oz] = [side[0] - zero[0], side[2] - zero[2]];
        const near = Array.from({ length: p.count }, (_, i) => [p.getX(i) - zero[0], p.getZ(i) - zero[2]]).filter(([x, z]) => Math.abs(x * oz - z * ox) < BAY);
        return near.map(([x, z]) => x * ox + z * oz);
      };
      expect(rooms.size).toBeGreaterThan(9);
      // The pillars and the wet tread are at its edge.
      expect(Math.max(...deep(out, boxAt(4))), id).toBeLessThan(PAVED + 1.2);
      const u = boxAt(4);
      const room = deep(rooms.get(Math.floor((u - boxAt(1) + BAY / 2) / (BAY * 2)))!, u);
      expect(Math.min(...room), id).toBeGreaterThan(PAVED - 0.6);
      expect(Math.max(...room), id).toBeGreaterThan(PAVED + 5);
    }
  });
  it('gives no two teams side by side the same one', () => {
    const { t, rooms, heading } = built('montmelo', true, 'albion');
    // What there is in each cubic half metre of it.
    const each = TEAM_IDS.map((_, k) => {
      const u = boxAt(k + 1);
      const soup = rooms.get(Math.floor((u - boxAt(1) + BAY / 2) / (BAY * 2)))!;
      const p = soup.geometry().getAttribute('position');
      const [zero, h] = [kitAt(t, soup, pitSide(t), u, 0).spot(0, 0), heading(Math.floor(u / DS))];
      return new Set(Array.from({ length: p.count }, (_, i) => {
        const [x, z] = [p.getX(i) - zero[0], p.getZ(i) - zero[2]];
        return [x * Math.cos(h) + z * Math.sin(h), z * Math.cos(h) - x * Math.sin(h), p.getY(i) - zero[1]].map(v => Math.round(v * 2)).join();
      }));
    });
    for (let k = 1; k < each.length; k++) expect([...each[k]].filter(c => each[k - 1].has(c)).length / each[k].size, TEAM_IDS[k]).toBeLessThan(0.7);
  });
  it('is kept in each team’s own way: the one next door never like it, and an untidy one with gaps on its tool board', () => {
    for (let k = 1; k < TEAM_IDS.length; k++) {
      const [a, b] = [KEPT[TEAM_IDS[k - 1]], KEPT[TEAM_IDS[k]]];
      expect(Math.abs(a.neat - b.neat) >= 0.3 || (a.other !== b.other && Math.abs(a.neat - b.neat) >= 0.15), TEAM_IDS[k]).toBe(true);
    }
    const { t, rooms, heading } = built('montmelo', false, 'albion');
    /** Dark plates a hand off the back wall, as high as the board hangs: where something is missing from it. */
    const gaps = (id: TeamId): number => {
      const u = boxAt(TEAM_IDS.indexOf(id) + 1);
      const soup = rooms.get(Math.floor((u - boxAt(1) + BAY / 2) / (BAY * 2)))!;
      const g = soup.geometry();
      const [p, c] = [g.getAttribute('position'), g.getAttribute('color')];
      const [zero, h] = [kitAt(t, soup, pitSide(t), u, 0).spot(0, 0), heading(Math.floor(u / DS))];
      return Array.from({ length: p.count }, (_, i) => {
        const [x, z] = [p.getX(i) - zero[0], p.getZ(i) - zero[2]];
        const up = p.getY(i) - zero[1];
        return Math.abs(x * Math.cos(h) + z * Math.sin(h)) < BAY * 1.5 && up > 1.15 && up < 2.35 && Math.abs(c.getX(i) - 0.016) < 1e-4 && Math.abs(c.getY(i) - 0.03) < 1e-4;
      }).filter(Boolean).length;
    };
    expect(gaps('albion')).toBe(0);
    for (const id of ['rossa', 'verdant'] as const) expect(gaps(id), id).toBeGreaterThan(8);
  });
  it('has somebody at work in both of a team’s bays', () => {
    const { t, mates, heading } = built('montmelo', false);
    TEAM_IDS.forEach((id, k) => {
      const u = boxAt(k + 1);
      const kit = kitAt(t, new Soup(), pitSide(t), u, heading(Math.floor(u / DS)));
      const [zero, ahead, off] = [kit.spot(0, 0), kit.spot(1, 0), kit.spot(0, 1)];
      const there = mates.filter(m => m.team === id).map(({ pose: p }) => [(p.x - zero[0]) * (ahead[0] - zero[0]) + (p.z - zero[2]) * (ahead[2] - zero[2]), (p.x - zero[0]) * (off[0] - zero[0]) + (p.z - zero[2]) * (off[2] - zero[2])]).filter(([, o]) => o > PAVED + 0.5);
      expect(there.filter(([x]) => Math.abs(x) < BAY / 2).length, id).toBeGreaterThan(0);
      if (id !== 'faenza') expect(there.filter(([x]) => Math.abs(x - BAY) < BAY / 2).length, id).toBe(1);
    });
  });
  it('is brighter under a dark sky than against the sun', () => {
    expect(glowOf({ sky: 'gold', wet: false })).toBeLessThan(0.75);
    expect(glowOf({ sky: 'gold', wet: true })).toBe(1);
  });
});

describe('what stands and hangs beside the lane', () => {
  /** The quads of a soup: how light, rough and metal each is, and its corners. Corners alike are shared, so they are read by way of the index. */
  const quadsOf = (soup: Soup) => {
    const g = soup.geometry();
    const [p, c, f, index] = [g.getAttribute('position'), g.getAttribute('color'), g.getAttribute('aFin'), g.index!];
    return Array.from({ length: index.count / 6 }, (_, n) => {
      const four = [0, 1, 2, 5].map(e => index.getX(n * 6 + e));
      const [q] = four;
      return { light: Math.max(c.getX(q), c.getY(q), c.getZ(q)), rough: f.getX(q), metal: f.getY(q), at: four.map(e => new THREE.Vector3().fromBufferAttribute(p, e)) };
    });
  };
  it('is dull and grey where it is thin: the pit boards’ frames, and the sleeves of what hangs on the walls', () => {
    const { t, out, rooms, heading } = built('montmelo', false);
    const all = quadsOf(out);
    for (let k = 1; k <= TEAM_IDS.length; k++) {
      const u = boxAt(k);
      const middle = new THREE.Vector3(...kitAt(t, out, pitSide(t), u, heading(Math.floor(u / DS))).spot(-1.55, 0.57, 0.53));
      const board = all.filter(q => q.at.every(p => p.distanceTo(middle) < 0.66));
      // The player's own says something, in strokes no thinner than the rest.
      const own = TEAM_IDS[k - 1] === 'faenza';
      if (own) expect(board.length).toBeGreaterThan(12);
      else expect(board, `${k}`).toHaveLength(4);
      for (const q of board) {
        expect(q.light).toBeLessThan(own ? 0.5 : 0.4);
        expect(q.light).toBeGreaterThan(0.12);
        expect(q.rough).toBeGreaterThan(0.75);
        expect(q.metal).toBe(0);
        expect(Math.min(q.at[0].distanceTo(q.at[1]), q.at[1].distanceTo(q.at[2]))).toBeGreaterThan(0.045);
      }
    }
    // A sleeve is seven centimetres of cloth, half a metre and more long, and nothing else in there is.
    const sleeves = [...rooms.values()].flatMap(quadsOf).filter(({ at: [a, b, c] }) => Math.abs(a.distanceTo(b) - 0.07) < 0.002 && Math.abs(b.distanceTo(c) - 0.54) < 0.01);
    expect(sleeves.length).toBeGreaterThan(20);
    expect(Math.max(...sleeves.map(q => q.light))).toBeLessThan(0.36);
  });
});

describe('the pit buildings', () => {
  const lit = (hex: string): number => [1, 3, 5].reduce((n, k, q) => n + (parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2 * [0.21, 0.72, 0.07][q], 0);
  it('are each circuit’s own, and their names can be read', () => {
    const all = Object.keys(CIRCUITS) as CircuitId[];
    expect(new Set(all.map(id => HOUSES[id].band)).size).toBe(all.length);
    for (const upper of ['glass', 'windows', 'balcony']) expect(all.filter(id => HOUSES[id].upper === upper).length).toBeGreaterThan(3);
    for (const id of all) {
      const [a, b] = [lit(HOUSES[id].band), lit(HOUSES[id].ink)].sort((x, y) => y - x);
      expect((a + 0.05) / (b + 0.05), id).toBeGreaterThan(3);
    }
  });
  it('share one sheet with the boards, and nothing on it lies over anything else', () => {
    const flat: Flat[] = ['tools', 'name', 'times', 'traces', 'lap', 'list', 'clock', 'cross', 'hazard', 'chest', 'stores', 'drawers', 'locker', 'spares'];
    const all = [...Array.from({ length: 16 }, (_, k) => stripUv(k)), ...Array.from({ length: 7 }, (_, k) => hoardingUv(k)), ...[0, 1, 2, 3].map(signUv), ...flat.map(flatUv)];
    for (const [k, [u0, v0, u1, v1]] of all.entries()) {
      expect(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u1 > u0 && v1 > v0).toBe(true);
      for (const [a, b, c, d] of all.slice(k + 1)) expect(Math.min(u1, c) > Math.max(u0, a) && Math.min(v1, d) > Math.max(v0, b), `${k}: ${[a, b, c, d]}`).toBe(false);
    }
  });
});

describe('those in the garages', () => {
  it('work in the engine of the spare car, two of them in the player’s and one on a phone, and nobody else’s', () => {
    for (const id of ['montmelo', 'interlagos'] as const) {
      for (const lite of [false, true]) {
        const { t, mates, heading, rooms } = built(id, lite, 'albion');
        const u = boxAt(TEAM_IDS.indexOf('albion') + 1);
        const soup = rooms.get(Math.floor((u - boxAt(1) + BAY / 2) / (BAY * 2)))!;
        const k = kitAt(t, soup, pitSide(t), u, heading(Math.floor(u / DS)));
        // The open engine behind the seat, between its two banks.
        const engine = k.spot(-0.8, PAVED + 3.5);
        const by = mates.filter(m => Math.hypot(m.pose.x - engine[0], m.pose.z - engine[2]) < 1.15);
        expect(by.length, `${id} ${lite}`).toBe(lite ? 1 : 2);
        expect(by.every(m => m.team === 'albion')).toBe(true);
        const p = soup.geometry().getAttribute('position');
        const metal = Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]).filter(v => Math.hypot(v[0] - engine[0], v[2] - engine[2]) < 0.7 && v[1] - engine[1] > 0.35 && v[1] - engine[1] < 1.2);
        // There is something there to work on.
        expect(metal.length).toBeGreaterThan(60);
      }
    }
  });
  it('are in the let bays too, half as many of them on a phone', () => {
    const [high, low] = [false, true].map(lite => built('montmelo', lite).mates.filter(m => m.team === null).length);
    expect(high).toBeGreaterThanOrEqual(8);
    expect(low).toBeGreaterThanOrEqual(TENANTS.length - 1);
    expect(low).toBeLessThan(high);
  });
  it('throw nothing into the shadows of the sun, which is not on them', () => {
    const people = createTroupe(figure, 2);
    const grey = new THREE.Color(0.2, 0.2, 0.2);
    for (const i of [0, 1]) {
      people.wear(i, grey, grey, grey, 0, undefined, i === 1);
      people.pose(i, { x: 60, y: 0, z: i, a: 0, hip: 0.93, lean: 0, step: 0, run: 0, left: null, right: null });
    }
    const thrown = (sight?: number): number => {
      people.flush(new THREE.Vector3(), sight, 10, new THREE.Vector3());
      let n = 0;
      people.mesh.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.castShadow || !m.visible || !Object.hasOwn(m, 'onBeforeShadow')) return;
        (m.onBeforeShadow as () => void)();
        n = (m.geometry as THREE.InstancedBufferGeometry).instanceCount;
      });
      return n;
    };
    expect(thrown()).toBe(1);
    people.dispose();
  });
  it('are not drawn by a phone when they are behind it, unless they are near enough for the mirrors or for a shadow', () => {
    const was = [figure.most, figure.view] as const;
    Object.assign(figure, { most: 10, view: new THREE.PerspectiveCamera(50, 2) });
    const people = createTroupe(figure, 1);
    const grey = new THREE.Color(0.2, 0.2, 0.2);
    people.wear(0, grey, grey, grey);
    const drawn = (z: number): boolean => {
      people.pose(0, { x: 0, y: 0, z, a: 0, hip: 0.93, lean: 0, step: 0, run: 0, left: null, right: null });
      people.flush(new THREE.Vector3(), 400, 7.5, new THREE.Vector3());
      return people.mesh.children.some(o => o.visible && (o as THREE.Mesh).receiveShadow);
    };
    expect([-100, 100, 40].map(drawn)).toEqual([true, false, true]);
    people.dispose();
    Object.assign(figure, { most: was[0], view: was[1] });
  });
  /** The player's car comes down the lane, is worked on and goes: what the one who steps out does meanwhile. */
  const stop = (id: 'montmelo' | 'interlagos', mine: TeamId) => {
    const { mates, t, heading } = built(id, true, mine);
    const u = boxAt(TEAMS[mine].rank);
    const kit = kitAt(t, new Soup(), pitSide(t), u, heading(Math.floor(u / DS)));
    const [fx, fz] = [Math.cos(kit.h), Math.sin(kit.h)];
    const zero = kit.spot(0, 0);
    const places = (m: Mate): { x: number; o: number } => {
      const [dx, dz] = [m.pose.x - zero[0], m.pose.z - zero[2]];
      return { x: dx * fx + dz * fz, o: (dz * fx - dx * fz) * kit.side };
    };
    const ours = mates.filter(m => m.team === mine);
    const before = ours.map(places);
    const centre = new THREE.Vector3();
    const log: { s: number; at: number; mate: { x: number; o: number }; pose: Mate['pose'] }[][] = ours.map(() => []);
    let [at, v] = [-120, 27];
    for (let k = 0; k < 60 * 30; k++) {
      const s = k / 60;
      if (at < 0) v = Math.min(27, Math.sqrt(2 * 9 * -at) + 0.02);
      if (at >= -0.05 && s < 14) v = 0;
      if (s >= 14) v = Math.min(28, v + 9 / 60);
      at += v / 60;
      const p = kit.spot(0, Math.abs(at) < 12 ? BOX : 4.1);
      centre.set(p[0] + fx * (at + 24), p[1], p[2] + fz * (at + 24));
      ours.forEach((m, i) => {
        m.act!(s, 1 / 60, centre);
        log[i].push({ s, at, mate: places(m), pose: { ...m.pose } });
      });
    }
    return { ours, before, log, kit };
  };
  it('come out for the stop, one of the player’s own, and go back to what they were at', () => {
    for (const [id, mine] of [['montmelo', 'faenza'], ['interlagos', 'rossa'], ['montmelo', 'didcot']] as const) {
      const { before, log } = stop(id, mine);
      const went = log.map((l, i) => Math.max(...l.map(q => Math.hypot(q.mate.x - before[i].x, q.mate.o - before[i].o))));
      expect(went.filter(d => d > 0.01).length, `${id} ${mine}`).toBe(1);
      const i = went.findIndex(d => d > 0.01);
      const held = log[i].filter(q => q.at > -0.2 && q.at < 0.2 && q.s > 8);
      expect(held.length).toBeGreaterThan(60);
      // On the threshold by the time the car has stopped, and never where it, or anybody at its wheels, has to be.
      for (const q of held) expect(Math.hypot(q.mate.x - 0.5, q.mate.o - (PAVED - 0.3))).toBeLessThan(0.08);
      expect(Math.min(...log[i].map(q => q.mate.o))).toBeGreaterThan(BOX + 1 + 1.9);
      // Glad of it as it goes, and back.
      expect(Math.max(...log[i].filter(q => q.s > 14 && q.s < 17).map(q => Math.max(q.pose.left?.[1] ?? -99, q.pose.right?.[1] ?? -99) - q.pose.y))).toBeGreaterThan(1.55);
      const last = log[i].at(-1)!.mate;
      expect(Math.hypot(last.x - before[i].x, last.o - before[i].o)).toBeLessThan(0.02);
    }
  });
  it('walk there: no faster than one walks, without a jump, and on feet that stay where they are put', () => {
    const { ours, log } = stop('montmelo', 'didcot');
    const i = log.findIndex(l => Math.hypot(l[0].mate.x - l[700].mate.x, l[0].mate.o - l[700].mate.o) > 1);
    const people = createTroupe(figure, 1);
    const grey = new THREE.Color(0.2, 0.2, 0.2);
    people.wear(0, grey, grey, grey, 0, { ...ours[i].look, high: 1, wide: 1 });
    const mesh = people.mesh.children[0] as THREE.Mesh;
    const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
    (mesh.material as THREE.Material).onBeforeCompile(s as never, null as never);
    const store = s.uniforms.bones.value.image.data as Float32Array;
    const foot = (n: number): THREE.Vector3 => {
      const p = figure.rest[n ? 'foot.R' : 'foot.L'].from;
      const o = (n ? 14 : 8) * 12;
      const at = (r: number): number => store[o + r * 4] * p.x + store[o + r * 4 + 1] * p.y + store[o + r * 4 + 2] * p.z + store[o + r * 4 + 3];
      return new THREE.Vector3(at(0), at(1), at(2));
    };
    let [fastest, worst, walked] = [0, 0, 0];
    const was = [foot(0), foot(1)];
    log[i].forEach((q, k) => {
      people.pose(0, { ...q.pose, dt: 1 / 60 });
      const now = [foot(0), foot(1)];
      if (k) {
        const step = Math.hypot(q.pose.x - log[i][k - 1].pose.x, q.pose.z - log[i][k - 1].pose.z) * 60;
        fastest = Math.max(fastest, step);
        if (step > 1.1) {
          walked++;
          // Of two feet the slower is the one he stands on.
          worst = Math.max(worst, Math.min(...now.map((p, n) => Math.hypot(p.x - was[n].x, p.z - was[n].z) * 60)));
        }
      }
      now.forEach((p, n) => was[n].copy(p));
    });
    expect(walked).toBeGreaterThan(60);
    expect(fastest).toBeLessThan(1.5);
    // On a corner taken on a stride like this; it was over five before the way was a curve.
    expect(worst).toBeLessThan(0.85);
    people.dispose();
  });
});
