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
import { TEAM_IDS, type TeamId } from '../../src/games/grandprix/teams';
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
  it('are not drawn behind the player’s car while it stands in its box, and nobody else’s ever are left out', () => {
    const { mates, t, heading } = built('montmelo', false, 'albion');
    const u = boxAt(TEAM_IDS.indexOf('albion') + 1);
    const kit = kitAt(t, new Soup(), pitSide(t), u, heading(Math.floor(u / DS)));
    const [fx, fz] = [Math.cos(kit.h), Math.sin(kit.h)];
    const centre = new THREE.Vector3();
    let time = 0;
    /** Everybody for two seconds with the car so far along from the box, and who is not there at the end of it. */
    const gone = (along: number, o = BOX): Mate[] => {
      const box = kit.spot(0, o);
      for (let k = 0; k < 120; k++) {
        time += 1 / 60;
        centre.set(box[0] + fx * (along + 24), box[1], box[2] + fz * (along + 24));
        for (const m of mates) m.act?.(time, 1 / 60, centre);
      }
      return mates.filter(m => m.pose.absent);
    };
    const behind = gone(0);
    expect(behind.length).toBeGreaterThan(1);
    expect(behind.every(m => m.team === 'albion')).toBe(true);
    // Still out of its way as it pulls off, and back once it has gone.
    expect(gone(5)).toEqual(behind);
    gone(60);
    // Three metres short of its marks is in its box all the same.
    expect(gone(-3)).toEqual(behind);
    expect(gone(60)).toEqual([]);
    // And nobody makes room for one that only stands in the lane outside.
    expect(gone(0, BOX - 4)).toEqual([]);
  });
  it('are left out altogether by whoever draws them when they are not there', () => {
    const people = createTroupe(figure, 1);
    const grey = new THREE.Color(0.2, 0.2, 0.2);
    people.wear(0, grey, grey, grey);
    const drawn = (absent: boolean): boolean => {
      people.pose(0, { x: 0, y: 0, z: 0, a: 0, hip: 0.93, lean: 0, step: 0, run: 0, left: null, right: null, absent });
      people.flush();
      return people.mesh.children.some(o => o.visible && (o as THREE.Mesh).receiveShadow);
    };
    expect([drawn(false), drawn(true), drawn(false)]).toEqual([true, false, true]);
    people.dispose();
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
});
