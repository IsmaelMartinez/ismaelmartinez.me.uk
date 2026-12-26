/**
 * The critters themselves: round plum-coloured burrowers with a cream face,
 * two springy antennae and orange boots, and one costume, tool and gait per
 * job so each reads as a silhouette before it reads as a colour.
 *
 * They are rendered figures (`scripts/critters/crowd.py`) on one sheet, and
 * this module chooses the frame. A walker's step is timed by its position
 * rather than the clock, which plants its boots on the ground; everyone else
 * follows the clock, each a little out of step with the next.
 */
import { PX, type SharedArt } from './art';
import type { Critter, Skill } from './critter';
import { FRAMES } from './sheet';
import { hash2 } from './terrainArt';

type Ctx = CanvasRenderingContext2D;
type Loop = keyof typeof FRAMES;

/**
 * Whether a critter looks airborne. Stepping off a one-cell stair makes it a
 * faller for a tick or two, and a parasol popping open there reads as a fault.
 */
export function airborne(c: Pick<Critter, 'state' | 'fallDist'>): boolean {
  return c.state === 'faller' && c.fallDist > 4;
}

/** The fields of a critter its picture depends on. */
export type Pose = Pick<Critter, 'id' | 'x' | 'y' | 'dir' | 'state' | 'floater' | 'fallDist' | 'fuse'>;

const TAU = Math.PI * 2;

function oval(c: Ctx, x: number, y: number, rx: number, ry: number) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}

/** The frame of the basher's swing on which the hammer lands. */
const HIT = 6;

/**
 * The furled parasol, cut from the back of a walker that carries one: its
 * width, and its top and bottom, in sheet pixels of the first `walkf` frame.
 */
const FURLED = { w: 12, top: 4, bottom: 37 };

/** Game ticks each frame of a loop is held for. */
const HOLD: Partial<Record<Loop, number>> = {
  fall: 2,
  scared: 2,
  float: 5,
  block: 5,
  dig: 2,
  bash: 2,
  build: 3,
  cheer: 3,
  wave: 5
};

/** The loop a critter is in and how far along it, in frames. */
function frameOf(c: Pose, t: number, low: boolean): [Loop, number] {
  const beat = (loop: Loop): [Loop, number] => [loop, Math.floor((t + c.id * 17) / (HOLD[loop] ?? 1)) % FRAMES[loop].length];
  if (c.state === 'faller' && airborne(c)) {
    if (!c.floater) return beat(c.fallDist > 26 ? 'scared' : 'fall');
    // The parasol takes a few ticks to open.
    const open = Math.floor((c.fallDist - 5) / 3);
    return open < FRAMES.pop.length ? ['pop', open] : beat('float');
  }
  if (c.state === 'blocker') return beat('block');
  if (c.state === 'digger') return beat('dig');
  if (c.state === 'basher') return beat('bash');
  if (c.state === 'builder') return beat('build');
  const stride = (((c.x * c.dir + c.id * 3) % 11) + 11) % 11;
  if (c.fuse >= 0) return ['bomb', stride];
  return [c.floater ? (low ? 'lowf' : 'walkf') : low ? 'low' : 'walk', stride];
}

/** A stand-in for a figure whose picture has not come yet. */
function plain(ctx: Ctx, x: number, y: number, dir: number) {
  ctx.fillStyle = '#d048bc';
  oval(ctx, x, y - 5.5, 4, 4.2);
  ctx.fillStyle = '#fff1d6';
  oval(ctx, x + dir, y - 5.4, 2.7, 2.3);
  ctx.fillStyle = '#ff9b2f';
  oval(ctx, x - 1.8, y - 0.9, 1.5, 0.9);
  oval(ctx, x + 2, y - 0.9, 1.5, 0.9);
  ctx.fillStyle = '#2b0f2c';
  oval(ctx, x + dir * 1.2 - 1, y - 5.8, 0.6, 0.9);
  oval(ctx, x + dir * 1.2 + 1, y - 5.8, 0.6, 0.9);
}

export interface Crowd {
  dress(shared: SharedArt): void;
  /** Draws one critter in whatever it is doing. `low` folds the antennae under a ceiling. */
  draw(ctx: Ctx, c: Pose, t: number, low: boolean): void;
  /** Draws a frame of a named loop with its feet at a point. */
  pose(ctx: Ctx, loop: Loop, frame: number, x: number, y: number, dir: 1 | -1): void;
  /** Draws the ghost of one, `flap` from -1 to 1 through a wingbeat. */
  ghost(ctx: Ctx, x: number, y: number, flap: number): void;
}

export function createCrowd(): Crowd {
  let sheet: HTMLImageElement | null = null;
  /** A frame of the figure turned to moonlight, for the ones who are lost. */
  const pale = document.createElement('canvas');

  function pose(ctx: Ctx, loop: Loop, frame: number, x: number, y: number, dir: 1 | -1) {
    if (!sheet) return plain(ctx, x, y, dir);
    const cells = FRAMES[loop];
    const [sx, sy, w, h, ox, oy] = cells[((Math.floor(frame) % cells.length) + cells.length) % cells.length];
    if (dir > 0) ctx.drawImage(sheet, sx, sy, w, h, x + ox / PX, y + oy / PX, w / PX, h / PX);
    else {
      ctx.save();
      ctx.translate(x, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet, sx, sy, w, h, ox / PX, y + oy / PX, w / PX, h / PX);
      ctx.restore();
    }
  }

  /** The furled parasol on a critter's back, drawn before the figure so that the body covers its foot. */
  function furled(ctx: Ctx, x: number, y: number, dir: 1 | -1) {
    if (!sheet) return;
    const [sx, sy, , , ox, oy] = FRAMES.walkf[0];
    const { w, top, bottom } = FURLED;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.drawImage(sheet, sx, sy + top, w, bottom - top, ox / PX, (oy + top) / PX, w / PX, (bottom - top) / PX);
    ctx.restore();
  }

  return {
    dress(shared) {
      sheet = shared.crowd;
      const [sx, sy, w, h] = FRAMES.wave[0];
      pale.width = w;
      pale.height = h;
      const c = pale.getContext('2d');
      if (!c) return;
      c.drawImage(sheet, sx, sy, w, h, 0, 0, w, h);
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(226,240,255,0.74)';
      c.fillRect(0, 0, w, h);
    },
    ghost(ctx, x, y, flap) {
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(x + s * 3, y - 7);
        ctx.scale(s, 1);
        ctx.rotate(-0.35 - flap * 0.35);
        // Three feathers to a wing.
        for (const [k, len] of [6.6, 5.4, 4].entries()) {
          ctx.fillStyle = k ? '#dfeefd' : '#ffffff';
          ctx.beginPath();
          ctx.ellipse(len * 0.5, k * 1.5, len * 0.56, 1.15, k * 0.3, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
      const [, , w, h, ox, oy] = FRAMES.wave[0];
      if (sheet) ctx.drawImage(pale, x + ox / PX, y + oy / PX, w / PX, h / PX);
      else plain(ctx, x, y, 1);
      ctx.strokeStyle = '#ffe27a';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(x, y - 14.6, 3.2, 1, 0, 0, TAU);
      ctx.stroke();
    },
    pose,
    draw(ctx, c, t, low) {
      const [loop, frame] = frameOf(c, t, low);
      // The last second and a half of a fuse sets the whole critter shaking.
      const shake = c.fuse >= 0 && c.fuse < 45 ? Math.sin(t * 1.9) * 0.6 : 0;
      const x = c.x + 0.5 + shake;
      const y = c.y + 1;
      if (loop === 'float') {
        // Swings from a point over the canopy, as a weight on a parachute does.
        const swing = Math.sin(((t + c.id * 17) / 90) * TAU) * 0.09;
        ctx.save();
        ctx.translate(x, y - 22);
        ctx.rotate(swing);
        pose(ctx, loop, frame, 0, 22, c.dir);
        ctx.restore();
        return;
      }
      if (c.state !== 'faller') {
        ctx.fillStyle = 'rgba(30,8,40,0.2)';
        oval(ctx, x, y + 0.1, 4.8, 1);
        oval(ctx, x, y + 0.1, 3.2, 0.7);
      }
      const facing = c.state === 'blocker' || c.state === 'digger' ? 1 : c.dir;
      // Walkers have frames of their own for it; anyone at work wears it over the same shoulder.
      if (c.floater && loop !== 'walkf' && loop !== 'lowf' && loop !== 'pop') furled(ctx, x, y, facing);
      pose(ctx, loop, frame, x, y, facing);
      if (loop === 'bash') {
        // Dust and chips off the face at every blow, whether or not it gave way.
        const length = FRAMES.bash.length * (HOLD.bash ?? 1);
        const since = (t + c.id * 17 - HIT * (HOLD.bash ?? 1) + length * 100) % length;
        if (since < 9) {
          const k = since / 9;
          for (let n = 0; n < 6; n++) {
            const a = (hash2(n, c.id) - 0.5) * 2.6;
            const far = 1.5 + k * (4 + hash2(n, 3) * 4);
            ctx.globalAlpha = (1 - k) * (n % 2 ? 0.95 : 0.6);
            ctx.fillStyle = n % 2 ? '#fff0d2' : '#d8bfa4';
            const r = n % 2 ? 0.55 : 0.9 + k * 1.3;
            oval(ctx, x + c.dir * (10.5 - Math.cos(a) * far), y - 5.5 + Math.sin(a) * far + k * k * 3, r, r);
          }
          ctx.globalAlpha = 1;
        }
      }
    }
  };
}

/** The countdown over a critter whose fuse is lit. */
export function drawFuse(c: Ctx, p: Pose, t: number): void {
  if (p.fuse < 0) return;
  const count = Math.max(1, Math.ceil(p.fuse / 30));
  const beat = 1 - (p.fuse % 30) / 30;
  // A walker holds its bomb overhead, so its count goes higher still.
  const walking = p.state === 'walker' || (p.state === 'faller' && !airborne(p));
  const up = walking ? 31 : p.floater && airborne(p) ? 33 : 22;
  c.save();
  c.translate(p.x + 0.5, Math.max(8, p.y + 1 - up));
  if (!walking) {
    // The spark on the end of the fuse, at the foot of the plate.
    const s = 1 + Math.abs(Math.sin(t * 0.7)) * 0.9;
    c.fillStyle = '#ff7a1a';
    oval(c, 0, 9, s, s);
    c.fillStyle = '#fff6b0';
    oval(c, 0, 9, s * 0.5, s * 0.5);
  }
  const r = 5 + (1 - Math.min(1, beat * 3)) * 1.4;
  c.fillStyle = 'rgba(40,6,20,0.35)';
  oval(c, 0, 0.7, r + 0.9, r + 0.9);
  c.fillStyle = '#ffffff';
  oval(c, 0, 0, r + 0.8, r + 0.8);
  c.fillStyle = count <= 2 ? '#c90f28' : '#e8352c';
  oval(c, 0, 0, r, r);
  c.font = '800 8.5px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#ffffff';
  c.fillText(count.toString(), 0, 0.5);
  c.restore();
}

/** Where each skill stands on `cast.webp`, its size on the button and its foot line. */
const BADGES: Record<Skill | 'walker', { cell: number; scale: number; foot: number; x?: number }> = {
  walker: { cell: 0, scale: 2.35, foot: 32 },
  blocker: { cell: 1, scale: 2.2, foot: 30 },
  digger: { cell: 2, scale: 2.15, foot: 27 },
  basher: { cell: 3, scale: 2, foot: 30, x: -5 },
  builder: { cell: 4, scale: 2.25, foot: 30, x: -2 },
  floater: { cell: 5, scale: 1.5, foot: 32 },
  bomber: { cell: 6, scale: 1.55, foot: 32 }
};

/** Paints a skill button's (or the title card's) picture into a 44 by 34 canvas. */
export function drawBadge(canvas: HTMLCanvasElement, skill: keyof typeof BADGES, shared: SharedArt): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const res = 3;
  canvas.width = 44 * res;
  canvas.height = 34 * res;
  const { cell, scale, foot, x = 0 } = BADGES[skill];
  c.setTransform(res, 0, 0, res, 0, 0);
  c.imageSmoothingQuality = 'high';
  // Cells are 34 by 42 units at eight pixels each, the feet nine units up.
  c.drawImage(shared.cast, cell * 272, 0, 272, 336, 22 + x - 17 * scale, foot - 33 * scale, 34 * scale, 42 * scale);
}

/** The arrow that points a critter's way home, baked once pointing along +x. */
export function createArrow() {
  const size = 8;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = size * PX;
  const c = sprite.getContext('2d');
  if (c) {
    c.setTransform(PX * 0.85, 0, 0, PX * 0.85, (size / 2) * PX, (size / 2) * PX);
    c.beginPath();
    // A head and a shaft: at any angle there is no doubt which end is the point.
    c.moveTo(3.4, 0);
    c.lineTo(0.3, -2.7);
    c.lineTo(0.3, -1);
    c.lineTo(-3, -1);
    c.lineTo(-3, 1);
    c.lineTo(0.3, 1);
    c.lineTo(0.3, 2.7);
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
