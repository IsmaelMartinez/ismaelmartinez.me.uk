import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'fs';
import {
  TOWERS,
  TOWER_KINDS,
  createTower,
  towerDps,
  towerRange
} from '../../src/games/towerdefense/towers';
import { releasedChain, arcadeOpen } from '../../src/data/release';
import { UNLOCK_CHAIN } from '../../src/games/engine/progress';

// Build tests assert on ./dist and skip when no build exists. CI always
// builds first, so there they always run; locally, `npm run build` first
// to include them (a stale dist means stale assertions).
const hasDist = existsSync('dist/en/index.html');

// `npm run build` has neither DEV nor a Vercel preview env, so the dist under
// test carries the released arcade only (src/data/release.ts); vitest's own
// import.meta.env must not be consulted, as it reads as dev.
const production = { DEV: false };

// CI also builds `dist-preview` under VERCEL_ENV=preview (ci.yml), which
// carries every cabinet whatever RELEASED says. The guards that grep a
// cabinet's page read that build, so they keep running on cabinets the public
// build leaves out; locally, build it with
// `VERCEL_ENV=preview npx astro build --outDir dist-preview` to include them.
const hasPreview = existsSync('dist-preview/en/index.html');

describe.skipIf(!hasDist)('build output', () => {

  const locales = ['en', 'es', 'cat'];

  describe('locale pages exist', () => {
    const pages = ['index.html', 'about/index.html', 'projects/index.html', 'writing/index.html', 'tags/index.html', 'health/index.html'];

    for (const locale of locales) {
      for (const page of pages) {
        it(`${locale}/${page} exists`, () => {
          expect(existsSync(`dist/${locale}/${page}`)).toBe(true);
        });
      }
    }
  });

  // The old Connect page is gone; astro.config.mjs redirects emit a stub that
  // forwards to the localized /about#connect section. If the redirects are
  // removed, this fails as a redirect regression, not as a missing page.
  describe('connect redirect stubs point at about#connect', () => {
    for (const locale of locales) {
      it(`${locale}/connect/index.html is a redirect to /${locale}/about#connect`, () => {
        const html = readFileSync(`dist/${locale}/connect/index.html`, 'utf-8');
        expect(html).toContain(`http-equiv="refresh" content="0;url=/${locale}/about#connect"`);
        expect(html).toContain(`rel="canonical" href="https://ismaelmartinez.me.uk/${locale}/about#connect"`);
      });
    }
  });

  // The tool bar used to carry `70`, `110` and `90` typed straight into the
  // markup and nothing else — no damage, no reach, no splash — which is how a
  // player came to rank three towers by price when price ranks them the wrong
  // way round (#263). It is rendered from the tower table now, and this is the
  // guard that keeps it that way: the numbers are computed here from the same
  // TOWERS the game fires with, so putting a literal back in the page turns
  // this red the moment anyone retunes a tower.
  describe.skipIf(!hasPreview)('Line Hold tool bar carries the tower table\u2019s own numbers', () => {
    for (const locale of locales) {
      it(`${locale} tool bar shows dps, range and splash from TOWERS`, () => {
        const html = readFileSync(`dist-preview/${locale}/fun/towerdefense/index.html`, 'utf-8');
        for (const kind of TOWER_KINDS) {
          const fresh = createTower(kind, 0);
          expect(html, `${kind} cost`).toContain(`>${TOWERS[kind].cost}<`);
          expect(html, `${kind} dps`).toContain(`\u2694 ${Math.round(towerDps(fresh))}`);
          expect(html, `${kind} range`).toContain(`\u25ce ${towerRange(fresh)}`);
          if (TOWERS[kind].splash > 0) {
            expect(html, `${kind} splash`).toContain(`\ud83d\udca5 ${TOWERS[kind].splash}`);
          }
          if (TOWERS[kind].slow > 0) {
            expect(html, `${kind} slow`).toContain(`\u2744 ${TOWERS[kind].slow}`);
          }
        }
      });
    }
  });

  describe('RSS feeds exist', () => {
    for (const locale of locales) {
      it(`${locale}/rss.xml exists`, () => {
        expect(existsSync(`dist/${locale}/rss.xml`)).toBe(true);
      });
    }
  });

  describe('security meta tags present', () => {
    it('en/index.html contains CSP meta tag', () => {
      const html = readFileSync('dist/en/index.html', 'utf-8');
      expect(html).toContain('Content-Security-Policy');
      expect(html).toContain("default-src 'self'");
    });

    it('en/index.html contains referrer policy', () => {
      const html = readFileSync('dist/en/index.html', 'utf-8');
      expect(html).toContain('strict-origin-when-cross-origin');
    });
  });

  describe('SEO tags present', () => {
    for (const locale of locales) {
      it(`${locale}/index.html has canonical URL`, () => {
        const html = readFileSync(`dist/${locale}/index.html`, 'utf-8');
        expect(html).toContain('rel="canonical"');
      });

      it(`${locale}/index.html has hreflang tags`, () => {
        const html = readFileSync(`dist/${locale}/index.html`, 'utf-8');
        expect(html).toContain('hreflang="en"');
        expect(html).toContain('hreflang="es"');
        expect(html).toContain('hreflang="ca"');
        expect(html).toContain('hreflang="x-default"');
      });
    }
  });

  /**
   * Asserted against the built page rather than a test fixture, because the
   * defect is in the markup the server renders and a hand-written skeleton
   * could not have caught it. Microcity's Retire button once carried an
   * aria-label holding the *hint*, which replaced the visible "Retire" as the
   * accessible name: voice control had nothing to match on and screen readers
   * announced a name that did not contain the label (WCAG 2.5.3). The hint
   * belongs in `title`, which is a description, not a name.
   */
  describe.skipIf(!hasPreview)('Microcity retire controls keep their visible label as their name', () => {
    for (const locale of locales) {
      it(`${locale}/fun/city keeps the label in the name and guards the run`, () => {
        const html = readFileSync(`dist-preview/${locale}/fun/city/index.html`, 'utf-8');
        const buttons = html.match(/<button[^>]*id="retire[^"]*"[^>]*>/g) ?? [];
        // The control itself plus the two answers on its confirmation.
        expect(buttons).toHaveLength(3);
        for (const button of buttons) expect(button).not.toContain('aria-label');
        expect(html).toContain('id="retire-btn"');
        expect(html).toContain('id="retire-overlay"');
        expect(html).toContain('role="alertdialog"');
      });
    }
  });

  // Their words change with what they would do, and a fixed name would hide that.
  describe.skipIf(!hasPreview)('CALCIO thumb buttons are named by the words on them', () => {
    for (const locale of locales) {
      it(`${locale}/fun/football`, () => {
        const html = readFileSync(`dist-preview/${locale}/fun/football/index.html`, 'utf-8');
        const buttons = html.match(/<button[^>]*id="btn-(shoot|cross|pass)"[^>]*>/g) ?? [];
        expect(buttons).toHaveLength(3);
        for (const button of buttons) expect(button).not.toContain('aria-label');
      });
    }
  });

  // The arcade opens in waves (src/data/release.ts): a cabinet past the
  // current wave has no page, no sitemap entry and no link, and while nothing
  // is released neither does the floor. Written against the manifest rather
  // than a fixed list so it stays true as each wave bumps RELEASED.
  describe('the arcade release gate', () => {
    const released = releasedChain(production) as readonly string[];
    const open = arcadeOpen(production);

    it('builds exactly the released cabinets, in every locale', () => {
      for (const locale of locales) {
        expect(existsSync(`dist/${locale}/fun/index.html`), `${locale} floor`).toBe(open);
        for (const id of UNLOCK_CHAIN) {
          expect(existsSync(`dist/${locale}/fun/${id}/index.html`), `${locale}/fun/${id}`).toBe(released.includes(id));
        }
      }
    });

    it('lists only released arcade URLs in the sitemap', () => {
      const sitemaps = readdirSync('dist').filter(f => /^sitemap.*\.xml$/.test(f));
      expect(sitemaps.length).toBeGreaterThan(0);
      const xml = sitemaps.map(file => readFileSync(`dist/${file}`, 'utf-8')).join('\n');
      expect(xml.includes('/en/fun/</loc>')).toBe(open);
      for (const id of UNLOCK_CHAIN) {
        expect(xml.includes(`/en/fun/${id}/`), id).toBe(released.includes(id));
      }
    });

    it('links the arcade from the home teaser, the footer and the Konami overlay only once it is open', () => {
      const home = readFileSync('dist/en/index.html', 'utf-8');
      expect(home.includes('class="arcade-teaser"')).toBe(open);
      const footer = home.match(/<footer[\s\S]*<\/footer>/)?.[0] ?? '';
      expect(footer).not.toBe('');
      expect(footer.includes('href="/en/fun" class="footer-link"')).toBe(open);
      expect(home.includes('id="konami-overlay"')).toBe(open);
    });

    const terminalGames = (dir: string): string[] => {
      const home = readFileSync(`${dir}/en/index.html`, 'utf-8');
      const island = home.match(/data-terminal-data[^>]*>([^<]*)</)?.[1] ?? '';
      expect(island).not.toBe('');
      return (JSON.parse(island.replace(/\\u003c/g, '<')) as { games: string[] }).games;
    };

    it('tells the home terminal which cabinets exist', () => {
      expect(terminalGames('dist')).toEqual(released);
    });

    it('puts the adventure still being made on the floor, marked as such and with no score', () => {
      const ribbon: Record<string, string> = { en: 'Work in progress', es: 'En obras', cat: 'En obres' };
      for (const locale of locales) {
        const floor = readFileSync(`dist/${locale}/fun/index.html`, 'utf-8');
        const cabinet = floor.match(/<a[^>]*data-game="casks"[\s\S]*?<\/a>/)?.[0] ?? '';
        expect(cabinet, locale).toContain(`href="/${locale}/fun/casks`);
        expect(cabinet, locale).toContain(ribbon[locale]);
        expect(cabinet, locale).not.toContain('best-value');
      }
    });

    it('has Super Paddock say on the floor that it is still being made', () => {
      const ribbon: Record<string, string> = { en: 'Work in progress', es: 'En obras', cat: 'En obres' };
      for (const locale of locales) {
        const island = readFileSync(`dist/${locale}/fun/index.html`, 'utf-8').match(/data-floor-data[^>]*>([^<]*)</)?.[1] ?? '';
        const { cabinets } = JSON.parse(Buffer.from(island, 'base64').toString('utf-8')) as { cabinets: { id: string; ribbon: string }[] };
        expect(cabinets.filter(c => c.ribbon).map(c => [c.id, c.ribbon]), locale).toEqual([['grandprix', ribbon[locale]]]);
      }
    });

    it('gives the adventure its page, in its own language alone', () => {
      const page = (locale: string) => readFileSync(`dist/${locale}/fun/casks/index.html`, 'utf-8');
      expect(page('en')).toContain('Moan about');
      expect(page('es')).toContain('Quejarse de');
      expect(page('cat')).toContain('Queixar-se de');
      expect(page('es')).not.toContain('Moan about');
      // It once said under the game that it was not public, on the public page.
      for (const locale of locales) expect(page(locale), locale).not.toMatch(/public site|web pública|web públic/);
    });

    // A shared link once showed the site's general card beside the game's name.
    it('gives the adventure a card of its own in each language', () => {
      for (const locale of locales) {
        const page = readFileSync(`dist/${locale}/fun/casks/index.html`, 'utf-8');
        const card = `fun/casks/card-${locale}.png`;
        for (const meta of ['property="og:image"', 'name="twitter:image"']) {
          expect(page, locale).toContain(`<meta ${meta} content="https://ismaelmartinez.me.uk/${card}">`);
        }
        // A PNG says how wide and how tall it is in its first chunk.
        const png = readFileSync(`dist/${card}`);
        expect([png.readUInt32BE(16), png.readUInt32BE(20)], locale).toEqual([1200, 630]);
        expect(png.length, locale).toBeLessThan(150_000);
      }
    });

    // The gate once held a preview to the public set: release.ts handed its
    // own import.meta.env to showsDrafts, and Astro fills a file's bare
    // import.meta.env only with the private keys that file names, so
    // VERCEL_ENV never arrived. Unit tests cannot see that (vitest's env is
    // complete); only a build under VERCEL_ENV=preview can.
    it.skipIf(!hasPreview)('shows a Vercel preview every cabinet, whatever RELEASED says', () => {
      for (const locale of locales) {
        expect(existsSync(`dist-preview/${locale}/fun/index.html`), `${locale} floor`).toBe(true);
        for (const id of UNLOCK_CHAIN) {
          expect(existsSync(`dist-preview/${locale}/fun/${id}/index.html`), `${locale}/fun/${id}`).toBe(true);
        }
      }
      expect(terminalGames('dist-preview')).toEqual([...UNLOCK_CHAIN]);
      expect(readFileSync('dist-preview/en/index.html', 'utf-8')).toContain('class="arcade-teaser"');
    });
  });

  // The arcade jukebox (#367) is a dev tool: astro.config.mjs injects its route
  // only under `astro dev`. If that guard is ever lost, the page would ship to
  // the public site and be listed in the sitemap; either turns this red.
  describe('the dev-only jukebox stays out of the build', () => {
    it('emits no jukebox page at the root or under any locale', () => {
      expect(existsSync('dist/dev/jukebox/index.html')).toBe(false);
      for (const locale of locales) {
        expect(existsSync(`dist/${locale}/dev/jukebox/index.html`)).toBe(false);
      }
      const paths = readdirSync('dist', { recursive: true, encoding: 'utf-8' });
      expect(paths.filter(path => path.includes('jukebox'))).toEqual([]);
    });

    it('lists no jukebox URL in the sitemap', () => {
      const sitemaps = readdirSync('dist').filter(f => /^sitemap.*\.xml$/.test(f));
      expect(sitemaps.length).toBeGreaterThan(0);
      for (const file of sitemaps) {
        expect(readFileSync(`dist/${file}`, 'utf-8'), file).not.toContain('jukebox');
      }
    });
  });

  it('gives every page that exists in another language a description in that language', () => {
    const about = (file: string): string | undefined => readFileSync(file, 'utf-8').match(/<meta name="description" content="([^"]*)"/)?.[1];
    const pages = readdirSync('dist/en', { recursive: true, encoding: 'utf-8' }).filter(file => file.endsWith('index.html'));
    expect(pages.length).toBeGreaterThan(15);
    for (const file of pages) for (const locale of ['es', 'cat']) {
      if (!existsSync(`dist/${locale}/${file}`)) continue;
      // An old address that only sends people on.
      if (readFileSync(`dist/en/${file}`, 'utf-8').includes('http-equiv="refresh"')) continue;
      expect(about(`dist/${locale}/${file}`), `${locale}/${file}`).toBeTruthy();
      expect(about(`dist/${locale}/${file}`), `${locale}/${file}`).not.toBe(about(`dist/en/${file}`));
    }
  });

  // Super Paddock's page does without the layout, so what the layout gives
  // every other page is checked here for it.
  describe('the Grand Prix page stands on its own', () => {
    const page = (locale: string): string => readFileSync(`dist/${locale}/fun/grandprix/index.html`, 'utf-8');
    const policy = (html: string): string => html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? '';

    it.each(locales)('%s has a head like any other page and a way back to the floor', locale => {
      const html = page(locale);
      expect(html.toLowerCase()).toMatch(/^<!doctype html>/);
      expect(html).toContain(`rel="canonical" href="https://ismaelmartinez.me.uk/${locale}/fun/grandprix/"`);
      for (const tag of ['en', 'es', 'ca', 'x-default']) expect(html, tag).toContain(`hreflang="${tag}"`);
      expect(html).toMatch(/<meta name="description" content="[^"]{20,}"/);
      expect(html).not.toContain('noindex');
      expect(html).toContain(`data-arcade="/${locale}/fun"`);
    });

    it('is held to the same policy as the rest of the site', () => {
      const site = policy(readFileSync('dist/en/index.html', 'utf-8'));
      expect(site).not.toBe('');
      // Tank Duel's relays are the one thing it has no use for.
      expect(policy(page('en'))).toBe(site.replace(/ wss:\/\/[\w.]+/g, ''));
    });

    it('credits the music and the map on every copy it ships', () => {
      for (const locale of locales) expect(page(locale)).toContain('OpenStreetMap');
      const scripts = readdirSync('dist/_astro').filter(f => f.endsWith('.js'));
      expect(scripts.some(f => readFileSync(`dist/_astro/${f}`, 'utf-8').includes('Kevin MacLeod'))).toBe(true);
      const notices = readdirSync('dist/_astro').find(f => /^NOTICES\..*txt$/.test(f));
      expect(notices).toBeDefined();
      const text = readFileSync(`dist/_astro/${notices}`, 'utf-8');
      for (const owed of ['three.js authors', 'Tomislav Bacinger', 'sounds/101338', 'Permission is hereby granted', 'SIL OPEN FONT LICENSE', 'openstreetmap.org/copyright', 'creativecommons.org/licenses/by/4.0']) expect(text, owed).toContain(owed);
    });
  });
});
