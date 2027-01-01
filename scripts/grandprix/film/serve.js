/** What `film.js` and `framecost.js` share: a page over one checkout of the game, and a browser that draws in software, or with `CARD=metal` (a Mac) or `CARD=vulkan` (Linux) on the machine's own card. */
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../../', import.meta.url));

export const openBrowser = () => chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium',
  args: process.env.CARD
    ? ['--headless=new', `--use-angle=${process.env.CARD}`, '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});

/**
 * Serves the page in `folder` (beside this script's own) with the game of the checkout `tree` behind it, on whatever port is
 * free, so that nobody else's server can answer in its place. The checkout needs no node_modules of its own.
 */
export async function serve(folder, tree = root) {
  const from = resolve(tree);
  if (!existsSync(join(from, 'src/games/grandprix'))) throw new Error(`no game in ${from}`);
  const modules = [from, root].map(d => join(d, 'node_modules')).find(d => existsSync(join(d, 'three')));
  const game = {
    name: 'the-game-of-that-checkout',
    enforce: 'pre',
    // The pages import the game from beside them, which is what gives them their types.
    resolveId(source, importer) {
      const way = source.match(/^(?:\.\.\/){3}((?:src|tests)\/.*)/);
      return way && importer?.startsWith(join(root, 'scripts')) ? this.resolve(join(from, way[1]), undefined, { skipSelf: true }) : null;
    },
    // How many pictures are packed small on the card depends on how long it takes, which in software is luck: here they all are, as on a real one.
    transform(code, id) {
      if (!id.includes('gl/squash.ts')) return null;
      if (!/const SLOWEST = \d+/.test(code)) console.log('squash.ts has no SLOWEST any more: memory and pictures may differ from one run to the next');
      return code.replace(/const SLOWEST = \d+/, 'const SLOWEST = 1e9');
    }
  };
  const server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL(`../${folder}/`, import.meta.url)),
    cacheDir: join(tmpdir(), `paddock-${folder}-${process.pid}`),
    logLevel: 'error',
    plugins: [game],
    resolve: { alias: { three: join(modules, 'three') } },
    optimizeDeps: { noDiscovery: true },
    server: { port: 0, hmr: false, watch: null, fs: { strict: false } }
  });
  await server.listen();
  return { url: `http://localhost:${server.httpServer.address().port}/`, close: () => server.close() };
}

/** Opens it, and waits until the page is there. Whatever goes wrong in it is said here. */
export async function open(browser, url, [width, height], dpr = 1) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  page.setDefaultTimeout(0);
  page.on('pageerror', e => console.log('error in the page:', String(e.stack)));
  page.on('console', m => m.type() === 'error' && console.log('from the page:', m.text().slice(0, 600)));
  await page.goto(url);
  await page.waitForFunction(() => 'page' in window, null, { timeout: 120_000 });
  return page;
}
