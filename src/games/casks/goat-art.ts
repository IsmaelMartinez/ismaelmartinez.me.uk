/** What the goat is made of, a letter to a pixel, written by `scripts/casks/bridge.py`: change it there. The letters are explained in `trolls.ts`. */
import type { Piece } from './board';

const piece = (left: number, top: number, rows: string): Piece => [left, top, rows.trim().split(/\s+/)];
export const GOAT = {
  fore: piece(-6, -14, `
    WWwwv
    WWwwv
    .WWwv
    .WWwv
    .WWwv
    WWWwv
    WWwwv
    .WWv.
    .WWv.
    .WWwv
    .WWwv
    .HhKk
    .HhKk
    HhhKk`),
  hind: piece(14, -20, `
    WWWWwwwvv
    WWWWwwwvv
    WWWwwwwvv
    WWWwwwwvv
    .WWwwwwvv
    .WWWwwwvv
    ..WWwwvv.
    ...WWwvv.
    ....WWwvv
    ....WWwvv
    ....Wwwv.
    ...WWwv..
    ...WWwv..
    ...WWv...
    ...WWwv..
    ...WWwv..
    ..HhKk...
    ..HhKk...
    .HhhKk...`),
  trunk: piece(-10, -28, `
    ......................WWWWWWWW....
    ...WWWWWWWWWWW...BBBBBWWWWWWWW....
    ...WWWWWWWWWWWBBBBBBBBBWWWWWWW....
    ...WWWWWWWWWWBBBBBBBBBBBWWWWWWWWWW
    ...WWWWWWWWWWBBBBBBBBBBBBWWWWWWWWW
    WWWWWWWWWWWWBBBBBBBBBBBbBWWWWWWWWW
    WWWWWWWWWWWWBBBBBBBBBBbbwwwwwwwwww
    WWWWWWWWWWWWWBBBBBBBBbbbwwwwwwwwww
    WWWWWWwwwwwwwBbbbBBBbbbbwwwwwwwwww
    WWWWWWwwwwwwwwbbbbbbbbbwwwwwwwwwww
    WWWWWWwwwwwwwwwbbbbbbbwwwwwwwwwwww
    WWWWWWwwwwwwwwwwwbbbbwwwwwwwwwwwww
    wwwwwwwwwwwwwwwwwwvvvvvvvwwwwwwwww
    vvvvvvvvvwwwwwwwwwvvvvvvvwwwwww...
    vvvvvvvvvvvvvvvvvvvvvvvvvwwwwww...
    vvvvvvvvvvvvvvvvvvvvvvvvvwwwwww...
    ...wvvvvvvvwvvvvvvvvvvvvvwwwwww...
    ....vvvvvvvvvvvvvvvvvv............
    ....vvvvvvvvvvvvvvvvvv............
    .........v...v....................`),
  tail: piece(21, -32, `
    ..WWw
    .WWWw
    .WWwv
    WWwwv
    WWwv.
    WWwv.
    .Wwv.`),
  neck: piece(-14, -35, `
    .......wwwwvvv.....
    .......wwwwvvv.....
    ....WWWWwwwvvv.....
    ....WWWWwwwvvv.....
    ....WWWWwwwvvv.....
    ....WWWWwwwwwvvvv..
    WWWWWWWWwwwwwvvvv..
    WWWWWWWWwwwwwvvvv..
    WWWWWWWWwwwwwvvvv..
    WWWWWWWwwvwwwvvvv..
    WWWWWWWwwvwwwvvvvvv
    WWWWWWWwwvvwwvvvvvv
    ...WWWWwwwwvwvvvvvv
    ...WWWWwwwwwwvvvvvv
    ...WWWWwwwwwwvvvvvv
    .WWWWWWwwwwwwvvvvvv
    .WWWWWWwwwwwwvvv...
    .WWWWWwwwwwwwvvv...
    .WWWWwwvwwwwwvvv...
    ....WWwwvwwwwvvv...
    ....Wwwvvwwwwvvv...
    ....WWwvwwwwwwww...
    ....WWvwwwwwwwww...
    ......v............`),
  head: piece(-23, -43, `
    ..........WWWWWw..
    .........WWWWWWBw.
    ........WWWWWWBBBv
    .......WWWWWBBBBBb
    ......WWWWWBBBBBBb
    .....WWWWWWBBBBBBb
    ....WWWWWWwBBBBBbb
    ...WWWWWWWwBBBBbbv
    ..WWWWWWWwwwBBbbvv
    .nnnWWWWWWwwwwbvv.
    nnnnnWWWWwwwwwvv..
    nNkWWWwwwwwwwvv...
    .nWWwwwwwwwwvv....`),
  lids: piece(-14, -39, `
    ..kkkk
    kkkkk.
    cYkkYb
    .YYYYb`),
  stare: piece(-14, -40, `
    .kkkk.
    YYYYYk
    YYkkYY
    YYYYYb
    .bbbb.`),
  closed: piece(-14, -38, `
    .bbbbb
    bkkkkb`),
  glad: piece(-14, -39, `
    ..kkk.
    .k...k
    k....k`),
  jawShut: piece(-22, -30, `
    mmmmmmmmwvvV
    .WWwwwwwvvV.
    ...wwwwvvV..`),
  jawSide: piece(-23, -30, `
    .mmmmmmmmwvvV
    WWWwwwwwvvV..
    ..wwwwvvvV...`),
  jawOpen: piece(-22, -30, `
    MMMMMMMMwvvV
    .MTTTTMmwvvV
    .WWwwwwwvvV.
    ...wwwvvV...`),
  jawWide: piece(-22, -30, `
    MMMMMMMMMwvvV
    MMMMMMMMMwvV.
    .MTTTTTMMvvV.
    .EETTTMmvvV..
    ..WwwwwvvV...
    ....wwvvV....`),
  beard: piece(-17, -30, `
    WWwwv
    WWwwv
    WWwv.
    .WWwv
    .WWv.
    .WWv.
    ..Wv.
    ..v..`),
  ear: piece(-7, -38, `
    .Www.....
    WWWWWww..
    .wWpppwww
    ..wppppvv
    ...vvvvv.`),
  horn: piece(-14, -52, `
    ........RRRqRRRRR.....
    ........RRRqRRRRR.....
    .....RRRRRRqRRRRRqRR..
    .....RRRRRRqRRRRqRRR..
    ..RRRqRRRRrqrrrrqRRRRR
    ..RRRRqqrrrqrrrqrRRRRR
    ..RRRRRRqr.....rrrrrRR
    RRRRRRrrrr.....rrrrrRR
    RqqRRRrr..........rrRR
    RRRqrrrr..........rrRR
    RRRRqq............rr..
    RRRRrr............rr..`),
  zip: piece(-32, -78, `
    SyS
    sYs
    SyS
    sYs
    SyS
    sYs
    SyS
    sYs
    SyS
    sYs
    SyS
    sYs
    YYY
    YkY
    YYY`),
  kick: piece(-14, -20, `
    .......WWwwv
    ......WWwwv.
    KkWWWWWwwv..
    HkWWwwwwv...
    Hh..vvv.....`),
  kickBack: piece(18, -18, `
    WWwwv.......
    .WWwwv......
    ..WWWwwvv.hK
    ....WWwwwwhK
    ......vvv.hh`),
  lies: piece(-9, -17, `
    ........W...W...WW...W............
    ........WW.WWW.WWWwWWWwWWW........
    .......WWWWWWWWWWWWWWWwWWWWW......
    ......WWWWWWWWWWWWWWWWWWWWWWWWW...
    ....WWWWWWWWWWWWWWWWWWWWWWWWWWWw..
    ...WWWWWWWWWWWWWWWWWWWWWWWWWwwww..
    ..WWWWWWWWWWWWWWWWwBBBBwwwwwwwwww.
    ..WWWWWWWwwwwwwBBBBBBBBBwwwwwwwww.
    ..WWWWWWwwwwwwwBBBBBBBBBwwwwwwwww.
    .WWWWWwwwwwwwwBBBBBBBBBbwwwwwwwwww
    .WWWWwwwwwwwwwBbbbBBBBbbbwwwwwwwvv
    .WWwwwwwwwwwwwbbbbbbbbbbwwwwwvvvvw
    Wwwwwwwwwwwwwwwbbbbbbbvvvvvvvvvvv.
    .wwwwwvvvvvvvvvvvvbbbvvvvvvvvvvv..
    ..vvvvvvvvvvvvvvvvvvvvvvvvvvvvvw..
    ...vvvvvvvvvvvvvvvvvvvvvvvvvvvv...
    ....vvvvvvvvvvvvvvvvvvvvvvvvvv....`),
  up: piece(-32, -30, `
    HhKk.
    HhKk.
    .WWv.
    .WWv.
    .WWv.
    WWwv.
    WWWv.
    WWwv.
    .WWv.
    .WWv.
    .WWwv
    .WWwv
    WWwwv
    WWwwv`),
  tongue: piece(-18, -78, `
    TTT
    TTt
    .Tt
    .t.`),
  tuckFore: piece(-17, -8, `
    .......WWWWwwv.
    ....WWWWWwwwwvv
    .WWWWwwwwwwwwvv
    KkWWwwwwwwwvvV.
    HkkwwwwvvvvvV..
    HhkKvvvvVV.....
    hhhKK..........`),
  tuckHind: piece(5, -12, `
    .......WWWwwwv....
    .....WWWWwwwwwvv..
    ....WWWWwwwwwwwvv.
    ...WWWWwwwwwwwwvv.
    ...WWWwwwwwwwwwvvV
    ...WWwwwwwwwwwvvvV
    KkWWWwwwwwwwwvvvV.
    HkkWwwwwvvvvvvvV..
    HhkKwvvvvvvvVV....
    hhhKK.............`)
} as const;
