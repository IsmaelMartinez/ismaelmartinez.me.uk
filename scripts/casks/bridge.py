#!/usr/bin/env python3
"""Whoever is at the bridge, as letters: writes ramon-art.ts and goat-art.ts.

Heads, hands, feet and sheep are drawn here a letter to a pixel. Trunks, sleeves
and trousers are straight-edged planes, one tone each (`poly`), with their folds,
cuffs and corners put on by hand (`line`, `put`). Everybody faces left, with the
light in front of them and above; their feet are either side of x = 32 on y = 78.

    python3 scripts/casks/bridge.py
"""
class Pic:
    def __init__(s): s.g={}
    def poly(s,c,pts,only=None):
        ys=[p[1] for p in pts]; xs=[p[0] for p in pts]
        for y in range(int(min(ys))-1,int(max(ys))+2):
            for x in range(int(min(xs))-1,int(max(xs))+2):
                cx,cy=x+.5,y+.5; ins=False; j=len(pts)-1
                for i in range(len(pts)):
                    xi,yi=pts[i]; xj,yj=pts[j]
                    if (yi>cy)!=(yj>cy) and cx<(xj-xi)*(cy-yi)/(yj-yi)+xi: ins=not ins
                    j=i
                if ins: s.set(x,y,c,only)
        return s
    def set(s,x,y,c,only=None):
        if only is not None and s.g.get((x,y),'.') not in only: return
        if c=='.': s.g.pop((x,y),None)
        else: s.g[(x,y)]=c
    def line(s,c,*pts,only=None):
        for (x0,y0),(x1,y1) in zip(pts,pts[1:]):
            n=max(abs(x1-x0),abs(y1-y0),1)
            for k in range(n+1): s.set(round(x0+(x1-x0)*k/n),round(y0+(y1-y0)*k/n),c,only)
        return s
    def put(s,x,y,rows,only=None):
        for j,r in enumerate(rows.split() if isinstance(rows,str) else rows):
            for i,c in enumerate(r):
                if c!='.': s.set(x+i,y+j,'.' if c=='_' else c,only)
        return s
    def out(s):
        xs=[k[0] for k in s.g]; ys=[k[1] for k in s.g]
        l,r,t,b=min(xs),max(xs),min(ys),max(ys)
        return l-32,t-78,[''.join(s.g.get((x,y),'.') for x in range(l,r+1)) for y in range(t,b+1)]
import math, os
A={}
def put(name,x,y,rows): p=Pic(); p.put(x,y,rows.split()); A[name]=p; return p
HX,HY=1,9   # where the head's own frame begins
# ================ head, by hand ================
put('skull',HX,HY+7,"""
......1111111111111112222.......
.......11111111111111122223.....
......111111111111111222233.....
......111111111111112222333.....
......111111111111112222333.....
......11111NN1111111222233......
......111NNNNN111112222233......
......222NNNNNn22222222233......
......222NNNNnn22222222233......
.....NNNNNNNnnn22222222233......
.....NNNNNNnnnn22222222333......
.....NNNNNNnnnn22222223333......
..NNNNNNNNNnnnj22222222333......
..NNNNNNNNnnnnj22222222333......
..NNNNNNNNnnnjj22222222333......
..nnnnnnnnnnnjj22222222334......
..nnnnnnnnnnjjj22222222334......
....jjjjjjjjj22222222222334......
....11222222222222222222334.....
....11122222222222222222333.....
....12222222222222222223333.....
.....2222223333333333333344.....
......33333333333333334444......
........333333334444444.........
""")
ear=Pic(); ear.put(25,20,"""
222.........
12222.......
1132222.....
11443222....
113443222...
2133443222..
.2133443222.
..213344333.
...22133443.
....2222333.
......22.33.
""".split())
A['ear']=ear
# behind it, a pencil
put('pencil',22,7,'rrq.... rrq.... .Ggg... .GGg... .GGg... ..GGg.. ..GGg.. ..GGg.. ...GGg. ...GGg. ...GGg. ....Tt. ....Tt.')
wild=Pic(); wild.put(HX,HY,"""
...........aabaa...aaab.........
........aaaabbbbaabaabbbba......
.......aabbbbbbbbbbbbbbbbbbc....
......aabbbcbbbbbcbbbbcbbbbcc...
......abbccbbbcbbbbbcbbbbcbccd..
......abc1cbb11cbbb1cbbbccbccd..
......cc1111b1111b111c2bc2ccdd..
......d..................cdd....
""".split())
A['wild']=wild
neat=Pic(); neat.put(HX,HY,"""
................................
..........aaaaaabaaaaaaa........
.......aaabbbbaacbbbbbbbabb.....
......aabbbbaabcabbbbbbbbbbcc...
......abbbaabbc1caabbbbbbbbbcc..
......bbaabbcc111ccaaabbbbbccc..
......cbbccc1111111ccbbabbccdd..
......c1c.............ccccccd...
""".split())
neat.put(3,10,'.FF.. FYF.. FFF.. .Fc..'.split()); neat.put(25,8,'.hh.. hYYh. hYYh. .hhh. ..c..'.split())
A['neat']=neat
def face(name,r,rows):
    q=Pic(); q.put(HX,HY+r,rows.split()); A[name]=q
# eyes: rows 8..13
face('eyesMild',8,"""
.......1111bbb1bbbb1............
......1bbbbb1111bbbbbb..........
......bbb333111133333bb.........
......133333111333333322........
......3HHkk1NN1HHHkkH3..........
......2AHkk1NNN1AHkkA2..........
""")
face('eyesCross',8,"""
......bbb1111111111bbbb.........
......bbbbbb111bbbbbbbb.........
......1333bbbbbbbbb3333.........
......3AAAkbb1bbkkAAAA32........
......2HHkkNNN1HkkHHHH2.........
......122222NNN1222222..........
""")
face('eyesRound',8,"""
......1bbbb111111bbbbb..........
......b1111111111111111b........
......1HHHH1111HHHHHH1..........
......HHHHHH11HHHHHHHA..........
......HHkkHHNNHHHkkHHA..........
......2HkkA1NNNHHkkHA2..........
""")
face('eyesShut',8,"""
.......11111111111111...........
......1bbbbb111bbbbbb1..........
......bbb222111122222bb.........
......122222111222222222........
......244444NN14444443..........
......2222221NNN222222..........
""")
face('eyesTight',8,"""
......111111bb1bb111111.........
......bbbbbbb111bbbbbbb.........
......b22222111122222bb.........
......4422221113222244..........
......2244442NN2444422..........
......4422222NNN222244..........
""")
face('eyesGlad',8,"""
......11bbb111111bbbb1..........
......bbb1bb1111bbb1bbb.........
......b111111111111111b.........
......1144411111144442..........
......1411141NN14111142.........
......2222222NNN222222..........
""")
face('eyesAway',8,"""
.......1111bbb1bbbb1............
......1bbbbb1111bbbbbb..........
......bbb333111133333bb.........
......133333111333333322........
......333333NN13333333..........
......2AkkH1NNN1AkkHA2..........
""")
face('glasses',14,"""
.....GGGGG.....GGGGGGGGgggggg...
.....GLLG......GLLLLLg..........
.....GLG........gLLLg...........
.....gg..........ggg............
""")
face('askew',12,"""
.....................gggggg.....
..................GGGGg.........
..............GGGGLLLg..........
......G.......GLLLLLLg..........
.....GG........gLLLgg...........
....GLG.........ggg.............
....GLLG........................
.....GGG........................
""")
# mouths: row 23 on
face('shut',23,"""
...............................
................................
....1oooooooooooooooo2..........
....11T22222222222T222..........
....11TT222222222TT222..........
""")
face('half',23,"""
...............................
.....2ooooooooooooooo2..........
....1oOOOOOOOOOOOOOOo2..........
....1oTOpppppppppOTOo2..........
....11TToooooooooTT222..........
....1222222222222222223.........
""")
face('wide',23,"""
...............................
.....ooooooooooooooooo..........
....1oOTTTtTTTtTTTtOOo2.........
....1oOOOOOOOOOOOOOOOo2.........
....1oTOOppppppppOOTOo2.........
....1oTTpppppppppppTTo2.........
....11Toooooooooooooo22.........
.....2222222222222222333........
.......333333333333334444.......
""")
face('roar',22,"""
...............................
....ooooooooooooooooooo.........
....oOTTTtTTTtTTTtTTTOo2........
....oOTTtOTTtOTTtOTTtOo23.......
...1oOOOOOOOOOOOOOOOOOo23.......
...1oOOOOOOOOOOOOOOOOOo23.......
...1oOOOOOppppppppOOOOo23.......
...1oTOOpppppppppppOOTo23.......
...1oTTppppppppppppOTTo33.......
...11TTOpppppppppppOTT234.......
....11Tooooooooooooooo234.......
....12222222222222222233........
......333333333333334444........
.........4444444444444..........
""")
face('smile',23,"""
...............................
....o2222222222222222o..........
....1o22222222222222o2..........
....11ooT222222222Too2..........
....112TTooooooooTT222..........
....1222222222222222223.........
""")
face('grin',23,"""
...............................
....oooooooooooooooooo..........
....1oTTTtTTTtTTTtTTo2..........
....11oTTtTTTtTTTtTo22..........
....112oooooooooooo222..........
....1222222222222222223.........
""")
face('small',23,"""
...............................
....1222222222222222223.........
....1222222oooo222222223........
....122222oOOOOo22222223........
....122222oOppOo22222223........
....1222222oooo222222233........
.....222222222222222233.........
""")
# ================ tenants, by hand ================
put('grazes',37,-1,'....hhhhh. ...hhhhhhh .KKhhhhhhi KKKKhhhhii KHKKhiiii. .KK.K...K. .KK.K...K.')
put('looksUp',36,-3,'.hhh...... KKKKK..... .HKH.hhhh. .KKKhhhhhh ..Khhhhhhi ...hhhhhii ...iiiiii. ....K...K. ....K...K.')
put('grazes2',52,5,'.hhhhh.... hhhhhhh... hhhhhhiKK. hhhhiiKKKK .iiiiiKKHK .K...K.KK. .K...K....')
put('looksUp2',52,3,'......hhh. .....KKKKK .hhhh.HKH. hhhhhhKKK. hhhhhhiK.. hhhhhii... .iiiiii... .K...K.... .K...K....')
# ================ body ================
def body(lean=0):
    p=Pic(); t=lambda pts:[(x+(-lean)*(60-y)/50,y) for x,y in pts]
    po=lambda c,pts,only=None:p.poly(c,t(pts),only)
    at=lambda x,y:(round(x-lean*(60-y)/50),y)
    ln=lambda c,*pts,only=None:p.line(c,*[at(*q) for q in pts],only=only)
    def pt(x,y,rows):
        for j,r in enumerate(rows.split()): X,Y=at(x,y+j); p.put(X,Y,[r])
    po('w',[(9,38),(11,38),(11,31),(14,31),(14,25),(18,25),(18,20),(22,20),(22,15),(27,15),(27,11),(31,11),(31,7),(39,7),(39,5),(49,5),(49,8),(52,8),(52,11),(58,11),(58,19),(60,19),(60,50),(57,50),(57,55),(54,55),(54,60),(17,60),(13,60),(13,54),(9,54)])
    po('x',[(56,16),(60,26),(60,37),(53,37),(53,22)])
    po('W',[(9,46),(11,36),(18,28),(22,28),(17,40),(15,50),(12,52)])
    # the open collar over the waistcoat
    po('s',[(30,30),(47,18),(51,36),(61,35),(60,50),(55,60),(17,60),(13,56),(24,47)])
    po('s',[(9,46),(12,38),(17,46),(20,60),(17,60),(11,54)])
    po('S',[(9,46),(12,38),(16,46),(17,54),(14,55)])
    po('u',[(48,34),(61,34),(60,50),(55,60),(42,60),(47,50)],only='s')
    po('U',[(55,36),(61,35),(60,50),(55,60),(47,60),(53,50)],only='su')
    for x0 in (28,33,38,43,48):
        pts=((x0+4,20),(x0+4,34),(x0+2,35),(x0+2,48),(x0,49),(x0,60))
        ln('S',*pts,only='s'); ln('s',*pts,only='u'); ln('u',*pts,only='U')
    # creases where it is buttoned over more than it was cut for
    po('u',[(14,57),(22,58),(40,58),(40,60),(17,60)],only='sS')
    ln('u',(20,48),(26,46),(31,46),only='sS'); ln('u',(21,54),(27,53),(33,54),only='sS')
    pt(16,45,'uW.. uWWu uwwu .GGu .Ggu .uu. uWWu uWwu .wGG .uGg ..uu')
    # a tie, tucked in so that nobody will notice
    po('r',[(13,38),(20,38),(20,45),(17,48),(14,45)]); po('R',[(13,38),(16,38),(16,46),(14,45)]); po('q',[(19,38),(21,38),(20,46),(18,47)])
    # moss
    po('b',[(18,25),(18,20),(22,20),(22,15),(27,15),(27,11),(31,11),(31,7),(35,7),(35,5),(49,5),(49,8),(52,8),(52,11),(58,11),(58,19),(61,19),(61,27),(57,27),(57,21),(53,21),(53,25),(49,25),(49,19),(44,19),(44,22),(40,22),(40,18),(34,18),(34,22),(28,22),(28,19),(23,19),(23,25)])
    po('a',[(22,18),(22,15),(27,15),(27,11),(31,11),(31,7),(35,7),(35,4),(49,4),(49,8),(42,8),(42,10),(36,10),(36,13),(31,13),(31,16),(27,16),(27,18)])
    po('c',[(52,11),(58,11),(58,19),(61,19),(61,27),(57,27),(57,21),(55,21),(55,15),(52,15)])
    for x,y in ((24,21),(33,14),(39,17),(46,13),(52,22)):
        ln('c',(x,y),(x+2,y),only='ab'); ln('a',(x-1,y-2),(x,y-2),only='b')
    # a belt on its last hole
    p.poly('l',[(16,59),(54,59),(54,63),(17,63)]); p.poly('e',[(16,61),(54,61),(54,63),(17,63)]); p.poly('e',[(44,59),(54,59),(54,63),(44,63)])
    p.put(17,58,'GGGGG GeeeG GeeeG GeeeG ggggg'.split())
    return p
A['body']=body(); A['forward']=body(6); A['back']=body(-5)
# ================ legs ================
def foot(p,x,y,kind='flat'):
    if kind=='flat': p.put(x,y,"""
.........111122222333..
.....111111222222333333
..11111222222222333333.
TT1TT1TT12222333333333.
TT3TT3Tt322233333333444
tt4tt4tt444444444444444""".split())
    elif kind=='heel': p.put(x,y-2,"""
..TT...................
.TT1TT.................
.tt1TT1TT....112223333.
..3111tt1111122222333..
...3311112222222333333.
.....333322223333333444
........333333333444444
...........444444444444""".split())
    else: p.put(x,y-4,"""
.............1112233....
...........1111222333...
..........1112222233333.
.........11122222333333.
.......111222223333344..
TT1TT1TT2222333333444...
TT3TT3Tt33333333344.....
tt4tt4tt44444444........""".split())
RAG='S.ss.uu.uu.uuu SSssss.uuu.uu.'
def stand(x):
    p=Pic()
    foot(p,x-8,72)
    p.poly('2',[(x+3,69),(x+13,69),(x+13,73),(x+3,73)],only='.'); p.poly('4',[(x+3,69),(x+14,69),(x+14,72),(x+3,72)],only='23')
    p.poly('s',[(x,57),(x+17,57),(x+17,63),(x+16,70),(x+1,70),(x+2,64)])
    p.poly('S',[(x,57),(x+4,57),(x+6,63),(x+4,70),(x+1,70),(x+2,64)])
    p.poly('u',[(x+11,57),(x+17,57),(x+17,63),(x+16,70),(x+10,70),(x+12,64)])
    p.line('u',(x+4,64),(x+9,66),only='sS'); p.line('U',(x+10,65),(x+16,63),only='u')
    if x>30: p.put(x+5,64,'llllle lGllGe llllle lGleGe .leee.'.split())
    p.put(x+1,70,'SS.ss.suu.uu.uu .S..s..uu....u.'.split())
    return p
A['nearLeg']=stand(37); A['farLeg']=stand(17)
WALK=[(-12,0,'heel',-5),(-6,0,'flat',-3),(0,0,'flat',0),(6,0,'flat',2),(11,0,'toe',2),(7,4,'toe',-2),(-2,6,'toe',-6),(-10,4,'heel',-7)]
def stride(x,k):
    dx,up,kind,knee=WALK[k]; p=Pic(); fy=78-up
    foot(p,x-8+dx,72-up,kind)
    ax=x+dx+(3 if kind!='toe' else 7); ay=72-up-(2 if kind=='toe' else 0); kx=x+knee; ky=66-up//3
    p.poly('2',[(ax,ay-6),(ax+10,ay-6),(ax+10,ay+1),(ax,ay+1)],only='.'); p.poly('4',[(ax,ay-6),(ax+10,ay-6),(ax+10,ay-1),(ax,ay-1)],only='23')
    hem=ay-3; hx=round((kx*1+ax-2*1)/2)
    p.poly('s',[(x,56),(x+17,56),(kx+16,ky),(ax+13,hem),(ax-1,hem),(kx,ky)])
    p.poly('S',[(x,56),(x+4,56),(kx+4,ky),(ax+3,hem),(ax-1,hem),(kx,ky)],only='s')
    p.poly('u',[(x+11,56),(x+17,56),(kx+16,ky),(ax+13,hem),(ax+8,hem),(kx+11,ky)],only='s')
    p.line('u',(kx+3,ky),(kx+9,ky+1),only='sS')
    p.put(ax-1,hem,'SS.ss.suu.uu.u .S..s..uu...u.'.split())
    return p
for k in range(8): A[f'near{k}']=stride(32,k)
def shifted(p,dx,dy=0):
    q=Pic(); q.g={(x+dx,y+dy):c for (x,y),c in p.g.items()}; return q
# sitting: thighs along the ground, and the soles of him
def sat(x,y):
    p=Pic()
    # A knee up, with the light on it, and the back of the thigh in the dark.
    p.poly('s',[(x+8,y+14),(x+8,y+3),(x+13,y-6),(x+22,y-9),(x+31,y-4),(x+45,y),(x+46,y+14)])
    p.poly('S',[(x+8,y+8),(x+8,y+3),(x+13,y-6),(x+22,y-9),(x+31,y-4),(x+45,y),(x+38,y+3),(x+29,y),(x+21,y-4),(x+15,y-1),(x+12,y+8)])
    p.poly('u',[(x+17,y+14),(x+20,y+4),(x+28,y+6),(x+46,y+9),(x+46,y+14)]); p.poly('U',[(x+19,y+14),(x+22,y+8),(x+31,y+11),(x+36,y+14)])
    p.line('u',(x+33,y),(x+36,y+4),(x+35,y+7),only='sS'); p.line('u',(x+39,y+2),(x+41,y+6),only='sS'); p.line('u',(x+24,y-1),(x+27,y+3),only='sS')
    p.put(x+15,y-5,'llllll. lGllGle lllllle .lGllGe .llllee'.split())
    p.put(x-3,y-5,"""
.TT.TT.......
.TT.TT.TT....
.11111.TT.TT.
.11222122.TT.
11222222222T.
11222222222223
11122222222223
.1112233222233
.1122233322233
.1122233322234
.1122223222234
.1112222222334
.1112222222334
..112222223334
..111222223344
..112222223344
..11222222334.
...1222222334.
....22223334..""".split())
    return p
A['nearSat']=sat(11,64); A['farSat']=sat(-5,61)
# ================ arms ================
def quad(p,a,b,w0,w1,tones):
    """A stretch of limb with a side to the light, a side away from it, and corners."""
    (x0,y0),(x1,y1)=a,b; L=math.hypot(x1-x0,y1-y0) or 1; ux,uy=(x1-x0)/L,(y1-y0)/L; nx,ny=-uy,ux
    if nx*-.8+ny*-.6<0: nx,ny=-nx,-ny     # n points at the light
    e=lambda q,k,w:(q[0]+nx*w*k,q[1]+ny*w*k)
    lit=max(0,nx*-.8+ny*-.6)
    p.poly(tones[1],[e(a,.5,w0),e(b,.5,w1),e(b,-.5,w1),e(a,-.5,w0)])
    p.poly(tones[0],[e(a,.5,w0),e(b,.5,w1),e(b,.5-.34*lit,w1),e(a,.5-.24*lit,w0)])
    p.poly(tones[2],[e(a,-.5,w0),e(b,-.5,w1),e(b,-.16,w1),e(a,-.26,w0)])
    return ux,uy
HANDS=dict(
near=(6,2,"""
..1111222233..
.111122222333.
.1112222222334
11122222222334
11231222322344
1123122322334.
123.122322334.
12..122322334.
TT..122.23.34.
....122.23.34.
....TTt.Tt.tt."""),
far=(5,2,"""
.1111222233..
1111222222334
1112222222334
1122222232234
1122322322344
122322322.344
122322322.34.
1223223223tt.
122.22.22....
122.23.23....
TTt.Tt.tt...."""),
fist=(6,6,"""
11111111222222.
111114114222333
111124112422333
111241124122333
112241124122333
122441241242333
.2333333411233.
.111111111TT233
.12222222222334
..222222233344.
....33333444..."""),
point=(13,4,"""
.........11112222..
TT111111111122223..
TT112222222222233..
.33333332411222333.
........22411222334
.......122411222334
........33TT1222334
........22222223334
..........3333344.."""),
finger=(6,12,"""
..TT...........
..TT...........
.112...........
.112...........
.112..11.......
.112.112.22....
.1121121122233.
.1112112122233.
.11411412422333
.12241124122333
.12244124112333
..223333TT12333
..12222222223344
...22222333344.
....33333444..."""),
open=(8,12,"""
...TT...TT......
...11..T12..TT..
..112..112..12..
TT.112.112.112..
T12112.1121122..
.11211211211223.
.111211211122233
..11222222222233
..112233332222TT
..11233333322233
...1223333322333
...112223322334.
....11222222334.
....1112222334..
.....112222334.."""),
flat=(3,5,"""
.....1111222...
.TT1112222233..
T1111222222233.
.33331222222333
TT111122222233.
T1112222222233.
.33331122222333
.TT111222222334
..T112222223344
....3333333344."""),
offer=(13,7,"""
.........TT......
.........T12.....
.........112.....
........1122.....
TTT11111112222...
T1111111111122233
.444441111113233.
TT11111411111323.
T1111144111132333
.4444411111322333
..TT1111113223334
..44444333333344.
.......4444444..."""),
grip=(6,5,"""
...11112222..
.11122222233.
TT1112422233.
1111122242333
TT11122242333
.111122242333
TT1112242333.
.33331222333.
...3333344...
"""),
)
_x,_y,_r=HANDS['point']; HANDS['pointed']=(5,_y,' '.join(q[::-1].translate(str.maketrans('1234','1234')) for q in _r.split()))
def arm(S,E,H,hand,near=True,cloth=.62,w=None,lay=None,flip=False):
    p=Pic(); W=1 if near else .86
    hx,hy,rows=HANDS[hand]; rows=rows.split()
    d=math.hypot(H[0]-E[0],H[1]-E[1]) or 1
    # the forearm, thicker towards the hand
    C=(S[0]+(E[0]-S[0])*cloth,S[1]+(E[1]-S[1])*cloth)
    if cloth<1: quad(p,C,E,10*W,10*W,'234')
    quad(p,E,(H[0],H[1]),10*W,11*W,'123')
    # an elbow has a corner
    ux,uy=(E[0]-S[0]),(E[1]-S[1]); L=math.hypot(ux,uy) or 1
    p.poly('3',[(E[0]-4*W,E[1]-4*W),(E[0]+4*W,E[1]-4*W),(E[0]+5*W,E[1]+2*W),(E[0]+1,E[1]+5*W),(E[0]-4*W,E[1]+4*W)],only='.')
    p.put(round(H[0])-hx,round(H[1])-hy,rows)
    a=(S[0]-ux/L*4,S[1]-uy/L*4)
    T=(S[0]-ux/L*1,S[1]-uy/L*1); M=((S[0]+C[0])/2,(S[1]+C[1])/2)
    quad(p,a,T,12*W,14*W,'Wwx'); quad(p,T,M,13*W,15*W,'Wwx'); quad(p,M,C,15*W,13*W,'Wwx')
    e2=(C[0]+ux/L*3.6,C[1]+uy/L*3.6)
    quad(p,C,e2,15.5*W,15.5*W,'WWw')
    # what is folded back throws a line on what is not
    nx,ny=-uy/L,ux/L
    p.line('x',(round(C[0]+nx*6*W),round(C[1]+ny*6*W)),(round(C[0]-nx*6*W),round(C[1]-ny*6*W)),only='Wwx')
    side=1 if (E[0]-S[0])*(H[1]-E[1])-(E[1]-S[1])*(H[0]-E[0])>0 else -1
    ix,iy=-uy/L*side,ux/L*side   # towards the inside of the bend
    for k,(d0,d1) in enumerate(((2.5,1),(5.5,5))):
        q0=(C[0]-ux/L*d0+ix*6*W,C[1]-uy/L*d0+iy*6*W); q1=(C[0]-ux/L*(d1+3)+ix*(0-k),C[1]-uy/L*(d1+3)+iy*(0-k))
        p.line('x',(round(q0[0]),round(q0[1])),(round(q1[0]),round(q1[1])),only='Ww')
    if lay: lay(p)
    return p
def hangs(near):
    p=Pic()
    if near:
        p.poly('3',[(50,34),(59,34),(60,44),(57,56),(48,56),(49,44)])
        p.poly('2',[(50,34),(55,34),(54,46),(52,56),(48,56),(49,44)]); p.poly('4',[(58,38),(60,44),(57,56),(55,56),(57,44)])
        p.put(44,55,HANDS['near'][2].split())
        p.poly('w',[(46,21),(48,21),(48,18),(58,18),(58,21),(61,21),(61,38),(48,38),(46,30)])
        p.poly('W',[(46,21),(48,21),(48,18),(54,18),(54,21),(52,21),(50,33),(48,36),(46,30)]); p.poly('x',[(56,18),(58,18),(58,21),(61,21),(61,38),(55,38),(57,30),(57,23)])
        p.poly('W',[(47,35),(55,34),(55,39),(47,40)]); p.poly('w',[(54,34),(59,34),(59,39),(54,39)]); p.poly('x',[(58,34),(62,34),(62,39),(58,39)])
        p.line('x',(48,34),(54,33),(59,33),only='Ww'); p.line('x',(50,28),(53,30),(56,30),only='Ww')
    else:
        p.poly('2',[(3,40),(12,38),(12,50),(10,58),(2,58),(2,48)]); p.poly('1',[(3,40),(6,39),(5,50),(5,58),(2,58),(2,48)]); p.poly('3',[(9,40),(12,38),(12,50),(10,58),(8,58),(9,50)])
        p.put(0,58,HANDS['far'][2].split())
        p.poly('W',[(6,28),(14,26),(16,38),(3,41),(3,35)]); p.poly('x',[(11,28),(16,26),(16,38),(10,40)])
    return p
A['nearHangs']=hangs(True); A['farHangs']=shifted(hangs(False),5)
N=(54,24); F=(12,32)
A['nearFist']=arm((51,25),(53,44),(33,47),'fist')
A['farFist']=arm((10,33),(1,45),(-10,30),'fist',False)
def book(p):
    p.put(21,37,"""
..rr............
.rRWWWWWWW......
.rRWWxxxWWWW....
.rRWWWWWWWWw....
.rRWxxxxWWWw....
.rRWWWWWWWWw....
.rRWxxWWxxWw....
.rRWWWWWWWWw....
.qRRWWWWWWWw....
..qrRRRWWwww....
...qqrrrrrrr....
.....qqqqqqq....""".split())
    x,y,r=HANDS['grip']; p.put(33,41,r.split())
A['nearBook']=arm((51,25),(54,47),(41,47),'grip',lay=book)
A['farPoint']=arm((9,31),(-2,34),(-14,24),'finger',False)
A['nearUp']=arm((51,22),(66,17),(66,6),'open',cloth=.66)
A['farUp']=arm((6,26),(-8,21),(-12,8),'open',False,cloth=.66)
A['nearProud']=arm((52,26),(62,41),(47,37),'grip')
A['farProud']=arm((12,32),(-2,44),(9,52),'grip',False)
A['nearBelly']=arm((52,25),(56,43),(33,47),'flat')
A['farBelly']=arm((12,33),(4,45),(14,51),'flat',False)
A['nearClasp']=arm((52,25),(57,44),(38,50),'point')
A['farClasp']=arm((11,33),(0,45),(9,52),'pointed',False)
A['nearCheek']=arm((52,26),(50,48),(25,45),'fist')
A['nearFace']=arm((52,26),(51,48),(23,45),'finger')
A['nearEar']=arm((52,25),(60,41),(36,33),'open')
A['nearHeart']=arm((52,25),(55,43),(30,44),'flat')
A['nearProp']=arm((53,28),(63,43),(62,56),'near')
A['farLimp']=arm((11,33),(2,43),(6,50),'far',False)
A['nearCover']=arm((52,26),(57,40),(46,45),'grip')
A['farCover']=arm((12,33),(7,42),(20,45),'grip',False)
A['nearPush']=arm((50,27),(42,47),(17,45),'offer')
A['farPush']=arm((8,31),(-4,38),(-16,30),'offer',False)
A['farOffer']=arm((10,33),(1,44),(-9,37),'offer',False)
A['nearHair']=arm((52,25),(60,36),(30,18),'fist')
A['nearUnder']=arm((52,25),(60,47),(30,61),'flat'); A['farUnder']=arm((11,33),(0,45),(10,57),'grip',False)
A['nearFore']=arm((52,25),(51,42),(36,53),'near'); A['nearAft']=arm((53,25),(60,39),(62,53),'near')
A['nearFore1']=arm((52,25),(54,43),(46,55),'near'); A['nearAft1']=arm((52,25),(57,41),(58,55),'near')
A['farFore1']=arm((10,33),(5,45),(1,55),'far',False); A['farAft1']=arm((12,33),(9,45),(12,56),'far',False)
A['farFore']=arm((11,33),(4,45),(-4,53),'far',False); A['farAft']=arm((13,33),(11,45),(16,55),'far',False)
# ================ what he wears ================
A['tieOut']=put('tieOut',13,40,"""
.RrrrrR.
.RRrrq..
..Rrq...
..Rrrq..
.RRrrq..
.GGGGgg.
.RRrrrq.
.RRrrrq.
.RRrrrq.
.GGGGGgg
.RRrrrrq
.RRrrrrq
.RRrrrrq
.GGGGGgg
RRrrrrrq
RRrrrrrq
.RRrrrq.
..Rrrq..
...rq...""")
sc=Pic()
sc.poly('r',[(6,39),(12,37),(24,40),(34,36),(44,26),(50,21),(55,28),(48,38),(38,47),(26,51),(13,49),(6,45)])
for (x,y),c in list(sc.g.items()):
    a=math.atan2(y-12,x-22); s_=int((a+7)*5.2)%2
    lit=y<40+(x-6)*-.0 and x<26 or (x>=26 and (y-37+(x-34)*.95)<1)
    low=(x<30 and y>45) or (x>=30 and (y-46+(x-38)*.8)>0)
    sc.g[(x,y)]=('W' if lit else 'x' if low else 'w') if s_ else ('R' if lit else 'q' if low else 'r')
A['scarf']=sc
st=Pic()
for j in range(26):
    for i in range(11):
        cream=(j//4)%2; c=('W','W','w','x') if cream else ('R','r','r','q')
        st.set(29+i+(1 if 8<j<16 else 0),44+j-6,c[0 if i<2 else 3 if i>8 else 1 if i<6 else 2])
st.put(29,64,'w.w.w.x.x.x w.w.w.x.x.x'.split())
A['scarfEnd']=st
put('thistle',24,2,'..F.F.F.. .FfFfFfq. .fFfFfqq. ..FfFfq.. ..ccccc.. .acbcbcd. .cbcbccd. ..cccdd.. ....cd... ....cd... ...cd....')
put('tear',9,24,'z Z')
put('stream',8,23,'.zz .zZ .zZ zzZ zZZ zZ. zZ. zZ. zZ. ZZ. .Z.')
put('stream2',21,23,'zz. zzZ .zZ .zZ .zZ .zZ .zZ .ZZ ..Z')
put('drops',-2,17,'.zz. .zZ. zzZ. zZZ. ..... zz.. zZ..'.replace('.....','....'))

def squat(x):
    p=Pic()
    foot(p,x-7,72)
    p.poly('2',[(x+4,62),(x+15,62),(x+14,73),(x+4,73)],only='.'); p.poly('3',[(x+11,62),(x+15,62),(x+14,73),(x+10,73)],only='2'); p.poly('4',[(x+4,62),(x+15,62),(x+15,66),(x+4,66)],only='23')
    p.poly('s',[(x+1,44),(x+8,40),(x+18,42),(x+22,50),(x+20,58),(x+17,64),(x+2,64),(x,54)])
    p.poly('S',[(x+1,44),(x+8,40),(x+18,42),(x+12,46),(x+7,48),(x+5,64),(x+2,64),(x,54)])
    p.poly('u',[(x+20,46),(x+22,50),(x+20,58),(x+17,64),(x+11,64),(x+14,54)])
    p.line('u',(x+6,49),(x+11,51),(x+13,55),only='sS')
    p.put(x+2,64,'SS.ss.suu.uu.uu .S..s..uu....u.'.split())
    return p
A['nearFold']=squat(37); A['farFold']=squat(8)
put('receiver',22,18,'....kkkk.... ..kkKKKkk... ........KKk. .........Kk. .........Kk. .........Kk. ........KKk. .......KKk.. ......KKk... ..kkKKKk.... .kKKKkk..... .kkkk.......')
put('comb',10,3,'eeeeeeeeeeeeee llllllllllllll l.l.l.l.l.l.l. l.l.l.l.l.l.l.')
# ================ the goat: its feet are on the same ground, and it faces the same way ================
RAMON=A; A={}
put('fore',26,64,"""
WWwwv.
WWwwv.
.WWwv.
.WWwv.
.WWwv.
WWWwv.
WWwwv.
.WWv..
.WWv..
.WWwv.
.WWwv.
.HhKk.
.HhKk.
HhhKk.""")
put('hind',46,58,"""
WWWWwwwvv.
WWWWwwwvv.
WWWwwwwvv.
WWWwwwwvv.
.WWwwwwvv.
.WWWwwwvv.
..WWwwvv..
...WWwvv..
....WWwvv.
....WWwvv.
....Wwwv..
...WWwv...
...WWwv...
...WWv....
...WWwv...
...WWwv...
..HhKk....
..HhKk....
.HhhKk....""")
p=Pic()
p.poly('w',[(25,51),(36,51),(36,53),(44,53),(44,50),(52,50),(52,53),(56,53),(56,63),(53,63),(53,67),(44,67),(44,69),(27,69),(27,66),(22,66),(22,55),(25,55)])
p.poly('W',[(25,51),(36,51),(36,53),(44,53),(44,50),(52,50),(52,53),(56,53),(56,56),(44,56),(44,58),(28,58),(28,62),(22,62),(22,55),(25,55)])
p.poly('v',[(22,63),(31,63),(31,64),(40,64),(40,62),(47,62),(47,67),(44,67),(44,69),(27,69),(27,66),(22,66)])
p.poly('B',[(36,52),(43,51),(47,54),(46,59),(42,62),(37,61),(34,56)]); p.poly('b',[(46,55),(46,59),(42,62),(37,61),(36,58),(42,59)])
p.put(25,66,'wvvv.vvvwvvvvv.vvv.. .vv..vvv.vvvv..vv... .v....v...vv...v... ......v...v........')
A['trunk']=p
put('tail',53,46,"""
..WWw
.WWWw
.WWwv
WWwwv
WWwv.
WWwv.
.Wwv.""")
p=Pic()
p.poly('w',[(22,45),(25,45),(25,43),(32,43),(32,48),(35,48),(35,53),(37,53),(37,59),(34,59),(34,66),(22,66),(22,62),(19,62),(19,58),(21,58),(21,55),(18,55),(18,49),(22,49)])
p.poly('W',[(22,45),(26,45),(26,52),(25,52),(25,66),(22,66),(22,62),(19,62),(19,58),(21,58),(21,55),(18,55),(18,49),(22,49)]); p.poly('v',[(29,43),(32,43),(32,48),(35,48),(35,53),(37,53),(37,59),(34,59),(34,64),(31,64),(31,48),(29,48)])
p.line('v',(27,52),(27,54),(29,55)); p.line('v',(24,60),(24,62),(26,63))
p.put(20,60,'.WWWw... .WWwwv.. ..WWwwv. ..Wwwvv. ...Wwv.. ...Wv... ....v...')
A['neck']=p
GH=(9,35)
def g(name,x,y,rows): p=Pic(); p.put(GH[0]+x,GH[1]+y,rows.split()); A[name]=p
g('head',0,0,"""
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
.nWWwwwwwwwwvv....""")
g('lids',9,4,'..kkkk kkkkk. cYkkYb .YYYYb')
g('stare',9,3,'.kkkk. YYYYYk YYkkYY YYYYYb .bbbb.')
g('closed',9,5,'.bbbbb bkkkkb')
g('glad',9,4,'..kkk. .k...k k....k')
g('jawShut',1,13,"""
mmmmmmmmwvvV.
.WWwwwwwvvV..
...wwwwvvV...""")
g('jawSide',0,13,"""
.mmmmmmmmwvvV.
WWWwwwwwvvV...
..wwwwvvvV....""")
g('jawOpen',1,13,"""
MMMMMMMMwvvV.
.MTTTTMmwvvV.
.WWwwwwwvvV..
...wwwvvV....""")
g('jawWide',0,13,"""
.MMMMMMMMMwvvV
.MMMMMMMMMwvV.
..MTTTTTMMvvV.
..EETTTMmvvV..
...WwwwwvvV...
.....wwvvV....""")
g('beard',6,13,"""
WWwwv
WWwwv
WWwv.
.WWwv
.WWv.
.WWv.
..Wv.
..v..""")
g('ear',16,5,"""
.Www.....
WWWWWww..
.wWpppwww
..wppppvv
...vvvvv.""")
p=Pic()
X,Y=GH
p.poly('R',[(X+9,Y+3),(X+9,Y-2),(X+11,Y-2),(X+11,Y-5),(X+14,Y-5),(X+14,Y-7),(X+17,Y-7),(X+17,Y-9),(X+26,Y-9),(X+26,Y-7),(X+29,Y-7),(X+29,Y-5),(X+31,Y-5),(X+31,Y+1),(X+29,Y+1),(X+29,Y+3),(X+27,Y+3),(X+27,Y-1),(X+24,Y-1),(X+24,Y-3),(X+19,Y-3),(X+19,Y-1),(X+17,Y-1),(X+17,Y+1),(X+15,Y+1),(X+15,Y+3)])
p.poly('r',[(X+13,Y+3),(X+13,Y),(X+15,Y),(X+15,Y-2),(X+17,Y-2),(X+17,Y-4),(X+19,Y-4),(X+19,Y-5),(X+26,Y-5),(X+26,Y-3),(X+29,Y-3),(X+29,Y+3),(X+27,Y+3),(X+27,Y-1),(X+24,Y-1),(X+24,Y-3),(X+19,Y-3),(X+19,Y-1),(X+17,Y-1),(X+17,Y+1),(X+15,Y+1),(X+15,Y+3)])
for a,b in (((10,-1),(14,1)),((14,-5),(17,-3)),((20,-9),(20,-4)),((26,-7),(24,-4))): p.line('q',(X+a[0],Y+a[1]),(X+b[0],Y+b[1]),only='Rr')
A['horn']=p
put('zip',0,0,'SyS sYs '*6+'YYY YkY YYY')
put('kick',18,58,"""
.......WWwwv
......WWwwv.
KkWWWWWwwv..
HkWWwwwwv...
Hh..vvv.....""")
put('kickBack',50,60,"""
WWwwv.......
.WWwwv......
..WWWwwvv.hK
....WWwwwwhK
......vvv.hh""")
p=Pic()
p.poly('w',[(26,66),(32,63),(48,62),(55,65),(57,72),(53,78),(28,78),(23,74)])
p.poly('W',[(26,66),(32,63),(48,62),(55,65),(50,67),(33,68),(27,72),(23,74)]); p.poly('v',[(24,75),(34,74),(50,73),(57,71),(53,78),(28,78)])
p.poly('B',[(38,68),(46,67),(48,72),(43,75),(37,73)]); p.poly('b',[(47,70),(48,72),(43,75),(37,73),(38,71),(44,72)])
p.put(30,61,'.W...W...WW...W. .WW.WWW.WWWw.WWw WWWWWWWWWWWWWWWw')
A['lies']=p
put('up',0,48,"""
HhKk
HhKk
.WWv
.WWv
.WWv
WWwv
WWWv
WWwv
.WWv
.WWv
.WWwv
.WWwv
WWwwv
WWwwv""")
put('tongue',14,0,'TTT TTt .Tt .t.')
# sitting down, with a knee under it and the rest folded away
put('tuckFore',15,70,"""
.......WWWWwwv..
....WWWWWwwwwvv.
.WWWWwwwwwwwwvv.
KkWWwwwwwwwvvV..
HkkwwwwvvvvvV...
HhkKvvvvVV......
hhhKK...........""")
put('tuckHind',37,66,"""
.......WWWwwwv....
.....WWWWwwwwwvv..
....WWWWwwwwwwwvv.
...WWWWwwwwwwwwvv.
...WWWwwwwwwwwwvvV
...WWwwwwwwwwwvvvV
KkWWWwwwwwwwwvvvV.
HkkWwwwwvvvvvvvV..
HhkKwvvvvvvvVV....
hhhKK.............""")
GOAT=A
# ---------------- write ----------------
A=RAMON
for k in ['skull','ear','wild','neat','glasses','askew','pencil','tear','stream','stream2','drops','thistle','receiver','comb']+[k for k in A if k.startswith('eyes')]+['shut','half','wide','roar','smile','grin','small','scarf']:
    A[k]=shifted(A[k],-5 if k!='scarf' else -4,3)
def write(name,who,read,parts):
    out=f"""/** What {who} is made of, a letter to a pixel, written by `scripts/casks/bridge.py`: change it there. The letters are explained in `{read}`. */
import type {{ Piece }} from './board';

const piece = (left: number, top: number, rows: string): Piece => [left, top, rows.trim().split(/\\s+/)];
export const {name} = {{
"""
    for k,v in parts.items():
        l,t,rows=v.out(); out+=f"  {k}: piece({l}, {t}, `\n"+'\n'.join('    '+r for r in rows)+'`),\n'
    return out.rstrip(',\n')+"\n} as const;\n"
at=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../src/games/casks/')
open(at+'ramon-art.ts','w').write(write('ART','Ramon','ramon.ts',{k:v for k,v in RAMON.items() if k not in ('nearBelly','farBelly')}))
open(at+'goat-art.ts','w').write(write('GOAT','the goat','trolls.ts',GOAT))
