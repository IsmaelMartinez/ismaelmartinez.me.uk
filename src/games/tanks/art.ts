/**
 * The moving parts of Tank Duel's picture: the tanks, their shells and what
 * happens when one lands. Drawing only; positions, hits and damage are the
 * match's. The one thing here the rules care about is that a tank is drawn
 * round the circle that catches a direct hit (14 px about 7 px above the
 * ground it stands on), so a shell that looks like a hit is one.
 */
import { hash01, shadeColor } from '../engine';
import { BARREL_LEN, EXPLOSION_TIME, TANK_H, TANK_W, type Shot, type Tank } from './match';
import { TAU, disc, poly } from './backdrops';

/** The hull is authored 42 units wide. */
const HULL_FIT = TANK_W / 42;

type Ctx = CanvasRenderingContext2D;

/** Team colours by tank index. */
export const TANK_COLORS = ['#2487ff', '#f0353f'] as const;
const INK = '#1b1a2b';
const MONO = 'ui-monospace, Menlo, Consolas, monospace';

export interface TankLook {
  index: number;
  /** Draw-clock seconds. */
  clock: number;
  /** Slope the hull sits at, in radians. */
  tilt: number;
  /** 0..1, how far the barrel is still kicked back after a shot. */
  recoil: number;
  flashing: boolean;
  /** Wind, for the pennant and the smoke. */
  wind: number;
}

function flame(ctx: Ctx, x: number, y: number, s: number, clock: number, seed: number): void {
  const sway = Math.sin(clock * 9 + seed) * s * 0.18;
  const h = s * (1 + Math.sin(clock * 13 + seed * 2) * 0.16);
  for (const [k, tone] of [[1, '#f0471f'], [0.68, '#ff9d2b'], [0.36, '#fff0a0']] as const) {
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.42 * k, y);
    ctx.quadraticCurveTo(x - s * 0.5 * k, y - h * 0.5 * k, x + sway * k, y - h * k);
    ctx.quadraticCurveTo(x + s * 0.5 * k, y - h * 0.5 * k, x + s * 0.42 * k, y);
    ctx.closePath();
    ctx.fill();
  }
}

/** A column of smoke that keeps rising: each puff is a point on one loop. */
function smokeColumn(ctx: Ctx, x: number, y: number, clock: number, wind: number, dark: boolean): void {
  const n = dark ? 9 : 5;
  for (let k = 0; k < n; k++) {
    const t = (clock * 0.32 + k / n) % 1;
    ctx.globalAlpha = (1 - t) * (dark ? 0.62 : 0.4);
    disc(ctx, x + wind * t * 0.9 + Math.sin(t * 7 + k) * 3, y - t * 62, 3 + t * 10, dark ? '#3a3542' : '#8b8795');
  }
  ctx.globalAlpha = 1;
}

export function drawTank(ctx: Ctx, tank: Tank, look: TankLook): void {
  const { index, clock, flashing } = look;
  const wreck = tank.hp <= 0;
  const paint = wreck ? '#59525a' : flashing ? '#ffffff' : TANK_COLORS[index];
  const lit = flashing ? '#ffffff' : shadeColor(paint, wreck ? 1.2 : 1.38);
  const dark = flashing ? '#ffe9e0' : shadeColor(paint, 0.62);
  const steel = flashing ? '#ffffff' : '#2b2d3a';
  const facing = index === 0 ? 1 : -1;

  ctx.save();
  ctx.translate(tank.x, tank.y);
  ctx.lineJoin = 'round';

  // ── Hull, sitting on the slope ──
  ctx.save();
  ctx.rotate(look.tilt);
  ctx.fillStyle = 'rgba(20, 12, 30, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 0.6, 23, 3, 0, 0, TAU);
  ctx.fill();
  // Drawn a little wide, then held to TANK_W: armour past the width the rules
  // were tuned on would be metal a shell flies through.
  ctx.scale(facing * HULL_FIT, 1);

  // Track: an outlined belt with its links, road wheels showing inside.
  ctx.fillStyle = steel;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-15, 0.6);
  ctx.lineTo(14, 0.6);
  ctx.quadraticCurveTo(21.5, -2.5, 20.5, -6.5);
  ctx.quadraticCurveTo(19.5, -9.5, 15, -9.5);
  ctx.lineTo(-16, -9.5);
  ctx.quadraticCurveTo(-20.5, -9.5, -21, -6);
  ctx.quadraticCurveTo(-21, -1.5, -15, 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = flashing ? '#ffd8c8' : '#7d8194';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([1.6, 1.8]);
  ctx.beginPath();
  ctx.moveTo(-15, -0.6);
  ctx.lineTo(14, -0.6);
  ctx.quadraticCurveTo(19.6, -3, 19.2, -6);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const [wx, wy, r] of [[-16.4, -5.6, 2.5], [-10, -3.9, 3], [-3.4, -3.9, 3], [3.2, -3.9, 3], [9.8, -3.9, 3], [16, -5.8, 2.5]] as const) {
    disc(ctx, wx, wy, r, wreck ? '#3c3840' : dark);
    disc(ctx, wx, wy, r * 0.42, wreck ? '#1f1c24' : '#e9e4d4');
  }

  // Exhaust, stowage and glacis behind and in front of the turret ring.
  if (!wreck) {
    ctx.fillStyle = steel;
    ctx.fillRect(-20.5, -14.4, 4.5, 2.6);
    ctx.fillStyle = '#c99a55';
    ctx.fillRect(-16.5, -17.4, 6, 3.6);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(-16.5, -17.4, 6, 3.6);
  }
  ctx.fillStyle = paint;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-19.5, -7.6);
  ctx.lineTo(-18, -14);
  ctx.lineTo(11, -14.6);
  ctx.lineTo(20.8, -9.6);
  ctx.lineTo(20.2, -7.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Light along the deck, shade under the skirt, and the skirt's bolts.
  poly(ctx, [[-17.3, -13.2], [10.6, -13.8], [17.6, -10.4], [-17.8, -11.2]], lit);
  ctx.fillStyle = dark;
  ctx.fillRect(-18.8, -9.2, 38.4, 1.5);
  if (!flashing) {
    ctx.fillStyle = 'rgba(20, 14, 34, 0.4)';
    for (let k = 0; k < 5; k++) ctx.fillRect(-14 + k * 7, -10.6, 1.2, 1.2);
    if (!wreck) disc(ctx, 17.6, -10, 1.7, '#fff3a6');
  }
  if (tank.hp <= 60 && !flashing) {
    // Scorch and a dented plate, worse as the armour goes.
    ctx.fillStyle = 'rgba(24, 14, 26, 0.55)';
    for (let k = 0; k < (wreck ? 6 : tank.hp <= 30 ? 5 : 3); k++) {
      ctx.beginPath();
      ctx.ellipse(-13 + hash01(k, 401) * 27, -11 + hash01(k, 402) * 3, 2 + hash01(k, 403) * 2.6, 1.7, 0.3, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  if (wreck) {
    // The turret, thrown off its ring and lying across the deck.
    ctx.save();
    ctx.rotate(look.tilt);
    ctx.translate(5 * facing, -13);
    ctx.scale(facing, 1);
    ctx.rotate(0.42);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(4, -3);
    ctx.lineTo(19, -1);
    ctx.stroke();
    ctx.strokeStyle = '#6d6570';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#4b454e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-10, 1);
    ctx.quadraticCurveTo(-10, -8, -3, -8);
    ctx.lineTo(4, -8);
    ctx.quadraticCurveTo(10, -7, 9, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    smokeColumn(ctx, -4 * facing, -18, clock, look.wind, true);
    flame(ctx, -9 * facing, -12, 14, clock, 1);
    flame(ctx, -2 * facing, -13, 19, clock, 4);
    flame(ctx, 7 * facing, -12, 11, clock, 7);
    ctx.restore();
    return;
  }

  // ── Turret and gun: the pivot and the muzzle are where the match fires from ──
  const rad = (tank.angle * Math.PI) / 180;
  const look1 = Math.cos(rad) >= 0 ? 1 : -1;
  // Whip aerial and its pennant.
  const mast = -6.5 * look1;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(mast, -TANK_H - 5);
  ctx.quadraticCurveTo(mast, -TANK_H - 14, mast + look.wind * 0.05, -TANK_H - 21);
  ctx.stroke();
  const fly = look.wind < 0 ? -1 : 1;
  const tipX = mast + look.wind * 0.05;
  ctx.fillStyle = flashing ? '#ffffff' : index === 0 ? '#ffe04a' : '#ffffff';
  ctx.beginPath();
  ctx.moveTo(tipX, -TANK_H - 21);
  ctx.lineTo(tipX + fly * 10, -TANK_H - 18.4 + Math.sin(clock * 8) * 1.4);
  ctx.lineTo(tipX, -TANK_H - 15.6);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(0, -TANK_H);
  ctx.rotate(-rad);
  const back = look.recoil * 7;
  ctx.fillStyle = INK;
  ctx.fillRect(0, -3.4, BARREL_LEN - back - 4, 6.8);
  ctx.fillRect(BARREL_LEN - back - 6, -4.4, 6.4, 8.8);
  ctx.fillStyle = paint;
  ctx.fillRect(0, -2.1, BARREL_LEN - back - 5.6, 4.2);
  ctx.fillStyle = flashing ? '#ffffff' : '#e9e4d4';
  ctx.fillRect(BARREL_LEN - back - 4.7, -3.1, 3.9, 6.2);
  ctx.fillStyle = INK;
  ctx.fillRect(BARREL_LEN - back - 3.3, -3.1, 1.1, 6.2);
  ctx.fillStyle = lit;
  ctx.fillRect(0, look1 > 0 ? -2.1 : 0.7, BARREL_LEN - back - 5.6, 1.4);
  ctx.restore();

  ctx.scale(look1, 1);
  ctx.fillStyle = paint;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-11, -13);
  ctx.quadraticCurveTo(-11.5, -21, -4, -21.6);
  ctx.lineTo(3, -21.6);
  ctx.quadraticCurveTo(10, -20.4, 10, -13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = lit;
  ctx.beginPath();
  ctx.moveTo(-9, -18);
  ctx.quadraticCurveTo(-8, -20.6, -3.6, -20.7);
  ctx.lineTo(2.8, -20.7);
  ctx.quadraticCurveTo(7, -20, 8.2, -17.6);
  ctx.closePath();
  ctx.fill();
  // Hatch, with its lid's hinge.
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.roundRect(-6.4, -23.8, 7.4, 2.8, 1.2);
  ctx.fill();
  if (!flashing) {
    // Marking: a star for the first tank, a chevron for the second.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    if (index === 0) {
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k / 10) * TAU;
        const r = k % 2 ? 1.5 : 3.5;
        ctx.lineTo(-2.4 + Math.cos(a) * r, -16.2 + Math.sin(a) * r);
      }
    } else {
      for (const [px, py] of [[-6, -14.4], [-2.4, -19], [1.2, -14.4], [-0.8, -14.4], [-2.4, -16.6], [-4, -14.4]] as const) ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.scale(look1, 1);
  if (tank.hp <= 35) {
    smokeColumn(ctx, -9 * facing, -15, clock, look.wind, false);
    flame(ctx, -11 * facing, -14, 9, clock, 2);
  } else {
    // Idling: a few puffs from the exhaust.
    for (let k = 0; k < 3; k++) {
      const t = (clock * 0.7 + k / 3) % 1;
      ctx.globalAlpha = (1 - t) * 0.45;
      disc(ctx, -21 * facing - facing * t * 7, -14 - t * 9, 1.4 + t * 2.6, '#f1eef4');
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** Text the scene cannot swallow: a dark edge under a bright face. */
export function label(ctx: Ctx, text: string, x: number, y: number, px: number, color: string): void {
  ctx.font = `800 ${px}px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, px * 0.3);
  ctx.strokeStyle = 'rgba(22, 18, 40, 0.92)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Name, armour and whose turn it is. `k` enlarges it where the board is shown
 *  small, so a phone can still read it. */
export function drawPlate(ctx: Ctx, tank: Tank, index: number, name: string, k: number, active: boolean, clock: number): void {
  ctx.save();
  // A wreck has no aerial or gun to clear, and an edge must not cut the name.
  ctx.translate(tank.x, tank.y - 44);
  ctx.scale(k, k);
  const w = 48;
  ctx.fillStyle = 'rgba(22, 18, 40, 0.9)';
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 2, -5, w + 4, 9, 4.5);
  ctx.fill();
  const hp = Math.max(0, tank.hp) / 100;
  if (hp > 0) {
    ctx.fillStyle = hp > 0.5 ? '#4ee06b' : hp > 0.25 ? '#ffcb2e' : '#ff4d47';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -3, Math.max(4, w * hp), 5, 2.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(-w / 2 + 2, -2.4, Math.max(1, w * hp - 4), 1.3);
  }
  ctx.fillStyle = 'rgba(22, 18, 40, 0.6)';
  for (let q = 1; q < 4; q++) ctx.fillRect(-w / 2 + (w * q) / 4, -3, 1, 5);
  label(ctx, name, 0, -9, 11, '#ffffff');
  if (active) {
    const y = -25 + Math.sin(clock * 5) * 2.4;
    ctx.fillStyle = TANK_COLORS[index];
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, y - 6);
    ctx.lineTo(8, y - 6);
    ctx.lineTo(0, y + 4);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}

/** Wind on its own plate: the word and number, and a sock that fills with it. */
export function drawWind(ctx: Ctx, word: string, wind: number, x: number, k: number, clock: number): void {
  const text = `${word} ${Math.abs(wind)}`;
  ctx.save();
  ctx.translate(x, 8);
  ctx.scale(k, k);
  ctx.font = `800 13px ${MONO}`;
  const w = Math.max(56, ctx.measureText(text).width + 76);
  ctx.fillStyle = 'rgba(22, 18, 40, 0.82)';
  ctx.beginPath();
  ctx.roundRect(-w / 2, 0, w, 25, 12.5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText(text, -w / 2 + 12, 17);
  const cx = w / 2 - 31;
  const strength = Math.min(3, Math.ceil(Math.abs(wind) / 17));
  const dir = wind < 0 ? -1 : 1;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  for (let i = 0; i < 3; i++) {
    const on = i < strength;
    const at = cx + dir * (i - 1) * 12;
    const nudge = on ? Math.sin(clock * 5 - i * 0.9) * 1.1 * dir : 0;
    ctx.fillStyle = on ? '#ffd23f' : 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.moveTo(at - dir * 4 + nudge, 6.5);
    ctx.lineTo(at + dir * 5 + nudge, 12.5);
    ctx.lineTo(at - dir * 4 + nudge, 18.5);
    ctx.lineTo(at - dir * 1 + nudge, 12.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Dots along the line of fire, as long as the power is high. */
export function drawAim(ctx: Ctx, tank: Tank, index: number, clock: number): void {
  const rad = (tank.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const len = 14 + tank.power * 1.1;
  const gap = 10;
  const run = (clock * 16) % gap;
  for (let d = 6 + run; d < len; d += gap) {
    const x = tank.x + cos * (BARREL_LEN + d);
    const y = tank.y - TANK_H - sin * (BARREL_LEN + d);
    const r = 3.1 - (d / len) * 1.2;
    disc(ctx, x, y, r + 1.4, 'rgba(22, 18, 40, 0.75)');
    disc(ctx, x, y, r, '#ffffff');
  }
  const x = tank.x + cos * (BARREL_LEN + len);
  const y = tank.y - TANK_H - sin * (BARREL_LEN + len);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-rad);
  ctx.fillStyle = TANK_COLORS[index];
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-4, -6.5);
  ctx.lineTo(-1, 0);
  ctx.lineTo(-4, 6.5);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

export function drawMuzzle(ctx: Ctx, x: number, y: number, angle: number, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-angle * Math.PI) / 180);
  for (const [k, tone] of [[1, '#ff7a22'], [0.7, '#ffd13d'], [0.4, '#ffffff']] as const) {
    ctx.fillStyle = tone;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      const r = (i % 2 ? 6 : i === 0 ? 30 : 15) * k * (0.6 + t * 0.6);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** The shell's wake: what each weapon leaves behind it in the air. */
export function drawTrail(ctx: Ctx, shot: Shot): void {
  const n = shot.trail.length;
  const heavy = shot.weapon === 'heavy';
  if (shot.weapon === 'bounce') {
    for (let i = n - 1; i >= 0; i -= 3) {
      ctx.globalAlpha = (i / n) * 0.8;
      disc(ctx, shot.trail[i].x, shot.trail[i].y, 1.6 + (i / n) * 3, '#3f8f14');
      disc(ctx, shot.trail[i].x, shot.trail[i].y, 0.8 + (i / n) * 2.4, '#c8f542');
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (shot.weapon === 'mirv') {
    for (let i = 0; i < n; i += 2) {
      const u = i / n;
      ctx.globalAlpha = u;
      const { x, y } = shot.trail[i];
      disc(ctx, x + (hash01(i, 411) - 0.5) * 7 * (1 - u), y + (hash01(i, 412) - 0.5) * 7 * (1 - u), 0.9 + u * 2.2, ['#ff4fa0', '#ffffff', '#8f5bff'][i % 3]);
    }
    ctx.globalAlpha = 1;
    return;
  }
  for (let i = 0; i < n; i++) {
    const u = i / n;
    ctx.globalAlpha = 0.12 + u * 0.55;
    disc(ctx, shot.trail[i].x, shot.trail[i].y, (heavy ? 2.6 : 1.8) + (1 - u) * (heavy ? 6 : 4), heavy ? '#4a4356' : '#f4f1f7');
  }
  // The burn itself, only on the last stretch.
  for (let i = Math.max(0, n - 9); i < n; i++) {
    const u = (i - n + 9) / 9;
    ctx.globalAlpha = 0.35 + u * 0.6;
    disc(ctx, shot.trail[i].x, shot.trail[i].y, 1.2 + u * 2.6, u > 0.6 ? '#ffe27a' : '#ff7a22');
  }
  ctx.globalAlpha = 1;
}

/** One shell per weapon, nose along its velocity. */
export function drawShell(ctx: Ctx, shot: Shot): void {
  const p = shot.p;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.vy, p.vx));
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  if (shot.weapon === 'heavy') {
    ctx.fillStyle = '#ffb52e';
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.lineTo(-12, -6);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-12, 6);
    ctx.lineTo(-6, 2);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#4a4d66';
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 5.8, 0, 0, TAU);
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#ffb52e';
    ctx.fillRect(1.6, -5.4, 2.4, 10.8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-1.5, -2.8, 4, 1.2, 0, 0, TAU);
    ctx.fill();
  } else if (shot.weapon === 'mirv') {
    const k = shot.canSplit ? 1 : 0.66;
    ctx.scale(k, k);
    ctx.fillStyle = '#c23bff';
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.quadraticCurveTo(5, -5.6, -7, -4.6);
    ctx.lineTo(-7, 4.6);
    ctx.quadraticCurveTo(5, 5.6, 11, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    for (const sx of [-4.5, -0.6, 3.2]) disc(ctx, sx, 0, 1.6, '#ffe14d');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(-6, -3.6, 9, 1.3);
  } else if (shot.weapon === 'bounce') {
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, TAU);
    ctx.fillStyle = '#b8ee2e';
    ctx.stroke();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-6.4, 0, 5, -0.9, 0.9);
    ctx.moveTo(6.4 + Math.cos(Math.PI - 0.9) * 5, Math.sin(Math.PI - 0.9) * 5);
    ctx.arc(6.4, 0, 5, Math.PI - 0.9, Math.PI + 0.9);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#ff4a3d';
    ctx.beginPath();
    ctx.moveTo(-5, -2.6);
    ctx.lineTo(-10, -6.4);
    ctx.lineTo(-8.6, 0);
    ctx.lineTo(-10, 6.4);
    ctx.lineTo(-5, 2.6);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.quadraticCurveTo(5, -4.2, -7, -3.2);
    ctx.lineTo(-7, 3.2);
    ctx.quadraticCurveTo(5, 4.2, 10, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#ff4a3d';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.quadraticCurveTo(7, -2.8, 3.4, -3.4);
    ctx.lineTo(3.4, 3.4);
    ctx.quadraticCurveTo(7, 2.8, 10, 0);
    ctx.fill();
    ctx.fillStyle = '#c5cad8';
    ctx.fillRect(-6.6, 1, 9.6, 1.8);
  }
  ctx.restore();
}

/** A blast's fire, whole within the match's own EXPLOSION_TIME: flash, then a
 *  ball of flame filling the radius that does the damage, then a ring. */
export function drawBlast(ctx: Ctx, x: number, y: number, r: number, t: number): void {
  const p = Math.min(1, t / EXPLOSION_TIME);
  const seed = Math.floor(x * 7 + y * 3);
  if (p < 0.2) {
    ctx.globalAlpha = 1 - p * 3;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU + hash01(seed, 1);
      const far = r * (i % 2 ? 0.8 : 1.35 + hash01(seed + i, 2) * 0.5);
      ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  const open = 1 - (1 - Math.min(1, p * 2.6)) ** 3;
  const lobes = Math.min(13, 7 + Math.round(r / 9));
  for (const [tone, size, life] of [['#5b2233', 1, 0.94], ['#e33d1c', 0.92, 0.88], ['#ff9226', 0.74, 0.78], ['#ffd84a', 0.54, 0.64], ['#fffbe2', 0.32, 0.46]] as const) {
    const fade = Math.max(0, 1 - (p / life) ** 2.4);
    const k = size * open * fade;
    if (k <= 0.02) continue;
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(x, y - p * r * 0.2, r * 0.62 * k, 0, TAU);
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * TAU + hash01(seed + i, 3) * 0.5;
      const far = r * (0.5 + hash01(seed + i, 4) * 0.16) * Math.sqrt(size) * open * (0.25 + 0.75 * Math.sqrt(fade));
      const cx = x + Math.cos(a) * far;
      const cy = y + Math.sin(a) * far - p * r * 0.3;
      const cr = r * (0.3 + hash01(seed + i, 5) * 0.14) * k;
      ctx.moveTo(cx + cr, cy);
      ctx.arc(cx, cy, cr, 0, TAU);
    }
    ctx.fill();
  }
  if (p > 0.06 && p < 0.7) {
    const u = (p - 0.06) / 0.64;
    ctx.globalAlpha = 1 - u;
    ctx.strokeStyle = '#fff6d8';
    ctx.lineWidth = 5 * (1 - u) + 0.8;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.7 + u * 0.95), 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/** Seconds a blast's smoke hangs about after it. */
export const PLUME_TIME = 2.6;

/** The smoke after the fire, leaning on the wind, over embers in the crater. */
export function drawPlume(ctx: Ctx, x: number, y: number, r: number, age: number, wind: number): void {
  const u = age / PLUME_TIME;
  const seed = Math.floor(x * 5 + y);
  const n = Math.min(14, 7 + Math.round(r / 7));
  for (const [tone, lift, k] of [['#6a5f70', 0, 1], ['#978b9b', -0.16, 0.8], ['#cbc2cc', -0.3, 0.5]] as const) {
    ctx.fillStyle = tone;
    ctx.globalAlpha = Math.min(1, age * 5) * (1 - u) ** 1.2 * 0.85;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const rise = (0.5 + hash01(seed + i, 6)) * (1 - (1 - u) ** 2);
      const px = x + (hash01(seed + i, 7) - 0.5) * r * (0.7 + u * 0.5) + wind * u * (0.5 + rise * 0.4);
      const pr = r * (0.24 + hash01(seed + i, 8) * 0.16) * (0.8 + u * 0.7);
      const py = y - r * 0.1 - rise * (r * 0.75 + 22) + pr * lift;
      ctx.moveTo(px + pr * k, py);
      ctx.arc(px - pr * 0.18 * (1 - k), py, pr * k, 0, TAU);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Embers cooling along a fresh crater's skin. */
export function drawEmbers(ctx: Ctx, ground: readonly number[], x: number, r: number, age: number): void {
  const u = age / PLUME_TIME;
  for (let i = 0; i < 16; i++) {
    const at = Math.round(x + (hash01(i, 421) * 2 - 1) * r * 0.95);
    if (at < 0 || at >= ground.length) continue;
    const heat = 1 - u * (1 + hash01(i, 422) * 0.8);
    if (heat <= 0) continue;
    ctx.globalAlpha = heat;
    disc(ctx, at, ground[at] + 1 + hash01(i, 423) * 5, 0.7 + hash01(i, 424) * 1.2, heat > 0.6 ? '#ffd45a' : '#ff6a2a');
  }
  ctx.globalAlpha = 1;
}

/** Where a shell is when it has flown out over the top of the board. */
export function drawAloft(ctx: Ctx, shot: Shot): void {
  const { x, y } = shot.p;
  if (y > -8) return;
  const s = Math.max(0.55, 1 + y / 700);
  poly(ctx, [[x - 9 * s, 17 * s + 2], [x, 2], [x + 9 * s, 17 * s + 2]], INK);
  poly(ctx, [[x - 6 * s, 15 * s + 2], [x, 5], [x + 6 * s, 15 * s + 2]], '#ffd23f');
}
