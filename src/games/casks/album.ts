/** Seven small photographs for the end of the chapter, one for each time somebody remembered him and what is left of it for whoever was not asked. */
import { oval, poly, slab, stroke, type Ctx } from './pixels';
import { NIGHTS, type Night } from './story';

/** In pixels, with the white of the paper round it. */
const [WIDE, TALL] = [44, 32];

type Small = (c: Ctx, cut: typeof cutOut) => void;

/** Somebody cut out of the night behind him, with a line round him in the dark of whatever it goes round. */
function cutOut(c: Ctx, draw: (c: Ctx) => void, lost = false): void {
  const own = c.canvas.ownerDocument.createElement('canvas');
  [own.width, own.height] = [WIDE, TALL];
  const on = own.getContext('2d', { willReadFrequently: true });
  if (!on) return draw(c);
  draw(on);
  const { data } = on.getImageData(0, 0, WIDE, TALL);
  const at = (x: number, y: number) => (x >= 0 && x < WIDE && y >= 0 && y < TALL && data[(y * WIDE + x) * 4 + 3] > 0 ? (y * WIDE + x) * 4 : -1);
  const ink = [36, 18, 34];
  // With the light off there is only the shape of them and the paler parts, or they are lost in their own detail.
  const seen = (i: number): readonly number[] => (!lost ? [data[i], data[i + 1], data[i + 2]] : data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1 > 186 ? [220, 220, 220] : [130, 130, 130]);
  for (let y = 0; y < TALL; y++) for (let x = 0; x < WIDE; x++) {
    const here = at(x, y);
    const i = here >= 0 ? here : [at(x - 1, y), at(x + 1, y), at(x, y + 1), at(x, y - 1)].find(n => n >= 0);
    if (i !== undefined) slab(c, `rgb(${(here >= 0 ? seen(i) : lost ? ink : [0, 1, 2].map(n => Math.round(data[i + n] * 0.25 + ink[n] * 0.75))).join()})`, x, y, 1, 1);
  }
}

type Paints = Record<string, string>;
/** Drawn by hand, a letter to a pixel and a dot for nothing, from its top left corner. */
function put(c: Ctx, paint: Paints, x: number, y: number, rows: string): void {
  rows.trim().split(/\s+/).forEach((row, j) => [...row].forEach((letter, i) => {
    if (letter !== '.') slab(c, paint[letter], x + i, y + j, 1, 1);
  }));
}

/*
 * The cast at the height of a thumbnail: a head about a quarter of them, shoulders wider than the waist, a
 * coat open on a shirt, and long legs. Every drawing is thirteen across with its middle in the seventh.
 * J j q  coat, light to dark    W  shirt    b  belt    D d  legs    L l  shoes    S s  skin    k  an eye
 * H h x  hair                   t  stubble or a mouth  and the rest are what is on their heads.
 */
const EVERYBODY: Paints = { k: '#241a30', S: '#f4c69c', s: '#d4946c', W: '#f5eedd', b: '#4b2b20', L: '#8a5432', l: '#4b2b20' };
const FERNANDO: Paints = {
  ...EVERYBODY, J: '#e0b252', j: '#bd8a36', q: '#865224', D: '#7c93b4', d: '#516690', H: '#7a5236', h: '#4e3024', t: '#9a5c48',
  B: '#c08c5c', n: '#8f6240', m: '#5f3f34', R: '#e2574a', r: '#a83440', p: '#ff8f74', U: '#9fd8ee', u: '#4c94c4'
};
const WIDOWER: Paints = { ...EVERYBODY, J: '#7484a4', j: '#4e5a7c', q: '#2e3450', D: '#66708c', d: '#454c68', L: '#4a3038', l: '#2a1c28', H: '#fffaf0', h: '#c4bccb' };
const DOLORS: Paints = { ...EVERYBODY, J: '#d9667a', j: '#b8455a', q: '#7c2c46', D: '#7c2c46', d: '#5c1f3a', H: '#e8784a', h: '#b04a2e', x: '#6e2430', t: '#c8283c' };
const HAMISH: Paints = { ...EVERYBODY, J: '#fffaf0', j: '#e6dacf', q: '#b8a6aa', H: '#ef9450', h: '#c9642c', x: '#8a3a22', G: '#4f9a6a', g: '#2f6a4e', y: '#e0a83e', F: '#e0d4c4' };
const NURIA: Paints = { ...EVERYBODY, J: '#cc5c70', j: '#a83a52', q: '#7a2444', H: '#8a5a3c', h: '#5e3b2c', t: '#a8303a', Y: '#ffe48a', y: '#d8a23c' };
const FISHER: Paints = { ...EVERYBODY, J: '#6aa8bc', j: '#3f7a94', q: '#2a4a6a', D: '#748088', d: '#4a565e', S: '#efbd98', s: '#d2946f', H: '#fbf8ec', h: '#c0c4cc', R: '#e0584a', r: '#a8303a', L: '#8ccc78', l: '#3c8a4e' };
const GERALD: Paints = { ...EVERYBODY, J: '#5fa39a', j: '#3b7c7a', q: '#27585f', H: '#a8907a', h: '#7c6458', t: '#9a5c48', g: '#5c2c2a', e: '#cfeaf2' };
const DONKEY: Paints = { N: '#b4acb8', n: '#968ea0', m: '#6f6580', M: '#332c46', W: '#f7f0ea', w: '#c6b7c2', k: '#261a2e', P: '#e3a9a4' };

/** His hat, which is most of him: the feathers behind, the red band and a brim wider than his head. */
const HAT = `
  .pp..BBnn....
  ..ppBBnnnm...
  UUuuRRRRRr...
  .BBBBnnnnnnmm`;
const HIS = `
  ...HHSSSS....
  ..hHHSSkSs...
  ..hhhSSSSSs..
  ...hSttttt...
  ....sSSSS....`;
const HEADS = {
  bare: `
  ....HHHh.....
  ..HHHHHhhh...
  ...HHSSSS....
  ..hHHSSkSs...
  ..hhhSSSSSs..
  ...hSttttt...
  ....sSSSS....`,
  widower: `
  ....HHHHh....
  ..HHHSSSSh...
  ..HhhSSkSs...
  ..hhSSSSSSs..
  ...hSHHHHh...
  ....sSSSS....`,
  bearded: `
  ....HHHHh....
  ..HHHSSSSh...
  ..HhhSSkSs...
  ..hhSSSSSSs..
  ...HHHHHHHh..
  ....hHHHHh...`,
  dolors: `
  .HHh.........
  .HHHHHHhh....
  ..HHHhhhhx...
  ..HhhSSSSxx..
  ..hhSSkSSk...
  ..xxSSSSSs...
  ...x.SttS....`,
  nuria: `
  ....YYYYy....
  ..YYYYYYYy...
  ..yyyyyyyyy..
  ..HhSSkSSkh..
  ..HhSSSSSSh..
  .Hh.sSttSs.h.`,
  hamish: `
  ....HHHHh....
  ..HHHHHHHhh..
  ..HHhSSSShh..
  ..HhSSkSSkh..
  ..hHHSSSSHh..
  ..hHHHxxHHx..
  ...hHHHHHx...`,
  fisher: `
  .....WW......
  ....RRRr.....
  ..RRRRRRrr...
  ..rrrrrrrrr..
  ..HSSSkSSk...
  ..HHHSSSSss..
  ..HHHHHHHHh..
  ...HHHHHHh...
  ....hHHHh....`,
  gerald: `
  ....HHHHh....
  ..HHHHHHHHh..
  ..HhHSSSSSh..
  ..hSgggSggg..
  ..hSgkeggke..
  ...sSSSSSs...
  ....sSttS....`
};

/** Their legs, from under the coat down to their shoes. */
const LEGS = `
  ....DDDdd....
  ....DDddd....
  ....DD.dd....
  ...DD...dd...
  ...DD...dd...
  ...Dd...dd...
  ..lLL...lLL..`;
const TORSO = `
  ...JJWWjj....
  ...JJWWjj....
  ...JJjWqj....
  ....JjWq.....
  ....bbbb.....`;

type Arm = 'down' | 'up' | 'out' | 'none';
/** One arm from a shoulder at the top of the coat, `way` being to which side of them it is. */
function arm(c: Ctx, paint: Paints, x: number, y: number, way: -1 | 1, how: Arm): void {
  const sleeve = way < 0 ? paint.j : paint.q;
  const at = (color: string, dx: number, dy: number, w: number, h: number) => slab(c, color, x + (way < 0 ? 4 - dx - w : 8 + dx), y + dy, w, h);
  if (how === 'down') {
    at(sleeve, -1, 0, 2, 1);
    at(sleeve, 0, 1, 1, 3);
    at(paint.S, 0, 4, 1, 1);
  } else if (how === 'up') {
    // Aslant and well out, clear of the head and of the brim of a hat.
    for (const step of [0, 1, 2]) at(sleeve, step * 2, -step * 2 - 1, 2, 2);
    at(paint.S, 4, -7, 2, 2);
  } else if (how === 'out') {
    at(sleeve, -1, 0, 5, 2);
    at(paint.S, 4, 0, 2, 2);
  }
}

/** Anybody on their feet, from between them: `x` is the middle of the coat and `y` the ground. */
function stands(c: Ctx, paint: Paints, head: string, x: number, y: number, left: Arm = 'down', right: Arm = 'down'): void {
  const left0 = x - 6;
  const top = y - 12;
  put(c, paint, left0, y - 7, LEGS);
  put(c, paint, left0, top, TORSO);
  arm(c, paint, left0, top, -1, left);
  arm(c, paint, left0, top, 1, right);
  put(c, paint, left0, top - head.trim().split(/\s+/).length, head);
}
/** Him on his feet, with his hat on. */
function him(c: Ctx, x: number, y: number, left: Arm = 'down', right: Arm = 'down'): void {
  stands(c, FERNANDO, HIS, x, y, left, right);
  put(c, FERNANDO, x - 6, y - 21, HAT);
}
/** Anybody sat down and facing `way`, their lap from `x` towards it and their feet at `y`. */
function sits(c: Ctx, paint: Paints, head: string, x: number, y: number, way: -1 | 1): void {
  const rows = head.trim().split(/\s+/).map(r => (way < 0 ? [...r].reverse().join('') : r)).join(' ');
  const knee = x + way * 4;
  slab(c, paint.d, Math.min(x - 1, knee), y - 5, 6, 2);
  slab(c, paint.D, knee - 1, y - 4, 2, 4);
  slab(c, paint.l, knee - (way < 0 ? 2 : 1), y - 1, 4, 1);
  slab(c, paint.J, x - 2, y - 10, 2, 6);
  slab(c, paint.j, x, y - 10, 2, 6);
  slab(c, paint.W, x + (way > 0 ? 1 : -2), y - 10, 1, 3);
  put(c, paint, x - (way > 0 ? 6 : 5), y - 10 - head.trim().split(/\s+/).length, rows);
}

/** The donkey up on his hind legs, facing left, with his hooves at `y`. */
function upright(c: Ctx, x: number, y: number): void {
  put(c, DONKEY, x, y - 22, `
    ......N..n..
    ......NP.nP.
    ......Nn.nm.
    .......Nnnm.
    ....NNNNNnMm
    ...NNNkNnnMM
    .WWNNNNNnnMM
    WWWWNNNnnnMM
    WkWwwnnnnnMM
    .wwww.nnnnMM
    ......NNnnmM
    .....NNNnnmm
    .....NwwNnmm
    .....NwwNnmm
    .....NwwNnm.M
    .....NNNnmm.M
    ......Nn.mm.M
    ......Nn..m..
    .....Nn...mm.
    .....Nn....m.
    .....Nn...mm.
    ....MMM..MMM.`);
}

function dark(c: Ctx, moon: readonly [number, number, number] | null, ground: string, at: number): void {
  slab(c, '#16245a', 0, 0, WIDE, 14);
  slab(c, '#274279', 0, 9, WIDE, 20);
  for (const [x, y] of [[5, 5], [14, 4], [23, 7], [31, 3], [37, 8], [9, 10], [27, 12]]) slab(c, '#cfd8ee', x, y, 1, 1);
  if (moon) oval(c, '#fff6d8', ...moon);
  slab(c, ground, 0, at, WIDE, TALL);
}

const PHOTOS: Record<Night, Small> = {
  // A tango on the quay, under the lamps.
  captain: (c, cut) => {
    dark(c, [7, 10, 3], '#7d6272', 25);
    slab(c, '#0e1638', 2, 4, 40, 1);
    for (const [x, color] of [[5, '#ff8f5a'], [13, '#ffd35c'], [22, '#8fd06a'], [35, '#ffd35c']] as const) {
      slab(c, color, x, 5, 3, 3);
      slab(c, '#fff6d8', x, 5, 1, 1);
    }
    cut(c, c => upright(c, 24, 29));
    cut(c, c => {
      him(c, 17, 29, 'none', 'none');
      // Hand in hoof, out in front, and the other hoof round his back.
      slab(c, FERNANDO.j, 8, 17, 7, 2);
      slab(c, FERNANDO.S, 6, 17, 2, 2);
      slab(c, DONKEY.n, 4, 16, 2, 3);
      slab(c, DONKEY.M, 2, 16, 2, 3);
      slab(c, DONKEY.n, 19, 20, 9, 2);
      slab(c, DONKEY.M, 17, 20, 2, 2);
    });
  },
  // Best friends, one of them on a cask with a rod.
  fisher: (c, cut) => {
    dark(c, [36, 8, 3], '#a98a78', 25);
    slab(c, '#1d5a78', 0, 17, WIDE, 8);
    for (const [x, y, w] of [[33, 18, 6], [35, 20, 4], [4, 22, 5], [36, 23, 3]]) slab(c, '#9fc4d4', x, y, w, 1);
    cut(c, c => {
      stroke(c, '#d8b070', 1, 31, 20, 41, 5);
      slab(c, '#b98048', 23, 22, 10, 7);
      slab(c, '#d29a5c', 23, 22, 3, 7);
      slab(c, '#5a3a28', 23, 24, 10, 1);
      // His knees come forward and his wellies stand on the quay.
      slab(c, FISHER.d, 20, 21, 8, 2);
      slab(c, FISHER.D, 20, 21, 3, 4);
      slab(c, FISHER.L, 19, 24, 3, 5);
      slab(c, FISHER.l, 17, 27, 2, 2);
      slab(c, FISHER.j, 24, 15, 7, 7);
      slab(c, FISHER.J, 24, 15, 2, 7);
      for (const y of [17, 20]) slab(c, FISHER.H, 24, y, 7, 1);
      put(c, FISHER, 21, 7, HEADS.fisher);
      slab(c, FISHER.q, 25, 18, 5, 2);
      slab(c, FISHER.S, 30, 19, 2, 2);
    });
    cut(c, c => {
      him(c, 12, 29, 'down', 'none');
      // An arm round the old man, and what is in his other hand.
      slab(c, FERNANDO.q, 14, 18, 8, 2);
      slab(c, FERNANDO.S, 22, 18, 2, 2);
      slab(c, '#eda63c', 4, 19, 3, 4);
      slab(c, '#fff8e4', 4, 18, 3, 2);
    });
  },
  // Up on Hamish's shoulders, over the roofs.
  hamish: (c, cut) => {
    dark(c, [36, 9, 5], '#8c7060', 27);
    slab(c, '#3b3f74', 0, 18, 10, 9);
    poly(c, '#55589a', 0, 18, 5, 13, 11, 18);
    slab(c, '#3b3f74', 33, 17, 12, 10);
    poly(c, '#55589a', 32, 17, 38, 12, 44, 17);
    for (const [x, y] of [[4, 20], [36, 19], [39, 23]]) slab(c, '#f2b255', x, y, 2, 3);
    // Him from the belt up, behind the head he is sat round.
    cut(c, c => {
      put(c, FERNANDO, 16, 10, TORSO);
      arm(c, FERNANDO, 16, 10, -1, 'up');
      arm(c, FERNANDO, 16, 10, 1, 'up');
      put(c, FERNANDO, 16, 5, HIS);
      put(c, FERNANDO, 16, 2, HAT);
    });
    cut(c, c => {
      // Socks, kilt and a shirt as wide as a door.
      for (const x of [17, 24]) {
        slab(c, HAMISH.F, x, 26, 3, 2);
        slab(c, HAMISH.b, x - 1, 28, 4, 1);
      }
      slab(c, HAMISH.g, 16, 23, 12, 3);
      slab(c, HAMISH.G, 16, 23, 3, 3);
      for (const x of [20, 25]) slab(c, HAMISH.y, x, 23, 1, 3);
      slab(c, HAMISH.b, 16, 22, 12, 1);
      slab(c, HAMISH.j, 14, 19, 16, 3);
      slab(c, HAMISH.J, 14, 19, 4, 3);
      put(c, HAMISH, 15, 13, HEADS.hamish);
    });
    cut(c, c => {
      // His legs come down either side, and Hamish has hold of them.
      for (const [x, color] of [[10, FERNANDO.D], [31, FERNANDO.d]] as const) {
        slab(c, color, x < 22 ? 10 : 27, 15, 7, 2);
        slab(c, color, x, 16, 3, 8);
        slab(c, FERNANDO.L, x - 1, 24, 4, 2);
        slab(c, x < 22 ? HAMISH.J : HAMISH.q, x < 22 ? 12 : 29, 19, 3, 3);
        slab(c, HAMISH.S, x, 19, 3, 2);
      }
    });
  },
  // Singing up the side of the steeple, with his hat in his teeth.
  nuria: (c, cut) => {
    dark(c, [4, 7, 3], '#274279', 40);
    slab(c, '#565ca0', 9, 0, 11, TALL);
    slab(c, '#7c82c0', 9, 0, 3, TALL);
    for (const y of [9, 19, 27]) slab(c, '#474c8c', 9, y, 11, 1);
    slab(c, '#1c1c44', 13, 0, 2, TALL);
    slab(c, '#a88478', 28, 5, 16, 27);
    poly(c, '#8a3f3a', 27, 6, 35, 1, 44, 6);
    slab(c, '#3a2636', 29, 8, 13, 18);
    slab(c, '#ffd888', 30, 9, 11, 16);
    cut(c, c => {
      // Arms folded.
      slab(c, NURIA.j, 31, 18, 8, 7);
      slab(c, NURIA.J, 31, 18, 2, 7);
      slab(c, NURIA.W, 34, 18, 2, 2);
      put(c, NURIA, 29, 12, HEADS.nuria);
      slab(c, NURIA.q, 31, 21, 8, 2);
      slab(c, NURIA.S, 31, 21, 2, 2);
    });
    slab(c, '#b8485a', 29, 25, 13, 2);
    cut(c, c => {
      // One knee up.
      slab(c, FERNANDO.d, 17, 22, 7, 2);
      slab(c, FERNANDO.d, 22, 23, 2, 3);
      slab(c, FERNANDO.L, 22, 26, 3, 2);
      slab(c, FERNANDO.D, 16, 22, 2, 7);
      slab(c, FERNANDO.L, 14, 28, 4, 1);
      put(c, FERNANDO, 11, 17, TORSO);
      slab(c, FERNANDO.j, 14, 13, 2, 5);
      slab(c, FERNANDO.S, 14, 11, 2, 2);
      arm(c, FERNANDO, 11, 17, 1, 'out');
      put(c, FERNANDO, 11, 10, HEADS.bare);
    });
    // By the brim.
    cut(c, c => put(c, FERNANDO, 18, 12, HAT));
  },
  // Two at a table by the fire, and a name with a tune in it.
  regular: (c, cut) => {
    slab(c, '#3a2844', 0, 0, WIDE, TALL);
    slab(c, '#6a3c38', 12, 5, 20, 24);
    slab(c, '#a0664a', 10, 5, 24, 3);
    slab(c, '#22141e', 16, 11, 12, 11);
    poly(c, '#f08a3c', 17, 22, 19, 15, 21, 18, 23, 12, 25, 18, 27, 16, 27, 22);
    slab(c, '#5a3a30', 0, 29, WIDE, 3);
    for (const x of [6, 32]) {
      slab(c, '#b98048', x, 24, 6, 2);
      slab(c, '#7a4e2c', x + 2, 26, 2, 3);
    }
    cut(c, c => {
      sits(c, FERNANDO, HIS, 9, 29, 1);
      put(c, FERNANDO, 3, 10, HAT);
      slab(c, FERNANDO.q, 11, 20, 5, 2);
      slab(c, FERNANDO.S, 16, 20, 2, 2);
    });
    cut(c, c => {
      sits(c, WIDOWER, HEADS.widower, 35, 29, -1);
      slab(c, WIDOWER.q, 29, 20, 5, 2);
      slab(c, WIDOWER.S, 27, 20, 2, 2);
    });
    cut(c, c => {
      slab(c, '#e0a868', 16, 22, 12, 2);
      slab(c, '#8b6545', 21, 24, 2, 5);
      slab(c, '#eda63c', 18, 19, 2, 3);
      slab(c, '#f1e6cc', 22, 19, 2, 3);
      slab(c, '#ffb03c', 22, 17, 2, 2);
    });
  },
  // Everybody up, under the lamp, and her behind the bar.
  champion: (c, cut) => {
    slab(c, '#5c2844', 0, 0, WIDE, TALL);
    poly(c, '#8c4a52', 13, 0, 19, 0, 30, 29, 2, 29);
    slab(c, '#3a1c30', 0, 26, WIDE, 6);
    cut(c, c => {
      slab(c, DOLORS.j, 31, 15, 9, 6);
      slab(c, DOLORS.J, 31, 15, 3, 6);
      slab(c, DOLORS.W, 34, 17, 4, 4);
      put(c, DOLORS, 29, 8, HEADS.dolors);
    });
    slab(c, '#e0a868', 28, 20, 14, 2);
    slab(c, '#8a5040', 29, 22, 13, 7);
    for (const x of [32, 37]) slab(c, '#6a3a34', x, 23, 1, 5);
    cut(c, c => stands(c, WIDOWER, HEADS.bearded, 6, 28, 'up', 'out'));
    cut(c, c => {
      him(c, 19, 29, 'up', 'up');
      slab(c, '#eda63c', 24, 7, 4, 3);
      slab(c, '#fff8e4', 24, 5, 4, 2);
    });
  },
  // Banging on the window at ten to four, with the donkey for company.
  gerald: (c, cut) => {
    slab(c, '#3c3c78', 0, 0, WIDE, TALL);
    slab(c, '#2f6b4a', 14, 3, 22, 26);
    slab(c, '#418a5e', 14, 3, 22, 2);
    slab(c, '#f0b050', 17, 7, 16, 16);
    slab(c, '#fff3d2', 19, 9, 4, 4);
    slab(c, '#3a1c22', 21, 9, 1, 3);
    cut(c, c => {
      slab(c, GERALD.j, 23, 18, 8, 3);
      slab(c, GERALD.W, 26, 18, 2, 3);
      put(c, GERALD, 21, 11, HEADS.gerald);
    });
    slab(c, '#c98a4c', 18, 20, 14, 2);
    slab(c, '#fff6e0', 19, 19, 3, 1);
    for (const [x, y, w, h] of [[16, 6, 18, 1], [16, 23, 18, 1], [16, 6, 1, 18], [33, 6, 1, 18]]) slab(c, '#1c3f30', x, y, w, h);
    slab(c, '#9a8f86', 0, 29, WIDE, 3);
    cut(c, c => {
      slab(c, '#a87c52', 4, 25, 11, 4);
      slab(c, '#6b4632', 4, 27, 11, 1);
      him(c, 9, 25, 'down', 'none');
      // Knocking.
      slab(c, FERNANDO.q, 11, 13, 4, 2);
      slab(c, FERNANDO.j, 14, 11, 2, 3);
      slab(c, FERNANDO.S, 15, 9, 2, 2);
    });
    for (const [x, y] of [[18, 8], [19, 11]]) slab(c, '#fff8d8', x, y, 2, 1);
    // On all fours again, looking up.
    cut(c, c => {
      put(c, DONKEY, 31, 15, `
        ..N..n.......
        ..NP.nP......
        ..Nn.nm......
        ..NNNnM......
        .NNkNnMM.....
        WWNNNnMM.....
        WkWnnnnMnnnm.
        wwwwnnnnnnnmm
        ....Nnnnnnnm.M
        ....Nnnnnnmm.M
        ....Nm...nm..M
        ....Nm...nm...
        ....Nm...nm...
        ....MM...MM...`);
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
    PHOTOS[night](c, cutOut);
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
  PHOTOS[night](l, (c, draw) => cutOut(c, draw, true));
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
