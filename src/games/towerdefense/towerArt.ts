/**
 * The three arcane batteries. Each is a baked piece of stonework per level,
 * with what burns, turns or floats on it drawn live: the storm spire is tall
 * and thin, the bombard squat and battlemented, the frost shrine a heap of
 * rock split by ice, so the three are told apart by outline alone.
 */
import { hash01 } from '../engine';
import type { TowerKind } from './towers';
import { BLACK_STONE, FIELD_STONE, castShadow, drum, lancet, parapet, type Stone } from './landmarks';
import { INK, TAU, light, mix, oval, poly, rgba, sprite, type Ctx, type Sprite } from './paint';

const at = (level: number) => Math.max(1, Math.min(3, level)) - 1;
const SPIRE = [21, 28, 35];
const DRUM = [12, 16, 20];
const ICE = [21, 27, 33];

/** How far over its tile's middle a battery fires from. */
export function muzzleLift(kind: TowerKind, level: number): number {
  const i = at(level);
  return kind === 'bolt' ? SPIRE[i] + 11.4 : kind === 'blast' ? DRUM[i] + 11 : 6 + ICE[i] * 0.72;
}

const WARM_STONE: Stone = { dark: '#33303c', mid: '#6b6266', lit: '#b9aca4', moss: 0.1 };

/** A paved round of ground, so every battery stands on something. */
function footing(c: Ctx, r: number, stone: Stone, seed: number) {
  c.fillStyle = 'rgba(6, 14, 20, 0.5)';
  oval(c, -1, 1.2, r + 2.6, (r + 2.6) * 0.5);
  for (let ring = 0; ring < 2; ring++) {
    const n = 15 - ring * 3;
    const rr = r - ring * 3;
    for (let i = 0; i < n; i++) {
      const a = ((i + hash01(ring, seed)) / n) * TAU;
      const tone = mix(stone.dark, stone.lit, 0.35 + hash01(i + ring * 20, seed + 1) * 0.3 + Math.cos(a) * 0.12);
      c.fillStyle = INK;
      oval(c, Math.cos(a) * rr, Math.sin(a) * rr * 0.5 + 0.6, 2.9, 1.7);
      c.fillStyle = tone;
      oval(c, Math.cos(a) * rr, Math.sin(a) * rr * 0.5, 2.5, 1.35);
    }
  }
}

/** Metal hoops, one for every level, which is how a battery shows its rank. */
function hoops(c: Ctx, level: number, y0: number, gap: number, r: (y: number) => number, metal: string) {
  for (let i = 0; i < level; i++) {
    const y = y0 - i * gap;
    const w = r(y) + 0.25;
    const band = (dy: number, color: string, width: number) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.ellipse(0, y + dy, w, w * 0.5, 0, 0.02, Math.PI - 0.02);
      c.stroke();
    };
    band(0.3, INK, 2.6);
    band(0, metal, 1.5);
    c.strokeStyle = mix(metal, '#ffffff', 0.65);
    c.lineWidth = 0.6;
    c.beginPath();
    c.ellipse(0, y - 0.4, w, w * 0.5, 0, 0.15, 1.1);
    c.stroke();
  }
}

function spire(level: number): Sprite {
  const high = SPIRE[at(level)];
  return sprite(48, 74, 22, 64, c => {
    footing(c, 11.5, FIELD_STONE, 701);
    drum(c, 0, -5, 10, 8.6, FIELD_STONE, 702, 2.6);
    const taper = (y: number) => 7.6 + ((y + 5) / (high - 5)) * 2.2;
    drum(c, -5, -high, 7.6, 5.4, FIELD_STONE, 703 + level, 3.1);
    lancet(c, 2.6, -9, 2.2, 5.4, '#ffc24d', 0.2);
    if (level > 1) lancet(c, -1.4, -high * 0.56, 1.9, 4.6, '#ffb23e');
    hoops(c, level, -high + 3.4, 3, taper, '#d08a2e');
    drum(c, -high, -high - 3.4, 5.6, 8, FIELD_STONE, 710, 1.8);
    c.fillStyle = '#20283c';
    oval(c, 0, -high - 3.4, 8, 4);
    c.fillStyle = '#6a5636';
    oval(c, 0.3, -high - 3.6, 6.4, 3);
  });
}

/** The claw round the storm: four brass prongs, the far pair behind the orb. */
function prongs(c: Ctx, y: number, near: boolean, level: number) {
  for (const s of near ? [-0.72, 0.72] : [-0.4, 0.4]) {
    const r = 7.2;
    const x0 = s * r;
    const y0 = y - 3.4 + (near ? 2 : -1.6);
    const tall = 13 + level * 1.6;
    for (const [w, color] of [[2.6, INK], [1.4, near ? '#c98c36' : '#77562c'], [0.45, near ? '#ffe2a0' : '#a8803e']] as const) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x0, y0);
      c.bezierCurveTo(x0 + Math.sign(s) * 5, y0 - tall * 0.4, x0 + Math.sign(s) * 4.5, y0 - tall * 0.75, x0 * 0.35, y0 - tall);
      c.stroke();
    }
  }
}
const claws = [1, 2, 3].map(level => [
  sprite(32, 32, 16, 24, c => prongs(c, 0, false, level)),
  sprite(32, 32, 16, 24, c => prongs(c, 0, true, level))
]);

function redoubt(level: number): Sprite {
  const high = DRUM[at(level)];
  return sprite(52, 60, 26, 48, c => {
    footing(c, 14, WARM_STONE, 721);
    // Buttresses at the quarters, then the drum itself.
    for (const s of [-1, 1]) {
      c.fillStyle = INK;
      poly(c, [[s * 8, 7], [s * 15.6, 4], [s * 12.6, -high + 1], [s * 9, -high + 1]]);
      c.fill();
      c.fillStyle = s > 0 ? '#a0948f' : '#3c3844';
      poly(c, [[s * 9, 6], [s * 14.6, 3.6], [s * 12, -high + 2], [s * 9.4, -high + 2]]);
      c.fill();
    }
    drum(c, 1, -high, 13, 11.4, WARM_STONE, 723 + level, 3.6);
    c.fillStyle = INK;
    c.beginPath();
    c.moveTo(-3.4, 7);
    c.lineTo(-3.4, 1.4);
    c.quadraticCurveTo(0, -3.4, 3.4, 1.4);
    c.lineTo(3.4, 7);
    c.fill();
    c.fillStyle = '#5b3a2a';
    c.beginPath();
    c.moveTo(-2.5, 6.8);
    c.lineTo(-2.5, 1.7);
    c.quadraticCurveTo(0, -2.2, 2.5, 1.7);
    c.lineTo(2.5, 6.8);
    c.fill();
    c.fillStyle = '#2a1a18';
    for (const x of [-0.9, 0.9]) c.fillRect(x - 0.15, 0.4, 0.4, 6.4);
    hoops(c, level, -high + 3.6, 3.2, y => 13 + (y / high) * 1.6, '#b5394d');
    drum(c, -high, -high - 3.4, 11.6, 14, WARM_STONE, 731, 1.8);
    parapet(c, -high - 3.4, 14, WARM_STONE, 10, 3.6).back();
  });
}
const rampart = [1, 2, 3].map(level =>
  sprite(36, 24, 18, 12, c => {
    void level;
    parapet(c, 0, 14, WARM_STONE, 10, 3.6, false).front();
  })
);

/** A mortar seen from any side: a fat bronze tube on a turning carriage. */
function mortar(c: Ctx, x: number, y: number, aim: number, kick: number, size: number, hot: number) {
  const ax = Math.cos(aim);
  const ay = Math.sin(aim) * 0.5;
  const long = (8.4 - kick * 2.6) * size;
  const tilt = 0.74;
  const [mx, my] = [x + ax * long * tilt, y + ay * long * tilt - long * 0.78];
  const [bx, by] = [x - ax * 2.2 * size, y - ay * 2.2 * size - 0.6];
  c.fillStyle = INK;
  oval(c, x, y + 0.6, 6.4 * size, 3.5 * size);
  c.fillStyle = '#4b3530';
  oval(c, x, y, 5.6 * size, 2.9 * size);
  c.lineCap = 'round';
  const barrel = (w0: number, color: string, shift: number) => {
    const nx = -(my - by);
    const ny = mx - bx;
    const l = Math.hypot(nx, ny) || 1;
    const [ux, uy] = [nx / l, ny / l];
    const side = ux > 0 ? shift : -shift;
    c.fillStyle = color;
    poly(c, [
      [bx + ux * (w0 * 0.86 + side), by + uy * (w0 * 0.86 + side)],
      [mx + ux * (w0 + side), my + uy * (w0 + side)],
      [mx - ux * (w0 - side), my - uy * (w0 - side)],
      [bx - ux * (w0 * 0.86 - side), by - uy * (w0 * 0.86 - side)]
    ]);
    c.fill();
    oval(c, bx, by, w0 * 0.9, w0 * 0.82);
  };
  const w = 3.7 * size;
  barrel(w + 0.8, INK, 0);
  barrel(w, '#7b2f3b', 0);
  barrel(w * 0.42, '#d5636c', w * 0.38);
  // The mouth, on the near end: a rim, the bore, and what glows down it.
  const dip = 0.55 + 0.3 * (1 - Math.abs(ax));
  c.fillStyle = INK;
  oval(c, mx, my, w * 1.34, w * 1.34 * dip);
  c.fillStyle = '#e08a86';
  oval(c, mx, my, w * 1.16, w * 1.16 * dip);
  c.fillStyle = '#8f3c46';
  oval(c, mx - 0.3, my + 0.3, w * 1.02, w * 1.02 * dip);
  c.fillStyle = '#160b12';
  oval(c, mx, my, w * 0.78, w * 0.78 * dip);
  if (hot > 0) light(c, mx, my, w * 1.5, w * 1.2, '#ff8a4a', hot);
}

/** One splinter of ice standing at a lean: a lit face, a dark face, an edge. */
function splinter(c: Ctx, x: number, y: number, high: number, wide: number, lean: number, bright: number) {
  const tx = x + lean * high;
  const ty = y - high;
  const sx = x + lean * high * 0.72;
  const sy = y - high * 0.72;
  c.fillStyle = INK;
  poly(c, [[x - wide - 0.8, y + 0.8], [sx - wide * 0.8 - 0.8, sy], [tx, ty - 1.4], [sx + wide * 0.8 + 0.8, sy], [x + wide + 0.8, y + 0.8]]);
  c.fill();
  c.fillStyle = mix('#1d5e93', '#3f9bd6', bright);
  poly(c, [[x - wide, y], [sx - wide * 0.8, sy], [tx, ty], [sx + wide * 0.1, sy + 1], [x + wide * 0.15, y + 1]]);
  c.fill();
  c.fillStyle = mix('#6cc3ee', '#d8f5ff', bright);
  poly(c, [[x + wide * 0.15, y + 1], [sx + wide * 0.1, sy + 1], [tx, ty], [sx + wide * 0.8, sy], [x + wide, y]]);
  c.fill();
  c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  c.lineWidth = 0.5;
  c.beginPath();
  c.moveTo(x + wide * 0.15, y);
  c.lineTo(sx + wide * 0.1, sy + 1);
  c.lineTo(tx, ty);
  c.moveTo(sx + wide * 0.1, sy + 1);
  c.lineTo(sx + wide * 0.8, sy);
  c.stroke();
  // Flaws caught inside it.
  c.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  c.beginPath();
  c.moveTo(x - wide * 0.5, y - high * 0.2);
  c.lineTo(x + lean * high * 0.4 - wide * 0.1, y - high * 0.42);
  c.stroke();
}

function shrine(level: number): Sprite {
  const high = ICE[at(level)];
  return sprite(52, 62, 26, 50, c => {
    footing(c, 13, BLACK_STONE, 741);
    // Rime spread over the ground round it.
    c.fillStyle = 'rgba(190, 232, 255, 0.32)';
    for (let i = 0; i < 16; i++) {
      const a = hash01(i, 742) * TAU;
      oval(c, Math.cos(a) * (12 + hash01(i, 743) * 4), Math.sin(a) * (6 + hash01(i, 743) * 2), 3, 1.3);
    }
    drum(c, 1, -4, 11.6, 10, BLACK_STONE, 744, 2.5);
    hoops(c, level, -1.6, 0, () => 10.8, '#5fb7e0');
    for (let i = 0; i < level; i++) {
      const x = (i - (level - 1) / 2) * 4.4;
      const y = 4.6 - Math.abs(x) * 0.12;
      c.fillStyle = INK;
      oval(c, x, y, 1.5, 1.7);
      c.fillStyle = '#c9f1ff';
      oval(c, x, y, 0.85, 1.05);
    }
    // Rock shouldering up round the ice.
    const rock = (x: number, y: number, r: number, k: number) => {
      const p: [number, number][] = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.3;
        const q = r * (0.8 + hash01(i, 750 + k) * 0.4);
        p.push([x + Math.cos(a) * q, y + Math.sin(a) * q * 0.78]);
      }
      c.fillStyle = INK;
      poly(c, p);
      c.fill();
      c.lineWidth = 1.4;
      c.strokeStyle = INK;
      c.stroke();
      c.save();
      c.clip();
      c.fillStyle = '#373349';
      c.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
      c.fillStyle = '#7d7896';
      poly(c, [[x - r * 0.2, y - r * 1.3], [x + r * 1.4, y - r * 1.2], [x + r * 1.3, y + r * 0.2], [x + r * 0.2, y - r * 0.1]]);
      c.fill();
      c.fillStyle = '#e3f5ff';
      poly(c, [[x - r * 1.2, y - r * 1.3], [x + r * 1.2, y - r * 1.4], [x + r * 0.7, y - r * 0.5], [x + r * 0.2, y - r * 0.62], [x - r * 0.3, y - r * 0.36], [x - r * 0.8, y - r * 0.5]]);
      c.fill();
      c.restore();
    };
    rock(-6.4, -7, 4.4, 1);
    rock(6.2, -7.4, 4.2, 2);
    splinter(c, -5.4, -6, high * 0.52, 2.3, -0.24, 0.25);
    if (level > 1) splinter(c, 6.2, -6, high * 0.6, 2.4, 0.26, 0.6);
    if (level > 2) splinter(c, -2.6, -7, high * 0.8, 2.6, -0.1, 0.4);
    splinter(c, 0.6, -5, high, 4.3, 0.03, 0.62);
    splinter(c, 5, -3.4, high * 0.36, 2, 0.3, 0.8);
    splinter(c, -3.8, -2.6, high * 0.3, 1.8, -0.3, 0.5);
    rock(-1.6, -1.4, 3.9, 3);
    rock(6.4, -1.4, 3, 4);
    rock(-8, -1.8, 2.8, 5);
  });
}

const BODIES: Record<TowerKind, Sprite[]> = {
  bolt: [1, 2, 3].map(spire),
  blast: [1, 2, 3].map(redoubt),
  frost: [1, 2, 3].map(shrine)
};
const GLOW: Record<TowerKind, string> = { bolt: '#f59e0b', blast: '#f43f5e', frost: '#38bdf8' };

/** The first-level batteries, finished but unlit, for a preview before buying. */
export function ghostTowers(): Record<TowerKind, Sprite> {
  const of = (kind: TowerKind) =>
    sprite(52, 74, 26, 60, c => {
      BODIES[kind][0].draw(c, 0, 0);
      if (kind === 'bolt') {
        for (const claw of claws[0]) claw.draw(c, 0, -SPIRE[0]);
        c.fillStyle = '#ffd766';
        oval(c, 0, -muzzleLift(kind, 1), 3.8, 3.8);
      } else if (kind === 'blast') {
        mortar(c, 0, -DRUM[0] - 3.4, Math.PI * 0.8, 0, 0.88, 0);
        rampart[0].draw(c, 0, -DRUM[0] - 3.4);
      }
    });
  return { bolt: of('bolt'), blast: of('blast'), frost: of('frost') };
}

/** What each battery spills on the ground round it. */
export function drawTowerPool(c: Ctx, kind: TowerKind, level: number, x: number, y: number, kick: number) {
  light(c, x, y + 2, 34 + level * 5, 18 + level * 2.6, GLOW[kind], 0.24 + level * 0.05 + kick * 0.5);
}

export interface TowerLook {
  kind: TowerKind;
  level: number;
  /** Where the last shot went, as a screen angle. */
  aim: number;
  /** 1 as a shot leaves, 0 at rest. */
  kick: number;
  /** Loaded and waiting. */
  ready: boolean;
  seed: number;
}

export function drawTowerArt(c: Ctx, x: number, y: number, t: number, look: TowerLook) {
  const { kind, level, kick, seed } = look;
  const i = at(level);
  const breathe = 0.5 + 0.5 * Math.sin(t * 2.6 + seed);
  castShadow(c, x, y + 1, kind === 'bolt' ? 13 : 20, (kind === 'bolt' ? SPIRE[i] : kind === 'blast' ? 20 : ICE[i]) * 1.05, 0.42);
  BODIES[kind][i].draw(c, x, y);

  if (kind === 'bolt') {
    const cage = y - SPIRE[i];
    const oy = y - muzzleLift(kind, level);
    claws[i][0].draw(c, x, cage);
    const r = 3.3 + level * 0.5 + kick * 1.2;
    light(c, x, oy, r * 5.2, r * 5.2, '#ffab2e', 0.55 + breathe * 0.15 + kick * 0.45);
    c.fillStyle = '#ff9d1f';
    oval(c, x, oy, r, r);
    c.fillStyle = '#ffd766';
    oval(c, x + r * 0.12, oy - r * 0.1, r * 0.76, r * 0.76);
    c.fillStyle = '#fffbe0';
    oval(c, x + r * 0.26, oy - r * 0.26, r * (0.36 + kick * 0.4), r * (0.36 + kick * 0.4));
    // Charge crawling over it: a fresh thread a few times a second.
    const beat = Math.floor(t * 9);
    c.strokeStyle = '#fff6c9';
    c.lineWidth = 0.7;
    for (let k = 0; k < level + 1; k++) {
      if (hash01(beat + k * 13, seed + 1) > (look.ready ? 0.75 : 0.45)) continue;
      const a = hash01(beat + k * 7, seed + 2) * TAU;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * r * 0.6, oy + Math.sin(a) * r * 0.6);
      for (let s = 1; s <= 3; s++) {
        const q = r * (0.6 + s * 0.42);
        const b = a + (hash01(beat + s + k * 5, seed + 3) - 0.5) * 0.9;
        c.lineTo(x + Math.cos(b) * q, oy + Math.sin(b) * q);
      }
      c.stroke();
    }
    claws[i][1].draw(c, x, cage);
    return;
  }

  if (kind === 'blast') {
    const top = y - DRUM[i] - 3.4;
    const hot = kick > 0 ? kick : look.ready ? 0.3 + breathe * 0.2 : 0;
    if (level < 3) mortar(c, x, top + kick, look.aim, kick, level === 1 ? 0.88 : 1.08, hot);
    else {
      // A pair of them, side by side across the line of fire, far one first.
      const px = -Math.sin(look.aim) * 5;
      const py = Math.cos(look.aim) * 2.5;
      const s = py > 0 ? 1 : -1;
      mortar(c, x - px * s, top - py * s + kick, look.aim, kick, 0.86, hot);
      mortar(c, x + px * s, top + py * s + kick, look.aim, kick, 0.86, hot);
    }
    rampart[i].draw(c, x, top);
    return;
  }

  const heart = y - 6 - ICE[i] * 0.45;
  light(c, x + 1, heart, 17 + level * 2, 23 + level * 3, '#5fd0ff', 0.36 + breathe * 0.16 + kick * 0.6);
  // Shards circling the crown, the far half of the ring first.
  for (let k = 0; k < level + 1; k++) {
    const a = t * 0.9 + (k / (level + 1)) * TAU + seed;
    const sx = x + Math.cos(a) * 12;
    const sy = y - 12 - ICE[i] * 0.42 + Math.sin(a) * 4.4 + Math.sin(t * 2 + k) * 0.9;
    const far = Math.sin(a) < 0;
    c.globalAlpha = far ? 0.45 : 1;
    c.fillStyle = INK;
    poly(c, [[sx, sy - 4], [sx + 2.1, sy], [sx, sy + 4], [sx - 2.1, sy]]);
    c.fill();
    c.fillStyle = '#5bb8e8';
    poly(c, [[sx, sy - 3.1], [sx, sy + 3.1], [sx - 1.5, sy]]);
    c.fill();
    c.fillStyle = '#e4f8ff';
    poly(c, [[sx, sy - 3.1], [sx + 1.5, sy], [sx, sy + 3.1]]);
    c.fill();
    c.globalAlpha = 1;
  }
  // Cold air falling off the rock.
  for (let k = 0; k < 6; k++) {
    const f = (t * 0.28 + k / 6 + hash01(k, seed + 5)) % 1;
    const a = hash01(k, seed + 6) * TAU;
    c.fillStyle = rgba('#d6f1ff', Math.sin(f * Math.PI) * 0.2);
    oval(c, x + Math.cos(a) * (9 + f * 8), y + Math.sin(a) * (4.5 + f * 4) - 6 + f * 6, 3.4 + f * 3.4, 1.5 + f);
  }
}
