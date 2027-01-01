"""Puts helmet.py's helmet into car.glb as it stands, and leaves every other list in the file byte for byte as it was: a full run of car.py
drapes the arms' sleeves afresh, and no cloth falls the same way twice.

    python3 scripts/grandprix/car_head.py        (bpy, numpy and scipy, as for car.py; GP_SAMPLES for a rough one)

The new shapes are shaded among the old car's, exported as car.py exports them, packed by the same squeeze, and their lists swapped in.
"""
import ast, gzip, json, math, os, struct, sys, tempfile
import bpy, bmesh
import numpy as np
import helmet
from squeeze import squeeze

HERE = os.path.dirname(os.path.abspath(__file__))
CAR = os.path.join(HERE, '../../src/games/grandprix/assets/car.glb')
LOOK = next(ast.literal_eval(s.value) for s in ast.parse(open(os.path.join(HERE, 'car.py')).read()).body if isinstance(s, ast.Assign) and getattr(s.targets[0], 'id', '') == 'LOOK')
HEAD = ('helmet', 'visor')             # the parts of `driver` that are the helmet; all of `lid` is

class Packed:
    """car.glb as squeeze left it: the model's description, and each list's row and packed bytes."""
    def __init__(self, path):
        b = gzip.decompress(open(path, 'rb').read()); _, h, t = struct.unpack('<4sII', b[:12])
        self.rows = json.loads(b[12:12 + h]); self.j = json.loads(b[12 + h:12 + h + t]); self.data = []; at = 12 + h + t
        for _, count, wide, deep in self.rows:
            self.data.append(b[at:at + count * wide * deep]); at += count * wide * deep
        assert at == len(b)

    def list_of(self, i):
        """One list unpacked, as `unfold` does it."""
        a = self.j['accessors'][i]; code, count, wide, deep = self.rows[a['bufferView']]
        d = np.frombuffer(self.data[a['bufferView']], np.uint8).reshape(wide, deep, count).astype(np.int64)
        d = (d << (8 * np.arange(deep))[None, :, None]).sum(1); d = np.where(d & 1, -(d >> 1) - 1, d >> 1)
        q = np.cumsum(d, axis=1).T
        kind = {5120: np.int8, 5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[code]
        return (q / 4096).astype(np.float32) if code == 5126 else q.astype(kind)

    def parts(self, name):
        node = next(n for n in self.j['nodes'] if n['name'] == name)
        assert not {'translation', 'rotation', 'scale'} & set(node), name
        return self.j['meshes'][node['mesh']]['primitives']

    def stuff(self, p): return self.j['materials'][p['material']]['name']

def put_together(was, new):
    """The old file with the head's primitives replaced by the new ones, in the same places."""
    taken = {}  # by id of the primitive: which file its lists are in
    for name in ('driver', 'driver_far', 'lid', 'lid_far'):
        prims = was.parts(name); fresh = {new.stuff(p): p for p in new.parts(name)}
        old = {was.stuff(p): p for p in prims}
        swapped = HEAD if name.startswith('driver') else tuple(old)
        out = [p for p in prims if was.stuff(p) not in swapped]
        for stuff, p in fresh.items():
            q = dict(p, material=next(i for i, m in enumerate(was.j['materials']) if m['name'] == stuff))
            taken[id(q)] = new
            out.insert(next((i for i, o in enumerate(prims) if was.stuff(o) == stuff), len(out)), q)
        prims[:] = out
    accessors, views, rows, data, done = [], [], [], [], {}
    offset = 0
    for m in was.j['meshes']:
        for p in m['primitives']:
            of = taken.get(id(p), was)
            def move(i):
                nonlocal offset
                if (of, i) not in done:
                    a = dict(of.j['accessors'][i]); row, b = of.rows[a['bufferView']], of.data[a['bufferView']]
                    size = of.j['bufferViews'][a['bufferView']]['byteLength']
                    a['bufferView'] = len(views); views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': size}); offset += size + -size % 4
                    done[of, i] = len(accessors); accessors.append(a); rows.append(row); data.append(b)
                return done[of, i]
            p['attributes'] = {k: move(i) for k, i in p['attributes'].items()}
            p['indices'] = move(p['indices'])
    was.j.update(accessors=accessors, bufferViews=views, buffers=[{'byteLength': offset}])
    t = json.dumps(was.j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    head = json.dumps(rows, separators=(',', ':')).encode()
    return gzip.compress(struct.pack('<4sII', b'FOLD', len(head), len(t)) + head + t + b''.join(data), 9, mtime=0)

def material(name):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True; b = mat.node_tree.nodes['Principled BSDF']; c, m, r = LOOK[name]
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = m; b.inputs['Roughness'].default_value = r
    return mat

def add(name, verts, faces, mat, sharp):
    """car.py's `add`, with the pictures' coordinates in metres along the two axes a face lies across."""
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.validate()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); me.materials.append(material(mat))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = True
    bm.to_mesh(me); bm.free(); me.set_sharp_from_angle(angle=math.radians(sharp))
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        a, b = [(1, 2), (0, 2), (0, 1)][max(range(3), key=lambda k: abs(p.normal[k]))]
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv = (v[a], v[b])
    return ob

def join(obs, name):
    with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs, selected_objects=obs): bpy.ops.object.join()
    obs[0].name = name; obs[0].data.name = name
    return obs[0]

def among(car):
    """The old car round about, without its old head, for the shade: as car.py has it when it shades the driver."""
    for name in ('body', 'body_emerald', 'body_8', 'nose_emerald', 'tail_emerald', 'body_12', 'body_10', 'driver', 'steer', 'arms'):
        if name in ('body_8', 'body_12', 'body_10') or not any(n['name'] == name for n in car.j['nodes']): continue
        for k, p in enumerate(car.parts(name)):
            if name == 'driver' and car.stuff(p) in HEAD: continue
            at = car.list_of(p['attributes']['POSITION']); ix = car.list_of(p['indices']).reshape(-1, 3)
            me = bpy.data.meshes.new(name); me.from_pydata([(x, -z, y) for x, y, z in at.tolist()], [], ix.tolist())
            bpy.context.scene.collection.objects.link(bpy.data.objects.new(f'old_{name}{k}', me))
    bpy.ops.mesh.primitive_plane_add(size=20)

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    car = Packed(CAR)
    made = {g: join([add(n, v, f, mat, sharp) for n, group, mat, sharp, (v, f) in helmet.parts() if group == g], g) for g in ('driver', 'lid')}
    among(car)
    scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = int(os.environ.get('GP_SAMPLES', 48))
    scene.world = bpy.data.worlds.new('w'); scene.world.light_settings.distance = 1.2
    for ob in made.values():
        ob.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT'); ob.data.color_attributes.active_color_index = 0
        for o in scene.objects: o.select_set(False)
        ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    helmet.lift(made['lid'].data, made['lid'].data.color_attributes['AO'].data)
    for name, ob in list(made.items()):
        lo = ob.copy(); lo.data = ob.data.copy(); scene.collection.objects.link(lo); lo.name = lo.data.name = name + '_far'
        m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = 0.12
        with bpy.context.temp_override(object=lo, active_object=lo, selected_objects=[lo]): bpy.ops.object.modifier_apply(modifier=m.name)
    for o in scene.objects: o.select_set(o.name in ('driver', 'lid', 'driver_far', 'lid_far'))
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, 'head.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                                  export_materials='EXPORT', export_vertex_color='ACTIVE', export_attributes=True, export_tangents=False, export_yup=True, export_animations=False)
        squeeze(path)
        out = put_together(car, Packed(path))
    open(CAR, 'wb').write(out)
    print('SIZE', len(out))

if __name__ == '__main__': main()
