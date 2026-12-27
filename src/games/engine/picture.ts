/**
 * Rendered figures on a sheet, for the cabinets whose pieces are modelled
 * ahead of time (`scripts/arcade/`). Nothing waits for a sheet: until it
 * arrives, and if it never does, `ready` is false and the caller draws
 * something plain instead, so the game plays on whatever happens.
 */

/** x, y, width and height on the sheet, then the corner's place from the figure's own spot, in sheet pixels. */
export type Cut = readonly [number, number, number, number, number, number];

export interface Sheet {
  readonly ready: boolean;
  /**
   * Draw one picture with its own spot at the context's origin. `tint` names
   * a flat colour laid over it, `k` of the way: the same picture struck by
   * lightning, or frozen.
   */
  draw(ctx: CanvasRenderingContext2D, cut: Cut, tint?: string, k?: number): void;
}

/** `scale` is the sheet's pixels to one of the game's units. */
export function createSheet(url: string, scale: number): Sheet {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  const tinted = new Map<string, HTMLCanvasElement>();
  const ready = () => img.complete && img.naturalWidth > 0;

  /** One picture under a tint, made the first time it is asked for. */
  function dyed(cut: Cut, tint: string, k: number): HTMLCanvasElement {
    const key = `${cut[0]},${cut[1]},${tint},${k}`;
    let c = tinted.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = cut[2];
      c.height = cut[3];
      const g = c.getContext('2d');
      if (g) {
        g.drawImage(img, cut[0], cut[1], cut[2], cut[3], 0, 0, cut[2], cut[3]);
        g.globalCompositeOperation = 'source-atop';
        g.globalAlpha = k;
        g.fillStyle = tint;
        g.fillRect(0, 0, cut[2], cut[3]);
      }
      tinted.set(key, c);
    }
    return c;
  }

  return {
    get ready() {
      return ready();
    },
    draw(ctx, cut, tint, k = 1) {
      if (!ready()) return;
      const [x, y, w, h, ox, oy] = cut;
      ctx.imageSmoothingQuality = 'high';
      if (tint) ctx.drawImage(dyed(cut, tint, k), ox / scale, oy / scale, w / scale, h / scale);
      else ctx.drawImage(img, x, y, w, h, ox / scale, oy / scale, w / scale, h / scale);
    }
  };
}
