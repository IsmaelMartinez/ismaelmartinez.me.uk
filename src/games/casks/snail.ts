/** Somebody small who is going the same way as he is. He is wherever he has not been noticed yet, and has gone on by the time anybody is back. */
import type { Ctx } from './brush';
import { inked } from './pixels';
import { rowsOf } from './puppet';
import { snailAt } from './quips';
import type { Story } from './beats';
import { picture } from './tones';

const SNAIL = rowsOf(`
  ...aabb.....
  ..aabbbc....
  .aabddbc.p.p
  .abdccdbcs.s
  .abdcdbbcss.
  .bbbddbcSsss
  .SbbbbcSssss
  SSSSSSSSSSs.`);
/** The light is on the left whichever way he goes. */
const TURNED = rowsOf(`
  .....aabb...
  ....aabbbc..
  p.p.aabddbc.
  s.sabdccdbc.
  .ssabdcdbbc.
  sssSabddbbc.
  ssssSbbbbcS.
  .sSSSSSSSSSS`);
const PAINT = { a: '#f4b09a', b: '#d0606c', c: '#8e3850', d: '#5e2742', s: '#e6cfa2', S: '#b0936c', p: '#33283c' };
/** For the test: the drawings, with their colours. */
export const HIM = [[SNAIL, PAINT], [TURNED, PAINT]] as const;

/** By the middle of his foot; -1 faces left. */
export function drawSnail(ctx: Ctx, x: number, y: number, face: 1 | -1 = 1): void {
  inked(ctx, `snail${face}`, 0, x, y, [14, 18, 14, 4], c => picture(c, face > 0 ? SNAIL : TURNED, PAINT, -12, -16));
}

/** At the foot of the steps, at the top of them, and by the road down the hill. */
const STANDS: Readonly<Record<'up' | 'down' | 'lane', readonly [number, number, 1 | -1]>> = { up: [604, 302, -1], down: [104, 306, 1], lane: [120, 306, -1] };
/** Once he has been noticed he stays for as long as somebody is there to see him, and not a second longer. */
let seen = { at: '', clock: 0 };
export function snailOn(ctx: Ctx, s: Story, at: keyof typeof STANDS, clock: number): void {
  if (!snailAt(s, at) && (seen.at !== at || Math.abs(clock - seen.clock) > 1)) return;
  seen = { at, clock };
  if (s.weather !== 'fog') drawSnail(ctx, ...STANDS[at]);
}
