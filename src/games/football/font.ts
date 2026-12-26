/**
 * CALCIO '90's 5x7 bitmap font.
 *
 * Every word the cabinet puts on screen is drawn from this table with
 * `fillRect` runs, never with `ctx.fillText` — a system font would be the one
 * anti-aliased thing in an otherwise nearest-neighbour framebuffer, and it
 * would resample differently at every integer blit scale.
 *
 * Glyphs are authored as seven five-character rows (`#` on, `.` off) and
 * compiled to row bitmasks once at module load. The font is uppercase only:
 * `drawText` upper-cases its input, which is also how the accented vowels the
 * Spanish and Catalan strings carry (`É`, `À`, `Ï`, …) find a glyph. Those are
 * composed from a six-row "short" vowel with a two-row accent standing above
 * the cell, and the empty top row between them: squeezed inside the cell the
 * accent ran into its letter and could not be read. So a line needs two clear
 * pixels (times the scale) over it.
 *
 * DOM-free: the module exports pure data plus draw helpers that take a
 * context, so `tests/games/football-render.test.ts` can assert glyph coverage
 * in the node environment.
 */

export const GLYPH_W = 5;
export const GLYPH_H = 7;
/** Gap between glyphs, in unscaled font pixels. */
const TRACKING = 1;
/** Drawn in place of any character with no glyph. */
export const FALLBACK = '?';

const EMPTY_ROW = '.....';

/** Full-height glyphs, seven rows each. */
const RAW: Record<string, string> = {
  ' ': [EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, EMPTY_ROW].join('|'),
  A: '.###.|#...#|#...#|#####|#...#|#...#|#...#',
  B: '####.|#...#|#...#|####.|#...#|#...#|####.',
  C: '.###.|#...#|#....|#....|#....|#...#|.###.',
  D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
  E: '#####|#....|#....|####.|#....|#....|#####',
  F: '#####|#....|#....|####.|#....|#....|#....',
  G: '.###.|#...#|#....|#.###|#...#|#...#|.###.',
  H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
  I: '.###.|..#..|..#..|..#..|..#..|..#..|.###.',
  J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..',
  K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#',
  L: '#....|#....|#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#',
  N: '#...#|##..#|#.#.#|#.#.#|#..##|#...#|#...#',
  O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
  P: '####.|#...#|#...#|####.|#....|#....|#....',
  Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#',
  R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
  S: '.####|#....|#....|.###.|....#|....#|####.',
  T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
  U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.',
  V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
  W: '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#',
  X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..',
  Z: '#####|....#|...#.|..#..|.#...|#....|#####',
  '0': '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
  '1': '..#..|.##..|..#..|..#..|..#..|..#..|.###.',
  '2': '.###.|#...#|....#|...#.|..#..|.#...|#####',
  '3': '#####|...#.|..##.|....#|....#|#...#|.###.',
  '4': '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.',
  '5': '#####|#....|####.|....#|....#|#...#|.###.',
  '6': '..##.|.#...|#....|####.|#...#|#...#|.###.',
  '7': '#####|....#|...#.|..#..|.#...|.#...|.#...',
  '8': '.###.|#...#|#...#|.###.|#...#|#...#|.###.',
  '9': '.###.|#...#|#...#|.####|....#|...#.|.##..',
  '!': '..#..|..#..|..#..|..#..|..#..|.....|..#..',
  '"': '.#.#.|.#.#.|.....|.....|.....|.....|.....',
  "'": '..#..|..#..|.....|.....|.....|.....|.....',
  '(': '...#.|..#..|.#...|.#...|.#...|..#..|...#.',
  ')': '.#...|..#..|...#.|...#.|...#.|..#..|.#...',
  '+': '.....|..#..|..#..|#####|..#..|..#..|.....',
  ',': '.....|.....|.....|.....|..#..|..#..|.#...',
  '-': '.....|.....|.....|.###.|.....|.....|.....',
  '.': '.....|.....|.....|.....|.....|.....|..#..',
  '/': '....#|....#|...#.|..#..|.#...|#....|#....',
  ':': '.....|..#..|..#..|.....|..#..|..#..|.....',
  ';': '.....|..#..|..#..|.....|..#..|..#..|.#...',
  '=': '.....|.....|#####|.....|#####|.....|.....',
  '?': '.###.|#...#|....#|...#.|..#..|.....|..#..',
  '%': '#...#|...#.|..#..|..#..|.#...|#...#|.....',
  '·': '.....|.....|.....|..#..|.....|.....|.....',
  '¡': '..#..|.....|..#..|..#..|..#..|..#..|..#..',
  '¿': '..#..|.....|..#..|.#...|#....|#...#|.###.'
};

/** Six-row bodies used under an accent, so the accented cell stays 5x7. */
const SHORT: Record<string, string> = {
  A: '.###.|#...#|#...#|#####|#...#|#...#',
  E: '#####|#....|####.|#....|#....|#####',
  I: '.###.|..#..|..#..|..#..|..#..|.###.',
  O: '.###.|#...#|#...#|#...#|#...#|.###.',
  U: '#...#|#...#|#...#|#...#|#...#|.###.',
  N: '#...#|##..#|#.#.#|#..##|#...#|#...#'
};

const ACUTE = '...#.|..#..';
const GRAVE = '.#...|..#..';
const DIAERESIS = '.....|.#.#.';
const TILDE = '.##.#|#.##.';

/** How far an accent stands above the cell. */
export const MARK_H = 2;

const ACCENTS: Record<string, readonly [body: string, mark: string]> = {
  À: [SHORT.A, GRAVE],
  Á: [SHORT.A, ACUTE],
  È: [SHORT.E, GRAVE],
  É: [SHORT.E, ACUTE],
  Ì: [SHORT.I, GRAVE],
  Í: [SHORT.I, ACUTE],
  Ï: [SHORT.I, DIAERESIS],
  Ò: [SHORT.O, GRAVE],
  Ó: [SHORT.O, ACUTE],
  Ù: [SHORT.U, GRAVE],
  Ú: [SHORT.U, ACUTE],
  Ü: [SHORT.U, DIAERESIS],
  Ñ: [SHORT.N, TILDE]
};

/** Accented capitals: a clear row on top, short body below. */
const ACCENTED: Record<string, string> = {
  ...Object.fromEntries(Object.entries(ACCENTS).map(([ch, [body]]) => [ch, `${EMPTY_ROW}|${body}`])),
  // Ç hangs its cedilla off the bottom row instead of taking an accent row.
  Ç: '.###.|#...#|#....|#....|#...#|.###.|..#..'
};

function compile(rows: string): number[] {
  return rows.split('|').map(row => {
    let mask = 0;
    for (let col = 0; col < GLYPH_W; col++) {
      if (row[col] === '#') mask |= 1 << (GLYPH_W - 1 - col);
    }
    return mask;
  });
}

/** Every glyph, as seven row bitmasks (bit 4 is the leftmost pixel). */
export const GLYPHS: Readonly<Record<string, readonly number[]>> = Object.freeze(
  Object.fromEntries(
    Object.entries({ ...RAW, ...ACCENTED }).map(([ch, rows]) => [ch, compile(rows)])
  )
);

/** The authored source rows, so a test can assert every cell is 7x5. */
export const GLYPH_SOURCE: Readonly<Record<string, string>> = Object.freeze({
  ...RAW,
  ...ACCENTED
});

/** Upper-case and normalise a string the way `drawText` will render it. */
export function normaliseText(text: string): string {
  return text.toUpperCase();
}

/** True when the font can draw `ch` (after the same upper-casing drawText does). */
export function hasGlyph(ch: string): boolean {
  return normaliseText(ch) in GLYPHS;
}

const MARKS: Readonly<Record<string, readonly number[]>> = Object.fromEntries(
  Object.entries(ACCENTS).map(([ch, [, mark]]) => [ch, compile(mark)])
);

/** One row of a character, counting from its accent at `-MARK_H`. */
function rowOf(ch: string, row: number): number {
  return (row < 0 ? MARKS[ch]?.[row + MARK_H] : glyphFor(ch)[row]) ?? 0;
}

function glyphFor(ch: string): readonly number[] {
  return GLYPHS[ch] ?? GLYPHS[FALLBACK];
}

/** Pixel width of `text` at `scale`, including inter-glyph tracking. */
export function textWidth(text: string, scale = 1): number {
  const n = normaliseText(text).length;
  if (n === 0) return 0;
  return (n * (GLYPH_W + TRACKING) - TRACKING) * scale;
}

export interface TextOptions {
  /** Integer pixel size of one font pixel. */
  scale?: number;
  color: string;
  /** Drop shadow drawn behind the glyphs, offset in framebuffer pixels. */
  shadow?: { color: string; dx: number; dy: number };
  /** 1 px halo around the glyphs, drawn in framebuffer pixels. */
  outline?: string;
}

/** Runs of lit pixels: x, y and width, in framebuffer pixels from the glyph's corner. */
const enlarged = new Map<string, ReadonlyArray<readonly [number, number, number]>>();

/**
 * A glyph blown up by `scale`, its diagonals cut on the slant: where two lit
 * squares touch only at a corner, the notch on each side of them is filled in.
 * Plain squares make a staircase of every K and R.
 */
function enlarge(ch: string, scale: number): ReadonlyArray<readonly [number, number, number]> {
  const key = `${scale}${ch}`;
  let runs = enlarged.get(key);
  if (runs) return runs;
  const on = (col: number, row: number) =>
    col >= 0 && col < GLYPH_W && (rowOf(ch, row) & (1 << (GLYPH_W - 1 - col))) !== 0;
  const lit = (x: number, y: number): boolean => {
    const col = Math.floor(x / scale);
    const row = Math.floor(y / scale);
    if (on(col, row)) return true;
    const px = x - col * scale;
    const py = y - row * scale;
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) {
        if (!on(col + dx, row) || !on(col, row + dy) || on(col + dx, row + dy)) continue;
        const across = dx < 0 ? px : scale - 1 - px;
        const down = dy < 0 ? py : scale - 1 - py;
        if (across + down < scale - 1) return true;
      }
    }
    return false;
  };
  const found: Array<readonly [number, number, number]> = [];
  for (let y = -MARK_H * scale; y < GLYPH_H * scale; y++) {
    let start = -1;
    for (let x = 0; x <= GLYPH_W * scale; x++) {
      const here = x < GLYPH_W * scale && lit(x, y);
      if (here && start < 0) start = x;
      else if (!here && start >= 0) {
        found.push([start, y, x - start]);
        start = -1;
      }
    }
  }
  runs = found;
  enlarged.set(key, runs);
  return runs;
}

/** Draw one pass of the glyph runs; the shadow and outline reuse it. */
function drawPass(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  scale: number,
  color: string
): void {
  ctx.fillStyle = color;
  const advance = (GLYPH_W + TRACKING) * scale;
  let penX = x;
  for (const ch of text) {
    if (scale > 1) {
      for (const [dx, dy, w] of enlarge(ch, scale)) ctx.fillRect(penX + dx, y + dy, w, 1);
      penX += advance;
      continue;
    }
    for (let row = -MARK_H; row < GLYPH_H; row++) {
      const bits = rowOf(ch, row);
      if (!bits) continue;
      // Batch consecutive lit pixels into one fillRect.
      let runStart = -1;
      for (let col = 0; col <= GLYPH_W; col++) {
        const on = col < GLYPH_W && (bits & (1 << (GLYPH_W - 1 - col))) !== 0;
        if (on && runStart < 0) runStart = col;
        else if (!on && runStart >= 0) {
          ctx.fillRect(penX + runStart, y + row, col - runStart, 1);
          runStart = -1;
        }
      }
    }
    penX += advance;
  }
}

const OUTLINE_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1]
];

/**
 * Draw `text` with its top-left at (x, y). Shadow first, then the 1 px
 * outline, then the glyphs — the order the banner and the score both need.
 */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: TextOptions
): void {
  const scale = opts.scale ?? 1;
  const upper = normaliseText(text);
  if (opts.shadow) {
    drawPass(ctx, upper, x + opts.shadow.dx, y + opts.shadow.dy, scale, opts.shadow.color);
  }
  if (opts.outline) {
    for (const [dx, dy] of OUTLINE_OFFSETS) {
      drawPass(ctx, upper, x + dx, y + dy, scale, opts.outline);
    }
  }
  drawPass(ctx, upper, x, y, scale, opts.color);
}

/** Draw `text` centred on `cx`, snapped to a whole framebuffer pixel. */
export function drawTextCentred(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  opts: TextOptions
): void {
  const w = textWidth(text, opts.scale ?? 1);
  drawText(ctx, text, Math.round(cx - w / 2), Math.round(y), opts);
}

/** Draw `text` with its right edge at `rx`. */
export function drawTextRight(
  ctx: CanvasRenderingContext2D,
  text: string,
  rx: number,
  y: number,
  opts: TextOptions
): void {
  const w = textWidth(text, opts.scale ?? 1);
  drawText(ctx, text, Math.round(rx - w), Math.round(y), opts);
}
