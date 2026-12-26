/**
 * Tank Duel's battlefield as the player sees it: which layers are baked, when
 * they are baked again, and the few things in them that move.
 *
 * Back to front: the arena's painting (baked once per arena), clouds and other
 * distant life (live), the ground (baked again after every blast), then the
 * weather. Two motions carry information: clouds, sails, flags and weather all
 * run on the match's wind, so the number the player aims against can be seen.
 *
 * Presentation only: it reads the match and never writes to it, and it draws
 * nothing from `Math.random`.
 */
import { createStaticLayer, hash01 } from '../engine';
import type { MatchState } from './match';
import { WIDTH, HEIGHT } from './match';
import type { ArenaType } from './terrain';
import { billow, keep, tones } from './vista';
import { BACKDROPS, CABLE, CHIMNEY, HORIZON, LAMP, TAU, WINDMILL, disc, poly } from './backdrops';
import { paintGround, paintSection, type Scar } from './soil';

type Ctx = CanvasRenderingContext2D;

/** A speck of weather: where it starts, and a size it keeps. */
export interface Mote {
  x: number;
  y: number;
  r: number;
}

const CLOUD_W = 210;
const CLOUD_H = 74;

interface Sky {
  /** From the shaded foot to the lit top. */
  cloud: readonly string[];
  clouds: number;
  scale: number;
  /** Colours for the strips a screen shake uncovers: sky, then ground. */
  edge: readonly [string, string];
}

const SKIES: Record<ArenaType, Sky> = {
  hills: { cloud: ['#7fa9cf', '#aecbe4', '#e2eff8', '#ffffff', '#ffffff'], clouds: 6, scale: 0.8, edge: ['#5cb5f2', '#8b6048'] },
  canyon: { cloud: ['#c39a94', '#e2c4b4', '#f9ead8', '#ffffff', '#ffffff'], clouds: 3, scale: 0.6, edge: ['#3bb0d4', '#8f3430'] },
  mesa: { cloud: ['#6b3a86', '#a14b8c', '#ee7c7c', '#ffb880', '#ffe3a4'], clouds: 4, scale: 0.62, edge: ['#a647a6', '#6a2b5a'] },
  ridges: { cloud: ['#86aad6', '#b4cfeb', '#e6f1fa', '#ffffff', '#ffffff'], clouds: 4, scale: 0.66, edge: ['#4ba4ea', '#506d98'] },
  bunker: { cloud: ['#4f7088', '#7c9cb0', '#b3c8d1', '#e8ecea', '#fff6dc'], clouds: 5, scale: 0.8, edge: ['#5f8fa9', '#7f7a68'] }
};

const wrap = (v: number, span: number) => ((v % span) + span) % span;

export interface Scene {
  /** The visitor asked for less motion: decoration holds still. */
  readonly still: boolean;
  /** Bake everything, at a new device ratio or for a new arena or round. */
  rebuild(dpr?: number): void;
  /** Take the match's ground as freshly rolled: no craters, no soot. */
  newGround(): void;
  /** A blast has cut the ground; it is re-baked before the next frame. */
  scar(x: number, y: number, r: number): void;
  tick(dt: number): void;
  drawBehind(ctx: Ctx): void;
  drawGround(ctx: Ctx): void;
  drawWeather(ctx: Ctx): void;
  /** Fill the strips outside the board that a shake brings into view. */
  drawEdges(ctx: Ctx, margin: number): void;
}

export function createScene(match: MatchState, motes: readonly Mote[]): Scene {
  // A picture that must not move keeps its clouds and still loses its weather:
  // rain hanging in the air reads as a fault rather than as calm.
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let origin: number[] = [];
  let scars: Scar[] = [];
  let keepClear: number[] = [];
  let groundDirty = false;
  /** Highest and lowest points of the surface. Above the first the ground layer
   *  is empty and below the second the painting is buried, so neither blit
   *  pays for pixels nobody sees. */
  let crest = 0;
  let trough = HEIGHT;
  let clock = 0;
  /** How far the wind has carried things, in px at unit speed. */
  let drift = 0;
  /** The wind as the scenery feels it, easing towards each turn's new one. */
  let breeze = 0;
  let sails = 0;

  const backdrop = createStaticLayer(WIDTH, HEIGHT, ctx => BACKDROPS[match.arena](ctx));
  const section = createStaticLayer(WIDTH, HEIGHT, ctx => paintSection(ctx, match.arena, origin));
  const ground = createStaticLayer(WIDTH, HEIGHT, ctx =>
    paintGround(
      ctx,
      { arena: match.arena, ground: match.ground, origin, solid: match.solid, scars, keepClear },
      section.draw
    )
  );
  /** One sprite per cloud, each baked at the size it is shown. Scaling a few
   *  from a shared sheet cost as much per frame as the whole backdrop. */
  let clouds: { sheet: HTMLCanvasElement; w: number; h: number; x: number; y: number; near: number }[] = [];
  let dprNow = 1;

  /** A fair-weather cloud: heaped up, level underneath, lit from above. */
  function cloudImage(shape: number): HTMLCanvasElement {
    return keep(`cloud-${match.arena}-${shape}`, () => {
      const lobes = Array.from({ length: 13 }, (_, k) => {
        const u = (k % 7) / 6;
        const heap = Math.sin((0.1 + u * 0.8) * Math.PI) ** 1.3 * (0.65 + hash01(k, shape + 311) * 0.5);
        const r = 11 + heap * 12;
        return { x: 34 + u * (CLOUD_W - 68) + (hash01(k, shape + 301) - 0.5) * 14, y: k < 7 ? 62 - r * 0.5 : 50 - heap * (10 + hash01(k, shape + 321) * 12), r };
      });
      const side = match.arena === 'hills' ? 0.5 : match.arena === 'mesa' ? -0.3 : -0.45;
      return billow(CLOUD_W, CLOUD_H, 1.6, lobes, {
        colors: tones(...SKIES[match.arena].cloud), sx: side, sy: match.arena === 'mesa' ? 0.75 : -0.8,
        grain: 24, rough: 11, soft: 10, seed: 70 + shape * 11, foot: 63
      });
    });
  }

  function bakeClouds() {
    const sky = SKIES[match.arena];
    clouds = [];
    for (let i = 0; i < sky.clouds; i++) {
      const near = 0.55 + hash01(i, 331) * 0.75;
      const k = sky.scale * near;
      const w = Math.ceil(CLOUD_W * k);
      const h = Math.ceil(CLOUD_H * k);
      // Drawn once at its own size: scaling a shared sheet every frame cost as
      // much as the whole backdrop.
      const sheet = document.createElement('canvas');
      sheet.width = w * dprNow;
      sheet.height = h * dprNow;
      const c = sheet.getContext('2d');
      if (!c) continue;
      c.imageSmoothingQuality = 'high';
      c.drawImage(cloudImage(i), 0, 0, sheet.width, sheet.height);
      clouds.push({ sheet, w, h, x: i * (1060 / sky.clouds) + hash01(i, 332) * 70, y: Math.round(14 + hash01(i, 333) * 78), near });
    }
  }

  function measure() {
    crest = HEIGHT;
    trough = 0;
    for (const y of match.ground) {
      if (y < crest) crest = y;
      if (y > trough) trough = y;
    }
    // Room for the growth and thrown earth that stand above the surface.
    crest = Math.max(0, Math.floor(crest) - 24);
    trough = match.ground.length ? Math.min(HEIGHT, Math.ceil(trough) + 4) : HEIGHT;
  }

  function drawBand(ctx: Ctx, from: number, to: number, paint: (ctx: Ctx) => void) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, from, WIDTH, to - from);
    ctx.clip();
    paint(ctx);
    ctx.restore();
  }

  function bird(ctx: Ctx, x: number, y: number, s: number, beat: number) {
    const lift = Math.sin(beat) * s * 0.5;
    ctx.moveTo(x - s, y - lift);
    ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.35 - lift * 0.3, x, y);
    ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.35 - lift * 0.3, x + s, y - lift);
  }

  function flock(ctx: Ctx, count: number, color: string, y0: number, speed: number) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = wrap(clock * speed + 180 - i * 15 - (i % 2) * 6, WIDTH + 240) - 60;
      bird(ctx, x, y0 + (i % 2 ? i * 5 : -i * 4) + Math.sin(clock + i) * 3, 5.5, clock * 7 + i);
    }
    ctx.stroke();
  }

  function balloon(ctx: Ctx, x: number, y: number, s: number, tones: readonly string[]) {
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = tones[k % tones.length];
      ctx.beginPath();
      ctx.ellipse(x, y, s * (1 - k * 0.34), s * 1.06, 0, 0, TAU);
      ctx.fill();
    }
    poly(ctx, [[x - s * 0.62, y + s * 0.78], [x + s * 0.62, y + s * 0.78], [x + s * 0.2, y + s * 1.42], [x - s * 0.2, y + s * 1.42]], tones[0]);
    ctx.fillStyle = '#6b3a2a';
    ctx.fillRect(x - s * 0.2, y + s * 1.6, s * 0.4, s * 0.3);
  }

  function drawDistantLife(ctx: Ctx) {
    switch (match.arena) {
      case 'hills': {
        ctx.save();
        ctx.translate(WINDMILL.x, WINDMILL.y);
        ctx.rotate(sails);
        for (let k = 0; k < 4; k++) {
          ctx.rotate(Math.PI / 2);
          ctx.fillStyle = '#6b4a2f';
          ctx.fillRect(-0.8, 0, 1.6, 27);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0.8, 7, 5.6, 19);
          ctx.fillStyle = 'rgba(107, 74, 47, 0.6)';
          for (let j = 0; j < 3; j++) ctx.fillRect(0.8, 12 + j * 5, 5.6, 0.8);
        }
        ctx.restore();
        disc(ctx, WINDMILL.x, WINDMILL.y, 2.2, '#6b4a2f');
        flock(ctx, 5, 'rgba(40, 70, 110, 0.75)', 122, 13);
        break;
      }
      case 'canyon': {
        ctx.strokeStyle = '#6d2f2c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = clock * 0.3 + i * 2.1;
          bird(ctx, 610 + Math.cos(a) * (46 + i * 14), 92 + Math.sin(a) * 15 + i * 9, 9 - i, Math.sin(clock * 0.8 + i) * 0.7);
        }
        ctx.stroke();
        // A dust devil wandering the canyon floor.
        const x = 530 + Math.sin(clock * 0.16) * 90;
        ctx.strokeStyle = 'rgba(255, 232, 190, 0.75)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let k = 0; k < 9; k++) {
          const w = 2 + k * 1.5;
          const cx = x + Math.sin(clock * 2 + k * 0.6) * 2.4;
          ctx.moveTo(cx + w, 316 - k * 5);
          ctx.ellipse(cx, 316 - k * 5, w, 1.8, 0, 0, Math.PI * 1.5);
        }
        ctx.stroke();
        break;
      }
      case 'mesa':
        balloon(ctx, wrap(520 + drift * 0.05, WIDTH + 120) - 40, 88 + Math.sin(clock * 0.3) * 5, 21, ['#e8415f', '#ffd25e', '#ff7a4d']);
        balloon(ctx, wrap(90 + drift * 0.035, WIDTH + 120) - 40, 124 + Math.sin(clock * 0.25 + 2) * 4, 13, ['#6b53c9', '#ffe7a8', '#c2589c']);
        flock(ctx, 7, 'rgba(92, 32, 92, 0.85)', 150, 15);
        break;
      case 'ridges': {
        const u = 0.5 - 0.5 * Math.cos(clock * 0.09 + 1.2);
        const x = CABLE.x0 + (CABLE.x1 - CABLE.x0) * u;
        const y = CABLE.y0 + (CABLE.y1 - CABLE.y0) * u;
        ctx.fillStyle = '#33415a';
        ctx.fillRect(x - 0.7, y, 1.4, 8);
        ctx.fillStyle = '#e63e3e';
        ctx.beginPath();
        ctx.roundRect(x - 9, y + 7, 18, 13, 3);
        ctx.fill();
        ctx.fillStyle = '#dff4ff';
        ctx.fillRect(x - 7, y + 9.5, 14, 5);
        for (let k = 0; k < 6; k++) {
          const t = wrap(clock * 0.22 + k / 6, 1);
          ctx.globalAlpha = (1 - t) * 0.75;
          disc(ctx, CHIMNEY.x + breeze * t * 0.7 + Math.sin(t * 6 + k) * 2, CHIMNEY.y - t * 36, 2.4 + t * 6, '#eef4fa');
        }
        ctx.globalAlpha = 1;
        flock(ctx, 3, 'rgba(40, 60, 100, 0.7)', 112, 11);
        break;
      }
      case 'bunker': {
        ctx.fillStyle = 'rgba(232, 255, 250, 0.62)';
        for (let i = 0; i < 46; i++) {
          const depth = hash01(i, 321);
          const y = HORIZON + 5 + depth * depth * 118;
          const w = 5 + depth * 26;
          const x = wrap(hash01(i, 322) * WIDTH + Math.sin(clock * 0.5 + i) * 9 + drift * (0.1 + depth * 0.2), WIDTH + 60) - 30;
          ctx.fillRect(x, y + Math.sin(clock * 1.2 + i * 1.7) * 1.4, w * (0.6 + 0.4 * Math.sin(clock * 0.8 + i)), 1 + depth);
        }
        // A fishing boat making for the harbour.
        const bx = wrap(330 + clock * 3.2, 640) - 30;
        const by = HORIZON + 9 + Math.sin(clock * 1.3) * 0.9;
        poly(ctx, [[bx - 14, by - 3], [bx + 15, by - 3], [bx + 11, by + 3], [bx - 11, by + 3]], '#d8432f');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx - 6, by - 9, 8, 6);
        ctx.fillStyle = '#2f4654';
        ctx.fillRect(bx + 5, by - 15, 1.3, 12);
        // The lamp turning: a beam that shortens as it comes round.
        const sweep = Math.cos(clock * 0.7);
        const reach = 230 * Math.abs(sweep);
        const dir = Math.sign(sweep) || 1;
        ctx.fillStyle = `rgba(255, 244, 178, ${0.16 + 0.24 * Math.abs(sweep)})`;
        ctx.beginPath();
        ctx.moveTo(LAMP.x, LAMP.y);
        ctx.lineTo(LAMP.x + dir * reach, LAMP.y - 24);
        ctx.lineTo(LAMP.x + dir * reach, LAMP.y + 15);
        ctx.closePath();
        ctx.fill();
        disc(ctx, LAMP.x, LAMP.y + 2, 3.6 + (1 - Math.abs(sweep)) * 3, '#fffbe0');
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) bird(ctx, wrap(clock * 17 + i * 130, WIDTH + 60) - 30, 128 + Math.sin(clock * 0.7 + i * 2) * 16, 6.5, clock * 4 + i);
        ctx.stroke();
      }
    }
  }

  /** The bunker's flag, flown from the pillar: the arena's own wind gauge. */
  function drawFlag(ctx: Ctx) {
    const x = WIDTH / 2;
    const top = match.ground[x];
    ctx.strokeStyle = '#3c4a52';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, top - 30);
    ctx.stroke();
    const dir = breeze < 0 ? -1 : 1;
    const fly = Math.min(1, 0.25 + Math.abs(breeze) / 36);
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath();
    ctx.moveTo(x, top - 30);
    for (let k = 0; k <= 6; k++) ctx.lineTo(x + dir * k * 4 * fly, top - 30 + k * (1 - fly) * 2.6 + Math.sin(clock * 6 - k) * k * 0.3);
    for (let k = 6; k >= 0; k--) ctx.lineTo(x + dir * k * 4 * fly, top - 19 + k * (1 - fly) * 2.6 + Math.sin(clock * 6 - k) * k * 0.3 - k * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  return {
    still,
    rebuild(dpr) {
      backdrop.rebuild(dpr);
      dprNow = dpr ?? dprNow;
      bakeClouds();
      section.rebuild(dpr);
      ground.rebuild(dpr);
      measure();
      groundDirty = false;
    },
    newGround() {
      origin = match.ground.slice();
      scars = [];
      keepClear = match.tanks.map(t => t.x);
      this.rebuild();
    },
    scar(x, y, r) {
      scars.push({ x, y, r });
      groundDirty = true;
    },
    tick(dt) {
      if (still) {
        // No motion, but the bunker's flag still has to tell the truth about the wind.
        breeze = match.wind;
        return;
      }
      clock += dt;
      breeze += (match.wind - breeze) * Math.min(1, dt * 1.4);
      drift += (breeze * 1.6 + (breeze < 0 ? -3 : 3)) * dt;
      sails += (0.25 + Math.abs(breeze) * 0.045) * (breeze < 0 ? -1 : 1) * dt;
    },
    drawBehind(ctx) {
      // Before the backdrop: a blast's new lowest point widens the band it fills.
      // Five warheads can land inside one frame; the ground is baked once.
      if (groundDirty) {
        ground.rebuild();
        groundDirty = false;
        measure();
      }
      drawBand(ctx, 0, trough, backdrop.draw);
      for (const c of clouds) {
        // Whole device pixels, so the sprite is copied and never resampled.
        const x = Math.round((wrap(c.x + drift * c.near * 0.5, 1060) - 220) * dprNow) / dprNow;
        ctx.drawImage(c.sheet, x, c.y, c.w, c.h);
      }
      drawDistantLife(ctx);
    },
    drawGround(ctx) {
      if (match.arena === 'bunker' && match.ground.length) drawFlag(ctx);
      drawBand(ctx, crest, HEIGHT, ground.draw);
    },
    drawWeather(ctx) {
      if (still) return;
      const arena = match.arena;
      const push = breeze;
      if (arena === 'bunker') {
        ctx.strokeStyle = 'rgba(236, 250, 255, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (const m of motes) {
          const speed = 330 + m.r * 90;
          const y = wrap(m.y * 1.9 + clock * speed, HEIGHT + 30) - 20;
          const x = wrap(m.x + drift * 1.5 + y * push * 0.006, WIDTH);
          ctx.moveTo(x, y);
          ctx.lineTo(x + push * 0.12, y + 9 + m.r * 3);
        }
        ctx.stroke();
      } else if (arena === 'ridges') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        for (const m of motes) {
          const y = wrap(m.y * 1.9 + clock * (16 + m.r * 14), HEIGHT + 20) - 10;
          const x = wrap(m.x + drift * (0.7 + m.r * 0.4) + Math.sin(clock + m.x) * 7, WIDTH);
          ctx.moveTo(x + m.r + 0.6, y);
          ctx.arc(x, y, m.r + 0.6, 0, TAU);
        }
        ctx.fill();
      } else if (arena === 'canyon') {
        ctx.strokeStyle = 'rgba(255, 240, 208, 0.62)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let i = 0; i < 34; i++) {
          const m = motes[i];
          const x = wrap(m.x + drift * (1.6 + m.r), WIDTH);
          const y = 150 + m.y * 1.1 + Math.sin(clock * 1.4 + m.x) * 5;
          ctx.moveTo(x, y);
          ctx.lineTo(x + push * (0.25 + m.r * 0.18) + Math.sign(push) * 2, y + 0.6);
        }
        ctx.stroke();
      } else {
        // Seeds on the summer air, and sparks of light over the savannah.
        for (let i = 0; i < 30; i++) {
          const m = motes[i];
          const x = wrap(m.x + drift * (0.8 + m.r * 0.6) + Math.sin(clock * 0.8 + m.y) * 9, WIDTH);
          const y = 90 + m.y + Math.sin(clock * 0.6 + m.x) * 14;
          if (arena === 'mesa') {
            ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(clock * 1.1 + m.x));
            disc(ctx, x, y, 0.8 + m.r * 0.7, '#fff1a0');
          } else {
            disc(ctx, x, y, 0.7 + m.r * 0.7, 'rgba(255, 255, 255, 0.85)');
          }
        }
        ctx.globalAlpha = 1;
      }
    },
    drawEdges(ctx, margin) {
      const [sky, earth] = SKIES[match.arena].edge;
      ctx.fillStyle = sky;
      ctx.fillRect(-margin, -margin, WIDTH + margin * 2, margin + 1);
      ctx.fillRect(-margin, 0, margin, HEIGHT);
      ctx.fillRect(WIDTH, 0, margin, HEIGHT);
      ctx.fillStyle = earth;
      const left = match.ground[0] ?? HEIGHT;
      const right = match.ground[WIDTH - 1] ?? HEIGHT;
      ctx.fillRect(-margin, left, margin, HEIGHT - left);
      ctx.fillRect(WIDTH, right, margin, HEIGHT - right);
      ctx.fillRect(-margin, HEIGHT, WIDTH + margin * 2, margin);
    }
  };
}
