/** Seven small photographs for the end of the chapter, one for each time somebody remembered him and what is left of it for whoever was not asked. */
import { stepped } from './figure';
import { oval, slab, type Ctx } from './pixels';
import { NIGHTS, type Night } from './story';

/** In pixels, with the white of the paper round it. */
const [WIDE, TALL] = [44, 32];

type Small = (c: Ctx) => void;

/** Somebody cut out of the night behind him: a line of ink round him, and his right side in the dark. */
function cut(c: Ctx, draw: (c: Ctx) => void): void {
  const own = c.canvas.ownerDocument.createElement('canvas');
  [own.width, own.height] = [WIDE, TALL];
  const on = own.getContext('2d', { willReadFrequently: true });
  if (!on) return draw(c);
  draw(on);
  const { data } = on.getImageData(0, 0, WIDE, TALL);
  const there = (x: number, y: number) => x >= 0 && x < WIDE && y >= 0 && y < TALL && data[(y * WIDE + x) * 4 + 3] > 0;
  for (let y = 0; y < TALL; y++) for (let x = 0; x < WIDE; x++) {
    if (there(x, y)) {
      const i = (y * WIDE + x) * 4;
      const dark = there(x + 1, y) ? 1 : 0.72;
      // Off the same ladder as he is painted from when he is full size.
      const own = stepped([data[i], data[i + 1], data[i + 2]]);
      slab(c, `rgb(${[0, 1, 2].map(n => Math.round(own[n] * dark + (1 - dark) * 40)).join()})`, x, y, 1, 1);
    } else if (there(x - 1, y) || there(x + 1, y) || there(x, y + 1) || there(x, y - 1)) slab(c, '#2a1626', x, y, 1, 1);
  }
}

/** Him at the height of a thumbnail, from between his feet: `arms` as they are held, and the hat, which is most of him. */
function him(c: Ctx, x: number, y: number, arms: 'wide' | 'up' | 'right' = 'wide', hat = true, legs = true): void {
  cut(c, own => himself(own, x, y, arms, hat, legs));
}
function himself(c: Ctx, x: number, y: number, arms: 'wide' | 'up' | 'right', hat: boolean, legs: boolean): void {
  if (legs) {
    slab(c, '#4c6cae', x - 2, y - 4, 2, 4);
    slab(c, '#6f90d0', x + 1, y - 4, 2, 4);
    slab(c, '#6a3a1e', x - 3, y - 1, 3, 1);
    slab(c, '#6a3a1e', x + 1, y - 1, 3, 1);
  }
  slab(c, '#d9822e', x - 3, y - 10, 7, 6);
  slab(c, '#fff4dc', x, y - 10, 2, 5);
  slab(c, '#f3b98e', x - 2, y - 14, 5, 4);
  slab(c, '#2a1626', x + 1, y - 13, 1, 1);
  if (arms === 'wide') {
    slab(c, '#d9822e', x - 6, y - 10, 13, 2);
    slab(c, '#f3b98e', x - 7, y - 11, 1, 2);
    slab(c, '#f3b98e', x + 7, y - 11, 1, 2);
  } else if (arms === 'up') for (const s of [-4, 4]) {
    slab(c, '#d9822e', x + s, y - 12, 1, 4);
    slab(c, '#f3b98e', x + s, y - 14, 1, 2);
  } else {
    slab(c, '#d9822e', x + 2, y - 10, 5, 2);
    slab(c, '#f3b98e', x + 7, y - 10, 1, 2);
  }
  if (!hat) return slab(c, '#3a2424', x - 2, y - 15, 5, 2);
  slab(c, '#6b4630', x - 4, y - 15, 9, 1);
  slab(c, '#e0453c', x - 2, y - 16, 5, 1);
  slab(c, '#8a5f3e', x - 2, y - 18, 5, 2);
  slab(c, '#3f9ad0', x - 5, y - 17, 3, 1);
  slab(c, '#e8564c', x - 4, y - 19, 2, 2);
}

/** Anybody else: hair, a top and whatever is under it. */
function one(c: Ctx, x: number, y: number, hair: string, top: string, legs: string, skin = '#f0bd95'): void {
  cut(c, own => somebody(own, x, y, hair, top, legs, skin));
}
function somebody(c: Ctx, x: number, y: number, hair: string, top: string, legs: string, skin: string): void {
  slab(c, legs, x - 2, y - 4, 4, 4);
  slab(c, top, x - 2, y - 9, 5, 5);
  slab(c, skin, x - 1, y - 12, 3, 3);
  slab(c, '#2a1626', x, y - 11, 1, 1);
  slab(c, hair, x - 2, y - 13, 4, 2);
}

function dark(c: Ctx, moon: readonly [number, number, number] | null, ground: string, at: number): void {
  slab(c, '#16245a', 0, 0, WIDE, 14);
  slab(c, '#274279', 0, 9, WIDE, 20);
  for (const [x, y] of [[5, 5], [14, 4], [23, 7], [31, 3], [37, 8], [9, 10], [27, 12]]) slab(c, '#cfd8ee', x, y, 1, 1);
  if (moon) oval(c, '#fff6d8', ...moon);
  slab(c, ground, 0, at, WIDE, TALL);
}

const PHOTOS: Record<Night, Small> = {
  captain: c => {
    dark(c, [9, 9, 4], '#7d6272', 23);
    slab(c, '#b88a62', 12, 24, 24, 5);
    for (const [x, color] of [[14, '#ff8f5a'], [21, '#ffd35c'], [35, '#8fd06a'], [40, '#ff8f5a']] as const) slab(c, color, x, 7, 2, 2);
    him(c, 18, 28, 'right');
    // It has a head on him.
    cut(c, c => {
      slab(c, '#8d8697', 26, 13, 6, 12);
      slab(c, '#f0e8e2', 26, 15, 2, 8);
      slab(c, '#6b6579', 26, 24, 2, 4);
      slab(c, '#8d8697', 30, 24, 2, 4);
      slab(c, '#a8a1ae', 23, 8, 8, 5);
      slab(c, '#f7f0ea', 21, 10, 4, 3);
      slab(c, '#2a1626', 25, 9, 1, 1);
      slab(c, '#a8a1ae', 26, 4, 1, 4);
      slab(c, '#a8a1ae', 29, 3, 2, 5);
      slab(c, '#a8a1ae', 24, 16, 4, 2);
    });
  },
  fisher: c => {
    dark(c, [36, 9, 4], '#7d6272', 23);
    slab(c, '#a98a78', 0, 19, WIDE, 4);
    him(c, 16, 28, 'right');
    cut(c, c => {
      slab(c, '#b98048', 22, 23, 8, 5);
      slab(c, '#7a4e2c', 22, 25, 8, 1);
      slab(c, '#3a4a78', 22, 16, 7, 7);
      slab(c, '#f6f2ea', 23, 14, 6, 6);
      slab(c, '#f0bd95', 24, 12, 5, 3);
      slab(c, '#2a1626', 27, 12, 1, 1);
      slab(c, '#d8402f', 23, 9, 6, 3);
      slab(c, '#3f9a4a', 29, 23, 3, 5);
      slab(c, '#a87c48', 30, 12, 1, 6);
      slab(c, '#a87c48', 32, 10, 3, 1);
    });
  },
  hamish: c => {
    dark(c, [22, 13, 11], '#8c7060', 25);
    slab(c, '#3b3f74', 0, 17, 10, 8);
    slab(c, '#3b3f74', 33, 15, 12, 10);
    slab(c, '#f2b255', 4, 19, 2, 3);
    slab(c, '#f2b255', 37, 18, 2, 3);
    him(c, 22, 21, 'up', true, false);
    cut(c, c => {
      slab(c, '#4c6cae', 17, 16, 4, 4);
      slab(c, '#6f90d0', 24, 16, 4, 4);
      slab(c, '#f0bd95', 20, 17, 5, 3);
      slab(c, '#d8622c', 19, 19, 7, 3);
      slab(c, '#f4eddc', 17, 21, 11, 4);
      slab(c, '#2f6a4e', 17, 24, 11, 3);
      slab(c, '#f4eddc', 18, 27, 3, 3);
      slab(c, '#f4eddc', 24, 27, 3, 3);
    });
  },
  nuria: c => {
    dark(c, [4, 8, 4], '#274279', 40);
    slab(c, '#565ca0', 10, 0, 13, TALL);
    slab(c, '#6e74b4', 10, 0, 2, TALL);
    slab(c, '#6e74b4', 8, 5, 17, 2);
    him(c, 21, 26, 'up', false);
    cut(c, c => {
      slab(c, '#6b4630', 23, 14, 8, 1);
      slab(c, '#e0453c', 25, 13, 4, 1);
      slab(c, '#8a5f3e', 25, 11, 4, 2);
    });
    slab(c, '#8a6a64', 32, 0, 14, TALL);
    slab(c, '#ffcf6b', 34, 10, 8, 10);
    cut(c, c => {
      slab(c, '#f0c04c', 36, 12, 5, 2);
      slab(c, '#f0bd95', 36, 14, 5, 3);
      slab(c, '#b8485a', 35, 17, 7, 3);
    });
  },
  regular: c => {
    slab(c, '#2c2038', 0, 0, WIDE, TALL);
    slab(c, '#5a3230', 4, 8, 36, 24);
    slab(c, '#8a4a34', 9, 11, 26, 20);
    slab(c, '#4a2a2e', 0, 27, WIDE, 4);
    him(c, 13, 28, 'right');
    cut(c, c => {
      slab(c, '#7f8a96', 28, 18, 6, 7);
      slab(c, '#403d3a', 28, 24, 5, 4);
      slab(c, '#f0bd95', 28, 13, 4, 4);
      slab(c, '#2a1626', 29, 14, 1, 1);
      slab(c, '#e4e0da', 29, 11, 5, 3);
      slab(c, '#e4e0da', 28, 16, 4, 5);
    });
    cut(c, c => {
      slab(c, '#d6a468', 18, 21, 10, 2);
      slab(c, '#7d5838', 22, 23, 2, 5);
      slab(c, '#fff3b8', 22, 17, 2, 2);
      slab(c, '#f1e6cc', 22, 19, 2, 2);
    });
  },
  champion: c => {
    slab(c, '#2c2038', 0, 0, WIDE, TALL);
    slab(c, '#4a2a2e', 0, 25, WIDE, 7);
    // Everybody, and then her.
    slab(c, '#c98a4c', 29, 3, 13, 23);
    slab(c, '#f0c070', 31, 5, 9, 13);
    cut(c, c => {
      slab(c, '#d9622c', 33, 6, 5, 3);
      slab(c, '#f0bd95', 33, 9, 4, 4);
      slab(c, '#d9828a', 32, 13, 7, 5);
      slab(c, '#2a1626', 33, 10, 1, 1);
      slab(c, '#eef4f6', 31, 13, 2, 3);
    });
    slab(c, '#d6a468', 28, 18, 15, 2);
    slab(c, '#7a4a3a', 29, 20, 13, 7);
    one(c, 6, 22, '#8b5a34', '#4f9a6a', '#3a5a54');
    one(c, 23, 22, '#4aa08c', '#8a5a7a', '#e8dcc4');
    him(c, 14, 28);
    one(c, 4, 29, '#c23b4a', '#f1ead8', '#7a3038');
    one(c, 24, 29, '#e4e0da', '#7f8a96', '#5a5650');
  },
  gerald: c => {
    slab(c, '#4a4a86', 0, 0, WIDE, TALL);
    slab(c, '#245040', 7, 3, 30, 26);
    slab(c, '#f0b050', 11, 6, 22, 14);
    slab(c, '#a85f34', 11, 16, 22, 4);
    slab(c, '#fff3d2', 14, 7, 4, 4);
    slab(c, '#3a1c22', 16, 8, 1, 2);
    one(c, 23, 21, '#8d7360', '#3b7c7a', '#a85f34');
    slab(c, '#fffaf0', 22, 12, 3, 2);
    slab(c, '#c98a4c', 18, 18, 13, 2);
    him(c, 9, 29, 'right');
    cut(c, c => {
      slab(c, '#8d8697', 34, 21, 9, 5);
      slab(c, '#8d8697', 35, 25, 2, 4);
      slab(c, '#8d8697', 40, 25, 2, 4);
      slab(c, '#a8a1ae', 32, 15, 5, 6);
      slab(c, '#f7f0ea', 30, 18, 3, 3);
      slab(c, '#2a1626', 33, 16, 1, 1);
      slab(c, '#a8a1ae', 34, 11, 1, 4);
      slab(c, '#a8a1ae', 36, 11, 1, 4);
    });
  }
};

/** How far across each row of it goes, down a tear that nobody made on purpose. */
const TORN = (y: number): number => 30 - Math.round(y * 0.35) + [0, 1, 2, 1, 0, -1, 0][y % 7];
/** From the dark of it to the lamps. */
const SHADES = ['#3a2c4c', '#53426a', '#74628c', '#9c8cb0'] as const;

function photo(night: Night, found: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [WIDE, TALL];
  const c = canvas.getContext('2d')!;
  if (found) {
    PHOTOS[night](c);
    for (const [x, y, w, h] of [[0, 0, WIDE, 2], [0, TALL - 3, WIDE, 3], [0, 0, 2, TALL], [WIDE - 2, 0, 2, TALL]]) slab(c, '#f6ecd4', x, y, w, h);
    slab(c, '#cdb890', 0, TALL - 1, WIDE, 1);
    // Cut round by hand, and not by a steady one.
    const i = NIGHTS.indexOf(night);
    for (const [x, y, w] of [[(i * 11) % 30, 0, 7], [(i * 17 + 9) % 32, TALL - 1, 8]]) c.clearRect(x, y, w, 1);
    return canvas;
  }
  // Nobody has told him yet. What there is of it is where it was, with the light off, and torn across.
  const lost = c.canvas.ownerDocument.createElement('canvas');
  [lost.width, lost.height] = [WIDE, TALL];
  const l = lost.getContext('2d', { willReadFrequently: true })!;
  PHOTOS[night](l);
  const { data } = l.getImageData(0, 0, WIDE, TALL);
  for (let y = 2; y < TALL - 2; y++) {
    const torn = TORN(y);
    for (let x = 2; x < torn; x++) {
      const i = (y * WIDE + x) * 4;
      slab(c, x > torn - 2 ? '#a797b4' : SHADES[Math.min(3, Math.floor((data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1) / 52))], x, y, 1, 1);
    }
  }
  for (const [x, y] of [[0, 0], [WIDE - 6, 0], [0, TALL - 6], [WIDE - 6, TALL - 6]]) {
    slab(c, '#8f7f9c', x, y ? y + 4 : 0, 6, 2);
    slab(c, '#8f7f9c', x ? x + 4 : 0, y, 2, 6);
  }
  for (const [x, y, w, h] of [[33, 14, 4, 1], [32, 15, 2, 2], [36, 15, 2, 3], [35, 18, 2, 1], [34, 19, 2, 2], [34, 23, 2, 2]]) slab(c, '#8f7f9c', x, y, w, h);
  return canvas;
}

/** All seven, in the order of NIGHTS, with the words for each for whoever cannot see them. */
export function album(asked: readonly string[], named: (night: Night) => string): HTMLLIElement[] {
  return NIGHTS.map(night => {
    const found = asked.includes(`last.${night}`);
    const item = document.createElement('li');
    const picture = photo(night, found);
    picture.setAttribute('role', 'img');
    picture.setAttribute('aria-label', found ? named(night) : '?');
    item.append(picture);
    return item;
  });
}
