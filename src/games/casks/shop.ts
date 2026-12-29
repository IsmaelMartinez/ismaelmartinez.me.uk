/** The button shop: a very small room with four thousand drawers in it. */
import { slab, type Ctx } from './brush';
import { H, WIDTH } from './places';

export function shopRoom(ctx: Ctx): void {
  slab(ctx, '#8a6a4a', 0, 0, WIDTH.shop, H);
  slab(ctx, '#5a4030', 0, 290, WIDTH.shop, H - 290);
}

export function shopNear(_ctx: Ctx): void {}
