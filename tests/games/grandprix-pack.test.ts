import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { opened, unfold } from '../../src/games/grandprix/gl/pack';

/** Folded as `squeeze` in `scripts/grandprix/car.py` does it: steps from one number to the next, the low bytes of all of them first. */
function folded(lists: { kind: number; wide: number; deep: number; whole: number[] }[], text: string): ArrayBuffer {
  const bytes: number[] = [];
  for (const { wide, deep, whole } of lists) {
    const half = 2 ** (8 * deep - 1);
    for (let q = 0; q < wide; q++) {
      const steps = whole.filter((_, k) => k % wide === q).map((v, k, all) => ((((v - (k ? all[k - 1] : 0) + half) % (2 * half)) + 2 * half) % (2 * half)) - half).map(d => (d >= 0 ? d * 2 : -d * 2 - 1));
      for (let b = 0; b < deep; b++) bytes.push(...steps.map(d => Math.floor(d / 256 ** b) & 255));
    }
  }
  const head = new TextEncoder().encode(JSON.stringify(lists.map(l => [l.kind, l.whole.length / l.wide, l.wide, l.deep])));
  const words = new TextEncoder().encode(text);
  const out = new Uint8Array(12 + head.length + words.length + bytes.length);
  out.set(new TextEncoder().encode('FOLD'));
  new DataView(out.buffer).setUint32(4, head.length, true);
  new DataView(out.buffer).setUint32(8, words.length, true);
  out.set(head, 12);
  out.set(words, 12 + head.length);
  out.set(bytes, 12 + head.length + words.length);
  return out.buffer;
}

it('makes the numbers that were folded, those from one end of what they can be to the other as well', () => {
  const [normals, corners, places] = [[127, -127, 0, 4, -127, 127, 1, -5, 126, -128, 0, 0], [0, 65535, 1, 65534, 30000, 7], [-2.5, 0, 2.25, 0.000244140625]];
  const made = unfold(folded([{ kind: 5120, wide: 4, deep: 1, whole: normals }, { kind: 5123, wide: 1, deep: 2, whole: corners }, { kind: 5126, wide: 2, deep: 3, whole: places.map(v => v * 4096) }], '{"a":1} '));
  expect([...new Int8Array(made, 36, 12)]).toEqual(normals);
  expect([...new Uint16Array(made, 48, 6)]).toEqual(corners);
  expect([...new Float32Array(made, 60, 4)]).toEqual(places);
  const view = new DataView(made);
  expect([view.getUint32(0, true), view.getUint32(8, true), view.getUint32(12, true), view.getUint32(28, true)]).toEqual([0x46546c67, made.byteLength, 8, 40]);
});

it('gives back what was never folded as it is', () => {
  const plain = new Uint8Array(40).buffer;
  expect(unfold(plain)).toBe(plain);
});

it('has the car folded, and every normal of it as long as one', () => {
  const file = gunzipSync(readFileSync(new URL('../../src/games/grandprix/assets/car.glb', import.meta.url)));
  const glb = unfold(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  expect(file.subarray(0, 4).toString()).toBe('FOLD');
  const long = new DataView(glb).getUint32(12, true);
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, long))) as { accessors: { bufferView: number; count: number; componentType: number }[]; bufferViews: { byteOffset: number }[] };
  let wrong = 0;
  for (const a of j.accessors.filter(q => q.componentType === 5120)) {
    const n = new Int8Array(glb, 28 + long + j.bufferViews[a.bufferView].byteOffset, a.count * 4);
    for (let k = 0; k < n.length; k += 4) if (Math.abs(Math.hypot(n[k], n[k + 1], n[k + 2]) - 127) > 2) wrong++;
  }
  expect(wrong).toBe(0);
});

it('is opened a little at a time to the same file, since there may be a picture on meanwhile', async () => {
  const raw = readFileSync(new URL('../../src/games/grandprix/assets/car.glb', import.meta.url));
  const file = gunzipSync(raw);
  const once = new Uint8Array(unfold(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
  let turns = 0;
  const other = setInterval(() => turns++);
  const slowly = new Uint8Array(await opened(new Uint8Array(raw), 0));
  clearInterval(other);
  expect(Buffer.compare(slowly, once)).toBe(0);
  expect(turns).toBeGreaterThan(20);
});
