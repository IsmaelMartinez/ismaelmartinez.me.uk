/**
 * Recorded movement for the scenes after the flag: cuts takes out of the Carnegie Mellon motion capture database (mocap.cs.cmu.edu, free for any use) and
 * packs them into `src/games/grandprix/assets/takes.bin`, which `motion.ts` reads and `gl/figure.ts` wears.
 *
 *   node scripts/grandprix/takes.mjs <folder with the .bvh files>
 *
 * The files wanted are the ones named in TAKES, as converted to BVH by B. Hahne (the 2010 cgspeed conversion, of which there are mirrors).
 *
 * A moment of a take is `WIDE` numbers, in metres and unit vectors, x to the left, y up and z ahead: the middle of the hips (its height over standing
 * ankles); which way the pelvis, the chest and the head go up and face; for each arm the way of the upper, of the forearm, of the hand and of its
 * thumb; and for each leg the ankle, how far the knee is from half way between hip and ankle, and which way the foot points.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const WIDE = 63;
const FPS = 30;
/** Their unit, in metres. */
const UNIT = 2.54 / 0.45 / 100;
/** What a whole number in the file is worth: a quarter of a millimetre, and room for eight metres. */
const STEP = 1 / 4096;
/** Seconds at the end of a take that goes round, which run together with its beginning. */
const SEAM = 0.9;

/**
 * `from` and `to` in seconds; `round` for one that goes round; `head` and `back` what is left of a lean forward, since those who were recorded looked at
 * the floor; `up` metres the hips were recorded too low. Those of a pair keep their place to one another, `at` being the point between them.
 */
const TAKES = {
  met: { file: '22_04', from: 0.12, to: 4.33, head: 0.22, back: 0.5, pair: 'greets', at: [0.67, -0.04] },
  greets: { file: '23_04', from: 0.12, to: 4.33, head: 0.5, back: 0.8, at: [0.67, -0.04] },
  listens: { file: '18_08', from: 2.6, to: 9.6, round: true, head: 0.5, back: 1, up: 0.014 },
  waits: { file: '111_28', from: 5, to: 13.6, round: true, head: 0.5, back: 1 },
  stands: { file: '113_21', from: 2.2, to: 10.8, round: true, head: 0.4, back: 1 },
  // Somebody lifting weights, which is what a cup is: from the chest to over the head, and down again.
  lifts: { file: '79_93', from: 1.2, to: 4.8, head: 0.8, back: 1 }
};

const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const less = (a, b) => a.map((v, k) => v - b[k]);
const times = (a, b) => [0, 1, 2].flatMap(r => [0, 1, 2].map(q => a[r * 3] * b[q] + a[r * 3 + 1] * b[3 + q] + a[r * 3 + 2] * b[6 + q]));
const by = (m, p) => [0, 3, 6].map(r => m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2]);
const about = (axis, deg) => {
  const a = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return axis === 'X' ? [1, 0, 0, 0, c, -s, 0, s, c] : axis === 'Y' ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1];
};

/** A BVH file as a function from a frame to where each joint is and how it is turned. */
function read(path) {
  const t = readFileSync(path, 'utf8').split(/\s+/);
  const joints = [];
  const open = [];
  let k = 0;
  let channels = 0;
  for (; t[k] !== 'MOTION'; k++) {
    if (t[k] === 'ROOT' || t[k] === 'JOINT') joints.push({ name: t[++k], up: open.at(-1) ?? -1 });
    else if (t[k] === 'End') joints.push({ name: 'end', up: open.at(-1), end: true }), k++;
    else if (t[k] === '{') open.push(joints.length - 1);
    else if (t[k] === '}') open.pop();
    else if (t[k] === 'OFFSET') joints[open.at(-1)].off = [1, 2, 3].map(q => Number(t[k + q]) * UNIT), k += 3;
    else if (t[k] === 'CHANNELS') {
      const n = Number(t[++k]);
      Object.assign(joints[open.at(-1)], { first: channels, names: t.slice(k + 1, k + 1 + n) });
      channels += n;
      k += n;
    }
  }
  const frames = Number(t[k + 2]);
  const dt = Number(t[k + 5]);
  const all = Float64Array.from(t.slice(k + 6, k + 6 + frames * channels), Number);
  const index = Object.fromEntries(joints.map((j, n) => [j.name, n]));
  return {
    frames, dt, off: name => joints[index[name]].off,
    at(frame) {
      const turned = [];
      const place = [];
      joints.forEach((j, n) => {
        let m = [1, 0, 0, 0, 1, 0, 0, 0, 1];
        const o = [...j.off];
        j.names?.forEach((c, q) => {
          const v = all[frame * channels + j.first + q];
          if (c.endsWith('position')) o['XYZ'.indexOf(c[0])] += v * UNIT;
          else m = times(m, about(c[0], v));
        });
        turned[n] = j.up < 0 ? m : times(turned[j.up], m);
        place[n] = j.up < 0 ? o : by(turned[j.up], o).map((v, q) => v + place[j.up][q]);
      });
      return { place: name => place[index[name]], way: (name, v) => by(turned[index[name]], v) };
    }
  };
}

/** Takes some of a lean forward out of the bone whose up and front are at `u`, about the axis from side to side. */
function straighten(row, u, left) {
  const [U, F] = [row.slice(u, u + 3), row.slice(u + 3, u + 6)];
  const flat = Math.hypot(F[0], F[2]) || 1;
  const lean = Math.atan2((U[0] * F[0] + U[2] * F[2]) / flat, U[1]);
  if (lean < 0) return;
  const d = lean * left - lean;
  const [c, s] = [Math.cos(d), Math.sin(d)];
  for (let k = 0; k < 3; k++) [row[u + k], row[u + 3 + k]] = [U[k] * c + F[k] * s, F[k] * c - U[k] * s];
}

function cut(folder, { file, from, to, head, back, up = 0, round, at }) {
  const b = read(join(folder, `${file}.bvh`));
  const poses = [];
  for (let t = from; t <= to + 1e-6; t += 1 / FPS) poses.push(b.at(Math.min(b.frames - 1, Math.round(t / b.dt))));
  const long = name => Math.hypot(...b.off(name));
  /** How high an ankle is when it stands. */
  const low = ['Left', 'Right'].map(s => poses.map(p => p.place(`${s}Foot`)[1]).sort((p, q) => p - q)[poses.length >> 3]);
  let rows = poses.map(p => {
    const hips = p.place('LeftUpLeg').map((v, k) => (v + p.place('RightUpLeg')[k]) / 2);
    const chest = v => unit(p.way('Spine', v).map((q, k) => q + p.way('Spine1', v)[k]));
    const row = [hips[0], hips[1] - (low[0] + low[1]) / 2 + up, hips[2], ...p.way('Hips', [0, 1, 0]), ...p.way('Hips', [0, 0, 1]), ...chest([0, 1, 0]), ...chest([0, 0, 1]), ...p.way('Head', [0, 1, 0]), ...p.way('Head', [0, 0, 1])];
    for (const [s, q] of [['Left', 1], ['Right', -1]]) row.push(...unit(less(p.place(`${s}ForeArm`), p.place(`${s}Arm`))), ...unit(less(p.place(`${s}Hand`), p.place(`${s}ForeArm`))), ...p.way(`${s}Hand`, [q, 0, 0]), ...p.way(`${s}Hand`, [0, 0, 1]));
    ['Left', 'Right'].forEach((s, n) => {
      const [hip, knee, ankle] = ['UpLeg', 'Leg', 'Foot'].map(q => p.place(s + q));
      row.push(ankle[0], ankle[1] - low[n], ankle[2], ...knee.map((v, k) => v - (hip[k] + ankle[k]) / 2), ...p.way(`${s}Foot`, [0, 0, 1]));
    });
    straighten(row, 9, back);
    straighten(row, 15, head);
    return row;
  });
  if (round) {
    const n = Math.round(SEAM * FPS);
    const end = rows.length - n;
    rows = rows.slice(0, end).map((row, k) => {
      if (k >= n) return row;
      // The end of it runs into the beginning, so that the last moment there is leads to the first.
      const f = (k / n) ** 2 * (3 - 2 * (k / n));
      const both = row.map((v, q) => rows[end + k][q] + (v - rows[end + k][q]) * f);
      // Halfway from one way to another is a shorter one.
      for (let q = 3; q < WIDE; q += 3) if (q < 45 || (q - 45) % 9 === 6) both.splice(q, 3, ...unit(both.slice(q, q + 3)));
      return both;
    });
  }
  // Somebody by himself stands over his own middle and faces ahead.
  const mean = k => rows.reduce((t, r) => t + r[k], 0) / rows.length;
  const [ox, oz] = at ?? [mean(0), mean(2)];
  const turn = at ? 0 : Math.atan2(mean(12), mean(14));
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  for (const r of rows) for (let q = 0; q < WIDE; q += 3) {
    const spot = q === 0 || q === 45 || q === 54;
    const [x, z] = [r[q] - (spot ? ox : 0), r[q + 2] - (spot ? oz : 0)];
    [r[q], r[q + 2]] = [x * c - z * s, z * c + x * s];
  }
  return { rows, legs: long('LeftLeg') + long('LeftFoot') };
}

const folder = process.argv[2];
if (!folder) throw new Error('which folder are the .bvh files in?');
const made = Object.fromEntries(Object.entries(TAKES).map(([name, t]) => [name, cut(folder, t)]));
const facts = {};
const numbers = [];
for (const [name, t] of Object.entries(TAKES)) {
  const { rows, legs } = made[name];
  facts[name] = { first: numbers.length / WIDE, count: rows.length, legs: Math.round(legs * 1e4) / 1e4, ...(t.round && { round: true }) };
  for (const r of rows) numbers.push(...r.map(v => Math.round(v / STEP)));
  console.log(name, rows.length, 'hips', Math.min(...rows.map(r => r[1])).toFixed(3), Math.max(...rows.map(r => r[1])).toFixed(3), 'legs', legs.toFixed(3));
}
// As `loadPack` in gl/pack.ts has it: a header that says where the numbers are, and the numbers.
const body = Buffer.from(Int16Array.from(numbers).buffer);
const head = Buffer.from(JSON.stringify({ fps: FPS, step: STEP, takes: facts, sections: [['rows', 'i2', numbers.length, 0]] }));
const first = Buffer.alloc(4 + head.length + (head.length % 2), 32);
first.writeUInt32LE(first.length - 4, 0);
head.copy(first, 4);
const out = gzipSync(Buffer.concat([first, body]), { level: 9 });
writeFileSync(new URL('../../src/games/grandprix/assets/takes.bin', import.meta.url), out);
console.log(out.length, 'bytes');
