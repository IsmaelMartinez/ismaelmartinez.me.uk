/**
 * Line Hold — a small sprite cache. Towers, marchers, trees and the keep are
 * drawn from paths once, at device resolution and with an ink outline round
 * the whole figure, and blitted after that, so their detail costs one
 * `drawImage` a frame. Sprites bake on first use and are dropped when the
 * device-pixel ratio changes.
 */
import { INK } from './view';

export interface SpriteBox {
  w: number;
  h: number;
  /** The point of the box that lands on the draw position. */
  ax: number;
  ay: number;
}

export type Paint = (g: CanvasRenderingContext2D) => void;

export interface SpriteStyle {
  /** Outline width in logical pixels; 0 for none. */
  outline?: number;
  /** Colour washed over the figure alone (a hit flash, a chill). */
  tint?: string;
}

export interface DrawOptions {
  flip?: boolean;
  rotate?: number;
  sx?: number;
  sy?: number;
  alpha?: number;
}

export interface SpriteSheet {
  reset(dpr: number): void;
  draw(
    ctx: CanvasRenderingContext2D,
    key: string,
    box: SpriteBox,
    paint: Paint,
    x: number,
    y: number,
    style?: SpriteStyle,
    options?: DrawOptions
  ): void;
}

export function createSpriteSheet(): SpriteSheet {
  let dpr = 1;
  const baked = new Map<string, HTMLCanvasElement | null>();

  function blank(box: SpriteBox): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(box.w * dpr);
    canvas.height = Math.ceil(box.h * dpr);
    const g = canvas.getContext('2d');
    return g ? [canvas, g] : null;
  }

  function bake(box: SpriteBox, paint: Paint, style: SpriteStyle): HTMLCanvasElement | null {
    const figure = blank(box);
    if (!figure) return null;
    const [art, g] = figure;
    g.save();
    g.scale(dpr, dpr);
    g.translate(box.ax, box.ay);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    paint(g);
    g.restore();
    if (style.tint) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = style.tint;
      g.fillRect(0, 0, art.width, art.height);
    }
    if (!style.outline) return art;
    const shade = blank(box);
    const whole = blank(box);
    if (!shade || !whole) return art;
    shade[1].drawImage(art, 0, 0);
    shade[1].globalCompositeOperation = 'source-in';
    shade[1].fillStyle = INK;
    shade[1].fillRect(0, 0, art.width, art.height);
    const r = style.outline * dpr;
    for (let n = 0; n < 12; n++) {
      const a = (n / 12) * Math.PI * 2;
      whole[1].drawImage(shade[0], Math.cos(a) * r, Math.sin(a) * r);
    }
    whole[1].drawImage(art, 0, 0);
    return whole[0];
  }

  return {
    reset(next) {
      dpr = next;
      baked.clear();
    },
    draw(ctx, key, box, paint, x, y, style = {}, options) {
      let sprite = baked.get(key);
      if (sprite === undefined) {
        sprite = bake(box, paint, style);
        baked.set(key, sprite);
      }
      // No offscreen context: paint live, as the engine's static layer does.
      if (!sprite) {
        ctx.save();
        ctx.translate(x, y);
        paint(ctx);
        ctx.restore();
        return;
      }
      if (!options) {
        ctx.drawImage(sprite, x - box.ax, y - box.ay, box.w, box.h);
        return;
      }
      ctx.save();
      if (options.alpha !== undefined) ctx.globalAlpha *= options.alpha;
      ctx.translate(x, y);
      if (options.rotate) ctx.rotate(options.rotate);
      ctx.scale((options.flip ? -1 : 1) * (options.sx ?? 1), options.sy ?? 1);
      ctx.drawImage(sprite, -box.ax, -box.ay, box.w, box.h);
      ctx.restore();
    }
  };
}
