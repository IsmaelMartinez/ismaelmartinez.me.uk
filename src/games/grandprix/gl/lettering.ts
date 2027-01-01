/**
 * Words and marks as distances to their own edge. A sheet of paint keeps such a distance in its alpha instead of letters, and
 * the shader draws the edge wherever it falls between two texels: sharp from a hand's breadth off, and a calm grey when the
 * whole word is a few dots.
 */

/** A word in dots of its own: how far each is inside the edge, and where its capitals are. */
export interface Word {
  far: Float32Array;
  w: number;
  h: number;
  /** Size of the ink itself, without the margin round it. */
  wide: number;
  tall: number;
}

/** How a word is set. `mark` is drawn before it, in a square as high as the letters. */
export interface Face {
  font: string;
  /** Room between the letters, as a part of their height. */
  gap?: number;
  mark?: (c: CanvasRenderingContext2D, s: number) => void;
}

const SIZE = 84;
const MARGIN = 14;
/** Texels from the edge of a letter to where its distance stops counting, either way. */
export const REACH = 5;
/** Where the alpha of a letter stops, short of where that of a sticker with colours of its own goes on to. */
export const LETTER = 0.8;

/** How far each dot of a picture is from the edge of what is drawn on it, inside counting up. `cover` is 0 to 1. */
export function fieldOf(cover: ArrayLike<number>, w: number, h: number): Float32Array {
  const n = w * h;
  const [out, into] = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    const a = cover[i];
    out[i] = a >= 1 ? 0 : a <= 0 ? 1e12 : Math.max(0, 0.5 - a) ** 2;
    into[i] = a >= 1 ? 1e12 : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  const most = Math.max(w, h);
  const [f, z, v] = [new Float64Array(most), new Float64Array(most + 1), new Int32Array(most)];
  /** The squared distances along one row or column, after Felzenszwalb and Huttenlocher. */
  const along = (g: Float32Array, from: number, step: number, count: number): void => {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    f[0] = g[from];
    for (let q = 1; q < count; q++) {
      f[q] = g[from + q * step];
      let s = 0;
      do s = (f[q] - f[v[k]] + q * q - v[k] * v[k]) / (q - v[k]) / 2; while (s <= z[k] && --k > -1);
      v[++k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < count; q++) {
      while (z[k + 1] < q) k++;
      g[from + q * step] = f[v[k]] + (q - v[k]) ** 2;
    }
  };
  for (const g of [out, into]) {
    for (let x = 0; x < w; x++) along(g, x, w, h);
    for (let y = 0; y < h; y++) along(g, y * w, 1, w);
  }
  return out.map((o, i) => Math.sqrt(into[i]) - Math.sqrt(o));
}

/** A word's letters one by one, each with the accents it wears, where they are to be set apart. A script that joins them, or runs the other way, has to be left whole, or a name comes out backwards. */
export const bitsOf = (text: string, gap: number): string[] => (gap && !/(?![\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}])\p{L}/u.test(text) ? text.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [] : [text]);

const words = new Map<string, Word>();
/** The same word is on two cars and in several places: it is worked out once. */
export function wordOf(text: string, face: Face): Word {
  const key = `${face.font} ${face.gap ?? 0} ${face.mark ? 1 : 0} ${text}`;
  const known = words.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  const set = (): CanvasRenderingContext2D => {
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    c.font = face.font.replace('100px', `${SIZE}px`);
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#fff';
    c.strokeStyle = '#fff';
    return c;
  };
  const measure = set();
  const m = measure.measureText('H');
  const tall = Math.ceil(m.actualBoundingBoxAscent);
  const square = face.mark ? tall * 1.35 : 0;
  const gap = (face.gap ?? 0) * tall;
  // Letters set apart are set one by one; the rest keep the font's own way of sitting together.
  const bits = bitsOf(text, gap);
  const widths = bits.map(b => measure.measureText(b).width + gap);
  const wide = Math.ceil(square + widths.reduce((a, b) => a + b, 0) - gap);
  const [w, h] = [wide + MARGIN * 2, tall + MARGIN * 2];
  canvas.width = w;
  canvas.height = h;
  const c = set();
  if (face.mark) {
    c.save();
    c.translate(MARGIN, MARGIN);
    face.mark(c, tall);
    c.restore();
  }
  let x = MARGIN + square;
  bits.forEach((b, k) => {
    c.fillText(b, x, MARGIN + tall);
    x += widths[k];
  });
  const px = c.getImageData(0, 0, w, h).data;
  canvas.width = canvas.height = 0;
  const word = { far: fieldOf(Float32Array.from({ length: w * h }, (_, i) => px[i * 4 + 3] / 255), w, h), w, h, wide, tall };
  words.set(key, word);
  return word;
}

/** Lets go of all of them: together they are some megabytes, and nobody asks for one once a field is painted. */
export const forgetWords = (): void => words.clear();

/** The part of a sheet that something is laid on: where metres along and up it are, in dots, and which rows are its own. */
export interface Strip {
  u(along: number): number;
  v(up: number): number;
  /** Dots to a metre along and up it, counting to the right and down. */
  ku: number;
  kv: number;
  rows: [number, number];
}

/** `h` is how high the capitals are and `most` how long the word may be, in metres; `turn` is to the left. */
export interface Laid {
  x: number;
  y: number;
  h: number;
  most?: number;
  turn?: number;
  /** `plate`: the word cut out of a board, which takes the ink; `hollow`: only its outline; `rule`: a line under it. */
  as?: 'plate' | 'hollow' | 'rule';
}

/** How far inside a board with round corners a place is, from its middle. */
const inBoard = (x: number, y: number, w: number, h: number, r: number): number => {
  const [dx, dy] = [Math.abs(x) - w + r, Math.abs(y) - h + r];
  return r - Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - Math.min(Math.max(dx, dy), 0);
};

/** Goes over every dot of a board turned on a strip: `at` gets its place from the board's middle, in metres. */
function over(size: number, on: Strip, { x, y, turn = 0 }: Pick<Laid, 'x' | 'y' | 'turn'>, w: number, h: number, at: (i: number, a: number, b: number) => void): void {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [u0, v0] = [on.u(x), on.v(y)];
  const du = (Math.abs(cos) * w + Math.abs(sin) * h) * on.ku;
  const dv = (Math.abs(sin) * w + Math.abs(cos) * h) * on.kv;
  const [x0, x1] = [Math.max(0, Math.floor(u0 - du)), Math.min(size - 1, Math.ceil(u0 + du))];
  const [y0, y1] = [Math.max(on.rows[0], Math.floor(v0 - dv)), Math.min(on.rows[1] - 1, Math.ceil(v0 + dv))];
  for (let v = y0; v <= y1; v++) for (let u = x0; u <= x1; u++) {
    const a = (u + 0.5 - u0) / on.ku;
    const b = -(v + 0.5 - v0) / on.kv;
    at(v * size + u, a * cos + b * sin, b * cos - a * sin);
  }
}

/** Lays a word into the alpha of a sheet. */
export function lay(alpha: Uint8Array, size: number, on: Strip, word: Word, how: Laid): void {
  const k = how.h / word.tall;
  const narrow = Math.min(1, (how.most ?? Infinity) / (word.wide * k));
  const [w, h] = [(word.wide * k * narrow) / 2, how.h / 2];
  const pad = how.h * 0.32;
  const room = (REACH + 1) / Math.min(on.ku, on.kv);
  const line = how.h * 0.1;
  const dots = (on.ku + on.kv) / 2;
  const { far } = word;
  const [sw, sh] = [w + pad * 1.4, h + pad];
  over(size, on, how, sw + room, sh + room, (i, a, b) => {
    const x = Math.min(word.w - 1.001, Math.max(0, a / k / narrow + word.w / 2 - 0.5));
    const y = Math.min(word.h - 1.001, Math.max(0, word.h / 2 - 0.5 - b / k));
    const [cx, cy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - cx, y - cy];
    const j = cy * word.w + cx;
    let d = ((far[j] * (1 - fx) + far[j + 1] * fx) * (1 - fy) + (far[j + word.w] * (1 - fx) + far[j + word.w + 1] * fx) * fy) * k;
    if (how.as === 'plate') d = Math.min(inBoard(a, b, sw, sh, how.h * 0.18), -d);
    else if (how.as === 'hollow') d = line * 0.5 - Math.abs(d - line * 0.5);
    else if (how.as === 'rule') d = Math.max(d, inBoard(a, b + h + pad * 0.75, w, line * 0.7, line * 0.2));
    const v = Math.round(255 * Math.min(LETTER, Math.max(0, 0.5 + (d * dots) / (REACH * 2))));
    if (v > alpha[i]) alpha[i] = v;
  });
}

/** Makes room for a sticker: inside it the sheet's own colours show, with a line of ink round them. */
export function stick(alpha: Uint8Array, size: number, on: Strip, at: Pick<Laid, 'x' | 'y' | 'turn'>, w: number, h: number): void {
  const dots = (on.ku + on.kv) / 2;
  const line = 1.2 / dots;
  over(size, on, at, w / 2 + line * 2, h / 2 + line * 2, (i, a, b) => {
    const v = Math.round(255 * Math.min(1, Math.max(0, 0.5 + inBoard(a, b, w / 2 + line, h / 2 + line, line) * dots * 0.32)));
    if (v > alpha[i]) alpha[i] = v;
  });
}
