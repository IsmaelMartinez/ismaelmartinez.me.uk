/**
 * The garden the snake lives in: one place per rung of the arena ladder, the
 * walls each rung brings, the warning over a wall that is about to set, and
 * the things that move overhead.
 *
 * Everything here is decoration. Scatter comes from `hash01` and motion from
 * the clock it is handed, so nothing touches the run's random stream. Apart
 * from `paintGround`, which covers the whole canvas, every function draws in
 * board coordinates, with (0, 0) at the corner of the first cell.
 */
import { fbm, hash01, keep, pixelBake, shadeColor, smooth, toRgb } from '../engine';
import { ARENA_WALLS, COLS, ROWS, cellIndex } from './logic';

export const CELL = 20;
/** Width of the hedge, fence or wall round the board, whose inner edge is the one that kills. */
export const MARGIN = 18;
export const BOARD = COLS * CELL;
export const SIZE = BOARD + MARGIN * 2;

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function dot(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, angle = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fill();
}

/** A smooth 0-1 field over the board, so flowers and petals gather in drifts instead of an even sprinkle. */
function drift(x: number, y: number, salt: number): number {
  const a = Math.sin(x * 0.55 + salt) + Math.sin(y * 0.48 + salt * 2.1) + Math.sin((x + y) * 0.33 + salt * 0.7);
  return (a + 3) / 6;
}

// --- Small plants ---------------------------------------------------------

function flower(c: Ctx, x: number, y: number, petal: string, heart: string, r: number): void {
  c.fillStyle = 'rgba(20, 60, 20, 0.22)';
  dot(c, x + 0.8, y + 1.2, r * 1.5);
  c.fillStyle = petal;
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + x;
    dot(c, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.72);
  }
  c.fillStyle = heart;
  dot(c, x, y, r * 0.6);
}

function blades(c: Ctx, x: number, y: number, color: string, h: number): void {
  c.strokeStyle = color;
  c.lineWidth = 0.9;
  c.beginPath();
  for (const lean of [-1.8, 0, 1.8]) {
    c.moveTo(x + lean * 0.5, y);
    c.quadraticCurveTo(x + lean * 0.6, y - h * 0.6, x + lean * 1.4, y - h);
  }
  c.stroke();
}

function clover(c: Ctx, x: number, y: number, color: string): void {
  c.fillStyle = color;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU - Math.PI / 2;
    dot(c, x + Math.cos(a) * 1.6, y + Math.sin(a) * 1.6, 1.5);
  }
}

// --- The five grounds -----------------------------------------------------

/** Shapes that run across cells, laid down between the check and the detail. */
const LIE = {
  /** Worn and lush patches, big and soft-cornered, so the lawn is not one flat green. */
  grass(c: Ctx): void {
    for (let k = 0; k < 26; k++) {
      const x = hash01(k, 3) * BOARD;
      const y = hash01(k, 4) * BOARD;
      const r = 13 + hash01(k, 5) * 22;
      c.fillStyle = k % 2 ? 'rgba(255, 255, 190, 0.1)' : 'rgba(10, 100, 50, 0.08)';
      c.beginPath();
      for (let n = 0; n < 5; n++) {
        const a = n * 1.26 + hash01(k, 6);
        const at = r * (0.5 + hash01(k * 5 + n, 7) * 0.4);
        c.moveTo(x + Math.cos(a) * at + r * 0.62, y + Math.sin(a) * at * 0.6);
        c.ellipse(x + Math.cos(a) * at, y + Math.sin(a) * at * 0.6, r * 0.62, r * 0.42, 0, 0, TAU);
      }
      c.fill();
    }
  },
  /** Furrows: a lit crest and a shaded trough to each row, drawn by a hand that wanders. */
  earth(c: Ctx): void {
    // Turned earth has a lumpy edge: every clod is its own small bulge.
    const strip = (row: number, top: number, bottom: number, tone: string, salt: number) => {
      const edge = (x: number, k: number) => Math.sin(x * 0.04 + row * 1.9) * 1.2 + (hash01(Math.round(x / 7) + row * 60, salt + k) - 0.5) * 2.6;
      c.fillStyle = tone;
      c.beginPath();
      c.moveTo(0, row * CELL + top);
      for (let x = 0; x <= BOARD; x += 7) c.quadraticCurveTo(x + 3.5, row * CELL + top + edge(x, 0) - 1.6, x + 7, row * CELL + top + edge(x + 7, 0));
      for (let x = BOARD; x >= 0; x -= 7) c.quadraticCurveTo(x - 3.5, row * CELL + bottom + edge(x, 1) + 1.6, x - 7, row * CELL + bottom + edge(x - 7, 1));
      c.fill();
    };
    for (let row = 0; row < ROWS; row++) {
      strip(row, 4, 9, 'rgba(255, 226, 184, 0.34)', 12);
      strip(row, 15.6, 19.4, 'rgba(104, 54, 30, 0.3)', 16);
    }
  },
  stone(): void {}
};

interface Ground {
  /** The two tones of the check, close enough to read as mowing and far enough to count cells by. */
  tones: [string, string];
  detail(c: Ctx, x: number, y: number, i: number): void;
  /** What the ground is made of, laid over the tones. */
  stuff: 'grass' | 'earth' | 'stone';
  border(c: Ctx, side: number): void;
}

/** Runs `each` for every cell with that cell's top-left corner. */
function eachCell(each: (px: number, py: number, i: number, x: number, y: number) => void): void {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) each(x * CELL, y * CELL, cellIndex(x, y), x, y);
}

const at = (i: number, salt: number, span: number) => 2 + hash01(i, salt) * (span - 4);

const lawn: Ground = {
  tones: ['#9adb57', '#8ad04a'],
  stuff: 'grass',
  detail(c, x, y, i) {
    const n = 1 + Math.floor(hash01(i, 11) * 3);
    for (let k = 0; k < n; k++) {
      blades(c, x + at(i, 12 + k, CELL), y + 5 + at(i, 22 + k, 15), k % 2 ? '#b9ec78' : '#6fb836', 3.5);
    }
    const roll = hash01(i, 41);
    if (roll < 0.13) flower(c, x + at(i, 42, CELL), y + at(i, 43, CELL), '#ffffff', '#f5b82e', 1.7);
    else if (roll < 0.2) flower(c, x + at(i, 42, CELL), y + at(i, 43, CELL), '#ffe98a', '#e59a1c', 1.4);
    else if (roll < 0.32) {
      for (let k = 0; k < 3; k++) clover(c, x + at(i, 50 + k, CELL), y + at(i, 60 + k, CELL), '#5fae35');
    }
  },
  border: hedge('#3f9a3c', ['#ffffff', '#fff1b8'], 0.1)
};

const FLOWER_BEDS = ['#ff9ad5', '#c9a2ff', '#ffffff', '#8fc6ff'];
const flowerGarden: Ground = {
  tones: ['#74cf74', '#64c266'],
  stuff: 'grass',
  detail(c, x, y, i) {
    const cx = i % COLS;
    const cy = Math.floor(i / COLS);
    blades(c, x + at(i, 12, CELL), y + 6 + at(i, 22, 14), hash01(i, 5) < 0.5 ? '#98e48f' : '#46a44e', 4);
    const kind = Math.floor(drift(cx * 0.8, cy * 0.8, 9) * 11) % FLOWER_BEDS.length;
    const n = Math.floor(Math.max(0, drift(cx, cy, 3) - 0.42) * 13 * hash01(i, 31) + 0.35);
    for (let k = 0; k < Math.min(4, n); k++) {
      flower(c, x + at(i, 42 + k, CELL), y + at(i, 52 + k, CELL), FLOWER_BEDS[kind], kind === 2 ? '#f5b82e' : '#fff6d0', 1.6 + hash01(i, 62 + k) * 0.7);
    }
  },
  border: picket
};

const kitchenGarden: Ground = {
  tones: ['#cd9c6e', '#c49263'],
  stuff: 'earth',
  detail(c, x, y, i) {
    for (let k = 0; k < 7; k++) {
      c.fillStyle = hash01(i, 20 + k) < 0.5 ? 'rgba(112, 64, 32, 0.42)' : 'rgba(255, 238, 205, 0.6)';
      dot(c, x + hash01(i, 30 + k) * CELL, y + hash01(i, 40 + k) * CELL, 0.6 + hash01(i, 50 + k) * 0.7);
    }
    // Every other ridge is sown, with gaps where nothing came up.
    const row = Math.floor(i / COLS);
    if (row % 2 === 0) {
      for (const sx of [x + 5, x + 15]) {
        if (hash01(i, sx) < 0.36) continue;
        const sy = y + 10 + hash01(i, sx + 1);
        c.fillStyle = 'rgba(84, 44, 20, 0.28)';
        oval(c, sx + 0.8, sy + 2, 4, 1.6);
        c.fillStyle = row % 4 ? '#5fa838' : '#3f9a55';
        oval(c, sx - 2.1, sy, 2.8, 1.5, 0.5);
        oval(c, sx + 2.1, sy, 2.8, 1.5, -0.5);
        c.fillStyle = row % 4 ? '#aee06a' : '#8fdca0';
        oval(c, sx, sy - 1.3, 1.3, 1.9);
      }
    } else if (hash01(i, 41) < 0.12) {
      c.fillStyle = '#b88a5c';
      oval(c, x + at(i, 42, CELL), y + at(i, 43, CELL), 2.3, 1.7);
      c.fillStyle = '#f3dcb4';
      oval(c, x + at(i, 42, CELL) - 0.5, y + at(i, 43, CELL) - 0.6, 1.2, 0.7);
    }
  },
  border: wattle
};

const courtyard: Ground = {
  tones: ['#eee6d3', '#e0d6bf'],
  stuff: 'stone',
  detail(c, x, y, i) {
    // Each cell is a flagstone with its own tint, a lit edge and moss in the joint.
    c.fillStyle = `rgba(${hash01(i, 5) < 0.5 ? '150, 172, 190' : '214, 170, 120'}, ${0.05 + hash01(i, 6) * 0.13})`;
    c.fillRect(x, y, CELL, CELL);
    c.fillStyle = 'rgba(255, 255, 255, 0.6)';
    c.fillRect(x + 1, y + 1, CELL - 2, 1.2);
    c.fillRect(x + 1, y + 1, 1.2, CELL - 2);
    c.fillStyle = 'rgba(132, 108, 84, 0.22)';
    c.fillRect(x + 1, y + CELL - 2.4, CELL - 2, 1.4);
    c.fillRect(x + CELL - 2.4, y + 1, 1.4, CELL - 3.4);
    c.fillStyle = '#a9bd83';
    c.fillRect(x + CELL - 1, y, 1, CELL);
    c.fillRect(x, y + CELL - 1, CELL, 1);
    c.fillStyle = '#7fae55';
    if (hash01(i, 7) < 0.3) oval(c, x + CELL - 1, y + at(i, 8, CELL), 1.8, 3.4);
    if (hash01(i, 9) < 0.3) oval(c, x + at(i, 10, CELL), y + CELL - 1, 3.6, 1.7);
    const roll = hash01(i, 41);
    if (roll < 0.09) {
      c.strokeStyle = 'rgba(120, 104, 80, 0.4)';
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(x + 3, y + at(i, 42, CELL));
      c.lineTo(x + 9, y + at(i, 43, CELL));
      c.lineTo(x + 17, y + at(i, 44, CELL));
      c.stroke();
    } else if (roll < 0.17) {
      flower(c, x + CELL - 1.5, y + at(i, 43, CELL), '#ffffff', '#b48cf0', 1.4);
    }
  },
  border: stoneWall
};

const orchard: Ground = {
  tones: ['#a5dfae', '#95d4a1'],
  stuff: 'grass',
  detail(c, x, y, i) {
    blades(c, x + at(i, 12, CELL), y + 6 + at(i, 22, 14), hash01(i, 5) < 0.5 ? '#c4f0c6' : '#64b47a', 4);
    // Fallen blossom, lying thickest in drifts.
    const thick = drift(i % COLS, Math.floor(i / COLS), 5);
    const n = Math.floor(2 + thick * thick * 20 * (0.5 + hash01(i, 31) * 0.5));
    for (let k = 0; k < n; k++) {
      c.fillStyle = ['#ffd3e4', '#ffbcd6', '#fff0f6'][Math.floor(hash01(i, 90 + k) * 3)];
      oval(c, x + hash01(i, 42 + k) * CELL, y + hash01(i, 62 + k) * CELL, 2, 1.25, hash01(i, 77 + k) * Math.PI);
    }
  },
  border: blossom
};

const GROUNDS: readonly Ground[] = [lawn, flowerGarden, kitchenGarden, courtyard, orchard];

// --- The five edges -------------------------------------------------------
// Each is drawn as one strip along the top, x along the side and y from the
// outside (0) to the board (MARGIN); `paintGround` turns it round the board.

function hedge(base: string, blooms: string[], share: number) {
  return (c: Ctx, side: number) => {
    c.fillStyle = shadeColor(base, 0.62);
    c.fillRect(0, 0, SIZE, MARGIN);
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k <= SIZE / 7; k++) {
        const s = side * 1000 + row * 200 + k;
        const x = k * 7 + (row % 2) * 3.5;
        const y = MARGIN - 4 - row * 5.2 + hash01(s, 2) * 2;
        c.fillStyle = shadeColor(base, 0.8 + row * 0.13 + hash01(s, 1) * 0.16);
        dot(c, x, y, 4.6);
        c.fillStyle = shadeColor(base, 1.28 + hash01(s, 3) * 0.25);
        oval(c, x - 1.2, y - 1.6, 1.9, 1.1, hash01(s, 4) * 3);
        if (hash01(s, 5) < share) flower(c, x + 1, y, blooms[k % blooms.length], '#f0a53a', 1.8);
      }
    }
  };
}

function picket(c: Ctx, side: number): void {
  hedge('#4aa653', FLOWER_BEDS, 0.12)(c, side);
  c.fillStyle = 'rgba(16, 60, 30, 0.35)';
  c.fillRect(0, MARGIN - 6, SIZE, 6);
  c.fillStyle = '#dfe6ee';
  c.fillRect(0, MARGIN - 6, SIZE, 2.4);
  for (let x = 1; x < SIZE; x += 9.4) {
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(x, MARGIN);
    c.lineTo(x, 7);
    c.lineTo(x + 3, 3.6);
    c.lineTo(x + 6, 7);
    c.lineTo(x + 6, MARGIN);
    c.closePath();
    c.fill();
    c.fillStyle = '#c3cfdd';
    c.fillRect(x + 4.6, 7, 1.4, MARGIN - 7);
  }
}

function wattle(c: Ctx, side: number): void {
  c.fillStyle = '#6d4222';
  c.fillRect(0, 0, SIZE, MARGIN);
  for (let row = 0; row < 4; row++) {
    for (let k = -1; k < SIZE / 20; k++) {
      const s = side * 1000 + row * 100 + k;
      c.fillStyle = shadeColor((k + row) % 2 ? '#b57a44' : '#94602f', 0.92 + hash01(s, 1) * 0.22);
      oval(c, k * 20 + 10, 2.6 + row * 4.4, 11, 2.3);
      c.fillStyle = 'rgba(255, 226, 170, 0.4)';
      c.fillRect(k * 20 + 5, 1.4 + row * 4.4, 9, 0.8);
    }
  }
  // Beans climbing the weave.
  for (let k = 0; k < SIZE / 26; k++) {
    const s = side * 1000 + k;
    if (hash01(s, 7) < 0.4) continue;
    const x = k * 26 + hash01(s, 8) * 12;
    for (let j = 0; j < 5; j++) {
      c.fillStyle = ['#5fae35', '#7cc94a', '#4c9430'][j % 3];
      oval(c, x + (hash01(s, 20 + j) - 0.5) * 17, 3 + hash01(s, 30 + j) * 12, 3.6, 2.4, hash01(s, 40 + j) * 3);
    }
    if (hash01(s, 9) < 0.5) flower(c, x, 8, '#ffffff', '#ff9d5c', 1.7);
  }
}

function stoneWall(c: Ctx, side: number): void {
  c.fillStyle = '#6f7f92';
  c.fillRect(0, 0, SIZE, MARGIN);
  for (let row = 0; row < 2; row++) {
    let x = row * -9;
    for (let k = 0; x < SIZE; k++) {
      const s = side * 1000 + row * 100 + k;
      const w = 16 + Math.floor(hash01(s, 1) * 12);
      c.fillStyle = shadeColor('#a9b7c6', 0.88 + hash01(s, 2) * 0.24);
      c.fillRect(x + 0.7, row * 9 + 0.7, w - 1.4, 7.6);
      c.fillStyle = 'rgba(255, 255, 255, 0.45)';
      c.fillRect(x + 0.7, row * 9 + 0.7, w - 1.4, 1.3);
      x += w;
    }
  }
  for (let k = 0; k < SIZE / 9; k++) {
    const s = side * 1000 + k;
    if (drift(k * 0.7, side * 5, 2) < 0.55) continue;
    for (let j = 0; j < 3; j++) {
      c.fillStyle = ['#4f9d45', '#6dbb55', '#3d8440'][Math.floor(hash01(s, 10 + j) * 3)];
      oval(c, k * 9 + hash01(s, 20 + j) * 9, 1 + hash01(s, 30 + j) * 15, 3.2, 2.3, hash01(s, 40 + j) * 3);
    }
  }
}

function blossom(c: Ctx, side: number): void {
  c.fillStyle = '#7d5a48';
  c.fillRect(0, 0, SIZE, MARGIN);
  c.fillStyle = '#a57c62';
  c.fillRect(0, 9, SIZE, 5);
  c.fillStyle = '#c79d80';
  c.fillRect(0, 9, SIZE, 1.4);
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k <= SIZE / 9; k++) {
      const s = side * 1000 + row * 100 + k;
      const x = k * 9 + (row % 2) * 4.5;
      const y = MARGIN - 5 - row * 5 + hash01(s, 2) * 2.5;
      if (row === 0 && hash01(s, 6) < 0.35) continue;
      c.fillStyle = ['#f58fb8', '#ffb1cf', '#ffd0e2'][Math.min(2, row + Math.floor(hash01(s, 3) * 1.6))];
      dot(c, x, y, 5.4);
      c.fillStyle = '#fff2f8';
      oval(c, x - 1.6, y - 1.8, 1.9, 1.2, hash01(s, 4) * 3);
      if (hash01(s, 5) < 0.16) {
        c.fillStyle = '#76c069';
        oval(c, x + 3, y + 1, 3, 1.6, 0.6);
      }
    }
  }
}

/** Paints one rung's garden over the whole canvas, edge included. */
export function paintGround(c: Ctx, arena: number): void {
  const ground = GROUNDS[Math.min(arena, GROUNDS.length - 1)];
  c.save();
  c.translate(MARGIN, MARGIN);
  eachCell((x, y, _i, cx, cy) => {
    c.fillStyle = ground.tones[(cx + cy) % 2];
    c.fillRect(x, y, CELL, CELL);
  });
  LIE[ground.stuff](c);
  // Detail goes down in a second pass, or the next cell's fill cuts it off.
  eachCell((x, y, i) => ground.detail(c, x, y, i));
  // Sun from the top left: warm there, a touch of shade opposite.
  const sun = c.createLinearGradient(0, 0, BOARD, BOARD);
  sun.addColorStop(0, 'rgba(255, 250, 205, 0.26)');
  sun.addColorStop(0.5, 'rgba(255, 250, 205, 0)');
  sun.addColorStop(1, 'rgba(20, 60, 90, 0.12)');
  c.fillStyle = sun;
  c.fillRect(0, 0, BOARD, BOARD);
  // The edge throws its shadow on the top and left of the board.
  for (const [w, a] of [[7, 0.1], [4, 0.14], [2, 0.2]] as const) {
    c.fillStyle = `rgba(18, 50, 30, ${a})`;
    c.fillRect(0, 0, BOARD, w);
    c.fillRect(0, 0, w, BOARD);
  }
  c.restore();

  for (let side = 0; side < 4; side++) {
    c.save();
    c.translate(SIZE / 2, SIZE / 2);
    c.rotate((side * Math.PI) / 2);
    c.translate(-SIZE / 2, -SIZE / 2);
    // Mitred corners, so no side paints over its neighbour's.
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(SIZE, 0);
    c.lineTo(SIZE - MARGIN, MARGIN);
    c.lineTo(MARGIN, MARGIN);
    c.closePath();
    c.clip();
    ground.border(c, side);
    c.restore();
  }
  c.strokeStyle = 'rgba(24, 48, 30, 0.7)';
  c.lineWidth = 1.5;
  c.strokeRect(MARGIN - 0.75, MARGIN - 0.75, BOARD + 1.5, BOARD + 1.5);
}

// --- Walls ----------------------------------------------------------------

/** Which rung brought each cell. */
const RUNG_OF = new Map<number, number>();
ARENA_WALLS.forEach((cells, rung) => cells.forEach(i => RUNG_OF.set(i, rung)));

const WALL_BASE = ['', '#f1ead9', '#b0713a', '#7387a0', '#b0644a'];

/**
 * One cell of wall in its rung's own material: a stone flower planter, a
 * timber vegetable bed, a mossy slate wall, a brick wall under blossom. Sides
 * shared with the same rung's cells are left open, so a run of cells reads as
 * one thing whichever of them have set so far.
 */
export function drawWall(c: Ctx, i: number): void {
  const rung = RUNG_OF.get(i) ?? 1;
  const cx = i % COLS;
  const x = cx * CELL;
  const y = Math.floor(i / COLS) * CELL;
  const joined = (j: number) => RUNG_OF.get(j) === rung;
  const up = joined(i - COLS);
  const down = joined(i + COLS);
  const left = joined(i - 1);
  const right = joined(i + 1);
  const base = WALL_BASE[rung];

  // A cast shadow and a dark plinth first: the outline that says "solid".
  c.fillStyle = 'rgba(20, 30, 40, 0.3)';
  const inX = left ? 0 : 3;
  const inY = up ? 0 : 3;
  c.fillRect(x + inX, y + inY, CELL - inX + (right ? 0 : 4), CELL - inY + (down ? 0 : 4));
  c.fillStyle = '#2c2a33';
  c.fillRect(x, y, CELL, CELL);
  const x0 = x + (left ? 0 : 1.2);
  const y0 = y + (up ? 0 : 1.2);
  const x1 = x + CELL - (right ? 0 : 1.2);
  const y1 = y + CELL - (down ? 0 : 1.2);
  c.fillStyle = base;
  c.fillRect(x0, y0, x1 - x0, y1 - y0);

  if (rung >= 3) {
    // Coursed stone or brick.
    const h = rung === 3 ? 6 : 4.6;
    for (let row = 0; y0 + row * h < y1; row++) {
      const top = y0 + row * h;
      const cut = x + ((row % 2 ? 6 : 13) + (rung === 3 ? hash01(i, row) * 3 : 0));
      const tall = Math.min(h - 1, y1 - top);
      for (const [a, b] of [[x0, cut - 0.5], [cut + 0.5, x1]]) {
        c.fillStyle = shadeColor(base, 0.95 + hash01(i, row * 3 + a) * 0.3);
        c.fillRect(a, top, b - a, tall);
        c.fillStyle = 'rgba(255, 255, 255, 0.32)';
        c.fillRect(a, top, b - a, 1);
      }
      c.fillStyle = shadeColor(base, 0.55);
      c.fillRect(x0, top + tall, x1 - x0, Math.min(1, y1 - top - tall));
    }
    const leaves = rung === 3 ? ['#5fb04c', '#83cc62'] : ['#ffc2da', '#ffe3ee'];
    for (let k = 0; k < 6; k++) {
      c.fillStyle = leaves[k % 2];
      oval(c, x + at(i, 80 + k, CELL), y0 + 2 + hash01(i, 90 + k) * (rung === 3 ? 6 : 8), 2.8, 1.9, hash01(i, 70 + k) * 3);
    }
    return;
  }

  // Planter and vegetable bed: a rim with soil inside and something growing.
  const rim = 3.6;
  const sx0 = left ? x : x0 + rim;
  const sy0 = up ? y : y0 + rim;
  const sx1 = right ? x + CELL : x1 - rim;
  const sy1 = down ? y + CELL : y1 - rim - 1.4;
  c.fillStyle = shadeColor(base, 1.25);
  if (!up) c.fillRect(x0, y0, x1 - x0, 1.2);
  if (!left) c.fillRect(x0, y0, 1.2, y1 - y0);
  c.fillStyle = shadeColor(base, 0.68);
  if (!down) c.fillRect(x0, y1 - 2.6, x1 - x0, 2.6);
  if (!right) c.fillRect(x1 - 1.2, y0, 1.2, y1 - y0);
  c.fillStyle = '#5b3a22';
  c.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
  c.fillStyle = 'rgba(0, 0, 0, 0.25)';
  if (!up) c.fillRect(sx0, sy0, sx1 - sx0, 1.6);
  const mx = (sx0 + sx1) / 2;
  const my = (sy0 + sy1) / 2;
  if (rung === 1) {
    c.fillStyle = '#3f8f3c';
    for (let k = 0; k < 7; k++) oval(c, mx + (hash01(i, 10 + k) - 0.5) * 13, my + (hash01(i, 20 + k) - 0.5) * 12, 3.6, 2.2, hash01(i, 30 + k) * 3);
    for (let k = 0; k < 4; k++) {
      flower(c, mx + (k % 2 ? 3.6 : -3.4) + hash01(i, 40 + k), my + (k < 2 ? -3.4 : 3.4) + hash01(i, 50 + k), FLOWER_BEDS[Math.floor(hash01(i, 60 + k) * 4)], '#ffe27a', 2.3);
    }
  } else if (cx % 2) {
    // A cabbage.
    c.fillStyle = '#3f8a3a';
    dot(c, mx, my, 6.2);
    c.fillStyle = '#74bf52';
    for (let k = 0; k < 5; k++) dot(c, mx + Math.cos(k * 1.26) * 3, my + Math.sin(k * 1.26) * 2.8, 2.6);
    c.fillStyle = '#c8ec9a';
    dot(c, mx, my, 2.4);
  } else {
    // Carrots, shoulders out of the soil under feathery tops.
    for (const dx of [-4, 3.6]) {
      c.fillStyle = '#ff9331';
      dot(c, mx + dx, my + 2.6, 2.7);
      c.fillStyle = '#ffc07a';
      dot(c, mx + dx - 0.8, my + 1.9, 0.9);
      blades(c, mx + dx, my + 1.4, '#7ddc4e', 7);
      blades(c, mx + dx + 0.8, my + 1.4, '#4fae3a', 5);
    }
  }
}

/**
 * A claimed cell that has not set yet. Hazard stripes fill the cell, so it can
 * be read at a glance from across the board, and the wall itself rises through
 * them as `ready` runs from 0 (just claimed) to 1 (setting now).
 */
export function drawWarning(c: Ctx, i: number, ready: number, clock: number, still: boolean): void {
  const x = (i % COLS) * CELL;
  const y = Math.floor(i / COLS) * CELL;
  const beat = still ? 1 : 0.5 + 0.5 * Math.sin(clock * 14);
  c.save();
  c.beginPath();
  c.rect(x, y, CELL, CELL);
  c.clip();
  c.fillStyle = '#fff4d6';
  c.fillRect(x, y, CELL, CELL);
  c.fillStyle = '#ff7a1a';
  const slide = still ? 0 : (clock * 16) % 10;
  c.beginPath();
  for (let k = -30; k < CELL + 10; k += 10) {
    c.moveTo(x + k + slide, y + CELL);
    c.lineTo(x + k + slide + CELL, y);
    c.lineTo(x + k + slide + CELL + 5, y);
    c.lineTo(x + k + slide + 5, y + CELL);
  }
  c.fill();
  c.restore();
  const s = 0.25 + ready * 0.3;
  c.save();
  c.translate(x + CELL / 2, y + CELL / 2);
  c.scale(s, s);
  c.translate(-x - CELL / 2, -y - CELL / 2);
  drawWall(c, i);
  c.restore();
  c.strokeStyle = '#7a2200';
  c.lineWidth = 1.2;
  c.strokeRect(x + 0.6, y + 0.6, CELL - 1.2, CELL - 1.2);
  c.strokeStyle = beat > 0.5 ? '#ffffff' : '#7a2200';
  c.lineWidth = 1.6;
  c.strokeRect(x + 1.8, y + 1.8, CELL - 3.6, CELL - 3.6);
}

// --- Overhead -------------------------------------------------------------

export const CLOUD_W = 230;
export const CLOUD_H = 130;

/** The shadow a passing cloud lays on the garden; baked once, because soft edges are dear. */
export function paintCloud(c: Ctx): void {
  const shade = keep('snake-cloud', () =>
    pixelBake(CLOUD_W, CLOUD_H, 1, (x, y, plot) => {
      const d = Math.hypot((x - CLOUD_W / 2) / (CLOUD_W / 2), (y - CLOUD_H / 2) / (CLOUD_H / 2));
      const n = fbm(x / 46, y / 34, 4, 31);
      plot(toRgb('#103c4a'), smooth(0.3, 0.6, n * 0.8 + (1 - d) * 0.45 - 0.12) * smooth(1, 0.6, d) * 0.14);
    })
  );
  c.drawImage(shade, 0, 0, CLOUD_W, CLOUD_H);
}

const WINGS = ['#ffffff', '#6fb7ff', '#c79bff', '#ffb0dc', '#fff0a8'];
/** Butterflies out in each garden; the flower garden has the most to visit. */
const FLOCK = [2, 5, 2, 2, 1];

function butterfly(c: Ctx, k: number, clock: number): void {
  const t = clock * (0.16 + hash01(k, 3) * 0.08) + k * 7.3;
  const place = (u: number) => ({
    x: BOARD / 2 + Math.sin(u * 1.3 + k) * BOARD * 0.4 + Math.sin(u * 7.1) * 13,
    y: BOARD / 2 + Math.sin(u * 1.7 + k * 2.2) * BOARD * 0.4 + Math.cos(u * 8.3) * 11
  });
  const p = place(t);
  const q = place(t + 0.01);
  const flap = 0.3 + 0.7 * Math.abs(Math.sin(clock * 9 + k * 2));
  c.save();
  c.translate(p.x, p.y);
  c.rotate(Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2);
  c.fillStyle = 'rgba(20, 50, 40, 0.2)';
  oval(c, 5, 9, 5 * flap, 4);
  for (const s of [-1, 1]) {
    c.fillStyle = 'rgba(48, 38, 80, 0.85)';
    oval(c, s * 3.6 * flap, -1.8, 4.2 * flap, 3.9, s * 0.5);
    oval(c, s * 2.9 * flap, 2.8, 3.2 * flap, 3, -s * 0.4);
    c.fillStyle = WINGS[k % WINGS.length];
    oval(c, s * 3.6 * flap, -1.8, 3.3 * flap, 3, s * 0.5);
    oval(c, s * 2.9 * flap, 2.8, 2.3 * flap, 2.1, -s * 0.4);
  }
  c.fillStyle = '#2f2850';
  oval(c, 0, 0.5, 0.95, 4);
  c.restore();
}

function bee(c: Ctx, k: number, clock: number): void {
  const t = clock * 0.5 + k * 11;
  const x = BOARD / 2 + Math.sin(t * 0.9) * BOARD * 0.42 + Math.sin(t * 5) * 10;
  const y = BOARD / 2 + Math.cos(t * 0.7 + k) * BOARD * 0.42 + Math.sin(t * 6.3) * 8;
  const way = Math.cos(t * 0.9) < 0 ? -1 : 1;
  c.fillStyle = 'rgba(60, 34, 12, 0.22)';
  oval(c, x + 3, y + 9, 3.6, 1.8);
  c.fillStyle = 'rgba(255, 255, 255, 0.85)';
  const buzz = Math.sin(clock * 40) * 0.4;
  oval(c, x - 1.5 * way, y - 3.4, 1.7, 3.1, -0.5 * way + buzz);
  oval(c, x + 1.2 * way, y - 3.4, 1.7, 3.1, 0.5 * way + buzz);
  c.fillStyle = '#3a2a18';
  oval(c, x, y, 4.6, 3.2);
  c.fillStyle = '#ffc93c';
  c.fillRect(x - 2.6, y - 2.4, 1.6, 4.8);
  c.fillRect(x + 0.6, y - 2.6, 1.6, 5.2);
}

function petals(c: Ctx, clock: number): void {
  for (let k = 0; k < 16; k++) {
    const fall = clock * (13 + hash01(k, 1) * 12) + hash01(k, 2) * 460;
    const y = (fall % (BOARD + 40)) - 20;
    const x = hash01(k, 3 + Math.floor(fall / (BOARD + 40))) * BOARD + Math.sin(clock * 1.4 + k) * 13;
    c.fillStyle = 'rgba(70, 40, 60, 0.16)';
    oval(c, x + 5, y + 8, 2.6, 1.5, clock + k);
    c.fillStyle = k % 3 ? '#ffc0da' : '#ffffff';
    oval(c, x, y, 3, 1.3 + Math.abs(Math.sin(clock * 2 + k)) * 0.9, clock * 0.8 + k);
  }
}

/** Whatever is on the wing over this rung's garden. */
export function drawOverhead(c: Ctx, arena: number, clock: number): void {
  for (let k = 0; k < FLOCK[Math.min(arena, 4)]; k++) butterfly(c, k, clock);
  if (arena === 2) for (let k = 0; k < 3; k++) bee(c, k, clock);
  if (arena >= 4) petals(c, clock);
}
