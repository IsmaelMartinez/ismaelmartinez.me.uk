/**
 * The arcade's explosion: a white-hot star, a ball of flame breaking into
 * lumps, and smoke that climbs, cools and thins. A pure picture of its age, so
 * a caller keeps only where and when, and its variety comes from `seed`.
 */
import { hash01 } from './canvas';

export interface BlastPalette {
  ink: string;
  core: string;
  flame: string;
  ember: string;
  /** The dark side of a lump of fire. */
  scorch: string;
  smoke: string;
  smokeLit: string;
}

export const FIRE: BlastPalette = {
  ink: '#1c1210',
  core: '#fffbe6',
  flame: '#ffc64a',
  ember: '#f0622a',
  scorch: '#b93a1c',
  smoke: '#4a4348',
  smokeLit: '#8d838a'
};

const TAU = Math.PI * 2;

/**
 * Draws a blast of radius `r` at age `t` (0 just struck, 1 gone). `squash`
 * flattens the parts that hug the ground, for an isometric floor.
 */
export function drawBlast(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  t: number,
  seed: number,
  palette: BlastPalette = FIRE,
  squash = 1
) {
  if (t < 0 || t >= 1) return;
  const roll = (i: number, salt: number) => hash01(i + Math.floor(seed) * 31, salt);
  const out = 1 - (1 - t) ** 3;
  c.save();
  c.translate(x, y);
  c.lineJoin = 'round';

  // The ring of air it pushes out.
  if (t < 0.55) {
    c.globalAlpha = (1 - t / 0.55) * 0.75;
    c.strokeStyle = palette.core;
    c.lineWidth = Math.max(0.4, r * 0.1 * (1 - t / 0.55));
    c.beginPath();
    c.ellipse(0, 0, r * (0.4 + out * 1.05), r * (0.4 + out * 1.05) * squash, 0, 0, TAU);
    c.stroke();
    c.globalAlpha = 1;
  }

  // Lumps: each is born flame, chars from the outside in, and rises as smoke.
  // A big blast has more lumps, not bigger ones.
  const big = Math.max(0, Math.min(1, (r - 22) / 45));
  const lumps = 11 + Math.round(big * 17);
  const bodies = Array.from({ length: lumps }, (_, i) => {
    const a = (big > 0 ? i * 2.4 : (i / lumps) * TAU) + roll(i, 301) * 0.7;
    const reach = r * (0.3 - big * 0.18 + roll(i, 302) * (0.75 + big * 0.1)) * out;
    const life = 0.72 + roll(i, 303) * 0.28;
    const age = t / life;
    const grow = Math.min(1, age * 5) * (1 - Math.max(0, age - 0.45) ** 1.5 * 1.9);
    return {
      x: Math.cos(a) * reach,
      y: Math.sin(a) * reach * squash - r * 0.95 * t * (0.5 + roll(i, 304) * 0.8),
      // Smoke goes by coming apart into smaller and smaller puffs: thinning it would show every puff through the next.
      s: Math.max(0, r * (0.3 - big * 0.14 + roll(i, 305) ** (1 + big) * (0.24 + big * 0.06)) * grow * Math.min(1, 0.12 + (1 - age) * 1.9)),
      heat: Math.max(0, 1 - age * (2.1 + roll(i, 306) * 0.9)),
      fade: Math.min(1, Math.max(0, (1 - age) * 7))
    };
  }).filter(b => b.s > 0.2 && b.fade > 0);
  bodies.sort((a, b) => a.y - b.y);
  const each = (color: string, grow: number, dx: number, dy: number, pick: (b: (typeof bodies)[number]) => number) => {
    c.fillStyle = color;
    for (const b of bodies) {
      const size = pick(b);
      if (size <= 0) continue;
      c.globalAlpha = b.fade;
      c.beginPath();
      c.arc(b.x + b.s * dx, b.y + b.s * dy, b.s * size + grow, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  };
  each(palette.ink, Math.min(1.1, r * 0.06), 0, 0, () => 1);
  // Smoke a lump at a time, back to front, so each one rounds off over the last.
  for (const b of bodies) {
    c.globalAlpha = b.fade;
    c.fillStyle = palette.smoke;
    c.beginPath();
    c.arc(b.x, b.y, b.s, 0, TAU);
    c.fill();
    if (b.heat >= 0.35) continue;
    c.fillStyle = palette.smokeLit;
    c.globalAlpha = b.fade * 0.62;
    c.beginPath();
    c.arc(b.x + b.s * 0.13, b.y - b.s * 0.16, b.s * 0.76, 0, TAU);
    c.fill();
    c.beginPath();
    c.arc(b.x + b.s * 0.26, b.y - b.s * 0.32, b.s * 0.46, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
  // Then the fire, a lump at a time too, hottest in the middle: one colour laid
  // over the lot in a single pass would run them together into a flat flower.
  for (const b of [...bodies].sort((p, q) => Math.hypot(q.x, q.y) - Math.hypot(p.x, p.y))) {
    if (b.heat <= 0) continue;
    const near = 1 - Math.min(1, Math.hypot(b.x, b.y + r * 0.6 * t) / (r * 0.8));
    const hot = Math.min(1, b.heat * (0.75 + near * 0.75));
    const ball = (color: string, size: number, lift: number) => {
      if (size <= 0) return;
      c.fillStyle = color;
      c.beginPath();
      c.arc(b.x + b.s * lift * 0.5, b.y - b.s * lift, b.s * size, 0, TAU);
      c.fill();
    };
    c.globalAlpha = b.fade;
    ball(palette.scorch, 0.98 * Math.min(1, hot * 2.6), 0);
    ball(palette.ember, 0.88 * Math.min(1, hot * 2.2), 0.08);
    ball(palette.flame, hot > 0.22 ? 0.68 * Math.min(1, (hot - 0.22) * 2.4) : 0, 0.17);
    ball(palette.core, hot > 0.42 ? 0.5 * Math.min(1, (hot - 0.42) * 2.6) : 0, 0.24);
  }
  c.globalAlpha = 1;

  // The first instant is a star: spikes of uneven length round a white heart.
  if (t < 0.2) {
    const k = t / 0.2;
    const spikes = 9;
    const star = (scale: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * TAU + roll(0, 311) * 2;
        const long = i % 2 === 0 ? 0.85 + roll(i, 312) * 0.75 : 0.4;
        const d = r * scale * long * (0.55 + k * 0.75) * (1 - Math.max(0, k - 0.55) * 1.7);
        const px = Math.cos(a) * d;
        const py = Math.sin(a) * d * (0.5 + squash * 0.5);
        if (i) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.closePath();
      c.fill();
    };
    star(1.05, palette.flame);
    star(0.72, palette.core);
  }

  // Embers thrown clear, each with its own arc and tail.
  c.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const a = roll(i, 321) * TAU;
    const speed = r * (1.1 + roll(i, 322) * 1.2);
    const end = 0.45 + roll(i, 323) * 0.5;
    if (t > end) continue;
    const at = (q: number) => [Math.cos(a) * speed * q, Math.sin(a) * speed * q * squash - r * 1.7 * q + r * 3 * q * q] as const;
    const [hx, hy] = at(t);
    const [tx, ty] = at(Math.max(0, t - 0.05));
    c.strokeStyle = t < end * 0.5 ? palette.flame : palette.ember;
    c.globalAlpha = Math.min(1, (end - t) * 5);
    c.lineWidth = Math.max(0.5, r * 0.065);
    c.beginPath();
    c.moveTo(tx, ty);
    c.lineTo(hx, hy);
    c.stroke();
  }
  c.restore();
}
