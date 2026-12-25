/**
 * The goal's culling: it is drawn whenever any of it is in shot. It stands
 * behind its goal line, so a test on the line alone once made the top goal
 * vanish on every approach while its posts and net were still on screen.
 */
import { describe, expect, it } from 'vitest';
import { drawGoal } from '../../src/games/football/stadium';
import { GOAL_LEFT, PITCH_L } from '../../src/games/football/pitch';

const VIEW_BOTTOM = 224;

/** Whether the goal paints anything, for a goal line at screen row `line`. */
function painted(atTop: boolean, line: number): boolean {
  let rects = 0;
  const ctx = { fillStyle: '', fillRect: () => void rects++ } as unknown as CanvasRenderingContext2D;
  drawGoal(ctx, { x: GOAL_LEFT - 40, y: (atTop ? 0 : PITCH_L) - line }, atTop, null);
  return rects > 0;
}

describe('goal culling', () => {
  it('keeps the top goal while its line is just inside the top of the screen', () => {
    for (const line of [1, 10, 18, 21, 60]) expect(painted(true, line), `line ${line}`).toBe(true);
  });

  it('keeps the bottom goal while its line is just inside the foot of the screen', () => {
    for (const line of [150, 200, VIEW_BOTTOM - 1]) expect(painted(false, line), `line ${line}`).toBe(true);
  });

  it('draws neither once the whole goal is out of shot', () => {
    expect(painted(true, -10)).toBe(false);
    expect(painted(true, VIEW_BOTTOM + 40)).toBe(false);
    expect(painted(false, -40)).toBe(false);
    expect(painted(false, VIEW_BOTTOM + 10)).toBe(false);
  });
});
