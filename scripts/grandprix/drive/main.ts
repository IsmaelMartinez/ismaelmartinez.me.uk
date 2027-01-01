/** The whole game on a page of its own, with the tests' driver at the wheel: the page that `scripts/grandprix/drive.js` opens. */
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow-condensed/latin-900-italic.css';
import { initGrandPrix } from '../../../src/games/grandprix/game';
import type { Session } from '../../../src/games/grandprix/race';
import { STRINGS } from '../../../src/games/grandprix/strings';
import { lineDriver } from '../../../tests/games/grandprix-policies';

const drive = lineDriver(0.97);
let now: Session | null = null;
const words = STRINGS[(new URLSearchParams(location.search).get('lang') ?? 'en') as 'en'];
initGrandPrix(document.getElementById('grandprix')!, words, s => drive((now = s)));

/** Milliseconds between one frame and the next, since they were last asked for. */
const beats: number[] = [];
/** The long ones, and how far the race had got. */
const long: string[] = [];
let was = 0;
const tick = (at: number): void => {
  if (was) beats.push(at - was);
  if (was && at - was > 40) long.push(`${Math.round(at - was)} ms at ${now?.phase} ${now?.time.toFixed(2)}`);
  was = at;
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);

Object.assign(window, {
  words,
  page: {
    beats: () => ({ beats: beats.splice(0), long: long.splice(0) }),
    race: () => now && { phase: now.phase, time: now.time, lap: now.cars[now.player].lap, place: now.cars[now.player].position, kmh: Math.round(now.cars[now.player].vx * 3.6), pit: now.cars[now.player].pit?.phase ?? null }
  }
});
