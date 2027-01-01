/** Conversations: what he can say to whom, what it gets him, and the island's one sport. */
import {
  EXCUSES, TALKERS, NIGHTS, again, ask, asked, change, cue, flag, gain, has, inTurn, late, lose, oneOf, oneTomato, paco, say, talk, times,
  type Beat, type Excuse, type Night, type Speaker, type Story, type Talker
} from './beats';
import { carve, hooked, others, quimKey } from './butcher';
import { idles, listed, summed, todo, which } from './echoes';
import type { LineKey } from './lines/en';
import { TAUGHT, flyte, friendly, learns, notes, readNote, retorts, wicked } from './bridge';
import { WARS as TOLD } from './rooms';
import { answered, byEye, comeDown, scrub, sure } from './uphill';
import { answer as leaving, saysAll, waved, waves } from './ferry';
import { NIGHT_SAYS, nightTalk } from './lastbeach';
import { begged, goTo, meanwhile, onOrder, out, stands } from './ways';
import { wants } from './glass';
import { askable, lends, remembers } from './weekend';

/** How many Dolors has to be beaten by, and how many she can win first. */
export const TO_WIN = 4;
export const TO_LOSE = 2;

/** Who a conversation is with, where it is not who it is called after. */
const FACE: Partial<Record<Talker, Speaker>> = { regular: 'quim', champion: 'dolors', message: 'captain', form1: 'gerald', form2: 'gerald', form3: 'gerald', ramon: 'troll', angels: 'gordon', washing: 'avia', leaving: 'captain', hook1: 'hamish', hook2: 'dolors', hook3: 'fisher', hook4: 'quim', others: 'hamish', steak: 'nuria', lead: 'donkey', lid: 'donkey', notes: 'paco', weather: 'paco', bill: 'dolors', steeple: 'nuria', wave: 'captain', sure1: 'dog', sure2: 'dog', sure3: 'dog' };
export const faceOf = (who: Talker): Speaker => FACE[who] ?? (who as Speaker);

/** What the captain says of the weather in a line of her own, and the rest of them of theirs. */
export function meetCaptain(): Beat[] {
  return [
    ...say('captain', 'cap.hello'),
    ...paco('cap.paco'),
    ...say('captain', 'cap.declare'),
    ...paco('cap.casks'),
    ...say('captain', 'cap.rule'),
    ...paco('cap.empty'),
    ...say('captain', 'cap.badly'),
    ...paco('cap.leave'),
    ...say('captain', 'cap.abandon', 'cap.ask'),
    flag('quest'),
    talk('captain')
  ];
}

export interface Choice {
  id: string;
  line: LineKey;
}

/** Whether he has been told whose hat that is, and where. */
export const knowsHat = (s: Story): boolean => !!s.flags.bill || asked(s, 'nuria.night');

/** Whether he knows that there is a hat to be fetched at all, for which reading his own promises is enough. */
export const seeksHat = (s: Pick<Story, 'flags' | 'asked'>): boolean => !!s.flags.bill || s.asked.includes('nuria.night') || s.asked.includes('list.read');

/** What everybody has kept of the speech: one sentence each, in the order he said them. */
export const SPEECH = ['captain', 'regular', 'fisher', 'hamish', 'nuria', 'champion'] as const;

/** Where he can be had to throw a man, once it is only a way of getting about. */
const LANDS: readonly string[] = ['harbour', 'beach', 'hill'];

/** Whether she has ever brought up the war where he could hear it, or there is nothing to ask about it. */
const warred = (s: Story): boolean => asked(s, 'war.heard') || asked(s, 'hums.law') || TOLD.some(w => asked(s, `war.${w}`));
/** Whether he has told her that there is somebody at the end of the quay who was going to ask her something, or she has told him. */
const heardOfHim = (s: Story): boolean => asked(s, 'fisher.her') || asked(s, 'fisher.ninety');

/** What there is still to ask somebody, as things stand. Nothing that anybody would miss is ever taken off again unasked, unless it has stopped being so. */
export function topics(s: Story, who: Talker): string[] {
  const rude = s.flags.troll && !wicked(s) && 'insult';
  const heard = which(s) && 'war';
  const dined = s.flags.given || asked(s, 'avia.table');
  const all: Partial<Record<Talker, (string | false | undefined)[]>> = {
    captain: [!has(s, 'tenner') && 'fare', !s.flags.bill && 'where', 'night', 'left', 'home', has(s, 'boot') && 'luck', heardOfHim(s) && !s.flags.invited && 'msg', s.flags.courted && 'tea', s.flags.weekend && 'coat', asked(s, 'wreck') && asked(s, 'captain.home') && 'return', asked(s, 'wreck') && askable(s) && 'case', s.flags.bill && 'speech', heard, rude],
    fisher: [!has(s, 'boot') && 'bite', !has(s, 'boot') && 'boots', 'night', has(s, 'boot') && 'name', asked(s, 'captain.luck') && 'her', asked(s, 'pend.tea') && !s.flags.invited && 'ninety', asked(s, 'told') && 'tea', s.flags.courted && 'said', s.flags.weekend && 'monday', asked(s, 'hinge') && !has(s, 'four') && !s.flags.sawWreck && 'hinge', s.flags.sawWreck && 'four', s.flags.bill && 'speech', heard, rude],
    mum: [!dined && 'food', !has(s, 'tenner') && 'money', has(s, 'table') ? 'cask' : 'casks', 'home', has(s, 'boot') && !s.flags.shod && 'boot', s.flags.shod && asked(s, 'mum.boot') && 'shoes', s.flags.staying && !has(s, 'table') && 'staying', times(s, 'sliced') > 0 && 'sliced', (has(s, 'rubbed') || has(s, 'sandwich') || s.flags.fed) && !asked(s, 'mum.steak') && 'bread', s.flags.bill && !s.flags.hat && 'church', rude, s.flags.crossed && 'troll', s.flags.sent && 'angels', s.flags.sawHouse && 'ghost', dined && 'plates', s.flags.washed && 'dishes', s.flags.scarf && 'calls', s.flags.paid && 'paid', s.flags.danced && 'danced', s.flags.courted && 'tea', s.flags.weekend && 'weekend', s.flags.served && 'glass', has(s, 'table') && 'table', s.flags.against && 'steak'],
    // Whoever has been the caber has other things to ask.
    hamish: s.flags.hat ? ['night', 'weighed', 'landed', 'miss', 'kilt', s.flags.bill && 'speech', heard, rude] : ['caber', 'night', 'kilt', 'sport', s.flags.bill && 'speech', heard, rude],
    nuria: s.flags.fed ? ['top', 'view', 'night', 'claim', asked(s, 'nuria.claim') && s.flags.crossed && 'claim2', asked(s, 'nuria.claim2') && s.flags.washed && 'claim3', s.flags.bill && 'speech', heard, rude] : ['strike', 'gull', 'top', 'night', s.flags.bill && 'speech', heard, rude],
    tomato: ['rub', 'slice'],
    regular: [s.flags.washed && !s.flags.sawButcher && 'one', 'was', 'forty', 'speech', heard, rude],
    champion: ['party', 'speech', (s.flags.waltz || s.flags.shod) && 'dance', heard, rude, 'kiss'],
    message: ['day', 'freezer', 'true'],
    donkey: ['jig', 'waltz', 'conga'],
    granny: [!s.flags.gerald && 'what', !s.flags.gerald && 'free', heard, rude, s.flags.troll && 'earrings', asked(s, 'angels.halo') && 'halo'],
    gerald: ['night', 'shoe', asked(s, 'gerald.shoe') && 'form', heard, rude],
    // What a ham might say, and what one might do with a steak.
    hook1: ['nothing', 'sorry', 'ears', 'moo'],
    hook2: ['curing', 'hand', 'roof'],
    hook3: ['silent', 'close', 'warm'],
    hook4: ['whose', 'brave', 'free'],
    others: ['hamish', 'dolors', 'granny', 'lawyer', 'quim', 'all'],
    steak: ['rub', 'slice', 'whole'],
    // Three hundred and four feet of it, and he does the pulling.
    bill: [!times(s, 'pulled') ? 'more' : 'pull', 'back'],
    steeple: [],
    form1: ['yes', 'no', 'much'],
    form2: ['all', 'none', 'five'],
    form3: ['zip', 'aye', 'bollard'],
    // The last of them for as often as he likes.
    ramon: ['bout', 'sign', 'goat', 'call', 'job'],
    angels: ['share', 'night', 'first', 'job', asked(s, 'angels.first') && 'drink', s.flags.sent && 'halo', s.flags.sent && 'wings', asked(s, 'angels.wings') && 'sock', asked(s, 'angels.sock') && 'egg', wants(s) && 'glass'],
    ferran: ['long', asked(s, 'ferran.long') && 'said', warred(s) && 'war', asked(s, 'ferran.long') && 'tell'],
    // One at a time, since each of them costs a plate.
    avia: [['first', 'second', 'which', 'table'].find(id => !asked(s, `avia.${id}`)), warred(s) && 'war']
  };
  return [...(all[who] ?? []).filter((id): id is string => !!id && !asked(s, `${who}.${id}`)), ...(who === 'hamish' ? (s.flags.hat ? (s.flags.down && !late(s) ? LANDS.filter(id => id !== 'hill' || s.flags.crossed) : []) : knowsHat(s) ? ['throw'] : []) : [])];
}

/** Opens a conversation, unless there is nothing left to say, which is said in a line, or in several by turns. */
export function chat(s: Story, who: Talker, hello: LineKey, ...idle: LineKey[]): Beat[] {
  if (topics(s, who).length) return [...say(faceOf(who), hello), talk(who)];
  return [...say(faceOf(who), idle[times(s, `idle.${who}`) % idle.length]), ...(idle.length > 1 ? [again(`idle.${who}`)] : []), ...idles(s, who)];
}

/** What he asks for once he has crossed, which is not the same of everybody. */
const SHORT = ['ask.short.insult', 'ask.short.insult2', 'ask.short.insult3'] as const;

/** The replies that are put another way once things have changed. What is asked for a troll is no longer asked against him. */
function putAs(s: Story, who: Talker, id: string): LineKey {
  if (id === 'insult' && s.flags.crossed) return SHORT[TALKERS.indexOf(who) % SHORT.length];
  if (id === 'bye' && ((who === 'nuria' && s.flags.fed) || (who === 'hamish' && s.flags.hat))) return `ask.${who}.bye2`;
  if (who === 'hamish' && id === 'night' && s.flags.hat) return 'ask.hamish.night2';
  if (who === 'champion' && id === 'dance' && !s.flags.waltz) return 'ask.champion.dance2';
  return `ask.${who}.${id}` as LineKey;
}

/** What he would no longer say if he thought about it, though his mother would have an answer to it as ever. */
const PAST = ['food', 'money', 'casks', 'home', 'boot', 'sliced', 'bread'];
export const stale = (s: Story, id: string): boolean => s.talk === 'mum' && !!s.flags.hat && PAST.includes(id);

/** What Paco can say, while he is talking to somebody. */
export function choices(s: Story): Choice[] {
  const who = s.talk;
  if (!who) return [];
  if (who === 'quim' || who === 'dolors') {
    if (who === 'dolors') return [...s.answers.map(id => ({ id, line: `an.${id}` as LineKey })), { id: 'pay', line: 'an.pay' }, ...(s.answers.length < EXCUSES.length ? [{ id: 'um', line: um(s) }] : [])];
    // What he has seen flattened there is nothing more to learn from. And the terrible thing is said in there once, or it would lose its edge.
    return [...s.excuses.filter(e => !s.answers.includes(e)).map(id => ({ id, line: `ex.${id}` as LineKey })), ...(asked(s, 'quim.pay') ? [] : [{ id: 'pay', line: 'an.pay' as const }]), { id: 'bye', line: 'ask.quim.bye' }];
  }
  if (who === 'troll') {
    return retorts(s);
  }
  if (who === 'notes') return notes(s);
  // What he begs it not to do, and it hears that as well. He has two ways of putting each.
  if (who === 'weather') return [...onOrder(s).map(id => ({ id, line: `ask.weather.${id}${times(s, `order.${id}`) % 2 ? 2 : ''}` as LineKey })), { id: 'shout', line: 'ask.weather.shout' }, { id: 'bye', line: 'ask.weather.bye' }];
  // What has flattened one of hers has been said, and she never says the same thing twice in a bout.
  if (who === 'washing') return [...EXCUSES.filter(id => id === s.duel.excuse || !s.duel.song?.includes(id)).map(id => ({ id, line: `an.${id}` as LineKey })), { id: 'pay', line: 'an.pay' }, ...(s.duel.excuse === 'final' ? [] : [{ id: 'how', line: 'ask.washing.how' as const }])];
  // Whoever has sailed before may go straight to the last of it.
  if (who === 'leaving') return ['all', ...(askable(s) ? ['case'] : []), ...(topics(s, 'captain').some(id => id !== 'case') ? ['else'] : []), ...(times(s, 'ended') ? ['last'] : []), 'not'].map(id => ({ id, line: `ask.leaving.${id === 'all' ? saysAll(s) : id}` as LineKey }));
  if (who === 'steeple') return (asked(s, 'steeple.bow') ? ['speak', 'none'] : ['speak', 'bow', 'none']).filter(id => id !== 'speak' || SPEECH.some(w => asked(s, `${w}.speech`))).map(id => ({ id, line: id === 'none' ? 'speech.none' : (`ask.steeple.${id}` as LineKey) }));
  if (who === 'wave') return waves(s).map(id => ({ id, line: `ask.wave.${id}` as LineKey }));
  if (NIGHT_SAYS[who]) return NIGHT_SAYS[who].filter(id => !asked(s, `${who}.${id}`)).map(id => ({ id, line: `ask.${who}.${id}` as LineKey }));
  if (who.startsWith('sure')) return ['yes', 'no'].map(id => ({ id, line: `ask.${who}.${id}` as LineKey }));
  // Nobody leaves in the middle of a form.
  return [...topics(s, who), ...(who.startsWith('form') || who.startsWith('hook') || who === 'steak' || who === 'others' || who === 'bill' ? [] : [...(listed(s, who) ? ['todo'] : []), 'bye'])].map(id => ({ id, line: putAs(s, who, id) }));
}

/** With nothing to say, which can be said in several ways: not the same twice until he has run out of those as well. */
const UM = ['an.um', 'um.1', 'an.um2', 'um.2', 'an.um3', 'um.3', 'an.um4', 'um.4', 'um.5', 'um.6'] as const;
const um = (s: Story): LineKey => UM[(times(s, 'lost') + s.duel.wrong) % UM.length];

const learn = (list: 'excuses' | 'answers', id: Excuse): Beat =>
  change(s => {
    if (!s[list].includes(id)) s[list].push(id);
  });

/** What Quim makes of it, one thing after another. */
const ADVICE = ['duel.bad1', 'duel.bad5', 'duel.bad2', 'duel.bad4', 'duel.bad6', 'duel.bad3', 'duel.bad7'] as const;

/** What he makes of the first few, before the novelty wears off. */
const PLEASED: readonly LineKey[] = ['duel.mine1', 'duel.mine2', 'duel.mine3'];
/** How many of the six that makes, before he has his go. */
const SO_FAR = ['duel.of1', 'duel.of2', 'duel.of3', 'duel.of4', 'duel.of5'] as const;

/**
 * Quim teaches it by winning, in five rounds. Paco gives him an excuse and
 * hears what flattens it, and gets one of Quim's that he has not heard, which
 * is his to try in the next. The last that Quim has he cannot bear to leave
 * unanswered, and flattens himself.
 */
function practise(s: Story, id: string): Beat[] {
  if (id === 'pay') return [...paco('an.pay'), ...say('quim', 'duel.pay'), ask('quim.pay')];
  const mine = id as Excuse;
  const count = s.answers.length + 1;
  const beats = [...paco(`ex.${mine}`), ...say('quim', `an.${mine}`), learn('answers', mine), ...(PLEASED[count - 1] ? paco(PLEASED[count - 1]) : [])];
  const ready = [talk(null), ...say('quim', 'quim.ready')];
  if (count === EXCUSES.length) return [...beats, ...ready];
  const [next, ...more] = EXCUSES.filter(e => !s.excuses.includes(e));
  beats.push(...say('quim', SO_FAR[count - 1]));
  if (!next) return beats;
  beats.push(
    // Whose go it is is said once. In the middle of it he has stopped trying, and Quim has not.
    ...(count === 1 ? say('quim', 'duel.turn') : []),
    ...say('quim', `ex.${next}`), learn('excuses', next), ...(count === 3 || count === 4 ? [] : paco(um(s))), ...say('quim', ADVICE[(s.turn + times(s, 'lost')) % ADVICE.length]),
    ...(times(s, 'lost') && !asked(s, 'duel.tip') ? [...say('quim', 'duel.tip'), ask('duel.tip')] : []), again('lost'), again('glasses')
  );
  if (more.length) return beats;
  beats.push(...say('quim', 'duel.self', `an.${next}`), learn('answers', next));
  return count + 1 === EXCUSES.length ? [...beats, ...ready] : [...beats, ...say('quim', SO_FAR[count])];
}

/** A plate, and what comes to a man over one. It goes on from wherever he had got to. */
export function dishes(s: Story): Beat[] {
  const n = times(s, 'dishes');
  // Whoever has won and never had to wash more than a plate or two is shown the best of it at once.
  if (s.flags.bill && n < 3 && !asked(s, 'sink.man')) return [cue('plates'), ...paco('wash.man'), again('dishes'), ask('sink.man'), ...say('dolors', 'wash.missed')];
  return [
    cue('plates'),
    ...inTurn(s, 'dishes', 'wash.one', 'wash.film', 'wash.fork', 'wash.man', 'wash.dream', 'wash.pan', 'wash.system', 'wash.again'),
    ...(n === 5 ? say('dolors', 'wash.stop') : n === 4 ? [...say('title', 'wash.voice'), ...say('dolors', 'wash.who')] : say('dolors', 'wash.missed'))
  ];
}

/** Which wrong answers get one of her own back, by what was said to him, and which do whatever was said. */
export type Amiss = Partial<Record<Excuse | 'any', readonly Excuse[]>>;
const MISSED: Amiss = {
  wallet: ['granny', 'ferry', 'note'], wee: ['ferry', 'granny'], last: ['ferry'], granny: ['wallet', 'wee', 'note', 'ferry'], note: ['last', 'granny', 'ferry'], ferry: ['last', 'granny']
};
/** The best of those that has not been heard yet, or else what everything else gets. */
export function amiss(s: Story, who: Speaker, family: 'dol.miss' | 'scr.miss', now: string, id: string, table: Amiss, rest: LineKey): Beat[] {
  const own = [now, 'any'].filter(k => table[k as Excuse]?.includes(id as Excuse)).map(k => `${family}.${k}.${id}` as LineKey).find(line => !asked(s, line));
  return own ? [...say(who, own), ask(own)] : say(who, rest);
}
/** What has just been said to him, in a bout. */
export function challenge(s: Story): LineKey | null {
  const { excuse } = s.duel;
  const by = { troll: 'tv', washing: 'av', dolors: 'dex', quim: 'ex' }[s.talk as string];
  if (!excuse || !by) return null;
  if (byEye(s)) return `eye.${excuse}` as LineKey;
  return `${by}.${excuse}${by === 'av' && excuse !== 'final' && asked(s, `av.${excuse}2`) ? 2 : ''}` as LineKey;
}

/** The next of some lines, by how often something has happened. */
const oneMore = (s: Story, what: string, ...lines: LineKey[]): LineKey => lines[times(s, what) % lines.length];

/** Which excuse Dolors has next: all six, round and round. */
const after = (e: Excuse): Excuse => EXCUSES[(EXCUSES.indexOf(e) + 1) % EXCUSES.length];

/** The real thing. Her excuses are her own, and it is the old answers that flatten them, but for the last. */
function battle(s: Story, id: string): Beat[] {
  const now = s.duel.excuse as Excuse | 'final';
  const beats = paco(id === 'um' ? um(s) : (`an.${id}` as LineKey));
  const over = change(x => {
    x.talk = null;
    x.duel = { excuse: null, right: 0, wrong: 0 };
  });
  if (now === 'final') {
    // Nobody can have known, so it costs nothing to be told.
    if (id !== 'pay') return [...beats, ...say('dolors', oneMore(s, 'cold', 'dol.no', 'dol.no2')), ...say('quim', oneMore(s, 'cold', 'dol.prompt', 'dol.prompt2')), again('cold')];
    return [
      ...beats,
      ...say('dolors', 'dol.what'),
      ...paco('dol.again2'),
      cue('gasp'),
      over,
      ...say('dolors', 'dol.beaten'),
      cue('bill'),
      ...say('dolors', 'bill.water', 'bill.polite', 'bill.taste', 'bill.compare'),
      change(x => void (x.count.pulled = 0)), talk('bill')
    ];
  }
  const won = id === now;
  const right = s.duel.right + Number(won);
  const wrong = s.duel.wrong + Number(!won);
  const missed =
    id === 'pay'
      ? times(s, 'early') ? say('dolors', 'dol.pay2') : [...say('dolors', 'dol.pay'), ...say('quim', 'dol.keep'), again('early')]
      : amiss(s, 'dolors', 'dol.miss', now, id, MISSED, oneOf(s, 'dol.miss1', 'dol.miss2'));
  if (wrong >= TO_LOSE) return [...beats, ...missed, ...say('dolors', 'dol.lost'), over, again('glasses'), ...dishes(s)];
  const next = right === TO_WIN - 1 ? 'final' : after(now);
  // The first of them is another one for whoever has been to the sink since.
  const hits = [times(s, 'dishes') ? 'dol.hit4' : 'dol.hit1', 'dol.hit2', 'dol.hit3'] as const;
  return [
    ...beats,
    ...(won ? say('dolors', hits[right - 1]) : missed), ...say('dolors', `dex.${next}`),
    change(x => void (x.duel = { excuse: next, right, wrong }))
  ];
}

/** The bill comes a length at a time, and it is Paco who has the end of it. */
function unrolls(s: Story, id: string): Beat[] {
  const put = paco(`ask.bill.${id}` as LineKey);
  if (id === 'back') return [...put, ask('bill.back'), ...say('dolors', 'tell.bill.back')];
  // It is only on the floor for as long as the page is open.
  const roll = cue('bill');
  if (id === 'more') return [...put, roll, ...say('dolors', 'bill.same', 'bill.donkey', 'bill.bacon'), ...paco('bill.vote'), ...say('dolors', 'bill.one'), again('pulled')];
  return [
    ...put, talk(null), roll,
    // He is proud of it, and says so while it is still being talked of.
    ...say('dolors', 'bill.all', 'bill.speech'), ...say('fernando', 'nobody.speech'), ...say('dolors', 'bill.paid'),
    ...paco('bill.all2'),
    ...say('dolors', 'bill.hat'),
    ...paco('bill.hat2'),
    ...say('dolors', 'bill.steeple'),
    ...paco('bill.why'),
    ...say('dolors', 'bill.bread'),
    flag('bill')
  ];
}

/** Last night as it was, for as long as Fernando has something to say in it. */
function recall(s: Story, night: Night): Beat[] {
  const last = NIGHTS.every(n => n === night || asked(s, `last.${n}`)) && !asked(s, `last.${night}`);
  return [
    change(x => void (x.night = night), 'night'),
    ...say('fernando', `last.${night}`),
    ask(`last.${night}`),
    change(x => void (x.night = null), 'now'),
    ...(last ? [...say('fernando', 'last.all'), ...paco('last.all2')] : [])
  ];
}
/** The questions that somebody answers with a memory, which comes after so many of the lines. */
const REMEMBERED: Record<string, readonly [Night, number]> = {
  'captain.night': ['captain', 1], 'fisher.night': ['fisher', 1], 'hamish.night': ['hamish', 1], 'nuria.night': ['nuria', 1], 'regular.was': ['regular', 1], 'gerald.night': ['gerald', 1]
};

/** What every question gets, for those where it is a matter of who says what. */
const ANSWERS: Record<string, readonly (readonly [Speaker, ...LineKey[]])[]> = {
  'captain.fare': [['captain', 'tell.captain.fare'], ['paco', 'fare.button'], ['captain', 'fare.nice'], ['paco', 'fare.receipt'], ['captain', 'fare.no']],
  'captain.where': [['captain', 'tell.captain.where', 'where.pub']],
  'captain.night': [['captain', 'tell.captain.night'], ['paco', 'night.donkey'], ['captain', 'night.led']],
  'captain.home': [['captain', 'tell.captain.home']],
  'captain.return': [['captain', 'tell.captain.return']],
  'captain.left': [['captain', 'tell.captain.left', 'left.bottle'], ['paco', 'left.where'], ['captain', 'left.far']],
  'captain.luck': [['captain', 'tell.captain.luck'], ['paco', 'luck.what'], ['captain', 'luck.boots'], ['paco', 'luck.you'], ['captain', 'luck.wages', 'luck.secret']],
  'captain.msg': [['captain', 'tell.captain.msg']],
  'fisher.four': [['fisher', 'tell.fisher.four']],
  'fisher.bite': [['fisher', 'tell.fisher.bite', 'bite.boots'], ['paco', 'bite.sorry'], ['fisher', 'bite.fish']],
  'fisher.boots': [['fisher', 'tell.fisher.boots'], ['paco', 'boots.right'], ['fisher', 'boots.all'], ['paco', 'boots.no'], ['fisher', 'boots.trade']],
  'fisher.night': [['fisher', 'tell.fisher.night']],
  'fisher.name': [['fisher', 'tell.fisher.name']],
  'fisher.her': [['fisher', 'tell.fisher.her'], ['paco', 'her.know'], ['fisher', 'her.above', 'her.hook'], ['paco', 'her.why'], ['fisher', 'her.wages', 'her.you']],
  'fisher.ninety': [['fisher', 'tell.fisher.ninety'], ['paco', 'ninety.and'], ['fisher', 'ninety.kettle']],
  'fisher.said': [['fisher', 'tell.fisher.said'], ['paco', 'fsaid.all'], ['fisher', 'fsaid.nice']],
  'fisher.monday': [['fisher', 'tell.fisher.monday']],
  'captain.tea': [['captain', 'tell.captain.tea'], ['paco', 'ctea.what'], ['captain', 'ctea.boots']],
  'captain.coat': [['captain', 'tell.captain.coat'], ['paco', 'ccoat.monday'], ['captain', 'ccoat.me']],
  'mum.paid': [['mum', 'tell.mum.paid'], ['paco', 'mpaid.frame'], ['mum', 'mpaid.you']],
  'mum.danced': [['mum', 'tell.mum.danced'], ['paco', 'mdanced.donkey'], ['mum', 'mdanced.chair']],
  'mum.tea': [['mum', 'tell.mum.tea'], ['paco', 'mtea.years'], ['mum', 'mtea.biscuit']],
  'mum.weekend': [['mum', 'tell.mum.weekend'], ['paco', 'mweekend.unpacked'], ['mum', 'mweekend.you']],
  'mum.glass': [['mum', 'tell.mum.glass'], ['paco', 'mglass.rain'], ['mum', 'mglass.saucer']],
  'mum.calls': [['mum', 'tell.mum.calls'], ['paco', 'mcalls.me'], ['mum', 'mcalls.cooked']],
  'fisher.tea': [['fisher', 'tell.fisher.tea'], ['paco', 'tea.bike'], ['fisher', 'tea.never']],
  'mum.food': [['mum', 'tell.mum.food'], ['paco', 'food.none'], ['mum', 'food.war', 'food.lentil']],
  'mum.money': [['mum', 'tell.mum.money'], ['paco', 'money.party'], ['mum', 'money.war']],
  'mum.casks': [['mum', 'tell.mum.casks'], ['paco', 'casks.know'], ['mum', 'casks.coat']],
  'mum.home': [['mum', 'tell.mum.home', 'home.oil']],
  'mum.boot': [['mum', 'tell.mum.boot'], ['paco', 'mboot.shoe'], ['mum', 'mboot.clean'], ['paco', 'mboot.sea'], ['mum', 'mboot.rinsed']],
  'mum.sliced': [['mum', 'tell.mum.sliced'], ['paco', 'sliced.nothing'], ['mum', 'sliced.knew']],
  'mum.bread': [['mum', 'tell.mum.bread'], ['paco', 'bread.rubbed'], ['mum', 'bread.oil'], ['paco', 'bread.after'], ['mum', 'bread.fine']],
  'mum.church': [['mum', 'tell.mum.church'], ['paco', 'church.hat'], ['mum', 'church.good']],
  'hamish.caber': [['hamish', 'tell.hamish.caber'], ['paco', 'caber.shame'], ['hamish', 'caber.weigh']],
  'hamish.night': [['hamish', 'tell.hamish.night'], ['paco', 'caber.no'], ['hamish', 'caber.crying']],
  'hamish.weighed': [['hamish', 'tell.hamish.weighed'], ['paco', 'weighed.with'], ['hamish', 'weighed.casks']],
  'hamish.landed': [['hamish', 'tell.hamish.landed']],
  'hamish.miss': [['hamish', 'tell.hamish.miss'], ['paco', 'miss.aargh'], ['hamish', 'miss.tune']],
  'hamish.kilt': [['hamish', 'tell.hamish.kilt']],
  'hamish.sport': [['hamish', 'tell.hamish.sport'], ['paco', 'sport.far'], ['hamish', 'sport.straight']],
  'nuria.strike': [['nuria', 'tell.nuria.strike', 'strike.demands']],
  'nuria.gull': [['nuria', 'tell.nuria.gull', 'gull.fish']],
  'nuria.top': [['nuria', 'tell.nuria.top'], ['paco', 'top.scared'], ['nuria', 'top.uncles']],
  'nuria.view': [['nuria', 'tell.nuria.view'], ['paco', 'view.what'], ['nuria', 'view.spot']],
  'nuria.night': [['nuria', 'tell.nuria.night'], ['paco', 'nuria.age'], ['nuria', 'nuria.window']],
  'regular.was': [['quim', 'tell.regular.was', 'was.man'], ['paco', 'was.name'], ['quim', 'was.sang'], ['lawyer', 'was.bar']],
  'regular.forty': [['quim', 'tell.regular.forty'], ['paco', 'forty.work'], ['quim', 'forty.this']],
  'captain.speech': [['captain', 'tell.captain.speech']],
  'fisher.speech': [['fisher', 'tell.fisher.speech']],
  'hamish.speech': [['hamish', 'tell.hamish.speech']],
  'nuria.speech': [['nuria', 'tell.nuria.speech']],
  'regular.speech': [['quim', 'tell.regular.speech']],
  'champion.speech': [['dolors', 'tell.champion.speech']],
  'donkey.jig': [['paco', 'tell.donkey.jig']],
  'donkey.conga': [['paco', 'tell.donkey.conga']],
  'granny.what': [['granny', 'tell.granny.what']],
  'gerald.night': [['gerald', 'tell.gerald.night'], ['paco', 'night.why'], ['gerald', 'night.two'], ['paco', 'night.oh']],
  'gerald.shoe': [['gerald', 'tell.gerald.shoe'], ['paco', 'shoe.back'], ['gerald', 'shoe.form']],
  'captain.insult': [['captain', 'tell.captain.insult'], ['paco', 'insult.captain'], ['captain', 'insult.captain2']],
  'fisher.insult': [['fisher', 'tell.fisher.insult'], ['paco', 'insult.fisher'], ['fisher', 'insult.fisher2']],
  'mum.insult': [['mum', 'tell.mum.insult'], ['paco', 'insult.mum'], ['mum', 'insult.mum2']],
  'mum.shoes': [['mum', 'tell.mum.shoes'], ['paco', 'mshoes.left'], ['mum', 'mshoes.tie']],
  'mum.staying': [['mum', 'tell.mum.staying'], ['paco', 'mstay.here'], ['mum', 'mstay.towels']],
  'mum.angels': [['mum', 'tell.mum.angels'], ['paco', 'mangels.one'], ['mum', 'mangels.two']],
  'mum.ghost': [['mum', 'tell.mum.ghost'], ['paco', 'mghost.two'], ['mum', 'mghost.dead']],
  'mum.plates': [['mum', 'tell.mum.plates'], ['paco', 'mplates.hers'], ['mum', 'mplates.salt']],
  'mum.cask': [['mum', 'tell.mum.cask'], ['paco', 'mcask.good'], ['mum', 'mcask.died']],
  'mum.table': [['mum', 'tell.mum.table'], ['paco', 'mtable.who'], ['mum', 'mtable.all']],
  'mum.troll': [['mum', 'tell.mum.troll'], ['paco', 'mtroll.how'], ['mum', 'mtroll.mother']],
  'mum.steak': [['mum', 'tell.mum.steak'], ['paco', 'msteak.bread'], ['mum', 'msteak.whose']],
  'mum.dishes': [['mum', 'tell.mum.dishes'], ['paco', 'mdishes.all'], ['mum', 'mdishes.who']],
  'hamish.insult': [['hamish', 'tell.hamish.insult', 'insult.hamish']],
  'nuria.insult': [['nuria', 'tell.nuria.insult'], ['paco', 'insult.nuria'], ['nuria', 'insult.nuria2']],
  'regular.insult': [['quim', 'tell.regular.insult'], ['paco', 'insult.quim'], ['quim', 'insult.quim2'], ['crowd', 'tell.granny.half', 'insult.half'], ['quim', 'insult.half2']],
  'champion.insult': [['dolors', 'tell.champion.insult'], ['paco', 'insult.champion'], ['dolors', 'insult.champion2']],
  'granny.insult': [['granny', 'tell.granny.insult', 'insult.granny']],
  'granny.earrings': [['crowd', 'tell.granny.earrings'], ['paco', 'insult.earrings'], ['crowd', 'insult.earrings2']],
  'granny.halo': [['granny', 'tell.granny.halo', 'ghalo.six', 'ghalo.shout'], ['title', 'ghalo.five', 'ghalo.remei', 'ghalo.sixer'], ['granny', 'ghalo.said', 'ghalo.dark']],
  'gerald.insult': [['gerald', 'tell.gerald.insult'], ['paco', 'insult.gerald']],
  'ramon.sign': [['troll', 'tell.ramon.sign']],
  'ramon.goat': [['troll', 'tell.ramon.goat'], ['goat', 'goat.meh']],
  'ramon.call': [['troll', 'tell.ramon.call'], ['paco', 'rcall.know']],
  'ramon.job': [['troll', 'tell.ramon.job'], ['paco', 'rjob.who'], ['troll', 'rjob.you']],
  'angels.share': [['remei', 'tell.angels.share'], ['paco', 'share.two'], ['remei', 'share.each'], ['gordon', 'share.time']],
  'angels.night': [['gordon', 'tell.angels.night'], ['paco', 'anight.empty'], ['gordon', 'anight.well']],
  'angels.first': [['remei', 'tell.angels.first'], ['paco', 'afirst.when'], ['remei', 'afirst.you'], ['paco', 'afirst.now'], ['gordon', 'afirst.said']],
  'angels.job': [['gordon', 'tell.angels.job'], ['remei', 'ajob.nights']],
  'nuria.claim': [['nuria', 'tell.nuria.claim'], ['paco', 'claim.pudding'], ['nuria', 'claim.wages']],
  'nuria.claim2': [['nuria', 'tell.nuria.claim2']],
  'nuria.claim3': [['nuria', 'tell.nuria.claim3'], ['tower', 'claim.pere']],
  'angels.wings': [['remei', 'tell.angels.wings'], ['paco', 'wings.help'], ['remei', 'wings.hung']],
  'angels.sock': [['remei', 'tell.angels.sock'], ['gordon', 'sock.short']],
  'angels.egg': [['remei', 'tell.angels.egg'], ['gordon', 'egg.hat']],
  'angels.halo': [['gordon', 'tell.angels.halo'], ['remei', 'ahalo.table'], ['gordon', 'ahalo.five']],
  'ferran.long': [['ferran', 'tell.ferran.long'], ['paco', 'flong.christmas'], ['ferran', 'flong.said']],
  'ferran.said': [['ferran', 'tell.ferran.said']],
  'ferran.war': [['ferran', 'tell.ferran.war']],
  'ferran.tell': [['ferran', 'tell.ferran.tell'], ['paco', 'ftell.soup'], ['ferran', 'ftell.knew']],
  'avia.first': [['avia', 'tell.avia.first'], ['paco', 'vfirst.but']],
  'avia.second': [['avia', 'tell.avia.second'], ['paco', 'vsecond.but'], ['avia', 'vsecond.there']],
  'avia.which': [['avia', 'tell.avia.which'], ['ferran', 'vwhich.asked']],
  'avia.table': [['avia', 'tell.avia.table'], ['paco', 'vtable.table'], ['avia', 'vtable.cloth', 'vtable.guest']],
  'avia.war': [['avia', 'tell.avia.war']],
  'captain.war': [['captain', 'tell.captain.war']],
  'fisher.war': [['fisher', 'tell.fisher.war']],
  'hamish.war': [['hamish', 'tell.hamish.war']],
  'nuria.war': [['nuria', 'tell.nuria.war']],
  'regular.war': [['quim', 'tell.regular.war']],
  'champion.war': [['dolors', 'tell.champion.war']],
  'granny.war': [['granny', 'tell.granny.war']],
  'gerald.war': [['gerald', 'tell.gerald.war']],
  'champion.party': [['dolors', 'tell.champion.party'], ['paco', 'party.donkey'], ['dolors', 'party.best']]
};

/** More than one way of saying goodbye, turn about, for those whom one says it to all day. */
const OFTEN: readonly Talker[] = ['captain', 'fisher', 'nuria', 'hamish', 'ramon'];
const parts = (s: Story, who: Talker, ...ways: LineKey[]): LineKey => ways[times(s, `byes.${who}`) % ways.length];
/** Whoever has said both twice over only nods, but for now and again. */
const nods = (s: Story, who: Talker): boolean => times(s, `byes.${who}`) > 3 && times(s, `byes.${who}`) % 4 > 0;
/** Whoever has something else to say at the door, now that things have changed. */
const PART_AS: Partial<Record<Talker, (s: Story) => LineKey | false>> = {
  captain: s => times(s, 'byes.captain') === 4 ? 'tell.captain.bye4' : parts(s, 'captain', 'tell.captain.bye', 'tell.captain.bye2', 'tell.captain.bye3'),
  // It is not always the sun that is coming in.
  angels: s => s.weather !== 'sun' && 'tell.angels.bye2',
  ramon: s => parts(s, 'ramon', 'tell.ramon.bye', 'tell.ramon.bye2'),
  fisher: s => parts(s, 'fisher', s.flags.shod ? 'tell.fisher.bye2' : 'tell.fisher.bye', 'tell.fisher.bye3'),
  nuria: s => parts(s, 'nuria', s.flags.fed ? 'tell.nuria.bye2' : 'tell.nuria.bye', 'tell.nuria.bye3'),
  hamish: s => parts(s, 'hamish', s.flags.hat ? 'tell.hamish.bye2' : 'tell.hamish.bye', 'tell.hamish.bye3'),
  champion: s => asked(s, 'step') && 'tell.champion.bye2'
};

/** She has a goodbye for everything he has been through, and one for the end. */
function hangUp(s: Story, put: Beat[]): Beat[] {
  const now = has(s, 'table') ? 'last' : s.flags.sawHouse ? 'bye5' : s.flags.crossed ? 'bye4' : null;
  if (now === 'last' && !asked(s, 'mum.last')) return [...put, ...say('mum', 'tell.mum.last'), ...paco('mlast.four'), ...say('title', 'mlast.quiet'), ...say('mum', 'mlast.too'), ask('mum.last'), talk(null)];
  if (now && !asked(s, `mum.${now}`)) return [...put, talk(null), ...say('mum', `tell.mum.${now}` as LineKey), ask(`mum.${now}`)];
  const n = times(s, 'byes');
  return [...put, talk(null), ...say('mum', (['tell.mum.bye', 'tell.mum.bye2', 'tell.mum.bye3'] as const)[n % 3]), again('byes')];
}

/** Nobody on this island lets somebody else's insult be the best one there. He asks one of them, and then he only has to stand between them and write. */
const RIVALS: Partial<Record<Talker, 'captain' | 'fisher' | 'hamish' | 'nuria' | 'regular' | 'champion'>> = { hamish: 'nuria', nuria: 'hamish', regular: 'champion', champion: 'regular', captain: 'fisher', fisher: 'captain' };
function outdone(s: Story, who: Talker, answer: (topic: string) => Beat[]): Beat[] {
  const rival = RIVALS[who];
  if (!rival || asked(s, `${rival}.insult`) || (s.place === 'harbour' && s.weather !== 'sun' && s.weather !== 'wind')) return [];
  const topic = `${rival}.insult`;
  // Those two are in earshot and have the whole evening: whoever it is bides their time, and the last word of the other's stays the last.
  if (OVERHEARS.includes(rival)) return [];
  // It is one receipt, it has said what it thinks of it, and the one before is on it by now.
  const then = structuredClone(s);
  for (const beat of learns(s, TAUGHT[`${who}.insult`]!)) if ('change' in beat) beat.change(then);
  return [...say(faceOf(rival), `outdo.${rival}`), ask(topic), ...answer(topic), ...learns(then, TAUGHT[topic]!)];
}
const OVERHEARS: readonly Talker[] = ['regular', 'champion'];
/** What either of them has been waiting to say since he asked the other, for the next time he comes over. */
export function bided(s: Story, who: 'regular' | 'champion'): Beat[] {
  const topic = `${who}.insult`;
  if (!asked(s, `${RIVALS[who]!}.insult`) || asked(s, topic)) return [];
  const more = topics({ ...s, asked: [...s.asked, topic] }, who).length > 0;
  return [...say(faceOf(who), `outdo.${who}`), ask(topic), ...told(topic).flat(), ...learns(s, TAUGHT[topic]!), ...(more ? [talk(who)] : [])];
}
const told = (topic: string): Beat[][] => ANSWERS[topic].map(([speaker, ...lines]) => say(speaker, ...lines));

/** Where the war comes up, for whoever is counting. */
const WARS = ['mum.money', 'ferran.war', 'avia.war', ...['captain', 'fisher', 'hamish', 'regular', 'champion', 'granny', 'nuria', 'gerald'].map(who => `${who}.war`)];

export function choose(s: Story, id: string): Beat[] {
  const who = s.talk;
  if (!who || !choices(s).some(c => c.id === id)) return [];
  if (who === 'quim' && id !== 'bye') {
    s.turn++;
    return practise(s, id);
  }
  if (who === 'dolors') {
    s.turn++;
    return battle(s, id);
  }
  if (who === 'troll' || who === 'washing') {
    s.turn++;
    return who === 'troll' ? flyte(s, id) : scrub(s, id);
  }
  if (who === 'notes') return readNote(id);
  if (who.startsWith('sure')) return sure(s, id);
  if (who === 'leaving') return leaving(s, id);
  if (who === 'wave') return waved(s, id);
  if (who === 'bill') return unrolls(s, id);
  if (who === 'steeple') return gestures(s, id);
  if (who.startsWith('hook')) return hooked(s, id);
  if (who === 'steak') return carve(s, id);
  if (who === 'others') return others(s, id);
  if (who === 'captain' && id === 'todo') return todo(s);
  if (NIGHT_SAYS[who]) return nightTalk(s, id);
  const put = paco(choices(s).find(c => c.id === id)!.line);
  if (who === 'weather') return begged(s, put, id);
  if (id === 'bye') return who === 'mum' ? hangUp(s, put) : [...put, talk(null), ...(who === 'tomato' || who === 'message' || who === 'donkey' || nods(s, who) ? [] : say(faceOf(who), PART_AS[who]?.(s) || (`tell.${who}.bye` as LineKey))), ...(OFTEN.includes(who) ? [again(`byes.${who}`)] : []), ...(who === 'champion' ? [asked(s, 'step') ? change(x => void (x.asked = x.asked.filter(a => a !== 'step'))) : ask('step')] : [])];
  const topic = `${who}.${id}`;
  const answer = (from = topic): Beat[] => {
    const [night, after] = REMEMBERED[from] ?? [];
    if (WARS.includes(from)) return [...told(from).flat(), again('war'), ...summed(s, from)];
    return night ? [...told(from).slice(0, after), recall(s, night), ...told(from).slice(after!)].flat() : told(from).flat();
  };
  if (TAUGHT[topic]) return [...put, ask(topic), ...answer(), ...learns(s, TAUGHT[topic]!), ...(id === 'insult' ? outdone(s, who, answer) : [])];
  if (topic === 'ramon.bout') return [...put, ...friendly(s)];
  const up = answered(s, topic, put, answer);
  if (up) return up;
  switch (topic) {
    case 'captain.fare':
      if (has(s, 'button')) break;
      return [...put, ask(topic), ...say('captain', 'tell.captain.fare'), ...paco('fare.domino'), ...say('captain', 'fare.inflation')];
    case 'captain.left':
      if (!has(s, 'list')) break;
      return [...put, ask(topic), ...say('captain', 'tell.captain.left', 'left.bottle'), ...paco('left.crab'), ...say('captain', 'left.gave'), ...paco('left.love'), ...say('captain', 'left.two')];
    case 'mum.food':
      // He knows about the soup once he has seen what there is.
      if (!s.flags.sawPub) break;
      return [...put, ask(topic), ...say('mum', 'tell.mum.food'), ...paco('food.veg'), ...say('mum', 'food.war', 'food.lentil')];
    case 'hamish.night':
      // He has done it by now, and there is no denying it.
      if (!s.flags.hat) break;
      return [...put, ask(topic), ...say('hamish', 'tell.hamish.night2'), ...recall(s, 'hamish')];
    case 'captain.msg':
      return [...put, ...answer(), talk('message')];
    case 'message.day':
    case 'message.freezer':
    case 'message.true':
      return [...put, ...say('captain', `tell.${topic}` as LineKey, 'msg.tea'), ask('told'), ask('captain.msg'), talk('captain')];
    case 'captain.case':
      return [...put, ...remembers()];
    case 'fisher.hinge':
      return [...put, ...lends()];
    case 'regular.one':
      return [...put, ask(topic), ...quimKey()];
    case 'fisher.tea':
      // Whoever tells him while it is raining already has nothing to wait for, and neither has he.
      return [...put, ask(topic), ...answer(), flag('invited'), talk(null), ...(s.weather === 'rain' && s.place === 'harbour' ? [...say('fisher', 'tea.now'), ...stands()] : say('fisher', 'tea.rain'))];
    case 'champion.kiss':
      return [
        ...put, ask(topic), ...say('dolors', 'tell.champion.kiss'), ...paco('kiss.smack'), ...say('dolors', 'kiss.then'), ...paco('kiss.run'),
        flag('kissed'), talk(null), ...say('crowd', 'kiss.always'), cue('door'), ...out(s)
      ];
    case 'champion.dance':
      return [
        ...put, ask(topic), ...say('dolors', 'tell.champion.dance'),
        change(x => void (x.dance = 'dolors'), 'dance'),
        ...say('dolors', 'waltz.hum'), ...say('lawyer', 'waltz.law'), ...say('granny', 'waltz.mine'),
        ...say('dolors', s.flags.waltz ? 'waltz.led' : 'waltz.led2'), ...paco(s.flags.waltz ? 'waltz.best' : 'waltz.best2'), ...say('dolors', 'waltz.alone'),
        ...recall(s, 'champion'),
        ...say('fernando', 'waltz.sorry'),
        change(x => void (x.dance = null)), flag('danced'), talk(null),
        ...say('dolors', 'waltz.back')
      ];
    case 'donkey.waltz':
      return [
        ...put, change(x => void (x.dance = 'donkey'), 'dance'), ...paco('dance.four', 'dance.led', s.flags.danced ? 'dance.steps2' : 'dance.steps'),
        change(x => void (x.dance = null)), flag('waltz'), talk(null), cue('bray'), ...say('donkey', 'donkey.says')
      ];
    case 'granny.free':
      return [...put, ...say('granny', 'tell.granny.free'), flag('gerald'), talk(null), ...say('gerald', 'ger.lunch')];
    case 'gerald.form':
      return [...put, ...say('gerald', 'tell.gerald.form'), talk('form1')];
    case 'form1.yes':
    case 'form1.no':
    case 'form1.much':
      return [...put, ...say('gerald', `tell.${topic}` as LineKey, 'form.two'), talk('form2')];
    case 'form2.all':
    case 'form2.none':
    case 'form2.five':
      return [...put, ...say('gerald', `tell.${topic}` as LineKey, 'form.three'), talk('form3')];
    case 'form3.zip':
    case 'form3.aye':
    case 'form3.bollard':
      return [...put, ...say('gerald', `tell.${topic}` as LineKey, 'form.shoe'), gain('shoe'), flag('shod'), talk(null), ask('gerald.form'), ...paco('shoe.on'), lose('shoe')];
    case 'hamish.throw':
      return throwMe(s);
    case 'hamish.harbour':
    case 'hamish.beach':
    case 'hamish.hill': {
      const [there, ...news] = goTo(s, id as 'harbour' | 'beach' | 'hill');
      return [
        ...put, talk(null), ...(times(s, 'hup') ? [] : say('hamish', 'hup.delivery')), ...say('hamish', (['throw.hup2', 'throw.hup3', 'throw.hup'] as const)[times(s, 'flights')] ?? 'throw.hup4'), cue('throw'), again('flown'), again('flights'),
        there, ...(id === 'hill' ? caught(s) : brisk(s) ? [again('hup')] : inTurn(s, 'hup', ...(id === 'beach' ? HUP_BEACH : HUP_HARBOUR))), ...news
      ];
    }
    case 'tomato.rub':
      return [
        ...put, talk(null), ...oneTomato(s),
        // A loaf does for two.
        ...(times(s, 'rubbed') % 2 ? [lose('bread')] : []),
        gain('rubbed'), ...paco(...(times(s, 'rubbed') ? (['rub.again'] as const) : (['rub.done', 'rub.half'] as const))), again('rubbed')
      ];
    case 'tomato.slice':
      return [
        ...put, talk(null), cue('gasp'), ...say('title', 'slice.silence'),
        ...(s.place === 'square' ? [...say('nuria', 'slice.nuria'), ...paco('slice.panic'), ...say('nuria', 'slice.uncle')] : s.place === 'butcher' ? say('dolors', 'slice.butcher') : s.place === 'shop' ? say('gerald', 'slice.gerald') : paco(s.place === 'pub' ? 'slice.alone' : 'slice.gulls')),
        ...oneTomato(s), again('sliced'), ...paco(times(s, 'spare') ? 'slice.spare' : 'slice.eat')
      ];
  }
  return [...put, ask(topic), ...answer()];
}

/** After three of them it is a way of getting about, and nobody makes a speech at a bus stop. */
const brisk = (s: Story): boolean => times(s, 'flights') >= 3;
/** What he makes of it when he gets there: his feet know the steps as well as anybody's by now. */
const HUP_HARBOUR = ['hup.steps', 'hup.quicker', 'hup.gulls'] as const;
const HUP_BEACH = ['hup.sand', 'hup.quicker', 'hup.gulls'] as const;
/** Over the hill there is somebody with the arms for it, who has only ever had things thrown AT him. */
function caught(s: Story): Beat[] {
  const down: Beat[] = [cue('putDown'), again('hup')];
  if (times(s, 'caught')) return [cue('caught'), again('caught'), ...(brisk(s) && times(s, 'caught') > 2 ? [] : say('troll', times(s, 'caught') % 2 ? 'hup.wave' : 'hup.spot')), ...down];
  return [
    cue('caught'), again('caught'), ...say('troll', 'hup.mine'), ...paco('hup.bride'), ...say('troll', 'hup.thrown'), ...paco('hup.keep'), ...say('troll', 'hup.minute'), ...say('goat', 'goat.meh'),
    ...down, ...say('title', 'hup.score')
  ];
}

/** They have called for a speech, and he has both his hands full of a church. */
function gestures(s: Story, id: string): Beat[] {
  if (id === 'bow') return [...paco('ask.steeple.bow'), ask('steeple.bow'), ...say('nuria', 'tell.steeple.bow')];
  return [...(id === 'none' ? paco('speech.none') : [...paco('ask.steeple.speak'), ...speech(s)]), talk(null), ...afterwards(s)];
}

/** The speech again, as much of it as he has been told of. The rest is anybody's guess. */
function speech(s: Story): Beat[] {
  const SAID: Record<(typeof SPEECH)[number], LineKey> = { captain: 'speech.way', regular: 'speech.wallet', fisher: 'speech.name', hamish: 'speech.tree', nuria: 'speech.tax', champion: 'speech.same' };
  const heard = SPEECH.filter(who => asked(s, `${who}.speech`));
  return [
    ...heard.flatMap(who => paco(SAID[who])),
    ...(heard.length < 3 ? [] : say('title', 'speech.quiet')),
    cue('cheer'),
    ...say('crowd', heard.length === SPEECH.length ? 'speech.word' : 'speech.short'),
    ...paco('speech.who'),
    ...say('fernando', 'speech.hat')
  ];
}

/** Being a caber: the weather, the tower, the paperwork and the tenant all have to agree. */
export function throwMe(s: Story): Beat[] {
  const put = paco('ask.hamish.throw');
  const hang = talk(null);
  if (s.flags.hat) return say('hamish', 'throw.done');
  if (!knowsHat(s)) return [...paco('throw.list'), ...say('hamish', 'throw.deal', 'throw.whither'), ...paco('throw.later'), flag('agreed')];
  if (!has(s, 'list')) return [...put, ...say('hamish', 'throw.writing', 'throw.incident')];
  const signed = s.flags.agreed ? [] : [...say('hamish', 'throw.written'), ...paco('throw.list'), ...say('hamish', 'throw.deal'), flag('agreed')];
  if (!s.flags.fed) {
    if (asked(s, 'throw.nuria')) return [...put, ...signed, ...say('hamish', 'throw.nuria2')];
    return [...put, ...signed, ...say('hamish', 'throw.catch'), ...say('tower', 'throw.nuria'), ask('throw.nuria')];
  }
  if (s.weather === 'fog' || s.weather === 'rain') {
    const why = `throw.${s.weather}` as const;
    return [...put, ...signed, ...say('hamish', asked(s, why) ? 'throw.wait' : why), ask(why)];
  }
  if (s.weather === 'sun') {
    const n = times(s, 'splash');
    const wet: Beat[] =
      n === 0
        ? [...(s.flags.pound ? paco('throw.wet2') : [...paco('throw.wet'), gain('pound'), flag('pound')]), ...say('nuria', 'throw.two'), ...say('hamish', 'throw.wind')]
        : n === 1
          ? [...paco('throw.wet2'), ...say('nuria', 'throw.three'), ...say('hamish', 'throw.wind')]
          : [...paco('throw.wet3'), ...say('hamish', n % 2 ? 'throw.wait' : 'throw.habit')];
    return [...put, ...signed, hang, ...say('hamish', 'throw.hup'), cue('short'), again('splash'), again('flown'), ...wet];
  }
  if (!s.flags.gullGone) {
    return [...put, ...signed, hang, ...say('hamish', 'throw.hup'), cue('throw'), again('flown'), ...say('gull', 'gull.says'), cue('short'), ...paco('throw.tenant'), ...say('nuria', 'throw.five')];
  }
  return [
    ...put, ...signed, hang,
    ...(s.flags.band ? say('piper', 'throw.fanfare') : []),
    ...say('hamish', 'throw.hup'),
    cue('throw'), again('flown'),
    ...paco('hat.got'),
    ...say('nuria', s.flags.shod ? 'hat.ten' : 'hat.nine'),
    ...say('crowd', 'hat.crowd'),
    ...paco('hat.yes'),
    ...say('nuria', 'hat.answered'),
    ...paco('hat.polite'),
    // Only the weather has ever got it right.
    ...(asked(s, 'named') ? [...say('title', 'hat.wind'), ...paco('hat.wind2')] : []),
    flag('hat', 'hat'),
    ...paco('hat.inside'),
    flag('pancetta', 'pancetta'),
    ...paco('hat.pancetta', 'hat.idiot', 'hat.receipt', 'hat.given'),
    ...(s.flags.paid && s.flags.kissed && s.flags.agreed ? [...paco('hat.five'), ...say('fernando', 'hat.five2')] : []),
    ...say('crowd', 'speech.call'), talk('steeple')
  ];
}

/** And down again, with what was in the hat. */
function afterwards(s: Story): Beat[] {
  return [
    ...(s.flags.courted ? say('title', 'hat.tea') : []),
    ...say('hamish', 'hat.down'),
    ...paco('hat.how'),
    ...say('nuria', 'hat.fell'),
    ...say('tower', 'hat.using'),
    ...meanwhile(s, ...say('dog', 'mean.sniff'), ...say('avia', 'mean.what'), ...say('ferran', 'mean.pancetta'), ...say('avia', 'mean.table')),
    gain('pancetta'),
    cue('interval'),
    ...comeDown(s)
  ];
}

