/**
 * Level authoring for Critter Rescue.
 *
 * Levels are pure vector descriptions — axis-aligned rects and ramps plus a
 * hatch and an exit — rasterised onto a fresh `TerrainBitmap` at load, so there
 * are no image assets. Each level also carries its spawn count, rescue quota,
 * and the per-skill stock the player gets to spend.
 *
 * The thirty-five levels go strictly from the easiest to the hardest, with no
 * easy one put among hard ones for a rest. How hard a level is, is worked out
 * from its solution (`effort` in tests/games/lemmings-policies.ts: how many
 * skills and taps, how exact they are, whether the crowd dies if left alone,
 * whether a clock runs), and lemmings.test.ts holds the order to it. They fall
 * into four acts, each with its own scenery and tune:
 *
 * - Act I (1-9): one skill at a time, each of the six met once on its own.
 * - Act II (10-18): one skill under a condition or several times over (steel,
 *   three floors, three flights), then the first pairs.
 * - Act III (19-27): pairs with less room for a mistake, the first clocks, and
 *   crowds that march off an edge.
 * - Act IV (28-35): three and four skills, two crowds and the short clocks,
 *   up to the long bridge that closes the campaign.
 *
 * Every level is played to its quota by the headless suite in
 * tests/games/lemmings.test.ts.
 */
import { TerrainBitmap, EARTH, STEEL } from './bitmap';
import type { Skill, Critter } from './critter';
import type { TranslationKey } from '../../i18n/translations';

export const LEVEL_W = 320;
export const LEVEL_H = 200;

// Exit-door footprint (feet must land inside it), and hatch draw width.
export const EXIT_HALF_W = 8;
export const EXIT_H = 22;
export const HATCH_W = 20;

type Shape =
  /** Axis-aligned block; `material: 'steel'` makes it indestructible. */
  | { kind: 'rect'; x: number; y: number; w: number; h: number; material?: 'earth' | 'steel' }
  /** Right triangle; `high` says which side reaches full height `h`. */
  | { kind: 'ramp'; x: number; y: number; w: number; h: number; high: 'left' | 'right' };

export interface Hatch {
  x: number;
  y: number;
  dir: 1 | -1;
}

export interface LevelDef {
  /** What the level is called here and in the tests, which find it by this rather than by its place. */
  id: string;
  shapes: Shape[];
  /** Trapdoor: critters spawn here (as fallers) facing `dir`. */
  hatch: Hatch;
  /** Optional second trapdoor: spawns alternate between the two hatches. */
  hatch2?: Hatch;
  /** Rescue door: feet reaching here are saved. `y` is the floor surface. */
  exit: { x: number; y: number };
  spawnCount: number;
  needed: number;
  /**
   * Per-skill allowance the player gets to spend. The five terrain/hold skills
   * are authored per level; `bomber` (the pick-one blast) is normally left out
   * and granted a universal reserve at load — the single-critter counterpart to
   * the always-available nuke — but a level may set its own count to override it.
   */
  stock: Partial<Record<Skill, number>>;
  /**
   * Par time in simulation ticks (60/s) for the speed bonus: clearing the
   * level faster than this earns points on a sliding scale (see score.ts).
   * Tuned generously — roughly the time a first clear at the default release
   * rate takes, so a decisive replay always beats it.
   */
  par: number;
  /**
   * Optional hard clock in simulation ticks (60/s): when it runs out the level
   * ends immediately with whatever has been rescued so far. Between a sixth
   * and three quarters more than the solution takes with the release slider
   * untouched: enough to win without cranking it, not enough to stand about.
   *
   * A level without one runs under no clock at all, not a hidden fallback:
   * every countdown a level runs under is on screen. A level whose crowd can no
   * longer reach the exit therefore never ends by itself — the player ends it
   * with the Nuke button, which stall.ts explains and the HUD points at.
   */
  timeLimit?: number;
  /**
   * Optional one-line nudge shown under the field while the level plays. The
   * value is an i18n key (resolved in `translations.ts`), not raw text, so the
   * level layer stays locale-agnostic; the page hands the resolved strings to
   * the game via `data-t-hint<index>` attributes. Typed as `TranslationKey`
   * (the English table's keys) so a typo fails the build; the locale-parity
   * test guarantees the same key exists in every locale. Given to the trickier
   * later levels whose skill chain isn't obvious at a glance.
   */
  hint?: TranslationKey;
}

function paintShape(bmp: TerrainBitmap, shape: Shape): void {
  if (shape.kind === 'rect') {
    bmp.fillRect(shape.x, shape.y, shape.w, shape.h, shape.material === 'steel' ? STEEL : EARTH);
    return;
  }
  // Ramp: each column is filled from a sloping top down to the base.
  for (let i = 0; i < shape.w; i++) {
    const t = shape.high === 'right' ? (i + 1) / shape.w : (shape.w - i) / shape.w;
    const colH = Math.max(1, Math.round(shape.h * t));
    bmp.fillRect(shape.x + i, shape.y + shape.h - colH, 1, colH);
  }
}

/** Pick-one blasts a level grants when it does not author its own count. */
const DEFAULT_BOMBER_STOCK = 2;

/**
 * The hand a level actually deals: its authored skills, plus the universal
 * bomber reserve for the levels that leave `bomber` out.
 *
 * Shared rather than spelled out at each call site because the reserve is a real
 * move the player has — two blasts they were never charged for — and a headless
 * playthrough that dealt itself a different hand from the browser would be
 * proving a strategy nobody can actually play.
 */
export function levelStock(def: LevelDef): Record<Skill, number> {
  return {
    blocker: def.stock.blocker ?? 0,
    digger: def.stock.digger ?? 0,
    basher: def.stock.basher ?? 0,
    builder: def.stock.builder ?? 0,
    floater: def.stock.floater ?? 0,
    bomber: def.stock.bomber ?? DEFAULT_BOMBER_STOCK
  };
}

/** Every hatch a level spawns from — the primary plus the optional second. */
export function levelHatches(def: LevelDef): Hatch[] {
  return def.hatch2 ? [def.hatch, def.hatch2] : [def.hatch];
}

/** Rasterises a level's shapes onto a fresh bitmap. */
export function buildLevel(def: LevelDef): TerrainBitmap {
  const bmp = new TerrainBitmap(LEVEL_W, LEVEL_H);
  for (const shape of def.shapes) paintShape(bmp, shape);
  return bmp;
}

/**
 * Whether a critter's feet are inside the exit door. `exit.y` is the door's
 * base on the floor, so the opening spans up to `EXIT_H` above it; the small
 * downward slack absorbs pixel rounding without reaching below the floor.
 */
export function atExit(c: Critter, def: LevelDef): boolean {
  return (
    Math.abs(c.x - def.exit.x) <= EXIT_HALF_W &&
    c.y <= def.exit.y + 2 &&
    c.y >= def.exit.y - EXIT_H
  );
}

/**
 * The 0-based index of each act's first level, from the header above: Act II
 * opens on level 10, Act III on 19 and Act IV on 28. Each act has its own score
 * (see music.ts), and only the last two have a tune for a clock running out, so
 * no timed level may stand in the first two.
 */
export const ACT_STARTS: readonly number[] = [0, 9, 18, 27];

/** The 0-based act a 0-based level index belongs to. */
export function actOf(levelIndex: number): number {
  let act = 0;
  while (act + 1 < ACT_STARTS.length && levelIndex >= ACT_STARTS[act + 1]) act++;
  return act;
}

export const LEVELS: LevelDef[] = [
  // First Steps: a flat stroll, so the player meets spawn → exit.
  {
    id: 'first-steps',
    shapes: [{ kind: 'rect', x: 0, y: 160, w: 320, h: 40 }],
    hatch: { x: 30, y: 120, dir: 1 },
    exit: { x: 290, y: 159 },
    spawnCount: 8,
    needed: 4,
    stock: { builder: 2, digger: 1, basher: 1, floater: 2, blocker: 2 },
    par: 2400
  },
  // Double Trouble: the first two-hatch level. A crowd drops in from each
  // side of the field and both march toward one shared door in the middle —
  // a walk-only breather that teaches the alternating spawns.
  {
    id: 'double-trouble',
    shapes: [
      { kind: 'rect', x: 0, y: 160, w: 320, h: 40 },
      { kind: 'rect', x: 0, y: 120, w: 6, h: 40 },
      { kind: 'rect', x: 314, y: 120, w: 6, h: 40 }
    ],
    hatch: { x: 34, y: 120, dir: 1 },
    hatch2: { x: 286, y: 120, dir: -1 },
    exit: { x: 160, y: 159 },
    spawnCount: 12,
    needed: 6,
    stock: { blocker: 2, floater: 2 },
    par: 2400,
    hint: 'fun.lemmings.hint.doubleTrouble'
  },
  // Dig Down: a sealed upper hall over a lower one; a digger opens the
  // floor so the crowd drops through to the exit below.
  {
    id: 'dig-down',
    shapes: [
      { kind: 'rect', x: 0, y: 120, w: 320, h: 24 },
      { kind: 'rect', x: 0, y: 86, w: 8, h: 58 },
      { kind: 'rect', x: 312, y: 86, w: 8, h: 58 },
      { kind: 'rect', x: 0, y: 180, w: 320, h: 20 },
      { kind: 'rect', x: 0, y: 160, w: 6, h: 40 },
      { kind: 'rect', x: 314, y: 160, w: 6, h: 40 }
    ],
    hatch: { x: 160, y: 80, dir: 1 },
    exit: { x: 160, y: 179 },
    spawnCount: 10,
    needed: 4,
    stock: { digger: 3, blocker: 2 },
    par: 3000
  },
  // Over the Wall: a pillar too tall to climb; bash straight through it.
  {
    id: 'over-the-wall',
    shapes: [
      { kind: 'rect', x: 0, y: 160, w: 320, h: 40 },
      { kind: 'rect', x: 0, y: 120, w: 6, h: 40 },
      { kind: 'rect', x: 150, y: 100, w: 16, h: 60 }
    ],
    hatch: { x: 30, y: 120, dir: 1 },
    exit: { x: 292, y: 159 },
    spawnCount: 10,
    needed: 5,
    stock: { basher: 3, blocker: 2, builder: 2 },
    par: 3000
  },
  // Thin Ice: no spade in the hand, but the floor is so thin that one bomber's
  // crater goes right through it.
  {
    id: 'thin-ice',
    shapes: [
      { kind: 'rect', x: 0, y: 116, w: 320, h: 3 },
      { kind: 'rect', x: 0, y: 84, w: 6, h: 32 },
      { kind: 'rect', x: 314, y: 84, w: 6, h: 32 },
      { kind: 'rect', x: 0, y: 166, w: 320, h: 34 },
      { kind: 'rect', x: 0, y: 134, w: 6, h: 32 },
      { kind: 'rect', x: 314, y: 134, w: 6, h: 32 }
    ],
    hatch: { x: 60, y: 76, dir: 1 },
    exit: { x: 270, y: 165 },
    spawnCount: 10,
    needed: 6,
    stock: { bomber: 4, blocker: 2 },
    par: 2400,
    hint: 'fun.lemmings.hint.thinIce'
  },
  // Traffic Duty: the crowd marches away from the door and off a cliff. One
  // blocker, stood anywhere on the way, turns everybody round.
  {
    id: 'traffic-duty',
    shapes: [
      { kind: 'rect', x: 0, y: 160, w: 230, h: 40 },
      { kind: 'rect', x: 0, y: 120, w: 6, h: 40 }
    ],
    hatch: { x: 120, y: 120, dir: 1 },
    exit: { x: 34, y: 159 },
    spawnCount: 10,
    needed: 6,
    stock: { blocker: 3 },
    par: 1800
  },
  // Step Up: the exit sits on a ledge too tall to climb; build a ramp of
  // treads up to it and the whole crowd follows the staircase home.
  {
    id: 'step-up',
    shapes: [
      { kind: 'rect', x: 0, y: 160, w: 320, h: 40 },
      { kind: 'rect', x: 0, y: 120, w: 8, h: 40 },
      { kind: 'rect', x: 240, y: 148, w: 80, h: 52 }
    ],
    hatch: { x: 30, y: 120, dir: 1 },
    exit: { x: 292, y: 147 },
    spawnCount: 10,
    needed: 4,
    stock: { builder: 4, blocker: 2 },
    par: 3000
  },
  // The Long Drop: a fatal fall from the ledge; pop an umbrella and float.
  {
    id: 'long-drop',
    shapes: [
      { kind: 'rect', x: 0, y: 60, w: 110, h: 8 },
      { kind: 'rect', x: 0, y: 180, w: 320, h: 20 }
    ],
    hatch: { x: 24, y: 24, dir: 1 },
    exit: { x: 296, y: 179 },
    spawnCount: 10,
    needed: 5,
    stock: { floater: 10, blocker: 2, builder: 2 },
    par: 3000
  },
  // Steel Floor: a sealed upper hall like level 4, but most of its floor
  // is riveted steel that shrugs off every spade. Only the strip on the right
  // is still earth — dig there and drop to the exit chamber below.
  {
    id: 'steel-floor',
    shapes: [
      { kind: 'rect', x: 0, y: 120, w: 240, h: 16, material: 'steel' },
      { kind: 'rect', x: 240, y: 120, w: 80, h: 16 },
      { kind: 'rect', x: 0, y: 88, w: 6, h: 32 },
      { kind: 'rect', x: 314, y: 88, w: 6, h: 32 },
      { kind: 'rect', x: 0, y: 180, w: 320, h: 20 },
      { kind: 'rect', x: 0, y: 150, w: 6, h: 30 },
      { kind: 'rect', x: 314, y: 150, w: 6, h: 30 }
    ],
    hatch: { x: 60, y: 80, dir: 1 },
    exit: { x: 40, y: 179 },
    spawnCount: 10,
    needed: 5,
    stock: { digger: 3, blocker: 2 },
    par: 4200,
    hint: 'fun.lemmings.hint.steelFloor'
  },
  // Two Streams: one hatch opens high over a cliff, the other at ground
  // level. The low crowd strolls home; the high crowd needs umbrellas for a
  // drop that would otherwise be fatal.
  {
    id: 'two-streams',
    shapes: [
      { kind: 'rect', x: 0, y: 180, w: 320, h: 20 },
      { kind: 'rect', x: 0, y: 70, w: 80, h: 8 },
      { kind: 'rect', x: 0, y: 40, w: 6, h: 30 },
      { kind: 'rect', x: 314, y: 150, w: 6, h: 30 }
    ],
    hatch: { x: 30, y: 30, dir: 1 },
    hatch2: { x: 286, y: 140, dir: -1 },
    exit: { x: 160, y: 179 },
    spawnCount: 12,
    needed: 8,
    stock: { floater: 8, blocker: 2 },
    par: 4200,
    hint: 'fun.lemmings.hint.twoStreams'
  },
  // Second Wind: the deep breath before the final climb — a calm valley
  // between the timed drop and the gorge relay. The crowd strolls down into
  // the dip; one builder ramps the far bank a full staircase high and the
  // whole crowd climbs out to the door. A single-skill breather, no clock.
  {
    id: 'second-wind',
    shapes: [
      { kind: 'rect', x: 0, y: 148, w: 110, h: 52 }, // left plateau (feet 147)
      { kind: 'rect', x: 110, y: 160, w: 100, h: 40 }, // valley floor (feet 159)
      { kind: 'rect', x: 210, y: 148, w: 110, h: 52 }, // right plateau (exit side)
      { kind: 'rect', x: 0, y: 118, w: 6, h: 30 } // left wall so spawns land on the plateau
    ],
    hatch: { x: 30, y: 118, dir: 1 },
    exit: { x: 292, y: 147 },
    spawnCount: 10,
    needed: 4,
    stock: { builder: 5, blocker: 2, floater: 2 },
    par: 3300,
    hint: 'fun.lemmings.hint.secondWind'
  },
  // Steel Seam: the hall floor is riveted steel bar one earth seam on the
  // left. Spades bounce off the plate, so the only way down is to dig the seam
  // and drop through into the exit chamber below — steel gating the route.
  {
    id: 'steel-seam',
    shapes: [
      { kind: 'rect', x: 0, y: 124, w: 90, h: 14 }, // earth seam (diggable)
      { kind: 'rect', x: 90, y: 124, w: 230, h: 14, material: 'steel' }, // steel floor
      { kind: 'rect', x: 0, y: 92, w: 6, h: 32 }, // upper-left wall
      { kind: 'rect', x: 314, y: 92, w: 6, h: 32 }, // upper-right wall
      { kind: 'rect', x: 0, y: 184, w: 320, h: 16 }, // lower floor (exit chamber)
      { kind: 'rect', x: 0, y: 154, w: 6, h: 30 }, // lower-left wall
      { kind: 'rect', x: 314, y: 154, w: 6, h: 30 } // lower-right wall
    ],
    hatch: { x: 200, y: 84, dir: -1 }, // drop onto the steel, march toward the seam
    exit: { x: 260, y: 183 },
    spawnCount: 10,
    needed: 5,
    stock: { digger: 3, blocker: 2 },
    par: 4200,
    hint: 'fun.lemmings.hint.steelSeam'
  },
  // Over the Steel: a squat steel wall blocks the road. Bashers bounce
  // straight off it, so the only way past is a ramp up and over the top.
  {
    id: 'over-the-steel',
    shapes: [
      { kind: 'rect', x: 0, y: 160, w: 320, h: 40 },
      { kind: 'rect', x: 0, y: 120, w: 6, h: 40 },
      { kind: 'rect', x: 314, y: 120, w: 6, h: 40 },
      { kind: 'rect', x: 150, y: 152, w: 10, h: 8, material: 'steel' }
    ],
    hatch: { x: 30, y: 120, dir: 1 },
    exit: { x: 292, y: 159 },
    spawnCount: 10,
    needed: 5,
    stock: { builder: 3, basher: 2, blocker: 2 },
    par: 3600,
    hint: 'fun.lemmings.hint.overTheSteel'
  },
  // Three Basements: three steel floors, each with a single patch of earth at
  // the far end from the last. Three spades, three shafts, all the way down.
  {
    id: 'three-basements',
    shapes: [
      { kind: 'rect', x: 0, y: 44, w: 230, h: 10, material: 'steel' },
      { kind: 'rect', x: 230, y: 44, w: 84, h: 10 },
      { kind: 'rect', x: 6, y: 92, w: 84, h: 10 },
      { kind: 'rect', x: 90, y: 92, w: 230, h: 10, material: 'steel' },
      { kind: 'rect', x: 0, y: 140, w: 230, h: 10, material: 'steel' },
      { kind: 'rect', x: 230, y: 140, w: 84, h: 10 },
      { kind: 'rect', x: 0, y: 186, w: 320, h: 14 },
      { kind: 'rect', x: 0, y: 14, w: 6, h: 172 },
      { kind: 'rect', x: 314, y: 14, w: 6, h: 172 }
    ],
    hatch: { x: 50, y: 16, dir: 1 },
    exit: { x: 40, y: 185 },
    spawnCount: 10,
    needed: 6,
    stock: { digger: 4, blocker: 2 },
    par: 3600,
    hint: 'fun.lemmings.hint.threeBasements'
  },
  // Three Flights: the door stands three staircases up. One bag of bricks is
  // one flight, and whoever is laying it wants the next before it runs out.
  {
    id: 'three-flights',
    shapes: [
      { kind: 'rect', x: 0, y: 180, w: 320, h: 20 },
      { kind: 'rect', x: 0, y: 140, w: 6, h: 40 },
      { kind: 'rect', x: 230, y: 146, w: 90, h: 34 }
    ],
    hatch: { x: 30, y: 140, dir: 1 },
    exit: { x: 292, y: 145 },
    spawnCount: 10,
    needed: 5,
    stock: { builder: 6, blocker: 2 },
    par: 3000,
    hint: 'fun.lemmings.hint.threeFlights'
  },
  // Cellar Door: the floor over the exit's half is steel, so the way there is
  // down through the earth on the left and then along, through the cellar wall.
  {
    id: 'cellar-door',
    shapes: [
      { kind: 'rect', x: 0, y: 108, w: 180, h: 14 },
      { kind: 'rect', x: 180, y: 108, w: 140, h: 14, material: 'steel' },
      { kind: 'rect', x: 0, y: 76, w: 6, h: 32 },
      { kind: 'rect', x: 314, y: 76, w: 6, h: 32 },
      { kind: 'rect', x: 0, y: 122, w: 6, h: 42 },
      { kind: 'rect', x: 314, y: 122, w: 6, h: 42 },
      { kind: 'rect', x: 200, y: 122, w: 14, h: 42 }, // the cellar wall (bash)
      { kind: 'rect', x: 0, y: 164, w: 320, h: 36 }
    ],
    hatch: { x: 50, y: 70, dir: 1 },
    exit: { x: 288, y: 163 },
    spawnCount: 10,
    needed: 6,
    stock: { digger: 2, basher: 2, blocker: 2 },
    par: 3000,
    hint: 'fun.lemmings.hint.cellarDoor'
  },
  // Wall and Step: an earth wall bars the road, and just past it the exit
  // waits on a ledge. Bash straight through the wall, then build a staircase up
  // to the door — the fist and the ramp back to back.
  {
    id: 'wall-and-step',
    shapes: [
      { kind: 'rect', x: 0, y: 168, w: 320, h: 32 }, // floor (feet 167)
      { kind: 'rect', x: 0, y: 138, w: 6, h: 30 }, // left wall
      { kind: 'rect', x: 150, y: 138, w: 14, h: 30 }, // earth wall (bash)
      { kind: 'rect', x: 250, y: 156, w: 70, h: 44 } // exit ledge (feet 155, a full staircase up)
    ],
    hatch: { x: 30, y: 138, dir: 1 },
    exit: { x: 292, y: 155 },
    spawnCount: 10,
    needed: 5,
    stock: { basher: 3, builder: 3, blocker: 2 },
    par: 3900,
    hint: 'fun.lemmings.hint.wallAndStep'
  },
  // Down the Shaft: a fatal drop off the entry ledge onto a walled shelf
  // with no way off but through it. Float down to land safely, then dig a shaft
  // to the exit chamber below — a floater-drop-into-dig route.
  {
    id: 'down-the-shaft',
    shapes: [
      { kind: 'rect', x: 0, y: 40, w: 90, h: 8 },
      { kind: 'rect', x: 0, y: 140, w: 320, h: 10 },
      { kind: 'rect', x: 0, y: 110, w: 6, h: 30 },
      { kind: 'rect', x: 314, y: 110, w: 6, h: 30 },
      { kind: 'rect', x: 0, y: 185, w: 320, h: 15 },
      { kind: 'rect', x: 0, y: 155, w: 6, h: 30 },
      { kind: 'rect', x: 314, y: 155, w: 6, h: 30 }
    ],
    hatch: { x: 24, y: 20, dir: 1 },
    exit: { x: 160, y: 184 },
    spawnCount: 10,
    needed: 5,
    // Every critter must pop an umbrella before walking off the entry ledge, so
    // the stock covers all ten with a small buffer for a fumbled tap or two.
    stock: { floater: 14, digger: 3, blocker: 2 },
    par: 4200,
    hint: 'fun.lemmings.hint.downTheShaft'
  },
  // Beat the Clock: the wall level again, but now against a hard timer.
  // Trickling loses; crank the release rate, bash through, and hustle home.
  {
    id: 'beat-the-clock',
    shapes: [
      { kind: 'rect', x: 0, y: 160, w: 320, h: 40 },
      { kind: 'rect', x: 0, y: 120, w: 6, h: 40 },
      { kind: 'rect', x: 150, y: 100, w: 16, h: 60 }
    ],
    hatch: { x: 30, y: 120, dir: 1 },
    exit: { x: 292, y: 159 },
    spawnCount: 10,
    needed: 5,
    stock: { basher: 3, builder: 2, blocker: 2 },
    par: 1080,
    timeLimit: 1200,
    hint: 'fun.lemmings.hint.beatTheClock'
  },
  // Up and Over: a shelf too tall to climb, capped by a wall too tall to
  // pass. Build a staircase up onto the shelf, then bash through the wall to
  // the exit beyond it — a builder-then-basher combo.
  {
    id: 'up-and-over',
    shapes: [
      { kind: 'rect', x: 0, y: 170, w: 320, h: 30 },
      { kind: 'rect', x: 0, y: 140, w: 6, h: 30 },
      { kind: 'rect', x: 200, y: 158, w: 120, h: 42 },
      { kind: 'rect', x: 250, y: 120, w: 14, h: 38 }
    ],
    hatch: { x: 30, y: 140, dir: 1 },
    exit: { x: 300, y: 157 },
    spawnCount: 10,
    needed: 4,
    stock: { builder: 4, basher: 4, blocker: 2 },
    par: 3600,
    hint: 'fun.lemmings.hint.upAndOver'
  },
  // Into the Pit: the hatch hangs high over a walled pit — the drop is
  // fatal without an umbrella, and the walls are too tall to climb. Float
  // everyone in, then bash through the right wall to the door.
  {
    id: 'into-the-pit',
    shapes: [
      { kind: 'rect', x: 0, y: 168, w: 320, h: 32 },
      { kind: 'rect', x: 70, y: 138, w: 8, h: 30 },
      { kind: 'rect', x: 150, y: 138, w: 8, h: 30 },
      { kind: 'rect', x: 0, y: 138, w: 6, h: 30 }
    ],
    hatch: { x: 114, y: 90, dir: 1 },
    exit: { x: 296, y: 167 },
    spawnCount: 10,
    needed: 5,
    stock: { floater: 14, basher: 2, blocker: 2 },
    par: 4200,
    hint: 'fun.lemmings.hint.intoThePit'
  },
  // Down and Up: a sealed upper hall over a lower one whose exit stands
  // on a plinth too tall to climb. Dig through the floor, then build a ramp
  // up to the door — the descent and the climb in one level.
  {
    id: 'down-and-up',
    shapes: [
      { kind: 'rect', x: 0, y: 140, w: 320, h: 12 },
      { kind: 'rect', x: 0, y: 110, w: 6, h: 30 },
      { kind: 'rect', x: 314, y: 110, w: 6, h: 30 },
      { kind: 'rect', x: 0, y: 188, w: 320, h: 12 },
      { kind: 'rect', x: 0, y: 158, w: 6, h: 30 },
      { kind: 'rect', x: 314, y: 158, w: 6, h: 30 },
      { kind: 'rect', x: 240, y: 176, w: 80, h: 12 }
    ],
    hatch: { x: 40, y: 100, dir: 1 },
    exit: { x: 300, y: 175 },
    spawnCount: 10,
    needed: 5,
    stock: { digger: 2, builder: 3, blocker: 2, floater: 2 },
    par: 4200,
    hint: 'fun.lemmings.hint.downAndUp'
  },
  // Hold the Line: the upper shelf ends in a bottomless cliff, so a blocker
  // has to turn the crowd back before they march off it while a digger opens a
  // shaft down onto the lower floor and the exit. Blocker gates the dig.
  {
    id: 'hold-the-line',
    shapes: [
      { kind: 'rect', x: 0, y: 120, w: 230, h: 16 },
      { kind: 'rect', x: 0, y: 88, w: 6, h: 32 },
      { kind: 'rect', x: 0, y: 168, w: 200, h: 32 },
      { kind: 'rect', x: 0, y: 138, w: 6, h: 30 },
      { kind: 'rect', x: 194, y: 138, w: 6, h: 30 }
    ],
    hatch: { x: 40, y: 90, dir: 1 },
    exit: { x: 40, y: 167 },
    spawnCount: 10,
    needed: 4,
    stock: { blocker: 2, digger: 3, builder: 2, floater: 2 },
    par: 3600,
    hint: 'fun.lemmings.hint.holdTheLine'
  },
  // Steel Foot: a hill of earth standing on a steel plinth. A fist at ground
  // level meets the steel, so build up beside it and tunnel in above.
  {
    id: 'steel-foot',
    shapes: [
      { kind: 'rect', x: 0, y: 170, w: 320, h: 30 },
      { kind: 'rect', x: 0, y: 130, w: 6, h: 40 },
      { kind: 'rect', x: 314, y: 130, w: 6, h: 40 },
      { kind: 'rect', x: 180, y: 162, w: 60, h: 8, material: 'steel' },
      { kind: 'rect', x: 180, y: 112, w: 60, h: 50 }
    ],
    hatch: { x: 30, y: 130, dir: 1 },
    exit: { x: 290, y: 169 },
    spawnCount: 10,
    needed: 6,
    stock: { builder: 3, basher: 3, blocker: 2 },
    par: 3300,
    hint: 'fun.lemmings.hint.steelFoot'
  },
  // The Island: the door stands on an island over nothing at all, and a crowd
  // comes at it from either side. Two bridges, one each way, about at once.
  {
    id: 'the-island',
    shapes: [
      { kind: 'rect', x: 0, y: 160, w: 100, h: 40 },
      { kind: 'rect', x: 112, y: 160, w: 96, h: 40 },
      { kind: 'rect', x: 220, y: 160, w: 100, h: 40 },
      { kind: 'rect', x: 0, y: 120, w: 6, h: 40 },
      { kind: 'rect', x: 314, y: 120, w: 6, h: 40 }
    ],
    hatch: { x: 24, y: 120, dir: 1 },
    hatch2: { x: 296, y: 120, dir: -1 },
    exit: { x: 160, y: 159 },
    spawnCount: 12,
    needed: 8,
    stock: { builder: 4, blocker: 2 },
    par: 2700,
    hint: 'fun.lemmings.hint.theIsland'
  },
  // Rush Hour: two hatches and a timer at once. The right-hand crowd
  // walks straight to the door; the left-hand crowd faces a bottomless gap
  // that needs a bridge before the clock — and the crowd — runs out.
  {
    id: 'rush-hour',
    shapes: [
      { kind: 'rect', x: 0, y: 176, w: 130, h: 24 },
      { kind: 'rect', x: 142, y: 176, w: 178, h: 24 },
      { kind: 'rect', x: 0, y: 146, w: 6, h: 30 },
      { kind: 'rect', x: 314, y: 146, w: 6, h: 30 }
    ],
    hatch: { x: 30, y: 136, dir: 1 },
    hatch2: { x: 290, y: 136, dir: -1 },
    exit: { x: 240, y: 175 },
    spawnCount: 12,
    needed: 7,
    stock: { builder: 2, blocker: 2, floater: 2 },
    // Par sits well inside the clock: a clear between par and the limit earns
    // no time bonus, so the bonus stays something to chase, not a given.
    par: 1350,
    timeLimit: 1500,
    hint: 'fun.lemmings.hint.rushHour'
  },
  // Across the Gorge: the floor tears open into a bottomless gorge and
  // the far bank sits higher than the near one. One builder can't span it —
  // a second must take over at the tip of the first bridge, and every critter
  // that wanders onto the unfinished span pays for the delay.
  {
    id: 'across-the-gorge',
    shapes: [
      { kind: 'rect', x: 0, y: 160, w: 150, h: 40 },
      { kind: 'rect', x: 160, y: 152, w: 160, h: 48 },
      { kind: 'rect', x: 0, y: 120, w: 6, h: 40 }
    ],
    hatch: { x: 30, y: 120, dir: 1 },
    exit: { x: 292, y: 151 },
    spawnCount: 12,
    needed: 4,
    stock: { builder: 5, blocker: 2, floater: 2, basher: 1 },
    par: 4200,
    hint: 'fun.lemmings.hint.acrossTheGorge'
  },
  // Grand Finale: float down off the ledge, bash through the wall, then
  // build up to the exit. Every skill has its moment.
  {
    id: 'three-in-a-row',
    shapes: [
      { kind: 'rect', x: 0, y: 60, w: 90, h: 8 },
      { kind: 'rect', x: 0, y: 180, w: 320, h: 20 },
      { kind: 'rect', x: 0, y: 150, w: 6, h: 50 },
      { kind: 'rect', x: 150, y: 130, w: 14, h: 50 },
      { kind: 'rect', x: 272, y: 169, w: 48, h: 31 }
    ],
    hatch: { x: 24, y: 24, dir: 1 },
    exit: { x: 296, y: 168 },
    spawnCount: 12,
    needed: 4,
    stock: { floater: 12, basher: 3, builder: 4, blocker: 3, digger: 2 },
    par: 3600,
    hint: 'fun.lemmings.hint.threeInARow'
  },
  // Beat the Drop: the hatch hangs high over a shallow earth pan. Pop
  // umbrellas so nobody splats, then dig through the pan to the exit chamber
  // below — and hustle, because a hard clock is running.
  {
    id: 'beat-the-drop',
    shapes: [
      { kind: 'rect', x: 0, y: 150, w: 320, h: 10 }, // earth pan (feet 149)
      { kind: 'rect', x: 0, y: 120, w: 6, h: 30 }, // pan-left wall
      { kind: 'rect', x: 314, y: 120, w: 6, h: 30 }, // pan-right wall
      { kind: 'rect', x: 0, y: 188, w: 320, h: 12 }, // lower floor (exit chamber)
      { kind: 'rect', x: 0, y: 158, w: 6, h: 30 }, // lower-left wall
      { kind: 'rect', x: 314, y: 158, w: 6, h: 30 } // lower-right wall
    ],
    hatch: { x: 160, y: 50, dir: 1 }, // high enough that the drop splats without an umbrella
    exit: { x: 160, y: 187 },
    spawnCount: 10,
    needed: 5,
    stock: { floater: 14, digger: 3, blocker: 2 },
    par: 1080,
    timeLimit: 1200,
    hint: 'fun.lemmings.hint.beatTheDrop'
  },
  // The Long Way Home: the grand tour. Umbrellas off the entry ledge
  // onto the shelf, a safe hop down to the hall, a bash through the wall, and
  // a bridge up to the door's plinth — float, bash, and build in one trek.
  {
    id: 'long-way-home',
    shapes: [
      { kind: 'rect', x: 0, y: 36, w: 70, h: 8 },
      { kind: 'rect', x: 0, y: 12, w: 6, h: 32 },
      { kind: 'rect', x: 0, y: 120, w: 200, h: 12 },
      { kind: 'rect', x: 0, y: 90, w: 6, h: 30 },
      { kind: 'rect', x: 0, y: 180, w: 320, h: 20 },
      { kind: 'rect', x: 0, y: 150, w: 6, h: 30 },
      { kind: 'rect', x: 240, y: 150, w: 12, h: 30 },
      { kind: 'rect', x: 280, y: 170, w: 40, h: 10 }
    ],
    hatch: { x: 24, y: 16, dir: 1 },
    exit: { x: 302, y: 169 },
    spawnCount: 12,
    needed: 5,
    stock: { floater: 14, basher: 2, builder: 3, blocker: 2, digger: 1 },
    par: 5400,
    hint: 'fun.lemmings.hint.longWayHome'
  },
  // Both Ends Burning: one crowd shut in upstairs, one shut in behind a wall,
  // a door between them and half a minute for the lot. Dig here, bash there.
  {
    id: 'both-ends-burning',
    shapes: [
      { kind: 'rect', x: 0, y: 110, w: 150, h: 12 },
      { kind: 'rect', x: 0, y: 74, w: 6, h: 36 },
      { kind: 'rect', x: 144, y: 74, w: 6, h: 36 },
      { kind: 'rect', x: 0, y: 122, w: 6, h: 42 },
      { kind: 'rect', x: 0, y: 164, w: 320, h: 36 },
      { kind: 'rect', x: 214, y: 118, w: 14, h: 46 },
      { kind: 'rect', x: 314, y: 124, w: 6, h: 40 }
    ],
    hatch: { x: 40, y: 72, dir: 1 },
    hatch2: { x: 286, y: 124, dir: -1 },
    exit: { x: 178, y: 163 },
    spawnCount: 14,
    needed: 10,
    stock: { digger: 2, basher: 2, blocker: 2 },
    par: 1620,
    timeLimit: 1800,
    hint: 'fun.lemmings.hint.bothEndsBurning'
  },
  // The Gauntlet: everything at once. Two crowds, one central door, a
  // hard clock: the left crowd must bash through an earth wall while the
  // right crowd builds over a steel stub no fist can dent.
  {
    id: 'the-gauntlet',
    shapes: [
      { kind: 'rect', x: 0, y: 180, w: 320, h: 20 },
      { kind: 'rect', x: 0, y: 140, w: 6, h: 40 },
      { kind: 'rect', x: 314, y: 140, w: 6, h: 40 },
      { kind: 'rect', x: 110, y: 150, w: 12, h: 30 },
      { kind: 'rect', x: 200, y: 172, w: 10, h: 8, material: 'steel' }
    ],
    hatch: { x: 30, y: 140, dir: 1 },
    hatch2: { x: 290, y: 140, dir: -1 },
    exit: { x: 160, y: 179 },
    spawnCount: 14,
    needed: 8,
    stock: { basher: 2, builder: 3, blocker: 2, floater: 2, digger: 1 },
    par: 1620,
    timeLimit: 1800,
    hint: 'fun.lemmings.hint.theGauntlet'
  },
  // Last Stand: the campaign's hardest, and the gauntlet's harder twin
  // rather than its copy. 24 gives each crowd one barrier; here the right crowd
  // gets two, so the ramp it builds over the steel stub only buys it a walk into
  // an earth wall it must then bash. Both bashers are spoken for, a builder came
  // out of the hand, and the clock is tighter than 24's rather than kinder, which
  // is the whole difference the difficulty tiers claim between the two.
  {
    id: 'last-stand',
    shapes: [
      { kind: 'rect', x: 0, y: 180, w: 320, h: 20 }, // main floor (feet 179)
      { kind: 'rect', x: 0, y: 140, w: 6, h: 40 }, // left outer wall
      { kind: 'rect', x: 314, y: 140, w: 6, h: 40 }, // right outer wall
      { kind: 'rect', x: 110, y: 150, w: 12, h: 30 }, // left earth wall (bash)
      { kind: 'rect', x: 178, y: 150, w: 12, h: 30 }, // right earth wall (bash)
      { kind: 'rect', x: 214, y: 172, w: 10, h: 8, material: 'steel' } // right steel stub (ramp over)
    ],
    hatch: { x: 30, y: 140, dir: 1 },
    hatch2: { x: 290, y: 140, dir: -1 },
    exit: { x: 160, y: 179 },
    spawnCount: 14,
    needed: 8,
    stock: { basher: 2, builder: 2, blocker: 2, floater: 2, digger: 1 },
    par: 1380,
    timeLimit: 1500,
    hint: 'fun.lemmings.hint.lastStand'
  },
  // The Landing Pad: the drop off the ledge kills and there are two umbrellas
  // for fourteen critters. Float one down to build a ramp under the edge while
  // a blocker holds the rest; a fall onto its top is short enough to live.
  {
    id: 'landing-pad',
    shapes: [
      { kind: 'rect', x: 0, y: 70, w: 110, h: 8 },
      { kind: 'rect', x: 0, y: 34, w: 6, h: 36 },
      { kind: 'rect', x: 0, y: 140, w: 320, h: 60 },
      { kind: 'rect', x: 0, y: 104, w: 6, h: 36 },
      { kind: 'rect', x: 226, y: 100, w: 94, h: 40 }
    ],
    hatch: { x: 24, y: 34, dir: 1 },
    exit: { x: 34, y: 139 },
    spawnCount: 14,
    needed: 12,
    stock: { floater: 2, builder: 2, blocker: 2, bomber: 2 },
    par: 3300,
    hint: 'fun.lemmings.hint.landingPad'
  },
  // Hold the Bridge: a bridge five bags long over nothing, and a quota that can
  // spare hardly anyone. Let one builder through, stop the rest behind a
  // blocker, and blow the blocker up once the far bank is reached.
  {
    id: 'hold-the-bridge',
    shapes: [
      { kind: 'rect', x: 0, y: 184, w: 130, h: 16 },
      { kind: 'rect', x: 0, y: 144, w: 6, h: 40 },
      { kind: 'rect', x: 178, y: 128, w: 142, h: 72 }
    ],
    hatch: { x: 24, y: 144, dir: 1 },
    exit: { x: 292, y: 127 },
    spawnCount: 14,
    needed: 12,
    stock: { builder: 7, blocker: 2, bomber: 2 },
    par: 3000,
    hint: 'fun.lemmings.hint.holdTheBridge'
  }
];
