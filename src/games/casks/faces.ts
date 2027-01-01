/**
 * The heads of the passers-by and of half the band, drawn a pixel at a time and looking to the right.
 *
 * S s d  skin, light to dark        w k  the white and the black of an eye
 * H h D  hair, light to dark        b    a brow
 * B c    beard, light and dark      m    a mouth, shut; it is opened by rule
 * 1 2 3  hat, light to dark         4    its band, bobble or badge
 * p r    a pink cheek, red lips     n    the light on a nose
 * t      what he has not shaved     g    the frame of a pair of glasses
 */
import { rowsOf } from './puppet';

export const FACES = {
  lad: rowsOf(`
    ...HHHhhhh....
    ..HHhhhhhhhD..
    ..HhhhhhhhDD..
    ..hhhDDDDDDD..
    ..hhDSSSSSSS..
    ..hdSbbSSbbb..
    ..dSSggSSggS..
    ..dsggwkggwkn.
    ..dssSggSSggn.
    ...dsSmmmmSS..
    ...ddsssssss..`),
  long: rowsOf(`
    ...HHHhhhh....
    ..HHhhhhhhhh..
    .HHhhhhhhhhhD.
    .HhhhhDhhhDDD.
    .HhhDSSSSSDD..
    .HhhDSbbSSbb..
    .HhhdSwkSSwk..
    .HhhdSSSSSSSn.
    .HhhdSpSSSpn..
    .DhhDsSrrrS...
    .DhhDDdsss....
    .DhhD.........
    .DhhD.........
    ..DD..........`),
  topknot: rowsOf(`
    ...hHhh.......
    ...hhhD.......
    ..HHhhhhhhh...
    ..HhhhhhhhhD..
    ..hhhDSSSDDD..
    ..hhDSbbSSbb..
    ..hDdSwkSSwk..
    ..DddSSSSSSSn.
    ...dsSpSSSpnn.
    ...dsSrrrrS...
    ....ddssss....`),
  man: rowsOf(`
    ....hhhhhh....
    ...hhhhhhhh...
    ..hhhhhhhhhh..
    ..hhhhhhhhhh..
    ..hhDSSSSSSS..
    ..hdSbbbSSbbb.
    ..hdSSwkSSwk..
    ..DdsSSSSSSnn.
    ...dsScccccnn.
    ...dsccmmmcc..
    ...ddsssssss..`),
  oldbeard: rowsOf(`
    ....hhhhhh....
    ...hhhhhhhh...
    ..hhhhhhhhhh..
    ..hhhhhhhhhh..
    ..hhDSSSSSSS..
    ..hdSBBBSSBBB.
    ..cdSSwkSSwk..
    ..ccdSSSSSSnn.
    ..cBBBSSSBBnn.
    ..cBBBBBBBBBc.
    ..cBccmmmmccB.
    ..cBBcccBBcc..
    ...cBccBccc...
    ....ccccc.....`),
  bob: rowsOf(`
    ....hhhhhh....
    ...hhhhhhhh...
    ..hhhhhhhhhh..
    ..hhhhhhhhhh..
    ..HhhhhhhhhhD.
    ..HhhDSSSSDhD.
    ..HhhDSbbSSbb.
    ..hhhdSwkSSwk.
    ..hhhdSSSSSSn.
    ..DhhdSSrrrS..
    ..DDDddssss...`),
  curls: rowsOf(`
    ...hhhHhhhh...
    ..HHhhhhhhhh..
    .HHhhhhhhhhhD.
    .HhhhhhhhhDDD.
    .hhhhDSSSSDDD.
    .hhhDSbbSSbb..
    .hhhdSwkSSwk..
    .hhhdSSSSSSSn.
    ..hDdSpSSSpnn.
    ..DD4dSrrrrS..
    ...D4ddssss...`),
  scarf: rowsOf(`
    ....111222....
    ...11222222...
    ..1122222222..
    ..1222222233..
    .1122hhhhh23..
    .122hSSSSSS3..
    .122dBBSSBBB..
    .122dSwkSSwk..
    .122dsSSSSSnn.
    .2233sSmmmSn..
    ..2233ddsss...
    ...12244......
    ..22..3.......`),
  burly: rowsOf(`
    ....SSSSSS....
    ...SnnSSSSs...
    ..SSnSSSSSSs..
    ..sSSSSSSSSs..
    ..sSbbbSSbbbb.
    ..dsSSwkSSwk..
    ..ddSSSSSSSnn.
    ...dsScccccnn.
    ...dBccccccc..
    ...dcccmmmcc..
    ...dddsssss...`),
  jowls: rowsOf(`
    ....hhhhhh....
    ...hhhhhhhh...
    ..hhhhhhhhhh..
    ..hhhhhhhhhh..
    ..hhSSSSSSSS..
    ..hdSBBSSSBBB.
    ..SsdSwkSSwk..
    ..SddSSSSSSnn.
    ..dsSSBBBBBnn.
    ...dSSsmmmsS..
    ...ddsssssss..`),
  pigtails: rowsOf(`
    .......hhhhh......
    .hH..hhHHhhhh..hh.
    hHhh.hHhhhhhhh.hhh
    hhhh4hhhhhDDDD4hhD
    hhh.4hDSSSSSDh4.hD
    hh...dSbbSSbb...hD
    hD...dSwkSSwk...D.
    .D...dSSSSSSn.....
    .....dpSrrrpn.....
    ......ddsss.......`),
  jaw: rowsOf(`
    ....HHHhhh....
    ..HHhhhhhhhD..
    ..HhhhhhhhhD..
    ..hhhDhhDDDD..
    ..hhDSSSSSSS..
    ..hcsbbbSSbbb.
    ..cdSSwkSSwk..
    ..cdsSSSSSSnn.
    ..ccsSSSSSSnn.
    ..cttSmmmmtt..
    ...ctttttttt..`),
  mop: rowsOf(`
    ....hhHhhh....
    ..hhHHhhHhhh..
    .hHHhhhhhhhhh.
    .hHhhDhhhhDhhD
    .hhhDhhDhhhDD.
    .hhhDSSShSShD.
    .hhhdSwkShwk..
    .hhhdSSSSSSSn.
    ..hhdSpSSSSpn.
    ..DhddSmmmmS..
    ...D.ddssss...`),
  horn: rowsOf(`
    ....SSSSSS....
    ...SnnSSSSs...
    ..SSnSSSSSSs..
    ..sSSSSSSSSs..
    ..hdBBSSSBBB..
    ..hdSSwkSSwk..
    ..hddSSSSSSnn.
    ..dddppSSSSnn.
    ...dpBBBBBBBB.
    ...dsScmmmcS..
    ...ddsssssss..`),
} as const satisfies Record<string, readonly string[]>;
export type Face = keyof typeof FACES;

/** Hats for the passers-by, laid over the top rows of a head. */
export const HATS = {
  cap: rowsOf(`
    ....111122....
    ..1112222222..
    ..1222222222..
    ..h2233333333.`),
  beret: rowsOf(`
    ......3.......
    ..11122222....
    .1112222222...
    ..3333333333..`),
  tammy: rowsOf(`
    ......44......
    ...11112222...
    ..1222222222..
    ..4434434434..`),
  /** Yesterday's news, folded into the shape of what is on the steeple. */
  paper: rowsOf(`
    ....111122....
    ....112223....
    ...11111222...
    ...11221223...
    ...44444444...
    .111111222222.
    ..3333333333..`)
} as const;
/**
 * How high over the top of his trunk the crown of each head goes. Whoever has a
 * head with fewer rows than that has the difference in his legs.
 */
export const CROWN: Record<Face, number> = { lad: 14, long: 14, topknot: 15, man: 13, oldbeard: 13, bob: 13, curls: 13, scarf: 13, burly: 14, jowls: 14, pigtails: 11, jaw: 13, mop: 13, horn: 14 };
/** How far a beard, a plait or a knot hangs below the neck. */
export const HANG: Partial<Record<Face, number>> = { long: 3, oldbeard: 3, scarf: 2 };
