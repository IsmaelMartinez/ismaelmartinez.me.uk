/**
 * PRIME TIME's set: the lit television studio the figures of `render.ts` play
 * on. Three studios and the prize room each have their own floor, walls and
 * lights (`THEMES`, `DOME_THEME`), and all four share one studio audience in
 * the stands along the walls, a camera in each corner that follows the
 * contestant, chasing bulbs and sweeping spotlights.
 *
 * What never moves is baked per studio (`paintStudio`); the audience is baked
 * once into a small atlas of four poses (`createCrowd`) and blitted by strip;
 * everything else here is drawn per frame from the draw clock and `hash01`,
 * so no part of the set can touch the run or its seed. Callers pass a frozen
 * clock to hold the set still for a visitor who asked for reduced motion.
 *
 * The floors are light and the figures dark on purpose: it is what lets a
 * bright studio stay readable. Anything drawn pale over them (a round, a
 * banner, a cash floater) carries a dark edge.
 */
import { hash01 } from '../engine';
import { ARENA, CANVAS_H, CANVAS_W, DOOR_W, SIDES, WALL, doorCentre, doorRect, inwardOf, type Pt } from './arena';

type Side = (typeof SIDES)[number];

export interface StudioTheme {
  pattern: 'rays' | 'disco' | 'hex' | 'stars';
  /** The floor's tones, lightest first; the pattern picks between them. */
  floor: readonly string[];
  /** The edge the floor darkens to, and the lines painted on it. */
  floorEdge: string;
  floorLine: string;
  /** The runway from each door and the paint on it. */
  runway: string;
  runwayPaint: string;
  /** The wall band: its face, its lit rim, its shaded side and the stand the audience sits in. */
  wall: string;
  wallLight: string;
  wallDark: string;
  stand: string;
  /** The two colours the bulbs alternate between, and the sweeping spots'. */
  bulbs: readonly [string, string];
  spots: readonly string[];
  /** The emblem's plate, ring and chevrons, and what is painted in it. */
  emblem: string;
  accent: string;
  mark: string;
  /** Text accents: the banners and the map title. */
  trim: string;
}

/** One set per studio, and a golden one for the prize room. */
export const THEMES: readonly StudioTheme[] = [
  // Studio 1, the quiz show: a sky blue sunburst with pink and yellow trim.
  {
    pattern: 'rays',
    floor: ['#92d6ff', '#62bbf7', '#ffd21f', '#ff6fae'],
    floorEdge: '#1f6fd0',
    floorLine: '#ffffff',
    runway: '#3d74d8',
    runwayPaint: '#ffe066',
    wall: '#f4508f',
    wallLight: '#ffb3d2',
    wallDark: '#8f1f5c',
    stand: '#3a2a78',
    bulbs: ['#fff3b0', '#ffd21f'],
    spots: ['#ffffff', '#ffffff', '#ffd3ea'],
    emblem: '#fff7dc',
    accent: '#f4508f',
    mark: '1',
    trim: '#ffe066'
  },
  // Studio 2, the variety hall: a lit disco floor inside red caution walls.
  {
    pattern: 'disco',
    floor: ['#cfb2ff', '#b48ffa', '#a57ff0', '#f29ae6'],
    floorEdge: '#6d3fc4',
    floorLine: '#f6ecff',
    runway: '#7a2fb0',
    runwayPaint: '#ffd34a',
    wall: '#e23a2a',
    wallLight: '#ff9a7a',
    wallDark: '#7a1210',
    stand: '#4a1030',
    bulbs: ['#fff6c8', '#ffb21f'],
    spots: ['#ffffff', '#ffd6f6', '#ffffff'],
    emblem: '#fff0c4',
    accent: '#e23a2a',
    mark: '2',
    trim: '#ffd34a'
  },
  // Studio 3, the grand final: mint glass hexagons in a lavender arena.
  {
    pattern: 'hex',
    floor: ['#b2f5dc', '#8debcb', '#6fdcbd', '#ffbfe0'],
    floorEdge: '#128a8c',
    floorLine: '#ffffff',
    runway: '#1f8f94',
    runwayPaint: '#ffffff',
    wall: '#7f6ff0',
    wallLight: '#c9c0ff',
    wallDark: '#37278f',
    stand: '#221a5c',
    bulbs: ['#d8fff0', '#39e6a0'],
    spots: ['#ffffff', '#ffe2f2', '#e4fff4'],
    emblem: '#f3efff',
    accent: '#7f3ff0',
    mark: '3',
    trim: '#b8ffe2'
  }
];
export const DOME_THEME: StudioTheme = {
  pattern: 'stars',
  floor: ['#ffe88c', '#ffd24a', '#f5a80a', '#ffffff'],
  floorEdge: '#d4700a',
  floorLine: '#ffffff',
  runway: '#c81e3c',
  runwayPaint: '#ffd34a',
  wall: '#f0b01c',
  wallLight: '#fff0a0',
  wallDark: '#8a4d04',
  stand: '#7a1428',
  bulbs: ['#ffffff', '#ff5a7a'],
  spots: ['#ffffff', '#fff6cc', '#ffd9d9'],
  emblem: '#ffffff',
  accent: '#c81e3c',
  mark: '$',
  trim: '#ffe066'
};

/** The outline under anything pale or yellow drawn over a bright floor. */
export const INK = '#1a1038';
/** The party colours: confetti, pops and the audience's shirts. */
const PARTY = ['#ff4f8b', '#ffd21f', '#28c76f', '#2f9bff', '#a259ff', '#ff8a1f'] as const;

const CX = CANVAS_W / 2;
const CY = CANVAS_H / 2;

/** How far each door's runway reaches onto the floor. */
const RUNWAY_LEN: Record<Side, number> = { n: 66, s: 66, e: 150, w: 150 };
const RUNWAY_W = DOOR_W - 14;

/** Adds a star's path, `points` spikes from `r0` out to `r1`. */
function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r1: number, r0: number, points = 5, turn = -Math.PI / 2): void {
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i * Math.PI) / points;
    const r = i % 2 ? r0 : r1;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

// --- Light ----------------------------------------------------------------------

const lightCache = new Map<string, HTMLCanvasElement | null>();
const LIGHT_PX = 128;

/**
 * A pool of light, baked per colour so a frame never builds a gradient:
 * `soft` falls off from the middle, `hard` is a stage lamp's disc with a
 * crisp edge. The caller's `globalAlpha` is replaced by `alpha`.
 */
export function drawLight(ctx: CanvasRenderingContext2D, colour: string, x: number, y: number, rx: number, ry: number, alpha: number, kind: 'soft' | 'hard' = 'soft'): void {
  const key = `${colour}-${kind}`;
  let c = lightCache.get(key);
  if (c === undefined) {
    c = document.createElement('canvas');
    c.width = c.height = LIGHT_PX;
    const g = c.getContext('2d');
    if (g) {
      const h = LIGHT_PX / 2;
      const grad = g.createRadialGradient(h, h, 0, h, h, h);
      const stops = kind === 'soft' ? [[0, 1], [0.35, 0.55], [0.7, 0.16], [1, 0]] : [[0, 0.75], [0.8, 0.9], [0.9, 1], [1, 0]];
      for (const [at, a] of stops) grad.addColorStop(at, `${colour}${Math.round(a * 255).toString(16).padStart(2, '0')}`);
      g.fillStyle = grad;
      g.fillRect(0, 0, LIGHT_PX, LIGHT_PX);
    } else c = null;
    lightCache.set(key, c);
  }
  if (!c) return;
  ctx.globalAlpha = alpha;
  ctx.drawImage(c, x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = 1;
}

// --- The baked studio -------------------------------------------------------------

function paintRays(ctx: CanvasRenderingContext2D, theme: StudioTheme): void {
  const n = 28;
  ctx.fillStyle = theme.floor[1];
  ctx.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
  ctx.fillStyle = theme.floor[0];
  ctx.beginPath();
  for (let i = 0; i < n; i += 2) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    ctx.moveTo(CX, CY);
    ctx.lineTo(CX + Math.cos(a) * 420, CY + Math.sin(a) * 420);
    ctx.lineTo(CX + Math.cos(b) * 420, CY + Math.sin(b) * 420);
    ctx.closePath();
  }
  ctx.fill();
}

/** Studio 1: rays, target rings round the emblem and a quarter target in each corner. */
function paintQuizFloor(ctx: CanvasRenderingContext2D, theme: StudioTheme): void {
  paintRays(ctx, theme);
  const ring = (x: number, y: number, r: number, w: number, colour: string, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(CX, CY, 112, 26, '#ffffff', 1);
  ring(CX, CY, 112, 18, theme.floor[2], 1);
  for (const [x, y] of [
    [ARENA.x, ARENA.y],
    [ARENA.x + ARENA.w, ARENA.y],
    [ARENA.x, ARENA.y + ARENA.h],
    [ARENA.x + ARENA.w, ARENA.y + ARENA.h]
  ]) {
    ring(x, y, 88, 16, theme.floor[3], 1);
    ring(x, y, 72, 16, '#ffffff', 1);
    ring(x, y, 56, 16, '#ff9fca', 1);
    ring(x, y, 40, 16, '#ffffff', 1);
    ring(x, y, 16, 32, theme.floor[3], 1);
  }
  ctx.globalAlpha = 1;
}

/** The disco floor's tile size: the floor is exactly 13 by 8 of them. */
const TILE = 48;
const TILE_COLS = Math.round(ARENA.w / TILE);
const TILE_ROWS = Math.round(ARENA.h / TILE);

/** Studio 2: glass tiles lit from underneath, each with a bevel and a gleam. */
function paintDiscoFloor(ctx: CanvasRenderingContext2D, theme: StudioTheme): void {
  ctx.fillStyle = theme.floorEdge;
  ctx.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
  for (let r = 0; r < TILE_ROWS; r++) {
    for (let c = 0; c < TILE_COLS; c++) {
      const x = ARENA.x + c * TILE;
      const y = ARENA.y + r * TILE;
      const pink = hash01(r * TILE_COLS + c, 41) < 0.16;
      ctx.fillStyle = pink ? theme.floor[3] : theme.floor[(r + c) % 2 ? 1 : 0];
      ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillRect(x + 1, y + 1, TILE - 2, 2);
      ctx.fillRect(x + 1, y + 1, 2, TILE - 2);
      ctx.fillStyle = 'rgba(90, 40, 170, 0.2)';
      ctx.fillRect(x + 1, y + TILE - 3, TILE - 2, 2);
      ctx.fillRect(x + TILE - 3, y + 1, 2, TILE - 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.moveTo(x + 7, y + 17);
      ctx.lineTo(x + 17, y + 7);
      ctx.lineTo(x + 23, y + 7);
      ctx.lineTo(x + 7, y + 23);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/** Studio 3: glass hexagons with white grout, a few tinted pink. */
function paintHexFloor(ctx: CanvasRenderingContext2D, theme: StudioTheme): void {
  ctx.fillStyle = theme.floor[1];
  ctx.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
  const R = 26;
  const dx = R * 1.5;
  const dy = R * Math.sqrt(3);
  let i = 0;
  for (let c = -9; c <= 9; c++) {
    for (let r = -5; r <= 5; r++, i++) {
      const x = CX + c * dx;
      const y = CY + (r + (c % 2 ? 0.5 : 0)) * dy;
      const k = hash01(i, 43);
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (s * Math.PI) / 3;
        if (s === 0) ctx.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
        else ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
      }
      ctx.closePath();
      ctx.fillStyle = k < 0.1 ? theme.floor[3] : theme.floor[k < 0.4 ? 0 : k < 0.75 ? 1 : 2];
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(20, 130, 125, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + R * 0.86, y);
      ctx.lineTo(x + R * 0.43, y + R * 0.745);
      ctx.lineTo(x - R * 0.43, y + R * 0.745);
      ctx.stroke();
    }
  }
}

/** The prize room: a cream and gold sunburst with stars set into it. */
function paintStarFloor(ctx: CanvasRenderingContext2D, theme: StudioTheme): void {
  paintRays(ctx, theme);
  for (let i = 0; i < 34; i++) {
    const x = ARENA.x + 24 + ((i * 97) % (ARENA.w - 48));
    const y = ARENA.y + 24 + hash01(i, 45) * (ARENA.h - 48);
    if (Math.hypot(x - CX, y - CY) < 84) continue;
    const r = 6 + hash01(i, 46) * 9;
    ctx.fillStyle = theme.floor[2];
    ctx.beginPath();
    starPath(ctx, x + 1, y + 1.5, r + 2, r * 0.52, 5, -Math.PI / 2 + hash01(i, 47));
    ctx.fill();
    ctx.fillStyle = theme.floor[3];
    ctx.beginPath();
    starPath(ctx, x, y, r, r * 0.45, 5, -Math.PI / 2 + hash01(i, 47));
    ctx.fill();
  }
}

/** What a working studio leaves on any floor: gaffer-tape marks, and the shine of the lamps above. */
function paintShine(ctx: CanvasRenderingContext2D, theme: StudioTheme): void {
  const tape = [theme.accent, '#ffffff', theme.runway];
  for (let i = 0; i < 14; i++) {
    const x = Math.round(ARENA.x + 40 + hash01(i, 51) * (ARENA.w - 80));
    const y = Math.round(ARENA.y + 40 + hash01(i, 52) * (ARENA.h - 80));
    if (Math.hypot(x - CX, y - CY) < 80) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(hash01(i, 53) * Math.PI);
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = tape[i % 3];
    ctx.fillRect(-6, -1.5, 12, 3);
    ctx.fillRect(-1.5, i % 2 ? -6 : 0, 3, i % 2 ? 12 : 7);
    ctx.restore();
  }
  // The gloss: a lit middle, two long diagonal sheens and a shaded edge.
  const glow = ctx.createRadialGradient(CX, CY, 40, CX, CY, 330);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
  for (const [x, w] of [
    [120, 46],
    [184, 14],
    [430, 70],
    [520, 18]
  ]) {
    ctx.beginPath();
    ctx.moveTo(ARENA.x + x + 150, ARENA.y);
    ctx.lineTo(ARENA.x + x + 150 + w, ARENA.y);
    ctx.lineTo(ARENA.x + x + w - 90, ARENA.y + ARENA.h);
    ctx.lineTo(ARENA.x + x - 90, ARENA.y + ARENA.h);
    ctx.closePath();
    ctx.fill();
  }
  const edge = ctx.createRadialGradient(CX, CY, 250, CX, CY, 400);
  edge.addColorStop(0, `${theme.floorEdge}00`);
  edge.addColorStop(1, `${theme.floorEdge}50`);
  ctx.fillStyle = edge;
  ctx.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
}

/** A door's runway onto the floor: glossy, chevrons pointing in, white edges the chasing lights sit on. */
function paintRunway(ctx: CanvasRenderingContext2D, theme: StudioTheme, side: Side): void {
  const c = doorCentre(side);
  const inward = inwardOf(side);
  const len = RUNWAY_LEN[side] + WALL;
  ctx.save();
  // Drawn once pointing east from the outer face of the wall, then turned.
  ctx.translate(c.x - (inward.x * WALL) / 2, c.y - (inward.y * WALL) / 2);
  ctx.rotate(Math.atan2(inward.y, inward.x));
  const h = RUNWAY_W / 2;
  const shape = (grow: number) => {
    ctx.beginPath();
    ctx.moveTo(0, -h - grow);
    ctx.lineTo(len - 14 + grow, -h - grow);
    ctx.lineTo(len + grow, -h + 14 - grow * 0.4);
    ctx.lineTo(len + grow, h - 14 + grow * 0.4);
    ctx.lineTo(len - 14 + grow, h + grow);
    ctx.lineTo(0, h + grow);
    ctx.closePath();
  };
  ctx.fillStyle = 'rgba(20, 10, 60, 0.28)';
  shape(5);
  ctx.fill();
  shape(3);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  shape(0);
  ctx.fillStyle = theme.runway;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  for (let x = 4; x < len - 16; x += 12) ctx.fillRect(x, -h + 7, 6, h * 2 - 14);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, -h + 7, len - 10, 9);
  ctx.fillStyle = theme.runwayPaint;
  for (let x = WALL + 12; x < len - 16; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x, -17);
    ctx.lineTo(x + 9, -17);
    ctx.lineTo(x + 21, 0);
    ctx.lineTo(x + 9, 17);
    ctx.lineTo(x, 17);
    ctx.lineTo(x + 12, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** The emblem in the middle of the floor: the arcade's octagon and red chevrons, with the studio's number in it. */
function paintEmblem(ctx: CanvasRenderingContext2D, theme: StudioTheme): void {
  const octagon = (r: number, colour: string) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      if (i === 0) ctx.moveTo(CX + Math.cos(a) * r, CY + Math.sin(a) * r);
      else ctx.lineTo(CX + Math.cos(a) * r, CY + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  };
  octagon(72, 'rgba(20, 10, 60, 0.25)');
  octagon(69, '#ffffff');
  octagon(66, theme.wallDark);
  octagon(55, theme.accent);
  octagon(52, theme.emblem);
  ctx.fillStyle = theme.accent;
  for (const [dx, dy] of [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0]
  ]) {
    ctx.beginPath();
    ctx.moveTo(CX + dx * 45 - dy * 13, CY + dy * 45 - dx * 13);
    ctx.lineTo(CX + dx * 45 + dy * 13, CY + dy * 45 + dx * 13);
    ctx.lineTo(CX + dx * 27, CY + dy * 27);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = theme.bulbs[1];
  ctx.beginPath();
  starPath(ctx, CX, CY, 25, 17, 12);
  ctx.fill();
  ctx.font = 'bold 29px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.strokeText(theme.mark, CX, CY + 1.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(theme.mark, CX, CY + 1.5);
}

/** The width of the stand at the back of the wall band; the face with the bulbs is the rest. */
const STAND = 20;

/** The walls: a lit rim, the audience's stand, and the set's face with its panel seams. */
function paintWalls(ctx: CanvasRenderingContext2D, theme: StudioTheme): void {
  const frame = (inset: number, colour: string) => {
    const w = WALL - inset;
    ctx.fillStyle = colour;
    ctx.fillRect(inset, inset, CANVAS_W - inset * 2, w);
    ctx.fillRect(inset, CANVAS_H - WALL, CANVAS_W - inset * 2, w);
    ctx.fillRect(inset, inset, w, CANVAS_H - inset * 2);
    ctx.fillRect(CANVAS_W - WALL, inset, w, CANVAS_H - inset * 2);
  };
  frame(0, theme.wallLight);
  frame(2, theme.wallDark);
  frame(3, theme.stand);
  // The step between the two rows of seats.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
  ctx.fillRect(WALL, 11, CANVAS_W - WALL * 2, 1);
  ctx.fillRect(WALL, CANVAS_H - 12, CANVAS_W - WALL * 2, 1);
  ctx.fillRect(11, WALL, 1, CANVAS_H - WALL * 2);
  ctx.fillRect(CANVAS_W - 12, WALL, 1, CANVAS_H - WALL * 2);
  frame(STAND, theme.wallLight);
  frame(STAND + 1, theme.wall);
  frame(WALL - 2, theme.wallDark);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let x = ARENA.x + 24; x < ARENA.x + ARENA.w; x += 48) {
    ctx.fillRect(x, STAND + 1, 1, WALL - STAND - 3);
    ctx.fillRect(x, CANVAS_H - WALL + 2, 1, WALL - STAND - 3);
  }
  for (let y = ARENA.y + 24; y < ARENA.y + ARENA.h; y += 48) {
    ctx.fillRect(STAND + 1, y, WALL - STAND - 3, 1);
    ctx.fillRect(CANVAS_W - WALL + 2, y, WALL - STAND - 3, 1);
  }
  // The floor lies in the walls' shade along the top and the left.
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(20, 10, 60, ${0.2 - i * 0.032})`;
    ctx.fillRect(ARENA.x, ARENA.y + i, ARENA.w, 1);
    ctx.fillRect(ARENA.x + i, ARENA.y, 1, ARENA.h);
  }
  // Each corner is a steel deck with a camera's pedestal on it.
  for (const [x, y] of CAMERAS) {
    ctx.fillStyle = theme.wallDark;
    ctx.fillRect(x - 15, y - 15, 30, 30);
    ctx.fillStyle = theme.wall;
    ctx.fillRect(x - 13, y - 13, 26, 26);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let k = -10; k < 12; k += 5) ctx.fillRect(x - 13, y + k, 26, 2);
    ctx.fillStyle = 'rgba(20, 10, 40, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y + 1, 9, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A door: a portal through the wall with a striped jamb each side. */
function paintPortal(ctx: CanvasRenderingContext2D, theme: StudioTheme, side: Side): void {
  const r = doorRect(side);
  const inward = inwardOf(side);
  const flat = inward.x === 0;
  // The dark of the wings, deepest at the outer face.
  for (let i = 0; i < WALL; i += 3) {
    ctx.fillStyle = `rgba(14, 6, 40, ${0.72 * (1 - i / WALL)})`;
    if (flat) ctx.fillRect(r.x, inward.y > 0 ? i : CANVAS_H - i - 3, r.w, 3);
    else ctx.fillRect(inward.x > 0 ? i : CANVAS_W - i - 3, r.y, 3, r.h);
  }
  for (const end of [0, 1]) {
    const x = flat ? r.x - 5 + end * r.w : r.x;
    const y = flat ? r.y : r.y - 5 + end * r.h;
    const w = flat ? 10 : WALL;
    const h = flat ? WALL : 10;
    ctx.fillStyle = INK;
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = theme.bulbs[1];
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = INK;
    for (let k = 0; k < WALL; k += 10) {
      ctx.beginPath();
      if (flat) {
        ctx.moveTo(x, y + k + 5);
        ctx.lineTo(x + w, y + k);
        ctx.lineTo(x + w, y + k + 4);
        ctx.lineTo(x, y + k + 9);
      } else {
        ctx.moveTo(x + k + 5, y);
        ctx.lineTo(x + k, y + h);
        ctx.lineTo(x + k + 4, y + h);
        ctx.lineTo(x + k + 9, y);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillRect(x, y, flat ? 2 : w, flat ? h : 2);
  }
}

/** The baked studio: floor, runways, emblem, walls and the doors through them. */
export function paintStudio(ctx: CanvasRenderingContext2D, theme: StudioTheme): void {
  ctx.fillStyle = theme.floorEdge;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
  ctx.clip();
  if (theme.pattern === 'rays') paintQuizFloor(ctx, theme);
  else if (theme.pattern === 'disco') paintDiscoFloor(ctx, theme);
  else if (theme.pattern === 'hex') paintHexFloor(ctx, theme);
  else paintStarFloor(ctx, theme);
  paintShine(ctx, theme);
  ctx.restore();
  paintWalls(ctx, theme);
  for (const side of SIDES) {
    paintRunway(ctx, theme, side);
    paintPortal(ctx, theme, side);
  }
  paintEmblem(ctx, theme);
}

// --- The audience -----------------------------------------------------------------

/** Quieter than the party colours: two hundred bright shirts read as confetti, not as people. */
const SHIRTS = ['#5f7fe0', '#e86a9a', '#f2f2fa', '#8a6ad8', '#e9b23c', '#3fae9c'];
const SKINS = ['#f6c79c', '#e0a070', '#b87245', '#8a5230', '#ffd9b8'];
const HAIR = ['#2a1a14', '#6b3a1a', '#d9a13a', '#e8e4dc', '#b8402a', '#1c1c30', '#ff6ab0'];

/** One member of the audience, facing the way `side`'s wall faces; `pose` 0 and 1 sway, 2 and 3 cheer. */
function paintPerson(g: CanvasRenderingContext2D, x0: number, y0: number, side: Side, i: number, pose: number): void {
  const inward = inwardOf(side);
  const cheering = pose >= 2;
  const beat = (pose + Math.floor(hash01(i, 61) * 2)) % 2;
  const lift = cheering ? (beat ? 2.5 : 0) : beat ? 0.9 : 0;
  const x = x0;
  const y = y0 - lift;
  const shirt = SHIRTS[Math.floor(hash01(i, 62) * SHIRTS.length)];
  const skin = SKINS[Math.floor(hash01(i, 63) * SKINS.length)];
  const hair = HAIR[Math.floor(hash01(i, 64) * HAIR.length)];
  g.fillStyle = shirt;
  g.beginPath();
  g.ellipse(x, y + 5, 5, 3.8, 0, 0, Math.PI * 2);
  g.fill();
  if (cheering && hash01(i, 65) < 0.75) {
    g.strokeStyle = shirt;
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(x - 3.6, y + 4);
    g.lineTo(x - 5, y - 3);
    g.moveTo(x + 3.6, y + 4);
    g.lineTo(x + 5, y - 3);
    g.stroke();
    g.fillStyle = skin;
    g.fillRect(x - 6.2, y - 5, 2.4, 2.4);
    g.fillRect(x + 3.8, y - 5, 2.4, 2.4);
  }
  // A dark edge parts each head from the row behind it.
  g.fillStyle = INK;
  g.beginPath();
  g.arc(x, y - 0.4, 4.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = side === 's' ? hair : skin;
  g.beginPath();
  g.arc(x, y - 0.4, 3.4, 0, Math.PI * 2);
  g.fill();
  if (side !== 's') {
    g.fillStyle = hair;
    g.beginPath();
    if (side === 'n') g.arc(x, y - 1, 3.5, Math.PI, Math.PI * 2);
    else g.arc(x - inward.x * 0.7, y - 0.8, 3.4, inward.x > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, inward.x > 0 ? Math.PI * 1.6 : Math.PI * 0.6);
    g.fill();
    g.fillStyle = INK;
    if (side === 'n') {
      g.fillRect(x - 1.8, y - 0.2, 1.1, 1.3);
      g.fillRect(x + 0.7, y - 0.2, 1.1, 1.3);
    } else g.fillRect(x + inward.x * 1.6 - 0.5, y - 0.2, 1, 1);
  }
}

/** Every seat, once: the door gaps and the corner cameras are left clear. */
const SEATS: { side: Side; x: number; y: number; i: number }[] = (() => {
  const seats: { side: Side; x: number; y: number; i: number }[] = [];
  let i = 0;
  const gap = DOOR_W / 2 + 13;
  for (const row of [0, 1]) {
    const depth = row ? 14.5 : 6;
    for (let x = 39 + row * 6; x < CANVAS_W - 36; x += 12) {
      if (Math.abs(x - CX) < gap) continue;
      seats.push({ side: 'n', x, y: depth - 1, i: i++ });
      seats.push({ side: 's', x, y: CANVAS_H - 21 + depth - 1.5, i: i++ });
    }
    for (let y = 40 + row * 6; y < CANVAS_H - 36; y += 12) {
      if (Math.abs(y - CY) < gap) continue;
      seats.push({ side: 'w', x: depth, y, i: i++ });
      seats.push({ side: 'e', x: CANVAS_W - depth, y, i: i++ });
    }
  }
  return seats;
})();

const POSES = 4;
/** Each wall's strip of the atlas: the stand, a little over the top for raised hands. */
const STRIP = STAND;

export interface Crowd {
  rebuild(dpr?: number): void;
  /** `cheer` puts their hands up; `clock` picks the beat of the pose; `flashes` lets them take pictures. */
  draw(ctx: CanvasRenderingContext2D, clock: number, cheer: boolean, flashes: boolean): void;
}

/**
 * The studio audience: a full house in four poses, baked at device
 * resolution into one strip per wall and pose, so a full house costs four
 * blits a frame.
 */
export function createCrowd(): Crowd {
  let rows: HTMLCanvasElement | null = null;
  let cols: HTMLCanvasElement | null = null;
  let scale = 1;
  return {
    rebuild(dpr = scale) {
      scale = dpr;
      rows = document.createElement('canvas');
      cols = document.createElement('canvas');
      rows.width = CANVAS_W * dpr;
      rows.height = STRIP * 2 * POSES * dpr;
      cols.width = STRIP * 2 * POSES * dpr;
      cols.height = CANVAS_H * dpr;
      const gr = rows.getContext('2d');
      const gc = cols.getContext('2d');
      if (!gr || !gc) {
        rows = cols = null;
        return;
      }
      for (let pose = 0; pose < POSES; pose++) {
        for (const [k, side] of SIDES.entries()) {
          const flat = side === 'n' || side === 's';
          const g = flat ? gr : gc;
          const slot = (pose * 2 + (k >> 1)) * STRIP;
          g.save();
          g.scale(dpr, dpr);
          g.beginPath();
          if (flat) g.rect(0, slot, CANVAS_W, STRIP);
          else g.rect(slot, 0, STRIP, CANVAS_H);
          g.clip();
          // From the wall's place on the canvas to its slot in the atlas.
          g.translate(flat ? 0 : slot - (side === 'w' ? 0 : CANVAS_W - STRIP), flat ? slot - (side === 'n' ? 0 : CANVAS_H - STRIP) : 0);
          for (const s of SEATS) if (s.side === side) paintPerson(g, s.x, s.y, side, s.i, pose);
          g.restore();
        }
      }
    },
    draw(ctx, clock, cheer, flashes) {
      if (!rows || !cols) return;
      const pose = (cheer ? 2 : 0) + (Math.floor(clock * (cheer ? 7 : 1.6)) % 2);
      const s = scale;
      for (const [k, side] of SIDES.entries()) {
        const slot = (pose * 2 + (k >> 1)) * STRIP;
        if (side === 'n' || side === 's') ctx.drawImage(rows, 0, slot * s, CANVAS_W * s, STRIP * s, 0, side === 'n' ? 0 : CANVAS_H - STRIP, CANVAS_W, STRIP);
        else ctx.drawImage(cols, slot * s, 0, STRIP * s, CANVAS_H * s, side === 'w' ? 0 : CANVAS_W - STRIP, 0, STRIP, CANVAS_H);
      }
      // Flashbulbs in the stand: a few on an ordinary night, a storm of them for a winner.
      const n = !flashes ? 0 : cheer ? 7 : 2;
      for (let i = 0; i < n; i++) {
        const t = clock * (cheer ? 3.1 : 0.9) + i * 0.37;
        if (t % 1 > (cheer ? 0.3 : 0.12)) continue;
        const seat = SEATS[Math.floor(hash01(Math.floor(t) * 13 + i, 66) * SEATS.length)];
        drawLight(ctx, '#ffffff', seat.x, seat.y, 11, 11, 0.95);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(seat.x - 5, seat.y - 0.5, 10, 1);
        ctx.fillRect(seat.x - 0.5, seat.y - 5, 1, 10);
      }
    }
  };
}

// --- The set, live ------------------------------------------------------------------

/** The bulbs on the face of the walls, in order round the room, door gaps skipped. */
const BULBS: Pt[] = (() => {
  const out: Pt[] = [];
  const d = STAND + 4.5;
  const gap = DOOR_W / 2 + 8;
  for (let x = 36; x <= CANVAS_W - 36; x += 12) if (Math.abs(x - CX) > gap) out.push({ x, y: d });
  for (let y = 36; y <= CANVAS_H - 36; y += 12) if (Math.abs(y - CY) > gap) out.push({ x: CANVAS_W - d, y });
  for (let x = CANVAS_W - 36; x >= 36; x -= 12) if (Math.abs(x - CX) > gap) out.push({ x, y: CANVAS_H - d });
  for (let y = CANVAS_H - 36; y >= 36; y -= 12) if (Math.abs(y - CY) > gap) out.push({ x: d, y });
  return out;
})();

/** The ring of bulbs in the emblem's dark band. */
const EMBLEM_BULBS: Pt[] = Array.from({ length: 24 }, (_, i) => {
  // On the octagon rather than a circle, so they stay inside its band.
  const a = (i / 24) * Math.PI * 2;
  const near = Math.round(a / (Math.PI / 4)) * (Math.PI / 4);
  const r = (60.5 * Math.cos(Math.PI / 8)) / Math.cos(a - near);
  return { x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r };
});

/** The lights along both edges of each runway, from the door inward. */
const RUNWAY_LIGHTS: { x: number; y: number; k: number; side: Side }[] = SIDES.flatMap(side => {
  const c = doorCentre(side);
  const inward = inwardOf(side);
  const n = Math.floor((RUNWAY_LEN[side] - 14) / 13);
  return Array.from({ length: n * 2 }, (_, j) => {
    const k = j >> 1;
    const along = WALL / 2 + 7 + k * 13;
    const across = (j % 2 ? 1 : -1) * (RUNWAY_W / 2 - 3.5);
    return { x: c.x + inward.x * along - inward.y * across, y: c.y + inward.y * along + inward.x * across, k, side };
  });
});

/** Every third bulb is lit and the lit ones run round the room; the rest glow in the second colour. */
export function drawBulbs(ctx: CanvasRenderingContext2D, clock: number, theme: StudioTheme, fast: boolean): void {
  const step = Math.floor(clock * (fast ? 14 : 6)) % 3;
  ctx.fillStyle = theme.wallDark;
  for (const b of BULBS) ctx.fillRect(b.x - 2.5, b.y - 2.5, 5, 5);
  ctx.fillStyle = theme.bulbs[1];
  BULBS.forEach((b, i) => {
    if ((i + 3 - step) % 3) ctx.fillRect(b.x - 1.5, b.y - 1.5, 3, 3);
  });
  EMBLEM_BULBS.forEach((b, i) => {
    if ((i + step) % 3) ctx.fillRect(b.x - 1.5, b.y - 1.5, 3, 3);
  });
  // The glow is a flat halo, not a light pool: there are sixty of these a frame.
  ctx.fillStyle = theme.bulbs[0];
  ctx.globalAlpha = 0.45;
  for (let i = step; i < BULBS.length; i += 3) {
    ctx.fillRect(BULBS[i].x - 5, BULBS[i].y - 3, 10, 6);
    ctx.fillRect(BULBS[i].x - 3, BULBS[i].y - 5, 6, 10);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  for (let i = step; i < BULBS.length; i += 3) ctx.fillRect(BULBS[i].x - 2, BULBS[i].y - 2, 4, 4);
  EMBLEM_BULBS.forEach((b, i) => {
    if ((i + step) % 3 === 0) ctx.fillRect(b.x - 2, b.y - 2, 4, 4);
  });
}

/** The lights set in the runways, running inward while a door is still sending the crowd through. */
export function drawRunwayLights(ctx: CanvasRenderingContext2D, clock: number, live: boolean): void {
  const step = Math.floor(clock * 9) % 4;
  for (const lit of [false, true]) {
    ctx.fillStyle = lit ? (live ? '#ffffff' : '#fff3b0') : live ? '#ff3b4e' : 'rgba(255, 255, 255, 0.45)';
    for (const l of RUNWAY_LIGHTS) {
      if ((live && l.k % 4 === step) !== lit) continue;
      ctx.fillRect(l.x - 1.5, l.y - 1.5, 3, 3);
    }
  }
}

/** The disco tiles no runway or emblem covers, by index along the rows. */
const OPEN_TILES = Array.from({ length: TILE_COLS * TILE_ROWS }, (_, n) => n).filter(n => {
  const dx = Math.abs(ARENA.x + ((n % TILE_COLS) + 0.5) * TILE - CX);
  const dy = Math.abs(ARENA.y + (Math.floor(n / TILE_COLS) + 0.5) * TILE - CY);
  const across = RUNWAY_W / 2 + TILE / 2;
  if (dx < across && dy > ARENA.h / 2 - RUNWAY_LEN.n - TILE / 2) return false;
  if (dy < across && dx > ARENA.w / 2 - RUNWAY_LEN.w - TILE / 2) return false;
  return dx > 90 || dy > 90;
});

/** Tiles of the disco floor that light up, a new handful each beat. */
export function drawFloorLights(ctx: CanvasRenderingContext2D, clock: number, theme: StudioTheme): void {
  if (theme.pattern === 'disco') {
    for (let i = 0; i < 14; i++) {
      const t = clock * 0.9 + i / 14;
      const beat = Math.floor(t);
      const k = t - beat;
      const n = OPEN_TILES[Math.floor(hash01(beat * 14 + i, 71) * OPEN_TILES.length)];
      ctx.fillStyle = i % 3 ? '#ffffff' : '#fff0a0';
      ctx.globalAlpha = 0.6 * Math.sin(k * Math.PI);
      ctx.fillRect(ARENA.x + (n % TILE_COLS) * TILE + 2, ARENA.y + Math.floor(n / TILE_COLS) * TILE + 2, TILE - 4, TILE - 4);
    }
    ctx.globalAlpha = 1;
  } else if (theme.pattern === 'hex') {
    // A ring of light running out from the emblem.
    const k = (clock * 0.35) % 1;
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.6 * (1 - k);
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.rect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.arc(CX, CY, 70 + k * 290, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

/** The stage lamps: three discs of light sweeping the floor, and one held on the contestant. */
export function drawSpots(ctx: CanvasRenderingContext2D, clock: number, theme: StudioTheme, contestant: Pt | null): void {
  for (let i = 0; i < theme.spots.length; i++) {
    const a = clock * (0.32 + i * 0.07) + i * 2.1;
    const x = CX + Math.sin(a) * (ARENA.w / 2 - 66);
    const y = CY + Math.sin(a * 1.37 + i) * (ARENA.h / 2 - 48);
    drawLight(ctx, theme.spots[i], x, y, 62, 44, 0.34, 'hard');
  }
  if (contestant) drawLight(ctx, '#ffffff', contestant.x, contestant.y + 9, 36, 25, 0.62, 'hard');
}

const CAMERAS: readonly (readonly [number, number])[] = [
  [15, 15],
  [CANVAS_W - 15, 15],
  [CANVAS_W - 15, CANVAS_H - 15],
  [15, CANVAS_H - 15]
];

/** The four studio cameras, each turned to `at`; the red lamp shows which one is on air. */
export function drawCameras(ctx: CanvasRenderingContext2D, clock: number, at: Pt): void {
  const live = Math.floor(clock / 2.6) % 4;
  CAMERAS.forEach(([x, y], i) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(at.y - y, at.x - x));
    ctx.fillStyle = INK;
    ctx.fillRect(-10, -6, 17, 12);
    ctx.fillRect(6, -5, 8, 10);
    ctx.fillStyle = '#e8ecf6';
    ctx.fillRect(-9, -5, 15, 10);
    ctx.fillStyle = '#9aa4c0';
    ctx.fillRect(-9, 1, 15, 4);
    ctx.fillStyle = '#4b5578';
    ctx.fillRect(7, -4, 4, 8);
    ctx.fillStyle = '#7fe0ff';
    ctx.fillRect(11, -4, 2, 8);
    // The film magazine.
    ctx.fillStyle = INK;
    ctx.fillRect(-7, -4, 5, 8);
    ctx.fillStyle = i === live ? '#ff2438' : '#6a1a28';
    ctx.fillRect(0, -3, 4, 4);
    ctx.restore();
    if (i === live) drawLight(ctx, '#ff2438', x, y, 13, 13, 0.55);
  });
}

// --- Celebration ----------------------------------------------------------------------

/**
 * Confetti as a pure function of the seconds since it was thrown: it drops,
 * sways, and lies where it lands until the next door. `count` pieces.
 */
export function drawConfetti(ctx: CanvasRenderingContext2D, t: number, count: number): void {
  if (t < 0) return;
  for (let c = 0; c < PARTY.length; c++) {
    ctx.fillStyle = PARTY[c];
    for (let i = c; i < count; i += PARTY.length) {
      const delay = hash01(i, 81) * 0.9;
      if (t < delay) continue;
      const k = Math.min(1, (t - delay) / (1.1 + hash01(i, 82) * 1.2));
      const tx = ARENA.x + 8 + hash01(i, 83) * (ARENA.w - 16);
      const ty = ARENA.y + 8 + hash01(i, 84) * (ARENA.h - 16);
      const air = 1 - k;
      const x = tx + Math.sin(t * 5 + i) * 14 * air;
      const y = ty - air * (ty + 30);
      // Turning over in the air; flat once down.
      const turn = k < 1 ? Math.abs(Math.cos(t * 9 + i * 1.7)) : 0.4 + hash01(i, 85) * 0.6;
      const s = 2.4 + air * 1.6;
      if (i % 2) ctx.fillRect(x - s, y - s * turn, s * 2, s * 2 * turn);
      else ctx.fillRect(x - s * turn * 0.7, y - s, s * 1.4 * turn, s * 2);
    }
  }
}

type PopKind = 'hit' | 'kill' | 'prize' | 'blast';
const POP_SECONDS: Record<PopKind, number> = { hit: 0.12, kill: 0.22, prize: 0.6, blast: 0.45 };

export interface Pops {
  add(kind: PopKind, x: number, y: number, size?: number): void;
  update(dt: number): void;
  /** The big ones go under the figures, so a fireball never hides who is walking out of it. */
  draw(ctx: CanvasRenderingContext2D, layer: 'under' | 'over'): void;
  clear(): void;
}

/**
 * The drawn flashes the particle system has no shape for: a spark where a
 * round lands, the comic star of a kill, the ring of stars off a prize, a
 * fireball. Capped, so a grenade in a crowd cannot flood a frame.
 */
export function createPops(): Pops {
  let pops: { kind: PopKind; x: number; y: number; size: number; t: number; turn: number }[] = [];
  let n = 0;
  const star = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, points: number, outer: string, inner: string) => {
    ctx.fillStyle = outer;
    ctx.beginPath();
    starPath(ctx, x, y, r, r * 0.5, points, turn);
    ctx.fill();
    ctx.fillStyle = inner;
    ctx.beginPath();
    starPath(ctx, x, y, r * 0.66, r * 0.33, points, turn);
    ctx.fill();
  };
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
        if (p.kind === 'hit') {
          star(ctx, p.x, p.y, 10 * (1 - k * 0.6), p.turn, 4, '#ff7a1a', '#ffffff');
        } else if (p.kind === 'kill') {
          star(ctx, p.x, p.y, (10 + 9 * Math.sin(k * Math.PI)) * p.size, p.turn, 8, '#ff5a1f', '#fff2a0');
        } else if (p.kind === 'prize') {
          ctx.globalAlpha = 1 - k * k;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4 * (1 - k) + 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 10 + k * 34 * p.size, 0, Math.PI * 2);
          ctx.stroke();
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4 + p.turn;
            const d = (12 + Math.sqrt(k) * 38) * p.size;
            star(ctx, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 7 * (1 - k * 0.5), a + k * 3, 5, '#e08a00', '#ffe95c');
          }
          ctx.globalAlpha = 1;
        } else {
          const r = p.size * (0.35 + 0.65 * Math.sqrt(k));
          drawLight(ctx, '#ff6a1a', p.x, p.y, r * 1.25, r * 1.25, 0.9 * (1 - k));
          if (k < 0.55) {
            ctx.globalAlpha = 1 - k * 1.4;
            star(ctx, p.x, p.y, r * 0.95, p.turn, 11, '#ff7a1a', '#ffe95c');
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
          // Puffs of smoke left behind the flash.
          ctx.globalAlpha = 0.4 * (1 - k);
          ctx.fillStyle = '#6a5f80';
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3 + p.turn;
            ctx.beginPath();
            ctx.arc(p.x + Math.cos(a) * r * 0.75, p.y + Math.sin(a) * r * 0.75 - k * 8, 5 + k * 9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
    },
    clear() {
      pops = [];
    }
  };
}

/** A twinkle: a four-point star that opens and shuts. */
export function drawTwinkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  if (r <= 0) return;
  ctx.beginPath();
  starPath(ctx, x, y, r, r * 0.24, 4);
  ctx.fill();
}
