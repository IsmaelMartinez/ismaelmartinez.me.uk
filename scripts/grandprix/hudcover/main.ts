/** The instruments of Super Paddock over a plain wall, in the busiest moments there are. The rules are the game's own; nothing is drawn. See `../hudcover.js`. */
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow-condensed/latin-900-italic.css';
import '../../../src/games/grandprix/ui.css';
import { fill, h, svg } from '../../../src/games/grandprix/dom';
import { createHud } from '../../../src/games/grandprix/hud';
import { arrange, NONE } from '../../../src/games/grandprix/layout';
import { hanging } from '../../../src/games/grandprix/gl/mirror';
import { jobs, stopTime } from '../../../src/games/grandprix/damage';
import { boxAt, laneOffset } from '../../../src/games/grandprix/pits';
import { createSession, HOME, putOnTrack, type Session } from '../../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../../src/games/grandprix/season';
import { STRINGS } from '../../../src/games/grandprix/strings';
import { TEAMS } from '../../../src/games/grandprix/teams';
import { createThumbs } from '../../../src/games/grandprix/thumbs';
import { buildTrack } from '../../../src/games/grandprix/track';

const track = buildTrack('monza');

/** Puts one moment on the page, and says whether the mirror hangs in it. */
function show(what: string, lang: keyof typeof STRINGS, touch: boolean, edges = NONE): void {
  const T = STRINGS[lang];
  const root = document.getElementById('hud')!;
  const mode = what === 'quali' ? 'quali' : what === 'trial' || what === 'lost' ? 'trial' : 'race';
  const drill = what === 'drill';
  const s = createSession(track, { mode, laps: 10, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: mode === 'race' ? 'damage' : 'none' });
  if (drill) Object.assign(s, { drill: true, visit: { from: 388 } });
  const me = s.cars[s.player];
  const foe = s.cars.findIndex((_, k) => k !== s.player);
  const hud = createHud(T);
  const medals = [['gold', T.medalGold, 82.1], ['silver', T.medalSilver, 84.2], ['bronze', T.medalBronze, 87.6]] as const;
  hud.bind(s, mode === 'race' && !drill ? s.cars[foe].entry.driver.id : null, {
    title: drill ? T.drillShort : mode === 'quali' ? T.quali : T.trial, best: drill ? 22.04 : null, tip: true, box: true, leave: true,
    // Against the clock one's own best makes a fourth row.
    aims: mode === 'trial' || drill ? [...medals.map(([kind, label, time]) => ({ kind, label, time: drill ? time / 4 : time, on: kind === 'silver', won: kind === 'bronze' })), ...(drill ? [] : [{ label: T.best, time: 85.93, kind: 'mine', on: false }])] : [{ label: 'Castagne', time: 83.61, kind: 'foe', on: true }]
  });
  hud.keys(touch ? '' : T.space, touch ? '' : 'T', touch ? T.btnGas : '\u2191');
  const [bare, called, soft, wanted] = [mode !== 'race' || drill, what === 'side' || what === 'way', what === 'soft', what === 'wall' || what === 'hurt'];
  const word = soft ? T.btnSoft : called ? T.btnPit : what === 'next' ? T.boxNext : T.btnPit;
  hud.call({ ask: wanted, on: called || soft || what === 'next', soft, text: word });
  root.className = `gp${touch ? ' gp-touching' : ''}`;
  const thumbs = createThumbs(T, { steer: 0, gas: false, brake: false, boost: false, active: touch, auto: false }, () => {});
  thumbs.el.hidden = !touch;
  thumbs.pit.hidden = bare;
  thumbs.pit.textContent = word;
  thumbs.pit.className = `gp-pitb${called || soft || what === 'next' ? ' called' : ''}${soft ? ' soft' : ''}${wanted ? ' ask' : ''}`;
  root.replaceChildren(hud.el, thumbs.el,
    h('button', { type: 'button', class: 'gp-hold', 'data-box': 'pause' }, svg('svg', { viewBox: '0 0 24 24' }, svg('path', { d: 'M8 5v14M16 5v14' }))));
  const layout = arrange(root, touch, innerWidth, innerHeight, edges);
  root.dataset.middle = JSON.stringify(layout.middle);

  if (what !== 'grid') {
    // In the middle of the field, with the rival a little way up the road and somebody on either side.
    s.phase = 'live';
    s.time = 400;
    s.cars.forEach((c, k) => {
      const at = 2000 + (k === s.player ? 0 : k === foe ? 90 : (k - 8) * 25 + 5);
      putOnTrack(track, c, at, 0);
      Object.assign(c, { lap: 8, dist: 8 * track.length + at, vx: 74 });
    });
    s.cars.map((c, k) => ({ k, d: c.dist })).sort((a, b) => b.d - a.d).forEach((q, n) => (s.cars[q.k].position = n + 1));
    Object.assign(me, { lapStart: 317, boost: 0.6, gear: 6, rpm: 12800, tow: 1 });
  } else {
    s.lights = 3;
    me.rpm = 9000;
  }
  const box = boxAt(TEAMS[me.entry.team].rank);
  if (what === 'way') {
    putOnTrack(track, me, (track.length + box - 30) % track.length, laneOffset(track, box - 30, box));
    Object.assign(me, { boxing: true, vx: 22, pit: { phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false } });
    me.health.parts.frontWing = 0.3;
    me.health.tyres = 0.2;
  }
  if (what === 'box' || what === 'go' || what === 'held') {
    me.health.parts.frontWing = 0;
    const list = jobs(me.health);
    const total = stopTime(list);
    putOnTrack(track, me, (track.length + box) % track.length, laneOffset(track, box, box));
    Object.assign(me, { boxing: true, vx: 0, pit: { phase: 'stop', left: what === 'box' ? total - 2.5 : what === 'held' ? 0 : HOME - 0.2, total, jobs: list, off: 0.4, late: 0, held: what === 'held', wait: { by: foe } } });
    root.classList.add('gp-served');
    root.classList.toggle('gp-crew', what === 'box');
  }
  if (what === 'duel') s.duel = { car: foe, by: 0.4, first: true, road: 1 } as unknown as Session['duel'];
  if (what === 'exit') s.duel = { car: foe, by: 0.4, first: true } as unknown as Session['duel'];
  // The lamps are long out by the time of any of these.
  if (what !== 'grid') {
    s.cars.forEach(c => (c.vx = 60));
    hud.update(s, 5);
    s.cars.forEach(c => (c.vx = c.pit?.phase === 'stop' ? 0 : c.pit ? 22 : 74));
  }
  if (what === 'last') {
    s.cars.forEach(c => (c.lap = 9));
    hud.tell('news', `${T.lastLap} \u00b7 ${fill(T.finalBehind, { name: 'Castagne', gap: '1.4' })}`, { tone: 'good' });
  }
  if (what === 'side') hud.tell('side', T.pitRight, { tone: 'good', way: 1 });
  if (what === 'soft') hud.tell('answer', fill(T.softShort, { a: fill(T.lapsN, { n: 5 }), b: '7' }), { tone: 'bad' });
  if (what === 'lost') s.cleanLap = false;
  if (what === 'taken') hud.hold('drive', fill(T.taken, { key: touch ? T.btnGas : '\u2191' }), { tone: 'bad' });
  if (what === 'wrong') hud.hold('back', T.wrongWay, { tone: 'bad' });
  if (what === 'worn') hud.tell('hint', T.wornTip);
  if (what === 'leave') hud.hold('leave', fill(T.awayTip, { key: touch ? T.btnBoost : T.space }));
  if (what === 'hurt') {
    me.health.parts.fl = 0;
    me.health.parts.frontWing = 0.3;
    me.health.tyres = 0.3;
    hud.tell('broke', fill(T.brokePit, { what: T.wheel }), { tone: 'bad' });
    hud.flash('fl', false);
  }
  if (what === 'wall') {
    me.health.tyres = 0.15;
    hud.tell('wall', fill(T.foeCover, { name: 'Castagne' }), {});
    hud.flash(foe, false);
    hud.flash('place', true);
  }
  const mirror = !me.pit;
  root.classList.toggle('gp-rear', mirror);
  root.dataset.mirror = mirror ? JSON.stringify(hanging(innerWidth, innerHeight)) : '';
  if (what === 'visit') hud.tell('news', `${T.visit} 27.43 s \u00b7 ${T.best}`, { tone: 'good' });
  if (what === 'quali') hud.placed(12);
  if (what !== 'grid') hud.sector(27.31, 0.214);
  if (what === 'told') hud.note('3.42 s', 'good', 3);
  if (what === 'clean') hud.lap(83.214, 'gold');
  hud.update(s, 5.25);
}
/** What somebody driving would see last over the start, and which strings a language has. */
Object.assign(window, { show, STRINGS, ready: document.fonts.ready.then(() => true) });
