/** The painted boards round the circuit: invented brands only, drawn once to one sheet. */
import * as THREE from 'three';
import { painted } from './slim';

/** Sheet layout: 16 strips of 8:1 (two columns), then 8 hoardings of 4:1, the last of them split into four signs. */
export const STRIPS = 14;
export const STRIP_START = 14;
export const HOARDINGS = 7;

const FONT = '"Arial Black", "Helvetica Neue", Impact, sans-serif';

const BRANDS: { text: string; back: string; ink: string; style?: string; mark?: 'disc' | 'bars' | 'chevron' | 'wave' }[] = [
  { text: 'TORRANO', back: '#c8141a', ink: '#ffffff', mark: 'chevron' },
  { text: 'OLIO SOL', back: '#f4c414', ink: '#16181d', mark: 'disc' },
  { text: 'KESTREL', back: '#0f2d6b', ink: '#ffffff', mark: 'wave' },
  { text: 'NOVA CLIMA', back: '#f3f1ea', ink: '#0a7a53', mark: 'bars' },
  { text: 'MERIDIAN', back: '#15161a', ink: '#f0c419', mark: 'disc' },
  { text: 'HALCYON', back: '#1a63c4', ink: '#ffffff', mark: 'wave' },
  { text: 'BRAVA', back: '#f3f1ea', ink: '#c8141a', mark: 'chevron' },
  { text: 'ELEKTRON', back: '#e4531c', ink: '#ffffff', mark: 'bars' },
  { text: 'PICO', back: '#0a7a53', ink: '#f6e04b', mark: 'disc' },
  { text: 'ARGENT', back: '#c9ccd2', ink: '#1a1c22', mark: 'bars' },
  { text: 'SOLVANA', back: '#f3f1ea', ink: '#1a4fb5', mark: 'wave' },
  { text: 'CAFÉ LLUNA', back: '#3a1d12', ink: '#f2e3c6', mark: 'disc' },
  { text: 'TORRANO', back: '#f3f1ea', ink: '#c8141a', mark: 'chevron' },
  { text: 'KESTREL', back: '#f4c414', ink: '#0f2d6b', mark: 'wave' }
];

function paint(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, b: (typeof BRANDS)[number]): void {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.fillStyle = b.back;
  c.fillRect(x, y, w, h);
  c.fillStyle = b.ink;
  c.strokeStyle = b.ink;
  const m = y + h / 2;
  const r = h * 0.3;
  const mx = x + h * 0.75;
  if (b.mark === 'disc') {
    c.beginPath();
    c.arc(mx, m, r, 0, 7);
    c.fill();
    c.fillStyle = b.back;
    c.beginPath();
    c.arc(mx + r * 0.32, m - r * 0.2, r * 0.62, 0, 7);
    c.fill();
  } else if (b.mark === 'bars') {
    for (let k = 0; k < 4; k++) c.fillRect(mx - r + k * r * 0.56, m - r + k * r * 0.25, r * 0.34, r * 2 - k * r * 0.25);
  } else if (b.mark === 'chevron') {
    for (let k = 0; k < 2; k++) {
      const q = mx - r + k * r * 0.95;
      c.beginPath();
      c.moveTo(q, m - r);
      c.lineTo(q + r * 0.55, m - r);
      c.lineTo(q + r * 1.2, m);
      c.lineTo(q + r * 0.55, m + r);
      c.lineTo(q, m + r);
      c.lineTo(q + r * 0.65, m);
      c.fill();
    }
  } else {
    c.lineWidth = r * 0.42;
    c.lineCap = 'round';
    for (const o of [-0.45, 0.35]) {
      c.beginPath();
      c.moveTo(mx - r, m + (o + 0.25) * r);
      c.bezierCurveTo(mx - r * 0.3, m + (o - 1) * r, mx + r * 0.3, m + (o + 1.1) * r, mx + r, m + (o - 0.25) * r);
      c.stroke();
    }
  }
  c.fillStyle = b.ink;
  c.font = `italic 900 ${Math.round(h * 0.74)}px ${FONT}`;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  const left = x + h * 1.35;
  const room = w - h * 1.7;
  c.translate(left + room / 2, m + h * 0.04);
  c.scale(Math.min(1.25, room / c.measureText(b.text).width), 1);
  c.fillText(b.text, 0, 0);
  c.restore();
}

export function createBoards(title: string): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#e8e6e0';
  c.fillRect(0, 0, 2048, 2048);
  BRANDS.forEach((b, k) => paint(c, (k % 2) * 1024, (k >> 1) * 128, 1024, 128, b));
  // The start gantry and the chequered strip.
  c.fillStyle = '#101218';
  c.fillRect(0, 7 * 128, 1024, 128);
  c.fillStyle = '#ffffff';
  c.font = `italic 900 84px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.save();
  c.translate(512, 7 * 128 + 68);
  c.scale(Math.min(1.1, 940 / c.measureText(title).width), 1);
  c.fillText(title, 0, 0);
  c.restore();
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < 4; j++) {
      c.fillStyle = (i + j) % 2 ? '#111' : '#f2f2ee';
      c.fillRect(1024 + i * 32, 7 * 128 + j * 32, 32, 32);
    }
  }
  for (let k = 0; k < HOARDINGS; k++) paint(c, (k % 2) * 1024, 1024 + (k >> 1) * 256, 1024, 256, BRANDS[(k * 5 + 1) % 12]);
  ['150', '100', '50', 'P'].forEach((s, k) => {
    const x = 1024 + k * 256;
    const y = 1024 + 3 * 256;
    c.fillStyle = k === 3 ? '#1246a8' : '#f4f3ee';
    c.fillRect(x, y, 256, 256);
    c.fillStyle = k === 3 ? '#fff' : '#111';
    c.font = `900 ${s.length > 2 ? 118 : 160}px ${FONT}`;
    c.fillText(s, x + 128, y + 138);
  });
  const t = painted(new THREE.CanvasTexture(canvas));
  t.flipY = false;
  return t;
}

/** u0, v0 (top), u1, v1 (bottom) of a strip, a hoarding or a sign. */
export const stripUv = (k: number): number[] => [(k % 2) / 2 + 0.002, (k >> 1) / 16 + 0.002, (k % 2) / 2 + 0.498, ((k >> 1) + 1) / 16 - 0.002];
export const hoardingUv = (k: number): number[] => [(k % 2) / 2 + 0.002, 0.5 + (k >> 1) / 8 + 0.002, (k % 2) / 2 + 0.498, 0.5 + ((k >> 1) + 1) / 8 - 0.002];
export const signUv = (k: number): number[] => [0.5 + k / 8 + 0.002, 0.877, 0.5 + (k + 1) / 8 - 0.002, 0.998];

/** Catch fencing: a wire mesh with a tension cable, 2 m to the tile. */
export function createFence(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.clearRect(0, 0, 256, 256);
  c.strokeStyle = 'rgba(178,184,190,0.85)';
  c.lineWidth = 2.2;
  for (let k = -16; k <= 32; k++) {
    c.beginPath();
    c.moveTo(k * 16, 0);
    c.lineTo(k * 16 + 256, 256);
    c.moveTo(k * 16, 0);
    c.lineTo(k * 16 - 256, 256);
    c.stroke();
  }
  c.lineWidth = 5;
  c.strokeStyle = 'rgba(200,204,208,1)';
  c.beginPath();
  c.moveTo(0, 6);
  c.lineTo(256, 6);
  c.stroke();
  const t = painted(new THREE.CanvasTexture(canvas));
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
