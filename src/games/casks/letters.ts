/** The lettering on the island's signs: five pixels tall, with room over that for an accent. */
import type { Ctx } from './pixels';

const GLYPHS: Record<string, string> = {
  A: '.#. #.# ### #.# #.#', B: '##. #.# ##. #.# ##.', C: '.## #.. #.. #.. .##', D: '##. #.# #.# #.# ##.', E: '### #.. ##. #.. ###', F: '### #.. ##. #.. #..',
  G: '.## #.. #.# #.# .##', H: '#.# #.# ### #.# #.#', I: '# # # # #', J: '..# ..# ..# #.# .#.', K: '#.# #.# ##. #.# #.#', L: '#.. #.. #.. #.. ###',
  M: '#...# ##.## #.#.# #...# #...#', N: '#..# ##.# #.## #..# #..#', O: '.#. #.# #.# #.# .#.', P: '##. #.# ##. #.. #..', Q: '.#. #.# #.# .#. ..#', R: '##. #.# ##. #.# #.#',
  S: '.## #.. .#. ..# ##.', T: '### .#. .#. .#. .#.', U: '#.# #.# #.# #.# ###', V: '#.# #.# #.# #.# .#.', W: '#...# #...# #.#.# ##.## #...#', X: '#.# #.# .#. #.# #.#',
  Y: '#.# #.# .#. .#. .#.', Z: '### ..# .#. #.. ###',
  0: '### #.# #.# #.# ###', 1: '.#. ##. .#. .#. ###', 2: '##. ..# .#. #.. ###', 3: '##. ..# .#. ..# ##.', 4: '#.# #.# ### ..# ..#', 5: '### #.. ##. ..# ##.',
  6: '.## #.. ### #.# ###', 7: '### ..# ..# .#. .#.', 8: '### #.# ### #.# ###', 9: '### #.# ### ..# ##.',
  ' ': '.. .. .. .. ..', "'": '# # . . .', '!': '# # # . #', '¡': '# . # # #', '.': '. . . . #', '·': '. . # . .', '£': '.## #.. ##. #.. ###',
  '↑': '..#.. .###. #.#.# ..#.. ..#..', '↓': '..#.. ..#.. #.#.# .###. ..#..', '↔': '..... .#.#. ##### .#.#. .....', '♪': '.## .## .#. ##. ##.', 'º': '## ## .. ## ..', 'ª': '## ## .. ## ..'
};
/** An I with an accent on it is drawn whole, and no taller than it has to be, so that three lines of it fit on a cask. */
const WHOLE: Record<string, string> = { Í: '.# .. #. #. #. #.', Ì: '#. .. .# .# .# .#' };
const MARKS: Record<string, string> = { '\u0301': '..# .#.', '\u0300': '#.. .#.', '\u0308': '... #.#', '\u0303': '.## ##.' };

/** Whether a word can be written without a dot standing in for some of it. */
export const canWrite = (text: string): boolean => [...text.toUpperCase()].every(ch => ch in GLYPHS || (ch.normalize('NFD')[0] in GLYPHS && [...ch.normalize('NFD')].slice(1).every(m => m in MARKS)));

/** Writes a word with its middle at `x` and its feet on `y`, in whole pixels, each pixel of it as large as `size` says. */
export function letters(ctx: Ctx, text: string, x: number, y: number, color: string, size = 1): void {
  const m = ctx.getTransform();
  const set: { rows: string[]; mark: string[] | null }[] = [];
  for (const ch of text.toUpperCase()) {
    const [base, ...marks] = ch.normalize('NFD');
    const rows = (WHOLE[ch] ?? GLYPHS[ch] ?? GLYPHS[base] ?? GLYPHS['.']).split(' ');
    set.push({ rows, mark: marks.length && !(ch in WHOLE) && MARKS[marks[0]] ? MARKS[marks[0]].split(' ') : null });
  }
  const long = set.reduce((n, g) => n + g.rows[0].length + 1, -1) * size;
  let at = Math.round(m.a * x + m.c * y + m.e - long / 2);
  const foot = Math.round(m.b * x + m.d * y + m.f);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = color;
  const put = (rows: string[], top: number) => rows.forEach((row, j) => [...row].forEach((c, i) => c === '#' && ctx.fillRect(at + i * size, top + j * size, size, size)));
  for (const { rows, mark } of set) {
    put(rows, foot - rows.length * size);
    if (mark) put(mark, foot - 7 * size - 1);
    at += (rows[0].length + 1) * size;
  }
  ctx.restore();
}
