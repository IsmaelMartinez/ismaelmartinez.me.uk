/**
 * Line Hold — the battlefield's isometric view, shared by the drawing modules
 * (scene, structures, marchers) and the click mapping in game.ts.
 */
import { isoProject, type IsoView } from '../engine/iso';
import { GRID_W, GRID_H } from './path';

export const VIEW: IsoView = { halfW: 20, halfH: 10, originX: GRID_H * 20, originY: 70 };
export const CANVAS_W = (GRID_W + GRID_H) * VIEW.halfW;
export const CANVAS_H = (GRID_W + GRID_H) * VIEW.halfH + VIEW.originY + 16;

/** Tile coordinates to screen; tiles outside the grid are the valley round it. */
export const project = (tx: number, ty: number) => isoProject(VIEW, tx, ty);

export const INK = '#2a2140';

export type Point = { x: number; y: number };

/** Fills (and optionally strokes) a closed polygon given as a flat x, y list. */
export function poly(g: CanvasRenderingContext2D, pts: number[], fill: string | CanvasGradient, stroke?: string, lineWidth = 1): void {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let n = 2; n < pts.length; n += 2) g.lineTo(pts[n], pts[n + 1]);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
    g.stroke();
  }
}

export function oval(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
}

export function line(g: CanvasRenderingContext2D, pts: number[], stroke: string, width: number): void {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let n = 2; n < pts.length; n += 2) g.lineTo(pts[n], pts[n + 1]);
  g.strokeStyle = stroke;
  g.lineWidth = width;
  g.stroke();
}
