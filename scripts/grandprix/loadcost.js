/**
 * What it costs to make a circuit ready: how many megabytes of objects are made on the way, dropped ones included, and how
 * long it takes. They are what makes a phone stop and collect in the middle of a load, or close the tab. In December 2026
 * it was 2,800 MB for a circuit and is about 850 now; the aim is 800.
 *
 * Not in CI: it needs a browser. It opens the standalone page as a phone would, once with nothing saved and once more
 * straight after, and counts until the title screen has its film behind it.
 *
 *   npm i --no-save playwright-core
 *   node node_modules/vite/bin/vite.js --config scripts/grandprix/standalone/vite.config.mjs --port 5195 --strictPort &   (npx would leave its server behind)
 *   node scripts/grandprix/loadcost.js http://localhost:5195/ [most, in MB]
 *
 * Says who made the most of it, and ends with 1 if there was more than `most`.
 */
import { chromium } from 'playwright-core';

const [url = 'http://localhost:5195/', most = '1000'] = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});
let over = false;
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(0);
  page.on('pageerror', e => {
    console.log('error in the page:', String(e));
    over = true;
  });
  const cdp = await page.context().newCDPSession(page);
  for (const name of ['first', 'again']) {
    await page.goto('about:blank');
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 65536, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    const from = Date.now();
    await page.goto(url);
    // The title is up at once, over nothing: the page is bare until the film behind it can be shown. What is left standing if that fails is a notice.
    const how = await page.waitForFunction(() => {
      if (document.querySelector('.gp-load[role="alert"]')) return 'failed';
      const bare = document.querySelector('.gp-bare');
      window.seen ||= Boolean(bare);
      return window.seen && !bare && 'up';
    }, null, { timeout: 240000, polling: 50 });
    if (await how.jsonValue() === 'failed') throw new Error('the page could not put a circuit up');
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    const by = new Map();
    let all = 0;
    const walk = node => {
      const { functionName, url: file, lineNumber } = node.callFrame;
      const key = `${functionName || '(unnamed)'} ${file.split('/').pop().split('?')[0]}:${lineNumber + 1}`;
      by.set(key, (by.get(key) ?? 0) + node.selfSize);
      all += node.selfSize;
      node.children.forEach(walk);
    };
    walk(profile.head);
    const mb = bytes => (bytes / 1048576).toFixed(0).padStart(5);
    console.log(`${name}: ${mb(all)} MB in ${((Date.now() - from) / 1000).toFixed(0)} s`);
    if (name === 'first') for (const [key, bytes] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(` ${mb(bytes)}  ${key}`);
    over ||= all / 1048576 > Number(most);
  }
} finally {
  await browser.close();
}
process.exit(over ? 1 : 0);
