/**
 * Paints a team's car on a canvas. The model's paint is projected into three
 * strips of one sheet: right side on the top quarter, left side below it
 * (mirrored, so lettering reads forwards on both), and the plan view on the
 * lower half with the nose to the right.
 */
import * as THREE from 'three';
import { squash } from './squash';
import type { Team } from '../teams';
import { painted } from './slim';

const FONT = 'italic 900 100px "Arial Black", "Helvetica Neue", Impact, sans-serif';
/** Each team's two backers; the first is on the crew's backs. */
export const SPONSOR: Record<string, [string, string]> = {
  ALB: ['TORRANO', 'HALCYON'], DID: ['KESTREL', 'NOVA'], ROS: ['OLIO SOL', 'PICO'], VER: ['SOLVANA', 'BRAVA'],
  TYR: ['MERIDIAN', 'ARGENT'], AZU: ['ELEKTRON', 'LLUNA'], EME: ['PICO', 'SOLVANA'], FAE: ['ARGENT', 'KESTREL']
};

interface Worn {
  team: Team;
  number: number;
  size: number;
}

const kept = new WeakMap<object, Map<string, THREE.Texture>>();

/**
 * The paint of a field, one sheet for each of `wanted`. A field is much the same from one circuit to the next, and what is on
 * the card already is worn again: painting a sheet and packing it means waiting for the card to hand it back. Whoever is no
 * longer in the field goes first, so there is never more of them than one field has. They belong to `owner`, the assets they
 * go with, which are fetched anew when the card is taken away, and these are then painted anew.
 */
export function liveries(owner: object, wanted: Worn[], paint = paintLivery): THREE.Texture[] {
  const has = kept.get(owner) ?? new Map<string, THREE.Texture>();
  kept.set(owner, has);
  const names = wanted.map(({ team, number, size }) => `${team.code} ${number} ${size}`);
  for (const [name, sheet] of has) if (!names.includes(name)) {
    sheet.dispose();
    has.delete(name);
  }
  return wanted.map(({ team, number, size }, k) => {
    let sheet = has.get(names[k]);
    if (!sheet) has.set(names[k], sheet = paint(team, number, size));
    return sheet;
  });
}

export function paintLivery(team: Team, number: number, size: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const q = size / 4;
  const { base } = team;
  c.fillStyle = base;
  c.fillRect(0, 0, size, size);

  const text = (s: string, x: number, y: number, h: number, w: number, ink: string, turn = 0): void => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.font = FONT;
    const k = h / 74;
    c.scale(Math.min(k * 1.15, w / c.measureText(s).width), k);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = ink;
    c.fillText(s, 0, 4);
    c.restore();
  };

  // Sides, in metres: x forward from the middle of the car, y up from the ground.
  for (const left of [false, true]) {
    c.save();
    c.beginPath();
    c.rect(0, left ? q : 0, size, q);
    c.clip();
    c.translate(0, left ? q * 2 : q);
    if (left) {
      c.translate(size, 0);
      c.scale(-1, 1);
    }
    c.translate(size / 2, 0);
    c.scale(size / 4.9, -q / 1.12);
    side(c, team);
    c.restore();
    const X = (m: number): number => (left ? size - ((m + 2.45) / 4.9) * size : ((m + 2.45) / 4.9) * size);
    const Y = (m: number): number => (left ? q * 2 : q) - (m / 1.12) * q;
    const [one, two] = SPONSOR[team.code];
    const pod = team.livery === 'plain' ? '#f3f1ea' : ink(podColour(team));
    text(one, X(-0.245), Y(0.262), q * 0.165, size * 0.172, pod);
    text(two, X(-1.09), Y(0.66), q * 0.11, size * 0.14, ink(coverColour(team)));
    // Endplates of both wings: the rear one is all wing colour, with the backer over the number.
    const plate = ink(wingColour(team));
    text(one, X(-2.10), Y(0.90), q * 0.072, size * 0.098, plate);
    text(String(number), X(-2.09), Y(0.60), q * 0.26, size * 0.088, plate);
    // The front ones are kept above the nose, out of its way.
    text(two, X(2.0), Y(0.17 + 0.68), q * 0.055, size * 0.1, plate);
  }

  // Plan view: x forward, y to the left (up the sheet).
  c.save();
  c.beginPath();
  c.rect(0, size / 2, size, size / 2);
  c.clip();
  c.translate(size / 2, size * 0.75);
  c.scale(size / 4.9, -(size / 2) / 2.2);
  plan(c, team);
  c.restore();
  const X = (m: number): number => ((m + 2.45) / 4.9) * size;
  const Y = (m: number): number => size * 0.75 - (m / 2.2) * (size / 2);
  const wing = ink(wingColour(team));
  const [one, other] = SPONSOR[team.code];
  // The rear flap has a board to itself on either side, down the margin of the plan: its back is what a pursuer reads.
  for (const [from, name] of [[-2.4, one], [-1.1, other]] as const) {
    c.fillStyle = wingColour(team);
    c.fillRect(X(from), Y(-0.785), size * (1.25 / 4.9), size * (0.315 / 4.4));
    text(name, X(from + 0.625), Y(-0.948), size * 0.0375, size * 0.205, wing);
  }
  text(one, X(2.2), Y(0.44), size * 0.022, size * 0.08, wing, -Math.PI / 2);
  text(one, X(2.2), Y(-0.44), size * 0.022, size * 0.08, wing, -Math.PI / 2);
  text(String(number), X(1.55), Y(0), size * 0.034, size * 0.05, ink(noseColour(team)), -Math.PI / 2);

  // Panel joints, fasteners, vents and small print: what makes a surface look built.
  const S = (m: number): number => (m / 4.9) * size;
  for (const left of [false, true]) {
    const sx = (m: number): number => (left ? size - ((m + 2.45) / 4.9) * size : ((m + 2.45) / 4.9) * size);
    const sy = (m: number): number => (left ? q * 2 : q) - (m / 1.12) * q;
    const seam = (p: number[]): void => {
      for (const [ink_, w, o] of [['rgba(0,0,0,.5)', 1, 0], ['rgba(255,255,255,.16)', 0.8, 1]] as const) {
        c.strokeStyle = ink_;
        c.lineWidth = Math.max(1, (size / 1024) * 1.15 * w);
        c.beginPath();
        for (let k = 0; k < p.length; k += 2) (k ? c.lineTo : c.moveTo).call(c, sx(p[k]) + o * c.lineWidth, sy(p[k + 1]) + o * c.lineWidth);
        c.stroke();
      }
    };
    const dots = (a: number[], b: number[], count: number): void => {
      for (let k = 0; k <= count; k++) {
        const x = sx(a[0] + ((b[0] - a[0]) * k) / count);
        const y = sy(a[1] + ((b[1] - a[1]) * k) / count);
        const r = Math.max(1, S(0.007));
        c.fillStyle = 'rgba(0,0,0,.45)';
        c.beginPath();
        c.arc(x, y, r, 0, 7);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,.4)';
        c.fillRect(x - r * 0.5, y - r * 0.6, r * 0.8, r * 0.5);
      }
    };
    seam([1.62, 0.1, 1.62, 0.5]);
    seam([0.72, 0.1, 0.72, 0.6]);
    seam([0.72, 0.36, 1.62, 0.32]);
    seam([-0.44, 0.44, -0.44, 1.0]);
    seam([-0.44, 0.47, -1.05, 0.44, -1.7, 0.36]);
    seam([-0.76, 0.06, -0.76, 0.46]);
    seam([0.3, 0.06, 0.3, 0.46]);
    dots([0.76, 0.33], [1.58, 0.29], 8);
    dots([-0.48, 0.5], [-1.0, 0.475], 5);
    dots([-0.735, 0.09], [-0.735, 0.42], 4);
    // Gills behind the front wheels.
    c.fillStyle = 'rgba(0,0,0,.72)';
    for (let k = 0; k < 4; k++) {
      c.save();
      c.translate(sx(0.9 - k * 0.05), sy(0.26));
      c.transform(1, 0, left ? 0.35 : -0.35, 1, 0, 0);
      c.fillRect(0, 0, S(0.018), q * 0.09);
      c.restore();
    }
    const two = SPONSOR[team.code][1];
    text(two, sx(0.5), sy(0.505), q * 0.045, size * 0.06, ink(base));
    text('CORDA', sx(-1.5), sy(0.22), q * 0.05, size * 0.05, ink(podColour(team)));
    // Years of stone chips and dust along the bottom.
    const f = c.createLinearGradient(0, sy(0.22), 0, sy(0.02));
    f.addColorStop(0, 'rgba(30,26,20,0)');
    f.addColorStop(1, 'rgba(30,26,20,.34)');
    c.fillStyle = f;
    c.fillRect(0, sy(0.22), size, sy(0.02) - sy(0.22));
  }
  c.strokeStyle = 'rgba(0,0,0,.42)';
  c.lineWidth = Math.max(1, size / 1024);
  for (const m of [1, -1]) {
    for (const p of [[0.72, 0, 0.72, 0.26 * m], [1.62, 0, 1.62, 0.16 * m], [0.3, 0.27 * m, 0.3, 0.72 * m], [-0.72, 0.2 * m, -0.72, 0.64 * m], [-0.44, 0, -0.44, 0.18 * m]]) {
      c.beginPath();
      c.moveTo(X(p[0]), Y(p[1]));
      c.lineTo(X(p[2]), Y(p[3]));
      c.stroke();
    }
    text(SPONSOR[team.code][1], X(-0.12), Y(0.52 * m), size * 0.02, size * 0.12, ink(podColour(team)), m > 0 ? Math.PI : 0);
  }

  const t = painted(new THREE.CanvasTexture(canvas));
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return squash(t);
}

const podColour = (t: Team): string => (t.livery === 'split' || t.livery === 'band' ? t.second : t.base);
const coverColour = (t: Team): string => (t.livery === 'chevron' ? t.second : t.livery === 'spear' ? t.second : t.base);
const noseColour = (t: Team): string => (t.livery === 'flash' ? t.second : t.base);
export const wingColour = (t: Team): string => (t.livery === 'plain' ? t.accent : t.livery === 'band' || t.livery === 'chevron' ? t.second : t.livery === 'split' ? t.accent : t.second);

/** Black or white, whichever reads on the colour. */
function ink(hex: string): string {
  const v = parseInt(hex.slice(1), 16);
  const l = 0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255);
  return l > 135 ? '#14151a' : '#f4f2ec';
}

type C = CanvasRenderingContext2D;
const poly = (c: C, colour: string, p: number[]): void => {
  c.fillStyle = colour;
  c.beginPath();
  for (let k = 0; k < p.length; k += 2) (k ? c.lineTo : c.moveTo).call(c, p[k], p[k + 1]);
  c.fill();
};

/**
 * What colour a team's car is at a place on it, in metres ahead of its middle, up, and to a side, facing up or not: the same
 * patches as the sheet has, without the sheet. For a car that is part of the scenery.
 */
export function coat(t: Team): (x: number, y: number, z: number, top: boolean) => string {
  const record = (draw: (c: C, t: Team) => void): [string, number[]][] => {
    const all: [string, number[]][] = [];
    let line: number[] = [];
    const pen = { fillStyle: '', beginPath: () => void (line = []), moveTo: (x: number, y: number) => void line.push(x, y), lineTo: (x: number, y: number) => void line.push(x, y), fill: () => void all.push([pen.fillStyle, line]) };
    draw(pen as unknown as C, t);
    // The last laid is on top.
    return all.reverse();
  };
  const [sides, above] = [record(side), record(plan)];
  const holds = (p: number[], x: number, y: number): boolean => {
    let within = false;
    for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) if (p[k + 1] > y !== p[j + 1] > y && x < ((p[j] - p[k]) * (y - p[k + 1])) / (p[j + 1] - p[k + 1]) + p[k]) within = !within;
    return within;
  };
  return (x, y, z, top) => (top ? above.find(([, p]) => holds(p, x, z)) : sides.find(([, p]) => holds(p, x, y)))?.[0] ?? t.base;
}

function side(c: C, t: Team): void {
  const { base, second, accent } = t;
  const wing = wingColour(t);
  if (t.livery === 'chevron') {
    // White forward, day-glo aft, meeting in teeth.
    poly(c, second, [-2.5, 0, 0.15, 0, -0.35, 0.3, 0.1, 0.3, -0.4, 0.62, -0.05, 0.62, -0.5, 1.2, -2.5, 1.2]);
    poly(c, base, [0.1, 0.1, -0.7, 0.1, -1.0, 0.42, 0.1, 0.42]);
  } else if (t.livery === 'split') {
    poly(c, second, [-2.5, 0, 0.7, 0, 0.7, 0.33, -0.6, 0.4, -2.5, 0.5]);
    poly(c, second, [2.5, 0, 2.5, 0.6, 1.885, 0.6, 1.885, 0.31, 2.02, 0]);
    poly(c, accent, [-2.5, 0.5, -0.6, 0.4, 0.7, 0.33, 1.93, 0.215, 1.92, 0.25, 0.7, 0.375, -0.6, 0.45, -2.5, 0.56]);
  } else if (t.livery === 'plain') {
    poly(c, accent, [-2.5, 0, 2.5, 0, 2.5, 0.07, -2.5, 0.09]);
    poly(c, '#f3f1ea', [-1.62, 0.56, -0.5, 0.86, -0.5, 0.885, -1.62, 0.585]);
  } else if (t.livery === 'flash') {
    poly(c, second, [2.5, 0, 0.95, 0, 0.2, 0.46, -0.3, 0.46, -0.9, 0.95, -0.55, 0.95, 0.15, 0.55, 2.5, 0.55]);
    poly(c, accent, [0.2, 0.46, -0.3, 0.46, -0.9, 0.95, -1.02, 0.95, -0.38, 0.4, 0.22, 0.4]);
  } else if (t.livery === 'band') {
    poly(c, second, [-2.5, 0, 0.7, 0, 0.7, 0.34, -2.5, 0.42]);
    poly(c, second, [2.5, 0.1, 1.5, 0.1, 1.2, 0.6, 2.5, 0.6]);
    poly(c, '#c8202a', [-2.5, 0.42, 0.7, 0.34, 0.7, 0.37, -2.5, 0.46]);
  } else {
    poly(c, second, [-2.5, 0.52, -0.2, 0.52, 2.5, 0.2, 2.5, 0.27, 0.1, 0.72, -0.4, 1.2, -2.5, 1.2]);
    poly(c, accent, [-2.5, 0.47, -0.2, 0.47, 2.5, 0.16, 2.5, 0.2, -0.2, 0.52, -2.5, 0.52]);
  }
  poly(c, wing, [-2.5, 0.29, -1.796, 0.29, -1.796, 1.2, -2.5, 1.2]);
  poly(c, wing, [2.5, 0.68, 1.6, 0.68, 1.6, 1.2, 2.5, 1.2]);
}

function plan(c: C, t: Team): void {
  const { second, accent } = t;
  const wing = wingColour(t);
  for (const m of [1, -1]) {
    if (t.livery === 'chevron') {
      poly(c, second, [-1.8, 0, 0.1, 0, -0.15, 0.2 * m, 0.1, 0.4 * m, -0.2, 0.62 * m, 0.05, 1.1 * m, -1.8, 1.1 * m]);
      poly(c, second, [1.8, 0, 1.2, 0, 1.45, 0.12 * m, 1.8, 0.12 * m]);
    } else if (t.livery === 'split') {
      poly(c, second, [-1.8, 0.42 * m, 0.8, 0.36 * m, 0.8, 1.1 * m, -1.8, 1.1 * m]);
      poly(c, accent, [-1.8, 0.37 * m, 0.8, 0.31 * m, 0.8, 0.36 * m, -1.8, 0.42 * m]);
      poly(c, second, [2.5, 0, 1.75, 0, 1.885, 0.1 * m, 1.92, 0.125 * m, 2.5, 0.125 * m]);
    } else if (t.livery === 'plain') {
      poly(c, '#f3f1ea', [0.62, 0.0, 1.9, 0, 1.9, 0.02 * m, 0.62, 0.035 * m]);
    } else if (t.livery === 'flash') {
      poly(c, second, [2.5, 0, 0.7, 0, 0.35, 0.45 * m, -0.7, 1.1 * m, 2.5, 1.1 * m]);
      poly(c, accent, [0.7, 0, 0.58, 0, 0.22, 0.45 * m, -0.9, 1.1 * m, -0.7, 1.1 * m, 0.35, 0.45 * m]);
    } else if (t.livery === 'band') {
      poly(c, second, [-1.8, 0.5 * m, 0.7, 0.42 * m, 0.7, 1.1 * m, -1.8, 1.1 * m]);
      poly(c, second, [2.5, 0, 1.45, 0, 1.25, 0.3 * m, 2.5, 0.3 * m]);
    } else {
      poly(c, second, [-1.8, 0, 2.5, 0, 2.5, 0.05 * m, 0.4, 0.2 * m, -1.8, 0.3 * m]);
      poly(c, accent, [2.5, 0.05 * m, 0.4, 0.2 * m, -1.8, 0.3 * m, -1.8, 0.36 * m, 0.4, 0.26 * m, 2.5, 0.08 * m]);
    }
    poly(c, wing, [-1.8, 0, -2.5, 0, -2.5, 0.78 * m, -1.8, 0.78 * m]);
    poly(c, wing, [2.5, 0.125 * m, 1.7, 0.125 * m, 1.7, 1.1 * m, 2.5, 1.1 * m]);
  }
}
