/**
 * Line Hold — the horde. Four figures told apart by outline before colour:
 * the scout is a small upright goblin with a spear, the sprinter a long low
 * hound, the brute a wide horned ogre with a club, and the warlord a crowned
 * giant with an axe and a cape, twice anyone's height.
 *
 * Every figure faces right with its feet on (0, 0); `phase` is 0 to 1 through
 * one walk cycle, and `back` is the view from behind, for the leg of the road
 * that climbs away from the camera.
 */
import type { EnemyKind } from './enemies';
import type { SpriteBox } from './sprites';
import { line, oval, poly } from './view';

export const WALK_FRAMES = 8;

export const MARCHER_BOX: Record<EnemyKind, SpriteBox> = {
  scout: { w: 34, h: 36, ax: 16, ay: 31 },
  sprinter: { w: 48, h: 32, ax: 24, ay: 26 },
  brute: { w: 48, h: 46, ax: 24, ay: 40 },
  warlord: { w: 76, h: 72, ax: 38, ay: 64 }
};

/** How far above the feet the health bar and the chill sit. */
export const MARCHER_HEIGHT: Record<EnemyKind, number> = { scout: 24, sprinter: 18, brute: 31, warlord: 53 };

function leg(g: CanvasRenderingContext2D, hipX: number, hipY: number, swing: number, lift: number, color: string, boot: string, width: number) {
  const fx = hipX + swing;
  const fy = -lift;
  line(g, [hipX, hipY, hipX + swing * 0.35 + 0.8, hipY * 0.5 - lift * 0.4, fx, fy - 1], color, width);
  oval(g, fx + width * 0.3, fy - width * 0.35, width * 0.85, width * 0.55, boot);
}

function scout(g: CanvasRenderingContext2D, phase: number, back: boolean) {
  const a = phase * Math.PI * 2;
  const s = Math.sin(a);
  const bob = Math.abs(Math.cos(a)) * 1.2;
  leg(g, -1.2, -6, -s * 3.4, Math.max(0, Math.cos(a)) * 2, '#4f9436', '#6b3f1d', 2.4);
  leg(g, 1.4, -6, s * 3.4, Math.max(0, -Math.cos(a)) * 2, '#6cbf45', '#7c4a22', 2.4);
  g.save();
  g.translate(0, -bob);
  // The spear leans with the stride.
  line(g, [6.4 + s * 0.6, -1, 7.6 + s, -24], '#8a5a2c', 1.5);
  poly(g, [7.6 + s, -29, 9.7 + s, -23.5, 5.6 + s, -23.5], '#e8eef5');
  poly(g, [-4, -13.5, 3.8, -13.5, 4.6, -5, -4.6, -5], '#c9252d');
  poly(g, [-4, -13.5, -0.5, -13.5, -1, -5, -4.6, -5], '#f0484a');
  line(g, [-4.4, -7.4, 4.4, -7.4], '#6b3f1d', 1.5);
  line(g, [2.5, -11.5, 6.6 + s * 0.6, -9.5], '#9bea5e', 2.2);
  // Ears are the silhouette: wide, pointed, flapping with the step.
  poly(g, [-2, -19.5, -10.5, -22 + s * 0.8, -3, -15.5], '#7fdc4a');
  poly(g, [3, -19.5, 11, -22 - s * 0.8, 4.4, -15.5], '#a5f26c');
  oval(g, 0.6, -17.4, 5, 4.7, '#9bea5e');
  oval(g, -0.8, -18.8, 3, 2.4, '#c4fb8e');
  g.beginPath();
  g.ellipse(0.4, -18.8, 5.1, 4.6, 0, Math.PI, 0);
  g.closePath();
  g.fillStyle = '#d42c33';
  g.fill();
  line(g, [-4.8, -18.6, 5.8, -18.6], '#ffb35c', 1.4);
  if (!back) {
    oval(g, 2, -16.4, 1.5, 1.6, '#fffbe0');
    oval(g, 5, -16.4, 1.2, 1.5, '#fffbe0');
    oval(g, 2.6, -16.2, 0.7, 0.9, '#241a35');
    oval(g, 5.4, -16.2, 0.6, 0.9, '#241a35');
    line(g, [1.6, -13.9, 4.6, -13.7], '#2f5a22', 0.9);
  }
  const shieldX = back ? 3 : -4.6;
  oval(g, shieldX, -9.2, 4.1, 4.5, '#a9682f');
  oval(g, shieldX - 0.4, -9.6, 3, 3.4, '#d89a4e');
  oval(g, shieldX, -9.2, 1.2, 1.3, '#f1f5f9');
  g.restore();
}

function sprinter(g: CanvasRenderingContext2D, phase: number) {
  const a = phase * Math.PI * 2;
  const s = Math.sin(a);
  const c = Math.cos(a);
  const y = -9.5 - Math.max(0, s) * 2.6;
  const far = '#b4480f';
  // A gallop: the pairs reach apart, then gather under the belly.
  line(g, [6, y + 2, 9 + c * 5, y + 6, 8 + c * 8, -0.5 - Math.max(0, s) * 2], far, 2);
  line(g, [-6, y + 2, -8 - c * 4, y + 6, -7 - c * 8, -0.5 - Math.max(0, -s) * 2], far, 2);
  poly(g, [-8, y - 2, -14, y - 5 + s * 1.6, -21, y - 3 - s * 2.4, -14, y - 1 + s, -8, y + 1.5], '#f97316');
  poly(g, [-16, y - 4 + s * 0.6, -21, y - 3 - s * 2.4, -16, y - 1.6], '#fff3dc');
  oval(g, -4.5, y, 6.4, 4, '#ea6a12');
  oval(g, 4, y - 0.2, 7, 4.6, '#fb8a2c');
  oval(g, 1, y - 2, 8.4, 2, '#ffb05c');
  oval(g, 3, y + 2.8, 5.6, 1.5, '#ffe2b8');
  line(g, [7.4, y + 2, 11 + c * 5, y + 6, 11.4 + c * 8, -0.4 - Math.max(0, s) * 2], '#f97316', 2.4);
  line(g, [-4.6, y + 2, -6 - c * 4, y + 6, -4 - c * 8, -0.4 - Math.max(0, -s) * 2], '#f97316', 2.4);
  // Mane spikes, spiked collar, and a long snout with teeth.
  for (let n = 0; n < 4; n++) poly(g, [-2 + n * 3, y - 3.4, -4.6 + n * 3, y - 7.4 + (n % 2), 0.6 + n * 3, y - 3.8], '#7c2d12');
  poly(g, [6.5, y - 4, 12, y - 7.5, 14, y - 1.5, 9, y + 2], '#fb8a2c');
  line(g, [8.6, y - 5, 10.6, y + 1.4], '#334155', 2);
  poly(g, [10.5, y - 8, 7, y - 12.5, 13.6, y - 8.8], '#c2410c');
  oval(g, 13.4, y - 5.4, 4.2, 3.4, '#fb923c');
  poly(g, [14, y - 7.8, 22, y - 5, 21.4, y - 3.2, 14, y - 2.4], '#fdba74');
  poly(g, [15.4, y - 3.2, 20.4, y - 2.9, 16, y - 1], '#7f1d1d');
  poly(g, [17, y - 3.2, 18.4, y - 3.1, 17.8, y - 1.6], '#ffffff');
  oval(g, 21.6, y - 4.7, 1.1, 1, '#241a35');
  oval(g, 14.6, y - 6.2, 1.3, 1.1, '#fef08a');
  oval(g, 15, y - 6.2, 0.6, 0.8, '#241a35');
}

function brute(g: CanvasRenderingContext2D, phase: number, back: boolean) {
  const a = phase * Math.PI * 2;
  const s = Math.sin(a);
  const bob = Math.abs(Math.cos(a)) * 1.3;
  leg(g, -4.4, -8, -s * 3.6, Math.max(0, Math.cos(a)) * 2.2, '#6d4bb8', '#4b3a2e', 5);
  leg(g, 4, -8, s * 3.6, Math.max(0, -Math.cos(a)) * 2.2, '#8b67d8', '#5f4a39', 5);
  g.save();
  g.translate(0, -bob);
  g.rotate(s * 0.05);
  // Club over the far shoulder, studded.
  line(g, [11, -10, 15.4, -27], '#7a4d22', 3.2);
  oval(g, 16, -29, 4.4, 6, '#9a6531', 0.25);
  for (const [cx, cy] of [[13, -32], [18.6, -31], [17.4, -26], [13.4, -27]]) oval(g, cx, cy, 1.2, 1.2, '#dbe3ec');
  oval(g, 0, -14, 11, 9.4, '#8b67d8');
  oval(g, -2.6, -16, 7.4, 6.4, '#a98af0');
  if (!back) {
    // Belly plate with rivets.
    poly(g, [-6, -16, 7.4, -16, 6, -7.4, 0.8, -5, -4.6, -7.4], '#8494a8');
    poly(g, [-6, -16, 0.8, -16, 0.8, -5, -4.6, -7.4], '#b8c5d4');
    for (const [cx, cy] of [[-4, -14.2], [5.2, -14.2], [-3, -8.8], [4.4, -8.8]]) oval(g, cx, cy, 0.8, 0.8, '#f1f5f9');
  } else {
    for (let n = 0; n < 3; n++) line(g, [-7 + n, -18 + n * 4.4, 8 - n, -18 + n * 4.4], '#6d4bb8', 1.6);
  }
  line(g, [-9, -8.6, 9, -8.6], '#5b3a1a', 2.6);
  oval(g, 0.8, -8.6, 2, 2, '#f7c948');
  // Pauldrons make the width.
  oval(g, -10, -19, 5.4, 4.6, '#94a3b8');
  oval(g, -11, -20.2, 3.4, 2.4, '#dbe3ec');
  oval(g, 10.4, -19, 5, 4.4, '#7d8ca1');
  poly(g, [-14, -21, -17, -26.5, -10.6, -23], '#e8dcc0');
  line(g, [-11.4, -16, -12.6 - s, -8], '#a98af0', 4.6);
  oval(g, -12.8 - s, -7, 2.8, 2.6, '#a98af0');
  // Head low between the shoulders, horned helm above.
  oval(g, 2, -23.6, 5.8, 5, '#9b7ae6');
  g.beginPath();
  g.ellipse(1.8, -24.6, 6.4, 5.4, 0, Math.PI, 0);
  g.closePath();
  g.fillStyle = '#7d8ca1';
  g.fill();
  oval(g, -0.4, -27, 3, 1.8, '#c8d3df');
  poly(g, [-4, -26.6, -10.4, -29, -10, -34, -7, -30.4, -2.4, -29], '#f3e8cf');
  poly(g, [7, -27, 12.4, -29.6, 11.4, -34.4, 9, -31, 5, -29], '#e2d3b0');
  if (!back) {
    oval(g, 3.4, -22.8, 1.4, 1.2, '#fef08a');
    oval(g, 6.4, -22.8, 1, 1.2, '#fef08a');
    line(g, [1.8, -24.6, 7.6, -24.2], '#4c3490', 1.4);
    poly(g, [2, -19.6, 3.4, -22, 4, -19.4], '#fffbe8');
    poly(g, [6, -19.4, 7, -21.6, 7.6, -19.6], '#fffbe8');
  }
  g.restore();
}

function warlord(g: CanvasRenderingContext2D, phase: number, back: boolean) {
  const a = phase * Math.PI * 2;
  const s = Math.sin(a);
  const bob = Math.abs(Math.cos(a)) * 1.6;
  const cape = () => {
    poly(g, [-11, -36, 10, -36, 14 - s, -5, 6, -8, 0, -3, -8, -8, -17 - s * 2, -4], '#7a1230');
    poly(g, [-11, -36, -2, -36, -6, -8, -17 - s * 2, -4], '#a81c43');
    line(g, [-16 - s * 2, -5, -8, -9, 0, -4, 6, -9, 13 - s, -6], '#f7c948', 1.4);
  };
  if (!back) cape();
  leg(g, -6, -13, -s * 4.6, Math.max(0, Math.cos(a)) * 2.6, '#4a5264', '#2f3442', 7);
  leg(g, 6, -13, s * 4.6, Math.max(0, -Math.cos(a)) * 2.6, '#646e84', '#3d4454', 7);
  g.save();
  g.translate(0, -bob);
  g.rotate(s * 0.035);
  // Great axe, both blades clear of the body.
  line(g, [15, -6, 22, -50], '#7a4d22', 3);
  poly(g, [20.6, -50, 31, -56, 33.4, -46, 30, -37, 20, -42], '#aebccb');
  poly(g, [31, -56, 33.4, -46, 30, -37, 28.4, -46], '#f8fafc');
  poly(g, [19.4, -50, 12, -54, 10.6, -46.4, 13, -40, 18.6, -42], '#8a99ab');
  poly(g, [22.6, -57, 24.6, -49, 19.8, -49], '#f8fafc');
  // Red plate armour.
  poly(g, [-12, -33, 12, -33, 10, -14, 0, -10, -10, -14], '#d8352f');
  poly(g, [-12, -33, 0, -33, 0, -10, -10, -14], '#f25c4d');
  if (!back) {
    poly(g, [-5, -31, 5, -31, 3.4, -20, 0, -17, -3.4, -20], '#f7c948');
    poly(g, [-5, -31, 0, -31, 0, -17, -3.4, -20], '#ffe08a');
    oval(g, 0, -26, 2, 2.4, '#5b21b6');
  }
  line(g, [-10, -15.4, 0, -11.8, 10, -15.4], '#3d4454', 3);
  oval(g, -14, -33, 7, 6, '#b92a28');
  oval(g, -15.4, -34.6, 4.6, 3.4, '#ff8a75');
  oval(g, 14, -33, 6.4, 5.6, '#a32323');
  poly(g, [-18, -36, -23, -43, -13, -38.6], '#f4ead2');
  poly(g, [17, -36, 21.4, -42, 12.6, -38.6], '#ddcfa9');
  line(g, [-15.4, -29, -17 - s * 1.4, -17], '#d8352f', 6);
  oval(g, -17.2 - s * 1.4, -15.6, 3.8, 3.6, '#3d4454');
  line(g, [14, -29, 17.6, -22], '#b92a28', 5.6);
  oval(g, 17.8, -21, 3.4, 3.4, '#3d4454');
  // Head, iron helm, crown.
  oval(g, 1, -39.5, 7, 6.6, '#5a2430');
  poly(g, [-6.4, -42, 8.4, -42, 7.6, -34, 1.4, -31, -5, -34], '#4a5264');
  poly(g, [-6.4, -42, 1, -42, 1, -31, -5, -34], '#74809a');
  if (!back) {
    poly(g, [-3.6, -39, 1, -37.6, -3, -36.6], '#fff27a');
    poly(g, [7, -39, 2.6, -37.6, 6.4, -36.6], '#fff27a');
    line(g, [1.6, -36, 1.6, -32], '#241a35', 1.2);
  }
  poly(g, [-8, -42, -9.4, -50.5, -4.6, -46, -2.4, -52, 1, -46.4, 4.4, -52, 6.6, -46, 11.4, -50.5, 10, -42], '#f7b924');
  poly(g, [-8, -42, -9.4, -50.5, -4.6, -46, -2.4, -52, 1, -46.4, 1, -42], '#ffdf6b');
  oval(g, -4, -43.8, 1.2, 1.2, '#38bdf8');
  oval(g, 1.2, -43.8, 1.5, 1.5, '#ef4444');
  oval(g, 6.2, -43.8, 1.2, 1.2, '#38bdf8');
  g.restore();
  if (back) {
    g.save();
    g.translate(0, -bob);
    cape();
    g.restore();
  }
}

export function paintMarcher(g: CanvasRenderingContext2D, kind: EnemyKind, phase: number, back: boolean): void {
  if (kind === 'scout') scout(g, phase, back);
  else if (kind === 'sprinter') sprinter(g, phase);
  else if (kind === 'brute') brute(g, phase, back);
  else warlord(g, phase, back);
}
