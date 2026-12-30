/**
 * The cabinet's close-ups: the striker on the title screen, the keeper and the
 * taker of a shootout, the man on the team sheet and the side with the cup.
 *
 * They are one modelled footballer, posed and photographed by
 * `scripts/arcade/footballers.py` and brought down to the framebuffer's own
 * pixels, each one saying what it is made of and how much light it has
 * (`closeups.ts`). The colours are put on here from the side's own strip, in
 * more tones than the match sprites have room for (`ramp` and `skinRamp`), so
 * any side's kit goes on any man. A new pose is a line of
 * joint angles in that script, never a drawing.
 */
import { CLOSEUPS, INKS, MATERIALS, type Closeup } from './closeups';
import { GLYPHS, GLYPH_H, GLYPH_W } from './font';
import { PALETTE, bake, luma, numberInk, ramp, shade, skinRamp, type Look, type Ramp, type Strip } from './sprites';

/** What a close-up wears, and who is wearing it. */
export interface Outfit extends Strip, Look {
  keeper?: boolean;
  number?: number;
}

type Name = keyof typeof CLOSEUPS;
type Material = (typeof MATERIALS)[number];

/** Every figure's canvas, and where in it his feet are. */
const CANVAS = { w: 200, h: 176 };
export const FOOT = { x: 100, y: 148 } as const;

const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_!#$%&()*+,./:;<=>?@[]^{|}~';
const shot = (name: Name): Closeup => CLOSEUPS[name];

/** The seven tones of everything a figure is made of. */
type Wardrobe = Partial<Record<Material, Ramp>>;
const flat = (hex: string): Ramp => [hex, hex, hex, hex, hex, hex, hex];

function wardrobe(fit: Outfit): Wardrobe {
  const kit = ramp(fit.primary);
  const trim = ramp(fit.trim);
  const skin = skinRamp(fit.skin);
  const fair = luma(fit.hair) > 130;
  const boot = ramp(PALETTE.boot);
  return {
    kit,
    stripe: ramp(fit.stripe ?? fit.primary),
    trim,
    cuff: fit.keeper ? ramp(PALETTE.white) : trim,
    sock: kit,
    skin,
    hand: fit.keeper ? ramp(PALETTE.glove) : skin,
    band: fit.keeper ? ramp(PALETTE.white) : skin,
    sleeve: fit.keeper ? kit : skin,
    hair: ramp(fit.hair),
    boot,
    sole: ramp(shade(PALETTE.hairGrey, -3)),
    flash: flat(PALETTE.white),
    white: flat(PALETTE.white),
    teeth: flat(PALETTE.white),
    pupil: flat(PALETTE.black),
    brow: flat(fair ? shade(fit.hair, -3) : luma(fit.hair) > 60 ? shade(fit.hair, -2) : PALETTE.boot),
    mouth: flat(shade(PALETTE.triangleOutline, -1)),
    lip: [skin[6], skin[0], skin[1], skin[1], skin[1], skin[2], skin[6]]
  };
}

/** Paint a figure's pixels, a line round him, and whatever `after` adds to the cloth. */
function paint(
  ctx: CanvasRenderingContext2D,
  { w, h, runs }: Closeup,
  left: number,
  top: number,
  wear: Wardrobe,
  after?: (dab: (x: number, y: number, on: readonly Material[], hex: string) => void) => void
): void {
  const inks = new Uint8Array(w * h);
  let at = 0;
  for (let i = 0; i < runs.length; i += 2) {
    const many = CODE.indexOf(runs[i + 1]) + 1;
    inks.fill(INKS[CODE.indexOf(runs[i])], at, at + many);
    at += many;
  }
  const ink = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : inks[y * w + x]);
  ctx.fillStyle = PALETTE.outline;
  for (let y = -1; y <= h; y++) {
    for (let x = -1; x <= w; x++) {
      if (!ink(x, y) && (ink(x - 1, y) || ink(x + 1, y) || ink(x, y - 1) || ink(x, y + 1))) ctx.fillRect(left + x, top + y, 1, 1);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; ) {
      const v = ink(x, y);
      let end = x + 1;
      while (end < w && ink(end, y) === v) end++;
      const cloth = v ? wear[MATERIALS[v >> 3]] : undefined;
      if (cloth) {
        ctx.fillStyle = cloth[v & 7];
        ctx.fillRect(left + x, top + y, end - x, 1);
      }
      x = end;
    }
  }
  after?.((x, y, on, hex) => {
    // Print goes on the cloth, and not on the arm in front of it.
    const v = ink(x - left, y - top);
    if (!v || !on.includes(MATERIALS[v >> 3]) || (v & 7) === 6) return;
    ctx.fillStyle = hex;
    ctx.fillRect(x, y, 1, 1);
  });
}

const SHIRT = ['kit', 'stripe'] as const;

function closeUp(fit: Outfit, name: Name, print: 'back' | 'front' | null = 'front'): HTMLCanvasElement {
  const figure = shot(name);
  return bake(CANVAS.w, CANVAS.h, ctx =>
    paint(ctx, figure, FOOT.x + figure.x, FOOT.y + figure.y, wardrobe(fit), dab => {
      const ink = numberInk(fit);
      if (print === 'front' && !fit.stripe) {
        // A badge over his heart: three across, coming to a point.
        const [bx, by] = figure.badge;
        ['###', '###', '.#.'].forEach((row, y) => [...row].forEach((c, x) => c === '#' && dab(FOOT.x + bx + x - 1, FOOT.y + by + y - 1, SHIRT, fit.keeper ? PALETTE.white : ink)));
      }
      if (print === 'back' && fit.number !== undefined) {
        const digits = String(fit.number);
        const size = 2;
        const wide = digits.length * (GLYPH_W + 1) * size - size;
        const x0 = FOOT.x + figure.back[0] - (wide >> 1);
        const y0 = FOOT.y + figure.back[1] - ((GLYPH_H * size) >> 1);
        [...digits].forEach((d, i) =>
          GLYPHS[d].forEach((row, y) => {
            for (let x = 0; x < GLYPH_W; x++) {
              if (!(row & (1 << (GLYPH_W - 1 - x)))) continue;
              for (let k = 0; k < size * size; k++) dab(x0 + (i * (GLYPH_W + 1) + x) * size + (k % size), y0 + y * size + Math.floor(k / size), SHIRT, ink);
            }
          })
        );
      }
    })
  );
}

/** The title screen's striker: set, winding up, leaning away with his leg through the ball, and landing. */
export type VolleyPose = 'set' | 'wind' | 'strike' | 'land';
const VOLLEYS = { set: 'volleySet', wind: 'volleyWind', strike: 'volleyStrike', land: 'volleyLand' } as const satisfies Record<VolleyPose, Name>;

export function volley(fit: Outfit, pose: VolleyPose = 'strike'): HTMLCanvasElement {
  return closeUp(fit, VOLLEYS[pose], null);
}

/** The keeper on his line: knees bent, gloves out, facing the taker. */
export function keeperReady(fit: Outfit): HTMLCanvasElement {
  return closeUp(fit, 'ready');
}

/** The keeper going to the right of the picture: pushing off, at full stretch, and down on his side. */
export type DivePose = 'push' | 'fly' | 'down';

/** How far a diving keeper's gloves are from the feet of his picture. */
export function glovesOf(pose: DivePose): { x: number; y: number } {
  const [a, b] = shot(pose).hands;
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
}

export function keeperStretch(fit: Outfit, pose: DivePose = 'fly'): HTMLCanvasElement {
  return closeUp(fit, pose);
}

/** What a taker is doing: waiting, his run-up, drawing his leg back, through the ball, watching it, and what he makes of it. */
export type TakerPose = 'wait' | 'left' | 'right' | 'swing' | 'struck' | 'watch' | 'joy' | 'sorry';
const TAKER = {
  wait: 'takerWait',
  left: 'takerLeft',
  right: 'takerRight',
  swing: 'takerSwing',
  struck: 'takerStruck',
  watch: 'takerWatch',
  joy: 'takerJoy',
  sorry: 'takerSorry'
} as const satisfies Record<TakerPose, Name>;

/** The taker from behind, a little of his right side towards us. */
export function takerBack(fit: Outfit, pose: TakerPose): HTMLCanvasElement {
  return closeUp(fit, TAKER[pose], 'back');
}

/** Both fists to the sky; one fist punched up; arms out like wings; flexing. */
const CHEERS = ['cheer0', 'cheer1', 'cheer2', 'cheer3'] as const;

/** A player celebrating, each `pose` his own way; the captain has his hands under the cup. */
export function winner(fit: Outfit, captain: boolean, pose = 0): HTMLCanvasElement {
  return closeUp(fit, captain ? 'lift' : CHEERS[pose % CHEERS.length]);
}

/** How far above his feet the captain holds the foot of the cup. */
export function captainReach(): number {
  return -shot('lift').hands[0][1];
}

/** Three heads of hair for the team sheets. */
const SITTERS = ['sit0', 'sit1', 'sit2'] as const;

/** A player sitting for his picture, `w` by `h`: head and chest, looking at the camera. */
export function portrait(fit: Outfit, w: number, h: number, sitter = 0): HTMLCanvasElement {
  const name = SITTERS[sitter % SITTERS.length];
  const whole = closeUp(fit, name);
  const [hx, hy] = shot(name).head;
  return bake(w, h, ctx => ctx.drawImage(whole, Math.round(w / 2) - FOOT.x - hx, Math.round(h * 0.4) - FOOT.y - hy));
}

/** The size of the finished cup, line and all. */
export const CUP_SIZE = { w: CLOSEUPS.cup.w + 2, h: CLOSEUPS.cup.h + 2 } as const;

/** The cabinet's own trophy, with the champion's colours round its foot. */
export function cup(band: string): HTMLCanvasElement {
  return bake(CUP_SIZE.w, CUP_SIZE.h, ctx =>
    paint(ctx, shot('cup'), 1, 1, {
      gold: [PALETTE.triangleOutline, PALETTE.goldDark, PALETTE.gold, PALETTE.goldLight, PALETTE.goldLight, PALETTE.white, PALETTE.triangleOutline],
      base: ramp(PALETTE.camera),
      band: ramp(band)
    })
  );
}
