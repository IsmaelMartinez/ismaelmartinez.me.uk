/** @vitest-environment jsdom */
/**
 * Tank Duel's scenery shares a page with a match that rolls its terrain, wind
 * and CPU aim from `Math.random`. A single decorative draw from that stream
 * would change the battlefield a seed produces, so the scenery is not allowed
 * one, in any arena, at any point of a round. Nor may it touch the ground.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createScene } from '../../src/games/tanks/scene';
import { drawAim, drawEmbers, drawGlare, drawPlume, drawShell, drawTank, drawTrail } from '../../src/games/tanks/art';
import { createMatch, fire, startRound, tickMatch } from '../../src/games/tanks/match';
import type { ArenaType } from '../../src/games/tanks/terrain';
import { drawBlast, seededRng } from '../../src/games/engine';
import { installCanvasContext, installJsdomShims, stubContext } from './dom-helpers';

let restore: () => void;
beforeEach(() => {
  installJsdomShims();
  restore = installCanvasContext();
});
afterEach(() => {
  restore();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Tank Duel scenery', () => {
  it.each<ArenaType>(['hills', 'canyon', 'mesa', 'ridges', 'bunker'])(
    'paints %s through a shot without a random draw or a mark on the ground',
    arena => {
      const match = createMatch({ mode: '2p', arena, random: seededRng(7) });
      startRound(match);
      const motes = Array.from({ length: 60 }, (_, i) => ({ x: i * 13, y: i * 4, r: 1 }));
      const random = vi.spyOn(Math, 'random');
      const scene = createScene(match, motes);
      const ctx = stubContext();
      const paint = () => {
        const before = match.ground.slice();
        scene.tick(1 / 60);
        scene.drawEdges(ctx, 20);
        scene.drawBehind(ctx);
        scene.drawGround(ctx);
        scene.drawWeather(ctx);
        match.tanks.forEach((tank, index) =>
          drawTank(ctx, tank, { index, clock: 1, angle: tank.angle, tilt: 0.1, recoil: 0.5, flashing: false, wind: match.wind })
        );
        for (const shot of match.shots) {
          drawTrail(ctx, shot);
          drawShell(ctx, shot);
        }
        for (const b of match.blasts) {
          drawGlare(ctx, b.x, b.y, b.radius, b.t);
          drawBlast(ctx, b.x, b.y, b.radius, b.t, 3);
          drawPlume(ctx, b.x, b.y, b.radius, b.t, match.wind);
          drawEmbers(ctx, match.ground, b.x, b.radius, b.t);
        }
        expect(match.ground).toEqual(before);
      };

      scene.newGround();
      paint();
      let blasts = 0;
      match.on = event => {
        if (event.type !== 'impact') return;
        blasts++;
        scene.scar(event.x, event.y, event.radius);
      };
      match.tanks[match.current].angle = 80;
      fire(match);
      for (let i = 0; i < 600; i++) {
        tickMatch(match, 1 / 60);
        paint();
      }
      match.tanks[0].hp = 0;
      paint();

      expect(blasts).toBeGreaterThan(0);
      expect(random).not.toHaveBeenCalled();
    }
  );
});

describe('the aiming line', () => {
  /** Where the line's own marks were drawn: every corner of every shape. */
  function corners(line: { x: number; y: number }[]) {
    const at: { x: number; y: number }[] = [];
    const note = (x: number, y: number) => void at.push({ x, y });
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (own, key) => own[key as string] ?? (key === 'moveTo' || key === 'lineTo' ? note : () => {}),
      set: (own, key, value) => Boolean((own[key as string] = value)) || true
    }) as unknown as CanvasRenderingContext2D;
    drawAim(ctx, line, 0, 0, { half: 73, foot: 33 });
    return at;
  }

  it('shows on the top edge where a line that has left the board ends', () => {
    const at = corners([{ x: 100, y: 200 }, { x: 160, y: -20 }, { x: 250, y: -120 }]);
    expect(at.length).toBeGreaterThan(0);
    for (const { x, y } of at) {
      expect(Math.abs(x - 250)).toBeLessThan(13);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(25);
    }
  });

  it('keeps that mark on the board and out from behind the wind', () => {
    expect(Math.min(...corners([{ x: 90, y: 100 }, { x: -60, y: -50 }]).map(p => p.x))).toBeGreaterThanOrEqual(0);
    expect(Math.min(...corners([{ x: 300, y: 100 }, { x: 420, y: -50 }]).map(p => p.y))).toBeGreaterThan(33);
  });
});
