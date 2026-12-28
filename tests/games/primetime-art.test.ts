import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTranslations } from '../../src/i18n/translations';
import { CANVAS_W } from '../../src/games/primetime/arena';
import { missingGlyphs, textWidth } from '../../src/games/primetime/font';
import { fitPicture } from '../../src/games/primetime/framebuffer';
import { BOSS_NAME, GUN_LIFT, PLAYER_FEET, bannerLines } from '../../src/games/primetime/render';
import { ALL_SPRITES, GRUNT_KITS, GRUNT_LOOKS, MUZZLE, PLAYER, STRIDE, facing, gruntSprite, turned } from '../../src/games/primetime/sprites';
import { DOME_THEME, THEMES, themeFor } from '../../src/games/primetime/scene';

const DIR = 'src/games/primetime';

/** Everything the game sets in its own bitmap letters. */
const drawn = (['en', 'es', 'cat'] as const).flatMap(lang => {
  const t = useTranslations(lang);
  const keys = [
    ...['welcome', 'bigMoney', 'bigPrizes', 'loveIt', 'carnage', 'goodLuck', 'newCar', 'noKeys', 'extraLife'].map(k => `host.${k}`),
    'studioBanner',
    'dome',
    'lastLife',
    'paused',
    'pausedHint'
  ];
  return keys.map(k => t(`fun.primetime.${k}` as Parameters<typeof t>[0]).replace('{n}', '3'));
});

describe('the pixel lettering', () => {
  it('has a glyph for every letter the show puts on screen, in all three languages', () => {
    for (const text of [...drawn, ...Object.values(BOSS_NAME), '+$1,234,567,890', '14.5', 'PRIME TIME', '★$'])
      expect(missingGlyphs(text), text).toEqual([]);
  });

  it('fits every banner on the floor, on two lines at most', () => {
    for (const text of drawn) {
      const lines = bannerLines(text);
      expect(lines.join(' ')).toBe(text);
      for (const line of lines) expect(textWidth(line) * 2, line).toBeLessThan(CANVAS_W - 60);
    }
  });
});

describe('the picture on the page', () => {
  it('is a whole number of device pixels to one wherever that fills the column', () => {
    expect(fitPicture(684, 1)).toEqual({ scale: 1, css: 684 });
    expect(fitPicture(684, 2)).toEqual({ scale: 2, css: 684 });
    expect(fitPicture(684, 3)).toEqual({ scale: 3, css: 684 });
    // A little room to spare is left as a margin, never stretched into.
    expect(fitPicture(720, 1)).toEqual({ scale: 1, css: 684 });
  });

  it('fills a phone from a bigger store, so the browser only ever shrinks it', () => {
    for (const [avail, dpr] of [[338, 3], [338, 2], [360, 2.625], [390, 1.5], [684, 1.5]]) {
      const { scale, css } = fitPicture(avail, dpr);
      expect(css).toBe(avail);
      expect(Number.isInteger(scale)).toBe(true);
      expect(scale * CANVAS_W).toBeGreaterThan(avail * dpr);
    }
  });
});

describe('the figures', () => {
  it('stand on a point under their own picture', () => {
    for (const [name, { rows, at }] of Object.entries(ALL_SPRITES)) {
      if (!at) continue;
      expect(at[0], name).toBeGreaterThanOrEqual(0);
      expect(at[0], name).toBeLessThanOrEqual(rows[0].length);
      expect(at[1], name).toBeGreaterThanOrEqual(0);
      expect(at[1], name).toBeLessThanOrEqual(rows.length + 8);
    }
  });

  it('hold every gun on the line its rounds fly along', () => {
    for (let i = 0; i < 8; i++) {
      const { heading, flip } = facing(i);
      const [mx, my] = MUZZLE[heading];
      // The muzzle from the point a round is fired from, the way `drawShots` puts it on screen.
      const x = flip ? -mx : mx;
      const y = my + PLAYER_FEET + GUN_LIFT;
      const [ax, ay] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      expect(Math.abs(x * ay - y * ax), `${i} off the line`).toBeLessThanOrEqual(1);
      expect(x * ax + y * ay, `${i} in front of him`).toBeGreaterThan(8);
    }
  });

  it('give each studio more than one clubber', () => {
    for (let kit = 0; kit < GRUNT_KITS.length; kit++) {
      const palettes = Array.from({ length: GRUNT_LOOKS }, (_, look) => JSON.stringify(gruntSprite(kit, 'se', 0, look).palette));
      expect(new Set(palettes).size).toBe(GRUNT_LOOKS);
    }
  });

  it('face all eight ways, the west side being the east side turned over', () => {
    const seen = Array.from({ length: 8 }, (_, d) => facing(d));
    expect(new Set(seen.map(f => `${f.heading}${f.flip}`)).size).toBe(8);
    for (const [east, west] of [[0, 4], [1, 3], [7, 5]]) {
      expect(seen[west].heading).toBe(seen[east].heading);
      expect(seen[west].flip).toBe(!seen[east].flip);
    }
    for (const { heading } of seen) {
      expect(PLAYER[heading]).toHaveLength(STRIDE + 1);
      expect(MUZZLE[heading]).toHaveLength(2);
      for (let kit = 0; kit < GRUNT_KITS.length; kit++) for (let f = 0; f < STRIDE; f++) expect(gruntSprite(kit, heading, f).rows.length).toBeGreaterThan(20);
    }
  });
});

describe('one size of pixel', () => {
  it('uses nothing the browser would smooth, and no dice of its own', () => {
    const smooth = /\.(arc|ellipse|fillText|strokeText|stroke|rotate|scale(?!\(-1, 1\))|quadraticCurveTo|bezierCurveTo|create(?:Linear|Radial)Gradient)\(|globalAlpha|shadowBlur|drawParticles\(ctx\)/;
    for (const file of readdirSync(DIR).filter(f => ['render.ts', 'scene.ts', 'sprites.ts', 'font.ts', 'pixels.ts', 'title.ts', 'framebuffer.ts'].includes(f))) {
      const code = readFileSync(`${DIR}/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code.match(smooth)?.[0], file).toBeUndefined();
      expect(code.includes('Math.random'), file).toBe(false);
    }
  });
});

describe('a body thrown across the floor', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it('turns about its middle at every angle, the upright one included', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ fillRect: () => {} }) }) });
    for (let n = 0; n < 32; n++) {
      const s = turned('test-body', gruntSprite(0, 'se', 0, 0), (n / 32) * Math.PI * 2)!;
      expect([s.ax, s.ay], `turn ${n}`).toEqual([s.w >> 1, s.h >> 1]);
    }
  });
});

describe('the set behind a finished run', () => {
  it('is the one it finished on', () => {
    expect(themeFor({ phase: 'dome', circuit: 2 }, THEMES[2])).toBe(DOME_THEME);
    expect(themeFor({ phase: 'won', circuit: 2 }, DOME_THEME)).toBe(DOME_THEME);
    expect(themeFor({ phase: 'over', circuit: 1 }, THEMES[1])).toBe(THEMES[1]);
    expect(themeFor({ phase: 'room', circuit: 0 }, DOME_THEME)).toBe(THEMES[0]);
  });
});
