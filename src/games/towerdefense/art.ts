/**
 * Line Hold's battlefield, drawn: the night field, the road, the arch and the
 * keep, the arcane towers and the horde.
 *
 * Its look is the owner's choice and has rules of its own. The field is night
 * and stays night. Everything is built from flat planes in three tones, lit
 * from the upper left, and nothing here is textured: a wall is lighter where a
 * stone is lighter, never because of noise. What stands up throws one long
 * shadow along the ground, down the grid's x axis, and all of them are laid
 * before anything tall is drawn. Variety comes from `hash01`, and motion from
 * the clock the caller passes in, which stands still for reduced motion.
 */
import { hash01 as hash, isoProject, shadeColor, type IsoView } from '../engine';
import { keep } from '../engine/relief';
import type { TdMap } from './path';
import type { EnemyKind } from './enemies';
import type { TowerKind } from './towers';

type Ctx = CanvasRenderingContext2D;
type Pt = { x: number; y: number };
const TAU = Math.PI * 2;

export const TOWER_COLORS: Record<TowerKind, string> = { bolt: '#f59e0b', blast: '#f43f5e', frost: '#38bdf8' };

/** Each order of tower quarries its own: neighbours in one grey stone ran together into a single block. */
const TOWER_STONE: Record<TowerKind, string> = { bolt: '#85765f', frost: '#687c8c', blast: '#7c6664' };
const KEEP_STONE = '#76808f';
const NIGHT = '#0a0f1c';
const SHADOW = 'rgba(5, 12, 22, 0.36)';

/* ------------------------------------------------------------------ */
/* brushes                                                             */

function shape(c: Ctx, fill: string, ...pts: number[]): void {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
}

function oval(c: Ctx, fill: string, x: number, y: number, rx: number, ry: number, tilt = 0): void {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, tilt, 0, TAU);
  c.fill();
}

/** A soft light, baked once per colour: a blur on every tower every frame is what these used to cost. */
export function glow(c: Ctx, rgb: string, x: number, y: number, rx: number, ry: number, alpha: number): void {
  if (alpha <= 0) return;
  const image = keep(`td-glow-${rgb}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d');
    if (g) {
      const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      fade.addColorStop(0, `rgba(${rgb}, 1)`);
      fade.addColorStop(0.3, `rgba(${rgb}, 0.46)`);
      fade.addColorStop(0.65, `rgba(${rgb}, 0.1)`);
      fade.addColorStop(1, `rgba(${rgb}, 0)`);
      g.fillStyle = fade;
      g.fillRect(0, 0, 64, 64);
    }
    return canvas;
  });
  const was = c.globalAlpha;
  c.globalAlpha = was * Math.min(1, alpha);
  c.drawImage(image, x - rx, y - ry, rx * 2, ry * 2);
  c.globalAlpha = was;
}

/**
 * A block centred on a point of the grid, `hx` by `hy` tiles each way, standing
 * at height `z`. The engine's `drawBlock` rules a line round every edge, which
 * at the size of a merlon is most of the merlon, so these are bare planes with
 * one bright line where the top meets the walls.
 */
function slab(c: Ctx, v: IsoView, gx: number, gy: number, hx: number, hy: number, z: number, h: number, colour: string): void {
  const n = isoProject(v, gx - hx, gy - hy);
  const e = isoProject(v, gx + hx, gy - hy);
  const s = isoProject(v, gx + hx, gy + hy);
  const w = isoProject(v, gx - hx, gy + hy);
  const top = z + h;
  shape(c, shadeColor(colour, 0.74), w.x, w.y - top, s.x, s.y - top, s.x, s.y - z, w.x, w.y - z);
  shape(c, shadeColor(colour, 0.52), s.x, s.y - top, e.x, e.y - top, e.x, e.y - z, s.x, s.y - z);
  shape(c, shadeColor(colour, 1.08), n.x, n.y - top, e.x, e.y - top, s.x, s.y - top, w.x, w.y - top);
  c.strokeStyle = shadeColor(colour, 1.34);
  c.lineWidth = 0.55;
  c.beginPath();
  c.moveTo(w.x, w.y - top + 0.2);
  c.lineTo(s.x, s.y - top + 0.2);
  c.lineTo(e.x, e.y - top + 0.2);
  c.stroke();
}

const cube = (c: Ctx, v: IsoView, gx: number, gy: number, half: number, z: number, h: number, colour: string) => slab(c, v, gx, gy, half, half, z, h, colour);

/**
 * Draws on a wall. Inside, u runs along the wall's foot from its left end, 0 to
 * `wide` in units of a tile's own pixels, and y goes up it as -y, so what is
 * drawn square lies on the wall's plane.
 */
function onWall(c: Ctx, v: IsoView, side: 'left' | 'right', gx: number, gy: number, half: number, z: number, draw: (wide: number) => void): void {
  const from = side === 'left' ? isoProject(v, gx - half, gy + half) : isoProject(v, gx + half, gy + half);
  c.save();
  c.transform(1, side === 'left' ? v.halfH / v.halfW : -v.halfH / v.halfW, 0, 1, from.x, from.y - z);
  draw(half * 2 * v.halfW);
  c.restore();
}

/** Bricks on a wall: thin joints, and a stone here and there a shade off the others. */
function bricks(c: Ctx, wide: number, tall: number, course: number, long: number, seed: number): void {
  for (let row = 0; row * course < tall - 0.5; row++) {
    const y0 = -row * course;
    const y1 = -Math.min(tall, (row + 1) * course);
    for (let n = 0, x = row % 2 ? -long / 2 : 0; x < wide; n++, x += long) {
      const a = Math.max(0, x);
      const b = Math.min(wide, x + long);
      const roll = hash(seed + row * 13 + n, 71);
      if (b - a < 0.4) continue;
      if (roll < 0.42) {
        c.fillStyle = roll < 0.2 ? 'rgba(255, 255, 255, 0.09)' : 'rgba(0, 0, 0, 0.13)';
        c.fillRect(a, y1, b - a, y0 - y1);
      }
      if (a > 0) {
        c.fillStyle = 'rgba(8, 10, 18, 0.34)';
        c.fillRect(a - 0.25, y1, 0.5, y0 - y1);
      }
    }
    if (row > 0) {
      c.fillStyle = 'rgba(8, 10, 18, 0.34)';
      c.fillRect(0, y0 - 0.25, wide, 0.5);
    }
  }
}

/** Merlons round the top of a square of wall, the far two sides first. */
function merlons(c: Ctx, v: IsoView, gx: number, gy: number, half: number, z: number, h: number, each: number, colour: string, far: boolean): void {
  const size = half / (each * 2 - 1);
  for (let i = 0; i < each; i++) {
    const along = -half + size + i * size * 4;
    const rim = half - size;
    if (far) {
      cube(c, v, gx - rim, gy + along, size, z, h, colour);
      if (i > 0) cube(c, v, gx + along, gy - rim, size, z, h, colour);
    } else {
      cube(c, v, gx + along, gy + rim, size, z, h, colour);
      if (i < each - 1) cube(c, v, gx + rim, gy + along, size, z, h, colour);
    }
  }
}

/** The shadow of something square and `tall` pixels high, lying down the x axis. */
export function castShadow(c: Ctx, v: IsoView, gx: number, gy: number, half: number, tall: number): void {
  const long = tall / 26;
  const p = (x: number, y: number) => isoProject(v, x, y);
  const pts = [p(gx - half, gy - half), p(gx + half + long, gy - half * 0.8), p(gx + half + long, gy + half * 0.8), p(gx - half, gy + half)];
  shape(c, SHADOW, ...pts.flatMap(q => [q.x, q.y]));
}

/* ------------------------------------------------------------------ */
/* the field                                                           */

function paintSky(c: Ctx, w: number, h: number): void {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0a1020');
  sky.addColorStop(0.5, '#15233e');
  sky.addColorStop(1, '#22365a');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) {
    const x = hash(i, 11) * w;
    const y = hash(i, 12) ** 1.4 * h;
    const size = 0.35 + hash(i, 14) ** 4 * 0.9;
    c.globalAlpha = (0.25 + hash(i, 13) * 0.6) * (1 - (y / h) * 0.6);
    oval(c, i % 7 === 0 ? '#fde9c4' : '#dbeafe', x, y, size, size);
  }
  c.globalAlpha = 1;
  // The moon every shadow on the field answers to.
  const mx = 84;
  const my = 52;
  glow(c, '148, 178, 230', mx, my, 70, 70, 0.34);
  oval(c, '#e8edf6', mx, my, 17, 17);
  for (const [dx, dy, r] of [[-5, -4, 4.2], [5, 3, 3.2], [-3, 8, 2.4], [7, -7, 1.8], [-10, 3, 1.7]]) oval(c, '#cdd6e6', mx + dx, my + dy, r, r);
}

/** The cut edge of the field: turf hanging over soil, clay and the stones in them. */
function paintSlab(c: Ctx, v: IsoView, cols: number, rows: number): void {
  const w = isoProject(v, 0, rows);
  const s = isoProject(v, cols, rows);
  const e = isoProject(v, cols, 0);
  for (const [a, b, dim, salt] of [[w, s, 1, 0], [s, e, 0.66, 500]] as const) {
    const at = (t: number, dy: number): [number, number] => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + dy];
    const band = (y0: number, y1: number, colour: string) => shape(c, shadeColor(colour, dim), ...at(0, y0), ...at(1, y0), ...at(1, y1), ...at(0, y1));
    band(0, 16, '#4a3726');
    band(6.5, 16, '#3c2d21');
    band(11.5, 16, '#2e2420');
    const steps = Math.round((b.x - a.x) / 9);
    for (let i = 0; i < steps; i++) {
      const roll = hash(i + salt, 61);
      const t = (i + hash(i + salt, 62)) / steps;
      if (roll < 0.3) {
        const y = 6 + hash(i + salt, 63) * 7;
        const r = 1.4 + hash(i + salt, 64) * 1.6;
        const [x, py] = at(t, y);
        oval(c, shadeColor('#6b6157', dim), x, py, r * 1.3, r);
        oval(c, shadeColor('#8d8275', dim), x - r * 0.25, py - r * 0.3, r * 0.8, r * 0.5);
      }
    }
    // Turf over the lip, in scallops of uneven depth.
    c.fillStyle = shadeColor('#2f5a3c', dim);
    c.beginPath();
    c.moveTo(...at(0, -0.5));
    const tufts = Math.round((b.x - a.x) / 6);
    for (let i = 0; i < tufts; i++) {
      c.lineTo(...at((i + 0.5) / tufts, 2.2 + hash(i + salt, 65) * 3.2));
      c.lineTo(...at((i + 1) / tufts, 1.4));
    }
    c.lineTo(...at(1, -0.5));
    c.closePath();
    c.fill();
  }
}

function tuft(c: Ctx, x: number, y: number, size: number, lean: number, colour: string): void {
  c.fillStyle = colour;
  for (const [dx, tip, h] of [[-1.5, -2.6, 0.72], [1.5, 2.8, 0.8], [0, 0.3, 1.15]]) {
    c.beginPath();
    c.moveTo(x + (dx - 0.65) * size, y);
    c.quadraticCurveTo(x + dx * size, y - 2.4 * h * size, x + (tip + lean) * size, y - 4.6 * h * size);
    c.quadraticCurveTo(x + (dx + 0.7) * size, y - 2 * h * size, x + (dx + 0.65) * size, y);
    c.fill();
  }
}

/** Draws in the grid's own units, so a round thing lies flat on the field. */
function onGround(c: Ctx, v: IsoView, draw: () => void): void {
  c.save();
  c.transform(v.halfW, v.halfH, -v.halfW, v.halfH, v.originX, v.originY);
  draw();
  c.restore();
}

function paintGrass(c: Ctx, v: IsoView, map: TdMap, cols: number, rows: number): void {
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && (map.buildable[y * cols + x] || map.path[y * cols + x]);
  onGround(c, v, () => {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const tone = 0.95 + hash(i, 2) * 0.1;
        const base = (x + y) % 2 === 0 ? '#335c3d' : '#386443';
        c.fillStyle = shadeColor(base, tone * (open(x, y) ? 1 : 0.74));
        c.fillRect(x, y, 1.02, 1.02);
      }
    }
    // The shelf that can be built on stands a hand above the rough: a lit lip, and shade under it.
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!open(x, y)) continue;
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          if (open(x + dx, y + dy) || x + dx < 0 || y + dy < 0 || x + dx >= cols || y + dy >= rows) continue;
          const lit = dx + dy < 0;
          c.fillStyle = lit ? 'rgba(4, 14, 12, 0.22)' : 'rgba(4, 14, 12, 0.38)';
          if (dx) c.fillRect(dx > 0 ? x + 1 : x - 0.09, y - (0), dx > 0 ? 0.16 : 0.09, 1);
          else c.fillRect(x, dy > 0 ? y + 1 : y - 0.09, 1, dy > 0 ? 0.16 : 0.09);
          c.fillStyle = 'rgba(150, 205, 140, 0.3)';
          if (dx) c.fillRect(dx > 0 ? x + 0.95 : x, y, 0.05, 1);
          else c.fillRect(x, dy > 0 ? y + 0.95 : y, 1, 0.05);
        }
      }
    }
  });
}

/** Stone kerbs and worn earth, following the route round its corners. */
function paintRoad(c: Ctx, v: IsoView, map: TdMap, cols: number): void {
  const pts = map.route.map(t => ({ x: (t % cols) + 0.5, y: Math.floor(t / cols) + 0.5 }));
  onGround(c, v, () => {
    c.lineJoin = 'round';
    c.lineCap = 'square';
    const line = (width: number, colour: string, dx = 0, dy = 0) => {
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.beginPath();
      pts.forEach(p => c.lineTo(p.x + dx, p.y + dy));
      c.stroke();
    };
    line(1.02, 'rgba(6, 16, 14, 0.42)', 0.04, 0.04);
    line(0.94, '#4b3a28');
    line(0.8, '#8b6c4a');
    line(0.66, '#96764f');
    // Two ruts worn by everything that has come this way.
    c.lineCap = 'butt';
    line(0.4, '#7f6243');
    line(0.2, '#8f7049');

    const stone = (x: number, y: number, along: number, across: number, tone: number, turn: number, colour: string) => {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      const block = (dx: number, dy: number, grow: number, fill: string) => {
        c.fillStyle = fill;
        c.beginPath();
        c.roundRect(-along / 2 - grow + dx, -across / 2 - grow + dy, along + grow * 2, across + grow * 2, 0.045);
        c.fill();
      };
      block(0.015, 0.015, 0.02, 'rgba(30, 20, 12, 0.6)');
      block(0, 0, 0, shadeColor(colour, tone * 0.82));
      block(-0.012, -0.012, -0.018, shadeColor(colour, tone * 1.12));
      c.restore();
    };
    const onRoad = (x: number, y: number) => map.path[Math.floor(y) * cols + Math.floor(x)];
    // Kerbs: set along every edge the road shares with the grass.
    map.route.forEach((t, r) => {
      const tx = t % cols;
      const ty = Math.floor(t / cols);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || onRoad(nx + 0.5, ny + 0.5) || ((r === 0 || r === map.route.length - 1) && dx !== 0 && dy === 0)) continue;
        for (let k = 0; k < 3; k++) {
          const along = (k + 0.5) / 3 - 0.5 + (hash(t * 3 + k, 81) - 0.5) * 0.05;
          const rim = 0.43;
          const x = tx + 0.5 + dx * rim + (dx ? 0 : along);
          const y = ty + 0.5 + dy * rim + (dy ? 0 : along);
          stone(x, y, 0.25 + hash(t * 3 + k, 82) * 0.05, 0.1, 0.86 + hash(t * 3 + k, 83) * 0.3, dx ? Math.PI / 2 : 0, '#8e8a84');
        }
      }
      // Flat cobbles still showing through the dirt.
      for (let k = 0; k < 6; k++) {
        if (hash(t * 7 + k, 84) < 0.3) continue;
        const x = tx + 0.2 + ((k % 3) + 0.5) * 0.2 + (hash(t * 7 + k, 85) - 0.5) * 0.1;
        const y = ty + 0.27 + Math.floor(k / 3) * 0.42 + (hash(t * 7 + k, 86) - 0.5) * 0.2;
        const size = 0.1 + hash(t * 7 + k, 87) * 0.07;
        stone(x, y, size * 1.25, size, 0.9 + hash(t * 7 + k, 88) * 0.24, hash(t * 7 + k, 89) * 1.2, '#93795a');
      }
    });
  });
}

function paintFlora(c: Ctx, v: IsoView, map: TdMap, cols: number, rows: number): void {
  for (let i = 0; i < cols * rows; i++) {
    if (map.path[i]) continue;
    const x = i % cols;
    const y = Math.floor(i / cols);
    const spot = (salt: number) => isoProject(v, x + 0.15 + hash(i, salt) * 0.7, y + 0.15 + hash(i, salt + 1) * 0.7);
    const dim = map.buildable[i] ? 1 : 0.72;
    const many = Math.floor(hash(i, 7) * (map.buildable[i] ? 3 : 4));
    for (let k = 0; k < many; k++) {
      const p = spot(200 + k * 2);
      const size = 0.55 + hash(i * 5 + k, 8) * 0.45;
      tuft(c, p.x + 0.6, p.y + 0.4, size, 0, shadeColor('#23452e', dim));
      tuft(c, p.x, p.y, size, (hash(i * 5 + k, 9) - 0.5) * 1.4, shadeColor(hash(i + k, 6) < 0.5 ? '#5d9560' : '#4f8557', dim));
    }
    if (map.buildable[i] && hash(i, 10) < 0.16) {
      // A few wildflowers together, never one alone.
      const petal = ['#f6df8e', '#f3b2bd', '#d9e4f7'][Math.floor(hash(i, 17) * 3)];
      const p = spot(15);
      for (let k = 0; k < 4; k++) {
        const fx = p.x + (hash(i * 4 + k, 18) - 0.5) * 13;
        const fy = p.y + (hash(i * 4 + k, 19) - 0.5) * 6;
        c.fillStyle = '#23452e';
        c.fillRect(fx - 0.25, fy, 0.5, 2.2);
        for (const [dx, dy] of [[-0.8, 0], [0.8, 0], [0, -0.65], [0, 0.65]]) oval(c, petal, fx + dx, fy + dy, 0.75, 0.6);
        oval(c, '#d08a2a', fx, fy, 0.45, 0.4);
      }
    }
  }
}

export interface Scenery {
  kind: 'pine' | 'rock' | 'bush';
  /** Deterministic 0-1 variation roll. */
  v: number;
}

/** Everything flat, painted once, with the shadows of whatever never moves. */
export function paintField(c: Ctx, v: IsoView, map: TdMap, cols: number, rows: number, w: number, h: number, scenery: ReadonlyMap<number, Scenery>): void {
  paintSky(c, w, h);
  paintSlab(c, v, cols, rows);
  c.save();
  c.beginPath();
  for (const [x, y] of [[0, 0], [cols, 0], [cols, rows], [0, rows]]) {
    const p = isoProject(v, x, y);
    c.lineTo(p.x, p.y);
  }
  c.closePath();
  c.clip();
  paintGrass(c, v, map, cols, rows);
  paintRoad(c, v, map, cols);
  paintFlora(c, v, map, cols, rows);
  for (const [i, deco] of scenery) {
    const x = (i % cols) + 0.5;
    const y = Math.floor(i / cols) + 0.5;
    const tall = deco.kind === 'pine' ? pineHeight(deco.v) : deco.kind === 'bush' ? 7 : 6;
    const wide = deco.kind === 'pine' ? 0.26 : 0.22;
    onGround(c, v, () => {
      c.fillStyle = SHADOW;
      c.beginPath();
      if (deco.kind === 'pine') {
        c.moveTo(x - wide * 0.6, y - wide);
        c.lineTo(x + tall / 17, y);
        c.lineTo(x - wide * 0.6, y + wide);
        c.arc(x - wide * 0.3, y, wide, Math.PI / 2, Math.PI * 1.5);
      } else c.ellipse(x + tall / 40, y, wide + tall / 45, wide, 0, 0, TAU);
      c.fill();
    });
  }
  castShadow(c, v, (map.goal % cols) + 0.5, Math.floor(map.goal / cols) + 0.5, 0.44, 24);
  const gate = { x: (map.spawn % cols) + 0.5, y: Math.floor(map.spawn / cols) + 0.5 };
  for (const side of [-0.42, 0.42]) castShadow(c, v, gate.x, gate.y + side, 0.13, 26);
  c.restore();
}

/* ------------------------------------------------------------------ */
/* what grows                                                          */

const pineHeight = (v: number) => 25 + v * 13;

export function drawScenery(c: Ctx, v: IsoView, deco: Scenery, x: number, y: number): void {
  const p = isoProject(v, x + 0.5, y + 0.5);
  if (deco.kind === 'pine') {
    const h = pineHeight(deco.v);
    const wide = 9 + deco.v * 2.6;
    c.fillStyle = '#4a3622';
    c.fillRect(p.x - 1.5, p.y - 5, 1.6, 5.5);
    c.fillStyle = '#2c2017';
    c.fillRect(p.x + 0.1, p.y - 5, 1.6, 5.5);
    const green = shadeColor('#2a6340', 0.9 + deco.v * 0.25);
    const tiers = 4;
    for (let t = 0; t < tiers; t++) {
      const foot = p.y - 3 - (h * 0.68 * t) / tiers;
      const tip = foot - h * 0.42;
      const r = wide * (1 - t * 0.2);
      const sag = r * 0.26;
      // A skirt of boughs: the moon's side, the far side, and the points between.
      shape(c, shadeColor(green, 0.58), p.x, tip, p.x + r, foot - sag * 0.4, p.x + r * 0.62, foot + sag * 0.35, p.x + r * 0.3, foot, p.x, foot + sag, p.x - r * 0.1, foot);
      shape(c, green, p.x, tip, p.x + r * 0.12, foot + sag * 0.6, p.x - r * 0.3, foot, p.x - r * 0.62, foot + sag * 0.35, p.x - r, foot - sag * 0.4);
      shape(c, shadeColor(green, 1.42), p.x - 0.3, tip + 0.6, p.x - r * 0.36, foot - sag * 0.7, p.x - r * 0.94, foot - sag * 0.6);
    }
    return;
  }
  if (deco.kind === 'bush') {
    const green = shadeColor('#33704a', 0.88 + deco.v * 0.3);
    const lobes = [[-4.6, -2.6, 3.9], [4.4, -2.4, 3.6], [0.3, -4.7, 4.7]];
    for (const [dx, dy, r] of lobes) oval(c, shadeColor(green, 0.6), p.x + dx + 0.5, p.y + dy + 0.5, r, r * 0.86);
    for (const [dx, dy, r] of lobes) oval(c, green, p.x + dx - 0.3, p.y + dy - 0.3, r * 0.84, r * 0.7);
    for (const [dx, dy, r] of lobes) oval(c, shadeColor(green, 1.38), p.x + dx - r * 0.3, p.y + dy - r * 0.38, r * 0.42, r * 0.28);
    if (deco.v < 0.5) {
      for (const [dx, dy] of [[-5, -2.2], [-1.4, -3.4], [2.4, -5], [5, -1.8], [1, -1.4]]) {
        oval(c, '#a8283c', p.x + dx, p.y + dy, 1, 1);
        oval(c, '#ff8f94', p.x + dx - 0.3, p.y + dy - 0.3, 0.4, 0.4);
      }
    }
    return;
  }
  // A boulder: its top, its lit face and the face away from the moon.
  const s = 0.95 + deco.v * 0.5;
  const at = (...pts: number[]) => pts.map((n, i) => (i % 2 ? p.y + n * s : p.x + n * s));
  shape(c, '#3d4759', ...at(-6, 0, -5.4, -4.4, -1.6, -7, 3.4, -6.2, 6.2, -2.6, 5.4, 0.8, 0.6, 2));
  shape(c, '#667388', ...at(-6, 0, -5.4, -4.4, -0.8, -3.2, 0.6, 2));
  shape(c, '#93a0b4', ...at(-5.4, -4.4, -1.6, -7, 3.4, -6.2, -0.8, -3.2));
  shape(c, '#4f5b70', ...at(3.4, -6.2, -0.8, -3.2, 0.6, 2, 3, -1.8));
  if (deco.v > 0.5) shape(c, '#4f8557', ...at(-4.6, -4.7, -1.8, -6.6, 1.4, -6.2, -1, -4.2));
}

/* ------------------------------------------------------------------ */
/* the two ends of the road                                            */

/** The arch the horde marches out of: two rune-cut pillars and a lintel, square across the road. */
export function drawSpawnArch(c: Ctx, v: IsoView, x: number, y: number, clock: number): void {
  const gx = x + 0.5;
  const gy = y + 0.5;
  const pulse = 0.5 + 0.5 * Math.sin(clock * 3);
  const h = 27;
  const reach = 0.46;
  const pillar = (side: number, seed: number) => {
    cube(c, v, gx, gy + side, 0.17, 0, 3, '#5d6678');
    cube(c, v, gx, gy + side, 0.13, 3, h - 3, '#7d879a');
    onWall(c, v, 'left', gx, gy + side, 0.13, 3, w => bricks(c, w, h - 3, 6, w * 1.4, seed));
    onWall(c, v, 'right', gx, gy + side, 0.13, 3, w => {
      bricks(c, w, h - 3, 6, w * 1.4, seed + 40);
      c.strokeStyle = `rgba(206, 184, 255, ${0.55 + pulse * 0.45})`;
      c.lineWidth = 0.8;
      c.beginPath();
      // A staff with two arms raised, over a lozenge.
      c.moveTo(w * 0.5, -10.5);
      c.lineTo(w * 0.5, -18.5);
      c.moveTo(w * 0.22, -18);
      c.lineTo(w * 0.5, -14.8);
      c.lineTo(w * 0.78, -18);
      c.moveTo(w * 0.5, -9);
      c.lineTo(w * 0.72, -7);
      c.lineTo(w * 0.5, -5);
      c.lineTo(w * 0.28, -7);
      c.closePath();
      c.stroke();
    });
  };
  pillar(-reach, 11);
  // The way through hangs between them, on the plane of the arch.
  const wide = (reach * 2 - 0.26) * v.halfW;
  const foot = isoProject(v, gx, gy + reach - 0.13);
  const mid = isoProject(v, gx, gy);
  c.save();
  c.transform(1, -v.halfH / v.halfW, 0, 1, foot.x, foot.y);
  c.beginPath();
  c.rect(0, -h, wide, h);
  c.clip();
  c.fillStyle = '#1d0b45';
  c.fillRect(0, -h, wide, h);
  c.translate(wide / 2, -h / 2);
  c.scale(wide / h, 1);
  for (const [r, colour] of [[15, '#34127a'], [11.5, '#5326b4'], [7.4, '#7c4be0'], [3.6, '#c3a4ff']] as const) oval(c, colour, 0, 0, r + pulse * 0.7, r + pulse * 0.7);
  // Three arms turning in to the light.
  c.strokeStyle = '#ddc9ff';
  c.lineWidth = 1.5;
  c.lineCap = 'round';
  for (let arm = 0; arm < 3; arm++) {
    c.beginPath();
    for (let k = 0; k <= 12; k++) {
      const a = arm * (TAU / 3) + k * 0.26 - clock * 1.7;
      const r = 13 - k * 0.9;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.stroke();
  }
  oval(c, '#ffffff', 0, 0, 2, 2);
  c.restore();
  pillar(reach, 12);
  // One long lintel over a course of capitals, with the keystone proud of it.
  slab(c, v, gx, gy, 0.16, reach + 0.17, h, 1.8, '#6d7689');
  slab(c, v, gx, gy, 0.19, reach + 0.22, h + 1.8, 5, '#8a94a8');
  slab(c, v, gx + 0.03, gy, 0.2, 0.13, h, 8.4, '#a2acc0');
  onWall(c, v, 'right', gx + 0.03, gy, 0.2, h, () => {
    // Its eye, awake as long as the way is open.
    const ex = 0.07 * v.halfW + 2.6;
    oval(c, '#2a1458', ex, -4.4, 1.9, 1.9);
    oval(c, `rgba(222, 202, 255, ${0.6 + pulse * 0.4})`, ex, -4.4, 1.1, 1.1);
  });
  glow(c, '150, 100, 255', mid.x + 10, mid.y + 4, 34, 15, 0.3 + pulse * 0.18);
}

/** The keep the line defends. `flash` runs from 1 to 0 as a marcher gets in. */
export function drawKeep(c: Ctx, v: IsoView, x: number, y: number, clock: number, flash: number): void {
  const gx = x + 0.5;
  const gy = y + 0.5;
  const wall = flash > 0 && Math.sin(flash * 40) > -0.3 ? '#c23a42' : KEEP_STONE;
  const cap = shadeColor(wall, 1.12);
  const arm = 0.38;
  const turret = (dx: number, dy: number, seed: number) => {
    cube(c, v, gx + dx, gy + dy, 0.14, 0, 19, wall);
    onWall(c, v, 'left', gx + dx, gy + dy, 0.14, 0, w => bricks(c, w, 19, 3.8, 4, seed));
    onWall(c, v, 'right', gx + dx, gy + dy, 0.14, 0, w => bricks(c, w, 19, 3.8, 4, seed + 9));
    cube(c, v, gx + dx, gy + dy, 0.17, 19, 2, cap);
    merlons(c, v, gx + dx, gy + dy, 0.17, 21, 2.4, 2, cap, true);
    merlons(c, v, gx + dx, gy + dy, 0.17, 21, 2.4, 2, cap, false);
  };
  turret(-arm, -arm, 1);
  turret(arm, -arm, 2);
  turret(-arm, arm, 3);
  cube(c, v, gx, gy, 0.4, 0, 13, wall);
  onWall(c, v, 'left', gx, gy, 0.4, 0, w => {
    bricks(c, w, 13, 3.25, 5, 21);
    // The gate the road ends at, its portcullis half up and a lamp burning inside.
    const mid = w * 0.5;
    c.fillStyle = shadeColor(wall, 0.5);
    c.beginPath();
    c.arc(mid, -5.6, 4.2, Math.PI, 0);
    c.lineTo(mid + 4.2, 0);
    c.lineTo(mid - 4.2, 0);
    c.fill();
    c.fillStyle = '#f0a848';
    c.beginPath();
    c.arc(mid, -5.4, 3.2, Math.PI, 0);
    c.lineTo(mid + 3.2, 0);
    c.lineTo(mid - 3.2, 0);
    c.fill();
    c.fillStyle = '#2a1c14';
    for (let k = -1; k <= 1; k++) c.fillRect(mid + k * 1.9 - 0.35, -8.5, 0.7, 4.7);
    c.fillRect(mid - 3, -6.6, 6, 0.6);
  });
  onWall(c, v, 'right', gx, gy, 0.4, 0, w => {
    bricks(c, w, 13, 3.25, 5, 22);
    for (const t of [0.38, 0.62]) {
      c.fillStyle = '#10141f';
      c.fillRect(w * t - 0.7, -9.6, 1.4, 4.4);
    }
  });
  merlons(c, v, gx, gy, 0.4, 13, 2.6, 3, cap, true);
  // The great tower inside the walls.
  cube(c, v, gx, gy, 0.21, 13, 17, wall);
  for (const side of ['left', 'right'] as const) {
    onWall(c, v, side, gx, gy, 0.21, 13, w => {
      bricks(c, w, 17, 3.6, 4.4, side === 'left' ? 31 : 32);
      c.fillStyle = '#ffd98a';
      c.beginPath();
      c.arc(w / 2, -11, 1.1, Math.PI, 0);
      c.lineTo(w / 2 + 1.1, -8);
      c.lineTo(w / 2 - 1.1, -8);
      c.fill();
    });
  }
  cube(c, v, gx, gy, 0.25, 30, 2.2, cap);
  merlons(c, v, gx, gy, 0.25, 32.2, 2.8, 3, cap, true);
  const top = isoProject(v, gx, gy);
  const py = top.y - 32;
  c.fillStyle = '#d5dcea';
  c.fillRect(top.x - 0.6, py - 17, 1.2, 17);
  oval(c, '#ffe39a', top.x, py - 17.4, 1.2, 1.2);
  // The pennant: a ripple running out along it, light on the crests.
  const n = 9;
  const edge = (k: number, low: boolean) => {
    const u = k / n;
    const wave = Math.sin(clock * 5 - u * 5) * 1.5 * u;
    return [top.x + 0.6 + u * 15, py - 16.4 + wave + (low ? 6.8 - u * 3.4 : u * 3.4)] as const;
  };
  for (let k = 0; k < n; k++) {
    const slope = Math.cos(clock * 5 - (k / n) * 5);
    shape(c, slope > 0.35 ? '#6ee79a' : slope < -0.35 ? '#23a355' : '#41cf78', ...edge(k, false), edge(k + 1, false)[0] + 0.3, edge(k + 1, false)[1], edge(k + 1, true)[0] + 0.3, edge(k + 1, true)[1], ...edge(k, true));
  }
  merlons(c, v, gx, gy, 0.25, 32.2, 2.8, 3, cap, false);
  merlons(c, v, gx, gy, 0.4, 13, 2.6, 3, cap, false);
  turret(arm, arm, 4);
}

/* ------------------------------------------------------------------ */
/* the towers                                                          */

export const blockHeight = (level: number): number => 10 + level * 6;

/** How far above its tile's middle a tower fires from. */
export function muzzleLift(kind: TowerKind, level: number): number {
  const body = blockHeight(level);
  return kind === 'bolt' ? body + 20 + level * 2 : kind === 'blast' ? body + 13 : body + 15;
}

export interface TowerLook {
  kind: TowerKind;
  level: number;
  tile: number;
  charging: boolean;
  /** 1 the instant it fires, gone with the shot. */
  recoil: number;
  /** The way its last target lay on the grid, in radians. */
  aim: number;
}

/** The light a tower's magic puts on the grass, under everything that stands. */
export function drawTowerGround(c: Ctx, v: IsoView, look: TowerLook, x: number, y: number): void {
  castShadow(c, v, x + 0.5, y + 0.5, 0.36, blockHeight(look.level) + 6);
  const p = isoProject(v, x + 0.5, y + 0.5);
  const rgb = look.kind === 'bolt' ? '255, 196, 92' : look.kind === 'blast' ? '255, 104, 112' : '120, 206, 255';
  glow(c, rgb, p.x, p.y + 2, 32 + look.level * 4, 16 + look.level * 2, 0.16 + look.level * 0.03 + look.recoil * 0.3);
}

export function drawTower(c: Ctx, v: IsoView, look: TowerLook, x: number, y: number, clock: number): void {
  const { kind, level, tile, charging, recoil } = look;
  const accent = TOWER_COLORS[kind];
  const gx = x + 0.5;
  const gy = y + 0.5;
  const p = isoProject(v, gx, gy);
  const body = blockHeight(level);
  const half = 0.31;
  const stone = TOWER_STONE[kind];
  const pulse = 0.5 + 0.5 * Math.sin(clock * 4 + tile);

  // Two steps of plinth, the body, and a cornice that stands proud of it.
  cube(c, v, gx, gy, 0.42, 0, 2.4, '#5b564f');
  cube(c, v, gx, gy, 0.37, 2.4, 1.8, '#6a645c');
  cube(c, v, gx, gy, half, 4.2, body, stone);
  for (const side of ['left', 'right'] as const) {
    onWall(c, v, side, gx, gy, half, 4.2, w => {
      bricks(c, w, body, 4, 5.2, tile + (side === 'left' ? 0 : 57));
      // Dressed stone at the corner the two faces share.
      const nook = side === 'left' ? w : 0;
      for (let k = 0; k * 4 < body; k++) {
        const long = k % 2 ? 2.8 : 1.8;
        c.fillStyle = 'rgba(255, 246, 226, 0.13)';
        c.fillRect(side === 'left' ? nook - long : nook, -(k + 1) * 4 + 0.3, long, 3.5);
      }
      if (side === 'left') {
        // Its rank, set in the wall as lit studs.
        for (let k = 0; k < level; k++) {
          const sx = w / 2 + (k - (level - 1) / 2) * 3.8;
          c.fillStyle = '#2a2622';
          c.fillRect(sx - 1.4, -5.2, 2.8, 2.8);
          c.fillStyle = '#fff3bf';
          c.fillRect(sx - 0.9, -4.7, 1.8, 1.8);
        }
        return;
      }
      // One lancet a level, in a frame of its own.
      for (let k = 0; k < level; k++) {
        const sx = w / 2 + (k - (level - 1) / 2) * 4;
        const sy = -body + 4;
        for (const [grow, colour] of [[0.7, '#24211e'], [0, shadeColor(accent, 1.05 + pulse * 0.25)]] as const) {
          c.fillStyle = colour;
          c.beginPath();
          c.arc(sx, sy, 0.95 + grow, Math.PI, 0);
          c.lineTo(sx + 0.95 + grow, sy + 4 + grow * 0.6);
          c.lineTo(sx - 0.95 - grow, sy + 4 + grow * 0.6);
          c.fill();
        }
      }
    });
  }
  const deck = 4.2 + body;
  cube(c, v, gx, gy, half + 0.05, deck, 2.2, shadeColor(stone, 1.14));
  // The moon along the near edges of the cornice, which is what parts it from the tower behind.
  const lip = [[gx - half - 0.05, gy + half + 0.05], [gx + half + 0.05, gy + half + 0.05], [gx + half + 0.05, gy - half - 0.05]].map(([ax, ay]) => isoProject(v, ax, ay));
  c.strokeStyle = shadeColor(stone, 1.7);
  c.lineWidth = 0.8;
  c.beginPath();
  lip.forEach((q, k) => (k ? c.lineTo(q.x, q.y - deck - 2.2) : c.moveTo(q.x, q.y - deck - 2.2)));
  c.stroke();
  const z = deck + 2.2;
  const top = p.y - z;

  if (kind === 'bolt') {
    // A stone needle holding the storm between two rings.
    const tall = 9 + level * 2;
    cube(c, v, gx, gy, 0.15, z, 2, '#6a645c');
    shape(c, '#837c73', p.x, top - 2 + 1.5, p.x - 4, top - 2, p.x - 0.9, top - tall, p.x, top - tall);
    shape(c, '#46413b', p.x, top - 2 + 1.5, p.x + 4, top - 2, p.x + 0.9, top - tall, p.x, top - tall);
    const oy = p.y - muzzleLift(kind, level) + 1;
    const r = 2.6 + level * 0.55 + recoil * 1.2;
    glow(c, '255, 200, 90', p.x, oy, r * 4.6, r * 4.6, 0.5 + pulse * 0.16 + recoil * 0.4 + (charging ? 0.12 : 0));
    const ring = (k: number, front: boolean) => {
      c.strokeStyle = front ? '#ffd873' : '#a5701a';
      c.lineWidth = 1.1;
      c.beginPath();
      const tilt = (k % 2 ? 0.34 : -0.34) * (level > 1 ? 1 : 0);
      c.ellipse(p.x, oy, r + 2.4 + k * 1.5, (r + 2.4 + k * 1.5) * 0.34, tilt, front ? 0 : Math.PI, front ? Math.PI : TAU);
      c.stroke();
    };
    for (let k = 0; k < level; k++) ring(k, false);
    oval(c, '#e08a12', p.x, oy, r, r);
    oval(c, '#ffc53d', p.x - r * 0.1, oy - r * 0.12, r * 0.82, r * 0.82);
    oval(c, charging || recoil > 0 ? '#ffffff' : '#fff0b8', p.x - r * 0.24, oy - r * 0.28, r * 0.46, r * 0.46);
    for (let k = 0; k < level; k++) ring(k, true);
    // Static crawling off it between shots.
    const beat = Math.floor(clock * 9);
    if (hash(beat, tile) < 0.5) {
      const a = hash(beat, tile + 1) * TAU;
      c.strokeStyle = '#fff6d0';
      c.lineWidth = 0.8;
      c.beginPath();
      for (let k = 0; k < 4; k++) c.lineTo(p.x + Math.cos(a + (k % 2 ? 0.3 : -0.1)) * (r + k * 2), oy + Math.sin(a + (k % 2 ? 0.3 : -0.1)) * (r + k * 2));
      c.stroke();
    }
  } else if (kind === 'blast') {
    // A bombard on an open roof, walled in by merlons.
    merlons(c, v, gx, gy, half + 0.05, z, 3.2, 3, shadeColor(stone, 1.1), true);
    const ax = Math.cos(look.aim);
    const ay = Math.sin(look.aim) * 0.5;
    const long = Math.hypot(ax, ay) || 1;
    const nx = -ay / long;
    const ny = ax / long;
    const tubs = level >= 3 ? [-2.7, 2.7] : [0];
    const thick = level >= 3 ? 2.2 : 2.5 + level * 0.3;
    oval(c, '#3a3530', p.x, top - 0.6, 6.4, 3.4);
    for (const off of tubs) {
      const bx = p.x + nx * off - ax * (2 + recoil * 2.4);
      const by = top - 4.4 + ny * off - ay * (2 + recoil * 2.4);
      const mx = bx + ax * 9;
      const my = by + ay * 9 - 2.6;
      const tube = (w: number, colour: string, dx = 0, dy = 0) => {
        c.strokeStyle = colour;
        c.lineWidth = w;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(bx + dx, by + dy);
        c.lineTo(mx + dx, my + dy);
        c.stroke();
      };
      tube(thick * 2 + 1.2, '#1d1719');
      tube(thick * 2, shadeColor(accent, 0.52));
      tube(thick * 0.9, shadeColor(accent, 0.86), -0.2, -thick * 0.42);
      // Iron hoops and the bore.
      for (const t of [0.25, 0.68]) {
        const hx = bx + (mx - bx) * t;
        const hy = by + (my - by) * t;
        c.strokeStyle = '#2b2427';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(hx + nx * thick, hy + ny * thick - 0.4);
        c.lineTo(hx - nx * thick, hy - ny * thick - 0.4);
        c.stroke();
      }
      oval(c, shadeColor(accent, 1.1), mx, my, thick * 0.96, thick * 0.86);
      oval(c, charging ? '#7a2414' : '#170f10', mx + ax * 0.3, my + ay * 0.3, thick * 0.62, thick * 0.55);
      if (recoil > 0.35) {
        glow(c, '255, 180, 90', mx + ax * 3, my + ay * 3, 12, 10, recoil);
        oval(c, '#fff1c4', mx + ax * 2, my + ay * 2, 2.6 * recoil, 2.2 * recoil);
      }
    }
    merlons(c, v, gx, gy, half + 0.05, z, 3.2, 3, shadeColor(stone, 1.1), false);
  } else {
    // An obelisk of ice, cut in facets, with a smaller one for each level after.
    glow(c, '150, 220, 255', p.x, top - 8, 15 + level * 2, 17 + level * 2, 0.42 + pulse * 0.14 + recoil * 0.4);
    const shard = (dx: number, foot: number, w: number, h: number) => {
      const sx = p.x + dx;
      const fy = top + foot;
      const wide = fy - h * 0.34;
      shape(c, '#2f86c4', sx, fy, sx + w, wide, sx + w * 0.3, fy - h, sx, wide + w * 0.4);
      shape(c, '#8fd6fb', sx, fy, sx - w, wide, sx - w * 0.2, fy - h, sx + w * 0.3, fy - h, sx, wide + w * 0.4);
      shape(c, charging || recoil > 0 ? '#ffffff' : '#e3f6ff', sx - w, wide, sx - w * 0.2, fy - h, sx - w * 0.3, wide + w * 0.1);
    };
    if (level >= 2) shard(-6, 0.4, 2.1, 9);
    if (level >= 3) shard(6.2, 0.2, 2.1, 10.5);
    shard(0, 2, 4.2, 17 + level * 2.6);
    // Snow coming off it, a flake at a time.
    c.fillStyle = '#eefaff';
    for (let k = 0; k < 5; k++) {
      const t = (clock * 0.4 + hash(k + tile, 91)) % 1;
      const fx = p.x + (hash(k + tile, 92) - 0.5) * 24 + Math.sin(clock * 2 + k) * 1.2;
      const r = 0.75 * Math.sin(t * Math.PI);
      c.beginPath();
      c.arc(fx, top - 13 + t * 24, r, 0, TAU);
      c.fill();
    }
  }
}

/* ------------------------------------------------------------------ */
/* the horde                                                           */

const HORDE: Record<EnemyKind, string> = { scout: '#4ccf7a', sprinter: '#f58a3c', brute: '#9a7cf0', warlord: '#e8555a' };
const CHILLED = '#7cc8ee';

export interface MarcherLook {
  kind: EnemyKind;
  id: number;
  /** Screen way it is headed: x is +1 or -1, y how far it is going up (-1) or down (+1). */
  dir: number;
  /** Tiles walked, which is what turns its legs over. */
  walked: number;
  chilled: boolean;
  /** 0 dead, 1 whole. */
  health: number;
}

/** One marcher, its feet at (x, y). Drawn facing right and turned about for the other way. */
export function drawMarcher(c: Ctx, x: number, y: number, look: MarcherLook, clock: number): void {
  const { kind, id, chilled, health } = look;
  const hide = chilled ? CHILLED : HORDE[kind];
  const dark = shadeColor(hide, 0.55);
  const lit = shadeColor(hide, 1.32);
  /** Its edge: its own colour at its darkest, thin, since nothing else on the field is outlined. */
  const edge = shadeColor(hide, 0.26);
  const big = kind === 'warlord';
  const step = look.walked * (kind === 'sprinter' ? 9 : big ? 6 : 8) + id;
  const bob = Math.abs(Math.sin(step)) * (big ? 1.2 : 0.9);

  c.save();
  c.translate(x, y);
  oval(c, SHADOW, big ? 5 : 2.6, 0.8, big ? 14 : kind === 'brute' ? 10 : 7, big ? 5 : 2.8);
  if (big) glow(c, chilled ? '120, 200, 255' : '255, 90, 80', 0, -9, 26, 24, 0.34);
  c.scale(look.dir * (big ? 1.12 : 1.08), big ? 1.12 : 1.08);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  /** Something with that edge round it. */
  const inked = (fill: string, path: () => void) => {
    c.beginPath();
    path();
    c.strokeStyle = edge;
    c.lineWidth = 1.05;
    c.stroke();
    c.fillStyle = fill;
    c.fill();
  };
  /** A leg from the hip, the foot swinging fore and aft and lifting as it comes forward. */
  const leg = (hx: number, hy: number, phase: number, reach: number, thick: number, colour: string) => {
    const swing = Math.sin(step + phase);
    const fx = hx + swing * reach;
    const fy = -Math.max(0, Math.cos(step + phase)) * reach * 0.55;
    for (const [w, col] of [[thick + 0.95, edge], [thick, colour]] as const) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(hx, hy);
      c.quadraticCurveTo((hx + fx) / 2 + reach * 0.4, (hy + fy) / 2, fx, fy - thick * 0.3);
      c.stroke();
    }
  };
  /** A burning eye under a hard brow: no white, no pupil, nothing to be fond of. */
  const eye = (ex: number, ey: number, r: number) => {
    oval(c, edge, ex, ey, r + 0.55, r + 0.45);
    oval(c, '#ffe24a', ex + 0.1, ey + 0.1, r, r * 0.8);
    oval(c, '#fffbd6', ex + r * 0.3, ey + 0.15, r * 0.45, r * 0.4);
    shape(c, edge, ex - r - 0.9, ey - r - 0.7, ex + r + 0.8, ey - r * 0.1, ex + r + 0.7, ey - r - 0.9);
  };

  if (kind === 'scout') {
    // A beetle: shell, head, feelers, and three legs a side.
    for (let k = 0; k < 3; k++) leg(-2.6 + k * 2.6, -3.2, k * 2.1 + Math.PI, 1.6, 0.9, shadeColor(hide, 0.38));
    const by = -bob * 0.5;
    c.strokeStyle = edge;
    c.lineWidth = 0.9;
    c.beginPath();
    for (const s of [0, 1]) {
      c.moveTo(5.4, by - 5.6);
      c.quadraticCurveTo(7.4 + s, by - 9.4, 9.4 - s * 2 + Math.sin(clock * 7 + id + s) * 0.6, by - 10 - s * 1.2);
    }
    c.stroke();
    inked(dark, () => c.ellipse(5, by - 4.6, 2.7, 2.6, 0, 0, TAU));
    inked(hide, () => c.ellipse(-0.6, by - 5.4, 5.5, 4.7, -0.08, 0, TAU));
    oval(c, dark, 0.2, by - 3.7, 5, 2.7);
    oval(c, hide, -0.8, by - 5.4, 5, 3.4);
    // Wing cases, their seam, and two spots.
    c.strokeStyle = dark;
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(3.6, by - 7.4);
    c.quadraticCurveTo(-1, by - 6, -5.6, by - 5);
    c.stroke();
    oval(c, dark, 0.8, by - 4.2, 1.1, 0.8);
    oval(c, dark, -2.6, by - 7.4, 1, 0.65);
    oval(c, lit, 0.4, by - 8.4, 2.4, 0.8, 0.12);
    eye(5.8, by - 5.2, 0.9);
    for (let k = 0; k < 3; k++) leg(-3 + k * 2.6, -2.8, k * 2.1, 1.7, 1, shadeColor(hide, 0.62));
  } else if (kind === 'sprinter') {
    // A lizard at full tilt, laid out along its own run.
    leg(-1.8, -4, Math.PI, 4, 1.4, dark);
    leg(2.6, -4, 0.6 + Math.PI, 3.4, 1.2, dark);
    const by = -bob;
    const wag = Math.sin(step) * 1.4;
    inked(hide, () => {
      c.moveTo(9.6, by - 6.6);
      c.quadraticCurveTo(7.6, by - 10, 4, by - 8.8);
      c.quadraticCurveTo(-1, by - 9.6, -4.6, by - 7.2);
      c.quadraticCurveTo(-8, by - 6.8, -11.6, by - 8.6 + wag);
      c.quadraticCurveTo(-8, by - 4, -3.6, by - 3.6);
      c.quadraticCurveTo(1, by - 2.4, 4.6, by - 4.6);
      c.quadraticCurveTo(8, by - 4.4, 9.6, by - 6.6);
    });
    shape(c, shadeColor(hide, 1.55), 7.6, by - 5, 4.4, by - 4.8, 1, by - 3.2, -2.6, by - 3.8, 0.6, by - 5.2, 5, by - 6);
    // The frill it is known by, blown flat.
    for (let k = 0; k < 4; k++) {
      const sx = 3 - k * 2.5;
      const sy = by - 8.6 + k * 0.35;
      shape(c, dark, sx + 1.3, sy + 0.6, sx - 2, sy - 3.1 + k * 0.4, sx - 1.1, sy + 0.9);
    }
    c.strokeStyle = lit;
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(8.2, by - 7.9);
    c.quadraticCurveTo(2, by - 8.6, -5, by - 6.8);
    c.stroke();
    eye(6.6, by - 7.3, 0.85);
    leg(-2.6, -3.8, 0, 4, 1.6, hide);
    leg(1.8, -3.8, 0.6, 3.4, 1.4, hide);
    // Dust where the hind foot last pushed off.
    for (let k = 0; k < 2; k++) {
      const t = (step / Math.PI + k * 0.5) % 1;
      c.globalAlpha = 0.34 * (1 - t);
      oval(c, '#c9b394', -7 - t * 6 - k, -0.8 - t * 1.6, 1 + t * 1.8, 0.8 + t);
    }
    c.globalAlpha = 1;
  } else if (kind === 'brute') {
    // A shellback under plates of iron-bound horn.
    leg(-4.4, -4, Math.PI, 1.8, 3, dark);
    leg(3.8, -4, 0, 1.8, 3, dark);
    const by = -bob * 0.6;
    inked(shadeColor(hide, 0.8), () => {
      c.moveTo(5, by - 9);
      c.quadraticCurveTo(10.6, by - 10.4, 11.4, by - 6.4);
      c.quadraticCurveTo(11, by - 3.4, 5, by - 3);
    });
    inked('#efe4cf', () => {
      c.moveTo(9.4, by - 9);
      c.quadraticCurveTo(11.4, by - 10.6, 11.6, by - 13);
      c.quadraticCurveTo(8.4, by - 12.2, 7.4, by - 9.4);
    });
    shape(c, '#efe4cf', 10.6, by - 4.4, 12.2, by - 7, 9.4, by - 4.6);
    inked(hide, () => {
      c.moveTo(-9, by - 3.6);
      c.quadraticCurveTo(-9, by - 14.6, -0.6, by - 14.8);
      c.quadraticCurveTo(7, by - 14.4, 7.4, by - 3.6);
      c.closePath();
    });
    shape(c, dark, -9, by - 3.6, -8.7, by - 6, 7.2, by - 6, 7.4, by - 3.6);
    // Three plates, each lit along its upper edge and studded at the foot.
    for (let k = 0; k < 3; k++) {
      const a = -6.6 + k * 4.9;
      const b = a + 4.3;
      const roof = k === 1 ? by - 13.4 : by - 11.4;
      shape(c, shadeColor(hide, k === 0 ? 1.18 : k === 1 ? 1.02 : 0.78), a - (k === 0 ? 1 : 0), by - 6.6, a + (k === 0 ? 1.4 : 0.3), roof, b - (k === 2 ? 1.6 : 0.3), roof, b + (k === 2 ? 0.8 : 0), by - 6.6);
      c.fillStyle = lit;
      c.fillRect(a + (k === 0 ? 1.4 : 0.3), roof, b - a - 1.8, 0.8);
      oval(c, '#f2e9ff', (a + b) / 2, by - 8, 0.75, 0.75);
    }
    eye(8.8, by - 7.2, 0.95);
    leg(-5.6, -3.4, 0, 2, 3.4, hide);
    leg(3, -3.4, Math.PI, 2, 3.4, hide);
  } else {
    // The warlord: crown, mantle, and a hammer he does not need both hands for.
    leg(-3.6, -5, Math.PI, 2.2, 4, dark);
    leg(3, -5, 0, 2.2, 4, dark);
    const by = -bob;
    const sway = Math.sin(step) * 0.8;
    inked('#4a1626', () => {
      c.moveTo(-3, by - 18);
      c.quadraticCurveTo(-12, by - 14, -11.6 - sway, by - 2);
      c.lineTo(-7.4 - sway, by - 3.6);
      c.lineTo(-4.4 - sway, by - 1.6);
      c.lineTo(3, by - 8);
    });
    // Hammer, over the shoulder.
    c.strokeStyle = edge;
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(8.6, by - 7);
    c.lineTo(12.4, by - 20);
    c.stroke();
    c.strokeStyle = '#8a6238';
    c.lineWidth = 1.6;
    c.stroke();
    inked('#8792a6', () => c.roundRect(8, by - 24.6, 9.4, 5.6, 1));
    c.fillStyle = '#c4cddd';
    c.fillRect(8.6, by - 24, 8.2, 1.4);
    inked(hide, () => {
      c.moveTo(-8, by - 5);
      c.quadraticCurveTo(-9.6, by - 16.4, 0.4, by - 17.6);
      c.quadraticCurveTo(9.4, by - 16.6, 8, by - 5);
      c.quadraticCurveTo(0, by - 1.6, -8, by - 5);
    });
    shape(c, dark, -8, by - 5, 0, by - 3.2, 8, by - 5, 8.4, by - 8.4, 0.4, by - 6.4, -8.4, by - 8.4);
    c.fillStyle = '#d8a23c';
    c.fillRect(-1.2, by - 7.8, 3.4, 3.2);
    c.fillStyle = lit;
    c.beginPath();
    c.ellipse(-3.6, by - 13.4, 3.4, 1.5, -0.6, 0, TAU);
    c.fill();
    // Head, sunk between the shoulders.
    inked(shadeColor(hide, 1.08), () => c.ellipse(3, by - 16.6, 5.4, 4.9, 0, 0, TAU));
    oval(c, '#3a0c18', 4.6, by - 13.9, 3.4, 1.3);
    shape(c, '#f6ead2', 2, by - 13.6, 2.7, by - 16, 3.6, by - 13.4);
    shape(c, '#f6ead2', 6, by - 13.8, 6.9, by - 16, 7.4, by - 13.8);
    eye(3.4, by - 17.6, 1.05);
    eye(6.6, by - 17.4, 0.95);
    inked('#e2ab3c', () => {
      c.moveTo(-2.2, by - 19);
      c.lineTo(-3.4, by - 25);
      c.lineTo(-0.4, by - 22.4);
      c.lineTo(2, by - 27);
      c.lineTo(4.4, by - 22.6);
      c.lineTo(7.8, by - 25.4);
      c.lineTo(7.4, by - 19.2);
      c.quadraticCurveTo(2.6, by - 20.8, -2.2, by - 19);
    });
    c.fillStyle = '#ffe28a';
    c.fillRect(-1.6, by - 21, 8.4, 0.9);
    oval(c, '#6fd0ff', 2.4, by - 22.2, 1, 1.1);
    // The near fist, on the haft.
    inked(hide, () => c.ellipse(9, by - 9, 2.9, 2.7, 0, 0, TAU));
    oval(c, lit, 8.4, by - 10, 1.4, 0.8);
  }

  if (chilled) {
    // Rime on its back and flakes turning round it.
    const r = big ? 13 : 8;
    c.strokeStyle = '#eefaff';
    c.lineWidth = 0.8;
    c.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = clock * 2.2 + k * (TAU / 4) + id;
      const fx = Math.cos(a) * r;
      const fy = -8 + Math.sin(a) * r * 0.45;
      for (let s = 0; s < 3; s++) {
        const q = (s / 3) * Math.PI + a;
        c.moveTo(fx - Math.cos(q) * 1.6, fy - Math.sin(q) * 1.6);
        c.lineTo(fx + Math.cos(q) * 1.6, fy + Math.sin(q) * 1.6);
      }
    }
    c.stroke();
  }
  c.restore();

  if (health < 1) {
    const w = big ? 24 : 14;
    const top = y - (big ? 38 : 21);
    c.fillStyle = NIGHT;
    c.fillRect(x - w / 2 - 0.7, top - 0.7, w + 1.4, 3.6);
    c.fillStyle = health > 0.5 ? '#4ade80' : health > 0.25 ? '#fbbf24' : '#f87171';
    c.fillRect(x - w / 2, top, w * Math.max(0, health), 2.2);
    c.fillStyle = 'rgba(255, 255, 255, 0.35)';
    c.fillRect(x - w / 2, top, w * Math.max(0, health), 0.8);
  }
}

/** A tile's middle, as a point to draw from. */
export const tileMid = (v: IsoView, x: number, y: number): Pt => isoProject(v, x + 0.5, y + 0.5);
