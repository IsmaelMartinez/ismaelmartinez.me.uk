import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CLOSEUPS, INKS, MATERIALS } from '../../src/games/football/closeups';
import { keeperReady, keeperStretch, takerBack, volley, winner, type Outfit } from '../../src/games/football/figures';
import { PALETTE, ramp, skinRamp } from '../../src/games/football/sprites';
import { TEAMS } from '../../src/games/football/teams';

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

/** A close-up's inks, row by row. */
const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_!#$%&()*+,./:;<=>?@[]^{|}~';
function inksOf(name: keyof typeof CLOSEUPS): number[][] {
  const { runs, w, h } = CLOSEUPS[name];
  const all: number[] = [];
  for (let i = 0; i < runs.length; i += 2) for (let k = CODE.indexOf(runs[i + 1]); k >= 0; k--) all.push(INKS[CODE.indexOf(runs[i])]);
  expect(all, `${name} fills its box`).toHaveLength(w * h);
  return Array.from({ length: h }, (_, y) => all.slice(y * w, (y + 1) * w));
}

describe('what a close-up is made of', () => {
  const HAND = MATERIALS.indexOf('hand');

  it('stands on the ground', () => {
    for (const name of ['volleySet', 'ready', 'takerWait', 'takerLeft', 'takerRight', 'takerSwing', 'cheer0', 'cheer3', 'lift'] as const) {
      const { y, h } = CLOSEUPS[name];
      expect(Math.abs(y + h), `${name} is ${y + h} off`).toBeLessThanOrEqual(3);
    }
  });

  it('has fingers on an open hand: a line across them is broken by the gaps', () => {
    // Which half of the picture the hand is in, since a line across both hands proves nothing.
    for (const [name, half] of [['ready', 0], ['ready', 1], ['cheer0', 0], ['takerJoy', 1]] as const) {
      const rows = inksOf(name).map(row => {
        const mid = row.length >> 1;
        return (half ? row.slice(mid) : row.slice(0, mid)).map(v => v >> 3 === HAND && (v & 7) !== 6);
      });
      const columns = rows[0].map((_, x) => rows.map(row => row[x]));
      // A hand held out at a slant has its fingers side by side along the diagonal.
      const slants = [1, -1].flatMap(way =>
        Array.from({ length: rows.length * 2 + columns.length }, (_, k) => columns.map((column, x) => column[k - rows.length + way * x] ?? false))
      );
      const most = Math.max(...[...rows, ...columns, ...slants].map(line => line.filter((on, i) => on && !line[i - 1]).length));
      expect(most, name).toBeGreaterThanOrEqual(3);
    }
  });

  it('shows a side in its own colour, over more of the shirt than any other tone', () => {
    const cloth = new Map<number, number>();
    for (const row of inksOf('cheer0')) for (const v of row) if (v >> 3 === MATERIALS.indexOf('kit')) cloth.set(v & 7, (cloth.get(v & 7) ?? 0) + 1);
    for (const team of TEAMS) {
      const seen = new Map<string, number>();
      for (const [tone, n] of cloth) seen.set(ramp(team.primary)[tone], (seen.get(ramp(team.primary)[tone]) ?? 0) + n);
      const [most] = [...seen].sort((a, b) => b[1] - a[1])[0];
      expect(most, team.name).toBe(team.primary);
    }
  });

  it('keeps every shade on the console\'s ladder', () => {
    const rung = /^#((00|24|49|6D|92|B6|DB|FF)){3}$/;
    const skins = [PALETTE.skinPale, PALETTE.skinLight, PALETTE.skinTan, PALETTE.skinBrown, PALETTE.skinDeep];
    for (const hex of [...skins.flatMap(skinRamp), ...TEAMS.flatMap(t => [...ramp(t.primary), ...ramp(t.trim)])]) expect(hex).toMatch(rung);
  });
});
