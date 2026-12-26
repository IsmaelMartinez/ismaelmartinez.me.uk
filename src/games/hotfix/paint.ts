/** HOTFIX's brushes: the few shapes every painter of the city shares. */
export type Ctx = CanvasRenderingContext2D;

export function disc(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function poly(ctx: Ctx, points: readonly (readonly [number, number])[], fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

export const box = (ctx: Ctx, fill: string, x: number, y: number, w: number, h: number): void => {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
};

/** A single stroked line through the points. */
export function trace(ctx: Ctx, points: readonly (readonly [number, number])[], color: string, width: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

export const pick = <V>(items: readonly V[], roll: number): V => items[Math.min(items.length - 1, Math.floor(roll * items.length))];
