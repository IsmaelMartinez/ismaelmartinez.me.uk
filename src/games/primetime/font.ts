/**
 * PRIME TIME's lettering: one bitmap alphabet, nine pixels tall with strokes
 * two pixels wide, for every word the canvas draws. The canvas draws into a
 * framebuffer whose pixels are the sprites' own (`game.ts`), and `fillText`
 * would be the one smooth thing in it.
 *
 * Big words are not the small ones with fat pixels: `lettering()` doubles the
 * bitmap through EPX, which rounds the corners at the framebuffer's own
 * resolution, then shades it in hard bands, extrudes it and inks it. Each
 * finished word is baked once and kept.
 *
 * Text is upper-cased first, so a string only needs capitals; the accents are
 * the ones Spanish and Catalan use, and `primetime-art.test.ts` checks that
 * every string the canvas can be handed in the three locales has its glyphs.
 */

/** Rows top to bottom, `#` lit; a glyph is as wide as its rows. */
const BASE: Record<string, string> = {
  A: '.#####. ####### ##...## ##...## ####### ####### ##...## ##...## ##...##',
  B: '######. ####### ##...## ##..##. ######. ##..### ##...## ####### ######.',
  C: '.#####. ####### ##...## ##..... ##..... ##..... ##...## ####### .#####.',
  D: '#####.. ######. ##..### ##...## ##...## ##...## ##..### ######. #####..',
  E: '####### ####### ##..... ##..... #####.. ##..... ##..... ####### #######',
  F: '####### ####### ##..... ##..... #####.. #####.. ##..... ##..... ##.....',
  G: '.#####. ####### ##...## ##..... ##.#### ##.#### ##...## ####### .#####.',
  H: '##...## ##...## ##...## ##...## ####### ####### ##...## ##...## ##...##',
  I: '#### #### .##. .##. .##. .##. .##. #### ####',
  J: '...#### ...#### ....##. ....##. ....##. ##..##. ##..##. ######. .####..',
  K: '##...## ##..### ##.###. #####.. ####... #####.. ##.###. ##..### ##...##',
  L: '##..... ##..... ##..... ##..... ##..... ##..... ##..... ####### #######',
  M: '##....## ###..### ######## ######## ##.##.## ##.##.## ##....## ##....## ##....##',
  N: '##...## ###..## ####.## ####### ##.#### ##..### ##...## ##...## ##...##',
  O: '.#####. ####### ##...## ##...## ##...## ##...## ##...## ####### .#####.',
  P: '######. ####### ##...## ##...## ####### ######. ##..... ##..... ##.....',
  Q: '.#####. ####### ##...## ##...## ##...## ##.#.## ##.#### ######. .###.##',
  R: '######. ####### ##...## ##...## ####### ######. ##.###. ##..### ##...##',
  S: '.#####. ####### ##...## ###.... .#####. ....### ##...## ####### .#####.',
  T: '######## ######## ...##... ...##... ...##... ...##... ...##... ...##... ...##...',
  U: '##...## ##...## ##...## ##...## ##...## ##...## ##...## ####### .#####.',
  V: '##...## ##...## ##...## ##...## ##...## ###.### .#####. ..###.. ...#...',
  W: '##....## ##....## ##....## ##.##.## ##.##.## ######## ######## ###..### ##....##',
  X: '##...## ##...## ###.### .#####. ..###.. .#####. ###.### ##...## ##...##',
  Y: '##....## ##....## ###..### .######. ..####.. ...##... ...##... ...##... ...##...',
  Z: '####### ####### ....### ...###. ..###.. .###... ###.... ####### #######',
  0: '.#####. ####### ##..### ##.#### ####### ####.## ###..## ####### .#####.',
  1: '..##. .###. ####. ..##. ..##. ..##. ..##. ##### #####',
  2: '.#####. ####### ##...## ....### ..####. .###... ###.... ####### #######',
  3: '.#####. ####### ##...## .....## ..####. .....## ##...## ####### .#####.',
  4: '....##. ...###. ..####. .##.##. ##..##. ####### ####### ....##. ....##.',
  5: '####### ####### ##..... ######. ####### .....## ##...## ####### .#####.',
  6: '.#####. ######. ##..... ######. ####### ##...## ##...## ####### .#####.',
  7: '####### ####### .....## ....### ...###. ..###.. ..##... ..##... ..##...',
  8: '.#####. ####### ##...## ##...## .#####. ##...## ##...## ####### .#####.',
  9: '.#####. ####### ##...## ##...## ####### .###### .....## .###### .#####.',
  ' ': '.... .... .... .... .... .... .... .... ....',
  '!': '## ## ## ## ## ## .. ## ##',
  '¡': '## ## .. ## ## ## ## ## ##',
  '?': '.#####. ####### ##...## ....### ..####. ..##... ....... ..##... ..##...',
  '¿': '...##.. ...##.. ....... ...##.. .####.. ###.... ##...## ####### .#####.',
  '.': '.. .. .. .. .. .. .. ## ##',
  ',': '... ... ... ... ... ... .## .## ##.',
  ':': '.. .. ## ## .. .. ## ## ..',
  '+': '...... ...... ..##.. ..##.. ###### ###### ..##.. ..##.. ......',
  '-': '..... ..... ..... ..... ##### ##### ..... ..... .....',
  "'": '## ## #. .. .. .. .. .. ..',
  '·': '.. .. .. .. ## ## .. .. ..',
  $: '...##.. .###### ####### ##.##.. .#####. ..##.## ####### ######. ..##...',
  '★': '....#.... ....#.... ...###... ######### .#######. ..#####.. ..#####.. .###.###. .#.....#.'
};

/** Marks drawn above the cap line, two rows, by their left column over a seven-pixel letter. */
const MARKS: Record<string, readonly [string, string]> = {
  acute: ['...##..', '..##...'],
  grave: ['..##...', '...##..'],
  diaeresis: ['##...##', '##...##'],
  tilde: ['.###.##', '##.###.']
};
const ACCENTED: Record<string, readonly [string, keyof typeof MARKS | 'cedilla']> = {
  Á: ['A', 'acute'], É: ['E', 'acute'], Í: ['I', 'acute'], Ó: ['O', 'acute'], Ú: ['U', 'acute'],
  À: ['A', 'grave'], È: ['E', 'grave'], Ò: ['O', 'grave'],
  Ï: ['I', 'diaeresis'], Ü: ['U', 'diaeresis'],
  Ñ: ['N', 'tilde'], Ç: ['C', 'cedilla']
};

/** Rows above the cap line for an accent, a letter's own nine, and two below for a cedilla. */
export const ABOVE = 3;
export const CAP = 9;
const BELOW = 2;
const LINE = ABOVE + CAP + BELOW;
const GAP = 1;

const glyphs = new Map<string, readonly string[]>();

function centred(mark: string, w: number): string {
  if (w >= mark.length) return mark.padStart(mark.length + Math.floor((w - mark.length) / 2), '.').padEnd(w, '.');
  const cut = Math.floor((mark.length - w) / 2);
  return mark.slice(cut, cut + w);
}

/** A character's fourteen rows, or null when the alphabet has no such letter. */
export function glyph(ch: string): readonly string[] | null {
  const hit = glyphs.get(ch);
  if (hit) return hit;
  const accent = ACCENTED[ch];
  const base = BASE[accent ? accent[0] : ch];
  if (!base) return null;
  const rows = base.split(' ');
  // The space is drawn as dots, so an empty row never means a missing one.
  const w = rows[0].length;
  const blank = '.'.repeat(w);
  const above = [blank, blank, blank];
  const below = [blank, blank];
  if (accent) {
    if (accent[1] === 'cedilla') {
      below[0] = centred('..##...', w);
      below[1] = centred('.##....', w);
    } else {
      // A dotted narrow letter keeps both its dots.
      const mark = accent[1] === 'diaeresis' && w < 6 ? ['#..#', '#..#'] : MARKS[accent[1]];
      above[0] = centred(mark[0], w);
      above[1] = centred(mark[1], w);
    }
  }
  const out = [...above, ...rows, ...below];
  glyphs.set(ch, out);
  return out;
}

/** The characters of a string the alphabet cannot draw. */
export function missingGlyphs(text: string): string[] {
  return [...new Set([...text.toUpperCase()].filter(c => !glyph(c)))];
}

/** How wide a string is at one pixel a pixel. */
export function textWidth(text: string): number {
  let w = 0;
  for (const c of text.toUpperCase()) w += (glyph(c)?.[0].length ?? 4) + GAP;
  return Math.max(0, w - GAP);
}

type Bits = Uint8Array;

/** The string as a bitmap, `LINE` rows tall. */
function rasterise(text: string): { bits: Bits; w: number; h: number } {
  const w = Math.max(1, textWidth(text));
  const bits = new Uint8Array(w * LINE);
  let at = 0;
  for (const c of text.toUpperCase()) {
    const g = glyph(c);
    if (g) g.forEach((row, y) => [...row].forEach((p, x) => p === '#' && (bits[y * w + at + x] = 1)));
    at += (g?.[0].length ?? 4) + GAP;
  }
  return { bits, w, h: LINE };
}

/** EPX: a bitmap at twice the size whose diagonals are cut instead of stepped. */
function doubled({ bits, w, h }: { bits: Bits; w: number; h: number }): { bits: Bits; w: number; h: number } {
  const out = new Uint8Array(w * h * 4);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : bits[y * w + x]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = at(x, y);
      const a = at(x, y - 1);
      const b = at(x + 1, y);
      const c = at(x - 1, y);
      const d = at(x, y + 1);
      const o = y * 2 * w * 2 + x * 2;
      out[o] = c === a && c !== d && a !== b ? a : p;
      out[o + 1] = a === b && a !== c && b !== d ? b : p;
      out[o + w * 2] = d === c && d !== b && c !== a ? c : p;
      out[o + w * 2 + 1] = b === d && b !== a && d !== c ? d : p;
    }
  return { bits: out, w: w * 2, h: h * 2 };
}

/** A string as bare bits at a doubling, for the set painter's signs and floor numbers. */
export function letterBits(text: string, size: 0 | 1 | 2 = 0): { bits: Bits; w: number; h: number; mid: number } {
  let raw = rasterise(text);
  for (let i = 0; i < size; i++) raw = doubled(raw);
  return { ...raw, mid: (ABOVE + CAP / 2) * 2 ** size };
}

export interface LetterStyle {
  /** Times the alphabet is doubled: 0 is the small face, 1 the banners', 2 the title's. */
  size?: 0 | 1 | 2;
  /** The face from top to bottom, in equal hard bands. */
  face: readonly string[];
  ink: string;
  /** The side of the letters, `depth` pixels down and to the right. */
  side?: string;
  depth?: number;
  /** How far the ink reaches past the letters. */
  edge?: number;
}

export interface Word {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  /** From the bitmap's top to the middle of the capitals, which is where `drawWord` centres. */
  mid: number;
}

const words = new Map<string, Word | null>();
/** Cash sums are endless; the oldest words go once this many are held. */
const KEEP = 160;

/** The finished word, baked on first use; null until a canvas context exists. */
export function lettering(text: string, style: LetterStyle): Word | null {
  const key = `${text}|${style.size ?? 0}|${style.face.join()}|${style.ink}|${style.side ?? ''}|${style.depth ?? 0}|${style.edge ?? 1}`;
  const hit = words.get(key);
  if (hit !== undefined) return hit;
  let raw = rasterise(text);
  const size = style.size ?? 0;
  for (let i = 0; i < size; i++) raw = doubled(raw);
  const k = 2 ** size;
  const edge = style.edge ?? 1;
  const depth = style.depth ?? 0;
  const w = raw.w + edge * 2 + depth;
  const h = raw.h + edge * 2 + depth;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const paint = (dx: number, dy: number, colour: (y: number) => string) => {
    for (let y = 0; y < raw.h; y++) {
      let from = -1;
      g.fillStyle = colour(y);
      for (let x = 0; x <= raw.w; x++) {
        const on = x < raw.w && raw.bits[y * raw.w + x] === 1;
        if (on && from < 0) from = x;
        if (!on && from >= 0) {
          g.fillRect(from + edge + dx, y + edge + dy, x - from, 1);
          from = -1;
        }
      }
    }
  };
  // Ink round the letters and round their sides, the sides, then the face.
  for (let d = 0; d <= depth; d++)
    for (let dy = -edge; dy <= edge; dy++)
      for (let dx = -edge; dx <= edge; dx++) if (Math.abs(dx) + Math.abs(dy) <= edge + (edge > 1 ? 1 : 0)) paint(dx + d, dy + d, () => style.ink);
  if (style.side) for (let d = depth; d > 0; d--) paint(d, d, () => style.side as string);
  const top = ABOVE * k;
  paint(0, 0, y => style.face[Math.min(style.face.length - 1, Math.max(0, Math.floor(((y - top) / (CAP * k)) * style.face.length)))]);
  const word = { canvas, w, h, mid: edge + (ABOVE + CAP / 2) * k };
  if (words.size >= KEEP) words.delete(words.keys().next().value as string);
  words.set(key, word);
  return word;
}

/** Draws a word centred on (x, y), on whole pixels. */
export function drawWord(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, style: LetterStyle): void {
  const word = lettering(text, style);
  if (word) ctx.drawImage(word.canvas, Math.round(x - word.w / 2), Math.round(y - word.mid));
}
