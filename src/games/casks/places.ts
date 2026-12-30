/**
 * Where everything is. A place is as tall as the picture and several times as
 * wide, and the camera goes along it with Paco. One set of numbers for the art,
 * for the buttons laid over it and for where he walks to.
 */
/** The part of a place that is on screen at once. */
export const W = 640;
export const H = 360;

export const PLACE_NAMES = ['beach', 'harbour', 'pub', 'square', 'shop'] as const;
export type Place = (typeof PLACE_NAMES)[number];

/** How wide each place is, and how near and how far its floor goes. */
export const WIDTH: Record<Place, number> = { beach: 1400, harbour: 1700, pub: 1000, square: 1500, shop: 760 };
export const FLOOR: Record<Place, readonly [number, number]> = { beach: [300, 346], harbour: [302, 346], pub: [296, 346], square: [300, 346], shop: [296, 346] };

export const SPOTS = [
  // The weather and what is far away lie at the bottom of the heap.
  'sky', 'sea', 'light', 'ferry', 'hill', 'church', 'hat',
  // The beach.
  'path', 'wreck', 'prints', 'castle', 'chair', 'camp', 'trumpet', 'crab', 'rules', 'thistle', 'towel', 'tin', 'cow', 'tenant', 'empty', 'full',
  // The harbour.
  'back', 'shop', 'door', 'tally', 'poster', 'up', 'phone', 'pots', 'boots', 'bollard', 'sign', 'booth', 'tomatoes', 'fisher', 'captain',
  // The pub.
  'out', 'portrait', 'pipes', 'fire', 'menu', 'bottles', 'loaf', 'eggs', 'sink', 'granny', 'lawyer', 'donkey', 'dolors', 'quim', 'ham',
  // The square.
  'down', 'banner', 'stall', 'band', 'fountain', 'statue', 'cat', 'tower', 'hamish', 'nuria', 'gull',
  // The button shop.
  'shopdoor', 'drawers', 'father', 'calendar', 'shelf', 'sofa', 'gerald', 'till'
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
    crab: { box: [212, 284, 88, 52], stand: [322, 326] },
    castle: { box: [386, 262, 76, 54], stand: [484, 316] },
    prints: { box: [482, 324, 94, 26], stand: [590, 340] },
    chair: { box: [500, 256, 70, 48], stand: [474, 312] },
    camp: { box: [736, 284, 66, 34], stand: [820, 316] },
    trumpet: { box: [830, 314, 48, 26], stand: [904, 332] },
    empty: { box: [576, 244, 44, 58], stand: [648, 312] },
    full: { box: [676, 244, 44, 58], stand: [648, 312] },
    rules: { box: [782, 218, 56, 74], stand: [864, 308] },
    gull: { box: [874, 170, 42, 40], stand: [850, 306] },
    thistle: { box: [944, 236, 42, 58], stand: [912, 310] },
    towel: { box: [1046, 288, 124, 34], stand: [1030, 320] },
    tin: { box: [1088, 280, 36, 30], stand: [1050, 318] },
    cow: { box: [1042, 222, 146, 80], stand: [1010, 320] },
    tenant: { box: [1166, 250, 90, 80], stand: [1130, 324] }
  },
  harbour: {
    sky: { box: [0, 4, 1700, 86], stand: [1000, 312] },
    sea: { box: [770, 184, 290, 50], stand: [1036, 308] },
    light: { box: [840, 74, 50, 112], stand: [744, 312] },
    ferry: { box: [1150, 62, 520, 160], stand: [1412, 316] },
    back: { box: [4, 240, 48, 100], stand: [74, 330] },
    shop: { box: [84, 170, 170, 124], stand: [276, 308] },
    door: { box: [296, 186, 200, 108], stand: [322, 306] },
    tomatoes: { box: [420, 258, 62, 42], stand: [506, 314] },
    up: { box: [512, 160, 74, 134], stand: [548, 304] },
    poster: { box: [604, 206, 38, 54], stand: [578, 308] },
    phone: { box: [664, 200, 44, 96], stand: [738, 310] },
    tally: { box: [832, 202, 46, 50], stand: [744, 316] },
    pots: { box: [772, 254, 76, 46], stand: [744, 316] },
    fisher: { box: [878, 212, 58, 88], stand: [1036, 312] },
    boots: { box: [950, 262, 64, 40], stand: [1036, 316] },
    bollard: { box: [1056, 264, 32, 36], stand: [1036, 312] },
    gull: { box: [1096, 176, 42, 40], stand: [1146, 308] },
    sign: { box: [1168, 208, 48, 84], stand: [1146, 314] },
    captain: { box: [1218, 210, 58, 90], stand: [1146, 314] },
    booth: { box: [1276, 178, 104, 118], stand: [1412, 316] }
  },
  pub: {
    sky: { box: [104, 122, 60, 66], stand: [134, 306] },
    out: { box: [18, 150, 58, 136], stand: [52, 306] },
    lawyer: { box: [150, 252, 56, 48], stand: [102, 318] },
    granny: { box: [254, 212, 82, 86], stand: [396, 318] },
    portrait: { box: [392, 78, 60, 66], stand: [424, 306] },
    fire: { box: [380, 196, 88, 84], stand: [372, 310] },
    donkey: { box: [460, 188, 98, 112], stand: [420, 322] },
    pipes: { box: [480, 104, 56, 70], stand: [436, 314] },
    menu: { box: [566, 84, 62, 78], stand: [652, 314] },
    bottles: { box: [656, 96, 160, 72], stand: [664, 316] },
    quim: { box: [572, 198, 56, 102], stand: [678, 316] },
    loaf: { box: [652, 208, 42, 26], stand: [636, 320] },
    dolors: { box: [706, 160, 58, 70], stand: [664, 316] },
    eggs: { box: [792, 196, 32, 36], stand: [840, 314] },
    ham: { box: [854, 22, 32, 38], stand: [858, 314] },
    sink: { box: [864, 112, 124, 172], stand: [892, 310] }
  },
  shop: {
    sky: { box: [104, 88, 112, 92], stand: [160, 306] },
    father: { box: [476, 112, 48, 56], stand: [566, 318] },
    calendar: { box: [228, 78, 48, 60], stand: [262, 312] },
    shopdoor: { box: [14, 126, 70, 164], stand: [60, 308] },
    sofa: { box: [122, 220, 98, 80], stand: [232, 318] },
    drawers: { box: [286, 36, 282, 118], stand: [324, 308] },
    gerald: { box: [424, 160, 62, 72], stand: [368, 318] },
    till: { box: [510, 190, 50, 42], stand: [566, 318] },
    shelf: { box: [624, 98, 124, 112], stand: [604, 312] }
  },
  square: {
    sky: { box: [0, 4, 1500, 84], stand: [600, 312] },
    down: { box: [12, 172, 76, 122], stand: [52, 304] },
    band: { box: [92, 190, 186, 108], stand: [332, 316] },
    stall: { box: [316, 188, 112, 108], stand: [456, 316] },
    banner: { box: [470, 100, 220, 34], stand: [456, 320] },
    statue: { box: [532, 154, 60, 70], stand: [474, 318] },
    fountain: { box: [498, 240, 128, 58], stand: [470, 320] },
    hamish: { box: [658, 182, 92, 118], stand: [620, 324] },
    nuria: { box: [800, 210, 46, 90], stand: [768, 322] },
    tower: { box: [866, 154, 134, 146], stand: [1034, 322] },
    church: { box: [1012, 70, 190, 224], stand: [1220, 314] },
    hat: { box: [1026, 40, 60, 30], stand: [1112, 314] },
    gull: { box: [1032, 4, 60, 36], stand: [1112, 314] },
    cat: { box: [1262, 208, 48, 34], stand: [1222, 312] },
    hill: { box: [1366, 2, 130, 294], stand: [1340, 314] }
  }
};

/** Where he comes in, by where he has come from. */
export const ENTRY: Record<Place, Partial<Record<Place, readonly [number, number]>>> = {
  beach: { harbour: [1120, 312] },
  harbour: { beach: [60, 322], pub: [326, 308], square: [548, 308], shop: [170, 310] },
  pub: { harbour: [70, 312] },
  square: { harbour: [66, 312] },
  shop: { harbour: [66, 312] }
};

/** The top of everybody's head, which is where their words go. */
export type Cast =
  | 'gull' | 'cow' | 'crab' | 'captain' | 'fisher' | 'mum' | 'crowd' | 'dolors' | 'quim' | 'granny' | 'lawyer' | 'donkey'
  | 'nuria' | 'hamish' | 'tower' | 'piper' | 'gerald' | 'avia' | 'ferran' | 'dog';
export const HEADS: Record<Place | 'house', Partial<Record<Cast, readonly [number, number]>>> = {
  beach: { gull: [894, 168], cow: [1086, 222], crab: [258, 282] },
  harbour: { gull: [1116, 174], captain: [1246, 212], fisher: [908, 212], mum: [686, 198], crowd: [370, 200], dolors: [370, 200] },
  pub: { crowd: [330, 196], dolors: [736, 166], quim: [596, 198], granny: [296, 208], lawyer: [178, 226], donkey: [492, 184], gerald: [236, 194] },
  shop: { gerald: [452, 160] },
  square: { gull: [1054, 40], nuria: [825, 212], hamish: [702, 182], tower: [932, 156], piper: [150, 206], crowd: [600, 150] },
  house: { avia: [288, 130], ferran: [490, 130], dog: [206, 254] }
};

type Moved = { spots: Partial<Record<Spot, SpotPlace>>; heads: Partial<Record<Cast, readonly [number, number]>> };

/** What moves once Núria has eaten: she is at the top of the tower, and the tower is a tower. */
export const RAISED: Moved = {
  spots: {
    nuria: { box: [899, 100, 58, 46], stand: [1034, 322] },
    tower: { box: [866, 146, 134, 154], stand: [1034, 322] }
  },
  heads: { nuria: [922, 100], tower: [932, 146] }
};

/** Whatever is somewhere else once the story has got so far, the last of them first. */
const MOVED: Partial<Record<Place, readonly (Moved & { when: string | ((s: Told) => boolean) })[]>> = {
  harbour: [
    // In the rain she is behind the window of the booth.
    { when: s => s.weather === 'rain', spots: { captain: { box: [1296, 200, 60, 44], stand: [1412, 316] } }, heads: {} },
    // With something to hand over he goes right up to him.
    { when: s => s.weather === 'fog' && !!s.items?.includes('tin'), spots: { fisher: { box: [878, 212, 58, 88], stand: [972, 322] } }, heads: {} }
  ],
  square: [
    { when: 'gullGone', spots: { gull: { box: [1116, 104, 62, 46], stand: [1056, 316] }, hat: { box: [1026, 28, 60, 42], stand: [1112, 314] } }, heads: { gull: [1140, 104] } },
    { when: 'fed', ...RAISED }
  ]
};
interface Told { place: Place; weather?: string; items?: readonly string[]; flags: Partial<Record<string, true>> }
const moved = (s: Told): readonly Moved[] => (MOVED[s.place] ?? []).filter(m => (typeof m.when === 'string' ? s.flags[m.when] : m.when(s)));

/** Where a thing is as things stand, and the top of somebody's head. */
export const spotIn = (s: Told, spot: Spot): SpotPlace => moved(s).find(m => m.spots[spot])?.spots[spot] ?? PLACES[s.place][spot]!;
export const headIn = (s: Told, who: Cast): readonly [number, number] | undefined => moved(s).find(m => m.heads[who])?.heads[who] ?? HEADS[s.place][who];

/** The first time he walks in anywhere, he walks as far as this, so that everybody has a look at him. */
export const ENTRANCE: Partial<Record<Place, readonly [number, number]>> = { pub: [440, 326], square: [768, 326] };

/** Where he is held to be thrown: so far in front of Hamish, and with his feet so high. */
export const HURLED = [32, 254] as const;
/** Being thrown: up to the steeple, and down again by way of the fountain. */
export const STEEPLE = [1062, 110] as const;
export const SPLASH = [562, 290] as const;
export const DRIPPING = [470, 320] as const;
