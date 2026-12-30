import { describe, expect, it } from 'vitest';
import { layoutOf, type Box, type Spot } from '../../src/games/grandprix/layout';

const PHONES = [[844, 390], [667, 375], [932, 430], [740, 360], [568, 320], [390, 844], [360, 800], [375, 667], [412, 915], [430, 932], [320, 568], [320, 480]];
const REST = [[1440, 900], [1920, 1080], [1280, 720], [1024, 768], [768, 1024], [540, 720], [600, 960]];
const all = [...PHONES, ...REST].flatMap(([w, h]) => [true, false].map(touch => [w, h, touch] as const));
const over = (a: Box, b: Box): boolean => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;

describe('where the instruments stand', () => {
  it.each(all)('leaves the middle of a screen of %i by %i to the road (thumbs: %s)', (w, h, touch) => {
    const l = layoutOf(w, h, touch);
    // The pause button is drawn in the middle of what can be pressed.
    const p = l.boxes.pause;
    expect(p.w).toBeGreaterThanOrEqual(44);
    l.boxes.pause = { x: p.x + 7, y: p.y + 7, w: p.w - 14, h: p.h - 14 };
    // The middle half, from 22 per cent down to the car's own figures, and none of the picture is lost to a middle that is hardly there.
    const short = h === 480;
    expect([l.middle.x, l.middle.w]).toEqual([w / 4, w / 2]);
    if (!short) expect(l.middle.y).toBe(0.22 * h);
    expect(l.middle.h).toBeGreaterThan((short ? 0.45 : 0.5) * h);
    const names = Object.keys(l.boxes) as Spot[];
    // A desk's map and table are wide of the middle, and so are a phone's on its side; upright the columns end above it.
    expect(names.filter(k => over(l.boxes[k], l.middle))).toEqual([]);
    for (const k of names) {
      const b = l.boxes[k];
      expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h, `${k} is on the screen`).toBe(true);
      expect(names.filter(o => o !== k && over(b, l.boxes[o])), `under ${k}`).toEqual([]);
      if (l.thumbs) expect(Object.entries(l.thumbs).filter(([, t]) => over(b, t)).map(q => q[0]), `thumbs on ${k}`).toEqual([]);
    }
    // All of the pause can be pressed, so none of it lies over a button; and the strip has room for the car, the speed and the gear.
    if (l.thumbs) expect(Object.entries(l.thumbs).filter(([, b]) => over(p, b)).map(q => q[0]), 'the pause on a button').toEqual([]);
    expect(l.boxes.car.w).toBeGreaterThanOrEqual(120 * l.kc);
    // Two columns with the edges they share, and all in the middle of the picture that belongs there.
    expect(new Set([l.boxes.place.x, l.boxes.table.x]).size).toBe(1);
    const right = (k: Spot): number => Math.round(l.boxes[k].x + l.boxes[k].w);
    expect(new Set([right('clock'), right('lap'), right('map')]).size).toBe(1);
    for (const k of ['mirror', 'line'] as const) expect(l.boxes[k].x + l.boxes[k].w / 2).toBeCloseTo(w / 2, 5);
  });
});
