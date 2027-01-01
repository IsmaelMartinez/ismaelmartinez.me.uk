/**
 * What is held up over the stands and thrown into the air there: flags, banners and paper, one shape for the whole circuit that
 * the card moves about by the same mood as the people (`mood.ts`). A club's flags stand where the shader seats the club (`clubAt`).
 */
import * as THREE from 'three';
import { DRIVERS, TEAM_IDS, TEAMS, type TeamId } from '../teams';
import type { Soup, V3 } from './build';
import { BLOCK, clubAt, NEAR } from './crowd';
import { moodOf, type MoodUniforms } from './mood';
import { AISLE, GAP, PITCH } from './seats';
import { painted } from './slim';
import { squash } from './squash';

/** Pictures on the flags' sheet: rows of eight flags, and under them two columns of words. */
const FLAGS = { w: 1024, h: 512, across: 8, wide: 128, tall: 96, rows: 3, words: 8, wordWide: 512, wordTall: 56 } as const;
type Paint = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const bars = (...of: string[]): Paint => (c, w, h) => of.forEach((s, k) => ((c.fillStyle = s), c.fillRect((k * w) / of.length, 0, w / of.length + 1, h)));
const bands = (...of: string[]): Paint => (c, w, h) => of.forEach((s, k) => ((c.fillStyle = s), c.fillRect(0, (k * h) / of.length, w, h / of.length + 1)));
const cross = (ground: string, line: string, x: number, wide: number): Paint => (c, w, h) => {
  c.fillStyle = ground;
  c.fillRect(0, 0, w, h);
  c.fillStyle = line;
  c.fillRect(w * x - (h * wide) / 2, 0, h * wide, h);
  c.fillRect(0, h * (0.5 - wide / 2), w, h * wide);
};
const disc = (ground: string, dot: string, r: number): Paint => (c, w, h) => {
  c.fillStyle = ground;
  c.fillRect(0, 0, w, h);
  c.fillStyle = dot;
  c.beginPath();
  c.arc(w / 2, h / 2, h * r, 0, 7);
  c.fill();
};
const over = (...of: Paint[]): Paint => (c, w, h) => of.forEach(p => p(c, w, h));
/** Countries' own, by the code the circuits and the drivers have. */
const NATIONS: Record<string, Paint> = {
  ESP: bands('#c0161c', '#f2b90f', '#f2b90f', '#c0161c'), CAT: bands(...Array.from({ length: 9 }, (_, k) => (k % 2 ? '#cf1a20' : '#f6c80f'))), ITA: bars('#0a8a45', '#f1efe9', '#c81f2a'), FRA: bars('#1f3f94', '#f1efe9', '#d8232c'), GER: bands('#15161a', '#cf1720', '#f2c312'),
  BRA: over(disc('#0f8f45', '#0f8f45', 0.1), (c, w, h) => ((c.fillStyle = '#f5d012'), c.beginPath(), c.moveTo(w * 0.08, h / 2), c.lineTo(w / 2, h * 0.1), c.lineTo(w * 0.92, h / 2), c.lineTo(w / 2, h * 0.9), c.fill(), (c.fillStyle = '#17307a'), c.beginPath(), c.arc(w / 2, h / 2, h * 0.2, 0, 7), c.fill())),
  BEL: bars('#15161a', '#f2c312', '#d8232c'), JPN: disc('#f1efe9', '#c8142c', 0.3), GBR: cross('#f1efe9', '#c8142c', 0.5, 0.2), AUT: bands('#cf1720', '#f1efe9', '#cf1720'), HUN: bands('#c8202c', '#f1efe9', '#2c7a48'), POR: over(bars('#0c6b3a', '#0c6b3a', '#d8232c', '#d8232c', '#d8232c'), (c, w, h) => ((c.fillStyle = '#f2c312'), c.beginPath(), c.arc(w * 0.4, h / 2, h * 0.2, 0, 7), c.fill())),
  MON: bands('#cf1a26', '#f1efe9'), CAN: over(bars('#d0202a', '#f1efe9', '#f1efe9', '#d0202a'), (c, w, h) => ((c.fillStyle = '#d0202a'), c.beginPath(), [[0, -0.32], [0.09, -0.16], [0.24, -0.2], [0.2, 0.06], [0.05, 0.14], [0.04, 0.32], [-0.04, 0.32], [-0.05, 0.14], [-0.2, 0.06], [-0.24, -0.2], [-0.09, -0.16]].forEach(([x, y]) => c.lineTo(w / 2 + x * h, h / 2 + y * h)), c.fill())),
  MEX: bars('#0b6b45', '#f1efe9', '#cb1f2c'), AUS: bands('#0c6a3c', '#f4c81a'), RSA: bands('#e0762a', '#f1efe9', '#24408e'), SWE: cross('#1f5fae', '#f5cb1c', 0.36, 0.2), NED: bands('#b8202e', '#f1efe9', '#24489a')
};
/** What is called out where the race is run. */
const CALLS: Record<string, string[]> = {
  ESP: ['¡VAMOS!', 'FORÇA!'], ITA: ['FORZA!', 'VAI VAI VAI'], FRA: ['ALLEZ!', 'PLEINS GAZ'], MON: ['ALLEZ!', 'FORZA!'], BRA: ['VAI!', 'ACELERA!'], POR: ['FORÇA!', 'ACELERA!'], MEX: ['¡VAMOS!', '¡A FONDO!'],
  GER: ['VOLLGAS!', 'AUF GEHT’S'], BEL: ['ALLEZ!', 'KOMAAN!'], HUN: ['HAJRÁ!', 'GYERÜNK!'], CAN: ['ALLEZ!', 'GO GO GO'], JPN: ['GO GO GO', 'ガンバレ'], default: ['GO GO GO', 'FLAT OUT']
};

/** Whose flags fly at a race: San Marino's was held in Italy, and by Italians. */
export const homeOf = (country: string): string => (country === 'SMR' ? 'ITA' : country in NATIONS ? country : 'GBR');

/** What the banners say: what is called out there, the country's own drivers, and then one for every team that has none yet, whose club he belongs to. */
export function wordsOf(country: string): { says: string; team?: TeamId }[] {
  const all: { says: string; team?: TeamId }[] = (CALLS[country] ?? CALLS.default).map(says => ({ says }));
  const own = DRIVERS.map((d, k) => ({ says: `${d.name.split(' ').pop()!.toUpperCase()} ${d.number}`, team: TEAM_IDS[k >> 1], here: d.nation === country }));
  for (const d of own.filter(q => q.here).slice(0, 2)) all.push(d);
  for (const d of own) if (all.length < FLAGS.words && !all.some(q => q.team === d.team)) all.push(d);
  return all.slice(0, FLAGS.words);
}

/** The sheet: which flags there are, the circuit's own first, then the teams', then everybody's; and what the banners say. */
export function flagSheet(where: string): THREE.Texture {
  const country = homeOf(where);
  const el = document.createElement('canvas');
  el.width = FLAGS.w;
  el.height = FLAGS.h;
  const c = el.getContext('2d')!;
  const at = (x: number, y: number, w: number, h: number, p: Paint): void => {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x, y);
    p(c, w, h);
    c.restore();
  };
  // At home in Catalonia both are flown.
  const own = [NATIONS[country], country === 'ESP' ? NATIONS.CAT : NATIONS[country]];
  const teams = TEAM_IDS.map((id, k): Paint => {
    const t = TEAMS[id];
    return [bands(t.base, t.second), bars(t.base, t.second, t.base), over(bands(t.base), (g, w, h) => ((g.fillStyle = t.second), g.beginPath(), g.moveTo(0, 0), g.lineTo(w * 0.45, h / 2), g.lineTo(0, h), g.fill())), bands(t.base, t.accent, t.base)][k % 4];
  });
  const chequered: Paint = (g, w, h) => {
    for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) {
      g.fillStyle = (x + y) % 2 ? '#15161a' : '#f1efe9';
      g.fillRect((x * w) / 7, (y * h) / 5, w / 7 + 1, h / 5 + 1);
    }
  };
  const rest = Object.keys(NATIONS).filter(k => k !== country && k !== 'CAT').map(k => NATIONS[k]);
  [...own, ...teams, chequered, ...rest].slice(0, FLAGS.across * FLAGS.rows).forEach((p, k) => at((k % FLAGS.across) * FLAGS.wide, Math.floor(k / FLAGS.across) * FLAGS.tall, FLAGS.wide, FLAGS.tall, p));
  const says = wordsOf(country);
  const cloth = [['#f1efe9', '#c21820'], ['#1b3f9a', '#f4e04a'], ['#f3c81a', '#17181c'], ['#f1efe9', '#17307a'], ['#b8161f', '#f5f2ea'], ['#f1efe9', '#17181c'], ['#0c6b3a', '#f5f2ea'], ['#17181c', '#f3c81a']];
  says.forEach(({ says: s }, k) => at((k % 2) * FLAGS.wordWide, FLAGS.rows * FLAGS.tall + Math.floor(k / 2) * FLAGS.wordTall, FLAGS.wordWide, FLAGS.wordTall, (g, w, h) => {
    g.fillStyle = cloth[k][0];
    g.fillRect(0, 0, w, h);
    g.fillStyle = cloth[k][1];
    g.font = `900 ${h * 0.8}px "Arial Black", "Helvetica Neue", Impact, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // Painted by hand, on the floor of somebody's garage.
    const wide = g.measureText(s).width;
    g.translate(w / 2, h * 0.54);
    g.scale(Math.min(2.1, (w * 0.9) / wide), 1);
    g.rotate((k % 3 - 1) * 0.012);
    g.fillText(s, 0, 0);
  }));
  const t = painted(new THREE.CanvasTexture(el));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return squash(t);
}

/** What stands up out of a crowd: `kind` 0 a flag's cloth, 1 its pole, 2 a banner, 3 a bit of paper. */
const LONG = 6;
/** Seats to a flag, to a banner and to a bit of paper that might be there, and how many of them there are at the most round a whole circuit. */
const EACH = { flag: 45, banner: 380, paper: 9 } as const;
export const MOST = { flag: 620, banner: 70, paper: 900 } as const;
type Held = keyof typeof MOST;
type Quads = [number, number, number, number][];

/** All that somebody in the stands might hold up, gathered while those are built. */
export interface Aloft {
  spots: { what: Held; first: number; p: V3; n: V3; look: V3; luck: number }[];
  /** Which banner says something of a team's driver, by the team's number. */
  banners: (number | undefined)[];
}
export const nothingYet = (country = ''): Aloft => {
  const words = wordsOf(country);
  const of = TEAM_IDS.map(id => words.findIndex(w => w.team === id));
  return { spots: [], banners: of.map(k => (k < 0 ? undefined : k)) };
};

const dice = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** What there might be over a stretch of a stand: `on(u, j)` is the step under seat `u` of row `j`, `n` the way it looks and `row` the number of its first row (`seating`), by which the shader tells a club's block. */
export function aloft(all: Aloft, on: (u: number, j: number) => V3, from: number, to: number, rows: number, n: V3, seed: number, row: number): void {
  const seats = Math.max(0, to - from) * rows;
  const past = (u: number): number => ((u % AISLE) + AISLE) % AISLE;
  const some = (what: Held, salt: number, one: (r: (e: number) => number, luck: number) => { p: V3; look: V3 } | null): void => {
    for (let k = 0; k * EACH[what] < seats; k++) {
      const r = (e: number): number => dice(seed * 1.37 + k * 3.11, salt + e);
      // A stretch too short for one has its share of one.
      if (r(0) > seats / EACH[what] - k) continue;
      const it = one(r, r(1));
      if (it) all.spots.push({ what, first: r(2), n, luck: r(1), ...it });
    }
  };
  some('flag', 1, r => {
    const u = from + 1.5 + r(3) * (to - from - 3);
    if (past(u) < GAP + 0.5) return null;
    // Two in five are the country's, as many a team's, and the others have come a long way.
    const [of, which] = [r(4), r(5)];
    const design = of < 0.42 ? Math.floor(which * 2) : of < 0.82 ? 2 + Math.floor(which * 9) : 11 + Math.floor(which * 13);
    return { p: on(u, Math.floor(r(6) * rows)), look: [design, 0.75 + 0.75 * r(7) ** 2, 0] };
  });
  some('banner', 31, r => {
    const u = Math.floor(from + 1 + r(3) * (to - from - 7)) + 0.5;
    if (to - from < 9 || past(u) < GAP || past(u) > AISLE - 6) return null;
    return { p: on(u + 2.5, Math.floor(rows * (0.2 + 0.75 * r(4)))), look: [Math.floor(r(5) * FLAGS.words), 5 * PITCH, 0] };
  });
  // A club has its own flags all over its block, and its driver's name along the front of it.
  for (let g = Math.ceil(from / AISLE); (g + 1) * AISLE <= to; g++) for (let j = 0; j < rows; j += BLOCK) {
    const team = clubAt(g * AISLE, row + j);
    if (team < 0 || rows - j < 5) continue;
    const deep = Math.min(BLOCK, rows - j);
    const luck = (e: number): number => dice(g * 5.7 + row + j, 90 + e);
    // Where there are too many to a circuit a club has either all of its flags or none.
    const first = 0.3 * luck(0);
    for (let e = 0; e < 6; e++) all.spots.push({ what: 'flag', first, n, luck: luck(e + 10), p: on(g * AISLE + GAP + 1.5 + luck(e + 20) * (AISLE - GAP - 3), j + 1 + Math.floor(luck(e + 30) * (deep - 1))), look: [2 + team, 0.85 + 0.6 * luck(e + 40), 0] });
    const says = all.banners[team];
    if (says !== undefined) all.spots.push({ what: 'banner', first, n, luck: luck(51), p: on(g * AISLE + AISLE / 2 + 1, j), look: [says, 6.5 * PITCH, 0] });
  }
  some('paper', 61, r => ({ p: on(from + r(3) * (to - from), Math.floor(r(4) * rows)), look: [Math.floor(r(5) * 6), 1, 0] }));
}

/** Where smoke is let off, by those at the front of the stands and only in a country that is known for it: far apart, never by the road, and drifting along over their heads. */
export interface Torch { p: V3; drift: [number, number]; colour: V3; luck: number }
export function torches(all: Aloft, { smoke }: { smoke?: V3[] }): Torch[] {
  const lit: Torch[] = [];
  if (smoke) for (const { what, p, n, luck } of all.spots) {
    if (what !== 'flag' || lit.length >= 24 || lit.some(q => Math.hypot(q.p[0] - p[0], q.p[2] - p[2]) < 26)) continue;
    const l = Math.hypot(n[0], n[2]) || 1;
    lit.push({ p: [p[0], p[1] + 2, p[2]], drift: [(-n[2] + 0.2 * n[0]) / l, (n[0] + 0.2 * n[2]) / l], colour: smoke[lit.length % smoke.length], luck });
  }
  return lit;
}

/** Makes the one shape of them: as many as there may be, thinned out alike everywhere, but for the paper, which is thrown where the race ends. */
export function fly(all: Aloft, soup: Soup, home: { x: number; z: number }, share = 1): void {
  const strip = Array.from({ length: LONG }, (_, e): Quads[number] => [e / LONG, (e + 1) / LONG, 0, 1]);
  for (const what of Object.keys(MOST) as Held[]) {
    const some = all.spots.filter(q => q.what === what);
    const order = (q: Aloft['spots'][number]): number => (what === 'paper' ? Math.hypot(q.p[0] - home.x, q.p[2] - home.z) * (0.5 + q.first) : q.first);
    some.sort((a, b) => order(a) - order(b));
    // Each corner is laid on the hand that holds it, and the card puts it where it belongs: the uv say where on the thing it is.
    soup.whole = 4;
    const put = (q: Aloft['spots'][number], kind: number, quads: Quads): void => {
      for (const [a0, a1, b0, b1] of quads) soup.quad(q.p, q.p, q.p, q.p, q.look, kind, q.luck, [a0, b0, a1, b0, a1, b1, a0, b1], [q.n, q.n, q.n, q.n]);
    };
    for (const q of some.slice(0, Math.round(MOST[what] * share))) {
      if (what === 'flag') put(q, 1, [[0, 1, 0, 1]]);
      put(q, what === 'flag' ? 0 : what === 'banner' ? 2 : 3, what === 'paper' ? [[0, 1, 0, 1]] : strip);
    }
  }
  soup.whole = 0;
  all.spots.length = 0;
}

/**
 * How a flag is waved, in plain numbers, since the test runs these lines: `eager` is how much they mean it and `t` the clock, which
 * is in the hundreds of seconds by the end of a race. So `t` is only ever multiplied by what is a flag's own for good (`luck`): a
 * pace that followed `eager`, which changes in every frame in which a car comes nearer, threw them all to and fro as it went by.
 */
export const WAVED = /* glsl */ `
  // From nought, waved for the sake of it, to one: two ways of doing it, laid over one another.
  float meant(float eager) { return clamp((eager - 0.25) / 0.95, 0.0, 1.0); }
  // Radians to a side.
  float swung(float t, float luck, float eager) { return mix(sin(t * (1.2 + 0.5 * luck)), sin(t * (2.3 + 0.9 * luck)), meant(eager)) * (0.10 + 0.40 * eager); }
  // What runs out along the cloth, and how it catches the light, a quarter of a turn on.
  float runs(float a, float t, float turn, float eager) { return mix(sin(a * 6.0 - t * 5.6 + turn), sin(a * 6.0 - t * 8.4 + turn), meant(eager)); }`;

/** Turns the ordinary material into the one all of that wears. */
export function flown(s: THREE.WebGLProgramParametersWithUniforms, mood: MoodUniforms): void {
  Object.assign(s.uniforms, moodOf(mood), { loyal: mood.loyal });
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec3 color; attribute vec2 aFin;\nvarying vec3 vLook; varying vec2 vOn; varying float vTone; uniform vec4 loyal;${NEAR}${WAVED}`)
    .replace('#include <begin_vertex>', /* glsl */ `
      float kind = aFin.x, luck = aFin.y, size = color.y, t = clock + luck * 300.0;
      vec2 out_ = normalize(normal.xz + 1e-6), right = vec2(out_.y, -out_.x);
      vec3 go = near(position.xz, right);
      float a = uv.x, b = uv.y, fest = go.z;
      // Their own man's, for as long as he does well, and the flags of the team that is in front: more of them, larger and higher.
      float ours = kind < 1.5 ? (color.x < 1.5 ? loyal.x : abs(color.x - 2.0 - loyal.y) < 0.5 ? 0.7 * loyal.z : 0.0) : 0.0;
      size *= 1.0 + 0.25 * ours;
      float heat = mood.x + go.x + 0.6 * fest + 0.4 * ours * step(0.02, mood.x);
      // Up when there is something to wave it at, or just because, and rolled up again once it has been quiet for a while, not between two cars.
      float stays = loyal.w * clamp(1.5 - distance(position.xz, cameraPosition.xz) / 120.0, 0.0, 1.0);
      float up_ = smoothstep(0.0, 0.2, heat + max(0.0, stays - go.x) - 0.1 - 0.2 * fract(luck * 7.0) + 0.16 * sin(t * 0.13) + 0.8 * fest);
      vec2 at = vec2(0.0); float off = 0.0; vTone = 1.0;
      if (kind < 1.5) {
        float eager = clamp(heat * 1.3 + fest, 0.25, 1.2), tall = size * 1.55, swing = swung(t, luck, eager) + (1.0 - up_) * 1.1;
        float wide = size * 1.36, high = size * 0.96, fly = sign(luck - 0.5);
        if (kind < 0.5) {
          // The cloth trails behind the swing, and its free end moves most.
          float ripple = runs(a, t, 0.0, eager) * a;
          at = vec2(fly * a * wide * (0.94 - 0.06 * a), tall - (1.0 - b) * high - a * a * high * (0.30 - 0.22 * min(eager, 1.0)) + ripple * 0.045);
          off = 0.10 * ripple * size;
          vTone = 1.0 + 0.26 * runs(a, t, 1.571, eager) * smoothstep(0.0, 0.3, a);
        } else at = vec2((a - 0.5) * 0.035, b * (tall + 0.03));
        at *= up_;
        float c = cos(swing), s_ = sin(swing);
        at = mat2(c, -s_, s_, c) * at + vec2(0.0, 1.45);
      } else if (kind < 2.5) {
        float hold = 1.86 + 0.05 * sin(t * 2.1 + a * 1.7) * smoothstep(0.3, 0.5, heat);
        at = vec2((a - 0.5) * size, hold + (b - 0.5) * 0.52 * up_ - 0.10 * sin(a * 3.1416));
        off = 0.03 * sin(a * 9.0 + t * 3.0);
        vTone = 1.0 + 0.12 * cos(a * 9.0 + t * 3.0);
        if (up_ < 0.02) at = vec2(0.0);
      } else {
        // Torn paper and paper streamers' ends, thrown up at the flag and coming down for as long as there is a feast.
        float fall = fract(t * (0.10 + 0.05 * luck)), spin = t * (4.0 + 5.0 * luck);
        float far_ = length(cameraPosition.xz - position.xz);
        float big = 0.10 * smoothstep(0.5, 0.85, fest) * smoothstep(0.0, 0.05, fall) * (1.0 - smoothstep(60.0, 110.0, far_));
        // One in seven throws a cap instead, and has it back.
        if (fract(luck * 41.0) < 0.14) {
          float tick_ = t * 0.31, up = fract(tick_) * 3.2, thrown = step(up, 1.0) * step(fract(sin(floor(tick_) * 12.9) * 4375.5), 0.5) * smoothstep(0.35, 0.6, fest) * (1.0 - smoothstep(60.0, 110.0, far_));
          up = min(up, 1.0);
          float turn_ = up * 9.0 * (luck - 0.5);
          vec2 rim = vec2(a - 0.5, (b - 0.5) * 0.45) * 0.27 * thrown;
          at = vec2(cos(turn_) * rim.x - sin(turn_) * rim.y, 1.7 + 12.0 * up * (1.0 - up) + sin(turn_) * rim.x + cos(turn_) * rim.y);
          off = 0.0; vTone = 1.0;
        } else {
        at = vec2(sin(t * 0.9 + luck * 50.0) * 0.7 + (a - 0.5) * big * cos(spin), 1.4 + (1.0 - fall) * (1.0 - fall * 0.3) * 6.0 + (b - 0.5) * big);
        off = 1.2 * sin(t * 0.7) + (a - 0.5) * big * sin(spin);
        vTone = 0.9 + 0.35 * abs(cos(spin));
        }
      }
      vec3 transformed = position + vec3(right.x, 0.0, right.y) * at.x + vec3(0.0, at.y, 0.0) + vec3(out_.x, 0.0, out_.y) * (off + 0.12);
      vLook = vec3(color.x, kind, luck); vOn = vec2(a, b);`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLook; varying vec2 vOn; varying float vTone;')
    .replace('#include <map_fragment>', /* glsl */ `
      vec2 o = clamp(vOn, 0.03, 0.97);
      float n_ = floor(vLook.x + 0.5);
      vec2 cell = vLook.y < 1.5 ? (vec2(mod(n_, ${FLAGS.across}.0), floor(n_ / ${FLAGS.across}.0)) + vec2(o.x, 1.0 - o.y)) * vec2(${FLAGS.wide / FLAGS.w}, ${FLAGS.tall / FLAGS.h})
        : (vec2(mod(n_, 2.0), floor(n_ / 2.0)) + vec2(o.x, 1.0 - o.y)) * vec2(${FLAGS.wordWide / FLAGS.w}, ${FLAGS.wordTall / FLAGS.h}) + vec2(0.0, ${(FLAGS.rows * FLAGS.tall) / FLAGS.h});
      vec3 cloth = texture2D(map, vec2(cell.x, 1.0 - cell.y)).rgb;
      if (vLook.y > 0.5 && vLook.y < 1.5) cloth = vec3(0.16, 0.13, 0.10);
      if (vLook.y > 2.5) { int k = int(n_); cloth = k < 2 ? vec3(0.85, 0.84, 0.80) : k < 3 ? vec3(0.75, 0.06, 0.05) : k < 4 ? vec3(0.80, 0.55, 0.05) : k < 5 ? vec3(0.06, 0.20, 0.60) : vec3(0.08, 0.45, 0.16); }
      diffuseColor.rgb *= cloth * vTone * 0.92;`)
    // Thin cloth has light on both of its sides, whichever of them is looked at.
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
}
