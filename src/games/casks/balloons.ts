/**
 * How a line that is too long for one balloon is told in two. What goes in one
 * is only known once it has been measured, so that is asked and not worked out.
 */
const SENTENCES = /.+?(?:[.!?…][»”")’]*(?=\s|$)|$)\s*/g;
const CLAUSES = /.+?(?:[,;:.!?…][»”")’]*(?=\s|$)|$)\s*/g;

/** Brackets round all of it are round each half as well, and a sentence that is cut says that it goes on. */
function halves(text: string, parts: readonly string[], n: number): [string, string] {
  let now = parts.slice(0, n).join('').trim();
  let rest = parts.slice(n).join('').trim();
  if (!rest) return [now, ''];
  if (/[,;:]$/.test(now)) now = now.replace(/[,;:]$/, '…');
  if (text.startsWith('(') && now.lastIndexOf('(') > now.lastIndexOf(')')) {
    now += ')';
    rest = `(${rest}`;
  }
  return [now, rest];
}

/** As much of it as goes in, and what is left for the next one. */
export function portion(text: string, fits: (part: string) => boolean): [now: string, rest: string] {
  for (const at of [SENTENCES, CLAUSES]) {
    const parts = text.match(at) ?? [text];
    for (let n = parts.length; n > 0; n--) {
      const half = halves(text, parts, n);
      if (fits(half[0])) return half;
      // There is nothing smaller to be had: it goes in as it is.
      if (n === 1 && at === CLAUSES) return half;
    }
  }
  return [text, ''];
}
