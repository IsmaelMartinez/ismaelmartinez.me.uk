/**
 * Where a player may be from, and what flies for it. A flag is a few flat shapes on a card 60 wide and 40 high, and the car's
 * paint and the screens both draw from these, so they cannot disagree. One that would need a coat of arms, a dragon or a map to
 * be itself is left out, which beats drawing it wrong. Those without their arms here are flags flown so. DOM-free.
 */

/** A shape to fill: its corners, x and y in turn, or a disc. */
export type Mark = { ink: string; at: number[] } | { ink: string; disc: [number, number, number] };

const poly = (ink: string, ...at: number[]): Mark => ({ ink, at });
const box = (ink: string, x: number, y: number, w: number, h: number): Mark => poly(ink, x, y, x + w, y, x + w, y + h, x, y + h);
const disc = (ink: string, x: number, y: number, r: number): Mark => ({ ink, disc: [x, y, r] });
/** Bands, each laid over the last one's tail so that no hair of the card shows between them. `down`: side by side. */
const bands = (down: boolean, inks: string[], shares: number[] = inks.map(() => 1)): Mark[] => {
  const all = shares.reduce((a, b) => a + b, 0);
  let gone = 0;
  return inks.map((ink, k) => {
    const from = (gone / all) * (down ? 60 : 40);
    gone += shares[k];
    return down ? box(ink, from, 0, 60 - from, 40) : box(ink, 0, from, 60, 40 - from);
  });
};
const flat = (...inks: string[]): Mark[] => bands(false, inks);
const upright = (...inks: string[]): Mark[] => bands(true, inks);
/** An upright cross with its post at `x`. */
const cross = (ink: string, wide: number, x = 30, y = 20): Mark[] => [box(ink, x - wide / 2, 0, wide, 40), box(ink, 0, y - wide / 2, 60, wide)];
/** A bar from one place to another. */
const bar = (ink: string, x0: number, y0: number, x1: number, y1: number, wide: number): Mark => {
  const l = Math.hypot(x1 - x0, y1 - y0);
  const [dx, dy] = [((y0 - y1) / l) * (wide / 2), ((x1 - x0) / l) * (wide / 2)];
  return poly(ink, x0 + dx, y0 + dy, x1 + dx, y1 + dy, x1 - dx, y1 - dy, x0 - dx, y0 - dy);
};
const saltire = (ink: string, wide: number): Mark[] => [bar(ink, -6, -4, 66, 44, wide), bar(ink, -6, 44, 66, -4, wide)];
/** A star of `points`, its first one `turn` radians round from straight up. */
const star = (ink: string, x: number, y: number, r: number, points = 5, inner = 0.382, turn = 0): Mark =>
  poly(ink, ...Array.from({ length: points * 2 }, (_, k) => {
    const a = turn + (k * Math.PI) / points;
    const far = k % 2 ? r * inner : r;
    return [x + Math.sin(a) * far, y - Math.cos(a) * far];
  }).flat());

/** The Union's, `w` by `h` from the top corner: the red saltire keeps to one side of the white, and which side changes at the middle. */
const union = (w: number, h: number): Mark[] => {
  const o = 4 / Math.sqrt(5) / 2;
  // On a card 60 by 30, as it is drawn up: a corner, and which way the red lies off that diagonal.
  const reds = ([[0, 0, -o, 2 * o], [60, 30, o, -2 * o], [60, 0, -o, -2 * o], [0, 30, o, 2 * o]] as const).map(([x, y, dx, dy]) => poly('#c8102e', x, y, 30, 15, 30 + dx, 15 + dy, x + dx, y + dy));
  const all = [box('#012169', 0, 0, 60, 30), bar('#ffffff', 0, 0, 60, 30, 6), bar('#ffffff', 0, 30, 60, 0, 6), ...reds,
    box('#ffffff', 25, 0, 10, 30), box('#ffffff', 0, 10, 60, 10), box('#c8102e', 27, 0, 6, 30), box('#c8102e', 0, 12, 60, 6)];
  // The strokes run over the corners, and have to be cut there when the whole of it is only a corner of another flag.
  return all.map(m => ('at' in m ? { ink: m.ink, at: m.at.map((v, k) => (Math.min(k % 2 ? 30 : 60, Math.max(0, v)) * (k % 2 ? h / 30 : w / 60))) } : m));
};
const southern = (ink: string, rim: string | null): Mark[] => ([[45, 33, 4], [37.5, 18.5, 3.6], [45, 7, 3.6], [52.5, 15.5, 3.2]] as const)
  .flatMap(([x, y, r]) => (rim ? [star(rim, x, y, r + 1), star(ink, x, y, r)] : [star(ink, x, y, r, 7, 0.46)]));
const sun = (x: number, y: number, r: number): Mark[] => [star('#f6b40e', x, y, r, 16, 0.55), disc('#f6b40e', x, y, r * 0.55)];
const maple = (): Mark => {
  // The leaf's own corners, from the stalk up its right side to the tip; the left is its mirror.
  const half = [4890, 4430, 4845, 3567, 4956, 3469, 5815, 3620, 5699, 3300, 5719, 3227, 6660, 2465, 6448, 2366, 6414, 2287, 6600, 1715, 6058, 1830, 5985, 1792, 5880, 1545, 5457, 1999, 5346, 1942, 5550, 890, 5223, 1079, 5132, 1052, 4800, 400];
  const right = Array.from({ length: half.length / 2 }, (_, k) => [30 + (half[k * 2] - 4800) / 120, half[k * 2 + 1] / 120]);
  return poly('#d52b1e', ...[...right, ...right.slice(0, -1).reverse().map(([x, y]) => [60 - x, y])].flat());
};
const korea = (): Mark[] => {
  // The bowl lies along the card's own diagonal, red over blue, each biting into the other.
  const a = Math.atan2(2, 3);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const half = Array.from({ length: 17 }, (_, k) => a + Math.PI + (k * Math.PI) / 16).flatMap(q => [30 + 10 * Math.cos(q), 20 + 10 * Math.sin(q)]);
  /** Three lines at one corner, each whole or broken, the one nearest the bowl first. */
  const lines = (sx: number, sy: number, broken: boolean[]): Mark[] => {
    const [ux, uy] = [sx * c, sy * s];
    return broken.flatMap((split, k) => {
      const far = 15.8 + k * 2.5;
      const at = (from: number, to: number): Mark => bar('#111111', 30 + ux * far - uy * from, 20 + uy * far + ux * from, 30 + ux * far - uy * to, 20 + uy * far + ux * to, 1.7);
      return split ? [at(-5, -0.5), at(0.5, 5)] : [at(-5, 5)];
    });
  };
  return [box('#ffffff', 0, 0, 60, 40), disc('#0047a0', 30, 20, 10), poly('#cd2e3a', ...half), disc('#cd2e3a', 30 - 5 * c, 20 - 5 * s, 5), disc('#0047a0', 30 + 5 * c, 20 + 5 * s, 5),
    ...lines(-1, -1, [false, false, false]), ...lines(1, -1, [true, false, true]), ...lines(-1, 1, [false, true, false]), ...lines(1, 1, [true, true, true])];
};
/** The cloth of the whole of South Africa's fork, this far to either side of its middle, on a card 900 by 600. */
const fork = (ink: string, w: number): Mark => {
  const [rise, join] = [1.202 * w, 450 + 0.303 * w];
  return poly(ink, ...[0, -rise, join, 300 - w, 900, 300 - w, 900, 300 + w, join, 300 + w, 0, 600 + rise, 0, 600 - rise, (300 - rise) * 1.5, 300, 0, rise].map(v => v / 15));
};
/** `at`: the corners of a five-pointed star, joined two along, as it is drawn without lifting the pen. */
const pentacle = (ink: string, x: number, y: number, r: number, wide: number): Mark[] => {
  const tip = (k: number): [number, number] => [x + r * Math.sin((k * 4 * Math.PI) / 5), y - r * Math.cos((k * 4 * Math.PI) / 5)];
  return [0, 1, 2, 3, 4].map(k => bar(ink, ...tip(k), ...tip(k + 1), wide));
};

const GERMAN = ['#15161a', '#cf2030', '#f0c21e'];
const RED = '#c8102e';

/** Each country's flag and, where the world has a code for it, the one a browser names it by. */
const NATIONS: Record<string, { region?: string; flag: () => Mark[] }> = {
  ARG: { region: 'AR', flag: () => [...flat('#74acdf', '#ffffff', '#74acdf'), ...sun(30, 20, 6)] },
  AUS: { region: 'AU', flag: () => [box('#012169', 0, 0, 60, 40), ...union(30, 20), star('#ffffff', 15, 30, 6, 7, 0.46), ...southern('#ffffff', null), star('#ffffff', 48.5, 22, 1.8)] },
  AUT: { region: 'AT', flag: () => flat('#cf2030', '#f2f0ea', '#cf2030') },
  BEL: { region: 'BE', flag: () => upright('#15161a', '#f0c21e', '#d5222e') },
  BRA: { region: 'BR', flag: () => [box('#009c3b', 0, 0, 60, 40), poly('#ffdf00', 5, 20, 30, 4.8, 55, 20, 30, 35.2), disc('#002776', 30, 20, 10), poly('#ffffff', 20.2, 16.8, 26, 16, 32, 17, 37, 19.6, 39.8, 22.6, 39.2, 24.2, 35.5, 21.4, 30.5, 19.2, 25, 18.4, 20, 19)] },
  BUL: { region: 'BG', flag: () => flat('#ffffff', '#00966e', '#d62612') },
  CAN: { region: 'CA', flag: () => [...bands(true, ['#d52b1e', '#ffffff', '#d52b1e'], [1, 2, 1]), maple()] },
  CAT: { flag: () => flat(...Array.from({ length: 9 }, (_, k) => (k % 2 ? '#d0202a' : '#f2c21a'))) },
  CHI: { region: 'CL', flag: () => [...flat('#ffffff', '#d52b1e'), box('#0039a6', 0, 0, 20, 20), star('#ffffff', 10, 10, 6)] },
  CHN: { region: 'CN', flag: () => [box('#de2910', 0, 0, 60, 40), star('#ffde00', 10, 10, 6), ...([[20, 4], [24, 8], [24, 14], [20, 18]] as const).map(([x, y]) => star('#ffde00', x, y, 2, 5, 0.382, Math.atan2(10 - x, y - 10)))] },
  COL: { region: 'CO', flag: () => bands(false, ['#fcd116', '#003893', '#ce1126'], [2, 1, 1]) },
  CUB: { region: 'CU', flag: () => [...flat('#002a8f', '#ffffff', '#002a8f', '#ffffff', '#002a8f'), poly('#cb1515', 0, 0, 34.6, 20, 0, 40), star('#ffffff', 11.5, 20, 6)] },
  CZE: { region: 'CZ', flag: () => [...flat('#ffffff', '#d7141a'), poly('#11457e', 0, 0, 30, 20, 0, 40)] },
  DEN: { region: 'DK', flag: () => [box(RED, 0, 0, 60, 40), ...cross('#ffffff', 6, 21)] },
  ENG: { flag: () => [box('#ffffff', 0, 0, 60, 40), ...cross(RED, 8)] },
  ESP: { region: 'ES', flag: () => bands(false, ['#c8202c', '#f0c21e', '#c8202c'], [1, 2, 1]) },
  EST: { region: 'EE', flag: () => flat('#0072ce', '#15161a', '#ffffff') },
  FIN: { region: 'FI', flag: () => [box('#ffffff', 0, 0, 60, 40), ...cross('#002f6c', 10, 21)] },
  FRA: { region: 'FR', flag: () => upright('#23409a', '#f2f0ea', '#d5222e') },
  GBR: { region: 'GB', flag: () => union(60, 40) },
  GER: { region: 'DE', flag: () => flat(...GERMAN) },
  GRE: { region: 'GR', flag: () => [...flat(...Array.from({ length: 9 }, (_, k) => (k % 2 ? '#ffffff' : '#0d5eaf'))), box('#0d5eaf', 0, 0, 200 / 9, 200 / 9), box('#ffffff', 80 / 9, 0, 40 / 9, 200 / 9), box('#ffffff', 0, 80 / 9, 200 / 9, 40 / 9)] },
  HUN: { region: 'HU', flag: () => flat('#cd2a3e', '#ffffff', '#436f4d') },
  IND: { region: 'IN', flag: () => [...flat('#ff9933', '#ffffff', '#138808'), disc('#000080', 30, 20, 6), disc('#ffffff', 30, 20, 5), ...Array.from({ length: 12 }, (_, k) => bar('#000080', 30 - 5.4 * Math.cos((k * Math.PI) / 12), 20 - 5.4 * Math.sin((k * Math.PI) / 12), 30 + 5.4 * Math.cos((k * Math.PI) / 12), 20 + 5.4 * Math.sin((k * Math.PI) / 12), 0.5)), disc('#000080', 30, 20, 1.2)] },
  IRL: { region: 'IE', flag: () => upright('#169b62', '#ffffff', '#ff883e') },
  ISL: { region: 'IS', flag: () => [box('#02529c', 0, 0, 60, 40), ...cross('#ffffff', 9, 21), ...cross('#dc1e35', 4.5, 21)] },
  ITA: { region: 'IT', flag: () => upright('#1c8a4b', '#f2f0ea', '#cf2030') },
  JAM: { region: 'JM', flag: () => [box('#007a3d', 0, 0, 60, 40), poly('#15161a', 0, 0, 30, 20, 0, 40), poly('#15161a', 60, 0, 30, 20, 60, 40), ...saltire('#fed100', 6.5)] },
  JPN: { region: 'JP', flag: () => [box('#ffffff', 0, 0, 60, 40), disc('#bc002d', 30, 20, 12)] },
  KOR: { region: 'KR', flag: korea },
  LAT: { region: 'LV', flag: () => bands(false, ['#9e3039', '#ffffff', '#9e3039'], [2, 1, 2]) },
  LTU: { region: 'LT', flag: () => flat('#fdb913', '#006a44', '#c1272d') },
  LUX: { region: 'LU', flag: () => flat('#ed2939', '#ffffff', '#00a1de') },
  MAR: { region: 'MA', flag: () => [box('#c1272d', 0, 0, 60, 40), ...pentacle('#006233', 30, 20.8, 11, 1.6)] },
  MON: { region: 'MC', flag: () => flat('#ce1126', '#ffffff') },
  NED: { region: 'NL', flag: () => flat('#ae1c28', '#ffffff', '#21468b') },
  NGR: { region: 'NG', flag: () => upright('#008751', '#ffffff', '#008751') },
  NOR: { region: 'NO', flag: () => [box('#ba0c2f', 0, 0, 60, 40), ...cross('#ffffff', 10, 22), ...cross('#00205b', 5, 22)] },
  NZL: { region: 'NZ', flag: () => [box('#012169', 0, 0, 60, 40), ...union(30, 20), ...southern(RED, '#ffffff')] },
  PER: { region: 'PE', flag: () => upright('#d91023', '#ffffff', '#d91023') },
  POL: { region: 'PL', flag: () => flat('#ffffff', '#dc143c') },
  // The sphere is a gold ring and the shields one shield, which is all there is to see of them at this size.
  POR: { region: 'PT', flag: () => [...bands(true, ['#046a38', '#da291c'], [2, 3]), disc('#ffe900', 24, 20, 9), poly('#da291c', 19, 13.5, 29, 13.5, 29, 23, 24, 27.5, 19, 23), poly('#ffffff', 21.5, 16, 26.5, 16, 26.5, 22.5, 24, 24.5, 21.5, 22.5)] },
  ROU: { region: 'RO', flag: () => upright('#002b7f', '#fcd116', '#ce1126') },
  RSA: { region: 'ZA', flag: () => [...flat('#de3831', '#002395'), fork('#ffffff', 100), fork('#007a4d', 60), poly('#ffb612', 0, 4.8, 22.8, 20, 0, 35.2), poly('#15161a', 0, 8, 18, 20, 0, 32)] },
  RUS: { region: 'RU', flag: () => flat('#ffffff', '#0039a6', '#d52b1e') },
  SCO: { flag: () => [box('#005eb8', 0, 0, 60, 40), ...saltire('#ffffff', 8)] },
  SEN: { region: 'SN', flag: () => [...upright('#00853f', '#fdef42', '#e31b23'), star('#00853f', 30, 20.5, 7)] },
  SUI: { region: 'CH', flag: () => [box('#d52b1e', 0, 0, 60, 40), box('#ffffff', 26.25, 8, 7.5, 24), box('#ffffff', 18, 16.25, 24, 7.5)] },
  SWE: { region: 'SE', flag: () => [box('#006aa7', 0, 0, 60, 40), ...cross('#fecc00', 8, 21)] },
  THA: { region: 'TH', flag: () => bands(false, ['#a51931', '#f4f5f8', '#2d2a4a', '#f4f5f8', '#a51931'], [1, 1, 2, 1, 1]) },
  TUR: { region: 'TR', flag: () => [box('#e30a17', 0, 0, 60, 40), disc('#ffffff', 20, 20, 10), disc('#e30a17', 22.5, 20, 8), star('#ffffff', 34, 20, 5, 5, 0.382, -Math.PI / 2)] },
  UKR: { region: 'UA', flag: () => flat('#0057b7', '#ffd700') },
  URU: { region: 'UY', flag: () => [...flat(...Array.from({ length: 9 }, (_, k) => (k % 2 ? '#0038a8' : '#ffffff'))), box('#ffffff', 0, 0, 200 / 9, 200 / 9), ...sun(11.1, 11.1, 8.5)] },
  USA: { region: 'US', flag: () => [...flat(...Array.from({ length: 13 }, (_, k) => (k % 2 ? '#ffffff' : '#b22234'))), box('#3c3b6e', 0, 0, 24, 280 / 13),
    ...Array.from({ length: 9 }, (_, row) => Array.from({ length: row % 2 ? 5 : 6 }, (_, k) => star('#ffffff', 2 + 4 * k + (row % 2 ? 2 : 0), (row + 1) * (28 / 13), 1.25))).flat()] },
  VEN: { region: 'VE', flag: () => [...flat('#ffcc00', '#00247d', '#cf142b'), ...Array.from({ length: 8 }, (_, k) => star('#ffffff', 30 - 10 * Math.cos((k * Math.PI) / 7), 25.5 - 8 * Math.sin((k * Math.PI) / 7), 1.6))] }
};

export const NATION_IDS: readonly string[] = Object.keys(NATIONS);
export const flagOf = (id: string): Mark[] => NATIONS[id]?.flag() ?? [];
/** Its ISO code, for the browser to name it by: none for a nation the list of states does not know, which `strings.ts` names. */
export const regionOf = (id: string): string | undefined => NATIONS[id]?.region;

/** A flag on a canvas, in the box that begins at `x`, `y`. */
export function paintFlag(c: CanvasRenderingContext2D, id: string, x: number, y: number, w: number, h: number): void {
  c.save();
  c.translate(x, y);
  c.scale(w / 60, h / 40);
  c.beginPath();
  c.rect(0, 0, 60, 40);
  c.clip();
  for (const m of flagOf(id)) {
    c.fillStyle = m.ink;
    c.beginPath();
    if ('disc' in m) c.arc(...m.disc, 0, Math.PI * 2);
    else for (let k = 0; k < m.at.length; k += 2) (k ? c.lineTo : c.moveTo).call(c, m.at[k], m.at[k + 1]);
    c.fill();
  }
  c.restore();
}

/** Whether a driver of that nation is at home at a race in that country. Catalans are in Spain, the English and the Scots in Britain, and San Marino's race was held in Italy. */
export const isHome = (nation: string, country: string): boolean =>
  nation === country || (country === 'ESP' && nation === 'CAT') || (country === 'GBR' && (nation === 'ENG' || nation === 'SCO')) || (country === 'SMR' && nation === 'ITA');
