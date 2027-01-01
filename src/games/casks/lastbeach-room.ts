/**
 * The beach by moonlight: the sky and the sea behind it, the tide right up the
 * sand, a fire that is still telling the story, and in the end a great deal of
 * cloud.
 */
import { hash01 } from '../engine';
import { beach, beachNear, prints } from './beach';
import { oval, poly, slab, type Ctx } from './brush';
import { FIRE, kept, putOut } from './lastbeach-light';
import { glow, inked, paned, paneOf, weave } from './pixels';
import { H, WIDTH } from './places';
import { rowsOf } from './puppet';
import { fill, picture, rough, shades } from './tones';

const WIDE = WIDTH.night;
/** Where the sea stops and the sky starts. */
export const LINE = 176;
/** The moon, when nobody has said anything to it. */
export const MOON = [560, 52] as const;
/** The place somebody has kept for him. */
export const HOLLOW = [634, 324] as const;

// ------------------------------------------------------------ what stands still

const AIR = shades(9, '#0b1238', '#142055', '#21377c', '#35589f', '#5d86bd');
/** Clouds with the moon on their backs: their middle, their foot, how far they go and how high they are. */
const CLOUDS = [[130, 72, 190, 30], [350, 34, 120, 16], [820, 50, 200, 30], [1050, 92, 130, 18], [1214, 36, 170, 26]] as const;

const SILVER = shades(5, '#1b2b68', '#2c4488', '#5b7ab8', '#a9bfe4', '#dbe6f8');
/** A bank of cloud: a torn top, a foot that has frayed into the air, and the light on whichever side the moon is. */
function drift(c: Ctx, x: number, foot: number, long: number, high: number, way: number, salt: number): void {
  const wide = Math.round(long / 2);
  // Heaps of all sizes, shoved together: whichever is the highest at a point is the top of it there.
  const heaps = Array.from({ length: Math.round(wide / 7) }, (_, i) => {
    const at = (hash01(i + salt, 43) * 2 - 1) * wide * 0.8;
    return [at, (4 + hash01(i + salt, 45) * 11) * (1 - 0.6 * (at / wide) ** 2), 0.4 + hash01(i + salt, 47) * 0.6] as const;
  });
  const tall = (u: number, i: number) => heaps.reduce((top, [at, r, k]) => (Math.abs(i - at) < r ? Math.max(top, Math.sqrt(1 - ((i - at) / r) ** 2) * k * (high / 2) * (1 - 0.7 * u * u)) : top), (high / 9) * Math.max(0, 1 - u * u) + rough(i, 5, salt) * 0.8);
  for (let i = -wide; i <= wide; i++) {
    const [now, next] = [tall(i / wide, i), tall((i + way * 3) / wide, i + way * 3)];
    // As flat underneath as if it had been set down on something.
    const drop = 1;
    for (let j = -Math.round(now); j < drop; j++) {
      const deep = (j + now) / (high / 2);
      const k = 0.78 - deep * 0.8 + Math.max(-0.2, Math.min(0.26, (now - next) * 0.09));
      const step = k + weave(i + 400, j + 200) * 0.16;
      slab(c, SILVER(step), Math.round(x / 2 + i) * 2, Math.round(foot / 2 + j) * 2, 2, 2);
    }
  }
  // What has come away from it.
  for (const [dx, dy, w] of [[-0.62, 6, 22], [0.5, 8, 30], [-0.1, 10, 18]]) slab(c, SILVER(0.24), Math.round((x + dx * long) / 2) * 2, foot + dy, w, 2);
}

function sky(c: Ctx): void {
  const [mx, my] = MOON;
  fill(c, 0, 0, WIDE / 2, LINE / 2 + 1, (x, y) => {
    const far = Math.hypot(x * 2 - mx, (y * 2 - my) * 1.1);
    return AIR(((y * 2) / LINE) ** 1.5 * 0.74 + 0.36 * Math.max(0, 1 - far / 190) ** 1.7 + weave(x, y) * 0.075);
  });
  for (let i = 0; i < 190; i++) {
    const [x, y] = [Math.floor((hash01(i, 3) * WIDE) / 2) * 2, Math.floor(hash01(i, 7) ** 1.5 * 78) * 2];
    if (Math.hypot(x - mx, y - my) < 74) continue;
    const big = i % 19 === 0;
    slab(c, i % 4 ? '#7f97cc' : '#fff6d8', x, y, 2, 2);
    if (big) for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) slab(c, '#8fa6d8', x + dx, y + dy, 2, 2);
  }
  for (const [x, foot, long, high] of CLOUDS) drift(c, x, foot, long, high, Math.sign(mx - x) || 1, x);
  // The islands, a tone to each, with their backs to us.
  for (const [color, edge, salt, from, to, high] of [['#22377a', '#4668ac', 5, 40, 420, 30], ['#1a2a66', '#38589c', 9, 330, 560, 17], ['#1d2f6e', '#3f60a6', 17, 700, 1010, 26]] as const) {
    for (let x = from; x < to; x += 2) {
      const u = ((x - from) / (to - from)) * 2 - 1;
      const top = Math.round(((1 - u * u) * high * (0.55 + rough(x, 34, salt) * 0.6)) / 2) * 2;
      if (top <= 0) continue;
      slab(c, color, x, LINE - top, 2, top);
      slab(c, edge, x, LINE - top, 2, 2);
    }
  }
}

const DEEP = shades(6, '#4c74b4', '#2f5398', '#234384', '#1b3472', '#162b62');
function sea(c: Ctx): void {
  fill(c, 0, LINE / 2, WIDE / 2, (H - LINE) / 2, (x, y) => DEEP(Math.max(0, (y * 2 - LINE) / 76) ** 0.7 + weave(x, y) * 0.1));
  slab(c, '#6f97cf', 0, LINE, WIDE, 2);
  // Swells, longer the nearer they come.
  for (let y = 0; y < 34; y++) {
    for (let i = 0; i < 16; i++) {
      if (hash01(i + y * 17, 21) < 0.62) continue;
      const x = Math.floor((hash01(i + y * 17, 23) * WIDE) / 2) * 2;
      const long = 8 + Math.round(hash01(i, y) * (y * 0.7)) * 2;
      slab(c, y % 3 ? '#14285e' : '#3c62a6', x, LINE + 6 + y * 2, long, 2);
    }
  }
}

/** How far up the sand it has come, in units, at a point along the beach. */
let wet: (x: number) => number = () => 220;
export const tideAt = (x: number): number => {
  const much = Math.min(1, Math.max(0, (x - 236) / 60), Math.max(0, (900 - x) / 110));
  return Math.round((wet(x / 2) * 2 + much * (17 + Math.sin(x * 0.021) * 4 + Math.sin(x * 0.053 + 1) * 2)) / 2) * 2;
};
/** It takes the sand away, so that the sea behind shows. */
function tide(c: Ctx, edge: (x: number) => number): void {
  wet = edge;
  c.save();
  c.globalCompositeOperation = 'destination-out';
  for (let x = 240; x < 896; x += 2) slab(c, '#000000', x, 200, 2, tideAt(x) - 200);
  c.restore();
  // Darker where it has only just left.
  for (let x = 240; x < 896; x += 2) slab(c, '#8a745f', x, tideAt(x), 2, 4 + Math.round(1 + Math.sin(x * 0.04)) * 2);
}

/** Somebody's shape, seen from above: a head, one arm flung out and one by his side, two legs, and at the end of them one shoe and five toes. */
function hollow(c: Ctx): void {
  const [x, y] = [HOLLOW[0] / 2, HOLLOW[1] / 2];
  const shape = rowsOf(`
    ...............rrrr..............................
    ..............rddddr.............................
    .............rdDDddr.............................
    ............rdDDdr..............rrrrrr...........
    ..rrrrr....rdDDdr..........rrrrrddddddrr..r.r....
    .rdddddr...rDDdrrrrrrrrrrrrddddddDDDDdddrrdrdr...
    rddDDDddr.rrDDddddddddddddddDDDDDDDDDDDDddddddr..
    rdDDDDDdddddDDDDDDDDDDDDDDDDDDDDDDDdllllldddddl..
    rdDDDDDDDDDDDDDDDDDDDDDDDDDDDDdlllll.....llll....
    rdDDDDDdddddDDDDDDDDDDDDDDDDDDDdddrrrr...........
    lddDDDddl.llDDDDDDDDDDDDDDDDDDDDDDDDddrrrrrr.....
    .ldddddl...ldDDdlllllldddddDDDDDDDDDDDdddddddr...
    ..lllll....ldDDddddddrr.llllldddDDDDDDDDDDDDddr..
    ............lddDDDDDDddr.....lllllldddddDDDDDdl..
    .............lllldddddl............lllllddddddl..
    .................lllll..................llllll...`);
  // What was pushed aside when he lay down: a ridge along the far side of it with the moon on top, and one on the near side that has its back to it.
  const at = (i: number, j: number): string => shape[j]?.[i] ?? '.';
  const wide = Math.max(...shape.map(row => row.length));
  const banks = Array.from({ length: shape.length + 3 }, (_, k) => Array.from({ length: wide }, (_, i) => {
    const j = k - 1;
    if (at(i, j) !== '.') return '.';
    if (at(i, j + 1) === 'r') return 'M';
    return at(i, j - 1) === 'l' ? 'n' : at(i, j - 2) === 'l' && i % 7 < 5 ? 'N' : '.';
  }).join(''));
  picture(c, banks, { M: '#fff6d6', n: '#c9a67c', N: '#7d6250' }, x * 2 - 50, y * 2 - 20);
  picture(c, shape, { r: '#8d6f58', d: '#b08c66', D: '#977558', l: '#fdf0c4' }, x * 2 - 50, y * 2 - 18);
  // Where he got up: the heel of the shoe, dug in, and what it threw up behind it.
  picture(c, '..MMM.. .MrrrM. .rDDDr. .rDDdr. ..rdl.. ..nnn..', { M: '#e9dcb4', r: '#7d6250', D: '#8d6f58', d: '#b08c66', l: '#fdf0c4', n: '#c9a67c' }, x * 2 + 58, y * 2 + 2);
}

/** What stands still, a wash of night over it, and the sky behind it all. */
export function moonlit(ctx: Ctx): void {
  const behind = kept(c => paned(c, ...paneOf(ctx), () => {
    sky(c);
    sea(c);
  }), WIDE)();
  beach(ctx, true, tide);
  hollow(ctx);
  putOut(ctx);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(behind, 0, 0);
  ctx.restore();
}

export function moonlitNear(ctx: Ctx, wide: number): void {
  beachNear(ctx, wide);
  putOut(ctx, false);
}

/** The steps of the dance, put out by the same hand as the rest. */
const steps = kept(c => {
  prints(c);
  putOut(c);
}, WIDE);
/** As many of them as there are by the time the two of them have got as far along as `to`. */
export function trodden(ctx: Ctx, to: number): void {
  const wide = Math.min(WIDE, Math.max(0, Math.floor(to / 2) * 2));
  if (wide > 0) ctx.drawImage(steps(), 0, 156, wide / 2, 24, 0, 312, wide, 48);
}

// ----------------------------------------------------------------- what moves

/** How large the moon is, where, how pink, and how much of her a cloud has: see `moonOf`. */
export interface Face {
  y: number;
  r: number;
  /** From nought to three. */
  pink: number;
  /** Looking at whoever spoke, or anywhere else. */
  shy: boolean;
}
const TONES = [['#efe4c2', '#fffbe6', '#e0d3b0', '#c3b596'], ['#f2d8c0', '#fff0de', '#e8c2ae', '#c79f94'], ['#f4c4bc', '#ffe0d6', '#eea69f', '#c67f86'], ['#f2a9b2', '#ffcccb', '#e98a96', '#b9627a']] as const;

/** She is a face to anybody who thinks so: two hollows, a cheek on either side and a sea under them. */
export function drawMoon(ctx: Ctx, m: Face): void {
  const x = MOON[0];
  const { y, r } = m;
  const [edge, body, mark, deep] = TONES[m.pink];
  glow(ctx, x, y, r * 2.6, m.pink > 1 ? '255,190,200' : '214,226,255');
  oval(ctx, edge, x, y, r);
  oval(ctx, body, x - 2, y - 2, r * 0.9);
  const z = (v: number) => Math.round((v * r) / 26 / 2) * 2;
  for (const [dx, dy, a, b] of [[-15, -12, 4, 3], [5, -18, 5, 3], [15, 12, 4, 4], [-6, 19, 5, 3]]) oval(ctx, mark, x + z(dx), y + z(dy), z(a), z(b));
  for (const dx of [-9, 7]) {
    oval(ctx, mark, x + z(dx), y + z(-4), z(6), z(5));
    if (m.pink) {
      // Looking down and to one side.
      slab(ctx, deep, x + z(dx) - 4, y + z(-3), 10, 2);
      slab(ctx, deep, x + z(dx) - 4, y + z(-3) - 2, 2, 2);
      oval(ctx, '#ee7d8e', x + z(dx * 1.6) + 1, y + z(6), z(5), z(3));
    } else slab(ctx, deep, x + z(dx) - 2 + (m.shy ? 2 : -2), y + z(-5), 4, 4);
  }
  const wide = m.pink ? 6 : 12;
  slab(ctx, deep, x - wide / 2, y + z(9), wide, 2);
  if (!m.pink) for (const dx of [-wide / 2 - 2, wide / 2]) slab(ctx, deep, x + dx, y + z(9) - 2, 2, 2);
}

/** The one she pulls over herself: three heaps on a flat foot, each with a lit side, a side of its own and a dark one, and silver along the top of it. */
const passing = kept(c => {
  const heap = (x: number, w: number, h: number) => {
    const [l, r, y] = [x - w / 2, x + w / 2, 62 - h];
    const at = (k: number) => Math.round((l + w * k) / 2) * 2;
    const up = (k: number) => Math.round((y + h * k) / 2) * 2;
    poly(c, '#e6effc', l, 62, l, up(0.5), at(0.1), up(0.22), at(0.3), y, at(0.64), y, at(0.88), up(0.2), r, up(0.52), r, 62);
    poly(c, '#a9bfe4', l + 2, 62, l + 2, up(0.54), at(0.14), up(0.28), at(0.32), y + 4, at(0.62), y + 4, at(0.85), up(0.28), r - 2, up(0.56), r - 2, 62);
    poly(c, '#cddbf4', l + 2, up(0.6), l + 2, up(0.54), at(0.14), up(0.28), at(0.32), y + 4, at(0.5), y + 4, at(0.3), up(0.34), at(0.2), up(0.6));
    poly(c, '#6f8cc6', at(0.46), 62, at(0.6), up(0.5), at(0.72), up(0.34), at(0.85), up(0.28), r - 2, up(0.56), r - 2, 62);
  };
  // Low enough for what has gone pink to look over the top of it.
  heap(120, 58, 24);
  heap(40, 62, 28);
  heap(80, 72, 38);
  poly(c, '#5b7ab8', 12, 54, 36, 50, 62, 56, 92, 50, 118, 56, 148, 52, 150, 62, 8, 62);
  poly(c, '#40589c', 8, 58, 44, 56, 96, 60, 152, 56, 156, 62, 4, 62);
  slab(c, '#dbe6f8', 4, 62, 152, 2);
}, 160, 80);
/** A cloud with the moon on it. */
export function puff(ctx: Ctx, x: number, y: number): void {
  // It comes and goes across her, so it is painted once and carried.
  ctx.drawImage(passing(), Math.round((x - 80) / 2) * 2, Math.round((y - 40) / 2) * 2, 160, 80);
}

/** The road she lays on the water, which is never the same road twice. */
export function moonroad(ctx: Ctx, t: number, bright: number): void {
  if (bright <= 0) return;
  for (let j = 0; j < 31; j++) {
    const half = 7 + j * 1.5;
    const y = LINE + 2 + j * 2;
    for (let i = 0; i < 4; i++) {
      const n = i + j * 5;
      const go = Math.floor(t * 1.7 + hash01(n, 11) * 6);
      if (hash01(n + go * 31, 13) > 0.42 + bright * 0.34) continue;
      const k = hash01(n + go * 31, 15) + hash01(n + go * 31, 17) - 1;
      const long = 4 + Math.round(hash01(n + go, 19) * (2 + j * 0.24)) * 2;
      slab(ctx, Math.abs(k) < 0.32 ? '#fff6d2' : Math.abs(k) < 0.62 ? '#c4d2ea' : '#7d9ccf', Math.round((MOON[0] + k * half * 2 - long / 2) / 2) * 2, y, long, 2);
    }
  }
}

/** The edge of the sea, breathing in its sleep. */
export function lapping(ctx: Ctx, t: number, camera: number): void {
  const from = Math.max(240, Math.floor(camera / 4) * 4 - 4);
  const to = Math.min(892, camera + 648);
  for (let x = from; x < to; x += 4) {
    const breath = Math.round(Math.sin(t * 0.7 + x * 0.011) * 1.4 + Math.sin(x * 0.09) * 0.6) * 2;
    const y = tideAt(x) + breath;
    slab(ctx, '#2f5398', x, y - 8, 4, 8);
    slab(ctx, '#dfe9fb', x, y - 2, 4, 2 + (hash01(x, 31) > 0.6 ? 2 : 0));
    if (hash01(x, 33) > 0.45) slab(ctx, '#8fb0de', x, y - 8 - Math.round(hash01(x, 35) * 2) * 2, 4, 2);
  }
}

/** One long wave, up to a point on the sand and `k` of the way there. */
export function tongue(ctx: Ctx, x: number, y: number, k: number): void {
  if (k <= 0) return;
  const top = tideAt(x) - 4;
  const tip = top + (y - top) * k;
  for (const [color, w, short] of [['#dfe9fb', 0, 0], ['#6f97cf', 4, 4], ['#35589f', 8, 10]] as const) {
    if (tip - short <= top) continue;
    poly(ctx, color, x - 40 + w, top, x + 44 - w, top, x + 26 - w, top + (tip - top) * 0.45, x + 22 - w, tip - 6 - short, x + 10 - w * 0.5, tip - short, x - 12 + w * 0.5, tip - short, x - 24 + w, tip - 8 - short, x - 28 + w, top + (tip - top) * 0.5);
  }
}

/** The lighthouse, looking round: three flat steps of light, and shut while it looks the other way. */
export function sweep(ctx: Ctx, t: number, dim: boolean): void {
  const [x, y] = [289, 95];
  const turn = Math.cos(t * 0.45);
  const reach = Math.round(turn * 18) / 18;
  const wide = Math.abs(reach);
  // Rounded at the far end, where it gives out: light does not stop at a line.
  for (const [k, open, a] of [[1, 34, 0.045], [0.88, 31, 0.04], [0.72, 24, 0.05], [0.56, 18, 0.05], [0.4, 11, 0.06]]) {
    const end = x + reach * 420 * k;
    const [up, down] = [open * wide + 4, open * wide * 0.7 + 4];
    const nose = Array.from({ length: 9 }, (_, i) => {
      const u = (i / 8) * Math.PI - Math.PI / 2;
      return [end + Math.cos(u) * reach * 46 * k, y + Math.sin(u) * (u < 0 ? up : down)];
    });
    poly(ctx, `rgba(255,240,190,${dim ? a / 2 : a})`, x, y - 4, ...nose.flat(), x, y + 4);
  }
  if (wide < 0.35) glow(ctx, x, y, 30, '255,240,190');
}

const TONGUES = [[0, 1, 30], [-9, 0.75, 20], [9, 0.7, 23], [-4, 0.85, 26]] as const;
/** The last fire of the night: `strong` from nought, when it is embers, to one. */
export function drawFire(ctx: Ctx, t: number, strong = 1): void {
  const [x, y] = FIRE;
  const frame = Math.floor(t * 9) % 12;
  const breath = Math.round(Math.sin(t * 5) * 1.4) * 2;
  glow(ctx, x, y - 18, (84 + breath) * (0.6 + strong * 0.4), '255,176,84');
  inked(ctx, 'nt.fire', frame + strong * 100, x, y, [28, 56, 28, 6], c => {
    for (const [color, wide, high] of [['#d8482c', 1, 1], ['#f58a34', 0.76, 0.78], ['#ffc65a', 0.5, 0.54], ['#fff3c0', 0.26, 0.3]] as const) {
      TONGUES.forEach(([dx, w, h], i) => {
        const a = (frame / 12) * Math.PI * 2 + i * 1.9;
        const tall = h * high * strong * (1 + Math.sin(a * 2) * 0.16);
        const lean = Math.sin(a) * 4 * high;
        const half = 9 * w * wide;
        poly(c, color, dx - half, 0, dx - half * 1.05, -tall * 0.34, dx - half * 0.4 + lean * 0.5, -tall * 0.7, dx + lean, -tall * 1.35, dx + half * 0.5 + lean * 0.4, -tall * 0.66, dx + half, -tall * 0.3, dx + half * 0.9, 0);
      });
    }
  });
  // Sparks, which go up to see who is there.
  for (let i = 0; i < 6; i++) {
    const k = (t * 0.32 + i * 0.169) % 1;
    if (k > 0.86 || !t) continue;
    slab(ctx, k < 0.4 ? '#ffd873' : k < 0.66 ? '#f58a34' : '#a8433a', Math.round((x + Math.sin(k * 7 + i * 2) * (6 + k * 16) + (i - 3) * 3) / 2) * 2, Math.round((y - 34 - k * 96) / 2) * 2, 2, 2);
  }
}

// ------------------------------------------------------------ Can MacPuig's light

/** The one window with somebody behind it: its corner and its size, in units. */
const PANE = [1256, 84, 16, 10] as const;
/** Out, or waved out of; anything else is as it was painted. */
export function upTheHill(ctx: Ctx, how: 'out' | 'waves' | 'lit', t: number): void {
  const [x, y, w, h] = PANE;
  if (how === 'out') return slab(ctx, '#1a2150', x, y, w, h);
  glow(ctx, x + w / 2, y + h / 2, 34, '255,216,115');
  slab(ctx, '#ffd873', x, y, w, h);
  slab(ctx, '#fff2b8', x + 2, y, w - 6, h - 4);
  slab(ctx, '#3a2c50', x + w / 2 - 2, y, 2, h);
  if (how !== 'waves') return;
  const up = Math.floor(t * 5) % 2;
  slab(ctx, '#3a2c50', x + 10, y + 4, 4, 6);
  slab(ctx, '#3a2c50', x + 10, y + 2, 4, 2);
  slab(ctx, '#3a2c50', x + (up ? 14 : 16), y, 2, 6);
}

/** Whoever is still up, over there: a window to each thing that has not been seen to, the farthest from the water last. */
const UP = [[958, 206], [1012, 212], [1066, 170], [1094, 184]] as const;
export function lights(ctx: Ctx, n: number): void {
  UP.forEach(([x, y], i) => {
    const lit = i >= UP.length - n;
    if (lit) for (const [k, a] of [[20, 0.08], [14, 0.12]]) oval(ctx, `rgba(255,216,115,${a})`, x + 4, y, k, k * 0.8);
    poly(ctx, '#141f4c', x - 10, y - 6, x + 4, y - 16, x + 18, y - 6);
    slab(ctx, '#1c2a5e', x - 8, y - 6, 24, 14);
    slab(ctx, lit ? '#ffd873' : '#2a3a72', x, y - 4, 8, 8);
    if (lit) slab(ctx, '#fff2b8', x, y - 4, 4, 4);
  });
}

/** Every window there is between here and the harbour, open to hear what that was. */
const WINDOWS = [[930, 214], [958, 206], [984, 196], [1012, 212], [1040, 188], [1066, 170], [1094, 184], [1150, 178], [1172, 150], [1106, 148], [1200, 200]] as const;
export function windows(ctx: Ctx, age: number): void {
  WINDOWS.forEach(([x, y], i) => {
    const [on, off] = [0.35 + hash01(i, 3) * 0.7, 2 + hash01(i, 5) * 0.9];
    if (age < on || age > off) return;
    poly(ctx, '#141f4c', x - 8, y - 4, x + 3, y - 12, x + 14, y - 4);
    slab(ctx, '#1c2a5e', x - 6, y - 4, 18, 12);
    slab(ctx, '#ffd873', x, y - 2, 6, 6);
    slab(ctx, '#fff2b8', x, y - 2, 4, 2);
  });
}

// ------------------------------------------------------------------- the blanket

const DROP = 268;
const BANKS = [['#33457e', 40, 24], ['#42568f', 84, 27], ['#5369a2', 128, 30], ['#677eb4', 172, 32], ['#7c93c4', 214, 34]] as const;
/** A bank of it as long as the beach and as deep as the sky, all heaps, with nothing under it but the next one. */
const bank = kept(c => {
  slab(c, '#2a3a6e', 0, 0, WIDE, 40);
  BANKS.forEach(([color, y, r], j) => {
    for (const [tone, up, k] of [[BANKS[Math.min(4, j + 1)][0], -3, 1], [color, 0, 1]] as const) {
      for (let i = -1; i < WIDE / 46 + 1; i++) oval(c, tone, i * 46 + hash01(i, j) * 26, y + hash01(i, j + 9) * 22 + up, (r + hash01(i, j + 5) * 14) * 1.4 * k, r * 0.8 * k);
    }
    if (j < 4) slab(c, color, 0, y + 12, WIDE, 34);
  });
}, WIDE);

/** It comes down as far as the sand, `k` of it so far. */
export function fogBehind(ctx: Ctx, k: number): void {
  if (k <= 0) return;
  const down = Math.round((Math.min(1, k) * DROP - DROP) / 4) * 4;
  ctx.save();
  ctx.globalAlpha = 0.86;
  ctx.drawImage(bank(), 0, down, WIDE, H);
  ctx.restore();
}

/** And lies along it, in front of everybody. */
export function fogBefore(ctx: Ctx, t: number, k: number, camera: number): void {
  if (k <= 0) return;
  for (let i = 0; i < 9; i++) {
    const deep = i % 3;
    const x = ((((hash01(i, 51) * 900 + t * (5 + deep * 3)) % 900) + 900) % 900) - 130 + camera;
    const y = 262 + deep * 34 + hash01(i, 53) * 14;
    const long = 90 + hash01(i, 55) * 80;
    for (const [w, up] of [[1, 0], [0.62, -3]]) oval(ctx, `rgba(150,172,216,${0.13 * Math.min(1, k)})`, x, y + up, long * w, 11 * w + 3);
  }
}

/** The last of it, drawn up over somebody from the ankles as far as the chin, `k` of the way. A foot stays out, as one does. */
export function tuckedIn(ctx: Ctx, x: number, y: number, k: number): void {
  if (k <= 0) return;
  const right = x + 36;
  const long = Math.round((54 * Math.min(1, k)) / 2) * 2;
  for (const [color, up, r] of [['#5f77b0', 0, 14], ['#7f97cb', -3, 12], ['#a9bce4', -7, 8], ['#cddaf5', -11, 4]] as const) {
    // A heap to every bit of him that sticks up.
    for (let i = 0; i <= long; i += 12) {
      const bump = [-3, 1, -2, 3, 0, 4][(i / 12) % 6];
      oval(ctx, color, right - i, y - 13 + up - bump, 9 * (0.55 + r / 28), r + bump * 0.6);
    }
  }
}
