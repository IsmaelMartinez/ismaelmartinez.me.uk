/**
 * The scenery behind Cascade's well: a river coming down a gorge in four
 * steps, one for each chain multiplier, so the waterfall is also the chain
 * readout. Three gorges share the one layout (spring, an autumn canyon and
 * winter) and change with the level band exactly as the tune does.
 *
 * Everything still is painted by `paintScene` into a baked layer; `drawWater`
 * and `drawAir` add the little that moves. Scatter comes from `hash01` and
 * motion from the caller's clock, so nothing here touches the run or its
 * random stream.
 */
import { drawPuff, fbm, hash01, keep, pixelBake, shadeColor, smooth } from '../engine';
import { TUNE_BAND_LEVELS } from './music';
import { TILE } from './tiles';
import { WELL_W, WELL_H } from './well';

export const WELL_X = 20;
export const WELL_Y = 40;
export const PIT_W = WELL_W * TILE;
export const PIT_H = WELL_H * TILE;
/** Thickness of the frame around the pit. */
export const RIM = 10;
export const CANVAS_W = 432;
export const CANVAS_H = WELL_Y + PIT_H + RIM + 18;
/** The NEXT board, and the dark window in it. */
export const NEXT = { x: 290, y: 30, w: 124, h: 104, cx: 352, cy: 90 };
/** The groove down the frame's right side that fills with water as a level goes by. */
export const GAUGE = { x: WELL_X + PIT_W + 3, y: WELL_Y + 6, w: 4, h: PIT_H - 12 };

type G = CanvasRenderingContext2D;

export interface Theme {
  kind: 'spring' | 'autumn' | 'winter';
  sky: readonly [string, string, string];
  hills: readonly [string, string];
  rock: string;
  cap: string;
  /** Well glass, top to bottom. */
  glass: readonly [string, string];
  frame: string;
  water: readonly [string, string];
  /** What drifts through the air. */
  mote: readonly string[];
}

export const THEMES: readonly Theme[] = [
  {
    kind: 'spring',
    sky: ['#4fc0ff', '#a6e4ff', '#f3fbe6'],
    hills: ['#8fd6b4', '#5fbf7a'],
    rock: '#a3a884',
    cap: '#5cc944',
    glass: ['#155a6b', '#0a2c40'],
    frame: '#c9b98a',
    water: ['#6fd6ff', '#1f9be0'],
    mote: ['#ff8fc7', '#fff27a', '#ffffff']
  },
  {
    kind: 'autumn',
    sky: ['#ff9d5c', '#ffc979', '#fff0c4'],
    hills: ['#f0a07a', '#d9744f'],
    rock: '#d9824c',
    cap: '#f2b233',
    glass: ['#5a2a55', '#2a1233'],
    frame: '#b9743c',
    water: ['#7fe6dd', '#1fa6ae'],
    mote: ['#ff5a2e', '#ffc21f', '#e8391f']
  },
  {
    kind: 'winter',
    sky: ['#9db4ff', '#d9ccff', '#ffeaf4'],
    hills: ['#cfdcff', '#a9c2f0'],
    rock: '#9fb6e0',
    cap: '#ffffff',
    glass: ['#2c3f86', '#141d4d'],
    frame: '#b4c8ec',
    water: ['#c4f1ff', '#5fb9ee'],
    mote: ['#ffffff', '#ffffff', '#e2f0ff']
  }
];

/** Index of the gorge a level is played in; the bands are the tune's own. */
export function themeIndex(level: number): number {
  return Math.floor((Math.max(1, level) - 1) / TUNE_BAND_LEVELS) % THEMES.length;
}

/** Each fall: left edge, width, lip and foot. The nth pours into the nth pool. */
const FALLS = [
  { x: 330, w: 40, y0: 176, y1: 246 },
  { x: 300, w: 25, y0: 248, y1: 322 },
  { x: 341, w: 25, y0: 324, y1: 398 },
  { x: 327, w: 34, y0: 400, y1: 482 }
] as const;

/** The pools those falls feed, and the medallion each one wears (×2 to ×5). */
export const POOLS = [
  { cx: 350, cy: 246, rx: 52, mx: 368, my: 263 },
  { cx: 322, cy: 322, rx: 44, mx: 304, my: 339 },
  { cx: 370, cy: 398, rx: 46, mx: 388, my: 415 },
  { cx: 344, cy: 486, rx: 60, mx: 394, my: 497 }
] as const;
const PLUNGE_Y = 480;

function blob(g: G, x: number, y: number, r: number, colour: string): void {
  g.fillStyle = colour;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function poly(g: G, colour: string, points: readonly (readonly [number, number])[]): void {
  g.fillStyle = colour;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
}

function vertical(g: G, y0: number, y1: number, stops: readonly string[]): CanvasGradient {
  const grad = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => grad.addColorStop(i / (stops.length - 1), s));
  return grad;
}

// --- Backdrop ---------------------------------------------------------------

function paintSky(g: G, t: Theme): void {
  g.fillStyle = vertical(g, 0, 210, t.sky);
  g.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // A low sun beside the NEXT board, its rays fanning over the gorge.
  const [sx, sy] = [420, 150];
  const halo = g.createRadialGradient(sx, sy, 4, sx, sy, 130);
  halo.addColorStop(0, 'rgba(255, 255, 235, 0.95)');
  halo.addColorStop(0.16, 'rgba(255, 246, 200, 0.6)');
  halo.addColorStop(1, 'rgba(255, 246, 200, 0)');
  g.fillStyle = halo;
  g.fillRect(270, 0, 162, 280);
  blob(g, sx, sy, 13, '#fffbe0');
  // Two ranges of hills, or peaks in winter.
  t.hills.forEach((colour, layer) => {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(262, 230);
    for (let x = 262; x <= 440; x += 6) {
      const wave = Math.sin(x * 0.045 + layer * 2.1) * 9 + Math.sin(x * 0.11 + layer) * 4;
      const peak = t.kind === 'winter' ? Math.abs(((x + layer * 23) % 52) - 26) * 0.9 - 12 : wave;
      g.lineTo(x, 152 + layer * 13 + peak);
    }
    g.lineTo(440, 230);
    g.fill();
  });
}

/** One rock ledge: a lit top, a face, and cracks down it. */
function paintRock(g: G, t: Theme): void {
  const lit = shadeColor(t.rock, 1.22);
  const dark = shadeColor(t.rock, 0.66);
  g.save();
  g.beginPath();
  g.moveTo(262, CANVAS_H);
  g.lineTo(262, 166);
  g.lineTo(290, 163);
  g.lineTo(312, 170);
  g.lineTo(328, 171);
  g.lineTo(331, 179);
  g.lineTo(369, 179);
  g.lineTo(373, 170);
  g.lineTo(396, 172);
  g.lineTo(410, 161);
  g.lineTo(440, 158);
  g.lineTo(440, CANVAS_H);
  g.closePath();
  g.clip();
  g.fillStyle = vertical(g, 160, 500, [lit, t.rock, shadeColor(t.rock, 0.78)]);
  g.fillRect(262, 150, 180, 400);

  if (t.kind === 'autumn') {
    // Sandstone lies in bands.
    for (let i = 0; i < 26; i++) {
      const y = 172 + i * 13;
      g.fillStyle = [
        'rgba(255, 214, 150, 0.45)',
        'rgba(150, 52, 30, 0.28)',
        'rgba(255, 170, 110, 0.4)',
        'rgba(120, 36, 30, 0.2)'
      ][i % 4];
      g.beginPath();
      g.moveTo(262, y);
      for (let x = 262; x <= 440; x += 12) {
        g.lineTo(x, y + Math.sin(x * 0.07 + i * 0.8) * 3 + hash01(i * 31 + x, 3) * 2);
      }
      for (let x = 440; x >= 262; x -= 12) g.lineTo(x, y + 6 + Math.sin(x * 0.06 + i) * 3);
      g.fill();
    }
  } else {
    // Weathered blocks in uneven courses: a lit top, a clean face, a shaded foot.
    g.fillStyle = dark;
    g.fillRect(262, 150, 180, 400);
    let y = 164;
    for (let row = 0; y < CANVAS_H; row++) {
      const h = 13 + hash01(row, 11) * 9;
      let x = 250 - hash01(row, 12) * 20;
      for (let col = 0; x < 444; col++) {
        const id = row * 12 + col;
        const w = 18 + hash01(id, 13) * 26;
        const tone = shadeColor(t.rock, 0.9 + hash01(id, 15) * 0.24);
        const [l, r, u, d] = [x + 0.8, x + w - 0.8, y + 0.8 + hash01(id, 16) * 1.4, y + h - 0.8 - hash01(id, 17) * 1.4];
        const c = 2 + hash01(id, 18) * 2.4;
        poly(g, tone, [[l + c, u], [r - c * 0.7, u], [r, u + c], [r, d - c * 0.6], [r - c, d], [l + c * 0.6, d], [l, d - c], [l, u + c * 0.8]]);
        poly(g, shadeColor(tone, 1.17), [[l + c, u], [r - c * 0.7, u], [r, u + c], [r - 3, u + 3.2], [l + 3, u + 3.2], [l, u + c * 0.8]]);
        poly(g, shadeColor(tone, 0.82), [[l, d - c], [l + 3, d - 2.6], [r - 2, d - 2.6], [r, d - c * 0.6], [r - c, d], [l + c * 0.6, d]]);
        // The odd one has moss in its seam, or snow on its ledge.
        const odd = hash01(id, 19);
        if (odd > 0.82 && t.kind === 'spring') {
          g.fillStyle = '#7fa653';
          g.beginPath();
          for (let k = 0; k < 4; k++) g.arc(l + 3 + k * 3.4, u + 0.6, 2 + hash01(id + k, 20) * 1.2, 0, Math.PI * 2);
          g.fill();
        } else if (odd > 0.72 && t.kind === 'winter') poly(g, '#eef3ff', [[l + 1, u - 0.6], [r - 1, u - 0.6], [r - 4, u + 2.2], [l + w * 0.5, u + 3.4], [l + 4, u + 1.8]]);
        x += w;
      }
      y += h;
    }
  }
  // The gorge walls fold inwards, so the falls sit in shade and read white.
  const fold = g.createLinearGradient(270, 0, 432, 0);
  fold.addColorStop(0, 'rgba(20, 20, 50, 0.05)');
  fold.addColorStop(0.45, 'rgba(20, 20, 50, 0.2)');
  fold.addColorStop(1, 'rgba(20, 20, 50, 0)');
  g.fillStyle = fold;
  g.fillRect(262, 176, 180, 310);
  g.restore();
}

function paintGrassLine(g: G, t: Theme, x0: number, x1: number, y: number, salt: number): void {
  const deep = shadeColor(t.cap, t.kind === 'winter' ? 0.82 : 0.68);
  for (const [colour, dy, r] of [[deep, 2.5, 5], [t.cap, 0, 4.4]] as const) {
    g.fillStyle = colour;
    g.beginPath();
    for (let x = x0; x <= x1; x += 5) {
      const rr = r * (0.75 + hash01(x, salt) * 0.55);
      g.moveTo(x + rr, y + dy);
      g.arc(x, y + dy, rr, 0, Math.PI * 2);
    }
    g.fill();
  }
  if (t.kind === 'winter') {
    // Icicles under the snow.
    g.fillStyle = 'rgba(226, 246, 255, 0.95)';
    for (let x = x0 + 2; x < x1; x += 5) {
      const len = 5 + hash01(x, salt + 1) * 11;
      g.beginPath();
      g.moveTo(x - 1.8, y + 4);
      g.lineTo(x + 1.8, y + 4);
      g.lineTo(x, y + 4 + len);
      g.fill();
    }
    return;
  }
  // Blades and hanging tufts.
  g.strokeStyle = shadeColor(t.cap, 1.2);
  g.lineWidth = 1;
  g.beginPath();
  for (let x = x0; x < x1; x += 3) {
    g.moveTo(x, y);
    g.lineTo(x + (hash01(x, salt + 2) - 0.5) * 5, y - 5 - hash01(x, salt + 3) * 4);
  }
  g.stroke();
  g.strokeStyle = deep;
  g.beginPath();
  for (let x = x0 + 1; x < x1; x += 6) {
    const len = 4 + hash01(x, salt + 4) * 10;
    g.moveTo(x, y + 4);
    g.quadraticCurveTo(x + 2, y + 4 + len / 2, x, y + 4 + len);
  }
  g.stroke();
}

function paintTree(g: G, t: Theme, x: number, y: number, s: number): void {
  if (t.kind === 'winter') {
    g.fillStyle = '#5b4a6a';
    g.fillRect(x - 1.5 * s, y - 5 * s, 3 * s, 6 * s);
    for (let k = 0; k < 3; k++) {
      const w = (13 - k * 3) * s;
      const by = y - (4 + k * 8) * s;
      poly(g, ['#2f7f86', '#3b939a', '#4aa8ad'][k], [[x - w, by], [x + w, by], [x, by - 14 * s]]);
      poly(g, '#ffffff', [[x - w * 0.55, by - 6.2 * s], [x, by - 14 * s], [x + w * 0.55, by - 6.2 * s], [x + w * 0.2, by - 7.6 * s], [x - w * 0.1, by - 5 * s]]);
    }
    return;
  }
  g.strokeStyle = t.kind === 'autumn' ? '#6b3a22' : '#7a5a34';
  g.lineWidth = 3 * s;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + 2 * s, y - 10 * s, x - s, y - 20 * s);
  g.moveTo(x, y - 10 * s);
  g.lineTo(x + 8 * s, y - 18 * s);
  g.stroke();
  const crown = t.kind === 'autumn' ? ['#b8301c', '#ea5a24', '#ffa02e'] : ['#2f9440', '#4fbf4a', '#93e05e'];
  drawPuff(g, [[-8, -21, 9], [8, -22, 10], [0, -29, 11], [0, -18, 9], [14, -18, 6], [-14, -17, 5]].map(([dx, dy, r]) => ({ x: x + dx * s, y: y + dy * s, r: r * s })), [shadeColor(crown[0], 0.85), crown[0], crown[1], crown[2]], [0.6, -0.8]);
}

function paintFlowers(g: G, t: Theme, x0: number, x1: number, y: number, salt: number): void {
  if (t.kind === 'winter') return;
  for (let x = x0; x < x1; x += 7) {
    if (hash01(x, salt) < 0.4) continue;
    const fy = y - 4 - hash01(x, salt + 1) * 5;
    const colour = t.mote[Math.floor(hash01(x, salt + 2) * 3)];
    for (const [dx, dy] of [[-1.6, 0], [1.6, 0], [0, -1.6], [0, 1.6]]) blob(g, x + dx, fy + dy, 1.3, colour);
    blob(g, x, fy, 1, '#ffb400');
  }
}

/** A stone basin holding one step of the river. */
function paintBasin(g: G, t: Theme, i: number): void {
  const p = POOLS[i];
  const stone = shadeColor(t.rock, 0.92);
  const [l, r] = [p.cx - p.rx, p.cx + p.rx];
  poly(g, 'rgba(15, 20, 45, 0.35)', [[l + 8, p.cy + 20], [r - 4, p.cy + 20], [p.cx + 12, p.cy + 44], [p.cx - 14, p.cy + 42]]);
  g.fillStyle = vertical(g, p.cy, p.cy + 32, [shadeColor(stone, 1.3), stone, shadeColor(stone, 0.55)]);
  g.beginPath();
  g.moveTo(l - 4, p.cy - 2);
  g.quadraticCurveTo(l, p.cy + 24, p.cx - p.rx * 0.45, p.cy + 27);
  g.quadraticCurveTo(p.cx, p.cy + 34, p.cx + p.rx * 0.5, p.cy + 26);
  g.quadraticCurveTo(r, p.cy + 22, r + 4, p.cy - 2);
  g.closePath();
  g.fill();
  g.strokeStyle = shadeColor(stone, 0.5);
  g.lineWidth = 1;
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const x = l + 10 + k * (p.rx / 3.1);
    g.moveTo(x, p.cy + 9);
    g.lineTo(x + (hash01(k, 60 + i) - 0.5) * 9, p.cy + 16 + hash01(k, 64 + i) * 7);
  }
  g.stroke();
  // Rim stones, then the water they hold.
  g.fillStyle = shadeColor(stone, 1.35);
  g.beginPath();
  g.ellipse(p.cx, p.cy, p.rx + 5, 11, 0, 0, Math.PI * 2);
  g.fill();
  const water = g.createRadialGradient(p.cx, p.cy, 4, p.cx, p.cy, p.rx);
  water.addColorStop(0, '#f4fdff');
  water.addColorStop(0.4, t.water[0]);
  water.addColorStop(1, t.water[1]);
  g.fillStyle = water;
  g.beginPath();
  g.ellipse(p.cx, p.cy - 1, p.rx, 8, 0, 0, Math.PI * 2);
  g.fill();
}

function paintPlunge(g: G, t: Theme): void {
  g.fillStyle = vertical(g, PLUNGE_Y, CANVAS_H, [t.water[0], t.water[1], shadeColor(t.water[1], 0.72)]);
  g.beginPath();
  g.moveTo(0, CANVAS_H);
  g.lineTo(0, 512);
  g.quadraticCurveTo(200, 505, 268, 490);
  g.quadraticCurveTo(340, 470, CANVAS_W, 482);
  g.lineTo(CANVAS_W, CANVAS_H);
  g.fill();
  // Boulders with the last medallion on the biggest.
  for (const [x, y, r] of [[394, 500, 20], [418, 512, 14], [281, 507, 11], [294, 515, 8]] as const) {
    g.fillStyle = 'rgba(0, 30, 60, 0.28)';
    g.beginPath();
    g.ellipse(x, y + r * 0.62, r * 1.3, r * 0.4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = vertical(g, y - r, y + r, [shadeColor(t.rock, 1.35), t.rock, shadeColor(t.rock, 0.6)]);
    g.beginPath();
    g.moveTo(x - r, y + r * 0.7);
    g.quadraticCurveTo(x - r * 1.05, y - r * 0.7, x - r * 0.2, y - r);
    g.quadraticCurveTo(x + r, y - r * 0.9, x + r * 1.05, y + r * 0.7);
    g.closePath();
    g.fill();
    // Its shaded side, turned from the sun.
    poly(g, 'rgba(24, 28, 60, 0.2)', [[x - r, y + r * 0.7], [x - r * 0.86, y - r * 0.3], [x - r * 0.4, y - r * 0.82], [x - r * 0.5, y - r * 0.05], [x - r * 0.2, y + r * 0.7]]);
  }
  if (t.kind === 'winter') {
    for (const [x, y, w] of [[352, 532, 26], [392, 540, 18], [300, 538, 15]] as const) {
      g.fillStyle = 'rgba(255, 255, 255, 0.85)';
      g.beginPath();
      g.ellipse(x, y, w, 4, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    // Lily pads, or fallen leaves on the water.
    for (const [x, y] of [[352, 533], [374, 538], [310, 536], [412, 536]] as const) {
      g.fillStyle = t.kind === 'spring' ? '#3fae4b' : '#ff8a2a';
      g.beginPath();
      g.ellipse(x, y, t.kind === 'spring' ? 8 : 5, 2.6, 0, 0.35, Math.PI * 2);
      g.lineTo(x, y);
      g.fill();
      if (t.kind === 'spring') blob(g, x + 1, y - 2, 2, '#ffb3dc');
    }
  }
}

/** The dull medallion a chain lights up. */
function paintMedallion(g: G, x: number, y: number, label: string): void {
  blob(g, x, y + 1.5, 11, 'rgba(0, 0, 0, 0.35)');
  blob(g, x, y, 11, '#e9d9a6');
  blob(g, x, y, 9.4, '#4b4a5c');
  g.fillStyle = '#e8e6f2';
  g.font = 'bold 11px monospace';
  g.fillText(label, x, y + 0.5);
}

function paintFrame(g: G, t: Theme): void {
  const [fx, fy, fw, fh] = [WELL_X - RIM, WELL_Y - RIM, PIT_W + RIM * 2, PIT_H + RIM * 2];
  g.fillStyle = 'rgba(10, 20, 50, 0.3)';
  g.fillRect(fx + 5, fy + 6, fw, fh);
  g.fillStyle = shadeColor(t.frame, 0.5);
  g.fillRect(fx, fy, fw, fh);
  // Dressed stone laid round the pit, no two quite the same shade.
  const block = (x: number, y: number, w: number, h: number, id: number) => {
    const tone = shadeColor(t.frame, 0.92 + hash01(id, 70) * 0.26);
    g.fillStyle = tone;
    g.fillRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.fillStyle = 'rgba(255, 255, 255, 0.5)';
    g.fillRect(x + 0.5, y + 0.5, w - 1, 1.5);
    g.fillRect(x + 0.5, y + 0.5, 1.5, h - 1);
    g.fillStyle = 'rgba(40, 20, 40, 0.28)';
    g.fillRect(x + 0.5, y + h - 2, w - 1, 1.5);
    g.fillRect(x + w - 2, y + 0.5, 1.5, h - 1);
  };
  for (let n = 0; n < 10; n++) {
    block(WELL_X + n * TILE, fy, TILE, RIM, n);
    block(WELL_X + n * TILE, WELL_Y + PIT_H, TILE, RIM, n + 20);
  }
  for (let n = 0; n < 20; n++) {
    block(fx, WELL_Y + n * TILE, RIM, TILE, n + 40);
    block(WELL_X + PIT_W, WELL_Y + n * TILE, RIM, TILE, n + 70);
  }
  for (const [x, y] of [[fx, fy], [WELL_X + PIT_W, fy], [fx, WELL_Y + PIT_H], [WELL_X + PIT_W, WELL_Y + PIT_H]]) {
    block(x - 1, y - 1, RIM + 2, RIM + 2, x + y);
    blob(g, x + RIM / 2, y + RIM / 2, 3.4, '#5a3d12');
    blob(g, x + RIM / 2, y + RIM / 2, 2.6, t.water[0]);
    blob(g, x + RIM / 2 - 0.8, y + RIM / 2 - 0.8, 0.9, '#ffffff');
  }
  g.fillStyle = 'rgba(10, 16, 40, 0.75)';
  g.fillRect(GAUGE.x - 1, GAUGE.y - 1, GAUGE.w + 2, GAUGE.h + 2);
}

/** Water seen through dark glass: deep enough that every block shines on it. */
function paintGlass(g: G, t: Theme): void {
  g.fillStyle = vertical(g, WELL_Y, WELL_Y + PIT_H, t.glass);
  g.fillRect(WELL_X, WELL_Y, PIT_W, PIT_H);
  g.save();
  g.beginPath();
  g.rect(WELL_X, WELL_Y, PIT_W, PIT_H);
  g.clip();
  // Light coming down through the water, soft at every edge.
  const beams = keep('cascade-beams', () =>
    pixelBake(PIT_W, PIT_H, 0.5, (x, y, plot) => {
      const lean = x + y * 0.09;
      const beam = smooth(0.5, 0.86, fbm(lean / 15, y / 420, 3, 52));
      const mote = smooth(0.45, 0.8, fbm(x / 70, y / 130, 3, 55));
      plot([190, 235, 255], (beam * 0.17 + mote * 0.06) * smooth(PIT_H, PIT_H * 0.25, y));
    })
  );
  g.imageSmoothingEnabled = true;
  g.drawImage(beams, WELL_X, WELL_Y, PIT_W, PIT_H);
  // Alternate columns are a breath lighter, which lines a piece up better
  // than a hairline grid does.
  g.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let x = 0; x < WELL_W; x += 2) g.fillRect(WELL_X + x * TILE, WELL_Y, TILE, PIT_H);
  g.fillStyle = 'rgba(210, 235, 255, 0.13)';
  for (let x = 1; x < WELL_W; x++) {
    for (let y = 1; y < WELL_H; y++) {
      g.fillRect(WELL_X + x * TILE - 1.5, WELL_Y + y * TILE - 0.5, 3, 1);
      g.fillRect(WELL_X + x * TILE - 0.5, WELL_Y + y * TILE - 1.5, 1, 3);
    }
  }
  g.fillStyle = vertical(g, WELL_Y, WELL_Y + 14, ['rgba(0, 0, 20, 0.5)', 'rgba(0, 0, 20, 0)']);
  g.fillRect(WELL_X, WELL_Y, PIT_W, 14);
  for (const [x0, x1] of [[WELL_X, WELL_X + 9], [WELL_X + PIT_W, WELL_X + PIT_W - 9]]) {
    const side = g.createLinearGradient(x0, 0, x1, 0);
    side.addColorStop(0, 'rgba(0, 0, 20, 0.42)');
    side.addColorStop(1, 'rgba(0, 0, 20, 0)');
    g.fillStyle = side;
    g.fillRect(Math.min(x0, x1), WELL_Y, 9, PIT_H);
  }
  g.restore();
}

/** What has grown over the frame: ivy, maple or snow, by gorge. */
function paintOvergrowth(g: G, t: Theme): void {
  const top = WELL_Y - RIM;
  if (t.kind === 'winter') {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(8, top + 3);
    for (let x = 8; x <= 272; x += 8) g.quadraticCurveTo(x + 4, top - 7 - hash01(x, 90) * 5, x + 8, top + 1 + hash01(x, 91) * 3);
    g.lineTo(280, top + 4);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(236, 249, 255, 0.95)';
    for (let x = 14; x < 270; x += 9) {
      const len = 3 + hash01(x, 92) * 7;
      poly(g, 'rgba(236, 249, 255, 0.95)', [[x - 1.8, top + 2], [x + 1.8, top + 2], [x, top + 3 + len]]);
    }
    return;
  }
  // Trails of leaves hanging off the top corners, kept to the frame.
  const greens = t.kind === 'spring' ? ['#2f8f3a', '#55c04a', '#9be26a'] : ['#b8301c', '#f06a26', '#ffc23a'];
  for (const [x, dir, len] of [[13, 1, 15], [267, -1, 11]] as const) {
    for (let n = 0; n < len * 2; n++) {
      const along = n < len ? n * 6 : 0;
      const down = n < len ? 0 : (n - len) * 9;
      const lx = x + dir * along + (hash01(n, 93 + x) - 0.5) * 7;
      const ly = top + 3 + down + (hash01(n, 94 + x) - 0.5) * 7;
      g.fillStyle = greens[Math.floor(hash01(n, 95 + x) * 3)];
      g.beginPath();
      g.ellipse(lx, ly, 4.2, 2.5, hash01(n, 96 + x) * 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (t.kind === 'spring') {
    for (const [x, y] of [[24, top + 1], [58, top + 3], [13, top + 56], [246, top + 2], [267, top + 40]] as const) {
      for (let k = 0; k < 5; k++) blob(g, x + Math.cos(k * 1.257) * 2.4, y + Math.sin(k * 1.257) * 2.4, 1.8, '#ff9fd0');
      blob(g, x, y, 1.4, '#ffe14a');
    }
  }
}

function paintNextBoard(g: G, t: Theme, next: string, title: string): void {
  const { x, y, w, h, cx } = NEXT;
  g.strokeStyle = '#5a4630';
  g.lineWidth = 2;
  g.beginPath();
  for (const px of [x + 14, x + w - 14]) {
    g.moveTo(px, 0);
    g.lineTo(px, h + y + 14);
  }
  g.stroke();
  const wood = t.kind === 'winter' ? '#8f7fb0' : '#b27a45';
  const plank = (px: number, py: number, pw: number, ph: number) => {
    g.fillStyle = 'rgba(10, 20, 50, 0.3)';
    g.fillRect(px + 3, py + 4, pw, ph);
    g.fillStyle = vertical(g, py, py + ph, [shadeColor(wood, 1.25), wood, shadeColor(wood, 0.75)]);
    g.fillRect(px, py, pw, ph);
    g.strokeStyle = 'rgba(60, 28, 20, 0.3)';
    g.lineWidth = 1;
    g.beginPath();
    for (let ly = py + 5; ly < py + ph - 2; ly += 6) {
      g.moveTo(px + 2, ly);
      g.quadraticCurveTo(px + pw * hash01(ly, 97), ly + 3, px + pw - 2, ly);
    }
    g.stroke();
    g.strokeStyle = shadeColor(wood, 0.45);
    g.lineWidth = 1.5;
    g.strokeRect(px + 0.75, py + 0.75, pw - 1.5, ph - 1.5);
    g.fillStyle = 'rgba(255, 255, 255, 0.45)';
    g.fillRect(px + 2, py + 2, pw - 4, 1);
    for (const nx of [px + 6, px + pw - 6]) blob(g, nx, py + 7, 1.8, '#ffe08a');
  };
  plank(x, y, w, h);
  plank(cx - 46, y + h + 5, 92, 18);
  const sign = (text: string, sy: number, size: number) => {
    g.font = `bold ${size}px monospace`;
    g.fillStyle = 'rgba(50, 20, 10, 0.75)';
    g.fillText(text, cx, sy + 1.2);
    g.fillStyle = '#fff6d8';
    g.fillText(text, cx, sy);
  };
  sign(next.toUpperCase(), y + 12, 13);
  sign(title.toUpperCase(), y + h + 14.5, 12);
  g.fillStyle = 'rgba(30, 12, 20, 0.6)';
  g.fillRect(x + 8, y + 21, w - 16, h - 29);
  g.fillStyle = vertical(g, y + 23, y + h - 10, t.glass);
  g.fillRect(x + 10, y + 23, w - 20, h - 33);
}

/** The still body of one fall; its edges wander, so it never reads as a pipe. */
function paintFall(g: G, t: Theme, f: (typeof FALLS)[number], i: number): void {
  const edge = (y: number, side: number) => {
    const down = (y - f.y0) / (f.y1 - f.y0);
    return Math.sin(y * 0.11 + side * 2 + i) * 1.1 + down * down * 6;
  };
  const sheet = (grow: number, colour: string | CanvasGradient) => {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(f.x + 2, f.y0 - 4);
    g.quadraticCurveTo(f.x + f.w / 2, f.y0 - 7, f.x + f.w - 2, f.y0 - 4);
    for (let y = f.y0; y <= f.y1; y += 4) g.lineTo(f.x + f.w + edge(y, 1) + grow, y);
    for (let y = f.y1; y >= f.y0; y -= 4) g.lineTo(f.x - edge(y, 0) - grow, y);
    g.closePath();
    g.fill();
  };
  sheet(4, 'rgba(20, 40, 80, 0.22)');
  sheet(0, t.water[1]);
  sheet(-1.4, t.water[0]);
  // The water comes over in ropes: broad flat bands that run the whole drop.
  for (const [at, wide, tone] of [[0.2, 0.2, '#e9faff'], [0.47, 0.12, shadeColor(t.water[1], 1.12)], [0.62, 0.11, '#ffffff'], [0.83, 0.16, '#e9faff']] as const) {
    g.fillStyle = tone;
    g.beginPath();
    const rope = (y: number, side: number) => {
      const down = (y - f.y0) / (f.y1 - f.y0);
      const mid = f.x + f.w * at + (at - 0.5) * down * down * 10 + Math.sin(y * 0.07 + at * 9 + i) * 1.2;
      return mid + side * f.w * wide * (0.3 + 0.26 * Math.sin(down * 3 + at * 11)) ;
    };
    for (let y = f.y0 - 3; y <= f.y1; y += 5) g.lineTo(rope(y, 1), y);
    for (let y = f.y1; y >= f.y0 - 3; y -= 5) g.lineTo(rope(y, -1), y);
    g.fill();
  }
  // One white curl where it breaks over the lip, hanging in short uneven tongues.
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(f.x - 1.5, f.y0 - 1);
  g.quadraticCurveTo(f.x + f.w / 2, f.y0 - 9, f.x + f.w + 1.5, f.y0 - 1);
  const tongues = Math.round(f.w / 6);
  for (let n = tongues; n > 0; n--) {
    const x1 = f.x + f.w + 1.5 - ((tongues - n + 1) * (f.w + 3)) / tongues;
    const x0 = x1 + (f.w + 3) / tongues;
    const long = 2 + hash01(n + i * 8, 39) * 7;
    g.bezierCurveTo(x0 - 0.4, f.y0 + long + 2, x1 + 1.6, f.y0 + long + 2, x1, f.y0 - 0.5);
  }
  g.closePath();
  g.fill();
  const [mx, r] = [f.x + f.w / 2, f.w * 0.85 + 6];
  const mist = g.createRadialGradient(mx, f.y1, 2, mx, f.y1, r);
  mist.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
  mist.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = mist;
  g.fillRect(mx - r, f.y1 - r, r * 2, r + 7);
}

/** Paints one gorge complete, in logical coordinates. */
export function paintScene(g: G, t: Theme, labels: { next: string; title: string }): void {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  paintSky(g, t);
  paintTree(g, t, 283, 168, 1.05);
  paintTree(g, t, 414, 164, 1.25);
  paintRock(g, t);
  // The river above, coming round the hill to the first lip.
  poly(g, t.kind === 'winter' ? '#e3e9fd' : shadeColor(t.cap, 0.86), [[300, 172], [322, 160], [384, 160], [402, 172], [372, 182], [328, 182]]);
  g.fillStyle = vertical(g, 158, 180, [t.water[1], t.water[0]]);
  g.beginPath();
  g.moveTo(356, 158);
  g.quadraticCurveTo(326, 168, 330, 180);
  g.lineTo(370, 180);
  g.quadraticCurveTo(362, 168, 372, 158);
  g.fill();
  paintGrassLine(g, t, 264, 326, 169, 21);
  paintGrassLine(g, t, 376, 436, 168, 22);
  paintFlowers(g, t, 270, 326, 168, 26);
  paintFlowers(g, t, 378, 432, 167, 27);
  if (t.kind === 'spring') {
    // A rainbow standing in the spray.
    ['#ff5d6c', '#ffb03a', '#fff04d', '#6fe07a', '#5fb8ff', '#b78bff'].forEach((c, k) => {
      g.globalAlpha = 0.42;
      g.strokeStyle = c;
      g.lineWidth = 3.2;
      g.beginPath();
      g.arc(352, 500, 92 - k * 3, Math.PI * 1.08, Math.PI * 1.92);
      g.stroke();
    });
    g.globalAlpha = 1;
  }
  paintPlunge(g, t);
  // Each fall's body goes in behind the basin above it and before the one
  // below, so water always pours over a lip and into a pool.
  FALLS.forEach((f, i) => {
    if (i < 3) paintBasin(g, t, i);
    paintFall(g, t, f, i);
  });
  for (const [x, y, w] of [[404, 254, 22], [276, 330, 14], [420, 404, 18], [276, 420, 26], [410, 330, 24]]) {
    paintGrassLine(g, t, x - w / 2, x + w / 2, y, x);
    paintFlowers(g, t, x - w / 2, x + w / 2, y, x + 5);
  }
  if (t.kind === 'winter') {
    // Ice crystals grown out of the wall.
    for (const [x, y, s] of [[414, 292, 1.2], [282, 392, 1], [416, 372, 0.9], [276, 288, 1]] as const) {
      for (const [dx, lean, hgt] of [[-5, -4, 13], [5, 5, 15], [0, 0, 22]]) {
        poly(g, '#8fd8ff', [[x + (dx - 3) * s, y], [x + (dx + lean - 2) * s, y - hgt * s], [x + (dx + lean) * s, y - (hgt + 5) * s], [x + dx * s, y]]);
        poly(g, '#e6f8ff', [[x + dx * s, y], [x + (dx + lean) * s, y - (hgt + 5) * s], [x + (dx + lean + 2.4) * s, y - hgt * s], [x + (dx + 3.4) * s, y]]);
      }
    }
  }
  POOLS.forEach((p, i) => paintMedallion(g, p.mx, p.my, `×${i + 2}`));
  paintNextBoard(g, t, labels.next, labels.title);
  paintFrame(g, t);
  paintGlass(g, t);
  paintOvergrowth(g, t);
}

// --- What moves ---------------------------------------------------------------

/**
 * Falling water, foam and lit medallions. `flow` is distance travelled rather
 * than time, so a surge can speed the river up without its streaks jumping.
 * `surge` is 0 to 1 and `lit` the chain link reached (2 lights the first pool).
 */
export function drawWater(ctx: G, t: Theme, flow: number, surge: number, lit: number): void {
  for (const [salt, colour, share] of [
    [5, t.water[1], 5],
    [1, '#ffffff', 9]
  ] as const) {
    ctx.fillStyle = colour;
    ctx.globalAlpha = salt === 1 ? 0.9 : 0.55;
    ctx.beginPath();
    FALLS.forEach((f, i) => {
      const count = Math.round((share + surge * 6) * (f.w / 30));
      for (let n = 0; n < count; n++) {
        const id = i * 40 + n;
        const len = 34 + hash01(id, salt) * 40;
        const span = f.y1 - f.y0 + len;
        const head = ((flow * (0.8 + hash01(id, salt + 1) * 0.5) + hash01(id, salt + 2) * span) % span) + f.y0;
        const top = Math.max(f.y0, head - len);
        const bottom = Math.min(f.y1, head);
        const half = 0.5 + hash01(id, salt + 3) * 0.7;
        const x = f.x + 2 + hash01(id, 9 + salt) * (f.w - 4);
        // A thread of water: long, drawn out fine behind a rounded head.
        ctx.moveTo(x, top);
        ctx.quadraticCurveTo(x + half * 0.7, bottom - half * 8, x + half, bottom - half);
        ctx.arc(x, bottom - half, half, 0, Math.PI);
        ctx.quadraticCurveTo(x - half * 0.7, bottom - half * 8, x, top);
      }
    });
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Foam boiling at each foot, and rings going out across the pool.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  FALLS.forEach((f, i) => {
    // One bank of foam, its top heaving in scallops and its foot flat on the pool.
    const n = Math.round(f.w / 5) + 2;
    const l = f.x - 7 - surge * 4;
    const step = (f.w + 14 + surge * 8) / n;
    ctx.moveTo(l, f.y1 + 1);
    for (let k = 0; k < n; k++) {
      const beat = Math.sin(flow * 0.1 + hash01(k + i * 12, 31) * 6.3);
      const heap = Math.sin(((k + 0.5) / n) * Math.PI);
      const up = (2 + heap * 4 + hash01(k + i * 12, 32) * 2.4 + beat * 1.3) * (1 + surge * 0.8);
      ctx.bezierCurveTo(l + k * step - 1, f.y1 - up * 1.35, l + (k + 1) * step + 1, f.y1 - up * 1.35, l + (k + 1) * step, f.y1 - heap * 0.8);
    }
    ctx.quadraticCurveTo(f.x + f.w / 2, f.y1 + 5.5, l, f.y1 + 1);
  });
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  POOLS.forEach((p, i) => {
    const f = FALLS[i];
    const fx = f.x + f.w / 2;
    const room = Math.min(p.cx + p.rx - fx, fx - (p.cx - p.rx)) - 2;
    for (let k = 0; k < 2; k++) {
      const grow = (flow * 0.006 + k / 2 + i * 0.3) % 1;
      const rx = f.w * 0.5 + Math.max(4, room - f.w * 0.5) * grow;
      ctx.moveTo(fx + rx, p.cy);
      ctx.ellipse(fx, p.cy, rx, 2 + 5 * grow, 0, 0, Math.PI);
    }
  });
  // Ripples on the river under the well.
  for (let n = 0; n < 9; n++) {
    const x = ((hash01(n, 35) * 460 + flow * 0.25) % 460) - 14;
    const y = 527 + hash01(n, 36) * 17;
    if (x > 270 || y > 532) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 6, y - 2.4, x + 13, y);
    }
  }
  ctx.stroke();

  for (let i = 0; i < 4 && i + 2 <= lit; i++) {
    const p = POOLS[i];
    const pulse = 0.5 + 0.5 * Math.sin(flow * 0.06 + i);
    blob(ctx, p.mx, p.my, 21 + pulse * 3, 'rgba(255, 236, 120, 0.25)');
    blob(ctx, p.mx, p.my, 16 + pulse * 2, 'rgba(255, 236, 120, 0.45)');
    blob(ctx, p.mx, p.my, 12, '#fff7cf');
    blob(ctx, p.mx, p.my, 10, '#ffb300');
    ctx.fillStyle = '#4a1200';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`×${i + 2}`, p.mx, p.my + 0.5);
  }
}

/** One of three small clouds, lit from the sun's side of each gorge's sky. */
const cloud = (n: number, t: Theme) =>
  keep(`cascade-cloud-${n}-${t.kind}`, () => {
    const sheet = document.createElement('canvas');
    sheet.width = 320;
    sheet.height = 128;
    const c = sheet.getContext('2d');
    if (c) {
      c.scale(4, 4);
      c.beginPath();
      c.rect(0, 0, 80, 27);
      c.clip();
      drawPuff(
        c,
        Array.from({ length: 7 }, (_, k) => {
          const heap = Math.sin(((k + 0.7) / 7.4) * Math.PI);
          return { x: 11 + k * 9.6, y: 25 - heap * 6 - hash01(k + n * 9, 59) * 2, r: 5 + heap * (3.4 + hash01(k + n * 9, 60) * 4) };
        }),
        t.kind === 'autumn' ? ['#f0b99a', '#ffe3c4', '#fff8ea'] : ['#b9d8f2', '#e4f2fd', '#ffffff'],
        [0.5, -0.8]
      );
    }
    return sheet;
  });

/** Clouds in the strip over the well, and whatever the season lets drift. */
export function drawAir(ctx: G, t: Theme, clock: number): void {
  ctx.save();
  // The strip is only this wide: a puff past the NEXT board would sit on it.
  ctx.beginPath();
  ctx.rect(0, 0, NEXT.x - 4, WELL_Y - RIM);
  ctx.clip();
  const smoothing = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  for (let n = 0; n < 4; n++) {
    const wide = 46 + hash01(n, 57) * 26;
    const x = ((n * 97 + hash01(n, 58) * 30 + clock * (3 + n * 0.5)) % 370) - 78;
    ctx.drawImage(cloud(n % 3, t), x, 3 + hash01(n, 50) * 7, wide, wide * 0.4);
  }
  ctx.imageSmoothingEnabled = smoothing;
  ctx.restore();
  for (let n = 0; n < 12; n++) {
    const speed = t.kind === 'winter' ? 15 : 11;
    const y = 172 + ((hash01(n, 51) * 372 + clock * speed * (0.7 + hash01(n, 52) * 0.7)) % 372);
    const x = 292 + hash01(n, 53) * 128 + Math.sin(clock * 0.9 + n * 1.7) * 11;
    const colour = t.mote[n % 3];
    if (t.kind === 'winter') {
      blob(ctx, x, y, 1.2 + hash01(n, 54) * 1.4, colour);
    } else if (t.kind === 'autumn' || n > 3) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      const s = t.kind === 'autumn' ? 1 : 0.65;
      ctx.ellipse(x, y, 4 * s, (0.8 + Math.abs(Math.sin(clock * 2 + n)) * 1.6) * s, Math.sin(clock + n) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Butterflies keep to the banks rather than sinking with the petals.
      const bx = 350 + Math.sin(clock * 0.5 + n * 2.2) * 66;
      const by = 210 + n * 82 + Math.sin(clock * 1.1 + n) * 18;
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(clock * 9 + n));
      ctx.fillStyle = ['#ff7a3c', '#fff27a', '#ff8fd2', '#ffffff'][n];
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(bx, by);
        ctx.ellipse(bx + side * 3.2 * flap, by - 1.4, 3.4 * flap, 3.2, 0, 0, Math.PI * 2);
        ctx.moveTo(bx, by);
        ctx.ellipse(bx + side * 2.4 * flap, by + 2.6, 2.4 * flap, 2.2, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.fillStyle = '#3a2338';
      ctx.fillRect(bx - 0.6, by - 3, 1.2, 7);
    }
  }
}
