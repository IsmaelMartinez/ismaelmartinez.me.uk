/**
 * How much of the picture the instruments of Super Paddock lie over, by moment, size of screen and language, and whether
 * anything in them is too small to read, cut off or on top of something else. The owner's complaint in December 2026 was
 * that on a phone they left little of the road: they covered some 20 per cent of it, and are at half of that now.
 *
 * Not in CI: it needs a browser. Nothing is drawn, so it wants no graphics card, and takes about five minutes.
 *
 *   npm i --no-save playwright-core
 *   node node_modules/vite/bin/vite.js --config scripts/grandprix/hudcover/vite.config.mjs --port 5198 --strictPort &   (npx would leave its server behind)
 *   node scripts/grandprix/hudcover.js http://localhost:5198/ [a folder for pictures]
 *
 * What is added up is the boxes of all that paints something, each square pixel once; the thumbs' own buttons are not in it.
 * Ends with 1 if a limit is broken.
 */
import { chromium } from 'playwright-core';

const [url = 'http://localhost:5198/', folder] = process.argv.slice(2);
/** Width, height, thumbs, and the most of the picture that may be covered in each kind of moment, per cent. */
const SCREENS = [
  { w: 844, h: 390, touch: true, driving: 13, cards: 13 }, { w: 667, h: 375, touch: true, driving: 16, cards: 16 },
  { w: 390, h: 844, touch: true, driving: 12, cards: 13 }, { w: 360, h: 800, touch: true, driving: 13, cards: 14 },
  { w: 568, h: 320, touch: true, driving: 22, cards: 22 }, { w: 320, h: 568, touch: true, driving: 22, cards: 22 }, { w: 1024, h: 768, touch: true, driving: 15, cards: 15 },
  // An iPhone, whose notch and home bar are its own.
  { w: 844, h: 390, touch: true, driving: 13, cards: 13, edges: { left: 59, right: 59, foot: 21 } }, { w: 390, h: 844, touch: true, driving: 12, cards: 13, edges: { left: 0, right: 0, foot: 34 } },
  // No room between the thumbs, and none for the pedals under the map.
  { w: 540, h: 720, touch: true, driving: 14, cards: 14 }, { w: 320, h: 480, touch: true, driving: 24, cards: 24 },
  { w: 768, h: 1024, touch: true, driving: 11, cards: 15 }, { w: 1440, h: 900, touch: false, driving: 18, cards: 21 },
  // A folded phone, wide phones, a small window (a laptop zoomed to 200 per cent) and a 21:9 monitor.
  { w: 280, h: 653, touch: true, driving: 22, cards: 22 }, { w: 932, h: 430, touch: true, driving: 13, cards: 13 }, { w: 1024, h: 480, touch: true, driving: 15, cards: 15 },
  { w: 640, h: 360, touch: false, driving: 24, cards: 26 }, { w: 2560, h: 1080, touch: false, driving: 18, cards: 21 }
];
/** Pages of the browser at work at once. */
const AT_ONCE = 3;
/** Those in which the car moves, or is about to: nothing at all in the middle, whatever has to be said. */
const DRIVING = ['race', 'duel', 'exit', 'last', 'side', 'soft', 'next', 'hurt', 'wall', 'visit', 'told', 'quali', 'trial', 'lost', 'drill', 'leave', 'worn', 'way', 'taken', 'wrong'];
const MOMENTS = { grid: 'driving', ...Object.fromEntries(DRIVING.map(q => [q, 'driving'])), box: 'cards', go: 'cards', held: 'cards' };
/** Per cent of the middle that is no more than the edge of a line's box, a pixel high and with nothing drawn in it. */
const HAIR = 0.05;
/** Nothing may be set smaller than this, CSS px. */
const LEAST = 10;

/** In the page. */
function measure(edges = { left: 0, right: 0, foot: 0 }) {
  const [W, H] = [innerWidth, innerHeight];
  const root = document.querySelector('.gp');
  const boxes = [];
  const cut = [];
  let least = 99;
  const add = (r, who) => r.width > 0.5 && r.height > 0.5 && boxes.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, who });
  const walk = (e, opacity, who) => {
    const c = getComputedStyle(e);
    if (c.display === 'none' || e.matches('.gp-said, .gp-close')) return;
    const seen = opacity * Number(c.opacity);
    if (seen < 0.2) return;
    if (c.visibility !== 'hidden') {
      if (e.tagName === 'svg') return void add(e.getBoundingClientRect(), who);
      if (c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.backgroundImage !== 'none' || parseFloat(c.borderTopWidth) > 0) add(e.getBoundingClientRect(), who);
      for (const n of e.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          // The box of a line has room over and under the letters that nothing is drawn in.
          const empty = Math.max(0, r.height - parseFloat(c.fontSize)) / 2;
          add({ width: r.width, height: r.height, left: r.left, right: r.right, top: r.top + empty, bottom: r.bottom - empty }, who);
          if (r.left < edges.left || r.right > W - edges.right || r.top < -1 || r.bottom > H - edges.foot) cut.push(n.textContent);
        }
        least = Math.min(least, parseFloat(c.fontSize));
      }
    }
    for (const k of e.children) walk(k, seen, who);
  };
  for (const k of document.querySelector('.gp-hud').children) walk(k, 1, `.${k.className.split(' ').slice(0, 2).join('.')}`);
  walk(document.querySelector('.gp-hold'), 1, '.gp-hold');
  const m = root.dataset.mirror && JSON.parse(root.dataset.mirror);
  if (m) boxes.push({ x0: W / 2 - m.half * W, x1: W / 2 + m.half * W, y0: m.top, y1: m.top + 2 * m.tall * H, who: 'mirror' });
  const mid = JSON.parse(root.dataset.middle);
  const mask = new Uint8Array(W * H);
  for (const b of boxes) for (let y = Math.max(0, Math.round(b.y0)); y < Math.min(H, Math.round(b.y1)); y++) mask.fill(1, y * W + Math.max(0, Math.round(b.x0)), y * W + Math.min(W, Math.max(0, Math.round(b.x1))));
  let [all, middle] = [0, 0];
  mask.forEach((v, i) => {
    if (!v) return;
    all++;
    const [x, y] = [i % W, Math.floor(i / W)];
    if (x > mid.x && x < mid.x + mid.w && y > mid.y && y < Math.round(mid.y + mid.h)) middle++;
  });
  const thumbs = [...document.querySelectorAll('.gp-touch > button')].map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, who: 'thumbs' }));
  const over = new Set();
  boxes.forEach((a, k) => [...boxes.slice(k + 1), ...thumbs].forEach(b => a.who !== b.who && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 2 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 2 && over.add(`${a.who} on ${b.who}`)));
  // Whatever can be pressed for a pause takes the press from what lies under it.
  const hold = document.querySelector('.gp-hold').getBoundingClientRect();
  thumbs.forEach(b => Math.min(hold.right, b.x1) - Math.max(hold.left, b.x0) > 1 && Math.min(hold.bottom, b.y1) - Math.max(hold.top, b.y0) > 1 && over.add('the pause on a button'));
  return { all: (100 * all) / W / H, middle: (100 * middle) / mid.w / mid.h, least, cut: [...new Set(cut)], over: [...over], lines: document.querySelectorAll('.gp-say > *').length,
    // Where each block stands: the same in every moment, whatever is in it.
    spots: [...document.querySelectorAll('[data-box]')].filter(e => e.getBoundingClientRect().width).map(e => { const r = e.getBoundingClientRect(); return [e.dataset.box, [r.left, r.top, r.width, r.height].map(Math.round).join()]; }) };
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
let wrong = 0;
/** One size of screen, every moment in every language. */
async function look(q) {
    const said = [];
    const page = await browser.newPage({ viewport: { width: q.w, height: q.h }, deviceScaleFactor: q.touch ? 2 : 1, hasTouch: q.touch, isMobile: q.touch });
    page.on('pageerror', e => {
      console.log('error in the page:', String(e));
      wrong++;
    });
    const spots = {};
    await page.goto(url);
    await page.waitForFunction(() => window.ready);
    for (const lang of ['en', 'es', 'cat']) for (const [what, kind] of Object.entries(MOMENTS)) {
      await page.evaluate(([what, lang, touch, edges]) => window.show(what, lang, touch, edges), [what, lang, q.touch, q.edges]);
      await page.waitForTimeout(300);
      const m = await page.evaluate(measure, q.edges);
      const bad = [
        m.all > q[kind] && `more than ${q[kind]}`, what !== 'grid' && DRIVING.includes(what) && m.middle > HAIR && `${m.middle.toFixed(1)}% of the middle`, m.lines > 1 && 'two lines at once',
        ...m.spots.map(([k, at]) => (spots[k] ??= at) !== at && `${k} jumps from ${spots[k]} to ${at}`),
        m.least < LEAST && `${m.least} px`, m.cut.length && `cut off: ${m.cut.join(', ')}`, m.over.length && m.over.join(', ')
      ].filter(Boolean);
      wrong += bad.length;
      said.push(`${q.w}x${q.h}${q.edges ? ' notch' : ''} ${lang.padEnd(3)} ${what.padEnd(5)} ${m.all.toFixed(1).padStart(5)}%${bad.length ? `   WRONG: ${bad.join('; ')}` : ''}`);
      if (folder) await page.screenshot({ path: `${folder}/${q.w}x${q.h}${q.edges ? 'n' : ''}-${lang}-${what}.png` });
    }
    await page.close();
    console.log(said.join('\n'));
}
try {
  const queue = [...SCREENS];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (queue.length) await look(queue.shift());
  }));
} finally {
  await browser.close();
}
process.exit(wrong ? 1 : 0);
