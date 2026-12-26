/**
 * PRIME TIME's set: the lit television studio the figures of `render.ts` play
 * on. Three studios and the prize room each have their own floor, walls and
 * dressing (`THEMES`, `DOME_THEME`), and all four are the same room, seen the
 * way the arcade saw its arena: from above and a little to the south. So the
 * north wall shows its face, with the audience in the stands along it, the
 * side walls fall away towards the floor, and of the south wall there is only
 * the rail and the backs of the front row.
 *
 * The room's *rules* are a flat 30-pixel border (`arena.ts`) and stay so. The
 * north wall is drawn deeper than that because nobody's feet can reach the
 * strip it covers: a figure clamped to the floor's edge stands twenty pixels
 * below it.
 *
 * What never moves is baked per studio (`buildSet`) on a `Plate`, as
 * materials under one light: the picture itself, the same floor under a lamp
 * (what a moving spotlight shows), and the parts of the walls that stand in
 * front of the figures. The audience is baked in four poses. Everything else
 * is drawn per frame from the draw clock and `hash01`, so no part of the set
 * can touch the run or its seed. Callers pass a frozen clock to hold the set
 * still for a visitor who asked for reduced motion.
 *
 * Every pixel here is a whole pixel of the sprites' own size: no gradients,
 * no anti-aliased paths, no translucent washes.
 */
import { hash01 } from '../engine';
import { ARENA, CANVAS_H, CANVAS_W, DOOR_W, SIDES, type Pt, type Side } from './arena';
import { letterBits } from './font';
import type { RunState } from './run';
import { Plate, pixelDisc, pixelLine, pixelRing, ramp, type Ramp } from './pixels';

export interface StudioTheme {
  id: 'quiz' | 'variety' | 'final' | 'dome';
  /** Two floor materials and the paint laid over them. */
  floor: readonly [Ramp, Ramp, Ramp];
  /** The treads of the runways, and the arrows on them. */
  runway: Ramp;
  arrow: Ramp;
  /** The walls, their second colour, and the frame round the whole room. */
  wall: Ramp;
  trimWall: Ramp;
  frame: Ramp;
  /** The bulbs: unlit, lit, and the glow round a lit one. */
  bulbs: readonly [string, string, string];
  /** What is painted in the middle of the floor. */
  mark: string;
  /** Text accents: the banners and the map title. */
  trim: string;
  /** The dark behind everything, and the gap a shaken frame opens. */
  dark: string;
  /** The figures' shadows on this floor. */
  shade: string;
}

const STEEL = ramp('#1c2033', '#4a5270', '#8d97b4', '#cfd6e6', '#ffffff');
const DARK = ramp('#07060f', '#14122a', '#292748', '#454370');
const GOLD = ramp('#4a2206', '#94500c', '#d98f14', '#ffd23c', '#fff6b0');
const RED = ramp('#3c0512', '#83101f', '#cc2230', '#f4544a', '#ffb09a');
const PAPER = ramp('#4c4a6c', '#918fb4', '#d4d2e8', '#ffffff');

/** One set per studio, and a golden one for the prize room. */
export const THEMES: readonly StudioTheme[] = [
  // Studio 1, the quiz show: sky blue decking under pink flats and white steel.
  {
    id: 'quiz',
    floor: [
      ramp('#1c4a8c', '#3f80c4', '#74b2e6', '#a5d5f8', '#e2f5ff'),
      ramp('#1a4482', '#3874b8', '#64a2dc', '#93c8f2', '#d6efff'),
      ramp('#7a1d50', '#bc3c78', '#ee74a4', '#ffa9c6', '#ffe3ec')
    ],
    runway: ramp('#0f1c58', '#223a94', '#3b5fca', '#6f95ec', '#b8d0ff'),
    arrow: GOLD,
    wall: ramp('#4c0c3e', '#8c1d5e', '#d23c80', '#f878a8', '#ffc6dc'),
    trimWall: ramp('#14205c', '#27409c', '#4a70dc', '#8cb0ff', '#dce8ff'),
    frame: STEEL,
    bulbs: ['#a8641a', '#fff6c0', '#ffc83c'],
    mark: '1',
    trim: '#ffe066',
    dark: '#1a0c30',
    shade: '#1a3a78'
  },
  // Studio 2, the variety hall: a glass dance floor between red velvet drapes.
  {
    id: 'variety',
    floor: [
      ramp('#3c2484', '#6c48bc', '#9c78e0', '#c0a2f6', '#ece0ff'),
      ramp('#48228a', '#7c46bc', '#ac78e0', '#cea2f6', '#f4e0ff'),
      ramp('#1c3c8c', '#3a68c4', '#6c9cec', '#a4c8ff', '#e4f0ff')
    ],
    runway: ramp('#38061c', '#741230', '#b02440', '#e0525c', '#ffa89c'),
    arrow: GOLD,
    wall: ramp('#3a0410', '#7a0c1c', '#b81c28', '#e84a3c', '#ff9c78'),
    trimWall: GOLD,
    frame: GOLD,
    bulbs: ['#9a4a10', '#fff8d0', '#ffb42c'],
    mark: '2',
    trim: '#ffd34a',
    dark: '#1c0418',
    shade: '#3c1a6c'
  },
  // Studio 3, the grand final: mint plate and violet screens, the expensive one.
  {
    id: 'final',
    floor: [
      ramp('#0c5058', '#208a86', '#4cc0ac', '#8ce6cc', '#deffee'),
      ramp('#0c4a58', '#1c7c80', '#40aea2', '#78d6c2', '#c8fae6'),
      ramp('#3c2a94', '#6a56cc', '#9c8cf0', '#c8beff', '#f0ecff')
    ],
    runway: ramp('#1c1260', '#36289c', '#5a4cd0', '#8c84f4', '#cccaff'),
    arrow: ramp('#0c5a4c', '#18a080', '#4ce4b4', '#b4ffe0', '#ffffff'),
    wall: ramp('#1a1254', '#352a8c', '#5a4cc4', '#8c80ee', '#ccc6ff'),
    trimWall: ramp('#083c4c', '#107c84', '#30c4b8', '#8cf4dc', '#e4fff6'),
    frame: STEEL,
    bulbs: ['#147860', '#eafff6', '#4cf0b4'],
    mark: '3',
    trim: '#b8ffe2',
    dark: '#0c0a30',
    shade: '#0c4450'
  }
];
export const DOME_THEME: StudioTheme = {
  id: 'dome',
  floor: [
    ramp('#8a5010', '#c8841c', '#f0b838', '#ffdc74', '#fff6c8'),
    ramp('#9a6420', '#d89c3c', '#f8cc68', '#ffeaa4', '#fffbe0'),
    ramp('#7c1c1c', '#c03c30', '#f07050', '#ffb088', '#ffe4cc')
  ],
  runway: ramp('#480818', '#8c1428', '#c82c3c', '#f0605c', '#ffb0a0'),
  arrow: GOLD,
  wall: ramp('#5a2808', '#a05a10', '#dc9820', '#ffd04c', '#fff2a8'),
  trimWall: RED,
  frame: GOLD,
  bulbs: ['#b03040', '#ffffff', '#ff8aa0'],
  mark: '$',
  trim: '#ffe066',
  dark: '#2c0a10',
  shade: '#7a4210'
};

/** The set for the stage a run is on. One that has ended keeps the set it ended on, the dome's included. */
export function themeFor(run: Pick<RunState, 'phase' | 'circuit'>, current: StudioTheme): StudioTheme {
  if (run.phase === 'won' || run.phase === 'over') return current;
  return run.phase === 'dome' ? DOME_THEME : THEMES[Math.min(THEMES.length - 1, run.circuit)];
}

/** The outline under anything pale or yellow drawn over a bright floor. */
export const INK = '#140a2c';

const CX = CANVAS_W / 2;
const CY = CANVAS_H / 2;

// The materials of a plate, in the order `materials()` lists their ramps.
const FA = 1;
const FB = 2;
const FC = 3;
const RUN = 4;
const ARW = 5;
const WAL = 6;
const TRM = 7;
const FRM = 8;
const STL = 9;
const DRK = 10;
const GLD = 11;
const RDD = 12;
const PAP = 13;
const materials = (t: StudioTheme): Ramp[] => [...t.floor, t.runway, t.arrow, t.wall, t.trimWall, t.frame, STEEL, DARK, GOLD, RED, PAPER];

/** Where the walls are drawn to meet the floor. */
const FOOT = { n: 46, w: 34, e: CANVAS_W - 34, s: ARENA.y + ARENA.h } as const;
/** The rim round the top of the walls. */
const RIM = 7;
/** How far each door's runway reaches onto the floor, and its width. */
export const RUNWAY_LEN: Record<Side, number> = { n: 66, s: 62, e: 150, w: 150 };
const RUNWAY_W = 70;
const HALF = RUNWAY_W / 2;
/** Half the doorway. */
const GATE = DOOR_W / 2;
const EMBLEM_R = 66;

const inFloor = (x: number, y: number) => x >= FOOT.w && x < FOOT.e && y >= FOOT.n && y < FOOT.s;

/** Inside an octagon about the middle of the floor whose flat sides are `r` away. */
const octagon = (r: number) => (x: number, y: number) => {
  const dx = Math.abs(x + 0.5 - CX);
  const dy = Math.abs(y + 0.5 - CY);
  return Math.max(dx, dy, (dx + dy) * Math.SQRT1_2) < r;
};

// --- Floors ---------------------------------------------------------------------

/** Repaints what a shape covers in another material and leaves its light, so paint keeps the seams it crosses. */
function paintOver(p: Plate, inside: (x: number, y: number) => boolean, m: number, by = 0, box = [ARENA.x, FOOT.n - 16, ARENA.w, FOOT.s - FOOT.n + 16]): void {
  for (let y = Math.max(FOOT.n - 16, box[1]); y < Math.min(FOOT.s, box[1] + box[3]); y++)
    for (let x = Math.max(ARENA.x, box[0]); x < Math.min(ARENA.x + ARENA.w, box[0] + box[2]); x++)
      if (inside(x, y)) {
        const i = y * p.w + x;
        p.mat[i] = m;
        p.lvl[i] += by;
      }
}

/** A height cut into strips, for the painters that hand the frame back between them. */
function* bands(y: number, h: number, step = 48): Generator<[number, number], void> {
  for (let at = 0; at < h; at += step) yield [y + at, Math.min(step, h - at)];
}

/** Studio 1: steel-framed deck panels with the show's rings painted across them. */
function quizFloor(p: Plate): void {
  const W = 52;
  const H = 48;
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 12; c++) {
      const x = ARENA.x + c * W;
      const y = ARENA.y + r * H;
      const m = (r + c) % 2 ? FB : FA;
      p.rect(x, y, W, H, m, 1.4);
      p.bevel(x + 1, y + 1, W - 1, H - 1, m, 4, 0.9, 0.9);
      for (const [bx, by] of [[4, 4], [W - 6, 4], [4, H - 6], [W - 6, H - 6]]) {
        p.rect(x + bx, y + by, 2, 2, m, 2.2);
        p.set(x + bx, y + by, m, 5.4);
      }
    }
  const d = (x: number, y: number, cx: number, cy: number) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
  paintOver(p, (x, y) => d(x, y, CX, CY) >= 100 && d(x, y, CX, CY) < 118, FC);
  paintOver(p, (x, y) => {
    const k = d(x, y, CX, CY);
    return (k >= 96 && k < 98) || (k >= 120 && k < 122);
  }, PAP, 0.6);
  for (const cx of [FOOT.w, FOOT.e])
    for (const cy of [FOOT.n, FOOT.s]) {
      paintOver(p, (x, y) => d(x, y, cx, cy) < 96 && d(x, y, cx, cy) >= 76, FC);
      paintOver(p, (x, y) => d(x, y, cx, cy) < 66 && d(x, y, cx, cy) >= 46, FC);
      paintOver(p, (x, y) => d(x, y, cx, cy) < 30, FC);
      paintOver(p, (x, y) => (d(x, y, cx, cy) < 76 && d(x, y, cx, cy) >= 74) || (d(x, y, cx, cy) < 98 && d(x, y, cx, cy) >= 96), PAP, 0.6);
    }
}

/** The dance floor's tile size: the floor is exactly 13 by 8 of them. */
const TILE = 48;
const TILE_COLS = Math.round(ARENA.w / TILE);

/**
 * Studio 2: glass tiles, violet and a pinker violet, flat but for a bevel, in
 * a grid of one quiet line. The colour in this floor comes from the few tiles
 * that light up (`drawFloorLights`), and a gleam is kept to one in seven.
 */
function* varietyFloor(p: Plate): Generator<undefined, void> {
  for (let r = 0; r * TILE < ARENA.h; r++) {
    for (let c = 0; c < TILE_COLS; c++) {
      const x = ARENA.x + c * TILE;
      const y = ARENA.y + r * TILE;
      const m = (r + c) % 2 ? FB : FA;
      p.rect(x, y, TILE, TILE, FA, 2);
      p.bevel(x + 1, y + 1, TILE - 1, TILE - 1, m, 4, 1, 1);
      if ((r * 3 + c * 5) % 7) continue;
      p.poly([[x + 7, y + 17], [x + 17, y + 7], [x + 22, y + 7], [x + 7, y + 22]], m, 5);
      p.poly([[x + 7, y + 27], [x + 27, y + 7], [x + 29, y + 7], [x + 7, y + 29]], m, 5);
    }
    if (r % 3 === 2) yield;
  }
}

/** Studio 3's hexagon under a pixel: its column and row, the way from its middle, and how near the seam is. */
const hexAt = (() => {
  const R = 30;
  const dx = R * 1.5;
  const dy = Math.round(R * Math.sqrt(3));
  const near = (x: number, y: number) => {
    let best = 1e9;
    let second = 1e9;
    let bc = 0;
    let br = 0;
    let bx = 0;
    let by = 0;
    const c0 = Math.round((x - CX) / dx);
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      const shift = c & 1 ? dy / 2 : 0;
      const r0 = Math.round((y - CY - shift) / dy);
      for (let r = r0 - 1; r <= r0 + 1; r++) {
        const hx = CX + c * dx;
        const hy = CY + r * dy + shift;
        const d = Math.hypot(x + 0.5 - hx, y + 0.5 - hy);
        if (d < best) {
          second = best;
          best = d;
          [bc, br, bx, by] = [c, r, x - hx, y - hy];
        } else if (d < second) second = d;
      }
    }
    return { seam: second - best, c: bc, r: br, x: bx, y: by };
  };
  // The pattern repeats every two columns and one row, so one patch of it is worked out and laid.
  const patch: ReturnType<typeof near>[] = [];
  return (x: number, y: number) => {
    const across = Math.floor((x - CX) / (dx * 2));
    const down = Math.floor((y - CY) / dy);
    const px = x - CX - across * dx * 2;
    const py = y - CY - down * dy;
    const at = (patch[py * dx * 2 + px] ??= near(CX + px, CY + py));
    return { ...at, c: at.c + across * 2, r: at.r + down };
  };
})();

/** Studio 3: hexagonal plate, every seam cut and lit. */
function* finalFloor(p: Plate): Generator<undefined, void> {
  for (const [y0, rows] of bands(ARENA.y, ARENA.h)) {
    const box = [ARENA.x, y0, ARENA.w, rows];
    p.fill(ARENA.x, y0, ARENA.w, rows, () => true, FA, (x, y) => {
      const h = hexAt(x, y);
      const lit = h.x + h.y < 0;
      return h.seam < 1.6 ? 1.2 : h.seam < 3.8 ? (lit ? 5.4 : 2.8) : 4 + (hash01((h.c + 40) * 31 + h.r + 20, 43) - 0.5) * 0.5;
    });
    paintOver(p, (x, y) => (hexAt(x, y).c + 40) % 2 === 0, FB, 0, box);
    // A few plates are screens, violet and set in.
    paintOver(p, (x, y) => {
      const h = hexAt(x, y);
      return h.seam >= 6 && Math.abs(h.c) > 3 && (Math.abs(h.c) + Math.abs(h.r) * 2) % 5 === 1;
    }, FC, 0.2, box);
    yield;
  }
}

/** Inside a five-pointed star of radius `r`, point up. */
const inStar = (cx: number, cy: number, r: number) => (x: number, y: number) => {
  const dx = x + 0.5 - cx;
  const dy = y + 0.5 - cy;
  const d = Math.hypot(dx, dy);
  if (d > r) return false;
  const step = (Math.PI * 2) / 5;
  const a = Math.abs(((((Math.atan2(dx, -dy) % step) + step * 1.5) % step) - step / 2));
  // The edge from a point at (r, 0) to the notch at (r * 0.42, 36 degrees).
  const nx = r * 0.42 * Math.cos(step / 2);
  const ny = r * 0.42 * Math.sin(step / 2);
  const px = d * Math.cos(a);
  const py = d * Math.sin(a);
  return (r - nx) * (py - 0) - (0 - ny) * (px - r) * 1 < 0 || px <= nx;
};

/** The prize room: a gold and cream chequer of diamonds with stars let into it. */
function* domeFloor(p: Plate): Generator<undefined, void> {
  const S = 52;
  for (const [y0, rows] of bands(ARENA.y, ARENA.h, 128)) {
    p.fill(ARENA.x, y0, ARENA.w, rows, () => true, FA, (x, y) => {
    const u = (((x - CX + (y - CY) + S * 20) % S) + S) % S;
    const v = (((x - CX - (y - CY) + S * 20) % S) + S) % S;
    return u < 1 || v < 1 ? 1.8 : u < 3 || v < 3 ? 5.4 : u > S - 3 || v > S - 3 ? 3 : 4.2;
    });
    paintOver(p, (x, y) => (Math.floor((x - CX + (y - CY) + S * 20) / S) + Math.floor((x - CX - (y - CY) + S * 20) / S)) % 2 === 0, FB, 0, [ARENA.x, y0, ARENA.w, rows]);
    yield;
  }
  for (let r = -4; r <= 4; r++) {
    for (let c = -7; c <= 7; c++) {
      if ((r + c) % 2 === 0) continue;
      const x = CX + (c * S) / 2;
      const y = CY + (r * S) / 2;
      paintOver(p, inStar(x + 1, y + 1, 13), GLD, -1.9, [x - 14, y - 14, 30, 30]);
      paintOver(p, inStar(x, y, 12), PAP, 1.2, [x - 14, y - 14, 30, 30]);
    }
    if (r % 3 === 1) yield;
  }
}

/** What a working studio leaves on any floor: vents, scuffs and the ghosts of old tape marks. */
function dressFloor(p: Plate): void {
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const x = CX + sx * 178 - 9;
      const y = CY + sy * 104 - 9;
      p.bevel(x - 2, y - 2, 22, 22, STL, 3.4, 1.4, 1.4);
      for (let k = 0; k < 6; k++) {
        p.rect(x + k * 3 + 1, y + 1, 1, 16, DRK, 1);
        p.rect(x + k * 3 + 2, y + 1, 1, 16, STL, 4.6);
      }
    }
  for (let i = 0; i < 34; i++) {
    const x = ARENA.x + 30 + hash01(i, 51) * (ARENA.w - 60);
    const y = FOOT.n + 20 + hash01(i, 52) * (FOOT.s - FOOT.n - 40);
    const a = hash01(i, 53) * Math.PI;
    const len = 5 + hash01(i, 54) * 13;
    const bow = (hash01(i, 55) - 0.5) * 7;
    for (let k = 0; k <= len; k++) {
      const px = Math.round(x + Math.cos(a) * k - Math.sin(a) * bow * Math.sin((k / len) * Math.PI));
      const py = Math.round(y + Math.sin(a) * k + Math.cos(a) * bow * Math.sin((k / len) * Math.PI));
      if (hash01(i * 40 + k, 56) < 0.8) p.light(px, py, 1, 1, -0.75);
    }
  }
  // Three actors' marks, rubbed down to a paler patch of the floor itself.
  for (const [x, y] of [[-196, -52], [148, 88], [214, -78]]) {
    p.light(CX + x, CY + y, 9, 2, 0.9);
    p.light(CX + x + 3, CY + y + 2, 3, 5, 0.9);
  }
}

/** The light over the whole floor: brightest in the middle, and the walls' own shade. */
function lightFloor(p: Plate): void {
  p.light(ARENA.x, FOOT.n, ARENA.w, FOOT.s - FOOT.n, (x, y) => {
    const k = Math.hypot((x - CX) / 1.5, y - CY);
    return k < 110 ? 0.35 : k < 170 ? 0.35 - (k - 110) / 170 : Math.max(-0.45, -(k - 170) / 150);
  });
}

function shadeWalls(p: Plate): void {
  p.light(FOOT.w, FOOT.n, FOOT.e - FOOT.w, 14, (_, y) => (y < FOOT.n + 7 ? -1.5 : -1.5 + (y - FOOT.n - 6) * 0.18));
  p.light(FOOT.w, FOOT.n, 9, FOOT.s - FOOT.n, x => (x < FOOT.w + 5 ? -1.2 : -1.2 + (x - FOOT.w - 4) * 0.25));
  p.light(FOOT.e - 4, FOOT.n, 4, FOOT.s - FOOT.n, -0.6);
}

// --- Runways, emblem ------------------------------------------------------------

/** A point of a runway, `u` pixels in from the doorway's outer face and `v` across it. */
function runwayAt(side: Side, u: number, v: number): [number, number] {
  switch (side) {
    case 'n': return [Math.floor(CX + v), u];
    case 's': return [Math.floor(CX + v), CANVAS_H - 1 - u];
    case 'w': return [u, Math.floor(CY + v)];
    default: return [CANVAS_W - 1 - u, Math.floor(CY + v)];
  }
}

/** The stairs or the ribbed ramp from a door onto the floor, between two chrome rails. */
function runway(p: Plate, side: Side): void {
  const flat = side === 'n' || side === 's';
  const end = ARENA.x + RUNWAY_LEN[side];
  const put = (u: number, v: number, m: number, l: number) => p.set(...runwayAt(side, u, v), m, l);
  const pitch = flat ? 7 : 6;
  // The last tread down is in the dark behind the wall.
  const depth = (u: number) => (u > 40 ? 0 : u > 30 ? (u - 40) * 0.09 : -0.9 - (30 - u) * 0.12);
  for (let u = 0; u < end; u++)
    for (let v = -HALF - 7; v < HALF + 7; v++) {
      const a = v < 0 ? -v - 1 : v;
      const over = a - HALF;
      if (over >= 0) {
        // Rail: a dark line, a round chrome bar, a dark line, and its shade on the floor.
        const upper = v < 0;
        if (over < 5) put(u, v, STL, (over === 0 || over === 4 ? 1 : over === (upper ? 3 : 1) ? 5.8 : over === 2 ? 4.4 : 3) + (u < 30 ? depth(u) : 0));
        continue;
      }
      const k = u % pitch;
      const l = flat
        ? k === 0 ? 5 : k < 4 ? 3.9 : k < 6 ? 3.1 : 1.2
        : k === 0 ? 1.4 : k === 1 ? 5 : k < 4 ? 3.8 : 3;
      put(u, v, RUN, l + depth(u));
    }
  // A lip where it meets the floor, then the arcade's lit bar just past it.
  for (let v = -HALF - 5; v < HALF + 5; v++) {
    for (let k = 0; k < 4; k++) put(end + k, v, STL, [5.6, 4, 2.6, 0.8][side === 's' || side === 'e' ? 3 - k : k]);
  }
  for (let v = -20; v < 20; v++) for (let k = 0; k < 5; k++) put(end + 8 + k, v, k === 0 || k === 4 || v === -20 || v === 19 ? DRK : RDD, k === 0 || k === 4 ? 1 : k === 1 ? 5 : 3.6);
}

/** The plate in the middle of the floor: a steel octagon, a red channel of bulbs, four arrows and the studio's number. */
function emblem(p: Plate, theme: StudioTheme): void {
  const box = [CX - 76, CY - 76, 152, 152] as const;
  const slope = (x: number, y: number) => (x + y - CX - CY < 0 ? 1 : -1);
  p.light(box[0], box[1], box[2], box[3], (x, y) => (octagon(EMBLEM_R + 3)(x - 3, y - 4) ? -1.4 : 0));
  p.fill(...box, octagon(EMBLEM_R + 2), DRK, 0.6);
  p.fill(...box, octagon(EMBLEM_R + 1), STL, (x, y) => 4 + slope(x, y) * 1.5);
  p.fill(...box, octagon(EMBLEM_R - 3), DRK, 0.8);
  p.fill(...box, octagon(EMBLEM_R - 4), RDD, (x, y) => 2.9 - slope(x, y) * 0.8);
  p.fill(...box, octagon(EMBLEM_R - 13), DRK, 0.8);
  p.fill(...box, octagon(EMBLEM_R - 14), STL, (x, y) => 4.2 + slope(x, y) * 1.4);
  p.fill(...box, octagon(EMBLEM_R - 17), PAP, (x, y) => {
    const d = Math.hypot(x + 0.5 - CX, y + 0.5 - CY);
    const brushed = (Math.round(d) % 4 === 0 ? -0.5 : 0) + (Math.sin(Math.atan2(y - CY, x - CX) * 4 + 0.6) > 0.2 ? 0.35 : -0.35);
    return 4.3 + brushed;
  });
  // The arcade's four arrows, cut concave.
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const at = (along: number, across: number): [number, number] => [CX + dx * along - dy * across, CY + dy * along + dx * across];
    for (const [grow, m, l] of [[2, DRK, 0.6], [0, RDD, 3.4]] as const)
      p.poly([at(46 + grow * 1.4, 0), at(26 - grow, 17 + grow * 1.6), at(31 - grow * 0.8, 0), at(26 - grow, -17 - grow * 1.6)], m, l === 3.4 ? (x, y) => 3.4 + (x + y < CX + CY ? 0.7 : -0.5) : l);
  }
  // The studio's number, cut into the plate near its rim where nobody stands on it for long: a dark cut with one lit edge.
  const s = letterBits(theme.mark);
  const x0 = Math.round(CX + 30 - s.w / 2);
  const y0 = Math.round(CY + 29 - s.mid);
  for (const [d, l] of [[1, 6], [0, 2.2]] as const)
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.bits[y * s.w + x]) p.set(x0 + x + d, y0 + y + d, PAP, l);
}

// --- Walls ----------------------------------------------------------------------

/** Writes a sign in the alphabet straight onto the wall. */
function sign(p: Plate, text: string, cx: number, cy: number, m: number, l: number): void {
  const s = letterBits(text);
  const x0 = Math.round(cx - s.w / 2);
  const y0 = Math.round(cy - s.mid);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.bits[y * s.w + x]) p.set(x0 + x, y0 + y, m, l);
}

/** Drapes: folds of velvet, scalloped along the foot under a gold fringe. */
function drape(p: Plate, x: number, y: number, w: number, h: number): void {
  for (let i = 0; i < w; i++) {
    const fold = Math.sin((i / 9) * Math.PI * 2 + Math.sin(i / 13) * 1.4);
    for (let j = 0; j < h; j++) p.set(x + i, y + j, WAL, 3 + fold * 1.6 - (j / h) * 0.7 + (j < 3 ? -1 : 0));
  }
  p.rect(x, y + h - 3, w, 1, GLD, 5);
  for (let i = 0; i < w; i++) p.set(x + i, y + h - 2, GLD, i % 2 ? 3.6 : 2);
  for (let i = 0; i < w; i++) if (i % 2) p.set(x + i, y + h - 1, GLD, 2.6);
}

/** A stack of loudspeakers. */
function speaker(p: Plate, x: number, y: number, w: number, h: number): void {
  p.bevel(x, y, w, h, DRK, 3.4, 1.6, 1.6);
  const r = w / 2 - 2;
  for (const [cy, k] of [[y + h - r - 2.5, r], [y + r * 0.62 + 2.5, r * 0.62]] as const) {
    p.fill(x, y, w, h, (i, j) => Math.hypot(i + 0.5 - x - w / 2, j + 0.5 - cy) < k, DRK, 0.6);
    p.fill(x, y, w, h, (i, j) => Math.hypot(i + 0.5 - x - w / 2, j + 0.5 - cy) < k - 1.4, STL, (i, j) => (i + j < x + w / 2 + cy ? 2 : 3.2));
    p.fill(x, y, w, h, (i, j) => Math.hypot(i + 0.5 - x - w / 2, j + 0.5 - cy) < k * 0.36, DRK, 1);
  }
}

/** The monitors in the north wall, where `drawScreens` puts a picture on them. */
const SCREENS: { x: number; y: number; w: number; h: number }[] = [
  { x: 152, y: 12, w: 36, h: 20 },
  { x: CANVAS_W - 188, y: 12, w: 36, h: 20 }
];

/** The stretches of north wall the audience sits in, and the south wall's. */
const STANDS_N: readonly (readonly [number, number])[] = [[66, 146], [194, 282], [CANVAS_W - 282, CANVAS_W - 194], [CANVAS_W - 146, CANVAS_W - 66]];

function northWall(p: Plate, theme: StudioTheme): void {
  const H = FOOT.n;
  // The back wall, in shade, with a lighting truss across it.
  p.rect(0, 0, CANVAS_W, H, WAL, 1.6);
  p.rect(0, RIM, CANVAS_W, 3, DRK, 0.6);
  for (let x = 0; x < CANVAS_W; x++) {
    const k = x % 12;
    p.set(x, RIM + 2, STL, 4.6);
    p.set(x, RIM + 8, STL, 3.4);
    const d = k < 6 ? k : 12 - k;
    p.set(x, RIM + 2 + d, STL, 2.8);
  }
  // The parapet in front of the stands: a bright face with a light rail on it.
  p.rect(0, 33, CANVAS_W, 1, DRK, 0.8);
  p.rect(0, 34, CANVAS_W, 2, WAL, 6);
  p.rect(0, 36, CANVAS_W, 7, WAL, 3.8);
  p.rect(0, 43, CANVAS_W, 1, WAL, 2);
  p.rect(0, 44, CANVAS_W, 2, DRK, 1);
  for (let x = 34; x < CANVAS_W - 34; x += 44) {
    p.rect(x, 36, 1, 8, WAL, 1.4);
    p.rect(x + 1, 36, 1, 7, WAL, 5);
  }
  // Pillars between the bays.
  const pillar = (x: number, w: number) => {
    p.bevel(x, RIM + 1, w, H - RIM - 3, TRM, 3.6, 1.8, 1.8);
    p.rect(x + 3, RIM + 4, w - 6, H - RIM - 10, TRM, 2.6);
    p.rect(x + 3, RIM + 4, w - 6, 1, TRM, 1);
    p.rect(x - 1, RIM + 1, 1, H - RIM - 3, DRK, 0.6);
    p.rect(x + w, RIM + 1, 1, H - RIM - 3, DRK, 0.6);
  };
  for (const flip of [0, 1]) {
    const at = (x: number, w: number) => (flip ? CANVAS_W - x - w : x);
    if (theme.id === 'variety') {
      drape(p, at(34, 34), RIM + 1, 34, 36);
      drape(p, at(280, 20), RIM + 1, 20, 36);
    } else {
      speaker(p, at(44, 18), RIM + 2, 18, 34);
      pillar(at(282, 14), 14);
      if (theme.id === 'dome') pillar(at(64, 6), 6);
    }
    const s = SCREENS[flip];
    p.bevel(s.x - 5, s.y - 4, s.w + 10, s.h + 9, STL, 3.8, 1.8, 1.8);
    p.rect(s.x - 2, s.y - 2, s.w + 4, s.h + 4, DRK, 0.4);
    p.rect(s.x, s.y, s.w, s.h, DRK, 2);
    p.rect(s.x - 3, s.y + s.h + 3, 2, 1, RDD, 5);
    p.rect(s.x + 2, s.y + s.h + 3, 2, 1, GLD, 5);
  }
  // The lamps hung from the truss over the stands.
  for (const [a, b] of STANDS_N)
    for (let x = a + 8; x < b; x += 24) {
      p.rect(x, RIM + 7, 7, 5, DRK, 1.6);
      p.rect(x + 1, RIM + 7, 5, 1, STL, 5);
      p.rect(x + 1, RIM + 11, 5, 2, GLD, 6);
    }
}

/** A side wall: every pixel mapped back to where it is on a wall that falls away to the floor. */
function sideWall(p: Plate, theme: StudioTheme, mirror: boolean): void {
  const top = RIM;
  const run = FOOT.w - RIM;
  const n = 16;
  for (let y = RIM; y < CANVAS_H - 4; y++)
    for (let i = RIM; i < FOOT.w; i++) {
      const u = (i - RIM) / run;
      const y0 = top + u * (FOOT.n - top);
      const y1 = CANVAS_H - 4 + u * (FOOT.s - CANVAS_H + 4);
      if (y < y0 || y >= y1) continue;
      const t = ((y - y0) / (y1 - y0)) * n;
      const bay = Math.floor(t);
      const f = t - bay;
      const post = f < 0.1 || f > 0.9;
      // The left wall catches less of the light than the right.
      const face = (mirror ? 0.5 : -0.1) - u * 0.3;
      let m = WAL;
      let l = 3.4 + face;
      if (i === RIM) [m, l] = [DRK, 0.8];
      else if (u < 0.12) l = 5.2;
      else if (u < 0.17) l = 1.6;
      else if (u > 0.94) [m, l] = [DRK, 1];
      else if (u > 0.66) {
        // The light rail runs on round the room.
        l = u < 0.72 ? 5.6 : u > 0.9 ? 2 : 4 + face;
        if (f < 0.04) l = 1.4;
      } else if (post) {
        m = TRM;
        l = (f < 0.1 ? 4.4 : 2.6) + face;
      } else if (theme.id === 'variety') {
        l = 3 + Math.sin(t * 9) * 1.5 + face;
      } else if (bay % 2) {
        const edge = f < 0.2 || f > 0.8 || u < 0.24 || u > 0.6;
        m = edge ? STL : TRM;
        l = edge ? 3.4 : bay % 4 === 1 ? 5.4 - Math.abs(f - 0.5) * 5 : 2.4 + (Math.floor(u * 22) % 2 ? 1.4 : 0);
      } else {
        const inset = f < 0.2 || u < 0.24;
        l = inset ? 1.8 + face : f > 0.8 || u > 0.6 ? 5 : 2.7 + face;
      }
      p.set(mirror ? CANVAS_W - 1 - i : i, y, m, l);
    }
}

function southWall(p: Plate): void {
  const y = FOOT.s;
  p.rect(0, y, CANVAS_W, CANVAS_H - y, DRK, 1.8);
  p.rect(0, y + 15, CANVAS_W, 1, DRK, 3);
}

/** The rail along the south wall and the frame round the room, which stand in front of everything. */
function frontOf(p: Plate): void {
  const y = FOOT.s;
  const bar = (x: number, w: number) => {
    p.rect(x, y - 1, w, 1, DRK, 0.6);
    p.rect(x, y, w, 1, FRM, 6);
    p.rect(x, y + 1, w, 4, WAL, 4.4);
    p.rect(x, y + 5, w, 1, WAL, 2.4);
    p.rect(x, y + 6, w, 2, DRK, 0.8);
  };
  bar(RIM, CX - GATE - 12 - RIM);
  bar(CX + GATE + 12, CANVAS_W - RIM - CX - GATE - 12);
  const edge = (x: number, yy: number, w: number, h: number) => p.bevel(x, yy, w, h, FRM, 4.6, 1.4, 2);
  edge(0, 0, CANVAS_W, RIM);
  edge(0, CANVAS_H - 5, CANVAS_W, 5);
  edge(0, 0, RIM, CANVAS_H);
  edge(CANVAS_W - RIM, 0, RIM, CANVAS_H);
  // Joins in the steel, and the four corner plates.
  for (let x = 57; x < CANVAS_W; x += 57) for (const yy of [0, CANVAS_H - 5]) p.rect(x, yy, 1, yy ? 5 : RIM, FRM, 1.6);
  for (let yy = 55; yy < CANVAS_H; yy += 55) for (const x of [0, CANVAS_W - RIM]) p.rect(x, yy, RIM, 1, FRM, 1.6);
  for (const x of [0, CANVAS_W - 13]) for (const yy of [0, CANVAS_H - 13]) {
    p.bevel(x, yy, 13, 13, FRM, 4, 1.8, 2);
    p.rect(x + 5, yy + 5, 3, 3, DRK, 1);
    p.set(x + 5, yy + 5, FRM, 6);
  }
}

/** The jambs either side of a doorway, striped, each with an alarm lamp's socket. */
function jambs(p: Plate, side: Side): void {
  const flat = side === 'n' || side === 's';
  const deep = side === 'n' ? FOOT.n : side === 's' ? CANVAS_H - FOOT.s : FOOT.w;
  for (const end of [-1, 1]) {
    const c = flat ? CX : CY;
    const at = end < 0 ? c - GATE - 10 : c + GATE;
    const from = side === 'n' || side === 'w' ? 0 : flat ? CANVAS_H - deep : CANVAS_W - deep;
    const [x, y, w, h] = flat ? [at, from, 10, deep] : [from, at, deep, 10];
    p.rect(x - (flat ? 1 : 0), y - (flat ? 0 : 1), w + (flat ? 2 : 0), h + (flat ? 0 : 2), DRK, 0.6);
    p.fill(x, y, w, h, () => true, GLD, (i, j) => 4.6 - (flat ? i - x : j - y) * 0.2);
    p.fill(x, y, w, h, (i, j) => (((i - x) * (end < 0 || !flat ? 1 : -1) + (j - y) + 600) % 12) < 6, DRK, 1.2);
    p.rect(x, y, flat ? 1 : w, flat ? h : 1, GLD, 6);
  }
}

/** The marquee over the north door, which the crowd comes out from under. */
function marquee(p: Plate, theme: StudioTheme): void {
  const w = 58;
  p.poly([[CX - w - 5, 0], [CX + w + 5, 0], [CX + w, 15], [CX - w, 15]], DRK, 0.6);
  p.poly([[CX - w - 4, 0], [CX + w + 4, 0], [CX + w - 1, 14], [CX - w + 1, 14]], FRM, (_, y) => (y < 1 ? 6 : y < 13 ? 4.2 : 1.6));
  p.rect(CX - w + 5, 2, w * 2 - 10, 10, DRK, 0.6);
  p.rect(CX - w + 5, 12, w * 2 - 10, 1, FRM, 5.4);
  sign(p, theme.id === 'dome' ? '★ $ ★' : 'PRIME TIME', CX, 7, theme.id === 'dome' ? GLD : RDD, 4.6);
}

/** The matching beams over the other three doors, seen from above. */
function beams(p: Plate): void {
  p.bevel(CX - GATE - 12, CANVAS_H - 8, DOOR_W + 24, 8, FRM, 4.4, 1.6, 2.2);
  p.rect(CX - 30, CANVAS_H - 5, 60, 2, RDD, 4.4);
  for (const x of [0, CANVAS_W - 10]) {
    p.bevel(x, CY - GATE - 12, 10, DOOR_W + 24, FRM, 4.4, 1.6, 2.2);
    p.rect(x + 4, CY - 30, 2, 60, RDD, 4.4);
  }
}

/** One studio, baked. */
export interface StudioSet {
  theme: StudioTheme;
  /** The room as it stands. */
  base: HTMLCanvasElement;
  /** The same room with the floor's light turned up: what a lamp's pool shows. */
  lit: HTMLCanvasElement;
  /** The parts of the floor that light up on their own, in the groups they light in. */
  glow: HTMLCanvasElement[];
  /** What stands in front of the figures: the frame, the rail, the marquee and the beams. */
  front: HTMLCanvasElement;
}

/** Groups a floor's own lights take turns in. */
const GLOW_GROUPS = 4;

/**
 * Which group a pixel of the floor lights up with, or -1: rings, tiles,
 * screens or stars, read off the materials the floor painter left there.
 */
function glowGroup(p: Plate, theme: StudioTheme, x: number, y: number): number {
  const m = p.mat[y * p.w + x];
  const d = Math.hypot(x + 0.5 - CX, y + 0.5 - CY);
  if (d < EMBLEM_R + 6 && octagon(EMBLEM_R + 5)(x, y)) return -1;
  switch (theme.id) {
    case 'quiz':
      return m === FC ? (d < 122 ? 0 : 1 + (Math.min(...[FOOT.w, FOOT.e].flatMap(cx => [FOOT.n, FOOT.s].map(cy => Math.hypot(x - cx, y - cy)))) < 70 ? 1 : 0)) : -1;
    case 'variety': {
      if (m !== FA && m !== FB && m !== FC) return -1;
      const n = Math.floor((x - ARENA.x) / TILE) + Math.floor((y - ARENA.y) / TILE) * TILE_COLS;
      const k = Math.floor(hash01(n, 71) * 34);
      return k < GLOW_GROUPS ? k : -1;
    }
    case 'final':
      return m === FC ? Math.abs(hexAt(x, y).c) % GLOW_GROUPS : -1;
    default:
      // The stars stand 26 pixels apart: a whole one at a time, running out from the middle.
      return m === PAP ? Math.max(Math.abs(Math.round((x - CX) / 26)), Math.abs(Math.round((y - CY) / 26))) % GLOW_GROUPS : -1;
  }
}

/** Builds a studio's plates; null where there is no canvas to put them on. */
export function buildSet(theme: StudioTheme): StudioSet | null {
  const work = bakeSet(theme);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/**
 * The same bake, a few hundredths of a second at a time, so the studios to
 * come can be made ready behind the start card without holding up a frame.
 */
export function* bakeSet(theme: StudioTheme): Generator<undefined, StudioSet | null> {
  const p = new Plate(CANVAS_W, CANVAS_H, materials(theme));
  if (theme.id === 'quiz') quizFloor(p);
  else if (theme.id === 'variety') yield* varietyFloor(p);
  else if (theme.id === 'final') yield* finalFloor(p);
  else yield* domeFloor(p);
  yield;
  const groups = new Int8Array(CANVAS_W * CANVAS_H).fill(-1);
  for (const [y0, rows] of bands(FOOT.n, FOOT.s - FOOT.n, 48)) {
    for (let y = y0; y < y0 + rows; y++) for (let x = FOOT.w; x < FOOT.e; x++) groups[y * p.w + x] = glowGroup(p, theme, x, y);
    yield;
  }
  dressFloor(p);
  lightFloor(p);
  yield;
  for (const side of SIDES) {
    // The shade the raised rails throw.
    const [x, y] = runwayAt(side, 0, 0);
    const len = ARENA.x + RUNWAY_LEN[side] + 6;
    if (side === 'n' || side === 's') p.light(x - HALF - 4, side === 'n' ? 0 : y - len + 4, RUNWAY_W + 13, len, -1);
    else p.light(side === 'w' ? 0 : x - len + 4, y - HALF - 4, len, RUNWAY_W + 14, -1);
    runway(p, side);
  }
  emblem(p, theme);
  yield;
  // The walls are painted straight across the doorways, then the stairs are put back.
  const doorway = new Map<number, [number, number]>();
  const keep = (x0: number, y0: number, w: number, h: number) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) doorway.set(y * p.w + x, [p.mat[y * p.w + x], p.lvl[y * p.w + x]]);
  };
  keep(CX - GATE, 0, DOOR_W, FOOT.n);
  keep(CX - GATE, FOOT.s, DOOR_W, CANVAS_H - FOOT.s);
  keep(0, CY - GATE, FOOT.w, DOOR_W);
  keep(FOOT.e, CY - GATE, CANVAS_W - FOOT.e, DOOR_W);
  shadeWalls(p);
  northWall(p, theme);
  southWall(p);
  sideWall(p, theme, false);
  sideWall(p, theme, true);
  for (const [i, [m, l]] of doorway) {
    // Between the rails and the jambs is only the dark.
    const kept = m === RUN || m === STL || m === ARW;
    p.mat[i] = kept ? m : DRK;
    p.lvl[i] = kept ? l : 0.6;
  }
  for (const side of SIDES) jambs(p, side);
  yield;
  const base = p.toCanvas();
  yield;
  const lit = p.light(0, 0, CANVAS_W, CANVAS_H, (x, y) => (inFloor(x, y) ? 1.05 : 0)).toCanvas();
  yield;
  const glow: (HTMLCanvasElement | null)[] = [];
  for (let k = 0; k < GLOW_GROUPS; k++) {
    const g = new Plate(CANVAS_W, CANVAS_H, p.ramps);
    for (let i = 0; i < groups.length; i++)
      if (groups[i] === k && p.mat[i] >= FA && (p.mat[i] <= FC || (theme.id === 'dome' && p.mat[i] === PAP))) {
        g.mat[i] = p.mat[i];
        g.lvl[i] = p.lvl[i] + (theme.id === 'variety' ? 0.65 : 0.9);
      }
    glow.push(g.toCanvas());
    yield;
  }
  const f = new Plate(CANVAS_W, CANVAS_H, p.ramps);
  frontOf(f);
  marquee(f, theme);
  beams(f);
  const front = f.toCanvas();
  if (!base || !lit || !front || glow.some(g => !g)) return null;
  return { theme, base, lit, glow: glow as HTMLCanvasElement[], front };
}

// --- The audience ---------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;

const SHIRTS = [['#8c2f55', '#d9598a'], ['#2c4c9e', '#5f86e0'], ['#8a5a14', '#e0a53a'], ['#1f6e66', '#43b3a2'], ['#5c3a96', '#9a72d8'], ['#8d8aa8', '#e6e4f4']] as const;
const SKINS = [['#c07c52', '#f6c79c'], ['#a5683e', '#e0a070'], ['#7a4526', '#b87245'], ['#54301a', '#8a5230'], ['#cf946c', '#ffd9b8']] as const;
const HAIR = [['#160d10', '#3a2620'], ['#4a2410', '#7e4720'], ['#9c6a14', '#e4b244'], ['#8f8a94', '#e4e0ea'], ['#7c2414', '#c2502e'], ['#10101e', '#30304a']] as const;

interface Seat {
  x: number;
  y: number;
  i: number;
  /** In the south stand, seen from behind. */
  back: boolean;
  row: number;
}

const SEATS: readonly Seat[] = (() => {
  const out: Seat[] = [];
  for (const [a, b] of STANDS_N)
    for (const row of [0, 1])
      for (let x = a + 6 + row * 5; x < b - 4; x += 10) out.push({ x: x + Math.round(hash01(out.length, 60) * 2 - 1), y: row ? 27 : 20, i: out.length, back: false, row });
  for (let x = 18; x < CANVAS_W - 14; x += 15)
    if (Math.abs(x - CX) > GATE + 20) out.push({ x: x + Math.round(hash01(out.length, 60) * 4 - 2), y: 431, i: out.length, back: true, row: 1 });
  return out;
})();

/** Seats that face the camera come first. */
const FACING = SEATS.filter(s => !s.back).length;

/** One of the audience: a head nine pixels high and a pair of shoulders. */
function paintPerson(g: Ctx, s: Seat, pose: number): void {
  const cheering = pose >= 2;
  const beat = (pose + Math.floor(hash01(s.i, 61) * 2)) % 2;
  const x = s.x + (cheering || !beat ? 0 : hash01(s.i, 67) < 0.3 ? 1 : 0);
  const y = s.y - (cheering ? (beat ? 3 : 0) : 0);
  const pick = <T>(list: readonly T[], salt: number): T => list[Math.floor(hash01(s.i, salt) * list.length)];
  const shirt = pick(SHIRTS, 62);
  const skin = pick(SKINS, 63);
  const hair = pick(HAIR, 64);
  const box = (colour: string, dx: number, dy: number, w: number, h: number) => {
    g.fillStyle = colour;
    g.fillRect(x + dx, y + dy, w, h);
  };
  // The back row is further from the light, so it takes the darker of each pair.
  const lit = s.row;
  box(INK, -5, 4, 10, 9);
  box(shirt[lit], -4, 5, 8, 8);
  box(shirt[0], 1, 6, 3, 7);
  if (cheering && hash01(s.i, 65) < 0.7)
    for (const dx of [-7, 4]) {
      const up = hash01(s.i + dx, 68) < 0.5 ? 1 : 0;
      box(INK, dx - 1, -5 + up, 5, 12);
      box(shirt[lit], dx, 1 + up, 3, 6);
      box(skin[lit], dx, -4 + up, 3, 4);
    }
  box(INK, -4, -4, 8, 8);
  box(INK, -3, -5, 6, 10);
  box(skin[lit], -3, -3, 6, 7);
  box(skin[0], 2, -2, 1, 6);
  box(hair[lit], -3, -4, 6, 2);
  box(hair[0], hash01(s.i, 66) < 0.5 ? -3 : 2, -2, 1, 3);
  box(INK, -2, 0, 1, 1);
  box(INK, 1, 0, 1, 1);
  if (cheering) box('#5a1020', -1, 2, 2, 1);
  // Four things that make one face not the next: glasses, a beard, long hair, a cap.
  const extra = Math.floor(hash01(s.i, 70) * 8);
  if (extra === 0) {
    box(INK, -3, 0, 6, 1);
    box('#bfe8ff', -2, 0, 1, 1);
    box('#bfe8ff', 1, 0, 1, 1);
  } else if (extra === 1) {
    box(hair[0], -3, 2, 6, 2);
    box(cheering ? '#5a1020' : skin[0], -1, 2, 2, 1);
  } else if (extra === 2) {
    box(hair[lit], -4, -3, 1, 8);
    box(hair[0], 3, -3, 1, 8);
  } else if (extra === 3) {
    const cap = pick(SHIRTS, 72);
    box(cap[lit], -3, -5, 6, 3);
    box(cap[0], -4, -2, 6, 1);
  }
}

/**
 * The front row, seen from behind: a head and shoulders each, typed out. `h`
 * and `H` the hair, `s` and `S` skin, `t` and `T` the shirt, `r` something of
 * his own (a cap, a hair band, a headset); capitals are the lit side.
 */
const BACKS: readonly (readonly string[])[] = [
  // cropped
  ['................', '.....oooooo.....', '....oHHhhhho....', '...oHHhhhhhho...', '...oHhhhhhhho...', '..oSHhhhhhhhso..', '..oSohhhhhhoso..', '...ooShhhhsoo...', '....ooSssssoo...', '..ooTToooottoo..', '.oTTTTTttttttto.', 'oTTTTttttttttttо'],
  // long, over the collar
  ['................', '.....oooooo.....', '....oHHHhhho....', '...oHHHhhhhho...', '...oHHhhhhhho...', '...oHHhhhhhho...', '...oHHhhhhhho...', '...oHhhhhhhho...', '..ooHhhhhhhhoo..', '.oTTohhhhhhotto.', 'oTTTTohhhhottttо', 'oTTTTtooootttttо'],
  // a bun
  ['......oooo......', '.....oHhhho.....', '.....ohhhho.....', '....oorrrroo....', '...oHHhhhhhho...', '...oHhhhhhhho...', '..oSohhhhhhoso..', '...oohhhhhhoo...', '.....oSssso.....', '..oooTooootooo..', '.oTTTTTtttttttо.', 'oTTTTttttttttttо'],
  // a cap worn backwards
  ['................', '.....oooooo.....', '....orrrrrro....', '...orrrrrrrro...', '...orrrrrrrro...', '...oorrrrrroo...', '..oSohSssshoso..', '...ooSsssssoo...', '.....oSssso.....', '..ooTToooottoo..', '.oTTTTTtttttttо.', 'oTTTTttttttttttо'],
  // bald
  ['................', '.....oooooo.....', '....oSSSssso....', '...oSSSssssso...', '...oSSssssssо...', '..oSSssssssSso..', '..oSohhhhhhoso..', '...oohSssshoo...', '.....oSssso.....', '.oooTToooottooo.', 'oTTTTTttttttttto', 'oTTTTttttttttttо'],
  // big curls
  ['....oooooooo....', '...oHhHhhhhho...', '..oHhHhhhhhhho..', '..ohHhhhhhhhho..', '.oHhhHhhhhhhhho.', '.ohHhhhhhhhhhho.', '..oHhhhhhhhhho..', '..oohhhhhhhhoo..', '....ohhhhhho....', '..ooTooooootoo..', '.oTTTTTtttttttо.', 'oTTTTttttttttttо'],
  // a ponytail
  ['................', '.....oooooo.....', '....oHHhhhho....', '...oHHhhhhhho...', '...oHhhrrhhho...', '..oSHhohhohhso..', '..oSohoHhohoso..', '...oosoHhosoo...', '.....ooHhoo.....', '..ooToohhootoo..', '.oTTTTohhottttо.', 'oTTTTttoottttttо'],
  // a studio headset
  ['.....oooooo.....', '....orrrrrro....', '...orHhhhhrro...', '...orHhhhhhro...', '..orrhhhhhhrro..', '..orrhhhhhhrro..', '..orrhhhhhhrro..', '...oohhhhhhoo...', '.....oSssso.....', '..ooTToooottoo..', '.oTTTTTtttttttо.', 'oTTTTttttttttttо']
].map(rows => rows.map(r => r.replaceAll('о', 'o')));

function paintBack(g: Ctx, s: Seat, pose: number): void {
  const pick = <T>(list: readonly T[], salt: number): T => list[Math.floor(hash01(s.i, salt) * list.length)];
  const cheering = pose >= 2;
  const beat = (pose + Math.floor(hash01(s.i, 61) * 2)) % 2;
  // No two sit at the same height, and a few lean over to a neighbour.
  const x = s.x - 8 + (!cheering && beat && hash01(s.i, 67) < 0.25 ? 1 : 0);
  const y = s.y - 6 - Math.floor(hash01(s.i, 74) * 4) - (cheering && beat ? 2 : 0);
  const shirt = pick(SHIRTS, 62);
  const skin = pick(SKINS, 63);
  const hair = pick(HAIR, 64);
  const own = pick(SHIRTS, 72);
  const ink: Record<string, string> = { o: INK, h: hair[0], H: hair[1], s: skin[0], S: skin[1], t: shirt[0], T: shirt[1], r: own[1] };
  // An arm or two up: a fist, or an open hand.
  const up = hash01(s.i, 65) < (cheering ? 0.6 : 0.09);
  if (up)
    for (const [dx, k] of [[0, 75], [12, 76]] as const) {
      if (hash01(s.i, k) < 0.4) continue;
      const top = -4 + Math.floor(hash01(s.i, k + 2) * 3) + beat;
      for (const [grow, colour, from, h] of [[1, INK, top, 15 - top], [0, skin[1], top + 1, 6], [0, shirt[1], top + 7, 8 - top]] as const) {
        g.fillStyle = colour;
        g.fillRect(x + dx - grow, y + from, 4 + grow * 2 - (grow ? 0 : 1), h);
      }
      if (hash01(s.i, k + 4) < 0.5) {
        g.fillStyle = skin[1];
        for (const f of [0, 2]) g.fillRect(x + dx + f, y + top - 1, 1, 2);
      }
    }
  BACKS[Math.floor(hash01(s.i, 73) * BACKS.length)].forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '.') continue;
      g.fillStyle = ink[row[i]];
      g.fillRect(x + i, y + j, 1, 1);
    }
  });
}

const POSES = 4;
/** The two strips of the picture the audience is in. */
const STRIPS = [
  { y: 10, h: 24 },
  { y: 416, h: 23 }
] as const;

export interface Crowd {
  /** The stands along the north wall, behind everything. */
  drawBack(ctx: Ctx, clock: number, cheer: boolean, flashes: boolean): void;
  /** The backs of the south row, in front of the rail. */
  drawFront(ctx: Ctx, clock: number, cheer: boolean): void;
}

/** The studio audience: a full house in four poses, baked once. */
export function createCrowd(): Crowd {
  const atlas = STRIPS.map((strip, k) => {
    const c = document.createElement('canvas');
    c.width = CANVAS_W;
    c.height = strip.h * POSES;
    const g = c.getContext('2d');
    if (!g) return null;
    for (let pose = 0; pose < POSES; pose++) {
      g.save();
      g.beginPath();
      g.rect(0, pose * strip.h, CANVAS_W, strip.h);
      g.clip();
      g.translate(0, pose * strip.h - strip.y);
      for (const s of SEATS) if (s.back === (k === 1)) (s.back ? paintBack : paintPerson)(g, s, pose);
      g.restore();
    }
    return c;
  });
  const draw = (ctx: Ctx, k: number, clock: number, cheer: boolean) => {
    const sheet = atlas[k];
    if (!sheet) return;
    const { y, h } = STRIPS[k];
    const pose = (cheer ? 2 : 0) + (Math.floor(clock * (cheer ? 6 : 1.4)) % 2);
    ctx.drawImage(sheet, 0, pose * h, CANVAS_W, h, 0, y, CANVAS_W, h);
  };
  return {
    drawBack(ctx, clock, cheer, flashes) {
      draw(ctx, 0, clock, cheer);
      // Flashbulbs in the stands: a few on an ordinary night, a storm of them for a winner.
      const n = !flashes ? 0 : cheer ? 6 : 2;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < n; i++) {
        const t = clock * (cheer ? 2.6 : 0.7) + i * 0.37;
        if (t % 1 > (cheer ? 0.25 : 0.1)) continue;
        const s = SEATS[Math.floor(hash01(Math.floor(t) * 13 + i, 66) * FACING)];
        ctx.fillRect(s.x - 2, s.y - 2, 5, 5);
        ctx.fillRect(s.x - 6, s.y, 13, 1);
        ctx.fillRect(s.x, s.y - 6, 1, 13);
      }
    },
    drawFront(ctx, clock, cheer) {
      draw(ctx, 1, clock, cheer);
    }
  };
}

// --- The set, live ----------------------------------------------------------------

const clearOfDoor = (v: number, c: number) => Math.abs(v - c) > GATE + 14;

/** The bulbs on the light rail round the room, in the order they chase. */
const RAIL_BULBS: readonly Pt[] = (() => {
  const out: Pt[] = [];
  for (let x = 38; x <= CANVAS_W - 38; x += 11) if (clearOfDoor(x, CX)) out.push({ x, y: 39 });
  for (let y = 52; y <= 408; y += 11) if (clearOfDoor(y, CY)) out.push({ x: CANVAS_W - 29, y });
  for (let x = CANVAS_W - 24; x >= 24; x -= 11) if (clearOfDoor(x, CX)) out.push({ x, y: FOOT.s + 2 });
  for (let y = 408; y >= 52; y -= 11) if (clearOfDoor(y, CY)) out.push({ x: 28, y });
  return out;
})();

/** The bulbs in the emblem's red channel, spaced along the octagon. */
const EMBLEM_BULBS: readonly Pt[] = Array.from({ length: 32 }, (_, i) => {
  const edge = Math.floor(i / 4);
  const a = edge * (Math.PI / 4);
  const along = ((i % 4) + 0.5) / 4 - 0.5;
  const r = EMBLEM_R - 8.5;
  const len = 2 * r * Math.tan(Math.PI / 8);
  return { x: Math.floor(CX + Math.cos(a) * r - Math.sin(a) * along * len), y: Math.floor(CY + Math.sin(a) * r + Math.cos(a) * along * len) };
});

function chase(ctx: Ctx, bulbs: readonly Pt[], step: number, theme: StudioTheme): void {
  const [off, lit, glow] = theme.bulbs;
  ctx.fillStyle = INK;
  for (const b of bulbs) ctx.fillRect(b.x - 2, b.y - 2, 5, 5);
  ctx.fillStyle = off;
  for (const b of bulbs) ctx.fillRect(b.x - 1, b.y - 1, 3, 3);
  ctx.fillStyle = glow;
  bulbs.forEach((b, i) => {
    if ((i + step) % 4 > 1) return;
    ctx.fillRect(b.x - 2, b.y - 1, 5, 3);
    ctx.fillRect(b.x - 1, b.y - 2, 3, 5);
  });
  ctx.fillStyle = lit;
  bulbs.forEach((b, i) => {
    if ((i + step) % 4 <= 1) ctx.fillRect(b.x - 1, b.y - 1, 3, 3);
    else ctx.fillRect(b.x - 1, b.y - 1, 1, 1);
  });
}

/** Two of every four bulbs are lit and the lit ones run: the emblem's under everyone, the rail's over the walls. */
export function drawBulbs(ctx: Ctx, clock: number, theme: StudioTheme, fast: boolean, where: 'floor' | 'rail'): void {
  chase(ctx, where === 'floor' ? EMBLEM_BULBS : RAIL_BULBS, 3 - (Math.floor(clock * (fast ? 12 : 5)) % 4), theme);
}

/** Lamps along both rails of each runway, from the door inward. */
const RUNWAY_LAMPS: readonly { x: number; y: number; k: number }[] = SIDES.flatMap(side =>
  Array.from({ length: Math.floor((RUNWAY_LEN[side] - 18) / 12) * 2 }, (_, j) => {
    const [x, y] = runwayAt(side, 50 + (j >> 1) * 12, j % 2 ? HALF + 2 : -HALF - 3);
    return { x, y, k: j >> 1 };
  })
);

/** They run inward, red, while the doors are still sending the crowd through. */
export function drawRunwayLights(ctx: Ctx, clock: number, live: boolean): void {
  const step = Math.floor(clock * 9) % 4;
  ctx.fillStyle = INK;
  for (const l of RUNWAY_LAMPS) ctx.fillRect(l.x - 2, l.y - 2, 5, 5);
  for (const lit of [false, true]) {
    ctx.fillStyle = lit ? '#ffffff' : live ? '#ff3048' : '#ffc83c';
    for (const l of RUNWAY_LAMPS) if ((live && l.k % 4 === step) === lit) ctx.fillRect(l.x - 1, l.y - 1, 3, 3);
  }
}

/** The floor's own lights: one of the baked groups at a time, held for a beat. */
export function drawFloorLights(ctx: Ctx, clock: number, theme: StudioTheme, glow: readonly HTMLCanvasElement[]): void {
  if (!glow.length) return;
  const rate = theme.id === 'variety' ? 1.8 : 2.4;
  ctx.drawImage(glow[Math.floor(clock * rate) % glow.length], 0, 0);
}

/** A lamp's pool: a hard-edged oval of the lit floor, its rim broken into a checker. */
function pool(ctx: Ctx, lit: HTMLCanvasElement, x: number, y: number, rx: number, ry: number): void {
  const cx = Math.round(x);
  const cy = Math.round(y);
  for (let j = -ry; j < ry; j++) {
    const yy = cy + j;
    if (yy < FOOT.n || yy >= FOOT.s) continue;
    const k = (j + 0.5) / ry;
    const half = Math.round(Math.sqrt(1 - k * k) * rx);
    // Odd rows run two pixels longer: the frayed edge.
    const h = half - (yy & 1 ? 0 : 2);
    if (h <= 0) continue;
    const x0 = Math.max(FOOT.w, cx - h);
    const x1 = Math.min(FOOT.e, cx + h);
    if (x1 > x0) ctx.drawImage(lit, x0, yy, x1 - x0, 1, x0, yy, x1 - x0, 1);
  }
}

/** The follow spot, held on the contestant. */
export function drawSpot(ctx: Ctx, lit: HTMLCanvasElement | null, at: Pt | null): void {
  if (lit && at) pool(ctx, lit, at.x, at.y + 9, 34, 22);
}

const BARS = ['#f4f4f8', '#f0d040', '#38c8d8', '#40c060', '#d050c0', '#d83840'];

/** The monitors in the north wall: one carries the programme, the other the live picture (`feed`). */
export function drawScreens(ctx: Ctx, clock: number, theme: StudioTheme, feed: HTMLCanvasElement | null): void {
  SCREENS.forEach((s, n) => {
    if (n === 1 && feed) ctx.drawImage(feed, s.x, s.y);
    else {
      const card = Math.floor(clock / 1.6) % 3;
      if (card === 0) BARS.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(s.x + i * 6, s.y, 6, s.h);
      });
      else {
        ctx.fillStyle = card === 1 ? '#1c2c8c' : '#8c1440';
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.fillStyle = theme.trim;
        const g = letterBits(card === 1 ? '$' : '★');
        for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.bits[y * g.w + x]) ctx.fillRect(s.x + 14 + x, s.y + 2 + y, 1, 1);
      }
    }
    // Scan lines, and a line of glare.
    ctx.fillStyle = 'rgba(8, 6, 24, 0.32)';
    for (let y = s.y; y < s.y + s.h; y += 2) ctx.fillRect(s.x, y, s.w, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(s.x + 2, s.y + 1, 5, 1);
    ctx.fillRect(s.x + 1, s.y + 2, 1, 3);
  });
}

/** The size of the live picture a caller hands `drawScreens`. */
export const FEED = { w: SCREENS[0].w, h: SCREENS[0].h } as const;

const CAMERAS: readonly (readonly [number, number])[] = [
  [20, 20],
  [CANVAS_W - 21, 20],
  [CANVAS_W - 21, CANVAS_H - 22],
  [20, CANVAS_H - 22]
];

/** The four studio cameras, each turned to `at`; the red lamp shows which one is on air. */
export function drawCameras(ctx: Ctx, clock: number, at: Pt): void {
  const live = Math.floor(clock / 2.6) % 4;
  CAMERAS.forEach(([x, y], i) => {
    // The mount, then a body and a lens laid along one of sixteen headings.
    const a = (Math.round(Math.atan2(at.y - y, at.x - x) / (Math.PI / 8)) * Math.PI) / 8;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    ctx.fillStyle = INK;
    pixelDisc(ctx, x, y, 11);
    ctx.fillStyle = '#5b6486';
    pixelDisc(ctx, x, y, 9.5);
    ctx.fillStyle = '#8d97b4';
    pixelDisc(ctx, x - 1, y - 1, 7.5);
    const bar = (from: number, to: number, thick: number, colour: string, up = 0) => {
      ctx.fillStyle = colour;
      pixelLine(ctx, x + dx * from, y + dy * from - up, x + dx * to, y + dy * to - up, thick);
    };
    bar(-7, 12, 9, INK, 2);
    bar(-6, 6, 7, '#c4cbe0', 2);
    bar(-6, 6, 3, '#f4f6ff', 4);
    bar(8, 11, 6, '#343c5c', 2);
    bar(12, 12, 4, '#7fe0ff', 2);
    ctx.fillStyle = i === live ? '#ff2438' : '#6a1a28';
    ctx.fillRect(x - 2, y - 5, 4, 4);
    if (i === live) {
      ctx.fillStyle = '#ffb0a0';
      ctx.fillRect(x - 2, y - 5, 2, 2);
    }
  });
}

// --- Celebration ------------------------------------------------------------------

const PARTY = ['#ff4f8a', '#ffd23c', '#3f8cff', '#38d39a', '#ffffff', '#ff8a2c'];
const PARTY_BACK = ['#a8265a', '#b8841c', '#2450b0', '#1c8a64', '#a8a8c4', '#b0501c'];

/**
 * Confetti as a pure function of the seconds since it was thrown: it drops,
 * sways, and lies where it lands until the next door. `count` pieces.
 */
export function drawConfetti(ctx: Ctx, t: number, count: number): void {
  if (t < 0) return;
  for (let c = 0; c < PARTY.length; c++)
    for (const under of [true, false]) {
      ctx.fillStyle = under ? PARTY_BACK[c] : PARTY[c];
      for (let i = c; i < count; i += PARTY.length) {
        const delay = hash01(i, 81) * 0.9;
        if (t < delay) continue;
        const k = Math.min(1, (t - delay) / (1.1 + hash01(i, 82) * 1.2));
        const air = 1 - k;
        const ty = FOOT.n + 6 + hash01(i, 84) * (FOOT.s - FOOT.n - 12);
        const x = Math.round(ARENA.x + 8 + hash01(i, 83) * (ARENA.w - 16) + Math.sin(t * 5 + i) * 14 * air);
        const y = Math.round(ty - air * (ty + 30));
        // Turning over in the air, and one side or the other up once down.
        const phase = k < 1 ? Math.floor(t * 10 + i) % 4 : i % 3;
        if ((phase > 1) !== under) continue;
        if (phase === 0) ctx.fillRect(x, y, 4, 3);
        else if (phase === 1) ctx.fillRect(x, y, 3, 4);
        else if (phase === 2) ctx.fillRect(x, y, 4, 2);
        else ctx.fillRect(x, y, 2, 4);
      }
    }
}

type PopKind = 'hit' | 'kill' | 'prize' | 'blast';
const POP_SECONDS: Record<PopKind, number> = { hit: 0.1, kill: 0.2, prize: 0.55, blast: 0.5 };

export interface Pops {
  add(kind: PopKind, x: number, y: number, size?: number): void;
  update(dt: number): void;
  /** The big ones go under the figures, so a fireball never hides who is walking out of it. */
  draw(ctx: Ctx, layer: 'under' | 'over'): void;
  clear(): void;
}

/** A twinkle: a four-point star of whole pixels in the current fill. */
export function drawTwinkle(ctx: Ctx, x: number, y: number, r: number): void {
  const n = Math.round(r);
  if (n <= 0) return;
  const cx = Math.round(x);
  const cy = Math.round(y);
  ctx.fillRect(cx - n, cy, n * 2 + 1, 1);
  ctx.fillRect(cx, cy - n, 1, n * 2 + 1);
  const m = Math.floor(n / 3);
  if (m > 0) ctx.fillRect(cx - m, cy - m, m * 2 + 1, m * 2 + 1);
}

/**
 * The flash of a hit going home, four drawings long: a hot star, the star
 * opened, its points let go, and the last of them. Straight-edged all through,
 * and empty in the middle from the second frame so the body shows.
 */
export function drawBurst(ctx: Ctx, x: number, y: number, k: number, size: number, turn: number): void {
  const frame = Math.min(3, Math.floor(k * 4));
  const points = 9;
  const spike = (i: number, from: number, to: number, wide: number, colour: string) => {
    const a = turn + (i * Math.PI * 2) / points;
    const reach = 0.72 + hash01(i + Math.floor(turn * 9), 93) * 0.56;
    ctx.fillStyle = colour;
    const n = Math.max(1, Math.round((to - from) * size * reach));
    for (let j = 0; j <= n; j++) {
      const d = from * size + j;
      const t = Math.max(1, Math.round(wide * size * (1 - j / n)));
      ctx.fillRect(Math.round(x + Math.cos(a) * d - t / 2), Math.round(y + Math.sin(a) * d - t / 2), t, t);
    }
  };
  for (let i = 0; i < points; i++) {
    if (frame === 0) {
      spike(i, 0, 11, 6, '#ff8a2c');
      continue;
    }
    if (frame === 1) spike(i, 7, 18, 5, '#e0341c');
    if (frame === 1) spike(i, 8, 15, 3, '#ffd23c');
    if (frame === 2) spike(i, 14, 21, 3, i % 2 ? '#ff8a2c' : '#e0341c');
    if (frame === 3 && i % 2) spike(i, 20, 24, 1, '#c02818');
  }
  if (frame === 0) for (let i = 0; i < points; i++) spike(i, 0, 7, 4, '#fff6c0');
}

/** A fireball as the arcade stacked them: hard rings of heat that burn out from the middle, then break up. */
function fireball(ctx: Ctx, x: number, y: number, r: number, k: number, turn: number): void {
  const heat = ['#5a1420', '#c02818', '#f4641c', '#ffb428', '#fff09a', '#ffffff'];
  // Lobes round the edge, so it is a cloud and not a coin.
  const lobes = (grow: number, colour: string, checker = false) => {
    ctx.fillStyle = colour;
    pixelDisc(ctx, x, y, grow * 0.82, grow * 0.82, checker);
    for (let i = 0; i < 7; i++) {
      const a = turn + (i * Math.PI * 2) / 7;
      pixelDisc(ctx, x + Math.cos(a) * grow * 0.66, y + Math.sin(a) * grow * 0.62, grow * (0.34 + hash01(i, 92) * 0.14), undefined, checker);
    }
  };
  if (k < 0.62) {
    const grown = r * (0.45 + 0.55 * Math.min(1, k * 4));
    const cool = Math.floor(k * 6);
    for (let n = 0; n + cool < heat.length; n++) lobes(grown * (1 - n * 0.17), heat[n]);
  } else {
    // Smoke, thinning through a checker to nothing.
    lobes(r * 0.9, k > 0.8 ? '#6a5a78' : '#4a3a58', true);
    if (k < 0.8) lobes(r * 0.5, '#c02818', true);
  }
}

/**
 * The drawn flashes the particle system has no shape for: a spark where a
 * round lands, the burst of a kill, the ring of stars off a prize, a
 * fireball. Capped, so a grenade in a crowd cannot flood a frame.
 */
export function createPops(): Pops {
  let pops: { kind: PopKind; x: number; y: number; size: number; t: number; turn: number }[] = [];
  let n = 0;
  return {
    add(kind, x, y, size = 1) {
      if (pops.length >= 48) pops.shift();
      pops.push({ kind, x, y, size, t: 0, turn: hash01(++n, 91) * 6 });
    },
    update(dt) {
      for (const p of pops) p.t += dt;
      pops = pops.filter(p => p.t < POP_SECONDS[p.kind]);
    },
    draw(ctx, layer) {
      for (const p of pops) {
        if ((p.kind === 'kill' || p.kind === 'blast') !== (layer === 'under')) continue;
        const k = p.t / POP_SECONDS[p.kind];
        const x = Math.round(p.x);
        const y = Math.round(p.y);
        if (p.kind === 'hit') {
          ctx.fillStyle = '#ff7a1a';
          drawTwinkle(ctx, x, y, k < 0.5 ? 7 : 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x - 1, y - 1, 3, 3);
        } else if (p.kind === 'kill') {
          drawBurst(ctx, x, y, k, p.size, p.turn);
        } else if (p.kind === 'prize') {
          ctx.fillStyle = k < 0.5 ? '#ffffff' : '#ffe066';
          pixelRing(ctx, x, y, 10 + k * 34 * p.size, k < 0.4 ? 3 : 2, 1, k > 0.6 ? 14 : 0);
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4 + p.turn;
            const d = (12 + Math.sqrt(k) * 38) * p.size;
            const sx = x + Math.cos(a) * d;
            const sy = y + Math.sin(a) * d;
            const r = 6 * (1 - k * 0.7);
            ctx.fillStyle = '#e08a00';
            drawTwinkle(ctx, sx, sy + 1, r);
            ctx.fillStyle = '#fff0a0';
            drawTwinkle(ctx, sx, sy, r);
          }
        } else fireball(ctx, x, y, p.size, k, p.turn);
      }
    },
    clear() {
      pops = [];
    }
  };
}
