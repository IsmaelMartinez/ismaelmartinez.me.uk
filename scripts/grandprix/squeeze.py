"""How car.py and car_head.py pack car.glb; `unfold` in gl/pack.ts puts it right again."""
import os
import numpy as np

def squeeze(path):
    """Normals, shade and weights in bytes: the file halves, and nothing can be seen of it. Four to a vertex, because the
    loader hands back a strided buffer for three, and those cannot be merged."""
    import gzip, json, struct
    raw = open(path, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + n]); blob = raw[28 + n:]
    size = {5120: 1, 5121: 1, 5123: 2, 5125: 4, 5126: 4}; kind = {5120: np.int8, 5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    out, views, folded, rows = b'', [], [], []
    def planes(d, deep):
        """Each number as its difference from the one before, the low bytes of all of them first: that is what packs well. It goes round, as the numbers themselves do."""
        d = np.diff(d.astype(np.int64), axis=0, prepend=0); half = 1 << (8 * deep - 1); d = (d + half) % (2 * half) - half; d = np.where(d >= 0, d * 2, -d * 2 - 1).astype(np.uint32)
        return b''.join(((d[:, k] >> s) & 255).astype(np.uint8).tobytes() for k in range(d.shape[1]) for s in range(0, 8 * deep, 8))
    def list_of(a):
        v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); w = wide[a['type']]
        return np.frombuffer(blob, kind[a['componentType']], a['count'] * w, o).reshape(-1, w)
    def write(a, d, code, type_, norm):
        nonlocal out
        a.update(bufferView=len(views), componentType=code, type=type_, byteOffset=0); a.pop('normalized', None)
        if norm: a['normalized'] = True
        whole = np.round(d * 4096).astype(np.int64) if d.dtype == np.float32 else d
        deep = 3 if d.dtype in (np.float32, np.uint32) else d.dtype.itemsize
        rows.append([code, len(d), d.shape[1], deep]); folded.append(planes(whole, deep))
        b = d.tobytes(); views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(b)}); out += b + bytes(-len(b) % 4)
    # Read before anything is written: two shapes may have a list in common.
    was = {id(a): list_of(a) for a in j['accessors']}; read = lambda a: was[id(a)]
    done = set()
    for m in j['meshes']:
        for p in m['primitives']:
            # The corners in the order in which the triangles come by them.
            ix = read(j['accessors'][p['indices']]).ravel(); _, first = np.unique(ix, return_index=True); order = ix[np.sort(first)]; place = np.zeros(ix.max() + 1, ix.dtype); place[order] = np.arange(len(order))
            piece = p['attributes'].pop('_PIECE', None); painted = j['materials'][p['material']]['name'] == 'paint'; which = read(j['accessors'][piece])[:, 0][order] if piece is not None and painted else 0
            for k, i in [*p['attributes'].items(), ('INDEX', p['indices'])]:
                if i in done: continue
                done.add(i); a = j['accessors'][i]; d = place[read(a)] if k == 'INDEX' else read(a)[order]; a['count'] = len(d)
                if k == 'NORMAL': write(a, np.round(np.pad(d, ((0, 0), (0, 1))) * 127).astype(np.int8), 5120, 'VEC4', True); a.pop('min', None); a.pop('max', None)
                elif k.startswith('COLOR') or k == '_ARM':
                    d = d / (65535 if d.dtype == np.uint16 else 255 if d.dtype == np.uint8 else 1)
                    d = np.round(np.clip(np.pad(d, ((0, 0), (0, 4 - d.shape[1])), constant_values=1), 0, 1) * 255)
                    if k.startswith('COLOR'): d[:, 3] = 255 - 40 * np.round(which)
                    write(a, d.astype(np.uint8), 5121, 'VEC4', True)
                # The sheet's corners in two bytes each, to an eighth thousandth of it.
                elif k == 'TEXCOORD_0' and painted: write(a, (np.round(np.clip(d, 0, 1) * 8191) * 8).astype(np.uint16), 5123, 'VEC2', True); a.pop('min', None); a.pop('max', None)
                # Places and pictures to a quarter of a millimetre: what is finer cannot be seen, and packs badly.
                else: write(a, np.round(d * 4096).astype(np.float32) / np.float32(4096) if d.dtype == np.float32 else d, a['componentType'], a['type'], False)
    j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(out)}]
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    if os.environ.get('GP_PLAIN'): open(os.environ['GP_PLAIN'], 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + out)
    # Folded and packed, and put right by the page (`unfold` in gl/pack.ts), because hardly any server does it for a file of this kind.
    head = json.dumps(rows, separators=(',', ':')).encode()
    open(path, 'wb').write(gzip.compress(struct.pack('<4sII', b'FOLD', len(head), len(t)) + head + t + b''.join(folded), 9, mtime=0))
