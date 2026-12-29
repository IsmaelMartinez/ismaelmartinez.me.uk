/**
 * Paco, who is looked at more than everybody else together and so is drawn by
 * himself. His head and his trunk are pictures, a pixel at a time and looking
 * to the right; his arms and legs are posed from joints, with knees and elbows
 * that bend, and go in front of and behind them.
 */
import { mouthAt, phaseAt, ramp, rgb, Sheet, towards, DUSK, SUN, type Paint, type Picture, type Ramp } from './figure';
import { draw, joint, rowsOf } from './puppet';

export type Sky = 'sun' | 'rain' | 'wind' | 'fog';

interface PacoLook {
  face: 1 | -1;
  /** Sixteenths of two steps, or null when he stands. */
  phase: number | null;
  /** 0 shut, 1 half open, 2 wide open. */
  mouth: 0 | 1 | 2;
  talking: boolean;
  /** Where his hand has got to as he talks. */
  lift: number;
  blink: boolean;
  breath: 0 | 1;
  casks: number;
  boot: boolean;
  /** Both his shoes, as it was before last night. */
  shod: boolean;
  pose: 'stand' | 'sand' | 'thrown';
  /** Out of a fountain, so his hair is flat. */
  wet: boolean;
  /** What the weather is doing to him, and how far it has got: a drop on its way down, a gust. */
  sky: Sky | null;
  beat: number;
}

/*
 * H h D  hair, light to dark          S s d  skin, light to dark
 * b      a brow     l  a heavy lid    w k    the white and the black of an eye
 * u      last night, under the eyes   n      the light on his nose
 * t      stubble    m  his mouth
 */
export const HEAD = `
  .....HHhhh.....
  ...HHhhhHHhD...
  ..HHhhDhhHhhDh.
  .hHhhDDhhhDhHhD
  .hhhhhHHhhhhhDD
  .hhDDhDSSSSDDh.
  .DhhDSbbSSSbb..
  ..sSdSSSSSSSSs.
  ..dsSSllSSllS..
  ..dSSSwkSSwkSn.
  ...dsSuuSSSSnnn
  ...dstSSSSSSnn.
  ....dttmmmmmt..
  ....dtttttttt..
  .....ddtttt....`;
/** His hair with a fountain in it. */
const WET = rowsOf(`
  ...............
  ...............
  .....HHHhhh....
  ...HHhhhhhhhhD.
  ..hhhDhhhDhhhD.
  .hhDhhhDhhhDhhD
  .hDhhDShDSShDb.`);
/** His hair with the wind behind him, and in front. The wind always goes the same way; he is the one who turns. */
const BLOWN = {
  behind: [rowsOf(`
  .......HHhhh...
  ....HHhhhhHhhh.
  ..HHhhhhhhDhhhh
  .Hhhhhhhhhhhh.h
  .hhhhhhhDDhhhh.
  .hhDhhDSSDhDDhh`), rowsOf(`
  .......HHhh.hh.
  ....HHhhhhhhhhh
  ..HHhhhhhhDhhD.
  .Hhhhhhhhhhhhhh
  .hhhhhhhDDhhh.h
  .hhDhhDSSDhDh..`)],
  before: [rowsOf(`
  ..hh.HHhhh.....
  hhhhhhhHHhh....
  .hDhhhhhhhHHh..
  hhhhhhhDhhhhHh.
  .DhhhDhhhDDDDD.
  hhDhhDSSSSSSSS.`), rowsOf(`
  .hh..HHhhh.....
  .hhhhhhHHhh....
  hhDhhhhhhhHHh..
  .hhhhhhDhhhhHh.
  hDhhhDhhhDDDDD.
  .hDhhDSSSSSSSS.`)]
};
/** His mouth when it is open, laid on the last three rows. */
export const OPEN: Record<1 | 2, string> = {
  1: `
  ....dttMMMMMt..
  ....dtttTTTtt..
  .....ddtttt....`,
  2: `
  ....dttEEEEEt..
  ....dttMMMMMt..
  .....ddTTTt....`
};
/*
 * o O q Q  his shirt, light to dark, open and half of it out of his trousers
 * V v      the vest under it           S s d  his neck
 * K G      belt and buckle
 */
export const TRUNK = `
  .....oOsSSOo...
  ...oooOqsSVOOq.
  ..oooOOqVVVvOOq
  .oooOOOqVVVvqOq
  .ooOOOOqVVVvqOq
  .ooOOOqVVVVvqOq
  .ooOOOqVVVVvqOq
  .oOOOqqVVVvVvqq
  .oOOOOqVVVVVvqq
  .oOOOqOqVVVVvq.
  .oOOOOOqVVVvvq.
  .oOOOOqKKKGKKK.
  .oOOOqq........
  .oOOqOq........
  ..OOqq.........`;

export const SHIRT = ramp('#e08f3c', '#bd6f2c');
const SLEEVE = ramp('#bd6f2c');
export const JEANS = ramp('#5f7db4', '#435a8c');
export const FAR_JEANS = ramp('#435a8c');
export const SKIN = ramp('#e8b088', '#c98a62');
export const FAR_SKIN = ramp('#cf9470');
const LEATHER = ramp('#9a5a30', '#74401f');
export const FAR_LEATHER = ramp('#7f4a28', '#5c341d');
export const RUBBER = ramp('#4fa65e', '#2f7040');
const HAIR: Paint = [70, 45, 38];
const S: Paint = rgb('#efba93');
export const PAINT: Record<string, Paint> = {
  h: HAIR, H: [118, 78, 56], D: [44, 27, 30], S, s: rgb('#dca078'), d: rgb('#b87a58'), n: [255, 214, 178], r: [226, 92, 74], R: [255, 168, 138], b: [50, 31, 32], l: rgb('#a86b50'), w: [255, 253, 246], k: [34, 24, 40],
  u: towards(S, [138, 92, 120], 0.42), t: towards(S, [92, 74, 84], 0.42), m: [112, 52, 48], M: [92, 24, 38], T: [218, 98, 96], E: [250, 244, 232],
  o: [245, 172, 88], O: [224, 143, 60], q: [184, 104, 42], Q: [146, 76, 40], V: [250, 242, 222], v: [214, 198, 180], K: [70, 44, 34], G: [240, 196, 84]
};

const THIGH = 6.7;
const SHIN = 6.6;
/** A cask down a trouser leg: a ball of denim with two hoops showing through. */
export function bulge(sheet: Sheet, cx: number, cy: number, c: Ramp): void {
  const [rx, ry] = [5.8, 5.6];
  sheet.next();
  for (let y = -8; y <= 8; y++) {
    for (let x = -8; x <= 8; x++) {
      const [u, v] = [x / rx, y / ry];
      if (Math.abs(u) ** 2.4 + Math.abs(v) ** 2.4 > 1) continue;
      const lit = u * 0.75 + v * 0.6;
      const hoop = Math.abs(y - Math.round(u * u * -1.4) + 3) < 0.5 || Math.abs(y - Math.round(u * u * -1.4) - 3) < 0.5;
      const base = lit < -0.5 ? c[0] : lit > 0.42 ? c[2] : c[1];
      sheet.dot(cx + x, cy + y, hoop ? towards(base, DUSK, 0.34) : y === -2 || y === 4 ? towards(base, SUN, 0.16) : base);
    }
  }
}

export function shoe(sheet: Sheet, near: boolean, boot: boolean, x: number, y: number, tip: boolean, shod = false): void {
  const [fx, fy] = [Math.round(x), Math.round(y)];
  sheet.next();
  if (near || boot || shod) {
    const brown = near || shod;
    const c = near ? LEATHER : shod ? FAR_LEATHER : RUBBER;
    const sole = rgb(brown ? '#3d2417' : '#e6dcc4');
    if (!brown) sheet.box(fx - 2, fy - 7, 5, 6, c);
    if (tip) {
      sheet.box(fx - 2, fy - 2, 4, 3, c);
      sheet.box(fx, fy, 4, 2, c);
      sheet.box(fx - 2, fy + 1, 2, 1, sole);
      return;
    }
    sheet.box(fx - 2, fy - 3, 5, 1, c);
    sheet.box(fx - 2, fy - 2, 8, 2, c);
    sheet.box(fx - 2, fy, 8, 1, sole);
    if (brown) sheet.dot(fx + 2, fy - 3, rgb('#f0e2c4'));
    return;
  }
  // The other one is still out there somewhere.
  if (tip) {
    sheet.box(fx - 1, fy - 2, 3, 3, FAR_SKIN);
    sheet.box(fx + 1, fy, 3, 2, FAR_SKIN);
    return;
  }
  sheet.box(fx - 2, fy - 2, 5, 1, FAR_SKIN);
  sheet.box(fx - 2, fy - 1, 7, 2, FAR_SKIN);
  sheet.dot(fx + 5, fy, FAR_SKIN[1]);
  sheet.dot(fx + 3, fy, FAR_SKIN[2]);
}

function buildPaco(p: PacoLook): Picture {
  const sheet = new Sheet(p.face);
  const sand = p.pose === 'sand';
  const turn = p.phase === null ? 0 : p.phase / 16;
  /** One foot's place in its step: along the ground and back through the air. */
  const step = (u: number): { x: number; up: number; tip: boolean } => {
    const k = u % 1;
    if (k < 0.5) return { x: 7 - k * 28, up: 0, tip: k > 0.44 };
    const q = (k - 0.5) * 2;
    return { x: -7 + (q * q * (3 - 2 * q)) * 14, up: Math.sin(q * Math.PI) * 4.4, tip: q < 0.42 };
  };
  const near = p.phase === null ? { x: 2.5, up: 0, tip: false } : step(turn);
  const far = p.phase === null ? { x: -3.5, up: 0, tip: false } : step(turn + 0.5);
  const spread = p.phase === null ? 0 : Math.abs(near.x - far.x) / 14;
  const hip = sand ? -4 : p.phase === null ? -16 : -16 + Math.round(spread * 1.6);
  const windy = p.sky === 'wind' && p.pose === 'stand';
  const lean = (p.phase === null ? 0 : 1) - (windy ? p.face : 0);

  const leg = (side: 'near' | 'far', hx: number, foot: { x: number; up: number; tip: boolean }) => {
    const c = side === 'near' ? JEANS : FAR_JEANS;
    const [fx, fy] = [foot.x, -3 - foot.up];
    const [kx, ky] = joint(hx, hip + 1, fx, fy, THIGH, SHIN, 1);
    sheet.limb(6, c, hx, hip + 1, kx, ky);
    sheet.limb(5, c, kx, ky, fx, fy - 1);
    sheet.join();
    // Turned up once, by somebody who was in a hurry.
    if (side === 'near' || p.shod || !p.boot) sheet.box(Math.round(fx) - 2, Math.round(fy) - 2, 5, 1, c[0]);
    shoe(sheet, side === 'near', p.boot && side === 'far', fx, -foot.up, foot.tip, p.shod);
  };
  if (sand) {
    // One leg out along the sand, and one knee up to lean on.
    sheet.limb(6, FAR_JEANS, 1, -3, 11, -4);
    sheet.limb(5, FAR_JEANS, 11, -4, 19, -3);
    sheet.join();
    sheet.next();
    sheet.box(21, -5, 3, 5, FAR_SKIN);
    sheet.box(22, -8, 3, 4, FAR_SKIN);
    sheet.limb(6, JEANS, 1, -4, 9, -12);
    sheet.limb(5, JEANS, 9, -11, 13, -4);
    sheet.join();
    shoe(sheet, true, false, 14, 0, false);
  } else {
    leg('far', -2.5, far);
    if (p.casks) bulge(sheet, -4 + far.x * 0.15, hip + 7 - Math.round(far.up * 0.3), FAR_JEANS);
    leg('near', 2, near);
    if (p.casks > 1) bulge(sheet, 5 + near.x * 0.15, hip + 7 - Math.round(near.up * 0.3), JEANS);
  }
  if (!sand) {
    sheet.next();
    sheet.box(-5, hip - 1, 12, 4, JEANS);
    if (p.casks) sheet.box(-6, hip + 1, 14, 2, JEANS);
  }

  const up = hip - 12 - p.breath;
  const arm = (side: 'near' | 'far', elbow: readonly [number, number], hand: readonly [number, number], open = false) => {
    const x = side === 'near' ? -1.5 + lean : 5 + lean;
    const y = up + 4;
    const sleeve = side === 'near' ? SHIRT : SLEEVE;
    const skin = side === 'near' ? SKIN : FAR_SKIN;
    const [ex, ey] = [x + elbow[0], y + elbow[1]];
    const [hx, hy] = [x + hand[0], y + hand[1]];
    sheet.limb(3, skin, ex, ey, hx, hy);
    sheet.box(Math.round(hx) - 1, Math.round(hy) - 1, 4, 3, skin);
    if (open) {
      sheet.dot(hx + 3, hy - 2, skin[1]);
      sheet.dot(hx + 1, hy - 3, skin[0]);
      sheet.dot(hx - 1, hy - 2, skin[1]);
    }
    sheet.limb(5, sleeve, x, y, ex, ey);
    // The sleeve is rolled above the elbow.
    sheet.next();
    const [dx, dy] = [hx - ex, hy - ey];
    const level = Math.abs(dx) > Math.abs(dy);
    if (level) sheet.box(Math.round(ex + Math.sign(dx) * 2), Math.round(ey) - 2, 2, 5, sleeve[0]);
    else sheet.box(Math.round(ex) - 2, Math.round(ey + Math.sign(dy) * 2), 5, 2, sleeve[0]);
  };
  const swing = p.phase === null ? 0 : near.x / 7;
  if (p.pose === 'thrown') arm('far', [6, -3], [10, -12], true);
  else if (sand) arm('far', [3, 5], [6, 9]);
  else arm('far', [1 + swing * 3.4, 6], [2 + swing * 7.5, 11.5 - Math.abs(swing) * 1.6]);

  draw(sheet, PAINT, rowsOf(TRUNK).slice(0, sand ? 12 : undefined), -7 + lean, up);
  // Whatever of his shirt is not in his trousers goes with the wind.
  if (windy) {
    const back = p.face < 0;
    for (let j = 0; j < 4; j++) {
      const long = 5 - j + ((p.beat + j) % 2);
      sheet.box(back ? -7 + lean - long : 7 + lean, up + 10 + j - (p.beat ? 1 : 0), long, 1, back ? SHIRT[j < 2 ? 0 : 1] : PAINT.q);
    }
  }
  const rows = rowsOf(HEAD);
  if (p.wet || p.sky === 'rain') rows.splice(0, WET.length, ...WET);
  if (p.sky === 'wind') rows.splice(0, 6, ...BLOWN[p.face > 0 ? 'behind' : 'before'][p.beat]);
  if (p.sky === 'sun') for (const j of [9, 10, 11]) rows[j] = rows[j].replace(/n(?=n*\.*$)/g, j === 9 ? 'R' : 'r');
  if (p.mouth) rows.splice(-3, 3, ...rowsOf(OPEN[p.mouth]));
  if (p.blink) {
    rows[8] = rows[8].replace(/l/g, 'S');
    rows[9] = rows[9].replace(/[wk]/g, 'l');
  }
  const tilt = windy ? lean - p.face : lean;
  draw(sheet, PAINT, rows, -6 + tilt, up - rows.length + 2);
  // From the end of his nose to his shoe, a drop at a time.
  if (p.sky === 'rain' && p.beat) {
    sheet.next();
    sheet.box(8 + tilt, up - 2 + [0, 0, 3, 8][p.beat], 1, p.beat === 1 ? 1 : 2, [190, 226, 244]);
  }

  if (p.pose === 'thrown') arm('near', [-6, -3], [-9, -11], true);
  else if (p.talking) arm('near', [2, 6], [9, 3 - p.lift], true);
  else if (sand) arm('near', [4, 4], [10, 2]);
  else arm('near', [-1 - swing * 3.4, 6], [-swing * 7.5, 11.5 - Math.abs(swing) * 1.6]);
  return sheet.finish();
}

const kept = new Map<string, Picture>();

/** Paco as he is at this moment, made once for each pose there is. */
export function paco(p: { face: 1 | -1; stride: number; walking: boolean; talking: boolean; casks: number; boot: boolean; shod?: boolean; clock: number }, pose: PacoLook['pose'], wet = false, sky: Sky | null = null): Picture {
  const phase = p.walking && pose === 'stand' ? phaseAt(p.stride) : null;
  const look: PacoLook = {
    face: p.face, phase, pose, wet, sky, beat: sky === 'rain' ? Math.floor(p.clock * 5) % 9 % 4 : sky === 'wind' ? Math.floor(p.clock * 7) % 2 : 0, casks: p.casks, boot: p.boot, shod: !!p.shod, talking: p.talking,
    mouth: pose === 'thrown' ? 2 : mouthAt(p),
    lift: p.talking ? Math.round(Math.sin(p.clock * 5) * 1.5) : 0,
    blink: pose === 'sand' ? !p.talking : pose === 'stand' && Math.sin(p.clock * 1.6) > 0.985,
    breath: phase === null && Math.sin(p.clock * 1.9) > 0.2 ? 1 : 0
  };
  const key = Object.values(look).join();
  let picture = kept.get(key);
  if (!picture) kept.set(key, (picture = buildPaco(look)));
  return picture;
}

/** Only the colours, for the test that looks for letters with none. */
export const PACO_ROWS = [...[HEAD, OPEN[1], OPEN[2], TRUNK].map(rowsOf), WET, ...BLOWN.behind, ...BLOWN.before];
export const PACO_PAINT = PAINT;
