/** Conversations: what he can say to whom, what it gets him, and the island's one sport. */
import {
  EXCUSES, again, ask, asked, change, cue, flag, gain, has, inTurn, lose, oneOf, paco, say, talk, times,
  type Beat, type Excuse, type Speaker, type Story, type Talker
} from './beats';
import type { LineKey } from './lines/en';
import { meanwhile, out } from './ways';

/** How many Dolors has to be beaten by, and how many she can win first. */
export const TO_WIN = 4;
export const TO_LOSE = 2;

/** Who a conversation is with, where it is not who it is called after. */
const FACE: Partial<Record<Talker, Speaker>> = { regular: 'quim', champion: 'dolors', message: 'captain' };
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

/** What there is still to ask somebody, as things stand. */
function topics(s: Story, who: Talker): string[] {
  const all: Partial<Record<Talker, (string | false | undefined)[]>> = {
    captain: ['fare', 'where', 'night', 'left', 'home', has(s, 'boot') && 'luck', asked(s, 'fisher.her') && !s.flags.invited && 'msg'],
    fisher: ['bite', 'boots', 'night', 'name', asked(s, 'captain.luck') && 'her', asked(s, 'told') && 'tea'],
    mum: ['food', 'money', 'casks', 'home', has(s, 'boot') && 'boot', times(s, 'sliced') > 0 && 'sliced', (has(s, 'rubbed') || has(s, 'sandwich') || s.flags.fed) && 'bread', s.flags.bill && 'church'],
    hamish: ['caber', 'night', 'kilt', 'sport'],
    nuria: s.flags.fed ? ['top', 'view', 'night'] : ['strike', 'gull', 'top', 'night'],
    tomato: ['rub', 'slice'],
    regular: ['was', 'forty'],
    champion: ['kiss', 'party'],
    message: ['day', 'freezer', 'true']
  };
  return [...(all[who] ?? []).filter((id): id is string => !!id && !asked(s, `${who}.${id}`)), ...(who === 'hamish' && knowsHat(s) ? ['throw'] : [])];
}

/** Opens a conversation, unless there is nothing left to say, which is said in a line. */
export function chat(s: Story, who: Talker, hello: LineKey, idle: LineKey): Beat[] {
  return topics(s, who).length ? [...say(faceOf(who), hello), talk(who)] : say(faceOf(who), idle);
}

/** What Paco can say, while he is talking to somebody. */
export function choices(s: Story): Choice[] {
  const who = s.talk;
  if (!who) return [];
  if (who === 'quim' || who === 'dolors') {
    if (s.duel.excuse) {
      return [...s.answers.map(id => ({ id, line: `an.${id}` as LineKey })), { id: 'pay', line: 'an.pay' }, { id: 'um', line: 'an.um' }];
    }
    return [...s.excuses.map(id => ({ id, line: `ex.${id}` as LineKey })), { id: 'bye', line: 'ask.quim.bye' }];
  }
  return [...topics(s, who), 'bye'].map(id => ({ id, line: `ask.${who}.${id}` as LineKey }));
}

const learn = (list: 'excuses' | 'answers', id: Excuse): Beat =>
  change(s => {
    if (!s[list].includes(id)) s[list].push(id);
  });

/** Quim teaches it by winning. He goes first with the ones Paco has not heard. */
function practise(s: Story, id: string): Beat[] {
  if (!s.duel.excuse) {
    const mine = id as Excuse;
    const fresh = !s.answers.includes(mine);
    const open = EXCUSES.filter(e => !s.answers.includes(e) && e !== mine);
    const next = EXCUSES.find(e => !s.excuses.includes(e)) ?? (open.length ? open[s.turn % open.length] : EXCUSES[s.turn % EXCUSES.length]);
    const beats = [...paco(`ex.${mine}`), ...say('quim', `an.${mine}`), ...(fresh ? [learn('answers', mine), ...paco(oneOf(s, 'duel.mine1', 'duel.mine2', 'duel.mine3'))] : [])];
    if (fresh && s.answers.length === EXCUSES.length - 1) return [...beats, talk(null), ...say('quim', 'quim.ready')];
    return [...beats, ...say('quim', 'duel.turn', `ex.${next}`), learn('excuses', next), change(x => void (x.duel.excuse = next))];
  }
  return [
    ...paco(`an.${id}` as LineKey),
    ...say('quim', id === s.duel.excuse ? oneOf(s, 'duel.good1', 'duel.good2', 'duel.good3') : id === 'pay' ? 'duel.pay' : oneOf(s, 'duel.bad1', 'duel.bad2', 'duel.bad3')),
    change(x => void (x.duel.excuse = null))
  ];
}

/** A plate, and what comes to a man over one. It goes on from wherever he had got to. */
export function dishes(s: Story): Beat[] {
  const n = times(s, 'dishes');
  return [
    cue('plates'),
    ...inTurn(s, 'dishes', 'wash.one', 'wash.dream', 'wash.film', 'wash.fork', 'wash.pan', 'wash.man', 'wash.system', 'wash.again'),
    ...(n === 6 ? [...say('title', 'wash.voice'), ...say('dolors', 'wash.who')] : say('dolors', 'wash.missed'))
  ];
}

/** Which excuse Dolors has next: all six, round and round. */
const after = (e: Excuse): Excuse => EXCUSES[(EXCUSES.indexOf(e) + 1) % EXCUSES.length];

/** The real thing. Her excuses are her own, and it is the old answers that flatten them, but for the last. */
function battle(s: Story, id: string): Beat[] {
  const now = s.duel.excuse!;
  const beats = paco(`an.${id}` as LineKey);
  const over = change(x => {
    x.talk = null;
    x.duel = { excuse: null, right: 0, wrong: 0 };
  });
  if (now === 'final') {
    // Nobody can have known, so it costs nothing to be told.
    if (id !== 'pay') return [...beats, ...say('dolors', 'dol.no'), ...say('quim', 'dol.prompt')];
    return [
      ...beats,
      ...say('dolors', 'dol.what'),
      ...paco('dol.again2'),
      cue('gasp'),
      over,
      ...say('dolors', 'dol.beaten'),
      cue('bill'),
      ...say('dolors', 'bill.water', 'bill.polite', 'bill.taste', 'bill.compare', 'bill.same', 'bill.donkey', 'bill.bacon'),
      ...paco('bill.vote'),
      ...say('dolors', 'bill.one'),
      ...say('dolors', 'bill.all', 'bill.speech', 'bill.paid'),
      ...paco('bill.all2'),
      ...say('dolors', 'bill.hat'),
      ...paco('bill.hat2'),
      ...say('dolors', 'bill.steeple', 'bill.bread'),
      ...say('fernando', 'nobody.speech'),
      flag('bill')
    ];
  }
  const won = id === now;
  const right = s.duel.right + Number(won);
  const wrong = s.duel.wrong + Number(!won);
  if (wrong >= TO_LOSE) return [...beats, over, ...say('dolors', id === 'pay' ? 'dol.pay' : 'dol.lost'), ...dishes(s)];
  const next = right === TO_WIN - 1 ? 'final' : after(now);
  const hits = ['dol.hit1', 'dol.hit2', 'dol.hit3'] as const;
  return [
    ...beats,
    ...say('dolors', won ? hits[right - 1] : id === 'pay' ? 'dol.pay' : oneOf(s, 'dol.miss1', 'dol.miss2'), `dex.${next}`),
    change(x => void (x.duel = { excuse: next, right, wrong }))
  ];
}

/** What every question gets, for those where it is a matter of who says what. */
const ANSWERS: Record<string, readonly (readonly [Speaker, ...LineKey[]])[]> = {
  'captain.fare': [['captain', 'tell.captain.fare'], ['paco', 'fare.button'], ['captain', 'fare.nice'], ['paco', 'fare.receipt'], ['captain', 'fare.no']],
  'captain.where': [['captain', 'tell.captain.where', 'where.pub']],
  'captain.night': [['captain', 'tell.captain.night'], ['paco', 'night.donkey'], ['captain', 'night.led']],
  'captain.home': [['captain', 'tell.captain.home']],
  'captain.left': [['captain', 'tell.captain.left', 'left.bottle'], ['paco', 'left.where'], ['captain', 'left.far']],
  'captain.luck': [['captain', 'tell.captain.luck'], ['paco', 'luck.what'], ['captain', 'luck.boots'], ['paco', 'luck.you'], ['captain', 'luck.wages', 'luck.secret']],
  'captain.msg': [['captain', 'tell.captain.msg']],
  'fisher.bite': [['fisher', 'tell.fisher.bite', 'bite.boots'], ['paco', 'bite.sorry'], ['fisher', 'bite.fish']],
  'fisher.boots': [['fisher', 'tell.fisher.boots'], ['paco', 'boots.right'], ['fisher', 'boots.all'], ['paco', 'boots.no'], ['fisher', 'boots.trade']],
  'fisher.night': [['fisher', 'tell.fisher.night']],
  'fisher.name': [['fisher', 'tell.fisher.name']],
  'fisher.her': [['fisher', 'tell.fisher.her'], ['paco', 'her.know'], ['fisher', 'her.above', 'her.hook'], ['paco', 'her.why'], ['fisher', 'her.wages', 'her.you']],
  'fisher.tea': [['fisher', 'tell.fisher.tea'], ['paco', 'tea.bike'], ['fisher', 'tea.never']],
  'mum.food': [['mum', 'tell.mum.food'], ['paco', 'food.veg'], ['mum', 'food.war', 'food.lentil']],
  'mum.money': [['mum', 'tell.mum.money'], ['paco', 'money.party'], ['mum', 'money.war']],
  'mum.casks': [['mum', 'tell.mum.casks'], ['paco', 'casks.know'], ['mum', 'casks.coat']],
  'mum.home': [['mum', 'tell.mum.home', 'home.oil']],
  'mum.boot': [['mum', 'tell.mum.boot'], ['paco', 'mboot.shoe'], ['mum', 'mboot.clean'], ['paco', 'mboot.sea'], ['mum', 'mboot.rinsed']],
  'mum.sliced': [['mum', 'tell.mum.sliced'], ['paco', 'sliced.nothing'], ['mum', 'sliced.knew']],
  'mum.bread': [['mum', 'tell.mum.bread'], ['paco', 'bread.rubbed'], ['mum', 'bread.oil'], ['paco', 'bread.after'], ['mum', 'bread.fine']],
  'mum.church': [['mum', 'tell.mum.church'], ['paco', 'church.hat'], ['mum', 'church.good']],
  'hamish.caber': [['hamish', 'tell.hamish.caber'], ['paco', 'caber.shame'], ['hamish', 'caber.weigh']],
  'hamish.night': [['hamish', 'tell.hamish.night'], ['paco', 'caber.no'], ['hamish', 'caber.crying']],
  'hamish.kilt': [['hamish', 'tell.hamish.kilt']],
  'hamish.sport': [['hamish', 'tell.hamish.sport'], ['paco', 'sport.far'], ['hamish', 'sport.straight']],
  'nuria.strike': [['nuria', 'tell.nuria.strike', 'strike.demands']],
  'nuria.gull': [['nuria', 'tell.nuria.gull', 'gull.fish']],
  'nuria.top': [['nuria', 'tell.nuria.top'], ['paco', 'top.scared'], ['nuria', 'top.uncles']],
  'nuria.view': [['nuria', 'tell.nuria.view'], ['paco', 'view.what'], ['nuria', 'view.spot']],
  'nuria.night': [['nuria', 'tell.nuria.night'], ['paco', 'nuria.age'], ['nuria', 'nuria.window']],
  'regular.was': [['quim', 'tell.regular.was', 'was.man'], ['paco', 'was.name'], ['quim', 'was.sang'], ['lawyer', 'was.bar']],
  'regular.forty': [['quim', 'tell.regular.forty'], ['paco', 'forty.work'], ['quim', 'forty.this']],
  'champion.party': [['dolors', 'tell.champion.party'], ['paco', 'party.donkey'], ['dolors', 'party.best']]
};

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
  const put = paco(`ask.${who}.${id}` as LineKey);
  if (id === 'bye') return [...put, talk(null), ...(who === 'tomato' || who === 'message' ? [] : say(faceOf(who), `tell.${who}.bye`))];
  const topic = `${who}.${id}`;
  const answer = (from = topic): Beat[] => ANSWERS[from].flatMap(([speaker, ...lines]) => say(speaker, ...lines));
  switch (topic) {
    case 'captain.fare':
      if (has(s, 'button')) break;
      return [...put, ask(topic), ...say('captain', 'tell.captain.fare'), ...paco('fare.domino'), ...say('captain', 'fare.inflation')];
    case 'captain.left':
      if (!has(s, 'list')) break;
      return [...put, ask(topic), ...say('captain', 'tell.captain.left', 'left.bottle'), ...paco('left.crab'), ...say('captain', 'left.gave'), ...paco('left.love'), ...say('captain', 'left.two')];
    case 'captain.msg':
      return [...put, ...answer(), talk('message')];
    case 'message.day':
    case 'message.freezer':
    case 'message.true':
      return [...put, ...say('captain', `tell.${topic}` as LineKey, 'msg.tea'), ask('told'), ask('captain.msg'), talk('captain')];
    case 'fisher.tea':
      return [...put, ask(topic), ...answer(), flag('invited'), talk(null), ...say('fisher', 'tea.rain')];
    case 'champion.kiss':
      return [
        ...put, ask(topic), ...say('dolors', 'tell.champion.kiss'), ...paco('kiss.smack'), ...say('dolors', 'kiss.then'), ...paco('kiss.run'),
        flag('kissed'), talk(null), cue('door'), ...out(s), ...say('crowd', 'kiss.always')
      ];
    case 'hamish.throw':
      return throwMe(s);
    case 'tomato.rub':
      return [...put, talk(null), lose('tomato'), lose('bread'), gain('rubbed'), ...paco(times(s, 'rubbed') ? 'rub.again' : 'rub.done'), again('rubbed')];
    case 'tomato.slice':
      return [
        ...put, talk(null), cue('gasp'), ...say('title', 'slice.silence'),
        ...(s.place === 'square' ? [...say('nuria', 'slice.nuria'), ...paco('slice.panic'), ...say('nuria', 'slice.uncle')] : paco(s.place === 'pub' ? 'slice.alone' : 'slice.gulls')),
        lose('tomato'), again('sliced'), ...paco('slice.eat')
      ];
  }
  return [...put, ask(topic), ...answer()];
}

/** Being a caber: the weather, the tower, the paperwork and the tenant all have to agree. */
export function throwMe(s: Story): Beat[] {
  const put = paco('ask.hamish.throw');
  const hang = talk(null);
  if (!knowsHat(s)) return [...paco('throw.list'), ...say('hamish', 'throw.deal', 'throw.whither'), ...paco('throw.later'), flag('agreed')];
  if (!has(s, 'list')) return [...put, ...say('hamish', 'throw.writing', 'throw.incident')];
  const signed = s.flags.agreed ? [] : [...say('hamish', 'throw.writing'), ...paco('throw.list'), ...say('hamish', 'throw.deal'), flag('agreed')];
  if (!s.flags.fed) return [...put, ...signed, ...say('hamish', 'throw.catch'), ...say('tower', 'throw.nuria')];
  if (s.weather === 'fog') return [...put, ...signed, ...say('hamish', 'throw.fog')];
  if (s.weather === 'rain') return [...put, ...signed, ...say('hamish', 'throw.rain')];
  if (s.weather === 'sun') {
    const n = times(s, 'splash');
    const wet: Beat[] =
      n === 0
        ? [...(s.flags.pound ? paco('throw.wet2') : [...paco('throw.wet'), gain('pound'), flag('pound')]), ...say('nuria', 'throw.two'), ...say('hamish', 'throw.wind')]
        : n === 1
          ? [...paco('throw.wet2'), ...say('nuria', 'throw.three'), ...say('hamish', 'throw.wind')]
          : [...paco('throw.wet3'), ...say('hamish', 'throw.habit')];
    return [...put, ...signed, hang, ...say('hamish', 'throw.hup'), cue('short'), again('splash'), ...wet];
  }
  if (!s.flags.gullGone) {
    return [...put, ...signed, hang, ...say('hamish', 'throw.hup'), cue('throw'), ...say('gull', 'gull.says'), cue('short'), ...paco('throw.tenant'), ...say('nuria', 'throw.five')];
  }
  return [
    ...put, ...signed, hang,
    ...say('hamish', 'throw.hup'),
    cue('throw'),
    ...paco('hat.got'),
    ...say('nuria', 'hat.nine'),
    ...say('crowd', 'hat.crowd'),
    ...paco('hat.yes'),
    ...say('nuria', 'hat.answered'),
    ...paco('hat.polite'),
    flag('hat', 'hat'),
    ...paco('hat.fits', 'hat.inside'),
    flag('pancetta', 'pancetta'),
    ...paco('hat.pancetta', 'hat.idiot', 'hat.receipt', 'hat.given'),
    ...say('hamish', 'hat.down'),
    ...paco('hat.how'),
    ...say('nuria', 'hat.fell'),
    ...say('tower', 'hat.using'),
    ...meanwhile(...say('dog', 'mean.sniff'), ...say('avia', 'mean.what'), ...say('ferran', 'mean.pancetta'), ...say('avia', 'mean.table')),
    flag('done'),
    cue('end')
  ];
}

