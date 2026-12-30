/**
 * The ground the match is played in: the turf, the goals, and everything that
 * stands round them.
 *
 * The bowl never changes during a match, so it is painted once into a
 * world-sized layer. Whoever is out of his seat is laid over his seated self a
 * picture at a time: `draw` decides who is up from the state of play, and a
 * quiet stand costs nothing at all. Nets, flags and the linesmen move, so they
 * are drawn each frame.
 *
 * Coordinates are the pitch's own, one unit to the pixel; the layer simply
 * starts `EDGE` pixels before it.
 */
import { createStaticLayer, hash01, type StaticLayer } from '../engine/canvas';
import {
  BOX_DEPTH,
  BOX_HALF,
  CENTRE_R,
  CENTRE_X,
  CENTRE_Y,
  CORNER_R,
  GOAL_DEPTH,
  GOAL_HALF,
  GOAL_HEIGHT,
  GOAL_LEFT,
  GOAL_RIGHT,
  PENALTY_SPOT,
  PITCH_L,
  PITCH_W,
  RISE,
  SIX_DEPTH,
  SIX_HALF,
  type View,
  type Camera,
  type Side
} from './pitch';
import { drawText, textWidth } from './font';
import { flyFlag } from './flags';
import { PALETTE, bake, shade, type Frame, type SpriteSheet, type Strip } from './sprites';
import { FOOT_X, FOOT_Y, SHADE_X } from './rig';
import type { Team } from './teams';

type Ctx = CanvasRenderingContext2D;

/** How much of the bowl is painted outside the lines. */
export const EDGE = 78;
const LAYER_W = PITCH_W + EDGE * 2;
const LAYER_H = PITCH_L + EDGE * 2;

/** Where the advertising boards stand, measured out from the lines. */
const BOARD_END = 21;
const BOARD_H = 11;
const BOARD_SIDE = 11;
const BOARD_W = 5;
/** Where the first row of seats starts, likewise. */
const STAND_END = BOARD_END + BOARD_H;
const STAND_SIDE = BOARD_SIDE + BOARD_W + 1;

/** Chalk is 2 px: the original's 4-5 px slabs are what looks crude at this zoom. */
const MARK = 2;

/** One spectator's place: how far apart they sit, and how far apart the rows are. */
const SEAT_W = 6;
const SEAT_H = 6;
/** A spectator's picture, which runs up behind the row in front. */
const FAN_H = 9;

function fill(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * Plot a circle (or an arc) a pixel at a time. Canvas arcs anti-alias, which
 * is exactly what 8.1 forbids, so the markings are rasterised by hand.
 */
function arcPixels(
  ctx: Ctx,
  cx: number,
  cy: number,
  r: number,
  colour: string,
  keep?: (dx: number, dy: number) => boolean
): void {
  ctx.fillStyle = colour;
  const half = MARK / 2;
  const reach = Math.ceil(r + half);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const px = Math.floor(cx) + dx;
      const py = Math.floor(cy) + dy;
      const ox = px + 0.5 - cx;
      const oy = py + 0.5 - cy;
      if (Math.abs(Math.hypot(ox, oy) - r) > half) continue;
      if (keep && !keep(ox, oy)) continue;
      ctx.fillRect(px, py, 1, 1);
    }
  }
}

/* ------------------------------------------------------------------ */
/* turf                                                                */

/** Depth of one mown band; twenty of them goal line to goal line. */
const BAND = 26;

/** Smooth noise over the grass, 0..1, in tufts about `size` across. */
function tuft(x: number, y: number, size: number, salt: number): number {
  const gx = Math.floor(x / size);
  const gy = Math.floor(y / size);
  const fx = x / size - gx;
  const fy = y / size - gy;
  const at = (i: number, j: number) => hash01((gy + j + 90) * 613 + gx + i + 90, salt);
  const top = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
  const low = at(0, 1) + (at(1, 1) - at(0, 1)) * fx;
  return top + (low - top) * fy;
}

/** Where a season has worn the grass: centre, half-extents, how bare. */
const WEAR: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [CENTRE_X, 12, 44, 16, 0.75],
  [CENTRE_X, PITCH_L - 12, 44, 16, 0.75],
  [CENTRE_X, PENALTY_SPOT, 9, 6, 0.7],
  [CENTRE_X, PITCH_L - PENALTY_SPOT, 9, 6, 0.7],
  [CENTRE_X, CENTRE_Y, 20, 12, 0.6],
  [CENTRE_X - 60, 150, 26, 14, 0.2],
  [CENTRE_X + 70, 390, 30, 12, 0.2],
  [2, 140, 7, 90, 0.35],
  [PITCH_W - 2, 380, 7, 90, 0.35]
];

/** The turf: mown bands, worn where play wears it, with tussocks over the top so it is not baize. */
function paintTurf(ctx: Ctx): void {
  for (let y = -EDGE; y < PITCH_L + EDGE; y++) {
    for (let x = -EDGE; x < PITCH_W + EDGE; x++) {
      const i = (y + EDGE) * LAYER_W + x + EDGE;
      const roll = hash01(i, 3);
      let bare = 0;
      for (const [cx, cy, rx, ry, depth] of WEAR) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d < 1) bare = Math.max(bare, depth * (1 - d));
      }
      if (bare > 0 && roll * 0.7 + tuft(x, y, 4, 91) * 0.5 < bare) {
        ctx.fillStyle = roll < 0.4 ? PALETTE.grassMud : roll < 0.8 ? PALETTE.grassWorn : PALETTE.grass;
        ctx.fillRect(x, y, 1, 1);
        continue;
      }
      const on = Math.abs(Math.floor(y / BAND)) % 2;
      ctx.fillStyle = on ? PALETTE.grassLight : PALETTE.grass;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  // The mower's edge, ragged by a blade or two.
  for (let y = -EDGE - (-EDGE % BAND); y < PITCH_L + EDGE; y += BAND) {
    const above = Math.abs(Math.floor((y - 1) / BAND)) % 2;
    for (let x = -EDGE; x < PITCH_W + EDGE; x++) {
      const h = Math.floor(hash01(x + EDGE + (y + EDGE) * 7, 5) * 3);
      if (h > 0) fill(ctx, x, y, 1, h, above ? PALETTE.grassLight : PALETTE.grass);
    }
  }
  // Tussocks: three blades leaning apart, in the next green along, thicker in
  // some places than others. Never a speck, which reads as noise.
  for (let j = 0; j * 7 < LAYER_H; j++) {
    for (let i = 0; i * 9 < LAYER_W; i++) {
      const at = j * 97 + i;
      const x = -EDGE + i * 9 + Math.floor(hash01(at, 23) * 7);
      const y = -EDGE + j * 7 + Math.floor(hash01(at, 25) * 5);
      if (hash01(at, 27) > 0.1 + tuft(x, y, 46, 29) * 0.55) continue;
      const on = Math.abs(Math.floor(y / BAND)) % 2;
      ctx.fillStyle = on ? PALETTE.grass : hash01(at, 33) < 0.7 ? PALETTE.grassDeep : PALETTE.grassLight;
      ctx.fillRect(x, y, 1, 1);
      ctx.fillRect(x + 1, y + 1, 1, 2);
      ctx.fillRect(x + 3, y, 1, 2);
    }
  }
}

function paintHalfMarkings(ctx: Ctx, goalY: number, dir: 1 | -1): void {
  const c = PALETTE.chalk;
  const near = (y: number) => y - (dir === 1 ? 0 : MARK);
  const far = (y: number) => y - (dir === 1 ? MARK : 0);
  fill(ctx, 0, near(goalY), PITCH_W, MARK, c);
  for (const [half, depth] of [
    [BOX_HALF, BOX_DEPTH],
    [SIX_HALF, SIX_DEPTH]
  ]) {
    const front = goalY + dir * depth;
    fill(ctx, CENTRE_X - half, Math.min(goalY, front), MARK, depth, c);
    fill(ctx, CENTRE_X + half - MARK, Math.min(goalY, front), MARK, depth, c);
    fill(ctx, CENTRE_X - half, far(front), half * 2, MARK, c);
  }
  const spotY = goalY + dir * PENALTY_SPOT;
  fill(ctx, CENTRE_X - 1, spotY - 1, MARK, MARK, c);
  arcPixels(ctx, CENTRE_X, spotY, CENTRE_R, c, (_dx, dy) =>
    dir === 1 ? dy > BOX_DEPTH - PENALTY_SPOT : dy < -(BOX_DEPTH - PENALTY_SPOT)
  );
}

function paintMarkings(ctx: Ctx): void {
  const c = PALETTE.chalk;
  fill(ctx, 0, 0, MARK, PITCH_L, c);
  fill(ctx, PITCH_W - MARK, 0, MARK, PITCH_L, c);
  fill(ctx, 0, CENTRE_Y - MARK / 2, PITCH_W, MARK, c);
  arcPixels(ctx, CENTRE_X, CENTRE_Y, CENTRE_R, c);
  fill(ctx, CENTRE_X - 1, CENTRE_Y - 1, MARK, MARK, c);
  paintHalfMarkings(ctx, 0, 1);
  paintHalfMarkings(ctx, PITCH_L, -1);
  for (const [cx, cy] of CORNERS) {
    const sx = cx === 0 ? 1 : -1;
    const sy = cy === 0 ? 1 : -1;
    arcPixels(ctx, cx, cy, CORNER_R, c, (dx, dy) => dx * sx > 0 && dy * sy > 0);
  }
}

const CORNERS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [PITCH_W, 0],
  [0, PITCH_L],
  [PITCH_W, PITCH_L]
];

/* ------------------------------------------------------------------ */
/* the stands                                                          */

interface Seat {
  x: number;
  y: number;
  /** A fixed roll of this spectator's own, 0..1. */
  h: number;
  /** Whose goals he shouts for: the left of the ground is the player's. */
  side: Side;
  /** Which way he is looking: down the ground, up it, or across. */
  look: Look;
  /** How many rows back, which is how much light reaches him. */
  row: number;
  /** One of the crowd's faces and coats. */
  who: number;
}
type Look = 'south' | 'north' | 'east' | 'west';
const LOOKS_AT: readonly Look[] = ['south', 'north', 'east', 'west'];

/** Gangways run up between the blocks, this far apart. */
const BLOCK = 74;
const AISLE = 5;
const isAisle = (along: number) => (((along + 1000) % BLOCK) + BLOCK) % BLOCK < AISLE;

/** Different people in the crowd, for each side. */
const PEOPLE = 40;

/** Every seat in the bowl, in rows behind the goals and files along the sides, furthest back first. */
function seating(): Seat[] {
  const seats: Seat[] = [];
  const add = (x: number, y: number, look: Look, row: number, along: number) => {
    if (isAisle(along + SEAT_W / 2)) return;
    const i = seats.length;
    // Supporters sit with their own: the two colours meet raggedly in the middle.
    const near = (x - CENTRE_X) / 90 + (hash01(i, 13) - 0.5);
    seats.push({ x, y, h: hash01(i, 11), side: near < 0 ? 0 : 1, look, row, who: Math.floor(hash01(i, 29) * PEOPLE) });
  };
  const rows = Math.floor((EDGE - STAND_END) / SEAT_H);
  for (let row = rows - 1; row >= 0; row--) {
    for (let x = -EDGE + (row % 2) * 3; x < PITCH_W + EDGE - SEAT_W; x += SEAT_W) {
      add(x, -STAND_END - 3 - (row + 1) * SEAT_H, 'south', row, x);
    }
  }
  const files = Math.floor((EDGE - STAND_SIDE) / SEAT_W);
  for (let y = -STAND_END; y < PITCH_L + STAND_END - 2; y += SEAT_H + 1) {
    for (let file = 0; file < files; file++) {
      add(-STAND_SIDE - 2 - (file + 1) * SEAT_W, y + ((file * 4) % 7), 'east', file, y);
      add(PITCH_W + STAND_SIDE + 2 + file * SEAT_W, y + ((file * 4) % 7), 'west', file, y);
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let x = -EDGE + (row % 2) * 3; x < PITCH_W + EDGE - SEAT_W; x += SEAT_W) {
      add(x, PITCH_L + STAND_END + 4 + row * SEAT_H, 'north', row, x);
    }
  }
  return seats;
}

const SKINS = [PALETTE.skinLight, PALETTE.skinTan, PALETTE.skinBrown, PALETTE.skinPale, PALETTE.skinTan];
const HAIRS = [PALETTE.hairBlack, PALETTE.hairBrown, PALETTE.hairBlond, PALETTE.hairBlack, PALETTE.hairGrey, PALETTE.hairBrown];
/** What people wear who did not come in their side's colours. */
const COATS = [PALETTE.white, PALETTE.steel, PALETTE.camera, PALETTE.panelAlt, PALETTE.seat, PALETTE.concreteDark];

/**
 * One spectator: a head, a pair of shoulders, and the dark between him and the
 * next. `up` is out of his seat with his arms in the air, a taller picture
 * that covers the seated one completely, so it can be laid straight over it.
 */
function paintFan(ctx: Ctx, x: number, y: number, seat: Pick<Seat, 'side' | 'look' | 'row' | 'who'>, up: boolean, teams: readonly [Team, Team]): void {
  const { who, look, row } = seat;
  const team = teams[seat.side];
  const roll = hash01(who, 43);
  // The back of the stand is under its roof.
  const dim = (c: string) => shade(c, row > 3 ? -2 : row > 1 ? -1 : 0);
  const shirt = dim(roll < 0.5 ? team.primary : roll < 0.68 ? team.trim : COATS[Math.floor(hash01(who, 31) * COATS.length)]);
  const skin = dim(SKINS[Math.floor(hash01(who, 37) * SKINS.length)]);
  const hair = dim(HAIRS[Math.floor(hash01(who, 41) * HAIRS.length)]);
  const dark = shade(shirt, -2);
  const top = y + (up ? 0 : 3);
  const body = FAN_H - (top - y) - 3;
  const across = look === 'east' || look === 'west';
  // The dark between one spectator and the next; the sides, seen along their rows, show the bench instead.
  fill(ctx, x, top + 3, SEAT_W, body, across ? shade(PALETTE.seat, row > 1 ? -2 : -1) : PALETTE.night);
  if (across) {
    // Side on: narrower, his back away from the pitch and an arm on his knee.
    const west = look === 'west' ? 1 : 0;
    fill(ctx, x + west, top + 3, 5, body, shirt);
    fill(ctx, x + (west ? 5 : 0), top + 3, 1, body, dark);
    if (!up) fill(ctx, x + (west ? 0 : 4), top + 5, 2, 1, skin);
  } else {
    fill(ctx, x, top + 3, 5, body, shirt);
    fill(ctx, x + 4, top + 4, 1, body - 1, dark);
  }
  fill(ctx, x + 1, top, across ? 4 : 3, across ? 4 : 3, hair);
  if (look === 'south') fill(ctx, x + 1, top + 1, 3, 2, skin);
  else if (look === 'east') fill(ctx, x + 3, top + 1, 2, 3, skin);
  else if (look === 'west') fill(ctx, x + 1, top + 1, 2, 3, skin);
  else fill(ctx, x + 2, top + 2, 1, 1, skin);
  if (up) {
    fill(ctx, x, y, 1, 3, skin);
    fill(ctx, x + 4, y, 1, 3, skin);
    // A scarf held up between two hands, here and there.
    if (roll < 0.14) fill(ctx, x, y, 5, 1, team.trim);
  } else if (roll < 0.3) {
    fill(ctx, x + 1, top + 3, 3, 1, dim(team.trim));
  }
}

/** The steps under everybody, the gangways, and the wall at the front. */
function paintTerrace(ctx: Ctx): void {
  const deep = PALETTE.night;
  fill(ctx, -EDGE, -EDGE, LAYER_W, EDGE - STAND_END, deep);
  fill(ctx, -EDGE, PITCH_L + STAND_END, LAYER_W, EDGE - STAND_END, deep);
  fill(ctx, -EDGE, -STAND_END, EDGE - STAND_SIDE, PITCH_L + STAND_END * 2, deep);
  fill(ctx, PITCH_W + STAND_SIDE, -STAND_END, EDGE - STAND_SIDE, PITCH_L + STAND_END * 2, deep);
  const step = (x: number, y: number, w: number, h: number, i: number) =>
    fill(ctx, x, y, w, h, i % 2 === 0 ? PALETTE.concreteDark : PALETTE.concreteDeep);
  for (let x = -EDGE; x < PITCH_W + EDGE; x++) {
    if (!isAisle(x)) continue;
    for (let i = 0; i < (EDGE - STAND_END) / 3; i++) {
      step(x, -STAND_END - 3 - (i + 1) * 3, 1, 3, i);
      step(x, PITCH_L + STAND_END + 3 + i * 3, 1, 3, i);
    }
  }
  for (let y = -STAND_END; y < PITCH_L + STAND_END; y++) {
    if (!isAisle(y)) continue;
    for (let i = 0; i < (EDGE - STAND_SIDE) / 3; i++) {
      step(-STAND_SIDE - (i + 1) * 3, y, 3, 1, i);
      step(PITCH_W + STAND_SIDE + i * 3, y, 3, 1, i);
    }
  }
}

/** The parapet, over the feet of the front row. */
function paintParapet(ctx: Ctx): void {
  const w = PITCH_W + STAND_SIDE * 2;
  fill(ctx, -STAND_SIDE, -STAND_END - 4, w, 1, PALETTE.white);
  fill(ctx, -STAND_SIDE, -STAND_END - 3, w, 3, PALETTE.concrete);
  fill(ctx, -STAND_SIDE, PITCH_L + STAND_END, w, 1, PALETTE.white);
  fill(ctx, -STAND_SIDE, PITCH_L + STAND_END + 1, w, 3, PALETTE.concreteDark);
  for (const [x, lit] of [
    [-STAND_SIDE - 2, false],
    [PITCH_W + STAND_SIDE, true]
  ] as const) {
    fill(ctx, x, -STAND_END - 4, 2, PITCH_L + STAND_END * 2 + 8, PALETTE.concrete);
    fill(ctx, lit ? x : x + 1, -STAND_END - 4, 1, PITCH_L + STAND_END * 2 + 8, PALETTE.white);
  }
}

/** A flat-backed ball, for a board. */
function boardBall(ctx: Ctx, x: number, y: number): void {
  fill(ctx, x + 1, y, 5, 7, PALETTE.white);
  fill(ctx, x, y + 1, 7, 5, PALETTE.white);
  fill(ctx, x + 2, y + 2, 3, 3, PALETTE.black);
  fill(ctx, x, y + 3, 1, 1, PALETTE.black);
  fill(ctx, x + 6, y + 3, 1, 1, PALETTE.black);
  fill(ctx, x + 3, y + 6, 1, 1, PALETTE.black);
}

/** What the boards round the pitch say: the cabinet's own words and shapes. */
export interface BoardText {
  wordmark: string;
  goal: string;
}

/** Board colours: the panel, its lettering. */
const PANELS: ReadonlyArray<readonly [string, string]> = [
  [PALETTE.boardBlue, PALETTE.white],
  [PALETTE.white, PALETTE.boardRed],
  [PALETTE.boardRed, PALETTE.white],
  [PALETTE.boardGold, PALETTE.boardNavy],
  [PALETTE.boardGreen, PALETTE.white],
  [PALETTE.boardNavy, PALETTE.boardGold]
];

function paintBoards(ctx: Ctx, y: number, words: readonly string[], start: number): void {
  let x = -BOARD_SIDE - BOARD_W;
  const end = PITCH_W + BOARD_SIDE + BOARD_W;
  for (let i = start; x < end; i++) {
    const [panel, ink] = PANELS[i % PANELS.length];
    const word = i % 2 === 0 ? words[(i / 2) % words.length] : null;
    const w = Math.min(end - x, word ? textWidth(word) + 25 : 40);
    fill(ctx, x, y, w, BOARD_H, panel);
    if (word && w >= textWidth(word) + 4) {
      boardBall(ctx, x + 4, y + 2);
      drawText(ctx, word, x + 15, y + 2, { color: ink });
    } else if (!word) {
      // Chevrons pointing at the goal, from whichever side of it they are on.
      const flip = x + w / 2 > CENTRE_X;
      for (let c = 0; c + 9 <= w; c += 8) {
        for (let row = 0; row < 7; row++) {
          const lean = 3 - Math.abs(row - 3);
          fill(ctx, x + c + 2 + (flip ? 3 - lean : lean), y + 2 + row, 3, 1, ink);
        }
      }
    }
    fill(ctx, x + w - 1, y, 1, BOARD_H, PALETTE.concreteDeep);
    x += w;
  }
  fill(ctx, -BOARD_SIDE - BOARD_W, y, PITCH_W + (BOARD_SIDE + BOARD_W) * 2, 1, PALETTE.white);
  fill(ctx, -BOARD_SIDE - BOARD_W, y + BOARD_H, PITCH_W + (BOARD_SIDE + BOARD_W) * 2, 2, PALETTE.grassShade);
}

/**
 * The boards at the near end face the pitch, so what the camera gets is their
 * backs: bare panels on a rail, battened, propped and weighted, with the
 * colour of each one's face showing only along its top edge.
 */
function paintBoardBacks(ctx: Ctx, y: number): void {
  const x0 = -BOARD_SIDE - BOARD_W;
  const end = PITCH_W + BOARD_SIDE + BOARD_W;
  for (let i = 0, x = x0; x < end; i++, x += 44) {
    const w = Math.min(44, end - x);
    fill(ctx, x, y, w, BOARD_H, i % 2 ? PALETTE.concreteDark : PALETTE.concrete);
    fill(ctx, x, y, w, 1, PALETTE.white);
    fill(ctx, x, y + 1, w, 1, PANELS[i % PANELS.length][0]);
    // The two rails, each with its own thin shadow.
    for (const rail of [4, 8]) {
      fill(ctx, x, y + rail, w, 1, PALETTE.steel);
      fill(ctx, x, y + rail + 1, w, 1, PALETTE.concreteDeep);
    }
    fill(ctx, x + w - 1, y + 1, 1, BOARD_H - 1, PALETTE.concreteDeep);
    for (const at of [9, 31]) {
      if (at + 6 > w) continue;
      // A prop splayed back to a sandbag on the cinders.
      fill(ctx, x + at, y + 2, 2, BOARD_H - 2, PALETTE.steel);
      fill(ctx, x + at + 2, y + 5, 1, BOARD_H - 5, PALETTE.concreteDeep);
      fill(ctx, x + at - 2, y + BOARD_H - 2, 6, 3, PALETTE.black);
      fill(ctx, x + at - 1, y + BOARD_H - 2, 4, 2, i % 3 ? PALETTE.boardGold : PALETTE.concrete);
    }
  }
  fill(ctx, x0, y + BOARD_H, end - x0, 1, PALETTE.grassShade);
}

/** The side boards are seen from above, edge on: a run of coloured tops. */
function paintSideBoards(ctx: Ctx, x: number): void {
  for (let i = 0, y = -BOARD_END; y < PITCH_L + BOARD_END; i++, y += 36) {
    const [panel, ink] = PANELS[i % PANELS.length];
    const h = Math.min(36, PITCH_L + BOARD_END - y);
    fill(ctx, x, y, BOARD_W, h, panel);
    // A slanting stripe is the one motif that still reads end on.
    for (let s = 3; s + 8 < h; s += 9) for (let c = 0; c < BOARD_W; c++) fill(ctx, x + c, y + s + c, 1, 4, ink);
    fill(ctx, x, y + h - 1, BOARD_W, 1, PALETTE.concreteDeep);
  }
  fill(ctx, x + BOARD_W, -BOARD_END, 2, PITCH_L + BOARD_END * 2, PALETTE.grassShade);
}

/** A man from the sprite sheet, feet at (x, y), with his shadow. */
function man(ctx: Ctx, sheet: SpriteSheet, strip: Strip, look: number, f: Frame, x: number, y: number): void {
  ctx.drawImage(sheet.shadow(f), x - FOOT_X, y - FOOT_Y);
  ctx.drawImage(sheet.outfield(strip).figure(look, -1, f), x - FOOT_X, y - FOOT_Y);
}

/** How much of the touchline a dugout takes up. */
const DUGOUT = 56;

/** A dugout: a bench of substitutes under a perspex hood. */
function paintDugout(ctx: Ctx, y: number, team: Team, sheet: SpriteSheet): void {
  const x = -38;
  fill(ctx, x, y - 9, 28, DUGOUT + 12, PALETTE.outline);
  fill(ctx, x + 1, y - 8, 26, DUGOUT + 10, PALETTE.concrete);
  fill(ctx, x + 1, y + DUGOUT - 1, 26, 3, PALETTE.concreteDark);
  fill(ctx, x + 1, y - 8, 9, DUGOUT + 7, PALETTE.concreteDeep);
  // The bench, along the back.
  fill(ctx, x + 6, y, 6, DUGOUT - 5, PALETTE.goldDark);
  fill(ctx, x + 11, y, 1, DUGOUT - 5, PALETTE.gold);
  const suit = { sleeve: team.trim, trousers: PALETTE.concreteDeep };
  for (let i = 0; i < 3; i++) {
    const on: Strip =
      i === 1
        ? { primary: PALETTE.camera, trim: PALETTE.camera, sleeve: PALETTE.camera, trousers: PALETTE.camera }
        : { primary: team.primary, trim: team.trim, ...suit };
    const my = y + 14 + i * 18;
    // On concrete under a roof, so his shade is grey and short.
    fill(ctx, x + 11, my - 1, 13, 3, PALETTE.concreteDark);
    fill(ctx, x + 13, my + 2, 9, 1, PALETTE.concreteDark);
    ctx.drawImage(sheet.outfield(on).figure((i * 3 + team.speed) % 7, -1, { do: 'sit', facing: 4 }), x + 13 - FOOT_X, my - FOOT_Y);
  }
  // The hood, over the back of it: blue perspex on ribs, its lip catching the light.
  fill(ctx, x + 1, y - 8, 7, DUGOUT + 10, PALETTE.sky);
  for (let r = 0; r < DUGOUT + 10; r++) {
    const pane = r % 18;
    if (pane > 3 && pane < 9) fill(ctx, x + 1 + Math.max(0, 7 - pane), y - 8 + r, 3, 1, PALETTE.skyLow);
    if (pane === 0) fill(ctx, x + 1, y - 8 + r, 7, 1, PALETTE.steel);
  }
  fill(ctx, x + 7, y - 8, 1, DUGOUT + 10, PALETTE.white);
  fill(ctx, x + 8, y - 8, 1, DUGOUT + 10, PALETTE.outline);
}

/** Where the photographers sit, along the goal line either side of the net. */
const SNAPPERS = [22, 40, 84, 100, 246, 283, 300];

function paintSnapper(ctx: Ctx, sheet: SpriteSheet, x: number, y: number, i: number, back: boolean): void {
  const bib = i % 3 === 0 ? PALETTE.boardGold : i % 3 === 1 ? PALETTE.menuBar : PALETTE.sky;
  const turn = x < CENTRE_X ? 1 : -1;
  const strip = { primary: bib, trim: PALETTE.concreteDeep, sleeve: PALETTE.concreteDeep, trousers: PALETTE.concreteDeep };
  man(ctx, sheet, strip, (i * 2 + 1) % 7, { do: 'snap', facing: back ? turn : 8 - turn }, x, y);
  if (back) return;
  // The long lens, on the mouth of the goal.
  fill(ctx, x + turn * 2 - 2, y - 12, 5, 5, PALETTE.outline);
  fill(ctx, x + turn * 3 - 1, y - 11, 3, 3, PALETTE.concreteDark);
  fill(ctx, x + turn * 3, y - 10, 1, 1, PALETTE.glass);
}

function paintSurrounds(ctx: Ctx, teams: readonly [Team, Team], text: BoardText, sheet: SpriteSheet): void {
  // Cinder track between the grass and the boards, on all four sides.
  fill(ctx, -BOARD_SIDE + 1, -BOARD_END, 4, PITCH_L + BOARD_END * 2, PALETTE.grassShade);
  const words = [text.wordmark, teams[0].name, text.goal, teams[1].name];
  paintBoards(ctx, -BOARD_END - BOARD_H, words, 0);
  paintBoardBacks(ctx, PITCH_L + BOARD_END);
  paintSideBoards(ctx, -BOARD_SIDE - BOARD_W);
  paintSideBoards(ctx, PITCH_W + BOARD_SIDE);
  paintDugout(ctx, CENTRE_Y - 76, teams[0], sheet);
  paintDugout(ctx, CENTRE_Y + 24, teams[1], sheet);
  // Ticker tape blown off the terraces, thickest behind the goals.
  for (let i = 0; i < 150; i++) {
    const end = hash01(i, 51) < 0.5 ? 0 : 1;
    const y = hash01(i, 53) ** 2 * 26;
    const x = Math.floor(hash01(i, 57) * PITCH_W);
    const colour = i % 4 === 0 ? PALETTE.skyLow : PALETTE.white;
    fill(ctx, x, Math.floor(end ? PITCH_L + 18 - y : y - 18), 1 + (i % 2), 1, colour);
  }
  SNAPPERS.forEach((x, i) => {
    paintSnapper(ctx, sheet, x, -8 + (i % 3), i, false);
    paintSnapper(ctx, sheet, x + 4, PITCH_L + 18 - (i % 3), i + 5, true);
  });
}

/* ------------------------------------------------------------------ */
/* the ground                                                          */

/** What the living parts of the ground react to this frame. */
export interface GroundMood {
  /** Decoration's own clock; a stopped one is reduced motion. */
  clock: number;
  /** The side celebrating a goal, or null. */
  scorer: Side | null;
  /** How close play is to a goal, 0..1. */
  tension: number;
}

export interface Ground {
  /** Blit the pitch and bring the crowd in view to life. */
  draw(ctx: Ctx, camera: Camera, view: View, mood: GroundMood): void;
  /** The flags over the stands, the corner flags and the flashes. */
  drawFlags(ctx: Ctx, camera: Camera, view: View, mood: GroundMood): void;
}

/** Where supporters fly their side's flag, and how tall the pole is. */
const STANDARDS: ReadonlyArray<readonly [number, number, Side]> = [
  [40, -62, 0],
  [104, -58, 0],
  [226, -60, 1],
  [290, -63, 1],
  [52, PITCH_L + 38, 0],
  [240, PITCH_L + 40, 1],
  [-40, 90, 0],
  [-40, 400, 0],
  [PITCH_W + 20, 120, 1],
  [PITCH_W + 20, 372, 1]
];

export function createGround(teams: readonly [Team, Team], text: BoardText, sheet: SpriteSheet): Ground {
  const seats = seating();
  const world = (paint: (ctx: Ctx) => void): StaticLayer => {
    const layer = createStaticLayer(LAYER_W, LAYER_H, target => {
      target.translate(EDGE, EDGE);
      paint(target);
    });
    // The framebuffer is already one device pixel per world unit, so the bake
    // is 1x: no dpr scaling, which is what keeps the pixels aligned.
    layer.rebuild(1);
    return layer;
  };
  const still = world(ctx => {
    paintTurf(ctx);
    paintTerrace(ctx);
    for (const seat of seats) paintFan(ctx, seat.x, seat.y - 3, seat, false, teams);
    paintParapet(ctx);
    paintMarkings(ctx);
    paintGoalShadow(ctx, 0, -1);
    paintGoalShadow(ctx, PITCH_L, 1);
    paintSurrounds(ctx, teams, text, sheet);
  });
  /** The same people on their feet, each wanted one baked the first time. */
  const standing = new Map<number, HTMLCanvasElement>();
  function onHisFeet(seat: Seat): HTMLCanvasElement {
    const dim = seat.row > 3 ? 2 : seat.row > 1 ? 1 : 0;
    const key = ((LOOKS_AT.indexOf(seat.look) * 3 + dim) * 2 + seat.side) * PEOPLE + seat.who;
    let found = standing.get(key);
    if (!found) {
      found = bake(SEAT_W, FAN_H, c => paintFan(c, 0, 0, seat, true, teams));
      standing.set(key, found);
    }
    return found;
  }
  /** Only the seats a camera can ever show, and none behind a dugout. */
  const inShot = seats.filter(
    ({ x, y }) =>
      x > -46 &&
      x < PITCH_W + 42 &&
      y > -68 &&
      y < PITCH_L + 66 &&
      !(x > -44 && x < -10 && Math.abs(y - CENTRE_Y + 1) < 90)
  );

  return {
    draw(ctx, camera, view, { clock, scorer, tension }) {
      ctx.save();
      ctx.translate(-EDGE - camera.x, -EDGE - camera.y);
      still.draw(ctx);
      ctx.restore();
      // A wave runs along the stands every so often when nothing else is on.
      const wave = (clock * 90) % 2600;
      for (const seat of inShot) {
        const { x, y, h, side } = seat;
        const sx = x - camera.x;
        const sy = y - camera.y;
        if (sx <= -SEAT_W || sx >= view.w || sy <= -SEAT_H || sy >= view.h) continue;
        const up =
          scorer !== null
            ? scorer === side && Math.floor(clock * 7 + h * 6) % 3 !== 0
            : h < 0.02 + tension * 0.3
              ? Math.floor(clock * 2 + h * 90) % 3 === 0
              : Math.abs(x + y * 0.4 - wave) < 16;
        if (up) ctx.drawImage(onHisFeet(seat), sx, sy - 3);
      }
    },

    drawFlags(ctx, camera, view, { clock, scorer }) {
      for (const [x, y, side] of STANDARDS) {
        const sx = x - camera.x;
        const sy = y - camera.y;
        if (sx < -30 || sx > view.w + 6 || sy < -26 || sy > view.h + 6) continue;
        flyFlag(ctx, teams[side].code, sx, sy, scorer === side ? clock * 2 : clock, 22);
      }
      for (const [cx, cy] of CORNERS) {
        const sx = cx - camera.x + (cx === 0 ? 0 : -1);
        const sy = cy - camera.y;
        if (sx < -10 || sx > view.w + 10 || sy < -4 || sy > view.h + 16) continue;
        ctx.drawImage(cornerFlag(Math.floor(clock * 6) % 3), sx - 1, sy - 13);
      }
    }
  };
}

const cornerFlags: HTMLCanvasElement[] = [];

function cornerFlag(beat: number): HTMLCanvasElement {
  cornerFlags[beat] ??= bake(11, 16, ctx => {
    fill(ctx, 3, 14, 7, 2, PALETTE.figureShadow);
    fill(ctx, 0, 0, 3, 15, PALETTE.outline);
    fill(ctx, 1, 0, 1, 14, PALETTE.boardGold);
    for (let i = 0; i < 6; i++) {
      const wave = i > 1 ? Math.round(Math.sin(i + beat * 2.1)) : 0;
      const h = 7 - i;
      fill(ctx, 2 + i, wave, 1, h, i === 5 ? PALETTE.titleRuleDark : PALETTE.flag);
    }
  });
  return cornerFlags[beat];
}

/** Flashbulbs along the goal line behind a goal, for a moment after it. */
export function drawFlashes(ctx: Ctx, camera: Camera, atTop: boolean, clock: number): void {
  SNAPPERS.forEach((x, i) => {
    if (Math.floor(clock * 12 + hash01(i, 61) * 9) % 5 !== 0) return;
    const sx = Math.round(x + (atTop ? 3 : 7) - camera.x);
    const sy = Math.round((atTop ? -20 : PITCH_L + 6) - camera.y);
    fill(ctx, sx - 4, sy, 9, 1, PALETTE.white);
    fill(ctx, sx, sy - 4, 1, 9, PALETTE.white);
    fill(ctx, sx - 1, sy - 1, 3, 3, PALETTE.white);
  });
}

/* ------------------------------------------------------------------ */
/* goals                                                               */

/** A ball in the net: where it hit, how high, and how far it is pushed out. */
export interface Bulge {
  x: number;
  z: number;
  depth: number;
}

const POST = 3;
/** The bar's height on screen, and how far back the net hangs from it. */
const BAR = Math.round(GOAL_HEIGHT * RISE);
const ROOF = 6;
/** Room round a goal's picture: beside the posts, over the roof, below the line. */
const GOAL_PAD = 14;
const GOAL_W = GOAL_HALF * 2 + GOAL_PAD * 2;
const GOAL_TALL = BAR + ROOF + GOAL_DEPTH + 26;
/** The goal line inside that picture. */
const GOAL_LINE = BAR + ROOF + 10;

/** A one-pixel line, stepped by hand so that it never blends. */
function cord(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, colour: string): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  ctx.fillStyle = colour;
  for (let i = 0; i <= n; i++) {
    ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
  }
}

/**
 * One goal in a picture of its own. The far one is seen through its mouth,
 * with the net hanging behind; the near one from behind, through the net. The
 * netting is a sheet of points, along the goal and down from the bar to the
 * ground peg, so a ball in it pushes every cord near it.
 */
function paintGoal(ctx: Ctx, atTop: boolean, bulge: Bulge | null): void {
  const out = atTop ? -1 : 1;
  const left = GOAL_PAD;
  const wide = GOAL_HALF * 2;
  /** A point of the net: `u` along it, `v` 0 at the bar, 1 at the roof's edge, 2 on the ground. */
  const at = (u: number, v: number): readonly [number, number] => {
    const depth = v < 1 ? ROOF * v : ROOF + (GOAL_DEPTH - ROOF) * (v - 1);
    const high = v < 1 ? BAR : BAR * (2 - v);
    // The far net draws in towards its pegs and the near one leans out to us.
    const lean = (depth / GOAL_DEPTH) * (atTop ? 4 : -2);
    let x = left + u * wide + lean * (1 - 2 * u);
    let y = GOAL_LINE + out * depth - high;
    // Cloth hangs: a little slack between the cords that hold it up.
    if (v > 1) y += Math.sin(u * Math.PI * 6) ** 2 * (2 - v) * 1.2;
    if (bulge) {
      const dx = left + u * wide - bulge.x;
      const dz = high - bulge.z * RISE - 3;
      const give = Math.max(0, 1 - Math.hypot(dx / 24, dz / 20)) ** 0.8 * bulge.depth;
      y += out * give;
      x += (dx / 24) * give * 0.4;
    }
    return [x, y];
  };
  const run = (u0: number, v0: number, u1: number, v1: number, steps: number, colour: string) => {
    let [px, py] = at(u0, v0);
    for (let i = 1; i <= steps; i++) {
      const [x, y] = at(u0 + ((u1 - u0) * i) / steps, v0 + ((v1 - v0) * i) / steps);
      cord(ctx, px, py, x, y, colour);
      px = x;
      py = y;
    }
  };
  const net = () => {
    // The near net hangs between us and the goalmouth, so it is a wide mesh.
    const across = atTop ? 21 : 11;
    for (let i = 0; i <= across; i++) run(i / across, 0, i / across, 2, 9, PALETTE.netShade);
    for (let v = 0.5; v < 2; v += v < 1 ? 0.5 : atTop ? 0.125 : 0.25) run(0, v, 1, v, 21, v === 1 && atTop ? PALETTE.white : PALETTE.netShade);
    // The side panels, from each post back to its peg.
    for (const u of [0, 1]) {
      const px = left + u * wide;
      for (let k = 1; k < 6; k++) {
        const [bx, by] = at(u, 1 + k / 6);
        cord(ctx, px, GOAL_LINE - BAR * (1 - k / 6), bx, by, PALETTE.netCord);
      }
      const [tx, ty] = at(u, 1);
      const [gx, gy] = at(u, 2);
      cord(ctx, px, GOAL_LINE - BAR, tx, ty, PALETTE.white);
      cord(ctx, tx, ty, gx, gy, PALETTE.white);
    }
    // The frame on the ground, and the turf it darkens.
    const [ax, ay] = at(0, 2);
    const [bx] = at(1, 2);
    fill(ctx, ax, ay + 1, bx - ax + 1, 1, PALETTE.castShadow);
    fill(ctx, ax, ay - 1, bx - ax + 1, 2, PALETTE.goalFrame);
  };
  const frame = () => {
    // Tubes lit from the left and above, inside a dark line.
    for (const x of [left - POST, left + wide]) {
      fill(ctx, x - 1, GOAL_LINE - BAR - 1, POST + 2, BAR + 3, PALETTE.outline);
      fill(ctx, x, GOAL_LINE - BAR, POST, BAR + 1, PALETTE.white);
      fill(ctx, x + POST - 1, GOAL_LINE - BAR + POST, 1, BAR - POST + 1, PALETTE.netShade);
    }
    fill(ctx, left - POST - 1, GOAL_LINE - BAR - 1, wide + POST * 2 + 2, POST + 2, PALETTE.outline);
    fill(ctx, left - POST, GOAL_LINE - BAR, wide + POST * 2, POST, PALETTE.white);
    fill(ctx, left - POST + 1, GOAL_LINE - BAR + POST - 1, wide + POST * 2 - 1, 1, PALETTE.netShade);
  };
  net();
  frame();
}

const goalPictures = new Map<boolean, HTMLCanvasElement>();

/**
 * One goal, `atTop` or at the foot of the pitch. A still net is one picture;
 * one with a ball in it is redrawn for as long as it swings.
 */
export function drawGoal(ctx: Ctx, camera: Camera, view: View, atTop: boolean, bulge: Bulge | null): void {
  const x = GOAL_LEFT - GOAL_PAD - camera.x;
  const y = (atTop ? 0 : PITCH_L) - GOAL_LINE - camera.y;
  if (y > view.h || y + GOAL_TALL < 0) return;
  if (bulge) {
    ctx.save();
    ctx.translate(x, y);
    paintGoal(ctx, atTop, { ...bulge, x: bulge.x - GOAL_LEFT + GOAL_PAD });
    ctx.restore();
    return;
  }
  let still = goalPictures.get(atTop);
  if (!still) {
    still = bake(GOAL_W, GOAL_TALL, c => paintGoal(c, atTop, null));
    goalPictures.set(atTop, still);
  }
  ctx.drawImage(still, x, y);
}

/** What a goal throws on the grass, to the right of it like every other shadow. */
function paintGoalShadow(ctx: Ctx, goalY: number, out: 1 | -1): void {
  const reach = Math.round(BAR * SHADE_X);
  const c = PALETTE.castShadow;
  for (const x of [GOAL_LEFT - POST, GOAL_RIGHT]) {
    for (let i = 0; i <= reach; i++) fill(ctx, x + i, goalY + Math.round(i * 0.25), POST, 1, c);
  }
  fill(ctx, GOAL_LEFT - POST + reach, goalY + Math.round(reach * 0.25), GOAL_HALF * 2 + POST * 2, 2, c);
  // The net's own: one pixel in four, thinner than a man's.
  for (let d = 0; d < GOAL_DEPTH + 2; d++) {
    const y = goalY + out * d + (out < 0 ? -1 : 0);
    for (let x = GOAL_LEFT + (d % 2) * 2; x < GOAL_RIGHT + reach; x += 4) fill(ctx, x, y, 2, 1, c);
  }
}

/* ------------------------------------------------------------------ */
/* a stand on its own                                                  */

export interface StandPanel {
  /** Draw the stand at (x, y); `lively` is the share of it on its feet. */
  draw(ctx: Ctx, x: number, y: number, clock: number, lively: number): void;
}

/** Pictures in a menu stand's cheer. */
const BEATS = 4;

/** A stand seen face on, for the screens that are not the pitch. */
export function createStandPanel(w: number, h: number, teams: readonly [Team, Team]): StandPanel {
  const seats: Seat[] = [];
  for (let row = 0; row * SEAT_H < h; row++) {
    for (let x = -(row % 2) * 3; x < w; x += SEAT_W) {
      if (isAisle(x + 40)) continue;
      const i = seats.length;
      seats.push({
        x,
        y: row * SEAT_H,
        h: hash01(i, 71),
        side: (x - w / 2) / 60 + (hash01(i, 73) - 0.5) < 0 ? 0 : 1,
        look: 'south',
        row: Math.max(0, Math.floor(h / SEAT_H) - 1 - row),
        who: Math.floor(hash01(i, 79) * PEOPLE)
      });
    }
  }
  /**
   * Whole pictures rather than seats: a panel is face on and all in shot, so
   * four beats of each mood it is asked for are composed once and then every
   * frame is a single copy.
   */
  const beats = new Map<string, HTMLCanvasElement>();
  return {
    draw(ctx, x, y, clock, lively) {
      const beat = lively > 0 ? Math.floor(clock * 6) % BEATS : 0;
      const key = `${lively}/${beat}`;
      let scene = beats.get(key);
      if (!scene) {
        scene = bake(w, h, c => {
          fill(c, 0, 0, w, h, PALETTE.night);
          for (let gx = 0; gx < w; gx++) {
            if (isAisle(gx + 40)) for (let i = 0; i < h; i += 3) fill(c, gx, i, 1, 3, (i / 3) % 2 ? PALETTE.concreteDark : PALETTE.concreteDeep);
          }
          for (const seat of seats) {
            const own = Math.floor(seat.h * 997) % BEATS;
            paintFan(c, seat.x, seat.y - 3, seat, seat.h < lively && (own + beat) % BEATS < 2, teams);
          }
        });
        beats.set(key, scene);
      }
      ctx.drawImage(scene, x, y);
    }
  };
}
