/**
 * The beach, last night. For now it is the beach of the morning with the day
 * put out, a fire and a moon, and Fernando in the flesh: everything he puts
 * out is where Paco finds it.
 */
import { hash01 } from '../engine';
import { drawCask, drawCow, drawCrab, drawDonkey, drawGull, drawLeaving, drawTin, drawTowel } from './animals';
import { beach, beachNear, posts, prints, strayTrumpet, thistle } from './beach';
import { glow, oval, poly, slab, type Ctx } from './brush';
import { drawFernando, type Stance } from './fernando';
import { relight } from './lastnight';
import { inked } from './pixels';
import { H, WIDTH } from './places';
import type { Frame } from './render';
import type { Speaker } from './story';

const WIDE = WIDTH.night;
/** Where the sea stops and the sky starts. */
const LINE = 176;
const MOON: readonly [number, number] = [560, 52];
const FIRE: readonly [number, number] = [768, 306];

/** What stands still, a wash of night over it, and the sky behind it all. */
export function lastBeach(ctx: Ctx): void {
  beach(ctx, true);
  relight(ctx, [[FIRE[0] / 2, FIRE[1] / 2, 150, 1], [645, 58, 26, 0.9]], 0.06);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  for (let y = 0; y < 40; y++) for (let i = 0; i < 3; i++) if (hash01(i, y) > 0.35) slab(ctx, y % 3 ? '#9db4d0' : '#fff3cc', MOON[0] + (hash01(i + y * 3, 5) - 0.5) * (20 + y * 4), LINE + 4 + y * 2, 6 + y / 3, 2);
  slab(ctx, '#46689c', 0, LINE, WIDE, 4);
  slab(ctx, '#1f376e', 0, LINE, WIDE, H - LINE);
  for (let i = 0; i < 150; i++) slab(ctx, i % 4 ? '#8ea6d0' : '#fff6d8', Math.floor(hash01(i, 3) * WIDE / 2) * 2, Math.floor(hash01(i, 7) ** 1.4 * 80) * 2, 2, 2);
  ['#35548c', '#2a4679', '#1c2f66', '#152458', '#0f1a44'].forEach((c, i) => slab(ctx, c, 0, 0, WIDE, LINE - i * 34));
  ctx.restore();
}

export function lastBeachNear(ctx: Ctx, wide: number): void {
  beachNear(ctx, wide);
  relight(ctx, []);
}

/** The sky is behind the sand, so it is the last thing painted there, and the moon goes in front of it. */
function moon(ctx: Ctx, hidden: boolean): void {
  const [x, y] = MOON;
  glow(ctx, x, y, 70, '200,214,255');
  oval(ctx, '#efe4c2', x, y, 26);
  oval(ctx, '#fffbe6', x - 2, y - 2, 23);
  for (const [dx, dy, r] of [[-8, -6, 5], [8, 8, 7], [4, -12, 3]]) oval(ctx, '#e2d6b4', x + dx, y + dy, r);
  if (hidden) for (const [dx, dy, r] of [[-26, 10, 20], [0, 2, 26], [26, 10, 20], [48, 14, 13]]) oval(ctx, '#5a6e98', x + dx, y + dy, r, r * 0.7);
}

const walks = (i: number): Stance => ({
  near: ([[7, 0], [1, 0], [-6, 1], [0, 4]] as const)[i], far: ([[-6, 1], [0, 4], [7, 0], [1, 0]] as const)[i], hip: i % 2 ? -16 : -15, lean: 1, hat: 'off',
  nearArm: [[-6, 2], [-9, 8]], farArm: [[6, 3], [11, 4]]
});
const STANDS: Stance = { hat: 'off' };
const SPEAKS: Stance = { hat: 'off', open: 'both', farArm: [[7, 1], [14, -4]], nearArm: [[-6, 2], [-12, -4]] };

/** Everybody and everything on it, in the order they stand. */
export function drawLastBeach(ctx: Ctx, f: Frame, t: number, says: (who: Speaker) => boolean, notYet: string): void {
  const { flags } = f.story;
  const at = (who: Speaker) => (f.still && !says(who) ? 0 : f.clock);
  moon(ctx, !!flags.blanket);
  if (flags.waltzed) prints(ctx);
  posts(ctx);
  strayTrumpet(ctx);
  const lick = Math.round(Math.sin(t * 7) * 2) * 2;
  glow(ctx, ...FIRE, 80, '255,170,80');
  for (const [c, half, high] of [['#c9452c', 14, 34], ['#f0903a', 10, 24], ['#ffe08a', 5, 14]] as const) poly(ctx, c, FIRE[0] - half, FIRE[1], FIRE[0] + lick / 2, FIRE[1] - high - lick, FIRE[0] + half, FIRE[1]);
  drawGull(ctx, 895, 214, says('gull'), at('gull'));
  inked(ctx, 'thistle', 0, 964, 296, [36, 66, 36, 6], c => thistle(c, 0, 0, 0));
  if (flags.laid) drawTowel(ctx, 1108, 314, !flags.guarded);
  if (flags.guarded) drawCow(ctx, 1112, 310, says('cow'), at('cow'));
  // On her feet, in her sunglasses.
  else drawLeaving(ctx, 1274, 304, 0);
  if (f.line?.key === 'nt.tin.down') drawTin(ctx, 1106, 308);
  drawCrab(ctx, 256, 326, t, flags.bottled ? 'bottle' : null);
  drawDonkey(ctx, 648, 292, says('donkey'), at('donkey'));
  // He is not there yet, but somebody has kept his place.
  oval(ctx, 'rgba(20,16,50,0.35)', 634, 324, 42, 8);
  drawCask(ctx, 598, 303, 0.75, '');
  drawCask(ctx, 698, 303, 0.75, flags.lidded ? notYet : ' ');
  const { x, y, face, stride, walking } = f.paco;
  const lies = f.line && ['nt.bed.fits', 'nt.bed.seen', 'nt.bed.shout', 'nt.bed.tell', 'nt.bed.asleep'].includes(f.line.key);
  drawFernando(ctx, lies ? 634 : x, lies ? 326 : y, { ...(lies ? { hat: 'off', hip: -6, shut: f.line?.key === 'nt.bed.asleep' } : walking ? walks(Math.floor(stride / (Math.PI / 2)) % 4) : says('fernando') ? SPEAKS : STANDS), face }, says('fernando'), at('fernando'));
}
