/**
 * The match figures are posed, not drawn by hand, so what can go wrong with
 * one is a limb out of its cell or a man standing in mid-air. Every posture is
 * held to both from every direction he can face.
 */
import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  CELL_H,
  CELL_W,
  FOOT_Y,
  Mat,
  RUN_FRAMES,
  drawFigure,
  drawShadow,
  matOf,
  stride,
  type Posture
} from '../../src/games/football/rig';
import { FACINGS } from '../../src/games/football/sprites';

const POSES: ReadonlyArray<readonly [string, Posture]> = [
  ...Object.entries(ACTIONS).flatMap(([name, strip]) => strip.map((p, i) => [`${name} ${i}`, p] as const)),
  ...Array.from({ length: RUN_FRAMES }, (_, i) => [`run ${i}`, stride(i, 1)] as const),
  ...Array.from({ length: RUN_FRAMES }, (_, i) => [`walk ${i}`, stride(i, 0)] as const)
];

/** The box round everything in a grid. */
function bounds(cells: Uint8Array): { left: number; right: number; top: number; bottom: number } {
  let [left, right, top, bottom] = [CELL_W, -1, CELL_H, -1];
  cells.forEach((cell, at) => {
    if (cell === 0) return;
    const x = at % CELL_W;
    const y = Math.floor(at / CELL_W);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  });
  return { left, right, top, bottom };
}

describe('the match figures', () => {
  it.each(POSES)('%s stays inside its cell and on the ground', (_name, posture) => {
    for (let facing = 0; facing < FACINGS; facing++) {
      const { cells } = drawFigure(posture, (facing * 360) / FACINGS);
      const box = bounds(cells);
      expect(box.left, `facing ${facing}`).toBeGreaterThan(0);
      expect(box.right, `facing ${facing}`).toBeLessThan(CELL_W - 1);
      expect(box.top, `facing ${facing}`).toBeGreaterThan(0);
      expect(box.bottom, `facing ${facing}`).toBeLessThan(CELL_H - 1);
      // The lowest of him is about where his coordinate says he stands.
      const lifted = posture.lift ?? 0;
      expect(box.bottom, `facing ${facing}`).toBeGreaterThanOrEqual(FOOT_Y - 8 - lifted);
    }
  });

  it('throws a shadow that is not cut off by its cell', () => {
    for (const [name, posture] of POSES) {
      for (let facing = 0; facing < FACINGS; facing += 2) {
        const box = bounds(drawShadow(posture, (facing * 360) / FACINGS));
        expect(box.right, `${name} facing ${facing}`).toBeLessThan(CELL_W - 1);
        expect(box.left, `${name} facing ${facing}`).toBeGreaterThan(0);
      }
    }
  });

  it('shows a face to the camera and a number to the far end', () => {
    const eyes = (angle: number) => drawFigure(ACTIONS.stand[0], angle).cells.filter(c => matOf(c) === Mat.EYE).length;
    expect(eyes(180)).toBe(2);
    expect(eyes(0)).toBe(0);
    expect(drawFigure(ACTIONS.stand[0], 0).back).not.toBeNull();
    expect(drawFigure(ACTIONS.stand[0], 180).back).toBeNull();
  });

  it('gives every step of the run its own picture', () => {
    for (const angle of [0, 90, 180]) {
      const frames = Array.from({ length: RUN_FRAMES }, (_, i) => drawFigure(stride(i, 1), angle).cells.join());
      expect(new Set(frames).size, `facing ${angle}`).toBe(RUN_FRAMES);
    }
  });
});
