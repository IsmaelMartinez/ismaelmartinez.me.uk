/** Reads the packed files the asset scripts write: a gzipped JSON header and the arrays it lists. */
const KINDS = { u1: Uint8Array, i1: Int8Array, i2: Int16Array, u2: Uint16Array } as const;
export type Packed = Uint8Array | Int8Array | Int16Array | Uint16Array;

/** What is in a packed file. A server that unpacks it on the way is no trouble either. */
export async function unpacked(url: string): Promise<ArrayBuffer> {
  const reply = await fetch(url);
  if (!reply.ok || !reply.body) throw new Error(`${url}: ${reply.status}`);
  const raw = new Uint8Array(await reply.arrayBuffer());
  return raw[0] === 0x1f && raw[1] === 0x8b ? new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw.buffer;
}

export async function loadPack<H>(url: string): Promise<{ head: H; data: Record<string, Packed> }> {
  const bytes = await unpacked(url);
  const long = new DataView(bytes).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long))) as H & { sections: [string, keyof typeof KINDS, number, number][] };
  const data: Record<string, Packed> = {};
  for (const [name, kind, count, at] of head.sections) data[name] = new KINDS[kind](bytes, 4 + long + at, count);
  return { head, data };
}
