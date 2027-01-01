/** What the sea and the air are doing: everything out of doors that never stops moving, a frame of it at a time. */
import { hash01 } from '../engine';
import { oval, poly, slab, stroke, type Ctx } from './pixels';
import { H, W } from './places';
import { rowsOf } from './puppet';
import type { Weather } from './story';
import { picture } from './tones';

/** How much the sea makes of itself. */
export const rough = (weather: Weather): number => (weather === 'wind' ? 2.4 : weather === 'rain' ? 1.5 : 1);

/** A crest, and the hollow under it. */
const WAVE: Record<Weather, readonly [string, string]> = { sun: ['#d3f5ea', '#1f6f9c'], rain: ['#a3b6ba', '#31485a'], wind: ['#ffffff', '#2c6080'], fog: ['#d5dfdd', '#93a8ad'] };
/** The last of the water, its thinnest edge, the foam, and the foam's shadow on the sand. */
const SHORE: Record<Weather, readonly [string, string, string, string]> = {
  sun: ['rgba(120,214,204,0.62)', 'rgba(214,246,236,0.6)', '#fffdf2', '#8d6b5a'],
  rain: ['rgba(104,134,140,0.66)', 'rgba(158,180,184,0.6)', '#d3dcdc', '#4d4a55'],
  wind: ['rgba(116,178,182,0.62)', 'rgba(206,228,226,0.6)', '#fffdf2', '#7a6562'],
  fog: ['rgba(182,200,198,0.62)', 'rgba(212,222,218,0.6)', '#eef2ec', '#a39a92']
};
const RAIN = ['rgba(160,186,204,0.4)', 'rgba(190,212,224,0.5)', 'rgba(226,240,246,0.68)'];

const BIRD = [
  rowsOf(`
    w.......w
    .ww...ww.
    ..swwws..
    ....s....`),
  rowsOf(`
    .........
    .wwwwwww.
    wsssssssw
    .........`),
  rowsOf(`
    ....w....
    ..wwwww..
    .ws...sw.
    ws.....sw`)
];
const AFLOAT = { w: '#fffaf0', c: '#f0dfc8', s: '#c9b4b4', d: '#5b3a3a', D: '#3b2632', r: '#e8604f', R: '#a83c4a', y: '#ffe08a', g: '#8d92a2', G: '#646a7d', k: '#231f2e' };
const SAIL = rowsOf(`
  .......R......
  .......wR.....
  ......cww.....
  ......cwww....
  .....sc.www...
  .....sc.wwww..
  ....scc.wwwc..
  ....scc.wwwwc.
  ...sccc.wwwwc.
  ...sccc.wwwwcs
  ..scccc.wwwccs
  .......d......
  .rrrrrrrrrrRR.
  .dddddddddDD..
  ..DDDDDDDDD...`);
const BUOY = rowsOf(`
  ...yy...
  ...yy...
  ..rrRR..
  ..rrRR..
  ..wwss..
  .wwwsss.
  .rrrRRR.
  rrrrRRRR
  .rrRRRR.`);
/** Who has been told about the singing. */
const SEAL = rowsOf(`
  ...gggG....
  ..ggggGGG..
  .gggggGGGG.
  .gkkggGkkG.
  .gkwggGkwG.
  gggggkkGGGG
  wwgggkGGwwG
  .gggGkkGGG.
  .ggggGGGGG.
  .ggggGGGGG.`);

/** Small crests that rise, run a little way and lie down again. */
export function crests(ctx: Ctx, weather: Weather, t: number, from: number, to: number, top: number, bottom: number): void {
  const [lit, hollow] = WAVE[weather];
  const r = rough(weather);
  for (let i = 0; i < (to - from) / 20; i++) {
    const turn = t * (0.2 + hash01(i, 55) * 0.14) * Math.sqrt(r) + hash01(i, 57);
    const [go, age] = [Math.floor(turn) * 7, turn % 1];
    const near = hash01(i + go, 53);
    const w = (5 + near * 15) * Math.sin(age * Math.PI) * (0.8 + r * 0.2);
    if (w < 3) continue;
    const y = top + near * (bottom - top);
    const x = from + 10 + hash01(i + go, 51) * (to - from - 40) + age * 12 * r;
    slab(ctx, lit, x, y, w, 2);
    slab(ctx, hollow, x + w * 0.2, y + 2, w * 0.9, 2);
    if (near > 0.3) slab(ctx, lit, x + w * 0.25, y - 2, w * 0.4, 2);
  }
}

/** The edge of the sea, which comes up the sand and thinks better of it. */
export function shore(ctx: Ctx, weather: Weather, t: number, camera: number): void {
  const [from, to] = [Math.max(196, Math.floor(camera / 8) * 8 - 8), Math.min(862, camera + W + 12)];
  if (to < from) return;
  const wash = Math.sin(t * 0.8) * 4 * rough(weather);
  const edge = (x: number, lag = 0) => 226 + wash + Math.sin(x * 0.03 + t * 0.6 + lag) * 2.6 + Math.max(0, x - 460) * 0.036;
  const [water, thin, foam, shade] = SHORE[weather];
  const body: number[] = [];
  const back: number[] = [];
  for (let x = from; x <= to; x += 8) {
    // There is little of it at the foot of the headland, and little at the foot of the hill.
    const much = Math.min(1, (x - 190) / 56, (870 - x) / 40);
    const thick = (2 + hash01(x / 8, 87) * 5) * much;
    const y = edge(x) * much + (224 + Math.max(0, x - 460) * 0.036) * (1 - much) + (hash01(x / 8, 89) - 0.5) * 2 * much;
    body.push(x, y);
    back.unshift(x, y - thick);
  }
  const end = body[body.length - 2];
  const roof = (x: number) => 214 + Math.max(0, x - 460) * 0.03;
  poly(ctx, water, ...body, end, roof(end), Math.max(from, 262), roof(from), from, from < 262 ? 224 : roof(from));
  poly(ctx, thin, ...body, ...back.map((v, i) => (i % 2 ? v - 5 : v)));
  stroke(ctx, shade, 1, ...body.map((v, i) => (i % 2 ? v + 2 : v)));
  poly(ctx, foam, ...body, ...back);
  // Lace: what the last one left behind.
  for (let i = Math.max(9, Math.floor(from / 26)); i < to / 26; i++) {
    if (hash01(i, 85) > 0.3) slab(ctx, foam, i * 26 + hash01(i, 81) * 14, edge(i * 26, 0.8) - 11 - hash01(i, 83) * 5, 6 + hash01(i, 86) * 16, 2);
  }
}

/** The sun, breaking on the water under it. */
export function glitter(ctx: Ctx, weather: Weather, t: number, sun: number, horizon: number): void {
  if (weather !== 'sun' && weather !== 'wind') return;
  for (let i = 0; i < 14; i++) {
    const step = Math.floor(t * 3 + i * 0.37) * 3;
    const y = horizon + 4 + hash01(i + step, 95) * 50;
    const x = sun + (hash01(i + step, 97) - 0.5) * (16 + (y - horizon) * 1.7);
    slab(ctx, '#ffffff', x - 2, y, 6, 2);
    if (i % 3 === 0) slab(ctx, '#ffffff', x, y - 2, 2, 6);
  }
}

/** Three beats of a wing, and a glide between them. */
export function bird(ctx: Ctx, weather: Weather, x: number, y: number, t: number): void {
  const beat = Math.floor(t * 7) % 9;
  picture(ctx, BIRD[beat < 6 ? [0, 1, 2, 2, 1, 0][beat] : 1], weather === 'rain' ? { w: '#dfe6e8', s: '#8b9aa6' } : { w: '#ffffff', s: '#93a8bd' }, x - 9, y - 4);
}

/** A sail, a buoy, and a seal. */
export function afloat(ctx: Ctx, weather: Weather, t: number, out: number): void {
  const r = rough(weather);
  const [lit, hollow] = WAVE[weather];
  picture(ctx, SAIL, AFLOAT, out - 14, 146 + Math.round(Math.sin(t * 1.2) * 0.7 * r) * 2);
  slab(ctx, hollow, out - 12, 178, 24, 2);
  slab(ctx, lit, out - 6, 180, 12, 2);
  const tip = Math.sin(t * 1.3) * 1.3;
  picture(ctx, BUOY, AFLOAT, 512, 182 + Math.round(Math.sin(t * 1.7) * 0.8 * r) * 2, row => Math.round(((8 - row) / 8) * tip));
  slab(ctx, hollow, 508, 200, 24, 2);
  slab(ctx, lit, 512, 202, 12, 2);
  const up = Math.round(Math.min(1, Math.max(0, Math.sin(t * 0.35) * 3 - 0.6)) * SEAL.length);
  if (!up) return;
  picture(ctx, SEAL.slice(0, up), AFLOAT, 648, 212 - up * 2);
  slab(ctx, hollow, 648, 214, 22, 2);
  for (const x of [642, 664]) slab(ctx, lit, x, 212, 12, 2);
}

const wrapped = (x: number, w: number): number => ((x % w) + w) % w;

export function rainfall(ctx: Ctx, t: number, camera: number, lands = true): void {
  for (let i = 0; i < 150; i++) {
    const deep = hash01(i, 69);
    const y = (hash01(i, 61) * H + t * (360 + deep * 300)) % H;
    const x = wrapped(hash01(i, 67) * (W + 80) - y * 0.16 - camera * (0.4 + deep * 0.8), W);
    stroke(ctx, RAIN[Math.floor(deep * 3)], 1, x, y, x - 1.6 - deep * 1.4, y + 5 + deep * 12);
  }
  if (!lands) return;
  // Where it lands: a splash that opens and is gone.
  for (let i = 0; i < 22; i++) {
    const turn = t * 2.6 + hash01(i, 83);
    const go = Math.floor(turn) * 5;
    const y = 300 + hash01(i + go, 87) * 54;
    const x = wrapped(hash01(i + go, 85) * W - camera, W);
    const k = Math.floor((turn % 1) * 3);
    if (k === 0) slab(ctx, RAIN[2], x, y - 2, 2, 4);
    else if (k === 1) for (const dx of [-4, 4]) slab(ctx, RAIN[2], x + dx, y - 2, 2, 2);
    else slab(ctx, RAIN[1], x - 5, y, 12, 2);
  }
}

const LEAVES = [
  rowsOf(`
    .ll.
    lldd
    .dd.`),
  rowsOf(`
    .l
    ld
    ld
    d.`),
  rowsOf(`
    ll..
    .ldd
    ..d.`)
];
const RECEIPT = [rowsOf(`
  pppp
  pttp
  pppq`), rowsOf(`
  .pp
  ptp
  pp.`), rowsOf(`
  pppq
  qttp`)];

/** The end of a gust: thick where it comes from, thin where it goes, and left open. */
const CURL = rowsOf(`
  .........bbbbb....
  .......bb.....bb..
  ......b.........b.
  ......b.........aa
  .......b........aa
  ........bb......aa
  ...............aa.
  .............aaa..
  .........aaaaa....
  aaaaaaaaaaaa......
  aaaaaaaa..........`);
const BREATH = { a: 'rgba(255,255,255,0.62)', b: 'rgba(255,255,255,0.42)' };

/** Gusts, leaves, and somebody's receipt. */
export function gusts(ctx: Ctx, t: number): void {
  for (let i = 0; i < 9; i++) {
    const x = ((hash01(i, 71) * 900 + t * (330 + i * 22)) % 900) - 130;
    const y = 40 + hash01(i, 73) * 250;
    stroke(ctx, 'rgba(255,255,255,0.55)', 1, x - 10, y + 2, x + 24, y, x + 78, y);
    stroke(ctx, 'rgba(255,255,255,0.3)', 1, x - 34, y + 6, x + 40, y + 5);
    // Some go round in a curl and forget where they were going.
    if (i % 3 === 0) picture(ctx, CURL, BREATH, x + 70, y - 22);
    const turn = Math.floor(t * 7 + i) % 3;
    const paint: Record<string, string> = i === 4 ? { p: '#fff6de', q: '#cbbba6', t: '#8a7a86' } : i % 2 ? { l: '#e8a94e', d: '#a8612f' } : { l: '#b5d673', d: '#4f8a4a' };
    picture(ctx, (i === 4 ? RECEIPT : LEAVES)[turn], paint, ((hash01(i, 75) * 900 + t * (190 + i * 20)) % 900) - 130, 120 + hash01(i, 77) * 190 + Math.sin(t * 5 + i) * 14);
  }
}

/** The lighthouse's light, going round: long when it looks along the coast, nothing when it looks out to sea. */
export function beam(ctx: Ctx, t: number, x: number, y: number): void {
  const reach = Math.cos(t * 0.8) * 270;
  const wide = Math.abs(reach) / 270;
  // One cone inside another, each a little longer and thinner than the last, so that the light gives out and does not stop.
  for (let i = 0; i < 9; i++) {
    const k = 0.34 + (i / 8) * 0.66;
    const [open, slope] = [(4 + 26 * k) * (1 - i * 0.075), -2 * k];
    const end: number[] = [];
    for (let a = -4; a <= 4; a++) {
      const u = (a / 4) * (Math.PI / 2);
      end.push(x + reach * k * (0.86 + 0.14 * Math.cos(u)), y + slope + Math.sin(u) * open);
    }
    poly(ctx, `rgba(255,240,184,${0.016 + wide * 0.026})`, x, y - 3, ...end, x, y + 3);
  }
  for (const r of [15, 9]) oval(ctx, 'rgba(255,236,170,0.25)', x, y, r + (1 - wide) * 5);
}
