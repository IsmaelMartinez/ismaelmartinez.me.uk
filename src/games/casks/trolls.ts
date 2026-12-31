/** Whoever is at the bridge: a troll who used to do other people's tax returns, and a goat who has stayed for the conversation. */
import { createBoard, type Lay, type Palette } from './board';
import { rgb, type Look, type Moment, type Picture } from './figure';
import { GOAT } from './goat-art';
import type { Drawing } from './puppet';
import { RAMON } from './ramon';

export { FOLDED, ramonAs, type Hurt, type Mood, type Ramon } from './ramon';

/* ---- the goat ---- */

export type Goat = 'chews' | 'laughs' | 'bleats' | 'prays' | 'limp' | 'stares' | 'sits';

/*
 * W w v V  its coat, lit to dark      B b c  a brown patch     R r q  a horn     H h K  a hoof
 * n  its nose      k Y  an eye that lies on its side      m M T t E  its mouth      p P  inside an ear
 * S s y  a zip, with a Y to pull it by
 */
const PALETTE: Palette = {
  tones: ['WwvV', 'Bbc', 'Rrq', 'HhKk', 'Ss', 'Yy', 'pP', 'Tt', 'nN'],
  paint: Object.fromEntries(Object.entries({
    W: '#fffaec', w: '#e6d8cf', v: '#b3a0b2', V: '#7d6b8a', B: '#d1884a', b: '#9c5c3c', c: '#6a3c3e', R: '#d9c193', r: '#a1836c', q: '#63505a', H: '#7a6270', h: '#54404e', K: '#352634', k: '#241a30',
    n: '#e59a94', N: '#a86a78', Y: '#ffd35c', y: '#c9952f', m: '#6a4450', M: '#5c1c34', T: '#e2817f', t: '#a84c5c', E: '#fff4d8', p: '#eba59c', P: '#b8707c', S: '#6a90c4', s: '#41639c'
  }).map(([k, v]) => [k, rgb(v)]))
};
type Part = keyof typeof GOAT;

export function goat(m: Moment, what: Goat): Picture {
  const b = createBoard(m.face, PALETTE, [92, 78]);
  const lay = (part: Part, how?: Lay) => b.lay(GOAT[part], how);
  const mouth: Part = m.mouth === 2 ? 'jawWide' : m.mouth ? 'jawOpen' : what === 'chews' && !m.talking && m.lift ? 'jawSide' : 'jawShut';
  if (what === 'limp') {
    // On its back, on purpose, with its legs straight up.
    for (const x of [33, 45]) lay('up', { dx: x, dy: 2, dark: 1 });
    lay('lies');
    for (const x of [28, 50]) lay('up', { dx: x, dy: 3, cast: 2 });
    const how = { dx: -2, dy: 24 };
    lay('horn', how);
    lay('head', how);
    for (const part of ['closed', 'jawOpen'] as const) lay(part, { ...how, joined: true, cast: 0 });
    lay('tongue', { dx: -3, dy: 75 });
    lay('ear', { ...how, dy: how.dy - 1 });
    return b.finish();
  }
  if (what === 'sits') {
    // It has been here since before anybody opened his mouth, and has made itself comfortable.
    const [dx, dy] = [0, 11 - m.breath];
    lay('tail', { dy: dy - Math.abs(m.lift) });
    lay('tuckFore', { dx: -2, dy: -3, dark: 1 });
    lay('trunk', { dy });
    lay('tuckHind', { dy: -1 });
    lay('horn', { dx: dx + 4, dy: dy + 1, dark: 1 });
    lay('neck', { dy });
    lay('tuckFore', { dx: -5, dy: 0 });
    for (const part of ['horn', 'head'] as const) lay(part, { dx, dy });
    for (const part of [m.blink ? 'closed' : 'lids', m.lift ? 'jawSide' : 'jawShut'] as const) lay(part, { dx, dy, joined: true, cast: 0 });
    lay('beard', { dx, dy: dy + 3 });
    lay('ear', { dx, dy: dy + (m.blink ? -1 : 0) });
    lay('zip', { dx: 12, dy: 49 + dy, swing: j => Math.round((m.lift * j) / 9) });
    return b.finish();
  }
  const glad = what === 'laughs';
  const hop = glad ? -1 - m.lift : 0;
  const y = hop - m.breath;
  lay('fore', { dx: 6, dy: hop, dark: 1 });
  if (glad) lay('kickBack', { dy: hop, dark: 1 });
  else lay('hind', { dx: -7, dark: 1 });
  lay('tail', { dy: y - Math.abs(m.lift) });
  lay('hind', { dy: hop });
  lay('trunk', { dy: y });
  if (!glad) lay('fore');
  const [hx, hy] = [glad ? 4 : what === 'stares' ? 1 : 0, y + (glad ? -2 : what === 'prays' ? 3 : what === 'bleats' && m.mouth ? -1 : 0)];
  const how = { dx: hx, dy: hy };
  lay('horn', { dx: hx + 4, dy: hy + 1, dark: 1 });
  lay('neck', { dx: Math.round(hx / 2), dy: y });
  if (glad) lay('kick', { dx: -2, dy: hop });
  lay('horn', how);
  lay('head', how);
  const on = (part: Part) => lay(part, { ...how, joined: true, cast: 0 });
  on(glad ? 'glad' : what === 'prays' || m.blink ? 'closed' : what === 'stares' ? 'stare' : 'lids');
  on(glad ? 'jawWide' : mouth);
  const drop = GOAT[glad ? 'jawWide' : mouth][2].length;
  lay('beard', { dx: hx, dy: drop + hy, swing: j => (j > 3 && m.lift ? m.lift : 0) });
  lay('ear', { dx: hx, dy: hy + (m.blink ? -1 : 0) });
  // The zip. It hangs out of the corner of its mouth, and it is nobody's business whose it was.
  if (!glad) lay('zip', { dx: 12 + hx, dy: 35 + 14 + hy, swing: j => Math.round((m.lift * j) / 9) });
  return b.finish();
}

const WHATS: readonly Goat[] = ['chews', 'laughs', 'bleats', 'prays', 'limp', 'stares', 'sits'];
export const GOATS = Object.fromEntries(WHATS.map(what => [what, { own: (m: Moment) => goat(m, what), tall: 0.8, wide: 1.3 }])) as Record<Goat, Look>;

/** For the test. */
export const BRIDGE: readonly Drawing[] = [...RAMON, ...Object.values(GOAT).map(([, , rows]): Drawing => [rows, PALETTE.paint])];
