/** The painted boards round the circuit: invented brands only, drawn once to one sheet. */
import * as THREE from 'three';
import { painted } from './slim';

/** Sheet layout, 2048 wide: 16 strips of 8:1 (two columns), 8 hoardings of 4:1, the last of them split into four signs, and below those what is flat in the garages. */
const [WIDE, TALL] = [2048, 2560];
/** How much of the sheet the boards have; the rest is the garages'. */
const PART = 2048 / TALL;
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

/** `name` is the circuit's, as its own pit building has it: in `ink` on `back`. */
export function createBoards(title: string, name = '', back = '#a3150f', ink = '#f1efe8'): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = TALL;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#e8e6e0';
  c.fillRect(0, 0, WIDE, 2048);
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
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  workshop(c, name, back, ink);
  const t = painted(new THREE.CanvasTexture(canvas));
  t.flipY = false;
  return t;
}

/** What hangs flat in the garages, as places on the sheet in pixels: across, down, width and height. */
const FLAT = {
  tools: [0, 2048, 1024, 336], name: [0, 2384, 1024, 176], times: [1024, 2048, 256, 192], traces: [1280, 2048, 256, 192], lap: [1536, 2048, 256, 192],
  list: [1792, 2048, 128, 192], clock: [1920, 2048, 128, 128], cross: [1920, 2176, 64, 64], hazard: [1984, 2176, 64, 64], chest: [1024, 2240, 256, 192], stores: [1280, 2240, 768, 192], drawers: [1024, 2432, 256, 128], locker: [1280, 2432, 256, 128], spares: [1536, 2432, 512, 128]
} as const;
export type Flat = keyof typeof FLAT;

/** Tools on their painted shadows, screens, a clock, chests of drawers and shelves of boxes: a picture costs one quad where the things cost a hundred. */
function workshop(c: CanvasRenderingContext2D, name: string, back: string, ink: string): void {
  const on = (what: Flat, draw: (w: number, h: number) => void): void => {
    const [x, y, w, h] = FLAT[what];
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    draw(w, h);
    c.restore();
  };
  const fill = (ink_: string, x: number, y: number, w: number, h: number): void => {
    c.fillStyle = ink_;
    c.fillRect(x, y, w, h);
  };
  const [STEEL, SHADE, RED, PALE] = ['#c3c8cc', '#7b8287', '#c22a1d', '#d9d4c2'];
  on('tools', (w, h) => {
    fill('#22302c', 0, 0, w, h);
    c.strokeStyle = '#c9c3ae';
    c.lineWidth = 6;
    c.strokeRect(5, 5, w - 10, h - 10);
    /** The outline first, as it is painted on the board, and over it the tool, unless somebody has it. */
    const hang = (x: number, y: number, turn: number, shape: (line: boolean) => void, gone = false): void => {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.lineJoin = c.lineCap = 'round';
      c.strokeStyle = PALE;
      c.lineWidth = 9;
      shape(true);
      if (!gone) shape(false);
      else {
        c.fillStyle = '#22302c';
        c.strokeStyle = '#22302c';
        c.lineWidth = 2;
        shape(false);
      }
      c.restore();
      if (gone) return;
      fill('#0d1211', x - 3, y - 6, 6, 6);
    };
    let part: (line: boolean, ink_: string, path: () => void) => void = () => {};
    const parts = (gone: boolean): void => {
      part = (line, ink_, path) => {
        c.beginPath();
        path();
        if (line) c.stroke();
        else {
          if (!gone) c.fillStyle = ink_;
          c.fill('evenodd');
        }
      };
    };
    const spanner = (long: number) => (line: boolean): void => {
      const r = 9 + long * 0.075;
      part(line, STEEL, () => {
        c.rect(-r * 0.42, r, r * 0.84, long - r * 2);
        c.moveTo(r, r * 0.7);
        c.arc(0, r * 0.7, r, 0, 7);
        c.moveTo(r * 0.55, r * 0.7);
        c.arc(0, r * 0.7, r * 0.5, 0, 7);
        c.moveTo(r, long - r * 0.7);
        c.arc(0, long - r * 0.7, r, 0, 7);
        c.moveTo(r * 0.55, long - r * 0.7);
        c.arc(0, long - r * 0.7, r * 0.5, 0, 7);
      });
    };
    // Ring spanners in falling sizes, and one of them out.
    for (let k = 0; k < 9; k++) {
      parts(k === 6);
      hang(48 + k * 44 - k * k * 0.9, 30, 0, spanner(205 - k * 15), k === 6);
    }
    parts(false);
    // Hammers.
    for (const [x, long, head] of [[440, 180, '#5d6469'], [506, 150, RED]] as const) hang(x, 34, 0, line => {
      part(line, '#a9793f', () => c.rect(-6, 16, 12, long));
      part(line, head, () => c.roundRect(-27, 0, 54, 26, 6));
    });
    // Pliers and cutters.
    for (const [x, grip] of [[570, RED], [628, '#d8a51a']] as const) hang(x, 30, 0, line => {
      part(line, SHADE, () => {
        c.moveTo(-6, 0);
        c.lineTo(6, 0);
        c.lineTo(17, 52);
        c.lineTo(-17, 52);
      });
      part(line, grip, () => {
        c.moveTo(-14, 52);
        c.quadraticCurveTo(-32, 100, -18, 158);
        c.lineTo(-7, 158);
        c.quadraticCurveTo(-15, 100, 0, 60);
        c.quadraticCurveTo(15, 100, 7, 158);
        c.lineTo(18, 158);
        c.quadraticCurveTo(32, 100, 14, 52);
      });
    });
    // Screwdrivers.
    for (let k = 0; k < 6; k++) hang(686 + k * 34, 34, 0, line => {
      part(line, k % 2 ? '#e0b41f' : RED, () => c.roundRect(-9, 0, 18, 58 - k * 3, 7));
      part(line, STEEL, () => c.rect(-3.5, 56 - k * 3, 7, 88 - k * 9));
    });
    // A roll of tape, and a hacksaw.
    hang(948, 38, 0, line => part(line, '#8f9599', () => {
      c.arc(0, 44, 40, 0, 7);
      c.moveTo(20, 44);
      c.arc(0, 44, 20, 0, 7);
    }));
    hang(870, 226, 0, line => {
      part(line, SHADE, () => {
        c.rect(-110, 0, 190, 9);
        c.rect(-110, 0, 9, 62);
        c.rect(71, 0, 9, 62);
      });
      part(line, STEEL, () => c.rect(-106, 54, 184, 7));
      part(line, RED, () => c.roundRect(78, 4, 30, 72, 8));
    });
    // The torque wrench, as long as an arm.
    hang(70, 286, 0, line => {
      part(line, STEEL, () => c.rect(20, -9, 380, 18));
      part(line, '#4d5459', () => c.arc(8, 0, 25, 0, 7));
      part(line, RED, () => c.roundRect(390, -15, 150, 30, 9));
      part(line, STEEL, () => c.rect(376, -13, 12, 26));
    });
    hang(640, 244, 0, line => {
      part(line, SHADE, () => c.roundRect(-14, 0, 28, 74, 6));
      part(line, STEEL, () => c.roundRect(-24, -4, 48, 22, 6));
    });
  });
  on('name', (w, h) => {
    fill(back, 0, 0, w, h);
    fill(ink, 0, 8, w, 6);
    fill(ink, 0, h - 14, w, 6);
    c.fillStyle = ink;
    c.font = `900 120px ${FONT}`;
    c.translate(w / 2, h / 2 + 6);
    c.scale(Math.min(1.15, (w - 80) / (c.measureText(name).width || 1)), 1);
    c.fillText(name, 0, 0);
  });
  // Three things there are to see on a screen of the time.
  on('times', (w, h) => {
    fill('#04080c', 0, 0, w, h);
    fill('#1c4a86', 0, 0, w, 24);
    fill('#dfe6e4', 10, 7, 70, 10);
    for (let k = 0; k < 9; k++) {
      const y = 34 + k * 17;
      const hue = ['#ffffff', '#ffe14a', '#58e08c', '#ffe14a', '#6fd8ff'][(k * 3) % 5];
      fill('#ffffff', 10, y, 14, 10);
      fill(hue, 36, y, 52 + ((k * 23) % 34), 10);
      fill(hue, 142, y, 58, 10);
      fill(k % 4 === 1 ? '#ff5a4a' : '#58e08c', 214, y, 30, 10);
    }
  });
  on('traces', (w, h) => {
    fill('#03100a', 0, 0, w, h);
    c.strokeStyle = '#0f4a2c';
    c.lineWidth = 2;
    for (let k = 1; k < 8; k++) {
      c.beginPath();
      c.moveTo(k * 32, 0);
      c.lineTo(k * 32, h);
      c.moveTo(0, k * 24);
      c.lineTo(w, k * 24);
      c.stroke();
    }
    c.lineWidth = 5;
    for (const [q, line] of [[0, '#5cf08e'], [1, '#ffd23e'], [2, '#57c8ff']] as const) {
      c.strokeStyle = line;
      c.beginPath();
      for (let x = 0; x <= w; x += 6) c.lineTo(x, 36 + q * 56 + 20 * Math.sin(x * 0.047 + q * 2) * Math.sin(x * 0.021 + q) + ((x * 7 + q * 40) % 90 < 12 ? 14 : 0));
      c.stroke();
    }
  });
  on('lap', (w, h) => {
    fill('#0a0706', 0, 0, w, h);
    fill('#d98a1e', 0, 0, w, 24);
    c.strokeStyle = '#e8e4d8';
    c.lineWidth = 7;
    c.lineJoin = 'round';
    c.beginPath();
    for (const [x, y] of [[40, 150], [34, 80], [70, 52], [112, 78], [140, 46], [204, 58], [212, 104], [160, 118], [150, 160], [84, 164]]) c.lineTo(x, y);
    c.closePath();
    c.stroke();
    for (const [x, y, dot] of [[34, 84, '#ff4636'], [146, 48, '#ffd23e'], [204, 108, '#5cf08e'], [96, 164, '#57c8ff']] as const) {
      c.fillStyle = dot;
      c.beginPath();
      c.arc(x, y, 10, 0, 7);
      c.fill();
    }
  });
  on('list', (w, h) => {
    fill('#e9e6da', 0, 0, w, h);
    fill('#2a2d33', 38, 0, 52, 14);
    fill('#2a2d33', 14, 24, 80, 10);
    for (let k = 0; k < 9; k++) {
      fill('#5a5f66', 14, 46 + k * 15, 26, 6);
      fill(k === 4 ? '#b3241b' : '#5a5f66', 50, 46 + k * 15, 40 + ((k * 17) % 24), 6);
    }
  });
  on('clock', (w, h) => {
    fill('#0b0c0e', 0, 0, w, h);
    c.fillStyle = '#eceae0';
    c.beginPath();
    c.arc(64, 64, 55, 0, 7);
    c.fill();
    c.fillStyle = '#15171a';
    for (let k = 0; k < 12; k++) {
      c.save();
      c.translate(64, 64);
      c.rotate((k * Math.PI) / 6);
      c.fillRect(-3, -50, 6, k % 3 ? 9 : 17);
      c.restore();
    }
    // Twenty to three: a race is on.
    for (const [turn, long, wide] of [[(2.67 * Math.PI) / 6, 30, 8], [(40 * Math.PI) / 30, 44, 6]]) {
      c.save();
      c.translate(64, 64);
      c.rotate(turn);
      c.fillRect(-wide / 2, -long, wide, long + 6);
      c.restore();
    }
  });
  on('cross', (w, h) => {
    fill('#eceae0', 0, 0, w, h);
    fill(RED, 24, 8, 16, 48);
    fill(RED, 8, 24, 48, 16);
  });
  on('hazard', (w, h) => {
    fill('#e2b21c', 0, 0, w, h);
    c.fillStyle = '#17181b';
    for (let k = -1; k < 3; k++) {
      c.beginPath();
      for (const [x, y] of [[k * 32, h], [k * 32 + 16, h], [k * 32 + 48, 0], [k * 32 + 32, 0]]) c.lineTo(x, y);
      c.fill();
    }
  });
  /** A front of drawers, each with its handle and the dark gap under it. */
  const drawers = (w: number, h: number, paint_: string, rows: number[], across: number): void => {
    fill(paint_, 0, 0, w, h);
    const all = rows.reduce((a, b) => a + b, 0);
    let y = 0;
    for (const r of rows) {
      const tall = (r / all) * h;
      for (let k = 0; k < across; k++) {
        const x = (k * w) / across;
        fill('rgba(0,0,0,.55)', x, y + tall - 5, w / across, 5);
        fill('rgba(0,0,0,.4)', x, y, 4, tall);
        fill('rgba(255,255,255,.16)', x + 4, y, w / across - 4, 4);
        fill('#cdd1d3', x + 16, y + 9, w / across - 28, 7);
        fill('rgba(0,0,0,.45)', x + 16, y + 16, w / across - 28, 4);
      }
      y += tall;
    }
  };
  on('chest', (w, h) => drawers(w, h, '#a81d14', [1, 1, 1, 1.5, 2], 2));
  on('drawers', (w, h) => drawers(w, h, '#8d9296', [1, 1, 1.4], 1));
  on('locker', (w, h) => {
    fill('#6f767b', 0, 0, w, h);
    for (let k = 0; k < 4; k++) {
      fill('#23272a', k * 64, 0, 5, h);
      for (let q = 0; q < 4; q++) fill('#3b4144', k * 64 + 18, 14 + q * 8, 32, 4);
      fill('#d5d8da', k * 64 + 50, 62, 6, 16);
    }
  });
  /** Shelves with what stands on them; between things it is dark. */
  const shelf = (w: number, y: number, tall: number, seed: number, paints: string[]): void => {
    fill('#17191b', 0, y, w, tall);
    let x = 6;
    for (let k = 0; x < w - 30; k++) {
      const v = Math.abs(Math.sin(k * 12.9 + seed) * 43758.5) % 1;
      const wide = Math.min(w - 8 - x, 34 + v * 66);
      const high = tall * (0.5 + 0.4 * ((v * 7.3) % 1));
      const paint_ = paints[(k + seed) % paints.length];
      fill(paint_, x, y + tall - high, wide, high);
      fill('rgba(255,255,255,.16)', x, y + tall - high, wide, 4);
      fill('rgba(0,0,0,.35)', x + wide - 5, y + tall - high, 5, high);
      if (wide > 48) {
        fill('#e8e5da', x + wide * 0.22, y + tall - high * 0.68, wide * 0.5, high * 0.3);
        fill('#33373b', x + wide * 0.28, y + tall - high * 0.58, wide * 0.34, 4);
      }
      x += wide + 4 + ((v * 31) % 14);
    }
  };
  on('stores', w => {
    const paints = ['#7c6a4a', '#5d6468', '#20457e', '#8b1d15', '#3a3e42', '#a88b52', '#c9c5b6'];
    for (const [k, y] of [0, 98].entries()) {
      shelf(w, y, 86, k * 3 + 1, paints);
      fill('#9aa0a3', 0, y + 86, w, 8);
    }
  });
  on('spares', (w, h) => shelf(w, 0, h, 5, ['#3c4145', '#b9bcbd', '#7d1a13', '#51585c', '#c49a26', '#2a2d30']));
}

/** u0, v0 (top), u1, v1 (bottom) of a strip, a hoarding or a sign. */
const down = ([u0, v0, u1, v1]: number[]): number[] => [u0, v0 * PART, u1, v1 * PART];
export const stripUv = (k: number): number[] => down([(k % 2) / 2 + 0.002, (k >> 1) / 16 + 0.002, (k % 2) / 2 + 0.498, ((k >> 1) + 1) / 16 - 0.002]);
export const hoardingUv = (k: number): number[] => down([(k % 2) / 2 + 0.002, 0.5 + (k >> 1) / 8 + 0.002, (k % 2) / 2 + 0.498, 0.5 + ((k >> 1) + 1) / 8 - 0.002]);
export const signUv = (k: number): number[] => down([0.5 + k / 8 + 0.002, 0.877, 0.5 + (k + 1) / 8 - 0.002, 0.998]);
export const flatUv = (what: Flat): number[] => {
  const [x, y, w, h] = FLAT[what];
  return [(x + 1.5) / WIDE, (y + 1.5) / TALL, (x + w - 1.5) / WIDE, (y + h - 1.5) / TALL];
};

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
