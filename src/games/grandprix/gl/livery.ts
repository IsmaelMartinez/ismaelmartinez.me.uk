/**
 * Paints a team's car on a canvas. The model's paint is projected into three
 * strips of one sheet: right side on the top quarter, left side below it
 * (mirrored, so lettering reads forwards on both), and the plan view on the
 * lower half with the nose to the right.
 */
import * as THREE from 'three';
import type { Team } from '../teams';

const FONT = 'italic 900 100px "Arial Black", "Helvetica Neue", Impact, sans-serif';
const SPONSOR: Record<string, [string, string]> = {
  ALB: ['TORRANO', 'HALCYON'], DID: ['KESTREL', 'NOVA'], ROS: ['OLIO SOL', 'PICO'], VER: ['SOLVANA', 'BRAVA'],
  TYR: ['MERIDIAN', 'ARGENT'], AZU: ['ELEKTRON', 'LLUNA'], EME: ['PICO', 'SOLVANA'], FAE: ['ARGENT', 'KESTREL']
};

export function paintLivery(team: Team, number: number, size: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const q = size / 4;
  const { base, second, accent } = team;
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
    text(one, X(-0.28), Y(0.24), q * 0.17, size * 0.25, pod);
    text(two, X(-0.98), Y(0.66), q * 0.11, size * 0.14, ink(coverColour(team)));
    text(String(number), X(1.28), Y(0.4), q * 0.17, size * 0.07, ink(noseColour(team)));
    // Endplates of both wings.
    c.fillStyle = accent;
    text(one, X(-2.1), Y(0.72), q * 0.07, size * 0.095, ink(wingColour(team)));
    text(two, X(2.0), Y(0.17), q * 0.055, size * 0.1, ink(wingColour(team)));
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
  const [one] = SPONSOR[team.code];
  // The rear wing reads from behind, the front wing from ahead.
  text(one, X(-2.0), Y(0), size * 0.028, size * 0.17, wing, Math.PI / 2);
  text(one.slice(0, 5), X(2.2), Y(0.44), size * 0.022, size * 0.08, wing, -Math.PI / 2);
  text(one.slice(0, 5), X(2.2), Y(-0.44), size * 0.022, size * 0.08, wing, -Math.PI / 2);
  text(String(number), X(1.55), Y(0), size * 0.034, size * 0.05, ink(noseColour(team)), -Math.PI / 2);

  const t = new THREE.CanvasTexture(canvas);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const podColour = (t: Team): string => (t.livery === 'split' || t.livery === 'band' ? t.second : t.base);
const coverColour = (t: Team): string => (t.livery === 'chevron' ? t.second : t.livery === 'spear' ? t.second : t.base);
const noseColour = (t: Team): string => (t.livery === 'flash' ? t.second : t.base);
const wingColour = (t: Team): string => (t.livery === 'plain' ? t.accent : t.livery === 'band' || t.livery === 'chevron' ? t.second : t.livery === 'split' ? t.accent : t.second);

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

function side(c: C, t: Team): void {
  const { base, second, accent } = t;
  const wing = wingColour(t);
  if (t.livery === 'chevron') {
    // White forward, day-glo aft, meeting in teeth.
    poly(c, second, [-2.5, 0, 0.15, 0, -0.35, 0.3, 0.1, 0.3, -0.4, 0.62, -0.05, 0.62, -0.5, 1.2, -2.5, 1.2]);
    poly(c, base, [0.1, 0.1, -0.7, 0.1, -1.0, 0.42, 0.1, 0.42]);
  } else if (t.livery === 'split') {
    poly(c, second, [-2.5, 0, 0.7, 0, 0.7, 0.33, -0.6, 0.4, -2.5, 0.5]);
    poly(c, accent, [-2.5, 0.5, -0.6, 0.4, 0.7, 0.33, 2.5, 0.2, 2.5, 0.235, 0.7, 0.375, -0.6, 0.45, -2.5, 0.56]);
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
  poly(c, wing, [-2.5, 0.26, -1.79, 0.26, -1.79, 1.2, -2.5, 1.2]);
  poly(c, wing, [2.5, 0, 1.66, 0, 1.66, 0.22, 2.5, 0.22]);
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
      poly(c, second, [2.5, 0, 1.75, 0, 2.05, 0.2 * m, 2.5, 0.2 * m]);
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
    poly(c, wing, [-1.72, 0, -2.5, 0, -2.5, 1.1 * m, -1.72, 1.1 * m]);
    poly(c, wing, [2.5, 0.13 * m, 1.74, 0.2 * m, 1.74, 1.1 * m, 2.5, 1.1 * m]);
  }
}
