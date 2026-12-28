"""
Only the heads of the people in the pits, put into the crew.bin that is there: half a minute in place of the five of
crew.py, whose cloth never falls twice alike to the last fold, so that its sheets only fit the shapes made with them.
What it does is read out of crew.py, and it writes what that would for the heads, to the byte.

    python3 scripts/grandprix/crew_heads.py

Writes assets/crew.bin (all but the heads as it was), head.webp, head-n.webp and faces.webp.
"""
import ctypes, gzip, json, os
import bpy, meshoptimizer
from meshoptimizer._loader import lib as meshlib
import numpy as np
from PIL import Image
import places
from body import load
import heads

OUT = os.path.join(places.ROOT, 'src/games/grandprix/assets'); TALL = 1.77
bpy.ops.wm.read_factory_settings(use_empty=True)
V, faces, used, *_, neck = load('caucasian-male-young', TALL)
source = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'crew.py')).read()
part = lambda a, b: source[source.index(a):source.index(b, source.index(a))]
data = {}
exec(part('to = lambda', '\n')); exec(part('def fewer(', "pack(worn, '')")); exec(part('crown = heads.Heads(', 'def lump('))

path = os.path.join(OUT, 'crew.bin'); raw = gzip.decompress(open(path, 'rb').read()); long = int.from_bytes(raw[:4], 'little'); head = json.loads(raw[4:4 + long]); old = raw[4 + long:]; blob, sections = b'', []
for name, kind, size, at in head['sections']:
    v = data.get(name, np.frombuffer(old, kind, size, at)); b = v.tobytes(); b += b'\0' * (-len(b) % 4); sections.append([name, v.dtype.str[1:], int(v.size), len(blob)]); blob += b
found = {'tie': [round(float(c), 4) for c in crown.tie], 'lips': round(crown.lips, 4)}
head |= found | {'sections': sections, 'faces': eval(part("[{'skin'", ", 'sections'"))}
t = json.dumps(head, separators=(',', ':')).encode(); t += b' ' * (-(len(t) + 4) % 4)
open(path, 'wb').write(gzip.compress(len(t).to_bytes(4, 'little') + t + blob, 9, mtime=0))
print('crew.bin', os.path.getsize(path))
