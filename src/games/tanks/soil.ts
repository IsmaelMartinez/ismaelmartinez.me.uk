/**
 * The ground Tank Duel is fought on, seen in section: a crust (turf, sand,
 * snow), bands of earth under it, and the odd thing buried there. The section
 * is painted once per round against the ground as it was rolled and never
 * moves, so a crater cuts down into it and shows what was underneath.
 *
 * Presentation only. The heightmap is read here and never written, and scatter
 * comes from `hash01` because the match owns `Math.random`.
 */
import { clamp, hash01, shadeColor } from '../engine';
import type { ArenaType } from './terrain';
import { WIDTH, HEIGHT } from './match';
import { TAU, disc, poly, vertical } from './backdrops';
import { noise } from './vista';

type Ctx = CanvasRenderingContext2D;

/** Where a shell went off this round, for the soot it leaves. */
export interface Scar {
  x: number;
  y: number;
  r: number;
}

interface Soil {
  /** [depth under the original surface, colour], shallowest first. */
  bands: readonly (readonly [number, string])[];
  /** 0 follows the surface, 1 lies level: rock was laid down flat. */
  level: number;
  crust: string;
  crustLit: string;
  crustDark: string;
  crustDepth: number;
  stone: string;
  /** Thrown earth: the two colours a blast's clods alternate between. */
  dirt: readonly [string, string];
}

export const SOILS: Record<ArenaType, Soil> = {
  hills: {
    bands: [[0, '#8a5a34'], [26, '#a56d3c'], [58, '#c18a4d'], [96, '#a9744a'], [140, '#8b6048'], [190, '#6f5048']],
    level: 0.12,
    crust: '#5cc044', crustLit: '#a8ec62', crustDark: '#2f8a3a', crustDepth: 9,
    stone: '#cbb596',
    dirt: ['#6cc24a', '#7a4d2c']
  },
  canyon: {
    bands: [[0, '#e0733e'], [20, '#f0a062'], [38, '#c9532f'], [62, '#f3bd84'], [76, '#d9653a'], [108, '#a93f2c'], [138, '#e08a55'], [158, '#8f3430'], [205, '#6f2a2e']],
    level: 0.72,
    crust: '#f6bd74', crustLit: '#ffe5ac', crustDark: '#cf7a41', crustDepth: 6,
    stone: '#f1c597',
    dirt: ['#f0a062', '#a93f2c']
  },
  mesa: {
    bands: [[0, '#b9572f'], [22, '#d07a3c'], [52, '#a8433b'], [88, '#873350'], [130, '#6a2b5a'], [180, '#4d2453']],
    level: 0.35,
    crust: '#f2b03c', crustLit: '#ffe98c', crustDark: '#c0702a', crustDepth: 7,
    stone: '#e9a878',
    dirt: ['#f2b03c', '#a8433b']
  },
  ridges: {
    bands: [[0, '#d3e7f8'], [16, '#a9cbe8'], [34, '#7f9fc4'], [70, '#6584ad'], [112, '#506d98'], [165, '#405a84']],
    level: 0.2,
    crust: '#ffffff', crustLit: '#ffffff', crustDark: '#b6d4ef', crustDepth: 13,
    stone: '#a8c0dc',
    dirt: ['#ffffff', '#7f9fc4']
  },
  bunker: {
    bands: [[0, '#f3d58c'], [24, '#e3b968'], [52, '#c99a57'], [84, '#a98356'], [118, '#7f7a68'], [165, '#5b6a70']],
    level: 0.3,
    crust: '#f9e4a6', crustLit: '#fff6cf', crustDark: '#d9b264', crustDepth: 5,
    stone: '#e6dcc4',
    dirt: ['#f3d58c', '#b98f55']
  }
};

/** Height of a band's top edge at column x, before anything was dug. */
function bandLine(origin: number[], mean: number, soil: Soil, depth: number, x: number): number {
  const surface = origin[clamp(Math.round(x), 0, WIDTH - 1)];
  const y = surface * (1 - soil.level) + mean * soil.level + depth;
  return y + (noise(x / 46, depth + 7) - 0.5) * 13 + (noise(x / 11, depth + 9) - 0.5) * 3;
}

function buried(ctx: Ctx, arena: ArenaType, kind: number, x: number, y: number, flip: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.rotate((hash01(x, 5) - 0.5) * 0.6);
  ctx.lineWidth = 1;
  if (arena === 'hills' && kind === 0) {
    // A mole asleep in its burrow.
    ctx.fillStyle = '#4c3125';
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 12, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3a3f55';
    ctx.beginPath();
    ctx.ellipse(-2, 4, 11, 7, 0, 0, TAU);
    ctx.fill();
    disc(ctx, 8, 5, 5, '#474d68');
    disc(ctx, 13, 5.5, 1.8, '#ff9db0');
    ctx.fillStyle = '#ffc2b0';
    ctx.fillRect(2, 9, 5, 2.4);
    ctx.strokeStyle = '#14172a';
    ctx.beginPath();
    ctx.arc(8.5, 3, 1.5, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (arena === 'hills' && kind === 1) {
    // A crock of coins.
    ctx.fillStyle = '#6f3d28';
    ctx.beginPath();
    ctx.ellipse(0, 3, 9, 8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#8f5236';
    ctx.fillRect(-7, -6, 14, 4);
    for (const [cx, cy] of [[-4, -7], [0, -9], [4, -7], [1, -6]] as const) disc(ctx, cx, cy, 2.6, '#ffd54a');
    disc(ctx, 0, -9.4, 1.1, '#fff4b8');
  } else if (arena === 'canyon' && kind === 0) {
    // A long-toothed skull with the first bones of its neck.
    const bone = '#fff1d6';
    ctx.fillStyle = bone;
    ctx.beginPath();
    ctx.moveTo(-16, -8);
    ctx.quadraticCurveTo(-4, -15, 8, -7);
    ctx.lineTo(24, -3);
    ctx.lineTo(24, 2);
    ctx.lineTo(2, 3);
    ctx.lineTo(-10, 6);
    ctx.quadraticCurveTo(-20, 2, -16, -8);
    ctx.fill();
    poly(ctx, [[-8, 7], [3, 5], [22, 5], [21, 9], [2, 11], [-9, 11]], bone);
    ctx.fillStyle = '#7f2f2a';
    ctx.beginPath();
    ctx.ellipse(-4, -5, 4, 3.4, 0, 0, TAU);
    ctx.ellipse(15, -2.6, 2, 1, 0, 0, TAU);
    ctx.fill();
    for (let k = 0; k < 6; k++) poly(ctx, [[5 + k * 3.2, 2], [6.6 + k * 3.2, 5.6], [8 + k * 3.2, 2]], '#ffffff');
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = bone;
      ctx.beginPath();
      ctx.ellipse(-24 - k * 7, 2 + k * k * 0.5, 3, 4.6 - k * 0.3, 0.2, 0, TAU);
      ctx.fill();
    }
  } else if ((arena === 'canyon' && kind === 1) || (arena === 'bunker' && kind === 2)) {
    // An ammonite.
    disc(ctx, 0, 0, 10, '#fbe3bd');
    ctx.strokeStyle = '#a8603e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let a = 0; a < TAU * 2.4; a += 0.3) {
      const r = 1 + a * 0.62;
      if (a === 0) ctx.moveTo(r, 0);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
      ctx.lineTo(Math.cos(a + 0.15) * 10, Math.sin(a + 0.15) * 10);
    }
    ctx.stroke();
  } else if (arena === 'mesa' && kind === 0) {
    // A painted jar.
    ctx.fillStyle = '#ffb35c';
    ctx.beginPath();
    ctx.ellipse(0, 1, 9, 11, 0, 0, TAU);
    ctx.fill();
    ctx.fillRect(-4, -14, 8, 6);
    ctx.fillRect(-6, -16, 12, 3);
    ctx.strokeStyle = '#7a2b52';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, -2);
    for (let k = 1; k <= 6; k++) ctx.lineTo(-8 + k * 2.7, k % 2 ? 2 : -2);
    ctx.moveTo(-8, 5);
    ctx.lineTo(8, 5);
    ctx.stroke();
  } else if (arena === 'mesa' && kind === 1) {
    // An ants' nest: chambers on a crooked shaft.
    ctx.strokeStyle = '#4a1c3c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(3, -10);
    ctx.lineTo(-5, 4);
    ctx.lineTo(4, 18);
    ctx.stroke();
    ctx.fillStyle = '#4a1c3c';
    for (const [cx, cy, w] of [[9, -10, 9], [-13, 4, 10], [11, 17, 9]] as const) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, w, 4.6, 0, 0, TAU);
      ctx.fill();
      // Eggs and the ants tending them, along the chamber's floor.
      for (let k = 0; k < 5; k++) disc(ctx, cx - 5.4 + k * 2.7, cy + 2.6 - (k % 2) * 0.8, k % 2 ? 1.1 : 0.8, k % 2 ? '#e9b98f' : '#ff7d3c');
    }
  } else if (arena === 'ridges' && kind === 0) {
    // A mammoth, asleep in the ice since the last time it snowed this hard.
    ctx.fillStyle = 'rgba(214, 240, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 32, 21, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7c4b38';
    ctx.beginPath();
    ctx.ellipse(-5, 0, 16, 11, 0, 0, TAU);
    ctx.ellipse(12, -5, 8, 9, 0, 0, TAU);
    ctx.fill();
    for (const lx of [-17, -9, 1]) ctx.fillRect(lx, 5, 5, 11);
    ctx.strokeStyle = '#7c4b38';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(18, -4);
    ctx.quadraticCurveTo(24, 6, 18, 13);
    ctx.stroke();
    ctx.strokeStyle = '#fff7e2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(14, 2);
    ctx.quadraticCurveTo(19, 13, 28, 5);
    ctx.stroke();
    disc(ctx, 14, -6, 1.2, '#1d1f33');
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-24, -8);
    ctx.lineTo(-14, -15);
    ctx.moveTo(-25, -2);
    ctx.lineTo(-22, -5);
    ctx.stroke();
  } else if (arena === 'ridges') {
    // Crystals.
    for (const [a, h, tone] of [[-0.7, 14, '#79e0f2'], [0, 20, '#c1f5ff'], [0.6, 15, '#4fc3e6']] as const) {
      ctx.save();
      ctx.rotate(a);
      poly(ctx, [[-3.4, 4], [-3.4, -h + 5], [0, -h], [3.4, -h + 5], [3.4, 4]], tone);
      poly(ctx, [[0, 4], [0, -h], [3.4, -h + 5], [3.4, 4]], 'rgba(20, 70, 120, 0.25)');
      ctx.restore();
    }
  } else if (arena === 'bunker' && kind === 0) {
    // An anchor.
    ctx.strokeStyle = '#4b5d66';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(0, 13);
    ctx.moveTo(-7, -8);
    ctx.lineTo(7, -8);
    ctx.moveTo(-13, 3);
    ctx.quadraticCurveTo(-9, 14, 0, 14);
    ctx.quadraticCurveTo(9, 14, 13, 3);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -16, 3, 0, TAU);
    ctx.stroke();
  } else if (arena === 'bunker') {
    // A chest, one corner sprung.
    ctx.fillStyle = '#7a4526';
    ctx.fillRect(-13, -5, 26, 14);
    ctx.fillStyle = '#985a30';
    ctx.beginPath();
    ctx.moveTo(-13, -5);
    ctx.quadraticCurveTo(-13, -15, 0, -15);
    ctx.quadraticCurveTo(13, -15, 13, -5);
    ctx.fill();
    ctx.fillStyle = '#ffce3f';
    ctx.fillRect(-13, -6.4, 26, 2.6);
    ctx.fillRect(-9, -13, 2.6, 22);
    ctx.fillRect(6.4, -13, 2.6, 22);
    ctx.fillRect(-2.4, -7, 4.8, 6);
  } else {
    // A dog's bone.
    ctx.strokeStyle = '#fff3dc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.stroke();
    for (const [cx, cy] of [[-10, -2.6], [-10, 2.6], [10, -2.6], [10, 2.6]] as const) disc(ctx, cx, cy, 3.3, '#fff3dc');
  }
  ctx.restore();
}

/** The whole section, uncut: bands, stones, roots and buried things. */
export function paintSection(ctx: Ctx, arena: ArenaType, origin: number[]): void {
  if (!origin.length) return;
  const soil = SOILS[arena];
  let mean = 0;
  for (const y of origin) mean += y;
  mean /= origin.length;

  ctx.fillStyle = soil.bands[0][1];
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  soil.bands.forEach(([depth, color], i) => {
    if (!i) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x <= WIDTH; x += 4) ctx.lineTo(x, bandLine(origin, mean, soil, depth, x));
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.closePath();
    ctx.fill();
    // Each bed is lit along its top edge, which is what makes it a layer.
    ctx.strokeStyle = shadeColor(color, 1.18);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = 0; x <= WIDTH; x += 4) {
      const y = bandLine(origin, mean, soil, depth, x) + 1;
      if (x) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  });

  // Lenses of paler and darker earth, lying the way the beds lie.
  for (let i = 0; i < 130; i++) {
    const x = hash01(i, 63) * (WIDTH + 80) - 40;
    const depth = 14 + hash01(i, 64) ** 1.2 * 210;
    const half = 16 + hash01(i, 65) * 46;
    const thick = 1 + hash01(i, 66) * 2.4;
    ctx.fillStyle = i % 2 ? 'rgba(255, 236, 200, 0.13)' : 'rgba(46, 14, 26, 0.13)';
    ctx.beginPath();
    for (let k = 0; k <= 8; k++) ctx.lineTo(x - half + (half * k) / 4, bandLine(origin, mean, soil, depth, x - half + (half * k) / 4) - thick * Math.sin((k / 8) * Math.PI));
    for (let k = 8; k >= 0; k--) ctx.lineTo(x - half + (half * k) / 4, bandLine(origin, mean, soil, depth, x - half + (half * k) / 4) + thick * 0.8 * Math.sin((k / 8) * Math.PI));
    ctx.fill();
  }

  // Grit, light and dark.
  for (const [tone, salt] of [['rgba(255, 244, 220, 0.26)', 61], ['rgba(50, 20, 24, 0.2)', 67]] as const) {
    ctx.fillStyle = tone;
    for (let i = 0; i < 420; i++) {
      const s = 1 + hash01(i, salt + 2) * 1.6;
      ctx.fillRect(hash01(i, salt) * WIDTH, 135 + hash01(i, salt + 1) * 315, s * 1.5, s);
    }
  }
  // Stones: rough lumps bedded in the earth, lit along the top.
  for (let i = 0; i < 74; i++) {
    const x = hash01(i * 7 + 3, 71) * WIDTH;
    const y = origin[Math.floor(x)] + 20 + hash01(i * 3 + 11, 78) ** 1.4 * 200;
    const w = 2.6 + hash01(i, 73) ** 1.6 * 7.4;
    const h = w * (0.58 + hash01(i, 74) * 0.25);
    const tone = shadeColor(soil.stone, 0.72 + hash01(i, 76) * 0.24);
    const lump = (k: number, dx: number, dy: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let n = 0; n < 9; n++) {
        const a = (n / 9) * TAU + hash01(i, 75);
        const r = 0.84 + hash01(i * 9 + n, 77) * 0.28;
        ctx.lineTo(x + dx + Math.cos(a) * w * k * r, y + dy + Math.sin(a) * h * k * r);
      }
      ctx.closePath();
      ctx.fill();
    };
    lump(1.16, 0.4, 1, 'rgba(34, 16, 24, 0.5)');
    lump(1, 0, 0, shadeColor(tone, 0.66));
    lump(0.84, -w * 0.05, -h * 0.13, tone);
    lump(0.5, -w * 0.16, -h * 0.34, shadeColor(tone, 1.24));
  }
  if (arena === 'hills' || arena === 'mesa') {
    // Roots.
    ctx.strokeStyle = arena === 'hills' ? '#5b371f' : '#7d3230';
    for (let i = 0; i < 26; i++) {
      const x = 12 + i * 31 + hash01(i, 81) * 14;
      const y = origin[clamp(Math.round(x), 0, WIDTH - 1)] + 4;
      const reach = 14 + hash01(i, 82) * 26;
      const lean = (hash01(i, 83) - 0.5) * 24;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + lean, y + reach * 0.4, x + lean * 0.5, y + reach);
      ctx.moveTo(x + lean * 0.5, y + reach * 0.45);
      ctx.lineTo(x + lean * 1.5, y + reach * 0.8);
      ctx.stroke();
    }
  }
  // Buried things, each at its own depth and clear of the frame's foot. The first kind is the big find, and there is one of it.
  for (let i = 0; i < 6; i++) {
    const x = 70 + i * 132 + (hash01(i, 91) - 0.5) * 60;
    const y = origin[clamp(Math.round(x), 0, WIDTH - 1)] + 64 + hash01(i, 92) * 40;
    if (y > HEIGHT - 24 || (arena === 'bunker' && Math.abs(x - WIDTH / 2) < 50)) continue;
    buried(ctx, arena, i === 0 ? 0 : 1 + (i % 2), x, y, hash01(i, 93) < 0.5 ? -1 : 1);
  }
  ctx.fillStyle = vertical(ctx, 330, HEIGHT, [[0, 'rgba(30, 12, 40, 0)'], [1, 'rgba(30, 12, 40, 0.34)']]);
  ctx.fillRect(0, 330, WIDTH, HEIGHT - 330);
}

/** Calls `run` for every stretch of columns where `test` holds. */
function stretches(test: (x: number) => boolean, run: (from: number, to: number) => void): void {
  let from = -1;
  for (let x = 0; x <= WIDTH; x++) {
    const on = x < WIDTH && test(x);
    if (on && from < 0) from = x;
    if (!on && from >= 0) {
      if (x - from > 1) run(from, x - 1);
      from = -1;
    }
  }
}

function groundPath(ctx: Ctx, ground: number[]): void {
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT);
  for (let x = 0; x < WIDTH; x++) ctx.lineTo(x, ground[x]);
  ctx.lineTo(WIDTH, ground[WIDTH - 1]);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.closePath();
}

function surfaceLine(ctx: Ctx, ground: number[], from: number, to: number, dy: number): void {
  ctx.beginPath();
  for (let x = from; x <= to; x++) {
    if (x === from) ctx.moveTo(x, ground[x] + dy);
    else ctx.lineTo(x, ground[x] + dy);
  }
  if (to === WIDTH - 1) ctx.lineTo(WIDTH, ground[to] + dy);
}

/** Small growth on the surface. Everything stays under a tank's own height:
 *  a shell flies through it, so nothing here may look like cover. */
function growth(ctx: Ctx, arena: ArenaType, x: number, y: number, i: number): void {
  const roll = hash01(i, 101);
  const size = 0.8 + hash01(i, 102) * 0.5;
  if (arena === 'hills') {
    if (roll < 0.62) {
      const petal = ['#ffffff', '#ffd83d', '#ff6f91', '#b78bff'][i % 4];
      ctx.strokeStyle = '#2f8a3a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.6, y - 8 * size);
      ctx.stroke();
      for (let k = 0; k < 5; k++) disc(ctx, x + 0.6 + Math.cos((k / 5) * TAU) * 1.7, y - 8.5 * size + Math.sin((k / 5) * TAU) * 1.7, 1.25, petal);
      disc(ctx, x + 0.6, y - 8.5 * size, 1, petal === '#ffd83d' ? '#e98a1f' : '#ffc928');
    } else if (roll < 0.85) {
      disc(ctx, x - 4, y - 2, 4.6 * size, '#2f8a3a');
      disc(ctx, x + 4, y - 2, 4.4 * size, '#3c9c40');
      disc(ctx, x, y - 4.5, 5 * size, '#56b648');
      for (let k = 0; k < 4; k++) disc(ctx, x - 5 + k * 3.4, y - 3 - (k % 2) * 3, 0.9, '#ff5a6e');
    } else {
      ctx.fillStyle = '#fff4e0';
      ctx.fillRect(x - 1.4, y - 5, 2.8, 5.5);
      ctx.fillStyle = '#f0503c';
      ctx.beginPath();
      ctx.arc(x, y - 4.6, 4.6, Math.PI, 0);
      ctx.fill();
      disc(ctx, x - 1.8, y - 6.6, 0.9, '#ffffff');
      disc(ctx, x + 1.8, y - 6, 0.8, '#ffffff');
    }
  } else if (arena === 'canyon') {
    if (roll < 0.4) {
      ctx.fillStyle = '#4f9a52';
      ctx.beginPath();
      ctx.roundRect(x - 3, y - 12 * size, 6, 12 * size + 2, 3);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x + 3, y - 9 * size, 4, 5, 2);
      ctx.fill();
      ctx.fillStyle = '#83cf6b';
      ctx.fillRect(x - 1.6, y - 11 * size, 1.1, 10 * size);
      disc(ctx, x, y - 12.4 * size, 1.9, '#ff6fa5');
    } else if (roll < 0.7) {
      poly(ctx, [[x - 8, y + 1], [x - 5, y - 6 * size], [x + 2, y - 7 * size], [x + 8, y + 1]], '#c7633a');
      poly(ctx, [[x - 5, y - 6 * size], [x + 2, y - 7 * size], [x + 1, y - 3], [x - 4, y - 2]], '#ffc78a');
    } else {
      ctx.strokeStyle = '#a6803a';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let k = -3; k <= 3; k++) {
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + k * 1.2, y - 6, x + k * 2.6, y - 8 * size + Math.abs(k));
      }
      ctx.stroke();
    }
  } else if (arena === 'mesa') {
    ctx.lineWidth = 1.2;
    for (const [tone, spread] of [['#b0622a', 1], ['#ffd45c', 0.7]] as const) {
      ctx.strokeStyle = tone;
      ctx.beginPath();
      for (let k = -5; k <= 5; k++) {
        const tall = (5 + hash01(i * 11 + k, 106) * 7) * size;
        ctx.moveTo(x + k * 1.5, y + 1);
        ctx.quadraticCurveTo(x + k * 1.6, y - tall * 0.7, x + k * 2 * spread + 3, y - tall);
      }
      ctx.stroke();
    }
    if (roll > 0.72) poly(ctx, [[x + 8, y + 1], [x + 10, y - 9], [x + 13, y - 12], [x + 16, y - 6], [x + 18, y + 1]], '#a5452f');
  } else if (arena === 'ridges') {
    if (roll < 0.5) {
      poly(ctx, [[x - 8, y + 2], [x - 6, y - 5 * size], [x + 1, y - 8 * size], [x + 7, y - 3], [x + 9, y + 2]], '#6c8bb3');
      poly(ctx, [[x - 6, y - 5 * size], [x + 1, y - 8 * size], [x + 7, y - 3], [x + 2, y - 4], [x - 2, y - 3]], '#ffffff');
    } else {
      for (let k = 0; k < 2; k++) {
        poly(ctx, [[x - 6 + k * 2, y - k * 5 + 1], [x, y - 8 - k * 5], [x + 6 - k * 2, y - k * 5 + 1]], '#2f7468');
        poly(ctx, [[x - 2.6, y - 4.4 - k * 5], [x, y - 8.6 - k * 5], [x + 2.8, y - 4 - k * 5]], '#ffffff');
      }
    }
  } else if (roll < 0.66) {
    ctx.lineWidth = 1.2;
    for (const [tone, salt] of [['#5d8f4a', 104], ['#a9c95c', 105]] as const) {
      ctx.strokeStyle = tone;
      ctx.beginPath();
      for (let k = -3; k <= 3; k++) {
        ctx.moveTo(x + k, y + 1);
        ctx.quadraticCurveTo(x + k * 1.2 + 1, y - 7 * size, x + k * 2 + 5, y - (8 + hash01(i * 7 + k, salt) * 5) * size);
      }
      ctx.stroke();
    }
  } else if (roll < 0.84) {
    disc(ctx, x, y - 1, 3.4, '#ff8f70');
    for (let k = 0; k < 5; k++) disc(ctx, x + Math.cos((k / 5) * TAU - 1.57) * 4, y - 1.4 + Math.sin((k / 5) * TAU - 1.57) * 3.4, 1.6, '#ff8f70');
    disc(ctx, x, y - 1.6, 1.2, '#ffd0bd');
  } else {
    ctx.fillStyle = '#b79a78';
    ctx.beginPath();
    ctx.roundRect(x - 11, y - 3.4, 22, 4.4, 2);
    ctx.fill();
    ctx.fillStyle = '#e4cfae';
    ctx.fillRect(x - 9, y - 3, 17, 1.2);
  }
}

/** The bunker arena's pillar: poured concrete no shell can cut. */
function pillar(ctx: Ctx, ground: number[], from: number, to: number): void {
  const top = ground[from];
  const w = to - from + 1;
  const g = ctx.createLinearGradient(from, 0, from + w, 0);
  g.addColorStop(0, '#dfe3da');
  g.addColorStop(0.45, '#b9c1bd');
  g.addColorStop(1, '#7d8b8f');
  ctx.fillStyle = g;
  ctx.fillRect(from, top, w, HEIGHT - top);
  // Lifts of the pour, and the tie holes left in each.
  for (let y = top + 34; y < HEIGHT; y += 30) {
    ctx.fillStyle = 'rgba(52, 66, 74, 0.45)';
    ctx.fillRect(from, y, w, 1.4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillRect(from, y + 1.4, w, 1);
    for (const u of [0.18, 0.82]) disc(ctx, from + w * u, y + 14, 1.4, 'rgba(52, 66, 74, 0.6)');
  }
  // Rust running from the reinforcement.
  for (let k = 0; k < 7; k++) {
    const x = from + 4 + hash01(k, 111) * (w - 8);
    const y = top + 14 + hash01(k, 112) * 120;
    ctx.fillStyle = 'rgba(190, 96, 44, 0.34)';
    ctx.fillRect(x, y, 1.8, 12 + hash01(k, 113) * 22);
  }
  // Two firing slits under brows.
  for (const y of [top + 22, top + 74]) {
    ctx.fillStyle = '#26323a';
    ctx.fillRect(from + 9, y, w - 18, 7);
    ctx.fillStyle = '#eef1e8';
    ctx.fillRect(from + 6, y - 3, w - 12, 3);
    ctx.fillStyle = 'rgba(255, 220, 120, 0.75)';
    ctx.fillRect(from + w / 2 + 2, y + 2, 7, 3);
  }
  // A capping slab, striped so it reads as something to shoot over.
  ctx.fillStyle = '#ffcf3a';
  ctx.fillRect(from, top, w, 8);
  ctx.save();
  ctx.beginPath();
  ctx.rect(from, top, w, 8);
  ctx.clip();
  for (let k = -1; k < 8; k++) poly(ctx, [[from + k * 10, top + 8], [from + k * 10 + 5, top + 8], [from + k * 10 + 11, top], [from + k * 10 + 6, top]], '#2c343a');
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.fillRect(from, top, w, 1.4);
  ctx.strokeStyle = '#3c4a52';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(from, HEIGHT);
  ctx.lineTo(from, top);
  ctx.lineTo(from + w, top);
  ctx.lineTo(from + w, HEIGHT);
  ctx.stroke();
}

export interface Field {
  arena: ArenaType;
  ground: number[];
  /** The ground as the round rolled it, before any shell landed. */
  origin: number[];
  solid: boolean[];
  scars: readonly Scar[];
  /** Columns the tanks started on, kept clear of growth. */
  keepClear: readonly number[];
}

/**
 * The ground as it stands: the section cut to the current surface, crust where
 * nothing has dug, burnt earth where something has. Expects to be painted onto
 * a transparent layer, because the soot is laid on with `source-atop` so it
 * darkens the ground and never the sky behind it.
 */
export function paintGround(ctx: Ctx, field: Field, section: (ctx: Ctx) => void): void {
  const { arena, ground, origin, solid, scars, keepClear } = field;
  if (!ground.length) return;
  const soil = SOILS[arena];
  const dug = (x: number) => ground[x] - origin[x] > 0.6;
  const crusted = (x: number) => !dug(x) && !solid[x];

  ctx.save();
  groundPath(ctx, ground);
  ctx.clip();
  section(ctx);
  // Heat has gone some way into the walls of every crater.
  stretches(x => dug(x) && !solid[x], (from, to) => {
    ctx.lineJoin = 'round';
    for (const [width, tone] of [[34, 'rgba(48, 20, 22, 0.16)'], [20, 'rgba(44, 18, 20, 0.3)'], [9, 'rgba(36, 16, 20, 0.62)']] as const) {
      ctx.strokeStyle = tone;
      ctx.lineWidth = width;
      surfaceLine(ctx, ground, from, to, 0);
      ctx.stroke();
    }
    // Glazed, cracked skin on the crater floor.
    ctx.strokeStyle = 'rgba(255, 170, 96, 0.55)';
    ctx.lineWidth = 1.2;
    surfaceLine(ctx, ground, from, to, 4.4);
    ctx.setLineDash([3, 7, 9, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  });
  ctx.restore();

  stretches(crusted, (from, to) => {
    // The crust: a dark lip, the body, and the edge the light catches.
    const deep = (x: number) => soil.crustDepth * (0.72 + noise(x / 7, 31) * 0.75);
    for (const [extra, tone] of [[3, soil.crustDark], [0, soil.crust]] as const) {
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.moveTo(from, ground[from] - 0.6);
      for (let x = from; x <= to; x++) ctx.lineTo(x, ground[x] - 0.6);
      const end = to === WIDTH - 1 ? WIDTH : to;
      for (let x = end; x >= from; x -= 2) ctx.lineTo(x, ground[Math.min(x, to)] + deep(x) + extra);
      ctx.closePath();
      ctx.fill();
    }
    if (arena === 'hills') {
      // Blades, dark behind and light in front.
      for (const [tone, salt, tall] of [[soil.crustDark, 35, 6.5], [soil.crust, 36, 5.5], [soil.crustLit, 37, 4]] as const) {
        ctx.strokeStyle = tone;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let x = from + 1; x < to; x += 3) {
          const lean = (hash01(x, salt) - 0.5) * 4;
          ctx.moveTo(x, ground[x] + 1.5);
          ctx.lineTo(clamp(x + lean, from, to), ground[x] - tall * (0.35 + hash01(x, salt + 5) * 0.65));
        }
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = soil.crustLit;
      ctx.lineWidth = arena === 'ridges' ? 3.4 : 2.4;
      surfaceLine(ctx, ground, from, to, 0.4);
      ctx.stroke();
      if (arena === 'ridges') {
        ctx.fillStyle = '#ffffff';
        for (let x = from + 4; x < to; x += 9) {
          ctx.fillRect(x, ground[x] + 5 + hash01(x, 38) * 5, 1.6, 1.6);
        }
      }
    }
  });

  for (let i = 0, x = 6; x < WIDTH - 6; i++, x += 13 + hash01(i, 103) * 26) {
    const xi = Math.round(x);
    if (!crusted(xi - 4) || !crusted(xi) || !crusted(xi + 4)) continue;
    if (keepClear.some(t => Math.abs(t - xi) < 34)) continue;
    if (Math.abs(ground[Math.min(WIDTH - 1, xi + 5)] - ground[Math.max(0, xi - 5)]) > 14) continue;
    growth(ctx, arena, xi, ground[xi], i);
  }

  stretches(x => solid[x], (from, to) => pillar(ctx, ground, from, to));

  // Soot thrown out past each crater's rim, and the lumps it left there.
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  scars.forEach((scar, n) => {
    const reach = scar.r * 1.75;
    const soot = ctx.createRadialGradient(scar.x, scar.y, scar.r * 0.35, scar.x, scar.y, reach);
    soot.addColorStop(0, 'rgba(34, 16, 22, 0.7)');
    soot.addColorStop(0.5, 'rgba(34, 16, 22, 0.42)');
    soot.addColorStop(1, 'rgba(34, 16, 22, 0)');
    ctx.fillStyle = soot;
    ctx.fillRect(scar.x - reach, scar.y - reach, reach * 2, reach * 2);
    ctx.strokeStyle = 'rgba(30, 14, 20, 0.38)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * TAU + hash01(k, n + 200) * 0.3;
      const far = scar.r * (1.2 + hash01(k, n + 210) * 0.65);
      ctx.moveTo(scar.x + Math.cos(a) * scar.r * 0.8, scar.y + Math.sin(a) * scar.r * 0.8);
      ctx.lineTo(scar.x + Math.cos(a) * far, scar.y + Math.sin(a) * far);
    }
    ctx.stroke();
  });
  ctx.restore();
  scars.forEach((scar, n) => {
    for (let k = 0; k < 9; k++) {
      const side = k % 2 ? 1 : -1;
      const x = Math.round(scar.x + side * scar.r * (0.75 + hash01(k, n + 220) * 0.65));
      if (x < 2 || x > WIDTH - 3 || solid[x]) continue;
      const s = 1.4 + hash01(k, n + 230) * 2.4;
      disc(ctx, x, ground[x] - s * 0.4, s, k % 3 ? shadeColor(soil.dirt[1], 0.62) : soil.dirt[1]);
      disc(ctx, x - s * 0.2, ground[x] - s * 0.8, s * 0.45, soil.bands[1][1]);
    }
  });
}
