/**
 * PRIME TIME's picture, the part that plays: every figure on the floor is a
 * bitmap from `sprites.ts`, drawn over the set of `scene.ts` into the
 * cabinet's framebuffer, where one pixel is one pixel of every sprite. So
 * nothing here may be smoothed: no canvas arcs or strokes, no rotation, no
 * `fillText`, no fading by alpha. Things turn by `turned()`, glow by hard
 * rings, and leave by flickering, as they did in 1990.
 *
 * The functions below each read the run and nothing else, so `game.ts` only
 * decides the order. The gore the clubbers leave is painted into the room's
 * floor (`createFloor`), which the game lays clean at every door.
 *
 * The floors are light, so whatever is pale or yellow (the rounds, the cash
 * floaters, the banners) stands on a dark edge in `INK`. The HUD stays in
 * the page's DOM (the cabinet convention), styled there as the arcade's blue
 * LED counters.
 */
import type { Effects } from '../engine';
import { hash01 } from '../engine';
import { ARENA, CANVAS_H, CANVAS_W, DOOR_W, SIDES, dirIndex, doorRect, inwardOf, type Pt, type Side } from './arena';
import { SCARFACE_PHASE, bossStage } from './bosses';
import { ORB_CHARGE, type Enemy } from './enemies';
import { CAP, drawWord, textWidth, type LetterStyle } from './font';
import {
  COBRA_HEAD,
  COBRA_SEGMENT,
  ITEM_ICONS,
  ITEM_SPRITES,
  MINE,
  MUTOID,
  MUTOID_HURT,
  MUZZLE,
  ORB_FRAMES,
  PLAYER,
  PLAYER_DOWN,
  SCARFACE,
  SHRAPNEL,
  SKULL,
  SKULL_ICON,
  SNAKE_HEAD,
  SNAKE_SEGMENT,
  STRIDE,
  TANK,
  drawSprite,
  facing,
  flashDef,
  gruntSprite,
  orbSprite,
  sprite,
  turned,
  type SpriteDef
} from './sprites';
import { DEATH_SECONDS, MAP_SECONDS, RESPAWN_INVULN, type RunState } from './run';
import { ITEMS, type Item, type ItemId } from './items';
import { CIRCUITS, DOME_SECONDS, neighbour, type RoomDef } from './rooms';
import type { Stick } from './input';
import { STICK_RANGE } from './input';
import { pixelDisc, pixelLine, pixelRing } from './pixels';
import { INK, drawTwinkle, type StudioSet, type StudioTheme } from './scene';

type Ctx = CanvasRenderingContext2D;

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

const patterns = new Map<string, CanvasPattern | null>();

/** Every other pixel of a colour: the arcade's shadow, and its only transparency. */
function checker(ctx: Ctx, colour: string): CanvasPattern | string {
  let p = patterns.get(colour);
  if (p === undefined) {
    const c = document.createElement('canvas');
    c.width = c.height = 2;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = colour;
      g.fillRect(0, 0, 1, 1);
      g.fillRect(1, 1, 1, 1);
    }
    p = g ? ctx.createPattern(c, 'repeat') : null;
    patterns.set(colour, p);
  }
  return p ?? colour;
}

const SHADE = '#0c0420';

/** The shadow under a body, thrown down and to the right. */
function shadow(ctx: Ctx, x: number, feet: number, r: number): void {
  ctx.fillStyle = checker(ctx, SHADE);
  pixelDisc(ctx, x + 3, feet, r * 1.25, Math.max(3, r * 0.5));
}

// --- The floor --------------------------------------------------------------------

export interface Floor {
  /** Lays a studio, or the same one clean: at every door. */
  lay(set: StudioSet | null): void;
  /** A clubber's blood where he fell: red pixels thrown round the spot, seeded so the frame is deterministic. */
  splat(x: number, y: number, seed: number): void;
  draw(ctx: Ctx): void;
  /** The same floor, gore and all, with the light up. */
  readonly lit: HTMLCanvasElement | null;
  readonly glow: readonly HTMLCanvasElement[];
}

/** Splats before a room's gore starts to thin, and how many more it takes to thin all the way. */
const GORE_FULL = 20;
const GORE_FADE = 50;

/**
 * The floor of the room being played: the baked studio with the gore painted
 * into it, as Smash TV's stayed. The set's lit and glowing copies take the
 * same paint, or a lamp passing over a splat would wash it away. Later splats
 * are smaller, so a floor late in a fight still shows the living apart from
 * the dead.
 */
export function createFloor(): Floor {
  const sheet = (alpha: boolean) => {
    const c = document.createElement('canvas');
    c.width = CANVAS_W;
    c.height = CANVAS_H;
    return { c, g: c.getContext('2d', { alpha }) };
  };
  const base = sheet(false);
  const lit = sheet(false);
  let glow: ReturnType<typeof sheet>[] = [];
  let laid: StudioSet | null = null;
  let count = 0;
  const paint = (g: Ctx | null, x: number, y: number, seed: number, wear: number) => {
    if (!g) return;
    const drops = 26 - Math.round(wear * 16);
    for (let i = 0; i < drops; i++) {
      const a = hash01(seed + i, 21) * Math.PI * 2;
      const d = hash01(seed + i, 22) ** 1.6 * 24;
      const sx = Math.round(x + Math.cos(a) * d);
      const sy = Math.round(y + Math.sin(a) * d * 0.62);
      if (sx < ARENA.x + 5 || sy < ARENA.y + 17 || sx >= ARENA.x + ARENA.w - 7 || sy >= ARENA.y + ARENA.h - 4) continue;
      const size = hash01(seed + i, 23);
      g.fillStyle = hash01(seed + i, 24) < 0.55 ? '#c8142c' : '#8a0c24';
      g.fillRect(sx, sy, size < 0.25 ? 3 : size < 0.6 ? 2 : 1, size < 0.25 ? 2 : 1);
    }
    if (wear > 0.9) return;
    // The pool itself is a few that ran together, so no two are one shape.
    const w = 6 - Math.round(wear * 3);
    const lobes = [0, 1, 2, 3].map(i => {
      const a = hash01(seed + i, 25) * Math.PI * 2;
      const r = i ? w * (0.45 + hash01(seed + i, 26) * 0.4) : w;
      return { x: x + Math.cos(a) * (i ? w : 0), y: y + Math.sin(a) * (i ? w * 0.6 : 0), r };
    });
    g.fillStyle = '#8a0c24';
    for (const l of lobes) pixelDisc(g, l.x, l.y + 1, l.r, l.r * 0.6);
    g.fillStyle = '#c8142c';
    for (const l of lobes) pixelDisc(g, l.x, l.y, l.r - 1, l.r * 0.45);
    g.fillStyle = '#f0485a';
    g.fillRect(Math.round(x) - 3, Math.round(y) - 2, 3, 1);
  };
  return {
    lay(set) {
      laid = set;
      count = 0;
      if (!set) return;
      base.g?.drawImage(set.base, 0, 0);
      lit.g?.drawImage(set.lit, 0, 0);
      while (glow.length < set.glow.length) glow.push(sheet(true));
      glow = glow.slice(0, set.glow.length);
      set.glow.forEach((src, i) => {
        const g = glow[i].g;
        if (!g) return;
        g.globalCompositeOperation = 'copy';
        g.drawImage(src, 0, 0);
        // From here on paint only lands where there is a light to land on.
        g.globalCompositeOperation = 'source-atop';
      });
    },
    splat(x, y, seed) {
      const wear = Math.min(1, Math.max(0, ++count - GORE_FULL) / GORE_FADE);
      for (const s of [base, lit, ...glow]) paint(s.g, x, y, seed, wear);
    },
    draw(ctx) {
      if (laid) ctx.drawImage(base.c, 0, 0);
    },
    get lit() {
      return laid ? lit.c : null;
    },
    get glow() {
      return laid ? glow.map(s => s.c) : [];
    }
  };
}

// --- Doors ------------------------------------------------------------------------

const arrows = new Map<string, HTMLCanvasElement | null>();

/** A runway's lamp in the shape of an arrow, baked per colour and heading (east first, clockwise). */
function arrowLamp(face: string, core: string, heading: number): HTMLCanvasElement | null {
  const key = `${face}${core}${heading}`;
  let c = arrows.get(key);
  if (c !== undefined) return c;
  const size = 34;
  c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (g) {
    for (const [from, to, fill] of [[0, 12, INK], [2, 10, face], [4, 7, core]] as const) {
      g.fillStyle = fill;
      const half = fill === INK ? 17 : 15;
      for (let v = -half; v < half; v++)
        for (let k = from; k < to; k++) {
          const u = Math.floor(k - 6 + 7 - Math.abs(v + 0.5) * 0.8);
          const [x, y] = heading === 0 ? [u, v] : heading === 1 ? [v, u] : heading === 2 ? [-1 - u, v] : [v, -1 - u];
          g.fillRect(size / 2 + x, size / 2 + y, 1, 1);
        }
    }
  }
  arrows.set(key, g ? c : null);
  return g ? c : null;
}

/**
 * The arrow lamps down the middle of each runway. They run inward while the
 * crowd is still coming, go out when the last of it is in, and turn round
 * and run out through a door that has opened.
 */
function drawArrows(ctx: Ctx, side: Side, open: boolean, live: boolean, clock: number, theme: StudioTheme): void {
  const inward = inwardOf(side);
  const n = inward.x ? 4 : 2;
  const way = (inward.x > 0 ? 0 : inward.y > 0 ? 1 : inward.x < 0 ? 2 : 3) + (open ? 2 : 0);
  const step = Math.floor(clock * 7) % (n + 1);
  for (let i = 0; i < n; i++) {
    const lit = open ? n - 1 - i === step : live && i === step;
    const [face, core] = open ? (lit ? ['#ffffff', '#ffffff'] : ['#f0a81c', '#ffe95c']) : lit ? ['#ffffff', '#ffffff'] : live ? [theme.arrow[3], theme.arrow[4]] : [theme.arrow[1], theme.arrow[2]];
    const c = arrowLamp(face, core, way % 4);
    const u = (inward.x ? 62 : 58) + i * (inward.x ? 27 : 24) - (inward.y < 0 ? 4 : 0);
    const x = inward.x ? (inward.x > 0 ? u : CANVAS_W - u) : CANVAS_W / 2;
    const y = inward.y ? (inward.y > 0 ? u : CANVAS_H - u) : CANVAS_H / 2;
    if (c) ctx.drawImage(c, x - 17, y - 17);
  }
}

/** A steel shutter's slats across a doorway. */
function shutter(ctx: Ctx, x: number, y: number, w: number, h: number, flat: boolean): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = '#4a5270';
  ctx.fillRect(x, y, w, h);
  const n = flat ? h : w;
  for (let k = 0; k < n; k += 6) {
    for (const [at, thick, colour] of [[0, 1, '#eef1fb'], [1, 2, '#a4aecb'], [3, 2, '#7c86a6']] as const) {
      ctx.fillStyle = colour;
      const t = Math.min(thick, n - k - at);
      if (t <= 0) continue;
      if (flat) ctx.fillRect(x, y + k + at, w, t);
      else ctx.fillRect(x + k + at, y, t, h);
    }
  }
}

/**
 * The doors, over the set's portals. While the room is still sending the
 * crowd through, alarm lamps turn on either side of each; once it is
 * cleared, a steel shutter comes down on every door that leads nowhere, and
 * arrows march out through the ones that lead on.
 */
export function drawDoors(ctx: Ctx, run: RunState, clock: number, theme: StudioTheme, moving = true): void {
  const live = run.phase === 'room' && run.schedule.length > 0;
  const closing = run.phase === 'cleared' ? (moving ? Math.min(1, run.phaseT / 0.35) : 1) : 0;
  for (const side of SIDES) {
    const r = doorRect(side);
    const inward = inwardOf(side);
    const flat = inward.x === 0;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const deep = flat ? (inward.y > 0 ? 46 : 30) : 34;
    // The wall's outer face, which everything here is measured in from.
    const ox = flat ? cx : inward.x > 0 ? 0 : CANVAS_W;
    const oy = flat ? (inward.y > 0 ? 0 : CANVAS_H) : cy;
    const open = run.openDoors.includes(side);
    drawArrows(ctx, side, open, live, clock, theme);
    if (open) continue;
    if (closing > 0) {
      const half = DOOR_W / 2 - 1;
      const down = Math.round((deep - 6) * closing);
      if (flat) shutter(ctx, cx - half, inward.y > 0 ? 6 : CANVAS_H - 6 - down, half * 2, down, true);
      else shutter(ctx, inward.x > 0 ? 6 : CANVAS_W - 6 - down, cy - half, down, half * 2, false);
      if (closing === 1) {
        const px = Math.round(ox + inward.x * 22 + inward.y * 0);
        const py = Math.round(oy + inward.y * (inward.y > 0 ? 31 : 17));
        ctx.fillStyle = INK;
        ctx.fillRect(px - 8, py - 8, 16, 16);
        ctx.fillStyle = '#c02230';
        ctx.fillRect(px - 7, py - 7, 14, 14);
        ctx.fillStyle = '#ff6a60';
        ctx.fillRect(px - 7, py - 7, 14, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px - 5, py - 2, 10, 4);
      }
      continue;
    }
    if (!live) continue;
    const on = Math.floor(clock * 5 + SIDES.indexOf(side)) % 2 === 0;
    for (const end of [-1, 1]) {
      const x = Math.round(flat ? cx + end * 47 : ox + inward.x * 24);
      const y = Math.round(flat ? oy + inward.y * (inward.y > 0 ? 34 : 16) : cy + end * 47);
      const lamp = on === (end > 0);
      ctx.fillStyle = INK;
      pixelDisc(ctx, x, y, 7);
      ctx.fillStyle = lamp ? '#ff2438' : '#7a1224';
      pixelDisc(ctx, x, y, 5.5);
      ctx.fillStyle = lamp ? '#ffd8d0' : '#c03848';
      ctx.fillRect(x - 3, y - 3, lamp ? 4 : 2, lamp ? 4 : 2);
      if (!lamp) continue;
      ctx.fillStyle = '#ff2438';
      pixelRing(ctx, x, y, 9, 1, 1, 6);
    }
  }
}

// --- The contestant ---------------------------------------------------------------

/** From the middle of the body the rules know to the soles of the figure's feet. */
const PLAYER_FEET = 13;
/** How far above the floor the guns are carried, which is where a round is drawn. */
const GUN_LIFT = 6;

/** The muzzle flash, spitting along the aim. */
export function muzzleFlash(ctx: Ctx, x: number, y: number, aim: Pt, clock: number): void {
  const m = Math.hypot(aim.x, aim.y) || 1;
  const ux = aim.x / m;
  const uy = aim.y / m;
  const long = Math.floor(clock * 30) % 2 ? 15 : 11;
  const tongue = (len: number, half: number, colour: string) => {
    ctx.fillStyle = colour;
    for (let v = -half; v <= half; v++) {
      const l = len * (1 - Math.abs(v) / (half + 1));
      pixelLine(ctx, x - uy * v, y + ux * v, x + ux * l - uy * v, y + uy * l + ux * v, 2);
    }
  };
  tongue(long, 4, '#f4641c');
  // Two short spurs either side, as gas leaves the slots.
  for (const s of [-1, 1]) pixelLine(ctx, x, y, x + ux * 5 - uy * 8 * s, y + uy * 5 + ux * 8 * s, 2);
  tongue(long - 4, 2, '#ffd23c');
  tongue(long - 7, 1, '#ffffff');
}

/** The arcade's shield: hard green rings on the floor round him. */
function shieldRings(ctx: Ctx, x: number, y: number, left: number, clock: number): void {
  // It blinks out over its last two seconds.
  if (left < 2 && Math.floor(clock * 10) % 3 === 0) return;
  const pulse = Math.floor(clock * 8) % 3;
  ctx.fillStyle = '#0c4a24';
  pixelRing(ctx, x, y + 1, 27, 3);
  [26, 20, 14].forEach((r, i) => {
    ctx.fillStyle = i === pulse ? '#eaffc8' : ['#8ef01c', '#34b44c', '#1c8a40'][i];
    pixelRing(ctx, x, y, r, i === 0 ? 3 : 1);
  });
}

/** The contestant: his heading is his aim, his legs his walk; he flickers while nothing can touch him. */
export function drawPlayer(ctx: Ctx, run: RunState, clock: number, flashT: number): void {
  if (!run.alive) return;
  const p = run.player;
  const feet = Math.round(p.y) + PLAYER_FEET;
  shadow(ctx, p.x, feet, p.r);
  if (p.shield > 0) shieldRings(ctx, p.x, p.y + 4, p.shield, clock);
  if (p.invuln > 0 && p.invuln < RESPAWN_INVULN && Math.floor(clock * 14) % 2 === 0) return;
  const { heading, flip } = facing(dirIndex(p.aim));
  if (p.boots > 0 && p.moving) {
    for (let i = 0; i < 4; i++) {
      const o = (i - 1.5) * 6;
      const back = 12 + ((clock * 90 + i * 7) % 14);
      const x = p.x - p.facing.x * back - p.facing.y * o;
      const y = p.y + 4 - p.facing.y * back + p.facing.x * o;
      ctx.fillStyle = i % 2 ? '#ffffff' : '#38c8f0';
      pixelLine(ctx, x, y, x - p.facing.x * 10, y - p.facing.y * 10, 2);
    }
  }
  const frame = p.moving ? 1 + (Math.floor(clock * (p.boots > 0 ? 14 : 10)) % STRIDE) : 0;
  const [mx, my] = MUZZLE[heading];
  const flash = () => flashT > 0 && muzzleFlash(ctx, Math.round(p.x) + (flip ? -mx : mx), feet + my, p.aim, clock);
  // Firing up the screen, the flash is on the far side of him.
  if (heading === 'n' || heading === 'ne') flash();
  // The gun kicks back a pixel with the shot.
  const m = flashT > 0 ? Math.hypot(p.aim.x, p.aim.y) || 1 : Infinity;
  drawSprite(ctx, sprite(`player-${heading}-${frame}`, PLAYER[heading][frame]), p.x - p.aim.x / m, feet - p.aim.y / m, flip);
  if (heading !== 'n' && heading !== 'ne') flash();
}

/** The death: a ring bursting out, the contestant down on the floor, flickering out. */
export function drawPlayerDeath(ctx: Ctx, run: RunState, clock: number): void {
  if (run.phase !== 'dying') return;
  const p = run.player;
  const t = run.phaseT / DEATH_SECONDS;
  if (t < 0.42) {
    const r = 10 + t * 190;
    ctx.fillStyle = '#ff2438';
    pixelRing(ctx, p.x, p.y, r, 5, 1, t > 0.2 ? 18 : 0);
    ctx.fillStyle = '#ffffff';
    pixelRing(ctx, p.x, p.y, r - 5, 2, 1, t > 0.2 ? 18 : 0, 0.1);
  }
  if (t > 0.6 && Math.floor(clock * 12) % 2 === 0) return;
  ctx.fillStyle = '#8a0c24';
  pixelDisc(ctx, p.x, p.y + 11, 10 + Math.min(1, t * 2) * 14, 4 + Math.min(1, t * 2) * 5);
  ctx.fillStyle = '#d0182e';
  pixelDisc(ctx, p.x - 1, p.y + 10, 7 + Math.min(1, t * 2) * 13, 3 + Math.min(1, t * 2) * 4);
  // Thrown off his feet before he lands.
  const hop = t < 0.2 ? Math.sin((t / 0.2) * Math.PI) * 14 : 0;
  drawSprite(ctx, sprite('player-down', PLAYER_DOWN), p.x, p.y + 6 - hop, p.facing.x < 0);
}

// --- The crowd --------------------------------------------------------------------

/** A body on its way out: the sprite of what died, tumbling along the blow. */
export interface Corpse {
  kind: Enemy['kind'];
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

export function drawCorpses(ctx: Ctx, corpses: readonly Corpse[]): void {
  for (const c of corpses) {
    // On screen two frames in three towards the end, then one in three.
    const k = c.t / CORPSE_SECONDS;
    if (k > 0.55 && Math.floor(c.t * 40) % 3 < (k > 0.8 ? 2 : 1)) continue;
    const turn = c.spin * c.t * 14;
    // Thrown up, and down again.
    const y = c.y - Math.sin(Math.min(1, k) * Math.PI) * 9;
    shadow(ctx, c.x, c.y + 11, 9);
    const { name, def } = remains(c);
    drawSprite(ctx, turned(name, def, turn), c.x, y);
  }
}

function remains(c: Corpse): { name: string; def: SpriteDef } {
  switch (c.kind) {
    case 'grunt': return { name: `grunt-${c.kit}-se-0`, def: gruntSprite(c.kit, 'se', 0) };
    case 'orb': return { name: c.armed ? 'orb-armed-0' : 'orb-quiet-0', def: orbSprite(c.armed ? 'armed' : 'quiet', 0) };
    case 'mine': return { name: 'mine', def: MINE };
    case 'shrapnel': return { name: 'shrapnel-0', def: SHRAPNEL[0] };
    case 'tank': return { name: 'tank', def: TANK };
    case 'snake': return { name: 'snake-head', def: SNAKE_HEAD };
    case 'mutoid': return { name: 'mutoid-hurt', def: MUTOID_HURT };
    case 'scarface': return { name: 'scarface-hurt', def: SCARFACE.hurt };
    case 'cobra': return { name: 'cobra-head', def: COBRA_HEAD };
  }
}

/** The way each walker is drawn facing, held until it has clearly turned, so a weaving one does not flap. */
const headings = new WeakMap<Enemy, number>();
function headingOf(e: Enemy): number {
  const to = Math.atan2(e.vy, e.vx);
  const had = headings.get(e);
  if (had !== undefined) {
    const off = Math.abs(((to - (had * Math.PI) / 4 + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (off < 0.56 || (e.vx === 0 && e.vy === 0)) return had;
  }
  const dir = ((Math.round(to / (Math.PI / 4)) % 8) + 8) % 8;
  headings.set(e, dir);
  return dir;
}

/** What to blit for an enemy, and where its own point goes. */
interface Look {
  name: string;
  def: SpriteDef;
  x: number;
  y: number;
  flip?: boolean;
  angle?: number;
}

/** How high a body may stand: at the foot of the north wall, unless it is in the doorway. */
const footing = (e: Pt): number => (Math.abs(e.x - CANVAS_W / 2) > DOOR_W / 2 ? Math.max(e.y, ARENA.y + 12) : e.y);

function lookOf(e: Enemy, clock: number, kit: number): Look {
  switch (e.kind) {
    case 'grunt': {
      const { heading, flip } = facing(headingOf(e));
      const frame = Math.floor(clock * (e.speed / 11) + e.jitter * 3) % STRIDE;
      return { name: `grunt-${kit}-${heading}-${frame}`, def: gruntSprite(kit, heading, frame), x: e.x, y: footing(e) + 11, flip };
    }
    case 'orb': {
      const state = e.armed && e.timer <= ORB_CHARGE ? 'charging' : e.armed ? 'armed' : 'quiet';
      const frame = Math.floor(clock * 6 + e.jitter) % ORB_FRAMES;
      return { name: `orb-${state}-${frame}`, def: orbSprite(state, frame), x: e.x, y: e.y - 2 + Math.sin(clock * 4 + e.jitter) * 2 };
    }
    case 'mine':
      return { name: 'mine', def: MINE, x: e.x, y: e.y };
    case 'shrapnel': {
      const frame = Math.floor(clock * 6 + e.jitter) % 2;
      return { name: `shrapnel-${frame}`, def: SHRAPNEL[frame], x: e.x, y: e.y - 4, flip: e.vx < 0 };
    }
    case 'tank':
      return { name: 'tank', def: TANK, x: e.x, y: e.y, flip: e.vx < 0 };
    case 'snake':
      return { name: 'snake-head', def: SNAKE_HEAD, x: e.x, y: e.y, angle: Math.atan2(e.vy, e.vx) };
    case 'mutoid':
      return bossStage(e) ? { name: 'mutoid-hurt', def: MUTOID_HURT, x: e.x, y: e.y - 8 } : { name: 'mutoid', def: MUTOID, x: e.x, y: e.y - 8 };
    case 'scarface': {
      const face = scarfaceFrame(e);
      const shiver = e.phase === SCARFACE_PHASE.windup ? Math.sin(clock * 60) * 4 : 0;
      return { name: `scarface-${face}`, def: SCARFACE[face], x: e.x + shiver, y: e.y + Math.sin(clock * 3 + e.jitter) * 3 };
    }
    case 'cobra':
      return { name: 'cobra-head', def: COBRA_HEAD, x: e.x, y: e.y, angle: Math.atan2(e.vy, e.vx) };
  }
}

const blit = (ctx: Ctx, l: Look): void => drawSprite(ctx, l.angle === undefined ? sprite(l.name, l.def) : turned(l.name, l.def, l.angle), l.x, l.y, l.flip);

/** A boss is hit many times a second, so his flash is only his own colours lit up, and not on every hit. */
function bossFlash(def: SpriteDef): SpriteDef {
  const up = (c: string) => `#${[1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.55 + 115).toString(16).padStart(2, '0')).join('')}`;
  return { ...def, palette: Object.fromEntries(Object.entries(def.palette).map(([k, c]) => [k, up(c)])) };
}

function drawMineLamps(ctx: Ctx, e: Enemy, clock: number): void {
  // Faster once it has been hit.
  if (Math.floor(clock * (e.hp < e.maxHp ? 10 : 3) + e.jitter) % 2) return;
  ctx.fillStyle = '#ff2438';
  pixelRing(ctx, e.x, e.y, 17, 2, 1, 8, Math.PI / 16);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4 + Math.PI / 8;
    const x = Math.round(e.x + Math.cos(a) * 6.3);
    const y = Math.round(e.y + Math.sin(a) * 6.3);
    ctx.fillStyle = '#ff2438';
    ctx.fillRect(x - 1, y - 1, 2, 2);
    ctx.fillStyle = '#ffd8d0';
    ctx.fillRect(x - 1, y - 1, 1, 1);
  }
}

/** The tank's gun, turned to the contestant. */
function drawTurret(ctx: Ctx, e: Enemy, player: Pt): void {
  const a = Math.atan2(player.y - e.y, player.x - e.x);
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const x = Math.round(e.x);
  const y = Math.round(e.y) - 1;
  const bar = (from: number, to: number, thick: number, colour: string, up = 0) => {
    ctx.fillStyle = colour;
    pixelLine(ctx, x + dx * from, y + dy * from - up, x + dx * to, y + dy * to - up, thick);
  };
  bar(6, 25, 7, INK);
  bar(7, 22, 5, '#8a8a94');
  bar(7, 22, 2, '#e8e8f0', 1);
  bar(22, 25, 7, INK);
  bar(23, 24, 3, '#ff8a3a');
}

export function drawEnemies(ctx: Ctx, run: RunState, clock: number, flashes: ReadonlySet<number>): void {
  // Mines first, so the crowd walks over them; bosses last, over everything.
  const order = (e: Enemy) => (e.kind === 'mine' ? 0 : e.boss ? 2 : 1);
  const sorted = [...run.enemies].sort((a, b) => order(a) - order(b) || a.y - b.y);
  for (const e of sorted) shadow(ctx, e.x, footing(e) + (e.kind === 'mutoid' ? 58 : e.kind === 'scarface' ? 52 : e.kind === 'orb' ? 15 : e.kind === 'mine' ? 7 : 11), e.kind === 'mutoid' ? 44 : e.r);
  for (const e of sorted) {
    const look = lookOf(e, clock, run.circuit);
    if (e.kind === 'snake' || e.kind === 'cobra') {
      const small = e.kind === 'snake';
      const tail = e.tail ?? [];
      for (const s of tail) shadow(ctx, s.x, s.y + (small ? 7 : 18), small ? 7 : 15);
      for (let i = tail.length - 1; i >= 0; i--) {
        const s = tail[i];
        const next = i === 0 ? e : tail[i - 1];
        if (small) drawSprite(ctx, turned('snake-seg', SNAKE_SEGMENT, Math.atan2(next.y - s.y, next.x - s.x)), s.x, s.y);
        else drawSprite(ctx, sprite('cobra-seg', COBRA_SEGMENT), s.x, s.y);
      }
    }
    if (e.kind === 'orb' && e.armed && e.timer <= ORB_CHARGE) {
      // About to shoot: rings close on it, the telegraph.
      const r = e.r + 8 + (e.timer / ORB_CHARGE) * 14;
      ctx.fillStyle = '#ff2438';
      pixelRing(ctx, look.x, look.y, r, 3);
      ctx.fillStyle = '#ffffff';
      pixelRing(ctx, look.x, look.y, r - 3, 1);
    }
    if (e.kind === 'scarface' && e.phase === SCARFACE_PHASE.charge) {
      // Speed lines behind the charge.
      const m = Math.hypot(e.vx, e.vy) || 1;
      const ux = e.vx / m;
      const uy = e.vy / m;
      for (let i = -2; i <= 2; i++) {
        const back = 48 + ((clock * 260 + i * 17) % 20);
        ctx.fillStyle = i % 2 ? '#ffffff' : INK;
        pixelLine(ctx, e.x - ux * back - uy * i * 15, e.y - uy * back + ux * i * 15, e.x - ux * (back + 24) - uy * i * 15, e.y - uy * (back + 24) + ux * i * 15, 3);
      }
    }
    blit(ctx, look);
    if (e.kind === 'mine') drawMineLamps(ctx, e, clock);
    else if (e.kind === 'shrapnel' && Math.floor(clock * 8) % 2 === 0) {
      ctx.fillStyle = '#fff8c0';
      ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 5, 2, 5);
    } else if (e.kind === 'tank') {
      // Tread plates rolling along each track.
      const roll = Math.floor(clock * 14 + e.jitter) % 3;
      ctx.fillStyle = '#7a7a90';
      for (let x = -16 + roll * 2; x < 16; x += 6) {
        ctx.fillRect(Math.round(e.x) + x, Math.round(e.y) - 12, 2, 1);
        ctx.fillRect(Math.round(e.x) + x, Math.round(e.y) + 7, 2, 1);
      }
      drawTurret(ctx, e, run.player);
    } else if (e.kind === 'mutoid') {
      const roll = Math.floor((clock * 10) % 7);
      ctx.fillStyle = INK;
      for (let x = -42 + roll; x < 42; x += 7) ctx.fillRect(Math.round(e.x) + x, Math.round(e.y) + 46, 2, 12);
      if (e.t > 1.4 && bossStage(e)) {
        // Sparks off the torn torso.
        for (let i = 0; i < 3; i++) {
          const beat = Math.floor(clock * 9) + i * 7;
          ctx.fillStyle = i % 2 ? '#ffffff' : '#ffd23c';
          drawTwinkle(ctx, e.x - 26 + hash01(beat, 31) * 52, e.y - 30 + hash01(beat, 32) * 46, 2 + hash01(beat, 33) * 5);
        }
      }
    }
    if (flashes.has(e.id) && (!e.boss || Math.floor(clock * 15) % 6 === 0)) {
      const white = e.boss ? { ...look, name: `${look.name}-hit`, def: bossFlash } : { ...look, name: `${look.name}-hit`, def: flashDef };
      blit(ctx, { ...white, def: whiteDef(white.name, look.def, white.def) });
    }
  }
}

const whites = new Map<string, SpriteDef>();
function whiteDef(name: string, def: SpriteDef, make: (def: SpriteDef) => SpriteDef): SpriteDef {
  let d = whites.get(name);
  if (!d) whites.set(name, (d = make(def)));
  return d;
}

// --- Rounds -----------------------------------------------------------------------

/** The rules let a round fly on a moment past the wall; over the audience it is not drawn. */
function behindWall(s: Pt): boolean {
  const over = Math.max(ARENA.x - s.x, s.x - ARENA.x - ARENA.w, ARENA.y - s.y, s.y - ARENA.y - ARENA.h);
  if (over <= 0) return false;
  const across = s.x < ARENA.x || s.x > ARENA.x + ARENA.w ? Math.abs(s.y - CANVAS_H / 2) : Math.abs(s.x - CANVAS_W / 2);
  return across > DOOR_W / 2;
}

/**
 * The contestant's rounds are white-hot heads on a blue tracer, a spread
 * shot's on a pink one, a grenade a dark ball on a lob, a rocket a finned
 * dart on a flame. Hostile shots are the arcade's own: a yellow ball in hard
 * red and ink rings, the one thing on the floor drawn hot.
 */
export function drawShots(ctx: Ctx, run: RunState, clock: number): void {
  for (const s of run.shots) {
    if (behindWall(s)) continue;
    const speed = Math.hypot(s.vx, s.vy) || 1;
    const ux = s.vx / speed;
    const uy = s.vy / speed;
    const x = Math.round(s.x);
    const y = Math.round(s.y) - GUN_LIFT;
    const trail = (from: number, to: number, thick: number, colour: string) => {
      ctx.fillStyle = colour;
      pixelLine(ctx, x - ux * from, y - uy * from, x - ux * to, y - uy * to, thick);
    };
    if (s.weapon === 'grenade') {
      shadow(ctx, x - 3, s.y + 10, 6);
      ctx.fillStyle = INK;
      pixelDisc(ctx, x, y, 7);
      ctx.fillStyle = '#4c5c1c';
      pixelDisc(ctx, x, y, 5.5);
      ctx.fillStyle = '#9ab03c';
      pixelDisc(ctx, x - 1, y - 1, 3.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 3, y - 3, 2, 1);
      ctx.fillStyle = Math.floor(clock * 20) % 2 ? '#ff3b4e' : '#ffe95c';
      drawTwinkle(ctx, x + 2, y - 7, 3);
    } else if (s.weapon === 'rocket') {
      for (let i = 1; i < 6; i++) {
        const wob = Math.sin(clock * 40 + i * 2) * 2;
        ctx.fillStyle = checker(ctx, i % 2 ? '#d8d4e8' : '#8a84a4');
        pixelDisc(ctx, x - ux * (18 + i * 7) - uy * wob, y - uy * (18 + i * 7) + ux * wob, 3 + i * 0.7);
      }
      trail(8, Math.floor(clock * 30) % 2 ? 24 : 18, 6, '#f4641c');
      trail(8, 15, 3, '#ffe95c');
      trail(-10, 10, 7, INK);
      for (const w of [-1, 1]) {
        ctx.fillStyle = INK;
        pixelLine(ctx, x - ux * 5, y - uy * 5, x - ux * 11 - uy * 6 * w, y - uy * 11 + ux * 6 * w, 4);
        ctx.fillStyle = '#d83030';
        pixelLine(ctx, x - ux * 5, y - uy * 5, x - ux * 10 - uy * 5 * w, y - uy * 10 + ux * 5 * w, 2);
      }
      trail(-4, 8, 5, '#c4cbe0');
      trail(-4, 8, 2, '#ffffff');
      trail(-9, -5, 5, '#d83030');
    } else {
      const spread = s.weapon === 'spread';
      trail(-3, 13, 5, INK);
      trail(0, 13, 3, spread ? '#e0287c' : '#2458e0');
      trail(0, 8, 3, spread ? '#ff8ab8' : '#5cc0ff');
      trail(-3, 2, 3, '#ffffff');
    }
  }
  const beat = Math.floor(clock * 12) % 2;
  for (const f of run.flak) {
    if (behindWall(f)) continue;
    const x = Math.round(f.x);
    const y = Math.round(f.y);
    ctx.fillStyle = INK;
    pixelDisc(ctx, x, y, f.r + 5);
    ctx.fillStyle = '#e01c28';
    pixelDisc(ctx, x, y, f.r + 4);
    ctx.fillStyle = beat ? '#ff9a1c' : '#ffc02c';
    pixelDisc(ctx, x, y, f.r + 2);
    ctx.fillStyle = beat ? '#ffe95c' : '#fff6b0';
    pixelDisc(ctx, x, y, f.r);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 2, y - 2, 2, 2);
  }
}

/** Every other particle and piece: whole squares that shrink as they go. */
export function drawParticles(ctx: Ctx, fx: Effects): void {
  for (const p of fx.particles) {
    const size = Math.max(1, Math.round(Math.min(5, p.size * 2) * Math.min(1, (p.life / p.maxLife) * 1.6)));
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x - size / 2), Math.round(p.y - size / 2), size, size);
  }
}

// --- Prizes -----------------------------------------------------------------------

/** Prizes and gear stand on a lit disc of their own, gold or blue, with a twinkle on them. */
export function drawItems(ctx: Ctx, items: readonly Item[], clock: number, setClock = clock): void {
  for (const it of items) {
    // About to be taken back: blink.
    if (it.ttl < 3 && Math.floor(clock * 6) % 2 === 0) continue;
    const prize = ITEMS[it.item].worth > 0;
    const x = Math.round(it.x);
    const y = Math.round(it.y);
    const bob = Math.round(Math.sin(setClock * 4 + it.id) * 1.6);
    const wide = it.item === 'car' ? 29 : 19;
    const [edge, face, rim] = prize ? ['#8a4a0c', '#f0a81c', '#fff0a0'] : ['#123c94', '#2c7cf0', '#c4f0ff'];
    ctx.fillStyle = INK;
    pixelDisc(ctx, x, y + 13, wide + 2, 9);
    ctx.fillStyle = edge;
    pixelDisc(ctx, x, y + 12, wide, 7.5);
    ctx.fillStyle = rim;
    pixelDisc(ctx, x, y + 10, wide, 7);
    ctx.fillStyle = face;
    pixelDisc(ctx, x, y + 10, wide - 2, 5.6);
    // The rim's lamps go round.
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.2;
      ctx.fillStyle = (i + Math.floor(setClock * 6)) % 4 === 0 ? '#ffffff' : edge;
      ctx.fillRect(Math.round(x + Math.cos(a) * (wide - 4)) - 1, Math.round(y + 10 + Math.sin(a) * 4.2) - 1, 2, 2);
    }
    drawSprite(ctx, sprite(`item-${it.item}`, ITEM_SPRITES[it.item]), x, y - 5 + bob);
    const tw = (setClock * 0.9 + it.id * 0.37) % 1;
    ctx.fillStyle = '#ffffff';
    drawTwinkle(ctx, x + (it.id % 2 ? 1 : -1) * (wide - 8), y - 15 + bob, 7 * Math.sin(Math.min(1, tw * 2.5) * Math.PI));
  }
}

// --- Signs ------------------------------------------------------------------------


const GILT = ['#fffbe0', '#ffe95c', '#ffc02c', '#f08a1c'];

/** The boss's health across the top wall as the arcade's red LED bar, under his name. */
export function drawBossBar(ctx: Ctx, run: RunState): void {
  const boss = run.boss;
  if (!boss) return;
  const w = 300;
  const x = CANVAS_W / 2 - w / 2;
  const box = (colour: string, bx: number, by: number, bw: number, bh: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(bx, by, bw, bh);
  };
  box(INK, x - 7, 0, w + 14, 31);
  box('#c4cbe0', x - 6, 0, w + 12, 30);
  box('#ffffff', x - 6, 0, w + 12, 1);
  box('#5b6486', x - 6, 28, w + 12, 2);
  box(INK, x - 3, 2, w + 6, 25);
  for (const bx of [x - 5, x + w + 4]) for (const by of [3, 24]) box(INK, bx, by, 1, 1);
  const segments = 30;
  const lit = Math.ceil(Math.max(0, boss.hp / boss.maxHp) * segments);
  const hot = lit > segments / 2 ? ['#e02034', '#ff7a6a', '#8a1020'] : ['#f08a1c', '#ffd87a', '#94400c'];
  for (let i = 0; i < segments; i++) {
    const sx = x + i * 10;
    box(i < lit ? hot[0] : '#34122c', sx, 17, 9, 8);
    if (i >= lit) continue;
    box(hot[1], sx, 17, 9, 2);
    box(hot[2], sx, 24, 9, 1);
  }
  drawWord(ctx, BOSS_NAME[boss.kind as keyof typeof BOSS_NAME], CANVAS_W / 2, 9, { face: ['#dff4ff', '#7fd0ff', '#3f9cf0'], ink: INK });
}

/** The touch sticks, where the thumbs are. */
export function drawSticks(ctx: Ctx, move: Stick | null, fire: Stick | null): void {
  for (const [stick, colour] of [[move, '#ffffff'], [fire, '#ffd34a']] as const) {
    if (!stick) continue;
    const { x, y } = stick.anchor;
    ctx.fillStyle = INK;
    pixelRing(ctx, x, y, STICK_RANGE + 2, 5, 1, 12);
    ctx.fillStyle = colour;
    pixelRing(ctx, x, y, STICK_RANGE + 1, 3, 1, 12);
    const dx = stick.at.x - x;
    const dy = stick.at.y - y;
    const m = Math.hypot(dx, dy);
    const k = m > STICK_RANGE ? STICK_RANGE / m : 1;
    ctx.fillStyle = checker(ctx, colour);
    pixelDisc(ctx, x + dx * k, y + dy * k, 18);
    ctx.fillStyle = colour;
    pixelRing(ctx, x + dx * k, y + dy * k, 18, 2);
  }
}

/** The widest a line of banner lettering may be. */
const BANNER_W = 540;

/** A line, or two when one would run off the sign, broken at the space nearest its middle. */
export function bannerLines(text: string): string[] {
  if (textWidth(text) * 2 <= BANNER_W) return [text];
  const spaces = [...text].flatMap((c, i) => (c === ' ' ? [i] : []));
  if (!spaces.length) return [text];
  const cut = spaces.reduce((a, b) => (Math.abs(b - text.length / 2) < Math.abs(a - text.length / 2) ? b : a));
  return [text.slice(0, cut), text.slice(cut + 1)];
}

let sign: { key: string; canvas: HTMLCanvasElement | null; w: number; h: number } = { key: '', canvas: null, w: 0, h: 0 };

/** The host's sign, baked when its words change: a lit board in a gilt frame. */
function signFor(text: string, colour: string): typeof sign {
  const key = `${text}|${colour}`;
  if (sign.key === key) return sign;
  const lines = bannerLines(text);
  const w = Math.max(...lines.map(l => textWidth(l) * 2)) + 52;
  const h = 24 + lines.length * 28;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  sign = { key, canvas: g ? canvas : null, w, h };
  if (!g) return sign;
  // Each layer is the last one's plate with its corners cut by more.
  const plate = (inset: number, fill: string) => {
    g.fillStyle = fill;
    for (let k = 0; k < 8; k++) g.fillRect(inset + 8 - k, inset + k, w - (inset + 8 - k) * 2, h - (inset + k) * 2);
  };
  plate(0, INK);
  plate(1, '#fff0a0');
  plate(2, colour);
  plate(5, INK);
  plate(6, '#34186c');
  g.fillStyle = '#4a2690';
  for (let y = 8; y < h - 8; y += 4) g.fillRect(12, y, w - 24, 1);
  lines.forEach((line, i) =>
    drawWord(g, line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 28, { size: 1, face: ['#ffffff', '#ffffff', '#fff0a0', colour], ink: INK, side: '#8c1c5c', depth: 2, edge: 2 })
  );
  return sign;
}

/** Seconds a sign takes to roll open, and to roll shut. */
const BANNER_IN = 0.16;

/** A banner across the floor: the host's lines and the studio titles, on a sign that rolls open. */
export function drawBanner(ctx: Ctx, text: string, life: number, colour: string, y = CANVAS_H / 2 - 100, age = 1, clock = 0): void {
  if (life <= 0 || !text) return;
  const s = signFor(text, colour);
  if (!s.canvas) return;
  const open = Math.min(1, age / BANNER_IN, life / BANNER_IN);
  const rows = Math.max(4, Math.round((s.h * open) / 2) * 2);
  const x = Math.round(CANVAS_W / 2 - s.w / 2);
  const top = Math.round(y - rows / 2);
  // The top and the foot of the sign part to show the middle.
  ctx.drawImage(s.canvas, 0, 0, s.w, rows / 2, x, top, s.w, rows / 2);
  ctx.drawImage(s.canvas, 0, s.h - rows / 2, s.w, rows / 2, x, top + rows / 2, s.w, rows / 2);
  if (open < 1) return;
  const step = Math.floor(clock * 8) % 2;
  const n = Math.floor((s.w - 28) / 12);
  for (let i = 0; i <= n; i++) {
    ctx.fillStyle = (i + step) % 2 ? '#ffffff' : '#ff4f8a';
    const bx = x + 14 + Math.round((i * (s.w - 30)) / n);
    ctx.fillRect(bx, top + 2, 2, 2);
    ctx.fillRect(bx, top + s.h - 4, 2, 2);
  }
}

/** Type size from which a floater is set in the big face. */
const BIG_FLOATER = 16;

const floaterStyle = (f: { size: number; color: string }): LetterStyle =>
  f.size >= BIG_FLOATER ? { size: 1, face: GILT, ink: INK, side: '#a8301c', depth: 1, edge: 2 } : { face: [f.color], ink: INK };

/** The room a floater's words take on the canvas, ink included. */
export function floaterBox(text: string, size: number): { w: number; h: number } {
  const big = size >= BIG_FLOATER;
  return { w: textWidth(text) * (big ? 2 : 1) + (big ? 5 : 2), h: CAP * (big ? 2 : 1) + (big ? 5 : 2) };
}

/** The cash as it lands. */
export function drawFloaters(ctx: Ctx, fx: Effects): void {
  for (const f of fx.floaters) {
    // Going: on for one frame in two.
    if (f.life < 0.25 && Math.floor(f.life * 30) % 2) continue;
    drawWord(ctx, f.text, f.x, Math.max(8, f.y), floaterStyle(f));
  }
}

/** A row of a room's first three prizes as small icons, or the skull for a boss room, centred on (x, y). */
function drawRoomIcons(ctx: Ctx, room: RoomDef, x: number, y: number): void {
  if (room.boss) {
    drawSprite(ctx, sprite('skull-icon', SKULL_ICON), x, y);
    return;
  }
  const items: ItemId[] = room.script.items.slice(0, 3).map(i => i.item);
  items.forEach((item, i) => drawSprite(ctx, sprite(`icon-${item}`, ITEM_ICONS[item]), x + (i - (items.length - 1) / 2) * 13, y));
}

/**
 * Over each open door, what the room beyond holds, so the choice is made
 * at the door with the map's information rather than blind.
 */
export function drawDoorContents(ctx: Ctx, run: RunState): void {
  if (run.openDoors.length === 0) return;
  const circuit = CIRCUITS[run.circuit];
  const room = circuit.rooms[run.roomKey];
  for (const side of run.openDoors) {
    const next = neighbour(circuit, room, side);
    if (!next) continue;
    const n = next.boss ? 1 : Math.min(3, next.script.items.length);
    if (n === 0) continue;
    const inward = inwardOf(side);
    const flat = inward.x === 0;
    // Beside the way out, so nobody walks through it.
    const x = Math.round(flat ? CANVAS_W / 2 + 72 : inward.x > 0 ? 96 : CANVAS_W - 96);
    const y = Math.round(flat ? (inward.y > 0 ? 66 : CANVAS_H - 52) : CANVAS_H / 2 - 58);
    const w = 13 * n + 9;
    for (const [grow, fill] of [[3, INK], [2, '#ffd23c'], [0, INK], [-1, '#fff8dc']] as const) {
      ctx.fillStyle = fill;
      ctx.fillRect(x - (w >> 1) - grow, y - 9 - grow, w + grow * 2, 18 + grow * 2);
    }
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
export function drawMap(ctx: Ctx, run: RunState, strings: MapStrings, theme: StudioTheme, chasing = true): void {
  const circuit = CIRCUITS[run.circuit];
  const rooms = Object.values(circuit.rooms);
  const cw = 72;
  const ch = 58;
  const ox = CANVAS_W / 2 - (circuit.cols * cw) / 2;
  const oy = Math.round(CANVAS_H / 2 - (circuit.rows * ch) / 2) + 20;
  const centreOf = (r: RoomDef): Pt => ({ x: ox + r.col * cw + cw / 2, y: oy + r.row * ch + ch / 2 });
  const box = (colour: string | CanvasPattern, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  // The studio goes dark behind the show's running board.
  box(checker(ctx, SHADE), 0, 0, CANVAS_W, CANVAS_H);
  const px = ox - 34;
  const pw = circuit.cols * cw + 68;
  const py = oy - 68;
  const ph = circuit.rows * ch + 88;
  box(checker(ctx, '#000000'), px + 2, py + 4, pw + 16, ph + 16);
  box(INK, px - 11, py - 11, pw + 22, ph + 22);
  box(theme.frame[5], px - 10, py - 10, pw + 20, ph + 20);
  box(theme.frame[3], px - 8, py - 8, pw + 18, ph + 18);
  box(theme.frame[1], px - 10, py + ph + 8, pw + 20, 2);
  box(INK, px - 1, py - 1, pw + 2, ph + 2);
  box('#241458', px, py, pw, ph);
  for (let y = py; y < py + ph; y += 8) box('#2e1c6c', px, y, pw, 1);
  for (let x = px; x < px + pw; x += 8) box('#2e1c6c', x, py, 1, ph);
  const step = chasing ? Math.floor(run.phaseT * 8) : 0;
  const bulb = (x: number, y: number, i: number) => {
    const on = (i + step) % 3 === 0;
    box(INK, x - 2, y - 2, 5, 5);
    box(on ? theme.bulbs[2] : theme.bulbs[0], x - 1, y - 1, 3, 3);
    if (on) box(theme.bulbs[1], x - 1, y - 1, 2, 2);
  };
  const nx = Math.floor(pw / 13);
  const ny = Math.floor(ph / 13);
  for (let i = 0; i <= nx; i++) {
    const x = Math.round(px + (i * (pw - 1)) / nx);
    bulb(x, py - 5, i);
    bulb(x, py + ph + 4, i);
  }
  for (let i = 1; i < ny; i++) {
    const y = Math.round(py + (i * (ph - 1)) / ny);
    bulb(px - 5, y, i);
    bulb(px + pw + 4, y, i);
  }
  const last = run.circuit === CIRCUITS.length - 1;
  const onward = run.mapTarget === 'next-studio';
  const title = onward && last ? strings.dome : strings.studio.replace('{n}', String(circuit.studio + (onward ? 1 : 0)));
  drawWord(ctx, title, CANVAS_W / 2, oy - 30, { size: 1, face: GILT, ink: INK, side: '#a8301c', depth: 2, edge: 2 });
  // Corridors between neighbours an exit joins.
  for (const r of rooms)
    for (const side of r.exits) {
      const inward = inwardOf(side);
      const a = centreOf(r);
      const len = (inward.x ? cw : ch) - 40;
      const x = a.x - inward.x * (inward.x ? 20 : 0);
      const y = a.y - inward.y * (inward.y ? 20 : 0);
      const run2 = (thick: number, colour: string) => {
        const h = thick >> 1;
        if (inward.x) box(colour, inward.x > 0 ? x - len : x, y - h, len, thick);
        else box(colour, x - h, inward.y > 0 ? y - len : y, thick, len);
      };
      run2(12, INK);
      run2(10, '#8472dc');
      run2(4, '#c4b8ff');
    }
  for (const r of rooms) {
    const c = centreOf(r);
    const visited = run.visited.includes(`${run.circuit}:${r.key}`);
    const current = r.key === run.roomKey;
    // Lit panels: the current one in gold, a cleared one switched off.
    const [face, hi, lo] = current ? ['#ffc83c', '#fff6c0', '#b8701c'] : visited ? ['#5a4aa0', '#8478cc', '#38286c'] : r.boss ? ['#d82c3c', '#ff9a88', '#7c1024'] : ['#ece8ff', '#ffffff', '#9c90d4'];
    box(INK, c.x - 27, c.y - 21, 54, 42);
    box(lo, c.x - 25, c.y - 19, 50, 38);
    box(hi, c.x - 25, c.y - 19, 48, 36);
    box(face, c.x - 23, c.y - 17, 46, 34);
    if (r.boss) drawSprite(ctx, sprite('skull', SKULL), c.x, c.y);
    else if (visited && !current) {
      for (const [grow, colour] of [[2, INK], [0, '#5cf08c']] as const) {
        ctx.fillStyle = colour;
        pixelLine(ctx, c.x - 9, c.y, c.x - 2, c.y + 7, 4 + grow);
        pixelLine(ctx, c.x - 2, c.y + 7, c.x + 10, c.y - 7, 4 + grow);
      }
    } else if (!visited) {
      // What the room holds, so the long way round can be seen to be the
      // rich one: the choice the map exists to offer (`rooms.ts`).
      drawRoomIcons(ctx, r, c.x, c.y);
    }
  }
  // The token walks from the room just left toward where the exit leads.
  const a = centreOf(circuit.rooms[run.roomKey]);
  const inward = run.exitSide ? inwardOf(run.exitSide) : { x: 0, y: 0 };
  const t = chasing ? Math.min(1, run.phaseT / MAP_SECONDS) : 1;
  const ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  const tx = a.x - inward.x * cw * ease;
  const ty = a.y - inward.y * ch * ease;
  const { heading, flip } = facing(dirIndex({ x: -inward.x, y: -inward.y || (inward.x ? 0 : 1) }));
  const frame = chasing && t < 1 ? 1 + (Math.floor(run.phaseT * 10) % STRIDE) : 0;
  ctx.fillStyle = INK;
  pixelDisc(ctx, tx, ty + 15, 15, 6);
  ctx.fillStyle = '#ffffff';
  pixelRing(ctx, tx, ty + 15, 14, 2, 0.4);
  drawSprite(ctx, sprite(`player-${heading}-${frame}`, PLAYER[heading][frame]), tx, ty + 15, flip);
}

/** The prize room's clock and title. */
export function drawDomeHud(ctx: Ctx, run: RunState, strings: MapStrings): void {
  const left = Math.max(0, DOME_SECONDS - run.phaseT);
  const clock = left.toFixed(1);
  // The box is sized for four figures, so it holds still as the clock runs.
  const title = textWidth(strings.dome);
  const w = title * 2 + 118;
  const x = Math.round(CANVAS_W / 2 - w / 2);
  for (const [grow, fill] of [[3, INK], [2, '#fff0a0'], [1, '#f0a81c'], [-2, INK], [-3, '#a81430']] as const) {
    ctx.fillStyle = fill;
    ctx.fillRect(x - grow, 52 - grow, w + grow * 2, 32 + grow * 2);
  }
  drawWord(ctx, strings.dome, x + 16 + title, 69, { size: 1, face: GILT, ink: INK, side: '#5c0818', depth: 1, edge: 2 });
  // The last three seconds count down on the beat.
  const hot = left < 3 && Math.floor(left * 4) % 2;
  drawWord(ctx, clock, x + w - 46, 69, { size: 1, face: hot ? ['#ffe95c'] : ['#ffffff'], ink: INK, edge: 2 });
}

/** The expanding ring of a respawn's shockwave. */
export function drawShock(ctx: Ctx, shock: { x: number; y: number; t: number; radius: number } | null): void {
  if (!shock || shock.t >= 0.5) return;
  const k = shock.t / 0.5;
  const r = shock.radius * Math.sqrt(k);
  const dash = k > 0.6 ? 20 : 0;
  ctx.fillStyle = '#1c48d0';
  pixelRing(ctx, shock.x, shock.y, r, 6, 1, dash);
  ctx.fillStyle = '#8ce0ff';
  pixelRing(ctx, shock.x, shock.y, r - 1, 4, 1, dash);
  ctx.fillStyle = '#ffffff';
  pixelRing(ctx, shock.x, shock.y, r - 2, 2, 1, dash);
}

/** The smart bomb: the floor goes white, then breaks up. */
export function drawWhiteout(ctx: Ctx, left: number, of: number): void {
  if (left <= 0) return;
  ctx.fillStyle = left > of * 0.7 ? '#ffffff' : checker(ctx, '#ffffff');
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

/** A pause card over the floor. */
export function drawPaused(ctx: Ctx, text: string): void {
  ctx.fillStyle = checker(ctx, SHADE);
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawBanner(ctx, text, 1, '#ffd23c', CANVAS_H / 2);
}


