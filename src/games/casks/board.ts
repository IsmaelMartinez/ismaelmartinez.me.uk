/**
 * A sheet of letters, for whoever is made of whole pictures laid over one
 * another. Every material is a row of letters from its light to its dark, and
 * a shadow is so many steps along it: nothing is ever mixed, so its edge is hard.
 *
 * What is laid on it was drawn facing left, with the light in front of it and above.
 */
import { towards, type Paint, type Picture } from './figure';

export type Piece = readonly [left: number, top: number, rows: readonly string[]];
export interface Palette {
  paint: Readonly<Record<string, Paint>>;
  /** Each material from its light to its dark, a letter to a tone. */
  tones: readonly string[];
}
export interface Lay {
  dx?: number;
  dy?: number;
  /** Tones darker than it was drawn, for whatever is on the far side. */
  dark?: number;
  /** Tones that its shadow takes off what it lies on. */
  cast?: number;
  /** One with the piece before it, so that no line comes between them. */
  joined?: boolean;
  /** How far each row of it has swung. */
  swing?: (row: number) => number;
}

const INK: Paint = [34, 22, 46];

export function createBoard(face: 1 | -1, { paint, tones }: Palette, [GW, GH]: readonly [number, number]) {
  const [OX, OY] = [GW >> 1, GH - 6];
  const at: string[] = new Array(GW * GH).fill('');
  const part = new Uint8Array(GW * GH);
  let n = 0;
  const later = (c: string, by: number): string => {
    const all = tones.find(t => t.includes(c)) ?? c;
    return all[Math.min(all.length - 1, all.indexOf(c) + by)];
  };
  const last = (c: string) => later(c, 9);
  return {
    lay([left, top, rows]: Piece, { dx = 0, dy = 0, dark = 0, cast = 1, joined = false, swing = () => 0 }: Lay = {}): void {
      if (!joined) n++;
      const cells: [number, string][] = [];
      rows.forEach((row, j) => [...row].forEach((c, i) => {
        const [x, y] = [OX + left + dx + i + swing(j), OY + top + dy + j];
        if (c !== '.' && x > 0 && y > 0 && x < GW - 1 && y < GH - 1) cells.push([y * GW + x, dark ? later(c, dark) : c]);
      }));
      if (cast) {
        const seen = new Set<number>(cells.map(([i]) => i));
        const under = new Set<number>();
        for (const [i] of cells) for (const j of [i + 1 + GW, i + 2 + GW * 2]) if (!seen.has(j) && at[j]) under.add(j);
        for (const j of under) at[j] = later(at[j], cast);
      }
      for (const [i, c] of cells) {
        at[i] = c;
        part[i] = n;
      }
    },
    finish(): Picture {
      const canvas = document.createElement('canvas');
      canvas.width = GW;
      canvas.height = GH;
      const c = canvas.getContext('2d')!;
      const image = c.createImageData(GW, GH);
      const put = (i: number, p: Paint) => {
        const x = i % GW;
        // It is whoever faces right that is turned round.
        image.data.set([p[0], p[1], p[2], 255], (face < 0 ? i : i - x + GW - 1 - x) * 4);
      };
      for (let i = GW; i < GW * (GH - 1); i++) {
        if (at[i]) {
          const over = [i + 1, i - 1, i + GW, i - GW].some(j => at[j] && part[j] > part[i]);
          put(i, over ? towards(paint[last(at[i])], INK, 0.35) : paint[at[i]]);
          continue;
        }
        // A line in the darkest of what it goes round where the light is, and in ink where it is not.
        const lit = [i + GW, i + 1].find(j => at[j]);
        const low = [i - 1, i - GW].find(j => at[j]);
        if (low !== undefined) put(i, INK);
        else if (lit !== undefined) put(i, towards(paint[last(at[lit])], INK, 0.3));
      }
      c.putImageData(image, 0, 0);
      return { canvas, ox: face < 0 ? OX : GW - OX, oy: OY };
    }
  };
}
