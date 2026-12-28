/**
 * The places as they stand still, in three layers that the camera moves past at
 * three speeds: what is far away, the place itself, and what is nearer than he
 * is. Each is baked once for a weather.
 */
import { hash01 } from '../engine';
import { beach, beachNear } from './beach';
import { fade, oval, poly, slab, stroke, type Ctx } from './brush';
import { harbour, harbourNear } from './harbour';
import { house, pubRoom, pubNear } from './inside';
import { H, W, WIDTH, type Place } from './places';
import { square, squareNear } from './square';
import type { Weather } from './story';

export type Stage = Place | 'house';

/** How fast each layer goes by, for one of the place itself. */
export const FAR = 0.35;
export const NEAR = 1.3;
export const stageWidth = (stage: Stage): number => (stage === 'house' ? W : WIDTH[stage]);
export const farWidth = (stage: Stage): number => W + (stageWidth(stage) - W) * FAR;
export const nearWidth = (stage: Stage): number => W + (stageWidth(stage) - W) * NEAR;

interface Light {
  sky: string[];
  sea: string[];
  far: [string, string];
  cloud: [string, string, string] | null;
  /** Laid over everything that stands in it. */
  tint: string;
}

export const LIGHT: Record<Weather, Light> = {
  sun: { sky: ['#2f86cf', '#6fbce6', '#d3eff0', '#ffeec2'], sea: ['#6fc2cf', '#2f8fb8', '#3fa9b8', '#7fd0c8'], far: ['#8fb4c4', '#6f9ab0'], cloud: ['#ffffff', '#dfeef3', '#b9d6e2'], tint: 'rgba(255,214,130,0.07)' },
  rain: { sky: ['#39475a', '#566779', '#8496a0', '#a9b5b6'], sea: ['#71868f', '#456272', '#3f5c6b', '#5a7a84'], far: ['#72838d', '#5d6f7b'], cloud: ['#7d8c97', '#596976', '#3f4d5b'], tint: 'rgba(38,54,88,0.36)' },
  wind: { sky: ['#4d79a6', '#84a9c4', '#d3dcd2', '#f3e2bd'], sea: ['#86b2bd', '#3a789a', '#4889a0', '#7fb6b8'], far: ['#87a3b1', '#6c8c9d'], cloud: ['#fbf8ee', '#d3dbdc', '#9fb1bb'], tint: 'rgba(70,90,120,0.13)' },
  fog: { sky: ['#b3c0c4', '#c3cfd0', '#d3dcda', '#dfe5e2'], sea: ['#b6c5c7', '#9bb0b4', '#9fb4b7', '#b3c4c4'], far: ['#b7c5c8', '#adbcc0'], cloud: null, tint: 'rgba(196,208,208,0.42)' }
};

export const HORIZON = 168;

function cloud(ctx: Ctx, x: number, y: number, s: number, c: readonly [string, string, string], flat: boolean): void {
  if (flat) {
    oval(ctx, c[2], x + 6, y + 4, 62 * s, 6 * s, -0.05);
    oval(ctx, c[1], x, y + 1, 58 * s, 6 * s, -0.05);
    oval(ctx, c[0], x - 8, y - 1.5, 44 * s, 4 * s, -0.05);
    return;
  }
  const puffs = [[-34, 0, 17], [-14, -10, 22], [12, -13, 25], [34, -2, 18]];
  for (const [dx, dy, r] of puffs) oval(ctx, c[2], x + dx * s, y + (dy + 6) * s, r * s, r * 0.72 * s);
  for (const [dx, dy, r] of puffs) oval(ctx, c[1], x + dx * s, y + dy * s, r * s, r * 0.72 * s);
  for (const [dx, dy, r] of puffs) oval(ctx, c[0], x + (dx - 4) * s, y + (dy - 4) * s, r * 0.68 * s, r * 0.44 * s);
}

/** Sky, weather, and the islands nobody here has a good word for. */
function distance(ctx: Ctx, stage: Stage, weather: Weather): void {
  const l = LIGHT[weather];
  const wide = farWidth(stage);
  fade(ctx, 0, 0, wide, HORIZON + 6, ...l.sky);
  if (weather === 'sun') {
    const x = wide * 0.42;
    for (const [r, a] of [[88, 0.12], [58, 0.2], [36, 0.35]]) oval(ctx, `rgba(255,246,196,${a})`, x, 44, r);
    oval(ctx, '#fff8d2', x, 44, 19);
  }
  if (l.cloud) {
    const many = weather === 'rain' ? 15 : weather === 'wind' ? 13 : 5;
    for (let i = 0; i < many; i++) {
      cloud(ctx, hash01(i, 3) * wide, (weather === 'rain' ? 8 : 18) + hash01(i, 5) * (weather === 'sun' ? 60 : 78), 0.55 + hash01(i, 7) * 0.9, l.cloud, weather === 'wind');
    }
  }
  if (stage === 'pub' || stage === 'house') return;
  // Far islands, one behind another.
  const ridge = (color: string, base: number, tall: number, salt: number, from: number, to: number) => {
    const pts = [from, base];
    for (let x = from; x <= to; x += 26) pts.push(x, base - tall * Math.sin(((x - from) / (to - from)) * Math.PI) * (0.55 + hash01(x, salt) * 0.55));
    poly(ctx, color, ...pts, to, base);
  };
  ridge(l.far[0], HORIZON + 1, 44, 3, wide * 0.02, wide * 0.42);
  ridge(l.far[1], HORIZON + 1, 26, 5, wide * 0.16, wide * 0.56);
  ridge(l.far[0], HORIZON + 1, 30, 9, wide * 0.62, wide * 0.98);
  fade(ctx, 0, HORIZON, wide, 100, ...l.sea);
  // Light lying on the water, thinner the farther off.
  for (let i = 0; i < 70; i++) {
    const y = HORIZON + 3 + hash01(i, 13) ** 1.6 * 76;
    const w = 5 + (y - HORIZON) * 0.42 * (0.5 + hash01(i, 15));
    stroke(ctx, i % 3 ? 'rgba(255,255,255,0.22)' : 'rgba(20,50,80,0.16)', 0.8 + (y - HORIZON) * 0.012, hash01(i, 17) * wide, y, hash01(i, 17) * wide + w, y);
  }
}

export function paintFar(ctx: Ctx, stage: Stage, weather: Weather): void {
  distance(ctx, stage, weather);
}

/** The weather over what has just been painted on a layer of its own, and nothing else. */
function weathered(ctx: Ctx, weather: Weather, wide: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = LIGHT[weather].tint;
  ctx.fillRect(0, 0, wide, H);
  ctx.restore();
}

export function paintPlace(ctx: Ctx, stage: Stage, weather: Weather): void {
  if (stage === 'house') return house(ctx);
  if (stage === 'pub') return pubRoom(ctx);
  ({ beach, harbour, square })[stage](ctx);
  weathered(ctx, weather, stageWidth(stage));
  if (weather === 'rain' && stage !== 'beach') {
    // Wet stone gives the sky back.
    for (let i = 0; i < stageWidth(stage) / 60; i++) {
      const x = 30 + i * 60 + hash01(i, 43) * 34;
      const y = 304 + hash01(i, 45) * 46;
      const w = 16 + hash01(i, 47) * 24;
      oval(ctx, '#5d7484', x, y, w, 3.6);
      oval(ctx, '#9fb1ba', x - 4, y - 0.6, w * 0.66, 1.6);
    }
  }
}

export function paintNear(ctx: Ctx, stage: Stage, weather: Weather): void {
  if (stage === 'house') return;
  if (stage === 'pub') return pubNear(ctx);
  ({ beach: beachNear, harbour: harbourNear, square: squareNear })[stage](ctx, nearWidth(stage));
  weathered(ctx, weather, nearWidth(stage));
}

export { oval, poly, slab, stroke, type Ctx };
