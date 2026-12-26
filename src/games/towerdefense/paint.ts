/**
 * Line Hold's shared brushes: colour ramps, light pools and the one light.
 *
 * The field is lit by the moon standing over its right-hand corner. So a right
 * flank is lit, a left one is dark, and every shadow falls down and to the
 * left; anything that burns adds its own pool on top. Every painter in this
 * folder keeps to that.
 */
export type Ctx = CanvasRenderingContext2D;

export const TAU = Math.PI * 2;
/** The outline every figure and building wears: night blue, never black. */
export const INK = '#0b1120';

const channels = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** `a` moved towards `b` by `t`, both `#rrggbb`. */
export function mix(a: string, b: string, t: number): string {
  const x = channels(a);
  const y = channels(b);
  const v = x.map((c, i) => Math.round(c + (y[i] - c) * t));
  return `#${v.map(c => c.toString(16).padStart(2, '0')).join('')}`;
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = channels(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function oval(c: Ctx, x: number, y: number, rx: number, ry: number, turn = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, TAU);
  c.fill();
}

export function poly(c: Ctx, points: ReadonlyArray<readonly [number, number]>) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

const pools = new Map<string, HTMLCanvasElement>();

/**
 * A pool of light, added to what is under it. The falloff is baked once per
 * colour, so a field full of lamps costs a blit each and no blur.
 */
export function light(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, alpha: number) {
  if (alpha <= 0) return;
  let pool = pools.get(color);
  if (!pool) {
    pool = document.createElement('canvas');
    pool.width = pool.height = 128;
    const p = pool.getContext('2d');
    if (p) {
      const g = p.createRadialGradient(64, 64, 0, 64, 64, 64);
      // Squared falloff in steps: a straight one reads as a disc.
      for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, rgba(color, (1 - i / 8) ** 2));
      p.fillStyle = g;
      p.fillRect(0, 0, 128, 128);
    }
    pools.set(color, pool);
  }
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = Math.min(1, alpha);
  c.drawImage(pool, x - rx, y - ry, rx * 2, ry * 2);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
}

/** A baked picture with a ground point, redrawn only when the screen's scale changes. */
export interface Sprite {
  draw(c: Ctx, x: number, y: number, sway?: number): void;
}

/** The backing scale sprites are baked at; `game.ts` sets it with the canvas. */
let scale = 2;
let generation = 0;
export function setSpriteScale(dpr: number) {
  scale = dpr;
  generation++;
}

/**
 * Bakes `paint` into a `w` by `h` picture whose ground point is (`ox`, `oy`).
 * `sway` leans it from the ground up, in pixels at its top.
 */
export function sprite(w: number, h: number, ox: number, oy: number, paint: (c: Ctx) => void): Sprite {
  let image: HTMLCanvasElement | null = null;
  let baked = -1;
  return {
    draw(c, x, y, sway = 0) {
      if (baked !== generation) {
        baked = generation;
        image = document.createElement('canvas');
        image.width = Math.ceil(w * scale);
        image.height = Math.ceil(h * scale);
        const p = image.getContext('2d');
        if (!p) return;
        p.scale(scale, scale);
        p.translate(ox, oy);
        paint(p);
      }
      if (!image) return;
      if (!sway) {
        c.drawImage(image, x - ox, y - oy, w, h);
        return;
      }
      c.save();
      c.transform(1, 0, -sway / oy, 1, x, y);
      c.drawImage(image, -ox, -oy, w, h);
      c.restore();
    }
  };
}
