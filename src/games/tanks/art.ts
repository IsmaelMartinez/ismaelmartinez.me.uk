/**
 * The moving parts of Tank Duel's picture: the tanks, their shells and what
 * happens when one lands. Drawing only; positions, hits and damage are the
 * match's. The one thing here the rules care about is that a tank is drawn
 * round the circle that catches a direct hit (14 px about 7 px above the
 * ground it stands on), so a shell that looks like a hit is one.
 */
import { createSheet, drawPuff, hash01, keep, shadeColor, type Cut, type Sheet } from '../engine';
import sheetUrl from './assets/tanks.webp?url';
import { BARREL_LEN, EXPLOSION_TIME, HEIGHT, TANK_H, WIDTH, type Shot, type Tank } from './match';
import { TAU, disc, poly } from './backdrops';
import { FRAMES, GUN_STEP, SHEET_SCALE } from './sheet';

type Ctx = CanvasRenderingContext2D;

/** Team colours by tank index. */
export const TANK_COLORS = ['#2487ff', '#f0353f'] as const;
const INK = '#1b1a2b';
const MONO = 'ui-monospace, Menlo, Consolas, monospace';

export interface TankLook {
  index: number;
  /** Draw-clock seconds. */
  clock: number;
  /** Where the gun points, in degrees, which may be on its way to the tank's own angle. */
  angle: number;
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
    ctx.quadraticCurveTo(x + s * 0.3 * k, y + s * 0.2 * k, x, y + s * 0.2 * k);
    ctx.quadraticCurveTo(x - s * 0.3 * k, y + s * 0.2 * k, x - s * 0.42 * k, y);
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

/**
 * The tanks are modelled and rendered (`scripts/arcade/tanks.py`): hull and
 * dome are one picture, and the gun turns about the middle of the dome, which
 * is the point the match fires from. Both are modelled facing right.
 */
let sheets: Sheet | null = null;
/** Called as the page opens, so that the picture is there before the first round is. */
export const loadTanks = (): Sheet => (sheets ??= createSheet(sheetUrl, SHEET_SCALE));
const TEAM = [
  { hull: FRAMES.blueHull, barrel: FRAMES.blueBarrel, collar: FRAMES.blueCollar },
  { hull: FRAMES.redHull, barrel: FRAMES.redBarrel, collar: FRAMES.redCollar }
] as const;
/** Where the exhaust and the foot of the aerial are on the hull, measured from the ground. */
const PIPE = { x: -17.1, y: -13.6 };
const AERIAL = { x: -10.6, y: -11 };

/** A stand-in for the tank whose picture has not come yet. */
function plainTank(ctx: Ctx, paint: string, gun: number | null): void {
  ctx.fillStyle = '#2b2d3a';
  ctx.beginPath();
  ctx.roundRect(-16, -8, 32, 8.4, 4);
  ctx.fill();
  ctx.strokeStyle = shadeColor(paint, 0.62);
  if (gun !== null) {
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(0, -TANK_H);
    ctx.lineTo(Math.cos(gun) * BARREL_LEN, -TANK_H - Math.sin(gun) * BARREL_LEN);
    ctx.stroke();
  }
  poly(ctx, [[-17, -7], [-14.5, -11.2], [10, -11.2], [17, -7]], paint);
  ctx.beginPath();
  ctx.arc(0, -TANK_H + 2.4, 7.8, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
}

export function drawTank(ctx: Ctx, tank: Tank, look: TankLook): void {
  const { index, clock, flashing } = look;
  const sheet = loadTanks();
  const wreck = tank.hp <= 0;
  const facing = index === 0 ? 1 : -1;
  const art = TEAM[index === 0 ? 0 : 1];
  const flare = flashing ? '#ffffff' : undefined;
  // The gun's elevation as the tank itself sees it, since the picture is of one facing right.
  const angle = facing > 0 ? look.angle : 180 - look.angle;

  ctx.save();
  ctx.translate(tank.x, tank.y);
  ctx.save();
  ctx.rotate(look.tilt);
  ctx.fillStyle = 'rgba(20, 12, 30, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 0.6, 19, 2.8, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Everything turns about the gun's pivot, so the dome stays round it whatever the slope.
  ctx.translate(0, -TANK_H);
  ctx.scale(facing, 1);
  const lean = look.tilt * facing;
  const hull = (paint: () => void) => {
    ctx.save();
    ctx.rotate(lean);
    ctx.translate(0, TANK_H);
    paint();
    ctx.restore();
  };

  if (!sheet.ready) {
    hull(() => plainTank(ctx, wreck ? '#59525a' : (flare ?? TANK_COLORS[index]), wreck ? null : (angle * Math.PI) / 180 + lean));
  } else if (wreck) {
    hull(() => sheet?.draw(ctx, art.hull[2]));
  } else {
    // Whip aerial and its pennant, streaming down the wind.
    hull(() => {
      const wind = look.wind * facing;
      const tip = { x: AERIAL.x + wind * 0.05, y: AERIAL.y - 19 };
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(AERIAL.x, AERIAL.y);
      ctx.quadraticCurveTo(AERIAL.x, AERIAL.y - 11, tip.x, tip.y);
      ctx.stroke();
      const fly = wind < 0 ? -1 : 1;
      poly(ctx, [[tip.x, tip.y], [tip.x + fly * 8.5, tip.y + 2.4 + Math.sin(clock * 8) * 1.2], [tip.x, tip.y + 4.8]], flare ?? (index === 0 ? '#ffe04a' : '#ffffff'));
    });
    const at = Math.max(0, Math.min(art.barrel.length - 1, Math.round(angle / GUN_STEP)));
    /** A picture of the gun, turned the last degree or two between one rendering and the next. */
    const gun = (cut: Cut, back: number) => {
      ctx.save();
      const rad = (angle * Math.PI) / 180;
      ctx.translate(-Math.cos(rad) * back, Math.sin(rad) * back);
      ctx.rotate(((at * GUN_STEP - angle) * Math.PI) / 180);
      ctx.translate(0, TANK_H);
      sheet?.draw(ctx, cut, flare, 0.85);
      ctx.restore();
    };
    gun(art.barrel[at], look.recoil * 7);
    hull(() => sheet?.draw(ctx, art.hull[tank.hp <= 60 ? 1 : 0], flare, 0.85));
    gun(art.collar[at], look.recoil * 1.2);
  }

  hull(() => {
    // Smoke and fire go straight up, whatever the hull is standing on.
    const upright = (x: number, y: number, paint: () => void) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-lean);
      ctx.scale(facing, 1);
      paint();
      ctx.restore();
    };
    if (wreck) {
      upright(-6, -12, () => {
        smokeColumn(ctx, 0, -8, clock, look.wind, true);
        flame(ctx, -4 * facing, 1, 13, clock, 1);
        flame(ctx, 0, 0.5, 18, clock, 4);
      });
      upright(9, -10.5, () => flame(ctx, 0, 0, 9, clock, 7));
    } else if (tank.hp <= 35) {
      upright(-11, -11, () => {
        smokeColumn(ctx, 0, -3, clock, look.wind, false);
        flame(ctx, 0, 0, 9, clock, 2);
      });
    } else {
      // Idling: a few puffs from the exhaust.
      upright(PIPE.x, PIPE.y, () => {
        for (let k = 0; k < 3; k++) {
          const t = (clock * 0.7 + k / 3) % 1;
          ctx.globalAlpha = (1 - t) * 0.45;
          disc(ctx, -facing * t * 7, -1 - t * 9, 1.2 + t * 2.6, '#f1eef4');
        }
        ctx.globalAlpha = 1;
      });
    }
  });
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
  // Under the tracks, where no line of fire ever crosses it; over the tank
  // only where the ground is too near the frame's foot to hold it.
  const under = tank.y + 12 + 16 * k < HEIGHT;
  ctx.translate(tank.x, under ? tank.y + 12 + 8 * k : tank.y - 44);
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
  label(ctx, name, 0, under ? 16 : -9, 11, '#ffffff');
  if (active) {
    const y = (under ? -(12 + 8 * k + 50) / k : -25) + Math.sin(clock * 5) * 2.4;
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

/** Wind on its own plate: the word and number, and a sock that fills with it. Returns how far it reaches either side of `x`. */
export function drawWind(ctx: Ctx, word: string, wind: number, x: number, k: number, clock: number): number {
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
  return (w / 2) * k;
}

/** The gunner's line: straight along the barrel, as long as the power is high. */
export function straightLine(tank: Tank): { x: number; y: number }[] {
  const rad = (tank.angle * Math.PI) / 180;
  const at = (d: number) => ({ x: tank.x + Math.cos(rad) * d, y: tank.y - TANK_H - Math.sin(rad) * d });
  return [at(BARREL_LEN), at(BARREL_LEN + 14 + tank.power * 1.1)];
}

/**
 * Dots marching along `line`, with an arrowhead in the tank's colour at its
 * end. A line that ends over the top of the board has it on the edge instead,
 * above where the line really ends, clear of the wind's `plate`.
 */
export function drawAim(ctx: Ctx, line: { x: number; y: number }[], index: number, clock: number, plate: { half: number; foot: number }): void {
  if (line.length < 2) return;
  const long = line.reduce((sum, p, i) => (i ? sum + Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y) : 0), 0);
  const gap = long > 160 ? 14 : 10;
  let next = 6 + ((clock * 16) % gap);
  let gone = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const step = Math.hypot(b.x - a.x, b.y - a.y);
    for (; next < gone + step && next < long; next += gap) {
      const t = (next - gone) / step;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const r = 3.1 - (next / long) * 1.2;
      disc(ctx, x, y, r + 1.4, 'rgba(22, 18, 40, 0.75)');
      disc(ctx, x, y, r, '#ffffff');
    }
    gone += step;
  }
  const { x, y } = line[line.length - 1];
  if (y < 0) {
    const out = line.find(p => p.y < 0);
    if (out) {
      ctx.fillStyle = INK;
      ctx.fillRect(out.x - 2.5, 0, 5, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(out.x - 1, 0, 2, 8.5);
    }
    // Smaller the higher it is, as a shell up there is.
    const s = Math.max(0.55, 1 + y / 700);
    const at = Math.max(12, Math.min(WIDTH - 12, x));
    const top = Math.abs(at - WIDTH / 2) < plate.half + 14 ? plate.foot + 5 : 3;
    poly(ctx, [[at - 12 * s, 20 * s + top], [at, top - 2], [at + 12 * s, 20 * s + top]], '#ffffff');
    poly(ctx, [[at - 8 * s, 17.5 * s + top], [at, top + 2.5], [at + 8 * s, 17.5 * s + top]], TANK_COLORS[index]);
    return;
  }
  const from = line[line.length - 2];
  const rad = Math.atan2(from.y - y, x - from.x);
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
  // Smoke as one ribbon in three tones, fat and thin where it is old: puffs
  // laid side by side read as a string of beads.
  const lean = (i: number) => (1 - i / n) ** 1.5;
  for (const [tone, wide, alpha] of heavy
    ? ([['#3b3544', 1, 0.5], ['#6b6474', 0.62, 0.5], ['#a59eaa', 0.26, 0.45]] as const)
    : ([['#b9bccb', 1, 0.42], ['#eceef5', 0.66, 0.55], ['#ffffff', 0.3, 0.6]] as const)) {
    ctx.fillStyle = tone;
    for (let from = 0; from < n - 1; from += 6) {
      const to = Math.min(n - 1, from + 6);
      ctx.globalAlpha = alpha * Math.min(1, (0.1 + ((from + to) / 2 / n) * 1.3)) ;
      ctx.beginPath();
      const side = (i: number, s: number) => {
        const a = shot.trail[Math.max(0, i - 1)];
        const b = shot.trail[Math.min(n - 1, i + 1)];
        const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const curl = Math.sin(i * 0.55 + s) * lean(i) * 1.8;
        const half = ((heavy ? 2.4 : 1.7) + lean(i) * (heavy ? 5 : 3.4)) * wide + curl * wide;
        ctx.lineTo(shot.trail[i].x - ((b.y - a.y) / d) * half * s, shot.trail[i].y + ((b.x - a.x) / d) * half * s - lean(i) * 3);
      };
      for (let i = from; i <= to; i++) side(i, 1);
      for (let i = to; i >= from; i--) side(i, -1);
      ctx.closePath();
      ctx.fill();
    }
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

/** A blast's fire. The match holds a turn for EXPLOSION_TIME; the picture of it
 *  (engine `drawBlast`) runs on past that as a plume, so it cools in the air. */
export const BLAST_TIME = EXPLOSION_TIME * 2.1;

/** The light a blast throws on the air round it. */
export function drawGlare(ctx: Ctx, x: number, y: number, r: number, age: number): void {
  const p = age / (EXPLOSION_TIME * 0.9);
  if (p >= 1) return;
  const reach = r * 3.4;
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, reach);
  const a = (1 - p) ** 1.6;
  g.addColorStop(0, `rgba(255, 226, 150, ${0.6 * a})`);
  g.addColorStop(0.4, `rgba(255, 150, 70, ${0.26 * a})`);
  g.addColorStop(1, 'rgba(255, 120, 60, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
}

/** Seconds a blast's smoke hangs about after it. */
export const PLUME_TIME = 2.6;

/** The smoke after the fire: banks that climb, swell, lean on the wind and
 *  wear away to nothing over the crater. */
export function drawPlume(ctx: Ctx, x: number, y: number, r: number, age: number, wind: number): void {
  const u = Math.max(0, age - 0.25) / (PLUME_TIME - 0.25);
  if (u <= 0) return;
  const seed = Math.floor(x * 5 + y);
  for (let i = 0; i < 7; i++) {
    const kind = i % 3;
    const bank = keep(`plume${kind}`, () => {
      const sheet = document.createElement('canvas');
      sheet.width = 192;
      sheet.height = 168;
      const c = sheet.getContext('2d');
      if (c) {
        c.scale(3, 3);
        drawPuff(c, Array.from({ length: 8 }, (_, k) => ({
          x: 32 + Math.cos(k * 2.4) * (k ? 14 : 0) * (0.7 + hash01(k + kind * 9, 641) * 0.6),
          y: 28 + Math.sin(k * 2.4) * (k ? 11 : 0),
          r: 10 + hash01(k + kind * 9, 642) * 5
        })), ['#5f5866', '#857d89', '#aba3ad'], [0.4, -0.8]);
      }
      return sheet;
    });
    const rise = (0.35 + hash01(seed + i, 6) * 0.8) * (1 - (1 - u) ** 2);
    const life = 0.62 + hash01(seed + i, 9) * 0.38;
    // It thins by wearing away, never by going see-through: banks of glass are not smoke.
    const worn = Math.min(1, u * 9) * Math.max(0, 1 - (u / life) ** 1.7);
    const size = r * (0.4 + hash01(seed + i, 8) * 0.28) * (0.75 + u * 0.9) * worn;
    if (size < 0.6) continue;
    const px = x + (hash01(seed + i, 7) - 0.5) * r * (1 + u * 0.4) + wind * u * (0.5 + rise * 0.7);
    ctx.drawImage(bank, px - size, y - r * 0.1 - rise * (r * 0.9 + 30) - size * 0.88, size * 2, size * 1.76);
  }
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
