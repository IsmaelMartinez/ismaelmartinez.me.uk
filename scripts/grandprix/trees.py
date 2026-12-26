"""Renders the scenery trees to flat sheets: colour under an open sky, and normals.

Not in CI. Needs `pip install bpy` and the CC0 tree scans from polyhaven.com
(island_tree_02, fir_tree_01, pine_tree_01, searsia_lucida) unpacked as
<models>/<name>/<name>.gltf; every other species is grown by `species.py`:

    python3 scripts/grandprix/trees.py <models> <out dir> <kind>

One kind per run, because each scan is millions of triangles. `pack.py` tiles
the results. In the game each tree is one quad that turns to the camera and is
relit through its normals, which is what lets a forest be a forest.
"""
import math, os, random, sys
import bpy
from mathutils import Vector, Matrix

MODELS, OUT, KIND = sys.argv[1:4]
SOURCE = {'olive': 'island_tree_02', 'fir': 'fir_tree_01', 'pine': 'pine_tree_01', 'shrub': 'searsia_lucida'}
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def palm():
    """No free palm scan is this light, so this one is drawn: a ringed trunk and arching fronds."""
    random.seed(4)
    def mat(name, col):
        m = bpy.data.materials.new(name); m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = 0.6
        return m
    trunk, leaf, old = mat('trunk', (0.23, 0.16, 0.10)), mat('leaf', (0.10, 0.19, 0.045)), mat('old', (0.30, 0.23, 0.10))
    verts, faces = [], []
    n, rows, H = 14, 70, 8.2
    for j in range(rows + 1):
        t = j / rows
        r = (0.26 - 0.09 * t + (0.12 * (1 - t * 8) if t < 0.12 else 0)) * (1.10 if j % 2 else 0.97)
        for k in range(n):
            a = 2 * math.pi * k / n
            verts.append((r * math.cos(a) + 0.35 * t * t, r * math.sin(a), H * t))
    for j in range(rows):
        for k in range(n):
            faces.append((j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k))
    me = bpy.data.meshes.new('t'); me.from_pydata(verts, [], faces); o = bpy.data.objects.new('t', me); me.materials.append(trunk); scene.collection.objects.link(o)
    crown = Vector((0.35, 0, H))
    for f in range(70):
        up = random.uniform(-0.75, 1.15)
        az, length = random.uniform(0, 2 * math.pi), random.uniform(2.5, 3.5) * (0.8 if up < -0.2 else 1)
        p, d = crown.copy(), Vector((math.cos(az) * math.cos(up), math.sin(az) * math.cos(up), math.sin(up)))
        verts, faces, steps = [], [], 34
        for s in range(steps):
            t = s / steps
            p = p + d * (length / steps); d = (d + Vector((0, 0, -0.052 - 0.03 * t))).normalized()
            side = d.cross(Vector((0, 0, 1))).normalized(); lift = side.cross(d)
            w = 0.62 * math.sin(math.pi * min(1, t * 0.86 + 0.12)) ** 0.7
            for sg in (-1, 1):
                b = len(verts); tip = p + side * sg * w + d * w * 0.55 - lift * w * 0.35 + Vector((0, 0, random.uniform(-0.06, 0.03)))
                verts += [p - d * 0.028, p + d * 0.028, tip]; faces.append((b, b + 1, b + 2))
        me = bpy.data.meshes.new('f'); me.from_pydata(verts, [], faces); o = bpy.data.objects.new('f', me)
        me.materials.append(old if up < -0.45 else leaf); scene.collection.objects.link(o)

def grown():
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from species import grow
    v, f, c, wood = grow(KIND)
    me = bpy.data.meshes.new('t'); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype('f4').ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype('i4').ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', range(0, f.size, 4))
    me.polygons.foreach_set('material_index', [0] * wood + [1] * (len(f) - wood))
    me.update(calc_edges=True)
    paint = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); rgba = [1.0] * (len(v) * 4)
    for k in range(3): rgba[k::4] = c[:, k].tolist()
    paint.data.foreach_set('color', rgba)
    for name, through in (('wood', 0), ('leaf', 0.35)):
        m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
        a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'col'; t.links.new(a.outputs[0], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.75 if not through else 0.5
        if through:  # light comes through a leaf
            glow = t.nodes.new('ShaderNodeBsdfTranslucent'); mix = t.nodes.new('ShaderNodeMixShader'); mix.inputs[0].default_value = through
            t.links.new(a.outputs[0], glow.inputs[0]); t.links.new(b.outputs[0], mix.inputs[1]); t.links.new(glow.outputs[0], mix.inputs[2])
            t.links.new(mix.outputs[0], t.nodes['Material Output'].inputs[0])
        me.materials.append(m)
    scene.collection.objects.link(bpy.data.objects.new('t', me))
    print(len(v), 'vertices')

if KIND in SOURCE:
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, SOURCE[KIND], SOURCE[KIND] + '.gltf'))
    meshes = [o for o in scene.objects if o.type == 'MESH']
    if KIND in ('fir', 'pine', 'shrub'):  # sheets of several variants: keep the biggest
        size = lambda o: (o.dimensions.z, len(o.data.polygons))
        lods = [o for o in meshes if 'LOD0' in o.name] or meshes
        keep = max(lods, key=size)
        print([(o.name, round(o.dimensions.z, 1), len(o.data.polygons)) for o in meshes])
        for o in meshes:
            if o != keep: bpy.data.objects.remove(o)
        keep.location = (0, 0, 0)
elif KIND == 'palm': palm()
else: grown()
bpy.context.view_layer.update()
pts = [o.matrix_world @ Vector(c) for o in scene.objects if o.type == 'MESH' for c in o.bound_box]
lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
span = max(hi.z - max(0, lo.z), hi.x - lo.x) * 1.02
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = span; cam.data.clip_end = 500
cam.location = ((lo.x + hi.x) / 2, lo.y - 60, span / 2); cam.rotation_euler = (math.pi / 2, 0, 0)
r = scene.render
r.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = int(os.environ.get('SAMPLES', 40)); scene.cycles.use_denoising = False
scene.cycles.max_bounces = 5; scene.cycles.transparent_max_bounces = 24
r.resolution_x = r.resolution_y = 768; r.film_transparent = True
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.35
r.filepath = os.path.join(OUT, f'{KIND}_c.png'); bpy.ops.render.render(write_still=True)

scene.cycles.samples = 12
for m in bpy.data.materials:
    if not m.use_nodes or not m.node_tree: continue
    t = m.node_tree; bsdf = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    out = next((n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'), None)
    if not bsdf or not out: continue
    g = t.nodes.new('ShaderNodeNewGeometry'); s = t.nodes.new('ShaderNodeVectorMath'); s.operation = 'SCALE'; s.inputs['Scale'].default_value = 0.5
    a = t.nodes.new('ShaderNodeVectorMath'); a.inputs[1].default_value = (0.5, 0.5, 0.5)
    e = t.nodes.new('ShaderNodeEmission'); mix = t.nodes.new('ShaderNodeMixShader'); clear = t.nodes.new('ShaderNodeBsdfTransparent')
    t.links.new(g.outputs['Normal'], s.inputs[0]); t.links.new(s.outputs[0], a.inputs[0]); t.links.new(a.outputs[0], e.inputs[0])
    al = bsdf.inputs['Alpha']
    if al.links: t.links.new(al.links[0].from_socket, mix.inputs[0])
    else: mix.inputs[0].default_value = 1
    t.links.new(clear.outputs[0], mix.inputs[1]); t.links.new(e.outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], out.inputs[0])
scene.view_settings.view_transform = 'Raw'
r.filepath = os.path.join(OUT, f'{KIND}_n.png'); bpy.ops.render.render(write_still=True)
print('OK', KIND, 'height', round(hi.z, 2), 'span', round(span, 2))
