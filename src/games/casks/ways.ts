/** Getting about: the weather, the doors, and what happens the first time he walks in anywhere. */
import { SPITE, again, ask, asked, change, cue, flag, has, inRound, late, paco, say, talk, times, type Beat, type Story } from './beats';
import { aired } from './butcher';
import { breakfast, comeIn, speechWhole, tuesday, whole } from './echoes';
import type { LineKey } from './lines/en';
import type { Place } from './places';
import { shouted } from './bridge';
import { overCask } from './uphill';
import { sipped } from './glass';
import { blown } from './weekend';

/** How many complaints there are for each weather, after the first. */
const DRAWER = 5;

/** Complaining about the weather, which hears it. */
export function spite(s: Story): Beat[] {
  const next = SPITE[s.weather];
  const count = times(s, 'moans');
  // The first time round it is a surprise, and after that he is ordering.
  const old = asked(s, `moan.${s.weather}`);
  const line = old ? (`moan.${s.weather}${2 + ((Math.floor(count / 4) + DRAWER - 1) % DRAWER)}` as LineKey) : (`moan.${s.weather}` as const);
  // He is surprised once and pleased with himself once. From then on it is trade.
  const pleased = old && !asked(s, `turned.${next}`);
  return [
    ...paco(line),
    ask(`moan.${s.weather}`),
    ...turns(s, next, old ? (pleased ? [...paco(`turned.${next}2`), ask(`turned.${next}`)] : []) : paco(`turned.${next}`))
  ];
}

const ALL = Object.keys(SPITE) as Story['weather'][];
/**
 * Whether he has been all the way round it and knows how it thinks. From then
 * on he can have whichever he likes in one breath, by begging it not to. Where
 * everybody is waiting for a light it is the light that has to come next.
 */
export const orders = (s: Story): boolean => ALL.every(w => asked(s, `moan.${w}`)) && !(s.place === 'butcher' && s.flags.packed && !s.flags.aired);
/** What there is to be had, which is all of it but what there is. */
export const onOrder = (s: Story): Story['weather'][] => ALL.filter(w => w !== s.weather);
/** He only works himself up to it now and again: the rest of the time it is listening already. */
const BUILD_UP = 4;
export function order(s: Story): Beat[] {
  const n = times(s, 'order');
  return [...(asked(s, 'order') ? [] : [...paco('order.learn'), ask('order')]), ...(n % BUILD_UP ? [] : paco((['order.ask1', 'order.ask2', 'order.ask3'] as const)[(n / BUILD_UP) % 3])), again('order'), talk('weather')];
}
/** He has begged, and it has done it to him. Or he has thought better of it, and it stays as it was. */
export function begged(s: Story, put: Beat[], id: string): Beat[] {
  if (id === 'bye') return [...put, talk(null)];
  // Or he only wants to shout, and then it is round to the next as ever.
  if (id === 'shout') return [...put, talk(null), ...spite(s)];
  const next = id as Story['weather'];
  return [...put, talk(null), again(`order.${next}`), ...turns(s, next, times(s, `order.${next}`) ? [] : paco(`order.${next}`))];
}

/** Whoever goes by, by how often he has been at it. */
const PASSERS: Readonly<Record<number, LineKey>> = { 9: 'moan.friend', 16: 'moan.friend2', 20: 'moan.friend3', 24: 'moan.friend4' };
/** It turns, and there are those who have been waiting for that. */
function turns(s: Story, next: Story['weather'], then: Beat[]): Beat[] {
  const count = times(s, 'moans');
  const beats: Beat[] = [again('moans'), change(x => void (x.weather = next), 'weather'), ...then];
  if (s.place === 'pub') {
    if (!asked(s, 'window')) beats.push(...say('crowd', 'window.you', 'window.washing'), ask('window'));
  } else if (s.place === 'still') beats.push(...overCask(s, next));
  else if (s.place === 'butcher') beats.push(...aired(s, next));
  else if (PASSERS[count]) beats.push(...say('title', PASSERS[count]));
  else if (next === 'rain' && count > 12 && !asked(s, 'named')) beats.push(...say('title', 'moan.named'), ...paco('moan.thanks'), ask('named'));
  if (next === 'rain' && s.place === 'beach' && !s.flags.cowGone) {
    beats.push(cue('moo'), cue('leaves'), ...say('cow', 'cow.leaves'), flag('cowGone'), ...paco('cow.gone'));
  }
  if (next === 'rain' && s.place === 'harbour') beats.push(...court(s));
  beats.push(...blown(s, s.place, next));
  return beats;
}

/** Thirty years, and it takes the rain. */
function court(s: Story): Beat[] {
  return s.flags.invited && !s.flags.courted ? stands() : [];
}
export function stands(): Beat[] {
  return [
    ...say('title', 'court.stands'),
    flag('courted', 'stand'),
    ...say('fisher', 'court.evening'),
    ...say('captain', 'court.rain', 'court.luck'),
    ...say('fisher', 'court.aye'),
    ...paco('court.eye')
  ];
}

export function goTo(s: Story, place: Place): Beat[] {
  const moved = change(x => {
    // Somebody answers what he has written, as soon as his back is turned.
    if (x.place === 'harbour' && place !== 'harbour' && asked(x, 'poster.wrote') && !asked(x, 'poster.read')) x.asked.push('poster.read');
    x.place = place;
  }, 'place');
  const tea = place === 'harbour' && s.weather === 'rain' ? court(s) : blown(s, place, s.weather);
  // Whatever he had in a glass has gone up on the way, before anybody has a word to say about anything else.
  return [moved, ...sipped(s), ...(tea.length ? tea : news(s, place))];
}

/** What people have to say to him about what he has been up to since he was last in, one thing at a time. */
function news(s: Story, place: Place): Beat[] {
  const f = s.flags;
  const ended = times(s, 'ended') > 0;
  const all: readonly (readonly [Place, string, unknown, () => Beat[]])[] = [
    // Before anything else there, since they are running from the moment somebody hears them.
    ['square', 'lions', f.served, () => [...say('title', 'lions.cough'), ...say('tower', 'lions.run', 'lions.where')]],
    ['square', 'week', late(s), tuesday],
    ['butcher', 'weekIn', late(s), comeIn],
    // Seen off by everybody, with a speech, and here he is again.
    ['square', 'backSquare', ended, () => [...say('hamish', 'back.quick'), ...say('nuria', 'back.badge')]],
    ['pub', 'backPub', ended, () => [...say('crowd', 'back.goodbye'), ...say('dolors', 'back.glasses')]],
    ['shop', 'backShop', ended, () => say('gerald', 'back.buttons')],
    // The whole island at one table, and hers has two at it.
    ['house', 'company', f.against && f.washed, () => [...say('avia', 'comp.table'), ...paco('comp.proud'), ...say('avia', 'comp.quiet'), ...say('ferran', 'comp.fork'), ...say('avia', 'comp.look')]],
    ['house', 'backHouse', ended, () => say('avia', 'back.plate')],
    // Bare-headed all the way down, and the first to notice is his hand.
    ['hill', 'bare', f.washed && f.pegged, () => [...say('title', 'bare.wind'), ...paco('bare.head')]],
    // He has wanted one since he rang his mother, and there is somebody who cannot keep a secret.
    ['square', 'steak', f.washed && !f.sawButcher && !has(s, 'key'), () => [...say('title', 'smell.nose'), ...paco('smell.hope'), ...say('hamish', 'smell.no'), ...say('tower', 'smell.quim'), ...say('hamish', 'smell.wheesht')]],
    ['square', 'bareSquare', f.washed && f.pegged, () => [...say('nuria', 'bare.where'), ...paco('bare.on'), ...say('nuria', 'bare.church')]],
    ['harbour', 'quay', f.bill && f.meanwhile && !f.invited && s.weather !== 'rain' && s.weather !== 'fog' && ['captain.', 'fisher.'].every(who => s.asked.some(a => a.startsWith(who))), () => say('fernando', 'news.quay')],
    ['square', 'heard', f.troll && !f.crossed && !s.verses.includes('head'), () => shouted(s)],
    // Whatever is humming in his trousers is remarked on first.
    ['square', 'haloSquare', has(s, 'halo'), () => say('hamish', 'halo.hamish')],
    ['shop', 'haloShop', has(s, 'halo'), () => say('gerald', 'halo.gerald')],
    ['pub', 'haloPub', has(s, 'halo'), () => say('lawyer', 'halo.lawyer')],
    ['hill', 'haloHill', has(s, 'halo'), () => say('troll', 'halo.ramon')],
    ['harbour', 'haloQuay', has(s, 'halo') && s.weather !== 'rain' && s.weather !== 'fog', () => say('captain', 'halo.captain')],
    ['harbour', 'breakfast', f.weekend && s.weather !== 'rain' && s.weather !== 'fog', breakfast],
    ['pub', 'whole', whole(s), speechWhole],
    ['harbour', 'open', f.sawShop && s.weather !== 'rain' && s.weather !== 'fog', () => say('captain', 'news.open')],
    // The two who were there, on that beach.
    ['beach', 'dent', f.slept, () => [...paco('dent.thanks'), ...say('fernando', 'news.dent')]],
    ['harbour', 'van', f.served && s.weather !== 'rain' && s.weather !== 'fog', () => [...say('fisher', 'van.nets'), ...say('captain', 'van.ticket')]],
    ['pub', 'served', f.served, () => say('quim', 'news.served')],
    ['pub', 'round', f.against, () => say('quim', 'news.round')],
    ['pub', 'tea', f.courted && !f.weekend, () => say('quim', 'news.tea')],
    ['pub', 'unpacked', f.weekend, () => say('quim', 'news.unpacked')],
    ['pub', 'wink', f.slept, () => [...paco('news.wink'), cue('bray'), ...say('donkey', 'donkey.says'), ...paco('news.wink2')]],
    ['pub', 'shod', f.shod, () => say('crowd', 'news.shod')],
    ['pub', 'fed', f.fed && f.bill, () => say('dolors', 'news.fed')],
    ['pub', 'splash', times(s, 'splash') > 0, () => say('crowd', 'news.splash')],
    ['pub', 'troll', f.crossed, () => say('quim', 'news.troll')],
    ['pub', 'candle', f.halo, () => say('granny', 'news.candle')],
    ['harbour', 'troll', f.crossed && s.weather !== 'rain' && s.weather !== 'fog', () => say('captain', 'news.phone')],
    ['square', 'staying', f.weekend, () => say('tower', 'news.staying')],
    ['square', 'tuesday', f.against && !ended, () => [...say('hamish', 'news.tuesday'), ...paco('news.tuesday2'), ...say('hamish', 'news.tuesday3')]],
    ['square', 'troll', f.crossed, () => say('tower', 'news.crossed')],
    ['hill', 'smell', f.sent && !f.sawHouse, () => say('troll', 'news.smell')],
    ['hill', 'washed', f.washed, () => say('troll', 'news.washed')],
    ['hill', 'tabled', has(s, 'table'), () => say('title', 'news.tabled')],
    // From there on she can be heard, once each time he has gone by, until he is sat at it.
    ...(['supper', 'supper2', 'supper3'] as const).map(id => ['hill', id, f.crossed && !f.sawHouse && (id === 'supper' || asked(s, id === 'supper2' ? 'news.supper' : 'news.supper2')), () => say('title', `news.${id}`)] as const),
    ['still', 'soap', f.washed && f.angels, () => say('remei', 'news.soap')],
    ['harbour', 'sign', times(s, 'signpost') % 2 === 1 && s.weather !== 'rain' && s.weather !== 'fog', () => say('captain', 'news.sign')],
    ['square', 'danced', f.danced && f.sawSquare, () => [...say('hamish', 'news.danced'), ...paco('news.danced2'), ...say('hamish', 'news.danced3')]],
    ['square', 'gerald', f.gerald && f.sawSquare, () => say('tower', 'news.gerald')]
  ];
  const first = all.find(([where, id, true_]) => where === place && true_ && !asked(s, `news.${id}`));
  return first ? [...first[3](), ask(`news.${first[1]}`)] : [];
}

/** The first thing said to whoever has sailed and is back on the quay, since nobody there would let that go by. */
export const landed = (s: Story): Beat[] => (s.place === 'harbour' && !s.talk && times(s, 'ended') && late(s) && !asked(s, 'news.backQuay') ? [...say('captain', 'back.quay'), ask('news.backQuay')] : []);

/** The way off the beach. */
export function leave(s: Story): Beat[] {
  if (!s.flags.cowGone) return paco('path.cow');
  const with_ = [has(s, 'empty') || has(s, 'table'), has(s, 'full')].filter(Boolean).length;
  if (with_ < 2) return paco(with_ ? 'path.cask' : 'path.casks');
  // What lay under the towel is still lying there, and it is a long way to come back for it.
  if (has(s, 'towel') && s.weather !== 'fog' && !s.flags.sawHarbour && !['tin', 'boot'].some(i => has(s, i as 'tin')) && !asked(s, 'tin.left')) return [...say('fernando', 'tin.left'), ask('tin.left')];
  return [...goTo(s, 'harbour'), ...(s.flags.sawHarbour ? [] : [flag('sawHarbour'), ...paco('harbour.first')])];
}

/** A short scene somewhere else, as the picture goes to look and comes back. */
export function meanwhile(s: Story, ...beats: Beat[]): Beat[] {
  return [
    change(s => void (s.away = true), 'meanwhile'),
    ...say('title', (['mean.title', 'mean.title2', 'mean.title3', 'mean.title4'] as const)[Math.min(3, times(s, 'meanwhile'))]),
    again('meanwhile'),
    ...beats,
    change(s => void (s.away = false), 'back')
  ];
}

export function pub(s: Story): Beat[] {
  if (!s.flags.quest) return paco('door.why');
  if (!has(s, 'boot')) return s.weather === 'fog' ? [...paco('door.fog'), ...say('dolors', 'door.hear')] : asked(s, 'rule') ? paco('door.again') : [...paco('door.rule', 'door.shoe'), ask('rule')];
  if (s.flags.sawPub) return [cue('door'), ...goTo(s, 'pub')];
  return [
    // The notice is what the joke is about, whichever way round he comes to it.
    ...(asked(s, 'rule') ? [] : paco('door.rule')),
    ...paco('door.boot'),
    ask('rule'),
    cue('door'),
    ...goTo(s, 'pub'),
    flag('sawPub'),
    ...say('crowd', 'pub.crowd'),
    ...paco('pub.paco'),
    cue('hum'),
    ...say('crowd', 'pub.hum'),
    ...say('lawyer', 'pub.lawyer'),
    ...say('dolors', 'pub.dolors'),
    // He is met here by everybody, since he turns up again where nobody can place him.
    ...say('title', 'pub.arm'), ...paco('pub.arm2'), ...say('dolors', 'pub.arm3')
  ];
}

/** Back in five minutes, which it has been since March. */
export function shop(s: Story): Beat[] {
  if (!s.flags.gerald) return inRound(s, 'shop.closed', 'shop.closed2');
  if (s.flags.sawShop) return [cue('door'), ...goTo(s, 'shop')];
  return [
    cue('door'), ...goTo(s, 'shop'), flag('sawShop'), ...paco('shop.first'),
    ...say('gerald', 'ger.hello'), ...paco('ger.what'), ...say('gerald', 'ger.form'), talk('gerald')
  ];
}

/** Up the steps to the square, which nobody climbs for the exercise. */
export function climb(s: Story): Beat[] {
  if (!s.flags.quest) return paco('up.why');
  if (s.flags.sawSquare) return goTo(s, 'square');
  // It is worth seeing, and the island knows it: no fog the first time.
  const lifts = s.weather === 'fog';
  return [
    ...(lifts ? [...paco('sq.clears'), change(x => void (x.weather = 'sun'), 'weather')] : []),
    ...goTo(s, 'square'),
    flag('sawSquare'),
    ...say('tower', 'sq.crowd'),
    ...paco('sq.paco'),
    ...say('hamish', 'sq.hamish'),
    ...say('tower', 'sq.booked', 'sq.since'),
    ...say('nuria', 'sq.nuria')
  ];
}

/** Out of the pub, and the first time the picture goes up the hill to see who is watching. */
export function out(s: Story): Beat[] {
  if (s.flags.meanwhile) return goTo(s, 'harbour');
  return [
    ...goTo(s, 'harbour'),
    flag('meanwhile'),
    ...meanwhile(
      s,
      ...say('avia', 'mean.thin'),
      ...say('ferran', 'mean.soup'),
      ...say('avia', 'mean.sent'), again('war'),
      ...say('ferran', 'mean.passes'),
      ...say('dog', 'mean.dog'),
      ...say('avia', 'mean.eat')
    )
  ];
}
