import { ITEMS, type Item, type Speaker, type Story, type Talker } from './beats';
import type { Pose } from './figure';
import { meantFor } from './gaze';
import type { LineKey } from './lines/en';
import { headIn } from './places';

/**
 * What Paco does with himself while something is said. The poses are drawn in
 * `paco.ts`; which of them goes with which line is decided here and nowhere else.
 *
 * A scene of its own asks for one by name:
 * `drawPaco(ctx, x, y, { ...f.paco, act: 'wince' })`, or `{ act: 'give', held: 'tomato' }`.
 */
/**
 * Lines with something to see in them, and for how many seconds there is. The
 * arrow that asks to go on keeps out of it until then; a click never waits.
 */
export const PLAYS: Partial<Record<LineKey, number>> = {
  'water.slip': 1.6, 'water.back': 2, 'water.drip': 2.8, 'glass.takes': 2, 'glass.drinks': 2.6, 'glass.phone': 1.6, 'glass.turn': 1.2, 'lions.cough': 2,
  'cow.leaves': 2.4, 'tip.case': 4.6, 'sail.looks': 12.8, 'sail.arm': 5, 'sail.knock': 2.3, 'air.faints': 3.4, 'pack.bell': 3.4, 'sink.cloth': 2.6, 'sink.pause': 3.4, 'scarf.keep': 1.8, 'air.pays': 3.2, 'sail.pause': 3.4, 'tue.ten': 1.9, 'crumb.choir': 3.2, 'cut.plate': 2.6, 'drink.pause': 3.2, 'cut.hamish': 3.2, 'drink.cross': 2.7, 'tro.sorry3': 1.6, 'sure.three': 1.2, 'bye.lawyer': 2.4, 'bye.gerald': 1.6
};

export const ACTS = [
  /** Hands on the barrels. */
  'rest',
  /** One open hand that goes up and down. */
  'talk',
  /** An arm out with something in it, and an arm out for something. */
  'give', 'receive',
  /** What he has in his hand, held up to be looked at. */
  'inspect',
  /** Back on his heels, both hands up. */
  'recoil',
  'point',
  /** Both palms up. */
  'shrug',
  /** At the sky: with his face alone, with a fist, and with a hand over his eyes for something a long way off. */
  'lookUp', 'shakeFist', 'shadeEyes',
  'scratchHead', 'handOnHeart',
  /** Both fists in the air. */
  'triumph',
  /** Leaning in, a hand beside his mouth. */
  'whisper',
  /** Eyes shut, a hand on his head. */
  'wince',
  'handsOnHips', 'armsFolded',
  /** Both hands at work on what he is saying. */
  'explain',
  /** A hand on his chin. */
  'think',
  /** For the bridge, where being rude is done with the whole body: a plate on his fingers, a bundle to be rocked, something being
   *  made out of something, a wee black book, a nose held, both lapels, a kiss blown, and a hand behind his ear. */
  'serves', 'dandles', 'kneads', 'reads', 'pinches', 'lapels', 'kisses', 'hears',
  /** How flat a head is, geese, something in wool, a ring, down with a bridge, and what a tide does when it has seen enough. */
  'measures', 'flaps', 'knits', 'proposes', 'downs', 'ebbs',
  /** A very small glass going down, and having gone. */
  'gulps', 'frazzled'
] as const;
export type Act = (typeof ACTS)[number];

const list = (keys: string): string[] => keys.trim().split(/\s+/);

/** Lines that ask for a pose of their own, by the pose. A line that is not here has one from its family. */
const CUED: Partial<Record<Act, string[]>> = {
  hears: list(`cv.wait`),
  kisses: list(`cv.enough`),
  serves: list(`cv.plate`),
  dandles: list(`cv.born`),
  kneads: list(`cv.school`),
  reads: list(`cv.sorry2`),
  pinches: list(`cv.boot`),
  lapels: list(`cv.legal`),
  measures: list(`cv.hat`),
  flaps: list(`cv.string`),
  knits: list(`cv.head`),
  proposes: list(`cv.clock`),
  downs: list(`cv.town`),
  ebbs: list(`cv.door`),
  frazzled: list(`drink.petrol`),
  wince: list(`use.hook open.head open.whisky taste.verdict moan.sun3 moan.pipes duel.mine2 use.trumpet use.trumpet2 use.trumpet3 take.trumpet2 item.trumpet.look throw.wet3 look.pipes make.casks night.donkey talk.gullQuay2 slice.panic
    moan.up moan.booth moan.menu ask.quim.bye moan.donkey item.boot.look plate.good plate.full2 pud.3 war.the`),
  recoil: list(`water.hand glass.tap crumb.who air.nine burn.1 moan.gate wake.wings share.two anight.empty look.angelsUp open.hate cow.gone look.cow3 look.tin take.thistle take.thistle2 take.bottle take.eggs give.gullTin turned.wind take.cow door.why mum.fine caber.no moan.ham look.pots throw.tenant
    make.first nobody.who slice.gulls promise.caber ask.captain.night wash.man luck.you hat.yes hat.polite look.lawyer show.gull.any1 use.tomato her.know cap.empty nuria.age make.fishy
    show.fire.any1 use.oil take.pots moan.till lure.veg moan.tomatoes turned.rain2 moan.lawyer night.oh sail.home plate.window house.question war.which`),
  point: list(`ask.others.hamish ask.others.dolors ask.others.granny ask.others.lawyer ask.others.quim air.first air.butcher veg.now shut.hams troll.sign burn.2 burn.3 cv.coat cv.undone lesson.tower mumcall.foryou moan.troll look2.signpost still.what look.rack look.patchFull hook.back look.hook look.path look.wind look.boots look.door look.captain look.fisher look.hill look.prints look.stall look.quim look.cow talk.gull moan.full moan.gull moan.portrait look.donkey look.tower2
    path.cow moan.crab an.wee an.wallet an.ferry ask.gerald.shoe talk.bollard feed.short lure.here talk.gullHat ask.hamish.throw look.shop look.crab look.rules look.sign look.poster look2.stall look2.wreck
    ask.captain.where ask.champion.dance dance.led ask.nuria.gull moan.cat ask.regular.was slice.alone look.shopOpen look.tenantWind look.sofa take.towelCow look.tally`),
  shrug: list(`fill.wind use.glass case.way whole.asking hide.see burn.4 troll.rude cv.sorry cv.sorry3 an.um2 an.um3 take.flock hook.back2 angels.asleep hook.light halo.smell open.two open.shoe look.sea look.empty cap.casks casks.know mboot.shoe bite.sorry no.use1 no.give1 no.moan2 no.with3 use.wreck ask.fisher.boots talk.cow2 look.menu look.ferry left.where
    fare.receipt ask.hamish.sport caber.shame speech.none moan.captain moan.fisher moan.nuria moan.granny moan.hamish moan.dolors moan.gerald item.full.look item.empty.look view.what show.phone.any1
    ask.form2.none ask.message.bye take.tomatoes turned.sun2 an.note look.bottles was.name party.donkey look.calendar show.sink.any1 dance.steps use.list moan.fountain talk.gullHat2 moan.tower no.take2 sail.yes plate.away use.trapdoor`),
  lookUp: list(`fill.sun look.hatch talk.hatch dark.nobody pack.say look.troll look.angels angels.snore2 angels.snore3 pane.shut patch.dark angels.hello wake.paco pane.wind open.fog look.fog look.sun look.rain moan.fog moan.wind turned.rain moan.fog3 moan.fog5 moan.rain moan.rain3 moan.sun2 moan.sun4 moan.wind4 moan.wind2 sq.clears look.gullRoof look.ham take.hat take.hatBare
    look.statue lure.gone talk.gullGone moan.church moan.light moan.banner talk.portrait look.portrait church.hat court.eye`),
  shakeFist: list(`sip.share sip.gordon fill.sunny lesson.gull moan.burn hook.empty moan.sun moan.fog2 moan.rain2 turned.fog moan.fog4 moan.fog6 moan.rain4 moan.rain5 moan.rain6 moan.wind3 moan.wind5 moan.wind6 moan.rules moan.hat moan.shop moan.list talk.gullQuay1
    notyet.4 moan.door take.tenant show.sky.empty`),
  shadeEyes: list(`cv.park hill.bridge look.flockWind look.light look.hillNear look.church look.hat look.gullHat look.seaRain look.seaWind look.seaFog look.hatEmpty look.tower look.nuriaTop look.banner lure.later ask.nuria.view look.up
    harbour.first moan.hill look.gull show.hat.any1 use.hill use.hill2 talk.gull2 use.telescope use.telescope2`),
  scratchHead: list(`cv.chair mumcall.how goat.chat3 look.goat look.patch ask.angels.night drink.who still.nobody open.pockets look.cow2 talk.cask cap.leave ask.message.day ask.message.freezer an.um an.um4 insult.quim look.castleWho look.hatWhy no.talk1 no.use4 turned.sun talk.donkey ask.mum.sliced bill.vote
    look.castle look.bollardPlain look.trumpet item.receipt.mine shop.first no.with2 no.with6 look2.shop item.ticket.stamped wash.dream dol.again2 speech.way night.why look.tenantSun boots.no ferry.stamped take.shelfMore pud.2 dog.smells`),
  handOnHeart: list(`look.sinkWindow look.van four.thanks tip.here crumb.smelled steak.now scarf.cow look.trollScarf patch.fits look.samples cap.paco pub.paco sq.paco door.shoe look.cat crab.bottle look.loaf item.rubbed.look item.sandwich.look make.good rub.done rub.again take.loaf ask.mum.bye hat.idiot hat.wind2 speech.name speech.tree speech.same speech.who talk.cow bread.rubbed
    ferry.wait gran.thanks show.stall.sandwich give.cowButton look.tomatoes last.all2 look.fountainDry talk.bollard2 use.stall take.ham2 moan.stall item.towel.look take.pound3 dance.four hat.five talk.tenant look.booth
    use.sandwich waltz.best tea.bike look.dolorsShoes show.bollard.list left.love item.bread.look duel.mine1 ask.message.true door.boot moan.thanks ask.sure3.no dog.notthat house.paco sink.ask`),
  triumph: list(`use.bridge look.lane hook.up patch.sun take.thistleSafe kept.fish kept.nuria kept.billAll turned.fog2 shoe.on throw.wet lure.full ask.form2.all look.down show.fountain.button boots.right take.second an.last ask.nuria.bye
    dance.again speech.tax moan.sun5 sail.paco sink.done`),
  whisper: list(`ask.fisher.hinge sail.monday shut.hello crumb.hello steak.learn tide.made goat.chat4 goat.chat rcall.know look.trollMild ask.angels.bye talk.donkey dol.ask ask.captain.left ask.fisher.night ask.fisher.her ask.captain.luck ask.hamish.kilt look.granny take.trumpet law.under ask.tomato.slice ask.captain.msg moan.cow talk.statue ask.donkey.waltz ask.granny.free
    door.fog door.rule look.till ask.form1.no use.till look.lawyer piper.know look2.father sliced.nothing use.drawers look2.donkey take.pound2 feed.while wash.film notyet.2 look.captainLips look.boothTwo ask.nuria.top show.ham.bread look.fisherTwo look.captainTwo take.till item.tomato.look house.meat ferran.tell dog.nose plate.hide`),
  handsOnHips: list(`water.me water.wash2 use.van crumb.minute take.goat moan.lane look.copper still.leave look.hookFull hook.done ask.angels.job afirst.now take.first path.casks path.cask no.take3 talk.crab look.thistle moan.sign look.towel moan.towel quim.sport use.ferry use.ferry2 use.ferry3 door.rule up.why look.hamish moan.phone take.towel ask.captain.fare bill.all2 ask.nuria.strike
    hat.how an.pay money.party take.bootsMore moan.bottles moan.sink take.chair use.castle no.takeHeld shoe.back sport.far talk.castle speech.wallet use.ferryNo top.scared make.table plate.full1 sink.again`),
  armsFolded: list(`moan.signpost patch.full pane.fog look.nuria look.full use.sea no.give2 look2.portrait take.gull moan.quim an.granny use.fishy item.fishy.look use.boot moan.statue no.take5 no.with1 notyet.3 forty.work moan.portrait
    look.gerald take.trumpet use.rubbed moan.castle ask.fisher.bye moan.fire no.with7 dog.no plate.full4 ask.sure1.no`),
  explain: list(`water.bill glass.none air.others crumb.goon troll.toll moan.bridge ask.angels.drink drink.avia look.dolors take.tin crab.swap wash.pan talk.gullQuay use.pound look.camp make.how ask.regular.forty moan.ferry moan.sea moan.chair ask.mum.casks kiss.run ask.captain.home give.fire look.wreck
    look.band look.chair look.eggs look.sink moan.empty show.sea.empty show.sea.empty2 ask.gerald.form ask.mum.boot rub.half news.danced2 band.another plate.written ferran.soup sink.one`),
  think: list(`water.since fill.fog cv.tired goat.chat2 rjob.who cow.towel still.first patch.no ask.angels.halo afirst.when look.bollard taste.drop no.use3 ticket.reads make.one hat.receipt hat.given crab.letter look.fountain look.fisherSeven look.fire notyet.1 no.talk3 kept.billPay kept.billKiss ferry.go ask.tomato.bye
    give.donkeyMore no.moan5 look2.fire look.portraitPound look.out use.bollard fernando.who pud.1 plate.plant plate.plant2 ask.sure2.yes`),
  receive: list(`quip.take.tower troll.none trade.thanks donkey.shall ask.form1.much use.fountain take.pound1 sail.table make.table2 item.table.look sink.more`),
  give: list(`glass.here crumb.bread drink.good throw.list pay.pound gran.button ask.champion.kiss lure.here crab.swap sail.ten`),
  inspect: list(`water.wash pour.clean fill.hold fill.thanks fill.again open.receipt crab.list crab.hand hat.inside hat.pancetta take.tomato take.tomato2 take.under take.under2 use.towel promise.fish promise.bill promise.nuria promise.hat kept.bill kept.caber kept.nuriaSliced`)
};
const BY_LINE = new Map<string, Act>();
// The first pose that asks for a line gets it.
for (const act of ACTS) for (const key of CUED[act] ?? []) if (!BY_LINE.has(key)) BY_LINE.set(key, act);

/** What everybody else in a family does, one of them to a line. */
const FAMILIES: readonly (readonly [RegExp, readonly Act[]])[] = [
  // Whatever he has been taught, and nobody has told us how he does it.
  [/^cv\./, ['kisses', 'shakeFist', 'point', 'lapels', 'triumph', 'pinches', 'whisper']],
  [/^(moan|turned)\.(fog|sun|rain|wind)\d?$/, ['lookUp', 'shakeFist']],
  [/^look2?\./, ['point', 'think', 'handsOnHips', 'talk', 'explain', 'armsFolded']],
  [/^moan\./, ['handsOnHips', 'shrug', 'explain', 'armsFolded', 'point']],
  [/^item\./, ['inspect']],
  [/^(show|give)\./, ['shrug', 'explain', 'think', 'talk', 'scratchHead']],
  [/^no\./, ['shrug', 'think', 'scratchHead', 'handsOnHips', 'armsFolded']],
  [/^(ex|an)\./, ['point', 'explain', 'armsFolded', 'handsOnHips']],
  [/^ask\.\w+\.(bye|name|night|five|speech)$/, ['talk', 'explain', 'talk', 'handsOnHips']],
  [/^ask\.mum\./, ['talk', 'explain', 'shrug', 'handsOnHips']],
  [/^ask\./, ['talk', 'explain', 'handsOnHips', 'think', 'point']]
];
const ANYBODY: readonly Act[] = ['talk', 'explain', 'shrug', 'handsOnHips', 'think', 'point', 'armsFolded', 'scratchHead'];

/** The same number for the same line, for ever. */
const numberOf = (key: string): number => [...key].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) >>> 8;
const oneOf = <T>(key: string, some: readonly T[]): T => some[numberOf(key) % some.length];
const isItem = (word: string | undefined): word is Item => ITEMS.includes(word as Item);

/** Too big to hold up in one hand. */
const HEAVY: readonly Item[] = ['empty', 'full', 'table'];
/** And on him already. */
const WORN = ['use.boot', 'use.shoe'];
/** What is in his hand for a line, when its name does not say. */
const HELD: Partial<Record<string, Item>> = {
  'water.drip': 'glass', 'water.wash': 'glass', 'water.wash2': 'glass', 'pour.clean': 'glass', 'fill.hold': 'glass', 'fill.fog': 'glass', 'fill.sunny': 'glass', 'fill.wind': 'glass', 'fill.again': 'glass', 'fill.full': 'water', 'fill.full2': 'water', 'fill.thanks': 'water', 'fill.sun': 'water', 'sip.gone': 'glass', 'sip.share': 'glass', 'sip.gone2': 'glass', 'sip.gordon': 'glass', 'glass.here': 'water', 'glass.dries': 'towel', 'glass.window': 'towel',
  'sail.ten': 'tenner', 'third.hands': 'bread', 'third.oil': 'rubbed', 'case.here': 'case', 'tip.light': 'case', 'tip.change': 'pound', 'hinge.care': 'four', 'show.captain.case': 'case',
  'open.receipt': 'receipt', 'open.pockets': 'button', 'crab.list': 'list', 'crab.hand': 'list', 'throw.list': 'list', 'pay.pound': 'pound', 'gran.button': 'button', 'crab.swap': 'thistle', 'take.thistleSafe': 'thistle', 'take.tomato2': 'tomato',
  'trade.thanks': 'boot', 'moan.receipt': 'receipt', 'trade.boot': 'boot', 'trade.oil': 'oil', 'trade.fog': 'tin', 'gran.oil': 'goodoil', 'ticket.here': 'ticket', 'form.shoe': 'shoe', 'feed.dry': 'bread', 'feed.tomato': 'tomato', 'feed.nooil': 'rubbed', 'feed.fish': 'fishy',
  'lure.here': 'fishy', 'pay.before': 'pound', 'give.captainTin': 'tin', 'trade.look': 'tin', 'trade.seen': 'tin', 'trade.booth': 'tin', 'gran.holes': 'button', 'pay.what': 'pound', 'throw.written': 'list'
};
export function heldFor(key: string): Item | null {
  const known = HELD[key];
  if (known) return known;
  const [family, a, b] = key.split('.');
  if (family === 'promise' || family === 'kept') return 'list';
  const item = family === 'show' ? b : ['item', 'take', 'use'].includes(family) ? a : undefined;
  return isItem(item) && !HEAVY.includes(item) && !WORN.includes(key) ? item : null;
}

/** The same for whatever came with the line, unless it is too heavy to be held up. */
const inReach = (item?: Item): Item | null => (item && !HEAVY.includes(item) ? item : null);

/** The pose for something he says. */
export function actFor(key: LineKey): Act {
  const known = BY_LINE.get(key);
  if (known) return known;
  // Up to his eyes or lying on his palm, or held out to somebody.
  if (heldFor(key)) return key.startsWith('show.') ? 'give' : oneOf(key, ['inspect', 'inspect', 'receive'] as const);
  if (key.startsWith('item.')) return oneOf(key, ['handsOnHips', 'shrug'] as const);
  return oneOf(key, FAMILIES.find(([of]) => of.test(key))?.[1] ?? ANYBODY);
}

/** What he does about something that is said to him, where it calls for anything. */
const TAKEN: Partial<Record<Act, string[]>> = {
  recoil: list(`troll.halt tv.plate tv.final tro.lost troll.no mumcall.goes wake.fernando share.time cow.leaves cow.moo cap.hello cap.abandon sq.crowd sq.hamish duel.pay dol.pay dol.volumes bill.all bill.paid fare.inflation caber.weigh tell.hamish.night tell.captain.night nuria.window gull.mine throw.incident
    tell.nuria.night band.mine waltz.law pay.law law.fee4 show.granny.oil moan.lawyerBack door.hear pub.lawyer was.bar trade.caught piper.request throw.catch sq.booked tell.hamish.kilt slice.nuria gran.who tell.captain.fare tell.message.freezer bye.hamish serve.4 plate.back sink.never scr.pay pud.sit tell.avia.war`),
  wince: list(`tv.park tv.born tv.hat tro.miss3 afirst.said angels.snore open.gull gull.says duel.bad2 duel.bad4 dol.miss1 dol.miss2 mum.hello money.war casks.coat bill.taste bill.compare moan.captainBack tell.mum.sliced slice.uncle dol.lost bill.speech throw.fanfare tell.mum.boot sail.fernando bye.dolors house.thin given.gone av.granny scr.miss2`),
  shrug: list(`crumb.did tue.queue tro.miss1 tro.miss2 tro.sorry tro.miss5 share.each tell.angels.job drink.hungry cap.declare fare.nice tell.mum.money tell.mum.casks tell.fisher.boots gran.hello tell.mum.food feed.nooil feed.dry feed.tomato tell.gerald.form idle.captain news.open hat.answered bye.gerald bye.piper`),
  handOnHeart: list(`mumcall.scarf scarf.on tell.ramon.call halo.bless wake.said trade.lies trade.kettle tell.message.true msg.tea party.best was.man home.oil tell.mum.home bread.fine tell.fisher.speech tell.hamish.speech luck.wages her.wages waltz.alone show.fisher.list feed.good show.nuria.list court.aye tell.champion.party bill.hat bye.dolors2 bye.fisher bye.troll sail.icecream avia.go sink.stands tell.avia.table given.dog`),
  triumph: list(`tro.hit4 gran.double dol.beaten feed.over feed.up quim.after dol.after1 band.other bye.nuria bye.crowd scr.hit3`),
  scratchHead: list(`troll.rhyme tro.legal troll.spelling tell.angels.first drink.told tell.angels.night cap.badly quim.rules tell.fisher.night night.led duel.bad1 duel.bad3 dol.prompt dex.final form.two tell.granny.what tell.gerald.night law.hello bye.angels`),
  think: list(`mumcall.eating tell.ramon.job afirst.you ex.wee ex.granny ex.note ex.ferry dex.wallet dex.wee dex.last dex.granny dex.note dex.ferry cap.ask left.bottle dol.no quim.ready duel.tip form.three`),
  receive: list(`tell.angels.drink trade.boot trade.oil gran.oil ticket.here form.shoe serve.1 serve.2 serve.3 sink.sponge sink.cloth sink.icecream sink.glass`),
  give: list(`trade.fog pay.what gran.holes throw.written give.captainTin trade.look trade.seen trade.booth pay.before feed.fish`),
  whisper: list(`cv.park ask.washing.how goat.chat4 mumcall.what luck.secret fish.hello her.you gran.boat booth.hatch sail.looks`),
  armsFolded: list(`tv.boot tv.school tv.chair tro.hit2 dol.hit3 dol.green dol.beat dol.again duel.turn quim.go`),
  handsOnHips: list(`tv.string tv.coat tv.door tro.hit1 tro.hit3 dol.hit1 dol.hit2 duel.self dol.what`),
  lookUp: list(`show.troll.thistle wake.smell wake.morning wake.tuesday tell.angels.halo tower.up feed.three view.spot`)
};
const BY_REPLY = new Map(Object.entries(TAKEN).flatMap(([act, keys]) => keys.map(key => [key, act as Act] as const)));
/** What he does while the words over the picture say that he does it. */
const TITLED: Partial<Record<string, Act>> = { 'third.hands': 'inspect', 'third.oil': 'inspect', 'drink.pause': 'inspect', 'wake.smell': 'lookUp', 'glass.dries': 'inspect', 'glass.window': 'inspect', 'fill.full': 'inspect', 'fill.full2': 'inspect', 'water.drip': 'inspect' };
/** Whom he watches while the words over the picture tell of them. */
const WATCHED: Partial<Record<string, Speaker>> = { 'glass.takes': 'plumber', 'glass.drinks': 'plumber', 'glass.turn': 'plumber', 'glass.dries': 'plumber', 'glass.window': 'plumber', 'glass.six': 'plumber', 'glass.nobody': 'plumber' };
/** Most of listening is standing there. */
const LISTENS: readonly Act[] = ['rest', 'rest', 'handsOnHips', 'rest', 'armsFolded', 'think'];

/** The pose for something somebody else says to him. */
export function reactFor(key: LineKey, who: Speaker): Act {
  if (who === 'title') return TITLED[key] ?? 'rest';
  if (who === 'fernando') return oneOf(key, ['think', 'scratchHead', 'lookUp', 'handsOnHips'] as const);
  const known = BY_REPLY.get(key);
  if (known) return known;
  if (/^(show|feed)\./.test(key) && heldFor(key)) return 'give';
  if (/^show\.\w+\.any/.test(key)) return 'give';
  return oneOf(key, LISTENS);
}

/** Who he is talking to, by what the story calls the conversation. */
const PARTNER: Partial<Record<Talker, Speaker>> = { regular: 'quim', champion: 'dolors', message: 'captain', form1: 'gerald', form2: 'gerald', form3: 'gerald', angels: 'gordon', washing: 'avia', sure1: 'dog', sure2: 'dog', sure3: 'dog', hook1: 'hamish', hook2: 'dolors', hook3: 'fisher', hook4: 'quim', others: 'hamish', steak: 'nuria' };

/** What the renderer knows of him at a moment. */
interface Moment {
  story: Story;
  paco: { x: number; face: 1 | -1; walking: boolean };
  speaking: Speaker | null;
  line: { key: LineKey; held?: Item } | null;
  clock: number;
  still: boolean;
}
export interface Acted {
  face: 1 | -1;
  act: Act;
  was: Act;
  into: number;
  held: Item | null;
}
/** Seconds that each of the two pictures between one pose and the next is there for. */
const STEP = 0.055;

/** Follows him from line to line: which pose he is in, how far into it, and which way he is turned. */
export function createActing(): (f: Moment) => Acted {
  let act: Act = 'rest';
  let was: Act = 'rest';
  let held: Item | null = null;
  let since = -9;
  let last: Speaker | null = null;
  /** The way he has turned for somebody, until he walks or the game turns him. */
  let turned: 1 | -1 | null = null;
  let given: 1 | -1 = 1;
  /** When there was last anything being said. */
  let heard = -9;
  return f => {
    const key = f.line?.key ?? null;
    const { speaking: who, story: s } = f;
    if (f.paco.walking || f.paco.face !== given) turned = last = null;
    // Once it has gone quiet he looks at whatever the game has him looking at.
    if (f.line) heard = f.clock;
    else if (!f.story.talk && f.clock - heard > 0.8) turned = last = null;
    given = f.paco.face;
    let next: Act = 'rest';
    if (key && who) next = who !== 'paco' ? reactFor(key, who) : inReach(f.line?.held) ? 'give' : actFor(key);
    if (f.paco.walking) next = 'rest';
    if (next !== act) {
      // From wherever he had got to, which after a tap in a hurry may not have been far.
      was = act;
      act = next;
      since = f.clock;
    }
    // What he had goes on being in his hand till the hand has gone down.
    const has = key ? (heldFor(key) ?? inReach(f.line?.held)) : null;
    if (has || f.clock - since > STEP) held = has;
    if (who && who !== 'paco' && who !== 'fernando' && who !== 'title') last = who;
    if (key && WATCHED[key]) last = WATCHED[key];
    // Pointing at somebody in a crowd, or on the quay, he looks at them as well.
    const blamed = key?.match(/^ask\.(?:others|wave)\.(?!all|bye)(\w+)$/)?.[1] as Speaker | undefined;
    const to = blamed ?? (who === 'paco' && key ? meantFor(key) : null) ?? (s.talk && s.talk !== 'tomato' && who === 'paco' ? (PARTNER[s.talk] ?? (s.talk as Speaker)) : last);
    const head = key && to ? headIn(s, to as Parameters<typeof headIn>[1]) : undefined;
    if (head && Math.abs(head[0] - f.paco.x) > 12) turned = head[0] > f.paco.x ? 1 : -1;
    const into = f.still ? 3 : Math.min(3, 1 + Math.floor(Math.max(0, f.clock - since) / STEP));
    return { face: turned ?? f.paco.face, act, was, into, held };
  };
}

type Arms = NonNullable<Pose['arms']>;
/** What each of them does with their hands about a line, and for the rest of what they say one of a few habits. */
const HABITS: Partial<Record<Speaker, { usual: readonly Arms[] } & Partial<Record<Arms, string[]>>>> = {
  // Out with a palm, a hand on his heart, both up, a fist in his eye, and two that could hold a tree.
  hamish: {
    usual: ['down', 'hips'],
    up: list('throw.hup throw.hup2 throw.hup3 throw.hup4 hat.down throw.catch'),
    fold: list('tell.hamish.night caber.crying throw.deal show.hamish.sandwich tell.hamish.speech tell.hamish.caber hamish.hello show.hamish.full moan.hamishBack'),
    hold: list('sq.hamish caber.weigh sport.straight throw.writing throw.written show.hamish.any2 throw.habit throw.wind')
  },
  nuria: {
    usual: ['fold', 'fold', 'hold', 'hips'],
    up: list('feed.over hat.nine hat.ten show.nuria.top feed.him'),
    hold: list('nuria.hello nuria.again feed.good feed.dry feed.tell idle.nuria2 moan.nuriaBack slice.uncle tell.nuria.top sq.nuria')
  },
  dolors: {
    usual: ['hips', 'hold', 'hips', 'hold', 'fold'],
    up: list('bill.all dol.pay pay.before news.fed bill.hat'),
    hips: list('dol.beat dol.lost take.loafNo take.ham take.bottles wash.missed'),
    hold: list('glass.same dol.volumes dol.again pub.dolors show.dolors.empty show.dolors.full bill.donkey')
  },
  quim: { usual: ['hold'], up: list('duel.pay show.quim.pound quim.after show.quim.sandwich news.tea dol.prompt') },
  fisher: { usual: ['fold', 'hold'], hips: list('fish.hello fish.again idle.fisher her.you trade.seen trade.booth fish.after'), hold: list('trade.boot trade.lies idle.fisher1 bite.fish trade.look boots.trade') },
  captain: {
    usual: ['hold', 'fold', 'hips'],
    up: list('cap.hello cap.abandon trade.what'),
    fold: list('cap.declare cap.rule tell.captain.fare fare.no tell.captain.left show.captain.any1 show.captain.list show.captain.pound idle.captain ticket.here ticket.cask show.captain.sandwich'),
    hold: list('cap.happy trade.kettle idle.captain2 msg.tea moan.captainBack')
  }
};
/** What he says that they do not care for, or care for too much. */
const STUNG: Partial<Record<Speaker, Arms>> = { hamish: 'fold', nuria: 'hold', dolors: 'down', quim: 'up', captain: 'fold', fisher: 'hips' };
const STINGS: Partial<Record<string, Speaker>> = {
  'moan.hamish': 'hamish', 'ask.hamish.kilt': 'hamish', 'ask.hamish.sport': 'hamish', 'moan.nuria': 'nuria', 'ask.nuria.strike': 'nuria', 'nuria.age': 'nuria', 'moan.dolors': 'dolors', 'moan.ham': 'dolors', 'moan.menu': 'dolors',
  'dol.ask': 'dolors', 'look.sink': 'dolors', 'moan.quim': 'quim', 'ask.regular.forty': 'quim', 'quim.sport': 'quim', 'moan.captain': 'captain', 'ask.captain.fare': 'captain', 'fare.button': 'captain', 'moan.ferry': 'captain',
  'ask.fisher.bite': 'fisher', 'moan.fisher': 'fisher', 'moan.boots': 'fisher'
};

/** Somebody's arms for the line there is, or null when it is nothing to them. */
export function armsOf(who: Speaker, f: Pick<Moment, 'speaking' | 'line'>): Arms | null {
  if (!f.line) return null;
  const { key } = f.line;
  if (f.speaking === 'paco') return STINGS[key] === who ? (STUNG[who] ?? null) : null;
  const habits = HABITS[who];
  if (f.speaking !== who || !habits) return null;
  for (const arms of ['up', 'fold', 'hold', 'hips'] as const) if (habits[arms]?.includes(key)) return arms;
  return oneOf(key, habits.usual);
}
