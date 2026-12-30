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
    ......HHHh....
    ...hHHHhhhhh..
    ..hHhhhhhhhhh.
    ..hhhhDhhhDhD.
    ..hhDSSSSSSS..
    ...hsbbSSSbbS.
    ...hggggSgggg.
    ...dgwkgggwkg.
    ...dsggSSSggSn
    ....sSSSSSSnnn
    ....dsSSmmmm..
    .....dssssd...
    .....sss......
    .....ddd......`),
  long: rowsOf(`
    ....hhhhhh....
    ...hHHHhhhhh..
    ..hHHhhhhhhhh.
    ..hHhhhhHhhhD.
    .hHhhhDSSShhh.
    .hHhhDSbSSSbS.
    .hHhhdbbSSSbb.
    .hhhhdwkSSSwk.
    .hhhDdpSSSSpSn
    .hhhDdsSSSSSS.
    .DhhhDdsSrrr..
    ..hHhhDdsss...
    ..hHhhDddd....
    ..DhhhD.......
    ...DhhD.......
    ....DD........`),
  topknot: rowsOf(`
    ..hHhh........
    .hHHhhh.......
    .hhhhhD.......
    ..DDhHHhhhh...
    ..hhHHHhhhhh..
    ..hHhhhhDSSS..
    ..hhhhDSbbSbb.
    ..hhhdSSSSSSS.
    ..DhhdbbkSbbk.
    ...hddwkSSSwk.
    ....dSSSSSSSnn
    ....dppSSSSpp.
    ....ddsSrrrr..
    .....ddssss...
    ......ddd.....`),
  man: rowsOf(`
    ....hhhhhh....
    ...hHHhhhhh...
    ..hhhhhhhhhh..
    ..hhhhhhhhhh..
    ..hhsSSSSSSS..
    ..hdbbbSSbbb..
    ..hdSwkSSSwk..
    ..DdSSSSSSnnn.
    ...dpSccccnnn.
    ...dscccccccc.
    ...dssSmmmmsd.
    ...ddsssssssd.
    ....ddddddd...`),
  oldbeard: rowsOf(`
    ....hhhhhh....
    ...hHHhhhhh...
    ..hhhhhhhhhh..
    ..hhhhhhhhhh..
    ..hhsSSSSSSS..
    ..hdBBBSSBBB..
    ..cdSwkSSSwk..
    ..ccdSSSSSnnn.
    ..ccBBSSSBnnn.
    ..cBBcBBBBBBc.
    ..cBccmmmmccB.
    ..ccBcccccBcc.
    ...cBcBccBcc..
    ....ccBcBcc...
    .....cBccc....
    ......cc......`),
  bob: rowsOf(`
    ....hhhhhh....
    ...hHHhhhhh...
    ..hhhhhhhhhh..
    ..hhhhhhhhhh..
    ..hHHhhhhhhhh.
    ..hHhhhhhhhhh.
    ..hhhDbbSSSbb.
    ..hhhdwkSSSwk.
    ..hhhdSSSSSSSn
    ..hhhdpSSSSpS.
    ..DhhhdsSrrr..
    ...DDDddsss...
    .....dddd.....`),
  curls: rowsOf(`
    ...hhH.hhHh...
    .hHHhhhhHHhhh.
    hHHhhDhhHhhhhh
    hHhhhhhhhhDhhD
    .hhDhhhDhhhhhD
    hhHhDSSSSSSDD.
    hHhhDbbSSSSbb.
    hhhDdSwkSSSwk.
    .hhhdSSSSSSSnn
    hhDhdspSSSSpnn
    .DD4dssSrrrr..
    ...4.dsssssd..
    .....ddddd....`),
  scarf: rowsOf(`
    ....112222....
    ...11222222...
    ..1122222222..
    ..1222222223..
    .1122hhhhh23..
    .122hsSSSSs2..
    .122dBBSSSBB..
    .1223wkSSSwk..
    .1223dsSSSdsnn
    ..223spSSSpnnn
    ..223ddsmmmd..
    ..12233dsSSSs.
    ...12223ddd...
    ....424.......
    ...22.23......`),
  burly: rowsOf(`
    ....sSSSSs....
    ...SnnSSSSs...
    ..sSnSSSSSSs..
    ..sSSSSSSSSS..
    ..sSSSSSSSSS..
    ..dSbbbSSbbbb.
    ..ddSsdSSSsd..
    .SddSwkSSSwk..
    .sSdSSSSSSSnnn
    ..ddsScccccnn.
    ...dBcccccccB.
    ...dcdSmmmmdc.
    ...dssssssssd.
    ....dddddddd..`),
  jowls: rowsOf(`
    ....hhhhhh....
    ...hhhhhhhh...
    ..hhhhhhhhhh..
    ..hhhhhhhhhh..
    ..hhSSSSSSSs..
    ..hdBBSSSSBBB.
    .SSdSddSSSdd..
    .sddSwkSSSwk..
    .dSdsSSSSSSnnn
    ..ddsdBBBBBnnn
    ...ddBcccccBB.
    ...dsdmmmmsd..
    ...ddsSSSssd..
    ....dddddd....`),
  pigtails: rowsOf(`
    .......hhhhh......
    .hH..hhHHhhhh..hh.
    hHhh.hHHhhhhhh.hhh
    Hhhh4hhhhDhhhD4hhD
    hhh.4hDSSSSSDh4.hD
    hhD..dSbbSSbb...hD
    hD...dSwkSSwkS..D.
    .D...dpdSSSdpn....
    .....ddsSrrrs.....
    .......ddsss......
    ........ddd.......`),
  jaw: rowsOf(`
    .......HHhh...
    ...hhHHHhhhhh.
    ..hHHhhhhhhhD.
    ..hhhhDhhhDh..
    ..hhDSSSSSSS..
    ..hhsbbbSSbbb.
    ..ccdSwkSSSwk.
    ..ccdSSSSSSnn.
    ..ccdsSSSSSSnn
    ..cctsSmmmmm..
    ...cttttttttt.
    ....dtttttttt.
    .....ddddd....`),
  mop: rowsOf(`
    .....hhHhh....
    ...hhHHhhHhh..
    ..hHHhhHhhhhh.
    .hHhhhhhhHhhhh
    .hHhhDhhhhDhhD
    .hhhhDhhDhhDh.
    .hhhDDhDShhDh.
    .hhhdSDwkShwk.
    .hhhdSSSSSSSnn
    ..hhdspSSSSpS.
    ..DhDdsSmmmm..
    ...D.dssssrr..
    .....dddd.....`),
  horn: rowsOf(`
    ....sSSSSs....
    ...SnnSSSSs...
    ..sSnSSSSSSs..
    ..sSSSSSSSSS..
    ..sSdSSSSdSS..
    ..hdBBSSSBBB..
    ..hdSddSSSdd..
    .ShdSwkSSSwk..
    .sddSSSSSSSnn.
    ..ddpppSSSnnn.
    ..ddppBBBBBnn.
    ...dcBcccccBB.
    ...ddsdmmmd...
    ....dssssd....`),
} as const satisfies Record<string, readonly string[]>;
export type Face = keyof typeof FACES;

/** Hats for the passers-by, laid over the top rows of a head. */
export const HATS = {
  cap: rowsOf(`
    ....1111222...
    ..111222222222
    ..122222222222
    ..h2233333333.`),
  beret: rowsOf(`
    .....3........
    .11112222222..
    111222222222..
    ..33333333333.`),
  tammy: rowsOf(`
    ......44......
    ..1111222222..
    .112222222222.
    ..4434434434..`),
  /** Yesterday's news, folded into the shape of what is on the steeple. */
  paper: rowsOf(`
    ...111111222..
    ...112112223..
    ...111111222..
    ...112212223..
    ...444444444..
    .111111122222.
    ..33333333333.`)
} as const;
/** How far a beard, a plait or a knot hangs below the neck. */
export const HANG: Partial<Record<Face, number>> = { long: 3, oldbeard: 3, scarf: 2 };
