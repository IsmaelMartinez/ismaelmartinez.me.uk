/** What takes the stalls out of it: a place painted ahead a strip at a time, and words that are put where they cover nobody. */
import { describe, expect, it } from 'vitest';
import { bodyAt, dodge, faceAt, onlookers, type Box } from '../../src/games/casks/clear';
import { fetchPast } from '../../src/games/casks/later';
import { brass, DREAM, elsewhere } from '../../src/games/casks/meantime';
import { HEADS } from '../../src/games/casks/places';
import { paned, PIXEL } from '../../src/games/casks/pixels';
import { keyOf } from '../../src/games/casks/render';
import { paintFar, paintPlace, stageWidth, type Stage } from '../../src/games/casks/scene';
import { staged } from './casks-play';

await fetchPast();

const TALL = 180;
/** A sheet on which every pixel remembers what has been laid on it and in what order, and that counts what it was asked for. */
function paper(wide: number) {
  const pixels = new Int32Array(wide * TALL);
  let now = { m: [1, 0, 0, 1, 0, 0], clip: [0, wide] };
  let box = [0, wide];
  const kept: (typeof now)[] = [];
  const state = { laid: 0 };
  const own: Record<string, unknown> = {
    canvas: { width: wide, height: TALL }, globalAlpha: 1, fillStyle: '#000000',
    save: () => void kept.push({ m: [...now.m], clip: [...now.clip] }),
    restore: () => void (now = kept.pop() ?? now),
    getTransform: () => ({ a: now.m[0], b: now.m[1], c: now.m[2], d: now.m[3], e: now.m[4], f: now.m[5] }),
    setTransform: (...to: [number | { a: number; b: number; c: number; d: number; e: number; f: number }, ...number[]]) => {
      const t = to[0];
      now.m = typeof t === 'object' ? [t.a, t.b, t.c, t.d, t.e, t.f] : (to as number[]);
    },
    translate: (x: number, y: number) => void ((now.m[4] += now.m[0] * x + now.m[2] * y), (now.m[5] += now.m[1] * x + now.m[3] * y)),
    scale: (x: number, y: number) => void (now.m = [now.m[0] * x, now.m[1] * x, now.m[2] * y, now.m[3] * y, now.m[4], now.m[5]]),
    transform: (q: number, r: number, t: number, u: number, v: number, w: number) => {
      const [a, b, c, d, e, f] = now.m;
      now.m = [a * q + c * r, b * q + d * r, a * t + c * u, b * t + d * u, a * v + c * w + e, b * v + d * w + f];
    },
    rotate: (by: number) => {
      const [a, b, c, d, e, f] = now.m;
      const [cos, sin] = [Math.cos(by), Math.sin(by)];
      now.m = [a * cos + c * sin, b * cos + d * sin, c * cos - a * sin, d * cos - b * sin, e, f];
    },
    beginPath: () => undefined,
    rect: (x: number, _y: number, w: number) => void (box = [x, x + w]),
    clip: () => void (now.clip = [Math.max(now.clip[0], box[0]), Math.min(now.clip[1], box[1])]),
    fillRect: (x: number, y: number, w: number, h: number) => {
      state.laid++;
      const color = `${String(own.fillStyle)} ${String(own.globalAlpha)}`;
      let k = 7;
      for (let i = 0; i < color.length; i++) k = Math.imul(k, 31) + color.charCodeAt(i);
      for (let j = Math.max(0, y); j < Math.min(TALL, y + h); j++) for (let i = Math.max(x, now.clip[0]); i < Math.min(x + w, now.clip[1]); i++) pixels[j * wide + i] = Math.imul(pixels[j * wide + i], 33) + k;
    }
  };
  return { pixels, state, ctx: own as unknown as CanvasRenderingContext2D };
}

describe('a place painted ahead', () => {
  it('comes out of strips as it does in one go, and no strip of it costs what all of it does', () => {
    for (const [stage, paint] of [['hill', paintPlace], ['hill', paintFar], ['beach', paintPlace], ['square', paintPlace]] as [Stage, typeof paintPlace][]) {
      const wide = Math.ceil(stageWidth(stage) / PIXEL);
      const start = () => {
        const p = paper(wide);
        p.ctx.scale(1 / PIXEL, 1 / PIXEL);
        return p;
      };
      const [all, parts] = [start(), start()];
      paint(all.ctx, stage, 'sun');
      let most = 0;
      for (let from = 0; from < wide; from += 130) {
        const before = parts.state.laid;
        paned(parts.ctx, from, Math.min(wide, from + 130), () => paint(parts.ctx, stage, 'sun'));
        most = Math.max(most, parts.state.laid - before);
      }
      let differ = 0;
      for (let i = 0; i < all.pixels.length; i++) if (all.pixels[i] !== parts.pixels[i]) differ++;
      expect(differ, stage).toBe(0);
      expect(most, stage).toBeLessThan(all.state.laid * 0.5);
    }
  }, 60_000);
});

describe('what is kept painted', () => {
  it('has the distillery once for every weather there is over its roof, and no other room', () => {
    expect(keyOf('still', 'fog')).not.toBe(keyOf('still', 'sun'));
    expect(keyOf('beach', 'fog')).not.toBe(keyOf('beach', 'sun'));
    expect(keyOf('pub', 'fog')).toBe(keyOf('pub', 'sun'));
  });

  it('has the waves and the shine in the telescope before there is a light in it, and the light for that one line', () => {
    const seen = (lit: boolean) => {
      const { ctx } = paper(320);
      const colors = new Map<string, number>();
      const fill = ctx.fillRect;
      ctx.fillRect = (...box) => {
        const c = String(ctx.fillStyle);
        colors.set(c, (colors.get(c) ?? 0) + 1);
        fill(...box);
      };
      ctx.scale(1 / PIXEL, 1 / PIXEL);
      brass(ctx, 300, 208, 1, 0, true, lit);
      return colors;
    };
    const [before, after] = [seen(false), seen(true)];
    for (const c of ['#d6e2ee', 'rgba(255,255,255,0.7)']) for (const glass of [before, after]) expect(glass.get(c), c).toBeGreaterThan(0);
    // A dark bit of land, and a window in it.
    for (const c of ['#1c1c3c', '#ffe39a']) expect(after.get(c)).toBeGreaterThan(before.get(c)!);
  });
});

describe('words that cover nobody', () => {
  const touch = (a: Box, b: Box) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

  it('leaves her face alone behind her own bar, and the players theirs while somebody stops their game', () => {
    const bar = staged('pub', 'fog', ['cowGone', 'quest']);
    expect(onlookers(bar, null)).toContain('dolors');
    expect(onlookers(bar, 'pub.lawyer')).toEqual(expect.arrayContaining(['dolors', 'granny', 'gerald']));
    const [x, y] = HEADS.pub.granny!;
    const face = faceAt('granny', x, y);
    const at = dodge([20, 190, 560, 40], [face], [0, 0, 640, 360]);
    expect(touch(at, face)).toBe(false);
  });

  it('goes up and not down on to the chest of whoever is speaking, and stays where it is if nobody is in the way', () => {
    const frame: Box = [0, 0, 640, 360];
    // A short man under two who hang over him.
    const [x, y] = [190, 210];
    const hung: Box[] = [faceAt('dolors', 232, 130), faceAt('hamish', 380, 120)];
    const natural: Box = [40, 130, 300, 80];
    const body = bodyAt(x, y);
    const at = dodge(natural, hung, frame, [body]);
    expect([...hung, body].some(b => touch(at, b))).toBe(false);
    expect(touch(dodge(natural, hung, frame), body)).toBe(true);
    const over: Box = [100, 220, 180, 40];
    expect(dodge(over, hung, frame, [body])).toEqual(over);
  });

  it('keeps what the dog says in his sleep on the wall and off what he dreams', () => {
    const at = elsewhere('mean.dream')!;
    expect(at.to).toBeLessThan(DREAM[0]);
    expect(at.x).toBeLessThan(at.to!);
  });
});
