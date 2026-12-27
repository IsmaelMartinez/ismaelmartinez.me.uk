/**
 * The thirteen national flags, as pixels.
 *
 * Each is painted once at 24 x 16 from bars and a small emblem, in ladder
 * colours like everything else on screen. `teams.ts` keeps the kits; this file
 * only knows how to draw a flag for a team's code.
 */
import { PALETTE, bake } from './sprites';

const FLAG_W = 24;
const FLAG_H = 16;

type Rect = (x: number, y: number, w: number, h: number, colour: string) => void;
/** `small` is any size under the full one, where an emblem has to be a blob. */
type Paint = (r: Rect, small: boolean) => void;

const { white, black, boardGold: gold } = PALETTE;
const red = PALETTE.boardRed;
const green = PALETTE.boardGreen;
const blue = PALETTE.boardBlue;

const thirdsAcross = (a: string, b: string, c: string): Paint => r => {
  r(0, 0, 8, 16, a);
  r(8, 0, 8, 16, b);
  r(16, 0, 8, 16, c);
};
const thirdsDown = (a: string, b: string, c: string): Paint => r => {
  r(0, 0, 24, 5, a);
  r(0, 5, 24, 6, b);
  r(0, 11, 24, 5, c);
};

/** A five-pointed star about 7 px across, from rows. */
const STAR = ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];

function star(r: Rect, small: boolean, y: number, colour: string): void {
  if (small) {
    r(11, y, 2, 7, colour);
    r(9, y + 2, 6, 3, colour);
    return;
  }
  STAR.forEach((row, i) => {
    for (let x = 0; x < 7; x++) if (row[x] === '#') r(9 + x, y + i, 1, 1, colour);
  });
}

const FLAGS: Record<string, Paint> = {
  ITA: thirdsAcross(green, white, red),
  BRA: r => {
    r(0, 0, 24, 16, green);
    for (let i = 0; i < 7; i++) {
      r(11 - (i * 10) / 6, 1 + i, 2 + (i * 20) / 6, 1, gold);
      r(11 - (i * 10) / 6, 14 - i, 2 + (i * 20) / 6, 1, gold);
    }
    r(9, 5, 6, 6, blue);
    r(10, 4, 4, 8, blue);
    r(8, 6, 8, 4, blue);
    r(9, 7, 6, 1, white);
    r(13, 8, 3, 1, white);
  },
  GER: thirdsDown(black, red, gold),
  ARG: (r, small) => {
    thirdsDown(PALETTE.glass, white, PALETTE.glass)(r, small);
    r(11, 6, 2, 4, gold);
    r(10, 7, 4, 2, gold);
  },
  HOL: thirdsDown(red, white, blue),
  ENG: r => {
    r(0, 0, 24, 16, white);
    r(10, 0, 4, 16, red);
    r(0, 6, 24, 4, red);
  },
  ESP: r => {
    r(0, 0, 24, 16, red);
    r(0, 4, 24, 8, gold);
    r(6, 6, 3, 4, red);
    r(6, 5, 3, 1, PALETTE.goldDark);
  },
  BEL: thirdsAcross(black, gold, red),
  YUG: (r, small) => {
    thirdsDown(blue, white, red)(r, small);
    star(r, small, 5, red);
  },
  URU: r => {
    r(0, 0, 24, 16, white);
    for (let i = 0; i < 4; i++) r(0, 2 + i * 4, 24, 2, blue);
    r(0, 0, 9, 9, white);
    r(3, 2, 3, 5, gold);
    r(2, 3, 5, 3, gold);
    r(4, 1, 1, 7, gold);
    r(1, 4, 7, 1, gold);
  },
  CMR: (r, small) => {
    thirdsAcross(green, red, gold)(r, small);
    star(r, small, 4, gold);
  },
  SCO: r => {
    r(0, 0, 24, 16, blue);
    for (let y = 0; y < 16; y++) {
      const x = (y * 21) / 15;
      r(x, y, 4, 1, white);
      r(20 - x, y, 4, 1, white);
    }
  },
  FRA: thirdsAcross(blue, white, red)
};

const baked = new Map<string, HTMLCanvasElement>();

/**
 * The flag of a side, by its three-letter code, painted at the size it will be
 * shown: shrinking the full one instead drops whole stripes.
 */
function flagOf(code: string, w = FLAG_W, h = FLAG_H): HTMLCanvasElement {
  const key = `${code}${w}x${h}`;
  let flag = baked.get(key);
  if (!flag) {
    const sx = w / FLAG_W;
    const sy = h / FLAG_H;
    flag = bake(w, h, ctx => {
      FLAGS[code]?.((x, y, rw, rh, colour) => {
        const x0 = Math.round(Math.round(x) * sx);
        const y0 = Math.round(Math.round(y) * sy);
        const x1 = Math.round((Math.round(x) + Math.round(rw)) * sx);
        const y1 = Math.round((Math.round(y) + Math.round(rh)) * sy);
        ctx.fillStyle = colour;
        ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
      }, w < FLAG_W);
    });
    baked.set(key, flag);
  }
  return flag;
}

/** A flag laid flat, at a whole-pixel size, inside a one-pixel dark edge. */
export function drawFlag(
  ctx: CanvasRenderingContext2D,
  code: string,
  x: number,
  y: number,
  w = FLAG_W,
  h = FLAG_H
): void {
  ctx.fillStyle = black;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.drawImage(flagOf(code, w, h), x, y);
}

/**
 * A flag flying from a pole at (x, y), the cloth moving down its length in
 * two-pixel columns. `clock` standing still is a flag on a calm day, which is
 * what a visitor who asked for reduced motion gets.
 */
export function flyFlag(
  ctx: CanvasRenderingContext2D,
  code: string,
  x: number,
  y: number,
  clock: number,
  pole: number
): void {
  ctx.fillStyle = PALETTE.concreteDeep;
  ctx.fillRect(x - 1, y - 1, 1, pole);
  const flag = flagOf(code);
  for (let col = 0; col < FLAG_W; col += 2) {
    const lift = Math.round(Math.sin(clock * 5 - col * 0.35 + x) * Math.min(2, col / 6));
    ctx.drawImage(flag, col, 0, 2, FLAG_H, x + col, y + lift, 2, FLAG_H);
  }
}
