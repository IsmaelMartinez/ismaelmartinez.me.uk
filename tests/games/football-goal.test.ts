/**
 * The goal's culling: it is drawn whenever any of it is in shot. It stands
 * behind its goal line, so a test on the line alone once made the top goal
 * vanish on every approach while its posts and net were still on screen.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { drawGoal } from '../../src/games/football/stadium';
import { GOAL_LEFT, PITCH_L } from '../../src/games/football/pitch';

const VIEW_BOTTOM = 224;

/** Rows painted, as [top, bottom). A canvas remembers its own, so a baked picture can be followed onto the screen. */
type Rows = Array<[number, number]>;

function recorder(): { rows: Rows; ctx: CanvasRenderingContext2D } {
  const rows: Rows = [];
  const ctx = {
    fillStyle: '',
    fillRect: (_x: number, y: number, _w: number, h: number) => void rows.push([y, y + h]),
    drawImage: (picture: { rows: Rows }, _x: number, y: number) =>
      picture.rows.forEach(([top, bottom]) => rows.push([y + top, y + bottom]))
  };
  return { rows, ctx: ctx as unknown as CanvasRenderingContext2D };
}

beforeAll(() => {
  vi.stubGlobal('document', {
    createElement: () => {
      const { rows, ctx } = recorder();
      return { rows, getContext: () => ctx };
    }
  });
});
afterAll(() => vi.unstubAllGlobals());

/** Whether any of the goal lands in shot, for a goal line at screen row `line`. */
function painted(atTop: boolean, line: number): boolean {
  const { rows, ctx } = recorder();
  drawGoal(ctx, { x: GOAL_LEFT - 40, y: (atTop ? 0 : PITCH_L) - line }, { w: 248, h: VIEW_BOTTOM }, atTop, null);
  return rows.some(([top, bottom]) => bottom > 0 && top < VIEW_BOTTOM);
}

describe('goal culling', () => {
  it('keeps the top goal while its line is just inside the top of the screen', () => {
    for (const line of [1, 10, 18, 21, 60]) expect(painted(true, line), `line ${line}`).toBe(true);
  });

  it('keeps the bottom goal while its line is just inside the foot of the screen', () => {
    // And past it: the bar is drawn 33 px up the screen from the line.
    for (const line of [150, 200, VIEW_BOTTOM - 1, VIEW_BOTTOM + 10, VIEW_BOTTOM + 30]) expect(painted(false, line), `line ${line}`).toBe(true);
  });

  it('draws neither once the whole goal is out of shot', () => {
    expect(painted(true, -10)).toBe(false);
    expect(painted(true, VIEW_BOTTOM + 40)).toBe(false);
    expect(painted(false, -40)).toBe(false);
    expect(painted(false, VIEW_BOTTOM + 40)).toBe(false);
  });
});
