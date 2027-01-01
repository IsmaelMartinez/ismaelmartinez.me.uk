/**
 * The rules of the adventure, with no page in them: what is there, what each
 * verb does to it, and what is said. `act`, `choose` and `begin` answer with a
 * list of beats. A beat either says a line or changes something, in the order
 * the player is to see it, so the game plays them one at a time and a test can
 * run through them at once (`run`).
 *
 * The weather is the island's own. Moan about it and it changes, out of spite,
 * always in the same circle, so no weather a puzzle needs is ever out of reach.
 */
import {
  BLUNT, EXCUSES, FLAGS, ITEMS, SPITE, TALKERS, VERSES, again, ask, asked, change, cue, flag, gain, has, inTurn, late, lose, oneTomato, paco, say, talk, times,
  type Beat, type Excuse, type Item, type Story, type Verb
} from './beats';
import { butcher, openUp } from './butcher';
import { form } from './echoes';
import { board, gangway, ready } from './ferry';
import type { LineKey } from './lines/en';
import { HEADS, PLACES, PLACE_NAMES, SETTLED, SPOTS, type Cast, type Place, type Spot } from './places';
import { AGAIN, AGAIN_NOW, MOANS, MOANS_BACK, SHOWN, THRICE, VOICE } from './replies';
import { bided, chat, choices, dishes, faceOf, knowsHat, meetCaptain, throwMe, topics, TO_LOSE, TO_WIN } from './talk';
import { BRIDGE_LOSE, BRIDGE_WIN, TAUGHT, lesson, notebook, noted, went } from './bridge';
import { SINK_LOSE, SINK_WIN, UPHILL, held, tuck, uphill, uphillFrom } from './uphill';
import { aside, stirred } from './asides';
import { hauled, mine, offered, pairOff, quip, running, snailHere } from './quips';
import { fedUp, uncomplaining } from './morning';
import { inHand, night, nightPockets, pair, pocketsIn, putOut } from './lastbeach';
import { sipping, waters } from './glass';
import { aboard, callsRain, delivers, outside, tipped, unpack } from './weekend';
import { climb, goTo, leave, order, orders, out, pub, shop, spite } from './ways';

export * from './beats';
export { choices, choose, type Choice } from './talk';

export function createStory(): Story {
  return { place: 'beach', weather: 'fog', items: ['button', 'receipt'], flags: {}, talk: null, asked: [], turn: 0, count: {}, excuses: ['wallet', 'last'], answers: [], verses: [], duel: { excuse: null, right: 0, wrong: 0 }, away: false, night: null, dance: null, pockets: null };
}

/** Applies every beat at once, for a test or for a player who has closed the tab. */
export function run(s: Story, beats: Beat[]): Story {
  for (const beat of beats) if ('change' in beat) beat.change(s);
  return s;
}

/** What can be pointed at just now. */
export function visible(s: Story): Spot[] {
  const clear = s.weather !== 'fog';
  const there: Record<Place, Partial<Record<Spot, boolean>>> = {
    beach: {
      trumpet: !has(s, 'trumpet') && !s.flags.band,
      gull: clear, thistle: clear && !has(s, 'thistle'), path: clear || !!s.flags.sawHarbour, hill: clear, light: clear, wreck: clear || !!s.flags.sawWreck, rules: clear, crab: clear,
      // What has become something else does not come back.
      towel: clear && !has(s, 'towel') && !s.flags.scarf,
      tin: clear && (has(s, 'towel') || !!s.flags.scarf) && !has(s, 'tin') && !has(s, 'boot'),
      cow: clear && !s.flags.cowGone,
      // It goes where the wind goes, and comes home when it drops.
      chair: !(s.flags.dug && s.weather === 'wind'),
      tenant: clear && !!s.flags.cowGone,
      empty: !has(s, 'empty') && !has(s, 'table'),
      full: !has(s, 'full'),
      // Put up once there is nothing left there but the dent.
      slept: !!s.flags.sawPub && (has(s, 'empty') || has(s, 'table')) && has(s, 'full')
    },
    harbour: {
      // Out of the rain, with company.
      fisher: !(s.flags.courted && s.weather === 'rain'),
      gull: clear, ferry: clear, light: clear, sign: clear, booth: clear, captain: clear,
      // It was there all along, under his nets.
      van: !!s.flags.served,
      snail: snailHere(s)
    },
    // The bill is on the floor until somebody has paid it, and the lamp is somebody's, who may come for it.
    pub: { bill: !!s.flags.bill && !s.flags.paid && !has(s, 'table'), bulb: !s.flags.halo && !has(s, 'halo') },
    shop: {},
    // He has been told about all of it, so it can be found in any weather.
    hill: { sea: clear, snail: snailHere(s) },
    still: {},
    house: { trapdoor: true, dinner: !SETTLED(s) },
    // Nobody is there until the light is on them, and afterwards only whose shop it is.
    butcher: { ...Object.fromEntries((['hamish', 'dolors', 'fisher', 'quim', 'granny', 'lawyer', 'nuria'] as const).map(who => [who, !!s.flags.aired && (!s.flags.against || (late(s) && who !== 'nuria'))])), carme: !!s.flags.aired, captain: !!s.flags.aired && !s.flags.against, steak: !s.flags.against },
    night: putOut(s),
    wreck: { case: !tipped(s) },
    deck: {},
    square: { snail: snailHere(s), church: clear, hat: clear && !s.flags.hat, banner: clear, gull: clear, cushion: clear && !!s.flags.gullGone }
  };
  return SPOTS.filter(spot => PLACES[s.place][spot] && there[s.place][spot] !== false);
}

/** Whether it is only a shape in the fog, which can be walked into and not through. */
export const murky = (s: Story, spot: Spot): boolean => spot === 'hill' && s.place === 'square' && s.weather === 'fog';
const CLANG: readonly LineKey[] = ['murk.gate', 'murk.gate2', 'murk.gate3'];

/** The opening scene. */
export function begin(): Beat[] {
  return [
    ...say('gull', 'open.gull'),
    ...paco('open.head', 'open.whisky', 'open.hate', 'open.two', 'open.pockets', 'open.receipt', 'open.shoe', 'open.fog')
  ];
}

/** The strike has demands, and this is the answer to them. */
function feed(s: Story, item: 'sandwich' | 'fishy' | 'rubbed' | 'bread'): Beat[] {
  if (s.flags.fed) return say('nuria', 'feed.full');
  if (item === 'bread') return say('nuria', 'feed.dry');
  if (item === 'rubbed') return say('nuria', 'feed.nooil');
  if (item === 'fishy') return [...say('nuria', 'feed.fish'), ...paco('feed.while'), ...say('nuria', 'feed.tell', 'feed.him'), ask('told.veg')];
  return [
    lose('sandwich'),
    ...say('nuria', 'feed.good', 'feed.over'),
    flag('fed'),
    cue('cheer'),
    ...say('tower', 'feed.up'),
    ...paco('feed.short'),
    ...say('tower', 'feed.three')
  ];
}

/** The gull keeps house in the hat, and everybody has a price. His is fish. */
function lure(s: Story): Beat[] {
  if (s.place !== 'square') return paco('lure.later');
  return [lose('fishy'), ...paco('lure.here'), flag('gullGone'), ...say('gull', 'gull.mine'), ...paco('lure.gone')];
}

/** The tin of sardines, which the fisherman wants and cannot be seen to want. */
function trade(s: Story): Beat[] {
  if (s.weather !== 'fog') {
    return [...say('fisher', 'trade.look'), ...say('fisher', s.weather === 'rain' ? 'trade.booth' : 'trade.seen')];
  }
  return [
    ...say('fisher', 'trade.fog'),
    cue('catch'),
    ...say('fisher', 'trade.caught'),
    ...say('captain', 'trade.what'),
    ...say('fisher', 'trade.seven'),
    ...say('captain', 'trade.kettle'),
    ...paco('trade.lid'),
    ...say('fisher', 'trade.lies'),
    lose('tin'),
    gain('boot'),
    ...say('fisher', 'trade.boot'),
    gain('oil'),
    ...say('fisher', 'trade.oil'),
    ...paco('trade.thanks')
  ];
}

/** Fernando is a name on a receipt until somebody has told him whose. */
const knows = (s: Story): boolean => !!s.flags.quest || has(s, 'list');

const NOT_YET: LineKey[] = ['notyet.1', 'notyet.2', 'notyet.3', 'notyet.4'];

/** The two casks behave the same on the sand and in his trousers. */
const SHUT: readonly LineKey[] = ['notyet.shut', 'notyet.lean', 'notyet.bung', 'notyet.ferry'];

function useCask(s: Story, cask: 'empty' | 'full'): Beat[] {
  if (cask === 'full') {
    // One that is a joke, and then two that are only a man and a cask, so that it is still worth something at the end.
    const says: LineKey[] = UPHILL.includes(s.place) ? ['notyet.5', ...NOT_YET] : NOT_YET;
    const n = times(s, 'lid');
    return [...paco(n % 3 ? SHUT[(n - 1 - Math.floor(n / 3)) % SHUT.length] : says[(n / 3) % says.length]), again('lid')];
  }
  if (s.flags.tasted) return paco('taste.again');
  return [cue('drop'), ...paco('taste.drop', 'taste.verdict'), flag('tasted')];
}

/**
 * She is not coming out, and whoever asks again, or has something of hers with
 * him, can see that there is a cup too many in there for one. That is who is
 * missing, before anything else can happen in that booth.
 */
function refuses(s: Story): Beat[] {
  const n = times(s, 'refused');
  const cup = !!s.flags.quest && (has(s, 'case') || n % 2 > 0);
  return [...say('captain', cup ? 'booth.cup' : ready(s) ? 'sail.rain' : 'booth.rain'), again('refused')];
}

/** There is always one of them who is answering the last thing he was asked. Each of his is said once. */
function behind(s: Story): Beat[] {
  switch (times(s, 'band')) {
    case 1: return [...paco('piper.long'), ...say('piper', 'piper.yet'), ...paco('piper.cheerful'), ...say('piper', 'piper.twelve', 'piper.with')];
    case 2: return [...paco('piper.always'), ...say('piper', 'piper.born', 'piper.aye')];
    case 3: return [...paco('piper.called'), ...say('piper', 'piper.music', 'piper.name')];
    default: return [...say('piper', 'piper.request'), ...paco('piper.three'), ...say('piper', 'piper.potato')];
  }
}

function talkTo(s: Story, spot: Spot): Beat[] | null {
  switch (spot) {
    case 'captain':
      if (s.weather === 'rain') return talkTo(s, 'booth');
      if (ready(s)) return board(s);
      if (s.flags.sent && has(s, 'full') && !asked(s, 'cap.two')) return [...say('captain', 'cap.two'), ask('cap.two'), ...chat(s, 'captain', 'cap.again', 'idle.captain')];
      if (!s.flags.quest) return meetCaptain();
      return s.flags.courted ? chat(s, 'captain', 'cap.happy', ...(s.flags.weekend ? (['idle.captain4'] as const) : []), 'idle.captain2', 'idle.captain3') : chat(s, 'captain', has(s, 'boot') ? 'cap.hums' : 'cap.again', 'idle.captain');
    case 'fisher':
      if (s.flags.courted) return chat(s, 'fisher', 'fish.happy', ...(s.flags.weekend ? (['idle.fisher5'] as const) : []), 'idle.fisher2', 'idle.fisher4');
      return chat(s, 'fisher', has(s, 'boot') ? 'fish.after' : s.asked.some(a => a.startsWith('fisher')) ? 'fish.again' : 'fish.hello', ...(has(s, 'boot') ? (['idle.fisher1', 'idle.fisher3'] as const) : (['idle.fisher'] as const)));
    case 'booth':
      if (s.weather !== 'rain') return paco('talk.booth');
      if (!s.flags.courted) return refuses(s);
      if (delivers(s)) return unpack();
      if (s.flags.weekend && !asked(s, 'coat')) return [...say('captain', 'booth.coat'), ask('coat')];
      if (!has(s, 'ticket')) return [...say('captain', 'ticket.here'), gain('ticket'), ...paco('ticket.reads'), ...say('captain', 'ticket.cask')];
      if (ready(s)) return say('captain', 'sail.rain');
      // He is in there too, and has something rude put by.
      if (topics(s, 'fisher').includes('insult')) return chat(s, 'fisher', 'fish.happy', 'idle.fisher2');
      return s.turn % 2 ? say('fisher', 'booth.sugar') : say('captain', 'booth.hatch');
    case 'phone':
      return s.flags.metMum
        ? [cue('ring'), ...(s.flags.sawHouse && !asked(s, 'mum.morag') ? [...say('mum', 'mum.morag'), ask('mum.morag'), talk('mum')] : chat(s, 'mum', 'mum.again', 'idle.mum', 'idle.mum2'))]
        : [cue('ring'), ...paco('mum.charges'), ...say('mum', 'mum.hello'), ...paco('mum.fine'), ...say('mum', 'mum.eaten'), flag('metMum'), talk('mum')];
    case 'quim':
      if (s.flags.bill) {
        const waited = bided(s, 'regular');
        return waited.length ? waited : chat(s, 'regular', 'quim.after', ...(s.flags.against ? (['idle.quim2'] as const) : []), 'idle.quim');
      }
      if (s.answers.length === EXCUSES.length) return say('quim', 'quim.ready');
      return [
        ...(s.flags.metQuim ? say('quim', 'quim.again') : [...say('quim', 'quim.hello'), ...paco('quim.sport'), ...say('quim', 'quim.rules', 'quim.go')]),
        flag('metQuim'),
        change(x => {
          x.talk = 'quim';
          x.duel = { excuse: null, right: 0, wrong: 0 };
        })
      ];
    case 'dolors': {
      const waited = s.flags.bill ? bided(s, 'champion') : [];
      if (waited.length) return waited;
      if (s.flags.bill) return chat(s, 'champion', 'dol.after1', ...(s.flags.danced ? (['idle.champion'] as const) : (['dol.after2', 'dol.after3'] as const)));
      const first = EXCUSES[s.turn % EXCUSES.length];
      return [
        ...(s.flags.metDolors ? say('dolors', 'dol.again') : [...paco('dol.ask'), ...say('dolors', 'dol.volumes', 'dol.beat')]),
        ...(s.answers.length < 4 ? say('dolors', 'dol.green') : []),
        flag('metDolors'),
        ...say('dolors', `dex.${first}`),
        change(x => {
          x.talk = 'dolors';
          x.duel = { excuse: first, right: 0, wrong: 0 };
        })
      ];
    }
    case 'granny':
      if (s.flags.gerald) return chat(s, 'granny', 'gran.again', 'gran.boat');
      if (s.flags.dominoes) return [...say('granny', asked(s, 'gran.won') ? 'gran.gerald' : 'gran.won'), ...(asked(s, 'gran.won') ? [] : [...say('granny', 'gran.gerald'), ask('gran.won')]), talk('granny')];
      // He has only heard she is ill from whoever has used it for an excuse.
      // What is missing is said every time, and the rest of it once.
      return [
        ...(times(s, 'gran') ? say('granny', 'gran.still') : say('granny', 'gran.hello', 'gran.missing')), again('gran'),
        ...(s.excuses.includes('granny') ? (asked(s, 'gran.ill') ? [] : [...paco('gran.ill'), ...say('granny', 'gran.who'), ask('gran.ill')]) : times(s, 'gran') ? [] : [...paco('gran.well'), ...say('granny', 'gran.owe')])
      ];
    case 'lawyer':
      if (!times(s, 'lawyer')) return [...say('lawyer', 'law.hello'), ...paco('law.under'), ...say('lawyer', 'law.close'), again('lawyer')];
      return [...say('lawyer', (['law.fee2', 'law.fee3', 'law.fee4', 'law.fee5'] as const)[(times(s, 'lawyer') - 1) % 4]), again('lawyer')];
    case 'donkey':
      if (s.flags.waltz) return paco('dance.again');
      // Whoever has his shoes on, or has been told what he owes, need not be reminded of it first.
      if (asked(s, 'captain.night') || times(s, 'donkey') || s.flags.bill || s.flags.shod) return [...paco('donkey.shall'), talk('donkey')];
      return [...paco('talk.donkey'), again('donkey'), cue('bray'), ...say('donkey', 'donkey.says'), ...paco('talk.donkey2')];
    case 'nuria':
      return [...(s.flags.fed ? chat(s, 'nuria', 'nuria.up', 'idle.nuria2') : chat(s, 'nuria', s.flags.metNuria ? 'nuria.again' : 'nuria.hello', 'idle.nuria')), flag('metNuria')];
    case 'hamish':
      return [...chat(s, 'hamish', late(s) ? 'week.place' : s.flags.hat ? (['hamish.thrown', 'hamish.thrown2', 'hamish.thrown3', 'hamish.thrown4'] as const)[times(s, 'byes.hamish') % 4] : s.flags.metHamish ? 'hamish.again' : 'hamish.hello', 'idle.hamish'), flag('metHamish')];
    case 'tower':
      return say('tower', s.flags.fed ? 'tower.up' : 'tower.wait');
    case 'band':
      if (s.flags.band) return [...behind(s), again('band')];
      return [...say('piper', 'piper.hello'), ...paco('piper.know'), ...say('piper', 'piper.only')];
    case 'crab':
      return paco(has(s, 'list') ? 'talk.crab2' : 'talk.crab');
    case 'bollard':
      return paco('talk.bollard', 'talk.bollard2');
    case 'statue':
    case 'cat':
    case 'portrait':
    case 'castle':
      return paco(`talk.${spot}`);
    case 'cow':
      return [...paco('talk.cow'), cue('moo'), ...say('cow', 'cow.moo'), ...paco('talk.cow2')];
    case 'gull': {
      const where = s.place === 'square' ? (s.flags.gullGone ? 'Gone' : 'Hat') : s.place === 'harbour' ? 'Quay' : '';
      if (where === 'Quay' && !has(s, 'boot')) return [...paco('talk.gullQuay'), ...say('gull', 'gull.says'), ...paco('talk.gullQuay1')];
      return [...paco(`talk.gull${where}`), ...say('gull', 'gull.says'), ...paco(`talk.gull${where || '2'}${where && '2'}` as LineKey)];
    }
    case 'empty':
    case 'full':
      return paco('talk.cask');
    case 'gerald':
      return chat(s, 'gerald', s.flags.shod ? 'ger.back' : 'ger.again', 'ger.done');
    case 'sofa':
    case 'tenant':
      return paco(`talk.${spot}`);
    case 'door':
      return pub(s);
    default:
      return null;
  }
}

/** Where the news gets to. */
const GOSSIP: readonly Place[] = ['beach', 'harbour', 'pub', 'square', 'shop'];
/** What they have heard he has been up to comes before the rest of it, and does for a greeting. */
function talking(s: Story, spot: Spot): Beat[] {
  const beats = talkTo(s, spot) ?? quip(s, 'talk', spot) ?? shrug(s, 'talk', spot);
  if (!GOSSIP.includes(s.place) || (spot === 'captain' && (s.weather === 'rain' || has(s, 'table')))) return beats;
  const stir = stirred(s, spot === 'band' ? 'piper' : spot);
  if (!stir.length) return beats;
  if (!run(structuredClone(s), beats).talk) return stir;
  const [first] = beats;
  // Whatever is more than a greeting has to be said, and the news can wait.
  if (beats.filter(b => 'line' in b).length > 1) return beats;
  return [...stir, ...('line' in first && first.who !== 'paco' ? beats.slice(1) : beats)];
}

/** Whoever he was last night speaks up, so that nobody goes the whole way without meeting him. */
function knees(s: Story): Beat[] {
  if (asked(s, 'hint')) return say('fernando', 'nobody.knees');
  return [...say('fernando', 'nobody.knees'), ...paco('nobody.who'), ...say('fernando', 'nobody.me'), ask('hint')];
}

function takeIt(s: Story, spot: Spot): Beat[] | null {
  switch (spot) {
    case 'empty':
    case 'full':
      return has(s, spot === 'empty' ? 'full' : 'empty') ? [gain(spot), ...paco('take.second')] : [gain(spot), ...paco('take.first'), ...knees(s)];
    case 'towel':
      return s.flags.cowGone ? [gain('towel'), ...paco('take.towel', ...(has(s, 'tin') || has(s, 'boot') ? [] : [s.weather === 'sun' ? ('take.under' as const) : ('take.under2' as const)]))] : paco('take.towelCow');
    case 'tin':
      return [gain('tin'), ...paco('take.tin')];
    case 'tomatoes':
      return has(s, 'tomato') ? paco('take.tomatoes') : [...(times(s, 'sliced') && !times(s, 'sorry') ? [...say('title', 'take.tomatoShy'), again('sorry')] : []), gain('tomato'), ...(times(s, 'tomato') ? [] : [again('spare')]), ...inTurn(s, 'tomato', 'take.tomato', 'take.tomato2', 'take.tomato3', 'take.tomato4')];
    case 'boots':
      return has(s, 'boot') ? paco('take.bootsMore') : say('fisher', 'take.boots');
    case 'loaf':
      if (!s.flags.bill) return say('dolors', 'take.loafNo');
      return has(s, 'bread') ? paco('take.loafMore') : [gain('bread'), ...(times(s, 'bread') ? say('dolors', 'take.loaf2') : paco('take.loaf')), again('bread')];
    case 'crab':
      return paco(has(s, 'list') ? 'take.crab' : 'take.bottle');
    case 'bottles':
      return say('dolors', 'take.bottles');
    case 'eggs':
    case 'cat':
    case 'pots':
    case 'poster':
    case 'chair':
    case 'gerald':
    case 'drawers':
    case 'till':
    case 'sofa':
    case 'tenant':
      return paco(`take.${spot}`);
    case 'trumpet':
      // His head has to be asked twice, or told whose it is.
      return times(s, 'trumpet') || s.flags.sawSquare ? [gain('trumpet'), ...paco('take.trumpet2')] : [...paco('take.trumpet'), again('trumpet')];
    case 'shelf':
      return s.flags.shod ? paco('take.shelfMore') : say('gerald', 'take.shelf');
    case 'hat':
      return paco(s.flags.shod ? 'take.hatShod' : has(s, 'boot') ? 'take.hat' : 'take.hatBare');
    case 'ham':
      return [...say('dolors', 'take.ham'), ...paco('take.ham2')];
    case 'fountain':
      if (s.flags.pound) return paco('take.poundNone');
      // Whoever has seen the bill knows what it is for, and twice is enough.
      if (times(s, 'pound') < (s.flags.bill ? 1 : 2)) return inTurn(s, 'pound', 'take.pound1', 'take.pound2');
      return [gain('pound'), flag('pound'), ...paco('take.pound3')];
    case 'cow':
      return paco(has(s, 'empty') && has(s, 'full') ? 'take.cow' : 'take.cowNo');
    case 'gull':
      return paco('take.gull');
    case 'thistle':
      return has(s, 'towel') ? [gain('thistle'), ...inTurn(s, 'thistle', 'take.thistleSafe', 'take.thistleMore')] : inTurn(s, 'ow', 'take.thistle', 'take.thistle2');
    default:
      return null;
  }
}

function moanAbout(s: Story, spot: Spot): Beat[] | null {
  if (spot === 'sky') return orders(s) ? order(s) : spite(s);
  if (spot === 'cow' || spot === 'donkey') return [...paco(`moan.${spot}`), cue(spot === 'cow' ? 'moo' : 'bray'), ...say(spot, spot === 'cow' ? 'cow.moo' : 'donkey.says')];
  if (spot === 'shop' && s.flags.gerald) return paco('moan.shopOpen');
  // What there was to be said against them has been seen to.
  if (s.flags.against && (spot === 'menu' || spot === 'ham' || spot === 'stall')) return paco(`moan.${spot}Tuesday`);
  if (MOANS_BACK.includes(spot)) return [...paco(`moan.${spot}` as LineKey), ...say(VOICE[spot]!, `moan.${spot}Back` as LineKey)];
  return MOANS.includes(spot) ? paco(`moan.${spot}` as LineKey) : null;
}

/** What somebody has to say to something that is no use to them. */
function shown(s: Story, spot: Spot, item: Item): Beat[] | null {
  // What he would fill it into is the one shoe he has, until he has a boot.
  if (spot === 'sea' && item === 'empty' && !has(s, 'boot')) return paco('show.sea.empty2');
  const [any, ...known] = SHOWN[spot] ?? [0];
  const key = known.includes(item) ? item : any ? `any${1 + (s.turn % any)}` : null;
  return key === null ? null : say(VOICE[spot] ?? 'paco', `show.${spot}.${key}` as LineKey);
}

/** What a crab has had a proper look at. */
const CLAWED: readonly Item[] = ['boot', 'tin', 'button', 'towel', 'tomato', 'trumpet'];

/** An item held out to a thing, whether used on it or given to it. */
function together(s: Story, item: Item, spot: Spot): Beat[] | null {
  if (spot === 'crab' && item === 'thistle') {
    return has(s, 'list')
      ? paco('talk.crab2')
      : [...paco('crab.swap'), lose('thistle'), ...say('crab', 'crab.snip'), gain('list'), ...paco('crab.bottle', 'crab.letter', 'crab.list', 'crab.hand'), ...say('fernando', 'nobody.drunk')];
  }
  if (spot === 'crab') return paco(has(s, 'list') ? 'talk.crab2' : item === 'empty' || item === 'full' ? 'crab.cask' : CLAWED.includes(item) ? (`crab.${item}` as LineKey) : 'crab.no');
  if (spot === 'thistle' && item === 'towel') return takeIt(s, spot);
  if (spot === 'snail') return paco('give.snail');
  // Whatever is still on the bar or the stall is as good as what he has of it.
  if (spot === 'loaf' && item === 'tomato') return has(s, 'bread') ? rub(s) : takeIt(s, spot);
  if (spot === 'tomatoes' && item === 'bread') return has(s, 'tomato') ? rub(s) : takeIt(s, spot);
  if (spot === 'shop' && s.flags.gerald) return shop(s);
  if (spot === 'shop' && (item === 'button' || item === 'receipt')) return item === 'button' ? inTurn(s, 'rang', 'give.shopButton', 'give.shopButton2') : paco('give.shopReceipt');
  if (spot === 'granny' && item === 'button') {
    return [
      ...paco('gran.button'), ...say('granny', 'gran.holes'), lose('button'), flag('dominoes'), ...say('granny', 'gran.double'),
      ...say('lawyer', 'gran.legal'), ...say('granny', 'gran.oil'), gain('goodoil'), ...paco('gran.thanks')
    ];
  }
  if (spot === 'band' && item === 'trumpet') {
    return [
      ...say('piper', 'band.mine'), lose('trumpet'), flag('band'), ...say('piper', 'band.brolly', 'band.other'), ...paco('band.another'), ...say('piper', 'band.half'), cue('cheer')
    ];
  }
  if (spot === 'stall' && (item === 'key' || s.flags.sawButcher)) return openUp(s);
  if (spot === 'stall' && (item === 'tenner' || item === 'boot' || item === 'towel')) return paco(`give.stall.${item}`);
  if (item === 'towel' && (spot === 'empty' || spot === 'full')) return toweled(s);
  // His nets and his boots are as good as the man himself, and there is only the one thing he wants.
  if (item === 'tin' && spot === 'boots') return trade(s);
  // She has one half of it, and it is not the half that he can do without.
  if (spot === 'granny' && (item === 'bread' || item === 'rubbed') && !s.flags.dominoes) return say('granny', 'gran.dry');
  if ((spot === 'ferry' || spot === 'captain') && s.flags.hat && (item === 'ticket' || item === 'pound')) return item === 'ticket' ? gangway(s, true) : say('captain', 'show.captain.pound');
  if (spot === 'ferry' && item === 'ticket') return sail(s);
  if ((spot === 'captain' || spot === 'ferry' || spot === 'booth') && (item === 'table' || item === 'tenner')) return s.weather === 'rain' ? say('captain', 'sail.rain') : ready(s) ? board(s) : say('captain', item === 'tenner' ? 'sail.casks' : 'sail.fare');
  if (spot === 'booth' && item === 'pound' && s.weather !== 'rain') return say('captain', 'show.captain.pound');
  if ((spot === 'captain' || spot === 'booth') && item === 'case') {
    if (delivers(s)) return unpack();
    if (s.weather === 'rain') return refuses(s);
    return s.flags.courted && spot === 'captain' ? callsRain() : say('captain', 'show.captain.case');
  }
  if (spot === 'nuria' && item === 'pancetta') return [...say('nuria', 'show.nuria.pancetta'), ...paco('show.nuria.pancetta2')];
  if (item === 'pancetta' && spot === 'ham') return paco('show.ham.pancetta');
  if (spot === 'cat' && item === 'pancetta') return paco('show.cat.pancetta', 'show.cat.pancetta2');
  if (item === 'halo' && spot === 'granny') return say('granny', 'show.granny.halo');
  if (spot === 'nuria' && (item === 'sandwich' || item === 'fishy' || item === 'rubbed' || item === 'bread')) return feed(s, item);
  if (spot === 'nuria' && s.flags.fed) return say('nuria', 'show.nuria.top');
  if (spot === 'nuria' && item === 'tomato') return say('nuria', 'feed.tomato');
  if ((spot === 'gull' || spot === 'hat') && item === 'fishy') return s.place === 'square' && s.flags.gullGone ? paco('lure.full') : lure(s);
  // On that hat he has an opinion about anything with bread in it.
  if (s.place === 'square' && (spot === 'gull' || spot === 'hat') && (item === 'sandwich' || item === 'rubbed' || item === 'bread')) return paco(s.flags.gullGone ? 'lure.full' : 'lure.veg');
  if (spot === 'hamish' && item === 'list') return late(s) ? say('hamish', 'week.place') : throwMe(s);
  if (spot === 'donkey' && (item === 'tomato' || item === 'bread')) return [cue('bray'), ...(item === 'tomato' ? oneTomato(s) : [lose(item)]), ...paco('give.donkey')];
  if (spot === 'donkey' && item === 'thistle') return [lose('thistle'), ...paco('give.donkeyThistle'), cue('bray'), ...say('donkey', 'donkey.says'), ...paco('give.donkeyMore')];
  if ((spot === 'fire' || spot === 'camp') && item === 'receipt') return paco('give.fire');
  if (spot === 'sink' && item === 'towel') return say('dolors', 'give.sinkTowel');
  if (spot === 'fisher' && item === 'tin') return trade(s);
  if (spot === 'fisher' && (item === 'empty' || item === 'full')) return say('fisher', 'give.fisherCask');
  if (spot === 'captain' && (item === 'empty' || item === 'full')) return say('captain', 'cap.abandon');
  if (spot === 'captain' && (item === 'button' || item === 'receipt')) return say('captain', item === 'button' ? 'fare.nice' : 'fare.no');
  if (spot === 'dolors' && item === 'pound' && !s.flags.paid) return s.flags.bill ? pay() : say('dolors', 'pay.before');
  if (spot === 'captain' && item === 'tin') return say('captain', 'give.captainTin');
  // She knows a note when she sees one, and it is not a note that she is owed.
  if (spot === 'dolors' && item === 'tenner') return [...say('dolors', 'show.dolors.tenner'), ...(s.flags.paid ? [] : say('dolors', 'show.dolors.tenner2'))];
  if (spot === 'cow' && item === 'button') return paco('give.cowButton');
  if (spot === 'gull' && item === 'tin') return paco('give.gullTin');
  if (spot === 'door' && item === 'boot') return pub(s);
  if ((spot === 'loaf' || spot === 'tomatoes') && (item === 'oil' || item === 'goodoil')) return paco('make.first');
  if (spot === 'sky' && s.place !== 'pub' && s.place !== 'shop') return paco(item === 'empty' && s.weather === 'rain' ? 'show.sky.empty' : item === 'towel' && s.weather === 'rain' ? 'show.sky.towel' : 'show.sky.any');
  // Nobody has a drink because he has held a cask out to a lamp post.
  return offered(s, item, spot) ?? shown(s, spot, item) ?? ((item === 'empty' || item === 'full') && item === spot ? useCask(s, item) : null);
}

/** One crossing, or staying. It was settled last night. */
function sail(s: Story): Beat[] {
  if (s.flags.hat || ready(s)) return gangway(s, !ready(s) && !asked(s, 'ticket'));
  if (s.flags.staying) return paco('use.ferryNo');
  return [
    ...paco('ferry.go'), ...say('captain', 'ferry.now'), ...paco('ferry.wait'), ...say('captain', 'ferry.turn'), ...paco('ferry.stamped'), flag('staying')
  ];
}

/** Nobody has ever done it before, and they will be telling their grandchildren. */
function pay(): Beat[] {
  return [
    ...say('dolors', 'pay.what'), ...paco('pay.pound'), cue('gasp'), ...say('lawyer', 'pay.law'), lose('pound'), flag('paid'), ...say('dolors', 'pay.frame')
  ];
}

/** Bread and tomato, and the question of what one does with a tomato. */
function rub(s: Story): Beat[] {
  return has(s, 'rubbed') ? paco('make.one') : [...paco(times(s, 'rubbed') ? 'make.how2' : 'make.how'), talk('tomato')];
}

/** The third one, for the two at the butcher's door: by then nobody has to tell his hands. */
const alone = (s: Story): boolean => s.place === 'butcher' && !!s.flags.aired && !s.flags.vegFed;
function unaided(s: Story): Beat[] {
  const oil = has(s, 'goodoil');
  return [...say('title', 'third.hands'), lose('bread'), lose('tomato'), ...(oil ? [lose('goodoil')] : []), gain(oil ? 'sandwich' : 'rubbed'), ...paco(oil ? 'third.done' : 'third.dry')];
}

/** It is the right idea and the wrong cloth. */
const toweled = (s: Story): Beat[] => paco('make.towel', ...(has(s, 'table') ? [] : (['make.towel2'] as const)));

/** Two things he is carrying, one used on the other. */
export function combine(s: Story, one: Item, two: Item): Beat[] {
  if (s.talk || s.flags.done || one === two || !has(s, one) || !has(s, two)) return [];
  s.turn++;
  if (s.place === 'night') return pair(s, one, two);
  const both = (a: Item, b: Item) => (one === a && two === b) || (one === b && two === a);
  if (both('tomato', 'bread')) return alone(s) ? unaided(s) : rub(s);
  if (alone(s) && both('rubbed', 'goodoil')) return [...say('title', 'third.oil'), lose('rubbed'), lose('goodoil'), gain('sandwich'), ...paco('third.done')];
  if (both('rubbed', 'oil')) return has(s, 'fishy') ? paco('make.one') : [lose('rubbed'), lose('oil'), gain('fishy'), ...paco('make.fishy')];
  if (both('rubbed', 'goodoil')) return [lose('rubbed'), lose('goodoil'), gain('sandwich'), ...paco('make.good'), ...say('fernando', 'nobody.bread')];
  if (both('bread', 'oil') || both('bread', 'goodoil')) return paco('make.first');
  if (both('oil', 'goodoil')) return paco('make.oils');
  if (both('tin', 'bread')) return paco('make.tin');
  if (both('empty', 'full')) return paco('make.casks');
  if (both('cloth', 'empty')) return [lose('cloth'), lose('empty'), gain('table'), ...paco('make.table', 'make.table2')];
  if (both('cloth', 'full')) return paco('make.notyet');
  if (both('towel', 'empty') || both('towel', 'full')) return toweled(s);
  if (both('pancetta', 'bread') || both('pancetta', 'rubbed') || both('pancetta', 'sandwich')) return paco('make.pancetta');
  if (one === 'plate' || two === 'plate') {
    const hidden = tuck(s, one === 'plate' ? two : one);
    if (hidden) return hidden;
  }
  if (both('halo', 'plate') || both('halo', 'table')) return paco('make.halo');
  // Everybody thinks of a lid, and it is not that sort of a draught.
  if (COVERS.some(lid => both('water', lid))) return paco('make.lid');
  return pairOff(one, two) ?? shrug(s, 'with');
}

const COVERS: readonly Item[] = ['list', 'receipt', 'towel', 'cloth', 'table', 'boot', 'bread'];

/** The answers for whatever has none of its own. */
const SHRUG: Record<Exclude<Verb, 'look'> | 'with', LineKey[]> = {
  take: ['no.take1', 'no.take2', 'no.take3', 'no.take4', 'no.take5'],
  use: ['no.use1', 'no.use2', 'no.use3', 'no.use4', 'no.use5', 'no.use6', 'no.who1', 'no.who2'],
  give: ['no.give1', 'no.give2', 'no.give3', 'no.give4'],
  talk: ['no.talk1', 'no.talk2', 'no.talk3', 'no.talk4', 'no.talk5', 'no.talk6'],
  moan: ['no.moan1', 'no.moan2', 'no.moan3', 'no.moan4', 'no.moan5'],
  with: ['no.with1', 'no.with2', 'no.with3', 'no.with4', 'no.with5', 'no.with6', 'no.with7', 'no.with8']
};
const FORMS: readonly Spot[] = ['captain', 'gerald', 'lawyer', 'booth', 'sign'];
const person = (_: Story, spot?: Spot): boolean => !!spot && PEOPLE.includes(spot);
/** What would not be true just now. */
const FALSE: Partial<Record<LineKey, (s: Story, spot?: Spot) => boolean>> = {
  'no.take5': (_, spot) => !!spot && PEOPLE.includes(spot),
  // There is a form where there is somebody to hand it in to, and nobody is to be pushed, pulled or got the knack of.
  'no.use1': (_, spot) => !spot || !FORMS.includes(spot),
  'no.use4': person, 'no.use5': person, 'no.use6': person, 'no.who1': (s, spot) => !person(s, spot), 'no.who2': (s, spot) => !person(s, spot),
  'no.talk2': s => !has(s, 'boot') || !!s.flags.shod,
  'no.take1': s => !has(s, 'empty') || !has(s, 'full'),
  'no.give1': s => !has(s, 'button'),
  'no.give3': s => !has(s, 'empty') || !has(s, 'full') || !has(s, 'boot')
};
/** Each in its turn, and none again until all the others have been. After two of each Fernando has heard enough. */
function shrug(s: Story, verb: keyof typeof SHRUG, spot?: Spot): Beat[] {
  const fits = SHRUG[verb].filter(line => !FALSE[line]?.(s, spot));
  const n = times(s, `no.${verb}`);
  const more = n - fits.length * 2;
  return [...(more < 0 ? paco(fits[n % fits.length]) : say('fernando', `enough.${verb}${more % 2 ? 2 : 1}`)), again(`no.${verb}`)];
}

/** What a thing looks like now, which is not always what it looked like before. */
function looks(s: Story, spot: Spot): LineKey {
  const now: Partial<Record<Spot, LineKey | false | undefined>> = {
    sea: s.weather !== 'sun' && ({ rain: 'look.seaRain', wind: 'look.seaWind', fog: 'look.seaFog' } as const)[s.weather],
    booth: s.weather === 'rain' && (s.flags.weekend ? 'look.boothCoat' : s.flags.courted ? 'look.boothTwo' : 'look.boothRain'),
    gull: s.place === 'square' && (s.flags.gullGone ? 'look.gullRoof' : 'look.gullHat'),
    hat: s.flags.gullGone ? 'look.hatEmpty' : !knowsHat(s) && 'look.hatWhy',
    crab: has(s, 'list') && 'look.crab2',
    tower: s.flags.fed && 'look.tower2',
    // What is written on them is not told before anybody has owned up.
    urn: s.flags.aired && 'look.urnAfter',
    tenant: ({ sun: 'look.tenantSun', rain: 'look.tenantRain', wind: 'look.tenantWind', fog: false } as const)[s.weather],
    tally: s.flags.sawWreck || has(s, 'four') ? 'look.tallyFour' : has(s, 'boot') && 'look.tallySeven',
    shop: s.flags.gerald && 'look.shopOpen',
    shelf: s.flags.shod && 'look.shelfBare',
    nuria: s.flags.fed && 'look.nuriaTop',
    hill: s.place === 'square' && 'look.hillNear',
    fisher: s.flags.courted ? 'look.fisherTwo' : has(s, 'boot') && 'look.fisherSeven',
    captain: s.flags.weekend ? 'look.captainCoat' : s.flags.courted ? 'look.captainTwo' : has(s, 'boot') && 'look.captainLips',
    bollard: s.flags.courted && times(s, 'ended') ? 'look.bollardCups' : !asked(s, 'fisher.night') && 'look.bollardPlain',
    castle: !knows(s) && 'look.castleWho',
    fountain: s.flags.pound && 'look.fountainDry',
    dolors: s.flags.danced && 'look.dolorsShoes',
    portrait: s.flags.paid && 'look.portraitPound',
    menu: s.flags.against && 'look.menuTuesday',
    ham: s.flags.against && 'look.hamTuesday',
    stall: s.flags.against ? 'look.stallTuesday' : s.flags.sawButcher && 'look.stallOpen',
    poster: s.flags.against && 'look.posterTuesday',
    prints: s.weather === 'wind' && 'look.printsWind',
    banner: s.weather === 'wind' && 'look.bannerWind'
  };
  return now[spot] || (`look.${spot}` as LineKey);
}

/** Whoever looks twice is told something else, turn and turn about. */
function seen(s: Story, spot: Spot): Beat[] {
  const line = looks(s, spot);
  return line === 'look.shelfBare' ? [...paco(line), again('look.shelf')] : inRound(s, line);
}
/** `look`, `look2` and `look3`, for as many as there are of it, and round again. */
function inRound(s: Story, line: LineKey): Beat[] {
  const what = line.slice('look.'.length);
  const ways = THRICE.includes(what) ? 3 : [...AGAIN, ...AGAIN_NOW].some(w => w === what) ? 2 : 1;
  const n = times(s, line) % ways;
  return [...paco(n ? (`look${n + 1}.${what}` as LineKey) : line), ...(ways > 1 ? [again(line)] : [])];
}

/**
 * Something done to a place in the picture, with an item in hand or without. An answer that would do for anything
 * says what it is about, so that whoever draws it can put that in his hand.
 */
export function act(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] {
  const beats = done(s, verb, spot, item);
  return item ? beats.map(b => ('line' in b && /^(show|quip\.on)\.\w+\.any/.test(b.line) ? { ...b, held: item } : b)) : beats;
}
function done(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] {
  if (s.talk || s.flags.done || !visible(s).includes(spot) || (item && !has(s, item))) return [];
  s.turn++;
  if (s.place === 'night') return night(s, verb, spot, item);
  if (murky(s, spot)) return verb === 'look' || verb === 'moan' ? paco('murk.look') : [...paco(CLANG[times(s, 'clang') % CLANG.length]), again('clang')];
  // He knows that it is there, which is not the same as finding it.
  if (spot === 'path' && s.weather === 'fog') return paco('path.fog');
  if (spot === 'captain' && verb === 'look' && s.weather === 'rain') {
    if (!s.flags.courted) return paco('look.captainRain');
    spot = 'booth';
  }
  if (s.place === 'butcher') {
    const beats = butcher(s, verb, spot, item);
    if (beats) return beats;
  }
  if (s.place === 'wreck') {
    // Whatever is held out to the case is held out to whoever is on it.
    if (spot === 'case' && item) spot = 'waiter';
    const beats = aboard(s, verb, spot, item);
    if (beats) return beats;
  }
  if (spot === 'wreck' && (!item || verb === 'use' || verb === 'give')) {
    const beats = outside(s, verb, item);
    if (beats) return beats;
  }
  const wet = waters(s, verb, spot, item);
  if (wet) return wet;
  const taught = !item && lesson(s, verb, spot);
  if (taught) return taught;
  // Whatever he has in his hand, it is the snail that he is looking at.
  const small = (!item || (spot === 'snail' && verb !== 'use' && verb !== 'give')) && (running(s, verb, spot) ?? aside(s, verb, spot));
  if (small) return small;
  if (UPHILL.includes(s.place)) {
    const beats = uphill(s, verb, spot, item);
    if (beats) return beats;
  }
  if (item && (verb === 'use' || verb === 'give')) return together(s, item, spot) ?? (PEOPLE.includes(spot) ? null : hauled(s, item, spot, () => shrug(s, 'with'))) ?? shrug(s, 'with');
  switch (verb) {
    case 'look':
      if (spot === 'sky') return inRound(s, `look.${s.weather}`);
      if (spot === 'cow') return [...paco('look.cow'), cue('steak'), ...paco(s.flags.cowSeen ? 'look.cow3' : 'look.cow2'), flag('cowSeen')];
      return seen(s, spot);
    case 'talk':
      return [...went(s, spot), ...talking(s, spot)];
    case 'take':
      return takeIt(s, spot) ?? quip(s, 'take', spot) ?? shrug(s, 'take', spot);
    case 'moan':
      // There is a sky for that, and somebody will tell him so.
      return [...(form(s, spot) ?? moanAbout(s, spot) ?? quip(s, 'moan', spot) ?? shrug(s, 'moan')), ...(spot !== 'sky' && uncomplaining(s) ? [again('grumbles')] : [])];
    case 'use':
      if (spot === 'path') return leave(s);
      if (spot === 'back') return goTo(s, 'beach');
      if (spot === 'up') return climb(s);
      if (spot === 'down') return goTo(s, 'harbour');
      if (spot === 'out') return out(s);
      if (spot === 'phone') return talkTo(s, 'phone')!;
      if (spot === 'sink') return dishes(s);
      if (spot === 'hill') return s.place === 'square' ? uphillFrom(s) : paco('look.hill');
      // With the key in his trousers there is only the one thing he can mean by it.
      if (spot === 'stall' && (s.flags.sawButcher || has(s, 'key'))) return openUp(s);
      // Whoever knows what the pound is for has not come to it to wash.
      if (spot === 'fountain' && s.flags.bill && !s.flags.pound) return takeIt(s, spot) ?? [];
      if (spot === 'fountain') return [...paco(times(s, 'use.fountain') % 2 ? 'use.fountain2' : 'use.fountain'), again('use.fountain')];
      if (spot === 'pipes' || spot === 'wreck' || spot === 'castle' || spot === 'stall' || spot === 'trumpet' || spot === 'drawers' || spot === 'till' || spot === 'sofa' || spot === 'church' || spot === 'statue' || spot === 'cat' || spot === 'bollard' || spot === 'tally') return paco(`use.${spot}`);
      if (spot === 'shop') return shop(s);
      if (spot === 'shopdoor') return [cue('door'), ...goTo(s, 'harbour')];
      if (spot === 'door') return pub(s);
      if (spot === 'empty' || spot === 'full') return useCask(s, spot);
      if (spot === 'sea' || spot === 'sky' || spot === 'captain' || spot === 'granny') return paco(`use.${spot}`);
      if (spot === 'ferry') return has(s, 'ticket') || ready(s) ? sail(s) : paco(has(s, 'button') ? 'use.ferry' : has(s, 'tenner') ? 'use.ferry3' : 'use.ferry2');
      return quip(s, 'use', spot) ?? shrug(s, 'use', spot);
    case 'give':
      return quip(s, 'give', spot) ?? shrug(s, 'give');
  }
}

/** What Fernando promised, and which of it Paco has seen to: the list is also the player's. */
function promises(s: Story): LineKey[] {
  const kept: [LineKey, LineKey, boolean][] = [
    ['promise.fish', 'kept.fish', has(s, 'boot')],
    ['promise.bill', s.flags.paid ? (s.flags.kissed ? 'kept.billAll' : 'kept.billKiss') : has(s, 'pound') ? 'kept.billPound' : has(s, 'tenner') ? 'kept.billTen' : s.flags.kissed ? 'kept.billPay' : 'kept.bill', !!s.flags.bill],
    ['promise.nuria', times(s, 'sliced') ? 'kept.nuriaSliced' : 'kept.nuria', !!s.flags.fed],
    [asked(s, 'hamish.night') ? 'promise.caber2' : 'promise.caber', s.flags.hat ? 'kept.caberDone' : 'kept.caber', !!s.flags.agreed || !!s.flags.hat]
  ];
  return [...kept.map(([open, done, yes]) => (yes ? done : open)), s.flags.pegged ? 'kept.hatPeg' : s.flags.hat ? 'kept.hat' : knowsHat(s) ? 'promise.hat2' : 'promise.hat'];
}

/** Something done to a thing he is carrying. */
export function handle(s: Story, verb: Verb, item: Item): Beat[] {
  if (s.talk || s.flags.done || !has(s, item)) return [];
  s.turn++;
  if (s.place === 'night') return inHand(s, verb, item);
  const up = sipping(s, verb, item) ?? held(s, verb, item);
  if (up) return up;
  if (verb === 'look' && item === 'list') return [...paco('item.list.look', ...promises(s)), ask('list.read')];
  // On the back of it is every rude thing that he has been taught.
  if (verb === 'look' && item === 'receipt' && noted(s).length) return [...(asked(s, 'note.back') ? [] : [...paco('item.receipt.mine'), ask('note.back')]), ...notebook(s)];
  if (verb === 'look' && item === 'receipt' && knows(s)) return paco('item.receipt.mine');
  if (item === 'ticket' && s.flags.staying && verb === 'look') return paco('item.ticket.stamped');
  if (item === 'boot' && s.flags.shod && (verb === 'look' || verb === 'use')) return paco('item.boot.off');
  // What the damp left of last night's other ideas is still under the paint.
  if (verb === 'look' && item === 'full' && s.flags.slept && (asked(s, 'lid.sorry') || asked(s, 'lid.drink'))) return paco('item.full.look', asked(s, 'lid.sorry') ? 'item.full.so' : 'item.full.dr');
  if (verb === 'look') return paco(`item.${item}.look`);
  if (verb === 'use' && item === 'trumpet') return [...paco((['use.trumpet', 'use.trumpet2', 'use.trumpet3'] as const)[Math.min(2, times(s, 'parps'))]), again('parps')];
  if (verb === 'use') return item === 'empty' || item === 'full' ? useCask(s, item) : paco(`use.${item}` as LineKey);
  if (verb === 'moan' && MOANED.includes(item)) return paco(`moan.${item}` as LineKey);
  if (verb === 'take') return paco('no.takeHeld');
  return mine(s, verb, item) ?? shrug(s, verb);
}

const MOANED: readonly Item[] = ['list', 'empty', 'full', 'towel', 'boot', 'receipt'];
const WAYS: Spot[] = ['path', 'back', 'door', 'up', 'down', 'out', 'phone', 'shopdoor', 'lane', 'still', 'gate', 'yard', 'front', 'street', 'hatch'];
const PEOPLE: Spot[] = ['captain', 'fisher', 'dolors', 'quim', 'granny', 'lawyer', 'hamish', 'nuria', 'tower', 'band', 'gerald', 'troll', 'goat', 'angels', 'avia', 'ferran', 'dog', 'carme', 'waiter'];

/** What a plain tap does, as things stand: a way that is open is walked, a person is spoken to and anything else is looked at. */
export function plain(spot: Spot, s: Story): Verb {
  if (s.place === 'night') return spot === 'path' ? 'use' : spot === 'donkey' ? 'talk' : 'look';
  if (WAYS.includes(spot) || (spot === 'hill' && s.place === 'square' && s.flags.hat) || (spot === 'shop' && s.flags.gerald) || (spot === 'stall' && (s.flags.sawButcher || s.items.includes('key'))) || (spot === 'wreck' && s.flags.sawWreck)) return 'use';
  if (spot === 'sky' && fedUp(s)) return 'moan';
  return PEOPLE.includes(spot) ? 'talk' : 'look';
}

/** Any other conversation, as long as whoever it is with is still there to have it. */
function talkIn(s: Story, who: unknown): Story {
  const talk = TALKERS.find(t => t === who);
  if (s.talk || !talk || ['quim', 'dolors', 'troll', 'washing'].includes(talk)) return s;
  const there = talk === 'tomato' ? has(s, 'tomato') : talk === 'weather' ? orders(s) : talk === 'notes' ? noted(s).length > 0 : HEADS[s.place][faceOf(talk) as Cast];
  return there && choices({ ...s, talk }).length ? { ...s, talk } : s;
}

const SUNG: readonly string[] = [...VERSES, ...BLUNT];
/** A bout as it was left, so that nobody has to begin it again. */
function boutIn({ talk, duel, place, flags, asked: told }: Partial<Story>): Pick<Story, 'talk' | 'duel'> {
  const none = { talk: null, duel: createStory().duel };
  if (typeof duel !== 'object' || !duel) return none;
  const { excuse, wrong } = duel;
  // The sink used to take one more than it does.
  const right = talk === 'washing' && excuse === 'final' ? SINK_WIN - 1 : duel.right;
  const here = {
    quim: place === 'pub' && !flags?.bill, dolors: place === 'pub' && !flags?.bill, troll: place === 'hill' && flags?.troll, washing: place === 'house' && !flags?.washed && told?.includes('avia.table')
  }[talk as 'quim' | 'dolors' | 'troll' | 'washing'];
  if (!talk || !here) return none;
  const known = talk === 'troll' ? SUNG.includes(excuse as string) : EXCUSES.includes(excuse as Excuse);
  const [win, lost] = talk === 'troll' ? [BRIDGE_WIN + 1, BRIDGE_LOSE] : talk === 'washing' ? [SINK_WIN, SINK_LOSE] : [TO_WIN, TO_LOSE];
  // Quim may be waiting to be told one. She never is, and only she has a last one, for whoever has three.
  if (talk === 'quim' ? excuse !== null && !known : !known && excuse !== 'final') return none;
  if (talk === 'troll' && flags?.crossed && !known) return none;
  const score = (n: unknown, most: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < most;
  if (!score(right, win) || !score(wrong, lost) || (excuse === 'final' && right !== win - 1)) return none;
  // He used to wait for an answer as well.
  return { talk, duel: { excuse: talk === 'quim' ? null : excuse, right, wrong, ...((talk === 'troll' || talk === 'washing') && Array.isArray(duel.song) && { song: duel.song.filter(v => (talk === 'troll' ? SUNG : (EXCUSES as readonly string[])).includes(v)) }) } };
}

/** A story read back from the device, or null if it is not one this version can carry on. */
export function restore(text: string | null): Story | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as Partial<Story>;
    if (!raw || !PLACE_NAMES.includes(raw.place as Place) || !raw.weather || !Object.hasOwn(SPITE, raw.weather)) return null;
    if (!Array.isArray(raw.items) || !Array.isArray(raw.asked) || typeof raw.flags !== 'object' || !raw.flags) return null;
    const flags: Story['flags'] = {};
    for (const f of FLAGS) if (raw.flags[f]) flags[f] = true;
    if (flags.done) return null;
    // Whoever had been in there before there was a peg has hung it up since.
    if (flags.sawHouse) flags.pegged = true;
    // Whoever closed the page before a ham had been spoken to comes back as himself.
    if (!String(raw.talk).startsWith('hook')) delete flags.hiding;
    // Nobody carries on a night that would leave him without his trousers in the morning.
    const pockets = raw.place === 'night' ? pocketsIn(raw.pockets, ITEMS) : null;
    if (raw.place === 'night' && !pockets) return null;
    const fresh = createStory();
    return talkIn({
      place: raw.place!,
      weather: raw.weather,
      items: pockets ? nightPockets({ items: raw.items, flags }) : [...new Set(raw.items)].filter(i => ITEMS.includes(i) && !(i === 'shoe' && flags.shod)),
      flags,
      ...boutIn({ ...raw, flags }),
      asked: raw.asked.filter(a => typeof a === 'string'),
      turn: Number(raw.turn) || 0,
      count: Object.fromEntries(Object.entries(raw.count ?? {}).map(([k, n]) => [k, Math.max(0, Math.floor(Number(n)) || 0)])),
      // An older story has none of these, and starts with the two everybody knows.
      excuses: EXCUSES.filter(e => fresh.excuses.includes(e) || (Array.isArray(raw.excuses) && raw.excuses.includes(e))),
      answers: EXCUSES.filter(e => Array.isArray(raw.answers) && raw.answers.includes(e)),
      // Whoever has asked has been told, even if it has been put better since.
      verses: [...new Set([...(Array.isArray(raw.verses) ? raw.verses : []), ...raw.asked.map(topic => TAUGHT[topic])])].filter((v): v is string => SUNG.includes(v as string)),
      away: false,
      night: null,
      dance: null,
      pockets
    }, raw.talk);
  } catch {
    return null;
  }
}
