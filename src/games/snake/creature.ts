/**
 * The snake and what it eats, drawn in board coordinates.
 *
 * The body follows a trail of cell centres rather than one interpolated point
 * per segment, so it slides round a corner along its own path instead of
 * cutting across it, and every mark on it is placed by its distance from the
 * head, so the pattern travels with the body.
 */
import { hash01, shadeColor } from '../engine';
import type { Vec } from './logic';
import { CELL } from './scene';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Half the body's width, outline included. */
const GIRTH = 9.2;
/** Cells of body that narrow into the tail. */
const TAPER = 2;
/** Cells either side of a swallowed apple that swell round it. */
const SWELL = 0.7;

const INK = '#1c1a5e';
const BODY = '#4a55e0';
const LIGHT = '#8f9dff';
const SADDLE = '#ffe0b8';

export interface SnakePose {
  /** Cell centres from the head back. The first may lie ahead of the head and the last behind the tail. */
  trail: readonly Vec[];
  /** Where the head and the tail tip are along the trail, in cells. */
  head: number;
  tail: number;
  /** Swallowed apples on their way down, in cells behind the head. */
  bulges: readonly number[];
  /** What the eyes follow, in board pixels. */
  gaze: { x: number; y: number } | null;
  clock: number;
  still: boolean;
  /** Seconds since the crash, or null while alive. */
  dead: number | null;
}

interface Point {
  x: number;
  y: number;
}

const centre = (v: Vec): Point => ({ x: v.x * CELL + CELL / 2, y: v.y * CELL + CELL / 2 });

/** The curve that crosses cell `i` of the trail: in at one edge's middle, out at another's, pulled to the centre. */
function crossing(trail: readonly Vec[], i: number): [Point, Point, Point] {
  const here = centre(trail[i]);
  const before = trail[i - 1] ? centre(trail[i - 1]) : null;
  const after = trail[i + 1] ? centre(trail[i + 1]) : null;
  const a = before ?? (after ? { x: 2 * here.x - after.x, y: 2 * here.y - after.y } : here);
  const b = after ?? (before ? { x: 2 * here.x - before.x, y: 2 * here.y - before.y } : here);
  return [
    { x: (a.x + here.x) / 2, y: (a.y + here.y) / 2 },
    here,
    { x: (b.x + here.x) / 2, y: (b.y + here.y) / 2 }
  ];
}

/**
 * The point `s` cells along the trail. A corner's curve misses its cell's centre,
 * but a step begins and ends with the head and the tail tip exactly on one, before
 * the turn is known or after it is forgotten. So a corner is square while either is
 * on it and rounds off over the half cell they take to leave or reach it; without
 * that both would jump at every turn.
 */
export function along(trail: readonly Vec[], s: number, head: number, tail: number): Point {
  const i = Math.max(0, Math.min(trail.length - 1, Math.round(s)));
  const u = Math.max(0, Math.min(1, s - i + 0.5));
  const [a, h, b] = crossing(trail, i);
  const v = 1 - u;
  const round = Math.max(0, Math.min(1, 2 * (i - head), 2 * (tail - i)));
  const from = u < 0.5 ? a : b;
  const out = Math.abs(2 * u - 1);
  const mix = (p: number, mid: number, q: number, edge: number) =>
    (p * v * v + 2 * mid * u * v + q * u * u) * round + (mid + (edge - mid) * out) * (1 - round);
  return { x: mix(a.x, h.x, b.x, from.x), y: mix(a.y, h.y, b.y, from.y) };
}

export function drawSnake(c: Ctx, pose: SnakePose): void {
  const { trail, head, tail, bulges, dead } = pose;
  const length = Math.max(0.5, tail - head);
  const at = (s: number) => along(trail, s, head, tail);
  const taper = Math.min(TAPER, length * 0.75);
  const width = (d: number) => {
    const back = (length - d) / taper;
    let w = back >= 1 ? 1 : 0.3 + 0.7 * Math.sin((Math.max(0, back) * Math.PI) / 2);
    for (const b of bulges) {
      const near = 1 - Math.abs(d - b) / SWELL;
      if (near > 0) w += 0.3 * near * near * (3 - 2 * near);
    }
    return w;
  };

  // The even part of the body is one stroke, straight runs as single lines and
  // corners as single curves, because it is laid down four times a frame. Only
  // the tail and the bulges, where the width changes, are filled as ribbons.
  const evenEnd = head + length - taper;
  const straight = (i: number) => {
    const p = trail[i - 1];
    const q = trail[i + 1];
    return !p || !q || p.x === q.x || p.y === q.y;
  };
  const even: number[][] = [];
  const start = at(head);
  for (let i = Math.round(head); i + 0.5 <= evenEnd; i++) {
    const [, h, b] = crossing(trail, i);
    // The head's own cell is part crossed, so its remainder goes in as short lines.
    if (i - 0.5 < head) {
      for (const f of [1, 2, 3]) {
        const q = at(head + ((i + 0.499 - head) * f) / 3);
        even.push([q.x, q.y]);
      }
    } else if (straight(i)) {
      // A run goes in as one line, drawn once its last cell is reached.
      if (i + 1.5 > evenEnd || !straight(i + 1)) even.push([b.x, b.y]);
    } else even.push([h.x, h.y, b.x, b.y]);
  }
  // Ribbons: points down the middle with the way across them and the width there.
  type Rib = Point & { nx: number; ny: number; w: number };
  const STEP = 0.2;
  const tailFrom = Math.max(0, Math.floor(evenEnd - 0.5) + 0.5 - head - STEP);
  const spans = bulges.map(b => [Math.max(0, b - SWELL), Math.min(tailFrom, b + SWELL)]);
  spans.push([tailFrom, length]);
  const ribbons = spans.map(([from, to]) => {
    const ribs: Rib[] = [];
    const n = Math.max(1, Math.ceil((to - from) / STEP));
    for (let k = 0; to > from && k <= n; k++) {
      const d = from + ((to - from) * k) / n;
      const p = at(head + d);
      const f = at(head + d - 0.05);
      const b = at(head + d + 0.05);
      const l = Math.hypot(b.x - f.x, b.y - f.y);
      const last = ribs[ribs.length - 1];
      ribs.push({ ...p, nx: l ? (f.y - b.y) / l : last?.nx ?? 0, ny: l ? (b.x - f.x) / l : last?.ny ?? 1, w: width(d) });
    }
    return ribs;
  });

  const layer = (color: string, r: number, dx: number, dy: number) => {
    c.strokeStyle = color;
    c.fillStyle = color;
    c.lineWidth = r * 2;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(start.x + dx, start.y + dy);
    for (const q of even) {
      if (q.length === 2) c.lineTo(q[0] + dx, q[1] + dy);
      else c.quadraticCurveTo(q[0] + dx, q[1] + dy, q[2] + dx, q[3] + dy);
    }
    c.stroke();
    c.beginPath();
    for (const ribs of ribbons) {
      if (!ribs.length) continue;
      const half = (p: Rib) => Math.max(0, r - GIRTH * (1 - p.w));
      const end = ribs[ribs.length - 1];
      for (let k = 0; k < ribs.length; k++) {
        const p = ribs[k];
        if (k) c.lineTo(p.x + dx + p.nx * half(p), p.y + dy + p.ny * half(p));
        else c.moveTo(p.x + dx + p.nx * half(p), p.y + dy + p.ny * half(p));
      }
      const across = Math.atan2(end.ny, end.nx);
      c.arc(end.x + dx, end.y + dy, half(end), across, across - Math.PI, true);
      for (let k = ribs.length - 1; k >= 0; k--) {
        const p = ribs[k];
        c.lineTo(p.x + dx - p.nx * half(p), p.y + dy - p.ny * half(p));
      }
      c.closePath();
    }
    c.fill();
  };

  const flash = dead !== null && dead < 0.5 && Math.floor(dead * 12) % 2 === 0;
  layer('rgba(16, 40, 40, 0.28)', GIRTH, 2.5, 4);
  layer(INK, GIRTH, 0, 0);
  layer(flash ? '#ffc9c9' : BODY, GIRTH - 1.7, 0, 0);
  layer(flash ? '#ffffff' : LIGHT, 2.6, -1.8, -2.2);

  if (!flash) {
    // Cream saddles down the back, with a pip between each pair. One path per
    // colour, so a long snake costs no more fills than a short one.
    const marks: (Point & { a: number; w: number; pip: boolean })[] = [];
    for (let d = 1; d < length - 0.5; d += 0.5) {
      const w = Math.min(1.25, width(d));
      if (w < 0.45) break;
      const p = at(head + d);
      const q = at(head + d + 0.06);
      marks.push({ ...p, a: Math.atan2(q.y - p.y, q.x - p.x), w, pip: Math.round(d * 2) % 2 === 1 });
    }
    for (const [color, l, h] of [[INK, 5.4, 6.8], [SADDLE, 4.1, 5.3], ['#ff9d5c', 1.9, 2.4]] as const) {
      c.fillStyle = color;
      c.beginPath();
      for (const m of marks) {
        if (m.pip) {
          if (color !== INK) continue;
          c.moveTo(m.x + 1.3 * m.w, m.y);
          c.arc(m.x, m.y, 1.3 * m.w, 0, TAU);
          continue;
        }
        const cl = Math.cos(m.a) * l * m.w;
        const sl = Math.sin(m.a) * l * m.w;
        const ch = Math.cos(m.a) * h * m.w;
        const sh = Math.sin(m.a) * h * m.w;
        c.moveTo(m.x + cl, m.y + sl);
        c.lineTo(m.x - sh, m.y + ch);
        c.lineTo(m.x - cl, m.y - sl);
        c.lineTo(m.x + sh, m.y - ch);
        c.closePath();
      }
      c.fill();
    }
  }

  drawHead(c, pose, flash);
}

function drawHead(c: Ctx, { trail, head, tail, gaze, clock, still, dead }: SnakePose, flash: boolean): void {
  const p = along(trail, head, head, tail);
  const q = along(trail, head + 0.12, head, tail);
  const a = Math.atan2(p.y - q.y, p.x - q.x);
  // The jaw opens as a meal comes within reach.
  const reach = gaze ? Math.hypot(gaze.x - p.x, gaze.y - p.y) : Infinity;
  const gape = dead !== null ? 0 : Math.max(0, Math.min(1, (52 - reach) / 30));

  c.save();
  c.translate(p.x, p.y);
  c.rotate(a);

  // The tongue: two quick flicks every couple of seconds, never while eating.
  const beat = clock % 2.2;
  if (!still && dead === null && gape === 0 && beat < 0.5) {
    const out = Math.abs(Math.sin((beat / 0.5) * TAU)) * 8;
    c.strokeStyle = '#e8387f';
    c.lineWidth = 1.7;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(8, 0);
    c.lineTo(9 + out * 0.6, 0);
    c.lineTo(10 + out, -2.6);
    c.moveTo(9 + out * 0.6, 0);
    c.lineTo(10 + out, 2.6);
    c.stroke();
  }

  const skull = (grow: number) => {
    c.beginPath();
    c.moveTo(12 + grow, 0);
    c.bezierCurveTo(12 + grow, -6 - grow, 6, -10.4 - grow, -1, -10.4 - grow);
    c.bezierCurveTo(-8, -10.4 - grow, -10 - grow, -6, -10 - grow, 0);
    c.bezierCurveTo(-10 - grow, 6, -8, 10.4 + grow, -1, 10.4 + grow);
    c.bezierCurveTo(6, 10.4 + grow, 12 + grow, 6 + grow, 12 + grow, 0);
    c.fill();
  };
  c.fillStyle = INK;
  skull(0.6);
  c.fillStyle = flash ? '#ffffff' : BODY;
  skull(-1.2);
  if (!flash) {
    c.fillStyle = LIGHT;
    c.beginPath();
    c.ellipse(2, 0, 7.4, 4.6, 0, 0, TAU);
    c.fill();
    c.fillStyle = SADDLE;
    c.beginPath();
    c.ellipse(-5, 0, 2.6, 4.4, 0, 0, TAU);
    c.fill();
    c.fillStyle = INK;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(8.6, s * 2, 0.8, 0, TAU);
      c.fill();
    }
  }
  if (gape > 0) {
    const w = gape * 7;
    c.fillStyle = INK;
    c.beginPath();
    c.moveTo(13.4, -w);
    c.quadraticCurveTo(1 + (1 - gape) * 8, 0, 13.4, w);
    c.closePath();
    c.fill();
    c.fillStyle = '#ff7d9c';
    c.beginPath();
    c.ellipse(10.6, 0, 2.4 * gape, 3.2 * gape, 0, 0, TAU);
    c.fill();
  }

  // Eyes last, so nothing ever covers them.
  const look = gaze && dead === null ? Math.atan2(gaze.y - p.y, gaze.x - p.x) - a : 0;
  const shut = !still && dead === null && (clock + 0.9) % 3.4 < 0.11;
  for (const s of [-1, 1]) {
    const ex = 2.4;
    const ey = s * 6.2;
    c.fillStyle = INK;
    c.beginPath();
    c.arc(ex, ey, 4.7, 0, TAU);
    c.fill();
    if (dead !== null) {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(ex - 2, ey - 2);
      c.lineTo(ex + 2, ey + 2);
      c.moveTo(ex + 2, ey - 2);
      c.lineTo(ex - 2, ey + 2);
      c.stroke();
      continue;
    }
    if (shut) {
      c.fillStyle = LIGHT;
      c.fillRect(ex - 0.7, ey - 3.4, 1.4, 6.8);
      continue;
    }
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(ex, ey, 3.7, 0, TAU);
    c.fill();
    c.fillStyle = '#15123f';
    c.beginPath();
    c.arc(ex + Math.cos(look) * 1.5, ey + Math.sin(look) * 1.5, 2.1, 0, TAU);
    c.fill();
  }
  c.restore();

  if (dead !== null) {
    // Stars go round a bumped head.
    for (let k = 0; k < 4; k++) {
      const t = (still ? 0 : clock * 5) + (k / 4) * TAU;
      star(c, p.x + Math.cos(t) * 17, p.y - 12 + Math.sin(t) * 6, 4.4);
    }
  }
}

function star(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU - Math.PI / 2;
    const rr = k % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fillStyle = '#fff3c4';
  c.fill();
  c.strokeStyle = '#6b4a00';
  c.lineWidth = 0.9;
  c.stroke();
}

const APPLE_REDS = ['#ef3a3a', '#e23434', '#f4453f'];

/** The outline of an apple of radius r: two shoulders, a dip at the stalk and a narrower base. */
function appleBody(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  c.moveTo(x, y - r * 0.68);
  c.bezierCurveTo(x + r * 0.5, y - r * 1.2, x + r * 1.25, y - r * 0.75, x + r * 1.08, y + r * 0.12);
  c.bezierCurveTo(x + r * 0.95, y + r * 0.95, x + r * 0.4, y + r * 1.15, x, y + r * 0.93);
  c.bezierCurveTo(x - r * 0.4, y + r * 1.15, x - r * 0.95, y + r * 0.95, x - r * 1.08, y + r * 0.12);
  c.bezierCurveTo(x - r * 1.25, y - r * 0.75, x - r * 0.5, y - r * 1.2, x, y - r * 0.68);
  c.closePath();
}

function apple(c: Ctx, x: number, y: number, r: number, skin: string, seed: number): void {
  c.fillStyle = 'rgba(16, 40, 30, 0.32)';
  c.beginPath();
  c.ellipse(x + 2, y + r * 0.95, r * 1.05, r * 0.42, 0, 0, TAU);
  c.fill();
  // A white line outside the dark one lifts the fruit off any of the grounds.
  appleBody(c, x, y, r);
  c.lineJoin = 'round';
  c.strokeStyle = '#ffffff';
  c.lineWidth = 4.6;
  c.stroke();
  c.strokeStyle = shadeColor(skin, 0.42);
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = skin;
  c.fill();
  c.strokeStyle = shadeColor(skin, 0.68);
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(x, y, r * 0.86, 0.12 * Math.PI, 0.7 * Math.PI);
  c.stroke();
  const side = hash01(seed, 2) < 0.5 ? 1 : -1;
  c.strokeStyle = '#5b3518';
  c.lineWidth = 1.7;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x, y - r * 0.6);
  c.quadraticCurveTo(x, y - r, x - side * 1.4, y - r * 1.35);
  c.stroke();
  c.fillStyle = '#1f6b2c';
  c.beginPath();
  c.ellipse(x + 3.6 * side, y - r * 1.12, 4.1, 2.3, -0.5 * side, 0, TAU);
  c.fill();
  c.fillStyle = '#6fd05a';
  c.beginPath();
  c.ellipse(x + 3.4 * side, y - r * 1.2, 3, 1.3, -0.5 * side, 0, TAU);
  c.fill();
  c.fillStyle = 'rgba(255, 255, 255, 0.85)';
  c.beginPath();
  c.ellipse(x - r * 0.45, y - r * 0.35, r * 0.17, r * 0.3, 0.5, 0, TAU);
  c.fill();
}

export function drawApple(c: Ctx, x: number, y: number, seed: number, clock: number, still: boolean): void {
  const pulse = still ? 0 : Math.sin(clock * 5);
  apple(c, x, y + 1, 7.2 + pulse * 0.4, APPLE_REDS[Math.floor(hash01(seed, 1) * APPLE_REDS.length)], seed);
}

/** The timed golden apple. `left` is the share of its life still to run, shown by the ring. */
export function drawBonus(c: Ctx, x: number, y: number, left: number, seed: number, clock: number, still: boolean): void {
  // Hurry-up: the ring flashes over its last third.
  const late = left < 0.34 && !still && Math.sin(clock * 16) > 0;
  c.fillStyle = 'rgba(255, 250, 215, 0.55)';
  const spin = still ? 0 : clock * 0.8;
  c.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = spin + (k / 10) * TAU;
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a - 0.14) * 21, y + Math.sin(a - 0.14) * 21);
    c.lineTo(x + Math.cos(a + 0.14) * 21, y + Math.sin(a + 0.14) * 21);
  }
  c.fill();
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(58, 30, 6, 0.85)';
  c.lineWidth = 5;
  c.beginPath();
  c.arc(x, y, 14.5, 0, TAU);
  c.stroke();
  c.strokeStyle = late ? '#ff7a1a' : '#ffffff';
  c.lineWidth = 2.8;
  c.beginPath();
  c.arc(x, y, 14.5, -Math.PI / 2, -Math.PI / 2 + left * TAU);
  c.stroke();
  apple(c, x, y + 1, 7.4 + (still ? 0 : Math.sin(clock * 7) * 0.6), '#facc15', seed);
  if (!still) {
    for (let k = 0; k < 3; k++) {
      const t = (clock * 0.9 + k / 3) % 1;
      const a = hash01(seed + Math.floor(clock * 0.9 + k / 3), k + 6) * TAU;
      const g = 3.2 * Math.sin(t * Math.PI);
      const gx = x + Math.cos(a) * 9;
      const gy = y + Math.sin(a) * 9;
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(gx - g, gy);
      c.lineTo(gx + g, gy);
      c.moveTo(gx, gy - g);
      c.lineTo(gx, gy + g);
      c.stroke();
    }
  }
}
