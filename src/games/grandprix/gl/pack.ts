/** Reads the packed files the asset scripts write: a gzipped JSON header and the arrays it lists. */
const KINDS = { u1: Uint8Array, i1: Int8Array, i2: Int16Array, u2: Uint16Array } as const;
export type Packed = Uint8Array | Int8Array | Int16Array | Uint16Array;

/** What is in a packed file. A server that unpacks it on the way is no trouble either. */
export const unpacked = async (url: string): Promise<ArrayBuffer> => opened(await fetched(url));
/** The file as it comes, for whoever wants it more than once and has no room for it open. */
export async function fetched(url: string, how?: RequestInit): Promise<Uint8Array<ArrayBuffer>> {
  const reply = await fetch(url, how);
  if (!reply.ok || !reply.body) throw new Error(`${url}: ${reply.status}`);
  return new Uint8Array(await reply.arrayBuffer());
}
/** Unpacked and unfolded, a few milliseconds at a time: it may be wanted while there is a picture on. */
export async function opened(raw: Uint8Array<ArrayBuffer>, spell = 5): Promise<ArrayBuffer> {
  const work = unfolding(raw[0] === 0x1f && raw[1] === 0x8b ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw.buffer);
  for (let since = performance.now(); ;) {
    const step = work.next();
    if (step.done) return step.value;
    if (performance.now() - since < spell) continue;
    await new Promise(r => setTimeout(r));
    since = performance.now();
  }
}

/** By glTF's numbers for them. */
const NUMBERS: Record<number, new (b: ArrayBuffer, at: number, n: number) => Numbers> = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
type Numbers = Int8Array | Uint8Array | Uint16Array | Uint32Array | Float32Array;
const FOLD = 0x444c4f46, GLTF = 0x46546c67, TEXT = 0x4e4f534a, NUMBER = 0x004e4942;
/** Places and pictures are kept to a quarter of a millimetre. */
const GRAIN = 4096;

/**
 * A model as `squeeze` in `scripts/grandprix/car.py` folds it, made into the glTF it was: each list was put down as the steps from one of its numbers to the
 * next, all the low bytes first, which takes a gzip little more than half the room. Anything else is given back as it is.
 */
export function unfold(from: ArrayBuffer): ArrayBuffer {
  const work = unfolding(from);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
/** The same, stopping after each list. */
function* unfolding(from: ArrayBuffer): Generator<undefined, ArrayBuffer> {
  const view = new DataView(from);
  if (from.byteLength < 12 || view.getUint32(0, true) !== FOLD) return from;
  const [head, text] = [view.getUint32(4, true), view.getUint32(8, true)];
  const lists = JSON.parse(new TextDecoder().decode(new Uint8Array(from, 12, head))) as [kind: number, count: number, wide: number, deep: number][];
  const sizes = lists.map(([kind, count, wide]) => Math.ceil((count * wide * (kind < 5122 ? 1 : kind < 5124 ? 2 : 4)) / 4) * 4);
  const all = sizes.reduce((a, b) => a + b, 0);
  const out = new ArrayBuffer(28 + text + all);
  const to = new DataView(out);
  [GLTF, 2, 28 + text + all, text, TEXT].forEach((v, k) => to.setUint32(k * 4, v, true));
  new Uint8Array(out, 20, text).set(new Uint8Array(from, 12 + head, text));
  [all, NUMBER].forEach((v, k) => to.setUint32(20 + text + k * 4, v, true));
  const bytes = new Uint8Array(from);
  let [read, at] = [12 + head + text, 28 + text];
  for (const [n, [kind, count, wide, deep]] of lists.entries()) {
    const list = new NUMBERS[kind](out, at, count * wide);
    for (let q = 0; q < wide; q++) {
      let last = 0;
      for (let k = 0; k < count; k++) {
        let step = 0;
        for (let b = 0; b < deep; b++) step |= bytes[read + b * count + k] << (b * 8);
        last += step & 1 ? -(step >>> 1) - 1 : step >>> 1;
        list[k * wide + q] = kind === 5126 ? last / GRAIN : last;
      }
      read += count * deep;
    }
    at += sizes[n];
    yield;
  }
  return out;
}

export async function loadPack<H>(url: string): Promise<{ head: H; data: Record<string, Packed> }> {
  const bytes = await unpacked(url);
  const long = new DataView(bytes).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long))) as H & { sections: [string, keyof typeof KINDS, number, number][] };
  const data: Record<string, Packed> = {};
  for (const [name, kind, count, at] of head.sections) data[name] = new KINDS[kind](bytes, 4 + long + at, count);
  return { head, data };
}
