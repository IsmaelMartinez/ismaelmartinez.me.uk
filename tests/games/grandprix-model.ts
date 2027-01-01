import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unfold } from '../../src/games/grandprix/gl/pack';
import { TEAMS, type TeamId } from '../../src/games/grandprix/teams';

export type P3 = readonly [number, number, number];
/** One material's worth of a part, in metres of the car: ahead, up and out. */
export interface Piece { stuff: string; at: P3[]; corners: number[]; normals: Int8Array; shade: Uint8Array; sheet: (readonly [number, number])[] }

/** `car.glb` as it is fetched, and as a loader wants it. */
export function carFile(): ArrayBuffer {
  const file = gunzipSync(readFileSync(new URL('../../src/games/grandprix/assets/car.glb', import.meta.url)));
  return unfold(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
}

/** What the car is made of, read without three.js. */
export function carParts(): Map<string, Piece[]> {
  const glb = carFile();
  const long = new DataView(glb).getUint32(12, true);
  type View = { bufferView: number; count: number; componentType: number };
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, long))) as {
    nodes: { name: string; mesh?: number; translation?: P3 }[]; accessors: View[]; bufferViews: { byteOffset?: number }[]; materials: { name: string }[];
    meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  };
  const from = (a: View): number => 28 + long + (j.bufferViews[a.bufferView].byteOffset ?? 0);
  return new Map(j.nodes.filter(n => n.mesh !== undefined).map(n => {
    const [ox, oy, oz] = n.translation ?? [0, 0, 0];
    return [n.name, j.meshes[n.mesh!].primitives.map(p => {
      const [at, normal, index] = [p.attributes.POSITION, p.attributes.NORMAL, p.indices].map(k => j.accessors[k]);
      const v = new Float32Array(glb, from(at), at.count * 3);
      const [cover, uv] = [p.attributes.COLOR_0, p.attributes.TEXCOORD_0].map(k => j.accessors[k]);
      const small = uv.componentType === 5123;
      const q = new (small ? Uint16Array : Float32Array)(glb, from(uv), uv.count * 2);
      return {
        stuff: j.materials[p.material].name,
        at: Array.from({ length: at.count }, (_, k): P3 => [v[k * 3] + ox, v[k * 3 + 1] + oy, v[k * 3 + 2] + oz]),
        corners: [...new (index.componentType === 5125 ? Uint32Array : Uint16Array)(glb, from(index), index.count)],
        normals: new Int8Array(glb, from(normal), at.count * 4),
        shade: new Uint8Array(glb, from(cover), at.count * 4),
        sheet: Array.from({ length: at.count }, (_, k) => [q[k * 2] / (small ? 65535 : 1), q[k * 2 + 1] / (small ? 65535 : 1)] as const)
      };
    })];
  }));
}

/** The names of the parts one team's car is put together from. */
export const partsOf = (team: TeamId, far = false): string[] => ['body', `body_${TEAMS[team].engine}`, `body_${team}`, `nose_${team}`, `tail_${team}`].map(n => (far ? `${n}_far` : n));
