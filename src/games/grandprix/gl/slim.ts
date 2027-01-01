/** Memory: what is built for a circuit is packed small on its way to the graphics card, and let go of here once it is there. */
import * as THREE from 'three';

/**
 * Lets go of numbers nobody will read again, at once: a load goes through hundreds of megabytes of them, and the collector
 * comes by for such things only when it pleases, which on a phone is after the tab has been thrown out. Whatever else
 * looks at the same memory finds it empty, so it is for numbers with one owner.
 */
export function drained(a: ArrayBufferView): void {
  const { buffer } = a;
  if (!(buffer instanceof ArrayBuffer) || !buffer.byteLength) return;
  if (typeof buffer.transfer === 'function') buffer.transfer(0);
  else if (typeof structuredClone === 'function') structuredClone(buffer, { transfer: [buffer] });
}

/** Older ones of these two turn a picture's cover into its colours, whatever they are asked, and lose what colour there is where there is no cover. */
const early = (agent: string): boolean => {
  const [safari, fox] = [/^(?!.*(?:chrome|android)).*version\/(\d+).*safari/i, /firefox\/(\d+)/i].map(r => Number(r.exec(agent)?.[1] ?? 99));
  return safari < 17 || fox < 98;
};
/** Anything built on Safari's engine, which on a phone of that make is every browser there, under whatever name and number. */
const webkit = (agent: string): boolean => /applewebkit/i.test(agent) && !/chrome|android/i.test(agent);
/** Whether pictures are read behind an ordinary image there: `cover` is for those whose colour counts where they are not covered, or their edges go dark. */
export const plain = (agent: string, cover: boolean): boolean => early(agent) || (cover && webkit(agent));

/**
 * A picture from a file, `up` as the renderer has them or as it lies in the file. Read in a form that can be closed: what
 * is unpacked from behind an ordinary image, sixteen megabytes for a sky, stays until the browser thinks of it.
 */
export async function picture(url: string, up = true, cover = false): Promise<THREE.Texture> {
  let t: THREE.Texture;
  if (typeof createImageBitmap === 'undefined' || plain(navigator.userAgent, cover)) {
    t = await new THREE.TextureLoader().loadAsync(url);
    t.flipY = up;
  } else {
    const file = await fetch(url);
    if (!file.ok) throw new Error(`${file.status} ${url}`);
    t = new THREE.Texture(await createImageBitmap(await file.blob(), { imageOrientation: up ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    // It is turned already.
    t.flipY = false;
    t.needsUpdate = true;
  }
  return painted(t);
}

/** Half floats, or whole ones in a browser without them: the picture is the same, only larger. */
const Half = typeof Float16Array === 'undefined' ? Float32Array : (Float16Array as unknown as typeof Float32Array);

/** Numbers to a corner in the lists `packed` takes: place, normal, uv, colour, then roughness and metalness. */
export const CORNER = 13;
/** Quads are kept by size, each class twice the one before: this many of them, from 2 to this power square metres. */
const SIZES = 18;
const SMALLEST = -11;

const classOf = (area: number): number => Math.min(SIZES - 1, Math.max(0, SMALLEST + SIZES - 1 - Math.floor(Math.log2(area || 1e-9))));

/**
 * Quads as indexed triangles, from `n` corners in fours. Corners alike in everything are one, so a rail swept along the
 * road shares them from piece to piece. Colours are linear light and finishes go past one (a lamp's metalness is two),
 * which is why they are half floats and not eight bits; a half float counts no further than 2048, and the rows of a stand
 * go past it on either side of nought, so those stay whole. Sixteen bits for the normals: eight would show as steps along
 * a bent rail. Everything keeps to four bytes, as some cards ask. The largest quads come first, which is what `enough` reads.
 */
export function packed(from: Float32Array, n: number, parts?: ReadonlyMap<number, number>): THREE.BufferGeometry {
  const bits = new Uint32Array(from.buffer, from.byteOffset, n * CORNER);
  const room = 2 ** Math.ceil(Math.log2(Math.max(4, n * 2)));
  const slots = new Int32Array(room).fill(-1);
  /** Which of the kept corners each one is, and where each kept one came from. */
  const same = new Uint32Array(n);
  const kept = new Uint32Array(n);
  let count = 0;
  for (let k = 0; k < n; k++) {
    const o = k * CORNER;
    let h = 0;
    for (let q = 0; q < CORNER; q++) h = Math.imul(h ^ bits[o + q], 0x9e3779b1) ^ (h >>> 15);
    let s = (h ^ (h >>> 13)) & (room - 1);
    for (; slots[s] >= 0; s = (s + 1) & (room - 1)) {
      const p = kept[slots[s]] * CORNER;
      let q = 0;
      while (q < CORNER && bits[p + q] === bits[o + q]) q++;
      if (q === CORNER) break;
    }
    if (slots[s] < 0) {
      slots[s] = count;
      kept[count++] = k;
    }
    same[k] = slots[s];
  }
  const index = new (count > 65535 ? Uint32Array : Uint16Array)((n / 4) * 6);
  const sizes = new Int8Array(n / 4);
  const steps = new Uint32Array(SIZES);
  for (let k = 0; k < n; k += 4) {
    const o = k * CORNER;
    // Across it one way and the other, from corner to corner.
    const ux = from[o + 2 * CORNER] - from[o];
    const uy = from[o + 2 * CORNER + 1] - from[o + 1];
    const uz = from[o + 2 * CORNER + 2] - from[o + 2];
    const vx = from[o + 3 * CORNER] - from[o + CORNER];
    const vy = from[o + 3 * CORNER + 1] - from[o + CORNER + 1];
    const vz = from[o + 3 * CORNER + 2] - from[o + CORNER + 2];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    const size = classOf(Math.max(area, parts?.get(k / 4) ?? 0));
    sizes[k / 4] = size;
    steps[size]++;
  }
  // From how many of each size to where each size begins, and then on to where it ends.
  for (let q = 0, sum = 0; q < SIZES; q++) [steps[q], sum] = [sum, sum + steps[q]];
  for (let k = 0; k < n; k += 4) {
    const i = steps[sizes[k / 4]]++ * 6;
    index[i] = index[i + 3] = same[k];
    index[i + 1] = same[k + 1];
    index[i + 2] = index[i + 4] = same[k + 2];
    index[i + 5] = same[k + 3];
  }
  const pos = new Float32Array(count * 3);
  const nor = new Int16Array(count * 4);
  const uv = new Float32Array(count * 2);
  // Finish first, then colour, and one to spare: each begins on four bytes, and the colour stays three wide.
  let most = 0;
  for (let k = 0; k < count; k++) most = Math.max(most, Math.abs(from[kept[k] * CORNER + 11]));
  const look = new (most > 2000 ? Float32Array : Half)(count * 6);
  let papered = false;
  for (let k = 0; k < count; k++) {
    const o = kept[k] * CORNER;
    // Some are handed over a little longer than one, and it is only where they point that counts.
    const long = 32767 / Math.max(1, Math.abs(from[o + 3]), Math.abs(from[o + 4]), Math.abs(from[o + 5]));
    for (let q = 0; q < 3; q++) {
      pos[k * 3 + q] = from[o + q];
      nor[k * 4 + q] = Math.round(from[o + 3 + q] * long);
      look[k * 6 + 2 + q] = from[o + 8 + q];
    }
    for (let q = 0; q < 2; q++) {
      uv[k * 2 + q] = from[o + 6 + q];
      look[k * 6 + q] = from[o + 11 + q];
      papered ||= from[o + 6 + q] !== 0;
    }
  }
  const g = new THREE.BufferGeometry();
  const lot = new THREE.InterleavedBuffer(look, 6);
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aFin', new THREE.InterleavedBufferAttribute(lot, 2, 0));
  g.setAttribute('color', new THREE.InterleavedBufferAttribute(lot, 3, 2));
  // Left out, it reads as nought everywhere, which is what it was.
  if (papered) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  else drained(uv);
  g.userData.steps = steps;
  for (const a of [slots, same, kept, sizes]) drained(a);
  return g;
}

/** How much of a packed shape there is to draw when nothing under `area` square metres could be made out: a count for its draw range. */
export function enough(g: THREE.BufferGeometry, area: number): number {
  const steps = g.userData.steps as Uint32Array | undefined;
  if (!steps) return Infinity;
  return steps[classOf(area)] * 6;
}

/**
 * For a shape that is built once and never touched again: smaller normals, its bounds worked out while its numbers are
 * here, and the numbers let go of as soon as the card has them. Nothing can be read from its attributes after that.
 */
export function settled<T extends THREE.BufferGeometry>(g: T): T {
  const n = g.getAttribute('normal');
  if (n instanceof THREE.BufferAttribute && n.array instanceof Float32Array && !(g instanceof THREE.InstancedBufferGeometry)) {
    const small = new Int16Array(n.count * 4);
    for (let k = 0; k < n.count; k++) for (let q = 0; q < 3; q++) small[k * 4 + q] = Math.round(n.array[k * 3 + q] * 32767);
    g.setAttribute('normal', new THREE.BufferAttribute(small, 4, true));
  }
  return sent(g);
}

/** For a shape that is left as it is: only the page's own copy of its numbers goes, once the card has them. */
export function sent<T extends THREE.BufferGeometry>(g: T): T {
  if (!g.boundingSphere) g.computeBoundingSphere();
  for (const a of [g.index, ...Object.values(g.attributes)]) {
    const held = a instanceof THREE.InterleavedBufferAttribute ? a.data : a;
    if (!held || held.usage !== THREE.StaticDrawUsage) continue;
    held.onUpload(() => {
      const was = held.array;
      held.array = was.slice(0, 0);
      // The numbers out of a file lie side by side in one piece of memory, and the others there may not have been sent yet.
      if (was.byteLength === was.buffer.byteLength) drained(was);
    });
  }
  return g;
}

/** A shape that has the corners of another one, all but `own`, which are still to come. When it goes, theirs stay on the card: they are not its own to throw away, unless they were `given` to it. */
export function over(shape: THREE.BufferGeometry, ...own: string[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const lent = Object.entries(shape.attributes).filter(([name]) => !own.includes(name));
  g.setIndex(shape.index);
  for (const [name, a] of lent) g.setAttribute(name, a);
  g.boundingSphere = shape.boundingSphere;
  Object.assign(g.userData, shape.userData);
  g.setDrawRange(shape.drawRange.start, shape.drawRange.count);
  if (!shape.userData.given) g.dispose = () => {
    g.setIndex(null);
    for (const [name] of lent) g.deleteAttribute(name);
    THREE.BufferGeometry.prototype.dispose.call(g);
  };
  return g;
}

/** Lets go of a picture that came by way of `picture`. False if it is some other. */
export function closed(image: unknown): boolean {
  if (typeof ImageBitmap === 'undefined' || !(image instanceof ImageBitmap)) return false;
  image.close();
  return true;
}

/** The same for a sheet painted once or a picture from a file: what is behind it is let go of when the card has it, so another card needs it anew (`stock` in `stage.ts`). Not for one that is painted again. */
export function painted<T extends THREE.Texture>(t: T): T {
  t.onUpdate = () => {
    // The memory of a canvas goes with its size; one merely forgotten can keep it for a long while. One pixel stays: the
    // renderer's own shadow material hangs on to the last map it was lent, and sends it again after a new circuit is loaded.
    if (t.image instanceof HTMLCanvasElement) t.image.width = t.image.height = 1;
    // Packed on the card since: one block of it stays, for the same reason.
    else if ((t as unknown as THREE.CompressedTexture).isCompressedTexture) {
      const was = t.mipmaps as { data: Uint8Array }[];
      t.mipmaps = [{ data: new Uint8Array(16), width: 4, height: 4 }];
      if (was.length > 1) for (const m of was) drained(m.data);
    }
    else if (t instanceof THREE.DataTexture) t.image.data = null;
    else {
      const image = t.image as unknown;
      const { width, height } = image as { width: number; height: number };
      if (closed(image)) t.image = { width, height };
      else if (typeof ImageData !== 'undefined' && image instanceof ImageData) t.image = new ImageData(1, 1);
      else if (image instanceof HTMLImageElement) t.image = { width: image.width, height: image.height };
    }
  };
  return t;
}

/**
 * What the sun's shadows are drawn into, exactly as three.js would make it but for the picture beside the depths, which
 * nothing reads and which it makes in four bytes a pixel: 64 MB at 4096. One byte is the least there is. Two bytes are
 * enough for the depths: steps of four millimetres, where the bias is three centimetres.
 * To be given to `light.shadow.map` once the light's `mapSize` and the bounds of its camera are set.
 */
export function shadowTarget(renderer: THREE.WebGLRenderer, light: THREE.DirectionalLight): THREE.WebGLRenderTarget {
  const { width, height } = light.shadow.mapSize;
  const depth = new THREE.DepthTexture(width, height, THREE.UnsignedShortType);
  depth.name = `${light.name}.shadowMap`;
  depth.format = THREE.DepthFormat;
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  // It does this itself only when it makes the target itself.
  light.shadow.camera.updateProjectionMatrix();
  const target = new THREE.WebGLRenderTarget(width, height, { format: THREE.RedFormat, depthTexture: depth });
  // The mirrors are drawn before the first shadows are: until then it has to exist, and to have nothing in the sun's way.
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.clear();
  // A shadow is all depth. The colour that every target of the renderer's comes with is as many bytes that nobody reads, sixteen megabytes of the largest.
  const held = renderer.properties as unknown as { get(o: object): { __webglFramebuffer?: WebGLFramebuffer; __webglTexture?: WebGLTexture } };
  const gl = renderer.getContext();
  const { __webglTexture: colour } = held.get(target.texture);
  if (colour && held.get(target).__webglFramebuffer && !gl.isContextLost()) {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) gl.deleteTexture(colour);
    else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colour, 0);
  }
  renderer.setRenderTarget(was);
  return target;
}

/**
 * Puts a finished shape on the card there and then, by drawing a triangle of it where nobody looks, so that the page keeps
 * its numbers for no longer than it takes to make them: a circuit's worth of shapes waiting for the end of the load was half
 * of what a phone had to find room for at once.
 */
export function sender(renderer: THREE.WebGLRenderer): { send(g: THREE.BufferGeometry): void; done(): void } {
  const film = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const plain = new THREE.MeshBasicMaterial({ colorWrite: false, depthTest: false, depthWrite: false, fog: false });
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  return {
    send(g) {
      // Those with copies of their own are small, and go with everything else.
      if (g instanceof THREE.InstancedBufferGeometry) return;
      const { start, count } = g.drawRange;
      const [target, shadows] = [renderer.getRenderTarget(), renderer.shadowMap.enabled];
      const one = new THREE.Mesh(g, plain);
      one.frustumCulled = false;
      scene.children = [one];
      g.setDrawRange(0, 3);
      renderer.shadowMap.enabled = false;
      renderer.setRenderTarget(film);
      renderer.render(scene, camera);
      renderer.setRenderTarget(target);
      renderer.shadowMap.enabled = shadows;
      g.setDrawRange(start, count);
      scene.children = [];
    },
    done() {
      film.dispose();
      plain.dispose();
    }
  };
}
