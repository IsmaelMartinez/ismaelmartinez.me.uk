/** Puts the picture together, once a frame, over one baked layer for the place and its weather. */
import { createStaticLayer, hash01, setupHiDpiCanvas, type HiDpiCanvas } from '../engine';
import { drawBoots, drawCaptain, drawCask, drawCow, drawFisher, drawGull, drawPaco, drawSheep, drawSteak, drawTin, drawTowel, type PacoPose } from './people';
import { H, W, type Place } from './places';
import { oval, paintPlace, slab, stroke, type Ctx } from './scene';
import { visible, type Speaker, type Story, type Weather } from './story';

/** Where Paco's feet are: down on the sand or up on the quay. */
export const GROUND: Record<Place, number> = { beach: 322, harbour: 326 };

export interface Frame {
  story: Story;
  paco: PacoPose & { x: number };
  speaking: Speaker | null;
  clock: number;
  /** Seconds the steak has been in the air, or null when it is not. */
  steak: number | null;
  /** The pub's door stands open. */
  door: boolean;
  /** Decoration keeps still for whoever asked for less motion. */
  still: boolean;
}

/** Where a speaker's words go: over their head. */
export function mouthOf(who: Speaker, place: Place, pacoX: number, sitting: boolean): { x: number; y: number } {
  switch (who) {
    case 'gull':
      return place === 'beach' ? { x: 74, y: 118 } : { x: 346, y: 118 };
    case 'cow':
      return { x: 530, y: 182 };
    case 'captain':
      return { x: 512, y: 182 };
    case 'fisher':
      return { x: 300, y: 172 };
    case 'crowd':
    case 'dolors':
    case 'lawyer':
      return { x: 102, y: 160 };
    default:
      return { x: pacoX, y: GROUND[place] - (sitting ? 92 : 128) };
  }
}

export function createRenderer(canvas: HTMLCanvasElement, ctx: Ctx, notYet: string) {
  let place: Place = 'beach';
  let weather: Weather = 'fog';
  const backdrop = createStaticLayer(W, H, c => paintPlace(c, place, weather));
  const screen: HiDpiCanvas = setupHiDpiCanvas(canvas, ctx, W, H, { onApply: dpr => backdrop.rebuild(dpr) });

  function waves(t: number, from: number, to: number): void {
    const rough = weather === 'wind' ? 2.2 : weather === 'rain' ? 1.4 : 1;
    for (let i = 0; i < 16; i++) {
      const y = 180 + (i % 5) * 9;
      const x = from + ((hash01(i, 51) * (to - from) + t * (3 + (i % 3)) * rough) % (to - from));
      stroke(ctx, 'rgba(255,255,255,0.5)', 1.6, x, y, x + 5 + rough * 2, y - rough, x + 12 + rough * 3, y);
    }
  }

  function fog(at: number): void {
    const clear = ctx.createRadialGradient(at, 280, 50, at, 270, 290);
    clear.addColorStop(0, 'rgba(222,229,228,0.1)');
    clear.addColorStop(0.5, 'rgba(222,229,228,0.86)');
    clear.addColorStop(1, 'rgba(222,229,228,0.98)');
    ctx.fillStyle = clear;
    ctx.fillRect(0, 0, W, H);
  }

  function air(f: Frame): void {
    const t = f.still ? 0 : f.clock;
    if (weather === 'rain') {
      for (let i = 0; i < 90; i++) {
        const y = (hash01(i, 61) * H + t * (430 + hash01(i, 63) * 160)) % H;
        const x = (hash01(i, 67) * (W + 80) - y * 0.16 + W) % W;
        stroke(ctx, 'rgba(214,232,240,0.55)', 1.2, x, y, x - 2, y + 11);
      }
    } else if (weather === 'wind') {
      for (let i = 0; i < 9; i++) {
        const x = ((hash01(i, 71) * 900 + t * (330 + i * 22)) % 900) - 130;
        const y = 40 + hash01(i, 73) * 250;
        stroke(ctx, 'rgba(255,255,255,0.45)', 1.6, x, y, x + 40, y - 3, x + 78, y + 2);
      }
      // There is always one.
      const lap = t % 11;
      if (!f.still && lap < 2.4) drawSheep(ctx, -30 + lap * 300, 90 + Math.sin(lap * 4) * 20, lap * 2.4);
    } else if (weather === 'fog') {
      for (let i = 0; i < 5; i++) {
        const x = ((hash01(i, 81) * 900 + t * (5 + i * 2)) % 960) - 160;
        oval(ctx, 'rgba(236,241,240,0.2)', x, 150 + i * 42, 150, 16);
      }
    }
  }

  function draw(f: Frame): void {
    const s = f.story;
    if (s.place !== place || s.weather !== weather) {
      place = s.place;
      weather = s.weather;
      backdrop.rebuild();
    }
    const there = visible(s);
    const says = (who: Speaker) => f.speaking === who;
    const t = f.still ? 0 : f.clock;
    backdrop.draw(ctx);
    if (place === 'beach') {
      waves(t, 0, 300);
      if (weather !== 'fog' || says('gull')) drawGull(ctx, 78, 166, says('gull'), f.clock);
      if (weather !== 'fog' && !s.items.includes('towel')) drawTowel(ctx);
      if (there.includes('cow') || says('cow')) drawCow(ctx, 548, 292, says('cow'), f.clock);
      if (there.includes('tin')) drawTin(ctx, 542, 294);
      if (weather === 'fog') fog(290);
      if (there.includes('empty')) drawCask(ctx, 209, 302, 1, '');
      if (there.includes('full')) drawCask(ctx, 361, 302, 1, notYet);
    } else {
      waves(t, 222, 400);
      if (there.includes('gull')) drawGull(ctx, 350, 164, says('gull'), f.clock);
      if (weather === 'rain') {
        // The captain and her tea, behind glass.
        ctx.save();
        ctx.beginPath();
        ctx.rect(556, 199, 62, 38);
        ctx.clip();
        drawCaptain(ctx, 588, 306, says('captain'), f.clock);
        ctx.restore();
      } else if (weather !== 'fog') drawCaptain(ctx, 514, 298, says('captain'), f.clock);
      if (weather === 'fog') fog(230);
      drawFisher(ctx, 294, 300, says('fisher'), f.clock, f.still ? 0 : 1);
      drawBoots(ctx, 356, 300);
      if (f.door) {
        ctx.fillStyle = '#ffcf6b';
        ctx.beginPath();
        ctx.roundRect(67, 174, 70, 126, [34, 34, 0, 0]);
        ctx.fill();
        for (const [x, r] of [[82, 10], [102, 12], [122, 10]]) {
          oval(ctx, '#7a4526', x, 230, r);
          slab(ctx, '#7a4526', x - r - 2, 240, r * 2 + 4, 60, 6);
        }
      }
    }
    drawPaco(ctx, f.paco.x, GROUND[place], f.paco);
    air(f);
    if (f.steak !== null) {
      const glow = Math.min(1, f.steak * 2, (3 - f.steak) * 2);
      ctx.save();
      ctx.globalAlpha = Math.max(0, glow);
      ctx.fillStyle = 'rgba(70,40,10,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.translate(320, 130);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        ctx.fillStyle = 'rgba(255,214,110,0.3)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-34, -300);
        ctx.lineTo(34, -300);
        ctx.fill();
      }
      oval(ctx, 'rgba(255,240,180,0.85)', 0, 0, 72);
      drawSteak(ctx, 0, 0, f.still ? 0 : f.steak);
      ctx.restore();
    }
  }

  return { draw, toLogical: screen.toLogical };
}
