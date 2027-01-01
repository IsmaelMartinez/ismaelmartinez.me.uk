/**
 * Textures made four times smaller on the graphics card, in the block formats
 * it reads directly. Half of ours are painted at load, so none of them can come
 * packed from a file: a shader on a small context of its own does the packing
 * while the circuit loads, a 4 x 4 block to a pixel. Desktops get BC7 and
 * phones ASTC. Whatever goes wrong, the texture is left as it was.
 */
import * as THREE from 'three';
import { RANK, myTurn } from '../turns';
import { closed, drained } from './slim';

/** The one switch. */
const ON = true;
/** Milliseconds for a million pixels. A card needs a few; a machine that draws without one needs over a hundred, and waits for the first only. */
const SLOWEST = 100;

const VERTEX = /* glsl */ `#version 300 es
  void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

/**
 * Both formats are used in the shape they share: two colours to a block and, for
 * each pixel, how many of the `steps` it lies from one to the other. BC7 has a
 * second one, where one channel goes its own way with fewer steps, and each
 * block takes whichever comes nearer: it is what a sheet needs that keeps
 * shadow in one channel and gravel in another.
 */
const FRAGMENT = (astc: boolean, clear: boolean): string => /* glsl */ `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D;
  uniform sampler2D from; uniform int level; uniform int top; uniform bool coded;
  out highp uvec4 block;
  vec4 px[16]; vec4 a, b; uvec4 bits; float steps = ${astc ? (clear ? '3.0' : '7.0') : '15.0'};
  // The card hands over light and the block holds sRGB; the smaller copies were averaged as light on the way.
  vec4 code(vec4 c) { return coded ? vec4(mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, 1e-6), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c.rgb)), c.a) : c; }
  float along(vec4 p, vec4 way) { return floor(clamp(dot(p - a, way), 0.0, 1.0) * steps + 0.5); }
  vec4 toward() { vec4 d = b - a; return d / max(dot(d, d), 1e-9); }
  void put(uint v, int at) { bits[at >> 5] |= v << (at & 31); if ((at & 31) > 24 && at < 96) bits[(at >> 5) + 1] |= v >> (32 - (at & 31)); }
${astc ? /* glsl */ `
  void seal() {
    a = floor(a * 255.0 + 0.5); b = floor(b * 255.0 + 0.5);
    // The second colour has to be the brighter, or the block means something else.
    if (dot(b.rgb, vec3(1.0)) < dot(a.rgb, vec3(1.0))) { vec4 c = a; a = b; b = c; }
    uvec4 A = uvec4(a), B = uvec4(b);
    a /= 255.0; b /= 255.0;
    bits = uvec4(${clear ? '0x42u | 12u << 13' : '0x53u | 8u << 13'}, 0u, 0u, 0u);
    for (int k = 0; k < ${clear ? 4 : 3}; k++) { put(A[k], 17 + 16 * k); put(B[k], 25 + 16 * k); }
    // The steps are written backwards from the far end.
    vec4 way = toward();
    for (int k = 0; k < 16; k++) {
      uint n = uint(along(px[k], way));
      for (int e = 0; e < ${clear ? 2 : 3}; e++) { int at = 127 - k * ${clear ? 2 : 3} - e; bits[at >> 5] |= (n >> e & 1u) << (at & 31); }
    }
  }` : /* glsl */ `
  // Seven bits to a channel and an eighth that all four share.
  vec4 snap(vec4 c) {
    c *= 255.0;
    vec4 even = min(floor(c * 0.5 + 0.5), 127.0) * 2.0, odd = clamp(floor(c * 0.5), 0.0, 127.0) * 2.0 + 1.0;
    vec4 e = even - c, o = odd - c;
    return dot(e, e) < dot(o, o) ? even : odd;
  }
  void seal() {
    a = snap(a); b = snap(b);
    // The first pixel has a bit less, so it has to lie in the first half.
    vec4 A = a, B = b;
    a /= 255.0; b /= 255.0;
    vec4 way = toward();
    if (along(px[0], way) > 7.0) { vec4 c = a; a = b; b = c; c = A; A = B; B = c; way = -way; }
    uvec4 p = uvec4(A), q = uvec4(B), P = p >> 1, Q = q >> 1;
    bits = uvec4(0x40u | P.r << 7 | Q.r << 14 | P.g << 21 | Q.g << 28, Q.g >> 4 | P.b << 3 | Q.b << 10 | P.a << 17 | Q.a << 24 | (p.r & 1u) << 31, q.r & 1u, 0u);
    for (int k = 0; k < 16; k++) bits[2 + (k >> 3)] |= uint(min(along(px[k], way), k == 0 ? 7.0 : 15.0)) << (k == 0 ? 1 : 4 * (k & 7));
  }
  float missed() { vec4 way = toward(); float n = 0.0; for (int k = 0; k < 16; k++) { vec4 d = px[k] - mix(a, b, along(px[k], way) / steps); n += dot(d, d); } return n; }`}
  void fit() {
    vec4 mean = vec4(0.0);
    for (int k = 0; k < 16; k++) mean += px[k] / 16.0;
    // The line through the sixteen that they lie nearest to.
    mat4 m = mat4(0.0);
    for (int k = 0; k < 16; k++) { vec4 d = px[k] - mean; m += outerProduct(d, d); }
    vec4 w = vec4(m[0][0], m[1][1], m[2][2], m[3][3]);
    float most = max(max(w.x, w.y), max(w.z, w.w));
    vec4 axis = w.x == most ? m[0] : w.y == most ? m[1] : w.z == most ? m[2] : m[3];
    for (int k = 0; k < 6; k++) { axis = m * axis; axis /= max(max(max(abs(axis.x), abs(axis.y)), max(abs(axis.z), abs(axis.w))), 1e-12); }
    axis /= max(length(axis), 1e-6);
    vec2 span = vec2(0.0);
    for (int k = 0; k < 16; k++) { float t = dot(px[k] - mean, axis); span = vec2(min(span.x, t), max(span.y, t)); }
    a = clamp(mean + axis * span.x, 0.0, 1.0); b = clamp(mean + axis * span.y, 0.0, 1.0);
    // Twice over: the pixels take their steps, and the two ends move to where those steps fit best.
    for (int r = 0; r < 2; r++) {
      vec4 way = toward(), sa = vec4(0.0), sb = vec4(0.0); vec3 s = vec3(0.0);
      for (int k = 0; k < 16; k++) { float t = along(px[k], way) / steps, u = 1.0 - t; s += vec3(u * u, u * t, t * t); sa += u * px[k]; sb += t * px[k]; }
      float det = s.x * s.z - s.y * s.y;
      if (det > 1e-3) { a = clamp((sa * s.z - sb * s.y) / det, 0.0, 1.0); b = clamp((sb * s.x - sa * s.y) / det, 0.0, 1.0); }
    }
  }
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy) - ivec2(0, top), last = textureSize(from, level) - 1;
    for (int k = 0; k < 16; k++) px[k] = code(texelFetch(from, min(at * 4 + ivec2(k & 3, k >> 2), last), level));
    fit();
    seal();${astc ? '' : /* glsl */ `
    float best = missed();
    vec4 was[16]; float own[16];
    for (int k = 0; k < 16; k++) was[k] = px[k];
    steps = 3.0;
    // A block that is good already has nothing to gain.
    if (best > 0.002) for (int c = ${clear ? 3 : 0}; c < ${clear ? 4 : 3}; c++) {
      // The channel on its own changes places with the cover${clear ? ', unless it is the cover, whose edges matter most' : ''}.
      vec4 me = vec4(equal(ivec4(c), ivec4(0, 1, 2, 3)));
      float lo = 1.0, hi = 0.0;
      for (int k = 0; k < 16; k++) { own[k] = dot(was[k], me); lo = min(lo, own[k]); hi = max(hi, own[k]); px[k] = vec4(mix(was[k], was[k].aaaa, me).rgb, 0.0); }
      fit();
      uvec3 A = uvec3(a.rgb * 127.0 + 0.5), B = uvec3(b.rgb * 127.0 + 0.5);
      a = vec4(vec3(A << 1 | A >> 6) / 255.0, 0.0); b = vec4(vec3(B << 1 | B >> 6) / 255.0, 0.0);
      lo = floor(lo * 255.0 + 0.5) / 255.0; hi = floor(hi * 255.0 + 0.5) / 255.0;
      float wide = 3.0 / max(hi - lo, 1e-4), off = missed();
      for (int k = 0; k < 16; k++) { own[k] = floor(clamp((own[k] - lo) * wide, 0.0, 3.0) + 0.5); float d = lo + own[k] / wide - dot(was[k], me); off += d * d${clear ? ' * 3.0' : ''}; }
      if (off >= best) continue;
      best = off;
      if (along(px[0], toward()) > 1.0) { vec4 e = a; a = b; b = e; uvec3 E = A; A = B; B = E; }
      if (own[0] > 1.0) { float e = lo; lo = hi; hi = e; for (int k = 0; k < 16; k++) own[k] = 3.0 - own[k]; }
      bits = uvec4(0x20u | uint((c + 1) & 3) << 6, 0u, 0u, 0u);
      for (int k = 0; k < 3; k++) { put(A[k], 8 + 14 * k); put(B[k], 15 + 14 * k); }
      put(uint(lo * 255.0 + 0.5), 50); put(uint(hi * 255.0 + 0.5), 58);
      vec4 way = toward();
      for (int k = 0; k < 16; k++) { put(uint(min(along(px[k], way), k == 0 ? 1.0 : 3.0)), k == 0 ? 66 : 65 + 2 * k); put(uint(min(own[k], k == 0 ? 1.0 : 3.0)), k == 0 ? 97 : 96 + 2 * k); }
    }`}
    block = bits;
  }`;

interface Kind { format: THREE.CompressedPixelFormat; plain: number; astc: boolean }

interface Press { gl: WebGL2RenderingContext; kind: Kind; programs: Map<boolean, WebGLProgram>; proved?: boolean }

/** Undefined until it is first asked for, null where it cannot be had. */
let press: Press | null | undefined;

function program(gl: WebGL2RenderingContext, fragment: string): WebGLProgram {
  const p = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(p, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(p);
  return p;
}

/** Sets the card compiling, so that it is done by the time the pictures have arrived. */
export function warmSquash(): void {
  // A browser that takes one graphics card away takes them all.
  if (press?.gl.isContextLost()) press = undefined;
  if (press !== undefined) return;
  press = null;
  if (!ON || typeof document === 'undefined') return;
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance', antialias: false, depth: false, alpha: false });
    if (!gl) return;
    const bc = gl.getExtension('EXT_texture_compression_bptc');
    const as = bc ? null : gl.getExtension('WEBGL_compressed_texture_astc');
    const kind: Kind | null = bc ? { format: THREE.RGBA_BPTC_Format, plain: bc.COMPRESSED_RGBA_BPTC_UNORM_EXT, astc: false }
      : as ? { format: THREE.RGBA_ASTC_4x4_Format, plain: as.COMPRESSED_RGBA_ASTC_4x4_KHR, astc: true } : null;
    if (!kind) return;
    const programs = new Map([false, true].map(clear => [clear, program(gl, FRAGMENT(kind.astc, clear))]));
    press = { gl, kind, programs };
  } catch { /* A browser without it plays with the textures as they are. */ }
}

/** Sizes of a texture and its smaller copies, down to one pixel. */
export function levels(width: number, height: number): [number, number][] {
  const all: [number, number][] = [[width, height]];
  for (let w = width, h = height; w > 1 || h > 1; ) all.push([w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)]);
  return all;
}

/** The texture and its smaller copies as blocks, or null if the card would not. */
function pack(p: Press, image: TexImageSource, width: number, height: number, srgb: boolean, flip: boolean, clear: boolean): Uint8Array[] | null {
  const { gl } = p;
  if (gl.isContextLost()) return null;
  const from = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, from);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
  return pressed(p, from, width, height, srgb, clear);
}

/** The same of what lies on the small context already, which is let go of. */
function pressed(p: Press, from: WebGLTexture, width: number, height: number, srgb: boolean, clear: boolean): Uint8Array[] | null {
  const { gl } = p;
  const use = p.programs.get(clear)!;
  const no = (): null => (gl.deleteTexture(from), null);
  if (gl.isContextLost() || !gl.getProgramParameter(use, gl.LINK_STATUS)) return no();
  const all = levels(width, height).map(([w, h]) => [Math.ceil(w / 4), Math.ceil(h / 4)]);
  const tall = all.reduce((s, [, h]) => s + h, 0);
  if (Math.max(width, height, tall) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return no();
  const to = gl.createTexture();
  const frame = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, from);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D, to);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, all[0][0], tall);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
  gl.bindTexture(gl.TEXTURE_2D, from);
  gl.useProgram(use);
  gl.uniform1i(gl.getUniformLocation(use, 'coded'), Number(srgb));
  let top = 0;
  all.forEach(([w, h], k) => {
    gl.viewport(0, top, w, h);
    gl.uniform1i(gl.getUniformLocation(use, 'level'), k);
    gl.uniform1i(gl.getUniformLocation(use, 'top'), top);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    top += h;
  });
  top = 0;
  const out = all.map(([w, h]) => {
    const part = new Uint32Array(w * h * 4);
    gl.readPixels(0, top, w, h, gl.RGBA_INTEGER, gl.UNSIGNED_INT, part);
    top += h;
    return new Uint8Array(part.buffer);
  });
  gl.deleteFramebuffer(frame);
  gl.deleteTexture(to);
  gl.deleteTexture(from);
  return gl.getError() === gl.NO_ERROR ? out : null;
}

/** A picture with everything in it that a block has to hold: slopes, edges and cover. */
function sample(size: number): ImageData {
  const px = new ImageData(size, size);
  for (let k = 0; k < size * size; k++) {
    const x = (k % size) / size, y = Math.floor(k / size) / size;
    px.data.set([255 * x, 200 * y, x > y ? 220 : 30, 255 - 120 * x], k * 4);
  }
  return px;
}

/** Packs a small picture and has the card read it back, so that nothing is trusted to a driver that gets either half wrong. */
function proved(p: Press): boolean {
  const { gl, kind } = p;
  const size = 32;
  const px = sample(size);
  const look = program(gl, /* glsl */ `#version 300 es
    precision highp float; uniform sampler2D from; out vec4 c; void main() { c = texelFetch(from, ivec2(gl_FragCoord.xy), 0); }`);
  const to = gl.createTexture();
  const frame = gl.createFramebuffer();
  const good = [false, true].every(clear => {
    const packed = pack(p, px, size, size, false, false, clear);
    if (!packed) return false;
    const from = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, to);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
    gl.bindTexture(gl.TEXTURE_2D, from);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texStorage2D(gl.TEXTURE_2D, 1, kind.plain, size, size);
    gl.compressedTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, size, size, kind.plain, packed[0]);
    gl.useProgram(look);
    gl.viewport(0, 0, size, size);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const back = new Uint8Array(size * size * 4);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, back);
    gl.deleteTexture(from);
    // Phones' blocks have no room for cover unless they are asked for it.
    // Every pixel and not the average: a browser that hides who you are by stirring what is read back spoils only a block here and there.
    return gl.getError() === gl.NO_ERROR && back.every((v, k) => (k % 4 === 3 && kind.astc && !clear) || Math.abs(v - px.data[k]) < 40);
  });
  gl.deleteFramebuffer(frame);
  gl.deleteTexture(to);
  gl.deleteProgram(look);
  return good;
}

/**
 * Packs a texture where it stands, or leaves it alone if it cannot. The picture
 * it was made from is let go of, so nothing may draw on its canvas afterwards.
 * `cover` is a colour with an alpha that counts, and `apart` a sheet whose
 * channels have nothing to do with one another: a phone's blocks blur those
 * together where three things meet, so there it stays whole.
 */
export function squash<T extends THREE.Texture>(t: T, holds: 'colour' | 'cover' | 'apart' = 'colour'): T {
  warmSquash();
  const image = t.image as (TexImageSource & { width: number; height: number }) | null;
  if (!press || !image || image.width % 4 || image.height % 4 || (holds === 'apart' && press.kind.astc)) return t;
  const { width, height } = image;
  const { format } = press.kind;
  let began = 0;
  let packed: Uint8Array[] | null = null;
  try {
    press.proved ??= proved(press);
    began = performance.now();
    if (press.proved) packed = pack(press, image, width, height, t.colorSpace === THREE.SRGBColorSpace, t.flipY, holds === 'cover');
  } catch { /* As below. */ }
  if (!packed) {
    press = null;
    return t;
  }
  const size = (width * height) / 1e6;
  if (size > 1.5 && (performance.now() - began) / size > SLOWEST) press = null;
  t.dispose();
  if (image instanceof HTMLCanvasElement) image.width = image.height = 0;
  else if (image instanceof ImageData) drained(image.data);
  else closed(image);
  return worn(t, packed, format, width, height);
}

/** What makes a texture a packed one to the renderer. */
function worn<T extends THREE.Texture>(t: T, packed: Uint8Array[], format: THREE.CompressedPixelFormat, width: number, height: number): T {
  const sizes = levels(width, height);
  t.image = { width, height };
  Object.assign(t, { isCompressedTexture: true, format, flipY: false, generateMipmaps: false, mipmaps: packed.map((data, k) => ({ data, width: sizes[k][0], height: sizes[k][1] })) });
  t.needsUpdate = true;
  return t;
}

/** How many rows of a picture are carried from one context to the other at a time. */
const STRIP = 128;
/** The same once nobody is waiting for the car on show: it takes the card, and the page with it, for a moment. */
export const squashed = async (...of: Parameters<typeof squash>): Promise<THREE.Texture> => {
  await myTurn(RANK.circuit);
  return squash(...of);
};

/**
 * Packs what the game's own card has just painted. That has to come by way of
 * the page, and whole it is the largest thing there while a circuit loads, so
 * it comes a strip at a time through one buffer. Null where nothing can be
 * packed, or when `over` says that nobody wants it any more.
 */
export async function squashShot(renderer: Pick<THREE.WebGLRenderer, 'readRenderTargetPixelsAsync'>, shot: THREE.WebGLRenderTarget, which: number, over: () => boolean): Promise<THREE.Texture | null> {
  warmSquash();
  const p = press;
  const { width, height } = shot;
  if (!p || width % 4 || height % 4 || !(p.proved ??= proved(p))) return null;
  const { gl } = p;
  const from = gl.createTexture();
  const lies = (): void => {
    gl.bindTexture(gl.TEXTURE_2D, from);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  };
  lies();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const strip = new Uint8Array(width * Math.min(STRIP, height) * 4);
  try {
    for (let y = 0; y < height; y += STRIP) {
      const tall = Math.min(STRIP, height - y);
      const part = strip.subarray(0, width * tall * 4);
      await renderer.readRenderTargetPixelsAsync(shot, 0, y, width, tall, part, undefined, which);
      if (over() || gl.isContextLost()) {
        gl.deleteTexture(from);
        return null;
      }
      // Something else may have been packed meanwhile.
      lies();
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, width, tall, gl.RGBA, gl.UNSIGNED_BYTE, part);
    }
  } finally {
    drained(strip);
  }
  const packed = pressed(p, from, width, height, false, true);
  if (!packed) {
    press = null;
    return null;
  }
  return worn(new THREE.Texture(), packed, p.kind.format, width, height);
}
