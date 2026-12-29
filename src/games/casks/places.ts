/**
 * Where everything is. A place is as tall as the picture and several times as
 * wide, and the camera goes along it with Paco. One set of numbers for the art,
 * for the buttons laid over it and for where he walks to.
 */
/** The part of a place that is on screen at once. */
export const W = 640;
export const H = 360;

export const PLACE_NAMES = ['beach', 'harbour', 'pub', 'square'] as const;
export type Place = (typeof PLACE_NAMES)[number];

/** How wide each place is, and how near and how far its floor goes. */
export const WIDTH: Record<Place, number> = { beach: 1400, harbour: 1700, pub: 1000, square: 1500 };
export const FLOOR: Record<Place, readonly [number, number]> = { beach: [300, 346], harbour: [302, 346], pub: [296, 346], square: [300, 346] };

export const SPOTS = [
  // The weather and what is far away lie at the bottom of the heap.
  'sky', 'sea', 'light', 'ferry', 'hill', 'church', 'hat',
  // The beach.
  'path', 'wreck', 'prints', 'castle', 'chair', 'camp', 'trumpet', 'crab', 'rules', 'thistle', 'towel', 'tin', 'cow', 'empty', 'full',
  // The harbour.
  'back', 'shop', 'door', 'poster', 'up', 'phone', 'pots', 'boots', 'bollard', 'sign', 'booth', 'tomatoes', 'fisher', 'captain',
  // The pub.
  'out', 'portrait', 'pipes', 'fire', 'menu', 'bottles', 'loaf', 'eggs', 'sink', 'granny', 'lawyer', 'donkey', 'dolors', 'quim', 'ham',
  // The square.
  'down', 'banner', 'stall', 'band', 'fountain', 'statue', 'cat', 'tower', 'hamish', 'nuria', 'gull'
] as const;
export type Spot = (typeof SPOTS)[number];

export interface SpotPlace {
  /** x, y, width and height of the button. */
  box: readonly [number, number, number, number];
  /** Where Paco stands for it. */
  stand: readonly [number, number];
}

/** Later ones in `SPOTS` lie on top, so the sky comes first and what stands in front of it after. */
export const PLACES: Record<Place, Partial<Record<Spot, SpotPlace>>> = {
  beach: {
    sky: { box: [0, 4, 1400, 120], stand: [645, 324] },
    sea: { box: [360, 176, 500, 50], stand: [560, 306] },
    light: { box: [262, 62, 56, 112], stand: [330, 304] },
    path: { box: [1080, 150, 190, 140], stand: [1120, 304] },
    hill: { box: [1236, 24, 104, 92], stand: [1180, 304] },
    wreck: { box: [24, 196, 160, 98], stand: [204, 314] },
    crab: { box: [212, 284, 88, 52], stand: [312, 326] },
    castle: { box: [386, 262, 76, 54], stand: [480, 316] },
    prints: { box: [482, 324, 94, 26], stand: [590, 340] },
    chair: { box: [500, 256, 70, 48], stand: [474, 312] },
    camp: { box: [736, 284, 66, 34], stand: [812, 316] },
    trumpet: { box: [830, 314, 48, 26], stand: [894, 332] },
    empty: { box: [576, 244, 44, 58], stand: [636, 312] },
    full: { box: [676, 244, 44, 58], stand: [660, 312] },
    rules: { box: [782, 218, 56, 74], stand: [812, 308] },
    gull: { box: [874, 170, 42, 40], stand: [880, 304] },
    thistle: { box: [944, 236, 42, 58], stand: [930, 310] },
    towel: { box: [1046, 288, 124, 34], stand: [1030, 324] },
    tin: { box: [1088, 280, 36, 30], stand: [1070, 324] },
    cow: { box: [1042, 222, 146, 80], stand: [1010, 320] }
  },
  harbour: {
    sky: { box: [0, 4, 1700, 86], stand: [1000, 312] },
    sea: { box: [770, 184, 290, 50], stand: [860, 306] },
    light: { box: [840, 74, 50, 112], stand: [840, 306] },
    ferry: { box: [1150, 62, 520, 160], stand: [1420, 310] },
    back: { box: [4, 240, 48, 100], stand: [40, 330] },
    shop: { box: [84, 170, 170, 124], stand: [168, 306] },
    door: { box: [296, 186, 200, 108], stand: [370, 304] },
    tomatoes: { box: [420, 258, 62, 42], stand: [450, 314] },
    up: { box: [512, 160, 74, 134], stand: [548, 304] },
    poster: { box: [604, 206, 38, 54], stand: [622, 306] },
    phone: { box: [664, 200, 44, 96], stand: [718, 308] },
    pots: { box: [772, 254, 76, 46], stand: [820, 316] },
    fisher: { box: [878, 212, 58, 88], stand: [956, 312] },
    boots: { box: [962, 266, 52, 36], stand: [990, 318] },
    bollard: { box: [1040, 264, 32, 36], stand: [1084, 312] },
    gull: { box: [1106, 176, 42, 40], stand: [1112, 306] },
    sign: { box: [1168, 218, 48, 74], stand: [1192, 306] },
    captain: { box: [1214, 210, 62, 90], stand: [1206, 312] },
    booth: { box: [1276, 190, 82, 106], stand: [1262, 314] }
  },
  pub: {
    sky: { box: [104, 122, 60, 66], stand: [134, 306] },
    out: { box: [18, 150, 58, 136], stand: [52, 306] },
    lawyer: { box: [150, 252, 56, 48], stand: [216, 318] },
    granny: { box: [254, 212, 82, 86], stand: [350, 318] },
    portrait: { box: [392, 78, 60, 66], stand: [424, 306] },
    fire: { box: [380, 196, 88, 84], stand: [424, 306] },
    donkey: { box: [460, 188, 98, 112], stand: [470, 322] },
    pipes: { box: [480, 104, 56, 70], stand: [500, 306] },
    menu: { box: [566, 84, 62, 78], stand: [598, 306] },
    bottles: { box: [656, 96, 160, 72], stand: [736, 314] },
    quim: { box: [572, 198, 56, 102], stand: [634, 316] },
    loaf: { box: [652, 208, 42, 26], stand: [672, 314] },
    dolors: { box: [706, 160, 58, 70], stand: [734, 314] },
    eggs: { box: [792, 196, 32, 36], stand: [806, 314] },
    ham: { box: [854, 22, 32, 38], stand: [858, 314] },
    sink: { box: [864, 112, 124, 172], stand: [902, 308] }
  },
  square: {
    sky: { box: [0, 4, 1500, 84], stand: [600, 312] },
    down: { box: [12, 172, 76, 122], stand: [52, 304] },
    band: { box: [92, 190, 186, 108], stand: [300, 314] },
    stall: { box: [316, 188, 112, 108], stand: [372, 312] },
    banner: { box: [470, 100, 220, 34], stand: [580, 308] },
    statue: { box: [532, 154, 60, 70], stand: [500, 316] },
    fountain: { box: [498, 240, 128, 58], stand: [484, 318] },
    hamish: { box: [658, 182, 92, 118], stand: [744, 318] },
    nuria: { box: [800, 210, 46, 90], stand: [786, 318] },
    tower: { box: [858, 154, 146, 146], stand: [866, 322] },
    church: { box: [1012, 56, 190, 238], stand: [1100, 308] },
    hat: { box: [1038, 44, 48, 22], stand: [1030, 312] },
    gull: { box: [1032, 6, 60, 40], stand: [1030, 312] },
    cat: { box: [1262, 208, 48, 34], stand: [1286, 308] },
    hill: { box: [1366, 2, 130, 294], stand: [1410, 312] }
  }
};

/** Where he comes in, by where he has come from. */
export const ENTRY: Record<Place, Partial<Record<Place, readonly [number, number]>>> = {
  beach: { harbour: [1120, 312] },
  harbour: { beach: [60, 322], pub: [370, 308], square: [548, 308] },
  pub: { harbour: [70, 312] },
  square: { harbour: [66, 312] }
};

/** The top of everybody's head, which is where their words go. */
export type Cast =
  | 'gull' | 'cow' | 'crab' | 'captain' | 'fisher' | 'mum' | 'crowd' | 'dolors' | 'quim' | 'granny' | 'lawyer' | 'donkey'
  | 'nuria' | 'hamish' | 'tower' | 'piper' | 'avia' | 'ferran' | 'dog';
export const HEADS: Record<Place | 'house', Partial<Record<Cast, readonly [number, number]>>> = {
  beach: { gull: [894, 168], cow: [1086, 222], crab: [258, 282] },
  harbour: { gull: [1126, 174], captain: [1246, 212], fisher: [908, 212], mum: [686, 198], crowd: [370, 200], dolors: [370, 200] },
  pub: { crowd: [330, 196], dolors: [736, 166], quim: [596, 198], granny: [296, 208], lawyer: [178, 226], donkey: [492, 184] },
  square: { gull: [1054, 10], nuria: [825, 212], hamish: [702, 182], tower: [932, 156], piper: [150, 206], crowd: [600, 150] },
  house: { avia: [288, 130], ferran: [490, 130], dog: [206, 254] }
};

/** What moves once Núria has eaten: she is at the top of the tower, and the tower is a tower. */
export const RAISED: { spots: Partial<Record<Spot, SpotPlace>>; heads: Partial<Record<Cast, readonly [number, number]>> } = {
  spots: {
    nuria: { box: [900, 64, 46, 48], stand: [866, 322] },
    tower: { box: [858, 112, 146, 188], stand: [866, 322] }
  },
  heads: { nuria: [922, 64], tower: [932, 60] }
};

/** The first time he walks in anywhere, he walks as far as this, so that everybody has a look at him. */
export const ENTRANCE: Partial<Record<Place, readonly [number, number]>> = { pub: [440, 326], square: [768, 326] };

/** Being thrown: up to the steeple, and down again by way of the fountain. */
export const STEEPLE = [1050, 122] as const;
export const SPLASH = [562, 290] as const;
export const DRIPPING = [486, 320] as const;
