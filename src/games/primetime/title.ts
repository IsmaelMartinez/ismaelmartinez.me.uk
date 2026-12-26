/**
 * The marquee on the start card and the picture on the result card: the
 * studio's own pixels, on small canvases inside the overlays, where the page
 * used to show an emoji.
 */
import { pixelDisc } from './pixels';
import { muzzleFlash } from './render';
import { INK } from './scene';
import { ITEM_SPRITES, MUZZLE, PLAYER, PLAYER_DOWN, STRIDE, drawSprite, facing, gruntSprite, sprite, type SpriteDef } from './sprites';

type Ctx = CanvasRenderingContext2D;

export const TITLE = { w: 460, h: 88 };
export const RESULT = { w: 230, h: 48 };

/** Sizes a card's canvas and hands back its context. */
export function cardCanvas(canvas: Element | null, size: { w: number; h: number }): Ctx | null {
  if (!(canvas instanceof HTMLCanvasElement)) return null;
  canvas.width = size.w;
  canvas.height = size.h;
  return canvas.getContext('2d');
}

const stand = (ctx: Ctx, name: string, def: SpriteDef, x: number, feet: number, flip = false) => {
  ctx.fillStyle = '#0a0420';
  pixelDisc(ctx, x + 2, feet, 13, 4);
  drawSprite(ctx, sprite(name, def), x, feet, flip);
};

/**
 * The six letters of the show's name, cut from sheet metal: straight edges and
 * clipped corners, no curves. Each is its outline and then any holes, on a
 * grid 38 high.
 */
type Outline = readonly (readonly [number, number])[];
const HOLE: Outline = [[10, 9], [17, 9], [19, 11], [19, 14], [17, 16], [10, 16]];
const CUT: Record<string, { w: number; shape: readonly Outline[] }> = {
  P: { w: 28, shape: [[[0, 0], [22, 0], [28, 6], [28, 19], [22, 25], [10, 25], [10, 38], [0, 38]], HOLE] },
  R: { w: 29, shape: [[[0, 0], [22, 0], [28, 6], [28, 18], [23, 23], [29, 38], [18, 38], [13, 25], [10, 25], [10, 38], [0, 38]], HOLE] },
  I: { w: 10, shape: [[[0, 0], [10, 0], [10, 38], [0, 38]]] },
  M: { w: 37, shape: [[[0, 0], [10, 0], [18.5, 15], [27, 0], [37, 0], [37, 38], [27, 38], [27, 18], [18.5, 32], [10, 18], [10, 38], [0, 38]]] },
  E: { w: 25, shape: [[[0, 0], [25, 0], [22, 10], [10, 10], [10, 14.5], [21, 14.5], [18.5, 23.5], [10, 23.5], [10, 28], [25, 28], [22, 38], [0, 38]]] },
  T: { w: 29, shape: [[[0, 0], [29, 0], [26, 10], [19.5, 10], [19.5, 38], [9.5, 38], [9.5, 10], [0, 10]]] }
};
const LOGO = { w: 312, h: 50, scale: 1.1 };

let logo: HTMLCanvasElement | null = null;
/**
 * The name, baked once. Every edge is a flat facet that climbs to a ridge
 * down the middle of the stroke, and takes the one tone its direction gives
 * it, which is what makes it read as chiselled rather than blown up.
 */
function carved(): HTMLCanvasElement | null {
  if (logo) return logo;
  const canvas = document.createElement('canvas');
  canvas.width = LOGO.w;
  canvas.height = LOGO.h;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const { w, h, scale } = LOGO;
  const face: string[] = new Array(w * h).fill('');
  let left = 2;
  for (const ch of 'PRIME TIME') {
    const letter = CUT[ch];
    if (!letter) {
      left += 13 * scale;
      continue;
    }
    const edges = letter.shape.flatMap(o => o.map((a, i) => [...a, ...o[(i + 1) % o.length]] as const));
    for (let y = 0; y < 38 * scale; y++)
      for (let x = Math.floor(left); x < left + letter.w * scale; x++) {
        const u = (x + 0.5 - left) / scale;
        const v = (y + 0.5) / scale;
        let inside = false;
        let near = Infinity;
        let tone = '';
        for (const [x0, y0, x1, y1] of edges) {
          if (y0 > v !== y1 > v && u < x0 + ((v - y0) / (y1 - y0)) * (x1 - x0)) inside = !inside;
          const [ex, ey] = [x1 - x0, y1 - y0];
          const k = Math.max(0, Math.min(1, ((u - x0) * ex + (v - y0) * ey) / (ex * ex + ey * ey)));
          const [dx, dy] = [x0 + ex * k - u, y0 + ey * k - v];
          const d = Math.hypot(dx, dy);
          if (d >= near) continue;
          near = d;
          // Which way this facet falls, against a lamp above and to the left.
          const lit = (-dx * 0.55 - dy * 0.83) / (d || 1);
          tone = lit > 0.7 ? '#fffbd0' : lit > 0.2 ? '#ffe04c' : lit > -0.6 ? '#f59a1c' : '#c2580f';
        }
        if (inside) face[(y + 2) * w + x] = tone;
      }
    left += (letter.w + 4) * scale;
  }
  const lay = (dx: number, dy: number, colour?: string) => {
    for (let i = 0; i < face.length; i++) {
      if (!face[i]) continue;
      g.fillStyle = colour ?? face[i];
      g.fillRect((i % w) + dx, Math.floor(i / w) + dy, 1, 1);
    }
  };
  for (let d = 0; d <= 4; d++) for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) lay(dx + d, dy + d, INK);
  for (let d = 4; d > 0; d--) lay(d, d, d === 1 ? '#8c1038' : '#c8204c');
  lay(0, 0);
  return (logo = canvas);
}

/** The show's name in lights, with the contestant holding one side of it and the crowd coming in at the other. */
export function drawTitle(ctx: Ctx, clock: number): void {
  const { w, h } = TITLE;
  const mid = w / 2;
  const feet = h - 9;
  ctx.fillStyle = '#1c1048';
  ctx.fillRect(0, 0, w, h);
  // Rays opening behind the name, a stage edge under it.
  for (let i = -9; i < 9; i++) {
    ctx.fillStyle = i % 2 ? '#2c1a6c' : '#3a2288';
    for (let y = 0; y < feet - 6; y++) {
      const far = (feet - y + 24) / 14;
      ctx.fillRect(Math.round(mid + i * 14 * far), y, Math.ceil(7 * far), 1);
    }
  }
  ctx.fillStyle = INK;
  ctx.fillRect(0, feet - 7, w, 1);
  ctx.fillStyle = '#f4508f';
  ctx.fillRect(0, feet - 6, w, h);
  ctx.fillStyle = '#ff9cc4';
  ctx.fillRect(0, feet - 6, w, 1);
  ctx.fillStyle = '#a81c5c';
  ctx.fillRect(0, h - 4, w, 4);
  const step = Math.floor(clock * 7);
  for (let i = 0; i * 12 < w; i++) {
    const on = (i + step) % 3 === 0;
    ctx.fillStyle = INK;
    ctx.fillRect(i * 12 + 3, h - 5, 5, 5);
    ctx.fillStyle = on ? '#fff6b8' : '#a86a14';
    ctx.fillRect(i * 12 + 4, h - 4, 3, 3);
  }
  const name = carved();
  if (name) ctx.drawImage(name, Math.round(mid + 4 - LOGO.w / 2), 14);
  // One glint running along the letters.
  const glint = (clock * 0.45) % 1;
  if (glint < 0.5) {
    const x = Math.round(mid - 140 + glint * 560);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 6, 21, 13, 1);
    ctx.fillRect(x, 15, 1, 13);
    ctx.fillRect(x - 2, 20, 5, 3);
    ctx.fillRect(x - 1, 19, 3, 5);
  }
  const run = Math.floor(clock * 9);
  const fire = clock > 0 && Math.floor(clock * 8) % 2 === 0;
  const px = 32;
  stand(ctx, 'player-e-0', PLAYER.e[0], px, feet);
  if (fire) muzzleFlash(ctx, px + MUZZLE.e[0], feet + MUZZLE.e[1], { x: 1, y: 0 }, clock);
  const { heading, flip } = facing(4);
  [w - 46, w - 19].forEach((x, i) => {
    const frame = (run + i) % STRIDE;
    stand(ctx, `grunt-${i}-${heading}-${frame}`, gruntSprite(i, heading, frame), x, feet - (i % 2) * 3, flip);
  });
}

/** The end of a run: the contestant with his winnings, or flat on the floor. */
export function drawResult(ctx: Ctx, won: boolean): void {
  const { w, h } = RESULT;
  ctx.clearRect(0, 0, w, h);
  const mid = w / 2;
  if (won) {
    stand(ctx, 'item-car', ITEM_SPRITES.car, mid - 56, h - 16);
    stand(ctx, 'player-s-0', PLAYER.s[0], mid, h - 5);
    stand(ctx, 'item-toaster', ITEM_SPRITES.toaster, mid + 40, h - 16);
    stand(ctx, 'item-cash', ITEM_SPRITES.cash, mid + 74, h - 16);
    return;
  }
  ctx.fillStyle = '#8a0c24';
  pixelDisc(ctx, mid, h - 12, 36, 9);
  ctx.fillStyle = '#c8142c';
  pixelDisc(ctx, mid - 2, h - 13, 32, 7);
  drawSprite(ctx, sprite('player-down', PLAYER_DOWN), mid, h - 18);
}
