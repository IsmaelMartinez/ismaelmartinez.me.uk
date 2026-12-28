/**
 * Everybody's head, drawn a pixel at a time and looking to the right.
 *
 * S s d  skin, light to dark        w k  the white and the black of an eye
 * H h D  hair, light to dark        b    a brow
 * B c    beard, light and dark      m    a mouth, shut; it is opened by rule
 * 1 2 3  hat, light to dark         4    its band, bobble or badge
 * p r    a pink cheek, red lips     n    the light on a nose
 * t      what he has not shaved     g    the frame of a pair of glasses
 */
const cut = (rows: string): readonly string[] => rows.trim().split('\n').map(r => r.trim());

export const FACES = {
  paco: cut(`
    ....hHh..hHh....
    ..hHhhhHhhhhHh..
    .hHhhhhhhhHhhhh.
    hhhhHhhhhhhhhhh.
    hhhhhhhhhhhhhhhh
    hhhhhDsSSSShDhh.
    .hhhDbbbSSbbbD..
    .hhDsSSSSSSSSs..
    ..hdssSwkSSwkS..
    ..DdssSwkSSwkSSs
    ...dsSSSSSSSSnnn
    ...dssSSSSSSsnnd
    ...dttsssssttdd.
    ....tttmmmmtt...
    ....dttttttt....
    .....dttttt.....`),
  man: cut(`
    ....hhhhhh....
    ...hHHhhhhh...
    ..hHhhhhhhhh..
    ..hhhhhhhhhh..
    ..hhsbbSSbbs..
    ..hhsSSSSSSs..
    ..hdSSwkSSwk..
    ..DdSSwkSSwkS.
    ...dSSSSSSSnn.
    ...dsSSSSSSSd.
    ...dssSmmmms..
    ....dssssss...
    .....dddd.....`),
  long: cut(`
    ....hhhhhhh...
    ...hHHhhhhhh..
    ..hHHhhhhhhhh.
    ..hHhhhhhhhhh.
    .hHhhsbSSbSh..
    .hHhhsSSSSSs..
    .hhhdSwkSSwk..
    .hhhdSwkSSwkS.
    .hhhdSSSSSSSn.
    .hhhdsSSSSSs..
    .hhhDdsSmmms..
    .DhhD.dssss...
    ..DhD..ddd....
    ..DhD.........`),
  bun: cut(`
    ....hHh.......
    ...hHHHh......
    ...hhhhh......
    ...hhHHHhh....
    ..hHHhhhhhh...
    ..hHhsSSSSSh..
    ..hhsbSSSbSs..
    ..hdSSSSSSSs..
    ..hdSwkSSwkS..
    ...dSwkSSwkSs.
    ...dspSSSSSpn.
    ...dssSmmmss..
    ....dssssss...
    .....dddd.....`),
  bald: cut(`
    ....sSSSSs....
    ...SnnSSSSs...
    ..sSnSSSSSSs..
    ..sSSSSSSSSs..
    ..hdbbSSSbbs..
    ..hdSSSSSSSs..
    ..DdSwkSSwkS..
    ...dSwkSSwkSs.
    ...dSSSSSSSnn.
    ...dsSSSSSSsd.
    ...dssSmmmms..
    ....dsssss....
    .....dddd.....`),
  bearded: cut(`
    ....hhhhhh....
    ...hHHhhhhh...
    ..hHhhhhhhhh..
    ..hhhhhhhhhh..
    ..hhsbbSSbbs..
    ..hhsSSSSSSs..
    ..hdSSwkSSwk..
    ...cSSwkSSwkS.
    ...cSSSSSSSnn.
    ...ccBBBBBBBd.
    ...cBcmmmmcc..
    ....ccccccc...
    .....ccccc....`),
  granny: cut(`
    ....hHh.......
    ...hHHHh......
    ...hhhhh......
    ...hhHHHhh....
    ..hHHhhhhhh...
    ..hHhbbSSbbh..
    ..hhsSSSSSSs..
    ..hdggggSgggg.
    ..hdgwkgggwkg.
    ...dgwkgSgwkgs
    ...dggggSggggn
    ...dssSSSSSSs.
    ....dssmmmms..
    .....ddssss...`),
  dolors: cut(`
    .....hHHHh.....
    ....hHHHhhh....
    ....hhhhhhD....
    ...hhHHHHhhh...
    ..hHHhhhhhhhh..
    ..hHhhhhhhhhhh.
    ..hhhsSSSSSSh..
    ..hhbbbSSSbbb..
    ..hdSSwkSSwkS..
    ..DdSSwkSSwkSS.
    ...dSSSSSSSSnn.
    ...dsppSSSSSpd.
    ...ddsSrrrrrs..
    ....dssSSSSs...
    .....dddsss....`),
  quim: cut(`
    ....2111222.....
    ...21122222222..
    ..2222222222222.
    ..h33333333333..
    ..hhsbbSSSbbs...
    ..hdSSSSSSSSs...
    ..hdSSwkSSwkS...
    ...dSSwkSSwkrr..
    ...dSSSSSSSrrrr.
    ...dscccccccrr..
    ...ccccBBcccc...
    ...dscSmmmmcs...
    ....dssssss.....
    .....dddd.......`),
  lawyer: cut(`
    ...hhhhhhh....
    ..hHHHhhhhhh..
    ..hhhhhhhhhhh.
    ..hhDsSSSSSD..
    ..hdSbbSSbbs..
    ..hdSSSSSSSs..
    ..DdggggSgggg.
    ...dgwkgggwkg.
    ...dggggSggggs
    ...dsSSSSSSSnn
    ...dssSSSSSSd.
    ....dssmmmms..
    ....ddssss....`),
  hamish: cut(`
    .......44......
    ....1122222....
    ..11122222222..
    .1122222222222.
    .2222222222223.
    ..44344344344..
    ..hh3344334433.
    ..hdbbbSSSbbb..
    ..hdSSwkSSwkS..
    ..DdSSwkSSwkSS.
    ..BcSSSSSSSnnn.
    ..BccBBBSBBBnd.
    .BccBccBBccBcc.
    .cBcccmmmmcccc.
    .ccBcccccccBcc.
    ..cccBccccccc..
    ...ccccBcccc...
    ....cccccc.....
    ......ccc......`),
  nuria: cut(`
    ....1112222....
    ...111222222...
    ..11122222222..
    ..12222222222..
    ..22222222223..
    ..33333333333..
    ..hdSbbSSSbbs..
    ..hdSSSSSSSSs..
    ..hdSwwkSSwwk..
    .hhdSwkkSSwkkS.
    .hh.dpSSSSSSp..
    ..hhdsSmmmms...
    .hh..dsssss....
    ..hh...........
    .44............`),
  piper: cut(`
    .....2........
    ..1122222222..
    .112222222222.
    ..22222222223.
    ...333333333..
    ..hhbbbSSbbb..
    ..hdSSSSSSSS..
    ..hdSSwkSSwk..
    ...dSSwkSSwkS.
    ...cSSSSSSSnn.
    ...ccSBBBBBcd.
    ...cccmmmmcc..
    ...cBcccccBc..
    ....ccccccc...
    .....ccccc....`),
  horn: cut(`
    ....sSSSSs....
    ...SnnSSSSs...
    ..sSnSSSSSSs..
    ..sSSSSSSSSs..
    ..hdbbSSSbbs..
    ..hdSSSSSSSs..
    ..DdSwkSSwkS..
    ...dSwkSSwkSs.
    ...dSSSSSSsnn.
    ...cBBBBBBBBd.
    ...cBcccccccB.
    ...cccmmmmcc..
    ....ccccccc...
    .....ccccc....`),
  captain: cut(`
    ....1122222....
    ...112222222...
    ..11222444222..
    ..222222422223.
    ...33333333333.
    ..hh333333333..
    ..hhhbbbSSbbb..
    .hhhdSSSSSSSS..
    .hhhdSSwkSSwk..
    .hhhdSSwkSSwkS.
    ..hhdppSSSSSnnn
    ...hdppSSSSpnn.
    ....dsSmmmmms..
    ....ddssSSSs...
    .....dddsss....`),
  fisher: cut(`
    ......44.......
    ....1122222....
    ...112222222...
    ..11222222222..
    ..12222222222..
    ..3343343343...
    ..4334334334...
    ..cdSSSSSSSs...
    ..cdBBBSSBBB...
    ..cdSkkSSkkS...
    ..ccSSSSSSSnnn.
    ..cBBBBSSBBBnd.
    .cBBcBBBBBcBB..
    .cBcccmmmmccB..
    .cBBcccccccBB..
    ..cBBcccccBBc..
    ...cBBBcBBBc...
    ....cccBccc....
    ......ccc......`)
} as const satisfies Record<string, readonly string[]>;
export type Face = keyof typeof FACES;

/** Hats for the passers-by, laid over the top rows of a head. */
export const HATS = {
  cap: cut(`
    ....2111222...
    ...21122222222
    ..222222222222
    ..h33333333333`),
  beret: cut(`
    .....2........
    ..1122222222..
    .112222222222.
    ...3333333333.`),
  tammy: cut(`
    ......44......
    ..1112222222..
    .112222222222.
    ..4434434434..`)
} as const;
