import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { keeperReady, keeperStretch, takerBack, volley, winner, type Outfit } from '../../src/games/football/figures';

/** A canvas that only remembers how far its paint reached. */
interface Painted {
  width: number;
  height: number;
  box: { x0: number; y0: number; x1: number; y1: number };
}

beforeAll(() => {
  vi.stubGlobal('document', {
    createElement: () => {
      const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      const ctx = {
        fillStyle: '',
        imageSmoothingEnabled: true,
        // Close-ups are painted small and then enlarged; carry the reach across.
        drawImage(src: Painted, x: number, y: number, w = src.width, h = src.height) {
          if (src.box.x1 < src.box.x0) return;
          const sx = w / src.width;
          const sy = h / src.height;
          box.x0 = Math.min(box.x0, x + src.box.x0 * sx);
          box.y0 = Math.min(box.y0, y + src.box.y0 * sy);
          box.x1 = Math.max(box.x1, x + src.box.x1 * sx);
          box.y1 = Math.max(box.y1, y + src.box.y1 * sy);
        },
        fillRect(x: number, y: number, w: number, h: number) {
          box.x0 = Math.min(box.x0, x);
          box.y0 = Math.min(box.y0, y);
          box.x1 = Math.max(box.x1, x + w);
          box.y1 = Math.max(box.y1, y + h);
        }
      };
      return { width: 0, height: 0, box, getContext: () => ctx };
    }
  });
});
afterAll(() => vi.unstubAllGlobals());

const fit: Outfit = { primary: '#db0024', trim: '#ffffff', skin: '#db9249', hair: '#242424' };
const keeper: Outfit = { ...fit, keeper: true };

const FIGURES: [string, () => HTMLCanvasElement][] = [
  ...(['set', 'wind', 'strike', 'land'] as const).map(
    (pose): [string, () => HTMLCanvasElement] => [`the striker: ${pose}`, () => volley(fit, pose)]
  ),
  ['the keeper waiting', () => keeperReady(keeper)],
  ['the keeper pushing off', () => keeperStretch(keeper, 'push')],
  ['the keeper diving', () => keeperStretch(keeper)],
  ['the keeper down on his side', () => keeperStretch(keeper, 'down')],
  ['the taker waiting', () => takerBack(fit, 'wait')],
  ['the taker on his left foot', () => takerBack(fit, 'left')],
  ['the taker on his right foot', () => takerBack(fit, 'right')],
  ['the taker drawing back', () => takerBack(fit, 'swing')],
  ['the taker striking', () => takerBack(fit, 'struck')],
  ['the taker watching it', () => takerBack(fit, 'watch')],
  ['the taker who scored', () => takerBack(fit, 'joy')],
  ['the taker who did not', () => takerBack(fit, 'sorry')],
  ['the captain', () => winner(fit, true)],
  ...[0, 1, 2, 3].map(
    (pose): [string, () => HTMLCanvasElement] => [`celebration ${pose}`, () => winner(fit, false, pose)])
];

describe('the close-up figures', () => {
  // Paint past the edge is dropped in silence, so a hand that reaches the last pixel has probably lost its fingers.
  it.each(FIGURES)('%s fits its canvas with a pixel to spare', (_, draw) => {
    const { width, height, box } = draw() as unknown as Painted;
    expect(box.x0).toBeGreaterThanOrEqual(1);
    expect(box.y0).toBeGreaterThanOrEqual(1);
    expect(box.x1).toBeLessThanOrEqual(width - 1);
    expect(box.y1).toBeLessThanOrEqual(height - 1);
  });
});
