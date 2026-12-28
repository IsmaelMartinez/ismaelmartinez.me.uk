/**
 * The footballer: a small jointed figure, posed in three dimensions and
 * rasterised to a grid of hard-toned pixels.
 *
 * A hand-typed mask is one facing of one frame, so a man who turns through
 * sixteen directions on an eight-beat run would need well over a hundred of
 * them, and the seventeen he used to have is why he turned like a chess piece.
 * Here a pose is a set of joint angles and the drawing is worked out: every
 * limb is a tapered bar, lit from the top left in three flat tones, sampled
 * four by four to the pixel, and each pixel goes to whichever part covers most
 * of it. Nothing is blended, so what comes out is still a palette sprite.
 *
 * DOM-free and deterministic: `drawFigure` returns cells, and sprites.ts turns
 * them into colours for a kit and a look.
 *
 * Body axes are r (his right), f (the way he faces) and u (up), in framebuffer
 * pixels. The camera stands south of him and looks down at about thirty-five
 * degrees, the projection every other thing with height on the pitch uses.
 */

/** What a cell is made of. `NONE` is transparent, `EDGE` the line round him. */
export const Mat = {
  NONE: 0,
  KIT: 1,
  TRIM: 2,
  SKIN: 3,
  HAIR: 4,
  SOCK: 5,
  BOOT: 6,
  HAND: 7,
  SLEEVE: 8,
  EYE: 9,
  /** Every other stripe of the shirt: the kit's own colour on a plain one. */
  STRIPE: 10,
  BALL: 11,
  /** Bare leg, or the trousers of whoever is not playing. */
  LEG: 12,
  /** The edge of a sleeve, a collar and the turned-down top of a sock. */
  CUFF: 13,
  /** The narrow of the arm, a shade down, which is what makes the hand past it a hand. */
  WRIST: 14
} as const;
export type Material = (typeof Mat)[keyof typeof Mat];

/** One drawn cell: material in the high bits, tone (0 dark, 1, 2 lit) in the low two. */
export const cellOf = (mat: number, tone: number): number => mat * 4 + tone;
export const matOf = (cell: number): number => cell >> 2;
export const toneOf = (cell: number): number => cell & 3;
/** Tone 3 marks the line round a part, in that part's darkest colour. */
export const LINE = 3;

export interface Drawing {
  w: number;
  h: number;
  /** Where his feet are in the grid: the pixel that goes on his coordinate. */
  ax: number;
  ay: number;
  cells: Uint8Array;
  /** The middle of his back when it is towards us, where the number goes. */
  back: readonly [number, number] | null;
}

/** The size of a drawing, and where in it his feet stand. */
export const CELL_W = 50;
export const CELL_H = 46;
export const FOOT_X = 22;
export const FOOT_Y = 36;

type V3 = readonly [number, number, number];

/** A limb's angles, in degrees. */
interface Leg {
  /** Forward swing of the thigh. */
  hip: number;
  /** How far the knee is bent. */
  knee: number;
  /** Swing out to the side. */
  out?: number;
  /** Toes down. */
  toe?: number;
}
interface Arm {
  /** Forward swing of the upper arm; 180 is straight up. */
  swing: number;
  elbow: number;
  out?: number;
}

export interface Posture {
  /** Left then right. */
  legs: readonly [Leg, Leg];
  arms: readonly [Arm, Arm];
  /** Forward lean of the trunk over the hips. */
  lean?: number;
  /** Shoulders turned against the hips, clockwise from above. */
  twist?: number;
  /** Head up or down relative to the trunk. */
  nod?: number;
  /** The whole body tipped: forward, and over to his right. */
  pitch?: number;
  roll?: number;
  /** Feet off the ground by this much; otherwise the lowest point is on it. */
  lift?: number;
  /** A ball carried in both hands. */
  ball?: boolean;
}

const RAD = Math.PI / 180;
/** Sine and cosine of the camera's elevation. */
const S = 0.56;
const C = 0.83;
/** Subpixels to the pixel, each way. */
const SUB = 4;

const SHIN = 6;
const THIGH = 6.4;
const TRUNK = 7.6;
const NECK = 4.1;
const UPPER_ARM = 4.4;
const FOREARM = 4.3;
/** From the wrist to the fingertips. */
const HAND = 1.7;
const HEAD_R = 2.85;

interface Bar {
  a: V3;
  b: V3;
  ra: number;
  rb: number;
  mat: number;
  /** A second material past this share of the way along. */
  mat2?: number;
  at?: number;
  /** Always in the light, so that it stands out from what is behind it. */
  floor?: number;
  /** A slab rather than a tube: lit across, not over, so cloth stays one plane. */
  flat?: boolean;
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];

/** Tip a point forward (about the r axis) by `deg`. */
function tip([r, f, u]: V3, deg: number): V3 {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return [r, f * c + u * s, u * c - f * s];
}
/** Roll a point over to his right (about the f axis) by `deg`. */
function roll([r, f, u]: V3, deg: number): V3 {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return [r * c + u * s, f, u * c - r * s];
}
/** Turn a point about the upright, clockwise from above, by `deg`. */
function turn([r, f, u]: V3, deg: number): V3 {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return [r * c + f * s, f * c - r * s, u];
}

/** The bars of a posture, in body axes with the hips at the origin. */
function skeleton(p: Posture): { bars: Bar[]; head: V3; face: (v: V3) => V3; trunk: (v: V3) => V3 } {
  const bars: Bar[] = [];
  const lean = p.lean ?? 0;
  const twist = p.twist ?? 0;
  const whole = (v: V3): V3 => roll(tip(v, p.pitch ?? 0), p.roll ?? 0);
  const trunk = (v: V3): V3 => whole(tip(turn(v, twist), lean));

  ([-1, 1] as const).forEach((side, i) => {
    const leg = p.legs[i];
    const hip: V3 = [side * 1.75, 0, 0];
    const down = (deg: number): V3 => roll(tip([0, 0, -1], -deg), -side * (leg.out ?? 0));
    const knee = add(hip, mul(down(leg.hip), THIGH));
    const ankle = add(knee, mul(down(leg.hip - leg.knee), SHIN));
    const toe = add(ankle, mul(down(leg.hip - leg.knee + 90 - (leg.toe ?? 0)), 2.7));
    // Shorts are a wide bar over the top two thirds of the thigh.
    bars.push({ a: whole(hip), b: whole(knee), ra: 1.8, rb: 1.45, mat: Mat.LEG });
    bars.push({ a: whole(hip), b: whole(add(hip, mul(down(leg.hip), THIGH * 0.5))), ra: 2.3, rb: 2.3, mat: Mat.TRIM, flat: true });
    const shin = (t: number): V3 => whole(add(knee, mul(down(leg.hip - leg.knee), SHIN * t)));
    bars.push({ a: whole(knee), b: shin(1), ra: 1.5, rb: 1.2, mat: Mat.LEG, mat2: Mat.SOCK, at: 0.3 });
    bars.push({ a: shin(0.3), b: shin(0.42), ra: 1.5, rb: 1.48, mat: Mat.CUFF });
    bars.push({ a: whole(ankle), b: whole(toe), ra: 1.3, rb: 1.05, mat: Mat.BOOT });
  });

  // The trunk: bars across him, so it is broad from the front and thin side on.
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const half = 1.35 + 1.45 * Math.min(1, t * 1.25) ** 1.4;
    const u = 0.1 + t * (TRUNK - 0.7);
    const r = i === 6 ? 1.75 : 2.1;
    bars.push({ a: trunk([-half, 0, u]), b: trunk([half, 0, u]), ra: r, rb: r, mat: i === 0 ? Mat.TRIM : Mat.KIT, flat: true });
  }

  const hands: V3[] = [];
  ([-1, 1] as const).forEach((side, i) => {
    const arm = p.arms[i];
    const shoulder: V3 = [side * 3.55, 0, TRUNK - 0.7];
    const down = (deg: number): V3 => roll(tip([0, 0, -1], -deg), (arm.swing > 90 ? side : -side) * (arm.out ?? 8));
    const elbow = add(shoulder, mul(down(arm.swing), UPPER_ARM));
    const hand = add(elbow, mul(down(arm.swing + arm.elbow), FOREARM));
    const palm = add(hand, mul(down(arm.swing + arm.elbow * 1.15), HAND));
    const sleeve = (t: number): V3 => trunk(add(shoulder, mul(down(arm.swing), UPPER_ARM * t)));
    bars.push({ a: sleeve(0), b: sleeve(1), ra: 1.75, rb: 1.2, mat: Mat.KIT, mat2: Mat.SLEEVE, at: 0.66 });
    bars.push({ a: sleeve(0.62), b: sleeve(0.68), ra: 1.5, rb: 1.5, mat: Mat.CUFF });
    bars.push({ a: trunk(elbow), b: trunk(hand), ra: 1.1, rb: 0.75, mat: Mat.SLEEVE, mat2: Mat.WRIST, at: 0.62 });
    bars.push({ a: trunk(hand), b: trunk(palm), ra: 1.25, rb: 1.4, mat: Mat.HAND, floor: 1 });
    // A thumb, on the side of it that faces across him.
    const thumb = add(hand, [-side * 1.5, 0.7, 0]);
    bars.push({ a: trunk(hand), b: trunk(thumb), ra: 0.8, rb: 0.65, mat: Mat.HAND, floor: 1 });
    hands.push(hand);
  });
  if (p.ball) {
    const at = mul(add(hands[0], hands[1]), 0.5);
    const held = trunk(add(at, [0, 1.2, 1.6]));
    bars.push({ a: held, b: held, ra: 3, rb: 3, mat: Mat.BALL });
  }

  // He keeps his eyes up whatever his back is doing.
  const nod = p.nod ?? 0;
  const face = (v: V3): V3 => trunk(tip(v, nod - lean * 0.8 - 14));
  const neck: V3 = [0, 0.3, TRUNK + 0.6];
  bars.push({ a: trunk([0, 0, TRUNK]), b: trunk(neck), ra: 1.2, rb: 1.2, mat: Mat.SKIN });
  bars.push({ a: trunk([-0.9, 0.5, TRUNK - 0.3]), b: trunk([0.9, 0.5, TRUNK - 0.3]), ra: 1.55, rb: 1.55, mat: Mat.CUFF });
  const head = add(trunk([0, 0.3, TRUNK]), face([0, 0.2, NECK]));
  return { bars, head, face, trunk };
}

/** How far to raise him so that the lowest thing he has touches the ground. */
function stand(p: Posture, bars: readonly Bar[], head: V3): number {
  let low = head[2] - HEAD_R;
  for (const bar of bars) low = Math.min(low, bar.a[2] - bar.ra, bar.b[2] - bar.rb);
  return (p.lift ?? 0) - low;
}

/** How far a shadow falls for each pixel of height: east, and towards us. */
export const SHADE_X = 0.42;
const SHADE_Y = 0.1;

/**
 * The shadow the same posture throws on the turf, the sun behind his left
 * shoulder as he looks at us: a grid of ones the size of the figure's own.
 */
export function drawShadow(p: Posture, angle: number): Uint8Array {
  const { bars, head } = skeleton(p);
  const raise = stand(p, bars, head);
  const cells = new Uint8Array(CELL_W * CELL_H);
  const cast = (v: V3): V3 => {
    const [e, n, u] = turn(v, angle);
    const up = u + raise;
    return [e + up * SHADE_X, -n * S + up * SHADE_Y, 0];
  };
  const parts = [...bars.map(({ a, b, ra, rb }) => ({ a, b, ra, rb })), { a: head, b: head, ra: HEAD_R, rb: HEAD_R }];
  for (const part of parts) {
    const a = cast(part.a);
    const b = cast(part.b);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    for (let y = 0; y < CELL_H; y++) {
      for (let x = 0; x < CELL_W; x++) {
        const px = x + 0.5 - FOOT_X - a[0];
        const py = y + 0.5 - FOOT_Y - a[1];
        const t = len2 > 0.01 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
        // Flat on the ground, so it is squashed the way the ground is.
        const r = part.ra + (part.rb - part.ra) * t;
        if ((px - dx * t) ** 2 + ((py - dy * t) / 0.7) ** 2 <= r * r) cells[y * CELL_W + x] = 1;
      }
    }
  }
  return cells;
}

/**
 * Draw a posture facing `angle` degrees clockwise from north into a grid.
 */
export function drawFigure(p: Posture, angle: number): Drawing {
  const { bars, head, face, trunk } = skeleton(p);

  const raise = stand(p, bars, head);

  /** Body axes to screen: x, y (down), and depth towards the viewer. */
  const project = (v: V3): V3 => {
    const [e, n, u] = turn(v, angle);
    const up = u + raise;
    return [e, -n * S - up * C, -n * C + up * S];
  };
  /** The same for a direction, without the lift. */
  const aim = (v: V3): V3 => {
    const [e, n, u] = turn(v, angle);
    return [e, -n * S - u * C, -n * C + u * S];
  };

  const w = CELL_W;
  const h = CELL_H;
  const ax = FOOT_X;
  const ay = FOOT_Y;
  const W = w * SUB;
  const H = h * SUB;
  const depth = new Float32Array(W * H).fill(-Infinity);
  const mats = new Uint8Array(W * H);
  const lit = new Float32Array(W * H);

  const blob = (a: V3, b: V3, ra: number, rb: number, paint: (t: number, nx: number, ny: number, nz: number) => number, flat = false, floor = 0): void => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const r = Math.max(ra, rb);
    const x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r + ax) * SUB));
    const x1 = Math.min(W - 1, Math.ceil((Math.max(a[0], b[0]) + r + ax) * SUB));
    const y0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r + ay) * SUB));
    const y1 = Math.min(H - 1, Math.ceil((Math.max(a[1], b[1]) + r + ay) * SUB));
    for (let py = y0; py <= y1; py++) {
      const y = (py + 0.5) / SUB - ay;
      for (let px = x0; px <= x1; px++) {
        const x = (px + 0.5) / SUB - ax;
        const t = len2 > 0.01 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2)) : b[2] > a[2] ? 1 : 0;
        const rad = ra + (rb - ra) * t;
        const ox = (x - a[0] - dx * t) / rad;
        const oy = (y - a[1] - dy * t) / rad;
        const q = ox * ox + oy * oy;
        if (q > 1) continue;
        const nz = Math.sqrt(1 - q);
        const z = a[2] + (b[2] - a[2]) * t + nz * rad;
        const at = py * W + px;
        if (z <= depth[at]) continue;
        const mat = paint(t, ox, oy, nz);
        if (mat === Mat.NONE) continue;
        depth[at] = z;
        mats[at] = mat;
        // The sun is high and to the left.
        lit[at] = floor ? 0.7 : flat ? 0.3 - (x - a[0] - dx * 0.5) * 0.16 : -ox * 0.55 - oy * 0.62 + nz * 0.5;
      }
    }
  };

  for (const bar of bars) {
    blob(project(bar.a), project(bar.b), bar.ra, bar.rb, t => {
      if (bar.mat2 !== undefined) return t > (bar.at ?? 0.5) ? bar.mat2 : bar.mat;
      // Stripes run down the shirt whichever way he turns; plain cloth ignores them.
      if (bar.mat === Mat.KIT && bar.flat) return Math.floor(t * 5) % 2 === 1 ? Mat.STRIPE : Mat.KIT;
      return bar.mat;
    }, bar.flat, bar.floor);
  }

  // The head: skin where the face is, hair over the top and round the back.
  const front = aim(face([0, 1, 0]));
  const crown = aim(face([0, 0, 1]));
  const skull = project(head);
  blob(skull, skull, HEAD_R, HEAD_R, (_t, nx, ny, nz) => {
    const f = nx * front[0] + ny * front[1] + nz * front[2];
    const u = nx * crown[0] + ny * crown[1] + nz * crown[2];
    return (f > 0.12 && u < 0.5) || u < -0.6 ? Mat.SKIN : Mat.HAIR;
  });

  // Each pixel to the part that covers most of it, or to nothing at all.
  const cells = new Uint8Array(w * h);
  const near = new Float32Array(w * h).fill(-Infinity);
  const votes = new Float32Array(16);
  const light = new Float32Array(16);
  const close = new Float32Array(16);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      votes.fill(0);
      light.fill(0);
      close.fill(0);
      let covered = 0;
      for (let sy = 0; sy < SUB; sy++) {
        for (let sx = 0; sx < SUB; sx++) {
          const at = (y * SUB + sy) * W + x * SUB + sx;
          const m = mats[at];
          if (m === Mat.NONE) continue;
          covered++;
          votes[m]++;
          light[m] += lit[at];
          close[m] += depth[at];
        }
      }
      if (covered < (SUB * SUB) / 2) continue;
      let best = 1;
      for (let m = 2; m < 16; m++) if (votes[m] > votes[best]) best = m;
      const l = light[best] / votes[best];
      cells[y * w + x] = cellOf(best, l > 0.6 ? 2 : l > 0.02 ? 1 : 0);
      near[y * w + x] = close[best] / votes[best];
    }
  }

  // Where a limb passes in front of the rest of him, the part behind goes dark.
  const behind: number[] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const at = y * w + x;
      const mat = matOf(cells[at]);
      if (mat === Mat.NONE || mat === Mat.HAIR) continue;
      for (const next of [at - 1, at + 1, at + w, at - w]) {
        if (cells[next] !== 0 && near[next] - near[at] > 2.1) {
          behind.push(at);
          break;
        }
      }
    }
  }
  for (const at of behind) cells[at] = cellOf(matOf(cells[at]), 0);

  // Eyes, one pixel each, when he is looking anywhere near us.
  for (const side of [-1, 1]) {
    const out = aim(face([side * 0.42, 0.9, 0.02]));
    if (out[2] < 0.3) continue;
    const x = Math.floor(skull[0] + out[0] * HEAD_R * 0.86 + ax);
    const y = Math.floor(skull[1] + out[1] * HEAD_R * 0.86 + ay);
    const at = y * w + x;
    if (matOf(cells[at]) === Mat.SKIN && near[at] > skull[2] - 1) cells[at] = cellOf(Mat.EYE, 1);
  }

  // The ball's own spots, or in a pair of gloves it is only a pale lump.
  if (p.ball) {
    const held = bars.find(bar => bar.mat === Mat.BALL);
    if (held) {
      const [bx, by] = project(held.a);
      for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [2, 1], [-2, 2], [-2, -2]]) {
        const at = (Math.floor(by) + ay + dy) * w + Math.floor(bx) + ax + dx;
        if (matOf(cells[at]) === Mat.BALL) cells[at] = cellOf(Mat.BOOT, 1);
      }
    }
  }

  // The line round him, in the darkest colour of what it goes round.
  const line: Array<[number, number]> = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const at = y * w + x;
      if (cells[at] !== 0) continue;
      for (const next of [at + w, at - w, at + 1, at - 1]) {
        if (cells[next] !== 0) {
          line.push([at, cellOf(matOf(cells[next]) === Mat.EYE ? Mat.SKIN : matOf(cells[next]), LINE)]);
          break;
        }
      }
    }
  }
  for (const [at, cell] of line) cells[at] = cell;
  const spine = aim(trunk([0, -1, 0]));
  const mid = project(trunk([0, -2, 4.4]));
  const back = spine[2] > 0.66 ? ([Math.round(mid[0] + ax - 0.5), Math.round(mid[1] + ay)] as const) : null;
  return { w, h, ax, ay, cells, back };
}

/* ------------------------------------------------------------------ */
/* poses                                                               */

/** Pictures in one full stride of the run, both feet. */
export const RUN_FRAMES = 8;

/** A point in a stride, `beat` of {@link RUN_FRAMES}, at a `pace` from 0 (a walk) to 1. */
export function stride(beat: number, pace: number): Posture {
  const at = (beat / RUN_FRAMES) * Math.PI * 2;
  const leg = (phase: number): Leg => {
    const swing = Math.sin(phase);
    // The knee folds while the leg comes through and is nearly straight as it lands.
    const fold = Math.max(0, Math.cos(phase + 0.25));
    return {
      hip: swing * (24 + 20 * pace) + 8 + 8 * pace,
      knee: 8 + 10 * pace + fold * fold * (42 + 52 * pace),
      toe: swing < 0 ? -swing * 38 * (0.5 + pace / 2) : 0
    };
  };
  const arm = (phase: number): Arm => ({
    swing: Math.sin(phase) * (22 + 26 * pace),
    elbow: 25 + 60 * pace,
    out: 12 + 14 * pace
  });
  return {
    legs: [leg(at), leg(at + Math.PI)],
    arms: [arm(at + Math.PI), arm(at)],
    lean: 4 + 11 * pace,
    twist: Math.sin(at) * (14 + 10 * pace),
    // His weight goes over whichever foot is down, which is all that shows of
    // a stride coming straight at us.
    roll: Math.cos(at) * 5 * pace,
    // Off the ground at full stretch, on it as the legs cross.
    lift: pace * Math.abs(Math.sin(at)) * 2
  };
}

const legs = (l: Leg, r: Leg): readonly [Leg, Leg] => [l, r];
const arms = (l: Arm, r: Arm): readonly [Arm, Arm] => [l, r];

/**
 * Everything he does that is not running, as short strips of postures. Right
 * footed, and a dive or a slide goes the way he faces.
 */
const POSTURES = {
  /** Waiting: a breath, in and out. */
  stand: [
    { legs: legs({ hip: 13, knee: 9, out: 6 }, { hip: -8, knee: 7, out: 6 }), arms: arms({ swing: 6, elbow: 18, out: 14 }, { swing: 4, elbow: 18, out: 14 }), lean: 3 },
    { legs: legs({ hip: 15, knee: 14, out: 6 }, { hip: -6, knee: 12, out: 6 }), arms: arms({ swing: 9, elbow: 24, out: 17 }, { swing: 7, elbow: 24, out: 17 }), lean: 6 }
  ],
  /** Through the ball, then the follow-through, then the leg coming down. */
  kick: [
    { legs: legs({ hip: 4, knee: 16 }, { hip: 42, knee: 14, toe: 30 }), arms: arms({ swing: 62, elbow: 25, out: 34 }, { swing: -42, elbow: 20, out: 26 }), lean: 4, twist: 22 },
    { legs: legs({ hip: -8, knee: 6, toe: 24 }, { hip: 78, knee: 8, toe: 34 }), arms: arms({ swing: 84, elbow: 20, out: 40 }, { swing: -52, elbow: 12, out: 34 }), lean: -10, twist: 34, lift: 0.6 },
    { legs: legs({ hip: -4, knee: 12 }, { hip: 40, knee: 34 }), arms: arms({ swing: 40, elbow: 32, out: 26 }, { swing: -24, elbow: 26, out: 22 }), lean: 5, twist: 12 }
  ],
  /** Up for it, and through it with the forehead. */
  header: [
    { legs: legs({ hip: -14, knee: 58, toe: 30 }, { hip: 6, knee: 48, toe: 30 }), arms: arms({ swing: 58, elbow: 62, out: 48 }, { swing: 50, elbow: 62, out: 48 }), lean: -14, nod: -10, lift: 6 },
    { legs: legs({ hip: 14, knee: 36, toe: 30 }, { hip: 28, knee: 30, toe: 30 }), arms: arms({ swing: -10, elbow: 58, out: 48 }, { swing: -14, elbow: 58, out: 48 }), lean: 24, nod: 16, lift: 6 }
  ],
  throwIn: [
    { legs: legs({ hip: 12, knee: 14 }, { hip: -14, knee: 14 }), arms: arms({ swing: 196, elbow: 34, out: 8 }, { swing: 196, elbow: 34, out: 8 }), lean: -14, ball: true },
    { legs: legs({ hip: 14, knee: 20 }, { hip: -20, knee: 12, toe: 30 }), arms: arms({ swing: 132, elbow: 10, out: 8 }, { swing: 132, elbow: 10, out: 8 }), lean: 16 }
  ],
  /** Going down, at full stretch, then the drag to a stop. */
  slide: [
    { legs: legs({ hip: 72, knee: 104, out: 18 }, { hip: 64, knee: 16, toe: 10 }), arms: arms({ swing: -48, elbow: 24, out: 34 }, { swing: 48, elbow: 30, out: 44 }), lean: -6, pitch: -34, roll: 12 },
    { legs: legs({ hip: 58, knee: 112, out: 24 }, { hip: 34, knee: 4, toe: 6 }), arms: arms({ swing: -66, elbow: 14, out: 38 }, { swing: 70, elbow: 22, out: 54 }), lean: 14, pitch: -66, roll: 14 }
  ],
  /** Sat on the turf, then a hand down to get up. */
  down: [
    { legs: legs({ hip: 76, knee: 52, out: 14 }, { hip: 88, knee: 24, out: 14 }), arms: arms({ swing: -44, elbow: 6, out: 26 }, { swing: -44, elbow: 6, out: 26 }), lean: -8, nod: 14 },
    { legs: legs({ hip: 84, knee: 112, out: 8 }, { hip: 26, knee: 118, toe: 40 }), arms: arms({ swing: 34, elbow: 12, out: 14 }, { swing: 14, elbow: 6, out: 22 }), lean: 36 }
  ],
  /** Arms aloft, bounding. */
  cheer: [
    { legs: legs({ hip: 10, knee: 22, out: 6 }, { hip: 2, knee: 16, out: 6 }), arms: arms({ swing: 172, elbow: 8, out: 26 }, { swing: 172, elbow: 8, out: 26 }), lean: -4 },
    { legs: legs({ hip: 24, knee: 74, out: 8, toe: 30 }, { hip: -6, knee: 40, out: 8, toe: 34 }), arms: arms({ swing: 178, elbow: 4, out: 34 }, { swing: 178, elbow: 4, out: 34 }), lean: -8, lift: 4 },
    { legs: legs({ hip: 0, knee: 40, out: 8, toe: 34 }, { hip: 28, knee: 70, out: 8, toe: 30 }), arms: arms({ swing: 184, elbow: 20, out: 22 }, { swing: 184, elbow: 20, out: 22 }), lean: -6, lift: 3 }
  ],
  /** Away after scoring at a full run, arms out like an aeroplane's wings and banking. */
  wheel: Array.from({ length: RUN_FRAMES }, (_, beat): Posture => {
    const run = stride(beat, 1);
    const bank = Math.sin((beat / RUN_FRAMES) * Math.PI * 2) * 7;
    return { ...run, arms: arms({ swing: 4, elbow: 6, out: 84 - bank }, { swing: 4, elbow: 6, out: 84 + bank }), twist: 0, lean: 9 };
  }),
  /** At a run with both fists going. */
  fists: Array.from({ length: RUN_FRAMES }, (_, beat): Posture => {
    const run = stride(beat, 1);
    const pump = Math.sin((beat / RUN_FRAMES) * Math.PI * 2) * 22;
    return { ...run, arms: arms({ swing: 104 + pump, elbow: 66, out: 24 }, { swing: 104 - pump, elbow: 66, out: 24 }), twist: 0, lean: 4 };
  }),
  /** Across the turf on his knees, chest out, and then up on them roaring. */
  kneel: [
    { legs: legs({ hip: 30, knee: 122, out: 12, toe: 40 }, { hip: 24, knee: 118, out: 12, toe: 40 }), arms: arms({ swing: 20, elbow: 6, out: 76 }, { swing: 20, elbow: 6, out: 76 }), lean: -20, nod: -8 },
    { legs: legs({ hip: 12, knee: 106, out: 12, toe: 40 }, { hip: 12, knee: 106, out: 12, toe: 40 }), arms: arms({ swing: 146, elbow: 60, out: 30 }, { swing: 146, elbow: 60, out: 30 }), lean: -8 },
    { legs: legs({ hip: 14, knee: 108, out: 12, toe: 40 }, { hip: 14, knee: 108, out: 12, toe: 40 }), arms: arms({ swing: 166, elbow: 26, out: 36 }, { swing: 166, elbow: 26, out: 36 }), lean: -12, nod: -6 }
  ],
  /** One hand on his hip, the other in the air, and the hips going at the corner flag. */
  dance: [
    { legs: legs({ hip: 24, knee: 44, out: 10 }, { hip: 2, knee: 8, out: 12 }), arms: arms({ swing: -20, elbow: 78, out: 50 }, { swing: 158, elbow: 20, out: 24 }), lean: 6, roll: 11, twist: -14 },
    { legs: legs({ hip: 14, knee: 28, out: 10 }, { hip: 14, knee: 28, out: 10 }), arms: arms({ swing: -20, elbow: 78, out: 50 }, { swing: 170, elbow: 30, out: 14 }), lean: 12 },
    { legs: legs({ hip: 2, knee: 8, out: 12 }, { hip: 24, knee: 44, out: 10 }), arms: arms({ swing: -20, elbow: 78, out: 50 }, { swing: 158, elbow: 20, out: 30 }), lean: 6, roll: -11, twist: 14 },
    { legs: legs({ hip: 14, knee: 28, out: 10 }, { hip: 14, knee: 28, out: 10 }), arms: arms({ swing: -20, elbow: 78, out: 50 }, { swing: 170, elbow: 30, out: 14 }), lean: 12 }
  ],
  /** Down for it, up with a fist through the air, and landing. */
  leap: [
    { legs: legs({ hip: 34, knee: 62, out: 6 }, { hip: 30, knee: 58, out: 6 }), arms: arms({ swing: -30, elbow: 40, out: 18 }, { swing: 20, elbow: 96, out: 14 }), lean: 20 },
    { legs: legs({ hip: 54, knee: 88, out: 6, toe: 30 }, { hip: -8, knee: 30, out: 6, toe: 36 }), arms: arms({ swing: 24, elbow: 80, out: 26 }, { swing: 176, elbow: 6, out: 10 }), lean: -6, lift: 5 },
    { legs: legs({ hip: 14, knee: 26, out: 8 }, { hip: 8, knee: 22, out: 8 }), arms: arms({ swing: 34, elbow: 90, out: 24 }, { swing: 120, elbow: 86, out: 20 }), lean: 4, lift: 1 }
  ],
  /** Arms round whoever is in front of him, and a slap on the back. */
  hug: [
    { legs: legs({ hip: 14, knee: 18, out: 6 }, { hip: -8, knee: 14, out: 6 }), arms: arms({ swing: 88, elbow: 34, out: -4 }, { swing: 74, elbow: 40, out: -4 }), lean: 12 },
    { legs: legs({ hip: 18, knee: 28, out: 6 }, { hip: -6, knee: 20, out: 6, toe: 20 }), arms: arms({ swing: 104, elbow: 24, out: -4 }, { swing: 92, elbow: 60, out: -4 }), lean: 14 }
  ],
  /** Sunk to his knees, hands on them, and then his face in them. */
  sunk: [
    { legs: legs({ hip: 24, knee: 120, out: 8, toe: 40 }, { hip: 24, knee: 120, out: 8, toe: 40 }), arms: arms({ swing: 26, elbow: 14, out: 10 }, { swing: 26, elbow: 14, out: 10 }), lean: 20, nod: 30 },
    { legs: legs({ hip: 28, knee: 122, out: 8, toe: 40 }, { hip: 28, knee: 122, out: 8, toe: 40 }), arms: arms({ swing: 92, elbow: 108, out: -20 }, { swing: 92, elbow: 108, out: -20 }), lean: 26, nod: 30 }
  ],
  /** Hands on his head, then hands on his hips and his eyes on the grass. */
  sad: [
    { legs: legs({ hip: 4, knee: 6, out: 6 }, { hip: -2, knee: 4, out: 6 }), arms: arms({ swing: 128, elbow: 118, out: -34 }, { swing: 128, elbow: 118, out: -34 }), lean: 6, nod: 26 },
    { legs: legs({ hip: 4, knee: 6, out: 6 }, { hip: -2, knee: 4, out: 6 }), arms: arms({ swing: -26, elbow: 74, out: 46 }, { swing: -26, elbow: 74, out: 46 }), lean: 14, nod: 38 }
  ],
  /** A keeper on his toes, weight one way and then the other. */
  ready: [
    { legs: legs({ hip: 30, knee: 48, out: 14 }, { hip: 26, knee: 44, out: 14 }), arms: arms({ swing: 34, elbow: 44, out: 46 }, { swing: 34, elbow: 44, out: 46 }), lean: 22 },
    { legs: legs({ hip: 38, knee: 60, out: 18 }, { hip: 34, knee: 56, out: 18 }), arms: arms({ swing: 40, elbow: 40, out: 52 }, { swing: 40, elbow: 40, out: 52 }), lean: 26 }
  ],
  /** Across his line, feet never crossing. */
  shuffle: [
    { legs: legs({ hip: 26, knee: 42, out: 26 }, { hip: 26, knee: 42, out: 22 }), arms: arms({ swing: 34, elbow: 44, out: 50 }, { swing: 34, elbow: 44, out: 50 }), lean: 20 },
    { legs: legs({ hip: 28, knee: 44, out: 2 }, { hip: 30, knee: 48, out: 4 }), arms: arms({ swing: 34, elbow: 44, out: 42 }, { swing: 34, elbow: 44, out: 42 }), lean: 20, lift: 1 }
  ],
  /** The ball gathered into his chest. */
  hold: [
    { legs: legs({ hip: 8, knee: 12, out: 6 }, { hip: 0, knee: 8, out: 6 }), arms: arms({ swing: 34, elbow: 74, out: -6 }, { swing: 34, elbow: 74, out: -6 }), lean: 8, ball: true }
  ],
  /** To his right: the push, full stretch, and the landing. */
  dive: [
    { legs: legs({ hip: 8, knee: 34, out: 26 }, { hip: 28, knee: 58, out: 8 }), arms: arms({ swing: 118, elbow: 24, out: -10 }, { swing: 128, elbow: 14, out: -20 }), lean: 8, roll: 38 },
    { legs: legs({ hip: -6, knee: 26, out: 20, toe: 30 }, { hip: 10, knee: 44, out: 4, toe: 30 }), arms: arms({ swing: 158, elbow: 10, out: 12 }, { swing: 172, elbow: 4, out: -6 }), lean: 6, roll: 78, lift: 5 },
    { legs: legs({ hip: 18, knee: 46, out: 14 }, { hip: 34, knee: 66, out: 0 }), arms: arms({ swing: 142, elbow: 30, out: 14 }, { swing: 160, elbow: 18, out: -6 }), lean: 14, roll: 88 }
  ],
  /** On the bench, and up off it. */
  sit: [
    { legs: legs({ hip: 82, knee: 84, out: 6 }, { hip: 76, knee: 78, out: 6 }), arms: arms({ swing: 34, elbow: 42, out: 4 }, { swing: 34, elbow: 42, out: 4 }), lean: 14 }
  ],
  /** A photographer sat on the grass, knees up and camera at his eye. */
  snap: [
    { legs: legs({ hip: 112, knee: 118, out: 12 }, { hip: 104, knee: 112, out: 14 }), arms: arms({ swing: 66, elbow: 84, out: -2 }, { swing: 66, elbow: 84, out: -2 }), lean: 16 }
  ],
  /** A linesman with his flag arm out. */
  flag: [
    { legs: legs({ hip: 2, knee: 4, out: 4 }, { hip: 0, knee: 4, out: 4 }), arms: arms({ swing: 4, elbow: 10, out: 10 }, { swing: 176, elbow: 2, out: 12 }) }
  ]
} satisfies Record<string, readonly Posture[]>;

/** The same posture the other way about. */
function mirrored(p: Posture): Posture {
  return {
    ...p,
    legs: [p.legs[1], p.legs[0]],
    arms: [p.arms[1], p.arms[0]],
    roll: -(p.roll ?? 0),
    twist: -(p.twist ?? 0)
  };
}

export const ACTIONS = { ...POSTURES, diveLeft: POSTURES.dive.map(mirrored) };
export type Action = keyof typeof ACTIONS;
