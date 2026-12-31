/**
 * The four worlds round Critter Rescue's terrain, one per act: a summer
 * meadow, a canyon desert, a bright ice field and a castle at sunset.
 *
 * Each is a rendered panorama half as wide again as the field
 * (`scripts/critters/land.py`), and every level of an act looks at its own
 * stretch of it. Sky and land are separate, so clouds pass behind the hills.
 * What moves is drawn live from one clock the game hands in, which stands
 * still under prefers-reduced-motion: clouds, birds, water, the mill, smoke,
 * flags, snow, the crate's rotors and the light in the doorway.
 * Nothing here is read by the rules.
 */
import { createStaticLayer } from '../engine';
import { CLOUDS, KIT, PANORAMA, PX, type ActArt, type SharedArt } from './art';
import { AIR, EARTH } from './bitmap';
import {
  actOf,
  levelHatches,
  ACT_STARTS,
  LEVELS,
  LEVEL_W as W,
  LEVEL_H as H,
  type Hatch,
  type LevelDef
} from './levels';
import { MARKS } from './marks';
import { hash2 } from './terrainArt';

type Ctx = CanvasRenderingContext2D;

interface World {
  /** The sky from the top down, and two hills, until the pictures come. */
  sky: [number, string][];
  hills: [string, string];
  /** Debris a spade throws, light and dark. */
  debris: [string, string];
  bird: string;
  /** How strongly the doorway's light spreads; snow is white enough already. */
  glow: number;
}

export const WORLDS: World[] = [
  {
    sky: [[0, '#3fb2f2'], [0.5, '#9fe0fb'], [0.85, '#e9fbf3']],
    hills: ['#92d98f', '#79cc72'],
    debris: ['#c98a52', '#7a4a2c'],
    bird: '#3f6f8c',
    glow: 0.5
  },
  {
    sky: [[0, '#1fa9d6'], [0.45, '#8fdcdc'], [0.8, '#ffe9b4']],
    hills: ['#f6c98e', '#fbe0a6'],
    debris: ['#f4b26c', '#b8522e'],
    bird: '#8a5a48',
    glow: 0.4
  },
  {
    sky: [[0, '#5aa9ec'], [0.5, '#b4dcfa'], [0.85, '#fbeefa']],
    hills: ['#eef7ff', '#dcecfb'],
    debris: ['#e8f8ff', '#86cdf0'],
    bird: '#4f7f9c',
    glow: 0.2
  },
  {
    sky: [[0, '#6a4fb8'], [0.35, '#d86a9c'], [0.62, '#ff9d6a'], [0.85, '#ffd98a']],
    hills: ['#dc93a6', '#cb84a2'],
    debris: ['#dcae9c', '#8b6070'],
    bird: '#5b3566',
    glow: 0.55
  }
];

const TAU = Math.PI * 2;
/** How far along its act's panorama each level looks, by its place in the act. */
const VIEWS = [36, 118, 74, 0, 160, 96, 140, 54, 20, 128, 64, 150, 10, 108, 46];
/** How far a cave level's wall is slid along, by the level's id, where its openings would show the mill or a cabin cut in half. */
const WALL_SHIFT: Record<string, number> = { 'dig-down': 94, 'thin-ice': 24, 'steel-floor': 97 };
/** How far along its act's panorama a level looks. */
export const viewOf = (level: number): number => VIEWS[level - ACT_STARTS[actOf(level)]];

function dot(c: Ctx, x: number, y: number, rx: number, ry = rx) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}

/**
 * The first row of open air under a slab that spans the whole field, or null.
 * That is what makes a level's lower half a chamber rather than open country.
 */
function chamberTop(cells: Uint8Array): number | null {
  for (let y = 0; y < H - 1; y++) {
    let full = true;
    for (let x = 0; x < W && full; x++) full = cells[y * W + x] !== AIR;
    if (!full) continue;
    while (y < H && cells[y * W + 160] !== AIR) y++;
    return y < H - 6 ? y : null;
  }
  return null;
}

/** A run of columns with no floor, and the row its lower bank tops out at. */
interface Pit {
  x: number;
  w: number;
  lip: number;
}

function findPits(cells: Uint8Array): Pit[] {
  const bank = (x: number) => {
    if (x < 0 || x >= W) return 0;
    let y = H;
    while (y > 0 && cells[(y - 1) * W + x] !== AIR) y--;
    return y;
  };
  const out: Pit[] = [];
  for (let x = 0; x < W; x++) {
    if (cells[(H - 1) * W + x] !== AIR) continue;
    const from = x;
    while (x < W && cells[(H - 1) * W + x] === AIR) x++;
    out.push({ x: from, w: x - from, lip: Math.max(bank(from - 1), bank(x)) });
  }
  return out;
}

// --- Plants and ornaments on the authored ground -----------------------

interface Planted {
  x: number;
  y: number;
  /** Which of the act's eight plants. */
  kind: number;
}

/** Scatters plants on open authored ground, clear of the doors and hatches. */
function plantLevel(act: number, def: LevelDef, cells: Uint8Array): Planted[] {
  const out: Planted[] = [];
  let last = -1;
  for (let y = 13; y < H; y++) {
    let x = 9 + Math.floor(hash2(y, act + 5) * 9);
    while (x < W - 8) {
      let clear = true;
      for (let k = -4; k <= 4 && clear; k++) {
        clear = cells[y * W + x + k] === EARTH && cells[(y - 1) * W + x + k] === AIR && cells[(y - 12) * W + x + k] === AIR;
      }
      const atDoor = Math.abs(x - def.exit.x) < 28 && Math.abs(y - def.exit.y) < 6;
      if (!clear || atDoor) {
        x += 3;
        continue;
      }
      let kind = Math.floor(hash2(x + 40, y) * 8);
      if (kind === last) kind = (kind + 3) % 8;
      last = kind;
      out.push({ x, y, kind });
      x += 15 + Math.floor(hash2(x, y + act * 9) * 26);
    }
  }
  return out;
}

/** Offscreen canvas at the art's scale, already scaled to level units. */
function sprite(w: number, h: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w * PX;
  canvas.height = h * PX;
  const c = canvas.getContext('2d');
  if (c) {
    c.scale(PX, PX);
    paint(c);
  }
  return canvas;
}

/** Cells a plant covers: x0, y0, x1, y1. */
type PlantBox = [number, number, number, number];

export interface Scene {
  load(level: number, cells: Uint8Array): void;
  /** Puts pictures on the scene, whenever they arrive. */
  dress(shared: SharedArt | null, art: ActArt | null): void;
  /** The plants still standing, on a sheet the terrain lays under itself. */
  readonly plants: HTMLCanvasElement;
  /** Takes away the plants whose ground has gone, and says where they stood. */
  replant(cells: Uint8Array): PlantBox[];
  rebuild(dpr?: number): void;
  drawBack(ctx: Ctx, clock: number): void;
  drawExit(ctx: Ctx, clock: number): void;
  drawHatches(ctx: Ctx, clock: number): void;
  drawFront(ctx: Ctx, clock: number): void;
}

export function createScene(): Scene {
  let level = 0;
  let act = 0;
  let pits: Pit[] = [];
  let def: LevelDef | null = null;
  let chamber: number | null = null;
  let floor = H;
  let standing: Planted[] = [];
  let shared: SharedArt | null = null;
  let art: ActArt | null = null;
  let view = 0;
  /** The rows of the field with water in them, in canvas pixels, if any. */
  let wet: [number, number] | null = null;
  const water = document.createElement('canvas');
  const waterCtx = water.getContext('2d');

  const sky = createStaticLayer(W, H, c => {
    if (art) {
      c.drawImage(art.sky, view * 2, 0, W * 2, H * 2, 0, 0, W, H);
      return;
    }
    const wash = c.createLinearGradient(0, 0, 0, H);
    for (const [at, col] of WORLDS[act].sky) wash.addColorStop(at, col);
    c.fillStyle = wash;
    c.fillRect(0, 0, W, H);
  });

  const land = createStaticLayer(W, H, c => {
    if (art) {
      c.drawImage(art.land, view * PX, 0, W * PX, H * PX, 0, 0, W, H);
      return;
    }
    for (const [i, col] of WORLDS[act].hills.entries()) {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) c.lineTo(x, 134 + i * 26 - Math.sin(x * 0.019 + i * 2.2) * 11 - Math.sin(x * 0.047 + i) * 5);
      c.lineTo(W, H);
      c.fill();
    }
  });

  /** What stands between the land and the ground: a cave's far wall, a drop's gloom. */
  const near = createStaticLayer(W, H, c => {
    for (const { x, w, lip } of pits) {
      // The far side of the drop: a broken face of the same rock, sinking out of the light.
      const brink = (k: number) => lip + 7 + Math.sin(k * 0.21 + level) * 1.6 + hash2(k, 61 + level) * 2.2;
      c.save();
      c.beginPath();
      c.moveTo(x, H);
      for (let k = 0; k <= w; k += 2) c.lineTo(x + k, brink(x + k));
      c.lineTo(x + w, H);
      c.closePath();
      c.save();
      c.clip();
      if (art) c.drawImage(art.body, 300, 0, W * PX, H * PX, 0, 0, W, H);
      else {
        c.fillStyle = WORLDS[act].debris[1];
        c.fillRect(x, lip, w, H - lip);
      }
      const gloom = c.createLinearGradient(0, lip + 6, 0, H);
      gloom.addColorStop(0, 'rgba(38,14,52,0.42)');
      gloom.addColorStop(0.55, 'rgba(32,10,46,0.82)');
      gloom.addColorStop(1, 'rgba(24,6,36,0.98)');
      c.fillStyle = gloom;
      c.fillRect(x, lip, w, H - lip);
      // The near lips throw their shade across it.
      for (const [from, to] of [[x, x + 7], [x + w, x + w - 7]]) {
        if (to < x || to > x + w || from <= 0 || from >= W) continue;
        const side = c.createLinearGradient(from, 0, to, 0);
        side.addColorStop(0, 'rgba(24,6,36,0.6)');
        side.addColorStop(1, 'rgba(24,6,36,0)');
        c.fillStyle = side;
        c.fillRect(x, lip, w, H - lip);
      }
      c.restore();
      c.strokeStyle = act === 2 ? 'rgba(240,250,255,0.75)' : 'rgba(255,226,190,0.4)';
      c.lineWidth = act === 2 ? 1.4 : 0.6;
      c.beginPath();
      for (let k = 0; k <= w; k += 2) c.lineTo(x + k, brink(x + k));
      c.stroke();
      c.restore();
    }
    if (chamber === null || !art) return;
    const h = floor - chamber;
    c.save();
    c.beginPath();
    c.rect(0, chamber - 2, W, h + 2);
    c.clip();
    // The wall stands on the chamber's floor and the ceiling crops it.
    const s = Math.max(1, h / 112);
    c.drawImage(art.wall, ((view + (WALL_SHIFT[def?.id ?? ''] ?? 84)) % (PANORAMA - W + 1)) * PX, 0, (W * PX) / s, 112 * PX, 0, floor - 112 * s, W, 112 * s);
    const roof = c.createLinearGradient(0, chamber, 0, chamber + 26);
    roof.addColorStop(0, 'rgba(24,8,30,0.6)');
    roof.addColorStop(1, 'rgba(24,8,30,0)');
    c.fillStyle = roof;
    c.fillRect(0, chamber - 2, W, 30);
    const foot = c.createLinearGradient(0, floor - 9, 0, floor);
    foot.addColorStop(0, 'rgba(24,8,30,0)');
    foot.addColorStop(1, 'rgba(24,8,30,0.35)');
    c.fillStyle = foot;
    c.fillRect(0, floor - 9, W, 9);
    c.restore();
  });

  const plantCanvas = sprite(W, H, () => {});
  const plantCtx = plantCanvas.getContext('2d');

  const glow = sprite(80, 64, c => {
    const g = c.createRadialGradient(40, 32, 2, 40, 32, 32);
    g.addColorStop(0, 'rgba(255,214,120,0.42)');
    g.addColorStop(0.35, 'rgba(255,196,90,0.30)');
    g.addColorStop(1, 'rgba(255,190,80,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 80, 64);
  });
  const flake = sprite(4, 4, c => {
    const g = c.createRadialGradient(2, 2, 0.2, 2, 2, 1.8);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 4);
  });

  function drawHatch(ctx: Ctx, h: Hatch, clock: number, n: number) {
    const top = h.y - 24.6 + Math.sin(clock * 0.05 + n * 2) * 0.5;
    if (shared) {
      ctx.drawImage(shared.crate, ((Math.floor(clock) * 3 + n * 2) % 8) * 160, 0, 160, 104, h.x - 20, top, 40, 26);
      return;
    }
    ctx.fillStyle = '#b87444';
    ctx.fillRect(h.x - 12, top + 11, 24, 11);
  }

  function drawSheet() {
    if (!plantCtx) return;
    plantCtx.clearRect(0, 0, W, H);
    if (!art) return;
    const [, sy] = KIT.plants;
    for (const p of standing) plantCtx.drawImage(art.kit, p.kind * 72, sy, 72, 72, p.x + 0.5 - 9, p.y - 15, 18, 18);
  }

  /** Finds the rows this view has water in, so only those are ever redrawn. */
  function findWater() {
    wet = null;
    if (!art || !waterCtx || chamber !== null) return;
    water.width = W * 2;
    water.height = H * 2;
    waterCtx.drawImage(art.water, view * 2, 0, W * 2, H * 2, 0, 0, W * 2, H * 2);
    const d = waterCtx.getImageData(0, 0, W * 2, H * 2)?.data;
    if (!d) return;
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < H * 2; y++) {
      let n = 0;
      for (let x = 0; x < W * 2; x += 2) if (d[(y * W * 2 + x) * 4 + 3] > 100) n++;
      if (n < 6) continue;
      if (top < 0) top = y;
      bottom = y;
    }
    if (top < 0) return;
    wet = [top * 2, (bottom + 1) * 2];
    water.width = W * PX;
    water.height = wet[1] - wet[0];
  }

  /**
   * The lake, alive: thin rows of the picture slide against each other, more
   * the nearer they lie, with the sun catching a few crests, and all of it cut
   * back to where the water is.
   */
  function drawWater(ctx: Ctx, clock: number) {
    if (!wet || !art || !waterCtx) return;
    const [top, bottom] = wet;
    const tall = bottom - top;
    waterCtx.globalCompositeOperation = 'source-over';
    waterCtx.clearRect(0, 0, W * PX, tall);
    for (let y = 0; y < tall; ) {
      const close = y / tall;
      const row = 2 + Math.floor(close * 3);
      const dx = Math.sin(y * (0.5 - close * 0.26) - clock * 0.055) * (0.8 + close * 2.6) + Math.sin(y * 0.19 + clock * 0.031) * (0.4 + close * 1.2);
      waterCtx.drawImage(art.land, view * PX + dx, top + y, W * PX, row, 0, y, W * PX, row);
      y += row;
    }
    // Glints: flat lenses, crowded and small far off, long and few near by, thickest under a low sun.
    waterCtx.fillStyle = act === 3 ? '#ffdf9e' : '#ffffff';
    for (let i = 0; i < 70; i++) {
      const life = clock * 0.012 + hash2(i, 71) * 9;
      const turn = Math.floor(life);
      const k = Math.sin((life - turn) * Math.PI);
      const v = hash2(i, turn + 72) ** 1.6;
      const spread = hash2(i + 7, turn + 73);
      const x = act === 3 && i % 4 ? (96 - view + (spread - 0.5) * (14 + v * 50)) * PX : spread * W * PX;
      waterCtx.globalAlpha = k * k * (act === 3 ? 0.6 : 0.42);
      waterCtx.beginPath();
      waterCtx.ellipse(x, v * tall, (2 + v * 7) * (0.6 + hash2(turn, i) * 0.8), 0.7 + v * 1.1, 0, 0, TAU);
      waterCtx.fill();
    }
    waterCtx.globalAlpha = 1;
    waterCtx.globalCompositeOperation = 'destination-in';
    waterCtx.drawImage(art.water, view * 2, top / 2, W * 2, tall / 2, 0, 0, W * PX, tall);
    ctx.drawImage(water, 0, top / PX, W, tall / PX);
  }

  function drawMarks(ctx: Ctx, clock: number) {
    const { sails, smoke, flags } = MARKS[act];
    for (const [x, y, reach] of sails ?? []) {
      // Not when its hub is down behind the ground: a lone blade would stick out of the grass.
      if (!shared || (chamber !== null && y > chamber - 60)) break;
      const k = reach / 14;
      ctx.save();
      ctx.translate(x - view, y);
      ctx.rotate(0.4 + clock * 0.011);
      ctx.drawImage(shared.sails, -15 * k, -15 * k, 30 * k, 30 * k);
      ctx.restore();
    }
    for (const [x, y, size] of smoke ?? []) {
      for (let i = 0; i < 9; i++) {
        const up = (clock * 0.0035 + i / 9) % 1;
        const r = size * (0.45 + up * 1.7);
        ctx.globalAlpha = Math.min(1, up * 8) * (1 - up) * 0.5;
        ctx.fillStyle = '#f3f6fb';
        dot(ctx, x - view + up * up * 13 + Math.sin(clock * 0.012 + i * 2.1) * up * 1.6, y - up * 19, r, r * 0.86);
      }
      ctx.globalAlpha = 1;
    }
    for (const [i, [x, y, size]] of (flags ?? []).entries()) {
      const fx = x - view;
      const wave = (k: number) => Math.sin(clock * 0.09 + i * 1.3 - k * 3.2) * size * 0.11 * k;
      ctx.fillStyle = i % 2 ? '#ffd873' : '#f2596b';
      ctx.beginPath();
      ctx.moveTo(fx, y);
      for (let k = 0; k <= 1; k += 0.25) ctx.lineTo(fx + k * size, y + k * size * 0.12 + wave(k));
      for (let k = 1; k >= 0; k -= 0.25) ctx.lineTo(fx + k * size, y + size * (0.46 - k * 0.24) + wave(k));
      ctx.fill();
    }
  }

  function drawBirds(ctx: Ctx, clock: number) {
    ctx.fillStyle = WORLDS[act].bird;
    for (let i = 0; i < 5; i++) {
      const x = ((hash2(level, 94) * W + hash2(i, 95) * 34 + i * 11 + clock * 0.17) % (W + 80)) - 40;
      const y = 26 + hash2(level, 93) * 22 + Math.abs(i - 2) * 5 + Math.sin(clock * 0.02 + i) * 4;
      // Beats a few times, then glides.
      const glide = Math.max(0, Math.sin(clock * 0.013 + i * 1.9));
      const flap = Math.sin(clock * 0.2 + i * 1.7) * 1.7 * (1 - glide) - glide * 0.5;
      ctx.beginPath();
      ctx.moveTo(x - 3.4, y - flap);
      ctx.quadraticCurveTo(x - 1.5, y - 1.1 - flap * 0.4, x, y - 0.25);
      ctx.quadraticCurveTo(x + 1.5, y - 1.1 - flap * 0.4, x + 3.4, y - flap);
      ctx.quadraticCurveTo(x + 1.5, y - 0.3 - flap * 0.35, x + 0.3, y + 0.55);
      ctx.lineTo(x - 0.3, y + 0.55);
      ctx.quadraticCurveTo(x - 1.5, y - 0.3 - flap * 0.35, x - 3.4, y - flap);
      ctx.fill();
    }
  }

  function bake() {
    findWater();
    sky.rebuild(PX);
    land.rebuild(PX);
    near.rebuild(PX);
    drawSheet();
  }

  return {
    plants: plantCanvas,
    load(nextLevel, cells) {
      level = nextLevel;
      act = actOf(level);
      view = Math.min(viewOf(level), PANORAMA - W);
      if (art && art.act !== act) art = null;
      def = LEVELS[level];
      chamber = chamberTop(cells);
      if (chamber !== null) {
        // The wall runs to the chamber's lowest floor, not to a plinth's top.
        floor = H;
        while (floor > chamber && cells[(floor - 1) * W + 120] !== AIR) floor--;
      }
      standing = plantLevel(act, def, cells);
      pits = findPits(cells);
      bake();
    },
    dress(nextShared, nextArt) {
      shared = nextShared ?? shared;
      if (nextArt && nextArt.act === act) art = nextArt;
      bake();
    },
    replant(cells) {
      // Bare air under any of the roots, or a tread across the stem, takes it.
      const alive = standing.filter(p => {
        for (let k = -2; k <= 2; k++) {
          if (cells[p.y * W + p.x + k] !== EARTH || cells[(p.y - 1) * W + p.x + k] !== AIR) return false;
        }
        return true;
      });
      if (alive.length === standing.length) return [];
      const gone = standing.filter(p => !alive.includes(p));
      standing = alive;
      drawSheet();
      return gone.map(p => [p.x - 9, p.y - 16, p.x + 11, p.y + 4]);
    },
    rebuild() {
      bake();
    },
    drawBack(ctx, clock) {
      sky.draw(ctx);
      if (art) {
        // Four of the ten, a different four from one level to the next, a sky's width apart.
        for (let i = 0; i < 4; i++) {
          const [sx, sy, w, h] = CLOUDS[(i * 3 + level * 7) % CLOUDS.length];
          const x = ((hash2(i, 92 + level) * 18 + i * 118 + clock * 0.02) % 472) - 130;
          ctx.drawImage(art.kit, sx, sy, w, h, x, 1 + hash2(i, 193 + level) * 40, w / PX, h / PX);
        }
      }
      drawBirds(ctx, clock);
      land.draw(ctx);
      if (art) {
        drawWater(ctx, clock);
        drawMarks(ctx, clock);
      }
      near.draw(ctx);
    },
    drawExit(ctx, clock) {
      if (!def) return;
      const { x } = def.exit;
      const y = def.exit.y + 1;
      const pulse = 0.5 + 0.5 * Math.sin(clock * 0.05);
      if (art) ctx.drawImage(art.kit, ...KIT.door, x + 0.5 - 23, y - 34, 46, 38);
      else {
        ctx.fillStyle = '#8a5530';
        ctx.fillRect(x - 13, y - 22, 26, 22);
        ctx.fillStyle = '#ffe98a';
        ctx.fillRect(x - 5, y - 14, 10, 14);
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = WORLDS[act].glow * (0.8 + pulse * 0.4);
      ctx.drawImage(glow, x + 0.5 - 40, y - 40, 80, 64);
      // Motes rising through the light.
      ctx.fillStyle = '#fff3b8';
      for (let k = 0; k < 6; k++) {
        const up = (clock * 0.0065 + k / 6) % 1;
        ctx.globalAlpha = Math.sin(up * Math.PI) * 0.9;
        dot(ctx, x + 0.5 + (hash2(k, 5) - 0.5) * 11 + Math.sin(clock * 0.03 + k * 2) * 1.2, y - 2 - up * 20, 0.35 + hash2(k, 6) * 0.35);
      }
      ctx.restore();
    },
    drawHatches(ctx, clock) {
      if (def) levelHatches(def).forEach((h, n) => drawHatch(ctx, h, clock, n));
    },
    drawFront(ctx, clock) {
      if (act === 2) {
        // Snow, but none of it indoors.
        const bottom = chamber === null ? H : chamber - 14;
        for (let i = 0; i < 54; i++) {
          const near = hash2(i, 98);
          const y = (hash2(i, 97) * bottom + clock * (0.1 + near * 0.2)) % bottom;
          const x = (hash2(i, 99) * W + Math.sin(clock * 0.015 + i) * 7 + clock * 0.03 + W) % W;
          const r = 0.9 + near * 1.5;
          ctx.globalAlpha = (0.5 + near * 0.5) * Math.min(1, (bottom - y) / 10);
          ctx.drawImage(flake, x - r, y - r, r * 2, r * 2);
        }
        ctx.globalAlpha = 1;
      } else if (act === 0) {
        for (let i = 0; i < 3; i++) {
          const x = (hash2(i, 101) * W + clock * (0.1 + i * 0.03) + Math.sin(clock * 0.03 + i) * 9) % W;
          const y = 92 + i * 13 + Math.sin(clock * 0.045 + i * 2) * 10;
          const open = 0.25 + Math.abs(Math.sin(clock * 0.24 + i)) * 0.75;
          for (const [size, col] of [[1, ['#c9a98a', '#b06a12', '#b04a78'][i]], [0.8, ['#ffffff', '#ffc82e', '#ff9ac4'][i]]] as const) {
            ctx.fillStyle = col;
            for (const s of [-1, 1]) {
              ctx.beginPath();
              ctx.ellipse(x + s * open * 1.3, y - 0.8, 1.35 * open * size, 1.45 * size, s * 0.5, 0, TAU);
              ctx.ellipse(x + s * open, y + 0.9, 0.95 * open * size, 1 * size, -s * 0.4, 0, TAU);
              ctx.fill();
            }
          }
          ctx.fillStyle = '#3a2418';
          dot(ctx, x, y, 0.28, 1.4);
        }
      }
    }
  };
}
