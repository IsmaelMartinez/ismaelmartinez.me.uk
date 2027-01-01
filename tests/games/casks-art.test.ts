import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fetchPast } from '../../src/games/casks/later';
import { actFor, ACTS, armsOf, createActing, heldFor, reactFor, type Act } from '../../src/games/casks/acting';
import { AFTER } from '../../src/games/casks/after';
import { HIM } from '../../src/games/casks/snail';
import { ALOFT } from '../../src/games/casks/aloft';
import { ANGELS } from '../../src/games/casks/angels';
import { BRIDGE } from '../../src/games/casks/trolls';
import { ANIMALS } from '../../src/games/casks/animals';
import { BUTCHER_ROWS, butcherHas, butcherMouth, butcherView } from '../../src/games/casks/butcher-art';
import { LIDDED } from '../../src/games/casks/choir';
import { closing } from '../../src/games/casks/butcher-close';
import { CROWD_ROWS, HEADS_IN } from '../../src/games/casks/butcher-crowd';
import { WORK_ROWS } from '../../src/games/casks/butcher-paco';
import { ROOM_ROWS } from '../../src/games/casks/butcher-room';
import { CARMES } from '../../src/games/casks/carme';
import { COAT, COAT_PAINT, CREW } from '../../src/games/casks/crew';
import { DANCERS } from '../../src/games/casks/dance';
import { ABOARD } from '../../src/games/casks/deck';
import { ELDERS } from '../../src/games/casks/elders';
import { HELPED } from '../../src/games/casks/helpings';
import { HOSTS } from '../../src/games/casks/hosts';
import { KISS } from '../../src/games/casks/kiss';
import { KEEPER } from '../../src/games/casks/gerald';
import { FITTER } from '../../src/games/casks/plumber';
import { WIDOWER } from '../../src/games/casks/widower';
import { FERNANDO } from '../../src/games/casks/fernando';
import { FACES, HATS } from '../../src/games/casks/faces';
import { FIESTA } from '../../src/games/casks/fiesta';
import { ICONS, paintIcon } from '../../src/games/casks/icons';
import { canWrite, letters, wideOf } from '../../src/games/casks/letters';
import { nightTalk } from '../../src/games/casks/lastbeach';
import { LINES } from '../../src/games/casks/lines';
import { bedsFor, playCue, playLine, underfoot, type Shot } from '../../src/games/casks/sound';
import { hushAt, moodOf, sung, TUNES, type Hush } from '../../src/games/casks/soundtrack';
import { moonOf, nightLook, nightWords } from '../../src/games/casks/lastbeach-art';
import { roundAt } from '../../src/games/casks/lastbeach-waltz';
import { MUM } from '../../src/games/casks/mum';
import { HEADS, PLACE_NAMES, PLACES } from '../../src/games/casks/places';
import { TEA } from '../../src/games/casks/tea';
import { boothMouth, faced, STOPS, timeIn, unpacking } from '../../src/games/casks/unpacking';
import { shotOf } from '../../src/games/casks/view';
import { WAITER } from '../../src/games/casks/waiter';
import { unpack } from '../../src/games/casks/weekend';
import { hatOf } from '../../src/games/casks/wreck-out';
import { PACO_PAINT, PACO_ROWS, POSTURES } from '../../src/games/casks/paco';
import { FOLK } from '../../src/games/casks/people';
import { signsIn, WRITTEN } from '../../src/games/casks/signs';
import { plate } from '../../src/games/casks/harbour';
import { menu } from '../../src/games/casks/inside';
import { SHOUTS } from '../../src/games/casks/spyglass';
import type { Drawing } from '../../src/games/casks/puppet';
import { createStory, type Cue, type Weather } from '../../src/games/casks/story';

// What is past the bridge comes by itself in the game, and has to be here for this.
await fetchPast();

const at = 'src/games/casks/';
const WEATHERS: Weather[] = ['sun', 'rain', 'wind', 'fog'];

describe('the pixels', () => {
  it('has every head in straight rows of known colours, with two eyes and a mouth to open', () => {
    for (const [name, rows] of Object.entries(FACES)) {
      const wide = rows[0].length;
      for (const row of rows) {
        expect(row.length, `${name}: ${row}`).toBe(wide);
        expect(row, name).toMatch(/^[.SsdHhDBcbwkmpntrg1234]+$/);
      }
      expect(rows.some(r => /m{3}|r{3}/.test(r)), name).toBe(true);
      expect(rows.filter(r => r.includes('k')).length, name).toBeGreaterThan(0);
    }
    // Whoever wears a hat over their own head has a head as wide as it.
    for (const rows of Object.values(HATS)) for (const row of rows) expect(row.length).toBe(FACES.man[0].length);
  });

  it('has everybody drawn by hand in straight rows, with a colour for every letter', () => {
    const all: Record<string, readonly Drawing[]> = { ABOARD, paco: [...PACO_ROWS.map(rows => [rows, PACO_PAINT] as const), ...ALOFT], ANGELS, ANIMALS, BRIDGE, CARMES, CREW, DANCERS, ELDERS: [...ELDERS, ...WIDOWER], FERNANDO, FIESTA, FOLK, HOSTS, KEEPER: [...KEEPER, ...FITTER], KISS, LIDDED, MUM, TEA, WAITER: [...WAITER, [COAT, COAT_PAINT]], WORK_ROWS };
    for (const [name, some] of Object.entries(all)) {
      expect(some.length, name).toBeGreaterThan(3);
      for (const [rows, paint] of some) {
        for (const row of rows) {
          expect(row.length, `${name}: ${row}`).toBe(rows[0].length);
          for (const c of row) expect(c === '.' || c in paint, `${name}: ${c} in ${row}`).toBe(true);
        }
      }
    }
  });

  it('has what is made of it afterwards in straight rows too', () => {
    for (const [rows, paint] of HELPED) for (const row of rows) {
      expect(row.length, row).toBe(rows[0].length);
      for (const c of row) expect(c === '.' || c in paint, `${c} in ${row}`).toBe(true);
    }
    for (const [rows, paint] of [...AFTER, ...HIM] as (readonly [readonly string[], Readonly<Record<string, string>>])[]) {
      for (const row of rows) {
        expect(row.length, row).toBe(rows[0].length);
        for (const c of row) expect(c === '.' || c in paint, `${c} in ${row}`).toBe(true);
      }
    }
  });

  it('has three hundred and ten people in the butcher\'s, all of them in straight rows', () => {
    // Seven of them have a name. The two at the door are the other vote.
    expect(HEADS_IN + 7).toBe(310);
    const rowsIn = (text: string) => text.trim().split('\n').map(r => r.trim());
    const all = [...CROWD_ROWS, ...[...ROOM_ROWS, ...BUTCHER_ROWS].map(([rows, paint]) => [rowsIn(rows), paint] as const)];
    for (const [rows, paint] of all) for (const row of rows) {
      expect(row.length, row).toBe(rows[0].length);
      for (const c of row) expect(c === '.' || c in paint, `${c} in ${row}`).toBe(true);
    }
  });

  it('keeps whoever speaks at the last of the steak inside the picture, and draws him once', () => {
    const s = createStory();
    s.place = 'butcher';
    Object.assign(s.flags, { sawButcher: true, packed: true, aired: true, vegFed: true });
    s.asked = ['steak.slice'];
    const camera = butcherView(s, 780);
    for (const [who, line] of [['nuria', 'crumb.half'], ['paco', 'crumb.who'], ['nuria', 'crumb.you'], ['captain', 'tue.ten'], ['paco', 'tue.tide'], ['carme', 'tue.open'], ['crowd', 'crumb.no'], ['hamish', 'cut.hamish'], ['quim', 'crumb.quim']] as const) {
      const at = butcherMouth(who, s, line, camera)!;
      expect(at.x - camera, line).toBeGreaterThan(40);
      expect(at.x - camera, line).toBeLessThan(600);
    }
    const frame = (key: 'crumb.half' | 'crumb.sits' | 'crumb.one') => ({ story: s, line: { key, age: 1 }, cued: null, still: false }) as unknown as Parameters<typeof butcherHas>[0];
    expect(closing(frame('crumb.half'))).toBe('bread');
    expect(butcherHas(frame('crumb.half'))).toBe(true);
    expect(butcherHas(frame('crumb.sits'))).toBe(true);
    expect(butcherHas(frame('crumb.one'))).toBe(false);
  });

  it('tells the weekend in the booth from close to, with a face for every line and the words in the picture', () => {
    const s = createStory();
    s.place = 'harbour';
    s.weather = 'rain';
    const told = unpack().flatMap(b => ('line' in b ? [{ who: b.who, key: b.line }] : []));
    expect(told.map(b => unpacking(s, b.key)).filter(shot => shot !== 'both')).toEqual([null, 'open', 'ticket', 'stirs', 'stamp', 'kettle', 'way']);
    for (const { who, key } of told) {
      const shot = unpacking(s, key);
      if (!shot) continue;
      if (shot === 'both') expect(faced(key), key).toBe(true);
      // An upright phone is shown all of it.
      expect(shotOf({ story: s, line: key, cue: null, vision: false, flying: false, led: false }), key).toBe('all');
      const at = boothMouth(who, key, s, 780);
      if (who === 'title') expect(at).toBeNull();
      else {
        expect(at!.x - 780, key).toBeGreaterThan(80);
        expect(at!.x - 780, key).toBeLessThan(560);
      }
    }
    // Nothing of it anywhere else, or for anything else that is said there.
    expect(unpacking({ place: 'wreck' }, 'case.quiet')).toBeNull();
    expect(unpacking(s, 'tell.captain.case')).toBeNull();
  });

  it('lets nothing move once he has said how long he came for', () => {
    const at = (age: number) => timeIn('way', 40 + age, age, false);
    expect(at(1)).toBe(41);
    for (const age of [0, 1, 20, 600]) expect(at(STOPS + age)).toBeCloseTo(at(STOPS), 6);
    expect(timeIn('both', 60, 20, false)).toBe(60);
    expect(timeIn('way', 60, 20, true)).toBe(timeIn('kettle', 10, 0, true));
  });

  it('has his hat on over the parting until there is something to take out of it', () => {
    const s = createStory();
    const hat = (key: 'tell.fisher.hinge' | 'tell.fisher.four' | 'hinge.four' | null, age = 0, still = false) => hatOf({ story: s, line: key && { key, age }, still } as unknown as Parameters<typeof hatOf>[0]);
    expect(hat(null)).toBeNull();
    s.asked.push('captain.case');
    expect(hat(null)).toEqual({ mood: 'capped' });
    expect([0, 1, 2].map(age => hat('tell.fisher.hinge', age)!.mood)).toEqual(['glances', 'capped', 'glances']);
    expect(hat('tell.fisher.hinge', 4)!.up).toBeGreaterThan(0);
    expect(hat('tell.fisher.hinge', 0, true)!.up).toBeGreaterThan(0);
    expect(hat('tell.fisher.four', 2)).toEqual({ mood: 'combed', up: null });
    s.flags.weekend = true;
    expect(hat(null)).toBeNull();
  });

  it('has a picture for everything he can carry, with its own colours and inside its button', () => {
    for (const icon of ICONS) {
      const colours = new Set<string>();
      let fill = '';
      const canvas = {
        canvas: { width: 20, height: 20 },
        set fillStyle(c: string) { fill = c; },
        getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
        setTransform: () => {}, save: () => {}, restore: () => {}, clearRect: () => {},
        fillRect: (x: number, y: number, w: number, h: number) => {
          colours.add(fill);
          expect(fill, icon).toMatch(/^(#|rgb)/);
          expect(Math.min(x, y, 20 - x - w, 20 - y - h), `${icon} at ${x},${y}`).toBeGreaterThanOrEqual(0);
        }
      };
      paintIcon(canvas as unknown as CanvasRenderingContext2D, icon);
      expect(colours.size, icon).toBeGreaterThan(2);
    }
  });

  it('has everybody who says goodbye on the quay, in the glass', () => {
    const goodbyes = Object.keys(LINES.en).filter(k => k.startsWith('bye.'));
    expect(goodbyes.length).toBeGreaterThan(8);
    for (const key of goodbyes) expect(SHOUTS).toContain(key);
  });

  it('can write what is written on things, in every language', () => {
    for (const lines of Object.values(LINES)) for (const key of ['ui.notYet', 'ui.banner'] as const) expect(canWrite(lines[key]), lines[key]).toBe(true);
    for (const file of readdirSync(at).filter(f => f.endsWith('.ts'))) {
      for (const [, , text] of readFileSync(at + file, 'utf8').matchAll(/\bwords\(ctx, (['"])(.+?)\1/g)) expect(canWrite(text), `${file}: ${text}`).toBe(true);
    }
  });

  it('writes the little ring of N.º as a ring and not as an equals sign', () => {
    const rows = new Map<number, Set<number>>();
    const ink = (x: number, y: number, w: number, h: number): void => {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) rows.set(j, (rows.get(j) ?? new Set()).add(i));
    };
    letters({ getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), setTransform() {}, save() {}, restore() {}, fillRect: ink } as unknown as CanvasRenderingContext2D, 'º', 20, 20, '#000000');
    const [top, middle, bottom] = [...rows.keys()].sort((a, b) => a - b).map(y => [...rows.get(y)!].sort((a, b) => a - b));
    expect(bottom).toEqual(top);
    expect(middle).toEqual([top[0] - 1, top[0] + 1]);
  });

  it('has a board as wide as every sign, in every language', () => {
    expect(new Set(WRITTEN.map(sign => sign.lang)).size).toBe(3);
    expect(canWrite('A: 1')).toBe(true);
    for (const { what, lang, text, room } of WRITTEN) {
      expect(canWrite(text), `${what} ${lang}: ${text}`).toBe(true);
      expect(wideOf(text), `${what} ${lang}: ${text}`).toBeLessThanOrEqual(room);
    }
  });

  it('keeps a word and its accents clear of the edge of what it is painted on', () => {
    /** How far the ink of one colour stays inside the last thing painted in another, in pixels. */
    const spare = (paint: (ctx: CanvasRenderingContext2D) => void, board: string, ink: string): number => {
      const boxes: [string, number, number, number, number][] = [];
      const m = { a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0 };
      const pen = new Proxy({ fillStyle: '', canvas: { width: 1000, height: 400 } } as Record<string, unknown>, { get: (o, k) => k in o ? o[k as string]
        : k === 'getTransform' ? () => m
        : k === 'fillRect' ? (x: number, y: number, w: number, h: number) => boxes.push([o.fillStyle as string, x, y, w, h]) : () => {} });
      paint(pen as unknown as CanvasRenderingContext2D);
      const round = (color: string) => { const own = boxes.filter(b => b[0] === color); return [Math.min(...own.map(b => b[1])), Math.min(...own.map(b => b[2])), Math.max(...own.map(b => b[1] + b[3])), Math.max(...own.map(b => b[2] + b[4]))]; };
      const [on, word] = [round(board), round(ink)];
      return Math.min(word[0] - on[0], word[1] - on[1], on[2] - word[2], on[3] - word[3]);
    };
    for (const lang of ['en', 'es', 'ca']) {
      signsIn(lang);
      expect(spare(ctx => plate(ctx, '#a03030'), '#f7edd4', '#7a2436'), `ferry ${lang}`).toBeGreaterThanOrEqual(1);
      expect(spare(menu, '#2b3a3c', '#f7e2a0'), `menu ${lang}`).toBeGreaterThanOrEqual(0);
    }
    signsIn('en');
  });

  it('paints on the lid what he says he paints, and leaves of it what the line says is left', () => {
    const on = (what: string) => WRITTEN.find(w => w.lang === 'en' && w.what === what)!.text;
    expect(LINES.en['ask.lid.sorry']).toContain(on('lidSorry1') + on('lidSorry2'));
    expect(LINES.en['nt.lid.sorry']).toContain(`“${on('lidSorry1')}”`);
    expect(LINES.en['ask.lid.drink']).toContain(`${on('lidDrink1')}${on('lidDrink2')} ${on('lidDrink3')}`);
    expect(LINES.en['nt.lid.drink']).toContain(`“${on('lidDrink1')} ${on('lidDrink3')}”`);
  });

  it('leaves on a Spanish lid what the Spanish line reads there', () => {
    const on = (what: string) => WRITTEN.find(w => w.lang === 'es' && w.what === what)!.text;
    expect(LINES.es['ask.lid.sorry']).toContain(on('lidSorry1') + on('lidSorry2'));
    expect(LINES.es['nt.lid.sorry']).toContain(`«${on('lidSorry1')}»`);
    expect(LINES.es['ask.lid.drink']).toContain(on('lidDrink1') + on('lidDrink2') + on('lidDrink3'));
    expect(LINES.es['nt.lid.drink']).toContain(`«${on('lidDrink1')} ${on('lidDrink3')}»`);
  });

  it('puts the footprints down a step at a time, and brings the two of them home', () => {
    let to = 0;
    for (let k = 0; k <= 1; k += 0.005) {
      const at = roundAt(k);
      expect(at.to).toBeGreaterThanOrEqual(to);
      // None in front of their feet, and none still to come far behind them.
      if (at.to > 0 && at.to < Infinity) expect(Math.abs(at.to - at.x)).toBeLessThan(1);
      to = at.to;
    }
    expect(to).toBe(Infinity);
    const [home, end] = [roundAt(0), roundAt(1)];
    expect(Math.hypot(end.x - home.x, end.y - home.y)).toBeLessThan(1);
  });

  it('has a moon that comes nearer, goes pink and ends up behind a cloud', () => {
    const [near, pink] = [moonOf('nt.sky.nearer', 3, false), moonOf('nt.sky.blush', 4, false)];
    expect(near.face.r).toBeGreaterThan(moonOf(null, 0, false).face.r);
    expect(near.face.r).toBe(moonOf('nt.sky.stay', 0, false).face.r);
    expect([pink.face.pink, pink.cloud, pink.fog]).toEqual([3, 1, 0]);
    expect(moonOf('nt.sky.fog', 5, false).fog).toBe(1);
    expect(moonOf(null, 0, true).fog).toBe(1);
  });

  it('keeps whatever happens last night in the picture, and his words off the donkey', () => {
    const s = createStory();
    s.place = 'night';
    const x = PLACES.night.sea!.stand[0];
    // The bottle comes back to where he is and not to somewhere else on the beach.
    expect(Math.abs(nightLook(s, 'nt.sea.back1', 1, x)! - x)).toBeLessThan(60);
    for (const [line, at] of [['nt.cow.thinks', HEADS.night.cow![0]], ['nt.crab.thistle', HEADS.night.crab![0]], ['nt.bed.asleep', 634]] as const) expect(Math.abs(nightLook(s, line, 1, 645)! - at), line).toBeLessThan(180);
    const [dx, dy] = HEADS.night.donkey!;
    for (const stand of [PLACES.night.donkey!.stand[0], PLACES.night.hollow!.stand[0]]) {
      const words = nightWords(s, { x: stand }, null)!;
      expect(words.y <= dy || (words.to ?? Infinity) < dx, String(stand)).toBe(true);
    }
  });

  it('is painted with hard edges only', () => {
    for (const file of readdirSync(at).filter(f => f.endsWith('.ts') && f !== 'pixels.ts')) {
      expect(readFileSync(at + file, 'utf8'), file).not.toMatch(/\.(arc|ellipse|roundRect|quadraticCurveTo|bezierCurveTo|fillText|stroke|createLinearGradient|createRadialGradient)\(/);
    }
  });
});

describe('the sound', () => {
  const files = readdirSync(`${at}assets/sound`).map(f => f.replace('.mp3', ''));
  const credits = readFileSync(`${at}CREDITS.md`, 'utf8');

  it('plays only what there is, and has nothing it does not play', () => {
    const heard = new Set<string>(['foghorn', 'gull', 'drip']);
    // Every one there is, or it does not compile; and those that may be silent say so.
    const cues: Record<Cue, 'heard' | 'silent'> = {
      weather: 'heard', take: 'heard', steak: 'heard', cauliflower: 'heard', drop: 'heard', door: 'heard', hum: 'heard', moo: 'heard', ring: 'heard', plates: 'heard', bill: 'heard', gasp: 'heard', bray: 'heard', cheer: 'heard',
      short: 'heard', throw: 'heard', pancetta: 'heard', meanwhile: 'heard', back: 'heard', night: 'heard', now: 'heard', moon: 'heard', interval: 'heard', dunk: 'heard', bleat: 'heard', hook: 'heard', wake: 'heard', choir: 'heard',
      eat: 'heard', wash: 'heard', bell: 'heard', sail: 'heard', climb: 'heard', caught: 'heard', putDown: 'silent', swig: 'heard', pack: 'heard', hush: 'silent', cross: 'silent', shows: 'silent', sit: 'silent', rise: 'silent', follow: 'silent', place: 'silent', end: 'silent', leaves: 'silent', catch: 'heard', hat: 'silent', stand: 'silent', dance: 'silent', seats: 'silent'
    };
    for (const weather of WEATHERS) {
      for (const cue of Object.keys(cues) as Cue[]) {
        const now: Shot[] = [];
        playCue(name => void now.push(name), cue, weather);
        expect(now.length > 0 ? 'heard' : 'silent', cue).toBe(cues[cue]);
        for (const name of now) heard.add(name);
      }
      for (const stage of PLACE_NAMES) {
        heard.add(underfoot(stage)[0]);
        for (const bed of Object.keys(bedsFor(stage, weather))) heard.add(bed);
      }
    }
    for (const line of Object.keys(LINES.en) as (keyof typeof LINES.en)[]) playLine(name => void heard.add(name), line);
    expect([...heard].sort()).toEqual([...files].sort());
  });

  it('leaves no place silent but the house, which has its music, and the distillery, which has something dripping', () => {
    for (const weather of WEATHERS) expect(bedsFor('house', weather)).toEqual({});
    for (const weather of WEATHERS) for (const stage of ['beach', 'harbour', 'pub', 'square', 'hill', 'deck'] as const) expect(Object.keys(bedsFor(stage, weather)).length).toBeGreaterThan(0);
  });

  it('credits every track and every recording it was cut from', () => {
    for (const { title } of Object.values(TUNES).flat()) expect(credits).toContain(`“${title}”`);
    const script = readFileSync('scripts/casks/audio.sh', 'utf8');
    for (const [, number] of script.matchAll(/^also (?:shot|bed|choir) \w+ (\d+)_/gm)) expect(credits, number).toContain(number);
    for (const url of Object.values(TUNES).flat().map(t => t.url)) expect(readdirSync(`${at}assets/music`).some(f => url.includes(f)), url).toBe(true);
    expect(readFileSync('src/pages/[lang]/fun/casks.astro', 'utf8')).toContain('creditFor(TUNES)');
  });

  it('changes the music with the place, for a duel, a dance and the house', () => {
    const s = createStory();
    expect(moodOf(s)).toBe('beach');
    s.place = 'pub';
    expect(moodOf(s)).toBe('pub');
    s.talk = 'quim';
    expect(moodOf(s)).toBe('duel');
    // A memory in the middle of a waltz keeps the waltz.
    s.dance = 'dolors';
    expect(moodOf(s)).toBe('waltz');
    s.night = 'champion';
    expect(moodOf(s)).toBe('waltz');
    s.away = true;
    expect(moodOf(s)).toBe('house');
  });

  it('has a waltz for whoever is asked to dance on the beach, till the end of it', () => {
    const s = createStory();
    s.place = 'night';
    expect(moodOf(s)).toBe('night');
    s.talk = 'lead';
    expect(moodOf(s)).toBe('waltz');
    // It is still on while the prints go down, and off once they are there.
    const beats = nightTalk(s, 'led').map(b => ('line' in b ? b.line : 'change'));
    expect(beats.slice(beats.indexOf('nt.lead.led'), beats.indexOf('nt.lead.wink'))).not.toContain('change');
  });

  it('gives the troll and the dishes a fight of their own', () => {
    const s = createStory();
    s.place = 'hill';
    expect(moodOf(s)).toBe('hill');
    s.talk = 'troll';
    expect(moodOf(s)).toBe('flyting');
    s.place = 'house';
    s.talk = 'washing';
    expect(moodOf(s)).toBe('washing');
    s.talk = 'sure2';
    expect([moodOf(s), sung(s)]).toEqual(['house', true]);
    expect(TUNES.flyting).not.toEqual(TUNES.duel);
    expect(TUNES.washing).not.toEqual(TUNES.duel);
  });

  it('stops everything for his mother, for the sponge and for the end of the day, and starts it again', () => {
    /** A run of lines with a change between each two of them, as they are told. */
    const through = (...keys: (keyof typeof LINES.en)[]): Hush[] => {
      let was: Hush = null;
      return keys.map(key => {
        was = hushAt(key, was);
        expect(hushAt(null, was)).toBe(was);
        return was;
      });
    };
    expect(through('cv.wait', 'mumcall.quiet', 'mumcall.what', 'mumcall.foryou', 'mumcall.goes', 'mumcall.back')).toEqual([null, 'all', 'all', 'all', 'all', null]);
    expect(through('an.pay', 'sink.clock', 'sink.stands', 'sink.sponge', 'sink.one')).toEqual([null, 'all', 'all', 'all', null]);
    expect(through('sail.dontknow', 'sail.pause', 'sail.this')).toEqual([null, 'sea', null]);
    for (const weather of WEATHERS) {
      expect(bedsFor('hill', weather, 'all')).toEqual({});
      expect(Object.keys(bedsFor('deck', weather, 'sea'))).toEqual(['waves']);
    }
    // And then the telephone, from as far away as it is.
    const heard: Shot[] = [];
    playLine(name => void heard.push(name), 'mumcall.quiet');
    playCue(name => void heard.push(name), 'ring', 'sun', 'all');
    playCue(name => void heard.push(name), 'gasp', 'sun', 'all');
    expect(heard).toEqual(['faraway', 'faraway']);
  });
});

describe('the acting', () => {
  const keys = Object.keys(LINES.en) as (keyof typeof LINES.en)[];
  /** The families that are his, or nearly, but for whoever answers a moan. */
  const his = keys.filter(k => /^(open|look2?|take|use|no|talk|moan|turned|item|ask|an|make|promise|kept|notyet)\./.test(k) && !/Back$/.test(k) && !/^item\.\w+$/.test(k));

  it('has a drawing for every pose a line asks for, and a line for every pose', () => {
    // The one that goes with a very small glass and no words.
    const used = new Set<Act>(['gulps']);
    for (const key of keys) {
      for (const act of [actFor(key), reactFor(key, 'hamish'), reactFor(key, 'fernando')]) {
        used.add(act);
        expect(POSTURES[act], key).toBeDefined();
      }
    }
    expect([...used].sort()).toEqual([...ACTS].sort());
  });

  it('never has him say more than six things running in the same pose', () => {
    expect(his.length).toBeGreaterThan(400);
    let run = 0;
    for (const [i, key] of his.entries()) {
      const same = i > 0 && key.split('.')[0] === his[i - 1].split('.')[0] && actFor(key) === actFor(his[i - 1]);
      run = same ? run + 1 : 1;
      expect(run, `${key}: ${actFor(key)}`).toBeLessThanOrEqual(6);
    }
    // Nor most of what he has to say.
    for (const act of ACTS) expect(his.filter(k => actFor(k) === act).length, act).toBeLessThan(his.length / 6);
  });

  it('puts in his hand whatever he is showing somebody', () => {
    expect(heldFor('show.quim.pound')).toBe('pound');
    expect(heldFor('item.list.look')).toBe('list');
    expect(heldFor('look.fog')).toBeNull();
    // What he holds needs a hand to be in.
    for (const key of his) if (key.startsWith('item.') && heldFor(key) && actFor(key) === 'inspect') expect(POSTURES.inspect.holds).toBeDefined();
  });

  it('turns him to whoever he is talking to, and brings him to a pose by degrees', () => {
    const s = createStory();
    s.place = 'pub';
    s.talk = 'champion';
    const him = { x: 664, face: -1, walking: false } as const;
    const step = createActing();
    const at = (speaking: 'paco' | 'quim' | 'dolors', key: (typeof keys)[number], clock: number, still = false) => step({ story: s, paco: him, speaking, line: { key }, clock, still });
    expect(at('paco', 'dol.ask', 1)).toMatchObject({ face: 1, act: actFor('dol.ask'), was: 'rest', into: 1 });
    expect(at('paco', 'dol.ask', 1.06).into).toBe(2);
    expect(at('paco', 'dol.ask', 1.2).into).toBe(3);
    expect(at('quim', 'dol.prompt', 2).face).toBe(-1);
    expect(at('dolors', 'dol.hit1', 3).face).toBe(1);
    expect(at('paco', 'an.wee', 4, true).into).toBe(3);
  });

  it('gives a gesture to whoever speaks and to nobody else', () => {
    const line = { key: 'hamish.hello' } as const;
    expect(armsOf('hamish', { speaking: 'hamish', line })).toBe('fold');
    expect(armsOf('nuria', { speaking: 'hamish', line })).toBeNull();
    expect(armsOf('hamish', { speaking: 'paco', line: { key: 'moan.hamish' } })).toBe('fold');
  });
});
