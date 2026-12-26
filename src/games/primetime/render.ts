/**
 * PRIME TIME's picture, the part that plays: every figure on the floor is a
 * bitmap from `sprites.ts`, drawn over the lit studio of `scene.ts`. Shadows
 * are checker-dithered black, as the arcade's were. The gore the clubbers
 * leave is painted into the room's floor (`createFloor`), which the game lays
 * clean at every door; everything that moves is drawn per frame by the
 * functions below, each reading the run and nothing else, so `game.ts` only
 * decides the order.
 *
 * The floors are light, so whatever is pale or yellow (the rounds, the cash
 * floaters, the banners) is drawn over a dark edge in `INK`. The HUD stays in
 * the page's DOM (the cabinet convention), styled there as the arcade's blue
 * LED counters.
 */
import type { Effects } from '../engine';
import { hash01 } from '../engine';
import { ARENA, CANVAS_H, CANVAS_W, DOOR_W, SIDES, dirIndex, doorRect, inwardOf, type Pt } from './arena';
import { SCARFACE_PHASE, bossStage } from './bosses';
import { ORB_CHARGE, type Enemy } from './enemies';
import {
  COBRA_HEAD,
  COBRA_SEGMENT,
  ITEM_SPRITES,
  MINE,
  MUTOID,
  MUTOID_HURT,
  ORB_FRAMES,
  PLAYER,
  PLAYER_DOWN,
  SCARFACE,
  SHRAPNEL,
  SKULL,
  SNAKE_HEAD,
  SNAKE_SEGMENT,
  TANK,
  drawSprite,
  flashDef,
  gruntSprite,
  orbSprite,
  sprite,
  type SpriteDef
} from './sprites';
import { DEATH_SECONDS } from './run';
import { ITEMS, type Item, type ItemId } from './items';
import { CIRCUITS, DOME_SECONDS, neighbour, type RoomDef } from './rooms';
import { MAP_SECONDS, RESPAWN_INVULN, type RunState } from './run';
import type { EnemyKind } from './enemies';
import type { Stick } from './input';
import { STICK_RANGE } from './input';
import { INK, drawLight, drawTwinkle, type StudioTheme } from './scene';

/** The contestant's skin, for the hands on the gun. */
const SKIN_TONE = '#f1b98a';

/** The colour each kind's particles burst in: a clubber bleeds, steel sparks grey. */
export const ENEMY_COLOR: Record<Enemy['kind'], string> = {
  grunt: '#d9342b',
  orb: '#6a4ad0',
  mine: '#5a5a70',
  shrapnel: '#5a5a70',
  tank: '#5a5a70',
  snake: '#38bdf8',
  mutoid: '#2fa84a',
  scarface: '#b8b830',
  cobra: '#c0281c'
};

/** The proper names on the boss bar; names, so the same in every locale. */
export const BOSS_NAME: Record<'mutoid' | 'scarface' | 'cobra', string> = {
  mutoid: 'MUTOID MAN',
  scarface: 'SCARFACE',
  cobra: 'COBRA DEATH'
};

let ditherPattern: CanvasPattern | null | undefined;

/** A 2 x 2 black checker, the arcade's shadow. */
function dither(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (ditherPattern === undefined) {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#000000';
      g.fillRect(0, 0, 1, 1);
      g.fillRect(1, 1, 1, 1);
    }
    ditherPattern = g ? ctx.createPattern(c, 'repeat') : null;
  }
  return ditherPattern;
}

/** Shadow under every body on the floor: a checker-dithered black ellipse, as the arcade drew them. */
function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = dither(ctx) ?? 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + r * 0.7, r * 1.1, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

export interface Floor {
  /** Lays a clean floor: at every door, and whenever the studio's bake changes. */
  clear(): void;
  /** The same floor at a new device-pixel ratio, gore included. */
  rebuild(dpr: number): void;
  /** A clubber's blood where he fell: red pixels thrown round the spot, seeded so the frame is deterministic. */
  splat(x: number, y: number, seed: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
}

/** Splats before a room's gore starts to thin, and how many more it takes to thin all the way. */
const GORE_FULL = 20;
const GORE_FADE = 50;

/**
 * The floor of the room being played: the baked studio with the gore painted
 * into it, as Smash TV's stayed. One opaque canvas at device resolution, so
 * a frame costs one unscaled blit; the gore used to be a translucent sheet of
 * its own scaled up over the studio, which was most of the frame's raster.
 * Later splats are fainter and smaller, so a floor late in a fight still
 * shows the living apart from the dead.
 */
export function createFloor(paintGround: (ctx: CanvasRenderingContext2D) => void): Floor {
  let canvas: HTMLCanvasElement | null = null;
  let g: CanvasRenderingContext2D | null = null;
  let splats: { x: number; y: number; seed: number }[] = [];
  function paintSplat({ x, y, seed }: { x: number; y: number; seed: number }, nth: number): void {
    if (!g) return;
    const wear = Math.min(1, Math.max(0, nth - GORE_FULL) / GORE_FADE);
    const drops = 30 - Math.round(wear * 14);
    g.globalAlpha = 0.6 - wear * 0.3;
    for (let i = 0; i < drops; i++) {
      const a = hash01(seed + i, 21) * Math.PI * 2;
      const d = hash01(seed + i, 22) ** 1.6 * 24;
      const sx = Math.round(x + Math.cos(a) * d);
      const sy = Math.round(y + Math.sin(a) * d * 0.75);
      if (sx < ARENA.x || sy < ARENA.y || sx >= ARENA.x + ARENA.w || sy >= ARENA.y + ARENA.h) continue;
      const size = hash01(seed + i, 23) < 0.3 ? 3 : 2;
      g.fillStyle = hash01(seed + i, 24) < 0.55 ? '#e0142e' : '#a80c28';
      g.fillRect(sx, sy, size, size);
    }
    g.fillStyle = '#c01030';
    g.fillRect(Math.round(x) - 4, Math.round(y) - 2, 8, 5);
    g.fillStyle = '#ff3048';
    g.fillRect(Math.round(x) - 2, Math.round(y) - 1, 4, 2);
    g.globalAlpha = 1;
  }
  const lay = () => {
    if (!g) return;
    paintGround(g);
    splats.forEach((s, i) => paintSplat(s, i + 1));
  };
  return {
    clear() {
      splats = [];
      lay();
    },
    rebuild(dpr) {
      canvas = document.createElement('canvas');
      canvas.width = CANVAS_W * dpr;
      canvas.height = CANVAS_H * dpr;
      g = canvas.getContext('2d', { alpha: false });
      g?.scale(dpr, dpr);
      lay();
    },
    splat(x, y, seed) {
      const s = { x, y, seed };
      paintSplat(s, splats.push(s));
    },
    draw(ctx) {
      if (g && canvas) ctx.drawImage(canvas, 0, 0, CANVAS_W, CANVAS_H);
      else paintGround(ctx);
    }
  };
}

/**
 * The doors, over the set's portals. While the room is still sending the
 * crowd through, each glows red under a pair of alarm lamps; once it is
 * cleared, a steel shutter comes down on every door that leads nowhere, and
 * the ones that lead on pour out light with arrows marching through them.
 */
export function drawDoors(ctx: CanvasRenderingContext2D, run: RunState, clock: number, theme: StudioTheme, moving = true): void {
  const live = run.phase === 'room' && run.schedule.length > 0;
  const closing = run.phase === 'cleared' ? (moving ? Math.min(1, run.phaseT / 0.35) : 1) : 0;
  for (const side of SIDES) {
    const r = doorRect(side);
    const inward = inwardOf(side);
    const flat = inward.x === 0;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    if (run.openDoors.includes(side)) {
      const pulse = 0.75 + 0.25 * Math.sin(clock * 6);
      drawLight(ctx, '#fff27a', cx + inward.x * 22, cy + inward.y * 22, flat ? 62 : 78, flat ? 78 : 62, pulse);
      // Four chevrons marching outward along the runway and through the gap.
      for (const grow of [3, 0]) {
        ctx.fillStyle = grow ? INK : Math.floor(clock * 6) % 2 === 0 ? '#ffe23a' : '#ffffff';
        for (let i = 0; i < 4; i++) {
          const t = ((clock * 1.2 + i / 4) % 1) * 84;
          const along = 66 - t;
          const px = cx + inward.x * along;
          const py = cy + inward.y * along;
          const u = (a: number, b: number) => ctx.lineTo(px + inward.x * a - inward.y * b, py + inward.y * a + inward.x * b);
          ctx.beginPath();
          u(-9 - grow, 0);
          u(4, -17 - grow);
          u(12 + grow, -17 - grow);
          u(0 + grow, 0);
          u(12 + grow, 17 + grow);
          u(4, 17 + grow);
          ctx.closePath();
          ctx.fill();
        }
      }
      continue;
    }
    if (closing > 0) {
      const w = flat ? r.w - 10 : (r.w - 4) * closing;
      const h = flat ? (r.h - 4) * closing : r.h - 10;
      const x = flat ? r.x + 5 : inward.x > 0 ? 2 : CANVAS_W - 2 - w;
      const y = flat ? (inward.y > 0 ? 2 : CANVAS_H - 2 - h) : r.y + 5;
      ctx.fillStyle = '#5c668a';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#aeb8d6';
      if (flat) for (let k = 0; k < h - 2; k += 6) ctx.fillRect(x, y + k, w, 4);
      else for (let k = 0; k < w - 2; k += 6) ctx.fillRect(x + k, y, 4, h);
      if (closing === 1) {
        ctx.fillStyle = theme.wallDark;
        ctx.fillRect(cx - 9, cy - 9, 18, 18);
        ctx.fillStyle = '#ff3b4e';
        ctx.fillRect(cx - 6, cy - 2, 12, 4);
      }
      continue;
    }
    if (live) {
      const glow = 0.5 + 0.4 * Math.sin(clock * 8 + SIDES.indexOf(side));
      drawLight(ctx, '#ff2438', cx + inward.x * 10, cy + inward.y * 10, flat ? 46 : 26, flat ? 26 : 46, glow);
      for (const end of [-1, 1]) {
        const x = cx + (flat ? end * 37 : inward.x * 10);
        const y = cy + (flat ? inward.y * 10 : end * 37);
        ctx.fillStyle = INK;
        ctx.fillRect(x - 4, y - 4, 8, 8);
        ctx.fillStyle = glow > 0.5 ? '#ff5a5a' : '#8a1020';
        ctx.fillRect(x - 3, y - 3, 6, 6);
      }
    }
  }
}

/**
 * The contestant: a body chosen by the aim (front for a downward aim, back for
 * an upward one, side for east and west), jeans that scissor with the walk,
 * and the long grey gun turned to the aim with a muzzle flash at its end. The
 * gun passes behind him when he fires upward; a blink while invulnerable, a
 * bubble while shielded.
 */
export function drawPlayer(ctx: CanvasRenderingContext2D, run: RunState, clock: number, flashT: number): void {
  if (!run.alive) return;
  const p = run.player;
  if (p.invuln > 0 && Math.floor(clock * 14) % 2 === 0 && p.invuln < RESPAWN_INVULN) ctx.globalAlpha = 0.4;
  shadow(ctx, p.x, p.y + 6, p.r);
  const dir = dirIndex(p.aim);
  const up = dir >= 5;
  const side = dir === 0 || dir === 4;
  const view = side ? 'side' : up ? 'back' : 'front';
  const frame = p.moving ? Math.floor(clock * 8) % 2 : 0;
  const body = PLAYER[view][frame];
  const name = `player-${view}-${frame}`;
  const gun = () => {
    const a = Math.atan2(p.aim.y, p.aim.x);
    ctx.save();
    ctx.translate(Math.round(p.x), Math.round(p.y) + (up ? -8 : side ? -5 : -3));
    ctx.rotate(a);
    // The arcade's long rifle: stock, magazine, sight, a slotted barrel and two hands on it.
    const metal = (colour: string, x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
    };
    metal('#0b0b12', -6, -3, 37, 6);
    metal('#0b0b12', 7, 2, 6, 5);
    metal('#0b0b12', 10, -5, 7, 3);
    metal('#6b3a1c', -5, -2, 6, 4);
    metal('#a8642e', -5, -2, 6, 1);
    metal('#55555e', 2, -2, 14, 4);
    metal('#b8b8c2', 2, -2, 14, 1);
    metal('#8a8a94', 11, -4, 5, 1);
    metal('#3a3a48', 8, 2, 4, 4);
    metal('#8a8a94', 16, -1, 13, 2);
    metal('#e8e8f0', 16, -1, 13, 1);
    metal('#2a2a32', 28, -3, 3, 6);
    for (let k = 18; k < 27; k += 3) metal('#0b0b12', k, 0, 1, 1);
    metal(SKIN_TONE, 3, -1, 4, 5);
    metal(SKIN_TONE, 17, -2, 4, 5);
    metal('#c0683a', 3, 3, 4, 1);
    metal('#c0683a', 17, 2, 4, 1);
    if (flashT > 0) {
      const r = 15 + flashT * 120;
      drawLight(ctx, '#fff2a0', 36, 0, 26, 26, 0.9);
      ctx.fillStyle = '#ff8a1f';
      ctx.beginPath();
      for (const [x, y] of [
        [0, -3],
        [7, -r * 0.62],
        [9, -4],
        [r * 1.15, 0],
        [9, 4],
        [7, r * 0.62],
        [0, 3]
      ])
        ctx.lineTo(31 + x, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fffbe0';
      ctx.beginPath();
      ctx.ellipse(37, 0, r * 0.42, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  if (up) gun();
  drawSprite(ctx, sprite(name, body), p.x, p.y - 6, p.aim.x < 0);
  if (!up) gun();
  ctx.globalAlpha = 1;
  if (p.shield > 0) {
    const fade = p.shield < 2 ? 0.3 + 0.7 * Math.abs(Math.sin(clock * 10)) : 1;
    ctx.strokeStyle = `rgba(10, 160, 90, ${0.95 * fade})`;
    ctx.fillStyle = `rgba(120, 255, 180, ${0.3 * fade})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 24 + Math.sin(clock * 5) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (p.boots > 0 && p.moving) {
    ctx.strokeStyle = 'rgba(26, 16, 56, 0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const o = (i - 1) * 6;
      ctx.beginPath();
      ctx.moveTo(p.x - p.facing.x * 14 - p.facing.y * o, p.y - p.facing.y * 14 + p.facing.x * o);
      ctx.lineTo(p.x - p.facing.x * 26 - p.facing.y * o, p.y - p.facing.y * 26 + p.facing.x * o);
      ctx.stroke();
    }
  }
}

/** The death: a white ring bursting out, the contestant down on the floor, flickering out. */
export function drawPlayerDeath(ctx: CanvasRenderingContext2D, run: RunState, clock: number): void {
  if (run.phase !== 'dying') return;
  const p = run.player;
  const t = run.phaseT / DEATH_SECONDS;
  if (t < 0.5) {
    drawLight(ctx, '#ff2438', p.x, p.y, 30 + t * 190, 30 + t * 190, 0.8 * (1 - t * 2));
    ctx.strokeStyle = `rgba(255, 255, 255, ${1 - t * 2})`;
    ctx.lineWidth = 8 * (1 - t * 2) + 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10 + t * 160, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (Math.floor(clock * 10) % 3 === 0 && t > 0.6) return;
  shadow(ctx, p.x, p.y + 8, p.r);
  drawSprite(ctx, sprite('player-down', PLAYER_DOWN), p.x, p.y + 4, p.facing.x < 0);
}

/** A body on its way out: the sprite of what died, tumbling along the blow and fading. */
export interface Corpse {
  kind: EnemyKind | 'mutoid' | 'scarface' | 'cobra';
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  armed: boolean;
  kit: number;
  spin: number;
}

/** Seconds a tumbling body stays on the floor. */
export const CORPSE_SECONDS = 0.45;

/** Scarface's face for his state: the second stage shows the brain, a wind-up or charge the open mouth. */
function scarfaceFrame(e: Enemy): 'calm' | 'rage' | 'hurt' {
  if (bossStage(e)) return 'hurt';
  return e.phase === SCARFACE_PHASE.windup || e.phase === SCARFACE_PHASE.charge ? 'rage' : 'calm';
}

/** The main bitmap for an enemy kind, as the live draw and the flash and the tumble all need it. */
function kindSprite(kind: Corpse['kind'], armed: boolean, kit: number, stage = 0, face: 'calm' | 'rage' | 'hurt' = 'calm'): { name: string; def: SpriteDef } {
  switch (kind) {
    case 'grunt':
      return { name: `grunt-${kit}-0`, def: gruntSprite(kit, 0) };
    case 'orb':
      return { name: armed ? 'orb-armed-0' : 'orb-quiet-0', def: orbSprite(armed ? 'armed' : 'quiet', 0) };
    case 'mine':
      return { name: 'mine', def: MINE };
    case 'shrapnel':
      return { name: 'shrapnel0', def: SHRAPNEL[0] };
    case 'tank':
      return { name: 'tank', def: TANK };
    case 'snake':
      return { name: 'snake-head', def: SNAKE_HEAD };
    case 'mutoid':
      return stage ? { name: 'mutoid-hurt', def: MUTOID_HURT } : { name: 'mutoid', def: MUTOID };
    case 'scarface':
      return { name: `scarface-${face}`, def: SCARFACE[face] };
    case 'cobra':
      return { name: 'cobra-head', def: COBRA_HEAD };
  }
}

export function drawCorpses(ctx: CanvasRenderingContext2D, corpses: readonly Corpse[]): void {
  for (const c of corpses) {
    const k = Math.min(1, c.t / CORPSE_SECONDS);
    ctx.globalAlpha = 1 - k * k;
    const { name, def } = kindSprite(c.kind, c.armed, c.kit, 0, 'hurt');
    drawSprite(ctx, sprite(name, def), c.x, c.y, false, c.spin * c.t * 14);
  }
  ctx.globalAlpha = 1;
}

/** The white flash of an enemy that has just been hit: its own silhouette over it. */
function drawFlash(ctx: CanvasRenderingContext2D, e: Enemy, clock: number, kit: number): void {
  const { name, def } = kindSprite(e.kind as Corpse['kind'], e.armed, kit, e.boss ? bossStage(e) : 0, e.kind === 'scarface' ? scarfaceFrame(e) : 'calm');
  const at = spriteAnchor(e, clock);
  // A boss is hit many times a second: a full flash would hide his face for the whole fight.
  ctx.globalAlpha = e.boss ? 0.45 : 0.85;
  drawSprite(ctx, sprite(`${name}-flash`, flashDef(def)), e.x + at.dx, e.y + at.dy, at.flip, at.angle);
  ctx.globalAlpha = 1;
}

/** Where each kind's main bitmap sits relative to its body, so the flash lands on the drawing. */
function spriteAnchor(e: Enemy, clock: number): { dx: number; dy: number; flip: boolean; angle: number } {
  switch (e.kind) {
    case 'grunt':
      return { dx: 0, dy: -4, flip: e.vx < 0, angle: 0 };
    case 'orb':
      return { dx: 0, dy: Math.sin(clock * 4 + e.jitter) * 2, flip: false, angle: 0 };
    case 'shrapnel':
      return { dx: 0, dy: -4, flip: e.vx < 0, angle: 0 };
    case 'snake':
    case 'cobra':
      return { dx: 0, dy: 0, flip: false, angle: Math.atan2(e.vy, e.vx) };
    case 'mutoid':
      return { dx: 0, dy: -8, flip: false, angle: 0 };
    case 'scarface':
      return { dx: 0, dy: Math.sin(clock * 3 + e.jitter) * 3, flip: e.vx < 0, angle: 0 };
    default:
      return { dx: 0, dy: 0, flip: false, angle: 0 };
  }
}

function drawGrunt(ctx: CanvasRenderingContext2D, e: Enemy, clock: number, kit: number): void {
  shadow(ctx, e.x, e.y + 6, e.r);
  const frame = [0, 1, 2, 1][Math.floor(clock * 9 + e.jitter) % 4];
  drawSprite(ctx, sprite(`grunt-${kit}-${frame}`, gruntSprite(kit, frame)), e.x, e.y - 4, e.vx < 0);
}

function drawOrb(ctx: CanvasRenderingContext2D, e: Enemy, clock: number): void {
  // An armed orb about to shoot flares white: the telegraph.
  const charging = e.armed && e.timer <= ORB_CHARGE;
  const hover = Math.sin(clock * 4 + e.jitter) * 2;
  shadow(ctx, e.x, e.y + 10, e.r * 0.8);
  if (charging) {
    drawLight(ctx, '#ff3b4e', e.x, e.y + hover, e.r + 18, e.r + 18, 0.95);
    drawLight(ctx, '#ffffff', e.x, e.y + hover, e.r + 9, e.r + 9, 0.95);
  }
  const state = charging ? 'charging' : e.armed ? 'armed' : 'quiet';
  const frame = Math.floor(clock * 6 + e.jitter) % ORB_FRAMES;
  drawSprite(ctx, sprite(`orb-${state}-${frame}`, orbSprite(state, frame)), e.x, e.y + hover);
}

function drawMine(ctx: CanvasRenderingContext2D, e: Enemy, clock: number): void {
  // A warning ring on the floor: grey steel on a bright floor needs one.
  const alarm = Math.floor(clock * (e.hp < e.maxHp ? 10 : 3) + e.jitter) % 2 === 0;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(e.x, e.y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = alarm ? '#ff3b4e' : '#ffb21f';
  ctx.beginPath();
  ctx.arc(e.x, e.y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = alarm ? '#ffd0d0' : '#fff0c0';
  ctx.beginPath();
  ctx.arc(e.x, e.y, 10, 0, Math.PI * 2);
  ctx.fill();
  drawSprite(ctx, sprite('mine', MINE), e.x, e.y);
  // The tip lamps blink with it, faster once the mine has been hit.
  if (alarm) {
    ctx.fillStyle = '#ff2438';
    for (const [sx, sy] of [
      [-8, -8],
      [8, -8],
      [-8, 8],
      [8, 8]
    ])
      ctx.fillRect(e.x + sx - 1, e.y + sy - 1, 2, 2);
  }
}

function drawShrapnel(ctx: CanvasRenderingContext2D, e: Enemy, clock: number): void {
  shadow(ctx, e.x, e.y + 8, e.r);
  const frame = Math.floor(clock * 6 + e.jitter) % 2;
  drawSprite(ctx, sprite(`shrapnel${frame}`, SHRAPNEL[frame]), e.x, e.y - 4, e.vx < 0);
  // The core pulses.
  if (Math.floor(clock * 8) % 2 === 0) {
    ctx.fillStyle = '#ff7a6a';
    ctx.fillRect(e.x - 2, e.y - 4, 4, 4);
  }
}

function drawTank(ctx: CanvasRenderingContext2D, e: Enemy, player: Pt, clock: number): void {
  shadow(ctx, e.x, e.y + 8, e.r);
  drawSprite(ctx, sprite('tank', TANK), e.x, e.y);
  // Tread motion: a dark bar rolling along each tread.
  const roll = Math.floor((clock * 16 + e.jitter) % 9) * 4;
  ctx.fillStyle = '#0b0b12';
  ctx.fillRect(e.x - 16 + roll, e.y - 12, 2, 4);
  ctx.fillRect(e.x - 16 + roll, e.y + 8, 2, 4);
  // The turret, turned to the contestant.
  const a = Math.atan2(player.y - e.y, player.x - e.x);
  ctx.save();
  ctx.translate(Math.round(e.x), Math.round(e.y));
  ctx.rotate(a);
  ctx.fillStyle = '#0b0b12';
  ctx.fillRect(4, -4, 22, 8);
  ctx.fillStyle = '#5a5a66';
  ctx.fillRect(6, -2, 18, 4);
  ctx.fillStyle = '#0b0b12';
  ctx.fillRect(22, -3, 5, 6);
  ctx.restore();
}

function drawSnake(ctx: CanvasRenderingContext2D, e: Enemy): void {
  const tail = e.tail ?? [];
  const seg = sprite('snake-seg', SNAKE_SEGMENT);
  for (const s of tail) shadow(ctx, s.x, s.y + 5, 7);
  for (let i = tail.length - 1; i >= 0; i--) {
    const s = tail[i];
    const prev = i === 0 ? e : tail[i - 1];
    drawSprite(ctx, seg, s.x, s.y, false, Math.atan2(prev.y - s.y, prev.x - s.x));
  }
  shadow(ctx, e.x, e.y + 6, e.r);
  drawSprite(ctx, sprite('snake-head', SNAKE_HEAD), e.x, e.y, false, Math.atan2(e.vy, e.vx));
}

function drawMutoid(ctx: CanvasRenderingContext2D, e: Enemy, clock: number): void {
  shadow(ctx, e.x, e.y + 44, e.r * 1.3);
  const stage = bossStage(e);
  drawSprite(ctx, stage ? sprite('mutoid-hurt', MUTOID_HURT) : sprite('mutoid', MUTOID), e.x, e.y - 8);
  // Tread motion along the base.
  const roll = Math.floor((clock * 10) % 3) * 3;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  for (let x = -40 + roll; x < 40; x += 9) ctx.fillRect(e.x + x, e.y + 44, 3, 12);
  if (e.t < 1.4) return;
  if (stage) {
    // Sparks off the torn torso.
    ctx.fillStyle = Math.floor(clock * 16) % 2 ? '#fde047' : '#f97316';
    ctx.fillRect(e.x + Math.sin(clock * 9) * 20, e.y - 6 + Math.cos(clock * 7) * 12, 4, 4);
    ctx.fillRect(e.x - 18 + Math.cos(clock * 11) * 12, e.y + 8 + Math.sin(clock * 13) * 8, 3, 3);
  }
}

function drawScarface(ctx: CanvasRenderingContext2D, e: Enemy, clock: number): void {
  const winding = e.phase === SCARFACE_PHASE.windup;
  const shake = winding ? Math.sin(clock * 60) * 4 : 0;
  const hover = Math.sin(clock * 3 + e.jitter) * 3;
  shadow(ctx, e.x, e.y + 40, e.r);
  const face = scarfaceFrame(e);
  drawSprite(ctx, sprite(`scarface-${face}`, SCARFACE[face]), e.x + shake, e.y + hover, e.vx < 0);
  if (e.phase === SCARFACE_PHASE.charge) {
    // Speed lines behind the charge.
    const speed = Math.hypot(e.vx, e.vy) || 1;
    ctx.strokeStyle = 'rgba(26, 16, 56, 0.6)';
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(e.x - (e.vx / speed) * 50 - (e.vy / speed) * i * 18, e.y - (e.vy / speed) * 50 + (e.vx / speed) * i * 18);
      ctx.lineTo(e.x - (e.vx / speed) * 74 - (e.vy / speed) * i * 18, e.y - (e.vy / speed) * 74 + (e.vx / speed) * i * 18);
      ctx.stroke();
    }
  }
}

function drawCobra(ctx: CanvasRenderingContext2D, e: Enemy): void {
  const tail = e.tail ?? [];
  const seg = sprite('cobra-seg', COBRA_SEGMENT);
  for (let i = tail.length - 1; i >= 0; i--) {
    const s = tail[i];
    shadow(ctx, s.x, s.y + 10, 14);
    drawSprite(ctx, seg, s.x, s.y);
  }
  shadow(ctx, e.x, e.y + 14, e.r);
  drawSprite(ctx, sprite('cobra-head', COBRA_HEAD), e.x, e.y, false, Math.atan2(e.vy, e.vx));
}

export function drawEnemies(ctx: CanvasRenderingContext2D, run: RunState, clock: number, flashes: ReadonlySet<number>): void {
  // Mines first, so the crowd walks over them; bosses last, over everything.
  const order = (e: Enemy) => (e.kind === 'mine' ? 0 : e.boss ? 2 : 1);
  const sorted = [...run.enemies].sort((a, b) => order(a) - order(b) || a.y - b.y);
  const kit = run.circuit;
  for (const e of sorted) {
    switch (e.kind) {
      case 'grunt':
        drawGrunt(ctx, e, clock, kit);
        break;
      case 'orb':
        drawOrb(ctx, e, clock);
        break;
      case 'mine':
        drawMine(ctx, e, clock);
        break;
      case 'shrapnel':
        drawShrapnel(ctx, e, clock);
        break;
      case 'tank':
        drawTank(ctx, e, run.player, clock);
        break;
      case 'snake':
        drawSnake(ctx, e);
        break;
      case 'mutoid':
        drawMutoid(ctx, e, clock);
        break;
      case 'scarface':
        drawScarface(ctx, e, clock);
        break;
      case 'cobra':
        drawCobra(ctx, e);
        break;
    }
    if (flashes.has(e.id)) drawFlash(ctx, e, clock, kit);
  }
}

/** A four-point sparkle, the arcade's white round, inked so it reads on a bright floor. */
function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, colour: string, core: string): void {
  const cx = Math.round(x);
  const cy = Math.round(y);
  ctx.fillStyle = INK;
  ctx.fillRect(cx - size - 2, cy - 3, size * 2 + 5, 6);
  ctx.fillRect(cx - 3, cy - size - 2, 6, size * 2 + 5);
  ctx.fillStyle = colour;
  ctx.fillRect(cx - size, cy - 1, size * 2 + 1, 2);
  ctx.fillRect(cx - 1, cy - size, 2, size * 2 + 1);
  ctx.fillStyle = core;
  ctx.fillRect(cx - 2, cy - 2, 4, 4);
}

/** The tapering streak behind something fast. */
function streak(ctx: CanvasRenderingContext2D, x: number, y: number, ux: number, uy: number, len: number, half: number): void {
  ctx.beginPath();
  ctx.moveTo(x - uy * half, y + ux * half);
  ctx.lineTo(x + uy * half, y - ux * half);
  ctx.lineTo(x - ux * len, y - uy * len);
  ctx.closePath();
  ctx.fill();
}

/**
 * The contestant's rounds are white sparkles on a blue streak, a spread
 * shot's a pink one, a grenade a dark ball on a lob, a rocket a finned dart
 * on a flame. Hostile shots are yellow balls in a black ring over a red
 * glow, the most lethal thing on the floor and the one thing drawn hot.
 */
export function drawShots(ctx: CanvasRenderingContext2D, run: RunState, clock: number): void {
  for (const s of run.shots) {
    const speed = Math.hypot(s.vx, s.vy) || 1;
    const ux = s.vx / speed;
    const uy = s.vy / speed;
    if (s.weapon === 'grenade') {
      shadow(ctx, s.x, s.y + 9, s.r);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#28a85a';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(s.x - 2, s.y - 2, 2, 2);
      ctx.fillStyle = Math.floor(clock * 20) % 2 ? '#ff3b4e' : '#ffe95c';
      ctx.fillRect(s.x - 1, s.y - s.r - 4, 3, 3);
      continue;
    }
    if (s.weapon === 'rocket') {
      ctx.fillStyle = 'rgba(90, 80, 120, 0.35)';
      streak(ctx, s.x - ux * 8, s.y - uy * 8, ux, uy, 46, 6);
      ctx.fillStyle = Math.floor(clock * 30) % 2 ? '#ff5a1a' : '#ff8a1f';
      streak(ctx, s.x - ux * 7, s.y - uy * 7, ux, uy, 24, 5);
      ctx.fillStyle = '#ffe95c';
      streak(ctx, s.x - ux * 7, s.y - uy * 7, ux, uy, 13, 3);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(uy, ux));
      ctx.fillStyle = INK;
      ctx.fillRect(-10, -4, 19, 8);
      ctx.fillRect(-11, -7, 7, 14);
      ctx.fillStyle = '#e23a2a';
      ctx.fillRect(-10, -6, 5, 12);
      ctx.fillRect(4, -3, 4, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-8, -3, 12, 5);
      ctx.restore();
      continue;
    }
    ctx.fillStyle = s.weapon === 'spread' ? 'rgba(226, 30, 130, 0.65)' : 'rgba(30, 70, 220, 0.6)';
    streak(ctx, s.x, s.y, ux, uy, 24, 3.4);
    sparkle(ctx, s.x, s.y, 4, '#ffffff', s.weapon === 'spread' ? '#fff1a8' : '#bfefff');
  }
  const throb = 0.7 + 0.25 * Math.sin(clock * 18);
  for (const f of run.flak) {
    const speed = Math.hypot(f.vx, f.vy) || 1;
    drawLight(ctx, '#ff1a2e', f.x, f.y, f.r + 12, f.r + 12, throb);
    ctx.fillStyle = 'rgba(230, 30, 40, 0.65)';
    streak(ctx, f.x, f.y, f.vx / speed, f.vy / speed, 20, f.r);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r + 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd21f';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(f.x - f.r * 0.25, f.y - f.r * 0.25, f.r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** An item's bitmap at a scale, cached per scale. */
function itemSprite(item: ItemId, scale: number) {
  return sprite(`item-${item}-${scale}`, { ...ITEM_SPRITES[item], scale });
}

/** Prizes stand on a gold podium, gear on a blue one, each under its own lamp with a twinkle on it. */
export function drawItems(ctx: CanvasRenderingContext2D, items: readonly Item[], clock: number, setClock = clock): void {
  for (const it of items) {
    // About to be taken back: blink.
    if (it.ttl < 3 && Math.floor(clock * 6) % 2 === 0) continue;
    const prize = ITEMS[it.item].worth > 0;
    const bob = Math.sin(setClock * 4 + it.id) * 2;
    drawLight(ctx, prize ? '#fff27a' : '#8ff4ff', it.x, it.y + 5, 34, 28, 0.8 + 0.2 * Math.sin(setClock * 5 + it.id));
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(it.x, it.y + 12, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = prize ? '#e08a00' : '#1668d8';
    ctx.beginPath();
    ctx.ellipse(it.x, it.y + 11, 16.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = prize ? '#ffe66a' : '#a8f0ff';
    ctx.beginPath();
    ctx.ellipse(it.x, it.y + 9.5, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    drawSprite(ctx, itemSprite(it.item, 2), it.x, it.y + bob - 3);
    ctx.fillStyle = '#ffffff';
    const tw = (setClock * 0.9 + it.id * 0.37) % 1;
    drawTwinkle(ctx, it.x + (it.id % 2 ? 11 : -11), it.y - 11, 8 * Math.sin(Math.min(1, tw * 2.5) * Math.PI));
  }
}

/** The boss's health across the top wall as the arcade's red LED bar, with his name in blue. */
export function drawBossBar(ctx: CanvasRenderingContext2D, run: RunState): void {
  const boss = run.boss;
  if (!boss) return;
  const w = 300;
  const x = CANVAS_W / 2 - w / 2;
  const y = 3;
  ctx.fillStyle = '#e8ecf6';
  ctx.fillRect(x - 5, y - 2, w + 10, 26);
  ctx.fillStyle = '#7f8ab0';
  ctx.fillRect(x - 5, y + 22, w + 10, 2);
  ctx.fillStyle = '#0c0a1e';
  ctx.fillRect(x - 3, y, w + 6, 22);
  const frac = Math.max(0, boss.hp / boss.maxHp);
  const segments = 24;
  const lit = Math.ceil(frac * segments);
  const segW = (w - 2) / segments;
  const hot = frac > 0.5 ? '#ff2f4a' : '#ff8a1f';
  for (let i = 0; i < segments; i++) {
    ctx.fillStyle = i < lit ? hot : '#3a1428';
    ctx.fillRect(x + 1 + i * segW, y + 13, segW - 1.5, 7);
    if (i >= lit) continue;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(x + 1 + i * segW, y + 13, segW - 1.5, 2);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(BOSS_NAME[boss.kind as keyof typeof BOSS_NAME], CANVAS_W / 2, y + 7);
}

/** The touch sticks, where the thumbs are. */
export function drawSticks(ctx: CanvasRenderingContext2D, move: Stick | null, fire: Stick | null): void {
  for (const [stick, colour] of [
    [move, '#ffffff'],
    [fire, '#ffd34a']
  ] as const) {
    if (!stick) continue;
    ctx.strokeStyle = `${colour}66`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stick.anchor.x, stick.anchor.y, STICK_RANGE, 0, Math.PI * 2);
    ctx.stroke();
    const dx = stick.at.x - stick.anchor.x;
    const dy = stick.at.y - stick.anchor.y;
    const m = Math.hypot(dx, dy);
    const k = m > STICK_RANGE ? STICK_RANGE / m : 1;
    ctx.fillStyle = `${colour}99`;
    ctx.beginPath();
    ctx.arc(stick.anchor.x + dx * k, stick.anchor.y + dy * k, 18, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Text in a colour over an ink edge, legible on any floor. */
function inked(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, colour: string, edge: number): void {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = edge;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

/** Seconds a banner takes to spring open. */
const BANNER_IN = 0.18;

/** A banner across the middle: the host's lines and the studio titles, on a sign that springs open. */
export function drawBanner(ctx: CanvasRenderingContext2D, text: string, life: number, colour: string, y = CANVAS_H / 2 - 74, age = 1): void {
  if (life <= 0 || !text) return;
  const alpha = Math.min(1, life / 0.4);
  const k = Math.min(1, age / BANNER_IN);
  const open = k * (1.7 - 0.7 * k);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(CANVAS_W / 2, y);
  ctx.scale(open, open);
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width / 2 + 22;
  const plate = (grow: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(-w - 14 - grow, 0);
    ctx.lineTo(-w - grow * 0.5, -23 - grow);
    ctx.lineTo(w + grow * 0.5, -23 - grow);
    ctx.lineTo(w + 14 + grow, 0);
    ctx.lineTo(w + grow * 0.5, 23 + grow);
    ctx.lineTo(-w - grow * 0.5, 23 + grow);
    ctx.closePath();
    ctx.fill();
  };
  plate(6, INK);
  plate(4, colour);
  plate(0, '#2c1a6a');
  ctx.fillStyle = '#ffffff';
  for (let x = -w + 6; x < w - 2; x += 14) {
    ctx.fillRect(x, -20, 3, 3);
    ctx.fillRect(x, 17, 3, 3);
  }
  inked(ctx, text, 0, 1, '#ffffff', 5);
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** How wide the ink round a floater's letters is, for its type size. */
const floaterEdge = (size: number): number => (size > 14 ? 5 : 3.5);

/** The room a floater's words take on the canvas, ink included. */
export function floaterBox(text: string, size: number): { w: number; h: number } {
  const edge = floaterEdge(size);
  return { w: text.length * size * 0.61 + edge, h: size * 0.75 + edge };
}

/** The cash floaters with an ink edge under the engine's own fill. */
export function drawFloaters(ctx: CanvasRenderingContext2D, fx: Effects): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  for (const f of fx.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.4));
    ctx.font = `bold ${f.size}px monospace`;
    ctx.lineWidth = floaterEdge(f.size);
    ctx.strokeText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  fx.drawFloaters(ctx);
}

/** A row of a room's first three prizes as small icons, or the skull for a boss room, centred on (x, y). */
function drawRoomIcons(ctx: CanvasRenderingContext2D, room: RoomDef, x: number, y: number): void {
  if (room.boss) {
    drawSprite(ctx, sprite('skull-1', { ...SKULL, scale: 1 }), x, y);
    return;
  }
  const items = room.script.items.slice(0, 3).map(i => i.item);
  const step = 12;
  items.forEach((item, i) => drawSprite(ctx, itemSprite(item, 1), x + (i - (items.length - 1) / 2) * step, y));
}

/**
 * Over each open door, what the room beyond holds, so the choice is made
 * at the door with the map's information rather than blind.
 */
export function drawDoorContents(ctx: CanvasRenderingContext2D, run: RunState): void {
  if (run.openDoors.length === 0) return;
  const circuit = CIRCUITS[run.circuit];
  const room = circuit.rooms[run.roomKey];
  for (const side of run.openDoors) {
    const next = neighbour(circuit, room, side);
    if (!next) continue;
    const r = doorRect(side);
    const inward = inwardOf(side);
    const x = r.x + r.w / 2 + inward.x * 112;
    const y = r.y + r.h / 2 + inward.y * 92;
    const n = next.boss ? 1 : Math.min(3, next.script.items.length);
    if (n === 0) continue;
    ctx.fillStyle = INK;
    ctx.fillRect(x - 6 * n - 8, y - 12, 12 * n + 16, 24);
    ctx.fillStyle = '#ffd21f';
    ctx.fillRect(x - 6 * n - 6, y - 10, 12 * n + 12, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 6 * n - 4, y - 8, 12 * n + 8, 16);
    drawRoomIcons(ctx, next, x, y);
  }
}

export interface MapStrings {
  studio: string;
  dome: string;
}

/**
 * The map between rooms: the studio's grid, cleared rooms dimmed, the boss
 * room marked, and the contestant's token sliding from the room just left to
 * the next, eased over `MAP_SECONDS`.
 */
export function drawMap(ctx: CanvasRenderingContext2D, run: RunState, strings: MapStrings, theme: StudioTheme, chasing = true): void {
  const circuit = CIRCUITS[run.circuit];
  const rooms = Object.values(circuit.rooms);
  const cw = 64;
  const ch = 54;
  const ox = CANVAS_W / 2 - (circuit.cols * cw) / 2;
  const oy = CANVAS_H / 2 - (circuit.rows * ch) / 2 + 14;
  const centreOf = (r: RoomDef): Pt => ({ x: ox + r.col * cw + cw / 2, y: oy + r.row * ch + ch / 2 });
  // The show's running board: a panel in the studio's colours hung over the set.
  const px = ox - 34;
  const pw = circuit.cols * cw + 68;
  const py = oy - 76;
  const ph = circuit.rows * ch + 104;
  ctx.fillStyle = 'rgba(26, 16, 56, 0.45)';
  ctx.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
  ctx.fillStyle = INK;
  ctx.fillRect(px - 9, py - 9, pw + 18, ph + 18);
  ctx.fillStyle = theme.wall;
  ctx.fillRect(px - 7, py - 7, pw + 14, ph + 14);
  ctx.fillStyle = theme.wallLight;
  ctx.fillRect(px - 7, py - 7, pw + 14, 2);
  ctx.fillStyle = '#2c1a6a';
  ctx.fillRect(px + 3, py + 3, pw - 6, ph - 6);
  ctx.fillStyle = '#3a2688';
  for (let x = px + 3; x < px + pw - 10; x += 24) ctx.fillRect(x, py + 3, 12, ph - 6);
  const step = chasing ? Math.floor(run.phaseT * 8) : 0;
  const bulb = (x: number, y: number, i: number) => {
    ctx.fillStyle = theme.bulbs[(i + step) % 3 === 0 ? 0 : 1];
    ctx.fillRect(x - 2, y - 2, 4, 4);
  };
  const nx = Math.floor(pw / 14);
  const ny = Math.floor(ph / 14);
  for (let i = 0; i <= nx; i++) {
    bulb(px + (i * pw) / nx, py - 2, i);
    bulb(px + (i * pw) / nx, py + ph + 2, i);
  }
  for (let i = 1; i < ny; i++) {
    bulb(px - 2, py + (i * ph) / ny, i);
    bulb(px + pw + 2, py + (i * ph) / ny, i);
  }
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const last = run.circuit === CIRCUITS.length - 1;
  const title =
    run.mapTarget === 'next-studio'
      ? last
        ? strings.dome
        : strings.studio.replace('{n}', String(circuit.studio + 1))
      : strings.studio.replace('{n}', String(circuit.studio));
  inked(ctx, title, CANVAS_W / 2, oy - 40, theme.trim, 6);
  // Corridors between neighbours an exit joins.
  ctx.strokeStyle = '#8f7fe0';
  ctx.lineWidth = 8;
  for (const r of rooms) {
    for (const side of r.exits) {
      const inward = inwardOf(side);
      const a = centreOf(r);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x - inward.x * cw, a.y - inward.y * ch);
      ctx.stroke();
    }
  }
  for (const r of rooms) {
    const c = centreOf(r);
    const visited = run.visited.includes(`${run.circuit}:${r.key}`);
    const current = r.key === run.roomKey;
    // Lit panels: the current one in the studio's colour, a cleared one switched off.
    ctx.fillStyle = INK;
    ctx.fillRect(c.x - 27, c.y - 20, 54, 42);
    ctx.fillStyle = current ? theme.trim : visited ? '#6a5cb0' : r.boss ? '#ff3b4e' : '#f4efff';
    ctx.fillRect(c.x - 24, c.y - 18, 48, 36);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fillRect(c.x - 24, c.y - 18, 48, 8);
    ctx.strokeStyle = current ? '#ffffff' : '#c9c0ff';
    ctx.lineWidth = current ? 2 : 1;
    ctx.strokeRect(c.x - 23.5, c.y - 17.5, 47, 35);
    if (r.boss) {
      drawSprite(ctx, sprite('skull-2', SKULL), c.x, c.y);
    } else if (visited && !current) {
      ctx.strokeStyle = '#7dffb0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c.x - 8, c.y);
      ctx.lineTo(c.x - 2, c.y + 6);
      ctx.lineTo(c.x + 9, c.y - 7);
      ctx.stroke();
    } else if (!visited) {
      // What the room holds, so the long way round can be seen to be the
      // rich one: the choice the map exists to offer (`rooms.ts`).
      drawRoomIcons(ctx, r, c.x, c.y);
    }
  }
  // The token slides from the room just left toward where the exit leads.
  const from = circuit.rooms[run.roomKey];
  const a = centreOf(from);
  const inward = run.exitSide ? inwardOf(run.exitSide) : { x: 0, y: 0 };
  const b = { x: a.x - inward.x * cw, y: a.y - inward.y * ch };
  const t = chasing ? Math.min(1, run.phaseT / MAP_SECONDS) : 1;
  const ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  const tx = a.x + (b.x - a.x) * ease;
  const ty = a.y + (b.y - a.y) * ease;
  drawLight(ctx, '#fff27a', tx, ty, 30, 30, 0.9);
  drawSprite(ctx, sprite('player-front-0', PLAYER.front[0]), tx, ty - 4);
}

/** The prize room's clock and title. */
export function drawDomeHud(ctx: CanvasRenderingContext2D, run: RunState, strings: MapStrings): void {
  const left = Math.max(0, DOME_SECONDS - run.phaseT);
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = `${strings.dome}  ${left.toFixed(1)}`;
  const w = ctx.measureText(text).width / 2 + 16;
  ctx.fillStyle = INK;
  ctx.fillRect(CANVAS_W / 2 - w - 3, ARENA.y + 5, w * 2 + 6, 34);
  ctx.fillStyle = '#ffd21f';
  ctx.fillRect(CANVAS_W / 2 - w - 1, ARENA.y + 7, w * 2 + 2, 30);
  ctx.fillStyle = '#c81e3c';
  ctx.fillRect(CANVAS_W / 2 - w + 1, ARENA.y + 9, w * 2 - 2, 26);
  // The last three seconds count down in white on yellow's beat.
  inked(ctx, text, CANVAS_W / 2, ARENA.y + 23, left < 3 && Math.floor(left * 4) % 2 ? '#ffe95c' : '#ffffff', 4);
}

/** The expanding ring of a respawn's shockwave. */
export function drawShock(ctx: CanvasRenderingContext2D, shock: { x: number; y: number; t: number; radius: number } | null): void {
  if (!shock || shock.t >= 0.5) return;
  const k = shock.t / 0.5;
  drawLight(ctx, '#ffffff', shock.x, shock.y, shock.radius * k, shock.radius * k, 0.8 * (1 - k), 'hard');
  ctx.strokeStyle = `rgba(47, 111, 255, ${1 - k})`;
  ctx.lineWidth = 6 * (1 - k) + 1;
  ctx.beginPath();
  ctx.arc(shock.x, shock.y, shock.radius * k, 0, Math.PI * 2);
  ctx.stroke();
}

/** A pause card over the floor. */
export function drawPaused(ctx: CanvasRenderingContext2D, text: string): void {
  ctx.fillStyle = 'rgba(26, 16, 56, 0.5)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawBanner(ctx, text, 1, '#ffd21f', CANVAS_H / 2);
}

export { dirIndex, DOOR_W };
export type { Effects };
