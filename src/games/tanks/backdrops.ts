/**
 * The five places Tank Duel is fought in, as still paintings: the sky, the sun
 * and everything on the horizon, one per arena, each at its own time of day.
 * They are baked once per arena (see scene.ts), so nothing here is on the
 * frame budget. Scatter comes from `hash01`, never `Math.random`, which the
 * match draws its terrain, wind and CPU aim from.
 */
import { drawPuff, hash01, shadeColor } from '../engine';
import type { ArenaType } from './terrain';
import { WIDTH, HEIGHT } from './match';
import { drawBank, drawButte, drawPeak, drawTree, noise, type Butte, type Face, type Strata } from './vista';

export const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;
type Point = readonly [number, number];

export function disc(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export function poly(ctx: Ctx, points: readonly Point[], color: string | CanvasGradient): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

/** A vertical gradient from evenly or explicitly placed stops. */
export function vertical(ctx: Ctx, y0: number, y1: number, stops: readonly (readonly [number, string])[]): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

function sun(ctx: Ctx, x: number, y: number, r: number, core: string, glow: string, reach: number): void {
  const halo = ctx.createRadialGradient(x, y, r * 0.6, x, y, reach);
  halo.addColorStop(0, `rgba(${glow}, 0.85)`);
  halo.addColorStop(0.3, `rgba(${glow}, 0.32)`);
  halo.addColorStop(1, `rgba(${glow}, 0)`);
  ctx.fillStyle = halo;
  ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
  disc(ctx, x, y, r, core);
}

/** A fir: boughs in tiers, drooping, each with the snow it holds. */
function pine(ctx: Ctx, x: number, y: number, s: number, dark: string, snow: string): void {
  const salt = Math.floor(x * 7);
  ctx.fillStyle = '#3a2f33';
  ctx.fillRect(x - s * 0.025, y - s * 0.12, s * 0.05, s * 0.14);
  const tiers = 7;
  for (let k = 0; k < tiers; k++) {
    const u = k / tiers;
    const base = y - s * (0.07 + u * 0.84);
    const w = s * 0.29 * (1 - u * 0.86);
    const h = s * 0.2 * (1 - u * 0.3);
    const jag = (side: number, n: number) => w * side * (1 - n * 0.3) * (0.86 + hash01(k * 5 + n + salt, 621) * 0.24);
    ctx.fillStyle = shadeColor(dark, 0.72 + u * 0.34);
    ctx.beginPath();
    ctx.moveTo(x, base - h);
    for (let n = 2; n >= 0; n--) {
      ctx.lineTo(x + jag(1, n), base - n * h * 0.24 + s * 0.02);
      ctx.lineTo(x + jag(1, n) * 0.76, base - n * h * 0.24 - s * 0.012);
    }
    for (let n = 0; n < 3; n++) {
      ctx.lineTo(x + jag(-1, n) * 0.76, base - n * h * 0.24 - s * 0.012);
      ctx.lineTo(x + jag(-1, n), base - n * h * 0.24 + s * 0.02);
    }
    ctx.closePath();
    ctx.fill();
    // Snow lies on the side the light comes from.
    ctx.fillStyle = snow;
    ctx.beginPath();
    ctx.moveTo(x, base - h);
    ctx.lineTo(x + w * 0.25, base - h * 0.42);
    ctx.lineTo(x - w * 0.05, base - h * 0.3);
    ctx.lineTo(x - w * 0.3, base - h * 0.06);
    ctx.lineTo(x - w * 0.84, base - h * 0.02);
    ctx.closePath();
    ctx.fill();
  }
}

/** A rise of land from one side of the frame to the other, filled down to its foot. */
function land(ctx: Ctx, line: (x: number) => number, fill: string | CanvasGradient, foot = HEIGHT): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, foot);
  for (let x = 0; x <= WIDTH; x += 4) ctx.lineTo(x, line(x));
  ctx.lineTo(WIDTH, foot);
  ctx.closePath();
  ctx.fill();
}

function shadowUnder(ctx: Ctx, x: number, y: number, s: number, tone: string): void {
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.ellipse(x, y, s * 0.52, s * 0.1, 0, 0, TAU);
  ctx.fill();
}

// ── Hills: a summer morning over farmland ────────────────────────────────────

/** The windmill's hub, shared with the live sails in scene.ts. */
export const WINDMILL = { x: 556, y: 214 };

const LEAVES = ['#2c6638', '#3f8a40', '#62ab48', '#92cb58'];
const SUMMER = [0.5, -0.8] as const;

/** One hill of fields: where its skyline runs, how far it comes down, and how big its fields look. */
interface Farm {
  line: (x: number) => number;
  deep: number;
  field: number;
  grass: string;
  crops: readonly string[];
  /** Hedge and tree height here. */
  hedge: number;
  seed: number;
}

const FARMS: readonly Farm[] = [
  { line: x => 238 - noise(x / 190 + 0.4, 201) * 30, deep: 44, field: 62, grass: '#a4cf86', crops: ['#b8d98c', '#dcd890', '#93c47f', '#cbd98a', '#a9cd7e'], hedge: 2, seed: 210 },
  { line: x => 268 - noise(x / 170 + 2.1, 202) * 30, deep: 60, field: 84, grass: '#86c063', crops: ['#9acb62', '#e6d56f', '#74b45a', '#c3d469', '#d3b566', '#8cc561'], hedge: 3.2, seed: 220 },
  { line: x => 308 - noise(x / 210 + 5.3, 203) * 36, deep: 84, field: 118, grass: '#6db350', crops: ['#7fc04f', '#efd560', '#5da44a', '#b4cf56', '#cfa257', '#73b84c'], hedge: 5, seed: 230 },
  { line: x => 362 - noise(x / 240 + 8.7, 204) * 34, deep: 110, field: 170, grass: '#5aa643', crops: ['#66b145', '#a9cc4e', '#4f9a40', '#e3c653', '#5fac44'], hedge: 7.4, seed: 240 }
];

/** A hill's fields, laid out from the skyline down and opening towards the eye. */
function farm(ctx: Ctx, f: Farm): void {
  const { line, deep, field, seed, crops, hedge } = f;
  const count = Math.ceil(WIDTH / field) + 4;
  /** A field boundary, by number, `t` of the way down the hill. */
  const side = (k: number, t: number) => {
    const at = (k - 2 + (hash01(k, seed) - 0.5) * 0.5) * field;
    const spread = WIDTH / 2 + (at - WIDTH / 2) * (1 + t * 0.55);
    return spread + Math.sin(t * 2.6 + k) * field * 0.09;
  };
  const down = (x: number, t: number) => line(Math.max(0, Math.min(WIDTH, x))) + deep * t ** 1.25;
  const edge = (k: number, t: number): Point => [side(k, t), down(side(k, t), t)];
  ctx.save();
  land(ctx, line, f.grass);
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT);
  for (let x = 0; x <= WIDTH; x += 4) ctx.lineTo(x, line(x) + 0.4);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.clip();
  const steps = [0, 0.25, 0.5, 0.75, 1];
  const hedges: (readonly [number, number, number, number])[] = [];
  for (let k = 0; k < count; k++) {
    const cut = 0.36 + hash01(k, seed + 1) * 0.22;
    for (const [part, t0, t1] of [[0, 0, cut], [1, cut, 1]] as const) {
      const tone = crops[Math.floor(hash01(k * 2 + part, seed + 2) * crops.length)];
      const at = (u: number, t: number): Point => {
        const l = edge(k, t);
        const r = edge(k + 1, t);
        const x = l[0] + (r[0] - l[0]) * u;
        return [x, down(x, t)];
      };
      const span = steps.map(q => t0 + (t1 - t0) * q);
      const rim = [...span.map(t => at(0, t)), ...steps.map(u => at(u, t1)), ...span.slice().reverse().map(t => at(1, t)), ...steps.slice().reverse().map(u => at(u, t0))];
      poly(ctx, rim, tone);
      // Drills run with the field in some and across it in others.
      ctx.strokeStyle = shadeColor(tone, 0.88);
      ctx.lineWidth = Math.max(0.5, hedge * 0.2);
      const rows = 5 + Math.floor(hash01(k * 2 + part, seed + 3) * 4);
      const along = hash01(k * 2 + part, seed + 4) < 0.62;
      ctx.beginPath();
      for (let n = 1; n < rows; n++) {
        const u = n / rows;
        steps.forEach((q, i) => {
          const p = along ? at(u, t0 + (t1 - t0) * q) : at(q, t0 + (t1 - t0) * u);
          if (i) ctx.lineTo(...p);
          else ctx.moveTo(...p);
        });
      }
      ctx.stroke();
      if (part) hedges.push([k, 0.02, k + 1, cut]);
    }
    hedges.push([k, 0, k, 1]);
  }
  // Hedgerows: bushes shoulder to shoulder, larger as they come nearer.
  for (const [from, t0, to, t1] of hedges) {
    const level = from !== to;
    const reach = level ? side(to, t1) - side(from, t1) : deep * 1.1;
    const n = Math.max(4, Math.round(reach / (hedge * 1.1)));
    for (const [tone, dx, dy, size] of [['#2f6f3c', 0, 0, 1], ['#4f9a45', 0.16, -0.24, 0.72]] as const) {
      ctx.fillStyle = tone;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const t = level ? t1 : t0 + (t1 - t0) * u;
        const x = level ? side(from, t1) + reach * u : side(from, t);
        const salt = from * 40 + i + (level ? 900 : 0);
        if (hash01(salt, seed + 5) < 0.1) continue;
        const r = hedge * (0.42 + t * 0.34) * (0.75 + hash01(salt, seed + 6) * 0.5);
        const y = down(x, t) - r * 0.5;
        ctx.moveTo(x + dx * r + r * size, y + dy * r);
        ctx.arc(x + dx * r, y + dy * r, r * size, 0, TAU);
      }
      ctx.fill();
    }
  }
  // Trees stand where hedges meet.
  for (let k = 0; k < count; k++) {
    for (const t of [0.1, 0.42, 0.8]) {
      const roll = hash01(k * 5 + t * 10, seed + 7);
      if (roll < 0.42) continue;
      const x = side(k, t) + (roll - 0.7) * field * 0.3;
      const s = hedge * (2.5 + roll * 1.4) * (0.7 + t * 0.4);
      shadowUnder(ctx, x - s * 0.24, down(x, t), s, 'rgba(24, 66, 44, 0.34)');
      drawTree(ctx, x, down(x, t) + 0.5, s, k + Math.round(t * 9), LEAVES, SUMMER);
    }
  }
  ctx.restore();
}

function paintHills(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, 270, [[0, '#2f8fe4'], [0.45, '#77c3f4'], [0.8, '#c3e8f8'], [1, '#eef6e2']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  sun(ctx, 672, 66, 23, '#fffbe4', '255, 246, 200', 210);
  // High cloud, thin and swept one way.
  for (let i = 0; i < 9; i++) cirrus(ctx, hash01(i, 191) * WIDTH, 26 + i * 15, 70 + hash01(i, 192) * 90, 'rgba(255, 255, 255, 0.3)', i);
  for (const [base, tall, wide, tone, seed] of [[214, 52, 150, '#a5c9e4', 205], [226, 42, 110, '#8fb9d3', 206], [238, 34, 170, '#8dbfb6', 207]] as const) {
    land(ctx, x => base - noise(x / wide + 1.3, seed) * tall, tone);
  }
  FARMS.forEach((f, i) => {
    farm(ctx, f);
    // The air between one hill and the next.
    if (i < 2) land(ctx, f.line, `rgba(196, 228, 226, ${0.3 - i * 0.16})`);
    if (!i) village(ctx, f.line);
    if (i === 0) mill(ctx);
  });
  for (let i = 0; i < 14; i++) {
    const f = FARMS[2 + (i % 2)];
    const x = 60 + hash01(i, 35) * 680;
    const y = f.line(x) + 16 + hash01(i, 36) * 26;
    const s = i % 2 ? 3.1 : 2.3;
    const side = hash01(i, 37) < 0.5 ? 1 : -1;
    shadowUnder(ctx, x, y + s * 0.85, s * 2.4, 'rgba(24, 66, 44, 0.34)');
    ctx.fillStyle = '#3d3a40';
    for (const lx of [-0.6, 0.55]) ctx.fillRect(x + lx * s - 0.4, y, 0.8, s * 0.9);
    disc(ctx, x + side * s * 1.05, y - s * 0.3, s * 0.42, '#3d3a40');
    for (const [dx, dy, r, tone] of [[0, 0, 0.78, '#cfd6d2'], [-0.5, -0.1, 0.62, '#f4f3ea'], [0.45, -0.14, 0.64, '#ffffff'], [0, -0.32, 0.62, '#ffffff']] as const) disc(ctx, x + dx * s, y + dy * s, r * s, tone);
  }
}

/** A mare's tail: a few tapering strokes that share one sweep. */
function cirrus(ctx: Ctx, x: number, y: number, long: number, tone: string, seed: number): void {
  ctx.fillStyle = tone;
  for (let k = 0; k < 3; k++) {
    const at = x + (hash01(k + seed * 5, 193) - 0.5) * long * 0.7;
    const dy = (k - 1) * 5.4;
    const l = long * (0.5 + hash01(k + seed * 5, 194) * 0.5);
    const fat = 2 + hash01(k + seed * 5, 195) * 3.4;
    ctx.beginPath();
    ctx.moveTo(at - l, y + dy + 5);
    ctx.quadraticCurveTo(at, y + dy - 3 - fat, at + l * 0.8, y + dy - 9);
    ctx.quadraticCurveTo(at + l * 0.1, y + dy + fat, at - l, y + dy + 5);
    ctx.fill();
  }
}

/** A church and three houses on the far hill's crest. */
function village(ctx: Ctx, line: (x: number) => number): void {
  for (const [hx, hw, roof] of [[250, 17, '#c9543c'], [274, 14, '#b8452f'], [204, 15, '#cf6245']] as const) {
    const y = line(hx + 8) + 3;
    ctx.fillStyle = 'rgba(30, 60, 40, 0.35)';
    ctx.fillRect(hx - 6, y - 1, hw + 5, 2.6);
    ctx.fillStyle = '#fff1d8';
    ctx.fillRect(hx, y - 10, hw, 11);
    ctx.fillStyle = 'rgba(96, 82, 110, 0.42)';
    ctx.fillRect(hx, y - 10, hw * 0.34, 11);
    poly(ctx, [[hx - 2, y - 9.5], [hx + 4, y - 18], [hx + hw - 3, y - 18], [hx + hw + 2, y - 9.5]], roof);
    poly(ctx, [[hx - 2, y - 9.5], [hx + 4, y - 18], [hx + 5.6, y - 18], [hx + hw * 0.36, y - 9.5]], shadeColor(roof, 0.68));
    ctx.fillStyle = shadeColor(roof, 0.8);
    ctx.fillRect(hx + hw * 0.7, y - 21, 2.4, 5);
    ctx.fillStyle = '#4c6a8c';
    ctx.fillRect(hx + hw * 0.5, y - 7, 2.6, 3.6);
    ctx.fillRect(hx + hw * 0.76, y - 7, 2.6, 3.6);
  }
  const cy = line(232) + 3;
  ctx.fillStyle = '#eadbbf';
  ctx.fillRect(227, cy - 25, 11, 26);
  ctx.fillStyle = 'rgba(80, 76, 110, 0.42)';
  ctx.fillRect(227, cy - 25, 4, 26);
  poly(ctx, [[225.5, cy - 24.5], [232.5, cy - 44], [239.5, cy - 24.5]], '#6d8b9c');
  poly(ctx, [[225.5, cy - 24.5], [232.5, cy - 44], [231, cy - 24.5]], '#45607a');
  disc(ctx, 234.4, cy - 19, 1.7, '#4c6a8c');
  for (const [x, s] of [[195, 13], [243, 11], [294, 14], [302, 10]] as const) drawTree(ctx, x, line(x) + 3, s, Math.round(x), LEAVES, SUMMER);
}

function mill(ctx: Ctx): void {
  const foot = 258;
  shadowUnder(ctx, 548, foot, 40, 'rgba(24, 66, 44, 0.3)');
  poly(ctx, [[547.5, foot], [551, 212], [561, 212], [565.5, foot]], '#fff8e8');
  poly(ctx, [[547.5, foot], [551, 212], [554.6, 212], [553.4, foot]], '#b9aaae');
  poly(ctx, [[553.4, foot], [554.6, 212], [557, 212], [557.4, foot]], '#e6dac8');
  poly(ctx, [[549, 213], [551.5, 206], [556, 203], [560.5, 206], [563, 213]], '#b8482f');
  poly(ctx, [[549, 213], [551.5, 206], [556, 203], [554.4, 213]], '#7d342a');
  ctx.fillStyle = '#5b4030';
  ctx.fillRect(555.5, foot - 9, 4.6, 9);
  ctx.fillRect(557.6, 226, 2.6, 4);
  ctx.fillRect(556, 239, 2.6, 4);
}

// ── Canyon: a red desert at high noon ────────────────────────────────────────

/** Where the river runs at a depth, and how wide. */
const river = (z: number) => 388 + Math.sin(z * 9.5 + 0.6) * (18 + z * 66) * (0.35 + z);
const riverWidth = (z: number) => 3 + z * 42;

function saguaro(ctx: Ctx, x: number, y: number, s: number, color: string): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [tone, width, dx] of [[shadeColor(color, 0.62), 0.2, 0], [color, 0.13, 0.025], [shadeColor(color, 1.42), 0.035, 0.06]] as const) {
    ctx.strokeStyle = tone;
    ctx.lineWidth = s * width;
    const at = x + s * dx;
    ctx.beginPath();
    ctx.moveTo(at, y);
    ctx.lineTo(at, y - s);
    ctx.moveTo(at, y - s * 0.4);
    ctx.lineTo(at - s * 0.27, y - s * 0.46);
    ctx.lineTo(at - s * 0.3, y - s * 0.76);
    ctx.moveTo(at, y - s * 0.28);
    ctx.lineTo(at + s * 0.25, y - s * 0.35);
    ctx.lineTo(at + s * 0.28, y - s * 0.6);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function paintCanyon(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, 300, [[0, '#1b86c4'], [0.42, '#5cc0dc'], [0.78, '#bfe6de'], [1, '#fbe5c2']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  sun(ctx, 300, 54, 24, '#ffffff', '255, 250, 220', 230);
  for (let i = 0; i < 6; i++) cirrus(ctx, 420 + hash01(i, 196) * 420, 40 + i * 21, 60 + hash01(i, 197) * 80, 'rgba(255, 250, 236, 0.26)', i + 20);

  const row = (foot: number, look: Strata, buttes: readonly Butte[]) => buttes.forEach(b => drawButte(ctx, b, foot, look));
  row(288, { beds: ['#eec0a6', '#e8b096', '#f2ccb2'], bed: 9, shade: 'rgba(206, 140, 134, 0.5)', scree: '#eec2a6', screeShade: '#e0a992', talus: 14 }, [
    { x: 60, w: 150, top: 212, seed: 1 }, { x: 330, w: 78, top: 224, seed: 2 }, { x: 474, w: 76, top: 190, seed: 3 }, { x: 640, w: 32, top: 168, seed: 4 }, { x: 704, w: 20, top: 194, seed: 5 }, { x: 784, w: 90, top: 206, seed: 6 }
  ]);
  row(296, { beds: ['#dd8d66', '#d0764f', '#e8a47a', '#c96c4a'], bed: 12, shade: 'rgba(146, 58, 62, 0.42)', scree: '#e29c74', screeShade: '#c97c5c', talus: 26 }, [
    { x: 232, w: 74, top: 152, seed: 11 }, { x: 150, w: 30, top: 184, seed: 12 }, { x: 560, w: 112, top: 166, seed: 13 }, { x: 668, w: 28, top: 198, seed: 14 }
  ]);
  const near: Strata = { beds: ['#d5673f', '#c24f30', '#e38653', '#b2432c', '#d97548'], bed: 14, shade: 'rgba(104, 26, 44, 0.46)', scree: '#d9794f', screeShade: '#b4553a', talus: 34 };

  // The floor, and the river that cut the place.
  ctx.fillStyle = vertical(ctx, 286, HEIGHT, [[0, '#f3cda4'], [0.4, '#eeb27a'], [1, '#d58a55']]);
  ctx.fillRect(0, 286, WIDTH, HEIGHT - 286);
  const depth = (z: number) => 300 + z * 150;
  const bank = (grow: number, tone: string | CanvasGradient) => {
    const pts: Point[] = [];
    for (let k = 0; k <= 40; k++) pts.push([river(k / 40) - riverWidth(k / 40) * grow, depth(k / 40)]);
    for (let k = 40; k >= 0; k--) pts.push([river(k / 40) + riverWidth(k / 40) * grow, depth(k / 40)]);
    poly(ctx, pts, tone);
  };
  // Low dunes, each a lit back and a shaded face.
  for (let i = 0; i < 12; i++) {
    const z = 0.06 + (i / 12) * 0.9;
    const x = hash01(i, 198) * WIDTH;
    const w = 40 + z * 130;
    const y = depth(z) + 4;
    ctx.fillStyle = 'rgba(190, 104, 66, 0.4)';
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w * 0.1, y - 7 - z * 14, x + w * 0.2, y - 5 - z * 9);
    ctx.quadraticCurveTo(x + w * 0.5, y - 2, x + w, y);
    ctx.fill();
    ctx.fillStyle = '#f6cb98';
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w * 0.1, y - 7 - z * 14, x + w * 0.2, y - 5 - z * 9);
    ctx.quadraticCurveTo(x - w * 0.1, y - 1 - z * 4, x - w, y);
    ctx.fill();
  }
  drawButte(ctx, { x: 390, w: 118, top: 200, seed: 21 }, 306, { ...near, talus: 20 }, { x: 392, half: 36, top: 230 });
  row(324, near, [{ x: 26, w: 112, top: 152, seed: 31 }, { x: 778, w: 104, top: 138, seed: 32 }, { x: 700, w: 26, top: 206, seed: 33 }]);
  bank(1.5, '#c9804f');
  bank(1.28, '#8fa257');
  bank(1.06, '#d8f3dc');
  bank(1, vertical(ctx, 300, HEIGHT, [[0, '#7fd3cf'], [0.4, '#35adb4'], [1, '#1f8398']]));
  ctx.fillStyle = 'rgba(232, 255, 246, 0.75)';
  for (let k = 0; k < 34; k++) {
    const z = 0.04 + (k / 34) * 0.92;
    const w = riverWidth(z) * (0.1 + hash01(k, 199) * 0.3);
    ctx.beginPath();
    ctx.ellipse(river(z) + (hash01(k, 200) - 0.5) * riverWidth(z) * 1.2, depth(z), w, 0.35 + z * 0.9, 0, 0, TAU);
    ctx.fill();
  }
  const plants = Array.from({ length: 44 }, (_, i) => ({ i, x: hash01(i, 47) * WIDTH, z: hash01(i, 48) ** 1.4 * 0.8 }))
    .filter(p => Math.abs(p.x - river(p.z)) > riverWidth(p.z) * 1.5 + 6)
    .sort((a, b) => a.z - b.z);
  for (const { i, x, z } of plants) {
    const y = 308 + z * 150;
    const s = 8 + z * 26;
    shadowUnder(ctx, x + s * 0.2, y, s * 0.8, 'rgba(120, 50, 50, 0.35)');
    if (i % 3 === 0) saguaro(ctx, x, y, s, '#578a4c');
    else drawPuff(ctx, [-0.28, 0, 0.26].map((dx, k) => ({ x: x + dx * s, y: y - s * (k === 1 ? 0.24 : 0.14), r: s * (k === 1 ? 0.22 : 0.16) })), ['#5d6d38', '#7f9145', '#a9b765'], [-0.4, -0.9]);
  }
}

// ── Mesa: sunset over the savannah ───────────────────────────────────────────

function acacia(ctx: Ctx, x: number, y: number, s: number, color: string, kind: number): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (const [w, x0, y0, cx, cy, x1, y1] of [
    [0.075, 0, 0, 0.05, -0.36, -0.06, -0.5], [0.045, -0.04, -0.42, -0.12, -0.6, -0.3, -0.74],
    [0.045, 0, -0.34, 0.12, -0.54, 0.32, -0.7], [0.035, -0.05, -0.48, 0, -0.66, 0.06, -0.8]
  ] as const) {
    ctx.lineWidth = s * w;
    ctx.beginPath();
    ctx.moveTo(x + x0 * s, y + y0 * s);
    ctx.quadraticCurveTo(x + cx * s, y + cy * s, x + x1 * s, y + y1 * s);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  // Its crown is a few flat plates of leaf, lit from under by the low sun.
  const side = x < 214 ? 0.5 : -0.5;
  const plates = [[-0.3, 0.76, 0.24], [0.32, 0.72, 0.22], [0.04, 0.84, 0.3], [-0.12, 0.92, 0.17]] as const;
  for (const [dx, dy, w] of plates) {
    const px = x + (dx + (hash01(kind, 631) - 0.5) * 0.08) * s;
    const py = y - dy * s;
    for (const [tone, grow, sx, sy] of [[color, 1, 0, 0], ['#a83f58', 0.8, side * 0.05, -0.016], ['#f08a55', 0.5, side * 0.1, -0.03]] as const) {
      ctx.fillStyle = tone;
      ctx.beginPath();
      for (let k = 0; k <= 6; k++) {
        const u = k / 6 - 0.5;
        const r = s * (0.036 + 0.034 * Math.cos(u * Math.PI)) * grow * (0.85 + hash01(k + kind * 7, 632) * 0.35);
        const cx = px + (u * w * 2 * grow + sx) * s;
        const cy = py + (sy + u * u * 0.05) * s;
        ctx.moveTo(cx + r * 1.7, cy);
        ctx.ellipse(cx, cy, r * 1.7, r, 0, 0, TAU);
      }
      ctx.fill();
    }
  }
}

function giraffe(ctx: Ctx, x: number, y: number, s: number, dir: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.05;
  ctx.beginPath();
  for (const lx of [-0.16, -0.1, 0.1, 0.16]) {
    ctx.moveTo(x + lx * s, y - s * 0.4);
    ctx.lineTo(x + lx * s * 1.1, y);
  }
  ctx.stroke();
  ctx.lineWidth = s * 0.09;
  ctx.beginPath();
  ctx.moveTo(x + dir * s * 0.14, y - s * 0.46);
  ctx.lineTo(x + dir * s * 0.3, y - s * 0.94);
  ctx.lineTo(x + dir * s * 0.42, y - s * 0.9);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.45, s * 0.22, s * 0.11, -dir * 0.18, 0, TAU);
  ctx.fill();
}

/** An elephant walking, seen from the side: `s` is its height at the shoulder. */
function elephant(ctx: Ctx, x: number, y: number, s: number, dir: number, color: string, lit: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * s, s);
  ctx.fillStyle = shadeColor(color, 0.8);
  for (const [lx, lean] of [[-0.3, 0.05], [0.3, -0.04]] as const) poly(ctx, [[lx - 0.09, -0.5], [lx + 0.09, -0.5], [lx + 0.07 + lean, 0], [lx - 0.07 + lean, 0]], shadeColor(color, 0.8));
  ctx.fillStyle = color;
  ctx.beginPath();
  // Rump, back, brow, trunk, chest and belly in one line.
  ctx.moveTo(-0.56, -0.42);
  ctx.bezierCurveTo(-0.66, -0.86, -0.42, -1.02, -0.12, -0.98);
  ctx.bezierCurveTo(0.08, -1.02, 0.22, -0.9, 0.34, -0.92);
  ctx.bezierCurveTo(0.5, -1.1, 0.78, -1, 0.8, -0.76);
  ctx.bezierCurveTo(0.84, -0.5, 0.86, -0.3, 0.8, -0.1);
  ctx.lineTo(0.7, -0.12);
  ctx.bezierCurveTo(0.74, -0.3, 0.7, -0.44, 0.62, -0.5);
  ctx.bezierCurveTo(0.54, -0.42, 0.44, -0.42, 0.38, -0.36);
  ctx.lineTo(0.34, 0);
  ctx.lineTo(0.16, 0);
  ctx.lineTo(0.13, -0.34);
  ctx.quadraticCurveTo(-0.1, -0.28, -0.26, -0.34);
  ctx.lineTo(-0.3, 0);
  ctx.lineTo(-0.48, 0);
  ctx.closePath();
  ctx.fill();
  // The low sun along its back, the ear, the tusk and the tail.
  ctx.strokeStyle = lit;
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-0.56, -0.7);
  ctx.bezierCurveTo(-0.52, -0.9, -0.36, -0.98, -0.12, -0.95);
  ctx.bezierCurveTo(0.08, -0.98, 0.22, -0.88, 0.34, -0.89);
  ctx.stroke();
  ctx.fillStyle = shadeColor(color, 1.5);
  ctx.beginPath();
  ctx.ellipse(0.36, -0.68, 0.15, 0.22, 0.25, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#ffe3b8';
  ctx.lineWidth = 0.055;
  ctx.beginPath();
  ctx.moveTo(0.66, -0.5);
  ctx.quadraticCurveTo(0.78, -0.36, 0.94, -0.4);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  ctx.moveTo(-0.57, -0.66);
  ctx.quadraticCurveTo(-0.7, -0.5, -0.66, -0.28);
  ctx.stroke();
  ctx.restore();
}

function paintMesa(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, 286, [[0, '#4a3596'], [0.26, '#8d439f'], [0.52, '#dc5f8c'], [0.74, '#ff9268'], [0.9, '#ffc56c'], [1, '#ffe29a']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  sun(ctx, 214, 218, 40, '#fff6c8', '255, 220, 130', 270);
  // Evening cloud in long level banks, each burning along the edge the sun can reach.
  const banks = Array.from({ length: 17 }, (_, i) => {
    const y = 14 + i * 12.4 + hash01(i, 121) * 6;
    return { i, y, x: hash01(i, 122) * 900 - 50, half: (150 - y * 0.32) * (0.7 + hash01(i, 123) * 0.7), h: 17 - y * 0.055 };
  }).filter(b => !(Math.abs(b.x - 214) < b.half + 20 && b.y > 176));
  for (const { i, x, y, half, h } of banks) {
    const heat = Math.exp(-(((x - 214) / 300) ** 2)) * Math.min(1, y / 130);
    const body = y < 60 ? '#54307f' : y < 110 ? '#7d3b8d' : y < 160 ? '#b04a86' : '#dd6a78';
    drawBank(ctx, x, y, half, h, body, heat > 0.5 ? '#ffd98a' : y < 60 ? '#b9559b' : '#ff9d7c', 124 + i * 3, 1.3 + heat * 1.8);
  }

  // One old volcano, snow on its shoulders, over a purple range.
  for (const [base, tall, wide, tone, seed] of [[268, 40, 74, '#c0608c', 126], [276, 34, 52, '#a14c80', 127]] as const) {
    if (seed === 127) volcano(ctx, 612, 278);
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(0, 300);
    for (let x = 0; x <= WIDTH; x += wide / 4) ctx.lineTo(x, base - (0.3 + noise(x / wide, seed) * 0.7) * tall - (hash01(x, seed) - 0.5) * 4);
    ctx.lineTo(WIDTH, base - tall * 0.5);
    ctx.lineTo(WIDTH, 300);
    ctx.fill();
  }

  const plain = (x: number) => 284 - noise(x / 160, 135) * 10;
  for (const [dy, tone] of [[0, '#f7a75e'], [9, '#f0964f'], [22, '#e28545'], [44, '#cf713d'], [78, '#b75c3a']] as const) {
    land(ctx, x => plain(x + dy * 9) + dy, tone);
  }
  // Grass in the low light: tufts in rows, pale at the tip.
  for (let i = 0; i < 260; i++) {
    const z = hash01(i, 138) ** 1.5;
    const x = hash01(i, 139) * WIDTH;
    const y = plain(x) + 5 + z * 90;
    const s = 2 + z * 7;
    ctx.fillStyle = i % 3 ? '#ffc672' : '#b9583a';
    for (const k of [-1, 0, 1]) poly(ctx, [[x + k * s * 0.3 - s * 0.09, y], [x + k * s * 0.62, y - s * (k ? 0.75 : 1)], [x + k * s * 0.3 + s * 0.09, y]], i % 3 ? '#ffc672' : '#b9583a');
  }
  // Waterhole, holding the sun.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(196, 312, 84, 9, 0, 0, TAU);
  ctx.fillStyle = '#8c3f58';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(197, 313, 82, 7.8, 0, 0, TAU);
  ctx.clip();
  ctx.fillStyle = vertical(ctx, 303, 322, [[0, '#ffcf7a'], [0.5, '#f98f6c'], [1, '#a84a7d']]);
  ctx.fillRect(100, 300, 200, 26);
  ctx.fillStyle = 'rgba(255, 248, 208, 0.9)';
  for (let k = 0; k < 7; k++) ctx.fillRect(214 - 15 + k * 1.6 + (hash01(k, 140) - 0.5) * 6, 305 + k * 2.3, 30 - k * 3.2, 1.2);
  ctx.restore();

  const ink = '#4b1e4c';
  const stand = Array.from({ length: 15 }, (_, i) => ({ i, x: 20 + i * 56 + hash01(i, 137) * 34, d: hash01(i, 138) })).sort((p, q) => p.d - q.d);
  for (const { i, x, d } of stand) {
    const s = 26 + d * 40;
    shadowUnder(ctx, x + (x < 214 ? -0.3 : 0.3) * s, plain(x) + 3 + d * 22, s * 0.9, 'rgba(110, 40, 70, 0.4)');
    acacia(ctx, x, plain(x) + 3 + d * 22, s, d < 0.4 ? '#7a3062' : ink, i);
  }
  giraffe(ctx, 322, 304, 50, -1, ink);
  giraffe(ctx, 350, 306, 40, -1, '#5f2656');
  elephant(ctx, 262, 309, 22, -1, ink, '#ff9a5e');
  elephant(ctx, 288, 310, 12, -1, '#5f2656', '#ff9a5e');
}

/** A cone with its top gone: two flanks, gullies down them, snow hanging from the rim. */
function volcano(ctx: Ctx, x: number, foot: number): void {
  const rim = 178;
  const half = (y: number) => 34 + ((y - rim) / (foot - rim)) ** 1.5 * 118;
  const flank = (y0: number, y1: number, from: number, to: number): Point[] => {
    const pts: Point[] = [];
    for (let k = 0; k <= 8; k++) pts.push([x + half(y0 + ((y1 - y0) * k) / 8) * from, y0 + ((y1 - y0) * k) / 8]);
    for (let k = 8; k >= 0; k--) pts.push([x + half(y0 + ((y1 - y0) * k) / 8) * to, y0 + ((y1 - y0) * k) / 8]);
    return pts;
  };
  poly(ctx, flank(rim, foot, -1, 1), '#b5567f');
  poly(ctx, flank(rim, foot, -0.06, 1), '#84397a');
  for (const [u, tone] of [[-0.72, '#d06f82'], [-0.4, '#c96682'], [0.2, '#742f72'], [0.52, '#93447f'], [0.78, '#742f72']] as const) {
    const top = rim + 22 + Math.abs(u) * 12;
    poly(ctx, [[x + half(top) * u, top], [x + half(foot) * (u + 0.09), foot], [x + half(foot) * (u - 0.09), foot]], tone);
  }
  // Snow, in tongues.
  const tongues = 11;
  const snow = (from: number, to: number, tone: string) => {
    const pts: Point[] = [[x + half(rim) * from, rim], [x + half(rim) * to, rim]];
    for (let k = tongues; k >= 0; k--) {
      const u = from + ((to - from) * k) / tongues;
      const y = rim + (k % 2 ? 9 : 21) + hash01(k, 141) * 13;
      pts.push([x + half(y) * u, y]);
    }
    poly(ctx, pts, tone);
  };
  snow(-1, 1, '#ffd9cf');
  snow(-0.04, 1, '#c99ac6');
  poly(ctx, [[x - 34, rim + 0.5], [x - 22, rim - 3], [x - 8, rim - 0.5], [x + 10, rim - 2.6], [x + 26, rim - 0.6], [x + 34, rim + 0.5], [x + 14, rim + 4.5], [x - 12, rim + 4.5]], '#6d2b63');
}

// ── Ridges: a bright morning in the high mountains ───────────────────────────

/** The hut's chimney, shared with the live smoke in scene.ts. */
export const CHIMNEY = { x: 417, y: 258 };
/** The cable the gondola rides, from the left station to the right one. */
export const CABLE = { x0: -20, y0: 176, x1: 820, y1: 108 };

function paintRidges(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, 300, [[0, '#1c74d2'], [0.4, '#5fb4f0'], [0.75, '#bfe2f7'], [1, '#fdf3e6']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  sun(ctx, 118, 74, 21, '#fffdf0', '255, 247, 220', 200);
  for (let i = 0; i < 7; i++) cirrus(ctx, 260 + hash01(i, 146) * 560, 24 + i * 14, 70 + hash01(i, 147) * 80, 'rgba(255, 255, 255, 0.3)', i + 40);

  const range = (peaks: readonly (readonly [number, number, number, number])[], foot: number, snow: Face, rock: Face, line: number, seed: number) =>
    peaks.forEach(([x, top, left, right], i) => drawPeak(ctx, { x, top, left, right, seed: seed + i * 11 }, foot, snow, rock, line));
  // Far ones first, pale with air; then the big ones that carry the eye.
  range([[60, 196, 90, 90], [170, 178, 84, 96], [282, 170, 100, 90], [440, 186, 90, 100], [520, 174, 90, 80], [640, 180, 100, 90], [742, 186, 90, 100]], 300,
    { lit: '#e9f3fc', shade: '#b4d1ec', litFold: '#d3e5f6', shadeFold: '#c6ddf2' },
    { lit: '#b9cfe6', shade: '#97b6d6', litFold: '#a9c3de', shadeFold: '#a5c0dc' }, 0.6, 400);
  range([[24, 172, 96, 92], [128, 158, 92, 104], [246, 134, 112, 118], [368, 118, 116, 128], [470, 166, 84, 90], [566, 126, 118, 116], [668, 152, 96, 100], [778, 140, 112, 90]], 318,
    { lit: '#ffffff', shade: '#8fb4e0', litFold: '#d8e8f8', shadeFold: '#abc9ea' },
    { lit: '#8d9dba', shade: '#54688f', litFold: '#7787a8', shadeFold: '#6579a0' }, 0.46, 500);
  // Mist lying in the valley, and the wooded shoulders standing out of it.
  ctx.fillStyle = vertical(ctx, 222, 306, [[0, 'rgba(226, 240, 251, 0)'], [1, 'rgba(232, 243, 252, 0.96)']]);
  ctx.fillRect(0, 222, WIDTH, 90);

  ctx.strokeStyle = 'rgba(40, 60, 90, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(CABLE.x0, CABLE.y0);
  ctx.lineTo(CABLE.x1, CABLE.y1);
  ctx.stroke();

  const slope = (x: number) => 306 - noise(x / 120, 151) * 34;
  land(ctx, slope, vertical(ctx, 268, 360, [[0, '#ffffff'], [1, '#d5e6f7']]));
  for (const [dy, seed, tone] of [[18, 161, '#dfecf9'], [40, 162, '#c6dcf2'], [66, 163, '#aecbea']] as const) land(ctx, x => slope(x) + dy + noise(x / 90, seed) * 26, tone);
  const wood = Array.from({ length: 120 }, (_, i) => ({ i, x: hash01(i, 152) * WIDTH, d: hash01(i, 153) ** 1.2 }))
    .filter(t => !(Math.abs(t.x - 410) < 40 && t.d < 0.9) && noise(t.x / 60, 163) > 0.3)
    .sort((p, q) => p.d - q.d);
  for (const { i, x, d } of wood) {
    const y = slope(x) + 4 + d * 42;
    const s = 15 + d * 34 + hash01(i, 154) * 8;
    shadowUnder(ctx, x + s * 0.24, y + s * 0.01, s * 0.66, 'rgba(62, 104, 168, 0.32)');
    pine(ctx, x, y, s, d < 0.3 ? '#5b8a94' : d < 0.6 ? '#33706c' : '#22594f', d < 0.3 ? '#eaf4fc' : '#ffffff');
  }
  // The hut.
  const y = CHIMNEY.y + 34;
  ctx.fillStyle = '#a4623a';
  ctx.fillRect(394, y - 15, 30, 16);
  ctx.strokeStyle = 'rgba(70, 35, 20, 0.5)';
  ctx.beginPath();
  for (let k = 1; k < 4; k++) {
    ctx.moveTo(394, y - 15 + k * 4);
    ctx.lineTo(424, y - 15 + k * 4);
  }
  ctx.stroke();
  ctx.fillStyle = '#ffe27a';
  ctx.fillRect(399, y - 11, 6, 6);
  ctx.fillRect(413, y - 11, 6, 6);
  ctx.fillStyle = '#7c4a30';
  ctx.fillRect(CHIMNEY.x - 2.5, CHIMNEY.y, 5, 12);
  poly(ctx, [[389, y - 13], [409, y - 29], [429, y - 13]], '#ffffff');
  poly(ctx, [[389, y - 13], [391, y - 15], [427, y - 15], [429, y - 13]], '#a9c8e6');
}

// ── Bunker: the storm breaking over a northern coast ─────────────────────────

/** Sea horizon and the lighthouse lamp, shared with the live water and beam. */
export const HORIZON = 246;
export const LAMP = { x: 658, y: 154 };

function paintBunker(ctx: Ctx): void {
  ctx.fillStyle = vertical(ctx, 0, HORIZON, [[0, '#4e93b4'], [0.45, '#93ccd4'], [0.8, '#f2e0b0'], [1, '#ffe6ae']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  sun(ctx, 196, 176, 20, '#fffdf0', '255, 244, 205', 220);
  // Its rays go out from it, up into the cloud, and are gone before they are anywhere.
  const fade = ctx.createRadialGradient(196, 176, 24, 196, 176, 190);
  fade.addColorStop(0, 'rgba(255, 250, 220, 0.42)');
  fade.addColorStop(1, 'rgba(255, 250, 220, 0)');
  for (let k = 0; k < 11; k++) {
    const a = Math.PI * (1.04 + (k / 10) * 0.92);
    const w = 0.028 + hash01(k, 166) * 0.05;
    poly(ctx, [[196, 176], [196 + Math.cos(a - w) * 200, 176 + Math.sin(a - w) * 200], [196 + Math.cos(a + w) * 200, 176 + Math.sin(a + w) * 200]], fade);
  }
  // The bow, sky lighter inside it than out.
  const bow = ctx.createRadialGradient(590, 262, 120, 590, 262, 182);
  for (const [at, tone] of [
    [0, 'rgba(255, 255, 255, 0.0)'], [0.5, 'rgba(255, 255, 255, 0.14)'], [0.6, 'rgba(150, 110, 230, 0.34)'], [0.68, 'rgba(90, 140, 245, 0.42)'],
    [0.76, 'rgba(90, 215, 170, 0.46)'], [0.84, 'rgba(250, 230, 100, 0.5)'], [0.9, 'rgba(255, 160, 80, 0.48)'], [0.96, 'rgba(255, 90, 90, 0.4)'], [1, 'rgba(255, 90, 90, 0)']
  ] as const) bow.addColorStop(at, tone);
  ctx.fillStyle = bow;
  ctx.fillRect(400, 70, 400, HORIZON - 70);
  // The storm's underside: shelf below shelf, the lowest and nearest the darkest, all lit where the sun gets in.
  for (const [y, tones, seed] of [
    [58, ['#7d9fb3', '#94b4c4', '#b4cdd6'], 181], [38, ['#64879e', '#7a9cb1', '#94b3c3'], 182], [16, ['#4a6b84', '#5d8099', '#7496ac'], 183]
  ] as const) {
    const lobes = Array.from({ length: 20 }, (_, i) => ({
      x: i * 44 - 20 + hash01(i, seed) * 22, y: y - 26 + (hash01(i, seed + 4) - 0.5) * 16 + Math.min(12, Math.abs(i * 44 - 216) * 0.05), r: 24 + hash01(i, seed + 8) * 15
    }));
    ctx.fillStyle = tones[0];
    ctx.fillRect(0, 0, WIDTH, y - 24);
    drawPuff(ctx, lobes, [...tones].reverse(), [0, -1]);
  }

  // The sea: level water, glints that lengthen as they come, and the sun's road down it.
  ctx.fillStyle = vertical(ctx, HORIZON, HEIGHT, [[0, '#a9d3c9'], [0.06, '#56a9ad'], [0.35, '#23838f'], [1, '#0f5670']]);
  ctx.fillRect(0, HORIZON, WIDTH, HEIGHT - HORIZON);
  const swell = (n: number, tone: string, salt: number, near: number, middle: number | null) => {
    ctx.fillStyle = tone;
    for (let i = 0; i < n; i++) {
      const z = hash01(i, salt) ** 1.7;
      const y = HORIZON + 2 + z * 170;
      const w = (4 + z * 34) * (0.5 + hash01(i, salt + 1) * 0.7) * near;
      const x = middle === null ? hash01(i, salt + 2) * (WIDTH + 60) - 30 : middle + (hash01(i, salt + 2) - 0.5) * (30 + z * 66);
      // A ripple: flat along the top, hanging a little in the middle.
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.quadraticCurveTo(x, y - 0.5 - z, x + w, y);
      ctx.quadraticCurveTo(x, y + 1 + z * 3.4, x - w, y);
      ctx.fill();
    }
  };
  swell(190, 'rgba(12, 74, 98, 0.4)', 191, 1.2, null);
  swell(170, 'rgba(126, 206, 200, 0.42)', 194, 1, null);
  swell(120, 'rgba(255, 240, 190, 0.86)', 197, 0.55, 196);

  headland(ctx);
  const round = ctx.createLinearGradient(650, 0, 666, 0);
  for (const [at, tone] of [[0, '#dfe6e6'], [0.25, '#ffffff'], [0.62, '#cdd6dc'], [1, '#8398a8']] as const) round.addColorStop(at, tone);
  const red = ctx.createLinearGradient(650, 0, 666, 0);
  for (const [at, tone] of [[0, '#d9503f'], [0.25, '#f27059'], [0.62, '#b93f36'], [1, '#7a2f35']] as const) red.addColorStop(at, tone);
  poly(ctx, [[650, 222], [653, 166], [663, 166], [666, 222]], round);
  for (const k of [0, 2]) poly(ctx, [[650.6 + k * 0.7, 208 - k * 13], [651.4 + k * 0.7, 195 - k * 13], [664.6 - k * 0.7, 195 - k * 13], [665.4 - k * 0.7, 208 - k * 13]], red);
  ctx.fillStyle = '#2c3a44';
  ctx.fillRect(649.5, 163, 17, 3.2);
  ctx.fillRect(650, 159, 16, 0.8);
  for (let k = 0; k < 6; k++) ctx.fillRect(650 + k * 3.05, 159, 0.7, 4);
  ctx.fillRect(656.6, 214, 3.6, 7);
  ctx.fillRect(656.8, 186, 2, 3.4);
  ctx.fillStyle = '#ffe98a';
  ctx.fillRect(653.5, 150, 9, 13);
  ctx.fillStyle = '#2c3a44';
  for (const x of [653.2, 657.6, 662]) ctx.fillRect(x, 150, 0.8, 13);
  poly(ctx, [[651, 150.5], [653, 145], [658, 142], [663, 145], [665, 150.5]], red);
  // The keeper's cottage.
  ctx.fillStyle = '#fbf6e8';
  ctx.fillRect(676, 207, 20, 10);
  ctx.fillStyle = 'rgba(70, 90, 112, 0.35)';
  ctx.fillRect(690, 207, 6, 10);
  poly(ctx, [[674, 208], [679, 201], [693, 201], [698, 208]], '#55687a');
  ctx.fillStyle = '#3d5162';
  ctx.fillRect(680, 210, 2.6, 3.4);
  ctx.fillRect(686, 210, 2.6, 3.4);

  // A line of old sea defences leading out from the beach.
  for (let k = 0; k < 9; k++) {
    const x = 470 - k * 22;
    const s = 9 - k * 0.6;
    const y = 278 - k * 2.6;
    for (const [tone, w, dy] of [['#2b3f49', 2.8, 0], ['#6f8790', 1, -0.6]] as const) {
      ctx.strokeStyle = tone;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x - s, y + s * 0.7 + dy);
      ctx.lineTo(x + s, y - s + dy);
      ctx.moveTo(x + s, y + s * 0.7 + dy);
      ctx.lineTo(x - s, y - s + dy);
      ctx.moveTo(x, y - s * 1.2 + dy);
      ctx.lineTo(x + s * 0.1, y + s * 0.8 + dy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(240, 255, 250, 0.6)';
    ctx.fillRect(x - s, y + s * 0.7, s * 2, 1);
  }
}

/** Chalk cliffs in facets, turf over their lip and surf along their foot. */
function headland(ctx: Ctx): void {
  const lip = (x: number) => 234 - Math.min(1, Math.max(0, (x - 592) / 58)) ** 0.7 * 18 - (x - 592) * 0.095 + (noise(x / 16, 177) - 0.5) * 4;
  const shore = (x: number) => 261 + (x - 592) * 0.03;
  const edge: number[] = [];
  for (let x = 590; x < WIDTH + 16; x += 9 + hash01(x, 178) * 9) edge.push(x);
  edge.push(WIDTH + 24);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(588, shore(590) + 1);
  for (let x = 590; x <= WIDTH; x += 3) ctx.lineTo(x + (x < 594 ? 3 : 0), lip(x));
  ctx.lineTo(WIDTH, shore(WIDTH) + 1);
  ctx.closePath();
  ctx.clip();
  for (let i = 0; i < edge.length - 1; i++) {
    const a = edge[i];
    const b = edge[i + 1];
    const skew = (hash01(i, 179) - 0.5) * 7;
    // Every buttress has a face to the sun and one turned from it.
    poly(ctx, [[a, 160], [b + 1, 160], [b + 1 + skew, 280], [a + skew, 280]], i % 3 ? '#fbf6e4' : '#eee6d0');
    poly(ctx, [[a + (b - a) * 0.58, 160], [b + 1, 160], [b + 1 + skew, 280], [a + (b - a) * 0.4 + skew, 280]], '#c3cdca');
    if (i % 2) poly(ctx, [[a + (b - a) * 0.58, 236], [b + skew * 0.5, 246], [a + (b - a) * 0.4 + skew, 280]], '#9fb0b6');
  }
  // Two thin beds of flint.
  for (const dy of [14, 24]) {
    ctx.strokeStyle = 'rgba(108, 126, 138, 0.5)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let x = 590; x <= WIDTH; x += 8) ctx.lineTo(x, 214 + dy + (x - 592) * -0.03 + noise(x / 30, 180 + dy) * 2.6);
    ctx.stroke();
  }
  for (const [deep, tone, salt] of [[10, '#4f8f45', 171], [6.4, '#79b74f', 172], [2.6, '#a8d561', 173]] as const) {
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(586, 150);
    for (let x = 586; x <= WIDTH + 6; x += 6) ctx.quadraticCurveTo(x + 3, lip(x + 3) + deep * (0.9 + hash01(x, salt) * 0.8) + (x - 592) * 0.02, x + 6, lip(x + 6) + deep * 0.7);
    ctx.lineTo(WIDTH + 6, 150);
    ctx.fill();
  }
  ctx.restore();
  // Rocks at the foot, and the sea working round them.
  for (let k = 0; k < 9; k++) {
    const x = 594 + k * 25 + hash01(k, 174) * 12;
    const s = 3 + hash01(k, 175) * 4;
    poly(ctx, [[x - s, shore(x) + 2], [x - s * 0.4, shore(x) - s * 0.8], [x + s * 0.5, shore(x) - s * 0.6], [x + s, shore(x) + 2]], '#dfe0d2');
    poly(ctx, [[x + s * 0.1, shore(x) + 2], [x + s * 0.5, shore(x) - s * 0.6], [x + s, shore(x) + 2]], '#93a6ad');
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.moveTo(582, shore(590) + 2.4);
  for (let x = 586; x <= WIDTH + 8; x += 8) ctx.quadraticCurveTo(x + 4, shore(x) - 1.6 + hash01(x, 176) * 1.6, x + 8, shore(x) + 1.4);
  for (let x = WIDTH + 8; x >= 586; x -= 11) ctx.quadraticCurveTo(x - 5.5, shore(x) + 5.4 + hash01(x, 170) * 1.8, x - 11, shore(x) + 2.8);
  ctx.closePath();
  ctx.fill();
}

export const BACKDROPS: Record<ArenaType, (ctx: Ctx) => void> = {
  hills: paintHills,
  canyon: paintCanyon,
  mesa: paintMesa,
  ridges: paintRidges,
  bunker: paintBunker
};
