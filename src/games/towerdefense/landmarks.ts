/** What stands on the field and is not a tower: woods, lanterns, portal, keep. */
import { hash01 } from '../engine';
import { INK, TAU, light, mix, oval, poly, rgba, sprite, type Ctx, type Sprite } from './paint';

/** A shadow thrown down and to the left, away from the moon. */
export function castShadow(c: Ctx, x: number, y: number, width: number, reach: number, alpha = 0.38) {
  c.fillStyle = `rgba(4, 10, 20, ${alpha})`;
  c.beginPath();
  c.ellipse(x - reach * 0.42, y + reach * 0.2, reach * 0.5 + width * 0.5, width * 0.42, -0.44, 0, TAU);
  c.fill();
}

// --- Woods ----------------------------------------------------------------

function pine(seed: number, tall: number): Sprite {
  return sprite(46, 62, 23, 56, c => {
    c.fillStyle = '#241a1c';
    poly(c, [[-1.6, 0.6], [1.7, 0.6], [0.7, -tall * 0.7], [-0.5, -tall * 0.7]]);
    c.fill();
    // Whorl over whorl of drooping boughs, each one fingers of needles: shade
    // first, then the moonlit ends on the right.
    const whorls = 9;
    for (let w = 0; w < whorls; w++) {
      const f = w / (whorls - 1);
      const y = -tall * (0.13 + f * 0.8);
      const span = tall * 0.31 * (1 - f) ** 0.82 + 1.3;
      const boughs = Math.round(13 - f * 6);
      for (let pass = 0; pass < 2; pass++) {
        for (let b = 0; b < boughs; b++) {
          const a = (b + hash01(b + w * 17, seed)) / boughs;
          const side = Math.cos(a * Math.PI);
          const x = side * span * (0.8 + hash01(b, seed + w) * 0.3);
          const droop = span * 0.34 + Math.sin(a * Math.PI) * span * 0.3 + hash01(b, seed + 40 + w) * 1.4;
          if (pass && side < -0.25) continue;
          const lit = pass ? 0.35 + side * 0.4 + f * 0.2 : 0;
          c.strokeStyle = pass ? mix('#1f4a43', '#7fb3a4', lit * (0.6 + hash01(b, seed + 70 + w) * 0.6)) : mix('#0d211f', '#17383a', hash01(b, seed + 9 + w));
          c.lineWidth = (pass ? 0.75 : 2.5) * (1 - f * 0.45);
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(x * (pass ? 0.4 : 0.05), y - span * 0.12);
          c.quadraticCurveTo(x * 0.7, y + droop * 0.25, x, y + droop);
          c.stroke();
        }
      }
    }
    c.strokeStyle = '#5f9488';
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(0, -tall * 0.92);
    c.lineTo(0.2, -tall - 1);
    c.stroke();
  });
}

function deadTree(seed: number): Sprite {
  return sprite(46, 50, 23, 45, c => {
    c.lineCap = 'round';
    const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      const nx = x + Math.cos(a) * len;
      const ny = y + Math.sin(a) * len;
      const bx = (x + nx) / 2 + (hash01(depth * 7 + Math.floor(len * 10), seed) - 0.5) * len * 0.4;
      for (const [width, color, dx] of [[w + 1, INK, 0], [w, '#3b3a47', 0], [w * 0.4, '#8791a8', w * 0.24]] as const) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(x + dx, y);
        c.quadraticCurveTo(bx + dx, (y + ny) / 2, nx + dx, ny);
        c.stroke();
      }
      if (depth === 0) return;
      const n = 2 + (hash01(depth, seed + 3) > 0.5 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        branch(nx, ny, a + (i - (n - 1) / 2) * 0.85 + (hash01(i + depth * 5, seed + 4) - 0.5) * 0.5, len * 0.66, w * 0.58, depth - 1);
      }
    };
    branch(0, 0, -Math.PI / 2 - 0.1, 14, 3.4, 3);
  });
}

function boulder(seed: number, size: number): Sprite {
  return sprite(30, 24, 15, 18, c => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const r = size * (0.8 + hash01(i, seed) * 0.35);
      pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.66 - size * 0.42]);
    }
    c.fillStyle = '#39445a';
    poly(c, pts);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 0.8;
    c.stroke();
    c.save();
    c.clip();
    // Planes: a top the moon sees, a right cheek half lit, moss on the shoulder.
    c.fillStyle = '#8c9cb8';
    poly(c, [[-size * 0.5, -size * 1.02], [size * 0.7, -size * 1.1], [size * 0.62, -size * 0.62], [-size * 0.1, -size * 0.55]]);
    c.fill();
    c.fillStyle = '#5f6e8a';
    poly(c, [[size * 0.62, -size * 0.62], [size * 1.3, -size * 0.8], [size * 1.2, size * 0.3], [size * 0.3, size * 0.4], [-size * 0.1, -size * 0.55]]);
    c.fill();
    c.fillStyle = 'rgba(86, 138, 98, 0.85)';
    for (let i = 0; i < 7; i++) oval(c, -size * 0.75 + hash01(i, seed + 5) * size * 0.9, -size * 0.95 + hash01(i, seed + 6) * size * 0.4, 1.7, 0.9);
    c.restore();
  });
}

function fern(seed: number): Sprite {
  return sprite(26, 20, 13, 15, c => {
    c.lineCap = 'round';
    for (let i = 0; i < 15; i++) {
      const a = -Math.PI * (0.06 + (i / 14) * 0.88);
      const len = 7 + hash01(i, seed) * 5;
      const lit = Math.cos(a) * 0.5 + 0.5;
      c.strokeStyle = mix('#183a37', '#6ea58a', lit * (0.4 + hash01(i, seed + 1) * 0.6));
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(Math.cos(a) * len * 0.6, Math.sin(a) * len * 0.85 - 1, Math.cos(a) * len, Math.sin(a) * len * 0.55 + 1);
      c.stroke();
    }
    if (hash01(seed, 9) < 0.5) {
      c.fillStyle = '#e06a7c';
      for (let i = 0; i < 5; i++) oval(c, (hash01(i, seed + 2) - 0.5) * 13, -2 - hash01(i, seed + 3) * 5, 0.9, 0.9);
    }
  });
}

const PINES = [pine(11, 40), pine(23, 47), pine(37, 34), pine(53, 43)];
const SAPLINGS = [pine(61, 23), pine(67, 27)];
const DEAD = [deadTree(5), deadTree(19)];
const ROCKS = [boulder(3, 7), boulder(9, 5), boulder(17, 9)];
const FERNS = [fern(2), fern(8), fern(14)];

export interface Plant {
  /** Where its foot is, in tiles. */
  tx: number;
  ty: number;
  art: Sprite;
  shadow: number;
  /** Pixels its crown moves in the wind; 0 for stone. */
  sway: number;
  beat: number;
}

/** What grows on a tile out of reach of the road; `open` keeps it low so it hides no plot behind it. */
export function plantsFor(x: number, y: number, tile: number, open: boolean): Plant[] {
  const list: Plant[] = [];
  const n = open ? (hash01(tile, 401) < 0.62 ? 1 : 0) : 1 + Math.floor(hash01(tile, 401) * 2.2);
  for (let i = 0; i < n; i++) {
    const k = tile * 5 + i;
    const roll = hash01(k, 402);
    const pick = <T>(of: T[]) => of[Math.floor(hash01(k, 403) * of.length)];
    const tx = x + 0.16 + hash01(k, 404) * 0.68;
    const ty = y + 0.16 + hash01(k, 405) * 0.68;
    const beat = hash01(k, 406) * TAU;
    if (roll < (open ? 0.3 : 0.66)) list.push({ tx, ty, art: pick(open ? SAPLINGS : PINES), shadow: open ? 11 : 20, sway: open ? 0.7 : 1.2, beat });
    else if (roll < (open ? 0.3 : 0.74)) list.push({ tx, ty, art: pick(DEAD), shadow: 15, sway: 0, beat });
    else if (roll < 0.87) list.push({ tx, ty, art: pick(FERNS), shadow: 5, sway: 0.5, beat });
    else list.push({ tx, ty, art: pick(ROCKS), shadow: 7, sway: 0, beat });
  }
  return list.sort((a, b) => a.tx + a.ty - b.tx - b.ty);
}

// --- Lanterns ---------------------------------------------------------------

const post = sprite(16, 30, 6, 27, c => {
  c.lineCap = 'round';
  c.strokeStyle = INK;
  c.lineWidth = 2.6;
  const path = () => {
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -19);
    c.quadraticCurveTo(0, -23, 4.5, -22.5);
    c.stroke();
  };
  path();
  c.strokeStyle = '#4c5266';
  c.lineWidth = 1.3;
  path();
  c.strokeStyle = '#9aa6c0';
  c.lineWidth = 0.4;
  c.beginPath();
  c.moveTo(0.4, -1);
  c.lineTo(0.4, -19);
  c.stroke();
  c.fillStyle = INK;
  poly(c, [[2.2, -20], [7, -20], [6.4, -13.4], [2.8, -13.4]]);
  c.fill();
  c.fillStyle = '#ffd98a';
  poly(c, [[3, -19.2], [6.2, -19.2], [5.8, -14.2], [3.4, -14.2]]);
  c.fill();
  c.fillStyle = '#fffbe8';
  oval(c, 4.6, -16.2, 0.9, 1.6);
  c.fillStyle = INK;
  poly(c, [[1.6, -19.8], [4.6, -22.4], [7.6, -19.8]]);
  c.fill();
});

export function drawLamp(c: Ctx, x: number, y: number, t: number, i: number) {
  castShadow(c, x, y, 2.4, 9, 0.3);
  post.draw(c, x, y);
  const waver = 0.9 + 0.1 * Math.sin(t * 9 + i * 1.7) * Math.sin(t * 4.3 + i);
  light(c, x + 4.6, y - 16.5, 15, 15, '#ffb65c', 0.75 * waver);
}

// --- Stonework ---------------------------------------------------------------

export interface Stone {
  /** The stone in shade, in the half light and facing the moon. */
  dark: string;
  mid: string;
  lit: string;
  moss?: number;
}
export const FIELD_STONE: Stone = { dark: '#2b3145', mid: '#59617a', lit: '#a3aec6', moss: 0.12 };
export const BLACK_STONE: Stone = { dark: '#211f30', mid: '#46425a', lit: '#8984a2' };

/** How much moonlight a wall facing angle `a` round a drum gets (0 = right). */
const catchLight = (a: number) => Math.max(0, Math.min(1, 0.36 + Math.cos(a) * 0.62 - Math.sin(a) * 0.1));

/**
 * A round wall laid stone by stone between two heights, from radius `r0` at
 * the foot to `r1` at the head. Every stone has its own tone, a lit top edge
 * and a joint.
 */
export function drum(c: Ctx, y0: number, y1: number, r0: number, r1: number, stone: Stone, seed: number, course = 3.4) {
  const rows = Math.max(1, Math.round((y0 - y1) / course));
  // The mortar shows wherever a stone does not.
  c.fillStyle = mix(stone.dark, INK, 0.55);
  c.beginPath();
  c.ellipse(0, y0, r0 + 0.5, (r0 + 0.5) * 0.5, 0, 0, Math.PI);
  c.lineTo(-r1 - 0.5, y1);
  c.ellipse(0, y1, r1 + 0.5, (r1 + 0.5) * 0.5, 0, Math.PI, 0, true);
  c.closePath();
  c.fill();
  for (let row = 0; row < rows; row++) {
    const at = (k: number) => {
      const f = (row + k) / rows;
      return { y: y0 + (y1 - y0) * f, r: r0 + (r1 - r0) * f };
    };
    const low = at(0.06);
    const high = at(0.94);
    const n = Math.max(4, Math.round((r0 * Math.PI) / 5.2));
    for (let i = -1; i < n; i++) {
      const jog = (row % 2) * 0.5 + (hash01(i + row * 13, seed) - 0.5) * 0.28;
      const a0 = Math.max(0, ((i + jog + 0.05) / n) * Math.PI);
      const a1 = Math.min(Math.PI, ((i + jog + 0.95) / n) * Math.PI);
      if (a1 - a0 < 0.05) continue;
      const mid = (a0 + a1) / 2;
      const l = catchLight(mid);
      const k = i + row * 31;
      const base = l < 0.5 ? mix(stone.dark, stone.mid, l * 2) : mix(stone.mid, stone.lit, l * 2 - 1);
      const mossy = stone.moss && hash01(k, seed + 2) < stone.moss * (row === 0 ? 3 : 1);
      const tone = mix(base, mossy ? '#4d7a58' : hash01(k, seed + 1) < 0.5 ? INK : '#c4cbdc', mossy ? 0.6 : hash01(k, seed + 3) * 0.2);
      const p = (a: number, e: { y: number; r: number }) => [Math.cos(a) * e.r, e.y + Math.sin(a) * e.r * 0.5] as const;
      c.fillStyle = tone;
      poly(c, [p(a0, low), p(mid, low), p(a1, low), p(a1, high), p(mid, high), p(a0, high)]);
      c.fill();
      c.strokeStyle = mix(tone, '#dfe7f7', 0.16 + l * 0.34);
      c.lineWidth = 0.45;
      c.beginPath();
      c.moveTo(...p(a0, high));
      c.lineTo(...p(mid, high));
      c.lineTo(...p(a1, high));
      c.stroke();
    }
  }
}

/** The flagged floor inside a parapet, and its merlons, back row then front. */
export function parapet(c: Ctx, y: number, r: number, stone: Stone, n: number, high: number, floor = true) {
  if (floor) {
    c.fillStyle = mix(stone.dark, INK, 0.25);
    oval(c, 0, y, r, r * 0.5);
    c.fillStyle = mix(stone.mid, INK, 0.15);
    oval(c, 0.6, y - 0.2, r * 0.8, r * 0.4);
  }
  const merlon = (i: number) => {
    const a = ((i + 0.5) / n) * TAU;
    const half = (TAU / n) * 0.29;
    const p = (q: number, k: number, u: number) => [Math.cos(q) * r * k, y + Math.sin(q) * r * k * 0.5 - u] as const;
    const front = Math.sin(a) > -0.1;
    const l = front ? catchLight(a) : 0.2;
    const tone = l < 0.5 ? mix(stone.dark, stone.mid, l * 2) : mix(stone.mid, stone.lit, l * 2 - 1);
    c.fillStyle = INK;
    poly(c, [p(a - half * 1.15, 1.03, -0.4), p(a + half * 1.15, 1.03, -0.4), p(a + half * 1.15, 1.03, high + 0.5), p(a + half, 0.76, high + 0.5), p(a - half, 0.76, high + 0.5), p(a - half * 1.15, 1.03, high + 0.5)]);
    c.fill();
    c.fillStyle = front ? tone : mix(stone.dark, stone.mid, 0.35);
    poly(c, [p(a - half, 1, 0), p(a + half, 1, 0), p(a + half, 1, high), p(a - half, 1, high)]);
    c.fill();
    c.fillStyle = mix(stone.lit, '#eef3ff', 0.2);
    poly(c, [p(a - half, 1, high), p(a + half, 1, high), p(a + half, 0.79, high), p(a - half, 0.79, high)]);
    c.fill();
  };
  const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => Math.sin(((p + 0.5) / n) * TAU) - Math.sin(((q + 0.5) / n) * TAU));
  return {
    back: () => order.filter(i => Math.sin(((i + 0.5) / n) * TAU) <= 0).forEach(merlon),
    front: () => order.filter(i => Math.sin(((i + 0.5) / n) * TAU) > 0).forEach(merlon)
  };
}

/** A pointed window with light behind it. */
export function lancet(c: Ctx, x: number, y: number, w: number, h: number, glow: string, lean = 0) {
  const shape = (g: number) => {
    c.beginPath();
    c.moveTo(x - w / 2 - g, y + g - lean * (w / 2 + g));
    c.lineTo(x - w / 2 - g, y - h * 0.6 - lean * (w / 2 + g));
    c.quadraticCurveTo(x - w * 0.4 - g, y - h * 0.92, x, y - h - g);
    c.quadraticCurveTo(x + w * 0.4 + g, y - h * 0.92, x + w / 2 + g, y - h * 0.6 + lean * (w / 2 + g));
    c.lineTo(x + w / 2 + g, y + g + lean * (w / 2 + g));
    c.closePath();
    c.fill();
  };
  c.fillStyle = INK;
  shape(0.7);
  c.fillStyle = glow;
  shape(0);
  c.fillStyle = 'rgba(255, 255, 245, 0.7)';
  oval(c, x, y - h * 0.36, w * 0.24, h * 0.24);
}

/** A slate cone with courses of tiles, eaves and a lit side. */
function cone(c: Ctx, y: number, r: number, high: number, slate: Stone, seed: number) {
  c.fillStyle = INK;
  c.beginPath();
  c.moveTo(0, y - high - 1.4);
  c.lineTo(r + 0.9, y + 0.4);
  c.ellipse(0, y, r + 0.9, (r + 0.9) * 0.5, 0, 0, Math.PI);
  c.closePath();
  c.fill();
  const rows = Math.round(high / 2.4);
  for (let row = 0; row < rows; row++) {
    const f0 = row / rows;
    const f1 = Math.min(1, (row + 1.15) / rows);
    const n = Math.max(3, Math.round(r * 1.5 * (1 - f0 * 0.6)));
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI;
      const a1 = ((i + 1) / n) * Math.PI;
      const l = catchLight((a0 + a1) / 2);
      const base = l < 0.5 ? mix(slate.dark, slate.mid, l * 2) : mix(slate.mid, slate.lit, l * 2 - 1);
      const p = (a: number, f: number) => [Math.cos(a) * r * (1 - f), y - high * f + Math.sin(a) * r * (1 - f) * 0.5] as const;
      c.fillStyle = mix(base, INK, hash01(i + row * 19, seed) * 0.3 + (row % 2) * 0.05);
      poly(c, [p(a0, f0), p(a1, f0), p(a1, f1), p(a0, f1)]);
      c.fill();
    }
  }
}

// --- The keep ------------------------------------------------------------------

const SLATE: Stone = { dark: '#1a2740', mid: '#3c5682', lit: '#8fb2e0' };

const keepArt = sprite(76, 104, 38, 86, c => {
  // Rocky footing, so it stands in the ground and not on it.
  for (let i = 0; i < 16; i++) {
    const a = hash01(i, 501) * TAU;
    c.fillStyle = mix('#2f3a4c', '#6d7b93', Math.max(0, Math.cos(a)) * hash01(i, 502));
    oval(c, Math.cos(a) * 20, 1 + Math.sin(a) * 10, 3 + hash01(i, 503) * 2, 2);
  }
  const turret = (x: number, y: number, r: number, high: number, roof: number, seed: number) => {
    c.save();
    c.translate(x, y);
    drum(c, 0, -high, r, r * 0.94, FIELD_STONE, seed, 3);
    drum(c, -high, -high - 3, r * 0.96, r * 1.24, FIELD_STONE, seed + 1, 3);
    const crown = parapet(c, -high - 3, r * 1.24, FIELD_STONE, 8, 2.4);
    crown.back();
    if (roof) {
      drum(c, -high - 3, -high - 6, r * 0.78, r * 0.78, FIELD_STONE, seed + 2, 3);
      cone(c, -high - 6, r * 0.98, roof, SLATE, seed + 3);
    }
    crown.front();
    c.restore();
  };
  // A curtain wall between two turrets, as a flat run of dressed stone.
  const curtain = (x0: number, y0: number, x1: number, y1: number, high: number, l: number, seed: number) => {
    const rows = Math.round(high / 3.2);
    const n = 6;
    const at = (f: number, u: number) => [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f - u] as const;
    c.fillStyle = INK;
    poly(c, [at(0, 0), at(1, 0), at(1, high), at(0, high)]);
    c.fill();
    for (let row = 0; row < rows; row++) {
      for (let i = -1; i < n; i++) {
        const jog = (row % 2) * 0.5;
        const a = Math.max(0, (i + jog + 0.05) / n);
        const b = Math.min(1, (i + jog + 0.95) / n);
        if (b - a < 0.04) continue;
        const u0 = ((row + 0.08) / rows) * high;
        const u1 = ((row + 0.92) / rows) * high;
        const k = i + row * 17;
        c.fillStyle = mix(l < 0.5 ? mix(FIELD_STONE.dark, FIELD_STONE.mid, l * 2) : mix(FIELD_STONE.mid, FIELD_STONE.lit, l * 2 - 1), hash01(k, seed) < 0.5 ? INK : '#c4cbdc', hash01(k, seed + 1) * 0.2);
        poly(c, [at(a, u0), at(b, u0), at(b, u1), at(a, u1)]);
        c.fill();
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = 0.1 + i * 0.22;
      c.fillStyle = INK;
      poly(c, [at(a - 0.02, high - 0.5), at(a + 0.14, high - 0.5), at(a + 0.14, high + 3.4), at(a - 0.02, high + 3.4)]);
      c.fill();
      c.fillStyle = mix(FIELD_STONE.mid, FIELD_STONE.lit, l);
      poly(c, [at(a, high), at(a + 0.12, high), at(a + 0.12, high + 2.8), at(a, high + 2.8)]);
      c.fill();
    }
  };
  turret(0, -9.5, 4.4, 24, 0, 510);
  // The great tower rises from the middle of the ward.
  c.save();
  c.translate(0.5, -3.5);
  drum(c, 2, -37, 9.4, 8.6, FIELD_STONE, 520, 3.4);
  lancet(c, 4.4, -24, 2.4, 6, '#ffc561', 0.16);
  lancet(c, -2.6, -29, 2.2, 5.4, '#ffb04a');
  drum(c, -37, -41, 8.8, 11, FIELD_STONE, 521, 2.2);
  const crown = parapet(c, -41, 11, FIELD_STONE, 11, 3.2);
  crown.back();
  drum(c, -41, -46, 6.6, 6.6, FIELD_STONE, 522, 2.6);
  cone(c, -46, 8, 17, SLATE, 523);
  crown.front();
  c.restore();
  turret(-19, 0, 4.8, 21, 10, 530);
  curtain(-19, 0.6, 0, 10.4, 16, 0.24, 540);
  curtain(0, 10.4, 19, 0.6, 16, 0.86, 550);
  turret(19, 0, 4.8, 21, 10, 560);
  turret(0, 9.5, 5.2, 22, 11, 570);
  // A lit window in each curtain and the garrison's green cloth.
  lancet(c, -9.6, 0.4, 2, 5, '#ffb04a', 0.5);
  lancet(c, 11.4, -0.6, 2, 5, '#ffc561', -0.5);
  for (const [x, y, s] of [[-13.6, -9.6, 0.5], [6.6, -4.4, -0.5]] as const) {
    c.fillStyle = INK;
    poly(c, [[x - 0.6, y - 0.8], [x + 4.4, y - 0.8 + s * 5], [x + 4.4, y + 9 + s * 5], [x + 1.9, y + 7.4 + s * 2.5], [x - 0.6, y + 9]]);
    c.fill();
    c.fillStyle = s > 0 ? '#1f7a49' : '#3cc275';
    poly(c, [[x, y], [x + 3.8, y + s * 3.8], [x + 3.8, y + 7.4 + s * 3.8], [x + 1.9, y + 6 + s * 1.9], [x, y + 7.4]]);
    c.fill();
    c.fillStyle = '#e9f7d4';
    oval(c, x + 1.9, y + 3 + s * 1.9, 0.9, 1.1);
  }
});

export function drawKeep(c: Ctx, x: number, y: number, t: number, breach: number) {
  castShadow(c, x, y + 4, 40, 46, 0.4);
  light(c, x, y + 4, 62, 32, '#e08a3c', 0.34);
  keepArt.draw(c, x, y);
  light(c, x + 5, y - 30, 12, 12, '#ffb65c', 0.5);
  light(c, x - 2, y - 35, 10, 10, '#ffb65c', 0.4);
  // The banner on the great tower.
  const px = x + 0.5;
  const top = y - 78;
  c.strokeStyle = '#c9d4ea';
  c.lineWidth = 0.9;
  c.beginPath();
  c.moveTo(px, y - 65);
  c.lineTo(px, top);
  c.stroke();
  const ripple = (u: number) => Math.sin(t * 5 - u * 4.2) * 1.5 * u;
  const edge = (drop: number, grow: number) => {
    c.beginPath();
    for (let i = 0; i <= 6; i++) c.lineTo(px + (i / 6) * (14 + grow), top + drop - grow + ripple(i / 6) + (i / 6) * 1.2);
    c.lineTo(px + 10.5, top + 3.6 + ripple(0.75) + 0.9);
    for (let i = 6; i >= 0; i--) c.lineTo(px + (i / 6) * (14 + grow), top + 7.4 + grow + ripple(i / 6) - (i / 6) * 0.4);
    c.closePath();
    c.fill();
  };
  c.fillStyle = INK;
  edge(0, 0.7);
  c.fillStyle = '#3cc275';
  edge(0, 0);
  c.fillStyle = 'rgba(12, 60, 40, 0.35)';
  c.fillRect(px, top + 5.4, 10, 1.6);
  if (breach > 0) {
    light(c, x, y - 14, 70, 60, '#ff3b2e', Math.min(1, breach * 2.4));
    light(c, x, y + 6, 56, 28, '#ff6a3c', Math.min(1, breach * 2));
  }
}

// --- The portal --------------------------------------------------------------------

/**
 * The gate stands across the road, so its plane runs up the screen to the left:
 * `gate(s, u)` is a point `s` along the sill (0 in the middle) and `u` up.
 */
const gate = (s: number, u: number) => [s * -0.894, s * 0.447 - u] as const;

const gateArt = (front: boolean) =>
  sprite(64, 74, 32, 56, c => {
    const pillar = (s: number, high: number, seed: number) => {
      const wide = 4.6;
      const deep = [-5.6, -2.8] as const;
      const rows = Math.round(high / 4.6);
      for (let row = 0; row < rows; row++) {
        const u0 = (row / rows) * high;
        const u1 = ((row + 1) / rows) * high;
        const g = 0.35 + hash01(row, seed) * 0.5;
        const [ax, ay] = gate(s - wide - g, u0);
        const [bx, by] = gate(s + wide + g, u0);
        const h = u1 - u0;
        c.fillStyle = INK;
        poly(c, [[ax + 0.6, ay + 0.6], [bx - 0.6, by + 0.6], [bx + deep[0], by + deep[1]], [bx + deep[0], by - h + deep[1] - 0.5], [ax + deep[0], ay - h + deep[1] - 0.5], [ax + 0.6, ay - h - 0.4]]);
        c.fill();
        const tone = mix(BLACK_STONE.mid, BLACK_STONE.lit, 0.25 + hash01(row, seed + 1) * 0.35);
        c.fillStyle = tone;
        poly(c, [[ax, ay], [bx, by], [bx, by - h + 0.6], [ax, ay - h + 0.6]]);
        c.fill();
        c.fillStyle = mix(BLACK_STONE.dark, INK, 0.3);
        poly(c, [[bx, by], [bx + deep[0], by + deep[1]], [bx + deep[0], by + deep[1] - h + 0.6], [bx, by - h + 0.6]]);
        c.fill();
        c.strokeStyle = mix(tone, '#dcd8f4', 0.45);
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(ax, ay - h + 0.9);
        c.lineTo(bx, by - h + 0.9);
        c.moveTo(ax - 0.3, ay - 0.6);
        c.lineTo(ax - 0.3, ay - h + 0.8);
        c.stroke();
      }
    };
    if (!front) {
      pillar(-14, 30, 601);
      return;
    }
    pillar(14, 30, 611);
    // Voussoirs over the opening, a horned skull for a keystone.
    for (let i = 0; i < 9; i++) {
      const a0 = Math.PI * (i / 9) + 0.02;
      const a1 = Math.PI * ((i + 1) / 9) - 0.02;
      const p = (a: number, r: number) => gate(Math.cos(a) * r, 29 + Math.sin(a) * r * 0.82);
      c.fillStyle = INK;
      poly(c, [p(a0 - 0.03, 9.2), p(a1 + 0.03, 9.2), p(a1 + 0.03, 19.8), p(a0 - 0.03, 19.8)]);
      c.fill();
      c.fillStyle = mix(BLACK_STONE.mid, BLACK_STONE.lit, hash01(i, 621) * 0.5 + (i < 4 ? 0.3 : 0.05));
      poly(c, [p(a0, 10), p(a1, 10), p(a1, 19), p(a0, 19)]);
      c.fill();
    }
    const [kx, ky] = gate(0, 43);
    for (const s of [-1, 1]) {
      c.fillStyle = INK;
      c.beginPath();
      c.moveTo(kx + s * 3, ky - 1);
      c.quadraticCurveTo(kx + s * 11, ky - 3, kx + s * 10, ky - 13);
      c.quadraticCurveTo(kx + s * 6, ky - 6, kx + s * 1.5, ky - 5);
      c.fill();
      c.fillStyle = '#b9b2cc';
      c.beginPath();
      c.moveTo(kx + s * 3, ky - 2);
      c.quadraticCurveTo(kx + s * 9.6, ky - 4, kx + s * 9.6, ky - 10.5);
      c.quadraticCurveTo(kx + s * 6, ky - 5.4, kx + s * 2, ky - 4.4);
      c.fill();
    }
    c.fillStyle = INK;
    oval(c, kx, ky - 1.6, 5.4, 5.2);
    c.fillRect(kx - 3, ky, 6, 6);
    c.fillStyle = '#d9d3e6';
    oval(c, kx, ky - 1.8, 4.6, 4.4);
    c.fillRect(kx - 2.3, ky + 0.5, 4.6, 4.6);
    c.fillStyle = '#7f7896';
    oval(c, kx - 2.4, ky + 0.4, 2, 3);
    c.fillStyle = INK;
    oval(c, kx - 1.9, ky - 0.6, 1.35, 1.5);
    oval(c, kx + 1.9, ky - 0.6, 1.35, 1.5);
    for (let i = -1; i <= 1; i++) c.fillRect(kx + i * 1.5 - 0.25, ky + 2.8, 0.5, 2.4);
  });
const gateBack = gateArt(false);
const gateFront = gateArt(true);

let whirl: HTMLCanvasElement | null = null;
/** Arms of a slow whirlpool, on black so it can be added to itself. */
function whirlpool(): HTMLCanvasElement {
  if (whirl) return whirl;
  whirl = document.createElement('canvas');
  whirl.width = whirl.height = 192;
  const p = whirl.getContext('2d');
  if (p) {
    p.translate(96, 96);
    p.lineCap = 'round';
    for (let arm = 0; arm < 5; arm++) {
      for (let i = 0; i < 46; i++) {
        const f = i / 46;
        const a = (arm / 5) * TAU + f * 4.6;
        const r = 6 + f * 84;
        p.strokeStyle = rgba(mix('#f3e8ff', '#7c3aed', Math.min(1, f * 1.5)), (1 - f) ** 1.2 * 0.8);
        p.lineWidth = 2 + f * 11 * (0.6 + hash01(arm, 631) * 0.7);
        p.beginPath();
        p.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        p.lineTo(Math.cos(a + 0.12) * (r + 1.9), Math.sin(a + 0.12) * (r + 1.9));
        p.stroke();
      }
    }
  }
  return whirl;
}

/** `surge` runs 0 to 1: how hard the portal is working. */
export function drawPortal(c: Ctx, x: number, y: number, t: number, surge: number) {
  castShadow(c, x - 4, y + 5, 16, 26, 0.4);
  light(c, x + 10, y + 7, 58, 28, '#8b46ff', 0.5 + surge * 0.4);
  gateBack.draw(c, x, y);
  c.save();
  // Lay the pool in the gate's own plane, then cut it to the opening.
  c.transform(-0.894, 0.447, 0, 1, x, y);
  c.beginPath();
  c.moveTo(-10.4, 0.5);
  c.lineTo(-10.4, -29);
  c.ellipse(0, -29, 10.4, 8.8, 0, Math.PI, TAU);
  c.lineTo(10.4, 0.5);
  c.closePath();
  c.clip();
  c.fillStyle = '#1a0b3a';
  c.fillRect(-12, -42, 24, 44);
  c.globalCompositeOperation = 'lighter';
  c.translate(0, -18);
  c.scale(0.62, 1);
  for (const [speed, size, alpha] of [[-1.1, 52, 0.95], [-0.6, 74, 0.6]] as const) {
    c.save();
    c.rotate(t * speed * (1 + surge * 0.6));
    c.globalAlpha = alpha;
    c.drawImage(whirlpool(), -size / 2, -size / 2, size, size);
    c.restore();
  }
  c.restore();
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
  light(c, x, y - 18, 13 + surge * 6, 18 + surge * 6, '#d9b8ff', 0.42 + pulse * 0.14 + surge * 0.4);
  gateFront.draw(c, x, y);
  // Its eyes and the runes down the near pillar burn with it.
  const glow = 0.5 + pulse * 0.25 + surge * 0.25;
  for (const s of [-1.9, 1.9]) light(c, x + s, y - 43.6, 3.4, 3.4, '#c77dff', glow);
  for (let i = 0; i < 4; i++) {
    const [rx, ry] = gate(14, 5 + i * 6.4);
    light(c, x + rx, y + ry, 4.6, 4.6, '#a64dff', glow * 0.8);
    c.strokeStyle = `rgba(236, 214, 255, ${glow})`;
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(x + rx - 1.2, y + ry + 1.4 + (i % 2));
    c.lineTo(x + rx + 0.2, y + ry - 1.6);
    c.lineTo(x + rx + 1.2, y + ry + 0.8 - (i % 2));
    c.stroke();
  }
  // Motes drawn up out of the ground towards it.
  for (let i = 0; i < 9; i++) {
    const f = (t * (0.22 + hash01(i, 641) * 0.2) + hash01(i, 642)) % 1;
    const s = (hash01(i, 643) - 0.5) * 30;
    const mx = x + 8 * (1 - f) + s * -0.894 * (1 - f * 0.6);
    const my = y + 5 + s * 0.447 - f * 30;
    light(c, mx, my, 2.6, 2.6, '#c99bff', Math.sin(f * Math.PI) * 0.9);
  }
}
