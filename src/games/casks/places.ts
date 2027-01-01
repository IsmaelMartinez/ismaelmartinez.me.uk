/**
 * Where everything is. A place is as tall as the picture and several times as
 * wide, and the camera goes along it with Paco. One set of numbers for the art,
 * for the buttons laid over it and for where he walks to.
 */
import { late } from './beats';

/** The part of a place that is on screen at once. */
export const W = 640;
export const H = 360;

export const PLACE_NAMES = ['beach', 'harbour', 'pub', 'square', 'shop', 'hill', 'still', 'house', 'deck', 'butcher', 'night', 'wreck'] as const;
export type Place = (typeof PLACE_NAMES)[number];
/** With a roof over them, or with a weather of their own, as the beach had last night. */
export const INDOORS: readonly Place[] = ['pub', 'shop', 'still', 'house', 'butcher', 'night', 'wreck'];

/** How wide each place is, and how near and how far its floor goes. */
export const WIDTH: Record<Place, number> = { beach: 1400, harbour: 1700, pub: 1000, square: 1500, shop: 760, hill: 1700, still: 1000, house: 1400, deck: 640, butcher: 900, night: 1400, wreck: 860 };
export const FLOOR: Record<Place, readonly [number, number]> = { beach: [300, 346], harbour: [302, 346], pub: [296, 346], square: [300, 346], shop: [296, 346], hill: [302, 346], still: [296, 346], house: [316, 346], deck: [300, 346], butcher: [296, 346], night: [300, 346], wreck: [296, 346] };

export const SPOTS = [
  // The weather and what is far away lie at the bottom of the heap.
  'sky', 'sea', 'light', 'ferry', 'hill', 'church', 'hat', 'cushion',
  // The butcher's, which on a Tuesday has people standing in front of all of it.
  'street', 'hooks', 'slate', 'hams', 'chart', 'counter', 'scales', 'urn', 'block',
  // The beach.
  'path', 'wreck', 'prints', 'castle', 'chair', 'camp', 'trumpet', 'crab', 'rules', 'thistle', 'towel', 'tin', 'cow', 'tenant', 'slept', 'empty', 'full',
  // The harbour.
  'back', 'shop', 'door', 'tally', 'poster', 'up', 'phone', 'pots', 'boots', 'bollard', 'sign', 'booth', 'tomatoes', 'fisher', 'captain',
  // The pub.
  'out', 'team', 'loch', 'trout', 'bulb', 'card', 'bill', 'portrait', 'pipes', 'fire', 'menu', 'darts', 'bottles', 'loaf', 'eggs', 'sink', 'granny', 'lawyer', 'donkey', 'dolors', 'quim', 'ham',
  // The square.
  'down', 'banner', 'stall', 'band', 'fountain', 'statue', 'cat', 'tower', 'hamish', 'nuria', 'gull',
  // The button shop.
  'shopdoor', 'drawers', 'father', 'calendar', 'shelf', 'sofa', 'gerald', 'till',
  // The hill road.
  'lane', 'burn', 'bridge', 'flock', 'signpost', 'still', 'gate', 'troll', 'goat',
  // The distillery.
  'yard', 'copper', 'rack', 'samples', 'book', 'angels', 'patch', 'hook',
  // Can MacPuig.
  'dinner', 'coats', 'dresser', 'front', 'family', 'clock', 'plant', 'telescope', 'trapdoor', 'basin', 'ferran', 'avia', 'soup', 'dog',
  // On the lamp's side of the counter, and whose it is.
  'steak', 'carme',
  // The beach, last night.
  'dry', 'hollow',
  // The saloon of the old ferry.
  'hatch', 'belts', 'notice', 'tables', 'service', 'roll', 'teapot', 'porthole', 'heap', 'register', 'case', 'waiter',
  'van', 'snail'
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
    trumpet: { box: [826, 308, 56, 36], stand: [904, 332] },
    slept: { box: [606, 256, 84, 44], stand: [574, 322] },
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
    bollard: { box: [1052, 260, 40, 44], stand: [1036, 312] },
    gull: { box: [1096, 176, 42, 40], stand: [1146, 308] },
    // As close as he can be without his hat over half of it.
    sign: { box: [1158, 208, 48, 84], stand: [1110, 314] },
    captain: { box: [1218, 196, 58, 104], stand: [1146, 314] },
    booth: { box: [1276, 178, 104, 118], stand: [1412, 316] },
    van: { box: [1388, 246, 84, 54], stand: [1500, 318] },
    // At the foot of the steps. He is small, and the button is as large as a thumb.
    snail: { box: [584, 272, 44, 40], stand: [560, 318] }
  },
  pub: {
    sky: { box: [104, 122, 60, 66], stand: [134, 306] },
    out: { box: [18, 150, 58, 136], stand: [52, 306] },
    // What hangs over their heads, and what it costs to ask the man underneath.
    team: { box: [194, 102, 62, 44], stand: [238, 326] },
    loch: { box: [268, 90, 44, 54], stand: [290, 326] },
    trout: { box: [314, 110, 48, 30], stand: [352, 326] },
    bulb: { box: [276, 58, 42, 28], stand: [296, 326] },
    card: { box: [207, 272, 46, 28], stand: [172, 326] },
    // All of it, along the floor, under everybody's feet.
    bill: { box: [88, 300, 620, 22], stand: [420, 332] },
    lawyer: { box: [150, 252, 56, 48], stand: [102, 318] },
    granny: { box: [254, 212, 82, 86], stand: [396, 318] },
    portrait: { box: [392, 78, 60, 66], stand: [424, 306] },
    fire: { box: [380, 196, 88, 84], stand: [372, 310] },
    donkey: { box: [460, 188, 98, 112], stand: [420, 322] },
    pipes: { box: [480, 104, 56, 70], stand: [436, 314] },
    menu: { box: [566, 84, 62, 78], stand: [652, 314] },
    darts: { box: [484, 38, 54, 58], stand: [450, 314] },
    bottles: { box: [656, 96, 160, 72], stand: [664, 316] },
    quim: { box: [572, 198, 56, 102], stand: [698, 316] },
    loaf: { box: [650, 200, 46, 38], stand: [636, 320] },
    dolors: { box: [706, 160, 58, 70], stand: [664, 316] },
    eggs: { box: [788, 190, 40, 44], stand: [840, 314] },
    ham: { box: [854, 22, 32, 38], stand: [858, 314] },
    sink: { box: [864, 112, 124, 172], stand: [876, 310] }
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
  hill: {
    sky: { box: [0, 4, 1700, 110], stand: [600, 312] },
    sea: { box: [500, 164, 90, 34], stand: [580, 308] },
    lane: { box: [40, 196, 70, 104], stand: [70, 318] },
    snail: { box: [100, 276, 44, 40], stand: [162, 320] },
    bridge: { box: [120, 196, 92, 104], stand: [244, 316] },
    burn: { box: [280, 316, 116, 44], stand: [214, 332] },
    troll: { box: [270, 114, 114, 160], stand: [240, 318] },
    goat: { box: [478, 200, 78, 104], stand: [216, 322] },
    flock: { box: [574, 160, 164, 140], stand: [560, 312] },
    signpost: { box: [738, 160, 104, 142], stand: [760, 316] },
    still: { box: [846, 84, 288, 214], stand: [976, 306] },
    cow: { box: [1284, 170, 128, 134], stand: [1210, 324] },
    gate: { box: [1424, 184, 118, 118], stand: [1574, 308] }
  },
  still: {
    sky: { box: [558, 2, 136, 60], stand: [560, 316] },
    yard: { box: [14, 122, 78, 166], stand: [60, 308] },
    book: { box: [104, 186, 98, 100], stand: [206, 312] },
    copper: { box: [208, 36, 190, 250], stand: [396, 314] },
    samples: { box: [460, 172, 82, 116], stand: [452, 310] },
    hook: { box: [704, 28, 64, 224], stand: [676, 314] },
    patch: { box: [582, 254, 86, 76], stand: [560, 326] },
    angels: { box: [772, 76, 170, 110], stand: [684, 326] },
    rack: { box: [776, 188, 218, 98], stand: [800, 306] }
  },
  house: {
    sky: { box: [296, 44, 72, 104], stand: [336, 330] },
    // His chair, the cloth in front of it and whatever is on the cloth: wherever it is pressed, he sits down to it.
    dinner: { box: [212, 180, 390, 112], stand: [164, 322] },
    front: { box: [18, 100, 84, 176], stand: [128, 324] },
    coats: { box: [106, 124, 60, 100], stand: [150, 324] },
    dresser: { box: [1018, 76, 104, 118], stand: [990, 324] },
    clock: { box: [680, 110, 48, 166], stand: [738, 328] },
    family: { box: [736, 56, 98, 54], stand: [738, 328] },
    avia: { box: [370, 164, 68, 78], stand: [276, 322] },
    soup: { box: [464, 222, 64, 40], stand: [276, 322] },
    ferran: { box: [604, 200, 62, 92], stand: [276, 322] },
    dog: { box: [312, 262, 78, 78], stand: [276, 322] },
    plant: { box: [734, 132, 64, 162], stand: [712, 330] },
    telescope: { box: [800, 142, 90, 152], stand: [904, 324] },
    trapdoor: { box: [764, 302, 124, 34], stand: [912, 332] },
    basin: { box: [1124, 196, 108, 80], stand: [1100, 322] }
  },
  deck: {},
  night: {
    sky: { box: [0, 4, 1400, 120], stand: [645, 324] },
    sea: { box: [360, 176, 500, 50], stand: [326, 306] },
    light: { box: [262, 62, 56, 112], stand: [330, 304] },
    path: { box: [1080, 150, 190, 140], stand: [1120, 304] },
    hill: { box: [1236, 24, 104, 92], stand: [1150, 304] },
    wreck: { box: [24, 196, 160, 98], stand: [204, 314] },
    crab: { box: [212, 284, 88, 52], stand: [322, 326] },
    castle: { box: [386, 262, 76, 54], stand: [484, 316] },
    prints: { box: [482, 324, 94, 26], stand: [590, 340] },
    chair: { box: [500, 256, 70, 48], stand: [474, 312] },
    camp: { box: [736, 284, 66, 34], stand: [820, 316] },
    trumpet: { box: [826, 308, 56, 36], stand: [904, 332] },
    // On the outside of either of them, or he is under a donkey.
    empty: { box: [576, 244, 44, 58], stand: [540, 318] },
    full: { box: [676, 244, 44, 58], stand: [744, 324] },
    rules: { box: [782, 218, 56, 74], stand: [864, 308] },
    gull: { box: [874, 170, 42, 40], stand: [850, 306] },
    thistle: { box: [944, 236, 42, 58], stand: [912, 310] },
    dry: { box: [1046, 288, 124, 34], stand: [1030, 320] },
    towel: { box: [1046, 288, 124, 34], stand: [1030, 320] },
    // On her way home, and not in a hurry.
    cow: { box: [1204, 186, 146, 118], stand: [1176, 320] },
    // Behind the two casks, looking over them as over a bar.
    donkey: { box: [596, 130, 100, 112], stand: [540, 318] },
    hollow: { box: [584, 304, 100, 40], stand: [566, 324] }
  },
  butcher: {
    sky: { box: [108, 84, 112, 92], stand: [160, 306] },
    street: { box: [14, 122, 72, 168], stand: [60, 308] },
    // The big ones by the ceiling, for cows, with room to the left for where they go to as the picture moves.
    hooks: { box: [60, 6, 132, 42], stand: [146, 312] },
    slate: { box: [230, 84, 84, 70], stand: [272, 306] },
    hams: { box: [322, 78, 250, 132], stand: [444, 306] },
    counter: { box: [590, 214, 172, 82], stand: [566, 314] },
    // The cow in tiles, over it.
    chart: { box: [664, 92, 92, 74], stand: [598, 326] },
    scales: { box: [612, 150, 50, 64], stand: [566, 314] },
    urn: { box: [706, 176, 44, 38], stand: [776, 312] },
    block: { box: [782, 232, 62, 60], stand: [764, 316] },
    steak: { box: [796, 66, 66, 112], stand: [780, 310] },
    nuria: { box: [104, 220, 46, 90], stand: [74, 324] },
    carme: { box: [152, 200, 50, 106], stand: [74, 324] },
    granny: { box: [208, 208, 58, 94], stand: [330, 326] },
    fisher: { box: [266, 192, 44, 104], stand: [330, 326] },
    lawyer: { box: [310, 178, 44, 113], stand: [330, 326] },
    hamish: { box: [354, 160, 70, 136], stand: [448, 326] },
    dolors: { box: [482, 186, 58, 114], stand: [448, 326] },
    // By the empty end of the counter, since from anywhere nearer he stands on Quim's foot and has his back in her face.
    captain: { box: [546, 189, 54, 118], stand: [694, 326] },
    quim: { box: [614, 201, 50, 106], stand: [694, 326] }
  },
  // The floor goes down to the right, and so does whoever walks on it.
  wreck: {
    sky: { box: [256, 66, 154, 62], stand: [322, 316] },
    hatch: { box: [14, 76, 84, 212], stand: [72, 304] },
    belts: { box: [100, 86, 90, 84], stand: [146, 307] },
    notice: { box: [194, 106, 52, 66], stand: [218, 311] },
    tables: { box: [232, 226, 292, 76], stand: [232, 312] },
    service: { box: [240, 214, 40, 40], stand: [232, 312] },
    teapot: { box: [322, 216, 50, 38], stand: [306, 316] },
    roll: { box: [391, 222, 40, 38], stand: [374, 319] },
    waiter: { box: [548, 242, 74, 52], stand: [524, 326] },
    case: { box: [550, 294, 72, 36], stand: [524, 326] },
    porthole: { box: [632, 122, 144, 66], stand: [640, 333] },
    heap: { box: [708, 206, 146, 152], stand: [694, 336] },
    register: { box: [670, 212, 52, 48], stand: [640, 333] }
  },
  square: {
    sky: { box: [0, 4, 1500, 84], stand: [600, 312] },
    down: { box: [12, 172, 76, 122], stand: [52, 304] },
    snail: { box: [84, 276, 44, 40], stand: [146, 320] },
    cushion: { box: [1062, 280, 48, 36], stand: [1032, 320] },
    band: { box: [92, 190, 186, 108], stand: [298, 318] },
    stall: { box: [316, 188, 112, 108], stand: [456, 316] },
    banner: { box: [470, 100, 220, 34], stand: [456, 320] },
    statue: { box: [532, 154, 60, 70], stand: [474, 318] },
    fountain: { box: [498, 240, 128, 58], stand: [470, 320] },
    hamish: { box: [658, 170, 92, 130], stand: [620, 324] },
    nuria: { box: [800, 198, 46, 102], stand: [768, 322] },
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
  beach: { harbour: [1120, 312], wreck: [204, 314] },
  harbour: { beach: [60, 322], pub: [326, 308], square: [548, 308], shop: [170, 310] },
  pub: { harbour: [70, 312] },
  // Down off the church there is only the one place to land.
  square: { harbour: [66, 312], square: [1214, 314], hill: [1340, 314], butcher: [430, 316] },
  shop: { harbour: [66, 312] },
  hill: { square: [76, 320], still: [976, 308], house: [1556, 308] },
  still: { hill: [76, 312] },
  house: { hill: [128, 326], night: [990, 324] },
  deck: { harbour: [262, 316] },
  butcher: { square: [72, 312] },
  night: { house: [566, 324] },
  wreck: { beach: [76, 304] }
};

/** The top of everybody's head, which is where their words go. */
export type Cast =
  | 'gull' | 'cow' | 'crab' | 'captain' | 'fisher' | 'mum' | 'crowd' | 'dolors' | 'quim' | 'granny' | 'lawyer' | 'donkey'
  | 'nuria' | 'hamish' | 'tower' | 'piper' | 'gerald' | 'avia' | 'ferran' | 'dog'
  | 'troll' | 'goat' | 'sheep' | 'gordon' | 'remei' | 'carme' | 'plumber';
export const HEADS: Record<Place, Partial<Record<Cast, readonly [number, number]>>> = {
  beach: { gull: [894, 168], cow: [1086, 222], crab: [258, 282] },
  harbour: { gull: [1116, 174], captain: [1246, 196], fisher: [908, 212], mum: [686, 198], crowd: [370, 200], dolors: [370, 200] },
  pub: { crowd: [330, 196], dolors: [736, 166], quim: [596, 198], granny: [296, 208], lawyer: [178, 226], donkey: [492, 184], gerald: [236, 200], plumber: [946, 174] },
  shop: { gerald: [452, 166] },
  square: { gull: [1054, 40], nuria: [825, 200], hamish: [702, 170], tower: [932, 156], piper: [150, 194], crowd: [600, 150] },
  house: { avia: [404, 166], ferran: [634, 200], dog: [334, 262], lawyer: [560, 262] },
  hill: { troll: [300, 112], goat: [496, 196], sheep: [604, 246], cow: [1364, 164] },
  still: { gordon: [820, 76], remei: [894, 60], sheep: [626, 34] },
  butcher: { nuria: [126, 222], carme: [177, 202], granny: [238, 208], lawyer: [340, 178], fisher: [290, 192], hamish: [386, 158], crowd: [444, 150], dolors: [510, 186], quim: [640, 213], captain: [572, 193] },
  wreck: { crab: [586, 244] },
  night: { gull: [894, 168], cow: [1254, 180], crab: [258, 282], donkey: [632, 124] },
  // Whoever is on the quay is seen through the telescope.
  deck: { captain: [392, 214], fisher: [114, 58], dolors: [114, 58], gerald: [114, 58], piper: [114, 58], troll: [114, 58], gordon: [114, 58], hamish: [114, 58], nuria: [114, 58], crowd: [114, 58], quim: [114, 58], granny: [114, 58], lawyer: [114, 58], donkey: [114, 58], plumber: [114, 58] }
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

/** Where the troll stands off his bridge: his head hangs well in front of that. */
export const BANK = 440;

/** The tops of their heads once those two have sat down on the floor of the shop. */
export const FED = { nuria: [108, 238], carme: [190, 230] } as const;

/** Whatever is somewhere else once the story has got so far, the last of them first. */
const MOVED: Partial<Record<Place, readonly (Moved & { when: string | ((s: Told) => boolean) })[]>> = {
  hill: [
    // Off his bridge, with his hair done.
    { when: 'crossed', spots: { troll: { box: [376, 140, 116, 162], stand: [340, 318] }, goat: { box: [512, 200, 88, 104], stand: [724, 324] }, flock: { box: [652, 160, 150, 140], stand: [730, 322] }, bridge: { box: [290, 256, 90, 60], stand: [336, 318] } }, heads: { troll: [BANK - 36, 140], goat: [578, 196], sheep: [684, 246] } }
  ],
  harbour: [
    // In the rain she is behind the window of the booth.
    { when: s => s.weather === 'rain', spots: { captain: { box: [1296, 200, 60, 44], stand: [1412, 316] } }, heads: {} },
    // With something to hand over he goes right up to him.
    { when: s => s.weather === 'fog' && !!s.items?.includes('tin'), spots: { fisher: { box: [878, 212, 58, 88], stand: [972, 322] } }, heads: {} }
  ],
  square: [
    // First in the queue, and not letting go of the door.
    { when: late, spots: { hamish: { box: [440, 170, 88, 130], stand: [560, 324] } }, heads: { hamish: [482, 170] } },
    { when: 'gullGone', spots: { gull: { box: [1116, 104, 62, 46], stand: [1056, 316] }, hat: { box: [1026, 28, 60, 42], stand: [1112, 314] } }, heads: { gull: [1140, 104] } },
    { when: 'fed', ...RAISED }
  ],
  night: [{ when: 'guarded', spots: { cow: { box: [1042, 222, 146, 80], stand: [1010, 320] } }, heads: { cow: [1086, 222] } }, { when: 'tucked', spots: { cow: { box: [1204, 186, 146, 118], stand: [1010, 320] } }, heads: {} }],
  butcher: [
    // With everybody in, whoever has something for her finds the gap between two of them.
    { when: late, spots: { carme: { box: [652, 126, 52, 88], stand: [576, 324] } }, heads: { carme: [678, 128] } },
    // One day a week, and hers.
    { when: 'against', spots: { carme: { box: [652, 126, 52, 88], stand: [620, 318] } }, heads: { carme: [678, 128] } },
    // With half a sandwich each they are on the floor, and that is where they stay.
    { when: 'vegFed', spots: { nuria: { box: [84, 236, 62, 76], stand: [52, 324] }, carme: { box: [150, 230, 58, 80], stand: [52, 324] } }, heads: FED },
    // Out in the square, with his nose on the glass.
    { when: s => s.weather === 'sun' && !s.flags.aired, spots: {}, heads: { hamish: [164, 112] } },
    // With everybody in, he moans at the window from beside it: in front of it he had his back to three of them.
    { when: 'aired', spots: { sky: { box: [108, 84, 112, 92], stand: [74, 324] } }, heads: {} },
    // Whoever has been frightened by the bell is on a hook, or under the counter. Whoever is next stands in front of the hams.
    { when: s => hooked(s, 'hamish'), spots: {}, heads: { hamish: [522, 98] } },
    { when: s => hooked(s, 'dolors'), spots: {}, heads: { dolors: [366, 118] } },
    { when: s => hooked(s, 'fisher'), spots: {}, heads: { fisher: [630, 222] } },
    { when: s => !s.flags.aired, spots: {}, heads: { hamish: [518, 164], dolors: [388, 184], fisher: [306, 190], quim: [310, 192], crowd: [260, 170] } }
  ],
  // Back at work, one place farther on.
  wreck: [{ when: s => !!s.asked?.includes('tipped'), spots: { waiter: { box: [446, 200, 58, 52], stand: [524, 326] } }, heads: { crab: [474, 198] } }],
  house: [
    { when: s => SETTLED(s), spots: { avia: { box: [1146, 208, 58, 62], stand: [990, 324] }, ferran: { box: [1032, 200, 58, 60], stand: [990, 324] }, dog: { box: [1256, 268, 80, 78], stand: [1010, 328] }, basin: { box: [1205, 192, 50, 76], stand: [1010, 322] } }, heads: { avia: [1178, 212], ferran: [1062, 202], dog: [1278, 270] } },
    { when: 'given', spots: { dog: { box: [298, 286, 112, 54], stand: [276, 322] } }, heads: { dog: [386, 288] } }
  ]
};
/** Whether one of them has owned up to a ham and hung up beside it, where they stay until there is light. */
const hooked = (s: Told, who: string): boolean => !s.flags.aired && !!s.asked?.includes(`ham.${who}`);
/** Once she has laid the table and cleared it she is in front of the sink, and everybody has gone along to watch. */
export const SETTLED = (s: Pick<Told, 'asked' | 'talk'>): boolean => !!s.asked?.includes('avia.table') && s.talk !== 'avia';
interface Told { place: Place; weather?: string; items?: readonly string[]; asked?: readonly string[]; talk?: string | null; count?: Record<string, number>; flags: Partial<Record<string, true>> }
const moved = (s: Told): readonly Moved[] => (MOVED[s.place] ?? []).filter(m => (typeof m.when === 'string' ? s.flags[m.when] : m.when(s)));

/** Where a thing is as things stand, and the top of somebody's head. */
export const spotIn = (s: Told, spot: Spot): SpotPlace => moved(s).find(m => m.spots[spot])?.spots[spot] ?? PLACES[s.place][spot]!;
export const headIn = (s: Told, who: Cast): readonly [number, number] | undefined => moved(s).find(m => m.heads[who])?.heads[who] ?? HEADS[s.place][who];

/** The first time he walks in anywhere, he walks as far as this, so that everybody has a look at him. */
export const ENTRANCE: Partial<Record<Place, readonly [number, number]>> = { pub: [440, 326], square: [768, 326], shop: [368, 318], hill: [244, 318], house: [176, 328] };
/** His place at the table, which is behind it: whoever stops there sits down. */
export const CHAIR: readonly [number, number] = [276, 322];
/** Where his feet would be as he is drawn there, which is a good way higher up. */
export const SAT = 290;
/** Where he is once he has got up from it. */
export const RISES: readonly [number, number] = [164, CHAIR[1]];
/** Where he goes after her, when she has got up to stand in front of the sink: everything else is in there by then. */
export const FOLLOWS: readonly [number, number] = [990, 324];
/** His hat is on his head from the steeple until he hangs it by a door. */
export const hatted = (s: Told): boolean => !!s.flags.hat && !s.flags.pegged;
export const seated = (s: Told, paco: { x: number; y: number }): boolean => s.place === 'house' && !SETTLED(s) && paco.x === CHAIR[0] && paco.y === CHAIR[1];

/** As far as he gets up the hill until the troll has had enough. */
export const BRIDGE_AT = 244;
/** Where he lands in the burn, and where he is put out of it again. */
export const BURN: readonly [number, number] = [330, 340];
export const STONES: readonly [number, number] = [250, 328];
/** Whether he is in it. */
export const bathing = (s: { place: Place }, paco: { x: number; y: number }): boolean => s.place === 'hill' && paco.x === BURN[0] && paco.y === BURN[1];
/** At the butcher's: where he stands when they all see one another, in the one gap there is, and where he meets the steak. */
export const MARK: readonly [number, number] = [444, 326];
export const ADMIRES: readonly [number, number] = [744, 318];
/** Where he stands to have a table looked at, which wants room. */
export const ASIDE: readonly [number, number] = [1040, 318];
/** Where he gets to once he is let over. */
export const OVER: readonly [number, number] = [632, 324];

/** Thrown the other way, over the hill: out of the sky, into a troll's arms, and on to his feet. */
export const OVERHEAD = [96, -40] as const;
export const ARMS = [432, 270] as const;
export const SET_DOWN = [396, 322] as const;
/** Lying in them. */
export const held = (at: { x: number; y: number }): boolean => at.x === ARMS[0] && at.y === ARMS[1];

/** Where he is held to be thrown: so far in front of Hamish, and with his feet so high. */
export const HURLED = [32, 242] as const;
/** Being thrown: up to the steeple, and down again by way of the fountain. */
export const STEEPLE = [1062, 110] as const;
export const SPLASH = [562, 290] as const;
export const DRIPPING = [470, 320] as const;
