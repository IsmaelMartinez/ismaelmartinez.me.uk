/**
 * The picture a shared link to Two Casks shows, one to a language: the game's own title picture and lettering,
 * read back from its canvases a pixel of paint to a pixel, and copied up four times with smoothing off.
 * Writes public/fun/casks/card-{en,es,cat}.png (1200 x 630). Run it again if the opening picture or the name changes.
 *
 * Not wired into npm scripts or CI: it needs a browser and an ad-hoc dependency, and the game being served.
 *
 *   npm i --no-save playwright-core
 *   npm run dev
 *   node scripts/casks/card.mjs [http://localhost:4321]
 *
 * CHROMIUM names a browser to use instead of Playwright's own.
 */
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';

const server = process.argv[2] ?? 'http://localhost:4321';
const out = new URL('../../public/fun/casks/', import.meta.url);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
// Less motion, so that nothing is caught half way through anything.
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
for (const lang of ['en', 'es', 'cat']) {
  await page.goto(`${server}/${lang}/fun/casks/`);
  // The place is painted after the page is there.
  await page.waitForTimeout(3000);
  const png = await page.evaluate(() => {
    const sheet = (width, height) => {
      const canvas = document.createElement('canvas');
      Object.assign(canvas, { width, height });
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      return [canvas, ctx];
    };
    // The picture is on show copied up whole, and the name lies over it at the size it was painted.
    const [picture, small] = sheet(320, 180);
    small.drawImage(document.getElementById('game-canvas'), 0, 0, 320, 180);
    const [card, ctx] = sheet(1200, 630);
    // 300 across takes in the longest of the three names; from 20 down has the name at the top and Paco's feet in.
    for (const layer of [picture, document.getElementById('title')]) ctx.drawImage(layer, 10, 20, 300, 157.5, 0, 0, 1200, 630);
    return card.toDataURL('image/png');
  });
  writeFileSync(new URL(`card-${lang}.png`, out), Buffer.from(png.split(',')[1], 'base64'));
}
await browser.close();
