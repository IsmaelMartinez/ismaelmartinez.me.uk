/**
 * Whether the way on and the way back are in one spot on every screen of Super Paddock, by size of screen and language, and
 * whether anything on them is cut off, too low to press or under the foot. The owner's complaint in December 2026 was that
 * on a phone the buttons were all over the place: the red one stood in seven spots, and the way back in eight.
 *
 * Not in CI: it needs a browser. Nothing of the game is drawn, so it takes a few minutes and no graphics card.
 *
 *   npm i --no-save playwright-core
 *   node node_modules/vite/bin/vite.js --config scripts/grandprix/menuspots/vite.config.mjs --port 5199 --strictPort &   (npx would leave its server behind)
 *   node scripts/grandprix/menuspots.js http://localhost:5199/ [a folder for pictures]
 *
 * Ends with 1 if something is wrong.
 */
import { chromium } from 'playwright-core';

const [url = 'http://localhost:5199/', folder] = process.argv.slice(2);
/** And, for an iPhone, what it keeps for itself at its edges: the notch and the bar at the foot. */
const SCREENS = [[844, 390], [667, 375], [390, 844], [360, 800], [360, 640], [844, 390, { left: 59, right: 59, bottom: 21 }], [390, 844, { left: 0, right: 0, bottom: 34 }],
  // A folded phone and the oldest small one, wide ones, and tablets held upright.
  [280, 653], [320, 568], [932, 430], [1024, 480], [768, 1024], [820, 1180], [1024, 1366]];
/** Without thumbs: small windows (640x360 is also a 1280x720 laptop zoomed to 200 per cent) and a 21:9 monitor. */
const WINDOWS = [[640, 360], [640, 400], [800, 450], [2560, 1080]];
/** Pages of the browser at work at once. */
const AT_ONCE = 3;
/** One says how to get the whole screen, in the how-to, and by this it is known for one. */
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
/** How far the middle of a button may be from where it was on the first screen, px. */
const NEAR = 24;
/** The lowest thing there is to press, px. */
const LOW = 43;

/** In the page. */
function measure() {
  const at = e => {
    const r = e?.getBoundingClientRect();
    return r?.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, right: r.right, top: r.top, bottom: r.bottom, h: r.height, name: e.innerText.replace(/\n/g, '/') } : null;
  };
  const screen = document.querySelector('.gp-screen');
  const seen = e => e.getBoundingClientRect().width && getComputedStyle(e).visibility !== 'hidden';
  const foot = [...screen.querySelectorAll('.gp-row > *')].filter(seen).map(at);
  const wide = [...screen.querySelectorAll('*')].filter(e => seen(e) && getComputedStyle(e).overflowX !== 'auto' && !e.closest('svg, .gp-title > div') && !e.matches('input, .gp-deck, .gp-swatches, .gp-swatch, .gp-said') && e.clientWidth && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 7
    // The longest name somebody can give themselves is cut short in a table on purpose.
    && !(e.matches('td') && /^m{16}$/i.test(e.innerText)));
  const out = [];
  for (const b of screen.querySelectorAll('.gp-row > *')) {
    const box = b.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(b);
    if (box.width && [...range.getClientRects()].some(r => r.right > box.right || r.left < box.left || r.top < box.top - 3 || r.bottom > box.bottom + 3)) out.push(b.innerText);
  }
  const row = screen.querySelector('.gp-row')?.getBoundingClientRect();
  // In the showroom the words lie over the picture beside the buttons, and none may lie under one.
  const words = (screen.matches('.gp-show') ? [...screen.querySelectorAll('h2, .says, .who, .versus, .gp-why, .gp-trait span, .gp-trait em')] : []).filter(seen).map(e => {
    const range = document.createRange();
    range.selectNodeContents(e);
    return { name: e.innerText.slice(0, 24), r: range.getBoundingClientRect() };
  });
  const covers = [...screen.querySelectorAll('button')].filter(seen).map(e => e.getBoundingClientRect());
  const signs = screen.matches('.gp-show') ? [...screen.querySelectorAll('.gp-hear .gp-sign, .gp-go, .gp-closeups button, .gp-tools button, .gp-row > *')].filter(seen).map(e => ({ name: e.getAttribute('aria-label') || e.innerText || 'a sign', r: e.getBoundingClientRect() })) : [];
  const meet = signs.flatMap((a, k) => signs.slice(k + 1).filter(b => Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1).map(b => `${a.name} on ${b.name}`));
  const covered = [...new Set(words.filter(({ r }) => covers.some(b => Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 4)).map(w => w.name))];
  // The corner's buttons lie over the page: nothing with words in it may be under them before anybody has scrolled.
  const tools = [...screen.querySelectorAll('.gp-corner button')].filter(seen).map(e => e.getBoundingClientRect());
  // The letters themselves: the box of a line that is a block is as wide as the page, with nothing in most of it.
  const words_ = document.createTreeWalker(screen, NodeFilter.SHOW_TEXT);
  const texts = [];
  for (let n; (n = words_.nextNode()); ) {
    if (!n.textContent.trim() || !n.parentElement.closest('h1, h2, h3, p, dt, dd') || !seen(n.parentElement)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    // The box of a line has room over and under the letters that nothing is drawn in.
    const size = parseFloat(getComputedStyle(n.parentElement).fontSize);
    for (const r of range.getClientRects()) {
      const empty = Math.max(0, r.height - size * 0.75) / 2;
      texts.push({ name: n.textContent.slice(0, 20), r: { left: r.left, right: r.right, top: r.top + empty, bottom: r.bottom - empty } });
    }
  }
  const under = [...new Set(texts.filter(({ r }) => tools.some(b => Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 4)).map(t => t.name))];
  // A list of keys that spills runs on under whatever stands beside it.
  const spilt = [...screen.querySelectorAll('.gp-keys')].filter(seen).filter(e => [...e.children].some(c => {
    const range = document.createRange();
    range.selectNodeContents(c);
    return [...range.getClientRects()].some(r => r.right > e.getBoundingClientRect().right + 1);
  })).length;
  // Every button can be brought to where it can be pressed: by scrolling if need be, and with nothing on top of it then.
  const lost = [...screen.querySelectorAll('button, summary, a, input')].filter(seen).filter(e => e.checkVisibility({ visibilityProperty: true })).filter(e => {
    e.scrollIntoView({ block: 'center', inline: 'center' });
    // A link that runs over two lines has nothing of it in the middle of its box.
    const r = e.getClientRects()[0];
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !hit || (hit !== e && !e.contains(hit) && !hit.contains(e) && !hit.closest('.gp-view, .gp-on'));
  }).map(e => e.getAttribute('aria-label') || e.innerText.slice(0, 20) || `${e.tagName}.${e.className} in ${e.parentElement.className}`);
  screen.scrollTo(0, 0);
  screen.querySelectorAll('*').forEach(e => e.scrollTop && (e.scrollTop = 0));
  screen.scrollLeft = 0;
  return {
    spilt, tools: under, lost,
    covered, meet,
    // What scrolls by shows again under a foot that does not reach the edge.
    gap: row && screen.scrollHeight > screen.clientHeight + 1 ? Math.round(innerHeight - row.bottom) : 0,
    main: at(screen.querySelector('.gp-row .way')), back: at(screen.querySelector('.gp-row .back')), out, sideways: screen.scrollWidth > screen.clientWidth,
    // On a phone on its side the first five and those round the player are there without a finger on the page.
    under: innerHeight <= 520 && screen.querySelector('.gp-newsrow') ? [...screen.querySelectorAll('.gp-brisk tr')].filter(seen).map(at).filter(b => b.bottom > foot[0].top + 2).map(b => b.name.replace(/\s+/g, ' ')) : [],
    low: [...screen.querySelectorAll('button, summary')].filter(seen).filter(e => !e.closest('.gp-tools') && !e.matches('.gp-on')).map(at).filter(b => b.h < 43).map(b => b.name),
    wide: wide.map(e => `${e.className} ${e.innerText.slice(0, 24).replace(/\n/g, '/')}`),
    over: foot.flatMap((a, k) => foot.slice(k + 1).filter(b => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1).map(b => `${a.name} on ${b.name}`))
  };
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
let wrong = 0;
/** One size of screen, every page in every language. */
async function look([w, h, edges], touch) {
    const said = [];
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce', ...(edges ? { userAgent: IPHONE } : {}) });
    page.on('pageerror', e => {
      console.log('error in the page:', String(e));
      wrong++;
    });
    if (edges) await (await page.context().newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, ...edges } });
    await page.goto(url);
    await page.waitForFunction(() => window.pages);
    const first = {};
    for (const lang of ['en', 'es', 'cat']) for (const name of await page.evaluate(() => window.pages)) {
      await page.evaluate(([name, lang]) => window.show(name, lang), [name, lang]);
      await page.waitForTimeout(150);
      const m = await page.evaluate(measure);
      const bad = [];
      for (const what of ['main', 'back']) {
        const b = m[what];
        if (!b) continue;
        const was = (first[what] ??= b);
        // The way back is found by the corner it stands in, for its words are of any length.
        const off = what === 'main' ? Math.hypot(b.x - was.x, b.y - was.y) : Math.hypot(b.left - was.left, b.bottom - was.bottom);
        if (off > NEAR && (h <= 640 || w <= 760)) bad.push(`${what} is ${off.toFixed(0)} px from its spot`);
        if (b.bottom > h - (edges?.bottom ?? 0) || b.right > w - (edges ? edges.right - 8 : 0) || b.left < (edges ? edges.left - 8 : 0)) bad.push(`${what} is off the screen`);
      }
      if (m.sideways) bad.push('scrolls sideways');
      if (m.gap > 0) bad.push(`the page shows ${m.gap} px of itself under the foot`);
      if (m.under.length) bad.push(`rows under the foot: ${m.under.join(', ')}`);
      if (m.low.length) bad.push(`lower than ${LOW} px: ${m.low.join(', ')}`);
      if (m.out.length) bad.push(`words out of their button: ${m.out.join(', ')}`);
      if (m.wide.length) bad.push(`cut off: ${m.wide.join(', ')}`);
      if (m.spilt) bad.push('the list of keys spills');
      if (m.tools.length) bad.push(`under the corner's buttons: ${m.tools.join(', ')}`);
      if (m.lost.length) bad.push(`cannot be pressed: ${m.lost.join(', ')}`);
      if (m.covered.length) bad.push(`under a button: ${m.covered.join(', ')}`);
      bad.push(...m.over, ...m.meet);
      wrong += bad.length;
      said.push(`${w}x${h}${edges ? '*' : ' '} ${lang.padEnd(3)} ${name.padEnd(7)} ${m.main ? `${Math.round(m.main.x)},${Math.round(m.main.y)}` : '-'}${bad.length ? `   WRONG: ${bad.join('; ')}` : ''}`);
      if (folder) await page.screenshot({ path: `${folder}/${w}x${h}${edges ? '-notch' : ''}-${lang}-${name}.png` });
    }
    await page.close();
    console.log(said.join('\n'));
}
try {
  const queue = [...SCREENS.map(q => [q, true]), ...WINDOWS.map(q => [q, false])];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (queue.length) await look(...queue.shift());
  }));
} finally {
  await browser.close();
}
process.exit(wrong ? 1 : 0);
