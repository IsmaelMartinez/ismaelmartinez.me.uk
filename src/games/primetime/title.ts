/**
 * The marquee on the start card and the picture on the result card: the
 * studio's own pixels, on small canvases inside the overlays, where the page
 * used to show an emoji.
 */
import { drawWord } from './font';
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
  drawWord(ctx, 'PRIME TIME', mid + 4, 37, {
    size: 2,
    face: ['#ffffff', '#fffbd0', '#ffe95c', '#ffc02c', '#f08a1c'],
    ink: INK,
    side: '#c8204c',
    depth: 4,
    edge: 2
  });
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
