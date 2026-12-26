/**
 * The critters themselves: round plum-coloured burrowers with a cream face,
 * two springy antennae and orange boots, and one costume, tool and gait per
 * job so each reads as a silhouette before it reads as a colour.
 *
 * Everything is drawn round the feet in level units, so a pose needs nothing
 * but the critter's own fields and a clock. A walker's step is timed by its
 * position rather than the clock, which plants its boots on the ground.
 */
import type { Critter, Skill } from './critter';

type Ctx = CanvasRenderingContext2D;

/**
 * Whether a critter looks airborne. Stepping off a one-cell stair makes it a
 * faller for a tick or two, and a parasol popping open there reads as a fault.
 */
export function airborne(c: Pick<Critter, 'state' | 'fallDist'>): boolean {
  return c.state === 'faller' && c.fallDist > 4;
}

/** The fields of a critter its picture depends on. */
export type Pose = Pick<Critter, 'id' | 'x' | 'y' | 'dir' | 'state' | 'floater' | 'fallDist' | 'bricks' | 'fuse'>;

const INK = '#43123f';
const FUR = '#c93bb0';
const FUR_LIGHT = '#f07bd6';
const FUR_DARK = '#962481';
const CREAM = '#fff1d6';
const BOOT = '#ff9b2f';
const GOLD = '#ffd23f';
const HELMET = '#ffcf26';
const TAU = Math.PI * 2;

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, a = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, a, 0, TAU);
  c.fill();
}

/** A limb: an inked stroke with a coloured one inside it. */
function limb(c: Ctx, col: string, w: number, x0: number, y0: number, x1: number, y1: number, ink = INK) {
  c.lineCap = 'round';
  for (const pass of [0, 1]) {
    c.strokeStyle = pass ? col : ink;
    c.lineWidth = pass ? w : w + 1;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
  }
}

function boot(c: Ctx, x: number, y: number) {
  c.fillStyle = INK;
  oval(c, x + 0.3, y - 0.75, 1.95, 1.25);
  c.fillStyle = BOOT;
  oval(c, x + 0.3, y - 0.85, 1.45, 0.8);
}

function hand(c: Ctx, x: number, y: number) {
  c.fillStyle = INK;
  oval(c, x, y, 1.2, 1.2);
  c.fillStyle = CREAM;
  oval(c, x, y, 0.75, 0.75);
}

interface Look {
  /** How far the face is turned: 1 faces travel, 0 faces the player. */
  turn: number;
  eyes: 'open' | 'wide' | 'shut';
  mouth: 'smile' | 'oh' | 'grit';
}

/** `sway` leans the tips, `lift` stretches them upward. */
function antennae(c: Ctx, sway: number, lift: number) {
  for (const s of [-1, 1]) {
    const tx = s * 2.1 + sway;
    const ty = -9.3 - lift;
    c.strokeStyle = INK;
    c.lineCap = 'round';
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(s * 1.1, -7.6);
    c.quadraticCurveTo(s * 1.2 + sway * 0.2, ty + 0.6, tx, ty);
    c.stroke();
    c.fillStyle = INK;
    oval(c, tx, ty, 1.25, 1.25);
    c.fillStyle = GOLD;
    oval(c, tx, ty, 0.8, 0.8);
  }
}

function torso(c: Ctx, look: Look) {
  c.fillStyle = INK;
  oval(c, 0, -4.7, 4.3, 4.2);
  c.fillStyle = FUR_DARK;
  oval(c, 0, -4.7, 3.75, 3.65);
  c.fillStyle = FUR;
  oval(c, -0.2, -5, 3.45, 3.3);
  c.fillStyle = FUR_LIGHT;
  oval(c, -1.1, -7, 1.7, 0.8, -0.35);
  // Face.
  const f = look.turn;
  c.fillStyle = CREAM;
  oval(c, f * 0.95, -4.7, 2.65, 2.25);
  c.fillStyle = '#2b0f2c';
  for (const s of [-1, 1]) {
    const ex = f * 1.2 + s * 1.15;
    if (look.eyes === 'shut') {
      c.fillRect(ex - 0.65, -5.2, 1.3, 0.5);
      continue;
    }
    const big = look.eyes === 'wide' ? 1.25 : 1;
    oval(c, ex, -5.1, 0.62 * big, 0.95 * big);
  }
  if (look.eyes !== 'shut') {
    c.fillStyle = '#ffffff';
    for (const s of [-1, 1]) oval(c, f * 1.2 + s * 1.15 + 0.2, -5.45, 0.26, 0.32);
  }
  c.fillStyle = '#8a2b4d';
  if (look.mouth === 'oh') oval(c, f * 1.2, -3.3, 0.55, 0.65);
  else if (look.mouth === 'grit') c.fillRect(f * 1.2 - 0.8, -3.6, 1.6, 0.5);
  else {
    c.beginPath();
    c.arc(f * 1.2, -3.9, 0.8, 0.15, Math.PI - 0.15);
    c.fill();
  }
}

function helmet(c: Ctx, col: string, dark: string) {
  c.fillStyle = INK;
  c.beginPath();
  c.ellipse(0, -7.2, 4, 3.6, 0, Math.PI, 0);
  c.fill();
  c.fillRect(-4.7, -7.8, 9.8, 1.5);
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(0, -7.5, 3.4, 2.8, 0, Math.PI, 0);
  c.fill();
  c.fillRect(-4.2, -7.5, 8.8, 0.7);
  c.fillStyle = dark;
  c.fillRect(-0.5, -10.2, 1, 2.5);
}

/** The open parasol, its canopy `up` above the feet. */
function parasol(c: Ctx, up: number, tilt: number) {
  c.save();
  c.translate(0, -8);
  c.rotate(tilt);
  const h = -(up - 8);
  c.strokeStyle = '#fff6df';
  c.lineWidth = 0.9;
  c.beginPath();
  c.moveTo(0, 2.5);
  c.lineTo(0, h);
  c.stroke();
  const dome = (r: number, col: string) => {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(0, h + 1, r, r * 0.78, 0, Math.PI, 0);
    c.fill();
  };
  dome(8.4, '#17426b');
  dome(7.7, '#fffdf2');
  c.fillStyle = '#16a5e0';
  for (const s of [-1, 0, 1]) {
    c.beginPath();
    c.moveTo(0, h - 5);
    c.quadraticCurveTo(s * 5.4 - 1.8, h - 3.6, s * 5.9 - 1.5, h + 1);
    c.lineTo(s * 5.9 + 1.5, h + 1);
    c.quadraticCurveTo(s * 5.4 + 1.8, h - 3.6, 0, h - 5);
    c.fill();
  }
  // Scalloped hem, then the ferrule.
  c.fillStyle = '#17426b';
  for (let i = -2; i <= 2; i++) oval(c, i * 3.1, h + 1.1, 1.2, 0.5);
  c.fillRect(-0.5, h - 6.8, 1, 1.6);
  c.restore();
}

/** The same parasol furled over the shoulder of a critter on its feet. */
function furled(c: Ctx) {
  c.save();
  c.translate(-2.4, -5.5);
  c.rotate(-0.55);
  c.fillStyle = '#17426b';
  c.beginPath();
  c.moveTo(-0.6, 2.4);
  c.lineTo(-1.9, -6.6);
  c.lineTo(0, -10.2);
  c.lineTo(1.9, -6.6);
  c.lineTo(0.6, 2.4);
  c.fill();
  c.fillStyle = '#16a5e0';
  c.fillRect(-1.2, -6.5, 1.1, 7);
  c.fillStyle = '#fffdf2';
  c.fillRect(0.1, -6.5, 1.1, 7);
  c.restore();
}

function walker(c: Ctx, p: Pose, low: boolean) {
  const step = ((p.x * p.dir + p.id * 3) / 11) * TAU;
  const swing = Math.sin(step);
  const hop = Math.abs(Math.cos(step)) * 0.9;
  boot(c, -swing * 2.4, -Math.max(0, Math.cos(step)) * 1.1);
  boot(c, swing * 2.4, -Math.max(0, -Math.cos(step)) * 1.1);
  c.translate(0, -hop);
  limb(c, FUR_DARK, 1.2, -2.9, -4.4, -3.6 + swing * 1.2, -2.2);
  if (p.floater) furled(c);
  antennae(c, low ? -3.2 : -1 - swing * 0.5, low ? -1.2 : 1.4 + hop);
  torso(c, { turn: 1, eyes: 'open', mouth: 'smile' });
  limb(c, FUR_LIGHT, 1.1, -1.7, -3.4, -1.7 - swing * 2, -1.8);
}

function faller(c: Ctx, p: Pose, t: number) {
  if (p.floater) {
    const sway = Math.sin((t / 90) * TAU) * 0.16;
    c.rotate(sway);
    parasol(c, 17, 0);
    boot(c, -1.8 - sway * 4, 0.2);
    boot(c, 1.5 - sway * 4, 0.6);
    antennae(c, -sway * 8, 0.6);
    torso(c, { turn: 0.5, eyes: 'open', mouth: 'smile' });
    limb(c, FUR, 1.2, -2.6, -6, -0.4, -10);
    limb(c, FUR, 1.2, 2.6, -6, 0.4, -9);
    return;
  }
  const kick = Math.sin((t / 12) * TAU);
  const scared = p.fallDist > 26;
  boot(c, -2.6, kick * 1.1);
  boot(c, 2.2, -kick * 1.1);
  antennae(c, 0, 3.4);
  limb(c, FUR_DARK, 1.2, -3, -5.6, -5.4, -8.6 + kick);
  limb(c, FUR_DARK, 1.2, 3, -5.6, 5.4, -8.6 - kick);
  hand(c, -5.6, -9 + kick);
  hand(c, 5.6, -9 - kick);
  torso(c, { turn: 0.3, eyes: scared ? 'wide' : 'open', mouth: 'oh' });
}

function blocker(c: Ctx, p: Pose, t: number) {
  const look = Math.sin((t / 140) * TAU);
  boot(c, -2.9, 0);
  boot(c, 2.4, 0);
  antennae(c, look * 0.8, 1.2);
  torso(c, { turn: look > 0.4 ? 1 : look < -0.4 ? -1 : 0, eyes: 'open', mouth: 'grit' });
  // Orange tabard.
  c.fillStyle = '#ff7a1a';
  c.beginPath();
  c.ellipse(0, -4, 3.6, 3.1, 0, 0.15, Math.PI - 0.15);
  c.fill();
  // A striped barrier held at arm's length, both ways.
  limb(c, FUR, 1.3, -3, -3.6, -5.4, -2.4);
  limb(c, FUR, 1.3, 3, -3.6, 5.4, -2.4);
  c.fillStyle = INK;
  c.fillRect(-7.4, -3.5, 14.8, 3.5);
  c.fillStyle = '#ffffff';
  c.fillRect(-6.9, -3, 13.8, 2.5);
  c.fillStyle = '#ee2f3a';
  for (let i = 0; i < 4; i++) {
    const x = -6.4 + i * 3.6;
    c.beginPath();
    c.moveTo(x, -0.5);
    c.lineTo(x + 1.2, -3);
    c.lineTo(x + 2.9, -3);
    c.lineTo(x + 1.7, -0.5);
    c.fill();
  }
  hand(c, -7.2, -1.8);
  hand(c, 7.2, -1.8);
}

function digger(c: Ctx, p: Pose, t: number, dirt: readonly string[]) {
  const beat = (t / 14) % 1;
  // Plunge fast, haul back slowly.
  const drive = beat < 0.3 ? beat / 0.3 : 1 - (beat - 0.3) / 0.7;
  boot(c, -3, 0);
  boot(c, 2.6, 0);
  c.translate(0, drive * 1.1);
  torso(c, { turn: 0, eyes: drive > 0.7 ? 'shut' : 'open', mouth: 'grit' });
  helmet(c, HELMET, '#e89a12');
  c.fillStyle = '#fffbe0';
  oval(c, 0, -8.4, 1.1, 1);
  // A two-handed spade, straight down in front.
  const y = -4.2 + drive * 2.4;
  limb(c, '#c98544', 0.9, 0, y - 1.2, 0, y + 3.4);
  limb(c, '#c98544', 0.8, -1.5, y - 1.4, 1.5, y - 1.4);
  c.fillStyle = INK;
  c.beginPath();
  c.moveTo(-2.4, y + 2.6);
  c.lineTo(2.4, y + 2.6);
  c.lineTo(2.1, y + 5.2);
  c.lineTo(0, y + 7);
  c.lineTo(-2.1, y + 5.2);
  c.fill();
  c.fillStyle = '#dfe9f2';
  c.beginPath();
  c.moveTo(-1.8, y + 3.1);
  c.lineTo(1.8, y + 3.1);
  c.lineTo(1.5, y + 5);
  c.lineTo(0, y + 6.2);
  c.lineTo(-1.5, y + 5);
  c.fill();
  limb(c, FUR, 1.2, -3.4, -3.4, -1.1, y + 0.4);
  limb(c, FUR, 1.2, 3.4, -3.4, 1.1, y + 0.4);
  // Clods thrown clear on the haul.
  if (beat > 0.3) {
    const f = (beat - 0.3) / 0.7;
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? 1 : -1;
      c.fillStyle = dirt[i % dirt.length];
      const r = (1 - f) * (i < 2 ? 1.2 : 0.8);
      oval(c, s * (3.4 + f * (3.5 + i)), -1.5 - Math.sin(f * Math.PI) * (5 + i * 1.3), r, r);
    }
  }
}

function basher(c: Ctx, p: Pose, t: number, dirt: readonly string[]) {
  const beat = (t / 16) % 1;
  // Wind up over the shoulder, then a quick blow level with the face.
  const wind = beat < 0.6 ? beat / 0.6 : 1 - (beat - 0.6) / 0.16;
  const hit = beat > 0.76;
  const angle = hit ? 0.28 : 0.28 - Math.max(0, wind) * 2.3;
  boot(c, -3, 0);
  boot(c, 2.6, 0);
  c.translate(hit ? 0.7 : 0, 0);
  c.rotate(hit ? 0.12 : -0.04);
  antennae(c, -2.6, -0.2);
  torso(c, { turn: 1, eyes: hit ? 'shut' : 'open', mouth: 'grit' });
  // Red headband, tails flying.
  c.fillStyle = '#e8313f';
  c.fillRect(-3.4, -7.4, 6.9, 1.2);
  c.beginPath();
  c.moveTo(-3.2, -7.2);
  c.lineTo(-6.6, -8.3 + Math.sin((t / 16) * TAU) * 0.6);
  c.lineTo(-6, -6.2);
  c.lineTo(-3.2, -6.2);
  c.fill();
  c.save();
  c.translate(1.2, -4);
  c.rotate(angle);
  limb(c, '#c98544', 0.9, 0, 0, 5.6, 0);
  c.fillStyle = INK;
  c.fillRect(4.4, -3.5, 4, 7);
  c.fillStyle = '#aebfd0';
  c.fillRect(4.9, -3, 3, 6);
  c.fillStyle = '#f3f8fd';
  c.fillRect(4.9, -3, 3, 1.5);
  hand(c, 0.8, 0);
  hand(c, 2.6, 0);
  c.restore();
  if (hit) {
    const f = (beat - 0.76) / 0.24;
    c.fillStyle = '#fff3a0';
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      const r = (i % 2 ? 1.2 : 3.6) * (1 - f * 0.7);
      c.lineTo(10 + Math.cos(a) * r, -2.8 + Math.sin(a) * r);
    }
    c.fill();
    for (let i = 0; i < 3; i++) {
      c.fillStyle = dirt[i % dirt.length];
      oval(c, 7 - f * (4 + i * 2), -6 - f * (3 + i) + f * f * 7, 0.9, 0.9);
    }
  }
}

function builder(c: Ctx, p: Pose, t: number) {
  const beat = (t / 14) % 1;
  const reach = Math.sin(beat * Math.PI);
  boot(c, -2.8, 0);
  boot(c, 1.8, 0);
  // The boards still to lay, strapped on behind: the pile goes down as they do.
  const boards = Math.ceil(p.bricks / 2);
  for (let i = 0; i < boards; i++) {
    const y = -2.8 - i * 1.35;
    c.fillStyle = '#6d3a1a';
    c.fillRect(-7.4, y - 0.2, 4.6, 1.6);
    c.fillStyle = i % 2 ? '#ffd98f' : '#eeb25c';
    c.fillRect(-7.1, y, 4.1, 0.95);
  }
  c.rotate(reach * 0.14);
  torso(c, { turn: 1, eyes: 'open', mouth: 'smile' });
  helmet(c, '#3fb8e8', '#1f86bd');
  // The board in hand, swung down on to the end of the span.
  const hx = 3.4 + reach * 1.6;
  const hy = -5 + reach * 3.4;
  limb(c, FUR, 1.2, 0.6, -3.6, hx, hy);
  c.fillStyle = '#6d3a1a';
  c.fillRect(hx - 1.8, hy - 0.6, 6, 2.2);
  c.fillStyle = '#ffd98f';
  c.fillRect(hx - 1.4, hy - 0.2, 5.2, 1.3);
  hand(c, hx, hy);
}

/** Draws one critter. `low` folds the antennae under a ceiling. */
export function drawCritter(c: Ctx, p: Pose, t: number, dirt: readonly string[], low = false): void {
  c.save();
  c.translate(p.x + 0.5, p.y + 1);
  if (p.state !== 'faller') {
    c.fillStyle = 'rgba(40,10,40,0.28)';
    oval(c, 0, 0.1, 4.6, 0.9);
  }
  c.save();
  if (p.state === 'digger') digger(c, p, t, dirt);
  else {
    if (p.dir < 0 && p.state !== 'blocker') c.scale(-1, 1);
    if (p.state === 'faller') faller(c, p, t);
    else if (p.state === 'blocker') blocker(c, p, t);
    else if (p.state === 'basher') basher(c, p, t, dirt);
    else if (p.state === 'builder') builder(c, p, t);
    else walker(c, p, low);
  }
  c.restore();
  // An umbrella handed to a critter already at work is worn on its back.
  if (p.floater && p.state !== 'walker' && p.state !== 'faller') {
    c.save();
    c.scale(-p.dir, 1);
    c.translate(5, 0);
    c.scale(0.7, 0.7);
    furled(c);
    c.restore();
  }
  c.restore();
}

// --- Baked poses -----------------------------------------------------------

/** Clock ticks between the poses a critter at work is baked at. */
const POSE_STEP = 2;
/** Loop length in ticks of each time-driven pose, floating included. */
const POSE_LOOP: Record<string, number> = { faller: 12, floater: 90, blocker: 140, digger: 14, basher: 16, builder: 14 };
const BOX = 30; // level units wide, with the feet in the middle
const BELOW = 8; // a digger's spade goes well under its feet
const RES = 3;
const MAX_BAKED = 220;

/**
 * Draws the crowd from pictures baked the first time each pose is seen. A
 * critter is some forty paths, so a full field drawn live costs more than
 * everything else on screen; a baked one costs a single blit.
 */
export function createCrowd() {
  const baked = new Map<string, HTMLCanvasElement>();
  return (ctx: Ctx, c: Pose, t: number, dirt: readonly string[], low: boolean): void => {
    const state = c.state === 'faller' && !airborne(c) ? 'walker' : c.state;
    const walking = state === 'walker';
    const loop = POSE_LOOP[state === 'faller' && c.floater ? 'floater' : state] ?? 1;
    // A walker's pose follows its place, everyone else's follows the clock,
    // offset so that a crowd does not move as one.
    const phase = walking
      ? (((c.x * c.dir + c.id * 3) % 11) + 11) % 11
      : Math.floor(((t + c.id * 17) % loop) / POSE_STEP);
    const scared = state === 'faller' && !c.floater && c.fallDist > 26;
    const boards = state === 'builder' ? Math.ceil(c.bricks / 2) : 0;
    const above = c.floater ? 29 : 17;
    const key = `${state}${c.dir}${phase}${c.floater ? 'f' : ''}${walking && low ? 'l' : ''}${scared ? 's' : ''}b${boards}${dirt[0]}`;
    let sprite = baked.get(key);
    if (sprite) {
      baked.delete(key);
      baked.set(key, sprite);
    } else {
      // The pose drawn longest ago goes; the rest are still in the crowd.
      if (baked.size >= MAX_BAKED) baked.delete(baked.keys().next().value!);
      sprite = document.createElement('canvas');
      sprite.width = BOX * RES;
      sprite.height = (above + BELOW) * RES;
      const s = sprite.getContext('2d');
      if (!s) return drawCritter(ctx, c, t, dirt, low);
      s.setTransform(RES, 0, 0, RES, (BOX / 2) * RES, above * RES);
      const pose: Pose = { id: 0, x: walking ? phase * c.dir : 0, y: -1, dir: c.dir, state, floater: c.floater, fallDist: scared ? 99 : 0, bricks: boards * 2, fuse: -1 };
      s.translate(-pose.x - 0.5, 0);
      drawCritter(s, pose, phase * POSE_STEP, dirt, low);
      baked.set(key, sprite);
    }
    // The last second and a half of a fuse sets the whole critter shaking.
    const shake = c.fuse >= 0 && c.fuse < 45 ? Math.sin(t * 1.9) * 0.6 : 0;
    ctx.drawImage(sprite, c.x + 0.5 - BOX / 2 + shake, c.y + 1 - above, BOX, above + BELOW);
  };
}

/** The lit bomb and, over the critter's head, its countdown. */
export function drawFuse(c: Ctx, p: Pose, t: number, plate = true): void {
  if (p.fuse < 0) return;
  const count = Math.max(1, Math.ceil(p.fuse / 30));
  const beat = 1 - (p.fuse % 30) / 30;
  c.save();
  c.translate(p.x + 0.5, p.y + 1);
  // The bomb, hugged to the chest.
  c.fillStyle = '#14141f';
  oval(c, 0, -2.6, 2.9, 2.8);
  c.fillStyle = '#6b7690';
  oval(c, -0.9, -3.6, 0.9, 0.7);
  c.strokeStyle = '#f2dcae';
  c.lineWidth = 0.7;
  c.beginPath();
  c.moveTo(1.4, -4.8);
  c.quadraticCurveTo(3.6, -7.4, 4.6, -5.6);
  c.stroke();
  const s = 1.3 + Math.abs(Math.sin(t * 0.7)) * 1.1;
  c.fillStyle = '#ff7a1a';
  oval(c, 4.7, -5.6, s, s);
  c.fillStyle = '#fff6b0';
  oval(c, 4.7, -5.6, s * 0.5, s * 0.5);
  c.restore();
  if (!plate) return;
  c.save();
  c.translate(p.x + 0.5, p.y + 1);
  // Countdown on a plate that swells with each second.
  const r = 5.4 + (1 - Math.min(1, beat * 3)) * 1.4;
  const y = p.floater && airborne(p) ? -29 : -18.5;
  c.fillStyle = '#ffffff';
  oval(c, 0, y, r + 0.9, r + 0.9);
  c.fillStyle = count <= 2 ? '#d8122d' : '#ee3a2f';
  oval(c, 0, y, r, r);
  c.beginPath();
  c.moveTo(-1.8, y + r);
  c.lineTo(1.8, y + r);
  c.lineTo(0, y + r + 2.6);
  c.fill();
  c.font = 'bold 9px monospace';
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.fillText(count.toString(), 0, y + 3.1);
  c.restore();
}

/** How each skill is shown on its button: a pose, a moment, a scale and a foot line. */
const BADGES: Record<Skill | 'walker', { pose: Partial<Pose>; t: number; scale: number; foot: number }> = {
  walker: { pose: { x: 2 }, t: 0, scale: 2.4, foot: 31 },
  blocker: { pose: { state: 'blocker' }, t: 0, scale: 2.3, foot: 29 },
  digger: { pose: { state: 'digger' }, t: 0, scale: 2.3, foot: 27 },
  basher: { pose: { state: 'basher', x: -1 }, t: 6, scale: 2.2, foot: 30 },
  builder: { pose: { state: 'builder', bricks: 7 }, t: 6, scale: 2.3, foot: 30 },
  floater: { pose: { state: 'faller', floater: true }, t: 0, scale: 1.35, foot: 32 },
  bomber: { pose: { x: 2, fuse: 120 }, t: 2, scale: 2.2, foot: 30 }
};

/** Paints a skill button's (or the title card's) picture into a 44 by 34 canvas. */
export function drawBadge(canvas: HTMLCanvasElement, skill: keyof typeof BADGES, dirt: readonly string[]): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const res = 3;
  canvas.width = 44 * res;
  canvas.height = 34 * res;
  const { pose, t, scale, foot } = BADGES[skill];
  const p: Pose = { id: 0, x: 0, y: -1, dir: 1, state: 'walker', floater: false, fallDist: 0, bricks: 0, fuse: -1, ...pose };
  c.setTransform(res * scale, 0, 0, res * scale, 22 * res, foot * res);
  drawCritter(c, p, t, dirt);
  drawFuse(c, p, t, false);
}

/** The arrow that points a critter's way home, baked once pointing along +x. */
export function createArrow() {
  const size = 8;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = size * RES;
  const c = sprite.getContext('2d');
  if (c) {
    c.setTransform(RES * 0.85, 0, 0, RES * 0.85, (size / 2) * RES, (size / 2) * RES);
    c.beginPath();
    c.moveTo(3.2, 0);
    c.lineTo(-1.8, -2.7);
    c.lineTo(-0.8, 0);
    c.lineTo(-1.8, 2.7);
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = 1.5;
    c.strokeStyle = '#2c4a1e';
    c.stroke();
    c.fillStyle = '#e9ff9a';
    c.fill();
  }
  return (ctx: Ctx, x: number, y: number, angle: number): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
    ctx.restore();
  };
}
