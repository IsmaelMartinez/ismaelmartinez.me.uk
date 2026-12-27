/** The game on a page of its own, outside the site. See `vite.config.mjs`. */
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow-condensed/latin-900-italic.css';
import { initGrandPrix } from '../../../src/games/grandprix/game';
import { STRINGS } from '../../../src/games/grandprix/strings';

const asked = navigator.language.slice(0, 2);
const lang = asked === 'ca' ? 'cat' : asked === 'es' ? 'es' : 'en';
document.documentElement.lang = lang === 'cat' ? 'ca' : lang;
initGrandPrix(document.getElementById('grandprix')!, STRINGS[lang]);
