/**
 * Line Hold's battlefield: a hilltop pasture under a full moon, standing out of
 * a sea of mist. `bakeField` paints everything flat and still (sky, ranges,
 * crag, grass, causeway); `createAmbience` owns what drifts over it.
 *
 * Everything is scattered with `hash01`, so the field is the same field on
 * every visit and no draw here touches a run's seed.
 */
import { fbm, hash01, isoProject, noise2, pixelBake, ramp, rangeBake, ridged, surfaceBake, toRgb, type IsoView } from '../engine';
import { GRID_H, GRID_W, type TdMap } from './path';
import { TAU, light, mix, oval, poly, rgba, type Ctx } from './paint';

export const MOON = { x: 652, y: 58, r: 21 };

/** Lanterns along the causeway: a point on the far verge of a road tile, in tiles. */
export const LAMPS: ReadonlyArray<readonly [number, number]> = [
  [4.5, 2.07],
  [10.5, 2.07],
  [15.5, 2.07],
  [13.5, 6.07],
  [8.5, 6.07],
  [5.07, 8.5],
  [9.5, 10.07],
  [14.5, 10.07],
  [19.5, 10.07]
];

/** Lets `paint` draw in tile coordinates, lying on the ground. */
function onGround(c: Ctx, view: IsoView, paint: () => void) {
  c.save();
  c.transform(view.halfW, view.halfH, -view.halfW, view.halfH, view.originX, view.originY);
  paint();
  c.restore();
}

function skyAndRanges(c: Ctx, w: number, h: number) {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0a1124');
  sky.addColorStop(0.35, '#13213f');
  sky.addColorStop(0.62, '#223a5e');
  sky.addColorStop(1, '#16263f');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  // The Milky Way: a dusting of tiny stars along one slanting band.
  for (let i = 0; i < 420; i++) {
    const t = hash01(i, 11);
    const band = i % 3 !== 0;
    const x = t * w;
    const y = band ? 118 - t * 120 + (hash01(i, 12) + hash01(i, 13) - 1) * 46 : hash01(i, 12) * 250;
    const big = hash01(i, 14);
    c.fillStyle = hash01(i, 15) < 0.2 ? '#ffe9c4' : '#dbe8ff';
    c.globalAlpha = (big > 0.95 ? 0.9 : 0.16 + big * 0.42) * (y > 170 ? 0.4 : 1);
    const r = big > 0.95 ? 0.95 : 0.4;
    oval(c, x, y, r, r);
  }
  c.globalAlpha = 1;

  light(c, MOON.x, MOON.y, 230, 190, '#7ea3dc', 0.42);
  light(c, MOON.x, MOON.y, 72, 72, '#dbe8ff', 0.5);
  const disc = c.createLinearGradient(MOON.x - MOON.r, 0, MOON.x + MOON.r, 0);
  disc.addColorStop(0, '#cdd9ee');
  disc.addColorStop(1, '#fbf8ea');
  c.fillStyle = disc;
  oval(c, MOON.x, MOON.y, MOON.r, MOON.r);
  // Its seas, as the real one's are: soft-edged, gathered up and to the left.
  c.save();
  c.beginPath();
  c.arc(MOON.x, MOON.y, MOON.r, 0, TAU);
  c.clip();
  c.drawImage(moonFace(), MOON.x - MOON.r, MOON.y - MOON.r, MOON.r * 2, MOON.r * 2);
  c.restore();

  c.drawImage(ranges(w), 0, 90, w, 230);
  c.drawImage(cloudSea(w, h), 0, 236, w, h - 236);
}

let moonImage: HTMLCanvasElement | null = null;
function moonFace(): HTMLCanvasElement {
  return (moonImage ??= pixelBake(42, 42, 4, (x, y, plot) => {
    const r = Math.hypot(x - 21, y - 21) / 21;
    const sea = fbm(x / 13 + 2.2, y / 13 + 7.6, 5, 33) + (21 - x) * 0.006 + (21 - y) * 0.004;
    const a = Math.max(0, Math.min(1, (sea - 0.5) * 7)) * 0.44 + Math.max(0, fbm(x / 3, y / 3, 2, 12) - 0.6) * 0.5;
    plot([104, 124, 166], Math.max(a, r ** 6 * 0.3));
  }));
}

let rangesImage: HTMLCanvasElement | null = null;
/** Snow ranges under the moon, blue with distance. */
function ranges(w: number): HTMLCanvasElement {
  const shade = [[12, 20, 40], [27, 43, 74], [70, 96, 140], [150, 176, 216], [214, 228, 246]] as const;
  const fog = toRgb('#34527d');
  return (rangesImage ??= rangeBake(w, 230, 1.6, {
    far: 150,
    near: 226,
    rows: 84,
    stride: 3.2,
    sun: [0.8, 0.5, 0.16],
    height: (x, z) => {
      const away = 1 - z;
      const mass = 0.5 + 0.5 * noise2(x / 150 + z * 2.2, z * 3.1 + 4, 5);
      return 8 + ridged(x / 150 + 5.1 + z * 0.6, z * 3.4 + 1.7, 4, 71) ** 0.9 * 150 * mass * (0.3 + away * 0.7);
    },
    color: (lit, land, z) => {
      const snow = Math.max(0, Math.min(1, (land - 30 - z * 26) / 20));
      const rock = ramp(shade, 0.04 + lit * (0.3 + snow * 0.56));
      const haze = Math.max(0, Math.min(0.86, 0.58 - z * 0.26 + (30 - land) / 60));
      return [rock[0] + (fog[0] - rock[0]) * haze, rock[1] + (fog[1] - rock[1]) * haze, rock[2] + (fog[2] - rock[2]) * haze];
    }
  }));
}

let cloudImage: HTMLCanvasElement | null = null;
/** The sea of mist the crag stands in: banks lit along their right-hand tops. */
function cloudSea(w: number, h: number): HTMLCanvasElement {
  const deep = [[22, 36, 62], [40, 62, 98], [72, 102, 146], [126, 158, 200], [178, 204, 236]] as const;
  // Banks flatten and close up towards the horizon, each piled out of the last.
  const bank = (x: number, y: number) => {
    const d = 0.4 + y / 210;
    const u = x / (92 * d) + 2.4;
    const v = 5.2 / d;
    const roll = fbm(u, v, 3, 91);
    return fbm(u + roll * 1.4, v + roll * 0.9, 4, 95);
  };
  return (cloudImage ??= surfaceBake(w, h - 236, 1.5, bank, (x, y, plot, here, across, down) => {
    const d = 0.4 + y / 210;
    const lit = (across * -4.2 + down * -4.6) * d;
    const edge = Math.min(1, Math.max(0, (y - 12 - noise2(x / 40, 3, 8) * 34) / 46));
    plot(ramp(deep, 0.02 + here * 0.8 + lit - (y / (h - 236)) * 0.18), edge);
  }));
}

const faces: Record<number, HTMLCanvasElement> = {};
/** One flank of the crag: split rock in tilted beds, dissolving into the mist. */
function rockFace(run: number, tall: number, slope: number, start: number, lit: boolean, salt: number): HTMLCanvasElement {
  const stone = lit
    ? ([[20, 22, 34], [50, 50, 62], [92, 90, 100], [148, 148, 160], [206, 212, 228]] as const)
    : ([[10, 14, 28], [24, 31, 50], [44, 54, 80], [78, 92, 126], [126, 146, 186]] as const);
  // Buttresses standing down the face, cut across by beds a little off level.
  const relief = (u: number, v: number) => {
    const warp = fbm(u / 30, v / 30, 3, salt) * 16;
    const buttress = ridged((u + warp) / 46, v / 130, 4, salt + 10);
    const bed = (v + u * 0.12 + warp * 0.9) / 13;
    const ledge = Math.abs((bed % 1) - 0.5) * 2;
    return buttress * 15 + ledge * 2.6 + ridged(u / 9, v / 12, 3, salt + 20) * 3.6;
  };
  return (faces[salt] ??= surfaceBake(run, tall, 1.6, (x, y) => (y < start + slope * x - 1 || y > start + slope * x + 140 ? 0 : relief(x, y - start - slope * x)), (x, y, plot, h0, across, down) => {
    const v = y - start - slope * x;
    if (v < 0) return;
    const t = x / run;
    const deep = (lit ? 58 : 66) + Math.sin(t * Math.PI) * (lit ? 26 : 54) + (ridged(x / 38, 2, 4, salt + 30) - 0.5) * 46;
    // The slope along the face, not along the screen: it runs downhill.
    const gy = down * 0.7;
    const gx = (across + slope * down) * 0.7;
    const light = 0.34 + gx * (lit ? -0.32 : -0.2) + gy * 0.3 + (h0 - 9) * 0.022;
    const fade = Math.min(1, Math.max(0, (deep - v) / 34));
    const rock = ramp(stone, light - (v / deep) * 0.12);
    const haze = Math.min(1, (v / deep) ** 1.6 * 0.75);
    plot([rock[0] + (62 - rock[0]) * haze, rock[1] + (90 - rock[1]) * haze, rock[2] + (132 - rock[2]) * haze], fade * fade * (3 - 2 * fade));
  }));
}

/** The rock the pasture sits on, hung from its two near edges. */
function crag(c: Ctx, view: IsoView) {
  const west = isoProject(view, 0, GRID_H);
  const south = isoProject(view, GRID_W, GRID_H);
  const east = isoProject(view, GRID_W, 0);
  const face = (from: { x: number; y: number }, to: { x: number; y: number }, lit: boolean, salt: number) => {
    const n = lit ? 26 : 44;
    const at = (t: number) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
    const run = to.x - from.x;
    const drop = (to.y - from.y) / run;
    const top = Math.min(from.y, to.y);
    const tall = Math.abs(to.y - from.y) + 150;
    c.drawImage(rockFace(run, tall, drop, from.y - top, lit, salt), from.x, top, run, tall);
    // Soil under the turf, then the turf lipping over in uneven tongues.
    c.lineWidth = 5;
    c.strokeStyle = lit ? '#4a3524' : '#2c2119';
    c.beginPath();
    c.moveTo(from.x, from.y + 3.5);
    c.lineTo(to.x, to.y + 3.5);
    c.stroke();
    for (let k = 0; k < n * 5; k++) {
      const p = at((k + 0.5) / (n * 5));
      const drop = 2.4 + hash01(k, salt + 5) * 4.6;
      c.fillStyle = mix(lit ? '#3f7350' : '#27503f', '#173528', hash01(k, salt + 6) * 0.6);
      oval(c, p.x, p.y + drop * 0.25, 3.4, drop);
    }
    // Roots reaching down out of the soil.
    c.strokeStyle = lit ? 'rgba(92, 66, 44, 0.8)' : 'rgba(58, 42, 34, 0.9)';
    c.lineWidth = 0.9;
    for (let k = 0; k < n; k += 3) {
      const p = at((k + hash01(k, salt + 7)) / n);
      const l = 8 + hash01(k, salt + 8) * 14;
      c.beginPath();
      c.moveTo(p.x, p.y + 4);
      c.quadraticCurveTo(p.x + 3 - hash01(k, salt + 9) * 6, p.y + l * 0.6, p.x + 4 - hash01(k, salt + 10) * 8, p.y + l);
      c.stroke();
    }
  };
  face(west, south, false, 200);
  face(south, east, true, 300);
}

function pasture(c: Ctx, view: IsoView, map: TdMap) {
  const corners = ([[0, 0], [GRID_W, 0], [GRID_W, GRID_H], [0, GRID_H]] as const).map(([x, y]) => {
    const p = isoProject(view, x, y);
    return [p.x, p.y] as const;
  });
  c.save();
  poly(c, corners);
  c.clip();
  c.fillStyle = '#2c5541';
  c.fillRect(0, 0, 760, 470);

  // Nothing here follows a tile's edge: tones are laid as soft overlapping
  // patches, so the grid the rules use never shows in the grass.
  const patch = (x: number, y: number, r: number, color: string, alpha: number) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(1, rgba(color, 0));
    c.save();
    c.translate(x, y);
    c.scale(1, 0.5);
    c.fillStyle = g;
    c.fillRect(-r, -r, r * 2, r * 2);
    c.restore();
  };
  for (let i = 0; i < 260; i++) {
    const p = isoProject(view, hash01(i, 71) * GRID_W, hash01(i, 72) * GRID_H);
    patch(p.x, p.y, 18 + hash01(i, 73) * 34, ['#417355', '#1d4236', '#4a7a4e', '#2a5a55'][i % 4], 0.3);
  }
  // The pasture in reach of the road is grazed and pale; beyond it the wood's
  // floor is dark. That edge is what tells a player where a tower may stand.
  map.path.forEach((road, i) => {
    if (road) return;
    const p = isoProject(view, (i % GRID_W) + 0.5, Math.floor(i / GRID_W) + 0.5);
    if (map.buildable[i]) patch(p.x, p.y, 25, '#5b8f5c', 0.17);
    else {
      patch(p.x, p.y, 30, '#0c2126', 0.6);
      patch(p.x, p.y, 20, '#0c2126', 0.35);
    }
  });

  // Grass, blade by blade, each clump leaning its own way.
  const greens = ['#5f9560', '#3e7350', '#7bab6c', '#2b5a45'];
  const dark = ['#25503f', '#1c4038', '#2f5e46', '#17342f'];
  c.lineCap = 'round';
  for (let i = 0; i < 5200; i++) {
    const tx = hash01(i, 81) * GRID_W;
    const ty = hash01(i, 82) * GRID_H;
    const tile = Math.floor(ty) * GRID_W + Math.floor(tx);
    if (map.path[tile]) continue;
    const p = isoProject(view, tx, ty);
    const meadow = map.buildable[tile];
    const tall = (meadow ? 1.6 : 2.6) + hash01(i, 83) * (meadow ? 1.8 : 3);
    c.strokeStyle = (meadow ? greens : dark)[Math.floor(hash01(i, 84) * 4)];
    c.globalAlpha = 0.42 + hash01(i, 85) * 0.4;
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.quadraticCurveTo(p.x, p.y - tall * 0.6, p.x + (hash01(i, 86) - 0.4) * 2.6, p.y - tall);
    c.stroke();
  }
  c.globalAlpha = 1;

  // Wild flowers in drifts, stones, and toadstools under the trees.
  for (let i = 0; i < 420; i++) {
    const drift = Math.floor(i / 14);
    const tx = hash01(drift, 91) * GRID_W + (hash01(i, 92) - 0.5) * 2.4;
    const ty = hash01(drift, 93) * GRID_H + (hash01(i, 94) - 0.5) * 2.4;
    if (tx < 0.1 || ty < 0.1 || tx > GRID_W - 0.1 || ty > GRID_H - 0.1) continue;
    const tile = Math.floor(ty) * GRID_W + Math.floor(tx);
    if (map.path[tile]) continue;
    const p = isoProject(view, tx, ty);
    if (map.buildable[tile]) {
      c.fillStyle = ['#e8e4f7', '#c9b8ef', '#f1dfa4'][drift % 3];
      c.globalAlpha = 0.72;
      for (let k = 0; k < 4; k++) oval(c, p.x + Math.cos(k * 1.57) * 0.8, p.y - 1.4 + Math.sin(k * 1.57) * 0.6, 0.62, 0.5);
      c.globalAlpha = 1;
      c.fillStyle = '#f7c65a';
      oval(c, p.x, p.y - 1.4, 0.45, 0.4);
    } else if (i % 3 === 0) {
      light(c, p.x, p.y - 1, 7, 4.5, '#4fd6c8', 0.34);
      c.fillStyle = '#a9f3e4';
      oval(c, p.x, p.y - 1.8, 1.3, 0.8);
      c.fillRect(p.x - 0.3, p.y - 1.6, 0.6, 1.6);
    }
  }
  for (let i = 0; i < 46; i++) {
    const tx = hash01(i, 101) * GRID_W;
    const ty = hash01(i, 102) * GRID_H;
    if (map.path[Math.floor(ty) * GRID_W + Math.floor(tx)]) continue;
    const p = isoProject(view, tx, ty);
    const r = 1 + hash01(i, 103) * 1.6;
    c.fillStyle = 'rgba(8, 18, 26, 0.45)';
    oval(c, p.x - r * 0.5, p.y + r * 0.4, r * 1.3, r * 0.6);
    c.fillStyle = '#4d5b6b';
    oval(c, p.x, p.y, r, r * 0.72);
    c.fillStyle = '#8c9db2';
    oval(c, p.x + r * 0.25, p.y - r * 0.25, r * 0.55, r * 0.34);
  }

  // Pegs where four open plots meet: the building grid, said quietly.
  for (let y = 1; y < GRID_H; y++) {
    for (let x = 1; x < GRID_W; x++) {
      const open = [[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([dx, dy]) => map.buildable[(y + dy) * GRID_W + x + dx]);
      if (!open) continue;
      const p = isoProject(view, x, y);
      c.fillStyle = 'rgba(8, 20, 24, 0.4)';
      oval(c, p.x - 0.7, p.y + 0.4, 1.7, 0.8);
      c.fillStyle = 'rgba(196, 214, 200, 0.5)';
      oval(c, p.x, p.y - 0.4, 0.95, 0.7);
    }
  }

  // Moonlight comes in over the right-hand corner and thins as it goes.
  const wash = c.createLinearGradient(700, 200, 150, 380);
  wash.addColorStop(0, 'rgba(146, 184, 232, 0.2)');
  wash.addColorStop(0.5, 'rgba(120, 160, 210, 0.05)');
  wash.addColorStop(1, 'rgba(4, 10, 30, 0.26)');
  c.fillStyle = wash;
  c.fillRect(0, 0, 760, 470);
  c.restore();
}

/** The causeway: setts laid across the way it runs, between proud kerbs. */
function causeway(c: Ctx, view: IsoView, map: TdMap) {
  const at = (i: number) => [(map.route[i] % GRID_W) + 0.5, Math.floor(map.route[i] / GRID_W) + 0.5] as const;
  const last = map.route.length - 1;
  const line = (width: number, color: string, dx = 0, dy = 0) => {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.lineJoin = 'round';
    c.lineCap = 'butt';
    c.beginPath();
    c.moveTo(at(0)[0] - 0.5 + dx, at(0)[1] + dy);
    for (let i = 1; i <= last; i++) c.lineTo(at(i)[0] + dx, at(i)[1] + dy);
    c.stroke();
  };
  onGround(c, view, () => {
    line(1.14, 'rgba(10, 22, 22, 0.3)', -0.03, 0.05);
    line(1.02, 'rgba(38, 34, 30, 0.72)');
    line(0.94, '#4c4036');
    line(0.84, '#5d4c3d');
  });
  // Every sett is a small lit cushion of its own tone. They run in courses
  // across the road, each course offset, worn darker along the two wheel lines.
  const sett = (tx: number, ty: number, along: boolean, k: number, across: number) => {
    const wear = Math.abs(Math.abs(across) - 0.2) < 0.09 ? 0.2 : 0;
    const tone = mix(['#8d7863', '#7b6a5b', '#9a856c', '#6f6458'][Math.floor(hash01(k, 111) * 4)], '#3b332e', wear + hash01(k, 112) * 0.28);
    const l = 0.105 + hash01(k, 113) * 0.012;
    const s = 0.078 + hash01(k, 114) * 0.01;
    const [rx, ry] = along ? [s, l] : [l, s];
    c.fillStyle = '#332a25';
    oval(c, tx - 0.018, ty + 0.03, rx * 1.12, ry * 1.12);
    c.fillStyle = tone;
    oval(c, tx, ty, rx, ry);
    c.fillStyle = mix(tone, '#e3dccb', 0.32);
    oval(c, tx + 0.02, ty - 0.03, rx * 0.6, ry * 0.46);
  };
  onGround(c, view, () => {
    let k = 0;
    for (let i = 0; i <= last; i++) {
      const [x, y] = at(i);
      const [nx, ny] = at(Math.min(last, i + 1));
      const [px, py] = at(Math.max(0, i - 1));
      const along = i === last ? x !== px : x !== nx || (i === 0 && ny === y);
      void py;
      for (let row = 0; row < 5; row++) {
        const f = -0.4 + row * 0.2;
        for (let col = 0; col < 4; col++) {
          k++;
          const across = -0.33 + col * 0.22 + (row % 2 ? 0.055 : -0.055);
          if (hash01(k, 115) < 0.05) continue;
          const jf = f + (hash01(k, 116) - 0.5) * 0.03;
          const ja = across + (hash01(k, 117) - 0.5) * 0.03;
          sett(along ? x + jf : x + ja, along ? y + ja : y + jf, along, k, across);
        }
      }
      // Kerbs on the sides that meet grass, with moss crept over a few.
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        const tx = x - 0.5 + dx;
        const ty = y - 0.5 + dy;
        const inside = tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H;
        if (!inside || map.path[ty * GRID_W + tx]) continue;
        for (let s = 0; s < 3; s++) {
          k++;
          const o = -0.33 + s * 0.33;
          const cx = x + dx * 0.47 + (dy ? o : 0);
          const cy = y + dy * 0.47 + (dx ? o : 0);
          const [rx, ry] = dy ? [0.15, 0.062] : [0.062, 0.15];
          c.fillStyle = '#1f2527';
          oval(c, cx - 0.03, cy + 0.045, rx * 1.1, ry * 1.2);
          const mossy = hash01(k, 118) < 0.3;
          c.fillStyle = mossy ? '#55744f' : mix('#8b8c8a', '#5f6468', hash01(k, 119));
          oval(c, cx, cy, rx, ry);
          c.fillStyle = mossy ? '#7f9f68' : '#bcc0bf';
          oval(c, cx + 0.02, cy - 0.02, rx * 0.66, ry * 0.42);
        }
      }
    }
  });
  // Grass leaning in over the kerbs, so the road sits in the field.
  c.lineWidth = 0.8;
  for (let i = 0; i < map.path.length; i++) {
    if (map.path[i]) continue;
    const x = i % GRID_W;
    const y = Math.floor(i / GRID_W);
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
      const tx = x + dx;
      const ty = y + dy;
      if (tx < 0 || ty < 0 || tx >= GRID_W || ty >= GRID_H || !map.path[ty * GRID_W + tx]) continue;
      for (let b = 0; b < 9; b++) {
        const o = hash01(i * 11 + b, 121 + dx + dy * 3) - 0.5;
        const p = isoProject(view, x + 0.5 + dx * 0.49 + (dy ? o : 0), y + 0.5 + dy * 0.49 + (dx ? o : 0));
        const t = 2 + hash01(i * 11 + b, 125) * 3;
        c.strokeStyle = ['#4c8056', '#6fa065', '#356849'][b % 3];
        c.beginPath();
        c.moveTo(p.x, p.y + 0.8);
        c.quadraticCurveTo(p.x, p.y - t * 0.5, p.x + (hash01(b, i) - 0.5) * 3, p.y - t);
        c.stroke();
      }
    }
  }
}

/** Turf and stones along the two far edges, so the hill ends in grass and not in a ruled line. */
function brow(c: Ctx, view: IsoView) {
  c.lineCap = 'round';
  for (const [ax, ay, bx, by, salt] of [[0, GRID_H, 0, 0, 900], [0, 0, GRID_W, 0, 930]] as const) {
    const n = salt === 900 ? 150 : 260;
    for (let i = 0; i < n; i++) {
      const f = (i + hash01(i, salt)) / n;
      const p = isoProject(view, ax + (bx - ax) * f, ay + (by - ay) * f);
      const swell = noise2(f * n * 0.09, salt, 3) * 5 - 1.2;
      c.fillStyle = mix('#2c5541', salt === 930 ? '#4b7f5b' : '#1f4238', hash01(i, salt + 1));
      if (swell > 0) oval(c, p.x, p.y + 1.4, 4.6, swell + 1);
      const tall = 2 + hash01(i, salt + 2) * 3.6 + Math.max(0, swell);
      for (let b = 0; b < 3; b++) {
        c.strokeStyle = [salt === 930 ? '#86b48a' : '#4f8259', '#356a4c', '#28543f'][b];
        c.lineWidth = 0.7;
        c.beginPath();
        c.moveTo(p.x + b - 1, p.y + 1.5);
        c.quadraticCurveTo(p.x + b - 1, p.y - tall * 0.5, p.x + b - 1 + (hash01(i * 3 + b, salt + 3) - 0.4) * 4, p.y - tall);
        c.stroke();
      }
      if (hash01(i, salt + 4) < 0.05) {
        const r = 2 + hash01(i, salt + 5) * 2.6;
        c.fillStyle = '#2b3447';
        oval(c, p.x, p.y, r * 1.1, r * 0.85);
        c.fillStyle = '#7d8ca8';
        oval(c, p.x + r * 0.2, p.y - r * 0.25, r * 0.75, r * 0.48);
      }
    }
  }
}

export function bakeField(c: Ctx, view: IsoView, map: TdMap, w: number, h: number) {
  skyAndRanges(c, w, h);
  crag(c, view);
  pasture(c, view, map);
  causeway(c, view, map);
  brow(c, view);
}

/** Fireflies, mist and the odd falling star, all on the decoration clock. */
export function createAmbience(view: IsoView, w: number) {
  let bank: HTMLCanvasElement | null = null;
  /** One long wisp, baked once; every bank is this at some size and speed. */
  function wisp(): HTMLCanvasElement {
    if (bank) return bank;
    bank = document.createElement('canvas');
    bank.width = 512;
    bank.height = 96;
    const p = bank.getContext('2d');
    if (p) {
      for (let i = 0; i < 34; i++) {
        const t = hash01(i, 141);
        const r = 26 + hash01(i, 142) * 34;
        const x = 60 + t * 392;
        const y = 48 + (hash01(i, 143) - 0.5) * 26;
        const g = p.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, 'rgba(176, 202, 232, 0.13)');
        g.addColorStop(1, 'rgba(176, 202, 232, 0)');
        p.save();
        p.translate(x, y);
        p.scale(1.5, 0.55);
        p.fillStyle = g;
        p.fillRect(-r, -r, r * 2, r * 2);
        p.restore();
      }
    }
    return bank;
  }
  const drift = (c: Ctx, t: number, k: number, y: number, width: number, height: number, speed: number, alpha: number) => {
    const span = w + width;
    const x = ((t * speed + hash01(k, 151) * span) % span) - width;
    c.globalAlpha = alpha;
    c.drawImage(wisp(), x, y, width, height);
    c.globalAlpha = 1;
  };
  return {
    /** Mist round the crag's foot and between the ranges: behind the field's figures. */
    drawFar(c: Ctx, t: number) {
      drift(c, t, 1, 150, 420, 70, 3.2, 0.5);
      drift(c, t, 2, 196, 520, 80, 4.6, 0.42);
      // A falling star every twenty seconds or so, over before it can distract.
      const beat = t % 21;
      if (t > 1 && beat < 0.7) {
        const n = Math.floor(t / 21);
        const x = 340 + hash01(n, 161) * 260 - beat * 150;
        const y = 14 + hash01(n, 162) * 50 + beat * 62;
        c.strokeStyle = `rgba(226, 238, 255, ${Math.sin((beat / 0.7) * Math.PI) * 0.8})`;
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 22, y - 9);
        c.stroke();
      }
    },
    /** Mist over the near edges and the fireflies: in front of everything on the field. */
    drawNear(c: Ctx, t: number) {
      drift(c, t, 3, 386, 480, 90, 5.5, 0.8);
      drift(c, t, 4, 412, 620, 100, 8, 0.75);
      for (let i = 0; i < 20; i++) {
        const home = isoProject(view, hash01(i, 171) * GRID_W, hash01(i, 172) * GRID_H);
        const x = home.x + Math.sin(t * (0.3 + hash01(i, 173) * 0.3) + i) * 13;
        const y = home.y - 10 + Math.sin(t * (0.5 + hash01(i, 174) * 0.4) + i * 2) * 6;
        const glow = Math.max(0, Math.sin(t * (0.9 + hash01(i, 175)) + i * 1.7));
        light(c, x, y, 7, 7, '#d9f27a', glow * 0.55);
        c.fillStyle = `rgba(246, 255, 190, ${glow})`;
        oval(c, x, y, 0.7, 0.7);
      }
    },
    /** The lanterns' pools on the road and grass, a shade unsteady as flames are. */
    drawLampPools(c: Ctx, t: number) {
      LAMPS.forEach(([tx, ty], i) => {
        const p = isoProject(view, tx, ty);
        const waver = 0.94 + 0.06 * Math.sin(t * 7 + i * 2.1) * Math.sin(t * 3.1 + i);
        light(c, p.x + 2, p.y + 4, 46, 25, '#e08a3c', 0.42 * waver);
      });
    }
  };
}
export type Ambience = ReturnType<typeof createAmbience>;
