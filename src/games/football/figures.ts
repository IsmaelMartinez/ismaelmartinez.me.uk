/**
 * The cabinet's close-ups: the striker on the title screen, the keeper and the
 * taker of a shootout, the man on the team sheet and the side with the cup.
 *
 * They are the men on the pitch and nobody else: the same skeleton (`rig.ts`)
 * and the same colouring (`sprites.ts`), seen from nearer the ground at not
 * quite twice the detail, then drawn at {@link PIX} framebuffer pixels to the
 * pixel. So a new pose is a line of joint angles here as it is there, and a
 * close-up can never look like a different game. Only what the pitch is too
 * far away to show is added: a face, a badge, trimmed cuffs and socks.
 */
import { ACTIONS, drawFigure, stride, type Drawing, type Posture } from './rig';
import { PALETTE, bake, dress, luma, numberInk, paintFigure, shade, tones, type Look, type Strip } from './sprites';

/** What a close-up wears, and who is wearing it. */
export interface Outfit extends Strip, Look {
  keeper?: boolean;
  number?: number;
}

/** Framebuffer pixels to one pixel of a close-up. */
export const PIX = 2;

/** Every close-up is drawn on this grid, his feet at (`ax`, `ay`) of it. */
const GRID = { w: 100, h: 88, ax: 50, ay: 74 };
/** Where those feet are in the finished picture. */
export const FOOT = { x: GRID.ax * PIX, y: GRID.ay * PIX } as const;

/** Detail, in pixels to one of the match sprite's: a man celebrating, or sitting for his picture. */
const ZOOM = 1.5;
/** A keeper has to stand under his own crossbar. */
const KEEPER_ZOOM = 1.25;
const HERO = 2;
/** The taker is on our side of the ball, so he is a little nearer than the keeper. */
const TAKER_ZOOM = 1.85;
/** How far down the camera looks, in degrees: nearly level. */
const TILT = 14;

/*
 * Heads. o line, k K j hair with its light and shade, s S d skin with its light
 * and shade, b brow, w e eye, m the open mouth, t teeth.
 */
const FACE = [
  '...ooooo...',
  '..oKKKkko..',
  '.okKKkkkko.',
  '.okkkkkkjo.',
  '.okSSSskjo.',
  'oskbbsbbkdo',
  'osSwesewsdo',
  '.oSSSsssdo.',
  '.oSSsddsdo.'
];
const CALM = [...FACE, '.osSmmmsdo.', '..osssddo..', '...ooooo...'];
/** Wide-eyed: with his brows down a cheering man looks furious. */
const CHEER = [...FACE.slice(0, 5), 'oskSSSsskdo', ...FACE.slice(6, 9), '.osmtttmdo.', '..osmmddo..', '...ooooo...'];
/** Eyes shut, shouting. */
const ROAR = [...FACE.slice(0, 6), 'osSbbsbbsdo', '.oSSSsssdo.', '.osmmmmmdo.', '.osmtttmdo.', '..osmmmdo..', '...ooooo...'];
/** For the keepers, who are further off. */
const SMALL = [
  '..ooooo..',
  '.oKKkkko.',
  'okKkkkkjo',
  'okkSSskjo',
  'okbbsbbjo',
  'oSwesewdo',
  '.oSSssdo.',
  '.osmmsdo.',
  '..osddo..',
  '..ooooo..'
];
const BEHIND = [
  '...ooooo...',
  '..oKKKkko..',
  '.okKKkkkko.',
  '.okKkkkkjo.',
  '.okkkkkkjo.',
  'oskkkkkkjdo',
  'odkkkkkjjdo',
  '.okkkkkjjo.',
  '.ojkkkjjjo.',
  '..ojjjjjo..',
  '..osssddo..',
  '...ooooo...'
];
/** The same, a size up, for the man on the title screen. */
const HERO_ASIDE = [
  '....oooooo...',
  '..ooKKKkkkoo.',
  '.okKKKKkkkkko',
  '.okKKkkkkkkko',
  'okkkkkkkkkkko',
  'okkkkkkkSSSso',
  'okkkjkkSbbSbo',
  'ojkjosdSSweSo',
  '.ojjosdSSweSo',
  '.ojjjdsSSSSSSo',
  '..ojjdssssSSo.',
  '...oodsssmmo..',
  '....odssmtto..',
  '....oddssso...',
  '.....ooooo....'
];

function headInk(who: Look): Record<string, string> {
  const [dark, base, light] = tones(who.skin);
  const fair = luma(who.hair) > 130;
  return {
    o: PALETTE.outline,
    k: who.hair,
    K: shade(who.hair, luma(who.hair) < 40 ? 2 : 1),
    j: shade(who.hair, -1),
    s: base,
    S: light,
    d: dark,
    b: fair ? shade(who.hair, -2) : PALETTE.boot,
    w: PALETTE.white,
    e: PALETTE.black,
    m: PALETTE.titleRuleDark,
    t: PALETTE.white
  };
}

interface Close {
  pose: Posture;
  /** Degrees clockwise from facing away from us. */
  angle: number;
  head: readonly string[];
  zoom?: number;
  tilt?: number;
  /** The other way about, for a head drawn looking right. */
  flip?: boolean;
}

function drawingOf({ pose, angle, zoom = ZOOM, tilt = TILT }: Close): Drawing {
  return drawFigure(pose, angle, { zoom, tilt, ...GRID, headless: true });
}

const HANDS = new Map<Close, Drawing['hands']>();

/** Where his hands are. Asked every frame, and the drawing it is read off costs a whole figure, so it is drawn once. */
function handsOf(shot: Close): Drawing['hands'] {
  let hands = HANDS.get(shot);
  if (!hands) HANDS.set(shot, (hands = drawingOf(shot).hands));
  return hands;
}

/** Bake a close-up: the man at one pixel to the pixel, then the whole of him at {@link PIX}. */
function closeUp(fit: Outfit, shot: Close): HTMLCanvasElement {
  const drawing = drawingOf(shot);
  const small = bake(GRID.w, GRID.h, ctx => {
    paintFigure(ctx, drawing, dress(fit, fit, fit.keeper), fit.keeper ? -1 : (fit.number ?? -1), numberInk(fit));
    if (drawing.badge && !fit.stripe) {
      ctx.fillStyle = numberInk(fit);
      ctx.fillRect(drawing.badge[0], drawing.badge[1], 1, 2);
    }
    const ink = headInk(fit);
    const rows = shot.head;
    const left = drawing.head[0] - (rows[0].length >> 1);
    const top = drawing.head[1] - (rows.length >> 1);
    rows.forEach((row, y) => {
      for (let i = 0; i < row.length; i++) {
        const colour = ink[row[shot.flip ? row.length - 1 - i : i]];
        if (!colour || drawing.covers(left + i, top + y)) continue;
        ctx.fillStyle = colour;
        ctx.fillRect(left + i, top + y, 1, 1);
      }
    });
  });
  return enlarge(small);
}

/** A picture at {@link PIX} framebuffer pixels to the pixel. */
export function enlarge(small: HTMLCanvasElement): HTMLCanvasElement {
  return bake(small.width * PIX, small.height * PIX, ctx => ctx.drawImage(small, 0, 0, small.width * PIX, small.height * PIX));
}

/** The title screen's striker: set, winding up, leaning away with his leg through the ball, and landing. */
export type VolleyPose = 'set' | 'wind' | 'strike' | 'land';

const VOLLEYS: Readonly<Record<VolleyPose, Posture>> = {
  set: ACTIONS.stand[1],
  wind: {
    legs: [{ hip: 16, knee: 24 }, { hip: -44, knee: 86, toe: 30 }],
    arms: [{ swing: 66, elbow: 24, out: 34 }, { swing: -52, elbow: 30, out: 30 }],
    lean: 6,
    twist: -18
  },
  strike: {
    legs: [{ hip: -4, knee: 10 }, { hip: 98, knee: 6, toe: 40 }],
    arms: [{ swing: 82, elbow: 14, out: 30 }, { swing: -66, elbow: 10, out: 30 }],
    lean: -26,
    twist: 26,
    nod: 14
  },
  land: { ...ACTIONS.kick[2], lean: 2 }
};

export function volley(fit: Outfit, pose: VolleyPose = 'strike'): HTMLCanvasElement {
  return closeUp(fit, { pose: VOLLEYS[pose], angle: 98, head: HERO_ASIDE, zoom: HERO });
}

/** The keeper on his line: knees bent, gloves out, facing the taker. */
export function keeperReady(fit: Outfit): HTMLCanvasElement {
  const pose: Posture = {
    legs: [{ hip: 34, knee: 58, out: 24 }, { hip: 34, knee: 58, out: 24 }],
    arms: [{ swing: 10, elbow: 128, out: 66, fore: 48 }, { swing: 10, elbow: 128, out: 66, fore: 48 }],
    lean: 14
  };
  return closeUp(fit, { pose, angle: 180, head: SMALL, zoom: KEEPER_ZOOM });
}

/** The keeper going to the right of the picture: pushing off, at full stretch, and down on his side. */
export type DivePose = 'push' | 'fly' | 'down';

/** Both arms past his ears, a glove either side of the ball. */
const REACH: Posture['arms'] = [{ swing: 166, elbow: 8, out: 10 }, { swing: 166, elbow: 8, out: 10 }];
const DIVES: Readonly<Record<DivePose, Close>> = {
  push: { pose: { ...ACTIONS.diveLeft[0], arms: REACH }, angle: 180, head: SMALL, zoom: KEEPER_ZOOM },
  fly: { pose: { ...ACTIONS.diveLeft[1], arms: REACH, roll: -72, lift: 0 }, angle: 180, head: SMALL, zoom: KEEPER_ZOOM },
  down: { pose: { ...ACTIONS.diveLeft[2], arms: REACH, lift: 0 }, angle: 180, head: SMALL, zoom: KEEPER_ZOOM }
};

/** How far a diving keeper's gloves are from the feet of his picture. */
export function glovesOf(pose: DivePose): { x: number; y: number } {
  const hands = handsOf(DIVES[pose]);
  return { x: ((hands[0][0] + hands[1][0]) / 2 - GRID.ax) * PIX, y: ((hands[0][1] + hands[1][1]) / 2 - GRID.ay) * PIX };
}

export function keeperStretch(fit: Outfit, pose: DivePose = 'fly'): HTMLCanvasElement {
  return closeUp(fit, DIVES[pose]);
}

/** What a taker is doing: waiting, his run-up, drawing his leg back, through the ball, watching it, and what he makes of it. */
export type TakerPose = 'wait' | 'left' | 'right' | 'swing' | 'struck' | 'watch' | 'joy' | 'sorry';

const TAKER: Readonly<Record<TakerPose, Posture>> = {
  wait: ACTIONS.sad[1],
  left: stride(2, 0.7),
  right: stride(6, 0.7),
  swing: {
    legs: [{ hip: 14, knee: 20 }, { hip: -34, knee: 78, toe: 30 }],
    arms: [{ swing: 56, elbow: 20, out: 46 }, { swing: -40, elbow: 24, out: 34 }],
    lean: 10,
    twist: -16
  },
  // The leg is across him and up, or from behind there would be nothing of it to see.
  struck: {
    legs: [{ hip: -6, knee: 8, toe: 20 }, { hip: 48, knee: 6, out: 40, toe: 30 }],
    arms: [{ swing: 30, elbow: 16, out: 74 }, { swing: -46, elbow: 14, out: 36 }],
    lean: -8,
    roll: -10
  },
  watch: ACTIONS.stand[1],
  joy: ACTIONS.cheer[1],
  sorry: ACTIONS.sad[0]
};

/** The taker from behind, a little of his right side towards us. */
export function takerBack(fit: Outfit, pose: TakerPose): HTMLCanvasElement {
  const posture = pose === 'wait' ? { ...TAKER.wait, nod: 0, lean: 4 } : TAKER[pose];
  return closeUp(fit, { pose: posture, angle: pose === 'joy' || pose === 'sorry' ? 0 : 14, head: BEHIND, zoom: TAKER_ZOOM });
}

const up = (out: number, elbow = 6) => ({ swing: 174, elbow, out });
/** How each man celebrates. */
const CHEERS: readonly Close[] = [
  // Both fists to the sky, off one foot.
  { pose: { ...ACTIONS.cheer[1], lift: 0 }, angle: 172, head: CHEER },
  // One fist punched up, the other pumped at his side.
  {
    pose: {
      legs: [{ hip: 26, knee: 30, out: 12 }, { hip: -16, knee: 14, out: 10 }],
      arms: [{ swing: 14, elbow: 122, out: 28 }, up(16)],
      lean: 2,
      roll: 6
    },
    angle: 160,
    head: ROAR
  },
  // Arms out like wings, wheeling away.
  {
    pose: {
      legs: [{ hip: 34, knee: 62, out: 4 }, { hip: -20, knee: 16, out: 6 }],
      arms: [{ swing: 6, elbow: 4, out: 78 }, { swing: 6, elbow: 4, out: 104 }],
      lean: 6,
      roll: -12
    },
    angle: 196,
    head: CHEER
  },
  // Flexing, feet planted, roaring.
  {
    pose: {
      legs: [{ hip: 8, knee: 12, out: 16 }, { hip: 8, knee: 12, out: 16 }],
      arms: [{ swing: 0, elbow: 172, out: 82, fore: 4 }, { swing: 0, elbow: 172, out: 82, fore: 4 }]
    },
    angle: 180,
    head: ROAR
  }
];

/** Both hands under the cup. */
const LIFT: Close = {
  pose: { legs: [{ hip: 4, knee: 6, out: 9 }, { hip: 4, knee: 6, out: 9 }], arms: [up(6), up(6)] },
  angle: 180,
  head: CHEER
};

/** A player celebrating, each `pose` his own way; the captain has his hands under the cup. */
export function winner(fit: Outfit, captain: boolean, pose = 0): HTMLCanvasElement {
  return closeUp(fit, captain ? LIFT : CHEERS[pose % CHEERS.length]);
}

/** How far above his feet the captain holds the foot of the cup. */
export function captainReach(): number {
  return (GRID.ay - handsOf(LIFT)[0][1]) * PIX;
}

/** A player sitting for his picture, `w` by `h`: head and chest, looking at the camera. */
export function portrait(fit: Outfit, w: number, h: number): HTMLCanvasElement {
  const shot: Close = { zoom: 1.65, pose: { ...ACTIONS.stand[0], lean: 0, legs: [{ hip: 0, knee: 0 }, { hip: 0, knee: 0 }] }, angle: 180, head: CALM };
  const whole = closeUp(fit, shot);
  const [hx, hy] = drawingOf(shot).head;
  return bake(w, h, ctx => ctx.drawImage(whole, Math.round(w / 2) - (hx * PIX + 1), 18 - hy * PIX));
}

/** The cup, `g` gold with its light and shade, `b` the champion's colours on the plinth. */
const CUP = [
  '..oooooooooooooooo..',
  '.oGGGGGGGGGGGggggdo.',
  '..oooooooooooooooo..',
  '.oogGGgggggggggddoo.',
  'oGoogGGggggggggdoogo',
  'ogo.oGGggggggddo.odo',
  'ogo.oGGggggggddo.odo',
  'ogoogGGggggggddoogo.',
  '.oggoGGggggggddogdo.',
  '..ooooGggggggdoooo..',
  '.....oGgggggdo......',
  '......oGgggdo.......',
  '.......oGgdo........',
  '.......oGgdo........',
  '......oGgggdo.......',
  '.....oooooooooo.....',
  '....okkkkkkkkkko....',
  '....obbbbbbbbbbo....',
  '....obbbbbbbbbbo....',
  '....okkkkkkkkkko....',
  '....oooooooooooo....'
];

/** The size of the finished cup. */
export const CUP_SIZE = { w: CUP[0].length * PIX, h: CUP.length * PIX } as const;

/** The cabinet's own trophy, meant to look like no other. */
export function cup(band: string): HTMLCanvasElement {
  const ink: Record<string, string> = {
    o: PALETTE.outline,
    G: PALETTE.goldLight,
    g: PALETTE.gold,
    d: PALETTE.goldDark,
    k: PALETTE.camera,
    b: band
  };
  return enlarge(
    bake(CUP[0].length, CUP.length, ctx =>
      CUP.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const colour = ink[row[x]];
          if (!colour) continue;
          ctx.fillStyle = colour;
          ctx.fillRect(x, y, 1, 1);
        }
      })
    )
  );
}
