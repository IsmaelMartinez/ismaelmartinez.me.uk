/**
 * The ground the match is played in: the turf, the goals, and everything that
 * stands round them.
 *
 * The bowl never changes during a match, so it is painted once into a
 * world-sized layer. A second bake holds the same crowd on its feet with its
 * arms up, and the living stand is a matter of copying one spectator's cell at
 * a time from it: `drawCrowd` decides who is up from the state of play, and a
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
  GOAL_LEFT,
  GOAL_RIGHT,
  PENALTY_SPOT,
  PITCH_L,
  PITCH_W,
  SIX_DEPTH,
  SIX_HALF,
  VIEW_H,
  VIEW_W,
  type Camera,
  type Side
} from './pitch';
import { drawText, textWidth } from './font';
import { flyFlag } from './flags';
import { CROWD_COLOURS, PALETTE, bake, foldOf } from './sprites';
import type { Team } from './teams';

type Ctx = CanvasRenderingContext2D;

/** How much of the bowl is painted outside the lines. */
export const EDGE = 64;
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

/** One spectator's cell. */
const SEAT_W = 6;
const SEAT_H = 7;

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

function paintTurf(ctx: Ctx): void {
  for (let y = -EDGE; y < PITCH_L + EDGE; y += BAND) {
    const light = Math.abs(Math.floor(y / BAND)) % 2 === 0;
    fill(ctx, -EDGE, y, LAYER_W, BAND, light ? PALETTE.grassLight : PALETTE.grass);
  }
  // `y` above starts off the band grid, so lay the pitch itself on it exactly.
  for (let band = -1; band <= PITCH_L / BAND; band++) {
    fill(ctx, -EDGE, band * BAND, LAYER_W, BAND, band % 2 === 0 ? PALETTE.grass : PALETTE.grassLight);
    // The mower's edge: a row of the other green in every second pixel.
    ctx.fillStyle = band % 2 === 0 ? PALETTE.grassLight : PALETTE.grass;
    for (let x = -EDGE; x < PITCH_W + EDGE; x += 2) ctx.fillRect(x, band * BAND, 1, 1);
  }
  for (let y = -30; y < PITCH_L + 30; y++) {
    for (let x = -20; x < PITCH_W + 20; x++) {
      const i = (y + 40) * 400 + x;
      let bare = 0;
      for (const [cx, cy, rx, ry, depth] of WEAR) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d < 1) bare = Math.max(bare, depth * (1 - d));
      }
      const roll = hash01(i, 3);
      if (bare > 0 && roll < bare) {
        fill(ctx, x, y, 1, 1, roll < bare * 0.35 ? PALETTE.grassMud : PALETTE.grassWorn);
        continue;
      }
      const light = Math.floor(y / BAND) % 2 !== 0;
      // Blades, two pixels tall, a shade off whichever band they stand in.
      if (roll > 0.985) fill(ctx, x, y, 1, 2, light ? PALETTE.grass : PALETTE.grassLight);
      else if (roll > 0.976) fill(ctx, x, y, 1, 2, light ? PALETTE.grass : PALETTE.grassShade);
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
}

/** Every seat in the bowl, in rows behind the goals and files along the sides. */
function seating(): Seat[] {
  const seats: Seat[] = [];
  const add = (x: number, y: number) => {
    const i = seats.length;
    seats.push({ x, y, h: hash01(i, 11), side: x < CENTRE_X ? 0 : 1 });
  };
  const rows = Math.ceil((EDGE - STAND_END) / SEAT_H);
  for (let row = rows - 1; row >= 0; row--) {
    for (let x = -EDGE + (row % 2) * 3; x < PITCH_W + EDGE; x += SEAT_W) {
      add(x, -STAND_END - (row + 1) * SEAT_H);
      add(x, PITCH_L + STAND_END + 1 + row * SEAT_H);
    }
  }
  const files = Math.ceil((EDGE - STAND_SIDE) / SEAT_W);
  for (let y = -STAND_END; y < PITCH_L + STAND_END - 2; y += SEAT_H) {
    for (let file = 0; file < files; file++) {
      add(-STAND_SIDE - (file + 1) * SEAT_W, y);
      add(PITCH_W + STAND_SIDE + file * SEAT_W, y);
    }
  }
  return seats;
}

const SKINS = [PALETTE.skinLight, PALETTE.skinTan, PALETTE.skinBrown, PALETTE.skinPale];
const HAIRS = [PALETTE.hairBlack, PALETTE.hairBrown, PALETTE.hairBlond, PALETTE.hairBlack, PALETTE.hairGrey];

function paintSeat(ctx: Ctx, seat: Seat, index: number, up: boolean, teams: readonly [Team, Team]): void {
  const { x, y, h, side } = seat;
  fill(ctx, x, y, SEAT_W, SEAT_H, PALETTE.concrete);
  fill(ctx, x, y + SEAT_H - 1, SEAT_W, 1, PALETTE.concreteDark);
  // The dugouts and the gangways are the only breaks in a full house.
  if (h > 0.96) {
    fill(ctx, x + 1, y + 3, 4, 3, PALETTE.seat);
    return;
  }
  const roll = hash01(index, 29);
  const team = teams[side];
  const shirt =
    roll < 0.42
      ? team.primary
      : roll < 0.6
        ? team.trim
        : CROWD_COLOURS[Math.floor(hash01(index, 31) * CROWD_COLOURS.length)];
  const skin = SKINS[Math.floor(hash01(index, 37) * SKINS.length)];
  const hair = HAIRS[Math.floor(hash01(index, 41) * HAIRS.length)];
  const back = y > PITCH_L;
  const top = y + (up ? 0 : 1);
  fill(ctx, x, top + 3, 5, 3, shirt);
  fill(ctx, x + 4, top + 3, 1, 3, foldOf(shirt));
  fill(ctx, x + 1, top, 3, 1, hair);
  fill(ctx, x + 1, top + 1, 3, 2, back ? hair : skin);
  if (up) {
    fill(ctx, x, y, 1, 3, skin);
    fill(ctx, x + 4, y, 1, 3, skin);
    fill(ctx, x, y + 2, 1, 2, shirt);
    fill(ctx, x + 4, y + 2, 1, 2, shirt);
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

/** The side boards are seen from above, edge on: a run of coloured tops. */
function paintSideBoards(ctx: Ctx, x: number): void {
  for (let i = 0, y = -BOARD_END; y < PITCH_L + BOARD_END; i++, y += 36) {
    const [panel, ink] = PANELS[i % PANELS.length];
    const h = Math.min(36, PITCH_L + BOARD_END - y);
    fill(ctx, x, y, BOARD_W, h, panel);
    for (let s = 5; s + 4 < h; s += 9) fill(ctx, x + 1, y + s, 3, 4, ink);
    fill(ctx, x, y + h - 1, BOARD_W, 1, PALETTE.concreteDeep);
  }
  fill(ctx, x + BOARD_W, -BOARD_END, 2, PITCH_L + BOARD_END * 2, PALETTE.grassShade);
}

/** A dugout: a glass roof on steel ribs with the bench showing underneath. */
function paintDugout(ctx: Ctx, y: number, team: Team): void {
  const x = -31;
  const h = 46;
  fill(ctx, x - 1, y - 1, 21, h + 2, PALETTE.outline);
  fill(ctx, x, y, 19, h, PALETTE.steel);
  fill(ctx, x, y, 10, h, PALETTE.glass);
  for (let r = 0; r < h; r += 9) {
    fill(ctx, x, y + r, 19, 1, PALETTE.white);
    fill(ctx, x + 2, y + r + 2, 1, 5, PALETTE.white);
  }
  for (let i = 0; i < 5; i++) {
    const py = y + 2 + i * 9;
    fill(ctx, x + 11, py + 1, 5, 5, i === 2 ? PALETTE.camera : team.primary);
    fill(ctx, x + 12, py, 3, 3, SKINS[i % SKINS.length]);
    fill(ctx, x + 12, py, 2, 3, HAIRS[(i + team.speed) % HAIRS.length]);
    fill(ctx, x + 16, py + 2, 2, 3, team.trim);
  }
}

/** Where the photographers sit, along the goal line either side of the net. */
const SNAPPERS = [14, 34, 47, 70, 92, 108, 232, 247, 262, 286, 305, 324];

function paintSnapper(ctx: Ctx, x: number, y: number, i: number, back: boolean): void {
  const bib = i % 3 === 0 ? PALETTE.boardGold : i % 3 === 1 ? PALETTE.boardRed : PALETTE.sky;
  fill(ctx, x - 1, y, 9, 11, PALETTE.outline);
  fill(ctx, x + 1, y - 1, 5, 1, PALETTE.outline);
  fill(ctx, x + 1, y, 5, 2, HAIRS[i % HAIRS.length]);
  fill(ctx, x + 1, y + 2, 5, 2, back ? HAIRS[i % HAIRS.length] : SKINS[i % SKINS.length]);
  fill(ctx, x, y + 4, 7, 4, bib);
  fill(ctx, x, y + 8, 7, 2, PALETTE.steel);
  if (!back) {
    fill(ctx, x + 1, y + 3, 5, 3, PALETTE.camera);
    fill(ctx, x + 2, y + 4, 3, 3, PALETTE.concreteDeep);
    fill(ctx, x + 3, y + 5, 1, 1, PALETTE.white);
  }
}

function paintSurrounds(ctx: Ctx, teams: readonly [Team, Team], text: BoardText): void {
  // Cinder track between the grass and the boards, on all four sides.
  fill(ctx, -BOARD_SIDE + 1, -BOARD_END, 4, PITCH_L + BOARD_END * 2, PALETTE.grassShade);
  const words = [text.wordmark, teams[0].name, text.goal, teams[1].name];
  paintBoards(ctx, -BOARD_END - BOARD_H, words, 0);
  paintBoards(ctx, PITCH_L + BOARD_END, words, 6);
  paintSideBoards(ctx, -BOARD_SIDE - BOARD_W);
  paintSideBoards(ctx, PITCH_W + BOARD_SIDE);
  paintDugout(ctx, CENTRE_Y - 62, teams[0]);
  paintDugout(ctx, CENTRE_Y + 16, teams[1]);
  SNAPPERS.forEach((x, i) => {
    paintSnapper(ctx, x, -16 + (i % 3), i, false);
    paintSnapper(ctx, x + 4, PITCH_L + 6 + (i % 2), i + 5, true);
  });
  // Ticker tape blown off the terraces, thickest behind the goals.
  for (let i = 0; i < 260; i++) {
    const end = hash01(i, 51) < 0.5 ? 0 : 1;
    const y = hash01(i, 53) ** 2 * 26;
    const x = Math.floor(hash01(i, 57) * PITCH_W);
    const colour = i % 4 === 0 ? PALETTE.skyLow : PALETTE.white;
    fill(ctx, x, Math.floor(end ? PITCH_L + 18 - y : y - 18), 1 + (i % 2), 1, colour);
  }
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
  draw(ctx: Ctx, camera: Camera, mood: GroundMood): void;
  /** The flags over the stands, the corner flags and the flashes. */
  drawFlags(ctx: Ctx, camera: Camera, mood: GroundMood): void;
}

/** Where supporters fly their side's flag, and how tall the pole is. */
const STANDARDS: ReadonlyArray<readonly [number, number, Side]> = [
  [40, -58, 0],
  [96, -56, 0],
  [218, -57, 1],
  [286, -59, 1],
  [52, PITCH_L + 34, 0],
  [240, PITCH_L + 36, 1],
  [-36, 90, 0],
  [-36, 400, 0],
  [PITCH_W + 18, 120, 1],
  [PITCH_W + 18, 372, 1]
];

export function createGround(teams: readonly [Team, Team], text: BoardText): Ground {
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
    seats.forEach((seat, i) => paintSeat(ctx, seat, i, false, teams));
    paintSurrounds(ctx, teams, text);
    paintMarkings(ctx);
  });
  const cheering = bake(LAYER_W, LAYER_H, ctx => {
    ctx.translate(EDGE, EDGE);
    seats.forEach((seat, i) => paintSeat(ctx, seat, i, true, teams));
  });
  /** Only the seats a camera can ever show, and none behind a dugout. */
  const inShot = seats.filter(
    ({ x, y }) =>
      x > -40 &&
      x < PITCH_W + 36 &&
      y > -56 &&
      y < PITCH_L + 50 &&
      !(x > -40 && x < -10 && Math.abs(y - CENTRE_Y) < 74)
  );

  return {
    draw(ctx, camera, { clock, scorer, tension }) {
      ctx.save();
      ctx.translate(-EDGE - camera.x, -EDGE - camera.y);
      still.draw(ctx);
      ctx.restore();
      // A wave runs along the stands every so often when nothing else is on.
      const wave = (clock * 90) % 2600;
      for (const { x, y, h, side } of inShot) {
        const sx = x - camera.x;
        const sy = y - camera.y;
        if (sx <= -SEAT_W || sx >= VIEW_W || sy <= -SEAT_H || sy >= VIEW_H) continue;
        const up =
          scorer !== null
            ? scorer === side && Math.floor(clock * 7 + h * 6) % 3 !== 0
            : h < 0.03 + tension * 0.4
              ? Math.floor(clock * 3 + h * 90) % 2 === 0
              : Math.abs(x + y * 0.4 - wave) < 16;
        if (!up || h > 0.96) continue;
        ctx.drawImage(cheering, x + EDGE, y + EDGE, SEAT_W, SEAT_H, sx, sy, SEAT_W, SEAT_H);
      }
    },

    drawFlags(ctx, camera, { clock, scorer }) {
      for (const [x, y, side] of STANDARDS) {
        const sx = x - camera.x;
        const sy = y - camera.y;
        if (sx < -30 || sx > VIEW_W + 6 || sy < -26 || sy > VIEW_H + 6) continue;
        flyFlag(ctx, teams[side].code, sx, sy, scorer === side ? clock * 2 : clock, 22);
      }
      for (const [cx, cy] of CORNERS) {
        const sx = cx - camera.x + (cx === 0 ? 0 : -1);
        const sy = cy - camera.y;
        if (sx < -10 || sx > VIEW_W + 10 || sy < -4 || sy > VIEW_H + 16) continue;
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
    const sy = Math.round((atTop ? -11 : PITCH_L + 7) - camera.y);
    fill(ctx, sx - 4, sy, 9, 1, PALETTE.white);
    fill(ctx, sx, sy - 4, 1, 9, PALETTE.white);
    fill(ctx, sx - 1, sy - 1, 3, 3, PALETTE.white);
  });
}

/* ------------------------------------------------------------------ */
/* goals                                                               */

/** A ball in the net: where it hit and how far the netting is pushed out. */
export interface Bulge {
  x: number;
  depth: number;
}

const POST = 3;

/**
 * One goal, `atTop` or at the foot of the pitch. The netting is drawn rather
 * than baked because it moves: its back line bows out round `bulge` and every
 * cord with it.
 */
export function drawGoal(ctx: Ctx, camera: Camera, atTop: boolean, bulge: Bulge | null): void {
  const line = (atTop ? 0 : PITCH_L) - camera.y;
  const out = atTop ? -1 : 1;
  // Net and shadow reach 26 behind the line, the bar's edge 4 in front of it.
  const near = Math.min(line - out * 4, line + out * 26);
  if (near > VIEW_H || near + 30 < 0) return;
  const x0 = GOAL_LEFT - camera.x;
  const w = GOAL_HALF * 2;
  const give = (x: number) =>
    bulge ? Math.round(bulge.depth * Math.max(0, 1 - Math.abs(x + camera.x - bulge.x) / 26)) : 0;
  const px = (depth: number) => line + (out < 0 ? -depth - 1 : depth);

  // The back of the net on the ground, and the cords.
  for (let x = 0; x <= w; x++) {
    const depth = GOAL_DEPTH + give(x0 + x);
    const cord = x % 4 === 0;
    if (cord) {
      ctx.fillStyle = PALETTE.netShade;
      ctx.fillRect(x0 + x, out < 0 ? line - depth : line, 1, depth);
    }
    ctx.fillStyle = PALETTE.white;
    for (let row = 1; row <= 3; row++) {
      ctx.fillRect(x0 + x, px(Math.round((depth * row) / 4)), 1, 1);
    }
    ctx.fillStyle = PALETTE.goalFrame;
    ctx.fillRect(x0 + x, px(depth), 1, 1);
    ctx.fillStyle = PALETTE.figureShadow;
    ctx.fillRect(x0 + x, px(depth + (out < 0 ? -1 : 1)), 1, 1);
  }

  // Posts and bar: white tube, grey underside, dark edge.
  const barY = out < 0 ? line - POST : line;
  const back = out < 0 ? line - GOAL_DEPTH : line;
  for (const edge of [GOAL_LEFT - POST - camera.x, GOAL_RIGHT - camera.x]) {
    fill(ctx, edge, back, POST, GOAL_DEPTH, PALETTE.netShade);
    fill(ctx, edge + 1, back, 1, GOAL_DEPTH, PALETTE.white);
  }
  fill(ctx, x0 - POST - 1, barY - 1, w + POST * 2 + 2, POST + 2, PALETTE.outline);
  fill(ctx, x0 - POST, barY, w + POST * 2, POST, PALETTE.white);
  fill(ctx, x0 - POST, barY + POST - 1, w + POST * 2, 1, PALETTE.netShade);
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
      const i = seats.length;
      seats.push({ x, y: row * SEAT_H, h: hash01(i, 71), side: x < w / 2 ? 0 : 1 });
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
        scene = bake(w, h, c =>
          seats.forEach((seat, i) => {
            const own = Math.floor(seat.h * 997) % BEATS;
            paintSeat(c, seat, i, seat.h < lively && (own + beat) % BEATS < 2, teams);
          })
        );
        beats.set(key, scene);
      }
      ctx.drawImage(scene, x, y);
    }
  };
}
