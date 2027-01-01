/** Whoever is in a room with the lamp off: the colours that the room has, and the light of the window down the one side of them. */
import type { Ctx } from './brush';
import { PIXEL } from './pixels';
import { H, W } from './places';

const sheets: CanvasRenderingContext2D[] = [];
function sheet(i: number): CanvasRenderingContext2D {
  const c = (sheets[i] ??= Object.assign(document.createElement('canvas'), { width: W / PIXEL, height: H / PIXEL }).getContext('2d')!);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  c.imageSmoothingEnabled = false;
  return c;
}

/** What `draw` paints, washed over in the one colour, and with the edge in the other: the left one, or the right one if the light is over there. */
export function dimly(ctx: Ctx, wash: string, rim: string, draw: (c: Ctx) => void, side: 1 | -1 = 1): void {
  const people = sheet(0);
  const edge = sheet(1);
  const { canvas } = people;
  const over = (c: CanvasRenderingContext2D, color: string) => {
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = color;
    c.fillRect(0, 0, canvas.width, canvas.height);
  };
  people.save();
  people.setTransform(ctx.getTransform());
  draw(people);
  people.restore();
  // All of it, less the same a pixel away from the light, is the side that the light is on.
  edge.drawImage(canvas, 0, 0);
  edge.globalCompositeOperation = 'destination-out';
  edge.drawImage(canvas, side, 0);
  over(edge, rim);
  over(people, wash);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(canvas, 0, 0);
  ctx.drawImage(edge.canvas, 0, 0);
  ctx.restore();
}
