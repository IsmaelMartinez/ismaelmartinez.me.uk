/**
 * What the people in the stands do. Each of them is one of twelve that `scripts/grandprix/crowd.py` has taken in twenty poses,
 * and which pose it is now comes out of their seat's own number, the clock and how much goes on in front of them, all of it in
 * the shader (`crowd` in `materials.ts`): nobody is told anything, and nothing is kept. `createMood` says how much goes on.
 * The flags, the banners and the paper in the air are one shape for the whole circuit, moved about by the card as well.
 */
import * as THREE from 'three';
import type { Racer } from '../race';
import { DRIVERS, TEAM_IDS, TEAMS } from '../teams';
import type { Soup, V3 } from './build';
import { AISLE, GAP, PITCH } from './seats';
import { painted } from './slim';
import { squash } from './squash';

/** The sheet, in its own dots: how many people, poses to each, pictures across, how wide and how tall a sitting one and a standing one are, and metres to a picture. */
export const SHEET = { people: 12, poses: 20, across: 32, wide: 128, low: 160, tall: 224, w: 4096, h: 1536, span: 1.1, high: 2.2 } as const;

/** The poses by number: ten sitting, then ten on their feet. */
export const POSE = { ahead: 0, left: 1, right: 2, own: 3, open: 4, shut: 5, rise: 6, chat: 7, fold: 8, call: 9, stand: 10, standLeft: 11, standRight: 12, half: 13, up: 14, upLeft: 15, upRight: 16, standOwn: 17, standOpen: 18, standShut: 19 } as const;
const P = (name: keyof typeof POSE): string => `${POSE[name]}.0`;

/** How many places something goes on at. */
export const HOTS = 4;

/** How much goes on at a place and to which side of whoever looks at the stand, for the seats and for the flags. */
export const NEAR = /* glsl */ `
  // hot: where on the map, how much, and how many metres it carries. wave: where one began, how far it has come, and how many join in. mood: how stirred they all are, and how much of a feast it is.
  uniform vec4 hot[${HOTS}]; uniform vec4 wave; uniform vec2 mood; uniform float clock;
  vec2 near(vec2 p, vec2 right) {
    float most = 0.0, way = 0.0;
    for (int k = 0; k < ${HOTS}; k++) {
      vec2 to = hot[k].xy - p;
      float far_ = length(to), much = hot[k].z * max(0.0, 1.0 - far_ / hot[k].w);
      if (much > most) { most = much; way = dot(to, right) / max(far_, 1.0); }
    }
    return vec2(most, way);
  }`;

/**
 * What somebody does: the pose, how far they lean over to a side (metres to a metre) and how far off the ground they are.
 * `heat` is what goes on here and `way` where, `gone` the metres since the wave came by (less than nought: it has not), `lot` and
 * `more` are theirs for good, and `group` belongs to the four that came together. `calm` is 1 from too far off to follow quick hands.
 * Plain numbers throughout, because `tests/games/grandprix-crowd.test.ts` runs these lines as well.
 */
export const ACTS = /* glsl */ `
  // From nought to one and back in a second's time or so, for each of them at a pace of their own.
  float turn(float t) { return t - floor(t); }
  float dice(float a, float b) { return turn(sin(a * 12.9898 + b * 78.233) * 43758.5453); }
  vec3 acts(float heat, float way, float gone, float lotA, float lotB, float lotC, float lotD, float groupA, float groupB, float calm) {
    // Who gets up for little and who for hardly anything, and nobody is of the same mind all afternoon.
    float slow = clock * (0.05 + 0.09 * lotB) + lotC * 40.0;
    float s = heat - 0.20 - 0.66 * lotA + 0.07 * sin(slow * 2.0) + 0.05 * sin(slow * 5.3);
    // One thing after another, each for as long as they please: a few seconds on the seat, less on their feet.
    float up_ = step(0.0, s);
    float pace = (0.10 + 0.13 * lotB) * (1.0 + 1.3 * up_);
    float c = clock * pace + lotC * 61.0 + lotD * 17.0, n = floor(c), f = c - n;
    float now = dice(n, lotC * 91.0 + lotA * 13.0), then_ = dice(n + 0.5, lotD * 57.0 + lotB * 29.0);
    // Seconds from either end of it, where arms are on their way.
    float edge = min(f, 1.0 - f) / pace;
    // Hands that go to and fro.
    float beat = clock * (2.3 + 1.1 * lotD) + lotC * 7.0, half_ = step(0.5, turn(beat));
    float seen = step(0.10 + 0.12 * lotD, heat - mood.x) * step(0.28, abs(way)), side = step(0.0, way);
    float pose = ${P('ahead')}, lean = 0.0, lift = 0.0;
    // They sing and sway together where there is something to sing about, the whole four alike.
    float sway = sin(clock * (1.5 + 0.7 * groupA) + groupB * 6.28);
    if (s < 0.0) {
      if (now < 0.30) pose = ${P('ahead')};
      else if (now < 0.41) pose = ${P('left')};
      else if (now < 0.52) pose = ${P('right')};
      else if (now < 0.66) pose = edge < 0.13 ? ${P('shut')} : ${P('own')};
      else if (now < 0.77) pose = ${P('chat')};
      else if (now < 0.89) pose = ${P('fold')};
      else if (now < 0.94) pose = heat > 0.15 ? (edge < 0.13 ? ${P('shut')} : ${P('call')}) : ${P('fold')};
      // Up to stretch their legs for a moment, or to let somebody by.
      else pose = edge < 0.16 ? ${P('rise')} : ${P('stand')};
      if (then_ < heat * 1.1 - 0.16) pose = half_ * (1.0 - calm) + calm > 0.5 ? ${P('shut')} : ${P('open')};
      // Everybody's head goes with the cars.
      if (seen > 0.5 && now < 0.94) pose = side > 0.5 ? ${P('right')} : ${P('left')};
      if (s > -0.035) pose = ${P('rise')};
      lean = 0.018 * sin(slow * 9.0);
    } else {
      float eager = s + 0.75 * mood.y;
      pose = ${P('stand')};
      lean = 0.03 * sin(slow * 11.0);
      if (then_ < min(0.84, 0.16 + 1.1 * eager)) {
        float cycle = clock * (0.75 + 0.55 * lotD) + lotB * 5.0, q = floor(turn(cycle) * 4.0);
        if (now < 0.24) pose = q == 1.0 ? ${P('upLeft')} : q == 3.0 ? ${P('upRight')} : ${P('up')};
        else if (now < 0.45) { pose = ${P('standOwn')}; lean = 0.09 * sway * min(1.0, edge * 2.0); }
        else if (now < 0.60) { pose = turn(cycle * 2.2) < 0.5 ? ${P('half')} : ${P('up')}; lift = 0.05 * abs(sin(cycle * 6.912)); }
        else if (now < 0.86) pose = half_ * (1.0 - calm) + calm > 0.5 ? ${P('standShut')} : ${P('standOpen')};
        else { pose = ${P('up')}; lift = 0.09 * max(0.0, sin(beat * 6.283)); }
        if (edge < 0.15 && (now < 0.60 || now >= 0.86)) pose = ${P('half')};
      }
      if (seen > 0.5 && then_ > 0.35 * eager) pose = side > 0.5 ? ${P('standRight')} : ${P('standLeft')};
      // Four that jump about with their arms up, for as long as it lasts, one of them always a little late.
      float bout = clock * (0.10 + 0.05 * groupA) + groupB * 23.0, m = floor(bout), into = (bout - m) * 1.6 - lotB * 0.06;
      if (into > 0.0 && into < 1.0 && dice(m, groupA * 77.0 + groupB) < min(0.3, 0.05 + 0.2 * eager)) {
        float hop = abs(sin(clock * (5.6 + groupA) + lotD * 0.7));
        pose = into < 0.025 || into > 0.975 ? ${P('half')} : ${P('up')};
        lift = 0.17 * hop * step(0.025, into) * step(into, 0.975); lean = 0.05 * sway;
      }
      if (s < 0.035) { pose = ${P('rise')}; lift = 0.0; lean = 0.0; }
    }
    // The wave: up, arms in the air, and down again, for whoever feels like it.
    if (gone > 0.0 && gone < 11.0 && lotD < wave.w) {
      float v = min(gone / 2.4, (11.0 - gone) / 4.2) - 0.25 * lotB;
      if (v > 0.12) { pose = v < 0.34 ? ${P('rise')} : v < 0.62 ? ${P('half')} : ${P('up')}; lift = 0.0; lean = 0.0; }
    }
    return vec3(pose, lean, lift * (1.0 - calm));
  }`;

/** The uniforms of all that, shared by the seats and the flags. */
export interface MoodUniforms {
  hot: { value: THREE.Vector4[] };
  wave: { value: THREE.Vector4 };
  mood: { value: THREE.Vector2 };
  clock: { value: number };
}
export interface Mood extends MoodUniforms {
  /** `laps` of the race, or nought where nobody counts them; `feast` from outside it: the podium, 0 to 1. */
  update(cars: readonly Racer[], player: number, dt: number, eye: { x: number; z: number }, laps: number, feast?: number): void;
}

/** Metres a second a wave runs along a stand, how far it gets, and the seconds from one to the next. */
const RUNS = 13;
const REACHES = 170;
const EVERY = [26, 58] as const;

/** `still` for whoever has asked their machine for less movement: nobody jumps, and they get up slowly and seldom. */
export function createMood(still = false): Mood {
  const hot = Array.from({ length: HOTS }, () => new THREE.Vector4(0, 0, 0, 1));
  const wave = new THREE.Vector4(0, 0, 1e6, 0);
  const mood = new THREE.Vector2(0.1, 0);
  const held = Array.from({ length: HOTS }, () => -1);
  let surge = 0;
  let place = 0;
  let away = false;
  let next = 14;
  let lot = 0.37;
  const u: Mood = {
    hot: { value: hot }, wave: { value: wave }, mood: { value: mood }, clock: { value: 0 },
    update(cars, player, dt, eye, laps, feast = 0) {
      const time = (u.clock.value += dt * (still ? 0.3 : 1));
      let first = 0;
      let home = false;
      for (let k = 0; k < cars.length; k++) {
        if (cars[k].dist > cars[first].dist) first = k;
        if (cars[k].finished > 0) home = true;
      }
      const lead = cars[first];
      const me = cars[player];
      // The go, and whoever they came for making up a place.
      const off = lead.dist > 0 || lead.vx > 6;
      if (off && !away && lead.dist < 400) surge = 1;
      away = off;
      if (place && me.position && me.position < place && off) surge = Math.max(surge, 0.8);
      place = me.position;
      surge = Math.max(0, surge - dt / 7);
      const last = laps > 0 && lead.lap === laps - 1;
      const party = Math.max(feast, home && laps > 0 ? 0.85 : 0);
      const calm = home ? 0.42 : !off ? 0.26 : last ? 0.2 : 0.09;
      // Sooner on their feet than back in their seats.
      const [x, y] = [Math.min(1, calm + 0.5 * surge + 0.6 * party) * (still ? 0.6 : 1), party * (still ? 0.25 : 1)];
      mood.x += (x - mood.x) * (1 - Math.exp(-dt / (x > mood.x && !still ? 0.9 : 1.9)));
      mood.y += (y - mood.y) * (1 - Math.exp(-dt / (y > mood.y && !still ? 0.9 : 1.9)));
      // The player, the leader, and the two that are nearest to whoever is watching.
      let [a, b, da, db] = [-1, -1, Infinity, Infinity];
      for (let k = 0; k < cars.length; k++) {
        if (k === player || k === first) continue;
        const d = (cars[k].x - eye.x) ** 2 + (cars[k].z - eye.z) ** 2;
        if (d < da) [b, db, a, da] = [a, da, k, d];
        else if (d < db) [b, db] = [k, d];
      }
      for (let k = 0; k < HOTS; k++) {
        const h = hot[k];
        // Whoever takes over from another begins from nothing, once the first has died away, or a whole stand would be up in one picture.
        const want = k === 0 ? player : k === 1 ? first : held[k] === a || held[k] === b ? held[k] : held[5 - k] === a ? b : a;
        if (held[k] !== want && h.z <= 0) held[k] = want;
        const who = held[k];
        if (who < 0 || !cars[who]) continue;
        const c = cars[who];
        // They are up before it is there and sit down once it has gone: what they get up for is a little ahead of the car.
        const on = Math.min(28, c.vx * 0.4);
        const much = (k === 0 ? 0.78 : k === 1 ? 0.72 : 0.5) + 0.22 * surge + (last ? 0.15 : 0);
        h.set(c.x + Math.cos(c.a) * on, c.z + Math.sin(c.a) * on, h.z + Math.max(-dt * 0.9, Math.min(dt * 0.9, (who === want ? much * (still ? 0.3 : Math.min(1, 0.35 + c.vx / 30)) : 0) - h.z)), k < 2 ? 150 : 115);
      }
      // Whenever it is quiet somebody somewhere begins a wave.
      if (wave.z < REACHES) {
        wave.z += dt * RUNS;
        wave.w = Math.min(1, 1.5 * (1 - wave.z / REACHES));
      } else if (wave.w) {
        wave.set(0, 0, 1e6, 0);
        next = time + EVERY[0] + (EVERY[1] - EVERY[0]) * lot;
      } else if (time > next && !still) {
        lot = (lot * 7.13 + 0.31) % 1;
        const turn = lot * Math.PI * 2;
        wave.set(eye.x + Math.cos(turn) * 70, eye.z + Math.sin(turn) * 70, 0, 1);
      }
    }
  };
  return u;
}

// ---- how loud they are ----------------------------------------------------------

/** Where people sit: the middle of every piece of the stands and how far it reaches, three numbers to each. */
export function seatsOf(root: THREE.Object3D, crowd: THREE.Material): Float32Array {
  const list: number[] = [];
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.material !== crowd) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const { center, radius } = m.geometry.boundingSphere!;
    list.push(center.x + m.position.x, center.z + m.position.z, radius);
  });
  return new Float32Array(list);
}

/** How loud all of them are at a place: about 1 beside a full stand while nothing much goes on, 2.5 with the whole of it on its feet, nought out in the country. Pure. */
export function uproarOf(m: MoodUniforms, seats: Float32Array, x: number, z: number): number {
  let quiet = 1;
  for (let k = 0; k < seats.length; k += 3) {
    const dx = seats[k] - x;
    const dz = seats[k + 1] - z;
    const r = 0.7 * seats[k + 2];
    const far = dx * dx + dz * dz;
    if (far >= (r + 260) * (r + 260)) continue;
    const off = Math.max(0, Math.sqrt(far) - r) / 26;
    quiet *= 1 - 0.75 / (1 + off * off);
  }
  // Whoever comes by besides the player, and the wave as it goes past.
  let others = 0;
  for (let k = 1; k < HOTS; k++) {
    const h = m.hot.value[k];
    others = Math.max(others, h.z * Math.max(0, 1 - Math.sqrt((h.x - x) ** 2 + (h.y - z) ** 2) / h.w));
  }
  const { x: wx, y: wz, z: come, w: joins } = m.wave.value;
  const past = joins ? joins * Math.exp(-(((Math.sqrt((wx - x) ** 2 + (wz - z) ** 2) - come) / 24) ** 2)) : 0;
  return (1 - quiet) * (0.65 + 0.85 * m.mood.value.x + 0.9 * others + 0.45 * past + m.mood.value.y);
}

// ---- flags, banners, paper ------------------------------------------------------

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
  const here = DRIVERS.filter(d => d.nation === country).map(d => `${d.name.split(' ').pop()!.toUpperCase()} ${d.number}`);
  const says = [...(CALLS[country] ?? CALLS.default), ...here.slice(0, 2), ...DRIVERS.filter(d => d.nation !== country).slice(0, 4).map(d => `${d.name.split(' ').pop()!.toUpperCase()} ${d.number}`), TEAMS.rossa.name.toUpperCase(), TEAMS.didcot.name.toUpperCase()].slice(0, FLAGS.words);
  const cloth = [['#f1efe9', '#c21820'], ['#1b3f9a', '#f4e04a'], ['#f3c81a', '#17181c'], ['#f1efe9', '#17307a'], ['#b8161f', '#f5f2ea'], ['#f1efe9', '#17181c'], ['#0c6b3a', '#f5f2ea'], ['#17181c', '#f3c81a']];
  says.forEach((s, k) => at((k % 2) * FLAGS.wordWide, FLAGS.rows * FLAGS.tall + Math.floor(k / 2) * FLAGS.wordTall, FLAGS.wordWide, FLAGS.wordTall, (g, w, h) => {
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
}
export const nothingYet = (): Aloft => ({ spots: [] });

const dice = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** What there might be over a stretch of a stand: `on(u, j)` is the step under seat `u` of row `j`, `n` the way it looks. */
export function aloft(all: Aloft, on: (u: number, j: number) => V3, from: number, to: number, rows: number, n: V3, seed: number): void {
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
  some('paper', 61, r => ({ p: on(from + r(3) * (to - from), Math.floor(r(4) * rows)), look: [Math.floor(r(5) * 6), 1, 0] }));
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

/** Turns the ordinary material into the one all of that wears. */
export function flown(s: THREE.WebGLProgramParametersWithUniforms, mood: MoodUniforms): void {
  Object.assign(s.uniforms, { hot: mood.hot, wave: mood.wave, mood: mood.mood, clock: mood.clock });
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec3 color; attribute vec2 aFin;\nvarying vec3 vLook; varying vec2 vOn; varying float vTone;${NEAR}`)
    .replace('#include <begin_vertex>', /* glsl */ `
      float kind = aFin.x, luck = aFin.y, size = color.y, t = clock + luck * 300.0;
      vec2 out_ = normalize(normal.xz + 1e-6), right = vec2(out_.y, -out_.x);
      vec2 go = near(position.xz, right);
      float heat = mood.x + go.x, a = uv.x, b = uv.y;
      // Up when there is something to wave it at, or just because, and rolled up again.
      float up_ = smoothstep(0.0, 0.16, heat - 0.05 - 0.45 * fract(luck * 7.0) + 0.16 * sin(t * 0.13) + 0.8 * mood.y);
      vec2 at = vec2(0.0); float off = 0.0; vTone = 1.0;
      if (kind < 1.5) {
        float eager = clamp(heat * 1.3 + mood.y, 0.25, 1.2), tall = size * 1.55, swing = sin(t * (1.1 + 1.5 * eager)) * (0.10 + 0.40 * eager) + (1.0 - up_) * 1.1;
        float wide = size * 1.36, high = size * 0.96, fly = sign(luck - 0.5);
        if (kind < 0.5) {
          // The cloth trails behind the swing, and its free end moves most.
          float ripple = sin(a * 6.0 - t * (5.0 + 3.0 * eager)) * a;
          at = vec2(fly * a * wide * (0.94 - 0.06 * a), tall - (1.0 - b) * high - a * a * high * (0.30 - 0.22 * min(eager, 1.0)) + ripple * 0.045);
          off = 0.10 * ripple * size;
          vTone = 1.0 + 0.26 * cos(a * 6.0 - t * (5.0 + 3.0 * eager)) * smoothstep(0.0, 0.3, a);
        } else at = vec2((a - 0.5) * 0.035, b * (tall + 0.03));
        at *= up_;
        float c = cos(swing), s_ = sin(swing);
        at = mat2(c, -s_, s_, c) * at + vec2(0.0, 1.45);
      } else if (kind < 2.5) {
        float hold = 1.86 + 0.05 * sin(t * 2.1 + a * 1.7) * step(0.4, heat);
        at = vec2((a - 0.5) * size, hold + (b - 0.5) * 0.52 * up_ - 0.10 * sin(a * 3.1416));
        off = 0.03 * sin(a * 9.0 + t * 3.0);
        vTone = 1.0 + 0.12 * cos(a * 9.0 + t * 3.0);
        if (up_ < 0.02) at = vec2(0.0);
      } else {
        // Torn paper and paper streamers' ends, thrown up at the flag and coming down for as long as there is a feast.
        float fall = fract(t * (0.10 + 0.05 * luck)), spin = t * (4.0 + 5.0 * luck);
        float far_ = length(cameraPosition.xz - position.xz);
        float big = 0.10 * smoothstep(0.45, 0.8, mood.y) * smoothstep(0.0, 0.05, fall) * (1.0 - smoothstep(60.0, 110.0, far_));
        at = vec2(sin(t * 0.9 + luck * 50.0) * 0.7 + (a - 0.5) * big * cos(spin), 1.4 + (1.0 - fall) * (1.0 - fall * 0.3) * 6.0 + (b - 0.5) * big);
        off = 1.2 * sin(t * 0.7) + (a - 0.5) * big * sin(spin);
        vTone = 0.9 + 0.35 * abs(cos(spin));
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
