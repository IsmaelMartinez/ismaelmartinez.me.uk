import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { BASE, speedProfile } from '../../src/games/grandprix/car';
import { Chunks, type V3 } from '../../src/games/grandprix/gl/build';
import { broken, buildPitLane, edgeLine, mouths, ownRail } from '../../src/games/grandprix/gl/pitlane';
import { ARROW, comingBy, fromLine, goresOf, LANE_HALF, laneEdge, laneOf, lanePace, lanePath, LETTERS, onLane, openAt, outerAt, pitSide, pitWall, sideOf, tyresAt, wordsOn, writtenAt } from '../../src/games/grandprix/pits';
import { buildTrack, CAR_HALF, DS, groundY, locate, wrap, type Place, type Track } from '../../src/games/grandprix/track';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';

/** The garages, which are somebody else's to check. */
const [FROM, TO] = [-84, 50];

/** Every quad that the pit lane is built of, by what it is made of, in metres from the line, from the middle of the road towards the pits, and up from the road. */
function built(t: Track): Record<string, number[][][]> {
  const out: Record<string, number[][][]> = {};
  const side = pitSide(t);
  const spot: Place = { i: 0, s: 0, d: 0 };
  const kinds = { P: new Chunks(t), signs: new Chunks(t), fence: new Chunks(t) };
  buildPitLane({
    t, mats: new Proxy({}, { get: () => new THREE.MeshBasicMaterial() }) as never,
    P: i => kinds.P.at(i), signs: kinds.signs, fence: kinds.fence,
    add: g => new THREE.Mesh(g), strip: () => new THREE.BufferGeometry(), person: () => {},
    heading: i => Math.atan2(t.tz[wrap(i, t.n)], t.tx[wrap(i, t.n)]), from: FROM, to: TO, lite: false
  } as Parameters<typeof buildPitLane>[0]);
  for (const [kind, chunks] of Object.entries(kinds)) out[kind] = chunks.soups.flatMap((s, k) => {
    const g = s.geometry();
    const p = g.getAttribute('position');
    const index = g.index!;
    return Array.from({ length: index.count / 6 }, (_, q) => [0, 1, 2, 5].map(c => {
      const at = index.getX(q * 6 + c);
      const [x, y, z] = [p.getX(at), p.getY(at), p.getZ(at)] as V3;
      let near = k * 64;
      for (let i = k * 64 - 8; i < k * 64 + 72; i++) if (Math.hypot(x - t.x[wrap(i, t.n)], z - t.z[wrap(i, t.n)]) < Math.hypot(x - t.x[wrap(near, t.n)], z - t.z[wrap(near, t.n)])) near = i;
      locate(t, x, z, near, spot);
      return [fromLine(t, spot.s), spot.d * side, y - groundY(t, spot.s, spot.d)];
    }));
  });
  return out;
}

describe.each(SEASON)('the slip roads at %s', id => {
  const t = buildTrack(id as CircuitId);
  const L = laneOf(t);
  const gore = goresOf(t);

  it('run out of the road and back into it without a step, a kink or a barrier in the way', () => {
    const inner = (u: number): number => lanePath(t, u) - LANE_HALF;
    for (const u of [L.open, L.shut]) {
      expect(laneEdge(t, u)).toBeCloseTo(t.half, 5);
      expect(outerAt(t, u)).toBeCloseTo(pitWall(t, u), 5);
    }
    for (let u = L.open; u <= L.shut; u++) {
      const edge = laneEdge(t, u);
      expect(edge).toBeGreaterThan(t.half - 1e-6);
      for (const f of [laneEdge, lanePath]) {
        expect(Math.abs(f(t, u + 1) - f(t, u))).toBeLessThan(0.3);
        expect(Math.abs(f(t, u + 1) - 2 * f(t, u) + f(t, u - 1))).toBeLessThan(0.03);
      }
      // The barrier outside keeps off the paint, and the wall between stands nowhere that a car may be.
      expect(outerAt(t, u) - edge).toBeGreaterThan(0.75);
      if (!openAt(t, u) && u > gore.in.tip && u < gore.out.tip) expect(inner(u) - pitWall(t, u)).toBeGreaterThan(0.35);
      if (openAt(t, u)) expect(outerAt(t, u)).toBeGreaterThan(t.half + 1);
    }
    // Room for two at the mouth, and for one with something to spare from there on.
    for (const { tip, nose } of [gore.in, gore.out]) {
      expect(laneEdge(t, tip) - t.half).toBeGreaterThan(5.7);
      expect(laneEdge(t, nose) - inner(nose)).toBeGreaterThan(5.7);
    }
  });

  it('tells who is in the pits from who is running wide beside them', () => {
    // Along the circuit's edge and well over it, past the wall's end, a car is on the road; up to there it has not been taken for a visitor.
    for (const wide of [0.8, 1.6]) for (let u = L.off - 40; u < L.on + 20; u++) {
      const d = t.half + wide;
      if (d < pitWall(t, u)) expect(sideOf(t, u, d), `${u}`).not.toBe('pits');
      if (u > gore.in.nose && u < gore.out.nose && d < pitWall(t, u)) expect(sideOf(t, u, d)).toBe('road');
    }
    // Down the middle of the slip road it is in them, from before the wall, and stays so to the lights.
    let since = 0;
    for (let u = L.off; u < L.out; u++) {
      const now = sideOf(t, u, lanePath(t, u));
      if (now === 'pits') since ||= u;
      else if (since) throw new Error(`lost at ${u}`);
    }
    expect(since).toBeLessThan(gore.in.nose - 5);
    // On the way out nothing puts it back on the road before it is there.
    for (let u = L.out; u < L.on; u++) if (lanePath(t, u) > t.half + 0.2) expect(sideOf(t, u, lanePath(t, u))).not.toBe('road');
  });

  it('warns of whoever will be there when a car from the lights is', () => {
    let there = 0;
    for (let u = L.out, v = 28; u < L.on; u++) there += 1 / (v = Math.min(lanePace(t, u), Math.sqrt(v * v + 22)));
    const at = (u: number, v: number, d = 0): boolean => comingBy(t, wrap(u, t.length), d, v);
    for (const v of [40, 60, 80]) {
      expect(at(L.on - (there + 1) * v, v)).toBe(L.on - (there + 1) * v < L.out);
      expect(at(L.on - (there + 4) * v, v)).toBe(false);
      expect(at(L.out + 50, v)).toBe(false);
    }
    expect(at(L.on - (there + 1) * 80, 80, pitSide(t) * (lanePath(t, 0)))).toBe(false);
    expect(at(L.on - (there + 1) * 5, 5)).toBe(false);
  });

  it('lets a car out at a pace that suits those it comes out among', () => {
    // At Silverstone the road is bending into Copse by then, and there is no straight left to lengthen it into.
    const least = id === 'silverstone' ? 0.55 : 0.72;
    let v = 28;
    for (let u = L.out; u < L.on; u++) v = Math.min(lanePace(t, u), Math.sqrt(v * v + 22));
    expect(v / speedProfile(t, BASE)[Math.floor(wrap(L.on, t.length) / DS)]).toBeGreaterThan(least);
  });

  it('paints a line to stay behind only where the way out keeps behind it, and no kerb between the roads', () => {
    const line = edgeLine(t);
    for (let u = Math.ceil(L.open / DS) * DS; u < L.shut; u += DS) {
      const solid = line(u / DS);
      if (u > L.out && u < gore.out.free - DS) expect(solid).toBe(true);
      if (u > L.out && solid && u < gore.out.free) expect(lanePath(t, u) - CAR_HALF, `${u}`).toBeGreaterThan(t.half + 0.1);
      if (u > gore.out.free + DS && broken(t, u) > 0.1) expect(solid).toBe(false);
      const kerb = (pitSide(t) < 0 ? t.kerbL : t.kerbR)[wrap(Math.round(u / DS), t.n)];
      if ((u > gore.in.tip - 20 && u < gore.in.nose) || (u > gore.out.nose && u < gore.out.tip + 20)) expect(kerb).toBe(0);
      // Nor is there any where the road is to be crossed.
      if (laneEdge(t, u) > t.half + 0.5 && broken(t, u) > 0.5) expect(kerb).toBe(0);
    }
  });

  it('leaves no gap between its barrier and the circuit\'s own, nor two of them side by side', () => {
    const [a, b] = mouths(t);
    const theirs = ownRail(t);
    expect(wrap(a / DS, t.n) % 2).toBe(0);
    expect(wrap(b / DS, t.n) % 2).toBe(0);
    for (const u of [a, b]) expect(Math.abs(outerAt(t, u) - pitWall(t, u))).toBeLessThan(0.05);
    expect(theirs(a / DS - 2)).toBe(false);
    expect(theirs(a / DS)).toBe(true);
    expect(theirs(b / DS - 2)).toBe(true);
    expect(theirs(b / DS)).toBe(false);
    for (let u = a; u < gore.in.nose - 4; u += 4) expect(theirs(u / DS)).toBe(true);
  });

  it('keeps every board, post, rail and cone off the road and out of the lane', () => {
    const all = built(t);
    const tyres = tyresAt(t);
    const [a, b] = mouths(t);
    let [boards, rails, masts] = [0, 0, 0];
    for (const [kind, quads] of Object.entries(all)) for (const q of quads) {
      const u = q.reduce((sum, p) => sum + p[0], 0) / 4;
      if (u < L.off - 90 || u > L.shut || (u > -118 && u < 106)) continue;
      const [lo, hi] = [Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[1]))];
      const foot = Math.min(...q.map(p => p[2]));
      if (kind === 'signs') boards++;
      if (foot > 2.75 || Math.max(...q.map(p => p[2])) < 0.1) continue;
      const say = `${kind} at ${u.toFixed(1)}, ${lo.toFixed(2)} to ${hi.toFixed(2)}, ${foot.toFixed(2)} up`;
      // Nothing over the circuit, or in the slip road's own width and half a metre more.
      if (hi > -t.half) expect(lo, say).toBeGreaterThan(t.half);
      if (u < a || u > b) continue;
      const [from, to] = [Math.max(t.half, lanePath(t, u) - LANE_HALF), laneEdge(t, u)];
      if (hi > from && lo < to) expect.fail(say);
      if (lo < to) {
        const cone = hi - lo < 0.5 && !(u > gore.in.nose - 4 && u < gore.out.nose + 4);
        if (!cone) expect(from - hi, say).toBeGreaterThan(0.15);
        if (Math.abs(u - tyres.from) < 0.1 && kind === 'signs') masts++;
        continue;
      }
      if (kind === 'P' && lo - outerAt(t, u) < 0.12) rails++;
    }
    expect(boards).toBeGreaterThan(8);
    expect(rails).toBeGreaterThan(200);
    expect(masts).toBe(1);
  });

  it('draws the barrier outside where a car would hit it', () => {
    const [a, b] = mouths(t);
    // The foremost face of the rail, whose quads run along it, at every metre.
    const face = built(t).P.filter(q => {
      const up = q.reduce((sum, p) => sum + p[2], 0) / 4;
      const long = Math.max(...q.map(p => p[0])) - Math.min(...q.map(p => p[0]));
      return long > 1 && up > 0.2 && up < 0.75;
    });
    for (let u = a + 1; u < b - 1; u++) {
      if (u > -121 && u < 109) continue;
      let least = Infinity;
      for (const q of face) {
        const [p, r] = [q.reduce((m, e) => (e[0] < m[0] ? e : m)), q.reduce((m, e) => (e[0] > m[0] ? e : m))];
        if (p[0] > u || r[0] < u) continue;
        const d = p[1] + ((r[1] - p[1]) * (u - p[0])) / (r[0] - p[0]);
        if (d > laneEdge(t, u)) least = Math.min(least, d);
      }
      expect(Math.abs(least - outerAt(t, u)), `${u}`).toBeLessThan(0.2);
    }
  });

  it('has its lettering on its own tarmac and apart', () => {
    const { arrows, pit, limit } = wordsOn(t);
    const words = [...arrows.map(u => [u, u + ARROW]), [pit, pit + LETTERS], [limit, limit + LETTERS]].sort((a, b) => a[0] - b[0]);
    words.forEach(([from, to], k) => {
      if (k) expect(from - words[k - 1][1]).toBeGreaterThan(2);
      for (let u = from; u <= to; u += 0.25) {
        expect(onLane(t, u, lanePath(t, u))).toBe(true);
        expect(writtenAt(t, u)).toBe(true);
      }
    });
    expect(words[words.length - 1][1]).toBeLessThan(L.in);
  });
});
