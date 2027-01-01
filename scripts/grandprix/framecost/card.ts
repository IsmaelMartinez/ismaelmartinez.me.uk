/**
 * Keeps count of what is on the graphics card, from the calls that put it there, and can leave the painting out. Has to be
 * there before the first context is made.
 */
const G = WebGL2RenderingContext;
const P = G.prototype;

/** Bytes to a pixel; whatever is not here is taken for four. */
const BYTES = new Map<number, number>([
  [G.R8, 1], [G.RG8, 2], [G.R16F, 2], [G.RG16F, 4], [G.RGBA16F, 8], [G.RGB16F, 8], [G.R32F, 4], [G.RG32F, 8], [G.RGBA32F, 16], [G.RGBA32UI, 16], [G.DEPTH_COMPONENT16, 2],
  // BC7 and ASTC 4x4, plain and sRGB, a byte to a pixel in blocks of four by four.
  [0x8e8c, 1], [0x8e8d, 1], [0x93b0, 1], [0x93d0, 1]
]);
const blocky = (f: number): boolean => f >= 0x8e8c;
const textures = new Map<object, { bytes: number; levels: number }>();
/** Renderbuffers, such as what is drawn into with several samples. A target that is read again as a picture counts as a texture. */
const targets = new Map<object, number>();
const buffers = new Map<object, number>();

/** Has `note` told of every call to that one, after it. */
function after<K extends keyof WebGL2RenderingContext>(name: K, note: (gl: WebGL2RenderingContext, ...args: never[]) => void): void {
  const was = P[name] as (...args: unknown[]) => unknown;
  (P as unknown as Record<string, unknown>)[name] = function (this: WebGL2RenderingContext, ...args: unknown[]) {
    const back = was.apply(this, args);
    (note as (...a: unknown[]) => void)(this, ...args);
    return back;
  };
}

const BOUND = new Map<number, number>([[G.TEXTURE_2D, G.TEXTURE_BINDING_2D], [G.TEXTURE_3D, G.TEXTURE_BINDING_3D], [G.TEXTURE_2D_ARRAY, G.TEXTURE_BINDING_2D_ARRAY]]);
const texture = (gl: WebGL2RenderingContext, target: number): object | null => gl.getParameter(BOUND.get(target) ?? G.TEXTURE_BINDING_CUBE_MAP);

function stored(gl: WebGL2RenderingContext, target: number, levels: number, format: number, w: number, h: number, deep = 1): void {
  const own = texture(gl, target);
  if (!own) return;
  let bytes = 0;
  for (let l = 0; l < levels; l++) {
    const [x, y] = [w, h].map(n => (blocky(format) ? Math.ceil(Math.max(1, n >> l) / 4) * 4 : Math.max(1, n >> l)));
    bytes += x * y * (BYTES.get(format) ?? 4) * (target === G.TEXTURE_3D ? Math.max(1, deep >> l) : deep);
  }
  textures.set(own, { bytes: bytes * (target === G.TEXTURE_CUBE_MAP ? 6 : 1), levels });
}
after('texStorage2D', stored);
after('texStorage3D', stored);
after('texImage2D', (gl, target: number, level: number, format: number, ...rest: unknown[]) => {
  if (level) return;
  // Either a width and a height, or a picture that has them.
  const from = rest.at(-1) as { width: number; height: number };
  const [w, h] = rest.length > 3 ? (rest as number[]) : [from.width, from.height];
  stored(gl, target, 1, format, w, h);
});
after('generateMipmap', (gl, target: number) => {
  const one = textures.get(texture(gl, target)!);
  if (one?.levels === 1) Object.assign(one, { bytes: (one.bytes * 4) / 3, levels: 2 });
});
after('deleteTexture', (_, t: object) => textures.delete(t));

const target = (gl: WebGL2RenderingContext, samples: number, format: number, w: number, h: number): unknown => targets.set(gl.getParameter(G.RENDERBUFFER_BINDING), Math.max(1, samples) * w * h * (BYTES.get(format) ?? 4));
after('renderbufferStorage', (gl, _: number, format: number, w: number, h: number) => target(gl, 1, format, w, h));
after('renderbufferStorageMultisample', (gl, _: number, samples: number, format: number, w: number, h: number) => target(gl, samples, format, w, h));
after('deleteRenderbuffer', (_, b: object) => targets.delete(b));

after('bufferData', (gl, where: number, data: number | ArrayBufferView, _: number, __?: number, length?: number) => {
  const own = gl.getParameter(where === G.ELEMENT_ARRAY_BUFFER ? G.ELEMENT_ARRAY_BUFFER_BINDING : where === G.UNIFORM_BUFFER ? G.UNIFORM_BUFFER_BINDING : G.ARRAY_BUFFER_BINDING);
  const view = data as ArrayBufferView & { BYTES_PER_ELEMENT?: number };
  if (own) buffers.set(own, typeof data === 'number' ? data : length ? length * (view.BYTES_PER_ELEMENT ?? 1) : data.byteLength);
});
after('deleteBuffer', (_, b: object) => buffers.delete(b));

export function onCard(): Record<'all' | 'textures' | 'targets' | 'buffers', number> {
  const sum = (a: Iterable<number>): number => [...a].reduce((x, y) => x + y, 0);
  const [t, r, b] = [sum([...textures.values()].map(q => q.bytes)), sum(targets.values()), sum(buffers.values())];
  return { all: t + r + b, textures: t, targets: r, buffers: b };
}

const DRAWS = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'clear', 'blitFramebuffer'] as const;
const real = DRAWS.map(k => P[k]);
/** Without it everything is done but the painting itself, which in software takes seconds and says nothing. */
export const painting = (on: boolean): void => DRAWS.forEach((k, n) => Object.assign(P, { [k]: on ? real[n] : () => {} }));
