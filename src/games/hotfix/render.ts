/**
 * HOTFIX's drawing of everything that moves or tells: cars, people, bugs,
 * markers, weather, the dusk, and the head-up display. The town itself is
 * baked in `city.ts` and its water, boats, birds and smoke are `life.ts`.
 */
import { drawBlast, hash01, shadeColor, type Effects } from '../engine';
import { VIEW_H, VIEW_W, type Camera } from './city';
import { disc, type Ctx } from './paint';
import { glow, type View } from './life';
import { CITY, COLS, ROWS, T, TILE, districtAt, tileAt, type District, type Point } from './map';
import { BUST_FILL, CAR_SPECS, PLAYER_HP, type Bug, type Car, type Drone, type Person, type Pickup, type RunState, type Shot } from './run';

// --- Things that move ---------------------------------------------------------------


const CAR_SIZE: Record<Car['kind'], [number, number]> = {
  mini: [24, 13],
  saloon: [29, 14],
  taxi: [29, 14],
  van: [31, 15.5],
  coupe: [29, 14],
  panda: [29, 14]
};

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** One car facing east, centred on the origin. `wear` runs from 0, clean, to 3, burnt out. */
/** How many ways a car of one kind can be loaded up. */
const EXTRAS = 4;

/** What its owner has added: seams, wipers and handles on them all, then a roof rack, a sunroof or a sticker. */
function paintTrim(ctx: Ctx, kind: Car['kind'], color: string, extra: number, l: number, w: number): void {
  const rect = (fill: string, x: number, y: number, rw: number, rh: number) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, rw, rh);
  };
  // Bonnet seams, door shuts and handles, plates, bumpers.
  rect('rgba(20, 12, 30, 0.35)', l * 0.4, -w + 2.2, 0.5, w * 2 - 4.4);
  rect('rgba(255, 255, 255, 0.35)', l * 0.52, -w + 3, l * 0.3, 0.6);
  for (const side of [-1, 1]) {
    rect('rgba(20, 12, 30, 0.5)', l * 0.02, side * (w - 1.1) - 0.8, 0.5, 1.6);
    rect('#f1f5f9', -l * 0.12, side * (w - 0.9) - 0.3, 1.8, 0.6);
    rect('#ffb224', l - 3.6, side * (w - 1.2) - 0.6, 1.4, 1.2);
  }
  rect('#ffe48a', -l + 0.2, -2.2, 0.9, 4.4);
  rect('#d8dee8', l - 0.7, -w + 2.6, 0.7, w * 2 - 5.2);
  if (kind === 'van') {
    if (extra % 2) {
      // Ladders on the roof.
      for (const y of [-3.4, 0.6, 1.8, 5.2]) rect('#8a93a5', -l + 2, y - 0.8, l * 1.05, 0.9);
      for (let k = 0; k < 6; k++) rect('#8a93a5', -l + 3 + k * 2.7, -3.4, 0.8, k % 2 ? 4 : 8.4);
    } else {
      disc(ctx, -l * 0.42, 0, 3.4, color);
      rect('#fbf7ee', -l * 0.42 - 1.8, -0.7, 3.6, 1.4);
    }
    return;
  }
  if (kind === 'taxi' || kind === 'panda') return;
  const mid = -l * 0.16;
  if (extra === 1) {
    // Off on holiday: bars, two cases and a bag.
    rect('#3a3542', mid - 5, -w + 2.6, 1, w * 2 - 5.2);
    rect('#3a3542', mid + 3.4, -w + 2.6, 1, w * 2 - 5.2);
    rect('#8a4f2a', mid - 4.4, -4, 5, 4.2);
    rect('#c07a44', mid - 4.4, -4, 5, 1);
    rect('#2f7f9f', mid - 3.6, 0.8, 6.4, 3.2);
    rect('#e8c04a', mid + 1.2, -3.6, 2.6, 3.6);
  } else if (extra === 2) {
    // A surfboard, for the other coast.
    ctx.fillStyle = '#fff6dc';
    ctx.beginPath();
    ctx.ellipse(mid, 0, 9, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 12, 30, 0.6)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    rect('#ff6b4a', mid - 6, -0.5, 13, 1);
    rect('#3a3542', mid - 3.6, -2.6, 0.9, 5.2);
    rect('#3a3542', mid + 3, -2.6, 0.9, 5.2);
  } else if (extra === 3) {
    rect('#1f3a50', mid - 2.6, -2.8, 5, 5.6);
    rect('rgba(168, 222, 245, 0.8)', mid - 2, -2.2, 1.4, 4.4);
    rect('#f8fafc', -l + 2.4, -w + 3.2, 1.6, 1.6);
  }
}

function paintCar(ctx: Ctx, kind: Car['kind'], color: string, wear: number, extra: number): void {
  const [len, wid] = CAR_SIZE[kind];
  const l = len / 2;
  const w = wid / 2;
  const rect = (fill: string, x: number, y: number, rw: number, rh: number) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, rw, rh);
  };
  /** The same part on both flanks. */
  const pair = (fill: string, x: number, y: number, rw: number, rh: number) => {
    rect(fill, x, -y - rh, rw, rh);
    rect(fill, x, y, rw, rh);
  };
  pair('#1b1a22', l * 0.42, w - 1.2, 5.4, 2.2);
  pair('#1b1a22', -l * 0.76, w - 1.2, 5.4, 2.2);
  const burnt = wear >= 3;
  const body = burnt ? '#3a3230' : shadeColor(color, 1 - wear * 0.1);
  roundRect(ctx, -l, -w, len, wid, kind === 'van' ? 2.5 : 4.5);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 12, 30, 0.8)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (burnt) {
    rect('#171313', -l + 6, -w + 2, len * 0.55, wid - 4);
    rect('#5a4a42', -l + 8, -w + 3, 5, wid - 6);
    rect('#5a4a42', 1, -w + 3, 2, wid - 6);
    for (let k = 0; k < 9; k++) disc(ctx, -l + 3 + hash01(k, 3) * (len - 6), -w + 2 + hash01(k, 4) * (wid - 4), 1.2, k % 3 ? '#6e625b' : '#8a4b2a');
    return;
  }
  // Bonnet and boot catch the sky; the shoulder line runs along each flank.
  rect(shadeColor(body, 1.16), l * 0.42, -w + 2.4, l * 0.44, wid - 4.8);
  pair(shadeColor(body, 0.78), -l + 3, w - 1.4, len - 7, 0.9);
  const glass = '#27506e';
  const shine = '#a8def5';
  if (kind === 'van') {
    // A cab in the van's own colour, and a white box behind it.
    ctx.fillStyle = glass;
    ctx.fillRect(l * 0.3, -w + 1.8, 4, wid - 3.6);
    rect(shine, l * 0.3 + 0.8, -w + 2.6, 1.4, 4);
    rect('#fbf7ee', -l + 1, -w + 1, len * 0.6, wid - 2);
    rect(shadeColor(color, 1.05), -l + 1, -1.6, len * 0.6, 3.2);
    for (let k = 0; k < 4; k++) rect('rgba(60, 40, 60, 0.2)', -l + 4 + k * 4.4, -w + 1.4, 0.8, wid - 2.8);
  } else {
    const front = kind === 'coupe' ? l * 0.2 : l * 0.34;
    const back = kind === 'mini' ? -l * 0.72 : kind === 'coupe' ? -l * 0.62 : -l * 0.62;
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(front + 3.6, -w + 2.6);
    ctx.lineTo(front + 4.4, 0);
    ctx.lineTo(front + 3.6, w - 2.6);
    ctx.lineTo(back - 2, w - 2.2);
    ctx.lineTo(back - 2.6, 0);
    ctx.lineTo(back - 2, -w + 2.2);
    ctx.closePath();
    ctx.fill();
    const roof = kind === 'mini' ? '#fffaf0' : shadeColor(body, 1.1);
    roundRect(ctx, back + 1.6, -w + 2.9, front - back - 3, wid - 5.8, 2);
    ctx.fillStyle = roof;
    ctx.fill();
    pair(body, (front + back) / 2 - 0.5, w - 3.2, 1.3, 1.4);
    ctx.strokeStyle = shine;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(front + 1.2, -w + 3.6);
    ctx.lineTo(front + 2.6, -0.8);
    ctx.stroke();
    rect('rgba(255, 255, 255, 0.5)', back + 3, -w + 3.7, front - back - 7, 1);
    pair(body, front + 1.5, w - 0.2, 1.8, 1.5);
  }
  if (kind === 'mini') pair('#fffaf0', l * 0.42, 1.1, l * 0.44, 1.4);
  if (kind === 'coupe') {
    pair('rgba(255, 255, 255, 0.92)', l * 0.4, 0.5, l * 0.5, 1.5);
    pair('rgba(255, 255, 255, 0.92)', -l * 0.52, 0.5, l * 0.6, 1.5);
    rect(shadeColor(body, 0.7), -l + 0.4, -w + 0.8, 2.2, wid - 1.6);
  }
  if (kind === 'taxi') {
    // Black, with the yellow doors of a Barcelona cab and an Edinburgh cab's lamp.
    pair('#ffcf1f', -l * 0.34, w - 2.6, l * 0.72, 2.6);
    rect('#1b1a22', -2.8, -3.4, 4.6, 6.8);
    rect('#ffe14d', -2.2, -2.8, 3.4, 5.6);
  }
  if (kind === 'panda') {
    for (let i = 0; i < 6; i++) {
      pair(i % 2 ? '#ffe14d' : '#1d4ed8', -l + 2.6 + i * 3.9, w - 2.5, 3.9, 2.5);
    }
    rect('#1d4ed8', l * 0.5, -1.4, 4, 2.8);
    rect('#2b2733', -2.4, -w + 2.4, 3.6, wid - 4.8);
  }
  pair('#fff9d6', l - 2.2, w - 4.2, 2.2, 3);
  pair('#ff3b30', -l, w - 4, 1.6, 2.8);
  rect('rgba(20, 12, 30, 0.6)', l - 1.1, -2.4, 1.1, 4.8);
  paintTrim(ctx, kind, body, extra, l, w);
  if (wear >= 1) {
    for (let k = 0; k < wear * 4; k++) rect('rgba(50, 36, 40, 0.6)', -l + 2 + hash01(k, 7) * (len - 6), -w + 1 + hash01(k, 8) * (wid - 4), 3.4, 1);
  }
  if (wear >= 2) {
    rect('rgba(30, 22, 26, 0.55)', l * 0.4, -w + 1.4, l * 0.5, wid * 0.55);
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      ctx.moveTo(l * 0.36, 0);
      ctx.lineTo(l * 0.36 + Math.cos(k * 1.3) * 4, Math.sin(k * 1.3) * 4);
    }
    ctx.stroke();
  }
}

const CAR_SCALE = 5;
const carSprites = new Map<string, HTMLCanvasElement>();
function carSprite(kind: Car['kind'], color: string, wear: number, extra: number): HTMLCanvasElement {
  const key = `${kind}${color}${wear}${extra}`;
  let sprite = carSprites.get(key);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = 40 * CAR_SCALE;
    sprite.height = 24 * CAR_SCALE;
    const s = sprite.getContext('2d');
    if (s) {
      s.scale(CAR_SCALE, CAR_SCALE);
      s.translate(20, 12);
      paintCar(s, kind, color, wear, extra);
    }
    carSprites.set(key, sprite);
  }
  return sprite;
}

export function drawCar(ctx: Ctx, car: Car, clock: number): void {
  const [len, wid] = CAR_SIZE[car.kind];
  ctx.save();
  ctx.translate(car.x + 4, car.y + 5.5);
  ctx.rotate(car.angle);
  roundRect(ctx, -len / 2, -wid / 2, len, wid, 4);
  ctx.fillStyle = 'rgba(44, 32, 74, 0.36)';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const hurt = 1 - Math.max(0, car.hp) / CAR_SPECS[car.kind].hp;
  const wear = car.dead > 0 ? 3 : hurt > 0.6 ? 2 : hurt > 0.25 ? 1 : 0;
  // The run's taxi black is nearly the shadows' own; a cab in the sun is a shade up from it.
  ctx.drawImage(carSprite(car.kind, car.color === '#111827' ? '#33333f' : car.color, wear, wear > 2 ? 0 : car.id % EXTRAS), -20, -12, 40, 24);
  if (car.kind === 'panda' && !car.dead) {
    const flash = Math.floor(clock * 6) % 2 === 0;
    const on = car.driver === 'cop';
    if (on) {
      // The light the bar throws on the street, one side and then the other.
      const r = 30;
      ctx.globalAlpha = 0.5;
      ctx.drawImage(glow(flash ? '255, 50, 60' : '40, 110, 255'), -r, (flash ? -9 : 9) - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = !on ? '#8a93a5' : flash ? '#ff2d3d' : '#7f1d1d';
    ctx.fillRect(-1.8, -wid / 2 + 2.8, 2.6, wid / 2 - 3);
    ctx.fillStyle = !on ? '#8a93a5' : flash ? '#1e3a8a' : '#3aa0ff';
    ctx.fillRect(-1.8, 0.2, 2.6, wid / 2 - 3);
  }
  if (!car.dead && car.driver !== 'none') {
    // A breath of exhaust, and more of it the worse it is running.
    const puffs = hurt > 0.6 ? 3 : 1;
    for (let k = 0; k < puffs; k++) {
      const age = (clock * 1.6 + car.id * 0.37 + k / puffs) % 1;
      ctx.globalAlpha = (hurt > 0.6 ? 0.5 : 0.26) * (1 - age);
      disc(ctx, -len / 2 - 2 - age * 9, 3 + Math.sin(age * 5 + car.id) * 1.6, 1.4 + age * 3, hurt > 0.6 ? '#4a444e' : '#f1f0f4');
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (car.burning > 0) drawFlames(ctx, car.x, car.y, 1, clock);
  else if (car.dead > 0 && car.dead < 6) drawFlames(ctx, car.x, car.y, 1 - car.dead / 6, clock);
}

/** Flames standing off a car, leaning with the wind. */
function drawFlames(ctx: Ctx, x: number, y: number, size: number, clock: number): void {
  const r = 34 * (0.5 + size * 0.5);
  ctx.globalAlpha = 0.6 * size;
  ctx.drawImage(glow('255, 140, 40'), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
  for (const [color, scale] of [['#e8381f', 1], ['#ff9a1f', 0.7], ['#fff0a0', 0.4]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const fx = x - 9 + k * 4.5;
      const fy = y + 4 - (k % 2) * 4;
      const tall = (10 + 5 * Math.sin(clock * 13 + k * 2.1) + 3 * Math.sin(clock * 23 + k)) * size * scale;
      const wide = 4.4 * size * scale;
      ctx.moveTo(fx - wide, fy);
      ctx.quadraticCurveTo(fx - wide, fy - tall * 0.5, fx + 2 + Math.sin(clock * 9 + k) * 1.5, fy - tall);
      ctx.quadraticCurveTo(fx + wide, fy - tall * 0.5, fx + wide, fy);
      ctx.quadraticCurveTo(fx, fy + wide * 0.9, fx - wide, fy);
    }
    ctx.fill();
  }
}

const COATS = ['#ff7a2f', '#3b82f6', '#a855f7', '#ef4444', '#fbbf24', '#64748b', '#fffaf0', '#db2777', '#4d9c3a'];
const HAIR = ['#2a2024', '#7a4420', '#c48a3a', '#f1f1f1', '#4a2a1a', '#c2512a'];
const SKIN = ['#f3c9a5', '#d99e73', '#a86b45', '#7a4a30', '#ffdcc0'];
const HATS = ['#ef4444', '#fde68a', '#2563eb', '#16a34a'];

const DOGS = ['#c98a4a', '#3a3038', '#f4efe6', '#8a5a3a'];

/** A dog on a lead, trotting at heel. It goes where its person goes, so it is as safe as they are. */
function drawDog(ctx: Ctx, person: Person, moving: boolean, time: number): void {
  const a = person.facing;
  const side = person.look * 97 % 1 < 0.5 ? 1 : -1;
  const x = person.x + Math.cos(a) * 5 - Math.sin(a) * 9 * side;
  const y = person.y + Math.sin(a) * 5 + Math.cos(a) * 9 * side;
  const coat = DOGS[Math.floor((person.look * 61) % 1 * DOGS.length)];
  ctx.strokeStyle = '#d23b3b';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(person.x - Math.sin(a) * 5 * side, person.y + Math.cos(a) * 5 * side);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(44, 32, 74, 0.3)';
  ctx.fillRect(-3, 0.6, 8, 3.6);
  ctx.rotate(a);
  const trot = moving ? Math.sin(time * 16 + person.look * 30) * 1.4 : 0;
  ctx.fillStyle = shadeColor(coat, 0.7);
  for (const [lx, ly] of [[-3 + trot, -2.5], [-3 - trot, 1.3], [2 - trot, -2.5], [2 + trot, 1.3]]) ctx.fillRect(lx, ly, 1.6, 1.3);
  ctx.fillStyle = coat;
  ctx.fillRect(-4.2, -1.8, 8, 3.6);
  ctx.strokeStyle = coat;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(-7, Math.sin(time * 14 + person.look * 9) * 2);
  ctx.stroke();
  disc(ctx, 5, 0, 2, coat);
  ctx.fillStyle = shadeColor(coat, 0.6);
  ctx.fillRect(3.6, -2.6, 1.8, 1.4);
  ctx.fillRect(3.6, 1.2, 1.8, 1.4);
  ctx.fillRect(6.6, -0.6, 1.2, 1.2);
  ctx.fillStyle = '#d23b3b';
  ctx.fillRect(2.6, -1.8, 0.9, 3.6);
  ctx.restore();
}

/** A penguin from above, facing along x. */
function paintPenguin(ctx: Ctx): void {
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(1.5, -4, 4, 2.6);
  ctx.fillRect(1.5, 1.4, 4, 2.6);
  ctx.fillStyle = '#17202e';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0, 0, 6, 5.4, 0, 0, Math.PI * 2);
  ctx.moveTo(-1, -5);
  ctx.lineTo(-5, -8);
  ctx.lineTo(1.5, -5);
  ctx.moveTo(-1, 5);
  ctx.lineTo(-5, 8);
  ctx.lineTo(1.5, 5);
  ctx.stroke();
  ctx.fill();
  disc(ctx, 2.2, 0, 3.4, '#ffffff');
  disc(ctx, 0.6, 0, 3.4, '#17202e');
  ctx.fillStyle = '#ff9a1f';
  ctx.beginPath();
  ctx.moveTo(3.6, -1.6);
  ctx.lineTo(7.4, 0);
  ctx.lineTo(3.6, 1.6);
  ctx.fill();
}

export function drawPerson(ctx: Ctx, person: Person, raining: boolean, time: number): void {
  const lying = person.state === 'down' || person.state === 'dive';
  ctx.fillStyle = 'rgba(44, 32, 74, 0.34)';
  ctx.beginPath();
  ctx.ellipse(person.x + 3.5, person.y + 4.5, 6.5, 3.4, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(person.x, person.y);
  const moving = person.state === 'walk' && Math.hypot(person.tx - person.x, person.ty - person.y) > 2;
  if (person.penguin) {
    ctx.rotate(person.facing + (moving ? Math.sin(time * 9 + person.look * 9) * 0.28 : 0));
    paintPenguin(ctx);
    ctx.restore();
    return;
  }
  const belongings = (person.look * 211) % 1;
  if (belongings < 0.16 && person.state === 'walk') {
    ctx.restore();
    drawDog(ctx, person, moving, time);
    ctx.save();
    ctx.translate(person.x, person.y);
  }
  ctx.rotate(person.facing);
  const roll = (n: number) => (person.look * n) % 1;
  const coat = COATS[Math.floor(person.look * COATS.length)];
  const skin = SKIN[Math.floor(roll(71) * SKIN.length)];
  const step = moving ? Math.sin(time * 11 + person.look * 40) * 3 : 0;
  ctx.fillStyle = roll(19) < 0.5 ? '#35507a' : '#4a3b46';
  if (lying) {
    ctx.fillRect(-9, -3.4, 7, 2.6);
    ctx.fillRect(-9, 0.8, 7, 2.6);
  } else {
    ctx.fillRect(-1.6 + step, -3.4, 3.6, 2.4);
    ctx.fillRect(-1.6 - step, 1, 3.6, 2.4);
  }
  // Arms, swinging against the legs; out in front of a dive.
  const reach = lying ? 6 : 0;
  disc(ctx, 0.6 - step * 0.9 + reach, -5.4, 1.4, skin);
  disc(ctx, 0.6 + step * 0.9 + reach, 5.4, 1.4, skin);
  ctx.fillStyle = coat;
  ctx.strokeStyle = 'rgba(30, 16, 40, 0.7)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(0, 0, lying ? 6 : 3.3, 5.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const dress = roll(29);
  if (dress < 0.25) {
    ctx.fillStyle = COATS[Math.floor(roll(43) * COATS.length)];
    ctx.fillRect(-4.6, -2.6, 2.6, 5.2);
  } else if (dress < 0.45) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillRect(-2.6, -3.6, 5, 1.1);
    ctx.fillRect(-2.6, 2.5, 5, 1.1);
  }
  if (!lying && belongings > 0.62) {
    if (belongings < 0.76) {
      // The shopping, one bag a side.
      for (const side of [-1, 1]) {
        ctx.fillStyle = side < 0 ? '#fffaf0' : '#f2a33a';
        ctx.fillRect(-1.6 + step * side * 0.9, side * 7 - 1.4, 4, 2.8);
        ctx.fillStyle = 'rgba(30, 16, 40, 0.35)';
        ctx.fillRect(-1.6 + step * side * 0.9, side * 7 + 0.6, 4, 0.8);
      }
    } else if (belongings < 0.88) {
      // Reading their phone.
      ctx.fillStyle = '#1f2433';
      ctx.fillRect(4.4, -1.6, 2.2, 3.4);
      ctx.fillStyle = '#9fe4ff';
      ctx.fillRect(4.8, -1.1, 1.4, 2.4);
    } else {
      // A coffee, held out in front.
      disc(ctx, 4.6, 3.2, 1.7, '#ffffff');
      disc(ctx, 4.6, 3.2, 1, '#7a4a28');
    }
  }
  const head = lying ? 6 : 0.8;
  disc(ctx, head + 0.9, 0, 2.7, skin);
  const hat = roll(83);
  if (hat < 0.24) {
    const color = HATS[Math.floor(roll(13) * HATS.length)];
    disc(ctx, head, 0, hat < 0.12 ? 4 : 3, color);
    disc(ctx, head, 0, hat < 0.12 ? 2.3 : 1, 'rgba(255, 255, 255, 0.5)');
  } else {
    disc(ctx, head - 0.3, 0, 2.7, HAIR[Math.floor(person.look * 37) % HAIR.length]);
    if (hat > 0.8) disc(ctx, head - 3, 0, 1.5, HAIR[Math.floor(person.look * 37) % HAIR.length]);
  }
  ctx.restore();
  if (person.state === 'fist') {
    disc(ctx, person.x, person.y - 13 - Math.abs(Math.sin(time * 14)) * 3, 6, '#ffffff');
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', person.x, person.y - 9 - Math.abs(Math.sin(time * 14)) * 3);
  } else if (raining && !lying && person.look > 0.35) {
    // It rains here. Most people came prepared.
    const color = COATS[Math.floor(person.look * 53) % COATS.length];
    for (let k = 0; k < 8; k++) {
      ctx.fillStyle = k % 2 ? shadeColor(color, 0.82) : color;
      ctx.beginPath();
      ctx.moveTo(person.x, person.y);
      ctx.arc(person.x, person.y, 8.5, (k * Math.PI) / 4, ((k + 1) * Math.PI) / 4);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(30, 16, 40, 0.6)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(person.x, person.y, 8.5, 0, Math.PI * 2);
    ctx.stroke();
    disc(ctx, person.x, person.y, 1, '#ffffff');
  }
}

/** The pointer that hangs over the player, on foot or at the wheel: white-edged, so it holds against any roof or road. */
export function drawYou(ctx: Ctx, x: number, y: number, clock: number): void {
  const top = y - 24 + Math.sin(clock * 5) * 2;
  ctx.beginPath();
  ctx.moveTo(x - 6.5, top);
  ctx.lineTo(x + 6.5, top);
  ctx.lineTo(x, top + 8.5);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#17202e';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.fillStyle = '#00c9ae';
  ctx.fill();
  ctx.lineJoin = 'miter';
}

export function drawPlayer(ctx: Ctx, run: RunState, clock: number): void {
  const p = run.player;
  if (p.car) return;
  // A lit ring under the feet: the one person who matters is never lost in the crowd.
  const r = 12.5 + Math.sin(clock * 5) * 1.2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.fill();
  ctx.strokeStyle = '#0b3b3a';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = '#2ff5d6';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(44, 32, 74, 0.4)';
  ctx.beginPath();
  ctx.ellipse(p.x + 4, p.y + 5, 7.5, 4, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.scale(1.28, 1.28);
  const swing = Math.sin(p.stride / 5) * 3;
  ctx.fillStyle = '#27304a';
  ctx.fillRect(-1.6 + swing, -3.6, 4, 2.6);
  ctx.fillRect(-1.6 - swing, 1, 4, 2.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(1.6 + swing, -3.6, 1.2, 2.6);
  ctx.fillRect(1.6 - swing, 1, 1.2, 2.6);
  if (p.weapon) {
    // Both hands on whatever it is.
    ctx.fillStyle = '#17202e';
    const long = p.weapon === 'pistol' ? 6 : p.weapon === 'smg' ? 9 : 12;
    ctx.fillRect(3, 1.4, long, p.weapon === 'rocket' ? 3.6 : 2.2);
    if (p.weapon === 'rocket') {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(3 + long, 1.4, 2.5, 3.6);
    }
    disc(ctx, 4.4, 0.6, 1.5, '#f3c9a5');
    disc(ctx, 5.8, 3.4, 1.5, '#f3c9a5');
  } else {
    disc(ctx, 0.6 - swing * 0.8, -5.6, 1.5, '#f3c9a5');
    disc(ctx, 0.6 + swing * 0.8, 5.6, 1.5, '#f3c9a5');
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.8, 6, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.strokeStyle = '#0b3b3a';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#00c9ae';
  ctx.fill();
  // On-call hi-vis, and the laptop bag that never leaves.
  ctx.fillStyle = '#fdf04a';
  ctx.fillRect(-2.6, -4, 5.2, 1.3);
  ctx.fillRect(-2.6, 2.7, 5.2, 1.3);
  ctx.fillStyle = '#ff6a3d';
  ctx.fillRect(-6, -3, 3.6, 6);
  ctx.fillStyle = '#ffd9b8';
  ctx.fillRect(-5, -1.6, 1.4, 3.2);
  disc(ctx, 1.6, 0, 2.9, '#f3c9a5');
  disc(ctx, 0.5, 0, 3, '#3a2417');
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0.5, -3);
  ctx.lineTo(0.5, 3);
  ctx.stroke();
  ctx.restore();
  if (p.stun > 0) {
    for (let k = 0; k < 3; k++) {
      const a = clock * 7 + (k * Math.PI * 2) / 3;
      disc(ctx, p.x + Math.cos(a) * 10, p.y - 10 + Math.sin(a) * 3.5, 2.6, '#7a4a00');
      disc(ctx, p.x + Math.cos(a) * 10, p.y - 10 + Math.sin(a) * 3.5, 1.8, '#ffe14d');
    }
  }
}

export function drawBug(ctx: Ctx, bug: Bug, clock: number): void {
  const wanted = bug.gold || bug.bash;
  if (wanted) {
    const r = 17 + Math.sin(clock * 8) * 2.5;
    ctx.globalAlpha = 0.95;
    ctx.drawImage(glow(bug.gold ? '255, 214, 40' : '255, 122, 40'), bug.x - r, bug.y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(44, 32, 74, 0.32)';
  ctx.beginPath();
  ctx.ellipse(bug.x + 2.5, bug.y + 3.5, 7, 5, bug.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(bug.x, bug.y);
  ctx.rotate(bug.angle);
  ctx.strokeStyle = '#1b1426';
  ctx.lineWidth = 1.3;
  const wiggle = Math.sin(clock * 30 + bug.x) * 1.6;
  ctx.beginPath();
  for (const lx of [-3.5, 0, 3.5]) {
    const w = lx ? wiggle : -wiggle;
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx + w, -5);
    ctx.lineTo(lx + w - 1.5, -8);
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx - w, 5);
    ctx.lineTo(lx - w - 1.5, 8);
  }
  ctx.moveTo(6, -1);
  ctx.quadraticCurveTo(9, -2, 10, -4.5);
  ctx.moveTo(6, 1);
  ctx.quadraticCurveTo(9, 2, 10, 4.5);
  ctx.stroke();
  disc(ctx, 5.4, 0, 2.9, '#1b1426');
  disc(ctx, 6.6, -1.5, 0.9, '#ffffff');
  disc(ctx, 6.6, 1.5, 0.9, '#ffffff');
  const shell = bug.gold ? '#ffc71f' : bug.bash ? '#ff7a2f' : '#58b530';
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.ellipse(-1, 0, 6.4, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(5, 0);
  ctx.stroke();
  for (const [ox, oy] of [[-3.5, -2.4], [1, -2.6], [-3.5, 2.4], [1, 2.6]]) disc(ctx, ox, oy, 1.1, '#1b1426');
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(-3, -3.9, 4, 1);
  ctx.restore();
}

const PICKUP_COLOR: Record<Pickup['kind'], string> = { pistol: '#7fb2ea', smg: '#ffb02e', rocket: '#ff5a4a', coffee: '#c98a4b', bash: '#8fd23f' };

/** What a crate holds, or the gun in hand, as a small drawing about 14 pixels wide centred on the origin. */
function drawIcon(ctx: Ctx, kind: Pickup['kind'], x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  const rect = (fill: string, rx: number, ry: number, w: number, h: number) => {
    ctx.fillStyle = fill;
    ctx.fillRect(rx, ry, w, h);
  };
  const ink = '#1b1426';
  switch (kind) {
    case 'pistol':
      rect(ink, -6, -4, 12, 4.4);
      rect(ink, -6, 0, 4.4, 5.5);
      rect(ink, -1.4, 0, 3, 2.4);
      rect('#dbe7f5', -5, -3, 10, 1.4);
      break;
    case 'smg':
      rect(ink, -7, -4, 12, 4.4);
      rect(ink, 5, -3, 3, 1.8);
      rect(ink, -6, 0, 3, 4.5);
      rect(ink, -1, 0, 3, 6);
      rect('#fff3d6', -6, -3, 9, 1.3);
      break;
    case 'rocket':
      ctx.rotate(-0.6);
      rect(ink, -6, -2.8, 10, 5.6);
      rect('#ffffff', -5, -1.8, 8, 3.6);
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(4, -2.8);
      ctx.lineTo(8.5, 0);
      ctx.lineTo(4, 2.8);
      ctx.moveTo(-6, -2.8);
      ctx.lineTo(-8.5, -5);
      ctx.lineTo(-3, -2.8);
      ctx.moveTo(-6, 2.8);
      ctx.lineTo(-8.5, 5);
      ctx.lineTo(-3, 2.8);
      ctx.fill();
      break;
    case 'coffee':
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(4.5, 0.6, 2.6, -1.4, 1.4);
      ctx.stroke();
      rect(ink, -5.5, -3.4, 10.4, 8.4);
      rect('#ffffff', -4.3, -2.4, 8, 6.2);
      rect('#6b3a1c', -4.3, -2.4, 8, 2);
      break;
    case 'bash':
      disc(ctx, 0, 0.5, 5.4, ink);
      disc(ctx, 0, 0.5, 4.2, '#ff7a2f');
      disc(ctx, 0, -4.4, 2.4, ink);
      rect(ink, -0.6, -4, 1.2, 9);
      disc(ctx, -2.1, 0, 1, ink);
      disc(ctx, 2.1, 0, 1, ink);
      break;
  }
  ctx.restore();
}

/** A crate on the street, bobbing in its own light so it reads as something to take. */
export function drawPickup(ctx: Ctx, pickup: Pickup, clock: number): void {
  if (pickup.wait > 0) return;
  const { x } = pickup;
  const bob = Math.sin(clock * 4 + x) * 1.5;
  const y = pickup.y - 2 + bob;
  const r = 21 + Math.sin(clock * 4 + x) * 2;
  ctx.globalAlpha = 0.85;
  ctx.drawImage(glow('255, 255, 235'), x - r, pickup.y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(44, 32, 74, 0.36)';
  ctx.fillRect(x - 6, pickup.y - 4, 20, 18);
  roundRect(ctx, x - 11, y - 10, 22, 20, 3.5);
  ctx.fillStyle = '#1b1426';
  ctx.fill();
  roundRect(ctx, x - 9.6, y - 8.6, 19.2, 17.2, 2.5);
  ctx.fillStyle = PICKUP_COLOR[pickup.kind];
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(x - 8.6, y - 8.2, 17.2, 2.2);
  ctx.fillStyle = 'rgba(40, 16, 40, 0.18)';
  ctx.fillRect(x - 9, y + 5.6, 18, 2.6);
  drawIcon(ctx, pickup.kind, x, y + 0.4);
}

/** A delivery drone gone rogue: four rotors, a parcel, and one red eye. */
export function drawDrone(ctx: Ctx, drone: Drone, clock: number): void {
  ctx.fillStyle = 'rgba(44, 32, 74, 0.34)';
  for (const [ox, oy] of [[-8, -8], [8, -8], [-8, 8], [8, 8], [0, 0]]) {
    ctx.beginPath();
    ctx.ellipse(drone.x + 10 + ox, drone.y + 15 + oy, 5.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const y = drone.y + Math.sin(clock * 6 + drone.homeX) * 1.5;
  for (const [color, width] of [['#1b1426', 4.4], ['#dfe7f0', 2.2]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(drone.x - 9, y - 9);
    ctx.lineTo(drone.x + 9, y + 9);
    ctx.moveTo(drone.x + 9, y - 9);
    ctx.lineTo(drone.x - 9, y + 9);
    ctx.stroke();
  }
  for (const [ox, oy] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) {
    disc(ctx, drone.x + ox, y + oy, 6, 'rgba(255, 255, 255, 0.4)');
    ctx.strokeStyle = 'rgba(27, 20, 38, 0.65)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = '#1b1426';
    ctx.lineWidth = 1.6;
    const a = clock * 30 + ox;
    ctx.beginPath();
    ctx.moveTo(drone.x + ox - Math.cos(a) * 5, y + oy - Math.sin(a) * 5);
    ctx.lineTo(drone.x + ox + Math.cos(a) * 5, y + oy + Math.sin(a) * 5);
    ctx.stroke();
  }
  roundRect(ctx, drone.x - 6.5, y - 6.5, 13, 13, 3);
  ctx.fillStyle = '#1b1426';
  ctx.fill();
  ctx.fillStyle = '#ff5a4a';
  ctx.fillRect(drone.x - 5, y - 5, 10, 10);
  ctx.fillStyle = '#ffd0b8';
  ctx.fillRect(drone.x - 5, y - 5, 10, 1.6);
  // The eye opens wide just before it fires.
  const hot = drone.cool < 0.3;
  disc(ctx, drone.x, y, 3.6, '#1b1426');
  disc(ctx, drone.x, y, hot ? 3 : 2, hot ? '#ffffff' : '#ff2d3d');
  if (hot) {
    ctx.globalAlpha = 0.8;
    ctx.drawImage(glow('255, 45, 61'), drone.x - 14, y - 14, 28, 28);
    ctx.globalAlpha = 1;
  }
}

export function drawShots(ctx: Ctx, shots: Shot[]): void {
  ctx.lineCap = 'round';
  for (const shot of shots) {
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    const ux = shot.vx / speed;
    const uy = shot.vy / speed;
    if (shot.blast) {
      for (let k = 1; k < 6; k++) disc(ctx, shot.x - ux * (6 + k * 6), shot.y - uy * (6 + k * 6), 2.5 + k, `rgba(255, 250, 240, ${0.75 - k * 0.12})`);
    }
    // Cased in dark, because a tracer has to show on pale stone too.
    const len = shot.blast ? 10 : shot.hostile ? 7 : 10;
    const width = shot.blast ? 4.5 : shot.hostile ? 3.4 : 2.4;
    for (const [color, w] of [['#3b0f1a', width + 2.2], [shot.hostile ? '#ff2d4a' : shot.blast ? '#ff7a2f' : '#ffe14d', width]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(shot.x, shot.y);
      ctx.lineTo(shot.x - ux * len, shot.y - uy * len);
      ctx.stroke();
    }
    disc(ctx, shot.x, shot.y, width * 0.4, '#ffffff');
  }
  ctx.lineCap = 'butt';
}

/** The engine's particles and floaters, painted for daylight: a glow is a stamped sprite, and every word is outlined. */
/** A floater with this for its words is drawn as the bird itself. */
export const PENGUIN = 'penguin';
const placed = new WeakSet<object>();

export function drawEffects(ctx: Ctx, fx: Effects): void {
  for (const part of fx.particles) {
    ctx.globalAlpha = part.maxLife > 0 ? Math.max(0, part.life / part.maxLife) : 0;
    if (part.shape !== 'circle' && Math.hypot(part.vx, part.vy) > 24) {
      // Anything flying is a streak along its own path, hot in front if it glows.
      const left = part.maxLife > 0 ? Math.max(0, part.life / part.maxLife) : 0;
      const tail = 0.03 + left * 0.02;
      if (part.glow) {
        const r = part.size * 3.2;
        ctx.drawImage(glow('255, 170, 50'), part.x - r, part.y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = Math.min(1, left * 1.8);
      ctx.lineCap = 'round';
      for (const [color, w, k] of [[part.color, 1.5, 1], ['#fff8df', 0.7, 0.45]] as const) {
        if (k < 1 && !part.glow) continue;
        ctx.strokeStyle = color;
        ctx.lineWidth = part.size * w * (0.4 + left * 0.6);
        ctx.beginPath();
        ctx.moveTo(part.x - part.vx * tail * k, part.y - part.vy * tail * k);
        ctx.lineTo(part.x, part.y);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
    } else if (part.glow) {
      const r = part.size * 3.4;
      ctx.drawImage(glow('255, 170, 50'), part.x - r, part.y - r, r * 2, r * 2);
      disc(ctx, part.x, part.y, part.size, part.color);
    } else if (part.shape === 'circle' || part.size > 3) disc(ctx, part.x, part.y, part.size, part.color);
    else {
      ctx.fillStyle = part.color;
      ctx.fillRect(part.x - part.size, part.y - part.size, part.size * 2, part.size * 2);
    }
  }
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  fx.floaters.forEach((f, n) => {
    if (!placed.has(f)) {
      // Two sums landing together stand one above the other instead of printing over each other.
      placed.add(f);
      for (let k = n - 1; k >= 0; k--) {
        const o = fx.floaters[k];
        if (Math.abs(o.x - f.x) < 46 && Math.abs(o.y - f.y) < Math.max(o.size, f.size)) f.y = o.y - Math.max(o.size, f.size) * 1.05;
      }
    }
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.4));
    if (f.text === PENGUIN) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(1.5, 1.5);
      ctx.rotate(-Math.PI / 2);
      paintPenguin(ctx);
      ctx.restore();
      return;
    }
    ctx.font = `800 ${f.size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
    ctx.strokeStyle = '#241436';
    ctx.lineWidth = f.size / 3.4;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  });
  ctx.globalAlpha = 1;
}

export interface Stain {
  x: number;
  y: number;
  life: number;
  /** An explosion's scorch, rather than a bug. */
  burnt?: boolean;
}

export function drawStain(ctx: Ctx, s: Stain): void {
  const fade = Math.min(1, s.life / 10);
  const seed = s.x + s.y;
  if (s.burnt) {
    ctx.globalAlpha = 0.75 * fade;
    ctx.drawImage(glow('38, 24, 34'), s.x - 34, s.y - 30, 68, 60);
    ctx.globalAlpha = 1;
    return;
  }
  ctx.globalAlpha = 0.85 * fade;
  ctx.fillStyle = '#8fce3a';
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = k * 0.8 + hash01(seed, k);
    const d = 3 + hash01(seed, k + 9) * 7;
    const r = 1.4 + hash01(seed, k + 18) * 2.6;
    ctx.moveTo(s.x + Math.cos(a) * d + r, s.y + Math.sin(a) * d);
    ctx.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, r, 0, Math.PI * 2);
  }
  ctx.moveTo(s.x + 5, s.y);
  ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(60, 90, 20, 0.6)';
  ctx.fillRect(s.x - 3, s.y - 1, 5, 1.4);
  ctx.globalAlpha = 1;
}

// --- Markers ------------------------------------------------------------------------

export function drawPhone(ctx: Ctx, at: Point, ringing: boolean, clock: number): void {
  if (ringing) {
    for (let k = 0; k < 2; k++) {
      const t = (clock * 0.9 + k * 0.5) % 1;
      for (const [color, w] of [['255, 255, 255', 4.5], ['239, 38, 38', 2.4]] as const) {
        ctx.strokeStyle = `rgba(${color}, ${0.9 * (1 - t)})`;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.arc(at.x, at.y, 12 + t * 38, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  const x = at.x + (ringing ? Math.sin(clock * 50) * 0.9 : 0);
  const { y } = at;
  ctx.fillStyle = 'rgba(44, 32, 74, 0.38)';
  ctx.beginPath();
  ctx.moveTo(at.x - 8, y + 8);
  ctx.lineTo(at.x + 8, y - 8);
  ctx.lineTo(at.x + 18, y + 5);
  ctx.lineTo(at.x + 18, y + 21);
  ctx.lineTo(at.x + 2, y + 21);
  ctx.fill();
  roundRect(ctx, x - 8.5, y - 8.5, 17, 17, 2);
  ctx.fillStyle = '#7d1016';
  ctx.fill();
  ctx.fillStyle = '#e5262c';
  ctx.fillRect(x - 7.3, y - 7.3, 14.6, 14.6);
  // The domed roof, a cream sign along each side of it, and the sun on one shoulder.
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(x - 5, y - 7, 10, 1.9);
  ctx.fillRect(x - 5, y + 5.1, 10, 1.9);
  ctx.fillRect(x - 7, y - 5, 1.9, 10);
  ctx.fillRect(x + 5.1, y - 5, 1.9, 10);
  disc(ctx, x, y, 4.6, '#b8141b');
  disc(ctx, x - 0.5, y - 0.5, 3.9, '#f0393f');
  disc(ctx, x - 1.5, y - 1.5, 1.5, '#ffb3b0');
}

export function drawWash(ctx: Ctx, at: Point, clock: number, hot: boolean): void {
  ctx.fillStyle = hot ? `rgba(20, 160, 245, ${0.5 + 0.2 * Math.sin(clock * 6)})` : 'rgba(56, 180, 245, 0.4)';
  ctx.fillRect(at.x - 16, at.y - 16, 32, 32);
  // Suds.
  for (let k = 0; k < 9; k++) {
    const t = (clock * 0.5 + hash01(k, 3)) % 1;
    disc(ctx, at.x - 13 + hash01(k, 1) * 26, at.y - 10 + hash01(k, 2) * 20, 1 + Math.sin(t * Math.PI) * 2.6, 'rgba(255, 255, 255, 0.8)');
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = (k + Math.floor(clock * 6)) % 2 ? '#1b8fe0' : '#ffffff';
      ctx.fillRect(at.x - 16 + k * 8, at.y + side * 14 - 2.5, 8, 5);
    }
  }
}

export function drawMarker(ctx: Ctx, at: Point, r: number, color: string, clock: number): void {
  ctx.globalAlpha = 0.3 + 0.1 * Math.sin(clock * 5);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.setLineDash([9, 7]);
  ctx.lineDashOffset = -clock * 26;
  ctx.strokeStyle = '#3a1c00';
  ctx.lineWidth = 5.5;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
}

/** The lighthouse's beam, sweeping the firth: faint by day, and the brightest thing on the water by night. */
export function drawBeam(ctx: Ctx, clock: number, night: number): void {
  const lot = CITY.lots.find(l => l.style === 'lighthouse');
  if (!lot) return;
  const x = lot.x0 * TILE + TILE / 2;
  const y = lot.y0 * TILE + TILE / 2;
  const a = clock * 0.9;
  ctx.save();
  ctx.globalAlpha = 0.45 + 0.4 * night;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, 230, a - 0.16, a + 0.16);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(glow('255, 250, 200'), x - 230, y - 230, 460, 460);
  ctx.restore();
}

// --- Light and weather ----------------------------------------------------------------

/**
 * What time it feels like, from how far through the evening the shift is, 0 to
 * 1: the sun's strength, the gold of the late afternoon, and the night.
 */
export function lightAt(dusk: number): { sun: number; gold: number; night: number } {
  const night = Math.max(0, Math.min(1, (dusk - 0.5) / 0.5));
  return { sun: 1 - Math.min(1, dusk * 1.3), gold: Math.sin(Math.min(1, dusk / 0.85) * Math.PI), night: night * night * (3 - 2 * night) };
}

/**
 * Dusk over the camera's view, in world space: a warm wash first, and then a
 * blue one. It goes on in two coats, most of it over the ground and `share`
 * of it over everybody on the ground, so whoever and whatever matters stays
 * brighter than the street at night.
 */
export function drawDusk(ctx: Ctx, view: View, dusk: number, share: number): void {
  if (dusk <= 0.01) return;
  const { gold, night } = lightAt(dusk);
  if (gold > 0.02) {
    ctx.fillStyle = `rgba(255, 128, 40, ${0.17 * gold * share})`;
    ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
  }
  if (night > 0.01) {
    // Multiplied rather than laid on flat: a flat wash greys the town, and a
    // good shift spends more than half its length here, so it keeps its colours.
    const k = night * share;
    const dim = (floor: number) => Math.round(255 - (255 - floor) * k);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgb(${dim(168)}, ${dim(176)}, ${dim(242)})`;
    ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
    ctx.globalCompositeOperation = 'source-over';
  }
}

/** Every driven car's headlights, in world space, cutting back through the dusk. */
export function drawHeadlights(ctx: Ctx, run: RunState, night: number): void {
  if (night <= 0.01) return;
  ctx.globalCompositeOperation = 'lighter';
  for (const car of run.cars) {
    if (car.dead || car.driver === 'none') continue;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.globalAlpha = 0.38 * night;
    ctx.drawImage(glow('255, 226, 150'), -10, -27, 100, 54);
    ctx.globalAlpha = 0.6 * night;
    ctx.drawImage(glow('255, 40, 40'), -26, -9, 18, 18);
    ctx.restore();
  }
  if (!run.player.car) {
    // The street finds the player, wherever the lamps are.
    ctx.globalAlpha = 0.16 * night;
    ctx.drawImage(glow('190, 255, 240'), run.player.x - 60, run.player.y - 60, 120, 120);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/** Rain, in screen space: slanting streaks, rings where they land, and a cold wash over everything. */
export function drawRain(ctx: Ctx, clock: number, amount: number, cam: Camera, night = 0): void {
  if (amount <= 0.01) return;
  // Cloud takes the edge off the sun, so the shadows sink into the street; the evening has already
  // cooled it, so the wash eases off as that falls.
  ctx.fillStyle = `rgba(104, 122, 152, ${(0.36 - 0.24 * night) * amount})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Drops landing. They belong to the street rather than the screen, and only where rain could pool.
  const cell = 34;
  const x0 = cam.x - VIEW_W / 2 / cam.zoom;
  const y0 = cam.y - VIEW_H / 2 / cam.zoom;
  for (let cy = Math.floor(y0 / cell); cy * cell < y0 + VIEW_H / cam.zoom; cy++) {
    for (let cx = Math.floor(x0 / cell); cx * cell < x0 + VIEW_W / cam.zoom; cx++) {
      const id = cy * 997 + cx;
      const life = clock * 1.9 + hash01(id, 5) * 3;
      const beat = Math.floor(life);
      const roll = hash01(id + beat * 61, 6);
      if (roll > 0.42) continue;
      const x = (cx + hash01(id + beat * 61, 3)) * cell;
      const y = (cy + hash01(id + beat * 61, 4)) * cell;
      const under = tileAt(Math.floor(x / TILE), Math.floor(y / TILE));
      if (under === T.Building || under === T.Tree || under === T.Grass) continue;
      const age = life - beat;
      const r = (0.6 + age * 3.4) * (0.55 + roll * 2) * cam.zoom;
      const px = (x - x0) * cam.zoom;
      const py = (y - y0) * cam.zoom;
      ctx.strokeStyle = `rgba(236, 246, 255, ${0.6 * amount * (1 - age)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (age > 0.16) continue;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.8 * amount})`;
      ctx.fillRect(px - 0.7, py - 2.4, 1.4, 1.8);
    }
  }

  // And falling: near drops long and bright, far ones short and faint.
  const frame = Math.floor(clock * 30);
  for (const [salt, count, long, wide, alpha] of [[0, 70, 9, 0.8, 0.34], [1, 34, 20, 1.3, 0.5]] as const) {
    ctx.strokeStyle = `rgba(232, 244, 255, ${alpha * amount})`;
    ctx.lineWidth = wide;
    ctx.beginPath();
    for (let k = 0; k < count; k++) {
      const x = hash01(k + frame * 131, 1 + salt * 7) * (VIEW_W + 40) - 20;
      const y = hash01(k + frame * 131, 2 + salt * 7) * VIEW_H;
      const tall = long * (0.7 + hash01(k + frame * 131, 9) * 0.6);
      ctx.moveTo(x, y);
      ctx.lineTo(x - tall * 0.28, y + tall);
    }
    ctx.stroke();
  }
}

/** A knock: red at the edges of sight for a moment, with the middle left clear to drive by. */
export function drawHurt(ctx: Ctx, amount: number): void {
  if (amount <= 0) return;
  const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.46, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.6);
  g.addColorStop(0, 'rgba(225, 29, 60, 0)');
  g.addColorStop(1, `rgba(225, 29, 60, ${Math.min(0.75, amount)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// --- Head-up ------------------------------------------------------------------------

/** The arrow round the player: `a` is the way to go next, round the buildings, on the way to `to`. */
export function drawArrow(ctx: CanvasRenderingContext2D, from: Point, to: Point, a: number, cam: Camera, color: string, clock: number): void {
  // On screen already: the marker itself says where.
  if (Math.hypot(to.x - from.x, to.y - from.y) * cam.zoom < 150) return;
  const r = 98 + Math.sin(clock * 6) * 3;
  ctx.save();
  ctx.translate(VIEW_W / 2 + (from.x - cam.x) * cam.zoom + Math.cos(a) * r, VIEW_H / 2 + (from.y - cam.y) * cam.zoom + Math.sin(a) * r);
  ctx.rotate(a);
  ctx.fillStyle = color;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-8, -10.5);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 10.5);
  ctx.closePath();
  ctx.strokeStyle = '#1b1426';
  ctx.lineWidth = 6.5;
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, alpha = 1): void {
  ctx.globalAlpha = alpha;
  ctx.font = `800 ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 5);
  ctx.strokeStyle = 'rgba(8, 10, 20, 0.85)';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.globalAlpha = 1;
}

export interface Hud {
  /** The current job's title, or empty. */
  job: string;
  /** A banner (a district's name, BUSTED) and how much of it is left, 0-1. */
  banner: string;
  bannerLeft: number;
  bannerColor: string;
  paused: string;
  signal: string;
  /** The bug bash's caption, or empty with none running. */
  bash: string;
}

/** How much larger the picture's words are drawn for a canvas shown `width` CSS pixels wide: a phone halves the picture. */
export const textScale = (width: number): number => (width > 0 ? Math.min(1.6, Math.max(1, 560 / width)) : 1);

/** Draws a plate `scale` times its size with the point (x, y) staying where it is. */
function sized(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, draw: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  draw();
  ctx.restore();
}

/** `scale` is `textScale`'s; past 1 the job's plate leaves the middle, where it would run into the map, for a row under the health. */
export function drawHud(ctx: CanvasRenderingContext2D, run: RunState, hud: Hud, signal: number, clock: number, scale = 1): void {
  const row = 14 + 22 * scale;
  const bannerY = scale > 1 ? row + 27 * scale + 20 : 78;
  const job = run.job;
  if (job) {
    // The job's clock: a bar that drains, red for the last ten seconds.
    const frac = Math.max(0, job.timeLeft / job.def.time);
    const urgent = job.timeLeft < 10;
    // The plate is as wide as its words, no wider: there is a road to see behind it.
    const text = `${hud.job}  ${Math.ceil(Math.max(0, job.timeLeft))}s`;
    ctx.font = "800 12px system-ui, -apple-system, 'Segoe UI', sans-serif";
    const w = Math.ceil((ctx.measureText(`${hud.job}  000s`).width + 26) / 2) * 2;
    const [x, y] = scale > 1 ? [8, row] : [VIEW_W / 2 - w / 2, 8];
    sized(ctx, x, y, scale, () => {
      ctx.fillStyle = 'rgba(8, 10, 20, 0.72)';
      roundRect(ctx, x, y, w, 27, 7);
      ctx.fill();
      ctx.fillStyle = urgent ? (Math.floor(clock * 5) % 2 ? '#f87171' : '#b91c1c') : '#facc15';
      roundRect(ctx, x + 8, y + 19, Math.max(4, (w - 16) * frac), 3.5, 1.75);
      ctx.fill();
      label(ctx, text, x + w / 2, y + 10, 12, '#fff7ed');
    });
  }
  if (signal > 0) {
    // The signal meter: what the pings say, for anyone playing with the sound off.
    sized(ctx, VIEW_W / 2, VIEW_H - 10, scale, () => {
      const bars = 12;
      const lit = Math.round(signal * bars);
      ctx.fillStyle = 'rgba(8, 10, 20, 0.72)';
      roundRect(ctx, VIEW_W / 2 - 96, VIEW_H - 46, 192, 36, 8);
      ctx.fill();
      for (let k = 0; k < bars; k++) {
        ctx.fillStyle = k < lit ? (k > 8 ? '#4ade80' : k > 4 ? '#facc15' : '#38bdf8') : 'rgba(148, 163, 184, 0.3)';
        ctx.fillRect(VIEW_W / 2 - 84 + k * 14, VIEW_H - 18 - (6 + k * 1.4), 10, 6 + k * 1.4);
      }
      label(ctx, hud.signal, VIEW_W / 2, VIEW_H - 38, 9, '#e0f2fe');
    });
  }
  // Health, and the gun in hand with what is left in it: top left, clear of the toasts along the bottom.
  const hp = Math.max(0, run.player.hp) / PLAYER_HP;
  const gun = run.player.weapon;
  sized(ctx, 8, 8, scale, () => {
    ctx.fillStyle = 'rgba(8, 10, 20, 0.72)';
    roundRect(ctx, 8, 8, gun ? 144 : 84, 22, 6);
    ctx.fill();
    ctx.fillStyle = hp > 0.5 ? '#4ade80' : hp > 0.25 ? '#facc15' : '#f87171';
    ctx.fillRect(30, 16, 54 * hp, 6);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(29.5, 15.5, 55, 7);
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText('❤', 13, 20);
    if (gun) {
      // On a plate of the crate's own colour, or a dark gun would be lost on the dark panel.
      ctx.fillStyle = PICKUP_COLOR[gun];
      roundRect(ctx, 94, 11, 24, 16, 3);
      ctx.fill();
      drawIcon(ctx, gun, 106, 19);
      ctx.fillStyle = '#fff';
      ctx.fillText(`${run.player.ammo[gun] ?? 0}`, 124, 20);
    }
  });
  ctx.textBaseline = 'alphabetic';
  if (run.bash) {
    const text = `${hud.bash} ${run.bash.left} · ${Math.ceil(run.bash.timeLeft)}s`;
    ctx.font = "800 10px system-ui, -apple-system, 'Segoe UI', sans-serif";
    const w = Math.ceil((ctx.measureText(`${hud.bash} 00 · 00s`).width + 18) / 2) * 2;
    const y = scale > 1 ? bannerY + 18 : 90;
    sized(ctx, VIEW_W - 8, y, scale, () => {
      ctx.fillStyle = 'rgba(8, 10, 20, 0.72)';
      roundRect(ctx, VIEW_W - 8 - w, y, w, 20, 6);
      ctx.fill();
      label(ctx, text, VIEW_W - 8 - w / 2, y + 10, 10, '#fdba74');
    });
  }
  if (run.bust > 0.05) {
    const frac = Math.min(1, run.bust / BUST_FILL);
    ctx.fillStyle = 'rgba(8, 10, 20, 0.72)';
    ctx.fillRect(VIEW_W / 2 - 42, VIEW_H / 2 - 66, 84, 8);
    ctx.fillStyle = Math.floor(clock * 8) % 2 ? '#ef4444' : '#3b82f6';
    ctx.fillRect(VIEW_W / 2 - 40, VIEW_H / 2 - 64, 80 * frac, 4);
  }
  if (hud.bannerLeft > 0) label(ctx, hud.banner, VIEW_W / 2, bannerY, 26, hud.bannerColor, Math.min(1, hud.bannerLeft * 2.5));
  if (hud.paused) {
    ctx.fillStyle = 'rgba(8, 10, 20, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    label(ctx, hud.paused, VIEW_W / 2, VIEW_H / 2, 30, '#f8fafc');
  }
}

/**
 * What a key does here, on a small plate over the thing it does it to, grown
 * upwards by `scale` and kept inside the part of the town on show.
 */
export function drawPrompt(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, scale: number, view: View): void {
  ctx.font = "700 9px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 10;
  const half = (w / 2) * scale + 4;
  const px = Math.min(view.x1 - half, Math.max(view.x0 + half, x));
  const foot = Math.max(view.y0 + 14 * scale + 4, y + 7);
  sized(ctx, px, foot, scale, () => {
    ctx.fillStyle = 'rgba(8, 10, 20, 0.8)';
    roundRect(ctx, px - w / 2, foot - 14, w, 14, 4);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.fillText(text, px, foot - 6.5);
  });
  ctx.textBaseline = 'alphabetic';
}

/** The corners of a box round what a shot would go to. */
export function drawReticle(ctx: CanvasRenderingContext2D, at: Point, clock: number): void {
  const r = 14 + Math.sin(clock * 9) * 1.5;
  ctx.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.moveTo(at.x + sx * r, at.y + sy * (r - 6));
    ctx.lineTo(at.x + sx * r, at.y + sy * r);
    ctx.lineTo(at.x + sx * (r - 6), at.y + sy * r);
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = '#e5172b';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** An explosion, with the light it throws on the street round it; `t` is its age, 0 to 1. */
export function drawExplosion(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const wide = 110 + t * 50;
  ctx.globalAlpha = Math.max(0, 1 - t * 2.2);
  if (ctx.globalAlpha > 0) ctx.drawImage(glow('255, 190, 90'), x - wide, y - wide, wide * 2, wide * 2);
  ctx.globalAlpha = 1;
  drawBlast(ctx, x, y, 62, t, x + y);
}

// --- The map ------------------------------------------------------------------------

const MAP_PX = 1.7;
const MAP_W = COLS * MAP_PX;
const MAP_H = ROWS * MAP_PX;
/** Each district's roofs in their own colour, so the town reads as its three parts in the corner too. */
const MAP_ROOF: Record<District, string> = { old: '#7088ad', eix: '#d9774d', port: '#4fa3a8' };
const MAP_COLORS: Record<number, string> = {
  [T.Water]: '#2fa5dc',
  [T.Road]: '#fffaf0',
  [T.Lane]: '#fffaf0',
  [T.Pave]: '#d9c7a4',
  [T.Plaza]: '#f0d596',
  [T.Quay]: '#cdbf9f',
  [T.Grass]: '#7cbf4f',
  [T.Tree]: '#4f9f3f',
  [T.Yard]: '#7cbf4f',
  [T.Rock]: '#a08a70'
};
let mapBake: HTMLCanvasElement | null = null;

/** The whole town in the corner: where you are, who is after you, and where you are wanted. */
export function drawMinimap(ctx: CanvasRenderingContext2D, run: RunState, here: Point, goals: readonly Point[], phone: boolean, clock: number): void {
  if (!mapBake) {
    mapBake = document.createElement('canvas');
    mapBake.width = COLS * 6;
    mapBake.height = ROWS * 6;
    const m = mapBake.getContext('2d');
    if (m) {
      CITY.tiles.forEach((t, i) => {
        m.fillStyle = MAP_COLORS[t] ?? MAP_ROOF[districtAt((i % COLS) * TILE)];
        m.fillRect((i % COLS) * 6, Math.floor(i / COLS) * 6, 6, 6);
      });
    }
  }
  const x0 = VIEW_W - MAP_W - 8;
  const y0 = 8;
  const at = (p: Point): [number, number] => [x0 + (p.x / TILE) * MAP_PX, y0 + (p.y / TILE) * MAP_PX];
  const dot = (p: Point, r: number, color: string) => {
    const [x, y] = at(p);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.globalAlpha = 0.94;
  ctx.drawImage(mapBake, x0, y0, MAP_W, MAP_H);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#0b0d14';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x0, y0, MAP_W, MAP_H);
  if (run.heat >= 1) for (const wash of CITY.washes) dot(wash, 2.6, '#38bdf8');
  const pulse = 2.6 + Math.sin(clock * 6) * 0.8;
  for (const goal of goals) {
    dot(goal, pulse + 1.2, '#2a0a12');
    dot(goal, pulse, phone ? '#ff3b3b' : '#ffe14d');
  }
  for (const car of run.cars) if (car.driver === 'cop') dot(car, 2.4, Math.floor(clock * 6) % 2 ? '#ef4444' : '#3b82f6');
  dot(here, 4.4, '#0b0d14');
  dot(here, 3.4, '#ffffff');
  dot(here, 2.3, '#00b89f');
}

/** The touch stick, drawn where the thumb went down, or as near to it as the picture reaches: in full screen that can be beside it. */
export function drawStick(ctx: CanvasRenderingContext2D, origin: Point | null, at: Point | null): void {
  if (!origin || !at) return;
  const dx = Math.min(VIEW_W - 36, Math.max(36, origin.x)) - origin.x;
  const dy = Math.min(VIEW_H - 36, Math.max(36, origin.y)) - origin.y;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(origin.x + dx, origin.y + dy, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.beginPath();
  ctx.arc(at.x + dx, at.y + dy, 14, 0, Math.PI * 2);
  ctx.fill();
}
