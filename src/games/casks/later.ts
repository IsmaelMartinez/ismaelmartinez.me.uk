/**
 * Two thirds of the pictures are of places nobody can be in for the first
 * minutes, so they come by themselves, after the first beach is up. Whoever
 * draws takes them from here: until they have come there is nothing in any of
 * them, and nothing is asked of them, because `awaits` keeps what was on show.
 */
import type { Place } from './places';
import type { Story } from './story';

type Across = typeof import('./across');

const never = () => false;
const none = () => null;
const nothing = () => {};
const nowhere = { x: 0, y: 0, r: 0 } as const;

/** Whether they are here. */
export let here = false;
/** Whether they have failed to come twice, which in Chromium is for good on this page. */
export let lost = false;
let failed = false;
let coming: Promise<void> | null = null;

/** Everywhere that is drawn by what comes later. */
const PAST: readonly Place[] = ['hill', 'still', 'house', 'butcher', 'night', 'wreck', 'deck'];
export const past = (place: Place): boolean => PAST.includes(place);
/** Whether the picture of this moment has something in it that has not come yet. */
export const awaits = (s: Pick<Story, 'place' | 'away' | 'night' | 'flags'>): boolean => !here && (past(s.place) || s.away || !!s.night || !!s.flags.hat || !!s.flags.served);

export let drawHalo: Across['drawHalo'] = nothing;
export let butcherClose: Across['butcherClose'] = never;
export let butcherHas: Across['butcherHas'] = never;
export let butcherLook: Across['butcherLook'] = none;
export let butcherMouth: Across['butcherMouth'] = none;
export let butcherNear: Across['butcherNear'] = nothing;
export let butcherRoom: Across['butcherRoom'] = nothing;
export let butcherView: Across['butcherView'] = () => 0;
export let drawButcher: Across['drawButcher'] = nothing;
export let drawHidden: Across['drawHidden'] = nothing;
export let HOOKED: number = 0;
export let noted: Across['noted'] = nothing;
export let pencilled: Across['pencilled'] = nothing;
export let queue: Across['queue'] = nothing;
export let SPARE: number = 0;
export let closing: Across['closing'] = none;
export let AWAY: number = Infinity;
export let BEHIND: number = 0;
export let drawCall: Across['drawCall'] = nothing;
export let choirMouth: Across['choirMouth'] = () => nowhere;
export let choral: Across['choral'] = never;
export let glass: Across['glass'] = nothing;
export let peers: Across['peers'] = never;
export let deck: Across['deck'] = nothing;
export let deckNear: Across['deckNear'] = nothing;
export let deckShapes: Across['deckShapes'] = { back: [], lost: [] };
export let drawDeck: Across['drawDeck'] = nothing;
export let createManor: Across['createManor'] | null = null;
export let dogWords: Across['dogWords'] = () => nowhere;
export let drains: Across['drains'] = none;
export let givesAt: Across['givesAt'] = none;
export let SCRUBS: { readonly x: number; readonly y: number } = nowhere;
export let scrubbing: Across['scrubbing'] = none;
export let SITS_AT: number = 0;
export let unfolding: Across['unfolding'] = never;
export let drawHill: Across['drawHill'] = nothing;
export let hill: Across['hill'] = nothing;
export let hillNear: Across['hillNear'] = nothing;
export let hillShapes: Across['hillShapes'] = { back: [], lost: [] };
export let hushed: Across['hushed'] = never;
export let inBurn: Across['inBurn'] = never;
export let rise: Across['rise'] = () => 0;
export let drawLastBeach: Across['drawLastBeach'] = nothing;
export let lastBeach: Across['lastBeach'] = nothing;
export let lastBeachNear: Across['lastBeachNear'] = nothing;
export let nightLook: Across['nightLook'] = none;
export let nightWords: Across['nightWords'] = none;
export let underMoon: Across['underMoon'] = never;
export let createNights: Across['createNights'] | null = null;
export let nightMouth: Across['nightMouth'] = () => [0, 0];
export let manor: Across['manor'] = nothing;
export let manorNear: Across['manorNear'] = nothing;
export let elsewhere: Across['elsewhere'] = none;
export let drawPlumbing: Across['drawPlumbing'] = nothing;
export let drawVan: Across['drawVan'] = nothing;
export let plumbing: Across['plumbing'] = never;
export let drawGap: Across['drawGap'] = nothing;
export let GAP: { readonly x: number; readonly y: number } = nowhere;
export let gapAt: Across['gapAt'] = never;
export let shouted: Across['shouted'] = none;
export let VIEW: { readonly x: number; readonly y: number; readonly r: number } = nowhere;
export let blinded: Across['blinded'] = never;
export let drawDram: Across['drawDram'] = nothing;
export let drawStill: Across['drawStill'] = nothing;
export let still: Across['still'] = nothing;
export let stillNear: Across['stillNear'] = nothing;
export let swigs: Across['swigs'] = none;
export let unpacked: Across['unpacked'] = () => 0;
export let drawLet: Across['drawLet'] = nothing;
export let drawTenant: Across['drawTenant'] = nothing;
export let boothMouth: Across['boothMouth'] = none;
export let unpacking: Across['unpacking'] = none;
export let unpackingShow: Across['unpackingShow'] = never;
export let drawDug: Across['drawDug'] = nothing;
export let drawWreck: Across['drawWreck'] = nothing;
export let wreckNear: Across['wreckNear'] = nothing;
export let wreckRoom: Across['wreckRoom'] = nothing;

function unpack(all: Across): void {
  ({ drawHalo, butcherClose, butcherHas, butcherLook, butcherMouth, butcherNear, butcherRoom, butcherView, drawButcher, drawHidden, HOOKED, noted, pencilled, queue, SPARE } = all);
  ({ drawPlumbing, drawVan, plumbing } = all);
  ({ closing, AWAY, BEHIND, drawCall, choirMouth, choral, glass, peers, deck, deckNear, deckShapes, drawDeck } = all);
  ({ createManor, dogWords, drains, givesAt, SCRUBS, scrubbing, SITS_AT, unfolding, drawHill, hill, hillNear, hillShapes, hushed, inBurn, rise } = all);
  ({ drawLastBeach, lastBeach, lastBeachNear, nightLook, nightWords, underMoon, createNights, nightMouth, manor, manorNear, elsewhere } = all);
  ({ drawGap, GAP, gapAt, shouted, VIEW, blinded, drawDram, drawStill, still, stillNear, swigs, unpacked, drawLet, drawTenant } = all);
  ({ boothMouth, unpacking, unpackingShow, drawDug, drawWreck, wreckNear, wreckRoom } = all);
  here = true;
}

/** Has them fetched, once, however often it is asked, and again for as long as they do not come. */
export function fetchPast(): Promise<void> {
  return (coming ??= import('./across').then(unpack, () => {
    lost = failed;
    failed = true;
    return new Promise<void>(done => setTimeout(done, 3000)).then(() => ((coming = null), fetchPast()));
  }));
}
