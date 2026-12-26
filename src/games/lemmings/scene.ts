/**
 * The four worlds behind Critter Rescue's terrain, one per act: a summer
 * meadow, a canyon desert, a bright ice field and a castle at sunset.
 *
 * The backdrop and the plants are baked per level; only clouds, birds, snow,
 * flags, the crate's rotors and the door's glow are drawn live, all from one
 * clock the game hands in, which stands still under prefers-reduced-motion.
 * Nothing here is read by the rules.
 */
import { createStaticLayer } from '../engine';
import { AIR, EARTH } from './bitmap';
import { ART, hash2 } from './terrainArt';
import {
  actOf,
  levelHatches,
  EXIT_H,
  EXIT_HALF_W,
  HATCH_W,
  LEVELS,
  LEVEL_W as W,
  LEVEL_H as H,
  type Hatch,
  type LevelDef
} from './levels';

type Ctx = CanvasRenderingContext2D;

interface World {
  sky: [number, string][];
  cloud: string;
  cloudShade: string;
  /** Debris a spade throws, light and dark. */
  debris: [string, string];
  wall: string;
  wallShade: string;
}

export const WORLDS: World[] = [
  {
    sky: [[0, '#3fb2f2'], [0.5, '#9fe0fb'], [0.85, '#e9fbf3']],
    cloud: '#ffffff',
    cloudShade: '#cfeafa',
    debris: ['#c98a52', '#8a5530'],
    wall: '#c79b6c',
    wallShade: '#a97b50'
  },
  {
    sky: [[0, '#1fa9d6'], [0.45, '#8fdcdc'], [0.8, '#ffe9b4']],
    cloud: '#fff7e2',
    cloudShade: '#f7d9ae',
    debris: ['#f4b26c', '#c8623a'],
    wall: '#e8a878',
    wallShade: '#cf8455'
  },
  {
    sky: [[0, '#5aa9ec'], [0.5, '#b4dcfa'], [0.85, '#fbeefa']],
    cloud: '#ffffff',
    cloudShade: '#d3e2f6',
    debris: ['#e8f8ff', '#86cdf0'],
    wall: '#a9cdea',
    wallShade: '#86b3da'
  },
  {
    sky: [[0, '#6a4fb8'], [0.35, '#d86a9c'], [0.62, '#ff9d6a'], [0.85, '#ffd98a']],
    cloud: '#ffc1a0',
    cloudShade: '#d97fa0',
    debris: ['#dcae9c', '#8b6070'],
    wall: '#e0b3b4',
    wallShade: '#c08fa2'
  }
];

const TAU = Math.PI * 2;

function dot(c: Ctx, x: number, y: number, rx: number, ry = rx) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}

function shape(c: Ctx, fill: string, pts: number[]) {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
}

/** A ridge across the field; returns its height function for planting on. */
function ridge(c: Ctx, fill: string, base: number, amp: number, seed: number, wave = 1) {
  const at = (x: number) =>
    base -
    Math.sin(x * 0.019 * wave + seed) * amp * 0.55 -
    Math.sin(x * 0.047 * wave + seed * 2.3) * amp * 0.3 -
    Math.sin(x * 0.11 * wave + seed) * amp * 0.08;
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= W; x += 2) c.lineTo(x, at(x));
  c.lineTo(W, H);
  c.closePath();
  c.fill();
  return at;
}

function sun(c: Ctx, x: number, y: number, r: number, core: string, glow: string, reach: number) {
  const g = c.createRadialGradient(x, y, r * 0.6, x, y, reach);
  g.addColorStop(0, glow);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = core;
  dot(c, x, y, r);
}

// --- Backdrops ---------------------------------------------------------

function meadow(c: Ctx) {
  sun(c, 262, 32, 13, '#fff6b8', 'rgba(255,244,170,0.95)', 80);
  const rays = c.createRadialGradient(262, 32, 12, 262, 32, 170);
  rays.addColorStop(0, 'rgba(255,250,210,0.34)');
  rays.addColorStop(1, 'rgba(255,250,210,0)');
  c.fillStyle = rays;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.2;
    c.beginPath();
    c.moveTo(262, 32);
    c.lineTo(262 + Math.cos(a) * 180, 32 + Math.sin(a) * 180);
    c.lineTo(262 + Math.cos(a + 0.22) * 180, 32 + Math.sin(a + 0.22) * 180);
    c.fill();
  }
  ridge(c, '#a5dcec', 112, 34, 1.2);
  ridge(c, '#8fd6c4', 126, 26, 4.1);
  const far = ridge(c, '#92d98f', 142, 22, 0.4);
  // A patchwork of fields and hedges on the middle hill.
  for (let i = 0; i < 26; i++) {
    const x = i * 13 + hash2(i, 3) * 6;
    c.fillStyle = ['#a9e08a', '#c3e88c', '#7ecb84'][i % 3];
    dot(c, x, far(x) + 7 + hash2(i, 4) * 14, 8 + hash2(i, 5) * 6, 2.4);
  }
  for (let i = 0; i < 34; i++) {
    const x = hash2(i, 13) * W;
    const y = far(x) + 1;
    const r = 2.2 + hash2(i, 14) * 2.4;
    c.fillStyle = '#5fb673';
    dot(c, x, y - r * 0.6, r, r * 1.1);
    c.fillStyle = '#7ccb84';
    dot(c, x - r * 0.3, y - r, r * 0.55);
  }
  // A mill and two cottages, small and pale with distance.
  const mx = 104;
  const my = far(mx);
  shape(c, '#f5ecd6', [mx - 5, my + 3, mx - 3, my - 15, mx + 3, my - 15, mx + 5, my + 3]);
  shape(c, '#d9785f', [mx - 4.4, my - 14, mx, my - 20, mx + 4.4, my - 14]);
  c.strokeStyle = '#fffaf0';
  c.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const a = 0.5 + (i * Math.PI) / 2;
    c.beginPath();
    c.moveTo(mx, my - 14);
    c.lineTo(mx + Math.cos(a) * 11, my - 14 + Math.sin(a) * 11);
    c.stroke();
  }
  for (const hx of [196, 211]) {
    const hy = far(hx) + 5;
    c.fillStyle = '#fbf3df';
    c.fillRect(hx - 5, hy - 6, 10, 7);
    shape(c, '#e58a63', [hx - 6.5, hy - 5.5, hx - 3, hy - 11, hx + 3, hy - 11, hx + 6.5, hy - 5.5]);
    c.fillStyle = '#7ea9b8';
    c.fillRect(hx - 3, hy - 4, 2, 2.4);
    c.fillRect(hx + 1, hy - 4, 2, 2.4);
  }
  const near = ridge(c, '#79cc72', 164, 18, 2.6);
  for (let i = 0; i < 60; i++) {
    const x = hash2(i, 23) * W;
    c.fillStyle = i % 3 ? '#8bd97c' : '#f8f3a0';
    dot(c, x, near(x) + 3 + hash2(i, 24) * 24, i % 3 ? 3.4 : 0.8, i % 3 ? 0.9 : 0.8);
  }
  for (let i = 0; i < 7; i++) {
    const x = 14 + i * 48 + hash2(i, 25) * 18;
    const y = near(x) + 3;
    c.fillStyle = '#9b7a55';
    c.fillRect(x - 0.9, y - 9, 1.8, 10);
    c.fillStyle = '#4fae68';
    dot(c, x, y - 13, 6.5, 7);
    c.fillStyle = '#6cc67a';
    dot(c, x - 1.6, y - 15, 4, 4.2);
  }
}

function mesa(c: Ctx, x: number, y: number, w: number, h: number, top: string, body: string, dark: string) {
  shape(c, body, [x, y, x + w * 0.09, y - h * 0.5, x + w * 0.13, y - h, x + w * 0.87, y - h, x + w * 0.9, y - h * 0.5, x + w, y]);
  shape(c, dark, [x + w * 0.62, y - h, x + w * 0.87, y - h, x + w * 0.9, y - h * 0.5, x + w, y, x + w * 0.7, y]);
  c.fillStyle = top;
  c.fillRect(x + w * 0.13, y - h, w * 0.74, 2);
  c.fillRect(x + w * 0.11, y - h * 0.66, w * 0.78, 1.4);
  c.fillRect(x + w * 0.09, y - h * 0.4, w * 0.8, 1);
}

function desert(c: Ctx) {
  sun(c, 62, 36, 14, '#fffbe0', 'rgba(255,246,190,0.95)', 95);
  mesa(c, 176, 140, 74, 60, '#fbd3ac', '#f2b893', '#e3a284');
  mesa(c, 20, 142, 58, 36, '#fbd3ac', '#f4c09a', '#e6aa88');
  mesa(c, 262, 142, 70, 42, '#f8caa0', '#efb088', '#dd9a7a');
  ridge(c, '#f6c98e', 142, 14, 1.4);
  mesa(c, 92, 156, 44, 44, '#f9c48e', '#e99a68', '#d27f58');
  // Tents and a palm pool, the crowd's distant neighbours.
  const mid = ridge(c, '#f8d596', 154, 16, 3.3);
  for (const [tx, col] of [[218, '#e8654f'], [236, '#3fa9a5']] as const) {
    const ty = mid(tx) + 2;
    shape(c, col, [tx - 9, ty, tx, ty - 11, tx + 9, ty]);
    shape(c, 'rgba(255,255,255,0.4)', [tx - 5, ty, tx, ty - 11, tx - 2, ty]);
    shape(c, '#7a3a3a', [tx + 0.5, ty, tx + 2, ty - 6, tx + 4, ty]);
  }
  for (const px of [150, 159, 168]) {
    const py = mid(px) + 2;
    c.strokeStyle = '#a87448';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(px, py);
    c.quadraticCurveTo(px + 2, py - 9, px + 1, py - 16);
    c.stroke();
    c.strokeStyle = '#5dae70';
    c.lineWidth = 1.7;
    for (let i = 0; i < 6; i++) {
      const a = Math.PI + (i / 5) * Math.PI;
      c.beginPath();
      c.moveTo(px + 1, py - 16);
      c.quadraticCurveTo(px + 1 + Math.cos(a) * 6, py - 20 + Math.sin(a) * 2, px + 1 + Math.cos(a) * 9, py - 13 + Math.sin(a) * 4);
      c.stroke();
    }
  }
  const near = ridge(c, '#fbe0a6', 172, 18, 5.2);
  c.strokeStyle = 'rgba(226,170,102,0.55)';
  c.lineWidth = 0.8;
  for (let j = 0; j < 7; j++) {
    c.beginPath();
    for (let x = 0; x <= W; x += 4) c.lineTo(x, near(x) + 4 + j * 5 + Math.sin(x * 0.09 + j) * 1.1);
    c.stroke();
  }
  for (const [x, s] of [[36, 1], [118, 0.75], [204, 0.9], [298, 1.15]]) {
    const y = near(x) + 4;
    c.strokeStyle = '#6fae76';
    c.lineCap = 'round';
    c.lineWidth = 4 * s;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y - 19 * s);
    c.stroke();
    c.lineWidth = 2.8 * s;
    c.beginPath();
    c.moveTo(x, y - 8 * s);
    c.lineTo(x - 6 * s, y - 8 * s);
    c.lineTo(x - 6 * s, y - 14 * s);
    c.moveTo(x, y - 6 * s);
    c.lineTo(x + 6 * s, y - 6 * s);
    c.lineTo(x + 6 * s, y - 11 * s);
    c.stroke();
    c.strokeStyle = 'rgba(226,248,190,0.6)';
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(x - s, y - 2);
    c.lineTo(x - s, y - 18 * s);
    c.stroke();
  }
}

function peak(c: Ctx, x: number, y: number, w: number, h: number, body: string, dark: string) {
  shape(c, body, [x - w, y, x, y - h, x + w, y]);
  shape(c, dark, [x + w * 0.12, y, x, y - h, x + w, y]);
  shape(c, '#ffffff', [
    x - w * 0.42, y - h * 0.58, x, y - h, x + w * 0.42, y - h * 0.58,
    x + w * 0.24, y - h * 0.66, x + w * 0.1, y - h * 0.5, x - w * 0.06, y - h * 0.66, x - w * 0.22, y - h * 0.5
  ]);
}

function pine(c: Ctx, x: number, y: number, s: number) {
  c.fillStyle = '#8d7a86';
  c.fillRect(x - 0.7 * s, y - 3 * s, 1.4 * s, 3 * s);
  for (let i = 0; i < 3; i++) {
    const yy = y - (2 + i * 4.5) * s;
    const w = (6.5 - i * 1.6) * s;
    shape(c, '#5d9fae', [x - w, yy, x, yy - 7.5 * s, x + w, yy]);
    shape(c, '#f4fbff', [x - w * 0.62, yy - 2.9 * s, x, yy - 7.5 * s, x + w * 0.62, yy - 2.9 * s, x + w * 0.2, yy - 3.7 * s, x - w * 0.2, yy - 2.4 * s]);
  }
}

function icefield(c: Ctx) {
  sun(c, 232, 40, 11, '#ffffff', 'rgba(255,250,240,0.95)', 85);
  // A daylight aurora, just a wash.
  for (let i = 0; i < 3; i++) {
    c.fillStyle = ['rgba(140,255,214,0.16)', 'rgba(190,170,255,0.16)', 'rgba(255,190,230,0.14)'][i];
    c.beginPath();
    for (let x = 0; x <= W; x += 5) c.lineTo(x, 20 + i * 11 + Math.sin(x * 0.03 + i) * 9);
    for (let x = W; x >= 0; x -= 5) c.lineTo(x, 36 + i * 11 + Math.sin(x * 0.03 + i + 0.5) * 11);
    c.fill();
  }
  peak(c, 62, 144, 66, 82, '#a9c7ee', '#8fb2e2');
  peak(c, 252, 146, 78, 70, '#adcbf0', '#94b7e5');
  peak(c, 146, 146, 58, 58, '#bcd6f5', '#a3c4ec');
  ridge(c, '#d9ebfb', 140, 10, 2.2);
  // A frozen lake with the sun on it.
  c.fillStyle = '#b6e4f7';
  dot(c, 214, 150, 64, 7);
  c.fillStyle = '#e6f9ff';
  dot(c, 226, 148.5, 26, 1.4);
  dot(c, 196, 152, 14, 0.8);
  const mid = ridge(c, '#eef7ff', 162, 14, 0.7);
  for (let i = 0; i < 20; i++) {
    const x = hash2(i, 33) * W;
    pine(c, x, mid(x) + 2, 0.7 + hash2(i, 34) * 0.4);
  }
  const near = ridge(c, '#dcecfb', 176, 12, 3.8);
  for (let i = 0; i < 7; i++) {
    const x = 22 + i * 46 + hash2(i, 35) * 20;
    pine(c, x, near(x) + 3, 1.25);
  }
}

function tower(c: Ctx, x: number, y: number, w: number, h: number, body: string, dark: string, roof: string) {
  c.fillStyle = body;
  c.fillRect(x - w / 2, y - h, w, h);
  c.fillStyle = dark;
  c.fillRect(x + w * 0.12, y - h, w * 0.38, h);
  c.fillStyle = body;
  for (let i = 0; i < 3; i++) c.fillRect(x - w / 2 - 1 + i * ((w + 2) / 2.6), y - h - 3, w / 4, 3.4);
  shape(c, roof, [x - w * 0.62, y - h - 2, x, y - h - w * 1.3, x + w * 0.62, y - h - 2]);
  shape(c, 'rgba(60,20,60,0.22)', [x + w * 0.1, y - h - 2, x, y - h - w * 1.3, x + w * 0.62, y - h - 2]);
}

const CASTLE_FLAGS: [number, number][] = [
  [196, 53],
  [230, 38],
  [262, 57]
];

function castle(c: Ctx) {
  sun(c, 92, 112, 21, '#fff3bc', 'rgba(255,232,150,0.95)', 130);
  // Long bars of cloud across the low sun.
  for (let i = 0; i < 11; i++) {
    const y = 58 + i * 7 + hash2(i, 43) * 4;
    c.fillStyle = i % 2 ? 'rgba(255,206,160,0.5)' : 'rgba(196,92,150,0.28)';
    dot(c, hash2(i, 41) * W, y, 34 + hash2(i, 42) * 46, 1.6);
  }
  ridge(c, '#f5b1a4', 134, 18, 2.4);
  ridge(c, '#eb9fa6', 146, 16, 5.6);
  const y = 152;
  const body = '#e3b3c0';
  const dark = '#cb98b2';
  const roof = '#ee7c80';
  tower(c, 262, y, 15, 74, body, dark, roof);
  tower(c, 196, y, 15, 78, body, dark, roof);
  tower(c, 230, y, 21, 84, '#efc3c8', '#d5a2b8', roof);
  c.fillStyle = body;
  c.fillRect(180, y - 42, 98, 44);
  for (let i = 0; i < 11; i++) c.fillRect(180 + i * 9.2, y - 46, 5, 5);
  c.fillStyle = dark;
  c.fillRect(180, y - 32, 98, 1.5);
  // Lamplit windows and the gate.
  c.fillStyle = '#fff0a6';
  for (let i = 0; i < 16; i++) {
    const wx = 186 + (i % 8) * 11.6;
    if (hash2(i, 44) > 0.3) c.fillRect(wx, y - 27 + Math.floor(i / 8) * 11, 2, 4);
  }
  for (const [tx, ty] of [[196, 64], [230, 72], [262, 60], [230, 58], [196, 50]]) c.fillRect(tx - 1.2, y - ty, 2.4, 5);
  c.fillStyle = '#a56a92';
  c.beginPath();
  c.arc(230, y - 9, 6, Math.PI, 0);
  c.lineTo(236, y + 2);
  c.lineTo(224, y + 2);
  c.fill();
  const mid = ridge(c, '#dc93a6', 164, 14, 1.1);
  for (let i = 0; i < 22; i++) {
    const x = hash2(i, 46) * W;
    const r = 2.4 + hash2(i, 47) * 3;
    c.fillStyle = '#c77f9e';
    dot(c, x, mid(x) - r * 0.4, r, r * 1.2);
  }
  ridge(c, '#cb84a2', 180, 12, 4.4);
}

const BACKDROPS = [meadow, desert, icefield, castle];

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

/** A sealed chamber's back wall, pierced by arches so daylight still gets in. */
function chamberWall(c: Ctx, world: World, act: number, top: number, floor: number) {
  const h = floor - top;
  const arches: [number, number][] = [];
  for (let x = 32; x < W; x += 64) arches.push([x, act === 3 ? 19 : 17 + hash2(x, act) * 6]);
  const spring = top + h * 0.42;
  const trace = (grow: number) => {
    for (const [x, hw] of arches) {
      const r = hw + grow;
      c.moveTo(x + r, floor);
      c.lineTo(x + r, spring);
      c.ellipse(x, spring, r, h * 0.3 + grow, 0, 0, Math.PI, true);
      c.lineTo(x - r, floor);
      c.closePath();
    }
  };
  c.fillStyle = world.wall;
  c.beginPath();
  c.rect(0, top, W, h);
  trace(0);
  c.fill('evenodd');
  c.strokeStyle = world.wallShade;
  c.lineWidth = 2;
  c.beginPath();
  trace(0.8);
  c.stroke();
  // Courses, so the wall reads as built or bedded rather than flat.
  c.fillStyle = world.wallShade;
  for (let i = 0; i <= arches.length; i++) {
    for (let j = 0; j * 6 + 4 < h; j++) {
      const w = 4 + hash2(i, j + 5) * 6;
      c.fillRect(i * 64 - w / 2 + (hash2(i, j) - 0.5) * 7, top + 5 + j * 6, w, 0.8);
    }
  }
  const shade = c.createLinearGradient(0, top, 0, top + 12);
  shade.addColorStop(0, 'rgba(40,16,40,0.42)');
  shade.addColorStop(1, 'rgba(40,16,40,0)');
  c.fillStyle = shade;
  c.fillRect(0, top, W, 12);
}

// --- Plants and ornaments on the authored ground -----------------------

type Plant = (c: Ctx, r: number) => void;

const stem = (c: Ctx, col: string, h: number, lean: number) => {
  c.strokeStyle = col;
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(0, 0.5);
  c.quadraticCurveTo(0, -h * 0.5, lean, -h);
  c.stroke();
};

const flower =
  (petal: string, heart: string): Plant =>
  (c, r) => {
    const h = 3.5 + r * 2.5;
    const l = (r - 0.5) * 2;
    stem(c, '#3f9a44', h, l);
    c.fillStyle = '#4fb04e';
    dot(c, 1, -h * 0.4, 1.2, 0.6);
    c.fillStyle = petal;
    for (let i = 0; i < 5; i++) dot(c, l + Math.cos((i / 5) * TAU) * 1.15, -h + Math.sin((i / 5) * TAU) * 1.15, 0.85);
    c.fillStyle = heart;
    dot(c, l, -h, 0.75);
  };

const toadstool: Plant = (c, r) => {
  c.fillStyle = '#fff4de';
  c.fillRect(-0.9, -3, 1.8, 3.4);
  c.fillStyle = r > 0.4 ? '#ef5146' : '#f2a03c';
  c.beginPath();
  c.ellipse(0, -2.8, 3.2, 2.7, 0, Math.PI, 0);
  c.fill();
  c.fillStyle = '#fffaf0';
  dot(c, -1.3, -4, 0.55);
  dot(c, 0.9, -4.5, 0.5);
  dot(c, 1.9, -3.4, 0.35);
};

const bush: Plant = (c, r) => {
  c.fillStyle = '#3f9e50';
  dot(c, -2.4, -1.6, 2.8, 2.3);
  dot(c, 2.4, -1.6, 2.8, 2.2);
  dot(c, 0, -2.8, 3.2, 2.9);
  c.fillStyle = '#67c565';
  dot(c, -0.9, -4, 1.7, 1.2);
  c.fillStyle = r > 0.5 ? '#ffd84a' : '#fff';
  for (let i = 0; i < 4; i++) dot(c, (hash2(i, r * 50) - 0.5) * 7, -1 - hash2(i, 2) * 3.4, 0.5);
};

const cactus: Plant = (c, r) => {
  const h = 4.5 + r * 2.5;
  c.lineCap = 'round';
  for (const pass of [0, 1]) {
    c.strokeStyle = pass ? '#4cab62' : '#2c7347';
    c.lineWidth = pass ? 2.1 : 3;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -h);
    c.moveTo(0, -2);
    c.lineTo(2.7, -2.4);
    c.lineTo(2.7, -4.2);
    c.stroke();
  }
  c.fillStyle = '#ff86a8';
  dot(c, 0, -h - 1.2, 1, 0.8);
};

const skull: Plant = c => {
  c.fillStyle = '#fffaea';
  dot(c, 0, -1.9, 2.4, 1.8);
  c.fillRect(0.6, -1.6, 2.4, 1.6);
  c.strokeStyle = '#efe0be';
  c.lineWidth = 0.9;
  c.beginPath();
  c.moveTo(-1, -3.4);
  c.quadraticCurveTo(-4, -4, -3.8, -6);
  c.moveTo(1, -3.5);
  c.quadraticCurveTo(3.5, -4.2, 3.6, -6);
  c.stroke();
  c.fillStyle = '#6b4536';
  dot(c, 0.4, -2, 0.6);
};

const scrub: Plant = (c, r) => {
  c.strokeStyle = r > 0.5 ? '#b69a48' : '#93a052';
  c.lineWidth = 0.8;
  for (let i = -2; i <= 2; i++) {
    c.beginPath();
    c.moveTo(0, 0.4);
    c.quadraticCurveTo(i * 0.9, -2.5, i * 1.9, -4.8 + Math.abs(i));
    c.stroke();
  }
};

const rocks =
  (a: string, b: string, cap?: string): Plant =>
  (c, r) => {
    c.fillStyle = b;
    dot(c, 1.6, -0.8, 2.4, 1.7);
    c.fillStyle = a;
    dot(c, -1, -1.2, 2.7, 2.1);
    if (cap) {
      c.fillStyle = cap;
      dot(c, -1.2, -2.5, 2.1, 0.9);
      dot(c, 1.9, -2, 1.5 + r * 0.4, 0.6);
    }
  };

const crystal: Plant = (c, r) => {
  for (const [x, h, w] of [[-2, 3.6, 1.1], [1.8, 4.4, 1.2], [0, 6 + r * 1.6, 1.5]]) {
    shape(c, '#5fb7ea', [x - w, 0.4, x - w, -h + 1.4, x, -h, x + w, -h + 1.4, x + w, 0.4]);
    shape(c, '#d8f4ff', [x - w, 0.4, x - w, -h + 1.4, x, -h, x - 0.2, 0.4]);
  }
};

const sapling: Plant = c => {
  for (let i = 0; i < 3; i++) {
    const y = -0.6 - i * 2;
    const w = 3 - i * 0.7;
    shape(c, '#2f8f86', [-w, y, 0, y - 3.4, w, y]);
    shape(c, '#ffffff', [-w * 0.6, y - 1.3, 0, y - 3.4, w * 0.6, y - 1.3, 0, y - 1.8]);
  }
};

const lantern: Plant = c => {
  c.fillStyle = '#4c3550';
  c.fillRect(-0.45, -5, 0.9, 5.4);
  c.fillRect(-1.7, -8.4, 3.4, 0.8);
  c.fillRect(-1.4, -5, 2.8, 0.7);
  c.fillStyle = '#ffd35c';
  c.fillRect(-1.2, -7.6, 2.4, 2.7);
  c.fillStyle = '#fff7d0';
  c.fillRect(-0.5, -7.2, 1, 1.8);
};

const barrel: Plant = c => {
  c.fillStyle = '#7b4a32';
  c.fillRect(-2.3, -5, 4.6, 5.3);
  c.fillStyle = '#b87446';
  c.fillRect(-1.9, -5, 2.6, 5);
  c.fillStyle = '#e6c06a';
  c.fillRect(-2.4, -4.3, 4.8, 0.7);
  c.fillRect(-2.4, -1.5, 4.8, 0.7);
};

const PLANTS: Plant[][] = [
  [flower('#ffffff', '#ffc62e'), bush, flower('#ffe14d', '#f08a24'), toadstool, flower('#ff6b57', '#5b2230'), flower('#ffffff', '#ffc62e')],
  [scrub, cactus, rocks('#f6bd80', '#d98952'), scrub, skull, cactus],
  [crystal, sapling, rocks('#a7c4dc', '#86a8c6', '#ffffff'), sapling, rocks('#a7c4dc', '#86a8c6', '#ffffff')],
  [lantern, rocks('#c39aa0', '#997085'), barrel, flower('#ffd0e0', '#ffb03a'), lantern]
];

interface Planted {
  x: number;
  y: number;
  r: number;
  plant: Plant;
}

/** Scatters plants on open authored ground, clear of the doors and hatches. */
function plantLevel(act: number, def: LevelDef, cells: Uint8Array): Planted[] {
  const out: Planted[] = [];
  const kinds = PLANTS[act];
  for (let y = 9; y < H; y++) {
    let x = 7 + Math.floor(hash2(y, act + 5) * 9);
    while (x < W - 7) {
      let clear = true;
      for (let k = -3; k <= 3 && clear; k++) {
        clear = cells[y * W + x + k] === EARTH && cells[(y - 1) * W + x + k] === AIR && cells[(y - 8) * W + x + k] === AIR;
      }
      const atDoor = Math.abs(x - def.exit.x) < 17 && Math.abs(y - def.exit.y) < 6;
      if (!clear || atDoor) {
        x += 3;
        continue;
      }
      const r = hash2(x, y + act * 9);
      out.push({ x, y, r, plant: kinds[Math.floor(hash2(x + 40, y) * kinds.length)] });
      x += 11 + Math.floor(r * 22);
    }
  }
  return out;
}

/** Offscreen canvas at the art scale, already scaled to level units. */
function sprite(w: number, h: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w * ART;
  canvas.height = h * ART;
  const c = canvas.getContext('2d');
  if (c) {
    c.scale(ART, ART);
    paint(c);
  }
  return canvas;
}

const cloudSize = (n: number) => 0.55 + hash2(n, 91) * 0.5;

/** One cloud, baked at the size it is drawn so the blit never resamples. */
const cloudSprite = (world: World, n: number) =>
  sprite(Math.ceil(64 * cloudSize(n)), Math.ceil(26 * cloudSize(n)), c => {
    c.scale(cloudSize(n), cloudSize(n));
    const puffs: [number, number, number][] = [[14, 17, 7], [25, 12, 9], [38, 13, 8], [49, 17, 6.5], [31, 18, 8]];
    c.fillStyle = world.cloudShade;
    for (const [x, y, r] of puffs) dot(c, x + (hash2(n, x) - 0.5) * 5, y + 2, r, r * 0.8);
    c.fillStyle = world.cloud;
    for (const [x, y, r] of puffs) dot(c, x + (hash2(n, x) - 0.5) * 5, y, r, r * 0.8);
  });

/** Cells a plant covers: x0, y0, x1, y1. */
type PlantBox = [number, number, number, number];

export interface Scene {
  load(level: number, cells: Uint8Array): void;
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
  let clouds: HTMLCanvasElement[] = [];
  let cloudAct = -1;

  const back = createStaticLayer(W, H, c => {
    const world = WORLDS[act];
    const sky = c.createLinearGradient(0, 0, 0, H);
    for (const [at, col] of world.sky) sky.addColorStop(at, col);
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H);
    // Every other level looks the other way, so an act is not one view.
    c.save();
    if (level % 2) {
      c.translate(W, 0);
      c.scale(-1, 1);
    }
    BACKDROPS[act](c);
    c.restore();
    // Dusk gathers in a bottomless drop, from the lip down.
    for (const { x, w, lip } of pits) {
      const gloom = c.createLinearGradient(0, lip, 0, H);
      gloom.addColorStop(0, 'rgba(38,14,52,0)');
      gloom.addColorStop(1, 'rgba(38,14,52,0.8)');
      c.fillStyle = gloom;
      c.fillRect(x, lip, w, H - lip);
    }
    if (chamber !== null) chamberWall(c, world, act, chamber, floor);
  });

  const plantCanvas = sprite(W, H, () => {});
  const plantCtx = plantCanvas.getContext('2d');

  const glow = sprite(72, 56, c => {
    const g = c.createRadialGradient(36, 30, 3, 36, 30, 27);
    g.addColorStop(0, 'rgba(255,250,190,0.95)');
    g.addColorStop(0.5, 'rgba(190,255,150,0.45)');
    g.addColorStop(1, 'rgba(190,255,150,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 72, 56);
  });

  /** The door's doorway: always the same bright arch, whatever house it is in. */
  function doorway(c: Ctx, x: number, y: number) {
    const arch = (hw: number, h: number) => {
      c.beginPath();
      c.moveTo(x - hw, y);
      c.lineTo(x - hw, y - h + hw);
      c.arc(x, y - h + hw, hw, Math.PI, 0);
      c.lineTo(x + hw, y);
      c.closePath();
      c.fill();
    };
    c.fillStyle = '#2c4a1e';
    arch(7.2, 17.6);
    c.fillStyle = '#7fdc4c';
    arch(6.2, 16.4);
    c.fillStyle = '#d8ff8e';
    arch(4.6, 13.6);
    c.fillStyle = '#fffde0';
    arch(2.9, 10);
  }

  const houses = [
    // A hollow stump with a mossy cap.
    (c: Ctx, x: number, y: number) => {
      shape(c, '#6e4024', [x - 13, y + 1, x - 10, y - 5, x - 9.5, y - 18, x + 9.5, y - 18, x + 10, y - 5, x + 13, y + 1]);
      shape(c, '#a4683c', [x - 11, y + 1, x - 8.8, y - 5, x - 8.5, y - 18, x + 4, y - 18, x + 6, y + 1]);
      c.fillStyle = '#6e4024';
      for (const d of [-7.8, 8.2]) c.fillRect(x + d, y - 15, 0.7, 9);
      c.fillStyle = '#3f9a44';
      dot(c, x, y - 18.4, 12, 3.6);
      c.fillStyle = '#74cf56';
      dot(c, x - 1, y - 19.4, 10, 2.3);
    },
    // A clay house with beam ends.
    (c: Ctx, x: number, y: number) => {
      shape(c, '#9c4f32', [x - 13, y + 1, x - 11, y - 19, x + 11, y - 19, x + 13, y + 1]);
      shape(c, '#f0b070', [x - 11.8, y + 1, x - 10, y - 18, x + 6, y - 18, x + 8, y + 1]);
      c.fillStyle = '#fbd9a2';
      c.fillRect(x - 12.5, y - 21, 25, 3.4);
      c.fillStyle = '#7a3c28';
      for (let i = 0; i < 5; i++) c.fillRect(x - 10 + i * 4.6, y - 17.2, 1.6, 1.4);
    },
    // An igloo.
    (c: Ctx, x: number, y: number) => {
      c.fillStyle = '#6ea6cf';
      c.beginPath();
      c.ellipse(x, y + 1, 14.4, 22, 0, Math.PI, 0);
      c.fill();
      c.fillStyle = '#f2fbff';
      c.beginPath();
      c.ellipse(x - 0.6, y + 1, 13, 20.8, 0, Math.PI, 0);
      c.fill();
      c.strokeStyle = '#a9cfe8';
      c.lineWidth = 0.8;
      c.beginPath();
      for (const k of [5, 10, 15]) {
        const hw = 13 * Math.sqrt(1 - (k / 21) ** 2);
        c.moveTo(x - hw, y - k);
        c.lineTo(x + hw, y - k);
        for (const s of [-1, 1]) {
          c.moveTo(x + s * (9 - k * 0.12), y - k);
          c.lineTo(x + s * (9 - k * 0.12), y - k + 5);
        }
      }
      c.stroke();
    },
    // A gatehouse.
    (c: Ctx, x: number, y: number) => {
      c.fillStyle = '#5a3a58';
      c.fillRect(x - 13, y - 19, 26, 20);
      c.fillStyle = '#d9a59a';
      c.fillRect(x - 12, y - 18, 20, 19);
      c.fillStyle = '#b98088';
      for (let i = 0; i < 6; i++) c.fillRect(x - 12 + (i % 2) * 17, y - 16 + i * 3, 3.6, 0.8);
      for (let i = 0; i < 5; i++) {
        c.fillStyle = '#5a3a58';
        c.fillRect(x - 13 + i * 5.5, y - 22, 4, 4);
        c.fillStyle = '#f0c2ac';
        c.fillRect(x - 12.4 + i * 5.5, y - 21.4, 2.6, 3.4);
      }
    }
  ];

  const doors = houses.map(house =>
    sprite(32, 26, c => {
      house(c, 16, 24);
      doorway(c, 16, 25);
    })
  );

  /** The flying crate, without its rotors. */
  const crate = sprite(HATCH_W + 8, 14, c => {
    const w = HATCH_W + 4;
    c.fillStyle = '#5d3520';
    c.fillRect(2, 1.4, w, 9);
    c.fillStyle = '#d18a4c';
    c.fillRect(3, 2.4, w - 2, 7);
    c.fillStyle = '#eab06c';
    c.fillRect(3, 2.4, w - 2, 1.4);
    c.fillStyle = '#96582e';
    for (let i = 1; i < 5; i++) c.fillRect(3 + i * 4.6, 2.4, 0.7, 7);
    c.fillStyle = '#8fa3b8';
    for (const x of [2, w - 0.8]) c.fillRect(x, 1.4, 2.8, 9);
    c.fillStyle = '#eef5fb';
    for (const x of [2.9, w + 0.1]) for (const y of [3, 8]) c.fillRect(x, y, 0.9, 0.9);
    // The rescue badge: a critter's head and its two antennae.
    c.fillStyle = '#fff3cf';
    dot(c, 14, 6.2, 3, 2.6);
    c.fillStyle = '#b0309a';
    dot(c, 14, 6.8, 1.7, 1.5);
    c.fillRect(12.6, 4.2, 0.6, 2);
    c.fillRect(14.8, 4.2, 0.6, 2);
  });

  function drawHatch(ctx: Ctx, h: Hatch, clock: number, n: number) {
    const { x } = h;
    const bob = Math.sin(clock * 0.05 + n * 2) * 0.5;
    const top = h.y - 13 + bob;
    // Rotors: a mast, and a blade whose width beats with the clock.
    for (const s of [-1, 1]) {
      const rx = x + s * 7.5;
      ctx.fillStyle = '#4a5568';
      ctx.fillRect(rx - 0.5, top - 1.6, 1, 3.4);
      const beat = Math.abs(Math.cos(clock * 0.55 + s));
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      dot(ctx, rx, top - 1.6, 6.4, 1.1);
      ctx.fillStyle = '#e5484d';
      ctx.fillRect(rx - 1 - beat * 5, top - 2.1, 2 + beat * 10, 1);
    }
    ctx.drawImage(crate, x - HATCH_W / 2 - 4, top, HATCH_W + 8, 14);
    // The trapdoor's two leaves, hanging open.
    for (const s of [-1, 1]) {
      const hx = x + s * (HATCH_W / 2 - 1);
      shape(ctx, '#5d3520', [hx - 0.9, top + 10, hx + 0.9, top + 10, hx + s * 2 + 0.9, top + 15.6, hx + s * 2 - 0.9, top + 15.6]);
      shape(ctx, '#eab06c', [hx - 0.4, top + 10, hx + 0.4, top + 10, hx + s * 2 + 0.3, top + 15, hx + s * 2 - 0.5, top + 15]);
    }
    ctx.fillStyle = '#2b1712';
    ctx.fillRect(x - HATCH_W / 2 + 1, top + 9.4, HATCH_W - 2, 1.4);
  }

  function drawSheet() {
    if (!plantCtx) return;
    plantCtx.clearRect(0, 0, W, H);
    for (const p of standing) {
      plantCtx.save();
      plantCtx.translate(p.x + 0.5, p.y);
      if (p.r > 0.5) plantCtx.scale(-1, 1);
      p.plant(plantCtx, p.r);
      plantCtx.restore();
    }
  }

  return {
    plants: plantCanvas,
    load(nextLevel, cells) {
      level = nextLevel;
      act = actOf(level);
      def = LEVELS[level];
      chamber = chamberTop(cells);
      if (chamber !== null) {
        // The wall runs to the chamber's lowest floor, not to a plinth's top.
        floor = H;
        while (floor > chamber && cells[(floor - 1) * W + 120] !== AIR) floor--;
      }
      if (act !== cloudAct) {
        clouds = [0, 1, 2, 3, 4].map(n => cloudSprite(WORLDS[act], n));
        cloudAct = act;
      }
      standing = plantLevel(act, def, cells);
      pits = findPits(cells);
      back.rebuild();
      drawSheet();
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
      return gone.map(p => [p.x - 8, p.y - 12, p.x + 9, p.y + 2]);
    },
    rebuild: back.rebuild,
    drawBack(ctx, clock) {
      back.draw(ctx);
      const span = W + 70;
      for (let i = 0; i < 5; i++) {
        const x = ((hash2(i, 92 + level) * span + clock * (0.03 + cloudSize(i) * 0.05)) % span) - 66;
        const y = 6 + Math.round(hash2(i, 193 + level) * 46);
        ctx.drawImage(clouds[i], Math.round(x * ART) / ART, y, clouds[i].width / ART, clouds[i].height / ART);
      }
      // Birds: gulls over the meadow, kites over the desert, geese, rooks.
      ctx.strokeStyle = act === 3 ? '#5b3566' : act === 1 ? '#8a5a48' : '#4f7f9c';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const bx = ((hash2(i, 95) * 60 + i * 9 + clock * 0.17) % (W + 80)) - 40;
        const by = 34 + i * 4 + Math.sin(clock * 0.02 + i) * 4;
        const flap = Math.sin(clock * 0.16 + i * 1.7) * 1.5;
        ctx.moveTo(bx - 3, by - flap);
        ctx.quadraticCurveTo(bx - 1.2, by - 1, bx, by);
        ctx.quadraticCurveTo(bx + 1.2, by - 1, bx + 3, by - flap);
      }
      ctx.stroke();
      if (act === 3) {
        ctx.fillStyle = '#ffe07a';
        for (const [x, fy] of CASTLE_FLAGS) {
          const fx = level % 2 ? W - x : x;
          const w = Math.sin(clock * 0.09 + fx);
          ctx.beginPath();
          ctx.moveTo(fx, fy - 6);
          ctx.quadraticCurveTo(fx + 4, fy - 7 + w, fx + 9, fy - 4 + w);
          ctx.quadraticCurveTo(fx + 4, fy - 3 + w, fx, fy - 2.4);
          ctx.fill();
        }
      }
    },
    drawExit(ctx, clock) {
      if (!def) return;
      const { x } = def.exit;
      const y = def.exit.y + 1;
      const pulse = 0.5 + 0.5 * Math.sin(clock * 0.07);
      ctx.globalAlpha = 0.6 + pulse * 0.4;
      ctx.drawImage(glow, x - 36, y - 38, 72, 56);
      ctx.globalAlpha = 1;
      ctx.drawImage(doors[act], x - 16, y - 25, 32, 26);
      // Motes rising through the light.
      ctx.fillStyle = '#ffffff';
      for (let k = 0; k < 3; k++) {
        const up = (clock * 0.22 + k * 4.6) % 14;
        ctx.globalAlpha = 1 - up / 14;
        dot(ctx, x - 3 + k * 3 + Math.sin(clock * 0.05 + k * 2) * 0.8, y - 1 - up, 0.6);
      }
      ctx.globalAlpha = 1;
      // Two pennants mark the door from across the field.
      const w = Math.sin(clock * 0.1);
      for (const s of [-1, 1]) {
        const px = x + s * (EXIT_HALF_W + 7);
        ctx.fillStyle = '#6b4a2e';
        ctx.fillRect(px - 0.4, y - EXIT_H, 0.8, EXIT_H);
        ctx.fillStyle = s < 0 ? '#ff5a4e' : '#ffcf33';
        ctx.beginPath();
        ctx.moveTo(px, y - EXIT_H);
        ctx.quadraticCurveTo(px + s * 3, y - EXIT_H + w * 0.8, px + s * 7, y - EXIT_H + 2.6 + w * 0.8);
        ctx.quadraticCurveTo(px + s * 3, y - EXIT_H + 4 + w * 0.8, px, y - EXIT_H + 5);
        ctx.fill();
      }
    },
    drawHatches(ctx, clock) {
      if (def) levelHatches(def).forEach((h, n) => drawHatch(ctx, h, clock, n));
    },
    drawFront(ctx, clock) {
      if (act === 2) {
        // Snow, but none of it indoors.
        const bottom = chamber === null ? H : chamber - 14;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        for (let i = 0; i < 46; i++) {
          const y = (hash2(i, 97) * bottom + clock * (0.12 + hash2(i, 98) * 0.16)) % bottom;
          const x = (hash2(i, 99) * W + Math.sin(clock * 0.015 + i) * 7 + W) % W;
          const r = 0.45 + hash2(i, 96) * 0.55;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, TAU);
        }
        ctx.fill();
      } else if (act === 0) {
        // A pair of butterflies.
        for (let i = 0; i < 3; i++) {
          const bx = (hash2(i, 101) * W + clock * (0.1 + i * 0.03) + Math.sin(clock * 0.03 + i) * 9) % W;
          const by = 92 + i * 13 + Math.sin(clock * 0.045 + i * 2) * 10;
          const wing = 0.4 + Math.abs(Math.sin(clock * 0.24 + i)) * 1.3;
          ctx.fillStyle = ['#ffffff', '#ffd23f', '#ff9ec7'][i];
          dot(ctx, bx - wing * 0.8, by, wing, 1.4);
          dot(ctx, bx + wing * 0.8, by, wing, 1.4);
          ctx.fillStyle = '#4a3328';
          ctx.fillRect(bx - 0.25, by - 1.2, 0.5, 2.6);
        }
      }
    }
  };
}
